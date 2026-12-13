'use strict';
// Voice log: what was heard and what the app decided, one line per turn, in <DATA_DIR>/voice-log.jsonl.
// It stays on this computer (DATA_DIR is not committed) and is for checking and improving the voice:
// sentences the app did not understand ("none") show which words or examples to add to the config.
// VOICE_LOG=off turns it off. The file is rotated at about 2 MB.
const fs = require('fs');
const path = require('path');

const file = () => path.join(process.env.DATA_DIR || path.join(__dirname, '..', 'data'), 'voice-log.jsonl');

function log(entry) {
  if (String(process.env.VOICE_LOG || '').toLowerCase() === 'off') return;
  try {
    const f = file();
    fs.mkdirSync(path.dirname(f), { recursive: true });
    try { if (fs.statSync(f).size > 2e6) fs.renameSync(f, f + '.old'); } catch { /* no file yet */ }
    fs.appendFileSync(f, JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n');
  } catch { /* logging never breaks the app */ }
}

function recent(limit = 200, missesOnly = false) {
  try {
    const lines = fs.readFileSync(file(), 'utf8').trim().split('\n').reverse();
    const out = [];
    for (const l of lines) {
      let e; try { e = JSON.parse(l); } catch { continue; }
      if (missesOnly && !(e.action === 'none' || e.kind === 'unclear' || e.error)) continue;
      out.push(e);
      if (out.length >= limit) break;
    }
    return out;
  } catch { return []; }
}

module.exports = { log, recent };
