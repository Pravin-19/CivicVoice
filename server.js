'use strict';
// CivicVoice server: static files + small JSON API. Node built-ins only.
const http = require('http');
const fs = require('fs');
const path = require('path');
const store = require('./lib/store');
const llm = require('./lib/llm');
const wispr = require('./lib/wispr');
const sarvam = require('./lib/sarvam');
const { findPlace } = require('./lib/places');
const dialog = require('./lib/dialog');
const pageAgent = require('./lib/pageagent');
const voiceLog = require('./lib/voicelog');
const auth = require('./lib/auth');
const staffCommand = require('./lib/command');
const { extract, landmarkAnswer, detectIssue, intents, normalize } = require('./lib/extract');

// The browser may hear several possible sentences. Keep the one the extractor understands best
// (highest confidence, first wins on a tie). Nothing is invented: every candidate is the user's words.
function candidates(b) {
  const list = Array.isArray(b.alternatives) ? b.alternatives : [];
  const all = [b.text, ...list].map((t) => String(t || '').slice(0, 1000).trim()).filter(Boolean);
  return [...new Set(all)].slice(0, 6);
}

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC = path.join(__dirname, 'public');
const CONFIG_DIR = path.join(__dirname, 'config');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

// Official list of states and union territories (LGD), saved in config/data/lgd_states.json.
const LGD_STATES = (() => { try { return JSON.parse(fs.readFileSync(path.join(CONFIG_DIR, 'data', 'lgd_states.json'), 'utf8')).states || []; } catch (e) { return []; } })();

function loadConfigs() {
  const all = {};
  for (const f of fs.readdirSync(CONFIG_DIR)) {
    if (!f.endsWith('.json') || f === 'seed.json') continue;
    const c = JSON.parse(fs.readFileSync(path.join(CONFIG_DIR, f), 'utf8'));
    if (c.state_code) all[c.state_code] = c;
    // The state's LGD place list (taluks -> district), kept out of /api/config (not enumerable) and not inherited.
    if (c.places_file) {
      try { Object.defineProperty(c, '_places', { value: JSON.parse(fs.readFileSync(path.join(CONFIG_DIR, c.places_file), 'utf8')) }); } catch (e) { /* no place list: districts only */ }
    }
  }
  // A state can inherit missing wording/rules from another state (English wording only for phrases).
  for (const c of Object.values(all)) {
    const base = c.inherit && all[c.inherit];
    if (!base) continue;
    for (const k of Object.keys(base)) {
      if (k === 'phrases') {
        for (const [pk, pv] of Object.entries(base.phrases)) {
          if (!c.phrases[pk]) c.phrases[pk] = { en: pv.en };
        }
      } else if (c[k] === undefined) {
        c[k] = base[k];
      }
    }
  }
  return all;
}
const CONFIGS = loadConfigs();
const DEFAULT_STATE = CONFIGS.tamil_nadu ? 'tamil_nadu' : Object.keys(CONFIGS)[0];
const cfgFor = (code) => CONFIGS[code] || CONFIGS[DEFAULT_STATE];

// Voice providers, each chosen on its own. STT_PROVIDER / TTS_PROVIDER: auto (default), sarvam, wispr, browser.
// auto = Sarvam if its key is set, else Wispr (speech-to-text only), else the browser's own speech.
function sttProvider() {
  const want = String(process.env.STT_PROVIDER || 'auto').toLowerCase();
  if (want === 'browser') return 'browser';
  if ((want === 'auto' || want === 'sarvam') && sarvam.enabled()) return 'sarvam';
  if ((want === 'auto' || want === 'wispr') && wispr.enabled()) return 'wispr';
  return 'browser';
}
function ttsProvider() {
  const want = String(process.env.TTS_PROVIDER || 'auto').toLowerCase();
  return (want === 'auto' || want === 'sarvam') && sarvam.enabled() ? 'sarvam' : 'browser';
}
const STT_LABEL = { sarvam: 'Sarvam speech (' + sarvam.sttModel() + ')', wispr: 'Wispr Flow speech', browser: 'Browser speech (speech key not set)' };

function send(res, code, body, type = 'application/json') {
  res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function readBody(req, limit = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(Object.assign(new Error('too large'), { code: 413 }));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch {
        reject(Object.assign(new Error('invalid JSON'), { code: 400 }));
      }
    });
    req.on('error', reject);
  });
}

async function api(req, res, url) {
  const p = url.pathname;
  if (req.method === 'GET' && p === '/health') return send(res, 200, { ok: true });
  if (req.method === 'GET' && p === '/api/info') {
    const states = Object.values(CONFIGS).map((c) => ({ code: c.state_code, name: c.state_name, stub: Boolean(c.stub) }));
    // State picker: every state and union territory from LGD; only states with a full (non-demo) config can be chosen.
    const picker = LGD_STATES.map((s) => {
      const c = Object.values(CONFIGS).find((x) => String(x.state_name).toLowerCase() === s.name.toLowerCase());
      return { name: s.name, lgd: s.lgd, code: c ? c.state_code : null, enabled: Boolean(c && !c.stub) };
    });
    return send(res, 200, {
      ai: llm.enabled(),
      engine: llm.enabled() ? 'AI model on (' + llm.modelName() + ')' : 'Built-in rules (key not set)',
      stt: sttProvider(),
      stt_label: STT_LABEL[sttProvider()],
      stt_format: sttProvider() === 'sarvam' ? 'webm' : 'wav', // Sarvam takes compressed audio: about 15x smaller uploads
      tts: ttsProvider(),
      tts_label: ttsProvider() === 'sarvam' ? 'Sarvam voice (' + sarvam.ttsModel() + ')' : 'Browser voice',
      states,
      picker,
      default_state: DEFAULT_STATE,
      auth: auth.publicInfo(),
    });
  }
  if (req.method === 'GET' && p === '/api/config') return send(res, 200, cfgFor(url.searchParams.get('state')));
  if (req.method === 'GET' && p === '/api/me') {
    if (!auth.enabled()) return send(res, 200, { signin: false });
    const me = await auth.userFrom(req);
    return me ? send(res, 200, me) : send(res, 401, { error: 'sign in required' });
  }
  // Sign-in (optional, Supabase): when on, complaints and staff actions need a signed-in user.
  // Citizens see and act on only their own complaints; engineers work only their department; the chief only views.
  const signin = auth.enabled();
  const user = signin && (p.startsWith('/api/complaints') || p.startsWith('/api/staff/')) ? await auth.userFrom(req) : null;
  if (signin && (p.startsWith('/api/complaints') || p.startsWith('/api/staff/')) && !user) return send(res, 401, { error: 'sign in required' });
  const mine = (list) => (signin && user.role === 'citizen' ? list.filter((r) => r.user_id === user.id) : list);
  if (req.method === 'GET' && p === '/api/complaints/latest') { const own = mine(store.load()); return send(res, 200, own[own.length - 1] || { none: true }); }
  if (req.method === 'GET' && p === '/api/complaints') return send(res, 200, mine(store.load()));

  if (req.method === 'POST' && p === '/api/extract') {
    const b = await readBody(req);
    const cfg = cfgFor(b.state);
    const cands = candidates(b);
    if (!cands.length) cands.push('');
    if (b.mode === 'landmark') return send(res, 200, { landmark: landmarkAnswer(cands[0], cfg) });
    if (b.mode === 'issue') {
      const hit = cands.map((t) => detectIssue(normalize(t), cfg)).find((x) => x !== 'other');
      return send(res, 200, { issue_type: hit || 'other' });
    }
    let text = cands[0];
    let out = extract(text, cfg);
    for (const t of cands.slice(1)) {
      const o = extract(t, cfg);
      if (o.confidence > out.confidence) {
        out = o;
        text = t;
      }
    }
    let engine = 'rules';
    const ov = await llm.refine(text, cfg);
    const aiPlace = ov && ov.place;
    if (ov) delete ov.place;
    if (ov) {
      out = extract(text, cfg, ov);
      engine = 'ai';
    }
    // District from the LGD lists (district or taluk named in the words); never guessed.
    // The AI model's place (the corrected one, copied from the words) is tried first, then the whole text.
    const place = (aiPlace && findPlace(aiPlace, cfg)) || findPlace(text, cfg);
    if (place && out.fields && !out.fields.district) out.fields.district = place.district;
    return send(res, 200, { ...out, engine, heard: text, place });
  }
  if (req.method === 'POST' && p === '/api/intent') {
    const b = await readBody(req);
    const cfg = cfgFor(b.state);
    const merged = { yes: false, no: false, correct: false, skip: false, status: false };
    for (const t of candidates(b)) {
      const it = intents(t, cfg);
      for (const key of Object.keys(merged)) merged[key] = merged[key] || it[key];
    }
    // "yes" and "no" heard in different guesses means we do not know: ask again.
    if (merged.yes && merged.no) merged.yes = merged.no = false;
    return send(res, 200, merged);
  }
  // Agent page voice commands: rules first; the optional AI model only when the rules cannot place it.
  if (req.method === 'POST' && p === '/api/staff/command') {
    const b = await readBody(req);
    const cfg = cfgFor(b.state);
    const ctx = { screen: b.screen === 'ticket' ? 'ticket' : 'list', form: Boolean(b.form), filters: Array.isArray(b.filters) ? b.filters.slice(0, 12).map(String) : [],
      tickets: Array.isArray(b.tickets) ? b.tickets.slice(0, 60).map((x) => ({ ref: String(x.ref || ''), text: String(x.text || '').slice(0, 120) })).filter((x) => /^CV-\d+$/.test(x.ref)) : [] };
    for (const t of candidates(b)) {
      const r = staffCommand.staff(t, cfg, ctx);
      if (r.action !== 'none' && r.action !== 'choose') { const out = { ...r, heard: t, engine: 'rules' }; voiceLog.log({ route: 'staff', screen: ctx.screen, mode: ctx.mode, heard: out.heard, action: out.action, engine: out.engine || null }); return send(res, 200, out); }
    }
    // Said in Tamil letters ("பெருங்குடி signal")? Add Tamil spellings of the ticket places, then try again.
    const said = candidates(b)[0] || '';
    if (/[\u0B80-\u0BFF]/.test(said) && ctx.tickets.length && sarvam.enabled()) {
      const ta = await Promise.all(ctx.tickets.map((x) => sarvam.toTamil(x.text.split(/\s+/).slice(0, 4).join(' '))));
      const r = staffCommand.staff(said, cfg, { ...ctx, tickets: ctx.tickets.map((x, i) => ({ ...x, text: x.text + ' ' + (ta[i] || '') })) });
      if (r.action !== 'none') { const out = { ...r, heard: said, engine: 'rules' }; voiceLog.log({ route: 'staff', screen: ctx.screen, mode: ctx.mode, heard: out.heard, action: out.action, engine: out.engine || null }); return send(res, 200, out); }
    }
    { const r = staffCommand.staff(said, cfg, ctx); if (r.action === 'choose') { const out = { ...r, heard: said, engine: 'rules' }; voiceLog.log({ route: 'staff', screen: ctx.screen, mode: ctx.mode, heard: out.heard, action: out.action, engine: out.engine || null }); return send(res, 200, out); } }
    const ai = await llm.command(candidates(b)[0] || '', cfg, ctx);
    const out = ai ? { ...ai, heard: candidates(b)[0], engine: 'ai' } : { action: 'none', heard: candidates(b)[0] || '' };
    voiceLog.log({ route: 'staff', screen: ctx.screen, heard: out.heard, action: out.action, engine: out.engine || null });
    return send(res, 200, out);
  }
  if (req.method === 'POST' && p === '/api/transcribe') {
    const b = await readBody(req, 8 * 1024 * 1024);
    const prov = sttProvider();
    if (prov === 'browser') return send(res, 503, { error: 'speech key not set' });
    const args = { audio: b.audio, mime: b.mime, lang: b.lang, cfg: cfgFor(b.state) };
    const r = prov === 'sarvam' ? await sarvam.transcribe(args) : await wispr.transcribe(args);
    voiceLog.log(r.error ? { route: 'transcribe', error: r.error } : { route: 'transcribe', heard: r.text, lang: r.detected_language, ms: r.ms });
    return r.error ? send(res, r.code || 502, { error: r.error }) : send(res, 200, r);
  }
  // Spoken replies in the person's language (Sarvam). Without a key the browser's own voice is used.
  if (req.method === 'POST' && p === '/api/speak') {
    const b = await readBody(req);
    if (ttsProvider() !== 'sarvam') return send(res, 503, { error: 'voice key not set' });
    const r = await sarvam.speak({ text: b.text, lang: b.lang, cfg: cfgFor(b.state) });
    return r.error ? send(res, r.code || 502, { error: r.error }) : send(res, 200, r);
  }
  // The spoken conversation: one-line read-back, district (asked, then suggested from LGD), review-page answers.
  if (req.method === 'POST' && p === '/api/summary') {
    const b = await readBody(req);
    return send(res, 200, await dialog.summarize(String(b.text || '').slice(0, 2000), b.fields || {}, cfgFor(b.state), b.lang));
  }
  if (req.method === 'POST' && p === '/api/merge') {
    const b = await readBody(req);
    const r = await dialog.merge(String(b.before || '').slice(0, 1500), String(b.now || '').slice(0, 1500), cfgFor(b.state));
    voiceLog.log({ route: 'merge', heard: b.now, action: r.action, engine: r.engine });
    return send(res, 200, r);
  }
  if (req.method === 'POST' && p === '/api/district') {
    const b = await readBody(req);
    return send(res, 200, await dialog.district(String(b.text || '').slice(0, 2000), cfgFor(b.state), Boolean(b.infer)));
  }
  if (req.method === 'POST' && p === '/api/answer') {
    const b = await readBody(req);
    const r = await dialog.answer(String(b.text || '').slice(0, 1500), cfgFor(b.state), { mode: String(b.mode || ''), summary: String(b.summary || '') });
    voiceLog.log({ route: 'answer', mode: b.mode, heard: b.text, kind: r.kind, engine: r.engine });
    return send(res, 200, r);
  }
  if (req.method === 'POST' && p === '/api/review') {
    const b = await readBody(req);
    const r = await dialog.review(String(b.text || '').slice(0, 1000), b.fields || {}, cfgFor(b.state));
    voiceLog.log({ route: 'review', heard: b.text, action: r.action, engine: r.engine || null, detail: r.changes });
    return send(res, 200, r);
  }
  // Voice log (local only): GET /api/voice-log?misses=1&limit=200 ; page: /voice-log.html
  if (req.method === 'GET' && p === '/api/voice-log') {
    return send(res, 200, voiceLog.recent(Math.min(1000, Number(url.searchParams.get('limit')) || 200), url.searchParams.get('misses') === '1'));
  }
  // Page-aware understanding: what does this sentence ask for, on the page that is open?
  if (req.method === 'POST' && p === '/api/page') {
    const b = await readBody(req);
    const info = b.info && typeof b.info === 'object' ? b.info : {};
    const r = await pageAgent.decide(String(b.text || '').slice(0, 1000), cfgFor(b.state), String(b.screen || ''), info);
    voiceLog.log({ route: 'page', screen: b.screen, heard: b.text, action: r.action, engine: r.engine || null, detail: r.tab || r.ref || r.position || undefined });
    return send(res, 200, r);
  }
  // Citizen app: spoken page commands (go to track, submit, back...). Rules first; the AI model only for
  // short sentences off the Record page, so a complaint is never mistaken for a command.
  if (req.method === 'POST' && p === '/api/agent') {
    const b = await readBody(req);
    const cfg = cfgFor(b.state);
    const ctx = { screen: String(b.screen || 'home'), mode: String(b.mode || '') };
    if (ctx.screen === 'review') {
      const c = staffCommand.contactIn(candidates(b)[0] || '', cfg);
      if (c.name || c.phone) { const out = { action: 'contact', ...c, heard: candidates(b)[0], engine: 'rules' }; voiceLog.log({ route: 'agent', screen: ctx.screen, mode: ctx.mode, heard: out.heard, action: out.action, engine: out.engine || null }); return send(res, 200, out); }
    }
    for (const t of candidates(b)) {
      const r = staffCommand.citizen(t, cfg, ctx);
      if (r.action !== 'none') { const out = { ...r, heard: t, engine: 'rules' }; voiceLog.log({ route: 'agent', screen: ctx.screen, mode: ctx.mode, heard: out.heard, action: out.action, engine: out.engine || null }); return send(res, 200, out); }
    }
    const first = candidates(b)[0] || '';
    const short = first.split(/\s+/).filter(Boolean).length <= 25; // long sentences are understood too (the AI only picks from the actions allowed on this page)
    // Not while the app is asking a question (yes/no, which problem, where): those answers are not commands.
    const asking = ['confirm', 'correct', 'issue', 'landmark', 'geo', 'fixed', 'status', 'summary', 'district', 'track', 'name_ok', 'page_confirm'].includes(ctx.mode);
    if (short && !asking && ctx.screen !== 'record' && ctx.mode !== 'report') {
      const ai = await llm.agent(first, { screen: ctx.screen, actions: staffCommand.citizenActions(ctx) });
      if (ai) { const out = { ...ai, heard: first, engine: 'ai' }; voiceLog.log({ route: 'agent', screen: ctx.screen, mode: ctx.mode, heard: out.heard, action: out.action, engine: out.engine || null }); return send(res, 200, out); }
    }
    return send(res, 200, { action: 'none', heard: first }); // not logged: the page's own handling decides next
  }
  if (req.method === 'POST' && p === '/api/complaints') {
    const b = await readBody(req);
    const fields = { ...(b.fields || {}) };
    if (user && !fields.phone && user.phone) fields.phone = user.phone; // the number they signed in with
    const r = store.create(fields, b.state, user && user.id);
    return r.error ? send(res, 400, { error: r.error }) : send(res, 201, { reference: r.record.reference, record: r.record });
  }
  // Staff board: tickets per department (engineer) or the escalation board (chief). Phone is masked.
  if (req.method === 'GET' && p === '/api/staff/tickets') {
    if (signin && user.role === 'citizen') return send(res, 403, { error: 'staff only' });
    const cfg = cfgFor(url.searchParams.get('state'));
    const dept = signin && user.role === 'engineer' ? user.department : url.searchParams.get('department');
    const hours = cfg.escalate_after_hours || 24;
    const mask = (ph) => (ph ? ph.replace(/\d(?=\d{4})/g, '•') : null);
    const all = store.load();
    const byUser = {}; // how many complaints each signed-in reporter has filed (repeat reporters)
    for (const r of all) if (r.user_id) byUser[r.user_id] = (byUser[r.user_id] || 0) + 1;
    const list = all
      .map(({ user_id, ...r }) => ({ ...r, reporter_total: user_id ? byUser[user_id] : null, phone: mask(r.phone), department: (cfg.issue_types[r.issue_type] || {}).department || 'general', flags: store.flags(r, hours) }))
      .filter((r) => (dept ? r.department === dept : r.flags.length));
    return send(res, 200, { tickets: list.reverse(), escalate_after_hours: hours, hour_ms: store.HOUR });
  }
  const m = p.match(/^\/api\/complaints\/(CV-\d+)\/(start|done|resolve|reopen)$/);
  if (req.method === 'POST' && m) {
    const b = await readBody(req).catch(() => ({}));
    if (signin) {
      const rec = store.find(m[1]);
      if (!rec) return send(res, 404, { error: 'not found' });
      const citizenStep = m[2] === 'resolve' || m[2] === 'reopen';
      const recDept = (cfgFor(rec.state).issue_types[rec.issue_type] || {}).department || 'general';
      const ok = citizenStep ? rec.user_id === user.id : user.role === 'engineer' && user.department === recDept;
      if (!ok) return send(res, 403, { error: citizenStep ? 'only the person who filed it can do this' : 'only the engineer of this department can do this' });
    }
    const r = store[m[2]](m[1], b);
    return r.error ? send(res, r.code || 400, { error: r.error }) : send(res, 200, r.record);
  }
  return send(res, 404, { error: 'not found' });
}

function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC)) return send(res, 403, 'Forbidden', 'text/plain');
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, 'Not found', 'text/plain');
    send(res, 200, data, MIME[path.extname(file)] || 'application/octet-stream');
  });
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/') || url.pathname === '/health') await api(req, res, url);
    else serveStatic(req, res, url);
  } catch (e) {
    send(res, e.code === 413 || e.code === 400 ? e.code : 500, { error: e.message || 'server error' });
  }
}
const server = http.createServer(handle);

if (require.main === module) {
  server.listen(PORT, '0.0.0.0', () => console.log(`CivicVoice running on http://localhost:${PORT} (${llm.enabled() ? 'AI model on' : 'built-in rules, key not set'})`));
  // Optional HTTPS for testing on a phone over Wi-Fi: browsers allow the microphone only on https:// or localhost.
  // Off unless HTTPS_PORT is set and a certificate exists (a local test certificate, never committed).
  const httpsPort = Number(process.env.HTTPS_PORT) || 0;
  if (httpsPort) {
    const certDir = process.env.DATA_DIR || path.join(__dirname, 'data');
    const cert = process.env.HTTPS_CERT || path.join(certDir, 'cert.pem');
    const key = process.env.HTTPS_KEY || path.join(certDir, 'key.pem');
    if (fs.existsSync(cert) && fs.existsSync(key)) {
      require('https').createServer({ cert: fs.readFileSync(cert), key: fs.readFileSync(key) }, handle)
        .listen(httpsPort, '0.0.0.0', () => console.log(`CivicVoice also on https://<this computer's IP>:${httpsPort} (test certificate)`));
    } else console.log(`HTTPS_PORT set but no certificate at ${cert}; HTTPS not started`);
  }
}
module.exports = { server };
