'use strict';
// Tiny JSON-file store. No database, no dependencies.
const fs = require('fs');
const path = require('path');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const FILE = path.join(DATA_DIR, 'complaints.json');
const SEED = path.join(__dirname, '..', 'config', 'seed.json');
const FLOW = ['Filed', 'Assigned', 'In Progress', 'Closed'];
const URGENCY = ['low', 'medium', 'high'];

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
    save();
  }
  return db;
}

const str = (v, n = 300) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function nextReference() {
  const max = load().reduce((m, r) => Math.max(m, parseInt(String(r.reference).replace(/\D/g, ''), 10) || 0), 0);
  return 'CV-' + String(max + 1).padStart(4, '0');
}

function create(fields, state) {
  const f = fields || {};
  const issue = str(f.issue_type, 40);
  if (!issue) return { error: 'issue_type is required' };
  const photo = typeof f.photo === 'string' && f.photo.startsWith('data:image/') && f.photo.length < 2500000 ? f.photo : null;
  const photos = cleanPhotos(f.photos);
  const now = new Date().toISOString();
  const record = {
    reference: nextReference(),
    state: str(state, 40) || 'unknown',
    issue_type: issue,
    landmark: str(f.landmark, 120),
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
    status: 'Filed',
    history: [{ status: 'Filed', at: now, note: 'Filed in CivicVoice (prototype, not sent to any government system)' }],
    created_at: now,
  };
  load().push(record);
  save();
  return { record };
}

const latest = () => {
  const all = load();
  return all.length ? all[all.length - 1] : null;
};

const find = (ref) => load().find((r) => r.reference === ref) || null;

function advance(ref) {
  const r = find(ref);
  if (!r) return { error: 'not found', code: 404 };
  const i = r.status === 'Reopened' ? 1 : FLOW.indexOf(r.status);
  if (i < FLOW.length - 1) {
    r.status = FLOW[i + 1];
    r.history.push({ status: r.status, at: new Date().toISOString(), note: 'Demo status change' });
    save();
  }
  return { record: r };
}

// Up to 5 photos, each a data:image URL under about 2.5 MB.
function cleanPhotos(list) {
  return (Array.isArray(list) ? list : []).filter((x) => typeof x === 'string' && x.startsWith('data:image/') && x.length < 2500000).slice(0, 5);
}

function reopen(ref, body) {
  const b = body || {};
  const r = find(ref);
  if (!r) return { error: 'not found', code: 404 };
  if (r.status !== 'Closed') return { error: 'only a Closed complaint can be reopened', code: 409 };
  r.status = 'Reopened';
  const reason = str(b.reason, 500);
  const photos = cleanPhotos(b.photos);
  r.history.push({ status: 'Reopened', at: new Date().toISOString(), note: 'Reporter says it was closed without a proper fix' + (reason ? ': ' + reason : ''), photos });
  save();
  return { record: r };
}

module.exports = { create, latest, find, advance, reopen, load };
