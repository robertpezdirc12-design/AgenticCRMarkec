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

/** Fake runner emulating the seeded-DB state through the migration + seed. */
function mockQueryWithFakeDb(state: { adminExists?: boolean; leadsExist?: number } = {}) {
  const fake = async (text: string): Promise<Record<string, unknown>[]> => {
    const t = text.toLowerCase();
    if (t.includes('lower(email)') && t.includes('company_id')) {
      return state.adminExists ? [{ id: 'user-1' }] : [];
    }
    if (t.includes('lower(email)')) return state.adminExists ? [{ id: 'user-1' }] : []; // route admin-exists check
    if (t.includes('from companies where slug')) return [];
    if (t.includes('insert into companies')) return [{ id: 'co-1' }];
    if (t.includes('insert into users')) return [];
    if (t.includes('from contacts where company_id')) return [];
    if (t.includes('insert into contacts')) return [{ id: 'contact-1' }];
    if (t.includes('count(*)') && t.includes('from leads'))
      return [{ c: state.leadsExist ?? 0 }];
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
    process.env.ADMIN_EMAIL = 'Robert.Test@example.si';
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
  });

  it('returns 400 and creates nothing when ADMIN_PASSWORD is missing', async () => {
    mockQueryWithFakeDb();
    delete process.env.ADMIN_PASSWORD;

    const res = await POST(makeRequest('top-secret-setup-token'));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/ADMIN_PASSWORD/);
    expect(vi.mocked(exec)).not.toHaveBeenCalled(); // no migration on misconfigured route
    expect(vi.mocked(query)).not.toHaveBeenCalled();
  });

  it('returns 400 when ADMIN_EMAIL is missing', async () => {
    mockQueryWithFakeDb();
    delete process.env.ADMIN_EMAIL;

    const res = await POST(makeRequest('top-secret-setup-token'));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/ADMIN_EMAIL/);
    expect(vi.mocked(exec)).not.toHaveBeenCalled();
  });

  it('returns already_set_up and does not seed again when the admin exists', async () => {
    mockQueryWithFakeDb({ adminExists: true });

    const res = await POST(makeRequest('top-secret-setup-token'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('already_set_up');

    // migration ran (that is fine and idempotent) but the seed never did:
    // no demo-lead inserts happened.
    const calls = vi.mocked(query).mock.calls.map((c) => String(c[0]));
    expect(calls.some((t) => /insert into leads/i.test(t))).toBe(false);
    expect(calls.some((t) => /insert into users/i.test(t))).toBe(false);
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
