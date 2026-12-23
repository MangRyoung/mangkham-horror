  /* ── 조각 079999_zzzturns.js — 도중 막간 뒤의 판 갈아 놓기 · 돌아가는 판 · 안내 답 미리 채우기 ── */
  /* 12-23 03:34 망령 「시나리오 특수 기믹 있는거 그 외 있으면 정비 해두고」. */

  /* 장소를 판에서 아주 걷는다: 거기 있던 적 · 붙은 카드는 버리고, 공개되어 단서가 남지 않은 승점 장소는 승점 더미로. */
  function sweepPlace(table, place) {
    table.enemies.filter((enemy) => enemy.at === place.uid).forEach((enemy) => discardEnemy(table, enemy.uid));
    liftPlace(table, place);
    const scored = place.revealed && !place.clues && hasVictory(table, place.code);
    if (scored) {
      table.victory.push(place.code);
    }
  }

  /* 덱 · 버린 더미에 남은 장소 카드도 게임에서 뺀다(양육장). */
  function dropDeckPlaces(table) {
    const stays = (code) => (MKH.data.card(code) || {}).type_code !== 'location';
    ['deck', 'discard'].forEach((zone) => (table.enc[zone] = table.enc[zone].filter(stays)));
  }

  function stepPlaceCells(table, step) {
    const codes = step.cells.map((one) => one.code);
    if (step.rest) {
      table.places.filter((place) => !codes.some((code) => sameCard(place.code, code))).forEach((place) => sweepPlace(table, place));
      table.shift = [0, 0];
    }
    step.cells.forEach(({ code, cell }) => {
      const [row, col] = cellOf(table, ...cell);
      const place = table.places.find((one) => sameCard(one.code, code));
      if (place) {
        Object.assign(place, { row, col });
      } else {
        pullFace(table, code);
        table.places.push(newPlace(table, code, row, col));
      }
    });
    if (step.rest) {
      dropDeckPlaces(table);
    }
    autoLog(table, '장소를 배치도대로 다시 놓았어요' + (step.rest ? '(다른 장소는 걷었어요).' : '.'));
  }

  const RING_CELLS = [
    [0, 2],
    [1, 2],
    [2, 2],
    [2, 1],
    [2, 0],
    [1, 0],
    [0, 0],
  ];

  function stepWebRing(table, step) {
    const low = Math.max(...table.places.map((place) => place.row));
    const bottom = table.places.find((place) => place.row === low);
    table.places.filter((place) => place !== bottom).forEach((place) => sweepPlace(table, place));
    table.shift = [0, 0];
    Object.assign(bottom, { row: 0, col: 1 });
    seatList(table).forEach((seat) => (seat.at = bottom.uid));
    const pile = shuffle(pileOf(table, step.name));
    RING_CELLS.forEach(([row, col]) => pile.length && table.places.push(newPlace(table, pile.shift(), row, col)));
    autoLog(table, '「' + placeWord(bottom) + '」을(를) 맨 위로 올리고 장소 ' + (table.places.length - 1) + '곳을 둥글게 놓았어요.');
  }

  /* 숨겨 둔 장소와 적을 밝힌다(엘리나 하퍼의 실종 — 납치범과 감금 장소). 적의 폭로는 무시한다. */
  function stepOpenAnswer(table, step) {
    const codes = pileOf(table, step.name).splice(0);
    const typed = (type) => codes.find((code) => (MKH.data.card(code) || {}).type_code === type);
    const [spot, foe] = [typed('location'), typed('enemy')];
    if (!spot || !foe) {
      table.aside.push(...codes);
      log(table, '알림 — ' + pileWord(step.name) + '에서 장소와 적을 찾지 못했어요. 안내 글대로 손으로 놓아 주세요.');
      return;
    }
    table.aside.push(spot);
    runSteps(table, table.stepFrom, MKH.auto.sceneSteps('장소 이어 놓기 ' + spot));
    const place = placesWith(table, [spot])[0];
    place.moreClues = MKH.auto.count(step.clues, Math.max(1, table.order.length));
    runSteps(table, table.stepFrom, MKH.auto.sceneSteps('장소에 카드 놓기 ' + step.under + ' @ ' + spot));
    standFoe(table, foe, place.uid);
    const enemy = table.enemies[table.enemies.length - 1];
    enemy.plain = true;
    setTag(table, enemy, step.tag);
  }

  function stepEachThere(table, step) {
    const place = boardPlaceOf(table, step.places);
    seatList(table)
      .filter((seat) => place && seat.at === place.uid)
      .forEach((seat) => runEffects(table, seat, { code: table.stepFrom || table.ref }, step.effects));
  }

  function stepAttachAsset(table, step) {
    const host = seatList(table)
      .flatMap((seat) => seat.play)
      .find((item) => step.hosts.some((code) => sameCard(item.code, code)));
    if (!host || !pullFace(table, step.codes[0])) {
      log(table, '알림 — 「' + nameOf(step.codes[0]) + '」을(를) 붙일 자산이 플레이 중이 아니에요. 손으로 해 주세요.');
      return;
    }
    host.attached = (host.attached || []).concat({ code: step.codes[0], owner: '' });
    log(table, '「' + nameOf(step.codes[0]) + '」을(를) 「' + nameOf(host.code) + '」에 붙였어요.');
  }

  function stepClearMarks(table, step) {
    const keep = boardPlaceOf(table, step.places);
    table.places.filter((place) => place !== keep && place.marks).forEach((place) => (place.marks = 0));
  }

  function stepGatherUnder(table, step) {
    const place = placesWith(table, step.places)[0];
    if (!place) {
      log(table, '알림 — 「' + nameOf(step.places[0]) + '」이(가) 판에 없어요. 안내 글대로 손으로 해 주세요.');
      return;
    }
    const fits = (code) => (MKH.data.card(code) || {}).type_code === 'enemy' && hasTraitCode(code, step.trait) && !isWeakness(code);
    const found = table.enemies.filter((enemy) => fits(enemy.code));
    found.forEach((enemy) => {
      shedAttached(table, enemy);
      shedSwarm(table, enemy);
    });
    table.enemies = table.enemies.filter((enemy) => !found.includes(enemy));
    const lists = [table.enc.deck, table.enc.discard, table.aside, table.victory];
    const drawn = lists.flatMap((list) => list.splice(0, Infinity, ...list.filter((code) => !fits(code))).filter(fits));
    const codes = shuffle(found.map((enemy) => enemy.code).concat(drawn));
    layUnder(place, codes);
    autoLog(table, '그 특성의 적 ' + codes.length + '장을 섞어 「' + placeWord(place) + '」 밑에 뒷면으로 놓았어요.');
  }

  function stepPileEmpty(table, step) {
    const left = pileOf(table, step.name).splice(0);
    if (left.length) {
      log(table, pileWord(step.name) + '의 남은 ' + left.length + '장을 게임에서 뺐어요.');
    }
  }

  /* 막간에서 잃은 대원을 조종하던 조사자가(없었으면 대표 조사자가) 하는 일(광기를 응시하다 — 댄포스). */
  function stepLostHolder(table, step) {
    const seat = table.seats[(table.lostFrom || {})[step.code]] || table.seats[table.order[0]];
    runEffects(table, seat, { code: table.stepFrom || table.ref }, step.effects);
  }

  function effectDiscoverThat(table, seat, place, effect, item) {
    effectDiscoverAt(table, seat, item, { uid: place.uid });
  }

  /* 무리 하나를 무작위로 남긴다(한겨울 무도회의 경쟁 세력). 고르지 않은 무리의 카드는 게임에서 빼고, 고른 무리의 「/」 뒤 카드는 그 더미에서 뺀다. */
  function stepOneGroup(table, step) {
    const live = step.groups.filter(([cards]) => cards.some((code) => table.aside.includes(code)));
    const [chosen] = shuffle(live.slice());
    live.forEach(([cards]) => cards.forEach((code) => pullFace(table, code)));
    if (!chosen) {
      return;
    }
    pileOf(table, step.name).push(...chosen[0]);
    if (step.pile && chosen[1]) {
      const pile = pileOf(table, step.pile);
      pile.splice(0, Infinity, ...pile.filter((code) => !chosen[1].includes(code)));
    }
    autoLog(table, pileWord(step.name) + '을(를) 무작위로 골라 덮어 두었어요. 다른 것은 게임에서 뺐어요.');
  }

  /* ── 돌아가는 판 ── */
  function effectMinusToken(table, seat, item, effect) {
    const [token] = shuffle(table.bag.slice());
    if (!token) {
      return;
    }
    const { value, unknown } = tokenValue(table, token);
    const shown = '「' + nameOf(item.code) + '」 — 공개한 토큰: ' + tokenName(token);
    if (unknown) {
      log(table, '알림 — ' + shown + '. 보정값을 탁자가 몰라요. 음수면 그 수만큼 손으로 해 주세요.');
      return;
    }
    autoLog(table, shown + '(' + (value < 0 ? '보정 ' + value : '음수가 아니라 그대로') + ').');
    if (value < 0) {
      runEffects(table, seat, item, withX(effect.text, -value));
    }
  }

  /* 다리와 몸이 같은 대형으로 함께 돈다. 지나가는 장소마다 「떠날 때」가 따로 울린다(처음 떠난 곳은 앞뒤를 견줘 저절로 — 제자리로 돌아오면 여기서). */
  function effectFoesRound(table, seat, item, { count, codes }) {
    const round = MKH.auto.around(table.places);
    const foes = table.enemies.filter((enemy) => enemy.at && codes.some((code) => sameCard(enemy.code, code)));
    if (!foes.length || round.length < 2) {
      return;
    }
    const spots = foes.map((enemy) => round.findIndex((place) => place.uid === enemy.at));
    const stay = count % round.length === 0;
    foes.forEach((enemy, index) => {
      Array.from({ length: count }, (none, step) => step)
        .slice(stay ? 0 : 1)
        .forEach((step) => {
          const from = round[(spots[index] + step) % round.length].uid;
          happen('적 떠남', { enemy: enemy.uid, seat: enemy.engaged || seat.id, place: from, from, nth: step + 1 });
        });
      enemy.at = round[(spots[index] + count) % round.length].uid;
    });
    autoLog(table, '「' + nameOf(foes[0].code) + '」을(를) 시계 방향으로 ' + count + '칸 돌렸어요.');
  }

  const TURN_WORDS = ['아래', '왼쪽', '위', '오른쪽'];

  function effectTurnPlace(table, seat, item, { code, by }) {
    const place = table.places.find((one) => sameCard(one.code, code));
    if (place) {
      place.turn = ((place.turn || 0) + by) % 4;
      autoLog(
        table,
        '「' +
          placeWord(place) +
          '」을(를) ' +
          (by === 1 ? '시계' : '반시계') +
          ' 방향으로 돌렸어요 — 이제 ' +
          TURN_WORDS[place.turn] +
          ' 장소와 이어져요.',
      );
    }
  }

  /* ── 안내의 물음에 미리 고른 답 ── { 'ask:<질문 id>': 답 id }. aside 는 막간 id 또는 「준비」. */
  function guideAnswers(table, aside) {
    const refs = [table.ref].concat(table.returned ? ['return:' + table.ref] : []);
    const rows = refs.flatMap((ref) => MKH.auto.guideAnswers(ref, aside));
    const picked = rows.map((row) => [row.ask, row.picks.find(({ step }) => stepApplies(table, step))]);
    return Object.fromEntries(picked.filter(([, pick]) => pick).map(([ask, pick]) => ['ask:' + ask, pick.answer]));
  }

  Object.assign(SETUP_STEPS, {
    placeCells: stepPlaceCells,
    webRing: stepWebRing,
    openAnswer: stepOpenAnswer,
    eachThere: stepEachThere,
    attachAsset: stepAttachAsset,
    clearMarks: stepClearMarks,
    gatherUnder: stepGatherUnder,
    oneGroup: stepOneGroup,
    pileEmpty: stepPileEmpty,
    lostHolder: stepLostHolder,
  });
  ['placeCells', 'webRing', 'openAnswer', 'eachThere', 'attachAsset', 'clearMarks', 'gatherUnder', 'oneGroup', 'pileEmpty', 'lostHolder'].forEach(
    (op) => (STEP_WORDS[op] = () => ''),
  );
  Object.assign(CARD_EFFECTS, {
    minusToken: effectMinusToken,
    foesRound: effectFoesRound,
    turnPlace: effectTurnPlace,
    discoverThat: thatPlace(effectDiscoverThat),
  });
  Object.assign(STEP_GUARD_CHECKS, {
    said: (table, step) => step.said.value.split('|').includes(String((table.answers || {})[step.said.key])),
    pileHas: (table, step) =>
      (table.piles || []).some((pile) => pile.name === step.pileHas.name && pile.codes.some((code) => step.pileHas.codes.includes(code))),
    foeEmpty: (table, step) => step.foeEmpty.none !== table.enemies.some((enemy) => step.foeEmpty.codes.includes(enemy.code) && enemy.res),
    placeClues: (table, step) => step.placeClues.none !== placesWith(table, step.placeClues.codes).some((place) => place.clues),
  });
