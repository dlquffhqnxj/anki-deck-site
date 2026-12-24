# JLPT Daily classroom V2.4 — review candidate (2026-12-24 KST)

Original published classroom, catalog, original editions and legacy storage namespaces remain intact. V2.4 is an opt-in sibling page `index-v24.html`; do not replace or remove the existing fallback before browser and backup/restore validation.

| Priority | Change | Evidence / status |
|---|---|---|
| P0-1 | Date + revision isolation; preserve R1, R2 and previous records; additive backup member | 207 identical items eligible; 93 changed items excluded, exams never cross revisions; synthetic unit test PASS; synthetic Chromium ZIP round trip PASS; actual personal/offline file state pending |
| P0-2 | Date-specific revision banner, R1/R2 links, revision-specific CSV | Source/syntax checked; live R2 banner PASS; R1 link round trip pending |
| P1-3 | Same V2.4 UI and record rules online and offline; original standalone preserved | Shared source verified; public Chromium PASS; offline browser parity pending |
| P1-4 | Progress, first-graded score, focus mode, text controls, responsive CSS | Implemented; 375px/iPhone/iPad/Desktop live R2 banner PASS; R1 link round trip pending |
| P1-5 | Error reason/confidence, independent retry, 1/3/7/14/30 day interval | Pure queue/schedule regression PASS; error reason write PASS; full interval interaction pending |
| P2-6 | Related daily vocabulary/grammar, exact-text course search, Anki preview, optional local expression file search | Implemented; handbook-to-card semantic mapping and actual expression-file test pending; no AnkiWeb sync |
| P2-7 | Current edition first-answer weakness report, due review queue | Synthetic stats/queue PASS; cross-date adaptive recommendation not implemented |
| P2-8 | Existing date loader preserved, R2 split verified by SHA-256, content visibility on web/HTML, Node regression | Data/syntax regression PASS; Chromium smoke PASS; controlled load benchmark pending |

24 December R2 is a revision of the same 300 questions: 150 vocabulary, 75 grammar, 75 reading; 420 review entries and 150 daily grammar items remain unchanged. All prior source data preserved. R2 content is self-authored practice, not reproduced official exam material. Public files contain text only; no private download files or user records are committed.

Storage: original `jlpt-study:DATE:records:1` for R1 and older dates; 24 R1 legacy standalone `:records:r4:1` read as an alias. 24 R2 legacy standalone `:records:r2-20261224:1` read as an alias, new `:records:v24:r2:1`. New review metadata is date/revision separated. Daily grammar is shared only because the 24th R1/R2 pack is identical; individual prior keys remain intact. Browser origins / file URLs may not share local storage: export old ZIP first, restore on new origin; do not assume sync.

The full backup keeps the original index and edition/daily grammar/history members, with an additive `v24-records.json` supplement, identity check, and revision isolation. Previous backup reader will not restore new-only supplement. No actual user history was accessed. Back up before first usage.

Run from checkout: `node scripts/qa-v24.cjs`. Chromium synthetic browser + ZIP round trip + Pages deployment gates PASS for public review page; physical devices and actual user history are not verified. No daily scheduled generator is restarted.

Publishing: validation runs the new regression and adds exactly five text paths to the explicit Pages allowlist. QA documentation and test code stay outside the public distribution tree (scripts/).

## Post-deployment evidence — 2026-12-24 KST
- First deployment 51481728346: quality PASS, publish FAIL (strict public-file boundary rejected qa-v24.cjs).
- Fix commit aef04888c520ab55d05c4281475dfe2cffb069d9: moved QA to scripts/, added exactly five reviewed public text paths, preserved existing access gate, added disposable-browser regression.
- [Actions run 51482473830](https://github.com/dlquffhqnxj/anki-deck-site/actions/runs/51482473830): quality PASS and publish PASS. Chromium: 375/768/1440px horizontal overflow all false, R1/R2 answer isolation, existing synthetic record unchanged, error cause saved, focus mode and ZIP restore to a fresh browser context PASS. No actual user record used.
- [Live V2.4 page](https://dlquffhqnxj.github.io/anki-deck-site/daily/jlpt/index-v24.html?date=2026-12-24) inspected after publish: R2 revision, V2.4, 300-question edition, 24 editions and dashboard visible. Keep previous URL as rollback/legacy option. No daily generator automation resumed.
