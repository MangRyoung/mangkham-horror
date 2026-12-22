  /* ── 조각 079999_turned.js — 주요사건 · 주요목적 뒷면에 손으로 남아 있던 일의 실행 ── */
  /* 12-22 10:50 망령 「차례대로 전부」. 가장 가까운(먼) 곳을 「모든 조사자」 기준으로 고르는 말 둘 — 여럿이면 다른 장소 고르기와 같이 사람이 고른다. */
  function nearestToMost(table, pool) {
    const votes = standingSeats(table).flatMap((seat) => nearestPlaces(table, seat, pool, false));
    return topPlaces(pool, (place) => votes.filter((one) => one === place).length);
  }

  function farthestFromAll(table, pool) {
    const map = distancesFrom(
      table,
      standingSeats(table)
        .map((seat) => placeOf(table, seat.at))
        .filter(Boolean),
    );
    return topPlaces(pool, (place) => (map.has(place.uid) ? map.get(place.uid) : -1));
  }

  Object.assign(PLACE_PICKS, {
    '모두에게서 먼': (table, seat, pool) => farthestFromAll(table, pool),
    '여럿에게 가까운': (table, seat, pool) => nearestToMost(table, pool),
  });
  PLACE_TESTS['같은 줄이나 열'] = (table, place, seat, item) => {
    const base = baseOf(table, seat, item) || {};
    return place !== base && (place.row === base.row || place.col === base.col);
  };

  PLACE_TESTS['승점 없는'] = (table, place) => !(MKH.data.card(place.code) || {}).victory;

  /* 「세팅: 따로 둔 적 출현 X @ 곳:여럿에게.가까운.특성.Coastal」 — 자리를 고르는 말 그대로(빈칸 대신 점). 여럿이면 판 위 띠 「출현 장소 고르기」. */
  function spotsByWords(table, text) {
    const rules = MKH.auto.placeRules(text.replace(/\./g, ' '));
    return placesByRules(table, table.seats[table.order[0]], {}, rules);
  }

  STEP_GUARD_CHECKS.minPlayers = (table, step) => table.order.length >= step.minPlayers;

  /* 낮은 곳부터 n곳: 맨 아래 줄이 다 들어가면 그 줄을 모두, 남는 수가 줄보다 적으면 한 곳씩 고른다(done = 이번에 이미 올린 곳). */
  function effectLowFlood(table, seat, item, effect) {
    const done = effect.done || [];
    const pool = table.places.filter((place) => canFlood(place) && !done.includes(place.uid));
    if (!pool.length || !effect.count) {
      if (!done.length) {
        runEffects(table, seat, item, effect.none);
      }
      return;
    }
    const lowest = topPlaces(pool, (place) => place.row);
    if (lowest.length <= effect.count) {
      lowest.forEach((place) => setFlood(place, (place.flood || 0) + 1));
      autoLog(table, lowest.map((place) => '「' + nameOf(place.code) + '」').join(' · ') + '의 범람을 한 단계 올렸어요.');
      const left = Object.assign({}, effect, { count: effect.count - lowest.length, done: done.concat(lowest.map((place) => place.uid)) });
      effectLowFlood(table, seat, item, left);
      return;
    }
    const next = (place) => Object.assign({}, effect, { count: effect.count - 1, done: done.concat(place.uid) });
    askOne(
      table,
      seat,
      item,
      lowest.map((place) => ({
        text: nameOf(place.code),
        tile: { place: place.uid },
        effects: [{ op: 'floodOne', place: place.uid }, next(place)],
      })),
    );
  }

  /* 버린 카드 가운데 그 특성 적을 한 장씩 가장 가까운 빈 장소에 — 같은 거리에 여럿이면 판 위 띠 「출현 장소 고르기」. */
  function effectDigToEmpty(table, seat, item, effect) {
    const dropped = table.enc.deck.splice(0, effect.count);
    table.enc.discard.push(...dropped);
    log(table, '조우 덱 맨 위에서 ' + dropped.length + '장을 버렸어요: ' + dropped.map((code) => '「' + nameOf(code) + '」').join(' · '));
    dropped
      .filter((code) => (MKH.data.card(code) || {}).type_code === 'enemy' && hasTraitCode(code, effect.trait))
      .forEach((code) => {
        const spots = nearestPlaces(
          table,
          seat,
          table.places.filter((place) => isEmptyPlace(table, place)),
          false,
        );
        if (!spots.length) {
          tell(table, item, '「' + nameOf(code) + '」이(가) 나올 빈 장소가 없어요.');
          return;
        }
        table.enc.discard.splice(table.enc.discard.lastIndexOf(code), 1);
        const enemy = { uid: nextUid(table), code, damage: 0, exhausted: false, at: spots.length === 1 ? spots[0].uid : '', engaged: '' };
        table.enemies.push(spots.length === 1 ? enemy : askSpawn(table, enemy, spots, '가장 가까운 빈 장소'));
        if (enemy.at) {
          autoLog(table, '「' + nameOf(code) + '」을(를) 「' + nameOf(spots[0].code) + '」에 출현시켰어요.');
        }
      });
  }

  /* 흔들리는 저택의 포식 판정(이야기 카드 「포식자 저택」): 주머니는 석판 · 고대의 것 · 추종자(1일 셋 · 2일 둘 · 3일 하나), 뽑은 것은 석판이 나올 때까지 따로 둔다. */
  const PREDATION_DAYS = 4;

  function predationBag(table) {
    if (!table.predation) {
      const day = Number(countOf(table, null, {}, '수치 날짜')) || 1;
      const cultists = new Array(Math.max(1, PREDATION_DAYS - day)).fill('cultist');
      table.predation = { bag: ['tablet', 'elder_thing'].concat(cultists), aside: [] };
    }
    return table.predation;
  }

  function preyAttacks(table, seat) {
    const bodies = table.enemies.filter((enemy) => enemy.body && standingSeats(table).some((one) => one.at === enemy.at));
    bodies.forEach((enemy) =>
      standingSeats(table)
        .filter((one) => one.at === enemy.at)
        .forEach((one) => enemyHits(table, enemy, one)),
    );
    if (!bodies.length) {
      autoLog(table, '공격이 없어 대표 조사자가 조우 카드 1장을 뽑아요.');
      drawEncounter(table, seat, true);
    }
  }

  function effectPredation(table, seat, item, effect) {
    const pool = predationBag(table);
    const token = shuffle(pool.bag)[0];
    pool.bag = pool.bag.slice(1);
    pool.aside.push(token);
    autoLog(table, '포식 판정 — ' + tokenName(token) + ' (주머니에 ' + pool.bag.length + '개 남음).');
    const lead = table.seats[table.order[0]] || seat;
    if (token === 'tablet') {
      preyAttacks(table, lead);
      Object.assign(pool, { bag: pool.bag.concat(pool.aside), aside: [] });
    } else if (token === 'elder_thing') {
      runEffects(table, lead, item, MKH.auto.parseEffects('가까운 장소 특성 ' + effect.trait + ' 표시 없는: 그 장소 적-장소 면으로'));
    }
  }

  function effectAsideMyDeck(table, seat, item, effect) {
    const code = shuffle(table.aside.filter((one) => effect.codes.includes(one)))[0];
    if (!code) {
      tell(table, item, '따로 둔 「' + nameOf(effect.codes[0]) + '」이(가) 더 없어요 — ' + seat.name + '의 몫은 카드 글대로 해 주세요.');
      return;
    }
    if (mixBarred(table, seat, [code])) {
      return;
    }
    takeAside(table, code);
    seat.deck = shuffle(seat.deck.concat(code));
    seat.gained = (seat.gained || []).concat(code);
    moveLog(table, seat.name + ': 따로 둔 「' + nameOf(code) + '」을(를) 덱에 섞었어요 — 끝낼 때 시트 덱에도 넣어요.', code);
  }

  Object.assign(COUNT_OF, {
    '모두 자원': (table) => sumBy(seatList(table), (seat) => seat.resources),
    '한 사람 몫 자원': (table) => Math.floor(sumBy(seatList(table), (seat) => seat.resources) / Math.max(1, table.order.length)),
  });

  Object.assign(CARD_EFFECTS, {
    pickedTurn: picked((table, seat, enemy) => flipEnemy(table, enemy.uid)),
    pickedHeal: picked((table, seat, enemy) => {
      enemy.damage = 0;
    }),
    noteEventCard: (table, seat, item, effect) => {
      const code = eventCodes(table)[0];
      stepLogNote(table, { text: (code ? nameOf(code) : '') + effect.text });
    },
    weaknessMe: (table, seat, item, effect) => giveWeakness(table, seat, effect.trait, effect.to),
    asideMyDeck: effectAsideMyDeck,
    deckToPile: (table, seat, item, effect) => {
      const codes = seat.deck.splice(0, effect.count);
      const pile = pileOf(table, effect.name);
      pile.push(...codes);
      shuffle(pile);
      moveLog(table, seat.name + ': 덱 맨 위 ' + codes.length + '장을 더미 「' + effect.name.replace(/_/g, ' ') + '」에 섞었어요.', codes[0]);
    },
    thatFace: thatPlace((table, seat, place, effect) => (effect.enemy ? flipToEnemy : flipToLocation)(table, place)),
    lowFlood: effectLowFlood,
    floodOne: (table, seat, item, effect) => {
      const place = placeOf(table, effect.place);
      setFlood(place, (place.flood || 0) + 1);
      autoLog(table, '「' + nameOf(place.code) + '」의 범람을 한 단계 올렸어요.');
    },
    digToEmpty: effectDigToEmpty,
    predation: effectPredation,
  });

  function stepAsideTraitMix(table, step) {
    const fits = (code) => DECK_TYPES.includes((MKH.data.card(code) || {}).type_code) && hasTrait({ code }, step.trait);
    const taken = table.aside.filter(fits);
    table.aside = table.aside.filter((code) => !fits(code));
    table.enc.deck = shuffle(table.enc.deck.concat(taken));
    autoLog(table, '따로 둔 [' + step.trait + '] 카드 ' + taken.length + '장을 조우 덱에 섞었어요.');
  }

  /* 조우 덱 · 버린 더미에 적힌 세트만 남긴다. 「따로」 세트는 따로 둔 카드로, 나머지는 게임에서 뺀다(다른 판본의 카드). */
  function stepDeckSets(table, step) {
    const setOf = (code) => (MKH.data.card(code) || {}).encounter_code;
    const held = table.enc.deck.concat(table.enc.discard).filter((code) => step.aside.includes(setOf(code)));
    const stays = (code) => step.sets.includes(setOf(code));
    table.enc.deck = table.enc.deck.filter(stays);
    table.enc.discard = table.enc.discard.filter(stays);
    table.aside.push(...held);
    autoLog(
      table,
      '조우 덱을 이 판본의 세트로 맞췄어요 — ' + table.enc.deck.length + '장' + (held.length ? ', 따로 둔 카드 ' + held.length + '장.' : '.'),
    );
  }

  function stepKeysSpread(table, step) {
    const keys = shuffle(step.keys.slice());
    table.places
      .filter((place) => step.codes.includes(place.code))
      .forEach((place) => {
        const key = keys.pop();
        place.keys = (place.keys || []).concat(key === undefined ? [] : key);
      });
    autoLog(table, '열쇠 ' + (step.keys.length - keys.length) + '개를 장소마다 무작위로 하나씩 놓았어요.');
  }

  function stepSeatsToCell(table, step) {
    const place = table.places.find((one) => one.row === step.row && one.col === step.col);
    if (place) {
      seatsStandAt(table, place);
    }
  }

  Object.assign(SETUP_STEPS, {
    asideTraitMix: stepAsideTraitMix,
    pileCopies: (table, step) => pileOf(table, step.name).push(...shuffle(step.codes.slice())),
    deckSets: stepDeckSets,
    keysSpread: stepKeysSpread,
    seatsToCell: stepSeatsToCell,
  });
