# Anki Deck Library

[공개 덱 라이브러리](https://dlquffhqnxj.github.io/anki-deck-site/)

2026-11-23 기준 덱 10개, 제작 표본 2개, 공통 제작 플랫폼 1개와 이전판을 포함해 릴리스 26건을 제공합니다. 대표 화면 52장과 실제 카드 동작 미리보기 18개를 볼 수 있습니다. 별도 학습 예시 7개에서는 브라우저에서 정답과 해설을 확인할 수 있습니다.

과목·JLPT 급수·학습 목적과 검색어로 덱을 찾을 수 있습니다. 한자혁명 통합판은 덱 상세에서 기존 설치 버전을 고르고 3문항 체험을 시작할 수 있습니다. 체험의 혼동 이유는 사용자의 브라우저에 저장됩니다.

홈의 **오늘의 학습**에서 진행 중인 세트와 복습 문제를 열 수 있습니다. 먼저 기한이 된 7일 재시험이 표시되고, 재시험이 없는 날에는 직접 고른 최근 오답 이유에 맞는 연습을 바로 시작할 수 있습니다. [학습 체험](https://dlquffhqnxj.github.io/anki-deck-site/study.html)에서는 일본어 8문제, TOEIC 6문제, 전기기사 7문제를 기본 세트로 제공합니다. 풀이 기록은 이 브라우저에 프로필과 과목별로 저장됩니다.

## Anki 덱 기기별 검수표

**2026년 12월 3일 사용자 실기기 확인** · 등록된 학습 덱 및 배포 ZIP에 든 표본 APKG의 기본 실행과 기기 간 동기화입니다.

| 확인 항목 | PASS | FAIL | 미확인 |
| --- | --- | --- | --- |
| 데스크톱 | **PASS** | — | — |
| iPad | **PASS** | — | — |
| iPhone | **PASS** | — | — |
| Android | **PASS** | — | — |
| 기기 간 동기화 | **PASS** | — | — |

**PASS**는 해당 항목의 정상 동작을 확인한 경우, **FAIL**은 문제를 직접 확인한 경우, **미확인(NOT_TESTED)**은 해당 항목의 확인 기록이 없는 경우입니다. [적용한 릴리스와 검수표 보기](https://dlquffhqnxj.github.io/anki-deck-site/qa.html#device-status)

새 버전은 해당 버전의 확인 보고를 기준으로 판정합니다. 새 프로필 가져오기, 업데이트 후 일정 보존, 미디어 전수 검수는 각각의 검수 기록을 따릅니다.

## 데일리 학습실

[JLPT 데일리 학습실 v1.9.0](daily/jlpt/?date=2026-12-07) · 12월 5~7일의 N1·N2·N3 각 100문항과 필기 모의시험, N5~N1 데일리 문법 150문항을 날짜별로 풉니다. 단계별 문법 188단원도 이용할 수 있습니다. [12월 7일 미리보기](previews/daily-2026-12-07/) · [12월 6일](daily/jlpt/?date=2026-12-06) · [12월 5일](daily/jlpt/?date=2026-12-05)

[전기기사](daily/electrical/)는 DAY별 개념·문제·CBT·누적 복습을, [JLPT](daily/jlpt/)는 날짜별 N1·N2·N3 연습과 해설을 제공합니다. 각 폴더의 editions.json이 공개 회차 목록입니다. 새 회차는 같은 주소에 나타나고, 개인 기록은 해당 브라우저에 저장됩니다. 기존 파일의 내 기록 메뉴에서 백업한 뒤 웹 학습실에서 복원할 수 있습니다. 전체 자료 ZIP과 빌더는 비공개 제작 저장소의 회차별 Releases에 보관합니다.

## 번역·덱 제작

| 도구 | 하는 일 | 안내 |
| --- | --- | --- |
| [문결 · 한↔일 번역](https://dlquffhqnxj.github.io/anki-deck-site/munkyeol/) | 비즈니스 한·일 번역, 문장 교정, 보고서·주보 작성과 예문·단어 관리 | [사용법·버전 이력](munkyeol/README.md) |
| [Anki 덱 제작기](https://dlquffhqnxj.github.io/anki-deck-site/deck-maker/) | 노트 누적 편집, 카드 앞·뒷면 미리보기, APKG 제작과 이전 제작본 비교 | [사용법](deck-maker/README.md) · [버전 이력](deck-maker/CHANGELOG.md) |

## 버전별 미리보기

일본어 종합공부와 한자혁명은 홈에서 바로 열 수 있습니다. 어휘·문법, 혼동 표현·문맥, 동사 활용, 비즈니스 일본어와 N5 한자 표본은 [일본어 주제별 연습](deck.html?collection=japanese-topic-practice)에서 확인할 수 있습니다.

JLPT Kanji LAB 2136의 후속판은 일본어 종합공부입니다. [일본어 종합공부 상세의 이전판](deck.html?id=japanese-study-v2.8.4#previous-versions)에서 각 릴리스의 미리보기와 배포 파일을 확인할 수 있습니다.

| 공개 표본 | 출처와 범위 |
| --- | --- |
| [TOEIC LAB 통합 v1.4.3-RC1](previews/toeic-lab/v1.4.3-rc1/index.html) | 어휘와 Part 5·6·7 미리보기, 변경사항, 노트 유형별 앞·뒷면 구성. [RC 해설 화면](assets/release-screenshots/toeic-lab-v1.4.3-rc1-rc.jpg) · [어휘 답면](assets/release-screenshots/toeic-lab-v1.4.3-rc1-vocab.jpg) |
| [TOEIC LAB 통합 v1.4.2-RC3](preview.html?id=toeic-lab-v1.4.2-rc3) | 어휘 1장과 Part 5·6·7 미리보기. TOEIC LAB과 RC Vol.3는 통합판 상세의 이전판 링크에서 확인할 수 있습니다. |
| [일본어 종합공부 v2.8.4](preview.html?id=japanese-study-v2.8.4) | 「議論」의 새 단어 읽기 앞면, 삽화·용례와 합성 발음을 체험할 수 있습니다. |
| [일본어 종합공부 v1.13.0-RC5](preview.html?id=japanese-study-v1.13.0-rc5) | 단어 읽기 카드의 앞·뒷면과 합성 발음을 체험할 수 있습니다. |
| [한자혁명 v1.10.0-RC1](https://dlquffhqnxj.github.io/anki-deck-site/preview.html?id=kanji-revolution-v1.10.0-rc1) | 원본 76장 중 단어 읽기·5파트 실전·보충을 포함한 8장이 열립니다. |
| 한자혁명 v1.7.1-RC1 | 릴리스 HTML에서 한자 학습 1장과 실전 3장을 선별했습니다. 학습 표본에는 교재 그림과 원문을 제외했습니다. |
| 일본어 동사 활용 LAB v1.0.0-preview.1 | 릴리스 HTML에서 동사 분류·활용 변환·문장 적용·오답 교정 5장을 골랐습니다. |
| JLPT 한자 N5 v1.3.0-preview.1 | 릴리스 HTML에서 한자 인식·쓰기·대표어 읽기 6장을 골랐습니다. |
| [공통 제작 플랫폼 v1.7.0-RC1](https://dlquffhqnxj.github.io/anki-deck-site/preview.html?id=anki-deck-platform-v1.7.0-rc1) | RULE-06 v1.7.0·RULE-07 v1.3.0과 TOEIC RC Part 5·6·7의 선택·해설, 덱 이관 흐름을 확인합니다. |
| [공통 제작 플랫폼 v1.4.0-RC1](https://dlquffhqnxj.github.io/anki-deck-site/preview.html?id=anki-deck-platform-v1.4.0-rc1) | 원본 23장 중 8장으로 진단·보충·7일 재시험과 음성·필기를 체험합니다. |
| 공통 제작 플랫폼 v1.3.0 | 플랫폼 HTML에서 각 파트 1장씩 골라 학습 설정·내 기록·즉시 채점·오답 필터를 보여 줍니다. |
| JLPT Kanji LAB v1.8.1-RC1, v1.8.2-RC1, v1.9.2-RC1 | 릴리스 본문의 실제 브라우저 캡처와 사이트용 학습 예시를 각각 제공합니다. |

기존 버전의 대표 화면과 미리보기도 릴리스 기록에서 열 수 있습니다. 원본 HTML, APKG, MASTER, ZIP 같은 배포 파일은 [제작 저장소의 GitHub 릴리스](https://github.com/dlquffhqnxj/anki-deck-project/releases)에 있는 자산으로 연결됩니다. 파일을 받으려면 해당 저장소 접근 권한이 필요합니다.

덱 상세는 STATIC·IMPORT·UPDATE·DEVICE의 검사 범위를 릴리스 기록에 따라 표시합니다. EPD MASTER PACKAGE ZIP의 손상 기록에 따라 해당 ZIP의 다운로드는 보류합니다. 검증 기록이 있는 단독 APKG는 상세에서 받을 수 있습니다.

## 게시와 수정

GitHub Pages는 `.github/workflows/pages.yml`에서 main 변경을 게시합니다. 사이트 파일은 저장소 루트에 있으며 상대 경로를 사용합니다.

릴리스 목록과 자산은 제작 저장소의 공개 게시 상태와 대조한 스냅샷입니다. 일본어 자료 구성 기준 커밋은 `d53921bd7c2b84722fc0058dc3fdb15ca94b18ac`입니다. 릴리스가 바뀌면 `data/library.json`과 브라우저용 `assets/library-data.js`를 함께 갱신합니다. Pages는 게시 전에 `python3 scripts/check_catalog.py`로 두 파일의 일치와 상세·미리보기·다운로드 경로를 검사합니다. 비공개 제작 저장소의 Check release library and previews 워크플로는 게시된 카탈로그를 실제 GitHub 릴리스와 대조합니다.

공개 저장소에는 HTML, CSS, JavaScript, 카탈로그와 대표 이미지를 둡니다. 기존 미리보기의 출처와 표본을 해당 경로의 `provenance.json`에서 확인할 수 있습니다.

## 라이선스

포함된 KaTeX 수식 라이브러리의 라이선스는 `THIRD_PARTY_LICENSES.txt`를 참조하세요. 대표 카드의 획순 도형에는 각 미리보기의 출처 표기를 적용합니다. 프로젝트 콘텐츠는 각 원저작권과 이용 조건을 따릅니다.
