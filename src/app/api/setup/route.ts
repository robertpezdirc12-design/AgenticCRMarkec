import { exec, query } from '@/lib/db';
import { json, badRequest, unauthorized } from '@/lib/http';
import { MIGRATION_SQL } from '@/lib/migration-sql';
import { runSeed, resetSuperAdmin, AdminConflictError } from '@/lib/seed-core';
import { extractBearer, isValidSetupToken } from '@/lib/setup-token';

export const runtime = 'nodejs';
export const maxDuration = 60;

interface ExistingAdminRow {
  id: string;
  company_id: string;
  email: string;
}

/**
 * POST /api/setup — one-call protected setup.
 *
 * Body: (none). Headers: Authorization: Bearer <SETUP_TOKEN>
 *
 * - SETUP_TOKEN from env: wrong/missing token → 401 (no migration, nothing created)
 * - Missing ADMIN_PASSWORD → 400 (no admin is created or updated)
 * - If the admin already exists → 200 "admin_reset": password (and email, when
 *   ADMIN_EMAIL differs) is updated from the env. No migration failure, no seed.
 * - Otherwise (fresh install) → 201 "set_up": company + admin + demo data are seeded.
 *   Requires ADMIN_EMAIL.
 *
 * The migration runs idempotently before either path touches the DB.
 * No secrets are ever returned.
 */
export async function POST(req: Request) {
  try {
    const presented = extractBearer(req);
    if (!isValidSetupToken(presented, process.env.SETUP_TOKEN)) {
      return unauthorized('Neveljaven ali manjkajoč SETUP_TOKEN.');
    }

    const adminEmail = (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD ?? '';
    const companyName = (process.env.COMPANY_NAME ?? '').trim() || 'Vzorčno Podjetje';
    const adminFirstName = process.env.ADMIN_FIRST_NAME;
    const adminLastName = process.env.ADMIN_LAST_NAME;

    if (!adminPassword.trim()) {
      return badRequest('ADMIN_PASSWORD ni nastavljen v okoljski spremenljivki — setup ni mogoč.');
    }

    // ── 1) probe for the admin (table may not exist yet — treat probe errors as /fresh/).
    let existingAdmin: ExistingAdminRow | null;
    try {
      const rows = await query<ExistingAdminRow>(
        "SELECT id, company_id, email FROM users WHERE role = 'SUPER_ADMIN' ORDER BY created_at ASC LIMIT 1",
      );
      existingAdmin = rows[0] ?? null;
    } catch {
      existingAdmin = null; // table not migrated yet — fall through to the fresh path (migration runs there).
    }

    if (existingAdmin) {
      // ── reset path: password (+ email) is refreshed from env ────────────────
      try {
        await exec(MIGRATION_SQL);
      } catch (err) {
        console.error('setup migration error', err);
        return json({ error: 'Napaka pri migraciji baze podatkov.' }, 500);
      }

      try {
        const result = await resetSuperAdmin(existingAdmin, {
          adminEmail: adminEmail || null,
          adminPassword,
          adminFirstName,
          adminLastName,
        });
        return json({
          status: 'admin_reset',
          message: 'Admin geslo (in e-pošta) posodobljena(o).',
          email: result.newEmail,
          emailChanged: result.oldEmail !== result.newEmail,
        }, 200);
      } catch (err) {
        if (err instanceof AdminConflictError) return badRequest(err.message);
        console.error('setup admin reset error', err);
        return json({ error: 'Napaka ob ponastavitvi admina.' }, 500);
      }
    }

    // ── fresh path: migration + seed ──────────────────────────────────────────
    if (!adminEmail) {
      return badRequest('ADMIN_EMAIL ni nastavljen v okoljski spremenljivki — setup ni mogoč.');
    }

    try {
      await exec(MIGRATION_SQL);
    } catch (err) {
      console.error('setup migration error', err);
      return json({ error: 'Napaka pri migraciji baze podatkov.' }, 500);
    }

    const result = await runSeed({
      companyName,
      adminEmail,
      adminPassword,
      adminFirstName,
      adminLastName,
    });

    return json({
      status: 'set_up',
      message: 'Nastavitev uspešna.',
      company: { name: result.companyName, slug: result.companySlug },
      adminEmail: result.adminEmail,
      adminUpserted: result.adminUpserted,
      demoLeadsCreated: result.demoLeadsCreated,
      demoQuoteCreated: result.demoQuoteCreated,
    }, 201);
  } catch (err) {
    if (err instanceof Error && err.name === 'AuthError') return unauthorized(err.message);
    console.error('setup error', err);
    return json({ error: 'Napaka setup-a.' }, 500);
  }
}
