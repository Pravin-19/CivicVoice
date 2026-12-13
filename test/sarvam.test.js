'use strict';
// Sarvam adapter with a fake fetch (no network, no key needed). Real-audio results are in docs/round3/VOICE-PIPELINE.md.
const test = require('node:test');
const assert = require('node:assert');
const sarvam = require('../lib/sarvam');
const cfg = { languages: [{ code: 'ta-IN' }, { code: 'en-IN' }], default_language: 'ta-IN', wake_terms: ['CivicVoice', 'சிவிக் வாய்ஸ்'], dictionary_hints: ['Velachery'], tts_speakers: { 'ta-IN': 'gokul_ta_narration' } };
const audio = Buffer.from('fake audio').toString('base64');
const reply = (status, body) => async () => ({ ok: status < 300, status, json: async () => body });

test('no key: clear message, nothing called', async () => {
  delete process.env.SARVAM_API_KEY;
  assert.deepStrictEqual(await sarvam.transcribe({ audio, cfg }, () => assert.fail('called')), { error: 'Sarvam key not set', code: 503 });
  assert.strictEqual((await sarvam.speak({ text: 'hi', lang: 'en-IN', cfg }, () => assert.fail('called'))).code, 503);
});

test('speech-to-text: sends model, mode, auto language and hint words; returns text and language', async () => {
  process.env.SARVAM_API_KEY = 'k';
  let sent;
  const r = await sarvam.transcribe({ audio, mime: 'audio/webm;codecs=opus', cfg }, async (url, init) => { sent = { url, init }; return { ok: true, status: 200, json: async () => ({ transcript: ' வேளச்சேரி main road ', language_code: 'ta-IN' }) }; });
  assert.strictEqual(r.text, 'வேளச்சேரி main road');
  assert.strictEqual(r.detected_language, 'ta-IN');
  assert.ok(sent.url.endsWith('/speech-to-text'));
  assert.strictEqual(sent.init.headers['api-subscription-key'], 'k');
  assert.strictEqual(sent.init.body.get('model'), 'saaras:v4');
  assert.strictEqual(sent.init.body.get('mode'), 'codemix');
  assert.strictEqual(sent.init.body.get('language_code'), 'unknown');
  assert.strictEqual(sent.init.body.get('keyterms'), null); // no hint words: they made the recogniser hear "CivicVoice" and wrong places
  assert.strictEqual(sent.init.body.get('file').type, 'audio/webm');
});

test('a language this state does not use is retried in the state language', async () => {
  const langs = [];
  const r = await sarvam.transcribe({ audio, cfg }, async (url, init) => {
    langs.push(init.body.get('language_code'));
    return { ok: true, status: 200, json: async () => (langs.length === 1 ? { transcript: 'അടുത്തത്.', language_code: 'ml-IN' } : { transcript: 'அடுத்தது.', language_code: 'ta-IN' }) };
  });
  assert.deepStrictEqual(langs, ['unknown', 'ta-IN']);
  assert.deepStrictEqual([r.text, r.detected_language, r.retried], ['அடுத்தது.', 'ta-IN', true]);
});

test('provider failures give clear errors and never throw', async () => {
  assert.strictEqual((await sarvam.transcribe({ audio, cfg }, reply(403, {}))).error, 'Sarvam key was refused');
  assert.strictEqual((await sarvam.transcribe({ audio, cfg }, reply(429, {}))).error, 'Sarvam is busy (rate limit); try again');
  assert.strictEqual((await sarvam.transcribe({ audio, cfg }, async () => { throw new Error('down'); })).error, 'Sarvam could not be reached');
  assert.strictEqual((await sarvam.speak({ text: 'x', lang: 'ta-IN', cfg }, reply(402, {}))).error, 'Sarvam credits used up');
  assert.strictEqual((await sarvam.transcribe({ audio: '', cfg })).code, 400);
});

test('text-to-speech: language voice from config, mp3 back, repeat served from memory', async () => {
  let calls = 0, body;
  const f = async (url, init) => { calls++; body = JSON.parse(init.body); return { ok: true, status: 200, json: async () => ({ audios: ['QUJD'] }) }; };
  const a = await sarvam.speak({ text: 'வணக்கம் test', lang: 'ta-IN', cfg }, f);
  const b = await sarvam.speak({ text: 'வணக்கம் test', lang: 'ta-IN', cfg }, f);
  assert.deepStrictEqual([a.audio, a.mime, b.cached, calls], ['QUJD', 'audio/mpeg', true, 1]);
  assert.deepStrictEqual([body.model, body.speaker, body.language_code, body.output_audio_codec], ['bulbul:v4-flash', 'gokul_ta_narration', 'ta-IN', 'mp3']);
  delete process.env.SARVAM_API_KEY;
});
