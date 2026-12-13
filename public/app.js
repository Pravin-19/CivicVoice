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
  draftId: null, states: [], trackTab: 'all',
};
// Wake word: while nothing else uses the microphone, listen only for "CivicVoice" (see the end of the file).
const wake = { on: false, rec: null, firing: false, rest: '', timer: null, wait: null, fails: 0 };

const k = () => (S.lang || 'en').split('-')[0];
const pick = (o) => (o && (o[k()] || o.en)) || '';
const phrase = (key) => pick(S.cfg.phrases[key]);
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const store = {
  session(key, v) { try { if (v === undefined) return sessionStorage.getItem(key); sessionStorage.setItem(key, v); } catch (e) { return null; } return null; },
  get(key) { try { return localStorage.getItem(key); } catch (e) { return null; } },
  set(key, v) { try { localStorage.setItem(key, v); } catch (e) { /* storage unavailable */ } },
};

async function api(path, body) {
  const auth = window.cvAuth ? await cvAuth.headers() : {};
  const res = await fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json', ...auth }, body: JSON.stringify(body) } : { headers: auth });
  if (res.status === 401 && window.cvAuth && cvAuth.enabled) cvAuth.expired(); // signed out elsewhere: sign in again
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
  if (state === 'idle' && S.micState === 'listening' && S.stopRecording) return; // still recording (e.g. after a barge-in)
  S.micState = state;
  if (state === 'idle') convoNext(); else if (state !== 'listening') clearTimeout(convoNext.t);
  const labels = { idle: 'Tap to speak', listening: 'Listening. Tap to stop', thinking: 'Working on it', speaking: 'Speaking. Tap to skip' };
  $('mic').className = 'mic ' + state;
  $('micLabel').textContent = labels[state];
  $('mic').setAttribute('aria-label', labels[state]);
  wakeSync();
  updateStateLock();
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
  const pr = pageReplyEl(); if (pr) { pr.textContent = text; pr.lang = k(); }
}
// Track and Status pages have their own voice line; speech there stays on that page.
const PAGE_VOICE = ['track', 'status'];
function pageReplyEl() { const s = document.body.dataset.screen; return s === 'track' ? $('trackReply') : s === 'status' ? $('statusReply') : null; }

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

// Server voice (Sarvam) when its key is set. ONE voice at a time: a new line stops the one playing and drops one
// still loading (no overlap, no replay); the same line is not said twice within 3 seconds; the browser voice is used
// only when the server voice itself failed (never just because a line was cut short).
let ttsAudio = null, ttsSeq = 0;
function hush() {
  ttsSeq++;
  if (synth) synth.cancel();
  const a = ttsAudio; ttsAudio = null;
  if (a) { a.pause(); if (a.onended) a.onended(); }
}
function speakServer(text, lang) {
  const my = ttsSeq;
  return api('/api/speak', { text, lang, state: S.state }).then((out) => new Promise((resolve, reject) => {
    if (my !== ttsSeq) return resolve(true); // a newer line was asked for meanwhile: drop this one
    const a = new Audio('data:' + out.mime + ';base64,' + out.audio);
    ttsAudio = a;
    let fin = false;
    a.onended = () => { if (fin) return; fin = true; if (ttsAudio === a) ttsAudio = null; S.spokeAt = Date.now(); resolve(true); };
    a.onerror = () => { if (fin) return; fin = true; if (ttsAudio === a) ttsAudio = null; resolve(true); }; // a broken clip is skipped, not replayed
    a.play().then(() => watchBargeIn(a), (e) => { if (fin) return; fin = true; if (ttsAudio === a) ttsAudio = null; reject(e); }); // NotAllowedError: page not tapped yet
  }));
}
// Barge-in: the person may start talking while the app is still speaking. The microphone stays open (with echo
// cancellation) during the reply; when clearly louder sound than our own voice coming back lasts about half a second,
// the reply stops at once and what the person is saying is recorded, its first words included (see preroll.js).
function watchBargeIn(a) {
  if (S.stt !== 'server' || !window.cvPreroll || !cvPreroll.watch) return;
  if (!cvPreroll.on) cvPreroll.start();
  let echo = null, loud = 0, blocks = 0;
  const off = cvPreroll.watch((rms) => {
    if (ttsAudio !== a || S.micState !== 'speaking') return off();
    if (++blocks <= 3) { echo = echo == null ? rms : (echo + rms) / 2; return; } // first ~0.75 s: learn how loud our own voice comes back
    if (rms > Math.max(0.045, echo * 2.5)) { if (++loud >= 3) { off(); bargeIn(); } }
    else { loud = 0; echo = echo * 0.85 + rms * 0.15; }
  });
}
function bargeIn() {
  if (S.micState !== 'speaking' || !cvPreroll.on) return;
  const pre = cvPreroll.take(0.7); // the half second that set this off: the start of what the person said
  S.epoch++; // the step that was waiting for the reply to finish must not also open the mic
  hush();
  S.preroll = pre;
  setMic('idle');
  startTalking();
}
// Returns a promise; it resolves to 'blocked' when the browser will not play sound before the first tap.
function speak(text, opts = {}) {
  if (String(text).startsWith(phrase('not_relevant'))) {
    if (++S.convoMiss >= 2) S.convo = false;
    if (S.convoMiss >= 3) { // third miss in a row on this page: stop asking again, point to typing or the buttons
      S.convoMiss = 0;
      const typing = ['record', 'review'].includes(document.body.dataset.screen);
      if (typing) openTyped();
      text = phrase(typing ? 'type_instead' : 'type_instead_page');
    }
  } else if (text !== phrase('type_instead') && text !== phrase('type_instead_page')) S.convoMiss = 0;
  if (S.autoRec && S.micState === 'listening') { S.autoRec = false; stopRec(); } // never record over our own reply
  if (!opts.quiet) setReply(text);
  if (text === S.lastSpoken && Date.now() - (S.lastSpokenAt || 0) < 3000) return Promise.resolve(); // just said: no echo
  S.lastSpoken = text; S.lastSpokenAt = Date.now();
  if (S.tts === 'sarvam' && !S.ttsDown) {
    hush();
    setMic('speaking');
    const done = () => { if (S.micState === 'speaking') setMic('idle'); };
    return speakServer(text, opts.lang || S.lang).then(() => { done(); }, (e) => {
      done();
      if (e && e.name === 'NotAllowedError') { S.lastSpoken = ''; return 'blocked'; }
      if (!(e && (e.status || e instanceof TypeError))) return; // cut short or similar: say nothing more
      if (e.status && (S.ttsFails = (S.ttsFails || 0) + 1) >= 2) S.ttsDown = true; // after 2 server failures, browser voice for this visit
      return browserSpeak(text, opts.lang);
    });
  }
  return browserSpeak(text, opts.lang);
}
// Our own voice coming back through the microphone is not something the person said.
function isEcho(text) {
  if (!S.spokeAt || Date.now() - S.spokeAt > 8000 || !S.lastSpoken) return false;
  const w = (s) => String(s).toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter((x) => x.length > 1);
  const said = new Set(w(S.lastSpoken)), heard = w(text);
  return heard.length >= 3 && heard.filter((x) => said.has(x)).length / heard.length >= 0.6;
}
function browserSpeak(text, lang) {
  lang = lang || S.lang;
  return new Promise((resolve) => {
    if (!synth || !window.SpeechSynthesisUtterance) return resolve();
    const v = voiceFor(lang);
    if (v.known && !v.voice) {
      // No voice for this language on this device: reading Tamil with an English voice sounds wrong.
      if (!S.noVoiceWarned) { S.noVoiceWarned = true; showNotice(phrase('no_voice')); }
      return resolve();
    }
    let done = false;
    const finish = (how) => { if (!done) { done = true; if (S.micState === 'speaking') setMic('idle'); resolve(how); } };
    try {
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang;
      if (v.voice) u.voice = v.voice;
      u.rate = 0.95;
      u.onend = () => finish(); u.onerror = (e) => finish(e && e.error === 'not-allowed' ? 'blocked' : undefined);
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
  if (document.activeElement !== $('fDistrict')) $('fDistrict').value = f.district || '';
  $('fState').value = S.state;
  renderSafety();
  updateNext();
}
// Districts come from the state config (LGD list); a district is filled only when the person said its name.
function findDistrict(text) {
  const t = String(text || '').toLowerCase();
  for (const d of S.cfg.districts || []) {
    if ([d.en, d.ta].some((n) => n && new RegExp('(^|[^\\p{L}])' + n.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^\\p{L}])', 'u').test(t))) return d.en;
  }
  return null;
}
function districtList() {
  const dl = $('districtList');
  dl.innerHTML = '';
  for (const d of S.cfg.districts || []) dl.appendChild(new Option(d.ta ? d.en + ' (' + d.ta + ')' : d.en, d.en));
}
const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
// Helplines: only those for this problem type and district (config lists them; no list = all).
function helplinesFor(f) {
  return (S.cfg.helplines || []).filter((h) => (!h.issues || h.issues.includes(f.issue_type)) && (!h.districts || h.districts.some((d) => same(d, f.district))));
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
  for (const h of helplinesFor(f)) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = 'tel:' + h.number; a.textContent = h.number;
    li.append(a, document.createTextNode(h.name));
    list.appendChild(li);
  }
  if (list.children.length) box.appendChild(list);
  if (!f.district && (S.cfg.helplines || []).some((h) => h.districts)) {
    const p = document.createElement('p'); p.className = 'urgent-note'; p.textContent = 'Choose the district to see local helplines.'; box.appendChild(p);
  }
  box.hidden = false;
}

/* ---------- tracker ---------- */
const FLOW = ['Filed', 'Assigned', 'In Progress', 'Done', 'Closed'];
function renderLatest() {
  const r = S.latest;
  const steps = $('steps');
  steps.innerHTML = '';
  $('history').innerHTML = ''; $('statusMeta').innerHTML = '';
  $('fixedRow').hidden = true;
  if (!r || r.none) { $('latest').textContent = 'No complaint yet. Your first one will show here.'; $('latestRef').textContent = ''; return; }
  const def = S.cfg.issue_types[r.issue_type];
  $('latestRef').textContent = r.reference;
  $('latest').innerHTML = '';
  const what = document.createElement('span');
  what.textContent = pick(def && def.label) + (r.landmark ? ', ' + cap(r.landmark) : '');
  $('latest').appendChild(what);
  // Reopened goes back to "Assigned" on the line, and is flagged.
  const meta = $('statusMeta'); meta.innerHTML = '';
  const dep = def && S.cfg.departments && S.cfg.departments[def.department];
  for (const [label, v] of [['District', r.district], ['Urgency', bi(S.cfg.urgency_labels && S.cfg.urgency_labels[r.urgency]) || r.urgency], ['Department', dep && bi(dep)], ['Filed', new Date(r.created_at).toLocaleString()]]) {
    if (!v) continue;
    const m = document.createElement('span'); m.className = 'meta-item';
    const b = document.createElement('b'); b.textContent = label;
    m.append(b, document.createTextNode(v)); meta.appendChild(m);
  }
  const at = r.status === 'Reopened' ? 1 : FLOW.indexOf(r.status);
  FLOW.forEach((st, i) => {
    const li = document.createElement('li');
    const o = (S.cfg.status_labels && S.cfg.status_labels[st]) || {};
    const own = o[S.cfg.default_language.split('-')[0]];
    const a = document.createElement('span'); a.className = 'st-own'; a.textContent = own || o.en || st;
    li.appendChild(a);
    if (own && o.en && own !== o.en) { const e = document.createElement('span'); e.className = 'st-en'; e.textContent = o.en; li.appendChild(e); }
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
  r.history.forEach((h, i) => {
    const li = document.createElement('li');
    li.className = 'tl-item tl-' + String(h.status).toLowerCase().replace(/\s+/g, '-') + (i === r.history.length - 1 ? ' tl-last' : '');
    const head = document.createElement('div'); head.className = 'tl-head';
    const pill = document.createElement('span'); pill.className = 'tl-status'; pill.textContent = bi(S.cfg.status_labels && S.cfg.status_labels[h.status]) || h.status;
    const when = document.createElement('time'); when.dateTime = h.at; when.textContent = new Date(h.at).toLocaleString();
    head.append(pill, when);
    li.appendChild(head);
    if (h.by) { const by = document.createElement('span'); by.className = 'tl-by'; by.textContent = 'By ' + h.by; li.appendChild(by); }
    if (h.note) { const n = document.createElement('p'); n.className = 'tl-note'; n.textContent = h.note; li.appendChild(n); }
    if (h.photos && h.photos.length) {
      const row = document.createElement('span'); row.className = 'thumbs';
      for (const src of h.photos) { const s = document.createElement('span'); s.className = 'thumb'; const img = new Image(); img.src = src; img.alt = 'Photo'; s.appendChild(img); row.appendChild(s); }
      li.appendChild(row);
    }
    $('history').appendChild(li);
  });
  // Reopen limit (config max_reopens): the button stays visible but disabled, with the reason, so it never just vanishes.
  const max = S.cfg.max_reopens || 1, count = r.reopen_count || 0;
  const locked = count >= max;
  if (count) {
    const m = document.createElement('span'); m.className = 'meta-item' + (locked ? ' meta-warn' : '');
    const b = document.createElement('b'); b.textContent = 'Reopened';
    m.append(b, document.createTextNode(max === 1 ? (locked ? 'Once (no more reopens)' : 'Once') : count + ' of ' + max + ' times')); meta.appendChild(m);
  }
  $('fixedRow').hidden = r.status !== 'Done';
  $('fixedNo').hidden = false;
  $('fixedNo').disabled = locked;
  $('fixedNo').title = locked ? phrase('reopen_used') : phrase('reopen_once');
  $('fixedYes').textContent = bi(S.cfg.phrases.btn_resolved);
  $('fixedNo').textContent = bi(S.cfg.phrases.btn_not_resolved);
  const esc = locked && r.status !== 'Closed';
  // After the one reopen: the button is disabled, and a second Done shows why and offers a new complaint.
  $('fixedMsg').textContent = esc ? phrase('reopen_used') : '';
  $('fixedMsg').classList.toggle('warn', esc);
  $('fixedNew').hidden = !(esc && r.status === 'Done');
  $('reopenOnce').textContent = phrase('reopen_once');
  $('reopenForm').hidden = true;
}

/* ---------- listening: browser speech ---------- */
function stopRec() {
  S.recId++;
  S.finishRec = null;
  if (S.rec) { try { S.rec.abort(); } catch (e) { /* ignore */ } S.rec = null; }
  if (S.stopRecording) { S.stopRecording(true); S.stopRecording = null; }
}
// New speech is added after what was already heard; Clear starts again.
const joinText = (a, b) => [a, b].map((x) => String(x || '').trim()).filter(Boolean).join(' ');
function listen(prefix) {
  if (S.stt === 'server') return listenServer();
  if (!SR) { showNotice(phrase('no_speech_support')); openTyped(); setMic('idle'); return; }
  if (wake.rec) { wakeStop(); setMic('listening'); return void setTimeout(() => listen(prefix), 300); } // one recogniser at a time
  stopRec();
  const id = S.recId;
  const r = new SR();
  S.rec = r;
  r.lang = S.auto ? S.cfg.default_language : S.lang; r.interimResults = true; r.continuous = true; r.maxAlternatives = 5;
  const pageVoice = PAGE_VOICE.includes(S.mode);
  const box = pageVoice ? { set textContent(v) { const el = pageReplyEl(); if (el) el.textContent = v.slice(base.length).trim(); }, get textContent() { return ''; } } : $('transcript');
  const base = pageVoice ? '' : $('transcript').textContent.trim();
  let heard = !!prefix, done = false, finals = prefix ? prefix + ' ' : '', segs = prefix ? 2 : 0, lastAlts = [], quiet = null;
  if (prefix) box.textContent = joinText(base, prefix);
  const finish = () => {
    if (done || id !== S.recId) return;
    done = true; clearTimeout(quiet); S.finishRec = null;
    try { r.stop(); } catch (e) { /* ignore */ }
    S.rec = null;
    const t = (finals || interimNow).trim();
    if (!finals.trim() && interimNow) box.textContent = joinText(base, interimNow);
    if (!t) { setMic('idle'); return; }
    if (S.auto) autoPickLang(t);
    updateNext();
    handle(t, segs === 1 ? lastAlts : []);
  };
  S.finishRec = finish;
  let interimNow = '';
  const silence = setTimeout(() => { if (!heard && id === S.recId) { try { r.abort(); } catch (e) { /* ignore */ } S.rec = null; onSilence(); } }, 5000);
  if (prefix) quiet = setTimeout(finish, 3500); // said everything together with the wake word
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
    interimNow = interim;
    box.textContent = joinText(base, finals + interim);
    updateNext();
    // Wait for a 2.5 s pause before treating the sentence as finished.
    clearTimeout(quiet); quiet = setTimeout(finish, 2500);
  };
  r.onerror = (e) => {
    if (id !== S.recId) return;
    clearTimeout(silence);
    if (heard && (e.error === 'no-speech' || e.error === 'aborted')) return finish();
    done = true; S.rec = null;
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture') { showNotice(phrase('mic_denied')); openTyped(); setMic('idle'); }
    else if (e.error === 'network') { showNotice(phrase('network_error')); openTyped(); setMic('idle'); }
    else if (e.error === 'no-speech') onSilence();
    else if (e.error !== 'aborted') failure();
  };
  r.onend = () => { clearTimeout(silence); if (id !== S.recId || done) return; if (heard) finish(); else { S.rec = null; if (S.micState === 'listening') setMic('idle'); } };
  try { r.start(); } catch (e) { setMic('idle'); }
}

/* ---------- listening: server speech, Sarvam or Wispr (records audio, the server forwards it) ---------- */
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
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx();
  const src = ctx.createMediaStreamSource(stream);
  const proc = ctx.createScriptProcessor(4096, 1, 1);
  const chunks = [];
  let started = false, quietSince = 0;
  const vad = { floor: null, peak: 0 };
  const t0 = performance.now();
  // Low-bandwidth upload: when the server takes compressed audio (Sarvam), also record Opus/WebM (~2 KB per second
  // instead of 32 KB for WAV). The WAV path stays for Wispr and for browsers without MediaRecorder.
  const webmType = S.sttFormat === 'webm' && window.MediaRecorder && ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'].find((m) => MediaRecorder.isTypeSupported(m));
  const mr = webmType ? new MediaRecorder(stream, { mimeType: webmType, audioBitsPerSecond: 24000 }) : null;
  const parts = [];
  if (mr) { mr.ondataavailable = (e) => { if (e.data && e.data.size) parts.push(e.data); }; mr.start(); }
  return new Promise((resolve) => {
    let finished = false;
    const end = (cancelled) => {
      if (finished) return;
      finished = true;
      proc.disconnect(); src.disconnect();
      ctx.close();
      const stopAll = () => stream.getTracks().forEach((t) => t.stop());
      if (cancelled || !started) { if (mr && mr.state !== 'inactive') mr.stop(); stopAll(); return resolve(null); }
      if (!mr) { stopAll(); return resolve(encodeWav(chunks, ctx.sampleRate)); }
      mr.onstop = () => { stopAll(); resolve(new Blob(parts, { type: webmType.split(';')[0] })); };
      mr.stop();
    };
    S.stopRecording = end;
    proc.onaudioprocess = (e) => {
      const data = e.inputBuffer.getChannelData(0);
      chunks.push(new Float32Array(data));
      let sq = 0;
      for (let i = 0; i < data.length; i++) sq += data[i] * data[i];
      const rms = Math.sqrt(sq / data.length);
      const now = performance.now();
      // Background noise or far-away talk sets a "floor"; only sound well above it counts as the person speaking,
      // so the recording ends when they stop even if the TV or other people carry on.
      vad.floor = vad.floor == null ? rms : started ? vad.floor : vad.floor * 0.9 + rms * 0.1;
      if (rms < vad.floor) vad.floor = rms;
      vad.peak = Math.max(vad.peak || 0, rms);
      const loud = rms > Math.max(0.02, vad.floor * 3, started ? vad.peak * 0.18 : 0);
      if (loud) { started = true; quietSince = 0; } else if (started && !quietSince) quietSince = now;
      if (started && quietSince && now - quietSince > 1300) end(false); // finished speaking
      else if (!started && now - t0 > 5000) end(false);                // nothing said for 5 s
      else if (now - t0 > 15000) end(false);                            // long enough
    };
    src.connect(proc); proc.connect(ctx.destination);
  });
}

// What was heard goes into "What we heard". While the problem is being described, a second sentence is compared
// with the first: a different problem (or "no, it is this") replaces it; more detail is added to it.
// Only the problem goes into "What we heard": the wake word and lead-in commands ("CivicVoice, I need to record a
// complaint which is…", "புகார் கொடுக்கணும்") are dropped from the start of what was said.
function complaintOnly(text) {
  let t = String(text || '').trim();
  const lead = (S.cfg.command_lead_words || []).slice().sort((a, b) => b.length - a.length);
  for (let i = 0; i < 4; i++) {
    const before = t;
    const wm = wakeMatch(t);
    if (wm && wm.start <= 2) t = t.slice(wm.end);
    t = t.replace(/^[\s,.!?:;\-]+/u, '');
    const low = t.toLowerCase();
    const hit = lead.find((w) => low.startsWith(w.toLowerCase()));
    if (hit) t = t.slice(hit.length);
    t = t.replace(/^[\s,.!?:;\-]+/u, '');
    if (t === before) break;
  }
  return t || String(text || '').trim();
}
// "CivicVoice", "Civic Voice.", "See big big voice": only the wake word, nothing asked yet.
function wakeOnly(text) {
  const t = String(text || '').trim();
  const words = t.replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
  if (!words.length || words.length > 4) return false;
  const wm = wakeMatch(t);
  if (wm && t.slice(0, wm.start).trim().length <= 3 && !t.slice(wm.end).replace(/[\s,.!?:;\-]/g, '')) return true;
  return /(voice|voise|vois|voys|வாய்ஸ்|வாய்ச்|வாய்ஸ)/i.test(t) && words.length <= 4 && !/(record|track|open|complaint|புகார்|திற)/i.test(t);
}
async function addHeard(text) {
  text = complaintOnly(text);
  const tr = $('transcript'), before = tr.textContent.trim();
  const describing = document.body.dataset.screen === 'record' && ['report', 'issue', 'summary'].includes(S.mode);
  if (describing && before && text.trim().split(/\s+/).length >= 4) {
    const m = await api('/api/merge', { before, now: text, state: S.state }).catch(() => null);
    if (m && m.action === 'replace') {
      tr.textContent = text.trim(); S.summary = '';
      if (S.fields) { S.fields.issue_type = null; S.fields.description = text.trim().slice(0, 300); }
      S.replaced = true; updateNext(); return;
    }
  }
  tr.textContent = joinText(before, text); updateNext();
}
async function listenServer() {
  stopRec();
  const ep = S.epoch;
  let wav;
  try {
    setMic('listening');
    const pre = S.preroll; S.preroll = null; S.prerolled = Boolean(pre);
    wav = pre ? await cvPreroll.finish(pre, (stop) => { S.stopRecording = stop; }) : await recordUtterance();
  } catch (e) {
    S.stopRecording = null;
    showNotice(phrase('mic_denied')); openTyped(); setMic('idle');
    return;
  }
  S.stopRecording = null;
  if (ep !== S.epoch) return;
  if (!wav) return onSilence();
  setMic('thinking');
  try {
    const out = await api('/api/transcribe', { audio: await blobToBase64(wav), mime: wav.type, lang: S.lang, state: S.state });
    if (ep !== S.epoch) return;
    // People may switch language between turns: in Auto mode, reply in the language just detected.
    const heardLang = (S.cfg.languages || []).find((l) => l.code === out.detected_language);
    // Replies stay in Tamil (Tanglish where natural) even if the person speaks English; English only after they
    // ask for it ("English-ல பேசு" / "speak in English") or choose it in the language box.
    void heardLang;
    // Said in one breath with the wake word: drop "CivicVoice" (and anything before it) from the words.
    if (S.prerolled) { const wm = wakeMatch(out.text); if (wm) out.text = out.text.slice(wm.end).replace(/^[\s,.!?:;\-]*(இல்|ல்|ல|லே|கிட்ட|கிட்டே)?[\s,.!?:;\-]*/u, '').trim(); }
    S.autoRec = false;
    if (!out.text) return onSilence();
    if (wakeOnly(out.text)) { chime(); return listen(); } // just "CivicVoice" (even misheard): listen for the request
    if (isEcho(out.text)) return onSilence();
    // "நன்றி / போதும் / bye" ends the conversation: back to waiting for "CivicVoice".
    if (S.convo && out.text.split(/\s+/).length <= 4 && hasWord(out.text, S.cfg.bye_words)) { S.convo = false; toast(phrase('convo_end')); return speak(phrase('convo_end'), { quiet: true }); }
    await addHeard(out.text);
    handle(out.text, []);
  } catch (e) {
    // Server speech unavailable: fall back to browser speech for the rest of the visit.
    S.stt = 'browser';
    $('sttBadge').textContent = 'Speech: browser (' + (e.message || 'speech service unavailable') + ')';
    showNotice(phrase('wispr_failed')); openTyped(); speak(phrase('speech_down'));
    setMic('idle');
  }
}

// A short floating note at the bottom of any page; it goes away by itself after about 3 seconds.
function toast(text) {
  let t = document.getElementById('cvToast');
  if (!t) { t = document.createElement('div'); t.id = 'cvToast'; t.className = 'cv-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = text; t.lang = k(); t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 3000);
}
function onSilence() {
  S.repeated = false;
  if (S.convo) { S.convo = false; toast(phrase('convo_sleep')); } // 5 s of nothing: back to waiting for "CivicVoice"
  setMic('idle');
}
// After a reply, listen again by itself while a conversation is on (no need to say "CivicVoice" again).
function convoNext() {
  clearTimeout(convoNext.t);
  if (!S.convo || S.stt !== 'server') return;
  convoNext.t = setTimeout(() => {
    if (!S.convo || S.micState !== 'idle' || S.rec || S.stopRecording || document.hidden ) return;
    S.autoRec = true; startTalking();
  }, 900);
}
// Ask a question: shown, spoken (Sarvam voice), and with server speech the mic opens for the answer by itself.
const AUTO_LISTEN = ['district', 'summary', 'confirm', 'correct', 'issue', 'landmark', 'page_confirm', 'name_ok'];
async function ask(key, mode, line) {
  S.mode = mode; S.lastQ = key || mode;
  line = line || phrase(key);
  setReply(line);
  if (S.tts === 'sarvam' && !S.ttsDown) {
    const ep = S.epoch, scr = document.body.dataset.screen;
    const r = await speak(line);
    if (ep !== S.epoch || scr !== document.body.dataset.screen || S.mode !== mode) return;
    setMic('idle');
    const wantsAnswer = AUTO_LISTEN.includes(mode) || ['ask_what_change', 'cleared', 'not_understood', 'not_a_complaint'].includes(key);
    if (r !== 'blocked' && S.stt === 'server' && wantsAnswer && (scr === 'record' || scr === 'review' || mode === 'page_confirm')) return listen();
    return;
  }
  setMic('idle');
}
// An answer like "yes" or "next" is not part of the complaint text.
function unsay(text) {
  const tr = $('transcript'), said = String(text || '').trim(), all = tr.textContent.trim();
  if (said && all.endsWith(said)) { tr.textContent = all.slice(0, all.length - said.length).trim(); updateNext(); }
}

/* ---------- conversation ---------- */
async function failure() {
  S.fails++;
  if (S.mode === 'idle') S.mode = 'report';
  // 1st and 2nd time: "Sorry, I did not understand, please say it again" (and listen again).
  if (S.fails < 3) return ask('not_understood', S.mode);
  // 3rd time in a row: offer the typed box instead of asking forever.
  S.fails = 0; openTyped();
  await speak(phrase('type_instead'));
  setMic('idle');
}

async function handle(text, alts) {
  setMic('thinking');
  clearNotice();
  S.repeated = false;
  S.alts = Array.isArray(alts) ? alts : [];
  try {
    if (!text) return failure();
    // "Erase / அழிச்சிரு / start again" (anywhere in what was said) on the record and review pages: start over.
    const scr = document.body.dataset.screen;
    S.answer = null;
    if (scr === 'record' || scr === 'review') {
      S.answer = await api('/api/answer', { text, state: S.state, mode: S.mode, summary: S.summary || '' }).catch(() => null);
      if (S.answer && S.answer.kind === 'clear') return startOver();
    }
    if (S.mode === 'page_confirm') return await onPageConfirm(text); // "yes/no" to "delete these drafts?"
    // Page commands first ("next", "submit", "my complaints", "go back"...), on every page.
    if (await tryNav(text)) {
      const tr = $('transcript'), said = text.trim(), all = tr.textContent.trim();
      if (all.endsWith(said)) { tr.textContent = all.slice(0, all.length - said.length).trim(); updateNext(); } // a command is not part of the complaint
      return;
    }
    switch (S.mode) {
      case 'issue': return await onIssue(text);
      case 'landmark': return await onLandmark(text);
      case 'geo': return await onGeo(text);
      case 'confirm': return await onConfirm(text);
      case 'correct': return await onConfirm(text);
      case 'district': return await onDistrict(text);
      case 'name_ok': return await onNameOk(text);
      case 'summary': return await onSummary(text);
      case 'fixed': return await onFixed(text);
      case 'track': return await onTrackVoice(text);
      case 'status': return await onStatusVoice(text);
      case 'home': return await onHomeVoice(text);
      case 'page_confirm': return await onPageConfirm(text);
      default: return await onReport(text);
    }
  } catch (e) {
    showNotice(e.message + '. Try again, or type instead.');
    openTyped(); setMic('idle');
  }
}

/* ---------- welcome, spoken on every page load ---------- */
// Browsers play sound only after the person has tapped the page once; if the welcome is blocked, the bar
// at the bottom offers it, and the first tap anywhere (except on a mic) plays it.
async function welcome() {
  INTRO.add('home');
  const bar = $('welcomeBar');
  if (!bar || !phrase('welcome')) return;
  const text = phrase('welcome');
  $('welcomeText').textContent = text;
  $('welcomeText').lang = S.lang;
  bar.hidden = false;
  // Once spoken, the bar goes away after about 2.5 seconds (kept at least 8 s in all, so it can be read).
  const shown = Date.now();
  const hideSoon = () => setTimeout(() => { bar.hidden = true; }, Math.max(2500, 8000 - (Date.now() - shown)));
  const play = () => speak(text, { quiet: true }).then((r) => { if (r !== 'blocked') hideSoon(); return r; });
  $('welcomePlay').onclick = (e) => { e.stopPropagation(); play(); };
  $('welcomeClose').onclick = (e) => { e.stopPropagation(); hush(); bar.hidden = true; };
  if ((await play()) !== 'blocked') return;
  $('welcomePlay').title = phrase('tap_to_hear');
  bar.classList.add('needs-tap');
  const once = (e) => {
    document.removeEventListener('pointerdown', once, true);
    bar.classList.remove('needs-tap');
    if (e.target.closest('.mic, .mic-small, #wakeBtn, #welcomeBar') || S.micState !== 'idle') return; // they came to talk, not to listen
    play();
  };
  document.addEventListener('pointerdown', once, true);
}

/* ---------- Home page by voice ---------- */
// Not a page command (those are handled first)? If it is a complaint ("Chennai, the street light is not working"),
// go to Record with it; otherwise say it does not fit and what can be said here.
async function onHomeVoice(text) {
  const r = await api('/api/extract', heardBody(text)).catch(() => null);
  if (r && r.fields && r.fields.issue_type !== 'other' && r.confidence >= 0.6 && r.words >= 3) { // a real civic problem was named
    resetDraft(); go('record');
    $('transcript').textContent = complaintOnly(text); S.mode = 'report';
    return handle(text, []);
  }
  const p = await api('/api/page', { text, screen: 'home', state: S.state, info: {} }).catch(() => null);
  if (p && p.action !== 'none' && (await doNav(p))) return;
  await homeSay(phrase('not_relevant') + ' ' + helpOrHint('home'));
  setMic('idle');
}
// On Home, replies show in the bar at the bottom and are spoken; the bar goes away a few seconds later.
async function homeSay(line, lang) {
  const bar = $('welcomeBar');
  if (bar && document.body.dataset.screen === 'home') { $('welcomeText').textContent = line; bar.hidden = false; bar.classList.remove('needs-tap'); }
  await speak(line, { quiet: true, lang });
  clearTimeout(homeSay.t);
  if (bar) homeSay.t = setTimeout(() => { if (!S.micState || S.micState === 'idle') bar.hidden = true; }, 4000);
}

/* ---------- voice page commands (all pages) ---------- */
async function tryNav(text) {
  const screen = document.body.dataset.screen;
  let r;
  try { r = await api('/api/agent', { text, alternatives: S.alts, screen, mode: S.mode, state: S.state }); } catch (e) { return false; }
  return doNav(r);
}
// How to use each page: said the first time a page is shown after a load, then only when asked ("help").
const INTRO = new Set();
function pageHelpKey(screen) { return { track: 'track_help', status: 'status_help', home: 'home_help', record: S.cfg.phrases.record_intro ? 'record_intro' : 'nav_help' }[screen] || 'nav_help'; }
function helpOrHint(screen) { return INTRO.has(screen) ? phrase('say_help') : (INTRO.add(screen), phrase(pageHelpKey(screen))); }
async function doNav(r) {
  const screen = document.body.dataset.screen;
  if (!r || !r.action || r.action === 'none') return false;
  setMic('idle');
  // A complaint being recorded or checked is finished (submitted or cleared) before leaving for another page.
  const leaving = { home: 1, track: 1, agent: 1, state: 1, record: 0, back: screen === 'record' ? 1 : 0 };
  if ((screen === 'record' || screen === 'review') && leaving[r.action] && complaintInProgress()) { await speak(phrase('finish_first')); return true; }
  if ((r.action === 'track' && screen === 'track') || (r.action === 'home' && screen === 'home')) { await tell(phrase('already_here')); return true; }
  // The state is changed on the Home page only.
  if (r.action === 'state' && screen !== 'home') { await speak(phrase('state_home_only')); return true; }
  switch (r.action) {
    case 'home': go('home'); return true;
    case 'track': go('track'); return true;
    case 'back': goBack('home'); return true;
    case 'help': await (screen === 'home' ? homeSay(phrase('home_help')) : speak(phrase(pageHelpKey(screen)))); return true;
    case 'photo': {
      // Photos stay optional. Browsers may refuse to open the picker without a tap, so the button is also shown.
      const inp = screen === 'status' ? $('reopenPhotos') : $('photos');
      if (!inp || (screen === 'status' && $('reopenForm').hidden)) return false;
      const lab = inp.closest('label'); if (lab) { lab.classList.add('flash'); setTimeout(() => lab.classList.remove('flash'), 2400); lab.scrollIntoView({ block: 'center' }); }
      try { inp.click(); } catch (e) { /* needs a tap */ }
      await speak(phrase('photo_tap')); return true;
    }
    case 'agent': await homeSay(phrase('to_agent')); location.href = '/staff.html'; return true;
    case 'state': {
      // Only states with a full setup can be chosen (now Tamil Nadu); the picker is shown so the person can see it.
      const sel = $('state'); sel.focus(); sel.classList.add('flash'); setTimeout(() => sel.classList.remove('flash'), 2400);
      await homeSay(phrase('state_only_tn')); return true;
    }
    case 'voice_on': await wakeEnable(); await homeSay(phrase('voice_on')); return true;
    case 'lang_en': case 'lang_ta': {
      // "Say it in English / தமிழ்ல சொல்லு": repeat the current message once in that language; the app stays as it is.
      if (hasWord(String(r.heard || ''), S.cfg.say_once_words || [])) {
        const want = r.action === 'lang_en' ? 'en' : 'ta';
        const key = S.lastQ && S.cfg.phrases[S.lastQ] ? S.lastQ : screen === 'home' ? 'welcome' : pageHelpKey(screen);
        const o = S.cfg.phrases[key] || {};
        const line = o[want] || o.en || '';
        const code = want === 'en' ? 'en-IN' : S.cfg.default_language;
        if (screen === 'home') await homeSay(line, code); else await speak(line, { lang: code });
        return true;
      }
      const code = r.action === 'lang_en' ? (S.cfg.languages.find((l) => l.code.startsWith('en')) || {}).code : S.cfg.default_language;
      if (!code) return false;
      S.auto = r.action === 'lang_ta'; S.lang = code; // no reset: the complaint in progress is kept
      store.set('cv-lang-' + S.state, S.auto ? 'auto' : code); renderLangButtons();
      // Say again, in the new language, what was just said ("Can you say it in English?").
      if (S.mode === 'summary' && screen === 'record') { await speak(phrase('lang_set')); summaryStep(); return true; }
      if (S.mode === 'confirm' && screen === 'review') { await speak(phrase('lang_set')); readBack(); return true; }
      const key = S.lastQ && S.cfg.phrases[S.lastQ] ? S.lastQ : null;
      if (key) { ask(null, S.mode, phrase('lang_set') + ' ' + phrase(key)); return true; }
      // Nothing was asked: say the page's own message again in the new language (Home: the welcome).
      if (screen === 'home') { await homeSay(phrase('lang_set') + ' ' + phrase('welcome')); return true; }
      await speak(phrase('lang_set') + ' ' + phrase(pageHelpKey(screen))); return true;
    }
    case 'record': { // first visit: how to describe a complaint (district, then problem); later just the short greeting
      const first = !INTRO.has('record') && S.cfg.phrases.record_intro;
      resetDraft(); go('record'); INTRO.add('record');
      await speak(phrase(first ? 'record_intro' : 'greeting')); startTalking(); return true;
    }
    case 'next':
      if ($('toReview').disabled) { await speak(phrase('greeting')); return true; }
      $('toReview').click(); return true;
    case 'submit':
      if (screen === 'status') { if ($('reopenForm').hidden) return false; if (!$('reopenReason').value.trim()) { await tell(phrase('reopen_need_reason')); return true; } $('reopenForm').requestSubmit(); await tell(phrase('reopen_filed')); return true; }
      if (!reviewComplete()) { ask(null, 'confirm', pendingLine()); return true; }
      await speak(phrase('nav_submitting'));
      $('submitBtn').click(); return true;
    case 'contact':
      if (r.name) { S.name = r.name; $('fName').value = r.name; $('errName').textContent = ''; }
      if (r.phone) { S.phone = r.phone; $('fPhone').value = r.phone; $('errPhone').textContent = ''; }
      renderCard();
      if (r.name) { confirmName(r.phone ? reviewLine([phrase('changed')], ['phone']) : ''); return true; } // a spoken name is checked once
      ask(null, 'confirm', reviewLine([phrase('changed')], ['name', 'phone'].filter((k) => r[k])) + ' ' + (pendingFields().length ? pendingLine() : phrase('contact_noted'))); return true;
    case 'open': {
      const list = await api('/api/complaints').catch(() => []);
      const hit = (Array.isArray(list) ? list : []).find((c) => c.reference === r.ref);
      if (!hit) { await speak(r.ref + ': ' + phrase('track_not_found')); return true; }
      S.pending = { type: 'open', item: hit }; // say back the number that was heard; open only on "yes"
      ask(null, 'page_confirm', phrase('confirm_open').replace('{x}', hit.reference + ', ' + (pick((S.cfg.issue_types[hit.issue_type] || {}).label) || ''))); return true;
    }
    default: return false;
  }
}

async function onReport(text) {
  const it = await api('/api/intent', heardBody(text));
  if (it.status) return doStatus();
  // Understand everything said so far (earlier speech plus this part), keeping what was already known.
  const full = $('transcript').textContent.trim() || text;
  if (full !== text) S.alts = [];
  const r = await api('/api/extract', heardBody(full));
  if (r.heard && r.heard !== full && !S.alts.length) $('transcript').textContent = r.heard;
  if (r.confidence < 0.6 || r.words < 3) return failure();
  S.fails = 0;
  const prev = S.fields;
  const f = r.fields;
  if (prev) {
    if (f.issue_type === 'other' && prev.issue_type !== 'other') f.issue_type = prev.issue_type;
    if (!f.landmark && prev.landmark) { f.landmark = prev.landmark; f.location_text = prev.location_text; }
    if (prev.urgency === 'high') { f.urgency = 'high'; f.safety_flag = true; }
    f.district = f.district || prev.district || null;
  } else { S.photo = null; S.lat = null; S.lng = null; }
  f.district = f.district || findDistrict(full);
  S.fields = f;
  S.mode = 'report';
  renderCard();
  if (document.body.dataset.screen !== 'record') go('record');
  return nextStep();
}
async function nextStep() {
  const f = S.fields;
  if (!f.district && !S.districtSkip) return ask(S.distTries ? 'ask_district_again' : 'ask_district', 'district');
  if (f.issue_type === 'other') return ask('ask_issue', 'issue');
  if (!f.landmark && S.lat == null) return ask('ask_landmark', 'landmark');
  return summaryStep();
}
// District: from what was said (LGD district or taluk). After two tries, the AI model suggests one from the
// LGD list for the places named, and the person is told so they can correct it. Never filled silently.
async function onDistrict(text) {
  const r = await api('/api/district', { text, state: S.state });
  if (r.district) { S.fields.district = r.district; S.fields.district_guessed = false; S.distTries = 0; renderCard(); return nextStep(); }
  S.distTries = (S.distTries || 0) + 1;
  if (S.distTries < 2) return nextStep();
  S.distTries = 0;
  const g = await api('/api/district', { text: $('transcript').textContent.trim(), state: S.state, infer: true }).catch(() => ({}));
  if (g.district) {
    S.fields.district = g.district; S.fields.district_guessed = true; renderCard();
    await speak(phrase('district_guess').replace('{d}', g.district));
  } else {
    S.districtSkip = true;
    await speak(phrase('district_unknown'));
  }
  return nextStep();
}
// Read the complaint back in one line, in their language, and ask if that is what they said.
async function summaryStep() {
  let s = '', r = {};
  try { r = await api('/api/summary', { text: $('transcript').textContent.trim(), fields: S.fields, lang: S.lang, state: S.state }); s = r.summary || ''; } catch (e) { /* the question still works */ }
  if (r.complaint === false) { resetDraft(); S.mode = 'report'; return ask('not_a_complaint', 'report'); }
  if (r.clean) { $('transcript').textContent = r.clean; S.fields.description = r.clean.slice(0, 300); renderCard(); } // background talk removed
  S.summary = s;
  const lead = S.replaced ? phrase('replaced') + ' ' : ''; S.replaced = false;
  return ask(null, 'summary', lead + (s ? phrase('summary_prefix') + ' ' + s.replace(/[.\s]+$/, '') + '. ' : '') + phrase('ask_summary_ok'));
}
// "Yes / next" moves on by itself; "no" asks what is wrong; anything else is more detail or a correction,
// which is understood together with what was said before, then read back again.
async function onSummary(text) {
  const a = S.answer || (await api('/api/answer', { text, state: S.state, mode: 'summary', summary: S.summary || '' }));
  const n = text.trim().split(/\s+/).length;
  if (a.kind === 'yes' && (n <= 6 || a.engine === 'ai')) { unsay(text); return $('toReview').click(); }
  if (a.kind === 'no' && n <= 3) { unsay(text); return ask('ask_what_change', 'report'); }
  if (a.kind === 'unclear') { unsay(text); return ask('not_understood', 'summary'); }
  return onReport(text); // more detail or a correction: understood together with what was said before
}
// Wipe what was heard and start again (asked for by voice).
async function startOver() {
  resetDraft();
  if (document.body.dataset.screen !== 'record') go('record');
  S.mode = 'report';
  return ask('cleared', 'report');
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
  return nextStep();
}
async function onGeo(text) {
  const it = await api('/api/intent', heardBody(text));
  if (it.yes && navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      (pos) => { S.lat = pos.coords.latitude; S.lng = pos.coords.longitude; S.fields.lat = S.lat; S.fields.lng = S.lng; S.fields.location_text = 'Phone location (GPS)'; renderCard(); nextStep(); },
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
  // Read what is filled, then exactly what is still missing or wrong (or that everything is there).
  return ask(null, 'confirm', reviewLine([phrase('review_intro')]) + ' ' + pendingLine());
}
// "Problem: water supply. Urgency: medium. Place: Velachery 2nd street. District: Chennai."
// What is still missing or wrong on the form, said in words ("your name", "the mobile number looks wrong").
function pendingFields() {
  const f = S.fields || {}, out = [];
  if (!f.issue_type || f.issue_type === 'other') out.push(phrase('need_problem'));
  if (!f.landmark && S.lat == null) out.push(phrase('need_place'));
  if (!f.district) out.push(phrase('need_district'));
  else if (!(S.cfg.districts || []).some((d) => d.en === f.district)) out.push(phrase('wrong_district'));
  if (!S.name) out.push(phrase('need_name'));
  if (!S.phone) out.push(phrase('need_phone'));
  else if (!/^(\+91)?[6-9]\d{9}$/.test(String(S.phone).replace(/[ -]/g, ''))) out.push(phrase('wrong_phone'));
  return out;
}
// "Still needed: your name. Please say it." (fields are also marked in red on the form), or "everything is filled in".
function pendingLine() {
  const miss = pendingFields();
  if (!miss.length) return phrase('all_filled');
  reviewComplete(); // shows the red notes under the missing fields
  return phrase('pending_prefix') + ' ' + miss.join(', ') + '. ' + phrase('pending_suffix');
}
function reviewLine(parts, only) {
  const f = S.fields || {};
  const def = S.cfg.issue_types[f.issue_type];
  const add = (key, label, value) => { if (value && (!only || only.includes(key))) parts.push(phrase(label) + ': ' + value + '.'); };
  add('issue_type', 'label_problem', def && f.issue_type !== 'other' && pick(def.label));
  add('urgency', 'label_urgency', f.urgency && pick(S.cfg.urgency_labels && S.cfg.urgency_labels[f.urgency]));
  add('landmark', 'label_place', f.landmark);
  add('district', 'label_district', f.district);
  add('name', 'label_name', only && S.name);
  add('phone', 'label_phone', only && S.phone && S.phone.split('').join(' ')); // read digit by digit
  return parts.join(' ');
}
async function onConfirm(text) {
  const r = await api('/api/review', { text, fields: { ...S.fields, name: S.name || '', phone: S.phone || '' }, state: S.state });
  if (r.action === 'change') {
    const c = r.changes, f = S.fields;
    if (c.issue_type) f.issue_type = c.issue_type;
    if (c.urgency) { f.urgency = c.urgency; f.safety_flag = c.urgency === 'high'; }
    if (c.district) { f.district = c.district; f.district_guessed = false; }
    if (c.landmark) { f.landmark = c.landmark; f.location_text = c.landmark; }
    if (c.name) { S.name = c.name; $('errName').textContent = ''; }
    if (c.phone) { S.phone = c.phone; $('errPhone').textContent = ''; }
    renderCard();
    if (c.name) { $('fName').value = S.name; return confirmName(Object.keys(c).length > 1 ? reviewLine([phrase('changed')], Object.keys(c).filter((k) => k !== 'name')) : ''); }
    const said = reviewLine([phrase('changed')], Object.keys(c));
    if (r.submit && reviewComplete()) { await speak(said); return fileIt(); }
    return ask(null, 'confirm', said + ' ' + (pendingFields().length ? pendingLine() : phrase('anything_else')));
  }
  if (r.action === 'submit') return reviewComplete() ? fileIt() : ask(null, 'confirm', pendingLine());
  if (r.action === 'no') return ask('ask_correction', 'correct');
  // Not about this form: say so, and say what is still needed here.
  return ask(null, 'confirm', phrase('not_relevant') + ' ' + pendingLine());
}
// A name heard by voice is read back once ("I wrote Pravin, is that right?"): fillers like "வந்து" or a mishearing
// are caught before filing. "Yes" goes on; a different name replaces it and is checked again.
function confirmName(before) {
  return ask(null, 'name_ok', (before ? before + ' ' : '') + phrase('ask_name_ok').replace('{n}', S.name));
}
async function onNameOk(text) {
  const kind = (await api('/api/answer', { text, state: S.state, mode: 'name_ok' }).catch(() => ({}))).kind;
  if (kind === 'yes') return ask(null, 'confirm', pendingFields().length ? pendingLine() : phrase('contact_noted'));
  const c = await api('/api/agent', { text, screen: 'review', mode: 'name_ok', state: S.state }).catch(() => null);
  let name = c && c.action === 'contact' && c.name;
  if (!name) {
    const filler = new Set((S.cfg.name_filler_words || []).map((w) => w.toLowerCase()));
    let w = text.replace(/[.,!?"]/g, ' ').trim().split(/\s+/).filter((x) => x && !filler.has(x.toLowerCase()));
    if (kind === 'no') w = w.slice(1); // "இல்ல, Pravin"
    if (w.length && w.length <= 3 && !/\d/.test(w.join(''))) name = w.join(' ');
  }
  if (!name) return ask(null, 'name_ok', phrase('need_name'));
  S.name = name; $('fName').value = name; $('errName').textContent = ''; renderCard();
  return confirmName();
}
async function fileIt() {
  if (!reviewComplete()) return setMic('idle');
  const body = { state: S.state, fields: { ...S.fields, photo: S.photos[0] || null, photos: S.photos, name: S.name, phone: S.phone, lat: S.lat, lng: S.lng } };
  const out = await api('/api/complaints', body);
  dropDraft(S.draftId); S.draftId = null;
  // Filed: clear the draft so the next complaint starts empty (no epoch bump, the reply below still plays).
  S.fields = null; S.photos = []; S.photo = null; S.lat = null; S.lng = null; $('transcript').textContent = '';
  S.latest = out.record;
  S.mode = 'idle'; S.fails = 0; S.lastQ = null;
  renderLatest();
  go('status');
  forgetDraftScreens();
  if (NAV[NAV.length - 1] !== 'track') NAV.push('track'); // Back from a just-filed complaint goes to the Track list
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
  if (r.none) { S.mode = 'idle'; await say('no_complaint'); return setMic('idle'); }
  const label = pick(S.cfg.status_labels && S.cfg.status_labels[r.status]) || r.status;
  if (r.status === 'Done') { S.mode = 'fixed'; await speak(`${phrase('status_prefix')} ${label}. ${phrase('ask_fixed')}`); S.lastQ = 'ask_fixed'; return listen(); }
  S.mode = 'idle';
  await speak(`${phrase('status_prefix')} ${label}.`);
  setMic('idle');
}
async function onFixed(text) {
  const it = await api('/api/intent', heardBody(text));
  if (it.no) {
    S.latest = await api(`/api/complaints/${S.latest.reference}/reopen`, { reason: text });
    renderLatest(); S.mode = 'idle';
    await say('reopened'); return setMic('idle');
  }
  if (it.yes) { S.latest = await api(`/api/complaints/${S.latest.reference}/resolve`, {}); renderLatest(); S.mode = 'idle'; await say('ok_noted'); return setMic('idle'); }
  return ask('ask_fixed', 'fixed');
}

/* ---------- wiring ---------- */
function resetDraft() {
  S.epoch++;
  stopRec(); hush();
  S.fields = null; S.photo = null; S.photos = []; S.lat = null; S.lng = null; S.fails = 0; S.mode = 'idle'; S.lastQ = null; S.alts = [];
  S.distTries = 0; S.districtSkip = false; S.summary = '';
  S.draftId = null; $('transcript').textContent = ''; clearNotice();
  renderCard(); setMic('idle');
}

$('mic').addEventListener('click', () => { if (S.micState === 'idle') { S.convo = true; S.convoMiss = 0; } startTalking(); });
function startTalking(prefix) {
  if (S.micState === 'listening' && !prefix) {
    if (S.finishRec) { S.finishRec(); return; }
    if (S.stopRecording) { S.stopRecording(false); return; } // Wispr: stop and send what was said
    stopRec(); return setMic('idle');
  }
  if (S.micState === 'speaking') { hush(); setMic('idle'); return; }
  if (S.micState === 'thinking') return;
  const scr = document.body.dataset.screen;
  if (S.mode === 'page_confirm') return listen(prefix); // answering "delete these drafts?"
  if (scr === 'home') { S.mode = 'home'; return listen(prefix); }
  if (S.mode === 'home') S.mode = 'idle';
  if (PAGE_VOICE.includes(scr)) S.mode = scr;
  else if (PAGE_VOICE.includes(S.mode)) S.mode = 'idle';
  if (S.mode === 'idle') {
    if (S.latest && S.fields && S.latest.issue_type === S.fields.issue_type) resetDraft();
    S.greeted = true; S.mode = 'report';
  }
  listen(prefix);
}
$('typedForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = $('typedInput').value.trim();
  if (!v) return;
  $('typedInput').value = '';
  stopRec(); hush();
  if (S.mode === 'idle') { if (S.latest && S.fields && S.latest.issue_type === S.fields.issue_type) resetDraft(); S.mode = 'report'; }
  $('transcript').textContent = joinText($('transcript').textContent, v); // add, never replace
  handle(v, []);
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

// Text that names the state's languages, districts and wake word comes from the state config.
function renderStateText() {
  const names = S.cfg.languages.map((l) => (l.name && l.name !== l.label ? l.name + ' (' + l.label + ')' : l.name || l.label));
  const list = names.length > 1 ? names.slice(0, -1).join(', ') + ', ' + names[names.length - 1] : names[0];
  $('stepNote').textContent = 'Step 1 of 2 · Say “CivicVoice” or tap the mic, and speak in ' + list + ' or a mix. Tap again when you finish';
  districtList();
  const fs = $('fState'); fs.innerHTML = '';
  for (const s of S.states) fs.add(new Option(s.name, s.code));
  fs.value = S.state; fs.disabled = true; fs.title = 'Change the state at the top of the page';
}
async function loadState(code) {
  saveDraft();
  S.state = code;
  S.cfg = await api('/api/config?state=' + encodeURIComponent(code));
  const saved = store.get('cv-lang-' + code);
  S.auto = !S.cfg.languages.some((l) => l.code === saved); // Auto unless a language was picked
  S.lang = S.auto ? S.cfg.default_language : saved;
  S.greeted = false; S.noVoiceWarned = false;
  resetDraft();
  renderLangButtons();
  renderStateText();
  setReply(phrase('greeting'));
  S.latest = await api('/api/complaints/latest');
  renderLatest();
  if (document.body.dataset.screen === 'home') startHomeLine();
  if (document.body.dataset.screen === 'track') { $('findMsg').textContent = ''; S.trackTab = 'all'; loadTrackList(); }
}
$('state').addEventListener('change', (e) => { store.set('cv-state', e.target.value); loadState(e.target.value); });

(async function init() {
  try {
    const me = window.cvAuth ? await cvAuth.ready : null; // sign in first, when Supabase sign-in is on
    if (me && me.phone && !S.phone) S.phone = me.phone; // prefill the contact number they signed in with
    const info = await api('/api/info');
    $('engine').textContent = 'Understanding: ' + info.engine;
    S.stt = (info.stt === 'sarvam' || info.stt === 'wispr') && navigator.mediaDevices ? 'server' : 'browser';
    S.sttFormat = info.stt_format || 'wav';
    S.tts = info.tts || 'browser';
    $('sttBadge').textContent = 'Speech: ' + info.stt_label;
    S.states = info.states;
    // Every state and union territory from LGD; only states the app fully supports can be chosen (the rest say "coming soon").
    const picker = info.picker && info.picker.length ? info.picker : info.states.map((s) => ({ name: s.name, code: s.code, enabled: !s.stub }));
    for (const s of picker) {
      const o = new Option(s.name + (s.enabled ? '' : ' (coming soon)'), s.enabled ? s.code : 'lgd-' + (s.lgd || s.name));
      o.disabled = !s.enabled;
      $('state').add(o);
    }
    const usable = picker.filter((s) => s.enabled).map((s) => s.code);
    const savedState = store.get('cv-state');
    const first = usable.includes(savedState) ? savedState : usable.includes(info.default_state) ? info.default_state : usable[0];
    $('state').value = first;
    await loadState(first);
    if (S.stt === 'browser' && !SR) { showNotice(phrase('no_speech_support')); openTyped(); }
    await restoreScreen();
    if (document.body.dataset.screen === 'home') welcome(); else INTRO.add('home'); // the Home welcome belongs to Home only
    wakeInit();
  } catch (e) {
    showNotice('Could not load the app data: ' + e.message);
  }
})();
if (synth && 'onvoiceschanged' in synth) synth.onvoiceschanged = () => { S.noVoiceWarned = false; };

/* ---------- screens: home, record, review, track, status ---------- */
const SCREENS = ['home', 'record', 'review', 'track', 'status'];
// Every screen change is a browser history entry, so Back (ours or the browser's) returns to where you came from.
function show(name) {
  store.session('cv-screen', name);
  store.session('cv-nav', JSON.stringify(NAV)); // where Back and Discard return to, kept across a refresh
  if (name === 'status' && S.latest && S.latest.reference) store.session('cv-status-ref', S.latest.reference);
  const from = document.body.dataset.screen;
  const drafting = (s) => s === 'record' || s === 'review';
  if (drafting(from) && !drafting(name)) { saveDraft(); stopRec(); hush(); setMic('idle'); }
  // Moving to another page stops whatever is being said at once (and any half-finished spoken step), so the new
  // page starts silent. It explains itself only the first time it is shown after a load (see INTRO).
  if (from && from !== name) {
    hush(); S.epoch++;
    if (S.micState === 'listening' && !drafting(from)) stopRec(); // a tap on another page ends the old listening
    if (S.micState === 'speaking') setMic('idle');
    const bar = $('welcomeBar'); if (bar && name !== 'home') bar.hidden = true;
  }
  // Back from review to record: what is said next is added to the description.
  if (name === 'record' && from === 'review' && S.mode === 'confirm') { stopRec(); S.mode = 'report'; setReply(phrase(S.fields ? 'ready_next' : 'greeting')); setMic('idle'); }
  if (PAGE_VOICE.includes(S.mode) && S.mode !== name) S.mode = 'idle'; // page voice ends when the page changes
  if (PAGE_VOICE.includes(name)) { const pr = name === 'track' ? $('trackReply') : $('statusReply'); if (pr) pr.textContent = ''; }
  for (const s of SCREENS) $('scr-' + s).hidden = s !== name;
  document.body.dataset.screen = name;
  updateStateLock();
  if (name === 'track') loadTrackList();
  if ((name === 'track' || name === 'status') && !INTRO.has(name) && from && from !== name) { INTRO.add(name); setTimeout(() => { if (document.body.dataset.screen === name && S.micState === 'idle') tell(phrase(pageHelpKey(name))); }, 900); }
  // Record page, first visit (e.g. the "Record a complaint" button): say how to describe the complaint, unless the
  // person is already talking or has said the complaint.
  if (name === 'record' && !INTRO.has('record') && S.cfg.phrases.record_intro && from && from !== name) {
    INTRO.add('record');
    setTimeout(() => { if (document.body.dataset.screen === 'record' && S.micState === 'idle' && !$('transcript').textContent.trim()) speak(phrase('record_intro')); }, 900);
  }
  if (name === 'home') startHomeLine(); else stopHomeLine();
  window.scrollTo(0, 0);
}
// Back returns to the screen you came from (a small stack), falling back to the button's own target.
const NAV = [];
function go(name) {
  if (!SCREENS.includes(name)) return;
  const from = document.body.dataset.screen;
  if (from !== name) { if (name === 'home') NAV.length = 0; else NAV.push(from); }
  show(name);
}
function complaintInProgress() {
  return Boolean($('transcript').textContent.trim() || (S.photos && S.photos.length));
}
function goBack(fallback) {
  let to = NAV.pop();
  while (to === document.body.dataset.screen) to = NAV.pop();
  show(to || fallback || 'home');
}
// After filing, the record and review steps are finished: Back from the status skips them.
function forgetDraftScreens() { for (let i = NAV.length - 1; i >= 0; i--) if (NAV[i] === 'record' || NAV[i] === 'review') NAV.splice(i, 1); }
document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => go(b.dataset.go)));
document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => goBack(b.dataset.back)));

/* ---------- drafts: started but not submitted, kept on this device ---------- */
const DRAFTS = 'cv-drafts';
function drafts() { try { return JSON.parse(store.get(DRAFTS) || '[]'); } catch (e) { return []; } }
function saveDrafts(list) { store.set(DRAFTS, JSON.stringify(list.slice(0, 20))); }
function saveDraft() {
  if (!S.cfg) return;
  const text = $('transcript').textContent.trim();
  if (!S.fields && !text) return;
  if (!S.draftId) S.draftId = 'D' + Date.now().toString(36);
  const d = { id: S.draftId, state: S.state, at: new Date().toISOString(), text, fields: S.fields, name: S.name, phone: S.phone };
  saveDrafts([d, ...drafts().filter((x) => x.id !== d.id)]);
}
function dropDraft(id) { if (id) saveDrafts(drafts().filter((x) => x.id !== id)); }
function openDraft(d) {
  resetDraft();
  S.draftId = d.id; S.fields = d.fields; S.name = d.name || ''; S.phone = d.phone || '';
  $('transcript').textContent = d.text || '';
  renderCard();
  if (S.fields) { go('review'); S.mode = 'confirm'; setReply(phrase('confirm')); } else { S.mode = 'report'; go('record'); }
}
window.addEventListener('pagehide', () => { saveDraft(); store.session('cv-draft', S.draftId || ''); });
// Refreshing Record or Check and submit with something already said or typed asks first.
// (Browsers show their own wording for this question; pages cannot change it.)
window.addEventListener('beforeunload', (e) => {
  const s = document.body.dataset.screen;
  if ((s === 'record' || s === 'review') && (S.fields || saidText())) { e.preventDefault(); e.returnValue = ''; }
});
// After a refresh, open the same page again (Track, a complaint's status, or the saved draft).
async function restoreScreen() {
  const last = store.session('cv-screen');
  let saved = [];
  try { saved = JSON.parse(store.session('cv-nav') || '[]').filter((s) => SCREENS.includes(s)); } catch (e) { saved = []; }
  const keepNav = () => { NAV.splice(0, NAV.length, ...saved); store.session('cv-nav', JSON.stringify(NAV)); };
  if (last === 'track') { show('track'); return keepNav(); }
  if (last === 'status') {
    const ref = store.session('cv-status-ref');
    let all = [];
    try { all = await api('/api/complaints'); } catch (e) { /* stay on home */ }
    const r = Array.isArray(all) && all.find((x) => x.reference === ref && x.state === S.state);
    if (r) { S.latest = r; renderLatest(); show('status'); keepNav(); }
    return;
  }
  if (last === 'record' || last === 'review') {
    const d = drafts().find((x) => x.id === store.session('cv-draft'));
    if (d) { openDraft(d); return keepNav(); }
    // Nothing was said or typed yet: a refresh starts fresh on Home (with the Home welcome).
    return;
  }
}
$('submitBtn').addEventListener('click', () => {
  if (!S.fields) { go('record'); return; }
  if (!reviewComplete()) return;
  stopRec(); hush();
  fileIt();
});
$('cancelBtn').addEventListener('click', () => { dropDraft(S.draftId); resetDraft(); forgetDraftScreens(); goBack('home'); });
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

// Track list: tabs (All, Drafts, Open, Closed); All shows drafts first, then open, then closed, newest first in each.
const TABS = [['all', 'All'], ['draft', 'Drafts'], ['open', 'Open'], ['closed', 'Closed']];
const groupOf = (r) => (r.draft ? 0 : r.status === 'Closed' ? 2 : 1);
async function loadTrackList() {
  let all = [];
  try { all = await api('/api/complaints'); } catch (e) { all = []; }
  if (!Array.isArray(all)) all = [];
  all = all.filter((r) => r.state === S.state); // only complaints filed in the chosen state
  const ds = drafts().filter((d) => d.state === S.state).map((d) => ({ draft: d, created_at: d.at }));
  const items = [...ds, ...all].sort((a, b) => groupOf(a) - groupOf(b) || String(b.created_at).localeCompare(String(a.created_at)));
  const count = { all: items.length, draft: ds.length, open: all.filter((r) => r.status !== 'Closed').length, closed: all.filter((r) => r.status === 'Closed').length };
  const stats = $('trackStats'); stats.innerHTML = '';
  for (const [key, label] of [['all', 'Total'], ['open', 'Open'], ['closed', 'Closed'], ['draft', 'Drafts']]) {
    const d = document.createElement('div'); d.className = 'stat stat-' + key;
    const n = document.createElement('b'); n.textContent = count[key];
    const l = document.createElement('span'); l.textContent = label;
    d.append(n, l); stats.appendChild(d);
  }
  const tabs = $('trackTabs'); tabs.innerHTML = '';
  for (const [key, label] of TABS) {
    const t = document.createElement('button');
    t.type = 'button'; t.className = 'tab'; t.setAttribute('role', 'tab');
    t.setAttribute('aria-selected', String(S.trackTab === key));
    t.textContent = label + ' ';
    const c = document.createElement('span'); c.className = 'tab-count'; c.textContent = count[key]; t.appendChild(c);
    t.addEventListener('click', () => { S.trackTab = key; loadTrackList(); });
    tabs.appendChild(t);
  }
  const show = items.filter((r) => S.trackTab === 'all' || (S.trackTab === 'draft' ? r.draft : !r.draft && (S.trackTab === 'closed') === (r.status === 'Closed')));
  const ul = $('trackList'); ul.innerHTML = '';
  if (!show.length) {
    const li = document.createElement('li'); li.className = 'empty';
    li.textContent = S.trackTab === 'draft' ? 'No drafts. A complaint you start but do not submit is kept here.' : 'Nothing here yet. Record a complaint and it will show here.';
    ul.appendChild(li);
  }
  for (const r of show) {
    const d = r.draft;
    const f = d ? d.fields || {} : r;
    const def = S.cfg.issue_types[f.issue_type];
    const li = document.createElement('li');
    const b = document.createElement('button'); b.type = 'button';
    b.className = 'tcard ' + (d ? 'is-draft' : 'st-' + String(r.status).toLowerCase().replace(/\s+/g, '-'));
    const top = document.createElement('span'); top.className = 't-top';
    const ref = document.createElement('span'); ref.className = 't-ref'; ref.textContent = d ? 'Draft' : r.reference;
    const chip = document.createElement('span'); chip.className = 'chip';
    chip.textContent = d ? 'Not submitted' : pick(S.cfg.status_labels && S.cfg.status_labels[r.status]) || r.status;
    top.append(ref, chip);
    const what = document.createElement('span'); what.className = 't-what';
    what.textContent = (def && f.issue_type !== 'other' ? pick(def.label) : d ? (d.text || '').slice(0, 60) || 'Draft' : 'Complaint') + (f.landmark ? ', ' + cap(f.landmark) : '');
    const where = document.createElement('span'); where.className = 't-where'; where.textContent = f.district || '';
    const date = document.createElement('span'); date.className = 't-date';
    date.textContent = (d ? 'Saved ' : 'Filed ') + new Date(r.created_at).toLocaleDateString();
    b.append(top, what, where, date);
    if (!d && FLOW.includes(r.status)) {
      const bar = document.createElement('span'); bar.className = 't-progress';
      bar.style.setProperty('--p', ((FLOW.indexOf(r.status) + (r.status === 'Closed' ? 1 : 0.5)) / FLOW.length * 100).toFixed(0) + '%');
      b.appendChild(bar);
    }
    b.addEventListener('click', () => (d ? openDraft(d) : openStatus(r)));
    li.appendChild(b);
    if (d) {
      li.className = 'has-del';
      const del = document.createElement('button');
      del.type = 'button'; del.className = 'draft-del'; del.title = 'Delete this draft'; del.setAttribute('aria-label', 'Delete this draft');
      del.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M9 3h6l1 2h4v2H4V5h4l1-2Zm-3 6h12l-1 12H7L6 9Zm4 2v8h1.5v-8H10Zm3.5 0v8H15v-8h-1.5Z"/></svg>';
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!window.confirm('Delete this draft? It cannot be brought back.')) return;
        dropDraft(d.id); loadTrackList();
      });
      li.appendChild(del);
    }
    ul.appendChild(li);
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
  const stateName = (code) => (S.states.find((s) => s.code === code) || {}).name || code;
  if (r && r.state !== S.state) msg.textContent = want + ' was filed in ' + stateName(r.state) + '. Change the state at the top to see it.';
  else if (r) openStatus(r); else msg.textContent = 'No complaint with number ' + want + '. Check the number and try again.';
});

/* ---------- Auto language, Next, Clear, editable review form ---------- */
// Auto: listen with the state's main language (handles mixed speech), reply in the script the person used.
function autoPickLang(text) {
  const latin = (text.match(/[a-z]/gi) || []).length;
  const other = (text.match(/[^\x00-\x7F]/g) || []).length;
  const en = S.cfg.languages.find((l) => l.code.startsWith('en'));
  const indic = /[\u0900-\u0DFF]/.test(text);
  S.lang = !indic && latin > other && en ? en.code : S.cfg.default_language;
}
function saidText() { return ($('typedInput').value.trim() || $('transcript').textContent.trim()); }
function updateNext() { $('toReview').disabled = !(S.fields || saidText()); updateStateLock(); }
// The state can change only on Home, Track, and an empty Record page. Once anything is said or typed,
// and on Check and submit and Complaint status, it stays fixed (Clear on Record unlocks it).
function stateLockReason() {
  const s = document.body.dataset.screen;
  if (s === 'status') return 'Go back to Track your complaints to change the state.';
  if (s === 'review') return 'The state is fixed while you check and submit this complaint.';
  if (s === 'record' && (S.fields || saidText() || S.micState !== 'idle')) return 'The state is fixed once you start a complaint. Tap Clear to change it.';
  return '';
}
function updateStateLock() {
  const why = stateLockReason(), sel = $('state');
  sel.disabled = !!why;
  sel.title = why || 'Choose your state';
  sel.closest('.state-pick').classList.toggle('locked', !!why);
}
$('typedInput').addEventListener('input', updateNext);
$('toReview').addEventListener('click', async () => {
  stopRec(); hush();
  const typed = $('typedInput').value.trim();
  if (typed) { $('transcript').textContent = joinText($('transcript').textContent, typed); $('typedInput').value = ''; }
  const text = (typed || !S.fields) && $('transcript').textContent.trim();
  if (text) {
    if (S.auto) autoPickLang(text);
    S.alts = [];
    const r = await api('/api/extract', heardBody(text));
    const prev = S.fields, f = r.fields;
    if (prev) {
      if (f.issue_type === 'other') f.issue_type = prev.issue_type;
      if (!f.landmark && prev.landmark) { f.landmark = prev.landmark; f.location_text = prev.location_text; }
      if (prev.urgency === 'high') { f.urgency = 'high'; f.safety_flag = true; }
    }
    f.district = f.district || (prev && prev.district) || findDistrict(text);
    S.fields = f;
  }
  if (S.fields) readBack();
});
$('clearBtn').addEventListener('click', () => {
  dropDraft(S.draftId);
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
$('fDistrict').addEventListener('input', (e) => {
  if (!S.fields) return;
  const v = e.target.value.trim();
  const hit = (S.cfg.districts || []).find((d) => same(d.en, v) || same(d.ta, v));
  S.fields.district = hit ? hit.en : v || null;
  $('errDistrict').textContent = '';
  renderSafety();
});
// A missing field is asked for, never guessed.
function reviewComplete() {
  const f = S.fields;
  let ok = true;
  if (!f || f.issue_type === 'other') { $('errIssue').textContent = 'Please choose the problem.'; ok = false; }
  if (!f || (!f.landmark && f.lat == null)) { $('errWhere').textContent = 'Please say or type where it is.'; ok = false; }
  if (!f || !f.district) { $('errDistrict').textContent = 'Please choose the district.'; ok = false; }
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
$('fixedYes').addEventListener('click', async () => { S.latest = await api(`/api/complaints/${S.latest.reference}/resolve`, {}); renderLatest(); $('fixedMsg').textContent = phrase('ok_noted'); });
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

/* ---------- wake word: say "CivicVoice", then the problem (browser speech) ---------- */
// The page asks for the microphone when it opens. Nothing is captured until the wake word is heard;
// what follows it is treated exactly like speech after tapping the mic.
function wakeRegex() {
  const words = (S.cfg && S.cfg.wake_words) || ['civicvoice', 'civic voice'];
  return new RegExp(words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*')).join('|'), 'iu');
}
function wakeUI(state) {
  const text = { off: 'Turn on voice', waiting: 'Say “CivicVoice”', heard: 'Listening…', busy: 'Voice on', blocked: 'Microphone blocked', none: 'Wake word not supported here' };
  const tip = {
    off: 'Tap to let CivicVoice wait for the words “CivicVoice”.',
    waiting: 'Waiting for “CivicVoice”. While it waits, your browser’s speech service hears the microphone. Tap to turn off.',
    heard: 'Heard “CivicVoice”. Say the problem.', busy: 'Voice is on. Tap to turn off.',
    blocked: 'The microphone is blocked. Allow it in the browser’s site settings, then tap here.',
    none: 'This browser has no speech recognition. Tap the mic or type instead.',
  };
  const b = $('wakeBtn');
  b.className = 'wake ' + state; b.title = tip[state]; b.setAttribute('aria-label', tip[state]);
  $('wakeText').textContent = text[state];
}
async function wakeInit() {
  if (!SR) { wakeUI('none'); return; }
  // Always on when a page opens: people should not have to find a button to make "CivicVoice" work.
  // (The button still turns it off for this visit.) If the browser wants a tap first, the first tap turns it on.
  await wakeEnable();
  if (!wake.on) {
    const retry = (e) => { if (e.target.closest && e.target.closest('#wakeBtn')) return; document.removeEventListener('pointerdown', retry, true); if (!wake.on) wakeEnable(); };
    document.addEventListener('pointerdown', retry, true);
  }
}
async function wakeEnable() {
  if (!SR) return wakeUI('none');
  try {
    // Ask for the microphone once, like a location prompt. This only checks permission; nothing is kept.
    const st = await navigator.mediaDevices.getUserMedia({ audio: true });
    st.getTracks().forEach((t) => t.stop());
  } catch (e) { wake.on = false; return wakeUI('blocked'); }
  wake.on = true; wake.fails = 0; store.set('cv-wake', 'on');
  if (S.stt === 'server' && window.cvPreroll) cvPreroll.start(); // keep the last seconds of sound (see preroll.js)
  wakeSync();
}
function wakeDisable() { wake.on = false; store.set('cv-wake', 'off'); wakeStop(); wakeUI('off'); if (window.cvPreroll) cvPreroll.stop(); }
$('wakeBtn').addEventListener('click', () => (wake.on ? wakeDisable() : wakeEnable()));
function wakeStop() {
  clearTimeout(wake.timer); clearTimeout(wake.wait);
  const r = wake.rec; wake.rec = null;
  if (r) { try { r.abort(); } catch (e) { /* ignore */ } }
}
// Called on every mic state change: wait for the wake word only while the mic is otherwise free.
function wakeSync() {
  if (!wake.on || wake.firing) return;
  clearTimeout(wake.timer);
  const free = S.cfg && S.micState === 'idle' && !S.rec && !S.stopRecording && !document.hidden;
  if (!free) {
    if (wake.rec) wakeStop();
    wakeUI(S.micState === 'listening' ? 'heard' : 'busy');
    return;
  }
  if (!wake.rec) wake.timer = setTimeout(wakeStart, 400);
}
// "CivicVoice" is an English brand word, so the wake listener uses the config's wake_language (English),
// which hears it far more reliably than the Tamil or Kannada recogniser. Close spellings also count.
function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
// Sound-alike check for the wake word: what an English listener writes for "CivicVoice" said with any accent
// ("sivik vois", "civics wise", "civil boys"). Two words are needed, so a place like "Sivakasi" does not count.
function soundKey(s) {
  return String(s).toLowerCase().replace(/[^a-z]/g, '').replace(/ck/g, 'k').replace(/ph/g, 'f').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k')
    .replace(/[zx]/g, 's').replace(/[wb]/g, 'v').replace(/[aeiouyh]/g, '').replace(/(.)\1+/g, '$1');
}
function keyDist(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
function soundsLikeWake(first, second) {
  const a = soundKey(first), b = soundKey(second);
  return a.length >= 2 && a.length <= 4 && keyDist(a, 'svk') <= 1 && /^s/.test(a) && (b === 'vs' || b === 'ks' || b === 'vls');
}
function wakeMatch(t) {
  const m = wakeRegex().exec(t);
  if (m) return { start: m.index, end: m.index + m[0].length };
  const words = [...String(t).matchAll(/[\p{L}\p{M}]+/gu)];
  for (let i = 0; i + 1 < words.length; i++) {
    if (soundsLikeWake(words[i][0], words[i + 1][0])) return { start: words[i].index, end: words[i + 1].index + words[i + 1][0].length };
  }
  for (let i = 0; i < words.length; i++) {
    for (let n = 1; n <= 3 && i + n <= words.length; n++) {
      const joined = words.slice(i, i + n).map((w) => w[0].toLowerCase()).join('');
      if (joined.length >= 8 && joined.length <= 12 && editDistance(joined, 'civicvoice') <= 2) {
        const last = words[i + n - 1];
        return { start: words[i].index, end: last.index + last[0].length };
      }
    }
  }
  return null;
}
const wakeDebug = /[?&]wakedebug/.test(location.search);
function wakeLog(text, hit) {
  wake.last = text;
  if (!wakeDebug) return;
  let box = $('wakeDebugBox');
  if (!box) { box = document.createElement('div'); box.id = 'wakeDebugBox'; box.className = 'wake-debug'; document.body.appendChild(box); }
  box.textContent = (hit ? 'WAKE ✓ ' : 'heard: ') + text;
}
function wakeStart() {
  if (!wake.on || wake.rec || wake.firing || S.micState !== 'idle' || S.rec || document.hidden) return;
  const r = new SR();
  wake.rec = r;
  r.lang = S.cfg.wake_language || 'en-IN'; r.continuous = true; r.interimResults = true; r.maxAlternatives = 5;
  r.onstart = () => { if (wake.rec === r) { wake.fails = 0; wakeUI('waiting'); } };
  r.onresult = (e) => {
    if (wake.rec !== r) return;
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i];
      let t = res[0].transcript, m = null;
      for (let j = 0; j < res.length && !m; j++) { m = wakeMatch(res[j].transcript); if (m) t = res[j].transcript; }
      wakeLog(t, !!m);
      if (!m) continue;
      if (S.spokeAt && Date.now() - S.spokeAt < 1500) continue; // our own voice (the welcome says "CivicVoice")
      if (!wake.firing) { wake.firing = true; wakeUI('heard'); chime(); }
      wake.rest = t.slice(m.end).replace(/^[\s,.!?।]+/u, '');
      clearTimeout(wake.wait);
      // Take the words said together with the wake word once they are final (or after a short wait).
      if (res.isFinal) return wakeGo();
      wake.wait = setTimeout(wakeGo, 1200);
      break;
    }
  };
  r.onerror = (e) => {
    if (wake.rec !== r) return;
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { wake.on = false; wakeStop(); wakeUI('blocked'); }
    else if (e.error !== 'no-speech' && e.error !== 'aborted') wake.fails++;
  };
  r.onend = () => {
    if (wake.rec !== r) return;
    wake.rec = null;
    if (wake.firing) return wakeGo();
    // The browser ends listening sessions every so often: start again (slower after errors).
    wake.timer = setTimeout(wakeSync, wake.fails ? Math.min(10000, 1000 * wake.fails) : 250);
  };
  try { r.start(); } catch (e) { wake.rec = null; wake.timer = setTimeout(wakeSync, 1000); }
}
function wakeGo() {
  if (!wake.firing) return;
  // Words after the wake word are kept only when the person speaks English: the English wake listener
  // cannot write Tamil or Kannada correctly. Otherwise the main listener (in the chosen language) takes over.
  const english = !S.auto && String(S.lang).startsWith('en');
  const rest = english ? wake.rest.trim() : '';
  // Kept talking after "CivicVoice"? Take the last 4 seconds of sound too, so the whole sentence is heard.
  // Always keep the last few seconds: words said in the same breath as "CivicVoice" are not lost (the wake word is cut out later).
  if (S.stt === 'server' && window.cvPreroll && cvPreroll.on) S.preroll = cvPreroll.take(wake.rest.replace(/[^\p{L}\p{N}]/gu, '').length > 1 ? 4 : 3);
  wake.rest = '';
  wakeStop();
  // Every page, Home included, handles the words itself: on Home the sentence decides (record, track, agent…).
  S.convo = true; S.convoMiss = 0;
  setTimeout(() => { wake.firing = false; startTalking(rest || undefined); }, 250);
}
// A short two-note sound so the person knows to start speaking (plays once the page has had a tap).
let audioCtx = null;
function chime() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    [660, 990].forEach((f, i) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t0 = audioCtx.currentTime + i * 0.12;
      o.frequency.value = f; g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.15, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);
      o.connect(g); g.connect(audioCtx.destination); o.start(t0); o.stop(t0 + 0.12);
    });
  } catch (e) { /* no sound available: the pill still shows "Listening…" */ }
}
// Safety net: if anything left the wake listener stopped while the mic is free, start it again.
setInterval(() => { if (wake.on && !wake.rec && !wake.firing) wakeSync(); }, 3000);
document.addEventListener('visibilitychange', () => (document.hidden ? wakeStop() : wakeSync()));

/* ---------- voice on the Track and Status pages (stays on the page) ---------- */
const hasWord = (text, words) => (words || []).some((w) => new RegExp('(^|[^\\p{L}])' + w.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^\\p{L}])', 'u').test(text.toLowerCase()));
// What the Track page shows, for the page AI: tab, counts, and the drafts in the order they are listed.
function myDrafts() { return drafts().filter((d) => d.state === S.state).sort((a, b) => String(b.at).localeCompare(String(a.at))); }
function draftName(d) {
  const f = d.fields || {}, def = f.issue_type && S.cfg.issue_types[f.issue_type];
  return [def && f.issue_type !== 'other' ? pick(def.label) : '', f.landmark || ''].filter(Boolean).join(', ') || String(d.text || '').slice(0, 40);
}
function trackInfo() { const ds = myDrafts(); return { tab: S.trackTab, drafts: ds.length, draft_list: ds.slice(0, 6).map(draftName) }; }
async function doTrackAction(r) {
  const ds = myDrafts();
  switch (r && r.action) {
    case 'show_tab': S.trackTab = r.tab; await loadTrackList(); await tell(phrase('track_tab') + ' ' + (phrase('tab_' + r.tab) || r.tab)); return true;
    case 'open': {
      const list = await api('/api/complaints').catch(() => []);
      const hit = (Array.isArray(list) ? list : []).find((c) => c.reference === r.ref);
      if (!hit) { await tell(r.ref + ': ' + phrase('track_not_found')); return true; }
      S.pending = { type: 'open', item: hit }; // say back what was understood, open only on "yes"
      ask(null, 'page_confirm', phrase('confirm_open').replace('{x}', hit.reference + ', ' + (pick((S.cfg.issue_types[hit.issue_type] || {}).label) || ''))); return true;
    }
    case 'open_draft': { const d = ds[r.position - 1]; if (!d) return false; await tell(phrase('opening_draft')); openDraft(d); return true; }
    case 'open_item': { // the Nth card in the list on screen
      const cards = [...$('trackList').querySelectorAll('button.tcard')];
      const c = r.position === 'last' ? cards[cards.length - 1] : cards[r.position - 1];
      if (!c) { await tell(phrase('track_not_found')); return true; }
      const label = [c.querySelector('.t-ref'), c.querySelector('.t-what')].filter(Boolean).map((e) => e.textContent.trim()).join(', ');
      S.pending = { type: 'click', el: c };
      ask(null, 'page_confirm', phrase('confirm_open').replace('{x}', label)); return true;
    }
    case 'delete_drafts':
      if (!ds.length) { await tell(phrase('no_drafts')); return true; }
      S.pending = { type: 'delete_drafts', ids: ds.map((d) => d.id) };
      ask(null, 'page_confirm', phrase('confirm_delete_drafts').replace('{n}', ds.length)); return true;
    case 'delete_draft': {
      const d = r.position === 'last' ? ds[ds.length - 1] : ds[r.position - 1];
      if (!d) { await tell(phrase('no_drafts')); return true; }
      S.pending = { type: 'delete_draft', ids: [d.id] };
      ask(null, 'page_confirm', phrase('confirm_delete_draft').replace('{d}', draftName(d))); return true;
    }
    case 'record': case 'home': case 'help': return doNav(r);
    default: return false;
  }
}
// "Yes / no" to a question asked by the page AI (for now: deleting drafts).
async function onPageConfirm(text) {
  const job = S.pending; S.pending = null;
  const kind = (await api('/api/answer', { text, state: S.state }).catch(() => ({}))).kind;
  // "ஆமா பண்ணிடு / delete பண்ணு / do it" (even half-heard) is a yes; a clear "no / வேண்டாம்" always wins.
  const yes = kind === 'yes' || (kind !== 'no' && hasWord(text, S.cfg.confirm_do_words));
  if (job && (job.type === 'open' || job.type === 'click')) {
    const scr = document.body.dataset.screen; S.mode = scr === 'home' ? 'home' : PAGE_VOICE.includes(scr) ? scr : 'idle';
    if (!yes) return tell(phrase('not_opened'));
    if (job.type === 'open') openStatus(job.item); else job.el.click();
    return;
  }
  if (job && yes) {
    saveDrafts(drafts().filter((d) => !job.ids.includes(d.id)));
    if (job.ids.includes(S.draftId)) S.draftId = null;
    await loadTrackList();
    S.mode = 'track';
    return tell(job.type === 'delete_drafts' ? phrase('drafts_deleted').replace('{n}', job.ids.length) : phrase('draft_deleted'));
  }
  S.mode = 'track';
  return tell(phrase('kept'));
}
async function onTrackVoice(text) {
  S.mode = 'track';
  const p = await api('/api/page', { text, screen: 'track', state: S.state, info: trackInfo() }).catch(() => null);
  if (p && p.action !== 'none' && (await doTrackAction(p))) return setMic(S.micState === 'listening' ? 'listening' : 'idle');
  const num = text.match(/(?:cv|c\.v\.|சிவி|ಸಿವಿ)?\s*[-–]?\s*(\d{1,4})(?!\d)/iu);
  if (num) {
    const want = 'CV-' + num[1].padStart(4, '0');
    $('findInput').value = want;
    S.trackTab = 'all';
    await loadTrackList();
    const card = [...document.querySelectorAll('.tcard')].find((b) => b.querySelector('.t-ref') && b.querySelector('.t-ref').textContent === want);
    document.querySelectorAll('.tcard.hit').forEach((b) => b.classList.remove('hit'));
    if (!card) { await tell(want + ': ' + phrase('track_not_found')); return setMic('idle'); }
    card.classList.add('hit'); card.scrollIntoView({ block: 'center', behavior: 'smooth' }); card.focus({ preventScroll: true });
    await tell(want + '. ' + phrase('track_found'));
    return setMic('idle');
  }
  // Closed is checked before Open, so "open my closed complaints" shows Closed. Tamil-script forms count too.
  const norm = String(text).toLowerCase().normalize('NFC').replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ');
  // English words match whole ("closed"); Tamil words may carry a suffix ("முடிந்தவை", "க்ளோஸ்டு").
  const said = (w) => (/^[\x00-\x7F]+$/.test(w) ? hasWord(norm, [w]) : norm.includes(w.toLowerCase()));
  const tab = ['draft', 'closed', 'open', 'all'].find((key) => ((S.cfg.track_words || {})[key] || []).some(said));
  if (tab) {
    S.trackTab = tab; await loadTrackList();
    await tell(phrase('track_tab') + ' ' + (phrase('tab_' + tab) || TABS.find((x) => x[0] === tab)[1]));
    return setMic('idle');
  }
  if (hasWord(text, S.cfg.go_words)) { await tell(phrase('which_page')); return setMic('idle'); }
  await tell(phrase('not_relevant') + ' ' + helpOrHint('track'));
  return setMic('idle');
}
// While the "Why is it not fixed?" form is open, a sentence is a command (submit, photo, cancel, close) or the reason.
// The reason is read back for a yes, so a misheard sentence is never filed silently.
async function onReopenVoice(text) {
  const r = S.latest, said = String(text || '').trim();
  const has = (key) => hasWord(said, S.cfg[key] || []);
  if (has('reopen_words') === false && has('close_words')) { // "close பண்ணு / சரியாயிடுச்சு": it is fixed after all
    $('reopenCancel').click();
    S.latest = await api(`/api/complaints/${r.reference}/resolve`, {}).catch(() => S.latest); renderLatest();
    await say('ok_noted'); return setMic('idle');
  }
  if (has('cancel_words')) { $('reopenCancel').click(); await tell(phrase('reopen_cancelled')); return setMic('idle'); }
  if (hasWord(said, (S.cfg.nav_words || {}).photo || [])) return doNav({ action: 'photo' });
  if (has('resubmit_words')) {
    if (!$('reopenReason').value.trim()) { await tell(phrase('reopen_need_reason')); return setMic('idle'); }
    $('reopenForm').requestSubmit(); await tell(phrase('reopen_filed')); return setMic('idle');
  }
  $('reopenReason').value = said; // the latest sentence is the reason (replaces, never piles up)
  return ask(null, 'status', phrase('reopen_reason_check').replace('{r}', said));
}
async function onStatusVoice(text) {
  S.mode = 'status';
  const r = S.latest;
  if (r && !r.none && $('reopenForm') && !$('reopenForm').hidden) return onReopenVoice(text);
  if (!r || r.none) { await tell(phrase('no_complaint')); return setMic('idle'); }
  const it = await api('/api/intent', heardBody(text));
  // Whole sentences: "close பண்ணல, திருப்பி open பண்ணு, issue முடியல" means reopen (reopen words win over close words).
  const reopenSaid = hasWord(text, S.cfg.reopen_words), closeSaid = hasWord(text, S.cfg.close_words);
  if (reopenSaid) { it.no = true; it.yes = false; } else if (closeSaid) it.yes = true;
  const label = pick(S.cfg.status_labels && S.cfg.status_labels[r.status]) || r.status;
  if ((it.yes || it.no) && r.status !== 'Done') { await speak(phrase('status_prefix') + ' ' + label + '. ' + phrase('status_not_done')); return setMic('idle'); }
  if (it.yes) { S.latest = await api(`/api/complaints/${r.reference}/resolve`, {}); renderLatest(); await say('ok_noted'); return setMic('idle'); }
  if (it.no) {
    if ((r.reopen_count || 0) >= (S.cfg.max_reopens || 1)) { await say('reopen_used'); return setMic('idle'); }
    $('fixedNo').click();
    $('reopenReason').value = text;
    await tell(phrase('reopen_spoken'));
    return setMic('idle');
  }
  if (it.status) {
    await speak(phrase('status_prefix') + ' ' + label + '.' + (r.status === 'Done' ? ' ' + phrase('ask_fixed') : ''));
    return setMic('idle');
  }
  const p = await api('/api/page', { text, screen: 'status', state: S.state, info: { ref: r.reference, status: r.status } }).catch(() => null);
  if (p && p.action !== 'none') {
    if (p.action === 'read_status') { await speak(phrase('status_prefix') + ' ' + label + '.' + (r.status === 'Done' ? ' ' + phrase('ask_fixed') : '')); return setMic('idle'); }
    if (p.action === 'fixed' && r.status === 'Done') { S.latest = await api(`/api/complaints/${r.reference}/resolve`, {}); renderLatest(); await say('ok_noted'); return setMic('idle'); }
    if (p.action === 'not_fixed' && r.status === 'Done') { if ((r.reopen_count || 0) >= (S.cfg.max_reopens || 1)) { await say('reopen_used'); return setMic('idle'); } $('fixedNo').click(); $('reopenReason').value = text; setReply(phrase('reopen_prefilled')); return setMic('idle'); }
    if ((p.action === 'fixed' || p.action === 'not_fixed') && r.status !== 'Done') { await speak(phrase('status_prefix') + ' ' + label + '. ' + phrase('status_not_done')); return setMic('idle'); }
    if (await doNav(p)) return;
  }
  if (hasWord(text, S.cfg.go_words)) { await tell(phrase('which_page')); return setMic('idle'); }
  await tell(phrase('not_relevant') + ' ' + helpOrHint('status'));
  return setMic('idle');
}
// Say a line on the Track or Status page: shown, and spoken with the Sarvam voice.
async function tell(line) {
  if (S.tts === 'sarvam' && !S.ttsDown) return speak(line);
  setReply(line);
}
