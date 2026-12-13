# CivicVoice pitch script (finale, 13 Dec 2026)

Deck: `docs/round3/deck/CivicVoice-Finale-v14.pptx` (12 slides + 2 appendix). The deck supports the live demo; it does not replace it.

## Round 1: 4 minutes with a mentor (about 2.5 min demo, then Q&A)
| Time | Do / say |
|---|---|
| 0:00–0:20 | Slide 1. "CivicVoice: say a civic problem in Tamil, Tanglish or English; it files it and follows it until it is fixed." |
| 0:20–0:35 | Slide 3. "This pothole on OMR was relaid three days after a reel went viral. People complain all the time (97.82 lakh petitions to 31 Mar 2025); the channels just don't work for ordinary people." |
| 0:35–2:30 | **Live demo** (core task, then strongest feature): say "CivicVoice" once → describe the problem in Tamil → it reads it back → "ஆமா" → Review: "இது ரொம்ப அவசரம்" → "submit" → "என் complaints track பண்ணு". Strongest feature: the engineer page by Tamil voice ("முதல் ticket open பண்ணு"), or talk over the reply. |
| 2:30–4:00 | Q&A (answers below). |

## Round 2 (top 15): 6 minutes on stage, including Q&A
Slides 1 → 2 → 3 → 5 → live demo → 7 → 10 → 12. About 1.5 min slides, 2.5 min demo, 2 min questions.

## The three questions the rules say mentors will ask
- **Which parts did you build yourselves?** The whole conversation layer on top of Sarvam's speech, voice and model: page-aware voice agents on every page, read-back, comparing a first and second description, name check, delete with confirm, reopen, talk-over, noise-aware recording, landmark-to-LGD place matching (38 districts, 317 taluks), the no-made-up-facts checks, and the engineer board. 66 automated tests; 100/100 live edge-case checks (Tamil 38, English 36, Tanglish 14, bad input 12).
- **What if the voice or AI service fails?** Speech down → browser speech and the typed box. AI down → word rules still fill the form and run commands. Mishearing → one-line read-back, fix by voice. The app never crashes without keys. (Show it: turn Wi-Fi off if there is time.)
- **Who is your user?** A Tamil-speaking resident who sees the problem on the street and finds English forms, OTP logins and ward numbers hard. Second user: the ward engineer.

## Rules checklist (each area 25%) → where it is
| Rule asks for | Slide |
|---|---|
| Specific user, not "everyone" | 2 |
| Pain: how often, what it costs | 3 (97.82 lakh petitions; pothole fixed only after going viral; residents discouraged) |
| Evidence from real users | 3 (Sholinganallur reel; Ooty Manjanakorai water protest, DT Next 24 Apr 2026) |
| Market size | 4 (7.2 crore people, 38 districts / 317 taluks; rupee size marked "not yet validated") |
| Current solutions and competitors | 5 (CM Helpline 1100 / portal, Namma Chennai app, social media) |
| Why users switch, why voice is better | 5, 6 |
| What is hard to copy | 6 (language data, place data, grounding rules, miss log) |
| Realistic adoption estimate | 6 (target: 100 voice complaints in 1 ward in the first month; labelled target) |
| How it works, what we built on top of the APIs | 7 |
| Main task end to end by voice | 8 + live demo |
| Works in the user's language / mixed language | 7 (Tamil, English, Tanglish checks), demo |
| Key risks, fallback per risk, what we don't know | 10 |

## Be honest about
- Prototype: nothing is sent to any government system; department mappings are mock until verified.
- Tested with synthetic Sarvam voices and one speaker; not yet with elderly voices or a noisy street.
- News reports say the state plans an AI chatbot and voice bot for the CM Helpline. Our answer: we are the ward-level and engineer layer and can feed such systems; one config file per state.
