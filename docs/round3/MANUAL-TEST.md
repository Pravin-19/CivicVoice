# Manual voice test (13 Dec, 1:10–1:45 PM)

Open http://localhost:3000 (and /staff.html for the engineer page). Say "CivicVoice" once, then each line.
Tick ✅ / ❌. For every ❌ just tell Claude the line number; the voice log (/voice-log.html) shows what was heard.

## 1. Home
| # | Tamil | English | Tanglish | ✅/❌ |
|---|---|---|---|---|
| 1 | புது புகார் கொடுக்கணும் | I want to raise a new complaint | puthu complaint raise pannu | |
| 2 | என் புகார்கள் காட்டு | track my complaints | en complaints track pannu | |
| 3 | உதவி / இந்த பக்கத்தை எப்படி use பண்ணணும்? | how does this work? | eppadi use pannanum | |
| 4 | ஏஜென்ட் பக்கம் போ | open the agent mode | agent mode-ku po | |
| 5 | (off-topic) இன்னைக்கு வெயில் அதிகம் | what is the weather today | — | should say "not relevant" |

## 2. Record → Review → Submit (do one full complaint per language)
| # | Say | Expect | ✅/❌ |
|---|---|---|---|
| 6 | TA: "கோயம்புத்தூர் Gandhipuram bus stand பக்கத்துல குப்பை ஒரு வாரமா எடுக்கல" | district Coimbatore, problem garbage, read-back in Tamil | |
| 7 | EN: "There is a big pothole near Guindy signal in Chennai" | Chennai, road damage | |
| 8 | MIX: "Ooty Street 3-ல street light நேத்து night-ல இருந்து எரியல" | The Nilgiris, street light | |
| 9 | Answer the read-back: "ஆமா" / "yes" | moves to Review | |
| 10 | Correction: "இல்ல, street light இல்ல, drain overflow" | replaces the problem | |
| 11 | Review: "இது ரொம்ப அவசரம்" / "it is very urgent" | urgency → high | |
| 12 | Review: "என் பேரு வந்து Pravin, phone 98765 43210" | name Pravin (no "வந்து"), phone filled; asks "is the name right?" | |
| 13 | "submit பண்ணு" / "submit" | filed, CV number spoken, Status page | |
| 14 | Talk over the app while it is speaking | it stops and listens | |
| 15 | "Can you say it in English?" | repeats in English | |

## 3. Track / Status
| # | Say | Expect | ✅/❌ |
|---|---|---|---|
| 16 | "closed complaints காட்டு" / "show my closed complaints" | Closed tab | |
| 17 | "முதல் draft delete பண்ணு" → "ஆமா" | asks, then deletes | |
| 18 | Status: "பின்னாடி போ" / "go back" | Track page | |
| 19 | Status: "state மாத்து" | "change the state on Home" | |
| 20 | Status (Done ticket): "issue முடியல, திருப்பி open பண்ணு" | reopen form, reason filled | |

## 4. Engineer page (/staff.html)
| # | Say | Expect | ✅/❌ |
|---|---|---|---|
| 21 | "முதல் ticket open பண்ணு" / "open the first ticket" | ticket opens | |
| 22 | "வேலை ஆரம்பி" / "start work" | In progress | |
| 23 | "pothole fill பண்ணிட்டோம்" then "முடிஞ்சது" | note + Work done (photo optional) | |
| 24 | "Chief Engineer பக்கம்" / "Engineer பக்கம்" | role switches | |
| 25 | "closed list காட்டு" | Closed filter | |

## 5. Break it
| # | Try | Expect | ✅/❌ |
|---|---|---|---|
| 26 | Stay silent 5 s after "CivicVoice" | stops listening, no crash | |
| 27 | Turn Wi-Fi off, type a complaint in the box | still works / clear message | |
| 28 | Noise or two people talking | read-back lets you fix it | |
