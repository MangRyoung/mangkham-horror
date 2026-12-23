  /* ── 조각 079999_zzzzzzzzzfarm.js — 기나긴 밤의 미끼 · 덫 · 방벽(구문 js/auto 01_effects_world_zzzzzzmfarm) ── */
  /* 12-23 망령 「손으로 남은거 못해본 것 다 해봐」. 방벽은 두 장소 사이(place.barriers), 미끼 · 덫은 장소 위(place.decoys · place.traps).
     적 카드의 「~을(를) 무시한다」는 카드 규칙 「방벽 무시 · 미끼 무시 · 덫 무시」, 규칙이 켜지는 것은 지금 주요사건의 카드 규칙 「방벽 하나 치우고 멈춤」. */
  const FARM_FIELDS = { 미끼: 'decoys', 덫: 'traps' };

  function farmOn(table) {
    return currentThreadCodes(table).some((code) => MKH.auto.hasCardRule(code, '방벽 하나 치우고 멈춤'));
  }

  const foeIgnores = (enemy, word) => Boolean(enemy) && MKH.auto.hasCardRule(enemy.code, word + ' 무시');

  /* 길을 찾을 때 방벽을 벽으로 보지 않는가: 부수며 가는 시나리오이거나 방벽을 무시하는 적. */
  function barriersYield(table, enemy) {
    return farmOn(table) || foeIgnores(enemy, '방벽');
  }

  /* 키워드로 움직이려는 길에 방벽이 있으면 하나를 치우고 그 이동은 없던 것이 된다. */
  function barrierStops(table, enemy, place) {
    if (!farmOn(table) || foeIgnores(enemy, '방벽') || !barrierBetween(table, enemy.at, place.uid)) {
      return false;
    }
    setBarrier(table, enemy.at, place.uid, -1);
    autoLog(table, '「' + nameOf(enemy.code) + '」이(가) 방벽 하나를 부수느라 움직이지 못했어요.');
    return true;
  }

  function setFarm(place, kind, by) {
    const field = FARM_FIELDS[kind];
    place[field] = Math.max(0, (place[field] || 0) + by);
  }

  function springDecoy(table, enemy, place) {
    setFarm(place, '미끼', -1);
    autoLog(
      table,
      '「' + nameOf(enemy.code) + '」이(가) 「' + placeWord(place) + '」의 미끼에 걸렸어요 — 교전이 풀리고 소진돼 이번 라운드에는 준비되지 않아요.',
    );
    enemy.engaged = '';
    enemy.exhausted = true;
    enemy.stayDown = true;
    hurtEnemy(table, null, enemy, 1);
  }

  function springTrap(table, enemy, place) {
    setFarm(place, '덫', -1);
    autoLog(table, '「' + nameOf(enemy.code) + '」이(가) 「' + placeWord(place) + '」의 덫을 밟았어요.');
    hurtEnemy(table, null, enemy, 2);
  }

  /* 방금 장소에 들어온 적: 미끼 · 덫을 터뜨린다. 더 움직이지 못하게 됐으면(쓰러짐 · 소진) true.
     같은 조작에서 두 번 터지지 않게 처리한 자리를 적의 tokenAt 에 적어 두고 조작이 끝날 때(foesEnter 의 마지막) 지운다. */
  function foeCaught(table, enemy) {
    const place = placeOf(table, enemy.at);
    if (!place || enemy.shadow || !autoOn(table) || !(place.decoys || place.traps)) {
      return false;
    }
    enemy.tokenAt = place.uid;
    if (place.decoys && !foeIgnores(enemy, '미끼')) {
      springDecoy(table, enemy, place);
    }
    if (place.traps && !foeIgnores(enemy, '덫') && table.enemies.includes(enemy)) {
      springTrap(table, enemy, place);
    }
    return !table.enemies.includes(enemy) || enemy.exhausted;
  }

  /* 키워드 이동이 아닌 길(출현 · 카드 효과 · 손으로 옮김 · 조사자를 따라옴)로 들어온 적. last = 조작의 마지막에 도는 것. */
  function foesEnter(before, after, last = false) {
    shiftTraits(after);
    after.enemies.slice().forEach((enemy) => {
      const was = before.enemies.find((one) => one.uid === enemy.uid);
      if (enemy.at && enemy.at !== (was || {}).at && enemy.tokenAt !== enemy.at) {
        foeCaught(after, enemy);
      }
    });
    if (last) {
      after.enemies.forEach((enemy) => delete enemy.tokenAt);
    }
  }

  /* ── 놓기 · 치우기 ── */
  const farmPlace = (table, seat, item, effect) => (effect.mine ? seat && placeOf(table, seat.at) : hereOf(table, item));

  /* 농가는 미끼 · 덫을 둘 수 없다(카드 규칙 「미끼 덫 금지」). */
  const farmBarred = (place) => place.revealed && MKH.auto.hasCardRule(place.code, '미끼 덫 금지');

  function farmPutOptions(table, place, kind) {
    if (kind === '방벽') {
      return barrierSides(table, place).map((side) => ({
        text: '방벽 — ' + placeWord(side) + ' 쪽',
        tile: { place: side.uid },
        effects: [{ op: 'farmRoad', from: place.uid, to: side.uid, by: 1 }],
      }));
    }
    /* 착유실: 여기 놓을 미끼 · 덫은 대신 옆 장소에 놓을 수 있다. */
    const moved = place.revealed && MKH.auto.hasCardRule(place.code, '미끼 덫 옆 장소로');
    return [place]
      .concat(moved ? neighbors(table, place) : [])
      .filter((spot) => !farmBarred(spot))
      .map((spot) => ({ text: kind + ' — ' + placeWord(spot), tile: { place: spot.uid }, effects: [{ op: 'farmSet', at: spot.uid, kind, by: 1 }] }));
  }

  function effectFarmPut(table, seat, item, effect) {
    const place = farmPlace(table, seat, item, effect);
    const options = place ? effect.kinds.flatMap((kind) => farmPutOptions(table, place, kind)) : [];
    askOne(table, seat || seatList(table)[0], item, options, '놓을 수 있는 장소가 아니에요.');
  }

  function effectFarmTake(table, seat, item, effect) {
    const place = farmPlace(table, seat, item, effect);
    const roads =
      place && effect.kinds.includes('방벽') ? barrierSides(table, place).filter((side) => barrierBetween(table, place.uid, side.uid)) : [];
    const laid = place ? effect.kinds.filter((kind) => FARM_FIELDS[kind] && place[FARM_FIELDS[kind]]) : [];
    const options = roads
      .map((side) => ({
        text: '방벽 — ' + placeWord(side) + ' 쪽',
        tile: { place: side.uid },
        effects: [{ op: 'farmRoad', from: place.uid, to: side.uid, by: -1 }],
      }))
      .concat(
        laid.map((kind) => ({ text: kind + ' 치우기', tile: { place: place.uid }, effects: [{ op: 'farmSet', at: place.uid, kind, by: -1 }] })),
      );
    askOne(table, seat || seatList(table)[0], item, options, '치울 ' + effect.kinds.join(' · ') + '이(가) 없어요.');
  }

  function effectFarmSet(table, seat, item, effect) {
    const place = placeOf(table, effect.at);
    if (!place) {
      return;
    }
    setFarm(place, effect.kind, effect.by);
    log(table, '「' + placeWord(place) + '」 — ' + effect.kind + ' ' + place[FARM_FIELDS[effect.kind]] + '개.');
  }

  Object.assign(CARD_EFFECTS, {
    farmPut: effectFarmPut,
    farmTake: effectFarmTake,
    farmSet: effectFarmSet,
    farmRoad: (table, seat, item, effect) => setBarrier(table, effect.from, effect.to, effect.by),
  });

  const placeBarriers = (place) => Object.values(place.barriers || {}).some(Boolean);

  Object.assign(PLACE_TESTS, {
    '미끼 있는': (table, place) => (place.decoys || 0) > 0,
    '덫 있는': (table, place) => (place.traps || 0) > 0,
    '방벽 있는': (table, place) => placeBarriers(place),
    '미끼 덫 되는': (table, place) => !farmBarred(place),
  });
  FOE_TESTS['이 카드 안 무시하는'] = (table, enemy, item) => !MKH.auto.hasCardRule(enemy.code, '무시 ' + item.code);

  IF_CHECKS.farmHere = (table, seat, cond, item) => {
    const place = hereOf(table, item) || (seat && placeOf(table, seat.at));
    return Boolean(place) && (cond.token === '방벽' ? placeBarriers(place) : (place[FARM_FIELDS[cond.token]] || 0) > 0);
  };
