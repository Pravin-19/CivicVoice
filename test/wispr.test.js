'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const wispr = require('../lib/wispr');

const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config', 'tamil_nadu.json'), 'utf8'));

test('without a key it reports "key not set" and never calls out', async () => {
  delete process.env.WISPR_API_KEY;
  let called = false;
  const r = await wispr.transcribe({ audio: 'AAAA', lang: 'ta-IN', cfg }, async () => { called = true; });
  assert.strictEqual(r.code, 503);
  assert.match(r.error, /key not set/);
  assert.strictEqual(called, false);
});

test('sends the documented request shape and returns the text', async () => {
  process.env.WISPR_API_KEY = 'test-key';
  let sent;
  const fake = async (url, opts) => {
    sent = { url, opts, body: JSON.parse(opts.body) };
    return { ok: true, json: async () => ({ text: ' OMR la periya pallam ', detected_language: 'ta' }) };
  };
  const r = await wispr.transcribe({ audio: 'UklGRg==', lang: 'ta-IN', cfg }, fake);
  assert.strictEqual(r.text, 'OMR la periya pallam');
  assert.strictEqual(sent.opts.headers.authorization, 'Bearer test-key');
  assert.ok(sent.url.endsWith('/api/v1/dash/api'));
  assert.strictEqual(sent.body.audio, 'UklGRg==');
  assert.deepStrictEqual(sent.body.language, ['ta', 'en']);
  assert.ok(sent.body.context.dictionary_context.includes('Sholinganallur'));
  delete process.env.WISPR_API_KEY;
});

test('errors and bad responses fail safely', async () => {
  process.env.WISPR_API_KEY = 'k';
  assert.strictEqual((await wispr.transcribe({ audio: 'x', lang: 'ta', cfg }, async () => ({ ok: false, status: 401 }))).code, 502);
  assert.strictEqual((await wispr.transcribe({ audio: 'x', lang: 'ta', cfg }, async () => { throw new Error('down'); })).code, 502);
  assert.strictEqual((await wispr.transcribe({ audio: 'x', lang: 'ta', cfg }, async () => ({ ok: true, json: async () => ({}) }))).code, 502);
  assert.strictEqual((await wispr.transcribe({ audio: '', lang: 'ta', cfg }, async () => ({}))).code, 400);
  delete process.env.WISPR_API_KEY;
});
