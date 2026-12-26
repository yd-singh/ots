import { decode, DURATIONS, ID, MAX_BYTES } from '../src/format.ts';

interface Env {
  DB: D1Database;
  MODE: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  CREATE_LIMIT: RateLimit;
  REVEAL_LIMIT: RateLimit;
}

function reply(body: object, status = 200) {
  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
      'Strict-Transport-Security': 'max-age=31536000',
    },
  });
}
const failure = (status: number) => reply({ error: 'Request unavailable' }, status);
const hex = (data: Uint8Array) => Array.from(data, (b) => b.toString(16).padStart(2, '0')).join('');
async function hash(id: string) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id))));
}

async function readBody(req: Request) {
  const limit = 14000;
  if (Number(req.headers.get('content-length')) > limit || !req.body) return null;
  const reader = req.body.getReader();
  const buf = new Uint8Array(limit);
  let n = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (n + value.length > limit) {
      await reader.cancel();
      return null;
    }
    buf.set(value, n);
    n += value.length;
  }
  try {
    const obj = JSON.parse(new TextDecoder().decode(buf.subarray(0, n)));
    return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : null;
  } catch {
    return null;
  }
}

async function verify(token: string, secret: string, hostname: string) {
  const result = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret, response: token }),
    signal: AbortSignal.timeout(8000),
  });
  if (!result.ok) return false;
  const data = (await result.json()) as { success: boolean; hostname: string; action: string };
  return data.success === true && data.hostname === hostname && data.action === 'create';
}

async function route(req: Request, env: Env) {
  const url = new URL(req.url);
  const local = env.MODE === 'local' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (
    !local &&
    (url.protocol !== 'https:' ||
      env.MODE !== 'production' ||
      !env.TURNSTILE_SITE_KEY ||
      !env.TURNSTILE_SECRET_KEY)
  )
    return failure(503);
  if (url.pathname === '/api/config' && req.method === 'GET') {
    return reply({ siteKey: local ? null : env.TURNSTILE_SITE_KEY });
  }

  const create = url.pathname === '/api/create';
  if (!create && url.pathname !== '/api/reveal') return failure(404);
  if (req.method !== 'POST') return failure(405);
  if (req.headers.get('origin') !== url.origin) return failure(403);
  if (req.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') return failure(415);
  const limiter = create ? env.CREATE_LIMIT : env.REVEAL_LIMIT;
  const ip = req.headers.get('cf-connecting-ip') || 'unknown';
  if (!(await limiter.limit({ key: 'ots:' + ip })).success) return failure(429);
  const input = await readBody(req);
  if (!input) return failure(400);

  if (create) {
    const { payload, ttl, token } = input;
    if (
      Object.keys(input).length !== 3 ||
      !DURATIONS.includes(ttl) ||
      typeof token !== 'string' ||
      token.length > 2048 ||
      typeof payload !== 'string' ||
      payload.length > 10960
    )
      return failure(400);
    try {
      const size = decode(payload).length;
      if (size < 29 || size > MAX_BYTES + 28) return failure(400);
    } catch {
      return failure(400);
    }
    if (!local && (!token || !(await verify(token, env.TURNSTILE_SECRET_KEY!, url.hostname))))
      return failure(403);

    const id = hex(crypto.getRandomValues(new Uint8Array(16)));
    const expires = Math.floor(Date.now() / 1000) + ttl;
    await env.DB.prepare('INSERT INTO secrets (id_hash, payload, expires_at) VALUES (?, ?, ?)')
      .bind(await hash(id), payload, expires)
      .run();
    return reply({ id, expires }, 201);
  }

  if (Object.keys(input).length !== 1 || typeof input.id !== 'string' || !ID.test(input.id))
    return failure(400);
  // One write on the primary. A second caller cannot read the same row.
  const row = await env.DB.prepare(
    'DELETE FROM secrets WHERE id_hash = ? AND expires_at > unixepoch() RETURNING payload'
  )
    .bind(await hash(input.id))
    .first<{ payload: string }>();
  return row ? reply({ payload: row.payload }) : failure(404);
}

export default {
  async fetch(req: Request, env: Env) {
    try {
      return await route(req, env);
    } catch {
      return failure(503);
    } // Never log request bodies, IDs or challenge tokens.
  },
  async scheduled(_event: unknown, env: Env) {
    await env.DB.prepare('DELETE FROM secrets WHERE expires_at <= unixepoch()').run();
  },
};
