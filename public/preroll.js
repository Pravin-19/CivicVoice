'use strict';
// "CivicVoice, open my complaints" said in ONE breath: the browser's wake listener only hears the wake word, and
// recording used to start after it, so the first words were lost. While the app waits for "CivicVoice", this keeps
// the last few seconds of microphone sound in memory (never sent anywhere). When the wake word fires mid-sentence,
// that sound plus the rest of the sentence is recorded together and sent for transcription.
(function () {
  const P = { on: false, ctx: null, stream: null, proc: null, buf: null, pos: 0, full: false, rate: 16000, watchers: [] };
  const AC = window.AudioContext || window.webkitAudioContext;

  async function start() {
    if (P.on || !navigator.mediaDevices || !AC) return;
    try {
      P.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      P.ctx = new AC({ sampleRate: 16000 });
      const src = P.ctx.createMediaStreamSource(P.stream);
      P.proc = P.ctx.createScriptProcessor(4096, 1, 1);
      P.rate = P.ctx.sampleRate;
      P.buf = new Float32Array(Math.round(P.rate * 6)); P.pos = 0; P.full = false;
      P.proc.onaudioprocess = (e) => {
        const d = e.inputBuffer.getChannelData(0);
        let sq = 0;
        for (let i = 0; i < d.length; i++) { sq += d[i] * d[i]; P.buf[P.pos++] = d[i]; if (P.pos >= P.buf.length) { P.pos = 0; P.full = true; } }
        // Loudness of each ~quarter second, for code that must notice the person starting to talk (barge-in).
        if (P.watchers.length) { const rms = Math.sqrt(sq / d.length); P.watchers.slice().forEach((fn) => fn(rms)); }
      };
      src.connect(P.proc); P.proc.connect(P.ctx.destination);
      P.on = true;
      // Started before the first tap (wake word remembered as on): the browser keeps sound paused until a tap.
      if (P.ctx.state === 'suspended') {
        const wake = () => { if (P.ctx) P.ctx.resume().catch(() => {}); if (!P.ctx || P.ctx.state === 'running') ['pointerdown', 'keydown', 'touchstart'].forEach((e) => document.removeEventListener(e, wake, true)); };
        ['pointerdown', 'keydown', 'touchstart'].forEach((e) => document.addEventListener(e, wake, true));
      }
    } catch (e) { stop(); }
  }
  function stop() {
    P.on = false;
    try { if (P.proc) P.proc.disconnect(); } catch (e) { /* already gone */ }
    if (P.stream) P.stream.getTracks().forEach((t) => t.stop());
    if (P.ctx) P.ctx.close().catch(() => {});
    P.ctx = P.stream = P.proc = null;
  }
  // The last `seconds` of sound, oldest first.
  function take(seconds) {
    if (!P.on || !P.ctx || P.ctx.state !== 'running') return null; // paused: nothing was kept, record normally instead
    const have = P.full ? P.buf.length : P.pos;
    const n = Math.min(Math.round(P.rate * seconds), have);
    const out = new Float32Array(n);
    let peak = 0;
    for (let i = 0; i < n; i++) { let j = P.pos - n + i; if (j < 0) j += P.buf.length; out[i] = P.buf[j]; peak = Math.max(peak, Math.abs(out[i])); }
    if (!n || peak < 0.002) return null; // silence only (mic not delivering sound): record normally instead
    return { data: out, rate: P.rate };
  }
  function wav(chunks, rate) {
    const total = chunks.reduce((n, c) => n + c.length, 0);
    const buf = new ArrayBuffer(44 + total * 2), v = new DataView(buf);
    const w = (p, s) => { for (let i = 0; i < s.length; i++) v.setUint8(p + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + total * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    w(36, 'data'); v.setUint32(40, total * 2, true);
    let o = 44;
    for (const c of chunks) for (let i = 0; i < c.length; i++) { const s = Math.max(-1, Math.min(1, c[i])); v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); o += 2; }
    return new Blob([buf], { type: 'audio/wav' });
  }
  // Keep recording from the kept sound until the person stops (1.3 s quieter than their speech), max 15 s.
  function finish(pre, onStop) {
    return new Promise((resolve) => {
      if (!P.on || !pre) return resolve(null);
      const chunks = [pre.data];
      let peak = 0, quiet = 0; const t0 = performance.now();
      for (let i = 0; i < pre.data.length; i++) peak = Math.max(peak, Math.abs(pre.data[i]));
      const old = P.proc.onaudioprocess;
      const done = () => { P.proc.onaudioprocess = old; resolve(wav(chunks, P.rate)); };
      if (onStop) onStop(done);
      P.proc.onaudioprocess = (e) => {
        old(e);
        const d = new Float32Array(e.inputBuffer.getChannelData(0)); chunks.push(d);
        let sq = 0; for (let i = 0; i < d.length; i++) sq += d[i] * d[i];
        const rms = Math.sqrt(sq / d.length), now = performance.now();
        if (rms > Math.max(0.02, peak * 0.12)) quiet = 0; else if (!quiet) quiet = now;
        if ((quiet && now - quiet > 1300) || now - t0 > 15000) done();
      };
    });
  }
  // Call fn(loudness) for every block of sound until the returned function is called.
  function watch(fn) {
    if (P.ctx && P.ctx.state === 'suspended') P.ctx.resume().catch(() => {});
    P.watchers.push(fn);
    return () => { P.watchers = P.watchers.filter((w) => w !== fn); };
  }
  window.cvPreroll = { start, stop, take, finish, watch, get on() { return P.on; } };
})();
