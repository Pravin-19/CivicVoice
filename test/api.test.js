'use strict';
const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const fs = require('fs');
const path = require('path');
const http = require('http');

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-'));
delete process.env.LLM_API_KEY;
const { server } = require('../server');

let base;
test.before(() => new Promise((r) => server.listen(0, () => ((base = 'http://localhost:' + server.address().port), r()))));
test.after(() => server.close());

const call = async (method, p, body) => {
  const r = await fetch(base + p, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => null) };
};

test('starts with no keys and reports it', async () => {
  const r = await call('GET', '/api/info');
  assert.strictEqual(r.json.ai, false);
  assert.ok(r.json.engine.includes('key not set'));
  assert.ok(r.json.states.length >= 2);
});

test('main page is served', async () => {
  const r = await fetch(base + '/');
  assert.strictEqual(r.status, 200);
  assert.ok((await r.text()).includes('CivicVoice'));
});

test('extract, file, status, advance to Closed, reopen', async () => {
  const ex = await call('POST', '/api/extract', { state: 'tamil_nadu', text: 'bus stand pakkathula drainage thanni road-la ozhugudhu' });
  assert.strictEqual(ex.json.fields.issue_type, 'drainage');
  const filed = await call('POST', '/api/complaints', { state: 'tamil_nadu', fields: ex.json.fields });
  assert.strictEqual(filed.status, 201);
  assert.strictEqual(filed.json.reference, 'CV-0004'); // after 3 seeds
  const ref = filed.json.reference;
  assert.strictEqual((await call('POST', `/api/complaints/${ref}/reopen`)).status, 409);
  for (let i = 0; i < 3; i++) await call('POST', `/api/complaints/${ref}/advance`);
  const latest = await call('GET', '/api/complaints/latest');
  assert.strictEqual(latest.json.status, 'Closed');
  const re = await call('POST', `/api/complaints/${ref}/reopen`);
  assert.strictEqual(re.json.status, 'Reopened');
  assert.strictEqual(re.json.history.at(-1).status, 'Reopened');
});

test('rejects a complaint with no issue type', async () => {
  assert.strictEqual((await call('POST', '/api/complaints', { fields: {} })).status, 400);
});

test('karnataka stub works through config only', async () => {
  const c = await call('GET', '/api/config?state=karnataka');
  assert.strictEqual(c.json.state_code, 'karnataka');
  assert.ok(c.json.phrases.greeting.kn);
  assert.ok(c.json.phrases.filed.en); // inherited wording
  const ex = await call('POST', '/api/extract', { state: 'karnataka', text: 'big pothole near the highway signal' });
  assert.strictEqual(ex.json.fields.issue_type, 'road_damage');
});

test('static path traversal is blocked', async () => {
  const r = await fetch(base + '/..%2f..%2fetc%2fpasswd');
  assert.ok([403, 404].includes(r.status));
});

test('optional AI output is checked against what the user said', async () => {
  const llm = require('../lib/llm');
  const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config', 'tamil_nadu.json'), 'utf8'));
  process.env.LLM_API_KEY = 'test';
  process.env.LLM_BASE_URL = 'http://mock/v1';
  process.env.LLM_MODEL = 'm';
  const fake = async () => ({
    ok: true,
    json: async () => ({ choices: [{ message: { content: '{"issue_type":"garbage","urgency":"high","landmark":"Eiffel Tower"}' } }] }),
  });
  const out = await llm.refine('uncollected waste near market', cfg, fake);
  assert.strictEqual(out.issue_type, 'garbage');
  assert.strictEqual(out.landmark, undefined); // invented place is dropped
  const bad = await llm.refine('x', cfg, async () => ({ ok: false }));
  assert.strictEqual(bad, null);
  delete process.env.LLM_API_KEY;
});

test('info reports browser speech when no Wispr key', async () => {
  const r = await call('GET', '/api/info');
  assert.strictEqual(r.json.stt, 'browser');
  assert.match(r.json.stt_label, /key not set/);
});

test('transcribe without a key returns 503, app keeps working', async () => {
  const r = await call('POST', '/api/transcribe', { audio: 'AAAA', lang: 'ta-IN', state: 'tamil_nadu' });
  assert.strictEqual(r.status, 503);
});

test('picks the best of several heard alternatives', async () => {
  const r = await call('POST', '/api/extract', { state: 'tamil_nadu', text: 'bus stand pakka thula thanni', alternatives: ['bus stand pakkathula drainage thanni ozhugudhu'] });
  assert.strictEqual(r.json.fields.issue_type, 'drainage');
  assert.strictEqual(r.json.heard, 'bus stand pakkathula drainage thanni ozhugudhu');
});

test('intent: conflicting yes and no across alternatives means ask again', async () => {
  const r = await call('POST', '/api/intent', { state: 'tamil_nadu', text: 'aama', alternatives: ['illa'] });
  assert.strictEqual(r.json.yes, false);
  assert.strictEqual(r.json.no, false);
  const s = await call('POST', '/api/intent', { state: 'tamil_nadu', text: 'en complaint enna', alternatives: ['en complaint ennachu'] });
  assert.strictEqual(s.json.status, true);
});
