import { query } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { json, badRequest, unauthorized } from '@/lib/http';
import { buildSystemPrompt, chat, aiConfigured, AiUnavailableError } from '@/lib/ai';

export const runtime = 'nodejs';
export const maxDuration = 60;

interface ConversationRow { id: string; company_id: string; contact_id: string | null }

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
    const services = (() => {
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
        messageId: fallback?.id,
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
      await query('UPDATE "conversations" SET last_message_at = now(), last_reply_text = $1, updated_at = now() WHERE id = $2', [result.text, conversationId]);
      return json({
        conversationId,
        reply: result.text,
        fromAi: true,
        aiUnavailable: false,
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
          messageId: fallback?.id,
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
