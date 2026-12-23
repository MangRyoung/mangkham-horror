  /* ── 조각 07995_after_test.js — 전투 · 조사 · 회피 카드의 「판정을 연 뒤」 · 「끝나면」 ── */
  /* 12-22 망령 「남긴것 자동화 해」: 행동 줄은 있어도 뒤의 효과가 참고 줄로만 남아 있던 카드(약 270장)가 함께 쓰는 일.
     판정 뒤의 일 · 결정에서 「이 카드」는 영역에 있는 진짜 카드여야 소진 · 준비 · 토큰이 바뀐다. */
  function withLiveItem(table, entry, margin, run) {
    const seat = table.seats[entry.seat];
    const live = entry.uid && !entry.place && (zoneItem(seat, 'play', entry.uid) || zoneItem(seat, 'threat', entry.uid));
    const item =
      live ||
      Object.assign(
        { code: entry.code, uid: entry.uid || '', place: entry.place || '', host: entry.host || '' },
        entry.uid || entry.place ? {} : shownAgain(table, entry.code),
      );
    if (margin !== undefined) {
      item.margin = margin;
    }
    const done = run(item);
    if (live) {
      delete live.margin;
    }
    return done;
  }

  function effectAfterDo(table, seat, item, effect) {
    if (table.test) {
      const entry = laterEntry(table, seat, item, effect);
      table.test.successDo = (table.test.successDo || []).concat(entry);
      table.test.failDo = (table.test.failDo || []).concat(entry);
    }
  }

  function effectOpenDo(table, seat, item, effect) {
    const held = table.target;
    table.target = table.test ? table.test.target : held;
    runEffects(table, seat, item, effect.effects);
    table.target = held;
  }

  function effectHitByMargin(table, seat, item, effect) {
    const enemy = testedEnemy(table);
    if (enemy) {
      hurtEnemy(table, seat, enemy, Math.min(effect.to, Math.max(effect.from, wonBy(table, item))));
    }
  }

  /* 이 카드를 있던 곳(플레이 영역 · 위협 영역 · 낸 사건이면 버린 더미)에서 꺼낸다. 없으면 null. */
  function pullSelf(table, seat, item) {
    if (seat.play.includes(item) || seat.threat.includes(item)) {
      leaveZones(table, seat, item);
      table.bag.push(...(item.sealed || []));
      return item.code;
    }
    const shown = shownSpot(table, item);
    if (shown) {
      LEAVE_SELF.shown(table, shown);
      return item.code;
    }
    const at = seat.discard.lastIndexOf(item.code);
    return at < 0 ? null : seat.discard.splice(at, 1)[0];
  }

  /* 수갑 · 괴물 속박 · 팔맷돌(판정한 적) · 지도 작성 · 해골 만능 열쇠 · 쇠스랑(내 장소). */
  function effectSelfAttach(table, seat, item, effect) {
    const enemy = effect.to === '판정한 적' ? testedEnemy(table) : null;
    const place = effect.to === '내 장소' ? placeOf(table, seat.at) : null;
    const code = (enemy || place) && pullSelf(table, seat, item);
    if (!code) {
      log(table, '알림 — 「' + nameOf(item.code) + '」을(를) 붙일 곳이 없어요.');
    } else if (enemy) {
      attachToCard(table, enemy, code, seat.id);
      autoLog(table, '「' + nameOf(code) + '」을(를) 「' + nameOf(enemy.code) + '」에 붙였어요.');
    } else {
      place.attach = (place.attach || []).concat({ code, owner: seat.id, tokens: item.tokens || 0 });
      autoLog(table, '「' + nameOf(code) + '」을(를) 「' + placeWord(place) + '」에 붙였어요.');
    }
  }

  /* 빈 덱이면 꺼내지 않는다 — 폭로 중인 약점 · 낸 사건은 그대로 버려지고, 판의 카드는 그 자리에 남는다. */
  function effectSelfToDeck(table, seat, item) {
    if (mixBarred(table, seat, [item.code])) {
      delete seat.replayed;
      return;
    }
    const code = pullAny(table, seat, item);
    delete seat.replayed;
    if (code) {
      seat.deck = shuffle(seat.deck.concat(code));
      autoLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 덱에 넣고 섞었어요.');
    }
  }

  /* 육신을 벗어난 경험. */
  function effectHandRenew(table, seat, item) {
    const count = seat.hand.length;
    if (mixBarred(table, seat, seat.hand)) {
      return;
    }
    seat.deck = shuffle(seat.deck.concat(seat.hand));
    seat.hand = [];
    autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」 — 손 ' + count + '장을 덱에 섞고 같은 수를 뽑아요.');
    runEffects(table, seat, item, MKH.auto.parseSteps('카드 뽑기 ' + count));
  }

  /* 사정에 밝다 · 육감 · 접이식 망원경 · 현지 지도: 다른 공개된 장소를 그곳에 있는 것처럼 조사한다. */
  const TEST_REACH = {
    '이어진 곳': (table, here) => neighbors(table, here),
    '2칸': (table, here) => neighbors(table, here).flatMap((place) => [place].concat(neighbors(table, place))),
    '공개된 곳': (table) => table.places,
  };

  function effectTestPlace(table, seat, item, effect) {
    const here = placeOf(table, seat.at);
    if (!table.test || table.test.kind !== 'investigate' || !here) {
      return;
    }
    const found = new Set([here].concat(TEST_REACH[effect.reach](table, here)).filter((place) => place.revealed));
    const options = Array.from(found).map((place) => ({
      text: '「' + placeWord(place) + '」' + (place === here ? '(내 장소)' : ''),
      tile: { place: place.uid },
      effects: [{ op: 'testPlaceAt', place: place.uid, go: effect.go }],
    }));
    askOne(table, seat, item, options, '조사할 다른 장소가 없어요.');
  }

  function effectTestPlaceAt(table, seat, item, effect) {
    if (table.test && table.test.kind === 'investigate') {
      if (effect.go && effect.place !== seat.at) {
        walkSeat(table, seat, effect.place);
      }
      table.test.target = effect.place;
      table.test.difficulty = testDifficulty(table, 'investigate', effect.place);
      log(table, seat.name + ': 「' + nameOf(placeOf(table, effect.place).code) + '」을(를) 조사해요(난이도 ' + table.test.difficulty + ').');
    }
  }

  /* 해석된 현실: 공개된 장소마다 단서 1. */
  function effectClueEach(table, seat, item) {
    const found = table.places.filter((place) => place.revealed && place.clues > 0);
    found.forEach((place) => (place.clues -= 1));
    seat.clues += found.length;
    autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」 — 장소 ' + found.length + '곳에서 단서 ' + found.length + '개.');
  }

  /* 혈류 통제: 판정한 적 말고 내 장소의 적 모두. */
  function effectHitOthers(table, seat, item, effect) {
    const tested = testedEnemy(table);
    table.enemies.filter((enemy) => enemy.at === seat.at && enemy !== tested).forEach((enemy) => hurtEnemy(table, seat, enemy, effect.count));
  }

  /* 전력을 다한 연구: 내 장소와 이어진 장소를 장막이 낮은 차례로 한 곳씩, 성공하는 동안 이어서 조사한다(done = 이미 조사한 곳). */
  function effectChainTest(table, seat, item, effect) {
    const done = effect.done || [];
    const here = placeOf(table, seat.at);
    if (table.test && table.test.endResult) {
      table.test.thenDo = [laterEntry(table, seat, item, { effects: [effect] })];
      return;
    }
    if (!here || table.test) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: ' + (here ? '지금 판정을 끝낸 뒤 해 주세요.' : '장소에 있어야 조사할 수 있어요.'));
      return;
    }
    const left = [here].concat(neighbors(table, here)).filter((place) => place.revealed && !done.includes(place.uid));
    const shroud = (place) => testDifficulty(table, 'investigate', place.uid);
    const lowest = Math.min(...left.map(shroud));
    const options = left
      .filter((place) => shroud(place) === lowest)
      .map((place) => ({
        text: '「' + placeWord(place) + '」 조사 (장막 ' + lowest + ')',
        tile: { place: place.uid },
        effects: [{ op: 'chainTestAt', place: place.uid, done }],
      }));
    askOne(table, seat, item, options, '더 조사할 장소가 없어요.');
  }

  function effectChainTestAt(table, seat, item, effect) {
    startTest(table, seat, 'investigate', effect.place, true);
    table.test.source = item.code;
    table.test.successDo = [laterEntry(table, seat, item, { effects: [{ op: 'chainTest', done: effect.done.concat(effect.place) }] })];
  }

  /* 필사의 저항 · 「이거나 먹어라!」 · 범상치 않은 접근법: 손 칸 물건을 버리고 그 비용만큼. 판에 있던 것이면 뒤의 일도. */
  function effectTossItem(table, seat, item, effect) {
    const fits = (code) => {
      const card = MKH.data.card(code) || {};
      return card.type_code === 'asset' && traitsFit(code, ['Item']) && String(card.slot || '').includes('손');
    };
    const after = (code, text) => (text ? withX(text, putCost(seat, code, '그대로')) : []);
    const fromHand = seat.hand.filter(fits).map((code) => ({
      text: '「' + nameOf(code) + '」 (손 · 비용 ' + putCost(seat, code, '그대로') + ')',
      tile: { card: code, owner: seat.id },
      effects: [{ op: 'handDrop', code }].concat(after(code, effect.text)),
    }));
    const fromPlay = seat.play
      .filter((other) => fits(other.code))
      .map((other) => ({
        text: '「' + nameOf(other.code) + '」 (플레이 영역 · 비용 ' + putCost(seat, other.code, '그대로') + ')',
        tile: { card: other.code, owner: seat.id },
        effects: [{ op: 'tossAt', uid: other.uid }].concat(after(other.code, effect.text), after(other.code, effect.fromPlay)),
      }));
    askOne(table, seat, item, fromHand.concat(fromPlay), '버릴 손 칸 물건이 없어요.');
  }

  function effectTossAt(table, seat, item, effect) {
    const other = zoneItem(seat, 'play', effect.uid);
    if (other) {
      ASSET_DOES['버리기'](table, seat, other);
    }
  }

  const WON_BY = {
    '': (won, count) => won === count,
    이상: (won, count) => won >= count,
    미만: (won, count) => won < count,
  };

  Object.assign(IF_CHECKS, {
    beaten: (table) => Boolean(table.test && table.test.defeated),
    lastClue: (table) => Boolean(table.test && table.test.lastClue),
    wonBy: (table, seat, cond, item) => {
      const success = !table.test || testResult(table).success;
      return success ? WON_BY[cond.how](wonBy(table, item), cond.count) : cond.how === '미만';
    },
    lostBy: (table, seat, cond) => Boolean(table.test) && !testResult(table).success && shortfall(table) === cond.count,
    difficultyIs: (table, seat, cond) => Boolean(table.test) && table.test.difficulty === cond.count,
    pickedSpent: (table) => Boolean((targetEnemy(table) || {}).exhausted),
    pickedHeld: (table, seat, cond) => {
      const by = (targetEnemy(table) || {}).engaged || '';
      return { 나: by === seat.id, 남: Boolean(by) && by !== seat.id, '안 함': by !== seat.id }[cond.by];
    },
    pickedOnly: (table, seat) => {
      const mine = table.enemies.filter((enemy) => enemy.engaged === seat.id);
      return mine.length === 1 && mine[0] === (testedEnemy(table) || targetEnemy(table));
    },
    spentHere: (table, seat) => table.enemies.some((enemy) => enemy.at === seat.at && enemy.exhausted),
    cluesAtLeast: (table, seat, cond) => seat.clues >= cond.count,
    /* 급조 무기 · 어떻게든 해보자: 버린 더미 창의 「여기서 내기」로 낸 것(discardPlayHere 가 적는다). */
    replayed: (table, seat, cond, item) => seat.replayed === item.code,
    anyCommitted: (table) => COUNT_OF['올린 카드'](table) > 0,
    /* 한 조작에서 같은 일이 여럿 생겨도 한 번만 — 세는 것은 fireEvent(07997_events). */
    together: () => true,
    selfReady: (table, seat, cond, item) => !(selfSpot(table, item) || { card: item }).card.exhausted,
    countAtLeast: (table, seat, cond, item) => (countOf(table, seat, item, cond.word) || 0) >= cond.count,
    tokenTwin: (table) => lastTokens(table).some((token) => (table.sideTokens || []).includes(token)),
  });

  /* 결정의 선택지: 토큰이 모자라거나 이미 소진한 카드로는 고를 수 없다(「충전 1 쓰고 피해 +1」 · 「소진하고 피해 +1」). */
  Object.assign(DECIDE_CAN, {
    tokens: (table, seat, item, effect) => effect.by >= 0 || (item.tokens || 0) >= -effect.by,
    exhaust: (table, seat, item) => !item.exhausted,
  });

  Object.assign(CARD_EFFECTS, {
    afterDo: effectAfterDo,
    openDo: effectOpenDo,
    hitByMargin: effectHitByMargin,
    selfAttach: effectSelfAttach,
    selfToDeck: effectSelfToDeck,
    handRenew: effectHandRenew,
    clueEach: effectClueEach,
    hitOthers: effectHitOthers,
    testPlace: effectTestPlace,
    testPlaceAt: effectTestPlaceAt,
    chainTest: effectChainTest,
    chainTestAt: effectChainTestAt,
    tossItem: effectTossItem,
    tossAt: effectTossAt,
    testSkill: (table, seat, item, effect) => table.test && (table.test.skill = effect.skill),
  });

