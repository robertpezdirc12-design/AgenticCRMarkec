export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function badRequest(message: string): Response {
  return json({ error: message }, 400);
}
export function unauthorized(message = 'Nezadovoljeni zahtevek.'): Response {
  return json({ error: message }, 401);
}
export function notFound(message = 'Najdeno ni bilo.'): Response {
  return json({ error: message }, 404);
}
export function unauthorized500(message = 'Notranje napake strežnika.'): Response {
  return json({ error: message }, 500);
}

export async function readJson<T = unknown>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}

/** Parse a JSON-or-form body with sane defaults. */
export async function readBody<T = any>(req: Request): Promise<T> {
  const ct = req.headers.get('content-type') ?? '';
  if (ct.includes('application/json') || ct.includes('text/json')) {
    return readJson<T>(req);
  }
  const form = await req.formData();
  const obj: Record<string, unknown> = {};
  form.forEach((v, k) => {
    obj[k] = v;
  });
  return obj as T;
}
