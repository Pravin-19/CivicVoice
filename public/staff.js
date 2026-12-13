'use strict';
// CivicVoice staff page: Engineer (works tickets of one department) and Chief Engineer (read-only escalation board).
const $ = (id) => document.getElementById(id);
const S = { cfg: null, role: 'engineer', dept: null, tickets: [], filter: 'open', open: null, photos: [], hours: 24, hourMs: 3600000 };

async function api(path, body) {
  const auth = window.cvAuth ? await cvAuth.headers() : {};
  const r = await fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json', ...auth }, body: JSON.stringify(body) } : { headers: auth });
  if (r.status === 401 && window.cvAuth && cvAuth.enabled) cvAuth.expired();
  return r.json();
}
const bi = (o) => (o ? (o.ta && o.ta !== o.en ? `${o.ta} (${o.en})` : o.en) : '');
const en = (o) => (o && o.en) || '';
const issueLabel = (k) => en((S.cfg.issue_types[k] || {}).label) || k;
const deptLabel = (k) => bi(S.cfg.departments && S.cfg.departments[k]) || k;
const statusLabel = (s) => bi(S.cfg.status_labels && S.cfg.status_labels[s]) || s;
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
function ago(t) {
  const h = (Date.now() - Date.parse(t)) / S.hourMs;
  if (!(h >= 0)) return '';
  if (h < 1) return Math.max(1, Math.round(h * 60)) + ' min';
  return h < 48 ? Math.round(h) + ' h' : Math.round(h / 24) + ' days';
}
const FLAG_TEXT = { reopened: 'Reopened by citizen', overdue: 'Over 24 h', locked: 'Reopen used (final)' };
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function thumbs(box, list) {
  box.innerHTML = '';
  for (const src of list || []) { const s = el('a', 'thumb'); s.href = src; s.target = '_blank'; const i = new Image(); i.src = src; i.alt = 'Photo'; s.appendChild(i); box.appendChild(s); }
}

/* ---------- loading ---------- */
async function load() {
  const q = S.role === 'chief' ? '' : `&department=${encodeURIComponent(S.dept)}`;
  const r = await api(`/api/staff/tickets?state=${S.cfg.state_code}${q}`);
  S.tickets = r.tickets || [];
  S.hours = r.escalate_after_hours || 24;
  S.hourMs = r.hour_ms || 3600000;
  render();
  if (S.open) { const t = S.tickets.find((x) => x.reference === S.open); if (t) showDetail(t, true); }
}

/* ---------- board ---------- */
const ENG_FILTERS = [
  ['open', 'To do', (t) => ['Filed', 'Assigned', 'Reopened', 'In Progress'].includes(t.status)],
  ['new', 'New', (t) => ['Filed', 'Assigned'].includes(t.status)],
  ['progress', 'In progress', (t) => t.status === 'In Progress'],
  ['reopened', 'Reopened', (t) => t.status === 'Reopened'],
  ['done', 'Waiting for citizen', (t) => t.status === 'Done'],
  ['closed', 'Closed', (t) => t.status === 'Closed'],
];
const CHIEF_FILTERS = [
  ['all', 'All escalated', () => true],
  ['reopened', 'Reopened', (t) => t.flags.includes('reopened')],
  ['overdue', 'Over 24 h', (t) => t.flags.includes('overdue')],
  ['locked', 'Reopen used (final)', (t) => t.flags.includes('locked')],
];
function render() {
  const chief = S.role === 'chief';
  const filters = chief ? CHIEF_FILTERS : ENG_FILTERS;
  if (!filters.some((f) => f[0] === S.filter)) S.filter = filters[0][0];
  $('boardTitle').textContent = chief ? 'Escalation board' : 'My tickets';
  $('boardSub').textContent = chief
    ? `Tickets reopened by citizens, or not finished within ${S.hours} hours. View only.`
    : `${deptLabel(S.dept)} department. Start work, then mark done (photos optional).`;
  if (S.hourMs < 3600000) $('boardSub').textContent += ` Demo clock: 1 hour passes in ${Math.round(S.hourMs / 1000)} seconds.`;
  // KPI strip
  const k = $('kpis'); k.innerHTML = '';
  for (const [key, label, fn] of filters.slice(chief ? 0 : 1)) {
    const b = el('button', 'kpi' + (S.filter === key ? ' on' : '')); b.type = 'button';
    b.append(el('b', '', String(S.tickets.filter(fn).length)), el('span', '', label));
    b.addEventListener('click', () => { S.filter = key; render(); });
    k.appendChild(b);
  }
  // filter chips
  const f = $('filters'); f.innerHTML = '';
  for (const [key, label] of filters) {
    const b = el('button', 'chip' + (S.filter === key ? ' on' : ''), label); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(S.filter === key));
    b.addEventListener('click', () => { S.filter = key; render(); });
    f.appendChild(b);
  }
  // list
  const fn = filters.find((x) => x[0] === S.filter)[2];
  const list = $('list'); list.innerHTML = '';
  const items = S.tickets.filter(fn);
  if (!items.length) list.appendChild(el('li', 's-empty', chief ? 'Nothing escalated right now.' : 'No tickets here.'));
  for (const t of items) {
    const li = el('li', 's-card' + (t.reference === S.open ? ' on' : '') + (t.flags.length ? ' flagged' : ''));
    li.tabIndex = 0; li.setAttribute('role', 'button');
    const top = el('div', 's-card-top');
    top.append(el('span', 'ref', t.reference), el('span', 'pill s-' + t.status.replace(/\s/g, '').toLowerCase(), statusLabel(t.status)));
    if (t.urgency === 'high') top.appendChild(el('span', 'tag hot', 'Urgent'));
    const title = el('p', 's-card-title', issueLabel(t.issue_type) + (t.landmark ? ' · ' + cap(t.landmark) : ''));
    const meta = el('p', 's-card-meta', (chief ? deptLabel(t.department) + ' · ' : '') + 'assigned ' + ago(t.assigned_at || t.created_at || t.history[0].at) + ' ago');
    li.append(top, title, meta);
    if (t.flags.length) { const fl = el('div', 's-flags'); for (const x of t.flags) fl.appendChild(el('span', 'tag ' + x, FLAG_TEXT[x])); li.appendChild(fl); }
    const open = () => showDetail(t);
    li.addEventListener('click', open);
    li.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    list.appendChild(li);
  }
}

/* ---------- ticket detail ---------- */
// Opening a ticket replaces the list with a ticket page; Back (ours or the browser's) returns to the list.
function showDetail(t, keepForm) {
  const opening = !S.open || S.open !== t.reference || $('detail').hidden;
  S.open = t.reference;
  if (opening && !keepForm) { S.listY = window.scrollY; if (!(history.state && history.state.ticket)) history.pushState({ ticket: t.reference }, ''); }
  $('detail').hidden = false;
  document.body.classList.add('s-has-detail');
  $('ticketTitle').textContent = (S.role === 'chief' ? 'Escalated ticket ' : 'Ticket ') + t.reference;
  $('dRef').textContent = t.reference;
  $('dStatus').textContent = statusLabel(t.status);
  $('dStatus').className = 'pill s-' + t.status.replace(/\s/g, '').toLowerCase();
  const fl = $('dFlags'); fl.innerHTML = '';
  for (const x of t.flags) fl.appendChild(el('span', 'tag ' + x, FLAG_TEXT[x]));
  $('dTitle').textContent = issueLabel(t.issue_type);
  $('dPlace').textContent = [cap(t.landmark), t.location_text].filter(Boolean).join(', ') || 'Not given';
  $('dDept').textContent = deptLabel(t.department);
  $('dUrg').textContent = cap(t.urgency);
  $('dWho').textContent = [t.name, t.phone].filter(Boolean).join(' · ') || 'Not given';
  $('dWhen').textContent = new Date(t.created_at || t.history[0].at).toLocaleString();
  // Same complaint number as the citizen sees; the reporter code shows repeat reporters without naming them.
  $('dReporter').textContent = t.reporter ? t.reporter + (t.reporter_total > 1 ? ' · ' + t.reporter_total + ' complaints from this reporter' : ' · first complaint') : 'Guest (no sign-in)';
  $('dSysId').textContent = t.id || '—';
  $('dSysId').title = 'Unique system ID for this complaint. People use the number ' + t.reference + '.';
  $('dWords').textContent = t.description || '(no description)';
  thumbs($('dPhotos'), t.photos && t.photos.length ? t.photos : t.photo ? [t.photo] : []);
  const h = $('dHistory'); h.innerHTML = '';
  t.history.forEach((e, i) => { // same card timeline as the citizen's status page
    const li = el('li', 'tl-item tl-' + String(e.status).toLowerCase().replace(/\s+/g, '-') + (i === t.history.length - 1 ? ' tl-last' : ''));
    const head = el('div', 'tl-head');
    head.append(el('span', 'tl-status', (e.seq ? '#' + e.seq + ' ' : '') + statusLabel(e.status)), el('time', '', new Date(e.at).toLocaleString()));
    li.appendChild(head);
    if (e.by) li.appendChild(el('span', 'tl-by', 'By ' + e.by));
    if (e.note) li.appendChild(el('p', 'tl-note', e.note));
    if (e.photos && e.photos.length) { const b = el('span', 'thumbs'); thumbs(b, e.photos); li.appendChild(b); }
    h.appendChild(li);
  });
  if (!keepForm || !$('actions').querySelector('form')) renderActions(t);
  if (opening && !keepForm) window.scrollTo(0, 0);
}
function hideDetail() {
  S.open = null; $('detail').hidden = true; document.body.classList.remove('s-has-detail'); render();
  window.scrollTo(0, S.listY || 0);
}
function closeDetail() { guard(() => { S.leaving = true; if (history.state && history.state.ticket) history.back(); else hideDetail(); }); }
window.addEventListener('popstate', () => {
  if ($('detail').hidden) return;
  if (S.leaving || !dirty()) { S.leaving = false; hideDetail(); return; }
  history.pushState({ ticket: S.open }, ''); // browser Back with unsaved work: stay, and ask first
  guard(() => { S.leaving = true; history.back(); });
});
document.addEventListener('click', (e) => { if (e.target.closest('[data-close-detail]')) closeDetail(); });

function renderActions(t) {
  const a = $('actions'); a.innerHTML = '';
  if (S.role === 'chief') { a.appendChild(el('p', 's-note', 'View only. The department engineer updates this ticket.')); return; }
  if (['Filed', 'Assigned', 'Reopened'].includes(t.status)) {
    const b = el('button', 'btn primary', t.status === 'Reopened' ? 'Start work again' : 'Start work'); b.type = 'button';
    b.addEventListener('click', async () => { b.disabled = true; await api(`/api/complaints/${t.reference}/start`, {}); await load(); });
    a.appendChild(b);
  } else if (t.status === 'In Progress') {
    a.appendChild(document.importNode($('doneForm').content, true));
    S.photos = [];
    wireDoneForm(t);
    restoreDraft(t);
  } else if (t.status === 'Done') {
    a.appendChild(el('p', 's-note', 'Work marked done. Waiting for the citizen to confirm or reopen.'));
  } else if (t.status === 'Closed') {
    a.appendChild(el('p', 's-note ok', 'Closed: the citizen confirmed it is fixed.'));
  }
}

function downscale(file, max = 1280) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src); resolve(c.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => resolve(null);
    img.src = URL.createObjectURL(file);
  });
}
function wireDoneForm(t) {
  const draw = () => {
    const box = $('doneThumbs'); box.innerHTML = '';
    S.photos.forEach((src, i) => {
      const s = el('span', 'thumb'); const img = new Image(); img.src = src; img.alt = 'Photo ' + (i + 1);
      const x = el('button', '', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Remove photo ' + (i + 1));
      x.addEventListener('click', () => { S.photos.splice(i, 1); draw(); });
      s.append(img, x); box.appendChild(s);
    });
  };
  $('donePhotos').addEventListener('redraw', draw);
  $('donePhotos').addEventListener('change', async (e) => {
    for (const f of [...e.target.files]) { if (S.photos.length >= 5) break; const d = await downscale(f); if (d) S.photos.push(d); }
    e.target.value = ''; $('doneErr').textContent = ''; draw();
  });
  // Speak the note (browser speech, Tamil or English). Typing always works.
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const mic = $('noteMic');
  if (!SR) mic.hidden = true;
  else mic.addEventListener('click', () => {
    const r = new SR(); r.lang = (S.cfg.default_language || 'ta') + '-IN'; r.interimResults = false;
    mic.classList.add('listening');
    r.onresult = (e) => { const txt = e.results[0][0].transcript; $('doneNote').value = ($('doneNote').value + ' ' + txt).trim(); };
    r.onend = () => mic.classList.remove('listening');
    r.start();
  });
  $('actions').querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const note = $('doneNote').value.trim();
    if (!note) { $('doneErr').textContent = 'Please write what was done.'; return; }
    const r = await api(`/api/complaints/${t.reference}/done`, { note, photos: S.photos });
    if (r.error) { $('doneErr').textContent = r.error; return; }
    dropStaffDraft(t.reference);
    S.photos = [];
    $('actions').innerHTML = '';
    await load();
  });
}

/* ---------- role and department ---------- */
function setRole(role) {
  if (role !== S.role && dirty()) { guard(() => setRole(role)); return; }
  S.role = role; S.open = null; S.filter = '';
  $('roleEng').setAttribute('aria-selected', String(role === 'engineer'));
  $('roleChief').setAttribute('aria-selected', String(role === 'chief'));
  $('deptWrap').hidden = role === 'chief';
  $('detail').hidden = true; document.body.classList.remove('s-has-detail');
  if (history.state && history.state.ticket) history.replaceState(null, '');
  localStorage.setItem('cv-staff-role', role);
  load();
}
$('roleEng').addEventListener('click', () => setRole('engineer'));
$('roleChief').addEventListener('click', () => setRole('chief'));
// Changing department opens that department's ticket list. Unsaved work on a ticket is asked about first.
function goDept(dept) {
  S.dept = dept; $('dept').value = dept; localStorage.setItem('cv-staff-dept', dept); deptTip();
  S.open = null; S.filter = ''; $('detail').hidden = true; document.body.classList.remove('s-has-detail');
  if (history.state && history.state.ticket) history.replaceState(null, '');
  window.scrollTo(0, 0); load();
}
$('dept').addEventListener('change', (e) => {
  const want = e.target.value;
  if (!dirty()) return goDept(want);
  $('dept').value = S.dept; // stay on the current department until they choose
  guard(() => goDept(want), $('dept').options[$('dept').selectedIndex] && [...$('dept').options].find((o) => o.value === want).text);
});
$('closeDetail').addEventListener('click', closeDetail);

(async function init() {
  const me = window.cvAuth ? await cvAuth.ready : null;
  // With sign-in on, the account decides the role: a citizen account cannot use this page,
  // an engineer works only their own department, the Chief Engineer only views.
  if (me && me.role === 'citizen') {
    document.querySelector('.s-main').innerHTML = '<section class="s-denied"><h1>This page is for department staff</h1><p>You are signed in with a citizen account. Use the User switch at the top to report or track complaints. If you are department staff, ask your admin to give your number the engineer or chief role.</p></section>';
    $('roleEng').parentElement.hidden = true; $('deptWrap').hidden = true;
    return;
  }
  if (me) document.querySelector('.s-demo').textContent = 'Signed-in staff. Independent prototype: nothing here is sent to any government system. Department mapping is a mock, verify.';
  if (me) { localStorage.setItem('cv-staff-role', me.role); if (me.department) localStorage.setItem('cv-staff-dept', me.department); }
  const info = await api('/api/info');
  S.cfg = await api('/api/config?state=' + (localStorage.getItem('cv-state') || info.default_state));
  const sel = $('dept');
  for (const [k, v] of Object.entries(S.cfg.departments || {})) sel.add(new Option(bi(v), k));
  S.dept = localStorage.getItem('cv-staff-dept') || sel.value;
  sel.value = S.dept;
  setRole(localStorage.getItem('cv-staff-role') === 'chief' ? 'chief' : 'engineer');
  if (me) { // lock the controls to what the account allows
    $('roleEng').disabled = me.role !== 'engineer'; $('roleChief').disabled = me.role !== 'chief';
    sel.disabled = true; sel.title = 'Set by your account';
  }
  setInterval(() => { if (!document.querySelector('.s-done')) load(); }, 20000);
})();
// The staff header is sticky and may wrap to two rows; the pinned ticket column sits just below it.
const headH = () => document.documentElement.style.setProperty('--s-head', document.querySelector('.s-top').offsetHeight + 'px');
headH(); window.addEventListener('resize', headH);
// Pin the ticket's left column only when it fits on screen, so its buttons are never cut off.
const pinLeft = () => { const l = document.querySelector('.s-ticket-left'); if (!l || $('detail').hidden) return; l.classList.toggle('s-pin', l.offsetHeight <= window.innerHeight - document.querySelector('.s-top').offsetHeight - 32); };
window.addEventListener('resize', pinLeft);
new ResizeObserver(pinLeft).observe(document.querySelector('.s-ticket-left'));

/* ---------- unsaved work on a ticket: ask before leaving, keep a draft per ticket ---------- */
const DRAFTS = 'cv-staff-drafts';
const staffDrafts = () => { try { return JSON.parse(localStorage.getItem(DRAFTS) || '{}'); } catch (e) { return {}; } };
function dirty() {
  const note = document.getElementById('doneNote');
  return Boolean(S.open && note && !$('detail').hidden && (note.value.trim() || S.photos.length));
}
function saveStaffDraft() {
  const all = staffDrafts();
  all[S.open] = { note: $('doneNote').value, photos: S.photos.slice(), at: Date.now() };
  try { localStorage.setItem(DRAFTS, JSON.stringify(all)); return true; } catch (e) { // photos too big for browser storage: keep the note
    all[S.open] = { note: $('doneNote').value, photos: [], at: Date.now() };
    try { localStorage.setItem(DRAFTS, JSON.stringify(all)); } catch (e2) { return false; }
    return 'note-only';
  }
}
function dropStaffDraft(ref) { const all = staffDrafts(); delete all[ref]; try { localStorage.setItem(DRAFTS, JSON.stringify(all)); } catch (e) { /* ignore */ } }
function restoreDraft(t) {
  const d = staffDrafts()[t.reference];
  if (!d) return;
  $('doneNote').value = d.note || '';
  S.photos = (d.photos || []).slice(0, 5);
  $('donePhotos').dispatchEvent(new CustomEvent('redraw'));
  const n = el('p', 's-note s-draft-note', 'Draft restored from ' + new Date(d.at).toLocaleString() + '.');
  $('actions').querySelector('form').prepend(n);
}
// Shows the popup when there is unsaved work, then runs next() after "Save draft" or "Discard".
function guard(next, target) {
  if (!dirty()) return next();
  const box = $('leaveDlg');
  const photos = S.photos.length, note = $('doneNote').value.trim();
  $('leaveTitle').textContent = 'Unsaved work on ' + S.open;
  $('leaveText').textContent = 'You have ' + [note ? 'a note' : '', photos ? photos + (photos > 1 ? ' photos' : ' photo') : ''].filter(Boolean).join(' and ') +
    (note && photos || photos > 1 ? ' that are' : ' that is') + ' not submitted yet.' + (target ? ' Move to ' + target + '?' : ' Leave this ticket?');
  const done = (fn) => { box.close(); fn(); };
  $('leaveSave').onclick = () => done(() => { const ok = saveStaffDraft(); if (ok === 'note-only') alert('The photos were too large to keep in this browser, so only the note was saved.'); next(); });
  $('leaveDiscard').onclick = () => done(() => { dropStaffDraft(S.open); S.photos = []; $('doneNote').value = ''; next(); });
  $('leaveStay').onclick = () => box.close();
  box.showModal();
  $('leaveStay').focus();
}
// The User/Agent switch and the brand link also ask first; closing or refreshing the tab gets the browser's own warning.
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href]');
  if (!a || !dirty() || a.target === '_blank' || a.closest('.thumb')) return;
  e.preventDefault();
  guard(() => { location.href = a.href; }, a.textContent.trim() || 'another page');
}, true);
window.addEventListener('beforeunload', (e) => { if (dirty() && !S.unloadOk) { e.preventDefault(); e.returnValue = ''; } });
// The department picker is compact: long names end in "…", so the full name is its tooltip.
function deptTip() { const s = $('dept'); const o = s.options[s.selectedIndex]; if (o && !s.disabled) s.title = o.text; }
(function waitDept() { if ($('dept').options.length) deptTip(); else setTimeout(waitDept, 200); })();
