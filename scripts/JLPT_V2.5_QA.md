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
