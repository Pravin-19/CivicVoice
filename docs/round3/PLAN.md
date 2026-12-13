# CivicVoice Round 3 plan (finale 13 Dec 2026)

Branch: `round3`. `main` stays as the Round 2 submission.
Scope: **Chennai city first** (Greater Chennai Corporation, 200 wards, 15 zones). Other districts later, one at a time.

## Work items
1. **Chennai data** (`config/data/`)
   - [x] GCC departments, zones and wards from chennaicorporation.gov.in (`chennai_gcc.json`, checked 11 Dec)
   - [ ] LGD files for Chennai district (Pravin downloads them: the site needs a captcha) → `data-src/lgd/`
   - [ ] Other agencies in Chennai from their official sites: water and sewage, electricity, housing board, state highways (each with source link)
   - [ ] Place → ward → zone lookup from LGD localities and pincodes
2. **Routing**: issue type → GCC department or other agency; place → ward and zone. Never guess: ask when unclear.
3. **Engineer and Chief Engineer pages**: see [engineer-flow-spec.md](engineer-flow-spec.md) (status flow, SLA, reopen limit, 30 test cases).
4. **Voice test proof**: Pravin records Tamil, Tanglish and English test sentences; results go into `TEST-EVIDENCE.md` (said vs heard, date).
5. **Proof and docs**: README "What works, with proof" and "What doesn't work yet"; `DECISIONS.md`; `NOTICE` crediting LGD and GCC data.
6. **Pitch and interview**: see [pitch-notes.md](pitch-notes.md).

## Open questions
- Reopen limit wording (engineer spec).
- Pravin's use cases and business flows (coming).
