# CivicVoice

A voice-first civic complaint assistant for India, launching in Tamil Nadu. You speak a problem in Tamil or English, CivicVoice fills in a structured complaint, reads it back, files it, gives a reference number, and later answers "what is the status?" by voice.

**Independent prototype.** Not connected to, or endorsed by, any government. Complaints stay inside CivicVoice. Department names in the config are mock mappings to verify before real use.

## Run

```
docker compose up --build
```

Open http://localhost:3000 in **Chrome or Edge** and allow the microphone. It starts with no `.env` and no keys.

**Windows with Docker in WSL:** open your WSL (Ubuntu) terminal, `cd` to the project folder (a Windows folder is under `/mnt/c/...`), run the command above, then open http://localhost:3000 in Chrome or Edge on Windows. The page must be opened as `localhost` (or HTTPS) or the browser blocks the microphone.

Without Docker: `node server.js` (Node 22 or newer, no dependencies).

## Speech engines
- **Browser speech (default, no key).** Uses the browser's built-in recognition and voices. Pick the language you will speak with the தமிழ் / English buttons; recognition is much worse when the button does not match what you speak. The app sends up to five guesses from the browser and keeps the one it understands best. If the device has no voice for the chosen language, replies are shown as text instead of being read in the wrong voice.
- **Wispr Flow (optional).** Set `WISPR_API_KEY` in `.env`. The browser records your speech as 16 kHz WAV, the server forwards it to the Wispr REST API (key never reaches the browser) with local place names as dictionary hints, and the text goes through the same flow. If Wispr fails, the app switches back to browser speech. Per the Wispr API docs, API access is by approval (enterprise@wisprflow.ai) and keys are created at platform.wisprflow.ai; check with Wispr whether your plan includes it.
- **Optional AI understanding.** `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL` (OpenAI-compatible). Its output is only used if grounded in what you said.

## Try it
Tap the microphone and say, for example: "OMR-la Sholinganallur signal pakkathula periya pallam irukku". Answer the follow-up questions and say "aama" to file. Then tap and say "En complaint ennachu?". Use "Move status forward (demo)" to reach Closed, then say "illa" when asked if it is fixed, to reopen it. "Type instead" is a fallback.

## How it works
`server.js` (static files + JSON API), `lib/extract.js` (rule-based extraction from `config/<state>.json`), `lib/wispr.js` (optional Wispr speech), `lib/llm.js` (optional AI, grounded), `lib/store.js` (JSON file store, 3 sample complaints). Everything state-specific is in `config/`; `karnataka.json` is a stub that shows how a state is added without code changes.

## Known limits
- Browser speech needs internet and Chrome or Edge; Brave may block it. Accuracy depends on the browser's service and is not controlled by this app.
- Extraction is keyword-based: it handles the phrases in the config, not every sentence. Tested with sample sentences, not many real speakers.
- The Wispr path was tested against a mock server that follows the documented request format, not against the live Wispr API.
- Tamil Nadu is the only fully working state. No real government integration, login or maps.

## Tests
`node --test`
