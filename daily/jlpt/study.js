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
const chosenRev=new URLSearchParams(location.search).get('rev');
const interim=new Map(), autoRev=new Map();
const getRev=day=>['r1','r2','r3'].includes(chosenRev)?chosenRev:(autoRev.get(day)||'r3');
function preferHistory(){
 const exists=(day)=>Object.values(readBase(day)).some(f=>Object.keys(f).length);
 for(const day of revisions.keys()){
   const hasEarly=exists(day) || hasCourseProgress(baseDaily(day));
   autoRev.set(day,exists(day+'@r3')?'r3':exists(day+'@r2')?'r2':hasCourseProgress(baseDaily(day+'@r2'))?'r3':hasEarly?'r1':'r3');
 }
}
const activeRev=date=>getRev(date)==='r2'?interim.get(date):revisions.get(date);
const revisions=new Map();
const useNew=date=>getRev(date)!=='r1' && revisions.has(date);
const recordId=date=>useNew(date)?date+'@'+getRev(date):date;
const revisionEntry=raw=>({date:raw.date, study:validateStudy(raw), pack:raw.dailyGrammar, carry:raw.r2Carry||{}, reused:new Set(raw.fromR2||[]),files:{}});
function revBanner(){
 const day=dailyMode && !byId('course-panel').hidden?dgDay:study.date;
 const banner=byId('rev-banner');
 banner.hidden=!revisions.size;
 if(banner.hidden)return;
 const legacyView=getRev(day)==='r1', midView=getRev(day)==='r2'; const link=byId('rev-toggle'), u=new URL(location.href);
 u.searchParams.set('rev',legacyView||midView?'r3':'r1');
 u.searchParams.set('date',day);
 u.hash=dailyMode&&!byId('course-panel').hidden?'daily-grammar':'';
 link.href=u.href;
 link.textContent=legacyView||midView?'최신 개정판 R3 열기':'이전판 R1 기록 보기';
 const oldLink=byId('rev-mid');
 oldLink.hidden=!(midView || [...revisions.keys()].some(d=>Object.values(readBase(d+'@r2')).some(f=>Object.keys(f).length)));
 oldLink.textContent=midView?'이전판 R1 기록 보기':'중간판 R2 기록 보기';
 u.searchParams.set('rev',midView?'r1':'r2');oldLink.href=u.href;
 byId('rev-name').textContent='12월 19~21일  /  '+(legacyView?'이전판 R1':midView?'중간판 R2':'개정판 R3 · 혼합 연습');
 const counts=[...revisions.keys()].reduce((n,d)=>n+Object.keys(readBase(d).answers).length,0);
 byId('rev-detail').textContent=(legacyView||midView?'이전 문제와 답안을 표시합니다.':'바뀐 문제만 다시 풀고, 그대로인 문제는 기존 답을 이어 씁니다.')+' 이전판 응답 '+counts+'건 · 모든 판의 기록이 학습 백업에 포함됩니다.';
}
function getDateRecords(date) {
 if(!useNew(date))return readBase(date);
 const old=readBase(date), same=emptyRecords();
 for(const [id,map] of Object.entries(activeRev(date).carry)){
   if(old.marks[id])same.marks[id]=old.marks[id];
   if(map.length!==4)continue;
   for(const field of ['answers','retries']){
     const value=old[field][id];
     if(!value)continue;
     const row={...value};
     for(const name of ['choice','firstChoice'])if(validPick(row[name]))row[name]=map[row[name]];
     same[field][id]=row;
   }
 }
 if(getRev(date)==='r3'){
   const prev=readBase(date+'@r2'), keep=revisions.get(date).reused;
   for(const field of ['answers','marks','retries'])for(const [id,value] of Object.entries(prev[field]))if(keep.has(id)||field==='marks'&&revisions.get(date).carry[id]?.length===0) {
     if(!same[field][id]||value.time>=same[field][id].time)same[field][id]=value;
   }
 }
 return mergeRecords(same,readBase(recordId(date)));
}
function saveDateRecords(date,snapshot){writeBase(recordId(date),snapshot);}
function dailyProgress(day){return baseDaily(useNew(day)?day+'@r2':day);}
function persistDaily(day,state){persistBase(useNew(day)?day+'@r2':day,state);}
const rows = await DailyCatalog.open();
await Promise.all(rows.filter(r=>r.revision==='r3' && r.previous && r.interim).map(async r=>{
 const raw=await DailyCatalog.read(r);
 check(raw.date===r.date && raw.dailyGrammar?.date===r.date,'개정 원고와 회차의 날짜가 다릅니다.');
 revisions.set(r.date,revisionEntry(raw));
 interim.set(r.date,revisionEntry(await DailyCatalog.read({...r,...r.interim})));
 Object.assign(r,r.previous);
}));
const offered = new Map(rows.map(row => [row.date, row]));
const latest = rows.at(-1);
const seed = {date:latest.date, study:validateStudy(await DailyCatalog.read(latest)), files:{}, publishedHash:latest.sha256};

async function readStudyFile(path) {
  const response = await fetch(path, {cache:'no-cache'});
  if (!response.ok) throw new Error('학습 자료를 읽지 못했습니다. ' + path);
  return response.json();
}
let active = useNew(seed.date)?activeRev(seed.date):seed;
let study = active.study;
let allQuestions = [...study.quizzes.core, ...study.quizzes.vquiz];
let questionsById = new Map(allQuestions.map(q => [q.id, q]));
const recordMemory = new Map();
let recordStorageAvailable = true;
const storageKey = date => 'jlpt-study:' + date.slice(0,10) + (date.endsWith('@r3')?':records:r3:1':date.endsWith('@r2')?':records:r2:1':':records:1');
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
  const columns = ['회차', '문항ID', '번호', '급수', '유형', '세부 유형', '출제 포인트', '지문ID',
    '내 답', '정답', '결과', '헷갈림', '단어 체크', '모르는 단어', '첫 채점 답', '최근 재도전 답', '재도전 횟수'];
  const rows = study.quizzes[section].map(question => {
    const choice = data.answers[question.id]?.choice;
    const answered = Number.isInteger(choice) && choice >= 0 && choice < question.options.length;
    const outcome = answered ? (choice === question.correct ? '정답' : '오답') : '미응답';
    const type = section === 'core' ? (question.id.includes('-reading-') ? '독해' : '문법') : question.category;
    const words = question.words.filter(markOn).map(id => study.terms[id].term);
    return [study.dateKey, `JLPT-${study.dateKey}-${question.id}`, question.number, question.level,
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
    const detail = question.kind === 'order'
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
  const filled = (showAnswers) => passage.prompt.replace(/〔([12])〕/g, (_, position) => {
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
    lesson.points.map(point => '<article class="course-pattern"><h5>' + rich(point.form) +
      (point.gloss ? ' <span class="course-gloss">' + esc(point.gloss) + '</span>' : '') + '</h5><p class="course-rule"><strong>접속</strong> ' + esc(point.rule) +
      '</p><p>' + rich(point.usage) + '</p><div class="course-example"><p lang="ja">' + rich(point.example) +
      '</p><p>' + esc(point.translation) + '</p></div></article>').join('') +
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
    (courseView === 'learn' ? renderCourseNotes(lesson) : renderCourseQuiz(lesson, entry)) +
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
const dgProgressKey = day => (day.endsWith('@r2')?'jlpt-daily-grammar-r2-progress:':'jlpt-daily-grammar-progress:') + day.slice(0,10);

function validateDailyPack(pack, day) {
  const label = '데일리 문법 원고의 날짜·문형·선지를 확인하세요.';
  check(validDate(day) && pack?.date === day && pack.format === 'jlpt-daily-grammar-1' &&
    Array.isArray(pack.levels) && pack.levels.length === 5, label);
  pack.levels.forEach((unit, idx) => {
    check(unit?.level === dgLevels[idx] && Array.isArray(unit.quiz) && unit.quiz.length === 30 &&
      Array.isArray(unit.passages) && unit.passages.length === 3, label);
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
      check(Array.isArray(p?.indices) && p.indices.length === 2 && p.indices[0] === 24 + i*2 && p.indices[1] === 25 + i*2, label);
      stringField(p.prompt,label,6000);
      stringField(p.translation,label,6000);
      check((p.prompt.match(/〔[12]〕/g) || []).join('') === '〔1〕〔2〕',label);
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
      example=passage.prompt.replace(/〔([12])〕/g,(_,n)=>lesson.quiz[passage.indices[Number(n)-1]].options[0]);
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
      dgPack=validateDailyPack(revisions.get(day).pack,day);dgDay=day;dgView='practice';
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
  check(Array.isArray(extra)&&extra.length<=6 && extra.every(e=>revisions.has(e?.date)&&['v1.3.1','v1.3.2'].includes(e.version)),'개정판의 날짜 또는 버전을 확인하세요.');
  return { entries, dailyItems, extra, grammarCourse: header.grammarCourse, previousGrammarCourse: header.previousGrammarCourse };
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
  entries=entries.filter(entry=>{
    const r=entry.study.version==='v1.3.1'?interim.get(entry.date):revisions.get(entry.date);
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
    const second=e.version==='v1.3.1',id=e.date+(second?'@r2':'@r3');
    if(e.records)writeBase(id,cleanRecords(mergeRecords(readBase(id),e.records),(second?interim:revisions).get(e.date).study));
    if(e.progress)restoreDailyProgress(e.date+'@r2',cleanDailyProgress(e.progress));
  }
  preferHistory();
  for (const entry of updated) catalog.set(entry.date, dateSummary(entry));
  return [...new Set([...updated,...extra].map(entry=>entry.date))];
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
      const { entries, dailyItems = [], extra=[], grammarCourse, previousGrammarCourse } = await readFile(file);
      const perform = async () => {
        const dates = await receiveEntries(entries, dailyItems, extra);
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
    zip.file('dec-r3.json',JSON.stringify([...revisions].map(([date,r])=>({date,version:r.study.version,records:cleanRecords(readBase(date+'@r3'),r.study)}))));
    zip.file('dec-r2.json',JSON.stringify([...interim].map(([date,r])=>({date,version:r.study.version,records:cleanRecords(readBase(date+'@r2'),r.study),progress:baseDaily(date+'@r2')}))));
    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
    download('JLPT_Daily_Backup_v1.10.1_' + todayISO() + '.zip', blob);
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
  await showLinkedPanel();
  window.addEventListener('hashchange', showLinkedPanel);
}
await initialize();
}
startStudyRoom().catch(DailyCatalog.failure);
