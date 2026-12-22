/* 결과 기록지: 세션 노트 아컴호러 캠페인의 시나리오 탭(12-14 망령 「시나리오는 시나리오 결과 기록지로 바꾸고. 고른 결과라던가 획득 경험점이라던가」).
   12-23 01:42 망령 「기록지는 … 해당 느낌의 UI 로 바꿔서」부터 캠페인 기록지(js/logbook.js) 한 벌 — 웹툴 탁자의 「캠페인 기록지」와 같은 화면이고, 여기서도 고친다.
   저절로 적히는 곳은 웹툴 탁자의 「시나리오 끝내기」(log[시나리오].settle)와 「시나리오 · 진행」 탭의 시나리오별 기록(js/campaign.js). */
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

  function pickHtml(runs) {
    if (runs.length < 2) {
      return '<b>' + escape(runs[0].name) + '</b>';
    }
    const options = runs.map((run) => `<option value="${escape(run.id)}"${run.id === runId ? ' selected' : ''}>${escape(run.name)}</option>`);
    return '<select id="resRun" aria-label="진행 고르기">' + options.join('') + '</select>';
  }

  function bodyHtml(run) {
    const copy = MKH.campaign.timeline(run).length ? '<button class="ghost mini" data-rescopy="1">글로 복사</button>' : '';
    return (
      `<div class="bar"><h2>결과 기록지</h2>${pickHtml(MKH.store.list('campaigns'))}<span class="sp"></span>${copy}</div>` + MKH.logbook.html(run)
    );
  }

  /* 이름을 적어 두지 않은 옛 기록(시나리오 · 진행 탭에서 체크만 한 것)은 조우 자료(4.8MB)에서 이름을 찾는다 — 그런 기록이 있을 때만 한 번 받는다. */
  function needsNames(run) {
    return !MKH.data.state.encounter && MKH.campaign.timeline(run).some(({ code, entry }) => !entry.name && !MKH.store.get('scenarios', code));
  }

  function draw() {
    const run = currentRun();
    if (run && !naming && needsNames(run)) {
      naming = MKH.data.loadEncounter().then(draw, (error) => MKH.app.status(error.message));
    }
    const body = run
      ? bodyHtml(run)
      : '<div class="bar"><h2>결과 기록지</h2></div><p class="hint empty">「시나리오 · 진행」 탭에서 캠페인 진행을 만들거나 웹툴 탁자에서 시나리오를 펴면 여기에 기록지가 생겨요.</p>';
    root().innerHTML = '<section class="card results">' + body + '</section>';
    MKH.atlas.settle(root());
  }

  /* 채팅 · 디스코드에 붙여 넣을 글. */
  function asText(run) {
    const lines = MKH.campaign.timeline(run).map(({ entry, name }, index) => {
      const seats = Object.values(entry.settle || {}).map((row) => '   - ' + (row.name || '') + ': ' + MKH.logbook.settleWords(row));
      const written = (entry.logged || []).filter((text) => !(entry.struck || []).includes(text)).map((text) => '   · ' + text);
      const memo = MKH.logbook.memoOf(entry);
      const head = index + 1 + '. ' + name + ' — ' + (entry.resolution || '결말 안 적음') + ' · 경험치 +' + (entry.xp || 0);
      return [head].concat(written, seats, memo ? ['   ' + memo.replace(/\n/g, ' / ')] : []).join('\n');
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
    MKH.logbook.bindStore(root(), currentRun, draw);
  }

  return { init, show: draw };
})();
