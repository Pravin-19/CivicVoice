'use strict';
// Optional Sarvam AI speech: speech-to-text (Saaras) and text-to-speech (Bulbul). Off unless SARVAM_API_KEY is set.
// The key stays on this server; the browser never sees it. Plain REST with fetch (no SDK).
// API reference: https://docs.sarvam.ai (POST /speech-to-text multipart, POST /text-to-speech JSON,
// header "api-subscription-key"). Checked against Sarvam's docs and live calls on 2026-12-12.

const base = () => (process.env.SARVAM_BASE_URL || 'https://api.sarvam.ai').replace(/\/$/, '');
const key = () => process.env.SARVAM_API_KEY || '';
const enabled = () => Boolean(key());
const sttModel = () => process.env.SARVAM_STT_MODEL || 'saaras:v4';
// codemix keeps English words (street light, main road) in Latin script inside Tamil sentences.
const sttMode = () => process.env.SARVAM_STT_MODE || 'codemix';
const ttsModel = () => process.env.SARVAM_TTS_MODEL || 'bulbul:v4-flash';
const MAX_AUDIO_BYTES = 3 * 1024 * 1024; // REST takes up to 30 s of audio; a spoken complaint is far shorter
const MAX_TTS_CHARS = 1500;

// Terms the recogniser should spell right (saaras:v4 only): just the wake word, plus any config stt_keyterms.
// Place names are NOT sent: in testing, district names pulled "Guindy" to "Dindigul", and the config's
// dictionary hints made a person's correction come out as "Siruseri". Places are matched after transcription instead.
// Not even the wake word: in testing it turned "CV 6", "சிவி ஒன்னு" and "engineer page" into "CivicVoice".
// (The wake word is caught by the browser's listener, not here.)
function keyterms(cfg) {
  const out = new Set();
  for (const w of cfg.stt_keyterms || []) out.add(w);
  return [...out].filter((t) => t.length <= 64).slice(0, 50);
}

async function call(path, init, ms, fetchImpl) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetchImpl(base() + path, { ...init, signal: ctl.signal, headers: { ...(init.headers || {}), 'api-subscription-key': key() } });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}

const failMsg = (r, what) => {
  if (r.status === 401 || r.status === 403) return 'Sarvam key was refused';
  if (r.status === 402) return 'Sarvam credits used up';
  if (r.status === 429) return 'Sarvam is busy (rate limit); try again';
  return what + ' failed (' + r.status + ')';
};

// audio: base64 string; mime: e.g. "audio/webm" or "audio/wav". Language is detected per turn, so people can switch.
async function transcribe({ audio, mime, lang, cfg }, fetchImpl = fetch) {
  if (!enabled()) return { error: 'Sarvam key not set', code: 503 };
  if (typeof audio !== 'string' || !audio) return { error: 'no audio', code: 400 };
  const bytes = Buffer.from(audio, 'base64');
  if (!bytes.length) return { error: 'no audio', code: 400 };
  if (bytes.length > MAX_AUDIO_BYTES) return { error: 'audio too long', code: 413 };
  const type = /^audio\/(webm|wav|ogg|mpeg|mp4)/.test(String(mime)) ? String(mime).split(';')[0] : 'audio/wav';
  const form = (language) => {
    const fd = new FormData();
    fd.append('file', new Blob([bytes], { type }), 'speech.' + type.split('/')[1]);
    fd.append('model', sttModel());
    fd.append('mode', sttMode());
    fd.append('language_code', language);
    const terms = keyterms(cfg);
    if (sttModel() === 'saaras:v4' && terms.length) fd.append('keyterms', JSON.stringify(terms));
    return fd;
  };
  const stateLangs = (cfg.languages || []).map((l) => l.code);
  try {
    const t0 = Date.now();
    let r = await call('/speech-to-text', { method: 'POST', body: form(process.env.SARVAM_STT_LANGUAGE || 'unknown') }, 15000, fetchImpl);
    if (!r.ok) return { error: failMsg(r, 'Sarvam speech-to-text'), code: 502 };
    // Auto-detect lets people switch language each turn, but a single short word can be taken for a neighbour
    // language ("அடுத்து" came back as Malayalam in testing). If the language is not one of this state's, ask again
    // in the state's own language.
    let retried = false;
    if (!process.env.SARVAM_STT_LANGUAGE && stateLangs.length && r.data.language_code && !stateLangs.includes(r.data.language_code)) {
      const again = await call('/speech-to-text', { method: 'POST', body: form(cfg.default_language || stateLangs[0]) }, 15000, fetchImpl);
      if (again.ok && typeof again.data.transcript === 'string') { r = again; r.data.language_code = r.data.language_code || cfg.default_language; retried = true; }
    }
    if (typeof r.data.transcript !== 'string') return { error: 'Sarvam returned no text', code: 502 };
    return { text: r.data.transcript.trim(), detected_language: r.data.language_code || null, ms: Date.now() - t0, engine: 'sarvam', retried };
  } catch {
    return { error: 'Sarvam could not be reached', code: 502 };
  }
}

// Short replies repeat a lot (welcome, questions): keep the last 100 in memory to save time and credits.
const cache = new Map();
function speakerFor(lang, cfg) {
  const voices = cfg.tts_speakers || {};
  const short = String(lang).split('-')[0];
  return process.env.SARVAM_TTS_SPEAKER || voices[lang] || voices[short] || undefined;
}

async function speak({ text, lang, cfg }, fetchImpl = fetch) {
  if (!enabled()) return { error: 'Sarvam key not set', code: 503 };
  text = String(text || '').trim().slice(0, MAX_TTS_CHARS);
  if (!text) return { error: 'no text', code: 400 };
  const language_code = /^[a-z]{2}-IN$/.test(String(lang)) ? lang : 'en-IN';
  const speaker = ttsModel() === 'bulbul:v4-flash' ? speakerFor(language_code, cfg) : process.env.SARVAM_TTS_SPEAKER || undefined;
  const id = [ttsModel(), speaker, language_code, text].join('|');
  if (cache.has(id)) return { ...cache.get(id), cached: true };
  try {
    const t0 = Date.now();
    // enable_preprocessing: English words and numbers ("CV-0006", "2nd street") read naturally inside Tamil.
    const body = { text, language_code, model: ttsModel(), output_audio_codec: 'mp3', speech_sample_rate: 22050, enable_preprocessing: true };
    if (speaker) body.speaker = speaker;
    const r = await call('/text-to-speech', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }, 15000, fetchImpl);
    if (!r.ok || !Array.isArray(r.data.audios) || !r.data.audios[0]) return { error: r.ok ? 'Sarvam returned no audio' : failMsg(r, 'Sarvam text-to-speech'), code: 502 };
    const out = { audio: r.data.audios[0], mime: 'audio/mpeg', ms: Date.now() - t0, engine: 'sarvam' };
    cache.set(id, out);
    if (cache.size > 100) cache.delete(cache.keys().next().value);
    return out;
  } catch {
    return { error: 'Sarvam could not be reached', code: 502 };
  }
}

// English-letter names (ticket places like "Perungudi signal") in Tamil letters, so a Tamil speaker's "பெருங்குடி"
// can be matched. Cached; a failure just means no extra spelling.
const translit = new Map();
async function toTamil(text, fetchImpl = fetch) {
  text = String(text || '').trim().slice(0, 120);
  if (!enabled() || !text || /[^\x00-\x7F]/.test(text)) return null;
  if (translit.has(text)) return translit.get(text);
  try {
    const r = await call('/transliterate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ input: text, source_language_code: 'en-IN', target_language_code: 'ta-IN' }) }, 5000, fetchImpl);
    const out = r.ok && typeof r.data.transliterated_text === 'string' ? r.data.transliterated_text.trim() : null;
    if (out) { translit.set(text, out); if (translit.size > 500) translit.delete(translit.keys().next().value); }
    return out;
  } catch {
    return null;
  }
}

module.exports = { enabled, transcribe, speak, keyterms, toTamil, sttModel, sttMode, ttsModel };
