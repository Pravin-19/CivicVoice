# CivicVoice (hackathon prototype)

Voice-first civic complaint app for India, launching in Tamil Nadu. Hackathon: India Runs on Voice, Round 2.
Deadline: submit once by 30 Nov 2026, 11:59 pm IST. Owner: Pravin (solo).

## Status
Written and tested outside Docker: `node --test` (23 unit/API tests) passes; a headless-browser run with fake speech, a fake microphone and a mock Wispr server passed 23 UI checks.
NOT yet verified: the Docker build, real Chrome/Edge Tamil speech, the live Wispr API (needs an approved key). Your job is to run, test and make SMALL fixes. Do not rewrite.
Branding rule: never use "Government of India", state government names, emblems or seals as branding; keep the independent-prototype disclaimer.

## How to work (keeps token use low)
0. First session only: read HANDOFF.md (decisions and history from the planning chat). Do not reopen its decisions.
1. Read only this file, then the current task in TASKS.md, then ONLY the SPEC.md sections it names. Do not read the whole repo.
2. One task per session. Finish, run its "done when" check, tick it in TASKS.md, stop.
3. No exploring, refactoring, new features or new dependencies.
4. Fix errors in one pass: `docker compose logs --tail 50`, change the smallest thing, re-run.
5. Never paste or read large files. Short answers; one line of summary at the end.

## No hallucination (applies to you AND to the app)
- Never invent facts, numbers, statistics, URLs, helpline numbers, department names, API or library behaviour, file contents or test results. If you do not know, say "I don't know" or write `TODO verify`, and ask Pravin.
- Never say something works or is done unless you ran the check in this session and saw the output. If you could not run it, say so plainly.
- Never claim a feature that is not implemented (README, deck, video script).
- Every number in the deck needs a source link, or is labelled "estimate" or "target".
- Department names and helplines in config are mock unless verified from an official source; keep the "(mock mapping, verify)" labels.
- The app only reports what the user actually said. A missing field is asked for, never guessed. Optional AI output is accepted only if grounded in the user's words (lib/llm.js).
- Do not weaken a test to make it pass.

## Hard rules (the submission fails otherwise)
- Public GitHub repo, docker-compose.yml, app on port 3000 showing the real main screen.
- Must start with `docker compose up` and NO .env and NO secret keys. Missing key = shows "key not set", never crashes.
- .env.example lists every variable with placeholder values. Never commit real keys.
- Own code, 300+ lines (currently about 1,300). Zero npm dependencies: Node 22 built-ins + plain HTML/JS.
- Voice is the main input. The typed box is a fallback only.
- Never claim anything is submitted to a government system. Keep the prototype disclaimer.
- No Tamil/Chennai/state logic in code; it lives in config/<state>.json.

## Layout
server.js (static + API) · lib/extract.js (keyless extractor) · lib/llm.js (optional, grounded) · lib/wispr.js (optional Wispr speech, WISPR_API_KEY) · lib/store.js (JSON file) · config/*.json · public/{index.html,app.js,style.css} · test/ · data/ (runtime, gitignored)
Run tests: `node --test`
