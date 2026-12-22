import { query } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { json, badRequest, unauthorized, notFound } from '@/lib/http';

export const runtime = 'nodejs';

function parseInquiry(raw: unknown) {
  try {
    const p = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return p && typeof p === 'object' ? p : {};
  } catch {
    return {};
  }
}

async function getLead(companyId: string, id: string) {
  const [r] = await query(
    `SELECT l.*, c.phone_number AS contact_phone, c.display_name AS contact_display_name,
            c.first_name AS contact_first_name, c.last_name AS contact_last_name,
            c.email AS contact_email, c.address AS contact_address, c.notes AS contact_notes
     FROM "leads" l LEFT JOIN "contacts" c ON c.id = l.contact_id
     WHERE l.id = $1 AND l.company_id = $2 AND l.deleted_at IS NULL LIMIT 1`,
    [id, companyId]
  );
  return r ?? null;
}

function shape(r: any) {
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

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const payload = await requireAuth(req);
    const { id } = await ctx.params;
    const r = await getLead(payload.companyId, id);
    if (!r) return notFound('Povpraševanje ni bilo najdeno.');
    const quotes = await query(
      'SELECT id, quote_number, status, title, total, currency, sent_at, accepted_at, rejected_at, created_at FROM "quotes" WHERE lead_id = $1 AND company_id = $2 ORDER BY created_at DESC',
      [id, payload.companyId]
    );
    return json({ lead: shape(r), quotes });
  } catch (err) {
    if (err instanceof Error && err.name === 'AuthError') return unauthorized(err.message);
    console.error('lead GET error', err);
    return json({ error: 'Napaka branja povpraševanja.' }, 500);
  }
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const payload = await requireAuth(req);
    const { id } = await ctx.params;
    const existing = await getLead(payload.companyId, id);
    if (!existing) return notFound('Povpraševanje ni bilo najdeno.');

    const body = await req.json().catch(() => ({}));
    const updates: Array<[string, unknown]> = [];
    if (typeof body.title === 'string' && body.title.trim()) updates.push(['title', body.title.trim()]);
    if (typeof body.status === 'string' && body.status.trim()) updates.push(['status', body.status]);
    if (typeof body.priority === 'string' && body.priority.trim()) updates.push(['priority', body.priority]);
    if (typeof body.notes === 'string') updates.push(['notes', body.notes || null]);
    if (body.inquiry && typeof body.inquiry === 'object') updates.push(['inquiry', JSON.stringify(body.inquiry)]);
    if (body.estimatedValue !== undefined) updates.push(['estimated_value', body.estimatedValue === null || body.estimatedValue === '' ? null : Number(body.estimatedValue)]);
    if (typeof body.currency === 'string') updates.push(['currency', body.currency]);
    if (body.expectedCloseAt !== undefined) updates.push(['expected_close_at', body.expectedCloseAt || null]);
    if (body.nextActionAt !== undefined) updates.push(['next_action_at', body.nextActionAt || null]);
    if (body.status === 'WON' && !existing.won_at) updates.push(['won_at', new Date().toISOString()]);
    if (body.status === 'LOST' && !existing.lost_at) updates.push(['lost_at', new Date().toISOString()]);

    if (!updates.length) return badRequest('Ni sprememb za shranjevanje.');

    // $1 = lead id, $2 = company_id, $3.. = update values
    const setClause = updates.map((u, i) => `${u[0]} = $${i + 3}`).join(', ');
    const params = [id, payload.companyId, ...updates.map((u) => u[1])];

    const sql = `UPDATE "leads" SET ${setClause}, updated_at = now() WHERE id = $1 AND company_id = $2`;
    await query(sql, params);

    const updated = await getLead(payload.companyId, id);
    return json({ lead: shape(updated) });
  } catch (err) {
    if (err instanceof Error && err.name === 'AuthError') return unauthorized(err.message);
    console.error('lead PATCH error', err);
    return json({ error: 'Napaka posodobitve povpraševanja.' }, 500);
  }
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const payload = await requireAuth(req);
    const { id } = await ctx.params;
    await query(
      'UPDATE "leads" SET deleted_at = now(), updated_at = now() WHERE id = $1 AND company_id = $2',
      [id, payload.companyId]
    );
    return json({ ok: true });
  } catch (err) {
    if (err instanceof Error && err.name === 'AuthError') return unauthorized(err.message);
    console.error('lead DELETE error', err);
    return json({ error: 'Napaka brisanja povpraševanja.' }, 500);
  }
}
