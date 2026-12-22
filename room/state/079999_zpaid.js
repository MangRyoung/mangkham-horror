  /* ── 조각 079999_zpaid.js — 덫(그 장소를 조사 · 이동) · 밑에 둔 적으로 공격 취소 · 얹은 자산의 파멸 · 판을 떠난 카드가 갈 곳 ── */
  /* 12-22 22:11 망령 「비슷한 사례들 더 검토」: 구문은 js/auto 01_effects_world_zpaid. */
  function effectTestPlaceSelf(table, seat, item) {
    const place = hereOf(table, item);
    if (place) {
      effectTestPlaceAt(table, seat, item, { place: place.uid });
    }
  }

  function effectWalkToSelf(table, seat, item) {
    const place = hereOf(table, item);
    if (place && place.uid !== seat.at) {
      walkSeat(table, seat, place.uid);
    }
  }

  function effectDiscoverAtSelf(table, seat, item, effect) {
    const place = hereOf(table, item);
    const times = place ? Math.min(effect.count, place.clues || 0) : 0;
    Array.from({ length: times }).forEach(() => effectDiscoverAt(table, seat, item, { uid: place.uid }));
  }

  /* 결박의 단지: 쓰러진 적은 이미 버린 더미나 승점 더미에 가 있다. */
  function effectFallenUnder(table, seat, item, effect) {
    const foe = eventOf(table).foe || table.lastDefeated;
    const host = zoneItem(seat, 'play', item.uid);
    const pile = [table.enc.discard, table.victory].find((codes) => codes.includes(foe));
    if (!host || !pile || (host.attached || []).length >= effect.most) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 밑에 놓을 적이 없거나 이미 ' + effect.most + '장이에요.');
      return;
    }
    pile.splice(pile.lastIndexOf(foe), 1);
    host.attached = (host.attached || []).concat({ code: foe, owner: '' });
    moveLog(table, '「' + nameOf(foe) + '」을(를) 「' + nameOf(host.code) + '」 밑에 놓았어요.', foe);
  }

  function sharesTrait(code, other) {
    const traits = String((MKH.data.card(code) || {}).traits_en || '').split(/\.\s*/);
    return traits.some((trait) => trait && hasTraitCode(other, trait));
  }

  function effectSpendUnder(table, seat, item) {
    const attack = table.lastAttack;
    const foe = attack && !attack.cancelled && table.enemies.find((enemy) => enemy.uid === attack.enemy);
    const host = zoneItem(seat, 'play', item.uid);
    const options = ((foe && attack.seat === seat.id && host && host.attached) || [])
      .filter((one) => sharesTrait(one.code, foe.code))
      .map((one) => ({
        text: '「' + nameOf(one.code) + '」을(를) 버리기',
        tile: { card: one.code },
        effects: [{ op: 'dropUnder', code: one.code }, { op: 'cancelAttack' }],
      }));
    askOne(table, seat, item, options, '취소할 공격이 없거나, 그 적과 특성이 같은 밑의 적이 없어요.');
  }

  function effectDropUnder(table, seat, item, effect) {
    const host = zoneItem(seat, 'play', item.uid);
    const at = host ? (host.attached || []).findIndex((one) => one.code === effect.code) : -1;
    if (at >= 0) {
      host.attached.splice(at, 1);
      table.enc.discard.push(effect.code);
      moveLog(table, '「' + nameOf(host.code) + '」 밑의 「' + nameOf(effect.code) + '」을(를) 버렸어요.', effect.code);
    }
  }

  /* 결박의 단지: 밑의 적마다 마법 칸 하나. */
  function underSlots(seat, name) {
    const hosts = name === '마법' ? seat.play.filter((item) => MKH.auto.hasCardRule(item.code, '밑의 카드마다 마법 칸')) : [];
    return hosts.reduce((sum, host) => sum + (host.attached || []).length, 0);
  }

  /* 엘르 루바쉬: 얹은 자산마다 파멸 1은 주요사건의 파멸로 세지 않는다. */
  function countedDoom(table, item) {
    const host = item.doom && item.rides && zoneItems(table).find((one) => one.uid === item.rides);
    const free = host && MKH.auto.hasCardRule(host.code, '얹은 자산 파멸 1씩 세지 않음') ? 1 : 0;
    return (item.doom || 0) - free;
  }

  function effectRideDoomed(table, seat, item, effect) {
    const riders = seat.play.filter((asset) => asset.rides === item.uid);
    const free = seat.play.filter((asset) => asset.doom > 0 && !asset.rides && asset.uid !== item.uid);
    const swaps = riders.length < effect.most ? [null] : riders;
    const options = free.flatMap((asset) =>
      swaps.map((old) => ({
        text: '「' + nameOf(asset.code) + '」 얹기' + (old ? ' (「' + nameOf(old.code) + '」은(는) 내리기)' : ''),
        tile: { card: asset.code, owner: seat.id },
        effects: [{ op: 'rideDoomedAt', uid: asset.uid, off: old ? old.uid : '' }],
      })),
    );
    askOne(table, seat, item, options, '파멸이 놓인 다른 자산이 없어요.');
  }

  function effectRideDoomedAt(table, seat, item, effect) {
    const asset = zoneItem(seat, 'play', effect.uid);
    const old = effect.off && zoneItem(seat, 'play', effect.off);
    if (old) {
      delete old.rides;
    }
    if (asset) {
      asset.rides = item.uid;
      log(table, seat.name + ': 「' + nameOf(asset.code) + '」을(를) 「' + nameOf(item.code) + '」에 얹었어요(칸을 차지하지 않아요).');
    }
  }

  /* 엘르 루바쉬: 얹은 자산의 판정인가. */
  IF_CHECKS.testOnRider = (table, seat, cond, item) => {
    const source = nowTest(table).source;
    return Boolean(source) && seat.play.some((asset) => asset.code === source && asset.rides && asset.rides === (item || {}).uid);
  };

  IF_CHECKS.roomUnder = (table, seat, cond, item) => (((selfSpot(table, item) || {}).card || {}).attached || []).length < cond.count;

  /* 케이트 윈스롭: 단서가 놓인 자산이 판을 떠나면 그 단서를 내 장소에. */
  function layCluesDown(table, seat, item) {
    const place = placeOf(table, seat.at);
    if (item.clues && place && MKH.auto.hasCardRule(seat.code, '떠난 자산의 단서는 내 장소에')) {
      place.clues = (place.clues || 0) + item.clues;
      autoLog(table, '「' + nameOf(item.code) + '」의 단서 ' + item.clues + '을(를) 「' + nameOf(place.code) + '」에 놓았어요.');
    }
  }

  /* 방금 판을 떠난 카드가 가 있는 더미: 그 조사자 · 다른 조사자(주인)의 버린 더미 · 조우 버린 더미 · 승점 더미. */
  function gonePile(table, seat, code) {
    const discards = (seat ? [seat] : []).concat(seatList(table)).map((one) => one.discard);
    return discards.concat([table.enc.discard, table.victory]).find((pile) => pile.includes(code));
  }

  function effectGoneToDeck(table, seat, item) {
    const owner = (seat ? [seat] : []).concat(seatList(table)).find((one) => one.discard.includes(item.code));
    if (owner && !mixBarred(table, owner, [item.code])) {
      owner.discard.splice(owner.discard.lastIndexOf(item.code), 1);
      owner.deck = shuffle(owner.deck.concat(item.code));
      moveLog(table, owner.name + ': 「' + nameOf(item.code) + '」을(를) 덱에 섞었어요.', item.code, { seat: owner });
    }
  }

  /* 신성한 거울 · 비술 전서 · 도일 여사: 판을 떠나면 결속 카드를 「판 밖에 있더라도」 모두 찾아 따로 둔다. */
  function effectRecallBonded(table, seat, item, effect) {
    const wanted = (code) => effect.codes.includes(code);
    const found = [];
    ['hand', 'deck', 'discard'].forEach((pile) => {
      found.push(...seat[pile].filter(wanted));
      seat[pile] = seat[pile].filter((code) => !wanted(code));
    });
    ['play', 'threat'].forEach((zone) =>
      seat[zone]
        .filter((card) => wanted(card.code))
        .forEach((card) => {
          leaveZone(table, seat, zone, card.uid, false);
          seat.discard.splice(seat.discard.lastIndexOf(card.code), 1);
          found.push(card.code);
        }),
    );
    if (found.length) {
      table.aside.push(...found);
      autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」의 결속 카드 ' + found.length + '장을 찾아 따로 두었어요.');
    }
  }

  /* 12-22 망령 「자동화 할 수 있으면 해두고」 — 궁극적 희생: 「다시 하는 조사 단계가 끝나면 쓰러지고 외상」. 라운드 끝 일(roundEnd)과 같은 꼴로 적어 두었다가 한다. */
  function effectAtSearchEnd(table, seat, item, effect) {
    seat.searchEnd = (seat.searchEnd || []).concat({ code: item.code, text: effect.text });
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 조사 단계가 끝날 때 할 일을 적어 두었어요(' + effect.text + ').');
  }

  function searchEndDue(table, seat) {
    const due = seat.searchEnd || [];
    delete seat.searchEnd;
    due.forEach((one) => {
      autoLog(table, seat.name + ': 「' + nameOf(one.code) + '」 — 조사 단계가 끝날 때의 일.');
      runEffects(table, seat, { code: one.code, uid: '' }, MKH.auto.parseSteps(one.text));
    });
  }

  Object.assign(CARD_EFFECTS, {
    atSearchEnd: effectAtSearchEnd,
    testPlaceSelf: effectTestPlaceSelf,
    walkToSelf: effectWalkToSelf,
    discoverAtSelf: effectDiscoverAtSelf,
    selfToPursuit: (table, seat, item) => toPursuit(table, item.uid),
    fallenUnder: effectFallenUnder,
    spendUnder: effectSpendUnder,
    dropUnder: effectDropUnder,
    rideDoomed: effectRideDoomed,
    rideDoomedAt: effectRideDoomedAt,
    recallBonded: effectRecallBonded,
    goneToDeck: effectGoneToDeck,
  });
