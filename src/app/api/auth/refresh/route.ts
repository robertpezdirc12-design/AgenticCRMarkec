import { query } from '@/lib/db';
import { signAccessToken, verifyAccessToken, type JwtPayload } from '@/lib/auth';
import { json, badRequest, unauthorized } from '@/lib/http';

export const runtime = 'nodejs';

/** POST /api/auth/refresh  { refreshToken } */
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const refreshToken = String(body?.refreshToken ?? '');
    if (!refreshToken) return badRequest('refreshToken je obvezen.');

    let payload: JwtPayload;
    try {
      payload = await verifyAccessToken(refreshToken);
    } catch {
      return unauthorized('Neveljaven refresh token.');
    }
    if (payload.type !== 'refresh') return unauthorized('Neveljaven refresh token.');

    const [user] = await query<{ id: string; company_id: string; email: string; first_name: string; last_name: string; role: string; is_active: boolean }>(
      'SELECT id, company_id, email, first_name, last_name, role, is_active FROM "users" WHERE id = $1 LIMIT 1',
      [payload.sub]
    );
    if (!user || !user.is_active) return unauthorized('Neveljaven refresh token.');

    const accessToken = await signAccessToken({
      sub: user.id, companyId: user.company_id, email: user.email, role: user.role, firstName: user.first_name, lastName: user.last_name,
    });
    const newRefreshToken = await signAccessToken({
      sub: user.id, companyId: user.company_id, email: user.email, role: user.role, firstName: user.first_name, lastName: user.last_name,
      type: 'refresh',
    }, '30d');
    return json({ accessToken, refreshToken: newRefreshToken });
  } catch (err) {
    console.error('refresh error', err);
    return unauthorized('Napaka v osveževanju tokena.');
  }
}
