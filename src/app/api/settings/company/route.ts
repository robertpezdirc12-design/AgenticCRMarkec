import { query } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { json, badRequest, unauthorized, notFound } from '@/lib/http';

export const runtime = 'nodejs';

function parseServices(raw: unknown): Array<Record<string, unknown>> {
  try {
    const p = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(p) ? p : [];
  } catch {
    return [];
  }
}

/** GET /api/settings/company — current company + services */
export async function GET(req: Request) {
  try {
    const payload = await requireAuth(req);
    const rows = await query<{ id: string; name: string; slug: string; email: string | null; phone: string | null; website: string | null; logo_url: string | null; description: string | null; timezone: string; activity: string; services: unknown; ai_prompt: string | null; setup_done: boolean; is_active: boolean }>(
      'SELECT * FROM "companies" WHERE id = $1 LIMIT 1',
      [payload.companyId]
    );
    if (!rows[0]) return notFound('Podjetje ni bilo najdeno.');
    const c = rows[0];
    return json({
      company: {
        id: c.id,
        name: c.name,
        slug: c.slug,
        email: c.email,
        phone: c.phone,
        website: c.website,
        logoUrl: c.logo_url,
        description: c.description,
        timezone: c.timezone,
        activity: c.activity,
        services: parseServices(c.services),
        aiPrompt: c.ai_prompt,
        setupDone: c.setup_done,
        isActive: c.is_active,
      },
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AuthError') return unauthorized(err.message);
    console.error('company GET error', err);
    return json({ error: 'Napaka branja podjetja.' }, 500);
  }
}

/** PUT /api/settings/company — update name/activity/services/aiPrompt/etc. */
export async function PUT(req: Request) {
  try {
    const payload = await requireAuth(req);
    const body = await req.json().catch(() => ({}));

    const updates: Array<[string, string, unknown]> = [];
    if (typeof body.name === 'string' && body.name.trim()) updates.push(['name', 'name', body.name.trim()]);
    if (typeof body.description === 'string') updates.push(['description', 'description', body.description || null]);
    if (typeof body.email === 'string' && body.email.trim()) updates.push(['email', 'email', body.email.trim()]);
    if (typeof body.phone === 'string') updates.push(['phone', 'phone', body.phone || null]);
    if (typeof body.website === 'string') updates.push(['website', 'website', body.website || null]);
    if (typeof body.timezone === 'string' && body.timezone.trim()) updates.push(['timezone', 'timezone', body.timezone.trim()]);
    if (typeof body.activity === 'string' && body.activity.trim()) updates.push(['activity', 'activity', body.activity.trim()]);
    if (typeof body.aiPrompt === 'string') updates.push(['ai_prompt', 'ai_prompt', body.aiPrompt.trim() || null]);
    if (Array.isArray(body.services)) {
      const cleaned = body.services.map((s: any, i: number) => ({
        id: String(s?.id ?? `svc-${i + 1}`),
        name: String(s?.name ?? '').trim(),
        description: s?.description ? String(s.description).trim() : '',
        priceMinor: Number(s?.priceMinor ?? 0) || 0,
        unit: String(s?.unit ?? 'uro'),
      })).filter((s: any) => s.name);
      updates.push(['services', 'services', JSON.stringify(cleaned)]);
    }

    if (!updates.length) return badRequest('Ni sprememb za shranjevanje.');

    const setClause = updates.map((u, i) => `${u[1]} = $${i + 2}`).join(', ');
    const params = [payload.companyId, ...updates.map((u) => u[2])];
    await query(`UPDATE "companies" SET ${setClause}, updated_at = now() WHERE id = $1`, params);

    const [row] = await query(
      'SELECT * FROM "companies" WHERE id = $1 LIMIT 1',
      [payload.companyId]
    );
    return json({
      company: {
        id: row.id,
        name: row.name,
        slug: row.slug,
        email: row.email,
        phone: row.phone,
        website: row.website,
        logoUrl: row.logo_url,
        description: row.description,
        timezone: row.timezone,
        activity: row.activity,
        services: parseServices(row.services),
        aiPrompt: row.ai_prompt,
        setupDone: row.setup_done,
        isActive: row.is_active,
      },
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AuthError') return unauthorized(err.message);
    console.error('company PUT error', err);
    return json({ error: 'Napaka shranjevanja podjetja.' }, 500);
  }
}
