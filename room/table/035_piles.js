  /* ── 조각 035_piles.js — 더미 창에서 여러 장 고르기 · 한꺼번에 옮기기 ── */
  /* 12-23 22:11 망령 「덱 ui나 구조, 조작 더 개선」 · 12-19 22:55 시험방 제보 「옮기기 - 조우 덱에 섞기 4단계를 카드 장수 만큼 개노가다」:
     더미 창(room/deckview.js pileHtml)은 카드를 눌러 고르고 아래 줄에서 옮긴다. 한 장이면 전부터 있던 동작 그대로, 여러 장이면 아래 표의 갈 곳으로 한 조작에. */
  /* 자리 번호 → 꺼낼 곳(state 07_cards MOVE_FROM). */
  const PILE_SOURCES = {
    seatDeck: (index) => ({ from: 'seatDeck', seat: shownSeat(table()).id, index }),
    seatDiscard: (index) => ({ from: 'seatDiscard', seat: shownSeat(table()).id, index }),
    encTop: (index) => ({ from: 'deck', index }),
    aside: (index) => ({ from: 'aside', index }),
    encFind: (index) => ({ from: ui.encFind.entries[index].pile, index: ui.encFind.entries[index].index }),
  };

  /* 여러 장을 한 번에 할 수 있는 동작: [어디의 카드, 갈 곳]. 갈 곳이 빈 글이면 「어디로 옮길까요?」 창을 연다. */
  const MANY = {
    deckTake: ['seatDeck', 'hand'],
    deckTo: ['seatDeck', (prefix) => prefix],
    deckMove: ['seatDeck', ''],
    discardTake: ['seatDiscard', 'hand'],
    discardToDeck: ['seatDiscard', 'seatDeckTop'],
    discardToBottom: ['seatDiscard', 'seatDeckBottom'],
    discardMove: ['seatDiscard', ''],
    encTopTo: ['encTop', (prefix) => prefix],
    encTopMove: ['encTop', ''],
    encFindAside: ['encFind', 'aside'],
    encFindMove: ['encFind', ''],
    asideToDeck: ['aside', 'deckShuffle'],
    asideToPileOpen: ['aside', 'pileShuffle'],
    asidePlace: ['aside', 'attach'],
    asideMove: ['aside', ''],
  };

  function takesMany(action) {
    return Boolean(MANY[action]);
  }

  /* 여러 장을 옮긴 뒤 이어서 할 일: 덱을 보던 창은 다시 열고(맨 위로 · 밑으로), 조우 덱에서 찾아 꺼냈으면 덱을 섞는다. */
  const MANY_AFTER = {
    deckTo: () => ACTIONS.deckLook({ id: String(ui.deckLook) }),
    encTopTo: (count, prefix) => openEncTop(ui.encTop - (prefix === 'deckTop' ? 0 : count)),
  };

  function takeMany([action, , prefix], codes, picks) {
    const [where, to] = MANY[action];
    const dest = typeof to === 'function' ? to(prefix) : to;
    const many = picks.map((index) => Object.assign(PILE_SOURCES[where](index), { code: codes[index] }));
    if (!dest) {
      openMove(Object.assign({ many }, many[0]));
      return;
    }
    ui.move = Object.assign({ many }, many[0]);
    if (MOVE_DESTS.find(([key]) => key === dest)[2] !== 'seat') {
      moveTo(dest);
    } else {
      dialogs().close();
      change((next) => rules().moveCards(next, many, dest, shownSeat(next).id));
    }
    if (action === 'encFindAside' && ui.encFind.from !== 'discard') {
      change((next) => rules().shuffleEncounter(next, false));
    }
    if (MANY_AFTER[action]) {
      MANY_AFTER[action](many.length, prefix);
    }
  }

  /* 더미 창의 아래 줄 단추(또는 두 번 누르기): takes 의 몇째 일. */
  function takePicked(at) {
    const { codes, takes, picks = [] } = dialogs().pileArgs();
    const take = takes[at];
    if (!take || !picks.length) {
      return;
    }
    if (picks.length > 1) {
      takeMany(take, codes, picks);
      return;
    }
    const [action, , prefix] = take;
    run(action, { id: (prefix ? prefix + ':' : '') + picks[0] });
  }

  /* 카드를 누르면 고르고, 다시 누르면 푼다. 마우스로 두 번 누르면 첫째 일을 바로. */
  function pressPileCard(index, twice) {
    const { picks = [] } = dialogs().pileArgs();
    ui.opened = true;
    if (twice) {
      dialogs().editPile({ picks: [index] });
      ui.opened = false;
      takePicked(0);
      return;
    }
    dialogs().editPile({ picks: picks.includes(index) ? picks.filter((one) => one !== index) : picks.concat(index) });
  }

  function filterPile(edit) {
    ui.opened = true;
    dialogs().editPile({ filter: Object.assign({}, dialogs().pileArgs().filter, edit) });
  }

  /* 덱 창 · 조우 덱 창(room/deckview.js). */
  function openDeck() {
    const seat = shownSeat(table());
    openDialog('deck', { title: seat.name + '의 덱', seat, canSee: canSeeHand(seat), sideDecks: sideDeckItems(seat) });
  }

  function openEncounterDeck() {
    openDialog('encdeck', { enc: table().enc, drawer: shownSeat(table()) });
  }

