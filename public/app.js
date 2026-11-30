'use strict';
// CivicVoice front end. Voice is the main input; the typed box is a fallback only.
// Everything language/state specific comes from the state config served by the API.
const $ = (id) => document.getElementById(id);
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const synth = window.speechSynthesis;

const S = {
  cfg: null, state: null, lang: null, stt: 'browser',
  mode: 'idle', fields: null, photo: null, lat: null, lng: null, alts: [],
  fails: 0, latest: null, recId: 0, rec: null, repeated: false, lastQ: null, greeted: false, micState: 'idle',
  epoch: 0, // bumped on every reset so a half-finished spoken step cannot overwrite a newer screen
  noVoiceWarned: false, stopRecording: null,
  photos: [], reopenPhotos: [], name: '', phone: '',
};

const k = () => (S.lang || 'en').split('-')[0];
const pick = (o) => (o && (o[k()] || o.en)) || '';
const phrase = (key) => pick(S.cfg.phrases[key]);
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const store = {
  get(key) { try { return localStorage.getItem(key); } catch (e) { return null; } },
  set(key, v) { try { localStorage.setItem(key, v); } catch (e) { /* storage unavailable */ } },
};

async function api(path, body) {
  const res = await fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  if (!res.ok) {
    const err = new Error('Request failed (' + res.status + ')');
    err.status = res.status;
    throw err;
  }
  return res.json();
}
// Send what was heard, plus the other guesses the recogniser offered.
const heardBody = (text, extra) => ({ text, alternatives: S.alts, state: S.state, ...extra });

/* ---------- small UI helpers ---------- */
function setMic(state) {
  S.micState = state;
  const labels = { idle: 'Tap to speak', listening: 'Listening. Tap to stop', thinking: 'Working on it', speaking: 'Speaking. Tap to skip' };
  $('mic').className = 'mic ' + state;
  $('micLabel').textContent = labels[state];
  $('mic').setAttribute('aria-label', labels[state]);
}
function showNotice(text) { const n = $('notice'); n.textContent = text; n.hidden = !text; }
// Clearing keeps the 'no voice on this device' note, because that stays true.
const clearNotice = () => showNotice(S.noVoiceWarned ? phrase('no_voice') : '');
function openTyped() { $('typed').open = true; }
function setReply(text) {
  const el = $('reply');
  el.textContent = text;
  el.lang = k();
  const rr = $('reviewReply'); if (rr) { rr.textContent = text; rr.lang = k(); }
}

/* ---------- speaking ---------- */
function voiceFor(lang) {
  if (!synth || typeof synth.getVoices !== 'function') return { known: false };
  const voices = synth.getVoices() || [];
  if (!voices.length) return { known: false }; // list not loaded yet: let the browser choose
  const want = lang.toLowerCase();
  const short = want.split('-')[0];
  const norm = (v) => String(v.lang || '').replace('_', '-').toLowerCase();
  const v = voices.find((x) => norm(x) === want) || voices.find((x) => norm(x).split('-')[0] === short);
  return { known: true, voice: v || null };
}

function speak(text) {
  setReply(text);
  return new Promise((resolve) => {
    if (!synth || !window.SpeechSynthesisUtterance) return resolve();
    const v = voiceFor(S.lang);
    if (v.known && !v.voice) {
      // No voice for this language on this device: reading Tamil with an English voice sounds wrong.
      if (!S.noVoiceWarned) { S.noVoiceWarned = true; showNotice(phrase('no_voice')); }
      return resolve();
    }
    let done = false;
    const finish = () => { if (!done) { done = true; if (S.micState === 'speaking') setMic('idle'); resolve(); } };
    try {
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = S.lang;
      if (v.voice) u.voice = v.voice;
      u.rate = 0.95;
      u.onend = finish; u.onerror = finish;
      setMic('speaking');
      synth.speak(u);
    } catch (e) {
      return finish(); // speech output unavailable: the text on screen still works
    }
    setTimeout(finish, Math.min(20000, 2500 + text.length * 110)); // never get stuck if a voice is missing
  });
}
const say = (key, extra) => { S.lastQ = key; return speak(phrase(key) + (extra ? ' ' + extra : '')); };

/* ---------- complaint slip ---------- */
const PENDING = { fIssue: 'Waiting for you to speak', fLandmark: 'Not given yet', fUrgency: 'Not known yet', fDesc: 'Nothing yet', fBody: 'Decided from the problem type', fPhoto: 'None' };
function setField(id, value) {
  const el = $(id);
  if (el.tagName === 'SELECT' || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') { if (document.activeElement !== el) el.value = value || ''; return; }
  el.textContent = value || PENDING[id];
  el.className = value ? '' : 'pending';
}
function renderCard() {
  const f = S.fields;
  const cfg = S.cfg;
  fillIssueSelect();
  if (!f) {
    Object.keys(PENDING).forEach((id) => { if ($(id)) setField(id, null); });
    renderThumbs('fPhoto', S.photos, () => renderCard());
    $('safety').hidden = true;
    updateNext();
    return;
  }
  const def = cfg.issue_types[f.issue_type];
  setField('fIssue', f.issue_type === 'other' ? null : f.issue_type);
  setField('fLandmark', f.landmark ? cap(f.landmark) : f.lat != null ? 'Your phone location' : null);
  $('errIssue').textContent = ''; $('errWhere').textContent = '';
  setField('fUrgency', f.urgency || 'medium');
  setField('fDesc', f.description);
  setField('fBody', f.issue_type === 'other' ? null : def && def.body);
  renderThumbs('fPhoto', S.photos, () => renderCard());
  $('fName').value = S.name || ''; $('fPhone').value = S.phone || '';
  renderSafety();
  updateNext();
}
function renderSafety() {
  const box = $('safety');
  const f = S.fields;
  if (!f || !f.safety_flag) { box.hidden = true; return; }
  box.innerHTML = '';
  const s = document.createElement('strong');
  s.textContent = phrase('safety_advisory');
  box.appendChild(s);
  const list = document.createElement('ul');
  for (const h of S.cfg.helplines || []) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = 'tel:' + h.number; a.textContent = h.number;
    li.append(a, document.createTextNode(h.name));
    list.appendChild(li);
  }
  if (list.children.length) box.appendChild(list);
  box.hidden = false;
}

/* ---------- tracker ---------- */
const FLOW = ['Filed', 'Assigned', 'In Progress', 'Closed'];
function renderLatest() {
  const r = S.latest;
  const adv = $('advance');
  const steps = $('steps');
  steps.innerHTML = '';
  $('history').innerHTML = '';
  $('fixedRow').hidden = true;
  if (!r || r.none) { $('latest').textContent = 'No complaint yet. Your first one will show here.'; $('latestRef').textContent = ''; adv.disabled = true; return; }
  const def = S.cfg.issue_types[r.issue_type];
  $('latestRef').textContent = r.reference;
  $('latest').innerHTML = '';
  const what = document.createElement('span');
  what.textContent = pick(def && def.label) + (r.landmark ? ', ' + cap(r.landmark) : '');
  $('latest').appendChild(what);
  // Reopened goes back to "Assigned" on the line, and is flagged.
  const at = r.status === 'Reopened' ? 1 : FLOW.indexOf(r.status);
  FLOW.forEach((st, i) => {
    const li = document.createElement('li');
    li.textContent = bi(S.cfg.status_labels && S.cfg.status_labels[st]) || st;
    if (i < at) li.className = 'done';
    if (i === at) li.className = r.status === 'Closed' ? 'done' : 'done now';
    if (i === at) li.setAttribute('aria-current', 'step');
    steps.appendChild(li);
  });
  if (r.status === 'Reopened') {
    const chip = document.createElement('span');
    chip.className = 'reopened';
    chip.textContent = pick(S.cfg.status_labels && S.cfg.status_labels.Reopened) || 'Reopened';
    $('latest').append(document.createElement('br'), chip);
  }
  for (const h of r.history) {
    const li = document.createElement('li');
    li.textContent = h.status + ', ' + new Date(h.at).toLocaleString() + (h.note ? '. ' + h.note : '');
    $('history').appendChild(li);
  }
  adv.disabled = r.status === 'Closed';
  $('fixedRow').hidden = r.status !== 'Closed';
  $('fixedYes').textContent = bi(S.cfg.phrases.btn_resolved);
  $('fixedNo').textContent = bi(S.cfg.phrases.btn_not_resolved);
  if (r.status !== 'Closed') $('fixedMsg').textContent = '';
  $('reopenForm').hidden = true;
}

/* ---------- listening: browser speech ---------- */
function stopRec() {
  S.recId++;
  S.finishRec = null;
  if (S.rec) { try { S.rec.abort(); } catch (e) { /* ignore */ } S.rec = null; }
  if (S.stopRecording) { S.stopRecording(true); S.stopRecording = null; }
}
function listen() {
  if (S.stt === 'wispr') return listenWispr();
  if (!SR) { showNotice(phrase('no_speech_support')); openTyped(); setMic('idle'); return; }
  stopRec();
  const id = S.recId;
  const r = new SR();
  S.rec = r;
  r.lang = S.auto ? S.cfg.default_language : S.lang; r.interimResults = true; r.continuous = true; r.maxAlternatives = 5;
  let heard = false, done = false, finals = '', segs = 0, lastAlts = [], quiet = null;
  const finish = () => {
    if (done || id !== S.recId) return;
    done = true; clearTimeout(quiet); S.finishRec = null;
    try { r.stop(); } catch (e) { /* ignore */ }
    const t = (finals || $('transcript').textContent).trim();
    if (!t) { setMic('idle'); return; }
    if (S.auto) autoPickLang(t);
    updateNext();
    handle(t, segs === 1 ? lastAlts : []);
  };
  S.finishRec = finish;
  const silence = setTimeout(() => { if (!heard && id === S.recId) { try { r.abort(); } catch (e) { /* ignore */ } onSilence(); } }, 6000);
  r.onstart = () => { if (id === S.recId) setMic('listening'); };
  r.onresult = (e) => {
    if (id !== S.recId) return;
    heard = true; clearTimeout(silence);
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i];
      if (res.isFinal) {
        finals += res[0].transcript.trim() + ' '; segs++;
        lastAlts = [];
        for (let j = 1; j < res.length; j++) if (res[j] && res[j].transcript) lastAlts.push(res[j].transcript.trim());
      } else interim += res[0].transcript;
    }
    $('transcript').textContent = (finals + interim).trim();
    updateNext();
    // Wait for a 2.5 s pause before treating the sentence as finished.
    clearTimeout(quiet); quiet = setTimeout(finish, 2500);
  };
  r.onerror = (e) => {
    if (id !== S.recId) return;
    clearTimeout(silence);
    done = true;
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture') { showNotice(phrase('mic_denied')); openTyped(); setMic('idle'); }
    else if (e.error === 'network') { showNotice(phrase('network_error')); openTyped(); setMic('idle'); }
    else if (e.error === 'no-speech') onSilence();
    else if (e.error !== 'aborted') failure();
  };
  r.onend = () => { clearTimeout(silence); if (id !== S.recId || done) return; if (heard) finish(); else if (S.micState === 'listening') setMic('idle'); };
  try { r.start(); } catch (e) { setMic('idle'); }
}

/* ---------- listening: Wispr Flow (records 16 kHz WAV, server forwards it) ---------- */
function encodeWav(chunks, inRate) {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const pcm = new Float32Array(total);
  let o = 0;
  for (const c of chunks) { pcm.set(c, o); o += c.length; }
  const ratio = inRate / 16000;
  const n = Math.floor(total / ratio);
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const w = (p, s) => { for (let i = 0; i < s.length; i++) v.setUint8(p + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const a = Math.floor(i * ratio), b = Math.min(total, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = a; j < b; j++) sum += pcm[j];
    const s = Math.max(-1, Math.min(1, sum / Math.max(1, b - a)));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}
const blobToBase64 = (blob) => new Promise((resolve) => {
  const fr = new FileReader();
  fr.onload = () => resolve(String(fr.result).split(',')[1] || '');
  fr.readAsDataURL(blob);
});

async function recordUtterance() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx();
  const src = ctx.createMediaStreamSource(stream);
  const proc = ctx.createScriptProcessor(4096, 1, 1);
  const chunks = [];
  let started = false, quietSince = 0;
  const t0 = performance.now();
  return new Promise((resolve) => {
    let finished = false;
    const end = (cancelled) => {
      if (finished) return;
      finished = true;
      proc.disconnect(); src.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      ctx.close();
      if (cancelled || !started) return resolve(null);
      resolve(encodeWav(chunks, ctx.sampleRate));
    };
    S.stopRecording = end;
    proc.onaudioprocess = (e) => {
      const data = e.inputBuffer.getChannelData(0);
      chunks.push(new Float32Array(data));
      let sq = 0;
      for (let i = 0; i < data.length; i++) sq += data[i] * data[i];
      const rms = Math.sqrt(sq / data.length);
      const now = performance.now();
      if (rms > 0.02) { started = true; quietSince = 0; } else if (started && !quietSince) quietSince = now;
      if (started && quietSince && now - quietSince > 1300) end(false); // finished speaking
      else if (!started && now - t0 > 6000) end(false);                // nothing said
      else if (now - t0 > 15000) end(false);                            // long enough
    };
    src.connect(proc); proc.connect(ctx.destination);
  });
}

async function listenWispr() {
  stopRec();
  const ep = S.epoch;
  let wav;
  try {
    setMic('listening');
    wav = await recordUtterance();
  } catch (e) {
    showNotice(phrase('mic_denied')); openTyped(); setMic('idle');
    return;
  }
  S.stopRecording = null;
  if (ep !== S.epoch) return;
  if (!wav) return onSilence();
  setMic('thinking');
  try {
    const out = await api('/api/transcribe', { audio: await blobToBase64(wav), lang: S.lang, state: S.state });
    $('transcript').textContent = out.text;
    handle(out.text, []);
  } catch (e) {
    // Wispr unavailable: fall back to browser speech for the rest of the session.
    S.stt = 'browser';
    $('sttBadge').textContent = 'Speech: browser (Wispr unavailable)';
    showNotice(phrase('wispr_failed'));
    setMic('idle');
  }
}

function onSilence() {
  S.repeated = false; setMic('idle');
}
async function ask(key, mode) {
  S.mode = mode; S.lastQ = key;
  setReply(phrase(key));
  setMic('idle');
}

/* ---------- conversation ---------- */
async function failure() {
  S.fails++;
  if (S.fails >= 2) { openTyped(); showNotice(phrase('retry_noise') + ' You can also type below, or switch the language button if you spoke the other language.'); }
  setReply(phrase('retry_noise'));
  if (S.mode === 'idle') S.mode = 'report';
  setMic('idle');
}

async function handle(text, alts) {
  setMic('thinking');
  clearNotice();
  S.repeated = false;
  S.alts = Array.isArray(alts) ? alts : [];
  try {
    if (!text) return failure();
    switch (S.mode) {
      case 'issue': return await onIssue(text);
      case 'landmark': return await onLandmark(text);
      case 'geo': return await onGeo(text);
      case 'photo': return await onPhotoVoice(text);
      case 'confirm': return await onConfirm(text);
      case 'correct': return await onCorrect(text);
      case 'fixed': return await onFixed(text);
      default: return await onReport(text);
    }
  } catch (e) {
    showNotice(e.message + '. Try again, or type instead.');
    openTyped(); setMic('idle');
  }
}

async function onReport(text) {
  const it = await api('/api/intent', heardBody(text));
  if (it.status) return doStatus();
  const r = await api('/api/extract', heardBody(text));
  if (r.heard && r.heard !== text) $('transcript').textContent = r.heard;
  if (r.confidence < 0.6 || r.words < 3) return failure();
  S.fails = 0;
  S.fields = r.fields; S.photo = null; S.lat = null; S.lng = null;
  S.mode = 'report';
  renderCard();
  if (document.body.dataset.screen !== 'record') go('record');
  return nextStep();
}
async function nextStep() {
  const f = S.fields;
  if (f.issue_type === 'other') return ask('ask_issue', 'issue');
  if (!f.landmark && S.lat == null) return ask('ask_landmark', 'landmark');
  return offerPhoto();
}
async function onIssue(text) {
  const r = await api('/api/extract', heardBody(text, { mode: 'issue' }));
  if (r.issue_type === 'other') { S.fails++; if (S.fails >= 2) openTyped(); return ask('ask_issue', 'issue'); }
  S.fails = 0;
  S.fields.issue_type = r.issue_type;
  if (r.issue_type === 'open_manhole') { S.fields.urgency = 'high'; S.fields.safety_flag = true; }
  renderCard();
  return nextStep();
}
async function onLandmark(text) {
  const it = await api('/api/intent', heardBody(text));
  if (it.skip || it.no) return ask('location_question', 'geo');
  const r = await api('/api/extract', heardBody(text, { mode: 'landmark', alternatives: [] }));
  if (!r.landmark) { S.fails++; if (S.fails >= 2) { openTyped(); showNotice(phrase('need_location')); } return ask('ask_landmark', 'landmark'); }
  S.fails = 0;
  S.fields.landmark = r.landmark; S.fields.location_text = r.landmark;
  renderCard();
  return offerPhoto();
}
async function onGeo(text) {
  const it = await api('/api/intent', heardBody(text));
  if (it.yes && navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      (pos) => { S.lat = pos.coords.latitude; S.lng = pos.coords.longitude; S.fields.lat = S.lat; S.fields.lng = S.lng; S.fields.location_text = 'Phone location (GPS)'; renderCard(); offerPhoto(); },
      () => noLocation()
    );
    return;
  }
  return noLocation();
}
async function noLocation() {
  S.mode = 'landmark'; openTyped();
  showNotice(phrase('need_location'));
  await say('need_location');
  setMic('idle');
}

async function offerPhoto() {
  S.mode = 'photo';
  $('photoRow').hidden = false;
  await ask('ask_photo', 'photo');
}
async function onPhotoVoice(text) {
  const it = await api('/api/intent', heardBody(text));
  if (it.skip || it.no) return skipPhoto();
  listen();
}
function skipPhoto() { stopRec(); $('photoRow').hidden = true; return readBack(); }

function downscale(file) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, 800 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', 0.7));
    };
    img.onerror = () => resolve(null);
    img.src = URL.createObjectURL(file);
  });
}

async function readBack() {
  stopRec();
  go('review');
  S.mode = 'confirm';
  renderCard();
  S.lastQ = 'confirm';
  setReply(phrase('confirm'));
  setMic('idle');
}
async function onConfirm(text) {
  const it = await api('/api/intent', heardBody(text));
  if (it.correct || it.no) return ask('ask_correction', 'correct');
  if (it.yes) { if (reviewComplete()) return fileIt(); return setMic('idle'); }
  // Anything else said on the review screen updates the form.
  return onCorrect(text);
}
async function onCorrect(text) {
  const r = await api('/api/extract', heardBody(text));
  const f = S.fields;
  if (r.fields.issue_type !== 'other') {
    f.issue_type = r.fields.issue_type;
    if (r.fields.urgency === 'high') { f.urgency = 'high'; f.safety_flag = true; }
  }
  let lm = r.fields.landmark;
  if (!lm && r.fields.issue_type === 'other' && r.words <= 5) lm = (await api('/api/extract', heardBody(text, { mode: 'landmark', alternatives: [] }))).landmark;
  if (lm) { f.landmark = lm; f.location_text = lm; }
  return readBack();
}

async function fileIt() {
  if (!reviewComplete()) return setMic('idle');
  const body = { state: S.state, fields: { ...S.fields, photo: S.photos[0] || null, photos: S.photos, name: S.name, phone: S.phone, lat: S.lat, lng: S.lng } };
  const out = await api('/api/complaints', body);
  S.latest = out.record;
  S.mode = 'idle'; S.fails = 0; S.lastQ = null;
  renderLatest();
  go('status');
  const ep = S.epoch;
  const def = S.cfg.issue_types[out.record.issue_type];
  await speak(`${phrase('filed')} ${out.reference}. ${pick(def && def.label)}: ${def ? def.body : ''}`);
  if (ep !== S.epoch) return;
  if (out.record.safety_flag) await say('safety_advisory');
  if (ep === S.epoch) setMic('idle');
}

async function doStatus() {
  const r = await api('/api/complaints/latest');
  S.latest = r.none ? null : r;
  renderLatest();
  if (!r.none) go('status');
  if (r.none) { S.mode = 'idle'; await say('no_complaint'); return setMic('idle'); }
  const label = pick(S.cfg.status_labels && S.cfg.status_labels[r.status]) || r.status;
  if (r.status === 'Closed') { S.mode = 'fixed'; await speak(`${phrase('status_prefix')} ${label}. ${phrase('ask_fixed')}`); S.lastQ = 'ask_fixed'; return listen(); }
  S.mode = 'idle';
  await speak(`${phrase('status_prefix')} ${label}.`);
  setMic('idle');
}
async function onFixed(text) {
  const it = await api('/api/intent', heardBody(text));
  if (it.no) {
    S.latest = await api(`/api/complaints/${S.latest.reference}/reopen`, {});
    renderLatest(); S.mode = 'idle';
    await say('reopened'); return setMic('idle');
  }
  if (it.yes) { S.mode = 'idle'; await say('ok_noted'); return setMic('idle'); }
  return ask('ask_fixed', 'fixed');
}

/* ---------- wiring ---------- */
function resetDraft() {
  S.epoch++;
  stopRec(); if (synth) synth.cancel();
  S.fields = null; S.photo = null; S.photos = []; S.lat = null; S.lng = null; S.fails = 0; S.mode = 'idle'; S.lastQ = null; S.alts = [];
  $('photoRow').hidden = true; $('transcript').textContent = ''; clearNotice();
  renderCard(); setMic('idle');
}

$('mic').addEventListener('click', async () => {
  if (S.micState === 'listening') {
    if (S.finishRec) { S.finishRec(); return; }
    if (S.stopRecording) { S.stopRecording(false); return; } // Wispr: stop and send what was said
    stopRec(); return setMic('idle');
  }
  if (S.micState === 'speaking') { if (synth) synth.cancel(); setMic('idle'); return; }
  if (S.micState === 'thinking') return;
  if (S.mode === 'idle') {
    if (S.latest && S.fields && S.latest.issue_type === S.fields.issue_type) resetDraft();
    S.greeted = true; S.mode = 'report';
  }
  listen();
});
$('typedForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = $('typedInput').value.trim();
  if (!v) return;
  $('typedInput').value = '';
  stopRec(); if (synth) synth.cancel();
  $('transcript').textContent = v;
  if (S.mode === 'idle') { if (S.latest && S.fields) resetDraft(); S.mode = 'report'; }
  handle(v, []);
});
$('skipPhoto').addEventListener('click', skipPhoto);
$('photo').addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  S.photo = await downscale(file);
  if (S.photos.length < 5) S.photos.push(S.photo);
  $('photoRow').hidden = true;
  readBack();
});
$('advance').addEventListener('click', async () => {
  if (!S.latest || S.latest.none) return;
  S.latest = await api(`/api/complaints/${S.latest.reference}/advance`, {});
  renderLatest();
});
$('newBtn').addEventListener('click', () => { resetDraft(); go('record'); });

function renderLangButtons() {
  // One dropdown: Auto (state language + English) first, then the state's languages in config order.
  const g = $('langGroup');
  g.innerHTML = '';
  const sel = document.createElement('select');
  sel.id = 'langSelect'; sel.setAttribute('aria-label', 'Language you will speak');
  sel.add(new Option('Auto (' + S.cfg.languages.map((l) => l.label).join(' + ') + ')', 'auto'));
  for (const l of S.cfg.languages) sel.add(new Option(l.label, l.code));
  sel.value = S.auto ? 'auto' : S.lang;
  sel.addEventListener('change', () => setLang(sel.value));
  g.appendChild(sel);
}
function setLang(code) {
  S.auto = code === 'auto';
  S.lang = S.auto ? S.cfg.default_language : code;
  store.set('cv-lang-' + S.state, code);
  S.greeted = false; S.noVoiceWarned = false;
  if (S.mode !== 'idle') resetDraft();
  renderLangButtons();
  setReply(phrase('tap_hint') || phrase('greeting'));
  renderCard(); renderLatest();
}

async function loadState(code) {
  S.state = code;
  S.cfg = await api('/api/config?state=' + encodeURIComponent(code));
  const saved = store.get('cv-lang-' + code);
  S.auto = !S.cfg.languages.some((l) => l.code === saved); // Auto unless a language was picked
  S.lang = S.auto ? S.cfg.default_language : saved;
  S.greeted = false; S.noVoiceWarned = false;
  resetDraft();
  renderLangButtons();
  setReply(phrase('greeting'));
  S.latest = await api('/api/complaints/latest');
  renderLatest();
  if (document.body.dataset.screen === 'home') startHomeLine();
}
$('state').addEventListener('change', (e) => loadState(e.target.value));

(async function init() {
  try {
    const info = await api('/api/info');
    $('engine').textContent = 'Understanding: ' + info.engine;
    S.stt = info.stt === 'wispr' && navigator.mediaDevices ? 'wispr' : 'browser';
    $('sttBadge').textContent = 'Speech: ' + info.stt_label;
    info.states.forEach((s) => $('state').add(new Option(s.name + (s.stub ? ' (demo stub)' : ''), s.code)));
    $('state').value = info.default_state;
    await loadState(info.default_state);
    if (S.stt === 'browser' && !SR) { showNotice(phrase('no_speech_support')); openTyped(); }
  } catch (e) {
    showNotice('Could not load the app data: ' + e.message);
  }
})();
if (synth && 'onvoiceschanged' in synth) synth.onvoiceschanged = () => { S.noVoiceWarned = false; };

/* ---------- screens: home, record, review, track, status ---------- */
const SCREENS = ['home', 'record', 'review', 'track', 'status'];
function go(name) {
  if (!SCREENS.includes(name)) return;
  for (const s of SCREENS) $('scr-' + s).hidden = s !== name;
  document.body.dataset.screen = name;
  if (name === 'track') loadTrackList();
  if (name === 'home') startHomeLine(); else stopHomeLine();
  window.scrollTo(0, 0);
}
document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => {
  const to = b.dataset.go;
  // Leaving the record or review screen stops listening and speaking.
  if (to === 'home') { stopRec(); if (synth) synth.cancel(); setMic('idle'); }
  // Back from review to record: the next thing said starts the description again.
  if (to === 'record' && S.mode === 'confirm') { stopRec(); S.mode = 'report'; setReply(phrase('greeting')); setMic('idle'); }
  go(to);
}));
$('toReview').addEventListener('click', () => { if (S.fields) readBack(); });
$('submitBtn').addEventListener('click', () => {
  if (!S.fields) { go('record'); return; }
  if (!reviewComplete()) return;
  stopRec(); if (synth) synth.cancel();
  fileIt();
});
$('cancelBtn').addEventListener('click', () => { resetDraft(); go('home'); });
$('reviewMic').addEventListener('click', () => $('mic').click());

// Landing line: the state's own line, cycling through its languages.
let homeTimer = null, homeIdx = 0;
function homeLineText() {
  const langs = (S.cfg && S.cfg.languages) || [];
  const o = S.cfg && S.cfg.phrases && S.cfg.phrases.landing_line;
  if (!o || !langs.length) return { text: '', lang: 'en' };
  const code = langs[homeIdx % langs.length].code.split('-')[0];
  return { text: o[code] || o.en || '', lang: code };
}
function showHomeLine() {
  const el = $('homeLine');
  el.classList.add('swap');
  setTimeout(() => { const t = homeLineText(); el.textContent = t.text; el.lang = t.lang; el.classList.remove('swap'); }, 350);
}
function startHomeLine() {
  stopHomeLine();
  const langs = (S.cfg && S.cfg.languages) || [];
  homeIdx = Math.max(0, langs.findIndex((l) => l.code === S.lang));
  showHomeLine();
  homeTimer = setInterval(() => { homeIdx++; showHomeLine(); }, 4000);
}
function stopHomeLine() { if (homeTimer) clearInterval(homeTimer); homeTimer = null; }

// Track list: every complaint in this prototype's store, newest first.
async function loadTrackList() {
  const ul = $('trackList');
  ul.innerHTML = '';
  let all = [];
  try { all = await api('/api/complaints'); } catch (e) { all = []; }
  if (!Array.isArray(all) || !all.length) {
    const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'No complaints yet. Record one and it will show here.';
    ul.appendChild(li); return;
  }
  for (const r of all.slice().reverse()) {
    const def = S.cfg.issue_types[r.issue_type];
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    const ref = document.createElement('span'); ref.className = 't-ref'; ref.textContent = r.reference;
    const what = document.createElement('span'); what.className = 't-what'; what.textContent = pick(def && def.label) + (r.landmark ? ', ' + cap(r.landmark) : '');
    const date = document.createElement('span'); date.className = 't-date'; date.textContent = new Date(r.created_at).toLocaleDateString();
    const chip = document.createElement('span'); chip.className = 'chip ' + String(r.status).toLowerCase(); chip.textContent = pick(S.cfg.status_labels && S.cfg.status_labels[r.status]) || r.status;
    b.append(ref, chip, what, date);
    b.addEventListener('click', () => openStatus(r));
    li.appendChild(b); ul.appendChild(li);
  }
}
function openStatus(r) { S.latest = r; renderLatest(); go('status'); }
$('findForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const q = $('findInput').value.trim().toUpperCase().replace(/\s+/g, '');
  const msg = $('findMsg'); msg.textContent = '';
  if (!q) { msg.textContent = 'Type your complaint number, for example CV-0001.'; return; }
  const all = await api('/api/complaints');
  const want = q.startsWith('CV-') ? q : 'CV-' + q.replace(/\D/g, '').padStart(4, '0');
  const r = Array.isArray(all) && all.find((x) => x.reference === want);
  if (r) openStatus(r); else msg.textContent = 'No complaint with number ' + want + '. Check the number and try again.';
});

/* ---------- Auto language, Next, Clear, editable review form ---------- */
// Auto: listen with the state's main language (handles mixed speech), reply in the script the person used.
function autoPickLang(text) {
  const latin = (text.match(/[a-z]/gi) || []).length;
  const other = (text.match(/[^\x00-\x7F]/g) || []).length;
  const en = S.cfg.languages.find((l) => l.code.startsWith('en'));
  S.lang = latin > other && en ? en.code : S.cfg.default_language;
}
function saidText() { return ($('typedInput').value.trim() || $('transcript').textContent.trim()); }
function updateNext() { $('toReview').disabled = !(S.fields || saidText()); }
$('typedInput').addEventListener('input', updateNext);
$('toReview').addEventListener('click', async () => {
  stopRec(); if (synth) synth.cancel();
  const typed = $('typedInput').value.trim();
  const text = typed || (!S.fields && $('transcript').textContent.trim());
  if (text) {
    if (S.auto) autoPickLang(text);
    const r = await api('/api/extract', heardBody(text));
    S.fields = r.fields; S.photo = null; S.lat = null; S.lng = null;
    if (typed) { $('transcript').textContent = typed; $('typedInput').value = ''; }
  }
  if (S.fields) readBack();
});
$('clearBtn').addEventListener('click', () => {
  resetDraft();
  $('typedInput').value = '';
  setReply(phrase('greeting'));
  updateNext();
});
function fillIssueSelect() {
  const sel = $('fIssue');
  const keep = sel.value;
  sel.innerHTML = '';
  sel.add(new Option('Choose the problem', ''));
  for (const [key, def] of Object.entries(S.cfg.issue_types)) if (key !== 'other') sel.add(new Option(bi(def.label), key));
  sel.value = keep;
  const u = $('fUrgency'); const ku = u.value; u.innerHTML = '';
  for (const lv of ['low', 'medium', 'high']) u.add(new Option(cap(bi(S.cfg.urgency_labels && S.cfg.urgency_labels[lv]) || lv), lv));
  u.value = ku || 'medium';
}
$('fIssue').addEventListener('change', (e) => {
  if (!S.fields) return;
  S.fields.issue_type = e.target.value || 'other';
  if (S.fields.issue_type === 'open_manhole') { S.fields.urgency = 'high'; S.fields.safety_flag = true; }
  renderCard();
});
$('fLandmark').addEventListener('input', (e) => {
  if (!S.fields) return;
  const v = e.target.value.trim();
  S.fields.landmark = v || null; S.fields.location_text = v || null;
  $('errWhere').textContent = '';
});
$('fDesc').addEventListener('input', (e) => { if (S.fields) S.fields.description = e.target.value.trim(); });
// A missing field is asked for, never guessed.
function reviewComplete() {
  const f = S.fields;
  let ok = true;
  if (!f || f.issue_type === 'other') { $('errIssue').textContent = 'Please choose the problem.'; ok = false; }
  if (!f || (!f.landmark && f.lat == null)) { $('errWhere').textContent = 'Please say or type where it is.'; ok = false; }
  if (!contactComplete()) ok = false;
  return ok;
}

// Bilingual label: the state's own language first, English in brackets.
function bi(o) {
  if (!o) return '';
  const p = o[S.cfg.default_language.split('-')[0]];
  return p && o.en && p !== o.en ? p + ' (' + o.en + ')' : (p || o.en || '');
}
$('fUrgency').addEventListener('change', (e) => {
  if (!S.fields) return;
  S.fields.urgency = e.target.value;
  S.fields.safety_flag = e.target.value === 'high';
  renderCard();
});
$('fixedYes').addEventListener('click', () => { $('fixedRow').hidden = true; $('fixedMsg').textContent = phrase('ok_noted'); });
$('fixedNo').addEventListener('click', () => { S.reopenPhotos = []; renderThumbs('reopenThumbs', S.reopenPhotos); $('reopenReason').value = ''; $('errReason').textContent = ''; $('fixedRow').hidden = true; $('reopenForm').hidden = false; $('reopenReason').focus(); });

/* ---------- photos (up to 5), name and phone, reopen with reason, mic on every screen ---------- */
function renderThumbs(id, list, onChange) {
  const box = $(id);
  if (!box || !list) return;
  box.innerHTML = '';
  list.forEach((src, i) => {
    const fig = document.createElement('span'); fig.className = 'thumb';
    const img = new Image(); img.src = src; img.alt = 'Photo ' + (i + 1);
    const x = document.createElement('button'); x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', 'Remove photo ' + (i + 1));
    x.addEventListener('click', () => { list.splice(i, 1); renderThumbs(id, list, onChange); if (onChange) onChange(); });
    fig.append(img, x); box.appendChild(fig);
  });
}
async function addPhotos(input, list, id) {
  for (const file of [...(input.files || [])]) { if (list.length >= 5) break; list.push(await downscale(file)); }
  input.value = '';
  renderThumbs(id, list);
}
$('photos').addEventListener('change', async (e) => { await addPhotos(e.target, S.photos, 'fPhoto'); renderCard(); });
$('reopenPhotos').addEventListener('change', (e) => addPhotos(e.target, S.reopenPhotos, 'reopenThumbs'));
$('fName').addEventListener('input', (e) => { S.name = e.target.value.trim(); $('errName').textContent = ''; });
$('fPhone').addEventListener('input', (e) => { S.phone = e.target.value.trim(); $('errPhone').textContent = ''; });
function contactComplete() {
  let ok = true;
  if (!S.name) { $('errName').textContent = 'Please enter your name.'; ok = false; }
  if (!/^(\+91)?[6-9]\d{9}$/.test(S.phone.replace(/[ -]/g, ''))) { $('errPhone').textContent = 'Please enter a 10-digit mobile number.'; ok = false; }
  return ok;
}
$('reopenCancel').addEventListener('click', () => { $('reopenForm').hidden = true; $('fixedRow').hidden = false; });
$('reopenForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const reason = $('reopenReason').value.trim();
  if (!reason) { $('errReason').textContent = 'Please tell us what is still wrong.'; return; }
  if (!S.latest || S.latest.none) return;
  S.latest = await api(`/api/complaints/${S.latest.reference}/reopen`, { reason, photos: S.reopenPhotos });
  renderLatest();
  $('fixedMsg').textContent = phrase('reopened');
});
// Mic on the Track and Status screens: same voice flow as the Record screen.
document.querySelectorAll('[data-mic]').forEach((b) => b.addEventListener('click', () => $('mic').click()));
