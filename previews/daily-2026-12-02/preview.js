'use strict';

const galleries = document.querySelectorAll('[data-gallery]');

function selectScreen(gallery, control) {
  const image = gallery.querySelector('[data-current-image]');
  const link = gallery.querySelector('[data-enlarge]');
  const path = control.getAttribute('href');
  image.src = path;
  image.alt = control.dataset.alt;
  link.href = path;
  gallery.querySelector('[data-caption]').textContent = control.dataset.note;
  for (const choice of gallery.querySelectorAll('[data-view]')) {
    if (choice === control) choice.setAttribute('aria-current', 'true');
    else choice.removeAttribute('aria-current');
  }
}

for (const gallery of galleries) {
  for (const choice of gallery.querySelectorAll('[data-view]')) {
    choice.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      selectScreen(gallery, choice);
    });
  }
}

const viewer = document.querySelector('#viewer');
if (typeof viewer.showModal === 'function') {
  const expanded = document.querySelector('#viewer-image');
  const closeButton = document.querySelector('#viewer-close');
  let openingLink;
  for (const link of document.querySelectorAll('[data-enlarge]')) {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      openingLink = link;
      const picture = link.querySelector('img');
      expanded.src = link.href;
      expanded.alt = picture.alt;
      document.querySelector('#viewer-title').textContent = link.closest('figure').querySelector('h3').textContent;
      document.querySelector('#viewer-caption').textContent = picture.alt;
      viewer.showModal();
      closeButton.focus();
    });
  }
  closeButton.addEventListener('click', () => viewer.close());
  viewer.addEventListener('click', event => {
    if (event.target !== viewer) return;
    const box = viewer.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) viewer.close();
  });
  viewer.addEventListener('close', () => openingLink?.focus({preventScroll: true}));
}

const quiz = document.querySelector('#sample-quiz');
const choices = Array.from(quiz.querySelectorAll('input[name=choice]'));
const grade = quiz.querySelector('.grade');
const reset = quiz.querySelector('.reset');
const result = quiz.querySelector('#sample-result');
const evidence = document.querySelector('[data-evidence]');
const correctAnswer = 2;
const reasons = [
  '색 교체 예외는 번호가 만료된 경우와 다릅니다.',
  '기존 번호가 유효한 5분을 넘었습니다.',
  '',
  '세 점 한도와 순번 재접수는 별개 조건입니다.'
];

grade.hidden = false;
quiz.addEventListener('submit', event => {
  event.preventDefault();
  const chosen = choices.findIndex(input => input.checked);
  if (chosen < 0) return;
  for (const [index, input] of choices.entries()) {
    input.disabled = true;
    input.closest('label').classList.toggle('correct', index === correctAnswer);
    input.closest('label').classList.toggle('incorrect', index === chosen && index !== correctAnswer);
  }
  const message = chosen === correctAnswer ? '맞았습니다.' : (chosen + 1) + '번을 골랐습니다. ' + reasons[chosen];
  result.textContent = message + ' 정답은 3번입니다. 번호 표시 후 5분이 지났으므로 매장 중앙에서 순번을 다시 받습니다.';
  evidence.classList.add('shown');
  grade.hidden = true;
  reset.hidden = false;
  reset.focus({preventScroll: true});
});
quiz.addEventListener('reset', () => {
  for (const input of choices) {
    input.disabled = false;
    input.closest('label').classList.remove('correct', 'incorrect');
  }
  evidence.classList.remove('shown');
  result.textContent = '';
  reset.hidden = true;
  grade.hidden = false;
  choices[0].focus({preventScroll: true});
});

const printControl = document.querySelector('.print-control');
printControl.hidden = false;
printControl.addEventListener('click', () => window.print());
let printSelections = [];
window.addEventListener('beforeprint', () => {
  if (printSelections.length) return;
  printSelections = Array.from(galleries, gallery => [gallery, gallery.querySelector('[aria-current=true]')]);
  for (const [gallery] of printSelections) selectScreen(gallery, gallery.querySelector('[data-view]'));
});
window.addEventListener('afterprint', () => {
  for (const [gallery, selection] of printSelections) selectScreen(gallery, selection);
  printSelections = [];
});
