'use strict';
// Optional AI model (any OpenAI-compatible chat API). Anything it returns is checked against the user's own words.
// Which model: LLM_API_KEY + LLM_BASE_URL + LLM_MODEL if all set (e.g. a cloud server, or Ollama at
// http://localhost:11434/v1); otherwise Sarvam's chat API when SARVAM_API_KEY is set; LLM_PROVIDER=off turns it off.
const { normalize } = require('./extract');

function conf() {
  const e = process.env;
  if (String(e.LLM_PROVIDER || '').toLowerCase() === 'off') return null;
  if (e.LLM_API_KEY && e.LLM_BASE_URL && e.LLM_MODEL) {
    return { url: e.LLM_BASE_URL.replace(/\/$/, '') + '/chat/completions', model: e.LLM_MODEL, headers: { authorization: 'Bearer ' + e.LLM_API_KEY } };
  }
  if (e.SARVAM_API_KEY) {
    return { url: (e.SARVAM_BASE_URL || 'https://api.sarvam.ai').replace(/\/$/, '') + '/v1/chat/completions', model: e.SARVAM_LLM_MODEL || 'sarvam-105b-conversations', headers: { 'api-subscription-key': e.SARVAM_API_KEY } };
  }
  return null;
}
const enabled = () => Boolean(conf());
const modelName = () => (conf() || {}).model || null;

// One chat call; returns the reply text or null (never throws).
async function chat(system, user, ms, fetchImpl = fetch, maxTokens = 300) {
  const c = conf();
  if (!c) return null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetchImpl(c.url, {
      method: 'POST', signal: ctl.signal,
      headers: { 'content-type': 'application/json', ...c.headers },
      body: JSON.stringify({ model: c.model, temperature: 0, max_tokens: maxTokens, messages: [{ role: 'system', content: system }, { role: 'user', content: String(user).slice(0, 2000) }] }),
    });
    if (!res.ok) return null;
    const msg = (((await res.json()).choices || [])[0] || {}).message;
    return msg && typeof msg.content === 'string' ? msg.content : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
const jsonIn = (raw) => { const m = typeof raw === 'string' && raw.match(/\{[\s\S]*\}/); try { return m ? JSON.parse(m[0]) : null; } catch { return null; } };

function grounded(value, text) {
  const hay = new Set(normalize(text).split(' '));
  const toks = normalize(value).split(' ').filter(Boolean);
  return toks.length > 0 && toks.every((t) => hay.has(t));
}

async function refine(text, cfg, fetchImpl = fetch) {
  if (!enabled()) return null;
  const types = Object.keys(cfg.issue_types || {});
  const system =
    'You extract fields from a citizen\'s civic complaint. Use ONLY facts stated in the text. ' +
    'If a field is not stated, return null. Never guess a place, department, number or date. ' +
    'Reply with JSON only: {"issue_type": one of ' + JSON.stringify(types) + ', "urgency": "low"|"medium"|"high", "landmark": string|null, "place": string|null}. ' +
    'The landmark must be words copied from the text. "place" is the town, area or district name, copied from the text. ' +
    'If the person corrected themselves ("not X, it is Y"), use the corrected words.';
  try {
    const j = jsonIn(await chat(system, text, 8000, fetchImpl));
    if (!j) return null;
    const out = {};
    if (typeof j.issue_type === 'string' && j.issue_type !== 'other' && types.includes(j.issue_type)) out.issue_type = j.issue_type;
    if (['low', 'medium', 'high'].includes(j.urgency)) out.urgency = j.urgency;
    if (typeof j.landmark === 'string' && grounded(j.landmark, text)) out.landmark = normalize(j.landmark);
    if (typeof j.place === 'string' && j.place.trim() && grounded(j.place, text)) out.place = j.place.trim();
    return Object.keys(out).length ? out : null;
  } catch {
    return null;
  }
}

// Agent page: when the rules cannot place a spoken command, ask the model to pick ONE allowed action.
// The answer is checked: a ticket number must appear in the words, a department must be a config key.
async function command(text, cfg, ctx, fetchImpl = fetch) {
  if (!enabled()) return null;
  const depts = Object.keys(cfg.departments || {});
  const system =
    'You map a spoken command from a municipal engineer (Tamil, Tanglish or English) to ONE action. Reply with JSON only: ' +
    '{"action": "open"|"back"|"start"|"done"|"note"|"filter"|"dept"|"role"|"status"|"help"|"none", "number": digits|null, "ref": a ticket reference from the list|null, "dept": one of ' + JSON.stringify(depts) + '|null, "filter": one of ' + JSON.stringify(ctx.filters || []) + '|null, "role": "engineer"|"chief"|null}. ' +
    'Screen: ' + (ctx.screen || 'list') + (ctx.form ? ' (the engineer is writing a work note)' : '') + '. ' +
    (ctx.tickets && ctx.tickets.length ? 'Tickets on screen, in order: ' + JSON.stringify(ctx.tickets.slice(0, 30)) + '. To open one by its place, position or problem, give its "ref". ' : '') +
    (((cfg.voice_examples || {}).staff || []).length ? 'Examples: ' + cfg.voice_examples.staff.filter((x) => Array.isArray(x)).slice(0, 20).map(([s, a]) => JSON.stringify(s) + ' -> ' + a).join('; ') + '. ' : '') +
    'Use "none" if the words are not a command for this page or you are unsure. Never invent a number.';
  try {
    const j = jsonIn(await chat(system, String(text).slice(0, 500), 6000, fetchImpl));
    if (!j) return null;
    const ok = ['open', 'back', 'start', 'done', 'filter', 'dept', 'role', 'status', 'help'];
    if (!ok.includes(j.action)) return null;
    if (j.action === 'open') {
      // Must be a ticket on screen, and its number or a word of its place must be in what was said (no guessing).
      const tk = typeof j.ref === 'string' && (ctx.tickets || []).find((x) => x.ref === j.ref);
      if (tk) {
        const places = require('./places'), heard = places.tokens(text);
        const num = String(Number(tk.ref.replace(/\D/g, '')));
        const named = places.tokens(tk.text).filter((w) => w.length >= 5).some((w) => places.has(heard, w));
        if (named || String(text).replace(/\D/g, ' ').split(' ').includes(num)) return { action: 'open', ref: tk.ref, by: 'ai' };
      }
      const d = String(j.number || '').replace(/\D/g, ''); return d && String(text).replace(/\D/g, ' ').split(' ').includes(String(Number(d))) ? { action: 'open', ref: 'CV-' + d.padStart(4, '0') } : null;
    }
    if (j.action === 'dept') return depts.includes(j.dept) ? { action: 'dept', dept: j.dept } : null;
    if (j.action === 'role') return ['engineer', 'chief'].includes(j.role) ? { action: 'role', role: j.role } : null;
    if (j.action === 'filter') return typeof j.filter === 'string' && (ctx.filters || []).some((f) => f.toLowerCase().includes(j.filter.toLowerCase())) ? { action: 'filter', filter: j.filter.toLowerCase() } : null;
    return { action: j.action };
  } catch {
    return null;
  }
}

// Citizen app: when the rules cannot place a short spoken command, ask the model to pick ONE allowed page action.
async function agent(text, ctx, fetchImpl = fetch) {
  if (!enabled()) return null;
  const allowed = ctx.actions || [];
  const system =
    'A citizen speaks to a voice complaint app, in Tamil, English or a mix. Decide if the words are a command to the app. ' +
    'Reply with JSON only: {"action": one of ' + JSON.stringify([...allowed, 'none']) + ', "number": digits|null}. ' +
    'Current page: ' + ctx.screen + '. "submit" only if they clearly ask to submit or send the complaint. ' +
    '"open" only with a complaint number they said. If the words describe a problem (a complaint) or you are unsure, answer "none".';
  try {
    const j = jsonIn(await chat(system, String(text).slice(0, 300), 6000, fetchImpl, 120));
    if (!j || !allowed.includes(j.action)) return null;
    if (j.action === 'open') { const d = String(j.number || '').replace(/\D/g, ''); return d && String(text).replace(/\D/g, ' ').split(' ').includes(String(Number(d))) ? { action: 'open', ref: 'CV-' + d.padStart(4, '0') } : null; }
    return { action: j.action };
  } catch {
    return null;
  }
}

module.exports = { enabled, modelName, refine, grounded, command, agent, chat };
