import { query } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { json, badRequest, unauthorized, notFound } from '@/lib/http';

export const runtime = 'nodejs';

async function getQuote(companyId: string, id: string) {
  const [r] = await query(
    `SELECT q.*, c.display_name AS contact_display_name, c.phone_number AS contact_phone,
            l.title AS lead_title, l.status AS lead_status
     FROM "quotes" q
     LEFT JOIN "contacts" c ON c.id = q.contact_id
     LEFT JOIN "leads" l ON l.id = q.lead_id
     WHERE q.id = $1 AND q.company_id = $2 LIMIT 1`,
    [id, companyId]
  );
  return r ?? null;
}

async function getItems(quoteId: string) {
  return query(
    'SELECT id, description, quantity, unit_price_minor, line_total_minor FROM "quote_line_items" WHERE quote_id = $1 ORDER BY id ASC',
    [quoteId]
  );
}

function shape(r: any, items: any[] = []) {
  return {
    id: r.id,
    companyId: r.company_id,
    contactId: r.contact_id,
    leadId: r.lead_id,
    quoteNumber: r.quote_number,
    status: r.status,
    title: r.title,
    description: r.description,
    subtotal: r.subtotal,
    discount: r.discount,
    taxBps: r.tax_bps,
    tax: r.tax,
    total: r.total,
    currency: r.currency,
    validUntil: r.valid_until,
    sentAt: r.sent_at,
    acceptedAt: r.accepted_at,
    rejectedAt: r.rejected_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    lineItems: items.map((i: any) => ({
      id: i.id,
      description: i.description,
      quantity: i.quantity,
      unitPriceMinor: i.unit_price_minor,
      lineTotalMinor: i.line_total_minor,
    })),
    customer: r.contact_id ? {
      id: r.contact_id,
      phoneNumber: r.contact_phone,
      displayName: r.contact_display_name,
    } : null,
    lead: r.lead_id ? {
      id: r.lead_id,
      title: r.lead_title,
      status: r.lead_status,
    } : null,
  };
}

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const payload = await requireAuth(req);
    const { id } = await ctx.params;
    const r = await getQuote(payload.companyId, id);
    if (!r) return notFound('Ponudba ni bila najdena.');
    const items = await getItems(id);
    return json({ quote: shape(r, items) });
  } catch (err) {
    if (err instanceof Error && err.name === 'AuthError') return unauthorized(err.message);
    console.error('quote GET error', err);
    return json({ error: 'Napaka branja ponudbe.' }, 500);
  }
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const payload = await requireAuth(req);
    const { id } = await ctx.params;
    const existing = await getQuote(payload.companyId, id);
    if (!existing) return notFound('Ponudba ni bila najdena.');

    const body = await req.json().catch(() => ({}));
    const updates: Array<[string, unknown]> = [];
    if (typeof body.title === 'string' && body.title.trim()) updates.push(['title', body.title.trim()]);
    if (typeof body.description === 'string') updates.push(['description', body.description || null]);
    if (typeof body.status === 'string' && body.status.trim()) updates.push(['status', body.status]);
    if (typeof body.validUntil === 'string' || body.validUntil === null) updates.push(['valid_until', body.validUntil ?? null]);
    if (body.sentAt !== undefined) updates.push(['sent_at', body.sentAt ?? null]);
    if (body.acceptedAt !== undefined) updates.push(['accepted_at', body.acceptedAt ?? null]);
    if (typeof body.discount === 'number') updates.push(['discount', body.discount]);

    if (!updates.length) return badRequest('Ni sprememb za shranjevanje.');

    const setClause = updates.map((u, i) => `${u[0]} = $${i + 3}`).join(', ');
    const params = [id, payload.companyId, ...updates.map((u) => u[1])] as any[];
    await query(`UPDATE "quotes" SET ${setClause}, updated_at = now() WHERE id = $1 AND company_id = $2`, params);

    const updated = await getQuote(payload.companyId, id);
    const items = await getItems(id);
    return json({ quote: shape(updated, items) });
  } catch (err) {
    if (err instanceof Error && err.name === 'AuthError') return unauthorized(err.message);
    console.error('quote PATCH error', err);
    return json({ error: 'Napaka posodobitve ponudbe.' }, 500);
  }
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const payload = await requireAuth(req);
    const { id } = await ctx.params;
    await query(
      'DELETE FROM "quotes" WHERE id = $1 AND company_id = $2',
      [id, payload.companyId]
    );
    return json({ ok: true });
  } catch (err) {
    if (err instanceof Error && err.name === 'AuthError') return unauthorized(err.message);
    console.error('quote DELETE error', err);
    return json({ error: 'Napaka brisanja ponudbe.' }, 500);
  }
}
