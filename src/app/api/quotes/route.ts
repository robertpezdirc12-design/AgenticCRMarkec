import { query } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { json, badRequest, unauthorized, notFound } from '@/lib/http';

export const runtime = 'nodejs';

function nextQuoteNumber(count: number): string {
  const year = new Date().getFullYear();
  return `PON-${year}-${String(count + 1).padStart(4, '0')}`;
}

async function getQuoteItems(quoteId: string) {
  return query(
    'SELECT id, description, quantity, unit_price_minor, line_total_minor FROM "quote_line_items" WHERE quote_id = $1 ORDER BY id ASC',
    [quoteId]
  );
}

function shapeQuote(r: any, items: any[] = []) {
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

/** GET /api/quotes — list */
export async function GET(req: Request) {
  try {
    const payload = await requireAuth(req);
    const url = new URL(req.url);
    const status = url.searchParams.get('status');
    const params: unknown[] = [payload.companyId];
    const where = ['q.company_id = $1'];
    if (status && status !== 'ALL') { params.push(status); where.push(`q.status = $${params.length}`); }

    const rows = await query(`
      SELECT q.*, c.display_name AS contact_display_name, c.phone_number AS contact_phone,
             l.title AS lead_title, l.status AS lead_status
      FROM "quotes" q
      LEFT JOIN "contacts" c ON c.id = q.contact_id
      LEFT JOIN "leads" l ON l.id = q.lead_id
      WHERE ${where.join(' AND ')}
      ORDER BY q.created_at DESC LIMIT 200`, params);

    const quotes = await Promise.all(rows.map(async (r: any) => {
      const items = await getQuoteItems(r.id);
      return shapeQuote(r, items);
    }));
    return json({ quotes });
  } catch (err) {
    if (err instanceof Error && err.name === 'AuthError') return unauthorized(err.message);
    console.error('quotes GET error', err);
    return json({ error: 'Napaka branja ponudb.' }, 500);
  }
}

/** POST /api/quotes — create a quote */
export async function POST(req: Request) {
  try {
    const payload = await requireAuth(req);
    const body = await req.json().catch(() => ({}));

    const title = String(body.title ?? '').trim() || 'Ponudba';
    const lineItems: Array<{ description: string; quantity: number; unitPriceMinor: number }> = Array.isArray(body.lineItems) ? body.lineItems : [];
    if (!lineItems.length) return badRequest('Dodati morate vsaj eno postavko.');

    const subtotal = lineItems.reduce((acc, li) => acc + Math.round(li.quantity * li.unitPriceMinor), 0);
    const discount = Number(body.discount ?? 0) || 0;
    const taxBps = Number(body.taxBps ?? 0) || 0;
    const tax = Math.round((subtotal - discount) * (taxBps / 10000));
    const total = Math.max(0, subtotal - discount + tax);

    const [countRow] = await query<{ count: string }>(
      'SELECT count(*)::text AS count FROM "quotes" WHERE company_id = $1',
      [payload.companyId]
    );
    const quoteNumber = String(body.quoteNumber ?? nextQuoteNumber(Number(countRow?.count ?? 0)));

    // Prefer assigned lead (validated to this company) — leads carry inquiry/contact.
    const leadId = typeof body.leadId === 'string' ? body.leadId.trim() : null;
    if (leadId) {
      const [lead] = await query('SELECT id, contact_id FROM "leads" WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL LIMIT 1', [leadId, payload.companyId]);
      if (!lead) return notFound('Povpraševanje ni bilo najdeno.');
    }

    const [quote] = await query<{ id: string }>(
      `INSERT INTO "quotes" (company_id, contact_id, lead_id, quote_number, status, title, description, subtotal, discount, tax_bps, tax, total, currency, valid_until)
       VALUES ($1, $2, $3, $4, 'DRAFT', $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING id`,
      [
        payload.companyId,
        body.contactId ?? null,
        leadId,
        quoteNumber,
        title,
        body.description ?? null,
        subtotal,
        discount,
        taxBps,
        tax,
        total,
        body.currency ?? 'EUR',
        body.validUntil ?? null,
      ]
    );
    if (!quote) return json({ error: 'Napaka pri shranjevanju ponudbe.' }, 500);

    for (const li of lineItems) {
      await query(
        'INSERT INTO "quote_line_items" (quote_id, description, quantity, unit_price_minor, line_total_minor) VALUES ($1, $2, $3, $4, $5)',
        [quote.id, li.description, li.quantity, li.unitPriceMinor, Math.round(li.quantity * li.unitPriceMinor)]
      );
    }

    const [created] = await query('SELECT * FROM "quotes" WHERE id = $1 LIMIT 1', [quote.id]);
    const items = await getQuoteItems(quote.id);
    return json({ quote: shapeQuote(created, items) }, 201);
  } catch (err) {
    if (err instanceof Error && err.name === 'AuthError') return unauthorized(err.message);
    console.error('quotes POST error', err);
    return json({ error: 'Napaka shranjevanja ponudbe.' }, 500);
  }
}
