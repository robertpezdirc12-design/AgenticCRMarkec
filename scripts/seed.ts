import { db } from '../src/lib/db';
import bcrypt from 'bcryptjs';

/**
 * Seed hosted Postgres (Vercel Neon) with:
 *  - one demo company (generic services) + default admin user
 *  - demo inquiries (leads) so the preview can be click-tested without real data
 *  - demo quotes
 * Idempotent: re-running updates (upserts) and never duplicates.
 *
 * Usage: DATABASE_URL=... ADMIN_EMAIL=... ADMIN_PASSWORD=... tsx scripts/seed.ts
 */

const DEFAULT_SERVICES = [
  { id: 'svc-1', name: 'Servis', description: 'Osnovna servisna storitev', priceMinor: 4900, unit: 'uro' },
  { id: 'svc-2', name: 'Montažna dela', description: 'Montaža in prva postavljanje', priceMinor: 5900, unit: 'uro' },
  { id: 'svc-3', name: 'Prenova', description: 'Manjše prenovitve', priceMinor: 12900, unit: 'odvisna od velikosti' },
];

async function main() {
  const companyName = process.env.COMPANY_NAME ?? 'Vzorčno Podjetje';
  const adminEmail = (process.env.ADMIN_EMAIL ?? 'admin@example.com').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD ?? 'changeme123';
  const adminFirstName = process.env.ADMIN_FIRST_NAME ?? 'Admin';
  const adminLastName = process.env.ADMIN_LAST_NAME ?? 'User';

  const slug = companyName.toLowerCase().replace(/[^a-z0-9ččšž]+/gi, '-').replace(/^-+|-+$/g, '') || 'podjetje';
  console.log(`Seeding company "${companyName}" (slug: ${slug})`);

  // ── company (upsert) ─────────────────────────────────────────────────────
  const existingCo = await db().query('SELECT id FROM companies WHERE slug = $1 LIMIT 1', [slug]);
  let companyId: string;
  if (existingCo.rows.length) {
    companyId = existingCo.rows[0].id;
    await db().query(
      'UPDATE companies SET name = $1, activity = $2, services = $3::jsonb, updated_at = now() WHERE id = $4',
      [companyName, 'serviser', JSON.stringify(DEFAULT_SERVICES), companyId]
    );
    console.log('⏭  Company already exists — updated services.');
  } else {
    const res = await db().query(
      `INSERT INTO companies (name, slug, activity, services, timezone, setup_done)
       VALUES ($1, $2, $3, $4::jsonb, $5, true) RETURNING id`,
      [companyName, slug, 'serviser', JSON.stringify(DEFAULT_SERVICES), 'Europe/Ljubljana']
    );
    companyId = res.rows[0].id;
    console.log(`✅ Company created: ${companyName} (${companyId})`);
  }

  // ── admin user (upsert) ───────────────────────────────────────────────────
  const existingUser = await db().query('SELECT id FROM users WHERE company_id = $1 AND lower(email) = $2 LIMIT 1', [companyId, adminEmail]);
  if (existingUser.rows.length) {
    const hash = await bcrypt.hash(adminPassword, 12);
    await db().query(
      'UPDATE users SET password_hash = $1, first_name = $2, last_name = $3, role = $4, is_active = true, updated_at = now() WHERE id = $5',
      [hash, adminFirstName, adminLastName, 'SUPER_ADMIN', existingUser.rows[0].id]
    );
    console.log('⏭  Admin user already exists — refreshed password.');
  } else {
    const hash = await bcrypt.hash(adminPassword, 12);
    await db().query(
      'INSERT INTO users (company_id, email, password_hash, first_name, last_name, role, is_active) VALUES ($1, $2, $3, $4, $5, $6, true)',
      [companyId, adminEmail, hash, adminFirstName, adminLastName, 'SUPER_ADMIN']
    );
    console.log(`✅ Admin user created: ${adminEmail}`);
  }

  // ── demo leads (only if none exist) ───────────────────────────────────────
  const leadCount = await db().query('SELECT count(*)::int AS c FROM leads WHERE company_id = $1', [companyId]);
  if (leadCount.rows[0].c === 0) {
    const demo = [
      { title: 'Zamenjava pipe za kopalnico', status: 'NEW', kaj: 'Zamenjava pipe za kopalnico', kje: 'Ljubljana, Trnova 12', kdaj: 'Naslednji teden', ime: 'Luka Novak', telefon: '+386 41 234 567', estimatedValue: 290 },
      { title: 'Servis za toplovodni kotel', status: 'CONTACTED', kaj: 'Servis kotla', kje: 'Kranj, Ljubljanska 4', kdaj: 'Ta teden', ime: 'Marina Kovač', telefon: '+386 42 345 678', estimatedValue: 180 },
      { title: 'Prenova kuhinje', status: 'QUALIFIED', kaj: 'Prenova kuhinje', kje: 'Maribor, Ojstrska 9', kdaj: 'Naslednji mesec', ime: 'Ana Petrović', telefon: '+386 43 456 789', estimatedValue: 4500 },
      { title: 'Montaža dvigala', status: 'QUOTE_SENT', kaj: 'Montaža dvigala', kje: 'Celje, Trg 1', kdaj: 'Po 15. januarja', ime: 'Biro Ogrinc', telefon: '+386 44 567 890', estimatedValue: 1200 },
      { title: 'Popravilo stroja', status: 'WON', kaj: 'Popravilo stroja', kje: 'Kranj, Mariborska 3', kdaj: 'Po 5. aprilu', ime: 'ETA-servis', telefon: '+386 45 678 901', estimatedValue: 320 },
    ];
    for (const d of demo) {
      const contactPhone = d.telefon;
      const c = await db().query('SELECT id FROM contacts WHERE company_id = $1 AND phone_number = $2 LIMIT 1', [companyId, contactPhone]);
      let contactId: string;
      if (c.rows[0]) {
        contactId = c.rows[0].id;
      } else {
        const res = await db().query(
          'INSERT INTO contacts (company_id, phone_number, display_name, address) VALUES ($1, $2, $3, $4) RETURNING id',
          [companyId, contactPhone, d.ime, d.kje]
        );
        contactId = res.rows[0].id;
      }
      const inquiry = JSON.stringify({ kaj: d.kaj, kje: d.kje, kdaj: d.kdaj, ime: d.ime, telefon: d.telefon });
      await db().query(
        `INSERT INTO leads (company_id, contact_id, title, status, source, priority, inquiry, estimated_value, currency)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9)`,
        [companyId, contactId, d.title, d.status, 'AI_CHAT', 'MEDIUM', inquiry, d.estimatedValue, 'EUR']
      );
    }
    console.log('✅ Demo povpraševanja ustvarjena.');
  } else {
    console.log('⏭  Podjetju so že tam povpraševanja — preskočen demo.');
  }

  // ── demo quote (only if none exist) ───────────────────────────────────────
  const qCount = await db().query('SELECT count(*)::int AS c FROM quotes WHERE company_id = $1', [companyId]);
  if (qCount.rows[0].c === 0) {
    const lead = await db().query(
      'SELECT id FROM leads WHERE company_id = $1 ORDER BY created_at DESC LIMIT 1',
      [companyId]
    );
    const quoteId = await db().query(
      `INSERT INTO quotes (company_id, lead_id, quote_number, status, title, description, subtotal, discount, tax_bps, tax, total, currency)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING id`,
      [companyId, lead.rows[0]?.id, 'PON-2026-0001', 'SENT', 'Ponudba za demo podjetje', 'Pilotna ponudba.', 49000, 0, 2200, 10780, 59780, 'EUR']
    );
    await db().query(
      `INSERT INTO quote_line_items (quote_id, description, quantity, unit_price_minor, line_total_minor) VALUES ($1, $2, $3, $4, $5)`,
      [quoteId.rows[0].id, 'Servis', 1, 49000, 49000]
    );
    console.log('✅ Demo ponudba ustvarjena.');
  } else {
    console.log('⏭  Podjetju so že tam ponudbe — preskočen demo.');
  }

  await db().end();
  console.log('✅ Seed končano.');
}

main().catch((err) => {
  console.error('❌ Seed napaka:', err?.message ?? err);
  process.exit(1);
});
