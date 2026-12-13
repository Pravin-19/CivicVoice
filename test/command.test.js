'use strict';
// Agent page voice commands (rules only; no AI key in tests).
const test = require('node:test');
const assert = require('node:assert');
const { command } = require('../lib/command');
const cfg = require('../config/tamil_nadu.json');

const c = (t, ctx) => command(t, cfg, ctx);

test('ticket numbers are only taken from the words heard', () => {
  assert.deepStrictEqual(c('open CV 8', { screen: 'list' }), { action: 'open', ref: 'CV-0008' });
  assert.deepStrictEqual(c('see v 12', { screen: 'list' }), { action: 'open', ref: 'CV-0012' });
  assert.strictEqual(c('show me the latest one', { screen: 'list' }).action, 'none');
});

test('work steps on the ticket page', () => {
  assert.strictEqual(c('start work', { screen: 'ticket' }).action, 'start');
  assert.strictEqual(c('mark it done', { screen: 'ticket', form: true }).action, 'done');
  assert.strictEqual(c('go back', { screen: 'ticket' }).action, 'back');
});

test('while writing, a sentence is the note even if it names a department or a number', () => {
  const r = c('water leak fixed by replacing the pipe joint near door 12', { screen: 'ticket', form: true });
  assert.strictEqual(r.action, 'note');
  assert.match(r.text, /pipe joint/);
});

test('departments, lists and roles', () => {
  assert.deepStrictEqual(c('water supply', { screen: 'list' }), { action: 'dept', dept: 'water' });
  assert.deepStrictEqual(c('switch to roads department', { screen: 'list' }), { action: 'dept', dept: 'roads' });
  assert.deepStrictEqual(c('reopened', { screen: 'list' }), { action: 'filter', filter: 'reopened' });
  assert.deepStrictEqual(c('chief engineer', { screen: 'list' }), { action: 'role', role: 'chief' });
  assert.strictEqual(c('help', { screen: 'list' }).action, 'help');
});

test('the API answers with rules and no key', async () => {
  process.env.DATA_DIR = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'cv-cmd-'));
  delete process.env.LLM_API_KEY;
  delete process.env.SARVAM_API_KEY;
  const { server } = require('../server');
  await new Promise((r) => server.listen(0, r));
  const res = await fetch('http://localhost:' + server.address().port + '/api/staff/command', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: 'blah blah', alternatives: ['open c v 7'], state: 'tamil_nadu', screen: 'list' }),
  });
  const j = await res.json();
  server.close();
  assert.deepStrictEqual([j.action, j.ref, j.engine], ['open', 'CV-0007', 'rules']); // a better guess from the alternatives is used
});

test('citizen review page: name and phone are taken only from the words said', () => {
  const { contactIn } = require('../lib/command');
  const cfg = require('../config/tamil_nadu.json');
  assert.deepStrictEqual(contactIn('My name is Kumar, my phone number is 98765 43210.', cfg), { phone: '9876543210', name: 'Kumar' });
  assert.deepStrictEqual(contactIn('என் பெயர் குமார், போன் நம்பர் 98765 43210', cfg), { phone: '9876543210', name: 'குமார்' });
  assert.deepStrictEqual(contactIn('call 12345', cfg), {}); // not a mobile number, no name: nothing filled
});
