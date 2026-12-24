# 독립 웹 덱 제작기 변경 이력

[제작기 열기](https://dlquffhqnxj.github.io/anki-deck-site/deck-maker/)

## v1.2.0 · 2026-12-24

- Add seven subject-specific authoring variants: TOEIC vocabulary and RC, JLPT vocabulary, grammar recall and choice, electrical concepts/formulas and CBT. New identity namespaces; old schemas remain unchanged.
- Add local PNG/JPEG/WebP and MP3/WAV/OGG files, reference and signature validation, offline preview, APKG media map, and per-file SHA-256 in MASTER, QA, RUN and manifest. Caps: 8 MiB each / 16 MiB total. Rights, semantic quality and physical-device checks remain separate.
- Reuse validated prior-candidate media during updates; reject changing bytes under a prior filename (rename the new asset). Do not migrate existing external note types, overwrite existing decks or include private source cards in public fixtures.

- Media is deliberately one local file per designated field; legacy multi-image/embedded SVG/audio widgets must be explicitly adapted, never silently flattened. Existing deck audio and images stay in their approved releases.

## v1.1.0 · 2026-12-24

- Apply the first three producer improvements: targeted RULE-05/06/07 checks, card QA ledger, and explicit workbook-sheet audit with source row records. Existing renderer baseline remains RULE-06 v1.3.0; latest common policy is partially implemented.
- Block answer-index/text mismatches, explicit unresolved source status and unsafe external-identity updates. Record review findings separately from static errors; human and native/device validation remain separate.
- Audit all sheets, identify title rows and card headers, select one compatible sheet, record unselected/unsupported sheets and source-row metadata. No existing deck, review history, or published release is modified.
- Adopt single-digit producer minor numbering: v0.14.0 → v1.1.0; v1.9.0 → v2.1.0. Historical versions remain unchanged.

## v0.14.0 · 2026-12-10

- 운영 기준 탭에서 공통 제작 플랫폼 v1.7.0-RC1, RULE-06 v1.7.0과 RULE-07 v1.3.0을 열 수 있습니다.
- TOEIC RC Part 5·6·7 조작형 표본과 별도 RC 덱의 학습 기록 이관 방법을 연결했습니다. [공통 플랫폼 미리보기](https://dlquffhqnxj.github.io/anki-deck-site/preview.html?id=anki-deck-platform-v1.7.0-rc1)

## v0.13.0 · 2026-12-03

- 공통 UI는 2026-11-19의 RULE-06 v1.3.0을 적용합니다. 실행 기록과 manifest에 2026-12-03 보완 기준, 비교 버전, 전체 노트·카드, 이번 적용 수량과 급수별 카드 수를 기록합니다.
- 모든 제작 모델의 카드 하단에 **업데이트 노트**를 추가했습니다. 앞면에서 전체 수량을 확인하고, 답면에서 해당 노트의 변경 필드를 직전판과 나란히 볼 수 있습니다. 기존 후보의 NoteID와 이전 TSV를 대조합니다.
- 제작 결과의 **업데이트 노트**에서 같은 비교를 독립 HTML로 내려받고, UTF-8 텍스트에서도 수량과 검수 상태를 볼 수 있습니다. MASTER에는 급수별 집계와 변경 필드를 기록합니다. 운영 기준 탭에는 Kanji LAB의 적용 수량과 喜ばしい 음원 사례를 실었습니다.

Kanji LAB·한자혁명 표본을 Anki 엔진 26.09.5에서 새로 가져왔습니다. v0.12.0으로 만든 표본에도 각각 새 노트 한 개와 수정 한 개를 적용해 이전 카드 6장·3장의 ID, 일정, 플래그와 복습 이력을 대조했습니다. 재가져오기에서 추가·수정은 모두 0건입니다. Chromium에서 세 폭(390·768·1440px)으로 카드의 수량과 필드 비교를 확인했습니다. 실기기와 AnkiWeb 동기화는 미검증입니다.

## v0.12.0 · 2026-11-27

- Anki의 답면 위치 표시를 사용하고, HTML 미리보기에서 정답을 열면 해당 위치로 이동합니다. 카드의 내 기록 패널은 Anki가 제공하는 현재 플래그를 함께 표시합니다.
- 개념 노트의 ConceptID와 실전문항의 LinkedConceptID를 같은 Anki 태그로 내보냅니다. 답면에서 해당 개념에 연결된 노트와 문제를 찾는 검색식을 복사할 수 있습니다.
- 오답·플래그 필터에 오늘 다시 평가한 카드, 시험 전 20장, FSRS 예상 회상 확률 90% 미만, 반복 실패 카드 검색을 추가했습니다. Anki 사용법에는 iPhone·iPad 플래그 지정, 형제 카드 미루기, 일본어 발음 재생 위치를 안내합니다.
- 내 덱에서 Anki 반복 실패 카드의 NoteID로 작성 화면을 엽니다. Anki에서 갱신 전후에 내보낸 노트의 GUID를 대조해 개인 태그와 반복 실패 태그만 복원하는 TSV를 만듭니다.
- 일본어 제작 모델에서 Anki 내장 발음을 선택하면 입력한 읽기와 예문을 답면에서 재생합니다.

## v0.11.0 · 2026-11-27

- 신규·누적 제작에서 RULE-06 v1.3.0과 모델, 카드 UI, 기능별 기본값을 확정한다. RUN.json과 manifest.json에 기준서 해시, 적용 범위, 자동 검사와 별도로 입력한 검수 결과를 남긴다.
- 실제 APKG의 노트 필드·태그·카드 ID·순서를 제작 데이터와 대조하고, 같은 템플릿으로 표시한 표본 앞뒷면을 HTML과 검증한다. 파트·영역별 추가·누적·이동 수량과 노트·카드·문항 수를 구분한다.
- 오답·플래그 필터에 노트 유형, 카드 유형과 해당 파트 범위, 수동 복사와 붙여넣기 확인을 추가했다. 미리보기는 추가·수정·유지와 파트별로 볼 수 있으며 NoteID와 CardID를 표시한다.
- 이전 후보의 NoteID·GUID·Note Type ID·필드 순서·카드 ID·ord와 기존 학습 기능 선택을 업데이트에서 재사용한다. 기기와 AnkiWeb 검수는 실행 환경과 실제 결과를 기록한다.
- 한자혁명 카드에서 보기를 열어 답한 뒤 답면으로 넘어가면 그 응답 결과를 그대로 표시한다.

**검증** — Kanji LAB 2노트·6카드와 한자혁명 2노트·2카드를 Anki 엔진 26.09.4의 시험 컬렉션에 가져와 양면과 필터 검색을 확인했다. v0.10.1 후보 위에 수정·추가판을 가져오고 다시 가져왔을 때 기존 카드 ID·예정일·복습 로그·깃발이 유지됐다. Chromium에서 390px·1440px 미리보기와 기존 브라우저 덱·개인 복습 기록을 확인했다. Desktop 화면·iPhone·iPad 실기기와 AnkiWeb은 검증 범위 밖이다.

## v0.10.1 · 2026-11-26

- 옛 제작 이력에 학습 설정이 없으면 ‘내 덱’에서 `Cannot read properties of undefined (reading 'included')`가 발생하던 오류를 수정했다. 저장된 덱을 열거나 수정할 때 해당 모델의 기본값을 보충하며 사용자가 끈 기능과 기존 제작본을 보존한다.
- Anki 사용법 미리보기를 추가했다. 한자 한 노트의 세 카드, 직접 쓰기와 보기 도움, 확신도, 반복 오답에서 원문항 두 개를 혼동 미션 한 장으로 연결하는 과정을 실제 카드 양식으로 연습한다. 연습 APKG와 짝이 맞는 객관식 원본 백업을 받을 수 있다. [사용법 미리보기](https://dlquffhqnxj.github.io/anki-deck-site/deck-maker/?guide=anki)
- **검증** — v0.1.0으로 만든 ‘JLPT N5 제작 표본’을 v0.10.0에서 열어 오류를 재현했다. 패치 후 기존 APKG가 바이트 단위로 같았고, 작성 초안·백업 복원·개인 복습과 30장 누적 제작을 확인했다. Anki 26.9.4 엔진에 옛 APKG와 새 APKG를 차례로 가져와 노트 ID 10개, 카드 ID 30개, 학습한 카드의 예정일과 이력이 유지되는지 확인했다. 사용법 예제는 Anki가 렌더링한 두 원문항에서 발급한 코드를 제작기에 반영해 미션 한 장을 누적했다. 3장 APKG를 재가져와도 수량과 복습 이력이 유지됐다. iPhone·iPad 실기기와 AnkiWeb 계정 동기화는 추가 확인 대상이다.

## v0.10.0 · 2026-11-26

- 내 덱에서 누적 저장한 노트로 바로 공부하고 마지막 카드부터 이어 푼다. 한자 노트의 세 카드 유형은 학습 결과를 따로 저장한다.
- 오답, 찍어서 맞힌 정답, 보기 도움을 받아 맞힌 카드를 덱별로 최대 세 장씩 복습한다. 결과에서 회복한 수, 직접 떠올려 맞힌 수, 이번 묶음에 남은 수를 확인한다.
- 같은 오답 보기를 두 번 이상 고르면 원문항에서 두 문장짜리 혼동 미션을 작성할 수 있다. 검토 후 저장한 미션만 누적한다. 제작한 덱의 웹 응답은 버전별 검수에 자동 반영하며 다른 학습 환경의 코드·JSON도 가져올 수 있다.

**확인한 범위** — 브라우저에서 보기 도움 세 장을 풀고 창을 다시 연 뒤, 두 장을 직접 맞혔을 때 원본 3노트와 남은 복습 한 장을 확인했다. 두 버전의 객관식 학습 기록, 원문항 두 개를 미션 한 장으로 누적한 결과, 같은 미션 재저장, 기록 끄기와 390px 화면을 확인했다. 기존 195노트 업데이트는 Anki 26.9.4 엔진에서 카드 ID·복습 이력·예정일이 유지됐다. iPhone·iPad 실기기와 AnkiWeb은 추가 확인 대상이다.

## v0.9.0 · 2026-11-26

- ‘내 덱’에서 노트를 입력하며 실제 카드 양식의 앞면·뒷면을 확인한다. 카드 구성을 고르면 입력 예와 생성할 카드 수를 보여준다. 입력 미리보기와 제작 결과 미리보기에서 시험한 응답은 별도 임시 공간에서 처리한다.
- 신규 노트와 선택한 수정 건수를 반영해 저장 후의 노트·카드 수를 표시한다. 누적 저장 후 같은 화면에서 APKG를 제작하거나 최근 제작본을 내려받는다.
- 마지막 덱에서 직접 작성·표 붙여넣기 초안을 이어 쓴다. 카드 유형과 앞·뒷면 선택, 입력 위치도 덱별로 기억한다.

**검증** — Chromium에서 신규 10개와 해설 수정 3개를 기존 100문항에 적용해 110장을 제작하고, 같은 13행을 다시 넣어 모두 동일로 분류되는지 확인했다. 한자 노트의 여섯 앞·뒷면을 Anki 26.9.4의 출력과 대조했다. 390px·1500px 레이아웃, 새로고침 후 입력 위치, 미리보기 기록 분리, 기존 195노트의 카드 ID·복습 이력·예정일 보존을 확인했다. iPhone·iPad 실기기와 AnkiWeb 검증은 남아 있다.

## v0.8.0 · 2026-11-26

- **오답으로 문제 만들기** — 반복해서 틀린 보기를 골라 원문항에 연결한 미션 초안을 만든다. 두 문장에서 서로 다른 표현이 답이 되어야 하며, 결정 단서도 함께 채점한다. 검토한 미션을 누적하면 같은 표현 쌍의 NoteID를 재사용한다.
- **보기 전 직접 쓰기** — 단어·한자 읽기 및 동사 활용에서 직접 쓴 정답과 보기를 연 뒤 맞힌 답을 구분한다. 보기 도움을 받은 문제는 최대 세 개씩 다시 쓴다.
- **덱 버전별 검수** — 제작자가 학습 코드나 JSON을 가져와 같은 노트·보기의 오답 횟수와 전체 응답 수를 비교한다. 저장한 두 제작본에서 바뀐 질문·보기·해설을 확인하고 원문을 열 수 있다.
- **일본어 표본과 배포** — 혼동 표현 10쌍, 20문장을 10장 APKG로 제공한다. 같은 고정 주소에 새 제작기를 배포하고 GitHub에는 제작기 전용 버전 태그, 릴리스 노트, 오프라인 HTML, 표본 APKG와 미리보기를 남긴다.

### 확인한 범위

10장의 APKG를 Anki 26.9.4 엔진에 가져와 앞·뒷면 20개를 렌더링했다. 이전 제작기의 195노트 덱을 v0.8.0으로 다시 제작해 가져왔을 때 노트·카드 ID와 학습한 카드의 복습 이력·예정일이 유지됐다. Chromium에서 10개 미션의 표현·단서 채점, 원문항 두 개를 한 미션에 누적, 보기 도움 네 문제 중 세 문제 재도전, 390px 화면을 확인했다. 두 덱 버전의 같은 오답이 4/5와 3/4로 비교되고 수정한 해설이 열렸다. 이 횟수는 기능 검수용 데이터다. iPhone·iPad 실기기와 AnkiWeb 학습 검증은 남아 있다.

## v0.7.0 · 2026-11-26

- **확신도 복습** — 객관식 정답 확인 후 ‘찍어서 맞혔어요’를 선택하면 확신도 복습에 담는다. 다시 맞혀도 아직 헷갈리는 문제는 목록에 남는다.
- **반복해서 헷갈린 보기** — 선택한 오답과 정답의 텍스트 조합을 덱별로 집계한다. 같은 조합을 두 번 이상 틀리면 실제 문항과 작성된 풀이 근거를 함께 볼 수 있다. v0.7.0에서 푼 답부터 집계한다.
- **7일 변형 문제 짝짓기** — 내 덱에서 원문항과 변형 문항을 검색하고 지문·질문·보기·정답을 비교한다. 원문항의 NoteID로 연결을 저장해 같은 개념 안에서도 지정한 변형 문항이 열린다. 설정은 누적 원본과 전체 백업에 포함된다.
- **디자인** — 제작 화면에서 누적 노트 수, 생성 카드 수, 최근 덱 버전을 구분하고 현재 단계의 작업을 강조한다. 모바일은 선택한 덱을 먼저 표시한다. 학습 카드는 채점 결과 근처에서 확신도를 바로 기록한다.

### 확인한 범위

Chromium에서 확신도 재도전, 자리를 바꾼 보기의 혼동 집계, 두 원문항에 각각 지정한 변형 지문, 390px 화면의 덱 전환과 백업 복원을 확인했다. 날짜를 조정해 6일째 대기, 7일째 재시험, 다시 틀렸을 때 14일째 재시험을 확인했다. Anki 26.9.4 엔진에서 v0.6.0의 195노트 덱을 업데이트해 카드 ID, 복습 이력과 예정일이 유지되는지 검증했다. iPhone·iPad 앱과 AnkiWeb 실사용 검증은 남아 있다.

## v0.6.0 · 2026-11-26

- **내 덱과 누적 제작** — 덱별로 원본·초안·카드 설정·제작 이력을 보관한다. 직접 작성하거나 표와 파일을 가져오면 신규·수정 후보·동일·충돌·급수 제외를 구분한다. 수정을 선택하면 같은 NoteID로 내용을 갱신한다. 이전 자료를 매번 합칠 필요 없이 누적 원본에서 APKG를 만든다.
- **버전과 복원** — 덱 전체 백업 ZIP에 원본, 작성 중인 내용, 설정, 이전 제작본을 담는다. 복원 시 파일 해시를 점검하고 과거 제작본을 다시 열 수 있다. 기존 브라우저의 v0.5.0 제작 이력은 같은 주소에서 내 덱에 연결된다.
- **오답 복습과 카드 설계** — 선택한 오답, 정답, 작성자가 입력한 풀이 근거와 보기 해설을 함께 본다. 학습자가 이유를 표시하고 최대 3문항씩 재도전한다. 회상·쓰기형은 정답 확인 후 스스로 판정한다. 내 덱의 학습 설계 점검에서 오답 비교 설명과 회상 근거가 비어 있는 노트를 바로 열 수 있다.

제작기 버전은 화면과 제작 기록에 표시한다. 덱 버전은 덱별로 관리한다. 학습 중 카드에서 남긴 오답 이유와 복습 미션은 학습 기기에 저장한다.

### 확인한 범위

Chromium에서 누적 제작, 덱별 초안 분리, 별도 브라우저 환경으로의 전체 백업 복원, 선택형 오답 재도전을 확인했다. Anki 26.9.4 엔진에서 기존 100노트에 신규 95노트와 수정 3노트를 반영했고, 학습한 카드의 복습 이력과 예정일이 유지됐다. iPhone·iPad와 AnkiWeb에서의 실사용 검증은 남아 있다.

### v0.7.0 학습 기능 후보

1. **확신도 복습** — 맞혔지만 찍은 문제를 표시해 별도로 다시 푼다.
2. **보기별 혼동 분석** — 같은 오답 보기와 정답을 반복해서 혼동한 조합을 모아 비교한다.
3. **7일 변형 문제 짝짓기** — 제작 화면에서 원문항과 다른 지문의 재시험 문항을 연결하고 두 문제를 함께 미리 본다.

## v0.5.0 · 2026-11-24

Kanji LAB v1.9.2형과 한자혁명 v1.10.0형을 제작 모델에 추가했다. 선택한 모델에 따라 작성 필드와 앞·뒷면, 학습 설정, 내 기록 구성이 달라진다.
