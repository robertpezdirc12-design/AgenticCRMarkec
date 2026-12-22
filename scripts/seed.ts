import { db } from '../src/lib/db';
import { runSeed } from '../src/lib/seed-core';

/**
 * Seed hosted Postgres (Vercel Neon) with:
 *  - one demo company (generic services) + admin user
 *  - demo inquiries (leads) so the preview can be click-tested without real data
 *  - demo quotes
 * Idempotent: re-running updates (upserts) and never duplicates leads/quotes.
 *
 * Usage: DATABASE_URL=... ADMIN_EMAIL=... ADMIN_PASSWORD=... tsx scripts/seed.ts
 *
 * ADMIN_PASSWORD is REQUIRED — there is no default password in the code.
 */

async function main() {
  const companyName = process.env.COMPANY_NAME ?? 'Vzorčno Podjetje';
  const adminEmail = (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD ?? '';
  const adminFirstName = process.env.ADMIN_FIRST_NAME;
  const adminLastName = process.env.ADMIN_LAST_NAME;

  if (!adminEmail) { console.error('❌ ADMIN_EMAIL je obvezen.'); process.exit(1); }
  if (!adminPassword.trim()) { console.error('❌ ADMIN_PASSWORD je obvezen — ni privzetega gesla.'); process.exit(1); }

  const result = await runSeed({ companyName, adminEmail, adminPassword, adminFirstName, adminLastName });

  console.log(`✅ Company "${result.companyName}" (${result.companySlug}) — admin ${result.adminEmail} (${result.adminUpserted})`);
  if (result.demoLeadsCreated) console.log(`✅ Demo povpraševanja ustvarjena: ${result.demoLeadsCreated}`);
  if (result.demoQuoteCreated) console.log('✅ Demo ponudba ustvarjena.');

  await db().end();
  console.log('✅ Seed končano.');
}

main().catch((err) => {
  console.error('❌ Seed napaka:', err?.message ?? err);
  process.exit(1);
});
