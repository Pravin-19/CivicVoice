'use strict';
// Page-aware understanding for the citizen app. Each page lists what can be done on it; a sentence the page's
// own rules did not place is matched to ONE of those actions: by config words first, then by the AI model,
// which is told which page is open and what is on it. Every answer is checked (allowed action, a number that
// was said, a position that exists). "none" means the sentence does not ask for anything on this page.
const llm = require('./llm');
const { tokens, has } = require('./places');

const PAGES = {
  home: {
    about: 'the home page of a civic complaint app',
    actions: {
      record: 'start a new complaint (record a complaint)',
      track: 'see my complaints and their status',
      agent: 'open the Agent (staff) page',
      state: 'change the state',
      voice_on: 'turn on the voice listener',
      help: 'hear what can be said',
    },
  },
  track: {
    about: 'the "Track your complaints" page: a list of filed complaints and unsent drafts, with tabs All, Drafts, Open, Closed',
    actions: {
      show_tab: 'show one tab; needs "tab": all | draft (started or saved but not submitted) | open (filed, not finished yet) | closed (finished)',
      open: 'open one filed complaint; needs "ref" (its number, which the person said)',
      open_draft: 'open one draft to continue it; needs "position" (1 = first draft in the list)',
      delete_drafts: 'delete ALL drafts (complaints started but not submitted)',
      delete_draft: 'delete ONE draft; needs "position"',
      record: 'start a new complaint',
      home: 'go to the home page',
      help: 'hear what can be said',
    },
  },
  status: {
    about: 'the status page of one complaint (its number, status and history)',
    actions: {
      read_status: 'say the current status',
      fixed: 'the person says the problem is fixed (only when the status is Done)',
      not_fixed: 'the person says it is NOT fixed and wants to reopen it (only when the status is Done)',
      track: 'go to the list of my complaints',
      record: 'start a new complaint',
      home: 'go to the home page',
      help: 'hear what can be said',
    },
  },
};

const inList = (text, list) => { const t = tokens(text); return (list || []).some((w) => has(t, w, 1)); };
function position(text, cfg) {
  for (const [k, list] of Object.entries(cfg.ordinal_words || {})) if (k !== 'last' && inList(text, list)) return Number(k);
  return inList(text, (cfg.ordinal_words || {}).last) ? 'last' : null;
}

// Fast, keyless rules for page actions the page's own rules do not cover.
function rules(text, cfg, screen) {
  if (screen === 'track') {
    // A complaint number ("CV 4", "சிவி 4", "4 விவரம்") opens that complaint.
    const refWords = (cfg.ref_words || []).map((w) => w.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
    const m = String(text).toLowerCase().match(new RegExp('(?:^|\\s)(?:' + refWords + ')?\\s*-?\\s*0*(\\d{1,4})(?!\\d)', 'u'));
    if (m && tokens(text).length <= 8) return { action: 'open', ref: 'CV-' + m[1].padStart(4, '0') };
    const del = inList(text, cfg.delete_words) || inList(text, cfg.clear_words) || inList(text, cfg.clear_soft_words);
    if (del && inList(text, cfg.draft_words)) {
      const pos = position(text, cfg);
      return pos ? { action: 'delete_draft', position: pos } : { action: 'delete_drafts' };
    }
    // "First ticket open பண்ணு" / "open the second complaint": the Nth card in the list on screen.
    const pos = position(text, cfg);
    if (pos && !del && (inList(text, cfg.open_words) || inList(text, cfg.item_words)) && tokens(text).length <= 12) return { action: 'open_item', position: pos };
  }
  return null;
}

// Example sentences from the config (voice_examples.<page>) show the model what people on this page mean.
function examples(cfg, key) {
  const list = ((cfg.voice_examples || {})[key] || []).filter((x) => Array.isArray(x) && x.length === 2).slice(0, 20);
  return list.length ? 'Examples of what people say here and the right action: ' + list.map(([s, a]) => JSON.stringify(s) + ' -> ' + a).join('; ') + '. ' : '';
}

async function decide(text, cfg, screen, info = {}, fetchImpl) {
  const page = PAGES[screen];
  if (!page) return { action: 'none' };
  const r = rules(text, cfg, screen);
  if (r) return { ...r, engine: 'rules' };
  if (!llm.enabled()) return { action: 'none' };
  const system =
    'You understand what a citizen says by voice (Tamil, Tanglish or English) on ' + page.about + '. ' +
    'What is on screen now: ' + JSON.stringify(info).slice(0, 800) + '. ' +
    'Possible actions: ' + JSON.stringify(page.actions) + '. ' +
    examples(cfg, screen) +
    'Reply with JSON only: {"action": one of ' + JSON.stringify([...Object.keys(page.actions), 'none']) + ', "tab": string|null, "ref": digits|null, "position": number|"last"|null}. ' +
    'Use "none" if the words do not ask for any of these actions on this page, or you are not sure.';
  const raw = await llm.chat(system, String(text).slice(0, 800), 7000, fetchImpl, 120);
  const m = typeof raw === 'string' && raw.match(/\{[\s\S]*\}/);
  let j = null;
  try { j = m ? JSON.parse(m[0]) : null; } catch { j = null; }
  if (!j || !Object.prototype.hasOwnProperty.call(page.actions, j.action)) return { action: 'none' };
  const out = { action: j.action, engine: 'ai' };
  if (j.action === 'show_tab') {
    if (!['all', 'draft', 'open', 'closed'].includes(j.tab)) return { action: 'none' };
    out.tab = j.tab;
  }
  if (j.action === 'open') {
    const d = String(j.ref || '').replace(/\D/g, '');
    if (!d || !String(text).replace(/\D/g, ' ').split(' ').includes(String(Number(d)))) return { action: 'none' }; // the number must have been said
    out.ref = 'CV-' + d.padStart(4, '0');
  }
  if (j.action === 'open_draft' || j.action === 'delete_draft') {
    const n = info.drafts || 0;
    const p = j.position === 'last' ? n : Number(j.position);
    if (!(p >= 1 && p <= n)) return { action: 'none' };
    out.position = p;
  }
  return out;
}

module.exports = { decide, rules, examples, PAGES };
