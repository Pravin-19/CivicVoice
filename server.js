'use strict';
// CivicVoice server: static files + small JSON API. Node built-ins only.
const http = require('http');
const fs = require('fs');
const path = require('path');
const store = require('./lib/store');
const llm = require('./lib/llm');
const wispr = require('./lib/wispr');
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

function loadConfigs() {
  const all = {};
  for (const f of fs.readdirSync(CONFIG_DIR)) {
    if (!f.endsWith('.json') || f === 'seed.json') continue;
    const c = JSON.parse(fs.readFileSync(path.join(CONFIG_DIR, f), 'utf8'));
    if (c.state_code) all[c.state_code] = c;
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
    return send(res, 200, {
      ai: llm.enabled(),
      engine: llm.enabled() ? 'AI model on' : 'Built-in rules (key not set)',
      stt: wispr.enabled() ? 'wispr' : 'browser',
      stt_label: wispr.enabled() ? 'Wispr Flow speech' : 'Browser speech (Wispr key not set)',
      states,
      default_state: DEFAULT_STATE,
    });
  }
  if (req.method === 'GET' && p === '/api/config') return send(res, 200, cfgFor(url.searchParams.get('state')));
  if (req.method === 'GET' && p === '/api/complaints/latest') return send(res, 200, store.latest() || { none: true });
  if (req.method === 'GET' && p === '/api/complaints') return send(res, 200, store.load());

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
    if (ov) {
      out = extract(text, cfg, ov);
      engine = 'ai';
    }
    return send(res, 200, { ...out, engine, heard: text });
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
  if (req.method === 'POST' && p === '/api/transcribe') {
    const b = await readBody(req, 8 * 1024 * 1024);
    const r = await wispr.transcribe({ audio: b.audio, lang: b.lang, cfg: cfgFor(b.state) });
    return r.error ? send(res, r.code || 502, { error: r.error }) : send(res, 200, r);
  }
  if (req.method === 'POST' && p === '/api/complaints') {
    const b = await readBody(req);
    const r = store.create(b.fields, b.state);
    return r.error ? send(res, 400, { error: r.error }) : send(res, 201, { reference: r.record.reference, record: r.record });
  }
  const m = p.match(/^\/api\/complaints\/(CV-\d+)\/(advance|reopen)$/);
  if (req.method === 'POST' && m) {
    const r = m[2] === 'advance' ? store.advance(m[1]) : store.reopen(m[1], await readBody(req).catch(() => ({})));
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

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/') || url.pathname === '/health') await api(req, res, url);
    else serveStatic(req, res, url);
  } catch (e) {
    send(res, e.code === 413 || e.code === 400 ? e.code : 500, { error: e.message || 'server error' });
  }
});

if (require.main === module) {
  server.listen(PORT, '0.0.0.0', () => console.log(`CivicVoice running on http://localhost:${PORT} (${llm.enabled() ? 'AI model on' : 'built-in rules, key not set'})`));
}
module.exports = { server };
