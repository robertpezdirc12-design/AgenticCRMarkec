import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// --- mock the db layer -------------------------------------------------------
vi.mock('@/lib/db', () => ({
  exec: vi.fn(async () => 0),
  query: vi.fn(),
}));

import { exec, query } from '@/lib/db';
import { POST } from './route';
import { MIGRATION_SQL } from '@/lib/migration-sql';

const ORIGINAL_ENV = { ...process.env };

interface FakeState {
  adminExists?: boolean;
  leadsExist?: number;
  /** when true, the new email (different from the existing admin's) is taken by another user */
  emailConflict?: boolean;
  /** the existing admin's email used in the probe */
  existingAdminEmail?: string;
}

/** Fake runner emulating the seeded-DB state through the migration + seed. */
function mockQueryWithFakeDb(state: FakeState = {}) {
  const existingEmail = state.existingAdminEmail ?? 'old@example.si';
  const fake = async (text: string): Promise<Record<string, unknown>[]> => {
    const t = text.toLowerCase();

    // route probe for an existing SUPER_ADMIN
    if (t.includes('super_admin') && t.includes('role')) {
      return state.adminExists
        ? [{ id: 'user-1', company_id: 'co-1', email: existingEmail }]
        : [];
    }

    // resetSuperAdmin conflict check
    if (t.includes('id <>') && t.includes('lower(email)')) {
      return state.emailConflict ? [{ id: 'other-user-2' }] : [];
    }

    // mutations (update queries) — no rows needed
    if (t.trim().startsWith('update')) return [];

    // seed's existing-admin check (fresh path)
    if (t.includes('lower(email)') && t.includes('company_id')) return [];
    if (t.includes('from companies where slug')) return [];
    if (t.includes('insert into companies')) return [{ id: 'co-1' }];
    if (t.includes('insert into users')) return [];
    if (t.includes('from contacts where company_id')) return [];
    if (t.includes('insert into contacts')) return [{ id: 'contact-1' }];
    if (t.includes('count(*)') && t.includes('from leads')) return [{ c: state.leadsExist ?? 0 }];
    if (t.includes('count(*)') && t.includes('from quotes')) return [{ c: 0 }];
    if (t.includes('insert into leads')) return [];
    if (t.includes('from leads') && t.includes('order by')) return [{ id: 'lead-x' }];
    if (t.includes('insert into quotes')) return [{ id: 'quote-1' }];
    if (t.includes('insert into quote_line_items')) return [];

    throw new Error(`Unmatched query: ${text}`);
  };
  vi.mocked(query).mockImplementation(fake as never);
}

function makeRequest(token?: string): Request {
  const headers: Record<string, string> = {};
  if (token) headers.authorization = `Bearer ${token}`;
  return new Request('https://x/api/setup', { method: 'POST', headers });
}

describe('POST /api/setup', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.clearAllMocks();
    process.env.SETUP_TOKEN = 'top-secret-setup-token';
    process.env.ADMIN_EMAIL = 'robert.test@example.si';
    process.env.ADMIN_PASSWORD = 'a-strong-password';
    process.env.COMPANY_NAME = 'Test podjetje';
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    vi.restoreAllMocks();
  });

  it('returns 401 when the token is missing or wrong', async () => {
    mockQueryWithFakeDb();
    const resNoToken = await POST(makeRequest());
    expect(resNoToken.status).toBe(401);

    const resBadToken = await POST(makeRequest('wrong-token'));
    expect(resBadToken.status).toBe(401);

    const resMissingEnv = await (async () => {
      delete process.env.SETUP_TOKEN;
      return POST(makeRequest('any-token'));
    })();
    expect(resMissingEnv.status).toBe(401);

    // migration must NOT run on an unauthorized request
    expect(vi.mocked(exec)).not.toHaveBeenCalled();
    expect(vi.mocked(query)).not.toHaveBeenCalled();
  });

  it('returns 400 and touches nothing when ADMIN_PASSWORD is missing', async () => {
    mockQueryWithFakeDb();
    delete process.env.ADMIN_PASSWORD;

    const res = await POST(makeRequest('top-secret-setup-token'));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/ADMIN_PASSWORD/);
    expect(vi.mocked(exec)).not.toHaveBeenCalled();
    expect(vi.mocked(query)).not.toHaveBeenCalled();
  });

  it('returns 400 when ADMIN_EMAIL is missing (fresh install, nothing seeded)', async () => {
    mockQueryWithFakeDb({ adminExists: false });
    delete process.env.ADMIN_EMAIL;

    const res = await POST(makeRequest('top-secret-setup-token'));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/ADMIN_EMAIL/);
    expect(vi.mocked(exec)).not.toHaveBeenCalled();
  });

  it('returns admin_reset and does not seed again when the admin exists', async () => {
    mockQueryWithFakeDb({ adminExists: true });

    const res = await POST(makeRequest('top-secret-setup-token'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('admin_reset');
    expect(body.message).toBeTruthy();

    // migration ran (that is fine and idempotent) but the seed never did:
    const calls = vi.mocked(query).mock.calls.map((c) => String(c[0]));
    expect(calls.some((t) => /insert into leads/i.test(t))).toBe(false);
    expect(calls.some((t) => /insert into users/i.test(t))).toBe(false);
    expect(calls.some((t) => /update users set/i.test(t))).toBe(true);

    // no secrets in the response
    expect(JSON.stringify(body)).not.toContain('a-strong-password');

    // migration SQL executed once
    expect(vi.mocked(exec)).toHaveBeenCalledWith(MIGRATION_SQL);
  });

  it('updates the admin email when ADMIN_EMAIL differs from the stored one', async () => {
    mockQueryWithFakeDb({ adminExists: true });

    const res = await POST(makeRequest('top-secret-setup-token'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('admin_reset');
    expect(body.email).toBe('robert.test@example.si');
    expect(body.emailChanged).toBe(true);

    // the UPDATE call carries the new email as a parameter
    const updateCall = vi.mocked(query).mock.calls.find((c) => /update users set/i.test(String(c[0])));
    expect(updateCall).toBeTruthy();
    expect(String(updateCall?.[0])).toMatch(/refresh_token_hash = null/i);
    const params = (updateCall as unknown as [string, unknown[]])[1];
    expect(params[1]).toBe('robert.test@example.si');
  });

  it('keeps the current email when ADMIN_EMAIL is not set', async () => {
    mockQueryWithFakeDb({ adminExists: true });
    delete process.env.ADMIN_EMAIL;

    const res = await POST(makeRequest('top-secret-setup-token'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('admin_reset');
    expect(body.email).toBe('old@example.si');
    expect(body.emailChanged).toBe(false);

    const updateCall = vi.mocked(query).mock.calls.find((c) => /update users set/i.test(String(c[0])));
    const params = (updateCall as unknown as [string, unknown[]])[1];
    expect(params[1]).toBe('old@example.si');
  });

  it('returns 400 when the new email is taken by another user', async () => {
    mockQueryWithFakeDb({ adminExists: true, emailConflict: true });

    const res = await POST(makeRequest('top-secret-setup-token'));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/E-pošta/i);
  });

  it('runs the migration + seeds successfully on first call', async () => {
    mockQueryWithFakeDb({ adminExists: false });

    const res = await POST(makeRequest('top-secret-setup-token'));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.status).toBe('set_up');
    expect(body.adminEmail).toBe('robert.test@example.si');
    expect(body.demoLeadsCreated).toBe(5);
    expect(body.demoQuoteCreated).toBe(true);
    expect(body.message).toBeTruthy();
    expect(JSON.stringify(body)).not.toContain('a-strong-password');

    // migration SQL executed once
    expect(vi.mocked(exec)).toHaveBeenCalledWith(MIGRATION_SQL);

    // every demo lead + quote got created
    const calls = vi.mocked(query).mock.calls.map((c) => String(c[0]));
    expect(calls.filter((t) => /insert into leads/i.test(t)).length).toBe(5);
    expect(calls.filter((t) => /insert into quotes/i.test(t)).length).toBe(1);
    expect(calls.filter((t) => /insert into quote_line_items/i.test(t)).length).toBe(1);
  });

  it('returns 500 when the migration fails', async () => {
    mockQueryWithFakeDb({});
    vi.mocked(exec).mockRejectedValueOnce(new Error('connection refused'));

    const res = await POST(makeRequest('top-secret-setup-token'));
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toMatch(/migraci/i);
  });

  it('never creates a duplicate quote or leads when data already exists', async () => {
    mockQueryWithFakeDb({ adminExists: false, leadsExist: 3 });

    const res = await POST(makeRequest('top-secret-setup-token'));
    expect(res.status).toBe(201);
    const calls = vi.mocked(query).mock.calls.map((c) => String(c[0]));
    expect(calls.some((t) => /insert into leads/i.test(t))).toBe(false);
  });
});
