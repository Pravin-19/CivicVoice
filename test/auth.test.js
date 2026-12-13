'use strict';
// Sign-in on (Supabase): a small stand-in for Supabase's /auth/v1/user answers for three test tokens.
const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const fs = require('fs');
const path = require('path');
const http = require('http');

const USERS = {
  'tok-a': { id: 'u-a', phone: '919000000001', app_metadata: {} },
  'tok-b': { id: 'u-b', phone: '919000000002', app_metadata: {} },
  'tok-roads': { id: 'u-r', phone: '919000000003', app_metadata: { role: 'engineer', department: 'roads' } },
  'tok-water': { id: 'u-w', phone: '919000000005', app_metadata: { role: 'engineer', department: 'water' } },
  'tok-chief': { id: 'u-c', phone: '919000000004', app_metadata: { role: 'chief' } },
};
const fake = http.createServer((req, res) => {
  const tok = String(req.headers.authorization || '').replace('Bearer ', '');
  const u = req.url === '/auth/v1/user' && req.headers.apikey === 'anon-test' && USERS[tok];
  res.writeHead(u ? 200 : 401, { 'content-type': 'application/json' });
  res.end(JSON.stringify(u || { msg: 'invalid token' }));
});

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-auth-'));
delete process.env.LLM_API_KEY;
delete process.env.SARVAM_API_KEY; // tests run with no keys, even on a machine that has one
const { server } = require('../server');
let base;
test.before(async () => {
  await new Promise((r) => fake.listen(0, r));
  process.env.SUPABASE_URL = 'http://localhost:' + fake.address().port;
  process.env.SUPABASE_ANON_KEY = 'anon-test';
  await new Promise((r) => server.listen(0, () => ((base = 'http://localhost:' + server.address().port), r())));
});
test.after(() => { server.close(); fake.close(); });

const call = async (method, p, tok, body) => {
  const h = { 'content-type': 'application/json' };
  if (tok) h.authorization = 'Bearer ' + tok;
  const r = await fetch(base + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => null) };
};
const file = (tok, issue) => call('POST', '/api/complaints', tok, { state: 'tamil_nadu', fields: { issue_type: issue, landmark: 'Test street', description: 'test' } });

test('info tells the page sign-in is on, with only the public key', async () => {
  const r = await call('GET', '/api/info');
  assert.deepStrictEqual(Object.keys(r.json.auth).sort(), ['anon_key', 'enabled', 'url']);
  assert.strictEqual(r.json.auth.enabled, true);
});

test('complaints need a valid sign-in', async () => {
  assert.strictEqual((await call('GET', '/api/complaints')).status, 401);
  assert.strictEqual((await call('GET', '/api/complaints', 'bad-token')).status, 401);
  assert.strictEqual((await file(null, 'road_damage')).status, 401);
  assert.strictEqual((await call('GET', '/api/me', 'tok-roads')).json.role, 'engineer');
});

test('citizens see and act on only their own complaints; phone comes from the sign-in', async () => {
  const a = await file('tok-a', 'road_damage');
  assert.strictEqual(a.status, 201);
  assert.strictEqual(a.json.record.phone, '+919000000001');
  await file('tok-b', 'garbage');
  const listA = (await call('GET', '/api/complaints', 'tok-a')).json;
  assert.ok(listA.length >= 1 && listA.every((r) => r.user_id === 'u-a'));
  assert.ok((await call('GET', '/api/complaints', 'tok-b')).json.every((r) => r.user_id === 'u-b'));
  assert.strictEqual((await call('GET', '/api/complaints/latest', 'tok-b')).json.issue_type, 'garbage');
  assert.strictEqual((await call('GET', '/api/staff/tickets?state=tamil_nadu', 'tok-a')).status, 403);
});

test('only the engineer of the right department works a ticket; only the filer resolves it', async () => {
  const ref = (await file('tok-a', 'road_damage')).json.reference;
  assert.strictEqual((await call('POST', `/api/complaints/${ref}/start`, 'tok-water', {})).status, 403);
  assert.strictEqual((await call('POST', `/api/complaints/${ref}/start`, 'tok-chief', {})).status, 403);
  assert.strictEqual((await call('POST', `/api/complaints/${ref}/start`, 'tok-a', {})).status, 403);
  assert.strictEqual((await call('POST', `/api/complaints/${ref}/start`, 'tok-roads', {})).status, 200);
  const png = 'data:image/png;base64,iVBORw0KGgo=';
  assert.strictEqual((await call('POST', `/api/complaints/${ref}/done`, 'tok-roads', { note: 'fixed', photos: [png] })).status, 200);
  assert.strictEqual((await call('POST', `/api/complaints/${ref}/resolve`, 'tok-b', {})).status, 403);
  assert.strictEqual((await call('POST', `/api/complaints/${ref}/resolve`, 'tok-a', {})).status, 200);
});

test('an engineer only gets their own department, whatever they ask for', async () => {
  const r = await call('GET', '/api/staff/tickets?state=tamil_nadu&department=water', 'tok-roads');
  assert.strictEqual(r.status, 200);
  assert.ok(r.json.tickets.length >= 1 && r.json.tickets.every((t) => t.department === 'roads' && !('user_id' in t)));
});

test('engineers see the same complaint number plus a reporter code, never the user ID', async () => {
  const r1 = (await file('tok-b', 'road_damage')).json;
  assert.match(r1.record.reporter, /^U-[0-9A-F]{4}$/);
  assert.strictEqual((await file('tok-b', 'road_damage')).json.record.reporter, r1.record.reporter); // same person, same code
  const t = (await call('GET', '/api/staff/tickets?state=tamil_nadu', 'tok-roads')).json.tickets.find((x) => x.reference === r1.reference);
  assert.strictEqual(t.reporter, r1.record.reporter);
  assert.ok(t.reporter_total >= 2);
  assert.ok(!('user_id' in t) && t.id === r1.record.id);
});
