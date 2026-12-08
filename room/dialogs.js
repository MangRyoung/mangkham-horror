/* 탁자의 창들(카드 크게 보기 · 카드 동작 고르기 · 더미 살펴보기 · 주머니 · 탁자 메뉴 · 시나리오 펴기).
   창은 하나(#roomDialog)를 돌려 쓴다. 무엇을 띄웠는지(kind · args)를 기억해 두었다가 탁자가 바뀌면 같은 창을 다시 그린다.
   창 안의 단추도 탁자와 같은 data-do 약속을 쓴다(눌림은 room/table.js). */
MKH.roomdialogs = (function () {
  const { escape } = MKH.text;
  const rules = () => MKH.tablestate;
  const view = () => MKH.tableview;
  const box = () => MKH.dom.byId('roomDialog');
  const cardOf = (code) => MKH.data.card(code) || { name: code, code };
  let current = null;
  /* 시나리오 펴기 창에서 고르는 중인 값. */
  const setupPick = { query: '', ref: '', difficulty: 'standard', run: '', sheets: null };

  function button(action, label, { id = '', primary = false, by = '' } = {}) {
    return `<button class="${primary ? '' : 'ghost'}" data-do="${action}" data-id="${escape(id)}"${by ? ` data-by="${by}"` : ''}>${escape(label)}</button>`;
  }

  function frame(title, body) {
    return `<header class="dhead"><b>${escape(title)}</b><button class="ghost mini" data-do="dialogClose">닫기</button></header><div class="dbody">${body}</div>`;
  }

  /* 카드 크게 보기: 카드 DB 와 같은 글 카드(그림 · 양면 포함). */
  function zoomHtml({ code }) {
    return frame(cardOf(code).name, MKH.cardview.render(cardOf(code), {}));
  }

  /* 카드 한 장과 그 카드로 할 수 있는 동작들. buttons: [[동작, 글, {id, primary, by}]] */
  function sheetHtml({ title, code, buttons, note = '' }) {
    const list = buttons.map(([action, label, options]) => button(action, label, options)).join('');
    return frame(
      title,
      `<div class="actsheet"><div class="actart">${view().cardHtml(code)}</div><div class="actlist">${note ? `<p class="hint">${escape(note)}</p>` : ''}${list}</div></div>`,
    );
  }

  /* 더미 살펴보기. take = 카드마다 붙는 단추 [동작, 글] (없으면 보기만). */
  function pileHtml({ title, codes, take, note = '' }) {
    const cards = codes.map((code, index) => {
      const pick = take ? `<button class="ghost mini" data-do="${take[0]}" data-id="${index}">${take[1]}</button>` : '';
      return `<div class="pilecard">${view().cardHtml(code)}${pick}</div>`;
    });
    return frame(
      title,
      (note ? `<p class="hint">${escape(note)}</p>` : '') + `<div class="pilegrid">${cards.join('') || '<p class="hint">비어 있어요.</p>'}</div>`,
    );
  }

  /* 고르는 목록(장소 · 조사자 · 판정 종류). items: [[값, 글]] → data-do=action data-id=값 */
  function chooseHtml({ title, action, items, note = '' }) {
    const list = items.map(([value, label]) => button(action, label, { id: value })).join('');
    return frame(
      title,
      (note ? `<p class="hint">${escape(note)}</p>` : '') + `<div class="chooselist">${list || '<p class="hint">고를 것이 없어요.</p>'}</div>`,
    );
  }

  function bagHtml({ table }) {
    const rows = MKH.campaign.TOKENS.map(([token]) => {
      const count = table.bag.filter((item) => item === token).length;
      return (
        `<span class="bagrow">${view().tokenChip(token)}<button class="ghost mini" data-do="bagChange" data-id="${escape(token)}" data-by="-1">−</button>` +
        `<b>${count}</b><button class="ghost mini" data-do="bagChange" data-id="${escape(token)}" data-by="1">+</button></span>`
      );
    });
    return frame(
      '혼돈 주머니',
      `<p class="hint">지금 주머니에 든 토큰이에요. 이 탁자에서만 바뀌어요(캠페인 진행의 주머니는 세션 노트에서).</p><div class="baggrid">${rows.join('')}</div>`,
    );
  }

  function menuHtml({ table }) {
    const body =
      '<div class="chooselist">' +
      button('asideOpen', '따로 둔 카드 ' + table.aside.length + '장') +
      button('victoryOpen', '승점 더미 ' + table.victory.length + '장') +
      button('referenceOpen', '시나리오 참조 카드') +
      button('seatAddOpen', '조사자 불러오기 · 다시 받기') +
      button('seatRemoveOpen', '조사자 내리기') +
      button('setupOpen', '다른 시나리오 펴기') +
      button('tableClear', '탁자 치우기') +
      '</div>';
    return frame('탁자', body);
  }

  /* ── 시나리오 펴기 ── */
  function scenarios() {
    return MKH.data.state.encounter.filter((card) => card.type_code === 'scenario' && (MKH.data.sceneOf(card.code) || { start: [] }).start.length);
  }

  function scenarioListHtml() {
    const found = scenarios().filter((card) => MKH.ui.matchesQuery(card, setupPick.query));
    const byCycle = new Map();
    found.forEach((card) => {
      const cycle = MKH.data.nameOf('cycles', MKH.data.cycleOf(card));
      byCycle.set(cycle, (byCycle.get(cycle) || []).concat(card));
    });
    const groups = Array.from(byCycle.entries()).map(([cycle, cards]) => {
      const picks = cards.map(
        (card) =>
          `<button class="pick${card.code === setupPick.ref ? ' on' : ''}" data-do="setupRef" data-id="${card.code}">${escape(card.name)}</button>`,
      );
      return `<div class="scengroup"><small>${escape(cycle)}</small><div class="chips">${picks.join('')}</div></div>`;
    });
    return groups.join('') || '<p class="hint">찾는 시나리오가 없어요.</p>';
  }

  function sheetPicksHtml() {
    const sheets = MKH.store.list('sheets');
    if (!setupPick.sheets) {
      setupPick.sheets = sheets.map((sheet) => sheet.id);
    }
    const picks = sheets.map((sheet) => {
      const on = setupPick.sheets.includes(sheet.id);
      const investigator = cardOf(sheet.investigator);
      return `<button class="pick${on ? ' on' : ''}" data-do="setupSheet" data-id="${escape(sheet.id)}">${escape(sheet.name || investigator.name)}</button>`;
    });
    return picks.join('') || '<span class="hint">세션 노트에 조사자를 고른 시트가 없어요.</span>';
  }

  function setupHtml() {
    const runs = [['', '기본 주머니']].concat(MKH.store.list('campaigns').map((run) => [run.id, run.name + ' 의 주머니']));
    const body =
      `<input id="setupQuery" placeholder="시나리오 이름으로 찾기" value="${escape(setupPick.query)}" aria-label="시나리오 찾기">` +
      `<div class="scenlist">${scenarioListHtml()}</div>` +
      '<small>난이도</small>' +
      MKH.ui.chips('setup-difficulty', rules().DIFFICULTIES, setupPick.difficulty) +
      '<small>혼돈 주머니</small>' +
      MKH.ui.chips('setup-run', runs, setupPick.run) +
      `<small>앉힐 조사자</small><div class="chips">${sheetPicksHtml()}</div>` +
      `<div class="bar"><span class="sp"></span><button data-do="setupGo"${setupPick.ref ? '' : ' disabled'}>탁자 펴기</button></div>`;
    return frame('시나리오 펴기', body);
  }

  const KINDS = { zoom: zoomHtml, sheet: sheetHtml, pile: pileHtml, choose: chooseHtml, bag: bagHtml, menu: menuHtml, setup: setupHtml };

  function draw() {
    box().innerHTML = KINDS[current.kind](current.args);
  }

  function open(kind, args = {}) {
    current = { kind, args };
    draw();
    if (!box().open) {
      box().showModal();
    }
  }

  function close() {
    current = null;
    if (box().open) {
      box().close();
    }
  }

  /* 탁자가 바뀌었을 때: 탁자를 그대로 보여 주던 창(주머니 · 메뉴)만 새 탁자로 다시 그린다. 나머지는 연 쪽이 다시 연다. */
  function refresh(table) {
    if (current && table && ['bag', 'menu'].includes(current.kind)) {
      current.args.table = table;
      draw();
    }
  }

  /* 시나리오 찾기 칸에 적는 동안: 적던 칸은 그대로 두고 목록만 다시 그린다. */
  function filterScenarios(query) {
    setupPick.query = query;
    box().querySelector('.scenlist').innerHTML = scenarioListHtml();
  }

  return { open, close, refresh, filterScenarios, setupPick };
})();
