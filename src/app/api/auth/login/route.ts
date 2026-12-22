import bcrypt from 'bcryptjs';
import { query } from '@/lib/db';
import { signAccessToken, AuthError, JwtPayload } from '@/lib/auth';
import { json, badRequest, unauthorized } from '@/lib/http';

export const runtime = 'nodejs';

/**
 * POST /api/auth/login
 * Body: { email, password, companySlugOrId? }
 * Returns: { user, accessToken, refreshToken }
 */
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const email = String(body?.email ?? '').trim().toLowerCase();
    const password = String(body?.password ?? '');
    if (!email || !password) return badRequest('E-pošta in geslo sta obvezna.');

    const users = await query<{ id: string; company_id: string; email: string; password_hash: string; first_name: string; last_name: string; role: string; is_active: boolean }>(
      'SELECT id, company_id, email, password_hash, first_name, last_name, role, is_active FROM "users" WHERE lower(email) = $1 LIMIT 1',
      [email]
    );
    const user = users[0];
    if (!user || !user.is_active) return unauthorized('Napačen email ali geslo.');

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) return unauthorized('Napačen email ali geslo.');

    const company = (await query<{ id: string; name: string; slug: string }>(
      'SELECT id, name, slug FROM "companies" WHERE id = $1 LIMIT 1',
      [user.company_id]
    ))[0];
    if (!company) return unauthorized('Podjetje neposredno povezano.');

    const payload: JwtPayload = {
      sub: user.id,
      companyId: company.id,
      email: user.email,
      role: user.role,
      firstName: user.first_name,
      lastName: user.last_name,
    };

    const accessToken = await signAccessToken(payload);
    const refreshToken = await signAccessToken({ ...payload, type: 'refresh' } as JwtPayload & { type: string }, '30d');

    // Roll the user's refresh token hash for single-session enforcement.
    const refreshHash = await bcrypt.hash(refreshToken, 10);
    await query('UPDATE "users" SET refresh_token_hash = $1, last_login_at = now(), updated_at = now() WHERE id = $2', [refreshHash, user.id]);

    return json({
      user: {
        id: user.id,
        email: user.email,
        firstName: user.first_name,
        lastName: user.last_name,
        role: user.role,
        companyId: company.id,
        companyName: company.name,
      },
      accessToken,
      refreshToken,
    });
  } catch (err) {
    if (err instanceof AuthError) return unauthorized(err.message);
    console.error('login error', err);
    return json({ error: 'Napaka prijave.' }, 500);
  }
}
