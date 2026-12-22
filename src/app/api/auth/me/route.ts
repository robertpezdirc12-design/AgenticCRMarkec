import { query } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { json, unauthorized } from '@/lib/http';

export const runtime = 'nodejs';

/** GET /api/auth/me */
export async function GET(req: Request) {
  try {
    const payload = await requireAuth(req);
    const [user] = await query<{ id: string; email: string; first_name: string; last_name: string; role: string; company_id: string; is_active: boolean; last_login_at: string | null; created_at: string }>(
      'SELECT id, email, first_name, last_name, role, company_id, is_active, last_login_at, created_at FROM "users" WHERE id = $1 LIMIT 1',
      [payload.sub]
    );
    if (!user) return unauthorized();
    const [company] = await query<{ id: string; name: string; slug: string; activity: string }>(
      'SELECT id, name, slug, activity FROM "companies" WHERE id = $1 LIMIT 1',
      [user.company_id]
    );
    return json({
      user: {
        id: user.id,
        email: user.email,
        firstName: user.first_name,
        lastName: user.last_name,
        role: user.role,
        companyId: user.company_id,
        companyName: company?.name,
        activity: company?.activity,
        lastLoginAt: user.last_login_at,
        createdAt: user.created_at,
      },
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AuthError') return unauthorized(err.message);
    console.error('me error', err);
    return unauthorized();
  }
}
