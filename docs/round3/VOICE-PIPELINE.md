# Voice pipeline: speech in → AI → speech out (Round 3, 12 Dec 2026)

Speech in (Sarvam) → understanding (rules + Sarvam's AI model, grounded) → LGD place match → form filled →
page commands (next, submit, back…) → spoken reply in the person's language (Sarvam voice).
Every part is optional and is chosen on its own. With no keys the app still runs: browser speech and voice, built-in rules.

## 1. What was found on this laptop
| Item | Finding |
|---|---|
| `SARVAM_API_KEY` | Set in the Windows environment. Works for speech-to-text, text-to-speech, transliteration and chat (checked with live calls). |
| `LLM_API_KEY` / `LLM_BASE_URL` / `LLM_MODEL` | Not set. There is no `.env` file. |
| Sarvam chat models | Your key can use these (from `GET /v2/models`): `sarvam-105b`, `sarvam-105b-conversations`, `glm5.3`, `glm5.3-flash`, `gemma4`, `qwen38-27b`, `deepseekv4.1-flash-1017`. `deepseekv4-pro` and `kimi-k3.1-pro` need provisioned access. |
| Ollama | Installed. Its only model is `minimax-m3:cloud`, which runs on ollama.com, not locally. You can use it through `LLM_BASE_URL=http://localhost:11434/v1` (not tested). |
| LiveKit | No `LIVEKIT_URL`, key or secret. Only the LiveKit docs tool and skills are installed for Claude Code. |
| Sarvam auth | Header `api-subscription-key`; OpenAI-compatible chat at `/v1/chat/completions`. |

## 2. Provider choice
| Need | Chosen | Why | Other options considered |
|---|---|---|---|
| Speech-to-text | Sarvam **saaras:v4**, mode **codemix**, language detected each turn | Tamil, Indian English and Tanglish were all accurate in tests. Codemix keeps "street light", "main road" in English letters inside Tamil. About 0.2–0.7 s per short clip. ₹0.49 per minute (pay-as-you-go). | Wispr (needs an approved key; still supported). Browser speech (free, one language per session, weaker for Tanglish). Whisper or faster-whisper (needs a Python or GPU server; not worth it before the finale). AWS Transcribe (no gain over Sarvam for Tamil here; not tested). |
| Text-to-speech | Sarvam **bulbul:v4-flash**: Tamil `gokul_ta_narration`, English `simran_en_customer` (set in config) | Natural Tamil and English. About 0.5–1.5 s. ₹2 per 1,000 characters; repeats come from memory. | bulbul:v3 (₹3 per 1,000 characters). The browser voice (often has no Tamil voice installed). |
| AI model | Your own server if `LLM_*` is set; otherwise Sarvam **sarvam-105b-conversations** | Same key; tuned for voice and chat; about 0.15–0.25 s for form filling in tests. ₹10 / ₹25 per 1M input / output tokens. | sarvam-105b (reasons by default: slower). Ollama or any OpenAI-compatible server through `LLM_*`. Claude Pro and ChatGPT Pro are chat subscriptions, not API keys, so the app can't call them. |
| Network | REST over HTTPS, with Opus/WebM upload at 16 kbps | A 5-second clip is about 11–16 KB (WAV would be 150–240 KB). Works on weak mobile data. | LiveKit (WebRTC). See section 7. |

Prices are from Sarvam's published pay-as-you-go rates (via Sarvam's docs tool, reviewed 2 Dec 2026). Confirm them at indus.sarvam.ai before quoting.

## 3. How it works in the app
- **Welcome on every page load** (citizen app and Agent page):
  - Spoken in the current language, and shown in a bar at the bottom: "Welcome to CivicVoice… first say 'CivicVoice'…".
  - Browsers block sound until the first tap on a page. If blocked, the speaker button pulses and the first tap anywhere plays it (a tap on a mic doesn't).
- **Speech in:**
  - Tap the mic or say "CivicVoice" (the wake word still uses the browser's free listener).
  - The app records until 1.3 s of silence, sends compressed audio to `/api/transcribe`, and Sarvam replies with text and language.
  - If the language detected isn't one of the state's languages (a single word was once taken for Malayalam), the server asks again in Tamil.
- **Language switching:** in Auto mode (the default), each reply uses the language just heard. Tanglish counts as Tamil; English counts as English.
- **Form filling:**
  - `/api/extract`: rules plus the AI model fill problem type, urgency and landmark. Only words actually said are accepted (unchanged rule).
  - The district comes from the LGD lists: a district name, or one of the 317 Tamil Nadu taluks (`config/data/tn_places.json`, from your LGD download), in English or Tamil script, with Tamil suffixes ("வேளச்சேரியில்") and spelling variants ("Thambaram").
  - No place said means no district: it is asked for, never guessed.
- **Name and phone by voice** on the review page: "My name is Kumar, my number is 98765 43210" or "என் பெயர் குமார்…". A phone is taken only as a 10-digit mobile number that was actually said.
- **Page commands on every page** (`/api/agent`):
  - Command words are in `config/tamil_nadu.json` (`nav_words`) in Tamil, English and romanised Tamil: new complaint, my complaints, next, submit, go back, home, help, "CV 12".
  - Rules decide first. The AI model is asked only for short sentences, never on the Record page and never while the app is asking a yes/no question.
  - On Record, a command must be 3 words or fewer, so a complaint is never taken as a command.
  - "Submit" checks the form first and says what's missing.
- **Spoken replies:** with the Sarvam voice on, the app's questions are spoken ("Which place?", "Say submit…"). If the voice server fails twice, the browser's voice is used for the rest of the visit.

## 4. Files changed
| File | Change |
|---|---|
| `lib/sarvam.js` (new) | Sarvam speech-to-text and text-to-speech over REST; clear errors; retry in the state language; 100-item voice cache. |
| `lib/places.js` (new) | LGD district and taluk matching (Tamil suffixes, spelling variants; long names only for loose matching). |
| `lib/llm.js` | Uses your `LLM_*` server or Sarvam's chat API; shared `chat()`; new `agent()` for page commands. |
| `lib/command.js` | `citizen()` page commands and `contactIn()` (name and phone), both driven by config words. |
| `server.js` | `STT_PROVIDER` / `TTS_PROVIDER`; `/api/transcribe` (Sarvam or Wispr), `/api/speak`, `/api/agent`; district from LGD in `/api/extract`; places loaded per state. |
| `public/app.js` | Sarvam voice with browser fallback; Opus upload; per-turn language; welcome; page commands first in every turn; spoken questions; better Auto language pick for Tanglish. |
| `public/index.html`, `style.css` | Welcome bar. |
| `public/staff-voice.js` | Sarvam voice and welcome on the Agent page. |
| `config/tamil_nadu.json` | `places_file`, `wake_terms`, `tts_speakers`, `nav_words`, `name_markers`, `name_stop_words`; phrases `welcome`, `nav_help`, `nav_submitting`, `nav_incomplete`, `tap_to_hear`, `contact_noted`. |
| `config/data/tn_places.json` (new) | 317 LGD taluks with district and LGD codes. `ta` is the Tamil name from LGD (85 taluks); `ta_auto` is a machine Tamil spelling (Sarvam transliterate), used only for matching. |
| `.env.example`, `docker-compose.yml` | Every new variable. |
| `test/sarvam.test.js` (new); `test/api.test.js`, `test/command.test.js`, `test/auth.test.js` | Voice, LGD, command and contact tests. Tests now remove `SARVAM_API_KEY` so they stay keyless on this laptop. |

## 5. Settings (environment variables)
`SARVAM_API_KEY` is enough. Optional:
- **Sarvam:** `SARVAM_STT_MODEL` (saaras:v4), `SARVAM_STT_MODE` (codemix), `SARVAM_STT_LANGUAGE` (empty = detect), `SARVAM_TTS_MODEL` (bulbul:v4-flash), `SARVAM_TTS_SPEAKER`, `SARVAM_LLM_MODEL` (sarvam-105b-conversations), `SARVAM_BASE_URL`.
- **Providers:** `STT_PROVIDER` / `TTS_PROVIDER` (auto | sarvam | wispr | browser).
- **AI model:** `LLM_API_KEY` + `LLM_BASE_URL` + `LLM_MODEL` (wins over Sarvam), `LLM_PROVIDER=off`.

## 6. Run and test
```powershell
node --test
```
```powershell
node server.js
```
With a `.env` file or the Windows environment holding `SARVAM_API_KEY`, open http://localhost:3000. The footer badges show "Sarvam speech", "Sarvam voice" and "AI model on (sarvam-105b-conversations)".

## 7. Test results (12 Dec 2026)
**Automated, no network: `node --test` → 46 pass, 0 fail** (55 after section 9). These use fake providers or text, not audio.

**Real audio through the real APIs and this server.** Important: the input voices were **synthetic** (Sarvam bulbul:v3 voices "priya" and "shubh", different from the app's reply voices), converted to 16 kbps Opus/WebM with ffmpeg. They are not a human speaking. The reply audio was checked by sending it back through speech-to-text.

| Case | Heard by Sarvam | Language | Form filled | STT time |
|---|---|---|---|---|
| Conversational Tamil | correct ("…மதுரையில Anna Nagar bus stop…") | ta-IN | garbage, Anna Nagar bus stop, **Madurai** | 0.67–0.74 s |
| Indian English | word for word | en-IN | road damage, high urgency, Chennai | 0.30–0.43 s |
| Tanglish | "Velachery main road-ல street light work ஆகல…" | ta-IN | street light, Velachery main road, **Chennai (taluk Velachery)** | 0.34–0.48 s |
| Tamil place + English terms | "தாம்பரம் / Thambaram bus stand… drainage overflow…" | ta-IN | drainage, **Chengalpattu (taluk Tambaram)** after the fix | 0.35–0.36 s |
| Switch Tamil → English | both correct after the fix (first run heard "Guindy" as "Dindigul") | ta-IN, then en-IN | water supply; then Guindy → Chennai | 0.28–0.44 s |
| Command "சமர்ப்பி" | "சமர்ப்பிக்க." or "Samarpi" | ta / en | **submit** after the fix | 0.2–0.3 s |
| Command "Civic Voice, my complaints" | "CivicVoice My Complaints." | en-IN | **track** | 0.2–0.3 s |

- **AI form filling:** 0.15–0.26 s.
- **Voice reply:** 0.5–1.5 s when new, under 10 ms from memory.
- **Replies heard back:** both the Tamil and the English reply came back word for word.

**In the browser (Chrome pane, fake microphone playing the same synthetic clips through the app's real recording code):**
1. Welcome spoke in Tamil on load.
2. Tanglish complaint filled the form, with district Chennai.
3. "அடுத்து" went to the review page.
4. "My name is Kumar, my phone number is 9876543210" filled both fields.
5. "சமர்ப்பி" filed **CV-0004**.
6. From Home, "CivicVoice, my complaints" opened Track.
7. Agent page: welcome shown and spoken, no errors.

**Failures (real server, no mocks):**
- Wrong key → "Sarvam key was refused" (502). The app keeps running; AI form filling falls back to rules.
- Unreachable server → "Sarvam could not be reached".
- No key → 503 "key not set": browser speech and voice, rules.

**Bugs found by these tests and fixed:**
- District hint words pulled "Guindy" to "Dindigul" (hints now limited to config words).
- One-word Tamil was detected as Malayalam (now retried in Tamil).
- "நாத்தம்" (bad smell) matched the taluk "Natham" (loose matching only for long names).
- "Thambaram" didn't match "Tambaram" (English spelling variants).
- Romanised commands ("Samarpi") weren't recognised.
- The stop-speaking helper called itself (page failed to load).

## 8. Not done, not tested, limits
- **Not tested with a real human voice or a real microphone.** That needs you, in Chrome on localhost. Please test Tamil, English and Tanglish yourself, including in a noisy room.
- **Phone:** the microphone needs https. Over Wi-Fi `http://192.168.x.x` the phone can't record.
- **The wake word "CivicVoice" still uses the browser's free listener** (Chrome and Edge only). Continuous Sarvam streaming would bill every minute the page is open.
- **Romanised Tamil commands** ("Samarpi") are detected as English, so the next reply is in English.
- **Sound before the first tap is blocked** by browsers. Normal Chrome will usually need one tap before the welcome plays; the Chrome pane used for testing allowed it.
- **Karnataka:** inherits these settings; its Kannada welcome is not written (shown in English). Kannada needs `nav_words` and a voice check.
- **Places:** taluk-level only (317 taluks), not wards, villages or streets. Chennai ward lookup from the GCC GeoJSON is still to do.
- **Sarvam rate limits** (pay-as-you-go): 150 speech requests per minute, 60 AI requests per minute. Fine for a demo; a busy service needs a higher plan.
- **LiveKit (WebRTC) not built:**
  - It needs LiveKit Cloud or self-hosted credentials (`LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`), a separate Python worker (LiveKit Agents plus the `livekit.plugins.sarvam` plugin, which exists per LiveKit's docs), and the LiveKit browser SDK. That breaks the zero-dependency rule and adds a second service the day before the finale.
  - The current upload is already small (about 3 KB per second). LiveKit's real advantage is streaming with interruptions, which is worth doing after the finale.
- **Docker:** `docker compose up` with these variables was not run.

## 9. Update (12 Dec, after first real test): the spoken conversation
- **Welcome:** "Say 'CivicVoice'; after the beep, say your district, then the problem (example: Chennai, the street light on my road is not working)". The bar hides 2.5 s after it is spoken (at least 8 s in all).
- **Record page:**
  - Asks for the district first if none was said (LGD district or taluk names).
  - After a second failed try, the AI model may suggest ONE district from the LGD list for the places named (for example "Marina beach" → Chennai, "Ooty lake" → The Nilgiris). The app says it out loud ("I think this is in X district, tell me if wrong"). Unclear places (for example "Ashok Nagar", which exists in many towns) get no guess: the district is chosen on the next page.
- **One-line read-back:** "நீங்க சொன்னது: … இதுதான் நீங்க சொன்னதா? சரின்னா, அடுத்த பக்கத்துக்குப் போகலாமா?"
  - **Yes** ("சரி", "போலாம்", "ok", "correct", "sari"…) moves to the review page by itself.
  - **"No"** asks what is wrong.
  - **Anything else** is taken as more detail or a correction: understood together with what was said before (the corrected place wins), then read back again.
  - The read-back is in the person's language. In Tamil, English words must be ones they said, and numbers must be ones they said; otherwise a plain read-back from the form is used.
- **Review page:**
  - Reads out problem, urgency, place and district, and asks for name and mobile if missing.
  - Understands "சமர்ப்பி / submit பண்ணுங்க / இது சரியாக உள்ளது" (submit), "ரொம்ப அவசரம் / முக்கியமா" (high urgency), "அவசரம் இல்ல" (low), "மாவட்டம் மதுரை", "இது drainage problem", a new place, and name and phone. It says what it changed and asks again.
  - A change from the AI model never submits by itself.
- **The mic opens by itself** after each question (server speech only), so the conversation flows without tapping.
- **Words:** `confirm_words`, `change_words`, `urgency_up_words`, `urgency_down_words` and `urgency_medium_words` in `config/tamil_nadu.json` (Tamil script, Tanglish, romanised Tamil, English). New file `lib/dialog.js`; routes `/api/summary`, `/api/district`, `/api/answer`, `/api/review`. No model was trained or fine-tuned: the AI model is guided by prompts, and its answers are checked.
- **Tests:** `node --test` → 55 pass (adds `test/dialog.test.js`: 60+ everyday phrases).
- **Browser test with synthetic Tamil clips:**
  - Complaint without a district → asked → "சென்னை".
  - Read-back → "இல்ல, Ashok Nagar இல்ல, Velachery third street" → corrected read-back → "சரி, போலாம்" → moved to review by itself → review read out.
  - Name and phone by voice → "Samarpi" → **filed CV-0005** with the corrected place.
- **Fixed in this round:**
  - A one-word answer switched the reply language to English.
  - The Next button had two handlers, so the review question ran twice and lost the next answer.
  - Read-backs added words nobody said.
  - Place hint words caused "Siruseri" mishearings; hints are now the wake word only.

## 10. Update (12 Dec, second real test): double voice, Tamil by default, Agent page by voice
- **Double voice fixed** (both pages):
  - One voice at a time: a new line stops the one playing and drops one still loading.
  - The same line is not said twice within 3 s.
  - The browser voice is used only if the server voice failed (before, a cut-off line could be replayed by the browser's English voice).
  - The app's own voice heard back through the mic is ignored; the wake word is ignored for 1.5 s after speaking.
  - Cause on the Agent page: a new reply never stopped the one playing, so "unsaved work" played over the next line and the welcome played over the first reply.
- **Tamil by default:** replies stay in Tamil (Tanglish where natural) even when the person speaks English. English only after "English-ல பேசு" / "speak in English" (back with "தமிழ்ல பேசு"), on every page, or by choosing English in the box.
- **Agent page:**
  - Welcome and every reply in Tamil (`staff_phrases` in config).
  - It now listens through Sarvam (Tamil, Tanglish, English) instead of the browser's English listener. In Tamil mode, say "CivicVoice", wait for the beep, then the command.
  - Commands (words in config: `staff_words`, `staff_filter_words`, `dept_words`, `ordinal_words`, `ref_words`, `open_words`, `lang_words`):
    - Open a ticket by number ("CV 1", "சிவி 6"), by position ("முதல் டிக்கெட்", "last ticket") or by place ("Perungudi signal" / "பெருங்குடி"; ticket places get a cached Tamil spelling via Sarvam). If a name fits two tickets, it asks which one.
    - Chief / Engineer page, departments in Tamil ("கரண்ட்", "தண்ணி", "குப்பை"…), lists ("closed tickets", "reopen ஆன"…), start / done / back / status in Tamil.
  - Anything that doesn't fit the page: "நீங்க சொன்னது இந்தப் பக்கத்துக்குப் பொருந்தல. மறுபடியும் சொல்லுங்க…".
  - The AI model may pick a ticket only when its number or place word was actually said.
- **Track page:** "Open my closed tickets" → Closed. Closed is checked first; Tamil forms ("முடிந்தவை", "க்ளோஸ்டு") and the mishearing "Enclosed" count; the bare verb "open" no longer picks the Open tab. Replies are spoken in Tamil. Off-topic speech gets the "doesn't fit this page" reply plus what you can say (Track and Status pages).
- **No hint words are sent to Sarvam now.** The "CivicVoice" hint turned "CV 6", "சிவி ஒன்னு" and "engineer page" into "CivicVoice".
- **Tests:** `node --test` → 57 pass.
  - Real audio (synthetic voices) of 17 Tamil/Tanglish Agent commands through Sarvam and the server: **17/17**.
  - Browser with fake mic: Agent page (Tamil welcome, "முதல் டிக்கெட்டை open பண்ணுங்க", "Chief Engineer பக்கத்துக்கு போங்க"), Track page ("என் closed complaints காட்டு" → Closed; "நாளைக்கு மழை வருமா" → doesn't fit), full complaint by voice → CV-0006. At most one voice playing at any moment in all runs.

## 11. Update (12 Dec, third real test): clear by voice, background talk, wake word
- **Measured first** (synthetic voices, `exp` scripts in the session scratchpad):
  - Sarvam speech-to-text was 0.93–1.00 similar to what was said for Tamil, Tanglish and English, clean and with Tamil chatter mixed in at −14 dB, at 16 or 32 kbps, with language auto or ta-IN. Differences were only "மூணு" written as "3" and punctuation.
  - So the failures seen in the real test came mainly from the recording carrying on after the person stopped and picking up nearby talk, not from recognition.
  - Tamil voices by round-trip clarity: gokul_ta_narration 0.982 (kept), aravind_ta_ads 0.982, bulbul:v3 priya 0.982 (twice as slow), vijay_ta_narration 0.929.
- **Clear / start again by voice** on the record and review pages, even inside a long sentence:
  - Words in config `clear_words` ("erase", "அழிச்சிரு", "மறுபடியும் ஆரம்பி", "start again"…) always count.
  - "clear" counts only together with `clear_scope_words` ("what I said", "எல்லாத்தையும்", "நான் சொன்னது"…), so "drainage block-ஐ clear பண்ணுங்க" stays a complaint.
  - The app wipes everything and says "சரி, எல்லாத்தையும் அழிச்சிட்டேன். மறுபடியும் பிரச்சனையைச் சொல்லுங்க."
- **The AI understands the reply to the read-back:** yes, correction, more detail, start again, or not understandable ("மன்னிக்கணும், சரியா புரியல… மறுபடியும் சொல்லுங்க"). It is used for long replies; short ones use the word lists.
- **Background talk:**
  - Recording now ends when the person stops, even if a TV or others carry on: a noise floor is measured and only sound well above it counts. Auto gain is on and upload is 24 kbps.
  - The AI also marks which sentences are about the complaint; only those, copied word for word from what was heard, are kept in "In your words". Your real transcript dropped 5 unrelated sentences.
  - If nothing was a complaint: "இதுல புகார் எதுவும் புரியல…".
- **When nothing is understood,** the app says so out loud and listens once more (not in a loop).
- **Wake word:** besides the spelling list, two-word sound-alikes count ("sivik vois", "civics wise", "civil boys", "civic choice"). "Sivakasi", "save us", "service voice" and "civic centre" do not.
- **Voice:** Sarvam's text clean-up is on, so numbers and English words inside Tamil read naturally.
- **Tests:** `node --test` → 58 pass.
  - Browser run with fake mic: complaint → read-back → "எல்லாத்தையும் அழிச்சிருங்க" → cleared and spoken → new complaint → read-back → "ஆமா அதுதான், அடுத்த பக்கம் போகலாம்" → review page read out.
- **Not tested:** a real human voice in a real noisy room. The noise floor works on live microphone sound, which the fake microphone does not reproduce.

## 12. Update (12 Dec): Home page acts on the sentence
- Saying "CivicVoice" on Home no longer jumps to the Record page. The app listens, and the sentence decides:
  - **Record:** "record a complaint", "புகார் பதிவு பண்ணணும்", "complaint கொடுக்கணும்" → Record page, listening.
  - **Track:** "track my status", "என் புகார் நிலை", "my complaints" → Track page.
  - **State:** "change the state", "மாநிலத்தை மாத்து" → the state box is highlighted and the app says only Tamil Nadu is available now.
  - **Agent:** "agent mode", "ஏஜென்ட் mode" → Agent page. On the Agent page, "user mode" goes back.
  - **Voice on:** "turn on voice", "voice on பண்ணு" → the wake word is switched on.
  - **A complaint said directly** ("சென்னை, Velachery-ல street light எரியல") → Record with that complaint, but only when a civic problem is recognised.
  - **Anything else** → "நீங்க சொன்னது இந்தப் பக்கத்துக்குப் பொருந்தல…" plus what you can say.
- Home replies show in the bar at the bottom and are spoken. Words are in `nav_words` (record, track, agent, state, voice_on) and `staff_words.user`. Up to 8 words count as a command on Home.
- **Tests:** `node --test` → 59 pass.
  - Browser run with fake mic and real Sarvam speech-to-text: all six cases above worked.
  - The first run sent "இன்னைக்கு வெயில் ரொம்ப அதிகம்" to Record (confidence 0.6 with no problem type). Fixed: Home goes to Record only when a problem type is recognised.

## 13. Update (12 Dec): page-aware AI (Home, Track, Status)
- **New `lib/pageagent.js` and `POST /api/page`.** Each page lists what can be done on it:
  - **Home:** record, track, agent, state, voice on, help.
  - **Track:** show a tab, open a complaint, open / delete one draft, delete all drafts, new complaint, home, help.
  - **Status:** read status, fixed, not fixed (reopen), track, new complaint, home, help.
- **How a sentence is placed:** the page's own rules run first, then keyless page rules (draft deletion, complaint numbers). Then the AI model is told which page is open and what is on it (tab, number of drafts, draft names, the complaint's status) and picks ONE action. Answers are checked: allowed action, the number must have been said, the draft position must exist. "Doesn't fit this page" is said only when the AI also finds nothing.
- **Track page:**
  - "Clear all my drafts" / "என்னோட draft எல்லாத்தையும் clear பண்ணிடு… submit பண்ணாம இருக்கறது எல்லாத்தையும்" → "3 வரைவுகளையும் அழிக்கட்டுமா?" → "ஆமா" → deleted (anything else keeps them).
  - "முதல் / கடைசி draft-ஐ delete பண்ணு" deletes one, after asking. "Ashok Nagar drainage draft-ஐ திறங்க" opens that draft.
  - "CV 4 விவரம்" opens complaint 4.
- **Words:** `draft_words` and `delete_words` in config; Tamil replies `confirm_delete_drafts`, `drafts_deleted`, `kept`…
- **Tests:** `node --test` → 60 pass.
  - Live AI on 17 Tamil/Tanglish sentences across the three pages: 15/17 at first; the 2 misses were fixed and rechecked.
  - Browser with fake mic and real Sarvam: draft clearing with spoken confirmation (3 drafts deleted); "closed ஆன complaints மட்டும் காட்டுங்க" → Closed.

## 14. Update (12 Dec): one-breath wake word, teaching the AI, voice log
- **Cause of "doesn't fit" for "Civic Voice-ல் நான் இதுவரை செய்த complaints எல்லாவற்றையும் track பண்ணணும்…":** the server understood the full sentence (page AI → track). But recording started only after the wake word fired, so the start of the sentence was lost when it was said in one breath.
- **Fix (`public/preroll.js`, both pages):** while waiting for "CivicVoice", the last 6 s of mic sound is kept in memory (never sent). If the person keeps talking after the wake word, the last 4 s plus the rest of the sentence is sent together (WAV, 16 kHz). "CivicVoice" and anything before it is removed from the words.
  - Browser test (fake mic, one continuous clip, wake fired 2.2 s in): heard the whole sentence → Track page.
- **Teaching the AI without code:**
  1. **Example sentences:** `voice_examples` in `config/tamil_nadu.json`, per page (home, track, status, staff), as [sentence, action]. They are put into the AI's instructions for that page.
  2. **Word lists:** nav_words, staff_words, track_words, draft_words, clear_words, confirm_words… for the fast rules.
  3. Restart the server after editing.
  No model is trained or fine-tuned.
- **Tracking what the AI does:**
  - `<DATA_DIR>/voice-log.jsonl` records every speech-to-text result and every decision (page, answer, review, staff command), with the engine (rules / ai).
  - View it at `/voice-log.html` (tick "Only not understood"), or as JSON at `GET /api/voice-log?misses=1`.
  - Local only; `VOICE_LOG=off` turns it off.
  - Workflow: try the app → open the voice log → copy each orange sentence into `voice_examples` with the right action → restart.
- **Tests:** `node --test` → 61 pass.

## 15. Update (13 Dec, morning): review page knows what is filled
- **On arrival** the review page reads what is filled, then says exactly what is still missing or wrong, and marks those fields in red. For example: "இன்னும் தேவை: உங்க பெயர். இதைச் சொல்லுங்க.", "மொபைல் நம்பர் சரியா இல்ல, 10 இலக்க நம்பர் வேணும்", "மாவட்டம் பட்டியல்ல இல்ல". If nothing is missing: "எல்லா விவரமும் இருக்கு…".
- **Name and phone in any phrasing:** "Your name is not entered. Your name is Pravin. The phone number is already given." or "பெயர் enter ஆகல. என் பெயர் பிரவின்…" fills only the name.
  - The rules now try every place a name word appears and skip words like "enter / இல்ல / ஆகல".
  - The review AI is told which fields are already filled, and can return a name (words the person said) and a phone (10 digits they said).
- **Off-topic on the review page:** "இந்தப் பக்கத்துக்குப் பொருந்தல…" plus the list of what is still needed (before, it repeated "புரியல…").
- **After every change or "submit" with gaps,** the reply says what is still needed.
- **Tests:** `node --test` → 62 pass.
  - Browser with fake mic and real Sarvam, form set up like the screenshot (phone filled, name empty): arrival message listed the name; off-topic got the "doesn't fit" message plus the name; the English sentence filled the name (Sarvam wrote "Praveen") and kept the phone.

## 16. Update (13 Dec): "new complaint" from any page
- "புது complaint raise பண்ணு", "இன்னொரு complaint பண்ணணும்", "New-ஆ ஒரு complaint போடணும்", "complaint raise pannu" and similar are now caught by the rules (`nav_words.record`) on Home, Track, Status and Review. Command sentences up to 8 words count on every page except Record. Same sentences are added to `voice_examples` for Track and Status.
- **Finding:** the reported jump to Home is not in the voice log (no Track or Status entries from that time), so the speech never reached the server. Port 3000 was not running when checked. Server and page both send these sentences to Record (checked on 3001).
- **Tests:** `node --test` → 63 pass. Browser with fake mic and real Sarvam: Track → "புது complaint raise பண்ணு" → Record; Status → "இன்னொரு complaint பண்ணணும்" → Record.

## 17. Barge-in: talk over the reply (13 Dec)
- Before: the mic opened only after the reply finished, so anything said during the reply was lost.
- Now (citizen app and staff page): while a Sarvam reply plays, the pre-roll mic (echo cancellation on) keeps
  measuring loudness. If sound is clearly louder than our own voice coming back (more than 2.5x the echo level,
  at least 0.035) for two blocks in a row (about half a second), the reply stops at once, and the last 0.7 s plus
  the rest of the sentence is recorded and sent to speech-to-text. Then the page handles it as usual.
- Code: `preroll.js` `watch()`, `app.js` `watchBargeIn()` / `bargeIn()`, `staff-voice.js` `watchBargeIn()`.
- Checked with a fake mic in the browser: Home (talked over help → Track), Record (talked over the district
  question → Coimbatore filled, next question asked, no double listening), Staff (talked over help → first ticket opened).
- NOT checked: real laptop speakers in a noisy hall. If the app's own voice cuts itself off, use earphones,
  or raise the 2.5x factor.

## 18. Page flow rules, name check, staff layout (13 Dec)
- Flow: Home → Record → Review → submit → Status. Back from a just-filed Status goes to Track (not the form).
- While a complaint is being recorded or checked (Record/Review with words or photos), leaving for Home, Track,
  Agent or a state change is refused: "submit it first, or say clear" (`finish_first`).
- Changing the state is allowed on Home only; elsewhere the app says to go Home (`state_home_only`).
- Track/Status pages: track, agent, back, home, new complaint work in Tamil, Tanglish and English. An unclear
  "go to …" asks "which page?" (`which_page`) instead of "not relevant".
- Names: filler words before a name are skipped (`name_filler_words`: வந்து, அது, um, like…). A spoken name is read
  back once ("I wrote Pravin, is that right?"); yes goes on, a different name replaces it and is checked again.
- Staff board on wide screens (1100 px+): counters and filters on the left, tickets as a grid of cards on the right.

## 19. Fixes after live testing (13 Dec, late morning)
- Silent recordings: the pre-roll mic started before the first tap stayed paused, so wake-word sentences were sent as
  silence (empty transcripts in the voice log). Now it resumes on the first tap, and a paused or silent buffer is never used.
- Draft delete: the yes/no answer is handled by the confirm step only (it was sent to the AI, which chose "agent").
  "பண்ணிடு / delete பண்ணு / do it" count as yes (`confirm_do_words`); a clear no wins.
- Conversation: after "CivicVoice" or a mic tap, the app listens again after each reply. 5 s of silence, a goodbye
  (`bye_words`) or two "not relevant" in a row ends it.
- Page help: each page explains itself the first time it is shown after a load; later only when asked
  ("help", "எப்படி use பண்ணணும்", "how does this work"). Misses then say "say help" instead of the full help.
- More English: "open the agent mode", "open the track a complaint page", "complaint status tracking page".
  Asking for the page you are on says "you are already on this page".
- Photos: optional everywhere, engineers included (a note is still required to mark done). "photo upload பண்ணு"
  opens the picker if the browser allows it, and highlights the Add photos button.
- Status page: "close பண்ணல, திருப்பி open பண்ணு, issue முடியல" reopens a Done ticket (`reopen_words` beat
  `close_words`), reads the reason back, and "submit" files the reopen.

## 20. "Say it in English" and comparing two descriptions (13 Dec, noon)
- Language: Tamil by default. "Can you say it in English?", "English-ல சொல்லு", "say it in Tamil" work on every
  page (up to 8 words, also mid-complaint). The app then says again, in the new language, what it just said
  (the read-back, the review summary, or the last question).
- Record page: when the person speaks again while describing the problem, `/api/merge` compares FIRST and SECOND.
  The AI only picks "replace" (a different problem, or "no, it is this") or "add" (more detail, feelings, time).
  Replace swaps "What we heard" for the new words and the read-back starts "I replaced what you said before";
  add appends. The words kept are always the person's own. Without AI, a rule compares issue types.
- Checked: street light → "இல்ல… drain overflow" = replace; "நேத்து night-ல இருந்து… பயமா இருக்கு" = add;
  "Actually it is not pothole, garbage…" = replace.

## 21. Page change = silence (13 Dec)
- Any move to another page (voice, button or Back) stops the current speech at once, cancels half-finished spoken
  steps (epoch bump) and ends listening started on the old page. The new page explains itself only on its first
  visit after a load; Home after the first time stays silent. Checked: Track intro cut off by going Home, second
  Track visit silent.

## 22. Edge-case runs (13 Dec)
- `node docs/round3/edge-run.js` runs 100 live checks (Tamil 38, English 36, Tanglish 14, bad input 12) across page
  commands, page AI, review edits, yes/no/clear, district, problem type, compare, engineer board, robustness and a
  Sarvam voice → Sarvam STT round trip. Report: `docs/round3/EDGE-TEST-REPORT.md`.
- Run 1: 99/100 (EDGE-TEST-REPORT-run1.md); "Ooty" alone found no district. Fixed with `place_aliases`
  (Ooty, ஊட்டி, Kovai, Trichy, Nellai…). Run 2: 100/100. Unit tests: 66/66.
