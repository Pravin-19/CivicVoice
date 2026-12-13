# What if it fails? / Who is the user? (finale notes, 13 Dec 2026)

Mentors will ask: which parts did you build, what happens if the voice or AI service fails, who is your user.
Status: notes only. Items marked "built" are in the code today; "to do" items are not built yet.

## Who is the user
- First user: a Tamil-speaking resident of Tamil Nadu who finds forms, English or typing hard
  (elderly, low literacy, cheap phone, weak network). Also: ward engineer / field staff who work by voice.
- TODO: one or two real quotes from people Pravin spoke to (do not invent).

## If something fails (each has a fallback)
| Failure | What the app does | Status |
|---|---|---|
| Sarvam speech-to-text down or key missing | Switches to the browser's own speech recognition, shows a notice | built |
| Sarvam voice (TTS) down | Uses the browser's built-in voice; text is always shown on screen | built |
| AI model (LLM) down or off | Rules first: keyless extractor + config word lists still fill the form and run commands; AI is only an extra | built |
| Could not hear / did not understand | Says "please say it again" once; after 2 misses opens the typed box | built |
| Mic blocked | Typed box opens | built |
| No key at all | App starts, shows "key not set", never crashes | built |
| Network drops mid-complaint | Draft is kept on the phone (Track page, Drafts) | built (verify live) |
| Repeated misheard words | Voice log (/voice-log.html) shows every miss so word lists can be fixed | built |
| Show the judge clearly which mode is on | A visible badge "AI offline: rules mode" / "Speech: browser" | to do (partly: speech badge exists) |
| Demo: prove it live | Turn Wi-Fi off mid-demo, show typed/browser fallback still files the complaint | to do: rehearse |

## Paused work (not finished, not wired)
- "Say CivicVoice once" conversation mode: only config added (`bye_words`, phrases `convo_end`, `convo_sleep`
  in config/tamil_nadu.json). No app code yet. Resume later.
