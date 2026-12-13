'use strict';
// Find a district from what the person said, using the LGD lists in the state config:
// the state's districts, and (if the config names a places file) its sub-districts (taluks) with their district.
// Only names actually present in the words count; nothing is guessed.

const PULLI = /்$/; // Tamil vowel-less mark: "அம்பத்தூர்" becomes "அம்பத்தூரில்" ("in Ambattur")
const INDIC = /[^\x00-\x7F]/;

// Spellings differ: vowel length and sound-alike letters in Tamil ("தம்பரம்" / "தாம்பரம்"), and English
// spellings of Tamil names ("Thambaram" / "Tambaram", "Velacheri" / "Velachery"). A loose form is compared,
// but only for long names: short ones would catch everyday words ("நாத்தம்" = bad smell, not the taluk Natham).
const LOOSE_TA = [[/ா/g, ''], [/ீ/g, 'ி'], [/ூ/g, 'ு'], [/ே/g, 'ெ'], [/ோ/g, 'ொ'],
  [/ஆ/g, 'அ'], [/ஈ/g, 'இ'], [/ஊ/g, 'உ'], [/ஏ/g, 'எ'], [/ஓ/g, 'ஒ'],
  [/[ணந]/g, 'ன'], [/[ளழ]/g, 'ல'], [/ற/g, 'ர']];
const LOOSE_EN = [[/th/g, 't'], [/dh/g, 'd'], [/zh/g, 'l'], [/([kgpbcs])h/g, '$1'], [/aa/g, 'a'], [/ee/g, 'i'], [/oo/g, 'u'], [/y$/, 'i'], [/w/g, 'v']];
const MIN_LOOSE = 7;
const loose = (w) => (INDIC.test(w) ? LOOSE_TA : LOOSE_EN).reduce((s, [re, to]) => s.replace(re, to), w);

function tokens(text) {
  return String(text || '').toLowerCase().normalize('NFC').split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
}

function same(tok, w, last) {
  if (tok === w) return true;
  const indic = INDIC.test(w);
  // In Indian scripts a suffix may follow the last word ("வேளச்சேரியில்" = "in Velachery").
  const prefix = (a, b) => last && indic && a.startsWith(b.replace(PULLI, '')) && a.length - b.length <= 8; // Tamil suffixes can be long (ஆரம்பி → ஆரம்பிக்கலாம்)
  if (prefix(tok, w)) return true;
  if (w.length < MIN_LOOSE) return false;
  const lt = loose(tok), lw = loose(w);
  return lt === lw || prefix(lt, lw);
}

// A name matches when its words appear in order (Latin words whole; see same()).
function has(toks, name, minLen = 4) {
  const want = tokens(name);
  if (!want.length || want.join('').length < minLen) return false;
  for (let i = 0; i + want.length <= toks.length; i++) {
    let ok = true;
    for (let j = 0; j < want.length && ok; j++) ok = same(toks[i + j], want[j], j === want.length - 1);
    if (ok) return true;
  }
  return false;
}

function findPlace(text, cfg) {
  // Everyday names ("Ooty", "Kovai", "Trichy") are added as their official LGD names before matching (config place_aliases).
  const al = cfg.place_aliases || {};
  const said = tokens(text);
  const extraNames = Object.keys(al).filter((k) => has(said, k, 4)).map((k) => al[k]);
  const toks = extraNames.length ? tokens([text, ...extraNames].join(' ')) : said;
  if (!toks.length) return null;
  const extra = (cfg._places && cfg._places.districts_ta_auto) || {};
  for (const d of cfg.districts || []) {
    if ([d.en, d.ta, extra[d.en]].some((n) => n && has(toks, n))) return { district: d.en, district_lgd: d.lgd || null, place: null, via: 'district' };
  }
  const places = (cfg._places && cfg._places.places) || [];
  let best = null;
  for (const p of places) {
    const hit = [p.name, p.ta, p.ta_auto].filter(Boolean).find((n) => has(toks, n));
    if (hit && (!best || hit.length > best.len)) best = { p, len: hit.length };
  }
  if (!best) return null;
  const d = (cfg.districts || []).find((x) => x.lgd === best.p.district_lgd || x.en.toLowerCase() === best.p.district.toLowerCase());
  return { district: d ? d.en : best.p.district, district_lgd: best.p.district_lgd, place: best.p.name, place_lgd: best.p.lgd, via: 'taluk' };
}

module.exports = { findPlace, tokens, has };
