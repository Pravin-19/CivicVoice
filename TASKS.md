# TASKS (the app is written; these are run / verify / fix / ship)

Start each Claude Code session with: "Do task Tn from TASKS.md. Follow CLAUDE.md." Use /clear between tasks. Prefer the Sonnet model for routine work. Fixes only, no rewrites.

- [x] T1 Docker check (you). `docker compose up --build` with NO .env, open http://localhost:3000 in Chrome. Done when: main screen shows, badge says "Built-in rules (key not set)". If it fails, give Claude Code the last 50 log lines and fix the smallest thing.
- [ ] T2 Real voice test (you, Chrome and Edge; try Brave too). Say these in Tamil and in English, note what the app heard: the OMR pothole sentence; "bus stand pakkathula drainage thanni ozhugudhu"; "open manhole near school"; "no water supply in our colony". Done when: the full flow works by voice in at least one browser. Write down failures, do not fix them yet.
- [ ] T3 Fix list (Claude Code). Fix only what T2 found. Most Tamil wording problems are fixed by adding synonyms or stop words in config/tamil_nadu.json, with no code change. Done when: `node --test` still passes and T2 failures are gone.
- [ ] T4 Clean-clone test. Push to a PUBLIC GitHub repo, have a friend (or a fresh folder) `git clone` and `docker compose up` with no .env. Done when: it shows the main screen.
- [ ] T5 Demo video (you). 3 minutes max, upload to YouTube as public or unlisted (not Drive or Vimeo). Script is in SPEC.md section 11.
- [ ] T6 Deck PDF (text, not pictures). Sections in SPEC.md section 10. Needs a sourced market number and honest dependency risks. Check every claim against a source.
- [ ] T7 Submit before 30 Nov, 11:59 pm. Submit is final. Use the "friend clones it" tip first.

Stop adding features. Plan: T1 to T3 today, T4 to T6 tomorrow morning and afternoon, T7 by early evening, never in the last hour.
