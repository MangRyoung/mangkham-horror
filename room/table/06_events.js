  /* ── 조각 06_events.js — 다시 여는 동작 · 끌어 놓기 표 DROPS · 눌림 · 그리기 · 들머리 ── */
  /* 창을 닫지 않고 같은 대상의 창을 다시 여는 동작(수치를 연달아 누르는 것). */
  const REOPEN = [
    'vehicleCartStep',
    'vehicleFacing',
    'vehicleForceLeave',
    'vehicleForceBoard',
    'vehicleBoard',
    'vehicleLeave',
    'vehicleDriver',
    'vehicleFlip',
    'agendaDoom',
    'actClues',
    'placeClue',
    'placeDoom',
    'placeFlood',
    'placeMark',
    'placeShroud',
    'placeAround',
    'enemySwarmAdd',
    'enemySwarmDrop',
    'placeReveal',
    'placeUnder',
    'enemyDamage',
    'enemyClue',
    'enemyRes',
    'placeFarm',
    'attachedClue',
    'attachedRes',
    'attachedDoom',
    'attachedToken',
    'attachedDamage',
    'attachedHorror',
    'attachedExhaust',
    'enemyDoom',
    'enemyMutation',
    'enemyMod',
    'agendaLimitBy',
    'enemyExhaust',
    'cardToken',
    'cardExhaust',
    'zoneFacedown',
    'attachedFacedown',
    'cardRelease',
    'sealPut',
    'sealBack',
    'sealMany',
  ];

  /* 창 안의 고르는 딱지(MKH.ui.chips 가 만든 data-…): [dataset 이름, 고른 값을 넣을 곳, 칸 이름, 다시 그릴 창] */
  const CHIPS = [
    ['setupDifficulty', () => dialogs().setupPick, 'difficulty', 'setup'],
    ['setupEdition', () => dialogs().setupPick, 'edition', 'setup'],
    ['setupRun', () => dialogs().setupPick, 'run', 'setup'],
    ['finishRun', () => dialogs().finishPick, 'run', 'finish'],
    ['setupHow', () => dialogs().setupPick, 'how', 'setup'],
    ['setupCarry', () => dialogs().setupPick.carry, 'how', 'setup'],
    ['bookRun', () => dialogs().bookPick, 'run', 'logbook'],
  ];

  function onChip(data) {
    const chip = CHIPS.find(([name]) => data[name] !== undefined);
    if (!chip) {
      return false;
    }
    const [name, target, field, kind] = chip;
    target()[field] = data[name];
    dialogs().open(kind, { table: table() });
    return true;
  }

  /* 탁자가 없을 때도 되는 동작(펴기 창). */
  const SETUP_ACTIONS = ['setupOpen', 'setupRef', 'setupBrowse', 'setupAnswer', 'setupSheet', 'setupGo', 'dialogClose'];

  /* 12-09 10:06 망령 「창 굳이 닫기 아니더라도 그냥 다른 빈 곳 클릭하면 닫히게」: 창 바깥(어두운 곳)을 누르면 닫는다.
     창 안에서 누른 채 바깥으로 끌고 나와 뗀 것(글 고르기)은 닫지 않게, 누르기 시작한 곳도 바깥이었는지 본다. */
  function outsideDialog(event) {
    const dialog = MKH.dom.byId('roomDialog');
    if (event.target !== dialog) {
      return false;
    }
    const rect = dialog.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
  }

  function onPress(event) {
    ui.pressedOutside = outsideDialog(event);
  }

  function onClick(event) {
    if (ui.pressedOutside && outsideDialog(event)) {
      run('dialogClose', {});
      return;
    }
    if (onOnePage(event)) {
      return;
    }
    /* 장소를 고르는 중이면 장소 위에 선 적 · 조사자 · 토큰을 눌러도 그 장소를 누른 것. */
    const spot = ui.placePick && event.target.closest('.place[data-id]');
    if (spot) {
      run('place', spot.dataset);
      return;
    }
    const target = event.target.closest(
      '[data-do], [data-setup-difficulty], [data-setup-edition], [data-setup-run], [data-finish-run], [data-setup-how], [data-setup-carry], [data-book-run]',
    );
    if (!target || target.disabled || onChip(target.dataset)) {
      return;
    }
    /* 더미 창의 카드는 마우스로 두 번 누르면 첫째 일을 바로(손가락은 잘못 두 번 닿기 쉬워 뺀다). */
    const twice = target.dataset.do === 'pilePick' && event.detail === 2 && event.pointerType === 'mouse';
    run(target.dataset.do, twice ? Object.assign({ twice: '1' }, target.dataset) : target.dataset);
  }

  /* 한 장 보기 종이 안의 눌림(카드 글 보기 · 닫기)은 js/sheetview.js 가 받는다. 받았으면 true. */
  function onOnePage(event) {
    if (!event.target.closest('.opsheet')) {
      return false;
    }
    if (MKH.sheetview.handle(event) === 'close') {
      run('dialogClose', {});
    }
    return true;
  }

  /* 동작 하나를 실행하고, 창을 다시 열지 닫을지 정한다. data = 눌린 것의 dataset 꼴({ id, by … }). */
  function run(action, data) {
    if (!ACTIONS[action] || (!table() && !SETUP_ACTIONS.includes(action))) {
      return;
    }
    ui.opened = false;
    ACTIONS[action](data);
    /* 12-28 단추를 마구 눌러 본 시험: 다시 여는 법이 없는 창(더미 · 손 카드)이 떠 있을 때 판의 − + 가 눌리면 여기서 멈췄다 — 그런 창은 닫는다. */
    if (REOPEN.includes(action) && dialogs().isOpen() && ui.focus && ui.focus.reopen) {
      ui.focus.reopen();
    } else if (!ui.opened && action !== 'dialogClose') {
      dialogs().close();
    }
  }

  /* 값을 적는 칸(view 의 numberInput): 적은 값과 전 값의 차이를 그 칸의 − + 동작에 넘긴다. 숫자가 아니면 전 값으로 되돌린다. */
  function onChange(event) {
    const field = event.target;
    /* 글을 적는 칸(카운터 이름): data-text 의 동작에 적은 글을 넘긴다. */
    if (field.dataset && field.dataset.text) {
      run(field.dataset.text, { id: field.dataset.id, text: field.value });
      return;
    }
    if (!field.dataset || !field.dataset.set) {
      return;
    }
    const was = Number(field.dataset.was);
    const typed = Math.round(Number(field.value));
    if (field.value === '' || Number.isNaN(typed) || typed === was) {
      field.value = was;
      return;
    }
    run(field.dataset.set, { id: field.dataset.id, by: String(typed - was) });
  }

  /* 끌어서 놓기의 표(room/drag.js): [끈 것, 놓은 자리] → 하는 일.
     손 카드 → 플레이 영역 = 내기(비용만큼 자원), 손 카드 → 판정 띠 = 판정에 올리기, 스탠디 → 장소 = 이동(행동 1 — 처음 서는 것이면 행동 없이),
     플레이 · 위협 영역의 카드 → 손 = 손으로 되돌리기 · → 버린 더미 = 버리기, 손 카드 → 버린 더미 = 버리기(12-09 09:10 망령 「올려둔 거 드래그로 손이나 버리기 영역으로」),
     덱 → 손 = 1장 뽑기(행동 없이 — 행동으로 뽑는 것은 「카드 뽑기」 단추. 12-09 09:09 망령 「덱은 드래그 해서 패로 가져오면 드로우」). */
  const DROPS = {
    'hand>play': (index) => {
      ui.focus = { index };
      changeSeat((seat, next) => playCard(next, seat, Number(cardOf(seat.hand[index]).cost) || 0));
    },
    'hand>test': (index) => commitFromHand(index),
    'zone>hand': (id) => changeSeat((seat, next) => rules().leaveZone(next, seat, ...id.split(':'), true)),
    'zone>discard': (id) => changeSeat((seat, next) => rules().leaveZone(next, seat, ...id.split(':'), false)),
    'hand>discard': (index) => changeSeat((seat, next) => rules().discardFromHand(next, seat, index)),
    /* 12-09 09:21 망령 「장소는 드래그로 위치를 좀 움직일 수 있어야 편하겠네」 · 「배치된 적들은 왜 드래그로 못 움직입니까」:
       장소 → 판의 빈 자리 = 그 칸으로, 장소 → 다른 장소 = 자리 맞바꾸기, 적 → 장소 = 그 장소로(교전 상대가 거기 없으면 교전이 풀린다). */
    'place>cell': (uid, unused, cell) =>
      change((next) => {
        const rows = Math.max(...next.places.map((place) => place.row)) + 1;
        const columns = Math.max(...next.places.map((place) => place.col)) + 1;
        const row = Math.min(Math.max(cell.row, -1), rows);
        const col = Math.min(Math.max(cell.col, -1), columns);
        if (!next.places.some((place) => place.row === row && place.col === col)) {
          Object.assign(rules().placeOf(next, uid), { row, col });
        }
      }),
    'place>place': (uid, otherUid) =>
      change((next) => {
        const mine = rules().placeOf(next, uid);
        const other = rules().placeOf(next, otherUid);
        const spot = { row: mine.row, col: mine.col };
        Object.assign(mine, { row: other.row, col: other.col });
        Object.assign(other, spot);
      }),
    'enemy>place': (uid, placeUid) =>
      change((next) =>
        rules().moveEnemyTo(
          next,
          next.enemies.find((item) => item.uid === uid),
          placeUid,
        ),
      ),
    /* 09:32 망령 「조우는 드래그해서 필드 장소에 부착하거나 플레이어 핸드, 혹은 위협 영역으로」: 공개한 조우 카드 → 장소 = 그 장소에 부착, → 손 줄 = 보고 있는 조사자의 손, → 위협 영역 = 그 조사자의 위협 영역.
       적은 뽑을 때 이미 판에 나와 있으므로 줄에서 치우기만 한다. */
    'hand>place': (index, placeUid) => changeSeat((seat, next) => rules().attachToPlace(next, seat, 'hand', index, placeUid)),
    'zone>place': (id, placeUid) => changeSeat((seat, next) => rules().attachToPlace(next, seat, ...id.split(':'), placeUid)),
    /* 12-10 08:44 망령: 장소에 부착한 카드(id 「장소:차례」) → 보고 있는 조사자의 플레이 · 위협 영역 · 승점 더미 · 다른 장소. */
    'attached>play': (id) => changeSeat((seat, next) => rules().takeAttached(next, seat, ...attachedRef(next, id))),
    'attached>threat': (id) => changeSeat((seat, next) => rules().takeAttached(next, seat, ...attachedRef(next, id), 'threat')),
    'attached>victory': (id) => change((next) => rules().moveAttached(next, ...attachedRef(next, id), 'victory')),
    'attached>encdiscard': (id) => change((next) => rules().moveAttached(next, ...attachedRef(next, id), 'discard')),
    'attached>place': (id, placeUid) => {
      if (id.split(':')[0] !== placeUid) {
        change((next) => rules().moveAttached(next, ...attachedRef(next, id), placeUid));
      }
    },
    'shown>place': (index, placeUid) => change((next) => rules().shownTo(next, index, 'place', placeUid)),
    /* 12-21 15:43 망령 「보드에서 드래그 제대로 안되는 것 같고」(어둠의 피조물을 적 위에 끌어 놓았더니 그 장소에 붙었다): 판의 적 위에 놓으면 그 적에 붙인다 —
       공개한 조우 카드 · 플레이/위협 영역 카드 · 장소에 붙은 카드. 손 카드는 전처럼 장소에(적에 붙이며 내기는 손 카드 창 — 비용 · 행동을 묻는다). */
    'shown>enemy': (index, uid) => change((next) => rules().shownToCard(next, index, 'enemy:' + uid)),
    'zone>enemy': (id, uid) => changeSeat((seat, next) => rules().zoneToCard(next, seat, ...id.split(':'), 'enemy:' + uid)),
    'attached>enemy': (id, uid) =>
      change((next) => {
        const [place, index] = attachedRef(next, id);
        rules().placeAttachedToCard(next, place.uid, index, 'enemy:' + uid);
      }),
    'shown>hand': (index) => changeSeat((seat, next) => rules().shownTo(next, index, 'hand', seat.id)),
    'shown>threat': (index) => changeSeat((seat, next) => rules().shownTo(next, index, 'threat', seat.id)),
    /* 12-19 20:16 공개한 조우 카드를 주요사건 · 주요목적 칸에 끌어 놓으면 그 장에 붙인다. */
    'shown>thread': (index, deckName) => change((next) => rules().shownTo(next, index, 'thread', deckName)),
    'hand>threat': (index) => DROPS['hand>play'](index),
    'shown>encdiscard': (index) => change((next) => rules().shownToDiscard(next, index)),
    /* 12-15 15:19 망령: 판의 적 → 조우 버린 더미. */
    'enemy>encdiscard': (uid) => change((next) => rules().discardEnemy(next, uid)),
    'shown>encdeck': (index) => change((next) => rules().shownToDeck(next, index)),
    /* 12-19 20:26 망령 「카드 드래그해서 바로 버리는 기능 조우 덱에도」: 조우 덱 → 조우 버린 더미 = 맨 위 1장 버리기(여러 장은 조우 덱 메뉴). */
    'encdeck>encdiscard': () => change((next) => rules().discardEncounterTop(next, 1)),
    /* 12-09 09:29 ~ 09:30 망령 「버린 더미도 드래그로 손으로 … 패 / 버린 더미에서 덱으로 … 버린 더미 맨 위 카드 드래그로」: 버린 더미에서 끄는 것은 맨 위 카드. 덱에 놓으면 맨 위로(맨 아래는 창의 단추). */
    'discard>hand': () => changeSeat((seat, next) => rules().takeFromPile(next, seat, 'discard', seat.discard.length - 1)),
    'discard>deck': () => changeSeat((seat, next) => rules().toDeck(next, seat, 'discard', seat.discard.length - 1, false)),
    'hand>deck': (index) => changeSeat((seat, next) => rules().toDeck(next, seat, 'hand', index, false)),
    'deck>hand': () => changeSeat((seat, next) => rules().drawCard(next, seat)),
    /* 12-19 20:15 망령 「덱탑 드래그해서 묘지로 보낼 수 있게」: 덱 → 버린 더미 = 맨 위 1장 버리기(여러 장은 덱 메뉴). */
    'deck>discard': () => changeSeat((seat, next) => rules().discardDeckTop(next, seat, 1)),
    'seat>place': (seatId, placeUid) => {
      if (table().seats[seatId].at !== placeUid) {
        change((next) => rules().moveSeat(next, next.seats[seatId], placeUid, true));
      }
    },
  };

  /* 부착한 카드의 끌기 id(「장소 uid:차례」) → [장소, 차례]. */
  function attachedRef(next, id) {
    const [uid, index] = id.split(':');
    return [rules().placeOf(next, uid), Number(index)];
  }

  /* 적 위에 놓을 수 있는 종류(DROPS 의 「…>enemy」 줄) · 장소를 끌어 옮겨도 되는 때(「장소 옮기기」를 켰거나 Shift — 아니면 장소를 잡고 끌면 판이 넘어간다 startPan). */
  const ON_ENEMY = ['shown', 'zone', 'attached'];
  const movesPlaces = (event) => Boolean(ui.movePlaces || event.shiftKey);

  /* 끈 것의 id 가 차례 번호인 종류(손 · 공개한 조우 카드). */
  const NUMBERED_DRAGS = ['hand', 'shown'];

  function onDrop(piece, spot) {
    const drop = DROPS[piece.kind + '>' + spot.drop];
    if (drop && host().canAct()) {
      drop(NUMBERED_DRAGS.includes(piece.kind) ? Number(piece.id) : piece.id, spot.id, spot.cell);
    }
  }

  /* Ctrl + Z = 되돌리기, Ctrl + Y · Ctrl + Shift + Z = 되돌리기 취소(글 칸에 쓰는 중이면 그 칸의 것 그대로). */
  function onUndoKey(event) {
    const typing = event.target.matches && event.target.matches('input,textarea,select,[contenteditable]');
    if (!(event.ctrlKey || event.metaKey) || typing || !table()) {
      return;
    }
    const key = event.key.toLowerCase();
    if (key === 'z' && !event.shiftKey) {
      event.preventDefault();
      undoLast();
    } else if (key === 'y' || (key === 'z' && event.shiftKey)) {
      event.preventDefault();
      redoLast();
    }
  }

  function onInput(event) {
    if (event.target.dataset.pilefind) {
      dialogs().findInPile(event.target.value);
    } else if (event.target.dataset.encfind) {
      refilterEncounterSearch(event.target);
    } else if (event.target.dataset.colfind || event.target.dataset.swapfind) {
      refilterCollection(event.target);
    } else if (event.target.id === 'setupQuery') {
      dialogs().filterScenarios(event.target.value);
    } else if (event.target.id === 'finishResolution') {
      dialogs().finishPick.resolution = event.target.value;
    } else if (event.target.id === 'finishNotes') {
      dialogs().finishPick.notes = event.target.value;
    }
  }

  function init() {
    const frame = root().parentNode;
    frame.addEventListener('pointerdown', onPress);
    frame.addEventListener('click', onClick);
    frame.addEventListener('input', onInput);
    frame.addEventListener('change', onChange);
    MKH.tabledrag.init(frame, onDrop, { allow: (kind, event) => kind !== 'place' || movesPlaces(event), onEnemy: (kind) => ON_ENEMY.includes(kind) });
    MKH.tablepeek.init(frame);
    MKH.cardview.bindArt(MKH.dom.byId('roomDialog'));
    MKH.logbook.bind(MKH.dom.byId('roomDialog'), editBook, splitBook, drawBook);
    MKH.dom.byId('roomDialog').addEventListener('cancel', (event) => {
      dialogs().onCancel(event);
      if (!event.defaultPrevented) {
        event.preventDefault();
        run('dialogClose', {});
      }
    });
    frame.addEventListener('wheel', onWheel, { passive: false });
    frame.addEventListener('pointerdown', startPan);
    frame.addEventListener('keydown', onUndoKey);
    window.addEventListener('resize', scheduleRefit);
    if (window.ResizeObserver) {
      new ResizeObserver(scheduleRefit).observe(root());
    }
  }

  /* 12-14: 탁자 밖(웹툴 시트 탭 · RP 아래 띠 — room/web.js)에서 동작 하나를 부른다. 탁자가 아직 없으면 아무것도 안 한다. */
  function act(name, data = {}) {
    if (table() && ACTIONS[name]) {
      ACTIONS[name](data);
    }
  }

  return { init, show, act, onAtlas, takesMany };
})();
