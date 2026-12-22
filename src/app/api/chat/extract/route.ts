import { query } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { json, unauthorized, notFound } from '@/lib/http';
import { buildSystemPrompt, extractInquiry, aiConfigured } from '@/lib/ai';

export const runtime = 'nodejs';
export const maxDuration = 60;

/** GET /api/chat/extract?conversationId=... — extract inquiry fields via AI */
export async function GET(req: Request) {
  try {
    const payload = await requireAuth(req);
    const url = new URL(req.url);
    const conversationId = url.searchParams.get('conversationId');
    if (!conversationId) return json({ error: 'conversationId je obvezen.' }, 400);

    const [conv] = await query<{ id: string }>(
      'SELECT id FROM "conversations" WHERE id = $1 AND company_id = $2 LIMIT 1',
      [conversationId, payload.companyId]
    );
    if (!conv) return notFound('Pogovor ni najden.');

    if (!aiConfigured()) {
      return json({ kaj: null, kje: null, kdaj: null, ime: null, telefon: null, unavailable: true });
    }

    const [company] = await query<{ name: string; activity: string; services: unknown; ai_prompt: string | null }>(
      'SELECT name, activity, services, ai_prompt FROM "companies" WHERE id = $1 LIMIT 1',
      [payload.companyId]
    );
    const services = (() => {
      try { const p = typeof company?.services === 'string' ? JSON.parse(company.services) : company?.services; return Array.isArray(p) ? p : []; } catch { return []; }
    })();

    const messages = await query<{ direction: string; body: string | null }>(
      'SELECT direction, body FROM "messages" WHERE conversation_id = $1 ORDER BY created_at ASC',
      [conversationId]
    );
    const history = messages.filter((m) => m.body?.trim()).map((m) => ({
      role: (m.direction === 'INBOUND' ? 'user' : 'assistant') as 'user' | 'assistant',
      content: m.body as string,
    }));

    const inquiry = await extractInquiry({
      system: buildSystemPrompt({ companyName: company?.name ?? 'Podjetje', activity: company?.activity ?? 'generale', services, aiPromptOverride: company?.ai_prompt }),
      conversation: history,
    });
    return json({ ...inquiry, unavailable: false });
  } catch (err) {
    if (err instanceof Error && err.name === 'AuthError') return unauthorized(err.message);
    console.error('chat extract error', err);
    return json({ kaj: null, kje: null, kdaj: null, ime: null, telefon: null, unavailable: true }, 200);
  }
}
