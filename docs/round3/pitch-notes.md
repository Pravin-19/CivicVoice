# CivicVoice pitch and interview notes (our own words)

## Pitch lines

**One-liner.**
> CivicVoice lets anyone report a civic problem by speaking in Tamil, English or both, then tracks it until it is actually fixed, and reopens it with photo proof if it isn't.

**Problem.**
> Filing a civic complaint today means English forms, OTPs and knowing your ward number. Most people describe a problem by the nearest landmark, not by their ward. And once a complaint is filed, there's no easy way to know what happened, and many get closed without a real fix.

**Why voice.**
> People notice civic problems while standing on the street, phone in hand. Speaking takes ten seconds; typing a form in English takes ten minutes, if they finish at all.

**What's different.**
> Most tools stop at filing. CivicVoice follows the complaint to the end: a reference number, a clear status line, and a "still not resolved" button that refiles it with the full history and new photos.

**Honesty line (judges like this).**
> CivicVoice is an independent prototype. It never pretends to be a government office and never says a complaint was filed when it wasn't. Every department mapping is marked "verify" until we confirm it from an official source.

**Dependencies and plan B.**
> Speech runs on the browser for free, with Wispr Flow or a Tamil speech API as optional upgrades. If any of them stops, the typed box and the editable form still work, and the app never needs a paid service to run.

**Scale.**
> One state is one config file. Tamil Nadu is live; Karnataka is a stub. Adding a state means adding its languages, words and departments, not rewriting code.

---

## Interview questions

| Question | Your answer (short) |
|---|---|
| "Other apps already let me file a complaint. Why CivicVoice?" | They stop at filing; we follow the complaint until it is fixed, with engineer updates, photo proof and reopening. It runs with zero paid services in any browser, in Tamil and English. |
| "How accurate is Tamil speech?" | Honest: browser speech is weak on Tamil; that's why the form is editable and why we added an optional Tamil-tuned engine. Quote numbers only from your own test. |
| "What if Google/Wispr changes pricing?" | Every engine is optional and swappable; the app works keyless with typing. |
| "How do you avoid wrong routing?" | We never guess a missing field; we ask. Unverified mappings are labelled. Chennai first, from the official department list. |
| "Privacy?" | Name and phone only with consent, stored locally, phone masked in lists, no Aadhaar, nothing sent to a government system. |
| "Business model?" | (Decide before Sunday.) For example: free for citizens; paid dashboards for resident welfare associations or a civic body partnership. Mark it as a plan, not traction. |
| "What did you build alone in this time?" | Show the commit history, test count and the live link. |

---

