import { exec, query } from '@/lib/db';
import { json, badRequest, unauthorized } from '@/lib/http';
import { MIGRATION_SQL } from '@/lib/migration-sql';
import { runSeed } from '@/lib/seed-core';
import { extractBearer, isValidSetupToken } from '@/lib/setup-token';

export const runtime = 'nodejs';
export const maxDuration = 60;

/**
 * POST /api/setup — one-call protected setup.
 *
 * Body: (none). Headers: Authorization: Bearer <SETUP_TOKEN>
 *
 * - SETUP_TOKEN from env: wrong/missing token → 401
 * - Missing ADMIN_EMAIL / ADMIN_PASSWORD → 400 (no admin is created)
 * - Migration runs idempotently (safe to re-run)
 * - If the admin account already exists → 200 "already_set_up" (self-disable)
 * - Otherwise company + admin + demo data are seeded → 201 "set_up"
 *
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

    if (!adminEmail) {
      return badRequest('ADMIN_EMAIL ni nastavljen v okoljski spremenljivki — setup ni mogoč.');
    }
    if (!adminPassword.trim()) {
      return badRequest('ADMIN_PASSWORD ni nastavljen v okoljski spremenljivki — setup ni mogoč, zato admin ni ustvarjen.');
    }

    // ── 1) migration (idempotent) ──────────────────────────────────────────
    try {
      await exec(MIGRATION_SQL);
    } catch (err) {
      console.error('setup migration error', err);
      return json({ error: 'Napaka pri migraciji baze podatkov.' }, 500);
    }

    // ── 2) self-disable: admin already exists? ─────────────────────────────
    const existingAdmin = await query<{ id: string }>(
      'SELECT id FROM users WHERE lower(email) = $1 LIMIT 1',
      [adminEmail],
    );
    if (existingAdmin.length) {
      return json({
        status: 'already_set_up',
        message: 'Že nastavljeno — admin uporabnik že obstaja. Setup ni dovoljen ponovno.',
      }, 200);
    }

    // ── 3) seed (company + admin + demo data) ──────────────────────────────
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
