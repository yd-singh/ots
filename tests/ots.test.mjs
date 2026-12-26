import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import worker from '../worker/index.ts';
import { seal, unlock, openSecret, parseLink } from '../src/crypto.ts';
import { decode, encode } from '../src/format.ts';

const origin = 'http://localhost:8787';
const pass = 'bamboo moon forest grain';
const msg = 'hello, नमस्ते 👋';
const dummyId = 'a'.repeat(32);
const allow = {
  async limit() {
    return { success: true };
  },
};
function fixture() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync('migrations/0001_secrets.sql', 'utf8'));
  // Use real SQL against SQLite, adapting only D1's prepared statement interface.
  const DB = {
    prepare(sql) {
      const stmt = db.prepare(sql);
      return {
        bind(...args) {
          return {
            async first() {
              return stmt.get(...args);
            },
            async run() {
              return stmt.run(...args);
            },
          };
        },
        async run() {
          return stmt.run();
        },
      };
    },
  };
  const env = { DB, MODE: 'local', CREATE_LIMIT: allow, REVEAL_LIMIT: allow };
  const request = (path, body, base = origin, extra = {}) =>
    worker.fetch(
      new Request(base + '/api/' + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { origin: base, 'content-type': 'application/json', ...extra },
        body: JSON.stringify(body),
      }),
      env
    );
  return { db, env, request };
}
const createBody = async () => ({ payload: (await seal(msg)).payload, ttl: 600, token: '' });

for (const password of ['', pass]) {
  test('complete one-time flow ' + (password ? 'with passphrase' : 'with link alone'), async () => {
    const { db, request } = fixture();
    const { payload, envelope } = await seal(msg, password);
    const response = await request('create', { payload, ttl: 600, token: '' });
    assert.equal(response.status, 201);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const { id, expires } = await response.json();
    assert.ok(Math.abs(expires - Date.now() / 1000 - 600) < 2);
    const row = db.prepare('SELECT * FROM secrets').get();
    assert.equal(row.payload, payload);
    assert.equal(row.id_hash.length, 64);
    for (const secret of [id, msg, envelope, pass]) assert.ok(!JSON.stringify(row).includes(secret));
    const link = parseLink('#v1.' + id + '.' + envelope);
    assert.equal(link.protected, !!password);
    if (password) await assert.rejects(unlock(link.envelope, 'incorrect password'));
    const key = await unlock(link.envelope, password);
    const responses = await Promise.all(Array.from({ length: 8 }, () => request('reveal', { id })));
    assert.equal(responses.filter((r) => r.status === 404).length, 7);
    const winner = responses.find((r) => r.status === 200);
    assert.equal(winner.headers.get('cache-control'), 'no-store');
    assert.equal(await openSecret((await winner.json()).payload, key), msg);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM secrets').get().n, 0);
  });
}

test('fresh keys, authenticated encryption, malformed links and size limits', async () => {
  const s = await seal(msg);
  const other = await seal(msg);
  assert.notEqual(s.envelope, other.envelope);
  assert.notEqual(s.payload, other.payload);
  const edited = decode(s.payload);
  edited[17] ^= 1;
  await assert.rejects(openSecret(encode(edited), await unlock(decode(s.envelope), '')));
  await assert.rejects(openSecret(s.payload, await unlock(decode(other.envelope), '')));
  for (const hash of [
    '#v1.bad.' + s.envelope,
    '#v1.' + dummyId + '.short',
    '#v2.' + dummyId + '.' + s.envelope,
  ])
    assert.throws(() => parseLink(hash));
  await assert.rejects(seal('  '));
  await assert.rejects(seal(msg, 'short'));
  await assert.rejects(seal('😀'.repeat(2049)));
  const { request } = fixture();
  const { payload } = await seal('😀'.repeat(2048));
  assert.equal((await request('create', { payload, token: '', ttl: 86400 })).status, 201);
});

test('expiry is enforced before cleanup and cron deletes only stale rows', async () => {
  const { db, request, env } = fixture();
  const { id } = await (await request('create', await createBody())).json();
  db.exec('UPDATE secrets SET expires_at=unixepoch()-1');
  assert.equal((await request('reveal', { id })).status, 404);
  await request('create', await createBody());
  await worker.scheduled({}, env);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM secrets').get().n, 1);
});

test('reject invalid requests, cross-origin posts and requests above either rate limit', async () => {
  const { request, env } = fixture();
  const valid = await createBody();
  for (const changes of [
    { ttl: 0 },
    { ttl: 86401 },
    { ttl: -1 },
    { ttl: 0.1 },
    { payload: 'x'.repeat(15000) },
    { payload: 'bad%' },
    { content: msg },
    { token: null },
  ]) {
    assert.equal((await request('create', { ...valid, ...changes })).status, 400);
  }
  assert.equal(
    (await request('create', valid, origin, { origin: 'https://other.example' })).status,
    403
  );
  assert.equal((await request('create', valid, origin, { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await request('reveal')).status, 405);
  assert.equal((await request('reveal', { id: 'invalid' })).status, 400);
  assert.equal((await request('reveal', { id: dummyId })).status, 404);
  env.CREATE_LIMIT = env.REVEAL_LIMIT = {
    async limit() {
      return { success: false };
    },
  };
  assert.equal((await request('create', valid)).status, 429);
  assert.equal((await request('reveal', { id: dummyId })).status, 429);
});

test('production fails closed, validates Turnstile hostname and action, and sends no note to Siteverify', async (t) => {
  const { request, env } = fixture();
  const host = 'https://ots.example';
  const body = await createBody();
  assert.equal((await request('config', undefined, host)).status, 503);
  env.MODE = 'production';
  env.TURNSTILE_SITE_KEY = 'site';
  assert.equal((await request('create', body, host)).status, 503);
  env.TURNSTILE_SECRET_KEY = 'server-only';
  assert.deepEqual(await (await request('config', undefined, host)).json(), { siteKey: 'site' });
  assert.equal((await request('create', body, host)).status, 403);
  body.token = 'sample';
  let verdict = { success: false, hostname: 'ots.example', action: 'create' };
  let actual;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    actual = { url, params: Object.fromEntries(options.body) };
    return Response.json(verdict);
  });
  for (const update of [
    {},
    { success: true, hostname: 'other.example' },
    { hostname: 'ots.example', action: 'other' },
  ]) {
    Object.assign(verdict, update);
    assert.equal((await request('create', body, host)).status, 403);
  }
  verdict.action = 'create';
  assert.equal((await request('create', body, host)).status, 201);
  assert.deepEqual(actual, {
    url: 'https://challenges.cloudflare.com/turnstile/v0/siteverify',
    params: { secret: 'server-only', response: 'sample' },
  });
});
