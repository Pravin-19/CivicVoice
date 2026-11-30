'use strict';
// Optional Wispr Flow speech-to-text. Off unless WISPR_API_KEY is set.
// The key stays on this server; the browser never sees it.
// API reference: https://api-docs.wisprflow.ai/ (REST, POST /api/v1/dash/api, base64 16 kHz PCM16 WAV).
// Access to the Wispr API needs approval from Wispr (see README).

const DEFAULT_URL = 'https://platform-api.wisprflow.ai/api/v1/dash/api';
const enabled = () => Boolean(process.env.WISPR_API_KEY);
const MAX_BASE64 = 6 * 1024 * 1024; // about 3 minutes of 16 kHz audio; far above a spoken complaint

// "ta-IN" -> "ta"
const shortLang = (code) => String(code || '').split('-')[0].toLowerCase();

// Uncommon names (places, local words) that help the recogniser spell them correctly.
function dictionary(cfg) {
  const words = new Set();
  for (const w of cfg.dictionary_hints || []) words.add(w);
  for (const w of cfg.place_words || []) words.add(w);
  for (const def of Object.values(cfg.issue_types || {})) {
    for (const s of def.synonyms || []) if (/^[\x00-\x7F]+$/.test(s)) words.add(s);
  }
  return [...words].slice(0, 60);
}

async function transcribe({ audio, lang, cfg }, fetchImpl = fetch) {
  if (!enabled()) return { error: 'Wispr key not set', code: 503 };
  if (typeof audio !== 'string' || !audio) return { error: 'no audio', code: 400 };
  if (audio.length > MAX_BASE64) return { error: 'audio too long', code: 413 };
  const languages = [...new Set([shortLang(lang), ...(cfg.languages || []).map((l) => shortLang(l.code))].filter(Boolean))];
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 15000);
    const res = await fetchImpl(process.env.WISPR_API_URL || DEFAULT_URL, {
      method: 'POST',
      signal: ctl.signal,
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + process.env.WISPR_API_KEY },
      body: JSON.stringify({
        audio,
        language: languages,
        context: { app: { type: 'other' }, dictionary_context: dictionary(cfg) },
      }),
    });
    clearTimeout(timer);
    if (!res.ok) return { error: 'Wispr request failed (' + res.status + ')', code: 502 };
    const data = await res.json();
    if (!data || typeof data.text !== 'string') return { error: 'Wispr returned no text', code: 502 };
    return { text: data.text.trim(), detected_language: data.detected_language || null };
  } catch {
    return { error: 'Wispr could not be reached', code: 502 };
  }
}

module.exports = { enabled, transcribe, dictionary, shortLang };
