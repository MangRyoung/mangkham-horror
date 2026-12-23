  /* ── 조각 05_actions.js — 동작 표 ACTIONS ── */
  /* 12-09 09:09 망령 「살펴보기는 덱 맨 위에서 X 장을 보고 ~ 같은 식이 많으니」: 덱 살펴보기에서 고르는 장수(카드 효과에 흔한 수). 덱보다 많은 수는 빼고 「덱 전체」를 덧붙인다. */
  const LOOK_COUNTS = [1, 2, 3, 5, 6, 9, 12];
  /* 12-19 20:15 덱 메뉴 「맨 위에서 n장 버리기」의 장수. */
  const MILL_COUNTS = [1, 2, 3, 4, 5, 6, 8, 10];

  /* 동작 표: data-do → (data = 눌린 것의 dataset). 표에 없는 동작은 무시한다. */
  const ACTIONS = {
    zoom: (data) => openDialog('zoom', { code: data.id }),
    seatOnePage: (data) => openDialog('onepage', { id: data.id }),
    zoomBack: (data) => openDialog('zoom', { code: data.id, back: true }),
    /* 닫으면 미뤄 둔 고르기 창(캠페인 안내 뒤의 붙일 카드 고르기 등)을 바로 띄운다 — 12-17 03:51. */
    dialogClose: () => {
      dialogs().close();
      afterClose();
    },
    dialogBack: () => {
      dialogs().back();
      ui.opened = dialogs().isOpen();
    },
    setupOpen: () => openSetup(),
    setupRef: (data) => {
      Object.assign(dialogs().setupPick, { ref: data.id, answers: {}, run: '', how: '', query: '', browse: false });
      openDialog('setup');
    },
    setupBrowse: () => {
      dialogs().setupPick.browse = true;
      openDialog('setup');
    },
    setupAnswer: (data) => {
      const pick = dialogs().setupPick;
      pick.answers[data.id] = MKH.roomscene.questions(pick.ref, pick.edition).find((ask) => ask.key === data.id).answers[Number(data.by)];
      openDialog('setup');
    },
    setupSheet: (data) => {
      toggleSetupSheet(data.id);
      openDialog('setup');
    },
    /* 서막에서 유지할 자산 하나. 고른 것을 다시 누르면 아무것도 유지하지 않는다. */
    setupKeep: (data) => {
      const kept = (dialogs().setupCarry() || { keep: {} }).keep[data.id];
      dialogs().setupPick.carry.keep[data.id] = kept === data.uid ? '' : data.uid;
      openDialog('setup');
    },
    setupGo,
    tableMenu: () => openDialog('menu', { table: table() }),
    guideOpen: () => openGuide(false),
    partPick,
    prepWrite,
    chatDock: () => MKH.room.toggleChatDock(),
    motionCycle: () => {
      MKH.app.status('움직임: ' + MKH.tablefx.cycleMotion());
      show();
    },
    sayToggle: () => {
      MKH.host.sayToggle();
      show();
    },
    standPick: (data) => MKH.host.standSet(shownSeat(table()).id, Number(data.id)),
    emote: (data) => MKH.host.emote(shownSeat(table()).id, data.id),
    soundToggle: () => MKH.app.status(MKH.tablesound.toggle() ? '효과음을 켰어요.' : '효과음을 껐어요.'),
    asideOpen: () =>
      openDialog('pile', {
        title: '따로 둔 카드',
        codes: table().aside,
        takes: [
          ['asidePick', '판에 놓기'],
          ['asidePlace', '장소에 놓기'],
          ['asideToPileOpen', '더미로'],
          ['asideToDeck', '조우 덱에 섞기'],
          ['asideMove', '옮기기…'],
        ],
        note: '장소는 놓을 칸을, 적은 나타날 장소를 골라요. 「장소에 놓기」는 이야기 자산 등을 장소에 둬요. 더미에서 뽑았다가 아닌 카드는 「더미로」 되돌려요.',
        head: asideHead(),
      }),
    asidePlace: (data) => {
      ui.move = { from: 'aside', index: Number(data.id), code: table().aside[Number(data.id)] };
      moveTo('attach');
    },
    asideSetDeckOpen: () => choose('어느 조우 세트를 조우 덱에 섞을까요? (따로 둔 카드 · 더미 모두)', 'asideSetDeck', asideSetItems(false)),
    asideSetDeck: (data) => {
      dialogs().close();
      change((next) => rules().asideSetsIntoDeck(next, [data.id]));
    },
    asideSetSpawnOpen: () => choose('어느 조우 세트에서 무작위 적을 꺼낼까요?', 'asideSetSpawn', asideSetItems(true)),
    asideSetSpawn: (data) =>
      pickPlace('무작위 적이 나올 장소를 판에서 눌러 주세요.', (next, placeUid) =>
        rules().asideSetSpawn(next, [data.id], rules().placeOf(next, placeUid)),
      ),
    asideToPileOpen: (data) => {
      ui.focus = { index: Number(data.id) };
      choose(
        '어느 더미에 넣을까요? (넣고 섞어요)',
        'asideToPile',
        (table().piles || []).map((pile) => [pile.name, pile.name.replace(/_/g, ' ')]).concat([[NEW_PILE, '새 더미']]),
      );
    },
    asideToPile: (data) => change((next) => rules().asideToPile(next, ui.focus.index, data.id)),
    asideToDeck: (data) => change((next) => rules().asideToDeck(next, Number(data.id))),
    asidePick: (data) => pickAside(Number(data.id)),
    manualAct: (data) => {
      dialogs().close();
      changeActor((seat, next) => rules().manualAct(next, seat, data.id));
    },
    asideAssetTo: (data) => {
      const index = ui.focus.index;
      if (data.id === 'place') {
        ui.move = { from: 'aside', index, code: table().aside[index] };
        moveTo('attach');
        return;
      }
      ACTIONS.asideGiveOpen({ id: String(index) });
    },
    asideGiveOpen: (data) => {
      ui.asideGive = true;
      pickAside(Number(data.id));
      ui.asideGive = false;
    },
    victoryOpen: () => openPile('승점 더미', table().victory, [['victoryMove', '옮기기…']]),
    /* 12-20 16:28 망령 「시나리오 조작도 검토」: 따로 둔 주요사건 · 주요목적(다른 판 · 특수 장)을 덱에 넣거나 지금 장과 바꾸기 — 따로 둔 것이 없으면 보유 카드 찾기. */
    threadAddOpen: (data) => {
      const type = rules().isAgendaDeck(data.id) ? 'agenda' : 'act';
      const picks = table()
        .aside.map((code, index) => ({ code, index }))
        .filter((item) => cardOf(item.code).type_code === type);
      if (!picks.length) {
        openCollection('');
        MKH.app.status('따로 둔 ' + (type === 'agenda' ? '주요사건' : '주요목적') + '이 없어요. 이름으로 찾아 「옮기기…」로 넣어 주세요.');
        return;
      }
      ui.threadPicks = picks.map((item) => item.index);
      openPile(
        '따로 둔 ' + (type === 'agenda' ? '주요사건' : '주요목적'),
        picks.map((item) => item.code),
        [['threadPickMove', '옮기기… (다음 장으로 · 지금 장과 바꾸기)']],
        '보유 카드에 있는 다른 장은 탁자 메뉴 「보유 카드에서 찾아 들이기」로 찾아 같은 「옮기기…」로 넣어요.',
      );
    },
    /* 12-22 21:29 손 조작 빈 곳(025_manual · state 0798_manual_hands). */
    shownMove: () => {
      const item = rules().shownList(table())[ui.focus.index];
      openMove({ from: 'shown', index: ui.focus.index, code: item.code });
    },
    attachedMoveCard: () => {
      const { uid, attached } = ui.focus;
      const item = rules().placeOf(table(), uid).attach[attached];
      openMove({ from: 'placeAttached', uid, index: attached, code: item.code || item });
    },
    threadAttachedMove: () => {
      const uid = ui.focus.threadCard;
      openMove({ from: 'threadAttached', uid, code: rules().threadAttached(table(), uid).item.code });
    },
    cardAttachedMove: () => {
      const { host: target, attached } = ui.focus;
      openMove({ from: 'hostAttached', host: target, index: attached, code: rules().cardHost(table(), target).attached[attached].code });
    },
    sideDeckMove: (data) => {
      const { seat, name } = ui.sideDeck;
      const index = Number(data.id);
      openMove({ from: 'sideDeck', seat, name, index, code: table().seats[seat].sideDecks[name][index] });
    },
    zoneTagOpen: () => {
      ui.tagging = ui.focus.uid;
      ui.focus.reopen();
    },
    zoneFacedown: () => changeSeat((seat, next) => rules().toggleFacedown(next, focusItem(next))),
    attachedFacedown: () => change((next) => rules().facedownAttached(next, focusPlace(next), ui.focus.attached)),
    mixDeck: (data) => openMixCount(data.id),
    mixCount: (data) => mixCardIn(Number(data.id)),
    placeMoreOpen: openPlaceMore,
    placeMoreDo: (data) => PLACE_MORE[data.id](),
    placeMix: (data) => {
      dialogs().close();
      change((next) => rules().mixPlaces(next, data.id));
    },
    miniMoveKind: (data) => pickMiniPlace(data.id === '안 봄' ? '' : data.id),
    miniOpen: (data) => (ui.miniPick ? finishMiniPick(data.id) : openMini(data.id)),
    miniDo: (data) => {
      dialogs().close();
      MINI_DOES[data.id](ui.miniId);
    },
    shadeOpen: (data) => openShade(Number(data.id)),
    shadeDo: (data) => shadeDo(data.id),
    enemyHide: () => change((next) => rules().hideFoe(next, ui.focus.uid, actor(next))),
    keysOpen: openKeys,
    keyPick: (data) => pickKey(data.id),
    keyNew: (data) => openKeyTo(null, data.id),
    keyTo: (data) => moveKeyTo(data.id),
    layTokenOpen: () => openLayToken(),
    sealOpen: (data) => openSeals(data.id),
    sealPut: (data) => change((next) => rules().sealAt(next, data.id, data.token)),
    sealBack: (data) => change((next) => rules().liftToken(next, data.id, Number(data.by))),
    sealMany: (data) => change((next) => rules().sealMany(next, data.id, data.by)),
    sealSpend: (data) => thenDecide(() => change((next) => rules().spendSeal(next, data.id, Number(data.by)))),
    laidTokenBack: (data) => {
      ui.opened = true;
      change((next) => rules().liftToken(next, data.id, Number(data.by)));
    },
    memoAdd: () => {
      dialogs().close();
      change((next) => rules().addMemo(next));
    },
    memoText: (data) => change((next) => rules().renameMemo(next, data.id, data.text)),
    threadPickMove: (data) => ACTIONS.asideMove({ id: String(ui.threadPicks[Number(data.id)]) }),
    asideMove: (data) => openMove({ from: 'aside', index: Number(data.id), code: table().aside[Number(data.id)] }),
    /* 12-20 16:05 손 조작 빈 곳: 조사자의 손 · 버린 더미 · 덱 · 영역의 카드와 판의 장소도 「옮기기…」(state.js MOVE_FROM). */
    handMove: () => {
      const seat = shownSeat(table());
      openMove({ from: 'seatHand', seat: seat.id, index: ui.focus.index, code: seat.hand[ui.focus.index] });
    },
    discardMove: (data) => {
      const seat = shownSeat(table());
      openMove({ from: 'seatDiscard', seat: seat.id, index: Number(data.id), code: seat.discard[Number(data.id)] });
    },
    /* 12-20 덱 살펴보기에서 순서 바꾸기 — 맨 위로를 차례대로 누르면 마지막에 누른 것이 맨 위. 누를 때마다 같은 장수로 다시 그린다. */
    deckTo: (data) => {
      const seat = shownSeat(table());
      const [dest, index] = data.id.split(':');
      change((next) => rules().moveCard(next, { from: 'seatDeck', seat: seat.id, index: Number(index) }, dest, seat.id));
      ACTIONS.deckLook({ id: String(ui.deckLook) });
    },
    deckMove: (data) => {
      const seat = shownSeat(table());
      openMove({ from: 'seatDeck', seat: seat.id, index: Number(data.id), code: seat.deck[Number(data.id)] });
    },
    zoneMove: () => {
      const seat = shownSeat(table());
      const item = rules().zoneItem(seat, ui.focus.zone, ui.focus.uid);
      openMove({ from: 'zone', seat: seat.id, zone: ui.focus.zone, uid: item.uid, code: item.code });
    },
    sideMove: () => {
      const item = (table().agendaSide || []).find((entry) => entry.uid === ui.focus.side);
      openMove({ from: 'side', uid: item.uid, code: item.code });
    },
    placePileAroundOpen: () => {
      ui.aroundPlace = focusPlace(table()).uid;
      choose(
        '어느 더미의 맨 위 카드를 놓을까요?',
        'placePileAround',
        table()
          .piles.filter((pile) => pile.codes.length)
          .map((pile) => [pile.name, pileLabel(pile.name) + ' (' + pile.codes.length + '장)']),
        '위 · 아래 · 왼쪽 · 오른쪽 차례로, 차 있는 칸은 건너뛰어요.',
      );
    },
    placePileAround: (data) => change((next) => rules().pileAroundPlace(next, data.id, ui.aroundPlace)),
    placePursuitStart: () => change((next) => rules().setPursuitStart(next, focusPlace(next).uid)),
    placeMoveCard: () => {
      const place = focusPlace(table());
      openMove({ from: 'place', uid: place.uid, code: place.code });
    },
    victoryMove: (data) => openMove({ from: 'victory', index: Number(data.id), code: table().victory[Number(data.id)] }),
    collectionMove: (data) => openMove({ from: 'collection', code: ui.collection[Number(data.id)] }),
    collectionOpen: () => openCollection(''),
    moveTo: (data) => moveTo(data.id),
    moveSeat: (data) => {
      dialogs().close();
      change((next) => rules().moveCard(next, ui.move, ui.moveDest, data.id));
    },
    movePile: (data) => {
      dialogs().close();
      change((next) => rules().moveCard(next, ui.move, ui.moveDest, data.id));
    },
    encFindMove: (data) => {
      const entry = ui.encFind.entries[Number(data.id)];
      openMove({ from: entry.pile, index: entry.index, code: entry.code });
    },
    pileMove: (data) => {
      const name = ui.focus.pile;
      openMove({ from: 'pile', name, index: Number(data.id), code: table().piles.find((pile) => pile.name === name).codes[Number(data.id)] });
    },
    enemyPursuit: () => change((next) => rules().toPursuit(next, focusEnemy(next).uid)),
    pursuitOpen: () => openPursuit(),
    pursuitHere: (data) => {
      const seat = actor(table());
      const one = (table().pursuit || [])[Number(data.id)];
      if (!seat || !one || !seat.at) {
        MKH.app.status('판에 선 조사자가 없어요.');
        return;
      }
      change((next) => rules().fromPursuit(next, one.uid, seat.at, seat.id));
    },
    pursuitPlace: (data) => {
      const one = (table().pursuit || [])[Number(data.id)];
      if (one) {
        pickPlace(MKH.text.josa('「' + cardOf(one.code).name + '」을(를) 출현시킬 장소를 판에서 눌러 주세요.'), (next, placeUid) =>
          rules().fromPursuit(next, one.uid, placeUid),
        );
      }
    },
    pursuitDiscard: (data) =>
      change((next) => {
        const one = (next.pursuit || [])[Number(data.id)];
        if (one) {
          next.pursuit = next.pursuit.filter((item) => item !== one);
          rules().shedAttached(next, one);
          next.enc.discard.push(one.code);
          rules().log(next, '추격 영역의 「' + cardOf(one.code).name + '」을(를) 조우 버린 더미로 버렸어요.');
        }
      }),
    pursuitMove: (data) => {
      const index = Number(data.id);
      openMove({ from: 'pursuit', index, code: table().pursuit[index].code });
    },
    enemyMoveAny: () => {
      const enemy = focusEnemy(table());
      openMove({ from: 'enemy', uid: enemy.uid, code: enemy.code });
    },
    threadJumpOpen: (data) => openJump(data.id),
    threadJump: (data) => {
      dialogs().close();
      change((next) => rules().jumpThread(next, ui.jumpDeck, Number(data.id)));
    },
    referenceOpen: () => openDialog('zoom', { code: rules().refFace(table()).code }),
    finishOpen: openFinish,
    ...ATLAS_ACTIONS,
    interludeList: openInterludeList,
    interludeOpen: (data) => openInterlude(data.id),
    storyAnswer,
    packPick,
    packsOpen: openPacks,
    askGo,
    interludeRun: (data) => change((next) => (next.interlude = Object.assign({}, next.interlude, { run: data.id }))),
    /* 두 갈래 막간(room/pairview.js): 좁은 칸에서 갈래 바꾸기 · 아직 안 고른 물음으로 가기. */
    pairTab: (data) => {
      ui.pairTab = data.id;
      show();
    },
    pairJump: (data) => {
      const ask = root().querySelector(`.pwside[data-side="${data.id}"] .stask:not(.picked), .pwside[data-side="${data.id}"] .stgive:not(.picked)`);
      if (ask) {
        ask.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    },
    interludeFold: () => {
      ui.interludeFold = !ui.interludeFold;
      show();
    },
    interludeClose: () => change((next) => rules().closeInterlude(next)),
    entryList: openEntryList,
    interludeWrite: writeInterlude,
    midOpen: (data) => openMiddle(data.id),
    midWrite: writeMiddle,
    logbookOpen: openLogbook,
    finishXp: (data) => {
      const pick = dialogs().finishPick;
      const before = pick.xp;
      pick.xp = step(pick.xp, data.by);
      /* 결말의 보너스가 더해져 있을 수 있어 같은 값으로 덮지 않고 바뀐 만큼만 옮긴다. */
      Object.values(pick.seats).forEach((row) => (row.xp = step(row.xp, pick.xp - before)));
      openDialog('finish', { table: table() });
    },
    finishResolutionPick: (data) => {
      pickResolution(data.id);
      openDialog('finish', { table: table() });
    },
    /* 끝내기 창의 「결말 글 읽기」. */
    finishTold: () => {
      const pick = dialogs().finishPick;
      pick.told = !pick.told;
      openDialog('finish', { table: table() });
    },
    finishSeatXp: (data) => stepSettle('xp', data),
    finishCard,
    finishSeatBody: (data) => stepSettle('physical', data),
    finishSeatMind: (data) => stepSettle('mental', data),
    finishSeatFate: (data) => {
      const row = dialogs().finishPick.seats[data.id];
      row.fate = { '': 'killed', killed: 'insane', insane: '' }[row.fate || ''];
      openDialog('finish', { table: table() });
    },
    finishNext,
    valeGo,
    finishGo,
    seatAddOpen: openSeatAdd,
    seatAdd: (data) => {
      const sheet = MKH.store.get('sheets', data.id);
      change((next) => rules().addSeat(next, sheet));
      host().putSpeakers([sheet]);
    },
    seatRemoveOpen: () =>
      openTargets('seatRemove', '', whoTargets(rules().seatList(table())), { title: '조사자 내리기', hint: '탁자에서 내릴 조사자를 눌러 주세요.' }),
    seatRemove: (data) => change((next) => rules().removeSeat(next, data.id)),
    leadOpen: () =>
      openTargets('leadPick', '', whoTargets(rules().seatList(table())), {
        title: '대표 조사자 바꾸기',
        hint: '대표 조사자가 될 조사자를 눌러 주세요.',
      }),
    leadPick: (data) => change((next) => rules().setLead(next, data.id)),
    /* 12-21 손 조작 넷: 단계 · 라운드 고치기, 무작위 고르기, 자산의 피해 · 공포 옮기기. */
    phaseFixOpen: () =>
      choose(
        '단계 · 라운드 손으로 고치기 — 지금 라운드 ' + table().round + ' · ' + rules().PHASES[table().phase] + ' 단계',
        'phaseFix',
        rules()
          .PHASES.map((name, index) => ['phase:' + index, name + ' 단계로' + (index === table().phase ? ' (지금)' : '')])
          .concat([
            ['round:-1', '라운드 수 −1'],
            ['round:1', '라운드 수 +1'],
          ]),
        '「다음 단계」를 잘못 눌렀을 때 쓰는 곳이에요. 단계가 하는 일(파멸 · 정비 · 강제 효과)은 하지 않고 표시만 바꿔요 — 이미 생긴 일은 되돌리기나 − + 로 고쳐 주세요.',
      ),
    phaseFix: (data) => {
      const [kind, value] = data.id.split(':');
      dialogs().close();
      change((next) => (kind === 'phase' ? rules().setPhaseByHand(next, Number(value)) : rules().setRoundByHand(next, Number(value))));
    },
    randomOpen: () =>
      choose(
        '무엇을 무작위로 고를까요?',
        'randomPick',
        rules().randomPickKinds(),
        '고른 것은 기록 · 채팅에 남아요. 탁자는 바꾸지 않아요 — 고른 뒤의 일은 손으로.',
      ),
    randomPick: (data) => {
      dialogs().close();
      let picked = '';
      change((next) => (picked = rules().randomPick(next, data.id, actor(next))));
      MKH.app.status(picked ? '무작위 — 「' + picked + '」' : '무작위로 고를 것이 없어요.');
    },
    cardHurtMoveOpen: (data) => {
      const [id, kind] = data.id.split('|');
      const uid = id.split(':')[1];
      ui.hurtMove = { seat: shownSeat(table()).id, uid, kind };
      openTargets('cardHurtMove', '', rules().hurtMoveTargets(table(), kind, uid), {
        title: (kind === 'damage' ? '피해' : '공포') + ' 1 옮기기',
        hint: '받을 조사자나 자산을 눌러 주세요.',
      });
    },
    cardHurtMove: (data) => {
      const move = ui.hurtMove;
      dialogs().close();
      change((next) => rules().moveHurt(next, next.seats[move.seat], move.uid, move.kind, data.id));
      if (ui.focus && ui.focus.reopen) {
        ui.focus.reopen();
      }
    },
    tableClear: () => choose('탁자를 치울까요?', 'tableClearYes', [['yes', '치우기 — 판 · 덱 · 손이 모두 사라져요']]),
    finishDiscard: () =>
      choose(
        '기록 없이 탁자를 비울까요?',
        'tableClearYes',
        [['yes', '비우기 — 캠페인 진행에 아무것도 적지 않고, 판 · 덱 · 손이 모두 사라져요(되돌릴 수 없어요)']],
        '진행에 결과를 남기려면 「닫기」로 닫고 「진행에 적기」를 눌러 주세요.',
      ),
    tableClearYes: () => {
      host().clear();
      dialogs().close();
      show();
    },
    threadOpen: (data) => openThread(data.id),
    advance: (data) => {
      const flipped = table()[data.id].codes[table()[data.id].at];
      change((next) => rules().advance(next, data.id));
      offerGive(flipped);
      offerFlip();
    },
    forkOpen: (data) => openFork(data.id),
    forkPick: (data) => {
      const [deckName, code] = data.id.split('|');
      change((next) => rules().chooseFork(next, deckName, code));
      dialogs().close();
    },
    actSwap: (data) => change((next) => rules().swapAct(next, data.id)),
    flipBranchOpen: () => openFlipBranch(),
    flipBranch: (data) => {
      const [question, option] = String(data.by).split(':').map(Number);
      change((next) => rules().flipBranchRun(next, data.id, question, option));
      dialogs().close();
      offerGive('');
    },
    flipOpen: (data) => {
      if (data.id && !table().flipChoice) {
        change((next) => rules().openFlip(next, data.id));
      }
      offerFlip();
    },
    flipChoose: (data) => change((next) => flipLine(next, Number(data.id))),
    flipLater: () => change((next) => rules().dismissFlip(next)),
    retreat: (data) => change((next) => rules().retreat(next, data.id)),
    actClues: (data) => change((next) => (next.act.clues = step(next.act.clues || 0, data.by))),
    payOpen: () => {
      if (rules().payBlocker(table())) {
        MKH.app.status(MKH.data.traitName(rules().payBlocker(table())) + ' 적이 판에 있어 단서를 낼 수 없어요(주요목적 글).');
        return;
      }
      ui.pay = rules().payDefault(table());
      openPay();
    },
    payBy: (data) => {
      const limit = table().seats[data.id].clues;
      ui.pay[data.id] = Math.min(limit, step(ui.pay[data.id] || 0, data.by));
      openPay();
    },
    payGo: (data) => {
      change((next) => {
        const paid = rules().payClues(next, ui.pay);
        const line = says().lastLog('단서 지불', next);
        if (paid && data.id === 'advance') {
          rules().advance(next, 'act');
        }
        return line;
      });
      offerFlip();
    },
    agendaDoom: (data) => change((next) => doomChange(next, next[data.id || 'agenda'], data.by, data.id || 'agenda')),
    trackWards: (data) => change((next) => rules().changeWards(next, data.id, Number(data.by))),
    nextPhase: () => thenDecide(() => change(nextPhase)),
    askOpen: (data) => openAsk(data.id),
    giveAskOpen: (data) => ACTIONS.asideGiveOpen({ id: String(table().aside.indexOf(data.id)) }),
    decideOpen: (data) => openDecide(data.id),
    woundStep: stepWounds,
    woundHub: (data) => openWounds(ui.wounds.id, { hub: data.id, moves: {} }),
    woundReset: () => openWounds(ui.wounds.id, { hub: ui.wounds.draft.hub, moves: {} }),
    woundDone: () => settleWounds(ui.wounds.draft),
    decidePick: pickDecide,
    attachOpen: (data) => openAttachPick(data.id),
    sideTake: (data) => {
      let at = -1;
      change((next) => {
        at = rules().sideTake(next, data.id);
      });
      if (at >= 0) {
        ui.shown = data.id;
        openHandCard(at);
      }
    },
    sideBuryPick: (data) => {
      const pick = ui.focus.sideBury;
      change((next) => rules().sideBury(next, pick.seatId, pick.name, pick.indexes[Number(data.id)]));
    },
    attachPick: (data) => {
      const [seatId, uid] = ui.focus.attachAsk.split('|');
      change((next) => rules().attachPick(next, seatId, uid, Number(data.id)));
      openAttachPick(ui.focus.attachAsk);
    },
    attachDone: () => {
      const [seatId, uid] = ui.focus.attachAsk.split('|');
      change((next) => rules().attachDone(next, seatId, uid));
    },
    cardAttachedPlay: playAttached,
    attachedCards: (data) => openAttachedCards(data.id),
    attachedPlayAt: (data) => {
      ui.focus.attached = ui.focus.indexes[Number(data.id)];
      playAttached();
    },
    attachedCardAt: (data) => openAttachedCard(ui.focus.host + '|' + ui.focus.indexes[Number(data.id)]),
    hostAttachedHand: (data) => change((next) => rules().detachCard(next, ui.focus.host, Number(data.id), true)),
    marketBuy: (data) => {
      const [seatId, uid] = ui.focus.host.split(':');
      change((next) => rules().marketBuy(next, seatId, uid, Number(data.id), ui.focus.peeked));
    },
    marketPass: () => {
      const [seatId, uid] = ui.focus.host.split(':');
      change((next) => rules().marketBuy(next, seatId, uid, -1, ui.focus.peeked));
    },
    bmReveal: (data) => change((next) => rules().blackMarketReveal(next, data.id)),
    bmOpen: () =>
      openDialog('pile', {
        title: '암시장 — 누구나 손에 있는 것처럼 낼 수 있어요',
        codes: (table().blackMarket || []).map((entry) => entry.code),
        takes: [['bmTake', '내기']],
        note: '다음 조사 단계가 시작되면 남은 카드는 주인의 덱에 섞여요. 내는 사람은 지금 매트에 보이는(또는 내) 조사자예요.',
      }),
    bmTake: (data) => {
      const seat = actor(table());
      let at = -1;
      change((next) => {
        at = rules().blackMarketTake(next, seat.id, Number(data.id));
      });
      if (at >= 0) {
        ui.shown = seat.id;
        openHandCard(at);
      }
    },
    askPress: (data) => {
      const [seatId, uid, index] = data.id.split('|');
      change((next) => rules().pressButton(next, next.seats[seatId], rules().zoneItem(next.seats[seatId], 'play', uid), Number(index)));
    },
    encounterDraw: () => {
      thenDecide(() => change(drawEncounter));
      offerChoice();
    },
    encounterAll: () => {
      thenDecide(() => change((next) => says().drawn(next, rules().drawEncounterForAll(next))));
    },
    shownCard: (data) => openShownCard(Number(data.id)),
    revealsOpen: () => openReveals(),
    shownClear: () => change((next) => rules().clearShown(next)),
    shownThreat: () => change((next) => rules().shownToThreat(next, ui.focus.index)),
    shownChoose: (data) => change((next) => rules().chooseReveal(next, ui.focus.index, Number(data.id)) && ''),
    shownAgendaSide: () => change((next) => rules().shownTo(next, ui.focus.index, 'agendaSide')),
    shownThread: (data) => change((next) => rules().shownTo(next, ui.focus.index, 'thread', data.id)),
    threadAttachedOpen: (data) => openThreadAttached(data.id),
    threadAttachedDo: (data) => {
      const [to, seatId] = String(data.id).split(':');
      change((next) => rules().leaveThread(next, ui.focus.threadCard, to, seatId || ''));
    },
    sideOpen: (data) => openAgendaSide(data.id),
    sideDiscard: () => change((next) => rules().leaveAgendaSide(next, ui.focus.side, '')),
    sideThreat: (data) => change((next) => rules().leaveAgendaSide(next, ui.focus.side, data.id)),
    shownReveal: () => {
      change((next) => rules().revealShown(next, ui.focus.index));
      dialogs().close();
    },
    sceneButton: (data) => sceneButton(Number(data.id)),
    tableCounter: (data) => change((next) => (next.counters[Number(data.id)].value += Number(data.by))),
    /* 12-20 15:56 망령 「수동 조작이 불가한 것들」: 시나리오가 두지 않은 수치(깊이 · 심연의 힘 · 소란 · 날짜 …)를 손으로 — 손으로 더한 것만 이름 고치기 · 지우기. */
    tableCounterAdd: () => {
      dialogs().close();
      change((next) => (next.counters = (next.counters || []).concat({ name: '수치', value: 0, manual: true })));
    },
    tableCounterName: (data) =>
      change((next) => next.counters[Number(data.id)] && (next.counters[Number(data.id)].name = data.text.trim() || '수치')),
    /* 12-22 이름표: 적 · 장소 · 영역 카드 창의 이름 칸 — 비우면 뗀다. */
    thingTag: (data) =>
      change((next) => {
        const cards = rules()
          .seatList(next)
          .flatMap((seat) => seat.play.concat(seat.threat));
        const thing = next.enemies.concat(next.places, cards).find((one) => one.uid === data.id);
        if (thing) {
          rules().setTag(next, thing, data.text);
        }
      }),
    memoDrop: (data) => change((next) => rules().dropMemo(next, data.id)),
    tableCounterDrop: (data) => change((next) => (next.counters = next.counters.filter((item, index) => index !== Number(data.id)))),
    pileMenu: (data) => openPileMenu(data.id),
    pileDo: (data) => PILE_DOES[data.id](ui.focus.pile),
    encounterMenu: () =>
      choose('조우 덱', 'encounterDo', [
        ['both', '덱 · 버린 더미에서 카드 찾기'],
        ['search', '덱에서만 찾기'],
        ['discard', '버린 더미 보기 · 찾기'],
        ['look', '맨 위 n장 살펴보기 (차례 그대로 · 순서 바꾸기)'],
        ['shuffle', '덱 섞기'],
        ['shuffleAll', '버린 더미까지 넣어 섞기'],
        ['setAside', '조우 세트 통째로 따로 두기… (덱 · 버린 더미에서)'],
        ['setGone', '조우 세트 통째로 게임에서 빼기… (판 · 위협 영역 · 승점 더미도)'],
        ...MILL_COUNTS.map((count) => ['top' + count, '맨 위 ' + count + '장 버리기']),
      ]),
    encounterDo: (data) => {
      const top = /^top(\d+)$/.exec(data.id);
      if (top) {
        change((next) => rules().discardEncounterTop(next, Number(top[1])));
      } else if (data.id === 'look') {
        choose(
          '조우 덱 맨 위에서 몇 장을 볼까요?',
          'encTopLook',
          LOOK_COUNTS.filter((count) => count < table().enc.deck.length).map((count) => [String(count), '맨 위 ' + count + '장']),
        );
      } else if (data.id === 'setAside' || data.id === 'setGone') {
        choose(
          data.id === 'setAside' ? '어느 조우 세트를 따로 둘까요?' : '어느 조우 세트를 게임에서 뺄까요?',
          data.id === 'setAside' ? 'encSetAside' : 'encSetGone',
          rules()
            .encounterSets(table())
            .map((item) => [item.set, item.name + ' — ' + item.count + '장']),
          '조우 덱과 버린 더미에 있는 세트만 보여요.',
        );
      } else if (data.id === 'search' || data.id === 'discard' || data.id === 'both') {
        openEncounterSearch(data.id === 'search' ? 'deck' : data.id);
      } else {
        change((next) => rules().shuffleEncounter(next, data.id === 'shuffleAll'));
      }
    },
    encSetAside: (data) => change((next) => rules().asideSetByHand(next, data.id)),
    encSetGone: (data) => change((next) => rules().purgeSetByHand(next, data.id)),
    encTopLook: (data) => openEncTop(Number(data.id)),
    encTopTo: (data) => {
      const [dest, index] = data.id.split(':');
      change((next) => rules().moveCard(next, { from: 'deck', index: Number(index) }, dest));
      /* 본 카드가 빠진 자리만큼 덜 본다(다음 카드가 새로 보이지 않게). */
      openEncTop(ui.encTop - (dest === 'deckTop' ? 0 : 1));
    },
    encTopUnder: (data) => {
      changeSeat((seat, next) => rules().gloriaUnder(next, seat, Number(data.id)));
      openEncTop(ui.encTop - 1);
    },
    encTopMove: (data) => openMove({ from: 'deck', index: Number(data.id), code: table().enc.deck[Number(data.id)] }),
    enemyAttacks: () => thenDecide(() => change((next) => rules().enemyAttacks(next) || says().lastLog('적 단계', next))),
    tokenDraw: () => thenDecide(() => change(drawToken)),
    drawnToken: (data) => {
      ui.drawnPick = ui.drawnPick === Number(data.id) ? -1 : Number(data.id);
      show();
    },
    drawnDo: (data) => {
      const index = ui.drawnPick;
      ui.drawnPick = -1;
      change((next) => rules().dropDrawn(next, index, data.id === 'only'));
    },
    tokenReturn: () => change((next) => rules().returnTokens(next, true)),
    tokenBack: (data) => change((next) => rules().dropDrawn(next, Number(data.id), false)),
    bagMenu: () => openDialog('bag', { table: table() }),
    bagFold: () => {
      ui.bagOpen = !ui.bagOpen;
      show();
    },
    emptySlotsToggle: () => flipSwitch('emptySlots'),
    seatsCollapse: () => flipSwitch('seatsFold'),
    /* 17:01 망령 「스킬은 판정 끝내기 외에도 접고 펴고 할 수 있으면」: 판정 띠 접기 — 이 화면에서만, 그 판정 동안만(새 판정은 펴서 뜬다). */
    testFold: () => {
      const test = table().test;
      ui.testFold = ui.testFold === testKey(test) ? '' : testKey(test);
      show();
    },
    bagCollapse: () => flipSwitch('bagFold'),
    handFold: () => {
      ui.handFolded = !ui.handFolded;
      show();
    },
    moodToggle: () => {
      ui.moods = !ui.moods;
      show();
    },
    handPeek: () => {
      const seat = shownSeat(table());
      ui.peek[seat.id] = !ui.peek[seat.id];
      show();
    },
    undoLast,
    redoLast,
    undoTo: (data) => undoTo(Number(data.id)),
    logOpen: () => openDialog('log', { table: table(), book: logBook, filter: ui.logFilter }),
    logFilter: (data) => {
      ui.logFilter = data.id;
      openDialog('log', { table: table(), book: logBook, filter: ui.logFilter });
    },
    mulliganOpen: () => {
      ui.mulliganPicks = [];
      openMulligan();
    },
    mulliganPick: (data) => pickMulligan(Number(data.id)),
    mulliganGo: () => finishMulligan(ui.mulliganPicks),
    mulliganKeep: () => finishMulligan([]),
    setupManualBag: () => {
      dialogs().setupPick.manualBag = !dialogs().setupPick.manualBag;
      openDialog('setup');
    },
    /* 12-17 03:51 주머니 창의 「캠페인 ±」: 이 탁자의 주머니와 끝낼 때 진행에 적을 캠페인 변화(table.campaignBag)를 같이. */
    campaignBagChange: (data) => {
      ui.opened = true;
      change((next) => rules().campaignBagChange(next, data.id, Number(data.by)));
    },
    pileExplore: () => {
      dialogs().close();
      drawPile(EXPLORE_PILE, 'explorePile');
    },
    bagChange: (data) => {
      ui.opened = true;
      change((next) => rules().changeBag(next, data.id, Number(data.by)));
    },
    place: (data) => pressPlace(data.id),
    placeGrip: (data) => pickPlaceCell(data.id),
    pickOutside: () => finishPlacePick(''),
    asideGive: (data) => change((next) => rules().giveAside(next, ui.focus.index, data.id)),
    placeMove: () => changeActor((seat, next) => rules().moveSeat(next, seat, ui.focus.uid, true)),
    /* 12-20 16:28 망령 「시나리오 조작도 검토」: 「모든 조사자를 X 로 옮긴다」 — 행동 없이, 교전한 적은 따라오고 들어온 뒤 효과는 그대로. */
    placeAllHere: () =>
      change((next) =>
        rules()
          .standingSeats(next)
          .filter((seat) => seat.at && seat.at !== ui.focus.uid)
          .forEach((seat) => rules().moveSeat(next, seat, ui.focus.uid, false)),
      ),
    placeMoveFree: () => changeActor((seat, next) => rules().moveSeat(next, seat, ui.focus.uid, false)),
    /* 12-14 망령 「정확힌 지정해서 배치할 수 있는 버튼」: 판 위 띠의 단추 — 판에서 장소를 눌러 시작 장소를 정한다(data.id 가 있으면 그 조사자만). */
    startPick: (data) =>
      pickPlace(
        data.id ? '「' + table().seats[data.id].name + '」의 시작 장소를 판에서 눌러 주세요.' : '모두의 시작 장소를 판에서 눌러 주세요.',
        (next, placeUid) =>
          unplaced(next)
            .filter((seat) => placeUid && (!data.id || seat.id === data.id))
            .forEach((seat) => rules().moveSeat(next, seat, placeUid, false)),
      ),
    placeStartAll: () => change((next) => unplaced(next).forEach((seat) => rules().moveSeat(next, seat, ui.focus.uid, false))),
    placeInvestigate: () => startTest('investigate', ui.focus.uid),
    placeKeyTake: (data) => changeActor((seat, next) => rules().takeKey(next, seat, ui.focus.uid, Number(data.id))),
    placeKeyDrop: (data) => changeActor((seat, next) => rules().dropKey(next, seat, Number(data.id))),
    placeTest: (data) => changeActor((seat, next) => rules().startPlaceTest(next, seat, ui.focus.uid, Number(data.id))),
    placeReveal: () => change((next) => rules().toggleReveal(next, focusPlace(next))),
    placeFlip: () => change((next) => rules().flipPlace(next, ui.focus.uid)),
    placeBarrier: (data) => change((next) => rules().setBarrier(next, ui.focus.uid, data.id, Number(data.by))),
    placeBarrierOpen: () => {
      const place = rules().placeOf(table(), ui.focus.uid);
      const uid = place.uid;
      choose(
        '「' + MKH.data.placeName(place) + '」에서 어느 쪽 길에 방벽을 놓을까요?',
        'placeBarrierAdd',
        rules()
          .barrierSides(table(), place)
          .map((other) => [other.uid, '「' + cardOf(other.code).name + '」 쪽 (지금 ' + rules().barrierBetween(table(), uid, other.uid) + '개)']),
        '방벽이 있는 길은 이동 행동으로 건널 수 없어요. 치울 때는 장소 창의 방벽 칸 − 로.',
      );
    },
    placeRoadOpen: () => {
      const uid = ui.focus.uid;
      const others = table().places.filter((place) => place.uid !== uid);
      pickPlace(
        '어느 장소와 길을 이을까요? (손으로 이어 둔 길이면 끊어요)',
        (next, picked) => {
          const [from, to] = [uid, picked].map((one) => rules().placeOf(next, one));
          rules().setRoad(next, from, to, !rules().roadBetween(from, to));
        },
        others.map((place) => place.uid),
      );
    },
    placeBarrierAdd: (data) => {
      const uid = ui.focus.uid;
      dialogs().close();
      change((next) => rules().setBarrier(next, uid, data.id, 1));
    },
    placeClue: (data) => change((next) => (focusPlace(next).clues = step(focusPlace(next).clues, data.by))),
    placeFlood: (data) => change((next) => rules().setFlood(focusPlace(next), (focusPlace(next).flood || 0) + Number(data.by))),
    placeCivilians: (data) => change((next) => rules().setCivilians(focusPlace(next), Number(data.by))),
    placeFarm: (data) => change((next) => rules().setFarm(focusPlace(next), data.id, Number(data.by))),
    placeMark: (data) => change((next) => (focusPlace(next).marks = step(focusPlace(next).marks || 0, data.by))),
    placeShroud: (data) => change((next) => (focusPlace(next).shroudBy = step(focusPlace(next).shroudBy || 0, data.by, -9))),
    agendaLimitBy: (data) => change((next) => (next[data.id].limitBy = step(next[data.id].limitBy || 0, data.by, -9))),
    placeIncur: () => change((next) => rules().incurByHand(next, focusPlace(next).uid)),
    threadRes: (data) => change((next) => (next[data.id].res = step(next[data.id].res || 0, data.by))),
    placeExpose: exposeHere,
    placeDoom: (data) => change((next) => doomChange(next, focusPlace(next), data.by)),
    placeShift: () => pickPlaceCell(ui.focus.uid),
    gapAway: () => {
      dialogs().close();
      change((next) => rules().gapAway(next, focusPlace(next)));
    },
    skyAway: () => {
      dialogs().close();
      change((next) => rules().skyLeave(next, [focusPlace(next)]));
    },
    placeRemove: () => change((next) => rules().removePlace(next, focusPlace(next))),
    placeDetach: () => change((next) => rules().detachPlace(next, focusPlace(next))),
    placeResign: () => changeActor((seat, next) => rules().resignSeat(next, seat, true)),
    placeTake: (data) => changeActor((seat, next) => rules().takeAttached(next, seat, focusPlace(next), Number(data.id))),
    attachedOpen: (data) => openAttached(data.id),
    attachedTake: (data) => change((next) => rules().takeAttached(next, next.seats[data.id], focusPlace(next), ui.focus.attached)),
    attachedThreat: (data) => change((next) => rules().takeAttached(next, next.seats[data.id], focusPlace(next), ui.focus.attached, 'threat')),
    attachedVictory: () => change((next) => rules().moveAttached(next, focusPlace(next), ui.focus.attached, 'victory')),
    /* 12-20 올가미 덫 · 곰 덫: 장소에 붙은 카드를 들어온 적에게 옮겨 붙인다. */
    attachedToCardOpen: () => {
      const item = (focusPlace(table()).attach || [])[ui.focus.attached];
      ui.placeAttach = { uid: ui.focus.uid, index: ui.focus.attached };
      openHosts('attachedToCard', (item && item.code) || item);
    },
    attachedToCard: (data) => change((next) => rules().placeAttachedToCard(next, ui.placeAttach.uid, ui.placeAttach.index, data.id)),
    attachedDiscard: () => change((next) => rules().moveAttached(next, focusPlace(next), ui.focus.attached, 'discard')),
    /* 12-17 02:25 망령 「출현 말고 이동도 뭐 비슷하게」: 옮겨 붙일 장소도 그림 타일 창 대신 판 위에서(지금 장소 말고 모두 빛남). */
    attachedStand: () => {
      const { uid, attached } = ui.focus;
      dialogs().close();
      change((next) => rules().moveAttached(next, rules().placeOf(next, uid), attached, uid));
    },
    attachedMoveOpen: () => {
      const from = ui.focus.uid;
      const index = ui.focus.attached;
      const item = (focusPlace(table()).attach || [])[index] || {};
      const code = item.code || item;
      pickPlace(
        MKH.text.josa('「' + cardOf(code).name + '」을(를) 옮겨 붙일 장소를 판에서 눌러 주세요.'),
        (next, placeUid) =>
          rules().moveAttached(
            next,
            next.places.find((place) => place.uid === from),
            index,
            placeUid,
          ),
        table()
          .places.map((place) => place.uid)
          .filter((uid) => uid !== from),
      );
    },
    placeUnder: () => change((next) => rules().revealUnder(next, focusPlace(next))),
    vehicleOpen: (data) => openVehicle(data.id),
    vehicleBoard: () => changeActor((seat, next) => rules().boardVehicle(next, seat, ui.focus.vehicle)),
    vehicleLeave: () => changeActor((seat, next) => rules().leaveVehicle(next, seat, ui.focus.vehicle)),
    vehicleDriver: (data) => change((next) => rules().setDriver(next, ui.focus.vehicle, data.id)),
    vehicleFlip: () => changeActor((seat, next) => rules().flipVehicle(next, seat, ui.focus.vehicle)),
    vehicleDamage: (data) =>
      change((next) => {
        const vehicle = rules().vehicleByUid(next, ui.focus.vehicle);
        vehicle.damage = step(vehicle.damage || 0, data.by);
      }),
    vehicleMove: () => pickVehiclePlace(false),
    vehicleLaunch: () => {
      const uid = ui.focus.vehicle;
      const vehicle = rules().vehicleByUid(table(), uid);
      pickPlace(
        '로켓선이 갈 장소를 판에서 눌러 주세요.',
        (next, placeUid) => rules().launchVehicle(next, actor(next) || {}, uid, placeUid),
        rules()
          .launchTargets(table(), vehicle)
          .map((place) => place.uid),
      );
    },
    vehicleCartStep: () => thenDecide(() => change((next) => rules().stepMineCart(next, ui.focus.vehicle))),
    vehicleFacing: (data) => change((next) => rules().setFacing(next, ui.focus.vehicle, data.id)),
    vehicleForceLeave: () =>
      changeActor((seat, next) => {
        const ride = rules().vehicleOf(next, seat);
        if (ride) {
          rules().forceLeave(next, seat, ride);
        }
      }),
    vehicleForceBoard: () => changeActor((seat, next) => rules().forceBoard(next, seat, ui.focus.vehicle)),
    vehicleMoveFree: () => pickVehiclePlace(true),
    vehicleRemove: () => {
      change((next) => rules().removeVehicle(next, ui.focus.vehicle));
      dialogs().close();
    },
    sideButton: (data) => {
      const uid = ui.focus.side;
      changeActor((seat, next) => {
        const item = (next.agendaSide || []).find((entry) => entry.uid === uid);
        if (item) {
          rules().pressButton(next, seat, { code: item.code, uid: item.uid }, Number(data.id));
        }
      });
    },
    placeMirage: () => {
      const uid = ui.focus.uid;
      changeActor((seat, next) => rules().mirageFlip(next, rules().placeOf(next, uid), seat));
      dialogs().close();
    },
    placeInfest: () => {
      change((next) => rules().toggleInfest(next, rules().placeOf(next, ui.focus.uid)));
      dialogs().close();
    },
    placeVeil: () => {
      const uid = ui.focus.uid;
      let lifted = false;
      changeActor((seat, next) => {
        lifted = rules().liftVeil(next, seat, rules().placeOf(next, uid));
      });
      const place = rules().placeOf(table(), uid);
      if (lifted && place) {
        openDialog('sheet', {
          title: '「' + MKH.data.placeName(place) + '」 장막 — 뒷면',
          code: place.code,
          textSide: 'back',
          artBack: true,
          note: '뒷면 글대로 해 주세요(신의 징표 같은 표시는 참조 카드의 자원 칸 · 장소 표시 토큰으로).',
          secondary: storyButtons({ story: placeStory(place), place: uid, front: place.code }).concat([
            ['zoomBack', '뒷면 크게 보기', { id: place.code }],
          ]),
        });
      }
    },
    placeStoryRead: () => openPlaceStory(ui.focus.uid),
    storyDo: () => {
      if (!thenDecide(() => change((next) => rules().storyResolve(next, ui.story)))) {
        dialogs().close();
      }
    },
    placeEnemyFlip: () => {
      change((next) => rules().flipToEnemy(next, focusPlace(next)));
      dialogs().close();
    },
    placeLocationFlip: () => {
      change((next) => rules().flipToLocation(next, focusPlace(next)));
      dialogs().close();
    },
    placeUnderDraw: () => changeActor((seat, next) => rules().drawUnder(next, seat, focusPlace(next))),
    slot: (data) => {
      const { done, at } = ui.pick;
      ui.pick = null;
      if (at) {
        at(Number(data.row), Number(data.col));
        return;
      }
      change((next) => done(next, Number(data.row), Number(data.col)));
    },
    cancelPick: () => {
      ui.pick = null;
      ui.placePick = null;
      ui.miniPick = null;
      show();
    },
    enemy: (data) => openEnemy(data.id),
    enemyFight: () => startTest('fight', ui.focus.uid),
    enemyEvade: () => startTest('evade', ui.focus.uid),
    enemyDamage: (data) => change((next) => (focusEnemy(next).damage = step(focusEnemy(next).damage, data.by))),
    enemyClue: (data) => change((next) => (focusEnemy(next).clues = step(focusEnemy(next).clues || 0, data.by))),
    enemyDoom: (data) => change((next) => doomChange(next, focusEnemy(next), data.by)),
    enemyMutation: (data) => change((next) => (focusEnemy(next).mutations = step(focusEnemy(next).mutations || 0, data.by))),
    enemyRandomMove: () => change((next) => rules().moveEnemyRandom(next, focusEnemy(next))),
    boardZoom: (data) => stepZoom(Number(data.by)),
    boardZoomFit: zoomFit,
    /* 12-21: 장소 끌기 = 판 넘기기(기본) ↔ 장소 옮기기. 이 화면에서만, 새로 열면 꺼져 있다. */
    /* 12-21 「보드 고정」 체크: 보드 칸을 맵 아래에 둘지, 채팅 칸의 「보드」 탭에 둘지(room/embed.js toggleMatPin — 이 브라우저에 기억). */
    matPinToggle: () => MKH.room.toggleMatPin(),
    placeMoveToggle: () => {
      ui.movePlaces = !ui.movePlaces;
      show();
    },
    enemyAttackOpen: () => openEnemyAttack(),
    enemyAttack: (data) => change((next) => enemyAttackSays(next, data.id)),
    enemyModsOpen: () => {
      ui.enemyMods = ui.focus.uid;
      openEnemy(ui.focus.uid);
    },
    enemyMod: (data) =>
      change((next) => {
        const enemy = focusEnemy(next);
        enemy.mods = Object.assign({}, enemy.mods, { [data.id]: step((enemy.mods || {})[data.id] || 0, data.by, -9) });
      }),
    enemyExhaust: () => change((next) => (focusEnemy(next).exhausted = !focusEnemy(next).exhausted)),
    enemyEngageOpen: () =>
      openTargets('enemyEngage', focusEnemy(table()).code, whoTargets(rules().seatList(table()), [['', '교전 해제']]), {
        title: '교전 상대 (행동 없이)',
        hint: '카드 효과로 교전하거나 풀 때 써요. 행동을 쓰는 교전은 「교전하기」예요.',
      }),
    enemyEngage: (data) => change((next) => rules().engageByHand(next, focusEnemy(next), data.id)),
    /* 12-23 00:57 「교전 행동 메뉴가 없음」: 적 창 · 판정 창 · 행동 줄에서 — 행동 1. 후보가 하나면 바로, 여럿이면 그림으로 고른다. */
    engageAct: (data) => {
      dialogs().close();
      changeActor((seat, next) => rules().engageAction(next, seat, data.id) && '');
    },
    engageOpen: openEngage,
    /* 12-17 02:25: 적 옮기기도 판 위에서 장소를 누른다(「판 밖에 두기」 단추도 그 띠에). */
    enemyMoveOpen: () => {
      const uid = ui.focus.uid;
      pickPlace(MKH.text.josa('「' + cardOf(focusEnemy(table()).code).name + '」을(를) 옮길 장소를 판에서 눌러 주세요.'), (next, placeUid) =>
        rules().moveEnemyTo(
          next,
          next.enemies.find((enemy) => enemy.uid === uid),
          placeUid,
        ),
      );
    },
    enemyDefeat: () => change(defeatEnemy),
    /* 12-13 망령 「GM 으로 진행할 때 화자 변경 좀 편했으면」: 적 창에서 바로 그 적을 채팅 화자로(웹툴 화자 줄에도 판 위의 적이 선다). */
    enemyFlip: () => change((next) => rules().flipEnemy(next, ui.focus.uid)),
    enemySpeak: () => {
      dialogs().close();
      host().speakAs(cardOf(focusEnemy(table()).code).name);
    },
    enemyDiscard: () => change((next) => rules().discardEnemy(next, ui.focus.uid)),
    seatShow: (data) => {
      ui.shown = host().isGm() && ui.shown === data.id ? '' : data.id;
      show();
    },
    seatDamage: (data) => changeSeat((seat) => (seat.damage = step(seat.damage, data.by))),
    seatHorror: (data) => changeSeat((seat) => (seat.horror = step(seat.horror, data.by))),
    giveOpen: () => {
      const seat = shownSeat(table());
      const options = GIVE_AMOUNTS.filter(([kind, count]) => (count === 'all' ? seat[kind] > 1 : seat[kind] >= count)).map(([kind, count, label]) => [
        kind + ':' + count,
        label,
      ]);
      if (!options.length) {
        MKH.app.status('넘길 자원 · 단서가 없어요.');
        return;
      }
      choose(seat.name + ' — 무엇을 넘길까요?', 'givePick', options, '카드 효과로 넘길 때 써요. 받을 사람은 다음 창에서 골라요.');
    },
    givePick: (data) => {
      ui.give = { from: shownSeat(table()).id, what: data.id };
      const others = rules()
        .seatList(table())
        .filter((one) => one.id !== ui.give.from);
      openTargets('giveTo', shownSeat(table()).code, whoTargets(others), { title: '누구에게 넘길까요?' });
    },
    giveTo: (data) => {
      dialogs().close();
      const [kind, count] = ui.give.what.split(':');
      change((next) => rules().giveTo(next, ui.give.from, data.id, kind, count));
    },
    seatResources: (data) => changeSeat((seat) => (seat.resources = step(seat.resources, data.by))),
    seatClues: (data) => changeSeat((seat) => (seat.clues = step(seat.clues, data.by))),
    seatDoom: (data) => changeSeat((seat) => (seat.doom = step(seat.doom || 0, data.by))),
    seatAlarm: (data) => changeSeat((seat) => (seat.alarm = step(seat.alarm || 0, data.by))),
    seatActions: (data) => changeSeat((seat) => (seat.actions = step(seat.actions, data.by))),
    seatOnce: () => changeSeat((seat) => (seat.once = !seat.once)),
    seatCounterAdd: () =>
      changeSeat((seat) => (seat.counters = (seat.counters || []).concat({ id: 'c' + Date.now().toString(36), label: '카운터', value: 0 }))),
    seatCounter: (data) =>
      changeSeat((seat) => counterOf(seat, data.id) && (counterOf(seat, data.id).value = step(counterOf(seat, data.id).value, data.by, -99))),
    seatCounterName: (data) => changeSeat((seat) => counterOf(seat, data.id) && (counterOf(seat, data.id).label = data.text.trim() || '카운터')),
    seatCounterDrop: (data) => changeSeat((seat) => (seat.counters = (seat.counters || []).filter((item) => item.id !== data.id))),
    seatMod: (data) => changeSeat((seat) => rules().changeSeatMod(seat, data.id, Number(data.by))),
    seatSlot: (data) => changeSeat((seat) => rules().changeSlot(seat, data.id, Number(data.by))),
    seatDraw: () => changeSeat((seat, next) => rules().drawCard(next, seat, true)),
    seatGain: () => changeSeat((seat, next) => rules().gainResource(next, seat)),
    startTurn: () => changeSeat((seat, next) => rules().startTurn(next, seat)),
    endTurn: () => changeSeat((seat, next) => endTurnLine(next, seat)),
    spawnOpen: (data) => openSpawnPick(data.id),
    moveAskOpen: (data) => openMoveAsk(data.id),
    locusAskOpen: (data) => openLocusAsk(data.id),
    doomAskPut: (data) => change((next) => rules().doomAskPut(next, data.id)),
    attachedTest: (data) => {
      const place = rules().placeOf(table(), ui.focus.uid);
      const item = place && (place.attach || [])[ui.focus.attached];
      if (item) {
        changeActor((seat, next) => rules().startPlaceTest(next, seat, ui.focus.uid, Number(data.id), item.code || item));
        dialogs().close();
      }
    },
    enemySwarmAdd: () => change((next) => rules().addSwarmCards(next, focusEnemy(next), 1)),
    enemySwarmDrop: () => change((next) => rules().dropSwarmCard(next, focusEnemy(next))),
    placeButton: (data) => pressPlaceButton(Number(data.id)),
    enemyButton: (data) => thenDecide(() => changeActor((seat, next) => rules().pressButton(next, seat, focusEnemy(next), Number(data.id)))),
    enemyRes: (data) => change((next) => (focusEnemy(next).res = step(focusEnemy(next).res || 0, data.by))),
    attachedButton: (data) => {
      const place = rules().placeOf(table(), ui.focus.uid);
      if (place && (place.attach || [])[ui.focus.attached]) {
        thenDecide(() =>
          changeActor((seat, next) => rules().pressButton(next, seat, rules().laidCard(focusPlace(next), ui.focus.attached), Number(data.id))),
        );
      }
    },
    attachedClue: (data) => change((next) => attachedCount(next, 'clues', data.by)),
    attachedRes: (data) => change((next) => attachedCount(next, 'res', data.by)),
    attachedDoom: (data) => change((next) => attachedCount(next, 'doom', data.by)),
    attachedToken: (data) => change((next) => attachedCount(next, 'tokens', data.by)),
    attachedDamage: (data) => change((next) => attachedCount(next, 'damage', data.by)),
    attachedHorror: (data) => change((next) => attachedCount(next, 'horror', data.by)),
    attachedExhaust: () =>
      change((next) => {
        const card = rules().laidCard(focusPlace(next), ui.focus.attached);
        card.exhausted = !card.exhausted;
      }),
    placeButtonTarget: (data) =>
      thenDecide(() => changeActor((seat, next) => rules().pressButton(next, seat, focusPlace(next), ui.pendingButton, data.id))),
    placeAround: (data) => change((next) => (focusPlace(next).around = step(focusPlace(next).around || 0, data.by))),
    threadButton: (data) => {
      const [deckName, index] = data.id.split('|');
      thenDecide(() => changeActor((seat, next) => rules().pressButton(next, seat, threadCard(next, deckName), Number(index))));
    },
    enemyKeyTake: (data) => changeActor((seat, next) => rules().takeEnemyKey(next, seat, ui.focus.uid, Number(data.id))),
    enemyKeyPut: (data) => changeActor((seat, next) => rules().putEnemyKey(next, seat, ui.focus.uid, Number(data.id))),
    testSpend: (data) => change((next) => rules().setSpent(next, data.id, Number(data.by))),
    handBeneath: () => {
      changeSeat((seat, next) => rules().placeBeneath(next, seat, ui.focus.index));
      dialogs().close();
    },
    seatRevive: () => changeSeat((seat, next) => rules().reviveSeat(next, seat)),
    seatDefeat: () => changeSeat((seat, next) => rules().defeatByHand(next, seat)),
    testMenu: openTestMenu,
    testStart: (data) => startTest(data.id, data.id === 'investigate' ? actor(table()).at : ''),
    testMenuGo: (data) => {
      dialogs().close();
      startTest(data.id, data.target || '');
    },
    testAct: (data) => pressTestAct(data.id, Number(data.by)),
    testHandCard: (data) => {
      dialogs().close();
      openHandCard(Number(data.id), false);
    },
    testKinds: () => {
      const key = testKey(table().test);
      ui.testKinds = ui.testKinds === key ? '' : key;
      show();
    },
    skillTest: (data) => (table().test ? openTestMenu() : startTest(data.id, '')),
    testKind: (data) => {
      ui.testKinds = '';
      chooseTestKind(data.id);
    },
    testRetarget: () => pickTestFoe(table().test.kind, true),
    testFoe: (data) => {
      dialogs().close();
      change((next) => rules().setTestKind(next, ui.pendingTestKind, data.id));
    },
    testSkill: (data) => {
      ui.testKinds = '';
      change((next) => rules().setTestSkill(next, data.id));
    },
    testMod: (data) => change((next) => (next.test.mod = step(next.test.mod, data.by, -99))),
    testAmount: (data) => change((next) => (next.test.amount = step(next.test.amount || 1, data.by, 1))),
    testDifficulty: (data) => change((next) => (next.test.difficulty = step(next.test.difficulty, data.by))),
    /* 12-09 「회합」 진행에서 「단서 발견」 · 「피해 1」을 누른 뒤에도 판정 띠가 남아 「판정 끝내기」를 또 눌러야 했다 — 마무리 동작을 누르면 판정도 같이 끝낸다.
       무기의 추가 피해처럼 더 넣을 것은 적 창에서 손으로. */
    /* 12-14: 실패 효과(카드 · 기호 토큰)를 받았는데 적의 되받아치기(보복 · 경계)도 남아 있으면 판정을 열어 둔다 — 그 단추가 사라지지 않게. */
    outcome: (data) =>
      change((next) => {
        const strikeLeft = data.id === 'failEffects' && rules().strikeBack(next);
        rules().applyOutcome(next, data.id);
        if (!strikeLeft) {
          rules().endTest(next);
        }
      }),
    testEnd: () => thenDecide(() => change((next) => rules().endTest(next))),
    testEndBare: () => thenDecide(() => change((next) => rules().endTest(next, true))),
    placeFind: () => change((next) => findClue(next)),
    failChoose: (data) => change((next) => rules().chooseFail(next, Number(data.id))),
    handCard: (data) => pressHandCard(Number(data.id)),
    handCommit: () => toggleCommit(ui.focus.index),
    handPlay: (data) => playOrAttach(Number(data.by)),
    handPlayFor: (data) => changeSeat((mine, next) => rules().playForOther(next, mine, ui.focus.index, Number(data.by), data.id)),
    handPlayTarget: (data) => {
      const { index, pay } = ui.pendingPlay;
      const code = shownSeat(table()).hand[index];
      thenDecide(() => changeSeat((seat, next) => playCard(next, seat, pay, data.id, index)));
      searchOnPlay(code, data.id);
    },
    handAttachTo: (data) => changeSeat((seat, next) => rules().playAttached(next, seat, ui.pendingAttach.index, ui.pendingAttach.pay, data.id)),
    shownAttachOpen: () => {
      const item = rules().shownList(table())[ui.focus.index];
      const seat = table().seats[item.seat] || shownSeat(table());
      openAttachTargets('shownAttachTo', item.code, rules().attachCandidates(table(), seat, item.code));
    },
    shownAttachTo: (data) => change((next) => rules().shownToCard(next, ui.focus.index, data.id)),
    /* 12-17 02:30: 카드에 붙은 카드의 동작 — 장소에 부착한 카드의 attachedOpen · attachedDiscard 와 같은 이름이라 뒤의 것이 앞의 것을 덮어
       장소에 붙은 카드(잠긴 문 등)를 눌러도 아무 창이 안 떴다(12-15 부터). 이름을 따로 둔다. */
    cardAttachedOpen: (data) => openAttachedCard(data.id),
    cardAttachedDiscard: () => change((next) => rules().detachCard(next, ui.focus.host, ui.focus.attached, false)),
    attachedToHand: () => change((next) => rules().detachCard(next, ui.focus.host, ui.focus.attached, true)),
    cardAttachedFlip: () => change((next) => rules().flipCardAttached(next, ui.focus.host, ui.focus.attached)),
    attachedFlip: () => change((next) => rules().flipPlaceAttached(next, ui.focus.uid, ui.focus.attached)),
    zoneFlip: () => changeSeat((seat, next) => rules().flipZoneItem(next, seat, ui.focus.zone, ui.focus.uid)),
    cardAttachedButton: (data) =>
      thenDecide(() =>
        change((next) => {
          const card = rules().attachedOn(rules().cardHost(next, ui.focus.host), ui.focus.attached);
          rules().pressButton(next, rules().attachedUser(next, ui.focus.host, card), card, Number(data.id));
        }),
      ),
    cardAttachedShift: () => thenDecide(() => change((next) => rules().shiftHeldKey(next, ui.focus.host, ui.focus.attached))),
    seatGrantDrop: (data) => changeSeat((seat, next) => rules().dropGrant(next, seat, Number(data.id))),
    cardAttachedExhaust: () => change((next) => rules().exhaustAttached(next, ui.focus.host, ui.focus.attached)),
    handButton: (data) => pressHandButton(Number(data.id)),
    handAct: (data) => pressHandAct(Number(data.by), Number(data.id || 0)),
    handActTarget: (data) => runHandAct(ui.pendingAct, data.id),
    handDiscard: () => changeSeat((seat, next) => rules().discardFromHand(next, seat, ui.focus.index)),
    handAttachAny: (data) => {
      ui.pendingAttach = { index: ui.focus.index, pay: Number(data.by) || 0 };
      openHosts('handAttachTo', shownSeat(table()).hand[ui.focus.index]);
    },
    handAssist: () => commitFromHand(ui.focus.index),
    commitToggle: (data) => toggleCommit(Number(data.id)),
    assistReturn: (data) => change((next) => rules().assistReturn(next, Number(data.id))),
    zoneCard: (data) => openZoneCard(data.id),
    cardExhaust: (data) => change((next) => exhaustCard(next, data.id)),
    cardToken: (data) => change((next) => (itemOf(next, data.id).tokens = step(itemOf(next, data.id).tokens || 0, data.by))),
    cardHurt: (data) => {
      const [id, kind] = data.id.split('|');
      change((next) => (itemOf(next, id)[kind] = step(itemOf(next, id)[kind] || 0, data.by)));
    },
    cardDoom: (data) => change((next) => (itemOf(next, data.id).doom = step(itemOf(next, data.id).doom || 0, data.by))),
    seatPip: (data) => changeSeat((seat) => (seat.actions = Number(data.id) < seat.actions ? Number(data.id) : Number(data.id) + 1)),
    zoneReturn: () => changeSeat((seat, next) => rules().leaveZone(next, seat, ui.focus.zone, ui.focus.uid, true)),
    cardSealOpen: () => {
      const tokens = rules().sealable(table(), focusItem(table()));
      choose(
        '어느 토큰을 봉인할까요?',
        'cardSeal',
        tokens.map((token) => [token, view().tokenLabel(token)]),
      );
    },
    cardSeal: (data) => changeSeat((seat, next) => rules().sealToken(next, seat, focusItem(next), data.id)),
    cardSealUse: (data) => changeSeat((seat, next) => rules().useSealed(next, seat, focusItem(next), Number(data.id))),
    cardButton: (data) => pressCardButton(Number(data.id)),
    cardButtonTarget: (data) => runCardButton(ui.pendingButton, data.id),
    searchTake: (data) => finishSearch(Number(data.id)),
    encFindShow: (data) => takeEncounterCard(Number(data.id), 'draw'),
    encFindFor: (data) => openEncounterSearch('both', data.id),
    encFindAside: (data) => takeEncounterCard(Number(data.id), 'aside'),
    searchNone: () => finishSearch(-1),
    searchInstead,
    searchMore,
    searchTwice,
    soakOpen: () => openSoak(shownSeat(table()).id),
    soakMove: (data) => {
      const [uid, kind] = data.id.split(':');
      changeSoakSeat((seat, next) => rules().moveSoak(next, seat, uid, kind, Number(data.by)));
      openSoak();
    },
    soakDiscard: (data) => {
      /* 남의 「대신 받기」 자산이 쓰러졌으면 그 주인의 플레이 영역에서 버린다. */
      changeSoakSeat((seat, next) => {
        const owner = rules()
          .seatList(next)
          .find((other) => other.play.some((item) => item.uid === data.id));
        return rules().leaveZone(next, owner || seat, 'play', data.id, false);
      });
      openSoak();
    },
    cardAct: (data) => pressAct(Number(data.id)),
    /* 판정 띠의 카드 단추: 같은 장소의 다른 조사자 카드(구문 「같은 장소 누구나」 — 은코시 마바티)면 data.seat 가 그 주인. */
    bandButton: (data) =>
      thenDecide(() =>
        change((next) => {
          const owner = next.seats[data.seat || next.test.seat];
          const item = data.id.startsWith('thread:') ? threadCard(next, data.id.slice(7)) : itemOfSeat(owner, data.id, next);
          return rules().pressButton(next, owner, item, Number(data.by));
        }),
      ),
    undoAuto: () => change((next) => says().line('되돌림', '자동 처리 — ' + rules().undoAuto(next).join(' / '))),
    undoDismiss: () => change((next) => rules().dismissUndo(next)),
    autoToggle: () => {
      change((next) => rules().setAuto(next, Boolean(next.autoOff)));
      dialogs().close();
    },
    cardActTarget: (data) => runAct(ui.pendingAct, data.id),
    seatButton: (data) => thenDecide(() => pressSeatButton(Number(data.id))),
    pileButton: (data) => thenDecide(() => changeSeat((seat, next) => rules().pressButton(next, seat, { code: data.id }, Number(data.by)))),
    seatButtonTarget: (data) => thenDecide(() => changeSeat((seat, next) => rules().pressButton(next, seat, null, ui.pendingButton, data.id))),
    tokenRedraw: (data) => change((next) => rules().redrawToken(next, data.id)),
    cardRelease: (data) => changeSeat((seat, next) => rules().releaseToken(next, seat, focusItem(next), Number(data.id))),
    zoneHollow: () => {
      dialogs().close();
      changeSeat((seat, next) => rules().hollowFromSeat(next, seat.id, 'play', ui.focus.uid));
    },
    handHollow: () => {
      dialogs().close();
      changeSeat((seat, next) => rules().hollowFromSeat(next, seat.id, 'hand', seat.hand[ui.focus.index]));
    },
    hollowOpen: () => openHollows(),
    hollowHand: (data) => hollowDo(data, 'hand'),
    hollowDeck: (data) => hollowDo(data, 'deck'),
    hollowGone: (data) => hollowDo(data, 'gone'),
    hollowMove: (data) => {
      const one = (table().hollows || [])[Number(data.id)];
      if (one) {
        openMove({ from: 'hollow', uid: one.uid, code: one.code });
      }
    },
    zoneDiscard: () => changeSeat((seat, next) => rules().leaveZone(next, seat, ui.focus.zone, ui.focus.uid, false)),
    zoneAttachAny: () => {
      const item = rules().zoneItem(shownSeat(table()), ui.focus.zone, ui.focus.uid);
      ui.zoneAttach = { zone: ui.focus.zone, uid: ui.focus.uid };
      openHosts('zoneAttachTo', item.code, item.uid);
    },
    zoneAttachTo: (data) => changeSeat((seat, next) => rules().zoneToCard(next, seat, ui.zoneAttach.zone, ui.zoneAttach.uid, data.id)),
    deckMenu: () =>
      choose(
        '덱',
        'deckDo',
        [
          ['draw', '카드 1장 뽑기 (효과 — 행동 없이)'],
          ['look', '덱 살펴보기(찾기 효과)'],
          ['mill', '맨 위에서 n장 버리기'],
          ['shuffle', '덱 섞기'],
          ['shuffleAll', '버린 더미까지 넣어 섞기'],
          ['weakness', '무작위 기본 약점 넣기 (특성 골라 — 끝낼 때 시트 덱에도)'],
          ['handRandom', '손에서 무작위로 n장 버리기'],
          ['swap', '조사자 카드 바꾸기 (이스인의 육신 등)'],
          ['topFoe', '맨 위 카드를 뒷면 적으로 내 앞에 놓기'],
        ].concat(sideDeckItems(shownSeat(table()))),
      ),
    deckDo: (data) => {
      const seat = shownSeat(table());
      if (data.id === 'weakness') {
        chooseWeaknessTrait();
      } else if (data.id === 'handRandom') {
        choose(
          '손에서 무작위로 몇 장을 버릴까요?',
          'handRandom',
          MILL_COUNTS.filter((count) => count <= seat.hand.length).map((count) => [String(count), count + '장']),
        );
      } else if (data.id.startsWith('side:')) {
        openSideDeck(seat, data.id.slice(5));
      } else if (data.id === 'topFoe') {
        changeSeat((mine, next) => rules().deckTopAsFoe(next, mine));
      } else if (data.id === 'swap') {
        openSwap(seat);
      } else if (data.id === 'look' && canSeeHand(seat)) {
        choose(
          '덱 맨 위에서 몇 장을 볼까요?',
          'deckLook',
          LOOK_COUNTS.filter((count) => count < seat.deck.length)
            .map((count) => [String(count), '맨 위 ' + count + '장'])
            .concat([[String(seat.deck.length), '덱 전체 (' + seat.deck.length + '장)']]),
        );
      } else if (data.id === 'look') {
        MKH.app.status('남의 덱은 살펴볼 수 없어요.');
      } else if (data.id === 'mill') {
        choose(
          '덱 맨 위에서 몇 장을 버릴까요?',
          'deckMill',
          MILL_COUNTS.filter((count) => count <= seat.deck.length).map((count) => [String(count), '맨 위 ' + count + '장 버리기']),
        );
      } else if (data.id === 'draw') {
        changeSeat((mine, next) => rules().drawCard(next, mine));
      } else {
        changeSeat((mine, next) => rules().shuffleDeck(next, mine, data.id === 'shuffleAll'));
      }
    },
    handRandom: (data) => changeSeat((mine, next) => rules().discardHandRandom(next, mine, Number(data.id))),
    swapTo: (data) => changeSeat((mine, next) => rules().swapInvestigator(next, mine, ui.swapCodes[Number(data.id)])),
    deckMill: (data) => changeSeat((mine, next) => rules().discardDeckTop(next, mine, Number(data.id))),
    deckLook: (data) => {
      const seat = shownSeat(table());
      const count = Number(data.id);
      ui.deckLook = count;
      const whole = count >= seat.deck.length;
      openPile(
        seat.name + '의 덱 — ' + (whole ? '전체' : '맨 위 ' + count + '장'),
        seat.deck.slice(0, count),
        [
          ['deckTake', '손으로'],
          ['deckTo', '맨 위로', 'seatDeckTop'],
          ['deckTo', '맨 밑으로', 'seatDeckBottom'],
          ['deckMove', '옮기기…'],
        ],
        '위에서부터 차례예요.' +
          (whole ? ' 다 보고 나면 덱을 섞어 주세요.' : ' 고르고 남은 카드는 그 자리에 그대로 있어요 — 섞으라는 효과면 덱 메뉴의 「덱 섞기」.'),
      );
    },
    deckTake: (data) => changeSeat((seat, next) => rules().takeFromPile(next, seat, 'deck', Number(data.id))),
    weakTrait: (data) => {
      ui.weakTrait = data.id;
      choose('약점을 어디에 넣을까요?', 'weakTo', [
        ['hand', '손에'],
        ['deck', '덱에 섞기'],
      ]);
    },
    weakTo: (data) => {
      dialogs().close();
      changeSeat((seat, next) => rules().giveWeakness(next, seat, ui.weakTrait, data.id));
    },
    discardMenu: () => {
      const seat = shownSeat(table());
      /* 12-15 15:58 망령 「버린 카드 더미 전체를 한 번에 덱에 넣고 섞기」: 창 아래 단추로도(덱 메뉴에도 같은 일). */
      openDialog('pile', {
        title: seat.name + '의 버린 더미',
        codes: seat.discard,
        takes: [
          ['discardTake', '손으로'],
          ['discardToDeck', '덱 위로'],
          ['discardToBottom', '덱 밑으로'],
          ['discardMove', '옮기기…'],
        ].concat(seat.discard.some((code) => MKH.auto.discardPlay(code)) ? [['discardPlayHere', '여기서 내기 (버린 더미에서 내는 카드)']] : []),
        foot: seat.discard.length ? '<button data-do="discardShuffleIn">모두 덱에 넣고 섞기</button>' : '',
      });
    },
    /* 12-22 불경한 우상 · 급조 방패 · 한 줄기 희망: 버린 더미에서만 내는 카드 — 손에 들고 바로 내기 창을 연다. */
    discardPlayHere: (data) => {
      const code = shownSeat(table()).discard[Number(data.id)];
      if (!MKH.auto.discardPlay(code)) {
        MKH.app.status('버린 더미에서 낼 수 있는 카드가 아니에요.');
        return;
      }
      dialogs().close();
      changeSeat((seat, next) => {
        seat.replayed = code;
        return rules().takeFromPile(next, seat, 'discard', Number(data.id));
      });
      openHandCard(shownSeat(table()).hand.lastIndexOf(code));
    },
    discardShuffleIn: () => changeSeat((seat, next) => rules().shuffleDeck(next, seat, true)),
    discardToDeck: (data) => changeSeat((seat, next) => rules().toDeck(next, seat, 'discard', Number(data.id), false)),
    discardToBottom: (data) => changeSeat((seat, next) => rules().toDeck(next, seat, 'discard', Number(data.id), true)),
    handToDeck: (data) => changeSeat((seat, next) => rules().toDeck(next, seat, 'hand', ui.focus.index, data.id === 'bottom')),
    discardTake: (data) => changeSeat((seat, next) => rules().takeFromPile(next, seat, 'discard', Number(data.id))),
  };
