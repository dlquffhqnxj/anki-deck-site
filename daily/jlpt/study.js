async function startStudyRoom() {
'use strict';
/* Shared by the Anki reviewer and the study previews. */
(function () {
  function save(slot, payload) {
    var text = JSON.stringify(payload);
    window[slot] = text;
    ['sessionStorage', 'localStorage'].forEach(function (name) {
      try { window[name].setItem(slot, text); } catch (_) {}
    });
  }

  function restore(slot, key, count) {
    var copies = [];
    ['sessionStorage', 'localStorage'].forEach(function (name) {
      try { copies.push(window[name].getItem(slot)); } catch (_) {}
    });
    copies.push(window[slot]);
    for (var i = 0; i < copies.length; i++) {
      try {
        var entry = JSON.parse(copies[i]);
        if (entry && entry.key === key && Number.isInteger(entry.choice) &&
            entry.choice >= 0 && entry.choice < count) return entry.choice;
      } catch (_) {}
    }
    return null;
  }

  function bind(root) {
    if (!root || root.getAttribute('data-choice-ready')) return;
    var list = root.querySelector('[data-choice-key]');
    if (!list) return;
    root.setAttribute('data-choice-ready', 'true');
    var key = list.getAttribute('data-choice-key');
    var slot = 'jlpt-daily-pick-v2:' + (root.getAttribute('data-choice-scope') || 'anki');
    var inputs = Array.prototype.slice.call(list.querySelectorAll('input[type="radio"]'));
    var output = list.querySelector('[data-pick-status]');
    var feedback = root.querySelector('[data-choice-feedback]');
    function reveal(choice) {
      var marker = root.querySelector('[data-correct-choice]');
      if (!marker) return false;
      var raw = marker.getAttribute('data-correct-choice');
      var correct = Number(raw);
      if (!raw || !Number.isInteger(correct) || correct < 0 || correct >= inputs.length) return false;
      var outcome = choice === null ? 'unanswered' : (choice === correct ? 'correct' : 'incorrect');
      root.setAttribute('data-choice-result', outcome);
      inputs.forEach(function (radio, index) {
        var row = radio.parentNode;
        radio.checked = index === choice;
        radio.disabled = true;
        var verdict;
        if (index === correct) {
          row.classList.add('jlpt-right');
          verdict = '정답';
        } else if (index === choice) {
          row.classList.add('jlpt-wrong');
          verdict = '내 답 · 오답';
        }
        if (verdict) {
          var badge = document.createElement('span');
          badge.className = 'jlpt-pick-verdict';
          badge.textContent = verdict;
          row.querySelector('.jlpt-pick-face').appendChild(badge);
        }
      });
      if (feedback) feedback.hidden = false;
      if (output) output.textContent = choice === null ? '선택 기록 없음 · 정답 ' + (correct + 1) + '번' :
        (choice === correct ? '맞았습니다' : '틀렸습니다') + ' · 내 선택 ' + (choice + 1) + '번 · 정답 ' + (correct + 1) + '번';
      return true;
    }
    function picked(index) {
      if (root.hasAttribute('data-choice-result')) return;
      inputs[index].checked = true;
      save(slot, {key: key, choice: index});
      if (feedback && reveal(index)) {
        root.dispatchEvent(new CustomEvent('jlpt-choice-graded', {bubbles: true}));
      } else if (output) {
        output.textContent = '내 선택 ' + (index + 1) + '번';
      }
    }
    if (root.getAttribute('data-choice-side') === 'back') {
      reveal(restore(slot, key, inputs.length));
      return;
    }

    save(slot, {key: key, choice: null});
    inputs.forEach(function (radio, i) {
      radio.checked = false;
      radio.addEventListener('change', function () { if (radio.checked) picked(i); });
    });
    ['touchstart', 'touchend', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click'].forEach(function (name) {
      list.addEventListener(name, function (event) { event.stopPropagation(); });
    });
    var arrowSteps = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1};
    ['keydown', 'keyup'].forEach(function (name) {
      list.addEventListener(name, function (event) {
        var index = inputs.indexOf(event.target);
        if (index < 0) return;
        if ([' ', 'Spacebar', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].indexOf(event.key) !== -1) {
          event.stopPropagation();
        }
        if (event.key === 'Enter') {
          event.preventDefault();
          if (name === 'keydown') picked(index);
        } else if (name === 'keydown' && arrowSteps[event.key]) {
          event.preventDefault();
          inputs[(index + arrowSteps[event.key] + inputs.length) % inputs.length].focus();
        }
      });
    });
  }
  window.jlptBindChoices = bind;
  var roots = document.querySelectorAll('[data-choice-side]');
  for (var i = 0; i < roots.length; i++) bind(roots[i]);
})();

const LEVELS = ['N1', 'N2', 'N3'];
const STAT_LABELS = { core: '문법·독해', vquiz: '문자·어휘', words: '주요 단어', grammar: '주요 문법' };
const GUARD_VERSION = 1;
const MAX_EDITION_BYTES = 46 * 1024 * 1024;
const MAX_BACKUP_BYTES = 160 * 1024 * 1024;
const EXAM_PROFILE = JSON.parse(document.getElementById('exam-profile').textContent);
const DAILY_FORMAT = [
  'N1·N2·N3 각 100문항을 제작한다. 급수별로 문법 25, 독해 25, 문자·어휘 50문항을 구성한다.',
  '문법은 문형 선택 15, 문장 배열 5, 글의 문법 5문항이다. 문자·어휘는 N1 읽기 12·문맥 14·유의 12·용법 12, N3 읽기·표기·문맥·유의·용법 각 10문항이다. N2는 ' + Object.entries(EXAM_PROFILE.n2Vocabulary).map(([name, count]) => name + ' ' + count).join('·') + '문항으로 구성한다.',
  '유형별 일본어 독해 지문 길이를 확인한다. N1은 짧은 글 약 200자, 중간 글 500자, 긴 글과 주장 이해 1,000자, A·B 합계 600자, 정보 검색 700자다. N2는 약 200자, 500자, 주장 이해 900자, A·B 합계 600자, 정보 검색 700자다. N3는 짧은 글 150~200자, 중간 글 약 350자, 긴 글 550자, 정보 검색 600자다.',
  'N1은 필자가 양보하거나 반박한 뒤 남기는 주장, N2는 두 글의 공통점과 차이·조건·예외, N3는 일상 상황의 원인과 행동 순서를 묻는다. 정보 검색에는 공지·요금표·신청 조건 등 실제로 대조할 자료를 넣는다.',
  '급수마다 주요 단어 100개와 주요 문법 40개를 준비한다. 뜻, 읽기나 접속, 예문과 한국어 해석을 넣는다.',
  '문제 화면은 N1·N2에 필요한 후리가나만, N3에 핵심 보조 어휘 위주로 표시한다. 한자 읽기의 표적과 표기 선택지에는 정답을 드러내는 읽기를 붙이지 않는다.',
  '채점 후 모든 문항에서 문제 풀이, 정답 근거, 보기 번호별 오답 이유 세 개를 보여 준다. 문장형·용법에는 완성 문장과 한국어 해석, 핵심 표현을 넣는다.',
  '독해는 질문의 한국어 해석과 지문에 실제 있는 근거 구절, 그 구절에서 답을 찾는 과정을 넣는다. 독해·글의 문법 지문 전체의 한국어 해석도 제공한다.',
  '문제 지시는 일본어로 작성한다. 통합 이해는 A·B 두 글의 근거를 각각 풀이하고, 오답마다 범위·시점·주체·조건 중 무엇이 달라지는지 짚는다.',
  'Anki의 300개 문제 카드는 앞면에서 보기를 누르는 즉시 정오와 정답·문제 풀이·보기별 해설을 표시한다. 잘못 고른 보기는 빨간색, 정답은 초록색으로 강조한다.',
  '기존 제작기와 동일한 문항 ID·회차 형식으로 HTML·문제 PDF·해설 PDF·APKG·TSV·XLSX가 연결되도록 빌드한다. HTML에는 PDF를 내장하고 ZIP에는 HTML·APKG·TSV·XLSX를 넣는다.',
  '정답이 하나인지 검토한다. 보기 섞기 뒤의 번호와 오답 해설을 대조한다. 같은 날짜 수정본은 R번호와 수정 내용을 파일명 및 HTML 제목 줄에 표시한다.',
];
const unRuby = text => text.replace(/《[ぁ-ゖァ-ヺー]+》/g, '');
const plainJapanese = text => unRuby(text).replace(/[【】]/g, '');

function check(condition, label) {
  if (!condition) throw new Error(label);
}
function object(value) {
  return value && typeof value === 'object' && !Array.isArray(value);
}
function validDate(date) {
  if (typeof date !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(date)) return false;
  const timestamp = Date.parse(date);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === date;
}
function stringField(value, label, limit, allowEmpty = false) {
  check(typeof value === 'string' && value.length <= limit && (allowEmpty || value.trim().length > 0), label);
  return value;
}
function fields(source, names, label, limit) {
  check(object(source), label);
  return Object.fromEntries(names.map(key => [key, stringField(source[key], label, limit)]));
}
function passagesOf(input) {
  check(object(input) && Object.keys(input).length <= 150, '독해·글의 문법 지문 형식이 올바르지 않습니다.');
  const output = Object.create(null);
  for (const [id, p] of Object.entries(input)) {
    check(/^N[123]-(gquiz|reading)-[1-9]\d?$/.test(id) && p?.id === id, '지문 ID 형식이 올바르지 않습니다.');
    check(Array.isArray(p.body) && p.body.length > 0 && p.body.length <= 30, id + ' 일본어 지문이 필요합니다.');
    check(Array.isArray(p.translation) && p.translation.length === p.body.length, id + ' 지문 전체 해석을 문단별로 넣어 주세요.');
    output[id] = { id, ...fields(p, ['category', 'title'], id + ' 지문 제목', 160),
      body: p.body.map(value => stringField(value, id + ' 일본어 지문', 5000)),
      translation: p.translation.map(value => stringField(value, id + ' 한국어 지문 해석', 5000)) };
  }
  return output;
}
function reviewEntries(input, isGrammar) {
  const count = isGrammar ? 40 : 100;
  const label = isGrammar ? '주요 문법' : '주요 단어';
  check(Array.isArray(input) && input.length === LEVELS.length * count, label + '를 급수별 ' + count + '개 준비해 주세요.');
  const ids = new Set();
  const indices = new Set();
  return input.map(entry => {
    check(LEVELS.includes(entry?.level) && Number.isInteger(entry.number) && entry.number >= 1 && entry.number <= count, label + ' 급수 또는 번호를 확인해 주세요.');
    const id = stringField(entry.id, label + ' ID', 150);
    const expected = isGrammar ? entry.level + '-M-' + String(entry.number).padStart(3, '0') : entry.level + '-W-' + entry.term;
    const index = entry.level + ':' + entry.number;
    check(id === expected && !ids.has(id) && !indices.has(index), label + '에 중복 또는 잘못된 ID가 있습니다.');
    ids.add(id);
    indices.add(index);
    const values = ['term', 'meaning', 'example', 'translation', ...(isGrammar ? ['form', 'nuance'] : ['reading'])];
    return { id, level: entry.level, number: entry.number, ...fields(entry, values, id + ' 복습 항목 누락', 1500) };
  });
}
function termsOf(input, vocab) {
  check(object(input) && Object.keys(input).length < 1600, '모르는 단어 목록 형식을 확인해 주세요.');
  const output = Object.create(null);
  for (const [id, entry] of Object.entries(input)) {
    check(LEVELS.includes(entry?.level) && entry.id === id && id === entry.level + '-W-' + entry.term, '단어 ID 형식이 올바르지 않습니다.');
    output[id] = { id, level: entry.level, number: null, ...fields(entry, ['term', 'reading', 'meaning'], id + ' 읽기 또는 뜻 누락', 600) };
  }
  for (const entry of vocab) output[entry.id] = entry;
  return output;
}
function readingEvidenceMatches(passage, evidence) {
  const pair = /^A「(.+?)」\s*[/／]\s*B「(.+)」$/u.exec(unRuby(evidence));
  if (!pair) return passage.body.some(line => unRuby(line).includes(unRuby(evidence)));
  let side = '';
  const found = new Set();
  for (const line of passage.body) {
    const label = /^\s*([ABＡＢ])(?:[\s.．:：、）)]|$)/u.exec(line)?.[1];
    if (label) side = label.normalize('NFKC');
    if (side && unRuby(line).includes(pair[side === 'A' ? 1 : 2])) found.add(side);
  }
  return found.size === 2;
}
function editionQuestions(source, section, passages, terms) {
  check(Array.isArray(source) && source.length === 150, STAT_LABELS[section] + '는 급수별 50문항이어야 합니다.');
  const ids = new Set();
  return source.map(q => {
    const id = q?.id;
    const hit = typeof id === 'string' && /^(N[123])-(gquiz|reading|vquiz)-(\d{2})$/.exec(id);
    check(hit && hit[1] === q.level && Number(hit[3]) === q.number && !ids.has(id), '문항 ID, 급수, 번호가 일치해야 합니다.');
    ids.add(id);
    const kind = hit[2];
    const reading = kind === 'reading';
    const quiz = kind === 'vquiz';
    check((quiz ? section === 'vquiz' : section === 'core') && q.number >= (reading ? 26 : 1) &&
          q.number <= (kind === 'gquiz' ? 25 : 50), id + ' 문항의 유형 또는 번호를 확인해 주세요.');
    const prompt = fields(q, ['stem', 'category', 'direction', 'explanation'], id + ' 문제 또는 정답 해설 누락', 4000);
    check(Array.isArray(q.options) && q.options.length === 4, id + ' 보기 네 개를 넣어 주세요.');
    const options = q.options.map(option => stringField(option, id + ' 보기 내용 누락', 2000));
    check(new Set(options.map(unRuby)).size === 4, id + '에 동일한 보기가 있습니다.');
    check(Number.isInteger(q.correct) && q.correct >= 0 && q.correct < 4 && q.answer === options[q.correct], id + ' 정답 번호가 보기와 일치해야 합니다.');
    check(Array.isArray(q.wrong_reasons) && q.wrong_reasons.length === 4 &&
          q.wrong_reasons[q.correct] === '', id + ' 오답 이유 형식을 확인해 주세요.');
    const wrongReasons = q.wrong_reasons.map((value, i) => stringField(value, id + ' 오답 ' + (i + 1) + '번 해설 누락', 2000, i === q.correct));
    check(new Set(wrongReasons.filter(Boolean)).size === 3, id + '의 오답 세 개에 개별 이유를 넣어 주세요.');
    const problem = fields(q.problem, ['japanese', 'translation', 'analysis'], id + ' 문제 문장 해석 또는 핵심 풀이 누락', 5000);
    check(!/（　）|＿＿|★/.test(problem.japanese), id + '의 풀이에는 완성 일본어 문장을 넣어 주세요.');
    problem.evidence = stringField(q.problem.evidence, id + ' 지문 근거 누락', 2000, !reading);
    const passage = q.passage === null ? null : passages[q.passage];
    check((q.passage === null && !reading && q.category !== '글의 문법') ||
          (passage && !quiz && passage.id.startsWith(q.level + '-' + kind + '-')), id + '에 연결된 지문을 확인해 주세요.');
    if (reading) check(readingEvidenceMatches(passage, problem.evidence), id + ' 독해 근거가 해당 원문에서 발견되지 않습니다.');
    if (q.category === '한자 읽기') {
      const target = /【([^】]+)】/.exec(q.stem)?.[1];
      check(target && !target.includes('《') && options.every(option => !option.includes('《')), id + ' 한자 읽기 표적과 보기에는 후리가나를 붙이지 않습니다.');
    }
    if (q.category === '표기(한자 쓰기)') check(options.every(option => !option.includes('《')), id + ' 한자 표기 보기에는 후리가나를 붙이지 않습니다.');
    check(Array.isArray(q.words) && q.words.length <= 20 && q.words.every(id => Object.hasOwn(terms, id)), id + ' 체크 단어가 복습 목록에 없습니다.');
    return { id, level: q.level, number: q.number, section, ...prompt, options, correct: q.correct,
      answer: options[q.correct], passage: passage?.id ?? null, words: q.words.slice(), wrong_reasons: wrongReasons, problem };
  });
}
function checkTypeCounts(questions, expected, label) {
  for (const [name, count] of Object.entries(expected)) {
    check(questions.filter(q => q.category === name).length === count, label + ' ‘' + name + '’ 유형을 ' + count + '문항 준비해 주세요.');
  }
}
function checkExamReading(level, questions, passages) {
  const targets = EXAM_PROFILE.reading[level];
  const types = new Set();
  const checked = new Set();
  for (const q of questions) {
    const p = passages[q.passage];
    check(q.category === p.category && Object.hasOwn(targets, p.category), q.id + ' 독해 유형을 확인해 주세요.');
    if (p.category === '통합 이해') {
      check(/^A「.+?」\s*[/／]\s*B「.+」$/u.test(q.problem.evidence), q.id + ' · A와 B의 원문 근거를 각각 넣어 주세요.');
    }
    if (checked.has(p.id)) continue;
    checked.add(p.id);
    types.add(p.category);
    const target = targets[p.category];
    const delta = Array.isArray(target) ? 0 : Math.floor(target * EXAM_PROFILE.lengthTolerancePercent / 100);
    const [low, high] = Array.isArray(target) ? target : [target - delta, target + delta];
    const length = Array.from(p.body.join('').replace(/《[^》]+》|[\s【】]/gu, '')).length;
    check(low <= length && length <= high, p.id + ' ' + p.category + ' 본문 ' + length + '자 · 제작 범위 ' + low + '~' + high + '자');
  }
  check(Object.keys(targets).every(category => types.has(category)), level + '에 빠진 독해 유형이 있습니다.');
}
function validateStudy(raw) {
  check(object(raw) && validDate(raw.date) && raw.dateKey === raw.date.replaceAll('-', ''), '회차 날짜를 YYYY-MM-DD로 넣어 주세요.');
  check(Array.isArray(raw.levels) && raw.levels.join() === LEVELS.join(), 'N1·N2·N3 전체를 포함한 자료를 넣어 주세요.');
  const version = stringField(raw.version, '자료 버전이 필요합니다.', 32);
  const releaseSuffix = stringField(raw.releaseSuffix ?? '', '수정본 이름을 확인해 주세요.', 80, true);
  const passages = passagesOf(raw.passages);
  const vocab = reviewEntries(raw.vocab, false);
  const grammar = reviewEntries(raw.grammar, true);
  const terms = termsOf(raw.terms, vocab);
  const quizzes = {
    core: editionQuestions(raw.quizzes?.core, 'core', passages, terms),
    vquiz: editionQuestions(raw.quizzes?.vquiz, 'vquiz', passages, terms),
  };
  check(raw.examProfile === undefined || raw.examProfile === EXAM_PROFILE.id, '지원하지 않는 실전형 회차 형식입니다.');
  check(raw.ankiSelectable === undefined || typeof raw.ankiSelectable === 'boolean', 'Anki 선택형 설정을 확인해 주세요.');
  const examStyle = raw.examProfile === EXAM_PROFILE.id || quizzes.vquiz.some(q => q.level === 'N2' && q.category === '단어 형성');
  for (const level of LEVELS) {
    const grammarQuiz = quizzes.core.filter(q => q.level === level && q.number <= 25);
    const readingQuiz = quizzes.core.filter(q => q.level === level && q.number > 25);
    check(readingQuiz.length === 25, level + ' 독해는 25문항이어야 합니다.');
    if (examStyle) checkExamReading(level, readingQuiz, passages);
    checkTypeCounts(grammarQuiz, { '문형 선택': 15, '문장 배열': 5, '글의 문법': 5 }, level);
    const vocabQuiz = quizzes.vquiz.filter(q => q.level === level);
    checkTypeCounts(vocabQuiz, level === 'N1' ? { '한자 읽기': 12, '문맥 규정': 14, '유의 표현': 12, '용법': 12 } :
      level === 'N2' && examStyle ? EXAM_PROFILE.n2Vocabulary :
      { '한자 읽기': 10, '표기(한자 쓰기)': 10, '문맥 규정': 10, '유의 표현': 10, '용법': 10 }, level);
  }
  return { date: raw.date, dateKey: raw.dateKey, levels: LEVELS.slice(), version, releaseSuffix,
    labels: STAT_LABELS, passages, vocab, grammar, terms, quizzes, ...(raw.ankiSelectable ? { ankiSelectable: true } : {}), ...(examStyle ? { examProfile: EXAM_PROFILE.id } : {}) };
}
function cleanRecords(raw, study) {
  const result = { answers: Object.create(null), marks: Object.create(null) };
  if (!object(raw)) return result;
  for (const q of [...study.quizzes.core, ...study.quizzes.vquiz]) {
    const entry = raw.answers?.[q.id];
    if (Number.isFinite(entry?.time) && entry.time >= 0 && Number.isInteger(entry.choice) &&
        entry.choice >= 0 && entry.choice < 4 && typeof entry.graded === 'boolean') {
      result.answers[q.id] = { choice: entry.choice, graded: entry.graded, time: entry.time };
    }
  }
  for (const id of [...Object.keys(study.terms), ...study.grammar.map(g => g.id)]) {
    const entry = raw.marks?.[id];
    if (Number.isFinite(entry?.time) && entry.time >= 0 && typeof entry.checked === 'boolean') {
      result.marks[id] = { checked: entry.checked, time: entry.time };
    }
  }
  return result;
}
function compatibleStudy(old, newer) {
  const signature = (q, study) => JSON.stringify([unRuby(q.stem), q.options.map(unRuby), q.correct, q.passage,
    q.passage ? study.passages[q.passage].body.map(unRuby) : null]);
  const questions = [...newer.quizzes.core, ...newer.quizzes.vquiz];
  const before = new Map([...old.quizzes.core, ...old.quizzes.vquiz].map(q => [q.id, signature(q, old)]));
  return questions.every(q => before.get(q.id) === signature(q, newer));
}

const SESSION_DB = 'jlpt-daily-study-v1';
const cache = new Map();
let dbPromise;
let editionStorageAvailable = true;

function openStore() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(SESSION_DB, 1);
      request.onupgradeneeded = () => {
        for (const name of ['editions', 'dates']) request.result.createObjectStore(name, { keyPath: 'date' });
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); dbPromise = undefined; };
        resolve(db);
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('회차 저장소가 다른 탭에서 열려 있습니다.'));
    }).catch(() => {
      editionStorageAvailable = false;
      return null;
    });
  }
  return dbPromise;
}
function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function dateSummary(entry) {
  return { date: entry.date, version: entry.study.version, releaseSuffix: entry.study.releaseSuffix,
    sourceName: entry.sourceName || '' };
}
async function storedDates() {
  const db = await openStore();
  const indexed = db ? await requestResult(db.transaction('dates').objectStore('dates').getAll()) : [];
  return indexed.concat(Array.from(cache.values(), dateSummary));
}
async function loadEdition(date) {
  if (cache.has(date)) return cache.get(date);
  const db = await openStore();
  return db ? (await requestResult(db.transaction('editions').objectStore('editions').get(date))) ?? null : null;
}
async function putEditions(entries) {
  if (!entries.length) return;
  const db = await openStore();
  if (!db) {
    for (const edition of entries) cache.set(edition.date, edition);
    return;
  }
  const tx = db.transaction(['editions', 'dates'], 'readwrite');
  const completion = new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error || new Error('브라우저가 회차 저장을 완료하지 못했습니다.'));
    tx.onerror = () => reject(tx.error || new Error('회차 저장 실패'));
  });
  const editions = tx.objectStore('editions');
  const dates = tx.objectStore('dates');
  for (const edition of entries) {
    editions.put(edition);
    dates.put(dateSummary(edition));
  }
  await completion;
}

const byId = id => document.getElementById(id);
const view = byId('view');
const records = byId('records');
const rows = await DailyCatalog.open();
const offered = new Map(rows.map(row => [row.date, row]));
const latest = rows.at(-1);
const seed = {date:latest.date, study:validateStudy(await DailyCatalog.read(latest)), files:{}, publishedHash:latest.sha256};
let active = seed;
let study = seed.study;
let allQuestions = [...study.quizzes.core, ...study.quizzes.vquiz];
let questionsById = new Map(allQuestions.map(q => [q.id, q]));
const recordMemory = new Map();
let recordStorageAvailable = true;
const storageKey = date => 'jlpt-study:' + date + ':records:1';
let data = emptyRecords();

function emptyRecords() {
  return { answers: Object.create(null), marks: Object.create(null) };
}
function parseRecords(text) {
  try { return JSON.parse(text || '{}') || {}; } catch { return {}; }
}
function mergeRecords(...snapshots) {
  const result = emptyRecords();
  for (const snapshot of snapshots) {
    for (const field of ['answers', 'marks']) {
      for (const [id, entry] of Object.entries(snapshot?.[field] || {})) {
        if (entry && Number.isFinite(entry.time) && entry.time >= (result[field][id]?.time ?? 0)) result[field][id] = entry;
      }
    }
  }
  return result;
}
function getDateRecords(date) {
  let saved = {};
  try { saved = parseRecords(localStorage.getItem(storageKey(date))); }
  catch { recordStorageAvailable = false; }
  return mergeRecords(saved, recordMemory.get(date));
}
function saveDateRecords(date, snapshot) {
  recordMemory.set(date, snapshot);
  try {
    localStorage.setItem(storageKey(date), JSON.stringify(snapshot));
    recordStorageAvailable = true;
  } catch { recordStorageAvailable = false; }
}
function showStorageStatus() {
  const block = byId('save-warning');
  block.hidden = editionStorageAvailable && recordStorageAvailable;
  block.textContent = '이 브라우저에서 자동 저장을 사용할 수 없는 항목이 있습니다. 창을 닫기 전에 ‘내 기록’에서 학습 백업을 저장하세요.';
}
function commit(field, entries) {
  data = cleanRecords(mergeRecords(data, getDateRecords(study.date)), study);
  const time = Date.now();
  for (const [id, value] of entries) {
    data[field][id] = { ...value, time: Math.max(time, (data[field][id]?.time ?? 0) + 1) };
  }
  saveDateRecords(study.date, data);
  showStorageStatus();
  updateProgress();
}
const screen = {
  level: 'N1', mode: 'core', wrongOnly: false, markedOnly: false, query: '',
  previewSection: 'core', previewIndex: 0, previewBack: false,
};

const transforms = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => transforms[char]);
const rich = value => esc(value).replace(/([一-龯々〆〇]+)《([ぁ-ゖァ-ヺー]+)》/g, '<ruby>$1<rt>$2</rt></ruby>');
const jp = value => `<span lang="ja">${rich(value)}</span>`;
const stem = value => rich(value).replace(/【([^】]+)】/g, '<strong class="target">$1</strong>');
const markOn = id => data.marks[id]?.checked === true;
const checked = value => value ? ' checked' : '';
const number = value => String(value).padStart(2, '0');
const currentQuestions = () => (study.quizzes[screen.mode] || []).filter(q => q.level === screen.level);
const markedWords = level => Object.values(study.terms).filter(word => word.level === level && markOn(word.id));

function notice(message) {
  byId('flash').textContent = message;
}

function download(name, blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15_000);
}

function exportStudyResults(section) {
  data = cleanRecords(mergeRecords(data, getDateRecords(study.date)), study);
  const columns = ['회차', '문항ID', '번호', '급수', '유형', '세부 유형', '출제 포인트', '지문ID',
    '내 답', '정답', '결과', '헷갈림', '단어 체크', '모르는 단어'];
  const rows = study.quizzes[section].map(question => {
    const choice = data.answers[question.id]?.choice;
    const answered = Number.isInteger(choice) && choice >= 0 && choice < question.options.length;
    const outcome = answered ? (choice === question.correct ? '정답' : '오답') : '미응답';
    const type = section === 'core' ? (question.id.includes('-reading-') ? '독해' : '문법') : question.category;
    const words = question.words.filter(markOn).map(id => study.terms[id].term);
    return [study.dateKey, `JLPT-${study.dateKey}-${question.id}`, question.number, question.level,
      type, question.category, '', question.passage, answered ? choice + 1 : '',
      question.correct + 1, outcome, '', words.length ? 'Y' : '', words.join(' · ')];
  });
  const csv = [columns, ...rows].map(row => row.map(value => {
    const text = String(value ?? '');
    const safeText = /^[=+\-@\t\r\n]/.test(text) ? `'${text}` : text;
    return `"${safeText.replace(/"/g, '""')}"`;
  }).join(',')).join('\r\n');
  const label = section === 'core' ? '문법독해' : '문자어휘';
  download(`JLPT_${study.dateKey}_${label}_학습결과.csv`, new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
}

function result(q) {
  const answer = data.answers[q.id];
  if (!answer || !Number.isInteger(answer.choice) || answer.choice < 0 || answer.choice > 3) return 'empty';
  if (!answer.graded) return 'pending';
  return answer.choice === q.correct ? 'correct' : 'incorrect';
}

function scoreSummary(questions) {
  const counts = { correct: 0, incorrect: 0, pending: 0, empty: 0 };
  questions.forEach(q => counts[result(q)]++);
  const submitted = questions.length - counts.empty;
  if (!counts.correct && !counts.incorrect) return `${submitted}/${questions.length}문항 응답 · 채점 전`;
  const pending = counts.pending ? ` · 미채점 ${counts.pending}` : '';
  return `정답 ${counts.correct} · 오답 ${counts.incorrect} · 미응답 ${counts.empty}${pending}`;
}

function markBox(id, label, kind) {
  return `<label class="${kind}"><input type="checkbox" data-mark="${esc(id)}"${checked(markOn(id))}>${label}</label>`;
}

function questionBlock(q) {
  const choices = q.options.map((option, index) => `<label class="choice">
    <input type="radio" name="${esc(q.id)}" value="${index}">
    <span class="choice-number">${index + 1}</span>${jp(option)}<span class="choice-verdict" hidden></span>
  </label>`).join('');
  return `<article class="question" data-question="${esc(q.id)}">
    <fieldset><legend><span class="q-number">${number(q.number)}</span><span lang="ja">${stem(q.stem)}</span></legend>
    <div class="options">${choices}</div></fieldset><div class="feedback" hidden></div>
    ${q.words.length ? '<details class="vocab-checks"><summary>모르는 단어 체크</summary><div class="check-list"></div></details>' : ''}
  </article>`;
}

function quizGroups(questions) {
  const groups = new Map();
  for (const q of questions) {
    const key = q.passage || q.category;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(q);
  }
  return [...groups.values()];
}

function quizView() {
  const questions = currentQuestions();
  const groups = quizGroups(questions);
  const ranges = screen.mode === 'core' ? '문법 25문항 · 독해 25문항' :
    groups.map(group => `${group[0].category} ${group.length}문항`).join(' · ');
  const jumps = new Map();
  const blocks = groups.map((items, i) => {
    const q = items[0];
    const group = study.passages[q.passage];
    if (!jumps.has(q.category)) jumps.set(q.category, i);
    const passage = group ? `<div class="passage" lang="ja">${group.body.map(p => `<p>${rich(p)}</p>`).join('')}</div>` : '';
    const heading = group ? ` <span>· ${jp(group.title)}</span>` : '';
    return `<section class="quiz-group" id="group-${i}">
      <header class="group-head"><h3>${esc(q.category)}${heading}</h3><p>${esc(q.direction)}</p></header>
      ${passage}${items.map(questionBlock).join('')}</section>`;
  }).join('');
  view.innerHTML = `<h2 class="view-title">${screen.level} ${study.labels[screen.mode]} ${questions.length}문항</h2>
    <p class="view-note">${ranges}</p>
    <div class="study-controls"><button class="primary" type="button" data-grade>채점</button>
      <label class="filter-check"><input type="checkbox" data-wrong-only${checked(screen.wrongOnly)}>오답만</label>
      <span class="result" id="quiz-summary" role="status"></span></div>
    <nav class="jumps" aria-label="문항 유형으로 이동">${[...jumps].map(([label, i]) => `<a href="#group-${i}">${esc(label)}</a>`).join('')}</nav>
    <p id="no-wrong" class="hint" hidden>채점한 오답이 없습니다.</p>${blocks}
    <button type="button" class="primary" data-grade>이 세트 채점</button>`;
  refreshQuiz();
}

function explanationMarkup(q, state) {
  const wrong = q.wrong_reasons.flatMap((reason, index) =>
    reason ? [`<li><strong>${index + 1}번</strong> <span>${rich(reason)}</span></li>`] : []
  );
  const problem = q.problem;
  const reading = Boolean(problem?.evidence);
  const translation = study.passages[q.passage]?.translation;
  const problemMarkup = problem ? `
    <div class="problem-study">
      <strong>문제 풀이</strong>
      ${reading ? '' : `<p class="problem-ja" lang="ja">${stem(problem.japanese)}</p>`}
      <p><strong>${reading ? '질문 해석' : '문장 해석'}</strong> ${esc(problem.translation)}</p>
      ${reading ? `<p><strong>지문 근거</strong> ${jp(problem.evidence)}</p>` : ''}
      <p><strong>${reading ? '읽는 순서' : '핵심 표현'}</strong> ${rich(problem.analysis)}</p>
      ${translation?.length ? `<details class="passage-study"><summary>지문 전체 해석</summary>${translation.map(line => `<p>${esc(line)}</p>`).join('')}</details>` : ''}
    </div>` : '';
  return `<b>${state === 'correct' ? '맞았습니다 · ' : state === 'incorrect' ? '틀렸습니다 · ' : ''}정답 ${q.correct + 1}번 ${jp(q.answer)}</b>
    ${problemMarkup}
    <p><strong>정답 근거</strong> ${rich(q.explanation)}</p>
    ${wrong.length ? `<div class="wrong-reasons"><strong>오답별 해설</strong><ul>${wrong.join('')}</ul></div>` : ''}`;
}

function refreshQuiz() {
  const questions = currentQuestions();
  byId('quiz-summary').textContent = scoreSummary(questions);
  let visibleCount = 0;
  for (const node of view.querySelectorAll('[data-question]')) {
    const q = questionsById.get(node.dataset.question);
    const state = result(q);
    const graded = state === 'correct' || state === 'incorrect';
    const choice = data.answers[q.id]?.choice;
    node.hidden = screen.wrongOnly && state !== 'incorrect';
    if (!node.hidden) visibleCount++;
    [...node.querySelectorAll('.choice')].forEach((label, index) => {
      const isCorrect = graded && index === q.correct;
      const isIncorrect = state === 'incorrect' && index === choice;
      label.classList.toggle('correct', isCorrect);
      label.classList.toggle('incorrect', isIncorrect);
      label.firstElementChild.checked = index === choice;
      const verdict = label.querySelector('.choice-verdict');
      verdict.hidden = !isCorrect && !isIncorrect;
      verdict.textContent = isCorrect ? '정답' : isIncorrect ? '내 답 · 오답' : '';
    });
    const feedback = node.querySelector('.feedback');
    feedback.hidden = !graded;
    feedback.classList.toggle('incorrect', state === 'incorrect');
    if (graded && feedback.dataset.result !== state) {
      feedback.innerHTML = explanationMarkup(q, state);
      feedback.dataset.result = state;
    }
    const words = node.querySelector('.check-list');
    if (words) {
      const showWords = q.section !== 'vquiz' || graded;
      if (words.dataset.show !== String(showWords)) {
        words.dataset.show = String(showWords);
        words.innerHTML = showWords ? q.words.map(id => markBox(id, jp(study.terms[id].term), 'word-check')).join('') :
          '<span>채점하면 단어 목록을 열 수 있습니다.</span>';
      }
    }
  }
  for (const group of view.querySelectorAll('.quiz-group')) group.hidden = !group.querySelector('.question:not([hidden])');
  view.querySelector('.jumps').hidden = screen.wrongOnly;
  byId('no-wrong').hidden = visibleCount > 0;
  syncMarks();
}

function grade() {
  const entries = currentQuestions().filter(q => result(q) === 'pending')
    .map(q => [q.id, { choice: data.answers[q.id].choice, graded: true }]);
  if (entries.length) commit('answers', entries);
  refreshQuiz();
  notice(entries.length ? `채점 완료. ${byId('quiz-summary').textContent}` : '새로 채점할 답안이 없습니다.');
}

function syncMarks() {
  for (const box of view.querySelectorAll('[data-mark]')) box.checked = markOn(box.dataset.mark);
}

function reviewItem(entry, isGrammar) {
  const label = isGrammar ? '복습할 문법' : '모르는 단어';
  const headingNo = entry.number ? `<span class="number">${number(entry.number)}</span>` : '<span class="number">문제 속 단어</span>';
  const field = isGrammar ? `<p class="review-form">${esc(entry.form)}</p><p class="review-nuance">${esc(entry.nuance)}</p>` : '';
  const reading = entry.reading ? `<span class="review-rd" lang="ja">${esc(entry.reading)}</span>` : '';
  const example = entry.example ? `<div class="review-example"><p lang="ja">${rich(entry.example)}</p><p>${esc(entry.translation)}</p></div>` : '';
  return `<li class="review-item" data-entry="${esc(entry.id)}"><div class="review-head"><h3>${headingNo}${jp(entry.term)}${reading}</h3>
    ${markBox(entry.id, label, 'review-check')}</div>${entry.meaning ? `<p class="review-meaning">${esc(entry.meaning)}</p>` : ''}
    ${field}${example}</li>`;
}

function reviewRows() {
  const isGrammar = screen.mode === 'grammar';
  const list = isGrammar ? study.grammar : study.vocab;
  const initial = list.filter(e => e.level === screen.level);
  const marked = isGrammar ? initial.filter(e => markOn(e.id)) : markedWords(screen.level);
  const pool = screen.markedOnly ? marked : initial;
  const query = screen.query.trim().normalize('NFKC').toLowerCase();
  const filtered = pool.filter(e => [e.term, e.reading, e.meaning, e.form].join(' ').normalize('NFKC').toLowerCase().includes(query));
  byId('review-count').textContent = `표시 ${filtered.length}개 · 체크 ${marked.length}개`;
  byId('review-items').innerHTML = filtered.map(e => reviewItem(e, isGrammar)).join('');
  byId('no-review').hidden = filtered.length > 0;
}

function reviewView() {
  const words = screen.mode === 'words';
  const title = words ? '주요 단어 100개' : '주요 문법 40개';
  view.innerHTML = `<h2 class="view-title">${screen.level} ${title}</h2>
    <p class="view-note">${words ? '표기 · 읽기 · 뜻 · 예문과 해석' : '문형 · 접속 · 쓰임 · 예문과 해석'}</p>
    <div class="study-controls"><input type="search" id="review-search" aria-label="${words ? '단어' : '문법'} 검색"
      placeholder="${words ? '표기·읽기·뜻 검색' : '문형·뜻 검색'}" value="${esc(screen.query)}">
      <label class="filter-check"><input type="checkbox" data-marked-only${checked(screen.markedOnly)}>체크한 ${words ? '단어' : '문법'}만</label>
      <span class="result" id="review-count" role="status"></span></div>
    <p class="hint" id="no-review" hidden>표시할 항목이 없습니다.</p><ol class="review-list" id="review-items"></ol>`;
  reviewRows();
}

function previewView() {
  view.innerHTML = `<h2 class="view-title">${screen.level} Anki 미리보기</h2>
    <p class="view-note" id="preview-guide"></p>
    <div class="study-controls"><label for="preview-set">학습 세트</label><select id="preview-set">
    ${Object.entries(study.labels).map(([key, label]) => `<option value="${key}"${key === screen.previewSection ? ' selected' : ''}>${esc(label)}</option>`).join('')}
    </select><span class="result" id="preview-count" role="status"></span></div>
    <div class="preview-box"><div id="preview-card"></div><nav class="preview-nav" aria-label="카드 탐색">
    <button type="button" id="preview-prev">이전</button><button type="button" id="preview-flip" class="primary">정답 보기</button>
    <button type="button" id="preview-next">다음</button></nav></div>`;
  previewCard();
}

function render() {
  document.querySelectorAll('[data-level]').forEach(button => button.setAttribute('aria-pressed', button.dataset.level === screen.level));
  document.querySelectorAll('[data-view]').forEach(button => {
    if (button.dataset.view === screen.mode) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  if (screen.mode === 'anki') previewView();
  else if (screen.mode === 'words' || screen.mode === 'grammar') reviewView();
  else quizView();
}

function scrollTop() {
  window.scrollTo({ top: 0, behavior: 'instant' });
}

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const { level, view: mode } = button.dataset;
  if (level || mode) {
    if (level) screen.level = level;
    if (mode) screen.mode = mode;
    try { localStorage.setItem('jlpt-daily-view:' + study.date, JSON.stringify({ level: screen.level, mode: screen.mode })); }
    catch { recordStorageAvailable = false; showStorageStatus(); }
    Object.assign(screen, { wrongOnly: false, markedOnly: false, query: '', previewIndex: 0, previewBack: false });
    render();
    scrollTop();
  }
});

view.addEventListener('change', event => {
  const input = event.target;
  if (input.closest('.jlpt-choices')) return;
  if (input.type === 'radio') {
    commit('answers', [[input.name, { choice: Number(input.value), graded: Boolean(study.ankiSelectable) }]]);
    refreshQuiz();
  } else if (input.hasAttribute('data-wrong-only')) {
    screen.wrongOnly = input.checked;
    refreshQuiz();
  } else if (input.hasAttribute('data-marked-only')) {
    screen.markedOnly = input.checked;
    reviewRows();
  } else if (input.dataset.mark) {
    commit('marks', [[input.dataset.mark, { checked: input.checked }]]);
    if (screen.mode === 'words' || screen.mode === 'grammar') {
      if (screen.markedOnly) reviewRows();
      else {
        const total = view.querySelectorAll('[data-entry]').length;
        const marked = screen.mode === 'words' ? markedWords(screen.level).length :
          study.grammar.filter(g => g.level === screen.level && markOn(g.id)).length;
        byId('review-count').textContent = `표시 ${total}개 · 체크 ${marked}개`;
      }
    } else syncMarks();
    notice(input.checked ? '복습 체크를 기록했습니다.' : '복습 체크를 해제했습니다.');
  } else if (input.id === 'preview-set') {
    Object.assign(screen, { previewSection: input.value, previewIndex: 0, previewBack: false });
    previewCard();
  }
});

view.addEventListener('input', event => {
  if (event.target.id !== 'review-search') return;
  screen.query = event.target.value;
  reviewRows();
});

view.addEventListener('jlpt-choice-graded', () => {
  screen.previewBack = true;
  byId('preview-flip').textContent = '다시 풀기';
});

view.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.hasAttribute('data-grade')) grade();
  if (button.id === 'preview-flip') {
    screen.previewBack = !screen.previewBack;
    previewCard();
  }
  if (button.id === 'preview-prev' || button.id === 'preview-next') {
    screen.previewIndex += button.id === 'preview-prev' ? -1 : 1;
    screen.previewBack = false;
    previewCard();
  }
});

function previewCards() {
  const { previewSection: section, level } = screen;
  return (section === 'words' ? study.vocab : section === 'grammar' ? study.grammar : study.quizzes[section])
    .filter(entry => entry.level === level);
}

function previewCard() {
  const cards = previewCards();
  const entry = cards[screen.previewIndex];
  const isQuiz = !!entry.problem;
  const heading = '<div class="anki-meta">' + esc(entry.level) + ' · ' +
    esc(entry.category ?? STAT_LABELS[screen.previewSection]) + ' · ' + number(entry.number) + '</div>';
  let front, back;
  if (isQuiz) {
    const passage = study.passages[entry.passage];
    const source = passage ? '<div class="anki-reading">' + jp(passage.title) +
      passage.body.map(text => '<p>' + jp(text) + '</p>').join('') + '</div>' : '';
    const key = esc(study.dateKey + ':' + entry.id);
    const rows = entry.options.map((option, index) => `<label class="jlpt-pick">
      <input type="radio" name="preview-${key}" value="${index}">
      <span class="jlpt-pick-face"><b>${index + 1}.</b>${jp(option)}</span>
    </label>`).join('');
    const options = `<div class="jlpt-choices" role="group" aria-label="답 선택" data-choice-key="${key}">
      ${rows}<span class="jlpt-pick-status" data-pick-status role="status"></span>
    </div>`;
    front = '<div class="anki-guide">' + esc(entry.direction) + '</div>' + source +
      '<div class="anki-stem" lang="ja">' + stem(entry.stem) + '</div>' + options;
    back = '<div class="feedback" data-correct-choice="' + entry.correct + '">' + explanationMarkup(entry, null) + '</div>';
  } else {
    front = '<div class="anki-term">' + jp(entry.term) + '</div>';
    back = '<div class="anki-answer">' + esc(entry.meaning) + '</div><p>' +
      esc(entry.reading ?? entry.form) + '</p><p>' + esc(entry.nuance ?? '') + '</p><div class="anki-example"><p>' +
      jp(entry.example) + '</p><p>' + esc(entry.translation) + '</p></div>';
  }
  byId('preview-guide').textContent = isQuiz
    ? '보기를 누르면 정답과 해설이 바로 표시됩니다.'
    : '앞면을 보고 뜻을 떠올린 뒤 뒷면을 확인하세요.';
  byId('preview-count').textContent = (screen.previewIndex + 1) + ' / ' + cards.length + '장';
  const preview = byId('preview-card');
  let solution = '';
  if (screen.previewBack) solution = '<hr id="answer">' + back;
  else if (isQuiz) solution = '<div data-choice-feedback hidden>' + back + '</div>';
  preview.innerHTML = '<div class="anki-page" data-choice-scope="preview" data-choice-side="' +
    (screen.previewBack ? 'back' : 'front') + '">' + heading + front +
    solution + '</div>';
  window.jlptBindChoices(preview.firstElementChild);
  byId('preview-prev').disabled = screen.previewIndex === 0;
  byId('preview-next').disabled = screen.previewIndex === cards.length - 1;
  byId('preview-flip').textContent = isQuiz
    ? (screen.previewBack ? '다시 풀기' : '정답 보기')
    : (screen.previewBack ? '앞면 보기' : '뒷면 보기');
}
window.addEventListener('storage', event => {
  if (event.key === 'jlpt-daily-recent-date') return;
  if (event.key !== storageKey(study.date)) return;
  data = cleanRecords(mergeRecords(data, parseRecords(event.newValue)), study);
  recordMemory.set(study.date, data);
  updateProgress();
  if (screen.mode === 'words' || screen.mode === 'grammar') reviewRows();
  else if (screen.mode !== 'anki') refreshQuiz();
  if (records.open) renderRecords();
});

const BACKUP_INDEX = 'JLPT_Daily_Backup.json';

function payloadFromHtml(html, id) {
  const target = new RegExp('(?:^|\\s)id\\s*=\\s*["\']' + id + '["\']', 'i');
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (target.test(match[1])) return match[2].trim();
  }
  return '';
}
function pdfFromHtml(html, kind) {
  const encoded = payloadFromHtml(html, kind + '-pdf');
  if (!encoded) return null;
  check(encoded.length <= MAX_EDITION_BYTES, 'PDF가 너무 큽니다.');
  return new Blob([base64Bytes(encoded, '%PDF-')], { type: 'application/pdf' });
}
function base64Bytes(encoded, prefix) {
  const decoded = atob(encoded);
  if (prefix) check(decoded.startsWith(prefix), 'PDF 파일 형식이 올바르지 않습니다.');
  return Uint8Array.from(decoded, char => char.charCodeAt(0));
}
function zipEntryText(entry, limit = MAX_EDITION_BYTES) {
  check(entry && !entry.dir, 'ZIP에 필요한 회차 파일이 없습니다.');
  return new Promise((resolve, reject) => {
    const stream = entry.internalStream('uint8array');
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let length = 0;
    const parts = [];
    stream.on('data', chunk => {
      length += chunk.length;
      if (length > limit) {
        stream.pause();
        reject(new Error('압축을 푼 회차 파일이 너무 큽니다.'));
        return;
      }
      try { parts.push(decoder.decode(chunk, { stream: true })); }
      catch (err) { stream.pause(); reject(err); }
    });
    stream.on('error', reject);
    stream.on('end', () => {
      try { resolve(parts.join('') + decoder.decode()); }
      catch (err) { reject(err); }
    });
    stream.resume();
  });
}
function packedHtml(zip) {
  const candidates = Object.values(zip.files).filter(entry => !entry.dir && /(?:^|\/)JLPT_\d{8}_[^/]+\.html$/i.test(entry.name));
  check(candidates.length === 1, 'ZIP에 날짜가 들어간 JLPT 학습 HTML 한 개가 필요합니다.');
  return candidates[0];
}
function parseJson(text, label) {
  try { return JSON.parse(text); } catch { throw new Error(label); }
}
function editionFromHtml(html, file, bundled) {
  const raw = parseJson(payloadFromHtml(html, 'study-data'), '기존 JLPT 일일 학습 HTML을 선택해 주세요.');
  const editionStudy = validateStudy(raw);
  const files = {};
  for (const kind of ['questions', 'answers']) {
    const pdf = pdfFromHtml(html, kind);
    if (pdf) files[kind] = pdf;
  }
  if (bundled) files.zip = file;
  const oldRecord = parseRecords(payloadFromHtml(html, 'embedded-records'));
  return { date: editionStudy.date, study: editionStudy, files, sourceName: file.name, importedRecord: cleanRecords(oldRecord, editionStudy) };
}
async function entriesFromBackup(zip) {
  const header = parseJson(await zipEntryText(zip.file(BACKUP_INDEX), 1_000_000), '학습 백업 목록을 읽을 수 없습니다.');
  check(header?.format === 'jlpt-daily-study' && header.version === GUARD_VERSION &&
        Array.isArray(header.dates) && header.dates.length > 0 && header.dates.every(validDate) &&
        new Set(header.dates).size === header.dates.length, '이 플랫폼에서 저장한 학습 백업 ZIP을 선택해 주세요.');
  const entries = [];
  for (const date of header.dates) {
    const saved = parseJson(await zipEntryText(zip.file('editions/' + date + '.json'), 12 * 1024 * 1024), date + ' 백업이 손상되었습니다.');
    const study = validateStudy(saved?.study);
    check(date === study.date, '백업 회차의 날짜가 서로 다릅니다.');
    entries.push({ date, study, files: {}, sourceName: '', importedRecord: cleanRecords(saved.records, study) });
  }
  return entries;
}
async function readFile(file) {
  if (/\.html?$/i.test(file.name)) {
    check(file.size <= MAX_EDITION_BYTES, 'HTML 파일이 너무 큽니다.');
    return [editionFromHtml(await file.text(), file, false)];
  }
  check(/\.zip$/i.test(file.name), 'ZIP 또는 HTML 파일을 선택해 주세요.');
  check(file.size <= MAX_BACKUP_BYTES, 'ZIP 파일이 너무 큽니다.');
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  if (zip.file(BACKUP_INDEX)) return entriesFromBackup(zip);
  check(file.size <= MAX_EDITION_BYTES, '회차 ZIP이 너무 큽니다.');
  return [editionFromHtml(await zipEntryText(packedHtml(zip)), file, true)];
}
async function receiveEntries(entries) {
  const updated = [];
  const imported = [];
  for (const entry of entries) {
    const { importedRecord, ...edition } = entry;
    const previous = await getEdition(edition.date);
    const history = getDateRecords(edition.date);
    if (previous) {
      const answers = Object.keys(history.answers);
      const marks = Object.keys(history.marks);
      check(!(answers.length || marks.length) || compatibleStudy(previous.study, edition.study),
        edition.date + ' 회차의 문제나 보기 순서가 기존 기록과 다릅니다. 다른 날짜로 만든 회차를 선택해 주세요.');
      const same = JSON.stringify(previous.study) === JSON.stringify(edition.study);
      if (same) {
        edition.files = { ...previous.files, ...edition.files };
        edition.resources = previous.resources;
        edition.sourceName ||= previous.sourceName;
        edition.publishedHash = previous.publishedHash;
      }
    }
    updated.push(edition);
    imported.push({ date: edition.date, study: edition.study, record: importedRecord });
  }
  await putEditions(updated);
  for (const entry of imported) {
    const merged = cleanRecords(mergeRecords(getDateRecords(entry.date), entry.record), entry.study);
    if (Object.keys(merged.answers).length || Object.keys(merged.marks).length) saveDateRecords(entry.date, merged);
  }
  for (const entry of updated) catalog.set(entry.date, dateSummary(entry));
  return updated.map(entry => entry.date);
}
let adding = false;
async function addFiles(files) {
  if (adding || !files.length) return;
  adding = true;
  byId('edition-files').disabled = true;
  const status = byId('import-status');
  status.replaceChildren();
  const list = document.createElement('ul');
  status.append(list);
  let recent;
  for (const file of files) {
    const row = document.createElement('li');
    row.textContent = file.name + ' 확인 중…';
    list.append(row);
    try {
      const entries = await readFile(file);
      const perform = () => receiveEntries(entries);
      const dates = navigator.locks ? await navigator.locks.request('jlpt-daily-import', perform) : await perform();
      recent = dates.sort().at(-1);
      row.textContent = file.name + ' · ' + dates.length + '개 회차 등록';
    } catch (error) {
      row.className = 'error';
      row.textContent = file.name + ' · ' + (error.message || '파일을 읽지 못했습니다.');
    }
  }
  if (recent) await selectEdition(recent);
  showStorageStatus();
  byId('edition-files').disabled = false;
  adding = false;
}
async function exportBackup() {
  const button = byId('backup-save');
  const status = byId('backup-status');
  button.disabled = true;
  status.textContent = '회차와 기록을 모으는 중입니다.';
  try {
    const dates = Array.from(catalog.keys()).sort();
    const zip = new JSZip();
    zip.file(BACKUP_INDEX, JSON.stringify({ format: 'jlpt-daily-study', version: GUARD_VERSION, dates }));
    for (const date of dates) {
      const edition = await getEdition(date);
      check(edition, date + ' 회차를 다시 열어 확인해 주세요.');
      zip.file('editions/' + date + '.json', JSON.stringify({ study: edition.study, records: cleanRecords(getDateRecords(date), edition.study) }));
    }
    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
    download('JLPT_Daily_Backup_' + todayISO() + '.zip', blob);
    status.textContent = dates.length + '개 회차와 기록을 백업했습니다.';
  } catch (error) {
    status.textContent = '백업 저장 실패 · ' + (error.message || '회차를 다시 확인해 주세요.');
  } finally { button.disabled = false; }
}

const catalog = new Map(rows.map(row => [row.date, {date:row.date, version:row.version}]));
const ymd = new Intl.DateTimeFormat('ko-KR', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' });
const md = new Intl.DateTimeFormat('ko-KR', { timeZone: 'UTC', month: 'long', day: 'numeric' });
const koreaDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });

function todayISO() {
  const parts = Object.fromEntries(koreaDate.formatToParts(new Date()).map(part => [part.type, part.value]));
  return [parts.year, parts.month, parts.day].join('-');
}
function displayDate(date, includeYear = true) {
  return (includeYear ? ymd : md).format(new Date(date));
}
function answeredCount(snapshot) {
  return Object.values(snapshot.answers || {}).filter(entry => Number.isInteger(entry?.choice) && entry.choice >= 0 && entry.choice < 4).length;
}
function renderDates() {
  const query = byId('date-search').value.trim().replaceAll(' ', '');
  const dates = Array.from(catalog.keys()).sort().reverse();
  const visible = dates.filter(date => [date, date.replaceAll('-', ''), displayDate(date), displayDate(date, false)]
    .some(value => value.replaceAll(' ', '').includes(query)));
  byId('date-count').textContent = dates.length + '회차';
  const element = byId('dates');
  element.innerHTML = visible.map(date => {
    const count = answeredCount(date === study.date ? data : getDateRecords(date));
    return '<button class="date-entry" type="button" data-open-date="' + date + '"' + (date === study.date ? ' aria-current="date"' : '') +
      '><time datetime="' + date + '">' + esc(displayDate(date, false)) + '</time><small>' + count + '/300</small></button>';
  }).join('');
  byId('no-dates').hidden = visible.length > 0;
}
function updateProgress() {
  const total = allQuestions.filter(q => result(q) !== 'empty').length;
  byId('edition-progress').textContent = total + ' / ' + allQuestions.length;
  byId('progress-bar').value = total;
  for (const level of LEVELS) {
    const count = allQuestions.filter(q => q.level === level && result(q) !== 'empty').length;
    byId('level-progress-' + level).textContent = count + ' / 100 응답';
  }
  const counter = byId('dates').querySelector('[aria-current="date"] small');
  if (counter) counter.textContent = total + '/300';
}
function updateHeading() {
  byId('edition-date').dateTime = study.date;
  byId('edition-date').textContent = displayDate(study.date);
  byId('edition-heading').textContent = displayDate(study.date, false) + ' 회차';
  const suffix = study.releaseSuffix === '문제해석풀이_R3' ? '문제 해석·풀이 보완본 R3' : study.releaseSuffix;
  byId('edition-version').textContent = [study.version, suffix || offered.get(study.date)?.revision.toUpperCase(), '300문항'].filter(Boolean).join(' · ');
  byId('files-date').textContent = displayDate(study.date) + ' · ' + study.version + (suffix ? ' · ' + suffix : '');
}
async function getEdition(date) {
  const stored = await loadEdition(date);
  const row = offered.get(date);
  if (!row || stored?.publishedHash === row.sha256) return stored;
  const edition = date === seed.date ? seed :
    {date, study:validateStudy(await DailyCatalog.read(row)), files:{}, publishedHash:row.sha256};
  if (stored) {
    const records = getDateRecords(date);
    if ((Object.keys(records.answers).length || Object.keys(records.marks).length) &&
        !compatibleStudy(stored.study, edition.study)) {
      notice('기존 답안과 공개 수정본의 문제가 달라 저장된 회차를 열었습니다.');
      return stored;
    }
    if (JSON.stringify(stored.study) === JSON.stringify(edition.study)) {
      edition.files = stored.files || {};
      edition.sourceName = stored.sourceName;
    }
  }
  try { await putEditions([edition]); }
  catch { editionStorageAvailable=false; cache.set(date,edition); }
  return edition;
}
let selection = 0;
async function selectEdition(date, reset = true) {
  const request = ++selection;
  let edition;
  try { edition = await getEdition(date); }
  catch { showStorageStatus(); notice('회차를 읽을 수 없습니다.'); return; }
  if (request !== selection) return;
  if (!edition) { notice('파일을 다시 등록해 주세요.'); return; }
  active = edition;
  study = edition.study;
  allQuestions = [...study.quizzes.core, ...study.quizzes.vquiz];
  questionsById = new Map(allQuestions.map(question => [question.id, question]));
  data = cleanRecords(getDateRecords(study.date), study);
  if (reset) Object.assign(screen, { wrongOnly: false, markedOnly: false, query: '', previewIndex: 0, previewBack: false });
  try {
    const lastView = parseRecords(localStorage.getItem('jlpt-daily-view:' + study.date));
    screen.level = LEVELS.includes(lastView.level) ? lastView.level : screen.level;
    screen.mode = ['core', 'vquiz', 'words', 'grammar', 'anki'].includes(lastView.mode) ? lastView.mode : 'core';
  } catch { recordStorageAvailable = false; }
  try { localStorage.setItem('jlpt-daily-recent-date', study.date); } catch { recordStorageAvailable = false; }
  updateHeading();
  renderDates();
  updateProgress();
  showStorageStatus();
  render();
}
function renderRecords() {
  const details = LEVELS.map(level => {
    const qs = allQuestions.filter(q => q.level === level);
    const correct = qs.filter(q => result(q) === 'correct').length;
    const incorrect = qs.filter(q => result(q) === 'incorrect').length;
    const pending = qs.filter(q => result(q) === 'pending').length;
    const checkedGrammar = study.grammar.filter(g => g.level === level && markOn(g.id)).length;
    return '<li><b>' + level + '</b> · 정답 ' + correct + ' · 오답 ' + incorrect +
      ' · 미채점 ' + pending + ' · 단어 ' + markedWords(level).length + ' · 문법 ' + checkedGrammar + '</li>';
  }).join('');
  const history = Array.from(catalog.keys()).sort().reverse().map(date => {
    const count = answeredCount(date === study.date ? data : getDateRecords(date));
    return '<li><button type="button" class="date-entry" data-open-date="' + date + '"><time datetime="' + date + '">' +
      esc(displayDate(date)) + '</time><small>' + count + ' / 300 응답</small></button></li>';
  }).join('');
  byId('record-body').innerHTML = '<p class="hint">' + esc(displayDate(study.date)) + '</p><ul class="record-lines">' + details +
    '</ul><div class="dialog-section"><h3>날짜별 진도</h3><ul class="record-lines date-history">' + history + '</ul></div>';
}
function openImport() {
  byId('import-status').replaceChildren();
  byId('import-dialog').showModal();
}
function renderDownloads() {
  byId('download-status').textContent = '';
  byId('file-actions').innerHTML =
    [['questions','문제지'],['answers','정답·해설']].map(([kind,title]) =>
      '<div class="file-row"><strong>'+title+'</strong><button type="button" data-file-kind="'+kind+'">인쇄 · PDF 저장</button></div>').join('') +
    DailyCatalog.releaseLink(offered.get(study.date));
}
function printFromStudy(kind) {
  const solution = kind === 'answers';
  const heading = '<h1>JLPT ' + esc(displayDate(study.date)) + ' ' + (solution ? '정답·해설' : '문제지') + '</h1>';
  const groups = LEVELS.flatMap(level => ['core', 'vquiz'].map(section => {
    const questions = study.quizzes[section].filter(q => q.level === level);
    return '<section><h2>' + level + ' ' + STAT_LABELS[section] + '</h2>' + quizGroups(questions).map(items => {
      const group = study.passages[items[0].passage];
      const passage = group ? '<h4>' + esc(group.title) + '</h4>' +
        (solution ? group.translation.map(text => '<p>' + esc(text) + '</p>').join('') :
          group.body.map(text => '<p>' + jp(text) + '</p>').join('')) : '';
      return '<h3>' + esc(items[0].category) + '</h3>' + passage + items.map(q => '<article><p><b>' +
        number(q.number) + '</b> ' + jp(q.stem) + '</p>' + (solution ? explanationMarkup(q, null) :
          '<ol>' + q.options.map(v => '<li>' + jp(v) + '</li>').join('') + '</ol>') + '</article>').join('');
    }).join('') + '</section>';
  })).join('');
  const area = byId('print-area');
  area.innerHTML = heading + groups;
  window.print();
}
function receiveDownload(kind) {
  if (!['questions','answers'].includes(kind)) return;
  byId('files-dialog').close();
  printFromStudy(kind);
}
async function copyRequest() {
  const date = byId('request-date').value;
  const status = byId('format-status');
  if (!validDate(date)) { status.textContent = '제작 날짜를 선택해 주세요.'; return; }
  const box = byId('request-text');
  box.value = date < EXAM_PROFILE.starts ? date + ' JLPT 데일리 학습자료를 해당 날짜의 기존 유형 배분과 R3 문제 풀이·선지별 해설 형식으로 제작해 주세요.' :
    date + ' JLPT 데일리 실전형 학습자료를 제작해 주세요. R3의 문제 해석·풀이와 선지별 해설을 포함하고, 실전형 제작기 v1.2.2로 작성해 주세요.\n\n' +
    DAILY_FORMAT.map((value, i) => (i + 1) + '. ' + value).join('\n') +
    '\n\n공식 안내 https://www.jlpt.jp/guideline/testsections.html\n공식 문제집 ' + EXAM_PROFILE.workbook;
  try {
    await navigator.clipboard.writeText(box.value);
    box.hidden = true;
    status.textContent = '제작 요청문을 복사했습니다.';
  } catch {
    box.hidden = false;
    box.focus();
    box.select();
    status.textContent = '선택된 요청문을 복사하세요.';
  }
}
function bindPlatform() {
  byId('levels').innerHTML = LEVELS.map(level => '<button type="button" data-level="' + level +
    '"><b>' + level + '</b><span class="level-mark" id="level-progress-' + level + '"></span></button>').join('');
  byId('date-search').addEventListener('input', renderDates);
  byId('format-rules').innerHTML = DAILY_FORMAT.map(line => '<li>' + esc(line) + '</li>').join('');
  byId('format-open').addEventListener('click', () => {
    const today = todayISO();
    byId('request-date').value = today < EXAM_PROFILE.starts ? EXAM_PROFILE.starts : today;
    byId('request-text').hidden = true;
    byId('format-status').textContent = '';
    byId('format-dialog').showModal();
  });
  byId('request-copy').addEventListener('click', copyRequest);
  byId('record-open').addEventListener('click', () => {
    renderRecords();
    records.showModal();
  });
  for (const button of records.querySelectorAll('[data-export-csv]')) {
    button.addEventListener('click', () => exportStudyResults(button.dataset.exportCsv));
  }
  byId('backup-save').addEventListener('click', exportBackup);
  byId('backup-open').addEventListener('click', () => { records.close(); openImport(); });
  byId('files-open').addEventListener('click', () => { renderDownloads(); byId('files-dialog').showModal(); });
  byId('file-actions').addEventListener('click', event => {
    const button = event.target.closest('[data-file-kind]');
    if (button) receiveDownload(button.dataset.fileKind);
  });
  document.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-add-edition')) openImport();
    if (button.dataset.openDate) {
      if (records.open) records.close();
      await selectEdition(button.dataset.openDate);
      scrollTop();
    }
  });
  const input = byId('edition-files');
  const drop = byId('upload-zone');
  input.addEventListener('change', () => {
    const files = Array.from(input.files);
    input.value = '';
    addFiles(files);
  });
  drop.addEventListener('dragover', event => { event.preventDefault(); drop.classList.add('dragging'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('dragging'));
  drop.addEventListener('drop', event => {
    event.preventDefault(); drop.classList.remove('dragging');
    addFiles(Array.from(event.dataTransfer.files));
  });
  byId('back-top').addEventListener('click', scrollTop);
  window.addEventListener('scroll', () => { byId('back-top').hidden = window.scrollY < 500; }, { passive: true });
  new ResizeObserver(entries => document.documentElement.style.setProperty('--scroll-offset', (entries[0].contentRect.height + 16) + 'px'))
    .observe(document.querySelector('.sticky'));
}
async function initialize() {
  bindPlatform();
  data = cleanRecords(getDateRecords(seed.date), study);
  updateHeading();
  renderDates();
  updateProgress();
  render();
  let dates = [];
  try { dates = await storedDates(); } catch { editionStorageAvailable = false; }
  for (const item of dates) catalog.set(item.date, item);
  let last;
  try { last = localStorage.getItem('jlpt-daily-recent-date'); } catch { recordStorageAvailable = false; }
  await selectEdition(catalog.has(last) ? last : Array.from(catalog.keys()).sort().at(-1), false);
}
await initialize();

}
startStudyRoom().catch(DailyCatalog.failure);
