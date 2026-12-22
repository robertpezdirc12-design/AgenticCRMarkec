import bcrypt from 'bcryptjs';
import { query as defaultQuery } from './db';

/**
 * Shared seed logic used by the CLI (`scripts/seed.ts`) and the protected
 * `/api/setup` route. Idempotent: never duplicates the company, admin, leads
 * or quotes; re-running refreshes the admin password hash.
 */

export interface SeedRunner {
  query(text: string, params?: unknown[]): Promise<Record<string, unknown>[]>;
}

const defaultRunner: SeedRunner = {
  query: (text, params) => defaultQuery(text, params) as Promise<Record<string, unknown>[]>,
};

export interface SeedArgs {
  companyName: string;
  adminEmail: string;
  adminPassword: string;
  adminFirstName?: string;
  adminLastName?: string;
}

export interface SeedResult {
  companyId: string;
  companyName: string;
  companySlug: string;
  adminEmail: string;
  adminUpserted: 'created' | 'refreshed';
  demoLeadsCreated: number;
  demoQuoteCreated: boolean;
}

const DEFAULT_SERVICES = [
  { id: 'svc-1', name: 'Servis', description: 'Osnovna servisna storitev', priceMinor: 4900, unit: 'uro' },
  { id: 'svc-2', name: 'Montažna dela', description: 'Montaža in prva postavljanje', priceMinor: 5900, unit: 'uro' },
  { id: 'svc-3', name: 'Prenova', description: 'Manjše prenovitve', priceMinor: 12900, unit: 'odvisna od velikosti' },
];

export function companySlugFor(name: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9ččšž]+/gi, '-').replace(/^-+|-+$/g, '');
  return slug || 'podjetje';
}

export async function runSeed(
  args: SeedArgs,
  runner: SeedRunner = defaultRunner,
): Promise<SeedResult> {
  const companyName = args.companyName.trim() || 'Vzorčno Podjetje';
  const adminEmail = args.adminEmail.trim().toLowerCase();
  const adminPassword = args.adminPassword;
  const adminFirstName = args.adminFirstName?.trim() || 'Admin';
  const adminLastName = args.adminLastName?.trim() || 'User';
  if (!adminEmail) throw new Error('ADMIN_EMAIL je obvezen.');
  if (!adminPassword) throw new Error('ADMIN_PASSWORD je obvezen.');
  const slug = companySlugFor(companyName);

  // ── company (upsert) ─────────────────────────────────────────────────────
  const existingCo = await runner.query('SELECT id FROM companies WHERE slug = $1 LIMIT 1', [slug]);
  let companyId: string;
  if (existingCo.length) {
    companyId = existingCo[0].id as string;
    await runner.query(
      'UPDATE companies SET name = $1, activity = $2, services = $3::jsonb, updated_at = now() WHERE id = $4',
      [companyName, 'serviser', JSON.stringify(DEFAULT_SERVICES), companyId],
    );
  } else {
    const created = await runner.query(
      `INSERT INTO companies (name, slug, activity, services, timezone, setup_done)
       VALUES ($1, $2, $3, $4::jsonb, $5, true) RETURNING id`,
      [companyName, slug, 'serviser', JSON.stringify(DEFAULT_SERVICES), 'Europe/Ljubljana'],
    );
    companyId = created[0].id as string;
  }

  // ── admin user (upsert) ───────────────────────────────────────────────────
  const existingUser = await runner.query(
    'SELECT id FROM users WHERE company_id = $1 AND lower(email) = $2 LIMIT 1',
    [companyId, adminEmail],
  );
  const passwordHash = await bcrypt.hash(adminPassword, 12);
  const adminUpserted: 'created' | 'refreshed' = existingUser.length ? 'refreshed' : 'created';
  if (existingUser.length) {
    await runner.query(
      'UPDATE users SET password_hash = $1, first_name = $2, last_name = $3, role = $4, is_active = true, updated_at = now() WHERE id = $5',
      [passwordHash, adminFirstName, adminLastName, 'SUPER_ADMIN', existingUser[0].id as string],
    );
  } else {
    await runner.query(
      'INSERT INTO users (company_id, email, password_hash, first_name, last_name, role, is_active) VALUES ($1, $2, $3, $4, $5, $6, true)',
      [companyId, adminEmail, passwordHash, adminFirstName, adminLastName, 'SUPER_ADMIN'],
    );
  }

  // ── demo leads (only if none exist) ───────────────────────────────────────
  const leadCount = (await runner.query('SELECT count(*)::int AS c FROM leads WHERE company_id = $1', [companyId]))[0];
  let demoLeadsCreated = 0;
  if (Number(leadCount?.c ?? 0) === 0) {
    const demo = [
      { title: 'Zamenjava pipe za kopalnico', status: 'NEW', kaj: 'Zamenjava pipe za kopalnico', kje: 'Ljubljana, Trnova 12', kdaj: 'Naslednji teden', ime: 'Luka Novak', telefon: '+386 41 234 567', estimatedValue: 290 },
      { title: 'Servis za toplovodni kotel', status: 'CONTACTED', kaj: 'Servis kotla', kje: 'Kranj, Ljubljanska 4', kdaj: 'Ta teden', ime: 'Marina Kovač', telefon: '+386 42 345 678', estimatedValue: 180 },
      { title: 'Prenova kuhinje', status: 'QUALIFIED', kaj: 'Prenova kuhinje', kje: 'Maribor, Ojstrska 9', kdaj: 'Naslednji mesec', ime: 'Ana Petrović', telefon: '+386 43 456 789', estimatedValue: 4500 },
      { title: 'Montaža dvigala', status: 'QUOTE_SENT', kaj: 'Montaža dvigala', kje: 'Celje, Trg 1', kdaj: 'Po 15. januarja', ime: 'Biro Ogrinc', telefon: '+386 44 567 890', estimatedValue: 1200 },
      { title: 'Popravilo stroja', status: 'WON', kaj: 'Popravilo stroja', kje: 'Kranj, Mariborska 3', kdaj: 'Po 5. aprilu', ime: 'ETA-servis', telefon: '+386 45 678 901', estimatedValue: 320 },
    ];
    for (const d of demo) {
      const c = await runner.query('SELECT id FROM contacts WHERE company_id = $1 AND phone_number = $2 LIMIT 1', [companyId, d.telefon]);
      let contactId: string;
      if (c[0]) {
        contactId = c[0].id as string;
      } else {
        const created = await runner.query(
          'INSERT INTO contacts (company_id, phone_number, display_name, address) VALUES ($1, $2, $3, $4) RETURNING id',
          [companyId, d.telefon, d.ime, d.kje],
        );
        contactId = created[0].id as string;
      }
      const inquiry = JSON.stringify({ kaj: d.kaj, kje: d.kje, kdaj: d.kdaj, ime: d.ime, telefon: d.telefon });
      await runner.query(
        `INSERT INTO leads (company_id, contact_id, title, status, source, priority, inquiry, estimated_value, currency)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9)`,
        [companyId, contactId, d.title, d.status, 'AI_CHAT', 'MEDIUM', inquiry, d.estimatedValue, 'EUR'],
      );
      demoLeadsCreated += 1;
    }
  }

  // ── demo quote (only if none exist) ───────────────────────────────────────
  const qCount = (await runner.query('SELECT count(*)::int AS c FROM quotes WHERE company_id = $1', [companyId]))[0];
  let demoQuoteCreated = false;
  if (Number(qCount?.c ?? 0) === 0) {
    const lead = await runner.query('SELECT id FROM leads WHERE company_id = $1 ORDER BY created_at DESC LIMIT 1', [companyId]);
    const quote = await runner.query(
      `INSERT INTO quotes (company_id, lead_id, quote_number, status, title, description, subtotal, discount, tax_bps, tax, total, currency)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING id`,
      [companyId, lead[0]?.id ?? null, 'PON-2026-0001', 'SENT', 'Ponudba za demo podjetje', 'Pilotna ponudba.', 49000, 0, 2200, 10780, 59780, 'EUR'],
    );
    await runner.query(
      `INSERT INTO quote_line_items (quote_id, description, quantity, unit_price_minor, line_total_minor) VALUES ($1, $2, $3, $4, $5)`,
      [quote[0].id, 'Servis', 1, 49000, 49000],
    );
    demoQuoteCreated = true;
  }

  return {
    companyId,
    companyName,
    companySlug: slug,
    adminEmail,
    adminUpserted,
    demoLeadsCreated,
    demoQuoteCreated,
  };
}

// ── Admin reset (password/email update) ─────────────────────────────────────
// Used by the protected /api/setup route when the admin already exists.
// Updates the admin password (and email, if a different one was provided)
// without re-seeding company data. Never touches demo leads/quotes.

/** Thrown when the desired email belongs to a different user in the same company. */
export class AdminConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AdminConflictError';
  }
}

export interface AdminResetRow {
  id: string;
  company_id: string;
  email: string;
}

export interface AdminResetArgs {
  /** Desired email. Null/empty keeps the current email. */
  adminEmail: string | null;
  /** New password (required). */
  adminPassword: string;
  adminFirstName?: string;
  adminLastName?: string;
}

export interface AdminResetResult {
  adminId: string;
  companyId: string;
  oldEmail: string;
  newEmail: string;
}

export async function resetSuperAdmin(
  admin: AdminResetRow,
  args: AdminResetArgs,
  runner: SeedRunner = defaultRunner,
): Promise<AdminResetResult> {
  const passwordHash = await bcrypt.hash(args.adminPassword, 12);
  const desired = (args.adminEmail ?? '').trim().toLowerCase();
  const newEmail = desired || admin.email;
  const firstName = args.adminFirstName?.trim() || 'Admin';
  const lastName = args.adminLastName?.trim() || 'User';

  if (newEmail !== admin.email) {
    const conflict = await runner.query(
      'SELECT id FROM users WHERE company_id = $1 AND lower(email) = $2 AND id <> $3 LIMIT 1',
      [admin.company_id, newEmail, admin.id],
    );
    if (conflict.length) {
      throw new AdminConflictError('E-pošta je že povezana z drugim uporabnikom v družbi.');
    }
  }

  // Refresh tokens are revoked (password change must kill old sessions).
  await runner.query(
    `UPDATE users SET password_hash = $1, email = $2, first_name = $3, last_name = $4, role = $5, is_active = true, refresh_token_hash = null, updated_at = now() WHERE id = $6`,
    [passwordHash, newEmail, firstName, lastName, 'SUPER_ADMIN', admin.id],
  );

  return {
    adminId: admin.id,
    companyId: admin.company_id,
    oldEmail: admin.email,
    newEmail,
  };
}
