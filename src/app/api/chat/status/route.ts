import { requireAuth } from '@/lib/auth';
import { json, unauthorized } from '@/lib/http';
import { aiConfigured } from '@/lib/ai';

export const runtime = 'nodejs';

/** GET /api/chat/status — whether the AI provider is configured (no key is ever returned) */
export async function GET(req: Request) {
  try {
    await requireAuth(req);
    return json({ aiAvailable: aiConfigured() });
  } catch (err) {
    if (err instanceof Error && err.name === 'AuthError') return unauthorized(err.message);
    console.error('chat status error', err);
    return json({ error: 'Napaka preverjanja AI.' }, 500);
  }
}
