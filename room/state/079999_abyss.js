  /* ── 조각 079999_abyss.js — 헴록 베일의 운명: 밑에서 뽑는 조우 덱(심연) · 우주에서 온 특사 · 골짜기로 나온 뒤의 준비 ── */
  /* 12-23 03:34 망령 「시나리오 특수 기믹 있는거 그 외 있으면 정비 해두고」: 심연은 조우 카드 · 조사자마다 덱 다섯 장 · 본래 조사자 카드가 섞인 덱이다.
     조우 카드는 맨 밑에서부터 공개해 처음 나온 재앙 · 한 면짜리 적을 뽑고, 나머지는 섞어 맨 위로. 버린 조우 카드도 늘 맨 위로 간다.
     table.abyss = 그 더미 이름. 카드 효과로 심연에서 「뽑은」 카드는 종류마다 다르게 한다(표 ABYSS_KINDS — 10670b). */
  function abyssPile(table) {
    return table.abyss ? pileOf(table, table.abyss) : null;
  }

  /* 조우 카드 뒷면을 가진 카드(두 면짜리 주민 · 장소, 조사자의 카드는 아니다). */
  function plainEncounter(code) {
    const card = MKH.data.card(code) || {};
    return ['treachery', 'enemy'].includes(card.type_code) && card.faction_code === 'mythos' && !card.back_link;
  }

  /* 조우 덱에서 뽑는 자리(신화 단계 · 카드 효과 · 조우 덱 누르기)가 모두 여기로 온다. */
  function drawFromAbyss(table, seat, keepShown) {
    const pile = abyssPile(table);
    const at = pile.map(plainEncounter).lastIndexOf(true);
    if (at < 0) {
      log(table, '알림 — 심연에 뽑을 조우 카드가 없어요.');
      return [];
    }
    const [code, ...passed] = pile.splice(at);
    pile.unshift(...shuffle(passed));
    if (passed.length) {
      autoLog(table, '심연 밑에서 먼저 나온 ' + passed.length + '장은 섞어 맨 위에 놓았어요: ' + passed.map(nameOf).join(' · '));
    }
    table.enc.deck.unshift(code);
    return drawEncounter(table, seat, keepShown);
  }

  /* 조작이 끝날 때마다: 버린 조우 카드를 심연 맨 위로(나중에 버린 것이 위), 첫 손 뒤의 준비를 할 때가 됐으면 한다. */
  function keepAbyss(table) {
    openAbyss(table);
    if (table.abyss && table.enc.discard.length) {
      abyssPile(table).unshift(...table.enc.discard.splice(0).reverse());
    }
  }

  function openAbyss(table) {
    if (!table.afterOpening || seatList(table).some((seat) => seat.mulligan || (seat.attachAsks || []).length)) {
      return;
    }
    const does = table.afterOpening;
    delete table.afterOpening;
    runSteps(table, table.ref || '', MKH.auto.sceneSteps(does));
    autoLog(table, '첫 손을 모두 정해 심연을 만들었어요.');
  }

  /* ── 심연에서 뽑은 카드 — 종류마다. 재앙 · 적은 여느 조우 카드처럼(표에 없음). ── */
  const ABYSS_KINDS = [
    { fits: (table, code) => seatList(table).some((seat) => isSelf(seat, code)), does: abyssSelf },
    { fits: (table, code) => typeOf(code) === 'location', does: abyssLand },
    { fits: (table, code) => hasTraitCode(code, 'Resident') && typeOf(code) === 'asset', does: abyssResident },
    { fits: (table, code) => (MKH.data.card(code) || {}).faction_code !== 'mythos', does: abyssOwned },
  ];

  const isSelf = (seat, code) => (seat.origCode || seat.code) === code;

  /* 심연의 카드라 따로 처리했으면 참 — 거짓이면 부른 쪽이 여느 조우 카드로 뽑는다. */
  function drawAbyssCard(table, seat, code) {
    const kind = table.abyss && ABYSS_KINDS.find((one) => one.fits(table, code));
    if (kind) {
      kind.does(table, seat, code);
    }
    return Boolean(kind);
  }

  /* 본래 조사자 카드: 피해 · 공포를 모두 회복하고 되찾는다. 쓰던 「산산이 조각난 자아」는 「추억」으로 뒤집혀 플레이 영역에. */
  function abyssSelf(table, drawer, code) {
    const seat = seatList(table).find((one) => isSelf(one, code));
    const shard = seat.origCode ? seat.code : '';
    Object.assign(seat, { damage: 0, horror: 0 });
    swapInvestigator(table, seat, code);
    log(table, seat.name + ': 본래의 자신을 되찾았어요 — 피해와 공포를 모두 회복했어요.');
    const memory = shard && (MKH.data.card(shard) || {}).back_link;
    if (memory) {
      putInPlay(table, seat, playItem(table, memory));
      autoLog(table, seat.name + ': 「' + nameOf(shard) + '」을(를) 「' + nameOf(memory) + '」 면으로 뒤집어 플레이 영역에 놓았어요.');
    }
  }

  function abyssOwned(table, drawer, code) {
    const mine = (seat) => (seat.lent || []).includes(code);
    const seat = [drawer].concat(seatList(table)).find((one) => one && mine(one)) || drawer;
    seat.lent = (seat.lent || []).filter((one, at, all) => one !== code || at !== all.indexOf(code));
    seat.hand.push(code);
    moveLog(table, seat.name + ': 심연에서 나온 「' + nameOf(code) + '」을(를) 손에 넣었어요.', code, { seat });
  }

  /* 주민: 적 면으로 뒤집어 교전 없이 나를 공격하고 버린다. */
  function abyssResident(table, seat, code) {
    const face = (MKH.data.card(code) || {}).back_link || code + 'b';
    autoLog(table, '「' + nameOf(code) + '」 — 적 면으로 뒤집혀 교전하지 않고 ' + seat.name + '을(를) 공격한 뒤 버려져요.');
    enemyHits(table, { uid: nextUid(table), code: face, at: seat.at, engaged: '', damage: 0, exhausted: false, clues: 0 }, seat);
    abyssPile(table).unshift(code);
  }

  /* 장소: 가장 가까운 거울상 소굴 옆에(되도록 동굴이 아직 안 이어진 곳) — 남은 게임 동안 그 둘은 이어진다. */
  function abyssLand(table, seat, code) {
    const lairs = table.places.filter((place) => hasTrait(place, 'Lair') && !isAbyss(place));
    const free = lairs.filter((place) => !(place.linked || []).length);
    const here = placeOf(table, seat.at);
    const far = here ? distancesFrom(table, [here]) : new Map();
    const away = (place) => (far.has(place.uid) ? far.get(place.uid) : 99);
    const pool = free.length ? free : lairs;
    const near = Math.min(...pool.map(away));
    const options = pool
      .filter((place) => away(place) === near)
      .map((place) => ({ text: placeWord(place), tile: { place: place.uid }, effects: [{ op: 'abyssCave', code, at: place.uid }] }));
    if (!options.length) {
      table.aside.push(code);
    }
    askOne(table, seat, { code }, options, '이어 놓을 거울상 소굴이 없어 따로 뒀어요. 「따로 둔 카드」에서 판에 놓아 주세요.');
  }

  const isAbyss = (place) => typeOf(place.code + 'b') === 'story';

  function effectAbyssCave(table, seat, item, effect) {
    const lair = placeOf(table, effect.at);
    if (!lair) {
      return;
    }
    const middle = (key) => (key === 'row' ? skySide(table, 'row') : skySide(table, 'col'));
    const spread = ([row, col]) => Math.abs(row - middle('row')) + Math.abs(col - middle('col'));
    const [cell] = cellsAround(table, lair).sort((one, other) => spread(other) - spread(one));
    if (!cell) {
      table.aside.push(effect.code);
      log(table, '알림 — 「' + nameOf(lair.code) + '」 옆에 빈 칸이 없어 「' + nameOf(effect.code) + '」을(를) 따로 뒀어요.');
      return;
    }
    const place = newPlace(table, effect.code, ...cell);
    table.places.push(place);
    setRoad(table, lair, place, true);
  }

  /* 거울상 소굴 넷의 한가운데(특사가 있는 자리) — 동굴은 그 바깥쪽에 놓는다. */
  function skySide(table, key) {
    const ring = table.places.filter((place) => hasTrait(place, 'Lair') && !isAbyss(place));
    return ring.reduce((sum, place) => sum + place[key], 0) / (ring.length || 1);
  }

  /* 주요목적 「헴록 베일의 운명」(v.I): 밑에서 X장 — 한 면짜리 적은 모두 뽑고 나머지는 게임에서 뺀다. */
  function effectPileFoesOut(table, seat, item, effect) {
    const pile = pileOf(table, effect.name);
    const seen = pile.splice(Math.max(0, pile.length - effect.count));
    const foes = seen.filter((code) => plainEncounter(code) && typeOf(code) === 'enemy');
    const gone = seen.filter((code) => !foes.includes(code));
    log(
      table,
      seat.name +
        ': 심연 밑 ' +
        seen.length +
        '장 — 적 ' +
        foes.length +
        ' · 게임에서 뺀 카드 ' +
        gone.length +
        (gone.length ? ': ' + gone.map(nameOf).join(' · ') : '.'),
    );
    foes.forEach((code) => drawThisFor(table, seat, code));
  }

  /* ── 준비 ── */
  function stepSwapAll(table, step) {
    seatList(table).forEach((seat) => swapInvestigator(table, seat, step.code));
  }

  /* 어디에 있든(더미 · 따로 둔 곳) 그 면으로 꺼내 그 장소에. */
  function bringFoeOut(table, code, place) {
    pullFace(table, code);
    standFoe(table, code, place.uid);
  }

  function stepFoesAtCells(table, step) {
    step.foes.forEach(([code, cell]) => {
      const [row, col] = cellOf(table, ...cell);
      const place = table.places.find((one) => one.row === row && one.col === col);
      if (place) {
        bringFoeOut(table, code, place);
      }
    });
  }

  function stepFlipFoes(table, step) {
    table.enemies.filter((enemy) => hasTrait(enemy, step.trait)).forEach((enemy) => flipEnemy(table, enemy.uid));
  }

  function stepPurgeLands(table, step) {
    const lands = table.places.filter((place) => hasTrait(place, step.trait));
    const there = table.enemies.filter((enemy) => lands.some((place) => place.uid === enemy.at));
    const thrown = there.filter((enemy) => !(step.keep && hasTrait(enemy, step.keep)));
    throwFoes(table, thrown);
    table.enemies = table.enemies.filter((enemy) => !thrown.includes(enemy));
    lands.forEach((place) => liftPlace(table, place));
    table.vehicles = (table.vehicles || []).filter((vehicle) => !hasTrait(vehicle, step.trait));
    log(table, '장소 ' + lands.length + '곳을 게임에서 뺐어요' + (thrown.length ? ' — 거기 있던 적 ' + thrown.length + '은 버렸어요.' : '.'));
  }

  function stepDealFoes(table, step) {
    const codes = shuffle(step.codes.slice());
    step.places.forEach((spot, at) => {
      const place = boardPlaceOf(table, [spot]);
      const enemy = table.enemies.find((one) => one.code === codes[at]);
      if (place && enemy) {
        Object.assign(enemy, { at: place.uid, engaged: '' });
      } else if (place && codes[at]) {
        bringFoeOut(table, codes[at], place);
      }
    });
  }

  /* 심연에 섞인 카드는 빼고, 따로 둔 카드 · 다른 더미에서 한 장. */
  const spareLists = (table) => [table.aside, ...(table.piles || []).filter((pile) => pile.name !== table.abyss).map((pile) => pile.codes)];
  const spareHas = (table, code) => spareLists(table).some((codes) => codes.includes(code));

  function takeSpare(table, code) {
    const list = spareLists(table).find((codes) => codes.includes(code));
    return Boolean(list) && list.splice(list.indexOf(code), 1).length > 0;
  }

  /* 남은(누구도 조종하지 않는) 주민의 적 면과 적힌 카드를 섞어 장소 밑에 · 빈 장소에 고르게. 남는 주민은 게임에서 뺀다. */
  function stepDealResidents(table, step) {
    const spots = table.places.filter((place) => !step.except.includes(place.code));
    const residents = step.codes.filter((code) => takeSpare(table, code)).map((code) => code + 'b');
    const extra = step.extra.filter((code) => takeSpare(table, code));
    const cards = shuffle(extra.concat(residents));
    if (step.under) {
      const order = shuffle(spots.slice());
      cards.forEach((code, at) => {
        const place = order[at % order.length];
        place.under = (place.under || []).concat(code);
      });
      log(table, '남은 주민과 축제 인파 ' + cards.length + '장을 섞어 장소 밑에 고르게 놓았어요.');
      return;
    }
    const empty = shuffle(spots.filter((place) => !table.enemies.some((enemy) => enemy.at === place.uid)));
    empty.slice(0, cards.length).forEach((place, at) => bringFoeOut(table, cards[at], place));
    log(table, '남은 주민과 축제 인파를 빈 장소 ' + Math.min(empty.length, cards.length) + '곳에 적 면으로 놓았어요.');
  }

  /* 조사자의 덱 · 손 · 버린 더미에 있으면 거기서(마르케스 박사는 덱에 넣고 다닐 수 있다) — 이미 누가 조종하면 그대로. */
  function stepGiveFromDecks(table, step) {
    if (seatList(table).some((seat) => seat.play.some((item) => item.code === step.code))) {
      log(table, '「' + nameOf(step.code) + '」은(는) 이미 플레이 중이라 그대로 둬요.');
      return;
    }
    const zone = seatList(table)
      .flatMap((seat) => [seat.deck, seat.hand, seat.discard])
      .find((cards) => cards.includes(step.code));
    if (zone) {
      table.aside.push(...zone.splice(zone.indexOf(step.code), 1));
    }
    stepGiveAsk(table, { codes: [step.code], to: step.to });
  }

  function stepCrossedToPile(table, step) {
    const marks = (table.told || {}).marks || {};
    const codes = step.pairs
      .filter(([section]) => marks[section] === 'out')
      .map(([, code]) => code)
      .concat(step.always)
      .filter((code) => takeSpare(table, code));
    const pile = pileOf(table, step.name);
    shuffle(pile.splice(0).concat(codes)).forEach((code) => pile.push(code));
    log(table, '심연에 섞었어요: ' + codes.map(nameOf).join(', '));
  }

  /* 조사자마다 친밀도가 모자라지 않는 주민 하나를 데려갈 수 있다 — 여럿이 같은 주민을 고르면 먼저 고른 사람. */
  function stepFriendEach(table, step) {
    const marks = (table.told || {}).marks || {};
    const close = step.pairs
      .filter(([section]) => marks[section] !== 'out' && Number(((table.noted || {})[section] || {}).n || 0) >= step.least)
      .map(([, code]) => code);
    if (!close.length) {
      log(table, '알림 — 기록지에 친밀도 ' + step.least + ' 이상인 주민이 없어요. 적어 두지 않았으면 「시나리오 더미 → 주민」에서 데려가 주세요.');
      return;
    }
    const options = close
      .map((code) => ({ text: nameOf(code), tile: { card: code }, effects: [{ op: 'takeFriend', code }] }))
      .concat({ text: '데려가지 않기', effects: [{ op: 'skip' }] });
    standingSeats(table).forEach((seat) => askOne(table, seat, { code: table.stepFrom || close[0] }, options, ''));
  }

  function effectTakeFriend(table, seat, item, effect) {
    if (takeSpare(table, effect.code)) {
      putInPlay(table, seat, playItem(table, effect.code));
      log(table, seat.name + ': 「' + nameOf(effect.code) + '」을(를) 조종해요.');
    }
  }

  /* 스스로 기록을 남기는 일 — 「자동 — …」 줄로 구문을 되풀이하지 않는다(06_enemies autoSteps). */
  ['purgeLands', 'flipFoes', 'dealResidents', 'crossedToPile', 'friendEach', 'giveFromDecks', 'giveIfTold'].forEach(
    (op) => (STEP_WORDS[op] = () => ''),
  );
  STEP_WORDS.dealFoes = (step) =>
    `「${nameOf(step.codes[0])}」 ${step.codes.length}을(를) 섞어 ${step.places.map(nameOf).join(' · ')}에 하나씩 놓았어요`;

  DECIDE_CAN.takeFriend = (table, seat, item, effect) => spareHas(table, effect.code);
  Object.assign(IF_CHECKS, { trueSelves: (table) => seatList(table).every((seat) => !seat.origCode) });
  Object.assign(SETUP_STEPS, {
    abyssDeck: (table, step) => (table.abyss = step.name),
    afterOpening: (table, step) => (table.afterOpening = step.does),
    swapAll: stepSwapAll,
    foesAtCells: stepFoesAtCells,
    flipFoes: stepFlipFoes,
    purgeLands: stepPurgeLands,
    dealFoes: stepDealFoes,
    dealResidents: stepDealResidents,
    crossedToPile: stepCrossedToPile,
    friendEach: stepFriendEach,
    giveFromDecks: stepGiveFromDecks,
  });
  Object.assign(CARD_EFFECTS, {
    abyssCave: effectAbyssCave,
    takeFriend: effectTakeFriend,
    pileFoesOut: effectPileFoesOut,
  });
