'use strict';
// Tiny JSON-file store. No database, no dependencies.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const FILE = path.join(DATA_DIR, 'complaints.json');
const SEED = path.join(__dirname, '..', 'config', 'seed.json');
// One reopen only: if the fix fails again, the Chief Engineer already sees it (reopened flag); a new problem means a new complaint.
const MAX_REOPENS = 1;
// Demo clock: SLA_DEMO_MINUTES=1 makes one SLA hour pass in one minute. Tests can replace now().
const HOUR = (Number(process.env.SLA_DEMO_MINUTES) > 0 ? Number(process.env.SLA_DEMO_MINUTES) * 60 : 3600) * 1000;
let now = () => Date.now();
const iso = () => new Date(now()).toISOString();
const URGENCY = ['low', 'medium', 'high'];
// Fixed status codes. The text status ('In Progress') is what screens and config labels use;
// status_code is the stable code for systems and reports.
const STATUS_CODE = { Filed: 'FILED', Assigned: 'ASSIGNED', 'In Progress': 'IN_PROGRESS', Done: 'DONE', Closed: 'CLOSED', Reopened: 'REOPENED' };

// IDs. Every complaint has three identities:
//  id         hidden unique ID (UUID): the system's key, never reused, safe across servers and databases
//  reference  the complaint number people see and say: CV-0012. Same for the citizen and the engineer
//  user_id    the signed-in Supabase user who filed it (null in open demo mode)
// reporter is a short code from user_id (U-7F3C), so staff can see repeat reporters without seeing who they are.
const uuid = () => crypto.randomUUID();
const reporterCode = (userId) => (userId ? 'U-' + crypto.createHash('sha256').update(String(userId)).digest('hex').slice(0, 4).toUpperCase() : null);
function event(r, status, at, extra) {
  const prev = r.history.length ? r.history[r.history.length - 1].status : null;
  return { id: uuid(), seq: r.history.length + 1, status, status_code: STATUS_CODE[status] || null, from: prev, at, ...extra };
}

// Older files have no IDs yet: give each complaint and each history entry one, once. Numbers do not change.
function migrate(list) {
  let changed = false;
  for (const r of list) {
    if (!r.id) { r.id = uuid(); changed = true; }
    if (!('user_id' in r)) { r.user_id = null; changed = true; }
    if (!('reporter' in r)) { r.reporter = reporterCode(r.user_id); changed = true; }
    if (r.status_code !== STATUS_CODE[r.status]) { r.status_code = STATUS_CODE[r.status] || null; changed = true; }
    (r.history || []).forEach((e, i) => {
      if (!e.id) { e.id = uuid(); changed = true; }
      if (e.seq !== i + 1) { e.seq = i + 1; changed = true; }
      if (!e.status_code && STATUS_CODE[e.status]) { e.status_code = STATUS_CODE[e.status]; changed = true; }
      if (!('from' in e)) { e.from = i ? r.history[i - 1].status : null; changed = true; }
    });
  }
  return changed;
}

let db = null;

function save() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(FILE + '.tmp', JSON.stringify(db, null, 2));
  fs.renameSync(FILE + '.tmp', FILE);
}

function load() {
  if (db) return db;
  try {
    db = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } catch {
    db = null;
  }
  if (!Array.isArray(db)) {
    db = JSON.parse(fs.readFileSync(SEED, 'utf8'));
    migrate(db);
    save();
  } else if (migrate(db)) save();
  return db;
}

const str = (v, n = 300) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// Next complaint number: one higher than the highest so far. Node handles one request at a time and the file
// is written before the reply, so two people filing at once still get different numbers on this server.
// (With several servers, numbers must come from a database sequence instead: see docs/round3/IDS.md.)
function nextReference() {
  const all = load();
  let n = all.reduce((m, r) => Math.max(m, parseInt(String(r.reference).replace(/\D/g, ''), 10) || 0), 0) + 1;
  const taken = new Set(all.map((r) => r.reference));
  while (taken.has('CV-' + String(n).padStart(4, '0'))) n += 1;
  return 'CV-' + String(n).padStart(4, '0');
}

function create(fields, state, owner) {
  const f = fields || {};
  const issue = str(f.issue_type, 40);
  if (!issue) return { error: 'issue_type is required' };
  const photo = typeof f.photo === 'string' && f.photo.startsWith('data:image/') && f.photo.length < 2500000 ? f.photo : null;
  const photos = cleanPhotos(f.photos);
  const at = iso();
  const record = {
    id: uuid(),
    reference: nextReference(),
    state: str(state, 40) || 'unknown',
    issue_type: issue,
    landmark: str(f.landmark, 120),
    district: str(f.district, 80),
    location_text: str(f.location_text, 200),
    lat: num(f.lat),
    lng: num(f.lng),
    urgency: URGENCY.includes(f.urgency) ? f.urgency : 'medium',
    description: str(f.description) || '',
    safety_flag: Boolean(f.safety_flag),
    photo: photo || photos[0] || null,
    photos,
    name: str(f.name, 80),
    phone: str(String(f.phone || '').replace(/[^\d+ -]/g, ''), 20),
    user_id: owner ? str(owner, 80) : null, // Supabase user who filed it (only when sign-in is on)
    reporter: reporterCode(owner ? str(owner, 80) : null),
    status: 'Assigned',
    status_code: STATUS_CODE.Assigned,
    history: [],
    created_at: at,
    assigned_at: at,
    reopen_count: 0,
  };
  record.history.push(event(record, 'Filed', at, { by: owner ? 'citizen' : 'guest', note: 'Filed in CivicVoice (prototype, not sent to any government system)' }));
  record.history.push(event(record, 'Assigned', at, { by: 'system', note: 'Sent to the department engineer' }));
  load().push(record);
  save();
  return { record };
}

const latest = () => {
  const all = load();
  return all.length ? all[all.length - 1] : null;
};

// Find by complaint number (CV-0012) or by hidden ID.
const find = (ref) => load().find((r) => r.reference === ref || r.id === ref) || null;

// Up to 5 photos, each a data:image URL under about 2.5 MB.
function cleanPhotos(list) {
  return (Array.isArray(list) ? list : []).filter((x) => typeof x === 'string' && x.startsWith('data:image/') && x.length < 2500000).slice(0, 5);
}

function move(ref, from, to, entry) {
  const r = find(ref);
  if (!r) return { error: 'not found', code: 404 };
  if (!from.includes(r.status)) return { error: `not allowed from ${r.status}`, code: 409 };
  r.history.push(event(r, to, iso(), entry));
  r.status = to;
  r.status_code = STATUS_CODE[to];
  if (to === 'Reopened') { r.reopen_count = (r.reopen_count || 0) + 1; r.assigned_at = iso(); }
  if (to === 'Done') r.done_at = iso();
  save();
  return { record: r };
}

// Engineer starts work on a new or reopened ticket.
const start = (ref) => move(ref, ['Filed', 'Assigned', 'Reopened'], 'In Progress', { by: 'engineer', note: 'Work started' });

// Engineer marks the work done: a note is required; photos of the fixed problem are optional.
function done(ref, body) {
  const b = body || {};
  const note = str(b.note, 500);
  const photos = cleanPhotos(b.photos);
  if (!note) return { error: 'a note about the finished work is required', code: 400 };
  return move(ref, ['In Progress'], 'Done', { by: 'engineer', note, photos });
}

// Citizen confirms the fix.
const resolve = (ref) => move(ref, ['Done'], 'Closed', { by: 'citizen', note: 'Reporter confirmed it is fixed' });

// Citizen says it is not fixed: back to the same department, at most MAX_REOPENS time(s).
function reopen(ref, body) {
  const b = body || {};
  const r = find(ref);
  if (r && (r.reopen_count || 0) >= MAX_REOPENS) return { error: 'this complaint was already reopened once; the Chief Engineer is following it. File a new complaint if needed.', code: 409 };
  const reason = str(b.reason, 500);
  return move(ref, ['Done'], 'Reopened', { by: 'citizen', note: 'Reporter says it is not fixed' + (reason ? ': ' + reason : ''), photos: cleanPhotos(b.photos) });
}

// Why a ticket is on the Chief Engineer's board (empty list = not shown there).
function flags(r, hours = 24) {
  if (r.status === 'Closed') return [];
  const out = [];
  if ((r.reopen_count || 0) >= MAX_REOPENS) out.push('locked');
  if ((r.reopen_count || 0) > 0) out.push('reopened');
  const since = Date.parse(r.assigned_at || r.created_at || (r.history[0] && r.history[0].at));
  if (r.status !== 'Done' && since && now() - since > hours * HOUR) out.push('overdue');
  return out;
}

const _setNow = (fn) => { now = fn; };
module.exports = { create, latest, find, start, done, resolve, reopen, flags, load, reporterCode, STATUS_CODE, MAX_REOPENS, HOUR, _setNow };
