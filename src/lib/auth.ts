import { SignJWT, jwtVerify } from 'jose';

const secret = () => {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error('JWT_SECRET is not set');
  return new TextEncoder().encode(s);
};

export interface JwtPayload {
  sub: string;        // user id
  companyId: string;  // company id
  email: string;
  role: string;
  firstName: string;
  lastName: string;
  type?: string;      // 'refresh' for refresh tokens
}

export async function signAccessToken(payload: JwtPayload, expiresIn = '7d'): Promise<string> {
  return new SignJWT({
    companyId: payload.companyId,
    email: payload.email,
    role: payload.role,
    firstName: payload.firstName,
    lastName: payload.lastName,
    type: payload.type,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(secret());
}

export async function verifyAccessToken(token: string): Promise<JwtPayload> {
  const { payload } = await jwtVerify(token, secret());
  return {
    sub: String(payload.sub ?? ''),
    companyId: String((payload as Record<string, unknown>).companyId ?? ''),
    email: String((payload as Record<string, unknown>).email ?? ''),
    role: String((payload as Record<string, unknown>).role ?? 'AGENT'),
    firstName: String((payload as Record<string, unknown>).firstName ?? ''),
    lastName: String((payload as Record<string, unknown>).lastName ?? ''),
    type: (payload as Record<string, unknown>).type as string | undefined,
  };
}

export function getBearer(req: Request): string | null {
  const header = req.headers.get('authorization');
  if (!header?.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

export async function requireAuth(req: Request): Promise<JwtPayload> {
  const token = getBearer(req);
  if (!token) throw new AuthError('Nezadovoljeni zahtevek — manjka token.');
  try {
    return await verifyAccessToken(token);
  } catch {
    throw new AuthError('Neveljaven ali potekel token.');
  }
}

export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthError';
  }
}

/** Decode the bearer token without requiring a valid signature (for refresh flow). */
export async function peekToken(token: string): Promise<JwtPayload | null> {
  try {
    const verified = await verifyAccessToken(token);
    return verified;
  } catch {
    return null;
  }
}
