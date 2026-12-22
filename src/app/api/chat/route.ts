import { query } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { json, badRequest, unauthorized } from '@/lib/http';
import { buildSystemPrompt, chat, extractInquiry, aiConfigured, AiUnavailableError } from '@/lib/ai';

export const runtime = 'nodejs';
export const maxDuration = 60;

interface ConversationRow { id: string; company_id: string; contact_id: string | null }

interface InquiryFields { kaj: string | null; kje: string | null; kdaj: string | null; ime: string | null; telefon: string | null }

function parseMetadata(raw: unknown): Record<string, unknown> {
  try {
    const p = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return p && typeof p === 'object' ? p as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

function nextQuoteNumber(count: number): string {
  const year = new Date().getFullYear();
  return `PON-${year}-${String(count + 1).padStart(4, '0')}`;
}

interface LeadResult {
  id: string;
  title: string;
  status: string;
  alreadyExisted: boolean;
}

interface QuoteResult {
  id: string;
  quoteNumber: string;
  status: string;
  total: number;
  currency: string;
  title: string | null;
  alreadyExisted: boolean;
}

interface InquiryWithId {
  kaj: string;
  kje: string;
  kdaj: string;
  ime: string;
  telefon: string;
}

/**
 * Create a lead + draft quote from a complete inquiry. Idempotent:
 * a conversation with a stored lead_id returns the stored lead and never
 * creates a second one (double-click / replay safe).
 *
 * Returns the lead/quote, or `{ lead: null, quote: null }` when skipped
 * (incomplete inquiry, no lead-claim, or a race lost by another request).
 */
async function createLeadFromInquiry(params: {
  conversationId: string;
  companyId: string;
  userId: string;
  inquiry: InquiryWithId;
  services: Array<{ name?: string; priceMinor?: number; description?: string }>;
  firstName: string | undefined;
  lastName: string | undefined;
}): Promise<{ lead: LeadResult | null; quote: QuoteResult | null }> {
  const { conversationId, companyId, userId, inquiry } = params;

  // ── read the conversation metadata ──────────────────────────────────────
  const rows = await query<{ metadata: unknown }>(
    'SELECT metadata FROM "conversations" WHERE id = $1 AND company_id = $2 LIMIT 1',
    [conversationId, companyId],
  );
  const meta = parseMetadata(rows[0]?.metadata);
  const existingLeadId = typeof meta.lead_id === 'string' ? meta.lead_id : null;

  if (existingLeadId) {
    const [lead] = await query<{ id: string; title: string; status: string }>(
      'SELECT id, title, status FROM "leads" WHERE id = $1 AND company_id = $2 LIMIT 1',
      [existingLeadId, companyId],
    );
    const existingQuoteId = typeof meta.quote_id === 'string' ? meta.quote_id : null;
    let quote: QuoteResult | null = null;
    if (existingQuoteId) {
      const [q] = await query<{ id: string; quote_number: string; status: string; total: number; currency: string; title: string }>(
        'SELECT id, quote_number, status, total, currency, title FROM "quotes" WHERE id = $1 LIMIT 1',
        [existingQuoteId],
      );
      if (q) quote = { id: q.id, quoteNumber: q.quote_number, status: q.status, total: q.total, currency: q.currency, title: q.title, alreadyExisted: true };
    }
    return { lead: lead ? { id: lead.id, title: lead.title, status: lead.status, alreadyExisted: true } : null, quote };
  }

  // ── atomic claim for the conversation (prevents double-click duplicates) ──
  const claimed = await query<{ id: string }>(
    "UPDATE \"conversations\" SET metadata = metadata || jsonb_build_object('lead_claim', 'true') WHERE id = $1 AND company_id = $2 AND metadata->>'lead_claim' IS NULL AND metadata->>'lead_id' IS NULL RETURNING id",
    [conversationId, companyId],
  );
  if (claimed.length === 0) {
    // Another request is in-flight or already finished. Re-read and return what we find.
    const reRows = await query<{ metadata: unknown }>(
      'SELECT metadata FROM "conversations" WHERE id = $1 AND company_id = $2 LIMIT 1',
      [conversationId, companyId],
    );
    const reMeta = parseMetadata(reRows[0]?.metadata);
    const leadId = typeof reMeta.lead_id === 'string' ? reMeta.lead_id : null;
    if (leadId) {
      const [lead] = await query<{ id: string; title: string; status: string }>(
        'SELECT id, title, status FROM "leads" WHERE id = $1 AND company_id = $2 LIMIT 1',
        [leadId, companyId],
      );
      return { lead: lead ? { id: lead.id, title: lead.title, status: lead.status, alreadyExisted: true } : null, quote: null };
    }
    return { lead: null, quote: null };
  }

  try {
    // ── find-or-create contact ─────────────────────────────────────────────
    let contactId: string | null = null;
    const firstName = inquiry.ime?.split(' ')[0] ?? null;
    const lastName = inquiry.ime?.split(' ').slice(1).join(' ').trim() || null;
    const existing = await query<{ id: string }>(
      'SELECT id FROM "contacts" WHERE company_id = $1 AND phone_number = $2 LIMIT 1',
      [companyId, inquiry.telefon],
    );
    if (existing[0]) {
      contactId = existing[0].id;
      await query(
        'UPDATE "contacts" SET display_name = COALESCE($3, display_name), first_name = COALESCE($4, first_name), last_name = COALESCE($5, last_name), address = COALESCE($6, address), updated_at = now() WHERE id = $1 AND company_id = $2',
        [contactId, companyId, inquiry.ime, firstName, lastName, inquiry.kje],
      );
    } else {
      const [contact] = await query<{ id: string }>(
        'INSERT INTO "contacts" (company_id, phone_number, display_name, first_name, last_name, address) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
        [companyId, inquiry.telefon, inquiry.ime, firstName, lastName, inquiry.kje],
      );
      contactId = contact.id;
    }

    // ── lead (status NEW, source AI_CHAT, all inquiry data) ─────────────────
    const title = inquiry.kaj;
    const inquiryJson = JSON.stringify({ kaj: inquiry.kaj, kje: inquiry.kje, kdaj: inquiry.kdaj, ime: inquiry.ime, telefon: inquiry.telefon });
    const [lead] = await query<{ id: string }>(
      'INSERT INTO "leads" (company_id, contact_id, assigned_agent_id, title, status, source, priority, inquiry, notes) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id',
      [companyId, contactId, userId, title, 'NEW', 'AI_CHAT', 'MEDIUM', inquiryJson, null],
    );

    // ── draft quote (amount from the cenik, linked to the lead) ─────────────
    let quote: QuoteResult | null = null;
    const services = params.services ?? [];
    const kajLower = inquiry.kaj.toLowerCase().trim();
    const matched = services.find((s) => {
      const n = (s?.name ?? '').toLowerCase().trim();
      return !!n && (kajLower.includes(n) || n.includes(kajLower));
    }) ?? (services[0] ?? null);
    const priceMinor = typeof matched?.priceMinor === 'number' && matched.priceMinor > 0 ? Math.round(matched.priceMinor) : null;

    if (priceMinor) {
      const [countRow] = await query<{ count: string }>('SELECT count(*)::text AS count FROM "quotes" WHERE company_id = $1', [companyId]);
      const quoteNumber = nextQuoteNumber(Number(countRow?.count ?? 0));
      const [q] = await query<{ id: string }>(
        `INSERT INTO "quotes" (company_id, contact_id, lead_id, quote_number, status, title, description, subtotal, discount, tax_bps, tax, total, currency, valid_until)
         VALUES ($1, $2, $3, $4, 'DRAFT', $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING id`,
        [
          companyId, contactId, lead?.id ?? null, quoteNumber,
          `Ponudba — ${title}`, `Za ${inquiry.ime}`,
          priceMinor, 0, 0, 0, priceMinor, 'EUR', null,
        ],
      );
      await query(
        'INSERT INTO "quote_line_items" (quote_id, description, quantity, unit_price_minor, line_total_minor) VALUES ($1, $2, $3, $4, $5)',
        [q.id, inquiry.kaj, 1, priceMinor, priceMinor],
      );
      const [quoteCreated] = await query('SELECT id, quote_number, status, title, total, currency FROM "quotes" WHERE id = $1 LIMIT 1', [q.id]);
      quote = {
        id: quoteCreated.id,
        quoteNumber: quoteCreated.quote_number,
        status: quoteCreated.status,
        total: quoteCreated.total,
        currency: quoteCreated.currency,
        title: quoteCreated.title,
        alreadyExisted: false,
      };
    }

    // ── persist lead/quote ids on the conversation ──────────────────────────
    await query(
      "UPDATE \"conversations\" SET metadata = (metadata - 'lead_claim') || jsonb_build_object('lead_id', $1::text, 'quote_id', $2::text), updated_at = now() WHERE id = $3 AND company_id = $4",
      [lead!.id, quote?.id ?? null, conversationId, companyId],
    );

    return { lead: { id: lead!.id, title, status: 'NEW', alreadyExisted: false }, quote };
  } catch (err) {
    // Clear the claim so a later retry can create the lead again.
    try {
      await query("UPDATE \"conversations\" SET metadata = metadata - 'lead_claim' WHERE id = $1 AND company_id = $2", [conversationId, companyId]);
    } catch { /* ignore */ }
    throw err;
  }
}

function isCompleteInquiry(i: InquiryFields): i is InquiryWithId {
  return !!(i.kaj?.trim() && i.kje?.trim() && i.kdaj?.trim() && i.ime?.trim() && i.telefon?.trim());
}

/** GET /api/chat?conversationId=... — conversation + full message list */
export async function GET(req: Request) {
  try {
    const payload = await requireAuth(req);
    const url = new URL(req.url);
    const conversationId = url.searchParams.get('conversationId');
    if (!conversationId) return badRequest('conversationId je obvezen.');

    const [conv] = await query<{ id: string; company_id: string; contact_id: string | null; status: string }>(
      `SELECT id, company_id, contact_id, status FROM "conversations" WHERE id = $1 AND company_id = $2 LIMIT 1`,
      [conversationId, payload.companyId]
    );
    if (!conv) return json({ error: 'Pogovor ni bil najden.' }, 404);

    const messages = await query<{ id: string; direction: string; body: string | null; is_ai_generated: boolean; created_at: string }>(
      'SELECT id, direction, body, is_ai_generated, created_at FROM "messages" WHERE conversation_id = $1 ORDER BY created_at ASC',
      [conversationId]
    );
    return json({
      conversation: { id: conv.id, status: conv.status },
      messages: messages.map((m) => ({
        id: m.id,
        role: m.direction === 'INBOUND' ? 'user' : 'assistant',
        body: m.body,
        isAiGenerated: m.is_ai_generated,
        createdAt: m.created_at,
      })),
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AuthError') return unauthorized(err.message);
    console.error('chat GET error', err);
    return json({ error: 'Napaka načrtovanja pogovora.' }, 500);
  }
}

/** POST /api/chat — send a message; AI replies (Slovenian) */
export async function POST(req: Request) {
  try {
    const payload = await requireAuth(req);
    const body = await req.json().catch(() => ({}));
    const userMessage = String(body?.message ?? '').trim();
    let conversationId = typeof body?.conversationId === 'string' ? body.conversationId.trim() : null;
    if (!userMessage) return badRequest('Sporočilo je obvezno.');

    // load company
    const [company] = await query<{ id: string; name: string; activity: string; services: unknown; ai_prompt: string | null }>(
      'SELECT id, name, activity, services, ai_prompt FROM "companies" WHERE id = $1 LIMIT 1',
      [payload.companyId]
    );
    const services: Array<{ name?: string; priceMinor?: number; description?: string }> = (() => {
      try { const p = typeof company?.services === 'string' ? JSON.parse(company.services) : company?.services; return Array.isArray(p) ? p : []; } catch { return []; }
    })();

    // load or create conversation
    if (conversationId) {
      const [conv] = await query<ConversationRow>(
        'SELECT id, company_id, contact_id FROM "conversations" WHERE id = $1 AND company_id = $2 LIMIT 1',
        [conversationId, payload.companyId]
      );
      if (!conv) return json({ error: 'Pogovor ni bil najden.' }, 404);
    } else {
      const [newConv] = await query<{ id: string }>(
        'INSERT INTO "conversations" (company_id, status) VALUES ($1, $2) RETURNING id',
        [payload.companyId, 'OPEN']
      );
      conversationId = newConv.id;
    }

    // persist user message
    await query(
      'INSERT INTO "messages" (company_id, conversation_id, direction, body, is_ai_generated) VALUES ($1, $2, $3, $4, $5)',
      [payload.companyId, conversationId, 'INBOUND', userMessage, false]
    );

    // load history (exclude the just-inserted message)
    const history = await query<{ direction: string; body: string | null }>(
      'SELECT direction, body FROM "messages" WHERE conversation_id = $1 ORDER BY created_at ASC',
      [conversationId]
    );
    const historyForAi = history
      .filter((m) => m.body?.trim())
      .map((m) => ({ role: (m.direction === 'INBOUND' ? 'user' : 'assistant') as 'user' | 'assistant', content: m.body as string }));

    if (!aiConfigured()) {
      // graceful fallback: echo + human-confirm notice, nothing sent
      const [fallback] = await query<{ id: string }>(
        'INSERT INTO "messages" (company_id, conversation_id, direction, body, is_ai_generated) VALUES ($1, $2, $3, $4, $5) RETURNING id',
        [payload.companyId, conversationId, 'OUTBOUND', 'AI ni konfiguriran (ni API ključa). Podaril sem osnutek — prosim poskrbi za povezavo nastavitve AI z AI_API_KEY.', false]
      );
      await query('UPDATE "conversations" SET last_message_at = now(), last_reply_text = $1, updated_at = now() WHERE id = $2', ['AI ni konfiguriran.', conversationId]);
      return json({
        conversationId,
        reply: 'AI ni konfiguriran. Prosim, dodajte AI_API_KEY v okoljske spremenljivke.',
        fromAi: false,
        aiUnavailable: true,
        aiError: 'no_key',
        messageId: fallback?.id,
        lead: null,
        quote: null,
      }, 200);
    }

    const system = buildSystemPrompt({
      companyName: company?.name ?? 'Podjetje',
      activity: company?.activity ?? 'generale',
      services,
      aiPromptOverride: company?.ai_prompt,
    });

    try {
      const result = await chat({ system, messages: historyForAi.slice(-20) });
      await query(
        'INSERT INTO "messages" (company_id, conversation_id, direction, body, is_ai_generated) VALUES ($1, $2, $3, $4, $5) RETURNING id',
        [payload.companyId, conversationId, 'OUTBOUND', result.text, true]
      );

      // ── create the lead + quote draft (idempotent per conversation) ──────
      let leadInfo: LeadResult | null = null;
      let quoteInfo: QuoteResult | null = null;
      try {
        const inquiry = await extractInquiry({
          system,
          conversation: historyForAi,
        });
        if (isCompleteInquiry(inquiry)) {
          const created = await createLeadFromInquiry({
            conversationId,
            companyId: payload.companyId,
            userId: payload.sub,
            inquiry,
            services,
            firstName: undefined,
            lastName: undefined,
          });
          leadInfo = created.lead;
          quoteInfo = created.quote;
        }
      } catch (err) {
        console.error('chat lead/quote creation error', err);
      }

      await query('UPDATE "conversations" SET last_message_at = now(), last_reply_text = $1, updated_at = now() WHERE id = $2', [result.text, conversationId]);
      return json({
        conversationId,
        reply: result.text,
        fromAi: true,
        aiUnavailable: false,
        lead: leadInfo,
        quote: quoteInfo,
      });
    } catch (err) {
      if (err instanceof AiUnavailableError) {
        const [fallback] = await query<{ id: string }>(
          'INSERT INTO "messages" (company_id, conversation_id, direction, body, is_ai_generated) VALUES ($1, $2, $3, $4, $5) RETURNING id',
          [payload.companyId, conversationId, 'OUTBOUND', 'AI je trenutno nedosegljiv.', false]
        );
        await query('UPDATE "conversations" SET last_message_at = now(), last_reply_text = $1, updated_at = now() WHERE id = $2', ['AI nedosegljiv.', conversationId]);
        return json({
          conversationId,
          reply: 'AI je trenutno nedosegljiv.',
          fromAi: false,
          aiUnavailable: true,
          aiError: err.reason,
          messageId: fallback?.id,
          lead: null,
          quote: null,
        }, 200);
      }
      throw err;
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AuthError') return unauthorized(err.message);
    console.error('chat POST error', err);
    return json({ error: 'Napaka chatovnega pogovora.' }, 500);
  }
}
