import { query } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { json, badRequest, unauthorized, notFound } from '@/lib/http';
import { buildSystemPrompt, extractInquiry, aiConfigured, AiUnavailableError } from '@/lib/ai';

export const runtime = 'nodejs';
export const maxDuration = 60;

interface ConversationRow { id: string; company_id: string; contact_id: string | null; status: string }

interface InquiryFields { kaj: string | null; kje: string | null; kdaj: string | null; ime: string | null; telefon: string | null }

function shape(iy: InquiryFields) {
  return {
    kaj: iy.kaj,
    kje: iy.kje,
    kdaj: iy.kdaj,
    ime: iy.ime,
    telefon: iy.telefon,
  };
}

/**
 * POST /api/chat/confirm — human confirms the drafted inquiry.
 * Body: { conversationId, confirm: true, createQuote?: bool, quote?: { title?, lineItems? } }
 * Returns: { lead, quote?, ok: true }
 */
export async function POST(req: Request) {
  try {
    const payload = await requireAuth(req);
    const body = await req.json().catch(() => ({}));
    if (!body?.conversationId) return badRequest('conversationId je obvezen.');

    const [conv] = await query<ConversationRow>(
      'SELECT id, company_id, contact_id, status FROM "conversations" WHERE id = $1 AND company_id = $2 LIMIT 1',
      [body.conversationId, payload.companyId]
    );
    if (!conv) return notFound('Pogovor ni bil najden.');

    // Idempotency: this conversation may already have a lead from the
    // automatic chat flow — return it instead of creating a duplicate.
    const [metaRow] = await query<{ metadata: unknown }>(
      'SELECT metadata FROM "conversations" WHERE id = $1 AND company_id = $2 LIMIT 1',
      [conv.id, payload.companyId],
    );
    let existingLeadId: string | null = null;
    let existingQuoteId: string | null = null;
    try {
      const meta = typeof metaRow?.metadata === 'string' ? JSON.parse(metaRow.metadata) : metaRow?.metadata;
      existingLeadId = (meta?.lead_id as string) ?? null;
      existingQuoteId = (meta?.quote_id as string) ?? null;
    } catch { existingLeadId = null; existingQuoteId = null; }

    if (existingLeadId) {
      const [lead] = await query('SELECT id, title, status, inquiry, created_at FROM "leads" WHERE id = $1 AND company_id = $2 LIMIT 1', [existingLeadId, payload.companyId]);
      let existingQuote: any = null;
      if (existingQuoteId) {
        const [q] = await query('SELECT id, quote_number, status, title, total, currency, description, valid_until, created_at FROM "quotes" WHERE id = $1 LIMIT 1', [existingQuoteId]);
        if (q) existingQuote = { id: q.id, quoteNumber: q.quote_number, status: q.status, title: q.title, total: q.total, currency: q.currency, description: q.description, validUntil: q.valid_until, createdAt: q.created_at };
      }
      return json({
        ok: true,
        alreadyExisted: true,
        lead: lead
          ? { id: lead.id, title: lead.title, status: lead.status, inquiry: (() => { try { return JSON.parse(lead.inquiry); } catch { return {}; } })(), createdAt: lead.created_at }
          : null,
        quote: existingQuote,
      }, 200);
    }

    // load company
    const [company] = await query<{ id: string; name: string; activity: string; services: unknown; ai_prompt: string | null }>(
      'SELECT id, name, activity, services, ai_prompt FROM "companies" WHERE id = $1 LIMIT 1',
      [payload.companyId]
    );
    const services = (() => {
      try { const p = typeof company?.services === 'string' ? JSON.parse(company.services) : company?.services; return Array.isArray(p) ? p : []; } catch { return []; }
    })();

    // history
    const history = await query<{ direction: string; body: string | null }>(
      'SELECT direction, body FROM "messages" WHERE conversation_id = $1 ORDER BY created_at ASC',
      [conv.id]
    );
    const historyForAi = history
      .filter((m) => m.body?.trim())
      .map((m) => ({ role: (m.direction === 'INBOUND' ? 'user' : 'assistant') as 'user' | 'assistant', content: m.body as string }));

    // extract inquiry
    let inquiry: InquiryFields = { kaj: null, kje: null, kdaj: null, ime: null, telefon: null };
    if (aiConfigured()) {
      try {
        inquiry = await extractInquiry({
          system: buildSystemPrompt({ companyName: company.name, activity: company.activity, services, aiPromptOverride: company.ai_prompt }),
          conversation: historyForAi.map((m) => ({ role: m.role, content: m.content })),
        });
      } catch (err) {
        if (err instanceof AiUnavailableError) inquiry = { ...inquiry };
      }
    }

    // human confirmation: merge inquiry from body (if provided) with AI-extracted
    const bodyInquiry = (body?.inquiry ?? {}) as Partial<InquiryFields>;
    inquiry = {
      kaj: (bodyInquiry.kaj ?? inquiry.kaj ?? null),
      kje: (bodyInquiry.kje ?? inquiry.kje ?? null),
      kdaj: (bodyInquiry.kdaj ?? inquiry.kdaj ?? null),
      ime: (bodyInquiry.ime ?? inquiry.ime ?? null),
      telefon: (bodyInquiry.telefon ?? inquiry.telefon ?? null),
    };

    if (!inquiry.kaj && !inquiry.ime) {
      return badRequest('Povpraševanje še ni dovolj zbrano. Zberi KAJ in IME, preden potrdiš.');
    }

    // find or create contact
    let contactId: string | null = null;
    if (inquiry.telefon) {
      const existing = await query<{ id: string }>(
        'SELECT id FROM "contacts" WHERE company_id = $1 AND phone_number = $2 LIMIT 1',
        [payload.companyId, inquiry.telefon]
      );
      if (existing[0]) {
        contactId = existing[0].id;
        await query('UPDATE "contacts" SET display_name = COALESCE($3, display_name), first_name = COALESCE($4, first_name), last_name = COALESCE($5, last_name), address = COALESCE($6, address), updated_at = now() WHERE id = $1 AND company_id = $2', [contactId, payload.companyId, inquiry.ime, inquiry.ime?.split(' ')[0] ?? null, inquiry.ime?.split(' ').slice(1).join(' ') ?? null, inquiry.kje]);
      } else {
        const firstName = inquiry.ime?.split(' ')[0] ?? null;
        const lastName = inquiry.ime?.split(' ').slice(1).join(' ').trim() || null;
        const [contact] = await query<{ id: string }>(
          'INSERT INTO "contacts" (company_id, phone_number, display_name, first_name, last_name, address) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
          [payload.companyId, inquiry.telefon, inquiry.ime, firstName, lastName, inquiry.kje]
        );
        contactId = contact.id;
      }
    }

    // create or update the lead
    const title = inquiry.kaj ? `${inquiry.kaj}` : `Povpraševanje — ${inquiry.ime ?? 'stranka'}`;
    const inquiryJson = JSON.stringify(shape(inquiry));
    const [lead] = await query<{ id: string }>(
      'INSERT INTO "leads" (company_id, contact_id, assigned_agent_id, title, status, source, priority, inquiry, notes) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id',
      [payload.companyId, contactId, payload.sub, title, 'NEW', 'AI_CHAT', 'MEDIUM', inquiryJson, null]
    );

    // mark conversation RESOLVED
    await query('UPDATE "conversations" SET status = $1, last_message_at = now(), updated_at = now() WHERE id = $2 AND company_id = $3', ['RESOLVED', conv.id, payload.companyId]);

    // Optionally create a draft quote
    let quote: any = null;
    if (body?.createQuote === true && Array.isArray(body?.lineItems) && body.lineItems.length) {
      const items = body.lineItems.map((li: any) => ({
        description: String(li.description ?? '').trim(),
        quantity: Number(li.quantity ?? 1) || 1,
        unitPriceMinor: Number(li.unitPriceMinor ?? li.unitPrice ?? 0) || 0,
      })).filter((i: any) => i.description);
      if (items.length) {
        const subtotal = items.reduce((a: number, i: any) => a + Math.round(i.quantity * i.unitPriceMinor), 0);
        const discount = Number(body?.discount ?? 0) || 0;
        const taxBps = Number(body?.taxBps ?? 0) || 0;
        const tax = Math.round((subtotal - discount) * (taxBps / 10000));
        const total = Math.max(0, subtotal - discount + tax);
        const [countRow] = await query<{ count: string }>('SELECT count(*)::text AS count FROM "quotes" WHERE company_id = $1', [payload.companyId]);
        const year = new Date().getFullYear();
        const quoteNumber = `PON-${year}-${String(Number(countRow?.count ?? 0) + 1).padStart(4, '0')}`;
        const [q] = await query<{ id: string }>(
          `INSERT INTO "quotes" (company_id, contact_id, lead_id, quote_number, status, title, description, subtotal, discount, tax_bps, tax, total, currency, valid_until)
           VALUES ($1, $2, $3, $4, 'DRAFT', $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING id`,
          [payload.companyId, contactId, lead?.id ?? null, quoteNumber, `Ponudba — ${title}`, `Za ${inquiry.ime ?? 'stranko'}`, subtotal, discount, taxBps, tax, total, 'EUR', body?.validUntil ?? null]
        );
        for (const li of items) {
          await query('INSERT INTO "quote_line_items" (quote_id, description, quantity, unit_price_minor, line_total_minor) VALUES ($1, $2, $3, $4, $5)', [q.id, li.description, li.quantity, li.unitPriceMinor, Math.round(li.quantity * li.unitPriceMinor)]);
        }
        const [quoteCreated] = await query('SELECT id, quote_number, status, title, total, currency, description, valid_until, created_at FROM "quotes" WHERE id = $1 LIMIT 1', [q.id]);
        quote = {
          id: quoteCreated.id,
          quoteNumber: quoteCreated.quote_number,
          status: quoteCreated.status,
          title: quoteCreated.title,
          total: quoteCreated.total,
          currency: quoteCreated.currency,
          description: quoteCreated.description,
          validUntil: quoteCreated.valid_until,
          createdAt: quoteCreated.created_at,
        };
      }
    }

    // note the confirmation
    await query('INSERT INTO "messages" (company_id, conversation_id, direction, body, is_ai_generated) VALUES ($1, $2, $3, $4, $5)', [payload.companyId, conv.id, 'OUTBOUND', `Povpraševanje po konfirmaciji shranjeno: ${title}.`, false]);

    const [createdLead] = await query('SELECT id, title, status, inquiry, created_at FROM "leads" WHERE id = $1 LIMIT 1', [lead.id]);

    return json({
      ok: true,
      lead: {
        id: createdLead.id,
        title: createdLead.title,
        status: createdLead.status,
        inquiry: (() => { try { return JSON.parse(createdLead.inquiry); } catch { return {}; } })(),
        createdAt: createdLead.created_at,
      },
      quote: quote ?? null,
    }, 201);
  } catch (err) {
    if (err instanceof Error && err.name === 'AuthError') return unauthorized(err.message);
    console.error('chat confirm error', err);
    return json({ error: 'Napaka potrjevanja pogovora.' }, 500);
  }
}

