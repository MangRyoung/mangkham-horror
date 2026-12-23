  /* ── 조각 079999_zzzzzzzzzzzzleft.js — 「~해 주세요」로 남아 있던 카드의 일(구문 js/auto 01_effects_world_zzzzzzzmore) ── */
  /* 12-23 망령 「손으로 남은거 못해본 것 다 해봐」. */

  /* 「이 효과로 주요사건이 넘어갈 수 있다」: 그 덱에 얹고 바로 한도를 본다. */
  function effectSelfDoomAdvance(table, seat, item, effect) {
    effectSelfToken(table, seat, item, effect);
    const spot = threadSpot(table, item);
    if (spot) {
      tellDoomFull(table, spot.deck, true);
    }
  }

  /* 심해인 유모: 그 카드만 급증을 잃는다 — 뽑는 동안만(05_actions drawEncounter · surgeFor 가 묻는다). */
  function effectDrawNoSurge(table, seat, item, effect) {
    table.noSurge = true;
    effectDrawEncounter(table, seat, item, effect);
    delete table.noSurge;
  }

  /* 바깥개체의 은거처: 남은 공허가 그 카드뿐일 때. */
  function effectHollowAlone(table, seat, item, effect) {
    const hollows = table.hollows || [];
    if (hollows.length !== 1 || !effect.codes.includes(hollows[0].code)) {
      log(table, '알림 — 공허에 「' + nameOf(effect.codes[0]) + '」만 있을 때 쓸 수 있어요(지금 공허 ' + hollows.length + '장).');
      return;
    }
    const { code } = hollows[0];
    table.hollows = [];
    table.aside.push(code);
    const place = hereOf(table, item) || placeOf(table, seat.at);
    const options = seatList(table)
      .filter((one) => place && one.at === place.uid)
      .map((one) => ({
        text: one.name,
        tile: { who: one.id },
        effects: [{ op: 'asSeat', seat: one.id, effects: MKH.auto.parseEffects('조종하기 ' + code) }],
      }));
    askOne(table, seat, item, options, '여기 조사자가 없어요.');
  }

  /* 꼬마 실비 인형: 방금 버린 카드는 버린 더미 맨 위쪽에 있다. */
  const THROWN_LOOK = 6;

  function effectThrownToTop(table, seat, item) {
    const codes = Array.from(new Set(seat.discard.slice(-THROWN_LOOK).reverse())).filter((code) => code !== item.code);
    const options = codes.map((code) => ({
      text: '「' + nameOf(code) + '」',
      tile: { card: code, owner: seat.id },
      effects: [{ op: 'thrownToTopThat', code }],
    }));
    askOne(table, seat, item, options, '버린 더미에 카드가 없어요.');
  }

  function effectThrownToTopThat(table, seat, item, effect) {
    const at = seat.discard.lastIndexOf(effect.code);
    if (at >= 0) {
      seat.deck.unshift(...seat.discard.splice(at, 1));
      autoLog(table, seat.name + ': 버려질 「' + nameOf(effect.code) + '」을(를) 덱 맨 위에 놓았어요.');
    }
  }

  function effectDrawnExhaust(table) {
    const enemy = table.enemies.find((one) => one.uid === (table.lastDrawn || {}).uid);
    if (enemy) {
      Object.assign(enemy, { exhausted: true, engaged: '' });
      autoLog(table, '「' + nameOf(enemy.code) + '」을(를) 소진된 채로 놓았어요.');
    }
  }

  const mixToBottom = (table, codes, count) => {
    const low = table.enc.deck.splice(Math.max(0, table.enc.deck.length - count));
    table.enc.deck.push(...shuffle(low.concat(codes)));
  };

  function effectPlacesToBottom(table, seat, item, effect) {
    const isPlace = (code) => (MKH.data.card(code) || {}).type_code === 'location';
    const places = table.enc.discard.filter(isPlace);
    table.enc.discard = table.enc.discard.filter((code) => !isPlace(code));
    mixToBottom(table, places, effect.count);
    autoLog(table, '조우 버린 더미의 장소 ' + places.length + '장을 조우 덱 맨 밑 ' + effect.count + '장에 섞었어요.');
  }

  function effectHungToDeck(table, seat, item, effect) {
    const place = hereOf(table, item);
    const mine = (entry) => traitsFit(entry.code || entry, effect.trait.split('|'));
    const hung = ((place && place.attach) || []).filter(mine);
    if (!hung.length) {
      return;
    }
    place.attach = place.attach.filter((entry) => !mine(entry));
    table.enc.deck = shuffle(table.enc.deck.concat(hung.map((entry) => entry.code || entry)));
    autoLog(
      table,
      '「' +
        placeWord(place) +
        '」에 붙은 ' +
        hung.map((entry) => '「' + nameOf(entry.code || entry) + '」').join(' · ') +
        '을(를) 조우 덱에 섞었어요.',
    );
  }

  /* 우주의 징조: 판의 그 특성 카드 — 장소에 붙은 것 · 위협/플레이 영역 · 주요사건 옆 · 적 · 아무도 없는 장소. */
  function traitCards(table, trait) {
    const fits = (code) => traitsFit(code, trait.split('|'));
    const hung = table.places.flatMap((place) =>
      (place.attach || []).map((entry) => ({ code: entry.code || entry, where: placeWord(place), from: { place: place.uid } })),
    );
    const zones = seatList(table).flatMap((seat) =>
      seat.threat.concat(seat.play).map((one) => ({ code: one.code, where: seat.name, from: { seat: seat.id, uid: one.uid } })),
    );
    const side = (table.agendaSide || []).map((one) => ({ code: one.code, where: '주요사건 옆', from: { side: one.uid } }));
    const foes = table.enemies.map((one) => ({ code: one.code, where: '적', from: { enemy: one.uid } }));
    const taken = (place) =>
      seatList(table)
        .concat(table.enemies)
        .some((one) => one.at === place.uid);
    const lands = table.places.filter((one) => !taken(one)).map((one) => ({ code: one.code, where: '빈 장소', from: { land: one.uid } }));
    return hung.concat(zones, side, foes, lands).filter((one) => fits(one.code));
  }

  function effectBoardToDeck(table, seat, item, effect) {
    const options = traitCards(table, effect.trait).map(({ code, where, from }) => ({
      text: '「' + nameOf(code) + '」 (' + where + ')',
      tile: { card: code },
      effects: [{ op: 'boardToDeckThat', code, from }],
    }));
    askOne(table, seat, item, options, '판에 맞는 카드가 없어요.');
  }

  /* 있던 자리마다 걷는 법. */
  const LIFT_FROM = {
    place: (table, from, code) => {
      const place = placeOf(table, from.place);
      const at = ((place && place.attach) || []).findIndex((entry) => (entry.code || entry) === code);
      return at >= 0 && Boolean(place.attach.splice(at, 1));
    },
    seat: (table, from) => {
      const owner = table.seats[from.seat];
      const one = owner.threat.concat(owner.play).find((entry) => entry.uid === from.uid);
      return Boolean(one) && (removeFromZones(owner, one), true);
    },
    side: (table, from) => {
      const before = (table.agendaSide || []).length;
      table.agendaSide = (table.agendaSide || []).filter((one) => one.uid !== from.side);
      return table.agendaSide.length < before;
    },
    enemy: (table, from) => {
      const enemy = table.enemies.find((one) => one.uid === from.enemy);
      return Boolean(enemy) && (liftFoe(table, enemy), true);
    },
    land: (table, from) => {
      const place = placeOf(table, from.land);
      return Boolean(place) && (liftPlace(table, place), true);
    },
  };

  function effectBoardToDeckThat(table, seat, item, effect) {
    const [kind] = Object.keys(LIFT_FROM).filter((name) => effect.from[name]);
    if (LIFT_FROM[kind](table, effect.from, effect.code)) {
      table.enc.deck = shuffle(table.enc.deck.concat(effect.code));
      autoLog(table, seat.name + ': 「' + nameOf(effect.code) + '」을(를) 조우 덱에 섞었어요.');
    }
  }

  function effectWinWhenEmpty(table, seat, item) {
    const place = hereOf(table, item);
    if (place) {
      place.winEmpty = true;
    }
  }

  /* 부두 창고 · 뒷골목: 고르는 이동이 다 끝나 비는 순간에. */
  function winEmptyPlaces(table) {
    const taken = (place) =>
      seatList(table)
        .concat(table.enemies)
        .some((one) => one.at === place.uid);
    table.places
      .filter((place) => place.winEmpty && !taken(place))
      .forEach((place) => {
        liftPlace(table, place);
        table.victory.push(place.code);
        autoLog(table, '「' + placeWord(place) + '」이(가) 비어 승점 더미에 놓았어요.');
      });
  }

  function effectDigAside(table, seat, item, effect) {
    const at = table.enc.deck.findIndex((code) => isFoeCode(code, effect.trait));
    const dropped = table.enc.deck.splice(0, at < 0 ? table.enc.deck.length : at);
    table.enc.discard.push(...dropped);
    const found = at < 0 ? '' : table.enc.deck.shift();
    if (found) {
      table.aside.push(found);
    }
    autoLog(
      table,
      '조우 덱에서 ' + dropped.length + '장을 버리고 ' + (found ? '「' + nameOf(found) + '」을(를) 따로 뒀어요.' : '맞는 적은 찾지 못했어요.'),
    );
  }

  /* 판 밖의 나하브: 파멸을 적어 두었다가 나올 때 얹는다. */
  function effectAwayDoom(table, seat, item, effect) {
    if (table.enemies.some((one) => one.code === effect.code)) {
      effectNamedDoom(table, seat, item, { codes: [effect.code], by: effect.by });
      return;
    }
    const kept = table.awayDoom || {};
    const now = Math.max(0, (kept[effect.code] || 0) + effect.by);
    table.awayDoom = Object.assign({}, kept, { [effect.code]: now });
    autoLog(table, '판 밖의 「' + nameOf(effect.code) + '」에 파멸 ' + signedOf(effect.by) + ' (지금 ' + now + ' — 나올 때 얹힌 채로).');
  }

  function landAwayDoom(table) {
    table.enemies
      .filter((enemy) => (table.awayDoom || {})[enemy.code])
      .forEach((enemy) => {
        enemy.doom = (enemy.doom || 0) + table.awayDoom[enemy.code];
        autoLog(table, '「' + nameOf(enemy.code) + '」 — 판 밖에서 쌓인 파멸 ' + table.awayDoom[enemy.code] + '을(를) 얹은 채로 나왔어요.');
        table.awayDoom = Object.assign({}, table.awayDoom, { [enemy.code]: 0 });
      });
  }

  /* 보급품 지우기: 탁자에 모아 두고(table.packSpent) 끝내기 창이 기록지에서 지운다. 기록을 모르면(진행 없음) 알리기만. */
  function effectSupplyOut(table, seat, item, effect) {
    const packs = packsOf(table);
    const owners = seatList(table).filter(
      (one) => (one === seat || (effect.here && one.at === seat.at)) && (!packs || packs[one.id].includes(effect.name)),
    );
    if (!packs) {
      log(table, '알림 — 보급품에서 「' + effect.name + '」을(를) 지웠어요(이어 둔 진행이 없어 기록지는 그대로예요).');
      return;
    }
    const options = owners.map((one) => ({
      text: one.name,
      tile: { who: one.id },
      effects: [{ op: 'supplyOutOf', seat: one.id, name: effect.name }],
    }));
    askOne(table, seat, item, options, '「' + effect.name + '」이(가) 있는 조사자가 없어요.');
  }

  function effectSupplyOutOf(table, seat, item, effect) {
    const spent = table.packSpent || {};
    table.packSpent = Object.assign({}, spent, { [effect.seat]: (spent[effect.seat] || []).concat(effect.name) });
    autoLog(table, table.seats[effect.seat].name + ': 보급품에서 「' + effect.name + '」을(를) 지웠어요(끝내면 기록지에서도).');
  }

  /* 쓴 물건을 뺀 배낭. */
  function packLeft(table, seatId, pack) {
    return ((table.packSpent || {})[seatId] || []).reduce((left, name) => {
      const at = left.indexOf(name);
      return at < 0 ? left : left.filter((_, index) => index !== at);
    }, pack);
  }

  /* 끝내기 창이 기록지에 적을 줄(js/logbook.js WRITES.supply). */
  const packLines = (table) =>
    Object.entries(table.packSpent || {}).flatMap(([seat, names]) => names.map((lose) => ({ kind: 'supply', sec: 'supplies', seat, lose })));

  function effectUnderToPile(table, seat, item, effect) {
    const holder = seatList(table)
      .flatMap((one) => one.play)
      .concat(table.places.flatMap((place) => place.attach || []))
      .find((card) => effect.codes.includes(card.code) && (card.attached || []).length);
    const options = ((holder && holder.attached) || []).map((entry, at) => ({
      text: '「' + nameOf(entry.code) + '」',
      tile: { card: entry.code },
      effects: [{ op: 'underToPileAt', codes: effect.codes, code: entry.code, at, pile: effect.pile }],
    }));
    askOne(table, seat, item, options, '밑에 카드가 없어요.');
  }

  function effectUnderToPileAt(table, seat, item, effect) {
    const holder = seatList(table)
      .flatMap((one) => one.play)
      .concat(table.places.flatMap((place) => place.attach || []))
      .find((card) => effect.codes.includes(card.code) && ((card.attached || [])[effect.at] || {}).code === effect.code);
    if (holder) {
      holder.attached = holder.attached.filter((_, index) => index !== effect.at);
      pileOf(table, effect.pile).unshift(effect.code);
      autoLog(table, '「' + nameOf(effect.code) + '」을(를) 「' + effect.pile.replace(/_/g, ' ') + '」에 놓았어요.');
    }
  }

  /* 주요사건 「약점을 뽑으면 폭로를 취소하고 버린다」(카드 규칙 「약점 폭로 취소」 — 헴록 베일의 막간 셋). */
  function voidsWeakness(table, seat, code) {
    const voids = autoOn(table) && threadDecks(table).find((name) => MKH.auto.hasCardRule(table[name].codes[table[name].at], '약점 폭로 취소'));
    if (!voids || !seat.hand.includes(code)) {
      return false;
    }
    seat.hand.splice(seat.hand.lastIndexOf(code), 1);
    seat.discard.push(code);
    autoLog(
      table,
      seat.name + ': 약점 「' + nameOf(code) + '」 — 「' + nameOf(table[voids].codes[table[voids].at]) + '」: 폭로를 취소하고 버렸어요.',
    );
    return true;
  }

  Object.assign(CARD_EFFECTS, {
    selfDoomAdvance: effectSelfDoomAdvance,
    drawNoSurge: effectDrawNoSurge,
    hollowAlone: effectHollowAlone,
    thrownToTop: effectThrownToTop,
    thrownToTopThat: effectThrownToTopThat,
    drawnExhaust: effectDrawnExhaust,
    placesToBottom: effectPlacesToBottom,
    hungToDeck: effectHungToDeck,
    boardToDeck: effectBoardToDeck,
    boardToDeckThat: effectBoardToDeckThat,
    winWhenEmpty: effectWinWhenEmpty,
    digAside: effectDigAside,
    awayDoom: effectAwayDoom,
    supplyOut: effectSupplyOut,
    supplyOutOf: effectSupplyOutOf,
    underToPile: effectUnderToPile,
    underToPileAt: effectUnderToPileAt,
  });

  /* 숨겨진 만 · 검은 암초: 터널이 하나면 그 너머로 곧게, 둘이면 직각으로 벌려 놓고 그 사이 모서리에 심연을. */
  const SIDES_FOUR = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ];

  function tunnelCells(table, place, count) {
    const taken = new Set(table.places.map((one) => one.row + ',' + one.col));
    const cell = (...moves) => moves.reduce(([row, col], [down, right]) => [row + down, col + right], [place.row, place.col]);
    const free = (cells) => cells.every((one) => !taken.has(one.join(',')));
    const shapes =
      count === 1
        ? SIDES_FOUR.flatMap((side) =>
            [side].concat(SIDES_FOUR.filter((next) => next[0] * side[0] + next[1] * side[1] === 0)).map((next) => [cell(side), cell(side, next)]),
          )
        : SIDES_FOUR.map((side, at) => {
            const turn = SIDES_FOUR[(at + 1) % SIDES_FOUR.length];
            return [cell(side), cell(turn), cell(side, turn)];
          });
    return shapes.find(free);
  }

  function stepTunnelOn(table, step) {
    const place = placesWith(table, [step.code])[0];
    const cells = place && tunnelCells(table, place, step.count);
    if (!cells) {
      log(table, '알림 — 놓을 빈 칸이 모자라요. 카드 글대로 더미 창에서 손으로 놓아 주세요.');
      return;
    }
    const codes = pileOf(table, step.first).splice(0, step.count).concat(pileOf(table, step.next).splice(0, 1));
    codes.forEach((code, index) => {
      const [row, col] = cells[codes.length === cells.length ? index : Math.min(index, cells.length - 1)];
      table.places.push(newPlace(table, code, row, col));
    });
    log(table, '「' + placeWord(place) + '」 옆에 ' + codes.map((code) => '「' + placeWord({ code }) + '」').join(' · ') + '을(를) 이어 놓았어요.');
  }

  Object.assign(SETUP_STEPS, { tunnelOn: stepTunnelOn });
