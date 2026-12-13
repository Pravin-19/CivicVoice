'use strict';
// Everyday answers people give, in Tamil, Tanglish (Tamil + English) and English. Rules only: no key, no network.
const test = require('node:test');
const assert = require('node:assert');
delete process.env.SARVAM_API_KEY; delete process.env.LLM_API_KEY;
const fs = require('fs'); const path = require('path');
const dialog = require('../lib/dialog');
const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config', 'tamil_nadu.json'), 'utf8'));
Object.defineProperty(cfg, '_places', { value: JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config', 'data', 'tn_places.json'), 'utf8')) });

test('"Is this what you said?" answers: yes', () => {
  for (const s of ['சரி', 'சரிங்க', 'ஆமா', 'ஆமாம், அதுதான்', 'சரியா இருக்கு', 'இது சரியாக உள்ளது', 'கரெக்ட்', 'ஓகே போலாம்', 'அடுத்து போலாம்',
    'yes', 'Yeah correct', 'okay', 'that\'s right', 'proceed', 'sari', 'seri pogalam', 'aama adhuthaan', 'correct thaan', 'ok ponga'])
    assert.strictEqual(dialog.answerKind(s, cfg), 'yes', s);
});
test('answers: no or a correction', () => {
  for (const s of ['இல்ல', 'இல்லை', 'தப்பு', 'சரியில்ல', 'அது இல்ல, Velachery தான்', 'மாத்துங்க', 'no', 'wrong', 'not correct', 'illa', 'thappu', 'venam'])
    assert.strictEqual(dialog.answerKind(s, cfg), 'no', s);
});
test('answers: more details (neither yes nor no)', () => {
  for (const s of ['அது Velachery 2nd street-ல', 'also the drainage is overflowing', 'மூணு நாளா தண்ணி வரல'])
    assert.strictEqual(dialog.answerKind(s, cfg), 'more', s);
});

const form = { issue_type: 'water_supply', urgency: 'medium', landmark: 'velachery 2nd street', district: 'Chennai' };
const rv = (s, f = form) => dialog.review(s, f, cfg);

test('review page: submit', async () => {
  for (const s of ['சமர்ப்பி', 'சமர்ப்பிங்க', 'submit பண்ணுங்க', 'இது சரியாக உள்ளது', 'எல்லாம் சரி', 'ok submit', 'yes', 'பதிவு பண்ணுங்க', 'samarpi'])
    assert.strictEqual((await rv(s)).action, 'submit', s);
});
test('review page: urgency changes, "not urgent" before "urgent"', async () => {
  for (const s of ['இது ரொம்ப அவசரம்', 'முக்கியமா ரொம்ப பிரச்சனை problem-ஆ இருக்கு', 'urgent', 'highly urgent please', 'high பண்ணுங்க', 'romba avasaram', 'உடனே பாக்கணும்'])
    assert.deepStrictEqual((await rv(s)).changes, { urgency: 'high' }, s);
  for (const s of ['அவசரம் இல்ல', 'not urgent', 'avasaram illa']) assert.deepStrictEqual((await rv(s)).changes, { urgency: 'low' }, s);
  assert.deepStrictEqual((await rv('ரொம்ப அவசரம்', { ...form, urgency: 'high' })).changes, { urgency: 'high' }); // already high: confirmed back
});
test('review page: district, problem, name and phone changes', async () => {
  assert.deepStrictEqual((await rv('மாவட்டம் மதுரை')).changes, { district: 'Madurai' });
  assert.deepStrictEqual((await rv('இல்ல, இது Tambaram')).changes, { district: 'Chengalpattu' });
  assert.deepStrictEqual((await rv('இது drainage problem')).changes, { issue_type: 'drainage' });
  assert.deepStrictEqual((await rv('my name is Kumar, phone 98765 43210')).changes, { name: 'Kumar', phone: '9876543210' });
  const both = await rv('urgent ஆக்கி submit பண்ணுங்க');
  assert.deepStrictEqual([both.action, both.changes, both.submit], ['change', { urgency: 'high' }, true]);
});
test('review page: plain "no" asks what to change; noise is not understood', async () => {
  assert.strictEqual((await rv('இல்ல')).action, 'no');
  assert.strictEqual((await rv('ம்ம்ம் அது வந்து')).action, 'none');
});
test('district: said, said as a taluk, or not said (no AI key: nothing guessed)', async () => {
  assert.strictEqual((await dialog.district('சென்னை', cfg)).district, 'Chennai');
  assert.strictEqual((await dialog.district('Velachery', cfg)).district, 'Chennai');
  assert.strictEqual((await dialog.district('கோயம்புத்தூர்', cfg)).district, 'Coimbatore');
  assert.strictEqual((await dialog.district('Ashok Nagar bus stop', cfg, true)).district, null);
});
test('summary without an AI key: built from the form, nothing added', async () => {
  const r = await dialog.summarize('Velachery-ல தண்ணி வரல', form, cfg, 'ta-IN');
  assert.deepStrictEqual(r, { summary: 'குடிநீர் பிரச்சனை, velachery 2nd street, Chennai', engine: 'rules' });
});

test('Agent page commands in Tamil, Tanglish and English', () => {
  const { staff } = require('../lib/command');
  const tickets = [{ ref: 'CV-0006', text: 'sholinganallur signal Road damage' }, { ref: 'CV-0001', text: 'perungudi signal Road damage' }];
  const ctx = { screen: 'list', tickets, filters: ['To do', 'New', 'In progress', 'Reopened', 'Waiting for citizen', 'Closed'] };
  const cases = [
    ['CivicVoice முதல் டிக்கெட் open பண்ணு', { action: 'open', ref: 'CV-0006', by: 'position' }],
    ['last ticket காட்டு', { action: 'open', ref: 'CV-0001', by: 'position' }],
    ['Perungudi signal ticket open பண்ணு', { action: 'open', ref: 'CV-0001', by: 'name' }],
    ['signal issue open பண்ணு', { action: 'choose', refs: ['CV-0006', 'CV-0001'] }], // two fit: ask which
    ['CV 001 open', { action: 'open', ref: 'CV-0001' }],
    ['சிவி 6 திற', { action: 'open', ref: 'CV-0006' }],
    ['Chief Engineer page-க்கு போ', { action: 'role', role: 'chief' }],
    ['சீஃப் இன்ஜினியர்', { action: 'role', role: 'chief' }],
    ['engineer page', { action: 'role', role: 'engineer' }],
    ['கரண்ட் department', { action: 'dept', dept: 'electrical' }],
    ['தண்ணி department காட்டு', { action: 'dept', dept: 'water' }],
    ['closed tickets open பண்ணு', { action: 'filter', filter: 'closed' }],
    ['க்ளோஸ்டு list காட்டு', { action: 'filter', filter: 'closed' }],
    ['English-ல பேசு', { action: 'lang', lang: 'en' }],
    ['தமிழ்ல பேசு', { action: 'lang', lang: 'ta' }],
    ['உதவி', { action: 'help' }],
    ['இன்னைக்கு மழை வருமா', { action: 'none' }], // not for this page
  ];
  for (const [s, want] of cases) assert.deepStrictEqual(staff(s, cfg, ctx), want, s);
  const tk = { screen: 'ticket', tickets };
  for (const [s, a] of [['வேலை ஆரம்பி', 'start'], ['முடிஞ்சது', 'done'], ['பின்னாடி போ', 'back'], ['விவரம் சொல்லு', 'status']]) assert.strictEqual(staff(s, cfg, tk).action, a, s);
});

test('citizen language commands work on every page and keep Tamil otherwise', () => {
  const { citizen } = require('../lib/command');
  for (const screen of ['home', 'record', 'review', 'track', 'status']) {
    assert.strictEqual(citizen('English-ல பேசு', cfg, { screen }).action, 'lang_en', screen);
    assert.strictEqual(citizen('தமிழ்ல பேசுங்க', cfg, { screen }).action, 'lang_ta', screen);
  }
});

test('"clear / erase / start again" is understood, even inside a long sentence; a complaint about clearing a drain is not', () => {
  const yes = ['Hey, clear this issue now. Clear the civic voice what I have said. இந்த நான் சொன்னத எல்லாமே மாத்தி understand பண்ணிருக்கேன். Clear பண்ணிரு. நான் திருப்பி சொல்றேன். இல்லை, இது சரியில்லை. எல்லாத்தையும் erase பண்ணி, எல்லாத்தையும் அழிச்சிரு.',
    'எல்லாத்தையும் அழிச்சிரு', 'அழிச்சிடுங்க', 'erase it', 'start again', 'மறுபடியும் ஆரம்பிக்கலாம்', 'நான் சொன்னதை clear பண்ணு', 'clear everything', 'cancel'];
  for (const s of yes) assert.strictEqual(dialog.answerKind(s, cfg), 'clear', s);
  const no = ['drainage block-ஐ clear பண்ணுங்க, இது ரொம்ப நாளா இருக்கு', 'the drain is not clear, water is overflowing', 'drain எல்லாம் clear பண்ணுங்க'];
  for (const s of no) assert.notStrictEqual(dialog.answerKind(s, cfg), 'clear', s);
});

test('Home page: the sentence decides (record, track, state, agent, voice on)', () => {
  const { citizen, staff } = require('../lib/command');
  const home = (s) => citizen(s, cfg, { screen: 'home' }).action;
  for (const s of ['record a complaint', 'I want to record a complaint please', 'புகார் பதிவு பண்ணணும்', 'complaint கொடுக்கணும்', 'CivicVoice new complaint']) assert.strictEqual(home(s), 'record', s);
  for (const s of ['track my status', 'track a complaint', 'என் புகார் நிலை', 'my complaints']) assert.strictEqual(home(s), 'track', s);
  for (const s of ['change the state', 'மாநிலத்தை மாத்து', 'state மாத்து']) assert.strictEqual(home(s), 'state', s);
  for (const s of ['agent mode', 'ஏஜென்ட் mode-க்கு போ', 'staff page']) assert.strictEqual(home(s), 'agent', s);
  for (const s of ['turn on voice', 'voice on பண்ணு']) assert.strictEqual(home(s), 'voice_on', s);
  assert.strictEqual(home('CivicVoice'), 'none'); // the wake word alone does nothing on Home
  assert.strictEqual(staff('user mode-க்கு மாத்து', cfg, { screen: 'list' }).action, 'user');
});

test('Track page: "clear all my drafts" (any language) means delete drafts; a position deletes one', () => {
  const { rules } = require('../lib/pageagent');
  for (const s of ['Clear all my drafts', 'நான் என்னோட draft எல்லாத்தையும் clear பண்ணிடு. அப்படின்னா நான் open பண்ணி save பண்ணாம submit பண்ணாம இருக்கறது எல்லாத்தையும் clear பண்ணிடு',
    'வரைவுகள் எல்லாம் அழிச்சிடு', 'delete my drafts', 'submit பண்ணாத எல்லாத்தையும் நீக்கு'])
    assert.deepStrictEqual(rules(s, cfg, 'track'), { action: 'delete_drafts' }, s);
  assert.deepStrictEqual(rules('முதல் draft-ஐ delete பண்ணு', cfg, 'track'), { action: 'delete_draft', position: 1 });
  assert.strictEqual(rules('show my drafts', cfg, 'track'), null); // just showing, not deleting
});

test('review page: "my name is not entered, it is Pravin, phone already given" fills only the name', async () => {
  const f = { issue_type: 'water_supply', urgency: 'low', landmark: 'swami nagar 3rd street', district: 'Namakkal', name: '', phone: '9090902025' };
  for (const s of ['Your name is not entered. Your name is Pravin. The phone number is already given.', 'பெயர் enter ஆகல. என் பெயர் பிரவின். Phone number already கொடுத்திருக்கேன்.']) {
    const r = await dialog.review(s, f, cfg);
    assert.strictEqual(r.action, 'change', s);
    assert.ok(r.changes.name === 'Pravin' || r.changes.name === 'பிரவின்', s);
    assert.strictEqual(r.changes.phone, undefined, s); // the phone was not changed
  }
});

test('"new complaint" in Tamil / Tanglish opens Record from Home, Track and Status (rules, no AI needed)', () => {
  const { citizen } = require('../lib/command');
  const said = ['புது complaint raise பண்ணு', 'இன்னொரு complaint பண்ணணும்', 'new complaint raise pannu', 'என்ன பிரச்சனை இருக்குன்னு புது complaint பண்ணணும்', 'இந்த மாதிரி ஒரு complaint raise பண்ணு', 'New-ஆ ஒரு complaint போடணும்'];
  for (const screen of ['home', 'track', 'status']) for (const s of said) assert.strictEqual(citizen(s, cfg, { screen }).action, 'record', screen + ': ' + s);
});

test('a name said with fillers ("my name வந்து Pravin") keeps only the name', () => {
  const cmd = require('../lib/command.js');
  const tn = require('../config/tamil_nadu.json');
  assert.equal(cmd.contactIn('வந்து my name வந்து Pravin', tn).name, 'Pravin');
  assert.equal(cmd.contactIn('நான் இப்போதைக்கு phone name வந்து Praveen. Phone number வந்து', tn).name, 'Praveen');
  assert.equal(cmd.contactIn('என் பெயர் அது வந்து பிரவீன்', tn).name, 'பிரவீன்');
  assert.equal(cmd.contactIn('my name is Pravin Kumar', tn).name, 'Pravin Kumar');
});

test('Status and Track pages understand track, agent, state and back in Tamil/Tanglish', () => {
  const cmd = require('../lib/command.js');
  const tn = require('../config/tamil_nadu.json');
  const on = (screen, s) => cmd.citizen(s, tn, { screen }).action;
  assert.equal(on('status', 'tracking page-க்கு போகணும்'), 'track');
  assert.equal(on('status', 'என் complaints பக்கம் போ'), 'track');
  assert.equal(on('status', 'agent mode-க்கு மாத்து'), 'agent');
  assert.equal(on('status', 'state மாத்து'), 'state'); // the page answers "change it on Home"
  assert.equal(on('status', 'பின்னாடி போ'), 'back');
  assert.equal(on('track', 'agent page-க்கு போ'), 'agent');
  assert.equal(on('review', 'ஆமா'), 'none'); // "yes" to the name check is not a page command
});

test('everyday place names (Ooty, ஊட்டி, Kovai, Trichy) find their LGD district', () => {
  const places = require('../lib/places.js');
  const tn = { ...require('../config/tamil_nadu.json') };
  tn._places = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '../config/data/tn_places.json'), 'utf8'));
  assert.equal(places.findPlace('Ooty', tn).district, 'The Nilgiris');
  assert.equal(places.findPlace('ஊட்டி-ல இருக்கேன்', tn).district, 'The Nilgiris');
  assert.equal(places.findPlace('naan kovai la irukken', tn).district, 'Coimbatore');
  assert.equal(places.findPlace('Trichy bus stand', tn).district, 'Tiruchirappalli');
});

test('a status question on the Status page is answered there, not sent to the Track list', () => {
  const cmd = require('../lib/command.js');
  const tn = require('../config/tamil_nadu.json');
  assert.equal(cmd.citizen('What is the status of the complaint?', tn, { screen: 'status' }).action, 'none');
  assert.equal(cmd.citizen('என் complaint நிலைமை என்ன?', tn, { screen: 'status' }).action, 'none');
  assert.equal(cmd.citizen('tracking page-க்கு போ', tn, { screen: 'status' }).action, 'track');
  assert.equal(cmd.citizen('complaint status', tn, { screen: 'home' }).action, 'track');
});
