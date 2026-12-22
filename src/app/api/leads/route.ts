import { query } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { json, badRequest, unauthorized } from '@/lib/http';

export const runtime = 'nodejs';

function parseInquiry(raw: unknown) {
  try {
    const p = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return p && typeof p === 'object' ? p : {};
  } catch {
    return {};
  }
}

function leadRow(r: any) {
  return {
    id: r.id,
    companyId: r.company_id,
    contactId: r.contact_id,
    assignedAgentId: r.assigned_agent_id,
    title: r.title,
    status: r.status,
    source: r.source,
    priority: r.priority,
    notes: r.notes,
    inquiry: parseInquiry(r.inquiry),
    estimatedValue: r.estimated_value,
    currency: r.currency,
    expectedCloseAt: r.expected_close_at,
    nextActionAt: r.next_action_at,
    wonAt: r.won_at,
    lostAt: r.lost_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    deletedAt: r.deleted_at,
    contact: r.contact_id ? {
      id: r.contact_id,
      phoneNumber: r.contact_phone,
      displayName: r.contact_display_name,
      firstName: r.contact_first_name,
      lastName: r.contact_last_name,
      email: r.contact_email,
      address: r.contact_address,
      notes: r.contact_notes,
    } : null,
  };
}

/** GET /api/leads — list + optional filters ?status=&q= */
export async function GET(req: Request) {
  try {
    const payload = await requireAuth(req);
    const url = new URL(req.url);
    const status = url.searchParams.get('status');
    const q = (url.searchParams.get('q') ?? '').trim();
    const limit = Math.min(200, Math.max(1, Number(url.searchParams.get('limit') ?? 100)));
    const offset = Math.max(0, Number(url.searchParams.get('offset') ?? 0));

    const where = ['l.company_id = $1', 'l.deleted_at IS NULL'];
    const params: unknown[] = [payload.companyId];
    let n = 2;
    if (status && status !== 'ALL') { where.push(`l.status = $${n++}`); params.push(status); }
    if (q) {
      where.push(`(lower(l.title) LIKE $${n} OR lower(c.display_name) LIKE $${n} OR lower(c.phone_number) LIKE $${n} OR lower(c.email) LIKE $${n})`);
      params.push(`%${q.toLowerCase()}%`);
      n++;
    }
    const whereClause = `WHERE ${where.join(' AND ')}`;

    const rows = await query(`
      SELECT l.*, c.phone_number AS contact_phone, c.display_name AS contact_display_name,
             c.first_name AS contact_first_name, c.last_name AS contact_last_name,
             c.email AS contact_email, c.address AS contact_address, c.notes AS contact_notes
      FROM "leads" l
      LEFT JOIN "contacts" c ON c.id = l.contact_id
      ${whereClause}
      ORDER BY l.created_at DESC
      LIMIT $${n++} OFFSET $${n}`, [...params, limit, offset]);

    const total = (await query<{ count: string }>(`
      SELECT count(*)::text AS count FROM "leads" l
      LEFT JOIN "contacts" c ON c.id = l.contact_id
      ${whereClause}`, params))[0];

    return json({ leads: rows.map(leadRow), total: Number(total?.count ?? 0), limit, offset });
  } catch (err) {
    if (err instanceof Error && err.name === 'AuthError') return unauthorized(err.message);
    console.error('leads GET error', err);
    return json({ error: 'Napaka branja povpraševanj.' }, 500);
  }
}

/** POST /api/leads — create a lead */
export async function POST(req: Request) {
  try {
    const payload = await requireAuth(req);
    const body = await req.json().catch(() => ({}));

    const contactPhone = String(body.phoneNumber ?? body?.inquiry?.telefon ?? '').trim();
    const title = String(body.title ?? body?.inquiry?.kaj ?? '').trim();
    if (!title) return badRequest('Naslov ali kaj potrebuje stranka sta obvezna.');

    const inquiry = {
      kaj: String(body?.inquiry?.kaj ?? body.title ?? '').trim() || null,
      kje: String(body?.inquiry?.kje ?? body.address ?? '').trim() || null,
      kdaj: String(body?.inquiry?.kdaj ?? '').trim() || null,
      ime: String(body?.inquiry?.ime ?? body.displayName ?? '').trim() || null,
      telefon: contactPhone || null,
    };

    // find-or-create the contact
    let contactId: string | null = null;
    if (contactPhone) {
      const existing = await query<{ id: string }>(
        'SELECT id FROM "contacts" WHERE company_id = $1 AND phone_number = $2 LIMIT 1',
        [payload.companyId, contactPhone]
      );
      if (existing[0]) {
        contactId = existing[0].id;
        await query('UPDATE "contacts" SET display_name = COALESCE($3, display_name), first_name = COALESCE($4, first_name), last_name = COALESCE($5, last_name), address = COALESCE($6, address), notes = COALESCE($7, notes), updated_at = now() WHERE id = $1 AND company_id = $2', [contactId, payload.companyId, body?.displayName ?? null, body?.firstName ?? null, body?.lastName ?? null, inquiry.kje, body?.notes ?? null]);
      } else {
        const [row] = await query<{ id: string }>(
          'INSERT INTO "contacts" (company_id, phone_number, display_name, first_name, last_name, address, notes) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id',
          [payload.companyId, contactPhone, body?.displayName ?? (inquiry.ime ?? null), body?.firstName ?? null, body?.lastName ?? null, inquiry.kje, body?.notes ?? null]
        );
        contactId = row.id;
      }
    } else {
      // anonymous lead with contact id null
      contactId = null;
    }

    const status = body.status && typeof body.status === 'string' ? body.status : 'NEW';
    const priority = body.priority && typeof body.priority === 'string' ? body.priority : 'MEDIUM';
    const source = body.source && typeof body.source === 'string' ? body.source : 'MANUAL';
    const currency = String(body.currency ?? 'EUR');
    const estimatedValue = typeof body.estimatedValue === 'number' ? body.estimatedValue : (body.estimatedValue ? Number(body.estimatedValue) : null);
    const inquiryJson = JSON.stringify(inquiry);

    const [lead] = await query<{ id: string }>(
      'INSERT INTO "leads" (company_id, contact_id, assigned_agent_id, title, status, source, priority, notes, inquiry, estimated_value, currency, expected_close_at, next_action_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING id',
      [payload.companyId, contactId, payload.sub, title, status, source, priority, body?.notes ?? null, inquiryJson, estimatedValue, currency, body?.expectedCloseAt ?? null, body?.nextActionAt ?? null]
    );

    if (!lead) return json({ error: 'Napaka pri shranjevanju povpraševanja.' }, 500);

    const [created] = await query(
      `SELECT l.*, c.phone_number AS contact_phone, c.display_name AS contact_display_name,
              c.first_name AS contact_first_name, c.last_name AS contact_last_name,
              c.email AS contact_email, c.address AS contact_address, c.notes AS contact_notes
       FROM "leads" l LEFT JOIN "contacts" c ON c.id = l.contact_id
       WHERE l.id = $1 LIMIT 1`,
      [lead.id]
    );
    return json({ lead: leadRow(created) }, 201);
  } catch (err) {
    if (err instanceof Error && err.name === 'AuthError') return unauthorized(err.message);
    console.error('leads POST error', err);
    return json({ error: 'Napaka shranjevanja povpraševanja.' }, 500);
  }
}
