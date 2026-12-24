# JLPT Daily Study V2.5 | 2026-12-24
## Change order and gates
1. V2.4 regression: R1/R2 separation and retained V2.4 backup format and record keys. Existing V2.4 Chromium CI test is retained and rerun; V2.5 adds R1 route, analysis, expression and bridge backup tests.
2. Cumulative analytics: latest canonical revision per date; first graded response and current retry schedule; level and 7/14/all date filters; independent daily grammar totals. No official JLPT scaled score. No records read from a user's device by deployment.
3. Expression linkage: local index/original HTML v3.9.0, 3,000 F IDs and 100 P IDs, exact normalized form matching only (not semantic certification). Private source/index excluded from GitHub. Local private audit (24 dates): 820/7,200 question answer forms and 1,457/2,880 review grammar terms uniquely match; 0 multiple-match cases; all other items remain unlinked/searchable. 
4. Anki: optional read-only collection-copy bridge (private delivery), 2,160 registered GUIDs from 12/23 base, 12/24 R1 and R2 APKGs; exact field SHA256 check; no AnkiWeb synchronization or collection writes. Snapshot stored separately from question grading; plans use the date/revision/ID and actual matching Anki card IDs. 
5. Performance: historical revision fetches per day in parallel, on-demand cumulative analysis loading only recorded dates in batches of 3, one computed statistics cache per question-list/record object. No unsupported speed-up estimate. 
## Evidence
- Local original offline HTML: all 12 existing embedded JSON/archive blocks byte-identical (24 dates, 7,200 questions, 23 daily grammar rounds, 188 course lessons). New private index only.
- Node syntax and deterministic V2.5 core unit tests: PASS.
- Actual expression index ID validation: PASS, 3,100 unique IDs.
- Read-only bridge test with real APKG collection copy and synthetic review log: PASS; actual user records not accessible.
- V2.4 legacy route remains; V2.5 opt-in page only. No automatic daily generation/scheduling changes. Public text asset allowlist adds 3 files; no private APKG/ZIP/PDF/index/registry or user records.
- Chromium automation: see publish workflow and qa-v24/qa-v25 reports; initial commit requires successful run to claim browser validation.
- Real offline HTML rendering and physical iPhone/iPad, user personal backup/AnkiWeb: not verified in this environment. Use existing V2.4 fallback and export a backup before changing devices or offline file paths.

## First browser evidence (GitHub 51485543139, quality job 159108357573)
- V2.4 Chromium PASS: R1/R2, backup, 375/768/1440px overflow 0, test elapsed 4,671ms (includes test steps, not page load).
- V2.5 Chromium PASS: R1 page, cumulative filter, local fixture expression search, imported snapshot, old/new backup round trip, 375/768/1440px overflow 0, test elapsed 5,345ms. Synthetic data only.
- Original publish job cancelled by concurrent Deck Maker merge 21c2f2e303f956998d9a6e1ed6eb1a29c962a6f3; use the newer combined-head publish result, never revert unrelated Deck Maker work.
- Additional rollback/restore test seeds prior date, actual revision-specific mock sessions, retry and flags, daily grammar and fixed grammar course; final status is recorded after the next GitHub run.
- Bridge actual three source APKG collection-copy tests: each modified one note and matched remaining 719, skipped 1, SHA256 unchanged; duplicate GUID registry rejected.

## Extended browser evidence
- Code/first QA commit: 606d377a89bbdc050289d72f2b8907f6397383f8. Extended regression commit: c8ef52b811ba961b09a550d7f9c27b094200ac5f.
- Run: https://github.com/dlquffhqnxj/anki-deck-site/actions/runs/51485981635 — quality job 159109836149 succeeded.
- V2.4 and V2.5 both PASS: prior date restore; retry/mark; separate R1/R2 mock sessions; 30-question daily grammar record; 20-question fixed grammar record; original and revision-specific backup restore; viewport overflow 0 at 375/768/1440px.
- V2.5 additionally passed cumulative scope/level filters; synthetic local index search; imported bridge restore; R1 route. Cumulative analysis observed 120ms and 1 edition request with the test profile (two studied dates, existing revision cached). These are test-environment observations, not a speedup or device forecast. Whole tests 5,003ms (V2.4) and 6,081ms (V2.5) are not page-load times.
- Publish job 159110420333: PASS. Actual deployed public page https://dlquffhqnxj.github.io/anki-deck-site/daily/jlpt/index-v25.html?date=2026-12-24 checked in live browser: 12/24 R2, V2.5 metadata and heading, cumulative analysis, 3,100 expression search and Anki bridge controls visible.
- Keep V2.5 opt-in REVIEW: no real user data, physical devices or offline browser verification. Existing route preserved.
