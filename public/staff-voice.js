'use strict';
// Voice on the Agent page (engineers and the Chief Engineer). Say "CivicVoice", then a command, or tap a mic.
// Browser speech for listening and speaking; the server (/api/staff/command) understands the command
// with rules, and with the optional AI model when one is set. Uses the page's own functions from staff.js.
(function () {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const synth = window.speechSynthesis;
  const V = { on: false, rec: null, busy: false, wait: 400, fails: 0 };
  const pill = $('wakeBtn');

  /* ---------- pill ---------- */
  function ui(state) {
    const text = { off: 'Turn on voice', waiting: 'Say “CivicVoice”', heard: 'Listening…', busy: 'Voice on', blocked: 'Microphone blocked', none: 'Voice not supported here' };
    const tip = {
      off: 'Tap to let CivicVoice wait for the words “CivicVoice”.',
      waiting: 'Waiting for “CivicVoice”. Then say a command, for example “open CV 8”, “start work” or “mark done”. Tap to turn off.',
      heard: 'Heard “CivicVoice”. Say a command.', busy: 'Voice is on. Tap to turn off.',
      blocked: 'The microphone is blocked. Allow it in the browser’s site settings, then tap here.',
      none: 'This browser has no speech recognition. Use the buttons instead.',
    };
    pill.className = 'wake ' + state; pill.title = tip[state]; pill.setAttribute('aria-label', tip[state]);
    $('wakeText').textContent = text[state];
  }
  function reply(msg) {
    const box = $('voiceReply');
    box.textContent = msg; box.hidden = false;
    clearTimeout(reply.t); reply.t = setTimeout(() => { box.hidden = true; }, 9000);
  }
  // Speaking: ONE voice at a time. A new line stops the one playing (it never resumes or replays it), the same
  // line is not said twice within a few seconds, and the browser voice is used only if the server voice failed.
  // Tamil by default (Tanglish where natural); English only after "English-ல பேசு" / "speak in English".
  let serverVoice = false, serverStt = false;
  V.lang = localStorage.getItem('cv-staff-lang') === 'en' ? 'en' : 'ta';
  V.seq = 0; V.cur = null; V.last = { text: '', at: 0 };
  const P = (key, vars) => {
    const o = (S.cfg && S.cfg.staff_phrases && S.cfg.staff_phrases[key]) || {};
    let s = o[V.lang] || o.en || key;
    for (const [k, v] of Object.entries(vars || {})) s = s.split('{' + k + '}').join(v);
    return s;
  };
  function stopVoice() {
    V.seq++;
    const c = V.cur; V.cur = null;
    if (c) { c.a.pause(); c.end(); }
    if (synth) synth.cancel();
  }
  function speak(msg) {
    reply(msg);
    if (msg === V.last.text && Date.now() - V.last.at < 3000) return Promise.resolve(); // just said: no echo
    stopVoice();
    V.last = { text: msg, at: Date.now() };
    if (!serverVoice) return speakBrowser(msg);
    return speakServer(msg).catch((e) => (e && e.name === 'NotAllowedError' ? 'blocked' : e && e.server ? speakBrowser(msg) : undefined));
  }
  function speakServer(msg) {
    const my = V.seq;
    const fail = (why) => Object.assign(new Error(why), { server: true });
    return fetch('/api/speak', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: msg, lang: V.lang === 'en' ? 'en-IN' : 'ta-IN', state: S.cfg && S.cfg.state_code }) })
      .then((r) => (r.ok ? r.json() : Promise.reject(fail('voice ' + r.status))), () => Promise.reject(fail('network')))
      .then((out) => new Promise((done, reject) => {
        if (my !== V.seq) return done(); // a newer line was asked for while this one loaded: drop it
        const a = new Audio('data:' + out.mime + ';base64,' + out.audio);
        let fin = false;
        const end = () => { if (fin) return; fin = true; if (V.cur && V.cur.a === a) V.cur = null; V.busy = false; V.spokeAt = Date.now(); done(); setTimeout(resume, 700); };
        V.cur = { a, end };
        V.busy = true; stopWake();
        a.onended = end;
        a.onerror = () => { if (fin) return; fin = true; V.cur = null; V.busy = false; reject(fail('audio')); };
        a.play().then(() => watchBargeIn(a), (e) => { if (fin) return; fin = true; V.cur = null; V.busy = false; resume(); reject(e); });
      }));
  }
  // Barge-in: talking over the reply stops it at once and records what is being said (first words included).
  // Same rule as the citizen app: clearly louder than our own voice coming back, for about half a second.
  function watchBargeIn(a) {
    if (!serverStt || !window.cvPreroll || !cvPreroll.watch) return;
    if (!cvPreroll.on) cvPreroll.start();
    let echo = null, loud = 0, blocks = 0;
    const off = cvPreroll.watch((rms) => {
      if (!V.cur || V.cur.a !== a) return off();
      if (++blocks <= 3) { echo = echo == null ? rms : (echo + rms) / 2; return; } // first ~0.75 s: learn how loud our own voice comes back
      if (rms > Math.max(0.045, echo * 2.5)) { if (++loud >= 3) { off(); V.preroll = cvPreroll.take(0.7); listenServer(); } }
      else { loud = 0; echo = echo * 0.85 + rms * 0.15; }
    });
  }
  function speakBrowser(msg) {
    return new Promise((done) => {
      if (!synth) return done();
      const lang = V.lang === 'en' ? 'en-IN' : 'ta-IN';
      const voices = synth.getVoices();
      const v = voices.find((x) => x.lang === lang) || voices.find((x) => x.lang && x.lang.startsWith(lang.slice(0, 2)));
      if (!v && voices.length) return done(); // no voice for this language here: the line stays on screen
      const u = new SpeechSynthesisUtterance(msg); u.lang = lang; u.rate = 1;
      if (v) u.voice = v;
      V.busy = true; stopWake();
      let fin = false;
      const end = (how) => { if (fin) return; fin = true; V.busy = false; V.spokeAt = Date.now(); done(how); setTimeout(resume, 700); };
      u.onend = () => end();
      u.onerror = (e) => end(e && e.error === 'not-allowed' ? 'blocked' : undefined);
      setTimeout(() => { if (!fin && !synth.speaking) end(); }, 12000);
      synth.speak(u);
    });
  }
  // Welcome on every page load. Browsers play sound only after a first tap; then the first tap plays it.
  fetch('/api/info').then((r) => r.json()).then(async (info) => {
    serverVoice = info.tts === 'sarvam';
    serverStt = info.stt === 'sarvam' && !!window.MediaRecorder;
    if (serverStt && V.on && window.cvPreroll) cvPreroll.start();
    while (!S.cfg) await new Promise((ok) => setTimeout(ok, 200));
    if ((await speak(P('welcome'))) !== 'blocked') return;
    const once = (e) => {
      document.removeEventListener('pointerdown', once, true);
      if (!e.target.closest('[data-voice], #wakeBtn') && !V.busy) { V.last.text = ''; speak(P('welcome')); }
    };
    document.addEventListener('pointerdown', once, true);
  }).catch(() => {});
  // Our own voice heard back through the microphone is not a command.
  function isEcho(text) {
    if (!V.spokeAt || Date.now() - V.spokeAt > 8000 || !V.last.text) return false;
    const w = (s) => String(s).toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter((x) => x.length > 1);
    const said = new Set(w(V.last.text)), heard = w(text);
    return heard.length >= 2 && heard.filter((x) => said.has(x)).length / heard.length >= 0.6;
  }
  function chime() {
    try {
      const ctx = chime.ctx || (chime.ctx = new (window.AudioContext || window.webkitAudioContext)());
      [660, 990].forEach((f, i) => { const o = ctx.createOscillator(), g = ctx.createGain(), t0 = ctx.currentTime + i * 0.12; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.15, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11); o.connect(g); g.connect(ctx.destination); o.start(t0); o.stop(t0 + 0.12); });
    } catch (e) { /* no sound: the pill still shows Listening */ }
  }

  /* ---------- wake word ---------- */
  function wakeRe() {
    const list = (S.cfg && S.cfg.wake_words) || ['civicvoice', 'civic voice'];
    return new RegExp(list.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*')).join('|'), 'iu');
  }
  function dist(a, b) {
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
  function match(t) {
    const m = wakeRe().exec(t);
    if (m) return m.index + m[0].length;
    const ws = [...String(t).matchAll(/[\p{L}\p{M}]+/gu)];
    for (let i = 0; i + 1 < ws.length; i++) if (soundsLikeWake(ws[i][0], ws[i + 1][0])) return ws[i + 1].index + ws[i + 1][0].length;
    for (let i = 0; i < ws.length; i++) for (let n = 1; n <= 3 && i + n <= ws.length; n++) {
      const j = ws.slice(i, i + n).map((w) => w[0].toLowerCase()).join('');
      if (j.length >= 8 && j.length <= 12 && dist(j, 'civicvoice') <= 2) { const last = ws[i + n - 1]; return last.index + last[0].length; }
    }
    return -1;
  }
  function stopWake() { if (V.rec) { const r = V.rec; V.rec = null; r.onend = null; try { r.abort(); } catch (e) { /* already stopped */ } } }
  function resume() { if (V.on && !V.busy && document.visibilityState === 'visible') { ui('waiting'); setTimeout(listenWake, 250); } else if (V.on) ui('busy'); }
  function listenWake() {
    if (!SR || !V.on || V.busy || V.rec) return;
    const r = new SR();
    r.lang = (S.cfg && S.cfg.wake_language) || 'en-IN'; r.continuous = true; r.interimResults = true;
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript, at = match(t);
        if (at < 0) continue;
        if (V.spokeAt && Date.now() - V.spokeAt < 1500) continue; // our own voice ("…say CivicVoice…") still in the air
        const rest = e.results[i].isFinal ? t.slice(at).trim() : '';
        stopWake(); fire(rest); return;
      }
    };
    r.onerror = (e) => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { V.on = false; stopWake(); ui('blocked'); } else V.fails += 1; };
    r.onend = () => { V.rec = null; if (V.on && !V.busy) setTimeout(listenWake, Math.min(4000, V.wait * (1 + V.fails))); };
    try { r.start(); V.rec = r; V.fails = 0; ui('waiting'); } catch (e) { V.rec = null; }
  }
  setInterval(() => { if (V.on && !V.busy && !V.rec) listenWake(); }, 3000); // safety net
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') resume(); else stopWake(); });

  function fire(rest) {
    chime(); ui('heard');
    // The wake listener is English: words said in the same breath are used only in English mode. In Tamil mode
    // the next sentence is recorded after the beep (Sarvam writes Tamil and Tanglish correctly).
    const spoke = rest.replace(/[^\p{L}\p{N}]/gu, '').length > 1;
    if (spoke && !(serverStt && V.lang === 'ta')) return handle(rest, []);
    // Kept talking after "CivicVoice"? Take the last 4 seconds of sound too, so the whole command is heard.
    if (spoke && serverStt && window.cvPreroll && cvPreroll.on) V.preroll = cvPreroll.take(4);
    listenOnce();
  }
  // One command: from the wake word, or from a mic button. Sarvam (Tamil, Tanglish, English) when the server has
  // its key; otherwise the browser's English listener.
  const micOn = (on) => document.querySelectorAll('[data-voice]').forEach((b) => b.classList.toggle('listening', on));
  function listenOnce() {
    if (serverStt) return listenServer();
    if (!SR) return speak(P('cannot_listen'));
    V.busy = true; stopWake(); stopVoice(); ui('heard');
    micOn(true);
    const r = new SR(); r.lang = 'en-IN'; r.interimResults = false; r.maxAlternatives = 3;
    let got = false;
    r.onresult = (e) => { got = true; const alts = [...e.results[0]].map((x) => x.transcript); handle(alts[0], alts.slice(1)); };
    r.onerror = (e) => { if (e.error === 'not-allowed') { V.on = false; ui('blocked'); } };
    r.onend = () => { micOn(false); if (!got) { V.busy = false; reply(P('nothing_heard')); resume(); } };
    try { r.start(); } catch (e) { V.busy = false; resume(); }
  }
  async function listenServer() {
    V.busy = true; stopWake(); stopVoice(); ui('heard'); micOn(true);
    let blob = null;
    const pre = V.preroll; V.preroll = null;
    try { blob = pre ? await cvPreroll.finish(pre) : await record(); } catch (e) { micOn(false); V.busy = false; return ui('blocked'); }
    micOn(false);
    if (!blob) { V.busy = false; reply(P('nothing_heard')); return resume(); }
    const b64 = await new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1] || ''); fr.readAsDataURL(blob); });
    try {
      const out = await api('/api/transcribe', { audio: b64, mime: blob.type, state: S.cfg.state_code });
      let said = out.text || '';
      if (pre) { const at = match(said); if (at >= 0) said = said.slice(at).replace(/^[\s,.!?:;\-]*(இல்|ல்|ல|லே|கிட்ட|கிட்டே)?[\s,.!?:;\-]*/u, '').trim(); } // drop "CivicVoice"
      if (!said) { V.busy = false; reply(P('nothing_heard')); return resume(); }
      return handle(said, []);
    } catch (e) {
      serverStt = false; V.busy = false; resume(); // speech service down: browser listener from now on
      return speak(P('nothing_heard'));
    }
  }
  // Record until the person stops talking (1.3 s quiet), as small Opus/WebM (about 2 KB per second).
  async function record() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'].find((m) => MediaRecorder.isTypeSupported(m)) || '';
    const mr = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 24000 } : undefined);
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const an = ctx.createAnalyser(); an.fftSize = 1024; ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Float32Array(an.fftSize), parts = [];
    mr.ondataavailable = (e) => { if (e.data && e.data.size) parts.push(e.data); };
    mr.start();
    return new Promise((resolve) => {
      let started = false, quiet = 0, floor = null, peak = 0; const t0 = performance.now();
      const tick = setInterval(() => {
        an.getFloatTimeDomainData(buf);
        let sq = 0; for (let i = 0; i < buf.length; i++) sq += buf[i] * buf[i];
        const rms = Math.sqrt(sq / buf.length), now = performance.now();
        // Background noise sets a floor; only sound well above it is the person (see the citizen app).
        floor = floor == null ? rms : started ? floor : floor * 0.9 + rms * 0.1; if (rms < floor) floor = rms; peak = Math.max(peak, rms);
        const loud = rms > Math.max(0.02, floor * 3, started ? peak * 0.18 : 0);
        if (loud) { started = true; quiet = 0; } else if (started && !quiet) quiet = now;
        if ((started && quiet && now - quiet > 1300) || (!started && now - t0 > 6000) || now - t0 > 12000) {
          clearInterval(tick);
          mr.onstop = () => { stream.getTracks().forEach((x) => x.stop()); ctx.close(); resolve(started ? new Blob(parts, { type: (type || 'audio/webm').split(';')[0] }) : null); };
          mr.stop();
        }
      }, 100);
    });
  }

  /* ---------- understanding and acting ---------- */
  const open = () => S.open && S.tickets.find((x) => x.reference === S.open);
  const L = (o) => (o ? (V.lang === 'en' ? o.en : o.ta || o.en) : '');
  const issueSay = (k) => L((S.cfg.issue_types[k] || {}).label) || k;
  const statusSay = (s) => L(S.cfg.status_labels && S.cfg.status_labels[s]) || s;
  const summary = (t) => P('summary', { ref: t.reference, issue: issueSay(t.issue_type), where: t.landmark ? P('at') + t.landmark : '', status: statusSay(t.status) });
  const shortName = (t) => t.reference + ' ' + (t.landmark || issueSay(t.issue_type));
  // The tickets on screen, in order, so "open the first one" or "the Perungudi ticket" can be found.
  const visibleTickets = () => [...document.querySelectorAll('#list .s-card .ref')].map((el) => S.tickets.find((x) => x.reference === el.textContent)).filter(Boolean);
  async function handle(text, alts) {
    if (isEcho(text)) { V.busy = false; return resume(); } // our own reply came back through the mic
    V.busy = true; ui('busy'); reply(P('heard') + ' “' + text + '”');
    const screen = $('detail').hidden ? 'list' : 'ticket';
    const form = Boolean(document.getElementById('doneNote'));
    const tickets = visibleTickets().map((x) => ({ ref: x.reference, text: (x.landmark || '') + ' ' + ((S.cfg.issue_types[x.issue_type] || {}).label || {}).en }));
    let r = { action: 'none' };
    try {
      r = await api('/api/staff/command', { text, alternatives: alts, state: S.cfg.state_code, screen, form, tickets, filters: [...document.querySelectorAll('#filters button')].map((b) => b.textContent) });
    } catch (e) { /* offline: fall through to "did not understand" */ }
    V.busy = false;
    await act(r, screen);
  }
  async function act(r, screen) {
    const t = open();
    switch (r.action) {
      case 'open': {
        const hit = S.tickets.find((x) => x.reference === r.ref);
        if (!hit) return speak(P('not_in_list', { ref: r.ref }));
        if (dirty()) { speak(P('unsaved')); return guard(() => showDetail(hit), hit.reference); }
        return guard(() => { showDetail(hit); speak(P('opened') + ' ' + summary(hit)); }, hit.reference);
      }
      case 'choose': {
        const opts = (r.refs || []).map((ref) => S.tickets.find((x) => x.reference === ref)).filter(Boolean);
        if (!opts.length) return speak(P('no_match'));
        return speak((V.lang === 'en' ? 'Which one? ' : 'எந்த டிக்கெட்? ') + opts.map(shortName).join(V.lang === 'en' ? ', or ' : ', இல்லன்னா ') + '. ' + (V.lang === 'en' ? 'Please say the CV number.' : 'CV நம்பர் சொல்லுங்க.'));
      }
      case 'back':
        if ($('detail').hidden) return speak(P('on_list'));
        if (dirty()) { speak(P('unsaved')); return closeDetail(); }
        closeDetail();
        return speak(P('back_list'));
      case 'start': {
        if (!t) return speak(P('open_first'));
        if (S.role === 'chief') return speak(P('chief_read_only'));
        const b = [...$('actions').querySelectorAll('button')].find((x) => /start/i.test(x.textContent));
        if (!b) return speak(document.getElementById('doneNote') ? P('already_started') : P('cannot_start', { status: statusSay(t.status) }));
        b.click();
        return speak(P('started', { ref: t.reference }));
      }
      case 'done': {
        const f = $('actions').querySelector('form');
        if (!f) return speak(t ? P('nothing_to_done') : P('open_first'));
        f.requestSubmit();
        await new Promise((ok) => setTimeout(ok, 900));
        const err = document.getElementById('doneErr');
        return speak(err && err.textContent ? err.textContent : P('marked_done'));
      }
      case 'note': {
        const n = document.getElementById('doneNote');
        if (!n) return speak(P('start_first'));
        n.value = (n.value + ' ' + r.text).trim(); n.dispatchEvent(new Event('input'));
        return speak(P('note_added') + ' ' + P('say_done'));
      }
      case 'filter': {
        const chip = [...document.querySelectorAll('#filters button')].find((b) => b.textContent.toLowerCase().includes(r.filter));
        if (!chip) return speak(P('no_filter', { f: r.filter }));
        chip.click();
        return speak(P('showing', { label: chip.textContent, n: document.querySelectorAll('#list .s-card').length }));
      }
      case 'dept_pick': { // highlight the department list and ask which one
        if (S.role === 'chief') return speak(P('chief_all_depts'));
        const sel = $('dept'); sel.focus(); sel.classList.add('flash'); setTimeout(() => sel.classList.remove('flash'), 2400);
        try { if (sel.showPicker) sel.showPicker(); } catch (e) { /* the browser wants a tap to open the list */ }
        const names = Object.values(S.cfg.departments || {}).map((d) => L(d)).join(', ');
        return speak(P('dept_which', { list: names }));
      }
      case 'dept': {
        const label = L(S.cfg.departments[r.dept]) || r.dept;
        if (S.role === 'chief') return speak(P('chief_all_depts'));
        if ($('dept').disabled) return speak(P('dept_locked'));
        if (r.dept === S.dept && $('detail').hidden) return speak(P('already_dept', { label }));
        if (dirty()) { speak(P('unsaved')); return guard(() => goDept(r.dept), label); }
        return guard(() => { goDept(r.dept); speak(P('showing_dept', { label })); }, label);
      }
      case 'role':
        if (r.role === S.role) return speak(r.role === 'chief' ? P('is_chief') : P('is_engineer'));
        if ($('role' + (r.role === 'chief' ? 'Chief' : 'Eng')).disabled) return speak(P('role_locked'));
        setRole(r.role);
        return speak(r.role === 'chief' ? P('to_chief') : P('to_engineer'));
      case 'status':
        if (t) return speak(summary(t));
        return speak(P('count', { n: document.querySelectorAll('#list .s-card').length }));
      case 'user':
        await speak(P('to_user'));
        location.href = '/';
        return;
      case 'lang':
        V.lang = r.lang === 'en' ? 'en' : 'ta';
        localStorage.setItem('cv-staff-lang', V.lang);
        V.last.text = '';
        return speak(P('lang_set'));
      case 'help':
        return speak(P(S.role === 'chief' && screen === 'list' ? 'help_chief' : screen === 'ticket' ? 'help_ticket' : 'help_list'));
      default:
        return speak(P('not_relevant'));
    }
  }

  /* ---------- turning it on ---------- */
  pill.addEventListener('click', async () => {
    if (!SR) return;
    if (V.on) { V.on = false; stopWake(); localStorage.setItem('cv-wake', 'off'); ui('off'); if (window.cvPreroll) cvPreroll.stop(); return; }
    localStorage.setItem('cv-wake', 'on'); enable();
  });
  document.addEventListener('click', (e) => { if (e.target.closest('[data-voice]')) listenOnce(); });
  async function enable() {
    try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach((x) => x.stop()); } catch (e) { V.on = false; return ui('blocked'); }
    V.on = true; ui('waiting'); listenWake();
    if (serverStt && window.cvPreroll) cvPreroll.start();
  }
  (function boot() {
    if (!S.cfg) return setTimeout(boot, 200); // wait for staff.js to load the config
    if (!SR) { ui('none'); document.querySelectorAll('[data-voice]').forEach((b) => { b.hidden = true; }); return; }
    enable(); // always on when the page opens; the button turns it off for this visit
  })();
  window.cvStaffVoice = { handle, act }; // for tests
})();
