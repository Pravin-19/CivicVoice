# HANDOFF: context from the planning chat (read once, then work from TASKS.md)

Owner: Pravin V (solo), Chennai. Hackathon: Scaler x Wispr Flow "India Runs on Voice", Round 2.
Deadline: submit ONCE by 30 Nov 2026, 11:59 pm IST. Submit is final.

## Submission requirements (from the hackathon page)
1. Public GitHub repo with docker-compose.yml; app on a port showing the real main screen; starts with NO .env and NO keys ("key not set" is fine); .env.example with placeholders; 300+ lines of own code.
2. YouTube demo, public or unlisted, 3 minutes max (Drive/Vimeo rejected).
3. Pitch deck PDF, text read not images, max 30 pages / 10 MB. Must cover: problem and solution; who it is for and how many (addressable market); dependencies (voice tools, models, APIs) and what happens if they get costly or stop; launch plan / first users.
4. Live link optional (small bonus). Round 1 is not scored. Round 3 continues the same idea.

## Idea (final)
CivicVoice: report a civic problem (pothole, drainage, garbage, streetlight, water supply, open manhole) by speaking Tamil or English; it fills a structured complaint, reads it back, files it with a reference number, answers "En complaint ennachu?" with the status, and reopens if closed without a proper fix. Launch Tamil Nadu (demo: OMR, Chennai); other states via config (Karnataka stub).
Real examples Pravin gave: OMR potholes (his daily route); a Sholinganallur stretch fixed after an Instagram post (his account, unverified); Ooty water supply every few days (his own discussion with residents and government employees, plus DT Next Apr 2024: 36 wards, about 27,636 houses).

## Decisions already made (do not reopen)
- Zero npm dependencies, Node 22, JSON file store, rule-based extraction (keyless). Optional AI (LLM_*) and optional Wispr speech (WISPR_API_KEY) only when keys are set.
- Do NOT brand as "Government of India" or use government names/emblems (Emblems and Names Act, 1950; also misleading). Keep the independent-prototype disclaimer.
- Wispr API: per its docs, access is by approval (enterprise@wisprflow.ai); keys from platform.wisprflow.ai. Not confirmed that Flow Pro includes it. Integration is built and tested only against a mock.
- Browser speech: explicit Tamil/English buttons (Auto mode removed because it misheard), up to 5 alternatives scored server-side, no wrong-language TTS voice.
- Department mappings in config are MOCK. Helplines 1913 (GCC), 1916 (CMWSSB), 1100 (CM Helpline) were found in news sources; verify on official sites before the deck.
- Demo browsers: Chrome or Edge. Brave may block speech.

## Status at handoff
- `node --test`: 23/23 pass. Headless UI test (fake speech, fake mic, mock Wispr): 23/23 pass. Done in a cloud sandbox.
- Files are on the laptop at D:\Pravin_Hackathons\civicvoice-kit\civicvoice.
- NOT yet verified: Docker build on the laptop (Docker runs inside WSL), real-voice accuracy, live Wispr.
- Pravin reported earlier that browser (Google) recognition was inaccurate for Tamil and English; v2 changes above were made for that. Retest.

## Running Docker on this laptop
Docker is inside WSL. From PowerShell:
`wsl -- bash -lc "cd /mnt/d/Pravin_Hackathons/civicvoice-kit/civicvoice && docker compose up --build"`
If "Cannot connect to the Docker daemon": `wsl -- sudo service docker start` first. Open http://localhost:3000 in Chrome/Edge on Windows.

## Still to do (in order)
T1 Docker check, T2 real voice test, T3 config-only fixes, T4 public GitHub + clean-clone test, T5 demo video, T6 deck (sourced numbers only), T7 submit early. See TASKS.md.
