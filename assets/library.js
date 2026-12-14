(() => {
  'use strict';
  const data = window.ANKI_LIBRARY;
  const main = document.querySelector('#main');
  const support = window.LibrarySupport;
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const external = (url, text, cls = 'text-link') => `<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>`;
  const size = n => n >= 1048576 ? `${(n / 1048576).toFixed(1)} MiB` : `${(n / 1024).toFixed(1)} KiB`;
  const seoulDate = new Intl.DateTimeFormat('ko-KR', {dateStyle:'medium', timeZone:'Asia/Seoul'});
  const detailUrl = d => `deck.html?id=${encodeURIComponent(d.id)}`;
  const collectionUrl = (c, product) => `deck.html?collection=${encodeURIComponent(c.id)}${product ? '#' + encodeURIComponent(product) : ''}`;
  const previewUrl = d => `preview.html?id=${encodeURIComponent(d.id)}`;
  const trialUrl = d => `trial.html?id=${encodeURIComponent(d.id)}`;
  const kanjiTrainingUrl = 'https://anki-study-hub.yyttbbpre1.chatgpt.site/#kanji/start';
  const guideUrl = (d, flow, from) => {
    const query = new URLSearchParams({id: d.id, flow});
    if (from) query.set('from', from);
    return `guide.html?${query}`;
  };
  const hasInteractivePreview = d => Boolean(d.preview || d.sample);
  const isApkg = asset => asset.name.toLowerCase().endsWith('.apkg');
  const apkgFiles = d => d.assets.filter(asset => isApkg(asset) && !asset.blocked);
  const kanjiProducts = ['japanese-study', 'kanji-revolution'];
  const subjectStudyRoutes = [
    {
      subject: 'japanese', name: '일본어', practice: 'study.html',
      method: '단어와 문법을 문장 속에서 떠올려 보세요. 한자는 뜻·읽기를 익히고, 닮은 글자는 구별되는 획과 예문을 확인하세요.',
      products: ['japanese-study', 'kanji-revolution'],
    },
    {
      subject: 'english', name: '영어·TOEIC', practice: 'study.html?subject=toeic',
      method: '빈칸 앞뒤를 보고 필요한 품사와 뒤에 오는 절·명사구를 판단하세요. 답을 고른 뒤 해설에서 정답 근거와 함께 쓰이는 표현을 확인하세요.',
      products: ['toeic-lab'],
    },
    {
      subject: 'electrical-engineer', name: '전기기사', practice: 'study.html?subject=electrical',
      method: '구할 값과 단위를 적고, 문제 조건에 맞는 공식을 고르세요. 틀렸다면 풀이에서 놓친 단계를 확인한 뒤 수치가 다른 문제를 풀어 보세요.',
      products: ['electrical-engineer-integrated', 'electrical-engineer-summary', 'electrical-engineer-cbt'],
    },
  ];
  const learningGuides = {
    'japanese-study': {
      goal: 'JLPT N5~N1 한자·어휘·문법과 실전문제를 한 덱에서 공부하고 싶어요',
      start: '공부 중인 급수의 한자 읽기·쓰기와 대표어를 익힌 뒤 단원 문법과 실전문제로 넘어가세요.',
      next: {product: 'kanji-revolution', when: '뜻·읽기를 익힌 뒤 닮은 한자나 문장 속 쓰임이 헷갈릴 때'}
    },
    'kanji-revolution': {
      goal: '비슷한 한자와 문장 속 쓰임이 헷갈려요',
      start: '3문항 체험에서 읽기·모양·활용 중 헷갈린 유형을 찾아 그 유형부터 연습하세요.',
      next: {product: 'japanese-study', when: '한 글자의 뜻·읽기나 획순부터 익히고 싶을 때'}
    },
    'jlpt-vocabulary-grammar-lab': {
      goal: 'JLPT 단어와 문법을 문장 속에서 떠올리고 싶어요',
      start: '공부 중인 급수의 01 기본 카드부터 보고, 02 문맥·회상으로 넘어가세요.',
      next: {product: 'jlpt-confusion-context-lab', when: '비슷한 표현의 의미나 접속을 반복해서 헷갈릴 때'}
    },
    'jlpt-confusion-context-lab': {
      goal: '뜻이나 접속이 비슷한 일본어 표현을 구별하고 싶어요',
      start: '혼동비교 카드에서 두 표현의 차이를 말하고, 문맥적용 문제로 확인하세요.',
      next: {product: 'jlpt-vocabulary-grammar-lab', when: '비교하는 표현의 기본 뜻이나 쓰임부터 익혀야 할 때'}
    },
    'business-japanese': {
      goal: '메일·회의·보고에 쓸 일본어 표현을 직접 말하고 싶어요',
      start: '업무 상황 하나를 골라 핵심 표현을 떠올린 뒤, 같은 표현을 다른 문맥에서 사용해 보세요.'
    },
    'toeic-lab': {
      goal: 'TOEIC 어휘·문법과 RC Part 5·6·7을 한 덱에서 공부하고 싶어요',
      start: '어휘와 함께 쓰이는 표현을 먼저 떠올린 뒤 RC 문제에서 정답을 고르고 근거를 확인하세요.'
    },
    'electrical-engineer-integrated': {
      goal: '전기기사 요점정리, CBT와 모의고사를 한 덱에서 공부하고 싶어요',
      start: '개념 객관식과 직접 회상부터 보고, CBT로 적용한 다음 회차 모의고사를 풀어 보세요.'
    },
    'electrical-engineer-summary': {
      goal: '전기기사 공식을 단위·조건과 함께 떠올리고 싶어요',
      start: '공부 중인 과목에서 공식 하나를 고르고, 단위와 언제 쓸 수 있는지까지 말해 보세요.',
      next: {product: 'electrical-engineer-cbt', when: '공식과 조건을 설명할 수 있어 문제에 적용해 보고 싶을 때'}
    },
    'electrical-engineer-cbt': {
      goal: '전기기사 문제에서 어떤 공식이나 판단 근거를 쓸지 연습하고 싶어요',
      start: '한 과목을 골라 풀이 근거를 적고, 해설을 본 뒤 답을 가리고 다시 풀어 보세요.',
      next: {product: 'electrical-engineer-summary', when: '틀린 원인이 공식·단위·성립 조건의 혼동일 때'}
    },
    'epd-auditor': {
      goal: '환경성적표지 심사에서 확인할 순서와 판정 근거를 익히고 싶어요',
      start: '핵심 용어와 심사 순서를 떠올린 뒤, 상황 카드에서 확인할 근거를 말해 보세요.'
    }
  };
  const badge = d => {
    const [style, label] = d.blocked ? ['fail', '설치 보류']
      : d.classification === 'pilot' ? ['pilot', '제작 표본']
      : d.classification === 'platform' ? ['tool', '제작 도구']
      : d.prerelease ? ['candidate', '배포 후보'] : ['stable', '정식 릴리스'];
    return `<span class="badge badge-${style}">${label}</span>`;
  };
  const accessNote = webPreview => `<div class="access-note"><strong>다운로드 안내</strong><p>${webPreview ? '웹 미리보기는 로그인 없이 열 수 있습니다. ' : ''}배포 파일을 받으려면 비공개 GitHub 저장소 접근 권한이 필요합니다.</p></div>`;
  const title = (heading, copy) => `<header class="page-title"><h1>${esc(heading)}</h1>${copy ? `<p class="intro">${esc(copy)}</p>` : ''}</header>`;
  function shots(d, large = false) {
    const controls = `<div class="shot-switch" role="group" aria-label="${esc(d.title)} 대표 화면"><button type="button" data-shot-side="0" aria-pressed="true">화면 1</button><button type="button" data-shot-side="1" aria-pressed="false">화면 2</button></div>`;
    const figures = d.shots.map((s, i) => `<figure class="shot" data-shot-panel="${i}"><button class="shot-button" type="button" data-image="${esc(s.path)}" data-caption="${esc(d.title + ' · ' + s.caption)}" aria-label="${esc(d.title + ' · ' + s.caption + ' 크게 보기')}"><img src="${esc(s.path)}" alt="${esc(d.title + ' ' + d.version + ' · ' + s.caption)}" loading="${large ? 'eager' : 'lazy'}" decoding="async" width="750" height="550"></button><figcaption class="shot-caption">${esc(s.caption)}</figcaption></figure>`).join('');
    return `<div class="shot-gallery" data-active-shot="0">${large && d.shots.length === 2 ? controls : ''}<div class="shot-pair ${large ? 'detail-pair' : ''}">${figures}</div></div>`;
  }
  function samplePair(d, large) {
    const sample = d.sample;
    return `<div class="shot-pair sample-pair ${large ? 'detail-pair' : ''}">
      <figure class="sample-side"><figcaption>학습 예시 · 앞면</figcaption><strong>${esc(sample.type)}</strong><p>${esc(sample.prompt)}</p></figure>
      <figure class="sample-side"><figcaption>학습 예시 · 뒷면</figcaption><strong>${esc(sample.answer)}</strong><p>${esc(sample.explanation)}</p></figure>
    </div>`;
  }
  function previewPair(d, large = false) {
    return d.shots.length ? shots(d, large) : d.sample ? samplePair(d, large) : '';
  }
  const toeicCandidate = 'toeic-lab-v1.4.3-rc1';
  const toeicPreview = 'previews/toeic-lab/v1.4.3-rc1/index.html';
  function toeicCandidatePreviewLink(d) {
    return d.id === 'toeic-lab-v1.4.2-rc3'
      ? external(toeicPreview, 'v1.4.3-RC1 미리보기·변경사항', 'button')
      : '';
  }

  function originalPreviewLink(d) {
    const asset = d.assets.find(a => a.name === d.preview_asset);
    return asset ? external(asset.url, '원본 HTML 다운로드 · 권한 필요', 'button') : '';
  }
  function relatedVersions(d) {
    const isJapaneseStudy = d.product_id === 'japanese-study';
    const label = isJapaneseStudy ? (d.current ? '이전판' : '현행판') : '관련 버전';
    const related = isJapaneseStudy
      ? data.decks.filter(deck => deck.product_id === d.product_id && deck.current !== d.current)
        .map(deck => [deck.id, `${deck.title} ${deck.version}`])
      : d.related;
    if (!related?.length) return '';
    const heading = isJapaneseStudy ? `<strong>${label}</strong>` : '';
    const anchor = isJapaneseStudy && d.current ? ' id="previous-versions"' : '';
    return `<nav class="related-versions"${anchor} aria-label="${label}">${heading}${related.map(([id, title]) => `<a class="text-link" href="${detailUrl({id})}">${esc(title)}</a>`).join('')}</nav>`;
  }
  function catalogEntries(current) {
    const byProduct = new Map(current.map(deck => [deck.product_id, deck]));
    const groupedByProduct = new Map();
    for (const collection of data.collections || []) {
      const topics = collection.topics.map(topic => ({...topic, deck: byProduct.get(topic.product_id)})).filter(topic => topic.deck);
      const entry = {collection, topics};
      for (const topic of topics) groupedByProduct.set(topic.product_id, entry);
    }
    return [...new Set(current.map(deck => groupedByProduct.get(deck.product_id) || {deck}))];
  }
  function subjectStudyGuide(current, entries) {
    const open = ['#study-guide', '#kanji-guide'].includes(location.hash);
    const currentByProduct = new Map(current.map(deck => [deck.product_id, deck]));
    return `<div id="kanji-guide"><details class="subject-study-guide" id="study-guide"${open ? ' open' : ''}>
      <summary>어떻게 공부하면 좋을까요?</summary>
      <div class="subject-study-options">${subjectStudyRoutes.map(route => {
        const decks = route.products.map(product => currentByProduct.get(product)).filter(Boolean);
        const collections = entries.filter(entry => entry.collection && entry.topics[0].deck.subject === route.subject);
        return `<article data-study-subject="${esc(route.subject)}">
          <h3>${esc(route.name)}</h3>
          <p>${esc(route.method)}</p>
          <ul aria-label="${esc(route.name)} 관련 덱">
            ${decks.map(deck => `<li><a class="text-link" href="${detailUrl(deck)}#learning">${esc(deck.title)}</a></li>`).join('')}
            ${collections.map(({collection}) => `<li><a class="text-link" href="${collectionUrl(collection)}">${esc(collection.title)}</a></li>`).join('')}
          </ul>
          <a class="button" href="${esc(route.practice)}">${esc(route.name)} 학습 체험</a>
        </article>`;
      }).join('')}</div>
    </details></div>`;
  }
  function catalog(current, entries) {
    const subjects = [...new Map(current.map(d => [d.subject, d.subject_label]))];
    const levels = ['N5', 'N4', 'N3', 'N2', 'N1'];
    const topics = {kanji:'한자 읽기·쓰기', language:'어휘·문법', practice:'실전문제', work:'실무', summary:'핵심 정리', production:'덱 제작'};
    const options = (entries, first) => `<option value="">${first}</option>${entries.map(([key, label]) => `<option value="${esc(key)}">${esc(label)}</option>`).join('')}`;
    main.innerHTML = `
      <section class="study-home" aria-labelledby="today-study-title">
        <header class="study-home-heading">
          <h1 id="today-study-title">오늘의 학습</h1>
          <p>이 브라우저에 저장된 풀이를 이어서 볼 수 있어요. <a class="text-link" href="qa.html#device-status">기기별 검수표</a></p>
        </header>
        <div class="home-shortcuts">
          <nav aria-labelledby="daily-title">
            <h2 id="daily-title">데일리 학습실</h2>
            <div class="home-shortcut-links">
              <a class="button" href="daily/electrical/">전기기사 데일리</a>
              <a class="button" href="daily/jlpt/">JLPT 데일리</a>
            </div>
            <a class="daily-edition-preview" href="previews/daily-2026-12-07/">
              <span class="daily-edition-shots" aria-hidden="true">
                <img src="previews/daily-2026-12-07/screens/classroom.jpg" alt="" width="59" height="38">
                <img src="previews/daily-2026-12-07/screens/grammar.jpg" alt="" width="34" height="38">
              </span>
              <span><strong>12월 7일 JLPT 데일리 v1.9.0</strong><small>실전 300문항 · 데일리 문법 150문항</small></span>
            </a>
            <a class="daily-edition-preview" href="previews/daily-2026-12-02/">
              <span class="daily-edition-shots" aria-hidden="true">
                <img src="previews/daily-2026-12-02/screens/rc-1000.jpg" alt="" width="59" height="38">
                <img src="previews/daily-2026-12-02/screens/n2-exam.jpg" alt="" width="34" height="38">
              </span>
              <span><strong>12월 2일 업데이트 미리보기</strong><small>전기기사 회로 실험 · JLPT 모의시험과 오답 복습</small></span>
            </a>
          </nav>
          <nav id="tools" aria-labelledby="tools-title">
            <h2 id="tools-title">번역·덱 제작</h2>
            <div class="home-shortcut-links">
              <a class="button" href="munkyeol/">문결 · 한↔일 번역</a>
              <a class="button" href="deck-maker/">Anki 덱 제작기</a>
            </div>
          </nav>
        </div>
        <div class="study-home-grid" id="study-home-courses"></div>
      </section>
      <section class="catalog-section" id="decks" aria-labelledby="deck-list-title">
        <div class="section-heading"><h2 id="deck-list-title">덱 둘러보기</h2><p class="result-count" id="results" role="status"></p></div>
        <form class="catalog-filters" role="search" aria-label="덱 찾기">
          <fieldset class="subject-filters">
            <legend class="visually-hidden">과목</legend>
            ${[['', '전체'], ...subjects].map(([key, label]) => `<label class="subject-choice"><input type="radio" name="subject" value="${esc(key)}" ${!key ? 'checked' : ''}><span>${esc(label)}</span></label>`).join('')}
          </fieldset>
          <div class="search-fields">
            <label class="filter-search">덱 이름 또는 내용<input type="search" name="q" maxlength="100" placeholder="예: 한자혁명, 독해, TOEIC"></label>
            <label>JLPT 급수<select name="level">${options(levels.map(l => [l,l]), '전체 급수')}</select></label>
            <label>학습 목적<select name="topic">${options(Object.entries(topics), '전체 목적')}</select></label>
            <button class="button" type="reset">초기화</button>
          </div>
        </form>
        ${subjectStudyGuide(current, entries)}
        <div class="deck-grid">${entries.map(entry => entry.collection ? collectionCard(entry) : deckCard(entry.deck)).join('')}</div>
        <p class="empty panel" id="no-decks" hidden>조건에 맞는 덱이 없습니다. 검색어나 필터를 바꿔 보세요.</p>
      </section>
      <aside class="section panel preview-launch"><div><h2>이전 버전이 필요하신가요?</h2><p>이전 릴리스의 미리보기와 배포 파일을 확인하세요.</p></div><a class="button" href="releases.html">릴리스 기록 보기</a></aside>`;
    const form = main.querySelector('form');
    const guide = main.querySelector('#study-guide');
    const guideSubjects = [...guide.querySelectorAll('[data-study-subject]')];
    const cards = [...main.querySelectorAll('.deck-card')];
    const params = new URLSearchParams(location.search);
    for (const field of form.querySelectorAll('input[type="search"], select')) {
      if (params.has(field.name)) field.value = params.get(field.name).slice(0, 100);
      if (field.tagName === 'SELECT' && field.selectedIndex < 0) field.selectedIndex = 0;
    }
    const requestedSubject = params.get('subject') || (location.hash === '#kanji-guide' ? 'japanese' : '');
    const currentSubject = [...form.elements.subject].find(input => input.value === requestedSubject);
    if (currentSubject) currentSubject.checked = true;
    const aliases = {english:'영어 토익', japanese:'일본어 JLPT', 'electrical-engineer':'전기기사 자격증'};
    const searchable = new Map(current.map(d => [d.id, [
      d.title, d.version, d.subject_label, d.purpose, aliases[d.subject], learningGuides[d.product_id]?.goal, ...d.structure,
      ...data.decks.filter(previous => previous.previous_product_id && previous.product_id === d.product_id)
        .map(previous => previous.title),
      ...Object.entries(d.tracks || {}).flatMap(([topic, grades]) => [topics[topic], ...grades])
    ].join(' ').toLowerCase()]));
    function applyFilters() {
      const {q, subject, level, topic} = Object.fromEntries(new FormData(form));
      guideSubjects.forEach(card => { card.hidden = Boolean(subject && card.dataset.studySubject !== subject); });
      guide.hidden = guideSubjects.every(card => card.hidden);
      const tokens = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
      const matchesDeck = (d, extra = '') => {
        const matchesTrack = (!level && !topic) || Object.entries(d.tracks || {}).some(([key, grades]) => (!topic || key === topic) && (!level || grades.includes(level)));
        const text = searchable.get(d.id) + ' ' + extra.toLowerCase();
        return (!subject || d.subject === subject) && matchesTrack && tokens.every(token => text.includes(token));
      };
      let shown = 0;
      cards.forEach((card, index) => {
        const {deck, collection, topics: members} = entries[index];
        if (collection) {
          const items = card.querySelectorAll('[data-collection-topic]');
          members.forEach(({deck, label}, i) => { items[i].hidden = !matchesDeck(deck, collection.title + ' ' + label); });
          card.hidden = [...items].every(item => item.hidden);
        } else {
          card.hidden = !matchesDeck(deck);
        }
        if (!card.hidden) shown++;
      });
      document.querySelector('#results').textContent = `${shown}개 항목`;
      document.querySelector('#no-decks').hidden = shown !== 0;
      const updated = new URLSearchParams(Object.entries({q, subject, level, topic}).filter(([, value]) => value.trim()));
      history.replaceState(null, '', location.pathname + (updated.toString() ? '?' + updated : '') + location.hash);
    }
    form.addEventListener('input', applyFilters);
    form.addEventListener('submit', event => { event.preventDefault(); applyFilters(); });
    form.addEventListener('reset', () => setTimeout(applyFilters, 0));
    applyFilters();
  }
  function collectionCard({collection, topics}) {
    const first = topics[0].deck;
    return `<article class="deck-card" data-subject="${esc(first.subject)}">
      <div class="card-head">
        <div class="card-top"><span class="subject">${esc(first.subject_label)}</span></div>
        <h3 class="card-title"><a href="${collectionUrl(collection)}">${esc(collection.title)}</a></h3>
        <ul class="collection-topics" aria-label="연습 주제">${topics.map(topic => `
          <li data-collection-topic><a class="text-link" href="${collectionUrl(collection, topic.product_id)}">${esc(topic.label)}</a></li>`).join('')}
        </ul>
      </div>
      <div class="card-bottom"><div class="card-links"><a class="button" href="${collectionUrl(collection)}">주제 보기</a></div></div>
    </article>`;
  }
  function deckCard(d) {
    const guide = learningGuides[d.product_id];
    const action = toeicCandidatePreviewLink(d) || (d.trial ? `<a class="button primary" href="${trialUrl(d)}">3문항 풀기</a>`
      : hasInteractivePreview(d) ? `<a class="button" href="${previewUrl(d)}">미리보기</a>` : '');
    return `<article class="deck-card" data-subject="${esc(d.subject)}">
      <div class="card-head">
        <div class="card-top"><span class="subject">${esc(d.subject_label)}</span><span class="version">${esc(d.version)}</span></div>
        <h3 class="card-title"><a href="${detailUrl(d)}">${esc(d.title)}</a></h3>
        <p class="card-description">${esc(guide?.goal || d.purpose)}</p>
        ${guide ? `<p class="card-start"><strong>첫 학습</strong> ${esc(guide.start)}</p>` : ''}
      </div>
      ${previewPair(d)}
      <div class="card-bottom">${badge(d)}<div class="card-links"><a class="card-action" href="${detailUrl(d)}">${guide ? '학습 방법·파일' : '상세·파일'}</a>${action}</div></div>
    </article>`;
  }
  const statusClass = v => v === 'PASS' || v === 'STATIC_PASS' ? 'pass' : v === 'FAIL' ? 'fail' : 'pending';
  const qaLabels = {STATIC:'파일·카드 구성 검사', IMPORT:'새 프로필 가져오기', UPDATE:'기존 덱 업데이트', DEVICE:'출시 당시 상세 기기 검사'};
  const statusLabels = {PASS:'확인한 범위 통과', PARTIAL:'일부 확인', NOT_TESTED:'미확인', NOT_APPLICABLE:'해당 없음', FAIL:'문제 발견'};
  const statusPill = value => `<strong class="status-pill ${statusClass(value)}">${esc(!value || value === 'NOT_TESTED' ? '미확인' : value)}</strong>`;
  function qaBoxes(d) {
    return `<div class="qa-grid">${Object.entries(qaLabels).map(([key, label]) => `<div class="qa-box"><h3 class="qa-label">${label}</h3>${statusPill(d.qa[key])}<p>${esc(statusLabels[d.qa[key]] || '확인 기록 없음')}</p>${d.qa_source ? '' : support.evidence(d,key)}</div>`).join('')}</div>`;
  }
  const deviceChecks = [['Desktop', '데스크톱'], ['iPad', 'iPad'], ['iPhone', 'iPhone'], ['Android', 'Android'], ['SYNC', '기기 간 동기화']];
  const deviceVerdicts = [['PASS', 'PASS'], ['FAIL', 'FAIL'], ['NOT_TESTED', '미확인']];

  function deviceReport(deck) {
    const report = data.device_report;
    if (!report || (deck && !report.releases.some(item => item.url === deck.release_url))) return '';
    const rows = deviceChecks.map(([key, label]) => {
      const result = report.checks[key] || 'NOT_TESTED';
      const cells = deviceVerdicts.map(([value, name]) => value === result
        ? `<td><strong class="status-pill ${statusClass(value)}">${name}</strong></td>`
        : '<td class="empty-verdict">—</td>');
      return `<tr><th scope="row">${label}</th>${cells.join('')}</tr>`;
    }).join('');
    const coverage = deck ? '' : `<details class="device-coverage"><summary>적용한 릴리스 ${report.releases.length}건 보기</summary><ul>${report.releases.map(item => `<li><a href="${esc(item.url)}">${esc(item.label)}</a></li>`).join('')}</ul></details>`;
    return `<section class="section device-report" id="device-status" aria-labelledby="device-status-title">
      <h2 id="device-status-title">기기별 실행·동기화 검수표</h2>
      <p><time datetime="${esc(report.reported_at)}">${esc(report.reported_at)}</time> · 사용자 실기기 확인</p>
      <table class="device-verdicts"><thead><tr><th scope="col">확인 항목</th>${deviceVerdicts.map(([, label]) => `<th scope="col">${label}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
      <p class="scope">PASS는 정상 동작 확인, FAIL은 문제 확인, 미확인은 해당 항목의 확인 기록이 없다는 뜻입니다.</p>${coverage}
    </section>`;
  }

  function runtimeDevices(d) {
    const confirmed = deviceReport(d);
    if (confirmed) return confirmed;
    const devices = Object.entries(d.runtime_devices || {});
    if (!devices.length) return '';
    return `<div class="panel body-copy"><h3>기기별 기본 실행 확인</h3><p>${devices.map(([device, status]) => `${esc(device)} <strong class="${statusClass(status)}">${esc(status === 'PASS' ? 'PASS · 사용자 확인' : 'NOT_TESTED · 미확인')}</strong>`).join(' / ')}</p><p class="scope">${esc(d.runtime_scope)}. 기기별 실행 PASS와 전체 DEVICE QA는 확인 범위가 다릅니다.</p></div>`;
  }
  function packageDownload(d, asset) {
    const label = asset.name === d.install?.asset ? '통합 APKG 받기'
      : isApkg(asset) ? 'APKG 받기' : '배포 ZIP 받기';
    return external(asset.url, `${label} · 저장소 접근 권한 필요`, 'button primary');
  }
  function downloads(d) {
    const packages = apkgFiles(d);
    const installFiles = packages.length ? packages : d.assets.filter(asset => asset.kind === '배포 ZIP' && !asset.blocked);
    return `${installFiles.length ? `<ul class="package-files" aria-label="설치 파일">${installFiles.map(asset => `<li>
      <div><span class="file-name">${esc(asset.name)}</span><span class="section-note">${size(asset.size)}</span></div>
      ${packageDownload(d, asset)}
    </li>`).join('')}</ul>` : ''}
    <details class="file-details">
      <summary>파일 상세</summary>
      <div class="table-wrap" role="region" aria-label="배포 파일과 SHA-256" tabindex="0">
        <table class="downloads-table">
          <thead><tr><th scope="col">배포 파일</th><th scope="col">용량</th><th scope="col">다운로드</th></tr></thead>
          <tbody>${d.assets.map(a => `<tr><td><span class="file-name">${esc(a.name)}</span><span class="hash">SHA-256 ${esc(a.sha256 || '등록된 해시 없음')}</span></td><td>${size(a.size)}</td><td>${a.blocked ? '<span class="download-unavailable">손상 기록 · 보류</span>' : external(a.url, a.kind, 'download-link')}</td></tr>`).join('')}</tbody>
        </table>
      </div>
    </details>`;
  }
  function countLine(d) {
    const parts = [['notes','노트'],['cards','카드'],['media','미디어']].filter(([k]) => Number.isInteger(d.counts?.[k])).map(([k,label]) => `${label} ${d.counts[k].toLocaleString('ko-KR')}${k==='notes'?'개':k==='media'?'개':'장'}`);
    return parts.length ? `<p class="scope">등록 수량 · ${parts.join(' · ')}</p>` : '';
  }
  function installPanel(d) {
    const packages = apkgFiles(d);
    if (!packages.length) return '';
    const apkg = packages.find(a => a.name === d.install?.asset) || (packages.length === 1 ? packages[0] : null);
    const paths = d.install?.paths || [
      {id:'fresh', label:'처음 설치', copy:'APKG를 받고 Anki의 파일 → 가져오기에서 엽니다.'},
      {id:'update', label:'기존 덱 업데이트', copy:d.update}
    ];
    const existing = paths.filter(p => p.id !== 'fresh');
    return `<section class="section panel install-panel" id="install">
      <h2>설치·업데이트</h2>
      ${d.package_counts ? `<p class="package-counts">한자 학습 <strong>${d.package_counts.study.toLocaleString('ko-KR')}장</strong> · 5파트 실전 <strong>${d.package_counts.practice.toLocaleString('ko-KR')}문항</strong></p>` : ''}
      <div class="install-modes" role="group" aria-label="설치 상황"><button class="button" type="button" data-install-mode="fresh" aria-pressed="true">처음 설치</button><button class="button" type="button" data-install-mode="update" aria-pressed="false">기존 덱 업데이트</button></div>
      <label class="install-version" hidden>지금 쓰는 버전<select id="install-from" aria-label="지금 쓰는 버전">${existing.map(p => `<option value="${esc(p.id)}">${esc(p.label)}</option>`).join('')}</select></label>
      <div id="install-instructions" aria-live="polite"></div>
      <div class="install-download">${apkg ? packageDownload(d, apkg) : '<a class="button primary" href="#downloads">APKG 파일 고르기</a>'}</div>
      <p class="scope"><a class="text-link" id="install-guide" href="${esc(guideUrl(d, 'install'))}">단계별 안내 열기</a></p>
    </section>`;
  }
  function bindInstall(d) {
    const panel = main.querySelector('#install');
    if (!panel) return;
    const modes = [...panel.querySelectorAll('[data-install-mode]')];
    const select = panel.querySelector('#install-from');
    let mode = 'fresh';
    function render() {
      const initial = {copy:'APKG를 받고 Anki의 파일 → 가져오기에서 엽니다.'};
      const path = d.install?.paths.find(p => p.id === (mode === 'fresh' ? 'fresh' : select.value))
        || (mode === 'fresh' ? initial : {copy:d.update});
      select.closest('label').hidden = mode !== 'update' || !d.install;
      modes.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.installMode === mode)));
      panel.querySelector('#install-instructions').innerHTML = `<p>${esc(path.copy)}</p>${path.scope ? `<p class="scope">${esc(path.scope)}</p>` : ''}`;
      panel.querySelector('#install-guide').href = mode === 'update'
        ? guideUrl(d, 'update', d.install ? select.value : '')
        : guideUrl(d, 'install');
    }
    modes.forEach(button => button.addEventListener('click', () => { mode = button.dataset.installMode; render(); }));
    select.addEventListener('change', render);
    render();
  }
  function detail(d, collection) {
    document.title = `${d.title} ${d.version} · Anki 덱 라이브러리`;
    const guide = d.current && learningGuides[d.product_id];
    const nextDeck = guide?.next && data.decks.find(deck => deck.current && deck.product_id === guide.next.product);
    const steps = d.learner?.steps || [];
    const structure = `<p>${esc(d.study)}</p>${d.structure.length ? `<ul>${d.structure.map(v => `<li>${esc(v)}</li>`).join('')}</ul>` : ''}`;
    const instructions = `${steps.length ? `<ol>${steps.map(step => `<li><strong>${esc(step.title)}</strong> · ${esc(step.text)}</li>`).join('')}</ol>` : ''}${structure}`;
    const backUrl = collection ? collectionUrl(collection, d.product_id) : (d.current ? 'index.html' : 'releases.html');
    const backLabel = collection ? collection.title : (d.current ? '덱 라이브러리' : '릴리스 기록');
    const learning = `<article class="panel body-copy"><h2>학습 방법</h2>${guide ? `
      <dl class="learning-summary">
        <div><dt>이럴 때</dt><dd>${esc(guide.goal)}</dd></div>
        <div><dt>첫 학습</dt><dd>${esc(guide.start)}</dd></div>
        ${nextDeck ? `<div><dt>이어서 학습</dt><dd>${esc(guide.next.when)}<br><a href="${detailUrl(nextDeck)}#learning">${esc(nextDeck.title)} 보기</a></dd></div>` : ''}
      </dl>
      <details id="study-path"${location.hash === '#study-path' ? ' open' : ''}><summary>학습 순서와 수록 구성</summary>${instructions}</details>
      ${kanjiProducts.includes(d.product_id) ? '<p class="scope"><a href="index.html?subject=japanese#study-guide">일본어 학습 안내 보기</a></p>' : ''}` : `<div id="study-path">${instructions}</div>`}</article>`;
    main.innerHTML = `
      <a class="back" href="${backUrl}">${esc(backLabel)}로 돌아가기</a>
      <header class="detail-header" data-subject="${esc(d.subject)}">
        <div class="detail-badges"><span class="subject">${esc(d.subject_label)}</span><span class="version">${esc(d.version)}</span>${badge(d)}${!d.current ? '<span class="badge badge-muted">이전판</span>' : ''}</div>
        <h1>${esc(d.title)}</h1><p class="detail-description">${esc(d.purpose)}</p>${countLine(d)}
        <div class="detail-actions">
          ${d.trial ? `<a class="button primary" href="${trialUrl(d)}">3문항 풀기</a>` : ''}
          ${hasInteractivePreview(d) ? `<a class="button ${d.trial ? '' : 'primary'}" href="${previewUrl(d)}">${d.classification === 'platform' ? '동작 체험' : '카드 미리보기'}</a>` : ''}
          ${toeicCandidatePreviewLink(d)}
          ${d.current && d.product_id === 'kanji-revolution' ? external(kanjiTrainingUrl, '한자 훈련 체험', 'button') : ''}
          ${apkgFiles(d).length ? '<a class="button" href="#install">설치·업데이트</a>' : ''}
          <a class="button" href="#downloads">배포 파일</a>
        </div>
      </header>
      ${relatedVersions(d)}
      <nav class="section-jumps" aria-label="덱 상세 항목">${guide ? '<a href="#learning">학습 방법</a>' : ''}<a href="#screens">대표 화면</a><a href="#downloads">다운로드</a>${d.runtime_reported_at ? '<a href="#device-status">기기별 검수표</a>' : ''}<a href="#verification">출시 당시 검수</a>${guide ? '' : '<a href="#learning">학습 방법</a>'}${d.classification === 'platform' ? '<a href="#development">제작 계획</a>' : ''}</nav>
      ${guide ? `<section class="section" id="learning">${learning}</section>` : ''}
      <section class="section" id="screens">
        <div class="section-heading"><h2>${esc(d.shot_heading || (d.shots.length && d.shot_kind !== 'example' ? '대표 카드 화면' : '앞·뒷면 학습 예시'))}</h2>${d.shots.length ? '<span class="section-note">이미지를 눌러 확대</span>' : ''}</div>
        <div class="screen-stage">${previewPair(d, true)}</div>
        ${d.shot_scope ? `<p class="scope">${esc(d.shot_scope)}</p>` : ''}
      </section>
      ${installPanel(d)}
      ${d.blocked ? '<div class="section access-note hold-note"><strong>설치 보류</strong><p>기존 배포 ZIP에 손상 기록이 있습니다. 복구한 내부 카드의 미리보기는 확인할 수 있지만, 정상 배포 패키지가 확인되기 전에는 새 설치에 사용하지 마세요.</p></div>' : ''}
      <section class="section" id="downloads">
        <div class="section-heading"><h2>다운로드</h2>${external(d.release_url, 'GitHub 릴리스', 'text-link')}</div>
        ${accessNote(hasInteractivePreview(d))}
        ${d.download_note ? `<p class="device-note">${esc(d.download_note)}</p>` : ''}
        ${downloads(d)}
      </section>
      <section class="section" id="verification">
        <div class="section-heading"><h2>기록된 검증 상태</h2><a class="text-link" href="qa.html">검사 기준 보기</a></div>
        ${runtimeDevices(d)}${qaBoxes(d)}${d.qa_note ? `<p class="device-note">${esc(d.qa_note)}</p>` : ''}${d.device_note ? `<p class="device-note">${esc(d.device_note)}</p>` : ''}
        <p class="scope">GitHub에 기록된 Anki 검증 결과입니다.</p>
      </section>
      ${support.deck(d)}
      <section class="section${guide ? '' : ' guide-grid'}" id="${guide ? 'update' : 'learning'}">
        ${guide ? '' : learning}
        <article class="panel body-copy"><h2>업데이트</h2><p>${esc(d.update)}</p><p><a href="${esc(guideUrl(d, 'update'))}">단계별 설치·업데이트 안내</a></p></article>
      </section>
      ${d.classification === 'platform' ? `<section class="section panel body-copy" id="development">
        <h2>카드 디자인과 복습 기록 개선 계획</h2>
        <ol>
          <li><strong>카드 디자인 개선</strong> · JLPT 문맥·객관식 카드에 큰 글자, 넉넉한 버튼, 접는 해설, 다크 모드를 시험합니다. 기존 노트 ID·GUID와 학습 일정을 보존한 후보로 검증합니다.</li>
          <li><strong>복습 로그 분석</strong> · 내보낸 Anki 복습 로그의 평가 버튼과 복습 시간을 기준으로 개념·유형별 풀이를 분석합니다.</li>
          <li><strong>세부 풀이 기록</strong> · 선택지, 힌트, 확신과 오답 이유를 기록할 수 있도록 기기별 저장과 이관을 검증합니다.</li>
        </ol>
        <p class="scope">웹 학습 체험 기록은 브라우저에 저장됩니다. Anki 기록 자동 수집과 기기 간 자동 동기화는 검토 단계입니다.</p>
        <p>${external('https://docs.ankiweb.net/stats.html', 'Anki 복습 기록·통계')} · ${external('https://docs.ankiweb.net/templates/styling.html#javascript', '카드 JavaScript')}</p>
      </section>` : ''}`;
  }
  function collectionPage({collection, topics}) {
    document.title = `${collection.title} · Anki 덱 라이브러리`;
    const subject = encodeURIComponent(topics[0].deck.subject);
    main.innerHTML = `<a class="back" href="index.html?subject=${subject}#decks">덱 라이브러리로 돌아가기</a>
      ${title(collection.title)}
      <div class="release-list">${topics.map(({deck, label, product_id}) => `
        <article class="release-row collection-topic" id="${esc(product_id)}">
          <div class="release-info">
            <div class="release-meta"><span class="version">${esc(deck.version)}</span>${badge(deck)}</div>
            <h2>${esc(label)}</h2>
            <p class="topic-deck-title">${esc(deck.title)}</p>
            <p>${esc(deck.purpose)}</p>
          </div>
          <div class="release-links">
            ${hasInteractivePreview(deck) ? `<a class="button" href="${previewUrl(deck)}">미리보기</a>` : ''}
            <a class="text-link" href="${detailUrl(deck)}">상세·파일</a>
          </div>
        </article>`).join('')}</div>
      ${accessNote(topics.some(({deck}) => hasInteractivePreview(deck)))}`;
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }
  function releases(entries) {
    const previous = data.decks.filter(d => !d.current);
    main.innerHTML = `${title('릴리스 기록', '현재판과 이전판의 변경 기록, 카드 미리보기, 배포 파일을 확인하세요.')}
      <nav class="section-jumps" aria-label="릴리스 구분"><a href="#current">현재판 ${entries.length}개 항목</a><a href="#previous">이전판 ${previous.length}건</a></nav>
      <section class="section" id="current"><div class="section-heading"><h2>현재판</h2></div><div class="release-list">${entries.map(entry => entry.collection ? collectionReleaseRow(entry) : releaseRow(entry.deck)).join('')}</div></section>
      <section class="section" id="previous"><div class="section-heading"><h2>이전판</h2></div><div class="release-list">${previous.map(releaseRow).join('')}</div></section>
      ${accessNote()}`;
  }
  function collectionReleaseRow({collection, topics}) {
    return `<article class="release-row">
      <div class="release-info">
        <h3><a href="${collectionUrl(collection)}">${esc(collection.title)}</a></h3>
        <p class="card-description">${topics.map(topic => esc(topic.label)).join(' · ')}</p>
      </div>
      <div class="release-links"><a class="button" href="${collectionUrl(collection)}">주제 보기</a></div>
    </article>`;
  }
  function releaseRow(d) {
    return `<article class="release-row" data-subject="${esc(d.subject)}">
      <div class="release-info">
        <div class="release-meta"><span class="subject">${esc(d.subject_label)}</span><time datetime="${esc(d.published_at)}">${esc(seoulDate.format(new Date(d.published_at)))}</time>${badge(d)}</div>
        <h3><a href="${detailUrl(d)}">${esc(d.title)}</a> <span class="version">${esc(d.version)}</span></h3>
        ${support.changes(d)}
      </div>
      <div class="release-links"><a class="button" href="${detailUrl(d)}">상세·파일</a>${toeicCandidatePreviewLink(d) || (hasInteractivePreview(d) ? `<a class="text-link" href="${previewUrl(d)}">미리보기</a>` : '')}</div>
    </article>`;
  }
  function deviceSummary(d) {
    const confirmed = Object.entries(d.runtime_devices || {}).filter(([, value]) => value === 'PASS');
    return confirmed.length ? `<div class="scope">${confirmed.map(([device]) => esc(device)).join(' · ')} 기본 실행 확인</div>` : '';
  }
  function qa() {
    const current = data.decks.filter(d=>d.current);
    main.innerHTML = `${title('검증·호환성', '덱마다 파일, 가져오기, 업데이트, 실제 기기에서 확인한 범위를 볼 수 있습니다.')}
      ${deviceReport()}
      <dl class="qa-legend">${Object.entries(statusLabels).map(([code, label]) => `<div><dt>${statusPill(code)}</dt><dd>${esc(label)}</dd></div>`).join('')}</dl>
      <section class="section" aria-labelledby="qa-table-title">
        <div class="section-heading"><h2 id="qa-table-title">릴리스 당시 덱별 검수 기록</h2><p class="section-note">${current.length}개 항목</p></div>
        <p class="section-note table-scroll-note">표를 좌우로 밀면 다른 검사 항목을 볼 수 있습니다.</p>
        <div class="table-wrap qa-table-wrap" role="region" aria-labelledby="qa-table-title" tabindex="0"><table class="qa-table">
          <thead><tr><th scope="col">현재 항목</th>${Object.entries(qaLabels).map(([key, label]) => `<th scope="col">${esc(label)}<span class="table-code">${key}</span></th>`).join('')}</tr></thead>
          <tbody>${current.map(d => `<tr><th scope="row"><a class="text-link" href="${detailUrl(d)}">${esc(d.title)}</a><span class="version">${esc(d.version)}</span></th>${Object.keys(qaLabels).map(key => `<td>${statusPill(d.qa[key])}${key === 'DEVICE' && !d.runtime_reported_at ? deviceSummary(d) : ''}${support.evidence(d, key)}</td>`).join('')}</tr>`).join('')}</tbody>
        </table></div>
      </section>
      <section class="section guide-grid">
        <article class="panel body-copy"><h2>검사 범위</h2>
          <dl class="qa-definitions">
            <dt>파일·카드 구성 검사 (STATIC)</dt><dd>파일이 열리고 카드 틀이 사용하는 필드와 이미지가 연결되는지 확인합니다.</dd>
            <dt>새 프로필 가져오기 (IMPORT)</dt><dd>덱이 없는 새 Anki 프로필에 처음 가져옵니다.</dd>
            <dt>기존 덱 업데이트 (UPDATE)</dt><dd>이전판에 새 버전을 적용하고 학습 기록이 유지되는지 확인합니다.</dd>
            <dt>출시 당시 상세 기기 검사 (DEVICE)</dt><dd>실제 앱에서 화면, 버튼, 터치, 미디어와 필요한 동기화를 확인합니다.</dd>
          </dl>
        </article>
        <article class="panel body-copy"><h2>검증 결과를 읽는 법</h2><p>미리보기는 카드 모양과 동작을 보여주는 표본입니다. 배포 후보는 사용자 승인과 필요한 검증을 거쳐 최종 기준본(GM)이 됩니다.</p><p>실제 사용과 동기화의 최신 보고는 위 검수표에 표시합니다. 세부 기능과 미디어, 버전 교체 후 일정 보존은 릴리스별 기록을 따릅니다.</p></article>
      </section>
      <section class="section panel body-copy"><h2>자료 기준</h2><p>학습 덱 카탈로그 ${data.decks.length}건의 ${esc(data.updated_at)} 기록을 기준으로 구성했습니다.</p><p class="scope">기준 커밋 <code>${esc(data.source_commit)}</code></p></section>`;
  }
  function preview(d) {
    if (!hasInteractivePreview(d)) { detail(d); return; }
    const label = d.preview_label || (d.preview ? '실제 카드 미리보기' : '학습 예시 체험');
    document.title = `${d.title} 미리보기 · Anki 덱 라이브러리`;
    main.innerHTML = `<a class="back" href="${detailUrl(d)}">상세로 돌아가기</a>
      ${title(d.title, d.version + ' · ' + label)}
      ${d.preview
          ? `<section class="preview-shell" aria-labelledby="preview-heading">
            <div class="preview-toolbar"><h2 id="preview-heading">카드 미리보기</h2><div class="preview-actions">${external(d.preview, '새 탭에서 열기', 'button')}${toeicCandidatePreviewLink(d)}${originalPreviewLink(d)}</div></div>
            <iframe class="preview-frame" src="${esc(d.preview)}" title="${esc(d.title + ' 실제 카드 미리보기')}" sandbox="allow-scripts allow-same-origin allow-downloads"></iframe>
          </section>`
          : sampleExercise(d.sample)}
      ${!d.preview && d.preview_asset ? `<div class="file-actions">${originalPreviewLink(d)}</div>` : ''}
      <p class="scope">${esc(d.preview_scope || d.shot_scope)} 학습 기록은 Anki에 저장되지 않습니다.</p>
      ${d.sample && d.shots.length ? `<section class="section"><h2>${d.shot_kind === 'example' ? '학습 예시 화면' : '대표 카드 화면'}</h2>${shots(d, true)}</section>` : ''}`;
    if (!d.preview) bindSample(d.sample);
  }
  function sampleExercise(sample) {
    return `<section class="panel sample-exercise" aria-labelledby="sample-question">
      <p class="sample-type">${esc(sample.type)}</p>
      <h2 id="sample-question">${esc(sample.prompt)}</h2>
      ${sample.options ? `<div class="sample-options" role="group" aria-label="선택지">${sample.options.map((option, i) => `<button class="button" type="button" data-option="${i}">${esc(option)}</button>`).join('')}</div>` : ''}
      <div class="sample-controls">
        <button class="button primary" type="button" data-reveal aria-controls="sample-answer">정답 보기</button>
        <button class="button" type="button" data-reset hidden>다시 풀기</button>
      </div>
      <div class="sample-answer" id="sample-answer" role="status" hidden>
        <strong data-feedback></strong><p>${esc(sample.answer)}</p><p>${esc(sample.explanation)}</p>
      </div>
    </section>`;
  }
  function bindSample(sample) {
    const exercise = main.querySelector('.sample-exercise');
    const revealButton = exercise.querySelector('[data-reveal]');
    const resetButton = exercise.querySelector('[data-reset]');
    const buttons = Array.from(exercise.querySelectorAll('[data-option]'));
    const answer = exercise.querySelector('#sample-answer');
    const feedback = exercise.querySelector('[data-feedback]');
    function reveal(choice) {
      buttons.forEach((button, index) => {
        const correct = sample.options[index] === sample.answer;
        button.disabled = true;
        if (correct) button.classList.add('correct-choice');
        else if (index === choice) button.classList.add('wrong-choice');
      });
      feedback.textContent = choice === undefined ? '정답' : sample.options[choice] === sample.answer ? '정답입니다' : '오답입니다';
      answer.hidden = false;
      revealButton.disabled = true;
      resetButton.hidden = false;
    }
    buttons.forEach((button, index) => button.addEventListener('click', () => reveal(index)));
    revealButton.addEventListener('click', () => reveal());
    resetButton.addEventListener('click', () => {
      buttons.forEach(button => {
        button.disabled = false;
        button.classList.remove('correct-choice', 'wrong-choice');
      });
      answer.hidden = true;
      resetButton.hidden = true;
      revealButton.disabled = false;
      (buttons[0] || revealButton).focus();
    });
  }
  function images() {
    main.querySelectorAll('.shot-switch').forEach(group => {
      group.addEventListener('click', event => {
        const button = event.target.closest('[data-shot-side]');
        if (!button) return;
        group.closest('.shot-gallery').dataset.activeShot = button.dataset.shotSide;
        group.querySelectorAll('button').forEach(control => control.setAttribute('aria-pressed', String(control === button)));
      });
    });
    if (!main.querySelector('[data-image]')) return;
    const dialog = document.createElement('dialog');
    dialog.innerHTML = '<div class="dialog-top"><p id="image-caption"></p><button type="button" class="button dialog-close">닫기</button></div><img class="dialog-image" alt="">';
    dialog.setAttribute('aria-labelledby', 'image-caption'); document.body.append(dialog);
    dialog.querySelector('button').addEventListener('click',()=>dialog.close());
    dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
    document.querySelectorAll('[data-image]').forEach(b=>b.addEventListener('click',()=>{
      dialog.querySelector('img').src=b.dataset.image; dialog.querySelector('img').alt=b.dataset.caption; dialog.querySelector('p').textContent=b.dataset.caption; dialog.showModal();
    }));
  }
  try {
    if (!data?.decks?.length) throw new Error('덱 정보가 없습니다.');
    const filename = location.pathname.split('/').pop() || 'index.html';
    const route = {'releases.html':'releases','guide.html':'guide','qa.html':'qa','deck.html':'deck','preview.html':'preview','trial.html':'trial'}[filename] || 'catalog';
    const params = new URLSearchParams(location.search);
    const id = params.get('id');
    const d = data.decks.find(d=>d.id===id);
    if (!d && id === toeicCandidate && (route === 'deck' || route === 'preview')) {
      location.replace(`${toeicPreview}${location.hash}`);
      return;
    }
    const current = data.decks.filter(deck => deck.current);
    const entries = catalogEntries(current);
    const selectedCollection = entries.find(entry => entry.collection?.id === params.get('collection'));
    const parentCollection = entries.find(entry => entry.topics?.some(t => t.deck === d))?.collection;
    if (route === 'catalog') catalog(current, entries); else if (route === 'releases') releases(entries); else if (route === 'guide') window.LibraryGuide.render(main, data.decks, esc); else if (route === 'qa') qa();
    else if (route === 'deck' && selectedCollection) collectionPage(selectedCollection);
    else if (d && route === 'trial' && d.trial) window.LibraryTrial.render(main, d, esc, detailUrl(d));
    else if (d) route === 'preview' ? preview(d) : detail(d, parentCollection);
    else main.innerHTML = '<div class="missing"><h1>덱을 찾을 수 없습니다</h1><p>덱 라이브러리에서 다시 선택해 주세요.</p><a class="button primary" href="index.html">덱 라이브러리</a></div>';
    if (d && route === 'deck') bindInstall(d);
    support.bind();
    const date = document.querySelector('#snapshot-date');
    const snapshotDate = route === 'qa' && data.device_report ? data.device_report.reported_at : data.updated_at;
    date.dateTime = snapshotDate;
    date.textContent = snapshotDate.replaceAll('-','.');
    images();
  } catch(e) {
    console.error(e); main.innerHTML = '<section class="missing"><h1>덱 정보를 불러오지 못했습니다</h1><p>잠시 후 다시 열어주세요. 배포 파일은 GitHub 릴리스에서 확인할 수 있습니다.</p><a class="button" href="https://github.com/dlquffhqnxj/anki-deck-project/releases">GitHub 릴리스</a></section>';
  }
})();
