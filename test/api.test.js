'use strict';
const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const fs = require('fs');
const path = require('path');
const http = require('http');

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-'));
delete process.env.LLM_API_KEY;
delete process.env.SARVAM_API_KEY; // tests run with no keys, even on a machine that has one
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

const PHOTO = 'data:image/png;base64,iVBORw0KGgo=';
test('extract, file, engineer works, citizen reopens then resolves', async () => {
  const ex = await call('POST', '/api/extract', { state: 'tamil_nadu', text: 'bus stand pakkathula drainage thanni road-la ozhugudhu' });
  assert.strictEqual(ex.json.fields.issue_type, 'drainage');
  const filed = await call('POST', '/api/complaints', { state: 'tamil_nadu', fields: ex.json.fields });
  assert.strictEqual(filed.status, 201);
  assert.strictEqual(filed.json.reference, 'CV-0004'); // after 3 seeds
  assert.strictEqual(filed.json.record.status, 'Assigned');
  const ref = filed.json.reference;
  assert.strictEqual((await call('POST', `/api/complaints/${ref}/reopen`)).status, 409); // not Done yet
  assert.strictEqual((await call('POST', `/api/complaints/${ref}/done`, { note: 'x', photos: [PHOTO] })).status, 409); // not started
  assert.strictEqual((await call('POST', `/api/complaints/${ref}/start`)).json.status, 'In Progress');
  assert.strictEqual((await call('POST', `/api/complaints/${ref}/done`, { photos: [PHOTO] })).status, 400); // note required (photos optional)
  assert.strictEqual((await call('POST', `/api/complaints/${ref}/done`, { note: 'Cleared', photos: [PHOTO] })).json.status, 'Done');
  const re = await call('POST', `/api/complaints/${ref}/reopen`, { reason: 'Still leaking' });
  assert.strictEqual(re.json.status, 'Reopened');
  assert.strictEqual(re.json.reopen_count, 1);
  const board = await call('GET', '/api/staff/tickets?state=tamil_nadu');
  assert.ok(board.json.tickets.some((t) => t.reference === ref && t.flags.includes('reopened')));
  const dept = await call('GET', '/api/staff/tickets?state=tamil_nadu&department=storm_water');
  const mine = dept.json.tickets.find((t) => t.reference === ref);
  assert.ok(mine && !/\d{5}/.test(mine.phone || '')); // phone masked for staff
  await call('POST', `/api/complaints/${ref}/start`);
  await call('POST', `/api/complaints/${ref}/done`, { note: 'Relaid pipe', photos: [PHOTO] });
  assert.strictEqual((await call('POST', `/api/complaints/${ref}/resolve`)).json.status, 'Closed');
  assert.strictEqual((await call('POST', `/api/complaints/${ref}/reopen`, { reason: 'x' })).status, 409); // Closed is final
});

test('reopen limit and 24-hour escalation', async () => {
  const store = require('../lib/store');
  const r = store.create({ issue_type: 'garbage' }, 'tamil_nadu').record;
  assert.strictEqual(store.MAX_REOPENS, 1); // one reopen only
  assert.strictEqual(JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'config', 'tamil_nadu.json'), 'utf8')).max_reopens, store.MAX_REOPENS); // screens and server agree
  store.start(r.reference);
  store.done(r.reference, { note: 'done', photos: [PHOTO] });
  assert.ok(!store.reopen(r.reference, { reason: 'no' }).error); // the one allowed reopen
  assert.deepStrictEqual(store.flags(r).sort(), ['locked', 'reopened']); // the Chief Engineer sees it
  store.start(r.reference);
  store.done(r.reference, { note: 'done', photos: [PHOTO] });
  const second = store.reopen(r.reference, { reason: 'no' });
  assert.strictEqual(second.code, 409); // 2nd reopen refused
  assert.match(second.error, /new complaint/);
  assert.strictEqual(store.resolve(r.reference).record.status, 'Closed'); // they can still confirm it is fixed
  const s = store.create({ issue_type: 'streetlight' }, 'tamil_nadu').record;
  assert.deepStrictEqual(store.flags(s), []);
  const t0 = Date.now();
  store._setNow(() => t0 + 25 * store.HOUR);
  assert.deepStrictEqual(store.flags(s), ['overdue']);
  store.start(s.reference);
  store.done(s.reference, { note: 'fixed', photos: [PHOTO] });
  assert.deepStrictEqual(store.flags(s), []); // Done stops the clock
  store._setNow(() => Date.now());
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
  delete process.env.SARVAM_API_KEY;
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

test('every complaint gets a hidden unique ID, a status code and IDs on each history entry', async () => {
  const mk = () => call('POST', '/api/complaints', { state: 'tamil_nadu', fields: { issue_type: 'garbage', landmark: 'ID test lane' } });
  const [a, b] = await Promise.all([mk(), mk()]); // two people filing at the same moment
  assert.notStrictEqual(a.json.reference, b.json.reference);
  assert.match(a.json.record.id, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  assert.notStrictEqual(a.json.record.id, b.json.record.id);
  assert.strictEqual(a.json.record.status_code, 'ASSIGNED');
  assert.strictEqual(a.json.record.user_id, null);
  assert.strictEqual(a.json.record.reporter, null);
  assert.deepStrictEqual(a.json.record.history.map((e) => [e.seq, e.status_code, e.from]), [[1, 'FILED', null], [2, 'ASSIGNED', 'Filed']]);
  const ids = a.json.record.history.map((e) => e.id);
  assert.strictEqual(new Set(ids).size, 2);
  const s = await call('POST', `/api/complaints/${a.json.reference}/start`, {});
  assert.strictEqual(s.json.status_code, 'IN_PROGRESS');
  const last = s.json.history[s.json.history.length - 1];
  assert.deepStrictEqual([last.seq, last.status_code, last.from], [3, 'IN_PROGRESS', 'Assigned']);
  assert.strictEqual(s.json.id, a.json.record.id); // the hidden ID never changes
});

test('seeded complaints were given IDs without changing their numbers', async () => {
  const all = (await call('GET', '/api/complaints')).json;
  assert.ok(all.some((r) => r.reference === 'CV-0001'));
  assert.ok(all.every((r) => r.id && r.status_code && r.history.every((e, i) => e.id && e.seq === i + 1)));
  assert.strictEqual(new Set(all.map((r) => r.id)).size, all.length);
});

test('state picker lists every LGD state and union territory; only fully supported states can be chosen', async () => {
  const info = (await call('GET', '/api/info')).json;
  assert.strictEqual(info.picker.length, 36);
  const tn = info.picker.find((s) => s.name === 'Tamil Nadu');
  assert.deepStrictEqual([tn.lgd, tn.code, tn.enabled], [33, 'tamil_nadu', true]);
  assert.deepStrictEqual(info.picker.filter((s) => s.enabled).map((s) => s.code), ['tamil_nadu']); // Karnataka is a demo stub, so not choosable
  assert.ok(info.picker.some((s) => s.name === 'Karnataka' && !s.enabled));
});

test('voice: no keys means browser voice, and speak/agent stay safe', async () => {
  const info = (await call('GET', '/api/info')).json;
  assert.deepStrictEqual([info.stt, info.tts, info.stt_format], ['browser', 'browser', 'wav']);
  assert.strictEqual((await call('POST', '/api/speak', { text: 'hello', lang: 'en-IN' })).status, 503);
  const nav = async (text, screen, mode) => (await call('POST', '/api/agent', { text, screen, mode, state: 'tamil_nadu' })).json.action;
  assert.strictEqual(await nav('submit', 'review', 'confirm'), 'submit');
  assert.strictEqual(await nav('சமர்ப்பி', 'review', 'confirm'), 'submit');
  assert.strictEqual(await nav('CivicVoice my complaints', 'home'), 'track');
  assert.strictEqual(await nav('என் புகார்கள்', 'status', 'status'), 'track');
  assert.strictEqual(await nav('CV 3', 'home'), 'open');
  assert.strictEqual(await nav('next', 'record', 'report'), 'next');
  // A complaint is never a command, even when it contains command words
  assert.strictEqual(await nav('the road near the bus stop is broken please go back and check', 'record', 'report'), 'none');
  assert.strictEqual(await nav('submit', 'home'), 'none'); // nothing to submit on Home
});

test('LGD places: a spoken taluk fills its district (English, Tamil, Tamil with a suffix)', async () => {
  const ex = async (text) => (await call('POST', '/api/extract', { text, state: 'tamil_nadu' })).json;
  let r = await ex('street light not working on Velachery main road for three days');
  assert.deepStrictEqual([r.fields.district, r.place.place, r.place.via], ['Chennai', 'Velachery', 'taluk']);
  r = await ex('வேளச்சேரியில் street light work ஆகல, மூணு நாளா dark-ஆ இருக்கு');
  assert.strictEqual(r.fields.district, 'Chennai');
  r = await ex('garbage not collected near the bus stand in Madurai for a week');
  assert.deepStrictEqual([r.fields.district, r.place.via], ['Madurai', 'district']);
  r = await ex('there is a big pothole near the school gate');
  assert.strictEqual(r.place, null); // no place said: nothing guessed
  // Found in real-audio tests: other spellings still match; an everyday word is not a place
  r = await ex('Thambaram bus stand பக்கத்தில் drainage overflow ஆகுது');
  assert.deepStrictEqual([r.fields.district, r.place.place], ['Chengalpattu', 'Tambaram']);
  r = await ex('தெருவுல மூணு நாளா குப்பை எடுக்கல, ரொம்ப நாத்தம் அடிக்குது. மதுரையில bus stop பக்கத்துல');
  assert.deepStrictEqual([r.fields.district, r.place.via], ['Madurai', 'district']); // not the taluk "Natham"
  r = await ex('குப்பை எடுக்கல, ரொம்ப நாத்தம் அடிக்குது');
  assert.strictEqual(r.place, null);
});

test('voice log: each decision is written locally; misses can be listed', async () => {
  await call('POST', '/api/page', { text: 'இன்னைக்கு வெயில் ரொம்ப அதிகம்', screen: 'home', state: 'tamil_nadu', info: {} }); // final step: not understood
  await call('POST', '/api/agent', { text: 'my complaints', screen: 'home', mode: 'home', state: 'tamil_nadu' });
  const all = (await call('GET', '/api/voice-log?limit=10')).json;
  assert.ok(all.some((e) => e.route === 'agent' && e.action === 'track' && e.heard === 'my complaints'));
  const misses = (await call('GET', '/api/voice-log?misses=1')).json;
  assert.ok(misses.length >= 1 && misses.every((e) => e.action === 'none' || e.kind === 'unclear' || e.error));
});
