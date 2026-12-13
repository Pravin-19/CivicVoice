'use strict';
// The spoken conversation around a complaint, in the person's language (Tamil, Tanglish or English):
//  - read back the complaint in one line and ask "is this what you said?"
//  - find the district; after two failed asks, suggest one from the LGD list (the person must confirm it)
//  - on the review page, understand "yes / submit", "no", and changes ("make it highly urgent", "district is Madurai")
// Rules first (config word lists); the AI model only when the rules cannot place it, and its answer is checked.
const { normalize, detectIssue } = require('./extract');
const { findPlace, tokens, has } = require('./places');
const llm = require('./llm');
const { contactIn } = require('./command');

// Short answer words count too ("சரி", "no"); place names need at least 4 letters, answer words do not.
const anyIn = (text, list) => { const t = tokens(text); return (list || []).some((w) => has(t, w, 1)); };
const langName = (lang) => (String(lang).startsWith('en') ? 'English' : 'Tamil');

// yes / no / more for a confirmation question. A "no" word wins over a "yes" word ("சரியில்ல" = not right).
function answerKind(text, cfg) {
  const t = String(text || '').trim();
  if (!t) return 'none';
  if (wantsClear(t, cfg)) return 'clear';
  const no = anyIn(t, cfg.change_words) || anyIn(t, cfg.no_words);
  const yes = anyIn(t, cfg.confirm_words) || anyIn(t, cfg.yes_words);
  if (no) return 'no';
  if (yes) return 'yes';
  return 'more';
}

// "Erase / அழிச்சிரு / start again" anywhere in what was said, or "clear" together with "everything / what I said".
function wantsClear(text, cfg) {
  if (anyIn(text, cfg.clear_words)) return true;
  return anyIn(text, cfg.clear_soft_words) && anyIn(text, cfg.clear_scope_words);
}

// The answer to "is this what you said?" when the rules alone cannot tell (a long reply): the AI model decides
// whether it is a yes, a correction, more detail, a request to start again, or not understandable.
async function answerAI(text, summary, cfg, fetchImpl) {
  if (!llm.enabled()) return null;
  const system =
    'A citizen is filing a civic complaint by voice in Tamil, Tanglish or English. The app read back: "' + String(summary || '').slice(0, 300) + '" and asked if that is right. ' +
    'Classify their reply. Reply with JSON only: {"kind": "yes" | "correct" | "more" | "clear" | "unclear"}. ' +
    '"yes" = they agree; "correct" = it is wrong and they give the right details; "more" = they add details to the same problem; ' +
    '"clear" = they want everything erased or to start again; "unclear" = not about the complaint or cannot be understood.';
  const raw = await llm.chat(system, String(text).slice(0, 800), 6000, fetchImpl, 60);
  const m = typeof raw === 'string' && raw.match(/\{[\s\S]*\}/);
  try { const j = m ? JSON.parse(m[0]) : null; return j && ['yes', 'correct', 'more', 'clear', 'unclear'].includes(j.kind) ? j.kind : null; } catch { return null; }
}
async function answer(text, cfg, ctx = {}, fetchImpl) {
  const kind = answerKind(text, cfg);
  const n = String(text).trim().split(/\s+/).length;
  if (kind === 'clear' || ctx.mode !== 'summary' || n <= 6) return { kind, engine: 'rules' };
  const ai = await answerAI(text, ctx.summary, cfg, fetchImpl);
  return ai ? { kind: ai === 'correct' ? 'more' : ai, correction: ai === 'correct', engine: 'ai' } : { kind, engine: 'rules' };
}

// One-line restatement in the person's language. Only facts they said; numbers must be ones they said.
async function summarize(text, fields, cfg, lang, fetchImpl) {
  const label = (o) => (o ? (String(lang).startsWith('en') ? o.en : o.ta || o.en) : '');
  const def = (cfg.issue_types || {})[fields.issue_type];
  const fallback = [def && fields.issue_type !== 'other' ? label(def.label) : '', fields.landmark || '', fields.district ? fields.district : ''].filter(Boolean).join(', ');
  const system =
    'You restate a citizen\'s civic complaint back to them in ONE short sentence (at most 30 words) in ' + langName(lang) + '. ' +
    (langName(lang) === 'Tamil'
      ? 'Write simple spoken Tamil as people in Tamil Nadu talk. Any English words must be ones the person used, kept in English letters as they said them. '
      : 'Write simple Indian English. ') +
    'Include the problem and the place they named. Use ONLY facts in their words. If they corrected themselves, use the corrected version and drop the wrong one. ' +
    'Do not add advice, dates, numbers or places they did not say. Reply with the sentence only.';
  const raw = await llm.chat(system, String(text).slice(0, 1500), 7000, fetchImpl, 200);
  const s = typeof raw === 'string' ? raw.replace(/^["'\s]+|["'\s]+$/g, '').split('\n')[0].trim() : '';
  const keep = await relevantPart(text, fetchImpl);
  const digitsOk = (s.match(/\d+/g) || []).every((d) => String(text).includes(d));
  // In a Tamil read-back every English word must be one the person said (in testing the model once added "water supply").
  const said = new Set(tokens(text));
  const latinOk = langName(lang) !== 'Tamil' || (s.toLowerCase().match(/[a-z]{3,}/g) || []).every((w) => said.has(w) || [...said].some((x) => x.startsWith(w) || w.startsWith(x)));
  if (s && s.length <= 260 && digitsOk && latinOk) return { summary: s, engine: 'ai', ...keep };
  return { summary: fallback, engine: 'rules', ...keep };
}

// Background talk (TV, people nearby) can end up in the recording. The AI model lists the sentences that are about
// the complaint, copied exactly; only sentences found word for word in what was heard are kept.
async function relevantPart(text, fetchImpl) {
  const sentences = String(text).split(/(?<=[.!?।])\s+/).map((x) => x.trim()).filter(Boolean);
  if (!llm.enabled() || sentences.length < 2) return {};
  const system =
    'This text was heard by a voice complaint app. Some sentences may be background talk (TV, other people) not about the complaint. ' +
    'Reply with JSON only: {"keep": [the numbers of the sentences that describe the civic problem, its place, or a correction of them], "complaint": true if any sentence is a civic complaint}.';
  const numbered = sentences.map((x, i) => (i + 1) + '. ' + x).join('\n');
  const raw = await llm.chat(system, numbered.slice(0, 2000), 7000, fetchImpl, 120);
  const m = typeof raw === 'string' && raw.match(/\{[\s\S]*\}/);
  let j = null;
  try { j = m ? JSON.parse(m[0]) : null; } catch { j = null; }
  if (!j || !Array.isArray(j.keep)) return {};
  const idx = [...new Set(j.keep.map(Number).filter((k) => k >= 1 && k <= sentences.length))].sort((a, b) => a - b);
  if (!idx.length) return j.complaint === false ? { complaint: false } : {};
  if (idx.length === sentences.length) return { complaint: true };
  return { complaint: true, clean: idx.map((k) => sentences[k - 1]).join(' '), dropped: sentences.length - idx.length };
}

// District from what was said: LGD district or taluk names first. With infer=true (after two failed asks),
// the AI model may suggest ONE district from the LGD list for the places named; the person is asked to confirm it.
async function district(text, cfg, infer, fetchImpl) {
  const hit = findPlace(text, cfg);
  if (hit) return { ...hit, guessed: false };
  if (!infer || !llm.enabled()) return { district: null };
  const names = (cfg.districts || []).map((d) => d.en);
  const system =
    'The words below are from a person in ' + (cfg.state_name || 'India') + ' describing where a problem is. ' +
    'Which ONE district from this list is that place in? ' + JSON.stringify(names) + '. ' +
    'Reply with JSON only: {"district": a name from the list or null, "place": the place words you used, copied exactly from the text}. ' +
    'If no place is named or you are not sure, use null.';
  const raw = await llm.chat(system, String(text).slice(0, 1000), 7000, fetchImpl, 120);
  const m = typeof raw === 'string' && raw.match(/\{[\s\S]*\}/);
  let j = null;
  try { j = m ? JSON.parse(m[0]) : null; } catch { j = null; }
  if (!j || !names.includes(j.district) || typeof j.place !== 'string' || !j.place.trim()) return { district: null };
  if (!llm.grounded(j.place, text)) return { district: null }; // the place must be words they said
  return { district: j.district, place: normalize(j.place), via: 'ai', guessed: true };
}

// Review page: what did the person ask for?
async function review(text, fields, cfg, fetchImpl) {
  const t = String(text || '');
  const norm = normalize(t);
  const changes = {};
  // "not urgent" is checked before "urgent".
  let urg = null;
  if (anyIn(t, cfg.urgency_down_words)) urg = 'low';
  else if (anyIn(t, cfg.urgency_up_words) || (cfg.urgency_high_words || []).some((w) => norm.includes(normalize(w)))) urg = 'high';
  else if (anyIn(t, cfg.urgency_medium_words)) urg = 'medium';
  if (urg) changes.urgency = urg; // said on purpose: confirmed back even if it was already that
  const issue = detectIssue(norm, cfg);
  if (issue !== 'other' && issue !== fields.issue_type) changes.issue_type = issue;
  const place = findPlace(t, cfg);
  if (place && place.district !== fields.district) changes.district = place.district;
  const contact = contactIn(t, cfg);
  if (contact.name) changes.name = contact.name;
  if (contact.phone) changes.phone = contact.phone;
  const submit = anyIn(t, (cfg.nav_words || {}).submit);
  const kind = answerKind(t, cfg);
  if (Object.keys(changes).length) return { action: 'change', changes, submit, engine: 'rules' };
  if (submit || kind === 'yes') return { action: 'submit', engine: 'rules' };
  // Not clear from the rules: ask the AI model for changes, checked against the words and the config.
  const ai = await reviewAI(t, fields, cfg, fetchImpl);
  // A change from the model never submits by itself (describing the problem is not "submit").
  if (ai && Object.keys(ai.changes).length) return { action: 'change', changes: ai.changes, submit: false, engine: 'ai' };
  if (ai && ai.submit && kind !== 'no') return { action: 'submit', engine: 'ai' };
  if (kind === 'no') return { action: 'no', engine: 'rules' };
  return { action: 'none' };
}

async function reviewAI(text, fields, cfg, fetchImpl) {
  if (!llm.enabled()) return null;
  const types = Object.keys(cfg.issue_types || {}).filter((k) => k !== 'other');
  const system =
    'A citizen is checking a complaint form by voice (Tamil, Tanglish or English). Current form (empty = not filled yet): ' +
    JSON.stringify({ issue_type: fields.issue_type, urgency: fields.urgency, landmark: fields.landmark, district: fields.district, name: fields.name || '', phone: fields.phone || '' }) + '. ' +
    'From their words, reply with JSON only: {"submit": true if they say it is fine or ask to submit, "issue_type": one of ' + JSON.stringify(types) + ' or null, ' +
    '"urgency": "high"|"medium"|"low"|null, "landmark": the right place words copied exactly from their words (leave out places they say are wrong) or null, ' +
    '"name": their own name copied exactly from their words or null, "phone": a mobile number they said (digits) or null}. Only fields they give or ask to change; otherwise null. ' +
    'If they only say a field is already filled, that is not a change. ' +
    '"submit" is true only if they clearly say the form is fine or ask to submit.';
  const raw = await llm.chat(system, String(text).slice(0, 600), 7000, fetchImpl, 160);
  const m = typeof raw === 'string' && raw.match(/\{[\s\S]*\}/);
  let j = null;
  try { j = m ? JSON.parse(m[0]) : null; } catch { j = null; }
  if (!j) return null;
  const changes = {};
  if (types.includes(j.issue_type) && j.issue_type !== fields.issue_type) changes.issue_type = j.issue_type;
  if (['high', 'medium', 'low'].includes(j.urgency) && j.urgency !== fields.urgency) changes.urgency = j.urgency;
  if (typeof j.landmark === 'string' && j.landmark.trim() && llm.grounded(j.landmark, text)) changes.landmark = normalize(j.landmark);
  // A name must be words they said; a phone must be 10 digits they said.
  if (typeof j.name === 'string' && j.name.trim() && j.name !== fields.name && llm.grounded(j.name, text)) changes.name = j.name.trim();
  const ph = String(j.phone || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
  if (/^[6-9]\d{9}$/.test(ph) && String(text).replace(/\D/g, '').includes(ph) && ph !== fields.phone) changes.phone = ph;
  return { submit: j.submit === true, changes };
}

// Record page: the person spoke again. Is it a different problem (or "no, it's this") -> replace what was heard,
// or more about the same problem -> add to it? The AI only picks one of the two; the words kept are always theirs.
async function merge(before, now, cfg, fetchImpl) {
  const ex = require('./extract');
  const ia = ex.extract(before, cfg).fields.issue_type, ib = ex.extract(now, cfg).fields.issue_type;
  const rule = ia && ib && ia !== 'other' && ib !== 'other' && ia !== ib ? 'replace' : 'add';
  const system = 'A citizen is describing ONE civic complaint by voice, in Tamil, English or a mix. FIRST is what they said before; ' +
    'SECOND is what they just said. Reply "replace" if SECOND describes a different problem than FIRST, or says FIRST was wrong ' +
    '(then SECOND is what they mean now). Reply "add" if SECOND gives more details about the same problem (place, time, how bad, how they feel) or repeats it. ' +
    'Reply with JSON only: {"action":"replace"} or {"action":"add"}.';
  const raw = await llm.chat(system, 'FIRST: ' + String(before).slice(0, 700) + '\nSECOND: ' + String(now).slice(0, 700), 7000, fetchImpl, 200);
  const all = typeof raw === 'string' ? [...raw.matchAll(/"action"\s*:\s*"(replace|add)"/g)] : [];
  const m = all[all.length - 1]; // the final answer, if the model thought aloud first
  return m ? { action: m[1], engine: 'ai', rule } : { action: rule, engine: 'rules' };
}

module.exports = { answerKind, answer, wantsClear, summarize, district, review, merge };
