'use strict';
// Voice commands for the Agent page (engineers and the Chief Engineer). Rules only, no keys needed.
// Returns one action; the page decides whether it is possible right now. Nothing is invented: a ticket
// number must be in the words heard, and a department must be one named in the state's config.
//
// ctx: { screen: 'list' | 'ticket', form: true when the "What was done?" form is open, filters: [labels] }

const words = (t) => String(t || '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ').trim();
const count = (t) => (t ? t.split(' ').length : 0);
const has = (t, re) => re.test(t);

// Department words: the config labels (English and local) plus a few everyday words for each one.
const DEPT_WORDS = { roads: ['road', 'roads'], storm_water: ['drain', 'drainage', 'storm water', 'stormwater'], solid_waste: ['garbage', 'waste', 'solid waste'], electrical: ['electrical', 'electricity', 'streetlight', 'street light'], water: ['water supply', 'water', 'drinking water'], general: ['general'] };
function deptIn(t, cfg) {
  const depts = (cfg && cfg.departments) || {};
  // Everyday words from the config first (Tamil, Tanglish, English): "கரண்ட்", "தண்ணி", "குப்பை"...
  const toks = require('./places').tokens(t);
  for (const [key, list] of Object.entries((cfg && cfg.dept_words) || {})) {
    if (depts[key] && list.some((w) => require('./places').has(toks, w, 1))) return key;
  }
  for (const [key, label] of Object.entries(depts)) {
    const names = [...(DEPT_WORDS[key] || [])];
    for (const v of Object.values(label || {})) if (typeof v === 'string') names.push(words(v.replace(/\(.*?\)/g, ' ')));
    for (const n of names.filter(Boolean).sort((a, b) => b.length - a.length)) if (new RegExp('(^|\\s)' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\s|$)', 'u').test(t)) return key;
  }
  return null;
}
// "CV 8", "C V 0008", "see v 12", "ticket 8", "number 8", "open 8"
function refIn(t) {
  const m = t.match(/(?:^|\s)(?:c\s?v|see\s?v|cv-|ticket|number|open|complaint)\s*-?\s*(\d{1,4})(?:\s|$)/) || t.match(/^(\d{1,4})$/);
  return m ? 'CV-' + m[1].padStart(4, '0') : null;
}
const FILTER_WORDS = [
  ['to do', /\b(to ?do|todo|pending)\b/], ['new', /\bnew\b/], ['in progress', /\b(in progress|ongoing|working)\b/],
  ['reopened', /\breopen(ed)?\b/], ['waiting', /\bwaiting\b/], ['closed', /\b(closed|finished tickets)\b/],
  ['over 24', /\b(over ?24|overdue|late|delayed)\b/], ['reopen used', /\b(reopen used|final)\b/], ['all', /\b(all|everything|escalated)\b/],
];

function command(text, cfg, ctx = {}) {
  const t = words(text);
  if (!t) return { action: 'none' };
  const n = count(t);
  const short = n <= 5;
  const verb = has(t, /\b(go to|switch|change|open|show|department)\b/);
  if (short && has(t, /\b(help|what can i say)\b/)) return { action: 'help' };
  if (ctx.screen === 'ticket' && short && has(t, /\b(go back|back|all tickets|ticket list|my tickets)\b|பின்னால்|திரும்ப/)) return { action: 'back' };
  if (ctx.screen === 'ticket' && short && has(t, /\b(start( the)? work|start|begin)\b|தொடங்கு/)) return { action: 'start' };
  if (ctx.screen === 'ticket' && short && has(t, /\b(mark( it)? (as )?done|work done|submit|finish(ed)?|complete(d)?)\b|முடிந்தது/)) return { action: 'done' };
  if (short && has(t, /\bchief( engineer)?\b/)) return { action: 'role', role: 'chief' };
  if (short && has(t, /\b(engineer|my tickets)\b/) && !has(t, /chief/)) return { action: 'role', role: 'engineer' };
  const ref = refIn(t);
  if (ref && (!ctx.form || n <= 4)) return { action: 'open', ref };
  const dept = deptIn(t, cfg);
  if (dept && (n <= 3 || (verb && short))) return { action: 'dept', dept };
  if (ctx.screen !== 'ticket' && short) for (const [f, re] of FILTER_WORDS) if (re.test(t)) return { action: 'filter', filter: f };
  if (short && has(t, /\b(status|details|read( it)?|summary|what is this)\b/)) return { action: 'status' };
  if (ctx.form) return { action: 'note', text: String(text).trim() }; // anything else, while writing, is the note
  return { action: 'none' };
}

// ---------- Citizen app: spoken page commands ----------
// The words live in the state config (nav_words: action -> phrases in each language), so no language is hard-coded.
// A command must be short; on the Record page, while the person is describing a problem, it must be very short,
// so a complaint like "the road near the bus stop is broken, please go and check" is never taken as "go back".
const ACTIONS_BY_SCREEN = {
  home: ['lang_en', 'lang_ta', 'voice_on', 'agent', 'state', 'record', 'track', 'open', 'help'],
  // agent and state are recognised everywhere; the page then decides (state: Home only; mid-complaint: finish first).
  record: ['lang_en', 'lang_ta', 'next', 'back', 'home', 'track', 'agent', 'state', 'photo', 'help'],
  review: ['lang_en', 'lang_ta', 'submit', 'back', 'home', 'track', 'agent', 'state', 'photo', 'help'],
  track: ['lang_en', 'lang_ta', 'open', 'record', 'home', 'track', 'back', 'agent', 'state', 'help'],
  status: ['lang_en', 'lang_ta', 'track', 'record', 'home', 'back', 'agent', 'state', 'photo', 'submit', 'help'],
};
const citizenActions = (ctx) => ACTIONS_BY_SCREEN[ctx.screen] || ACTIONS_BY_SCREEN.home;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Same matching as place names: Tamil words may carry a suffix ("சமர்ப்பிக்க" for "சமர்ப்பி"); English words match whole.
const places = require('./places');
const phraseIn = (t, p) => places.has(places.tokens(t), p);

function citizen(text, cfg, ctx = {}) {
  let t = words(text);
  for (const w of (cfg && cfg.wake_terms) || []) t = t.replace(new RegExp('(^|\\s)' + esc(words(w)) + '(\\s|$)', 'gu'), ' ').trim();
  t = t.replace(/\s+/g, ' ').trim();
  if (!t) return { action: 'none' };
  const n = count(t);
  const limit = ctx.screen === 'record' ? 3 : 8; // Home, Track, Status, Review: "என்ன பிரச்சனை இருக்குன்னு புது complaint பண்ணணும்"
  const nav = (cfg && cfg.nav_words) || {};
  // "Can you say it in English?" / "தமிழ்ல சொல்லு" work on every page, also in a slightly longer sentence.
  if (n <= 8) for (const action of ['lang_en', 'lang_ta']) if (citizenActions(ctx).includes(action) && (nav[action] || []).some((p) => phraseIn(t, p))) return { action };
  // "Can you explain the page, how do I register a complaint?" is a help question at any length (asked before any AI).
  if (n <= 25 && (nav.help || []).some((p) => p.split(' ').length >= 2 && phraseIn(t, p))) return { action: 'help' };
  // Status page: "I need to see the status page / status page போ" goes to the list, even in a longer sentence.
  if (ctx.screen === 'status' && n <= 20 && /status|ஸ்டேட்டஸ்|நிலை/i.test(t) && /page|பக்கம்|பேஜ்/i.test(t) && !/என்ன|என்னாச்சு|what|how/i.test(t)) return { action: 'track' };
  if (n > limit) return { action: 'none' };
  for (const action of citizenActions(ctx)) {
    if (action === 'open') { const ref = refIn(t); if (ref) return { action: 'open', ref }; continue; }
    let words = nav[action] || [];
    // On the Status page a status question ("what is the status?", "நிலைமை என்ன?") is answered on that page,
    // so status words do not mean "go to the Track list" there.
    if (action === 'track' && ctx.screen === 'status') {
      // ...but "status page போ / status page காமி / I need to see the status page" asks to go to the list.
      const statusWord = /status|ஸ்டேட்டஸ்|நிலை/i.test(t);
      const goWord = /page|பக்கம்|பேஜ்|போ|காமி|காட்டு|show|open|see|பார்க்கணும்|பாக்கணும்|பாரு/i.test(t);
      const question = /என்ன|என்னாச்சு|ஆச்சு|what|எப்படி|how/i.test(t);
      if (statusWord && goWord && !question) return { action: 'track' };
      words = words.filter((p) => !/status|ஸ்டேட்டஸ்|நிலை/i.test(p));
    }
    if (words.some((p) => phraseIn(t, p))) return { action };
  }
  return { action: 'none' };
}

// Name and phone said on the review page ("my name is Kumar, my number is 98765 43210"). Only words actually said.
function contactIn(text, cfg = {}) {
  const raw = String(text || '');
  const out = {};
  const digits = (raw.match(/(?:\+?91[\s-]*)?(?:\d[\s-]*){10,12}/g) || []).map((m) => m.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, ''));
  const phone = digits.find((d) => /^[6-9]\d{9}$/.test(d));
  if (phone) out.phone = phone;
  const t = words(raw);
  const stop = new Set(((cfg.name_stop_words) || []).map(words));
  // Fillers people say before a name ("my name வந்து Pravin") are skipped, never kept as part of the name.
  const filler = new Set(((cfg.name_filler_words) || []).map(words));
  // Every place a name marker appears is tried; the last real name wins ("name is not entered… my name is Pravin").
  let best = null;
  for (const m of (cfg.name_markers || []).map(words).filter(Boolean)) {
    for (let i = t.indexOf(m + ' '); i >= 0; i = t.indexOf(m + ' ', i + 1)) {
      if (i > 0 && t[i - 1] !== ' ') continue;
      const name = [];
      for (const w of t.slice(i + m.length + 1).split(' ')) {
        if (filler.has(w)) { if (name.length) break; continue; }
        if (!w || /\d/.test(w) || stop.has(w) || name.length === 3) break;
        name.push(w);
      }
      if (name.length && (!best || i > best.at)) best = { at: i, name };
    }
  }
  if (best) out.name = best.name.map((w) => (/^[a-z]/.test(w) ? w[0].toUpperCase() + w.slice(1) : w)).join(' ');
  return out;
}

// ---------- Agent page, Tamil and Tanglish too ----------
// Words come from the config (staff_words, staff_filter_words, dept_words, ordinal_words, open_words, lang_words).
// ctx.tickets = the tickets on screen, in order: [{ ref, text }] so "open the first one" or "open the Perungudi
// signal ticket" can be found. Anything the config words do not cover falls back to the English rules above.
const GENERIC = new Set(['road', 'street', 'main', 'near', 'signal', 'cross', 'nagar', 'lane', 'bus', 'stop', 'the', 'and']);
function staff(text, cfg = {}, ctx = {}) {
  let t = words(text);
  for (const w of cfg.wake_terms || []) t = t.replace(new RegExp('(^|\\s)' + esc(words(w)) + '(\\s|$)', 'gu'), ' ');
  t = t.replace(/\s+/g, ' ').trim();
  if (!t) return { action: 'none' };
  const toks = places.tokens(t), n = count(t), short = n <= 6;
  const inList = (list) => (list || []).some((p) => places.has(toks, p, 1));
  const W = cfg.staff_words || {};
  if (n <= 6 && inList((cfg.lang_words || {}).en)) return { action: 'lang', lang: 'en' };
  if (n <= 6 && inList((cfg.lang_words || {}).ta)) return { action: 'lang', lang: 'ta' };
  // A number: "CV 8", "சிவி 8", "டிக்கெட் 8"
  const refWords = (cfg.ref_words || []).map(words).filter(Boolean).sort((a, b) => b.length - a.length).map(esc).join('|');
  const m = refWords && t.match(new RegExp('(?:^|\\s)(?:' + refWords + ')\\s*-?\\s*0*(\\d{1,4})(?:\\s|$)', 'u'));
  const ref = refIn(t) || (m ? 'CV-' + m[1].padStart(4, '0') : null);
  if (ref && (!ctx.form || n <= 4)) return { action: 'open', ref };
  if (short && inList(W.help)) return { action: 'help' };
  if (ctx.screen === 'ticket' && short && inList(W.back)) return { action: 'back' };
  if (ctx.screen === 'ticket' && short && inList(W.start)) return { action: 'start' };
  if (ctx.screen === 'ticket' && short && inList(W.done)) return { action: 'done' };
  if (short && inList(W.user)) return { action: 'user' };
  if (short && inList(W.chief)) return { action: 'role', role: 'chief' };
  if (short && inList(W.engineer)) return { action: 'role', role: 'engineer' };
  const tickets = Array.isArray(ctx.tickets) ? ctx.tickets : [];
  if (!ctx.form && tickets.length) {
    // "முதல் டிக்கெட் open பண்ணு", "the last one"
    for (const [k, list] of Object.entries(cfg.ordinal_words || {})) {
      if (!inList(list)) continue;
      const i = k === 'last' ? tickets.length - 1 : Number(k) - 1;
      return tickets[i] ? { action: 'open', ref: tickets[i].ref, by: 'position' } : { action: 'none' };
    }
    // By place name: words of a ticket's place that were said ("Perungudi"). Common words ("road", "signal")
    // alone do not choose; if two tickets fit equally, ask which one.
    if (short || inList(cfg.open_words)) {
      const scored = tickets.map((x) => {
        const ws = places.tokens(x.text).filter((w) => w.length >= 4);
        const special = ws.filter((w) => !GENERIC.has(w) && places.has(toks, w)).length;
        const common = ws.filter((w) => GENERIC.has(w) && places.has(toks, w)).length;
        return { ref: x.ref, special, score: special * 2 + common };
      }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
      if (scored.length && (scored.length === 1 || scored[0].score > scored[1].score) && scored[0].special) return { action: 'open', ref: scored[0].ref, by: 'name' };
      if (scored.length > 1 && scored[0].score === scored[1].score) return { action: 'choose', refs: scored.filter((x) => x.score === scored[0].score).slice(0, 3).map((x) => x.ref) };
    }
  }
  const dept = deptIn(t, cfg);
  if (dept && short && !ctx.form) return { action: 'dept', dept };
  // "Open the department" with no department named: show the list and ask which one (never guess one).
  if (!dept && !ctx.form && /department|டிபார்ட்மென்ட்|டிபார்ட்மெண்ட்|துறை/i.test(t)) return { action: 'dept_pick' };
  if (ctx.screen !== 'ticket' && short) {
    for (const [f, list] of Object.entries(cfg.staff_filter_words || {})) if (inList(list)) return { action: 'filter', filter: f };
  }
  if (short && inList(W.status)) return { action: 'status' };
  return command(text, cfg, ctx);
}

module.exports = { command, staff, refIn, deptIn, citizen, citizenActions, contactIn };
