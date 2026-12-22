/* 결과 기록지: 캠페인 진행 하나의 끝낸 시나리오를 차례대로 — 고른 결말 · 얻은 경험치 · 조사자마다 정산(경험치 · 외상)과 시트에 넣었는지 · 진행 메모.
   12-14 망령 「시나리오는 시나리오 결과 기록지로 바꾸고. 고른 결과라던가 획득 경험점이라던가」: 세션 노트 아컴호러 캠페인의 시나리오 탭.
   적는 곳은 그대로다 — 웹툴 탁자의 「시나리오 끝내기」(log[시나리오].settle)와 「시나리오 · 진행」 탭의 시나리오별 기록(js/campaign.js). 여기는 모아 보는 화면. */
MKH.results = (function () {
  const { escape } = MKH.text;
  const root = () => MKH.dom.byId('tab-results');
  let runId = '';
  let naming = null;

  function currentRun() {
    const runs = MKH.store.list('campaigns');
    if (!runs.some((run) => run.id === runId)) {
      runId = (runs[0] || {}).id || '';
    }
    return MKH.store.get('campaigns', runId);
  }

  function scenarioName(code, entry) {
    return entry.name || (MKH.data.card(code) || MKH.store.get('scenarios', code) || {}).name || code;
  }

  /* 끝낸 시나리오: 끝낸 때(at — 12-14 부터 적는다) 차례, 그 전 기록은 뒤에 카드 번호 차례로(한 묶음 안에서는 번호가 곧 시나리오 차례). */
  function doneEntries(run) {
    return Object.entries(run.log || {})
      .filter(([, entry]) => entry.done)
      .map(([code, entry]) => ({ code, entry, name: scenarioName(code, entry) }))
      .sort((left, right) => (left.entry.at || Infinity) - (right.entry.at || Infinity) || left.code.localeCompare(right.code));
  }

  function settledInSheet(run, code, entry, sheetId) {
    const sheet = MKH.store.get('sheets', sheetId);
    return Boolean(sheet && (sheet.settled || []).includes(MKH.campaign.settleKey(run, code, entry)));
  }

  function settleWords(row) {
    return [
      '경험치 +' + (row.xp || 0),
      row.physical ? '육체 외상 +' + row.physical : '',
      row.mental ? '정신 외상 +' + row.mental : '',
      MKH.campaign.fateWord(row),
    ]
      .filter(Boolean)
      .join(' · ');
  }

  function seatHtml(run, code, entry, [sheetId, row]) {
    const done = settledInSheet(run, code, entry, sheetId);
    return (
      '<span class="resseat' +
      (done ? ' in' : '') +
      '"><b>' +
      escape(row.name || sheetId) +
      '</b> ' +
      escape(settleWords(row)) +
      ' <small>' +
      (done ? '✓ 시트에 넣음' : '시트에 아직') +
      '</small></span>'
    );
  }

  function rowHtml(run, { code, entry, name }, index) {
    const seats = Object.entries(entry.settle || {});
    return (
      '<article class="resrow"><div class="bar"><span class="resno">' +
      (index + 1) +
      '</span><b>' +
      escape(name) +
      '</b><span class="resol">' +
      escape(entry.resolution || '결말 안 적음') +
      '</span><span class="sp"></span><span class="resxp">경험치 +' +
      (entry.xp || 0) +
      '</span></div>' +
      (seats.length ? '<div class="resseats">' + seats.map((seat) => seatHtml(run, code, entry, seat)).join('') + '</div>' : '') +
      (entry.notes ? '<p class="resnote">' + escape(entry.notes) + '</p>' : '') +
      '</article>'
    );
  }

  /* 조사자마다 이 진행에서 정산으로 받은 것의 합. */
  function totals(entries) {
    const sum = {};
    entries.forEach(({ entry }) =>
      Object.entries(entry.settle || {}).forEach(([sheetId, row]) => {
        const total = sum[sheetId] || (sum[sheetId] = { name: row.name || sheetId, xp: 0, physical: 0, mental: 0 });
        total.xp += row.xp || 0;
        total.physical += row.physical || 0;
        total.mental += row.mental || 0;
      }),
    );
    return Object.values(sum);
  }

  function totalsHtml(entries) {
    const rows = totals(entries);
    if (!rows.length) {
      return '';
    }
    const cells = rows.map((row) => `<tr><th>${escape(row.name)}</th><td>${row.xp}</td><td>${row.physical}</td><td>${row.mental}</td></tr>`);
    return (
      '<h3>조사자별 합계</h3><table class="restotal"><thead><tr><th></th><th>얻은 경험치</th><th>육체 외상</th><th>정신 외상</th></tr></thead><tbody>' +
      cells.join('') +
      '</tbody></table>'
    );
  }

  function pickHtml(runs) {
    if (runs.length < 2) {
      return '<b>' + escape(runs[0].name) + '</b>';
    }
    const options = runs.map((run) => `<option value="${escape(run.id)}"${run.id === runId ? ' selected' : ''}>${escape(run.name)}</option>`);
    return '<select id="resRun" aria-label="진행 고르기">' + options.join('') + '</select>';
  }

  function bodyHtml(run) {
    const entries = doneEntries(run);
    const earned = entries.reduce((sum, { entry }) => sum + (entry.xp || 0), 0);
    const head =
      '<div class="bar"><h2>결과 기록지</h2>' +
      pickHtml(MKH.store.list('campaigns')) +
      '<span class="hint">끝낸 시나리오 ' +
      entries.length +
      ' · 얻은 경험치 ' +
      earned +
      '</span><span class="sp"></span>' +
      (entries.length ? '<button class="ghost mini" data-rescopy="1">글로 복사</button>' : '') +
      '</div>';
    const list = entries.length
      ? entries.map((item, index) => rowHtml(run, item, index)).join('')
      : '<p class="hint empty">아직 끝낸 시나리오가 없어요. 웹툴 탁자의 「시나리오 끝내기」로 적거나, 「시나리오 · 진행」 탭에서 시나리오마다 「끝냈어요」를 체크하면 여기에 쌓여요.</p>';
    return head + list + totalsHtml(entries);
  }

  /* 이름을 적어 두지 않은 옛 기록(시나리오 · 진행 탭에서 체크만 한 것)은 조우 자료(4.8MB)에서 이름을 찾는다 — 그런 기록이 있을 때만 한 번 받는다. */
  function needsNames(run) {
    return !MKH.data.state.encounter && doneEntries(run).some(({ code, entry }) => !entry.name && !MKH.store.get('scenarios', code));
  }

  function draw() {
    const run = currentRun();
    if (run && !naming && needsNames(run)) {
      naming = MKH.data.loadEncounter().then(draw, (error) => MKH.app.status(error.message));
    }
    const body = run
      ? bodyHtml(run)
      : '<div class="bar"><h2>결과 기록지</h2></div><p class="hint empty">「시나리오 · 진행」 탭에서 캠페인 진행을 만들면 여기에 시나리오 결과가 쌓여요.</p>';
    root().innerHTML = '<section class="card results">' + body + '</section>';
  }

  /* 채팅 · 디스코드에 붙여 넣을 글. */
  function asText(run) {
    const lines = doneEntries(run).map(({ entry, name }, index) => {
      const seats = Object.values(entry.settle || {}).map((row) => '   - ' + (row.name || '') + ': ' + settleWords(row));
      const head = index + 1 + '. ' + name + ' — ' + (entry.resolution || '결말 안 적음') + ' · 경험치 +' + (entry.xp || 0);
      return [head].concat(seats, entry.notes ? ['   ' + entry.notes.replace(/\n/g, ' / ')] : []).join('\n');
    });
    return '【' + run.name + ' 결과 기록】\n' + lines.join('\n');
  }

  function copyText() {
    navigator.clipboard.writeText(asText(currentRun())).then(
      () => MKH.app.status('결과 기록을 복사했어요.'),
      () => MKH.app.status('이 브라우저에서는 복사하지 못했어요.'),
    );
  }

  function init() {
    root().addEventListener('click', (event) => event.target.closest('[data-rescopy]') && copyText());
    root().addEventListener('change', (event) => {
      if (event.target.id === 'resRun') {
        runId = event.target.value;
        draw();
      }
    });
  }

  return { init, show: draw };
})();
