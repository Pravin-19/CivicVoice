'use strict';
// Sign-in shared by the citizen app and the Agent page: phone number + one-time SMS code, through
// Supabase Auth's REST API (no SDK, no dependencies). If the server has no Supabase keys, sign-in is off
// and cvAuth.ready resolves at once with no user (open demo mode).
// Pages call:  await cvAuth.ready  ->  user or null;  await cvAuth.headers()  ->  { authorization } or {}.
(function () {
  const KEY = 'cv-auth';
  let cfg = { enabled: false }, sess = null, resolveReady;
  const ready = new Promise((r) => { resolveReady = r; });

  const save = (s) => { sess = s; try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); } catch (e) { /* no storage */ } };
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };

  async function gotrue(path, body, token) {
    const h = { apikey: cfg.anon_key, 'content-type': 'application/json' };
    if (token) h.authorization = 'Bearer ' + token;
    const r = await fetch(cfg.url + '/auth/v1/' + path, { method: 'POST', headers: h, body: JSON.stringify(body || {}) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.msg || j.error_description || j.message || ('Sign-in service error (' + r.status + ')'));
    return j;
  }
  // Supabase returns access_token, refresh_token, expires_in (seconds) and user.
  const fromToken = (j) => ({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (Number(j.expires_in) || 3600) * 1000, phone: j.user && j.user.phone ? '+' + String(j.user.phone).replace(/^\+/, '') : null });

  async function fresh() {
    if (!sess) return null;
    if (sess.expires_at - Date.now() > 120000) return sess;
    try { save(fromToken(await gotrue('token?grant_type=refresh_token', { refresh_token: sess.refresh_token }))); } catch (e) { save(null); }
    return sess;
  }
  async function whoami() {
    const r = await fetch('/api/me', { headers: { authorization: 'Bearer ' + sess.access_token } });
    return r.ok ? r.json() : null;
  }

  /* ---------- sign-in screen ---------- */
  const css = `
  .au { position: fixed; inset: 0; z-index: 900; display: grid; place-items: center; padding: 20px; background: radial-gradient(1200px 600px at 50% -10%, #fff5e8, #f6f1e9 60%); overflow-y: auto; }
  .au[hidden] { display: none; }
  .au-card { width: min(440px, 100%); background: #fff; border: 1px solid #e7dfd2; border-radius: 22px; padding: clamp(22px, 5vw, 34px); box-shadow: 0 30px 60px -30px rgba(14, 42, 71, .35); display: grid; gap: 14px; }
  .au-brand { display: flex; align-items: center; gap: 10px; font-weight: 900; font-size: 1.15rem; color: #0e2a47; }
  .au h1 { margin: 6px 0 0; font-size: clamp(1.4rem, 5vw, 1.8rem); line-height: 1.15; color: #0e2a47; }
  .au p { margin: 0; color: #5b6676; line-height: 1.5; }
  .au label { font-weight: 800; color: #0e2a47; font-size: .95rem; display: grid; gap: 6px; }
  .au-phone { display: flex; align-items: stretch; border: 1.5px solid #e1d8ca; border-radius: 14px; overflow: hidden; background: #fbf8f3; }
  .au-phone:focus-within, .au-code:focus { border-color: #e2731b; box-shadow: 0 0 0 3px rgba(226, 115, 27, .18); }
  .au-cc { display: grid; place-items: center; padding: 0 12px; font-weight: 800; color: #0e2a47; background: #f1ebe1; }
  .au input { font: inherit; font-size: 1.15rem; border: 0; background: transparent; padding: 14px; width: 100%; min-width: 0; color: #0e2a47; outline: none; letter-spacing: .04em; }
  .au-code { border: 1.5px solid #e1d8ca !important; border-radius: 14px; background: #fbf8f3 !important; text-align: center; letter-spacing: .5em !important; font-size: 1.4rem !important; font-weight: 800; }
  .au-btn { font: inherit; font-weight: 800; font-size: 1.05rem; border: 0; border-radius: 999px; min-height: 52px; background: #e2731b; color: #fff; cursor: pointer; transition: background .2s, transform .1s; }
  .au-btn:hover { background: #c95f0e; } .au-btn:active { transform: scale(.98); } .au-btn:disabled { opacity: .6; cursor: progress; }
  .au-link { font: inherit; font-weight: 700; color: #0e2a47; background: none; border: 0; padding: 4px 0; cursor: pointer; text-decoration: underline; justify-self: start; }
  .au-link:disabled { color: #98a2b0; text-decoration: none; cursor: default; }
  .au-row { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
  .au-err { color: #b42318; font-weight: 700; min-height: 1.2em; }
  .au-fine { font-size: .82rem; color: #7a8494 !important; border-top: 1px solid #efe8dd; padding-top: 12px; }
  .au-btn:focus-visible, .au-link:focus-visible { outline: 3px solid #0e2a47; outline-offset: 3px; }
  .au-who { display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .au-out { font: inherit; font-weight: 800; font-size: .85rem; border: 1.5px solid currentColor; background: transparent; color: inherit; border-radius: 999px; padding: 4px 12px; cursor: pointer; }`;

  function screen(staffPage) {
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    const box = document.createElement('div');
    box.className = 'au'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'auTitle');
    box.innerHTML = `<form class="au-card" novalidate>
      <div class="au-brand"><svg viewBox="0 0 32 32" width="34" height="34" aria-hidden="true"><circle cx="16" cy="16" r="16" fill="#0e2a47"/><path fill="#ffb547" d="M16 19.5a3 3 0 0 0 3-3v-6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Z"/></svg>CivicVoice${staffPage ? ' · Agent' : ''}</div>
      <h1 id="auTitle">Sign in with your phone</h1>
      <p id="auSub">${staffPage ? 'Department staff: use the number your admin registered.' : 'We send a one-time code by SMS. No password needed.'}</p>
      <div id="auStep1">
        <label>Mobile number<span class="au-phone"><span class="au-cc">+91</span><input id="auPhone" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="10" placeholder="98765 43210" aria-describedby="auErr"></span></label>
      </div>
      <div id="auStep2" hidden>
        <label>6-digit code<input id="auCode" class="au-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••" aria-describedby="auErr"></label>
        <div class="au-row"><button type="button" class="au-link" id="auChange">Change number</button><button type="button" class="au-link" id="auResend" disabled>Resend code</button></div>
      </div>
      <p class="au-err" id="auErr" role="alert"></p>
      <button class="au-btn" id="auGo" type="submit">Send code</button>
      <p class="au-fine">Independent prototype, not connected to any government. Your number is used to sign you in and is shown to the department working on your complaint (masked).</p>
    </form>`;
    document.body.appendChild(box);
    return box;
  }

  function signIn(staffPage) {
    return new Promise((done) => {
      const box = screen(staffPage), q = (id) => box.querySelector('#' + id);
      let phone = '', step = 1, timer = null;
      const err = (t) => { q('auErr').textContent = t || ''; };
      const busy = (on, label) => { q('auGo').disabled = on; q('auGo').textContent = label; };
      function countdown() {
        let s = 30; q('auResend').disabled = true; q('auResend').textContent = 'Resend code in 30 s';
        clearInterval(timer);
        timer = setInterval(() => { s -= 1; q('auResend').textContent = s > 0 ? 'Resend code in ' + s + ' s' : 'Resend code'; if (s <= 0) { clearInterval(timer); q('auResend').disabled = false; } }, 1000);
      }
      async function send() {
        const d = q('auPhone').value.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
        if (!/^[6-9]\d{9}$/.test(d)) { err('Enter a 10-digit Indian mobile number.'); q('auPhone').focus(); return; }
        phone = '+91' + d; err(''); busy(true, 'Sending…');
        try {
          await gotrue('otp', { phone });
          step = 2; q('auStep1').hidden = true; q('auStep2').hidden = false;
          q('auSub').textContent = 'Enter the code sent to ' + phone.replace(/(\+91)(\d{5})(\d{5})/, '$1 $2 $3') + '.';
          busy(false, 'Verify and continue'); q('auCode').value = ''; q('auCode').focus(); countdown();
        } catch (e) { err(e.message); busy(false, 'Send code'); }
      }
      async function verify() {
        const code = q('auCode').value.replace(/\D/g, '');
        if (code.length !== 6) { err('Enter the 6-digit code from the SMS.'); q('auCode').focus(); return; }
        err(''); busy(true, 'Checking…');
        try {
          save(fromToken(await gotrue('verify', { type: 'sms', phone, token: code })));
          clearInterval(timer); box.remove(); done();
        } catch (e) { err(e.message); busy(false, 'Verify and continue'); }
      }
      box.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); step === 1 ? send() : verify(); });
      q('auCode').addEventListener('input', () => { if (q('auCode').value.replace(/\D/g, '').length === 6) verify(); });
      q('auChange').addEventListener('click', () => { step = 1; clearInterval(timer); q('auStep2').hidden = true; q('auStep1').hidden = false; busy(false, 'Send code'); err(''); q('auSub').textContent = 'We send a one-time code by SMS. No password needed.'; q('auPhone').focus(); });
      q('auResend').addEventListener('click', () => { step = 1; send(); });
      setTimeout(() => q('auPhone').focus(), 50);
    });
  }

  async function signOut() {
    const s = sess; save(null);
    if (s && cfg.enabled) { try { await gotrue('logout', {}, s.access_token); } catch (e) { /* already signed out */ } }
    location.reload();
  }

  // Shows "Signed in as …  Sign out" in any element marked data-auth-who.
  function showWho(user) {
    document.querySelectorAll('[data-auth-who]').forEach((el) => {
      const masked = (user.phone || '').replace(/(\+\d{2})(\d+)(\d{4})$/, (m, a, b, c) => a + ' ' + '•'.repeat(b.length) + c);
      const role = user.role === 'engineer' ? 'Engineer' + (user.department ? ' · ' + user.department : '') : user.role === 'chief' ? 'Chief Engineer' : '';
      el.innerHTML = '';
      el.classList.add('au-who');
      const t = document.createElement('span'); t.textContent = 'Signed in: ' + masked + (role ? ' (' + role + ')' : '');
      const b = document.createElement('button'); b.type = 'button'; b.className = 'au-out'; b.textContent = 'Sign out'; b.addEventListener('click', signOut);
      el.append(t, b); el.hidden = false;
    });
  }

  async function start() {
    try { const info = await (await fetch('/api/info')).json(); cfg = info.auth || { enabled: false }; } catch (e) { cfg = { enabled: false }; }
    if (!cfg.enabled) return resolveReady(null);
    const staffPage = document.body.classList.contains('staff');
    sess = load();
    for (let tries = 0; tries < 3; tries += 1) {
      if (!(await fresh())) await signIn(staffPage);
      const me = await whoami().catch(() => null);
      if (me && me.id) { me.phone = me.phone || sess.phone; window.cvAuth.user = me; showWho(me); return resolveReady(me); }
      save(null); // token refused: sign in again
    }
    resolveReady(null);
  }

  window.cvAuth = {
    ready,
    user: null,
    get enabled() { return Boolean(cfg.enabled); },
    async headers() { if (!cfg.enabled) return {}; const s = await fresh(); return s ? { authorization: 'Bearer ' + s.access_token } : {}; },
    expired() { save(null); location.reload(); },
    signOut,
  };
  start();
})();
