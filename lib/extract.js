'use strict';
// Keyless, rule-based extraction. It only reports what the user actually said:
// anything it cannot find stays null/"other" and is asked about, never guessed.

function normalize(t) {
  return String(t || '')
    .toLowerCase()
    .replace(/[‌‍]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isLatin = (s) => /^[\x00-\x7F]+$/.test(s);

// prefix match at a word start (allows suffixes such as "drainage-la")
function hasWord(norm, w) {
  const x = normalize(w);
  if (!x) return false;
  if (!isLatin(x)) return norm.includes(x);
  return new RegExp('(^| )' + esc(x)).test(norm);
}

// whole-word match (used for short intent words like "no", "ok")
function hasExact(norm, w) {
  const x = normalize(w);
  if (!x) return false;
  if (!isLatin(x)) return norm.includes(x);
  return new RegExp('(^| )' + esc(x) + '( |$)').test(norm);
}

function detectIssue(norm, cfg) {
  let best = null;
  let len = 0;
  for (const [key, def] of Object.entries(cfg.issue_types || {})) {
    if (key === 'other') continue;
    for (const s of def.synonyms || []) {
      const n = normalize(s);
      if (n.length > len && hasWord(norm, s)) {
        best = key;
        len = n.length;
      }
    }
  }
  return best || 'other';
}

function sets(cfg) {
  const stops = new Set((cfg.stop_words || []).map(normalize));
  const before = new Set((cfg.landmark_markers_before || []).map(normalize));
  const after = new Set((cfg.landmark_markers_after || []).map(normalize));
  const issueTokens = new Set();
  for (const def of Object.values(cfg.issue_types || {})) {
    for (const s of def.synonyms || []) {
      for (const t of normalize(s).split(' ')) if (t.length >= 4) issueTokens.add(t);
    }
  }
  return { stops, before, after, issueTokens };
}

function findLandmark(norm, cfg) {
  const toks = norm.split(' ').filter(Boolean);
  const { stops, before, after, issueTokens } = sets(cfg);
  const junk = (t) => stops.has(t) || /^\d+$/.test(t) || issueTokens.has(t);

  // 1) "<place> pakkathula ..." : walk backwards from the marker
  for (let i = 0; i < toks.length; i++) {
    if (!before.has(toks[i])) continue;
    const out = [];
    for (let j = i - 1; j >= 0 && out.length < 3; j--) {
      if (junk(toks[j])) break;
      out.unshift(toks[j]);
    }
    if (out.length) return out.join(' ');
  }
  // 2) "near <place>" : walk forwards from the marker
  for (let i = 0; i < toks.length; i++) {
    if (!after.has(toks[i])) continue;
    const out = [];
    for (let j = i + 1; j < toks.length && out.length < 3; j++) {
      if (out.length === 0 && stops.has(toks[j])) continue;
      if (junk(toks[j])) break;
      out.push(toks[j]);
    }
    if (out.length) return out.join(' ');
  }
  // 3) a known place word (signal, school, temple...)
  for (const place of cfg.place_words || []) {
    const p = normalize(place).split(' ');
    for (let k = 0; k + p.length <= toks.length; k++) {
      if (p.every((w, n) => toks[k + n] === w)) {
        const prev = toks[k - 1];
        return (prev && !junk(prev) ? [prev, ...p] : p).join(' ');
      }
    }
  }
  return null;
}

function extract(text, cfg, ov = {}) {
  const norm = normalize(text);
  const words = norm ? norm.split(' ').length : 0;
  const detected = detectIssue(norm, cfg);
  const issue = ov.issue_type && cfg.issue_types[ov.issue_type] ? ov.issue_type : detected;
  const landmark = ov.landmark || findLandmark(norm, cfg);
  const high =
    (cfg.urgency_high_words || []).some((w) => hasWord(norm, w)) ||
    (cfg.busy_place_words || []).some((w) => hasWord(norm, w)) ||
    issue === 'open_manhole' ||
    ov.urgency === 'high';
  const urgency = high ? 'high' : ov.urgency === 'low' ? 'low' : 'medium';

  let confidence = issue === 'other' ? 0.4 : 0.6;
  if (landmark) confidence += 0.2;
  if (words >= 4) confidence += 0.2;
  confidence = Math.min(1, Math.round(confidence * 100) / 100);

  const missing = [];
  if (issue === 'other') missing.push('issue_type');
  if (!landmark) missing.push('landmark');

  return {
    fields: {
      issue_type: issue,
      urgency,
      landmark: landmark || null,
      location_text: landmark || null,
      description: String(text || '').trim().slice(0, 300),
      safety_flag: urgency === 'high',
    },
    missing,
    confidence,
    words,
    next_prompt: issue === 'other' ? 'ask_issue' : !landmark ? 'ask_landmark' : 'ready',
  };
}

// The user answered "which landmark?": keep what they said, trimmed. No inference.
function landmarkAnswer(text, cfg) {
  const { stops, before, after } = sets(cfg);
  const toks = normalize(text).split(' ').filter(Boolean);
  const edge = (t) => stops.has(t) || before.has(t) || after.has(t);
  while (toks.length && edge(toks[0])) toks.shift();
  while (toks.length && edge(toks[toks.length - 1])) toks.pop();
  return toks.length ? toks.slice(0, 6).join(' ') : null;
}

function intents(text, cfg) {
  const norm = normalize(text);
  const any = (list) => (list || []).some((w) => hasExact(norm, w));
  return {
    yes: any(cfg.yes_words),
    no: any(cfg.no_words),
    correct: any(cfg.correct_words),
    skip: any(cfg.skip_words),
    status: (cfg.status_words || []).some((w) => hasWord(norm, w)),
  };
}

module.exports = { normalize, hasWord, detectIssue, findLandmark, extract, landmarkAnswer, intents };
