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
  '12월 3일부터 실전 300문항과 별도로 데일리 문법 150문항을 새로 작성한다. N5·N4·N3·N2·N1 각 30문형, 문형 선택 18·문장 배열 6·글의 문법 6문항이다. 날짜별 HTML과 웹 학습실에 같은 원고를 싣고 한국어 해석과 보기별 해설을 확인한다.',
  'N1·N2·N3 각 100문항을 제작한다. 급수별로 문법 25, 독해 25, 문자·어휘 50문항을 구성한다.',
  '문법은 문형 선택 15, 문장 배열 5, 글의 문법 5문항이다. 문자·어휘는 N1 읽기 12·문맥 14·유의 12·용법 12, 12월 3일부터 N3 읽기 10·표기 9·문맥 11·유의 10·용법 10문항이다. N2는 ' + Object.entries(EXAM_PROFILE.n2Vocabulary).map(([name, count]) => name + ' ' + count).join('·') + '문항으로 구성한다.',
  '유형별 일본어 독해 지문 길이를 확인한다. N1은 짧은 글 약 200자, 중간 글 500자, 긴 글과 주장 이해 1,000자, A·B 합계 600자, 정보 검색 700자다. N2는 약 200자, 500자, 주장 이해 900자, A·B 합계 600자, 정보 검색 700자다. N3는 짧은 글 150~200자, 중간 글 약 350자, 긴 글 550자, 정보 검색 600자다.',
  'N1은 필자가 양보하거나 반박한 뒤 남기는 주장, N2는 두 글의 공통점과 차이·조건·예외, N3는 일상 상황의 원인과 행동 순서를 묻는다. 정보 검색에는 공지·요금표·신청 조건 등 실제로 대조할 자료를 넣는다.',
  '급수마다 주요 단어 100개와 주요 문법 40개를 준비한다. 뜻, 읽기나 접속, 예문과 한국어 해석을 넣는다.',
  '문제 화면은 N1·N2에 필요한 후리가나만, N3에 핵심 보조 어휘 위주로 표시한다. 한자 읽기의 표적과 표기 선택지에는 정답을 드러내는 읽기를 붙이지 않는다.',
  '채점 후 모든 문항에서 문제 풀이, 정답 근거, 보기 번호별 오답 이유 세 개를 보여 준다. 문장형·용법에는 완성 문장과 한국어 해석, 핵심 표현을 넣는다.',
  '독해는 질문의 한국어 해석과 지문에 실제 있는 근거 구절, 그 구절에서 답을 찾는 과정을 넣는다. 독해·글의 문법 지문 전체의 한국어 해석도 제공한다.',
  '문제 지시는 일본어로 작성한다. 통합 이해는 A·B 두 글의 근거를 각각 풀이하고, 오답마다 범위·시점·주체·조건 중 무엇이 달라지는지 짚는다.',
  'Anki의 300개 문제 카드는 앞면에서 보기를 누르는 즉시 정오와 정답·문제 풀이·보기별 해설을 표시한다. 잘못 고른 보기는 빨간색, 정답은 초록색으로 강조한다.',
  '기존 제작기와 동일한 문항 ID·회차 형식으로 HTML·문제 PDF·해설 PDF·APKG·TSV·XLSX가 연결되도록 빌드한다. HTML에는 PDF를 내장하고 ZIP에는 HTML·APKG·TSV·XLSX를 넣는다.',
  '12월 3일부터 모의시험은 공식 문제집 제2집의 필기 유형별 배분을 적용한다. 급수 순서 N1 70문항 110분, N2 75문항 105분, N3 어휘 35문항 30분 후 문법·독해 39문항 70분. 독립 창작이며 청해는 추후 음원 확보 후 별도로 제작한다.',
  '상급은 가장 헷갈리는 오답과 결정적인 표현을 짝지어 검수한다. 근거를 한국어로 설명하고, 보기가 길어 정답이 드러나는 곳과 부자연스러운 오답을 고친다. 매일 날짜·원문·유형·편집 판단을 보존해 월별 교재 후보를 추린다.',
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
    let editorial;
    if (object(q.editorial)) {
      check(Number.isInteger(q.editorial.closest) && q.editorial.closest >= 0 && q.editorial.closest < 4 && q.editorial.closest !== q.correct, id + ' 가장 가까운 오답 번호가 잘못되었습니다.');
      editorial = {...fields(q.editorial, ['skill','difference'], id + ' 출제 검토 메모 누락', 3000), closest:q.editorial.closest};
    }
    return { ...(editorial ? {editorial} : {}), id, level: q.level, number: q.number, section, ...prompt, options, correct: q.correct,
      answer: options[q.correct], passage: passage?.id ?? null, words: q.words.slice(), wrong_reasons: wrongReasons, problem };
  });
}
function checkTypeCounts(questions, expected, label) {
  for (const [name, count] of Object.entries(expected)) {
    check(questions.filter(q => q.category === name).length === count, label + ' ‘' + name + '’ 유형을 ' + count + '문항 준비해 주세요.');
  }
}
function checkExamReading(level, questions, passages, preserveLegacy = false) {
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
    check(preserveLegacy || (low <= length && length <= high), p.id + ' ' + p.category + ' 본문 ' + length + '자 · 제작 범위 ' + low + '~' + high + '자');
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
    if (examStyle) checkExamReading(level, readingQuiz, passages, raw.date === '2026-12-16');
    checkTypeCounts(grammarQuiz, { '문형 선택': 15, '문장 배열': 5, '글의 문법': 5 }, level);
    const vocabQuiz = quizzes.vquiz.filter(q => q.level === level);
    checkTypeCounts(vocabQuiz, level === 'N1' ? { '한자 읽기': 12, '문맥 규정': 14, '유의 표현': 12, '용법': 12 } :
      level === 'N2' && examStyle ? EXAM_PROFILE.n2Vocabulary :
      level === 'N3' && raw.date >= '2026-12-03' && (examStyle || raw.writtenProfile === EXAM_PROFILE.mock.id) ? EXAM_PROFILE.mock.dailyN3Vocabulary :
      { '한자 읽기': 10, '표기(한자 쓰기)': 10, '문맥 규정': 10, '유의 표현': 10, '용법': 10 }, level);
  }
  if (raw.writtenProfile !== undefined) {
    check(raw.writtenProfile === EXAM_PROFILE.mock.id, '지원하지 않는 필기 모의시험 양식입니다.');
    for (const level of LEVELS) {
      const questions = [...quizzes.vquiz, ...quizzes.core].filter(q => q.level === level);
      check(questions.every(q => q.editorial && /[가-힣]/u.test(q.explanation)), level + ' 원고 검토 메모 또는 한국어 정답 근거가 빠졌습니다.');
      for (const [category, needed] of Object.entries(EXAM_PROFILE.mock.items[level])) {
        const rows = questions.filter(q => q.category === category);
        check(rows.length >= needed, level + ' 모의시험 ‘' + category + '’ 문항이 부족합니다.');
        if (category === '내용 이해 · 짧은 글') check(new Set(rows.map(q => q.passage)).size >= needed, level + ' 단문은 문항마다 별도 지문을 준비하세요.');
      }
    }
  }
  return { ...(raw.writtenProfile ? {writtenProfile: raw.writtenProfile} : {}), date: raw.date, dateKey: raw.dateKey, levels: LEVELS.slice(), version, releaseSuffix,
    labels: STAT_LABELS, passages, vocab, grammar, terms, quizzes, ...(raw.ankiSelectable ? { ankiSelectable: true } : {}), ...(examStyle ? { examProfile: EXAM_PROFILE.id } : {}) };
}
function cleanRecords(raw, study) {
  const result = emptyRecords();
  if (!object(raw)) return result;
  for (const q of [...study.quizzes.core, ...study.quizzes.vquiz]) {
    const entry = raw.answers?.[q.id];
    if (Number.isFinite(entry?.time) && entry.time >= 0 && Number.isInteger(entry.choice) &&
        entry.choice >= 0 && entry.choice < 4 && typeof entry.graded === 'boolean') {
      const first = validPick(entry.firstChoice) ? entry.firstChoice : entry.graded ? entry.choice : null;
      result.answers[q.id] = { choice: entry.choice, graded: entry.graded, time: entry.time,
        ...(first === null ? {} : {firstChoice: first, firstTime: Number.isFinite(entry.firstTime) ? entry.firstTime : entry.time}) };
    }
  }
  const questions = [...study.quizzes.core, ...study.quizzes.vquiz];
  for (const q of questions) {
    const retry = raw.retries?.[q.id];
    if (validPick(retry?.choice) && Number.isSafeInteger(retry.count) && retry.count >= 1 && Number.isFinite(retry.time)) {
      result.retries[q.id] = {choice: retry.choice, count: retry.count, time: retry.time};
    }
  }
  for (const level of LEVELS) {
    const exam = cleanMockSession(raw.exams?.[level], level);
    if (exam) result.exams[level] = exam;
  }
  for (const id of [...Object.keys(study.terms), ...study.grammar.map(g => g.id), ...questions.map(q => q.id)]) {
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
        for (const name of ['editions', 'dates']) {
          if (!request.result.objectStoreNames.contains(name)) request.result.createObjectStore(name, { keyPath: 'date' });
        }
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
const grammarStorageKey = day => 'grammar:' + day;
const grammarCache = new Map();
async function storedGrammarDates() {
  const db = await openStore();
  const ids = db ? await requestResult(db.transaction('editions').objectStore('editions')
    .getAllKeys(IDBKeyRange.bound('grammar:', 'grammar:~'))) : [];
  return [...new Set([...ids.map(key => key.slice(8)), ...grammarCache.keys()])];
}
async function loadGrammarPack(day) {
  if (grammarCache.has(day)) return grammarCache.get(day);
  const db = await openStore();
  if (!db) return null;
  const row = await requestResult(db.transaction('editions').objectStore('editions').get(grammarStorageKey(day)));
  return row?.pack ?? null;
}
async function putEditions(entries, packs = []) {
  if (!entries.length && !packs.length) return;
  const db = await openStore();
  if (!db) {
    for (const edition of entries) cache.set(edition.date, edition);
    for (const pack of packs) grammarCache.set(pack.date, pack);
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
  for (const pack of packs) editions.put({date:grammarStorageKey(pack.date), pack});
  await completion;
  for (const pack of packs) grammarCache.set(pack.date, pack);
}

let historyDB;
async function openHistoryStore() {
  if (!historyDB) historyDB = new Promise(resolve => {
    try {
      const req = indexedDB.open('jlpt-daily-records-v1', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('records', {keyPath:'date'});
      req.onsuccess = () => { req.result.onversionchange = () => {req.result.close(); historyDB=null;}; resolve(req.result); };
      req.onerror = req.onblocked = () => resolve(null);
    } catch { resolve(null); }
  });
  return historyDB;
}
async function hydrateHistory() {
  const db = await openHistoryStore();
  if (!db) return;
  const saved = await requestResult(db.transaction('records').objectStore('records').getAll());
  for (const {date,snapshot} of saved) recordMemory.set(date, mergeRecords(snapshot, recordMemory.get(date)));
}
async function storeSnapshot(date, snapshot) {
  const db = await openHistoryStore();
  if (!db) return false;
  return new Promise((resolve,reject) => {
    const tx = db.transaction('records','readwrite');
    const store = tx.objectStore('records');
    const req = store.get(date);
    req.onsuccess = () => store.put({date, snapshot:mergeRecords(req.result?.snapshot, snapshot)});
    tx.oncomplete=()=>resolve(true);
    tx.onabort=tx.onerror=()=>reject(tx.error);
  });
}

const byId = id => document.getElementById(id);
const view = byId('view');
const records = byId('records');
/* JLPT V2.4: deterministic revision and study-history helpers; no browser writes. */
/* V2.5 deterministic utilities; no storage/network. */
const V25Core=(()=>{
 const pick=v=>Number.isInteger(v)&&v>=0&&v<4;
 function norm(s){return String(s||'').normalize('NFKC').replace(/《[^》]*》/g,'').replace(/\s+/g,'').replace(/^[~〜～]+/,'').replace(/^[VNA](?=[ぁ-ゖァ-ヺ一-龯])/,'').replace(/[~〜～]+$/,'');}
 function expressionIndex(raw){
  if(raw?.format!=='jlpt-expression-index'||raw.version!==1||raw.sourceVersion!=='3.9.0'||!Array.isArray(raw.entries)||raw.entries.length!==3100)throw Error('v3.9.0 표현집 3,100개 인덱스가 필요합니다.');
  const ids=new Set(),lookup=new Map(),rows=[];
  for(const r of raw.entries){if(!r||!/^(?:F\d{4}|P\d{3})$/.test(r.id)||ids.has(r.id)||typeof r.pattern!=='string'||r.pattern.length>250||typeof r.meaning!=='string'||r.meaning.length>400||!['A','B','C','D','P'].includes(r.grade)||typeof r.category!=='string'||r.category.length>80)throw Error('표현집 ID 또는 항목 오류');
   const row={id:r.id,pattern:r.pattern,meaning:r.meaning,grade:r.grade,category:r.category};ids.add(row.id);rows.push(row);const k=norm(row.pattern);if(k){const a=lookup.get(k)||[];a.push(row);lookup.set(k,a);}}
  return {rows,lookup,sourceVersion:raw.sourceVersion};
 }
 function expressionMatches(index,keys){const out=new Map();if(!index)return [];for(const text of keys){const k=norm(text);if(!k)continue;for(const r of index.lookup.get(k)||[])out.set(r.id,r);}return [...out.values()];}
 function aggregate(items,now){
  const byType=new Map(),days=[],due=[],reasons=new Map();let total=0,answered=0,graded=0,correct=0,legacy=0;
  for(const item of items){
   const {date,revision,questions=[],records={},meta={},count=300}=item;
   const day={date,revision,total:count,answered:0,graded:0,correct:0,due:0,legacy:item.legacy||0};total+=count;legacy+=day.legacy;
   for(const q of questions){
    const row=records.answers?.[q.id], first=pick(row?.firstChoice)?row.firstChoice:row?.graded&&pick(row.choice)?row.choice:null;
    const key=q.level+' · '+q.category, s=byType.get(key)||{key,level:q.level,category:q.category,attempted:0,graded:0,correct:0,wrong:0,flagged:0,due:0};
    if(pick(row?.choice)){day.answered++;answered++;s.attempted++;}
    if(pick(first)){day.graded++;graded++;s.graded++;if(first===q.correct){day.correct++;correct++;s.correct++;}else s.wrong++;}
    const m=meta[q.id],flag=records.marks?.[q.id]?.checked===true,wrong=row?.graded&&row.choice!==q.correct;
    if(flag)s.flagged++;
    if(m?.reason)reasons.set(m.reason,(reasons.get(m.reason)||0)+1);
    if((Number.isFinite(m?.due)?m.due<=now:(flag||wrong))){
     day.due++;s.due++;due.push({date,revision,id:q.id,level:q.level,category:q.category,stem:q.stem,due:Number.isFinite(m?.due)?m.due:0,wrong:!!wrong,flag,reason:m?.reason||''});
    }
    byType.set(key,s);
   }days.push(day);
  }
  due.sort((a,b)=>a.due-b.due||Number(b.wrong)-Number(a.wrong)||a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
  return {total,answered,graded,correct,legacy,days,types:[...byType.values()].filter(x=>x.graded||x.flagged||x.due).sort((a,b)=>b.wrong-a.wrong||b.due-a.due||a.key.localeCompare(b.key)),due,reasons:[...reasons].sort((a,b)=>b[1]-a[1])};
 }
 const bridgeKey=x=>x.date+'|'+x.revision+'|'+x.id;
 function cleanBridge(raw,dates){
  if(raw?.format!=='jlpt-anki-snapshot'||raw.version!==1||!Number.isSafeInteger(raw.captured)||raw.captured<0||raw.captured>Date.now()+86400000||!Array.isArray(raw.entries)||raw.entries.length>30000)throw Error('Anki 브리지 스냅샷 형식 오류');
  const out={};for(const r of raw.entries){
   if(!r||!dates.has(r.date)||!['base','r1','r2','r3','r4'].includes(r.revision)||typeof r.id!=='string'||!r.id||r.id.length>150||!['reps','lapses','reviewCount','cardCount'].every(k=>Number.isSafeInteger(r[k])&&r[k]>=0&&r[k]<1e8)||!(r.lastReview===null||Number.isSafeInteger(r.lastReview)&&r.lastReview>0&&r.lastReview<=Date.now()+86400000))continue;
   out[bridgeKey(r)]={date:r.date,revision:r.revision,id:r.id,reps:r.reps,lapses:r.lapses,reviewCount:r.reviewCount,cardCount:r.cardCount,lastReview:r.lastReview,captured:raw.captured};
  }return out;
 }
 function mergeBridge(a,b){const out={...a};for(const [key,x] of Object.entries(b))if(!out[key]||x.captured>=out[key].captured)out[key]=x;return out;}
 return {norm,expressionIndex,expressionMatches,aggregate,cleanBridge,mergeBridge,bridgeKey};
})();

/* V2.6: conservative expression-shape candidates, separate from V2.5 exact links. */
const V26Core=(()=>{
 const strip=s=>String(s||'').normalize('NFKC').replace(/《[^》]*》/g,'').replace(/\s+/g,'');
 function forms(s){
  // Only remove boundary grammar metavariables and Korean usage annotations, or split explicit alternatives. No edit distance / arbitrary substring match.
  const raw=strip(s).replace(/\([가-힣][가-힣0-9·,、\/()+~\-]*\)$/g,'');
  const out=new Set();
  for(const p of raw.split(/[／/・]/)){
   const k=p.replace(/^[~〜～]+|[~〜～]+$/g,'').replace(/^(?:N|V|A|Na|Adj)(?:\+)?(?=[ぁ-ゖァ-ヺ一-龯])/,'').replace(/(?<=[ぁ-ゖァ-ヺ一-龯])(?:\+)?(?:N|V|A|Na|Adj)$/,'').replace(/^[~〜～]+|[~〜～]+$/g,'');
   if(k.length>=3&&/^[ぁ-ゖァ-ヺ一-龯々ー]+$/.test(k))out.add(k);
  }return [...out];
 }
 const cache=new WeakMap();
 function candidates(index,keys,limit=12){
  if(!index)return [];const exact=new Set(V25Core.expressionMatches(index,keys).map(r=>r.id));let map=cache.get(index);
  if(!map){map=new Map();for(const r of index.rows){if(!r.id.startsWith('F'))continue;for(const f of forms(r.pattern)){const rows=map.get(f)||[];rows.push(r);map.set(f,rows)}}cache.set(index,map)}
  const found=new Map();for(const t of keys)for(const f of forms(t))for(const r of map.get(f)||[])if(!exact.has(r.id))found.set(r.id,{...r,matchShape:f});
  return [...found.values()].slice(0,limit);
 }
 return {forms,candidates};
})();

const V24Core = (() => {
 const pick = v => Number.isInteger(v)&&v>=0&&v<4;
 const identity = (q,s) => JSON.stringify([q.id,q.level,q.section,q.category,q.direction,q.stem,q.options,q.correct,q.passage,q.passage?s.passages[q.passage]?.body:null]);
 function safeIds(a,b) {
  const old=new Map([...a.quizzes.core,...a.quizzes.vquiz].map(q=>[q.id,identity(q,a)]));
  return new Set([...b.quizzes.core,...b.quizzes.vquiz].filter(q=>old.get(q.id)===identity(q,b)).map(q=>q.id));
 }
 const empty=()=>({answers:{},marks:{},retries:{},exams:{}});
 function transfer(old,current,safe,reviewIds) {
  const out=empty();
  for(const field of ['answers','retries','marks','exams']) {
   Object.assign(out[field],current?.[field]||{});
   if(field==='exams')continue;
   for(const [id,row] of Object.entries(old?.[field]||{}))
    if(!Object.hasOwn(out[field],id)&&(safe.has(id)||field==='marks'&&reviewIds.has(id)))out[field][id]=row;
  }
  return out;
 }
 function dailyMerge(a,b) { const out=structuredClone(a);if(b.last?.time>out.last?.time)out.last=b.last;
  for(const [k,r] of Object.entries(b.days||{})){const o=out.days[k];if(!o){out.days[k]=r;continue;}
   const [later,earlier]=r.time>o.time?[r,o]:[o,r];const choices=later.choices.map((v,i)=>pick(v)?v:earlier.choices[i]??null);
   out.days[k]={...later,choices,graded:later.graded&&choices.every((v,i)=>v===later.choices[i]),best:Math.max(o.best,r.best)};
  }return out;
 }
 const reasons=['어휘 부족','문법 혼동','구문 파악','지문 근거 누락','시간 부족','실수','기타'];
 const intervals=[1,3,7,14,30];
 function nextReview(old,correct,now){const stage=correct?Math.min((old?.stage??-1)+1,4):0;
  return {...old,stage,due:now+intervals[stage]*86400000,time:now};}
 function statistics(qs,records) {
  const map=new Map();for(const q of qs){const key=q.level+' · '+q.category;
   const row=map.get(key)||{key,total:0,graded:0,correct:0,wrong:0};row.total++;
   const a=records.answers[q.id], first=pick(a?.firstChoice)?a.firstChoice:a?.graded?a.choice:null;
   if(pick(first)){row.graded++;row.correct+=Number(first===q.correct);row.wrong+=Number(first!==q.correct);}
   map.set(key,row);
  }return [...map.values()].sort((a,b)=>b.wrong-a.wrong||b.graded-a.graded||a.key.localeCompare(b.key));
 }
 function queue(qs,records,meta,now){return qs.filter(q=>{const a=records.answers[q.id],m=meta[q.id];return m?.due?m.due<=now:(a?.graded&&a.choice!==q.correct)||records.marks[q.id]?.checked;})
  .sort((a,b)=>(meta[a.id]?.due||0)-(meta[b.id]?.due||0));}
 function cleanMeta(raw,ids){const out={};for(const [id,r] of Object.entries(raw||{})){if(!ids.has(id)||!r||typeof r!=='object'||!Number.isFinite(r.time))continue;
  const v={time:r.time};if(reasons.includes(r.reason))v.reason=r.reason;if(['낮음','보통','높음'].includes(r.confidence))v.confidence=r.confidence;
  if(Number.isInteger(r.stage)&&r.stage>=0&&r.stage<=4&&Number.isFinite(r.due)&&r.due>=0){v.stage=r.stage;v.due=r.due;}out[id]=v;
 }return out;}
 return {safeIds,transfer,dailyMerge,nextReview,statistics,queue,cleanMeta,reasons};
})();

const chosenRev=new URLSearchParams(location.search).get('rev');
const V24_DAY='2026-12-24';
const V24_HASH="ffa832304bebb6d6a7d193174c660af6d87b7f0e0df24e82ee068bf50bc22db7";
const V24_EXPECTED=new Set(["N1-vquiz-01", "N1-vquiz-02", "N1-vquiz-03", "N1-vquiz-04", "N1-vquiz-05", "N1-vquiz-06", "N1-vquiz-07", "N1-vquiz-08", "N1-vquiz-09", "N1-vquiz-10", "N1-vquiz-11", "N1-vquiz-12", "N1-vquiz-13", "N1-vquiz-14", "N1-vquiz-15", "N1-vquiz-18", "N1-vquiz-20", "N1-vquiz-21", "N1-vquiz-23", "N1-vquiz-24", "N1-vquiz-26", "N1-vquiz-27", "N1-vquiz-28", "N1-vquiz-29", "N1-vquiz-30", "N1-vquiz-31", "N1-vquiz-32", "N1-vquiz-33", "N1-vquiz-34", "N1-vquiz-35", "N1-vquiz-36", "N1-vquiz-37", "N1-vquiz-38", "N1-gquiz-01", "N1-gquiz-02", "N1-gquiz-04", "N1-gquiz-05", "N1-gquiz-07", "N1-gquiz-08", "N1-gquiz-09", "N1-gquiz-10", "N1-gquiz-11", "N1-gquiz-12", "N1-gquiz-14", "N1-gquiz-15", "N1-gquiz-16", "N1-gquiz-17", "N1-gquiz-18", "N1-gquiz-19", "N1-gquiz-20", "N1-gquiz-21", "N1-gquiz-22", "N1-gquiz-23", "N1-gquiz-24", "N1-gquiz-25", "N1-reading-33", "N1-reading-36", "N1-reading-39", "N1-reading-41", "N1-reading-45", "N1-reading-49", "N1-reading-50", "N2-vquiz-01", "N2-vquiz-02", "N2-vquiz-03", "N2-vquiz-04", "N2-vquiz-05", "N2-vquiz-07", "N2-vquiz-08", "N2-vquiz-09", "N2-vquiz-10", "N2-vquiz-11", "N2-vquiz-12", "N2-vquiz-13", "N2-vquiz-14", "N2-vquiz-15", "N2-vquiz-16", "N2-vquiz-17", "N2-vquiz-18", "N2-vquiz-19", "N2-vquiz-20", "N2-vquiz-21", "N2-vquiz-22", "N2-vquiz-23", "N2-vquiz-24", "N2-vquiz-29", "N2-vquiz-30", "N2-vquiz-32", "N2-vquiz-33", "N2-vquiz-34", "N2-vquiz-35", "N2-vquiz-36", "N2-vquiz-37", "N2-vquiz-38", "N2-vquiz-39", "N2-vquiz-40", "N2-vquiz-41", "N2-vquiz-42", "N2-gquiz-02", "N2-gquiz-03", "N2-gquiz-04", "N2-gquiz-05", "N2-gquiz-06", "N2-gquiz-08", "N2-gquiz-09", "N2-gquiz-10", "N2-gquiz-12", "N2-gquiz-13", "N2-gquiz-14", "N2-gquiz-15", "N2-gquiz-16", "N2-gquiz-17", "N2-gquiz-18", "N2-gquiz-19", "N2-gquiz-20", "N2-gquiz-21", "N2-gquiz-22", "N2-gquiz-23", "N2-gquiz-24", "N2-gquiz-25", "N2-reading-26", "N2-reading-29", "N2-reading-30", "N2-reading-31", "N2-reading-34", "N2-reading-37", "N2-reading-39", "N2-reading-43", "N2-reading-44", "N2-reading-46", "N2-reading-48", "N2-reading-49", "N2-reading-50", "N3-vquiz-01", "N3-vquiz-02", "N3-vquiz-03", "N3-vquiz-04", "N3-vquiz-05", "N3-vquiz-06", "N3-vquiz-07", "N3-vquiz-08", "N3-vquiz-09", "N3-vquiz-10", "N3-vquiz-11", "N3-vquiz-12", "N3-vquiz-13", "N3-vquiz-14", "N3-vquiz-15", "N3-vquiz-16", "N3-vquiz-17", "N3-vquiz-18", "N3-vquiz-19", "N3-vquiz-20", "N3-vquiz-21", "N3-vquiz-22", "N3-vquiz-23", "N3-vquiz-24", "N3-vquiz-25", "N3-vquiz-26", "N3-vquiz-27", "N3-vquiz-28", "N3-vquiz-29", "N3-vquiz-30", "N3-vquiz-31", "N3-vquiz-32", "N3-vquiz-33", "N3-vquiz-35", "N3-vquiz-36", "N3-vquiz-37", "N3-vquiz-40", "N3-gquiz-02", "N3-gquiz-03", "N3-gquiz-04", "N3-gquiz-05", "N3-gquiz-06", "N3-gquiz-07", "N3-gquiz-10", "N3-gquiz-11", "N3-gquiz-13", "N3-gquiz-14", "N3-gquiz-16", "N3-gquiz-17", "N3-gquiz-19", "N3-gquiz-20", "N3-gquiz-21", "N3-gquiz-22", "N3-gquiz-23", "N3-gquiz-24", "N3-gquiz-25", "N3-reading-26", "N3-reading-27", "N3-reading-29", "N3-reading-30", "N3-reading-33", "N3-reading-34", "N3-reading-36", "N3-reading-38", "N3-reading-39", "N3-reading-40", "N3-reading-42", "N3-reading-43", "N3-reading-45", "N3-reading-46", "N3-reading-47", "N3-reading-48", "N3-reading-49", "N3-reading-50"]);
let special24=null,special24R1=null,safe24=new Set(),review24=new Set();
function v24SetEdition(raw,r1){
 special24R1=r1;special24=revisionEntry(raw);
 safe24=new Set([...V24Core.safeIds(r1,special24.study)].filter(id=>V24_EXPECTED.has(id)));
 const b=special24.study, old=new Map([...Object.values(r1.terms),...r1.grammar].map(v=>[v.id,JSON.stringify(v)]));
 review24=new Set([...Object.values(b.terms),...b.grammar].filter(v=>old.get(v.id)===JSON.stringify(v)).map(v=>v.id));
}
function v24RecordR1(){return mergeRecords(readBase(V24_DAY),readBase(V24_DAY+'@r4'));}
function v24RecordR2(){return mergeRecords(readBase(V24_DAY+'@r2legacy'),readBase(V24_DAY+'@r2'));}
function v24DayRecords(day,rev=getRev(day)){const r1=v24RecordR1();return rev==='base'||rev==='r1'||!special24?r1:V24Core.transfer(r1,v24RecordR2(),safe24,review24);}

const interim=new Map(),third=new Map(),revisions=new Map();
const getRev=day=>day===V24_DAY?(chosenRev==='r1'||!special24?'r1':'r2'):['r1','r2','r3','r4'].includes(chosenRev)?chosenRev:'r4';
function preferHistory(){if(bkBox.open)drawBook()}
const activeRev=date=>date===V24_DAY?special24:getRev(date)==='r2'?interim.get(date):getRev(date)==='r3'?third.get(date):revisions.get(date);
const useNew=date=>date===V24_DAY?getRev(date)==='r2'&&!!special24:getRev(date)!=='r1' && revisions.has(date);
const recordId=date=>useNew(date)?date+'@'+getRev(date):date;
const revisionEntry=raw=>({date:raw.date,study:validateStudy(raw),pack:raw.dailyGrammar,carry:raw.r2Carry||{},reused:new Set(raw.fromR2||[]),same3:new Set(raw.fromR3||[]),dailySafe:raw.dailySafe||{},files:{}});
function revBanner(){
 const v24day=dailyMode && !byId('course-panel').hidden?dgDay:study.date;
 if(v24day===V24_DAY){
  const banner=byId('rev-banner'),label=byId('rev-name'),row=label.parentElement;banner.hidden=false;row.replaceChildren(label);
  label.textContent='12월 24일 · '+(getRev(v24day)==='r2'?'R2 개정판':'R1 원본')+' · V2.6';
  if(special24){const a=document.createElement('a'),u=new URL(location.href);u.searchParams.set('date',v24day);u.searchParams.set('rev',getRev(v24day)==='r2'?'r1':'r2');a.href=u.href;a.textContent=getRev(v24day)==='r2'?'R1 원본 및 기록 보기':'R2 개정판 보기';row.append(a);}
  byId('rev-detail').textContent=special24?safe24.size+'개 동일 문항만 기록을 이어받습니다. 변경 문항 및 모의시험 기록은 판별 보존합니다.':'R2 원고 로드 실패 — R1 기록과 원본을 유지합니다.';
  return;
 }

 const day=dailyMode && !byId('course-panel').hidden?dgDay:study.date;
 const banner=byId('rev-banner');banner.hidden=!revisions.has(day);if(banner.hidden)return;
 const label=byId('rev-name'),row=label.parentElement;
 row.replaceChildren(label);
 label.textContent='12월 19~21일　/　'+(getRev(day)==='r4'?'개정판 R4 · 문맥 연습':'이전판 '+getRev(day).toUpperCase());
 for(const rev of ['r4','r3','r2','r1'])if(rev!==getRev(day)){
  const a=document.createElement('a'),u=new URL(location.href);
  a.id='rev-'+rev;u.searchParams.set('rev',rev);u.searchParams.set('date',day);
  u.hash=dailyMode&&!byId('course-panel').hidden?'daily-grammar':'';
  a.href=u.href;a.style.cssText='font-weight:600;color:#146356;padding:5px 0;text-decoration:underline';
  a.textContent=rev==='r4'?'R4로 돌아가기':rev.toUpperCase()+' 기록';row.append(a);
 }
 byId('rev-detail').textContent=(getRev(day)==='r4'?'문제와 보기가 같은 항목은 기존 풀이를 이어 씁니다. 변경된 문제의 예전 답은 각 판에서 확인하세요.':'이전판의 문제와 기록을 표시하고 있습니다.')+' 학습 백업에 모든 판의 기록이 포함됩니다.';
}
function getDateRecords(date,rev=getRev(date)){
 if(date===V24_DAY)return v24DayRecords(date,rev);
 if(rev==="base"||rev==="r1"||!revisions.has(date))return readBase(date);
 const old=readBase(date),same=emptyRecords(),curr=rev==="r2"?interim.get(date):rev==="r3"?third.get(date):revisions.get(date);
 if(!curr)return readBase(date);
 for(const [id,map] of Object.entries(curr.carry)){
  if(old.marks[id])same.marks[id]=old.marks[id];
  if(map.length!==4)continue;
  for(const field of ['answers','retries']){
   const value=old[field][id];if(!value)continue;
   const row={...value};
   for(const name of ['choice','firstChoice'])if(validPick(row[name]))row[name]=map[row[name]];
   same[field][id]=row;
  }
 }
 function readEarlier(suffix,keep){
  const prev=readBase(date+suffix);
  for(const field of ['answers','marks','retries'])for(const [id,value] of Object.entries(prev[field]))if(keep.has(id)||rev==='r3'&&field==='marks'&&curr.carry[id]?.length===0){
   if(!same[field][id]||value.time>=same[field][id].time)same[field][id]=value;
  }
 }
 if(rev==='r3'||rev==='r4')readEarlier('@r2',curr.reused);
 if(rev==='r4')readEarlier('@r3',curr.same3);
 return mergeRecords(same,readBase(date+"@"+rev));
}
function saveDateRecords(date,snapshot){writeBase(recordId(date),snapshot)}
const dailyId=day=>day===V24_DAY?day:useNew(day)?day+(getRev(day)==='r4'?'@r4':'@r2'):day;
function dailyProgress(day){
 const id=dailyId(day),state=baseDaily(id);
 if(day===V24_DAY)return V24Core.dailyMerge(state,baseDaily(day+'@r4'));
 if(id.endsWith('@r4')){
  const old=baseDaily(day+'@r2');
  for(const [k,entry] of Object.entries(old.days)){
   if(state.days[k])continue;
   const allowed=revisions.get(day).dailySafe[k]||[];
   const choices=entry.choices.map((v,i)=>allowed.includes(i)?v:null);
   if(choices.some(validPick))state.days[k]={choices,graded:false,best:-1,time:entry.time};
  }
 }
 return state;
}
function persistDaily(day,state){persistBase(dailyId(day),state)}
const textBank={"N5-01-Q01":{"id":"N5-01-Q01","lv":"N5","k":"문형 선택","s":"A「田中《たなか》さん（　）。」 B「はい、田中《たなか》です。」","ops":["でした","じゃありません","ですか","ませんか"],"a":2,"f":"A「田中《たなか》さんですか。」 B「はい、田中《たなか》です。」","t":"A. 다나카 씨인가요? B. 네, 다나카입니다.","y":"A의 말에 B가 「はい、田中です」라고 답합니다. 대답에서 신원을 확인하므로 A의 「田中さん」 뒤에는 명사문의 공손한 질문인 「ですか」가 맞습니다.","r":["「田中さんでした」는 다나카 씨였다고 과거 사실을 진술합니다. 이 대화에서는 현재 눈앞의 사람을 확인하고 B가 「田中です」라고 답합니다.","「田中さんじゃありません」은 상대가 다나카 씨가 아니라고 단정합니다. 뒤의 「はい、田中です」가 대답으로 이어지려면 앞에서 다나카 씨인지 물어야 합니다.","","동사의 공손한 부정 의문형이며 「行きませんか」처럼 권유할 수도 있습니다. 「田中さん」은 이름을 부르는 명사라 이 어미를 바로 붙여 신원을 묻지 않습니다."],"pg":59},"N5-01-Q02":{"id":"N5-01-Q02","lv":"N5","k":"문장 배열","s":"こちらは＿＿ ★ ＿＿ ＿＿。","ops":["弟《おとうと》","の","私《わたし》","じゃありません"],"a":1,"f":"こちらは私《わたし》の弟《おとうと》じゃありません。","t":"이 사람은 제 남동생이 아닙니다.","y":"私 → の → 弟 → じゃありません 순서로 연결한다. ★는 2번째다. 私の弟라는 명사를 만든 다음 부정 어미 じゃありません으로 끝내요.","r":["3번째 조각이다. 「の」 바로 뒤에 온다.","","1번째 조각이다. 「の」 앞에서 시작한다.","4번째 조각이다. 「弟」 바로 뒤에 온다."],"pg":59},"N5-01-Q03":{"id":"N5-01-Q03","lv":"N5","k":"문맥 연습","s":"案内《あんない》係《がかり》「こちらは事務所《じむしょ》（　）。図書館《としょかん》は向《む》こうです。」 来客《らいきゃく》「あの建物《たてもの》ですか。」 案内《あんない》係《がかり》「はい。隣《となり》の小《ちい》さな建物《たてもの》も図書館《としょかん》です。」","ops":["です","ました","じゃありません","ですか"],"a":0,"f":"案内《あんない》係《がかり》「こちらは事務所《じむしょ》です。図書館《としょかん》は向《む》こうです。」 来客《らいきゃく》「あの建物《たてもの》ですか。」 案内《あんない》係《がかり》「はい。隣《となり》の小《ちい》さな建物《たてもの》も図書館《としょかん》です。」","t":"안내 직원. 이쪽은 사무실입니다. 도서관은 저쪽입니다. 방문객. 저 건물인가요? 안내 직원. 네. 옆에 있는 작은 건물도 도서관입니다.","y":"건물의 용도를 정중히 알려 주는 명사문이에요.","r":["","사무실이라는 명사에 붙일 수 없어요.","안내 직원이 이쪽을 사무실로 소개하는 상황에서 부정이 돼요.","방문객에게 건물 용도를 묻게 돼요."],"pg":59},"N5-02-Q01":{"id":"N5-02-Q01","lv":"N5","k":"문형 선택","s":"公園《こうえん》（　）昼《ひる》ごはんを食《た》べます。","ops":["で","へ","に","を"],"a":0,"f":"公園《こうえん》で昼《ひる》ごはんを食《た》べます。","t":"공원에서 점심을 먹습니다.","y":"먹는 장소가 공원이므로 公園で예요.","r":["","이동하는 방향이에요.","행동이 일어나는 장소를 말할 때 で가 필요해요.","먹는 대상은 뒤의 昼ごはん이에요."],"pg":60},"N5-02-Q02":{"id":"N5-02-Q02","lv":"N5","k":"문장 배열","s":"本《ほん》は＿＿ ＿＿ ★ ＿＿。","ops":["いす","の下《した》","あります","に"],"a":3,"f":"本《ほん》はいすの下《した》にあります。","t":"책은 의자 밑에 있습니다.","y":"いす → の下 → に → あります 순서로 연결한다. ★는 3번째다. いすの下가 하나의 위치이고 あります 앞에서 に로 표시해요.","r":["1번째 조각이다. 「の下」 앞에서 시작한다.","2번째 조각이다. 「いす」 바로 뒤에 온다.","4번째 조각이다. 「に」 바로 뒤에 온다.",""],"pg":60},"N5-02-Q03":{"id":"N5-02-Q03","lv":"N5","k":"문맥 연습","s":"図書館《としょかん》は九時《くじ》から開《あ》いています。入口《いりぐち》の右《みぎ》（　）荷物《にもつ》を置《お》く場所《ばしょ》があります。","ops":["を","へ","で","に"],"a":3,"f":"図書館《としょかん》は九時《くじ》から開《あ》いています。入口《いりぐち》の右《みぎ》に荷物《にもつ》を置《お》く場所《ばしょ》があります。","t":"도서관은 아홉 시부터 문을 엽니다. 입구 오른쪽에 짐을 놓는 곳이 있습니다.","y":"짐을 두는 공간이 어디 있는지 あります로 설명하므로 위치에 に를 붙여요.","r":["장소를 목적어로 삼지 않아요.","가는 방향이 아니에요.","입구 오른쪽에서 하는 행동을 말할 때 쓸 수 있지만 지금은 위치 설명이에요.",""],"pg":60},"N5-03-Q01":{"id":"N5-03-Q01","lv":"N5","k":"문형 선택","s":"昨夜《さくや》は停電《ていでん》で、テレビを一度《いちど》も（　）。","ops":["見《み》ました","見《み》ます","見《み》ませんでした","見《み》ません"],"a":2,"f":"昨夜《さくや》は停電《ていでん》で、テレビを一度《いちど》も見《み》ませんでした。","t":"어젯밤에는 정전으로 TV를 한 번도 보지 않았습니다.","y":"昨夜는 과거 시각이고 一度も는 부정과 짝을 이룹니다. 見ませんでした가 정중한 과거 부정입니다.","r":["봤다는 뜻이에요.","앞으로 보거나 평소에 봐요.","","과거가 아니에요."],"pg":61},"N5-03-Q02":{"id":"N5-03-Q02","lv":"N5","k":"문장 배열","s":"姉《あね》は＿＿ ＿＿ ★ ＿＿です。","ops":["この三冊《さんさつ》","漫画《まんが》が","の中《なか》で","いちばん好《す》き"],"a":1,"f":"姉《あね》はこの三冊《さんさつ》の中《なか》で漫画《まんが》がいちばん好《す》きです。","t":"언니는 이 세 권 중에서 만화를 가장 좋아합니다.","y":"この三冊 → の中で → 漫画が → いちばん好き 순서로 연결한다. ★는 3번째다. の中で로 범위를 닫고, 선호 대상 漫画를 が로 표시해요.","r":["1번째 조각이다. 「の中で」 앞에서 시작한다.","","2번째 조각이다. 「この三冊」 바로 뒤에 온다.","4번째 조각이다. 「漫画が」 바로 뒤에 온다."],"pg":61},"N5-03-Q03":{"id":"N5-03-Q03","lv":"N5","k":"문맥 연습","s":"先週《せんしゅう》は忙《いそが》しかったです。土曜日《どようび》も休《やす》みじゃありませんでした。来週《らいしゅう》の日曜日《にちようび》は時間《じかん》があるので、友達《ともだち》と映画《えいが》を（　）。","ops":["見《み》ます","見《み》ませんでした","見《み》ません","見《み》ました"],"a":0,"f":"先週《せんしゅう》は忙《いそが》しかったです。土曜日《どようび》も休《やす》みじゃありませんでした。来週《らいしゅう》の日曜日《にちようび》は時間《じかん》があるので、友達《ともだち》と映画《えいが》を見《み》ます。","t":"지난주는 바빴어요. 토요일도 쉬는 날이 아니었습니다. 다음 주 일요일은 시간이 있어서 친구와 영화를 볼 겁니다.","y":"来週가 아직 오지 않았고 시간이 생겨 영화를 본다는 흐름이므로 見ます예요.","r":["","과거의 부정이에요.","영화를 보지 않는다는 뜻이에요.","지난 일을 이야기하는 형태예요."],"pg":61},"N5-04-Q01":{"id":"N5-04-Q01","lv":"N5","k":"문형 선택","s":"ノートに漢字《かんじ》を（　）、先生《せんせい》に見《み》せます。","ops":["書《か》いて","書《か》きて","書《か》んで","書《か》って"],"a":0,"f":"ノートに漢字《かんじ》を書《か》いて、先生《せんせい》に見《み》せます。","t":"공책에 한자를 써서 선생님께 보여 드립니다.","y":"먼저 쓰고 나서 보여 주므로 書く의 て형 書いて예요.","r":["","ます 앞부분에 て를 붙여 만들지 않아요.","んで는 む·ぶ·ぬ로 끝나는 동사에 와요.","書く는 일반적인 く→いて예요."],"pg":62},"N5-04-Q02":{"id":"N5-04-Q02","lv":"N5","k":"문장 배열","s":"すみません。＿＿ ＿＿ ★ ＿＿ください。","ops":["名前《なまえ》を","書《か》いて","の下《した》に","この紙《かみ》"],"a":0,"f":"すみません。この紙《かみ》の下《した》に名前《なまえ》を書《か》いてください。","t":"죄송하지만 이 종이 아래에 이름을 써 주세요.","y":"この紙 → の下に → 名前を → 書いて 순서로 연결한다. ★는 3번째다. この紙の下に가 기입 위치이고、名前を가 書いて의 대상이에요.","r":["","4번째 조각이다. 「名前を」 바로 뒤에 온다.","2번째 조각이다. 「この紙」 바로 뒤에 온다.","1번째 조각이다. 「の下に」 앞에서 시작한다."],"pg":62},"N5-04-Q03":{"id":"N5-04-Q03","lv":"N5","k":"문맥 연습","s":"A「今《いま》、どこですか。」 B「駅《えき》でバスを待《ま》って（　）。」 A「分《わ》かりました。着《つ》いたら電話《でんわ》してください。」","ops":["ください","もいいですか","はいけません","います"],"a":3,"f":"A「今《いま》、どこですか。」 B「駅《えき》でバスを待《ま》っています。」 A「分《わ》かりました。着《つ》いたら電話《でんわ》してください。」","t":"A. 지금 어디인가요? B. 역에서 버스를 기다리고 있어요. A. 알겠습니다. 도착하면 전화해 주세요.","y":"지금 버스를 기다리는 중이라는 답이므로 います예요.","r":["A에게 기다리라고 요구하게 돼요.","허가를 묻는 뜻으로 흐름이 바뀌어요.","자기 위치를 답하는 뜻이 안 돼요.",""],"pg":62},"N5-05-Q01":{"id":"N5-05-Q01","lv":"N5","k":"문형 선택","s":"窓《まど》から海《うみ》のむこうを見《み》て。（　）に小《ちい》さい島《しま》があります。","ops":["そこ","あそこ","どこ","ここ"],"a":1,"f":"窓《まど》から海《うみ》のむこうを見《み》て。あそこに小《ちい》さい島《しま》があります。","t":"창문으로 바다 건너편을 봐. 저기에 작은 섬이 있어.","y":"양쪽 모두에서 떨어진 장소를 가리키는 말 · 두 사람이 함께 멀리 보는 곳을 가리켜요.","r":["듣는 사람 쪽 장소. 마주 선 상대 가까이 있는 곳이나 상대가 방금 말한 곳을 받아요.","","알고 싶은 장소. 어느 장소인지 상대가 답해 주기를 바랄 때 써요.","말하는 사람 쪽 장소. 화자가 자기 발밑이나 자기 곁의 자리를 가리킬 때 써요."],"pg":63},"N5-05-Q02":{"id":"N5-05-Q02","lv":"N5","k":"문장 배열","s":"＿＿ ＿＿ ★ ＿＿ですか。","ops":["どこ","写真《しゃしん》を","この","撮《と》ったのは"],"a":3,"f":"この写真《しゃしん》を撮《と》ったのはどこですか。","t":"이 사진을 찍은 곳은 어디인가요?","y":"この → 写真を → 撮ったのは → どこ. 어느 장소인지 상대가 답해 주기를 바랄 때 써요.","r":["4번째, 「撮ったのは」 다음에 온다.","2번째, 「この」 다음, 「撮ったのは」 앞에 온다.","1번째, 「写真を」 앞에 온다.",""],"pg":63},"N5-05-Q03":{"id":"N5-05-Q03","lv":"N5","k":"문맥 연습","s":"「お父《とう》さん、そちらの窓《まど》のそばを見《み》て。（　）にぼうえんきょうがあるよ。」 父《ちち》とぼくはそのぼうえんきょうで遠《とお》くの小《ちい》さい島《しま》を見《み》ました。「夏《なつ》はあそこまで行《い》こう。」","ops":["どこ","あそこ","ここ","そこ"],"a":3,"f":"「お父《とう》さん、そちらの窓《まど》のそばを見《み》て。そこにぼうえんきょうがあるよ。」 父《ちち》とぼくはそのぼうえんきょうで遠《とお》くの小《ちい》さい島《しま》を見《み》ました。「夏《なつ》はあそこまで行《い》こう。」","t":"“아빠, 그쪽 창문 곁을 보세요. 거기에 망원경이 있어요.” 아버지와 나는 그 망원경으로 멀리 있는 작은 섬을 보았습니다. “여름에는 저기까지 가자.”","y":"청자와 가까운 장소를 가리키는 말 · 마주 선 상대 가까이 있는 곳이나 상대가 방금 말한 곳을 받아요.","r":["알고 싶은 장소. 어느 장소인지 상대가 답해 주기를 바랄 때 써요.","두 사람에게서 먼 장소. 두 사람이 함께 멀리 보는 곳을 가리켜요.","말하는 사람 쪽 장소. 화자가 자기 발밑이나 자기 곁의 자리를 가리킬 때 써요.",""],"pg":63},"N5-06-Q01":{"id":"N5-06-Q01","lv":"N5","k":"문형 선택","s":"「お子《こ》さんは今年《ことし》でお（　）ですか。」「五歳《ごさい》です。」","ops":["だれ","いくつ","いくら","いつ"],"a":1,"f":"「お子《こ》さんは今年《ことし》でおいくつですか。」「五歳《ごさい》です。」","t":"“자녀분은 올해 몇 살인가요?” “다섯 살이에요.”","y":"수를 묻는 의문사 · 몇 개인지 묻거나 나이를 물을 때 써요.","r":["사람의 신원. 사람이 누구인지 묻고 이름이나 관계로 답해요.","","가격이나 금액. 물건값이나 내야 할 금액을 답으로 기대해요.","날짜나 때. 언제 일어나는지 물어요. 꼭 시각만 가리키지는 않아요."],"pg":64},"N5-06-Q02":{"id":"N5-06-Q02","lv":"N5","k":"문장 배열","s":"あの＿＿ ＿＿ ＿＿ ★。","ops":["車《くるま》の","中《なか》に","すわっている人《ひと》は","だれですか"],"a":3,"f":"あの車《くるま》の中《なか》にすわっている人《ひと》はだれですか。","t":"저 차 안에 앉아 있는 사람은 누구인가요?","y":"車の → 中に → すわっている人は → だれですか. 사람이 누구인지 묻고 이름이나 관계로 답해요.","r":["1번째, 「中に」 앞에 온다.","2번째, 「車の」 다음, 「すわっている人は」 앞에 온다.","3번째, 「中に」 다음, 「だれですか」 앞에 온다.",""],"pg":64},"N5-06-Q03":{"id":"N5-06-Q03","lv":"N5","k":"문맥 연습","s":"コートの値段《ねだん》がわからなくて、「いくらですか」と店《みせ》の人《ひと》に聞《き》きました。 店《みせ》の人《ひと》は「来週《らいしゅう》から安《やす》くなります」と言《い》いました。「来週《らいしゅう》の（　）からですか。」","ops":["いくら","いくつ","だれ","いつ"],"a":3,"f":"コートの値段《ねだん》がわからなくて、「いくらですか」と店《みせ》の人《ひと》に聞《き》きました。 店《みせ》の人《ひと》は「来週《らいしゅう》から安《やす》くなります」と言《い》いました。「来週《らいしゅう》のいつからですか。」","t":"코트 가격을 몰라서 “얼마인가요?” 하고 가게 직원에게 물었습니다. 직원이 “다음 주부터 싸져요”라고 했습니다. “다음 주 언제부터인가요?”","y":"때를 묻는 의문사 · 언제 일어나는지 물어요. 꼭 시각만 가리키지는 않아요.","r":["가격이나 금액. 물건값이나 내야 할 금액을 답으로 기대해요.","개수나 나이. 몇 개인지 묻거나 나이를 물을 때 써요.","사람의 신원. 사람이 누구인지 묻고 이름이나 관계로 답해요.",""],"pg":64},"N5-07-Q01":{"id":"N5-07-Q01","lv":"N5","k":"문형 선택","s":"かばんのすぐ右にいすが一つ、すぐ左にもいすが一つあります。かばんは右のいすと左のいすの（　）にあります。","ops":["あいだ","うえ","まえ","した"],"a":0,"f":"かばんのすぐ右にいすが一つ、すぐ左にもいすが一つあります。かばんは右のいすと左のいすのあいだにあります。","t":"가방 바로 오른쪽에 의자가 하나, 바로 왼쪽에도 하나 있습니다. 가방은 오른쪽과 왼쪽 의자 사이에 있습니다.","y":"右와 左가 가방의 양옆에 각각 있다. 두 기준 사이의 위치는 AとBのあいだ로 표시한다.","r":["","위에 올려놓은 상황이면 아래에 의자가 있어야 한다","앞뒤가 아니라 좌우로 두 기준점을 주었다","의자가 머리 위에 있는 상황이 아니다"],"pg":65},"N5-07-Q02":{"id":"N5-07-Q02","lv":"N5","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★あります。","ops":["駅《えき》の","本屋《ほんや》と","あの","あいだにポストが"],"a":3,"f":"あの本屋《ほんや》と駅《えき》のあいだにポストがあります。","t":"저 서점과 역 사이에 우체통이 있습니다.","y":"あの → 本屋と → 駅の → あいだにポストが. 두 기준에 끼인 공간을 가리켜요.","r":["3번째, 「本屋と」 다음, 「あいだにポストが」 앞에 온다.","2번째, 「あの」 다음, 「駅の」 앞에 온다.","1번째, 「本屋と」 앞에 온다.",""],"pg":65},"N5-07-Q03":{"id":"N5-07-Q03","lv":"N5","k":"문맥 연습","s":"子犬《こいぬ》をさがして、橋《はし》の（　）をのぞきましたが、水《みず》しか見《み》えませんでした。 声《こえ》のするほうへ行《い》くと、子犬《こいぬ》は母犬《ははいぬ》のすぐとなりにぴったりすわっていました。","ops":["うえ","あいだ","となり","した"],"a":3,"f":"子犬《こいぬ》をさがして、橋《はし》のしたをのぞきましたが、水《みず》しか見《み》えませんでした。 声《こえ》のするほうへ行《い》くと、子犬《こいぬ》は母犬《ははいぬ》のすぐとなりにぴったりすわっていました。","t":"강아지를 찾아 다리 아래를 들여다봤지만 물만 보였습니다. 소리가 나는 쪽으로 가니 강아지는 어미 개 바로 옆에 바싹 붙어 앉아 있었습니다.","y":"명사 + の + した · 무엇의 아래에 있는지를 알려 줘요.","r":["학습 문형의 기본 쓰임은 ‘위쪽’입니다. 위쪽. 기준보다 높은 쪽이나 받침의 윗면을 가리켜요.","학습 문형의 기본 쓰임은 ‘둘 사이’입니다. 둘 사이. 두 기준에 끼인 공간을 가리켜요.","바로 옆. 자리나 건물처럼 나란히 놓인 것의 바로 옆을 말해요.",""],"pg":65},"N5-08-Q01":{"id":"N5-08-Q01","lv":"N5","k":"문형 선택","s":"この部屋《へや》のパソコンは五《ご》（　）ありますが、一台《いちだい》だけ使《つか》えません。","ops":["まい","さつ","ほん","だい"],"a":3,"f":"この部屋《へや》のパソコンは五《ご》だいありますが、一台《いちだい》だけ使《つか》えません。","t":"이 방의 컴퓨터는 다섯 대 있지만 한 대만 사용할 수 없습니다.","y":"수 + 台(だい) · 차, 자전거, 컴퓨터처럼 한 대씩 세는 것에 붙여요.","r":["얇고 납작한 물건의 수. 종이, 사진, 셔츠처럼 납작하게 펼 수 있는 것을 세어요.","묶인 책의 수. 책이나 노트를 한 권씩 세어요. 낱장은 まい로 세어요.","길쭉한 물건의 수. 연필이나 병을 세어요. 수에 따라 いっぽん・さんぼん처럼 발음이 변해요.",""],"pg":66},"N5-08-Q02":{"id":"N5-08-Q02","lv":"N5","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿です。","ops":["四《よん》だい","ならんだタクシーは","店《みせ》の","前《まえ》に"],"a":3,"f":"店《みせ》の前《まえ》にならんだタクシーは四《よん》だいです。","t":"가게 앞에 줄지어 선 택시는 네 대입니다.","y":"店の → 前に → ならんだタクシーは → 四だい. 차, 자전거, 컴퓨터처럼 한 대씩 세는 것에 붙여요.","r":["4번째, 「ならんだタクシーは」 다음에 온다.","3번째, 「前に」 다음, 「四だい」 앞에 온다.","1번째, 「前に」 앞에 온다.",""],"pg":66},"N5-08-Q03":{"id":"N5-08-Q03","lv":"N5","k":"문맥 연습","s":"引《ひ》っこしの日《ひ》、新《あたら》しい家《いえ》の地図《ちず》を二《に》（　）印刷《いんさつ》しました。 荷物《にもつ》を運《はこ》ぶトラックは二《に》だいです。運転手《うんてんしゅ》さんに地図《ちず》を一枚《いちまい》ずつ渡《わた》しました。","ops":["ほん","まい","さつ","だい"],"a":1,"f":"引《ひ》っこしの日《ひ》、新《あたら》しい家《いえ》の地図《ちず》を二《に》まい印刷《いんさつ》しました。 荷物《にもつ》を運《はこ》ぶトラックは二《に》だいです。運転手《うんてんしゅ》さんに地図《ちず》を一枚《いちまい》ずつ渡《わた》しました。","t":"이사하는 날 새 집으로 가는 지도를 두 장 인쇄했습니다. 짐을 옮길 트럭은 두 대입니다. 운전기사분들에게 지도를 한 장씩 드렸습니다.","y":"수 + 枚(まい) · 종이, 사진, 셔츠처럼 납작하게 펼 수 있는 것을 세어요.","r":["길쭉한 물건의 수. 연필이나 병을 세어요. 수에 따라 いっぽん・さんぼん처럼 발음이 변해요.","","묶인 책의 수. 책이나 노트를 한 권씩 세어요. 낱장은 まい로 세어요.","차량이나 기계의 수. 차, 자전거, 컴퓨터처럼 한 대씩 세는 것에 붙여요."],"pg":66},"N5-09-Q01":{"id":"N5-09-Q01","lv":"N5","k":"문형 선택","s":"小《ちい》さいボートには二人《ふたり》（　）乗《の》れます。三人《さんにん》はむりです。","ops":["から","だけ","までに","ごろ"],"a":1,"f":"小《ちい》さいボートには二人《ふたり》だけ乗《の》れます。三人《さんにん》はむりです。","t":"작은 보트에는 두 사람만 탈 수 있습니다. 세 명은 무리입니다.","y":"기간이나 수량 + だけ · 정해진 양만 해당한다고 밝혀요. 막연한 어림이 아니라 그 이상은 아니라는 제한이에요.","r":["일정이 시작되는 때. 그 시점부터 일이 시작되거나 이어진다고 말해요.","","행동을 마칠 기한. 이때 이전이나 바로 그때까지 한 번 끝내는 행동을 말해요.","대략적인 시점. 시계의 어느 때쯤인지 말해요. 걸린 시간의 길이를 묻는 답과 구별해요."],"pg":67},"N5-09-Q02":{"id":"N5-09-Q02","lv":"N5","k":"문장 배열","s":"＿＿ ＿＿ ★ ＿＿返《かえ》してください。","ops":["閉館時刻《へいかんじこく》までに","次《つぎ》の","火曜日《かようび》の","図書館《としょかん》に本《ほん》を"],"a":0,"f":"次《つぎ》の火曜日《かようび》の閉館時刻《へいかんじこく》までに図書館《としょかん》に本《ほん》を返《かえ》してください。","t":"다음 화요일의 폐관 시각까지 도서관에 책을 돌려주세요.","y":"次の → 火曜日の → 閉館時刻までに → 図書館に本を. 이때 이전이나 바로 그때까지 한 번 끝내는 행동을 말해요.","r":["","1번째, 「火曜日の」 앞에 온다.","2번째, 「次の」 다음, 「閉館時刻までに」 앞에 온다.","4번째, 「閉館時刻までに」 다음에 온다."],"pg":67},"N5-09-Q03":{"id":"N5-09-Q03","lv":"N5","k":"문맥 연습","s":"旅行《りょこう》の受付《うけつけ》は月曜日《げつようび》の朝《あさ》（　）です。それより前《まえ》は受《う》けつけません。 行《い》きたい人《ひと》は金曜日《きんようび》の午後《ごご》五時《ごじ》までに申込書《もうしこみしょ》を出《だ》してください。","ops":["だけ","ごろ","までに","から"],"a":3,"f":"旅行《りょこう》の受付《うけつけ》は月曜日《げつようび》の朝《あさ》からです。それより前《まえ》は受《う》けつけません。 行《い》きたい人《ひと》は金曜日《きんようび》の午後《ごご》五時《ごじ》までに申込書《もうしこみしょ》を出《だ》してください。","t":"여행 접수는 월요일 아침부터입니다. 그전에는 접수하지 않습니다. 가고 싶은 사람은 금요일 오후 다섯 시까지 신청서를 내 주세요.","y":"시각·날짜 + から · 그 시점부터 일이 시작되거나 이어진다고 말해요.","r":["기간이나 양의 제한. 정해진 양만 해당한다고 밝혀요. 막연한 어림이 아니라 그 이상은 아니라는 제한이에요.","대략적인 시점. 시계의 어느 때쯤인지 말해요. 걸린 시간의 길이를 묻는 답과 구별해요.","행동을 마칠 기한. 이때 이전이나 바로 그때까지 한 번 끝내는 행동을 말해요.",""],"pg":67},"N5-10-Q01":{"id":"N5-10-Q01","lv":"N5","k":"문형 선택","s":"終点《しゅうてん》で電車《でんしゃ》（　）。車内《しゃない》にかばんをわすれないでください。","ops":["につきます","をとおります","をおります","にのります"],"a":2,"f":"終点《しゅうてん》で電車《でんしゃ》をおります。車内《しゃない》にかばんをわすれないでください。","t":"종점에서 전철에서 내립니다. 차 안에 가방을 두고 내리지 마세요.","y":"탈것 + を + 降ります · 타고 있던 탈것에서 내릴 때 그 탈것에 を를 붙여요.","r":["목적지에 도착. 이동 끝에 어느 장소에 이르는지를 말해요.","경로를 통과. 출발점과 도착점 사이에서 거치는 길이나 장소를 말해요.","","학습 문형의 기본 쓰임은 ‘탈것에 탑승’입니다. 탈것에 탑승. 몸을 싣는 탈것을 に로 표시해요."],"pg":68},"N5-10-Q02":{"id":"N5-10-Q02","lv":"N5","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★とおりますか。","ops":["長《なが》い","中《なか》にある","山《やま》の","トンネルを"],"a":3,"f":"山《やま》の中《なか》にある長《なが》いトンネルをとおりますか。","t":"산속의 긴 터널을 지나나요?","y":"山の → 中にある → 長い → トンネルを. 출발점과 도착점 사이에서 거치는 길이나 장소를 말해요.","r":["3번째, 「中にある」 다음, 「トンネルを」 앞에 온다.","2번째, 「山の」 다음, 「長い」 앞에 온다.","1번째, 「中にある」 앞에 온다.",""],"pg":68},"N5-10-Q03":{"id":"N5-10-Q03","lv":"N5","k":"문맥 연습","s":"朝《あさ》、海《うみ》へ行《い》くには駅前《えきまえ》で青《あお》いバス（　）。入口《いりぐち》は前《まえ》です。 海《うみ》が見《み》えたら、そのバスをおります。バス停《てい》から海《うみ》まではすぐです。","ops":["をおります","につきます","にのります","をとおります"],"a":2,"f":"朝《あさ》、海《うみ》へ行《い》くには駅前《えきまえ》で青《あお》いバスにのります。入口《いりぐち》は前《まえ》です。 海《うみ》が見《み》えたら、そのバスをおります。バス停《てい》から海《うみ》まではすぐです。","t":"아침에 바다에 가려면 역 앞에서 파란 버스를 탑니다. 입구는 앞쪽입니다. 바다가 보이면 그 버스에서 내립니다. 정류장에서 바다까지는 금방입니다.","y":"탈것 + に + 乗ります · 몸을 싣는 탈것을 に로 표시해요.","r":["탈것에서 하차. 타고 있던 탈것에서 내릴 때 그 탈것에 を를 붙여요.","목적지에 도착. 이동 끝에 어느 장소에 이르는지를 말해요.","","경로를 통과. 출발점과 도착점 사이에서 거치는 길이나 장소를 말해요."],"pg":68},"N5-11-Q01":{"id":"N5-11-Q01","lv":"N5","k":"문형 선택","s":"この店《みせ》は（　）夕方《ゆうがた》にパンが安《やす》くなります。ならない日《ひ》もあります。","ops":["あまり","いつも","ぜんぜん","ときどき"],"a":3,"f":"この店《みせ》はときどき夕方《ゆうがた》にパンが安《やす》くなります。ならない日《ひ》もあります。","t":"이 가게는 가끔 저녁에 빵이 싸져요. 그렇지 않은 날도 있어요.","y":"빈도 부사 + 서술어 · 매번은 아니지만 몇 번 행하는 행동에 붙여요.","r":["그다지 자주 하지 않음. 횟수나 정도가 낮음을 부정문과 함께 나타내요.","학습 문형의 기본 쓰임은 ‘매번·늘’입니다. 매번·늘. 대체로 매번 같은 행동을 한다고 말해요.","전혀 하지 않음. 이 단원에서는 행동이 한 번도 없거나 정도가 전혀 없음을 나타내요.",""],"pg":69},"N5-11-Q02":{"id":"N5-11-Q02","lv":"N5","k":"문장 배열","s":"＿＿ ＿＿ ★ ＿＿降《ふ》ります。","ops":["近《ちか》い","ときどき雪《ゆき》が","この町《まち》では","山《やま》に"],"a":2,"f":"山《やま》に近《ちか》いこの町《まち》ではときどき雪《ゆき》が降《ふ》ります。","t":"산에서 가까운 이 마을에서는 가끔 눈이 와요.","y":"山に → 近い → この町では → ときどき雪が. 매번은 아니지만 몇 번 행하는 행동에 붙여요.","r":["2번째, 「山に」 다음, 「この町では」 앞에 온다.","4번째, 「この町では」 다음에 온다.","","1번째, 「近い」 앞에 온다."],"pg":69},"N5-11-Q03":{"id":"N5-11-Q03","lv":"N5","k":"문맥 연습","s":"うちの犬《いぬ》は（　）父《ちち》をむかえに行《い》きます。毎日《まいにち》、玄関《げんかん》で待《ま》ちます。 でも今朝《けさ》は熱《ねつ》があって、父《ちち》が帰《かえ》ってもぜんぜん動《うご》きませんでした。","ops":["ときどき","ぜんぜん","あまり","いつも"],"a":3,"f":"うちの犬《いぬ》はいつも父《ちち》をむかえに行《い》きます。毎日《まいにち》、玄関《げんかん》で待《ま》ちます。 でも今朝《けさ》は熱《ねつ》があって、父《ちち》が帰《かえ》ってもぜんぜん動《うご》きませんでした。","t":"우리 개는 늘 아버지를 마중 나가요. 매일 현관에서 기다려요. 하지만 오늘 아침은 열이 나서 아버지가 돌아오셔도 전혀 움직이지 않았어요.","y":"빈도 부사 + 서술어 · 대체로 매번 같은 행동을 한다고 말해요.","r":["학습 문형의 기본 쓰임은 ‘가끔’입니다. 가끔. 매번은 아니지만 몇 번 행하는 행동에 붙여요.","전혀 하지 않음. 이 단원에서는 행동이 한 번도 없거나 정도가 전혀 없음을 나타내요.","그다지 자주 하지 않음. 횟수나 정도가 낮음을 부정문과 함께 나타내요.",""],"pg":69},"N5-12-Q01":{"id":"N5-12-Q01","lv":"N5","k":"문형 선택","s":"母《はは》はピアノやギター（　）を教《おし》えています。ほかの楽器《がっき》もあります。","ops":["か","や","など","と"],"a":2,"f":"母《はは》はピアノやギターなどを教《おし》えています。ほかの楽器《がっき》もあります。","t":"어머니는 피아노나 기타 등을 가르치세요. 다른 악기도 있어요.","y":"예로 든 마지막 명사 + など · 나열을 닫으며 같은 종류가 더 있음을 나타내요. 다음 예 앞에 넣는 や와 위치가 달라요.","r":["둘 중 하나를 선택. 선택 항목을 연결해요. 뒤의 どちらか나 一つ가 단서예요.","여러 항목 중 예시를 연결. 예시를 둘 이상 이어요. 뒤에 など를 붙여 불완전한 목록임을 밝힐 수 있어요.","","항목을 ‘와/과’로 나열. 목록을 그대로 이어 말해요. ‘둘 다’라는 단서와 잘 맞아요."],"pg":70},"N5-12-Q02":{"id":"N5-12-Q02","lv":"N5","k":"문장 배열","s":"買《か》ったのは、＿＿ ★ ＿＿ ＿＿。","ops":["私《わたし》がさがしていた英語《えいご》の","本《ほん》の二冊《にさつ》です","ほしがっていた日本語《にほんご》の本《ほん》と","姉《あね》が"],"a":2,"f":"買《か》ったのは、姉《あね》がほしがっていた日本語《にほんご》の本《ほん》と私《わたし》がさがしていた英語《えいご》の本《ほん》の二冊《にさつ》です。","t":"산 것은 언니가 갖고 싶어 하던 일본어 책과 제가 찾고 있던 영어 책, 두 권이에요.","y":"姉が → ほしがっていた日本語の本と → 私がさがしていた英語の → 本の二冊です. 목록을 그대로 이어 말해요. ‘둘 다’라는 단서와 잘 맞아요.","r":["3번째, 「ほしがっていた日本語の本と」 다음, 「本の二冊です」 앞에 온다.","4번째, 「私がさがしていた英語の」 다음에 온다.","","1번째, 「ほしがっていた日本語の本と」 앞에 온다."],"pg":70},"N5-12-Q03":{"id":"N5-12-Q03","lv":"N5","k":"문맥 연습","s":"山《やま》へ行《い》く日《ひ》は、水《みず》（　）タオルなど、必要《ひつよう》なものをかばんに入《い》れます。 でも、かばんの外《そと》には地図《ちず》と時計《とけい》の二《ふた》つだけをつけます。","ops":["や","など","と","か"],"a":0,"f":"山《やま》へ行《い》く日《ひ》は、水《みず》やタオルなど、必要《ひつよう》なものをかばんに入《い》れます。 でも、かばんの外《そと》には地図《ちず》と時計《とけい》の二《ふた》つだけをつけます。","t":"산에 가는 날은 물이며 수건 등 필요한 것을 가방에 넣어요. 하지만 가방 바깥에는 지도와 시계 두 가지만 달아요.","y":"명사 A + や + 명사 B · 예시를 둘 이상 이어요. 뒤에 など를 붙여 불완전한 목록임을 밝힐 수 있어요.","r":["","마지막 예 뒤의 ‘등’. 나열을 닫으며 같은 종류가 더 있음을 나타내요. 다음 예 앞에 넣는 や와 위치가 달라요.","항목을 ‘와/과’로 나열. 목록을 그대로 이어 말해요. ‘둘 다’라는 단서와 잘 맞아요.","둘 중 하나를 선택. 선택 항목을 연결해요. 뒤의 どちらか나 一つ가 단서예요."],"pg":70},"N5-13-Q01":{"id":"N5-13-Q01","lv":"N5","k":"문형 선택","s":"土曜日《どようび》があいていたら、いっしょに山《やま》へ歩《ある》き（　）。","ops":["にきました","にいきます","にかえります","にいきませんか"],"a":3,"f":"土曜日《どようび》があいていたら、いっしょに山《やま》へ歩《ある》きにいきませんか。","t":"토요일에 시간이 나면 함께 산으로 걸으러 가지 않을래요?","y":"동사 ます 앞부분 + に行きませんか · 상대와 함께 무언가 하러 가고 싶을 때 부정 의문형으로 권해요.","r":["목적을 가지고 이곳에 옴. 지금의 장소에 온 목적을 말해요. 시점도 과거예요.","목적을 가지고 감. 현재 있는 곳을 떠나 다른 곳에서 무엇을 하는지 말해요.","목적을 가지고 돌아감. 집이나 원래 있던 곳으로 돌아가는 목적을 말해요.",""],"pg":71},"N5-13-Q02":{"id":"N5-13-Q02","lv":"N5","k":"문장 배열","s":"＿＿ ＿＿ ★ ＿＿いきます。","ops":["市場《いちば》へ魚《さかな》を","近《ちか》くの","港《みなと》の","買《か》いに"],"a":0,"f":"港《みなと》の近《ちか》くの市場《いちば》へ魚《さかな》を買《か》いにいきます。","t":"항구 근처 시장으로 생선을 사러 가요.","y":"港の → 近くの → 市場へ魚を → 買いに. 현재 있는 곳을 떠나 다른 곳에서 무엇을 하는지 말해요.","r":["","2번째, 「港の」 다음, 「市場へ魚を」 앞에 온다.","1번째, 「近くの」 앞에 온다.","4번째, 「市場へ魚を」 다음에 온다."],"pg":71},"N5-13-Q03":{"id":"N5-13-Q03","lv":"N5","k":"문맥 연습","s":"「あしたはいっしょに海《うみ》へ泳《およ》ぎにいきませんか」と友《とも》だちをさそいました。 友《とも》だちは「いいですね。では、きょう水着《みずぎ》を買《か》い（　）」と答《こた》えました。","ops":["にいきませんか","にきました","にかえります","にいきます"],"a":3,"f":"「あしたはいっしょに海《うみ》へ泳《およ》ぎにいきませんか」と友《とも》だちをさそいました。 友《とも》だちは「いいですね。では、きょう水着《みずぎ》を買《か》いにいきます」と答《こた》えました。","t":"“내일 같이 바다로 수영하러 가지 않을래?” 하고 친구에게 권했어요. 친구는 “좋아요. 그러면 오늘 수영복을 사러 갈게요”라고 답했어요.","y":"동사 ます 앞부분 + に行きます · 현재 있는 곳을 떠나 다른 곳에서 무엇을 하는지 말해요.","r":["목적이 있는 외출에 초대. 상대와 함께 무언가 하러 가고 싶을 때 부정 의문형으로 권해요.","목적을 가지고 이곳에 옴. 지금의 장소에 온 목적을 말해요. 시점도 과거예요.","목적을 가지고 돌아감. 집이나 원래 있던 곳으로 돌아가는 목적을 말해요.",""],"pg":71},"N5-14-Q01":{"id":"N5-14-Q01","lv":"N5","k":"문형 선택","s":"ぼくはボールを投《な》げるの（　）。前《まえ》にとばず、よく足《あし》に当《あ》たります。","ops":["がへたです","がきらいです","がじょうずです","がすきです"],"a":0,"f":"ぼくはボールを投《な》げるのがへたです。前《まえ》にとばず、よく足《あし》に当《あ》たります。","t":"저는 공 던지기가 서툴러요. 앞으로 날아가지 않고 발에 자주 맞아요.","y":"기술·활동 + が下手です · 자기 능력이나 솜씨가 서투르다고 할 때 써요. 남에게 직접 쓰면 실례일 수 있어요.","r":["","싫어하는 취향. 꺼리거나 마음에 들지 않는 대상을 밝혀요.","능숙한 솜씨. 다른 사람이 어떤 활동을 잘한다고 평가할 때 자연스러워요.","좋아하는 취향. 즐기거나 마음에 드는 대상을 말해요. 솜씨를 평가하는 말은 아니에요."],"pg":72},"N5-14-Q02":{"id":"N5-14-Q02","lv":"N5","k":"문장 배열","s":"＿＿ ＿＿ ★ ＿＿すきです。","ops":["この歌《うた》のCDが","かして","友《とも》だちが","くれた"],"a":3,"f":"友《とも》だちがかしてくれたこの歌《うた》のCDがすきです。","t":"친구가 빌려준 이 노래 CD를 좋아해요.","y":"友だちが → かして → くれた → この歌のCDが. 즐기거나 마음에 드는 대상을 말해요. 솜씨를 평가하는 말은 아니에요.","r":["4번째, 「くれた」 다음에 온다.","2번째, 「友だちが」 다음, 「くれた」 앞에 온다.","1번째, 「かして」 앞에 온다.",""],"pg":72},"N5-14-Q03":{"id":"N5-14-Q03","lv":"N5","k":"문맥 연습","s":"兄《あに》は水《みず》につかるの（　）。プールの水《みず》が冷《つめ》たいからです。 それでも泳《およ》ぐのがじょうずです。一度《いちど》も休《やす》まず、むこうまで泳《およ》げます。","ops":["がすきです","がじょうずです","がきらいです","がへたです"],"a":2,"f":"兄《あに》は水《みず》につかるのがきらいです。プールの水《みず》が冷《つめ》たいからです。 それでも泳《およ》ぐのがじょうずです。一度《いちど》も休《やす》まず、むこうまで泳《およ》げます。","t":"형은 물에 들어가는 걸 싫어해요. 수영장 물이 차갑기 때문이에요. 그래도 수영은 잘해요. 한 번도 쉬지 않고 건너편까지 헤엄칠 수 있어요.","y":"대상 + が嫌いです · 꺼리거나 마음에 들지 않는 대상을 밝혀요.","r":["좋아하는 취향. 즐기거나 마음에 드는 대상을 말해요. 솜씨를 평가하는 말은 아니에요.","능숙한 솜씨. 다른 사람이 어떤 활동을 잘한다고 평가할 때 자연스러워요.","","서투른 솜씨. 자기 능력이나 솜씨가 서투르다고 할 때 써요. 남에게 직접 쓰면 실례일 수 있어요."],"pg":72},"N5-15-Q01":{"id":"N5-15-Q01","lv":"N5","k":"문형 선택","s":"虫《むし》がこわいので、本物《ほんもの》の虫《むし》は（　）。写真《しゃしん》だけでいいです。","ops":["たくありません","たいです","ほしくありません","ほしいです"],"a":2,"f":"虫《むし》がこわいので、本物《ほんもの》の虫《むし》はほしくありません。写真《しゃしん》だけでいいです。","t":"벌레가 무서워서 진짜 벌레는 갖고 싶지 않아요. 사진만으로 충분해요.","y":"명사 + は／がほしくありません · ほしい의 い를 く로 바꾼 뒤 ありません을 붙여 바람을 부정해요.","r":["행동하고 싶지 않음. 행동하려는 마음이 없다고 공손하게 말해요.","행동하고 싶음. 자기가 직접 하고 싶은 행동을 말해요.","","물건을 원함. 물건이나 시간이 있었으면 하는 화자의 바람을 나타내요."],"pg":73},"N5-15-Q02":{"id":"N5-15-Q02","lv":"N5","k":"문장 배열","s":"＿＿ ＿＿ ★ ＿＿ありません。","ops":["子《こ》どもの","ころに","捨《す》てたく","かいた絵《え》は"],"a":3,"f":"子《こ》どものころにかいた絵《え》は捨《す》てたくありません。","t":"어릴 때 그린 그림은 버리고 싶지 않아요.","y":"子どもの → ころに → かいた絵は → 捨てたく. 행동하려는 마음이 없다고 공손하게 말해요.","r":["1번째, 「ころに」 앞에 온다.","2번째, 「子どもの」 다음, 「かいた絵は」 앞에 온다.","4번째, 「かいた絵は」 다음에 온다.",""],"pg":73},"N5-15-Q03":{"id":"N5-15-Q03","lv":"N5","k":"문맥 연습","s":"旅行《りょこう》のおみやげに大《おお》きいぬいぐるみはほしくありません。部屋《へや》が小《ちい》さいのです。 それに、重《おも》い荷物《にもつ》を持《も》って長《なが》く歩《ある》き（　）。小《ちい》さいものにします。","ops":["ほしくありません","ほしいです","たいです","たくありません"],"a":3,"f":"旅行《りょこう》のおみやげに大《おお》きいぬいぐるみはほしくありません。部屋《へや》が小《ちい》さいのです。 それに、重《おも》い荷物《にもつ》を持《も》って長《なが》く歩《ある》きたくありません。小《ちい》さいものにします。","t":"여행 선물로 큰 봉제 인형은 원하지 않아요. 방이 작거든요. 게다가 무거운 짐을 들고 오래 걷고 싶지 않아요. 작은 걸로 할게요.","y":"동사 ます 앞부분 + たくありません · 행동하려는 마음이 없다고 공손하게 말해요.","r":["물건을 원하지 않음. ほしい의 い를 く로 바꾼 뒤 ありません을 붙여 바람을 부정해요.","물건을 원함. 물건이나 시간이 있었으면 하는 화자의 바람을 나타내요.","행동하고 싶음. 자기가 직접 하고 싶은 행동을 말해요.",""],"pg":73},"N5-16-Q01":{"id":"N5-16-Q01","lv":"N5","k":"문형 선택","s":"旅行《りょこう》に持《も》っていく（　）を、テーブルの上《うえ》にならべました。","ops":["ところ","もの","ひと","ひ"],"a":1,"f":"旅行《りょこう》に持《も》っていくものを、テーブルの上《うえ》にならべました。","t":"여행에 가져갈 물건을 탁자 위에 늘어놓았어요.","y":"동사의 보통형 + 物 · 쓰거나 찾거나 만든 물건을 나타내요.","r":["동작 단계의 문형에서는 동사의 기본형·ている형·た형에 따라 직전·진행 중·직후가 달라집니다. 행동과 관련된 장소. 행동이 일어나는 곳을 나타내요. 여기서는 진행 단계라는 뜻으로 쓰지 않아요.","","행동과 관련된 사람. 앞 절이 설명하는 사람이 누구인지 나타내요.","행동과 관련된 날. 행동이 있었거나 있을 날짜를 나타내요."],"pg":74},"N5-16-Q02":{"id":"N5-16-Q02","lv":"N5","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★ですか。","ops":["白《しろ》い袋《ふくろ》の","ものは何《なん》","中《なか》に入《はい》っている","この"],"a":1,"f":"この白《しろ》い袋《ふくろ》の中《なか》に入《はい》っているものは何《なん》ですか。","t":"이 하얀 봉지 안에 들어 있는 물건은 무엇인가요?","y":"この → 白い袋の → 中に入っている → ものは何. 쓰거나 찾거나 만든 물건을 나타내요.","r":["2번째, 「この」 다음, 「中に入っている」 앞에 온다.","","3번째, 「白い袋の」 다음, 「ものは何」 앞에 온다.","1번째, 「白い袋の」 앞에 온다."],"pg":74},"N5-16-Q03":{"id":"N5-16-Q03","lv":"N5","k":"문맥 연습","s":"先週《せんしゅう》、私《わたし》に赤《あか》いかさを貸《か》してくれた（　）をさがしています。名前《なまえ》を知《し》りません。 その人《ひと》と初《はじ》めて会《あ》ったところは、この駅《えき》の入口《いりぐち》です。","ops":["ひ","もの","ひと","ところ"],"a":2,"f":"先週《せんしゅう》、私《わたし》に赤《あか》いかさを貸《か》してくれたひとをさがしています。名前《なまえ》を知《し》りません。 その人《ひと》と初《はじ》めて会《あ》ったところは、この駅《えき》の入口《いりぐち》です。","t":"지난주 제게 빨간 우산을 빌려준 사람을 찾고 있어요. 이름을 몰라요. 그 사람을 처음 만난 곳은 이 역의 입구예요.","y":"동사의 보통형 + 人 · 앞 절이 설명하는 사람이 누구인지 나타내요.","r":["행동과 관련된 날. 행동이 있었거나 있을 날짜를 나타내요.","행동과 관련된 사물. 쓰거나 찾거나 만든 물건을 나타내요.","","동작 단계의 문형에서는 동사의 기본형·ている형·た형에 따라 직전·진행 중·직후가 달라집니다. 행동과 관련된 장소. 행동이 일어나는 곳을 나타내요. 여기서는 진행 단계라는 뜻으로 쓰지 않아요."],"pg":74},"N5-17-Q01":{"id":"N5-17-Q01","lv":"N5","k":"문형 선택","s":"来週《らいしゅう》、よかったら私《わたし》と写真《しゃしん》を撮《と》りに行《い》き（　）。ご都合《つごう》はいかがですか。","ops":["ません","ませんか","ましょう","ましょうか"],"a":1,"f":"来週《らいしゅう》、よかったら私《わたし》と写真《しゃしん》を撮《と》りに行《い》きませんか。ご都合《つごう》はいかがですか。","t":"다음 주 괜찮으시면 저와 사진 찍으러 가지 않으실래요? 시간은 어떠세요?","y":"동사 ます 앞부분 + ませんか · 함께할 만한 일에 상대가 관심 있는지 열어 두고 물어요.","r":["자신의 불참이나 부정. 상대를 초대하지 않고 자기가 하지 않을 일을 공손히 밝혀요.","","함께하자는 결정. 이미 방향이 잡혔을 때 행동을 시작하자고 말해요.","내가 해 드리겠다는 제안. 私が 같은 단서와 함께 상대를 위해 말하는 사람이 할 일을 제안해요."],"pg":75},"N5-17-Q02":{"id":"N5-17-Q02","lv":"N5","k":"문장 배열","s":"あしたの★ ＿＿ ＿＿ ＿＿。","ops":["夕方《ゆうがた》に","駅前《えきまえ》の喫茶店《きっさてん》で","開《あ》く","会《あ》いませんか"],"a":0,"f":"あしたの夕方《ゆうがた》に開《あ》く駅前《えきまえ》の喫茶店《きっさてん》で会《あ》いませんか。","t":"내일 저녁에 문을 여는 역 앞 찻집에서 만나지 않으실래요?","y":"夕方に → 開く → 駅前の喫茶店で → 会いませんか. 함께할 만한 일에 상대가 관심 있는지 열어 두고 물어요.","r":["","3번째, 「開く」 다음, 「会いませんか」 앞에 온다.","2번째, 「夕方に」 다음, 「駅前の喫茶店で」 앞에 온다.","4번째, 「駅前の喫茶店で」 다음에 온다."],"pg":75},"N5-17-Q03":{"id":"N5-17-Q03","lv":"N5","k":"문맥 연습","s":"教室《きょうしつ》が暗《くら》くて先生《せんせい》の字《じ》が見《み》えません。「私《わたし》が電気《でんき》をつけ（　）。」 先生《せんせい》は「ありがとう。これで見《み》えますね。では、みんなで読《よ》みましょう」と言《い》いました。","ops":["ませんか","ましょうか","ましょう","ません"],"a":1,"f":"教室《きょうしつ》が暗《くら》くて先生《せんせい》の字《じ》が見《み》えません。「私《わたし》が電気《でんき》をつけましょうか。」 先生《せんせい》は「ありがとう。これで見《み》えますね。では、みんなで読《よ》みましょう」と言《い》いました。","t":"교실이 어두워 선생님 글씨가 안 보여요. “제가 불을 켤까요?” 선생님이 “고마워요. 이제 보이죠. 그럼 다 같이 읽읍시다”라고 하셨어요.","y":"동사 ます 앞부분 + ましょうか · 私が 같은 단서와 함께 상대를 위해 말하는 사람이 할 일을 제안해요.","r":["상대의 의사를 묻는 초대. 함께할 만한 일에 상대가 관심 있는지 열어 두고 물어요.","","함께하자는 결정. 이미 방향이 잡혔을 때 행동을 시작하자고 말해요.","자신의 불참이나 부정. 상대를 초대하지 않고 자기가 하지 않을 일을 공손히 밝혀요."],"pg":75},"N5-18-Q01":{"id":"N5-18-Q01","lv":"N5","k":"문형 선택","s":"店員《てんいん》さんを呼《よ》（　）、別《べつ》のサイズを見《み》せてもらいました。","ops":["いて","んで","って","いで"],"a":1,"f":"店員《てんいん》さんを呼《よ》んで、別《べつ》のサイズを見《み》せてもらいました。","t":"점원을 불러 다른 사이즈를 보여 달라고 했어요.","y":"む・ぶ・ぬ로 끝나는 1그룹 동사 · 読む・運ぶ처럼 마지막 가나를 んで로 바꿔요.","r":["く에서 いて로. 書く・歩く처럼 く를 いて로 바꿔요. 行く는 예외예요.","","작은 っ를 쓰는 연결. 買う・待つ・取る는 마지막 가나 대신 って를 붙여요. 行く도 이 꼴이에요.","ぐ에서 いで로. 泳ぐ・急ぐ처럼 ぐ를 いで로 바꾸어 で의 탁음을 유지해요."],"pg":76},"N5-18-Q02":{"id":"N5-18-Q02","lv":"N5","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★ました。","ops":["あげ","妹《いもうと》の","お話《はなし》を読《よ》んで","好《す》きな"],"a":0,"f":"妹《いもうと》の好《す》きなお話《はなし》を読《よ》んであげました。","t":"여동생이 좋아하는 이야기를 읽어 줬어요.","y":"妹の → 好きな → お話を読んで → あげ. 読む・運ぶ처럼 마지막 가나를 んで로 바꿔요.","r":["","1번째, 「好きな」 앞에 온다.","3번째, 「好きな」 다음, 「あげ」 앞에 온다.","2번째, 「妹の」 다음, 「お話を読んで」 앞에 온다."],"pg":76},"N5-18-Q03":{"id":"N5-18-Q03","lv":"N5","k":"문맥 연습","s":"遠足《えんそく》のお知《し》らせをよく読《よ》（　）ください。持《も》ち物《もの》が書《か》いてあります。 水着《みずぎ》もいります。川《かわ》で泳《およ》いでから、学校《がっこう》に戻《もど》ります。","ops":["いで","って","んで","いて"],"a":2,"f":"遠足《えんそく》のお知《し》らせをよく読《よ》んでください。持《も》ち物《もの》が書《か》いてあります。 水着《みずぎ》もいります。川《かわ》で泳《およ》いでから、学校《がっこう》に戻《もど》ります。","t":"소풍 안내문을 잘 읽어 주세요. 준비물이 적혀 있어요. 수영복도 필요해요. 강에서 헤엄친 뒤 학교로 돌아와요.","y":"む・ぶ・ぬ로 끝나는 1그룹 동사 · 読む・運ぶ처럼 마지막 가나를 んで로 바꿔요.","r":["ぐ에서 いで로. 泳ぐ・急ぐ처럼 ぐ를 いで로 바꾸어 で의 탁음을 유지해요.","작은 っ를 쓰는 연결. 買う・待つ・取る는 마지막 가나 대신 って를 붙여요. 行く도 이 꼴이에요.","","く에서 いて로. 書く・歩く처럼 く를 いて로 바꿔요. 行く는 예외예요."],"pg":76},"N5-19-Q01":{"id":"N5-19-Q01","lv":"N5","k":"문형 선택","s":"テストのときは、となりの人《ひと》に答《こた》えを聞《き》（　）でください。","ops":["さない","かない","わない","まない"],"a":1,"f":"テストのときは、となりの人《ひと》に答《こた》えを聞《き》かないでください。","t":"시험 때는 옆 사람에게 답을 묻지 마세요.","y":"く로 끝나는 동사의 く → かない · 書く・聞く・歩く의 끝의 く를 か로 바꾼 뒤 ない를 붙여요.","r":["す로 끝나는 동사의 부정. 話す・貸す처럼 끝이 す이면 さない로 바꿔요.","","う로 끝나는 동사의 부정. 買う・使う의 끝은 あない가 아니라 わない예요.","む로 끝나는 동사의 부정. 読む・飲む처럼 끝이 む인 동사는 まない를 써요."],"pg":77},"N5-19-Q02":{"id":"N5-19-Q02","lv":"N5","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★あります。","ops":["韓国語《かんこくご》を使《つか》わない","日本語《にほんご》の","授業《じゅぎょう》では","日《ひ》が"],"a":3,"f":"日本語《にほんご》の授業《じゅぎょう》では韓国語《かんこくご》を使《つか》わない日《ひ》があります。","t":"일본어 수업 때 한국어를 쓰지 않는 날이 있어요.","y":"日本語の → 授業では → 韓国語を使わない → 日が. 買う・使う의 끝은 あない가 아니라 わない예요.","r":["3번째, 「授業では」 다음, 「日が」 앞에 온다.","1번째, 「授業では」 앞에 온다.","2번째, 「日本語の」 다음, 「韓国語を使わない」 앞에 온다.",""],"pg":77},"N5-19-Q03":{"id":"N5-19-Q03","lv":"N5","k":"문맥 연습","s":"母《はは》へのプレゼントの話《はなし》は、まだ母《はは》には言《い》（　）。ひみつだよ。 弟《おとうと》に箱《はこ》の中身《なかみ》を聞《き》かれても、くわしいことは話《はな》さない。","ops":["さない","わない","かない","まない"],"a":1,"f":"母《はは》へのプレゼントの話《はなし》は、まだ母《はは》には言《い》わない。ひみつだよ。 弟《おとうと》に箱《はこ》の中身《なかみ》を聞《き》かれても、くわしいことは話《はな》さない。","t":"어머니께 드릴 선물 이야기는 아직 어머니께 하지 않아. 비밀이야. 남동생이 상자 내용물을 물어봐도 자세한 얘기는 하지 않아.","y":"う로 끝나는 동사의 う → わない · 買う・使う의 끝은 あない가 아니라 わない예요.","r":["す로 끝나는 동사의 부정. 話す・貸す처럼 끝이 す이면 さない로 바꿔요.","","く로 끝나는 동사의 부정. 書く・聞く・歩く의 끝의 く를 か로 바꾼 뒤 ない를 붙여요.","む로 끝나는 동사의 부정. 読む・飲む처럼 끝이 む인 동사는 まない를 써요."],"pg":77},"N5-20-Q01":{"id":"N5-20-Q01","lv":"N5","k":"문형 선택","s":"試験中《しけんちゅう》はこのドアを開《あ》け（　）。静《しず》かにしてください。","ops":["なければなりません","てもいいです","てはいけません","なくてもいいです"],"a":2,"f":"試験中《しけんちゅう》はこのドアを開《あ》けてはいけません。静《しず》かにしてください。","t":"시험 중에는 이 문을 열면 안 돼요. 조용히 해 주세요.","y":"동사의 て형 + はいけません · 그 행동을 하지 말라는 규칙을 밝혀요. て형이 で로 끝나는 동사라면 ではいけません이 돼요.","r":["반드시 해야 하는 의무. 사정이나 규칙 때문에 해야 하는 행동을 말해요.","해도 되는 허가. 해당 행동을 해도 괜찮다는 뜻이에요. 이 단원에서는 て 바로 앞까지 문제에 보여 줘요.","","생략할 수 있는 일. 그 행동을 하지 않아도 괜찮다는 뜻이에요. 해서는 안 된다는 뜻은 없어요."],"pg":78},"N5-20-Q02":{"id":"N5-20-Q02","lv":"N5","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿いいです。","ops":["意味《いみ》が","わからなければ、先生《せんせい》に","聞《き》いても","辞書《じしょ》の"],"a":0,"f":"辞書《じしょ》の意味《いみ》がわからなければ、先生《せんせい》に聞《き》いてもいいです。","t":"사전의 뜻풀이가 이해되지 않으면 선생님께 여쭤봐도 돼요.","y":"辞書の → 意味が → わからなければ、先生に → 聞いても. 해당 행동을 해도 괜찮다는 뜻이에요. 이 단원에서는 て 바로 앞까지 문제에 보여 줘요.","r":["","3번째, 「意味が」 다음, 「聞いても」 앞에 온다.","4번째, 「わからなければ、先生に」 다음에 온다.","1번째, 「意味が」 앞에 온다."],"pg":78},"N5-20-Q03":{"id":"N5-20-Q03","lv":"N5","k":"문맥 연습","s":"動物園《どうぶつえん》のきまりです。動物《どうぶつ》に自分《じぶん》の食《た》べ物《もの》をあげてはいけません。おなかをこわすことがあるからです。 動物《どうぶつ》の写真《しゃしん》は、フラッシュを使《つか》わなければ撮《と》っ（　）。","ops":["なくてもいいです","てもいいです","てはいけません","なければなりません"],"a":1,"f":"動物園《どうぶつえん》のきまりです。動物《どうぶつ》に自分《じぶん》の食《た》べ物《もの》をあげてはいけません。おなかをこわすことがあるからです。 動物《どうぶつ》の写真《しゃしん》は、フラッシュを使《つか》わなければ撮《と》ってもいいです。","t":"동물원 규칙이에요. 동물에게 자기 음식을 주면 안 돼요. 배탈이 날 수 있기 때문이에요. 동물 사진은 플래시를 사용하지 않으면 찍어도 돼요.","y":"동사의 て형 + もいいです · 해당 행동을 해도 괜찮다는 뜻이에요. 이 단원에서는 て 바로 앞까지 문제에 보여 줘요.","r":["생략할 수 있는 일. 그 행동을 하지 않아도 괜찮다는 뜻이에요. 해서는 안 된다는 뜻은 없어요.","","하면 안 되는 금지. 그 행동을 하지 말라는 규칙을 밝혀요. て형이 で로 끝나는 동사라면 ではいけません이 돼요.","반드시 해야 하는 의무. 사정이나 규칙 때문에 해야 하는 행동을 말해요."],"pg":78},"N5-21-Q01":{"id":"N5-21-Q01","lv":"N5","k":"문형 선택","s":"お金《かね》を入《い》れ（　）、ほしい飲《の》み物《もの》のボタンを押《お》してください。","ops":["てから","ながら","まえに","あとで"],"a":0,"f":"お金《かね》を入《い》れてから、ほしい飲《の》み物《もの》のボタンを押《お》してください。","t":"돈을 넣고 나서 원하는 음료의 버튼을 눌러 주세요.","y":"동사의 て형 + から · 앞 행동을 마치는 것이 뒤 행동에 앞서야 한다는 순서를 밝혀요. 여기서는 て 앞까지를 문제에 제시해요.","r":["","동시 동작 용법에서는 동사의 ます 어간으로 연결합니다. 한 사람의 동시 행동. 같은 사람이 한 행동을 하면서 또 다른 행동을 이어 가요.","먼저 할 일. 앞에서 말한 동작이 아직 일어나기 전에 뒤의 행동을 해요.","끝난 일의 이후. 먼저 끝난 앞 동작 다음에 뒤 동작이 일어나요."],"pg":79},"N5-21-Q02":{"id":"N5-21-Q02","lv":"N5","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿書《か》きます。","ops":["名前《なまえ》を","赤《あか》い","テープを","はってから"],"a":2,"f":"赤《あか》いテープをはってから名前《なまえ》を書《か》きます。","t":"빨간 테이프를 붙이고 나서 이름을 써요.","y":"赤い → テープを → はってから → 名前を. 앞 행동을 마치는 것이 뒤 행동에 앞서야 한다는 순서를 밝혀요. 여기서는 て 앞까지를 문제에 제시해요.","r":["4번째, 「はってから」 다음에 온다.","1번째, 「テープを」 앞에 온다.","","3번째, 「テープを」 다음, 「名前を」 앞에 온다."],"pg":79},"N5-21-Q03":{"id":"N5-21-Q03","lv":"N5","k":"문맥 연습","s":"弟《おとうと》は小学校《しょうがっこう》へ行《い》く（　）、かばんに水筒《すいとう》を入《い》れました。 家《いえ》を出《で》ると、途中《とちゅう》で会《あ》った友《とも》だちと話《はな》しながら学校《がっこう》まで歩《ある》きました。","ops":["ながら","てから","まえに","あとで"],"a":2,"f":"弟《おとうと》は小学校《しょうがっこう》へ行《い》くまえに、かばんに水筒《すいとう》を入《い》れました。 家《いえ》を出《で》ると、途中《とちゅう》で会《あ》った友《とも》だちと話《はな》しながら学校《がっこう》まで歩《ある》きました。","t":"남동생은 초등학교에 가기 전에 가방에 물통을 넣었어요. 집을 나서자 길에서 만난 친구와 이야기하면서 학교까지 걸어갔어요.","y":"동사 사전형 또는 명사 + の + 前に · 앞에서 말한 동작이 아직 일어나기 전에 뒤의 행동을 해요.","r":["동시 동작 용법에서는 동사의 ます 어간으로 연결합니다. 한 사람의 동시 행동. 같은 사람이 한 행동을 하면서 또 다른 행동을 이어 가요.","앞 행동을 마친 다음 단계. 앞 행동을 마치는 것이 뒤 행동에 앞서야 한다는 순서를 밝혀요. 여기서는 て 앞까지를 문제에 제시해요.","","끝난 일의 이후. 먼저 끝난 앞 동작 다음에 뒤 동작이 일어나요."],"pg":79},"N5-22-Q01":{"id":"N5-22-Q01","lv":"N5","k":"문형 선택","s":"「どうしてこのくつを選《えら》びましたか。」「いちばん歩《ある》きやすい（　）。」","ops":["でも","だから","それから","からです"],"a":3,"f":"「どうしてこのくつを選《えら》びましたか。」「いちばん歩《ある》きやすいからです。」","t":"“왜 이 신발을 골랐나요?” “가장 걷기 편하기 때문이에요.”","y":"보통형 절 + からです · 왜 그런지 묻는 질문에 직접 이유를 댈 때 써요.","r":["기대와 다른 사실. 앞에서 보통 예상되는 일과 다른 사실로 넘어가요.","이유에서 나오는 결과. 앞의 사실 때문에 뒤의 선택이나 결과가 생겼음을 밝혀요.","잇따르는 다음 일. 시간상 먼저 한 일 다음에 한 일을 덧붙여요.",""],"pg":80},"N5-22-Q02":{"id":"N5-22-Q02","lv":"N5","k":"문장 배열","s":"＿＿ ＿＿ ★ ＿＿引《ひ》き返《かえ》します。","ops":["橋《はし》が","ために通《とお》れません。","だから、","大雨《おおあめ》の"],"a":1,"f":"橋《はし》が大雨《おおあめ》のために通《とお》れません。だから、引《ひ》き返《かえ》します。","t":"폭우로 다리를 건널 수 없어요. 그래서 되돌아가요.","y":"橋が → 大雨の → ために通れません。 → だから、. 앞의 사실 때문에 뒤의 선택이나 결과가 생겼음을 밝혀요.","r":["1번째, 「大雨の」 앞에 온다.","","4번째, 「ために通れません。」 다음에 온다.","2번째, 「橋が」 다음, 「ために通れません。」 앞에 온다."],"pg":80},"N5-22-Q03":{"id":"N5-22-Q03","lv":"N5","k":"문맥 연습","s":"「どうして自転車《じてんしゃ》を押《お》しているんですか。」「タイヤに空気《くうき》がないからです。」 このままでは家《いえ》まで乗《の》れません。（　）、近《ちか》くの店《みせ》に持《も》っていきます。","ops":["からです","それから","だから","でも"],"a":2,"f":"「どうして自転車《じてんしゃ》を押《お》しているんですか。」「タイヤに空気《くうき》がないからです。」 このままでは家《いえ》まで乗《の》れません。だから、近《ちか》くの店《みせ》に持《も》っていきます。","t":"“왜 자전거를 끌고 있어요?” “타이어에 바람이 없기 때문이에요.” 이대로는 집까지 타고 갈 수 없어요. 그래서 가까운 가게로 가져가요.","y":"이유를 말한 문장 뒤 + だから · 앞의 사실 때문에 뒤의 선택이나 결과가 생겼음을 밝혀요.","r":["이유를 답하는 문장 끝. 왜 그런지 묻는 질문에 직접 이유를 댈 때 써요.","잇따르는 다음 일. 시간상 먼저 한 일 다음에 한 일을 덧붙여요.","","기대와 다른 사실. 앞에서 보통 예상되는 일과 다른 사실로 넘어가요."],"pg":80},"N5-23-Q01":{"id":"N5-23-Q01","lv":"N5","k":"문형 선택","s":"店員《てんいん》さんは、お客《きゃく》さん（　）色《いろ》のシャツを着《き》ていました。どちらも青《あお》でした。","ops":["とちがう","より","のほうが","とおなじ"],"a":3,"f":"店員《てんいん》さんは、お客《きゃく》さんとおなじ色《いろ》のシャツを着《き》ていました。どちらも青《あお》でした。","t":"직원은 손님과 같은 색 셔츠를 입고 있었어요. 둘 다 파란색이었어요.","y":"비교 대상 명사 + と同じ · 색, 크기, 값 등이 일치한다고 말해요.","r":["서로 다른 성질. 비교하는 면에서 일치하지 않는다고 말해요. 어느 쪽이 더 큰지는 알려 주지 않아요.","무엇보다라는 기준. 크고 작음이나 빠르고 느림을 비교할 때 기준 대상을 표시해요.","더 그러한 쪽. 둘 중 어느 쪽의 성질이 더 강한지 가리켜요.",""],"pg":81},"N5-23-Q02":{"id":"N5-23-Q02","lv":"N5","k":"문장 배열","s":"★ ＿＿ ＿＿ ＿＿安《やす》いです。","ops":["いた黒《くろ》い","父《ちち》が昔《むかし》","使《つか》って","カメラのほうが"],"a":1,"f":"父《ちち》が昔《むかし》使《つか》っていた黒《くろ》いカメラのほうが安《やす》いです。","t":"아버지가 옛날에 쓰시던 검은 카메라 쪽이 더 싸요.","y":"父が昔 → 使って → いた黒い → カメラのほうが. 둘 중 어느 쪽의 성질이 더 강한지 가리켜요.","r":["3번째, 「使って」 다음, 「カメラのほうが」 앞에 온다.","","2번째, 「父が昔」 다음, 「いた黒い」 앞에 온다.","4번째, 「いた黒い」 다음에 온다."],"pg":81},"N5-23-Q03":{"id":"N5-23-Q03","lv":"N5","k":"문맥 연습","s":"クラスでとなりにすわる人《ひと》は、私《わたし》（　）赤《あか》いノートを使《つか》っています。見《み》ただけではわかりません。 そこで私《わたくし》はその人《ひと》とちがう色《いろ》のシールをはりました。私《わたし》は白《しろ》、その人《ひと》は青《あお》です。","ops":["とちがう","とおなじ","のほうが","より"],"a":1,"f":"クラスでとなりにすわる人《ひと》は、私《わたし》とおなじ赤《あか》いノートを使《つか》っています。見《み》ただけではわかりません。 そこで私《わたくし》はその人《ひと》とちがう色《いろ》のシールをはりました。私《わたし》は白《しろ》、その人《ひと》は青《あお》です。","t":"같은 반에서 제 옆에 앉는 사람은 저와 똑같은 빨간 공책을 써요. 보기만 해서는 구분이 안 돼요. 그래서 저는 그 사람과 다른 색의 스티커를 붙였어요. 저는 하얀색, 그 사람은 파란색이에요.","y":"비교 대상 명사 + と同じ · 색, 크기, 값 등이 일치한다고 말해요.","r":["서로 다른 성질. 비교하는 면에서 일치하지 않는다고 말해요. 어느 쪽이 더 큰지는 알려 주지 않아요.","","더 그러한 쪽. 둘 중 어느 쪽의 성질이 더 강한지 가리켜요.","무엇보다라는 기준. 크고 작음이나 빠르고 느림을 비교할 때 기준 대상을 표시해요."],"pg":81},"N5-24-Q01":{"id":"N5-24-Q01","lv":"N5","k":"문형 선택","s":"クラスで（　）遠《とお》くから来《く》るのはユナさんです。ほかの人《ひと》はみんな近《ちか》いです。","ops":["いちばん","二《に》番《ばん》目《め》に","どれ","どちら"],"a":0,"f":"クラスでいちばん遠《とお》くから来《く》るのはユナさんです。ほかの人《ひと》はみんな近《ちか》いです。","t":"반에서 가장 멀리서 오는 사람은 유나 씨예요. 다른 사람들은 모두 더 가까워요.","y":"범위 + で + いちばん + 성질 · 정해진 범위에서 첫째가는 대상을 말해요.","r":["","두 번째 순위. 가장 높은 것의 바로 다음 순위예요. にばんめに라고 읽어요.","여럿 중 어느 것. 눈앞의 선택지가 서너 개 이상일 때 그중 무엇인지 물어요.","두 선택지 중 어느 쪽. 두 가지를 비교할 때 어느 쪽인지 물어요."],"pg":82},"N5-24-Q02":{"id":"N5-24-Q02","lv":"N5","k":"문장 배열","s":"この＿＿ ★ ＿＿ ＿＿。","ops":["いる七枚《ななまい》のうち","入《はい》って","どれがあなたのですか","箱《はこ》に"],"a":1,"f":"この箱《はこ》に入《はい》っている七枚《ななまい》のうちどれがあなたのですか。","t":"이 상자에 들어 있는 일곱 장 중 어느 것이 당신 건가요?","y":"箱に → 入って → いる七枚のうち → どれがあなたのですか. 눈앞의 선택지가 서너 개 이상일 때 그중 무엇인지 물어요.","r":["3번째, 「入って」 다음, 「どれがあなたのですか」 앞에 온다.","","4번째, 「いる七枚のうち」 다음에 온다.","1번째, 「入って」 앞에 온다."],"pg":82},"N5-24-Q03":{"id":"N5-24-Q03","lv":"N5","k":"문맥 연습","s":"パンの大会《たいかい》で、白《しろ》いパンが（　）おいしいと言《い》われ、金《きん》のメダルをもらいました。 その次《つぎ》に選《えら》ばれたのは黒《くろ》いパンでした。黒《くろ》いパンは二《に》番《ばん》目《め》においしいという結果《けっか》です。","ops":["いちばん","どれ","どちら","二《に》番《ばん》目《め》に"],"a":0,"f":"パンの大会《たいかい》で、白《しろ》いパンがいちばんおいしいと言《い》われ、金《きん》のメダルをもらいました。 その次《つぎ》に選《えら》ばれたのは黒《くろ》いパンでした。黒《くろ》いパンは二《に》番《ばん》目《め》においしいという結果《けっか》です。","t":"빵 대회에서 하얀 빵이 가장 맛있다는 평가를 받아 금메달을 받았어요. 그다음에 선정된 것은 검은 빵이었어요. 검은 빵이 두 번째로 맛있다는 결과예요.","y":"범위 + で + いちばん + 성질 · 정해진 범위에서 첫째가는 대상을 말해요.","r":["","여럿 중 어느 것. 눈앞의 선택지가 서너 개 이상일 때 그중 무엇인지 물어요.","두 선택지 중 어느 쪽. 두 가지를 비교할 때 어느 쪽인지 물어요.","두 번째 순위. 가장 높은 것의 바로 다음 순위예요. にばんめに라고 읽어요."],"pg":82},"N5-25-Q01":{"id":"N5-25-Q01","lv":"N5","k":"문형 선택","s":"走《はし》る速《はや》（　）をくらべて、どちらが先《さき》に着《つ》くか考《かんが》えました。","ops":["で","くて","さ","に"],"a":2,"f":"走《はし》る速《はや》さをくらべて、どちらが先《さき》に着《つ》くか考《かんが》えました。","t":"달리는 속도를 비교해서 누가 먼저 도착할지 생각했어요.","y":"い형용사의 い → さ · 大きい는 大きさ(크기), 高い는 高さ(높이)가 돼요. 뒤에 を・が 등을 붙여 측정하거나 비교할 수 있어요.","r":["な형용사의 특징을 연결. きれいで静か처럼 특징을 이어요. 장소나 수단을 나타내는 조사 で와 구별해요.","い형용사의 특징을 연결. 広くて明るい처럼 앞 성질과 다음 성질을 이어요. いい는 よくて예요.","","な형용사로 동작의 방식을 수식. 静かに話す처럼 ‘어떤 상태로’ 행동하는지 말해요."],"pg":83},"N5-25-Q02":{"id":"N5-25-Q02","lv":"N5","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★です。","ops":["あたたかい","マフラーは長《なが》くて","妹《いもうと》の","新《あたら》しい"],"a":0,"f":"妹《いもうと》の新《あたら》しいマフラーは長《なが》くてあたたかいです。","t":"여동생의 새 목도리는 길고 따뜻해요.","y":"妹の → 新しい → マフラーは長くて → あたたかい. 広くて明るい처럼 앞 성질과 다음 성질을 이어요. いい는 よくて예요.","r":["","3번째, 「新しい」 다음, 「あたたかい」 앞에 온다.","1번째, 「新しい」 앞에 온다.","2번째, 「妹の」 다음, 「マフラーは長くて」 앞에 온다."],"pg":83},"N5-25-Q03":{"id":"N5-25-Q03","lv":"N5","k":"문맥 연습","s":"写真《しゃしん》の文字《もじ》が小《ちい》さくて読《よ》めません。字《じ》の大《おお》き（　）を変《か》えましょう。 あとでほかの人《ひと》に見《み》せますから、写真《しゃしん》はきれいに印刷《いんさつ》してください。","ops":["さ","に","で","くて"],"a":0,"f":"写真《しゃしん》の文字《もじ》が小《ちい》さくて読《よ》めません。字《じ》の大《おお》きさを変《か》えましょう。 あとでほかの人《ひと》に見《み》せますから、写真《しゃしん》はきれいに印刷《いんさつ》してください。","t":"사진의 글씨가 작아서 읽을 수 없어요. 글씨 크기를 바꿔요. 나중에 다른 사람에게 보여 줄 거니까 사진은 깨끗하게 인쇄해 주세요.","y":"い형용사의 い → さ · 大きい는 大きさ(크기), 高い는 高さ(높이)가 돼요. 뒤에 を・が 등을 붙여 측정하거나 비교할 수 있어요.","r":["","な형용사로 동작의 방식을 수식. 静かに話す처럼 ‘어떤 상태로’ 행동하는지 말해요.","な형용사의 특징을 연결. きれいで静か처럼 특징을 이어요. 장소나 수단을 나타내는 조사 で와 구별해요.","い형용사의 특징을 연결. 広くて明るい처럼 앞 성질과 다음 성질을 이어요. いい는 よくて예요."],"pg":83},"N5-26-Q01":{"id":"N5-26-Q01","lv":"N5","k":"문형 선택","s":"カレーが辛《から》すぎたので、はちみつを少《すこ》し入《い》れて甘《あま》（　）。","ops":["にしました","くしました","くなりました","になりました"],"a":1,"f":"カレーが辛《から》すぎたので、はちみつを少《すこ》し入《い》れて甘《あま》くしました。","t":"카레가 너무 매워서 꿀을 조금 넣어 달게 했어요.","y":"い형용사의 い → く + しました · 音を小さくする처럼 사람이 대상을 조절하여 바꾼 결과를 말해요.","r":["사람이 정하거나 상태를 바꿈. 部屋をきれいにする로 상태를 만들거나 お茶にする로 선택할 수 있어요.","","い형용사로 나타낸 상태 변화. 寒い가 寒くなる처럼 바뀌어요. 보통 변한 대상을 が로 나타내요.","신분·상태가 달라짐. 学生になる・静かになる처럼 새로운 신분이나 상태에 이르렀음을 말해요."],"pg":84},"N5-26-Q02":{"id":"N5-26-Q02","lv":"N5","k":"문장 배열","s":"姉《あね》は＿＿ ＿＿ ★ ＿＿。","ops":["子《こ》どものころから","ずっとあこがれて","いた町《まち》の","先生《せんせい》になりました"],"a":2,"f":"姉《あね》は子《こ》どものころからずっとあこがれていた町《まち》の先生《せんせい》になりました。","t":"언니는 어릴 때부터 쭉 동경하던 마을 선생님이 되었어요.","y":"子どものころから → ずっとあこがれて → いた町の → 先生になりました. 学生になる・静かになる처럼 새로운 신분이나 상태에 이르렀음을 말해요.","r":["1번째, 「ずっとあこがれて」 앞에 온다.","2번째, 「子どものころから」 다음, 「いた町の」 앞에 온다.","","4번째, 「いた町の」 다음에 온다."],"pg":84},"N5-26-Q03":{"id":"N5-26-Q03","lv":"N5","k":"문맥 연습","s":"五時《ごじ》になると作業《さぎょう》が終《お》わって、工場《こうじょう》は静《しず》かになりました。 窓《まど》から入《はい》る夕日《ゆうひ》がまぶしかったので、私《わたし》がカーテンを閉《し》め、部屋《へや》を暗《くら》（　）。","ops":["にしました","くなりました","くしました","になりました"],"a":2,"f":"五時《ごじ》になると作業《さぎょう》が終《お》わって、工場《こうじょう》は静《しず》かになりました。 窓《まど》から入《はい》る夕日《ゆうひ》がまぶしかったので、私《わたし》がカーテンを閉《し》め、部屋《へや》を暗《くら》くしました。","t":"다섯 시가 되자 작업이 끝나 공장이 조용해졌어요. 창문으로 들어오는 석양이 눈부셔서 제가 커튼을 닫아 방을 어둡게 했어요.","y":"い형용사의 い → く + しました · 音を小さくする처럼 사람이 대상을 조절하여 바꾼 결과를 말해요.","r":["사람이 정하거나 상태를 바꿈. 部屋をきれいにする로 상태를 만들거나 お茶にする로 선택할 수 있어요.","い형용사로 나타낸 상태 변화. 寒い가 寒くなる처럼 바뀌어요. 보통 변한 대상을 が로 나타내요.","","신분·상태가 달라짐. 学生になる・静かになる처럼 새로운 신분이나 상태에 이르렀음을 말해요."],"pg":84},"N5-27-Q01":{"id":"N5-27-Q01","lv":"N5","k":"문형 선택","s":"山《やま》に行《い》く日《ひ》だけ、姉《あね》から大《おお》きなリュックを（　）。帰《かえ》ったらすぐ返《かえ》しました。","ops":["あげました","くれました","もらいました","かりました"],"a":3,"f":"山《やま》に行《い》く日《ひ》だけ、姉《あね》から大《おお》きなリュックをかりました。帰《かえ》ったらすぐ返《かえ》しました。","t":"산에 가는 날만 언니에게서 큰 배낭을 빌렸어요. 돌아와서 바로 돌려줬어요.","y":"빌린 사람 は + 소유자 に／から + 물건 を + 借りました · 일시적으로 쓸 뿐 소유자가 바뀌지 않아요. 반납 단서가 중요해요.","r":["내 쪽에서 상대에게 줌. 주는 쪽을 주어로 놓고 다른 사람에게 건넨 선물을 말해요.","상대가 내 쪽에 줌. 준 사람이 주어이고 선물이 화자나 화자 쪽으로 와요.","받은 사람 입장의 선물. 누구에게서 받았는지 받는 사람을 중심으로 말해요. 돌려줄 약속은 없어요.",""],"pg":85},"N5-27-Q02":{"id":"N5-27-Q02","lv":"N5","k":"문장 배열","s":"私《わたし》が＿＿ ＿＿ ★ ＿＿。","ops":["もらいました","ずっとほしがって","小学生《しょうがくせい》のころから","いたこの絵《え》を、誕生日《たんじょうび》に"],"a":3,"f":"私《わたし》が小学生《しょうがくせい》のころからずっとほしがっていたこの絵《え》を、誕生日《たんじょうび》にもらいました。","t":"제가 초등학생 때부터 쭉 갖고 싶어 하던 이 그림을 생일에 받았어요.","y":"小学生のころから → ずっとほしがって → いたこの絵を、誕生日に → もらいました. 누구에게서 받았는지 받는 사람을 중심으로 말해요. 돌려줄 약속은 없어요.","r":["4번째, 「いたこの絵を、誕生日に」 다음에 온다.","2번째, 「小学生のころから」 다음, 「いたこの絵を、誕生日に」 앞에 온다.","1번째, 「ずっとほしがって」 앞에 온다.",""],"pg":85},"N5-27-Q03":{"id":"N5-27-Q03","lv":"N5","k":"문맥 연습","s":"雨《あめ》で体《からだ》が冷《ひ》えた私《わたし》に、友《とも》だちが温《あたた》かいお茶《ちゃ》を（　）。私《わたし》は飲《の》んでほっとしました。 その友《とも》だちから、私《わたし》は雨合羽《あまがっぱ》もかりました。それは洗《あら》って返《かえ》す約束《やくそく》です。","ops":["かりました","くれました","あげました","もらいました"],"a":1,"f":"雨《あめ》で体《からだ》が冷《ひ》えた私《わたし》に、友《とも》だちが温《あたた》かいお茶《ちゃ》をくれました。私《わたし》は飲《の》んでほっとしました。 その友《とも》だちから、私《わたし》は雨合羽《あまがっぱ》もかりました。それは洗《あら》って返《かえ》す約束《やくそく》です。","t":"비 때문에 몸이 차가워진 제게 친구가 따뜻한 차를 줬어요. 저는 그걸 마시고 한숨 돌렸어요. 저는 그 친구에게 우비도 빌렸어요. 그건 빨아서 돌려주기로 했어요.","y":"준 사람 が／は + 나나 내 쪽 사람 に + 물건 を + くれました · 준 사람이 주어이고 선물이 화자나 화자 쪽으로 와요.","r":["돌려줄 물건을 빌림. 일시적으로 쓸 뿐 소유자가 바뀌지 않아요. 반납 단서가 중요해요.","","내 쪽에서 상대에게 줌. 주는 쪽을 주어로 놓고 다른 사람에게 건넨 선물을 말해요.","받은 사람 입장의 선물. 누구에게서 받았는지 받는 사람을 중심으로 말해요. 돌려줄 약속은 없어요."],"pg":85},"N5-28-Q01":{"id":"N5-28-Q01","lv":"N5","k":"문형 선택","s":"小《ちい》さい子《こ》が母《はは》に「まだですか」（　）。母《はは》は「あと五分《ごふん》よ」と答《こた》えました。","ops":["とおもいます","といいました","とききました","といいます"],"a":2,"f":"小《ちい》さい子《こ》が母《はは》に「まだですか」とききました。母《はは》は「あと五分《ごふん》よ」と答《こた》えました。","t":"어린아이가 엄마에게 “아직이에요?”라고 물었어요. 엄마는 “5분만 더”라고 답했어요.","y":"인용한 질문 + と聞きました · 이 단원에서는 聞く가 ‘묻다’인 경우를 연습해요. 뒤에는 답을 해 주는 사람이 있어요.","r":["화자 자신의 생각. 아직 확정된 사실이 아니라 자기가 그렇게 판단한다고 말해요.","이미 한 말을 전달. 누가 어떤 말을 실제로 했는지 과거 발언으로 전해요.","","사람이나 사물의 이름 소개. 지금 이름이나 널리 쓰는 명칭을 알려 줘요. 여기서는 순간의 발언을 전하지 않아요."],"pg":86},"N5-28-Q02":{"id":"N5-28-Q02","lv":"N5","k":"문장 배열","s":"＿＿ ＿＿ ★ ＿＿おもいます。","ops":["続《つづ》けることが","できれば、きっと","少《すこ》しずつ練習《れんしゅう》を","うまくなると"],"a":1,"f":"少《すこ》しずつ練習《れんしゅう》を続《つづ》けることができれば、きっとうまくなるとおもいます。","t":"조금씩 연습을 계속할 수 있다면 틀림없이 잘하게 될 거라고 생각해요.","y":"少しずつ練習を → 続けることが → できれば、きっと → うまくなると. 아직 확정된 사실이 아니라 자기가 그렇게 판단한다고 말해요.","r":["2번째, 「少しずつ練習を」 다음, 「できれば、きっと」 앞에 온다.","","1번째, 「続けることが」 앞에 온다.","4번째, 「できれば、きっと」 다음에 온다."],"pg":86},"N5-28-Q03":{"id":"N5-28-Q03","lv":"N5","k":"문맥 연습","s":"こちらの山《やま》は「さくら山《やま》」（　）。村《むら》の子《こ》どもはみんな名前《なまえ》を知《し》っています。 初《はじ》めて来《き》た私《わたくし》は、「どうしてその名前《なまえ》なんですか」とききました。子《こ》どもが理由《りゆう》を教《おし》えてくれました。","ops":["とおもいます","とききました","といいました","といいます"],"a":3,"f":"こちらの山《やま》は「さくら山《やま》」といいます。村《むら》の子《こ》どもはみんな名前《なまえ》を知《し》っています。 初《はじ》めて来《き》た私《わたくし》は、「どうしてその名前《なまえ》なんですか」とききました。子《こ》どもが理由《りゆう》を教《おし》えてくれました。","t":"이쪽 산은 ‘사쿠라산’이라고 해요. 마을 아이들은 모두 이름을 알아요. 처음 온 저는 “왜 그런 이름인가요?”라고 물었어요. 아이가 이유를 알려 줬어요.","y":"이름·명칭 + と言います · 지금 이름이나 널리 쓰는 명칭을 알려 줘요. 여기서는 순간의 발언을 전하지 않아요.","r":["화자 자신의 생각. 아직 확정된 사실이 아니라 자기가 그렇게 판단한다고 말해요.","상대에게 한 질문을 전달. 이 단원에서는 聞く가 ‘묻다’인 경우를 연습해요. 뒤에는 답을 해 주는 사람이 있어요.","이미 한 말을 전달. 누가 어떤 말을 실제로 했는지 과거 발언으로 전해요.",""],"pg":86},"N5-29-Q01":{"id":"N5-29-Q01","lv":"N5","k":"문형 선택","s":"祖父《そふ》は昔《むかし》の電車《でんしゃ》の絵《え》をかく（　）。部屋《へや》には絵《え》がいっぱいです。","ops":["ことができません","ことができます","ことです","のがすきです"],"a":3,"f":"祖父《そふ》は昔《むかし》の電車《でんしゃ》の絵《え》をかくのがすきです。部屋《へや》には絵《え》がいっぱいです。","t":"할아버지는 옛날 전철을 그리는 걸 좋아하세요. 방에는 그림이 가득해요.","y":"동사 보통형 + のが好きです · 행동 전체를 の로 묶어 즐기는 대상으로 삼아요. 능숙한지는 알 수 없어요.","r":["할 수 없는 능력이나 조건. 능력이나 상황 때문에 행동이 불가능함을 나타내요. 싫다는 말과 달라요.","할 수 있는 능력이나 조건. 기술이 있거나 필요한 환경이 있어 어떤 행동이 가능하다고 말해요.","행동으로 내용이나 취미를 정의. 「私の趣味は」처럼 먼저 꺼낸 주제의 내용을 동작으로 설명해요.",""],"pg":87},"N5-29-Q02":{"id":"N5-29-Q02","lv":"N5","k":"문장 배열","s":"＿＿ ＿＿ ★ ＿＿できます。","ops":["機械《きかい》では日本語《にほんご》を","入力《にゅうりょく》することが","新《あたら》しい","この"],"a":0,"f":"この新《あたら》しい機械《きかい》では日本語《にほんご》を入力《にゅうりょく》することができます。","t":"이 새 기계로는 일본어를 입력할 수 있어요.","y":"この → 新しい → 機械では日本語を → 入力することが. 기술이 있거나 필요한 환경이 있어 어떤 행동이 가능하다고 말해요.","r":["","4번째, 「機械では日本語を」 다음에 온다.","2번째, 「この」 다음, 「機械では日本語を」 앞에 온다.","1번째, 「新しい」 앞에 온다."],"pg":87},"N5-29-Q03":{"id":"N5-29-Q03","lv":"N5","k":"문맥 연습","s":"この教室《きょうしつ》の目標《もくひょう》は、一人《ひとり》でお弁当《べんとう》を作《つく》る（　）。先生《せんせい》が順番《じゅんばん》に教《おし》えます。 三回《さんかい》通《かよ》った今《いま》では、私《わたし》も卵焼《たまごや》きを作《つく》ることができます。","ops":["のがすきです","ことができません","ことです","ことができます"],"a":2,"f":"この教室《きょうしつ》の目標《もくひょう》は、一人《ひとり》でお弁当《べんとう》を作《つく》ることです。先生《せんせい》が順番《じゅんばん》に教《おし》えます。 三回《さんかい》通《かよ》った今《いま》では、私《わたし》も卵焼《たまごや》きを作《つく》ることができます。","t":"이 수업의 목표는 혼자 도시락을 만드는 거예요. 선생님이 순서대로 가르쳐요. 세 번 다닌 지금은 저도 달걀말이를 만들 수 있어요.","y":"주제 は + 동사 사전형 + ことです · 「私の趣味は」처럼 먼저 꺼낸 주제의 내용을 동작으로 설명해요.","r":["그 활동을 좋아함. 행동 전체를 の로 묶어 즐기는 대상으로 삼아요. 능숙한지는 알 수 없어요.","할 수 없는 능력이나 조건. 능력이나 상황 때문에 행동이 불가능함을 나타내요. 싫다는 말과 달라요.","","할 수 있는 능력이나 조건. 기술이 있거나 필요한 환경이 있어 어떤 행동이 가능하다고 말해요."],"pg":87},"N5-30-Q01":{"id":"N5-30-Q01","lv":"N5","k":"문형 선택","s":"何度《なんど》かばんをさがしても、中《なか》には（　）ありませんでした。空《から》でした。","ops":["なにも","どこか","だれか","なにか"],"a":0,"f":"何度《なんど》かばんをさがしても、中《なか》にはなにもありませんでした。空《から》でした。","t":"몇 번이나 가방을 찾아봐도 안에는 아무것도 없었어요. 비어 있었어요.","y":"なに + も + 부정 서술어 · 부정 표현과 함께 해당하는 물건이나 행동이 전혀 없음을 뜻해요.","r":["","특정하지 않은 어딘가. 장소가 정해지지 않았거나 정확히 모를 때 써요.","신원을 모르는 누군가. 사람이 있거나 필요하지만 그 사람이 누구인지 특정하지 않아요.","정해지지 않은 무언가. 사물이나 행동의 내용을 하나로 정하지 않고 ‘뭔가’라고 말해요."],"pg":88},"N5-30-Q02":{"id":"N5-30-Q02","lv":"N5","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★買《か》いましょう。","ops":["夕飯《ゆうはん》を","作《つく》るのに","足《た》りないものを","なにか"],"a":3,"f":"夕飯《ゆうはん》を作《つく》るのに足《た》りないものをなにか買《か》いましょう。","t":"저녁을 만드는 데 부족한 것을 뭔가 사요.","y":"夕飯を → 作るのに → 足りないものを → なにか. 사물이나 행동의 내용을 하나로 정하지 않고 ‘뭔가’라고 말해요.","r":["1번째, 「作るのに」 앞에 온다.","2번째, 「夕飯を」 다음, 「足りないものを」 앞에 온다.","3번째, 「作るのに」 다음, 「なにか」 앞에 온다.",""],"pg":88},"N5-30-Q03":{"id":"N5-30-Q03","lv":"N5","k":"문맥 연습","s":"旅行《りょこう》では（　）静《しず》かなところに泊《と》まりたいです。町《まち》はまだ選《えら》んでいません。 着《つ》いたら、その土地《とち》のものをなにか食《た》べてみたいです。料理《りょうり》は行《い》ってから決《き》めます。","ops":["だれか","なにか","なにも","どこか"],"a":3,"f":"旅行《りょこう》ではどこか静《しず》かなところに泊《と》まりたいです。町《まち》はまだ選《えら》んでいません。 着《つ》いたら、その土地《とち》のものをなにか食《た》べてみたいです。料理《りょうり》は行《い》ってから決《き》めます。","t":"여행에서는 어딘가 조용한 곳에서 묵고 싶어요. 동네는 아직 고르지 않았어요. 도착하면 그 지역 음식을 뭔가 먹어 보고 싶어요. 요리는 가서 정할게요.","y":"장소를 묻는 どこ + か · 장소가 정해지지 않았거나 정확히 모를 때 써요.","r":["신원을 모르는 누군가. 사람이 있거나 필요하지만 그 사람이 누구인지 특정하지 않아요.","정해지지 않은 무언가. 사물이나 행동의 내용을 하나로 정하지 않고 ‘뭔가’라고 말해요.","아무것도 없음. 부정 표현과 함께 해당하는 물건이나 행동이 전혀 없음을 뜻해요.",""],"pg":88},"N5-31-Q01":{"id":"N5-31-Q01","lv":"N5","k":"문형 선택","s":"今日《きょう》は（　）一人《ひとり》で電車《でんしゃ》に乗《の》りました。前《まえ》はいつも父《ちち》と一緒《いっしょ》でした。","ops":["どれ","まだ","いくら","初《はじ》めて"],"a":3,"f":"今日《きょう》は初《はじ》めて一人《ひとり》で電車《でんしゃ》に乗《の》りました。前《まえ》はいつも父《ちち》と一緒《いっしょ》でした。","t":"오늘은 처음으로 혼자 전철을 탔어요. 전에는 늘 아버지와 함께였어요.","y":"初めて + V · 그때까지 한 번도 해 본 적이 없던 일이에요. 반복을 부탁할 때와 구별해요.","r":["학습 문형의 기본 쓰임은 ‘여럿 중 어느 것’입니다. 여럿 중 어느 것인지 물어요.","「まだ＋계속·미완료」는 ‘지금까지 이어짐’에 쓰여요. 예상한 변화가 일어나기 전이에요. 긍정형에서는 상태의 지속, 부정형에서는 미완료를 나타내요.","학습 문형의 기본 쓰임은 ‘가격이나 금액’입니다. 가격을 물을 때 써요.",""],"pg":89},"N5-31-Q02":{"id":"N5-31-Q02","lv":"N5","k":"문장 배열","s":"その本《ほん》は＿＿ ＿＿ ★ ＿＿。","ops":["もう","きのう","ました","読《よ》み"],"a":3,"f":"その本《ほん》はきのうもう読《よ》みました。","t":"그 책은 어제 이미 읽었어요.","y":"きのう → もう → 読み → ました 순서로 연결한다. ★는 3번째다. 「もう＋완료형」의 접속은 もう + Vました／Vた예요. 기대하던 일이 말하는 시점에 끝났어요. 과거형과 함께 완료 여부를 확인할 때도 써요.","r":["2번째 조각이다. 「きのう」 바로 뒤에 온다.","1번째 조각이다. 「もう」 앞에서 시작한다.","4번째 조각이다. 「読み」 바로 뒤에 온다.",""],"pg":89},"N5-31-Q03":{"id":"N5-31-Q03","lv":"N5","k":"문맥 연습","s":"「お母《かあ》さん、荷物《にもつ》は？」 「わたしのは（　）かばんに入《い》れました。お父《とう》さんのはまだ入《い》れていません。これからです。」","ops":["どれ","いくら","もう","だれ"],"a":2,"f":"「お母《かあ》さん、荷物《にもつ》は？」 「わたしのはもうかばんに入《い》れました。お父《とう》さんのはまだ入《い》れていません。これからです。」","t":"“엄마, 짐은요?” “내 것은 이미 가방에 넣었어. 아빠 것은 아직 넣지 않았어. 이제 넣을 거야.”","y":"もう + Vました／Vた · 어머니의 짐은 가방 안에 있으므로 넣는 일이 끝났어요. 기대하던 일이 말하는 시점에 끝났어요. 과거형과 함께 완료 여부를 확인할 때도 써요.","r":["학습 문형의 기본 쓰임은 ‘여럿 중 어느 것’입니다. 여럿 중 어느 것인지 물어요.","학습 문형의 기본 쓰임은 ‘가격이나 금액’입니다. 가격을 물을 때 써요.","","학습 문형의 기본 쓰임은 ‘사람의 신원’입니다. 사람의 신원을 물어요."],"pg":89},"N5-32-Q01":{"id":"N5-32-Q01","lv":"N5","k":"문형 선택","s":"このドアは（　）開《あ》けますか。「ここを押《お》してください。」","ops":["どうやって","どうして","どんな","どう"],"a":0,"f":"このドアはどうやって開《あ》けますか。「ここを押《お》してください。」","t":"이 문은 어떻게 열어요? “여기를 눌러 주세요.”","y":"どうやって + 행동을 나타내는 V + か · 어떤 절차나 수단으로 하는지 물어요. 걸어서, 전철로, 이렇게 등의 답을 기대해요.","r":["","「どうして ～か」는 ‘이유를 물음’에 쓰여요. 질문에 からです로 답할 수 있는지 생각해 보세요.","「どんな＋명사」는 ‘종류나 특징을 물음’에 쓰여요. 명사를 바로 뒤에 붙여 어떤 성질이나 종류인지 물어요.","「どうですか」는 ‘상태나 감상을 물음’에 쓰여요. 상대의 느낌이나 사물의 상태를 묻는 말이에요. 대답에는 형용사가 자주 와요."],"pg":90},"N5-32-Q02":{"id":"N5-32-Q02","lv":"N5","k":"문장 배열","s":"このお茶《ちゃ》は＿＿ ＿＿ ★ ＿＿。","ops":["の","ですか","入《い》れる","どうやって"],"a":0,"f":"このお茶《ちゃ》はどうやって入《い》れるのですか。","t":"이 차는 어떻게 우리나요?","y":"どうやって → 入れる → の → ですか 순서로 연결한다. ★는 3번째다. 「どうやって ～か」의 접속은 どうやって + 행동을 나타내는 V + か예요. 어떤 절차나 수단으로 하는지 물어요. 걸어서, 전철로, 이렇게 등의 답을 기대해요.","r":["","4번째 조각이다. 「の」 바로 뒤에 온다.","2번째 조각이다. 「どうやって」 바로 뒤에 온다.","1번째 조각이다. 「入れる」 앞에서 시작한다."],"pg":90},"N5-32-Q03":{"id":"N5-32-Q03","lv":"N5","k":"문맥 연습","s":"「（　）電車《でんしゃ》で行《い》かないんですか。」「今日《きょう》は電車《でんしゃ》がないからです。」「じゃあ、どうやって行《い》きますか。」「自転車《じてんしゃ》で行《い》きます。」","ops":["どうして","どんな","どう","どうやって"],"a":0,"f":"「どうして電車《でんしゃ》で行《い》かないんですか。」「今日《きょう》は電車《でんしゃ》がないからです。」「じゃあ、どうやって行《い》きますか。」「自転車《じてんしゃ》で行《い》きます。」","t":"“왜 전철로 안 가요?” “오늘은 전철이 없어서요.” “그럼 어떻게 가요?” “자전거로 가요.”","y":"どうして + 이유를 알고 싶은 사실 + か · 상대가 「からです」로 답하므로 전철을 안 타는 이유를 물었어요. 질문에 からです로 답할 수 있는지 생각해 보세요.","r":["","「どんな＋명사」는 ‘종류나 특징을 물음’에 쓰여요. 명사를 바로 뒤에 붙여 어떤 성질이나 종류인지 물어요.","「どうですか」는 ‘상태나 감상을 물음’에 쓰여요. 상대의 느낌이나 사물의 상태를 묻는 말이에요. 대답에는 형용사가 자주 와요.","「どうやって ～か」는 ‘방법이나 수단을 물음’에 쓰여요. 어떤 절차나 수단으로 하는지 물어요. 걸어서, 전철로, 이렇게 등의 답을 기대해요."],"pg":90},"N5-33-Q01":{"id":"N5-33-Q01","lv":"N5","k":"문형 선택","s":"「そのいすはこわれています（　）。」「知《し》りませんでした。」","ops":["けど","しか","から","よ"],"a":3,"f":"「そのいすはこわれていますよ。」「知《し》りませんでした。」","t":"“그 의자는 고장 났어요.” “몰랐어요.”","y":"문장 + よ · 모르는 상대에게 주의를 주세요. 상대가 모르거나 놓친 정보를 짚어 줘요. 주의를 줄 때도 써요.","r":["‘앞뒤 사정이 다름’의 뜻이다. 회화에서 두 내용을 대조해요. 끝을 흐려 상대의 반응을 기다릴 때도 있어요.","뒤의 부정 서술과 함께 범위를 한정합니다. 부정과 함께 범위를 한정해요.","이유나 출발점을 이어요.",""],"pg":91},"N5-33-Q02":{"id":"N5-33-Q02","lv":"N5","k":"문장 배열","s":"一緒《いっしょ》に写真《しゃしん》を見《み》て「★ ＿＿ ＿＿ ＿＿。」","ops":["ですね","この","ねこは","かわいい"],"a":1,"f":"一緒《いっしょ》に写真《しゃしん》を見《み》て「このねこはかわいいですね。」","t":"함께 사진을 보며 “이 고양이는 귀엽네요.”","y":"この → ねこは → かわいい → ですね 순서로 연결한다. ★는 1번째다. 「～ね」의 접속은 문장 + ね예요. 두 사람이 같은 것을 보며 동의를 구하거나 공감할 때 붙여요.","r":["4번째 조각이다. 「かわいい」 바로 뒤에 온다.","","2번째 조각이다. 「この」 바로 뒤에 온다.","3번째 조각이다. 「ねこは」 바로 뒤에 온다."],"pg":91},"N5-33-Q03":{"id":"N5-33-Q03","lv":"N5","k":"문맥 연습","s":"「部屋《へや》は小《ちい》さいけど、窓《まど》が二《ふた》つあります。」「そうですね。二人《ふたり》で見《み》ると、外《そと》の山《やま》がきれいです（　）。」「ええ、きれいですね。」","ops":["ね","けど","しか","から"],"a":0,"f":"「部屋《へや》は小《ちい》さいけど、窓《まど》が二《ふた》つあります。」「そうですね。二人《ふたり》で見《み》ると、外《そと》の山《やま》がきれいですね。」「ええ、きれいですね。」","t":"“방은 작지만 창문이 두 개 있어요.” “그러네요. 둘이 함께 보니 밖의 산이 예쁘네요.” “네, 예쁘네요.”","y":"문장 + ね · 상대도 같은 경치를 보고 「ええ」로 동의해요. 두 사람이 같은 것을 보며 동의를 구하거나 공감할 때 붙여요.","r":["","‘앞뒤 사정이 다름’의 뜻이다. 회화에서 두 내용을 대조해요. 끝을 흐려 상대의 반응을 기다릴 때도 있어요.","뒤의 부정 서술과 함께 범위를 한정합니다. 부정과 함께 범위를 한정해요.","이유나 출발점을 이어요."],"pg":91},"N4-01-Q01":{"id":"N4-01-Q01","lv":"N4","k":"문형 선택","s":"昨日《きのう》の朝《あさ》、手紙《てがみ》を（　）。","ops":["書《か》いて","書《か》いた","書《か》く","書《か》って"],"a":1,"f":"昨日《きのう》の朝《あさ》、手紙《てがみ》を書《か》いた。","t":"어제 아침에는 편지를 썼어.","y":"「昨日の朝」는 이미 지난 때이고, 문장에는 다음 동작으로 이어지는 말이 없습니다. 5단동사 「書く」의 보통형 과거 「書いた」로 편지를 쓴 일을 서술합니다.","r":["「書いて送った」처럼 다음에 올 동작을 이어 주는 형태입니다. 여기서는 빈칸 바로 다음이 마침표이고 「昨日」의 일을 과거로 서술해야 합니다.","","「手紙を書く」는 기본형으로 습관이나 앞으로 할 일을 말할 수 있습니다. 「昨日の朝」에 끝낸 한 번의 일을 진술하는 자리라 과거형이 필요합니다.","「書く」의 て형은 イ음편을 거친 「書いて」입니다. 「書って」는 이 동사의 활용형이 아니며, 문장 끝에는 て형 대신 과거형 「書いた」가 옵니다."],"pg":156},"N4-01-Q02":{"id":"N4-01-Q02","lv":"N4","k":"문장 배열","s":"それは＿＿ ＿＿ ★ ＿＿です。","ops":["作《つく》った","箱《はこ》","祖母《そぼ》が","木《き》の"],"a":3,"f":"それは祖母《そぼ》が作《つく》った木《き》の箱《はこ》です。","t":"그것은 할머니가 만든 나무 상자입니다.","y":"祖母が → 作った → 木の → 箱 순서로 연결한다. ★는 3번째다. 祖母が作った가 만든 주체와 행동을, 木の箱가 물건의 종류를 말해요.","r":["2번째 조각이다. 「祖母が」 바로 뒤에 온다.","4번째 조각이다. 「木の」 바로 뒤에 온다.","1번째 조각이다. 「作った」 앞에서 시작한다.",""],"pg":156},"N4-01-Q03":{"id":"N4-01-Q03","lv":"N4","k":"문맥 연습","s":"姉《あね》が先週《せんしゅう》買《か》った靴《くつ》を見《み》せてくれました。雨《あめ》でも使《つか》えるので、旅行《りょこう》に便利《べんり》（　）と思《おも》いました。","ops":["な","の","だ","に"],"a":2,"f":"姉《あね》が先週《せんしゅう》買《か》った靴《くつ》を見《み》せてくれました。雨《あめ》でも使《つか》えるので、旅行《りょこう》に便利《べんり》だと思《おも》いました。","t":"언니가 지난주에 산 신발을 보여 주었습니다. 비가 와도 쓸 수 있어서 여행에 편리하겠다고 생각했습니다.","y":"な형용사 便利의 보통형 긍정 便利だ를 인용하므로 だ를 넣어요.","r":["뒤에 명사가 없어요.","便利는 여기서 인용문의 서술부예요.","","주로 동사를 꾸미는 형태예요."],"pg":156},"N4-02-Q01":{"id":"N4-02-Q01","lv":"N4","k":"문형 선택","s":"卵《たまご》はアレルギーで（　）。","ops":["食《た》べませんでした","食《た》べやすいです","食《た》べさせます","食《た》べられません"],"a":3,"f":"卵《たまご》はアレルギーで食《た》べられません。","t":"달걀은 알레르기가 있어서 먹을 수 없습니다.","y":"알레르기로 먹을 수 없는 조건이므로 食べる의 가능형 부정을 써요.","r":["과거에 먹지 않았다는 말이에요.","먹기 쉽다는 말이에요.","다른 사람에게 먹게 해요.",""],"pg":157},"N4-02-Q02":{"id":"N4-02-Q02","lv":"N4","k":"문장 배열","s":"すみませんが、＿＿ ★ ＿＿ ＿＿ください。","ops":["の上《うえ》に","置《お》かないで","この机《つくえ》","荷物《にもつ》を"],"a":0,"f":"すみませんが、この机《つくえ》の上《うえ》に荷物《にもつ》を置《お》かないでください。","t":"죄송하지만 이 책상 위에 짐을 놓지 마세요.","y":"この机 → の上に → 荷物を → 置かないで 순서로 연결한다. ★는 2번째다. この机の上に가 놓는 장소이고 荷物を置かないで가 금지 요청이에요.","r":["","4번째 조각이다. 「荷物を」 바로 뒤에 온다.","1번째 조각이다. 「の上に」 앞에서 시작한다.","3번째 조각이다. 「の上に」 바로 뒤에 온다."],"pg":157},"N4-02-Q03":{"id":"N4-02-Q03","lv":"N4","k":"문맥 연습","s":"医師《いし》「薬《くすり》を飲《の》む前《まえ》に、この説明《せつめい》を読《よ》んだほうがいいです。眠《ねむ》くなることがありますから、飲《の》んだあとは車《くるま》を運転《うんてん》し（　）。」","ops":["なくてもいいです","なければなりません","てください","ないでください"],"a":3,"f":"医師《いし》「薬《くすり》を飲《の》む前《まえ》に、この説明《せつめい》を読《よ》んだほうがいいです。眠《ねむ》くなることがありますから、飲《の》んだあとは車《くるま》を運転《うんてん》しないでください。」","t":"의사. 약을 먹기 전에 이 설명을 읽어 두는 편이 좋습니다. 졸릴 때가 있으니 약을 먹은 뒤에는 운전하지 마세요.","y":"Vない + でください · 졸릴 수 있는 약을 복용한 뒤 운전하지 말 것을 요청해요.","r":["운전해도 되고 안 해도 된다는 뜻이라 안전 안내와 맞지 않아요.","학습 문형의 기본 쓰임은 ‘반드시 해야 하는 의무’입니다. 운전하라고 의무를 부여해요.","운전을 부탁하므로 이유와 반대예요.",""],"pg":157},"N4-03-Q01":{"id":"N4-03-Q01","lv":"N4","k":"문형 선택","s":"「これまでに一度《いちど》でも北海道《ほっかいどう》へ（　）ことがありますか。」「いいえ、今度《こんど》の旅行《りょこう》が初めてです。」","ops":["行く","行って","行きました","行った"],"a":3,"f":"「これまでに一度《いちど》でも北海道《ほっかいどう》へ行ったことがありますか。」「いいえ、今度《こんど》の旅行《りょこう》が初めてです。」","t":"“지금까지 한 번이라도 홋카이도에 가 본 적이 있습니까?” “아뇨, 이번 여행이 처음입니다.”","y":"これまでに一度でも와 初めて가 경험 여부를 앞뒤에서 동시에 제한한다. Vた＋ことがある가 경험을 묻는다.","r":["行くことがある는 가끔 가는 경우가 있다는 뜻이다. 지금까지 한 번이라도라는 질문과 맞지 않는다","동작을 이어 주는 て형이 경험의 こと를 꾸미지 못한다","こと 앞에는 정중 종결형 대신 보통형을 둔다",""],"pg":158},"N4-03-Q02":{"id":"N4-03-Q02","lv":"N4","k":"문장 배열","s":"明日《あした》は＿＿ ＿＿ ★ ＿＿。","ops":["へ行《い》って","図書館《としょかん》","から","昼《ひる》ごはんを食《た》べます"],"a":2,"f":"明日《あした》は図書館《としょかん》へ行《い》ってから昼《ひる》ごはんを食《た》べます。","t":"내일은 도서관에 갔다가 점심을 먹습니다.","y":"図書館 → へ行って → から → 昼ごはんを食べます 순서로 연결한다. ★는 3번째다. 처음 행동 行って까지 묶어 그 직후에 から가 붙어요.","r":["2번째 조각이다. 「図書館」 바로 뒤에 온다.","1번째 조각이다. 「へ行って」 앞에서 시작한다.","","4번째 조각이다. 「から」 바로 뒤에 온다."],"pg":158},"N4-03-Q03":{"id":"N4-03-Q03","lv":"N4","k":"문맥 연습","s":"来週《らいしゅう》、沖縄《おきなわ》へ行《い》く（　）です。飛行機《ひこうき》の予約《よやく》はもう取《と》りました。今《いま》まで沖縄《おきなわ》へ行《い》ったことがないので、楽《たの》しみです。","ops":["最中《さいちゅう》","がち","予定《よてい》","ばかり"],"a":2,"f":"来週《らいしゅう》、沖縄《おきなわ》へ行《い》く予定《よてい》です。飛行機《ひこうき》の予約《よやく》はもう取《と》りました。今《いま》まで沖縄《おきなわ》へ行《い》ったことがないので、楽《たの》しみです。","t":"다음 주에 오키나와에 갈 예정입니다. 비행기 예약은 이미 했습니다. 지금까지 오키나와에 가 본 적이 없어서 기대됩니다.","y":"이미 항공편이 잡힌 일정이므로 予定를 써요.","r":["아직 여행을 시작할 때가 아니에요.","行くがち 형태로 연결하지 않아요.","","예정이라면 기본형＋予定예요. た＋ばかり는 막 한 일을 말해요."],"pg":158},"N4-04-Q01":{"id":"N4-04-Q01","lv":"N4","k":"문형 선택","s":"音楽《おんがく》を（　）ながら歩《ある》きます。","ops":["聞《き》き","聞《き》いた","聞《き》いて","聞《き》く"],"a":0,"f":"音楽《おんがく》を聞《き》きながら歩《ある》きます。","t":"음악을 들으면서 걷습니다.","y":"聞きます의 ます 앞부분 聞きを ながら에 이어요.","r":["","과거형 어미가 필요하지 않아요.","て형 뒤에 ながら를 직접 붙이지 않아요.","기본형은 이 ながら의 앞에 쓰지 않아요."],"pg":159},"N4-04-Q02":{"id":"N4-04-Q02","lv":"N4","k":"문장 배열","s":"その駅《えき》では＿＿ ★ ＿＿ ＿＿。","ops":["乗《の》り場《ば》を","案内《あんない》の人《ひと》に","もらいました","教《おし》えて"],"a":0,"f":"その駅《えき》では案内《あんない》の人《ひと》に乗《の》り場《ば》を教《おし》えてもらいました。","t":"그 역에서는 안내 직원에게 승차장을 안내받았습니다.","y":"案内の人に → 乗り場を → 教えて → もらいました 순서로 연결한다. ★는 2번째다. 도움을 준 직원에 に, 승차장에 を를 붙이고 教えてもらいました로 닫아요.","r":["","1번째 조각이다. 「乗り場を」 앞에서 시작한다.","4번째 조각이다. 「教えて」 바로 뒤에 온다.","3번째 조각이다. 「乗り場を」 바로 뒤에 온다."],"pg":159},"N4-04-Q03":{"id":"N4-04-Q03","lv":"N4","k":"문맥 연습","s":"来週《らいしゅう》の発表《はっぴょう》で使《つか》います。今日《きょう》のうちにファイルをコピーしておきます。コピーが正《ただ》しいかどうか、試《ため》しに一度《いちど》開《ひら》いて（　）。","ops":["おきます","しまいました","はいけません","みます"],"a":3,"f":"来週《らいしゅう》の発表《はっぴょう》で使《つか》います。今日《きょう》のうちにファイルをコピーしておきます。コピーが正《ただ》しいかどうか、試《ため》しに一度《いちど》開《ひら》いてみます。","t":"다음 주 발표에 씁니다. 오늘 안에 파일을 미리 복사해 둡니다. 복사본이 올바른지 확인하려고 시험 삼아 한 번 열어 봅니다.","y":"試しに라는 말이 결과 확인을 위한 시도임을 알려 줘요.","r":["학습 문형의 기본 쓰임은 ‘다음 일을 위해 미리 함’입니다. 파일을 열어 둔 상태에 초점을 둬요.","학습 문형의 기본 쓰임은 ‘이미 끝냈거나 그만 해 버림’입니다. 이미 열어 버렸다는 과거예요.","여는 일을 금지해요.",""],"pg":159},"N4-05-Q01":{"id":"N4-05-Q01","lv":"N4","k":"문형 선택","s":"映画《えいが》が始《はじ》まる前《まえ》に、私《わたし》はスマホの画面《がめん》を（　）。","ops":["開《あ》きました","消《け》しました","開《あ》けました","消《き》えました"],"a":1,"f":"映画《えいが》が始《はじ》まる前《まえ》に、私《わたし》はスマホの画面《がめん》を消《け》しました。","t":"영화가 시작되기 전에 저는 휴대 전화 화면을 껐습니다.","y":"消す의 ます형 과거. 끄거나 지운 대상에 を · 사람이 불을 끄거나 글을 지우는 등 대상에 변화를 일으켜요.","r":["무언가 열렸음. 주어인 문이나 뚜껑이 열린 일을 보고해요. 누가 열었는지는 이 동사가 밝히지 않아요.","","누군가 열었음. 행위자가 닫혀 있던 것을 열어요. 행위자를 생략해도 목적어에는 を를 써요.","빛·소리·표시가 사라짐. 빛이 꺼지거나 소리가 멎은 결과를 그 대상의 변화로 말해요."],"pg":160},"N4-05-Q02":{"id":"N4-05-Q02","lv":"N4","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿消《き》えました。","ops":["右上《みぎうえ》に","画面《がめん》の","出《で》ていた","印《しるし》が"],"a":0,"f":"画面《がめん》の右上《みぎうえ》に出《で》ていた印《しるし》が消《き》えました。","t":"화면 오른쪽 위에 떠 있던 표시가 사라졌습니다.","y":"画面の → 右上に → 出ていた → 印が. 빛이 꺼지거나 소리가 멎은 결과를 그 대상의 변화로 말해요.","r":["","1번째, 「右上に」 앞에 온다.","3번째, 「右上に」 다음, 「印が」 앞에 온다.","4번째, 「出ていた」 다음에 온다."],"pg":160},"N4-05-Q03":{"id":"N4-05-Q03","lv":"N4","k":"문맥 연습","s":"切手《きって》を集《あつ》めている祖父《そふ》は、届《とど》いた封筒《ふうとう》をはさみで（　）。 次《つぎ》に机《つくえ》の上《うえ》のラジオを消《け》しました。祖父《そふ》は切手《きって》を静《しず》かな所《ところ》でゆっくり見《み》たかったのです。","ops":["開《あ》きました","開《あ》けました","消《け》しました","消《き》えました"],"a":1,"f":"切手《きって》を集《あつ》めている祖父《そふ》は、届《とど》いた封筒《ふうとう》をはさみで開《あ》けました。 次《つぎ》に机《つくえ》の上《うえ》のラジオを消《け》しました。祖父《そふ》は切手《きって》を静《しず》かな所《ところ》でゆっくり見《み》たかったのです。","t":"우표를 모으는 할아버지는 도착한 봉투를 가위로 여셨습니다. 그다음 책상 위 라디오를 끄셨습니다. 할아버지는 조용한 곳에서 우표를 천천히 보고 싶으셨던 겁니다.","y":"開ける의 ます형 과거. 여는 대상에 を · 행위자가 닫혀 있던 것을 열어요. 행위자를 생략해도 목적어에는 を를 써요.","r":["무언가 열렸음. 주어인 문이나 뚜껑이 열린 일을 보고해요. 누가 열었는지는 이 동사가 밝히지 않아요.","","누군가 끄거나 지움. 사람이 불을 끄거나 글을 지우는 등 대상에 변화를 일으켜요.","빛·소리·표시가 사라짐. 빛이 꺼지거나 소리가 멎은 결과를 그 대상의 변화로 말해요."],"pg":160},"N4-06-Q01":{"id":"N4-06-Q01","lv":"N4","k":"문형 선택","s":"バスを降《お》りるとき、かさを座席《ざせき》に忘《わす》れて（　）。忘《わす》れ物《もの》の窓口《まどぐち》に電話《でんわ》します。","ops":["おきます","しまいました","あります","います"],"a":1,"f":"バスを降《お》りるとき、かさを座席《ざせき》に忘《わす》れてしまいました。忘《わす》れ物《もの》の窓口《まどぐち》に電話《でんわ》します。","t":"버스에서 내릴 때 우산을 좌석에 두고 와 버렸습니다. 유실물 담당자에게 전화할게요.","y":"동사 て형 뒤 · 동작이 끝까지 이루어졌어요. 무엇을 잃거나 잘못했을 때는 아쉬움도 느껴져요.","r":["다음 일을 위해 미리 함. 나중에 쓸 준비나 편의를 위해 지금 또는 앞으로 어떤 행동을 해 둬요.","","의도적으로 해 둔 결과. 누군가 목적을 갖고 준비해 그 결과가 현재 남아 있어요. 준비된 물건을 が로 나타낼 수 있어요.","지금 진행하거나 계속하는 중. 지금 행하는 동작이나 일정 기간 이어지는 상태를 말해요. 이 단원에서는 동작 진행에 주목해요."],"pg":161},"N4-06-Q02":{"id":"N4-06-Q02","lv":"N4","k":"문장 배열","s":"あの＿＿ ＿＿ ＿＿ ★。","ops":["男《おとこ》の人《ひと》は","います","靴《くつ》のひもの結《むす》び方《かた》を教《おし》えて","子《こ》どもに"],"a":1,"f":"あの男《おとこ》の人《ひと》は子《こ》どもに靴《くつ》のひもの結《むす》び方《かた》を教《おし》えています。","t":"저 남자는 아이에게 신발 끈 묶는 법을 가르쳐 주고 있습니다.","y":"男の人は → 子どもに → 靴のひもの結び方を教えて → います. 지금 행하는 동작이나 일정 기간 이어지는 상태를 말해요. 이 단원에서는 동작 진행에 주목해요.","r":["1번째, 「子どもに」 앞에 온다.","","3번째, 「子どもに」 다음, 「います」 앞에 온다.","2번째, 「男の人は」 다음, 「靴のひもの結び方を教えて」 앞에 온다."],"pg":161},"N4-06-Q03":{"id":"N4-06-Q03","lv":"N4","k":"문맥 연습","s":"迷《まよ》わないように、地図《ちず》には道《みち》が赤《あか》く書《か》いて（　）。 その地図《ちず》を返《かえ》したあとも道《みち》が分《わ》かるように、出発前《しゅっぱつまえ》に写真《しゃしん》を撮《と》っておきます。","ops":["おきます","あります","しまいました","います"],"a":1,"f":"迷《まよ》わないように、地図《ちず》には道《みち》が赤《あか》く書《か》いてあります。 その地図《ちず》を返《かえ》したあとも道《みち》が分《わ》かるように、出発前《しゅっぱつまえ》に写真《しゃしん》を撮《と》っておきます。","t":"길을 잃지 않도록 지도에는 길이 빨갛게 그려져 있습니다. 그 지도를 돌려준 뒤에도 길을 알 수 있도록 출발 전에 사진을 찍어 두겠습니다.","y":"타동사 て형 뒤 · 누군가 목적을 갖고 준비해 그 결과가 현재 남아 있어요. 준비된 물건을 が로 나타낼 수 있어요.","r":["다음 일을 위해 미리 함. 나중에 쓸 준비나 편의를 위해 지금 또는 앞으로 어떤 행동을 해 둬요.","","이미 끝냈거나 그만 해 버림. 동작이 끝까지 이루어졌어요. 무엇을 잃거나 잘못했을 때는 아쉬움도 느껴져요.","지금 진행하거나 계속하는 중. 지금 행하는 동작이나 일정 기간 이어지는 상태를 말해요. 이 단원에서는 동작 진행에 주목해요."],"pg":161},"N4-07-Q01":{"id":"N4-07-Q01","lv":"N4","k":"문형 선택","s":"写真《しゃしん》に顔《かお》が入《はい》るように、いすの位置《いち》を少《すこ》し高《たか》（　）。","ops":["になりました","くしました","にしました","くなりました"],"a":1,"f":"写真《しゃしん》に顔《かお》が入《はい》るように、いすの位置《いち》を少《すこ》し高《たか》くしました。","t":"사진에 얼굴이 들어오도록 의자 위치를 조금 높였습니다.","y":"い형용사의 마지막 い를 떼고 연결 · 행위자가 물건의 크기나 맛 등을 바꿨음을 말해요. 바꾼 대상은 보통 を로 표시해요.","r":["신분·상태가 그렇게 됨. 직업이나 상태가 달라져 새로운 신분이나 모습이 되었음을 나타내요.","","특정 상태나 선택으로 정함. 기준에 맞게 바꾸거나 여러 선택지 중 하나로 정한 일을 나타내요.","성질이 그렇게 변함. 온도·길이·밝기 등의 변화를 상태 자체의 변화로 설명해요."],"pg":162},"N4-07-Q02":{"id":"N4-07-Q02","lv":"N4","k":"문장 배열","s":"人《ひと》の＿＿ ＿＿ ＿＿ ★。","ops":["海辺《うみべ》の町《まち》も","になりました","夕方《ゆうがた》にはにぎやかでなくなり、静《しず》か","多《おお》かった"],"a":1,"f":"人《ひと》の多《おお》かった海辺《うみべ》の町《まち》も夕方《ゆうがた》にはにぎやかでなくなり、静《しず》かになりました。","t":"사람이 많았던 바닷가 마을도 저녁에는 북적임이 가시고 조용해졌습니다.","y":"多かった → 海辺の町も → 夕方にはにぎやかでなくなり、静か → になりました. 직업이나 상태가 달라져 새로운 신분이나 모습이 되었음을 나타내요.","r":["2번째, 「多かった」 다음, 「夕方にはにぎやかでなくなり、静か」 앞에 온다.","","3번째, 「海辺の町も」 다음, 「になりました」 앞에 온다.","1번째, 「海辺の町も」 앞에 온다."],"pg":162},"N4-07-Q03":{"id":"N4-07-Q03","lv":"N4","k":"문맥 연습","s":"秋《あき》になってから、朝《あさ》の散歩《さんぽ》が気持《きも》ちよ（　）。 その散歩道《さんぽみち》にベンチができて、途中《とちゅう》でひと休《やす》みするのも楽《らく》になりました。","ops":["くしました","くなりました","になりました","にしました"],"a":1,"f":"秋《あき》になってから、朝《あさ》の散歩《さんぽ》が気持《きも》ちよくなりました。 その散歩道《さんぽみち》にベンチができて、途中《とちゅう》でひと休《やす》みするのも楽《らく》になりました。","t":"가을이 된 뒤로 아침 산책이 기분 좋아졌습니다. 그 산책길에 벤치가 생겨 중간에 잠시 쉬는 일도 편해졌습니다.","y":"い형용사의 마지막 い를 떼고 연결 · 온도·길이·밝기 등의 변화를 상태 자체의 변화로 설명해요.","r":["성질을 의도적으로 바꿈. 행위자가 물건의 크기나 맛 등을 바꿨음을 말해요. 바꾼 대상은 보통 を로 표시해요.","","신분·상태가 그렇게 됨. 직업이나 상태가 달라져 새로운 신분이나 모습이 되었음을 나타내요.","특정 상태나 선택으로 정함. 기준에 맞게 바꾸거나 여러 선택지 중 하나로 정한 일을 나타내요."],"pg":162},"N4-08-Q01":{"id":"N4-08-Q01","lv":"N4","k":"문형 선택","s":"電車《でんしゃ》の中《なか》で財布《さいふ》を見《み》つけた（　）、弟《おとうと》ではなく私《わたし》です。","ops":["のが","ことができます","のを","のは"],"a":3,"f":"電車《でんしゃ》の中《なか》で財布《さいふ》を見《み》つけたのは、弟《おとうと》ではなく私《わたし》です。","t":"전철 안에서 지갑을 발견한 사람은 동생이 아니라 접니다.","y":"동사 보통형 뒤, 뒤에서 특정 대상을 밝힘 · 누가, 언제, 어느 것이었는지 뒤에서 설명하거나 한정할 때 써요.","r":["어떤 행동이 좋거나 어려움. 행동을 하나의 대상으로 묶고 그것에 대한 선호·능숙함·어려움 등을 말해요.","조건·능력상 실행 가능. 시설이나 제도로 허용된 이용 또는 몸에 익힌 능력을 완결된 표현으로 말해요.","행동을 보거나 잊은 대상. 행위나 장면을 목적어로 삼아요. 누가 실제로 하는 장면을 보았을 때도 써요.",""],"pg":163},"N4-08-Q02":{"id":"N4-08-Q02","lv":"N4","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿できます。","ops":["部屋《へや》を予約《よやく》する","自宅《じたく》のパソコンを","ことが","使《つか》って空《あ》いている"],"a":3,"f":"自宅《じたく》のパソコンを使《つか》って空《あ》いている部屋《へや》を予約《よやく》することができます。","t":"집에 있는 컴퓨터를 사용해 빈방을 예약할 수 있습니다.","y":"自宅のパソコンを → 使って空いている → 部屋を予約する → ことが. 시설이나 제도로 허용된 이용 또는 몸에 익힌 능력을 완결된 표현으로 말해요.","r":["3번째, 「使って空いている」 다음, 「ことが」 앞에 온다.","1번째, 「使って空いている」 앞에 온다.","4번째, 「部屋を予約する」 다음에 온다.",""],"pg":163},"N4-08-Q03":{"id":"N4-08-Q03","lv":"N4","k":"문맥 연습","s":"木工教室《もっこうきょうしつ》で、まず先生《せんせい》が板《いた》を切《き》る（　）見《み》ました。 やり方《かた》を見《み》たあとで、一人《ひとり》ずつ同《おな》じ道具《どうぐ》を使《つか》うことができます。","ops":["のを","のが","ことができます","のは"],"a":0,"f":"木工教室《もっこうきょうしつ》で、まず先生《せんせい》が板《いた》を切《き》るのを見《み》ました。 やり方《かた》を見《み》たあとで、一人《ひとり》ずつ同《おな》じ道具《どうぐ》を使《つか》うことができます。","t":"목공 수업에서 우선 선생님이 판자를 자르는 모습을 봤습니다. 하는 법을 본 뒤에는 한 명씩 같은 도구를 사용할 수 있습니다.","y":"동사 보통형 뒤, 잊다·보다 등의 타동사 앞 · 행위나 장면을 목적어로 삼아요. 누가 실제로 하는 장면을 보았을 때도 써요.","r":["","어떤 행동이 좋거나 어려움. 행동을 하나의 대상으로 묶고 그것에 대한 선호·능숙함·어려움 등을 말해요.","조건·능력상 실행 가능. 시설이나 제도로 허용된 이용 또는 몸에 익힌 능력을 완결된 표현으로 말해요.","어떤 행동을 화제로 특정함. 누가, 언제, 어느 것이었는지 뒤에서 설명하거나 한정할 때 써요."],"pg":163},"N4-09-Q01":{"id":"N4-09-Q01","lv":"N4","k":"문형 선택","s":"日《ひ》によって違《ちが》いますが、昼《ひる》の便《びん》は十二時半《じゅうにじはん》（　）着《つ》きます。","ops":["から","まで","までに","ごろ"],"a":3,"f":"日《ひ》によって違《ちが》いますが、昼《ひる》の便《びん》は十二時半《じゅうにじはん》ごろ着《つ》きます。","t":"날에 따라 다르지만 낮 항공편은 열두 시 반쯤 도착합니다.","y":"시각·날짜 뒤 · 정확한 시각을 특정하지 않고 그 무렵이라고 말해요.","r":["시작 시점. 그때 시작해 뒤로 이어지는 근무·영업·행사 등을 말해요.","동작이 계속되는 끝점. 기다리기·영업·작업처럼 이어지는 일의 마지막 시각을 나타내요.","한 번 마쳐야 할 기한. 제출·도착·반납처럼 끝을 확인할 수 있는 동작의 기한을 정해요.",""],"pg":164},"N4-09-Q02":{"id":"N4-09-Q02","lv":"N4","k":"문장 배열","s":"今《いま》まで★ ＿＿ ＿＿ ＿＿。","ops":["月曜《げつよう》からまた","駅前《えきまえ》の売《う》り場《ば》は来週《らいしゅう》の","利用《りよう》できます","閉《し》まっていた"],"a":3,"f":"今《いま》まで閉《し》まっていた駅前《えきまえ》の売《う》り場《ば》は来週《らいしゅう》の月曜《げつよう》からまた利用《りよう》できます。","t":"지금까지 닫혀 있던 역 앞 매장은 다음 주 월요일부터 다시 이용할 수 있습니다.","y":"閉まっていた → 駅前の売り場は来週の → 月曜からまた → 利用できます. 그때 시작해 뒤로 이어지는 근무·영업·행사 등을 말해요.","r":["3번째, 「駅前の売り場は来週の」 다음, 「利用できます」 앞에 온다.","2번째, 「閉まっていた」 다음, 「月曜からまた」 앞에 온다.","4번째, 「月曜からまた」 다음에 온다.",""],"pg":164},"N4-09-Q03":{"id":"N4-09-Q03","lv":"N4","k":"문맥 연습","s":"裏庭《うらにわ》の鳥《とり》は、ここ数日《すうじつ》、朝六時《あさろくじ》（　）鳴《な》きます。日《ひ》によって少《すこ》しずれます。 今日《きょう》はその鳥《とり》が飛《と》んでいく七時《しちじ》まで、録音《ろくおん》を続《つづ》けました。","ops":["ごろ","から","までに","まで"],"a":0,"f":"裏庭《うらにわ》の鳥《とり》は、ここ数日《すうじつ》、朝六時《あさろくじ》ごろ鳴《な》きます。日《ひ》によって少《すこ》しずれます。 今日《きょう》はその鳥《とり》が飛《と》んでいく七時《しちじ》まで、録音《ろくおん》を続《つづ》けました。","t":"뒷마당의 새는 요 며칠 아침 여섯 시쯤 웁니다. 날에 따라 조금씩 달라요. 오늘은 그 새가 날아가는 일곱 시까지 녹음을 계속했습니다.","y":"시각·날짜 뒤 · 정확한 시각을 특정하지 않고 그 무렵이라고 말해요.","r":["","시작 시점. 그때 시작해 뒤로 이어지는 근무·영업·행사 등을 말해요.","한 번 마쳐야 할 기한. 제출·도착·반납처럼 끝을 확인할 수 있는 동작의 기한을 정해요.","동작이 계속되는 끝점. 기다리기·영업·작업처럼 이어지는 일의 마지막 시각을 나타내요."],"pg":164},"N4-10-Q01":{"id":"N4-10-Q01","lv":"N4","k":"문형 선택","s":"薬局《やっきょく》が昼休《ひるやす》みの（　）、入口《いりぐち》にはずっと「準備中《じゅんびちゅう》」の札《ふだ》が出《で》ています。","ops":["間《あいだ》に","間《あいだ》","前《まえ》に","あとで"],"a":1,"f":"薬局《やっきょく》が昼休《ひるやす》みの間《あいだ》、入口《いりぐち》にはずっと「準備中《じゅんびちゅう》」の札《ふだ》が出《で》ています。","t":"약국의 점심시간 내내 입구에는 ‘준비 중’ 팻말이 걸려 있습니다.","y":"명사＋の·동사 ている 뒤 · 기준 상태가 계속되는 동안 다른 일도 이어져요. 시간 전부를 덮는 표현과 잘 어울려요.","r":["기간 중 어느 한때. 기준 기간 안에 일이 일어나거나 완성돼요. 같은 기간 내내 지속할 필요는 없어요.","","기준 행동보다 먼저. 과거 사건을 말해도 뒤의 기준 동작은 기본형으로 두고 먼저 한 일을 적어요.","기준 행동을 마친 다음. 먼저 기준 행동이 끝나고 그다음 행동을 해요. 두 행동이 붙어 있을 필요는 없어요."],"pg":165},"N4-10-Q02":{"id":"N4-10-Q02","lv":"N4","k":"문장 배열","s":"＿＿ ＿＿ ★ ＿＿渡《わた》します。","ops":["選手《せんしゅ》の","あとで","名前《なまえ》を呼《よ》んだ","係《かかり》の人《ひと》が番号《ばんごう》を"],"a":1,"f":"選手《せんしゅ》の名前《なまえ》を呼《よ》んだあとで係《かかり》の人《ひと》が番号《ばんごう》を渡《わた》します。","t":"선수의 이름을 부른 다음 담당자가 번호표를 건넵니다.","y":"選手の → 名前を呼んだ → あとで → 係の人が番号を. 먼저 기준 행동이 끝나고 그다음 행동을 해요. 두 행동이 붙어 있을 필요는 없어요.","r":["1번째, 「名前を呼んだ」 앞에 온다.","","2번째, 「選手の」 다음, 「あとで」 앞에 온다.","4번째, 「あとで」 다음에 온다."],"pg":165},"N4-10-Q03":{"id":"N4-10-Q03","lv":"N4","k":"문맥 연습","s":"兄《あに》が自転車《じてんしゃ》を直《なお》している（　）、私《わたし》は店《みせ》で新《あたら》しいライトを一《ひと》つ買《か》いました。 修理《しゅうり》が終《お》わったあとで、そのライトをハンドルに付《つ》けました。","ops":["あとで","間《あいだ》に","間《あいだ》","前《まえ》に"],"a":1,"f":"兄《あに》が自転車《じてんしゃ》を直《なお》している間《あいだ》に、私《わたし》は店《みせ》で新《あたら》しいライトを一《ひと》つ買《か》いました。 修理《しゅうり》が終《お》わったあとで、そのライトをハンドルに付《つ》けました。","t":"형이 자전거를 고치는 사이 저는 가게에서 새 전등을 하나 샀습니다. 수리가 끝난 뒤에 그 전등을 핸들에 달았습니다.","y":"명사＋の·동사 ている 뒤 · 기준 기간 안에 일이 일어나거나 완성돼요. 같은 기간 내내 지속할 필요는 없어요.","r":["기준 행동을 마친 다음. 먼저 기준 행동이 끝나고 그다음 행동을 해요. 두 행동이 붙어 있을 필요는 없어요.","","기간 내내 이어짐. 기준 상태가 계속되는 동안 다른 일도 이어져요. 시간 전부를 덮는 표현과 잘 어울려요.","기준 행동보다 먼저. 과거 사건을 말해도 뒤의 기준 동작은 기본형으로 두고 먼저 한 일을 적어요."],"pg":165},"N4-11-Q01":{"id":"N4-11-Q01","lv":"N4","k":"문형 선택","s":"最後《さいご》の一枚《いちまい》に住所《じゅうしょ》を書《か》いて、ようやく年賀状《ねんがじょう》を書《か》き（　）。","ops":["続《つづ》けました","直《なお》しました","始《はじ》めました","終《お》わりました"],"a":3,"f":"最後《さいご》の一枚《いちまい》に住所《じゅうしょ》を書《か》いて、ようやく年賀状《ねんがじょう》を書《か》き終《お》わりました。","t":"마지막 한 장에 주소를 쓰고서야 연하장을 다 썼습니다.","y":"동사 ます형에서 ます를 떼고 연결 · 읽기·쓰기처럼 끝이 있는 동작을 마지막까지 마친 시점에 써요.","r":["멈추지 않고 계속함. 중간에 그치지 않거나 일정한 행동을 꾸준히 이어 간 기간에 주목해요.","고치기 위해 다시 함. 이미 한 일의 결과가 마음에 들지 않거나 틀려서 다시 해요.","동작을 시작함. 전에는 하지 않던 동작이 새로 시작되는 시점을 나타내요.",""],"pg":166},"N4-11-Q02":{"id":"N4-11-Q02","lv":"N4","k":"문장 배열","s":"★ ＿＿ ＿＿ ＿＿ました。","ops":["向《む》かい風《かぜ》の中《なか》でも走《はし》り","選手《せんしゅ》は","続《つづ》け","駅伝《えきでん》の"],"a":3,"f":"駅伝《えきでん》の選手《せんしゅ》は向《む》かい風《かぜ》の中《なか》でも走《はし》り続《つづ》けました。","t":"역전 마라톤 선수는 맞바람 속에서도 계속 달렸습니다.","y":"駅伝の → 選手は → 向かい風の中でも走り → 続け. 중간에 그치지 않거나 일정한 행동을 꾸준히 이어 간 기간에 주목해요.","r":["3번째, 「選手は」 다음, 「続け」 앞에 온다.","2번째, 「駅伝の」 다음, 「向かい風の中でも走り」 앞에 온다.","4번째, 「向かい風の中でも走り」 다음에 온다.",""],"pg":166},"N4-11-Q03":{"id":"N4-11-Q03","lv":"N4","k":"문맥 연습","s":"劇《げき》の最初《さいしょ》のせりふが聞《き》こえなかったので、役者《やくしゃ》が大《おお》きな声《こえ》で言《い》い（　）。 今度《こんど》は後《うし》ろの人《ひと》にもよく聞《き》こえ、役者《やくしゃ》は最後《さいご》まで止《と》まらずに演《えん》じ続《つづ》けました。","ops":["直《なお》しました","続《つづ》けました","終《お》わりました","始《はじ》めました"],"a":0,"f":"劇《げき》の最初《さいしょ》のせりふが聞《き》こえなかったので、役者《やくしゃ》が大《おお》きな声《こえ》で言《い》い直《なお》しました。 今度《こんど》は後《うし》ろの人《ひと》にもよく聞《き》こえ、役者《やくしゃ》は最後《さいご》まで止《と》まらずに演《えん》じ続《つづ》けました。","t":"연극의 첫 대사가 들리지 않아 배우가 큰 소리로 다시 말했습니다. 이번에는 뒤쪽 관객에게도 잘 들렸고 배우는 끝까지 멈추지 않고 계속 연기했습니다.","y":"동사 ます형에서 ます를 떼고 연결 · 이미 한 일의 결과가 마음에 들지 않거나 틀려서 다시 해요.","r":["","멈추지 않고 계속함. 중간에 그치지 않거나 일정한 행동을 꾸준히 이어 간 기간에 주목해요.","하던 일을 끝냄. 읽기·쓰기처럼 끝이 있는 동작을 마지막까지 마친 시점에 써요.","동작을 시작함. 전에는 하지 않던 동작이 새로 시작되는 시점을 나타내요."],"pg":166},"N4-12-Q01":{"id":"N4-12-Q01","lv":"N4","k":"문형 선택","s":"母《はは》が来《く》るのが楽《たの》しみで、料理《りょうり》を作《つく》り（　）。冷蔵庫《れいぞうこ》に入《はい》りません。","ops":["にくい","やすい","方《かた》","すぎました"],"a":3,"f":"母《はは》が来《く》るのが楽《たの》しみで、料理《りょうり》を作《つく》りすぎました。冷蔵庫《れいぞうこ》に入《はい》りません。","t":"어머니가 오시는 것이 기뻐 요리를 너무 많이 만들었습니다. 냉장고에 다 안 들어갑니다.","y":"동사 ます형 어간 뒤 · 필요하거나 바라는 정도를 넘어 행동해서 후회하거나 결과가 생겨요.","r":["하기 어렵거나 잘 일어나지 않음. 물건의 성질이나 상황 때문에 어떤 동작이 쉽지 않아요.","하기 쉽거나 잘 일어남. 구조나 조건 덕분에 행동하기 쉽거나 변화가 쉽게 생겨요.","어떤 동작을 하는 방법. 행동하는 방법을 명사로 만들어요. 読み方는 읽는 방법이에요.",""],"pg":167},"N4-12-Q02":{"id":"N4-12-Q02","lv":"N4","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿です。","ops":["にくい","箱《はこ》の","小《ちい》さなボタンは押《お》し","底《そこ》にある"],"a":3,"f":"箱《はこ》の底《そこ》にある小《ちい》さなボタンは押《お》しにくいです。","t":"상자 밑바닥에 있는 작은 버튼은 누르기 어렵습니다.","y":"箱の → 底にある → 小さなボタンは押し → にくい. 물건의 성질이나 상황 때문에 어떤 동작이 쉽지 않아요.","r":["4번째, 「小さなボタンは押し」 다음에 온다.","1번째, 「底にある」 앞에 온다.","3번째, 「底にある」 다음, 「にくい」 앞에 온다.",""],"pg":167},"N4-12-Q03":{"id":"N4-12-Q03","lv":"N4","k":"문맥 연습","s":"さっき、棚《たな》のねじを強《つよ》く締《し》めすぎました。木《き》が少《すこ》し割《わ》れました。 同《おな》じ失敗《しっぱい》をしないよう、父《ちち》にねじの締《し》め（　）を教《おし》わりました。","ops":["にくい","すぎました","方《かた》","やすい"],"a":2,"f":"さっき、棚《たな》のねじを強《つよ》く締《し》めすぎました。木《き》が少《すこ》し割《わ》れました。 同《おな》じ失敗《しっぱい》をしないよう、父《ちち》にねじの締《し》め方《かた》を教《おし》わりました。","t":"조금 전 선반의 나사를 너무 세게 조였습니다. 나무가 조금 갈라졌습니다. 같은 실수를 하지 않도록 아버지께 나사 조이는 법을 배웠습니다.","y":"동사 ます형 어간 뒤. 여기서는 かた로 읽음 · 행동하는 방법을 명사로 만들어요. 読み方는 읽는 방법이에요.","r":["하기 어렵거나 잘 일어나지 않음. 물건의 성질이나 상황 때문에 어떤 동작이 쉽지 않아요.","행동이 적정량을 넘김. 필요하거나 바라는 정도를 넘어 행동해서 후회하거나 결과가 생겨요.","","하기 쉽거나 잘 일어남. 구조나 조건 덕분에 행동하기 쉽거나 변화가 쉽게 생겨요."],"pg":167},"N4-13-Q01":{"id":"N4-13-Q01","lv":"N4","k":"문형 선택","s":"全員《ぜんいん》にまんべんなく行《い》くよう、資料《しりょう》を一部《いちぶ》（　）渡《わた》しました。","ops":["しか","ずつ","も","だけ"],"a":1,"f":"全員《ぜんいん》にまんべんなく行《い》くよう、資料《しりょう》を一部《いちぶ》ずつ渡《わた》しました。","t":"모두가 골고루 받도록 자료를 한 부씩 건넸습니다.","y":"수량 뒤 · 한 사람마다 또는 한 번마다 같은 수량을 배분하거나 일정한 양씩 변화시켜요.","r":["뒤의 부정 서술과 함께 범위를 한정합니다. 그것밖에 없다는 제한. 기대에 못 미치는 작은 수량이나 제한된 선택을 부정형과 함께 말해요.","","그렇게나 많다는 강조. 구체적인 수량을 보고 예상보다 많다고 판단해요. 여기서는 ‘또한’의 뜻과 구분해요.","해당 수량만 한정. 지정한 양이나 대상을 한정해요. 긍정문·부정문 모두 가능해요."],"pg":168},"N4-13-Q02":{"id":"N4-13-Q02","lv":"N4","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿ません。","ops":["箱《はこ》に入《い》れられる空《あ》き缶《かん》の","数《かず》は三本《さんぼん》しか","あり","この"],"a":0,"f":"この箱《はこ》に入《い》れられる空《あ》き缶《かん》の数《かず》は三本《さんぼん》しかありません。","t":"이 상자에 넣을 수 있는 빈 캔의 수는 세 개밖에 되지 않습니다.","y":"この → 箱に入れられる空き缶の → 数は三本しか → あり. 기대에 못 미치는 작은 수량이나 제한된 선택을 부정형과 함께 말해요.","r":["","3번째, 「箱に入れられる空き缶の」 다음, 「あり」 앞에 온다.","4번째, 「数は三本しか」 다음에 온다.","1번째, 「箱に入れられる空き缶の」 앞에 온다."],"pg":168},"N4-13-Q03":{"id":"N4-13-Q03","lv":"N4","k":"문맥 연습","s":"消《け》しゴムを配《くば》りたいのに、引《ひ》き出《だ》しには二《ふた》つ（　）ありませんでした。 そこで、店《みせ》で買《か》い足《た》し、子《こ》ども一人《ひとり》に一《ひと》つずつ渡《わた》しました。","ops":["だけ","も","しか","ずつ"],"a":2,"f":"消《け》しゴムを配《くば》りたいのに、引《ひ》き出《だ》しには二《ふた》つしかありませんでした。 そこで、店《みせ》で買《か》い足《た》し、子《こ》ども一人《ひとり》に一《ひと》つずつ渡《わた》しました。","t":"지우개를 나눠 주려는데 서랍에는 두 개밖에 없었습니다. 그래서 가게에서 더 산 다음 아이 한 명에게 하나씩 건넸습니다.","y":"수량·명사 뒤, 뒤에는 부정형 · 기대에 못 미치는 작은 수량이나 제한된 선택을 부정형과 함께 말해요.","r":["해당 수량만 한정. 지정한 양이나 대상을 한정해요. 긍정문·부정문 모두 가능해요.","그렇게나 많다는 강조. 구체적인 수량을 보고 예상보다 많다고 판단해요. 여기서는 ‘또한’의 뜻과 구분해요.","","같은 양으로 나눔. 한 사람마다 또는 한 번마다 같은 수량을 배분하거나 일정한 양씩 변화시켜요."],"pg":168},"N4-14-Q01":{"id":"N4-14-Q01","lv":"N4","k":"문형 선택","s":"練習《れんしゅう》ではよく声《こえ》が出《で》ましたが、本番《ほんばん》では練習《れんしゅう》のとき（　）出《で》ませんでした。","ops":["のほうが","の中《なか》で","ほど","より"],"a":2,"f":"練習《れんしゅう》ではよく声《こえ》が出《で》ましたが、本番《ほんばん》では練習《れんしゅう》のときほど出《で》ませんでした。","t":"연습 때는 목소리가 잘 나왔지만 공연에서는 연습 때만큼 나오지 않았습니다.","y":"기준 명사 뒤, 비교에서는 부정형과 호응 · 기준 대상의 정도에는 이르지 않는다는 뜻을 만들어 줘요.","r":["두 대상 중 성질이 더한 쪽. 두 가지 중 어느 쪽이 더 좋은지·빠른지 말할 때 그쪽을 지목해요.","여럿을 비교할 범위. 여럿 가운데 가장 두드러진 하나를 고를 때 그 범위를 먼저 밝혀요.","","비교의 기준점. 다른 대상의 성질을 기준보다 높거나 낮다고 말해요. 앞 명사가 기준이에요."],"pg":169},"N4-14-Q02":{"id":"N4-14-Q02","lv":"N4","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿います。","ops":["して","二枚《にまい》の写真《しゃしん》を比《くら》べると、","顔《かお》が明《あか》るく写《うつ》った","右《みぎ》の写真《しゃしん》のほうがはっきり"],"a":2,"f":"二枚《にまい》の写真《しゃしん》を比《くら》べると、顔《かお》が明《あか》るく写《うつ》った右《みぎ》の写真《しゃしん》のほうがはっきりしています。","t":"사진 두 장을 비교하면 얼굴이 밝게 찍힌 오른쪽 사진 쪽이 더 선명합니다.","y":"二枚の写真を比べると、 → 顔が明るく写った → 右の写真のほうがはっきり → して. 두 가지 중 어느 쪽이 더 좋은지·빠른지 말할 때 그쪽을 지목해요.","r":["4번째, 「右の写真のほうがはっきり」 다음에 온다.","1번째, 「顔が明るく写った」 앞에 온다.","","3번째, 「顔が明るく写った」 다음, 「して」 앞에 온다."],"pg":169},"N4-14-Q03":{"id":"N4-14-Q03","lv":"N4","k":"문맥 연습","s":"今日《きょう》の見学先《けんがくさき》（　）、全員《ぜんいん》が初《はじ》めて行《い》く場所《ばしょ》は水族館《すいぞくかん》です。 そこで回《まわ》れるコースが二《ふた》つあり、子《こ》どもには短《みじか》いコースのほうが向《む》いています。","ops":["の中《なか》で","のほうが","より","ほど"],"a":0,"f":"今日《きょう》の見学先《けんがくさき》の中《なか》で、全員《ぜんいん》が初《はじ》めて行《い》く場所《ばしょ》は水族館《すいぞくかん》です。 そこで回《まわ》れるコースが二《ふた》つあり、子《こ》どもには短《みじか》いコースのほうが向《む》いています。","t":"오늘 견학할 곳들 중 모두가 처음 가는 장소는 수족관입니다. 그곳에서 돌 수 있는 코스가 두 개 있는데 아이들에게는 짧은 코스 쪽이 더 적합합니다.","y":"범위를 나타내는 명사 뒤 · 여럿 가운데 가장 두드러진 하나를 고를 때 그 범위를 먼저 밝혀요.","r":["","두 대상 중 성질이 더한 쪽. 두 가지 중 어느 쪽이 더 좋은지·빠른지 말할 때 그쪽을 지목해요.","비교의 기준점. 다른 대상의 성질을 기준보다 높거나 낮다고 말해요. 앞 명사가 기준이에요.","기준만큼에 미치지 못함. 기준 대상의 정도에는 이르지 않는다는 뜻을 만들어 줘요."],"pg":169},"N4-15-Q01":{"id":"N4-15-Q01","lv":"N4","k":"문형 선택","s":"朝《あさ》の支度《したく》を急《いそ》いでいるとき、この鏡《かがみ》は後《うし》ろの髪《かみ》を見《み》る（　）役立《やくだ》ちます。","ops":["に","のに","について","ように"],"a":1,"f":"朝《あさ》の支度《したく》を急《いそ》いでいるとき、この鏡《かがみ》は後《うし》ろの髪《かみ》を見《み》るのに役立《やくだ》ちます。","t":"아침에 급히 준비할 때 이 거울은 뒷머리를 보는 데 도움이 됩니다.","y":"동사 사전형 뒤, 도구·시간·편의 표현과 연결 · 그 일을 하는 데 무엇이 편리하거나 얼마나 걸리는지를 말해요. 이때 のに에는 역접 뜻이 없어요.","r":["이동해서 하려는 일. 놀러 가기·마중하러 오기처럼 어떤 장소로 움직이는 목적을 밝히세요.","","について는 논의하는 주제를 이끄는 표현입니다. 여기는 見る 동작에 거울이 유용하다는 문장입니다.","바라는 결과가 가능하도록. 보이거나 들리는 상태, 잊지 않기 같은 결과를 얻기 위해 하는 행동을 말해요."],"pg":170},"N4-15-Q02":{"id":"N4-15-Q02","lv":"N4","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★使《つか》います。","ops":["駅前《えきまえ》の","野菜《やさい》を作《つく》るのに","狭《せま》い土地《とち》で","この箱《はこ》を"],"a":3,"f":"駅前《えきまえ》の狭《せま》い土地《とち》で野菜《やさい》を作《つく》るのにこの箱《はこ》を使《つか》います。","t":"역 앞 좁은 땅에서 채소를 기르는 데 이 상자를 씁니다.","y":"駅前の → 狭い土地で → 野菜を作るのに → この箱を. 그 일을 하는 데 무엇이 편리하거나 얼마나 걸리는지를 말해요. 이때 のに에는 역접 뜻이 없어요.","r":["1번째, 「狭い土地で」 앞에 온다.","3번째, 「狭い土地で」 다음, 「この箱を」 앞에 온다.","2번째, 「駅前の」 다음, 「野菜を作るのに」 앞에 온다.",""],"pg":170},"N4-15-Q03":{"id":"N4-15-Q03","lv":"N4","k":"문맥 연습","s":"誰《だれ》も取《と》り違《ちが》えないように、私《わたし》は自分《じぶん》の傘《かさ》の持《も》ち手《て》に名前《なまえ》を書《か》きました。 名前《なまえ》に気《き》づいた人《ひと》が、翌日《よくじつ》その傘《かさ》を届《とど》け（　）来《き》てくれました。","ops":["ために","のに","に","ように"],"a":2,"f":"誰《だれ》も取《と》り違《ちが》えないように、私《わたし》は自分《じぶん》の傘《かさ》の持《も》ち手《て》に名前《なまえ》を書《か》きました。 名前《なまえ》に気《き》づいた人《ひと》が、翌日《よくじつ》その傘《かさ》を届《とど》けに来《き》てくれました。","t":"아무도 우산을 바꿔 가져가지 않도록 저는 제 우산 손잡이에 이름을 썼습니다. 이름을 알아본 분이 다음 날 그 우산을 돌려주러 와 주셨습니다.","y":"동사 ます형 어간 뒤, 이동 동사와 연결 · 놀러 가기·마중하러 오기처럼 어떤 장소로 움직이는 목적을 밝히세요.","r":["의도적 행동에서는 목적을, 원인 문맥에서는 이유를 나타낼 수 있습니다. 스스로 실현하려는 목적. 무엇을 이루려고 의도적으로 행동하는지를 밝혀요. 같은 사람이 목표를 세우고 행동하는 예가 많아요.","하는 데 필요한 용도·비용. 그 일을 하는 데 무엇이 편리하거나 얼마나 걸리는지를 말해요. 이때 のに에는 역접 뜻이 없어요.","","바라는 결과가 가능하도록. 보이거나 들리는 상태, 잊지 않기 같은 결과를 얻기 위해 하는 행동을 말해요."],"pg":170},"N4-16-Q01":{"id":"N4-16-Q01","lv":"N4","k":"문형 선택","s":"この仕事《しごと》は面白《おもしろ》い（　）、いろいろな町《まち》にも行《い》けるので続《つづ》けたいです。","ops":["のに","ので","ても","し"],"a":3,"f":"この仕事《しごと》は面白《おもしろ》いし、いろいろな町《まち》にも行《い》けるので続《つづ》けたいです。","t":"이 일은 재미있기도 하고 다양한 마을에도 갈 수 있어서 계속하고 싶습니다.","y":"보통형 뒤, 명사·な형용사는 だし · 몇 가지 이유나 특징 중 하나를 제시하고 다른 이유를 더하거나 결론을 내려요.","r":["앞 내용에서 예상할 수 있는 결과와 뒤의 사실이 어긋날 때 쓸 수 있습니다. 사실과 다른 기대의 결과. 앞 내용이 사실인데도 예상과 다른 일이 생겨 놀라움이나 불만을 드러내요.","이유·배경 제시. 사정이나 상황이 뒤 행동의 자연스러운 배경이 돼요.","앞의 조건을 인정하더라도 뒤의 내용이 성립함을 잇습니다. 가정해도 결과가 같음. 그런 일이 생기는 경우까지 포함해도 뒤의 판단은 달라지지 않아요.",""],"pg":171},"N4-16-Q02":{"id":"N4-16-Q02","lv":"N4","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿ぬれています。","ops":["外《そと》に","干《ほ》してから","三時間《さんじかん》もたったのに、","シャツはまだ"],"a":1,"f":"外《そと》に干《ほ》してから三時間《さんじかん》もたったのに、シャツはまだぬれています。","t":"밖에 넌 뒤 세 시간이나 지났는데도 셔츠는 아직 젖어 있습니다.","y":"外に → 干してから → 三時間もたったのに、 → シャツはまだ. 앞 내용이 사실인데도 예상과 다른 일이 생겨 놀라움이나 불만을 드러내요.","r":["1번째, 「干してから」 앞에 온다.","","3번째, 「干してから」 다음, 「シャツはまだ」 앞에 온다.","4번째, 「三時間もたったのに、」 다음에 온다."],"pg":171},"N4-16-Q03":{"id":"N4-16-Q03","lv":"N4","k":"문맥 연습","s":"犬《いぬ》の名前《なまえ》を何度《なんど》も呼《よ》んだ（　）、犬《いぬ》は走《はし》ってきませんでした。 次《つぎ》はすぐ来《こ》なくても、大声《おおごえ》を出《だ》さずに待《ま》ってみます。","ops":["ても","のに","し","ので"],"a":1,"f":"犬《いぬ》の名前《なまえ》を何度《なんど》も呼《よ》んだのに、犬《いぬ》は走《はし》ってきませんでした。 次《つぎ》はすぐ来《こ》なくても、大声《おおごえ》を出《だ》さずに待《ま》ってみます。","t":"개의 이름을 몇 번이나 불렀는데도 개는 달려오지 않았습니다. 다음에는 금방 오지 않더라도 큰 소리 내지 않고 기다려 보겠습니다.","y":"보통형 뒤. 명사·な형용사 현재 긍정은 な＋のに · 앞 내용이 사실인데도 예상과 다른 일이 생겨 놀라움이나 불만을 드러내요.","r":["앞의 조건을 인정하더라도 뒤의 내용이 성립함을 잇습니다. 가정해도 결과가 같음. 그런 일이 생기는 경우까지 포함해도 뒤의 판단은 달라지지 않아요.","","근거·장점 등을 나열. 몇 가지 이유나 특징 중 하나를 제시하고 다른 이유를 더하거나 결론을 내려요.","이유·배경 제시. 사정이나 상황이 뒤 행동의 자연스러운 배경이 돼요."],"pg":171},"N4-17-Q01":{"id":"N4-17-Q01","lv":"N4","k":"문형 선택","s":"「宿《やど》を探《さが》しています。」「安《やす》い宿《やど》（　）、坂《さか》の下《した》に一軒《いっけん》ありますよ。」","ops":["なら","と","たら","ば"],"a":0,"f":"「宿《やど》を探《さが》しています。」「安《やす》い宿《やど》なら、坂《さか》の下《した》に一軒《いっけん》ありますよ。」","t":"“숙소를 찾고 있어요.” “저렴한 숙소라면 언덕 아래에 한 곳 있어요.”","y":"보통형·명사 뒤 · 상대가 제시한 계획이나 화제를 전제로 필요한 조언을 먼저 할 수도 있어요.","r":["","그 조건이면 으레 생기는 결과. 기계의 작동이나 늘 일어나는 현상을 말해요. 뒤에 새로운 부탁을 놓는 조건과 구별해요.","특정 일이 이루어진 다음. 앞일의 성립을 기다렸다가 뒤 행동·부탁을 이어 갈 때 써요.","요건이 충족될 경우. 가능·판단이 성립하기 위한 요건을 나타내요. い형용사는 い를 けれ로 바꿔요."],"pg":172},"N4-17-Q02":{"id":"N4-17-Q02","lv":"N4","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿使《つか》えます。","ops":["線《せん》の長《なが》さが等《ひと》しければ、","上下《じょうげ》に","この箱《はこ》に","引《ひ》いてある二《に》本《ぽん》の"],"a":3,"f":"上下《じょうげ》に引《ひ》いてある二《に》本《ぽん》の線《せん》の長《なが》さが等《ひと》しければ、この箱《はこ》に使《つか》えます。","t":"위아래로 그어 놓은 두 선의 길이가 같으면 이 상자에 쓸 수 있습니다.","y":"上下に → 引いてある二本の → 線の長さが等しければ、 → この箱に. 가능·판단이 성립하기 위한 요건을 나타내요. い형용사는 い를 けれ로 바꿔요.","r":["3번째, 「引いてある二本の」 다음, 「この箱に」 앞에 온다.","1번째, 「引いてある二本の」 앞에 온다.","4번째, 「線の長さが等しければ、」 다음에 온다.",""],"pg":172},"N4-17-Q03":{"id":"N4-17-Q03","lv":"N4","k":"문맥 연습","s":"「夕日《ゆうひ》を撮《と》りたいです。」「夕日《ゆうひ》の写真《しゃしん》なら、西《にし》の橋《はし》がおすすめです。」 その橋《はし》では晴《は》れた夕方《ゆうがた》になる（　）、川面《かわも》が赤《あか》く光《ひか》ります。","ops":["と","たら","ば","なら"],"a":0,"f":"「夕日《ゆうひ》を撮《と》りたいです。」「夕日《ゆうひ》の写真《しゃしん》なら、西《にし》の橋《はし》がおすすめです。」 その橋《はし》では晴《は》れた夕方《ゆうがた》になると、川面《かわも》が赤《あか》く光《ひか》ります。","t":"“노을을 찍고 싶어요.” “노을 사진이라면 서쪽 다리를 추천해요.” 그 다리에서는 날이 맑은 저녁이 되면 강 표면이 붉게 빛납니다.","y":"동사 사전형·ない형 뒤 · 기계의 작동이나 늘 일어나는 현상을 말해요. 뒤에 새로운 부탁을 놓는 조건과 구별해요.","r":["","특정 일이 이루어진 다음. 앞일의 성립을 기다렸다가 뒤 행동·부탁을 이어 갈 때 써요.","요건이 충족될 경우. 가능·판단이 성립하기 위한 요건을 나타내요. い형용사는 い를 けれ로 바꿔요.","받아들인 전제에 따른 조언. 상대가 제시한 계획이나 화제를 전제로 필요한 조언을 먼저 할 수도 있어요."],"pg":172},"N4-18-Q01":{"id":"N4-18-Q01","lv":"N4","k":"문형 선택","s":"地図《ちず》ではこの道《みち》のつき当《あ》たりです。あと十《じゅう》メートルで郵便局《ゆうびんきょく》が見《み》える（　）。","ops":["そうな","そうです","かもしれません","はずです"],"a":3,"f":"地図《ちず》ではこの道《みち》のつき当《あ》たりです。あと十《じゅう》メートルで郵便局《ゆうびんきょく》が見《み》えるはずです。","t":"지도에는 이 길 막다른 곳에 있습니다. 십 미터만 더 가면 우체국이 보일 겁니다.","y":"보통형, 명사＋の, な형용사＋な 뒤 · 알고 있는 일정·규칙·사정에 비추어 그러할 것으로 판단해요.","r":["겉으로 볼 때 그런 듯한 모습. 눈에 보이는 인상을 뒤의 명사에 연결해요. 「眠そうな顔」는 졸려 보이는 얼굴이에요.","다른 곳에서 들은 정보. 누가 말했다거나 안내에 나왔다는 출처를 바탕으로 원래 내용을 전해요.","확실하지 않은 가능성. 판단을 유보하고 여러 가능성 가운데 하나를 말해요.",""],"pg":173},"N4-18-Q02":{"id":"N4-18-Q02","lv":"N4","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★あるかもしれません。","ops":["もしかすると","袋《ふくろ》が見当《みあ》たりません。","黒《くろ》い","まだ車《くるま》の中《なか》に"],"a":3,"f":"黒《くろ》い袋《ふくろ》が見当《みあ》たりません。もしかするとまだ車《くるま》の中《なか》にあるかもしれません。","t":"검은 봉지가 보이지 않습니다. 어쩌면 아직 차 안에 있을지도 모릅니다.","y":"黒い → 袋が見当たりません。 → もしかすると → まだ車の中に. 판단을 유보하고 여러 가능성 가운데 하나를 말해요.","r":["3번째, 「袋が見当たりません。」 다음, 「まだ車の中に」 앞에 온다.","2번째, 「黒い」 다음, 「もしかすると」 앞에 온다.","1번째, 「袋が見当たりません。」 앞에 온다.",""],"pg":173},"N4-18-Q03":{"id":"N4-18-Q03","lv":"N4","k":"문맥 연습","s":"体育館《たいいくかん》の係《かかり》の人《ひと》によると、日曜《にちよう》は大会《たいかい》で一日《ついたち》貸《か》し切《き》りだ（　）。 別《べつ》の練習場所《れんしゅうばしょ》はまだ探《さが》しているので、練習《れんしゅう》は来週《らいしゅう》になるかもしれません。","ops":["そうな","そうです","はずです","かもしれません"],"a":1,"f":"体育館《たいいくかん》の係《かかり》の人《ひと》によると、日曜《にちよう》は大会《たいかい》で一日《ついたち》貸《か》し切《き》りだそうです。 別《べつ》の練習場所《れんしゅうばしょ》はまだ探《さが》しているので、練習《れんしゅう》は来週《らいしゅう》になるかもしれません。","t":"체육관 담당자에 따르면 일요일은 대회 때문에 종일 대관한다고 합니다. 다른 연습 장소를 아직 찾고 있어서 연습은 다음 주가 될지도 모릅니다.","y":"전언은 보통형 뒤. 명사·な형용사 현재 긍정은 だ 뒤 · 누가 말했다거나 안내에 나왔다는 출처를 바탕으로 원래 내용을 전해요.","r":["겉으로 볼 때 그런 듯한 모습. 눈에 보이는 인상을 뒤의 명사에 연결해요. 「眠そうな顔」는 졸려 보이는 얼굴이에요.","","근거가 있어 당연한 예상. 알고 있는 일정·규칙·사정에 비추어 그러할 것으로 판단해요.","확실하지 않은 가능성. 판단을 유보하고 여러 가능성 가운데 하나를 말해요."],"pg":173},"N4-19-Q01":{"id":"N4-19-Q01","lv":"N4","k":"문형 선택","s":"家《いえ》にあるものを使《つか》いたいので、新《あたら》しい食器《しょっき》は買《か》わない（　）。","ops":["ようになりました","ようにしています","ことにしました","ことになりました"],"a":2,"f":"家《いえ》にあるものを使《つか》いたいので、新《あたら》しい食器《しょっき》は買《か》わないことにしました。","t":"집에 있는 것을 쓰고 싶어서 새로운 식기는 사지 않기로 했습니다.","y":"동사 사전형·ない형 뒤 · 다른 선택지도 두고 당사자가 하거나 하지 않겠다고 마음을 정해요.","r":["전과 다른 능력·상태가 됨. 과거와 비교해 가능해졌거나 새로운 상태·습관이 자리 잡은 결과를 말해요.","의식적으로 계속 실천함. 스스로 노력해 반복하거나 피하는 현재의 습관을 말해요.","","일정·규칙으로 정해짐. 단체의 결정이나 사정에 따라 어떤 일이 정해졌음을 전달해요."],"pg":174},"N4-19-Q02":{"id":"N4-19-Q02","lv":"N4","k":"문장 배열","s":"＿＿ ＿＿ ★ ＿＿なりました。","ops":["この","映画《えいが》の","上映《じょうえい》は市《し》の決定《けってい》で来月《らいげつ》に延《の》ばす","ことに"],"a":2,"f":"この映画《えいが》の上映《じょうえい》は市《し》の決定《けってい》で来月《らいげつ》に延《の》ばすことになりました。","t":"이 영화의 상영은 시의 결정으로 다음 달로 미루기로 정해졌습니다.","y":"この → 映画の → 上映は市の決定で来月に延ばす → ことに. 단체의 결정이나 사정에 따라 어떤 일이 정해졌음을 전달해요.","r":["1번째, 「映画の」 앞에 온다.","2번째, 「この」 다음, 「上映は市の決定で来月に延ばす」 앞에 온다.","","4번째, 「上映は市の決定で来月に延ばす」 다음에 온다."],"pg":174},"N4-19-Q03":{"id":"N4-19-Q03","lv":"N4","k":"문맥 연습","s":"病院《びょういん》の方針《ほうしん》で、明日《あした》からお見舞《みま》いには予約《よやく》が要《い》る（　）。 同《おな》じお知《し》らせによると、今《いま》までは電話《でんわ》だけでしたがネットからも予約《よやく》できるようになりました。","ops":["ことにしました","ようになりました","ようにしています","ことになりました"],"a":3,"f":"病院《びょういん》の方針《ほうしん》で、明日《あした》からお見舞《みま》いには予約《よやく》が要《い》ることになりました。 同《おな》じお知《し》らせによると、今《いま》までは電話《でんわ》だけでしたがネットからも予約《よやく》できるようになりました。","t":"병원의 방침으로 내일부터 병문안에는 예약이 필요하게 되었습니다. 같은 안내에 따르면 지금까지는 전화로만 가능했지만 인터넷으로도 예약할 수 있게 되었습니다.","y":"동사 사전형·ない형 뒤 · 단체의 결정이나 사정에 따라 어떤 일이 정해졌음을 전달해요.","r":["내가 선택해 결정함. 다른 선택지도 두고 당사자가 하거나 하지 않겠다고 마음을 정해요.","전과 다른 능력·상태가 됨. 과거와 비교해 가능해졌거나 새로운 상태·습관이 자리 잡은 결과를 말해요.","의식적으로 계속 실천함. 스스로 노력해 반복하거나 피하는 현재의 습관을 말해요.",""],"pg":174},"N4-20-Q01":{"id":"N4-20-Q01","lv":"N4","k":"문형 선택","s":"実験《じっけん》はこれからです。今《いま》、最初《さいしょ》の準備《じゅんび》を（　）。まだ箱《はこ》も開《あ》けていません。","ops":["したばかりです","したところです","しているところです","するところです"],"a":3,"f":"実験《じっけん》はこれからです。今《いま》、最初《さいしょ》の準備《じゅんび》をするところです。まだ箱《はこ》も開《あ》けていません。","t":"실험은 이제부터예요. 지금 첫 준비를 막 시작하려는 참입니다. 아직 상자도 안 열었습니다.","y":"동작을 뜻하는 명사＋するところ · 아직 그 행동을 시작하지 않았고 바로 앞에 둔 시점이에요.","r":["얼마 안 됐다고 느낌. 며칠이나 몇 주가 지나도 말하는 사람이 보기에는 최근이라는 점을 나타내요.","바로 방금 끝낸 시점. 그 행동이 끝난 직후를 정확한 기준 시점으로 삼아요.","지금 한창 하는 중. 질문을 받은 바로 그때 동작이 실제로 진행 중이에요.",""],"pg":175},"N4-20-Q02":{"id":"N4-20-Q02","lv":"N4","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿ところです。","ops":["町《まち》の人《ひと》が今《いま》","みんなで公園《こうえん》の掃除《そうじ》を","集《あつ》めているのは落《お》ち葉《ば》です。","している"],"a":2,"f":"町《まち》の人《ひと》が今《いま》集《あつ》めているのは落《お》ち葉《ば》です。みんなで公園《こうえん》の掃除《そうじ》をしているところです。","t":"동네 사람들이 지금 모으고 있는 것은 낙엽이에요. 모두 함께 공원을 청소하는 중입니다.","y":"町の人が今 → 集めているのは落ち葉です。 → みんなで公園の掃除を → している. 질문을 받은 바로 그때 동작이 실제로 진행 중이에요.","r":["1번째, 「集めているのは落ち葉です。」 앞에 온다.","3번째, 「集めているのは落ち葉です。」 다음, 「している」 앞에 온다.","","4번째, 「みんなで公園の掃除を」 다음에 온다."],"pg":175},"N4-20-Q03":{"id":"N4-20-Q03","lv":"N4","k":"문맥 연습","s":"練習《れんしゅう》はまだです。選手《せんしゅ》たちはこれから新《あたら》しい靴《くつ》で練習《れんしゅう》（　）。 五分後《ごふんご》、コートを見《み》てみましょう。選手《せんしゅ》たちはもう二人《ふたり》ずつパスの練習《れんしゅう》をしているところです。","ops":["したばかりです","したところです","するところです","しているところです"],"a":2,"f":"練習《れんしゅう》はまだです。選手《せんしゅ》たちはこれから新《あたら》しい靴《くつ》で練習《れんしゅう》するところです。 五分後《ごふんご》、コートを見《み》てみましょう。選手《せんしゅ》たちはもう二人《ふたり》ずつパスの練習《れんしゅう》をしているところです。","t":"연습은 아직입니다. 선수들은 이제 새 신발을 신고 연습하려는 참입니다. 오 분 뒤, 코트를 한번 봅시다. 선수들은 벌써 둘씩 짝지어 패스 연습을 하고 있습니다.","y":"동작을 뜻하는 명사＋するところ · 아직 그 행동을 시작하지 않았고 바로 앞에 둔 시점이에요.","r":["얼마 안 됐다고 느낌. 며칠이나 몇 주가 지나도 말하는 사람이 보기에는 최근이라는 점을 나타내요.","바로 방금 끝낸 시점. 그 행동이 끝난 직후를 정확한 기준 시점으로 삼아요.","","지금 한창 하는 중. 질문을 받은 바로 그때 동작이 실제로 진행 중이에요."],"pg":175},"N4-21-Q01":{"id":"N4-21-Q01","lv":"N4","k":"문형 선택","s":"この古《ふる》い手紙《てがみ》、家族《かぞく》にも見《み》せたいんですが、写真《しゃしん》を撮《と》っ（　）。","ops":["てくださいませんか","ましょうか","てもいいですか","ませんか"],"a":2,"f":"この古《ふる》い手紙《てがみ》、家族《かぞく》にも見《み》せたいんですが、写真《しゃしん》を撮《と》ってもいいですか。","t":"이 오래된 편지를 가족에게도 보여 주고 싶은데 사진을 찍어도 됩니까?","y":"동사의 て형을 포함하는 부분에 연결 · 하고 싶은 일이 허용되는지 상대에게 물어요. 탁음이 되는 동사는 でもいいですか예요.","r":["상대에게 정중히 부탁함. 행동할 사람은 상대방이에요. 부정 의문을 써서 정중하게 부탁해요.","내가 해 주겠다고 제안함. 상대에게 도움이 될 행동을 스스로 맡겠다고 제안해요. 여기서는 명시된 행위자가 화자예요.","","함께하는 일을 권함. 상대와 함께할 활동으로 초대해요. 一緒に 등 공동 행동 표현을 확인하세요."],"pg":176},"N4-21-Q02":{"id":"N4-21-Q02","lv":"N4","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★植《う》えませんか。","ops":["日曜《にちよう》の朝《あさ》、","私《わたし》たちと一緒《いっしょ》に","花《はな》を","来週《らいしゅう》の"],"a":2,"f":"来週《らいしゅう》の日曜《にちよう》の朝《あさ》、私《わたし》たちと一緒《いっしょ》に花《はな》を植《う》えませんか。","t":"다음 주 일요일 아침에 저희와 함께 꽃을 심지 않으실래요?","y":"来週の → 日曜の朝、 → 私たちと一緒に → 花を. 상대와 함께할 활동으로 초대해요. 一緒に 등 공동 행동 표현을 확인하세요.","r":["2번째, 「来週の」 다음, 「私たちと一緒に」 앞에 온다.","3번째, 「日曜の朝、」 다음, 「花を」 앞에 온다.","","1번째, 「日曜の朝、」 앞에 온다."],"pg":176},"N4-21-Q03":{"id":"N4-21-Q03","lv":"N4","k":"문맥 연습","s":"会場《かいじょう》の入口《いりぐち》で、係《かかり》の方《かた》にこの券《けん》を見《み》せ（　）。 中《なか》に入《はい》ったら私《わたし》も合流《ごうりゅう》します。よければ一緒《いっしょ》に最前列《さいぜんれつ》に座《すわ》りませんか。","ops":["てもいいですか","ませんか","ましょうか","てくださいませんか"],"a":3,"f":"会場《かいじょう》の入口《いりぐち》で、係《かかり》の方《かた》にこの券《けん》を見《み》せてくださいませんか。 中《なか》に入《はい》ったら私《わたし》も合流《ごうりゅう》します。よければ一緒《いっしょ》に最前列《さいぜんれつ》に座《すわ》りませんか。","t":"행사장 입구에서 담당자에게 이 표를 보여 주시겠습니까? 안에 들어가면 저도 합류합니다. 괜찮으시면 같이 맨 앞줄에 앉지 않으실래요?","y":"동사의 て형을 포함하는 부분에 연결 · 행동할 사람은 상대방이에요. 부정 의문을 써서 정중하게 부탁해요.","r":["내 행동의 허가를 구함. 하고 싶은 일이 허용되는지 상대에게 물어요. 탁음이 되는 동사는 でもいいですか예요.","함께하는 일을 권함. 상대와 함께할 활동으로 초대해요. 一緒に 등 공동 행동 표현을 확인하세요.","내가 해 주겠다고 제안함. 상대에게 도움이 될 행동을 스스로 맡겠다고 제안해요. 여기서는 명시된 행위자가 화자예요.",""],"pg":176},"N4-22-Q01":{"id":"N4-22-Q01","lv":"N4","k":"문형 선택","s":"初《はじ》めて会《あ》った恩師《おんし》の奥様《おくさま》に、私《わたし》から地元《じもと》のお菓子《かし》を（　）。","ops":["くださいました","やりました","いただきました","さしあげました"],"a":3,"f":"初《はじ》めて会《あ》った恩師《おんし》の奥様《おくさま》に、私《わたし》から地元《じもと》のお菓子《かし》をさしあげました。","t":"처음 뵌 은사님의 부인께 제가 고장의 과자를 드렸습니다.","y":"주는 쪽이 화자. 받는 윗사람에 に · 주는 쪽을 낮추어 상대를 높여요. 물건을 건네거나 상대에게 이미 한 일을 말할 때 써요.","r":["윗사람이 내 쪽에 주심. 주신 분을 높이고 화자나 화자 쪽 사람에게 온 혜택을 나타내요.","동식물에게 먹이·물을 줌. 동식물에게 물이나 먹이를 주었다는 일상 표현이에요. 정중한 상대에게 건넬 때는 다른 표현을 써요.","윗사람에게서 받음. 받는 쪽을 낮추어 감사하게 받은 물건이나 도움을 말해요.",""],"pg":177},"N4-22-Q02":{"id":"N4-22-Q02","lv":"N4","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿ました。","ops":["卒業《そつぎょう》を","お祝《いわ》いが届《とど》きました。私《わたし》は辞書《じしょ》を","迎《むか》えた私《わたし》に先生《せんせい》から","いただき"],"a":2,"f":"卒業《そつぎょう》を迎《むか》えた私《わたし》に先生《せんせい》からお祝《いわ》いが届《とど》きました。私《わたし》は辞書《じしょ》をいただきました。","t":"졸업을 맞은 저에게 선생님으로부터 축하 선물이 왔습니다. 저는 사전을 받았습니다.","y":"卒業を → 迎えた私に先生から → お祝いが届きました。私は辞書を → いただき. 받는 쪽을 낮추어 감사하게 받은 물건이나 도움을 말해요.","r":["1번째, 「迎えた私に先生から」 앞에 온다.","3번째, 「迎えた私に先生から」 다음, 「いただき」 앞에 온다.","","4번째, 「お祝いが届きました。私は辞書を」 다음에 온다."],"pg":177},"N4-22-Q03":{"id":"N4-22-Q03","lv":"N4","k":"문맥 연습","s":"教授《きょうじゅ》が、研究会《けんきゅうかい》で使《つか》う本《ほん》を一冊《いっさつ》、私《わたし》に（　）。 私《わたし》はお礼《れい》として、自分《じぶん》で作《つく》ったしおりを先生《せんせい》にさしあげました。","ops":["いただきました","くださいました","やりました","さしあげました"],"a":1,"f":"教授《きょうじゅ》が、研究会《けんきゅうかい》で使《つか》う本《ほん》を一冊《いっさつ》、私《わたし》にくださいました。 私《わたし》はお礼《れい》として、自分《じぶん》で作《つく》ったしおりを先生《せんせい》にさしあげました。","t":"교수님께서 연구회에서 쓸 책 한 권을 제게 주셨습니다. 저는 감사의 뜻으로 직접 만든 책갈피를 교수님께 드렸습니다.","y":"주는 윗사람에 が. 화자 쪽이 받음 · 주신 분을 높이고 화자나 화자 쪽 사람에게 온 혜택을 나타내요.","r":["윗사람에게서 받음. 받는 쪽을 낮추어 감사하게 받은 물건이나 도움을 말해요.","","동식물에게 먹이·물을 줌. 동식물에게 물이나 먹이를 주었다는 일상 표현이에요. 정중한 상대에게 건넬 때는 다른 표현을 써요.","윗사람에게 드림. 주는 쪽을 낮추어 상대를 높여요. 물건을 건네거나 상대에게 이미 한 일을 말할 때 써요."],"pg":177},"N4-23-Q01":{"id":"N4-23-Q01","lv":"N4","k":"문형 선택","s":"歌舞伎《かぶき》のお好《す》きな先生《せんせい》は、今夜《こんや》どの演目《えんもく》を（　）か。","ops":["なさいます","いらっしゃいます","召《め》し上《あ》がります","ご覧《らん》になります"],"a":3,"f":"歌舞伎《かぶき》のお好《す》きな先生《せんせい》は、今夜《こんや》どの演目《えんもく》をご覧《らん》になりますか。","t":"가부키를 좋아하시는 선생님께서는 오늘 밤 어느 작품을 보십니까?","y":"見る의 존경 표현 · 상대가 사진·문서·경기 등을 보는 행동을 높여요.","r":["어떤 활동을 하심. 연구·운동·연설 등의 する를 윗사람의 활동으로 높여요.","계시거나 가시거나 오심. 있는 곳·행선지·도착지 등 장소와 앞뒤 맥락으로 세 가지 용법을 구분해요.","드시거나 마심. 음식·음료를 윗사람이 먹거나 마시는 행동을 높여요.",""],"pg":178},"N4-23-Q02":{"id":"N4-23-Q02","lv":"N4","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★なさいます。","ops":["授業《じゅぎょう》の","お話《はなし》を","最後《さいご》に必《かなら》ず生徒《せいと》一人《ひとり》ひとりと","先生《せんせい》は"],"a":1,"f":"先生《せんせい》は授業《じゅぎょう》の最後《さいご》に必《かなら》ず生徒《せいと》一人《ひとり》ひとりとお話《はなし》をなさいます。","t":"선생님께서는 수업 마지막에 꼭 학생 한 사람 한 사람과 이야기를 나누십니다.","y":"先生は → 授業の → 最後に必ず生徒一人ひとりと → お話を. 연구·운동·연설 등의 する를 윗사람의 활동으로 높여요.","r":["2번째, 「先生は」 다음, 「最後に必ず生徒一人ひとりと」 앞에 온다.","","3번째, 「授業の」 다음, 「お話を」 앞에 온다.","1번째, 「授業の」 앞에 온다."],"pg":178},"N4-23-Q03":{"id":"N4-23-Q03","lv":"N4","k":"문맥 연습","s":"明日《あした》の体験授業《たいけんじゅぎょう》では、校長先生《こうちょうせんせい》が最初《さいしょ》の説明《せつめい》を（　）。 説明《せつめい》が終《お》わると、次《つぎ》の会場《かいじょう》である体育館《たいいくかん》へいらっしゃいます。","ops":["ご覧《らん》になります","なさいます","召《め》し上《あ》がります","いらっしゃいます"],"a":1,"f":"明日《あした》の体験授業《たいけんじゅぎょう》では、校長先生《こうちょうせんせい》が最初《さいしょ》の説明《せつめい》をなさいます。 説明《せつめい》が終《お》わると、次《つぎ》の会場《かいじょう》である体育館《たいいくかん》へいらっしゃいます。","t":"내일 체험 수업에서는 교장 선생님께서 첫 설명을 하십니다. 설명이 끝나면 다음 장소인 체육관으로 가십니다.","y":"する의 존경 표현 · 연구·운동·연설 등의 する를 윗사람의 활동으로 높여요.","r":["보시거나 관람하심. 상대가 사진·문서·경기 등을 보는 행동을 높여요.","","드시거나 마심. 음식·음료를 윗사람이 먹거나 마시는 행동을 높여요.","계시거나 가시거나 오심. 있는 곳·행선지·도착지 등 장소와 앞뒤 맥락으로 세 가지 용법을 구분해요."],"pg":178},"N4-24-Q01":{"id":"N4-24-Q01","lv":"N4","k":"문형 선택","s":"荷物《にもつ》が重《おも》いようですから、ご希望《きぼう》なら宅配便《たくはいびん》でご自宅《じたく》に（　）。","ops":["拝見《はいけん》します","伺《うかが》います","お送《おく》りします","申《もう》します"],"a":2,"f":"荷物《にもつ》が重《おも》いようですから、ご希望《きぼう》なら宅配便《たくはいびん》でご自宅《じたく》にお送《おく》りします。","t":"짐이 무거워 보이니 원하시면 택배로 댁에 보내 드리겠습니다.","y":"お＋동사 ます형 어간＋する의 정중형 · 내가 자료·물건 등을 상대에게 발송하거나 전달하는 일을 말해요.","r":["제가 자료를 봄. 상대가 제공한 문서·그림 등을 내가 보는 일을 낮추어 말해요.","제가 찾아뵙거나 여쭘. 상대편 장소로 가거나 상대에게 질문을 드리는 행위에 써요.","","제 이름을 말씀드림. 자신이나 자기편의 이름을 소개할 때 「～と申します」라고 정중히 밝혀요."],"pg":179},"N4-24-Q02":{"id":"N4-24-Q02","lv":"N4","k":"문장 배열","s":"★ ＿＿ ＿＿ ＿＿します。","ops":["品《しな》のうち","残《のこ》りの二箱《ふたはこ》は明日《あした》","ご注文《ちゅうもん》の","お送《おく》り"],"a":2,"f":"ご注文《ちゅうもん》の品《しな》のうち残《のこ》りの二箱《ふたはこ》は明日《あした》お送《おく》りします。","t":"주문하신 물품 중 나머지 두 상자는 내일 보내 드리겠습니다.","y":"ご注文の → 品のうち → 残りの二箱は明日 → お送り. 내가 자료·물건 등을 상대에게 발송하거나 전달하는 일을 말해요.","r":["2번째, 「ご注文の」 다음, 「残りの二箱は明日」 앞에 온다.","3번째, 「品のうち」 다음, 「お送り」 앞에 온다.","","4번째, 「残りの二箱は明日」 다음에 온다."],"pg":179},"N4-24-Q03":{"id":"N4-24-Q03","lv":"N4","k":"문맥 연습","s":"ご依頼《いらい》の下書《したが》きは、夕方《ゆうがた》までにメールでお送《おく》りします。 その後《あと》、お客様《きゃくさま》が直《なお》してくださった箇所《かしょ》を私《わたし》のほうでも（　）。","ops":["申《もう》します","拝見《はいけん》します","お送《おく》りします","伺《うかが》います"],"a":1,"f":"ご依頼《いらい》の下書《したが》きは、夕方《ゆうがた》までにメールでお送《おく》りします。 その後《あと》、お客様《きゃくさま》が直《なお》してくださった箇所《かしょ》を私《わたし》のほうでも拝見《はいけん》します。","t":"요청하신 초안은 저녁까지 메일로 보내 드리겠습니다. 그 후 손님께서 고쳐 주신 부분을 저도 살펴보겠습니다.","y":"見る의 겸양 표현 · 상대가 제공한 문서·그림 등을 내가 보는 일을 낮추어 말해요.","r":["제 이름을 말씀드림. 자신이나 자기편의 이름을 소개할 때 「～と申します」라고 정중히 밝혀요.","","상대에게 보내 드림. 내가 자료·물건 등을 상대에게 발송하거나 전달하는 일을 말해요.","제가 찾아뵙거나 여쭘. 상대편 장소로 가거나 상대에게 질문을 드리는 행위에 써요."],"pg":179},"N4-25-Q01":{"id":"N4-25-Q01","lv":"N4","k":"문형 선택","s":"運転手《うんてんしゅ》は、道《みち》に荷物《にもつ》を置《お》いた人《ひと》に「通《とお》れませんよ」と（　）。","ops":["呼《よ》びました","注意《ちゅうい》しました","呼《よ》ばれました","注意《ちゅうい》されました"],"a":1,"f":"運転手《うんてんしゅ》は、道《みち》に荷物《にもつ》を置《お》いた人《ひと》に「通《とお》れませんよ」と注意《ちゅうい》しました。","t":"운전기사는 길에 짐을 둔 사람에게 “못 지나갑니다”라고 주의를 줬습니다.","y":"注意する의 능동 과거. 주의를 준 상대에 に · 주어가 행동을 고치도록 상대에게 말해요. 이 단원에서는 ‘주의를 기울였다’와 구별해요.","r":["다른 사람을 불렀음. 주어가 다른 사람의 주의를 끌거나 그 사람을 오게 해요.","","다른 사람에게 불렸음. 주어는 부름을 받은 쪽이에요. 부른 사람은 に로 나타낼 수 있어요.","상대에게 주의를 받음. 주어가 자기 행동에 대해 다른 사람에게 지적을 받았어요."],"pg":180},"N4-25-Q02":{"id":"N4-25-Q02","lv":"N4","k":"문장 배열","s":"＿＿ ＿＿ ★ ＿＿ました。","ops":["注意《ちゅうい》され","廊下《ろうか》を歩《ある》いていた私《わたし》は","病院《びょういん》の","携帯《けいたい》の音《おと》を出《だ》して看護師《かんごし》さんに"],"a":3,"f":"病院《びょういん》の廊下《ろうか》を歩《ある》いていた私《わたし》は携帯《けいたい》の音《おと》を出《だ》して看護師《かんごし》さんに注意《ちゅうい》されました。","t":"병원 복도를 걷던 저는 휴대 전화 소리를 내서 간호사에게 주의를 받았습니다.","y":"病院の → 廊下を歩いていた私は → 携帯の音を出して看護師さんに → 注意され. 주어가 자기 행동에 대해 다른 사람에게 지적을 받았어요.","r":["4번째, 「携帯の音を出して看護師さんに」 다음에 온다.","2번째, 「病院の」 다음, 「携帯の音を出して看護師さんに」 앞에 온다.","1번째, 「廊下を歩いていた私は」 앞에 온다.",""],"pg":180},"N4-25-Q03":{"id":"N4-25-Q03","lv":"N4","k":"문맥 연습","s":"駅《えき》で落《お》とし物《もの》を探《さが》していた私《わたし》は、放送《ほうそう》で案内所《あんないじょ》へ（　）。 そこで写真《しゃしん》を撮《と》ろうとして、駅員《えきいん》に「中《なか》では撮《と》れません」と注意《ちゅうい》されました。","ops":["呼《よ》ばれました","呼《よ》びました","注意《ちゅうい》しました","注意《ちゅうい》されました"],"a":0,"f":"駅《えき》で落《お》とし物《もの》を探《さが》していた私《わたし》は、放送《ほうそう》で案内所《あんないじょ》へ呼《よ》ばれました。 そこで写真《しゃしん》を撮《と》ろうとして、駅員《えきいん》に「中《なか》では撮《と》れません」と注意《ちゅうい》されました。","t":"역에서 분실물을 찾던 저는 방송으로 안내소에 불려 갔습니다. 그곳에서 사진을 찍으려다가 역무원에게 “안에서는 찍을 수 없습니다”라고 주의를 받았습니다.","y":"呼ぶ의 수동 과거. 부른 사람에 に · 주어는 부름을 받은 쪽이에요. 부른 사람은 に로 나타낼 수 있어요.","r":["","다른 사람을 불렀음. 주어가 다른 사람의 주의를 끌거나 그 사람을 오게 해요.","상대에게 주의를 주었음. 주어가 행동을 고치도록 상대에게 말해요. 이 단원에서는 ‘주의를 기울였다’와 구별해요.","상대에게 주의를 받음. 주어가 자기 행동에 대해 다른 사람에게 지적을 받았어요."],"pg":180},"N4-26-Q01":{"id":"N4-26-Q01","lv":"N4","k":"문형 선택","s":"模様替《もようが》えの日《ひ》、私《わたし》は腰《こし》が痛《いた》かったので、弟《おとうと》に重《おも》い机《つくえ》を移動《いどう》（　）。","ops":["してくださいました","させました","させてください","してもらいました"],"a":3,"f":"模様替《もようが》えの日《ひ》、私《わたし》は腰《こし》が痛《いた》かったので、弟《おとうと》に重《おも》い机《つくえ》を移動《いどう》してもらいました。","t":"방을 새로 꾸미던 날 저는 허리가 아파서 동생에게 무거운 책상을 옮겨 달라고 했습니다.","y":"する 동사의 명사 부분 뒤＋してもらいました · 혜택을 받은 사람이 주어예요. 부탁한 사람과 실제 행동한 사람을 구분해요.","r":["윗사람이 직접 해 주심. 높이는 사람이 직접 행동해 주어 화자 쪽이 혜택을 받아요.","다른 사람이 하도록 시킴·허용함. 주어가 다른 사람이 행동하도록 이끌었어요. 누구에게 시켰는지는 문맥과 に·を를 봐요.","내가 하게 허락해 달라는 부탁. 행동할 사람은 화자예요. 상대에게 그 일을 할 기회나 허가를 구해요.",""],"pg":181},"N4-26-Q02":{"id":"N4-26-Q02","lv":"N4","k":"문장 배열","s":"★ ＿＿ ＿＿ ＿＿ました。","ops":["留学先《りゅうがくさき》の","私《わたし》に新《あたら》しいクラスを紹介《しょうかい》","先生《せんせい》が","してください"],"a":0,"f":"留学先《りゅうがくさき》の先生《せんせい》が私《わたし》に新《あたら》しいクラスを紹介《しょうかい》してくださいました。","t":"유학지의 선생님께서 제게 새 반을 소개해 주셨습니다.","y":"留学先の → 先生が → 私に新しいクラスを紹介 → してください. 높이는 사람이 직접 행동해 주어 화자 쪽이 혜택을 받아요.","r":["","3번째, 「先生が」 다음, 「してください」 앞에 온다.","2번째, 「留学先の」 다음, 「私に新しいクラスを紹介」 앞에 온다.","4번째, 「私に新しいクラスを紹介」 다음에 온다."],"pg":181},"N4-26-Q03":{"id":"N4-26-Q03","lv":"N4","k":"문맥 연습","s":"「次《つぎ》のコンサートでは、ぜひ私《わたし》に伴奏《ばんそう》させてください。」と妹《いもうと》が言《い》いました。 そこで先生《せんせい》は、まず練習中《れんしゅうちゅう》に妹《いもうと》に一曲《いっきょく》だけ伴奏《ばんそう》（　）。","ops":["してもらいました","させました","してくださいました","させてください"],"a":1,"f":"「次《つぎ》のコンサートでは、ぜひ私《わたし》に伴奏《ばんそう》させてください。」と妹《いもうと》が言《い》いました。 そこで先生《せんせい》は、まず練習中《れんしゅうちゅう》に妹《いもうと》に一曲《いっきょく》だけ伴奏《ばんそう》させました。","t":"“다음 연주회에서는 꼭 제가 반주하게 해 주세요”라고 동생이 말했습니다. 그래서 선생님은 우선 연습 중에 동생에게 딱 한 곡 반주하게 하셨습니다.","y":"する 동사의 명사 부분 뒤＋させました · 주어가 다른 사람이 행동하도록 이끌었어요. 누구에게 시켰는지는 문맥과 に·を를 봐요.","r":["부탁해 다른 이의 도움을 받음. 혜택을 받은 사람이 주어예요. 부탁한 사람과 실제 행동한 사람을 구분해요.","","윗사람이 직접 해 주심. 높이는 사람이 직접 행동해 주어 화자 쪽이 혜택을 받아요.","내가 하게 허락해 달라는 부탁. 행동할 사람은 화자예요. 상대에게 그 일을 할 기회나 허가를 구해요."],"pg":181},"N4-27-Q01":{"id":"N4-27-Q01","lv":"N4","k":"문형 선택","s":"店長《てんちょう》は新人《しんじん》に、お客様《きゃくさま》を入口《いりぐち》で長《なが》く待《ま》たせない（　）。","ops":["ように言《い》いました","か聞《き》きました","と言《い》いました","と書《か》いてあります"],"a":0,"f":"店長《てんちょう》は新人《しんじん》に、お客様《きゃくさま》を入口《いりぐち》で長《なが》く待《ま》たせないように言《い》いました。","t":"점장은 신입에게 손님을 입구에서 오래 기다리게 하지 말라고 했습니다.","y":"동사 사전형·ない형 뒤 · 원래 표현을 그대로 옮길 필요 없이 부탁이나 지시의 핵심 행동을 전달해요.","r":["","무엇인지 물었다고 전함. 누가·어디·언제·어떻게와 같은 의문을 하나의 절로 묶어 질문한 사실을 전해요.","말한 표현·내용을 그대로 전함. 누가 무엇이라고 말했는지 인용해요. 따옴표 속 원래 말투를 보존할 수 있어요.","글로 적혀 있는 내용을 읽어 전함. 종이·표지판·포장 등에 이미 기록된 내용을 알릴 때 써요."],"pg":182},"N4-27-Q02":{"id":"N4-27-Q02","lv":"N4","k":"문장 배열","s":"＿＿ ＿＿ ★ ＿＿ました。","ops":["旅館《りょかん》の","受付《うけつけ》で","朝《あさ》の食事《しょくじ》はどこで取《と》るの","か聞《き》き"],"a":2,"f":"旅館《りょかん》の受付《うけつけ》で朝《あさ》の食事《しょくじ》はどこで取《と》るのか聞《き》きました。","t":"여관 접수처에서 아침 식사는 어디에서 하는지 물었습니다.","y":"旅館の → 受付で → 朝の食事はどこで取るの → か聞き. 누가·어디·언제·어떻게와 같은 의문을 하나의 절로 묶어 질문한 사실을 전해요.","r":["1번째, 「受付で」 앞에 온다.","2번째, 「旅館の」 다음, 「朝の食事はどこで取るの」 앞에 온다.","","4번째, 「朝の食事はどこで取るの」 다음에 온다."],"pg":182},"N4-27-Q03":{"id":"N4-27-Q03","lv":"N4","k":"문맥 연습","s":"班長《はんちょう》は皆《みな》に、山道《やまみち》で列《れつ》から離《はな》れないように言《い》いました。 私《わたし》は列《れつ》の速《はや》さについていけないとき、だれに知《し》らせればいい（　）。","ops":["か聞《き》きました","と言《い》いました","ように言《い》いました","と書《か》いてあります"],"a":0,"f":"班長《はんちょう》は皆《みな》に、山道《やまみち》で列《れつ》から離《はな》れないように言《い》いました。 私《わたし》は列《れつ》の速《はや》さについていけないとき、だれに知《し》らせればいいか聞《き》きました。","t":"반장은 모두에게 산길에서 대열을 이탈하지 말라고 했습니다. 저는 줄의 속도를 따라가지 못할 때 누구에게 알려야 하는지 물었습니다.","y":"의문사를 포함한 보통형 절 뒤 · 누가·어디·언제·어떻게와 같은 의문을 하나의 절로 묶어 질문한 사실을 전해요.","r":["","말한 표현·내용을 그대로 전함. 누가 무엇이라고 말했는지 인용해요. 따옴표 속 원래 말투를 보존할 수 있어요.","다른 사람에게 그렇게 하라고 지시. 원래 표현을 그대로 옮길 필요 없이 부탁이나 지시의 핵심 행동을 전달해요.","글로 적혀 있는 내용을 읽어 전함. 종이·표지판·포장 등에 이미 기록된 내용을 알릴 때 써요."],"pg":182},"N4-28-Q01":{"id":"N4-28-Q01","lv":"N4","k":"문형 선택","s":"祖父《そふ》は、昔《むかし》住《す》んでいた「青波《あおなみ》」（　）村《むら》の写真《しゃしん》を見《み》せてくれました。","ops":["として","によると","について","という"],"a":3,"f":"祖父《そふ》は、昔《むかし》住《す》んでいた「青波《あおなみ》」という村《むら》の写真《しゃしん》を見《み》せてくれました。","t":"할아버지는 옛날에 사셨던 ‘아오나미’라는 마을의 사진을 보여 주셨습니다.","y":"명칭·표현 뒤, 뒤에 종류를 나타내는 명사 · 처음 듣는 이름을 뒤의 ‘사람·가게·책’ 같은 종류와 연결해요.","r":["어떤 자격이나 역할로. 참가자·대표·교사와 같은 신분으로 무엇을 하는지 밝혀요.","정보를 제공한 출처. 누구 말이나 어떤 자료에 근거한 전언인지 밝혀요. 뒤에는 そうです 등이 자주 와요.","무엇에 관해 설명·조사함. 뒤의 설명·질문·조사가 다루는 주제를 표시해요.",""],"pg":183},"N4-28-Q02":{"id":"N4-28-Q02","lv":"N4","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿ください。","ops":["道具《どうぐ》の種類《しゅるい》について","町《まち》の","教《おし》えて","美術館《びじゅつかん》で借《か》りられる"],"a":3,"f":"町《まち》の美術館《びじゅつかん》で借《か》りられる道具《どうぐ》の種類《しゅるい》について教《おし》えてください。","t":"마을 미술관에서 빌릴 수 있는 도구의 종류에 관해 알려 주세요.","y":"町の → 美術館で借りられる → 道具の種類について → 教えて. 뒤의 설명·질문·조사가 다루는 주제를 표시해요.","r":["3번째, 「美術館で借りられる」 다음, 「教えて」 앞에 온다.","1번째, 「美術館で借りられる」 앞에 온다.","4번째, 「道具の種類について」 다음에 온다.",""],"pg":183},"N4-28-Q03":{"id":"N4-28-Q03","lv":"N4","k":"문맥 연습","s":"私《わたし》たちは、町《まち》に残《のこ》っている古《ふる》い井戸《いど》について調《しら》べました。 中《なか》でも「月《がつ》の井戸《いど》」（　）名前《なまえ》のものがいちばん深《ふか》いそうです。","ops":["という","について","によると","として"],"a":0,"f":"私《わたし》たちは、町《まち》に残《のこ》っている古《ふる》い井戸《いど》について調《しら》べました。 中《なか》でも「月《がつ》の井戸《いど》」という名前《なまえ》のものがいちばん深《ふか》いそうです。","t":"우리는 마을에 남아 있는 오래된 우물에 관해 조사했습니다. 그중에서도 ‘달의 우물’이라는 이름의 우물이 가장 깊다고 합니다.","y":"명칭·표현 뒤, 뒤에 종류를 나타내는 명사 · 처음 듣는 이름을 뒤의 ‘사람·가게·책’ 같은 종류와 연결해요.","r":["","무엇에 관해 설명·조사함. 뒤의 설명·질문·조사가 다루는 주제를 표시해요.","정보를 제공한 출처. 누구 말이나 어떤 자료에 근거한 전언인지 밝혀요. 뒤에는 そうです 등이 자주 와요.","어떤 자격이나 역할로. 참가자·대표·교사와 같은 신분으로 무엇을 하는지 밝혀요."],"pg":183},"N4-29-Q01":{"id":"N4-29-Q01","lv":"N4","k":"문형 선택","s":"出口《でぐち》の場所《ばしょ》をまだ調《しら》べていません。受付《うけつけ》で聞《き》いて（　）。ここで待《ま》ってください。","ops":["きます","きました","いってください","いきます"],"a":0,"f":"出口《でぐち》の場所《ばしょ》をまだ調《しら》べていません。受付《うけつけ》で聞《き》いてきます。ここで待《ま》ってください。","t":"출구 위치를 아직 확인하지 않았어요. 접수처에 물어보고 올게요. 여기서 기다려 주세요.","y":"동작의 て형 뒤, 화자가 있던 곳이 돌아올 지점 · 다른 데에서 일을 하고 이곳이나 원래의 상황으로 되돌아오겠다고 해요.","r":["","과거부터 지금까지 온 변화. 예전과 비교할 때 이제 그런 경향이나 변화가 드러났음을 나타내요.","출발해 다른 곳으로 가져가 달라는 부탁. 상대가 이곳에서 떠나 다른 목적지로 물건이나 사람을 데려가게 해요.","앞으로 이어질 변화·계속. 현재를 기점으로 이후에 이어질 변화나 활동을 바라봐요."],"pg":184},"N4-29-Q02":{"id":"N4-29-Q02","lv":"N4","k":"문장 배열","s":"★ ＿＿ ＿＿ ＿＿ください。","ops":["班《はん》の方《かた》は","この工具《こうぐ》を二階《にかい》の作業台《さぎょうだい》まで持《も》って","いって","次《つぎ》の"],"a":3,"f":"次《つぎ》の班《はん》の方《かた》はこの工具《こうぐ》を二階《にかい》の作業台《さぎょうだい》まで持《も》っていってください。","t":"다음 조 분들은 이 공구를 이 층 작업대까지 가져가 주세요.","y":"次の → 班の方は → この工具を二階の作業台まで持って → いって. 상대가 이곳에서 떠나 다른 목적지로 물건이나 사람을 데려가게 해요.","r":["2번째, 「次の」 다음, 「この工具を二階の作業台まで持って」 앞에 온다.","3번째, 「班の方は」 다음, 「いって」 앞에 온다.","4번째, 「この工具を二階の作業台まで持って」 다음에 온다.",""],"pg":184},"N4-29-Q03":{"id":"N4-29-Q03","lv":"N4","k":"문맥 연습","s":"私《わたし》より先《さき》に山《やま》を下《お》りるなら、空《から》の箱《はこ》をふもとの店《みせ》へ持《も》っていってください。 私《わたし》はまだここにいます。すぐそこの水場《みずば》で水《みず》をくんで（　）。","ops":["きます","いきます","きました","いってください"],"a":0,"f":"私《わたし》より先《さき》に山《やま》を下《お》りるなら、空《から》の箱《はこ》をふもとの店《みせ》へ持《も》っていってください。 私《わたし》はまだここにいます。すぐそこの水場《みずば》で水《みず》をくんできます。","t":"저보다 먼저 산을 내려가신다면 빈 상자를 산기슭 가게로 가져가 주세요. 저는 아직 여기 있겠습니다. 바로 저기 물 뜨는 곳에서 물을 길어 올게요.","y":"동작의 て형 뒤, 화자가 있던 곳이 돌아올 지점 · 다른 데에서 일을 하고 이곳이나 원래의 상황으로 되돌아오겠다고 해요.","r":["","앞으로 이어질 변화·계속. 현재를 기점으로 이후에 이어질 변화나 활동을 바라봐요.","과거부터 지금까지 온 변화. 예전과 비교할 때 이제 그런 경향이나 변화가 드러났음을 나타내요.","출발해 다른 곳으로 가져가 달라는 부탁. 상대가 이곳에서 떠나 다른 목적지로 물건이나 사람을 데려가게 해요."],"pg":184},"N4-30-Q01":{"id":"N4-30-Q01","lv":"N4","k":"문형 선택","s":"「今日《きょう》は小《ちい》さい荷物《にもつ》だけですか。」「ええ、大《おお》きい荷物《にもつ》はもう送《おく》った（　）。」","ops":["んですか","んですが","んです","んですね"],"a":2,"f":"「今日《きょう》は小《ちい》さい荷物《にもつ》だけですか。」「ええ、大《おお》きい荷物《にもつ》はもう送《おく》ったんです。」","t":"“오늘은 작은 짐만 있나요?” “네, 큰 짐은 이미 보냈거든요.”","y":"보통형 뒤. 명사·な형용사 현재 긍정은 な＋んです · 상대가 궁금해하는 상황의 배경을 내 쪽에서 풀어 주는 말이에요.","r":["상대에게 사정을 물음. 눈에 보이는 단서나 궁금한 점을 토대로 이유와 설명을 부탁해요.","사정을 먼저 말하고 요청을 이음. 자신의 상황을 먼저 말한 뒤 조언·허락·도움을 자연스럽게 구해요.","","들은 내용이나 깨달음을 확인함. 상대의 설명에서 알아차린 점을 확인하거나 공감하며 받아들여요."],"pg":185},"N4-30-Q02":{"id":"N4-30-Q02","lv":"N4","k":"문장 배열","s":"早《はや》く＿＿ ＿＿ ★ ＿＿。","ops":["駅《えき》まで迎《むか》えに行《い》く","約束《やくそく》があるからなんです","帰《かえ》るのは","母《はは》を"],"a":0,"f":"早《はや》く帰《かえ》るのは母《はは》を駅《えき》まで迎《むか》えに行《い》く約束《やくそく》があるからなんです。","t":"일찍 돌아가는 건 어머니를 역까지 마중하러 가기로 약속했기 때문이에요.","y":"帰るのは → 母を → 駅まで迎えに行く → 約束があるからなんです. 상대가 궁금해하는 상황의 배경을 내 쪽에서 풀어 주는 말이에요.","r":["","4번째, 「駅まで迎えに行く」 다음에 온다.","1번째, 「母を」 앞에 온다.","2번째, 「帰るのは」 다음, 「駅まで迎えに行く」 앞에 온다."],"pg":185},"N4-30-Q03":{"id":"N4-30-Q03","lv":"N4","k":"문맥 연습","s":"「帽子《ぼうし》を取《と》りませんね。」「すみません。頭《あたま》をけがしているんです。」 「まだ傷《きず》が痛《いた》い（　）、このまま写真《しゃしん》を撮《と》ってもいいですか。」","ops":["んですか","んです","んですが","んですね"],"a":2,"f":"「帽子《ぼうし》を取《と》りませんね。」「すみません。頭《あたま》をけがしているんです。」 「まだ傷《きず》が痛《いた》いんですが、このまま写真《しゃしん》を撮《と》ってもいいですか。」","t":"“모자를 벗지 않으시네요.” “죄송합니다. 머리를 다쳤거든요.” “상처가 아직 아픈데 이대로 사진을 찍어도 될까요?”","y":"보통형 뒤. 명사·な형용사 현재 긍정은 な＋んですが · 자신의 상황을 먼저 말한 뒤 조언·허락·도움을 자연스럽게 구해요.","r":["상대에게 사정을 물음. 눈에 보이는 단서나 궁금한 점을 토대로 이유와 설명을 부탁해요.","내가 사정·이유를 설명함. 상대가 궁금해하는 상황의 배경을 내 쪽에서 풀어 주는 말이에요.","","들은 내용이나 깨달음을 확인함. 상대의 설명에서 알아차린 점을 확인하거나 공감하며 받아들여요."],"pg":185},"N4-31-Q01":{"id":"N4-31-Q01","lv":"N4","k":"문형 선택","s":"うちの犬《いぬ》は、雨《あめ》の日《ひ》でも外《そと》に出《で》（　）います。","ops":["そうに","がする","たがって","がって"],"a":2,"f":"うちの犬《いぬ》は、雨《あめ》の日《ひ》でも外《そと》に出《で》たがっています。","t":"우리 개는 비가 오는 날에도 밖에 나가고 싶어 해요.","y":"Vます형 어간 + たがる · 남의 바람이 말이나 행동에 드러날 때 써요. 본인이 자신의 바람을 말할 때는 보통 ～たい예요.","r":["「～そうに＋동사」는 ‘겉으로 보이는 모습대로 행동함’에 쓰여요. 楽しそうだ를 동사를 꾸미는 형태로 바꾸면 楽しそうに예요. 전해 들었다는 뜻의 そうだ와 접속이 달라요.","「音・におい・味がする」는 ‘소리·냄새·맛을 느낌’에 쓰여요. 소리나 냄새가 저절로 느껴지는 상황을 나타내요. 사람이 일부러 만드는 동작과 구별해요.","","「～がる／～がっている」는 ‘감정을 겉으로 드러냄’에 쓰여요. 怖い에서 い를 빼고 怖がる로 만들면 무서워하는 기색을 보이는 사람이 주어가 돼요."],"pg":186},"N4-31-Q02":{"id":"N4-31-Q02","lv":"N4","k":"문장 배열","s":"父《ちち》は★ ＿＿ ＿＿ ＿＿。","ops":["おいし","飲《の》んだ","お茶《ちゃ》を","そうに"],"a":0,"f":"父《ちち》はおいしそうにお茶《ちゃ》を飲《の》んだ。","t":"아버지는 맛있다는 듯 차를 마셨어요.","y":"おいし → そうに → お茶を → 飲んだ 순서로 연결한다. ★는 1번째다. 「～そうに＋동사」의 접속은 형용사 어간 + そうに + V예요. 楽しそうだ를 동사를 꾸미는 형태로 바꾸면 楽しそうに예요. 전해 들었다는 뜻의 そうだ와 접속이 달라요.","r":["","4번째 조각이다. 「お茶を」 바로 뒤에 온다.","3번째 조각이다. 「そうに」 바로 뒤에 온다.","2번째 조각이다. 「おいし」 바로 뒤에 온다."],"pg":186},"N4-31-Q03":{"id":"N4-31-Q03","lv":"N4","k":"문맥 연습","s":"妹《いもうと》は早《はや》く海《うみ》で泳《およ》ぎたがっています。水着《みずぎ》を出《だ》して、楽《たの》し（　）鏡《かがみ》を見《み》ています。","ops":["たがって","がって","そうに","がする"],"a":2,"f":"妹《いもうと》は早《はや》く海《うみ》で泳《およ》ぎたがっています。水着《みずぎ》を出《だ》して、楽《たの》しそうに鏡《かがみ》を見《み》ています。","t":"여동생은 빨리 바다에서 수영하고 싶어 해요. 수영복을 꺼내 즐거운 듯 거울을 보고 있어요.","y":"형용사 어간 + そうに + V · 「鏡を見ています」라는 행동이 어떤 모습인지 楽し 뒤에서 이어요. 楽しそうだ를 동사를 꾸미는 형태로 바꾸면 楽しそうに예요. 전해 들었다는 뜻의 そうだ와 접속이 달라요.","r":["「～たがる／～たがっている」는 ‘남이 하고 싶어 하는 행동’에 쓰여요. 남의 바람이 말이나 행동에 드러날 때 써요. 본인이 자신의 바람을 말할 때는 보통 ～たい예요.","「～がる／～がっている」는 ‘감정을 겉으로 드러냄’에 쓰여요. 怖い에서 い를 빼고 怖がる로 만들면 무서워하는 기색을 보이는 사람이 주어가 돼요.","","「音・におい・味がする」는 ‘소리·냄새·맛을 느낌’에 쓰여요. 소리나 냄새가 저절로 느껴지는 상황을 나타내요. 사람이 일부러 만드는 동작과 구별해요."],"pg":186},"N4-32-Q01":{"id":"N4-32-Q01","lv":"N4","k":"문형 선택","s":"カードをなくした（　）、すぐ受付《うけつけ》に来《き》てください。","ops":["かどうか","でも","場合《ばあい》は","か"],"a":2,"f":"カードをなくした場合《ばあい》は、すぐ受付《うけつけ》に来《き》てください。","t":"카드를 잃어버렸을 경우에는 바로 접수처로 오세요.","y":"V보통형／い형용사／な형용사＋な／N＋の + 場合は · 규칙이나 안내에서 특정 사정이 생겼을 때의 대응을 이어요.","r":["‘그 사실이 맞는지 여부’의 뜻이다. 두 가능성을 함께 놓고 확인해요. ‘언제·누가’처럼 답이 필요한 의문사는 붙이지 않아요.","「Nでも＋권유」는 ‘한 가지 예를 들어 제안함’에 쓰여요. 특정 대상만 고집하지 않고 ‘~라도’ 하며 가볍게 권해요.","","「의문사 ～か＋동사」는 ‘구체적인 정보를 간접적으로 물음’에 쓰여요. いつ・どこ・何처럼 답을 요구하는 말이 이미 있으면 그 질문을 か로 감싸요."],"pg":187},"N4-32-Q02":{"id":"N4-32-Q02","lv":"N4","k":"문장 배열","s":"遅《おく》れる＿＿ ＿＿ ★ ＿＿。","ops":["先《さき》に","ください","電話《でんわ》して","場合《ばあい》は"],"a":2,"f":"遅《おく》れる場合《ばあい》は先《さき》に電話《でんわ》してください。","t":"늦을 경우에는 먼저 전화해 주세요.","y":"場合は → 先に → 電話して → ください 순서로 연결한다. ★는 3번째다. 「～場合は」의 접속은 V보통형／い형용사／な형용사＋な／N＋の + 場合は예요. 규칙이나 안내에서 특정 사정이 생겼을 때의 대응을 이어요.","r":["2번째 조각이다. 「場合は」 바로 뒤에 온다.","4번째 조각이다. 「電話して」 바로 뒤에 온다.","","1번째 조각이다. 「先に」 앞에서 시작한다."],"pg":187},"N4-32-Q03":{"id":"N4-32-Q03","lv":"N4","k":"문맥 연습","s":"「コーヒー（　）飲《の》みませんか。」「いいですね。では、席《せき》があるかどうか、つまり空《あ》いているのかいないのか、先《さき》に確《たし》かめますね。」","ops":["場合《ばあい》は","かどうか","でも","か"],"a":2,"f":"「コーヒーでも飲《の》みませんか。」「いいですね。では、席《せき》があるかどうか、つまり空《あ》いているのかいないのか、先《さき》に確《たし》かめますね。」","t":"“커피라도 마시지 않을래요?” “좋아요. 그럼 자리가 있는지 없는지 먼저 확인해 볼게요.”","y":"N + でも + 권유·제안 · 「飲みませんか」 앞의 커피는 부담 없이 권하는 한 가지 예예요. 특정 대상만 고집하지 않고 ‘~라도’ 하며 가볍게 권해요.","r":["‘그 상황에 해당할 때’의 뜻이다. 규칙이나 안내에서 특정 사정이 생겼을 때의 대응을 이어요.","‘그 사실이 맞는지 여부’의 뜻이다. 두 가능성을 함께 놓고 확인해요. ‘언제·누가’처럼 답이 필요한 의문사는 붙이지 않아요.","","「의문사 ～か＋동사」는 ‘구체적인 정보를 간접적으로 물음’에 쓰여요. いつ・どこ・何처럼 답을 요구하는 말이 이미 있으면 그 질문을 か로 감싸요."],"pg":187},"N4-33-Q01":{"id":"N4-33-Q01","lv":"N4","k":"문형 선택","s":"妹《いもうと》はテレビを見《み》（　）。宿題《しゅくだい》もしてほしい。","ops":["てばかりいる","まま","出《だ》した","ことがある"],"a":0,"f":"妹《いもうと》はテレビを見《み》てばかりいる。宿題《しゅくだい》もしてほしい。","t":"여동생은 텔레비전만 봐요. 숙제도 하면 좋겠어요.","y":"Vて + ばかりいる · 같은 행동만 하는 모습에 화자의 불만이나 걱정이 실리기 쉬워요.","r":["","「～たまま／Nのまま」는 ‘한 상태를 유지함’에 쓰여요. 원래 바뀔 수도 있었던 상태가 뒤의 행동 중에도 이어져요.","「Vます형＋出す」는 ‘동작이 갑자기 시작됨’에 쓰여요. 泣き出す처럼 눈앞에서 새로운 움직임이 시작되는 순간을 잡아요.","「Vる／Vない＋ことがある」는 ‘때때로 그런 일이 있음’에 쓰여요. 반복되는 생활에서 가끔 예외가 생긴다는 말이에요. 과거 경험을 물으면 앞에 た형이 와요."],"pg":188},"N4-33-Q02":{"id":"N4-33-Q02","lv":"N4","k":"문장 배열","s":"時々《ときどき》＿＿ ★ ＿＿ ＿＿。","ops":["ことが","遅《おく》れる","電車《でんしゃ》が","ある"],"a":1,"f":"時々《ときどき》電車《でんしゃ》が遅《おく》れることがある。","t":"가끔 전철이 늦을 때가 있어요.","y":"電車が → 遅れる → ことが → ある 순서로 연결한다. ★는 2번째다. 「Vる／Vない＋ことがある」의 접속은 동사 사전형／ない형 + ことがある예요. 반복되는 생활에서 가끔 예외가 생긴다는 말이에요. 과거 경험을 물으면 앞에 た형이 와요.","r":["3번째 조각이다. 「遅れる」 바로 뒤에 온다.","","1번째 조각이다. 「遅れる」 앞에서 시작한다.","4번째 조각이다. 「ことが」 바로 뒤에 온다."],"pg":188},"N4-33-Q03":{"id":"N4-33-Q03","lv":"N4","k":"문맥 연습","s":"父《ちち》は休《やす》みの日《ひ》にパンを作《つく》る（　）。私《わたし》は手伝《てつだ》わずに食《た》べてばかりいるので、次《つぎ》は片《かた》づけをしたい。","ops":["出《だ》した","ことがある","てばかりいる","まま"],"a":1,"f":"父《ちち》は休《やす》みの日《ひ》にパンを作《つく》ることがある。私《わたし》は手伝《てつだ》わずに食《た》べてばかりいるので、次《つぎ》は片《かた》づけをしたい。","t":"아버지는 쉬는 날 가끔 빵을 만드세요. 저는 돕지도 않고 먹기만 해서 다음에는 뒷정리를 하고 싶어요.","y":"동사 사전형／ない형 + ことがある · 쉬는 날마다 반드시 하는 일이 아니라 가끔 빵을 만들어요. 반복되는 생활에서 가끔 예외가 생긴다는 말이에요. 과거 경험을 물으면 앞에 た형이 와요.","r":["「Vます형＋出す」는 ‘동작이 갑자기 시작됨’에 쓰여요. 泣き出す처럼 눈앞에서 새로운 움직임이 시작되는 순간을 잡아요.","","「Vてばかりいる」는 ‘한 행동에 지나치게 치우침’에 쓰여요. 같은 행동만 하는 모습에 화자의 불만이나 걱정이 실리기 쉬워요.","「～たまま／Nのまま」는 ‘한 상태를 유지함’에 쓰여요. 원래 바뀔 수도 있었던 상태가 뒤의 행동 중에도 이어져요."],"pg":188},"N4-34-Q01":{"id":"N4-34-Q01","lv":"N4","k":"문형 선택","s":"明日《あした》までにこの本《ほん》を返《かえ》さ（　）。返《かえ》す日《ひ》は変《か》えられない。","ops":["なきゃ","とく","てる","ちゃった"],"a":0,"f":"明日《あした》までにこの本《ほん》を返《かえ》さなきゃ。返《かえ》す日《ひ》は変《か》えられない。","t":"내일까지 이 책을 반납해야 해. 반납일은 바꿀 수 없어.","y":"Vない형에서 ない → なきゃ (いけない 생략 가능) · 自分でやらなきゃ처럼 의무의 뒷부분을 생략해도 뜻이 통해요.","r":["","「～とく／～どく」는 ‘나중을 위해 미리 해 둠’에 쓰여요. 나중에 쓸 것을 준비하거나 지금 상태를 그대로 두는 회화체예요.","「～てる／～でる」는 ‘진행이나 상태를 짧게 말함’에 쓰여요. いる의 い가 빠진 회화체예요. 뜻은 문맥에 따라 진행 중인 동작이나 현재 상태예요.","「～ちゃった／～じゃった」는 ‘그만 해 버림·완료’에 쓰여요. 원치 않던 결과에 대한 아쉬움이나 완전히 끝냈다는 느낌을 담아요."],"pg":189},"N4-34-Q02":{"id":"N4-34-Q02","lv":"N4","k":"문장 배열","s":"楽《たの》しみにしていたのに、★ ＿＿ ＿＿ ＿＿。","ops":["ちゃった","寝《ね》","映画《えいが》の","途中《とちゅう》で"],"a":2,"f":"楽《たの》しみにしていたのに、映画《えいが》の途中《とちゅう》で寝《ね》ちゃった。","t":"기대하던 영화였는데 중간에 그만 잠들었어.","y":"「～ちゃった／～じゃった」의 접속은 Vてしまった → ～ちゃった, Vでしまった → ～じゃった예요. 원치 않던 결과에 대한 아쉬움이나 완전히 끝냈다는 느낌을 담아요.","r":["4번째 조각이다. 「寝」 바로 뒤에 온다.","3번째 조각이다. 「途中で」 바로 뒤에 온다.","","2번째 조각이다. 「映画の」 바로 뒤에 온다."],"pg":189},"N4-34-Q03":{"id":"N4-34-Q03","lv":"N4","k":"문맥 연습","s":"「あ、待《ま》ち合《あ》わせの時間《じかん》を忘《わす》れちゃった。」「次《つぎ》は忘《わす》れないように、カレンダーに書《か》い（　）ね。」","ops":["なきゃ","たがる","っぱなし","とく"],"a":3,"f":"「あ、待《ま》ち合《あ》わせの時間《じかん》を忘《わす》れちゃった。」「次《つぎ》は忘《わす》れないように、カレンダーに書《か》いとくね。」","t":"“아, 약속 시간을 깜빡했어.” “다음에는 잊지 않게 달력에 써 둘게.”","y":"Vておく → ～とく, Vでおく → ～どく · 같은 일을 예방하려고 달력에 미리 써 둬요. 나중에 쓸 것을 준비하거나 지금 상태를 그대로 두는 회화체예요.","r":["‘해야 한다는 의무’의 뜻이다. 自分でやらなきゃ처럼 의무의 뒷부분을 생략해도 뜻이 통해요.","남이 어떤 행동을 하고 싶어 한다는 말이에요.","동사 어간 뒤에서 그대로 방치한 상태를 나타내요.",""],"pg":189},"N4-35-Q01":{"id":"N4-35-Q01","lv":"N4","k":"문형 선택","s":"五人《ごにん》（　）で申《もう》し込《こ》むと安《やす》くなります。四人《よにん》では安《やす》くなりません。","ops":["以上《いじょう》","以下《いか》","目《め》","ぐらい"],"a":0,"f":"五人《ごにん》以上《いじょう》で申《もう》し込《こ》むと安《やす》くなります。四人《よにん》では安《やす》くなりません。","t":"다섯 명 이상이 신청하면 저렴해져요. 네 명이면 할인되지 않아요.","y":"기준 수량 + 以上 · 十五歳以上은 열다섯 살도 들어가요. 바로 아래 수치는 제외돼요.","r":["","「수량＋以下」는 ‘그 수를 포함해 그보다 작음’에 쓰여요. 十キロ以下는 정확히 10kg까지예요. 10kg이 넘는 짐은 해당하지 않아요.","「수량사＋目」는 ‘앞에서 센 순번’에 쓰여요. 三人은 세 사람 모두를 가리키고, 三人目는 세 번째 한 사람을 가리켜요.","「수량＋ぐらい」는 ‘대략적인 수량’에 쓰여요. 정확한 수치를 세지 않았거나 어림잡아 말할 때 써요."],"pg":190},"N4-35-Q02":{"id":"N4-35-Q02","lv":"N4","k":"문장 배열","s":"この箱《はこ》には＿＿ ＿＿ ＿＿ ★。","ops":["入《い》れてください","以下《いか》の","荷物《にもつ》を","三《さん》キロ"],"a":0,"f":"この箱《はこ》には三《さん》キロ以下《いか》の荷物《にもつ》を入《い》れてください。","t":"이 상자에는 3kg 이하의 짐을 넣어 주세요.","y":"三キロ → 以下の → 荷物を → 入れてください 순서로 연결한다. ★는 4번째다. 「수량＋以下」의 접속은 기준 수량 + 以下예요. 十キロ以下는 정확히 10kg까지예요. 10kg이 넘는 짐은 해당하지 않아요.","r":["","2번째 조각이다. 「三キロ」 바로 뒤에 온다.","3번째 조각이다. 「以下の」 바로 뒤에 온다.","1번째 조각이다. 「以下の」 앞에서 시작한다."],"pg":190},"N4-35-Q03":{"id":"N4-35-Q03","lv":"N4","k":"문맥 연습","s":"前《まえ》から二人《ふたり》（　）のお客《きゃく》さんは、小《ちい》さい箱《はこ》を持《も》っています。この箱《はこ》には重《おも》さ二《に》キロ以下《いか》の物《もの》だけ入《い》れられます。二《に》キロを超《こ》える物《もの》は別《べつ》の箱《はこ》です。","ops":["以下《いか》","目《め》","ぐらい","以上《いじょう》"],"a":1,"f":"前《まえ》から二人《ふたり》目《め》のお客《きゃく》さんは、小《ちい》さい箱《はこ》を持《も》っています。この箱《はこ》には重《おも》さ二《に》キロ以下《いか》の物《もの》だけ入《い》れられます。二《に》キロを超《こ》える物《もの》は別《べつ》の箱《はこ》です。","t":"앞에서 두 번째 손님은 작은 상자를 들고 있어요. 이 상자에는 2kg 이하인 물건만 넣을 수 있어요. 2kg을 넘는 물건은 다른 상자를 써요.","y":"수 또는 수량사 + 目 · 「前から」가 두 사람 전체가 아니라 앞에서 센 순번을 요구해요. 三人은 세 사람 모두를 가리키고, 三人目는 세 번째 한 사람을 가리켜요.","r":["「수량＋以下」는 ‘그 수를 포함해 그보다 작음’에 쓰여요. 十キロ以下는 정확히 10kg까지예요. 10kg이 넘는 짐은 해당하지 않아요.","","「수량＋ぐらい」는 ‘대략적인 수량’에 쓰여요. 정확한 수치를 세지 않았거나 어림잡아 말할 때 써요.","「수량＋以上」는 ‘그 수를 포함해 그보다 큼’에 쓰여요. 十五歳以上은 열다섯 살도 들어가요. 바로 아래 수치는 제외돼요."],"pg":190},"N3-01-Q01":{"id":"N3-01-Q01","lv":"N3","k":"문형 선택","s":"明日は祝日《しゅくじつ》（　）、窓口《まどぐち》は休《やす》みです。","ops":["だので","なのに","のので","なので"],"a":3,"f":"明日は祝日《しゅくじつ》なので、窓口《まどぐち》は休《やす》みです。","t":"내일은 공휴일이라 창구가 쉽니다.","y":"「明日は祝日」가 이유이고 「窓口は休みです」가 그에 따른 결과입니다. 명사 「祝日」에 원인·이유를 나타내는 「なので」를 붙입니다.","r":["명사를 「ので」 앞에 놓을 때는 「祝日なので」로 연결합니다. 보통체 단정의 だ를 그대로 붙인 「祝日だので」라는 결합은 이 문형에 맞지 않습니다.","「祝日なのに」 뒤에는 공휴일이라는 사실에서 예상하기 어려운 결과가 와야 합니다. 창구가 쉰다는 것은 공휴일의 자연스러운 결과이므로 원인을 잇는 문형이 필요합니다.","「祝日のので」처럼 명사를 수식할 때 쓰는 「の」를 「ので」 앞에 덧붙이지 않습니다. 명사 「祝日」 다음에 필요한 연결은 「な＋ので」입니다.",""],"pg":259},"N3-01-Q02":{"id":"N3-01-Q02","lv":"N3","k":"문장 배열","s":"展示《てんじ》に行《い》く＿＿ ★ ＿＿ ＿＿。","ops":["の時間《じかん》を","開館《かいかん》","確認《かくにん》しておこう","なら"],"a":1,"f":"展示《てんじ》に行《い》くなら開館《かいかん》の時間《じかん》を確認《かくにん》しておこう。","t":"전시에 갈 거라면 개관 시간을 확인해 두자.","y":"なら → 開館 → の時間を → 確認しておこう 순서로 연결한다. ★는 2번째다. なら가 앞 조건을 닫고 開館の時間を가 확인 행동의 대상이에요.","r":["3번째 조각이다. 「開館」 바로 뒤에 온다.","","4번째 조각이다. 「の時間を」 바로 뒤에 온다.","1번째 조각이다. 「開館」 앞에서 시작한다."],"pg":259},"N3-01-Q03":{"id":"N3-01-Q03","lv":"N3","k":"문맥 연습","s":"受付《うけつけ》のロボットに番号《ばんごう》を入力《にゅうりょく》する（　）、今《いま》の順番《じゅんばん》が画面《がめん》に出《で》ます。予約《よやく》していたのに自分《じぶん》の番号《ばんごう》が表示《ひょうじ》されない場合《ばあい》は、係《かかり》の人《ひと》に声《こえ》をかけてください。","ops":["たら","と","のに","ので"],"a":1,"f":"受付《うけつけ》のロボットに番号《ばんごう》を入力《にゅうりょく》すると、今《いま》の順番《じゅんばん》が画面《がめん》に出《で》ます。予約《よやく》していたのに自分《じぶん》の番号《ばんごう》が表示《ひょうじ》されない場合《ばあい》は、係《かかり》の人《ひと》に声《こえ》をかけてください。","t":"접수 로봇에 번호를 입력하면 현재 순서가 화면에 나옵니다. 예약했는데도 자신의 번호가 표시되지 않는 경우에는 직원에게 말해 주세요.","y":"입력 시 자동으로 화면이 작동하는 일반 조건이에요.","r":["학습 문형의 기본 쓰임은 ‘특정 일이 이루어진 다음’입니다. 前의 入力する에 직접 붙일 수 없어요.","","앞 내용에서 예상할 수 있는 결과와 뒤의 사실이 어긋날 때 쓸 수 있습니다. 입력과 표시가 기대와 어긋나지 않아요.","학습 문형의 기본 쓰임은 ‘이유·배경 제시’입니다. 별도의 이유가 되어 자동 작동 관계가 약해져요."],"pg":259},"N3-02-Q01":{"id":"N3-02-Q01","lv":"N3","k":"문형 선택","s":"大事《だいじ》な名前《なまえ》を忘《わす》れない（　）、メモを残《のこ》しておきました。","ops":["にしては","ように","ほど","のに"],"a":1,"f":"大事《だいじ》な名前《なまえ》を忘《わす》れないように、メモを残《のこ》しておきました。","t":"중요한 이름을 잊지 않도록 메모를 남겨 두었습니다.","y":"동사 기본형·가능형·ない형 + ように · 잊는 일을 피하겠다는 목표에 ない형＋ように를 써요.","r":["예상과 다른 결과를 말하는 관계가 없어요.","","학습 문형의 기본 쓰임은 ‘기준만큼에 미치지 못함’입니다. 잊지 않는 정도를 잰다는 뜻은 맞지 않아요.","앞 내용에서 예상할 수 있는 결과와 뒤의 사실이 어긋날 때 쓸 수 있습니다. ‘잊지 않는데도’가 되어 의도를 전달하지 못해요."],"pg":260},"N3-02-Q02":{"id":"N3-02-Q02","lv":"N3","k":"문장 배열","s":"多数決《たすうけつ》の結果《けっか》、＿＿ ＿＿ ★ ＿＿。","ops":["来週《らいしゅう》","朝《あさ》に練習《れんしゅう》する","ことになりました","から"],"a":1,"f":"多数決《たすうけつ》の結果《けっか》、来週《らいしゅう》から朝《あさ》に練習《れんしゅう》することになりました。","t":"다수결 결과 다음 주부터 아침에 연습하기로 정해졌습니다.","y":"来週 → から → 朝に練習する → ことになりました 순서로 연결한다. ★는 3번째다. 来週から가 시작 시점, 朝に練習する가 결정 내용이고 ことになりました로 결과를 전해요.","r":["1번째 조각이다. 「から」 앞에서 시작한다.","","4번째 조각이다. 「朝に練習する」 바로 뒤에 온다.","2번째 조각이다. 「来週」 바로 뒤에 온다."],"pg":260},"N3-02-Q03":{"id":"N3-02-Q03","lv":"N3","k":"문맥 연습","s":"展示《てんじ》物《ぶつ》に初《はじ》めて触《ふ》れる人《ひと》でも仕組《しく》みが分《わ》かる（　）、操作《そうさ》ボタンのそばに短《みじか》い説明《せつめい》を置《お》きました。次回《じかい》からは必要《ひつよう》な人《ひと》に紙《かみ》の案内《あんない》も配《くば》ることになりました。会議《かいぎ》でそう決《き》まりました。","ops":["ことに","たびに","ように","のに"],"a":2,"f":"展示《てんじ》物《ぶつ》に初《はじ》めて触《ふ》れる人《ひと》でも仕組《しく》みが分《わ》かるように、操作《そうさ》ボタンのそばに短《みじか》い説明《せつめい》を置《お》きました。次回《じかい》からは必要《ひつよう》な人《ひと》に紙《かみ》の案内《あんない》も配《くば》ることになりました。会議《かいぎ》でそう決《き》まりました。","t":"전시물을 처음 접하는 사람도 작동 원리를 알 수 있도록 조작 버튼 옆에 설명을 두었습니다. 다음부터는 필요한 사람에게 종이 안내도 배부하기로 정해졌습니다. 회의에서 그렇게 결정됐습니다.","y":"동사 기본형·가능형·ない형 + ように · 관람객이 원리를 이해하는 상태를 만들기 위한 조치예요.","r":["수식하는 문형이 아니며 의도한 결과에 붙일 수 없어요.","설명을 매번 다시 놓는다는 뜻이 아니에요.","","앞 내용에서 예상할 수 있는 결과와 뒤의 사실이 어긋날 때 쓸 수 있습니다. 전후의 내용에 모순이나 기대 이탈이 없어요."],"pg":260},"N3-03-Q01":{"id":"N3-03-Q01","lv":"N3","k":"문형 선택","s":"強《つよ》い風《かぜ》で紙《かみ》が床《ゆか》に（　）。","ops":["落《お》としてあります","落《お》としてください","落《お》としました","落《お》ちました"],"a":3,"f":"強《つよ》い風《かぜ》で紙《かみ》が床《ゆか》に落《お》ちました。","t":"강한 바람 때문에 종이가 바닥에 떨어졌습니다.","y":"바람으로 종이 자체가 떨어지는 변화이므로 자동사 落ちる예요.","r":["누군가 목적을 갖고 해 놓은 결과라는 뜻이에요.","누군가에게 떨어뜨리라고 시켜요.","누군가 종이를 떨어뜨리는 타동사예요.",""],"pg":261},"N3-03-Q02":{"id":"N3-03-Q02","lv":"N3","k":"문장 배열","s":"あとで使《つか》えるように、＿＿ ★ ＿＿ ＿＿。","ops":["入《い》り口《ぐち》の","空《あ》いた箱《ばこ》が","横《よこ》に","積《つ》んであります"],"a":0,"f":"あとで使《つか》えるように、空《あ》いた箱《ばこ》が入《い》り口《ぐち》の横《よこ》に積《つ》んであります。","t":"나중에 쓸 수 있도록 빈 상자가 입구 옆에 쌓여 있습니다.","y":"空いた箱が → 入り口の → 横に → 積んであります 순서로 연결한다. ★는 2번째다. 入り口の横に가 장소라 붙어야 하고 의도적으로 쌓은 상태에는 積んであります예요.","r":["","1번째 조각이다. 「入り口の」 앞에서 시작한다.","3번째 조각이다. 「入り口の」 바로 뒤에 온다.","4번째 조각이다. 「横に」 바로 뒤에 온다."],"pg":261},"N3-03-Q03":{"id":"N3-03-Q03","lv":"N3","k":"문맥 연습","s":"会場《かいじょう》に着《つ》くと、椅子《いす》がすでにきれいに並《なら》んでいました。ところが受付《うけつけ》に資料《しりょう》がありません。札《さつ》を見《み》ると、ここは別《べつ》の会議室《かいぎしつ》（　）ようです。","ops":["だ","な","の","を"],"a":2,"f":"会場《かいじょう》に着《つ》くと、椅子《いす》がすでにきれいに並《なら》んでいました。ところが受付《うけつけ》に資料《しりょう》がありません。札《さつ》を見《み》ると、ここは別《べつ》の会議室《かいぎしつ》のようです。","t":"회장에 도착하자 의자가 이미 깔끔하게 줄지어 있었습니다. 그런데 접수처에 자료가 없습니다. 표지를 보니 여기는 다른 회의실인 것 같습니다.","y":"표지라는 단서로 판단하며 명사＋のようだ를 써요.","r":["회장이라는 명사에는 の로 よう를 이어야 해요.","会議室은 な형용사가 아니에요.","","목적격 조사가 들어갈 자리가 아니에요."],"pg":261},"N3-04-Q01":{"id":"N3-04-Q01","lv":"N3","k":"문형 선택","s":"パンが冷《さ》めない（　）、みんなに分《わ》けよう。","ops":["ばかりに","うちに","ところで","たびに"],"a":1,"f":"パンが冷《さ》めないうちに、みんなに分《わ》けよう。","t":"빵이 식기 전에 모두에게 나눠 주자.","y":"보통형·Vている·Vない + うちに / 명사＋のうちに · 아직 식지 않은 동안에 나누려는 행동이므로 うちに예요.","r":["학습 문형의 기본 쓰임은 ‘한 가지 원인에 대한 유감’입니다. 행동의 계기가 낳은 부정적 결과가 아니에요.","","학습 문형의 기본 쓰임은 ‘해 보아도 결과가 달라지지 않음’입니다. 상태가 변하기 전을 정하지 못해요.","식지 않는 일이 반복되는 상황이 아니에요."],"pg":262},"N3-04-Q02":{"id":"N3-04-Q02","lv":"N3","k":"문장 배열","s":"試験《しけん》を＿＿ ★ ＿＿ ＿＿。","ops":["受《う》ける","苦手《にがて》な分野《ぶんや》が","違《ちが》って見《み》えます","たびに"],"a":3,"f":"試験《しけん》を受《う》けるたびに苦手《にがて》な分野《ぶんや》が違《ちが》って見《み》えます。","t":"시험을 볼 때마다 자신이 약한 분야가 다르게 보입니다.","y":"受ける → たびに → 苦手な分野が → 違って見えます 순서로 연결한다. ★는 2번째다. 기본형 受ける 뒤에 매번을 뜻하는 たびに가 오고 주어 苦手な分野が가 이어져요.","r":["1번째 조각이다. 「たびに」 앞에서 시작한다.","3번째 조각이다. 「たびに」 바로 뒤에 온다.","4번째 조각이다. 「苦手な分野が」 바로 뒤에 온다.",""],"pg":262},"N3-04-Q03":{"id":"N3-04-Q03","lv":"N3","k":"문맥 연습","s":"夕方《ゆうがた》から雨《あめ》が強《つよ》くなると聞《き》きました。雨《あめ》が弱《よわ》いうちに出《で》かけます。荷物《にもつ》が届《とど》く予定《よてい》ですが、家《いえ》を空《あ》けている間《あいだ》に届《とど》いたら、夜《よる》に受《う》け取《と》れるよう再配達《さいはいたつ》を頼《たの》みます。今《いま》はその連絡先《れんらくさき》を調《しら》べている（　）です。","ops":["あとで","ばかり","ところ","たびに"],"a":2,"f":"夕方《ゆうがた》から雨《あめ》が強《つよ》くなると聞《き》きました。雨《あめ》が弱《よわ》いうちに出《で》かけます。荷物《にもつ》が届《とど》く予定《よてい》ですが、家《いえ》を空《あ》けている間《あいだ》に届《とど》いたら、夜《よる》に受《う》け取《と》れるよう再配達《さいはいたつ》を頼《たの》みます。今《いま》はその連絡先《れんらくさき》を調《しら》べているところです。","t":"저녁부터 비가 강해진다고 들었습니다. 비가 약할 때 나갑니다. 택배가 올 예정인데 집을 비운 사이에 도착하면 밤에 받을 수 있게 재배달을 부탁합니다. 지금은 연락처를 알아보는 중입니다.","y":"調べている와 今이 함께 쓰여 현재 한창 진행 중임을 나타내요.","r":["그 다음에 하겠다는 시점이 아니에요.","학습 문형의 기본 쓰임은 ‘한쪽에 치우쳐 반복’입니다. 그 행동만 한다는 반복의 뉘앙스가 들어요.","","지금 하는 상태를 설명하지 않아요."],"pg":262},"N3-05-Q01":{"id":"N3-05-Q01","lv":"N3","k":"문형 선택","s":"私《わたくし》は普段《ふだん》どおり妹《いもうと》に「お願《ねが》い」と声《こえ》をかけ、髪《かみ》の後《うし》ろをスマホで撮《と》って（　）。","ops":["あげた","くれた","もらった","いただいた"],"a":2,"f":"私《わたくし》は普段《ふだん》どおり妹《いもうと》に「お願《ねが》い」と声《こえ》をかけ、髪《かみ》の後《うし》ろをスマホで撮《と》ってもらった。","t":"나는 늘 하던 대로 여동생에게 부탁해 스마트폰으로 뒷머리 사진을 찍어 받았다.","y":"Vて형＋もらう의 과거 · 도움을 받은 쪽에서 말하며 행동한 사람은 흔히 に로 표시해요.","r":["내 쪽에서 남을 도와줌. 행동한 사람이 다른 사람을 위해 한 일을 말해요. 윗사람에게 직접 생색내는 말로 쓰지 않아요.","상대가 내 쪽을 도와줌. 행동한 사람이 주어이고 나 또는 내 편이 혜택을 받아요.","","윗사람에게 도움을 받음. もらった의 겸양 표현으로 도움을 준 사람에 대한 공손함을 드러내요."],"pg":263},"N3-05-Q02":{"id":"N3-05-Q02","lv":"N3","k":"문장 배열","s":"＿＿ ＿＿ ★ ＿＿だった。","ops":["仲間《なかま》に頼《たの》んで送《おく》ってもらったのは","録音《ろくおん》に","失敗《しっぱい》した僕《ぼく》が","予備《よび》の音源《おんげん》"],"a":0,"f":"録音《ろくおん》に失敗《しっぱい》した僕《ぼく》が仲間《なかま》に頼《たの》んで送《おく》ってもらったのは予備《よび》の音源《おんげん》だった。","t":"녹음에 실패한 내가 동료에게 부탁해서 보내 받은 것은 예비 음원이었다.","y":"録音に → 失敗した僕が → 仲間に頼んで送ってもらったのは → 予備の音源. 도움을 받은 쪽에서 말하며 행동한 사람은 흔히 に로 표시해요.","r":["","1번째, 「失敗した僕が」 앞에 온다.","2번째, 「録音に」 다음, 「仲間に頼んで送ってもらったのは」 앞에 온다.","4번째, 「仲間に頼んで送ってもらったのは」 다음에 온다."],"pg":263},"N3-05-Q03":{"id":"N3-05-Q03","lv":"N3","k":"문맥 연습","s":"式典後《しきてんご》のお礼状《れいじょう》には、「市長《しちょう》に直接《ちょくせつ》お祝《いわ》いの言葉《ことば》をかけて（　）ことは一生《いっしょう》の思《おも》い出《だ》です」と丁寧《ていねい》に記《しる》した。 式典《しきてん》では、緊張《きんちょう》していた私《わたくし》に、隣《となり》に座《すわ》った友人《ゆうじん》も小声《こごえ》で「大丈夫《だいじょうぶ》」と言《い》ってくれた。","ops":["あげた","もらった","いただいた","くれた"],"a":2,"f":"式典後《しきてんご》のお礼状《れいじょう》には、「市長《しちょう》に直接《ちょくせつ》お祝《いわ》いの言葉《ことば》をかけていただいたことは一生《いっしょう》の思《おも》い出《だ》です」と丁寧《ていねい》に記《しる》した。 式典《しきてん》では、緊張《きんちょう》していた私《わたくし》に、隣《となり》に座《すわ》った友人《ゆうじん》も小声《こごえ》で「大丈夫《だいじょうぶ》」と言《い》ってくれた。","t":"기념식 뒤 감사장에는 “시장님께 직접 축하 말씀을 들은 것은 평생의 추억입니다”라고 정중히 적었다. 기념식에서는 옆자리에 앉은 친구도 긴장한 내게 작은 목소리로 괜찮다고 말해 주었다.","y":"Vて형＋いただく의 과거 · もらった의 겸양 표현으로 도움을 준 사람에 대한 공손함을 드러내요.","r":["내 쪽에서 남을 도와줌. 행동한 사람이 다른 사람을 위해 한 일을 말해요. 윗사람에게 직접 생색내는 말로 쓰지 않아요.","상대에게 도움을 받음. 도움을 받은 쪽에서 말하며 행동한 사람은 흔히 に로 표시해요.","","상대가 내 쪽을 도와줌. 행동한 사람이 주어이고 나 또는 내 편이 혜택을 받아요."],"pg":263},"N3-06-Q01":{"id":"N3-06-Q01","lv":"N3","k":"문형 선택","s":"海外《かいがい》から動物《どうぶつ》を連《つ》れてくるときは、事前《じぜん》に必要書類《ひつようしょるい》をそろえ（　）。","ops":["てはいけない","なければならない","てもいい","なくてもいい"],"a":1,"f":"海外《かいがい》から動物《どうぶつ》を連《つ》れてくるときは、事前《じぜん》に必要書類《ひつようしょるい》をそろえなければならない。","t":"해외에서 동물을 데려올 때는 미리 필요한 서류를 갖춰야 한다.","y":"ない형에서 い→ければ＋ならない · 반드시 할 일을 나타내요. 하지 않으면 기준이나 요구를 충족할 수 없어요.","r":["행동을 금지함. 그 행동을 하는 것을 규칙으로 막아요. で형에서는 ではいけない가 돼요.","","행동을 허용함. 허가받은 행동을 해도 좋다는 뜻이에요. 반드시 해야 한다는 뜻은 없어요.","행동을 생략해도 됨. 행동할 의무를 면제해요. 하고 싶으면 해도 되는 상황도 포함해요."],"pg":264},"N3-06-Q02":{"id":"N3-06-Q02","lv":"N3","k":"문장 배열","s":"ここで＿＿ ★ ＿＿ ＿＿。","ops":["のは、予約専用《よやくせんよう》の","席《せき》だからだ","並《なら》ばなくてもいい","列《れつ》に"],"a":2,"f":"ここで列《れつ》に並《なら》ばなくてもいいのは、予約専用《よやくせんよう》の席《せき》だからだ。","t":"여기서 줄을 서지 않아도 되는 것은 예약 전용 좌석이기 때문이다.","y":"列に → 並ばなくてもいい → のは、予約専用の → 席だからだ. 행동할 의무를 면제해요. 하고 싶으면 해도 되는 상황도 포함해요.","r":["3번째, 「並ばなくてもいい」 다음, 「席だからだ」 앞에 온다.","4번째, 「のは、予約専用の」 다음에 온다.","","1번째, 「並ばなくてもいい」 앞에 온다."],"pg":264},"N3-06-Q03":{"id":"N3-06-Q03","lv":"N3","k":"문맥 연습","s":"自転車《じてんしゃ》を船《ふね》に載《の》せるには、先《さき》に係員《かかりいん》に台数《だいすう》を伝《つた》えなければならない。 船内《せんない》では、自転車《じてんしゃ》を持《も》ち込《こ》める場所《ばしょ》が決《き》まっている。客席《きゃくせき》の入口《いりぐち》に止《と》め（　）。","ops":["てもいい","なければならない","てはいけない","なくてもいい"],"a":2,"f":"自転車《じてんしゃ》を船《ふね》に載《の》せるには、先《さき》に係員《かかりいん》に台数《だいすう》を伝《つた》えなければならない。 船内《せんない》では、自転車《じてんしゃ》を持《も》ち込《こ》める場所《ばしょ》が決《き》まっている。客席《きゃくせき》の入口《いりぐち》に止《と》めてはいけない。","t":"자전거를 배에 실으려면 먼저 직원에게 대수를 알려야 한다. 배 안에는 자전거를 들여놓을 장소가 정해져 있다. 객실 입구에 세워서는 안 된다.","y":"긍정 て형＋はいけない · 그 행동을 하는 것을 규칙으로 막아요. で형에서는 ではいけない가 돼요.","r":["행동을 허용함. 허가받은 행동을 해도 좋다는 뜻이에요. 반드시 해야 한다는 뜻은 없어요.","행동이 의무임. 반드시 할 일을 나타내요. 하지 않으면 기준이나 요구를 충족할 수 없어요.","","행동을 생략해도 됨. 행동할 의무를 면제해요. 하고 싶으면 해도 되는 상황도 포함해요."],"pg":264},"N3-07-Q01":{"id":"N3-07-Q01","lv":"N3","k":"문형 선택","s":"両親《りょうしん》にはまだ話《はな》していないが、私《わたくし》は遠《とお》くの専門学校《せんもんがっこう》を受《う》ける（　）。","ops":["ことにしている","予定《よてい》だ","つもりはない","つもりだ"],"a":3,"f":"両親《りょうしん》にはまだ話《はな》していないが、私《わたくし》は遠《とお》くの専門学校《せんもんがっこう》を受《う》けるつもりだ。","t":"아직 부모님께 말씀드리지 않았지만 나는 멀리 있는 전문학교에 지원할 생각이다.","y":"V기본형＋つもりだ · 결정권이 있는 화자나 당사자의 의도를 말해요.","r":["실천해 온 개인 원칙. 한 번의 결심보다 스스로 정해 반복하는 방식에 초점을 둬요.","정해진 일정. 행사·공사·교통편처럼 시간표나 계획에 잡힌 일을 알려요.","할 의사가 없음. 동작을 할 생각 자체가 없음을 명시해요.",""],"pg":265},"N3-07-Q02":{"id":"N3-07-Q02","lv":"N3","k":"문장 배열","s":"朝食《ちょうしょく》の前に★ ＿＿ ＿＿ ＿＿。","ops":["健康日記《けんこうにっき》を始《はじ》めた","そう決《き》めたのは","日《ひ》だった","体重《たいじゅう》を記録《きろく》することにしている。"],"a":3,"f":"朝食《ちょうしょく》の前《まえ》に体重《たいじゅう》を記録《きろく》することにしている。そう決《き》めたのは健康日記《けんこうにっき》を始《はじ》めた日《ひ》だった。","t":"아침 식사 전에 체중을 기록하는 것을 원칙으로 삼고 있다. 그렇게 정한 것은 건강 일기를 시작한 날이었다.","y":"体重を記録することにしている。 → そう決めたのは → 健康日記を始めた → 日だった. 한 번의 결심보다 스스로 정해 반복하는 방식에 초점을 둬요.","r":["3번째, 「そう決めたのは」 다음, 「日だった」 앞에 온다.","2번째, 「体重を記録することにしている。」 다음, 「健康日記を始めた」 앞에 온다.","4번째, 「健康日記を始めた」 다음에 온다.",""],"pg":265},"N3-07-Q03":{"id":"N3-07-Q03","lv":"N3","k":"문맥 연습","s":"協力《きょうりょく》はするが、他《た》の二人《ふたり》の仕事《しごと》まで引《ひ》き受《う》ける（　）。 負担《ふたん》を一人《ひとり》で抱《かか》えないよう、私《わたくし》は頼《たの》まれるたびに役割《やくわり》の範囲《はんい》を確認《かくにん》することにしている。","ops":["つもりだ","つもりはない","予定《よてい》だ","ことにしている"],"a":1,"f":"協力《きょうりょく》はするが、他《た》の二人《ふたり》の仕事《しごと》まで引《ひ》き受《う》けるつもりはない。 負担《ふたん》を一人《ひとり》で抱《かか》えないよう、私《わたくし》は頼《たの》まれるたびに役割《やくわり》の範囲《はんい》を確認《かくにん》することにしている。","t":"협력은 하겠지만 다른 두 사람의 일까지 맡을 생각은 없다. 부담을 혼자 떠안지 않으려고 나는 부탁을 받을 때마다 역할 범위를 확인하기로 하고 있다.","y":"V기본형＋つもりはない · 동작을 할 생각 자체가 없음을 명시해요.","r":["스스로 하려는 의향. 결정권이 있는 화자나 당사자의 의도를 말해요.","","정해진 일정. 행사·공사·교통편처럼 시간표나 계획에 잡힌 일을 알려요.","실천해 온 개인 원칙. 한 번의 결심보다 스스로 정해 반복하는 방식에 초점을 둬요."],"pg":265},"N3-08-Q01":{"id":"N3-08-Q01","lv":"N3","k":"문형 선택","s":"会場《かいじょう》の出口《でぐち》で靴《くつ》を履《は》き（　）が、傘《かさ》を椅子《いす》の下《した》に置《お》いたのを思《おも》い出《だ》して戻《もど》った。","ops":["はずだった","かけた","続《つづ》けた","終《お》えた"],"a":1,"f":"会場《かいじょう》の出口《でぐち》で靴《くつ》を履《は》きかけたが、傘《かさ》を椅子《いす》の下《した》に置《お》いたのを思《おも》い出《だ》して戻《もど》った。","t":"행사장 출구에서 신발을 신으려다가 의자 밑에 우산을 둔 것이 생각나 돌아왔다.","y":"Vます형의 ます를 빼고＋かけた · 막 하려던 순간이나 시작한 뒤 중단된 동작을 나타내요.","r":["이미 시작했을 것으로 생각했다는 뜻이라면 履いたはずだった처럼 완결형이 있어야 합니다. 이 빈칸 앞은 어간 履き입니다.","","행동을 지속함. 고비나 오랜 시간에도 같은 동작이 이어졌음을 보여 줘요.","예정한 일을 마침. 목표한 분량의 의식적인 행동을 마지막까지 끝내요."],"pg":266},"N3-08-Q02":{"id":"N3-08-Q02","lv":"N3","k":"문장 배열","s":"★ ＿＿ ＿＿ ＿＿響《ひび》き始《はじ》めた。","ops":["上映《じょうえい》の","終了《しゅうりょう》と同時《どうじ》に","後《うし》ろの列《れつ》から","拍手《はくしゅ》の音が"],"a":0,"f":"上映《じょうえい》の終了《しゅうりょう》と同時《どうじ》に後《うし》ろの列《れつ》から拍手《はくしゅ》の音《おと》が響《ひび》き始《はじ》めた。","t":"상영이 끝남과 동시에 뒷줄에서 박수 소리가 울리기 시작했다.","y":"上映の → 終了と同時に → 後ろの列から → 拍手の音が. 전에 하지 않던 행동에 착수하거나 변화가 눈에 띄기 시작해요.","r":["","2번째, 「上映の」 다음, 「後ろの列から」 앞에 온다.","3번째, 「終了と同時に」 다음, 「拍手の音が」 앞에 온다.","4번째, 「後ろの列から」 다음에 온다."],"pg":266},"N3-08-Q03":{"id":"N3-08-Q03","lv":"N3","k":"문맥 연습","s":"外国《がいこく》からの注文《ちゅうもん》が初《はじ》めて入《はい》り、工房《こうぼう》は英語《えいご》の案内《あんない》を作《つく》り（　）。 完成《かんせい》した案内《あんない》を箱《ばこ》に入《い》れかけたとき、職人《しょくにん》は電話番号《でんわばんごう》の間違《まちが》いに気《き》づいて手《て》を止《と》めた。","ops":["始《はじ》めた","終《お》えた","続《つづ》けた","かけた"],"a":0,"f":"外国《がいこく》からの注文《ちゅうもん》が初《はじ》めて入《はい》り、工房《こうぼう》は英語《えいご》の案内《あんない》を作《つく》り始《はじ》めた。 完成《かんせい》した案内《あんない》を箱《ばこ》に入《い》れかけたとき、職人《しょくにん》は電話番号《でんわばんごう》の間違《まちが》いに気《き》づいて手《て》を止《と》めた。","t":"외국에서 처음 주문이 들어오자 공방은 영어 안내문을 만들기 시작했다. 완성된 안내문을 상자에 넣으려던 참에 장인은 전화번호가 틀린 걸 깨닫고 손을 멈췄다.","y":"Vます형의 ます를 빼고＋始めた · 전에 하지 않던 행동에 착수하거나 변화가 눈에 띄기 시작해요.","r":["","예정한 일을 마침. 목표한 분량의 의식적인 행동을 마지막까지 끝내요.","행동을 지속함. 고비나 오랜 시간에도 같은 동작이 이어졌음을 보여 줘요.","하려다가 멈춤. 막 하려던 순간이나 시작한 뒤 중단된 동작을 나타내요."],"pg":266},"N3-09-Q01":{"id":"N3-09-Q01","lv":"N3","k":"문형 선택","s":"本人《ほんにん》かどうか確《たし》かめようと、昔《むかし》二人《ふたり》だけで決《き》めた合言葉《あいことば》を言《い》って（　）。","ops":["あった","しまった","おいた","みた"],"a":3,"f":"本人《ほんにん》かどうか確《たし》かめようと、昔《むかし》二人《ふたり》だけで決《き》めた合言葉《あいことば》を言《い》ってみた。","t":"본인인지 확인하려고 예전에 둘만 정한 암호를 말해 봤다.","y":"Vて형＋みた · 결과를 확인하고 싶어 직접 시도하는 행동이에요.","r":["누군가 해 둔 상태. 발견한 결과 상태를 말하며 대상에 흔히 が가 붙어요.","뜻하지 않게 해 버림. 후회·아쉬움이 있는 사건이나 완결을 표현해요.","나중을 위해 미리 함. 행위자가 무엇을 준비했는지 말해요.",""],"pg":267},"N3-09-Q02":{"id":"N3-09-Q02","lv":"N3","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿住所《じゅうしょ》だった。","ops":["鉛筆《えんぴつ》で書《か》いてあったのは、","裏側《うらがわ》に","送《おく》り主《ぬし》の","封筒《ふうとう》の"],"a":1,"f":"封筒《ふうとう》の裏側《うらがわ》に鉛筆《えんぴつ》で書《か》いてあったのは、送《おく》り主《ぬし》の住所《じゅうしょ》だった。","t":"봉투 뒷면에 연필로 적혀 있던 것은 보낸 사람의 주소였다.","y":"封筒の → 裏側に → 鉛筆で書いてあったのは、 → 送り主の. 발견한 결과 상태를 말하며 대상에 흔히 が가 붙어요.","r":["3번째, 「裏側に」 다음, 「送り主の」 앞에 온다.","","4번째, 「鉛筆で書いてあったのは、」 다음에 온다.","1번째, 「裏側に」 앞에 온다."],"pg":267},"N3-09-Q03":{"id":"N3-09-Q03","lv":"N3","k":"문맥 연습","s":"白《しろ》い布《ぬの》が染《そ》まるか知《し》りたくて、タマネギの皮《かわ》と一緒《いっしょ》に煮《に》て（　）。 取《と》り出《だ》すとき、気《き》に入《はい》っていた白《しろ》いシャツにまで汁《しる》を飛《と》ばしてしまった。","ops":["おいた","しまった","あった","みた"],"a":3,"f":"白《しろ》い布《ぬの》が染《そ》まるか知《し》りたくて、タマネギの皮《かわ》と一緒《いっしょ》に煮《に》てみた。 取《と》り出《だ》すとき、気《き》に入《はい》っていた白《しろ》いシャツにまで汁《しる》を飛《と》ばしてしまった。","t":"흰 천에 색이 드는지 알고 싶어 양파 껍질과 함께 끓여 봤다. 꺼낼 때 마음에 들던 흰 셔츠에까지 국물을 튀기고 말았다.","y":"Vて형＋みた · 결과를 확인하고 싶어 직접 시도하는 행동이에요.","r":["나중을 위해 미리 함. 행위자가 무엇을 준비했는지 말해요.","뜻하지 않게 해 버림. 후회·아쉬움이 있는 사건이나 완결을 표현해요.","누군가 해 둔 상태. 발견한 결과 상태를 말하며 대상에 흔히 が가 붙어요.",""],"pg":267},"N3-10-Q01":{"id":"N3-10-Q01","lv":"N3","k":"문형 선택","s":"客《きゃく》がレジに忘《わす》れた傘《かさ》を渡《わた》そうと追《お》いかけたが、客《きゃく》はもう角《かど》を曲《ま》がって（　）。","ops":["くる","いった","いく","きた"],"a":1,"f":"客《きゃく》がレジに忘《わす》れた傘《かさ》を渡《わた》そうと追《お》いかけたが、客《きゃく》はもう角《かど》を曲《ま》がっていった。","t":"손님이 계산대에 두고 간 우산을 건네려고 뒤쫓아갔지만, 손님은 이미 모퉁이를 돌아 멀어졌다.","y":"Vて형＋いった · 이 단원에서는 바라보는 사람에게서 대상이 멀어진 과거 장면을 나타내요.","r":["가서 행동한 뒤 돌아옴. 화자가 잠시 자리를 떠나 행동한 뒤 원래 장소로 돌아와요.","","앞으로 이어질 변화. 기준 시점 이후 변화가 진행되는 방향을 내다봐요.","과거부터 지금까지 변화. 이전 상태에서 말하는 시점으로 이어진 변화나 축적을 돌아봐요."],"pg":268},"N3-10-Q02":{"id":"N3-10-Q02","lv":"N3","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★ここにいて。","ops":["集合場所《しゅうごうばしょ》を","聞《き》いてくるから、君《きみ》は","先生《せんせい》に","校門《こうもん》で"],"a":1,"f":"校門《こうもん》で先生《せんせい》に集合場所《しゅうごうばしょ》を聞《き》いてくるから、君《きみ》はここにいて。","t":"교문에 가서 선생님께 집합 장소를 묻고 올 테니 너는 여기에 있어.","y":"校門で → 先生に → 集合場所を → 聞いてくるから、君は. 화자가 잠시 자리를 떠나 행동한 뒤 원래 장소로 돌아와요.","r":["3번째, 「先生に」 다음, 「聞いてくるから、君は」 앞에 온다.","","2번째, 「校門で」 다음, 「集合場所を」 앞에 온다.","1번째, 「先生に」 앞에 온다."],"pg":268},"N3-10-Q03":{"id":"N3-10-Q03","lv":"N3","k":"문맥 연습","s":"ホームに私《わたくし》を残《のこ》して、友達《ともだち》の乗《の》った最終列車《さいしゅうれっしゃ》は暗《くら》い山《やま》へ向《む》かっていった。 まだ見送《みおく》っていたい私《わたくし》に、父《ちち》は「冷《ひ》えたろう。売店《ばいてん》で温《あたた》かいお茶《ちゃ》を買《か》って（　）よ」と言《い》った。","ops":["きた","くる","いく","いった"],"a":1,"f":"ホームに私《わたくし》を残《のこ》して、友達《ともだち》の乗《の》った最終列車《さいしゅうれっしゃ》は暗《くら》い山《やま》へ向《む》かっていった。 まだ見送《みおく》っていたい私《わたくし》に、父《ちち》は「冷《ひ》えたろう。売店《ばいてん》で温《あたた》かいお茶《ちゃ》を買《か》ってくるよ」と言《い》った。","t":"승강장에 나를 남겨 둔 채 친구가 탄 막차는 어두운 산을 향해 멀어져 갔다. 계속 배웅하고 싶어 하는 내게 아버지는 “춥겠구나. 매점에서 따뜻한 차를 사 올게”라고 하셨다.","y":"Vて형＋くる · 화자가 잠시 자리를 떠나 행동한 뒤 원래 장소로 돌아와요.","r":["과거부터 지금까지 변화. 이전 상태에서 말하는 시점으로 이어진 변화나 축적을 돌아봐요.","","앞으로 이어질 변화. 기준 시점 이후 변화가 진행되는 방향을 내다봐요.","다른 곳으로 멀어짐. 이 단원에서는 바라보는 사람에게서 대상이 멀어진 과거 장면을 나타내요."],"pg":268},"N3-11-Q01":{"id":"N3-11-Q01","lv":"N3","k":"문형 선택","s":"娘《むすめ》が水泳《すいえい》を習《なら》い始《はじ》めて（　）、うちでは日曜《にちよう》ごとにプールへ通《かよ》っている。","ops":["とたんに","以来《いらい》","ところ","初《はじ》めて"],"a":1,"f":"娘《むすめ》が水泳《すいえい》を習《なら》い始《はじ》めて以来《いらい》、うちでは日曜《にちよう》ごとにプールへ通《かよ》っている。","t":"딸이 수영을 배우기 시작한 이래 우리 가족은 일요일마다 수영장에 다닌다.","y":"Vて형＋以来 · 과거의 계기를 기준으로 뒤의 습관이나 상태가 이어져요.","r":["바로 그 순간 뜻밖의 일. 앞 동작 직후에 일어난 다른 사건을 생생하게 연결해요.","","동작 단계의 문형에서는 동사의 기본형·ている형·た형에 따라 직전·진행 중·직후가 달라집니다. 해 보니 드러난 결과. 조사·문의·확인 같은 행동을 하고 얻은 결과를 보고해요.","그제야 비로소 알거나 가능. 그 행동이 있기 전에는 알지 못했거나 할 수 없었다는 점을 강조해요."],"pg":269},"N3-11-Q02":{"id":"N3-11-Q02","lv":"N3","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿消《き》えた。","ops":["最後《さいご》の","めくったとたんに、","部屋《へや》の明《あ》かりが","一枚《いちまい》を"],"a":3,"f":"最後《さいご》の一枚《いちまい》をめくったとたんに、部屋《へや》の明《あ》かりが消《き》えた。","t":"마지막 한 장을 넘기자마자 방의 불이 꺼졌다.","y":"最後の → 一枚を → めくったとたんに、 → 部屋の明かりが. 앞 동작 직후에 일어난 다른 사건을 생생하게 연결해요.","r":["1번째, 「一枚を」 앞에 온다.","3번째, 「一枚を」 다음, 「部屋の明かりが」 앞에 온다.","4번째, 「めくったとたんに、」 다음에 온다.",""],"pg":269},"N3-11-Q03":{"id":"N3-11-Q03","lv":"N3","k":"문맥 연습","s":"海辺《うみべ》の診療所《しんりょうじょ》で働《はたら》き始《はじ》めて（　）、私《わたくし》は毎朝《まいあさ》フェリーの時刻《じこく》を調《しら》べている。 船《ふね》が止《と》まった日《ひ》に患者《かんじゃ》を引《ひ》き受《う》けて初《はじ》めて、その時刻《じこく》が治療《ちりょう》を左右《さゆう》する理由《りゆう》が分《わ》かった。","ops":["とたんに","以来《いらい》","初《はじ》めて","ところ"],"a":1,"f":"海辺《うみべ》の診療所《しんりょうじょ》で働《はたら》き始《はじ》めて以来《いらい》、私《わたくし》は毎朝《まいあさ》フェリーの時刻《じこく》を調《しら》べている。 船《ふね》が止《と》まった日《ひ》に患者《かんじゃ》を引《ひ》き受《う》けて初《はじ》めて、その時刻《じこく》が治療《ちりょう》を左右《さゆう》する理由《りゆう》が分《わ》かった。","t":"해변 진료소에서 일하기 시작한 이래 나는 매일 아침 배 시간을 확인한다. 배가 끊긴 날 환자를 맡아 보고서야 배 시간이 치료를 좌우하는 이유를 알았다.","y":"Vて형＋以来 · 과거의 계기를 기준으로 뒤의 습관이나 상태가 이어져요.","r":["바로 그 순간 뜻밖의 일. 앞 동작 직후에 일어난 다른 사건을 생생하게 연결해요.","","그제야 비로소 알거나 가능. 그 행동이 있기 전에는 알지 못했거나 할 수 없었다는 점을 강조해요.","동작 단계의 문형에서는 동사의 기본형·ている형·た형에 따라 직전·진행 중·직후가 달라집니다. 해 보니 드러난 결과. 조사·문의·확인 같은 행동을 하고 얻은 결과를 보고해요."],"pg":269},"N3-12-Q01":{"id":"N3-12-Q01","lv":"N3","k":"문형 선택","s":"見学希望者《けんがくきぼうしゃ》の人数《にんずう》は、金曜《きんよう》の正午《しょうご》（　）一度《いちど》まとめて報告《ほうこく》してください。","ops":["までに","まで","おきに","にかけて"],"a":0,"f":"見学希望者《けんがくきぼうしゃ》の人数《にんずう》は、金曜《きんよう》の正午《しょうご》までに一度《いちど》まとめて報告《ほうこく》してください。","t":"견학 희망 인원은 금요일 정오까지 한 번 취합해서 보고해 주세요.","y":"시각·기한＋までに · 한 번 끝내야 하는 제출·반납·도착의 마지막 시점을 정해요.","r":["","해당 시점까지 지속. 행동이나 상태가 이어지는 끝 시점을 표시해요.","일정한 간격으로 반복. 「五分おきに」는 보통 5분 간격으로 같은 일이 되풀이됨을 뜻해요.","대략적인 시간대·범위. 정확히 끊기 어려운 구간을 폭넓게 가리켜요."],"pg":270},"N3-12-Q02":{"id":"N3-12-Q02","lv":"N3","k":"문장 배열","s":"★ ＿＿ ＿＿ ＿＿書《か》いてある。","ops":["参加証《さんかしょう》を式《しき》の前日《ぜんじつ》までに","案内《あんない》に","事務室《じむしつ》で受《う》け取《と》ること」と","「全員《ぜんいん》の"],"a":3,"f":"「全員《ぜんいん》の参加証《さんかしょう》を式《しき》の前日《ぜんじつ》までに事務室《じむしつ》で受《う》け取《と》ること」と案内《あんない》に書《か》いてある。","t":"“전원의 참가증을 행사 전날까지 사무실에서 받아 갈 것”이라고 안내문에 적혀 있다.","y":"「全員の → 参加証を式の前日までに → 事務室で受け取ること」と → 案内に. 한 번 끝내야 하는 제출·반납·도착의 마지막 시점을 정해요.","r":["2번째, 「「全員の」 다음, 「事務室で受け取ること」と」 앞에 온다.","4번째, 「事務室で受け取ること」と」 다음에 온다.","3번째, 「参加証を式の前日までに」 다음, 「案内に」 앞에 온다.",""],"pg":270},"N3-12-Q03":{"id":"N3-12-Q03","lv":"N3","k":"문맥 연습","s":"展望台《てんぼうだい》の担当者《たんとうしゃ》によれば、秋口《あきぐち》から冬《ふゆ》にかけて遠《とお》くの島《しま》がよく見《み》える。 その景色《けしき》の撮影会《さつえいかい》に参加《さんか》する人《ひと》は、十《じゅう》月《がつ》十日《とおか》（　）申込書《もうしこみしょ》を送《おく》ること。","ops":["おきに","まで","までに","にかけて"],"a":2,"f":"展望台《てんぼうだい》の担当者《たんとうしゃ》によれば、秋口《あきぐち》から冬《ふゆ》にかけて遠《とお》くの島《しま》がよく見《み》える。 その景色《けしき》の撮影会《さつえいかい》に参加《さんか》する人《ひと》は、十《じゅう》月《がつ》十日《とおか》までに申込書《もうしこみしょ》を送《おく》ること。","t":"전망대 담당자에 따르면 초가을부터 겨울에 걸쳐 먼 섬이 잘 보인다. 그 풍경을 찍는 촬영회에 참여할 사람은 10월 10일까지 신청서를 보내야 한다.","y":"시각·기한＋までに · 한 번 끝내야 하는 제출·반납·도착의 마지막 시점을 정해요.","r":["일정한 간격으로 반복. 「五分おきに」는 보통 5분 간격으로 같은 일이 되풀이됨을 뜻해요.","해당 시점까지 지속. 행동이나 상태가 이어지는 끝 시점을 표시해요.","","대략적인 시간대·범위. 정확히 끊기 어려운 구간을 폭넓게 가리켜요."],"pg":270},"N3-13-Q01":{"id":"N3-13-Q01","lv":"N3","k":"문형 선택","s":"生地《きじ》が固《かた》いときは、水《みず》を小《こ》さじ半分《はんぶん》（　）加《くわ》えて様子《ようす》を見《み》る。","ops":["も","しか","ばかり","ずつ"],"a":3,"f":"生地《きじ》が固《かた》いときは、水《みず》を小《こ》さじ半分《はんぶん》ずつ加《くわ》えて様子《ようす》を見《み》る。","t":"반죽이 뻑뻑하면 물을 작은술 반 스푼씩 넣으며 상태를 본다.","y":"수량＋ずつ · 한 사람·한 번·한 대상마다 돌아가는 양을 나타내요.","r":["예상보다 많은 분량. 화자가 생각한 양을 웃돌았다고 강조해요.","뒤의 부정 서술과 함께 범위를 한정합니다. 그것밖에 없음. 긍정의 뜻은 남기지만 문장 끝에는 부정이 와요.","한쪽에 치우쳐 반복. 비슷한 것만 고르거나 같은 행동을 거듭한다고 말해요.",""],"pg":271},"N3-13-Q02":{"id":"N3-13-Q02","lv":"N3","k":"문장 배열","s":"雨《あめ》の日《ひ》＿＿ ★ ＿＿ ＿＿。","ops":["校舎裏《こうしゃうら》にある一《いち》か所《しょ》の出入口《でいりぐち》しか","ない","に","開《ひら》いているのは"],"a":3,"f":"雨《あめ》の日《ひ》に開《ひら》いているのは校舎裏《こうしゃうら》にある一《いち》か所《しょ》の出入口《でいりぐち》しかない。","t":"비 오는 날에 열려 있는 곳은 교사 뒤 출입구 한 곳밖에 없다.","y":"に → 開いているのは → 校舎裏にある一か所の出入口しか → ない. 긍정의 뜻은 남기지만 문장 끝에는 부정이 와요.","r":["3번째, 「開いているのは」 다음, 「ない」 앞에 온다.","4번째, 「校舎裏にある一か所の出入口しか」 다음에 온다.","1번째, 「開いているのは」 앞에 온다.",""],"pg":271},"N3-13-Q03":{"id":"N3-13-Q03","lv":"N3","k":"문맥 연습","s":"店長《てんちょう》は同《おな》じ品《しな》ばかり注文《ちゅうもん》していたら、棚《たな》の色《いろ》が寂《さび》しくなったと言《ゆ》う。 確《たし》かに、右側《みぎがわ》の棚《たな》には白《しろ》いカップ（　）並《なら》んでいない。","ops":["ばかり","も","ずつ","しか"],"a":3,"f":"店長《てんちょう》は同《おな》じ品《しな》ばかり注文《ちゅうもん》していたら、棚《たな》の色《いろ》が寂《さび》しくなったと言《ゆ》う。 確《たし》かに、右側《みぎがわ》の棚《たな》には白《しろ》いカップしか並《なら》んでいない。","t":"점장은 같은 물건만 주문했더니 진열대가 단조로워졌다고 한다. 과연 오른쪽 진열대에는 하얀 컵밖에 놓여 있지 않다.","y":"수량·명사＋しか＋부정 · 긍정의 뜻은 남기지만 문장 끝에는 부정이 와요.","r":["한쪽에 치우쳐 반복. 비슷한 것만 고르거나 같은 행동을 거듭한다고 말해요.","예상보다 많은 분량. 화자가 생각한 양을 웃돌았다고 강조해요.","같은 양씩 나눔. 한 사람·한 번·한 대상마다 돌아가는 양을 나타내요.",""],"pg":271},"N3-14-Q01":{"id":"N3-14-Q01","lv":"N3","k":"문형 선택","s":"この絵《え》は印刷《いんさつ》なのに、どの一枚《いちまい》にも作者《さくしゃ》が直接《ちょくせつ》筆《ふで》を入《い》れた（　）。","ops":["わけがない","わけではない","わけにはいかない","わけだ"],"a":0,"f":"この絵《え》は印刷《いんさつ》なのに、どの一枚《いちまい》にも作者《さくしゃ》が直接《ちょくせつ》筆《ふで》を入《い》れたわけがない。","t":"이 그림은 인쇄물인데 모든 장에 작가가 직접 붓을 댔을 리가 없다.","y":"보통형＋わけがない · 근거상 그럴 리 없다는 확신을 말해요.","r":["","상대가 할 수 있는 해석의 전부 또는 일부를 부인합니다. 생길 수 있는 오해를 부정. 앞 내용을 전면적으로 받아들이면 잘못이라고 범위를 좁혀요.","책임·사정 때문에 자유로이 그 행동을 선택할 수 없음을 나타냅니다. 사정상 그렇게 할 수 없음. 물리적으로 가능해도 의무·예의·약속 때문에 행동을 삼가요.","근거를 알고 납득함. 새로 안 사실로 앞의 의문이 풀릴 때 ‘그래서 그런 거구나’라고 정리해요."],"pg":272},"N3-14-Q02":{"id":"N3-14-Q02","lv":"N3","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿わけではない。","ops":["メモを","見直《みなお》したからといって","全部《ぜんぶ》間違《まちが》っていた","前の記録《きろく》が"],"a":1,"f":"メモを見直《みなお》したからといって前《まえ》の記録《きろく》が全部《ぜんぶ》間違《まちが》っていたわけではない。","t":"메모를 다시 봤다고 해서 이전 기록이 전부 틀렸던 것은 아니다.","y":"メモを → 見直したからといって → 前の記録が → 全部間違っていた. 앞 내용을 전면적으로 받아들이면 잘못이라고 범위를 좁혀요.","r":["1번째, 「見直したからといって」 앞에 온다.","","4번째, 「前の記録が」 다음에 온다.","3번째, 「見直したからといって」 다음, 「全部間違っていた」 앞에 온다."],"pg":272},"N3-14-Q03":{"id":"N3-14-Q03","lv":"N3","k":"문맥 연습","s":"子《こ》どもが指《ゆび》で押《お》しただけで厚《あつ》い板《いた》に穴《あな》が開《ひら》くわけがない。何《なに》か道具《どうぐ》が要《い》る。 あ、後《うし》ろから見《み》ると、すでに丸《まる》い穴《あな》がある。簡単《かんたん》に指《ゆび》が入《はい》った（　）。","ops":["わけではない","わけだ","わけにはいかない","わけがない"],"a":1,"f":"子《こ》どもが指《ゆび》で押《お》しただけで厚《あつ》い板《いた》に穴《あな》が開《ひら》くわけがない。何《なに》か道具《どうぐ》が要《い》る。 あ、後《うし》ろから見《み》ると、すでに丸《まる》い穴《あな》がある。簡単《かんたん》に指《ゆび》が入《はい》ったわけだ。","t":"아이가 손가락으로 눌렀다고 두꺼운 판에 구멍이 날 리 없다. 도구가 필요하다. 아, 뒤에서 보니 이미 둥근 구멍이 있다. 그래서 손가락이 쉽게 들어갔구나.","y":"보통형＋わけだ · 새로 안 사실로 앞의 의문이 풀릴 때 ‘그래서 그런 거구나’라고 정리해요.","r":["상대가 할 수 있는 해석의 전부 또는 일부를 부인합니다. 생길 수 있는 오해를 부정. 앞 내용을 전면적으로 받아들이면 잘못이라고 범위를 좁혀요.","","책임·사정 때문에 자유로이 그 행동을 선택할 수 없음을 나타냅니다. 사정상 그렇게 할 수 없음. 물리적으로 가능해도 의무·예의·약속 때문에 행동을 삼가요.","주어진 근거로 가능성을 강하게 부정하는 표현입니다. 가능성을 강하게 부정. 근거상 그럴 리 없다는 확신을 말해요."],"pg":272},"N3-15-Q01":{"id":"N3-15-Q01","lv":"N3","k":"문형 선택","s":"足跡《あしあと》が途中《とちゅう》で消《き》えた。風《かぜ》が砂《すな》を運《はこ》んだの（　）が、まだ断定《だんてい》できない。","ops":["かもしれない","はずだった","はずがない","に違《ちが》いない"],"a":0,"f":"足跡《あしあと》が途中《とちゅう》で消《き》えた。風《かぜ》が砂《すな》を運《はこ》んだのかもしれないが、まだ断定《だんてい》できない。","t":"발자국이 중간에 사라졌다. 바람이 모래를 옮긴 것일지도 모르지만 단정할 수 없다.","y":"보통형＋かもしれない · 그럴 수도 있지만 아직 확정할 수 없는 판단이에요.","r":["","당초의 예상이나 예정. 이미 지나간 시점에 원래는 그래야 했지만 실제는 달랐던 상황을 나타내요.","근거상 그럴 리 없음. 알고 있는 사실이나 조건 때문에 가능성을 배제해요.","어떤 사실이나 결과를 강하게 확신한다고 표현합니다. 강한 긍정적 확신. 직접 확인 전이라도 단서로 한 결론이 틀림없다고 판단해요."],"pg":273},"N3-15-Q02":{"id":"N3-15-Q02","lv":"N3","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿に違《ちが》いない。","ops":["うれしかった","長《なが》く","彼女《かのじょ》なら、入賞《にゅうしょう》の知《し》らせが","練習《れんしゅう》を重《かさ》ねた"],"a":3,"f":"長《なが》く練習《れんしゅう》を重《かさ》ねた彼女《かのじょ》なら、入賞《にゅうしょう》の知《し》らせがうれしかったに違《ちが》いない。","t":"오래도록 연습을 거듭한 그녀라면 입상 소식이 기뻤음에 틀림없다.","y":"長く → 練習を重ねた → 彼女なら、入賞の知らせが → うれしかった. 직접 확인 전이라도 단서로 한 결론이 틀림없다고 판단해요.","r":["4번째, 「彼女なら、入賞の知らせが」 다음에 온다.","1번째, 「練習を重ねた」 앞에 온다.","3번째, 「練習を重ねた」 다음, 「うれしかった」 앞에 온다.",""],"pg":273},"N3-15-Q03":{"id":"N3-15-Q03","lv":"N3","k":"문맥 연습","s":"野菜《やさい》の無人販売所《むじんはんばいじょ》に新《あたら》しい箱《ばこ》がある。代金《だいきん》を入《い》れるための物《もの》かもしれない。 よく見《み》ると「お支払《しはら》いはこちら」と書《か》いてある。これが代金箱《だいきんばこ》（　）。","ops":["はずだった","はずがない","に違《ちが》いない","かもしれない"],"a":2,"f":"野菜《やさい》の無人販売所《むじんはんばいじょ》に新《あたら》しい箱《ばこ》がある。代金《だいきん》を入《い》れるための物《もの》かもしれない。 よく見《み》ると「お支払《しはら》いはこちら」と書《か》いてある。これが代金箱《だいきんばこ》に違《ちが》いない。","t":"채소 무인 판매소에 새 상자가 있다. 돈을 넣는 용도일지도 모른다. 자세히 보니 ‘결제는 여기에’라고 적혀 있다. 이것이 돈통임에 틀림없다.","y":"보통형·명사＋に違いない · 직접 확인 전이라도 단서로 한 결론이 틀림없다고 판단해요.","r":["당초의 예상이나 예정. 이미 지나간 시점에 원래는 그래야 했지만 실제는 달랐던 상황을 나타내요.","근거상 그럴 리 없음. 알고 있는 사실이나 조건 때문에 가능성을 배제해요.","","열어 둔 가능성. 그럴 수도 있지만 아직 확정할 수 없는 판단이에요."],"pg":273},"N3-16-Q01":{"id":"N3-16-Q01","lv":"N3","k":"문형 선택","s":"新《あたら》しい帽子《ぼうし》の洗《あら》い方《かた》（　）、説明書《せつめいしょ》の最後《さいご》に詳《くわ》しく書《か》いてある。","ops":["によると","に対《たい》して","にとって","について"],"a":3,"f":"新《あたら》しい帽子《ぼうし》の洗《あら》い方《かた》について、説明書《せつめいしょ》の最後《さいご》に詳《くわ》しく書《か》いてある。","t":"새 모자의 세탁 방법에 관해서는 설명서 마지막에 자세히 적혀 있다.","y":"명사＋について · 생각하거나 다루는 내용의 범위를 정해요.","r":["전해 들은 정보의 출처. 신문·통계·사람의 말처럼 뒤의 정보가 어디에서 왔는지 밝혀요.","상대·대상 또는 비교할 기준을 표시합니다. 행동·감정이 향하는 대상. 말·요청·반응이 누구 또는 무엇을 향하는지 보여 줘요.","평가하는 사람의 입장. 어떤 대상에게 좋고 나쁨이나 중요성이 어떻게 느껴지는지 나타내요.",""],"pg":274},"N3-16-Q02":{"id":"N3-16-Q02","lv":"N3","k":"문장 배열","s":"＿＿ ＿＿ ★ ＿＿という。","ops":["記事《きじ》によると、","今朝《けさ》の","広場《ひろば》に屋根《やね》ができる","地元紙《じもとし》の"],"a":0,"f":"地元紙《じもとし》の今朝《けさ》の記事《きじ》によると、広場《ひろば》に屋根《やね》ができるという。","t":"지역 신문의 오늘 아침 기사에 따르면 광장에 지붕이 생긴다고 한다.","y":"地元紙の → 今朝の → 記事によると、 → 広場に屋根ができる. 신문·통계·사람의 말처럼 뒤의 정보가 어디에서 왔는지 밝혀요.","r":["","2번째, 「地元紙の」 다음, 「記事によると、」 앞에 온다.","4번째, 「記事によると、」 다음에 온다.","1번째, 「今朝の」 앞에 온다."],"pg":274},"N3-16-Q03":{"id":"N3-16-Q03","lv":"N3","k":"문맥 연습","s":"階段《かいだん》を上《のぼ》りにくい祖母《そぼ》（　）、バスの低《ひく》い床《ゆか》は大《おお》きな助《たす》けだ。 祖母《そぼ》はその工夫《くふう》を提案《ていあん》した運転手《うんてんしゅ》に対《たい》して、自分《じぶん》の言葉《ことば》でお礼《れい》を述《の》べた。","ops":["について","にとって","によると","に対《たい》して"],"a":1,"f":"階段《かいだん》を上《のぼ》りにくい祖母《そぼ》にとって、バスの低《ひく》い床《ゆか》は大《おお》きな助《たす》けだ。 祖母《そぼ》はその工夫《くふう》を提案《ていあん》した運転手《うんてんしゅ》に対《たい》して、自分《じぶん》の言葉《ことば》でお礼《れい》を述《の》べた。","t":"계단을 오르기 어려운 할머니에게 버스의 낮은 바닥은 큰 도움이 된다. 할머니는 그런 아이디어를 제안한 기사에게 직접 감사 인사를 전했다.","y":"명사＋にとって · 어떤 대상에게 좋고 나쁨이나 중요성이 어떻게 느껴지는지 나타내요.","r":["이야기나 조사의 주제. 생각하거나 다루는 내용의 범위를 정해요.","","전해 들은 정보의 출처. 신문·통계·사람의 말처럼 뒤의 정보가 어디에서 왔는지 밝혀요.","상대·대상 또는 비교할 기준을 표시합니다. 행동·감정이 향하는 대상. 말·요청·반응이 누구 또는 무엇을 향하는지 보여 줘요."],"pg":274},"N3-17-Q01":{"id":"N3-17-Q01","lv":"N3","k":"문형 선택","s":"お客様《きゃくさま》のご予算《よさん》（　）、花束《はなたば》に入《い》れる花《はな》の本数《ほんすう》を調整《ちょうせい》できます。","ops":["によって","とおりに","に代《か》わって","に合《あ》わせて"],"a":3,"f":"お客様《きゃくさま》のご予算《よさん》に合《あ》わせて、花束《はなたば》に入《い》れる花《はな》の本数《ほんすう》を調整《ちょうせい》できます。","t":"손님의 예산에 맞춰 꽃다발의 꽃 수를 조정할 수 있습니다.","y":"명사＋に合わせて · 길이·속도·수준을 대상의 상황에 적응시키는 행동이에요.","r":["명사 뒤에서 수단·원인·차이의 기준 등을 표시합니다. 기준별로 결과가 달라짐. 사람·지역·계절 등의 조건을 바꾸면 결과에도 차이가 난다는 뜻이에요.","본보기 그대로 따름. 그림·안내·지시와 같은 순서나 모양으로 행동해요.","다른 사람을 대신함. 본래 맡은 사람의 자리에 다른 사람이 서서 행동해요.",""],"pg":275},"N3-17-Q02":{"id":"N3-17-Q02","lv":"N3","k":"문장 배열","s":"同《おな》じ地点《ちてん》＿＿ ★ ＿＿ ＿＿。","ops":["でも","日差《ひざ》しが違《ちが》うからだ","見《み》る季節《きせつ》によって","水《みず》の色《いろ》が変《か》わるのは、"],"a":3,"f":"同《おな》じ地点《ちてん》でも水《みず》の色《いろ》が変《か》わるのは、見《み》る季節《きせつ》によって日差《ひざ》しが違《ちが》うからだ。","t":"같은 지점인데도 물의 색이 달라지는 건 보는 계절에 따라 햇살이 다르기 때문이다.","y":"でも → 水の色が変わるのは、 → 見る季節によって → 日差しが違うからだ. 사람·지역·계절 등의 조건을 바꾸면 결과에도 차이가 난다는 뜻이에요.","r":["1번째, 「水の色が変わるのは、」 앞에 온다.","4번째, 「見る季節によって」 다음에 온다.","3번째, 「水の色が変わるのは、」 다음, 「日差しが違うからだ」 앞에 온다.",""],"pg":275},"N3-17-Q03":{"id":"N3-17-Q03","lv":"N3","k":"문맥 연습","s":"祭《まつ》りの日《ひ》はけがをした職人《しょくにん》に代《か》わって、教《おし》え子《ご》が笛《ふえ》を吹《ふ》いた。 職人《しょくにん》が前《まえ》の日《ひ》に口《くち》ずさんだ（　）、最後《さいご》の音《おと》だけ少《すこ》し長《なが》く伸《の》ばした。","ops":["に代《か》わって","に合《あ》わせて","によって","とおりに"],"a":3,"f":"祭《まつ》りの日《ひ》はけがをした職人《しょくにん》に代《か》わって、教《おし》え子《ご》が笛《ふえ》を吹《ふ》いた。 職人《しょくにん》が前《まえ》の日《ひ》に口《くち》ずさんだとおりに、最後《さいご》の音《おと》だけ少《すこ》し長《なが》く伸《の》ばした。","t":"축젯날에는 다친 장인을 대신해 제자가 피리를 불었다. 장인이 전날 흥얼거린 그대로 마지막 음만 조금 길게 늘였다.","y":"명사の·시범을 나타내는 절＋とおりに · 그림·안내·지시와 같은 순서나 모양으로 행동해요.","r":["다른 사람을 대신함. 본래 맡은 사람의 자리에 다른 사람이 서서 행동해요.","기준에 맞게 조절함. 길이·속도·수준을 대상의 상황에 적응시키는 행동이에요.","명사 뒤에서 수단·원인·차이의 기준 등을 표시합니다. 기준별로 결과가 달라짐. 사람·지역·계절 등의 조건을 바꾸면 결과에도 차이가 난다는 뜻이에요.",""],"pg":275},"N3-18-Q01":{"id":"N3-18-Q01","lv":"N3","k":"문형 선택","s":"一《いち》位《い》の名前《なまえ》が呼《よ》ばれた瞬間《しゅんかん》、驚《おどろ》きの（　）、持《も》っていた帽子《ぼうし》を落《お》とした。","ops":["おかげで","せいで","ものだから","あまり"],"a":3,"f":"一《いち》位《い》の名前《なまえ》が呼《よ》ばれた瞬間《しゅんかん》、驚《おどろ》きのあまり、持《も》っていた帽子《ぼうし》を落《お》とした。","t":"1위의 이름이 불린 순간 너무 놀란 나머지 들고 있던 모자를 떨어뜨렸다.","y":"감정 명사の·감정 동사 보통형＋あまり · 감정이나 행동의 정도가 커서 뜻밖의 결과가 생겨요.","r":["앞의 일이 뒤의 바람직한 결과를 가져왔다는 뜻입니다. 도움이 된 원인. 이 단원에서는 좋은 결과를 가능하게 해 준 요인을 평가해요.","나쁜 결과의 탓. 원인을 짚어 불편하거나 바라지 않은 결과를 설명해요.","자신의 사정을 해명. 부탁·사과 등에 이어 개인적인 이유나 경위를 변명하듯 설명해요.",""],"pg":276},"N3-18-Q02":{"id":"N3-18-Q02","lv":"N3","k":"문장 배열","s":"★ ＿＿ ＿＿ ＿＿からです。","ops":["こちらの","お願《ねが》いしたのは、母《はは》が","足《あし》を痛《いた》めたものだ","席《せき》を"],"a":0,"f":"こちらの席《せき》をお願《ねが》いしたのは、母《はは》が足《あし》を痛《いた》めたものだからです。","t":"이 자리를 부탁드린 것은 어머니가 다리를 다치셨기 때문이에요.","y":"こちらの → 席を → お願いしたのは、母が → 足を痛めたものだ. 부탁·사과 등에 이어 개인적인 이유나 경위를 변명하듯 설명해요.","r":["","3번째, 「席を」 다음, 「足を痛めたものだ」 앞에 온다.","4번째, 「お願いしたのは、母が」 다음에 온다.","2번째, 「こちらの」 다음, 「お願いしたのは、母が」 앞에 온다."],"pg":276},"N3-18-Q03":{"id":"N3-18-Q03","lv":"N3","k":"문맥 연습","s":"山小屋《やまごや》の明《あ》かりの（　）、私《わたくし》たちは正《ただ》しい方向《ほうこう》を取《と》り戻《もど》せた。 小屋《こや》の方《ほう》には「夜分《やぶん》にすみません。標識《ひょうしき》を見落《みお》としたものだから」と話《はな》した。","ops":["おかげで","ものだから","せいで","あまり"],"a":0,"f":"山小屋《やまごや》の明《あ》かりのおかげで、私《わたくし》たちは正《ただ》しい方向《ほうこう》を取《と》り戻《もど》せた。 小屋《こや》の方《ほう》には「夜分《やぶん》にすみません。標識《ひょうしき》を見落《みお》としたものだから」と話《はな》した。","t":"산장의 불빛 덕분에 우리는 다시 올바른 방향을 찾을 수 있었다. 산장 사람에게 “밤늦게 죄송합니다. 표지를 못 봤거든요”라고 설명했다.","y":"보통형·명사の＋おかげで · 이 단원에서는 좋은 결과를 가능하게 해 준 요인을 평가해요.","r":["","자신의 사정을 해명. 부탁·사과 등에 이어 개인적인 이유나 경위를 변명하듯 설명해요.","나쁜 결과의 탓. 원인을 짚어 불편하거나 바라지 않은 결과를 설명해요.","감정이 지나친 나머지. 감정이나 행동의 정도가 커서 뜻밖의 결과가 생겨요."],"pg":276},"N3-19-Q01":{"id":"N3-19-Q01","lv":"N3","k":"문형 선택","s":"自動翻訳《じどうほんやく》は意味《いみ》をすぐ伝《つた》える（　）、細《こま》かな冗談《じょうだん》を落《お》とすこともある。","ops":["くせに","どころか","一方《いっぽう》で","わりに"],"a":2,"f":"自動翻訳《じどうほんやく》は意味《いみ》をすぐ伝《つた》える一方《いっぽう》で、細《こま》かな冗談《じょうだん》を落《お》とすこともある。","t":"자동 번역은 뜻을 바로 전달하는 한편 섬세한 농담을 놓치기도 한다.","y":"보통형·명사の/である＋一方で · 두 가지 성질이나 역할을 나란히 소개해요. 비난이 필수는 아니에요.","r":["모순된 행동을 비난. 알면서 모르는 척하는 사람처럼 화자의 불만이 향하는 상대가 드러나요.","그 정도는커녕 더 나아감. 앞에서 제시한 수준이나 예상을 물리고 실제 상황을 강하게 내세워요.","","기준에 비해 의외. 가격·경험·나이 등에 비추어 예상과 실제 평가에 차이가 있어요."],"pg":277},"N3-19-Q02":{"id":"N3-19-Q02","lv":"N3","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★軽《かる》かった。","ops":["中身《なかみ》は驚《おどろ》くほど","見《み》た目《め》の","箱《ばこ》の","大《おお》きさのわりに、"],"a":0,"f":"箱《ばこ》の見《み》た目《め》の大《おお》きさのわりに、中身《なかみ》は驚《おどろ》くほど軽《かる》かった。","t":"상자의 겉보기 크기에 비해 내용물은 놀랄 만큼 가벼웠다.","y":"箱の → 見た目の → 大きさのわりに、 → 中身は驚くほど. 가격·경험·나이 등에 비추어 예상과 실제 평가에 차이가 있어요.","r":["","2번째, 「箱の」 다음, 「大きさのわりに、」 앞에 온다.","1번째, 「見た目の」 앞에 온다.","3번째, 「見た目の」 다음, 「中身は驚くほど」 앞에 온다."],"pg":277},"N3-19-Q03":{"id":"N3-19-Q03","lv":"N3","k":"문맥 연습","s":"自由《じゆう》に意見《いけん》を言《い》える（　）、相手《あいて》の話《はなし》を最後《さいご》まで聞《き》くのが班《はん》の決《き》まりだ。 なのに、自分《じぶん》の話《はなし》を聞《き》いてほしがるくせに、人《ひと》が話《はな》し始《はじ》めると席《せき》を立《た》つ人《ひと》がいる。","ops":["どころか","くせに","わりに","一方《いっぽう》で"],"a":3,"f":"自由《じゆう》に意見《いけん》を言《い》える一方《いっぽう》で、相手《あいて》の話《はなし》を最後《さいご》まで聞《き》くのが班《はん》の決《き》まりだ。 なのに、自分《じぶん》の話《はなし》を聞《き》いてほしがるくせに、人《ひと》が話《はな》し始《はじ》めると席《せき》を立《た》つ人《ひと》がいる。","t":"자유롭게 의견을 말할 수 있는 한편 상대의 말을 끝까지 듣는 것이 조의 규칙이다. 그런데도 자기 이야기는 들어 주길 바라면서 남이 말하기 시작하면 일어나는 사람이 있다.","y":"보통형·명사の/である＋一方で · 두 가지 성질이나 역할을 나란히 소개해요. 비난이 필수는 아니에요.","r":["그 정도는커녕 더 나아감. 앞에서 제시한 수준이나 예상을 물리고 실제 상황을 강하게 내세워요.","모순된 행동을 비난. 알면서 모르는 척하는 사람처럼 화자의 불만이 향하는 상대가 드러나요.","기준에 비해 의외. 가격·경험·나이 등에 비추어 예상과 실제 평가에 차이가 있어요.",""],"pg":277},"N3-20-Q01":{"id":"N3-20-Q01","lv":"N3","k":"문형 선택","s":"工房《こうぼう》に明《あ》かりがついている（　）、職人《しょくにん》さんはまだ中《なか》にいるという合図《あいず》だ。","ops":["たとえ","としたら","限《かぎ》り","さえ"],"a":2,"f":"工房《こうぼう》に明《あ》かりがついている限《かぎ》り、職人《しょくにん》さんはまだ中《なか》にいるという合図《あいず》だ。","t":"공방에 불이 켜져 있는 한 장인이 아직 안에 있다는 신호다.","y":"상태를 나타내는 보통형＋限り · 조건이 유지되는 동안 뒤의 원칙이나 행동이 유효해요.","r":["극단적인 경우라도. 불리한 가정을 해도 뒤의 판단이나 결심은 변하지 않아요.","가정한 상황에서 판단. 사실 여부를 정하지 않고 그렇다고 가정해 다음 행동을 생각해요.","","이 조건 하나만 충족하면. 뒤에 필요한 조건을 한 가지로 좁히고 충분하다고 말해요."],"pg":278},"N3-20-Q02":{"id":"N3-20-Q02","lv":"N3","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿終《お》わる。","ops":["修理《しゅうり》は","部品《ぶひん》一《ひと》つだ。","このねじさえ手《て》に入《い》れば","足《た》りないのは"],"a":1,"f":"足《た》りないのは部品《ぶひん》一《ひと》つだ。このねじさえ手《て》に入《い》れば修理《しゅうり》は終《お》わる。","t":"부품은 딱 하나 모자란다. 이 나사만 구하면 수리는 끝난다.","y":"足りないのは → 部品一つだ。 → このねじさえ手に入れば → 修理は. 뒤에 필요한 조건을 한 가지로 좁히고 충분하다고 말해요.","r":["4번째, 「このねじさえ手に入れば」 다음에 온다.","","3번째, 「部品一つだ。」 다음, 「修理は」 앞에 온다.","1번째, 「部品一つだ。」 앞에 온다."],"pg":278},"N3-20-Q03":{"id":"N3-20-Q03","lv":"N3","k":"문맥 연습","s":"たとえ風《かぜ》で紙《かみ》が破《やぶ》れても、凧《たこ》の骨組《ほねぐ》みを捨《す》てる必要《ひつよう》はない。 細《ほそ》い竹《たけ》（　）残《のこ》っていれば、新《あたら》しい紙《かみ》を張《は》ってもう一《いち》度《ど》飛《と》ばせる。","ops":["たとえ","さえ","限《かぎ》り","としたら"],"a":1,"f":"たとえ風《かぜ》で紙《かみ》が破《やぶ》れても、凧《たこ》の骨組《ほねぐ》みを捨《す》てる必要《ひつよう》はない。 細《ほそ》い竹《たけ》さえ残《のこ》っていれば、新《あたら》しい紙《かみ》を張《は》ってもう一《いち》度《ど》飛《と》ばせる。","t":"설령 바람에 종이가 찢어져도 연의 뼈대를 버릴 필요는 없다. 가는 대나무만 남아 있으면 새 종이를 붙여 다시 날릴 수 있다.","y":"명사＋さえ＋ば형 · 뒤에 필요한 조건을 한 가지로 좁히고 충분하다고 말해요.","r":["극단적인 경우라도. 불리한 가정을 해도 뒤의 판단이나 결심은 변하지 않아요.","","그 상태가 계속되는 범위. 조건이 유지되는 동안 뒤의 원칙이나 행동이 유효해요.","가정한 상황에서 판단. 사실 여부를 정하지 않고 그렇다고 가정해 다음 행동을 생각해요."],"pg":278},"N3-21-Q01":{"id":"N3-21-Q01","lv":"N3","k":"문형 선택","s":"原稿《げんこう》の終《お》わり方《かた》に迷《まよ》うなら、読《よ》み手《て》に手紙《てがみ》を書《か》くつもりで結《むす》んでみ（　）？","ops":["ほうがましだ","たらどう","べきだ","ことはない"],"a":1,"f":"原稿《げんこう》の終《お》わり方《かた》に迷《まよ》うなら、読《よ》み手《て》に手紙《てがみ》を書《か》くつもりで結《むす》んでみたらどう？","t":"원고를 어떻게 끝낼지 고민이라면 독자에게 편지를 쓴다고 생각하고 맺어 보는 게 어때?","y":"Vた형의 た＋らどう · 친한 사이에서 행동을 제안해요. 상대에게 선택권을 남기는 말투예요.","r":["둘 중 덜 나쁜 쪽. 둘 다 달갑지 않지만 다른 쪽보다는 낫다는 평가예요.","","마땅히 해야 함. 도리나 원칙에 비추어 그래야 한다는 판단을 드러내요.","굳이 할 필요가 없음. 걱정하거나 무리하려는 상대의 부담을 덜어요."],"pg":279},"N3-21-Q02":{"id":"N3-21-Q02","lv":"N3","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★ことはない。","ops":["同《おな》じ謝罪《しゃざい》を","何度《なんど》も繰《く》り返《かえ》す","すでに","十分《じゅうぶん》伝《つた》わったのだから"],"a":1,"f":"すでに十分《じゅうぶん》伝《つた》わったのだから同《おな》じ謝罪《しゃざい》を何度《なんど》も繰《く》り返《かえ》すことはない。","t":"이미 충분히 전달됐으니 같은 사과를 몇 번씩 되풀이할 필요는 없다.","y":"すでに → 十分伝わったのだから → 同じ謝罪を → 何度も繰り返す. 걱정하거나 무리하려는 상대의 부담을 덜어요.","r":["3번째, 「十分伝わったのだから」 다음, 「何度も繰り返す」 앞에 온다.","","1번째, 「十分伝わったのだから」 앞에 온다.","2번째, 「すでに」 다음, 「同じ謝罪を」 앞에 온다."],"pg":279},"N3-21-Q03":{"id":"N3-21-Q03","lv":"N3","k":"문맥 연습","s":"「作品名《さくひんめい》が思《おも》い浮《う》かばないんだ」「描《えが》いたときの風景《ふうけい》を思《おも》い出《だ》してみ（　）？」 「締切《しめきり》は来月《らいげつ》だし、今夜《こんや》中《なか》に完璧《かんぺき》な名前《なまえ》を決《き》めることはないよ」と友人《ゆうじん》は続《つづ》けた。","ops":["たらどう","べきだ","ことはない","ほうがましだ"],"a":0,"f":"「作品名《さくひんめい》が思《おも》い浮《う》かばないんだ」「描《えが》いたときの風景《ふうけい》を思《おも》い出《だ》してみたらどう？」 「締切《しめきり》は来月《らいげつ》だし、今夜《こんや》中《なか》に完璧《かんぺき》な名前《なまえ》を決《き》めることはないよ」と友人《ゆうじん》は続《つづ》けた。","t":"“작품 제목이 안 떠올라.” “그렸을 때 풍경을 떠올려 보는 게 어때?” “마감은 다음 달이니 오늘 밤까지 완벽한 제목을 정할 필요는 없어”라고 친구가 덧붙였다.","y":"Vた형의 た＋らどう · 친한 사이에서 행동을 제안해요. 상대에게 선택권을 남기는 말투예요.","r":["","마땅히 해야 함. 도리나 원칙에 비추어 그래야 한다는 판단을 드러내요.","굳이 할 필요가 없음. 걱정하거나 무리하려는 상대의 부담을 덜어요.","둘 중 덜 나쁜 쪽. 둘 다 달갑지 않지만 다른 쪽보다는 낫다는 평가예요."],"pg":279},"N3-22-Q01":{"id":"N3-22-Q01","lv":"N3","k":"문형 선택","s":"弟《おとうと》は遠足《えんそく》のおやつを分《わ》けてくれる（　）、私《わたくし》に水筒《すいとう》を持《も》ってほしいと言《い》った。","ops":["と同時《どうじ》に","たびに","代《か》わりに","ついでに"],"a":2,"f":"弟《おとうと》は遠足《えんそく》のおやつを分《わ》けてくれる代《か》わりに、私《わたくし》に水筒《すいとう》を持《も》ってほしいと言《い》った。","t":"동생은 소풍 간식을 나눠 주는 대신 내게 물병을 들어 달라고 했다.","y":"V기본형·명사の＋代わりに · 무언가를 제공하거나 하지 않는 대신 다른 행동·혜택으로 보충해요.","r":["같은 순간에 일어남. 두 사건의 발생 시점이 겹친다는 점을 나타내요.","그 일이 있을 때마다. 앞 사건이 일어나는 매번 뒤의 반응이나 행동이 따라와요.","","주된 일의 기회에 덧붙임. 원래 목적이 따로 있고 같은 기회에 부수적인 일을 더해요."],"pg":280},"N3-22-Q02":{"id":"N3-22-Q02","lv":"N3","k":"문장 배열","s":"★ ＿＿ ＿＿ ＿＿ついた。","ops":["二階《にかい》の","消《き》えると同時《どうじ》に、","階段《かいだん》の足元灯《あしもととう》が","電気《でんき》が"],"a":0,"f":"二階《にかい》の電気《でんき》が消《き》えると同時《どうじ》に、階段《かいだん》の足元灯《あしもととう》がついた。","t":"2층 불이 꺼짐과 동시에 계단의 발밑 조명이 켜졌다.","y":"二階の → 電気が → 消えると同時に、 → 階段の足元灯が. 두 사건의 발생 시점이 겹친다는 점을 나타내요.","r":["","3번째, 「電気が」 다음, 「階段の足元灯が」 앞에 온다.","4번째, 「消えると同時に、」 다음에 온다.","2번째, 「二階の」 다음, 「消えると同時に、」 앞에 온다."],"pg":280},"N3-22-Q03":{"id":"N3-22-Q03","lv":"N3","k":"문맥 연습","s":"今回《こんかい》、弟《おとうと》は出店《でみせ》で料理《りょうり》を手伝《てつだ》う（　）、舞台《ぶたい》が始《はじ》まる前《まえ》に一《いち》時間《じかん》休《やす》めることになった。 最後《さいご》の皿《さら》を出《だ》し終《お》えると同時《どうじ》に、弟《おとうと》はエプロンを外《はず》して舞台《ぶたい》へ走《はし》った。","ops":["代《か》わりに","たびに","ついでに","と同時《どうじ》に"],"a":0,"f":"今回《こんかい》、弟《おとうと》は出店《でみせ》で料理《りょうり》を手伝《てつだ》う代《か》わりに、舞台《ぶたい》が始《はじ》まる前《まえ》に一《いち》時間《じかん》休《やす》めることになった。 最後《さいご》の皿《さら》を出《だ》し終《お》えると同時《どうじ》に、弟《おとうと》はエプロンを外《はず》して舞台《ぶたい》へ走《はし》った。","t":"이번에 동생은 축제 매장에서 요리를 돕는 대신 공연 전에 한 시간 쉴 수 있게 됐다. 마지막 접시를 다 내놓음과 동시에 동생은 앞치마를 벗고 무대로 달려갔다.","y":"V기본형·명사の＋代わりに · 무언가를 제공하거나 하지 않는 대신 다른 행동·혜택으로 보충해요.","r":["","그 일이 있을 때마다. 앞 사건이 일어나는 매번 뒤의 반응이나 행동이 따라와요.","주된 일의 기회에 덧붙임. 원래 목적이 따로 있고 같은 기회에 부수적인 일을 더해요.","같은 순간에 일어남. 두 사건의 발생 시점이 겹친다는 점을 나타내요."],"pg":280},"N3-23-Q01":{"id":"N3-23-Q01","lv":"N3","k":"문형 선택","s":"理由《りゆう》は説明《せつめい》できないが、今回《こんかい》は最後《さいご》まで落《お》ち着《つ》いて話《はな》せる（　）。","ops":["ような気《き》がする","ように見《み》える","ように聞《き》こえる","ような"],"a":0,"f":"理由《りゆう》は説明《せつめい》できないが、今回《こんかい》は最後《さいご》まで落《お》ち着《つ》いて話《はな》せるような気《き》がする。","t":"이유는 설명할 수 없지만 이번에는 끝까지 침착하게 말할 수 있을 듯한 느낌이 든다.","y":"보통형·명사の＋ような気がする · 단정할 근거는 부족하지만 어쩐지 그렇다고 느껴요.","r":["","눈으로 본 인상. 빛·모양·표정 등 보이는 단서에서 겉모습을 판단해요.","소리를 듣고 받은 인상. 말투·소리의 크기나 울림을 귀로 느꼈을 때 써요.","비슷한 예나 이미지를 제시. 뒤에 명사를 꾸며 ‘~와 같은’ 모습을 표현해요."],"pg":281},"N3-23-Q02":{"id":"N3-23-Q02","lv":"N3","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿ある。","ops":["場所《ばしょ》が、","この近《ちか》くに","音が太鼓《たいこ》をたたく音のように聞《き》こえる","波《なみ》の"],"a":2,"f":"波《なみ》の音《おと》が太鼓《たいこ》をたたく音《おと》のように聞《き》こえる場所《ばしょ》が、この近《ちか》くにある。","t":"파도 소리가 북을 두드리는 소리처럼 들리는 곳이 이 근처에 있다.","y":"波の → 音が太鼓をたたく音のように聞こえる → 場所が、 → この近くに. 말투·소리의 크기나 울림을 귀로 느꼈을 때 써요.","r":["3번째, 「音が太鼓をたたく音のように聞こえる」 다음, 「この近くに」 앞에 온다.","4번째, 「場所が、」 다음에 온다.","","1번째, 「音が太鼓をたたく音のように聞こえる」 앞에 온다."],"pg":281},"N3-23-Q03":{"id":"N3-23-Q03","lv":"N3","k":"문맥 연습","s":"古《ふる》い肖像画《しょうぞうが》は、どちらに移動《いどう》してもこちらを向《む》いている（　）。 その前《まえ》に一人《ひとり》で立《た》つと、答《こた》えのない質問《しつもん》をされたような気《き》がする。","ops":["ような気《き》がする","ように見《み》える","ような","ように聞《き》こえる"],"a":1,"f":"古《ふる》い肖像画《しょうぞうが》は、どちらに移動《いどう》してもこちらを向《む》いているように見《み》える。 その前《まえ》に一人《ひとり》で立《た》つと、答《こた》えのない質問《しつもん》をされたような気《き》がする。","t":"옛 초상화는 어느 쪽으로 이동해도 나를 향하는 것처럼 보인다. 그 앞에 혼자 서면 답 없는 질문을 받은 듯한 기분이 든다.","y":"보통형·명사の＋ように見える · 빛·모양·표정 등 보이는 단서에서 겉모습을 판단해요.","r":["확신하기 어려운 느낌. 단정할 근거는 부족하지만 어쩐지 그렇다고 느껴요.","","비슷한 예나 이미지를 제시. 뒤에 명사를 꾸며 ‘~와 같은’ 모습을 표현해요.","소리를 듣고 받은 인상. 말투·소리의 크기나 울림을 귀로 느꼈을 때 써요."],"pg":281},"N3-24-Q01":{"id":"N3-24-Q01","lv":"N3","k":"문형 선택","s":"眠《ねむ》りかけたとき、隣室《りんしつ》の人《ひと》にテレビをつけ（　）。壁《かべ》が薄《うす》く、音《おと》が響《ひび》いて眠《ねむ》れなかった。","ops":["させた","させてもらった","させられた","られた"],"a":3,"f":"眠《ねむ》りかけたとき、隣室《りんしつ》の人《ひと》にテレビをつけられた。壁《かべ》が薄《うす》く、音《おと》が響《ひび》いて眠《ねむ》れなかった。","t":"막 잠들 무렵 옆방 사람이 텔레비전을 켜 버렸다. 벽이 얇아 소리가 울려서 잠을 잘 수 없었다.","y":"2그룹 동사 어간＋られた · 이 단원은 피해를 준 행위자에 に를 붙이고 본인이 받은 영향을 밝혀요.","r":["행동하도록 시킴. 결정하는 사람이 다른 사람에게 행동을 맡기거나 지시해요.","허락을 받아 직접 해 봄. 원하던 행동을 하도록 허락받은 것을 고마운 일로 말해요.","원치 않는 행동을 강요받음. 지시받은 사람을 주어로 세워 마지못해 한 행동을 말해요.",""],"pg":282},"N3-24-Q02":{"id":"N3-24-Q02","lv":"N3","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿だった。","ops":["誕生日《たんじょうび》の贈《おく》り物《もの》","私《わたくし》が隠《かく》していた","見《み》つけられたのは、","妹《いもうと》に"],"a":2,"f":"妹《いもうと》に見《み》つけられたのは、私《わたくし》が隠《かく》していた誕生日《たんじょうび》の贈《おく》り物《もの》だった。","t":"여동생에게 들킨 것은 내가 숨겨 두었던 생일 선물이었다.","y":"妹に → 見つけられたのは、 → 私が隠していた → 誕生日の贈り物. 이 단원은 피해를 준 행위자에 に를 붙이고 본인이 받은 영향을 밝혀요.","r":["4번째, 「私が隠していた」 다음에 온다.","3번째, 「見つけられたのは、」 다음, 「誕生日の贈り物」 앞에 온다.","","1번째, 「見つけられたのは、」 앞에 온다."],"pg":282},"N3-24-Q03":{"id":"N3-24-Q03","lv":"N3","k":"문맥 연습","s":"陶芸教室《とうげいきょうしつ》で講師《こうし》は参加者全員《さんかしゃぜんいん》に見本《みほん》の茶《ちゃ》わんを手《て》に取《と》って比《くら》べ（　）。 私《わたくし》はもう少《すこ》し触《さわ》ってみたいと頼《たの》み、最後《さいご》に自分《じぶん》でも形《かたち》を変《か》えさせてもらった。","ops":["られた","させてもらった","させた","させられた"],"a":2,"f":"陶芸教室《とうげいきょうしつ》で講師《こうし》は参加者全員《さんかしゃぜんいん》に見本《みほん》の茶《ちゃ》わんを手《て》に取《と》って比《くら》べさせた。 私《わたくし》はもう少《すこ》し触《さわ》ってみたいと頼《たの》み、最後《さいご》に自分《じぶん》でも形《かたち》を変《か》えさせてもらった。","t":"도예 수업에서 강사는 참가자 전원에게 견본 찻잔을 손에 들고 비교해 보게 했다. 나는 조금 더 만져 보고 싶다고 부탁해 마지막에는 직접 모양을 바꿔 볼 수 있도록 허락받았다.","y":"2그룹 동사 어간＋させた · 결정하는 사람이 다른 사람에게 행동을 맡기거나 지시해요.","r":["남의 행동을 당함. 이 단원은 피해를 준 행위자에 に를 붙이고 본인이 받은 영향을 밝혀요.","허락을 받아 직접 해 봄. 원하던 행동을 하도록 허락받은 것을 고마운 일로 말해요.","","원치 않는 행동을 강요받음. 지시받은 사람을 주어로 세워 마지못해 한 행동을 말해요."],"pg":282},"N3-25-Q01":{"id":"N3-25-Q01","lv":"N3","k":"문형 선택","s":"昨日《きのう》の帰《かえ》り道《みち》、姉《あね》は「この坂《さか》は星《ほし》を見《み》るのにちょうどいい」（　）。","ops":["ように頼《たの》んだ","かどうか尋《たず》ねた","という意味《いみ》だ","と言《い》っていた"],"a":3,"f":"昨日《きのう》の帰《かえ》り道《みち》、姉《あね》は「この坂《さか》は星《ほし》を見《み》るのにちょうどいい」と言《い》っていた。","t":"어제 귀갓길에 언니는 “이 언덕은 별 보기에 딱 좋아”라고 말했다.","y":"인용 내용＋と言っていた · 누가 실제로 했던 말을 내 말로 전달해요.","r":["상대에게 행동을 부탁함. 부탁의 내용을 간접적으로 전달해요. 실제 행동한 결과까지 뜻하지 않아요.","그런지 아닌지 질문함. 예와 아니오로 나뉘는 질문을 간접적으로 보고해요.","어떤 표현의 뜻을 풀어 줌. 표지·단어에 담긴 뜻을 다른 말로 설명해요.",""],"pg":283},"N3-25-Q02":{"id":"N3-25-Q02","lv":"N3","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿頼《たの》んだ。","ops":["吹奏楽部《すいそうがくぶ》の","廊下《ろうか》を空《あ》けるように","楽器《がっき》を運《はこ》ぶ間だけ","部長《ぶちょう》に"],"a":3,"f":"吹奏楽部《すいそうがくぶ》の部長《ぶちょう》に楽器《がっき》を運《はこ》ぶ間《ま》だけ廊下《ろうか》を空《あ》けるように頼《たの》んだ。","t":"관악부 부장에게 악기를 옮기는 동안만 복도를 비워 달라고 부탁했다.","y":"吹奏楽部の → 部長に → 楽器を運ぶ間だけ → 廊下を空けるように. 부탁의 내용을 간접적으로 전달해요. 실제 행동한 결과까지 뜻하지 않아요.","r":["1번째, 「部長に」 앞에 온다.","4번째, 「楽器を運ぶ間だけ」 다음에 온다.","3번째, 「部長に」 다음, 「廊下を空けるように」 앞에 온다.",""],"pg":283},"N3-25-Q03":{"id":"N3-25-Q03","lv":"N3","k":"문맥 연습","s":"売《う》り場《ば》で見《み》た「残《のこ》りわずか」は、あと少《すこ》ししか残《のこ》っていない（　）。 贈《おく》り物《もの》にしたかったので、私《わたくし》は店員《てんいん》に同《おな》じ色《いろ》が二《ふた》つ残《のこ》っているかどうか尋《たず》ねた。","ops":["と言《い》っていた","という意味《いみ》だ","ように頼《たの》んだ","かどうか尋《たず》ねた"],"a":1,"f":"売《う》り場《ば》で見《み》た「残《のこ》りわずか」は、あと少《すこ》ししか残《のこ》っていないという意味《いみ》だ。 贈《おく》り物《もの》にしたかったので、私《わたくし》は店員《てんいん》に同《おな》じ色《いろ》が二《ふた》つ残《のこ》っているかどうか尋《たず》ねた。","t":"매장에서 본 ‘얼마 남지 않음’은 이제 조금밖에 남아 있지 않다는 뜻이다. 선물하고 싶어서 나는 직원에게 같은 색이 두 개 남아 있는지 물었다.","y":"인용한 표현＋という意味だ · 표지·단어에 담긴 뜻을 다른 말로 설명해요.","r":["들었던 발언을 옮김. 누가 실제로 했던 말을 내 말로 전달해요.","","상대에게 행동을 부탁함. 부탁의 내용을 간접적으로 전달해요. 실제 행동한 결과까지 뜻하지 않아요.","그런지 아닌지 질문함. 예와 아니오로 나뉘는 질문을 간접적으로 보고해요."],"pg":283},"N3-26-Q01":{"id":"N3-26-Q01","lv":"N3","k":"문형 선택","s":"切符《きっぷ》を買《か》おうとしたとき、財布《さいふ》を家《いえ》に忘《わす》れた（　）思《おも》い出《だ》した。","ops":["のを","のに","のが","のは"],"a":0,"f":"切符《きっぷ》を買《か》おうとしたとき、財布《さいふ》を家《いえ》に忘《わす》れたのを思《おも》い出《だ》した。","t":"표를 사려는 순간 지갑을 집에 두고 온 게 생각났다.","y":"동사 보통형＋のを · 본 장면, 들은 행동, 막은 상황 등 동작의 대상이 돼요.","r":["","하는 데 필요한 용도·양. 용도나 소요량을 밝히는 のに예요. ‘~인데도’라는 역접과 뒤 내용을 비교하세요.","하나의 일을 주어로 삼음. 좋고 싫음·잘하고 못함처럼 평가나 능력을 나타내는 말의 주어가 돼요.","특정할 내용을 화제로 삼음. 사실 하나를 화제로 꺼내 무엇·누구·언제인지 뒤에서 좁혀요."],"pg":284},"N3-26-Q02":{"id":"N3-26-Q02","lv":"N3","k":"문장 배열","s":"＿＿ ＿＿ ★ ＿＿だった。","ops":["意見《いけん》を聞《き》きたかったのは、","経験《けいけん》の長《なが》い人《ひと》より","初参加《はつさんか》の人《ひと》","本当《ほんとう》に"],"a":1,"f":"本当《ほんとう》に意見《いけん》を聞《き》きたかったのは、経験《けいけん》の長《なが》い人《ひと》より初参加《はつさんか》の人《ひと》だった。","t":"정말 의견을 듣고 싶었던 사람은 경험 많은 사람보다 처음 참가한 사람이었다.","y":"本当に → 意見を聞きたかったのは、 → 経験の長い人より → 初参加の人. 사실 하나를 화제로 꺼내 무엇·누구·언제인지 뒤에서 좁혀요.","r":["2번째, 「本当に」 다음, 「経験の長い人より」 앞에 온다.","","4번째, 「経験の長い人より」 다음에 온다.","1번째, 「意見を聞きたかったのは、」 앞에 온다."],"pg":284},"N3-26-Q03":{"id":"N3-26-Q03","lv":"N3","k":"문맥 연습","s":"狭《せま》い台所《だいどころ》で作業《さぎょう》する父《ちち》が欲《ほ》しがった（　）、たためる小《ちい》さな台《だい》だった。 今《いま》ではその台《だい》を、焼《や》きたてのパンを冷《さ》ますのに使《つか》っている。","ops":["のは","のを","のに","のが"],"a":0,"f":"狭《せま》い台所《だいどころ》で作業《さぎょう》する父《ちち》が欲《ほ》しがったのは、たためる小《ちい》さな台《だい》だった。 今《いま》ではその台《だい》を、焼《や》きたてのパンを冷《さ》ますのに使《つか》っている。","t":"좁은 부엌에서 일하는 아버지가 갖고 싶어 한 것은 접이식 작은 받침대였다. 지금은 그 받침대를 갓 구운 빵을 식히는 데 쓰고 있다.","y":"동사 보통형＋のは · 사실 하나를 화제로 꺼내 무엇·누구·언제인지 뒤에서 좁혀요.","r":["","목격·방지 등의 목적어. 본 장면, 들은 행동, 막은 상황 등 동작의 대상이 돼요.","하는 데 필요한 용도·양. 용도나 소요량을 밝히는 のに예요. ‘~인데도’라는 역접과 뒤 내용을 비교하세요.","하나의 일을 주어로 삼음. 좋고 싫음·잘하고 못함처럼 평가나 능력을 나타내는 말의 주어가 돼요."],"pg":284},"N3-27-Q01":{"id":"N3-27-Q01","lv":"N3","k":"문형 선택","s":"お客様《きゃくさま》が「もう十分《じゅうぶん》です」と（　）までは、質問《しつもん》にお答《こた》えします。","ops":["いらっしゃる","なさる","おっしゃる","召《め》し上《あ》がる"],"a":2,"f":"お客様《きゃくさま》が「もう十分《じゅうぶん》です」とおっしゃるまでは、質問《しつもん》にお答《こた》えします。","t":"손님께서 ‘이제 충분합니다’라고 말씀하실 때까지 질문에 답하겠습니다.","y":"言う의 존경 동사 · 말을 한 높임 대상이 주어이고 인용 내용은 흔히 と 앞에 와요.","r":["가심·오심·계심. 움직이거나 머무는 높임 대상이 주어예요. 목적지는 に/へ로 나타낼 수 있어요.","하심. 연구·지도·선택처럼 する를 붙이는 행동을 높여요.","","드심. 음식이나 음료를 먹고 마시는 상대의 행동을 높여요."],"pg":285},"N3-27-Q02":{"id":"N3-27-Q02","lv":"N3","k":"문장 배열","s":"★ ＿＿ ＿＿ ＿＿と説明《せつめい》した。","ops":["小《ちい》さな器《うつわ》には","「この","先生《せんせい》が食後《しょくご》に召《め》し上《あ》がる果物《くだもの》を","盛《も》ります」"],"a":1,"f":"「この小《ちい》さな器《うつわ》には先生《せんせい》が食後《しょくご》に召《め》し上《あ》がる果物《くだもの》を盛《も》ります」と説明《せつめい》した。","t":"“이 작은 그릇에는 선생님이 식후에 드실 과일을 담습니다”라고 설명했다.","y":"「この → 小さな器には → 先生が食後に召し上がる果物を → 盛ります」. 음식이나 음료를 먹고 마시는 상대의 행동을 높여요.","r":["2번째, 「「この」 다음, 「先生が食後に召し上がる果物を」 앞에 온다.","","3번째, 「小さな器には」 다음, 「盛ります」」 앞에 온다.","4번째, 「先生が食後に召し上がる果物を」 다음에 온다."],"pg":285},"N3-27-Q03":{"id":"N3-27-Q03","lv":"N3","k":"문맥 연습","s":"来賓《らいひん》の方《ほう》が一階《いっかい》で記念撮影《きねんさつえい》を（　）間、二階《にかい》を片《かた》づけた。 帰《かえ》り際《ぎわ》に「良《よ》い思《おも》い出《だ》になりました」とおっしゃるのを聞《き》いて、ほっとした。","ops":["いらっしゃる","なさる","おっしゃる","召《め》し上《あ》がる"],"a":1,"f":"来賓《らいひん》の方《ほう》が一階《いっかい》で記念撮影《きねんさつえい》をなさる間《あいだ》、二階《にかい》を片《かた》づけた。 帰《かえ》り際《ぎわ》に「良《よ》い思《おも》い出《だ》になりました」とおっしゃるのを聞《き》いて、ほっとした。","t":"내빈께서 1층에서 기념 촬영을 하시는 동안 2층을 정리했다. 가실 때 ‘좋은 추억이 되었습니다’라고 말씀하시는 걸 듣고 안도했다.","y":"する의 존경 동사 · 연구·지도·선택처럼 する를 붙이는 행동을 높여요.","r":["가심·오심·계심. 움직이거나 머무는 높임 대상이 주어예요. 목적지는 に/へ로 나타낼 수 있어요.","","말씀하심. 말을 한 높임 대상이 주어이고 인용 내용은 흔히 と 앞에 와요.","드심. 음식이나 음료를 먹고 마시는 상대의 행동을 높여요."],"pg":285},"N3-28-Q01":{"id":"N3-28-Q01","lv":"N3","k":"문형 선택","s":"会場《かいじょう》の下見《したみ》の日《ひ》に私《わたくし》が先方《せんぽう》の事務所《じむしょ》へ（　）ことは、日誌《にっし》にも残《のこ》っている。","ops":["お目《め》にかかった","申《もう》し上《あ》げた","拝見《はいけん》した","伺《うかが》った"],"a":3,"f":"会場《かいじょう》の下見《したみ》の日《ひ》に私《わたくし》が先方《せんぽう》の事務所《じむしょ》へ伺《うかが》ったことは、日誌《にっし》にも残《のこ》っている。","t":"현장 답사를 하던 날 내가 상대방 사무실을 방문한 일은 일지에도 남아 있다.","y":"訪ねる·聞く의 겸양 과거 · 높임 대상 쪽으로 가거나 그에게 물어 들은 자신의 행동을 낮춰요.","r":["직접 만나 뵘. 내가 존경하는 상대와 만난 사건을 나타내요.","공손히 말씀드림. 내가 윗사람에게 전한 인사·감사·의견의 방향을 나타내요.","공손히 봄. 상대의 작품·문서·사진을 본 내 행동을 낮춰요.",""],"pg":286},"N3-28-Q02":{"id":"N3-28-Q02","lv":"N3","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★伺《うかが》った。","ops":["名前《なまえ》を","先生《せんせい》に","工房《こうぼう》で","この模様《もよう》の"],"a":0,"f":"工房《こうぼう》で先生《せんせい》にこの模様《もよう》の名前《なまえ》を伺《うかが》った。","t":"공방에서 선생님께 이 무늬의 이름을 여쭈었다.","y":"工房で → 先生に → この模様の → 名前を. 높임 대상 쪽으로 가거나 그에게 물어 들은 자신의 행동을 낮춰요.","r":["","2번째, 「工房で」 다음, 「この模様の」 앞에 온다.","1번째, 「先生に」 앞에 온다.","3번째, 「先生に」 다음, 「名前を」 앞에 온다."],"pg":286},"N3-28-Q03":{"id":"N3-28-Q03","lv":"N3","k":"문맥 연습","s":"受《う》け付《つ》けを手伝《てつだ》っていた日《ひ》、入口《いりぐち》で前《まえ》の館長《かんちょう》に偶然《ぐうぜん》お目《め》にかかった。 久《ひさ》しぶりだったので、私《わたくし》はお体《からだ》の具合《ぐあい》はいかがかと（　）。","ops":["申《もう》し上《あ》げた","伺《うかが》った","お目《め》にかかった","拝見《はいけん》した"],"a":1,"f":"受《う》け付《つ》けを手伝《てつだ》っていた日《ひ》、入口《いりぐち》で前《まえ》の館長《かんちょう》に偶然《ぐうぜん》お目《め》にかかった。 久《ひさ》しぶりだったので、私《わたくし》はお体《からだ》の具合《ぐあい》はいかがかと伺《うかが》った。","t":"접수를 돕던 날 입구에서 전임 관장님을 우연히 만나 뵈었다. 오랜만이어서 나는 몸 상태는 어떠신지 여쭈었다.","y":"訪ねる·聞く의 겸양 과거 · 높임 대상 쪽으로 가거나 그에게 물어 들은 자신의 행동을 낮춰요.","r":["공손히 말씀드림. 내가 윗사람에게 전한 인사·감사·의견의 방향을 나타내요.","","직접 만나 뵘. 내가 존경하는 상대와 만난 사건을 나타내요.","공손히 봄. 상대의 작품·문서·사진을 본 내 행동을 낮춰요."],"pg":286},"N3-29-Q01":{"id":"N3-29-Q01","lv":"N3","k":"문형 선택","s":"陶器《とうき》の店《みせ》では、欠《か》けた皿《さら》を鉛筆《えんぴつ》立《た》てや植木《うえき》の受《う》け皿《ざら》（　）に作《つく》り変《か》えている。","ops":["というより","をはじめ","だけでなく","など"],"a":3,"f":"陶器《とうき》の店《みせ》では、欠《か》けた皿《さら》を鉛筆《えんぴつ》立《た》てや植木《うえき》の受《う》け皿《ざら》などに作《つく》り変《か》えている。","t":"도자기 가게는 이가 나간 접시를 필통이나 화분 받침 등으로 바꿔 만들고 있다.","y":"명사·예시의 나열＋など · 나열한 항목 외에도 같은 범주의 예가 있음을 열어 둬요.","r":["더 알맞은 묘사로 바꿈. 첫 표현을 제시한 뒤 뒤쪽 표현이 실상에 더 가깝다고 고쳐 말해요.","대표 사례를 먼저 들어 뒤에 더 넓은 범위를 제시합니다. 대표 하나를 앞세움. 가족·지역·기관 등의 집단을 소개할 때 특징적인 하나를 먼저 들어요.","범위를 다른 항목까지 확장. 앞의 항목에 더해 뒤의 항목도 그렇다고 덧붙여요. 뒤의 も가 단서예요.",""],"pg":287},"N3-29-Q02":{"id":"N3-29-Q02","lv":"N3","k":"문장 배열","s":"＿＿ ＿＿ ★ ＿＿息《いき》の音だった。","ops":["歌《うた》というより、","残《のこ》ったのは","風《かぜ》に似《に》た短《みじか》い","耳《みみ》に"],"a":0,"f":"耳《みみ》に残《のこ》ったのは歌《うた》というより、風《かぜ》に似《に》た短《みじか》い息《いき》の音《おと》だった。","t":"귀에 남은 것은 노래라기보다 바람을 닮은 짧은 숨소리였다.","y":"耳に → 残ったのは → 歌というより、 → 風に似た短い. 첫 표현을 제시한 뒤 뒤쪽 표현이 실상에 더 가깝다고 고쳐 말해요.","r":["","2번째, 「耳に」 다음, 「歌というより、」 앞에 온다.","4번째, 「歌というより、」 다음에 온다.","1번째, 「残ったのは」 앞에 온다."],"pg":287},"N3-29-Q03":{"id":"N3-29-Q03","lv":"N3","k":"문맥 연습","s":"体験教室《たいけんきょうしつ》には葉書《はがき》や木《き》の箱《ばこ》（　）、絵《え》を描《えが》ける材料《ざいりょう》が並《なら》んでいた。 私《わたくし》は木《き》の箱《ばこ》を選《えら》んだが、絵《え》を描《えが》いたというより、木目《もくめ》に沿《そ》って細《ほそ》い線《せん》を足《た》しただけだった。","ops":["というより","など","だけでなく","をはじめ"],"a":1,"f":"体験教室《たいけんきょうしつ》には葉書《はがき》や木《き》の箱《ばこ》など、絵《え》を描《えが》ける材料《ざいりょう》が並《なら》んでいた。 私《わたくし》は木《き》の箱《ばこ》を選《えら》んだが、絵《え》を描《えが》いたというより、木目《もくめ》に沿《そ》って細《ほそ》い線《せん》を足《た》しただけだった。","t":"체험 교실에는 엽서나 나무 상자 등 그림을 그릴 수 있는 재료가 놓여 있었다. 나는 나무 상자를 골랐지만 그림을 그렸다기보다 나뭇결을 따라 가는 선을 더했을 뿐이었다.","y":"명사·예시의 나열＋など · 나열한 항목 외에도 같은 범주의 예가 있음을 열어 둬요.","r":["더 알맞은 묘사로 바꿈. 첫 표현을 제시한 뒤 뒤쪽 표현이 실상에 더 가깝다고 고쳐 말해요.","","범위를 다른 항목까지 확장. 앞의 항목에 더해 뒤의 항목도 그렇다고 덧붙여요. 뒤의 も가 단서예요.","대표 사례를 먼저 들어 뒤에 더 넓은 범위를 제시합니다. 대표 하나를 앞세움. 가족·지역·기관 등의 집단을 소개할 때 특징적인 하나를 먼저 들어요."],"pg":287},"N3-30-Q01":{"id":"N3-30-Q01","lv":"N3","k":"문형 선택","s":"同《おな》じ青《あお》でも印象《いんしょう》はさまざまだ。（　）、早朝《そうちょう》の海《うみ》と雨《あめ》の日《ひ》の空《そら》を比《くら》べてみよう。","ops":["例《たと》えば","つまり","したがって","ただし"],"a":0,"f":"同《おな》じ青《あお》でも印象《いんしょう》はさまざまだ。例《たと》えば、早朝《そうちょう》の海《うみ》と雨《あめ》の日《ひ》の空《そら》を比《くら》べてみよう。","t":"같은 파랑이라도 인상은 다양하다. 예컨대 이른 아침 바다와 비 오는 날 하늘을 비교해 보자.","y":"문장 첫머리＋例えば · 앞의 일반적 설명을 보여 주는 여러 사례 중 하나를 들어요.","r":["","앞 내용을 바꾸어 요약. 용어나 긴 설명이 뜻하는 바를 더 짧거나 분명하게 다시 표현해요.","앞 내용을 근거로 뒤의 결론을 이끌어 냅니다. 앞 근거로부터 결론 도출. 앞에서 밝힌 조건을 근거로 뒤에 판단·처리 결과를 이끌어요.","규칙의 예외·제한 추가. 앞서 제시한 허가·원칙을 좁히는 조건이나 예외를 이어 줘요."],"pg":288},"N3-30-Q02":{"id":"N3-30-Q02","lv":"N3","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿と書《か》いてある。","ops":["飲食《いんしょく》はお断《ことわ》りします」","「入場《にゅうじょう》は自由《じゆう》です。","展示室《てんじしつ》の中での","ただし、"],"a":3,"f":"「入場《にゅうじょう》は自由《じゆう》です。ただし、展示室《てんじしつ》の中《なか》での飲食《いんしょく》はお断《ことわ》りします」と書《か》いてある。","t":"‘입장은 자유입니다. 다만 전시실 안에서 음식을 먹는 것은 금지합니다’라고 적혀 있다.","y":"「入場は自由です。 → ただし、 → 展示室の中での → 飲食はお断りします」. 앞서 제시한 허가·원칙을 좁히는 조건이나 예외를 이어 줘요.","r":["4번째, 「展示室の中での」 다음에 온다.","1번째, 「ただし、」 앞에 온다.","3번째, 「ただし、」 다음, 「飲食はお断りします」」 앞에 온다.",""],"pg":288},"N3-30-Q03":{"id":"N3-30-Q03","lv":"N3","k":"문맥 연습","s":"町《まち》の防災地図《ぼうさいちず》には生活《せいかつ》に役立《やくだ》つ印《しるし》もある。（　）、コップの絵《え》は飲《の》み水《みず》をもらえる場所《ばしょ》を示《しめ》す。 地図《ちず》にある「給水《きゅうすい》所《しょ》」は「水《みず》を配《くば》る場所《ばしょ》」のことだ。つまり、飲《の》み水《みず》が必要《ひつよう》な人《ひと》に水《みず》を渡《わた》す所《ところ》なのだ。","ops":["つまり","したがって","例《たと》えば","ただし"],"a":2,"f":"町《まち》の防災地図《ぼうさいちず》には生活《せいかつ》に役立《やくだ》つ印《しるし》もある。例《たと》えば、コップの絵《え》は飲《の》み水《みず》をもらえる場所《ばしょ》を示《しめ》す。 地図《ちず》にある「給水《きゅうすい》所《しょ》」は「水《みず》を配《くば》る場所《ばしょ》」のことだ。つまり、飲《の》み水《みず》が必要《ひつよう》な人《ひと》に水《みず》を渡《わた》す所《ところ》なのだ。","t":"마을 방재 지도에는 생활에 도움이 되는 표시도 있다. 예를 들어 컵 그림은 식수를 받을 수 있는 곳을 나타낸다. 지도에 있는 ‘급수소’는 ‘물을 나누어 주는 곳’이라는 뜻이다. 즉 식수가 필요한 사람에게 물을 건네는 장소다.","y":"문장 첫머리＋例えば · 앞의 일반적 설명을 보여 주는 여러 사례 중 하나를 들어요.","r":["앞 내용을 바꾸어 요약. 용어나 긴 설명이 뜻하는 바를 더 짧거나 분명하게 다시 표현해요.","앞 내용을 근거로 뒤의 결론을 이끌어 냅니다. 앞 근거로부터 결론 도출. 앞에서 밝힌 조건을 근거로 뒤에 판단·처리 결과를 이끌어요.","","규칙의 예외·제한 추가. 앞서 제시한 허가·원칙을 좁히는 조건이나 예외를 이어 줘요."],"pg":288},"N3-31-Q01":{"id":"N3-31-Q01","lv":"N3","k":"문형 선택","s":"友達《ともだち》と、おすすめの本《ほん》を一冊《いっさつ》ずつ貸《か》し（　）。","ops":["たての","合《あ》った","きった","かけの"],"a":1,"f":"友達《ともだち》と、おすすめの本《ほん》を一冊《いっさつ》ずつ貸《か》し合《あ》った。","t":"친구와 추천하는 책을 한 권씩 서로 빌려줬다.","y":"Vます형 어간 + 合う · 두 사람 이상이 서로를 향해 행동해요. 각자 혼자 끝낸 일과 구별해요.","r":["「Vたての＋명사」는 ‘갓 끝나 신선함’에 쓰여요. 만들거나 거둔 직후의 온기·신선함 등 눈앞의 상태를 강조해요.","","「Vきる」는 ‘마지막까지 완수함’에 쓰여요. 남은 부분이 없어질 때까지 동작을 마쳤어요. 長い・最後まで 같은 단서가 잘 어울려요.","「Vかけの＋명사」는 ‘하다 만 상태’에 쓰여요. 이미 시작했지만 끝내지 않은 대상을 가리켜요."],"pg":289},"N3-31-Q02":{"id":"N3-31-Q02","lv":"N3","k":"문장 배열","s":"器《うつわ》に＿＿ ★ ＿＿ ＿＿。","ops":["炊《た》き","たての","盛《も》った","ご飯《はん》を"],"a":1,"f":"器《うつわ》に炊《た》きたてのご飯《はん》を盛《も》った。","t":"그릇에 갓 지은 밥을 담았다.","y":"炊き → たての → ご飯を → 盛った 순서로 연결한다. ★는 2번째다. 「Vたての＋명사」의 접속은 Vます형 어간 + たての + N예요. 만들거나 거둔 직후의 온기·신선함 등 눈앞의 상태를 강조해요.","r":["1번째 조각이다. 「たての」 앞에서 시작한다.","","4번째 조각이다. 「ご飯を」 바로 뒤에 온다.","3번째 조각이다. 「たての」 바로 뒤에 온다."],"pg":289},"N3-31-Q03":{"id":"N3-31-Q03","lv":"N3","k":"문맥 연습","s":"台所《だいどころ》には祖父《そふ》が食《た》べ（　）おにぎりが半分《はんぶん》残《のこ》っていた。その横《よこ》には、今朝《けさ》店《みせ》から届《とど》いた焼《や》きたてのパンがまだ温《あたた》かいまま並《なら》んでいた。","ops":["きった","つもりだ","かけの","合《あ》った"],"a":2,"f":"台所《だいどころ》には祖父《そふ》が食《た》べかけのおにぎりが半分《はんぶん》残《のこ》っていた。その横《よこ》には、今朝《けさ》店《みせ》から届《とど》いた焼《や》きたてのパンがまだ温《あたた》かいまま並《なら》んでいた。","t":"부엌에는 할아버지가 먹다 만 주먹밥이 반 개 남아 있었다. 옆에는 오늘 아침 가게에서 도착한 갓 구운 빵이 아직 따뜻한 채 놓여 있었다.","y":"Vます형 어간 + かけの + N · 주먹밥이 반 개 남아 있으므로 먹기 시작했지만 끝내지 않았어요. 이미 시작했지만 끝내지 않은 대상을 가리켜요.","r":["「Vきる」는 ‘마지막까지 완수함’에 쓰여요. 남은 부분이 없어질 때까지 동작을 마쳤어요. 長い・最後まで 같은 단서가 잘 어울려요.","의도나 계획을 나타내며, 이 자리에 오는 명사 수식형과 달라요.","","「V合う」는 ‘서로 같은 행동을 주고받음’에 쓰여요. 두 사람 이상이 서로를 향해 행동해요. 각자 혼자 끝낸 일과 구별해요."],"pg":289},"N3-32-Q01":{"id":"N3-32-Q01","lv":"N3","k":"문형 선택","s":"弟《おとうと》は冬《ふゆ》になると何度《なんど》も体調《たいちょう》を崩《くず》し、学校《がっこう》を休《やす》み（　）になる。","ops":["気味《ぎみ》","だらけ","がち","っぽい"],"a":2,"f":"弟《おとうと》は冬《ふゆ》になると何度《なんど》も体調《たいちょう》を崩《くず》し、学校《がっこう》を休《やす》みがちになる。","t":"남동생은 겨울이면 여러 번 몸이 안 좋아 학교를 자주 쉰다.","y":"Vます형 어간／일부 N + がち · 한 번의 변화보다 일정 기간 반복되는 경향을 나타내요.","r":["‘약간 그런 상태나 징후’의 뜻이다. 진단을 단정하기보다 가벼운 상태를 말해요. 疲れ気味・遅れ気味처럼 써요.","「Nだらけ」는 ‘달갑지 않은 것이 가득함’에 쓰여요. 흠집·먼지·오류 등이 많은 상태예요. 공간이나 대상에 실제로 무엇이 많이 붙거나 들어 있어요.","","‘그런 성질이나 인상이 강함’의 뜻이다. 子どもっぽい처럼 인상이나 성질을 말해요. 色＋っぽい는 색이 그쪽에 가까워 보인다는 뜻이에요."],"pg":290},"N3-32-Q02":{"id":"N3-32-Q02","lv":"N3","k":"문장 배열","s":"屋根裏《やねうら》から＿＿ ＿＿ ★ ＿＿。","ops":["だらけの","出《で》てきた","ほこり","箱《はこ》が"],"a":3,"f":"屋根裏《やねうら》からほこりだらけの箱《はこ》が出《で》てきた。","t":"다락에서 먼지투성이 상자가 나왔다.","y":"ほこり → だらけの → 箱が → 出てきた 순서로 연결한다. ★는 3번째다. 「Nだらけ」의 접속은 N + だらけ예요. 흠집·먼지·오류 등이 많은 상태예요. 공간이나 대상에 실제로 무엇이 많이 붙거나 들어 있어요.","r":["2번째 조각이다. 「ほこり」 바로 뒤에 온다.","4번째 조각이다. 「箱が」 바로 뒤에 온다.","1번째 조각이다. 「だらけの」 앞에서 시작한다.",""],"pg":290},"N3-32-Q03":{"id":"N3-32-Q03","lv":"N3","k":"문맥 연습","s":"きょうは少《すこ》し熱《ねつ》があって、風邪《かぜ》（　）だ。忙《いそが》しくなるといつも食事《しょくじ》を抜《ぬ》きがちなので、今週《こんしゅう》は昼《ひる》の休《やす》みを予定《よてい》に入《い》れた。","ops":["がち","だらけ","気味《ぎみ》","っぽい"],"a":2,"f":"きょうは少《すこ》し熱《ねつ》があって、風邪《かぜ》気味《ぎみ》だ。忙《いそが》しくなるといつも食事《しょくじ》を抜《ぬ》きがちなので、今週《こんしゅう》は昼《ひる》の休《やす》みを予定《よてい》に入《い》れた。","t":"오늘은 열이 조금 나고 감기 기운이 있다. 바빠지면 늘 식사를 거르기 쉬워 이번 주에는 점심시간을 일정에 넣었다.","y":"N／Vます형 어간 + 気味 · 「きょう」「少し熱」가 지금 나타난 가벼운 증상을 가리켜요. 진단을 단정하기보다 가벼운 상태를 말해요. 疲れ気味・遅れ気味처럼 써요.","r":["‘좋지 않은 일이 자주 생김’의 뜻이다. 한 번의 변화보다 일정 기간 반복되는 경향을 나타내요.","「Nだらけ」는 ‘달갑지 않은 것이 가득함’에 쓰여요. 흠집·먼지·오류 등이 많은 상태예요. 공간이나 대상에 실제로 무엇이 많이 붙거나 들어 있어요.","","‘그런 성질이나 인상이 강함’의 뜻이다. 子どもっぽい처럼 인상이나 성질을 말해요. 色＋っぽい는 색이 그쪽에 가까워 보인다는 뜻이에요."],"pg":290},"N3-33-Q01":{"id":"N3-33-Q01","lv":"N3","k":"문형 선택","s":"今日《きょう》は何《なに》も買《か》わない（　）のに、靴《くつ》を買《か》ってしまった。","ops":["ことになっている","ふりをした","とした","つもりだった"],"a":3,"f":"今日《きょう》は何《なに》も買《か》わないつもりだったのに、靴《くつ》を買《か》ってしまった。","t":"오늘은 아무것도 사지 않을 생각이었는데 신발을 사고 말았다.","y":"V사전형／ない형 + つもりだった · 과거에 품었던 의도예요. 실제 결과가 달라졌다는 내용과 자주 짝을 이뤄요.","r":["‘이미 정해진 규칙·약속’의 뜻이다. 학교나 조직에서 정해 둔 규칙, 이미 합의한 일정을 설명해요.","「～ふりをする」는 ‘사실과 다르게 가장함’에 쓰여요. 실제로 그렇지 않지만 남에게는 그런 것처럼 보이게 행동해요.","「의지형＋とする」는 ‘막 행동하려고 함’에 쓰여요. 실행에 막 들어가려던 순간을 잡아요. 뒤에 방해한 사건이 자주 와요.",""],"pg":291},"N3-33-Q02":{"id":"N3-33-Q02","lv":"N3","k":"문장 배열","s":"この会社《かいしゃ》では＿＿ ★ ＿＿ ＿＿。","ops":["ことになっている","毎月《まいつき》","申請《しんせい》する","交通費《こうつうひ》を"],"a":3,"f":"この会社《かいしゃ》では毎月《まいつき》交通費《こうつうひ》を申請《しんせい》することになっている。","t":"이 회사에서는 매달 교통비를 신청하도록 정해져 있다.","y":"毎月 → 交通費を → 申請する → ことになっている 순서로 연결한다. ★는 2번째다. 「～ことになっている」의 접속은 V사전형／ない형 + ことになっている예요. 학교나 조직에서 정해 둔 규칙, 이미 합의한 일정을 설명해요.","r":["4번째 조각이다. 「申請する」 바로 뒤에 온다.","1번째 조각이다. 「交通費を」 앞에서 시작한다.","3번째 조각이다. 「交通費を」 바로 뒤에 온다.",""],"pg":291},"N3-33-Q03":{"id":"N3-33-Q03","lv":"N3","k":"문맥 연습","s":"改札《かいさつ》を出《で》よう（　）時、忘《わす》れ物《もの》に気《き》づいた。もともとは駅《えき》から歩《ある》くつもりだったが、家《いえ》に着《つ》くのが遅《おそ》くなるのでタクシーにした。","ops":["ふりをした","つもりだった","とした","ことになっている"],"a":2,"f":"改札《かいさつ》を出《で》ようとした時《とき》、忘《わす》れ物《もの》に気《き》づいた。もともとは駅《えき》から歩《ある》くつもりだったが、家《いえ》に着《つ》くのが遅《おそ》くなるのでタクシーにした。","t":"개찰구를 막 나가려던 때 두고 온 물건이 떠올랐다. 원래 역에서 걸을 생각이었지만 집에 도착하는 시간이 늦어져 택시를 탔다.","y":"V의지형 + とする · 잊은 물건이 생각난 순간은 개찰구를 막 나가려던 때예요. 실행에 막 들어가려던 순간을 잡아요. 뒤에 방해한 사건이 자주 와요.","r":["「～ふりをする」는 ‘사실과 다르게 가장함’에 쓰여요. 실제로 그렇지 않지만 남에게는 그런 것처럼 보이게 행동해요.","‘원래 세워 둔 의도’의 뜻이다. 과거에 품었던 의도예요. 실제 결과가 달라졌다는 내용과 자주 짝을 이뤄요.","","‘이미 정해진 규칙·약속’의 뜻이다. 학교나 조직에서 정해 둔 규칙, 이미 합의한 일정을 설명해요."],"pg":291},"N3-34-Q01":{"id":"N3-34-Q01","lv":"N3","k":"문형 선택","s":"先生《せんせい》は子《こ》どもに「ここに名前《なまえ》を書《か》い（　）」と言《い》った。","ops":["ばよかった","てほしい","といい","てごらん"],"a":3,"f":"先生《せんせい》は子《こ》どもに「ここに名前《なまえ》を書《か》いてごらん」と言《い》った。","t":"선생님은 아이에게 “여기에 이름을 써 보렴.”이라고 말했다.","y":"Vて + ごらん · 보호자가 아이에게 가볍게 시도해 보라고 해요. 윗사람에게 정중하게 부탁하는 장면에는 어울리지 않아요.","r":["‘과거의 선택을 아쉬워함’의 뜻이다. 실제로 하지 않은 행동을 뒤늦게 아쉬워해요. 부정은 行かなければよかった예요.","‘상대가 그렇게 해 주기를 원함’의 뜻이다. 행동할 사람은 상대이고 희망을 갖는 사람은 화자예요. 행동을 원하지 않으면 ～ないでほしい예요.","‘앞으로 좋은 결과를 바람’의 뜻이다. 마음대로 정할 수 없는 결과가 그렇게 되기를 바라요. 상대를 향한 덕담에도 써요.",""],"pg":292},"N3-34-Q02":{"id":"N3-34-Q02","lv":"N3","k":"문장 배열","s":"私《わたし》は＿＿ ★ ＿＿ ＿＿。","ops":["本当《ほんとう》のことを","ほしい","兄《あに》に","話《はな》して"],"a":0,"f":"私《わたし》は兄《あに》に本当《ほんとう》のことを話《はな》してほしい。","t":"나는 형이 사실대로 말해 주었으면 한다.","y":"兄に → 本当のことを → 話して → ほしい 순서로 연결한다. ★는 2번째다. 「～てほしい」의 접속은 상대 に + Vて + ほしい예요. 행동할 사람은 상대이고 희망을 갖는 사람은 화자예요. 행동을 원하지 않으면 ～ないでほしい예요.","r":["","4번째 조각이다. 「話して」 바로 뒤에 온다.","1번째 조각이다. 「本当のことを」 앞에서 시작한다.","3번째 조각이다. 「本当のことを」 바로 뒤에 온다."],"pg":292},"N3-34-Q03":{"id":"N3-34-Q03","lv":"N3","k":"문맥 연습","s":"妹《いもうと》は「お姉《ねえ》ちゃんに絵《え》を教《おし》え（　）」と言《い》った。私《わたし》は鉛筆《えんぴつ》を渡《わた》し、「まず好《す》きな動物《どうぶつ》を描《か》いてごらん」と声《こえ》をかけた。","ops":["といい","ばよかった","てごらん","てほしい"],"a":3,"f":"妹《いもうと》は「お姉《ねえ》ちゃんに絵《え》を教《おし》えてほしい」と言《い》った。私《わたし》は鉛筆《えんぴつ》を渡《わた》し、「まず好《す》きな動物《どうぶつ》を描《か》いてごらん」と声《こえ》をかけた。","t":"여동생은 “언니가 그림을 가르쳐 줬으면 좋겠어.”라고 했다. 나는 연필을 건네며 “먼저 좋아하는 동물을 그려 보렴.”이라고 했다.","y":"상대 に + Vて + ほしい · 그림을 배우려는 사람은 동생이고 가르쳐 주기를 바라는 대상은 언니예요. 행동할 사람은 상대이고 희망을 갖는 사람은 화자예요. 행동을 원하지 않으면 ～ないでほしい예요.","r":["‘앞으로 좋은 결과를 바람’의 뜻이다. 마음대로 정할 수 없는 결과가 그렇게 되기를 바라요. 상대를 향한 덕담에도 써요.","‘과거의 선택을 아쉬워함’의 뜻이다. 실제로 하지 않은 행동을 뒤늦게 아쉬워해요. 부정은 行かなければよかった예요.","‘손윗사람이 해 보라고 권함’의 뜻이다. 보호자가 아이에게 가볍게 시도해 보라고 해요. 윗사람에게 정중하게 부탁하는 장면에는 어울리지 않아요.",""],"pg":292},"N3-35-Q01":{"id":"N3-35-Q01","lv":"N3","k":"문형 선택","s":"八時出発《はちじしゅっぱつ》だ（　）、七時半《しちじはん》には集《あつ》まる必要《ひつよう》がある。","ops":["ほど","とすれば","によっては","ついでに"],"a":1,"f":"八時出発《はちじしゅっぱつ》だとすれば、七時半《しちじはん》には集《あつ》まる必要《ひつよう》がある。","t":"여덟 시 출발이라면 일곱 시 반에는 모여야 한다.","y":"보통형 + とすれば · 그 전제가 맞다는 가정에서 나오는 결론을 제시해요. 전제가 이미 사실로 결정된 것은 아니에요.","r":["「～ば～ほど」는 ‘한쪽 정도에 따라 다른 쪽도 변함’에 쓰여요. 같은 동사를 두 번 써서 두 변화가 함께 커지거나 작아지는 관계를 나타내요.","","「Nによっては」는 ‘일부 경우에 한해 달라짐’에 쓰여요. 모든 경우에 일반화하지 않고 그중 일부에서는 결과가 다르다고 밝혀요.","학습 문형의 기본 쓰임은 ‘주된 일의 기회에 덧붙임’입니다. 다른 일을 하는 기회에 함께 처리함을 나타내요."],"pg":293},"N3-35-Q02":{"id":"N3-35-Q02","lv":"N3","k":"문장 배열","s":"薬《くすり》の＿＿ ★ ＿＿ ＿＿。","ops":["水《みず》に溶《と》けにくい","ものもある","種類《しゅるい》に","よっては"],"a":3,"f":"薬《くすり》の種類《しゅるい》によっては水《みず》に溶《と》けにくいものもある。","t":"약의 종류에 따라서는 물에 잘 녹지 않는 것도 있다.","y":"種類に → よっては → 水に溶けにくい → ものもある 순서로 연결한다. ★는 2번째다. 「Nによっては」의 접속은 장소·사람·방법 등을 나타내는 N + によっては예요. 모든 경우에 일반화하지 않고 그중 일부에서는 결과가 다르다고 밝혀요.","r":["3번째 조각이다. 「よっては」 바로 뒤에 온다.","4번째 조각이다. 「水に溶けにくい」 바로 뒤에 온다.","1번째 조각이다. 「よっては」 앞에서 시작한다.",""],"pg":293},"N3-35-Q03":{"id":"N3-35-Q03","lv":"N3","k":"문맥 연습","s":"一日《いちにち》に三《さん》ページ進《すす》む（　）、三十《さんじゅう》ページを十日《とおか》で終《お》えられる。ただ、たとえ予定《よてい》より遅《おく》れたとしても、最後《さいご》まで読《よ》みたい。","ops":["によっては","ついでに","ほど","とすれば"],"a":3,"f":"一日《いちにち》に三《さん》ページ進《すす》むとすれば、三十《さんじゅう》ページを十日《とおか》で終《お》えられる。ただ、たとえ予定《よてい》より遅《おく》れたとしても、最後《さいご》まで読《よ》みたい。","t":"하루에 세 쪽씩 나간다고 하면 서른 쪽을 열흘에 마칠 수 있다. 다만 예정보다 늦어지더라도 끝까지 읽고 싶다.","y":"보통형 + とすれば · 하루 세 쪽이라는 전제로 열흘이라는 수치를 계산해요. 그 전제가 맞다는 가정에서 나오는 결론을 제시해요. 전제가 이미 사실로 결정된 것은 아니에요.","r":["「Nによっては」는 ‘일부 경우에 한해 달라짐’에 쓰여요. 모든 경우에 일반화하지 않고 그중 일부에서는 결과가 다르다고 밝혀요.","학습 문형의 기본 쓰임은 ‘주된 일의 기회에 덧붙임’입니다. 다른 일을 하는 기회에 함께 처리함을 나타내요.","「～ば～ほど」는 ‘한쪽 정도에 따라 다른 쪽도 변함’에 쓰여요. 같은 동사를 두 번 써서 두 변화가 함께 커지거나 작아지는 관계를 나타내요.",""],"pg":293},"N3-36-Q01":{"id":"N3-36-Q01","lv":"N3","k":"문형 선택","s":"面接《めんせつ》では、あなた（　）を自分《じぶん》の言葉《ことば》で伝《つた》えてください。","ops":["向《む》け","だらけ","向《む》き","らしさ"],"a":3,"f":"面接《めんせつ》では、あなたらしさを自分《じぶん》の言葉《ことば》で伝《つた》えてください。","t":"면접에서는 본인다운 모습을 자기 말로 전해 주세요.","y":"N + らしい → らしさ · 그 사람이나 지역을 특징짓는 성질을 하나의 명사로 나타내요.","r":["「N向け」는 ‘특정 대상을 겨냥해 제작함’에 쓰여요. 기획·제작·발행 단계에서 겨냥한 독자나 이용자를 나타내요.","흠이나 물질이 많이 붙은 상태를 나타내요.","「N向き」는 ‘성질상 누구에게 알맞음’에 쓰여요. 실제 성질을 살펴 적합성을 판단해요. 제작자가 처음부터 누구를 떠올렸는지는 상관없어요.",""],"pg":294},"N3-36-Q02":{"id":"N3-36-Q02","lv":"N3","k":"문장 배열","s":"出版社《しゅっぱんしゃ》は＿＿ ＿＿ ★ ＿＿。","ops":["留学生《りゅうがくせい》","地図《ちず》を作《つく》った","町《まち》の","向《む》けに"],"a":2,"f":"出版社《しゅっぱんしゃ》は留学生《りゅうがくせい》向《む》けに町《まち》の地図《ちず》を作《つく》った。","t":"출판사는 유학생을 대상으로 마을 지도를 만들었다.","y":"留学生 → 向けに → 町の → 地図を作った 순서로 연결한다. ★는 3번째다. 「N向け」의 접속은 N + 向けに／向けのN예요. 기획·제작·발행 단계에서 겨냥한 독자나 이용자를 나타내요.","r":["1번째 조각이다. 「向けに」 앞에서 시작한다.","4번째 조각이다. 「町の」 바로 뒤에 온다.","","2번째 조각이다. 「留学生」 바로 뒤에 온다."],"pg":294},"N3-36-Q03":{"id":"N3-36-Q03","lv":"N3","k":"문맥 연습","s":"公園《こうえん》の坂《さか》は自然《しぜん》にできたもので、特《とく》に子《こ》どものために作《つく》られたわけではないが、低《ひく》くて練習《れんしゅう》（　）だ。そこで市《し》は初《はじ》めて滑《すべ》る人《ひと》向《む》けに安全《あんぜん》の冊子《さっし》を作《つく》った。","ops":["らしさ","風《ふう》","向《む》き","だらけ"],"a":2,"f":"公園《こうえん》の坂《さか》は自然《しぜん》にできたもので、特《とく》に子《こ》どものために作《つく》られたわけではないが、低《ひく》くて練習《れんしゅう》向《む》きだ。そこで市《し》は初《はじ》めて滑《すべ》る人《ひと》向《む》けに安全《あんぜん》の冊子《さっし》を作《つく》った。","t":"공원의 비탈은 자연적으로 생겼고 특별히 어린이를 위해 만든 것은 아니지만 낮아서 연습에 적합하다. 그래서 시에서는 처음 타는 사람을 대상으로 안전 책자를 만들었다.","y":"N + 向きだ／向きのN · 자연적으로 생겼고 아이를 위해 만든 곳이 아니므로 적합성을 평가해요. 실제 성질을 살펴 적합성을 판단해요. 제작자가 처음부터 누구를 떠올렸는지는 상관없어요.","r":["「Nらしさ」는 ‘그것다운 고유한 면’에 쓰여요. 그 사람이나 지역을 특징짓는 성질을 하나의 명사로 나타내요.","「N風」는 ‘어떤 양식·스타일을 따름’에 쓰여요. 西洋風처럼 풍미나 디자인이 어떤 계통인지 말해요.","","흠이나 물질이 많이 붙은 상태를 나타내요."],"pg":294},"N3-37-Q01":{"id":"N3-37-Q01","lv":"N3","k":"문형 선택","s":"店長《てんちょう》の話《はなし》では、閉店時間《へいてんじかん》が一時間《いちじかん》早《はや》くなる（　）。","ops":["っけ","というのは","ということだ","って"],"a":2,"f":"店長《てんちょう》の話《はなし》では、閉店時間《へいてんじかん》が一時間《いちじかん》早《はや》くなるということだ。","t":"점장의 말로는 폐점 시간이 한 시간 빨라진다고 한다.","y":"전달받은 내용 + ということだ · 정보 출처와 함께 남이 전한 내용을 전달해요. 같은 표현이 추론에 쓰일 때는 출처 대신 앞의 근거를 봐요.","r":["‘알았던 사실을 떠올려 확인함’의 뜻이다. 기억이 선명하지 않을 때 자신이나 상대에게 다시 물어요.","「Nというのは」는 ‘말의 뜻을 정의함’에 쓰여요. 생소한 용어를 먼저 꺼내고 무슨 뜻인지 풀어요. 정의는 ～のことです 등으로 맺을 수 있어요.","","「화제＋って」는 ‘말하려는 대상을 가볍게 꺼냄’에 쓰여요. 「猫ってかわいいね」의 って는 그 대상에 관해 말을 시작해요. 인용 뒤의 って와 문장 구조를 구별해요."],"pg":295},"N3-37-Q02":{"id":"N3-37-Q02","lv":"N3","k":"문장 배열","s":"「自炊《じすい》」★ ＿＿ ＿＿ ＿＿です。","ops":["作《つく》ること","食事《しょくじ》を","というのは","自分《じぶん》で"],"a":2,"f":"「自炊《じすい》」というのは自分《じぶん》で食事《しょくじ》を作《つく》ることです。","t":"‘자취 요리’란 스스로 식사를 만드는 일이에요.","y":"というのは → 自分で → 食事を → 作ること 순서로 연결한다. ★는 1번째다. 「Nというのは」의 접속은 정의할 표현 + というのは + 풀이예요. 생소한 용어를 먼저 꺼내고 무슨 뜻인지 풀어요. 정의는 ～のことです 등으로 맺을 수 있어요.","r":["4번째 조각이다. 「食事を」 바로 뒤에 온다.","3번째 조각이다. 「自分で」 바로 뒤에 온다.","","2번째 조각이다. 「というのは」 바로 뒤에 온다."],"pg":295},"N3-37-Q03":{"id":"N3-37-Q03","lv":"N3","k":"문맥 연습","s":"「休館日《きゅうかんび》」（　）、施設《しせつ》を開《あ》けない日《ひ》のことです。市《し》からの連絡《れんらく》では、来月《らいげつ》から毎週火曜日《まいしゅうかようび》が休館日《きゅうかんび》になるということだ。","ops":["ということだ","というのは","っけ","きり"],"a":1,"f":"「休館日《きゅうかんび》」というのは、施設《しせつ》を開《あ》けない日《ひ》のことです。市《し》からの連絡《れんらく》では、来月《らいげつ》から毎週火曜日《まいしゅうかようび》が休館日《きゅうかんび》になるということだ。","t":"‘휴관일’이란 시설을 열지 않는 날입니다. 시의 연락에 따르면 다음 달부터 매주 화요일이 휴관일이라고 합니다.","y":"정의할 표현 + というのは + 풀이 · 휴관일이라는 단어를 먼저 내고 그 뜻을 설명해요. 생소한 용어를 먼저 꺼내고 무슨 뜻인지 풀어요. 정의는 ～のことです 등으로 맺을 수 있어요.","r":["「～ということだ（전언）」는 ‘들은 소식을 전달함’에 쓰여요. 정보 출처와 함께 남이 전한 내용을 전달해요. 같은 표현이 추론에 쓰일 때는 출처 대신 앞의 근거를 봐요.","","‘알았던 사실을 떠올려 확인함’의 뜻이다. 기억이 선명하지 않을 때 자신이나 상대에게 다시 물어요.","범위를 한정하거나 마지막 행동 이후의 단절을 나타내요."],"pg":295},"N3-38-Q01":{"id":"N3-38-Q01","lv":"N3","k":"문형 선택","s":"卒業式《そつぎょうしき》で会《あ》った（　）、彼《かれ》から連絡《れんらく》がない。","ops":["きり","ずに","ようがない","しかない"],"a":0,"f":"卒業式《そつぎょうしき》で会《あ》ったきり、彼《かれ》から連絡《れんらく》がない。","t":"졸업식에서 만난 뒤로 그에게서 연락이 없다.","y":"Vた + きり + 부정·그대로인 상태 · 앞일이 있은 후 기대한 연락·귀환 등의 후속 일이 없음을 나타내요.","r":["","‘한 행동을 하지 않고 다른 행동을 함’의 뜻이다. 생략한 행동 뒤에 실제로 한 행동을 이어요. 조금 격식을 갖춘 글에서도 써요.","‘할 방법이나 수단이 없음’의 뜻이다. 할 마음이 있어도 실행할 방법이 없어요. 방법을 뜻하는 よう 앞에는 동사의 어간이 와요.","「Vるしかない」는 ‘가능한 선택이 하나뿐임’에 쓰여요. 다른 방법이 없어 그 행동을 선택해야 한다고 판단해요."],"pg":296},"N3-38-Q02":{"id":"N3-38-Q02","lv":"N3","k":"문장 배열","s":"店《みせ》がここだけなら、＿＿ ★ ＿＿ ＿＿。","ops":["買《か》う","しかない","この","店《みせ》で"],"a":3,"f":"店《みせ》がここだけなら、この店《みせ》で買《か》うしかない。","t":"가게가 여기뿐이라면 이 가게에서 살 수밖에 없다.","y":"この → 店で → 買う → しかない 순서로 연결한다. ★는 2번째다. 「Vるしかない」의 접속은 V사전형 + しかない예요. 다른 방법이 없어 그 행동을 선택해야 한다고 판단해요.","r":["3번째 조각이다. 「店で」 바로 뒤에 온다.","4번째 조각이다. 「買う」 바로 뒤에 온다.","1번째 조각이다. 「店で」 앞에서 시작한다.",""],"pg":296},"N3-38-Q03":{"id":"N3-38-Q03","lv":"N3","k":"문맥 연습","s":"ホテルの名前《なまえ》も分《わ》からず、こちらからは連絡《れんらく》の取《と》りようがない。兄《あに》から電話《でんわ》がかかってくるのを待《ま》つ（　）。","ops":["きり","ようがない","ずに","しかない"],"a":3,"f":"ホテルの名前《なまえ》も分《わ》からず、こちらからは連絡《れんらく》の取《と》りようがない。兄《あに》から電話《でんわ》がかかってくるのを待《ま》つしかない。","t":"호텔 이름도 몰라 이쪽에서 연락할 방도가 없다. 형에게서 전화가 오기를 기다릴 수밖에 없다.","y":"V사전형 + しかない · 먼저 연락할 수 없지만 형의 전화를 기다린다는 선택 하나는 남아 있어요. 다른 방법이 없어 그 행동을 선택해야 한다고 판단해요.","r":["「Vたきり」는 ‘마지막 행동 이후 변화가 없음’에 쓰여요. 앞일이 있은 후 기대한 연락·귀환 등의 후속 일이 없음을 나타내요.","‘할 방법이나 수단이 없음’의 뜻이다. 할 마음이 있어도 실행할 방법이 없어요. 방법을 뜻하는 よう 앞에는 동사의 어간이 와요.","‘한 행동을 하지 않고 다른 행동을 함’의 뜻이다. 생략한 행동 뒤에 실제로 한 행동을 이어요. 조금 격식을 갖춘 글에서도 써요.",""],"pg":296},"N2-01-Q01":{"id":"N2-01-Q01","lv":"N2","k":"문형 선택","s":"担当者《たんとうしゃ》として確認《かくにん》の約束《やくそく》をした。資料《しりょう》を見《み》ずに承認《しょうにん》する（　）。","ops":["わけにはいかない","わけではない","に違《ちが》いない","わけがない"],"a":0,"f":"担当者《たんとうしゃ》として確認《かくにん》の約束《やくそく》をした。資料《しりょう》を見《み》ずに承認《しょうにん》するわけにはいかない。","t":"담당자로서 확인하겠다고 약속했다. 자료도 보지 않고 승인할 수는 없다.","y":"동사 기본형·ない형 + わけにはいかない · 「担当者として確認の約束をした」가 스스로 행동을 제한해야 할 책임을 제시합니다. 의도대로 승인할 수 있는 상황이라도 확인 없이 그러면 안 되므로 「承認するわけにはいかない」가 맞습니다.","r":["","「承認するわけではない」는 승인한다는 해석을 부인할 때 씁니다. 확인 약속 때문에 자료를 보지 않고 승인하기는 곤란하다는 책임상의 제약은 전달하지 못합니다.","「承認するに違いない」는 승인을 거의 확신한다는 판단입니다. 「確認の約束」을 근거로 무확인 승인을 삼가야 한다고 하는 뒤 문장과 반대 방향입니다.","「承認するわけがない」는 가능성이나 개연성을 강하게 부정합니다. 담당자가 본 뒤 결정할 수 있는 상황에서 걸리는 조건은 책임과 약속입니다."],"pg":368},"N2-01-Q02":{"id":"N2-01-Q02","lv":"N2","k":"문장 배열","s":"工場《こうじょう》に来《き》たのは、＿＿ ＿＿ ★ ＿＿。","ops":["全《ぜん》製品《せいひん》を","ためという","わけではありません","調《しら》べる"],"a":1,"f":"工場《こうじょう》に来《き》たのは、全《ぜん》製品《せいひん》を調《しら》べるためというわけではありません。","t":"공장에 온 것이 모든 제품을 조사하기 위해서라는 뜻은 아닙니다.","y":"全製品を → 調べる → ためという → わけではありません 순서로 연결한다. ★는 3번째다. 全製品を調べるため가 목적이고、というわけではありません이 그 해석을 부정해요.","r":["1번째 조각이다. 「調べる」 앞에서 시작한다.","","4번째 조각이다. 「ためという」 바로 뒤에 온다.","2번째 조각이다. 「全製品を」 바로 뒤에 온다."],"pg":368},"N2-01-Q03":{"id":"N2-01-Q03","lv":"N2","k":"문맥 연습","s":"発注《はっちゅう》書《しょ》の日付《ひづけ》と説明《せつめい》を照合《しょうごう》したところ、予定《よてい》より一《いち》日《にち》早《はや》く発送《はっそう》された（　）。ただ、早《はや》く発送《はっそう》されたからといって、すべての商品《しょうひん》が同時《どうじ》に着《つ》くわけではありません。","ops":["わけがありません","に違《ちが》いありません","にすぎません","はずだったのです"],"a":1,"f":"発注《はっちゅう》書《しょ》の日付《ひづけ》と説明《せつめい》を照合《しょうごう》したところ、予定《よてい》より一《いち》日《にち》早《はや》く発送《はっそう》されたに違《ちが》いありません。ただ、早《はや》く発送《はっそう》されたからといって、すべての商品《しょうひん》が同時《どうじ》に着《つ》くわけではありません。","t":"발주서의 날짜와 설명을 대조한 결과, 예정보다 하루 일찍 발송된 것이 틀림없습니다. 다만 빨리 발송됐다고 해서 모든 상품이 동시에 도착하는 것은 아닙니다.","y":"자료를 대조해 얻은 강한 결론이에요.","r":["조기 발송 가능성을 배제해 버려요.","","‘일찍 발송된 것에 불과하다’는 평가가 아니에요.","예정이나 기대를 되돌아보는 형태입니다. 서류를 대조해서 내린 현재 판단에 맞지 않습니다."],"pg":368},"N2-02-Q01":{"id":"N2-02-Q01","lv":"N2","k":"문형 선택","s":"応募《おうぼ》する（　）、募集《ぼしゅう》要項《ようこう》をよくお読《よ》みください。","ops":["につれて","に際《さい》して","に伴《ともな》って","に応《おう》じて"],"a":1,"f":"応募《おうぼ》するに際《さい》して、募集《ぼしゅう》要項《ようこう》をよくお読《よ》みください。","t":"응모할 때는 모집 요강을 잘 읽어 주세요.","y":"신청이라는 절차를 밟을 즈음 지켜야 할 일을 정중하게 안내해요.","r":["보통 변동 정도의 동반 변화를 말해요.","","応募의 영향을 보고하는 표현이 아니라 신청 시 안내예요.","기준이 되는 명사 없이 기본형에 직접 붙이지 않아요."],"pg":369},"N2-02-Q02":{"id":"N2-02-Q02","lv":"N2","k":"문장 배열","s":"募集《ぼしゅう》する人数《にんずう》は、＿＿ ＿＿ ★ ＿＿。","ops":["に応《おう》じて","会場《かいじょう》の","調整《ちょうせい》します","広《ひろ》さ"],"a":0,"f":"募集《ぼしゅう》する人数《にんずう》は、会場《かいじょう》の広《ひろ》さに応《おう》じて調整《ちょうせい》します。","t":"모집 인원은 회장의 넓이에 맞춰 조정합니다.","y":"会場の → 広さ → に応じて → 調整します 순서로 연결한다. ★는 3번째다. 会場の広さ가 조정 기준이고 に応じて로 대응을 이어요.","r":["","1번째 조각이다. 「広さ」 앞에서 시작한다.","4번째 조각이다. 「に応じて」 바로 뒤에 온다.","2번째 조각이다. 「会場の」 바로 뒤에 온다."],"pg":369},"N2-02-Q03":{"id":"N2-02-Q03","lv":"N2","k":"문맥 연습","s":"利用者《りようしゃ》が増《ふ》える（　）、待《ま》ち時間《じかん》が少《すこ》しずつ延《の》びてきた。そこで、今後《こんご》は時間《じかん》帯《たい》ごとの混《こ》み具合《ぐあい》に応《おう》じて、窓口《まどぐち》を一《ひと》つか二《ふた》つ追加《ついか》する。","ops":["に応《おう》じて","につれて","に際《さい》して","に反《はん》して"],"a":1,"f":"利用者《りようしゃ》が増《ふ》えるにつれて、待《ま》ち時間《じかん》が少《すこ》しずつ延《の》びてきた。そこで、今後《こんご》は時間《じかん》帯《たい》ごとの混《こ》み具合《ぐあい》に応《おう》じて、窓口《まどぐち》を一《ひと》つか二《ふた》つ追加《ついか》する。","t":"이용자가 늘어감에 따라 대기 시간이 조금씩 길어졌다. 앞으로는 시간대별 혼잡 정도에 맞춰 창구를 한두 개 추가한다.","y":"변화 명사·변화를 나타내는 기본형 + につれて · 増える와 少しずつ가 점진적 연동의 단서예요.","r":["동사 増える에 기준 표현을 바로 붙이지 않아요.","","한 번 일어난 사건의 시점을 말하지 않아요.","앞 명사가 가리키는 예상·기대·규칙에 어긋나는 결과를 잇습니다. 늘어난다는 사실과 대기 시간 증가는 상반되지 않아요."],"pg":369},"N2-03-Q01":{"id":"N2-03-Q01","lv":"N2","k":"문형 선택","s":"春《はる》になった。（　）、朝晩《あさばん》はまだ暖房《だんぼう》が欠《か》かせない。","ops":["たとえば","これにより","そのため","とはいえ"],"a":3,"f":"春《はる》になった。とはいえ、朝晩《あさばん》はまだ暖房《だんぼう》が欠《か》かせない。","t":"봄이 되었다. 그렇지만 아침저녁으로는 아직 난방이 꼭 필요하다.","y":"봄이라는 앞 문장은 인정하되 지금도 난방이 필요하다고 제한해요.","r":["봄이 된 사실의 예시가 아니에요.","앞 사실이 난방이 필요한 근거라는 논리가 어색해요.","봄이 된 사실에서 난방 필요가 원인·결과로 이어지지 않아요.",""],"pg":370},"N2-03-Q02":{"id":"N2-03-Q02","lv":"N2","k":"문장 배열","s":"新《しん》機種《きしゅ》を＿＿ ★ ＿＿ ＿＿。","ops":["ものの","まだ決《き》まっていません","予約《よやく》した","発売《はつばい》日《ひ》は"],"a":0,"f":"新《しん》機種《きしゅ》を予約《よやく》したものの発売《はつばい》日《ひ》はまだ決《き》まっていません。","t":"신기종을 예약하긴 했지만 출시일은 아직 정해지지 않았습니다.","y":"予約した → ものの → 発売日は → まだ決まっていません 순서로 연결한다. ★는 2번째다. 예약 사실을 ものの로 받아 인정한 후, 남은 문제인 출시일 미정으로 이어져요.","r":["","4번째 조각이다. 「発売日は」 바로 뒤에 온다.","1번째 조각이다. 「ものの」 앞에서 시작한다.","3번째 조각이다. 「ものの」 바로 뒤에 온다."],"pg":370},"N2-03-Q03":{"id":"N2-03-Q03","lv":"N2","k":"문맥 연습","s":"電子《でんし》化《か》により手続《てつづ》きは減《へ》った。とはいえ、画面《がめん》に慣《な》れない利用者《りようしゃ》への説明《せつめい》が新《あら》たに必要《ひつよう》になった。この仕組《しく》みは職員《しょくいん》には効率《こうりつ》的《てき》な（　）、慣《な》れていない人《ひと》には最初《さいしょ》の手続《てつづ》きが分《わ》かりにくい。","ops":["ことから","反面《はんめん》","ついでに","以上《いじょう》"],"a":1,"f":"電子《でんし》化《か》により手続《てつづ》きは減《へ》った。とはいえ、画面《がめん》に慣《な》れない利用者《りようしゃ》への説明《せつめい》が新《あら》たに必要《ひつよう》になった。この仕組《しく》みは職員《しょくいん》には効率《こうりつ》的《てき》な反面《はんめん》、慣《な》れていない人《ひと》には最初《さいしょ》の手続《てつづ》きが分《わ》かりにくい。","t":"전자화로 절차는 줄었다. 그렇지만 화면에 익숙하지 않은 이용자에게 설명할 필요가 생겼다. 이 방식은 직원에게 효율적인 반면, 익숙하지 않은 사람에게는 첫 절차가 이해하기 어렵다.","y":"한 방식의 이점과 단점을 대비해요.","r":["효율성 때문에 절차를 이해하지 못하는 결과가 나온다는 인과예요.","","학습 문형의 기본 쓰임은 ‘주된 일의 기회에 덧붙임’입니다. 함께 처리하는 별도 행동이 없어요.","효율적인 만큼 당연히 난해하다는 논리가 돼요."],"pg":370},"N2-04-Q01":{"id":"N2-04-Q01","lv":"N2","k":"문형 선택","s":"旧《きゅう》校舎《こうしゃ》の保存《ほぞん》方法《ほうほう》（　）、住民《じゅうみん》の間《あいだ》で意見《いけん》が割《わ》れている。","ops":["に基《もと》づいて","をめぐって","に限《かぎ》り","を通《つう》じて"],"a":1,"f":"旧《きゅう》校舎《こうしゃ》の保存《ほぞん》方法《ほうほう》をめぐって、住民《じゅうみん》の間《あいだ》で意見《いけん》が割《わ》れている。","t":"옛 교사 보존 방법을 둘러싸고 주민들의 의견이 갈린다.","y":"명사 + をめぐって · 어떤 보존 방식이 좋을지 그 쟁점을 놓고 의견이 갈려요.","r":["근거로 삼은 자료나 기준이 아니에요.","","앞 명사로 적용 대상을 제한하는 문형입니다. 대상을 보존 방식만으로 좁히는 설명이 아니에요.","학교 보존 방식을 중개 채널로 하는 게 아니에요."],"pg":371},"N2-04-Q02":{"id":"N2-04-Q02","lv":"N2","k":"문장 배열","s":"会議《かいぎ》では、＿＿ ★ ＿＿ ＿＿。","ops":["負担《ふたん》の","意見《いけん》が対立《たいりつ》した","分《わ》け方を","めぐって"],"a":2,"f":"会議《かいぎ》では、負担《ふたん》の分《わ》け方《かた》をめぐって意見《いけん》が対立《たいりつ》した。","t":"회의에서는 부담을 나누는 방식을 둘러싸고 의견이 대립했다.","y":"負担の → 分け方を → めぐって → 意見が対立した 순서로 연결한다. ★는 2번째다. 負担の分け方라는 쟁점을 먼저 만들고 をめぐって 뒤에 대립을 말해요.","r":["1번째 조각이다. 「分け方を」 앞에서 시작한다.","4번째 조각이다. 「めぐって」 바로 뒤에 온다.","","3번째 조각이다. 「分け方を」 바로 뒤에 온다."],"pg":371},"N2-04-Q03":{"id":"N2-04-Q03","lv":"N2","k":"문맥 연습","s":"作業《さぎょう》中《ちゅう》の事故《じこ》を防《ふせ》ぐため、まず報告《ほうこく》書《しょ》の記録《きろく》に基《もと》づいて原因《げんいん》を検討《けんとう》した。その上《うえ》で、決《き》めた手順《てじゅん》（　）作業《さぎょう》を一《ひと》つずつ確認《かくにん》した。","ops":["に沿《そ》って","を通《つう》じて","をめぐって","に反《はん》して"],"a":0,"f":"作業《さぎょう》中《ちゅう》の事故《じこ》を防《ふせ》ぐため、まず報告《ほうこく》書《しょ》の記録《きろく》に基《もと》づいて原因《げんいん》を検討《けんとう》した。その上《うえ》で、決《き》めた手順《てじゅん》に沿《そ》って作業《さぎょう》を一《ひと》つずつ確認《かくにん》した。","t":"작업 중 사고를 막기 위해 우선 보고서 기록에 근거해 원인을 검토했다. 그다음 정한 절차를 따라 작업을 하나씩 확인했다.","y":"새로 정한 절차의 순서를 따라서 하나씩 확인했어요.","r":["","일련의 경로나 경험을 강조하는 뜻으로 순서대로 수행했다는 정보가 약해져요.","학습 문형의 기본 쓰임은 ‘쟁점을 둘러싸고 의견이 오감’입니다. 단계별 확인이 아니라 절차 자체에 대한 논의가 돼요.","앞 명사가 가리키는 예상·기대·규칙에 어긋나는 결과를 잇습니다. 정해진 절차와 거꾸로 했다는 반대 의미예요."],"pg":371},"N2-05-Q01":{"id":"N2-05-Q01","lv":"N2","k":"문형 선택","s":"古《ふる》いフィルムを現像《げんぞう》している（　）、誰《だれ》かが暗室《あんしつ》の電灯《でんとう》をつけてしまった。","ops":["最中《さいちゅう》に","ところ","とたんに","うちに"],"a":0,"f":"古《ふる》いフィルムを現像《げんぞう》している最中《さいちゅう》に、誰《だれ》かが暗室《あんしつ》の電灯《でんとう》をつけてしまった。","t":"오래된 필름을 한창 현상하던 중에 누군가가 암실 불을 켜 버렸다.","y":"동사 ている형·명사＋の 뒤 · 진행 중인 활동에 다른 사건이 끼어들어요.","r":["","동작 단계의 문형에서는 동사의 기본형·ている형·た형에 따라 직전·진행 중·직후가 달라집니다. 실제로 해 보니. 조사하거나 직접 시도한 행동 뒤에 발견한 결과를 이어요.","바로 그 순간. 앞 동작 직후 예상 밖의 일이 터질 때 써요.","조건이 달라지기 전에. 지금의 상태가 끝나기 전에 할 일을 말해요."],"pg":372},"N2-05-Q02":{"id":"N2-05-Q02","lv":"N2","k":"문장 배열","s":"水《みず》の＿＿ ＿＿ ★ ＿＿。","ops":["見《み》つかった","成分《せいぶん》を","微量《びりょう》の鉄《てつ》が","分析《ぶんせき》したところ、"],"a":2,"f":"水《みず》の成分《せいぶん》を分析《ぶんせき》したところ、微量《びりょう》の鉄《てつ》が見《み》つかった。","t":"물의 성분을 분석해 보니 미량의 철이 발견되었다.","y":"成分を → 分析したところ、 → 微量の鉄が → 見つかった. 조사하거나 직접 시도한 행동 뒤에 발견한 결과를 이어요.","r":["4번째, 「微量の鉄が」 다음에 온다.","1번째, 「分析したところ、」 앞에 온다.","","2번째, 「成分を」 다음, 「微量の鉄が」 앞에 온다."],"pg":372},"N2-05-Q03":{"id":"N2-05-Q03","lv":"N2","k":"문맥 연습","s":"工房《こうぼう》の古《ふる》い時計《とけい》を職人《しょくにん》に調《しら》べてもらった（　）、中《なか》に小《ちい》さな鈴《すず》があると分《わ》かった。 職人《しょくにん》が歯車《はぐるま》を回《まわ》したとたんに、その鈴《すず》が一《いち》度《ど》だけ鳴《な》った。","ops":["とたんに","最中《さいちゅう》に","うちに","ところ"],"a":3,"f":"工房《こうぼう》の古《ふる》い時計《とけい》を職人《しょくにん》に調《しら》べてもらったところ、中《なか》に小《ちい》さな鈴《すず》があると分《わ》かった。 職人《しょくにん》が歯車《はぐるま》を回《まわ》したとたんに、その鈴《すず》が一《いち》度《ど》だけ鳴《な》った。","t":"장인에게 공방의 오래된 시계를 살펴 달라고 했더니 안에 작은 방울이 있다는 것을 알게 되었다. 장인이 톱니바퀴를 돌리자마자 그 방울이 딱 한 번 울렸다.","y":"동사 た형 뒤 · 조사하거나 직접 시도한 행동 뒤에 발견한 결과를 이어요.","r":["바로 그 순간. 앞 동작 직후 예상 밖의 일이 터질 때 써요.","한창 하는 도중. 진행 중인 활동에 다른 사건이 끼어들어요.","조건이 달라지기 전에. 지금의 상태가 끝나기 전에 할 일을 말해요.",""],"pg":372},"N2-06-Q01":{"id":"N2-06-Q01","lv":"N2","k":"문형 선택","s":"旧館《きゅうかん》の閉鎖《へいさ》（　）、資料《しりょう》の閲覧《えつらん》は予約《よやく》制《せい》が続《つづ》いている。","ops":["にかけて","をもって","以来《いらい》","に先立《さきだ》ち"],"a":2,"f":"旧館《きゅうかん》の閉鎖《へいさ》以来《いらい》、資料《しりょう》の閲覧《えつらん》は予約《よやく》制《せい》が続《つづ》いている。","t":"구관이 문을 닫은 이래 자료 열람은 계속 예약제로 운영되고 있다.","y":"사건 명사·동사 て형 뒤 · 과거 시점에서 현재까지 이어지는 상태나 관습을 말해요.","r":["대략 그 무렵까지. 시작점부터 끝점 전후까지 폭이 있는 기간을 나타내요.","그때를 끝으로. 공지에서 접수나 제도를 종료하는 기준점을 밝혀요.","","시행에 앞서. 기준 행사보다 먼저 준비 절차를 밟아요."],"pg":373},"N2-06-Q02":{"id":"N2-06-Q02","lv":"N2","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★鳴《な》き始《はじ》める。","ops":["終《お》わりから夏休《なつやす》みに入《はい》るころにかけて、","この林《はやし》では","梅雨《つゆ》の","セミが"],"a":3,"f":"梅雨《つゆ》の終《お》わりから夏休《なつやす》みに入《はい》るころにかけて、この林《はやし》ではセミが鳴《な》き始《はじ》める。","t":"장마가 끝날 무렵부터 여름 방학에 접어들 즈음까지 이 숲에서는 매미가 울기 시작한다.","y":"梅雨の → 終わりから夏休みに入るころにかけて、 → この林では → セミが. 시작점부터 끝점 전후까지 폭이 있는 기간을 나타내요.","r":["2번째, 「梅雨の」 다음, 「この林では」 앞에 온다.","3번째, 「終わりから夏休みに入るころにかけて、」 다음, 「セミが」 앞에 온다.","1번째, 「終わりから夏休みに入るころにかけて、」 앞에 온다.",""],"pg":373},"N2-06-Q03":{"id":"N2-06-Q03","lv":"N2","k":"문맥 연습","s":"劇場《げきじょう》の閉鎖《へいさ》（　）、町《まち》では大《だい》編成《へんせい》の楽団《がくだん》の演奏《えんそう》を聴《き》く機会《きかい》がなかった。 来月《らいげつ》の再開《さいかい》に先立《さきだ》ち、地元《じもと》の楽団《がくだん》が舞台《ぶたい》の響《ひび》きを確《たし》かめた。","ops":["以来《いらい》","をもって","にかけて","に先立《さきだ》ち"],"a":0,"f":"劇場《げきじょう》の閉鎖《へいさ》以来《いらい》、町《まち》では大《だい》編成《へんせい》の楽団《がくだん》の演奏《えんそう》を聴《き》く機会《きかい》がなかった。 来月《らいげつ》の再開《さいかい》に先立《さきだ》ち、地元《じもと》の楽団《がくだん》が舞台《ぶたい》の響《ひび》きを確《たし》かめた。","t":"극장이 문을 닫은 이래 마을에서는 대규모 악단의 연주를 들을 기회가 없었다. 다음 달 재개관에 앞서 지역 악단이 무대의 울림을 확인했다.","y":"사건 명사·동사 て형 뒤 · 과거 시점에서 현재까지 이어지는 상태나 관습을 말해요.","r":["","그때를 끝으로. 공지에서 접수나 제도를 종료하는 기준점을 밝혀요.","대략 그 무렵까지. 시작점부터 끝점 전후까지 폭이 있는 기간을 나타내요.","시행에 앞서. 기준 행사보다 먼저 준비 절차를 밟아요."],"pg":373},"N2-07-Q01":{"id":"N2-07-Q01","lv":"N2","k":"문형 선택","s":"ほかの自治《じち》体《たい》（　）、わが町《まち》は給食《きゅうしょく》の容器《ようき》を回収《かいしゅう》制《せい》にした。","ops":["てからでないと","に先駆《さきが》けて","た上で","次第《しだい》"],"a":1,"f":"ほかの自治《じち》体《たい》に先駆《さきが》けて、わが町《まち》は給食《きゅうしょく》の容器《ようき》を回収《かいしゅう》制《せい》にした。","t":"다른 지자체보다 앞서 우리 마을은 급식 용기를 회수제로 바꾸었다.","y":"행사·다른 사람이나 단체를 뜻하는 명사 뒤 · 비교 기준이 되는 시점이나 다른 주체보다 먼저 실행해요.","r":["먼저 해야만 가능. 앞 단계가 끝나지 않은 동안에는 뒤의 일이 불가능해요.","","검토를 토대로 결정. 앞 행동을 마치고 그 결과를 반영해 다음 결정을 내려요.","완료 즉시 후속 조치. 예정된 일이 끝나는 대로 할 행동을 예고해요."],"pg":374},"N2-07-Q02":{"id":"N2-07-Q02","lv":"N2","k":"문장 배열","s":"＿＿ ＿＿ ★ ＿＿伝《つた》えた。","ops":["改修《かいしゅう》の規模《きぼ》を","希望《きぼう》をまとめた上で、","家族《かぞく》の","工務《こうむ》店《てん》に"],"a":0,"f":"家族《かぞく》の希望《きぼう》をまとめた上《うえ》で、改修《かいしゅう》の規模《きぼ》を工務《こうむ》店《てん》に伝《つた》えた。","t":"가족의 희망 사항을 정리한 뒤 이를 토대로 개수 공사 규모를 시공사에 알렸다.","y":"家族の → 希望をまとめた上で、 → 改修の規模を → 工務店に. 앞 행동을 마치고 그 결과를 반영해 다음 결정을 내려요.","r":["","2번째, 「家族の」 다음, 「改修の規模を」 앞에 온다.","1번째, 「希望をまとめた上で、」 앞에 온다.","4번째, 「改修の規模を」 다음에 온다."],"pg":374},"N2-07-Q03":{"id":"N2-07-Q03","lv":"N2","k":"문맥 연습","s":"住民《じゅうみん》の意見《いけん》を聞《き》い（　）、市《し》は古《ふる》い標識《ひょうしき》を取《と》り替《か》えることにした。 本格《ほんかく》実施《じっし》に先駆《さきが》けて、まず図書《としょ》館《かん》前《まえ》の標識《ひょうしき》だけを新《あたら》しくする。","ops":["に先駆《さきが》けて","た上で","てからでないと","次第《しだい》"],"a":1,"f":"住民《じゅうみん》の意見《いけん》を聞《き》いた上《うえ》で、市《し》は古《ふる》い標識《ひょうしき》を取《と》り替《か》えることにした。 本格《ほんかく》実施《じっし》に先駆《さきが》けて、まず図書《としょ》館《かん》前《まえ》の標識《ひょうしき》だけを新《あたら》しくする。","t":"주민의 의견을 듣고 그 내용을 고려해 시에서는 오래된 표지판을 교체하기로 했다. 본격적인 실시에 앞서 우선 도서관 앞 표지판 하나만 새것으로 바꾼다.","y":"동사의 た형에서 た 대신 연결 · 앞 행동을 마치고 그 결과를 반영해 다음 결정을 내려요.","r":["남보다 앞서 시행. 비교 기준이 되는 시점이나 다른 주체보다 먼저 실행해요.","","먼저 해야만 가능. 앞 단계가 끝나지 않은 동안에는 뒤의 일이 불가능해요.","완료 즉시 후속 조치. 예정된 일이 끝나는 대로 할 행동을 예고해요."],"pg":374},"N2-08-Q01":{"id":"N2-08-Q01","lv":"N2","k":"문형 선택","s":"一人《ひとり》の読者《どくしゃ》からの質問《しつもん》（　）、作者《さくしゃ》は続編《ぞくへん》を書《か》こうと思《おも》った。","ops":["をきっかけに","に向《む》けて","を目安《めやす》に","に代《か》わって"],"a":0,"f":"一人《ひとり》の読者《どくしゃ》からの質問《しつもん》をきっかけに、作者《さくしゃ》は続編《ぞくへん》を書《か》こうと思《おも》った。","t":"한 독자가 보낸 질문을 계기로 작가는 속편을 쓸 생각을 했다.","y":"사건·만남·경험을 나타내는 명사 뒤 · 계획하지 않았던 새 행동이나 관심이 생긴 발단이에요.","r":["","목표를 향한 준비. 아직 실현되지 않은 일을 목표로 준비해요.","시간·수량·기준점을 판단의 척도로 삼을 때 씁니다. 질문으로 새 집필을 생각하게 된 상황과 다릅니다.","대신 맡은 역할. 새 주체나 수단이 기존 역할을 넘겨받아요."],"pg":375},"N2-08-Q02":{"id":"N2-08-Q02","lv":"N2","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿分《わ》かれる。","ops":["川《かわ》の","二《ふた》つの市《し》の","管轄《かんかつ》が","中央《ちゅうおう》を境《さかい》に、"],"a":3,"f":"川《かわ》の中央《ちゅうおう》を境《さかい》に、二《ふた》つの市《し》の管轄《かんかつ》が分《わ》かれる。","t":"강 한가운데를 경계로 두 시의 관할이 나뉜다.","y":"川の → 中央を境に、 → 二つの市の → 管轄が. 그 전과 후, 또는 이쪽과 저쪽의 차이가 뚜렷해요.","r":["1번째, 「中央を境に、」 앞에 온다.","3번째, 「中央を境に、」 다음, 「管轄が」 앞에 온다.","4번째, 「二つの市の」 다음에 온다.",""],"pg":375},"N2-08-Q03":{"id":"N2-08-Q03","lv":"N2","k":"문맥 연습","s":"かつて川《かわ》沿《そ》いには、春《はる》の祭《まつ》りに向《む》けて山車《だし》の飾《かざ》りを作《つく》る工房《こうぼう》が軒《のき》を連《つら》ねていた。 ところが大《だい》水害《すいがい》（　）、対岸《たいがん》へ移《うつ》る工房《こうぼう》が相《あい》次《つ》いだ。","ops":["を中心《ちゅうしん》に","に代《か》わって","に向《む》けて","を境《さかい》に"],"a":3,"f":"かつて川《かわ》沿《そ》いには、春《はる》の祭《まつ》りに向《む》けて山車《だし》の飾《かざ》りを作《つく》る工房《こうぼう》が軒《のき》を連《つら》ねていた。 ところが大《だい》水害《すいがい》を境《さかい》に、対岸《たいがん》へ移《うつ》る工房《こうぼう》が相《あい》次《つ》いだ。","t":"예전에 강가에는 봄 축제를 준비하며 축제 수레의 장식을 만드는 공방들이 줄지어 있었다. 그런데 큰 수해를 경계로 건너편으로 옮기는 공방이 잇따랐다.","y":"시점이나 경계를 나타내는 명사 뒤 · 그 전과 후, 또는 이쪽과 저쪽의 차이가 뚜렷해요.","r":["중심을 이루는 대상을 나타냅니다. 대홍수 전후로 작업장의 소재가 바뀌는 시간 경계가 필요합니다.","대신 맡은 역할. 새 주체나 수단이 기존 역할을 넘겨받아요.","목표를 향한 준비. 아직 실현되지 않은 일을 목표로 준비해요.",""],"pg":375},"N2-09-Q01":{"id":"N2-09-Q01","lv":"N2","k":"문형 선택","s":"祖母《そぼ》が歌《うた》った子守《こもり》歌《うた》をもう一《いち》度《ど》聞《き》ける（　）、何《なに》をおいても聞《き》きたい。","ops":["さえあれば","ない限《かぎ》り","としたら","ものなら"],"a":3,"f":"祖母《そぼ》が歌《うた》った子守《こもり》歌《うた》をもう一《いち》度《ど》聞《き》けるものなら、何《なに》をおいても聞《き》きたい。","t":"할머니가 부르시던 자장가를 다시 들을 수만 있다면 만사를 제치고 듣고 싶다.","y":"가능형 뒤 · 가능성이 낮음을 알면서도 가능하다면 하고 싶은 일을 말해요.","r":["한 조건만 있으면 충분. 다른 조건은 제쳐 두고 이것 하나면 된다고 강조해요.","충족 전에는 불가능. 앞 조건이 생기지 않는 동안 뒤 상태가 달라지지 않아요.","상황을 가정함. 사실인지 확정하지 않은 상태에서 뒤의 판단을 이끌어요.",""],"pg":376},"N2-09-Q02":{"id":"N2-09-Q02","lv":"N2","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿やりたい。","ops":["元《もと》の礼拝《れいはい》堂《どう》に","戦火《せんか》で失《うしな》われた","戻《もど》して","あの壁画《へきが》を復元《ふくげん》できるものなら、"],"a":3,"f":"戦火《せんか》で失《うしな》われたあの壁画《へきが》を復元《ふくげん》できるものなら、元《もと》の礼拝《れいはい》堂《どう》に戻《もど》してやりたい。","t":"전쟁으로 잃은 그 벽화를 복원할 수만 있다면 원래 예배당에 되돌려 주고 싶다.","y":"戦火で失われた → あの壁画を復元できるものなら、 → 元の礼拝堂に → 戻して. 가능성이 낮음을 알면서도 가능하다면 하고 싶은 일을 말해요.","r":["3번째, 「あの壁画を復元できるものなら、」 다음, 「戻して」 앞에 온다.","1번째, 「あの壁画を復元できるものなら、」 앞에 온다.","4번째, 「元の礼拝堂に」 다음에 온다.",""],"pg":376},"N2-09-Q03":{"id":"N2-09-Q03","lv":"N2","k":"문맥 연습","s":"電源《でんげん》を確保《かくほ》し（　）、古《ふる》い映写《えいしゃ》機《き》を動《うご》かすことはできない。 それでも父《ちち》が撮《と》った島《しま》の祭《まつ》りを映《うつ》せるものなら、ぜひ子《こ》どもたちに見《み》せたい。","ops":["ものなら","さえあれば","としたら","ない限《かぎ》り"],"a":3,"f":"電源《でんげん》を確保《かくほ》しない限《かぎ》り、古《ふる》い映写《えいしゃ》機《き》を動《うご》かすことはできない。 それでも父《ちち》が撮《と》った島《しま》の祭《まつ》りを映《うつ》せるものなら、ぜひ子《こ》どもたちに見《み》せたい。","t":"전원을 확보하지 않는 한 오래된 영사기를 가동할 수 없다. 그래도 아버지가 찍은 섬 축제를 상영할 수만 있다면 꼭 아이들에게 보여 주고 싶다.","y":"동사 ない형에서 ない 대신 연결 · 앞 조건이 생기지 않는 동안 뒤 상태가 달라지지 않아요.","r":["실현하기 어려운 소망. 가능성이 낮음을 알면서도 가능하다면 하고 싶은 일을 말해요.","한 조건만 있으면 충분. 다른 조건은 제쳐 두고 이것 하나면 된다고 강조해요.","상황을 가정함. 사실인지 확정하지 않은 상태에서 뒤의 판단을 이끌어요.",""],"pg":376},"N2-10-Q01":{"id":"N2-10-Q01","lv":"N2","k":"문형 선택","s":"画面《がめん》に何《なに》も映《うつ》らない（　）、本体《ほんたい》が壊《こわ》れたとは断定《だんてい》できない。","ops":["だけあって","ことだし","からといって","以上《いじょう》は"],"a":2,"f":"画面《がめん》に何《なに》も映《うつ》らないからといって、本体《ほんたい》が壊《こわ》れたとは断定《だんてい》できない。","t":"화면에 아무것도 나오지 않는다고 해서 본체가 고장 났다고 단정할 수 없다.","y":"보통형 뒤 · 앞 사실은 맞지만 그것만으로 결론을 내릴 수 없어요.","r":["평판에 걸맞은 결과. 자격이나 경력에서 기대할 만한 장점을 실제로 확인해요.","여러 이유 중 하나. 상황을 근거 하나로 들어 제안하거나 결정을 내려요.","","이미 생긴 책임. 받아들인 사실을 전제로 마땅히 할 일을 이어요."],"pg":377},"N2-10-Q02":{"id":"N2-10-Q02","lv":"N2","k":"문장 배열","s":"＿＿ ＿＿ ★ ＿＿いけない。","ops":["その品《しな》が認定《にんてい》されたと","思《おも》い込《こ》んでは","広告《こうこく》に","載《の》ったからといって、"],"a":0,"f":"広告《こうこく》に載《の》ったからといって、その品《しな》が認定《にんてい》されたと思《おも》い込《こ》んではいけない。","t":"광고에 실렸다고 해서 그 물건이 인증받았다고 단정해서는 안 된다.","y":"広告に → 載ったからといって、 → その品が認定されたと → 思い込んでは. 앞 사실은 맞지만 그것만으로 결론을 내릴 수 없어요.","r":["","4번째, 「その品が認定されたと」 다음에 온다.","1번째, 「載ったからといって、」 앞에 온다.","2번째, 「広告に」 다음, 「その品が認定されたと」 앞에 온다."],"pg":377},"N2-10-Q03":{"id":"N2-10-Q03","lv":"N2","k":"문맥 연습","s":"発表《はっぴょう》者《しゃ》に選《えら》ばれた（　）、町《まち》の声《こえ》を正確《せいかく》に伝《つた》えたい。 まだ本番《ほんばん》まで日《ひ》もあることだし、漁師《りょうし》さんにも話《はなし》を聞《き》きに行《い》こう。","ops":["だけあって","ことだし","以上《いじょう》は","からといって"],"a":2,"f":"発表《はっぴょう》者《しゃ》に選《えら》ばれた以上《いじょう》は、町《まち》の声《こえ》を正確《せいかく》に伝《つた》えたい。 まだ本番《ほんばん》まで日《ひ》もあることだし、漁師《りょうし》さんにも話《はなし》を聞《き》きに行《い》こう。","t":"발표자로 뽑힌 이상 마을의 의견을 정확히 전하고 싶다. 아직 발표일까지 시간도 있으니 어부들에게도 이야기를 들으러 가자.","y":"보통형·명사＋である 뒤 · 받아들인 사실을 전제로 마땅히 할 일을 이어요.","r":["평판에 걸맞은 결과. 자격이나 경력에서 기대할 만한 장점을 실제로 확인해요.","여러 이유 중 하나. 상황을 근거 하나로 들어 제안하거나 결정을 내려요.","","앞의 사실만으로 뒤의 결론을 인정할 수 없을 때 씁니다. 그 이유만으로 일반화 못 함. 앞 사실은 맞지만 그것만으로 결론을 내릴 수 없어요."],"pg":377},"N2-11-Q01":{"id":"N2-11-Q01","lv":"N2","k":"문형 선택","s":"二《ふた》つの破片《はへん》の断面《だんめん》が合《あ》う（　）、元《もと》は一《いち》枚《まい》の皿《さら》だったと考《かんが》えられる。","ops":["ことから","あまり","ばかりに","おかげで"],"a":0,"f":"二《ふた》つの破片《はへん》の断面《だんめん》が合《あ》うことから、元《もと》は一《いち》枚《まい》の皿《さら》だったと考《かんが》えられる。","t":"두 조각의 단면이 맞는 점으로 보아 원래 한 장의 접시였다고 볼 수 있다.","y":"보통형·명사＋である 뒤 · 관찰할 수 있는 특징에서 판단이나 이름의 유래를 설명해요.","r":["","정도가 지나친 탓. 감정이나 행동이 지나쳐 평소와 다른 일이 생겨요.","한 가지 원인에 대한 유감. 뜻밖의 나쁜 결과를 낳은 원인을 안타까워해요.","앞의 일이 뒤의 바람직한 결과를 가져왔다는 뜻입니다. 도움에 대한 감사. 다행스럽거나 좋은 결과를 가져온 원인을 밝혀요."],"pg":378},"N2-11-Q02":{"id":"N2-11-Q02","lv":"N2","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿と推定《すいてい》される。","ops":["書《か》かれた","印《しるし》が残《のこ》っていることから、","同《おな》じ","二《に》通《つう》は同《おな》じ工房《こうぼう》で"],"a":1,"f":"同《おな》じ印《しるし》が残《のこ》っていることから、二《に》通《つう》は同《おな》じ工房《こうぼう》で書《か》かれたと推定《すいてい》される。","t":"같은 인장이 남아 있다는 점에서 두 통은 같은 공방에서 쓰였다고 추정된다.","y":"同じ → 印が残っていることから、 → 二通は同じ工房で → 書かれた. 관찰할 수 있는 특징에서 판단이나 이름의 유래를 설명해요.","r":["4번째, 「二通は同じ工房で」 다음에 온다.","","1번째, 「印が残っていることから、」 앞에 온다.","3번째, 「印が残っていることから、」 다음, 「書かれた」 앞에 온다."],"pg":378},"N2-11-Q03":{"id":"N2-11-Q03","lv":"N2","k":"문맥 연습","s":"洞窟《どうくつ》の床《ゆか》に貝殻《かいがら》が重《かさ》なっていた（　）、ここは昔《むかし》の食事《しょくじ》の場《ば》だと分《わ》かった。 しかも土《つち》が乾《かわ》いていたおかげで、貝殻《かいがら》をほとんど壊《こわ》さずに取《と》り出《だ》せた。","ops":["ばかりに","あまり","おかげで","ことから"],"a":3,"f":"洞窟《どうくつ》の床《ゆか》に貝殻《かいがら》が重《かさ》なっていたことから、ここは昔《むかし》の食事《しょくじ》の場《ば》だと分《わ》かった。 しかも土《つち》が乾《かわ》いていたおかげで、貝殻《かいがら》をほとんど壊《こわ》さずに取《と》り出《だ》せた。","t":"동굴 바닥에 조개껍데기가 쌓여 있었다는 점에서 이곳이 옛날의 식사 장소였음을 알았다. 게다가 흙이 말라 있던 덕분에 조개껍데기를 거의 깨뜨리지 않고 꺼낼 수 있었다.","y":"보통형·명사＋である 뒤 · 관찰할 수 있는 특징에서 판단이나 이름의 유래를 설명해요.","r":["한 가지 원인에 대한 유감. 뜻밖의 나쁜 결과를 낳은 원인을 안타까워해요.","정도가 지나친 탓. 감정이나 행동이 지나쳐 평소와 다른 일이 생겨요.","앞의 일이 뒤의 바람직한 결과를 가져왔다는 뜻입니다. 도움에 대한 감사. 다행스럽거나 좋은 결과를 가져온 원인을 밝혀요.",""],"pg":378},"N2-12-Q01":{"id":"N2-12-Q01","lv":"N2","k":"문형 선택","s":"火《ひ》を止《と》めるのが遅《おそ》く、鍋底《なべぞこ》のタマネギが少《すこ》し焦《こ》げ（　）。","ops":["気味《ぎみ》だ","つつある","がちだ","一方《いっぽう》だ"],"a":0,"f":"火《ひ》を止《と》めるのが遅《おそ》く、鍋底《なべぞこ》のタマネギが少《すこ》し焦《こ》げ気味《ぎみ》だ。","t":"불을 늦게 꺼서 냄비 바닥의 양파가 약간 탄 상태다.","y":"동사 ます형 어간·일부 명사 뒤 · 지금 상태가 어느 쪽으로 조금 기울었음을 나타내요.","r":["","변화가 진행 중. 이전 상태에서 새 상태로 넘어가는 도중임을 서술해요.","자주 나타나는 경향. 같은 일이 반복되기 쉬움을 말하며 부정적인 경향에 자주 써요.","한 방향으로 계속됨. 증감 등의 추세가 반대 방향으로 돌아서지 않음을 나타내요."],"pg":379},"N2-12-Q02":{"id":"N2-12-Q02","lv":"N2","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★一方《いっぽう》だ。","ops":["供給《きょうきゅう》が止《と》まると、","浸食《しんしょく》が進《すす》む","この海岸《かいがん》では","砂《すな》の"],"a":1,"f":"砂《すな》の供給《きょうきゅう》が止《と》まると、この海岸《かいがん》では浸食《しんしょく》が進《すす》む一方《いっぽう》だ。","t":"모래 공급이 끊기면 이 해안에서는 침식이 계속 진행되기만 한다.","y":"砂の → 供給が止まると、 → この海岸では → 浸食が進む. 증감 등의 추세가 반대 방향으로 돌아서지 않음을 나타내요.","r":["2번째, 「砂の」 다음, 「この海岸では」 앞에 온다.","","3번째, 「供給が止まると、」 다음, 「浸食が進む」 앞에 온다.","1번째, 「供給が止まると、」 앞에 온다."],"pg":379},"N2-12-Q03":{"id":"N2-12-Q03","lv":"N2","k":"문맥 연습","s":"古《ふる》い商店《しょうてん》街《がい》に若《わか》い職人《しょくにん》が増《ふ》え、町《まち》は活気《かっき》を取《と》り戻《もど》しつつある。 とはいえ、雪《ゆき》の日《ひ》はこの通《とお》りにも人《ひと》が来《こ》なくなり（　）。","ops":["がちだ","気味《ぎみ》だ","つつある","一方《いっぽう》だ"],"a":0,"f":"古《ふる》い商店《しょうてん》街《がい》に若《わか》い職人《しょくにん》が増《ふ》え、町《まち》は活気《かっき》を取《と》り戻《もど》しつつある。 とはいえ、雪《ゆき》の日《ひ》はこの通《とお》りにも人《ひと》が来《こ》なくなりがちだ。","t":"오래된 상점가에 젊은 장인들이 늘어 마을이 활기를 되찾고 있다. 그렇다고는 해도 눈 오는 날에는 이 거리에도 사람들이 잘 오지 않는 경향이 있다.","y":"동사 ます형 어간·일부 명사 뒤 · 같은 일이 반복되기 쉬움을 말하며 부정적인 경향에 자주 써요.","r":["","약간 그런 상태. 지금 상태가 어느 쪽으로 조금 기울었음을 나타내요.","변화가 진행 중. 이전 상태에서 새 상태로 넘어가는 도중임을 서술해요.","한 방향으로 계속됨. 증감 등의 추세가 반대 방향으로 돌아서지 않음을 나타내요."],"pg":379},"N2-13-Q01":{"id":"N2-13-Q01","lv":"N2","k":"문형 선택","s":"匿名《とくめい》のお電話《でんわ》には、患者《かんじゃ》さんの入院《にゅういん》の有無《うむ》もお答《こた》えし（　）。","ops":["ようがない","きれない","かねます","がたい"],"a":2,"f":"匿名《とくめい》のお電話《でんわ》には、患者《かんじゃ》さんの入院《にゅういん》の有無《うむ》もお答《こた》えしかねます。","t":"익명 전화에는 환자분의 입원 여부도 답변드리기 어렵습니다.","y":"동사 ます형 어간＋かねる의 정중형 · 문의나 요구를 그대로 받아들이기 어렵다는 정중한 대응이에요.","r":["할 방법이 전혀 없음. 실행에 필요한 수단이나 단서가 없어요.","끝까지 다 못 함. 남은 양이 감당할 수 있는 정도를 넘어서요.","","심정·판단상 어려움. 믿기·용서하기·잊기처럼 마음이나 판단에 관련된 동작에 잘 붙어요."],"pg":380},"N2-13-Q02":{"id":"N2-13-Q02","lv":"N2","k":"문장 배열","s":"＿＿ ＿＿ ★ ＿＿がない。","ops":["たどりよう","話《はなし》の展開《てんかい》を","前半《ぜんはん》が欠《か》けていて、","肝心《かんじん》の"],"a":1,"f":"肝心《かんじん》の前半《ぜんはん》が欠《か》けていて、話《はなし》の展開《てんかい》をたどりようがない。","t":"정작 앞부분이 빠져 있어 이야기의 전개를 따라갈 방법이 없다.","y":"肝心の → 前半が欠けていて、 → 話の展開を → たどりよう. 실행에 필요한 수단이나 단서가 없어요.","r":["4번째, 「話の展開を」 다음에 온다.","","2번째, 「肝心の」 다음, 「話の展開を」 앞에 온다.","1번째, 「前半が欠けていて、」 앞에 온다."],"pg":380},"N2-13-Q03":{"id":"N2-13-Q03","lv":"N2","k":"문맥 연습","s":"収蔵《しゅうぞう》庫《こ》には、展示《てんじ》室《しつ》に一《いち》度《ど》には並《なら》べ（　）ほどの陶器《とうき》がある。 そのため「今週《こんしゅう》すべて見《み》せてほしい」というご要望《ようぼう》には応《おう》じかねます。","ops":["かねます","がたい","ようがない","きれない"],"a":3,"f":"収蔵《しゅうぞう》庫《こ》には、展示《てんじ》室《しつ》に一《いち》度《ど》には並《なら》べきれないほどの陶器《とうき》がある。 そのため「今週《こんしゅう》すべて見《み》せてほしい」というご要望《ようぼう》には応《おう》じかねます。","t":"수장고에는 전시실에 한 번에 다 진열할 수 없을 만큼 도자기가 많다. 그래서 “이번 주에 모두 보여 달라”는 요청에는 응하기 어렵습니다.","y":"동사 ます형 어간 뒤 · 남은 양이 감당할 수 있는 정도를 넘어서요.","r":["입장상 하기 어려움. 문의나 요구를 그대로 받아들이기 어렵다는 정중한 대응이에요.","심정·판단상 어려움. 믿기·용서하기·잊기처럼 마음이나 판단에 관련된 동작에 잘 붙어요.","할 방법이 전혀 없음. 실행에 필요한 수단이나 단서가 없어요.",""],"pg":380},"N2-14-Q01":{"id":"N2-14-Q01","lv":"N2","k":"문형 선택","s":"湿気《しっけ》により表面《ひょうめん》の文字《もじ》が消《き》える（　）ので、乾《かわ》いた箱《ばこ》で保管《ほかん》してください。","ops":["おそれがある","得《え》ない","かねない","得《う》る"],"a":0,"f":"湿気《しっけ》により表面《ひょうめん》の文字《もじ》が消《き》えるおそれがあるので、乾《かわ》いた箱《ばこ》で保管《ほかん》してください。","t":"습기로 표면의 글자가 지워질 우려가 있으니 마른 상자에 보관하세요.","y":"보통형·명사＋の 뒤 · 공지·예보에서 좋지 않은 상황이 발생할 위험을 객관적으로 서술해요.","r":["","도저히 성립할 수 없음. 그런 사태를 논리적·상식적으로 불가능하다고 봐요. えない라고 읽어요.","우려스러운 결과도 가능. 그대로 두면 바람직하지 않은 결과가 생길 수 있다는 경고예요.","실제로 성립할 수 있음. 능력보다 가능한 상황·경로를 따져요. 여기서는 うる라고 읽어요."],"pg":381},"N2-14-Q02":{"id":"N2-14-Q02","lv":"N2","k":"문장 배열","s":"＿＿ ＿＿ ★ ＿＿得《え》ない。","ops":["本人《ほんにん》しか","初《はつ》対面《たいめん》の人《ひと》が読《よ》めたとは","想像《そうぞう》し","知《し》らない暗号《あんごう》を、"],"a":1,"f":"本人《ほんにん》しか知《し》らない暗号《あんごう》を、初《はつ》対面《たいめん》の人《ひと》が読《よ》めたとは想像《そうぞう》し得《え》ない。","t":"본인만 아는 암호를 처음 만난 사람이 읽었다는 것은 상상할 수 없다.","y":"本人しか → 知らない暗号を、 → 初対面の人が読めたとは → 想像し. 그런 사태를 논리적·상식적으로 불가능하다고 봐요. えない라고 읽어요.","r":["1번째, 「知らない暗号を、」 앞에 온다.","","4번째, 「初対面の人が読めたとは」 다음에 온다.","2번째, 「本人しか」 다음, 「初対面の人が読めたとは」 앞에 온다."],"pg":381},"N2-14-Q03":{"id":"N2-14-Q03","lv":"N2","k":"문맥 연습","s":"一《いち》枚《まい》の花《はな》びらも、発掘《はっくつ》現場《げんば》では季節《きせつ》を示《しめ》す資料《しりょう》になり（　）。 ただし、出所《しゅっしょ》の分《わ》からない花《はな》びらだけでは決定《けってい》的《てき》な根拠《こんきょ》とはなり得《え》ない。","ops":["かねない","おそれがある","得《え》ない","得《う》る"],"a":3,"f":"一《いち》枚《まい》の花《はな》びらも、発掘《はっくつ》現場《げんば》では季節《きせつ》を示《しめ》す資料《しりょう》になり得《う》る。 ただし、出所《しゅっしょ》の分《わ》からない花《はな》びらだけでは決定《けってい》的《てき》な根拠《こんきょ》とはなり得《え》ない。","t":"꽃잎 한 장도 발굴 현장에서는 계절을 알려 주는 자료가 될 수 있다. 다만 출처를 모르는 꽃잎만으로는 결정적인 근거가 될 수 없다.","y":"동사 ます형 어간 뒤 · 능력보다 가능한 상황·경로를 따져요. 여기서는 うる라고 읽어요.","r":["우려스러운 결과도 가능. 그대로 두면 바람직하지 않은 결과가 생길 수 있다는 경고예요.","위험이 있다는 공식적 경고. 공지·예보에서 좋지 않은 상황이 발생할 위험을 객관적으로 서술해요.","도저히 성립할 수 없음. 그런 사태를 논리적·상식적으로 불가능하다고 봐요. えない라고 읽어요.",""],"pg":381},"N2-15-Q01":{"id":"N2-15-Q01","lv":"N2","k":"문형 선택","s":"バスの運行《うんこう》は明日《あす》までない。この峠《とうげ》を越《こ》えるには歩《ある》く（　）。","ops":["ざるを得《え》ない","ずにはいられない","ずに済《す》む","しかない"],"a":3,"f":"バスの運行《うんこう》は明日《あす》までない。この峠《とうげ》を越《こ》えるには歩《ある》くしかない。","t":"버스는 내일까지 운행하지 않는다. 이 고개를 넘으려면 걸어갈 수밖에 없다.","y":"동사 기본형 뒤 · 해결책으로 고려할 수 있는 행동이 하나뿐이에요.","r":["원치 않아도 해야 함. 다른 현실적인 선택이 없어 행동을 받아들여요.","충동을 억누르지 못함. 감정 때문에 저절로 행동하게 돼요.","하지 않고도 해결됨. 처리 과정에서 예상한 수고나 비용을 피할 수 있어요.",""],"pg":382},"N2-15-Q02":{"id":"N2-15-Q02","lv":"N2","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿を得《え》ない。","ops":["延《の》ばさざる","最後《さいご》の","船《ふね》も欠航《けっこう》になり、","島《しま》での滞在《たいざい》を"],"a":2,"f":"最後《さいご》の船《ふね》も欠航《けっこう》になり、島《しま》での滞在《たいざい》を延《の》ばさざるを得《え》ない。","t":"마지막 배마저 결항되어 섬에서의 체류를 연장할 수밖에 없다.","y":"最後の → 船も欠航になり、 → 島での滞在を → 延ばさざる. 다른 현실적인 선택이 없어 행동을 받아들여요.","r":["4번째, 「島での滞在を」 다음에 온다.","1번째, 「船も欠航になり、」 앞에 온다.","","3번째, 「船も欠航になり、」 다음, 「延ばさざる」 앞에 온다."],"pg":382},"N2-15-Q03":{"id":"N2-15-Q03","lv":"N2","k":"문맥 연습","s":"帰《かえ》りの電車《でんしゃ》が終《お》わった。荷物《にもつ》の多《おお》い私《わたくし》たちはタクシーを呼《よ》ぶ（　）。 幸《さいわ》い同《おな》じ方面《ほうめん》の客《きゃく》と乗《の》り合《あ》わせれば、料金《りょうきん》を全額《ぜんがく》負担《ふたん》せずに済《す》む。","ops":["ずにはいられない","しかない","ざるを得《え》ない","ずに済《す》む"],"a":1,"f":"帰《かえ》りの電車《でんしゃ》が終《お》わった。荷物《にもつ》の多《おお》い私《わたくし》たちはタクシーを呼《よ》ぶしかない。 幸《さいわ》い同《おな》じ方面《ほうめん》の客《きゃく》と乗《の》り合《あ》わせれば、料金《りょうきん》を全額《ぜんがく》負担《ふたん》せずに済《す》む。","t":"돌아가는 전철이 끊겼다. 짐이 많은 우리는 택시를 부를 수밖에 없다. 다행히 같은 방향의 승객과 합승하면 요금을 전부 부담하지 않아도 된다.","y":"동사 기본형 뒤 · 해결책으로 고려할 수 있는 행동이 하나뿐이에요.","r":["충동을 억누르지 못함. 감정 때문에 저절로 행동하게 돼요.","","원치 않아도 해야 함. 다른 현실적인 선택이 없어 행동을 받아들여요.","하지 않고도 해결됨. 처리 과정에서 예상한 수고나 비용을 피할 수 있어요."],"pg":382},"N2-16-Q01":{"id":"N2-16-Q01","lv":"N2","k":"문형 선택","s":"予算《よさん》を節約《せつやく》したいからといって、必要《ひつよう》な安全《あんぜん》対策《たいさく》を省《はぶ》く（　）。","ops":["ものだ","まい","べきではない","ことだ"],"a":2,"f":"予算《よさん》を節約《せつやく》したいからといって、必要《ひつよう》な安全《あんぜん》対策《たいさく》を省《はぶ》くべきではない。","t":"예산을 아끼고 싶다고 해서 필요한 안전 조치를 생략해서는 안 된다.","y":"동사 기본형 뒤 · 윤리나 판단 기준에 비추어 어떤 행동을 해서는 안 된다고 말해요.","r":["흔히 그러한 법. 개별 사례를 넘어 사람이나 사물의 통상적 성질을 말해요.","다시는 하지 않겠다는 결심. 자신의 의지로 행동을 피하겠다는 다짐이에요.","","구체적인 조언. 상대가 목표에 도달하기 위해 취할 행동을 일러 줘요."],"pg":383},"N2-16-Q02":{"id":"N2-16-Q02","lv":"N2","k":"문장 배열","s":"★ ＿＿ ＿＿ ＿＿ことだ。","ops":["線《せん》を","しっかり押《お》さえる","まっすぐ引《ひ》きたいなら、","定規《じょうぎ》の中心《ちゅうしん》を"],"a":0,"f":"線《せん》をまっすぐ引《ひ》きたいなら、定規《じょうぎ》の中心《ちゅうしん》をしっかり押《お》さえることだ。","t":"선을 똑바로 긋고 싶다면 자의 가운데를 단단히 누르는 게 좋다.","y":"線を → まっすぐ引きたいなら、 → 定規の中心を → しっかり押さえる. 상대가 목표에 도달하기 위해 취할 행동을 일러 줘요.","r":["","4번째, 「定規の中心を」 다음에 온다.","2번째, 「線を」 다음, 「定規の中心を」 앞에 온다.","3번째, 「まっすぐ引きたいなら、」 다음, 「しっかり押さえる」 앞에 온다."],"pg":383},"N2-16-Q03":{"id":"N2-16-Q03","lv":"N2","k":"문맥 연습","s":"失敗《しっぱい》を繰《く》り返《かえ》したくなければ、その場《ば》で原因《げんいん》を書《か》き留《と》めることだ。 その助言《じょげん》を聞《き》いて決《き》めた。私《わたくし》は今日《きょう》の誤《あやま》りを曖昧《あいまい》なままにす（　）。","ops":["ものだ","まい","ことだ","べきではない"],"a":1,"f":"失敗《しっぱい》を繰《く》り返《かえ》したくなければ、その場《ば》で原因《げんいん》を書《か》き留《と》めることだ。 その助言《じょげん》を聞《き》いて決《き》めた。私《わたくし》は今日《きょう》の誤《あやま》りを曖昧《あいまい》なままにすまい。","t":"실수를 되풀이하고 싶지 않다면 그 자리에서 원인을 적어 두는 게 좋다. 그 조언을 듣고 결심했다. 나는 오늘의 실수를 어물쩍 넘기지 않겠다.","y":"주로 동사 기본형 뒤 · 자신의 의지로 행동을 피하겠다는 다짐이에요.","r":["흔히 그러한 법. 개별 사례를 넘어 사람이나 사물의 통상적 성질을 말해요.","","구체적인 조언. 상대가 목표에 도달하기 위해 취할 행동을 일러 줘요.","도리상 삼가야 함. 윤리나 판단 기준에 비추어 어떤 행동을 해서는 안 된다고 말해요."],"pg":383},"N2-17-Q01":{"id":"N2-17-Q01","lv":"N2","k":"문형 선택","s":"二十《にじゅう》年《ねん》前《まえ》と今《いま》の川《かわ》の写真《しゃしん》を並《なら》べると、考《かんが》えさせられる（　）。","ops":["に越《こ》したことはない","ことに","ものがある","だけのことはある"],"a":2,"f":"二十《にじゅう》年《ねん》前《まえ》と今《いま》の川《かわ》の写真《しゃしん》を並《なら》べると、考《かんが》えさせられるものがある。","t":"20년 전과 지금의 강 사진을 나란히 보면 생각하게 하는 바가 있다.","y":"동사·형용사의 명사 수식 형태 뒤 · 사람이나 작품에 강한 인상이나 평가할 만한 성질이 있음을 말해요.","r":["가능하다면 그렇게 하는 편이 가장 좋다고 평가합니다. 가능하면 그 편이 좋음. 필수 조건은 아니지만 선택할 수 있다면 더 좋다고 권해요.","뒤 사실에 대한 화자의 감정. 뒤에서 말할 상황이 놀랍거나 고맙다는 감정을 먼저 나타내요.","","들이거나 인정받은 만큼 값어치가 있음. 실제 경험에서 수고나 평판의 가치를 인정해요."],"pg":384},"N2-17-Q02":{"id":"N2-17-Q02","lv":"N2","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿ものがある。","ops":["勇気《ゆうき》づける","選手《せんしゅ》の","復帰《ふっき》までを追《お》った記録《きろく》には、","見《み》る人《ひと》を"],"a":2,"f":"選手《せんしゅ》の復帰《ふっき》までを追《お》った記録《きろく》には、見《み》る人《ひと》を勇気《ゆうき》づけるものがある。","t":"선수의 복귀 과정을 담은 기록에는 보는 사람에게 용기를 주는 면이 있다.","y":"選手の → 復帰までを追った記録には、 → 見る人を → 勇気づける. 사람이나 작품에 강한 인상이나 평가할 만한 성질이 있음을 말해요.","r":["4번째, 「見る人を」 다음에 온다.","1번째, 「復帰までを追った記録には、」 앞에 온다.","","3번째, 「復帰までを追った記録には、」 다음, 「勇気づける」 앞에 온다."],"pg":384},"N2-17-Q03":{"id":"N2-17-Q03","lv":"N2","k":"문맥 연습","s":"残念《ざんねん》な（　）、古《ふる》い桜《さくら》は今年《ことし》が最後《さいご》の公開《こうかい》だという。 長年《ながねん》町《まち》を見守《みまも》ってきた大木《たいぼく》の姿《すがた》には、心《こころ》に迫《せま》るものがある。","ops":["ことに","ものがある","に越《こ》したことはない","だけのことはある"],"a":0,"f":"残念《ざんねん》なことに、古《ふる》い桜《さくら》は今年《ことし》が最後《さいご》の公開《こうかい》だという。 長年《ながねん》町《まち》を見守《みまも》ってきた大木《たいぼく》の姿《すがた》には、心《こころ》に迫《せま》るものがある。","t":"유감스럽게도 오래된 벚나무는 올해가 마지막 공개라고 한다. 오랫동안 마을을 지켜 온 큰 나무의 모습에는 가슴에 와닿는 바가 있다.","y":"감정을 담은 형용사·동사 た형 뒤 · 뒤에서 말할 상황이 놀랍거나 고맙다는 감정을 먼저 나타내요.","r":["","느끼게 하는 면이 있음. 사람이나 작품에 강한 인상이나 평가할 만한 성질이 있음을 말해요.","가능하다면 그렇게 하는 편이 가장 좋다고 평가합니다. 가능하면 그 편이 좋음. 필수 조건은 아니지만 선택할 수 있다면 더 좋다고 권해요.","들이거나 인정받은 만큼 값어치가 있음. 실제 경험에서 수고나 평판의 가치를 인정해요."],"pg":384},"N2-18-Q01":{"id":"N2-18-Q01","lv":"N2","k":"문형 선택","s":"主催者《しゅさいしゃ》は途中《とちゅう》で帰《かえ》った観客《かんきゃく》（　）、払《はら》い戻《もど》しの案内《あんない》を送《おく》った。","ops":["に対《たい》して","から見《み》ると","にしては","に比《くら》べて"],"a":0,"f":"主催者《しゅさいしゃ》は途中《とちゅう》で帰《かえ》った観客《かんきゃく》に対《たい》して、払《はら》い戻《もど》しの案内《あんない》を送《おく》った。","t":"주최자는 도중에 돌아간 관객들에게 환불 안내를 보냈다.","y":"사람·집단·사안 명사 뒤 · 요구·답변·사과 등을 누구에게 하는지 밝혀요.","r":["","학습 문형의 기본 쓰임은 ‘관찰자의 관점’입니다. 관찰자의 관점. 누구 눈으로 판단했는지를 밝혀요.","예상 기준과 다름. 그 조건이라면 보통 예상할 수준과 실제를 비교해요.","다른 대상과 비교. 수치나 특징을 비교할 기준을 세워요."],"pg":385},"N2-18-Q02":{"id":"N2-18-Q02","lv":"N2","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★そろっている。","ops":["一人《ひとり》で縫《ぬ》ったにしては、","縫《ぬ》い目《め》が","初《はじ》めて","この袋《ふくろ》は"],"a":1,"f":"初《はじ》めて一人《ひとり》で縫《ぬ》ったにしては、この袋《ふくろ》は縫《ぬ》い目《め》がそろっている。","t":"처음 혼자 바느질한 것치고는 이 주머니는 땀 간격이 고르다.","y":"初めて → 一人で縫ったにしては、 → この袋は → 縫い目が. 그 조건이라면 보통 예상할 수준과 실제를 비교해요.","r":["2번째, 「初めて」 다음, 「この袋は」 앞에 온다.","","1번째, 「一人で縫ったにしては、」 앞에 온다.","3번째, 「一人で縫ったにしては、」 다음, 「縫い目が」 앞에 온다."],"pg":385},"N2-18-Q03":{"id":"N2-18-Q03","lv":"N2","k":"문맥 연습","s":"初《はじ》めて来《き》た客《きゃく》から見《み》ると、似《に》たのれんが続《つづ》く通《とお》りは分《わ》かりにくい。 そこで店《みせ》の人《ひと》は観光《かんこう》客《きゃく》（　）、各店《かくてん》の絵《え》を載《の》せた地図《ちず》を渡《わた》すようにした。","ops":["に対《たい》して","から見《み》ると","に比《くら》べて","にしては"],"a":0,"f":"初《はじ》めて来《き》た客《きゃく》から見《み》ると、似《に》たのれんが続《つづ》く通《とお》りは分《わ》かりにくい。 そこで店《みせ》の人《ひと》は観光《かんこう》客《きゃく》に対《たい》して、各店《かくてん》の絵《え》を載《の》せた地図《ちず》を渡《わた》すようにした。","t":"처음 온 손님 입장에서는 비슷한 가게 휘장이 이어지는 거리가 헷갈린다. 그래서 가게 사람들은 관광객들에게 각 가게의 그림이 담긴 지도를 건네기로 했다.","y":"사람·집단·사안 명사 뒤 · 요구·답변·사과 등을 누구에게 하는지 밝혀요.","r":["","학습 문형의 기본 쓰임은 ‘관찰자의 관점’입니다. 관찰자의 관점. 누구 눈으로 판단했는지를 밝혀요.","다른 대상과 비교. 수치나 특징을 비교할 기준을 세워요.","예상 기준과 다름. 그 조건이라면 보통 예상할 수준과 실제를 비교해요."],"pg":385},"N2-19-Q01":{"id":"N2-19-Q01","lv":"N2","k":"문형 선택","s":"再演《さいえん》を望《のぞ》む声《こえ》（　）、劇団《げきだん》は秋《あき》にもう一《いち》度《ど》同《おな》じ演目《えんもく》を上演《じょうえん》する。","ops":["に応《こた》えて","に従《したが》って","に合《あ》わせて","に見合《みあ》う"],"a":0,"f":"再演《さいえん》を望《のぞ》む声《こえ》に応《こた》えて、劇団《げきだん》は秋《あき》にもう一《いち》度《ど》同《おな》じ演目《えんもく》を上演《じょうえん》する。","t":"재공연을 바라는 목소리에 부응해 극단은 가을에 같은 작품을 다시 올린다.","y":"요구·기대·성원 명사 뒤 · 누군가의 희망이나 기대를 받아 실제로 행동해요.","r":["","정한 절차를 따름. 정해진 명령·지침·순서를 지켜 행동해요.","기준에 맞추어 조절. 한쪽을 다른 쪽의 속도·높이·일정에 맞게 바꿔요.","가치나 정도가 걸맞음. 투입한 비용이나 책임과 비례해 알맞은 수준인지 판단해요."],"pg":386},"N2-19-Q02":{"id":"N2-19-Q02","lv":"N2","k":"문장 배열","s":"＿＿ ＿＿ ★ ＿＿出《で》た。","ops":["郵便《ゆうびん》船《せん》の","強《つよ》い願《ねが》いに応《こた》えて、","島民《とうみん》の","臨時《りんじ》便《びん》が"],"a":0,"f":"島民《とうみん》の強《つよ》い願《ねが》いに応《こた》えて、郵便《ゆうびん》船《せん》の臨時《りんじ》便《びん》が出《で》た。","t":"섬 주민들의 간절한 바람에 부응해 우편선 임시편이 운항했다.","y":"島民の → 強い願いに応えて、 → 郵便船の → 臨時便が. 누군가의 희망이나 기대를 받아 실제로 행동해요.","r":["","2번째, 「島民の」 다음, 「郵便船の」 앞에 온다.","1번째, 「強い願いに応えて、」 앞에 온다.","4번째, 「郵便船の」 다음에 온다."],"pg":386},"N2-19-Q03":{"id":"N2-19-Q03","lv":"N2","k":"문맥 연습","s":"工房《こうぼう》では認定《にんてい》基準《きじゅん》（　）、完成《かんせい》品《ひん》を一《いち》点《てん》ずつ検査《けんさ》している。 買《か》い手《て》がその価格《かかく》に見合《みあ》う品質《ひんしつ》を求《もと》めているからだ。","ops":["に合《あ》わせて","に見合《みあ》う","に従《したが》って","に応《こた》えて"],"a":2,"f":"工房《こうぼう》では認定《にんてい》基準《きじゅん》に従《したが》って、完成《かんせい》品《ひん》を一《いち》点《てん》ずつ検査《けんさ》している。 買《か》い手《て》がその価格《かかく》に見合《みあ》う品質《ひんしつ》を求《もと》めているからだ。","t":"공방에서는 인증 기준에 따라 완성품을 하나씩 검사하고 있다. 구매자가 그 가격에 걸맞은 품질을 요구하기 때문이다.","y":"지시·규칙·절차 명사 뒤 · 정해진 명령·지침·순서를 지켜 행동해요.","r":["기준에 맞추어 조절. 한쪽을 다른 쪽의 속도·높이·일정에 맞게 바꿔요.","가치나 정도가 걸맞음. 투입한 비용이나 책임과 비례해 알맞은 수준인지 판단해요.","","바람에 부응해 행동. 누군가의 희망이나 기대를 받아 실제로 행동해요."],"pg":386},"N2-20-Q01":{"id":"N2-20-Q01","lv":"N2","k":"문형 선택","s":"作品《さくひん》は色彩《しきさい》が鮮《あざ》やかだという点《てん》（　）、題材《だいざい》の選《えら》び方《かた》でも評価《ひょうか》された。","ops":["をはじめ","にわたって","に至《いた》るまで","のみならず"],"a":3,"f":"作品《さくひん》は色彩《しきさい》が鮮《あざ》やかだという点《てん》のみならず、題材《だいざい》の選《えら》び方《かた》でも評価《ひょうか》された。","t":"작품은 색채가 선명하다는 점뿐 아니라 소재를 고르는 방식에서도 좋은 평가를 받았다.","y":"명사·보통형 뒤 · 앞 항목에 다른 범위의 항목이나 사실을 덧붙이는 격식체예요.","r":["대표 사례를 먼저 들어 뒤에 더 넓은 범위를 제시합니다. 대표를 먼저 예로 듦. 대표 한 가지를 먼저 들고 같은 부류의 다른 사례를 이어요.","시간·공간·범위의 지속이나 분포를 나타냅니다. 전 범위에 걸쳐. 여러 부분을 아우르는 기간·공간·횟수의 넓이를 강조해요.","끝의 세부 항목까지. ～から와 자주 호응해 범위가 예상보다 넓음을 밝혀요.",""],"pg":387},"N2-20-Q02":{"id":"N2-20-Q02","lv":"N2","k":"문장 배열","s":"＿＿ ＿＿ ★ ＿＿払《はら》った。","ops":["茶《ちゃ》の","湯《ゆ》の温度《おんど》にも","注意《ちゅうい》を","香《かお》りのみならず、"],"a":1,"f":"茶《ちゃ》の香《かお》りのみならず、湯《ゆ》の温度《おんど》にも注意《ちゅうい》を払《はら》った。","t":"차의 향뿐 아니라 물의 온도에도 주의를 기울였다.","y":"茶の → 香りのみならず、 → 湯の温度にも → 注意を. 앞 항목에 다른 범위의 항목이나 사실을 덧붙이는 격식체예요.","r":["1번째, 「香りのみならず、」 앞에 온다.","","4번째, 「湯の温度にも」 다음에 온다.","2번째, 「茶の」 다음, 「湯の温度にも」 앞에 온다."],"pg":387},"N2-20-Q03":{"id":"N2-20-Q03","lv":"N2","k":"문맥 연습","s":"保存《ほぞん》された日記《にっき》には、航路《こうろ》から船《ふね》の食事《しょくじ》（　）記録《きろく》されている。 航海《こうかい》史《し》の研究《けんきゅう》者《しゃ》のみならず、食《しょく》文化《ぶんか》を調《しら》べる人《ひと》にも貴重《きちょう》な資料《しりょう》だ。","ops":["にわたって","のみならず","に至《いた》るまで","をはじめ"],"a":2,"f":"保存《ほぞん》された日記《にっき》には、航路《こうろ》から船《ふね》の食事《しょくじ》に至《いた》るまで記録《きろく》されている。 航海《こうかい》史《し》の研究《けんきゅう》者《しゃ》のみならず、食《しょく》文化《ぶんか》を調《しら》べる人《ひと》にも貴重《きちょう》な資料《しりょう》だ。","t":"보존된 일기에는 항로부터 배에서 먹은 식사까지 기록되어 있다. 항해사를 연구하는 사람뿐 아니라 식문화를 조사하는 사람에게도 귀중한 자료다.","y":"열거의 마지막 대상 뒤 · ～から와 자주 호응해 범위가 예상보다 넓음을 밝혀요.","r":["시간·공간·범위의 지속이나 분포를 나타냅니다. 전 범위에 걸쳐. 여러 부분을 아우르는 기간·공간·횟수의 넓이를 강조해요.","그뿐 아니라 추가. 앞 항목에 다른 범위의 항목이나 사실을 덧붙이는 격식체예요.","","대표 사례를 먼저 들어 뒤에 더 넓은 범위를 제시합니다. 대표를 먼저 예로 듦. 대표 한 가지를 먼저 들고 같은 부류의 다른 사례를 이어요."],"pg":387},"N2-21-Q01":{"id":"N2-21-Q01","lv":"N2","k":"문형 선택","s":"初《はじ》めての受賞《じゅしょう》で、うれしい（　）恥《は》ずかしいやら、顔《かお》を上《あ》げられなかった。","ops":["なり","といった","やら","だの"],"a":2,"f":"初《はじ》めての受賞《じゅしょう》で、うれしいやら恥《は》ずかしいやら、顔《かお》を上《あ》げられなかった。","t":"첫 수상이라 기쁘기도 하고 부끄럽기도 해서 고개를 들 수 없었다.","y":"명사·동사 기본형·い형용사 뒤 · ～やら～やら는 일이나 감정 여럿을 정리하기 힘든 느낌으로 늘어놓아요.","r":["가능한 선택지 예시. ～なり～なり는 화자가 든 예 중 적절한 방법을 자유롭게 고르라는 뜻이에요.","한 부류의 예를 묶음. 여러 예를 앞에 들고 뒤의 명사로 그 부류를 정리해요.","","불평 섞인 인용 열거. ～だの～だのと는 누군가 늘어놓은 말이나 구실을 비판적으로 옮길 때가 많아요."],"pg":388},"N2-21-Q02":{"id":"N2-21-Q02","lv":"N2","k":"문장 배열","s":"漁《りょう》の＿＿ ＿＿ ★ ＿＿。","ops":["仕事《しごと》の知識《ちしき》を","聞《き》き取《と》った","網《あみ》の種類《しゅるい》といった","時期《じき》や"],"a":0,"f":"漁《りょう》の時期《じき》や網《あみ》の種類《しゅるい》といった仕事《しごと》の知識《ちしき》を聞《き》き取《と》った。","t":"조업 시기나 그물 종류 같은 일에 관한 지식을 듣고 기록했다.","y":"時期や → 網の種類といった → 仕事の知識を → 聞き取った. 여러 예를 앞에 들고 뒤의 명사로 그 부류를 정리해요.","r":["","4번째, 「仕事の知識を」 다음에 온다.","2번째, 「時期や」 다음, 「仕事の知識を」 앞에 온다.","1번째, 「網の種類といった」 앞에 온다."],"pg":388},"N2-21-Q03":{"id":"N2-21-Q03","lv":"N2","k":"문맥 연습","s":"修理《しゅうり》を頼《たの》んだ客《きゃく》は、音《おと》がうるさい（　）振動《しんどう》が大《おお》きいだのと不満《ふまん》を並《なら》べた。 職人《しょくにん》は音量《おんりょう》や揺《ゆ》れ幅《はば》といった測定《そくてい》できる点《てん》から確《たし》かめることにした。","ops":["といった","やら","だの","なり"],"a":2,"f":"修理《しゅうり》を頼《たの》んだ客《きゃく》は、音《おと》がうるさいだの振動《しんどう》が大《おお》きいだのと不満《ふまん》を並《なら》べた。 職人《しょくにん》は音量《おんりょう》や揺《ゆ》れ幅《はば》といった測定《そくてい》できる点《てん》から確《たし》かめることにした。","t":"수리를 맡긴 손님은 소리가 시끄럽다느니 진동이 크다느니 불만을 늘어놓았다. 장인은 음량이나 진동 폭 같이 측정할 수 있는 점부터 확인하기로 했다.","y":"명사·보통형 뒤 · ～だの～だのと는 누군가 늘어놓은 말이나 구실을 비판적으로 옮길 때가 많아요.","r":["한 부류의 예를 묶음. 여러 예를 앞에 들고 뒤의 명사로 그 부류를 정리해요.","여러 일이 뒤섞임. ～やら～やら는 일이나 감정 여럿을 정리하기 힘든 느낌으로 늘어놓아요.","","가능한 선택지 예시. ～なり～なり는 화자가 든 예 중 적절한 방법을 자유롭게 고르라는 뜻이에요."],"pg":388},"N2-22-Q01":{"id":"N2-22-Q01","lv":"N2","k":"문형 선택","s":"この地図《ちず》の点《てん》は大《おお》まかな目安《めやす》（　）。境界《きょうかい》線《せん》を表《あらわ》すものではない。","ops":["どころではない","にすぎない","に限《かぎ》る","にほかならない"],"a":1,"f":"この地図《ちず》の点《てん》は大《おお》まかな目安《めやす》にすぎない。境界《きょうかい》線《せん》を表《あらわ》すものではない。","t":"이 지도의 점은 대략적인 기준에 지나지 않는다. 경계선을 나타내는 것은 아니다.","y":"명사·보통형 뒤 · 겉보기보다 지위·수량·의의가 작다고 한계를 지어요.","r":["그럴 여유가 전혀 없음. 다른 사정이 심각해 앞 행동을 할 수 없어요.","","이 방법이 제일 좋음. 여러 대안 가운데 화자가 가장 좋다고 생각하는 것을 추천해요.","바로 그것임을 단정. 본질이나 원인을 다른 무엇도 아닌 바로 앞말로 규정해요."],"pg":389},"N2-22-Q02":{"id":"N2-22-Q02","lv":"N2","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿にほかならない。","ops":["工夫《くふう》を毎日《まいにち》重《かさ》ねることが、","そのもの","この工房《こうぼう》の強《つよ》さ","小《ちい》さな"],"a":0,"f":"小《ちい》さな工夫《くふう》を毎日《まいにち》重《かさ》ねることが、この工房《こうぼう》の強《つよ》さそのものにほかならない。","t":"작은 개선을 매일 쌓아 가는 것이 바로 이 공방의 힘 그 자체다.","y":"小さな → 工夫を毎日重ねることが、 → この工房の強さ → そのもの. 본질이나 원인을 다른 무엇도 아닌 바로 앞말로 규정해요.","r":["","4번째, 「この工房の強さ」 다음에 온다.","3번째, 「工夫を毎日重ねることが、」 다음, 「そのもの」 앞에 온다.","1번째, 「工夫を毎日重ねることが、」 앞에 온다."],"pg":389},"N2-22-Q03":{"id":"N2-22-Q03","lv":"N2","k":"문맥 연습","s":"町《まち》では水道《すいどう》が止《と》まり、花壇《かだん》の水《みず》やり（　）。 それでも苗《なえ》が枯《か》れずにすんだのは、皆《みな》が雨水《あまみず》を分《わ》け合《あ》った結果《けっか》にほかならない。","ops":["にすぎない","にほかならない","どころではない","に限《かぎ》る"],"a":2,"f":"町《まち》では水道《すいどう》が止《と》まり、花壇《かだん》の水《みず》やりどころではない。 それでも苗《なえ》が枯《か》れずにすんだのは、皆《みな》が雨水《あまみず》を分《わ》け合《あ》った結果《けっか》にほかならない。","t":"마을의 수도 공급이 끊겨 화단에 물을 줄 형편이 아니다. 그런데도 모종이 시들지 않은 것은 바로 모두가 빗물을 나눈 결과다.","y":"명사·동사 기본형 뒤 · 다른 사정이 심각해 앞 행동을 할 수 없어요.","r":["정도나 범위가 앞 내용에 지나지 않음을 나타냅니다. 그 정도에 불과함. 겉보기보다 지위·수량·의의가 작다고 한계를 지어요.","바로 그것임을 단정. 본질이나 원인을 다른 무엇도 아닌 바로 앞말로 규정해요.","","이 방법이 제일 좋음. 여러 대안 가운데 화자가 가장 좋다고 생각하는 것을 추천해요."],"pg":389},"N2-23-Q01":{"id":"N2-23-Q01","lv":"N2","k":"문형 선택","s":"この靴《くつ》を修理《しゅうり》に持《も》ち込《こ》む（　）、職人《しょくにん》は歩《ある》き方《かた》の変化《へんか》に気《き》づく。","ops":["おきに","に限《かぎ》って","たびに","につき"],"a":2,"f":"この靴《くつ》を修理《しゅうり》に持《も》ち込《こ》むたびに、職人《しょくにん》は歩《ある》き方《かた》の変化《へんか》に気《き》づく。","t":"이 신발을 수리하러 가져갈 때마다 장인은 걸음걸이가 변한 것을 알아챈다.","y":"동사 기본형·명사＋の 뒤 · 같은 사건이 일어날 때마다 뒤 결과가 반복돼요.","r":["일정 간격을 두고. 반복되는 시간이나 배치 사이의 간격을 밝혀요.","하필 그때. 평소와 달리 유독 그 경우에 뜻밖의 일이 일어남을 나타내요.","","한 단위당. 기준 수량 하나에 배정되는 비용이나 허용량을 말해요."],"pg":390},"N2-23-Q02":{"id":"N2-23-Q02","lv":"N2","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿ある。","ops":["配管《はいかん》には十《じゅう》メートルおきに、","地下《ちか》の","番号《ばんごう》が","点検《てんけん》用《よう》の"],"a":0,"f":"地下《ちか》の配管《はいかん》には十《じゅう》メートルおきに、点検《てんけん》用《よう》の番号《ばんごう》がある。","t":"지하 배관에는 10미터마다 점검용 번호가 있다.","y":"地下の → 配管には十メートルおきに、 → 点検用の → 番号が. 반복되는 시간이나 배치 사이의 간격을 밝혀요.","r":["","1번째, 「配管には十メートルおきに、」 앞에 온다.","4번째, 「点検用の」 다음에 온다.","3번째, 「配管には十メートルおきに、」 다음, 「番号が」 앞에 온다."],"pg":390},"N2-23-Q03":{"id":"N2-23-Q03","lv":"N2","k":"문맥 연습","s":"巡回《じゅんかい》車《しゃ》が山道《やまみち》を通《とお》る（　）、運転《うんてん》手《しゅ》は落石《らくせき》の有無《うむ》を確《たし》かめる。 特《とく》に急《きゅう》な場所《ばしょ》には百《ひゃく》メートルおきに、確認《かくにん》地点《ちてん》を示《しめ》す札《さつ》がある。","ops":["につき","に限《かぎ》って","たびに","おきに"],"a":2,"f":"巡回《じゅんかい》車《しゃ》が山道《やまみち》を通《とお》るたびに、運転《うんてん》手《しゅ》は落石《らくせき》の有無《うむ》を確《たし》かめる。 特《とく》に急《きゅう》な場所《ばしょ》には百《ひゃく》メートルおきに、確認《かくにん》地点《ちてん》を示《しめ》す札《さつ》がある。","t":"순찰차가 산길을 지날 때마다 운전자는 낙석이 있는지 확인한다. 특히 경사가 급한 곳에는 100미터 간격으로 확인 지점을 표시하는 표지판이 있다.","y":"동사 기본형·명사＋の 뒤 · 같은 사건이 일어날 때마다 뒤 결과가 반복돼요.","r":["한 단위당. 기준 수량 하나에 배정되는 비용이나 허용량을 말해요.","하필 그때. 평소와 달리 유독 그 경우에 뜻밖의 일이 일어남을 나타내요.","","일정 간격을 두고. 반복되는 시간이나 배치 사이의 간격을 밝혀요."],"pg":390},"N2-24-Q01":{"id":"N2-24-Q01","lv":"N2","k":"문형 선택","s":"畑《はたけ》を守《まも》った農家《のうか》の工夫《くふう》（　）、この野菜《やさい》の復活《ふっかつ》は説明《せつめい》できない。","ops":["を抜《ぬ》きにして","はさておき","を中心《ちゅうしん》に","を除《のぞ》いて"],"a":0,"f":"畑《はたけ》を守《まも》った農家《のうか》の工夫《くふう》を抜《ぬ》きにして、この野菜《やさい》の復活《ふっかつ》は説明《せつめい》できない。","t":"밭을 지킨 농가의 노력을 빼놓고는 이 채소의 부활을 설명할 수 없다.","y":"사람·요소를 나타내는 명사 뒤 · 뒤의 부정과 호응하면 그 요소가 논의에서 빠질 수 없음을 뜻해요.","r":["","논점 잠시 유보. 앞 화제는 일단 미루고 우선 말할 문제로 넘어가요.","핵심 축으로 삼음. 많은 참여자나 내용 중 무게가 실린 곳을 밝혀요.","앞 명사를 범위에서 제외하는 표현입니다. 명시적인 예외. 정해진 범위에서 특정 대상을 빼고 나머지에 적용해요."],"pg":391},"N2-24-Q02":{"id":"N2-24-Q02","lv":"N2","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★ている。","ops":["昔《むかし》の舟歌《ふなうた》が","海沿《うみぞ》いの","歌《うた》い継《つ》がれ","集落《しゅうらく》を中心《ちゅうしん》に、"],"a":2,"f":"海沿《うみぞ》いの集落《しゅうらく》を中心《ちゅうしん》に、昔《むかし》の舟歌《ふなうた》が歌《うた》い継《つ》がれている。","t":"바닷가 마을을 중심으로 옛 뱃노래가 전승되고 있다.","y":"海沿いの → 集落を中心に、 → 昔の舟歌が → 歌い継がれ. 많은 참여자나 내용 중 무게가 실린 곳을 밝혀요.","r":["3번째, 「集落を中心に、」 다음, 「歌い継がれ」 앞에 온다.","1번째, 「集落を中心に、」 앞에 온다.","","2번째, 「海沿いの」 다음, 「昔の舟歌が」 앞에 온다."],"pg":391},"N2-24-Q03":{"id":"N2-24-Q03","lv":"N2","k":"문맥 연습","s":"当時《とうじ》の橋《はし》は石橋《いしばし》一《ひと》つ（　）、すべて川《かわ》の増水《ぞうすい》で失《うしな》われた。 この水害《すいがい》を抜《ぬ》きにしては、村《むら》が高台《たかだい》に移《うつ》った理由《りゆう》を語《かた》れない。","ops":["はさておき","を抜《ぬ》きにして","を除《のぞ》いて","を中心《ちゅうしん》に"],"a":2,"f":"当時《とうじ》の橋《はし》は石橋《いしばし》一《ひと》つを除《のぞ》いて、すべて川《かわ》の増水《ぞうすい》で失《うしな》われた。 この水害《すいがい》を抜《ぬ》きにしては、村《むら》が高台《たかだい》に移《うつ》った理由《りゆう》を語《かた》れない。","t":"당시의 다리는 돌다리 하나를 제외하고 모두 강물이 불어나 유실되었다. 이 수해를 빼놓고는 마을이 고지대로 옮겨간 이유를 이야기할 수 없다.","y":"제외되는 항목을 나타내는 명사 뒤 · 정해진 범위에서 특정 대상을 빼고 나머지에 적용해요.","r":["논점 잠시 유보. 앞 화제는 일단 미루고 우선 말할 문제로 넘어가요.","요소를 뺀 상태. 뒤의 부정과 호응하면 그 요소가 논의에서 빠질 수 없음을 뜻해요.","","핵심 축으로 삼음. 많은 참여자나 내용 중 무게가 실린 곳을 밝혀요."],"pg":391},"N2-25-Q01":{"id":"N2-25-Q01","lv":"N2","k":"문형 선택","s":"経験《けいけん》豊《ゆた》かな船長《せんちょう》（　）、新人《しんじん》たちは潮《しお》の読《よ》み方《かた》を身《み》につけた。","ops":["のもとで","にとって","として","を代表《だいひょう》して"],"a":0,"f":"経験《けいけん》豊《ゆた》かな船長《せんちょう》のもとで、新人《しんじん》たちは潮《しお》の読《よ》み方《かた》を身《み》につけた。","t":"경험 많은 선장의 지도 아래 신입들은 물때를 읽는 법을 익혔다.","y":"지도자·체계 등을 나타내는 명사 뒤 · 누구의 가르침·감독 또는 어떤 조건 아래 이루어졌는지 밝혀요.","r":["","그 사람 입장에서는. 유익함·어려움 등 뒤 평가가 누구에게 해당하는지 밝혀요.","어떤 자격이나 용도로. 인물의 역할 또는 물건의 쓰임을 지정해요.","단체를 대신하여. 여럿의 뜻을 가지고 한 사람이 말하거나 행동해요."],"pg":392},"N2-25-Q02":{"id":"N2-25-Q02","lv":"N2","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿残《のこ》した。","ops":["多《おお》い一《いち》枚《まい》を、","見本《みほん》として","傷《きず》の","色合《いろあ》わせの"],"a":0,"f":"傷《きず》の多《おお》い一《いち》枚《まい》を、色合《いろあ》わせの見本《みほん》として残《のこ》した。","t":"흠집이 많은 한 장을 색을 맞추는 견본으로 남겼다.","y":"傷の → 多い一枚を、 → 色合わせの → 見本として. 인물의 역할 또는 물건의 쓰임을 지정해요.","r":["","4번째, 「色合わせの」 다음에 온다.","1번째, 「多い一枚を、」 앞에 온다.","3번째, 「多い一枚を、」 다음, 「見本として」 앞에 온다."],"pg":392},"N2-25-Q03":{"id":"N2-25-Q03","lv":"N2","k":"문맥 연습","s":"島《しま》の語《かた》り部《べ》（　）、若者《わかもの》が昔話《むかしばなし》の語《かた》り方《かた》を習《なら》っている。 来週《らいしゅう》はその若者《わかもの》たちを代表《だいひょう》して、一人《ひとり》が交流《こうりゅう》会《かい》で物語《ものがたり》を披露《ひろう》する。","ops":["のもとで","として","を代表《だいひょう》して","にとって"],"a":0,"f":"島《しま》の語《かた》り部《べ》のもとで、若者《わかもの》が昔話《むかしばなし》の語《かた》り方《かた》を習《なら》っている。 来週《らいしゅう》はその若者《わかもの》たちを代表《だいひょう》して、一人《ひとり》が交流《こうりゅう》会《かい》で物語《ものがたり》を披露《ひろう》する。","t":"섬 이야기꾼의 지도 아래 젊은이들이 옛이야기를 들려주는 법을 배우고 있다. 다음 주에는 그 젊은이들을 대표해 한 명이 교류회에서 이야기를 선보인다.","y":"지도자·체계 등을 나타내는 명사 뒤 · 누구의 가르침·감독 또는 어떤 조건 아래 이루어졌는지 밝혀요.","r":["","어떤 자격이나 용도로. 인물의 역할 또는 물건의 쓰임을 지정해요.","단체를 대신하여. 여럿의 뜻을 가지고 한 사람이 말하거나 행동해요.","그 사람 입장에서는. 유익함·어려움 등 뒤 평가가 누구에게 해당하는지 밝혀요."],"pg":392},"N2-26-Q01":{"id":"N2-26-Q01","lv":"N2","k":"문형 선택","s":"あの坂《さか》を重《おも》い荷車《にぐるま》で上《のぼ》るなんて、途中《とちゅう》で息《いき》が切《き》れる（　）。","ops":["とされている","ことは確《たし》かだ","とのことだ","に決《き》まっている"],"a":3,"f":"あの坂《さか》を重《おも》い荷車《にぐるま》で上《のぼ》るなんて、途中《とちゅう》で息《いき》が切《き》れるに決《き》まっている。","t":"그 비탈을 무거운 짐수레를 끌고 오르다니 중간에 숨이 찰 게 뻔하다.","y":"명사·보통형 뒤 · 화자가 그럴 것이 틀림없다고 강하게 판단하는 구어적 표현이에요.","r":["일반적으로 받아들여지는 견해. 학술적 견해·사회적으로 인정되는 설명을 거리를 두고 소개해요.","이 사실만큼은 분명함. 불확실한 부분이 있어도 최소한 확인된 사실을 가려내요.","상대로부터 들은 전언. 전달받은 안내나 말을 다소 격식을 갖춰 옮겨요.",""],"pg":393},"N2-26-Q02":{"id":"N2-26-Q02","lv":"N2","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿に決《き》まっている。","ops":["あの","負《ま》けず嫌《きら》いの妹《いもうと》なら、","挑《いど》む","次《つぎ》の大会《たいかい》にも"],"a":1,"f":"あの負《ま》けず嫌《きら》いの妹《いもうと》なら、次《つぎ》の大会《たいかい》にも挑《いど》むに決《き》まっている。","t":"저렇게 지기 싫어하는 여동생이라면 다음 대회에도 도전할 게 틀림없다.","y":"あの → 負けず嫌いの妹なら、 → 次の大会にも → 挑む. 화자가 그럴 것이 틀림없다고 강하게 판단하는 구어적 표현이에요.","r":["1번째, 「負けず嫌いの妹なら、」 앞에 온다.","","4번째, 「次の大会にも」 다음에 온다.","3번째, 「負けず嫌いの妹なら、」 다음, 「挑む」 앞에 온다."],"pg":393},"N2-26-Q03":{"id":"N2-26-Q03","lv":"N2","k":"문맥 연습","s":"案内《あんない》書《しょ》では、この岬《みさき》が町《まち》で最初《さいしょ》に朝日《あさひ》が見《み》える場所《ばしょ》（　）。 なら、晴《は》れを待《ま》ちわびた写真《しゃしん》家《か》たちが早起《はやお》きするに決《き》まっている。","ops":["ことは確《たし》かだ","に決《き》まっている","とされている","とのことだ"],"a":2,"f":"案内《あんない》書《しょ》では、この岬《みさき》が町《まち》で最初《さいしょ》に朝日《あさひ》が見《み》える場所《ばしょ》とされている。 なら、晴《は》れを待《ま》ちわびた写真《しゃしん》家《か》たちが早起《はやお》きするに決《き》まっている。","t":"안내서에서는 이 곶이 마을에서 가장 먼저 아침 해를 볼 수 있는 곳으로 여겨진다. 그렇다면 맑은 날을 손꼽아 기다린 사진가들이 일찍 일어날 게 뻔하다.","y":"명사·보통형 뒤 · 학술적 견해·사회적으로 인정되는 설명을 거리를 두고 소개해요.","r":["이 사실만큼은 분명함. 불확실한 부분이 있어도 최소한 확인된 사실을 가려내요.","화자의 강한 단정. 화자가 그럴 것이 틀림없다고 강하게 판단하는 구어적 표현이에요.","","상대로부터 들은 전언. 전달받은 안내나 말을 다소 격식을 갖춰 옮겨요."],"pg":393},"N2-27-Q01":{"id":"N2-27-Q01","lv":"N2","k":"문형 선택","s":"遠方《えんぽう》から完成《かんせい》の祝《いわ》いにお越《こ》し（　）、厚《あつ》くお礼《れい》申《もう》し上《あ》げます。","ops":["いただけますか","いたします","くださり","てもよろしいでしょうか"],"a":2,"f":"遠方《えんぽう》から完成《かんせい》の祝《いわ》いにお越《こ》しくださり、厚《あつ》くお礼《れい》申《もう》し上《あ》げます。","t":"먼 곳에서 완공을 축하하러 와 주셔서 깊이 감사드립니다.","y":"お＋동사 어간·ご＋행위 명사 뒤 · 상대가 해 준 행위를 높이고 뒤에 감사 인사를 이어요.","r":["상대의 행동을 정중하게 요청. 상대에게 해 주실 수 있는지 물으며 행동을 청해요.","화자가 겸손하게 행동을 알림. 상대를 위한 자기 측 행동을 낮춰 예고해요.","","자기 행동의 허락을 구함. 화자가 해도 되는지를 상대에게 매우 공손하게 물어요."],"pg":394},"N2-27-Q02":{"id":"N2-27-Q02","lv":"N2","k":"문장 배열","s":"★ ＿＿ ＿＿ ＿＿よろしいでしょうか。","ops":["出展《しゅってん》者として","個人《こじん》の名前《なまえ》で","ではなく、","寄付《きふ》しても"],"a":0,"f":"出展《しゅってん》者《しゃ》としてではなく、個人《こじん》の名前《なまえ》で寄付《きふ》してもよろしいでしょうか。","t":"출품자로서가 아니라 개인 명의로 기부해도 괜찮을까요?","y":"出展者として → ではなく、 → 個人の名前で → 寄付しても. 화자가 해도 되는지를 상대에게 매우 공손하게 물어요.","r":["","3번째, 「ではなく、」 다음, 「寄付しても」 앞에 온다.","2번째, 「出展者として」 다음, 「個人の名前で」 앞에 온다.","4번째, 「個人の名前で」 다음에 온다."],"pg":394},"N2-27-Q03":{"id":"N2-27-Q03","lv":"N2","k":"문맥 연습","s":"今《いま》ここで包《つつ》みを開《あ》けてもよろしいでしょうか。割《わ》れがないか見《み》たいのです。 はい。箱《ばこ》を押《お》さえますので、私《わたくし》もお手伝《てつだ》い（　）。","ops":["てもよろしいでしょうか","いただけますか","いたします","くださり"],"a":2,"f":"今《いま》ここで包《つつ》みを開《あ》けてもよろしいでしょうか。割《わ》れがないか見《み》たいのです。 はい。箱《ばこ》を押《お》さえますので、私《わたくし》もお手伝《てつだ》いいたします。","t":"지금 여기서 포장을 열어도 괜찮을까요? 깨진 곳이 없는지 보고 싶습니다. 네. 상자를 잡아 드릴 테니 저도 돕겠습니다.","y":"お＋동사 어간·ご＋행위 명사 또는 する동사 어간 뒤 · 상대를 위한 자기 측 행동을 낮춰 예고해요.","r":["자기 행동의 허락을 구함. 화자가 해도 되는지를 상대에게 매우 공손하게 물어요.","상대의 행동을 정중하게 요청. 상대에게 해 주실 수 있는지 물으며 행동을 청해요.","","상대가 해 준 일에 감사. 상대가 해 준 행위를 높이고 뒤에 감사 인사를 이어요."],"pg":394},"N2-28-Q01":{"id":"N2-28-Q01","lv":"N2","k":"문형 선택","s":"録音《ろくおん》に風《かぜ》の音《おと》が入《はい》ったので、ナレーションを吹《ふ》き込《こ》み（　）。","ops":["きった","かけた","通《とお》した","直《なお》した"],"a":3,"f":"録音《ろくおん》に風《かぜ》の音《おと》が入《はい》ったので、ナレーションを吹《ふ》き込《こ》み直《なお》した。","t":"녹음에 바람 소리가 들어가서 해설을 다시 녹음했다.","y":"동사 ます형 어간 뒤 · 첫 결과가 불충분하거나 잘못되어 행동을 다시 했어요.","r":["완전히 끝냄. 남김없이 다 쓰거나 끝까지 마쳐 더 남은 부분이 없어요.","막 시작했거나 하려던 참. 동작이 끝나기 전 단계이거나 행동이 일어나기 직전임을 나타내요.","난관 속에서도 끝까지 지속. 중도에 멈추거나 태도를 바꾸지 않고 행동을 유지했어요.",""],"pg":395},"N2-28-Q02":{"id":"N2-28-Q02","lv":"N2","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★思《おも》い出《だ》した。","ops":["乗《の》りかけたその時、","バスに","駅《えき》のベンチの","かばんを"],"a":3,"f":"バスに乗《の》りかけたその時《とき》、駅《えき》のベンチのかばんを思《おも》い出《だ》した。","t":"버스에 타려던 바로 그때 역 벤치에 둔 가방이 생각났다.","y":"バスに → 乗りかけたその時、 → 駅のベンチの → かばんを. 동작이 끝나기 전 단계이거나 행동이 일어나기 직전임을 나타내요.","r":["2번째, 「バスに」 다음, 「駅のベンチの」 앞에 온다.","1번째, 「乗りかけたその時、」 앞에 온다.","3번째, 「乗りかけたその時、」 다음, 「かばんを」 앞에 온다.",""],"pg":395},"N2-28-Q03":{"id":"N2-28-Q03","lv":"N2","k":"문맥 연습","s":"弟《おとうと》は箱《ばこ》のリボンをほどき（　）ところで、母《はは》に止《と》められた。 贈《おく》り物《もの》だと聞《き》いて、ほどけた所《ところ》だけ丁寧《ていねい》に結《むす》び直《なお》した。","ops":["通《とお》した","きった","かけた","直《なお》した"],"a":2,"f":"弟《おとうと》は箱《ばこ》のリボンをほどきかけたところで、母《はは》に止《と》められた。 贈《おく》り物《もの》だと聞《き》いて、ほどけた所《ところ》だけ丁寧《ていねい》に結《むす》び直《なお》した。","t":"동생은 상자의 리본을 막 풀려던 참에 어머니가 말렸다. 선물이라는 말을 듣고 풀린 부분만 조심스럽게 다시 묶었다.","y":"동사 ます형 어간 뒤 · 동작이 끝나기 전 단계이거나 행동이 일어나기 직전임을 나타내요.","r":["난관 속에서도 끝까지 지속. 중도에 멈추거나 태도를 바꾸지 않고 행동을 유지했어요.","완전히 끝냄. 남김없이 다 쓰거나 끝까지 마쳐 더 남은 부분이 없어요.","","고치려고 다시 함. 첫 결과가 불충분하거나 잘못되어 행동을 다시 했어요."],"pg":395},"N2-29-Q01":{"id":"N2-29-Q01","lv":"N2","k":"문형 선택","s":"自分《じぶん》で本《ほん》を作《つく》った（　）、紙《かみ》を二《ふた》つに折《お》って糸《いと》でとじただけだ。","ops":["といえば","といっても","とまでは言《い》えない","というより"],"a":1,"f":"自分《じぶん》で本《ほん》を作《つく》ったといっても、紙《かみ》を二《ふた》つに折《お》って糸《いと》でとじただけだ。","t":"직접 책을 만들었다고 해도 종이를 반으로 접어 실로 엮었을 뿐이다.","y":"명사·보통형 뒤 · 그 이름에서 흔히 예상할 규모나 정도와 실제가 다름을 밝혀요.","r":["화제에서 연상해 이야기를 꺼냄. 상대가 말한 대상 등에서 연상되는 새 이야기를 꺼내요.","","그 정도로 단정하기는 어려움. 약한 사실은 인정하면서 강한 단정에는 선을 그어요.","더 적절한 표현으로 정정. 첫 표현보다 뒤 표현이 실제에 가깝다고 다시 말해요."],"pg":396},"N2-29-Q02":{"id":"N2-29-Q02","lv":"N2","k":"문장 배열","s":"★ ＿＿ ＿＿ ＿＿だった。","ops":["文字《もじ》の集《あつ》まり","一面《いちめん》に広《ひろ》がる","模様《もよう》は絵《え》というより、","壁《かべ》の"],"a":3,"f":"壁《かべ》の模様《もよう》は絵《え》というより、一面《いちめん》に広《ひろ》がる文字《もじ》の集《あつ》まりだった。","t":"벽의 무늬는 그림이라기보다 벽 전체로 퍼져 있는 글자들의 집합이었다.","y":"壁の → 模様は絵というより、 → 一面に広がる → 文字の集まり. 첫 표현보다 뒤 표현이 실제에 가깝다고 다시 말해요.","r":["4번째, 「一面に広がる」 다음에 온다.","3번째, 「模様は絵というより、」 다음, 「文字の集まり」 앞에 온다.","2번째, 「壁の」 다음, 「一面に広がる」 앞에 온다.",""],"pg":396},"N2-29-Q03":{"id":"N2-29-Q03","lv":"N2","k":"문맥 연습","s":"昨日《きのう》話《はなし》に出《で》た伝統《でんとう》の染物《そめもの》（　）、学校《がっこう》で子《こ》どもに教《おし》える活動《かつどう》が始《はじ》まった。 まだ一《いち》度《ど》体験《たいけん》しただけで、技術《ぎじゅつ》が地域《ちいき》に戻《もど》ったとまでは言《い》えない。","ops":["といえば","といっても","とまでは言《い》えない","というより"],"a":0,"f":"昨日《きのう》話《はなし》に出《で》た伝統《でんとう》の染物《そめもの》といえば、学校《がっこう》で子《こ》どもに教《おし》える活動《かつどう》が始《はじ》まった。 まだ一《いち》度《ど》体験《たいけん》しただけで、技術《ぎじゅつ》が地域《ちいき》に戻《もど》ったとまでは言《い》えない。","t":"어제 얘기했던 전통 염색 하니 학교에서 아이들에게 가르치는 활동이 시작됐다. 아직 한 번 체험했을 뿐이라 기술이 지역에 되살아났다고까지는 할 수 없다.","y":"명사·화제가 되는 표현 뒤 · 상대가 말한 대상 등에서 연상되는 새 이야기를 꺼내요.","r":["","앞 표현의 실제 범위를 한정. 그 이름에서 흔히 예상할 규모나 정도와 실제가 다름을 밝혀요.","그 정도로 단정하기는 어려움. 약한 사실은 인정하면서 강한 단정에는 선을 그어요.","더 적절한 표현으로 정정. 첫 표현보다 뒤 표현이 실제에 가깝다고 다시 말해요."],"pg":396},"N2-30-Q01":{"id":"N2-30-Q01","lv":"N2","k":"문형 선택","s":"定員《ていいん》は十《じゅう》二人《ふたり》で、すでに十《じゅう》一人《ひとり》の登録《とうろく》がある。（　）、追加《ついか》できるのは一人《ひとり》だけだ。","ops":["つまり","というのも","したがって","もっとも"],"a":2,"f":"定員《ていいん》は十《じゅう》二人《ふたり》で、すでに十《じゅう》一人《ひとり》の登録《とうろく》がある。したがって、追加《ついか》できるのは一人《ひとり》だけだ。","t":"정원은 열두 명이고 이미 열한 명이 등록했다. 따라서 추가할 수 있는 사람은 한 명뿐이다.","y":"근거나 전제가 제시된 다음 · 앞말이 참이면 따라오는 판단이나 조치를 이끌어요.","r":["같은 내용의 요약·환언. 앞말을 더 간단한 식이나 명확한 표현으로 다시 말해요.","앞 판단의 이유 제시. 앞에서 내린 판단을 뒤에서 뒷받침하며 흔히 ～からだ로 맺어요.","","앞 주장에 단서·예외. 앞 주장의 전체 방향을 유지하면서 예외나 한계를 덧붙여요."],"pg":397},"N2-30-Q02":{"id":"N2-30-Q02","lv":"N2","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★からだ。","ops":["道《どう》案内《あんない》を断《ことわ》った。","というのも、その町《まち》へ行《い》くのは私《わたくし》も","私《わたくし》は","初《はじ》めてだった"],"a":3,"f":"私《わたくし》は道《どう》案内《あんない》を断《ことわ》った。というのも、その町《まち》へ行《い》くのは私《わたくし》も初《はじ》めてだったからだ。","t":"나는 길 안내를 사양했다. 나도 그 마을에 가는 것은 처음이었기 때문이다.","y":"私は → 道案内を断った。 → というのも、その町へ行くのは私も → 初めてだった. 앞에서 내린 판단을 뒤에서 뒷받침하며 흔히 ～からだ로 맺어요.","r":["2번째, 「私は」 다음, 「というのも、その町へ行くのは私も」 앞에 온다.","3번째, 「道案内を断った。」 다음, 「初めてだった」 앞에 온다.","1번째, 「道案内を断った。」 앞에 온다.",""],"pg":397},"N2-30-Q03":{"id":"N2-30-Q03","lv":"N2","k":"문맥 연습","s":"この検査《けんさ》では、試料《しりょう》の水分《すいぶん》をすべて除《のぞ》いてから重《おも》さを測《はか》る。（　）、測定《そくてい》するのは乾《かわ》いた状態《じょうたい》の重《おも》さだ。 届《とど》いた試料《しりょう》は雨《あめ》でぬれている。したがって、すぐには測定《そくてい》を始《はじ》められない。","ops":["つまり","もっとも","というのも","したがって"],"a":0,"f":"この検査《けんさ》では、試料《しりょう》の水分《すいぶん》をすべて除《のぞ》いてから重《おも》さを測《はか》る。つまり、測定《そくてい》するのは乾《かわ》いた状態《じょうたい》の重《おも》さだ。 届《とど》いた試料《しりょう》は雨《あめ》でぬれている。したがって、すぐには測定《そくてい》を始《はじ》められない。","t":"이 검사에서는 시료의 수분을 모두 제거한 다음 무게를 잰다. 다시 말해, 측정하는 것은 건조 상태의 무게다. 도착한 시료는 비에 젖어 있다. 따라서 곧바로 측정을 시작할 수 없다.","y":"앞 설명 뒤에서 새 문장을 이끎 · 앞말을 더 간단한 식이나 명확한 표현으로 다시 말해요.","r":["","앞 주장에 단서·예외. 앞 주장의 전체 방향을 유지하면서 예외나 한계를 덧붙여요.","앞 판단의 이유 제시. 앞에서 내린 판단을 뒤에서 뒷받침하며 흔히 ～からだ로 맺어요.","앞 내용을 근거로 뒤의 결론을 이끌어 냅니다. 근거에서 도출한 결론. 앞말이 참이면 따라오는 판단이나 조치를 이끌어요."],"pg":397},"N2-31-Q01":{"id":"N2-31-Q01","lv":"N2","k":"문형 선택","s":"何《なん》度《ど》も書《か》き直《なお》した（　）、締《し》め切《き》りに遅《おく》れて応募《おうぼ》できなかった。","ops":["あげく","ところだった","に先立《さきだ》ち","ないかのうちに"],"a":0,"f":"何《なん》度《ど》も書《か》き直《なお》したあげく、締《し》め切《き》りに遅《おく》れて応募《おうぼ》できなかった。","t":"몇 번이나 고쳐 쓴 끝에 마감에 늦어 지원하지 못했다.","y":"Vた／Nの + あげく · 고민·논쟁·수고가 쌓였는데도 좋지 않은 결과로 끝났음을 드러내요.","r":["","「もう少しで～ところだった」는 ‘하마터면 일어날 뻔함’에 쓰여요. 직전까지 갔다가 피한 사건이므로 그 일은 실제로 일어나지 않았어요.","학습 문형의 기본 쓰임은 ‘시행에 앞서’입니다. 어떤 사건에 앞선 선행 동작을 나타내요.","「VるかVないかのうちに」는 ‘앞 동작이 끝날 틈도 없이 다음 일이 생김’에 쓰여요. 첫 동작이 일어났는지 구분하기 어려울 만큼 시간 간격이 짧아요."],"pg":398},"N2-31-Q02":{"id":"N2-31-Q02","lv":"N2","k":"문장 배열","s":"バスが★ ＿＿ ＿＿ ＿＿。","ops":["止《と》まらないかの","乗客《じょうきゃく》が立《た》ち上《あ》がった","うちに","止《と》まるか"],"a":3,"f":"バスが止《と》まるか止《と》まらないかのうちに乗客《じょうきゃく》が立《た》ち上《あ》がった。","t":"버스가 멈추기가 무섭게 승객들이 일어섰다.","y":"止まるか → 止まらないかの → うちに → 乗客が立ち上がった 순서로 연결한다. ★는 1번째다. 「VるかVないかのうちに」의 접속은 같은 V의 사전형＋か＋ない형＋かのうちに예요. 첫 동작이 일어났는지 구분하기 어려울 만큼 시간 간격이 짧아요.","r":["2번째 조각이다. 「止まるか」 바로 뒤에 온다.","4번째 조각이다. 「うちに」 바로 뒤에 온다.","3번째 조각이다. 「止まらないかの」 바로 뒤에 온다.",""],"pg":398},"N2-31-Q03":{"id":"N2-31-Q03","lv":"N2","k":"문맥 연습","s":"委員《いいん》会《かい》は一《いち》年間《ねんかん》も対立《たいりつ》した（　）、提案《ていあん》を撤回《てっかい》した。事務《じむ》局《きょく》が直前《ちょくぜん》に資料《しりょう》を保存《ほぞん》していなければ、議論《ぎろん》の記録《きろく》まで失《うしな》うところだった。","ops":["に先立《さきだ》ち","ところだった","あげく","ないかのうちに"],"a":2,"f":"委員《いいん》会《かい》は一《いち》年間《ねんかん》も対立《たいりつ》したあげく、提案《ていあん》を撤回《てっかい》した。事務《じむ》局《きょく》が直前《ちょくぜん》に資料《しりょう》を保存《ほぞん》していなければ、議論《ぎろん》の記録《きろく》まで失《うしな》うところだった。","t":"위원회는 1년이나 대립한 끝에 제안을 철회했다. 사무국이 직전에 자료를 저장하지 않았다면 논의 기록까지 잃을 뻔했다.","y":"Vた／Nの + あげく · 「一年間も対立」 끝에 제안을 철회했으므로 장기간의 좋지 않은 결말이에요. 고민·논쟁·수고가 쌓였는데도 좋지 않은 결과로 끝났음을 드러내요.","r":["학습 문형의 기본 쓰임은 ‘시행에 앞서’입니다. 어떤 사건에 앞선 선행 동작을 나타내요.","「もう少しで～ところだった」는 ‘하마터면 일어날 뻔함’에 쓰여요. 직전까지 갔다가 피한 사건이므로 그 일은 실제로 일어나지 않았어요.","","「VるかVないかのうちに」는 ‘앞 동작이 끝날 틈도 없이 다음 일이 생김’에 쓰여요. 첫 동작이 일어났는지 구분하기 어려울 만큼 시간 간격이 짧아요."],"pg":398},"N2-32-Q01":{"id":"N2-32-Q01","lv":"N2","k":"문형 선택","s":"同《おな》じ材料《ざいりょう》でも切《き》り方《かた》（　）、食感《しょっかん》が大《おお》きく変《か》わる。","ops":["限《かぎ》りでは","てこそ","ないことには","次第《しだい》で"],"a":3,"f":"同《おな》じ材料《ざいりょう》でも切《き》り方《かた》次第《しだい》で、食感《しょっかん》が大《おお》きく変《か》わる。","t":"같은 재료라도 써는 방식에 따라 식감이 크게 달라진다.","y":"N + 次第で／次第だ · 결정을 좌우하는 요인을 나타내요. 동사 어간 뒤 次第는 ‘하는 즉시’라는 다른 용법이에요.","r":["‘확인한 범위 안에서 판단함’의 뜻이다. 말할 수 있는 근거가 어디까지인지 한정해요. 범위 밖의 사정은 단정하지 않아요.","‘그 행동을 해야 비로소 성립함’의 뜻이다. 어떤 가치를 실현하거나 이해하는 데 결정적인 행동을 강조해요.","「～ないことには～ない」는 ‘먼저 충족해야 할 전제가 있음’에 쓰여요. 앞 단계가 이루어지지 않으면 뒤의 판단이나 행동도 불가능해요.",""],"pg":399},"N2-32-Q02":{"id":"N2-32-Q02","lv":"N2","k":"문장 배열","s":"本人《ほんにん》に＿＿ ★ ＿＿ ＿＿。","ops":["事情《じじょう》が","ことには","会《あ》わない","分《わ》からない"],"a":1,"f":"本人《ほんにん》に会《あ》わないことには事情《じじょう》が分《わ》からない。","t":"본인을 만나지 않고서는 사정을 알 수 없다.","y":"会わない → ことには → 事情が → 分からない 순서로 연결한다. ★는 2번째다. 「～ないことには～ない」의 접속은 Vない형 + ことには + 불가능·부정예요. 앞 단계가 이루어지지 않으면 뒤의 판단이나 행동도 불가능해요.","r":["3번째 조각이다. 「ことには」 바로 뒤에 온다.","","1번째 조각이다. 「ことには」 앞에서 시작한다.","4번째 조각이다. 「事情が」 바로 뒤에 온다."],"pg":399},"N2-32-Q03":{"id":"N2-32-Q03","lv":"N2","k":"문맥 연습","s":"展示《てんじ》の内容《ないよう》は来場者《らいじょうしゃ》数《すう》（　）変更《へんこう》する。受付《うけつけ》の記録《きろく》を調《しら》べた限《かぎ》りでは、土曜《どよう》日《ひ》には家族《かぞく》連《つ》れが特《とく》に多《おお》い。","ops":["ないことには","限《かぎ》りでは","てこそ","次第《しだい》で"],"a":3,"f":"展示《てんじ》の内容《ないよう》は来場者《らいじょうしゃ》数《すう》次第《しだい》で変更《へんこう》する。受付《うけつけ》の記録《きろく》を調《しら》べた限《かぎ》りでは、土曜《どよう》日《ひ》には家族《かぞく》連《つ》れが特《とく》に多《おお》い。","t":"전시 내용은 관람객 수에 따라 바꾼다. 접수 기록을 조사한 범위에서는 토요일에 가족 단위 방문객이 특히 많다.","y":"N + 次第で／次第だ · 전시 내용은 관람객 수라는 변수에 따라 달라져요. 결정을 좌우하는 요인을 나타내요. 동사 어간 뒤 次第는 ‘하는 즉시’라는 다른 용법이에요.","r":["「～ないことには～ない」는 ‘먼저 충족해야 할 전제가 있음’에 쓰여요. 앞 단계가 이루어지지 않으면 뒤의 판단이나 행동도 불가능해요.","‘확인한 범위 안에서 판단함’의 뜻이다. 말할 수 있는 근거가 어디까지인지 한정해요. 범위 밖의 사정은 단정하지 않아요.","‘그 행동을 해야 비로소 성립함’의 뜻이다. 어떤 가치를 실현하거나 이해하는 데 결정적인 행동을 강조해요.",""],"pg":399},"N2-33-Q01":{"id":"N2-33-Q01","lv":"N2","k":"문형 선택","s":"この報告《ほうこく》書《しょ》は表題《ひょうだい》（　）間違《まちが》っている。本文《ほんぶん》を読《よ》む前《まえ》に直《なお》してほしい。","ops":["にすぎない","からして","にかかわらず","はともかく"],"a":1,"f":"この報告《ほうこく》書《しょ》は表題《ひょうだい》からして間違《まちが》っている。本文《ほんぶん》を読《よ》む前《まえ》に直《なお》してほしい。","t":"이 보고서는 제목부터 틀렸다. 본문을 읽기 전에 고쳐 주면 좋겠다.","y":"N + からして + 평가 · 전체를 따지기 전부터 눈에 띄는 단서 하나를 들어 평가해요.","r":["정도나 범위가 앞 내용에 지나지 않음을 나타냅니다. 어떤 것에 지나지 않는다는 한정이에요.","","「Nにかかわらず」는 ‘조건을 따지지 않고 적용함’에 쓰여요. 해당 요인이 어느 쪽이든 기준이나 결론은 같아요.","「Nはともかく」는 ‘한 항목에 대한 판단을 보류함’에 쓰여요. 그 문제를 뒤로 미루고 지금 더 말하고 싶은 다른 점을 꺼내요."],"pg":400},"N2-33-Q02":{"id":"N2-33-Q02","lv":"N2","k":"문장 배열","s":"この時計《とけい》は★ ＿＿ ＿＿ ＿＿。","ops":["からして","箱《ばこ》の","高級《こうきゅう》だ","作《つく》り"],"a":1,"f":"この時計《とけい》は箱《ばこ》の作《つく》りからして高級《こうきゅう》だ。","t":"이 시계는 상자의 만듦새부터 고급스럽다.","y":"箱の → 作り → からして → 高級だ 순서로 연결한다. ★는 1번째다. 「Nからして（예시）」의 접속은 N + からして + 평가예요. 전체를 따지기 전부터 눈에 띄는 단서 하나를 들어 평가해요.","r":["3번째 조각이다. 「作り」 바로 뒤에 온다.","","4번째 조각이다. 「からして」 바로 뒤에 온다.","2번째 조각이다. 「箱の」 바로 뒤에 온다."],"pg":400},"N2-33-Q03":{"id":"N2-33-Q03","lv":"N2","k":"문맥 연습","s":"建物《たてもの》の値段《ねだん》はともかく、まず住《す》みやすさを見《み》よう。前《まえ》の家《いえ》とは玄関《げんかん》の幅《はば》（　）違《ちが》い、荷物《にもつ》が楽《らく》に通《とお》る。","ops":["にかかわらず","はともかく","にすぎない","からして"],"a":3,"f":"建物《たてもの》の値段《ねだん》はともかく、まず住《す》みやすさを見《み》よう。前《まえ》の家《いえ》とは玄関《げんかん》の幅《はば》からして違《ちが》い、荷物《にもつ》が楽《らく》に通《とお》る。","t":"건물 값은 일단 제쳐 두고 먼저 살기 편한지 보자. 예전 집과는 현관 너비부터 달라 짐이 수월하게 들어간다.","y":"N + からして + 평가 · 짐이 수월하게 통한다는 차이를 현관 너비라는 첫 단서부터 보여 줘요. 전체를 따지기 전부터 눈에 띄는 단서 하나를 들어 평가해요.","r":["「Nにかかわらず」는 ‘조건을 따지지 않고 적용함’에 쓰여요. 해당 요인이 어느 쪽이든 기준이나 결론은 같아요.","「Nはともかく」는 ‘한 항목에 대한 판단을 보류함’에 쓰여요. 그 문제를 뒤로 미루고 지금 더 말하고 싶은 다른 점을 꺼내요.","정도나 범위가 앞 내용에 지나지 않음을 나타냅니다. 어떤 것에 지나지 않는다는 한정이에요.",""],"pg":400},"N2-34-Q01":{"id":"N2-34-Q01","lv":"N2","k":"문형 선택","s":"本《ほん》は買《か》えば身《み》につく（　）。読《よ》んで使《つか》って初《はじ》めて役《やく》に立《た》つ。","ops":["なくはない","っこない","というものではない","に伴《ともな》って"],"a":2,"f":"本《ほん》は買《か》えば身《み》につくというものではない。読《よ》んで使《つか》って初《はじ》めて役《やく》に立《た》つ。","t":"책은 사기만 하면 지식이 되는 게 아니다. 읽고 써 봐야 도움이 된다.","y":"보통형 + というものではない · 수량·비용 등의 조건만 채우면 항상 성립한다는 생각에 제한을 둬요.","r":["‘약하게 가능성을 인정함’의 뜻이다. 가능하더라도 조건이나 부담이 남을 때의 조심스러운 긍정이에요.","‘가능성이 전혀 없다고 강하게 말함’의 뜻이다. 친한 대화에서 화자가 불가능하다고 강하게 단정해요.","","두 변화가 함께 일어나는 관계를 나타내요."],"pg":401},"N2-34-Q02":{"id":"N2-34-Q02","lv":"N2","k":"문장 배열","s":"母《はは》に「人《ひと》の＿＿ ★ ＿＿ ＿＿」と言《い》われた。","ops":["さえぎる","ものではない","途中《とちゅう》で","話《はなし》を"],"a":2,"f":"母《はは》に「人《ひと》の話《はなし》を途中《とちゅう》でさえぎるものではない」と言《い》われた。","t":"어머니는 남의 말을 중간에 가로막는 게 아니라고 하셨다.","y":"話を → 途中で → さえぎる → ものではない 순서로 연결한다. ★는 2번째다. 「Vるものではない（훈계）」의 접속은 V사전형 + ものではない예요. 남이 지켜야 할 도리나 예의를 들어 타이르는 문형이에요.","r":["3번째 조각이다. 「途中で」 바로 뒤에 온다.","4번째 조각이다. 「さえぎる」 바로 뒤에 온다.","","1번째 조각이다. 「途中で」 앞에서 시작한다."],"pg":401},"N2-34-Q03":{"id":"N2-34-Q03","lv":"N2","k":"문맥 연습","s":"「こんな難問《なんもん》、十分《じゅうぶん》では解《と》け（　）よ」と弟《おとうと》が言《い》った。父《ちち》は「人《ひと》の力《ちから》を初《はじ》めから決《き》めつけるものではない」と静《しず》かに言《い》った。","ops":["というものではない","っこない","ものではない","なくはない"],"a":1,"f":"「こんな難問《なんもん》、十分《じゅうぶん》では解《と》けっこないよ」と弟《おとうと》が言《い》った。父《ちち》は「人《ひと》の力《ちから》を初《はじ》めから決《き》めつけるものではない」と静《しず》かに言《い》った。","t":"“이렇게 어려운 문제는 십 분 안에는 도저히 못 풀어.”라고 동생이 말했다. 아버지는 “다른 사람의 능력을 처음부터 단정하는 게 아니다.”라고 조용히 말했다.","y":"Vます형 어간 + っこない · 동생은 어려운 문제를 십 분 만에 푸는 일이 도저히 안 된다고 단정해요. 친한 대화에서 화자가 불가능하다고 강하게 단정해요.","r":["‘단순 기준 하나로 일반화할 수 없음’의 뜻이다. 수량·비용 등의 조건만 채우면 항상 성립한다는 생각에 제한을 둬요.","","「Vるものではない（훈계）」는 ‘일반적인 도리로 행동을 말림’에 쓰여요. 남이 지켜야 할 도리나 예의를 들어 타이르는 문형이에요.","‘약하게 가능성을 인정함’의 뜻이다. 가능하더라도 조건이나 부담이 남을 때의 조심스러운 긍정이에요."],"pg":401},"N2-35-Q01":{"id":"N2-35-Q01","lv":"N2","k":"문형 선택","s":"返事《へんじ》を待《ま》っ（　）ので、こちらからも連絡《れんらく》しよう。","ops":["よりほかない","てでも","てばかりはいられない","てまで"],"a":2,"f":"返事《へんじ》を待《ま》ってばかりはいられないので、こちらからも連絡《れんらく》しよう。","t":"답을 기다리고만 있을 수 없으니 우리 쪽에서도 연락하자.","y":"Vて + ばかりはいられない · 사정이 바뀌어 걱정하거나 기다리는 상태에서 행동으로 옮겨야 함을 말해요.","r":["‘다른 선택이 남지 않음’의 뜻이다. 현실적인 대안을 모두 제외한 뒤 남은 한 가지를 말해요.","‘그 수단을 써서라도 해내겠다는 의지’의 뜻이다. 부담스러운 수단까지 받아들여 목적을 이루겠다고 해요.","","‘그렇게 큰 대가까지 치르는 선’의 뜻이다. 과한 수단이라고 느끼는 평가가 자주 따라요. ～てまで…たくない에서는 그 대가를 거부해요."],"pg":402},"N2-35-Q02":{"id":"N2-35-Q02","lv":"N2","k":"문장 배열","s":"時間《じかん》がない。＿＿ ★ ＿＿ ＿＿相談《そうだん》しよう。","ops":["から","いられない","ばかりは","困《こま》って"],"a":2,"f":"時間《じかん》がない。困《こま》ってばかりはいられないから相談《そうだん》しよう。","t":"시간이 없다. 난처해하고만 있을 수 없으니 상의하자.","y":"困って → ばかりは → いられない → から 순서로 연결한다. ★는 2번째다. 「～てばかりはいられない」의 접속은 Vて + ばかりはいられない예요. 사정이 바뀌어 걱정하거나 기다리는 상태에서 행동으로 옮겨야 함을 말해요.","r":["4번째 조각이다. 「いられない」 바로 뒤에 온다.","3번째 조각이다. 「ばかりは」 바로 뒤에 온다.","","1번째 조각이다. 「ばかりは」 앞에서 시작한다."],"pg":402},"N2-35-Q03":{"id":"N2-35-Q03","lv":"N2","k":"문맥 연습","s":"開演《かいえん》まで十《じゅう》分《ふん》しかない。代役《だいやく》が来《こ》ないことを心配《しんぱい》してばかりはいられない。他《ほか》にせりふを覚《おぼ》えている人《ひと》がいないなら、私《わたくし》が出《で》る（　）。","ops":["よりほかない","てでも","てまで","てばかりはいられない"],"a":0,"f":"開演《かいえん》まで十《じゅう》分《ふん》しかない。代役《だいやく》が来《こ》ないことを心配《しんぱい》してばかりはいられない。他《ほか》にせりふを覚《おぼ》えている人《ひと》がいないなら、私《わたくし》が出《で》るよりほかない。","t":"공연 시작까지 십 분뿐이다. 대역이 오지 않는 걸 걱정하고만 있을 수 없다. 대사를 외운 사람이 달리 없다면 내가 나갈 수밖에 없다.","y":"V사전형 + よりほかない · 다른 사람이 대사를 모르므로 자신이 나가는 것만 대안으로 남았어요. 현실적인 대안을 모두 제외한 뒤 남은 한 가지를 말해요.","r":["","‘그 수단을 써서라도 해내겠다는 의지’의 뜻이다. 부담스러운 수단까지 받아들여 목적을 이루겠다고 해요.","‘그렇게 큰 대가까지 치르는 선’의 뜻이다. 과한 수단이라고 느끼는 평가가 자주 따라요. ～てまで…たくない에서는 그 대가를 거부해요.","‘같은 상태만 계속할 수 없음’의 뜻이다. 사정이 바뀌어 걱정하거나 기다리는 상태에서 행동으로 옮겨야 함을 말해요."],"pg":402},"N2-36-Q01":{"id":"N2-36-Q01","lv":"N2","k":"문형 선택","s":"何《なん》年《ねん》も探《さが》した（　）、ようやく原本《げんぽん》が見《み》つかった。","ops":["甲斐《かい》があった","末《すえ》に","だけましだ","に限《かぎ》らず"],"a":1,"f":"何《なん》年《ねん》も探《さが》した末《すえ》に、ようやく原本《げんぽん》が見《み》つかった。","t":"몇 년이나 찾은 끝에 겨우 원본이 발견됐다.","y":"Vた／Nの + 末に · 시간을 들인 토의·검토·고민 뒤 어떤 결과에 이르렀는지 말해요.","r":["‘노력할 보람이 있었음’의 뜻이다. 좋은 결과 덕분에 앞의 수고가 헛되지 않았다고 평가해요.","","‘불만 중에서도 그나마 나음’의 뜻이다. 더 나쁜 가능성과 비교해 지금 확보한 최소한의 이점을 인정해요.","특정 범위에 국한되지 않음을 나타내요."],"pg":403},"N2-36-Q02":{"id":"N2-36-Q02","lv":"N2","k":"문장 배열","s":"数々《かずかず》の★ ＿＿ ＿＿ ＿＿。","ops":["実験《じっけん》の","新《あたら》しい製法《せいほう》が","生《う》まれた","末《すえ》に"],"a":0,"f":"数々《かずかず》の実験《じっけん》の末《すえ》に新《あたら》しい製法《せいほう》が生《う》まれた。","t":"수많은 실험 끝에 새로운 제조법이 나왔다.","y":"実験の → 末に → 新しい製法が → 生まれた 순서로 연결한다. ★는 1번째다. 「～末に」의 접속은 Vた／Nの + 末に예요. 시간을 들인 토의·검토·고민 뒤 어떤 결과에 이르렀는지 말해요.","r":["","3번째 조각이다. 「末に」 바로 뒤에 온다.","4번째 조각이다. 「新しい製法が」 바로 뒤에 온다.","2번째 조각이다. 「実験の」 바로 뒤에 온다."],"pg":403},"N2-36-Q03":{"id":"N2-36-Q03","lv":"N2","k":"문맥 연습","s":"楽《たの》しみにしていた公演《こうえん》（　）、延期《えんき》の知《し》らせは残念《ざんねん》だった。それでも、完全《かんぜん》に中止《ちゅうし》されず振替《ふりかえ》日《ひ》が決《き》まっただけましだ。","ops":["に限《かぎ》らず","甲斐《かい》があった","だけましだ","だけに"],"a":3,"f":"楽《たの》しみにしていた公演《こうえん》だけに、延期《えんき》の知《し》らせは残念《ざんねん》だった。それでも、完全《かんぜん》に中止《ちゅうし》されず振替《ふりかえ》日《ひ》が決《き》まっただけましだ。","t":"고대하던 공연인 만큼 연기 소식이 아쉬웠다. 그래도 완전히 취소되지 않고 대체 날짜가 정해진 것만도 다행이다.","y":"보통형／な형용사＋な／N + だけに · 기대가 컸다는 사정 때문에 연기의 아쉬움이 더 커요. 기대·경험·지위 등 앞 사정 때문에 뒤의 감정이나 판단이 더 강하다고 말해요.","r":["특정 범위에 국한되지 않음을 나타내요.","‘노력할 보람이 있었음’의 뜻이다. 좋은 결과 덕분에 앞의 수고가 헛되지 않았다고 평가해요.","‘불만 중에서도 그나마 나음’의 뜻이다. 더 나쁜 가능성과 비교해 지금 확보한 최소한의 이점을 인정해요.",""],"pg":403},"N2-37-Q01":{"id":"N2-37-Q01","lv":"N2","k":"문형 선택","s":"風《かぜ》が止《や》み、湖《みずうみ》は時間《じかん》まで止《と》まった（　）静《しず》まり返《かえ》った。","ops":["せいか","かのように","ところを見《み》ると","げ"],"a":1,"f":"風《かぜ》が止《や》み、湖《みずうみ》は時間《じかん》まで止《と》まったかのように静《しず》まり返《かえ》った。","t":"바람이 멎자 호수는 시간까지 멈춘 듯 고요해졌다.","y":"보통형 + かのように + V · 마치 그러한 사실이 있는 듯한 모습을 표현해요. 실제 사실이라고 단정하지 않아요.","r":["‘원인으로 짐작하지만 단정하지 않음’의 뜻이다. 뒤의 상태가 앞 사정 때문일 수 있다고 조심스럽게 짚어요.","","‘관찰한 단서에서 판단함’의 뜻이다. 구체적으로 관찰한 모습이 뒤 추론의 근거예요.","‘감정이 겉에 나타난 기색’의 뜻이다. 말로 밝히지 않은 감정을 외부 관찰자의 눈으로 묘사해요."],"pg":404},"N2-37-Q02":{"id":"N2-37-Q02","lv":"N2","k":"문장 배열","s":"雪《ゆき》は＿＿ ＿＿ ★ ＿＿。","ops":["静《しず》かに積《つ》もった","音を","吸《す》い込《こ》む","かのように"],"a":3,"f":"雪《ゆき》は音《おと》を吸《す》い込《こ》むかのように静《しず》かに積《つ》もった。","t":"눈은 소리를 빨아들이는 듯 조용히 쌓였다.","y":"音を → 吸い込む → かのように → 静かに積もった 순서로 연결한다. ★는 3번째다. 「～かのように」의 접속은 보통형 + かのように + V예요. 마치 그러한 사실이 있는 듯한 모습을 표현해요. 실제 사실이라고 단정하지 않아요.","r":["4번째 조각이다. 「かのように」 바로 뒤에 온다.","1번째 조각이다. 「吸い込む」 앞에서 시작한다.","2번째 조각이다. 「音を」 바로 뒤에 온다.",""],"pg":404},"N2-37-Q03":{"id":"N2-37-Q03","lv":"N2","k":"문맥 연습","s":"客《きゃく》が出口《でぐち》に集《あつ》まっているところを見《み》ると、上映《じょうえい》は終《お》わったらしい。外《そと》は急《きゅう》に冷《ひ》え込《こ》んだ（　）、皆《みな》コートのボタンを留《と》めていた。","ops":["ところを見《み》ると","せいか","かのように","げ"],"a":1,"f":"客《きゃく》が出口《でぐち》に集《あつ》まっているところを見《み》ると、上映《じょうえい》は終《お》わったらしい。外《そと》は急《きゅう》に冷《ひ》え込《こ》んだせいか、皆《みな》コートのボタンを留《と》めていた。","t":"관객이 출구에 모이는 걸 보니 상영이 끝난 듯하다. 밖이 갑자기 추워져서인지 다들 외투 단추를 잠그고 있었다.","y":"보통형／Nの／な형용사＋な + せいか · 단추를 잠근 이유가 추위라고 짐작하지만 확인하지는 않았어요. 뒤의 상태가 앞 사정 때문일 수 있다고 조심스럽게 짚어요.","r":["‘관찰한 단서에서 판단함’의 뜻이다. 구체적으로 관찰한 모습이 뒤 추론의 근거예요.","","‘사실과 다른 인상을 비유함’의 뜻이다. 마치 그러한 사실이 있는 듯한 모습을 표현해요. 실제 사실이라고 단정하지 않아요.","‘감정이 겉에 나타난 기색’의 뜻이다. 말로 밝히지 않은 감정을 외부 관찰자의 눈으로 묘사해요."],"pg":404},"N2-38-Q01":{"id":"N2-38-Q01","lv":"N2","k":"문형 선택","s":"連絡《れんらく》は電話《でんわ》（　）メールのいずれか一方《いっぽう》で結構《けっこう》です。","ops":["あるいは","及《およ》び","にせよ","まいか"],"a":0,"f":"連絡《れんらく》は電話《でんわ》あるいはメールのいずれか一方《いっぽう》で結構《けっこう》です。","t":"연락은 전화 또는 메일 중 한 쪽으로 하면 됩니다.","y":"N + あるいは + N · 이 용법은 ‘또는’이에요. 단독으로 문장 처음에서 추측을 나타내는 쓰임과 구별해요.","r":["","「A及びB」는 ‘나열한 항목을 모두 포함함’에 쓰여요. 공문이나 규정에 쓰는 ‘및’이에요. 한 가지만 고르면 된다는 뜻은 없어요.","「AにせよBにせよ」는 ‘어느 쪽이든 같은 결론’에 쓰여요. 서로 다른 두 가능성을 모두 인정한 다음, 공통된 대응을 말해요.","「의지형＋か～まいか」는 ‘할지 말지 망설임’에 쓰여요. 같은 행동을 할지 하지 않을지 결정을 못 한 상태예요."],"pg":405},"N2-38-Q02":{"id":"N2-38-Q02","lv":"N2","k":"문장 배열","s":"参加《さんか》には＿＿ ★ ＿＿ ＿＿。","ops":["申込書《もうしこみしょ》","両方《りょうほう》が必要《ひつよう》だ","及《およ》び","同意《どうい》書《しょ》の"],"a":2,"f":"参加《さんか》には申込《もうしこみ》書《しょ》及《およ》び同意《どうい》書《しょ》の両方《りょうほう》が必要《ひつよう》だ。","t":"참가하려면 신청서와 동의서가 둘 다 필요하다.","y":"申込書 → 及び → 同意書の → 両方が必要だ 순서로 연결한다. ★는 2번째다. 「A及びB」의 접속은 N + 及び + N예요. 공문이나 규정에 쓰는 ‘및’이에요. 한 가지만 고르면 된다는 뜻은 없어요.","r":["1번째 조각이다. 「及び」 앞에서 시작한다.","4번째 조각이다. 「同意書の」 바로 뒤에 온다.","","3번째 조각이다. 「及び」 바로 뒤에 온다."],"pg":405},"N2-38-Q03":{"id":"N2-38-Q03","lv":"N2","k":"문맥 연습","s":"証明《しょうめい》書《しょ》は窓口《まどぐち》あるいは郵送《ゆうそう》のいずれか一方《いっぽう》で受《う》け取《と》れます。どちらの場合《ばあい》も、氏名《しめい》（　）生《せい》年《ねん》月《がつ》日《ひ》の両方《りょうほう》を確認《かくにん》します。","ops":["あるいは","まいか","及《およ》び","にせよ"],"a":2,"f":"証明《しょうめい》書《しょ》は窓口《まどぐち》あるいは郵送《ゆうそう》のいずれか一方《いっぽう》で受《う》け取《と》れます。どちらの場合《ばあい》も、氏名《しめい》及《およ》び生《せい》年《ねん》月《がつ》日《ひ》の両方《りょうほう》を確認《かくにん》します。","t":"증명서는 창구 또는 우편 둘 중 한 방법으로 받을 수 있습니다. 어느 경우든 성명 및 생년월일 두 가지를 모두 확인합니다.","y":"N + 及び + N · 확인할 정보에는 「両方」이 있어 이름과 생년월일을 모두 포함해요. 공문이나 규정에 쓰는 ‘및’이에요. 한 가지만 고르면 된다는 뜻은 없어요.","r":["「AあるいはB（선택）」는 ‘허용된 대안 중 하나’에 쓰여요. 이 용법은 ‘또는’이에요. 단독으로 문장 처음에서 추측을 나타내는 쓰임과 구별해요.","「의지형＋か～まいか」는 ‘할지 말지 망설임’에 쓰여요. 같은 행동을 할지 하지 않을지 결정을 못 한 상태예요.","","「AにせよBにせよ」는 ‘어느 쪽이든 같은 결론’에 쓰여요. 서로 다른 두 가능성을 모두 인정한 다음, 공통된 대응을 말해요."],"pg":405},"N2-39-Q01":{"id":"N2-39-Q01","lv":"N2","k":"문형 선택","s":"当日《とうじつ》の変更《へんこう》は館内《かんない》放送《ほうそう》（　）お知《し》らせします。","ops":["ことなく","にて","ねばならない","願《ねが》います"],"a":1,"f":"当日《とうじつ》の変更《へんこう》は館内《かんない》放送《ほうそう》にてお知《し》らせします。","t":"당일 변경 사항은 관내 방송으로 알려 드립니다.","y":"N + にて · 일상어 で에 해당하는 문어적 표현이에요. 행사장이나 접수 경로 뒤에 자주 와요.","r":["‘어떤 행동 없이 다른 일이 이어짐’의 뜻이다. ～ずに와 비슷한 문어체예요. 앞 동작이 발생하지 않은 채 뒤 과정이 이어져요.","","‘반드시 해야 할 의무’의 뜻이다. 해야 한다는 뜻의 격식 있는 표현이에요. する의 특별한 접속에 주의해요.","「お／ご～願います」는 ‘상대의 행동을 정중하게 요청함’에 쓰여요. 안내하는 쪽이 이용자에게 특정 행동을 요청할 때 써요."],"pg":406},"N2-39-Q02":{"id":"N2-39-Q02","lv":"N2","k":"문장 배열","s":"彼《かれ》らは＿＿ ＿＿ ★ ＿＿。","ops":["あきらめる","最後《さいご》まで","調査《ちょうさ》を続《つづ》けた","ことなく"],"a":3,"f":"彼《かれ》らは最後《さいご》まであきらめることなく調査《ちょうさ》を続《つづ》けた。","t":"그들은 끝까지 포기하지 않고 조사를 이어 갔다.","y":"最後まで → あきらめる → ことなく → 調査を続けた 순서로 연결한다. ★는 3번째다. 「～ことなく」의 접속은 V사전형 + ことなく예요. ～ずに와 비슷한 문어체예요. 앞 동작이 발생하지 않은 채 뒤 과정이 이어져요.","r":["2번째 조각이다. 「最後まで」 바로 뒤에 온다.","1번째 조각이다. 「あきらめる」 앞에서 시작한다.","4번째 조각이다. 「ことなく」 바로 뒤에 온다.",""],"pg":406},"N2-39-Q03":{"id":"N2-39-Q03","lv":"N2","k":"문맥 연습","s":"主催者《しゅさいしゃ》は期限内《きげんない》に結果《けっか》を公表《こうひょう》せねばならない。ただし、個人《こじん》を特定《とくてい》する資料《しりょう》を公開《こうかい》する（　）、全体《ぜんたい》の傾向《けいこう》のみを報告《ほうこく》する。","ops":["願《ねが》います","にて","ことなく","ねばならない"],"a":2,"f":"主催者《しゅさいしゃ》は期限内《きげんない》に結果《けっか》を公表《こうひょう》せねばならない。ただし、個人《こじん》を特定《とくてい》する資料《しりょう》を公開《こうかい》することなく、全体《ぜんたい》の傾向《けいこう》のみを報告《ほうこく》する。","t":"주최자는 기한 안에 결과를 공표해야 한다. 다만 개인을 특정하는 자료는 공개하지 않고 전체 경향만 보고한다.","y":"V사전형 + ことなく · 공표할 것은 전체 경향이며 개인 식별 자료 공개는 생략해요. ～ずに와 비슷한 문어체예요. 앞 동작이 발생하지 않은 채 뒤 과정이 이어져요.","r":["「お／ご～願います」는 ‘상대의 행동을 정중하게 요청함’에 쓰여요. 안내하는 쪽이 이용자에게 특정 행동을 요청할 때 써요.","「Nにて（장소·수단）」는 ‘행사 장소나 접수 수단을 격식 있게 표시함’에 쓰여요. 일상어 で에 해당하는 문어적 표현이에요. 행사장이나 접수 경로 뒤에 자주 와요.","","‘반드시 해야 할 의무’의 뜻이다. 해야 한다는 뜻의 격식 있는 표현이에요. する의 특별한 접속에 주의해요."],"pg":406},"N2-40-Q01":{"id":"N2-40-Q01","lv":"N2","k":"문형 선택","s":"字《じ》を強調《きょうちょう》しすぎると、（　）大事《だいじ》な部分《ぶぶん》が見《み》えにくくなる。","ops":["ちなみに","なお","かえって","あるいは"],"a":2,"f":"字《じ》を強調《きょうちょう》しすぎると、かえって大事《だいじ》な部分《ぶぶん》が見《み》えにくくなる。","t":"글자를 너무 강조하면 오히려 중요한 부분이 잘 안 보인다.","y":"의도한 행동 + かえって + 반대 결과 · 좋게 만들려고 한 행동 자체가 오히려 반대 결과를 가져왔어요.","r":["‘관련된 참고 정보로 잠시 옮겨 감’의 뜻이다. 필수 조건보다는 앞 화제와 연관된 흥미로운 사실이나 참고를 덧붙여요.","「なお（추가 안내）」는 ‘본 안내에 필요한 조건이나 사항을 덧붙임’에 쓰여요. 시간·준비물·예외처럼 독자가 함께 확인해야 할 사항을 이어 줘요.","","여럿 중 하나의 대안이나 또 다른 가능성을 제시해요."],"pg":407},"N2-40-Q02":{"id":"N2-40-Q02","lv":"N2","k":"문장 배열","s":"この絵《え》は＿＿ ★ ＿＿ ＿＿。","ops":["私《わたくし》の母《はは》です","ちなみに、","祖父《そふ》の作品《さくひん》です。","モデルは"],"a":1,"f":"この絵《え》は祖父《そふ》の作品《さくひん》です。ちなみに、モデルは私《わたくし》の母《はは》です。","t":"이 그림은 할아버지 작품입니다. 참고로 모델은 제 어머니입니다.","y":"祖父の作品です。 → ちなみに、 → モデルは → 私の母です 순서로 연결한다. ★는 2번째다. 「ちなみに」의 접속은 앞 내용. ちなみに、관련 여담예요. 필수 조건보다는 앞 화제와 연관된 흥미로운 사실이나 참고를 덧붙여요.","r":["4번째 조각이다. 「モデルは」 바로 뒤에 온다.","","1번째 조각이다. 「ちなみに、」 앞에서 시작한다.","3번째 조각이다. 「ちなみに、」 바로 뒤에 온다."],"pg":407},"N2-40-Q03":{"id":"N2-40-Q03","lv":"N2","k":"문맥 연습","s":"見学《けんがく》には予約《よやく》が必要《ひつよう》です。（　）、当日《とうじつ》は受付《うけつけ》で予約《よやく》画面《がめん》を必《かなら》ず見《み》せてください。ちなみに、入口《いりぐち》に飾《かざ》ってある絵《え》は、私《わたくし》の同級《どうきゅう》生《せい》が描《えが》いたものです。","ops":["あるいは","なお","それなのに","かえって"],"a":1,"f":"見学《けんがく》には予約《よやく》が必要《ひつよう》です。なお、当日《とうじつ》は受付《うけつけ》で予約《よやく》画面《がめん》を必《かなら》ず見《み》せてください。ちなみに、入口《いりぐち》に飾《かざ》ってある絵《え》は、私《わたくし》の同級《どうきゅう》生《せい》が描《えが》いたものです。","t":"견학에는 예약이 필요합니다. 아울러 당일에는 접수처에서 예약 화면을 반드시 보여 주세요. 참고로 입구에 걸린 그림은 제 동창이 그렸습니다.","y":"안내 본문. なお、추가 공지 · 예약 화면 제시는 방문자가 꼭 알아야 할 추가 지시예요. 시간·준비물·예외처럼 독자가 함께 확인해야 할 사항을 이어 줘요.","r":["여럿 중 하나의 대안이나 또 다른 가능성을 제시해요.","","‘앞의 사실에서 예상한 것과 반대임’의 뜻이다. 둘 다 사실이지만 앞 내용에서 자연히 기대한 결과와 실제가 달라요.","‘의도와 반대되는 효과가 생김’의 뜻이다. 좋게 만들려고 한 행동 자체가 오히려 반대 결과를 가져왔어요."],"pg":407},"N1-01-Q01":{"id":"N1-01-Q01","lv":"N1","k":"문형 선택","s":"移行《いこう》期間《きかん》の最終《さいしゅう》日《ひ》である三《さん》月《がつ》三十《さんじゅう》一《いち》日《にち》（　）、旧《きゅう》システムの受《う》け付《つ》けを終了《しゅうりょう》します。","ops":["に先立《さきだ》って","に即《そく》して","を皮切《かわき》りに","をもって"],"a":3,"f":"移行《いこう》期間《きかん》の最終《さいしゅう》日《ひ》である三《さん》月《がつ》三十《さんじゅう》一《いち》日《にち》をもって、旧《きゅう》システムの受《う》け付《つ》けを終了《しゅうりょう》します。","t":"전환 기간의 마지막 날인 3월 31일부로 기존 시스템의 접수를 종료합니다.","y":"시점·기준·수단 명사 + をもって · 「移行期間の最終日」와 「受け付けを終了します」가 날짜의 역할을 정합니다. 「三月三十一日をもって」를 써서 3월 31일을 접수가 끝나는 공식 경계로 제시합니다.","r":["「三月三十一日に先立って」는 그 날짜보다 앞서 일을 한다는 뜻입니다. 종료일을 「移行期間の最終日」로 명시하는 안내와 시점이 달라집니다.","기준이나 실정에 맞춰 행동한다는 뜻입니다. 「三月三十一日」은 행동 방식을 정하는 규칙이 아니라 접수가 끝나는 날입니다.","날짜·행사를 기점으로 같은 계열의 일이 잇따를 때 씁니다. 뒤에는 일련의 새 행사나 접수 시작 없이 기존 접수 종료만 나옵니다.",""],"pg":482},"N1-01-Q02":{"id":"N1-01-Q02","lv":"N1","k":"문장 배열","s":"当《とう》センターは＿＿ ＿＿ ★ ＿＿。","ops":["平日《へいじつ》の","電話《でんわ》相談《そうだん》を終了《しゅうりょう》します","をもって","本日《ほんじつ》"],"a":0,"f":"当《とう》センターは本日《ほんじつ》をもって平日《へいじつ》の電話《でんわ》相談《そうだん》を終了《しゅうりょう》します。","t":"본 센터는 오늘부로 평일 전화 상담을 종료합니다.","y":"本日 → をもって → 平日の → 電話相談を終了します 순서로 연결한다. ★는 3번째다. 本日をもって가 공식 마감 지점이고、平日の電話相談 전체가 종료 대상이에요.","r":["","4번째 조각이다. 「平日の」 바로 뒤에 온다.","2번째 조각이다. 「本日」 바로 뒤에 온다.","1번째 조각이다. 「をもって」 앞에서 시작한다."],"pg":482},"N1-01-Q03":{"id":"N1-01-Q03","lv":"N1","k":"문맥 연습","s":"改修《かいしゅう》工事《こうじ》が当初《とうしょ》の予定《よてい》より長引《ながび》き、図書《としょ》館《かん》は臨時《りんじ》閉館《へいかん》を余儀《よぎ》なくされた。工事《こうじ》完了《かんりょう》後《ご》は、開館《かいかん》（　）新《あたら》しい閲覧《えつらん》室《しつ》の使《つか》い方《かた》を告知《こくち》する予定《よてい》だ。","ops":["に反《はん》して","に至《いた》るまで","に先立《さきだ》って","を問《と》わず"],"a":2,"f":"改修《かいしゅう》工事《こうじ》が当初《とうしょ》の予定《よてい》より長引《ながび》き、図書《としょ》館《かん》は臨時《りんじ》閉館《へいかん》を余儀《よぎ》なくされた。工事《こうじ》完了《かんりょう》後《ご》は、開館《かいかん》に先立《さきだ》って新《あたら》しい閲覧《えつらん》室《しつ》の使《つか》い方《かた》を告知《こくち》する予定《よてい》だ。","t":"보수 공사가 당초 예정보다 길어져 도서관은 임시 휴관을 피할 수 없었다. 공사가 끝나면 개관에 앞서 새 열람실의 이용 방법을 공지할 예정이다.","y":"행사·시행·동사 기본형 + に先立って · 공사가 끝난 뒤 재개관보다 앞서 이용법을 공지하는 순서예요.","r":["앞 명사가 가리키는 예상·기대·규칙에 어긋나는 결과를 잇습니다. 개관에 어긋나는 공지가 아니에요.","범위가 구체적인 말단에까지 미친다고 강조합니다. 범위의 마지막 항목이 아니라 시간의 전후를 묻고 있어요.","","차이를 구분 기준으로 삼지 않을 때 쓰는 「명사＋を問わず」입니다. 개관 여부와 관계없이 알리겠다는 뜻이 돼요."],"pg":482},"N1-02-Q01":{"id":"N1-02-Q01","lv":"N1","k":"문형 선택","s":"紙《かみ》の申請《しんせい》（　）電子《でんし》申請《しんせい》であれ、本人《ほんにん》確認《かくにん》は必要《ひつよう》だ。","ops":["だったので","ならいざ知《し》らず","であれ","をもって"],"a":2,"f":"紙《かみ》の申請《しんせい》であれ電子《でんし》申請《しんせい》であれ、本人《ほんにん》確認《かくにん》は必要《ひつよう》だ。","t":"서면 신청이든 전자 신청이든 본인 확인이 필요하다.","y":"申請 방식 둘을 병렬로 놓고 동일한 요건을 알려 줘요.","r":["종이 신청만 이유로 설명하므로 병렬되지 않아요.","종이 신청만을 별도 예외로 돌려요.","","학습 문형의 기본 쓰임은 ‘그때를 끝으로’입니다. 다른 수단이 함께 병렬되는 형태가 아니에요."],"pg":483},"N1-02-Q02":{"id":"N1-02-Q02","lv":"N1","k":"문장 배열","s":"初《はじ》めての＿＿ ＿＿ ★ ＿＿。","ops":["手順《てじゅん》を知《し》らないのは困《こま》る","いざ知《し》らず","責任者《せきにんしゃ》が","人《ひと》なら"],"a":2,"f":"初《はじ》めての人《ひと》ならいざ知《し》らず責任者《せきにんしゃ》が手順《てじゅん》を知《し》らないのは困《こま》る。","t":"처음인 사람이라면 모를까 책임자가 절차를 모르면 곤란하다.","y":"人なら → いざ知らず → 責任者が → 手順を知らないのは困る 순서로 연결한다. ★는 3번째다. 人ならいざ知らず에 신입의 사례를 두고 실제 판단은 責任者가 주어예요.","r":["4번째 조각이다. 「責任者が」 바로 뒤에 온다.","2번째 조각이다. 「人なら」 바로 뒤에 온다.","","1번째 조각이다. 「いざ知らず」 앞에서 시작한다."],"pg":483},"N1-02-Q03":{"id":"N1-02-Q03","lv":"N1","k":"문맥 연습","s":"緊急《きんきゅう》停止《ていし》が初《はじ》めて起《お》きたなら事情《じじょう》も分《わ》かる。一《いち》件《けん》だけ（　）、今回《こんかい》は三《さん》週間《しゅうかん》で既《すで》に四《よん》回《かい》目《め》だ。納入《のうにゅう》先《さき》が苦情《くじょう》を申《もう》し立《た》てようが申《もう》し立《た》てるまいが、原因《げんいん》の再《さい》調査《ちょうさ》は必要《ひつよう》だと判断《はんだん》した。","ops":["を皮切《かわき》りに","をもって","ならいざ知《し》らず","といえども"],"a":2,"f":"緊急《きんきゅう》停止《ていし》が初《はじ》めて起《お》きたなら事情《じじょう》も分《わ》かる。一《いち》件《けん》だけならいざ知《し》らず、今回《こんかい》は三《さん》週間《しゅうかん》で既《すで》に四《よん》回《かい》目《め》だ。納入《のうにゅう》先《さき》が苦情《くじょう》を申《もう》し立《た》てようが申《もう》し立《た》てるまいが、原因《げんいん》の再《さい》調査《ちょうさ》は必要《ひつよう》だと判断《はんだん》した。","t":"긴급 정지가 처음이라면 사정을 이해할 수 있다. 한 건뿐이라면 모를까 이번에는 3주 만에 이미 네 번째다. 납품처가 항의하든 하지 않든 원인 재조사는 필요하다고 판단했다.","y":"명사·조건 표현 + ならいざ知らず · 앞의 참작 가능한 한 건과 실제 네 번째인 상황을 대비해요.","r":["첫 사건 뒤 같은 계열의 활동이 이어짐을 나타냅니다. 일련의 행사를 시작한다는 뜻으로 조건 대비가 약해져요.","학습 문형의 기본 쓰임은 ‘그때를 끝으로’입니다. 한 건을 공식 완료 기준으로 삼는 뜻이 아니에요.","","한 건도 예외가 없다는 말이면 첫 사고는 참작한다는 문장과 맞지 않아요."],"pg":483},"N1-03-Q01":{"id":"N1-03-Q01","lv":"N1","k":"문형 선택","s":"取引《とりひき》先《さき》に誤《あやま》った数値《すうち》を知《し》らせた。説明《せつめい》と訂正《ていせい》を（　）にはすまない。","ops":["せず","して","するず","しず"],"a":0,"f":"取引《とりひき》先《さき》に誤《あやま》った数値《すうち》を知《し》らせた。説明《せつめい》と訂正《ていせい》をせずにはすまない。","t":"거래처에 잘못된 수치를 알렸다. 설명하고 바로잡지 않을 수 없다.","y":"조치를 하지 않고서는 수습되지 않으며 する의 ず형은 せず예요.","r":["","て형은 부정 ず 역할을 할 수 없어요.","기본형 する에 그대로 ず를 붙이지 않아요.","する에 ず를 붙인 고정형은 せず예요."],"pg":484},"N1-03-Q02":{"id":"N1-03-Q02","lv":"N1","k":"문장 배열","s":"子《こ》どもたちに＿＿ ＿＿ ★ ＿＿。","ops":["いただいたことに","に堪《こら》えません","手《て》を差《さ》し伸《の》べて","感謝《かんしゃ》"],"a":3,"f":"子《こ》どもたちに手《て》を差《さ》し伸《の》べていただいたことに感謝《かんしゃ》に堪《こら》えません。","t":"아이들에게 도움을 베풀어 주신 데 깊이 감사드립니다.","y":"手を差し伸べて → いただいたことに → 感謝 → に堪えません 순서로 연결한다. ★는 3번째다. 수혜 사실 手を差し伸べていただいた 뒤에 태도를 感謝に堪えません으로 마무리해요.","r":["2번째 조각이다. 「手を差し伸べて」 바로 뒤에 온다.","4번째 조각이다. 「感謝」 바로 뒤에 온다.","1번째 조각이다. 「いただいたことに」 앞에서 시작한다.",""],"pg":484},"N1-03-Q03":{"id":"N1-03-Q03","lv":"N1","k":"문맥 연습","s":"被害《ひがい》報告《ほうこく》の数値《すうち》に誤《あやま》りがあり、その資料《しりょう》はすでに配布《はいふ》されている。提出《ていしゅつ》先《さき》に経緯《けいい》を説明《せつめい》せ（　）。数値《すうち》の訂正《ていせい》は必要《ひつよう》だが、現場《げんば》を収《おさ》めた添付《てんぷ》映像《えいぞう》の迫力《はくりょく》は、見《み》る人《ひと》に被害《ひがい》の大《おお》きさを想像《そうぞう》させずにはおかない。","ops":["ずにすんだ","ずにはいられない","ずにはすまない","きれない"],"a":2,"f":"被害《ひがい》報告《ほうこく》の数値《すうち》に誤《あやま》りがあり、その資料《しりょう》はすでに配布《はいふ》されている。提出《ていしゅつ》先《さき》に経緯《けいい》を説明《せつめい》せずにはすまない。数値《すうち》の訂正《ていせい》は必要《ひつよう》だが、現場《げんば》を収《おさ》めた添付《てんぷ》映像《えいぞう》の迫力《はくりょく》は、見《み》る人《ひと》に被害《ひがい》の大《おお》きさを想像《そうぞう》させずにはおかない。","t":"피해 보고의 수치에 오류가 있고 자료는 이미 배부됐다. 제출처에 경위를 설명하지 않을 수 없다. 수치 정정은 필요하지만 첨부된 현장 영상의 박진감은 보는 사람에게 피해 규모를 상상하게 한다.","y":"동사 ない형 앞부분 + ずにはすまない · する→せず · 자료까지 오류가 남아 있어 설명이 필요하다는 사후 책임을 말해요.","r":["설명하지 않아도 됐다는 반대 결론이에요.","화자의 감정 때문에 설명하고 싶은 문장이 아니라 외부 책임이 핵심이에요.","","설명 분량을 모두 소화 못 하는 능력 문제를 묻지 않아요."],"pg":484},"N1-04-Q01":{"id":"N1-04-Q01","lv":"N1","k":"문형 선택","s":"明文《めいぶん》化《か》された審査《しんさ》基準《きじゅん》（　）、この申請《しんせい》は対象《たいしょう》外《がい》と判断《はんだん》した。","ops":["を問《と》わず","に照《て》らして","に至《いた》るまで","に先立《さきだ》って"],"a":1,"f":"明文《めいぶん》化《か》された審査《しんさ》基準《きじゅん》に照《て》らして、この申請《しんせい》は対象《たいしょう》外《がい》と判断《はんだん》した。","t":"문서에 명시한 심사 기준에 비추어 이 신청은 대상에서 제외된다고 판단했다.","y":"기준 조항과 신청 사례를 대조해 적합성을 판단해요.","r":["차이를 구분 기준으로 삼지 않을 때 쓰는 「명사＋を問わず」입니다. 기준을 따지지 않고 판단하게 돼요.","","범위가 구체적인 말단에까지 미친다고 강조합니다. 일종의 마지막 범위를 포함하는 문장이 아니에요.","앞에 든 행위나 시점보다 먼저 뒤의 일을 합니다. 문서화된 기준보다 먼저 심사한다는 선후로 바뀌어요."],"pg":485},"N1-04-Q02":{"id":"N1-04-Q02","lv":"N1","k":"문장 배열","s":"彼《かれ》は＿＿ ＿＿ ★ ＿＿。","ops":["働《はたら》く","かたわら","編集《へんしゅう》者として","舞台《ぶたい》の脚本《きゃくほん》も書《か》いている"],"a":1,"f":"彼《かれ》は編集《へんしゅう》者《しゃ》として働《はたら》くかたわら舞台《ぶたい》の脚本《きゃくほん》も書《か》いている。","t":"그는 편집자로 일하는 한편 연극 대본도 쓰고 있다.","y":"編集者として → 働く → かたわら → 舞台の脚本も書いている 순서로 연결한다. ★는 3번째다. 직업에 해당하는 編集者として働く와 창작 활동을 かたわら로 이어요.","r":["2번째 조각이다. 「編集者として」 바로 뒤에 온다.","","1번째 조각이다. 「働く」 앞에서 시작한다.","4번째 조각이다. 「かたわら」 바로 뒤에 온다."],"pg":485},"N1-04-Q03":{"id":"N1-04-Q03","lv":"N1","k":"문맥 연습","s":"結果《けっか》を事前《じぜん》に公開《こうかい》し特定《とくてい》の応募《おうぼ》者《しゃ》に便宜《べんぎ》を図《はか》った。審査《しんさ》の公平《こうへい》さを守《まも》る責任者《せきにんしゃ》に（　）対応《たいおう》である。その重大《じゅうだい》さは経緯《けいい》を読《よ》めば明白《めいはく》で、改《あらた》めて論《ろん》じるまでもないだろう。","ops":["あらずにはすまない","あるまじき","即《そく》した","もとづく"],"a":1,"f":"結果《けっか》を事前《じぜん》に公開《こうかい》し特定《とくてい》の応募《おうぼ》者《しゃ》に便宜《べんぎ》を図《はか》った。審査《しんさ》の公平《こうへい》さを守《まも》る責任者《せきにんしゃ》にあるまじき対応《たいおう》である。その重大《じゅうだい》さは経緯《けいい》を読《よ》めば明白《めいはく》で、改《あらた》めて論《ろん》じるまでもないだろう。","t":"결과를 미리 공개해 특정 지원자에게 편의를 제공했다. 심사 공정성을 지킬 책임자로서 용납할 수 없는 대응이다. 사안의 중대성은 경위를 읽으면 명백해 새로 논할 필요까지는 없을 것이다.","y":"편의를 제공한 행동이 역할상 용납되지 않음을 나타내요.","r":["責任者に 연결되는 형태가 맞지 않고 対応을 꾸미지 못해요.","","책임자 역할에 맞는 대응이라고 하면 비판 내용과 반대예요.","책임자를 근거로 하는 조치라는 평가를 하지 않아요."],"pg":485},"N1-05-Q01":{"id":"N1-05-Q01","lv":"N1","k":"문형 선택","s":"当選《とうせん》を辞退《じたい》する方《ほう》の人数《にんずう》が分《わ》かり（　）、補欠《ほけつ》の方《ほう》にご案内《あんない》します。","ops":["そばから","が早《はや》いか","かと思《おも》いきや","次第《しだい》"],"a":3,"f":"当選《とうせん》を辞退《じたい》する方《ほう》の人数《にんずう》が分《わ》かり次第《しだい》、補欠《ほけつ》の方《ほう》にご案内《あんない》します。","t":"당첨을 사양하는 분의 수를 파악하는 대로 예비 당첨자에게 안내하겠습니다.","y":"동사 ます형의 어간 뒤 · 선행 작업이 끝나는 대로 할 일을 알리는 격식 있는 표현이에요.","r":["앞선 노력이 잇달아 무산됨. 앞 행동을 할 때마다 뒤의 일이 되풀이되어 그 성과가 무색해져요.","동작 직후의 실제 반응. 두 일이 거의 동시에 벌어진 장면을 생생하게 서술해요. 뒤에는 이미 일어난 행동이 잘 와요.","예측을 뒤집는 실제 전개. 그렇게 되리라는 예상부터 제시한 뒤 정반대이거나 뜻밖의 결과를 이어요.",""],"pg":486},"N1-05-Q02":{"id":"N1-05-Q02","lv":"N1","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿しまう。","ops":["貼《は》ったそばから、","吹《ふ》き込《こ》む雨《あめ》が","糊《のり》を流《なが》して","札《さつ》を"],"a":0,"f":"札《さつ》を貼《は》ったそばから、吹《ふ》き込《こ》む雨《あめ》が糊《のり》を流《なが》してしまう。","t":"표찰을 붙이는 족족 들이치는 비가 풀을 씻어 버린다.","y":"札を → 貼ったそばから、 → 吹き込む雨が → 糊を流して. 앞 행동을 할 때마다 뒤의 일이 되풀이되어 그 성과가 무색해져요.","r":["","3번째, 「貼ったそばから、」 다음, 「糊を流して」 앞에 온다.","4번째, 「吹き込む雨が」 다음에 온다.","1번째, 「貼ったそばから、」 앞에 온다."],"pg":486},"N1-05-Q03":{"id":"N1-05-Q03","lv":"N1","k":"문맥 연습","s":"演目《えんもく》の変更《へんこう》が相《あい》次《つ》ぎ、係《かかり》は時刻《じこく》表《ひょう》を書《か》き直《なお》す（　）、また訂正《ていせい》を求《もと》められた。 これでは開演《かいえん》に間《ま》に合《あ》わないかと思《おも》いきや、出演《しゅつえん》者《しゃ》も手分《てわ》けして案内《あんない》し、客《きゃく》は定刻《ていこく》までに着席《ちゃくせき》できた。","ops":["かと思《おも》いきや","次第《しだい》","そばから","が早《はや》いか"],"a":2,"f":"演目《えんもく》の変更《へんこう》が相《あい》次《つ》ぎ、係《かかり》は時刻《じこく》表《ひょう》を書《か》き直《なお》すそばから、また訂正《ていせい》を求《もと》められた。 これでは開演《かいえん》に間《ま》に合《あ》わないかと思《おも》いきや、出演《しゅつえん》者《しゃ》も手分《てわ》けして案内《あんない》し、客《きゃく》は定刻《ていこく》までに着席《ちゃくせき》できた。","t":"공연 종목이 잇따라 바뀌어 담당자는 시간표를 고치는 족족 또다시 정정해 달라는 요청을 받았다. 이래서는 공연 시작에 맞추지 못할 줄 알았더니 출연자들도 나눠서 안내한 덕에 관객은 정각까지 자리에 앉을 수 있었다.","y":"동사 기본형·た형 뒤 · 앞 행동을 할 때마다 뒤의 일이 되풀이되어 그 성과가 무색해져요.","r":["예측을 뒤집는 실제 전개. 그렇게 되리라는 예상부터 제시한 뒤 정반대이거나 뜻밖의 결과를 이어요.","완료 즉시 이행할 예정. 선행 작업이 끝나는 대로 할 일을 알리는 격식 있는 표현이에요.","","동작 직후의 실제 반응. 두 일이 거의 동시에 벌어진 장면을 생생하게 서술해요. 뒤에는 이미 일어난 행동이 잘 와요."],"pg":486},"N1-06-Q01":{"id":"N1-06-Q01","lv":"N1","k":"문형 선택","s":"一《いち》九《きゅう》八《はち》四《よん》年《ねん》の改修《かいしゅう》（　）、井戸《いど》の水位《すいい》を記《しる》す単位《たんい》が尺《さし》からメートルに変《か》わった。","ops":["に至《いた》っても","にして初《はじ》めて","を境《さかい》に","てからというもの"],"a":2,"f":"一《いち》九《きゅう》八《はち》四《よん》年《ねん》の改修《かいしゅう》を境《さかい》に、井戸《いど》の水位《すいい》を記《しる》す単位《たんい》が尺《さし》からメートルに変《か》わった。","t":"1984년 보수를 기점으로 우물 수위를 적는 단위가 척에서 미터로 바뀌었다.","y":"시점·사건을 나타내는 명사 뒤 · 그 사건을 기준으로 양상이 갈렸다고 서술해요. 전후의 대비가 핵심이에요.","r":["그때까지 이르고도 여전함. 이미 변화할 법한 데까지 이르렀는데도 이전 상태가 이어진다는 뜻이에요.","그 단계에서 비로소 실현됨. 쉽게 이르지 못한 수준이나 늦은 시점에서야 가능했다는 평가를 담아요.","","계기를 겪은 뒤 내내 지속됨. 한 사건 이후 행동이나 생활 전반에 뚜렷한 변화가 계속될 때 써요. で형 동사는 でから로 이어져요."],"pg":487},"N1-06-Q02":{"id":"N1-06-Q02","lv":"N1","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★記《しる》している。","ops":["潮《しお》の高《たか》さを","作家《さっか》は毎日《まいにち》","移住《いじゅう》してからというもの、","海辺《うみべ》に"],"a":0,"f":"海辺《うみべ》に移住《いじゅう》してからというもの、作家《さっか》は毎日《まいにち》潮《しお》の高《たか》さを記《しる》している。","t":"바닷가로 이주한 뒤로 작가는 매일 바닷물 높이를 기록하고 있다.","y":"海辺に → 移住してからというもの、 → 作家は毎日 → 潮の高さを. 한 사건 이후 행동이나 생활 전반에 뚜렷한 변화가 계속될 때 써요. で형 동사는 でから로 이어져요.","r":["","3번째, 「移住してからというもの、」 다음, 「潮の高さを」 앞에 온다.","2번째, 「海辺に」 다음, 「作家は毎日」 앞에 온다.","1번째, 「移住してからというもの、」 앞에 온다."],"pg":487},"N1-06-Q03":{"id":"N1-06-Q03","lv":"N1","k":"문맥 연습","s":"退任《たいにん》の日《ひ》（　）、館長《かんちょう》は寄贈《きぞう》者《しゃ》の名《な》を公《おおやけ》にしなかった。 実《じつ》は名《な》を伏《ふ》せられる仕組《しく》みを設《もう》けてからというもの、この館《やかた》への寄贈《きぞう》の申《もう》し出《で》は着実《ちゃくじつ》に増《ふ》えている。","ops":["にして初《はじ》めて","を境《さかい》に","てからというもの","に至《いた》っても"],"a":3,"f":"退任《たいにん》の日《ひ》に至《いた》っても、館長《かんちょう》は寄贈《きぞう》者《しゃ》の名《な》を公《おおやけ》にしなかった。 実《じつ》は名《な》を伏《ふ》せられる仕組《しく》みを設《もう》けてからというもの、この館《やかた》への寄贈《きぞう》の申《もう》し出《で》は着実《ちゃくじつ》に増《ふ》えている。","t":"퇴임하는 날이 됐는데도 관장은 기증자의 이름을 공개하지 않았다. 사실 이름을 밝히지 않아도 되는 제도를 도입한 뒤로 이 박물관에 기증하겠다는 제안은 꾸준히 늘고 있다.","y":"시점·단계를 가리키는 명사 뒤 · 이미 변화할 법한 데까지 이르렀는데도 이전 상태가 이어진다는 뜻이에요.","r":["그 단계에서 비로소 실현됨. 쉽게 이르지 못한 수준이나 늦은 시점에서야 가능했다는 평가를 담아요.","전후가 갈리는 분기점. 그 사건을 기준으로 양상이 갈렸다고 서술해요. 전후의 대비가 핵심이에요.","계기를 겪은 뒤 내내 지속됨. 한 사건 이후 행동이나 생활 전반에 뚜렷한 변화가 계속될 때 써요. で형 동사는 でから로 이어져요.",""],"pg":487},"N1-07-Q01":{"id":"N1-07-Q01","lv":"N1","k":"문형 선택","s":"事務《じむ》の（　）できると思《おも》って引《ひ》き受《う》けた司会《しかい》に、思《おも》わぬ準備《じゅんび》が要《い》った。","ops":["片手間《かたてま》に","かたがた","がてら","合間《あいま》を縫《ぬ》って"],"a":0,"f":"事務《じむ》の片手間《かたてま》にできると思《おも》って引《ひ》き受《う》けた司会《しかい》に、思《おも》わぬ準備《じゅんび》が要《い》った。","t":"사무를 보면서 곁다리로 할 수 있으리라 생각해 맡은 사회에 뜻밖에도 준비가 많이 필요했다.","y":"본업을 나타내는 명사＋の 뒤 · 주된 일이 따로 있고 남는 힘으로 다른 일을 한다는 뜻이에요. 일의 가치를 낮춰 들리게 할 때도 있어요.","r":["","공손하게 두 용건을 겸함. 상대에게 인사나 예의를 표하면서 다른 볼일도 겸한다는 격식 있는 말이에요.","한 활동을 겸해 다른 일도 함. 산책이나 구경 같은 활동을 즐기면서 이동해 다른 일도 할 때 자연스러워요.","빽빽한 일정의 틈을 활용함. 시간이 빠듯해도 짧은 틈을 어렵게 찾아 다른 일을 하는 노력을 드러내요."],"pg":488},"N1-07-Q02":{"id":"N1-07-Q02","lv":"N1","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★顔《かお》を出《だ》した。","ops":["彼《かれ》は一《いち》時間《じかん》だけ","娘《むすめ》の発表《はっぴょう》会《かい》に","出張《しゅっちょう》の合間《あいま》を縫《ぬ》って、","繁忙《はんぼう》期《き》の"],"a":1,"f":"繁忙《はんぼう》期《き》の出張《しゅっちょう》の合間《あいま》を縫《ぬ》って、彼《かれ》は一《いち》時間《じかん》だけ娘《むすめ》の発表《はっぴょう》会《かい》に顔《かお》を出《だ》した。","t":"그는 성수기 출장 일정의 틈을 내 한 시간만 딸의 발표회에 들렀다.","y":"繁忙期の → 出張の合間を縫って、 → 彼は一時間だけ → 娘の発表会に. 시간이 빠듯해도 짧은 틈을 어렵게 찾아 다른 일을 하는 노력을 드러내요.","r":["3번째, 「出張の合間を縫って、」 다음, 「娘の発表会に」 앞에 온다.","","2번째, 「繁忙期の」 다음, 「彼は一時間だけ」 앞에 온다.","1번째, 「出張の合間を縫って、」 앞에 온다."],"pg":488},"N1-07-Q03":{"id":"N1-07-Q03","lv":"N1","k":"문맥 연습","s":"満席《まんせき》続《つづ》きの二十《にじゅう》公演《こうえん》の合間《あいま》を縫《ぬ》って、座長《ざちょう》は一《いち》時間《じかん》だけ故郷《こきょう》に戻《もど》った。 亡《な》き恩師《おんし》のご家族《かぞく》へのご挨拶《あいさつ》（　）、初演《しょえん》の写真《しゃしん》をお届《とど》けするためだった。","ops":["合間《あいま》を縫《ぬ》って","かたがた","がてら","片手間《かたてま》に"],"a":1,"f":"満席《まんせき》続《つづ》きの二十《にじゅう》公演《こうえん》の合間《あいま》を縫《ぬ》って、座長《ざちょう》は一《いち》時間《じかん》だけ故郷《こきょう》に戻《もど》った。 亡《な》き恩師《おんし》のご家族《かぞく》へのご挨拶《あいさつ》かたがた、初演《しょえん》の写真《しゃしん》をお届《とど》けするためだった。","t":"좌장은 매진이 이어진 스무 차례의 빽빽한 공연 일정에서 간신히 한 시간을 내어 고향에 다녀왔다. 돌아가신 은사의 가족분들께 인사도 드릴 겸 초연 사진을 전해 드리기 위해서였다.","y":"인사·보고·감사 등의 명사 뒤 · 상대에게 인사나 예의를 표하면서 다른 볼일도 겸한다는 격식 있는 말이에요.","r":["빽빽한 일정의 틈을 활용함. 시간이 빠듯해도 짧은 틈을 어렵게 찾아 다른 일을 하는 노력을 드러내요.","","한 활동을 겸해 다른 일도 함. 산책이나 구경 같은 활동을 즐기면서 이동해 다른 일도 할 때 자연스러워요.","본업에 곁들여 여력을 들임. 주된 일이 따로 있고 남는 힘으로 다른 일을 한다는 뜻이에요. 일의 가치를 낮춰 들리게 할 때도 있어요."],"pg":488},"N1-08-Q01":{"id":"N1-08-Q01","lv":"N1","k":"문형 선택","s":"初《はじ》めての一人《ひとり》公演《こうえん》（　）、俳優《はいゆう》は舞台《ぶたい》袖《そで》で何《なん》度《ど》も靴《くつ》ひもを結《むす》び直《なお》した。","ops":["を限《かぎ》りに","を前に","を機《き》に","を限度《げんど》に"],"a":1,"f":"初《はじ》めての一人《ひとり》公演《こうえん》を前《まえ》に、俳優《はいゆう》は舞台《ぶたい》袖《そで》で何《なん》度《ど》も靴《くつ》ひもを結《むす》び直《なお》した。","t":"배우는 첫 단독 공연을 앞두고 무대 옆에서 몇 번이나 신발 끈을 다시 묶었다.","y":"다가올 행사·시점을 나타내는 명사 뒤 · 그 일이 아직 일어나지 않은 시점에서 준비나 긴장을 묘사해요.","r":["그때를 마지막으로 종료. 계속해 온 일 또는 관계가 지정한 때로 끝난다고 밝혀요.","","계기가 된 사건. 사건을 계기로 이후 습관·방침·관계가 달라졌음을 말해요.","허용하는 상한선. 기준 수량까지는 가능하지만 그 이상은 허용하지 않는다는 뜻이에요."],"pg":489},"N1-08-Q02":{"id":"N1-08-Q02","lv":"N1","k":"문장 배열","s":"病院《びょういん》への＿＿ ★ ＿＿ ＿＿。","ops":["始《はじ》まった","楽器《がっき》の寄贈《きぞう》","病棟《びょうとう》との交流《こうりゅう》が","を機《き》に、楽団《がくだん》と"],"a":3,"f":"病院《びょういん》への楽器《がっき》の寄贈《きぞう》を機《き》に、楽団《がくだん》と病棟《びょうとう》との交流《こうりゅう》が始《はじ》まった。","t":"병원에 악기를 기증한 일을 계기로 악단과 병동 사이에 교류가 시작됐다.","y":"楽器の寄贈 → を機に、楽団と → 病棟との交流が → 始まった. 사건을 계기로 이후 습관·방침·관계가 달라졌음을 말해요.","r":["4번째, 「病棟との交流が」 다음에 온다.","1번째, 「を機に、楽団と」 앞에 온다.","3번째, 「を機に、楽団と」 다음, 「始まった」 앞에 온다.",""],"pg":489},"N1-08-Q03":{"id":"N1-08-Q03","lv":"N1","k":"문맥 연습","s":"創立《そうりつ》五十《ごじゅう》周年《しゅうねん》の舞台《ぶたい》を限《かぎ》りに、わが社《しゃ》の人形《にんぎょう》劇団《げきだん》は活動《かつどう》を終《お》える。 その最終《さいしゅう》公演《こうえん》（　）、歴代《れきだい》の座員《ざいん》が古《ふる》い人形《にんぎょう》を抱《かか》えて集《あつ》まった。","ops":["を限《かぎ》りに","を限度《げんど》に","を問《と》わず","を前に"],"a":3,"f":"創立《そうりつ》五十《ごじゅう》周年《しゅうねん》の舞台《ぶたい》を限《かぎ》りに、わが社《しゃ》の人形《にんぎょう》劇団《げきだん》は活動《かつどう》を終《お》える。 その最終《さいしゅう》公演《こうえん》を前《まえ》に、歴代《れきだい》の座員《ざいん》が古《ふる》い人形《にんぎょう》を抱《かか》えて集《あつ》まった。","t":"창립 50주년 무대를 마지막으로 우리 회사 인형극단은 활동을 마친다. 그 마지막 공연을 앞두고 역대 단원들이 오래된 인형을 안고 모였다.","y":"다가올 행사·시점을 나타내는 명사 뒤 · 그 일이 아직 일어나지 않은 시점에서 준비나 긴장을 묘사해요.","r":["그때를 마지막으로 종료. 계속해 온 일 또는 관계가 지정한 때로 끝난다고 밝혀요.","허용하는 상한선. 기준 수량까지는 가능하지만 그 이상은 허용하지 않는다는 뜻이에요.","차이를 구분 기준으로 삼지 않을 때 쓰는 「명사＋を問わず」입니다. 조건에 관계없이 성립한다는 뜻입니다. 여기서는 최종 공연을 앞둔 시점을 말합니다.",""],"pg":489},"N1-09-Q01":{"id":"N1-09-Q01","lv":"N1","k":"문형 선택","s":"建《た》て替《か》え前《まえ》の家《いえ》の匂《にお》いを瓶《びん》に詰《つ》められる（　）、ひと瓶《びん》取《と》っておきたい。","ops":["ものなら","ばそれまでだ","ところで","とあれば"],"a":0,"f":"建《た》て替《か》え前《まえ》の家《いえ》の匂《にお》いを瓶《びん》に詰《つ》められるものなら、ひと瓶《びん》取《と》っておきたい。","t":"새로 짓기 전 집의 냄새를 병에 담을 수만 있다면 한 병 간직하고 싶다.","y":"가능 동사·가능 표현 기본형 뒤 · 어렵다는 것을 알면서도 만일 가능하다면 그렇게 하고 싶다는 마음을 말해요.","r":["","한 번 그러면 더 도리가 없음. 어떤 조건이 성립하면 더는 회복하거나 손쓸 여지가 없다는 종결감을 줘요.","해 보아도 결과가 달라지지 않음. 어떤 행동을 가정해도 소용없거나 한계가 있음을 뒤에서 밝혀요.","특별한 사정이나 조건이 성립한다면 뒤와 같이 하겠다는 뜻입니다. 특별한 사정이라면 기꺼이 행동. 평소라면 하지 않을 일도 그 사정을 생각하면 감수한다는 태도를 나타내요."],"pg":490},"N1-09-Q02":{"id":"N1-09-Q02","lv":"N1","k":"문장 배열","s":"筆跡《ひっせき》から＿＿ ★ ＿＿ ＿＿。","ops":["手紙《てがみ》を","筆圧《ひつあつ》まで復元《ふくげん》できる","一《いち》度《ど》なぞってみたい","ものなら、祖母《そぼ》の書《か》いた"],"a":3,"f":"筆跡《ひっせき》から筆圧《ひつあつ》まで復元《ふくげん》できるものなら、祖母《そぼ》の書《か》いた手紙《てがみ》を一《いち》度《ど》なぞってみたい。","t":"필체에서 필압까지 복원할 수만 있다면 할머니가 쓴 편지를 한 번 따라 써 보고 싶다.","y":"筆圧まで復元できる → ものなら、祖母の書いた → 手紙を → 一度なぞってみたい. 어렵다는 것을 알면서도 만일 가능하다면 그렇게 하고 싶다는 마음을 말해요.","r":["3번째, 「ものなら、祖母の書いた」 다음, 「一度なぞってみたい」 앞에 온다.","1번째, 「ものなら、祖母の書いた」 앞에 온다.","4번째, 「手紙を」 다음에 온다.",""],"pg":490},"N1-09-Q03":{"id":"N1-09-Q03","lv":"N1","k":"문맥 연습","s":"先代《せんだい》が最初《さいしょ》に焼《や》いた皿《さら》を探《さが》し出《だ》せる（　）、展覧《てんらん》会《かい》の中心《ちゅうしん》に据《す》えたい。 その持《も》ち主《ぬし》が遠《とお》い島《しま》にいるとあれば、学芸《がくげい》員《いん》の私《わたくし》が直接《ちょくせつ》会《あ》いに行《い》く。","ops":["とあれば","ものなら","ところで","ばそれまでだ"],"a":1,"f":"先代《せんだい》が最初《さいしょ》に焼《や》いた皿《さら》を探《さが》し出《だ》せるものなら、展覧《てんらん》会《かい》の中心《ちゅうしん》に据《す》えたい。 その持《も》ち主《ぬし》が遠《とお》い島《しま》にいるとあれば、学芸《がくげい》員《いん》の私《わたくし》が直接《ちょくせつ》会《あ》いに行《い》く。","t":"선대가 처음 구운 접시를 찾아낼 수만 있다면 전시의 중심에 놓고 싶다. 그 접시를 소장한 사람이 먼 섬에 있다면 학예사인 내가 직접 만나러 가겠다.","y":"가능 동사·가능 표현 기본형 뒤 · 어렵다는 것을 알면서도 만일 가능하다면 그렇게 하고 싶다는 마음을 말해요.","r":["특별한 사정이나 조건이 성립한다면 뒤와 같이 하겠다는 뜻입니다. 특별한 사정이라면 기꺼이 행동. 평소라면 하지 않을 일도 그 사정을 생각하면 감수한다는 태도를 나타내요.","","해 보아도 결과가 달라지지 않음. 어떤 행동을 가정해도 소용없거나 한계가 있음을 뒤에서 밝혀요.","한 번 그러면 더 도리가 없음. 어떤 조건이 성립하면 더는 회복하거나 손쓸 여지가 없다는 종결감을 줘요."],"pg":490},"N1-10-Q01":{"id":"N1-10-Q01","lv":"N1","k":"문형 선택","s":"「参加費を材料費だけにするなら引き受けます」。主催者がこの要求を受け入れたので、職人は参加費を材料費だけにすること（　）、体験会の講師を引き受けた。","ops":["を皮切りに","をよそに","を条件に","を余儀なくされ"],"a":2,"f":"「参加費を材料費だけにするなら引き受けます」。主催者がこの要求を受け入れたので、職人は参加費を材料費だけにすることを条件に、体験会の講師を引き受けた。","t":"“참가비를 재료비만큼만 받는다면 맡겠습니다.” 주최 측이 이 요구를 받아들여 장인은 참가비를 재료비로 한정하는 조건으로 체험 수업 강사를 맡았다.","y":"「なら」로 내건 요구를 상대가 수락했다. 동사구를 こと로 명사화하고 「を条件に」를 붙여 강사직을 맡기 위한 구체적인 조건을 나타낸다.","r":["첫 행사를 시작으로 뒤따르는 일련의 활동이 있어야 하는데, 여기서는 수락의 조건을 밝힌다.","타인의 기대나 우려를 아랑곳하지 않는다는 뜻이다. 주최 측은 요구를 받아들였다.","","어쩔 수 없이 떠밀린 상황과 달리 장인이 직접 요구를 내걸었다."],"pg":491},"N1-10-Q02":{"id":"N1-10-Q02","lv":"N1","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★遅《おく》らせる。","ops":["凍結《とうけつ》の程度《ていど》いかんによっては、","運搬《うんぱん》路《ろ》の","半日《はんにち》","家具《かぐ》の搬入《はんにゅう》を"],"a":2,"f":"運搬《うんぱん》路《ろ》の凍結《とうけつ》の程度《ていど》いかんによっては、家具《かぐ》の搬入《はんにゅう》を半日《はんにち》遅《おく》らせる。","t":"운반로 결빙 정도에 따라서는 가구 반입을 반나절 늦춘다.","y":"運搬路の → 凍結の程度いかんによっては、 → 家具の搬入を → 半日. 앞 항목의 내용이나 정도가 달라지면 특정 조치가 필요할 수도 있음을 말해요.","r":["2번째, 「運搬路の」 다음, 「家具の搬入を」 앞에 온다.","1번째, 「凍結の程度いかんによっては、」 앞에 온다.","","3번째, 「凍結の程度いかんによっては、」 다음, 「半日」 앞에 온다."],"pg":491},"N1-10-Q03":{"id":"N1-10-Q03","lv":"N1","k":"문맥 연습","s":"校舎《こうしゃ》の耐震《たいしん》調査《ちょうさ》の結果《けっか》（　）、秋《あき》の文化《ぶんか》祭《さい》は会場《かいじょう》を移《うつ》す可能《かのう》性《せい》がある。 ただし会場《かいじょう》をめぐる協議《きょうぎ》の結論《けつろん》のいかんにかかわらず、応募《おうぼ》作品《さくひん》はすべて審査《しんさ》する。","ops":["いかんにかかわらず","を条件《じょうけん》に","いかんによっては","を前提《ぜんてい》に"],"a":2,"f":"校舎《こうしゃ》の耐震《たいしん》調査《ちょうさ》の結果《けっか》いかんによっては、秋《あき》の文化《ぶんか》祭《さい》は会場《かいじょう》を移《うつ》す可能《かのう》性《せい》がある。 ただし会場《かいじょう》をめぐる協議《きょうぎ》の結論《けつろん》のいかんにかかわらず、応募《おうぼ》作品《さくひん》はすべて審査《しんさ》する。","t":"교사 내진 조사 결과에 따라서는 가을 문화제가 장소를 옮길 수도 있다. 다만 행사장 협의 결과와 무관하게 응모 작품은 전부 심사한다.","y":"기준이 되는 명사·명사＋の 뒤 · 앞 항목의 내용이나 정도가 달라지면 특정 조치가 필요할 수도 있음을 말해요.","r":["결과를 따지지 않고 동일 적용. 해당 항목의 내용이 어떻게 나오든 뒤의 방침에는 영향이 없음을 밝혀요.","상대에게 요구하는 명시적 조건. 허가·대여·합의 등을 해 주는 데 필요한 조건을 제시해요.","","검토의 출발점으로 놓는 가정. 계획이나 계산에서 일단 성립한다고 보거나 예정한 사실을 가리켜요."],"pg":491},"N1-11-Q01":{"id":"N1-11-Q01","lv":"N1","k":"문형 선택","s":"古《ふる》い帳面《ちょうづら》を解読《かいどく》する根気《こんき》（　）、失《うしな》われた染料《せんりょう》の配合《はいごう》にはたどり着《つ》けない。","ops":["なくしては","あっての","ならではの","にしては"],"a":0,"f":"古《ふる》い帳面《ちょうづら》を解読《かいどく》する根気《こんき》なくしては、失《うしな》われた染料《せんりょう》の配合《はいごう》にはたどり着《つ》けない。","t":"옛 장부를 해독할 끈기가 없이는 사라진 염료 배합비를 알아낼 수 없다.","y":"불가결한 요소를 나타내는 명사 뒤 · 주로 뒤에 부정·불가능 표현을 놓아 필수 조건을 역으로 밝혀요.","r":["","있어야 성립하는 가치. 앞의 존재나 협력이 있어야 뒤의 활동이나 자리가 의미를 가진다고 봐요.","그 주체만의 특색. 다른 대상에서는 좀처럼 얻기 어려운 특유의 경험이나 장점을 나타내요.","기준에서 벗어난 정도. 앞 항목에서 통상 기대하는 수준과 실제 성질의 차이를 짚어요."],"pg":492},"N1-11-Q02":{"id":"N1-11-Q02","lv":"N1","k":"문장 배열","s":"住民《じゅうみん》からの＿＿ ＿＿ ★ ＿＿。","ops":["資料《しりょう》提供《ていきょう》","描《か》き直《なお》すことはできない","なくしては、空襲《くうしゅう》前の","地図《ちず》を"],"a":3,"f":"住民《じゅうみん》からの資料《しりょう》提供《ていきょう》なくしては、空襲《くうしゅう》前《まえ》の地図《ちず》を描《か》き直《なお》すことはできない。","t":"주민들의 자료 제공 없이는 공습 전 지도를 다시 그릴 수 없다.","y":"資料提供 → なくしては、空襲前の → 地図を → 描き直すことはできない. 주로 뒤에 부정·불가능 표현을 놓아 필수 조건을 역으로 밝혀요.","r":["1번째, 「なくしては、空襲前の」 앞에 온다.","4번째, 「地図を」 다음에 온다.","2번째, 「資料提供」 다음, 「地図を」 앞에 온다.",""],"pg":492},"N1-11-Q03":{"id":"N1-11-Q03","lv":"N1","k":"문맥 연습","s":"子《こ》どもの描《えが》いた図《ず》（　）、配水《はいすい》管《かん》の位置《いち》まで驚《おどろ》くほど正確《せいかく》だ。 床下《ゆかした》で水音《みずおと》を聞《き》いて育《そだ》った子《こ》ならではの観察《かんさつ》が、この図《ず》には生《い》きている。","ops":["ならではの","なくしては","あっての","にしては"],"a":3,"f":"子《こ》どもの描《えが》いた図《ず》にしては、配水《はいすい》管《かん》の位置《いち》まで驚《おどろ》くほど正確《せいかく》だ。 床下《ゆかした》で水音《みずおと》を聞《き》いて育《そだ》った子《こ》ならではの観察《かんさつ》が、この図《ず》には生《い》きている。","t":"아이가 그린 도면치고는 배수관 위치까지 놀랍도록 정확하다. 마룻바닥 밑의 물소리를 들으며 자란 아이만의 관찰이 이 도면에 살아 있다.","y":"명사·보통형 뒤 · 앞 항목에서 통상 기대하는 수준과 실제 성질의 차이를 짚어요.","r":["그 주체만의 특색. 다른 대상에서는 좀처럼 얻기 어려운 특유의 경험이나 장점을 나타내요.","없으면 성립할 수 없는 조건. 주로 뒤에 부정·불가능 표현을 놓아 필수 조건을 역으로 밝혀요.","있어야 성립하는 가치. 앞의 존재나 협력이 있어야 뒤의 활동이나 자리가 의미를 가진다고 봐요.",""],"pg":492},"N1-12-Q01":{"id":"N1-12-Q01","lv":"N1","k":"문형 선택","s":"遠《とお》くの鳥《とり》を識別《しきべつ》する力《ちから》では、どんな双眼《そうがん》鏡《きょう》も熟練《じゅくれん》の案内《あんない》人《にん》の経験《けいけん》（　）。","ops":["には及《およ》ばない","にも増《ま》して","に劣《おと》らず","にひきかえ"],"a":0,"f":"遠《とお》くの鳥《とり》を識別《しきべつ》する力《ちから》では、どんな双眼《そうがん》鏡《きょう》も熟練《じゅくれん》の案内《あんない》人《にん》の経験《けいけん》には及《およ》ばない。","t":"멀리 있는 새를 식별하는 능력에서는 어떤 쌍안경도 노련한 안내인의 경험에 미치지 못한다.","y":"비교 대상 명사 뒤 · 현재 이야기하는 쪽의 정도·능력 등이 기준만큼 높지 못하다고 밝혀요.","r":["","기준보다 한층 더함. 이미 정도가 큰 기준을 넘어 더 심하거나 강함을 강조해요.","그에 못지않은 수준. 비교 대상이 뛰어남을 인정하면서 다른 쪽도 그만큼 뛰어나다고 봐요.","두 대상의 대조적인 모습. 앞뒤 대상에 현저한 차이가 있을 때 대조를 부각해요. 반드시 수치상의 우열을 뜻하지는 않아요."],"pg":493},"N1-12-Q02":{"id":"N1-12-Q02","lv":"N1","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★及《およ》ばない。","ops":["あの俳優《はいゆう》の声《こえ》には","機械《きかい》の朗読《ろうどく》は","豊《ゆた》かさという点《てん》では、","表情《ひょうじょう》の"],"a":0,"f":"表情《ひょうじょう》の豊《ゆた》かさという点《てん》では、機械《きかい》の朗読《ろうどく》はあの俳優《はいゆう》の声《こえ》には及《およ》ばない。","t":"표현의 풍부함이라는 면에서 기계의 낭독은 그 배우의 목소리에 미치지 못한다.","y":"表情の → 豊かさという点では、 → 機械の朗読は → あの俳優の声には. 현재 이야기하는 쪽의 정도·능력 등이 기준만큼 높지 못하다고 밝혀요.","r":["","3번째, 「豊かさという点では、」 다음, 「あの俳優の声には」 앞에 온다.","2번째, 「表情の」 다음, 「機械の朗読は」 앞에 온다.","1번째, 「豊かさという点では、」 앞에 온다."],"pg":493},"N1-12-Q03":{"id":"N1-12-Q03","lv":"N1","k":"문맥 연습","s":"搬入《はんにゅう》口《くち》の騒《さわ》がしさ（　）、病棟《びょうとう》に続《つづ》く廊下《ろうか》はしんと静《しず》かだった。 その静《しず》けさの中《なか》では、いつにも増《ま》して台車《だいしゃ》の車輪《しゃりん》がきしむ音《おと》が気《き》になった。","ops":["には及《およ》ばない","にひきかえ","にも増《ま》して","に劣《おと》らず"],"a":1,"f":"搬入《はんにゅう》口《くち》の騒《さわ》がしさにひきかえ、病棟《びょうとう》に続《つづ》く廊下《ろうか》はしんと静《しず》かだった。 その静《しず》けさの中《なか》では、いつにも増《ま》して台車《だいしゃ》の車輪《しゃりん》がきしむ音《おと》が気《き》になった。","t":"하역장의 소란스러움과 대조적으로 병동으로 이어지는 복도는 고요했다. 그 고요함 속에서는 어느 때보다도 손수레 바퀴가 삐걱대는 소리가 신경 쓰였다.","y":"대조할 명사·절＋の 뒤 · 앞뒤 대상에 현저한 차이가 있을 때 대조를 부각해요. 반드시 수치상의 우열을 뜻하지는 않아요.","r":["비교 대상의 수준에 못 미침. 현재 이야기하는 쪽의 정도·능력 등이 기준만큼 높지 못하다고 밝혀요.","","기준보다 한층 더함. 이미 정도가 큰 기준을 넘어 더 심하거나 강함을 강조해요.","그에 못지않은 수준. 비교 대상이 뛰어남을 인정하면서 다른 쪽도 그만큼 뛰어나다고 봐요."],"pg":493},"N1-13-Q01":{"id":"N1-13-Q01","lv":"N1","k":"문형 선택","s":"展示《てんじ》を企画《きかく》した私《わたくし》（　）、最後《さいご》の手紙《てがみ》が二《に》重《じゅう》底《てい》にあるとは気《き》づかなかった。","ops":["にとどまらず","はおろか","に至《いた》っては","でさえ"],"a":3,"f":"展示《てんじ》を企画《きかく》した私《わたくし》でさえ、最後《さいご》の手紙《てがみ》が二《に》重《じゅう》底《てい》にあるとは気《き》づかなかった。","t":"전시를 기획한 나조차 마지막 편지가 이중 바닥 안에 있는 줄 몰랐다.","y":"명사 뒤 · 그러지 않을 듯한 대상도 같은 상황에 들어간다는 뜻이에요.","r":["영향 범위가 다른 곳까지 확대. 한 분야나 대상에서 그치지 않고 더 넓은 범위로 퍼져 나감을 나타내요.","더 기본적인 것조차 충족 못 함. 앞의 높은 기준은 말할 것도 없고 더 낮은 기준조차 안 된다고 강조해요. 뒤에 も·すら가 잘 와요.","특히 심한 사례로 초점을 이동. 여러 사례 중 유독 두드러지는 대상에 관해 별도의 논평을 이어요.",""],"pg":494},"N1-13-Q02":{"id":"N1-13-Q02","lv":"N1","k":"문장 배열","s":"地元《じもと》の＿＿ ＿＿ ★ ＿＿。","ops":["でさえ、この","蔵書《ぞうしょ》印《いん》の持《も》ち主《ぬし》を","古書《こしょ》店主《てんしゅ》","知《し》らなかった"],"a":1,"f":"地元《じもと》の古書《こしょ》店主《てんしゅ》でさえ、この蔵書《ぞうしょ》印《いん》の持《も》ち主《ぬし》を知《し》らなかった。","t":"지역 헌책방 주인조차 이 장서인의 주인을 몰랐다.","y":"古書店主 → でさえ、この → 蔵書印の持ち主を → 知らなかった. 그러지 않을 듯한 대상도 같은 상황에 들어간다는 뜻이에요.","r":["2번째, 「古書店主」 다음, 「蔵書印の持ち主を」 앞에 온다.","","1번째, 「でさえ、この」 앞에 온다.","4번째, 「蔵書印の持ち主を」 다음에 온다."],"pg":494},"N1-13-Q03":{"id":"N1-13-Q03","lv":"N1","k":"문맥 연습","s":"発案《はつあん》当時《とうじ》は、提案《ていあん》した生徒《せいと》本人《ほんにん》（　）他校《たこう》がまねするとは思《おも》っていなかった。 ところが取《と》り組《く》みは学校《がっこう》にとどまらず、近所《きんじょ》の食堂《しょくどう》にまで広《ひろ》まった。","ops":["に至《いた》っては","にとどまらず","はおろか","でさえ"],"a":3,"f":"発案《はつあん》当時《とうじ》は、提案《ていあん》した生徒《せいと》本人《ほんにん》でさえ他校《たこう》がまねするとは思《おも》っていなかった。 ところが取《と》り組《く》みは学校《がっこう》にとどまらず、近所《きんじょ》の食堂《しょくどう》にまで広《ひろ》まった。","t":"처음 아이디어가 나왔을 때는 제안한 학생 본인조차 다른 학교가 따라 할 줄 몰랐다. 그런데 이 활동은 학교에 그치지 않고 인근 식당에까지 퍼졌다.","y":"명사 뒤 · 그러지 않을 듯한 대상도 같은 상황에 들어간다는 뜻이에요.","r":["특히 심한 사례로 초점을 이동. 여러 사례 중 유독 두드러지는 대상에 관해 별도의 논평을 이어요.","영향 범위가 다른 곳까지 확대. 한 분야나 대상에서 그치지 않고 더 넓은 범위로 퍼져 나감을 나타내요.","더 기본적인 것조차 충족 못 함. 앞의 높은 기준은 말할 것도 없고 더 낮은 기준조차 안 된다고 강조해요. 뒤에 も·すら가 잘 와요.",""],"pg":494},"N1-14-Q01":{"id":"N1-14-Q01","lv":"N1","k":"문형 선택","s":"普段《ふだん》は預《あず》け直《なお》しが必要《ひつよう》だが、乗《の》り継《つ》ぎ客《きゃく》の大型《おおがた》荷物《にもつ》（　）通《とお》しで扱《あつか》う。","ops":["を除《のぞ》いて","に限《かぎ》っては","をおいて","に限《かぎ》ったことではない"],"a":1,"f":"普段《ふだん》は預《あず》け直《なお》しが必要《ひつよう》だが、乗《の》り継《つ》ぎ客《きゃく》の大型《おおがた》荷物《にもつ》に限《かぎ》っては通《とお》しで扱《あつか》う。","t":"보통은 다시 부쳐야 하지만 환승객의 대형 수하물에 한해서는 목적지까지 한 번에 처리한다.","y":"명사 뒤 · 다른 대상에 대한 일반 원칙에서 바로 앞의 대상만 따로 떼어 말해요.","r":["앞 명사를 범위에서 제외하는 표현입니다. 명시한 예외를 뺌. 지정한 항목을 전체 범위에서 제외하고 나머지에 대해 서술해요.","","그 밖에 다른 대안이 없음. 뒤에서 다른 대안을 부정하여 앞의 인물·시점·방법이 유일하다고 강조해요.","문제가 다른 대상에도 공통됨. 앞 대상에만 특유한 현상이 아니라 다른 대상에도 두루 나타남을 설명해요."],"pg":495},"N1-14-Q02":{"id":"N1-14-Q02","lv":"N1","k":"문장 배열","s":"同《おな》じ苗字《みょうじ》が多《おお》くて＿＿ ★ ＿＿ ＿＿。","ops":["に限《かぎ》ったことではない","取《と》り違《ちが》えるのは、","この島《しま》","宛先《あてさき》を"],"a":1,"f":"同《おな》じ苗字《みょうじ》が多《おお》くて宛先《あてさき》を取《と》り違《ちが》えるのは、この島《しま》に限《かぎ》ったことではない。","t":"같은 성씨가 많아 수신처를 혼동하는 건 이 섬에만 국한된 일이 아니다.","y":"宛先を → 取り違えるのは、 → この島 → に限ったことではない. 앞 대상에만 특유한 현상이 아니라 다른 대상에도 두루 나타남을 설명해요.","r":["4번째, 「この島」 다음에 온다.","","3번째, 「取り違えるのは、」 다음, 「に限ったことではない」 앞에 온다.","1번째, 「取り違えるのは、」 앞에 온다."],"pg":495},"N1-14-Q03":{"id":"N1-14-Q03","lv":"N1","k":"문맥 연습","s":"消《き》えた土地《とち》の呼《よ》び名《な》を地図《ちず》に書《か》き戻《もど》す試《こころ》みは、この村《むら》に限《かぎ》ったことではない。 しかしこの浜《はま》の昔《むかし》の名《な》をすべて覚《おぼ》えている人《ひと》は、祖母《そぼ》（　）ほかにいない。","ops":["に限《かぎ》ったことではない","をおいて","に限《かぎ》っては","を除《のぞ》いて"],"a":1,"f":"消《き》えた土地《とち》の呼《よ》び名《な》を地図《ちず》に書《か》き戻《もど》す試《こころ》みは、この村《むら》に限《かぎ》ったことではない。 しかしこの浜《はま》の昔《むかし》の名《な》をすべて覚《おぼ》えている人《ひと》は、祖母《そぼ》をおいてほかにいない。","t":"사라진 지명을 지도에 되살리는 시도는 이 마을에만 국한되지 않는다. 하지만 이 바닷가의 옛 이름을 모두 기억하는 사람은 할머니밖에 없다.","y":"독보적인 대상 뒤＋ほかに·いない 등 · 뒤에서 다른 대안을 부정하여 앞의 인물·시점·방법이 유일하다고 강조해요.","r":["문제가 다른 대상에도 공통됨. 앞 대상에만 특유한 현상이 아니라 다른 대상에도 두루 나타남을 설명해요.","","해당 대상에만 예외 적용. 다른 대상에 대한 일반 원칙에서 바로 앞의 대상만 따로 떼어 말해요.","앞 명사를 범위에서 제외하는 표현입니다. 명시한 예외를 뺌. 지정한 항목을 전체 범위에서 제외하고 나머지에 대해 서술해요."],"pg":495},"N1-15-Q01":{"id":"N1-15-Q01","lv":"N1","k":"문형 선택","s":"地元《じもと》出身《しゅっしん》の囲碁《いご》棋士《きし》の初《はつ》防衛《ぼうえい》戦《せん》（　）、公民《こうみん》館《かん》に大《おお》きな解説《かいせつ》用《よう》の碁盤《ごばん》が用意《ようい》された。","ops":["を問《と》わず","にかこつけて","とあって","ばこそ"],"a":2,"f":"地元《じもと》出身《しゅっしん》の囲碁《いご》棋士《きし》の初《はつ》防衛《ぼうえい》戦《せん》とあって、公民《こうみん》館《かん》に大《おお》きな解説《かいせつ》用《よう》の碁盤《ごばん》が用意《ようい》された。","t":"고향 출신 바둑 기사의 첫 방어전이라 공민관에 해설용 대형 바둑판이 마련됐다.","y":"명사·보통형 뒤 · 행사나 이례적인 사정 때문에 사람들이 보인 반응을 서술해요.","r":["차이를 구분 기준으로 삼지 않을 때 쓰는 「명사＋を問わず」입니다. 어떤 조건을 고려하지 않을 때 쓰입니다. 방어전이 열리는 특별한 사정이 큰 바둑판을 준비한 이유입니다.","구실을 대어 다른 목적을 달성. 명목상의 이유와 실제 목적이 다르다는 비판적 시각을 담아요.","","바로 그것이 진짜 동기. 행동을 오해하는 상대에게 실제 동기를 강조할 때 잘 쓰여요."],"pg":496},"N1-15-Q02":{"id":"N1-15-Q02","lv":"N1","k":"문장 배열","s":"技《わざ》の継承《けいしょう》を＿＿ ＿＿ ★ ＿＿。","ops":["真剣《しんけん》に考《かんが》えれ","ばこそ、記録《きろく》の","公開《こうかい》を","求《もと》めるのです"],"a":2,"f":"技《わざ》の継承《けいしょう》を真剣《しんけん》に考《かんが》えればこそ、記録《きろく》の公開《こうかい》を求《もと》めるのです。","t":"기술 전승을 진지하게 생각하기 때문에야말로 기록 공개를 요구하는 것입니다.","y":"真剣に考えれ → ばこそ、記録の → 公開を → 求めるのです. 행동을 오해하는 상대에게 실제 동기를 강조할 때 잘 쓰여요.","r":["1번째, 「ばこそ、記録の」 앞에 온다.","2번째, 「真剣に考えれ」 다음, 「公開を」 앞에 온다.","","4번째, 「公開を」 다음에 온다."],"pg":496},"N1-15-Q03":{"id":"N1-15-Q03","lv":"N1","k":"문맥 연습","s":"今年《ことし》は流星《りゅうせい》群《ぐん》の極大《きょくだい》が新月《しんげつ》と重《かさ》なるとあって、小《ちい》さな観測《かんそく》所《しょ》にも予約《よやく》が殺到《さっとう》した。 街《まち》の明《あ》かりが届《とど》かない（　）、この観測《かんそく》所《しょ》には遠方《えんぽう》からも人《ひと》が来《く》る。","ops":["ばこそ","にもかかわらず","ゆえに","にかこつけて"],"a":2,"f":"今年《ことし》は流星《りゅうせい》群《ぐん》の極大《きょくだい》が新月《しんげつ》と重《かさ》なるとあって、小《ちい》さな観測《かんそく》所《しょ》にも予約《よやく》が殺到《さっとう》した。 街《まち》の明《あ》かりが届《とど》かないゆえに、この観測《かんそく》所《しょ》には遠方《えんぽう》からも人《ひと》が来《く》る。","t":"올해는 유성우 극대기가 신월과 겹쳐 작은 관측소에도 예약이 쇄도했다. 도시 불빛이 닿지 않기 때문에 이 관측소에는 먼 곳에서도 사람들이 찾아온다.","y":"명사＋の·보통형·な형용사＋である 뒤 · 글이나 논증에서 앞 사실로 인해 뒤 결과가 생겼음을 격식 있게 밝혀요.","r":["바로 그것이 진짜 동기. 행동을 오해하는 상대에게 실제 동기를 강조할 때 잘 쓰여요.","앞의 조건에서 예상되는 것과 뒤의 실제 결과가 어긋날 때 씁니다. 예상과 다른 결과를 이어요. 도시의 빛이 닿지 않아 관측소에 사람들이 모인다는 인과 흐름입니다.","","구실을 대어 다른 목적을 달성. 명목상의 이유와 실제 목적이 다르다는 비판적 시각을 담아요."],"pg":496},"N1-16-Q01":{"id":"N1-16-Q01","lv":"N1","k":"문형 선택","s":"老《お》いた旅人《たびびと》は国境《こっきょう》ごとの険《けわ》しい峠《とうげ》（　）歩《ある》き抜《ぬ》き、ようやく故郷《こきょう》に戻《もど》った。","ops":["に甘《あま》んじて","をものともせず","をよそに","も顧《かえり》みず"],"a":1,"f":"老《お》いた旅人《たびびと》は国境《こっきょう》ごとの険《けわ》しい峠《とうげ》をものともせず歩《ある》き抜《ぬ》き、ようやく故郷《こきょう》に戻《もど》った。","t":"늙은 여행자는 국경마다 있는 험한 고개도 거뜬히 넘으며 걸어 마침내 고향에 돌아왔다.","y":"장애·난관을 나타내는 명사 뒤 · 장애가 진행을 막지 못했다는 사실이나 주체의 기개를 강조해요.","r":["불리한 처지를 감수함. 만족스럽지 못한 대우나 결과를 받아들이는 태도를 말해요.","","주변의 반응·상황을 개의치 않고 뒤의 행동을 한다는 뜻입니다. 주변의 반응을 아랑곳하지 않음. 주변 사정과 주체의 행동을 나란히 놓되 주체가 거기에 휘둘리지 않는 모습을 그려요.","자신에게 닥칠 위험도 돌보지 않음. 자기 안전이나 이해를 돌아볼 겨를도 없이 행동에 나선다는 뜻이에요."],"pg":497},"N1-16-Q02":{"id":"N1-16-Q02","lv":"N1","k":"문장 배열","s":"旧式《きゅうしき》の道具《どうぐ》しかないという★ ＿＿ ＿＿ ＿＿。","ops":["をものともせず、職人《しょくにん》は","仕上《しあ》げた","不利《ふり》","薄《うす》い器《うつわ》を"],"a":2,"f":"旧式《きゅうしき》の道具《どうぐ》しかないという不利《ふり》をものともせず、職人《しょくにん》は薄《うす》い器《うつわ》を仕上《しあ》げた。","t":"장인은 낡은 도구밖에 없다는 불리함도 거뜬히 이겨 내며 얇은 그릇을 완성했다.","y":"不利 → をものともせず、職人は → 薄い器を → 仕上げた. 장애가 진행을 막지 못했다는 사실이나 주체의 기개를 강조해요.","r":["2번째, 「不利」 다음, 「薄い器を」 앞에 온다.","4번째, 「薄い器を」 다음에 온다.","","3번째, 「をものともせず、職人は」 다음, 「仕上げた」 앞에 온다."],"pg":497},"N1-16-Q03":{"id":"N1-16-Q03","lv":"N1","k":"문맥 연습","s":"若手《わかて》奏者《そうしゃ》は長《なが》らく下積《したづ》みの待遇《たいぐう》（　）、客《きゃく》の来《こ》ない日《ひ》も腕《うで》を磨《みが》いた。 初《はつ》の独演《どくえん》では、古《ふる》いピアノの不調《ふちょう》をものともせず長《なが》い曲《きょく》を弾《ひ》き切《き》った。","ops":["に甘《あま》んじて","をものともせず","をよそに","も顧《かえり》みず"],"a":0,"f":"若手《わかて》奏者《そうしゃ》は長《なが》らく下積《したづ》みの待遇《たいぐう》に甘《あま》んじて、客《きゃく》の来《こ》ない日《ひ》も腕《うで》を磨《みが》いた。 初《はつ》の独演《どくえん》では、古《ふる》いピアノの不調《ふちょう》をものともせず長《なが》い曲《きょく》を弾《ひ》き切《き》った。","t":"젊은 연주자는 오래도록 말단 대우를 감수하며 관객이 없는 날에도 기량을 갈고닦았다. 첫 독주회에서는 낡은 피아노의 이상도 거뜬히 이겨 내며 긴 곡을 끝까지 연주했다.","y":"낮은 지위·대우 등 명사 뒤 · 만족스럽지 못한 대우나 결과를 받아들이는 태도를 말해요.","r":["","장애를 대수롭지 않게 이겨 냄. 장애가 진행을 막지 못했다는 사실이나 주체의 기개를 강조해요.","주변의 반응·상황을 개의치 않고 뒤의 행동을 한다는 뜻입니다. 주변의 반응을 아랑곳하지 않음. 주변 사정과 주체의 행동을 나란히 놓되 주체가 거기에 휘둘리지 않는 모습을 그려요.","자신에게 닥칠 위험도 돌보지 않음. 자기 안전이나 이해를 돌아볼 겨를도 없이 행동에 나선다는 뜻이에요."],"pg":497},"N1-17-Q01":{"id":"N1-17-Q01","lv":"N1","k":"문형 선택","s":"記録《きろく》の保管《ほかん》者《しゃ》（　）者《もの》には、消《け》さなかった理由《りゆう》を説明《せつめい》する責務《せきむ》もある。","ops":["ともあろう","としたことが","ときたら","たる"],"a":3,"f":"記録《きろく》の保管《ほかん》者《しゃ》たる者《もの》には、消《け》さなかった理由《りゆう》を説明《せつめい》する責務《せきむ》もある。","t":"기록 보관자라는 지위에 있는 이에게는 지우지 않은 이유를 설명할 책무도 있다.","y":"직위·역할 명사 뒤＋者 등 · 그 신분에 있는 사람에게 기대되는 자세나 규범을 격식 있게 말해요.","r":["기대가 높은 사람의 잘못을 질타. 그만한 위치에 있는 사람의 행동치고는 믿기 어렵다고 강하게 평가해요.","평소답지 않은 실수에 놀람. 그 사람이라면 하지 않을 실수라는 놀람이나 자책을 드러내요.","못마땅한 대상을 꺼내 푸념. 그 사람이나 물건을 화제로 올려 불평하거나 기막혀하는 구어 표현이에요.",""],"pg":498},"N1-17-Q02":{"id":"N1-17-Q02","lv":"N1","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★確認《かくにん》する。","ops":["舞台《ぶたい》の","自分《じぶん》の目《め》で","責任者《せきにんしゃ》たる","者《もの》は退場《たいじょう》口《くち》を"],"a":1,"f":"舞台《ぶたい》の責任者《せきにんしゃ》たる者《もの》は退場《たいじょう》口《くち》を自分《じぶん》の目《め》で確認《かくにん》する。","t":"무대 책임자라면 퇴장구를 제 눈으로 확인한다.","y":"舞台の → 責任者たる → 者は退場口を → 自分の目で. 그 신분에 있는 사람에게 기대되는 자세나 규범을 격식 있게 말해요.","r":["1번째, 「責任者たる」 앞에 온다.","","2번째, 「舞台の」 다음, 「者は退場口を」 앞에 온다.","3번째, 「責任者たる」 다음, 「自分の目で」 앞에 온다."],"pg":498},"N1-17-Q03":{"id":"N1-17-Q03","lv":"N1","k":"문맥 연습","s":"祖父《そふ》の古《ふる》い鞄《かばん》（　）、開《あ》けるたびにどこかの留《と》め金《がね》が外《はず》れるのよ。 修理《しゅうり》屋《や》の私《わたくし》としたことが、最後《さいご》はその留《と》め金《がね》まで机《つくえ》の下《した》に飛《と》ばしてしまった。","ops":["としたことが","ときたら","ともあろう","たる"],"a":1,"f":"祖父《そふ》の古《ふる》い鞄《かばん》ときたら、開《あ》けるたびにどこかの留《と》め金《がね》が外《はず》れるのよ。 修理《しゅうり》屋《や》の私《わたくし》としたことが、最後《さいご》はその留《と》め金《がね》まで机《つくえ》の下《した》に飛《と》ばしてしまった。","t":"할아버지의 낡은 가방은 정말, 열 때마다 어딘가의 걸쇠가 빠진다니까. 수리공인 내가 어쩌자고 마지막에는 그 걸쇠까지 책상 밑으로 튕겨 보냈다.","y":"화제로 삼는 명사 뒤 · 그 사람이나 물건을 화제로 올려 불평하거나 기막혀하는 구어 표현이에요.","r":["평소답지 않은 실수에 놀람. 그 사람이라면 하지 않을 실수라는 놀람이나 자책을 드러내요.","","기대가 높은 사람의 잘못을 질타. 그만한 위치에 있는 사람의 행동치고는 믿기 어렵다고 강하게 평가해요.","역할에 걸맞은 자격과 책무. 그 신분에 있는 사람에게 기대되는 자세나 규범을 격식 있게 말해요."],"pg":498},"N1-18-Q01":{"id":"N1-18-Q01","lv":"N1","k":"문형 선택","s":"複数《ふくすう》の観察《かんさつ》が一致《いっち》して初《はじ》めて、公表《こうひょう》に踏《ふ》み切《き》る（　）根拠《こんきょ》になる。","ops":["に越《こ》したことはない","には及《およ》ばない","には当《あ》たらない","に足《た》る"],"a":3,"f":"複数《ふくすう》の観察《かんさつ》が一致《いっち》して初《はじ》めて、公表《こうひょう》に踏《ふ》み切《き》るに足《た》る根拠《こんきょ》になる。","t":"여러 관찰이 일치해야 비로소 공표에 나설 만한 근거가 된다.","y":"동사 기본형·사실성 명사 뒤＋명사 · 신뢰·경청 등의 판단을 뒷받침할 만큼 충분한 성질이 뒤 명사에 있음을 나타내요.","r":["가능하다면 그렇게 하는 편이 가장 좋다고 평가합니다. 가능하면 그쪽이 가장 바람직함. 반드시 그렇지 않아도 되지만 현실적으로 그 선택이 더 좋다는 권고예요.","수고를 들여 그 행동을 할 필요 없음. 상대의 행동이나 절차를 생략해도 된다고 격식 있게 말해요. 비교 대상 앞의 명사 용법과 구별해요.","그런 반응을 보일 사안이 아님. 놀라거나 비난할 정도는 아니라며 판단의 강도를 낮춰요.",""],"pg":499},"N1-18-Q02":{"id":"N1-18-Q02","lv":"N1","k":"문장 배열","s":"写本《しゃほん》の保管《ほかん》場所《ばしょ》は、★ ＿＿ ＿＿ ＿＿。","ops":["少《すく》ない","に越《こ》したことはない","温度《おんど》の","変動《へんどう》が"],"a":2,"f":"写本《しゃほん》の保管《ほかん》場所《ばしょ》は、温度《おんど》の変動《へんどう》が少《すく》ないに越《こ》したことはない。","t":"필사본 보관 장소는 온도 변화가 적은 편이 가장 좋다.","y":"温度の → 変動が → 少ない → に越したことはない. 반드시 그렇지 않아도 되지만 현실적으로 그 선택이 더 좋다는 권고예요.","r":["3번째, 「変動が」 다음, 「に越したことはない」 앞에 온다.","4번째, 「少ない」 다음에 온다.","","2번째, 「温度の」 다음, 「少ない」 앞에 온다."],"pg":499},"N1-18-Q03":{"id":"N1-18-Q03","lv":"N1","k":"문맥 연습","s":"今《いま》届《とど》いた写真《しゃしん》だけでは、その蔵《くら》を重要《じゅうよう》文化《ぶんか》財《ざい》に指定《してい》する（　）資料《しりょう》とは言《い》えない。 ただし現地《げんち》調査《ちょうさ》の日程《にってい》は既《すで》に決《き》まっているので、再度《さいど》申請《しんせい》するには及《およ》ばない。","ops":["には及《およ》ばない","には当《あ》たらない","に越《こ》したことはない","に足《た》る"],"a":3,"f":"今《いま》届《とど》いた写真《しゃしん》だけでは、その蔵《くら》を重要《じゅうよう》文化《ぶんか》財《ざい》に指定《してい》するに足《た》る資料《しりょう》とは言《い》えない。 ただし現地《げんち》調査《ちょうさ》の日程《にってい》は既《すで》に決《き》まっているので、再度《さいど》申請《しんせい》するには及《およ》ばない。","t":"방금 도착한 사진만으로는 그 창고를 중요 문화재로 지정할 만한 자료라고 볼 수 없다. 다만 현장 조사 일정은 이미 정해졌으니 다시 신청할 필요는 없다.","y":"동사 기본형·사실성 명사 뒤＋명사 · 신뢰·경청 등의 판단을 뒷받침할 만큼 충분한 성질이 뒤 명사에 있음을 나타내요.","r":["수고를 들여 그 행동을 할 필요 없음. 상대의 행동이나 절차를 생략해도 된다고 격식 있게 말해요. 비교 대상 앞의 명사 용법과 구별해요.","그런 반응을 보일 사안이 아님. 놀라거나 비난할 정도는 아니라며 판단의 강도를 낮춰요.","가능하다면 그렇게 하는 편이 가장 좋다고 평가합니다. 가능하면 그쪽이 가장 바람직함. 반드시 그렇지 않아도 되지만 현실적으로 그 선택이 더 좋다는 권고예요.",""],"pg":499},"N1-19-Q01":{"id":"N1-19-Q01","lv":"N1","k":"문형 선택","s":"鑑定人は二つの印影を重ね、断言した。「縁の小さな欠けまで一致する。疑う余地はない。二通の封に使われたのは同じ印章（　）。」","ops":["とは考えにくい","に相違ない","とは限らない","かもしれない"],"a":1,"f":"鑑定人は二つの印影を重ね、断言した。「縁の小さな欠けまで一致する。疑う余地はない。二通の封に使われたのは同じ印章に相違ない。」","t":"감정인은 두 인영을 겹쳐 보고 단언했다. “가장자리의 작은 흠까지 일치한다. 의심할 여지가 없다. 두 통을 봉할 때 쓴 것은 분명 같은 도장이다.”","y":"명사 「印章」 뒤에서 확신을 나타낸다. 「断言した」와 「疑う余地はない」는 판단의 강도가 단순한 추측을 넘어섰음을 보여 준다.","r":["같은 도장일 가능성이 낮다는 방향으로 추론을 뒤집는다.","","반례가 있을 여지를 남기면 의심할 여지가 없다는 바로 앞의 단언과 충돌한다.","가능성을 열어 두는 데 그쳐 감정인의 단정적인 태도를 살리지 못한다."],"pg":500},"N1-19-Q02":{"id":"N1-19-Q02","lv":"N1","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★とみられる。","ops":["移《うつ》された","埠頭《ふとう》は一《いち》度《ど》東《ひがし》へ","層《そう》が途切《とぎ》れる位置《いち》から、","砂《すな》の"],"a":0,"f":"砂《すな》の層《そう》が途切《とぎ》れる位置《いち》から、埠頭《ふとう》は一《いち》度《ど》東《ひがし》へ移《うつ》されたとみられる。","t":"모래층이 끊기는 위치로 미루어 부두는 한 차례 동쪽으로 옮겨졌던 것으로 추정된다.","y":"砂の → 層が途切れる位置から、 → 埠頭は一度東へ → 移された. 보도·분석에서 관찰 근거가 지시하는 판단을 거리를 두어 전해요.","r":["","3번째, 「層が途切れる位置から、」 다음, 「移された」 앞에 온다.","2번째, 「砂の」 다음, 「埠頭は一度東へ」 앞에 온다.","1번째, 「層が途切れる位置から、」 앞에 온다."],"pg":500},"N1-19-Q03":{"id":"N1-19-Q03","lv":"N1","k":"문맥 연습","s":"左端《ひだりはし》の文字《もじ》を上下《じょうげ》逆《ぎゃく》に刻《きざ》むのは伯父《おじ》だけだ。この版木《はんぎ》は伯父《おじ》の作《さく》（　）。 初《はじ》めて遺作《いさく》に触《ふ》れた従姉《じゅうし》の胸《むね》の内《うち》は、幼《おさな》い日《ひ》の二人《ふたり》を思《おも》えば想像《そうぞう》にかたくない。","ops":["にかたくない","やもしれない","に相違《そうい》ない","とみられる"],"a":2,"f":"左端《ひだりはし》の文字《もじ》を上下《じょうげ》逆《ぎゃく》に刻《きざ》むのは伯父《おじ》だけだ。この版木《はんぎ》は伯父《おじ》の作《さく》に相違《そうい》ない。 初《はじ》めて遺作《いさく》に触《ふ》れた従姉《じゅうし》の胸《むね》の内《うち》は、幼《おさな》い日《ひ》の二人《ふたり》を思《おも》えば想像《そうぞう》にかたくない。","t":"맨 왼쪽 글자를 거꾸로 새기는 사람은 큰아버지뿐이다. 이 판목은 큰아버지 작품이 틀림없다. 처음 아버지의 유작을 만진 사촌 언니의 마음은 어린 시절 부녀의 모습을 생각하면 어렵지 않게 짐작할 수 있다.","y":"명사·보통형 뒤 · 여러 단서를 토대로 화자가 틀림없다고 단정할 때 쓰는 격식 있는 말이에요.","r":["사정이나 심정을 어렵지 않게 헤아림. 정황을 고려하면 당사자의 마음이나 당시 상황을 쉽게 상상할 수 있다는 뜻이에요.","어쩌면 그럴 가능성. 가능성을 조심스럽게 남기는 다소 예스러운 표현으로 확정된 사실에는 어울리지 않아요.","","근거를 둔 잠정적 추정. 보도·분석에서 관찰 근거가 지시하는 판단을 거리를 두어 전해요."],"pg":500},"N1-20-Q01":{"id":"N1-20-Q01","lv":"N1","k":"문형 선택","s":"先週開店した食堂は宣伝を一切していない。ところが、初めて訪れた客が口をそろえて褒め、近所ではもう、あの店は豆料理が抜群にうまい（　）。","ops":["とは到底思えない","と言われて久しい","ともっぱらの評判だ","という触れ込みだ"],"a":2,"f":"先週開店した食堂は宣伝を一切していない。ところが、初めて訪れた客が口をそろえて褒め、近所ではもう、あの店は豆料理が抜群にうまいともっぱらの評判だ。","t":"지난주 문을 연 식당은 홍보를 전혀 하지 않았다. 그런데 처음 방문한 손님들이 입을 모아 칭찬해 동네에서는 벌써 그 집 콩 요리가 기막히게 맛있다고 소문이 자자하다.","y":"보통형 「うまい」에 인용의 と가 이어진다. 손님들이 자발적으로 같은 평가를 내리고 그 평이 동네에 퍼졌다.","r":["화자가 맛을 강하게 의심하는 말이다. 손님들 사이에서 퍼진 평가를 전달하는 흐름이 끊긴다.","그렇게 불린 지 오래되었다는 뜻이어서 개업한 지 일주일이라는 정보에 맞지 않는다.","","가게 등이 미리 내세운 홍보 문구를 뜻한다. 홍보를 전혀 하지 않았다는 첫 문장과 어긋난다."],"pg":501},"N1-20-Q02":{"id":"N1-20-Q02","lv":"N1","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿ともっぱらの評判《ひょうばん》だ。","ops":["研《と》ぎ師《し》は、刃先《はさき》を","見《み》ただけで持《も》ち主《ぬし》の癖《くせ》が","あの若《わか》い","分《わ》かる"],"a":0,"f":"あの若《わか》い研《と》ぎ師《し》は、刃先《はさき》を見《み》ただけで持《も》ち主《ぬし》の癖《くせ》が分《わ》かるともっぱらの評判《ひょうばん》だ。","t":"저 젊은 연마공은 칼끝만 보고도 주인의 버릇을 안다고 평판이 자자하다.","y":"あの若い → 研ぎ師は、刃先を → 見ただけで持ち主の癖が → 分かる. 많은 사람이 요즘 대상을 그렇게 평가한다는 뜻이에요. 역사적 전승을 말하는 형식과 달라요.","r":["","3번째, 「研ぎ師は、刃先を」 다음, 「分かる」 앞에 온다.","1번째, 「研ぎ師は、刃先を」 앞에 온다.","4번째, 「見ただけで持ち主の癖が」 다음에 온다."],"pg":501},"N1-20-Q03":{"id":"N1-20-Q03","lv":"N1","k":"문맥 연습","s":"村《むら》の最初《さいしょ》の窯《かま》では、海《うみ》から運《はこ》んだ塩《しお》を釉薬《ゆうやく》に入《い》れた（　）。 この伝承《でんしょう》にちなんだ新作《しんさく》の器《うつわ》は、海辺《うみべ》の青《あお》を再現《さいげん》したという触《ふ》れ込《こ》みだ。","ops":["と伝《つた》えられている","ともっぱらの評判《ひょうばん》だ","と言《い》われて久《ひさ》しい","という触《ふ》れ込《こ》みだ"],"a":0,"f":"村《むら》の最初《さいしょ》の窯《かま》では、海《うみ》から運《はこ》んだ塩《しお》を釉薬《ゆうやく》に入《い》れたと伝《つた》えられている。 この伝承《でんしょう》にちなんだ新作《しんさく》の器《うつわ》は、海辺《うみべ》の青《あお》を再現《さいげん》したという触《ふ》れ込《こ》みだ。","t":"마을의 첫 가마에서는 바다에서 온 소금을 유약에 넣었다고 전해진다. 이 전승에서 착안한 신작 그릇은 바닷가의 푸른빛을 재현했다고 선전한다.","y":"보통형 뒤 · 출처를 특정하지 않은 채 세대를 거쳐 전하는 이야기나 기록을 소개해요.","r":["","널리 퍼진 평판. 많은 사람이 요즘 대상을 그렇게 평가한다는 뜻이에요. 역사적 전승을 말하는 형식과 달라요.","그런 지적이 나온 지 오래됨. 평가나 문제 제기의 내용보다 그 말이 오랫동안 이어졌다는 점을 부각해요.","제공자가 내세운 선전 내용. 상품·공연 등의 장점으로 내세우는 설명을 전달해요. 실제 사실과 차이가 나는 문맥에도 써요."],"pg":501},"N1-21-Q01":{"id":"N1-21-Q01","lv":"N1","k":"문형 선택","s":"手紙《てがみ》は何《なん》度《ど》も読《よ》み返《かえ》された（　）、折《お》り目《め》だけが白《しろ》く擦《す》れていた。","ops":["かのように","んばかりに","とばかりに","と見《み》えて"],"a":3,"f":"手紙《てがみ》は何《なん》度《ど》も読《よ》み返《かえ》されたと見《み》えて、折《お》り目《め》だけが白《しろ》く擦《す》れていた。","t":"편지를 여러 번 다시 읽었던 모양으로 접힌 부분만 하얗게 닳아 있었다.","y":"보통형 뒤 · 앞은 화자가 미루어 본 사정, 뒤는 추정의 단서가 된 관찰이에요.","r":["마치 실제로 그러한 듯한 비유. 사실 여부와 별개로 어떤 상태를 다른 장면에 빗대 묘사해요.","금방이라도 그럴 듯한 극도. 실제로 그 행동이 일어났다고 단정하지 않으면서 그에 가까운 격렬한 정도를 그려요.","말 대신 몸짓으로 의도를 보임. 실제로 입 밖에 내지 않아도 그런 말을 하는 것처럼 행동했음을 나타내요.",""],"pg":502},"N1-21-Q02":{"id":"N1-21-Q02","lv":"N1","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★声《こえ》をかけた。","ops":["昨日《きのう》別《わか》れたばかりであるかのように、","彼女《かのじょ》は","十《じゅう》年《ねん》ぶりの","友《とも》に"],"a":3,"f":"彼女《かのじょ》は昨日《きのう》別《わか》れたばかりであるかのように、十《じゅう》年《ねん》ぶりの友《とも》に声《こえ》をかけた。","t":"그녀는 어제 막 헤어진 것처럼 십 년 만에 만난 친구에게 말을 걸었다.","y":"彼女は → 昨日別れたばかりであるかのように、 → 十年ぶりの → 友に. 사실 여부와 별개로 어떤 상태를 다른 장면에 빗대 묘사해요.","r":["2번째, 「彼女は」 다음, 「十年ぶりの」 앞에 온다.","1번째, 「昨日別れたばかりであるかのように、」 앞에 온다.","3번째, 「昨日別れたばかりであるかのように、」 다음, 「友に」 앞에 온다.",""],"pg":502},"N1-21-Q03":{"id":"N1-21-Q03","lv":"N1","k":"문맥 연습","s":"小鳥《ことり》は人《ひと》の動《うご》きに慣《な》れている（　）、私《わたくし》が近《ちか》づいても逃《に》げない。 それどころか、ここは自分《じぶん》の席《せき》だとばかりに、私《わたくし》の鞄《かばん》の上《うえ》で羽《はね》を繕《つくろ》い始《はじ》めた。","ops":["と見《み》えて","かのように","んばかりに","とばかりに"],"a":0,"f":"小鳥《ことり》は人《ひと》の動《うご》きに慣《な》れていると見《み》えて、私《わたくし》が近《ちか》づいても逃《に》げない。 それどころか、ここは自分《じぶん》の席《せき》だとばかりに、私《わたくし》の鞄《かばん》の上《うえ》で羽《はね》を繕《つくろ》い始《はじ》めた。","t":"작은 새는 사람의 움직임에 익숙한 모양으로 내가 다가가도 달아나지 않는다. 오히려 여기가 제 자리라는 듯 내 가방 위에서 깃털을 다듬기 시작했다.","y":"보통형 뒤 · 앞은 화자가 미루어 본 사정, 뒤는 추정의 단서가 된 관찰이에요.","r":["","마치 실제로 그러한 듯한 비유. 사실 여부와 별개로 어떤 상태를 다른 장면에 빗대 묘사해요.","금방이라도 그럴 듯한 극도. 실제로 그 행동이 일어났다고 단정하지 않으면서 그에 가까운 격렬한 정도를 그려요.","말 대신 몸짓으로 의도를 보임. 실제로 입 밖에 내지 않아도 그런 말을 하는 것처럼 행동했음을 나타내요."],"pg":502},"N1-22-Q01":{"id":"N1-22-Q01","lv":"N1","k":"문형 선택","s":"借《か》りたばかりの道具《どうぐ》を無断《むだん》で貸《か》し直《なお》すなんて、無《む》神経《しんけい》（　）。","ops":["にもほどがある","きらいがある","の至《いた》りだ","極《きわ》まりない"],"a":0,"f":"借《か》りたばかりの道具《どうぐ》を無断《むだん》で貸《か》し直《なお》すなんて、無《む》神経《しんけい》にもほどがある。","t":"빌린 지 얼마 안 된 도구를 멋대로 다시 빌려주다니 무신경에도 정도가 있다.","y":"명사·보통형＋の 등 뒤 · 너무 심하다는 질책이므로 한도를 넘어 버린 구체적 행동과 잘 결합해요.","r":["","바람직하지 않은 경향. 경험상 되풀이되는 좋지 않은 성향을 완곡히 지적해요.","격식을 갖춘 감정의 극점. 화자 자신이 느끼는 영광이나 부끄러움 등의 극진한 심정을 밝혀요.","성질이 더할 나위 없이 강함. 불쾌·위험·무례 등 부정적 평가를 강하게 단정해요."],"pg":503},"N1-22-Q02":{"id":"N1-22-Q02","lv":"N1","k":"문장 배열","s":"先輩《せんぱい》方の作品《さくひん》と＿＿ ＿＿ ★ ＿＿。","ops":["感激《かんげき》","の至《いた》りだ","展示《てんじ》していただけるとは、","並《なら》べて拙作《せっさく》を"],"a":0,"f":"先輩《せんぱい》方《ほう》の作品《さくひん》と並《なら》べて拙作《せっさく》を展示《てんじ》していただけるとは、感激《かんげき》の至《いた》りだ。","t":"선배들의 작품과 나란히 제 작품을 전시해 주신다니 감격할 따름이다.","y":"並べて拙作を → 展示していただけるとは、 → 感激 → の至りだ. 화자 자신이 느끼는 영광이나 부끄러움 등의 극진한 심정을 밝혀요.","r":["","4번째, 「感激」 다음에 온다.","2번째, 「並べて拙作を」 다음, 「感激」 앞에 온다.","1번째, 「展示していただけるとは、」 앞에 온다."],"pg":503},"N1-22-Q03":{"id":"N1-22-Q03","lv":"N1","k":"문맥 연습","s":"資料《しりょう》を返《かえ》してほしいという手紙《てがみ》を半年《はんとし》も放置《ほうち》するとは、不《ふ》誠実《せいじつ》（　）。 そのうえ返送《へんそう》料《りょう》まで請求《せいきゅう》するなど、身勝手《みがって》にもほどがある。","ops":["きらいがある","の至《いた》りだ","極《きわ》まりない","にもほどがある"],"a":2,"f":"資料《しりょう》を返《かえ》してほしいという手紙《てがみ》を半年《はんとし》も放置《ほうち》するとは、不《ふ》誠実《せいじつ》極《きわ》まりない。 そのうえ返送《へんそう》料《りょう》まで請求《せいきゅう》するなど、身勝手《みがって》にもほどがある。","t":"자료를 돌려 달라는 편지를 반년이나 방치하다니 지극히 불성실하다. 게다가 반송료까지 청구하다니 제멋대로 구는 것도 정도가 있다.","y":"な형용사 어간 등 평가를 담은 말 뒤 · 불쾌·위험·무례 등 부정적 평가를 강하게 단정해요.","r":["바람직하지 않은 경향. 경험상 되풀이되는 좋지 않은 성향을 완곡히 지적해요.","격식을 갖춘 감정의 극점. 화자 자신이 느끼는 영광이나 부끄러움 등의 극진한 심정을 밝혀요.","","허용할 수 있는 정도를 넘음. 너무 심하다는 질책이므로 한도를 넘어 버린 구체적 행동과 잘 결합해요."],"pg":503},"N1-23-Q01":{"id":"N1-23-Q01","lv":"N1","k":"문형 선택","s":"仕上《しあ》げの鍋《なべ》を任《まか》された弟《おとうと》が火《ひ》加減《かげん》を間違《まちが》えないか、気《き》になっ（　）。","ops":["てならない","てやまない","てはばからない","に忍《しの》びない"],"a":0,"f":"仕上《しあ》げの鍋《なべ》を任《まか》された弟《おとうと》が火《ひ》加減《かげん》を間違《まちが》えないか、気《き》になってならない。","t":"마지막 냄비를 맡은 동생이 불 조절을 잘못하지 않을까 자꾸 신경 쓰여 견딜 수 없다.","y":"의도해서 품은 소망보다 저절로 일어나 가라앉지 않는 감정이나 인상에 써요.","r":["","간절한 바람·애정이 지속됨. 기원이나 존경처럼 오래가는 적극적 감정을 격식 있게 나타내요. 동사에 따라 でやまない도 써요.","거리낌 없이 공개적으로 말함. 남의 눈치를 보지 않고 대담하게 단언하거나 행동한다는 평가예요.","감정이나 양심 때문에 차마 그 행동을 하기 어렵다는 뜻입니다. 마음이 아파 차마 하지 못함. 능력이 부족한 것이 아니라 정서적 저항 때문에 보고 듣거나 어떤 행동을 하기 어렵다고 해요."],"pg":504},"N1-23-Q02":{"id":"N1-23-Q02","lv":"N1","k":"문장 배열","s":"評論《ひょうろん》家《か》は＿＿ ＿＿ ★ ＿＿。","ops":["今《こん》世紀《せいき》の","この一《いち》点《てん》だけが","断《だん》じてはばからない","傑作《けっさく》だと"],"a":3,"f":"評論《ひょうろん》家《か》はこの一《いち》点《てん》だけが今《こん》世紀《せいき》の傑作《けっさく》だと断《だん》じてはばからない。","t":"평론가는 오직 이 한 작품만이 금세기의 걸작이라고 서슴없이 단언한다.","y":"この一点だけが → 今世紀の → 傑作だと → 断じてはばからない. 남의 눈치를 보지 않고 대담하게 단언하거나 행동한다는 평가예요.","r":["2번째, 「この一点だけが」 다음, 「傑作だと」 앞에 온다.","1번째, 「今世紀の」 앞에 온다.","4번째, 「傑作だと」 다음에 온다.",""],"pg":504},"N1-23-Q03":{"id":"N1-23-Q03","lv":"N1","k":"문맥 연습","s":"演出《えんしゅつ》家《か》は、客席《きゃくせき》を半分《はんぶん》に減《へ》らしても表現《ひょうげん》は譲《ゆず》らないと明言《めいげん》してはばからない。 私《わたくし》は、そうした挑戦《ちょうせん》が小《ちい》さな劇場《げきじょう》でも報《むく》われることを願《ねが》っ（　）。","ops":["てならない","てやまない","てはばからない","に忍《しの》びない"],"a":1,"f":"演出《えんしゅつ》家《か》は、客席《きゃくせき》を半分《はんぶん》に減《へ》らしても表現《ひょうげん》は譲《ゆず》らないと明言《めいげん》してはばからない。 私《わたくし》は、そうした挑戦《ちょうせん》が小《ちい》さな劇場《げきじょう》でも報《むく》われることを願《ねが》ってやまない。","t":"연출가는 객석을 절반으로 줄여도 표현은 양보하지 않겠다고 거리낌 없이 밝힌다. 나는 그런 도전이 작은 극장에서도 결실을 맺기를 간절히 바란다.","y":"기원이나 존경처럼 오래가는 적극적 감정을 격식 있게 나타내요. 동사에 따라 でやまない도 써요.","r":["저절로 드는 심정을 억누르기 어려움. 의도해서 품은 소망보다 저절로 일어나 가라앉지 않는 감정이나 인상에 써요.","","거리낌 없이 공개적으로 말함. 남의 눈치를 보지 않고 대담하게 단언하거나 행동한다는 평가예요.","감정이나 양심 때문에 차마 그 행동을 하기 어렵다는 뜻입니다. 마음이 아파 차마 하지 못함. 능력이 부족한 것이 아니라 정서적 저항 때문에 보고 듣거나 어떤 행동을 하기 어렵다고 해요."],"pg":504},"N1-24-Q01":{"id":"N1-24-Q01","lv":"N1","k":"문형 선택","s":"長《なが》い沈黙《ちんもく》を同意《どうい》として記《しる》すのは、発言《はつげん》しなかった人《ひと》の意思《いし》を作《つく》ること（　）。","ops":["にほかならない","と言《い》っても過言《かごん》ではない","とも言《い》い切《き》れない","にすぎない"],"a":0,"f":"長《なが》い沈黙《ちんもく》を同意《どうい》として記《しる》すのは、発言《はつげん》しなかった人《ひと》の意思《いし》を作《つく》ることにほかならない。","t":"긴 침묵을 동의로 기록하는 행위는 바로 발언하지 않은 사람의 의사를 만들어 내는 일이다.","y":"명사·명사화한 절 뒤 · 결과의 본질이나 진정한 원인을 한 가지로 짚어 강하게 단정해요.","r":["","강하게 말해도 과장이 아님. 강한 표현을 제시한 뒤 그만큼 평가할 근거가 충분하다고 말해요.","단정하기에는 근거가 부족함. 어느 한쪽이라고 단정할 수 없는 여지를 남겨요.","정도나 범위가 앞 내용에 지나지 않음을 나타냅니다. 그 정도에 불과함. 기대보다 작거나 제한된 사실임을 드러내어 과도한 해석을 줄여요."],"pg":505},"N1-24-Q02":{"id":"N1-24-Q02","lv":"N1","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★にほかならない。","ops":["農家《のうか》が","次代《じだい》に託《たく》すこと","種《しゅ》を分《わ》け合《あ》う行為《こうい》は、","土地《とち》の記憶《きおく》を"],"a":1,"f":"農家《のうか》が種《たね》を分《わ》け合《あ》う行為《こうい》は、土地《とち》の記憶《きおく》を次代《じだい》に託《たく》すことにほかならない。","t":"농가가 씨앗을 나누는 행위는 바로 땅의 기억을 다음 세대에 맡기는 일이다.","y":"農家が → 種を分け合う行為は、 → 土地の記憶を → 次代に託すこと. 결과의 본질이나 진정한 원인을 한 가지로 짚어 강하게 단정해요.","r":["1번째, 「種を分け合う行為は、」 앞에 온다.","","2번째, 「農家が」 다음, 「土地の記憶を」 앞에 온다.","3번째, 「種を分け合う行為は、」 다음, 「次代に託すこと」 앞에 온다."],"pg":505},"N1-24-Q03":{"id":"N1-24-Q03","lv":"N1","k":"문맥 연습","s":"失《うしな》われた音《おと》を復元《ふくげん》できたのは、蓄音《ちくおん》機《き》を手入《てい》れし続《つづ》けた住民《じゅうみん》のおかげ（　）。 彼《かれ》らこそ町《まち》の音《おと》の歴史《れきし》を守《まも》った主人《しゅじん》公《こう》だと言《い》っても過言《かごん》ではない。","ops":["にほかならない","とも言《い》い切《き》れない","にすぎない","と言《い》っても過言《かごん》ではない"],"a":0,"f":"失《うしな》われた音《おと》を復元《ふくげん》できたのは、蓄音《ちくおん》機《き》を手入《てい》れし続《つづ》けた住民《じゅうみん》のおかげにほかならない。 彼《かれ》らこそ町《まち》の音《おと》の歴史《れきし》を守《まも》った主人《しゅじん》公《こう》だと言《い》っても過言《かごん》ではない。","t":"사라진 소리를 복원할 수 있었던 것은 다름 아닌 축음기를 계속 손질한 주민들 덕분이다. 그들이야말로 마을 소리의 역사를 지킨 주인공이라고 해도 과언이 아니다.","y":"명사·명사화한 절 뒤 · 결과의 본질이나 진정한 원인을 한 가지로 짚어 강하게 단정해요.","r":["","단정하기에는 근거가 부족함. 어느 한쪽이라고 단정할 수 없는 여지를 남겨요.","정도나 범위가 앞 내용에 지나지 않음을 나타냅니다. 그 정도에 불과함. 기대보다 작거나 제한된 사실임을 드러내어 과도한 해석을 줄여요.","강하게 말해도 과장이 아님. 강한 표현을 제시한 뒤 그만큼 평가할 근거가 충분하다고 말해요."],"pg":505},"N1-25-Q01":{"id":"N1-25-Q01","lv":"N1","k":"문형 선택","s":"ご依頼《いらい》の色《いろ》は印刷《いんさつ》の特性《とくせい》上《じょう》、完全《かんぜん》に同《おな》じ濃《こ》さでの再現《さいげん》は保証《ほしょう》し（　）。","ops":["ようにも","ようがない","かねます","かねない"],"a":2,"f":"ご依頼《いらい》の色《いろ》は印刷《いんさつ》の特性《とくせい》上《じょう》、完全《かんぜん》に同《おな》じ濃《こ》さでの再現《さいげん》は保証《ほしょう》しかねます。","t":"요청하신 색을 완전히 같은 농도로 재현하는 것은 인쇄 특성상 보증해 드리기 어렵습니다.","y":"동사 ます형의 어간 뒤 · 입장상 요청을 받아들이기 어렵다는 뜻을 상대에게 공손하게 전해요.","r":["실행하려 해도 조건이 안 됨. 무언가를 하려는 뜻이 있지만 뒤에 제시하는 장애 때문에 실행할 수 없는 구조예요. 오단동사는 ～おうにも가 돼요.","방법·단서가 전혀 없음. 구체적 수단이 없어 확인·설명·연락 등을 할 길이 없다는 뜻이에요.","","바람직하지 않은 결과가 생길 수 있음. 행동이 원하지 않는 사태로 이어질 우려를 말해요. 정중한 거절과 의미가 달라요."],"pg":506},"N1-25-Q02":{"id":"N1-25-Q02","lv":"N1","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★かねます。","ops":["委任《いにん》状《じょう》をお持《も》ちでなければ、","お受《う》けし","証書《しょうしょ》の再《さい》発行《はっこう》は","ご本人《ほんにん》の"],"a":1,"f":"ご本人《ほんにん》の委任《いにん》状《じょう》をお持《も》ちでなければ、証書《しょうしょ》の再《さい》発行《はっこう》はお受《う》けしかねます。","t":"본인 위임장이 없으면 증서 재발행 요청은 받기 어렵습니다.","y":"ご本人の → 委任状をお持ちでなければ、 → 証書の再発行は → お受けし. 입장상 요청을 받아들이기 어렵다는 뜻을 상대에게 공손하게 전해요.","r":["2번째, 「ご本人の」 다음, 「証書の再発行は」 앞에 온다.","","3번째, 「委任状をお持ちでなければ、」 다음, 「お受けし」 앞에 온다.","1번째, 「委任状をお持ちでなければ、」 앞에 온다."],"pg":506},"N1-25-Q03":{"id":"N1-25-Q03","lv":"N1","k":"문맥 연습","s":"一部《いちぶ》だけを切《き》り取《と》った録音《ろくおん》を公開《こうかい》すると、発言《はつげん》の意図《いと》が誤解《ごかい》され（　）。 そのため、編集《へんしゅう》済《ず》みの音声《おんせい》の掲載《けいさい》許可《きょか》は現《げん》段階《だんかい》ではお出《だ》ししかねます。","ops":["かねない","ようにも","かねます","ようがない"],"a":0,"f":"一部《いちぶ》だけを切《き》り取《と》った録音《ろくおん》を公開《こうかい》すると、発言《はつげん》の意図《いと》が誤解《ごかい》されかねない。 そのため、編集《へんしゅう》済《ず》みの音声《おんせい》の掲載《けいさい》許可《きょか》は現《げん》段階《だんかい》ではお出《だ》ししかねます。","t":"일부만 잘라 낸 녹음을 공개하면 발언 의도가 오해받을 우려가 있다. 따라서 편집된 음성의 게재 허가는 현 단계에서 내드리기 어렵습니다.","y":"동사 ます형의 어간 뒤 · 행동이 원하지 않는 사태로 이어질 우려를 말해요. 정중한 거절과 의미가 달라요.","r":["","실행하려 해도 조건이 안 됨. 무언가를 하려는 뜻이 있지만 뒤에 제시하는 장애 때문에 실행할 수 없는 구조예요. 오단동사는 ～おうにも가 돼요.","요청을 정중히 거절함. 입장상 요청을 받아들이기 어렵다는 뜻을 상대에게 공손하게 전해요.","방법·단서가 전혀 없음. 구체적 수단이 없어 확인·설명·연락 등을 할 길이 없다는 뜻이에요."],"pg":506},"N1-26-Q01":{"id":"N1-26-Q01","lv":"N1","k":"문형 선택","s":"ここでいう広《ひろ》さとは、床《ゆか》の面積《めんせき》でなく、人《ひと》が向《む》きを変《か》えられる余地《よち》なの（　）。","ops":["でなくて何だろう","ものか","ではあるまいか","ことか"],"a":2,"f":"ここでいう広《ひろ》さとは、床《ゆか》の面積《めんせき》でなく、人《ひと》が向《む》きを変《か》えられる余地《よち》なのではあるまいか。","t":"여기서 말하는 넓이란 바닥 면적이 아니라 사람이 돌아설 수 있는 여지가 아닐까.","y":"명사·の 등 뒤 · 결론을 단정하지 않고 그럴 가능성이나 해석을 독자에게 제안해요.","r":["그 이름이 바로 맞다는 강한 단정. 이렇게 부르지 않으면 달리 뭐라 하겠느냐며 평가를 강하게 확인해요.","그럴 리 없다는 강한 반발. 문장 끝에서 강한 부정이나 결의를 나타내요. 어조와 상황에 주의해야 해요.","","횟수·정도의 큼을 감탄. 수치로 답을 듣는 질문이 아니라 얼마나 절실하거나 잦았는지 되새기는 말이에요."],"pg":507},"N1-26-Q02":{"id":"N1-26-Q02","lv":"N1","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★のではあるまいか。","ops":["希望《きぼう》な","寄贈《きぞう》者の一《いち》番《ばん》の","名《な》も刻《きざ》まないこと自体《じたい》が、","誰《だれ》の"],"a":0,"f":"誰《だれ》の名《な》も刻《きざ》まないこと自体《じたい》が、寄贈《きぞう》者《しゃ》の一《いち》番《ばん》の希望《きぼう》なのではあるまいか。","t":"누구 이름도 새기지 않는 일 자체가 기증자가 가장 바라는 바 아닐까.","y":"誰の → 名も刻まないこと自体が、 → 寄贈者の一番の → 希望な. 결론을 단정하지 않고 그럴 가능성이나 해석을 독자에게 제안해요.","r":["","3번째, 「名も刻まないこと自体が、」 다음, 「希望な」 앞에 온다.","2번째, 「誰の」 다음, 「寄贈者の一番の」 앞에 온다.","1번째, 「名も刻まないこと自体が、」 앞에 온다."],"pg":507},"N1-26-Q03":{"id":"N1-26-Q03","lv":"N1","k":"문맥 연습","s":"師匠《ししょう》が初《はじ》めて私《わたくし》の皿《さら》を店先《みせさき》に並《なら》べてくれるまで、何《なん》年《ねん》待《ま》った（　）。 だからこそ、量産《りょうさん》に向《む》かないというだけで手仕事《てしごと》をやめるものか。","ops":["ことか","でなくて何だろう","ものか","ではあるまいか"],"a":0,"f":"師匠《ししょう》が初《はじ》めて私《わたくし》の皿《さら》を店先《みせさき》に並《なら》べてくれるまで、何《なん》年《ねん》待《ま》ったことか。 だからこそ、量産《りょうさん》に向《む》かないというだけで手仕事《てしごと》をやめるものか。","t":"스승이 처음으로 내 접시를 가게 앞에 진열해 주기까지 몇 해를 기다렸던가. 그래서 더더욱 대량 생산에 맞지 않는다는 이유만으로 수작업을 그만둘쏘냐.","y":"どれほど·何度 등과 보통형·연체형 뒤 · 수치로 답을 듣는 질문이 아니라 얼마나 절실하거나 잦았는지 되새기는 말이에요.","r":["","그 이름이 바로 맞다는 강한 단정. 이렇게 부르지 않으면 달리 뭐라 하겠느냐며 평가를 강하게 확인해요.","그럴 리 없다는 강한 반발. 문장 끝에서 강한 부정이나 결의를 나타내요. 어조와 상황에 주의해야 해요.","자기 견해를 조심스레 제시. 결론을 단정하지 않고 그럴 가능성이나 해석을 독자에게 제안해요."],"pg":507},"N1-27-Q01":{"id":"N1-27-Q01","lv":"N1","k":"문형 선택","s":"幼《おさな》い日《ひ》の海《うみ》の青《あお》を取《と》り戻《もど》さ（　）、画家《がか》は顔料《がんりょう》を一《いち》から調合《ちょうごう》した。","ops":["ずとも","ざるを得《え》ない","んがために","ぬうちに"],"a":2,"f":"幼《おさな》い日《ひ》の海《うみ》の青《あお》を取《と》り戻《もど》さんがために、画家《がか》は顔料《がんりょう》を一《いち》から調合《ちょうごう》した。","t":"어린 날 보았던 바다의 푸름을 어떻게든 되찾고자 화가는 안료를 처음부터 배합했다.","y":"동사 ない형 어간 뒤(する→せんがために) · 강한 의지를 드러내는 문어 표현이에요. ん은 이 용법에서 부정이 아니에요.","r":["그 행동 없이도 성립. 굳이 앞의 행동을 하지 않아도 뒤가 성립한다는 문어적인 양보예요.","피할 수 없어 선택함. 원래 뜻과 달라도 상황상 그 행동을 선택하지 않을 수 없음을 나타내요.","","아직 그러지 않은 동안에. ぬ는 부정이에요. 상태가 바뀌기 전이나 당사자가 의식하지 못한 사이를 나타내요."],"pg":508},"N1-27-Q02":{"id":"N1-27-Q02","lv":"N1","k":"문장 배열","s":"自分《じぶん》の★ ＿＿ ＿＿ ＿＿。","ops":["誤《あやま》りを正《ただ》さ","添《そ》えた","絶版《ぜっぱん》の本《ほん》に正誤《せいご》表《ひょう》を","んがために、学者《がくしゃ》は"],"a":0,"f":"自分《じぶん》の誤《あやま》りを正《ただし》さんがために、学者《がくしゃ》は絶版《ぜっぱん》の本《ほん》に正誤《せいご》表《ひょう》を添《そ》えた。","t":"자기 오류를 어떻게든 바로잡고자 학자는 절판된 책에 정오표를 덧붙였다.","y":"誤りを正さ → んがために、学者は → 絶版の本に正誤表を → 添えた. 강한 의지를 드러내는 문어 표현이에요. ん은 이 용법에서 부정이 아니에요.","r":["","4번째, 「絶版の本に正誤表を」 다음에 온다.","3번째, 「んがために、学者は」 다음, 「添えた」 앞에 온다.","2번째, 「誤りを正さ」 다음, 「絶版の本に正誤表を」 앞에 온다."],"pg":508},"N1-27-Q03":{"id":"N1-27-Q03","lv":"N1","k":"문맥 연습","s":"島《しま》で使《つか》われた歌《うた》い回《まわ》しを伝《つた》えんがために、合唱《がっしょう》団《だん》は伴奏《ばんそう》を付《つ》けずに録音《ろくおん》した。 この録音《ろくおん》なら、実演《じつえん》に足《あし》を運《はこ》ば（　）息《いき》の切《き》り方《かた》まで聞《き》き取《と》れる。","ops":["ずとも","んがために","ざるを得《え》ない","ぬうちに"],"a":0,"f":"島《しま》で使《つか》われた歌《うた》い回《まわ》しを伝《つた》えんがために、合唱《がっしょう》団《だん》は伴奏《ばんそう》を付《つ》けずに録音《ろくおん》した。 この録音《ろくおん》なら、実演《じつえん》に足《あし》を運《はこ》ばずとも息《いき》の切《き》り方《かた》まで聞《き》き取《と》れる。","t":"섬에서 쓰던 창법을 꼭 전하고자 합창단은 반주 없이 녹음했다. 이 녹음이라면 공연장을 찾지 않아도 숨을 끊는 방식까지 들을 수 있다.","y":"동사 ない형 어간 뒤(する→せずとも) · 굳이 앞의 행동을 하지 않아도 뒤가 성립한다는 문어적인 양보예요.","r":["","어떻게든 이루려는 목적. 강한 의지를 드러내는 문어 표현이에요. ん은 이 용법에서 부정이 아니에요.","피할 수 없어 선택함. 원래 뜻과 달라도 상황상 그 행동을 선택하지 않을 수 없음을 나타내요.","아직 그러지 않은 동안에. ぬ는 부정이에요. 상태가 바뀌기 전이나 당사자가 의식하지 못한 사이를 나타내요."],"pg":508},"N1-28-Q01":{"id":"N1-28-Q01","lv":"N1","k":"문형 선택","s":"完成《かんせい》品《ひん》をお持《も》ちいただく（　）、試作《しさく》の記録《きろく》もご持参《じさん》いただけますと幸《さいわ》いです。","ops":["こととて","ところを","折《おり》には","につき"],"a":2,"f":"完成《かんせい》品《ひん》をお持《も》ちいただく折《おり》には、試作《しさく》の記録《きろく》もご持参《じさん》いただけますと幸《さいわ》いです。","t":"완성품을 가져오실 때에는 시제품 기록도 지참해 주시면 감사하겠습니다.","y":"동사 연체형·명사＋の 뒤 · 인사나 안내에서 미래의 기회나 상황을 완곡하고 정중하게 가리켜요.","r":["불가피한 사정을 들어 양해를 구함. 편지 등에서 자신의 처지나 특수한 사정을 격식 있게 설명하고 너그러운 이해를 구해요.","상대의 형편을 헤아리며 사례·부탁. 바쁜 시간이나 힘든 상황에 응해 준 상대에게 고마움이나 미안함을 나타내요.","","공지에서 사유를 간결히 명시. 안내문에서 중단·금지·변경 이유를 짧게 알려요. 수량 분배의 につき 용법과 구별해요."],"pg":509},"N1-28-Q02":{"id":"N1-28-Q02","lv":"N1","k":"문장 배열","s":"不慣《ふな》れな★ ＿＿ ＿＿ ＿＿。","ops":["こととて、お届《とど》けが","おわび申《もう》し上《あ》げます","遅《おく》れましたことを","雪道《せつどう》の"],"a":3,"f":"不慣《ふな》れな雪道《せつどう》のこととて、お届《とど》けが遅《おく》れましたことをおわび申《もう》し上《あ》げます。","t":"익숙지 않은 눈길이었던지라 물건을 늦게 전해 드려 죄송합니다.","y":"雪道の → こととて、お届けが → 遅れましたことを → おわび申し上げます. 편지 등에서 자신의 처지나 특수한 사정을 격식 있게 설명하고 너그러운 이해를 구해요.","r":["2번째, 「雪道の」 다음, 「遅れましたことを」 앞에 온다.","4번째, 「遅れましたことを」 다음에 온다.","3번째, 「こととて、お届けが」 다음, 「おわび申し上げます」 앞에 온다.",""],"pg":509},"N1-28-Q03":{"id":"N1-28-Q03","lv":"N1","k":"문맥 연습","s":"書状《しょじょう》だけでは伝《つた》えにくい（　）、長《なが》い説明《せつめい》になりましたことをご容赦《ようしゃ》ください。 ご出発《しゅっぱつ》のお支度《したく》中《ちゅう》のところを、最後《さいご》までお読《よ》みくださり誠《まこと》にありがとうございました。","ops":["折《おり》には","につき","ところを","こととて"],"a":3,"f":"書状《しょじょう》だけでは伝《つた》えにくいこととて、長《なが》い説明《せつめい》になりましたことをご容赦《ようしゃ》ください。 ご出発《しゅっぱつ》のお支度《したく》中《ちゅう》のところを、最後《さいご》までお読《よ》みくださり誠《まこと》にありがとうございました。","t":"서신만으로는 전하기 어려운 사정이라 설명이 길어진 점 양해해 주십시오. 출발 준비로 바쁘신 중에도 끝까지 읽어 주셔서 대단히 감사합니다.","y":"명사＋の·동사·형용사의 연체형 뒤 · 편지 등에서 자신의 처지나 특수한 사정을 격식 있게 설명하고 너그러운 이해를 구해요.","r":["다음 기회·특정 시점에. 인사나 안내에서 미래의 기회나 상황을 완곡하고 정중하게 가리켜요.","공지에서 사유를 간결히 명시. 안내문에서 중단·금지·변경 이유를 짧게 알려요. 수량 분배의 につき 용법과 구별해요.","상대의 형편을 헤아리며 사례·부탁. 바쁜 시간이나 힘든 상황에 응해 준 상대에게 고마움이나 미안함을 나타내요.",""],"pg":509},"N1-29-Q01":{"id":"N1-29-Q01","lv":"N1","k":"문형 선택","s":"医師《いし》の制止《せいし》（　）、元《もと》監督《かんとく》はどうしても自分《じぶん》で退任《たいにん》の挨拶《あいさつ》をしたいと会場《かいじょう》へ出《で》た。","ops":["を盾《たて》に","を押《お》して","を逆手《さかて》に取《と》って","と引《ひ》き換《か》えに"],"a":1,"f":"医師《いし》の制止《せいし》を押《お》して、元《もと》監督《かんとく》はどうしても自分《じぶん》で退任《たいにん》の挨拶《あいさつ》をしたいと会場《かいじょう》へ出《で》た。","t":"의사의 만류를 무릅쓰고 전 감독은 꼭 직접 퇴임 인사를 하겠다며 행사장에 나갔다.","y":"반대·질병·무리한 형편 등 명사 뒤 · 불리한 사정이 있음에도 평소라면 망설일 행동을 단행할 때 써요.","r":["권위나 규정을 방패 삼음. 앞 항목을 구실이나 방어 논리로 삼아 다른 요구를 물리치는 태도를 주로 비판적으로 말해요.","","불리한 점을 거꾸로 이용. 약점이나 제약을 통상의 예상과 반대로 자신에게 유리한 수단으로 바꿔 써요.","다른 것을 내주고 얻는 대가. 한 가지를 받는 조건으로 다른 것을 건네거나 잃는 교환·상쇄 관계를 밝혀요."],"pg":510},"N1-29-Q02":{"id":"N1-29-Q02","lv":"N1","k":"문장 배열","s":"係《かかり》は＿＿ ★ ＿＿ ＿＿。","ops":["水《みず》の音を","を逆手《さかて》に取《と》って、屋根《やね》から落《お》ちる","展示《てんじ》に取《と》り入《い》れた","雨天《うてん》であること"],"a":1,"f":"係《かかり》は雨天《うてん》であることを逆手《さかて》に取《と》って、屋根《やね》から落《お》ちる水《みず》の音《おと》を展示《てんじ》に取《と》り入《い》れた。","t":"담당자는 비가 온다는 점을 역이용해 지붕에서 떨어지는 물소리를 전시에 활용했다.","y":"雨天であること → を逆手に取って、屋根から落ちる → 水の音を → 展示に取り入れた. 약점이나 제약을 통상의 예상과 반대로 자신에게 유리한 수단으로 바꿔 써요.","r":["3번째, 「を逆手に取って、屋根から落ちる」 다음, 「展示に取り入れた」 앞에 온다.","","4번째, 「水の音を」 다음에 온다.","1번째, 「を逆手に取って、屋根から落ちる」 앞에 온다."],"pg":510},"N1-29-Q03":{"id":"N1-29-Q03","lv":"N1","k":"문맥 연습","s":"評議《ひょうぎ》会《かい》は反対《はんたい》（　）、長《なが》く閉《と》ざされていた川岸《かわぎし》を散策《さんさく》路《ろ》として開放《かいほう》した。 ただし通行《つうこう》の自由《じゆう》と引《ひ》き換《か》えに、利用者《りようしゃ》は護岸《ごがん》の清掃《せいそう》を毎月《まいつき》受《う》け持《も》つことになった。","ops":["を押《お》して","を盾《たて》に","と引《ひ》き換《か》えに","を逆手《さかて》に取《と》って"],"a":0,"f":"評議《ひょうぎ》会《かい》は反対《はんたい》を押《お》して、長《なが》く閉《と》ざされていた川岸《かわぎし》を散策《さんさく》路《ろ》として開放《かいほう》した。 ただし通行《つうこう》の自由《じゆう》と引《ひ》き換《か》えに、利用者《りようしゃ》は護岸《ごがん》の清掃《せいそう》を毎月《まいつき》受《う》け持《も》つことになった。","t":"평의회는 반대를 무릅쓰고 오랫동안 닫혀 있던 강변을 산책로로 개방했다. 다만 자유롭게 통행하는 대가로 이용자들은 매달 호안 청소를 맡기로 했다.","y":"반대·질병·무리한 형편 등 명사 뒤 · 불리한 사정이 있음에도 평소라면 망설일 행동을 단행할 때 써요.","r":["","권위나 규정을 방패 삼음. 앞 항목을 구실이나 방어 논리로 삼아 다른 요구를 물리치는 태도를 주로 비판적으로 말해요.","다른 것을 내주고 얻는 대가. 한 가지를 받는 조건으로 다른 것을 건네거나 잃는 교환·상쇄 관계를 밝혀요.","불리한 점을 거꾸로 이용. 약점이나 제약을 통상의 예상과 반대로 자신에게 유리한 수단으로 바꿔 써요."],"pg":510},"N1-30-Q01":{"id":"N1-30-Q01","lv":"N1","k":"문형 선택","s":"手順《てじゅん》書《しょ》を読《よ》む言語《げんご》の選択《せんたく》は、利用者《りようしゃ》の命《いのち》（　）判断《はんだん》になることがある。","ops":["を見据《みす》えて","に鑑《かんが》み","をめぐって","にかかわる"],"a":3,"f":"手順《てじゅん》書《しょ》を読《よ》む言語《げんご》の選択《せんたく》は、利用者《りようしゃ》の命《いのち》にかかわる判断《はんだん》になることがある。","t":"절차서를 어떤 언어로 읽도록 할지 정하는 일은 이용자의 생명이 걸린 판단이 되기도 한다.","y":"안전·존립·명예 등 명사 뒤＋명사 · 단순한 화제가 아니라 뒤 사안이 앞 가치 자체에 영향을 줄 만큼 중대하다고 말해요.","r":["앞으로 닥칠 일을 내다봄. 장기적 변화·목표를 분명히 염두에 두고 지금의 행동을 정해요.","기존 상황·선례를 살펴 판단. 과거 사례나 현재의 중대한 사정을 면밀히 고려해 방침을 정하는 격식 있는 표현이에요.","쟁점을 둘러싸고 의견이 오감. 해당 사안 때문에 누구 사이에 토론·협상·견해 차가 있는지 드러내요.",""],"pg":511},"N1-30-Q02":{"id":"N1-30-Q02","lv":"N1","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★残《のこ》した。","ops":["職人《しょくにん》は失敗《しっぱい》した手元《てもと》も","映像《えいぞう》に","次《つぎ》の世代《せだい》への","技《わざ》の継承《けいしょう》を見据《みす》えて、"],"a":1,"f":"次《つぎ》の世代《せだい》への技《わざ》の継承《けいしょう》を見据《みす》えて、職人《しょくにん》は失敗《しっぱい》した手元《てもと》も映像《えいぞう》に残《のこ》した。","t":"다음 세대로 기술을 전승할 일을 내다보고 장인은 실수하는 손놀림도 영상에 남겼다.","y":"次の世代への → 技の継承を見据えて、 → 職人は失敗した手元も → 映像に. 장기적 변화·목표를 분명히 염두에 두고 지금의 행동을 정해요.","r":["3번째, 「技の継承を見据えて、」 다음, 「映像に」 앞에 온다.","","1번째, 「技の継承を見据えて、」 앞에 온다.","2번째, 「次の世代への」 다음, 「職人は失敗した手元も」 앞에 온다."],"pg":511},"N1-30-Q03":{"id":"N1-30-Q03","lv":"N1","k":"문맥 연습","s":"旧《きゅう》施設《しせつ》で照明《しょうめい》の修理《しゅうり》に時間《じかん》を要《よう》した経験《けいけん》（　）、新館《しんかん》には点検《てんけん》用《よう》の通路《つうろ》を造《つく》る。 さらに将来《しょうらい》の展示《てんじ》替《か》えを見据《みす》えて、通路《つうろ》の位置《いち》は固定《こてい》せず変更《へんこう》できる構造《こうぞう》にした。","ops":["に鑑《かんが》み","にかかわる","をめぐって","を見据《みす》えて"],"a":0,"f":"旧《きゅう》施設《しせつ》で照明《しょうめい》の修理《しゅうり》に時間《じかん》を要《よう》した経験《けいけん》に鑑《かんが》み、新館《しんかん》には点検《てんけん》用《よう》の通路《つうろ》を造《つく》る。 さらに将来《しょうらい》の展示《てんじ》替《か》えを見据《みす》えて、通路《つうろ》の位置《いち》は固定《こてい》せず変更《へんこう》できる構造《こうぞう》にした。","t":"구 시설에서 조명 수리에 오래 걸렸던 경험을 고려해 신관에는 점검 통로를 만든다. 나아가 앞으로의 전시 변경을 내다보고 통로의 위치도 고정하지 않고 바꿀 수 있는 구조로 했다.","y":"교훈·실적·정세 등 명사 뒤 · 과거 사례나 현재의 중대한 사정을 면밀히 고려해 방침을 정하는 격식 있는 표현이에요.","r":["","중요한 가치에 직접 영향을 줌. 단순한 화제가 아니라 뒤 사안이 앞 가치 자체에 영향을 줄 만큼 중대하다고 말해요.","쟁점을 둘러싸고 의견이 오감. 해당 사안 때문에 누구 사이에 토론·협상·견해 차가 있는지 드러내요.","앞으로 닥칠 일을 내다봄. 장기적 변화·목표를 분명히 염두에 두고 지금의 행동을 정해요."],"pg":511},"N1-31-Q01":{"id":"N1-31-Q01","lv":"N1","k":"문형 선택","s":"この規則《きそく》を一《いち》度《ど》破《やぶ》った（　）、以後《いご》の例外《れいがい》要求《ようきゅう》を断《ことわ》れなくなる。","ops":["が最後《さいご》","や否《いな》や","拍子《ひょうし》に","ずじまい"],"a":0,"f":"この規則《きそく》を一《いち》度《ど》破《やぶ》ったが最後《さいご》、以後《いご》の例外《れいがい》要求《ようきゅう》を断《ことわ》れなくなる。","t":"이 규칙을 한 번 깨면 그다음 예외 요구를 거절하지 못하게 된다.","y":"Vた + が最後 + 불가피한 결과 · 조건이 실현된 뒤에는 좋지 않은 결과를 피하기 어렵다는 강한 판단이에요.","r":["","‘그러자마자 곧바로 일어남’의 뜻이다. 문어체에서 두 사건의 간격이 거의 없음을 나타내요. 회고하는 서술에서도 앞 동사는 사전형이에요.","「Vた拍子に」는 ‘동작한 바로 그 순간 우연히 다른 일이 일어남’에 쓰여요. 몸이나 물체가 움직인 순간에 균형을 잃거나 뜻밖의 변화가 생겨요.","‘결국 이루지 못한 채 끝남’의 뜻이다. 기회나 의도는 있었는데 기간이 끝나도록 실현하지 못한 아쉬움이 담겨요."],"pg":512},"N1-31-Q02":{"id":"N1-31-Q02","lv":"N1","k":"문장 배열","s":"警報《けいほう》が＿＿ ＿＿ ★ ＿＿。","ops":["配置《はいち》についた","職員《しょくいん》は","鳴《な》る","や否《いな》や"],"a":1,"f":"警報《けいほう》が鳴《な》るや否《いな》や職員《しょくいん》は配置《はいち》についた。","t":"경보가 울리자마자 직원들은 정해진 위치에 섰다.","y":"鳴る → や否や → 職員は → 配置についた 순서로 연결한다. ★는 3번째다. 「～や否や」의 접속은 V사전형 + や否や（やいなや）예요. 문어체에서 두 사건의 간격이 거의 없음을 나타내요. 회고하는 서술에서도 앞 동사는 사전형이에요.","r":["4번째 조각이다. 「職員は」 바로 뒤에 온다.","","1번째 조각이다. 「や否や」 앞에서 시작한다.","2번째 조각이다. 「鳴る」 바로 뒤에 온다."],"pg":512},"N1-31-Q03":{"id":"N1-31-Q03","lv":"N1","k":"문맥 연습","s":"メモを一《いち》度《ど》外部《がいぶ》に渡《わた》した（　）、複写《ふくしゃ》されても止《と》められない。そこで確認《かくにん》を優先《ゆうせん》したが、書《か》き手《て》の名《な》はとうとう特定《とくてい》できずじまいだった。","ops":["拍子《ひょうし》に","や否《いな》や","ずじまい","が最後《さいご》"],"a":3,"f":"メモを一《いち》度《ど》外部《がいぶ》に渡《わた》したが最後《さいご》、複写《ふくしゃ》されても止《と》められない。そこで確認《かくにん》を優先《ゆうせん》したが、書《か》き手《て》の名《な》はとうとう特定《とくてい》できずじまいだった。","t":"메모를 일단 외부에 넘기면 복제를 막을 수 없다. 그래서 확인을 우선했으나 글쓴이의 이름은 끝내 특정하지 못했다.","y":"Vた + が最後 + 불가피한 결과 · 외부에 한 번 넘긴 뒤에는 복사를 통제할 수 없다는 돌이킬 수 없는 조건이에요. 조건이 실현된 뒤에는 좋지 않은 결과를 피하기 어렵다는 강한 판단이에요.","r":["「Vた拍子に」는 ‘동작한 바로 그 순간 우연히 다른 일이 일어남’에 쓰여요. 몸이나 물체가 움직인 순간에 균형을 잃거나 뜻밖의 변화가 생겨요.","‘그러자마자 곧바로 일어남’의 뜻이다. 문어체에서 두 사건의 간격이 거의 없음을 나타내요. 회고하는 서술에서도 앞 동사는 사전형이에요.","‘결국 이루지 못한 채 끝남’의 뜻이다. 기회나 의도는 있었는데 기간이 끝나도록 실현하지 못한 아쉬움이 담겨요.",""],"pg":512},"N1-32-Q01":{"id":"N1-32-Q01","lv":"N1","k":"문형 선택","s":"規定《きてい》には「資料《しりょう》を館外《かんがい》へ持《も》ち出《だ》す（　）」と明記《めいき》されていた。","ops":["べからざる","べくして","べくもない","べからず"],"a":3,"f":"規定《きてい》には「資料《しりょう》を館外《かんがい》へ持《も》ち出《だ》すべからず」と明記《めいき》されていた。","t":"규정에는 ‘자료를 관외로 반출하지 말 것’이라고 명시돼 있었다.","y":"V사전형 + べからず, する → すべからず · 표지나 옛 규정처럼 문장을 끝내며 행위를 금지해요.","r":["「～べからざる＋명사」는 ‘허용할 수 없거나 없어서는 안 될 성질’에 쓰여요. 문어체로 뒤 명사를 한정해요. 欠くべからざる는 ‘빠뜨려서는 안 될’, 곧 필수라는 뜻이에요.","「Vべくして＋같은 V」는 ‘조건상 필연적으로 일어남’에 쓰여요. 사후에 돌아보면 그런 결과를 낳을 원인이 충분했다고 평가해요.","‘도저히 가능하지 않음’의 뜻이다. 비교·상상·예측이 성립할 여지조차 없다는 격식 있는 판단이에요.",""],"pg":513},"N1-32-Q02":{"id":"N1-32-Q02","lv":"N1","k":"문장 배열","s":"当時《とうじ》の町《まち》の姿《すがた》は★ ＿＿ ＿＿ ＿＿。","ops":["ない","想像《そうぞう》す","べくも","この一《いち》枚《まい》からは"],"a":3,"f":"当時《とうじ》の町《まち》の姿《すがた》はこの一《いち》枚《まい》からは想像《そうぞう》すべくもない。","t":"당시 마을의 모습은 이 한 장으로는 도저히 상상할 수 없다.","y":"「～べくもない」의 접속은 V사전형 + べくもない, する → すべくもない도 가능예요. 비교·상상·예측이 성립할 여지조차 없다는 격식 있는 판단이에요.","r":["4번째 조각이다. 「べくも」 바로 뒤에 온다.","2번째 조각이다. 「この一枚からは」 바로 뒤에 온다.","3번째 조각이다. 「想像す」 바로 뒤에 온다.",""],"pg":513},"N1-32-Q03":{"id":"N1-32-Q03","lv":"N1","k":"문맥 연습","s":"複数《ふくすう》の警告《けいこく》が無視《むし》されていた。報告《ほうこく》書《しょ》は、混乱《こんらん》は生《しょう》じる（　）生《しょう》じたと結論《けつろん》づけた。ただ、記録《きろく》の欠《か》けた箇所《かしょ》については、担当者《たんとうしゃ》の意図《いと》を知《し》るべくもない。","ops":["べからざる","べくして","べくもない","べからず"],"a":1,"f":"複数《ふくすう》の警告《けいこく》が無視《むし》されていた。報告《ほうこく》書《しょ》は、混乱《こんらん》は生《しょう》じるべくして生《しょう》じたと結論《けつろん》づけた。ただ、記録《きろく》の欠《か》けた箇所《かしょ》については、担当者《たんとうしゃ》の意図《いと》を知《し》るべくもない。","t":"여러 경고가 묵살됐다. 보고서는 혼란이 일어날 만한 이유가 있어 일어났다고 결론 내렸다. 다만 기록이 없는 부분은 담당자의 의도를 알 길조차 없다.","y":"V사전형 + べくして + 같은 V의 실현형 · 무시된 여러 경고가 이미 있었으므로 혼란을 사후적으로 필연이라 평가해요. 사후에 돌아보면 그런 결과를 낳을 원인이 충분했다고 평가해요.","r":["「～べからざる＋명사」는 ‘허용할 수 없거나 없어서는 안 될 성질’에 쓰여요. 문어체로 뒤 명사를 한정해요. 欠くべからざる는 ‘빠뜨려서는 안 될’, 곧 필수라는 뜻이에요.","","‘도저히 가능하지 않음’의 뜻이다. 비교·상상·예측이 성립할 여지조차 없다는 격식 있는 판단이에요.","‘표어·규정에서 단호히 금지함’의 뜻이다. 표지나 옛 규정처럼 문장을 끝내며 행위를 금지해요."],"pg":513},"N1-33-Q01":{"id":"N1-33-Q01","lv":"N1","k":"문형 선택","s":"微力《びりょく》（　）、準備《じゅんび》のお役《やく》に立《た》てればと存《ぞん》じます。","ops":["きっての","にあって","なりとも","だに"],"a":2,"f":"微力《びりょく》なりとも、準備《じゅんび》のお役《やく》に立《た》てればと存《ぞん》じます。","t":"미력이나마 준비에 도움이 될 수 있으면 합니다.","y":"최소 수량·작은 대상 + なりとも · 충분한 양을 요구하지 않고 ‘조금이라도’ 하며 요청이나 바람을 낮춰요.","r":["「Nきっての」는 ‘어떤 집단에서 손꼽힘’에 쓰여요. 어떤 범위 안에서 특히 뛰어나거나 두드러진 존재임을 밝혀요.","특수한 환경이나 상황을 제시해요.","","‘상상·생각만으로도 극단임’의 뜻이다. 想像するだに처럼 그것만 해도 반응이 크다고 해요. 夢にだに思わない처럼 강한 부정에도 쓰여요."],"pg":514},"N1-33-Q02":{"id":"N1-33-Q02","lv":"N1","k":"문장 배열","s":"記録《きろく》は＿＿ ★ ＿＿ ＿＿。","ops":["ならない","たりとも","省略《しょうりゃく》しては","一行《いっこう》"],"a":1,"f":"記録《きろく》は一行《いっこう》たりとも省略《しょうりゃく》してはならない。","t":"기록은 단 한 줄도 생략해서는 안 된다.","y":"一行 → たりとも → 省略しては → ならない 순서로 연결한다. ★는 2번째다. 「최소 수량＋たりとも～ない」의 접속은 一＋수량사 + たりとも + 부정예요. 가장 작은 단위조차 허용되지 않는다는 강한 부정이에요.","r":["4번째 조각이다. 「省略しては」 바로 뒤에 온다.","","3번째 조각이다. 「たりとも」 바로 뒤에 온다.","1번째 조각이다. 「たりとも」 앞에서 시작한다."],"pg":514},"N1-33-Q03":{"id":"N1-33-Q03","lv":"N1","k":"문맥 연습","s":"その家《いえ》が取《と》り壊《こわ》されるとは夢《ゆめ》に（　）思《おも》わなかった。せめて柱《はしら》の一部《いちぶ》なりとも残《のこ》してほしいと、住民《じゅうみん》たちは署名《しょめい》を集《あつ》めた。","ops":["だに","きっての","なりとも","たりとも"],"a":0,"f":"その家《いえ》が取《と》り壊《こわ》されるとは夢《ゆめ》にだに思《おも》わなかった。せめて柱《はしら》の一部《いちぶ》なりとも残《のこ》してほしいと、住民《じゅうみん》たちは署名《しょめい》を集《あつ》めた。","t":"그 집이 철거될 줄은 꿈에도 생각하지 못했다. 적어도 기둥 일부라도 남겨 달라며 주민들은 서명을 모았다.","y":"N／V사전형 + だに · 「夢に」「思わなかった」가 꿈속에서조차 상상하지 못했다는 부정을 만들어요. 想像するだに처럼 그것만 해도 반응이 크다고 해요. 夢にだに思わない처럼 강한 부정에도 쓰여요.","r":["","「Nきっての」는 ‘어떤 집단에서 손꼽힘’에 쓰여요. 어떤 범위 안에서 특히 뛰어나거나 두드러진 존재임을 밝혀요.","「Nなりとも」는 ‘아주 조금이나마 바람’에 쓰여요. 충분한 양을 요구하지 않고 ‘조금이라도’ 하며 요청이나 바람을 낮춰요.","「최소 수량＋たりとも～ない」는 ‘단 하나의 예외도 허용하지 않음’에 쓰여요. 가장 작은 단위조차 허용되지 않는다는 강한 부정이에요."],"pg":514},"N1-34-Q01":{"id":"N1-34-Q01","lv":"N1","k":"문형 선택","s":"一言《ひとこと》相談《そうだん》すれば済《す》んだ（　）、なぜ黙《だま》っていたのだろう。","ops":["こそすれ","こそあれ","ないまでも","ものを"],"a":3,"f":"一言《ひとこと》相談《そうだん》すれば済《す》んだものを、なぜ黙《だま》っていたのだろう。","t":"한마디 상의하면 됐을 텐데 왜 아무 말도 하지 않았을까.","y":"보통형 + ものを · 실제로 하지 않은 선택을 상상하며 아쉬움이나 가벼운 책망을 나타내요. 문장 끝에서 뒤 내용을 생략하기도 해요.","r":["「～こそすれ～ない」는 ‘한 동작은 인정하되 반대 동작을 부정함’에 쓰여요. A는 할망정 정반대인 B는 하지 않는다고 대비해요.","「Nこそあれ」는 ‘어떤 차이·측면은 있지만 핵심은 같음’에 쓰여요. 差こそあれ처럼 차이의 존재를 인정한 뒤 공통점이나 핵심 판단을 제시해요.","‘높은 기준에 미달해도 낮은 기준은 충족함’의 뜻이다. 앞에 이상적인 수준, 뒤에 최소한 달성할 수 있는 수준을 놓아요.",""],"pg":515},"N1-34-Q02":{"id":"N1-34-Q02","lv":"N1","k":"문장 배열","s":"下調《したしら》べを★ ＿＿ ＿＿ ＿＿。","ops":["しておけば","ものを","防《ふせ》げた","と悔《く》やんだ"],"a":0,"f":"下調《したしら》べをしておけば防《ふせ》げたものをと悔《く》やんだ。","t":"미리 조사해 두었으면 막을 수 있었을 텐데 하고 아쉬워했다.","y":"しておけば → 防げた → ものを → と悔やんだ 순서로 연결한다. ★는 1번째다. 「～ものを」의 접속은 보통형 + ものを예요. 실제로 하지 않은 선택을 상상하며 아쉬움이나 가벼운 책망을 나타내요. 문장 끝에서 뒤 내용을 생략하기도 해요.","r":["","3번째 조각이다. 「防げた」 바로 뒤에 온다.","2번째 조각이다. 「しておけば」 바로 뒤에 온다.","4번째 조각이다. 「ものを」 바로 뒤에 온다."],"pg":515},"N1-34-Q03":{"id":"N1-34-Q03","lv":"N1","k":"문맥 연습","s":"すべての記録《きろく》は救《すく》えないまでも、一部《いちぶ》は復元《ふくげん》できたはずだ。最初《さいしょ》から専門《せんもん》家《か》を呼《よ》べば助《たす》かった（　）、判断《はんだん》を先延《さきの》ばしにしたことが今《いま》も悔《く》やまれる。","ops":["こそあれ","ものを","ないまでも","こそすれ"],"a":1,"f":"すべての記録《きろく》は救《すく》えないまでも、一部《いちぶ》は復元《ふくげん》できたはずだ。最初《さいしょ》から専門《せんもん》家《か》を呼《よ》べば助《たす》かったものを、判断《はんだん》を先延《さきの》ばしにしたことが今《いま》も悔《く》やまれる。","t":"기록을 전부 구할 수는 없더라도 일부는 복원할 수 있었을 것이다. 처음부터 전문가를 불렀다면 살릴 수 있었을 텐데 판단을 미룬 것이 지금도 아쉽다.","y":"보통형 + ものを · 실제로 전문가를 일찍 부르지 않았으므로 놓친 가능성에 대한 뒤늦은 유감이에요. 실제로 하지 않은 선택을 상상하며 아쉬움이나 가벼운 책망을 나타내요. 문장 끝에서 뒤 내용을 생략하기도 해요.","r":["「Nこそあれ」는 ‘어떤 차이·측면은 있지만 핵심은 같음’에 쓰여요. 差こそあれ처럼 차이의 존재를 인정한 뒤 공통점이나 핵심 판단을 제시해요.","","‘높은 기준에 미달해도 낮은 기준은 충족함’의 뜻이다. 앞에 이상적인 수준, 뒤에 최소한 달성할 수 있는 수준을 놓아요.","「～こそすれ～ない」는 ‘한 동작은 인정하되 반대 동작을 부정함’에 쓰여요. A는 할망정 정반대인 B는 하지 않는다고 대비해요."],"pg":515},"N1-35-Q01":{"id":"N1-35-Q01","lv":"N1","k":"문형 선택","s":"古《ふる》い窓《まど》の光《ひかり》が静《しず》けさ（　）、独特《どくとく》の雰囲気《ふんいき》を生《う》んだ。","ops":["を踏《ふ》まえて","にあって","と相《あい》まって","に則《のっと》って"],"a":2,"f":"古《ふる》い窓《まど》の光《ひかり》が静《しず》けさと相《あい》まって、独特《どくとく》の雰囲気《ふんいき》を生《う》んだ。","t":"오래된 창으로 드는 빛이 고요함과 어우러져 독특한 분위기를 만들었다.","y":"요인 A が 요인 B + と相まって + 결과 · 서로 다른 요인이 결합해 하나의 결과를 낳아요. 뒤는 좋은 결과와 나쁜 결과 모두 가능해요.","r":["「Nを踏まえて」는 ‘자료·경험을 검토해 다음 판단에 반영함’에 쓰여요. 자료에서 얻은 사실을 검토한 뒤 계획이나 결론을 세워요.","「Nにあって」는 ‘특수한 시대·상황에 놓여 있음’에 쓰여요. 특별한 환경 속에서 무엇이 중요했는지, 어떤 행동이 가능했는지 논해요.","","「Nに則って」는 ‘정해진 규범이나 절차를 따름’에 쓰여요. 더 나은 판단을 위해 검토하는 자료와 달리, 따라야 할 규칙이 기준이에요."],"pg":516},"N1-35-Q02":{"id":"N1-35-Q02","lv":"N1","k":"문장 배열","s":"地形《ちけい》の険《けわ》しさが＿＿ ＿＿ ★ ＿＿。","ops":["調査《ちょうさ》を難《むずか》しくした","冬《ふゆ》の","相《あい》まって","寒《さむ》さと"],"a":2,"f":"地形《ちけい》の険《けわ》しさが冬《ふゆ》の寒《さむ》さと相《あい》まって調査《ちょうさ》を難《むずか》しくした。","t":"험한 지형이 겨울 추위와 맞물려 조사를 어렵게 했다.","y":"冬の → 寒さと → 相まって → 調査を難しくした 순서로 연결한다. ★는 3번째다. 「Nと相まって」의 접속은 요인 A が 요인 B + と相まって + 결과예요. 서로 다른 요인이 결합해 하나의 결과를 낳아요. 뒤는 좋은 결과와 나쁜 결과 모두 가능해요.","r":["4번째 조각이다. 「相まって」 바로 뒤에 온다.","1번째 조각이다. 「寒さと」 앞에서 시작한다.","","2번째 조각이다. 「冬の」 바로 뒤에 온다."],"pg":516},"N1-35-Q03":{"id":"N1-35-Q03","lv":"N1","k":"문맥 연습","s":"人手《ひとで》の確保《かくほ》が難《むずか》しい時代《じだい》（　）、小《ちい》さな図書《としょ》館《かん》は返却《へんきゃく》箱《ばこ》を設《もう》けた。その便利《べんり》さが開館《かいかん》時間《じかん》の延長《えんちょう》と相《あい》まって、貸出《かしだし》数《すう》の増加《ぞうか》につながった。","ops":["にあって","を踏《ふ》まえて","に則《のっと》って","と相《あい》まって"],"a":0,"f":"人手《ひとで》の確保《かくほ》が難《むずか》しい時代《じだい》にあって、小《ちい》さな図書《としょ》館《かん》は返却《へんきゃく》箱《ばこ》を設《もう》けた。その便利《べんり》さが開館《かいかん》時間《じかん》の延長《えんちょう》と相《あい》まって、貸出《かしだし》数《すう》の増加《ぞうか》につながった。","t":"인력 확보가 어려운 시대에 작은 도서관은 반납함을 설치했다. 그 편리함이 개관 시간 연장과 맞물려 대출 건수 증가로 이어졌다.","y":"시기·환경·처지 N + にあって · ‘인력을 구하기 어려운 시대’가 도서관의 선택을 이해할 배경이에요. 특별한 환경 속에서 무엇이 중요했는지, 어떤 행동이 가능했는지 논해요.","r":["","「Nを踏まえて」는 ‘자료·경험을 검토해 다음 판단에 반영함’에 쓰여요. 자료에서 얻은 사실을 검토한 뒤 계획이나 결론을 세워요.","「Nに則って」는 ‘정해진 규범이나 절차를 따름’에 쓰여요. 더 나은 판단을 위해 검토하는 자료와 달리, 따라야 할 규칙이 기준이에요.","「Nと相まって」는 ‘두 요인이 함께 작용함’에 쓰여요. 서로 다른 요인이 결합해 하나의 결과를 낳아요. 뒤는 좋은 결과와 나쁜 결과 모두 가능해요."],"pg":516},"N1-36-Q01":{"id":"N1-36-Q01","lv":"N1","k":"문형 선택","s":"相手《あいて》の遠慮《えんりょ》（　）、こちらにばかり作業《さぎょう》を押《お》しつけてくる。","ops":["をそっちのけで","を皮切《かわき》りに","もさることながら","をいいことに"],"a":3,"f":"相手《あいて》の遠慮《えんりょ》をいいことに、こちらにばかり作業《さぎょう》を押《お》しつけてくる。","t":"상대가 사양하는 점을 이용해 우리 쪽에만 일을 떠넘긴다.","y":"N／보통형＋の + をいいことに · 감독이 없거나 상대가 친절하다는 사정을 자기 편의대로 이용하는 비판이 담겨요.","r":["「Nをそっちのけで」는 ‘해야 할 대상을 뒷전으로 돌림’에 쓰여요. 앞의 명사가 뒷전으로 밀린 대상이에요. 뒤에서 실제로 열중한 일을 밝혀요.","첫 사건 뒤 같은 계열의 활동이 이어짐을 나타냅니다. 일련의 활동에서 첫 사례를 나타내요.","「Nもさることながら」는 ‘앞의 장점도 인정하고 뒤를 더 강조함’에 쓰여요. 앞 항목을 긍정적으로 인정하면서 관심을 뒤의 더 두드러진 점으로 옮겨요.",""],"pg":517},"N1-36-Q02":{"id":"N1-36-Q02","lv":"N1","k":"문장 배열","s":"演奏《えんそう》の＿＿ ＿＿ ★ ＿＿。","ops":["さることながら","正確《せいかく》さも","心《こころ》に残《のこ》った","間の取《と》り方が"],"a":3,"f":"演奏《えんそう》の正確《せいかく》さもさることながら間《ま》の取《と》り方《かた》が心《こころ》に残《のこ》った。","t":"연주의 정확성도 물론이지만 쉼을 두는 방식이 인상에 남았다.","y":"正確さも → さることながら → 間の取り方が → 心に残った 순서로 연결한다. ★는 3번째다. 「Nもさることながら」의 접속은 평가할 N + もさることながら + 후속 평가예요. 앞 항목을 긍정적으로 인정하면서 관심을 뒤의 더 두드러진 점으로 옮겨요.","r":["2번째 조각이다. 「正確さも」 바로 뒤에 온다.","1번째 조각이다. 「さることながら」 앞에서 시작한다.","4번째 조각이다. 「間の取り方が」 바로 뒤에 온다.",""],"pg":517},"N1-36-Q03":{"id":"N1-36-Q03","lv":"N1","k":"문맥 연습","s":"新人《しんじん》は予定《よてい》表《ひょう》の確認《かくにん》（　）、会場《かいじょう》の飾《かざ》りばかり替《か》えていた。見栄《みば》えもさることながら、来場者《らいじょうしゃ》にとっては定刻《ていこく》に始《はじ》まることがもっと大切《たいせつ》だ。","ops":["をそっちのけで","もさることながら","を皮切《かわき》りに","をいいことに"],"a":0,"f":"新人《しんじん》は予定《よてい》表《ひょう》の確認《かくにん》をそっちのけで、会場《かいじょう》の飾《かざ》りばかり替《か》えていた。見栄《みば》えもさることながら、来場者《らいじょうしゃ》にとっては定刻《ていこく》に始《はじ》まることがもっと大切《たいせつ》だ。","t":"신입은 일정표 확인을 제쳐 두고 행사장 장식만 바꾸고 있었다. 보기 좋은 것도 물론이지만 관람객에게는 제시간에 시작하는 것이 더 중요하다.","y":"무시한 대상 N + をそっちのけで + 몰두한 행동 · 뒷전인 일은 「予定表の確認」이며 실제로 매달린 것은 행사장 장식이에요. 앞의 명사가 뒷전으로 밀린 대상이에요. 뒤에서 실제로 열중한 일을 밝혀요.","r":["","「Nもさることながら」는 ‘앞의 장점도 인정하고 뒤를 더 강조함’에 쓰여요. 앞 항목을 긍정적으로 인정하면서 관심을 뒤의 더 두드러진 점으로 옮겨요.","첫 사건 뒤 같은 계열의 활동이 이어짐을 나타냅니다. 일련의 활동에서 첫 사례를 나타내요.","「Nをいいことに」는 ‘유리한 사정을 악용함’에 쓰여요. 감독이 없거나 상대가 친절하다는 사정을 자기 편의대로 이용하는 비판이 담겨요."],"pg":517},"N1-37-Q01":{"id":"N1-37-Q01","lv":"N1","k":"문형 선택","s":"私《わたくし》が言《い》うのは差《さ》し出《だし》（　）のですが、この数字《すうじ》をご確認《かくにん》ください。","ops":["ごとく","じみた","がましい","めいた"],"a":2,"f":"私《わたくし》が言《い》うのは差《さ》し出《で》がましいのですが、この数字《すうじ》をご確認《かくにん》ください。","t":"제가 말씀드리기엔 주제넘습니다만 이 숫자를 확인해 주세요.","y":"한정된 명사·동사 어간 + がましい · 恩着せがましい・押し付けがましい처럼 굳어진 결합이 많아요. 상대의 말투나 자기 변명이 과하다는 평가를 담아요.","r":["‘문어체로 다른 것에 빗댐’의 뜻이다. ～のように에 해당하는 격식 있는 비유예요. 명사를 바로 꾸밀 때는 ごとき를 써요.","「～じみる／～じみた」는 ‘그런 티가 배어 있다는 인상’에 쓰여요. 説教じみた처럼 어떤 성질이 배어 있다고 느낄 때 써요. 비판적인 인상이 자주 따라요.","","「～めく／～めいた」는 ‘어떤 기색이나 분위기가 감돎’에 쓰여요. 謎めいた처럼 대놓고 단정하지 않고 감도는 분위기를 묘사해요. 붙는 명사의 조합이 비교적 정해져 있어요."],"pg":518},"N1-37-Q02":{"id":"N1-37-Q02","lv":"N1","k":"문장 배열","s":"挨拶《あいさつ》が＿＿ ＿＿ ★ ＿＿。","ops":["説教《せっきょう》","じみた","内容《ないよう》になった","いつしか"],"a":1,"f":"挨拶《あいさつ》がいつしか説教《せっきょう》じみた内容《ないよう》になった。","t":"인사말이 어느새 설교조의 내용이 됐다.","y":"いつしか → 説教 → じみた → 内容になった 순서로 연결한다. ★는 3번째다. 「～じみる／～じみた」의 접속은 일부 N + じみる／じみた + N예요. 説教じみた처럼 어떤 성질이 배어 있다고 느낄 때 써요. 비판적인 인상이 자주 따라요.","r":["2번째 조각이다. 「いつしか」 바로 뒤에 온다.","","4번째 조각이다. 「じみた」 바로 뒤에 온다.","1번째 조각이다. 「説教」 앞에서 시작한다."],"pg":518},"N1-37-Q03":{"id":"N1-37-Q03","lv":"N1","k":"문맥 연습","s":"若手《わかて》への助言《じょげん》がいつの間《あいだ》にか説教《せっきょう》（　）話《はなし》に変《か》わっていた。しかも昔《むかし》の援助《えんじょ》を何《なん》度《ど》も持《も》ち出《だ》すのは、いかにも恩着《おんき》せがましい。","ops":["ごとく","がましい","きっての","じみた"],"a":3,"f":"若手《わかて》への助言《じょげん》がいつの間《あいだ》にか説教《せっきょう》じみた話《はなし》に変《か》わっていた。しかも昔《むかし》の援助《えんじょ》を何《なん》度《ど》も持《も》ち出《だ》すのは、いかにも恩着《おんき》せがましい。","t":"젊은 사람들에게 하던 조언이 어느새 설교조의 이야기가 됐다. 게다가 예전에 도와준 일을 몇 번씩 꺼내는 것은 영 생색내는 태도다.","y":"일부 N + じみる／じみた + N · 조언이 타이르는 말로 변했다는 비판적 인상에는 「説教じみた」라는 결합을 써요. 説教じみた처럼 어떤 성질이 배어 있다고 느낄 때 써요. 비판적인 인상이 자주 따라요.","r":["‘문어체로 다른 것에 빗댐’의 뜻이다. ～のように에 해당하는 격식 있는 비유예요. 명사를 바로 꾸밀 때는 ごとき를 써요.","‘그런 태도가 지나쳐 부담스러움’의 뜻이다. 恩着せがましい・押し付けがましい처럼 굳어진 결합이 많아요. 상대의 말투나 자기 변명이 과하다는 평가를 담아요.","집단에서 손꼽히는 사람·대상을 나타내요.",""],"pg":518},"N1-38-Q01":{"id":"N1-38-Q01","lv":"N1","k":"문형 선택","s":"両家《りょうけ》は三十《さんじゅう》年《ねん》も家族《かぞく》（　）の付《つ》き合《あ》いを続《つづ》けている。","ops":["ぐるみ","まみれ","ずくめ","放題《ほうだい》"],"a":0,"f":"両家《りょうけ》は三十《さんじゅう》年《ねん》も家族《かぞく》ぐるみの付《つ》き合《あ》いを続《つづ》けている。","t":"두 집은 30년째 가족 전체가 함께 교류하고 있다.","y":"家族・地域・組織 등 + ぐるみ · 한 개인만이 아니라 그 집단을 통째로 포함해 참여하거나 관련됨을 나타내요.","r":["","「Nまみれ」는 ‘물질이 들러붙어 뒤덮임’에 쓰여요. 몸이나 물건이 달갑지 않은 물질로 뒤덮여 있어요. 지워야 하거나 씻어야 하는 상태가 전형적이에요.","「Nずくめ」는 ‘같은 종류 일색임’에 쓰여요. いいことずくめ・黒ずくめ처럼 일이나 색 등이 한 종류로 일관됨을 나타내요.","‘제약 없이 내키는 대로 함’의 뜻이다. 食べ放題처럼 제도상 무제한일 수도 있고, 言いたい放題처럼 방종을 비판할 수도 있어요."],"pg":519},"N1-38-Q02":{"id":"N1-38-Q02","lv":"N1","k":"문장 배열","s":"優勝《ゆうしょう》と受賞《じゅしょう》が＿＿ ★ ＿＿ ＿＿。","ops":["ずくめの","春《はる》になった","祝《いわ》い事《ごと》","重《かさ》なり"],"a":2,"f":"優勝《ゆうしょう》と受賞《じゅしょう》が重《かさ》なり祝《いわ》い事《ごと》ずくめの春《はる》になった。","t":"우승과 수상이 겹쳐 경사뿐인 봄이 됐다.","y":"重なり → 祝い事 → ずくめの → 春になった 순서로 연결한다. ★는 2번째다. 「Nずくめ」의 접속은 제한된 N + ずくめ예요. いいことずくめ・黒ずくめ처럼 일이나 색 등이 한 종류로 일관됨을 나타내요.","r":["3번째 조각이다. 「祝い事」 바로 뒤에 온다.","4번째 조각이다. 「ずくめの」 바로 뒤에 온다.","","1번째 조각이다. 「祝い事」 앞에서 시작한다."],"pg":519},"N1-38-Q03":{"id":"N1-38-Q03","lv":"N1","k":"문맥 연습","s":"保存《ほぞん》活動《かつどう》は町《まち》ぐるみで進《すす》めることになった。ただ、貴重《きちょう》な資料《しりょう》を誰《だれ》でも持《も》ち出《だ》し（　）にするわけにはいかず、貸《か》し出《だ》しの規則《きそく》を整《ととの》えた。","ops":["まみれ","ぐるみ","ずくめ","放題《ほうだい》"],"a":3,"f":"保存《ほぞん》活動《かつどう》は町《まち》ぐるみで進《すす》めることになった。ただ、貴重《きちょう》な資料《しりょう》を誰《だれ》でも持《も》ち出《だ》し放題《ほうだい》にするわけにはいかず、貸《か》し出《だ》しの規則《きそく》を整《ととの》えた。","t":"보존 활동은 온 마을이 함께 추진하기로 했다. 다만 귀중한 자료를 아무나 마음대로 가지고 나가게 할 수는 없어 대출 규정을 마련했다.","y":"Vます형 어간／일부 Vたい + 放題（ほうだい） · 대출 규칙은 귀한 자료를 아무나 제한 없이 가져가는 상황을 막으려는 것이에요. 食べ放題처럼 제도상 무제한일 수도 있고, 言いたい放題처럼 방종을 비판할 수도 있어요.","r":["「Nまみれ」는 ‘물질이 들러붙어 뒤덮임’에 쓰여요. 몸이나 물건이 달갑지 않은 물질로 뒤덮여 있어요. 지워야 하거나 씻어야 하는 상태가 전형적이에요.","「Nぐるみ」는 ‘관련 집단 전체가 함께 참여함’에 쓰여요. 한 개인만이 아니라 그 집단을 통째로 포함해 참여하거나 관련됨을 나타내요.","「Nずくめ」는 ‘같은 종류 일색임’에 쓰여요. いいことずくめ・黒ずくめ처럼 일이나 색 등이 한 종류로 일관됨을 나타내요.",""],"pg":519},"N1-39-Q01":{"id":"N1-39-Q01","lv":"N1","k":"문형 선택","s":"浜辺《はまべ》では波《なみ》が寄《よ》せ（　）返《かえ》しつ、同《おな》じ音《おと》を繰《く》り返《かえ》していた。","ops":["といわず","といい","ともなく","つ"],"a":3,"f":"浜辺《はまべ》では波《なみ》が寄《よ》せつ返《かえ》しつ、同《おな》じ音《おと》を繰《く》り返《かえ》していた。","t":"해변에서는 파도가 밀려왔다 밀려가며 같은 소리를 되풀이했다.","y":"두 동사의 ます형 어간 + つ … つ · 行きつ戻りつ처럼 번갈아 일어나는 동작을 압축해 묘사해요. 자주 함께 쓰는 동사 짝이 있어요.","r":["「AといわずBといわず」는 ‘어느 부분이랄 것 없이 전부’에 쓰여요. 서로 다른 부위나 시간대를 들어 예외 없는 범위를 나타내요.","「AといいBといい」는 ‘몇 가지 대표 항목을 들어 평가함’에 쓰여요. 모양과 색처럼 구체적 측면을 들고 뒤에서 공통된 인상이나 평가를 밝혀요.","「Vるともなく＋같은 V」는 ‘뚜렷한 의도 없이 함’에 쓰여요. 적극적으로 보거나 들으려 한 게 아닌데 의식에 들어온 일이에요. どこからともなく와는 구성이 달라요.",""],"pg":520},"N1-39-Q02":{"id":"N1-39-Q02","lv":"N1","k":"문장 배열","s":"この宿《やど》は＿＿ ＿＿ ★ ＿＿。","ops":["見事《みごと》だ","料理《りょうり》といい","季節《きせつ》の生《い》かし方が","庭《にわ》といい"],"a":2,"f":"この宿《やど》は庭《にわ》といい料理《りょうり》といい季節《きせつ》の生《い》かし方《かた》が見事《みごと》だ。","t":"이 숙소는 정원이나 음식이나 계절을 살리는 솜씨가 훌륭하다.","y":"庭といい → 料理といい → 季節の生かし方が → 見事だ 순서로 연결한다. ★는 3번째다. 「AといいBといい」의 접속은 N + といい + N + といい + 총평예요. 모양과 색처럼 구체적 측면을 들고 뒤에서 공통된 인상이나 평가를 밝혀요.","r":["4번째 조각이다. 「季節の生かし方が」 바로 뒤에 온다.","2번째 조각이다. 「庭といい」 바로 뒤에 온다.","","1번째 조각이다. 「料理といい」 앞에서 시작한다."],"pg":520},"N1-39-Q03":{"id":"N1-39-Q03","lv":"N1","k":"문맥 연습","s":"港《みなと》で船《ふね》を見《み》るともなく見《み》ていると、海面《かいめん》に不思議《ふしぎ》な模様《もよう》が浮《う》かんだ。小舟《こぶね》が行《い》き（　）戻《もど》りつ、少《すこ》しずつ網《あみ》を引《ひ》いていたのだ。","ops":["といい","といわず","ともなく","つ"],"a":3,"f":"港《みなと》で船《ふね》を見《み》るともなく見《み》ていると、海面《かいめん》に不思議《ふしぎ》な模様《もよう》が浮《う》かんだ。小舟《こぶね》が行《い》きつ戻《もど》りつ、少《すこ》しずつ網《あみ》を引《ひ》いていたのだ。","t":"항구에서 배를 무심코 바라보는데 수면에 이상한 무늬가 떠올랐다. 작은 배가 오가면서 조금씩 그물을 끌고 있었던 것이다.","y":"두 동사의 ます형 어간 + つ … つ · 작은 배가 그물을 끌기 위해 앞으로 갔다 뒤로 돌아오기를 되풀이해요. 行きつ戻りつ처럼 번갈아 일어나는 동작을 압축해 묘사해요. 자주 함께 쓰는 동사 짝이 있어요.","r":["「AといいBといい」는 ‘몇 가지 대표 항목을 들어 평가함’에 쓰여요. 모양과 색처럼 구체적 측면을 들고 뒤에서 공통된 인상이나 평가를 밝혀요.","「AといわずBといわず」는 ‘어느 부분이랄 것 없이 전부’에 쓰여요. 서로 다른 부위나 시간대를 들어 예외 없는 범위를 나타내요.","「Vるともなく＋같은 V」는 ‘뚜렷한 의도 없이 함’에 쓰여요. 적극적으로 보거나 들으려 한 게 아닌데 의식에 들어온 일이에요. どこからともなく와는 구성이 달라요.",""],"pg":520},"N1-40-Q01":{"id":"N1-40-Q01","lv":"N1","k":"문형 선택","s":"申請《しんせい》は本人《ほんにん》（　）法定《ほうてい》代理《だいり》人《にん》のいずれかが行《おこな》う。","ops":["てしかるべきだ","か否《いな》か","ものとする","もしくは"],"a":3,"f":"申請《しんせい》は本人《ほんにん》もしくは法定《ほうてい》代理《だいり》人《にん》のいずれかが行《おこな》う。","t":"신청은 본인 또는 법정대리인 중 한 사람이 한다.","y":"N／동일 구조 성분 + もしくは + 대안 · 규정에서 ‘또는’을 나타내요. 일반적인 신청 안내라면 제시한 방법 중 어느 하나를 선택할 수 있어요.","r":["‘도리상 마땅히 해야 한다는 평가’의 뜻이다. 자격·책임·업적을 고려하면 그렇게 하는 것이 합당하다고 주장해요. 이미 그렇게 됐는지는 별개예요.","‘판정해야 하는 양자택일적 쟁점’의 뜻이다. ～かどうか의 격식 있는 형태예요. 적합한지, 인정할지 등 판정의 쟁점을 절로 만들어요.","‘규정·약정으로 정함’의 뜻이다. 계약·규칙에서 앞으로 적용할 약속을 명시해요. 상황을 추측하거나 희망하는 문장이 아니에요.",""],"pg":521},"N1-40-Q02":{"id":"N1-40-Q02","lv":"N1","k":"문장 배열","s":"担当《たんとう》部局《ぶきょく》は＿＿ ＿＿ ★ ＿＿。","ops":["べきだ","公表《こうひょう》して","検証《けんしょう》結果《けっか》を","しかる"],"a":3,"f":"担当《たんとう》部局《ぶきょく》は検証《けんしょう》結果《けっか》を公表《こうひょう》してしかるべきだ。","t":"담당 부서는 검증 결과를 공표하는 것이 마땅하다.","y":"検証結果を → 公表して → しかる → べきだ 순서로 연결한다. ★는 3번째다. 「～てしかるべきだ」의 접속은 Vて + しかるべきだ예요. 자격·책임·업적을 고려하면 그렇게 하는 것이 합당하다고 주장해요. 이미 그렇게 됐는지는 별개예요.","r":["4번째 조각이다. 「しかる」 바로 뒤에 온다.","2번째 조각이다. 「検証結果を」 바로 뒤에 온다.","1번째 조각이다. 「公表して」 앞에서 시작한다.",""],"pg":521},"N1-40-Q03":{"id":"N1-40-Q03","lv":"N1","k":"문맥 연습","s":"異議《いぎ》は本人《ほんにん》（　）代理《だいり》人《にん》のいずれかが申《もう》し立《た》てられる。ただ、代理《だいり》人《にん》にも必要《ひつよう》書類《しょるい》が分《わ》かるように、主催者《しゅさいしゃ》は手順《てじゅん》を明記《めいき》してしかるべきだ。","ops":["ものとする","か否《いな》か","てしかるべきだ","もしくは"],"a":3,"f":"異議《いぎ》は本人《ほんにん》もしくは代理《だいり》人《にん》のいずれかが申《もう》し立《た》てられる。ただ、代理《だいり》人《にん》にも必要《ひつよう》書類《しょるい》が分《わ》かるように、主催者《しゅさいしゃ》は手順《てじゅん》を明記《めいき》してしかるべきだ。","t":"이의는 본인 또는 대리인 중 한 사람이 제기할 수 있다. 다만 대리인도 필요 서류를 알도록 주최자는 절차를 명시하는 것이 마땅하다.","y":"N／동일 구조 성분 + もしくは + 대안 · 본인과 대리인 중 「いずれか」 한 사람이 이의를 내면 돼요. 규정에서 ‘또는’을 나타내요. 일반적인 신청 안내라면 제시한 방법 중 어느 하나를 선택할 수 있어요.","r":["‘규정·약정으로 정함’의 뜻이다. 계약·규칙에서 앞으로 적용할 약속을 명시해요. 상황을 추측하거나 희망하는 문장이 아니에요.","‘판정해야 하는 양자택일적 쟁점’의 뜻이다. ～かどうか의 격식 있는 형태예요. 적합한지, 인정할지 등 판정의 쟁점을 절로 만들어요.","‘도리상 마땅히 해야 한다는 평가’의 뜻이다. 자격·책임·업적을 고려하면 그렇게 하는 것이 합당하다고 주장해요. 이미 그렇게 됐는지는 별개예요.",""],"pg":521},"N1-41-Q01":{"id":"N1-41-Q01","lv":"N1","k":"문형 선택","s":"公開《こうかい》すれば個人《こじん》が特定《とくてい》され（　）。念《ねん》のため地名《ちめい》を消《け》そう。","ops":["ないとも限《かぎ》らない","までのことだ","始末《しまつ》だ","べくもない"],"a":0,"f":"公開《こうかい》すれば個人《こじん》が特定《とくてい》されないとも限《かぎ》らない。念《ねん》のため地名《ちめい》を消《け》そう。","t":"공개하면 개인이 특정될 가능성도 있다. 만일에 대비해 지명을 지우자.","y":"Vない형 + とも限らない · 가능성이 낮더라도 혹시 생길 수 있어 대비한다는 판단에 어울려요.","r":["","‘다른 길이 막히면 그렇게 하면 그만임’의 뜻이다. 대안이 없거나 일이 뜻대로 되지 않을 때 남은 행동을 담담하게 말해요. 과거형에서는 한 행동의 범위를 한정하기도 해요.","‘사태가 달갑지 않은 지경에 이름’의 뜻이다. 사태가 점점 나빠져 마지막에는 이런 일까지 생겼다고 비판하거나 한탄해요.","가능성이 남지 않을 만큼 불가능하다고 단정해요."],"pg":522},"N1-41-Q02":{"id":"N1-41-Q02","lv":"N1","k":"문장 배열","s":"機械《きかい》が動《うご》かなければ＿＿ ＿＿ ★ ＿＿。","ops":["ことだ","までの","手《て》で","仕上《しあ》げる"],"a":1,"f":"機械《きかい》が動《うご》かなければ手《て》で仕上《しあ》げるまでのことだ。","t":"기계가 작동하지 않으면 손으로 마무리하면 그만이다.","y":"手で → 仕上げる → までの → ことだ 순서로 연결한다. ★는 3번째다. 「～までのことだ」의 접속은 V사전형 + までのことだ예요. 대안이 없거나 일이 뜻대로 되지 않을 때 남은 행동을 담담하게 말해요. 과거형에서는 한 행동의 범위를 한정하기도 해요.","r":["4번째 조각이다. 「までの」 바로 뒤에 온다.","","1번째 조각이다. 「仕上げる」 앞에서 시작한다.","2번째 조각이다. 「手で」 바로 뒤에 온다."],"pg":522},"N1-41-Q03":{"id":"N1-41-Q03","lv":"N1","k":"문맥 연습","s":"今後《こんご》、同《おな》じ不《ふ》具合《ぐあい》が起《お》き（　）ので、記録《きろく》を残《のこ》したい。責任者《せきにんしゃ》も「費用《ひよう》が明確《めいかく》なら追加《ついか》調査《ちょうさ》を認《みと》めないものでもない」と、条件《じょうけん》付《つ》きで応《おう》じた。","ops":["べくもない","までのことだ","始末《しまつ》だ","ないとも限《かぎ》らない"],"a":3,"f":"今後《こんご》、同《おな》じ不《ふ》具合《ぐあい》が起《お》きないとも限《かぎ》らないので、記録《きろく》を残《のこ》したい。責任者《せきにんしゃ》も「費用《ひよう》が明確《めいかく》なら追加《ついか》調査《ちょうさ》を認《みと》めないものでもない」と、条件《じょうけん》付《つ》きで応《おう》じた。","t":"앞으로 같은 이상이 생길 가능성도 있어 기록을 남기고 싶다. 책임자도 “비용이 명확하다면 추가 조사를 인정할 의향이 전혀 없지는 않다.”라며 조건부로 응했다.","y":"Vない형 + とも限らない · 재발할 가능성을 완전히 버릴 수 없기 때문에 기록을 남기자는 주장입니다. 가능성이 낮더라도 혹시 생길 수 있어 대비한다는 판단에 어울려요.","r":["가능성이 남지 않을 만큼 불가능하다고 단정해요.","‘다른 길이 막히면 그렇게 하면 그만임’의 뜻이다. 대안이 없거나 일이 뜻대로 되지 않을 때 남은 행동을 담담하게 말해요. 과거형에서는 한 행동의 범위를 한정하기도 해요.","‘사태가 달갑지 않은 지경에 이름’의 뜻이다. 사태가 점점 나빠져 마지막에는 이런 일까지 생겼다고 비판하거나 한탄해요.",""],"pg":522},"N1-42-Q01":{"id":"N1-42-Q01","lv":"N1","k":"문형 선택","s":"形式《けいしき》上《じょう》は自由《じゆう》参加《さんか》でも、不《ふ》参加《さんか》が許《ゆる》されなければ義務《ぎむ》（　）。","ops":["には無理《むり》がある","といったところだ","も同然《どうぜん》だ","とて"],"a":2,"f":"形式《けいしき》上《じょう》は自由《じゆう》参加《さんか》でも、不《ふ》参加《さんか》が許《ゆる》されなければ義務《ぎむ》も同然《どうぜん》だ。","t":"형식상 자유 참가라도 불참이 허용되지 않으면 의무나 다름없다.","y":"N／Vた + も同然だ（どうぜんだ） · 형식상 완성되거나 확정된 것은 아니어도 실제 상태는 거의 같다고 평가해요.","r":["‘그 해석이나 추론을 뒷받침하기 어려움’의 뜻이다. 증거나 전제와 결론 사이에 논리적 간격이 있음을 지적해요.","‘대략 이 정도라는 한정적 평가’의 뜻이다. 전체 상황을 어림하거나 과장하지 않고 대략적인 수준을 제시해요.","","「Nとて」는 ‘그런 위치의 사람조차 예외가 아님’에 쓰여요. 격식을 갖춰 ‘~라 해도, ~도 역시’라고 말해요. 특별해 보이는 대상에도 같은 사정이 적용돼요."],"pg":523},"N1-42-Q02":{"id":"N1-42-Q02","lv":"N1","k":"문장 배열","s":"音《おと》の出《で》ないラジオは＿＿ ＿＿ ★ ＿＿。","ops":["同然《どうぜん》だ","箱《ばこ》も","今《いま》の私《わたくし》には","ただの"],"a":1,"f":"音《おと》の出《で》ないラジオは今《いま》の私《わたくし》にはただの箱《ばこ》も同然《どうぜん》だ。","t":"소리가 나지 않는 라디오는 지금의 내게 그저 상자나 다름없다.","y":"今の私には → ただの → 箱も → 同然だ 순서로 연결한다. ★는 3번째다. 「～も同然だ」의 접속은 N／Vた + も同然だ（どうぜんだ）예요. 형식상 완성되거나 확정된 것은 아니어도 실제 상태는 거의 같다고 평가해요.","r":["4번째 조각이다. 「箱も」 바로 뒤에 온다.","","1번째 조각이다. 「ただの」 앞에서 시작한다.","2번째 조각이다. 「今の私には」 바로 뒤에 온다."],"pg":523},"N1-42-Q03":{"id":"N1-42-Q03","lv":"N1","k":"문맥 연습","s":"試行《しこう》は全《ぜん》五十《ごじゅう》校《こう》のうち五《ご》校《こう》、ようやく一《いち》割《わり》に届《とど》いたといったところだ。しかも希望《きぼう》校《こう》だけの参加《さんか》である。この数字《すうじ》から全校《ぜんこう》の支持《しじ》が得《え》られたと結論《けつろん》づける（　）。","ops":["には無理《むり》がある","とて","といったところだ","も同然《どうぜん》だ"],"a":0,"f":"試行《しこう》は全《ぜん》五十《ごじゅう》校《こう》のうち五《ご》校《こう》、ようやく一《いち》割《わり》に届《とど》いたといったところだ。しかも希望《きぼう》校《こう》だけの参加《さんか》である。この数字《すうじ》から全校《ぜんこう》の支持《しじ》が得《え》られたと結論《けつろん》づけるには無理《むり》がある。","t":"시범 운영은 전체 50개 학교 중 다섯 곳, 겨우 10%에 닿은 정도다. 게다가 희망한 학교만 참여했다. 이 수치로 모든 학교의 지지를 얻었다고 결론짓기에는 무리가 있다.","y":"N／V사전형 + には無理がある, 주장 + とするには無理がある · 자원한 학교만 참여했으므로 그 결과를 전체의 지지로 해석하는 데 무리가 있어요. 증거나 전제와 결론 사이에 논리적 간격이 있음을 지적해요.","r":["","「Nとて」는 ‘그런 위치의 사람조차 예외가 아님’에 쓰여요. 격식을 갖춰 ‘~라 해도, ~도 역시’라고 말해요. 특별해 보이는 대상에도 같은 사정이 적용돼요.","‘대략 이 정도라는 한정적 평가’의 뜻이다. 전체 상황을 어림하거나 과장하지 않고 대략적인 수준을 제시해요.","‘실질적으로 이미 그 상태와 같음’의 뜻이다. 형식상 완성되거나 확정된 것은 아니어도 실제 상태는 거의 같다고 평가해요."],"pg":523},"N5-M-01":{"id":"N5-M-01","lv":"N5","k":"문형 선택","s":"天気予報《てんきよほう》では、午後《ごご》はたぶん雪《ゆき》（　）。","ops":["でしょう","から","しか","けど"],"a":0,"f":"天気予報《てんきよほう》では、午後《ごご》はたぶん雪《ゆき》でしょう。","t":"일기 예보에 따르면 오후에는 아마 눈이 올 거예요.","y":"「天気予報では、午後はたぶん雪〔　〕。」에서 필요한 의미는 ‘앞으로의 일을 예상함’이다. 일기 예보처럼 짐작을 정중하게 말해요. 반드시 일어난다는 뜻까지 담지는 않아요.","r":["","이유나 출발점을 이어요.","부정과 함께 범위를 한정해요.","‘앞뒤 사정이 다름’의 뜻이다. 회화에서 두 내용을 대조해요. 끝을 흐려 상대의 반응을 기다릴 때도 있어요."],"pg":92},"N5-M-02":{"id":"N5-M-02","lv":"N5","k":"문형 선택","s":"夜《よる》の九時《くじ》ですが、店《みせ》は（　）開いています。","ops":["初《はじ》めて","いくら","まだ","どれ"],"a":2,"f":"夜《よる》の九時《くじ》ですが、店《みせ》はまだ開いています。","t":"밤 아홉 시이지만 가게는 아직 열려 있어요.","y":"「夜の九時ですが、店は〔　〕開いています。」에서 필요한 의미는 ‘지금까지 이어짐’이다. 예상한 변화가 일어나기 전이에요. 긍정형에서는 상태의 지속, 부정형에서는 미완료를 나타내요.","r":["‘이전에 없던 첫 경험’의 뜻이다. 그때까지 한 번도 해 본 적이 없던 일이에요. 반복을 부탁할 때와 구별해요.","가격을 물을 때 써요.","","여럿 중 어느 것인지 물어요."],"pg":92},"N5-M-03":{"id":"N5-M-03","lv":"N5","k":"문형 선택","s":"この町《まち》で生《う》まれた（　）に、昔《むかし》の話《はなし》を聞《き》きました。","ops":["もの","ひ","ひと","ところ"],"a":2,"f":"この町《まち》で生《う》まれたひとに、昔《むかし》の話《はなし》を聞《き》きました。","t":"이 동네에서 태어난 사람에게 옛날이야기를 들었어요.","y":"「この町で生まれた〔　〕に、昔の話を聞きました。」에서 필요한 의미는 ‘행동과 관련된 사람’이다. 앞 절이 설명하는 사람이 누구인지 나타내요.","r":["행동과 관련된 사물. 쓰거나 찾거나 만든 물건을 나타내요.","행동과 관련된 날. 행동이 있었거나 있을 날짜를 나타내요.","","행동과 관련된 장소. 행동이 일어나는 곳을 나타내요. 여기서는 진행 단계라는 뜻으로 쓰지 않아요."],"pg":92},"N5-M-04":{"id":"N5-M-04","lv":"N5","k":"문형 선택","s":"テーブルの上《うえ》に五《いつ》つかぎがあります。あなたのかぎは（　）ですか。","ops":["どれ","どちら","いちばん","二番目に"],"a":0,"f":"テーブルの上《うえ》に五《いつ》つかぎがあります。あなたのかぎはどれですか。","t":"탁자 위에 열쇠가 다섯 개 있어요. 당신 열쇠는 어느 것인가요?","y":"「テーブルの上に五つかぎがあります。あなたのかぎは〔　〕ですか。」에서 필요한 의미는 ‘여럿 중 어느 것’이다. 눈앞의 선택지가 서너 개 이상일 때 그중 무엇인지 물어요.","r":["","두 선택지 중 어느 쪽. 두 가지를 비교할 때 어느 쪽인지 물어요.","가장 높은 순위. 정해진 범위에서 첫째가는 대상을 말해요.","두 번째 순위. 가장 높은 것의 바로 다음 순위예요. にばんめに라고 읽어요."],"pg":93},"N5-M-05":{"id":"N5-M-05","lv":"N5","k":"문형 선택","s":"答《こた》えがわからないときは、無理《むり》に答《こた》え（　）。","ops":["なければなりません","てもいいです","なくてもいいです","てはいけません"],"a":2,"f":"答《こた》えがわからないときは、無理《むり》に答《こた》えなくてもいいです。","t":"답을 모를 때는 무리해서 대답하지 않아도 돼요.","y":"「答えがわからないときは、無理に答え〔　〕。」에서 필요한 의미는 ‘생략할 수 있는 일’이다. 그 행동을 하지 않아도 괜찮다는 뜻이에요. 해서는 안 된다는 뜻은 없어요.","r":["반드시 해야 하는 의무. 사정이나 규칙 때문에 해야 하는 행동을 말해요.","해도 되는 허가. 해당 행동을 해도 괜찮다는 뜻이에요. 이 단원에서는 て 바로 앞까지 문제에 보여 줘요.","","하면 안 되는 금지. 그 행동을 하지 말라는 규칙을 밝혀요. て형이 で로 끝나는 동사라면 ではいけません이 돼요."],"pg":93},"N5-M-06":{"id":"N5-M-06","lv":"N5","k":"문형 선택","s":"となりのおばさんが、私《わたし》に手作《てづく》りのジャムを（　）。","ops":["かりました","あげました","もらいました","くれました"],"a":3,"f":"となりのおばさんが、私《わたし》に手作《てづく》りのジャムをくれました。","t":"이웃 아주머니가 제게 직접 만든 잼을 주셨어요.","y":"「となりのおばさんが、私に手作りのジャムを〔　〕。」에서 필요한 의미는 ‘상대가 내 쪽에 줌’이다. 준 사람이 주어이고 선물이 화자나 화자 쪽으로 와요.","r":["돌려줄 물건을 빌림. 일시적으로 쓸 뿐 소유자가 바뀌지 않아요. 반납 단서가 중요해요.","내 쪽에서 상대에게 줌. 주는 쪽을 주어로 놓고 다른 사람에게 건넨 선물을 말해요.","받은 사람 입장의 선물. 누구에게서 받았는지 받는 사람을 중심으로 말해요. 돌려줄 약속은 없어요.",""],"pg":93},"N5-M-07":{"id":"N5-M-07","lv":"N5","k":"문형 선택","s":"二《ふた》つの駅《えき》のうち、西《にし》の駅《えき》（　）大《おお》きいです。","ops":["とちがう","より","のほうが","とおなじ"],"a":2,"f":"二《ふた》つの駅《えき》のうち、西《にし》の駅《えき》のほうが大《おお》きいです。","t":"두 역 중 서쪽 역 쪽이 더 커요.","y":"「二つの駅のうち、西の駅〔　〕大きいです。」에서 필요한 의미는 ‘더 그러한 쪽’이다. 둘 중 어느 쪽의 성질이 더 강한지 가리켜요.","r":["서로 다른 성질. 비교하는 면에서 일치하지 않는다고 말해요. 어느 쪽이 더 큰지는 알려 주지 않아요.","무엇보다라는 기준. 크고 작음이나 빠르고 느림을 비교할 때 기준 대상을 표시해요.","","같은 성질·값. 색, 크기, 값 등이 일치한다고 말해요."],"pg":94},"N5-M-08":{"id":"N5-M-08","lv":"N5","k":"문형 선택","s":"この二枚《にまい》のパンは厚《あつ》（　）が少《すこ》し違《ちが》います。","ops":["くて","に","さ","で"],"a":2,"f":"この二枚《にまい》のパンは厚《あつ》さが少《すこ》し違《ちが》います。","t":"이 빵 두 조각은 두께가 조금 달라요.","y":"「この二枚のパンは厚〔　〕が少し違います。」에서 필요한 의미는 ‘성질의 정도를 나타내는 명사’이다. 大きい는 大きさ(크기), 高い는 高さ(높이)가 돼요. 뒤에 を・が 등을 붙여 측정하거나 비교할 수 있어요.","r":["い형용사의 특징을 연결. 広くて明るい처럼 앞 성질과 다음 성질을 이어요. いい는 よくて예요.","な형용사로 동작의 방식을 수식. 静かに話す처럼 ‘어떤 상태로’ 행동하는지 말해요.","","な형용사의 특징을 연결. きれいで静か처럼 특징을 이어요. 장소나 수단을 나타내는 조사 で와 구별해요."],"pg":94},"N5-M-09":{"id":"N5-M-09","lv":"N5","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★です。","ops":["三《さん》まい","旅行《りょこう》の","はった切符《きっぷ》は","アルバムに"],"a":0,"f":"旅行《りょこう》のアルバムにはった切符《きっぷ》は三《さん》まいです。","t":"여행 앨범에 붙인 표는 세 장입니다.","y":"旅行の → アルバムに → はった切符は → 三まい. 얇고 납작한 물건의 수의 뜻으로, ★는 4번째다. 종이, 사진, 셔츠처럼 납작하게 펼 수 있는 것을 세어요.","r":["","1번째, 「アルバムに」 앞에 온다.","3번째, 「アルバムに」 다음, 「三まい」 앞에 온다.","2번째, 「旅行の」 다음, 「はった切符は」 앞에 온다."],"pg":94},"N5-M-10":{"id":"N5-M-10","lv":"N5","k":"문장 배열","s":"＿＿ ＿＿ ★ ＿＿ます。","ops":["取《と》って","忘《わす》れた","えんぴつを","き"],"a":0,"f":"忘《わす》れたえんぴつを取《と》ってきます。","t":"두고 온 연필을 가지러 갔다 올게요.","y":"忘れた → えんぴつを → 取って → き. 작은 っ를 쓰는 연결의 뜻으로, ★는 3번째다. 買う・待つ・取る는 마지막 가나 대신 って를 붙여요. 行く도 이 꼴이에요.","r":["","1번째, 「えんぴつを」 앞에 온다.","2번째, 「忘れた」 다음, 「取って」 앞에 온다.","4번째, 「取って」 다음에 온다."],"pg":96},"N5-M-11":{"id":"N5-M-11","lv":"N5","k":"글의 문법","s":"きのうは朝から雪でした。妹と私はうちで絵をかきました。私の絵は机の上です。妹の絵は机の（⑪）にあります。妹の絵は、いすといすの間のゆかにあります。机はそのすぐ上です。二人《ふたり》の絵を夕方《ゆうがた》、母に見せました。母は「どちらも好きだよ」と（⑫）。　（⑪） に入るのはどれか。","ops":["上","右","下","左"],"a":2,"f":"きのうは朝から雪でした。妹と私はうちで絵をかきました。私の絵は机の上です。妹の絵は机の下にあります。妹の絵は、いすといすの間のゆかにあります。机はそのすぐ上です。二人《ふたり》の絵を夕方《ゆうがた》、母に見せました。母は「どちらも好きだよ」と（⑫）。","t":"어제는 아침부터 눈이 왔습니다. 여동생과 나는 집에서 그림을 그렸습니다. 내 그림은 책상 위에 있습니다. 동생 그림은 책상 아래에 있습니다. 동생 그림은 의자 사이 바닥에 있습니다. 책상은 그 바로 위에 있습니다. 둘의 그림을 저녁에 어머니께 보여 드렸습니다. 어머니는 둘 다 좋다고 말씀하셨습니다.","y":"바닥에 있는 그림의 바로 위에 책상이 있다. 기준을 책상으로 바꾸면 그림은 그 아래가 된다.","r":["위에 둔 그림은 화자의 것이다","오른쪽이라는 근거가 없다","","왼쪽이 되면 바로 위에 책상이 있다는 말과 맞지 않는다"],"mark":"（⑪）","pg":96},"N5-M-12":{"id":"N5-M-12","lv":"N5","k":"글의 문법","s":"きのうは朝から雪でした。妹と私はうちで絵をかきました。私の絵は机の上です。妹の絵は机の（⑪）にあります。妹の絵は、いすといすの間のゆかにあります。机はそのすぐ上です。二人《ふたり》の絵を夕方《ゆうがた》、母に見せました。母は「どちらも好きだよ」と（⑫）。　（⑫） に入るのはどれか。","ops":["読みます","来ました","言いました","見ます"],"a":2,"f":"きのうは朝から雪でした。妹と私はうちで絵をかきました。私の絵は机の上です。妹の絵は机の（⑪）にあります。妹の絵は、いすといすの間のゆかにあります。机はそのすぐ上です。二人《ふたり》の絵を夕方《ゆうがた》、母に見せました。母は「どちらも好きだよ」と言いました。","t":"어제는 아침부터 눈이 왔습니다. 여동생과 나는 집에서 그림을 그렸습니다. 내 그림은 책상 위에 있습니다. 동생 그림은 책상 아래에 있습니다. 동생 그림은 의자 사이 바닥에 있습니다. 책상은 그 바로 위에 있습니다. 둘의 그림을 저녁에 어머니께 보여 드렸습니다. 어머니는 둘 다 좋다고 말씀하셨습니다.","y":"「どちらも好きだよ」と는 어머니가 말한 내용이다. 어제 저녁에 끝난 일이어서 과거형으로 마친다.","r":["읽을 글이 없다","도착할 장소가 없다","","그림을 이미 보여 주었고 인용한 말이 이어진다"],"mark":"（⑫）","pg":96},"N4-M-01":{"id":"N4-M-01","lv":"N4","k":"문형 선택","s":"「明日は朝早《あさはや》いから、地図《ちず》を今のうちに印刷《いんさつ》しておいてくれる？」「うん、今すぐ印刷《いんさつ》し（　）よ。」","ops":["たがる","っぱなし","ちゃだめだ","とく"],"a":3,"f":"「明日は朝早《あさはや》いから、地図《ちず》を今のうちに印刷《いんさつ》しておいてくれる？」「うん、今すぐ印刷《いんさつ》しとくよ。」","t":"“내일 아침이 이르니까 미리 지도를 출력해 둘래?” “응, 지금 바로 출력해 둘게.”","y":"부탁을 うん으로 받아들이고 今すぐ라고 약속한다. 印刷しておく가 회화에서 印刷しとく로 줄어든다.","r":["다른 사람의 욕구 관찰과 다르다","방치한 상태는 미리 해 두겠다는 약속이 아니다","인쇄하면 안 된다는 금지가 되어 수락과 어긋난다",""],"pg":191},"N4-M-02":{"id":"N4-M-02","lv":"N4","k":"문형 선택","s":"この箱《はこ》に何《なに》が入《はい》っている（　）知《し》っていますか。","ops":["でも","か","ながら","場合《ばあい》は"],"a":1,"f":"この箱《はこ》に何《なに》が入《はい》っているか知《し》っていますか。","t":"이 상자에 무엇이 들었는지 아세요?","y":"「この箱に何が入っている〔　〕知っていますか。」에서 필요한 의미는 ‘구체적인 정보를 간접적으로 물음’이다. いつ・どこ・何처럼 답을 요구하는 말이 이미 있으면 그 질문을 か로 감싸요.","r":["‘한 가지 예를 들어 제안함’의 뜻이다. 특정 대상만 고집하지 않고 ‘~라도’ 하며 가볍게 권해요.","","동사 어간에 붙어 동시 진행을 나타내요.","‘그 상황에 해당할 때’의 뜻이다. 규칙이나 안내에서 특정 사정이 생겼을 때의 대응을 이어요."],"pg":191},"N4-M-03":{"id":"N4-M-03","lv":"N4","k":"문형 선택","s":"ベルが鳴《な》ると、選手《せんしゅ》は一斉《いっせい》に走《はし》り（　）。","ops":["てばかりいる","ことがある","まま","出《だ》した"],"a":3,"f":"ベルが鳴《な》ると、選手《せんしゅ》は一斉《いっせい》に走《はし》り出《だ》した。","t":"벨이 울리자 선수들이 일제히 달리기 시작했어요.","y":"「ベルが鳴ると、選手は一斉に走り〔　〕。」에서 필요한 의미는 ‘동작이 갑자기 시작됨’이다. 泣き出す처럼 눈앞에서 새로운 움직임이 시작되는 순간을 잡아요.","r":["‘한 행동에 지나치게 치우침’의 뜻이다. 같은 행동만 하는 모습에 화자의 불만이나 걱정이 실리기 쉬워요.","‘때때로 그런 일이 있음’의 뜻이다. 반복되는 생활에서 가끔 예외가 생긴다는 말이에요. 과거 경험을 물으면 앞에 た형이 와요.","‘한 상태를 유지함’의 뜻이다. 원래 바뀔 수도 있었던 상태가 뒤의 행동 중에도 이어져요.",""],"pg":191},"N4-M-04":{"id":"N4-M-04","lv":"N4","k":"문형 선택","s":"子《こ》どもたちは楽《たの》し（　）歌《うた》っています。","ops":["がって","がする","たがって","そうに"],"a":3,"f":"子《こ》どもたちは楽《たの》しそうに歌《うた》っています。","t":"아이들이 즐거운 듯 노래하고 있어요.","y":"「子どもたちは楽し〔　〕歌っています。」에서 필요한 의미는 ‘겉으로 보이는 모습대로 행동함’이다. 楽しそうだ를 동사를 꾸미는 형태로 바꾸면 楽しそうに예요. 전해 들었다는 뜻의 そうだ와 접속이 달라요.","r":["‘감정을 겉으로 드러냄’의 뜻이다. 怖い에서 い를 빼고 怖がる로 만들면 무서워하는 기색을 보이는 사람이 주어가 돼요.","‘소리·냄새·맛을 느낌’의 뜻이다. 소리나 냄새가 저절로 느껴지는 상황을 나타내요. 사람이 일부러 만드는 동작과 구별해요.","‘남이 하고 싶어 하는 행동’의 뜻이다. 남의 바람이 말이나 행동에 드러날 때 써요. 본인이 자신의 바람을 말할 때는 보통 ～たい예요.",""],"pg":192},"N4-M-05":{"id":"N4-M-05","lv":"N4","k":"문형 선택","s":"後《うし》ろの席《せき》まで声《こえ》が届《とど》く（　）、マイクを使《つか》ってください。","ops":["ように","のに","ために","に"],"a":0,"f":"後《うし》ろの席《せき》まで声《こえ》が届《とど》くように、マイクを使《つか》ってください。","t":"뒷자리까지 목소리가 닿도록 마이크를 사용해 주세요.","y":"「後ろの席まで声が届く〔　〕、マイクを使ってください。」에서 필요한 의미는 ‘바라는 결과가 가능하도록’이다. 보이거나 들리는 상태, 잊지 않기 같은 결과를 얻기 위해 하는 행동을 말해요.","r":["","하는 데 필요한 용도·비용. 그 일을 하는 데 무엇이 편리하거나 얼마나 걸리는지를 말해요. 이때 のに에는 역접 뜻이 없어요.","스스로 실현하려는 목적. 무엇을 이루려고 의도적으로 행동하는지를 밝혀요. 같은 사람이 목표를 세우고 행동하는 예가 많아요.","이동해서 하려는 일. 놀러 가기·마중하러 오기처럼 어떤 장소로 움직이는 목적을 밝히세요."],"pg":192},"N4-M-06":{"id":"N4-M-06","lv":"N4","k":"문형 선택","s":"手《て》で運《はこ》ぶなら、四角《しかく》い箱《はこ》と丸《まる》い筒《つつ》では、四角《しかく》い箱《はこ》（　）持《も》ちやすいです。","ops":["ほど","より","の中《なか》で","のほうが"],"a":3,"f":"手《て》で運《はこ》ぶなら、四角《しかく》い箱《はこ》と丸《まる》い筒《つつ》では、四角《しかく》い箱《はこ》のほうが持《も》ちやすいです。","t":"손으로 나른다면 네모난 상자와 둥근 통 중 네모난 상자 쪽이 더 들기 쉽습니다.","y":"「手で運ぶなら、四角い箱と丸い筒では、四角い箱〔　〕持ちやすいです。」에서 필요한 의미는 ‘두 대상 중 성질이 더한 쪽’이다. 두 가지 중 어느 쪽이 더 좋은지·빠른지 말할 때 그쪽을 지목해요.","r":["기준만큼에 미치지 못함. 기준 대상의 정도에는 이르지 않는다는 뜻을 만들어 줘요.","비교의 기준점. 다른 대상의 성질을 기준보다 높거나 낮다고 말해요. 앞 명사가 기준이에요.","여럿을 비교할 범위. 여럿 가운데 가장 두드러진 하나를 고를 때 그 범위를 먼저 밝혀요.",""],"pg":192},"N4-M-07":{"id":"N4-M-07","lv":"N4","k":"문형 선택","s":"卒業式《そつぎょうしき》の写真《しゃしん》ができましたら、ご家族《かぞく》にも一枚《いちまい》ずつ（　）。","ops":["伺《うかが》います","申《もう》します","拝見《はいけん》します","お送《おく》りします"],"a":3,"f":"卒業式《そつぎょうしき》の写真《しゃしん》ができましたら、ご家族《かぞく》にも一枚《いちまい》ずつお送《おく》りします。","t":"졸업식 사진이 나오면 가족분들께도 한 장씩 보내 드리겠습니다.","y":"「卒業式の写真ができましたら、ご家族にも一枚ずつ〔　〕。」에서 필요한 의미는 ‘상대에게 보내 드림’이다. 내가 자료·물건 등을 상대에게 발송하거나 전달하는 일을 말해요.","r":["제가 찾아뵙거나 여쭘. 상대편 장소로 가거나 상대에게 질문을 드리는 행위에 써요.","제 이름을 말씀드림. 자신이나 자기편의 이름을 소개할 때 「～と申します」라고 정중히 밝혀요.","제가 자료를 봄. 상대가 제공한 문서·그림 등을 내가 보는 일을 낮추어 말해요.",""],"pg":193},"N4-M-08":{"id":"N4-M-08","lv":"N4","k":"문형 선택","s":"今《いま》、係《かかり》の人《ひと》が一枚《いちまい》ずつ切符《きっぷ》を調《しら》べて（　）。","ops":["しまいました","おきます","います","あります"],"a":2,"f":"今《いま》、係《かかり》の人《ひと》が一枚《いちまい》ずつ切符《きっぷ》を調《しら》べています。","t":"지금 담당자가 표를 한 장씩 확인하고 있습니다.","y":"「今、係の人が一枚ずつ切符を調べて〔　〕。」에서 필요한 의미는 ‘지금 진행하거나 계속하는 중’이다. 지금 행하는 동작이나 일정 기간 이어지는 상태를 말해요. 이 단원에서는 동작 진행에 주목해요.","r":["이미 끝냈거나 그만 해 버림. 동작이 끝까지 이루어졌어요. 무엇을 잃거나 잘못했을 때는 아쉬움도 느껴져요.","다음 일을 위해 미리 함. 나중에 쓸 준비나 편의를 위해 지금 또는 앞으로 어떤 행동을 해 둬요.","","의도적으로 해 둔 결과. 누군가 목적을 갖고 준비해 그 결과가 현재 남아 있어요. 준비된 물건을 が로 나타낼 수 있어요."],"pg":193},"N4-M-09":{"id":"N4-M-09","lv":"N4","k":"문장 배열","s":"＿＿ ＿＿ ★ ＿＿ところです。","ops":["届《とど》きましたか。","お知《し》らせが","私《わたし》はたった今《いま》","それを送信《そうしん》した"],"a":2,"f":"お知《し》らせが届《とど》きましたか。私《わたし》はたった今《いま》それを送信《そうしん》したところです。","t":"알림이 도착했나요? 저는 바로 방금 그것을 전송한 참입니다.","y":"お知らせが → 届きましたか。 → 私はたった今 → それを送信した. 바로 방금 끝낸 시점의 뜻으로, ★는 3번째다. 그 행동이 끝난 직후를 정확한 기준 시점으로 삼아요.","r":["2번째, 「お知らせが」 다음, 「私はたった今」 앞에 온다.","1번째, 「届きましたか。」 앞에 온다.","","4번째, 「私はたった今」 다음에 온다."],"pg":193},"N4-M-10":{"id":"N4-M-10","lv":"N4","k":"문장 배열","s":"＿＿ ★ ＿＿ ＿＿いいですか。","ops":["返《かえ》したいんですが、","どこに置《お》けば","借《か》りた自転車《じてんしゃ》を","昨日《きのう》"],"a":2,"f":"昨日《きのう》借《か》りた自転車《じてんしゃ》を返《かえ》したいんですが、どこに置《お》けばいいですか。","t":"어제 빌린 자전거를 반납하고 싶은데 어디에 두면 되나요?","y":"昨日 → 借りた自転車を → 返したいんですが、 → どこに置けば. 사정을 먼저 말하고 요청을 이음의 뜻으로, ★는 2번째다. 자신의 상황을 먼저 말한 뒤 조언·허락·도움을 자연스럽게 구해요.","r":["3번째, 「借りた自転車を」 다음, 「どこに置けば」 앞에 온다.","4번째, 「返したいんですが、」 다음에 온다.","","1번째, 「借りた自転車を」 앞에 온다."],"pg":195},"N4-M-11":{"id":"N4-M-11","lv":"N4","k":"글의 문법","s":"夏休《なつやす》みに、私は友だちと港へ行きました。船の写真《しゃしん》をとるためです。駅までの道はよく知っていますが、駅から港までは歩いた（⑪）。地図《ちず》を見ても、どの道を行ったらいいか分からなくて、駅の人に聞きました。　「私も今から港へ行きますよ」とその人は言いました。それで、私たちはその人に、入り口まで案内《あんない》して（⑫）。初めての道でしたが、途中《とちゅう》で大きな船が見えたので、港に着く前から何枚《なんまい》も写真《しゃしん》をとりました。　（⑪） に入るのはどれか。","ops":["ことがありませんでした","ことがあります","ところでした","ほうがよかったです"],"a":0,"f":"夏休《なつやす》みに、私は友だちと港へ行きました。船の写真《しゃしん》をとるためです。駅までの道はよく知っていますが、駅から港までは歩いたことがありませんでした。地図《ちず》を見ても、どの道を行ったらいいか分からなくて、駅の人に聞きました。　「私も今から港へ行きますよ」とその人は言いました。それで、私たちはその人に、入り口まで案内《あんない》して（⑫）。初めての道でしたが、途中《とちゅう》で大きな船が見えたので、港に着く前から何枚《なんまい》も写真《しゃしん》をとりました。","t":"여름방학에 친구와 항구에 갔습니다. 배 사진을 찍기 위해서였습니다. 역까지 길은 잘 알지만 역에서 항구까지는 걸어 본 적이 없었습니다. 지도를 봐도 어느 길로 가면 좋을지 몰라 역 직원에게 물었습니다. 그분은 자기도 이제 항구에 간다고 했습니다. 그래서 우리는 그분에게 입구까지 안내를 받았습니다. 처음 가 본 길이었지만 도중에 큰 배가 보여 항구에 도착하기도 전에 여러 장 찍었습니다.","y":"뒷부분 初めての道가 이전 경험이 없었다고 확인한다. 歩いた에 ことがない의 과거형이 온다.","r":["","이미 경험했다는 뜻이라 마지막 단락과 충돌한다","막 걷기를 마쳤다는 뜻이 된다","걸었더라면 좋았겠다는 후회가 아니다"],"mark":"（⑪）","pg":195},"N4-M-12":{"id":"N4-M-12","lv":"N4","k":"글의 문법","s":"夏休《なつやす》みに、私は友だちと港へ行きました。船の写真《しゃしん》をとるためです。駅までの道はよく知っていますが、駅から港までは歩いた（⑪）。地図《ちず》を見ても、どの道を行ったらいいか分からなくて、駅の人に聞きました。　「私も今から港へ行きますよ」とその人は言いました。それで、私たちはその人に、入り口まで案内《あんない》して（⑫）。初めての道でしたが、途中《とちゅう》で大きな船が見えたので、港に着く前から何枚《なんまい》も写真《しゃしん》をとりました。　（⑫） に入るのはどれか。","ops":["あげました","くれました","もらいました","くださいました"],"a":2,"f":"夏休《なつやす》みに、私は友だちと港へ行きました。船の写真《しゃしん》をとるためです。駅までの道はよく知っていますが、駅から港までは歩いた（⑪）。地図《ちず》を見ても、どの道を行ったらいいか分からなくて、駅の人に聞きました。　「私も今から港へ行きますよ」とその人は言いました。それで、私たちはその人に、入り口まで案内《あんない》してもらいました。初めての道でしたが、途中《とちゅう》で大きな船が見えたので、港に着く前から何枚《なんまい》も写真《しゃしん》をとりました。","t":"여름방학에 친구와 항구에 갔습니다. 배 사진을 찍기 위해서였습니다. 역까지 길은 잘 알지만 역에서 항구까지는 걸어 본 적이 없었습니다. 지도를 봐도 어느 길로 가면 좋을지 몰라 역 직원에게 물었습니다. 그분은 자기도 이제 항구에 간다고 했습니다. 그래서 우리는 그분에게 입구까지 안내를 받았습니다. 처음 가 본 길이었지만 도중에 큰 배가 보여 항구에 도착하기도 전에 여러 장 찍었습니다.","y":"주어는 私たち, 안내한 쪽은 その人に다. 주어의 입장에서 도움을 받았다.","r":["우리가 안내한 방향이 된다","안내한 사람을 주어로 삼으려면 その人が가 필요하다","","높임으로 바꾸어도 주어와 행동의 방향이 그대로 어긋난다"],"mark":"（⑫）","pg":195},"N3-M-01":{"id":"N3-M-01","lv":"N3","k":"문형 선택","s":"市《し》は外国人《がいこくじん》（　）に英語《えいご》の案内《あんない》を作成《さくせい》した。","ops":["だらけ","向《む》け","風《ふう》","らしさ"],"a":1,"f":"市《し》は外国人《がいこくじん》向《む》けに英語《えいご》の案内《あんない》を作成《さくせい》した。","t":"시는 외국인을 대상으로 영어 안내문을 만들었다.","y":"「市は外国人〔　〕に英語の案内を作成した。」에서 필요한 의미는 ‘특정 대상을 겨냥해 제작함’이다. 기획·제작·발행 단계에서 겨냥한 독자나 이용자를 나타내요.","r":["흠이나 물질이 많이 붙은 상태를 나타내요.","","‘어떤 양식·스타일을 따름’의 뜻이다. 西洋風처럼 풍미나 디자인이 어떤 계통인지 말해요.","‘그것다운 고유한 면’의 뜻이다. 그 사람이나 지역을 특징짓는 성질을 하나의 명사로 나타내요."],"pg":297},"N3-M-02":{"id":"N3-M-02","lv":"N3","k":"문형 선택","s":"畑《はたけ》で取《と》り（　）トマトをその場《ば》で食《た》べた。","ops":["合《あ》った","たての","きった","つもりだ"],"a":1,"f":"畑《はたけ》で取《と》りたてのトマトをその場《ば》で食《た》べた。","t":"밭에서 갓 딴 토마토를 그 자리에서 먹었다.","y":"「畑で取り〔　〕トマトをその場で食べた。」에서 필요한 의미는 ‘갓 끝나 신선함’이다. 만들거나 거둔 직후의 온기·신선함 등 눈앞의 상태를 강조해요.","r":["‘서로 같은 행동을 주고받음’의 뜻이다. 두 사람 이상이 서로를 향해 행동해요. 각자 혼자 끝낸 일과 구별해요.","","‘마지막까지 완수함’의 뜻이다. 남은 부분이 없어질 때까지 동작을 마쳤어요. 長い・最後まで 같은 단서가 잘 어울려요.","의도나 계획을 나타내며, 이 자리에 오는 명사 수식형과 달라요."],"pg":297},"N3-M-03":{"id":"N3-M-03","lv":"N3","k":"문형 선택","s":"店《みせ》（　）、同《おな》じ商品《しょうひん》でも値段《ねだん》が二倍《にばい》になる。","ops":["ほど","とすれば","としても","によっては"],"a":3,"f":"店《みせ》によっては、同《おな》じ商品《しょうひん》でも値段《ねだん》が二倍《にばい》になる。","t":"가게에 따라서는 같은 상품도 값이 두 배가 된다.","y":"「店〔　〕、同じ商品でも値段が二倍になる。」에서 필요한 의미는 ‘일부 경우에 한해 달라짐’이다. 모든 경우에 일반화하지 않고 그중 일부에서는 결과가 다르다고 밝혀요.","r":["‘한쪽 정도에 따라 다른 쪽도 변함’의 뜻이다. 같은 동사를 두 번 써서 두 변화가 함께 커지거나 작아지는 관계를 나타내요.","‘한 조건을 전제로 계산·추론함’의 뜻이다. 그 전제가 맞다는 가정에서 나오는 결론을 제시해요. 전제가 이미 사실로 결정된 것은 아니에요.","‘가정해도 뒤 결론은 그대로임’의 뜻이다. 불리하거나 극단적인 경우를 받아들여도 뒤의 의지나 판단은 달라지지 않아요.",""],"pg":297},"N3-M-04":{"id":"N3-M-04","lv":"N3","k":"문형 선택","s":"ドアを開《あ》けよう（　）瞬間《しゅんかん》、内側《うちがわ》から声《こえ》がした。","ops":["ふりをした","つもりだった","ことになっている","とした"],"a":3,"f":"ドアを開《あ》けようとした瞬間《しゅんかん》、内側《うちがわ》から声《こえ》がした。","t":"문을 막 열려는 순간 안쪽에서 목소리가 났다.","y":"「ドアを開けよう〔　〕瞬間、内側から声がした。」에서 필요한 의미는 ‘막 행동하려고 함’이다. 실행에 막 들어가려던 순간을 잡아요. 뒤에 방해한 사건이 자주 와요.","r":["‘사실과 다르게 가장함’의 뜻이다. 실제로 그렇지 않지만 남에게는 그런 것처럼 보이게 행동해요.","‘원래 세워 둔 의도’의 뜻이다. 과거에 품었던 의도예요. 실제 결과가 달라졌다는 내용과 자주 짝을 이뤄요.","‘이미 정해진 규칙·약속’의 뜻이다. 학교나 조직에서 정해 둔 규칙, 이미 합의한 일정을 설명해요.",""],"pg":298},"N3-M-05":{"id":"N3-M-05","lv":"N3","k":"문형 선택","s":"転《ころ》んで、白《しろ》い服《ふく》は泥《どろ》（　）になった。","ops":["がち","気味《ぎみ》","だらけ","っぽい"],"a":2,"f":"転《ころ》んで、白《しろ》い服《ふく》は泥《どろ》だらけになった。","t":"넘어져서 흰옷이 진흙투성이가 됐다.","y":"「転んで、白い服は泥〔　〕になった。」에서 필요한 의미는 ‘달갑지 않은 것이 가득함’이다. 흠집·먼지·오류 등이 많은 상태예요. 공간이나 대상에 실제로 무엇이 많이 붙거나 들어 있어요.","r":["‘좋지 않은 일이 자주 생김’의 뜻이다. 한 번의 변화보다 일정 기간 반복되는 경향을 나타내요.","‘약간 그런 상태나 징후’의 뜻이다. 진단을 단정하기보다 가벼운 상태를 말해요. 疲れ気味・遅れ気味처럼 써요.","","‘그런 성질이나 인상이 강함’의 뜻이다. 子どもっぽい처럼 인상이나 성질을 말해요. 色＋っぽい는 색이 그쪽에 가까워 보인다는 뜻이에요."],"pg":298},"N3-M-06":{"id":"N3-M-06","lv":"N3","k":"문형 선택","s":"「徒歩《とほ》」（　）、歩《ある》いて移動《いどう》することです。","ops":["というのは","きり","ということだ","っけ"],"a":0,"f":"「徒歩《とほ》」というのは、歩《ある》いて移動《いどう》することです。","t":"‘도보’란 걸어서 이동하는 것을 뜻합니다.","y":"「「徒歩」〔　〕、歩いて移動することです。」에서 필요한 의미는 ‘말의 뜻을 정의함’이다. 생소한 용어를 먼저 꺼내고 무슨 뜻인지 풀어요. 정의는 ～のことです 등으로 맺을 수 있어요.","r":["","범위를 한정하거나 마지막 행동 이후의 단절을 나타내요.","‘들은 소식을 전달함’의 뜻이다. 정보 출처와 함께 남이 전한 내용을 전달해요. 같은 표현이 추론에 쓰일 때는 출처 대신 앞의 근거를 봐요.","‘알았던 사실을 떠올려 확인함’의 뜻이다. 기억이 선명하지 않을 때 자신이나 상대에게 다시 물어요."],"pg":298},"N3-M-07":{"id":"N3-M-07","lv":"N3","k":"문형 선택","s":"食《た》べ（　）パンを置《お》いて電話《でんわ》に出《で》た。","ops":["かけの","合《あ》った","つもりだ","きった"],"a":0,"f":"食《た》べかけのパンを置《お》いて電話《でんわ》に出《で》た。","t":"먹다 만 빵을 놓고 전화를 받았다.","y":"「食べ〔　〕パンを置いて電話に出た。」에서 필요한 의미는 ‘하다 만 상태’이다. 이미 시작했지만 끝내지 않은 대상을 가리켜요.","r":["","‘서로 같은 행동을 주고받음’의 뜻이다. 두 사람 이상이 서로를 향해 행동해요. 각자 혼자 끝낸 일과 구별해요.","의도나 계획을 나타내며, 이 자리에 오는 명사 수식형과 달라요.","‘마지막까지 완수함’의 뜻이다. 남은 부분이 없어질 때까지 동작을 마쳤어요. 長い・最後まで 같은 단서가 잘 어울려요."],"pg":299},"N3-M-08":{"id":"N3-M-08","lv":"N3","k":"문형 선택","s":"京都《きょうと》（　）、どんな町《まち》なの？","ops":["っけ","って","ということだ","きり"],"a":1,"f":"京都《きょうと》って、どんな町《まち》なの？","t":"교토 말이야, 어떤 마을이야?","y":"「京都〔　〕、どんな町なの？」에서 필요한 의미는 ‘말하려는 대상을 가볍게 꺼냄’이다. 「猫ってかわいいね」의 って는 그 대상에 관해 말을 시작해요. 인용 뒤의 って와 문장 구조를 구별해요.","r":["‘알았던 사실을 떠올려 확인함’의 뜻이다. 기억이 선명하지 않을 때 자신이나 상대에게 다시 물어요.","","‘들은 소식을 전달함’의 뜻이다. 정보 출처와 함께 남이 전한 내용을 전달해요. 같은 표현이 추론에 쓰일 때는 출처 대신 앞의 근거를 봐요.","범위를 한정하거나 마지막 행동 이후의 단절을 나타내요."],"pg":299},"N3-M-09":{"id":"N3-M-09","lv":"N3","k":"문장 배열","s":"「発表《はっぴょう》は★ ＿＿ ＿＿ ＿＿。」","ops":["だった","月曜日《げつようび》","来週《らいしゅう》の","っけ"],"a":2,"f":"「発表《はっぴょう》は来週《らいしゅう》の月曜日《げつようび》だったっけ。」","t":"“발표가 다음 주 월요일이었던가?”","y":"来週の → 月曜日 → だった → っけ. 알았던 사실을 떠올려 확인함의 뜻으로, ★는 1번째다. 「～っけ」의 접속은 보통형·정중형 + っけ예요. 기억이 선명하지 않을 때 자신이나 상대에게 다시 물어요.","r":["3번째 조각이다. 「月曜日」 바로 뒤에 온다.","2번째 조각이다. 「来週の」 바로 뒤에 온다.","","4번째 조각이다. 「だった」 바로 뒤에 온다."],"pg":299},"N3-M-10":{"id":"N3-M-10","lv":"N3","k":"문장 배열","s":"自分《じぶん》が司会《しかい》を＿＿ ＿＿ ★ ＿＿長《なが》さに気《き》づいた。","ops":["初めて、","準備にかかる時間の","担当して","事前の"],"a":3,"f":"自分が司会を担当して初めて、事前の準備にかかる時間の長さに気づいた。","t":"내가 직접 사회를 맡고서야 사전 준비에 걸리는 시간이 얼마나 긴지 알았다.","y":"担当して → 初めて、→ 事前の → 準備にかかる時間の. 司会を 다음에 担当する가 오고 て初めて가 깨달음의 계기를 만든다. 끝은 時間の長さ다.","r":["担当して에 붙는 두 번째 조각이다.","뒤의 長さ와 연결되는 마지막 조각이다.","司会を의 서술어이므로 맨 먼저 온다.",""],"pg":301},"N3-M-11":{"id":"N3-M-11","lv":"N3","k":"글의 문법","s":"近所《きんじょ》の図書館《としょかん》に「本の病院《びょういん》」という看板《かんばん》が出た。ページの切れた本を持っていくと、直し方を教えてもらえるそうだ。私は子どものころに読んだ絵本《えほん》を持って出かけた。最後《さいご》のページが半分《はんぶん》なくなっていたので、きっと新しい紙をはって、元の絵をかいてくれるだろうと思っていた。　（⑪）、係の人は、同じ絵本《えほん》をもう一冊持ってきて、私の前に置いた。「ここにはどんな絵がありましたか。まず、見ないでかいてみませんか」。私は覚えていたとおり、大きな赤い船をかいた。　それから二冊《にさつ》を比べて、びっくりした。本当《ほんとう》の船は小さく、色も白だった。だが、母がよく、白い船は夕方《ゆうがた》には赤く見えると話してくれたことも思い出した。結局《けっきょく》、小さな紙にかいた自分《じぶん》の絵を、はらずに本にはさんで帰った。いつでも本当《ほんとう》の絵と自分《じぶん》の記憶《きおく》の中の絵の両方《りょうほう》を（⑫）からだ。　（⑪） に入るのはどれか。","ops":["そのうえ","つまり","ところが","たとえば"],"a":2,"f":"近所《きんじょ》の図書館《としょかん》に「本の病院《びょういん》」という看板《かんばん》が出た。ページの切れた本を持っていくと、直し方を教えてもらえるそうだ。私は子どものころに読んだ絵本《えほん》を持って出かけた。最後《さいご》のページが半分《はんぶん》なくなっていたので、きっと新しい紙をはって、元の絵をかいてくれるだろうと思っていた。　ところが、係の人は、同じ絵本《えほん》をもう一冊持ってきて、私の前に置いた。「ここにはどんな絵がありましたか。まず、見ないでかいてみませんか」。私は覚えていたとおり、大きな赤い船をかいた。　それから二冊《にさつ》を比べて、びっくりした。本当《ほんとう》の船は小さく、色も白だった。だが、母がよく、白い船は夕方《ゆうがた》には赤く見えると話してくれたことも思い出した。結局《けっきょく》、小さな紙にかいた自分《じぶん》の絵を、はらずに本にはさんで帰った。いつでも本当《ほんとう》の絵と自分《じぶん》の記憶《きおく》の中の絵の両方《りょうほう》を（⑫）からだ。","t":"근처 도서관에 ‘책 병원’ 간판이 걸렸다. 페이지가 찢어진 책을 가져가면 고치는 법을 배울 수 있다고 한다. 나는 어릴 때 읽던 그림책을 가져갔다. 마지막 쪽이 반쯤 없어져 새 종이를 붙이고 원래 그림을 그려 줄 줄 알았다. 그런데 담당자는 같은 그림책을 한 권 더 가져다 놓고 어떤 그림이 있었는지 보지 말고 먼저 그려 보라고 했다. 기억대로 커다란 빨간 배를 그렸다. 두 권을 비교하고 놀랐다. 실제 배는 작고 하얬다. 하지만 어머니가 흰 배도 저녁엔 빨갛게 보인다고 자주 말씀하시던 게 기억났다. 결국 내 그림은 붙이지 않고 끼워서 돌아왔다. 언제든 원래 그림과 기억 속 그림 둘 다 즐길 수 있게 하고 싶었기 때문이다.","y":"담당자가 복원해 줄 거라는 예상과 본인이 먼저 그리라는 실제 제안이 다르다.","r":["같은 방향의 추가가 아니다","예상과 제안을 같은 내용으로 볼 수 없다","","복원의 실례가 아니라 예상을 깨는 응답이다"],"mark":"（⑪）","pg":301},"N3-M-12":{"id":"N3-M-12","lv":"N3","k":"글의 문법","s":"近所《きんじょ》の図書館《としょかん》に「本の病院《びょういん》」という看板《かんばん》が出た。ページの切れた本を持っていくと、直し方を教えてもらえるそうだ。私は子どものころに読んだ絵本《えほん》を持って出かけた。最後《さいご》のページが半分《はんぶん》なくなっていたので、きっと新しい紙をはって、元の絵をかいてくれるだろうと思っていた。　（⑪）、係の人は、同じ絵本《えほん》をもう一冊持ってきて、私の前に置いた。「ここにはどんな絵がありましたか。まず、見ないでかいてみませんか」。私は覚えていたとおり、大きな赤い船をかいた。　それから二冊《にさつ》を比べて、びっくりした。本当《ほんとう》の船は小さく、色も白だった。だが、母がよく、白い船は夕方《ゆうがた》には赤く見えると話してくれたことも思い出した。結局《けっきょく》、小さな紙にかいた自分《じぶん》の絵を、はらずに本にはさんで帰った。いつでも本当《ほんとう》の絵と自分《じぶん》の記憶《きおく》の中の絵の両方《りょうほう》を（⑫）からだ。　（⑫） に入るのはどれか。","ops":["一つに決めたかった","捨てることにした","忘れなければならなかった","楽しめるようにしたかった"],"a":3,"f":"近所《きんじょ》の図書館《としょかん》に「本の病院《びょういん》」という看板《かんばん》が出た。ページの切れた本を持っていくと、直し方を教えてもらえるそうだ。私は子どものころに読んだ絵本《えほん》を持って出かけた。最後《さいご》のページが半分《はんぶん》なくなっていたので、きっと新しい紙をはって、元の絵をかいてくれるだろうと思っていた。　（⑪）、係の人は、同じ絵本《えほん》をもう一冊持ってきて、私の前に置いた。「ここにはどんな絵がありましたか。まず、見ないでかいてみませんか」。私は覚えていたとおり、大きな赤い船をかいた。　それから二冊《にさつ》を比べて、びっくりした。本当《ほんとう》の船は小さく、色も白だった。だが、母がよく、白い船は夕方《ゆうがた》には赤く見えると話してくれたことも思い出した。結局《けっきょく》、小さな紙にかいた自分《じぶん》の絵を、はらずに本にはさんで帰った。いつでも本当《ほんとう》の絵と自分《じぶん》の記憶《きおく》の中の絵の両方《りょうほう》を楽しめるようにしたかったからだ。","t":"근처 도서관에 ‘책 병원’ 간판이 걸렸다. 페이지가 찢어진 책을 가져가면 고치는 법을 배울 수 있다고 한다. 나는 어릴 때 읽던 그림책을 가져갔다. 마지막 쪽이 반쯤 없어져 새 종이를 붙이고 원래 그림을 그려 줄 줄 알았다. 그런데 담당자는 같은 그림책을 한 권 더 가져다 놓고 어떤 그림이 있었는지 보지 말고 먼저 그려 보라고 했다. 기억대로 커다란 빨간 배를 그렸다. 두 권을 비교하고 놀랐다. 실제 배는 작고 하얬다. 하지만 어머니가 흰 배도 저녁엔 빨갛게 보인다고 자주 말씀하시던 게 기억났다. 결국 내 그림은 붙이지 않고 끼워서 돌아왔다. 언제든 원래 그림과 기억 속 그림 둘 다 즐길 수 있게 하고 싶었기 때문이다.","y":"はらずに와 はさんで가 고정하지 않고 꺼내 볼 수 있게 한 행동이다. 両方도 두 그림을 살리는 동기를 확인한다.","r":["하나를 택하지 않았다","소중한 그림을 보관했다","회상을 없애려는 상황이 아니다",""],"mark":"（⑫）","pg":301},"N2-M-01":{"id":"N2-M-01","lv":"N2","k":"문형 선택","s":"うそをつい（　）、自分をよく見せたくない。","ops":["て以来","てばかりはいられない","よりほかない","てまで"],"a":3,"f":"うそをついてまで、自分をよく見せたくない。","t":"거짓말까지 해 가며 자신을 좋게 보이고 싶지는 않다.","y":"「うそをつい〔　〕、自分をよく見せたくない。」에서 필요한 의미는 ‘그렇게 큰 대가까지 치르는 선’이다. 과한 수단이라고 느끼는 평가가 자주 따라요. ～てまで…たくない에서는 그 대가를 거부해요.","r":["한 시점 이후 이어지는 경과를 나타내요.","‘같은 상태만 계속할 수 없음’의 뜻이다. 사정이 바뀌어 걱정하거나 기다리는 상태에서 행동으로 옮겨야 함을 말해요.","‘다른 선택이 남지 않음’의 뜻이다. 현실적인 대안을 모두 제외한 뒤 남은 한 가지를 말해요.",""],"pg":408},"N2-M-02":{"id":"N2-M-02","lv":"N2","k":"문형 선택","s":"今日は町の祭りです。（　）、私は子どもの頃ここで太鼓をたたきました。","ops":["かえって","それなのに","あるいは","ちなみに"],"a":3,"f":"今日は町の祭りです。ちなみに、私は子どもの頃ここで太鼓をたたきました。","t":"오늘은 마을 축제예요. 참고로 저는 어릴 때 여기서 북을 쳤어요.","y":"「今日は町の祭りです。〔　〕、私は子どもの頃ここで太鼓をたたきました。」에서 필요한 의미는 ‘관련된 참고 정보로 잠시 옮겨 감’이다. 개인적인 여담을 덧붙여요. 필수 조건보다는 앞 화제와 연관된 흥미로운 사실이나 참고를 덧붙여요.","r":["‘의도와 반대되는 효과가 생김’의 뜻이다. 좋게 만들려고 한 행동 자체가 오히려 반대 결과를 가져왔어요.","‘앞의 사실에서 예상한 것과 반대임’의 뜻이다. 둘 다 사실이지만 앞 내용에서 자연히 기대한 결과와 실제가 달라요.","여럿 중 하나의 대안이나 또 다른 가능성을 제시해요.",""],"pg":408},"N2-M-03":{"id":"N2-M-03","lv":"N2","k":"문형 선택","s":"ベルが鳴るか鳴ら（　）、生徒は席を立った。","ops":["あげく","ないかのうちに","かと思ったら","ところだった"],"a":1,"f":"ベルが鳴るか鳴らないかのうちに、生徒は席を立った。","t":"종이 울리기가 무섭게 학생들은 자리에서 일어났다.","y":"「ベルが鳴るか鳴ら〔　〕、生徒は席を立った。」에서 필요한 의미는 ‘앞 동작이 끝날 틈도 없이 다음 일이 생김’이다. 첫 동작이 일어났는지 구분하기 어려울 만큼 시간 간격이 짧아요.","r":["‘오랜 경과 끝의 달갑지 않은 결말’의 뜻이다. 고민·논쟁·수고가 쌓였는데도 좋지 않은 결과로 끝났음을 드러내요.","","‘관찰한 직후 뜻밖의 변화’의 뜻이다. 눈앞에서 확인한 상태가 채 지속되지 않고 예상 밖의 다음 상태로 바뀌어요.","‘하마터면 일어날 뻔함’의 뜻이다. 직전까지 갔다가 피한 사건이므로 그 일은 실제로 일어나지 않았어요."],"pg":408},"N2-M-04":{"id":"N2-M-04","lv":"N2","k":"문형 선택","s":"朝早く並んだ（　）。最前列で演奏が聞けた。","ops":["末に","だけましだ","甲斐があった","だけに"],"a":2,"f":"朝早く並んだ甲斐があった。最前列で演奏が聞けた。","t":"이른 아침에 줄을 선 보람이 있었다. 맨 앞줄에서 연주를 들었다.","y":"「朝早く並んだ〔　〕。最前列で演奏が聞けた。」에서 필요한 의미는 ‘노력할 보람이 있었음’이다. 좋은 결과 덕분에 앞의 수고가 헛되지 않았다고 평가해요.","r":["‘긴 과정을 거쳐 얻은 결과’의 뜻이다. 시간을 들인 토의·검토·고민 뒤 어떤 결과에 이르렀는지 말해요.","‘불만 중에서도 그나마 나음’의 뜻이다. 더 나쁜 가능성과 비교해 지금 확보한 최소한의 이점을 인정해요.","","‘특별한 사정 때문에 결과가 더욱 큼’의 뜻이다. 기대·경험·지위 등 앞 사정 때문에 뒤의 감정이나 판단이 더 강하다고 말해요."],"pg":409},"N2-M-05":{"id":"N2-M-05","lv":"N2","k":"문형 선택","s":"電車がなくても歩け（　）が、一時間はかかる。","ops":["なくはない","ものではない","というものではない","っこない"],"a":0,"f":"電車がなくても歩けなくはないが、一時間はかかる。","t":"전철이 없어도 걸을 수는 있지만 한 시간은 걸린다.","y":"「電車がなくても歩け〔　〕が、一時間はかかる。」에서 필요한 의미는 ‘약하게 가능성을 인정함’이다. 가능하더라도 조건이나 부담이 남을 때의 조심스러운 긍정이에요.","r":["","‘일반적인 도리로 행동을 말림’의 뜻이다. 남이 지켜야 할 도리나 예의를 들어 타이르는 문형이에요.","‘단순 기준 하나로 일반화할 수 없음’의 뜻이다. 수량·비용 등의 조건만 채우면 항상 성립한다는 생각에 제한을 둬요.","‘가능성이 전혀 없다고 강하게 말함’의 뜻이다. 친한 대화에서 화자가 불가능하다고 강하게 단정해요."],"pg":409},"N2-M-06":{"id":"N2-M-06","lv":"N2","k":"문형 선택","s":"許可が下り（　）、工事を始められない。","ops":["ないことには","次第で","てこそ","限りでは"],"a":0,"f":"許可が下りないことには、工事を始められない。","t":"허가가 나지 않고서는 공사를 시작할 수 없다.","y":"「許可が下り〔　〕、工事を始められない。」에서 필요한 의미는 ‘먼저 충족해야 할 전제가 있음’이다. 앞 단계가 이루어지지 않으면 뒤의 판단이나 행동도 불가능해요.","r":["","‘무엇에 달려 결과가 달라짐’의 뜻이다. 결정을 좌우하는 요인을 나타내요. 동사 어간 뒤 次第는 ‘하는 즉시’라는 다른 용법이에요.","‘그 행동을 해야 비로소 성립함’의 뜻이다. 어떤 가치를 실현하거나 이해하는 데 결정적인 행동을 강조해요.","‘확인한 범위 안에서 판단함’의 뜻이다. 말할 수 있는 근거가 어디까지인지 한정해요. 범위 밖의 사정은 단정하지 않아요."],"pg":409},"N2-M-07":{"id":"N2-M-07","lv":"N2","k":"문형 선택","s":"名前（　）、顔だけははっきり覚えている。","ops":["からして","にすぎない","にかかわらず","はともかく"],"a":3,"f":"名前はともかく、顔だけははっきり覚えている。","t":"이름은 제쳐 두고 얼굴만큼은 똑똑히 기억한다.","y":"「名前〔　〕、顔だけははっきり覚えている。」에서 필요한 의미는 ‘한 항목에 대한 판단을 보류함’이다. 그 문제를 뒤로 미루고 지금 더 말하고 싶은 다른 점을 꺼내요.","r":["‘첫 사례 하나만 봐도 전체 성격이 드러남’의 뜻이다. 전체를 따지기 전부터 눈에 띄는 단서 하나를 들어 평가해요.","어떤 것에 지나지 않는다는 한정이에요.","‘조건을 따지지 않고 적용함’의 뜻이다. 해당 요인이 어느 쪽이든 기준이나 결론은 같아요.",""],"pg":410},"N2-M-08":{"id":"N2-M-08","lv":"N2","k":"문형 선택","s":"父はかつて写真の記録係（　）、工事現場を回っていた。","ops":["として","を代表して","にとって","のもとで"],"a":0,"f":"父はかつて写真の記録係として、工事現場を回っていた。","t":"아버지는 한때 사진 기록 담당자로서 공사 현장을 돌아다녔다.","y":"「父はかつて写真の記録係〔　〕、工事現場を回っていた。」에서 필요한 의미는 ‘어떤 자격이나 용도로’이다. 인물의 역할 또는 물건의 쓰임을 지정해요.","r":["","단체를 대신하여. 여럿의 뜻을 가지고 한 사람이 말하거나 행동해요.","그 사람 입장에서는. 유익함·어려움 등 뒤 평가가 누구에게 해당하는지 밝혀요.","지도나 감독 아래. 누구의 가르침·감독 또는 어떤 조건 아래 이루어졌는지 밝혀요."],"pg":410},"N2-M-09":{"id":"N2-M-09","lv":"N2","k":"문장 배열","s":"＿＿ ＿＿ ＿＿ ★べきではない。","ops":["評価する","聞き取りを","一度しただけで、","方言の話し手を"],"a":0,"f":"聞き取りを一度しただけで、方言の話し手を評価するべきではない。","t":"면담을 한 번 했다는 이유만으로 방언 화자를 평가해서는 안 된다.","y":"聞き取りを → 一度しただけで、 → 方言の話し手を → 評価する. 도리상 삼가야 함의 뜻으로, ★는 4번째다. 윤리나 판단 기준에 비추어 어떤 행동을 해서는 안 된다고 말해요.","r":["","1번째, 「一度しただけで、」 앞에 온다.","2번째, 「聞き取りを」 다음, 「方言の話し手を」 앞에 온다.","3번째, 「一度しただけで、」 다음, 「評価する」 앞에 온다."],"pg":410},"N2-M-10":{"id":"N2-M-10","lv":"N2","k":"문장 배열","s":"★ ＿＿ ＿＿ ＿＿引かない。","ops":["水は","雨が","グラウンドの","やまない限り、"],"a":1,"f":"雨がやまない限り、グラウンドの水は引かない。","t":"비가 그치지 않는 한 운동장의 물은 빠지지 않는다.","y":"雨が → やまない限り、 → グラウンドの → 水は. 충족 전에는 불가능의 뜻으로, ★는 1번째다. 앞 조건이 생기지 않는 동안 뒤 상태가 달라지지 않아요.","r":["4번째, 「グラウンドの」 다음에 온다.","","3번째, 「やまない限り、」 다음, 「水は」 앞에 온다.","2번째, 「雨が」 다음, 「グラウンドの」 앞에 온다."],"pg":412},"N2-M-11":{"id":"N2-M-11","lv":"N2","k":"글의 문법","s":"地域の新聞に、一枚の古い写真を送ってくださった方がいる。駅前にまだ大きな池があったころの写真だ。編集部で相談し、池を埋めて広場にした経緯を紹介する記事と一緒に掲載した。撮影された場所も時期も分かっていたので、それで写真の役目は終わったつもりでいた。　（⑪）、翌朝から電話が続いた。写真の右端に、荷物を運ぶ自転車が半分だけ写っている。その自転車は昔、町のどの店で使っていたものかという問い合わせだ。記事の準備をしていたときには、むしろ切ってしまおうと考えていた部分だった。　持ち主を探すうちに、配達の道順を覚えている人や、荷台を直したことのある人まで現れた。そこで、次の号では、この写真をもう一度使うことにした。ただし、池の説明を補うためではない。町で物を買うことが、今のように店へ出かけることと必ずしも同じではなかった時代を、配達をしていた人と、家で待っていた人の両方からたどってみるためである。　記事に合うように写真を選ぶのは、編集の基本だろう。しかし、一見記事と関係のない部分から、次に何を調べるべきかが見えてくることもある。何を残すかを決めるのは、編集する側（⑫）。　（⑪） に入るのはどれか。","ops":["そのため","ところが","そのうえ","なぜなら"],"a":1,"f":"地域の新聞に、一枚の古い写真を送ってくださった方がいる。駅前にまだ大きな池があったころの写真だ。編集部で相談し、池を埋めて広場にした経緯を紹介する記事と一緒に掲載した。撮影された場所も時期も分かっていたので、それで写真の役目は終わったつもりでいた。　ところが、翌朝から電話が続いた。写真の右端に、荷物を運ぶ自転車が半分だけ写っている。その自転車は昔、町のどの店で使っていたものかという問い合わせだ。記事の準備をしていたときには、むしろ切ってしまおうと考えていた部分だった。　持ち主を探すうちに、配達の道順を覚えている人や、荷台を直したことのある人まで現れた。そこで、次の号では、この写真をもう一度使うことにした。ただし、池の説明を補うためではない。町で物を買うことが、今のように店へ出かけることと必ずしも同じではなかった時代を、配達をしていた人と、家で待っていた人の両方からたどってみるためである。　記事に合うように写真を選ぶのは、編集の基本だろう。しかし、一見記事と関係のない部分から、次に何を調べるべきかが見えてくることもある。何を残すかを決めるのは、編集する側（⑫）。","t":"지역 신문에 오래된 사진 한 장을 보내 주신 분이 있다. 역 앞에 큰 못이 있던 시절이다. 편집부는 못을 메워 광장을 만든 경위를 쓴 기사와 함께 실었다. 장소와 시기도 알고 있어 사진의 역할은 끝났다고 여겼다. 그런데 이튿날 아침부터 전화가 이어졌다. 사진 오른쪽 끝에 짐 나르는 자전거가 반쪽만 찍혀 있다. 옛날 동네 어느 가게에서 쓰던 것인지 문의였다. 기사를 준비할 때는 오히려 잘라 버릴까 한 부분이다. 주인을 찾다 보니 배달 경로를 기억하는 사람, 짐받이를 수리한 사람까지 나왔다. 다음 호에 사진을 다시 쓰기로 했다. 못에 관한 보충 설명이 목적은 아니다. 물건을 사는 일이 꼭 가게에 나가는 일과 같지는 않던 시대를 배달하던 사람과 집에서 기다리던 사람 양쪽에서 되짚어 보기 위해서다. 기사에 맞는 사진을 선택하는 건 편집의 기본일 것이다. 하지만 관련 없어 보이는 부분에서 다음 취재할 일이 보이기도 한다. 무엇을 남길지 정하는 사람은 편집자만이 아니다.","y":"終わったつもり였다가 독자의 연락으로 취재가 재개된다. 예상이 전환되는 곳이다.","r":["편집부의 생각이 독자 전화의 원인이 아니다","","역할이 끝난 데 한 가지 사실을 더하는 관계가 아니다","뒤 문장은 끝났다고 생각한 이유가 아니다"],"mark":"（⑪）","pg":412},"N2-M-12":{"id":"N2-M-12","lv":"N2","k":"글의 문법","s":"地域の新聞に、一枚の古い写真を送ってくださった方がいる。駅前にまだ大きな池があったころの写真だ。編集部で相談し、池を埋めて広場にした経緯を紹介する記事と一緒に掲載した。撮影された場所も時期も分かっていたので、それで写真の役目は終わったつもりでいた。　（⑪）、翌朝から電話が続いた。写真の右端に、荷物を運ぶ自転車が半分だけ写っている。その自転車は昔、町のどの店で使っていたものかという問い合わせだ。記事の準備をしていたときには、むしろ切ってしまおうと考えていた部分だった。　持ち主を探すうちに、配達の道順を覚えている人や、荷台を直したことのある人まで現れた。そこで、次の号では、この写真をもう一度使うことにした。ただし、池の説明を補うためではない。町で物を買うことが、今のように店へ出かけることと必ずしも同じではなかった時代を、配達をしていた人と、家で待っていた人の両方からたどってみるためである。　記事に合うように写真を選ぶのは、編集の基本だろう。しかし、一見記事と関係のない部分から、次に何を調べるべきかが見えてくることもある。何を残すかを決めるのは、編集する側（⑫）。　（⑫） に入るのはどれか。","ops":["に限られている","に任せるべきだった","だけではないのだ","さえいれば十分だ"],"a":2,"f":"地域の新聞に、一枚の古い写真を送ってくださった方がいる。駅前にまだ大きな池があったころの写真だ。編集部で相談し、池を埋めて広場にした経緯を紹介する記事と一緒に掲載した。撮影された場所も時期も分かっていたので、それで写真の役目は終わったつもりでいた。　（⑪）、翌朝から電話が続いた。写真の右端に、荷物を運ぶ自転車が半分だけ写っている。その自転車は昔、町のどの店で使っていたものかという問い合わせだ。記事の準備をしていたときには、むしろ切ってしまおうと考えていた部分だった。　持ち主を探すうちに、配達の道順を覚えている人や、荷台を直したことのある人まで現れた。そこで、次の号では、この写真をもう一度使うことにした。ただし、池の説明を補うためではない。町で物を買うことが、今のように店へ出かけることと必ずしも同じではなかった時代を、配達をしていた人と、家で待っていた人の両方からたどってみるためである。　記事に合うように写真を選ぶのは、編集の基本だろう。しかし、一見記事と関係のない部分から、次に何を調べるべきかが見えてくることもある。何を残すかを決めるのは、編集する側だけではないのだ。","t":"지역 신문에 오래된 사진 한 장을 보내 주신 분이 있다. 역 앞에 큰 못이 있던 시절이다. 편집부는 못을 메워 광장을 만든 경위를 쓴 기사와 함께 실었다. 장소와 시기도 알고 있어 사진의 역할은 끝났다고 여겼다. 그런데 이튿날 아침부터 전화가 이어졌다. 사진 오른쪽 끝에 짐 나르는 자전거가 반쪽만 찍혀 있다. 옛날 동네 어느 가게에서 쓰던 것인지 문의였다. 기사를 준비할 때는 오히려 잘라 버릴까 한 부분이다. 주인을 찾다 보니 배달 경로를 기억하는 사람, 짐받이를 수리한 사람까지 나왔다. 다음 호에 사진을 다시 쓰기로 했다. 못에 관한 보충 설명이 목적은 아니다. 물건을 사는 일이 꼭 가게에 나가는 일과 같지는 않던 시대를 배달하던 사람과 집에서 기다리던 사람 양쪽에서 되짚어 보기 위해서다. 기사에 맞는 사진을 선택하는 건 편집의 기본일 것이다. 하지만 관련 없어 보이는 부분에서 다음 취재할 일이 보이기도 한다. 무엇을 남길지 정하는 사람은 편집자만이 아니다.","y":"없앨 뻔한 자전거에서 독자들이 새 기사를 이끌었다. 편집자 역시 결정하지만 독자도 참여한다.","r":["결정권을 한쪽으로 제한한다","독자 의견을 배제해야 했다는 후회로 바뀐다","","독자가 방향을 바꾼 실제 사례를 무시한다"],"mark":"（⑫）","pg":412},"N1-M-01":{"id":"N1-M-01","lv":"N1","k":"문형 선택","s":"昼（　）夜といわず、工場から一日中音がした。","ops":["ともなく","といわず","と相まって","つ"],"a":1,"f":"昼といわず夜といわず、工場から一日中音がした。","t":"낮이든 밤이든 공장에서는 온종일 소리가 났다.","y":"「昼〔　〕夜といわず、工場から一日中音がした。」에서 필요한 의미는 ‘어느 부분이랄 것 없이 전부’이다. 서로 다른 부위나 시간대를 들어 예외 없는 범위를 나타내요.","r":["‘뚜렷한 의도 없이 함’의 뜻이다. 적극적으로 보거나 들으려 한 게 아닌데 의식에 들어온 일이에요. どこからともなく와는 구성이 달라요.","","서로 다른 두 요인이 함께 작용함을 나타내요.","‘서로 반대인 동작이 번갈아 일어남’의 뜻이다. 行きつ戻りつ처럼 번갈아 일어나는 동작을 압축해 묘사해요. 자주 함께 쓰는 동사 짝이 있어요."],"pg":524},"N1-M-02":{"id":"N1-M-02","lv":"N1","k":"문형 선택","s":"この本は内容（　）、手に取りやすい装丁が見事だ。","ops":["もさることながら","をそっちのけで","にかまけて","をいいことに"],"a":0,"f":"この本は内容もさることながら、手に取りやすい装丁が見事だ。","t":"이 책은 내용도 물론이지만 손에 들기 편한 장정이 훌륭하다.","y":"「この本は内容〔　〕、手に取りやすい装丁が見事だ。」에서 필요한 의미는 ‘앞의 장점도 인정하고 뒤를 더 강조함’이다. 앞 항목을 긍정적으로 인정하면서 관심을 뒤의 더 두드러진 점으로 옮겨요.","r":["","‘해야 할 대상을 뒷전으로 돌림’의 뜻이다. 앞의 명사가 뒷전으로 밀린 대상이에요. 뒤에서 실제로 열중한 일을 밝혀요.","‘한 일에 매달리느라 다른 일을 소홀히 함’의 뜻이다. 앞에 집중하느라 소홀해진 다른 일은 뒤에 나와요. 바쁜 사정을 인정하거나 반성하는 맥락에 어울려요.","‘유리한 사정을 악용함’의 뜻이다. 감독이 없거나 상대가 친절하다는 사정을 자기 편의대로 이용하는 비판이 담겨요."],"pg":524},"N1-M-03":{"id":"N1-M-03","lv":"N1","k":"문형 선택","s":"霧は薄い布の（　）、谷を覆っていた。","ops":["めいた","じみた","がましい","ごとく"],"a":3,"f":"霧は薄い布のごとく、谷を覆っていた。","t":"안개는 얇은 천처럼 계곡을 덮고 있었다.","y":"「霧は薄い布の〔　〕、谷を覆っていた。」에서 필요한 의미는 ‘문어체로 다른 것에 빗댐’이다. ～のように에 해당하는 격식 있는 비유예요. 명사를 바로 꾸밀 때는 ごとき를 써요.","r":["‘어떤 기색이나 분위기가 감돎’의 뜻이다. 謎めいた처럼 대놓고 단정하지 않고 감도는 분위기를 묘사해요. 붙는 명사의 조합이 비교적 정해져 있어요.","‘그런 티가 배어 있다는 인상’의 뜻이다. 説教じみた처럼 어떤 성질이 배어 있다고 느낄 때 써요. 비판적인 인상이 자주 따라요.","‘그런 태도가 지나쳐 부담스러움’의 뜻이다. 恩着せがましい・押し付けがましい처럼 굳어진 결합이 많아요. 상대의 말투나 자기 변명이 과하다는 평가를 담아요.",""],"pg":524},"N1-M-04":{"id":"N1-M-04","lv":"N1","k":"문형 선택","s":"変革期（　）、組織は慣例そのものを問い直した。","ops":["と相まって","に則って","を踏まえて","にあって"],"a":3,"f":"変革期にあって、組織は慣例そのものを問い直した。","t":"변혁기에 조직은 관례 자체를 재검토했다.","y":"「変革期〔　〕、組織は慣例そのものを問い直した。」에서 필요한 의미는 ‘특수한 시대·상황에 놓여 있음’이다. 특별한 환경 속에서 무엇이 중요했는지, 어떤 행동이 가능했는지 논해요.","r":["‘두 요인이 함께 작용함’의 뜻이다. 서로 다른 요인이 결합해 하나의 결과를 낳아요. 뒤는 좋은 결과와 나쁜 결과 모두 가능해요.","‘정해진 규범이나 절차를 따름’의 뜻이다. 더 나은 판단을 위해 검토하는 자료와 달리, 따라야 할 규칙이 기준이에요.","‘자료·경험을 검토해 다음 판단에 반영함’의 뜻이다. 자료에서 얻은 사실을 검토한 뒤 계획이나 결론을 세워요.",""],"pg":525},"N1-M-05":{"id":"N1-M-05","lv":"N1","k":"문형 선택","s":"資料の書き換えは許す（　）行為だとして非難された。","ops":["べからず","べからざる","べくして","べくもない"],"a":1,"f":"資料の書き換えは許すべからざる行為だとして非難された。","t":"자료를 고쳐 쓰는 일은 용납할 수 없는 행위라며 비판받았다.","y":"「資料の書き換えは許す〔　〕行為だとして非難された。」에서 필요한 의미는 ‘허용할 수 없거나 없어서는 안 될 성질’이다. 문어체로 뒤 명사를 한정해요. 欠くべからざる는 ‘빠뜨려서는 안 될’, 곧 필수라는 뜻이에요.","r":["‘표어·규정에서 단호히 금지함’의 뜻이다. 표지나 옛 규정처럼 문장을 끝내며 행위를 금지해요.","","‘조건상 필연적으로 일어남’의 뜻이다. 사후에 돌아보면 그런 결과를 낳을 원인이 충분했다고 평가해요.","‘도저히 가능하지 않음’의 뜻이다. 비교·상상·예측이 성립할 여지조차 없다는 격식 있는 판단이에요."],"pg":525},"N1-M-06":{"id":"N1-M-06","lv":"N1","k":"문형 선택","s":"遅刻が続き、ついには約束の日まで間違える（　）。","ops":["ないものでもない","ないとも限らない","始末だ","までのことだ"],"a":2,"f":"遅刻が続き、ついには約束の日まで間違える始末だ。","t":"지각이 이어지더니 마침내 약속 날짜까지 틀리는 지경이다.","y":"「遅刻が続き、ついには約束の日まで間違える〔　〕。」에서 필요한 의미는 ‘사태가 달갑지 않은 지경에 이름’이다. 사태가 점점 나빠져 마지막에는 이런 일까지 생겼다고 비판하거나 한탄해요.","r":["‘조건이 맞으면 받아들일 여지를 둠’의 뜻이다. 전면적으로 거부하지 않으며 적극적인 약속보다 한 걸음 물러나 있어요. 협상에서 자주 쓰는 어조예요.","‘그럴 가능성을 배제할 수 없음’의 뜻이다. 가능성이 낮더라도 혹시 생길 수 있어 대비한다는 판단에 어울려요.","","‘다른 길이 막히면 그렇게 하면 그만임’의 뜻이다. 대안이 없거나 일이 뜻대로 되지 않을 때 남은 행동을 담담하게 말해요. 과거형에서는 한 행동의 범위를 한정하기도 해요."],"pg":525},"N1-M-07":{"id":"N1-M-07","lv":"N1","k":"문형 선택","s":"当時の作業を想像する（　）、胸が苦しくなる。","ops":["きっての","だに","なりとも","たりとも"],"a":1,"f":"当時の作業を想像するだに、胸が苦しくなる。","t":"당시 작업을 상상하는 것만으로도 가슴이 답답해진다.","y":"「当時の作業を想像する〔　〕、胸が苦しくなる。」에서 필요한 의미는 ‘상상·생각만으로도 극단임’이다. 想像するだに처럼 그것만 해도 반응이 크다고 해요. 夢にだに思わない처럼 강한 부정에도 쓰여요.","r":["‘어떤 집단에서 손꼽힘’의 뜻이다. 어떤 범위 안에서 특히 뛰어나거나 두드러진 존재임을 밝혀요.","","‘아주 조금이나마 바람’의 뜻이다. 충분한 양을 요구하지 않고 ‘조금이라도’ 하며 요청이나 바람을 낮춰요.","‘단 하나의 예외도 허용하지 않음’의 뜻이다. 가장 작은 단위조차 허용되지 않는다는 강한 부정이에요."],"pg":526},"N1-M-08":{"id":"N1-M-08","lv":"N1","k":"문형 선택","s":"この資料は疑問を増やし（　）、解消はしない。","ops":["に即して","ないまでも","こそすれ","ものを"],"a":2,"f":"この資料は疑問を増やしこそすれ、解消はしない。","t":"이 자료는 의문을 늘릴지언정 해소하지는 않는다.","y":"「この資料は疑問を増やし〔　〕、解消はしない。」에서 필요한 의미는 ‘한 동작은 인정하되 반대 동작을 부정함’이다. A는 할망정 정반대인 B는 하지 않는다고 대비해요.","r":["실정이나 구체적 사실에 맞춘다는 뜻이에요.","‘높은 기준에 미달해도 낮은 기준은 충족함’의 뜻이다. 앞에 이상적인 수준, 뒤에 최소한 달성할 수 있는 수준을 놓아요.","","‘달리했으면 좋았을 일에 대한 유감’의 뜻이다. 실제로 하지 않은 선택을 상상하며 아쉬움이나 가벼운 책망을 나타내요. 문장 끝에서 뒤 내용을 생략하기도 해요."],"pg":526},"N1-M-09":{"id":"N1-M-09","lv":"N1","k":"문장 배열","s":"積雪で＿＿ ＿＿ ＿＿ ★。","ops":["待つわけにはいかない","とあれば、除雪車の","修理を明日まで","集落が孤立した"],"a":0,"f":"積雪で集落が孤立したとあれば、除雪車の修理を明日まで待つわけにはいかない。","t":"눈에 마을이 고립됐다면 제설차 수리를 내일까지 미룰 수 없다.","y":"集落が孤立した → とあれば、除雪車の → 修理を明日まで → 待つわけにはいかない. 특별한 사정이라면 기꺼이 행동의 뜻으로, ★는 4번째다. 평소라면 하지 않을 일도 그 사정을 생각하면 감수한다는 태도를 나타내요.","r":["","2번째, 「集落が孤立した」 다음, 「修理を明日まで」 앞에 온다.","3번째, 「とあれば、除雪車の」 다음, 「待つわけにはいかない」 앞에 온다.","1번째, 「とあれば、除雪車の」 앞에 온다."],"pg":526},"N1-M-10":{"id":"N1-M-10","lv":"N1","k":"문장 배열","s":"進捗は＿＿ ＿＿ ★ ＿＿。","ops":["ところだ","といった","全体の","三割"],"a":1,"f":"進捗は全体の三割といったところだ。","t":"진척도는 전체의 30% 정도다.","y":"全体の → 三割 → といった → ところだ. 대략 이 정도라는 한정적 평가의 뜻으로, ★는 3번째다. 「～といったところだ」의 접속은 N·수량／보통형 + といったところだ예요. 전체 상황을 어림하거나 과장하지 않고 대략적인 수준을 제시해요.","r":["4번째 조각이다. 「といった」 바로 뒤에 온다.","","1번째 조각이다. 「三割」 앞에서 시작한다.","2번째 조각이다. 「全体の」 바로 뒤에 온다."],"pg":528},"N1-M-11":{"id":"N1-M-11","lv":"N1","k":"글의 문법","s":"ある作家が、読者から届いた感想を一通も捨てずに箱にしまっている、と聞いた。さぞ創作の励みになっていることだろうと言うと、彼は、いや、あれはむしろ書き始める前には見ないようにしているのだ、と答えた。褒められた箇所をもう一度書きたくなるからかと尋ねたが、そういうことでもないらしい。　彼が見せてくれたのは、ある小説の最後に主人公が窓を開ける場面を取り上げた、二人の読者の手紙だった。一人は、主人公がようやく家を出る決心をしたのだと書き、もう一人は、外の空気を入れてこの部屋で暮らし直す気になったのだと書いていた。作者がどちらのつもりで書いたかを聞き出そうとする私に、彼は「その質問に今答えられないでいられるのが、ありがたいんです」と言った。　二通の手紙のどちらにも、私なら読み飛ばしてしまいそうな、窓を開ける前に湯を沸かすという動作が、判断の根拠として挙げられていた。同じ湯が、旅立ちの前に飲む最後の一杯にも、明日からの日常を始める最初の一杯にもなる。読者の解釈は、作者が書いた言葉を離れて勝手に広がっていく（⑪）。むしろ、その細部に寄り添えばこそ、違った方向へと伸びていくのである。　いったんそれを知ってしまうと、湯を沸かすと書くたびに、誰かがそこに何を読み取るかが先回りして浮かぶ。彼が手紙の箱を開けるのは、原稿を渡したあとに（⑫）。書くときには、まず湯を沸かすことだけを考えていたいのだそうだ。　（⑪） に入るのはどれか。","ops":["に違いない","にすぎない","に決まっている","わけではない"],"a":3,"f":"ある作家が、読者から届いた感想を一通も捨てずに箱にしまっている、と聞いた。さぞ創作の励みになっていることだろうと言うと、彼は、いや、あれはむしろ書き始める前には見ないようにしているのだ、と答えた。褒められた箇所をもう一度書きたくなるからかと尋ねたが、そういうことでもないらしい。　彼が見せてくれたのは、ある小説の最後に主人公が窓を開ける場面を取り上げた、二人の読者の手紙だった。一人は、主人公がようやく家を出る決心をしたのだと書き、もう一人は、外の空気を入れてこの部屋で暮らし直す気になったのだと書いていた。作者がどちらのつもりで書いたかを聞き出そうとする私に、彼は「その質問に今答えられないでいられるのが、ありがたいんです」と言った。　二通の手紙のどちらにも、私なら読み飛ばしてしまいそうな、窓を開ける前に湯を沸かすという動作が、判断の根拠として挙げられていた。同じ湯が、旅立ちの前に飲む最後の一杯にも、明日からの日常を始める最初の一杯にもなる。読者の解釈は、作者が書いた言葉を離れて勝手に広がっていくわけではない。むしろ、その細部に寄り添えばこそ、違った方向へと伸びていくのである。　いったんそれを知ってしまうと、湯を沸かすと書くたびに、誰かがそこに何を読み取るかが先回りして浮かぶ。彼が手紙の箱を開けるのは、原稿を渡したあとに（⑫）。書くときには、まず湯を沸かすことだけを考えていたいのだそうだ。","t":"한 작가가 독자 감상을 한 통도 버리지 않고 보관한다고 들었다. 창작에 큰 힘이 되겠다고 하자 오히려 쓰기 전에는 보지 않는다고 했다. 칭찬받은 곳을 다시 쓰고 싶어져서인가 물었지만 그것도 아닌 모양이다. 그가 보여 준 것은 한 소설 마지막에 주인공이 창을 여는 장면을 다룬 두 독자의 편지였다. 한 사람은 마침내 떠날 결심을 했다고, 다른 한 사람은 환기하고 이 방에서 다시 살아갈 마음이 들었다고 썼다. 어느 쪽 뜻이었는지 캐묻자 그는 “지금 그 질문에 대답할 수 없는 채로 지낼 수 있어 고맙습니다”라고 했다. 두 편지 모두 나 같으면 지나칠 창을 열기 전 물을 끓이는 동작을 근거로 들었다. 같은 물이 떠나기 전 마지막 한 잔도 내일부터 일상을 시작할 첫 잔도 된다. 독자의 해석은 작가의 말을 벗어나 제멋대로 퍼지는 것이 아니다. 세부에 밀착하기에 서로 다른 방향으로 뻗는다. 그걸 알고 나면 물을 끓인다고 쓸 때마다 누가 무엇을 읽어 낼지가 앞질러 떠오른다. 작가가 편지 상자를 여는 건 원고를 넘긴 뒤로 한정된다고 한다. 집필 때는 물 끓이는 일만 먼저 생각하고 싶단다.","y":"두 독자 모두 湯を沸かす를 근거로 삼았다. むしろ가 글과 무관하게 해석한다는 추론을 뒤집는다.","r":["자의적인 확장이라는 데 강한 확신을 싣는다","자의적 확장에 불과하다고 한정한다","세부에 근거한 해석을 제멋대로라고 단정한다",""],"mark":"（⑪）","pg":528},"N1-M-12":{"id":"N1-M-12","lv":"N1","k":"글의 문법","s":"ある作家が、読者から届いた感想を一通も捨てずに箱にしまっている、と聞いた。さぞ創作の励みになっていることだろうと言うと、彼は、いや、あれはむしろ書き始める前には見ないようにしているのだ、と答えた。褒められた箇所をもう一度書きたくなるからかと尋ねたが、そういうことでもないらしい。　彼が見せてくれたのは、ある小説の最後に主人公が窓を開ける場面を取り上げた、二人の読者の手紙だった。一人は、主人公がようやく家を出る決心をしたのだと書き、もう一人は、外の空気を入れてこの部屋で暮らし直す気になったのだと書いていた。作者がどちらのつもりで書いたかを聞き出そうとする私に、彼は「その質問に今答えられないでいられるのが、ありがたいんです」と言った。　二通の手紙のどちらにも、私なら読み飛ばしてしまいそうな、窓を開ける前に湯を沸かすという動作が、判断の根拠として挙げられていた。同じ湯が、旅立ちの前に飲む最後の一杯にも、明日からの日常を始める最初の一杯にもなる。読者の解釈は、作者が書いた言葉を離れて勝手に広がっていく（⑪）。むしろ、その細部に寄り添えばこそ、違った方向へと伸びていくのである。　いったんそれを知ってしまうと、湯を沸かすと書くたびに、誰かがそこに何を読み取るかが先回りして浮かぶ。彼が手紙の箱を開けるのは、原稿を渡したあとに（⑫）。書くときには、まず湯を沸かすことだけを考えていたいのだそうだ。　（⑫） に入るのはどれか。","ops":["は読み終えていたという","限られるという","反している","かかわらないそうだ"],"a":1,"f":"ある作家が、読者から届いた感想を一通も捨てずに箱にしまっている、と聞いた。さぞ創作の励みになっていることだろうと言うと、彼は、いや、あれはむしろ書き始める前には見ないようにしているのだ、と答えた。褒められた箇所をもう一度書きたくなるからかと尋ねたが、そういうことでもないらしい。　彼が見せてくれたのは、ある小説の最後に主人公が窓を開ける場面を取り上げた、二人の読者の手紙だった。一人は、主人公がようやく家を出る決心をしたのだと書き、もう一人は、外の空気を入れてこの部屋で暮らし直す気になったのだと書いていた。作者がどちらのつもりで書いたかを聞き出そうとする私に、彼は「その質問に今答えられないでいられるのが、ありがたいんです」と言った。　二通の手紙のどちらにも、私なら読み飛ばしてしまいそうな、窓を開ける前に湯を沸かすという動作が、判断の根拠として挙げられていた。同じ湯が、旅立ちの前に飲む最後の一杯にも、明日からの日常を始める最初の一杯にもなる。読者の解釈は、作者が書いた言葉を離れて勝手に広がっていく（⑪）。むしろ、その細部に寄り添えばこそ、違った方向へと伸びていくのである。　いったんそれを知ってしまうと、湯を沸かすと書くたびに、誰かがそこに何を読み取るかが先回りして浮かぶ。彼が手紙の箱を開けるのは、原稿を渡したあとに限られるという。書くときには、まず湯を沸かすことだけを考えていたいのだそうだ。","t":"한 작가가 독자 감상을 한 통도 버리지 않고 보관한다고 들었다. 창작에 큰 힘이 되겠다고 하자 오히려 쓰기 전에는 보지 않는다고 했다. 칭찬받은 곳을 다시 쓰고 싶어져서인가 물었지만 그것도 아닌 모양이다. 그가 보여 준 것은 한 소설 마지막에 주인공이 창을 여는 장면을 다룬 두 독자의 편지였다. 한 사람은 마침내 떠날 결심을 했다고, 다른 한 사람은 환기하고 이 방에서 다시 살아갈 마음이 들었다고 썼다. 어느 쪽 뜻이었는지 캐묻자 그는 “지금 그 질문에 대답할 수 없는 채로 지낼 수 있어 고맙습니다”라고 했다. 두 편지 모두 나 같으면 지나칠 창을 열기 전 물을 끓이는 동작을 근거로 들었다. 같은 물이 떠나기 전 마지막 한 잔도 내일부터 일상을 시작할 첫 잔도 된다. 독자의 해석은 작가의 말을 벗어나 제멋대로 퍼지는 것이 아니다. 세부에 밀착하기에 서로 다른 방향으로 뻗는다. 그걸 알고 나면 물을 끓인다고 쓸 때마다 누가 무엇을 읽어 낼지가 앞질러 떠오른다. 작가가 편지 상자를 여는 건 원고를 넘긴 뒤로 한정된다고 한다. 집필 때는 물 끓이는 일만 먼저 생각하고 싶단다.","y":"첫 문단의 집필 전에는 보지 않는다는 말과 마지막의 창작 의도를 연결하면 개봉 시점은 원고 전달 후로 한정된다.","r":["상자를 여는 시점이 뒤 문장의 주제이므로 이미 다 읽었다는 완료된 사건을 연결할 수 없다","","시간 표현과의 위반 관계가 성립하지 않는다","시점이 무관하다면 집필 전의 원칙과 충돌한다"],"mark":"（⑫）","pg":528}},bookKey='jlpt-textbook:210:records:1';
const bkBox=document.createElement('details');
bkBox.id='book4';
bkBox.className='frame';
bkBox.style.cssText='background:white;color:#173933;border:1px solid #d4e6e2;border-radius:12px;margin:8px auto 12px;padding:12px 16px;line-height:1.7;overflow-wrap:anywhere';
bkBox.innerHTML='<summary style="font-weight:700;cursor:pointer">문법과 문맥 v2.10.0　·　N5~N1 교재 624문항</summary><div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px"><select id="bk-lv" aria-label="교재 급수">'+['N5','N4','N3','N2','N1'].map(l=>'<option>'+l+'</option>').join('')+'</select><select id="bk-set" aria-label="교재 유형"><option value="u">단원 연습</option><option value="m">혼합 연습</option></select><select id="bk-id" aria-label="교재 문항"></select><button id="bk-prev">이전</button><button id="bk-next">다음</button></div><p id="bk-num" style="font-size:.89em;color:#466562"></p><section id="bk-problem" style="max-width:50em;margin:0 auto"></section>';
byId('rev-banner').after(bkBox);
const bSel=byId('bk-id');
let bkState={},bkSaved=true;
function mergeBook(other){
 for(const [id,e] of Object.entries(other||{})){
   if(!Object.hasOwn(textBank,id)||!validPick(e?.choice)||!Number.isSafeInteger(e?.time)||e.time<1||e.time>Date.now()+86400000)continue;
   if(e.time>(bkState[id]?.time||0))bkState[id]={choice:e.choice,time:e.time};
 }
}
function bookRead(){try{mergeBook(JSON.parse(localStorage.getItem(bookKey)||'{}'))}catch{bkSaved=false}return bkState}
function bookSave(obj){bookRead();mergeBook(obj);try{localStorage.setItem(bookKey,JSON.stringify(bkState));bkSaved=true}catch{bkSaved=false}}
function drawBook(retry=false){
 const id=bSel.value, q=textBank[id];if(!q)return;
 const log=bookRead(),n=log[id]?.choice,done=!retry&&validPick(n), host=byId('bk-problem');
 byId('bk-prev').disabled=bSel.selectedIndex<1;
 byId('bk-next').disabled=bSel.selectedIndex===bSel.length-1;
 byId('bk-num').textContent='교재 해설 '+q.pg+'쪽 · 최근 응답 '+Object.keys(log).length+' / 624 · 정답 '+Object.entries(log).filter(([i,e])=>textBank[i].a===e.choice).length+(bkSaved?' · 학습 백업에 포함':' · 저장할 수 없어 이 창에서만 유지됩니다');
 host.innerHTML='<strong>'+esc(q.k)+'</strong><p style="font-size:1.06em;margin:8px 0 16px;white-space:pre-wrap">'+jp(q.s)+'</p>';
 q.ops.forEach((opt,i)=>{
  const btn=document.createElement('button');btn.type='button';btn.className='bk-opt';
  const label=done&&i===q.a?'정답 · ':done&&i===n?'내 답 · ':'';
  btn.innerHTML=label+(i+1)+'.　'+jp(opt);
  btn.style.cssText='width:100%;text-align:left;margin:3px 0;padding:9px 12px;font-weight:500;min-height:44px;height:auto;white-space:normal;line-height:1.6;background:#f7faf9;color:#223d3b;opacity:1;border:1px solid #cdddda;border-radius:8px;';
  if(label){btn.style.background=i===q.a?'#dcf4e7':'#ffebe8';btn.style.color=i===q.a?'#035b3b':'#992920'}
  btn.disabled=done;btn.onclick=()=>{bookSave({[id]:{choice:i,time:Date.now()}});drawBook()};host.append(btn);
 });
 if(done){
  const box=document.createElement('div');box.setAttribute('aria-live','polite');
  const mate=q.mark?id.slice(0,-2)+(id.endsWith('11')?'12':'11'):null;
  box.innerHTML='<p><strong>'+(n===q.a?'정답':'오답')+' · '+(q.a+1)+'번</strong>　'+jp(q.ops[q.a])+'</p><p>'+rich(q.y)+'</p><p>'+jp(q.f)+'</p><p>'+esc(mate&&!log[mate]?'짝 문항까지 풀면 전체 해석이 표시됩니다.':q.t)+'</p><ol>'+q.r.map((r,i)=>r?'<li value="'+(i+1)+'">'+jp(q.ops[i])+'　'+rich(r)+'</li>':'').join('')+'</ol><button type="button">다시 풀기</button>';
  box.querySelector('button').onclick=()=>drawBook(true);host.append(box);
 }
}
function filterBook(){
 bSel.replaceChildren(...Object.keys(textBank).filter(id=>id.startsWith(byId('bk-lv').value+'-')&&id.includes('-M-')===(byId('bk-set').value==='m')).sort().map(i=>new Option(i,i)));
 drawBook()
}
byId('bk-prev').onclick=()=>{bSel.selectedIndex--;drawBook()};
byId('bk-next').onclick=()=>{bSel.selectedIndex++;drawBook()};
bkBox.ontoggle=()=>{if(bkBox.open){if(!bSel.length)filterBook();else drawBook()}};
bSel.onchange=()=>drawBook();byId('bk-set').onchange=byId('bk-lv').onchange=filterBook;
const rows = await DailyCatalog.open();
const v26Last=rows[rows.length-1];const v26LatestSeed=DailyCatalog.read({...v26Last,...(v26Last.revision==="r4"?v26Last.previous:{})}).then(value=>({value}),error=>({error}));
await Promise.all(rows.filter(r=>r.revision==='r4' && r.third && r.previous && r.interim).map(async r=>{
 const [raw,rawThird,rawInterim]=await Promise.all([DailyCatalog.read(r),DailyCatalog.read({...r,...r.third}),DailyCatalog.read({...r,...r.interim})]);
 check(raw.date===r.date && raw.dailyGrammar?.date===r.date,'개정 원고와 회차의 날짜가 다릅니다.');
 revisions.set(r.date,revisionEntry(raw));
 third.set(r.date,revisionEntry(rawThird));
 interim.set(r.date,revisionEntry(rawInterim));
 Object.assign(r,r.previous);
}));
const offered = new Map(rows.map(row => [row.date, row]));
const latest = rows.at(-1);
const seed = {date:latest.date, study:validateStudy(await v26LatestSeed.then(r=>{if(r.error)throw r.error;return r.value})), files:{}, publishedHash:latest.sha256};

async function readStudyFile(path) {
  const response = await fetch(path, {cache:'no-cache'});
  if (!response.ok) throw new Error('학습 자료를 읽지 못했습니다. ' + path);
  return response.json();
}
try {
 const r1=seed.date===V24_DAY?seed.study:validateStudy(await DailyCatalog.read(offered.get(V24_DAY)));
 const parts=await Promise.all(['r2-part1.json','r2-part2.json'].map(async (name,i)=>{
  const res=await fetch(name,{cache:'no-cache'});if(!res.ok)throw Error('R2 HTTP '+res.status);
  const bytes=await res.arrayBuffer();const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  if(digest!==["84e702deccaa269b4292955e1b1de171c6df29c31260f2655bde83db42293c49", "bfc6fba12bc8896ca75c3793434afb3dd429f8b80f0556804b3671dfa84420aa"][i])throw Error('R2 hash mismatch');
  return JSON.parse(new TextDecoder().decode(bytes));
 }));
 v24SetEdition(Object.assign({},...parts),r1);
}catch(e){console.warn('V2.4 R2 load:',e);}
let active = useNew(seed.date)?activeRev(seed.date):seed;
let study = active.study;
let allQuestions = [...study.quizzes.core, ...study.quizzes.vquiz];
let questionsById = new Map(allQuestions.map(q => [q.id, q]));
const recordMemory = new Map();
let recordStorageAvailable = true;
const storageKey = date => date===V24_DAY+'@r2legacy'?'jlpt-study:'+V24_DAY+':records:r2-20261224:1':date===V24_DAY+'@r2'?'jlpt-study:'+V24_DAY+':records:v24:r2:1':'jlpt-study:' + date.slice(0,10) + (date.endsWith('@r4')?':records:r4:1':date.endsWith('@r3')?':records:r3:1':date.endsWith('@r2')?':records:r2:1':':records:1');
let data = emptyRecords();

function emptyRecords() {
  return { answers: Object.create(null), marks: Object.create(null), retries: Object.create(null), exams: Object.create(null) };
}
function parseRecords(text) {
  try { return JSON.parse(text || '{}') || {}; } catch { return {}; }
}
function mergeRecords(...snapshots) {
  const result = emptyRecords();
  for (const snapshot of snapshots) {
    for (const field of Object.keys(result)) {
      for (const [id, entry] of Object.entries(snapshot?.[field] || {})) {
        if (!entry || !Number.isFinite(entry.time)) continue;
        const old = result[field][id];
        let latest = !old || entry.time >= old.time ? entry : old;
        if (field === 'answers' && old) {
          const first = [old, entry].filter(e => validPick(e.firstChoice) || e.graded && validPick(e.choice))
            .sort((a,b) => (a.firstTime ?? a.time) - (b.firstTime ?? b.time))[0];
          if (first) latest = {...latest, firstChoice: first.firstChoice ?? first.choice, firstTime: first.firstTime ?? first.time};
        }
        result[field][id] = latest;
      }
    }
  }
  return result;
}
function readBase(date) {
  let saved = {};
  try { saved = parseRecords(localStorage.getItem(storageKey(date))); }
  catch { recordStorageAvailable = false; }
  return mergeRecords(saved, recordMemory.get(date));
}
function writeBase(date, snapshot) {
  recordMemory.set(date, snapshot);
  try {
    localStorage.setItem(storageKey(date), JSON.stringify(snapshot));
    recordStorageAvailable = true;
  } catch { recordStorageAvailable = false; }
  storeSnapshot(date, snapshot).then(saved => {
    if (saved && !recordStorageAvailable) { recordStorageAvailable = true; showStorageStatus(); }
  }).catch(() => { if (!recordStorageAvailable) showStorageStatus(); });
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
    const previous = data[field][id];
    const at = Math.max(time, (previous?.time ?? 0) + 1);
    const first = field === 'answers' ? (previous?.firstChoice ?? (value.graded ? value.choice : null)) : null;
    data[field][id] = { ...value, ...(first == null ? {} : {firstChoice: first, firstTime: previous?.firstTime ?? at}), time: at };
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
  const columns = ['회차', '개정판', '문항ID', '번호', '급수', '유형', '세부 유형', '출제 포인트', '지문ID',
    '내 답', '정답', '결과', '헷갈림', '단어 체크', '모르는 단어', '첫 채점 답', '최근 재도전 답', '재도전 횟수'];
  const rows = study.quizzes[section].map(question => {
    const choice = data.answers[question.id]?.choice;
    const answered = Number.isInteger(choice) && choice >= 0 && choice < question.options.length;
    const outcome = answered ? (choice === question.correct ? '정답' : '오답') : '미응답';
    const type = section === 'core' ? (question.id.includes('-reading-') ? '독해' : '문법') : question.category;
    const words = question.words.filter(markOn).map(id => study.terms[id].term);
    return [study.dateKey, v24Revision(study.date), `JLPT-${study.dateKey}-${question.id}`, question.number, question.level,
      type, question.category, '', question.passage, answered ? choice + 1 : '',
      question.correct + 1, outcome, markOn(question.id) ? 'Y' : '', words.length ? 'Y' : '', words.join(' · '),
      validPick(data.answers[question.id]?.firstChoice) ? data.answers[question.id].firstChoice + 1 : '',
      data.retries[question.id] ? data.retries[question.id].choice + 1 : '', data.retries[question.id]?.count || 0];
  });
  const csv = [columns, ...rows].map(row => row.map(value => {
    const text = String(value ?? '');
    const safeText = /^[=+\-@\t\r\n]/.test(text) ? `'${text}` : text;
    return `"${safeText.replace(/"/g, '""')}"`;
  }).join(',')).join('\r\n');
  const label = section === 'core' ? '문법독해' : '문자어휘';
  download(`JLPT_${study.dateKey}_${v24Revision(study.date)}_${label}_학습결과.csv`, new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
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
    <span class="choice-number">${index + 1}</span>${jp(option)}
  </label>`).join('');
  return `<article class="question" data-question="${esc(q.id)}">
    <fieldset><legend><span class="q-number">${number(q.number)}</span><span lang="ja">${stem(q.stem)}</span></legend>
    <div class="options">${choices}</div></fieldset>
    <div class="question-tools">${q.passage ? '<button type="button" data-passage-for="' + esc(q.id) + '">지문 다시 보기</button>' : ''}
    ${markBox(q.id, '헷갈림', 'filter-check')}</div><div class="feedback" hidden></div>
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
      ${group ? '<div class="passage-pair">' + passage + '<div class="passage-items">' + items.map(questionBlock).join('') + '</div></div>' : items.map(questionBlock).join('')}</section>`;
  }).join('');
  view.innerHTML = `<h2 class="view-title">${screen.level} ${study.labels[screen.mode]} ${questions.length}문항</h2>
    <p class="view-note">${ranges}</p>
    <div class="study-controls"><button class="primary" type="button" data-grade>채점</button>
      <label class="filter-check"><input type="checkbox" data-wrong-only${checked(screen.wrongOnly)}>오답만</label>
      <button type="button" data-retry-open>답 가리고 다시 풀기</button><span class="result" id="quiz-summary" role="status"></span></div>
    <nav class="jumps" aria-label="문항 유형으로 이동">${[...jumps].map(([label, i]) => `<a href="#group-${i}">${esc(label)}</a>`).join('')}</nav>
    <p id="no-wrong" class="hint" hidden>채점한 오답이 없습니다.</p>${blocks}
    <button type="button" class="primary" data-grade>이 세트 채점</button>`;
  refreshQuiz();
}

function wrongOptionMarkup(option, reason) {
  const quoted = `「${unRuby(option)}」`;
  const prefix = unRuby(reason).includes(quoted) ? '' : `<span lang="ja">「${jp(option)}」</span> `;
  return prefix + rich(reason);
}

function explanationMarkup(q, state, picked = null, passage = study.passages[q.passage]) {
  const wrong = q.wrong_reasons.flatMap((reason, index) =>
    reason ? [`<li><strong>${index + 1}번</strong> <span>${wrongOptionMarkup(q.options[index], reason)}</span></li>`] : []
  );
  const problem = q.problem;
  const reading = Boolean(problem?.evidence);
  const translation = passage?.translation;
  if (reading) {
    const selectedReason = validPick(picked) && picked !== q.correct ? (picked===q.editorial?.closest ? q.editorial.difference : q.wrong_reasons[picked]) : '';
    const rationale = q.editorial ? q.explanation : problem.analysis;
    const closeDetail = q.editorial && picked !== q.editorial.closest ? '<p><strong>헷갈리기 쉬운 '+(q.editorial.closest+1)+'번</strong> '+rich(q.editorial.difference)+'</p>' : '';
    return `<b>${state === 'correct' ? '맞았습니다 · ' : state === 'incorrect' ? '틀렸습니다 · ' : ''}정답 ${q.correct+1}번 ${jp(q.answer)}</b>
      <div class="problem-study"><p><strong>결정적 표현</strong> ${jp(problem.evidence)}</p>
      <p><strong>정답인 이유</strong> ${rich(rationale)}</p>
      ${selectedReason ? '<p><strong>내가 고른 ' + (picked+1) + '번</strong> ' + rich(selectedReason) + '</p>' : ''}
      ${state && questionsById.has(q.id) ? '<button type="button" data-evidence-for="' + esc(q.id) + '">원문에서 근거 보기</button>' : ''}
      <details><summary>질문·지문 전체 해석</summary><p>${esc(problem.translation)}</p>${(translation||[]).map(t=>'<p>'+esc(t)+'</p>').join('')}</details>
      <details class="wrong-reasons"><summary>보기별 오답 해설</summary>${closeDetail}<ul>${wrong.join('')}</ul></details></div>`;
  }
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
      label.classList.toggle('correct', graded && index === q.correct);
      label.classList.toggle('incorrect', state === 'incorrect' && index === choice);
      label.firstElementChild.checked = index === choice;
    });
    const feedback = node.querySelector('.feedback');
    feedback.hidden = !graded;
    feedback.classList.toggle('incorrect', state === 'incorrect');
    if (graded && feedback.dataset.result !== state + choice) {
      feedback.innerHTML = explanationMarkup(q, state, choice);
      feedback.dataset.result = state + choice;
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
 v24Tools();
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
    ${field}${example}${isGrammar?'<button type="button" data-v25-grammar-id="'+esc(entry.id)+'">표현집 ID 찾기</button>':''}</li>`;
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
  if(isGrammar)byId('review-items').querySelectorAll('[data-v25-grammar-id]').forEach(b=>b.onclick=()=>{const e=study.grammar.find(x=>x.id===b.dataset.v25GrammarId);if(e)v25ExpressionSearch(e.term)});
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

/* Shared V2.4 learning tools (used by offline archive and the GitHub preview). */
const v24MetaPrefix='jlpt-v24-review:';
let v24Focus=false, v24FocusId='', v24Memory=new Map(), v24StorageOK=true;
const v24Revision=day=>day==='2026-12-24'?getRev(day):useNew(day)?getRev(day):'base';
const v24MetaKey=()=>v24MetaPrefix+study.date+':'+v24Revision(study.date);
function v24Meta(){
 const key=v24MetaKey(), ids=new Set(allQuestions.map(q=>q.id));
 let raw={};try{raw=parseRecords(localStorage.getItem(key))}catch{v24StorageOK=false}
 const out=V24Core.cleanMeta(raw,ids);
 for(const [id,r] of Object.entries(v24Memory.get(key)||{}))if(!out[id]||r.time>=out[id].time)out[id]=r;
 return out;
}
function v24Set(id,change){
 const meta=v24Meta();meta[id]={...meta[id],...change,time:Date.now()};v24Memory.set(v24MetaKey(),meta);
 try{localStorage.setItem(v24MetaKey(),JSON.stringify(meta))}catch{v24StorageOK=false}
 v24Dashboard();
}
function v24AfterRetry(q,choice){v24Set(q.id,V24Core.nextReview(v24Meta()[q.id],choice===q.correct,Date.now()));}
function v24SetFocus(id){v24FocusId=id;v24Focus=true;v24ApplyFocus();v24Dashboard();
 [...view.querySelectorAll('[data-question]')].find(n=>n.dataset.question===id)?.scrollIntoView({block:'start'});}
function v24ApplyFocus(){
 if(!['core','vquiz'].includes(screen.mode))return;
 let nodes=[...view.querySelectorAll('[data-question]')];
 const available=nodes.filter(n=>!n.hidden);
 if(!available.some(n=>n.dataset.question===v24FocusId))v24FocusId=(available.find(n=>result(questionsById.get(n.dataset.question))==='empty')||available[0])?.dataset.question||'';
 for(const n of nodes)n.classList.toggle('v24-focus-hide',v24Focus&&n.dataset.question!==v24FocusId);
 for(const g of view.querySelectorAll('.quiz-group'))g.classList.toggle('v24-focus-hide',v24Focus&&!g.querySelector('.question:not([hidden]):not(.v24-focus-hide)'));
}
/* V2.5: lazy cumulative analysis, actual expression ID index, read-only Anki snapshot. */
let v25Index=null,v25IndexSource='',v25Analysis=null,v25Loading=false,v25BridgeMemory={},v25BridgeOK=true;
const v25BridgeStorage='jlpt-v25-anki-snapshot:1',v25StatsCache=new WeakMap();
function v25Stats(qs,records){const x=v25StatsCache.get(records);if(x?.qs===qs)return x.stats;const stats=V24Core.statistics(qs,records);v25StatsCache.set(records,{qs,stats});return stats;}
function v25Latest(date){return date===V24_DAY&&special24?'r2':revisions.has(date)?'r4':'base';}
function v25Label(date,rev){return date==='2026-12-22'&&rev==='r4'?'R2':rev==='base'?'기준판':rev.toUpperCase();}
function v25MetaFor(date,rev,qs){
 const key=v24MetaPrefix+date+':'+rev,ids=new Set(qs.map(q=>q.id));let raw={};
 try{raw=parseRecords(localStorage.getItem(key))}catch{v24StorageOK=false}
 const out=V24Core.cleanMeta(raw,ids);for(const [id,r] of Object.entries(v24Memory.get(key)||{}))if(ids.has(id)&&(!out[id]||r.time>=out[id].time))out[id]=r;
 return out;
}
function v25AnyRecord(date){
 const keys=[date,date+'@r2',date+'@r3',date+'@r4'];if(date===V24_DAY)keys.push(date+'@r2legacy');
 return keys.some(k=>{const r=readBase(k);return Object.keys(r.answers).length||Object.keys(r.marks).length||Object.keys(r.retries).length;}) || ['base','r1','r2','r3','r4'].some(rev=>{const key=v24MetaPrefix+date+':'+rev;try{return Object.keys(parseRecords(localStorage.getItem(key))).length||Object.keys(v24Memory.get(key)||{}).length}catch{return false}});
}
function v25LegacyCount(date,rev,rec){
 if(rev==='base')return 0;
 const old=date===V24_DAY?v24RecordR1():readBase(date);
 // Earlier changed responses excluded from canonical analysis; R2/R3 historical details remain in their own editions.
 return Object.keys(old.answers).filter(id=>!Object.hasOwn(rec.answers,id)).length;
}
async function v25Scan(){
 const dates=[...catalog.keys()].sort(),items=new Map(),failed=[],active=[];
 const started=performance.now();
 for(const date of dates){const revision=v25Latest(date);if(v25AnyRecord(date))active.push({date,revision});else items.set(date,{date,revision,count:300});}
 for(let i=0;i<active.length;i+=3){
  const batch=await Promise.all(active.slice(i,i+3).map(async ({date,revision})=>{
   try{const edition=revision==='r2'&&date===V24_DAY?special24:revision==='r4'?revisions.get(date):await getEdition(date);
    if(!edition)throw Error('원고 누락');
    const st=edition.study,questions=[...st.quizzes.core,...st.quizzes.vquiz],records=cleanRecords(getDateRecords(date,revision),st),meta=v25MetaFor(date,revision,questions);
    return {date,revision,questions,records,meta,count:questions.length,legacy:v25LegacyCount(date,revision,records)};
   }catch(e){failed.push(date);return {date,revision,count:300,unavailable:true};}
  }));for(const item of batch)items.set(item.date,item);byId('v25-scan-status').textContent=items.size+' / '+dates.length+'회차 확인 중…';if(i+3<active.length)await new Promise(r=>setTimeout(r,0));
 }
 return {items:dates.map(date=>items.get(date)),failed,elapsed:Math.round(performance.now()-started)};
}
function v25DailyStats(){
 const rows=[];for(const day of [...dgDates].sort()){
  let state;
  if(day===V24_DAY)state=V24Core.dailyMerge(baseDaily(day),baseDaily(day+'@r4'));
  else if(revisions.has(day)){
   state=structuredClone(baseDaily(day+'@r4'));const old=baseDaily(day+'@r2');
   for(const [k,r] of Object.entries(old.days)){if(state.days[k])continue;const allowed=revisions.get(day).dailySafe[k]||[];const choices=r.choices.map((v,i)=>allowed.includes(i)?v:null);if(choices.some(validPick))state.days[k]={choices,graded:false,best:-1,time:r.time};}
  }else state=baseDaily(day);
  let answered=0,graded=0,correct=0;for(const r of Object.values(state.days)){const p=r.choices.filter(validPick);answered+=p.length;if(r.graded){graded+=p.length;correct+=p.filter(x=>x===0).length;}}
  rows.push({day,answered,graded,correct});
 }return rows;
}
function v25Link(r){const u=new URL(location.href);u.searchParams.set('date',r.date);if(r.revision==='base')u.searchParams.delete('rev');else u.searchParams.set('rev',r.revision);u.searchParams.set('v25-retry',r.id);u.hash='';return u.href;}
function v25Plan(rows){const plan={format:'jlpt-anki-review-plan',version:1,created:Date.now(),entries:rows.map(r=>({date:r.date,revision:r.revision,id:r.id}))};download('JLPT_V2.6_Anki_Review_Plan_'+todayISO()+'.json',new Blob([JSON.stringify(plan)],{type:'application/json'}));}
function v25RenderAnalysis(){
 if(!v25Analysis)return;const scope=byId('v25-period').value,level=byId('v25-level').value, max=scope==='all'?Infinity:Number(scope),last=v25Analysis.items.at(-1)?.date,from=last&&max!==Infinity?new Date(Date.parse(last)-(max-1)*86400000).toISOString().slice(0,10):'';
 const items=v25Analysis.items.filter(x=>!from||x.date>=from).map(x=>level==='all'?x:{...x,count:100,questions:(x.questions||[]).filter(q=>q.level===level)});
 const a=V25Core.aggregate(items,Date.now()),daily=v25DailyStats().filter(x=>!from||x.day>=from),dc=daily.reduce((n,r)=>n+r.correct,0),dg=daily.reduce((n,r)=>n+r.graded,0),da=daily.reduce((n,r)=>n+r.answered,0);
 byId('v25-summary').textContent='조회 '+items.length+'회차 · 응답 '+a.answered+'/'+a.total+' · 첫 채점 '+(a.graded?a.correct+'/'+a.graded+' ('+Math.round(100*a.correct/a.graded)+'%)':'미채점')+' · 복습 '+a.due.length+'문항';
 byId('v25-scan-status').textContent=(v25Analysis.failed.length?'원고 확인 불가: '+v25Analysis.failed.join(', ')+' · ':'')+'조회 '+v25Analysis.elapsed+'ms (이 기기 관측값); 이전판에서 새 판에 없는 응답 '+a.legacy+'건은 개정판별 기록에 남습니다.';
 byId('v25-types').innerHTML=a.types.length?'<table><thead><tr><th>급수·유형</th><th>첫 정답/채점</th><th>오답</th><th>복습</th></tr></thead><tbody>'+a.types.map(x=>'<tr><td>'+esc(x.key)+'</td><td>'+x.correct+'/'+x.graded+'</td><td>'+x.wrong+'</td><td>'+x.due+'</td></tr>').join('')+'</tbody></table>':'<p>학습 기록 없음</p>';
 byId('v25-dates').innerHTML='<table><thead><tr><th>회차·판</th><th>응답</th><th>첫 정답/채점</th><th>복습</th></tr></thead><tbody>'+a.days.slice().reverse().map(d=>'<tr><td>'+esc(d.date)+' · '+esc(v25Label(d.date,d.revision))+'</td><td>'+d.answered+'/'+d.total+'</td><td>'+d.correct+'/'+d.graded+'</td><td>'+d.due+'</td></tr>').join('')+'</tbody></table>';
 byId('v25-daily').textContent='데일리 문법 별도 (N5~N1 전체) : '+daily.length+'회차 · 응답 '+da+'/'+daily.length*150+' · 최근 채점 '+dc+'/'+dg+' (최초 채점 기록은 제공하지 않음)';
 byId('v25-reasons').textContent=a.reasons.map(([k,n])=>k+' '+n+'건').join(' · ')||'오답 원인 기록 없음';
 byId('v25-queue').innerHTML=a.due.length?'<ol>'+a.due.slice(0,40).map(r=>'<li><a href="'+esc(v25Link(r))+'">'+esc(r.date)+' '+esc(r.level)+' · '+esc(r.category)+' · '+esc(r.id)+'</a> <span>'+esc(r.reason||'오답/헷갈림')+'</span></li>').join('')+'</ol><p class="hint">최대 40문항 표시, Anki 계획은 전체 '+a.due.length+'문항입니다.</p>':'<p>복습 대상 없음</p>';
 byId('v25-plan').disabled=!a.due.length;byId('v25-plan').onclick=()=>v25Plan(a.due);
}
async function v25OpenAnalysis(){
 const dlg=byId('v25-analysis-dialog');if(!dlg.open)dlg.showModal();if(v25Loading)return;
 v25Loading=true;byId('v25-rescan').disabled=true;byId('v25-scan-status').textContent='기록 확인 중…';
 try{v25Analysis=await v25Scan();v25RenderAnalysis();}catch(e){byId('v25-scan-status').textContent='분석 중 오류: '+e.message;}finally{v25Loading=false;byId('v25-rescan').disabled=false;}
}
function v25LoadEmbeddedIndex(){if(v25Index)return;const node=byId('v25-expression-index');if(node){v25Index=V25Core.expressionIndex(JSON.parse(node.textContent));v25IndexSource='오프라인 내장 v3.9.0';}}
function v25FromExpressionHtml(raw){const get=id=>{const m=new RegExp('<script[^>]*id=["\']'+id+'["\'][^>]*>([\\s\\S]*?)<\\/script>','i').exec(raw);if(!m)throw Error('원본 표현집 데이터 없음: '+id);return JSON.parse(m[1]);};if(!/v3\.9\.0/.test(raw.slice(0,10000)))throw Error('표현집 v3.9.0 파일을 선택하세요.');const master=get('master-data'),ev=get('evidence-data');return {format:'jlpt-expression-index',version:1,sourceVersion:'3.9.0',entries:master.map(r=>({id:r.id,pattern:r.pat,meaning:r.meaning,grade:ev[r.id]?.grade,category:r.cat}))};}
async function v25ImportExpression(file){if(!file||file.size>50*1024*1024)throw Error('50MB 이하의 v3.9.0 JSON 또는 HTML을 선택하세요.');const raw=await file.text();v25Index=V25Core.expressionIndex(/^\s*</.test(raw)?v25FromExpressionHtml(raw):JSON.parse(raw));v25IndexSource='로컬 파일 v3.9.0 (현재 탭)';}
function v25ExpressionRows(rows){return rows.length?rows.map(r=>'<article class="v25-expression"><strong>'+esc(r.id)+' · '+jp(r.pattern)+'</strong><p>'+esc(r.meaning)+' · '+esc(r.category)+' · 근거 '+esc(r.grade)+'</p><button type="button" data-v25-copy-id="'+esc(r.id)+'">ID 복사</button></article>').join(''):'<p>일치 항목 없음</p>';}
function v25CopyHandlers(host){host.querySelectorAll('[data-v25-copy-id]').forEach(b=>b.onclick=async()=>{try{await navigator.clipboard.writeText(b.dataset.v25CopyId);b.textContent='복사됨'}catch{b.textContent='ID '+b.dataset.v25CopyId+' 직접 복사'}});}
function v25ExpressionPanel(q,dlg){
 const host=document.createElement('section');host.className='v25-panel';const keys=[q.options[q.correct],q.answer]; // exact answer pattern only; no speculative semantic matches.
 function draw(){
  const rows=V25Core.expressionMatches(v25Index,keys);
  host.innerHTML='<h3>표현집 원본 ID 연결</h3><p class="hint">'+esc(v25IndexSource||'공개판: 개인 표현집 인덱스를 로컬에서 불러오세요.')+' · 정규화된 정답 문형 표기 일치만 표시합니다. 의미·용법 확정은 원본에서 확인하세요.</p>'+(v25Index?v25ExpressionRows(rows)+(/문형|문장 배열|글의 문법/.test(q.category)?v26Candidates(v25Index,keys):''):'')+'<label>표현집 인덱스 / 원본 HTML <input type="file" accept=".json,.html" data-v25-expression-input></label><p role="status" data-v25-expr-status></p>';
  v25CopyHandlers(host);host.querySelector('input').onchange=async e=>{try{await v25ImportExpression(e.target.files[0]);draw()}catch(err){host.querySelector('[data-v25-expr-status]').textContent=err.message;}};
 }
 try{v25LoadEmbeddedIndex()}catch(e){v25IndexSource='내장 인덱스 오류: '+e.message;}draw();dlg.querySelector('#v24-related-status')?.before(host);
}
function v25ExpressionSearch(term){
 const dlg=byId('v25-expression-dialog');if(typeof term==='string')byId('v25-expression-search').value=term;try{v25LoadEmbeddedIndex()}catch(e){byId('v25-expression-status').textContent=e.message;}
 function show(){byId('v25-expression-status').textContent=v25Index?v25IndexSource+' · '+v25Index.rows.length+'개 ID':'표현집 파일을 로컬에서 선택하세요. 외부 전송하지 않습니다.';
 const query=byId('v25-expression-search').value.trim(),key=V25Core.norm(query);const exact=V25Core.expressionMatches(v25Index,[query]),rows=query&&v25Index?(exact.length?exact:v25Index.rows.filter(r=>r.id.toLowerCase()===query.toLowerCase()||V25Core.norm(r.pattern).includes(key)||r.meaning.includes(query)).slice(0,30)):[];
 byId('v25-expression-list').innerHTML=query?v25ExpressionRows(rows)+v26Candidates(v25Index,[query]):'<p>표현 ID 또는 일본어 표현을 검색하세요.</p>';v25CopyHandlers(byId('v25-expression-list'));}
 byId('v25-expression-search').oninput=show;byId('v25-expression-load').onchange=async e=>{try{await v25ImportExpression(e.target.files[0]);show()}catch(err){byId('v25-expression-status').textContent=err.message;}};show();dlg.showModal();
}
function v25BridgeRead(){let saved={};try{saved=parseRecords(localStorage.getItem(v25BridgeStorage))}catch{v25BridgeOK=false}return V25Core.mergeBridge(saved,v25BridgeMemory);}
function v25BridgePersist(entries){v25BridgeMemory=V25Core.mergeBridge(v25BridgeRead(),entries);try{localStorage.setItem(v25BridgeStorage,JSON.stringify(v25BridgeMemory))}catch{v25BridgeOK=false}}
async function v25BridgeImport(raw){
 const valid=V25Core.cleanBridge(raw,new Set(catalog.keys())),result={},groups=new Map();
 for(const r of Object.values(valid)){const k=r.date+'|'+r.revision;const list=groups.get(k)||[];list.push(r);groups.set(k,list);}
 for(const rows of groups.values()){
  const {date,revision}=rows[0];let edition=revision==='base'||revision==='r1'&&date!==V24_DAY?await getEdition(date):date===V24_DAY&&revision==='r1'?{study:special24R1}:date===V24_DAY&&revision==='r2'?special24:revision==='r4'?revisions.get(date):revision==='r3'?third.get(date):interim.get(date);
  if(!edition?.study)continue;const s=edition.study,ids=new Set([...s.quizzes.core,...s.quizzes.vquiz,...s.vocab,...s.grammar].map(q=>q.id));
  for(const r of rows)if(ids.has(r.id))result[V25Core.bridgeKey(r)]=r;
 }v25BridgePersist(result);return Object.keys(result).length;
}
function v25BridgeInfo(q,dlg){const x=v25BridgeRead()[V25Core.bridgeKey({date:study.date,revision:v24Revision(study.date),id:q.id})];const p=document.createElement('p');p.className='hint';p.textContent=x?'Anki 불러온 기록 · 반복 '+x.reps+'회 · 망각 '+x.lapses+'회 · 복습 로그 '+x.reviewCount+'회 (JLPT 정오와 별도)':'Anki 가져온 기록 없음 (미리보기와 실제 앱 학습은 별도)';dlg.querySelector('#v24-related-status')?.before(p);}
function v25AnkiOpen(){
 const dlg=byId('v25-anki-dialog');function draw(){const rows=Object.values(v25BridgeRead()),current=rows.filter(x=>x.date===study.date&&x.revision===v24Revision(study.date));byId('v25-anki-status').textContent='가져온 노트 '+rows.length+'개 · 현재 회차·판 '+current.length+'개'+(!v25BridgeOK?' · 저장 실패, 백업 필요':'');byId('v25-anki-list').innerHTML=current.slice(0,25).map(r=>'<li>'+esc(r.id)+' · 반복 '+r.reps+' · 망각 '+r.lapses+' · 로그 '+r.reviewCount+'</li>').join('')||'<li>현재 회차 연결 기록 없음</li>';}
 byId('v25-anki-load').onchange=async e=>{try{const f=e.target.files[0];if(!f||f.size>8*1024*1024)throw Error('8MB 이하 브리지 JSON 필요');const n=await v25BridgeImport(JSON.parse(await f.text()));draw();byId('v25-anki-result').textContent=n+'개 ID 검증 후 병합했습니다.'}catch(err){byId('v25-anki-result').textContent=err.message;}};
 byId('v25-current-plan').onclick=()=>v25Plan(V24Core.queue(allQuestions,data,v24Meta(),Date.now()).map(q=>({date:study.date,revision:v24Revision(study.date),id:q.id})));draw();dlg.showModal();
}
function v25Backup(){return {format:'jlpt-v25-bridge-backup',version:1,entries:v25BridgeRead()};}
async function v25Restore(raw){if(!raw)return;if(raw.format!=='jlpt-v25-bridge-backup'||raw.version!==1||!raw.entries||typeof raw.entries!=='object')throw Error('V2.5 Anki 백업 형식 오류');const groups=new Map();for(const r of Object.values(raw.entries)){const a=groups.get(r.captured)||[];a.push(r);groups.set(r.captured,a);}for(const [captured,entries] of groups)await v25BridgeImport({format:'jlpt-anki-snapshot',version:1,captured,entries});}
function v25Bind(){
 const actions=byId('v24-dashboard').querySelector('.v24-actions');
 actions.insertAdjacentHTML('beforeend','<button type="button" id="v25-analysis-open">누적 약점·맞춤 복습</button><button type="button" id="v25-expression-open">3,100 표현집 검색</button><button type="button" id="v25-anki-open">Anki 기록 연계</button>');
 document.body.insertAdjacentHTML('beforeend','<dialog id="v25-analysis-dialog" class="v25-dialog"><div class="v25-dialog-head"><h2>누적 약점 및 맞춤 복습</h2><form method="dialog"><button>닫기</button></form></div><div class="v25-filters"><label>기간 <select id="v25-period"><option value="all">전체 회차</option><option value="7">최근 7일</option><option value="14">최근 14일</option></select></label><label>급수 <select id="v25-level"><option value="all">전체</option><option>N1</option><option>N2</option><option>N3</option></select></label><button id="v25-rescan">새로 분석</button></div><p id="v25-scan-status" role="status"></p><p id="v25-summary" class="v25-summary"></p><p class="hint">날짜마다 최신 개정판 한 개만 집계. 기존 판 기록과 모의시험은 별도 보존; 첫 응답이 남지 않은 이전 기록은 가용 채점 기준. 공식 JLPT 점수 아님.</p><h3>급수·유형별 약점</h3><div id="v25-types"></div><p id="v25-reasons"></p><h3>복습할 문항 (다른 날짜 포함)</h3><div id="v25-queue"></div><button id="v25-plan" disabled>Anki 복습 계획 JSON 저장</button><details><summary>회차별 진도</summary><div id="v25-dates"></div></details><p id="v25-daily"></p></dialog><dialog id="v25-expression-dialog" class="v25-dialog"><div class="v25-dialog-head"><h2>3,100개 표현집 ID 검색</h2><form method="dialog"><button>닫기</button></form></div><label>개인 표현집 인덱스 또는 HTML <input type="file" id="v25-expression-load" accept=".json,.html"></label><p id="v25-expression-status" role="status"></p><label>표현 ID / 문형 검색 <input id="v25-expression-search" type="search" placeholder="F0093 또는 일본어 표현"></label><div id="v25-expression-list"></div></dialog><dialog id="v25-anki-dialog" class="v25-dialog"><div class="v25-dialog-head"><h2>Anki 학습기록 연계</h2><form method="dialog"><button>닫기</button></form></div><p>별도 제공한 읽기 전용 보조 도구에서 Anki 컬렉션 복사본을 검증하여 생성한 JSON을 불러오세요. AnkiWeb 실시간 동기화 또는 Anki 앱 데이터 변경이 아닙니다.</p><label>스냅샷 JSON <input type="file" id="v25-anki-load" accept=".json"></label><p id="v25-anki-status"></p><p id="v25-anki-result" role="status"></p><button id="v25-current-plan">현재 복습 계획 JSON 저장</button><ul id="v25-anki-list"></ul></dialog>');
 byId('v25-analysis-open').onclick=v25OpenAnalysis;byId('v25-rescan').onclick=v25OpenAnalysis;byId('v25-period').onchange=v25RenderAnalysis;byId('v25-level').onchange=v25RenderAnalysis;byId('v25-expression-open').onclick=v25ExpressionSearch;byId('v25-anki-open').onclick=v25AnkiOpen;
}
function v25OpenRetryLink(){const id=new URLSearchParams(location.search).get('v25-retry'),q=questionsById.get(id);if(!q)return;screen.level=q.level;screen.mode=q.section;screen.wrongOnly=false;render();retryRound={items:[q],index:0,choice:null,graded:false};drawRetry();byId('retry-dialog').showModal();}

const V26GrammarQA={"N5-1":{"structure_issues":0,"missing_gloss":4,"missing_translation":12},"N5-2":{"structure_issues":0,"missing_gloss":4,"missing_translation":12},"N5-3":{"structure_issues":0,"missing_gloss":4,"missing_translation":12},"N5-4":{"structure_issues":0,"missing_gloss":4,"missing_translation":12},"N5-5":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N5-6":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N5-7":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N5-8":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N5-9":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N5-10":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N5-11":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N5-12":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N5-13":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N5-14":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N5-15":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N5-16":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N5-17":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N5-18":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N5-19":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N5-20":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N5-21":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N5-22":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N5-23":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N5-24":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N5-25":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N5-26":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N5-27":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N5-28":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N5-29":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N5-30":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N5-31":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N5-32":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N5-33":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-1":{"structure_issues":0,"missing_gloss":4,"missing_translation":12},"N4-2":{"structure_issues":0,"missing_gloss":4,"missing_translation":12},"N4-3":{"structure_issues":0,"missing_gloss":4,"missing_translation":12},"N4-4":{"structure_issues":0,"missing_gloss":4,"missing_translation":12},"N4-5":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-6":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-7":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-8":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-9":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-10":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-11":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-12":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-13":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-14":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-15":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-16":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-17":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-18":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-19":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-20":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-21":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-22":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-23":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-24":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-25":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-26":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-27":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-28":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-29":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-30":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-31":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-32":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-33":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-34":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N4-35":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-1":{"structure_issues":0,"missing_gloss":4,"missing_translation":12},"N3-2":{"structure_issues":0,"missing_gloss":4,"missing_translation":12},"N3-3":{"structure_issues":0,"missing_gloss":4,"missing_translation":12},"N3-4":{"structure_issues":0,"missing_gloss":4,"missing_translation":12},"N3-5":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-6":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-7":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-8":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-9":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-10":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-11":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-12":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-13":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-14":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-15":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-16":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-17":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-18":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-19":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-20":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-21":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-22":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-23":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-24":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-25":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-26":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-27":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-28":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-29":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-30":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-31":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-32":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-33":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-34":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-35":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-36":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-37":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N3-38":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-1":{"structure_issues":0,"missing_gloss":4,"missing_translation":12},"N2-2":{"structure_issues":0,"missing_gloss":4,"missing_translation":12},"N2-3":{"structure_issues":0,"missing_gloss":5,"missing_translation":12},"N2-4":{"structure_issues":0,"missing_gloss":4,"missing_translation":12},"N2-5":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-6":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-7":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-8":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-9":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-10":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-11":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-12":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-13":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-14":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-15":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-16":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-17":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-18":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-19":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-20":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-21":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-22":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-23":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-24":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-25":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-26":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-27":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-28":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-29":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-30":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-31":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-32":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-33":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-34":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-35":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-36":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-37":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-38":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-39":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N2-40":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-1":{"structure_issues":0,"missing_gloss":5,"missing_translation":12},"N1-2":{"structure_issues":0,"missing_gloss":4,"missing_translation":12},"N1-3":{"structure_issues":0,"missing_gloss":4,"missing_translation":12},"N1-4":{"structure_issues":0,"missing_gloss":5,"missing_translation":12},"N1-5":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-6":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-7":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-8":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-9":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-10":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-11":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-12":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-13":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-14":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-15":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-16":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-17":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-18":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-19":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-20":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-21":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-22":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-23":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-24":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-25":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-26":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-27":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-28":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-29":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-30":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-31":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-32":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-33":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-34":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-35":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-36":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-37":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-38":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-39":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-40":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-41":{"structure_issues":0,"missing_gloss":0,"missing_translation":0},"N1-42":{"structure_issues":0,"missing_gloss":0,"missing_translation":0}};
const V26GrammarSupplement={"N5-1":[{"number":1,"translation":"저는 학생입니다.","note":"자기소개(현재의 긍정)라는 지시가 정답을 고정합니다. でした는 과거 사실, ですか는 질문, ません은 동사 정중 부정입니다.","review":""},{"number":2,"translation":"A. 다나카 씨인가요? B. 네, 다나카입니다.","note":"대답 はい와 자기 확인 田中です가 질문을 요구합니다. じゃありません은 진술 부정이고, ませんか는 동사에 쓰는 제안·질문입니다.","review":""},{"number":3,"translation":"저는 교사가 아닙니다. 회사원입니다.","note":"정답은 현재 신분의 부정입니다. でした도 과거의 직업을 말할 수 있으나 제시된 한국어 힌트와 현재 신분 대비를 적용해야 합니다.","review":""},{"number":4,"translation":"스즈키 씨는 일본인입니다. 야마다 씨도 일본인입니다.","note":"두 사람에게 같은 술어가 적용되어 も를 사용합니다. の는 명사를 수식하고, を와 へ는 이 명사문에서 일본인이라는 술어와 결합하지 않습니다.","review":""},{"number":5,"translation":"이것은 기무라 씨의 공책입니다.","note":"소유자와 물건을 연결하는 の가 필요합니다. も는 두 개의 동일 술어 관계, へ·で는 방향·장소/수단을 나타내므로 소유 관계가 성립하지 않습니다.","review":""}],"N4-1":[{"number":1,"translation":"오늘은 생선을 사지 않아.","note":"買う의 う를 わ로 바꾸고 ない를 붙입니다. 買った는 문법적으로 맞지만 문항의 부정 의미 지시와 반대입니다.","review":""},{"number":2,"translation":"오늘 아침에는 편지를 썼어.","note":"書く→書いて→書いた. 書って는 활용 오류, 書いて는 연결형, 書く는 기본형입니다. 아침이 아직 지나지 않았다는 상황에서는 書く도 가능하므로 과거 의미 지시에 따릅니다.","review":""},{"number":3,"translation":"어제는 남동생이 오지 않았어.","note":"来る의 부정은 来(こ)ない, 과거 부정은 来なかった입니다. 来た는 과거 긍정이므로 부정 의미 지시와 반대입니다.","review":""},{"number":4,"translation":"어제는 숙제를 하지 않았어.","note":"する→しない→しなかった. しました는 정중한 과거 긍정, しない는 비과거 부정입니다.","review":""},{"number":5,"translation":"이것은 아버지가 어제 찍은 사진입니다.","note":"撮った가 뒤의 写真을 수식합니다. 撮りました는 문장 종결 정중형, 撮って는 연결형, 撮り는 연용형입니다.","review":""}],"N3-1":[{"number":1,"translation":"내일은 공휴일이므로 창구가 쉬어요.","note":"명사 + なので. なのに는 예상과 반대 결과를 연결하지만 공휴일에 창구가 쉬는 것은 자연스러운 인과입니다.","review":""},{"number":2,"translation":"아무리 연습해도 실전에 약하다. 어제도 여러 번 연습했는데도 도중에 말이 나오지 않았다.","note":"연습→성공 기대와 실제 결과가 어긋납니다. ので·から로 연결하면 연습이 실패의 원인이라는 다른 설명이 됩니다.","review":""},{"number":3,"translation":"행사장은 조용한데도 어째서인지 이야기에 집중할 수 없었다.","note":"静かなのに가 기대와 반대 결과를 가장 분명하게 전달합니다. なので도 조용함이 집중 실패의 원인이라는 특수 맥락에서는 가능하므로 역접 문맥을 판단해야 합니다.","review":""},{"number":4,"translation":"기계 사용설명서. 빨간 버튼을 누르면 자동으로 전원이 꺼집니다.","note":"「と」가 사용설명서에서 반복·자동 조건을 나타내는 전형적인 형식입니다. 다만 「ので」도 버튼 조작을 원인으로 설명하는 문장으로 성립할 수 있습니다. 단일 정답성 보강 대상입니다.","review":"단일 정답성 보강: 「実際に押すたびに」 등 반복 작동 조건을 명확히 하는 별도 개정 검토. 기존 정답 및 학습기록은 유지."},{"number":5,"translation":"역에 도착하면 접수처에 전화해 주세요. 담당자가 마중 나갑니다.","note":"Vたら 뒤에 부탁·지시를 붙일 수 있습니다. Vと는 일반적 결과를 서술하는 경우가 기본이므로 여기의 직접 부탁과 맞지 않습니다.","review":""}],"N2-1":[{"number":1,"translation":"무가당 제품도 판매한다. 여기에서 판매하는 음료가 전부 달다는 것은 아니다.","note":"부분 부정 ～わけではない는 일부가 달 수 있음을 남깁니다. ～わけがない는 강한 불가능 단정이며 ～わけにはいかない는 책임상 선택 불가능입니다.","review":""},{"number":2,"translation":"아무에게도 알려 주지 않은 비밀번호를 우연히 한 번에 맞힐 리가 없다.","note":"～わけがない는 화자의 강한 판단으로, 실제 확률이 0이라는 뜻은 아닙니다. ～わけではない는 해석을 완곡하게 부정합니다.","review":""},{"number":3,"translation":"담당자로서 확인하겠다고 약속했다. 자료를 보지 않고 승인할 수는 없다.","note":"권한·능력이 있어도 약속과 책임 때문에 하지 못한다는 ～わけにはいかない입니다. ～わけがない는 가능성 추론으로 책임과 다릅니다.","review":""},{"number":4,"translation":"상황이 악화되는 이상 책임자는 사실을 설명하지 않을 수 없다.","note":"부정형 + わけにはいかない는 하지 않을 선택이 허용되지 않으므로 사실상 해야 한다는 뜻입니다. はずだ는 예상, つもりだ는 의향입니다.","review":""},{"number":5,"translation":"오늘 아침 여기를 떠났다. 평소 걸리는 시간대로라면 이미 행사장에 도착했을 것이다.","note":"근거에 따른 기대는 ～はずだ입니다. ～だけだ와 ～にすぎない는 범위나 정도를 한정합니다.","review":""}],"N1-1":[{"number":1,"translation":"전환 기간의 마지막 날인 3월 31일부로 구 시스템의 접수를 종료합니다.","note":"～をもって는 격식 있는 공식 시점·기준을 나타냅니다. ～を皮切りに는 후속 사건의 시작, ～に先立って는 기준보다 앞선 행동, ～に即して는 사실·규칙에 따른 행동입니다.","review":""},{"number":2,"translation":"삿포로에서의 설명회를 시작으로 같은 내용의 설명회를 차례로 각지에서 개최합니다.","note":"동일 계열 행사가 순차로 이어지므로 ～を皮切りに. ～をもって는 종료·기준 또는 수단이며 후속 전개를 뜻하지 않습니다.","review":""},{"number":3,"translation":"큰눈으로 통행금지가 계속되어 주최자는 대회 연기를 피할 수 없었다.","note":"외부 사정이 강제한 조치는 Nを余儀なくされた. ～を禁じ得なかった는 감정을 억제할 수 없음이고 ～に即した는 기준에 따른다는 표현입니다.","review":""},{"number":4,"translation":"다리의 파손으로 연안 지역 주민은 장기간 우회할 수밖에 없게 되었다.","note":"원인인 損傷을 주어로, 주민을 に로 표시한 사역형 ～を余儀なくさせた입니다. 수동형에서는 강제당한 주민이 주어가 됩니다.","review":""},{"number":5,"translation":"공장 견학에 앞서 보호구 착용 방법을 설명하겠습니다.","note":"～に先立って는 사전 설명에 가장 적합합니다. ～に伴って도 견학에 수반되는 행위로 문법상 성립할 여지가 있으므로 견학 전이라는 단서를 명시하는 개선이 필요합니다.","review":"단일 정답성 보강: 「見学開始前に」 등 사전 준비를 명시하는 별도 개정 검토. 기존 정답 및 학습기록은 유지."}]};
/* V2.6 quality supplement: non-destructive notes, no answer changes or storage migration. */
function v26GrammarPanel(lesson,entry){
 const n=V26GrammarQA[lesson.key],sup=V26GrammarSupplement[lesson.key]||[];
 if(!n)return '';
 const head='<aside class="v26-grammar-qa" aria-label="문법 품질 검수"><strong>단원 품질 검수</strong><p>구조 '+(n.structure_issues?'재검토':'통과')+' · '+lesson.points.length+'개 문형 · '+lesson.quiz.length+'문항 · 언어 품질 전수 확정 전</p><p>별도 뜻 필드 없음 '+n.missing_gloss+'개(설명에 포함 가능) · 개별 번역 없음 '+n.missing_translation+'문항'+(sup.length?' · 보충 해설 '+sup.length+'문항':'')+'</p>';
 const body=entry.graded&&sup.length?'<details><summary>채점 후 보충 해석·해설 '+sup.length+'개</summary>'+sup.map(r=>'<article><strong>문항 '+r.number+'</strong><p>'+esc(r.translation)+'</p><p>'+esc(r.note)+'</p>'+(r.review?'<p class="v26-caution"><strong>재검토:</strong> '+esc(r.review)+'</p>':'')+'</article>').join('')+'</details>':sup.length?'<p>신규 보충 해설은 채점 후 확인할 수 있습니다. 기존 정답·점수 기록은 그대로 유지합니다.</p>':'';
 return head+body+'</aside>';
}
function v26Candidates(index,keys){
 const rows=V26Core.candidates(index,keys);
 return rows.length?'<div class="v26-candidates"><h4>표기 변형 후보 '+rows.length+'개 (미확정)</h4><p class="hint">경계 문법 기호·대체 표기 정규화만 사용했습니다. 접속·의미·용법을 확인하고 선택하세요.</p>'+v25ExpressionRows(rows)+'</div>':'';
}

function v24Dashboard(){
 const panel=byId('v24-dashboard');if(!panel)return;
 const stats=v25Stats(allQuestions,data), meta=v24Meta(), due=V24Core.queue(allQuestions,data,meta,Date.now());
 const total=allQuestions.length, answered=allQuestions.filter(q=>result(q)!=='empty').length;
 const graded=stats.reduce((n,s)=>n+s.graded,0), correct=stats.reduce((n,s)=>n+s.correct,0);
 byId('v24-progress').textContent=answered+' / '+total;
 byId('v24-accuracy').textContent=graded?correct+' / '+graded+' ('+Math.round(correct/graded*100)+'%)':'미채점';
 byId('v24-due').textContent=due.length+'문항';
 byId('v24-next').disabled=answered===total;
 byId('v24-review').disabled=!due.length;
 byId('v24-focus').textContent=v24Focus?'전체 문항 보기':'한 문항 집중';
 byId('v24-focus').disabled=!['core','vquiz'].includes(screen.mode);
 const candidates=stats.filter(s=>s.graded);
 byId('v24-weak').innerHTML=candidates.length?'<table><thead><tr><th>급수·유형</th><th>첫 채점 정답/응답</th><th>오답</th></tr></thead><tbody>'+candidates.map(s=>'<tr><td>'+esc(s.key)+'</td><td>'+s.correct+'/'+s.graded+'</td><td>'+s.wrong+'</td></tr>').join('')+'</tbody></table>':'<p>채점한 문항이 생기면 유형별 결과가 표시됩니다.</p>';
 const counts={};for(const r of Object.values(meta))if(r.reason)counts[r.reason]=(counts[r.reason]||0)+1;
 byId('v24-reasons').textContent=Object.entries(counts).map(([r,n])=>r+' '+n+'건').join(' · ')||'기록된 오답 원인 없음';
 byId('v24-status').textContent=v24StorageOK?'복습 일정과 원인 기록은 이 브라우저에 저장됩니다.':'저장 실패: 창을 닫기 전에 V2.4 학습 백업을 저장하세요.';
}
function v24Tools(){
 if(!['core','vquiz'].includes(screen.mode))return;
 const meta=v24Meta();
 for(const n of view.querySelectorAll('[data-question]')){
  const q=questionsById.get(n.dataset.question), state=result(q), m=meta[q.id]||{};
  let bar=n.querySelector('.v24-question-meta');
  if(!bar){bar=document.createElement('div');bar.className='v24-question-meta';n.querySelector('.question-tools').after(bar);}
  if(!['correct','incorrect'].includes(state)){bar.hidden=true;continue;}
  bar.hidden=false;
  const sig=JSON.stringify([state,m]);
  if(bar.dataset.sig===sig)continue;bar.dataset.sig=sig;
  bar.innerHTML='<label>오답 원인 <select data-v24-reason="'+esc(q.id)+'"><option value="">선택</option>'+V24Core.reasons.map(r=>'<option'+(m.reason===r?' selected':'')+'>'+esc(r)+'</option>').join('')+'</select></label><label>확신도 <select data-v24-confidence="'+esc(q.id)+'"><option value="">선택</option>'+['낮음','보통','높음'].map(r=>'<option'+(m.confidence===r?' selected':'')+'>'+r+'</option>').join('')+'</select></label><button type="button" data-v24-related="'+esc(q.id)+'">관련 학습</button>'+(m.due?'<span>다음 복습 '+new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul'}).format(m.due)+'</span>':'');
 }
 v24ApplyFocus();
}
function v24Bind(){
 const panel=document.createElement('section');panel.id='v24-dashboard';panel.className='v24-dashboard';
 panel.innerHTML='<h2>오늘의 학습 현황</h2><div class="v24-metrics"><div><span>회차 응답</span><strong id="v24-progress">–</strong></div><div><span>첫 채점 정답률</span><strong id="v24-accuracy">–</strong></div><div><span>복습 대상 (현재 회차)</span><strong id="v24-due">–</strong></div></div><div class="v24-actions"><button type="button" class="primary" id="v24-next">미응답 이어풀기</button><button type="button" id="v24-review">맞춤 복습</button><button type="button" id="v24-focus">한 문항 집중</button><button type="button" id="v24-prevq">이전 문항</button><button type="button" id="v24-nextq">다음 문항</button><label>글자 크기 <select id="v24-font"><option value="1">기본</option><option value="1.12">크게</option><option value="1.25">더 크게</option></select></label></div><details><summary>유형별 약점 및 오답 원인</summary><div id="v24-weak"></div><p id="v24-reasons"></p><p class="hint">첫 채점 답을 기준으로 집계합니다. 공식 JLPT 환산점수는 아닙니다.</p></details><p class="hint" id="v24-status" role="status"></p></section>';
 document.querySelector('.session-head').after(panel);
 byId('v24-next').onclick=()=>{const q=currentQuestions().find(q=>result(q)==='empty')||allQuestions.find(q=>result(q)==='empty');if(!q)return;screen.level=q.level;screen.mode=q.section;screen.wrongOnly=false;render();v24SetFocus(q.id)};
 byId('v24-review').onclick=()=>{const due=V24Core.queue(allQuestions,data,v24Meta(),Date.now());retryRound={items:due,index:0,choice:null,graded:false};drawRetry();byId('retry-dialog').showModal()};
 byId('v24-focus').onclick=()=>{v24Focus=!v24Focus;v24ApplyFocus();v24Dashboard()};
 function move(d){if(!['core','vquiz'].includes(screen.mode))return;const items=currentQuestions().filter(q=>!screen.wrongOnly||result(q)==='incorrect');const i=items.findIndex(q=>q.id===v24FocusId),q=items[Math.max(0,Math.min(items.length-1,i+d))];if(q)v24SetFocus(q.id);}
 byId('v24-prevq').onclick=()=>move(-1);byId('v24-nextq').onclick=()=>move(1);
 byId('v24-font').onchange=e=>{view.style.fontSize=e.target.value+'rem';try{localStorage.setItem('jlpt-v24-font',e.target.value)}catch{}};
 try{const f=localStorage.getItem('jlpt-v24-font');if(['1','1.12','1.25'].includes(f)){byId('v24-font').value=f;view.style.fontSize=f+'rem'}}catch{}
 view.addEventListener('change',e=>{const t=e.target;if(t.dataset.v24Reason!==undefined)v24Set(t.dataset.v24Reason,{reason:t.value});if(t.dataset.v24Confidence!==undefined)v24Set(t.dataset.v24Confidence,{confidence:t.value});});
 view.addEventListener('click',e=>{const id=e.target.closest('[data-v24-related]')?.dataset.v24Related;if(id)v24Related(questionsById.get(id));});
}
function v24Related(q){
 if(!q)return;let dlg=byId('v24-related-dialog');if(!dlg){dlg=document.createElement('dialog');dlg.id='v24-related-dialog';dlg.className='v24-dialog';document.body.append(dlg);}
 const norm=s=>unRuby(String(s||'')).replace(/[～〜「」（）()\s]/g,'');
 const terms=q.words.map(id=>study.terms[id]).filter(Boolean);
 const grammar=study.grammar.filter(g=>{const needle=norm(g.term);return needle.length>=2&&[q.stem,q.answer,q.problem?.analysis].some(s=>norm(s).includes(needle));});
 const term=grammar[0]?.term||terms[0]?.term||unRuby(q.answer);
 const needle=norm(term);const matches=course.lessons.filter(l=>needle.length>=2&&norm(JSON.stringify(l)).includes(needle)).slice(0,8);
 dlg.innerHTML='<h2>관련 학습</h2><p lang="ja">'+jp(term)+'</p><h3>현재 회차 복습</h3><p>'+terms.map(t=>jp(t.term)+' — '+esc(t.meaning)).join('<br>')+'</p>'+grammar.map(g=>'<p>'+jp(g.term)+' — '+esc(g.meaning)+'</p>').join('')+'<h3>단계별 문법 교재 (검색 일치)</h3><div id="v24-matches">'+(matches.length?matches.map(l=>'<button type="button" data-v24-unit="'+l.number+'">'+esc(l.level)+' · '+l.number+'단원</button>').join(' '):'일치 항목 없음. 직접 교재에서 검색해 주세요.')+'</div><div class="v24-actions"><button type="button" id="v24-anki">Anki 미리보기</button><button type="button" id="v24-copy">3,100개 표현 검색어 복사</button><button type="button" id="v24-related-close">닫기</button></div><p class="hint">표현집과 Anki 앱의 실제 학습기록은 별도입니다. 자동 동기화하지 않습니다.</p><p id="v24-related-status" role="status"></p><label>3,100개 표현집 HTML/TXT 파일에서 직접 찾기 <input type="file" id="v24-expression-file" accept=".html,.htm,.txt,.json,.csv"></label><div id="v24-expression-results" aria-live="polite"></div>';
 dlg.querySelectorAll('[data-v24-unit]').forEach(b=>b.onclick=()=>{dlg.close();showGrammarCourse(true);selectCourseLesson(Number(b.dataset.v24Unit));});
 byId('v24-anki').onclick=()=>{dlg.close();screen.level=q.level;screen.mode='anki';screen.previewSection=q.section;screen.previewIndex=previewCards().findIndex(x=>x.id===q.id);if(screen.previewIndex<0)screen.previewIndex=0;screen.previewBack=false;render()};
 byId('v24-copy').onclick=async()=>{try{await navigator.clipboard.writeText(unRuby(term));byId('v24-related-status').textContent='검색어를 복사했습니다. 기존 표현집 검색창에 붙여넣으세요.'}catch{byId('v24-related-status').textContent='복사 권한 없음. 위 표현을 직접 복사하세요.'}};
 byId('v24-expression-file').onchange=async e=>{
  const host=byId('v24-expression-results'),file=e.target.files[0];if(!file)return;host.textContent='검색 중…';
  try{if(file.size>50*1024*1024)throw Error('50MB 이하 파일을 선택하세요.');const raw=await file.text(),query=norm(term), plain=raw.replace(/<[^>]{1,500}>/g,' ').replace(/&nbsp;/g,' ');
   const hay=plain.normalize('NFKC'), key=query.normalize('NFKC');if(!key){host.textContent='검색어 없음';return;}
   let start=0, i, found=0;host.replaceChildren();
   while(found<8&&(i=hay.indexOf(key,start))!==-1){const p=document.createElement('p');p.textContent=hay.slice(Math.max(0,i-45),i+key.length+75).replace(/\s+/g,' ');host.append(p);start=i+key.length;found++;}
   if(!found)host.textContent='일치 표현 없음. 검색어를 복사해 원본 표현집에서 검색하세요.';
   else host.prepend(document.createTextNode('일치 문맥 (최대 8건) · 파일은 이 기기에서만 읽습니다.'));
  }catch(err){host.textContent=err.message||'파일을 읽지 못했습니다.';}
 };
 v25ExpressionPanel(q,dlg);v25BridgeInfo(q,dlg);byId('v24-related-close').onclick=()=>dlg.close();dlg.showModal();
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
 v24Dashboard();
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
    commit('answers', [[input.name, { choice: Number(input.value), graded: study.date >= "2026-12-03" }]]);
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
  if (event.key !== storageKey(recordId(study.date))) return;
  data = cleanRecords(mergeRecords(data, parseRecords(event.newValue)), study);
  recordMemory.set(recordId(study.date), data);
  updateProgress();
  if (screen.mode === 'words' || screen.mode === 'grammar') reviewRows();
  else if (screen.mode !== 'anki') refreshQuiz();
  if (records.open) renderRecords();
  if (form && byId('exam-dialog').open && form.date===study.date) drawMock();
});

const validPick = value => Number.isInteger(value) && value >= 0 && value < 4;
let retryRound = null;

function evidenceText(text, quote) {
  const plain = unRuby(text);
  const start = quote ? plain.indexOf(quote) : -1;
  if (start < 0) return rich(text);
  const end = start + quote.length;
  let offset = 0;
  return Array.from(text.matchAll(/[一-龯々〆〇]+《[ぁ-ゖァ-ヺー]+》|[^《]/gu), match => {
    const unit = match[0];
    const length = unRuby(unit).length;
    const before = offset;
    offset += length;
    return {html: rich(unit), hit: before < end && offset > start};
  }).reduce((runs, token) => {
    const last = runs.at(-1);
    if (last?.hit === token.hit) last.html += token.html;
    else runs.push(token);
    return runs;
  }, []).map(run => run.hit ? '<mark>' + run.html + '</mark>' : run.html).join('');
}
function showPassage(q, withEvidence) {
  const p = study.passages[q?.passage];
  if (!p) return;
  const evidence = withEvidence ? unRuby(q.problem.evidence || '') : '';
  const pair = /^A「(.+?)」\s*[/／]\s*B「(.+)」$/u.exec(evidence);
  let side = '';
  byId('passage-title').textContent = (withEvidence ? '지문 근거 · ' : '지문 다시 보기 · ') + p.title;
  byId('passage-body').innerHTML = p.body.map(line => {
    const match = /^\s*([ABＡＢ])(?:[\s.．:：、）)]|$)/u.exec(line);
    if (match) side = match[1].normalize('NFKC');
    const quote = pair ? (side === 'A' ? pair[1] : side === 'B' ? pair[2] : '') : evidence;
    return '<p>' + evidenceText(line, quote) + '</p>';
  }).join('');
  const dlg = byId('passage-dialog');
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
  if (withEvidence) byId('passage-body').querySelector('mark')?.scrollIntoView({block:'center'});
}
function drawRetry() {
  const container = byId('retry-body');
  const {items, index, choice, graded} = retryRound;
  const q = items[index];
  if (!q) {
    container.innerHTML = '<p>이 급수와 영역에서 채점한 오답 또는 ‘헷갈림’을 표시한 문제가 여기에 모입니다.</p>';
    return;
  }
  const p = study.passages[q.passage];
  const first = data.answers[q.id]?.firstChoice;
  container.innerHTML = `<p class="hint">${q.level} · ${esc(q.category)} · ${index+1} / ${items.length}</p>
    ${p ? '<details class="retry-passage"><summary>지문 다시 보기</summary><div lang="ja" class="passage">'+p.body.map(t=>'<p>'+rich(t)+'</p>').join('')+'</div></details>' : ''}
    <fieldset class="mock-item"><legend lang="ja">${stem(q.stem)}</legend>
    ${q.options.map((option,i)=>`<label class="choice ${graded && i===q.correct ? 'correct' : graded && i===choice ? 'incorrect' : ''}"><input type="radio" name="retry-answer" value="${i}"${checked(choice===i)}${graded?' disabled':''}><b>${i+1}</b>${jp(option)}</label>`).join('')}</fieldset>
    ${graded ? '<div class="feedback">'+explanationMarkup(q, choice === q.correct ? 'correct' : 'incorrect', choice)+'</div><p class="hint">첫 채점 답 '+(validPick(first)?(first+1)+'번':'없음')+' · 이번 재도전 '+(choice+1)+'번 · 총 '+data.retries[q.id].count+'회</p>' : ''}
    <div class="record-actions">${graded ? '<button class="primary" type="button" data-retry-next>'+ (index+1===items.length?'복습 마치기':'다음 문제') +'</button>' : '<button class="primary" type="button" data-retry-grade'+(validPick(choice)?'':' disabled')+'>재도전 채점</button>'}</div>`;
}
function bindReviewTools() {
  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.passageFor || button.dataset.evidenceFor) showPassage(questionsById.get(button.dataset.passageFor || button.dataset.evidenceFor), Boolean(button.dataset.evidenceFor));
    if (button.hasAttribute('data-retry-open')) {
      retryRound = {items:currentQuestions().filter(q => result(q) === 'incorrect' || markOn(q.id)), index:0, choice:null, graded:false};
      drawRetry();
      byId('retry-dialog').showModal();
    }
    if (button.hasAttribute('data-retry-grade') && retryRound && !retryRound.graded && validPick(retryRound.choice)) {
      const q = retryRound.items[retryRound.index];
      commit('retries', [[q.id, {choice:retryRound.choice, count:(data.retries[q.id]?.count||0)+1}]]);
      retryRound.graded = true;
      v24AfterRetry(q,retryRound.choice);
      drawRetry();
    }
    if (button.hasAttribute('data-retry-next') && retryRound) {
      retryRound.index++;
      if (retryRound.index >= retryRound.items.length) byId('retry-dialog').close();
      else {retryRound.choice=null; retryRound.graded=false; drawRetry(); byId('retry-dialog').scrollTop=0;}
    }
  });
  byId('retry-dialog').addEventListener('change', event => {
    if (event.target.name !== 'retry-answer' || !retryRound || retryRound.graded) return;
    retryRound.choice = Number(event.target.value);
    byId('retry-body').querySelector('[data-retry-grade]').disabled = false;
  });
  byId('retry-dialog').addEventListener('close', () => { retryRound = null; });
}

const MOCK = EXAM_PROFILE.mock;
const shortReading = '내용 이해 · 짧은 글';
const sampleSupplements = JSON.parse(byId('mock-supplement').textContent).map(item => {
  const passage = item.body ? {title:item.title, body:item.body, translation:item.translation} : null;
  return {...item, section:passage?'core':'vquiz', passage:passage ? item.id : null, sourcePassage:passage,
    direction:passage?'次の文章を読んで、問いに答えてください。':'（　）に入れるのに最もよいものを一つ選んでください。',
    problem:{japanese:item.stem, translation:item.questionKo, analysis:item.why, evidence:item.evidence || ''},
    explanation:item.why, wrong_reasons:item.reasons, answer:item.options[item.correct], words:[]};
});
let form = null;
let mockTick = 0;
let confirmingMock = false;
function cleanMockSession(entry, level) {
  if (!entry || entry.profile !== EXAM_PROFILE.mock.id || !['running','break','done'].includes(entry.phase) ||
      !Number.isFinite(entry.time) || !Number.isFinite(entry.deadline) || !Number.isInteger(entry.part) ||
      entry.part < 0 || entry.part >= EXAM_PROFILE.mock.minutes[level].length || !Number.isInteger(entry.position) ||
      entry.position < 0 || entry.position >= 100 || !object(entry.answers) || !Number.isSafeInteger(entry.started)) return null;
  const answers = Object.create(null);
  const pattern = new RegExp('^' + level + '-(vquiz|gquiz|reading|extra)-[0-9]{2}$');
  for (const [id, value] of Object.entries(entry.answers)) if (pattern.test(id) && Number.isInteger(value) && value>=0 && value<4) answers[id]=value;
  return {profile:entry.profile, phase:entry.phase, part:entry.part, position:entry.position,
    deadline:entry.deadline, started:entry.started, time:entry.time, answers};
}
function makeMockForm(level) {
  const pool = [...study.quizzes.vquiz, ...study.quizzes.core].filter(q=>q.level===level);
  if (study.date === '2026-12-02' && study.examProfile) pool.push(...sampleSupplements.filter(q=>q.level===level));
  const parts = MOCK.minutes[level].map(()=>[]);
  const missing = [];
  let groupNumber = 0;
  let previousPart = 0;
  for (const [category, needed] of Object.entries(MOCK.items[level])) {
    let candidates = pool.filter(q=>q.category===category);
    if (category === shortReading) {
      const seen = new Set();
      candidates = candidates.filter(q => {
        if (!q.passage || seen.has(q.passage)) return false;
        seen.add(q.passage); return true;
      });
    }
    const part = level==='N3' && candidates[0]?.section==='core' ? 1 : 0;
    if (part !== previousPart) groupNumber=0;
    previousPart=part;
    groupNumber++;
    if (candidates.length < needed) missing.push(category+' '+(needed-candidates.length)+'문항');
    for (const q of candidates.slice(0, needed)) parts[part].push({q, group:groupNumber, p:q.sourcePassage || study.passages[q.passage] || null});
  }
  return {level, date:study.date, parts, missing};
}
function mockSession() { return data.exams[form.level]; }
function persistMock(entry, answeredId) {
  const saved = getDateRecords(study.date).exams[form.level];
  if (saved && saved.started === entry.started) {
    const alreadyAdvanced = saved.phase === 'done' && entry.phase !== 'done' || saved.part > entry.part;
    if (alreadyAdvanced) {
      data = cleanRecords(mergeRecords(data, getDateRecords(study.date)), study);
      return false;
    }
    entry = {...entry, answers: answeredId ? {...saved.answers, [answeredId]:entry.answers[answeredId]} : {...entry.answers, ...saved.answers}};
  }
  commit('exams', [[form.level, entry]]);
  return true;
}
function showMock(level) {
  form = makeMockForm(level);
  confirmingMock=false;
  const dlg=byId('exam-dialog');
  if (!dlg.open) dlg.showModal();
  drawMock();
}
function persistAndDraw(entry) {
  persistMock(entry);
  drawMock();
  byId('exam-dialog').scrollTop=0;
}
function finishMockPart(entry) {
  const next = entry.part + 1;
  confirmingMock=false;
  persistAndDraw({...entry, phase:next<form.parts.length?'break':'done', part:Math.min(next,form.parts.length-1), position:0});
}
function mockClock() {
  if (!form || !byId('exam-dialog').open) return;
  const entry=mockSession();
  if (entry?.phase !== 'running') return;
  const remain=Math.ceil((entry.deadline-Date.now())/1000);
  if (remain <= 0) {finishMockPart(entry);return;}
  const clock=byId('mock-clock');
  if (clock) clock.textContent=String(Math.floor(remain/60)).padStart(2,'0')+':'+String(remain%60).padStart(2,'0');
}
function resumeMockIfRunning() {
  const activeLevel=LEVELS.find(level=>['running','break'].includes(data.exams[level]?.phase));
  if (activeLevel) showMock(activeLevel);
}
function drawMock() {
  const dlg=byId('exam-dialog');
  const body=byId('exam-body');
  const entry=mockSession();
  const live=['running','break'].includes(entry?.phase);
  byId('exam-close').hidden=live;
  byId('exam-title').textContent=form.level+' 필기 모의시험';
  clearInterval(mockTick);
  if (!study.examProfile || form.missing.length) {
    body.innerHTML = '<p>선택한 회차에는 이 급수의 필기 모의시험 원고가 모두 들어 있지 않습니다.</p><p class="hint">'+
      (!study.examProfile ? '실전형 12월 2일 회차 또는 이후 회차를 선택하세요. 같은 날짜에 구형 자료를 사용하고 있다면 자료 페이지에서 해당 날짜 실전형 ZIP을 받을 수 있습니다.' : '추가로 필요한 유형 · '+esc(form.missing.join(', ')))+'</p>';
    return;
  }
  if (!entry) {
    const desc=form.parts.map((part,i)=> (form.level==='N3' ? (i===0?'문자·어휘':'문법·독해'):'언어지식·독해')+' '+part.length+'문항 · '+MOCK.minutes[form.level][i]+'분').join('<br>');
    body.innerHTML='<p class="exam-spec">'+desc+'</p><p>공식 문제집 제2집의 필기 구성을 따른 창작 모의시험입니다. 제한시간이 끝나면 그 교시 답안을 자동 제출합니다. 제출 전에는 정답과 해설을 볼 수 없습니다.</p>'+
      '<p class="hint">'+(form.parts.length>1?'1교시를 제출하면 답안이 잠깁니다. 쉬었다가 2교시를 시작할 수 있습니다. ':'')+'청해는 제외하며 결과는 정답 수와 정답률로 표시합니다.</p><button type="button" class="primary" data-mock-start>시험 시작</button>';
    return;
  }
  if (entry.phase==='break') {
    body.innerHTML='<p class="exam-spec">1교시 답안을 제출했습니다.</p><p>2교시 문법·독해는 39문항, 70분입니다. 시작 버튼을 누르면 시간이 흐릅니다.</p><button class="primary" type="button" data-mock-start>2교시 시작</button>';
    return;
  }
  if (entry.phase==='done') {
    const rows=form.parts.flat();
    const sections=[['언어지식',rows.filter(r=>!r.q.id.includes('-reading-') && !(r.q.sourcePassage && r.q.evidence))],['독해',rows.filter(r=>r.q.id.includes('-reading-') || (r.q.sourcePassage && r.q.evidence))],['전체',rows]];
    body.innerHTML='<p class="exam-spec">시험 결과</p><table class="mock-scores"><thead><tr><th>영역</th><th>정답 / 전체</th><th>정답률</th><th>미응답</th></tr></thead><tbody>'+
      sections.map(([label, subset])=>{const correct=subset.filter(({q})=>entry.answers[q.id]===q.correct).length;
        return '<tr><th>'+label+'</th><td>'+correct+' / '+subset.length+'</td><td>'+Math.round(100*correct/subset.length)+'%</td><td>'+subset.filter(({q})=>!validPick(entry.answers[q.id])).length+'</td></tr>';}).join('')+
      '</tbody></table><p class="hint">연습용 원점수입니다. 공식 척도점수와 합격 판정은 제공하지 않습니다.</p><h3>문항별 답과 해설</h3>'+
      form.parts.map((part,pi)=>part.map(({q,p},i)=>{
        const pick=entry.answers[q.id];
        return '<details class="mock-solution"><summary>'+(form.parts.length>1?(pi+1)+'교시 · ':'')+(i+1)+'번 · '+esc(q.category)+' · '+(validPick(pick)?(pick===q.correct?'정답':'오답'):'미응답')+'</summary>'+
          (p?'<div lang="ja" class="passage">'+p.body.map(t=>'<p>'+rich(t)+'</p>').join('')+'</div>':'')+
          '<p lang="ja">'+stem(q.stem)+'</p><ol>'+q.options.map(op=>'<li>'+jp(op)+'</li>').join('')+'</ol><p>내 답 '+(validPick(pick)?(pick+1)+'번':'미응답')+'</p>'+
          explanationMarkup(q,null,pick,p)+'</details>';
      }).join('')).join('');
    return;
  }
  const part=form.parts[entry.part];
  const pos=Math.min(part.length-1,entry.position);
  const {q,group,p}=part[pos];
  const answered=part.filter(r=>validPick(entry.answers[r.q.id])).length;
  const heading=form.parts.length>1?(entry.part+1)+'교시 · '+(entry.part===0?'문자·어휘':'문법·독해'):'언어지식·독해';
  body.innerHTML='<div class="mock-bar"><div><b>'+heading+'</b> · '+answered+'/'+part.length+' 응답</div><strong>남은 시간 <span id="mock-clock"></span></strong></div>'+
    (confirmingMock ? '<div class="mock-confirm" role="alert"><b>이번 교시 답안을 제출할까요?</b><p>미응답 '+(part.length-answered)+'문항 · 제출하면 이 교시의 답이 확정됩니다.</p><button type="button" class="primary" data-mock-confirm>제출 확정</button> <button type="button" data-mock-cancel>계속 풀기</button></div>' :
    '<div class="mock-nav"><label>문항 이동 <select id="mock-select">'+part.map(({q},i)=>'<option value="'+i+'"'+(i===pos?' selected':'')+'>'+(i+1)+'번'+(validPick(entry.answers[q.id])?' · 응답':'')+'</option>').join('')+'</select></label><button type="button" data-mock-submit>교시 제출</button></div>'+
    '<p lang="ja" class="mock-instruction"><b>問題 '+group+'</b>　'+esc(q.direction)+'</p><div class="'+(p?'mock-pair':'mock-only')+'">'+
    (p?'<div class="passage" lang="ja"><b>'+esc(p.title)+'</b>'+p.body.map(t=>'<p>'+rich(t)+'</p>').join('')+'</div>':'')+
    '<fieldset class="mock-item"><legend><b>'+ (pos+1)+'</b>　<span lang="ja">'+stem(q.stem)+'</span></legend>'+
    q.options.map((o,i)=>'<label class="choice"><input type="radio" name="mock-answer" value="'+i+'"'+checked(entry.answers[q.id]===i)+'><b>'+(i+1)+'</b>'+jp(o)+'</label>').join('')+'</fieldset></div>'+
    '<div class="mock-nav"><button type="button" data-mock-move="-1"'+(pos===0?' disabled':'')+'>이전 문제</button>'+
    (pos+1<part.length?'<button type="button" class="primary" data-mock-move="1">다음 문제</button>':'<button type="button" class="primary" data-mock-submit>교시 제출</button>')+'</div>');
  if (entry.deadline<=Date.now()) {finishMockPart(entry);return;}
  mockClock();
  mockTick=setInterval(mockClock,1000);
}
function bindMock() {
  const dlg=byId('exam-dialog');
  byId('exam-open').addEventListener('click',()=>showMock(screen.level));
  byId('exam-close').addEventListener('click',()=>dlg.close());
  dlg.addEventListener('cancel',event=>{if (form && ['running','break'].includes(mockSession()?.phase)) event.preventDefault();});
  dlg.addEventListener('close',()=>{clearInterval(mockTick);form=null;});
  document.addEventListener('visibilitychange',()=>{if (!document.hidden) mockClock();});
  dlg.addEventListener('click',event=>{
    const btn=event.target.closest('button');
    if (!btn || !form) return;
    const entry=mockSession();
    if (entry?.phase==='running' && entry.deadline<=Date.now()) {finishMockPart(entry);return;}
    if (btn.hasAttribute('data-mock-start') && (!entry || entry.phase==='break')) {
      const part=entry?.part||0;
      persistAndDraw({profile:MOCK.id, started:entry?.started || Date.now(), phase:'running', part, position:0,
        deadline:Date.now()+MOCK.minutes[form.level][part]*60_000, answers:entry?.answers||{}});
    } else if (entry?.phase==='running') {
      if (btn.dataset.mockMove) persistAndDraw({...entry, position:Math.max(0,Math.min(form.parts[entry.part].length-1,entry.position+Number(btn.dataset.mockMove)))});
      else if (btn.hasAttribute('data-mock-submit')) {confirmingMock=true;drawMock();dlg.scrollTop=0;}
      else if (btn.hasAttribute('data-mock-cancel')) {confirmingMock=false;drawMock();}
      else if (btn.hasAttribute('data-mock-confirm') && confirmingMock) finishMockPart(entry);
    }
  });
  dlg.addEventListener('change',event=>{
    if (!form) return;
    const entry=mockSession();
    if (entry?.phase!=='running' || entry.deadline<=Date.now()) {mockClock();return;}
    if (event.target.name==='mock-answer') {
      const q=form.parts[entry.part][entry.position].q;
      const value=Number(event.target.value);
      if (!validPick(value)) return;
      if (!persistMock({...entry, answers:{...entry.answers,[q.id]:value}}, q.id)) {drawMock();return;}
      const qty=form.parts[entry.part].filter(r=>validPick(mockSession().answers[r.q.id])).length;
      const bar=byId('exam-body').querySelector('.mock-bar div');
      bar.lastChild.textContent=' · '+qty+'/'+form.parts[entry.part].length+' 응답';
      byId('mock-select').selectedOptions[0].textContent=(entry.position+1)+'번 · 응답';
    } else if (event.target.id==='mock-select') persistAndDraw({...entry,position:Number(event.target.value)});
  });
}

const outline = JSON.parse(byId('course-outline').textContent);
const lessonGroups = await Promise.all(outline.units.map(unit => readStudyFile('grammar/' + unit.level + '-v1.8.0.json')));
const course = {...outline, lessons:lessonGroups.flat()};
const unitUpdates={"N1-16":{"passages":[{"prompt":"濁流にのみ込まれる危険〔1〕、橋守は最後の車を呼び止めた。 しかし彼の制止〔2〕、運転手は歩いて川の様子を見に行こうとした。","translation":"다리 관리인은 급류에 휩쓸릴 위험을 무릅쓰고 마지막 차를 불러 세웠다. 그러나 그가 말리는 것도 아랑곳없이 운전자는 걸어서 강 상황을 보러 가려 했다.","indices":[16,17]},{"prompt":"若手奏者は長らく下積みの待遇〔1〕、客の来ない日も腕を磨いた。 初の独演では、古いピアノの不調〔2〕長い曲を弾き切った。","translation":"젊은 연주자는 오래도록 말단 대우를 감수하며 관객이 없는 날에도 기량을 갈고닦았다. 첫 독주회에서는 낡은 피아노의 이상도 거뜬히 이겨 내며 긴 곡을 끝까지 연주했다.","indices":[18,19]}]},"N1-19":{"points":[{"form":"にかたくない","rule":"想像·推察 등 이해·추론을 뜻하는 명사 뒤","gloss":"사정이나 심정을 어렵지 않게 헤아림","usage":"정황을 고려하면 당사자의 마음이나 당시 상황을 쉽게 상상할 수 있다는 뜻이에요.","example":"帰途を知らされぬまま港を離れた船員の心細さは、想像にかたくない。","translation":"돌아갈 길도 듣지 못한 채 항구를 떠난 선원들의 불안은 어렵지 않게 짐작할 수 있다."},{"form":"に相違ない","rule":"명사·보통형 뒤","gloss":"화자의 강한 확신","usage":"여러 단서를 토대로 화자가 틀림없다고 단정할 때 쓰는 격식 있는 말이에요.","example":"この絶妙な線の震えは何十回も見た。まさしく恩師の筆に相違ない。","translation":"이 절묘하게 떨리는 선을 수십 번이나 봤다. 틀림없이 은사의 필치다."},{"form":"とみられる","rule":"명사＋とみられる（原因とみられる） 또는 보통형＋とみられる. 판단을 문장으로 인용할 때는 명사·な형용사＋だとみられる（原因だとみられる／困難だとみられる）.","gloss":"근거를 둔 잠정적 추정","usage":"보도·분석에서 관찰 근거가 지시하는 판단을 거리를 두어 전해요.","example":"土器の重なり方から、この穴は廃棄場として使われたとみられる。","translation":"토기가 겹친 모양으로 보아 이 구덩이는 폐기장으로 쓰였던 것으로 추정된다."},{"form":"やもしれない","rule":"동사·형용사의 보통형 뒤","gloss":"어쩌면 그럴 가능성","usage":"가능성을 조심스럽게 남기는 다소 예스러운 표현으로 확정된 사실에는 어울리지 않아요.","example":"誰も開けなかった箱に、唯一の索引が眠っているやもしれない。","translation":"아무도 열지 않은 상자에 유일한 색인이 잠들어 있을지도 모른다."}]},"N1-23":{"points":[{"form":"に忍びない","rule":"동사 기본형 뒤","gloss":"마음이 아파 차마 하지 못함","usage":"능력이 부족한 것이 아니라 정서적 저항 때문에 보고 듣거나 어떤 행동을 하기 어렵다고 해요.","example":"祝いの花束についた妻の手書きの札を、捨てるに忍びない。","translation":"축하 꽃다발에 달린 아내의 손글씨 쪽지를 차마 버릴 수 없다."},{"form":"てやまない","rule":"기원·존경 등을 나타내는 Vて＋やまない（願ってやまない／尊敬してやまない）","gloss":"간절한 바람·애정이 지속됨","usage":"기원이나 존경처럼 오래가는 적극적 감정을 격식 있게 나타내요. 동사에 따라 でやまない도 써요.","example":"被災した映画館に、笑い声が再び響く日を願ってやまない。","translation":"재해를 입은 영화관에 웃음소리가 다시 울리는 날을 간절히 바란다."},{"form":"てはばからない","rule":"발언·주장을 나타내는 Vて＋はばからない（公言してはばからない）","gloss":"거리낌 없이 공개적으로 말함","usage":"남의 눈치를 보지 않고 대담하게 단언하거나 행동한다는 평가예요.","example":"彼は、売れた作品が最良の作品だと公言してはばからない。","translation":"그는 팔린 작품이 최고의 작품이라고 거리낌 없이 공언한다."},{"form":"てならない","rule":"Vて＋ならない, い형용사 어간＋くてならない, な형용사 어간＋でならない（気になって／寂しくて／心配で＋ならない）","gloss":"저절로 드는 심정을 억누르기 어려움","usage":"의도해서 품은 소망보다 저절로 일어나 가라앉지 않는 감정이나 인상에 써요.","example":"空になった鳥かごを見ると、昨夜のことが思い出されてならない。","translation":"빈 새장을 보면 어젯밤 일이 자꾸 떠올라 견딜 수가 없다."}]}};
const amendedExamples={"N1-10#9":{"kind":"form","options":["を条件に","を皮切りに","をよそに","を余儀なくされ"],"wrong":["첫 행사를 시작으로 뒤따르는 일련의 활동이 있어야 하는데, 여기서는 수락의 조건을 밝힌다.","타인의 기대나 우려를 아랑곳하지 않는다는 뜻이다. 주최 측은 요구를 받아들였다.","어쩔 수 없이 떠밀린 상황과 달리 장인이 직접 요구를 내걸었다."],"focus":"を条件に","gloss":"상대에게 요구하는 명시적 조건","explanation":"「なら」로 내건 요구를 상대가 수락했다. 동사구를 こと로 명사화하고 「を条件に」를 붙여 강사직을 맡기 위한 구체적인 조건을 나타낸다.","translation":"“참가비를 재료비만큼만 받는다면 맡겠습니다.” 주최 측이 이 요구를 받아들여 장인은 참가비를 재료비로 한정하는 조건으로 체험 수업 강사를 맡았다.","prompt":"「参加費を材料費だけにするなら引き受けます」。主催者がこの要求を受け入れたので、職人は参加費を材料費だけにすること（　）、体験会の講師を引き受けた。","hint":"재료비만 받는다는 조건으로 장인은 어린이 체험 수업을 맡았다."},"N1-19#6":{"kind":"form","options":["に相違ない","とは限らない","とは考えにくい","かもしれない"],"wrong":["반례가 있을 여지를 남기면 의심할 여지가 없다는 바로 앞의 단언과 충돌한다.","같은 도장일 가능성이 낮다는 방향으로 추론을 뒤집는다.","가능성을 열어 두는 데 그쳐 감정인의 단정적인 태도를 살리지 못한다."],"focus":"に相違ない","gloss":"화자의 강한 확신","explanation":"명사 「印章」 뒤에서 확신을 나타낸다. 「断言した」와 「疑う余地はない」는 판단의 강도가 단순한 추측을 넘어섰음을 보여 준다.","translation":"감정인은 두 인영을 겹쳐 보고 단언했다. “가장자리의 작은 흠까지 일치한다. 의심할 여지가 없다. 두 통을 봉할 때 쓴 것은 분명 같은 도장이다.”","prompt":"鑑定人は二つの印影を重ね、断言した。「縁の小さな欠けまで一致する。疑う余地はない。二通の封に使われたのは同じ印章（　）。」","hint":"봉인 자국은 가장자리의 작은 흠까지 일치한다. 두 편지를 봉할 때 같은 도장이 쓰인 게 틀림없다."},"N1-20#10":{"kind":"form","options":["ともっぱらの評判だ","という触れ込みだ","と言われて久しい","とは到底思えない"],"wrong":["가게 등이 미리 내세운 홍보 문구를 뜻한다. 홍보를 전혀 하지 않았다는 첫 문장과 어긋난다.","그렇게 불린 지 오래되었다는 뜻이어서 개업한 지 일주일이라는 정보에 맞지 않는다.","화자가 맛을 강하게 의심하는 말이다. 손님들 사이에서 퍼진 평가를 전달하는 흐름이 끊긴다."],"focus":"ともっぱらの評判だ","gloss":"널리 퍼진 평판","explanation":"보통형 「うまい」에 인용의 と가 이어진다. 손님들이 자발적으로 같은 평가를 내리고 그 평이 동네에 퍼졌다.","translation":"지난주 문을 연 식당은 홍보를 전혀 하지 않았다. 그런데 처음 방문한 손님들이 입을 모아 칭찬해 동네에서는 벌써 그 집 콩 요리가 기막히게 맛있다고 소문이 자자하다.","prompt":"先週開店した食堂は宣伝を一切していない。ところが、初めて訪れた客が口をそろえて褒め、近所ではもう、あの店は豆料理が抜群にうまい（　）。","hint":"이달부터 급식을 맡는 요리사는 콩 요리를 기막히게 잘한다고 평판이 자자하다."}};
for(const m of course.lessons)if(unitUpdates[m.key])Object.assign(m,unitUpdates[m.key]);
const courseSize = course.lessons.length;
const courseCounts = course.lessons.map(lesson => lesson.quiz.length);
const previousLessons = course.lessons.filter(lesson => lesson.legacyNumber)
  .sort((a, b) => a.legacyNumber - b.legacyNumber);

const priorCourseLessons = course.lessons.filter(lesson => lesson.priorNumber)
  .sort((a, b) => a.priorNumber - b.priorNumber);
const olderCourses = new Map([[2, previousLessons], [3, priorCourseLessons]]);
const lastCourseSnapshots = new Map();
const legacyCourseCounts = Array.from({ length: 30 }, (_, i) => i === 29 ? 8 : (i + 1) % 7 === 0 ? 6 : 4);
const courseKey = version => 'jlpt-grammar-course:' + version;
const emptyCourseProgress = version => ({ version, last: { day: 1, time: 0 }, days: {} });
const courseProgress = emptyCourseProgress(course.version);
const legacyCourseProgress = emptyCourseProgress(1);
let courseDay = 1;
let courseView = 'learn';
let courseStorageAvailable = true;

const validCourseDay = (day, length = courseSize) => Number.isInteger(day) && day > 0 && day <= length;
const validCourseTime = time => Number.isSafeInteger(time) && time >= 0;
const hasCourseProgress = snapshot => snapshot.last.time > 0 || Object.keys(snapshot.days).length > 0;
const completedCourseCount = snapshot => Object.values(snapshot.days).filter(day => day.best >= 0).length;
const activeLesson = () => dailyMode ? dailyLesson() : course.lessons[courseDay - 1];

function cleanCourseProgress(saved, version, counts) {
  const snapshot = emptyCourseProgress(version);
  if (saved?.version !== version) return snapshot;
  if (validCourseDay(saved.last?.day, counts.length) && validCourseTime(saved.last?.time)) {
    snapshot.last = { day: saved.last.day, time: saved.last.time };
  }
  counts.forEach((count, index) => {
    const day = index + 1;
    const entry = saved.days?.[day];
    if (!validCourseTime(entry?.time) || !Array.isArray(entry.choices)) return;
    const choices = Array.from({ length: count }, (_, i) => validPick(entry.choices[i]) ? entry.choices[i] : null);
    const graded = entry.graded === true && choices.every(validPick);
    const score = graded ? choices.filter(pick => pick === 0).length : -1;
    const best = Number.isInteger(entry.best) && entry.best >= 0 && entry.best <= count ? entry.best : -1;
    snapshot.days[day] = { choices, graded, best: Math.max(score, best), time: entry.time };
  });
  return snapshot;
}

function mergeCourseProgress(current, incoming) {
  if (incoming.last.time > current.last.time) current.last = incoming.last;
  for (const [day, entry] of Object.entries(incoming.days)) {
    const previous = current.days[day];
    const latest = !previous || entry.time > previous.time ? entry : previous;
    current.days[day] = { ...latest, best: Math.max(previous?.best ?? -1, entry.best) };
  }
}

function readStoredCourse(snapshot, counts) {
  try {
    const stored = parseRecords(localStorage.getItem(courseKey(snapshot.version)));
    mergeCourseProgress(snapshot, cleanCourseProgress(stored, snapshot.version, counts));
  } catch {
    courseStorageAvailable = false;
  }
  return snapshot;
}

function migratePreviousCourse(saved) {
  const lessons = olderCourses.get(saved?.version);
  const updated = emptyCourseProgress(course.version);
  if (!lessons) return updated;
  const old = cleanCourseProgress(saved, saved.version, lessons.map(lesson => lesson.quiz.length));
  updated.last = { ...old.last, day: lessons[old.last.day - 1].number };
  for (const [day, entry] of Object.entries(old.days)) {
    updated.days[lessons[Number(day) - 1].number] = entry;
  }
  return updated;
}

function readCourseProgress() {
  readStoredCourse(courseProgress, courseCounts);
  try {
    for (const version of olderCourses.keys()) {
      const raw = localStorage.getItem(courseKey(version));
      if (!raw || lastCourseSnapshots.get(version) === raw) continue;
      const migrated = migratePreviousCourse(parseRecords(raw));
      if (hasCourseProgress(migrated)) {
        mergeCourseProgress(courseProgress, migrated);
        storeCourseProgress(courseProgress);
      }
      if (courseStorageAvailable) lastCourseSnapshots.set(version, raw);
    }
  } catch {
    courseStorageAvailable = false;
  }
  return courseProgress;
}
const readLegacyCourseProgress = () => readStoredCourse(legacyCourseProgress, legacyCourseCounts);
const courseCompleted = () => completedCourseCount(readCourseProgress());

function storeCourseProgress(snapshot) {
  try {
    localStorage.setItem(courseKey(snapshot.version), JSON.stringify(snapshot));
    courseStorageAvailable = true;
  } catch {
    courseStorageAvailable = false;
  }
  byId('course-storage-warning').hidden = courseStorageAvailable;
}

function courseBackupData() {
  const current = readCourseProgress();
  const previous = readLegacyCourseProgress();
  return {
    ...(hasCourseProgress(current) ? { grammarCourse: current } : {}),
    ...(hasCourseProgress(previous) ? { previousGrammarCourse: previous } : {}),
  };
}

function restoreCourseProgress(saved, previous) {
  let restored = false;
  const active = olderCourses.has(saved?.version) ? migratePreviousCourse(saved) : cleanCourseProgress(saved, course.version, courseCounts);
  if (hasCourseProgress(active)) {
    mergeCourseProgress(readCourseProgress(), active);
    storeCourseProgress(courseProgress);
    restored = true;
  }
  const earlier = readLegacyCourseProgress();
  for (const prior of [saved, previous]) {
    const legacy = cleanCourseProgress(prior, 1, legacyCourseCounts);
    if (!hasCourseProgress(legacy)) continue;
    mergeCourseProgress(earlier, legacy);
    storeCourseProgress(earlier);
    restored = true;
  }
  if (restored && !byId('course-panel').hidden) renderCourse();
  return restored;
}

function lessonAnswer(lesson) {
  if (lesson.date) return dailyAnswer(lesson);
  return courseProgress.days[lesson.number] ||
    { choices: lesson.quiz.map(() => null), graded: false, best: -1, time: 0 };
}

function saveLesson(lesson, choices, graded) {
  if (lesson.date) { saveDailyAnswer(lesson, choices, graded); return; }
  const previous = lessonAnswer(lesson);
  const score = graded ? choices.filter(pick => pick === 0).length : -1;
  const time = Math.max(Date.now(), previous.time + 1);
  courseProgress.days[lesson.number] = { choices, graded, best: Math.max(score, previous.best), time };
  storeCourseProgress(courseProgress);
}

function courseChoiceOrder(day, index) {
  const order = [0, 1, 2, 3];
  let seed = Math.imul(day, 73856093) ^ Math.imul(index + 1, 19349663);
  for (let i = order.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    const j = (seed >>> 16) % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

function courseQuestionFeedback(question, order, picked, daily) {
  let sentence = '';
  if (question.task === 'sense') {
    sentence = '<p class="course-solution-ja">' + jp(question.prompt) + '</p><p class="hint">' + esc(question.translation) + '</p>';
  } else if (question.kind === 'form') {
    sentence = '<p class="course-solution-ja">' + jp(question.prompt.replace('（　）', question.options[0])) + '</p>';
    if (question.translation) sentence += '<p class="hint">' + esc(question.translation) + '</p>';
  } else if (question.kind === 'order') {
    sentence = '<p class="course-solution-ja">' + jp(question.solution) +
      '</p><p class="hint">' + esc(question.translation) + '</p>';
  }
  const wrongOptions = order.flatMap((choice, position) => {
    if (choice === 0) return [];
    const detail = question.kind === 'order' && question.wrong?.length!==3
      ? '완성 문장에서 ' + (question.sequence.indexOf(question.options[choice]) + 1) + '번째에 놓여요. ★는 ' +
        (question.star + 1) + '번째 조각이에요.'
      : question.wrong[choice - 1];
    const markup = daily ? wrongOptionMarkup(question.options[choice], detail) : rich(detail);
    return '<li><strong>' + (position + 1) + '번</strong><span>' + markup + '</span></li>';
  }).join('');
  return '<div class="feedback' + (picked === 0 ? '' : ' incorrect') + '">' +
    '<b>' + (picked === 0 ? '정답' : '오답') + ' · 정답 ' + (order.indexOf(0) + 1) + '번 ' +
    (question.task === 'sense' ? esc(question.options[0]) : jp(question.options[0])) + '</b>' + (question.focus ? '<p><strong>' + rich(question.focus) + '</strong> · ' + esc(question.gloss) + '</p>' : '') +
    sentence + '<p>' + rich(question.explanation) + '</p>' +
    '<details class="course-option-notes"><summary>나머지 보기 해설</summary><ul>' + wrongOptions + '</ul></details></div>';
}

function renderCourseQuestion(lesson, index, entry) {
  const question = lesson.quiz[index];
  const revised=lesson.date?null:amendedExamples[lesson.key+'#'+index];
  const editorialNote=!revised?'':'<div class="hint" style="border-left:3px solid #cf9338;padding:8px 12px">이전 문항에는 다른 해석도 가능합니다. 기존 단원 기록은 유지되며 아래 교재 문항으로 다시 확인할 수 있습니다.<details><summary>교재 v2.9.0 연습</summary><p>'+jp(revised.prompt)+'</p><p>'+[2,0,3,1].map(i=>jp(revised.options[i])).join('　/　')+'</p><details><summary>정답과 해설</summary>'+jp(revised.options[0])+' · '+esc(revised.explanation)+'</details></details></div>';
  const shuffleId = lesson.date ? lesson.number : (lesson.legacyNumber || previousLessons.length + (lesson.priorNumber || priorCourseLessons.length + lesson.number));
  const order = courseChoiceOrder(shuffleId, index);
  const picked = entry.choices[index];
  const heading = lesson.date ? ({form:'（　）に入る最もよいものを一つ選んでください。',order:'★に入る最もよいものを一つ選んでください。',text:'文章の（' + (index + 1) + '）に入る最もよいものを一つ選んでください。'})[question.kind]
    : question.task === 'sense' ? '밑줄 친 표현이 이 문장에서 나타내는 뜻을 고르세요.'
    : question.kind === 'order' ? '문장을 배열한 후 ★에 들어갈 조각을 고르세요.'
    : question.kind === 'text' ? '글 속 ' + (index + 1) + '번 빈칸을 채우세요.' : '문맥에 맞는 문형을 고르세요.';
  const hint = question.hint || (!lesson.date && question.kind === 'order' && ['N5', 'N4'].includes(lesson.level) ? question.translation : '');
  const revealed = entry.graded || ((lesson.extension || lesson.date >= '2026-12-03') && validPick(picked));
  const locked = entry.graded || (lesson.extension && validPick(picked));
  const stem = question.task === 'sense'
    ? '<span lang="ja">' + rich(question.marked[0]) + '<u>' + rich(question.marked[1]) + '</u>' + rich(question.marked[2]) + '</span>'
    : jp(question.prompt || '');
  const feedback = revealed ? courseQuestionFeedback(question, order, picked, Boolean(lesson.date)) : '';
  return editorialNote+'<fieldset class="course-question" data-course-row="' + index + '"><legend><span class="course-question-number">' +
    number(index + 1) + '.</span> ' + heading + '</legend>' +
    (hint ? '<p class="course-question-hint">' + esc(hint) + '</p>' : '') +
    (question.prompt ? '<p class="course-prompt">' + stem + '</p>' : '') +
    '<div class="options">' + order.map((choice, position) => {
      const result = revealed ? choice === 0 ? ' correct' : choice === picked ? ' incorrect' : '' : '';
      const suffix = result === ' correct' ? '<span class="course-choice-result">정답</span>'
        : result === ' incorrect' ? '<span class="course-choice-result">내 답</span>' : '';
      return '<label class="choice' + result + '"><input type="radio" name="course-q' + index +
        '" data-course-question="' + index + '" value="' + choice + '"' + checked(choice === picked) +
        (locked ? ' disabled' : '') + '><span class="choice-number">' + (position + 1) +
        '</span><span>' + (question.task === 'sense' ? esc(question.options[choice]) : jp(question.options[choice])) + '</span>' + suffix + '</label>';
    }).join('') + '</div>' + feedback + '</fieldset>';
}

function renderCoursePassage(lesson, passage, entry) {
  const rows = passage.indices;
  const filled = (showAnswers) => passage.prompt.replace(/〔([1-6])〕/g, (_, position) => {
    const local = rows[Number(position) - 1];
    return showAnswers ? lesson.quiz[local].options[0] : '（' + (local + 1) + '）';
  });
  return '<div class="course-reading"><div class="course-passage"><p>' + jp(filled(false)) + '</p></div>' +
    rows.map(i => renderCourseQuestion(lesson, i, entry)).join('') +
    ((entry.graded || ((lesson.extension || lesson.date >= '2026-12-03') && rows.every(i => validPick(entry.choices[i])))) ? '<details class="course-translation"><summary>완성 지문과 한국어 해석</summary><p>' +
      jp(filled(true)) + '</p><p>' + esc(passage.translation) + '</p></details>' : '') + '</div>';
}

function renderCoursePlan() {
  const active = activeLesson().level;
  const totals = new Map(course.units.map(unit => {
    const entries = course.lessons.slice(unit.start - 1, unit.end);
    return [unit.level, entries.filter(lesson => courseProgress.days[lesson.number]?.best >= 0).length];
  }));
  byId('course-levels').innerHTML = course.units.map(unit =>
    '<button type="button" data-course-level="' + unit.level + '" aria-pressed="' + (unit.level === active) +
    '"><strong>' + unit.level + '</strong><small>' + totals.get(unit.level) + ' / ' + (unit.end - unit.start + 1) +
    ' 완료</small></button>').join('');
  const unit = course.units.find(unit => unit.level === active);
  const chapterCount = unit.end - unit.start + 1;
  byId('course-plan-title').textContent = active + ' 단원 목차 · ' + chapterCount + '단원';
  byId('course-level-scope').textContent = active + ' 전체 ' + chapterCount + '단원 · 문형 해설 ' + unit.pointCount + '항목';
  const firstExtra = course.lessons[unit.extensionStart - 1];
  byId('course-extension').textContent = active + ' 확장 단원 열기 · ' + firstExtra.chapter + '–' + chapterCount + '단원';
  byId('course-units').innerHTML = course.lessons.slice(unit.start - 1, unit.end).map(lesson => {
    const record = courseProgress.days[lesson.number];
    return '<button type="button" data-course-day="' + lesson.number + '"' +
      (lesson.number === courseDay ? ' aria-current="step"' : '') + '><span class="course-day-number">' +
      number(lesson.chapter) + '</span><span>' + esc(lesson.title) + '</span>' +
      (record?.best >= 0 ? '<small>' + record.best + '/' + lesson.quiz.length + '</small>' : '') + '</button>';
  }).join('');
  filterCourseOutline();
}

function filterCourseOutline() {
  const query = byId('course-find').value.trim().normalize('NFKC').toLocaleLowerCase();
  const plan = byId('course-units');
  let count = 0;
  for (const button of plan.querySelectorAll('[data-course-day]')) {
    const lesson = course.lessons[Number(button.dataset.courseDay) - 1];
    const words = [lesson.title, ...lesson.points.flatMap(point => [point.form.replace(/《[^》]*》/g, ''), point.gloss || ''])];
    const hit = /^\d+$/.test(query) ? lesson.chapter === Number(query)
      : words.some(word => word.normalize('NFKC').toLocaleLowerCase().includes(query));
    button.hidden = !hit;
    if (hit) count++;
  }
  byId('course-no-match').hidden = count > 0;
}

function renderCourseNotes(lesson) {
  return '<section class="course-block"><h4>핵심 문형</h4><div class="course-patterns">' +
    lesson.points.map((point,i) => '<article class="course-pattern"><h5>' + rich(point.form) +
      (point.gloss ? ' <span class="course-gloss">' + esc(point.gloss) + '</span>' : '') + '</h5><p class="course-rule"><strong>접속</strong> ' + esc(point.rule) +
      '</p><p>' + rich(point.usage) + '</p><div class="course-example"><p lang="ja">' + rich(point.example) +
      '</p><p>' + esc(point.translation) + '</p></div><button type="button" data-v26-course-point="'+i+'">표현집 검색</button></article>').join('') +
    '</div><p class="course-tip"><strong>헷갈리는 문형 구별</strong>' + rich(lesson.contrast) + '</p>' +
    '<div class="course-grade-row"><button type="button" class="primary" data-course-view="practice">' +
    '연습문제 풀기</button></div></section>';
}

function renderCourseQuiz(lesson, entry) {
  const right = entry.choices.filter(value => value === 0).length;
  const groups = lesson.date ? dgSections : course.sections;
  const stats = groups.map(({ kind, label, count }) => {
    const subtotal = lesson.quiz.filter((question, index) => question.kind === kind && entry.choices[index] === 0).length;
    return label + ' ' + subtotal + '/' + count;
  }).join(' · ');
  const summary = entry.graded ? '<div class="course-score" id="course-result" tabindex="-1"><p class="course-result">' +
    '정답 <strong>' + right + ' / ' + lesson.quiz.length + '</strong> · 최고 ' + entry.best + '문항</p><small>' +
    stats + '</small><label class="course-wrong-toggle"><input type="checkbox" data-course-wrong-only' +
    (right === lesson.quiz.length ? ' disabled' : '') + '> 오답만 보기</label></div>' : '';
  const sections = groups.map(({ kind, label, count }) => {
    const questions = kind === 'text'
      ? lesson.passages.map(passage => renderCoursePassage(lesson, passage, entry)).join('')
      : lesson.quiz.map((question, index) => question.kind === kind ? renderCourseQuestion(lesson, index, entry) : '').join('');
    return '<section class="course-section" id="course-group-' + kind + '"><h5>' + esc(label) +
      ' <span>' + count + '문항</span></h5>' + questions + '</section>';
  }).join('');
  const jumps = groups.map(({ kind, label }) =>
    '<a href="#course-group-' + kind + '">' + esc(label) + '</a>').join(' ') +
    ' <a href="#course-grade-row">' + (entry.graded ? '다시 풀기' : '채점') + '</a>';
  const action = entry.graded ? '<button type="button" data-course-again>다시 풀기</button>'
    : '<p id="course-answer-count" class="hint" aria-live="polite"></p><button id="course-grade" class="primary" type="submit">채점하기</button>';
  return '<form id="course-quiz" class="course-block" aria-labelledby="course-quiz-title"><h4 id="course-quiz-title" tabindex="-1">' +
    '연습문제 <span>' + lesson.quiz.length + '문항</span></h4>' + (lesson.extension ? '<p class="hint">보기를 고르면 첫 답이 저장되고 정답과 해설이 표시됩니다. 20문항에 모두 답한 뒤 채점하면 단원 점수가 기록됩니다.</p>' : '') +
    '<nav class="course-jumps" aria-label="문제 유형 이동">' +
    jumps + '</nav>' + summary + sections + '<div id="course-grade-row" class="course-grade-row">' + action + '</div></form>';
}

function renderCourseLesson() {
  if (dailyMode) { renderDailyLesson(); return; }
  const lesson = activeLesson();
  const entry = lessonAnswer(lesson);
  byId('course-lesson').innerHTML =
    '<header class="course-lesson-head"><p>' + lesson.level + ' · ' + lesson.chapter +
    '단원' + (lesson.extension ? ' · 확장' : '') + '</p><h3 id="course-lesson-title" tabindex="-1">' + esc(lesson.title) + '</h3><p>' + esc(lesson.goal) + '</p>' +
    '<div class="course-view-switch" role="group" aria-label="단원 보기">' +
    '<button type="button" data-course-view="learn" aria-pressed="' + (courseView === 'learn') + '">문형 해설</button>' +
    '<button type="button" data-course-view="practice" aria-pressed="' + (courseView === 'practice') +
    '">연습문제 ' + lesson.quiz.length + '문항</button></div></header>' +
    v26GrammarPanel(lesson,entry) + (courseView === 'learn' ? renderCourseNotes(lesson) : renderCourseQuiz(lesson, entry)) +
    '<nav class="course-paging" aria-label="단원 이동">' +
    (courseDay > 1 ? '<button type="button" data-course-day="' + (courseDay - 1) + '">이전 단원</button>' : '') +
    (courseDay < courseSize ? '<button type="button" data-course-day="' + (courseDay + 1) + '">다음 단원</button>' :
      '<button type="button" data-course-to-daily>N1 일일 문법·독해</button>') + '</nav>';
  updateCourseQuiz(lesson, entry);
}

function updateCourseQuiz(lesson, entry) {
  if (lesson.date) renderDailyCounts();
  const button = byId('course-grade');
  if (!button) return;
  const answered = entry.choices.filter(validPick).length;
  byId('course-answer-count').textContent = answered + ' / ' + lesson.quiz.length + ' 응답 · 모두 풀고 채점하세요.';
  button.disabled = answered < lesson.quiz.length;
}

function renderCourse() {
  if (dailyMode) { renderDailyFrame(); return; }
  const completed = courseCompleted();
  byId('course-total').textContent = completed + ' / ' + courseSize + '단원';
  byId('course-progress').max = courseSize;
  byId('course-progress').value = completed;
  byId('course-storage-warning').hidden = courseStorageAvailable;
  renderCoursePlan();
  renderCourseLesson();
}

function showGrammarCourse(show, focus = true, daily = false) {
  dailyMode = show && daily;
  if (!dailyMode) dgTicket++;
  updateGrammarMode();
  const panel = byId('course-panel');
  panel.hidden = !show; revBanner();
  byId('daily-classroom').hidden = show;
  byId('course-open').hidden = show;
  byId('course-exit').hidden = !show;
  document.querySelectorAll('[data-daily-action]').forEach(action => { action.hidden = show; });
  byId('study-skip').href = show ? '#course-title' : '#study-main';
  if (show && !dailyMode) {
    byId('course-find').value = '';
    courseDay = readCourseProgress().last.day;
    courseView = lessonAnswer(activeLesson()).choices.some(validPick) ? 'practice' : 'learn';
    renderCourse();
  }
  if (dailyMode) renderDailyFrame();
  if (focus) {
    scrollTop();
    byId(show ? 'course-title' : 'course-open').focus({ preventScroll: true });
  }
}

function selectCourseLesson(day) {
  if (!validCourseDay(day)) return;
  readCourseProgress();
  courseDay = day;
  courseView = 'learn';
  courseProgress.last = { day, time: Math.max(Date.now(), courseProgress.last.time + 1) };
  storeCourseProgress(courseProgress);
  renderCourse();
  const plan = byId('course-plan');
  if (matchMedia('(max-width: 880px)').matches) plan.open = false;
  byId('course-lesson-title').focus();
}

function selectCourseLevel(level) {
  const unit = course.units.find(item => item.level === level);
  if (!unit) return;
  byId('course-find').value = '';
  readCourseProgress();
  const chapters = course.lessons.slice(unit.start - 1, unit.end);
  const next = chapters.find(lesson => !(courseProgress.days[lesson.number]?.best >= 0));
  selectCourseLesson(activeLesson().level === level ? courseDay : (next?.number ?? unit.start));
}

function setCourseWrongFilter(panel, entry, onlyWrong) {
  panel.querySelectorAll('[data-course-row]').forEach(row => {
    row.hidden = onlyWrong && entry.choices[Number(row.dataset.courseRow)] === 0;
  });
  panel.querySelectorAll('.course-reading').forEach(group => {
    group.hidden = onlyWrong && !group.querySelector('[data-course-row]:not([hidden])');
  });
  panel.querySelectorAll('.course-section').forEach(group => {
    group.hidden = onlyWrong && !group.querySelector('[data-course-row]:not([hidden])');
  });
}

function bindGrammarCourse() {
  const panel = byId('course-panel');
  if (matchMedia('(max-width: 880px)').matches) byId('course-plan').open = false;
  byId('course-find').addEventListener('input', filterCourseOutline);
  byId('course-open').addEventListener('click', () => showGrammarCourse(true));
  byId('course-exit').addEventListener('click', () => {
    if (['#course-panel', '#daily-grammar'].includes(location.hash)) {
      history.replaceState(null, '', location.href.split('#')[0]);
    }
    showGrammarCourse(false);
  });
  byId('records-course').addEventListener('click', () => {
    records.close();
    showGrammarCourse(true);
  });
  panel.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if(button.hasAttribute('data-v26-course-point')){const p=activeLesson().points[Number(button.dataset.v26CoursePoint)];if(p)v25ExpressionSearch(p.form);return;}
    if (button.hasAttribute('data-course-extension')) {
      const unit = course.units.find(item => item.level === activeLesson().level);
      const extension = course.lessons.slice(unit.extensionStart - 1, unit.end);
      const next = extension.find(item => !(courseProgress.days[item.number]?.best >= 0)) || extension[0];
      byId('course-find').value = '';
      selectCourseLesson(next.number);
    } else if (button.dataset.courseLevel) {
      selectCourseLevel(button.dataset.courseLevel);
    } else if (button.dataset.courseDay) {
      if (!button.closest('#course-units')) byId('course-find').value = '';
      selectCourseLesson(Number(button.dataset.courseDay));
    } else if (button.dataset.courseView) {
      courseView = button.dataset.courseView;
      readCourseProgress();
      renderCourseLesson();
      byId(courseView === 'practice' ? 'course-quiz-title' : 'course-lesson-title').focus();
    } else if (button.hasAttribute('data-course-again')) {
      readCourseProgress();
      const lesson = activeLesson();
      saveLesson(lesson, lesson.quiz.map(() => null), false);
      renderCourseLesson();
      byId('course-quiz-title').focus();
    } else if (button.hasAttribute('data-course-to-daily')) {
      showGrammarCourse(false, false);
      byId('levels').querySelector('[data-level="N1"]').click();
      document.querySelector('[data-view="core"]').click();
      byId('study-main').focus({ preventScroll: true });
    }
  });
  panel.addEventListener('change', event => {
    const input = event.target;
    const lesson = activeLesson();
    if (input.matches('[data-course-wrong-only]')) {
      setCourseWrongFilter(panel, lessonAnswer(lesson), input.checked);
      return;
    }
    if (!input.matches('[data-course-question]')) return;
    readCourseProgress();
    const entry = lessonAnswer(lesson);
    if (entry.graded || (lesson.extension && validPick(entry.choices[Number(input.dataset.courseQuestion)]))) {
      renderCourse();
      return;
    }
    const choices = [...entry.choices];
    choices[Number(input.dataset.courseQuestion)] = Number(input.value);
    saveLesson(lesson, choices, false);
    const updated = lessonAnswer(lesson);
    if (lesson.extension || lesson.date >= '2026-12-03') {
      const index = Number(input.dataset.courseQuestion);
      const passage = lesson.passages.find(p => p.indices.includes(index));
      if (passage) input.closest('.course-reading').outerHTML = renderCoursePassage(lesson, passage, updated);
      else input.closest('[data-course-row]').outerHTML = renderCourseQuestion(lesson, index, updated);
      const row = panel.querySelector('[data-course-row="'+index+'"]');
      if (lesson.extension && row) {
        row.tabIndex = -1;
        row.focus({preventScroll:true});
      } else {
        row?.querySelector(':checked')?.focus({preventScroll:true});
      }
    }
    panel.querySelectorAll('input[data-course-question]').forEach(radio => {
      radio.checked = updated.choices[Number(radio.dataset.courseQuestion)] === Number(radio.value);
    });
    updateCourseQuiz(lesson, updated);
  });
  panel.addEventListener('submit', event => {
    event.preventDefault();
    readCourseProgress();
    const lesson = activeLesson();
    const entry = lessonAnswer(lesson);
    if (!entry.choices.every(validPick)) return;
    saveLesson(lesson, entry.choices, true);
    renderCourse();
    byId('course-result').focus();
  });
}

// Each dated supplement is stored alongside imported editions, with a separate key and progress per day.
const dgLevels = ['N5','N4','N3','N2','N1'];
const dgSections = [{kind:'form',label:'문형 선택',count:18},{kind:'order',label:'문장 배열',count:6},{kind:'text',label:'글의 문법',count:6}];
const grammarDates = await readStudyFile('assets/daily-grammar/dates.json');
check(Array.isArray(grammarDates) && grammarDates.length && grammarDates.every(validDate), '데일리 문법 날짜를 확인해 주세요.');
const latestGrammarDate = [...grammarDates].sort().at(-1);
const dgFeed = {online:true, dates:grammarDates, latest:await readStudyFile('assets/daily-grammar/' + latestGrammarDate + '.json')};
const dgDates = new Set(dgFeed.dates);
const dgWebDates = new Set(dgFeed.online ? dgFeed.dates : []);
const dgHistory = new Map();
const dgCounts = dgLevels.map(() => 30);
let dgPack = validateDailyPack(dgFeed.latest, dgFeed.latest.date);
let dgDay = dgPack.date;
let dgLevel = 'N5';
let dgView = 'practice';
let dgTicket = 0;
let dailyMode = false;
const dgProgressKey = day => (day.endsWith('@r4')?'jlpt-daily-grammar-r4-progress:':day.endsWith('@r2')?'jlpt-daily-grammar-r2-progress:':'jlpt-daily-grammar-progress:') + day.slice(0,10);

function validateDailyPack(pack, day) {
  const label = '데일리 문법 원고의 날짜·문형·선지를 확인하세요.';
  check(validDate(day) && pack?.date === day && pack.format === 'jlpt-daily-grammar-1' &&
    Array.isArray(pack.levels) && pack.levels.length === 5, label);
  pack.levels.forEach((unit, idx) => {
    check(unit?.level === dgLevels[idx] && Array.isArray(unit.quiz) && unit.quiz.length === 30 &&
      Array.isArray(unit.passages) && [1,3].includes(unit.passages.length), label);
    const focuses = new Set();
    unit.quiz.forEach((q, i) => {
      const kind = i < 18 ? 'form' : i < 24 ? 'order' : 'text';
      check(q?.kind === kind && Array.isArray(q.options) && q.options.length === 4, label);
      for (const field of ['focus','gloss','explanation']) stringField(q[field], label, 2500);
      q.options.forEach(option => stringField(option, label, 550));
      check(new Set(q.options.map(unRuby)).size === 4 && !focuses.has(q.focus), label);
      focuses.add(q.focus);
      if (kind !== 'text') {
        stringField(q.prompt,label,3500);
        stringField(q.translation,label,3500);
      }
      if (kind === 'order') {
        check(Number.isInteger(q.star) && q.star >= 0 && q.star < 4 && Array.isArray(q.sequence) &&
          q.sequence.length === 4 && q.sequence[q.star] === q.options[0] && new Set(q.sequence).size === 4 &&
          q.options.every(x => q.sequence.includes(x)), label);
        stringField(q.solution,label,3500);
        const gap = [0,1,2,3].map(pos => pos === q.star ? '★' : '＿＿').join(' ');
        check(q.prompt.includes(gap) && q.prompt.replace(gap, q.sequence.join('')) === q.solution, label);
      } else {
        check(Array.isArray(q.wrong) && q.wrong.length === 3, label);
        q.wrong.forEach(reason => stringField(reason,label,2500));
        if (kind === 'form') check(q.prompt.split('（　）').length === 2, label);
      }
    });
    unit.passages.forEach((p, i) => {
      check(Array.isArray(p?.indices) && p.indices.length===6/unit.passages.length && p.indices.every((n,j)=>n===24+i*2+j), label);
      stringField(p.prompt,label,6000);
      stringField(p.translation,label,6000);
      check((p.prompt.match(/〔[1-6]〕/g) || []).join('') === (p.indices.length===6?'〔1〕〔2〕〔3〕〔4〕〔5〕〔6〕':'〔1〕〔2〕'),label);
    });
  });
  return pack;
}

const cleanDailyProgress = snapshot => cleanCourseProgress(snapshot, 1, dgCounts);
function baseDaily(day) {
  let state = dgHistory.get(day);
  if (!state) { state = emptyCourseProgress(1); dgHistory.set(day, state); }
  try { mergeCourseProgress(state, cleanDailyProgress(parseRecords(localStorage.getItem(dgProgressKey(day))))); }
  catch { courseStorageAvailable = false; }
  return state;
}
function persistBase(day, state) {
  dgHistory.set(day,state);
  try { localStorage.setItem(dgProgressKey(day),JSON.stringify(state)); }
  catch { courseStorageAvailable = false; }
  byId('course-storage-warning').hidden = courseStorageAvailable && editionStorageAvailable;
}
function restoreDailyProgress(day, incoming) {
  const state = baseDaily(day);
  mergeCourseProgress(state,incoming);
  persistBase(day,state);
}
function dailyLesson() {
  const index = dgLevels.indexOf(dgLevel);
  return {...dgPack.levels[index], date:dgPack.date, slot:index+1, number:Number(dgPack.date.replaceAll('-',''))*5+index};
}
function dailyAnswer(lesson) {
  return dailyProgress(lesson.date).days[lesson.slot] ||
    {choices:Array(30).fill(null),graded:false,best:-1,time:0};
}
function saveDailyAnswer(lesson, choices, graded) {
  const state = dailyProgress(lesson.date);
  const old = dailyAnswer(lesson);
  state.days[lesson.slot] = {choices,graded,best:Math.max(old.best,graded ? choices.filter(x => x===0).length : -1),
    time:Math.max(Date.now(),old.time+1)};
  persistDaily(lesson.date,state);
}
function dailyIdentity(pack) {
  return JSON.stringify(pack.levels.map(l => [l.passages.map(p => p.prompt),l.quiz.map(q =>
    [q.kind,q.focus,q.prompt||'',q.options,q.sequence||[]])]));
}
async function checkDailyReplacement(pack) {
  if (!hasCourseProgress(baseDaily(pack.date))) return;
  const old = await loadGrammarPack(pack.date) || (pack.date === dgFeed.latest.date ? dgFeed.latest : null);
  check(!old || dailyIdentity(old) === dailyIdentity(pack),
    pack.date + ' 데일리 문법에 풀이 기록이 있어 문제나 보기 순서가 다른 원고를 등록할 수 없습니다.');
}

function updateGrammarMode() {
  byId('course-title').textContent = dailyMode ? '데일리 문법 150' : 'JLPT 단계별 문법';
  byId('course-description').textContent = dailyMode
    ? '날짜와 급수를 골라 문법 30개를 연습하세요. 채점하면 정답 근거와 보기별 해설을 확인할 수 있습니다.'
    : '단원별 문법은 날짜와 관계없이 이어서 공부하는 고정 과정입니다. 급수를 고른 뒤, 31단원부터 추가된 문형을 학습할 수 있습니다.';
  byId('course-total-label').textContent = dailyMode ? '응답' : '학습 완료';
  byId('course-progress').setAttribute('aria-label',dailyMode ? '이 날짜의 데일리 문법 응답 수' : '완료한 문법 단원 수');
  byId('course-plan').hidden = dailyMode;
  byId('course-guide').hidden = dailyMode;
  byId('course-panel').querySelector('.course-columns').classList.toggle('daily-mode',dailyMode);
  byId('dg-date-wrap').hidden = !dailyMode;
  byId('dg-mode-daily').setAttribute('aria-pressed',String(dailyMode));
  byId('dg-mode-units').setAttribute('aria-pressed',String(!dailyMode));
  if (!dailyMode) dailyStatus('');
}
function dailyStatus(msg) {
  const box = byId('dg-status');
  box.hidden = !msg;
  box.textContent = msg;
}
function renderDailyCounts() {
  const state = dailyProgress(dgDay);
  let count = 0;
  byId('course-levels').innerHTML = dgLevels.map((level,index) => {
    const record = state.days[index+1];
    const answered = record?.choices.filter(validPick).length || 0;
    count += answered;
    return '<button type="button" data-dg-level="'+level+'" aria-pressed="'+(level===dgLevel)+'"><strong>'+level+
      '</strong><small>'+ (record?.graded ? '정답 '+record.choices.filter(x=>x===0).length : '응답 '+answered)+'/30</small></button>';
  }).join('');
  byId('course-total').textContent = count + ' / 150문항';
  byId('course-progress').max = 150;
  byId('course-progress').value = count;
}
function renderDailyNotes(lesson) {
  const items = lesson.quiz.map((q,index) => {
    let example, translation = q.translation;
    if(q.kind === 'order') example=q.solution;
    else if(q.kind === 'form') example=q.prompt.replace('（　）',q.options[0]);
    else {
      const passage=lesson.passages.find(p=>p.indices.includes(index));
      example=passage.prompt.replace(/〔([1-6])〕/g,(_,n)=>lesson.quiz[passage.indices[Number(n)-1]].options[0]);
      translation=passage.translation;
    }
    return '<li><strong>'+rich(q.focus)+'</strong> · '+esc(q.gloss)+'<p>'+jp(example)+'</p><p class="hint">'+
      esc(translation)+'</p><p>'+rich(q.explanation)+'</p></li>';
  }).join('');
  return '<section class="course-block"><h4>오늘의 문형 정리</h4><ol class="dg-notes">'+items+'</ol></section>';
}
function renderDailyLesson() {
  const l=dailyLesson(), e=dailyAnswer(l);
  byId('course-lesson').innerHTML='<header class="course-lesson-head"><p>'+esc(displayDate(dgDay))+'</p>'+
    '<h3 id="course-lesson-title" tabindex="-1">'+dgLevel+' 데일리 문법</h3><div class="course-view-switch" role="group" aria-label="데일리 문법 보기">'+
    '<button type="button" data-dg-view="practice" aria-pressed="'+(dgView==='practice')+'">문제 풀기 30문항</button>'+
    '<button type="button" data-dg-view="notes" aria-pressed="'+(dgView==='notes')+'">문형 정리 30개</button></div></header>'+
    (dgView==='practice' ? renderCourseQuiz(l,e) : renderDailyNotes(l));
  updateCourseQuiz(l,e);
}
function renderDailyFrame() { revBanner();
  const ordered=[...dgDates].sort().reverse();
  byId('dg-date').innerHTML=ordered.map(d=>'<option value="'+d+'"'+(d===dgDay?' selected':'')+'>'+esc(displayDate(d))+'</option>').join('');
  byId('course-storage-warning').hidden=courseStorageAvailable && editionStorageAvailable;
  renderDailyLesson();
}
async function openDaily(requestedDay = null, refresh = false) {
  const wasOpen = dailyMode;
  showGrammarCourse(true,!wasOpen,true);
  const ticket=++dgTicket;
  dailyStatus('문법 회차를 확인하고 있습니다.');
  let warning='';
  try {
    for(const day of await storedGrammarDates()) if(validDate(day)) dgDates.add(day);
    if (dgFeed.online && refresh) {
      try {
        const response=await fetch('./assets/daily-grammar/dates.json',{cache:'no-cache'});
        if(!response.ok) throw new Error();
        const dates=await response.json();
        if(!Array.isArray(dates)||!dates.every(validDate)) throw new Error();
        for(const day of dates) { dgDates.add(day); dgWebDates.add(day); }
      } catch { warning='새 회차 목록을 확인할 수 없어 저장된 날짜를 표시합니다.'; }
    }
    if(ticket!==dgTicket) return;
    const day=requestedDay || [...dgDates].sort().at(-1);
    check(validDate(day) && dgDates.has(day),'등록된 날짜를 선택하세요.');
    if(useNew(day)){
      dgPack=validateDailyPack(activeRev(day).pack,day);dgDay=day;dgView='practice';
      renderDailyFrame();dailyStatus('개정 문법 · R2와 R3의 문법 진도는 함께 저장됩니다.');return;
    }
    const stored = await loadGrammarPack(day);
    let pack = stored || (day === dgFeed.latest.date ? dgFeed.latest : dgFeed.archive?.[day]);
    if (dgWebDates.has(day)) {
      try {
        const response = await fetch('./assets/daily-grammar/'+day+'.json',{cache:'no-cache'});
        check(response.ok,day+' 문법 원고를 가져올 수 없습니다.');
        const published = validateDailyPack(await response.json(),day);
        await checkDailyReplacement(published);
        pack = published;
      } catch (error) {
        if (!pack) throw error;
        warning = '저장된 회차를 열었습니다. ' + (error.message || '새 원고를 확인할 수 없습니다.');
      }
    }
    check(pack,'해당 날짜의 데일리 ZIP을 회차 추가에서 등록하세요.');
    if (!stored || JSON.stringify(stored) !== JSON.stringify(pack)) await putEditions([], [pack]);
    if(ticket!==dgTicket) return;
    dgPack=pack; dgDay=day; dgView='practice';
    renderDailyFrame(); dailyStatus(warning);
  } catch(error) {
    if(ticket!==dgTicket) return;
    renderDailyFrame(); dailyStatus(error.message || '회차를 읽을 수 없습니다. 잠시 후 다시 선택하세요.');
  }
}
function bindDailyGrammar() {
  try { const saved=localStorage.getItem('jlpt-daily-grammar-level'); if(dgLevels.includes(saved)) dgLevel=saved; } catch {}
  byId('dg-open').addEventListener('click', () => openDaily(dgDates.has(study.date) ? study.date : null, true));
  byId('dg-mode-daily').addEventListener('click',()=>openDaily(null,true));
  byId('dg-mode-units').addEventListener('click',()=>showGrammarCourse(true));
  byId('records-dg').addEventListener('click',()=>{records.close();openDaily(null,true);});
  byId('dg-date').addEventListener('change',event=>openDaily(event.target.value));
  byId('course-panel').addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!dailyMode || !button) return;
    if(dgLevels.includes(button.dataset.dgLevel)) {
      dgLevel=button.dataset.dgLevel; dgView='practice';
      try { localStorage.setItem('jlpt-daily-grammar-level',dgLevel); } catch {}
    } else if(['notes','practice'].includes(button.dataset.dgView)) dgView=button.dataset.dgView;
    else return;
    renderDailyLesson();
    byId('course-lesson-title').focus({preventScroll:true});
  });
}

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
  const dailyPack = raw.dailyGrammar == null ? null : validateDailyPack(raw.dailyGrammar, editionStudy.date);
  return { date: editionStudy.date, study: editionStudy, files, sourceName: file.name, importedRecord: cleanRecords(oldRecord, editionStudy), dailyPack };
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
  const grammarDays = header.dailyGrammarDates ?? [];
  check(Array.isArray(grammarDays) && grammarDays.length <= 4000 && grammarDays.every(validDate) &&
    new Set(grammarDays).size === grammarDays.length, '데일리 문법 백업 날짜가 올바르지 않습니다.');
  const dailyItems = [];
  for (const day of grammarDays) {
    const item = parseJson(await zipEntryText(zip.file('daily-grammar/' + day + '.json'), 2 * 1024 * 1024), '데일리 문법 백업을 읽을 수 없습니다.');
    dailyItems.push({pack:validateDailyPack(item.pack, day), progress:cleanDailyProgress(item.progress)});
  }
  const extra=zip.file('dec-r2.json')?parseJson(await zipEntryText(zip.file('dec-r2.json'),3*1024*1024),'개정 백업을 읽을 수 없습니다.'):[]; 
  if(zip.file('dec-r3.json'))extra.push(...parseJson(await zipEntryText(zip.file('dec-r3.json'),3*1024*1024),'개정 기록 오류'));
  if(zip.file('dec-r4.json'))extra.push(...parseJson(await zipEntryText(zip.file('dec-r4.json'),3*1024*1024),'개정 기록 오류'));
  const bookLog=zip.file('textbook-210.json')?parseJson(await zipEntryText(zip.file('textbook-210.json'),256*1024),'교재 기록 오류'):{};
  check(Array.isArray(extra)&&extra.length<=9 && extra.every(e=>revisions.has(e?.date)&&['v1.3.1','v1.3.2','v1.4.0'].includes(e.version)),'개정판의 날짜 또는 버전을 확인하세요.');
  const v24Extra=zip.file('v24-records.json')?parseJson(await zipEntryText(zip.file('v24-records.json'),5*1024*1024),'V2.4 백업 오류'):null;
  if(v24Extra)check(v24Extra.format==='jlpt-v24-supplement'&&v24Extra.version===1&&v24Extra.hash===V24_HASH&&special24,'V2.4 원고 식별자 불일치 또는 R2 로드 실패');
  const v25BridgeExtra=zip.file('v25-bridge.json')?parseJson(await zipEntryText(zip.file('v25-bridge.json'),8*1024*1024),'V2.5 Anki 백업 오류'):null;
  if(v25BridgeExtra)check(v25BridgeExtra.format==='jlpt-v25-bridge-backup'&&v25BridgeExtra.version===1&&object(v25BridgeExtra.entries),'V2.5 Anki 백업 식별자 불일치');
  return { entries, dailyItems, extra, bookLog, grammarCourse: header.grammarCourse, previousGrammarCourse: header.previousGrammarCourse,v24Extra,v25BridgeExtra };
}
async function readFile(file) {
  if (/\.html?$/i.test(file.name)) {
    check(file.size <= MAX_EDITION_BYTES, 'HTML 파일이 너무 큽니다.');
    return { entries: [editionFromHtml(await file.text(), file, false)] };
  }
  check(/\.zip$/i.test(file.name), 'ZIP 또는 HTML 파일을 선택해 주세요.');
  check(file.size <= MAX_BACKUP_BYTES, 'ZIP 파일이 너무 큽니다.');
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  if (zip.file(BACKUP_INDEX)) return entriesFromBackup(zip);
  check(file.size <= MAX_EDITION_BYTES, '회차 ZIP이 너무 큽니다.');
  return { entries: [editionFromHtml(await zipEntryText(packedHtml(zip)), file, true)] };
}
async function receiveEntries(entries, dailyItems = [],extra=[]) {
  const specialImportedDates=[];
  entries=entries.filter(entry=>{
    if(entry.date===V24_DAY&&/R2/i.test(entry.study.releaseSuffix||'')){check(special24&&compatibleStudy(special24.study,entry.study),'12월 24일 R2 원고 불일치');if(entry.importedRecord)writeBase(V24_DAY+'@r2',cleanRecords(mergeRecords(v24RecordR2(),entry.importedRecord),special24.study));specialImportedDates.push(V24_DAY);return false;}

    const r=entry.study.version==='v1.3.1'?interim.get(entry.date):entry.study.version==='v1.3.2'?third.get(entry.date):revisions.get(entry.date);
    if(!r||entry.study.version!==r.study.version)return true;
    check(compatibleStudy(r.study,entry.study),'개정판과 문항 구성이 다릅니다.');
    extra.push({date:entry.date,version:r.study.version,records:entry.importedRecord});return false;
  });
  const updated = [];
  const imported = [];
  for (const entry of entries) {
    const { importedRecord, dailyPack, ...edition } = entry;
    if (dailyPack) dailyItems.push({pack:dailyPack});
    const previous = await getEdition(edition.date);
    const history = readBase(edition.date);
    if (previous) {
      const answers = Object.keys(history.answers);
      const marks = Object.keys(history.marks);
      check(!(answers.length || marks.length || Object.keys(history.retries).length || Object.keys(history.exams).length) || compatibleStudy(previous.study, edition.study),
        edition.date + ' 회차의 문제나 보기 순서가 기존 기록과 다릅니다. 다른 날짜로 만든 회차를 선택해 주세요.');
      const same = JSON.stringify(previous.study) === JSON.stringify(edition.study);
      if (same) {
        edition.files = { ...previous.files, ...edition.files };
        edition.publishedHash = previous.publishedHash;
        edition.sourceName ||= previous.sourceName;
      }
    }
    updated.push(edition);
    imported.push({ date: edition.date, study: edition.study, record: importedRecord });
  }
  for (const item of dailyItems) await checkDailyReplacement(item.pack);
  await putEditions(updated, dailyItems.map(item => item.pack));
  for (const item of dailyItems) {
    dgDates.add(item.pack.date);
    if (item.progress) restoreDailyProgress(item.pack.date, item.progress);
  }
  for (const entry of imported) {
    const merged = cleanRecords(mergeRecords(readBase(entry.date), entry.record), entry.study);
    if (Object.values(merged).some(field => Object.keys(field).length)) writeBase(entry.date, merged);
  }
  for(const e of extra){
    const second=e.version==='v1.3.1',id=e.date+(second?'@r2':e.version==='v1.4.0'?'@r4':'@r3');
    if(e.records)writeBase(id,cleanRecords(mergeRecords(readBase(id),e.records),(second?interim:e.version==='v1.4.0'?revisions:third).get(e.date).study));
    if(e.progress)restoreDailyProgress(e.date+(e.version==='v1.4.0'?'@r4':'@r2'),cleanDailyProgress(e.progress));
  }
  preferHistory();
  for (const entry of updated) catalog.set(entry.date, dateSummary(entry));
  return [...new Set([...updated,...extra].map(entry=>entry.date).concat(specialImportedDates))];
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
      const { entries, dailyItems = [], extra=[], bookLog, grammarCourse, previousGrammarCourse,v24Extra,v25BridgeExtra } = await readFile(file);
      const perform = async () => {
        const dates = await receiveEntries(entries, dailyItems, extra);if(bookLog){bookSave(bookLog);if(bkBox.open)drawBook()}
        await v24Restore(v24Extra);
        await v25Restore(v25BridgeExtra);
        return { dates, restoredCourse: restoreCourseProgress(grammarCourse, previousGrammarCourse) };
      };
      const { dates, restoredCourse } = navigator.locks
        ? await navigator.locks.request('jlpt-daily-import', perform) : await perform();
      recent = dates.sort().at(-1);
      row.textContent = file.name + ' · ' + dates.length + '개 회차 등록' + (restoredCourse ? ' · 문법 진도 복원' : '') +
        (dailyItems.length ? ' · 데일리 문법 ' + dailyItems.length + '회차' : '');
    } catch (error) {
      row.className = 'error';
      row.textContent = file.name + ' · ' + (error.message || '파일을 읽지 못했습니다.');
    }
  }
  if (recent) await selectEdition(recent);
  if (recent && dailyMode && !byId('course-panel').hidden) await openDaily(dgDates.has(recent) ? recent : dgDay);
  showStorageStatus();
  byId('edition-files').disabled = false;
  adding = false;
}
function v24BackupData(){
 const meta={};
 try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k?.startsWith(v24MetaPrefix))meta[k]=parseRecords(localStorage.getItem(k));}}catch{}
 for(const [k,v] of v24Memory)meta[k]={...meta[k],...v};
 return {format:'jlpt-v24-supplement',version:1,hash:V24_HASH,r1:special24R1?cleanRecords(v24RecordR1(),special24R1):null,r2:special24?cleanRecords(v24RecordR2(),special24.study):null,daily:V24Core.dailyMerge(baseDaily(V24_DAY),baseDaily(V24_DAY+'@r4')),meta};
}
async function v24Restore(extra){
 if(!extra)return;
 check(extra.format==='jlpt-v24-supplement'&&extra.version===1&&extra.hash===V24_HASH,'V2.4 개정 기록 원고 식별자 불일치');
 check(special24&&special24R1,'R2 원고가 없어 V2.4 기록을 복원할 수 없습니다.');
 const updates=[];
 for(const [key,raw] of Object.entries(extra.meta||{})){
  const m=/^jlpt-v24-review:(\d{4}-\d{2}-\d{2}):(base|r[1-4])$/.exec(key);if(!m||!validDate(m[1]))continue;
  let edition=m[1]===V24_DAY?(m[2]==='r2'?special24: {study:special24R1}):m[2]==='r4'?revisions.get(m[1]):m[2]==='r3'?third.get(m[1]):m[2]==='r2'?interim.get(m[1]):await getEdition(m[1]);
  if(!edition)continue;
  const ids=new Set([...edition.study.quizzes.core,...edition.study.quizzes.vquiz].map(q=>q.id)), incoming=V24Core.cleanMeta(raw,ids);
  updates.push([key,incoming,ids]);
 }
 // All input parsing completed; merge only revision-compatible records.
 if(extra.r1)writeBase(V24_DAY,cleanRecords(mergeRecords(v24RecordR1(),cleanRecords(extra.r1,special24R1)),special24R1));
 if(extra.r2)writeBase(V24_DAY+'@r2',cleanRecords(mergeRecords(v24RecordR2(),cleanRecords(extra.r2,special24.study)),special24.study));
 if(extra.daily)persistBase(V24_DAY,V24Core.dailyMerge(dailyProgress(V24_DAY),cleanDailyProgress(extra.daily)));
 for(const [k,incoming,ids] of updates){
  let old={};try{old=V24Core.cleanMeta(parseRecords(localStorage.getItem(k)),ids)}catch{v24StorageOK=false}
  for(const [id,r] of Object.entries(incoming))if(!old[id]||r.time>old[id].time)old[id]=r;
  try{localStorage.setItem(k,JSON.stringify(old))}catch{v24StorageOK=false}v24Memory.set(k,old);
 }
}

async function exportBackup() {
  const button = byId('backup-save');
  const status = byId('backup-status');
  button.disabled = true;
  status.textContent = '회차와 기록을 모으는 중입니다.';
  try {
    const dates = Array.from(catalog.keys()).sort();
    const zip = new JSZip();
    const grammarRecords = courseBackupData();
    const grammarDays = [...new Set([...dgFeed.dates, ...await storedGrammarDates()])].sort();
    for (const day of grammarDays) {
      const pack = await loadGrammarPack(day) || (day === dgFeed.latest.date ? dgFeed.latest : dgFeed.archive?.[day]) || await readStudyFile('assets/daily-grammar/'+day+'.json');
      check(pack, day + ' 데일리 문법 자료를 읽을 수 없습니다.');
      zip.file('daily-grammar/' + day + '.json', JSON.stringify({pack, progress:baseDaily(day)}));
    }
    zip.file(BACKUP_INDEX, JSON.stringify({ format: 'jlpt-daily-study', version: GUARD_VERSION, dates, dailyGrammarDates:grammarDays, ...grammarRecords }));
    for (const date of dates) {
      const edition = await getEdition(date);
      check(edition, date + ' 회차를 다시 열어 확인해 주세요.');
      zip.file('editions/' + date + '.json', JSON.stringify({ study: edition.study, records: cleanRecords(readBase(date), edition.study) }));
    }
    zip.file('textbook-210.json',JSON.stringify(bookRead()));
    zip.file('dec-r4.json',JSON.stringify([...revisions].map(([date,r])=>({date,version:r.study.version,records:cleanRecords(readBase(date+'@r4'),r.study),progress:baseDaily(date+'@r4')}))));
    zip.file('dec-r3.json',JSON.stringify([...third].map(([date,r])=>({date,version:r.study.version,records:cleanRecords(readBase(date+'@r3'),r.study)}))));
    zip.file('dec-r2.json',JSON.stringify([...interim].map(([date,r])=>({date,version:r.study.version,records:cleanRecords(readBase(date+'@r2'),r.study),progress:baseDaily(date+'@r2')}))));
    zip.file('v24-records.json',JSON.stringify(v24BackupData()));
    zip.file('v25-bridge.json',JSON.stringify(v25Backup()));
    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
    download('JLPT_Daily_Backup_V2.6_' + todayISO() + '.zip', blob);
    status.textContent = dates.length + '개 회차와 데일리 문법 ' + grammarDays.length + '회차의 문제·기록을 백업했습니다.';
  } catch (error) {
    status.textContent = '백업 저장 실패 · ' + (error.message || '회차를 다시 확인해 주세요.');
  } finally { button.disabled = false; }
}

const CLASSROOM_VERSION = document.querySelector('meta[name="jlpt-classroom-version"]').content;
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
 v24Dashboard();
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
function updateHeading() { revBanner();
  byId('edition-date').dateTime = study.date;
  byId('edition-date').textContent = displayDate(study.date);
  byId('edition-heading').textContent = displayDate(study.date, false) + ' 회차';
  const suffix = study.releaseSuffix === '문제해석풀이_R3' ? '문제 해석·풀이 보완본 R3' : study.releaseSuffix;
  byId('edition-version').textContent = ['회차 원고 ' + study.version, suffix, study.date === '2026-12-16' ? '독해 길이 기준 미달 · 기존 원고 유지' : '', '학습실 ' + CLASSROOM_VERSION, '300문항'].filter(Boolean).join(' · ');
  byId('files-date').textContent = displayDate(study.date) + ' · ' + study.version + (suffix ? ' · ' + suffix : '');
}
async function getEdition(date) {
  const stored = await loadEdition(date);
  const row = offered.get(date);
  if (!row || stored?.publishedHash === row.sha256) return stored;
  const edition = date === seed.date ? seed :
    {date, study:validateStudy(await DailyCatalog.read(row)), files:{}, publishedHash:row.sha256};
  if (stored) {
    const records = readBase(date);
    if (Object.values(records).some(entries => Object.keys(entries).length) &&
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
  try { edition = useNew(date)?activeRev(date):await getEdition(date); }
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
  resumeMockIfRunning();
}
function renderRecords() {
  byId('records-course').textContent = courseCompleted() + ' / ' + courseSize + '단원 완료 · 문법 학습 열기';
  const earlier = readLegacyCourseProgress();
  const legacyLine = byId('records-old-course');
  legacyLine.hidden = !hasCourseProgress(earlier);
  legacyLine.textContent = '이전 기초 문법 30일 과정 기록 · ' + completedCourseCount(earlier) + ' / ' +
    legacyCourseCounts.length + '일 완료';
  const details = LEVELS.map(level => {
    const qs = allQuestions.filter(q => q.level === level);
    const correct = qs.filter(q => result(q) === 'correct').length;
    const incorrect = qs.filter(q => result(q) === 'incorrect').length;
    const pending = qs.filter(q => result(q) === 'pending').length;
    const checkedGrammar = study.grammar.filter(g => g.level === level && markOn(g.id)).length;
    return '<li><b>' + level + '</b> · 정답 ' + correct + ' · 오답 ' + incorrect +
      ' · 미채점 ' + pending + ' · 단어 ' + markedWords(level).length + ' · 문법 ' + checkedGrammar + '</li>';
  }).join('');
  const rechecked = Object.keys(data.retries).length;
  const flagged = allQuestions.filter(q => markOn(q.id)).length;
  const history = Array.from(catalog.keys()).sort().reverse().map(date => {
    const count = answeredCount(date === study.date ? data : getDateRecords(date));
    return '<li><button type="button" class="date-entry" data-open-date="' + date + '"><time datetime="' + date + '">' +
      esc(displayDate(date)) + '</time><small>' + count + ' / 300 응답</small></button></li>';
  }).join('');
  byId('record-body').innerHTML = '<p class="hint">' + esc(displayDate(study.date)) + ' · 헷갈림 ' + flagged + ' · 다시 푼 문항 ' + rechecked + '</p><ul class="record-lines">' + details +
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
    date + ' JLPT 데일리 실전형 학습자료를 제작해 주세요. R3의 문제 해석·풀이와 선지별 해설을 포함하고, 실전형 제작기 v1.3.0로 작성해 주세요.\n\n' +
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
  byId('classroom-version').textContent = 'JLPT 데일리 학습실 ' + CLASSROOM_VERSION;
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
      showGrammarCourse(false, false);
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
function showLinkedPanel() {
  if (location.hash === '#course-panel') showGrammarCourse(true);
  if (location.hash === '#daily-grammar') return openDaily(dgDates.has(study.date) ? study.date : null);
}
async function initialize() {
  bindPlatform();
  v24Bind();
  v25Bind();
  bindGrammarCourse();
  bindDailyGrammar();
  bindReviewTools();
  bindMock();
  data = cleanRecords(getDateRecords(seed.date), study);
  updateHeading();
  renderDates();
  updateProgress();
  render();
  let dates = [];
  try { dates = await storedDates(); } catch { editionStorageAvailable = false; }
  try { await hydrateHistory(); } catch { /* The existing per-date local copy is still read on demand. */ }
  for (const item of dates) catalog.set(item.date, item);
  let last;
  try { last = localStorage.getItem('jlpt-daily-recent-date'); } catch { recordStorageAvailable = false; }
  const requested = new URLSearchParams(location.search).get('date');
  preferHistory(); if (catalog.has(requested)) last = requested;
  await selectEdition(catalog.has(last) ? last : Array.from(catalog.keys()).sort().at(-1), false);
  v25OpenRetryLink();
  await showLinkedPanel();
  window.addEventListener('hashchange', showLinkedPanel);
}
await initialize();
}
startStudyRoom().catch(DailyCatalog.failure);
