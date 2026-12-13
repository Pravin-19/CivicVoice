# CivicVoice edge-case run

Run: 2026-12-13T07:01:06.386Z against http://localhost:3000 · 9 s · script: docs/round3/edge-run.js

**100 of 100 checks passed.** Live server, real Sarvam speech, voice and AI where the feature uses them. Speech round trips use the Sarvam voice, not a human speaker.

| Area | Checks | Passed | Failed |
|---|---|---|---|
| Page commands (citizen) | 33 | 33 | 0 |
| Page AI (track/home) | 7 | 7 | 0 |
| Review page edits | 6 | 6 | 0 |
| Yes / no / clear answers | 9 | 9 | 0 |
| District from speech (LGD) | 6 | 6 | 0 |
| Problem type from speech | 7 | 7 | 0 |
| Compare 1st vs 2nd description | 4 | 4 | 0 |
| Engineer board commands | 7 | 7 | 0 |
| Robustness (bad input) | 12 | 12 | 0 |
| Speech round trip (TTS→STT) | 9 | 9 | 0 |

| Language | Checks | Passed |
|---|---|---|
| ta | 38 | 38 |
| en | 36 | 36 |
| tanglish | 14 | 14 |
| - | 12 | 12 |

## Failures

None.

## All checks

| # | Area | Lang | Input | Expected | Got | OK | ms |
|---|---|---|---|---|---|---|---|
| 1 | Page commands (citizen) | ta | [home] புது complaint raise பண்ணு | record | record | yes | 66 |
| 2 | Page commands (citizen) | ta | [home] இன்னொரு புகார் கொடுக்கணும் | record | record | yes | 5 |
| 3 | Page commands (citizen) | ta | [home] என் புகார்கள் | track | track | yes | 4 |
| 4 | Page commands (citizen) | ta | [home] உதவி | help | help | yes | 3 |
| 5 | Page commands (citizen) | ta | [home] மாநிலத்தை மாத்து | state | state | yes | 4 |
| 6 | Page commands (citizen) | ta | [home] ஏஜென்ட் பக்கம் | agent | agent | yes | 2 |
| 7 | Page commands (citizen) | ta | [home] இந்த பக்கத்தை எப்படி use பண்ணணும் தெரியல | help | help | yes | 4 |
| 8 | Page commands (citizen) | en | [home] raise a new complaint | record | record | yes | 3 |
| 9 | Page commands (citizen) | en | [home] track my complaint | track | track | yes | 6 |
| 10 | Page commands (citizen) | en | [home] open the agent mode | agent | agent | yes | 3 |
| 11 | Page commands (citizen) | en | [home] change the state | state | state | yes | 3 |
| 12 | Page commands (citizen) | en | [home] how does this work | help | help | yes | 5 |
| 13 | Page commands (citizen) | en | [home] can you say it in English | lang_en | lang_en | yes | 5 |
| 14 | Page commands (citizen) | tanglish | [home] puthu complaint raise pannu | record | record | yes | 3 |
| 15 | Page commands (citizen) | tanglish | [home] en pugargal | track | track | yes | 1 |
| 16 | Page commands (citizen) | tanglish | [home] english la pesu | lang_en | lang_en | yes | 3 |
| 17 | Page commands (citizen) | tanglish | [home] eppadi use pannanum | help | help | yes | 3 |
| 18 | Page commands (citizen) | ta | [status] tracking page-க்கு போகணும் | track | track | yes | 2 |
| 19 | Page commands (citizen) | ta | [status] பின்னாடி போ | back | back | yes | 3 |
| 20 | Page commands (citizen) | ta | [status] agent mode-க்கு மாத்து | agent | agent | yes | 3 |
| 21 | Page commands (citizen) | en | [status] go to the tracking page | track | track | yes | 6 |
| 22 | Page commands (citizen) | en | [status] go home | home | home | yes | 3 |
| 23 | Page commands (citizen) | en | [status] raise a new complaint | record | record | yes | 3 |
| 24 | Page commands (citizen) | tanglish | [status] pinnadi po | back | back | yes | 3 |
| 25 | Page commands (citizen) | en | [track] open agent page | agent | agent | yes | 2 |
| 26 | Page commands (citizen) | ta | [track] தமிழ்ல பேசு | lang_ta | lang_ta | yes | 2 |
| 27 | Page commands (citizen) | ta | [record] Guindy-ல road-ல பெரிய pothole இருக்கு, track பண்ணவே முடியல, ரொம்ப கஷ்டமா இருக்கு | none | none | yes | 2 |
| 28 | Page commands (citizen) | en | [record] can you say it in English | lang_en | lang_en | yes | 2 |
| 29 | Page commands (citizen) | ta | [review] submit பண்ணு | submit | submit | yes | 2 |
| 30 | Page commands (citizen) | en | [review] submit it | submit | submit | yes | 2 |
| 31 | Page commands (citizen) | ta | [review] ஆமா | none | none | yes | 2 |
| 32 | Page commands (citizen) | en | [review] my name is Pravin | contact | contact | yes | 3 |
| 33 | Page commands (citizen) | ta | [review] என் பேரு வந்து பிரவீன் | contact | contact | yes | 4 |
| 34 | Page AI (track/home) | en | [track] delete all my drafts | delete_drafts | delete_drafts | yes | 4 |
| 35 | Page AI (track/home) | ta | [track] முதல் draft delete பண்ணு | delete_draft | delete_draft | yes | 2 |
| 36 | Page AI (track/home) | ta | [track] என்னோட drafts எல்லாம் அழிச்சிரு | delete_drafts | delete_drafts | yes | 2 |
| 37 | Page AI (track/home) | ta | [track] CV-0006 open பண்ணு | open | open | yes | 2 |
| 38 | Page AI (track/home) | en | [track] show my closed complaints | show_tab | show_tab | yes | 270 |
| 39 | Page AI (track/home) | ta | [track] இன்னைக்கு வெயில் ரொம்ப அதிகமா இருக்கு | none | none | yes | 151 |
| 40 | Page AI (track/home) | en | [home] what is the weather today | none | none | yes | 156 |
| 41 | Review page edits | ta | இது ரொம்ப அவசரம் | change | change {"urgency":"high"} | yes | 9 |
| 42 | Review page edits | en | it is not urgent at all | change | change {"urgency":"low"} | yes | 11 |
| 43 | Review page edits | ta | district கோயம்புத்தூர் | change | change {"district":"Coimbatore"} | yes | 3 |
| 44 | Review page edits | en | my phone number is 9876543210 | change | change {"phone":"9876543210"} | yes | 10 |
| 45 | Review page edits | tanglish | idhu romba avasaram | change | change {"urgency":"high"} | yes | 7 |
| 46 | Review page edits | en | who won the cricket match yesterday | none | none {} | yes | 150 |
| 47 | Yes / no / clear answers | ta | சரி | yes | yes | yes | 3 |
| 48 | Yes / no / clear answers | ta | ஆமா correct தான் | yes | yes | yes | 3 |
| 49 | Yes / no / clear answers | ta | இல்ல | no | no | yes | 2 |
| 50 | Yes / no / clear answers | en | yes that is right | yes | yes | yes | 3 |
| 51 | Yes / no / clear answers | en | no that is wrong | no | no | yes | 3 |
| 52 | Yes / no / clear answers | ta | எல்லாம் அழிச்சிரு | clear | clear | yes | 2 |
| 53 | Yes / no / clear answers | en | clear everything and start again | clear | clear | yes | 1 |
| 54 | Yes / no / clear answers | tanglish | sari | yes | yes | yes | 2 |
| 55 | Yes / no / clear answers | tanglish | illa | no | no | yes | 2 |
| 56 | District from speech (LGD) | ta | நான் கோயம்புத்தூர்ல இருக்கேன் | Coimbatore | Coimbatore | yes | 1 |
| 57 | District from speech (LGD) | en | I live in Madurai | Madurai | Madurai | yes | 1 |
| 58 | District from speech (LGD) | en | Ooty | The Nilgiris | The Nilgiris | yes | 5 |
| 59 | District from speech (LGD) | tanglish | naan chennai la irukken | Chennai | Chennai | yes | 1 |
| 60 | District from speech (LGD) | ta | மதுரை | Madurai | Madurai | yes | 1 |
| 61 | District from speech (LGD) | en | Tambaram | Chengalpattu | Chengalpattu | yes | 3 |
| 62 | Problem type from speech | ta | Street 3-ல street light நேத்து night-ல இருந்து எரியல | streetlight | streetlight | yes | 184 |
| 63 | Problem type from speech | ta | குப்பை ஒரு வாரமா எடுக்கல | garbage | garbage | yes | 170 |
| 64 | Problem type from speech | en | the drain is overflowing near the bus stop | drainage | drainage | yes | 233 |
| 65 | Problem type from speech | en | big pothole on the main road near the signal | road_damage | road_damage | yes | 205 |
| 66 | Problem type from speech | ta | மூணு நாளா குடிநீர் வரல | water_supply | water_supply | yes | 189 |
| 67 | Problem type from speech | tanglish | road la periya pallam irukku signal kitta | road_damage | road_damage | yes | 197 |
| 68 | Problem type from speech | en | there is an open manhole near the school gate | open_manhole | open_manhole | yes | 177 |
| 69 | Compare 1st vs 2nd description | ta | Ooty Street 3-ல street light எரியல → இல்ல, street light இல்ல, அங்க drain overflow ஆகுது, ர | replace | replace | yes | 128 |
| 70 | Compare 1st vs 2nd description | ta | Ooty Street 3-ல street light எரியல → நேத்து night-ல இருந்து எரியல, ரொம்ப இருட்டா இருக்கு ப | add | add | yes | 178 |
| 71 | Compare 1st vs 2nd description | en | Big pothole near Guindy signal → Actually it is not a pothole, garbage is not collected fo | replace | replace | yes | 141 |
| 72 | Compare 1st vs 2nd description | en | Big pothole near Guindy signal → it has been there for two weeks and bikes are falling | add | add | yes | 131 |
| 73 | Engineer board commands | ta | முதல் ticket open பண்ணு | open | open | yes | 3 |
| 74 | Engineer board commands | en | open CV 6 | open | open | yes | 3 |
| 75 | Engineer board commands | ta | closed list காட்டு | filter | filter | yes | 8 |
| 76 | Engineer board commands | ta | Chief Engineer பக்கம் | role | role | yes | 2 |
| 77 | Engineer board commands | en | speak in English | lang | lang | yes | 3 |
| 78 | Engineer board commands | tanglish | perungudi ticket kaattu | open | open | yes | 2 |
| 79 | Engineer board commands | en | what is the capital of France | none | none | yes | 158 |
| 80 | Robustness (bad input) | - | empty text → /api/agent | no crash (status < 500) | HTTP 200 | yes | 40 |
| 81 | Robustness (bad input) | - | 5,000 characters → /api/agent | no crash (status < 500) | HTTP 200 | yes | 148 |
| 82 | Robustness (bad input) | - | emoji only → /api/extract | no crash (status < 500) | HTTP 200 | yes | 155 |
| 83 | Robustness (bad input) | - | script tag → /api/page | no crash (status < 500) | HTTP 200 | yes | 147 |
| 84 | Robustness (bad input) | - | unknown state → /api/agent | no crash (status < 500) | HTTP 200 | yes | 3 |
| 85 | Robustness (bad input) | - | numbers only → /api/review | no crash (status < 500) | HTTP 200 | yes | 15 |
| 86 | Robustness (bad input) | - | wrong types → /api/district | no crash (status < 500) | HTTP 200 | yes | 4 |
| 87 | Robustness (bad input) | - | invalid JSON → /api/agent | no crash (status < 500) | HTTP 400 | yes | 1 |
| 88 | Robustness (bad input) | - | no body → /api/answer | no crash (status < 500) | HTTP 200 | yes | 2 |
| 89 | Robustness (bad input) | - | transcribe without audio → /api/transcribe | no crash (status < 500) | HTTP 400 | yes | 2 |
| 90 | Robustness (bad input) | - | speak empty text → /api/speak | no crash (status < 500) | HTTP 400 | yes | 2 |
| 91 | Robustness (bad input) | - | server still up after all of the above | 200 | 200 | yes | 0 |
| 92 | Speech round trip (TTS→STT) | ta | என் தெருவில் குப்பை ஒரு வாரமா எடுக்கல | same words (≥ 70%) | என் தெருவில் குப்பை 1 வாரமா எடுக்கல. (83%) | yes | 329 |
| 93 | Speech round trip (TTS→STT) | ta | மூணு நாளா குடிநீர் வரல | same words (≥ 70%) | 3 நாளா குடிநீர் வரல. (75%) | yes | 310 |
| 94 | Speech round trip (TTS→STT) | ta | பின்னாடி போ | same words (≥ 70%) | பின்னாடி போ. (100%) | yes | 319 |
| 95 | Speech round trip (TTS→STT) | en | There is a big pothole near Guindy signal | same words (≥ 70%) | There is a big pothole near Guindy signal. (100%) | yes | 296 |
| 96 | Speech round trip (TTS→STT) | en | Open the agent mode | same words (≥ 70%) | Open the Agent Mode. (100%) | yes | 234 |
| 97 | Speech round trip (TTS→STT) | en | Delete all my drafts | same words (≥ 70%) | Delete ALL My Drafts (100%) | yes | 231 |
| 98 | Speech round trip (TTS→STT) | tanglish | Street light எரியல, Street 3 Ooty | same words (≥ 70%) | Street light எரியல. Street 3, Ooty. (100%) | yes | 302 |
| 99 | Speech round trip (TTS→STT) | tanglish | புது complaint raise பண்ணு | same words (≥ 70%) | புது complaint raise பண்ணு. (100%) | yes | 258 |
| 100 | Speech round trip (TTS→STT) | tanglish | Track page-க்கு போ | same words (≥ 70%) | Track page-க்கு போ. (100%) | yes | 270 |
