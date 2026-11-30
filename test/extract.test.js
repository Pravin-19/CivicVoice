'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { extract, landmarkAnswer, intents } = require('../lib/extract');

const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config', 'tamil_nadu.json'), 'utf8'));
const run = (t) => extract(t, cfg);

test('1 OMR pothole in Tanglish', () => {
  const r = run('OMR-la Sholinganallur signal pakkathula periya pallam irukku, bike and car-la pogave problem aa irukku');
  assert.strictEqual(r.fields.issue_type, 'road_damage');
  assert.ok(r.fields.landmark.includes('sholinganallur signal'), r.fields.landmark);
  assert.strictEqual(r.fields.urgency, 'high');
  assert.ok(r.confidence >= 0.6);
});

test('2 drainage water near bus stand', () => {
  const r = run('bus stand pakkathula drainage thanni road-la ozhugudhu');
  assert.strictEqual(r.fields.issue_type, 'drainage');
  assert.strictEqual(r.fields.landmark, 'bus stand');
  assert.strictEqual(r.fields.urgency, 'medium');
});

test('3 streetlight near temple', () => {
  const r = run('streetlight 3 days ah illa temple pakkathula');
  assert.strictEqual(r.fields.issue_type, 'streetlight');
  assert.strictEqual(r.fields.landmark, 'temple');
});

test('4 water supply with no landmark asks for it, never invents one', () => {
  const r = run('no water supply in our colony since two days');
  assert.strictEqual(r.fields.issue_type, 'water_supply');
  assert.ok(r.missing.includes('landmark'));
  assert.strictEqual(r.fields.landmark, null);
  assert.strictEqual(r.next_prompt, 'ask_landmark');
});

test('5 open manhole is high urgency with safety flag', () => {
  const r = run('open manhole near school');
  assert.strictEqual(r.fields.issue_type, 'open_manhole');
  assert.strictEqual(r.fields.urgency, 'high');
  assert.strictEqual(r.fields.safety_flag, true);
  assert.strictEqual(r.fields.landmark, 'school');
});

test('6 unclear input is low confidence and asks which issue', () => {
  const r = run('hello test');
  assert.strictEqual(r.fields.issue_type, 'other');
  assert.ok(r.confidence < 0.6);
  assert.strictEqual(r.next_prompt, 'ask_issue');
});

test('7 Tamil script input', () => {
  const r = run('சோழிங்கநல்லூர் சிக்னல் பக்கத்துல பெரிய பள்ளம் இருக்கு');
  assert.strictEqual(r.fields.issue_type, 'road_damage');
  assert.ok(r.fields.landmark.includes('சிக்னல்'), r.fields.landmark);
});

test('landmark answer keeps the words the user said', () => {
  assert.strictEqual(landmarkAnswer('Perungudi signal pakkathula', cfg), 'perungudi signal');
  assert.strictEqual(landmarkAnswer('', cfg), null);
});

test('intents', () => {
  assert.ok(intents('aama', cfg).yes);
  assert.ok(intents('illa', cfg).no);
  assert.ok(intents('En complaint ennachu?', cfg).status);
  assert.ok(!intents('no water supply here', cfg).yes);
});
