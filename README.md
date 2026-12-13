# CivicVoice

**Say it. File it. Track it. · குரல் கொடுங்கள், குறை பதிவாகும்**

Report a civic problem (roads, water, drainage, street lights, garbage, open manholes) by **speaking Tamil, English or both**. CivicVoice fills the complaint form, reads it back in one line, files it with a reference number, and follows it until it is fixed: status by voice, engineer updates, and reopen if it was not fixed. Tamil Nadu first.

> **Independent prototype.** Not connected to, or endorsed by, any government. Complaints stay inside CivicVoice. Department mappings in the config are mock and must be verified before real use.

## Run it (2 minutes)

Needs **Node 22+** and **Chrome or Edge**. No `npm install`: zero dependencies.

```bash
git clone https://github.com/Pravin-19/CivicVoice.git
cd CivicVoice
git checkout round3
node server.js
```

Open **http://localhost:3000** (citizen app) and **http://localhost:3000/staff.html** (engineer / Chief Engineer). Allow the microphone.

**Voice key (recommended):** for Tamil speech, the Tamil voice and the AI, set a Sarvam AI key before starting:

```bash
# Windows PowerShell
$env:SARVAM_API_KEY="your-key"; node server.js
# macOS / Linux
SARVAM_API_KEY=your-key node server.js
```

**No key? It still runs.** It falls back to browser speech, the browser voice and word rules, and the typed box always works. All settings are listed in `.env.example`. A `docker-compose.yml` is included (`docker compose up --build`), but it was not re-tested for Round 3; `node server.js` is the tested way.

## Try it (by voice)

1. Say **"CivicVoice"** (or tap the mic), wait for the beep, then speak, for example:
   *"Ooty Street 3-ல street light நேத்து night-ல இருந்து எரியல"* or *"Big pothole near Guindy signal in Chennai"*.
2. It reads it back: say **"ஆமா" / "yes"**, or correct it by voice ("இல்ல, drain overflow").
3. Review page: *"இது ரொம்ப அவசரம்"*, *"my name is Pravin, phone 98765 43210"*, then **"submit"**.
4. *"என் complaints track பண்ணு"* → *"first ticket open பண்ணு"* → *"நிலைமை என்ன?"*.
5. Engineer page: *"முதல் ticket open பண்ணு"*, *"வேலை ஆரம்பி"*, *"முடிஞ்சது"*, *"Chief Engineer பக்கம்"*.

Other things you can say anywhere: *"Can you say it in English?"*, *"explain this page"*, *"go back"*, *"உதவி"*. You can also talk over the app while it is speaking.

## What we built (on top of the speech and AI APIs)

- **A voice agent on every page** (Home, Record, Review, Track, Status, engineer board) that understands Tamil, English and Tanglish, with commands checked against the page you are on.
- **Rules first, AI second:** config word lists and official place data answer most turns. The AI (Sarvam) is used only when the rules are unsure, and its output is accepted only if it matches what you actually said, so it cannot add facts.
- **Landmark → district and taluk** from LGD data (38 districts, 317 taluks, everyday names like Ooty and Kovai).
- **Conversation features:** one-line read-back, comparing a first and second description (replace vs add), name check, delete with confirm, reopen by voice, a confirmation before opening a ticket, talk-over, noise-aware recording, keeps listening until 5 s of silence, ask twice then offer typing.
- **Engineer board:** start work, mark done (photo optional), Chief Engineer escalation view, all by Tamil voice.
- **Voice log** at `/voice-log.html`: every sentence heard and what the app did with it.

Speech: Sarvam `saaras:v4` (speech to text, code-mix), `bulbul:v4` (voice), `sarvam-105b` (AI). Providers can be swapped by settings (`STT_PROVIDER`, `TTS_PROVIDER`, `LLM_PROVIDER`).

## If something fails

| Failure | What happens |
|---|---|
| Speech key missing or service down | Browser speech + typed box; the app never crashes |
| AI down | Word rules still fill the form and run commands |
| Misheard | Read-back, correction by voice; after 3 misses it offers typing |
| Weak network | ~3 KB/s voice upload, text always on screen, drafts saved on the phone |

## Tests

```bash
node --test                      # 67 unit and API tests
node docs/round3/edge-run.js     # 100 live edge-case checks against a running server (Tamil, English, Tanglish, bad input)
```

The latest edge run passed 100/100 (report: `docs/round3/EDGE-TEST-REPORT.md`). Live checks use synthetic Sarvam voices, not human speakers.

## Project layout

`server.js` (static files + JSON API) · `lib/` (`sarvam.js` speech, `command.js` page commands, `dialog.js` conversation, `pageagent.js` page AI, `places.js` LGD matching, `extract.js` rules, `llm.js` grounded AI, `store.js` data) · `public/` (citizen app, staff board) · `config/tamil_nadu.json` (all words, phrases and departments; one file per state) · `docs/round3/` (pitch deck `deck/CivicVoice.pptx`, pitch script, test reports, voice pipeline notes).

## Known limits

- Tested with synthetic voices and one speaker, not yet with many real users or a noisy street.
- The "CivicVoice" wake word uses the browser's speech service (needs internet). Tapping the mic always works.
- No login yet (demo roles); citizen phone login and engineer email + OTP are next.
- Tamil Nadu is the only complete state; Karnataka is a stub that shows how a state is added without code changes.
