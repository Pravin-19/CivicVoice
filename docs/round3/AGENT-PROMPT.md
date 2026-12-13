# Prompt for the next coding agent: CivicVoice (Round 3)

Copy everything below into the new coding assistant.

---

You are continuing work on **CivicVoice**, a voice-first civic complaint web app for India (launching in Tamil Nadu). The owner is Pravin, a solo developer. It is built for the Scaler × Wispr Flow "India Runs on Voice" hackathon. Round 2 was submitted. **Round 3 is the in-person finale on Sunday 13 Dec 2026** (Scaler campus, Electronic City, Bengaluru), with a 5-hour build sprint on the day.

## Where the code is
- **Folder:** `D:\Pravin_Hackathons\civicvoice-kit\civicvoice` (Windows laptop). Git repo; current branch **`round3`**. `main` is the Round 2 submission: do not change it.
- **Nothing from Round 3 is committed or pushed.** All work is uncommitted on `round3`. **Do not commit, push, or touch GitHub unless Pravin explicitly asks.**
- **Read these first, in order:**
  1. `CLAUDE.md` (rules)
  2. this file
  3. `docs/round3/HANDOFF-ROUND3.md` (detailed history)
  4. `docs/round3/IDS.md` (complaint IDs)
  5. `docs/round3/SUPABASE-SETUP.md` (optional sign-in)
  6. `docs/round3/PLAN.md` (Round 3 plan)
  7. `docs/round3/VOICE-PIPELINE.md` (Sarvam speech in/out, AI model, LGD place matching, voice page commands; real-audio test results)
  Do not reopen decisions recorded there.

## How to run and test
- **Run:** `node server.js` (port 3000), or `PORT=3007 node server.js`.
  - Citizen app: `http://localhost:3007/`
  - Agent (staff) page: `http://localhost:3007/staff.html`
- **Test data used during development:**
  `PORT=3007 DATA_DIR="C:/Users/Admin/AppData/Local/Temp/claude/d3d5ba905d79626f/ec131848-7356-4bb6-beb7-9489ae8f855a/scratchpad/cvdata" SLA_DEMO_MINUTES=1 node server.js`
  - This is a temp folder; a backup from before the ID upgrade is `complaints.before-ids.json` beside it.
  - `SLA_DEMO_MINUTES=1` makes one "hour" pass in one minute.
  - An empty `DATA_DIR` re-seeds from `config/seed.json`.
- **Tests:** `node --test`. Currently **63 pass, 0 fail**. Never weaken a test to make it pass.
- **Microphone:** browsers allow it only on `https://` or `localhost`. So voice works on the laptop at localhost but not on a phone over Wi-Fi `http://192.168.x.x`. Pravin chose to test phone voice later on an https host.

## Hard rules (from CLAUDE.md, still in force)
- **Zero npm dependencies:** Node 22 built-ins plus plain HTML, CSS and JS. No frameworks, no SDKs (Supabase is reached through its REST API with `fetch`).
- **Runs with no keys:** every key is optional. A missing key shows "key not set" and never crashes. `.env.example` lists every variable with placeholders; never commit real keys. (The finale FAQ dropped the docker-compose requirement, but keep `docker compose up` working.)
- **Voice is the main input;** typing is the fallback.
- **Honesty:**
  - Never claim anything is sent to a government system; keep the "Independent prototype" disclaimer; no government emblems or state names used as branding.
  - Never invent facts, helplines, department names, numbers or API behaviour; keep "(mock mapping, verify)" labels; write `TODO verify` when unsure.
  - The app only reports what the user actually said. A missing field is asked for, never guessed. AI output is accepted only if grounded in the user's words.
- **No state logic in code:** Tamil Nadu, Chennai and other state specifics live in `config/<state>.json`. Karnataka is a demo stub that inherits missing keys from Tamil Nadu.
- **Another team's project ("NammaKural") is reference only.** Copy nothing from it, and never use credentials found in it.
- **Keep answers short.** Pravin is non-technical about internals, so explain in plain words what changed and how to test it.

## Architecture (about 4,400 lines)
| File | Role |
|---|---|
| `server.js` | Static files plus JSON API. Optional HTTPS when `HTTPS_PORT` is set and a cert exists. |
| `lib/store.js` | JSON file store (`DATA_DIR/complaints.json`), ticket state machine, IDs, old-data upgrade (`migrate`). |
| `lib/extract.js` | Keyless rules: problem type, place, urgency, yes/no intents. |
| `lib/llm.js` | Optional AI model (OpenAI-compatible; `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL`). `refine()` for complaints, `command()` for Agent-page voice; both grounded. |
| `lib/wispr.js` | Optional Wispr speech-to-text (`WISPR_API_KEY`); otherwise browser speech. |
| `lib/auth.js` | Optional Supabase sign-in check (`SUPABASE_URL`, `SUPABASE_ANON_KEY`); off without them. |
| `lib/command.js` | Agent-page voice command rules. |
| `config/tamil_nadu.json` | Languages, Tamil/English phrases, issue types, departments (mock), helplines (by issue and district), 38 LGD districts, wake words, `max_reopens: 1`, `track_words`. |
| `config/karnataka.json` | Demo stub (Kannada and English). |
| `config/seed.json` | Sample complaints. |
| `config/data/lgd_states.json` | All 36 states and UTs with LGD codes (from lgdirectory.gov.in, 12 Dec 2026). |
| `config/data/chennai_gcc.json` | GCC zones and wards (not used yet). |
| `public/index.html`, `app.js`, `style.css` | Citizen app, one page with screens: home, record, review (Check and submit), track, status. |
| `public/staff.html`, `staff.js`, `staff.css` | Agent page: Engineer and Chief Engineer. |
| `public/staff-voice.js` | Agent-page voice: wake word, mic buttons, spoken replies. |
| `public/auth.js` | Shared phone-OTP sign-in screen (only when Supabase keys are set). |
| `public/lightbox.js` | Shared photo viewer. |
| `test/*.test.js` | api, auth, command, extract and wispr tests. |
| `data-src/lgd/` (gitignored), `data-src/gcc/` | Raw LGD and GCC downloads for future location routing. |

**API endpoints:**
- `GET /api/info`: engines, states, LGD `picker`, auth info
- `GET /api/config?state=`
- `POST /api/intent`, `POST /api/extract`, `POST /api/transcribe`
- `GET /api/me`
- `GET /api/complaints`, `GET /api/complaints/latest`, `POST /api/complaints`
- `POST /api/complaints/:ref/(start|done|resolve|reopen)`
- `GET /api/staff/tickets?state=&department=`: phone masked, `user_id` removed
- `POST /api/staff/command`

## What exists now (all tested locally)
**Ticket flow**
- Filed → Assigned (automatic) → In progress (engineer Start) → Done (needs a note and at least 1 photo) → citizen **Resolve** = Closed, or **Reopen** = Reopened.
- **Reopen is allowed only once.** A second reopen returns 409 and asks for a new complaint.
- Chief Engineer board flags: `reopened`; `overdue` (more than 24 h); `locked` (reopen used).

**IDs**
- Each complaint has a hidden UUID `id`, a public `reference` (CV-0012, the same for citizen and engineer, one global counter, never duplicated on one server), `user_id` (Supabase user or null), `reporter` code (U-7F3C), and `status_code` (FILED, ASSIGNED, IN_PROGRESS, DONE, CLOSED, REOPENED).
- Each history entry has `id`, `seq` and `from`.
- Decision: keep `CV-0012`; do not put the district in the number (voice reliability, and districts can change). Show the district next to it instead.

**Citizen app**
- **Wake word "CivicVoice":** browser speech in `en-IN` with fuzzy matching; `?wakedebug=1` shows what was heard. Only Home navigates (to Record); other pages handle speech themselves.
- **Record:** speech and typing append to the text.
- **Check and submit:** District (38 LGD districts, required) and State; "highly urgent" box; helplines filtered by issue and district.
- **Track:** All / Drafts / Open / Closed, wrapping grid, filtered by state; drafts in localStorage with hover delete.
- **Status:** 5 steps, card timeline; left card sticky at 768 px and wider.
- **Navigation:** Back stack; Discard returns to where you started; refresh keeps Track and Status and warns on Record and Review.
- **State picker:** lists all 36 LGD states; only Tamil Nadu is selectable (states with a full, non-stub config), the rest show "(coming soon)". Locked on Review, on Status, and once a complaint is started on Record.
- **Header:** User | Agent switch. Tap any photo for the viewer.

**Agent page (`/staff.html`)**
- Engineer works one department's tickets; Chief Engineer has a view-only escalation board. Department mapping is a mock.
- **Opening a ticket shows a full ticket page:** details and actions on the left (pinned when it fits), status history on the right, Back to tickets, and browser Back works.
- **Unsaved-work popup:** a typed note or photos plus a change of department, role, Back or link opens "Save draft and continue / Discard and continue / Stay here". Drafts are kept per ticket (localStorage `cv-staff-drafts`).
- **Voice:** "Say CivicVoice" pill and heading mics. Commands: open CV n, to do / reopened / closed, department names, start work, dictated note, mark done, go back, chief/engineer, status, help. Rules first; the AI model only when the rules return none.
- **Header:** one row with a compact department picker.

**Optional sign-in (Supabase phone OTP)**
- Off unless `SUPABASE_URL` and `SUPABASE_ANON_KEY` are set (never the service_role key).
- Citizens see only their own complaints; engineers only their department (`app_metadata.role` / `department`); the Chief only views.
- Tested only against a local stand-in, **not** against the real project or real SMS. Recommendation: keep it off for the live demo.

## Known gaps and next steps (in priority order)
1. **Real voice test in Pravin's Chrome on localhost**, on both the citizen app and the Agent page. Add misheard wake-word spellings to `wake_words` (use `?wakedebug=1`).
2. **Bug to know about:** `.gitignore` had `data/`, which also hid `config/data/`. It was changed to `/data/` (root only) on 12 Dec, so `config/data/*.json` will be included in a future commit. Check this before any commit.
3. Optional HTTPS code in `server.js`: Pravin hasn't decided whether to keep it (off by default, harmless).
4. **For the finale's 5-hour sprint (judging: build depth 50%, live reliability 20%, voice-first 15%, user fit 15%):** Chennai ward and zone lookup from `data-src/gcc` GeoJSON (point in polygon, never guess a ward); README "What works / What doesn't"; test evidence; pitch.
5. **After the finale:** move complaints to Supabase Postgres (UUID key, per-state/year sequence such as `CV-TN-26-00123-7` with a check digit, `complaint_events` table, row-level security).

## Tools already set up on this laptop (Claude Code)
- **MCP:** `livekit-docs` (user scope, connected); `supabase` in the project's `.mcp.json` (needs one-time approval and authentication by Pravin).
- **Skills** in `~/.claude/skills`: 10 LiveKit Agent Skills and 2 Supabase skills. The app does not use LiveKit; that would be post-finale work.

## How to work
- Make small, tested changes. Run `node --test` after each.
- Check UI changes at 360, 768, 1280 and 1440 px.
- Restart the server after changing `server.js` or config (config is read at startup).
- Report plainly what changed, what was tested, and what was not.
