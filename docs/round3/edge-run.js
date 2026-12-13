'use strict';
// Edge-case run against a live CivicVoice server (default http://localhost:3000). Zero dependencies.
// Usage: node docs/round3/edge-run.js [baseUrl]   -> writes docs/round3/EDGE-TEST-REPORT.md
// Covers Tamil, English and Tanglish across the page agents, review, answers, districts, issue types,
// comparison (merge), the staff board, robustness (bad input) and a speech round trip (Sarvam voice -> Sarvam STT).
const fs = require('fs');
const path = require('path');
const BASE = process.argv[2] || 'http://localhost:3000';
const S = 'tamil_nadu';
const rows = [];

async function post(p, body, raw) {
  const t0 = Date.now();
  try {
    const r = await fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: raw !== undefined ? raw : JSON.stringify(body) });
    const txt = await r.text();
    let json = null; try { json = JSON.parse(txt); } catch { /* not json */ }
    return { status: r.status, json, ms: Date.now() - t0 };
  } catch (e) { return { status: 0, json: null, ms: Date.now() - t0, err: e.message }; }
}
function rec(group, lang, input, expected, got, ok, ms) {
  rows.push({ group, lang, input: String(input).slice(0, 90), expected: String(expected), got: String(got), ok, ms });
  process.stdout.write(ok ? '.' : 'F');
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// [screen, mode, lang, text, expected action]
const AGENT = [
  ['home', 'home', 'ta', 'புது complaint raise பண்ணு', 'record'],
  ['home', 'home', 'ta', 'இன்னொரு புகார் கொடுக்கணும்', 'record'],
  ['home', 'home', 'ta', 'என் புகார்கள்', 'track'],
  ['home', 'home', 'ta', 'உதவி', 'help'],
  ['home', 'home', 'ta', 'மாநிலத்தை மாத்து', 'state'],
  ['home', 'home', 'ta', 'ஏஜென்ட் பக்கம்', 'agent'],
  ['home', 'home', 'ta', 'இந்த பக்கத்தை எப்படி use பண்ணணும் தெரியல', 'help'],
  ['home', 'home', 'en', 'raise a new complaint', 'record'],
  ['home', 'home', 'en', 'track my complaint', 'track'],
  ['home', 'home', 'en', 'open the agent mode', 'agent'],
  ['home', 'home', 'en', 'change the state', 'state'],
  ['home', 'home', 'en', 'how does this work', 'help'],
  ['home', 'home', 'en', 'can you say it in English', 'lang_en'],
  ['home', 'home', 'tanglish', 'puthu complaint raise pannu', 'record'],
  ['home', 'home', 'tanglish', 'en pugargal', 'track'],
  ['home', 'home', 'tanglish', 'english la pesu', 'lang_en'],
  ['home', 'home', 'tanglish', 'eppadi use pannanum', 'help'],
  ['status', 'status', 'ta', 'tracking page-க்கு போகணும்', 'track'],
  ['status', 'status', 'ta', 'பின்னாடி போ', 'back'],
  ['status', 'status', 'ta', 'agent mode-க்கு மாத்து', 'agent'],
  ['status', 'status', 'en', 'go to the tracking page', 'track'],
  ['status', 'status', 'en', 'go home', 'home'],
  ['status', 'status', 'en', 'raise a new complaint', 'record'],
  ['status', 'status', 'tanglish', 'pinnadi po', 'back'],
  ['track', 'track', 'en', 'open agent page', 'agent'],
  ['track', 'track', 'ta', 'தமிழ்ல பேசு', 'lang_ta'],
  ['record', 'report', 'ta', 'Guindy-ல road-ல பெரிய pothole இருக்கு, track பண்ணவே முடியல, ரொம்ப கஷ்டமா இருக்கு', 'none'],
  ['record', 'report', 'en', 'can you say it in English', 'lang_en'],
  ['review', 'confirm', 'ta', 'submit பண்ணு', 'submit'],
  ['review', 'confirm', 'en', 'submit it', 'submit'],
  ['review', 'confirm', 'ta', 'ஆமா', 'none'],
  ['review', 'confirm', 'en', 'my name is Pravin', 'contact'],
  ['review', 'confirm', 'ta', 'என் பேரு வந்து பிரவீன்', 'contact'],
];
const PAGE = [
  ['track', 'en', 'delete all my drafts', 'delete_drafts'],
  ['track', 'ta', 'முதல் draft delete பண்ணு', 'delete_draft'],
  ['track', 'ta', 'என்னோட drafts எல்லாம் அழிச்சிரு', 'delete_drafts'],
  ['track', 'ta', 'CV-0006 open பண்ணு', 'open'],
  ['track', 'en', 'show my closed complaints', 'show_tab'],
  ['track', 'ta', 'இன்னைக்கு வெயில் ரொம்ப அதிகமா இருக்கு', 'none'],
  ['home', 'en', 'what is the weather today', 'none'],
];
const FIELDS = { issue_type: 'streetlight', district: 'The Nilgiris', landmark: 'Street 3', urgency: 'medium', name: '', phone: '' };
const REVIEW = [
  ['ta', 'இது ரொம்ப அவசரம்', 'change', (j) => j.changes && j.changes.urgency === 'high'],
  ['en', 'it is not urgent at all', 'change', (j) => j.changes && j.changes.urgency === 'low'],
  ['ta', 'district கோயம்புத்தூர்', 'change', (j) => j.changes && j.changes.district === 'Coimbatore'],
  ['en', 'my phone number is 9876543210', 'change', (j) => j.changes && j.changes.phone === '9876543210'],
  ['tanglish', 'idhu romba avasaram', 'change', (j) => j.changes && j.changes.urgency === 'high'],
  ['en', 'who won the cricket match yesterday', 'none', (j) => !j.submit && (j.action === 'none' || j.action === 'unclear')],
];
const ANSWER = [
  ['ta', 'சரி', 'yes'], ['ta', 'ஆமா correct தான்', 'yes'], ['ta', 'இல்ல', 'no'], ['en', 'yes that is right', 'yes'],
  ['en', 'no that is wrong', 'no'], ['ta', 'எல்லாம் அழிச்சிரு', 'clear'], ['en', 'clear everything and start again', 'clear'],
  ['tanglish', 'sari', 'yes'], ['tanglish', 'illa', 'no'],
];
const DISTRICT = [
  ['ta', 'நான் கோயம்புத்தூர்ல இருக்கேன்', 'Coimbatore'], ['en', 'I live in Madurai', 'Madurai'], ['en', 'Ooty', 'The Nilgiris'],
  ['tanglish', 'naan chennai la irukken', 'Chennai'], ['ta', 'மதுரை', 'Madurai'], ['en', 'Tambaram', 'Chengalpattu'],
];
const ISSUE = [
  ['ta', 'Street 3-ல street light நேத்து night-ல இருந்து எரியல', 'streetlight'],
  ['ta', 'குப்பை ஒரு வாரமா எடுக்கல', 'garbage'],
  ['en', 'the drain is overflowing near the bus stop', 'drainage'],
  ['en', 'big pothole on the main road near the signal', 'road_damage'],
  ['ta', 'மூணு நாளா குடிநீர் வரல', 'water_supply'],
  ['tanglish', 'road la periya pallam irukku signal kitta', 'road_damage'],
  ['en', 'there is an open manhole near the school gate', 'open_manhole'],
];
const MERGE = [
  ['ta', 'Ooty Street 3-ல street light எரியல', 'இல்ல, street light இல்ல, அங்க drain overflow ஆகுது, ரொம்ப நாத்தம்', 'replace'],
  ['ta', 'Ooty Street 3-ல street light எரியல', 'நேத்து night-ல இருந்து எரியல, ரொம்ப இருட்டா இருக்கு பயமா இருக்கு', 'add'],
  ['en', 'Big pothole near Guindy signal', 'Actually it is not a pothole, garbage is not collected for a week', 'replace'],
  ['en', 'Big pothole near Guindy signal', 'it has been there for two weeks and bikes are falling', 'add'],
];
const TICKETS = [{ ref: 'CV-0006', text: 'Road damage Sholinganallur signal' }, { ref: 'CV-0001', text: 'Road damage Perungudi signal' }];
const STAFF = [
  ['ta', 'முதல் ticket open பண்ணு', 'open'], ['en', 'open CV 6', 'open'], ['ta', 'closed list காட்டு', 'filter'],
  ['ta', 'Chief Engineer பக்கம்', 'role'], ['en', 'speak in English', 'lang'], ['tanglish', 'perungudi ticket kaattu', 'open'],
  ['en', 'what is the capital of France', 'none'],
];

(async () => {
  const t0 = Date.now();
  for (const [screen, mode, lang, text, exp] of AGENT) {
    const r = await post('/api/agent', { text, screen, mode, state: S });
    const got = r.json ? r.json.action : 'HTTP ' + r.status;
    rec('Page commands (citizen)', lang, `[${screen}] ${text}`, exp, got, got === exp, r.ms);
  }
  for (const [screen, lang, text, exp] of PAGE) {
    const info = { tab: 'all', drafts: 2, draft_list: ['Street light, Street 3', 'Road damage, Guindy'] };
    const r = await post('/api/page', { text, screen, state: S, info });
    const got = r.json ? r.json.action : 'HTTP ' + r.status;
    rec('Page AI (track/home)', lang, `[${screen}] ${text}`, exp, got, got === exp, r.ms);
  }
  for (const [lang, text, exp, check] of REVIEW) {
    const r = await post('/api/review', { text, fields: FIELDS, state: S });
    const got = r.json ? `${r.json.action} ${JSON.stringify(r.json.changes || {})}${r.json.submit ? ' SUBMIT' : ''}` : 'HTTP ' + r.status;
    rec('Review page edits', lang, text, exp, got, Boolean(r.json && check(r.json)), r.ms);
  }
  for (const [lang, text, exp] of ANSWER) {
    const r = await post('/api/answer', { text, state: S, mode: 'summary', summary: 'Street 3-ல street light எரியல' });
    const got = r.json ? r.json.kind : 'HTTP ' + r.status;
    rec('Yes / no / clear answers', lang, text, exp, got, got === exp, r.ms);
  }
  for (const [lang, text, exp] of DISTRICT) {
    const r = await post('/api/district', { text, state: S });
    const got = r.json ? r.json.district || 'none' : 'HTTP ' + r.status;
    rec('District from speech (LGD)', lang, text, exp, got, got === exp, r.ms);
  }
  for (const [lang, text, exp] of ISSUE) {
    const r = await post('/api/extract', { text, state: S });
    const got = r.json && r.json.fields ? r.json.fields.issue_type : 'HTTP ' + r.status;
    rec('Problem type from speech', lang, text, exp, got, got === exp, r.ms);
  }
  for (const [lang, before, now, exp] of MERGE) {
    const r = await post('/api/merge', { before, now, state: S });
    const got = r.json ? r.json.action : 'HTTP ' + r.status;
    rec('Compare 1st vs 2nd description', lang, `${before} → ${now}`, exp, got, got === exp, r.ms);
  }
  for (const [lang, text, exp] of STAFF) {
    const r = await post('/api/staff/command', { text, state: S, screen: 'list', tickets: TICKETS });
    const got = r.json ? r.json.action : 'HTTP ' + r.status;
    rec('Engineer board commands', lang, text, exp, got, got === exp, r.ms);
  }
  // Robustness: the server must answer every bad request without crashing (no 500, no hang).
  const BAD = [
    ['empty text', '/api/agent', { text: '', screen: 'home', state: S }],
    ['5,000 characters', '/api/agent', { text: 'அ'.repeat(5000), screen: 'home', state: S }],
    ['emoji only', '/api/extract', { text: '😡😡🚧🚧', state: S }],
    ['script tag', '/api/page', { text: '<script>alert(1)</script>', screen: 'track', state: S }],
    ['unknown state', '/api/agent', { text: 'track my complaint', screen: 'home', state: 'xx' }],
    ['numbers only', '/api/review', { text: '90 90 90 90 90', fields: FIELDS, state: S }],
    ['wrong types', '/api/district', { text: 12345, state: S }],
    ['invalid JSON', '/api/agent', null, '{"text": "oops"'],
    ['no body', '/api/answer', null, ''],
    ['transcribe without audio', '/api/transcribe', { state: S }],
    ['speak empty text', '/api/speak', { text: '', state: S }],
  ];
  for (const [name, p, body, raw] of BAD) {
    const r = await post(p, body, raw);
    const ok = r.status > 0 && r.status < 500;
    rec('Robustness (bad input)', '-', `${name} → ${p}`, 'no crash (status < 500)', 'HTTP ' + r.status, ok, r.ms);
  }
  const alive = await fetch(BASE + '/').then((r) => r.status).catch(() => 0);
  rec('Robustness (bad input)', '-', 'server still up after all of the above', '200', String(alive), alive === 200, 0);

  // Speech round trip: Sarvam voice says it, Sarvam STT writes it back. Synthetic voice, not a human.
  const RT = [
    ['ta', 'என் தெருவில் குப்பை ஒரு வாரமா எடுக்கல', 'ta-IN'], ['ta', 'மூணு நாளா குடிநீர் வரல', 'ta-IN'], ['ta', 'பின்னாடி போ', 'ta-IN'],
    ['en', 'There is a big pothole near Guindy signal', 'en-IN'], ['en', 'Open the agent mode', 'en-IN'], ['en', 'Delete all my drafts', 'en-IN'],
    ['tanglish', 'Street light எரியல, Street 3 Ooty', 'ta-IN'], ['tanglish', 'புது complaint raise பண்ணு', 'ta-IN'], ['tanglish', 'Track page-க்கு போ', 'ta-IN'],
  ];
  const norm = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}\p{M}\s]/gu, ' ').split(/\s+/).filter(Boolean);
  for (const [lang, text, code] of RT) {
    const sp = await post('/api/speak', { text, lang: code, state: S });
    if (!sp.json || !sp.json.audio) { rec('Speech round trip (TTS→STT)', lang, text, 'same words', 'speak HTTP ' + sp.status, false, sp.ms); continue; }
    const tr = await post('/api/transcribe', { audio: sp.json.audio, mime: sp.json.mime, lang: code, state: S });
    const heard = tr.json ? tr.json.text || '' : 'HTTP ' + tr.status;
    const a = norm(text), b = new Set(norm(heard));
    const score = a.length ? a.filter((w) => b.has(w)).length / a.length : 0;
    rec('Speech round trip (TTS→STT)', lang, text, 'same words (≥ 70%)', `${heard} (${Math.round(score * 100)}%)`, score >= 0.7, sp.ms + tr.ms);
    await sleep(300);
  }

  // Report
  const total = rows.length, pass = rows.filter((r) => r.ok).length;
  const by = (k) => [...new Set(rows.map((r) => r[k]))];
  const line = (g) => { const rs = rows.filter((r) => r.group === g); return `| ${g} | ${rs.length} | ${rs.filter((r) => r.ok).length} | ${rs.filter((r) => !r.ok).length} |`; };
  const langLine = (l) => { const rs = rows.filter((r) => r.lang === l); return `| ${l} | ${rs.length} | ${rs.filter((r) => r.ok).length} |`; };
  const esc = (s) => s.replace(/\|/g, '\\|');
  const md = [
    '# CivicVoice edge-case run',
    '',
    `Run: ${new Date().toISOString()} against ${BASE} · ${((Date.now() - t0) / 1000).toFixed(0)} s · script: docs/round3/edge-run.js`,
    '',
    `**${pass} of ${total} checks passed.** Live server, real Sarvam speech, voice and AI where the feature uses them. Speech round trips use the Sarvam voice, not a human speaker.`,
    '',
    '| Area | Checks | Passed | Failed |', '|---|---|---|---|', ...by('group').map(line),
    '',
    '| Language | Checks | Passed |', '|---|---|---|', ...by('lang').map(langLine),
    '',
    '## Failures', '',
    ...(rows.some((r) => !r.ok) ? ['| Area | Lang | Input | Expected | Got |', '|---|---|---|---|---|', ...rows.filter((r) => !r.ok).map((r) => `| ${r.group} | ${r.lang} | ${esc(r.input)} | ${esc(r.expected)} | ${esc(r.got)} |`)] : ['None.']),
    '',
    '## All checks', '',
    '| # | Area | Lang | Input | Expected | Got | OK | ms |', '|---|---|---|---|---|---|---|---|',
    ...rows.map((r, i) => `| ${i + 1} | ${r.group} | ${r.lang} | ${esc(r.input)} | ${esc(r.expected)} | ${esc(r.got)} | ${r.ok ? 'yes' : '**no**'} | ${r.ms} |`),
    '',
  ].join('\n');
  const out = path.join(__dirname, 'EDGE-TEST-REPORT.md');
  fs.writeFileSync(out, md);
  console.log(`\n${pass}/${total} passed -> ${out}`);
})();
