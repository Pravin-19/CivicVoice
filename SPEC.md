# SPEC (single source of truth; read only the section your task names)

## 1. Scope
One core flow, end to end, by voice: report a civic problem, review, file, get a reference, ask status, reopen if closed without a proper fix.
Demo scenario: Chennai OMR pothole / drainage. Launch state: Tamil Nadu. Karnataka is a config stub only.

## 2. Architecture
- Node 22, no dependencies. `server.js` serves `public/` and a JSON API on PORT (default 3000).
- Store: JSON file at `data/complaints.json` (created on first run, seeded from `config/seed.json`). No database.
- Extraction: `lib/extract.js`, rule-based, keyless, driven by config synonyms. If `LLM_API_KEY` is set, optionally call an OpenAI-compatible `LLM_BASE_URL`/`LLM_MODEL` to improve extraction; on any failure fall back to rules. UI shows a small badge: "Built-in rules" or "AI model on".
- Browser speech: Web Speech API `SpeechRecognition` (lang from config, ta-IN default) and `speechSynthesis`. Needs Chrome, internet, localhost or HTTPS. If unsupported or denied: show a notice and the typed fallback box.

## 3. API
- GET /health -> {ok:true}
- GET /api/config?state=tamil_nadu -> the state config
- POST /api/extract {text, state, previous?} -> {fields, missing, confidence, next_prompt}
- POST /api/complaints {fields, state} -> {reference, record}
- GET /api/complaints/latest -> latest record or {none:true}
- POST /api/complaints/:ref/advance -> next status (demo control)
- POST /api/complaints/:ref/reopen -> status Reopened + history note
Statuses: Filed, Assigned, In Progress, Closed, Reopened. References: CV-0001, CV-0002, ...

## 3b. Record fields
reference, state, issue_type, landmark, location_text, lat, lng, urgency, description, safety_flag, photo (data URL or null), status, history[{status,at,note}], created_at

## 4. Config schema (config/<state>.json)
state_code, state_name, stub (bool), languages[{code,label}], default_language, phrases{key:{ta,en}}, yes_words, no_words, correct_words, skip_words, status_words, issue_types{key:{label:{ta,en}, synonyms[], body}}, urgency_high_words, busy_place_words, helplines[{name,number}]
Code reads only this file for language, wording, synonyms, department, helplines.

## 5. Extraction rules (lib/extract.js)
- Lowercase, strip punctuation, keep Tamil script and Latin (Tanglish) both.
- issue_type: first issue whose synonym appears in the text (longest synonym wins). None -> `other`.
- landmark: text before words like "pakkathula", "pakkathil", "near", "opposite", or phrases ending in signal / bus stand / junction / school / temple / hospital / stop. Else null.
- urgency: high if any urgency_high_words, or issue is open_manhole, or landmark/text has busy_place_words (OMR, highway, signal, junction); else medium. Never "low" unless text says minor.
- safety_flag: true when urgency is high.
- confidence: 0.4 if issue is other; 0.6 base for a match; +0.2 if landmark found; +0.2 if text is 4+ words. Cap 1.
- missing: landmark (if null). Photo is always optional.
- Backend (not the LLM) maps issue_type to body from config. Never invent a body.

## 6. Conversation state machine (public/app.js)
GREET -> LISTEN -> EXTRACT -> (ASK_LANDMARK if missing, one question at a time) -> OFFER_PHOTO (skippable by voice/tap) -> READ_BACK -> CONFIRM (yes/no/correct one field) -> FILED (speak + show reference, routing label, disclaimer) -> idle.
Idle commands: status question -> speak latest status; if Closed ask "is it fixed?"; "no" -> reopen.
Error handling: confidence < 0.6 or < 3 words -> ask to repeat (noise message); after 2 failures show typed fallback; 6 s silence -> repeat the question once then wait; unclear issue -> ask for one word (road/drainage/garbage/light/water); no landmark after asking -> offer phone location, then text box, else keep as draft; unsupported language -> say so; mic denied -> instructions + typed fallback.
High urgency -> show safety advisory and the helplines from config.

## 7. Screen
One mobile-first screen: state dropdown, language selector (Auto/manual), big mic button (grey idle, red pulsing listening, amber thinking, green speaking), live transcript, assistant reply text, complaint card that fills in as fields are extracted, status timeline, demo "advance status" button, typed fallback box, disclaimer banner: "Prototype: tracked inside CivicVoice. Not submitted to any government system."

## 7a. Speech engines
Browser speech by default: language chosen with config-driven buttons (no auto guessing), maxAlternatives 5, server keeps the best-understood guess (/api/extract and /api/intent accept `alternatives`). If no TTS voice exists for the language, show text and a notice. Optional Wispr: POST /api/transcribe {audio: base64 16 kHz PCM16 WAV, lang, state} -> server calls Wispr REST with Bearer WISPR_API_KEY, language [chosen, others], dictionary_context from config dictionary_hints/place words; any failure -> fall back to browser speech.

## 7b. Browser notes
Demo in Chrome or Edge. Brave may block the speech service (error "network"); the app then shows a message and the typed fallback. Speech recognition needs internet and localhost or HTTPS. Do not claim Brave support unless tested.

## 7c. No hallucination
The extractor never guesses: missing landmark stays null and is asked for; description is the user's own words; departments and helplines come only from config; AI output is dropped unless its landmark words appear in the user's text.

## 8. Acceptance checks (run with `node --test`)
1. "OMR-la Sholinganallur signal pakkathula periya pallam irukku, bike and car-la pogave problem aa irukku" -> road_damage, landmark contains "sholinganallur signal", urgency high.
2. "bus stand pakkathula drainage thanni road-la ozhugudhu" -> drainage, landmark "bus stand", urgency medium.
3. "streetlight 3 days ah illa temple pakkathula" -> streetlight, landmark "temple".
4. "no water supply in our colony since two days" -> water_supply, missing includes landmark.
5. "open manhole near school" -> open_manhole, urgency high, safety_flag true.
6. "hello test" -> other, confidence < 0.6.

## 9. Not in scope
Login, real government integration, payments, maps, production security, other states beyond the stub.

## 10. Pitch deck (PDF, text only, at most 30 pages) must cover
1 Problem and solution. 2 Who it is for and how many (sourced numbers only). 3 Dependencies and their cost/availability risks (browser speech: free, Chrome-only, no guarantee; optional LLM key; fallback = built-in rules + typed box). 4 Launch plan and first ten users.

## 11. Demo video (YouTube, public or unlisted, 3 min max)
0:00 problem (15 s) · 0:15 speak the OMR complaint in Tanglish · read-back, correct one field · file, show reference · ask status · advance to Closed, say "no", reopen · show water-supply example briefly · end on how it extends to other states via config.
