  /* ── 조각 03_cards.js — 판정 고르기 · 카드 단추 · 덱 찾기 · 조우 덱 찾기 · 넘겨주기 · 고르기 창 ── */
  /* 17:11 망령 「전투/회피는 대상 지정도 편하면 좋겠지」: 판정 칸의 「전투」 · 「회피」를 누르면 상대를 고른다 — 같은 장소 · 교전한 적이 하나면 그 적으로 바로,
     둘 이상이면 적 그림 타일(지금 상대가 그 안에 있고 바꾸는 것이 아니면 그대로). 「대상: … ⇄」 단추는 늘 고르기 창. */
  function chooseTestKind(kind) {
    if (!['fight', 'evade'].includes(kind)) {
      change((next) => rules().setTestKind(next, kind));
      return;
    }
    pickTestFoe(kind, false);
  }

  function pickTestFoe(kind, always) {
    const current = table();
    const tester = current.seats[current.test.seat];
    const near = rules().testFoes(current, tester);
    const evadable = kind === 'evade' && !always ? near.filter((enemy) => rules().canEvade(tester, enemy)) : [];
    const foes = (evadable.length ? evadable : near).concat(
      rules()
        .aimTargets(current, tester, kind)
        .map((uid) => ({ uid })),
    );
    const keep = foes.find((enemy) => enemy.uid === current.test.target);
    if (!foes.length) {
      MKH.app.status('같은 장소에 있거나 교전한 적이 없어요.');
    } else if (foes.length === 1 || (keep && !always)) {
      change((next) => rules().setTestKind(next, kind, (keep || foes[0]).uid));
    } else {
      ui.pendingTestKind = kind;
      openTargets('testFoe', '', enemyTargets(foes.map((enemy) => enemy.uid)), {
        title: kind === 'fight' ? '누구와 싸울까요?' : '누구에게서 벗어날까요?',
        hint: '같은 장소에 있거나 교전한 적이에요.',
      });
    }
  }

  /* 판정 하나를 가리는 열쇠(누가 · 무슨 판정 · 몇 라운드) — 접어 둔 것은 그 판정 동안만. */
  function testKey(test) {
    return test ? [test.seat, test.kind, table().round].join(':') : '';
  }

  function testFolded(current) {
    return Boolean(current.test) && ui.testFold === testKey(current.test);
  }

  /* 12-23 22:11 망령 「스킬체크 … 조작 더 개선」: 휴대폰처럼 판정 칸이 다른 칸들 사이에 끼는 화면에서는 내 조사자의 판정이 열리면 그 칸으로 데려가고,
     끝나면 보던 자리로 돌아온다(맵 위에 떠 있는 넓은 화면은 그대로). */
  let testFollowed = '';
  let sightBefore = null;

  function followTest(test, seat) {
    const now = test && seat && test.seat === seat.id ? testKey(test) : '';
    if (Boolean(now) === Boolean(testFollowed)) {
      testFollowed = now;
      return;
    }
    testFollowed = now;
    const panel = root().querySelector('.rtest');
    if (now && getComputedStyle(panel).position !== 'absolute') {
      const box = scrollerOf(root()) || document.scrollingElement;
      sightBefore = { box, top: box.scrollTop };
      panel.scrollIntoView({ block: 'start' });
    } else if (!now && sightBefore) {
      sightBefore.box.scrollTop = sightBefore.top;
      sightBefore = null;
    }
  }

  /* 판정 창의 「내 카드로」: 플레이 영역 카드의 판정 능력을 바로(대상이 여럿이면 이어서 고른다). */
  function pressTestAct(uid, index) {
    ui.focus = { reopen: openTestMenu, zone: 'play', uid };
    pressAct(index);
  }

  /* 판정하는 조사자의 손 카드 한 장을 올리거나 내린다. */
  function toggleCommit(index) {
    const seat = table().seats[table().test.seat];
    commitThenSeal(seat.id, seat.hand[index], () => change((next) => rules().toggleCommit(next, index)));
  }

  /* 손 카드를 판정에 올린다: 판정하는 조사자면 손 번호로(committed), 다른 조사자면 그 사람의 손에서 꺼내(assist — 16:59 망령 「남들도 다른 사람 판정창 보고 커밋 던져줄 수 있게」). */
  function commitFromHand(index) {
    const current = table();
    const test = current.test;
    const seat = shownSeat(current);
    if (!test || !seat) {
      return;
    }
    if (test.seat !== seat.id) {
      commitThenSeal(seat.id, seat.hand[index], () => change((next) => rules().assistCommit(next, seat.id, index)));
    } else if (!test.committed.includes(index)) {
      toggleCommit(index);
    }
  }

  /* 12-23 남의 판정: 토큰을 뽑기 전이고 올리면 합이 오르는 카드는 누르면 바로 올라간다(올린 카드를 누르면 손으로 돌아온다). 「신속」 카드는 낼 수도 있으니 카드 창으로. */
  function helpsTester(current, index) {
    const { test } = current;
    const seat = shownSeat(current);
    if (!test || test.seat === seat.id || current.drawn.length || rules().isFast(cardOf(seat.hand[index]))) {
      return false;
    }
    const { gain, why } = rules().commitGain(current, seat, index);
    return gain > 0 && !why;
  }

  /* 판정 중인 조사자의 손 카드는 누르면 바로 판정에 올리고 내린다(커밋이 가장 잦은 동작이라 창을 거치지 않는다). 그 밖에는 동작 창. */
  /* 12-10 미스캐토닉 박물관 2인 시험: 토큰을 뽑은 뒤 손 카드를 눌렀더니 판정에 올라가 버렸다(규칙상 올리기는 뽑기 전) —
     뽑은 뒤에는 누르면 카드 창이 열린다(뽑은 뒤 내는 카드도 있다). 올린 카드는 눌러서 내릴 수 있고, 끌어다 놓으면 그래도 올라간다(손으로 고치기). */
  function pressHandCard(index) {
    const current = table();
    const test = current.test;
    const committing = test && test.seat === shownSeat(current).id && (!current.drawn.length || test.committed.includes(index));
    /* 12-16 23:34 팀원 제보 「'연습이 완벽을 만든다'를 테스트 도중에 사용하려고 해도 무조건 커밋으로만 쓰이고 내는 기능이 없습니다」:
       판정 중이라도 「신속」 카드(아직 안 올린 것)는 카드 창을 연다 — 「판정에 올리기」와 「내기」 중에 고른다. */
    const fast = committing && !test.committed.includes(index) && rules().isFast(cardOf(shownSeat(current).hand[index]));
    if (committing && !fast) {
      toggleCommit(index);
    } else if (helpsTester(current, index)) {
      commitFromHand(index);
    } else {
      openHandCard(index, fast);
    }
  }

  /* 카드 창의 「붙은 카드 n장 — 내기 · 보기」(12-17 03:51). */
  function attachedButton(item) {
    const shown = (item.attached || []).filter((entry) => !entry.hidden).length;
    return shown
      ? [['attachedCards', '붙은 카드 ' + shown + '장 — 플레이 · 보기', { primary: true, id: shownSeat(table()).id + ':' + item.uid }]]
      : [];
  }

  /* 12-20 15:56 망령 「수동 조작이 불가한 것들」: 체력 · 정신력이 있는 자산에 직접 놓는 피해 · 공포(광란에 빠진 광부 「주민 자산마다 피해 1」 · 직접 공포 …) —
     피해 나누기 창은 조사자가 받은 것을 옮기는 길이라, 카드 효과로 자산에 바로 놓을 때는 여기서. 다 차면 버리는 것은 사람이. */
  function assetHurtCounters(item, id) {
    const max = (kind) => rules().soakLimit(item, kind);
    return (
      (max('damage') ? view().counter('cardHurt', item.damage || 0, '피해', max('damage'), id + '|damage') : '') +
      (max('horror') ? view().counter('cardHurt', item.horror || 0, '공포', max('horror'), id + '|horror') : '')
    );
  }

  /* 12-21 자산이 받은 피해 · 공포를 다른 자산 · 조사자에게 1씩 옮기는 단추(받은 것이 있을 때만). */
  function hurtMoveButtons(item, id) {
    return [
      ['damage', '피해'],
      ['horror', '공포'],
    ]
      .filter(([kind]) => item[kind] > 0)
      .map(([kind, word]) => ['cardHurtMoveOpen', '이 카드의 ' + word + ' 1 옮기기…', { id: id + '|' + kind }]);
  }

  function openZoneCard(id) {
    const [zone, uid] = id.split(':');
    const item = rules().zoneItem(shownSeat(table()), zone, uid);
    const sealed = (item.sealed || []).map(
      (token, index) =>
        `<button class="ghost mini" data-do="cardRelease" data-id="${index}" title="봉인 풀기">${view().tokenChip(token)} 풀기</button>` +
        (MKH.auto.sealUse(item.code) ? `<button class="ghost mini" data-do="cardSealUse" data-id="${index}">판정에 쓰기</button>` : ''),
    );
    const buttons = rules()
      .cardButtonsFor(shownSeat(table()), item)
      .map(({ button, index }) => ['cardButton', button.label, { id: String(index) }]);
    const acts = (item.facedown ? [] : MKH.auto.acts(item.code)).map((act, index) => [
      'cardAct',
      '행동: ' + act.label,
      { id: String(index), primary: !item.exhausted },
    ]);
    const canSeal = rules().sealable(table(), item).length > 0;
    ui.focus = { reopen: () => openZoneCard(id), zone, uid };
    openDialog('sheet', {
      title: item.facedown ? '뒷면 카드' : cardOf(item.code).name,
      code: item.facedown ? '' : item.code,
      art: item.facedown ? view().backHtml('뒷면', 1, 'dialogClose') : '',
      body:
        view().counter('cardToken', item.tokens || 0, '토큰(탄약 · 충전 · 피해)', 0, id) +
        view().counter('cardDoom', item.doom || 0, '파멸 (판의 파멸로 셈)', 0, id, 'doom') +
        assetHurtCounters(item, id) +
        (item.tag || ui.tagging === uid ? view().tagField(item) : '') +
        view().upgradesHtml(shownSeat(table()), item.code) +
        view().tabooNote(item.code) +
        (sealed.length ? `<div class="bar"><small>봉인한 토큰</small>${sealed.join('')}</div>` : ''),
      primary: acts.concat(
        [['cardExhaust', item.exhausted ? '준비시키기' : '소진시키기(사용)', { primary: !acts.length, id }]],
        attachedButton(item),
        hurtMoveButtons(item, id),
        buttons,
      ),
      /* 영구 카드는 손으로 · 버리기를 안 단다(state.js isPermanent). */
      secondary: (rules().isPermanent(item.code)
        ? []
        : [
            ['zoneReturn', '손으로 되돌리기'],
            ['zoneDiscard', rules().isUnowned(shownSeat(table()), item.code) ? '버리기 (덱에 든 카드가 아니라 게임에서 빠져요)' : '버리기'],
            ['zoneMove', '옮기기… (다른 조사자에게 그대로 · 조우 덱 · 승점 더미 …)'],
            ['zoneTagOpen', '이름표 붙이기'],
            ['zoneFacedown', item.facedown ? '앞면으로 돌리기' : '뒷면으로 놓기 (글이 없는 카드로 침)'],
          ].concat(hollowOffer(table(), 'zoneHollow'))
      ).concat(
        canSeal && MKH.auto.sealsDrawn(item.code) ? [['cardSealOpen', '방금 뽑은 토큰 봉인']] : [],
        [['sealOpen', '혼돈 토큰 봉인 · 풀기 (주머니에서 골라)', { id: 'card:' + uid }]],
        [['zoneAttachAny', '판의 적 · 자산에 옮겨 붙이기…']],
        faceOffer(item.code, 'zoneFlip'),
      ),
    });
  }

  /* 12-20 12:09 망령 「열쇠 같은 카드 앞면 뒷면 뒤집을 수 있어?」: 다른 면이 제 번호를 가진 카드는 「다른 면으로 뒤집기」, 그림만 있는 뒷면은 「뒷면 크게 보기」. */
  /* 12-20 15:56 방벽: 방벽이 놓인 길만 장소 창에 − + 칸으로(새로 놓는 것은 「이어진 길에 방벽 놓기…」). */
  function barrierCounters(place) {
    return Object.entries(place.barriers || {})
      .map(([uid, count]) => {
        const other = rules().placeOf(table(), uid);
        return other ? view().counter('placeBarrier', count, '방벽 — 「' + cardOf(other.code).name + '」 쪽', 0, uid) : '';
      })
      .join('');
  }

  /* 12-20 15:56 망령 「수동 조작이 불가한 것들」: 판의 적 · 장소를 제 번호가 있는 다른 면으로(같은 종류의 면일 때만 — 적-장소는 enemyLocationOffer). */
  function otherFaceOffer(code, type, action) {
    const to = rules().flipFaceOf(code, type);
    return to ? [[action, '다른 면 「' + cardOf(to).name + '」(으)로 뒤집기']] : [];
  }

  function faceOffer(code, action) {
    const to = rules().otherFace(code);
    if (to) {
      return [[action, '다른 면 「' + cardOf(to).name + '」(으)로 뒤집기']];
    }
    return MKH.locmap.hasBack(code) ? [['zoomBack', '뒷면 크게 보기', { id: code }]] : [];
  }

  /* 12-10 00:35 망령 「응 계속 해」(대상 고르기): 카드 단추가 대상을 골라야 하면(「적 피해 1」 · 「치유 …」) 후보를 묻는다 — 하나뿐이어도 누구에게인지 보여 주고 고르게 한다. */
  /* 12-10 00:44 망령 「대상창은 이미지도 띄워주고 하는 식으로 ui 개선 해야지 ㅋㅋ 기초야 이런건」: 대상 고르기는 글 목록이 아니라 그림 타일 창으로(dialogs.js targetHtml) —
     쓰는 카드를 위에, 후보(적 카드 그림 · 조사자 초상과 지금 피해 · 공포)를 타일로. 대상을 고르는 곳은 모두 이 창을 쓴다. */
  /* 12-23 22:46: 후보에 장소가 있으면 장소는 판 위에서 누른다(036_placepick.js) — 적 · 조사자 · 카드가 섞인 고르기는 창에 「장소는 판에서」 단추를 둔다. */
  function openTargets(action, sourceCode, items, words = {}) {
    const asked = { action, source: sourceCode, items, words };
    const others = items.filter((item) => !item.place);
    if (others.length < items.length && others.every((item) => item.plain)) {
      pickTargetPlace(asked);
      return;
    }
    ui.placeAsk = others.length < items.length ? Object.assign({}, asked, { items: items.filter((item) => item.place) }) : null;
    const tiles = ui.placeAsk ? others.concat({ id: '', do: 'targetPlaces', plain: '장소는 판에서 누르기…' }) : items;
    openDialog('target', Object.assign({ table: table(), action, source: sourceCode, items: tiles }, words));
  }

  /* 조사자 · 장소를 고르는 후보(그림 타일). extras: 글만 있는 후보 [[값, 글]](「교전 해제」 · 「판 밖」). */
  function whoTargets(seats, extras = []) {
    return seats.map((seat) => ({ id: seat.id, who: seat.id })).concat(extras.map(([id, plain]) => ({ id, plain })));
  }

  /* 12-17 01:08: 고르는 출현 — 그 적이 설 수 있는 장소만 판 위에서 빛나게 하고 누른 곳에 놓는다(02:13 그림 타일 창에서 바꿈). */
  function openSpawnPick(uid) {
    const ask = (table().spawnAsk || []).find((item) => item.uid === uid);
    const enemy = table().enemies.find((item) => item.uid === uid);
    if (!ask || !enemy) {
      return;
    }
    const hint = MKH.text.josa(
      '「' + cardOf(enemy.code).name + '」이(가) 나타날 곳(' + ask.how + ')을 판에서 눌러 주세요 — 빛나는 장소만 고를 수 있어요.',
    );
    pickPlace(hint, (next, placeUid) => rules().spawnAt(next, uid, placeUid), ask.places);
  }

  function enemyTargets(uids) {
    return uids.map((uid) => (rules().aimOf(table(), uid) ? { id: uid, aim: uid } : { id: uid, enemy: uid }));
  }

  function pressCardButton(index) {
    const targets = rules().buttonTargets(table(), shownSeat(table()), focusItem(table()), index);
    if (!targets) {
      runCardButton(index, '');
    } else if (!targets.length) {
      MKH.app.status('고를 대상이 없어요(같은 장소의 적 · 치유할 피해나 공포).');
    } else {
      ui.pendingButton = index;
      openTargets('cardButtonTarget', focusItem(table()).code, targets);
    }
  }

  /* 12-16 23:42 조사자 능력 단추(애그니스 「적 피해 1」): 대상을 골라야 하면 카드 단추처럼 그림 타일로 묻는다. */
  function pressSeatButton(index) {
    const seat = shownSeat(table());
    const targets = rules().buttonTargets(table(), seat, null, index);
    if (!targets) {
      tellUnmet(seat, null, index);
      let ran = false;
      changeSeat((mine, next) => {
        ran = rules().pressButton(next, mine, null, index);
      });
      const bury = MKH.auto.buttons(seat.code)[index].effects.find((effect) => effect.op === 'sideBury');
      if (ran && bury) {
        openSideBury(seat.id, bury);
      }
    } else if (!targets.length) {
      MKH.app.status('고를 대상이 없어요(같은 장소의 적 · 치유할 피해나 공포).');
    } else {
      ui.pendingButton = index;
      openTargets('seatButtonTarget', seat.code, targets);
    }
  }

  /* 12-17 02:34: 조건이 안 맞아 아무 일도 안 한 단추는 까닭을 바로 알린다(기록 줄만으로는 안 눌린 것처럼 보였다). */
  function tellUnmet(seat, item, index) {
    const words = rules().unmetWords(table(), seat, item, index);
    if (words.length) {
      MKH.app.status(words.join(' · '));
    }
  }

  /* 12-19 장소 단추도 대상을 골라야 하면(거리 세 장의 「적 피해 3」) 카드 단추처럼 후보 창을 연다. */
  function pressPlaceButton(index) {
    const place = focusPlace(table());
    const targets = rules().buttonTargets(table(), actor(table()), place, index);
    if (!targets) {
      thenDecide(() => changeActor((seat, next) => rules().pressButton(next, seat, focusPlace(next), index)));
    } else if (!targets.length) {
      MKH.app.status('고를 대상이 없어요.');
    } else {
      ui.pendingButton = index;
      openTargets('placeButtonTarget', place.code, targets);
    }
  }

  function runCardButton(index, target) {
    const code = focusItem(table()).code;
    tellUnmet(shownSeat(table()), focusItem(table()), index);
    let ran = false;
    const before = decideIds();
    changeSeat((seat, next) => {
      ran = rules().pressButton(next, seat, focusItem(next), index, target);
    });
    const effects = MKH.auto.buttons(code)[index].effects;
    const search = effects.find((effect) => effect.op === 'searchDeck');
    const peek = effects.find((effect) => effect.op === 'marketPeek');
    const host = shownSeat(table()).id + ':' + ui.focus.uid;
    if (ran && search) {
      openSearch(code, search.count, searchSeatOf(effects, target));
    } else if (ran && peek) {
      openMarket(host, peek.count);
    } else if (ran && effects.some((effect) => effect.op === 'drawAttached')) {
      openAttachedList(host);
    } else if (target) {
      dialogs().close();
    }
    openNewDecide(before);
  }

  /* 12-10 00:58 망령 「덱 검색 창」: 카드의 「덱 위 N장에서 찾아 뽑기」 단추(구문 「덱 검색 3」 · 「덱 검색 모두」)를 누르면 그 장수를 그림으로 펴고,
     하나를 고르면 손으로 가져오고 덱을 섞는다. 못 찾았으면 「덱만 섞기」. 무엇을 찾는지(주문 · 책 …)는 카드 글대로 사람이 고른다. */
  /* 찾는 장수가 이만큼까지면 카드를 크게 편다(글이 읽히게). */
  const BIG_SEARCH = 9;

  /* 12-17 10:03 망령 「해봐 그럼」(낡은 지식의 서 · 갖은 수단과 방법 · 최악의 상황에 대비하다): 「조사자 고르기」 뒤의 덱 검색은 고른 조사자의 덱을 편다. */
  function searchSeatOf(effects, target) {
    const pick = effects.findIndex((effect) => effect.op === 'pickSeat');
    const search = effects.findIndex((effect) => effect.op === 'searchDeck');
    return pick >= 0 && pick < search && table().seats[target] ? target : shownSeat(table()).id;
  }

  /* again = 찾기 도중에 창만 다시 펴는 때(맨디 톰슨 — 「찾을 때」 일은 한 번만). */
  function openSearch(code, count, seatId = shownSeat(table()).id, again = false) {
    let goesOn = true;
    if (!again && rules().searchWatched(table(), seatId, count)) {
      change((next) => {
        goesOn = rules().searchFound(next, seatId, count);
      });
    }
    if (!goesOn) {
      dialogs().close();
      return;
    }
    const seat = table().seats[seatId];
    ui.searchSeat = seatId;
    ui.searchCode = code;
    ui.searchCount = count;
    ui.searchTwice = again && ui.searchTwice;
    const shown = count ? Math.min(count, seat.deck.length) : seat.deck.length;
    openDialog('pile', {
      title: '「' + cardOf(code).name + '」 — ' + seat.name + '의 덱 ' + (count ? '맨 위 ' + shown + '장' : '전체') + '에서 찾기',
      codes: seat.deck.slice(0, shown),
      takes: [['searchTake', '뽑고 덱 섞기']],
      note: '카드 글의 조건에 맞는 카드를 골라 주세요. 고르면 손으로 오고 덱을 섞어요.',
      foot: searchFootHtml(code),
      big: shown <= BIG_SEARCH,
    });
  }

  /* 피해 나누기 창(지금 매트에 보이는 조사자의 것). 옮길 때마다 새 모습으로 다시 연다. */
  function openSoak(seatId = ui.soakSeat || shownSeat(table()).id) {
    ui.soakSeat = seatId;
    openDialog('soak', { table: table(), seatId, hitId: ui.soakHit || '' });
  }

  /* 피해 나누기 창이 보여 주는 조사자를 고친다(매트에 보이는 조사자와 다를 수 있다 — 적의 공격을 받은 조사자). */
  function changeSoakSeat(edit) {
    change((next) => edit(next.seats[ui.soakSeat], next));
  }

  /* 멀리건 창: 첫 손을 그림으로 펴고 바꿀 카드를 고른다(누를 때마다 다시 연다). */
  function openMulligan() {
    const seat = shownSeat(table());
    const count = ui.mulliganPicks.length;
    openDialog('pile', {
      title: seat.name + ' — 멀리건(첫 손 바꾸기)',
      codes: seat.hand,
      takes: [['mulliganPick', '바꿀 카드로']],
      marks: ui.mulliganPicks,
      markedLabel: '바꿈 — 취소',
      note: '바꿀 카드를 고른 뒤 「바꾸기」를 눌러 주세요. 고른 만큼 새로 뽑고, 고른 카드는 덱에 섞어요. 한 번만 할 수 있어요.',
      foot:
        '<button class="ghost" data-do="mulliganKeep">그대로 시작</button>' +
        `<button data-do="mulliganGo"${count ? '' : ' disabled'}>고른 ${count}장 바꾸기</button>`,
      big: true,
    });
  }

  function pickMulligan(index) {
    ui.mulliganPicks = ui.mulliganPicks.includes(index) ? ui.mulliganPicks.filter((item) => item !== index) : ui.mulliganPicks.concat(index);
    openMulligan();
  }

  function finishMulligan(picks) {
    changeSeat((seat, next) => {
      rules().mulligan(next, seat, picks);
    });
    ui.mulliganPicks = [];
    dialogs().close();
  }

  /* 12-16 22:27 「조우 덱에서 카드를 찾는 기능이 필요해보여요」 · 22:29 「(조우 덱과 버린 조우 카드 더미에서 구울 적을 하나 찾아 그 카드를 뽑습니다) 이런류가 꽤 많으니까」:
     조우 덱 · 버린 더미(from 'deck' · 'discard' · 'both')를 그림으로 펴서 한 장을 꺼낸다 — 「꺼내 공개」는 뽑은 것처럼(적 출현 · 폭로), 「따로 두기」는 따로 둔 카드로.
     덱(과 함께 찾기)은 이름 차례로 펴서 덱 차례를 숨기고 꺼낸 뒤 섞는다. find = 거를 것(특성 「Ghoul|Geist」 · 「이름」 — 기호 토큰의 찾아 뽑기), 창 머리의 찾기 칸으로 글로도 거른다. */
  const ENC_FIND_FROM = { deck: ['deck'], discard: ['discard'], both: ['deck', 'discard'] };

  function encFindFits(entry, find, word) {
    const card = cardOf(entry.code);
    const anyEnemy = find === '적';
    const traits = find && !anyEnemy && !find.startsWith('「') ? find.split('|') : [];
    const named = find && find.startsWith('「') ? find.slice(1, -1).toLowerCase() : '';
    const traitList = String(card.traits_en || '').split(/\.\s*/);
    const names = (card.name + ' ' + (card.name_en || '') + ' ' + (card.traits || '') + ' ' + (card.traits_en || '')).toLowerCase();
    return (
      (!anyEnemy || card.type_code === 'enemy') &&
      (!traits.length || (card.type_code === 'enemy' && traits.some((trait) => traitList.includes(trait)))) &&
      (!named || names.includes(named)) &&
      (!word || names.includes(word))
    );
  }

  function encFindEntries(current, from, find, query) {
    const word = String(query || '')
      .trim()
      .toLowerCase();
    const entries = ENC_FIND_FROM[from]
      .flatMap((pile) => current.enc[pile].map((code, index) => ({ pile, index, code })))
      .concat(rules().voidEntries(current))
      .filter((entry) => encFindFits(entry, find, word));
    return from === 'discard'
      ? entries.reverse()
      : entries.sort((left, right) => cardOf(left.code).name.localeCompare(cardOf(right.code).name, 'ko'));
  }

  const ENC_FIND_WHERE = { deck: '조우 덱', discard: '조우 버린 더미', both: '조우 덱 · 버린 더미' };

  function openEncounterSearch(from, find = '', query = '') {
    const entries = encFindEntries(table(), from, find, query);
    ui.encFind = { from, find, entries };
    const wanted = find ? ' — ' + view().encounterFindLabel(table(), find) : '';
    openDialog('pile', {
      title: ENC_FIND_WHERE[from] + '에서 찾기' + wanted + ' (' + entries.length + '장)',
      codes: entries.map((entry) => entry.code),
      takes: [
        ['encFindShow', '꺼내 공개'],
        ['encFindAside', '따로 두기'],
        ['encFindMove', '옮기기…'],
      ],
      head: `<input type="search" class="encfind" data-encfind="1" value="${MKH.text.escape(query)}" placeholder="이름 · 특성으로 거르기" aria-label="조우 카드 찾기">`,
      note:
        from === 'discard'
          ? '맨 위(가장 최근에 버린 것)부터예요.'
          : '이름 차례로 보여요(덱 차례는 숨김). 「꺼내 공개」는 뽑은 것처럼(적은 출현 · 재앙은 폭로), 「따로 두기」는 따로 둔 카드로 — 꺼내면 조우 덱을 섞어요.',
      foot: from === 'discard' ? '' : '<button class="ghost" data-do="encounterDo" data-id="shuffle">못 찾았어요 — 덱만 섞기</button>',
      big: entries.length <= BIG_SEARCH,
    });
  }

  /* 찾기 칸에 적으면 창을 다시 그리고 칸으로 돌아온다(글자 끝에 커서). */
  function refilterEncounterSearch(input) {
    const { from, find } = ui.encFind;
    openEncounterSearch(from, find, input.value);
    const again = MKH.dom.byId('roomDialog').querySelector('[data-encfind]');
    if (again) {
      again.focus();
      again.setSelectionRange(again.value.length, again.value.length);
    }
  }

  function takeEncounterCard(shownIndex, where) {
    const { from, entries } = ui.encFind;
    const entry = entries[shownIndex];
    dialogs().close();
    change((next) => rules().takeEncounter(next, actor(next), entry.pile, entry.index, where, from !== 'discard'));
  }

  /* 12-19 정신분석(0레벨) 「뽑거나, 공포 2 치유하고 그대로 덱 위로」: 구문 「덱 검색 대신: 공포 -n」이면 고르지 않는 단추가 하나 더. */
  function searchFootHtml(code) {
    const instead = MKH.auto.searchRule(code, 'searchInstead');
    const helper = rules().searchHelper(table(), ui.searchSeat);
    const more = helper && ui.searchCount && ui.searchCount < table().seats[ui.searchSeat].deck.length;
    return (
      (more ? `<button class="ghost" data-do="searchMore">${MKH.text.escape(helper.name)} — 3장 더 보기</button>` : '') +
      (helper ? `<button class="ghost" data-do="searchTwice">${MKH.text.escape(helper.name)} — 하나 더 고르기</button>` : '') +
      '<button class="ghost" data-do="searchNone">못 찾았어요 — 덱만 섞기</button>' +
      (instead ? `<button class="ghost" data-do="searchInstead">뽑지 않고 공포 ${instead.count} 치유 — 덱 위 그대로</button>` : '')
    );
  }
  /* 12-23 맨디 톰슨(라운드 1회): 3장 더 보거나, 고를 것을 하나 더. */
  function searchMore() {
    change((next) => rules().spendSearchHelp(next, ui.searchSeat, '3장을 더 봐요'));
    openSearch(ui.searchCode, ui.searchCount + 3, ui.searchSeat, true);
  }

  function searchTwice() {
    change((next) => rules().spendSearchHelp(next, ui.searchSeat, '하나를 더 골라요'));
    ui.searchTwice = true;
    openSearch(ui.searchCode, ui.searchCount, ui.searchSeat, true);
  }

  function finishSearch(index) {
    if (ui.searchTwice && index >= 0) {
      ui.searchTwice = false;
      change((next) => rules().takeFromPile(next, next.seats[ui.searchSeat], 'deck', index));
      openSearch(ui.searchCode, ui.searchCount && ui.searchCount - 1, ui.searchSeat, true);
      return;
    }
    const after = MKH.auto.searchRule(ui.searchCode, 'searchAfter');
    change((next) => {
      const seat = next.seats[ui.searchSeat] || shownSeat(next);
      if (index >= 0) {
        rules().takeFromPile(next, seat, 'deck', index);
      }
      rules().shuffleDeck(next, seat);
      if (after) {
        rules().searchHeal(next, seat, after.count);
      }
    });
    nextSearchTurn();
  }
  function searchInstead() {
    const instead = MKH.auto.searchRule(ui.searchCode, 'searchInstead');
    change((next) => rules().searchHeal(next, next.seats[ui.searchSeat] || shownSeat(next), instead ? instead.count : 0));
    nextSearchTurn();
  }
  function nextSearchTurn() {
    dialogs().close();
    const turn = (ui.searchQueue || []).shift();
    if (turn && table().seats[turn.seatId]) {
      openSearch(turn.code, turn.count, turn.seatId);
    }
  }

  /* 12-09 23:00 망령 「무기/주문 공격」: 카드의 행동 능력(구문 「행동 …」) — 대상이 여럿이면 고르고, 하나면 바로 판정을 연다. */
  function pressAct(index) {
    const seat = shownSeat(table());
    const item = focusItem(table());
    const act = MKH.auto.acts(item.code)[index];
    const targets = rules().actTargets(table(), seat, act, item);
    if (!targets.length) {
      MKH.app.status(noActTarget(act));
      return;
    }
    ui.pendingAct = index;
    if (targets.length === 1) {
      runAct(index, targets[0]);
      return;
    }
    openTargets('cardActTarget', item.code, enemyTargets(targets));
  }

  function noActTarget(act) {
    const words = {
      investigate: '장소에 있어야 조사할 수 있어요.',
      evade: '회피는 나와 교전한 적에게만 할 수 있어요 — 지금은 그런 적이 없어요.',
    };
    return words[act.kind] || '교전 중이거나 같은 장소에 있는 적이 없어요.';
  }

  function runAct(index, targetUid) {
    thenDecide(() => {
      changeSeat((seat, next) => rules().pressAct(next, seat, focusItem(next), index, targetUid));
      dialogs().close();
    });
  }

  /* ── 카드 옮기기(12-17 06:57 망령 「조작 자유도도 대폭 개선하고. 수동처리 하려면 이거저거 할 수 있어야지」) ──
     따로 둔 카드 · 승점 더미 · 조우 덱/버린 더미 찾기 · 시나리오 더미 · 판의 적 · 보유 카드 찾기에서 「옮기기…」 → 갈 곳(표 MOVE_DESTS) →
     조사자 · 장소 · 칸이 필요한 곳이면 그것을 고른다(그림 타일 · 판 위). 실행은 state.js moveCard 한 벌. */
  /* 12-17 08:54 탑승물 창: 카드 그림 · 탄 사람 · 운전자, 타기 / 내리기(지금 조작하는 조사자), 옮기기(판 위에서 — 갈 수 있는 곳만 빛남), 시동, 운전자 바꾸기, 치우기. */
  function openVehicle(uid) {
    const current = table();
    const vehicle = rules().vehicleByUid(current, uid);
    if (!vehicle) {
      return;
    }
    const rule = rules().vehicleRule(vehicle);
    const me = actor(current);
    const riding = me && vehicle.riders.includes(me.id);
    const names = vehicle.riders.map((id) => current.seats[id].name + (id === vehicle.driver ? '(운전자)' : ''));
    ui.focus = { reopen: () => openVehicle(uid), vehicle: uid };
    openDialog('sheet', {
      title: '탑승물 — ' + cardOf(vehicle.code).name,
      code: vehicle.code,
      stats: [
        ['탄 사람', vehicle.riders.length + (rule.limit ? ' / ' + rule.limit : '')],
        ['상태', rule.locked ? '달림' : rule.flip ? '멈춤' : '—'],
      ],
      note:
        (names.length ? '탄 사람: ' + names.join(' · ') + '. ' : '아무도 안 탔어요. ') +
        '탄 조사자는 탑승물의 장소에 있고 스스로 움직이지 못해요(타고 내리기는 라운드에 한 번).',
      body: Number(cardOf(vehicle.code).health)
        ? view().trackHtml('hp', 'damage', 'vehicleDamage', '받은 피해 / 체력', vehicle.damage || 0, Number(cardOf(vehicle.code).health))
        : '',
      primary: (me ? [riding ? ['vehicleLeave', '내리기', { primary: true }] : ['vehicleBoard', '타기', { primary: true }]] : [])
        .concat(
          rule.move
            ? [
                [
                  'vehicleMove',
                  '옮기기 — 이어진 ' +
                    (rule.move.trait ? MKH.data.traitName(rule.move.trait) || rule.move.trait : '') +
                    ' 장소로 (행동 1' +
                    (rule.move.drawFirst ? ' · 먼저 조우 카드' : '') +
                    (rule.move.oncePerRound ? ' · 라운드에 한 번' : '') +
                    (rule.move.driver ? ' · 운전자' : '') +
                    ')',
                  { primary: true },
                ],
              ]
            : [],
        )
        .concat(rule.flip ? [['vehicleFlip', rule.locked ? '시동 끄기 (행동 1 · 운전자)' : '시동 켜기 (행동 1 · 운전자)', { primary: true }]] : [])
        .concat(
          MKH.auto.vehicleLaunch(vehicle.code)
            ? [
                [
                  'vehicleLaunch',
                  '발사! — 단서 ' + MKH.auto.vehicleLaunch(vehicle.code).per * current.order.length + ' (모두 모아서) · 신속',
                  { primary: true },
                ],
              ]
            : [],
        )
        .concat(MKH.auto.mineCart(vehicle.code) ? cartButtons(current, vehicle) : []),
      secondary: vehicle.riders
        .filter((id) => id !== vehicle.driver)
        .map((id) => ['vehicleDriver', MKH.text.josa(current.seats[id].name + '을(를) 운전자로'), { id }])
        .concat(me && !riding ? [['vehicleForceBoard', '옮겨 타기 (손으로 — 달리는 중에도)']] : [])
        .concat(riding ? [['vehicleForceLeave', '카드 효과로 내리기 (밀항자 · 끌려 들어가다 — 이번 라운드 다시 못 탐)']] : [])
        .concat([
          ['vehicleMoveFree', '손으로 옮기기 (카드 효과)'],
          ['vehicleRemove', '판에서 치우기'],
        ]),
    });
  }

  /* 12-23 03:42 망령 「ui 등은 개선해두고」: 광차 창의 단추 — 한 칸(닿는 곳 · 탈선이면 그렇다고)과 돌릴 수 있는 쪽(그 장소의 선로가 뻗은 쪽만, 선로가 안 적힌 장소는 넷 다). */
  function cartButtons(current, vehicle) {
    const facing = vehicle.facing || '오른쪽';
    const reach = (way) => {
      const next = rules().cartNextPlace(current, vehicle, way);
      return next ? '「' + MKH.data.placeName(next) + '」' : '이어진 선로 없음';
    };
    const here = rules().placeOf(current, vehicle.at);
    const rails = here ? MKH.auto.rails(here.code) : [];
    return [['vehicleCartStep', '광차 한 칸 — ' + facing + ', ' + reach(facing), { primary: true }]].concat(
      (rails.length ? rails : ['위', '아래', '왼쪽', '오른쪽'])
        .filter((way) => way !== facing)
        .map((way) => ['vehicleFacing', '방향 ' + way + ' — ' + reach(way), { id: way }]),
    );
  }

  function pickVehiclePlace(byHand) {
    const uid = ui.focus.vehicle;
    const vehicle = rules().vehicleByUid(table(), uid);
    const only = byHand
      ? null
      : rules()
          .vehicleTargets(table(), vehicle)
          .map((place) => place.uid);
    pickPlace(
      MKH.text.josa('「' + cardOf(vehicle.code).name + '」을(를) 옮길 장소를 판에서 눌러 주세요.'),
      (next, placeUid) => rules().moveVehicle(next, actor(next) || {}, uid, placeUid, byHand),
      only,
    );
  }

  /* 넘겨주기 창의 고를 것: [칸, 수, 글] — 가진 것보다 많은 줄은 뺀다. */
  const GIVE_AMOUNTS = [
    ['resources', 1, '자원 1'],
    ['resources', 2, '자원 2'],
    ['resources', 3, '자원 3'],
    ['resources', 'all', '자원 모두'],
    ['clues', 1, '단서 1'],
    ['clues', 2, '단서 2'],
    ['clues', 'all', '단서 모두'],
  ];

  const MOVE_DESTS = [
    ['hand', '조사자의 손', 'seat'],
    ['play', '조사자의 플레이 영역', 'seat'],
    ['threat', '조사자의 위협 영역', 'seat'],
    ['seatDeck', '조사자의 덱에 섞기', 'seat'],
    ['seatDeckTop', '조사자의 덱 맨 위', 'seat'],
    ['seatDeckBottom', '조사자의 덱 맨 밑', 'seat'],
    ['seatDiscard', '조사자의 버린 더미', 'seat'],
    ['hollow', '조사자의 공허로 (비플레이)', 'seat'],
    ['spawn', '적으로 판에 출현', 'place', 'enemy'],
    ['turned', '뒷면 적으로 놓기 (전투 1 · 체력 1 · 회피 1 · 피해 1)', 'place'],
    ['attach', '장소에 부착', 'place'],
    ['under', '장소 밑에 뒷면으로', 'place'],
    ['vehicle', '판에 탑승물로 놓기', 'place', 'asset'],
    ['board', '판에 장소로 놓기', 'cell'],
    ['replace', '판의 장소와 바꾸기 (조사자 · 적 · 토큰은 그대로)', 'place', 'location'],
    ['deckTop', '조우 덱 맨 위'],
    ['deckBottom', '조우 덱 맨 밑'],
    ['deckShuffle', '조우 덱에 섞기'],
    ['mixIn', '덱 맨 위 · 맨 밑 몇 장 사이에 섞기…', 'mix'],
    ['discard', '조우 버린 더미'],
    ['aside', '따로 두기'],
    ['pursuit', '추격 영역 (판 밖의 적)', '', 'enemy'],
    ['victory', '승점 더미'],
    ['agendaNext', '주요사건 덱 — 지금 장 다음에 넣기', '', 'agenda'],
    ['agendaSwap', '지금 주요사건과 바꾸기 (원래 장은 따로 두기)', '', 'agenda'],
    ['actNext', '주요목적 덱 — 지금 장 다음에 넣기', '', 'act'],
    ['actSwap', '지금 주요목적과 바꾸기 (원래 장은 따로 두기)', '', 'act'],
    ['agendaAttach', '주요사건에 붙이기'],
    ['actAttach', '주요목적에 붙이기'],
    ['cardAttach', '판의 적 · 조사자 자산에 붙이기', 'host'],
    ['gone', '게임에서 빼기'],
    /* 12-20 15:56 망령 「수동 조작이 불가한 것들」: 시나리오 더미(단서 덱 · 크툴루 덱 · 테켈리리 …)로. 어느 더미인지는 다음 창에서. */
    ['pileTop', '시나리오 더미 맨 위', 'pile'],
    ['pileBottom', '시나리오 더미 맨 밑', 'pile'],
    ['pileShuffle', '시나리오 더미에 섞기', 'pile'],
  ];

  /* 꺼낸 곳과 같은 일이라 고를 까닭이 없는 갈 곳(판의 적 → 출현 · 판의 장소 → 판에 장소로는 「다른 칸으로 옮기기」). */
  const MOVE_SKIP = { enemy: ['spawn'], place: ['board', 'replace'] };

  /* 여러 장을 한꺼번에 못 보내는 갈 곳(칸 하나 · 바꾸기 · 몇 장 사이에 섞기). */
  const ONE_ONLY = ['board', 'replace', 'mixIn', 'agendaSwap', 'actSwap'];

  /* 옮길 카드 이름. 여러 장이면(src.many — 035_piles.js) 「A」 외 n장. */
  function moveName(src) {
    const rest = (src.many || []).length - 1;
    return '「' + cardOf(src.code).name + '」' + (rest > 0 ? ' 외 ' + rest + '장' : '');
  }

  function moveAll(next, src, dest, arg) {
    return src.many ? rules().moveCards(next, src.many, dest, arg) : rules().moveCard(next, src, dest, arg);
  }

  /* 그 종류만 받는 갈 곳은 고른 카드가 모두 그 종류일 때만. */
  function takesMove(src, [dest, , , only]) {
    const cards = src.many || [src];
    return (
      !(MOVE_SKIP[src.from] || []).includes(dest) &&
      (cards.length < 2 || !ONE_ONLY.includes(dest)) &&
      (!only || cards.every((one) => cardOf(one.code).type_code === only))
    );
  }

  function openMove(src) {
    ui.move = src;
    choose(
      MKH.text.josa(moveName(src) + '을(를) 어디로 옮길까요?'),
      'moveTo',
      /* 12-20 16:36 그 종류만 받는 갈 곳(주요사건 덱 · 판에 장소로 · 적으로 출현 …)을 맨 앞에 — 목록이 길어 아래에 묻혔다. */
      MOVE_DESTS.filter((row) => takesMove(src, row))
        .sort((a, b) => Number(Boolean(b[3])) - Number(Boolean(a[3])))
        .map(([dest, label]) => [dest, label]),
      '카드 효과대로 손으로 옮길 때 써요. 옮긴 일은 기록 · 채팅에 남고, 되돌리기로 무를 수 있어요.',
    );
  }

  function moveTo(dest) {
    const src = ui.move;
    const [, label, need] = MOVE_DESTS.find(([key]) => key === dest);
    const name = moveName(src);
    if (need === 'seat') {
      ui.moveDest = dest;
      openTargets('moveSeat', src.code, whoTargets(rules().seatList(table())), { title: label + ' — 누구?' });
    } else if (need === 'place') {
      const ask = dest === 'replace' ? '과(와) 바꿀 판의 장소를 눌러 주세요.' : '을(를) 둘 장소를 판에서 눌러 주세요.';
      /* 12-28 단추를 마구 눌러 본 시험: 판의 장소에 두는 갈 곳(출현 · 뒷면 적 · 부착 · 밑에 · 탑승물)인데 「판 밖에 두기」가 같이 떠서, 누르면 아무 일도 안 됐다 — 판의 장소만 고르게. */
      pickPlace(
        MKH.text.josa(name + ask),
        (next, placeUid) => moveAll(next, src, dest, placeUid),
        table().places.map((place) => place.uid),
      );
    } else if (need === 'host') {
      ui.moveDest = dest;
      openHosts('moveSeat', src.code);
    } else if (need === 'pile') {
      ui.moveDest = dest;
      const names = (table().piles || []).map((pile) => pile.name);
      choose(
        label + ' — 어느 더미?',
        'movePile',
        names.map((pile) => [pile, pileLabel(pile)]).concat(names.includes(NEW_PILE) ? [] : [[NEW_PILE, '새 더미']]),
        '시나리오 더미는 라운드 · 단계 칸 안에 있어요.',
      );
    } else if (need === 'mix') {
      openMixDeck();
    } else if (need === 'cell') {
      pickSlot(MKH.text.josa(name + '을(를) 놓을 칸을 골라 주세요.'), (next, row, col) => rules().moveCard(next, src, dest, [row, col]));
    } else {
      dialogs().close();
      change((next) => moveAll(next, src, dest));
    }
  }

  /* 보유 카드 찾기: 카드 자료 전체(조우 · 플레이어)에서 이름으로 — 「보유 게임에서 찾아 …」 효과 · 무엇이든 손으로 들일 때. */
  const COLLECTION_MAX = 40;

  function openCollection(query = '') {
    const word = query.trim().toLowerCase();
    const pool = word.length < 2 ? [] : (MKH.data.state.encounter || []).concat(MKH.data.deckPool());
    const found = pool
      .filter((card) =>
        ((card.name || '') + ' ' + (card.name_en || '') + ' ' + (card.traits || '') + ' ' + (card.traits_en || '')).toLowerCase().includes(word),
      )
      .slice(0, COLLECTION_MAX);
    ui.collection = found.map((card) => card.code);
    openDialog('pile', {
      title: '보유 카드에서 찾기' + (word ? ' (' + found.length + (found.length === COLLECTION_MAX ? '+' : '') + '장)' : ''),
      codes: ui.collection,
      takes: [['collectionMove', '옮기기…']],
      head: `<input type="search" class="encfind" data-colfind="1" value="${MKH.text.escape(query)}" placeholder="카드 이름 · 특성(한국어 · 영어) 두 글자부터" aria-label="보유 카드 찾기">`,
      note: '탁자에 없는 카드를 새로 들여요(「보유 게임에서 찾아 …」). 탁자에 이미 있는 카드는 그 자리에서 옮겨 주세요.',
      empty: word.length > 1 ? '그런 카드가 없어요.' : '찾을 카드의 이름을 적어 주세요.',
      big: found.length <= BIG_SEARCH,
    });
  }

  /* 12-23 변신(11076): 보유한 조사자 카드 전체에서 이름 · 직업 · 특성으로 찾아 바꾸기. */
  function openSwapAny(query = '') {
    const word = query.trim().toLowerCase();
    const mine = shownSeat(table()).code;
    const words = (card) => [card.name, card.name_en, card.traits, card.traits_en, card.subname].join(' ').toLowerCase();
    const found = (MKH.data.state.player || []).filter(
      (card) => card.type_code === 'investigator' && !card.hidden && card.code !== mine && word.length > 1 && words(card).includes(word),
    );
    ui.swapCodes = found.slice(0, COLLECTION_MAX).map((card) => card.code);
    openDialog('pile', {
      title: '다른 조사자의 앞면 고르기' + (word.length > 1 ? ' (' + ui.swapCodes.length + '장)' : ''),
      codes: ui.swapCodes,
      takes: [['swapTo', '이 카드로']],
      head: `<input type="search" class="encfind" data-swapfind="1" value="${MKH.text.escape(query)}" placeholder="조사자 이름 · 특성(한국어 · 영어) 두 글자부터" aria-label="조사자 찾기">`,
      note: '능력치 · 특성 · 능력 · 고대 표식이 고른 카드를 따라요. 덱 메뉴의 「조사자 카드 바꾸기」로 되돌릴 수 있어요.',
      empty: word.length > 1 ? '그런 조사자가 없어요.' : '바꿀 조사자의 이름을 적어 주세요.',
      big: found.length <= BIG_SEARCH,
    });
  }

  /* 카드 효과가 여는 창(state effectOpenTool) — 누른 사람의 화면에만. */
  const TOOLS = { swap: () => openSwapAny(''), collection: (tool) => openCollection(tool.query) };

  function openTool(tool) {
    ui.shown = tool.seat;
    TOOLS[tool.tool](tool);
  }

  function refilterCollection(input) {
    const key = input.dataset.swapfind ? 'data-swapfind' : 'data-colfind';
    (input.dataset.swapfind ? openSwapAny : openCollection)(input.value);
    const again = MKH.dom.byId('roomDialog').querySelector('[' + key + ']');
    if (again) {
      again.focus();
      again.setSelectionRange(again.value.length, again.value.length);
    }
  }

  /* 주요사건 · 주요목적을 그 장으로 바로(뒷면 일 없이). */
  function openJump(deckName) {
    const deck = table()[deckName];
    ui.jumpDeck = deckName;
    choose(
      (rules().isAgendaDeck(deckName) ? '주요사건' : '주요목적') + ' — 어느 장으로 바로 갈까요?',
      'threadJump',
      deck.codes.map((code, at) => [String(at), at + 1 + '. ' + cardOf(code).name + (at === deck.at ? ' (지금)' : '')]),
      '「agenda 2a 로 곧바로(1b 처리 없이)」 같은 글이나 잘못 넘긴 것을 고칠 때 — 뒷면 일 · 파멸 넘김은 하지 않아요.',
    );
  }

  /* 12-17 05:40 망령 「특정 특성 범위의 약점을 무작위로 찾아서 플레이어 손에 집어넣는 (+ 이후 아예 시트에 있는 덱에 쳐넣는) 기능」:
     덱 메뉴 → 특성 → 손 · 덱. 기본 약점에 많은 특성만 표 WEAKNESS_TRAITS 로(영어 — 카드 자료의 특성과 맞춘다). */
  const WEAKNESS_TRAITS = [
    ['Madness', '정신 이상'],
    ['Injury', '부상'],
    ['Flaw', '결점'],
    ['Pact', '계약'],
    ['Curse', '저주'],
    ['Monster', '괴물'],
    ['Humanoid', '인간형'],
    ['Omen', '징조'],
  ];

  function chooseWeaknessTrait() {
    const known = new Map(MKH.data.traits().map((entry) => [entry.en, entry.ko]));
    choose(
      '어떤 특성의 기본 약점을 넣을까요?',
      'weakTrait',
      WEAKNESS_TRAITS.map(([en, ko]) => [en, (known.get(en) || ko) + ' (' + en + ')']).concat([[rules().ANY_TRAIT, '아무 기본 약점']]),
      '조건이 붙은 약점(여럿이서만 등)과 이미 가진 약점은 빼고 무작위로 하나 — 넣은 약점은 끝내기 창의 「얻은 카드」에 들어가요.',
    );
  }

  function choose(title, action, items, note) {
    openDialog('choose', { title, action, items, note });
  }

  /* 12-20 손 조작 빈 곳: 「조우 덱 맨 위 n장을 본다(순서를 바꿔 되돌린다 · 하나를 버린다)」 — 덱 전체를 펴는 찾기 창 말고 위에서부터 그 장수만.
     맨 위로 · 맨 밑으로 · 버리기를 누를 때마다 다시 그린다(맨 위로를 차례대로 누르면 마지막에 누른 것이 맨 위). */
  const GLORIA_ROOM = 3;

  function openEncTop(count) {
    /* 12-23 글로리아 골드버그: 볼 때 한 장 더 보고, 하나를 자기 밑에(3장까지) 놓을 수 있다. */
    const looker = shownSeat(table());
    const deeper = rules().looksDeeper(table(), looker);
    ui.encTop = count;
    const codes = table().enc.deck.slice(0, count + deeper);
    openDialog('pile', {
      title: '조우 덱 — 맨 위 ' + codes.length + '장 (왼쪽이 맨 위)',
      codes,
      takes: codes.length
        ? [
            ['encTopTo', '맨 위로', 'deckTop'],
            ['encTopTo', '맨 밑으로', 'deckBottom'],
            ['encTopTo', '버리기', 'discard'],
            ['encTopMove', '옮기기…'],
          ].concat(deeper && rules().underOf(looker).length < GLORIA_ROOM ? [['encTopUnder', looker.name + ' 밑에']] : [])
        : [],
      note: '본 카드는 채팅 기록에 이름이 남아요. 다 봤으면 창을 닫으면 그대로 둬요.',
    });
  }

  /* 12-20 16:24 조사자 카드 바꾸기: 시나리오가 주는 조사자 카드(조우 자료의 investigator — 이스인의 육신 · 기억을 잃은 넷 · 산산이 조각난 자아),
     같은 이름의 다른 판(평행 · 다시 나온 판), 처음 카드. 고르면 능력치 · 체력 · 정신력 · 고대 표식이 그 카드를 따른다(state swapInvestigator). */
  function openSwap(seat) {
    const name = (MKH.data.card(seat.origCode || seat.code) || {}).name_en;
    const story = (MKH.data.state.encounter || []).filter((card) => card.type_code === 'investigator');
    const twins = (MKH.data.state.player || []).filter((card) => card.type_code === 'investigator' && !card.hidden && name && card.name_en === name);
    const codes = [seat.origCode]
      .concat(
        story.map((card) => card.code),
        twins.map((card) => card.code),
      )
      .filter((code, index, all) => code && code !== seat.code && all.indexOf(code) === index);
    ui.swapCodes = codes;
    openPile(
      seat.name + ' — 조사자 카드 바꾸기',
      codes,
      [['swapTo', '이 카드로']],
      '능력치 · 체력 · 정신력 · 고대 표식 · 조사자 능력이 고른 카드를 따라요. 피해 · 공포 · 손 · 덱은 그대로예요.' +
        (seat.origCode ? ' 맨 앞이 처음 카드예요.' : ''),
    );
  }

  function openPile(title, codes, takes, note) {
    openDialog('pile', { title, codes, takes, note });
  }

