# CivicVoice: Round 3 handoff (written 2026-12-11)

Read this first if you are a new assistant or a new session picking up the work.
Also read `CLAUDE.md` (rules) and `docs/round3/PLAN.md` (Round 3 plan). Do not reopen decisions listed here.

## 1. Project in one paragraph

CivicVoice is a voice-first civic complaint web app for India. It launches with Tamil Nadu and has a Karnataka demo stub.
- A citizen speaks the problem (Tamil, English or both), checks the form, submits, and tracks it.
- A department engineer works the ticket and uploads a photo of the finished work. The citizen then confirms it is fixed or reopens it.
- A Chief Engineer sees escalations (view only).

The owner is Pravin (solo), entering the Scaler × Wispr Flow "India Runs on Voice" hackathon.
- Round 2 was submitted from branch `main`.
- Round 3 is an in-person finale on 13 Dec 2026 in Bengaluru, where the prototype becomes a finished product.

## 2. Where the code is

- **Folder:** `D:\Pravin_Hackathons\civicvoice-kit\civicvoice`
- **Branch:** `round3`. `main` is the Round 2 submission; do not change it.
- **State:** ALL Round 3 work is **uncommitted and not pushed**. Pravin said: do not commit or push until he says so.
  - Modified: `.env.example`, `.gitignore`, `config/karnataka.json`, `config/tamil_nadu.json`, `lib/store.js`, `public/app.js`, `public/index.html`, `public/style.css`, `server.js`, `test/api.test.js`
  - New: `public/staff.html`, `public/staff.js`, `public/staff.css`, `public/lightbox.js`, `config/data/chennai_gcc.json`, `docs/round3/*`, `data-src/*`
  - `data-src/lgd/` is gitignored (raw LGD downloads, about 258 MB). `data-src/gcc/` holds the GCC ward and zone GeoJSON; it is not gitignored yet, so decide before committing.
- **Run:** `node server.js` (port 3000 by default), or `docker compose up`.
- **Tests:** `node --test`. Currently **37 pass, 0 fail**.
- **Local test server used during the session:**
  `PORT=3007 DATA_DIR=<scratchpad>/cvdata SLA_DEMO_MINUTES=1 node server.js`
  The data lives in a temp folder, not in the repo. `SLA_DEMO_MINUTES=1` makes 1 "hour" pass in 1 minute.

## 3. Hard rules (from CLAUDE.md; the submission fails otherwise)

- Zero npm dependencies: Node 22 built-ins plus plain HTML, CSS and JS.
- Must start with `docker compose up` with **no `.env` and no keys**. A missing key shows "key not set" and never crashes.
- `.env.example` lists every variable with placeholder values. Never commit real keys.
- Voice is the main input; typing is the fallback.
- Never claim anything is submitted to a government system. Keep the "Independent prototype" disclaimer. No government emblems or state names used as branding.
- No Tamil, Chennai or state logic in code: it belongs in `config/<state>.json`. Karnataka inherits missing keys from Tamil Nadu; phrases inherit English only.
- Never invent facts. Department mappings and helplines stay labelled "(mock mapping, verify)" unless verified.
- Never weaken a test to make it pass.
- Another participant's project ("NammaKural") is **reference only**. Copy none of its content, code, data or wording, and never use credentials found in it.

## 4. Architecture

| File | Role |
|---|---|
| `server.js` | Static files plus JSON API. Optional HTTPS when `HTTPS_PORT` is set and a cert exists (off by default). |
| `lib/store.js` | JSON file store (`DATA_DIR/complaints.json`, seeded from `config/seed.json`). Ticket state machine. |
| `lib/extract.js` | Keyless rule-based extractor (problem type, landmark, urgency). |
| `lib/llm.js` | Optional AI model (OpenAI-compatible); output accepted only if grounded in the user's words. |
| `lib/wispr.js` | Optional Wispr speech-to-text (`WISPR_API_KEY`); otherwise browser speech. |
| `config/tamil_nadu.json` | Languages, phrases (ta/en), issue types, departments, helplines, districts, wake words, and so on. |
| `config/karnataka.json` | Demo stub (kn/en). Inherits from Tamil Nadu; `districts: []` and `helplines: []` on purpose. |
| `config/data/chennai_gcc.json` | Greater Chennai Corporation departments, zones and ward ranges (not yet used by the app). |
| `public/index.html`, `app.js`, `style.css` | Citizen app (single page with screens: home, record, review, track, status). |
| `public/staff.html`, `staff.js`, `staff.css` | Engineer and Chief Engineer pages. |
| `public/lightbox.js` | Shared photo viewer used by the citizen pages and the staff page. |

### API (server.js)

- `GET /api/info`, `GET /api/config?state=`, `POST /api/intent`, `POST /api/extract`, `POST /api/transcribe`
- `GET /api/complaints` (all), `GET /api/complaints/latest`, `POST /api/complaints` (create)
- `POST /api/complaints/:ref/(start|done|resolve|reopen)`
- `GET /api/staff/tickets?state=&department=`
  - With `department`: that department's tickets.
  - Without it: the escalation board (only tickets that have flags).
  - The phone number is masked.

### Ticket flow (lib/store.js)

1. **Filed → Assigned:** automatic on create.
2. **In progress:** the engineer presses Start.
3. **Done:** the engineer adds a note and at least 1 photo; without both the server returns 400.
4. **From Done, the citizen chooses:**
   - **Resolve → Closed.**
   - **Reopen → Reopened**, which goes back to the same engineer. This is allowed **only once** (`max_reopens: 1`). A 2nd reopen returns 409 and asks for a new complaint; the reopened ticket is already on the Chief board.
- **Chief board flags:** `reopened`; `overdue` (not Done more than 24 h after assignment, from `escalate_after_hours`); `locked` (reopened 3 times).
- Each record stores: `state`, `district`, `landmark`, `urgency`, `description`, `photos[]` (up to 5, base64 data URLs), `name`, `phone`, `history[]`, `reopen_count`, `assigned_at`.

## 5. What was built in Round 3 (all tested locally)

### Staff pages (`/staff.html`)
- **Engineer:**
  - Pick a department. KPI tiles; filters: To do, New, In progress, Reopened, Waiting for citizen, Closed.
  - Ticket detail shows the citizen's words, photos, history and a masked phone.
  - Start work, then Mark work done (note by typing or dictation, plus photos, required).
- **Chief Engineer:** view-only escalation board (reopened, over 24 h, reopened 3 times).
- **Department mapping (mock, verify):** road_damage→roads; drainage and open_manhole→storm_water; garbage→solid_waste; streetlight→electrical; water_supply→water; other→general.

### Citizen app changes
- **Wake word "CivicVoice":**
  - On page load, asks for the microphone, then listens only for the wake word.
  - The wake listener uses `wake_language` (en-IN) and fuzzy matching (edit distance 2 or less, plus a `wake_words` list in config). A beep plays when it triggers.
  - It pauses while the app listens or speaks, restarts itself, and has a 3-second watchdog.
  - The header pill shows its state. On phones 480 px or narrower it is a round mic icon.
  - `?wakedebug=1` shows what Google heard.
  - **Behaviour per page:**
    - Home: opens Record.
    - Record and Review: the normal flow.
    - Track: a complaint number highlights that card; "All", "Open", "Closed" or "Drafts" switches the tab.
    - Status: "what is the status" is answered; yes/no confirms or reopens (the reopen form is prefilled).
    - **Only Home navigates.** No other page jumps unless an AI model is added later.
  - In Tamil or Auto mode, words said in the same breath as the wake word are dropped (the English listener can't write Tamil). Say "CivicVoice", wait for the beep, then speak.
- **Record page:**
  - Two columns. The step note names the state's languages from config.
  - Spoken or typed text is **appended**, never replaced. Clear resets.
  - No photo step on this page; photos are added on Review.
  - When the problem and location are known, it says "Say more or tap Next".
- **Check and submit:**
  - Fields: Problem, Urgency, Where (street, area, village or panchayat), **District** (38 Tamil Nadu districts from LGD, with Tamil names; required; filled automatically only if a district name was said), **State** (read-only), description, up to 5 photos, name, phone.
  - The "urgent" box is orange ("This looks highly urgent").
  - **Helplines filtered by problem and district.** Config: `helplines[].issues` and `helplines[].districts`.
    - 1913 (GCC): Chennai only, road, drainage, manhole, garbage and streetlight problems.
    - 1916 (CMWSSB): Chennai only, water, drainage and manhole problems.
    - 1100 (CM Helpline): everywhere.
- **Track page:**
  - Title row with the mic at the right; Total, Open, Closed and Drafts tiles.
  - Tabs All / Drafts / Open / Closed. "All" lists drafts, then open, then closed, newest first.
  - Cards wrap in a grid (4 per row on a laptop, more on wide screens, 1 on a phone); no horizontal scroll anywhere.
  - Shows only the **chosen state's** complaints. Searching another state's number says which state it belongs to.
- **Drafts:**
  - Saved in localStorage (`cv-drafts`, per state) when you leave Record or Review without submitting.
  - Tap a draft to continue it.
  - A small delete button (bottom-right, visible on hover; always visible on touch) asks for confirmation, then deletes.
- **Status page:**
  - 5 steps on one line (Tamil label with English below; scales down on phones).
  - Meta chips: District, Urgency, Department, Filed, "Reopened X of 3".
  - Card-style timeline with photos.
  - The **left card is pinned (sticky, top 16 px) on screens 768 px or wider** while the history scrolls. The right column has a minimum of one screen height. New complaint sits under the history; Back sits under the card. The footer is hidden on this page at those widths.
  - After 3 reopens, "Still not resolved" is shown **disabled**, with an orange note that it was escalated to the Chief Engineer.
- **Navigation:**
  - Back uses a stack (`NAV`), so it returns to the page you came from.
  - Discard returns to where the complaint was started (Track or Home).
  - After submitting, Back skips the finished form.
- **Refresh:**
  - Track and Status reopen on the same page; the screen, complaint number and Back history are kept in sessionStorage.
  - Record and Review warn before refreshing (`beforeunload`; Chrome uses its own wording) and restore the draft afterwards.
- **State picker lock** (greyed out, no lock icon, tooltip explains):
  - Locked on Check and submit, on Status, and on Record once anything is said, typed or being recorded (Clear unlocks it).
  - Free on Home, Track and an empty Record page.
  - The chosen state is remembered in localStorage (`cv-state`).
- **Photo viewer (`lightbox.js`):**
  - Click any `.thumb img` to open it centred, fitted to the screen (small photos enlarged up to 3×).
  - Previous/next, keyboard and swipe; close with ×, Esc or a click outside.
  - Used on the citizen pages and the staff page.
- **Layout:** the wide layout uses up to 1280 px (Track up to 1680 px). The disclaimer bar is centred. Responsive breakpoints are at 900, 768, 700, 600 and 480 px.

### Data gathered for location routing (not wired into the app yet)
- **LGD (lgdirectory.gov.in):** Tamil Nadu districts, taluks, villages, local bodies (ULB, PRI, TLB), wards, and pincode mappings. They are under `data-src/lgd/`; downloading needs captchas, which Pravin solved.
  - Chennai district has LGD code 568. Greater Chennai Corporation is local body 252294, with 200 wards.
- **GCC GeoJSON** (`data-src/gcc/`): 200 ward polygons and 15 zone polygons, from chennaicorporation.gov.in.
- **Gaps:** the LGD localities list is empty for Tamil Nadu, the LGD pincode map is incomplete, and the TNGIS API is unreachable.

### Added after the first handoff (12 Dec)
- **User | Agent switch** in both headers (citizen app ⇄ `/staff.html`).
- **Optional Supabase sign-in** (phone number + SMS code) for citizens and staff, with roles from `app_metadata`. It is off unless `SUPABASE_URL` and `SUPABASE_ANON_KEY` are set. See `docs/round3/SUPABASE-SETUP.md`. Files: `lib/auth.js`, `public/auth.js`, `test/auth.test.js`; plus small changes in server.js, store.js (`user_id`), app.js, staff.js, `.env.example` and docker-compose.yml.
- **Unique IDs:** each complaint has a hidden UUID `id`, a `user_id`, a `reporter` code (U-XXXX), and a `status_code`. Each history entry has `id`, `seq` and `from`. Old data is upgraded on load and CV numbers do not change. Citizen and engineer see the same CV number. See `docs/round3/IDS.md`.
- **Reopen limit is 1** (`MAX_REOPENS` and config `max_reopens`, checked equal by a test).
- **Agent page ticket view** is a full page: details and actions left (pinned when it fits), history right, Back under the card, browser Back works.
- **Unsaved-work popup on the Agent page:** a typed note or photos plus a change of department, role, Back or link opens "Save draft / Discard / Stay". Drafts are per ticket in localStorage `cv-staff-drafts` and restored when the ticket is reopened.
- **Voice on the Agent page:** `public/staff-voice.js` (wake pill, heading mics, spoken replies) and `lib/command.js` (rules) via `POST /api/staff/command`. The optional AI model (`llm.command`) is used only when the rules return none, and its answer is grounded. Commands: open CV n, start work, note text, mark done, go back, filters, department names, chief/engineer, status, help.
- The Supabase MCP server is in `.mcp.json` (project scope). It needs a Claude Code restart and an OAuth sign-in in a terminal (`claude /mcp`).

## 6. Verified vs not verified

- **Verified in this session:**
  - `node --test` 24/24.
  - Every UI flow above, in a headless browser with **simulated** speech.
  - Layouts at 360, 412, 768, 1280×600, 1366×640 and 1440×900 px.
- **NOT verified:**
  - Real voice in Chrome with Pravin's microphone. The wake word was partly tested by Pravin and needed fixes; it has not been retested since the English listener change.
  - Android Chrome (continuous listening may behave differently).
  - Docker build after these changes.
  - The live Wispr API and the AI model.
- **Phone over Wi-Fi:** Chrome blocks the microphone on `http://192.168.x.x`; it needs `https://` or `localhost`. Pravin decided to test voice on the phone after deploying to an https host.
- **Hosting:** the app needs a running Node server, so GitHub Pages will not work. Use a Docker or Node host (for example Render, Railway or Fly.io).

## 7. Open items and next steps (in order)

1. Pravin reviews and tells you whether to commit (branch `round3`); do not push without his OK. Decide whether to gitignore `data-src/gcc/`.
2. Optional HTTPS code in `server.js`: Pravin was asked whether to keep or remove it. It is off by default and harmless.
3. Deploy to an https host and test the wake word and speech on a laptop and an Android phone; use `?wakedebug=1` to add any misheard spellings to `wake_words`.
4. Check that `docker compose up` still builds and starts with no `.env`.
5. Location routing: build the Chennai lookup from LGD and GCC data (place, pincode or GPS → ward, zone, local body), possibly GPS point-in-polygon with the GCC ward GeoJSON. Never guess a ward; ask when unsure.
6. README "What works, with proof" and "What doesn't work yet"; TEST-EVIDENCE.md with a real voice test; NOTICE crediting LGD and GCC data.
7. Possibly link the staff page from the citizen app (currently opened directly at `/staff.html`).

## 8. Known small things

- CV-0004 and CV-0005 in the local test data have dummy, broken photos from testing (shown as "Photo"). This is not a code bug.
- Test data lives in a temp scratchpad folder; it is lost if that folder is cleared. `config/seed.json` re-seeds on an empty `DATA_DIR`.
