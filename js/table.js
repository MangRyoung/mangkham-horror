/* 탁자 탭: 눌림을 받아 tablestate 의 동작을 부르고 다시 그린다. 동작은 표 하나(ACTIONS)에 모은다.
   탁자 문서는 이 브라우저에만 둔다(팀 DB 에 올리지 않는다 — 여럿이 같이 보는 방식은 요금이 걸려 있어 미정). */
MKH.table = (function () {
  const state = MKH.tablestate;
  const root = () => document.getElementById('tab-table');
  const view = { id: '', pane: 'board', peekCode: '', pile: '', pick: { runId: '', scenarioId: '', difficulty: 'standard' } };

  const current = () => MKH.store.get('tables', view.id);
  const activeSeat = (table) => table.investigators[table.active];
  const byUid = (list, uid) => list.find((item) => item.uid === uid);

  /* 세는 칸의 주소 → [들어 있는 물건, 칸 이름]. 'loc:u3.clues' 같은 꼴은 앞머리로 목록을 고른다. */
  const COUNTER_HOMES = {
    seat: (table) => activeSeat(table),
    agenda: (table) => table.agenda,
    test: (table) => table.test,
    loc: (table, uid) => byUid(table.locations, uid),
    enemy: (table, uid) => byUid(table.enemies, uid),
    play: (table, uid) => byUid(activeSeat(table).play, uid),
  };

  function countBy(table, path, by) {
    const [home, field] = path.split('.');
    const [kind, uid] = home.split(':');
    const target = COUNTER_HOMES[kind](table, uid);
    const floor = path === 'test.mod' ? -20 : 0;
    target[field] = Math.max(floor, (target[field] || 0) + Number(by));
  }

  function cycleEngaged(table, uid) {
    const enemy = byUid(table.enemies, uid);
    const next = enemy.engaged === null || enemy.engaged === undefined ? 0 : enemy.engaged + 1;
    enemy.engaged = next < table.investigators.length ? next : null;
    if (enemy.engaged !== null && table.investigators[enemy.engaged].at) {
      enemy.where = table.investigators[enemy.engaged].at;
    }
  }

  function unplaceLocation(table, uid) {
    const index = table.locations.findIndex((location) => location.uid === uid);
    const [location] = table.locations.splice(index, 1);
    table.aside.push(location.code);
    table.investigators
      .filter((seat) => seat.at === uid)
      .forEach((seat) => {
        seat.at = '';
      });
  }

  function toggle(item, field) {
    item[field] = !item[field];
  }

  /* 동작 이름 → (탁자, x, y). 화면만 바꾸는 것(peek · pile · tpane)은 view 를 고친다. */
  const ACTIONS = {
    count: countBy,
    peek: (table, code) => {
      view.peekCode = code;
    },
    pile: (table, pile) => {
      view.pile = view.pile === pile ? '' : pile;
    },
    seat: (table, index) => {
      table.active = Number(index);
      view.pile = '';
    },
    draw: (table) => state.drawCard(table, activeSeat(table)),
    encounter: (table) => state.drawEncounter(table, activeSeat(table)),
    encounterall: (table) => state.drawEncounterForAll(table),
    play: (table, index) => state.playCard(table, activeSeat(table), Number(index)),
    discardhand: (table, index) => state.discardFromHand(table, activeSeat(table), Number(index)),
    discardplay: (table, uid) => state.discardFromZone(table, activeSeat(table), 'play', uid),
    discardthreat: (table, uid) => state.discardFromZone(table, activeSeat(table), 'threat', uid),
    tohand: (table, uid) => state.returnToHand(table, activeSeat(table), uid),
    exhaust: (table, uid) => toggle(byUid(activeSeat(table).play, uid), 'exhausted'),
    take: (table, pile, index) => state.takeFromPile(table, activeSeat(table), pile, Number(index)),
    shuffledeck: (table) => state.shuffleDeck(table, activeSeat(table)),
    endturn: (table, index) => state.endTurn(table, Number(index)),
    phase: (table) => state.nextPhase(table),
    enemyattack: (table) => state.enemyAttacks(table),
    token: (table) => state.drawToken(table),
    tokenback: (table) => state.returnTokens(table),
    advance: (table, deckName) => state.advance(table, deckName),
    place: (table, code) => state.placeLocation(table, code),
    reveal: (table, uid) => state.revealLocation(table, byUid(table.locations, uid)),
    move: (table, uid) => state.moveSeat(table, activeSeat(table), uid),
    unplace: unplaceLocation,
    engage: cycleEngaged,
    exhaustenemy: (table, uid) => toggle(byUid(table.enemies, uid), 'exhausted'),
    defeat: (table, uid) => state.defeatEnemy(table, uid),
    test: (table, kind, targetUid) => state.startTest(table, kind, targetUid),
    commit: (table, index) => state.toggleCommit(table, Number(index)),
    outcome: (table, outcome) => state.applyOutcome(table, outcome),
    endtest: (table) => state.endTest(table),
  };

  /* 시나리오 고르는 목록: [묶음 이름, [{id, name}]]. */
  function pickDefaults() {
    const runs = MKH.store.list('campaigns');
    const catalog = MKH.scenario.catalog();
    view.pick.runId = view.pick.runId || (runs[0] || {}).id || '';
    view.pick.scenarioId = view.pick.scenarioId || ((catalog[0] || [0, []])[1][0] || {}).id || '';
    return { runs, catalog };
  }

  function draw() {
    const table = current();
    let body = '';
    if (table) {
      body = MKH.tableview.tableHtml(table, view);
    } else {
      const { runs, catalog } = pickDefaults();
      const picked = MKH.scenario.find(view.pick.scenarioId);
      const setCount = picked ? (picked.doc.sets || []).length : 0;
      body = MKH.tableview.setupHtml({ tables: MKH.store.list('tables'), runs, catalog, pick: view.pick, setCount });
    }
    root().innerHTML =
      '<section class="card tablecard">' +
      (table ? '' : '<h2>탁자 <span class="hint">시나리오를 펴고 실제로 돌리는 화면 · 이 브라우저에 저장돼요</span></h2>') +
      body +
      '</section>';
  }

  function openTable() {
    const run = MKH.store.get('campaigns', view.pick.runId);
    const scenario = MKH.scenario.find(view.pick.scenarioId);
    const sheets = run ? run.party.map((id) => MKH.store.get('sheets', id)).filter((sheet) => sheet && MKH.data.card(sheet.investigator)) : [];
    if (!scenario || !sheets.length) {
      MKH.app.status('캠페인 진행의 파티에 조사자 시트를 넣어 주세요.');
      return;
    }
    const table = state.setup({
      scenarioId: scenario.id,
      scenarioName: scenario.name,
      referenceCode: scenario.reference ? scenario.reference.code : '',
      cards: MKH.scenario.cardsFor(scenario),
      sheets,
      bag: run.bag,
      difficulty: view.pick.difficulty,
      runId: run.id,
    });
    MKH.store.put('tables', table);
    view.id = table.id;
    view.pane = 'board';
  }

  /* 탁자 밖의 눌림(펴기 · 이어 하기 · 지우기 · 접기 · 속 탭). 처리했으면 true. */
  function handleFrame(data) {
    if (data.t === 'open') {
      openTable();
    } else if (data.t === 'resume') {
      view.id = data.x;
    } else if (data.t === 'droptable') {
      MKH.store.remove('tables', data.x);
    } else if (data.t === 'fold') {
      view.id = '';
    } else if (data.tpane) {
      view.pane = data.tpane;
    } else if (data.difficulty) {
      view.pick.difficulty = data.difficulty;
    } else {
      return false;
    }
    return true;
  }

  function onClick(event) {
    const target = event.target.closest('button');
    if (!target) {
      return;
    }
    const data = target.dataset;
    const table = current();
    if (!handleFrame(data)) {
      if (data.testskill && table && table.test) {
        table.test.skill = data.testskill;
      } else if (table && ACTIONS[data.t]) {
        ACTIONS[data.t](table, data.x, data.y);
      } else {
        return;
      }
      MKH.store.put('tables', table);
    }
    draw();
  }

  function onChange(event) {
    if (event.target.id === 'tableRun') {
      view.pick.runId = event.target.value;
    } else if (event.target.id === 'tableScenario') {
      view.pick.scenarioId = event.target.value;
      draw();
    }
  }

  let ready = false;
  async function show() {
    if (!ready) {
      ready = true;
      root().innerHTML = '<section class="card"><p class="hint">조우 카드를 불러오는 중이에요.</p></section>';
      await MKH.data.loadEncounter();
      root().addEventListener('click', onClick);
      root().addEventListener('change', onChange);
      MKH.cardview.bindArt(root());
    }
    draw();
  }

  return { init: () => {}, show };
})();
