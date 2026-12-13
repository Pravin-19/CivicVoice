# CivicVoice edge-case run

Run: 2026-12-13T06:52:52.402Z against http://localhost:3000 · 14 s · script: docs/round3/edge-run.js

**99 of 100 checks passed.** Live server, real Sarvam speech, voice and AI where the feature uses them. Speech round trips use the Sarvam voice, not a human speaker.

| Area | Checks | Passed | Failed |
|---|---|---|---|
| Page commands (citizen) | 33 | 33 | 0 |
| Page AI (track/home) | 7 | 7 | 0 |
| Review page edits | 6 | 6 | 0 |
| Yes / no / clear answers | 9 | 9 | 0 |
| District from speech (LGD) | 6 | 5 | 1 |
| Problem type from speech | 7 | 7 | 0 |
| Compare 1st vs 2nd description | 4 | 4 | 0 |
| Engineer board commands | 7 | 7 | 0 |
| Robustness (bad input) | 12 | 12 | 0 |
| Speech round trip (TTS→STT) | 9 | 9 | 0 |

| Language | Checks | Passed |
|---|---|---|
| ta | 38 | 38 |
| en | 36 | 35 |
| tanglish | 14 | 14 |
| - | 12 | 12 |

## Failures

| Area | Lang | Input | Expected | Got |
|---|---|---|---|---|
| District from speech (LGD) | en | Ooty | The Nilgiris | none |

## All checks

| # | Area | Lang | Input | Expected | Got | OK | ms |
|---|---|---|---|---|---|---|---|
| 1 | Page commands (citizen) | ta | [home] புது complaint raise பண்ணு | record | record | yes | 109 |
| 2 | Page commands (citizen) | ta | [home] இன்னொரு புகார் கொடுக்கணும் | record | record | yes | 6 |
| 3 | Page commands (citizen) | ta | [home] என் புகார்கள் | track | track | yes | 5 |
| 4 | Page commands (citizen) | ta | [home] உதவி | help | help | yes | 5 |
| 5 | Page commands (citizen) | ta | [home] மாநிலத்தை மாத்து | state | state | yes | 6 |
| 6 | Page commands (citizen) | ta | [home] ஏஜென்ட் பக்கம் | agent | agent | yes | 5 |
| 7 | Page commands (citizen) | ta | [home] இந்த பக்கத்தை எப்படி use பண்ணணும் தெரியல | help | help | yes | 11 |
| 8 | Page commands (citizen) | en | [home] raise a new complaint | record | record | yes | 5 |
| 9 | Page commands (citizen) | en | [home] track my complaint | track | track | yes | 9 |
| 10 | Page commands (citizen) | en | [home] open the agent mode | agent | agent | yes | 6 |
| 11 | Page commands (citizen) | en | [home] change the state | state | state | yes | 4 |
| 12 | Page commands (citizen) | en | [home] how does this work | help | help | yes | 6 |
| 13 | Page commands (citizen) | en | [home] can you say it in English | lang_en | lang_en | yes | 3 |
| 14 | Page commands (citizen) | tanglish | [home] puthu complaint raise pannu | record | record | yes | 5 |
| 15 | Page commands (citizen) | tanglish | [home] en pugargal | track | track | yes | 2 |
| 16 | Page commands (citizen) | tanglish | [home] english la pesu | lang_en | lang_en | yes | 4 |
| 17 | Page commands (citizen) | tanglish | [home] eppadi use pannanum | help | help | yes | 3 |
| 18 | Page commands (citizen) | ta | [status] tracking page-க்கு போகணும் | track | track | yes | 2 |
| 19 | Page commands (citizen) | ta | [status] பின்னாடி போ | back | back | yes | 3 |
| 20 | Page commands (citizen) | ta | [status] agent mode-க்கு மாத்து | agent | agent | yes | 3 |
| 21 | Page commands (citizen) | en | [status] go to the tracking page | track | track | yes | 3 |
| 22 | Page commands (citizen) | en | [status] go home | home | home | yes | 2 |
| 23 | Page commands (citizen) | en | [status] raise a new complaint | record | record | yes | 3 |
| 24 | Page commands (citizen) | tanglish | [status] pinnadi po | back | back | yes | 2 |
| 25 | Page commands (citizen) | en | [track] open agent page | agent | agent | yes | 3 |
| 26 | Page commands (citizen) | ta | [track] தமிழ்ல பேசு | lang_ta | lang_ta | yes | 2 |
| 27 | Page commands (citizen) | ta | [record] Guindy-ல road-ல பெரிய pothole இருக்கு, track பண்ணவே முடியல, ரொம்ப கஷ்டமா இருக்கு | none | none | yes | 2 |
| 28 | Page commands (citizen) | en | [record] can you say it in English | lang_en | lang_en | yes | 2 |
| 29 | Page commands (citizen) | ta | [review] submit பண்ணு | submit | submit | yes | 3 |
| 30 | Page commands (citizen) | en | [review] submit it | submit | submit | yes | 3 |
| 31 | Page commands (citizen) | ta | [review] ஆமா | none | none | yes | 2 |
| 32 | Page commands (citizen) | en | [review] my name is Pravin | contact | contact | yes | 2 |
| 33 | Page commands (citizen) | ta | [review] என் பேரு வந்து பிரவீன் | contact | contact | yes | 2 |
| 34 | Page AI (track/home) | en | [track] delete all my drafts | delete_drafts | delete_drafts | yes | 3 |
| 35 | Page AI (track/home) | ta | [track] முதல் draft delete பண்ணு | delete_draft | delete_draft | yes | 2 |
| 36 | Page AI (track/home) | ta | [track] என்னோட drafts எல்லாம் அழிச்சிரு | delete_drafts | delete_drafts | yes | 2 |
| 37 | Page AI (track/home) | ta | [track] CV-0006 open பண்ணு | open | open | yes | 2 |
| 38 | Page AI (track/home) | en | [track] show my closed complaints | show_tab | show_tab | yes | 299 |
| 39 | Page AI (track/home) | ta | [track] இன்னைக்கு வெயில் ரொம்ப அதிகமா இருக்கு | none | none | yes | 171 |
| 40 | Page AI (track/home) | en | [home] what is the weather today | none | none | yes | 156 |
| 41 | Review page edits | ta | இது ரொம்ப அவசரம் | change | change {"urgency":"high"} | yes | 16 |
| 42 | Review page edits | en | it is not urgent at all | change | change {"urgency":"low"} | yes | 22 |
| 43 | Review page edits | ta | district கோயம்புத்தூர் | change | change {"district":"Coimbatore"} | yes | 6 |
| 44 | Review page edits | en | my phone number is 9876543210 | change | change {"phone":"9876543210"} | yes | 21 |
| 45 | Review page edits | tanglish | idhu romba avasaram | change | change {"urgency":"high"} | yes | 14 |
| 46 | Review page edits | en | who won the cricket match yesterday | none | none {} | yes | 189 |
| 47 | Yes / no / clear answers | ta | சரி | yes | yes | yes | 2 |
| 48 | Yes / no / clear answers | ta | ஆமா correct தான் | yes | yes | yes | 2 |
| 49 | Yes / no / clear answers | ta | இல்ல | no | no | yes | 3 |
| 50 | Yes / no / clear answers | en | yes that is right | yes | yes | yes | 2 |
| 51 | Yes / no / clear answers | en | no that is wrong | no | no | yes | 3 |
| 52 | Yes / no / clear answers | ta | எல்லாம் அழிச்சிரு | clear | clear | yes | 2 |
| 53 | Yes / no / clear answers | en | clear everything and start again | clear | clear | yes | 2 |
| 54 | Yes / no / clear answers | tanglish | sari | yes | yes | yes | 3 |
| 55 | Yes / no / clear answers | tanglish | illa | no | no | yes | 3 |
| 56 | District from speech (LGD) | ta | நான் கோயம்புத்தூர்ல இருக்கேன் | Coimbatore | Coimbatore | yes | 2 |
| 57 | District from speech (LGD) | en | I live in Madurai | Madurai | Madurai | yes | 3 |
| 58 | District from speech (LGD) | en | Ooty | The Nilgiris | none | **no** | 6 |
| 59 | District from speech (LGD) | tanglish | naan chennai la irukken | Chennai | Chennai | yes | 1 |
| 60 | District from speech (LGD) | ta | மதுரை | Madurai | Madurai | yes | 2 |
| 61 | District from speech (LGD) | en | Tambaram | Chengalpattu | Chengalpattu | yes | 5 |
| 62 | Problem type from speech | ta | Street 3-ல street light நேத்து night-ல இருந்து எரியல | streetlight | streetlight | yes | 187 |
| 63 | Problem type from speech | ta | குப்பை ஒரு வாரமா எடுக்கல | garbage | garbage | yes | 149 |
| 64 | Problem type from speech | en | the drain is overflowing near the bus stop | drainage | drainage | yes | 177 |
| 65 | Problem type from speech | en | big pothole on the main road near the signal | road_damage | road_damage | yes | 184 |
| 66 | Problem type from speech | ta | மூணு நாளா குடிநீர் வரல | water_supply | water_supply | yes | 162 |
| 67 | Problem type from speech | tanglish | road la periya pallam irukku signal kitta | road_damage | road_damage | yes | 195 |
| 68 | Problem type from speech | en | there is an open manhole near the school gate | open_manhole | open_manhole | yes | 185 |
| 69 | Compare 1st vs 2nd description | ta | Ooty Street 3-ல street light எரியல → இல்ல, street light இல்ல, அங்க drain overflow ஆகுது, ர | replace | replace | yes | 144 |
| 70 | Compare 1st vs 2nd description | ta | Ooty Street 3-ல street light எரியல → நேத்து night-ல இருந்து எரியல, ரொம்ப இருட்டா இருக்கு ப | add | add | yes | 110 |
| 71 | Compare 1st vs 2nd description | en | Big pothole near Guindy signal → Actually it is not a pothole, garbage is not collected fo | replace | replace | yes | 117 |
| 72 | Compare 1st vs 2nd description | en | Big pothole near Guindy signal → it has been there for two weeks and bikes are falling | add | add | yes | 106 |
| 73 | Engineer board commands | ta | முதல் ticket open பண்ணு | open | open | yes | 3 |
| 74 | Engineer board commands | en | open CV 6 | open | open | yes | 2 |
| 75 | Engineer board commands | ta | closed list காட்டு | filter | filter | yes | 7 |
| 76 | Engineer board commands | ta | Chief Engineer பக்கம் | role | role | yes | 2 |
| 77 | Engineer board commands | en | speak in English | lang | lang | yes | 1 |
| 78 | Engineer board commands | tanglish | perungudi ticket kaattu | open | open | yes | 2 |
| 79 | Engineer board commands | en | what is the capital of France | none | none | yes | 158 |
| 80 | Robustness (bad input) | - | empty text → /api/agent | no crash (status < 500) | HTTP 200 | yes | 47 |
| 81 | Robustness (bad input) | - | 5,000 characters → /api/agent | no crash (status < 500) | HTTP 200 | yes | 129 |
| 82 | Robustness (bad input) | - | emoji only → /api/extract | no crash (status < 500) | HTTP 200 | yes | 130 |
| 83 | Robustness (bad input) | - | script tag → /api/page | no crash (status < 500) | HTTP 200 | yes | 135 |
| 84 | Robustness (bad input) | - | unknown state → /api/agent | no crash (status < 500) | HTTP 200 | yes | 2 |
| 85 | Robustness (bad input) | - | numbers only → /api/review | no crash (status < 500) | HTTP 200 | yes | 10 |
| 86 | Robustness (bad input) | - | wrong types → /api/district | no crash (status < 500) | HTTP 200 | yes | 3 |
| 87 | Robustness (bad input) | - | invalid JSON → /api/agent | no crash (status < 500) | HTTP 400 | yes | 1 |
| 88 | Robustness (bad input) | - | no body → /api/answer | no crash (status < 500) | HTTP 200 | yes | 1 |
| 89 | Robustness (bad input) | - | transcribe without audio → /api/transcribe | no crash (status < 500) | HTTP 400 | yes | 2 |
| 90 | Robustness (bad input) | - | speak empty text → /api/speak | no crash (status < 500) | HTTP 400 | yes | 1 |
| 91 | Robustness (bad input) | - | server still up after all of the above | 200 | 200 | yes | 0 |
| 92 | Speech round trip (TTS→STT) | ta | என் தெருவில் குப்பை ஒரு வாரமா எடுக்கல | same words (≥ 70%) | என் தெருவில் குப்பை 1 வாரமா எடுக்கல. (83%) | yes | 769 |
| 93 | Speech round trip (TTS→STT) | ta | மூணு நாளா குடிநீர் வரல | same words (≥ 70%) | 3 நாளா குடிநீர் வரல. (75%) | yes | 600 |
| 94 | Speech round trip (TTS→STT) | ta | பின்னாடி போ | same words (≥ 70%) | பின்னாடி போ. (100%) | yes | 442 |
| 95 | Speech round trip (TTS→STT) | en | There is a big pothole near Guindy signal | same words (≥ 70%) | There is a big pothole near Guindy signal. (100%) | yes | 955 |
| 96 | Speech round trip (TTS→STT) | en | Open the agent mode | same words (≥ 70%) | Open the Agent Mode. (100%) | yes | 501 |
| 97 | Speech round trip (TTS→STT) | en | Delete all my drafts | same words (≥ 70%) | Delete all my drafts. (100%) | yes | 1378 |
| 98 | Speech round trip (TTS→STT) | tanglish | Street light எரியல, Street 3 Ooty | same words (≥ 70%) | Street light எரியல. Street 3 Ooty. (100%) | yes | 781 |
| 99 | Speech round trip (TTS→STT) | tanglish | புது complaint raise பண்ணு | same words (≥ 70%) | புது complaint raise பண்ணு. (100%) | yes | 2088 |
| 100 | Speech round trip (TTS→STT) | tanglish | Track page-க்கு போ | same words (≥ 70%) | Crack Page-க்கு போ. (75%) | yes | 561 |
