/* Shared by the two public daily study rooms. Each room owns its edition list. */
window.DailyCatalog = (() => {
  'use strict';
  const releases = 'https://github.com/dlquffhqnxj/anki-deck-project/releases/tag/';

  async function open() {
    const response = await fetch('editions.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error('회차 목록을 읽지 못했습니다.');
    const rows = await response.json();
    if (!Array.isArray(rows) || !rows.length || new Set(rows.map(row => row.id)).size !== rows.length ||
        rows.some(row => !/^editions\/[a-z0-9.-]+\.json$/.test(row.file) ||
          !/^[a-f0-9]{64}$/.test(row.sha256) || (row.webOnly === true ? row.release !== null : typeof row.release !== 'string' || !/^daily-[a-z0-9.-]+$/.test(row.release)))) {
      throw new Error('회차 목록 형식을 확인해 주세요.');
    }
    return rows.sort((a, b) => a.id.localeCompare(b.id));
  }

  async function read(row) {
    const response = await fetch(row.file, { cache: 'force-cache' });
    if (!response.ok) throw new Error(row.id + ' 회차 파일을 읽지 못했습니다.');
    const bytes = await response.arrayBuffer();
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    const digest = Array.from(hash, b => b.toString(16).padStart(2, '0')).join('');
    if (digest !== row.sha256) throw new Error(row.id + ' 회차의 파일 검증에 실패했습니다.');
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  function releaseLink(row) {
    if (!row || !row.release) return '';
    return '<a href="' + releases + row.release +
      '" target="_blank" rel="noopener noreferrer">전체 ZIP · 비공개 GitHub 릴리스</a>';
  }

  function failure(error) {
    const box = document.querySelector('#warning, #save-warning');
    if (box) {
      box.hidden = false;
      box.textContent = '학습실을 열 수 없습니다. ' + error.message + ' 새로고침해 주세요.';
    }
  }
  return { open, read, releaseLink, failure };
})();
