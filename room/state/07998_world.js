  /* ── 조각 07998_world.js — 조우 카드의 일: 적 하나를 고르거나 모두에게 · 이 카드를 옮기기 · 조우 덱에서 출현 · 사건을 묻는 조건 ── */
  /* 12-22 10:50 망령 「차례대로 전부」. 구문은 js/auto/01_effects_world.js, 때는 07997_events.js. */
  const FOE_TESTS = {
    '이 적 빼고': (table, enemy, item) => enemy !== selfHost(table, item),
    '고른 적 빼고': (table, enemy) => enemy.uid !== table.target,
    '정예 빼고': (table, enemy) => !isElite(enemy),
    정예인: (table, enemy) => isElite(enemy),
    '유일 빼고': (table, enemy) => !(MKH.data.card(enemy.code) || {}).is_unique,
    준비된: (table, enemy) => !enemy.exhausted,
    소진된: (table, enemy) => enemy.exhausted,
    '교전 안 한': (table, enemy) => !enemy.engaged,
    교전한: (table, enemy) => Boolean(enemy.engaged),
    '나와 교전한': (table, enemy, item, seat) => Boolean(seat) && enemy.engaged === seat.id,
    '나와 교전 안 한': (table, enemy, item, seat) => !seat || enemy.engaged !== seat.id,
    '파멸 없는': (table, enemy) => !enemy.doom,
    '파멸 있는': (table, enemy) => (enemy.doom || 0) > 0,
    '피해 있는': (table, enemy) => enemy.damage > 0,
    '단서 있는': (table, enemy) => (enemy.clues || 0) > 0,
    '자원 있는': (table, enemy) => enemy.res > 0,
    '자원 없는': (table, enemy) => !enemy.res,
    '전투 차이 이하': (table, enemy, item) => enemyValue(table, enemy, 'fight') <= wonBy(table, item),
    '이 카드 없는': (table, enemy, item) => !(enemy.attached || []).some((one) => nameOf(one.code) === nameOf(item.code)),
    사냥꾼: (table, enemy) => foeKeyword(table, enemy, KEYWORD_HUNTER),
    '그림자 속': (table, enemy) => Boolean(enemy.shadow),
    '적-장소': (table, enemy) => Boolean(enemy.body),
    '공개된 곳': (table, enemy) => Boolean((placeOf(table, enemy.at) || {}).revealed),
  };

  function foeFits(table, enemy, item, effect, seat) {
    return (
      (Boolean(enemy.at) || effect.words.includes('그림자 속')) &&
      (!effect.trait || traitsFit(enemy.code, effect.trait.split('|'))) &&
      (!effect.codes.length || codeFits(effect.codes, enemy)) &&
      effect.words.every((word) => FOE_TESTS[word](table, enemy, item, seat))
    );
  }

  /* 뒤의 일을 하는 동안만 그 적이 「고른 적」이다. */
  function withPicked(table, uid, run) {
    const saved = table.target;
    table.target = uid;
    run();
    if (saved === undefined) {
      delete table.target;
    } else {
      table.target = saved;
    }
  }

  function selfHost(table, item) {
    return itemEnemy(table, item) || (item.host && table.enemies.find((enemy) => enemy.uid === item.host)) || null;
  }

  const EACH_REACH = {
    여기: (table, seat, item) => [hereOf(table, item)],
    '내 장소': (table, seat) => [seat && placeOf(table, seat.at)],
    '이어진 곳': (table, seat, item) => {
      const here = hereOf(table, item) || (seat && placeOf(table, seat.at));
      return here ? neighbors(table, here) : [];
    },
    '이어진 곳까지': (table, seat, item) => {
      const here = hereOf(table, item) || (seat && placeOf(table, seat.at));
      return here ? [here].concat(neighbors(table, here)) : [];
    },
    어디든: (table) => table.places,
  };

  /* 그 범위 안의 맞는 적들(범위가 없으면 판에 없는 그림자 속 적까지). */
  function foesWithin(table, seat, item, effect) {
    const fits = (enemy) => foeFits(table, enemy, item, effect, seat);
    if (!effect.reach) {
      return table.enemies.filter(fits);
    }
    const spots = new Set(
      EACH_REACH[effect.reach](table, seat, item)
        .filter(Boolean)
        .map((place) => place.uid),
    );
    return table.enemies.filter((enemy) => spots.has(enemy.at) && fits(enemy));
  }

  function effectEachFoe(table, seat, item, effect) {
    const found = foesWithin(table, seat, item, effect);
    if (!found.length) {
      runEffects(table, seat, item, effect.none);
    }
    found.forEach((enemy) => withPicked(table, enemy.uid, () => runEffects(table, seat, item, effect.effects)));
  }

  function topEnemies(pool, value, low) {
    const best = (low ? Math.min : Math.max)(...pool.map(value));
    return pool.filter((enemy) => value(enemy) === best);
  }

  const FOE_PICKS = {
    가까운: (table, seat, pool) => nearestEnemies(table, seat, pool),
    먼: (table, seat, pool) => {
      const here = seat && placeOf(table, seat.at);
      const far = here ? distancesFrom(table, [here]) : new Map();
      return topEnemies(pool, (enemy) => (far.has(enemy.at) ? far.get(enemy.at) : -1));
    },
    골라: (table, seat, pool) => pool,
    무작위: (table, seat, pool) => shuffle(pool.slice()).slice(0, 1),
    '밑 카드 많은': (table, seat, pool) => topEnemies(pool, (enemy) => hiddenOn(enemy).length),
    '파멸 많은': (table, seat, pool) => topEnemies(pool, (enemy) => enemy.doom || 0),
    '피해 많은': (table, seat, pool) => topEnemies(pool, (enemy) => enemy.damage),
    '전투 높은': (table, seat, pool) => topEnemies(pool, (enemy) => enemyValue(table, enemy, 'fight')),
    '회피 높은': (table, seat, pool) => topEnemies(pool, (enemy) => enemyValue(table, enemy, 'evade')),
    '체력 많은': (table, seat, pool) => topEnemies(pool, (enemy) => foeLeft(table, enemy)),
    '체력 적은': (table, seat, pool) => topEnemies(pool, (enemy) => foeLeft(table, enemy), true),
  };

  function foeLeft(table, enemy) {
    return enemyHealth(table, enemyCard(enemy), enemy) - enemy.damage;
  }

  /* 가장 가까운(먼 · 파멸 많은 …) 그 적 — 여럿이면 판 위 띠로 고른다. */
  function effectNearFoe(table, seat, item, effect) {
    const pool = foesWithin(table, seat, item, effect);
    const asker = seat || seatList(table)[0];
    if (!pool.length || !asker) {
      runEffects(table, seat, item, effect.none);
      return;
    }
    askOne(
      table,
      asker,
      item,
      FOE_PICKS[effect.how](table, asker, pool).map((enemy) => ({
        text: nameOf(enemy.code),
        tile: { enemy: enemy.uid },
        effects: [{ op: 'onFoe', uid: enemy.uid, effects: effect.effects }],
      })),
      '맞는 적이 없어요.',
    );
  }

  function stepGoals(table, seat, enemy, word) {
    const spots = (list) => list.filter(Boolean);
    const crowd = (place) => standingSeats(table).filter((one) => one.at === place.uid).length;
    const most = Math.max(0, ...table.places.map(crowd));
    const goals = {
      '가까운 조사자': () => spots(standingSeats(table).map((one) => one.at)),
      나: () => spots([seat && seat.at]),
      '단서 있는 곳': () => table.places.filter((place) => place.clues > 0).map((place) => place.uid),
      '조사자 많은 곳': () => (most ? table.places.filter((place) => crowd(place) === most).map((place) => place.uid) : []),
    };
    if (goals[word]) {
      return goals[word]();
    }
    if (word.startsWith('적:')) {
      const [, trait, blank] = word.split(':');
      return table.enemies
        .filter((one) => one !== enemy && one.at && hasTraitCode(one.code, trait) && (blank !== '자원없는' || !one.res))
        .map((one) => one.at);
    }
    if (word.startsWith('카드:')) {
      return homesOf(table, word.slice(3).split('|')).map((home) => home.place);
    }
    /* 12-23 안식에 들다: 「짐 컬버의 장소 쪽으로」. */
    if (word.startsWith('조사자:')) {
      const codes = word.slice(4).split('|');
      return spots(standingSeats(table).map((one) => codes.includes(one.code) && one.at));
    }
    if (word === '표시:있는') {
      return table.places.filter((place) => place.marks > 0).map((place) => place.uid);
    }
    const codes = word.split('|');
    return table.places
      .filter((place) => codes.includes(place.code) || placesNamed(table, word.replace(/_/g, ' ')).includes(place) || hasTrait(place, word))
      .map((place) => place.uid);
  }

  function awaySteps(table, here) {
    const starts = spotsOfSeats(table);
    const far = distancesFrom(table, starts);
    const best = Math.max(-1, ...neighbors(table, here).map((place) => (far.has(place.uid) ? far.get(place.uid) : -1)));
    return neighbors(table, here).filter((place) => far.get(place.uid) === best);
  }

  function spotsOfSeats(table) {
    return table.places.filter((place) => standingSeats(table).some((one) => one.at === place.uid));
  }

  function foeStep(table, seat, enemy, word) {
    const here = placeOf(table, enemy.at);
    if (!here || attachedRule(enemy, '이동 안 함')) {
      return;
    }
    const goals = ['멀리', '무작위'].includes(word) ? [] : stepGoals(table, seat, enemy, word);
    if (goals.includes(enemy.at)) {
      return;
    }
    const steps =
      word === '멀리'
        ? awaySteps(table, here)
        : word === '무작위'
          ? shuffle(neighbors(table, here)).slice(0, 1)
          : stepsToward(table, here, goals, enemy);
    if (steps.length > 1) {
      askStep(table, enemy, steps);
      return;
    }
    if (!steps.length) {
      log(table, '알림 — 「' + nameOf(enemy.code) + '」 이동: 갈 곳을 찾지 못했어요. 손으로 옮겨 주세요.');
      return;
    }
    putFoe(table, enemy, steps[0].uid);
  }

  function putFoe(table, enemy, placeUid) {
    const engaged = table.seats[enemy.engaged];
    enemy.at = placeUid;
    if (engaged && engaged.at !== placeUid) {
      enemy.engaged = '';
    }
    autoLog(table, '「' + nameOf(enemy.code) + '」이(가) 「' + nameOf(placeOf(table, placeUid).code) + '」(으)로 이동했어요.');
    engageIfAlone(table, enemy, null);
  }

  /* 이 적(또는 이 카드가 붙은 적)에 하는 일을 짓는다. */
  function onSelfFoe(run) {
    return (table, seat, item, effect) => {
      const enemy = selfHost(table, item);
      if (enemy) {
        run(table, seat, enemy, effect, item);
      } else {
        lostSelf(table, item);
      }
    };
  }

  function whoFoe(run) {
    return (table, seat, item, effect) => {
      const enemy = effect.who === '이' ? selfHost(table, item) : targetEnemy(table);
      if (enemy) {
        run(table, seat, enemy, effect);
      }
    };
  }

  function addMark(table, enemy, what) {
    enemy.marks = (enemy.marks || []).concat({ until: '라운드', what, mods: {} });
    log(
      table,
      '「' +
        nameOf(enemy.code) +
        '」 — 라운드 끝까지 ' +
        what.split(':')[0] +
        (what.includes(':') ? ' (' + table.seats[what.split(':')[1]].name + ')' : '') +
        '.',
    );
  }

  /* 「떠난곳」 = 그 이동(사건)의 앞 장소 — 라 치카 로하(교전한 조사자가 움직이면 남는다). */
  const SELF_PUTS = {
    나: (table, seat) => seat && placeOf(table, seat.at),
    떠난곳: (table) => placeOf(table, eventOf(table).from),
  };

  function putSelfFoe(table, seat, enemy, effect) {
    const place = SELF_PUTS[effect.to] ? SELF_PUTS[effect.to](table, seat) : boardPlaceOf(table, effect.to.split('|'));
    if (place) {
      putFoe(table, enemy, place.uid);
    } else {
      log(table, '알림 — 「' + nameOf(enemy.code) + '」을(를) 옮길 장소가 판에 없어요. 카드대로 해 주세요.');
    }
  }

  function winFoe(table, seat, enemy) {
    LEAVE_SELF.enemy(table, { card: enemy });
    table.victory.push(enemy.code);
    moveLog(table, '「' + nameOf(enemy.code) + '」을(를) 승점 더미에 놓았어요.', enemy.code);
  }

  Object.assign(CARD_EFFECTS, {
    forcedCond: () => {},
    onFoe: (table, seat, item, effect) => withPicked(table, effect.uid, () => runEffects(table, seat, item, effect.effects)),
    eachFoe: effectEachFoe,
    nearFoe: effectNearFoe,
    selfAsPick: onSelfFoe((table, seat, enemy, effect, item) => withPicked(table, enemy.uid, () => runEffects(table, seat, item, effect.effects))),
    selfStep: onSelfFoe((table, seat, enemy, effect) => foeStep(table, seat, enemy, effect.goal)),
    selfHunt: onSelfFoe((table, seat, enemy) => {
      if (!enemy.exhausted && !table.seats[enemy.engaged]) {
        hunterMoves(
          table,
          enemy,
          spotsOfSeats(table).map((place) => place.uid),
        );
        engageIfAlone(table, enemy, null);
      }
    }),
    selfPut: onSelfFoe(putSelfFoe),
    selfMend: onSelfFoe((table, seat, enemy) => {
      enemy.damage = 0;
      autoLog(table, '「' + nameOf(enemy.code) + '」의 피해를 모두 치유했어요.');
    }),
    selfHurtPer: onSelfFoe((table, seat, enemy, effect) => {
      const count = effect.by * Math.max(1, table.order.length);
      if (count > 0) {
        hurtEnemy(table, seat || seatList(table)[0], enemy, count);
      } else {
        enemy.damage = Math.max(0, enemy.damage + count);
        autoLog(table, '「' + nameOf(enemy.code) + '」 — 피해 ' + -count + ' 치유(남은 피해 ' + enemy.damage + ').');
      }
    }),
    selfFree: onSelfFoe((table, seat, enemy) => {
      enemy.engaged = '';
      autoLog(table, '「' + nameOf(enemy.code) + '」의 교전을 풀었어요.');
    }),
    selfFlipFoe: onSelfFoe((table, seat, enemy) =>
      storyFace(enemy.code) ? effectBackStory(table, seat, { code: enemy.code, uid: enemy.uid }) : flipEnemy(table, enemy.uid),
    ),
    foeWord: whoFoe((table, seat, enemy, effect) => {
      addMark(table, enemy, effect.word + (effect.gain ? '' : ' 없음'));
      engageIfAlone(table, enemy, null);
    }),
    foeCalm: whoFoe((table, seat, enemy, effect) => addMark(table, enemy, effect.me && seat ? '공격 안 함:' + seat.id : '공격 안 함')),
    pickedStep: picked((table, seat, enemy, effect, item) => {
      if (effect.goal !== '이 카드') {
        foeStep(table, seat, enemy, effect.goal);
        return;
      }
      const here = hereOf(table, item);
      const steps = here && enemy.at !== here.uid ? stepsToward(table, placeOf(table, enemy.at), [here.uid], enemy) : [];
      if (steps.length === 1) {
        putFoe(table, enemy, steps[0].uid);
      } else if (steps.length) {
        askStep(table, enemy, steps);
      }
    }),
    pickedStrike: picked((table, seat, enemy) => strikeFrom(table, seat, enemy, false)),
    pickedMend: picked((table, seat, enemy, effect) => {
      enemy.damage = Math.max(0, enemy.damage - effect.count);
      autoLog(table, '「' + nameOf(enemy.code) + '」 — 피해 ' + effect.count + ' 치유(남은 피해 ' + enemy.damage + ').');
    }),
    pickedWin: picked(winFoe),
    pickedClues: picked((table, seat, enemy) => {
      seat.clues += enemy.clues || 0;
      log(table, seat.name + ': 「' + nameOf(enemy.code) + '」 위의 단서 ' + (enemy.clues || 0) + '개를 가져왔어요.');
      enemy.clues = 0;
    }),
  });

  function foeComes(table, seat, enemy, engage) {
    if (!seat || !seat.at) {
      return;
    }
    if (enemy.at !== seat.at) {
      enemy.at = seat.at;
      log(table, '「' + nameOf(enemy.code) + '」을(를) ' + seat.name + '의 장소로 옮겼어요.');
    }
    if (engage && enemy.engaged !== seat.id) {
      enemy.engaged = '';
      engageNow(table, seat, enemy);
    }
  }

  /* 12-22: 고를 적 · 자산이 하나도 없는 선택지는 결정 · 실패 고르기에서 못 고른다(「없으면: …」이 있으면 고를 수 있다). */
  Object.assign(DECIDE_CAN, {
    nearFoe: (table, seat, item, effect) => effect.none.length > 0 || foesWithin(table, seat, item, effect).length > 0,
    myAssetPick: (table, seat, item, effect) => effect.none.length > 0 || myAssetPool(table, seat, item, effect).length > 0,
    withAsset: (table, seat, item, effect) => withAssetOptions(table, seat, item, effect).length > 0,
  });

  Object.assign(CARD_EFFECTS, {
    foePlace: picked((table, seat, enemy, effect, item) => runEffects(table, seat, Object.assign({}, item, { place: enemy.at }), effect.effects)),
    pickedCome: picked((table, seat, enemy) => foeComes(table, seat, enemy, false)),
    pickedEngage: picked((table, seat, enemy) => foeComes(table, seat, enemy, true)),
    pickedPhase: picked((table, seat, enemy) => {
      if (enemy.exhausted) {
        return;
      }
      if (!table.seats[enemy.engaged]) {
        hunterMoves(
          table,
          enemy,
          spotsOfSeats(table).map((place) => place.uid),
        );
        engageIfAlone(table, enemy, null);
      }
      if (isMassive(enemy)) {
        massiveHits(table, enemy);
      } else if (table.seats[enemy.engaged]) {
        enemyHits(table, enemy, table.seats[enemy.engaged]);
        enemy.exhausted = !foeKeyword(table, enemy, KEYWORD_RELENTLESS);
      }
    }),
    pickedHitHeld: picked((table, seat, enemy) => table.seats[enemy.engaged] && enemyHits(table, enemy, table.seats[enemy.engaged])),
    pickedGrab: picked((table, seat, enemy, effect) => {
      const place = placeOf(table, enemy.at);
      const count = place ? Math.min(place.clues || 0, effect.count) : 0;
      if (count) {
        place.clues -= count;
        enemy.clues = (enemy.clues || 0) + count;
        autoLog(table, '「' + nameOf(enemy.code) + '」이(가) 「' + placeWord(place) + '」의 단서 ' + count + '개를 가져갔어요.');
      }
    }),
    pickedPlus: picked((table, seat, enemy, effect) => {
      const mods = {};
      Array.from(effect.words.matchAll(/(전투|회피|체력|피해|공포|협상) \+(\d+)/g)).forEach(
        ([, word, count]) => (mods[MARK_KEYS[word]] = Number(count)),
      );
      enemy.marks = (enemy.marks || []).concat({ until: effect.until, what: effect.words.trim(), mods });
      log(table, '「' + nameOf(enemy.code) + '」 — ' + effect.until + ' 끝까지 ' + effect.words.trim() + '.');
    }),
    doomToAgenda: (table, seat, item, effect) => {
      const foes = table.enemies.filter((enemy) => enemy.doom && traitsFit(enemy.code, effect.trait.split('|')));
      const total = foes.reduce((sum, enemy) => sum + enemy.doom, 0);
      foes.forEach((enemy) => (enemy.doom = 0));
      if (total) {
        runEffects(table, seat, item, MKH.auto.parseEffects('파멸 +' + total + ' 넘길 수 있음'));
      }
    },
    huntAll: (table, seat, item, effect) => {
      const spots = () => table.enemies.map((enemy) => enemy.uid + enemy.at).join();
      const before = spots();
      huntersMove(table);
      if (spots() === before && !foeAsks(table).length) {
        runEffects(table, seat, item, effect.none);
      }
    },
    handStrike: (table, seat, item, effect) => {
      const foes = seat.hand.filter((code) => effect.codes.includes(code));
      seat.hand = seat.hand.filter((code) => !foes.includes(code));
      foes.forEach((code) => enemyHits(table, { uid: '', code, damage: 0, at: seat.at, engaged: seat.id }, seat));
      if (mixBarred(table, null, foes)) {
        seat.hand.push(...foes);
        return;
      }
      table.enc.deck.push(...foes);
      table.enc.deck = shuffle(table.enc.deck);
      log(table, seat.name + ': 손에 숨긴 적 ' + foes.length + '장이 공격하고 조우 덱에 섞였어요.');
    },
    fireThreat: (table, seat, item, effect) =>
      seat.threat.filter((one) => effect.codes.includes(one.code)).forEach((one) => runForced(table, seat, one, effect.when)),
  });

  /* ── 이 카드를 옮기기 ── */
  /* 이 카드가 있는 자리 — 고르고 나면 공개한 줄의 차례(shown)를 잃으므로 카드 번호로 다시 찾는다. */
  function cardSpot(table, item) {
    const index = shownList(table).findLastIndex((one) => one.code === item.code && one.held);
    return selfSpot(table, item) || shownSpot(table, item) || (index >= 0 ? shownSpot(table, { code: item.code, shown: index }) : null);
  }

  function effectSelfToFoe(table, seat, item) {
    const enemy = targetEnemy(table);
    const spot = cardSpot(table, item) || playedSpot(seat, item);
    if (!enemy || !spot) {
      lostSelf(table, item);
      return;
    }
    LEAVE_SELF[spot.kind](table, spot);
    item.host = enemy.uid;
    enemy.attached = (enemy.attached || []).concat({ code: item.code, owner: attachOwner(item.code, seat ? seat.id : '') });
    moveLog(table, '「' + nameOf(item.code) + '」을(를) 「' + nameOf(enemy.code) + '」에 붙였어요.', item.code);
  }

  function effectSelfPass(table, seat, item) {
    const spot = selfSpot(table, item) || { card: item };
    const others = standingSeats(table).filter((one) => one !== seat);
    askOne(
      table,
      seat,
      item,
      others.map((one) => ({
        text: one.name,
        tile: { seat: one.id },
        effects: [{ op: 'selfPassTo', to: one.id, uid: spot.card.uid, from: seat.id }],
      })),
      '받을 조사자가 없어요 — 카드대로 처리해 주세요.',
    );
  }

  function effectSelfDrop(table, seat, item) {
    const spot = selfSpot(table, item);
    const place = placeOf(table, seat.at);
    if (!spot || spot.kind !== 'seat' || !place) {
      lostSelf(table, item);
      return;
    }
    leaveZones(table, spot.seat, spot.card);
    place.attach = (place.attach || []).concat({
      code: item.code,
      tokens: spot.card.tokens || 0,
      damage: spot.card.damage || 0,
      horror: spot.card.horror || 0,
    });
    moveLog(table, '「' + nameOf(item.code) + '」을(를) 「' + placeWord(place) + '」에 놓았어요.', item.code);
  }

  function effectSelfHop(table, seat, item, effect) {
    const spot = selfSpot(table, item);
    const from = spot && (spot.kind === 'enemy' ? placeOf(table, spot.card.at) : spot.kind === 'attached' ? spot.place : null);
    if (!from) {
      return;
    }
    const near = neighbors(table, from);
    const taken = (place) => standingSeats(table).some((one) => one.at === place.uid);
    const empty = effect.empty ? near.filter((place) => !taken(place)) : [];
    const goals = effect.seats ? near.filter(taken) : empty.length ? empty : near;
    askOne(
      table,
      seat || seatList(table)[0],
      item,
      goals.map((place) => ({
        text: placeWord(place),
        tile: { place: place.uid },
        effects: [{ op: 'selfHopTo', from: from.uid, to: place.uid }],
      })),
      '옮길 수 있는 이어진 장소가 없어요.',
    );
  }

  const PLACE_GOES = {
    버리기: (table, code) => table.enc.discard.push(code),
    '조우 덱에 섞기': (table, code) => {
      table.enc.deck = shuffle(table.enc.deck.concat(code));
    },
    '승점 더미로': (table, code) => table.victory.push(code),
    '따로 두기': (table, code) => table.aside.push(code),
    '게임에서 빼기': () => {},
    '조우 버린 더미로': (table, code) => table.enc.discard.push(code),
    '주요사건에 붙이기': (table, code) => attachToThread(table, 'agenda', code),
  };

  function selfPlaceOf(table, item) {
    const spot = selfSpot(table, item);
    return spot && spot.kind === 'place' ? spot.card : null;
  }

  function effectPlaceGoes(table, seat, item, effect) {
    const place = selfPlaceOf(table, item);
    if (!place) {
      return;
    }
    if (effect.how === '뒤집기') {
      if (storyFace(place.code)) {
        effectBackStory(table, seat, { code: place.code, uid: place.uid, place: place.uid });
      } else {
        flipPlace(table, place.uid);
      }
      return;
    }
    if (effect.how === '조우 덱에 섞기' && mixBarred(table, null, [place.code])) {
      return;
    }
    const crowd = standingSeats(table).filter((one) => one.at === place.uid);
    liftPlace(table, place);
    PLACE_GOES[effect.how](table, place.code);
    moveLog(table, '「' + placeWord(place) + '」 — 판에서 걷었어요(' + effect.how + ').', place.code);
    if (crowd.length && !catchesLost(table)) {
      log(table, '알림 — ' + crowd.map((one) => one.name).join(' · ') + ': 있던 장소가 사라졌어요. 카드대로 옮길 곳을 정해 주세요.');
    }
  }

  /* 방금 판을 떠난 카드(「판 떠남 뒤」) — 버린 더미에 간 것을 되찾아 다른 곳으로. */
  function effectGoneTo(table, seat, item, effect) {
    const pile = gonePile(table, seat, item.code);
    if (!pile) {
      return;
    }
    pile.splice(pile.lastIndexOf(item.code), 1);
    if (effect.how === '조우 덱에 섞기' && mixBarred(table, null, [item.code])) {
      pile.push(item.code);
      return;
    }
    PLACE_GOES[effect.how](table, item.code);
    moveLog(table, '「' + nameOf(item.code) + '」 — 판을 떠나 ' + effect.how + '.', item.code);
  }

  function effectUndoMove(table, seat) {
    const event = table.event || {};
    if (!event.from || !placeOf(table, event.from) || !seat) {
      return;
    }
    seat.at = event.from;
    table.enemies.filter((enemy) => enemy.engaged === seat.id).forEach((enemy) => (enemy.at = event.from));
    autoLog(table, seat.name + ': 이동이 취소돼 「' + nameOf(placeOf(table, event.from).code) + '」(으)로 돌아왔어요.');
  }

  Object.assign(CARD_EFFECTS, {
    selfToFoe: effectSelfToFoe,
    selfPass: effectSelfPass,
    selfPassTo: (table, seat, item, effect) => {
      const from = table.seats[effect.from];
      const zone = zoneItem(from, 'threat', effect.uid) ? 'threat' : 'play';
      if (zoneItem(from, zone, effect.uid)) {
        passZoneItem(table, { seat: effect.from, zone, uid: effect.uid }, zone, effect.to);
      } else {
        reclaimFor(table, from, effect.to, item.code);
      }
    },
    selfDrop: effectSelfDrop,
    selfHop: effectSelfHop,
    selfHopTo: (table, seat, item, effect) => {
      const enemy = item.uid && table.enemies.find((one) => one.uid === item.uid);
      if (enemy) {
        moveEnemyTo(table, enemy, effect.to);
        return;
      }
      const from = placeOf(table, effect.from);
      const index = (from.attach || []).findIndex((one) => (one.code || one) === item.code);
      const [entry] = index >= 0 ? from.attach.splice(index, 1) : [];
      const to = placeOf(table, effect.to);
      if (entry && to) {
        to.attach = (to.attach || []).concat(entry);
        moveLog(table, '「' + nameOf(item.code) + '」을(를) 「' + placeWord(to) + '」(으)로 옮겼어요.', item.code);
      }
    },
    selfToAgenda: (table, seat, item) => {
      const spot = cardSpot(table, item);
      if (spot) {
        LEAVE_SELF[spot.kind](table, spot);
        table.agendaSide = (table.agendaSide || []).concat({ uid: nextUid(table), code: item.code });
        moveLog(table, '「' + nameOf(item.code) + '」을(를) 주요사건 옆에 놓았어요.', item.code);
      }
    },
    placeGoes: effectPlaceGoes,
    goneTo: effectGoneTo,
    undoMove: effectUndoMove,
  });

  /* 쓰러져 판을 떠난 조사자의 카드(버린 더미에 간 뒤)를 다른 조사자의 플레이 영역에. */
  function reclaimFor(table, from, seatId, code) {
    const pile = [from.discard, table.enc.discard].find((one) => one.lastIndexOf(code) >= 0);
    if (pile) {
      pile.splice(pile.lastIndexOf(code), 1);
      putInPlay(table, table.seats[seatId], playItem(table, code));
    }
  }

  /* ── 조우 덱 · 버린 더미에서 적 ── */
  function spawnSpot(table, seat, item, to) {
    const place = to === '여기' ? hereOf(table, item) : seat && placeOf(table, seat.at);
    return place ? place.uid : '';
  }

  function bringFoe(table, seat, item, code, effect) {
    const at = spawnSpot(table, seat, item, effect.to);
    const mine = effect.to === '내게' && seat;
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: Boolean(effect.spent), at, engaged: '' };
    table.enemies.push(enemy);
    autoLog(table, '「' + nameOf(code) + '」 — 「' + (at ? nameOf(placeOf(table, at).code) : '판 밖') + '」에 출현했어요.');
    if (mine && !enemy.exhausted && !foeKeyword(table, enemy, KEYWORD_ALOOF)) {
      enemy.engaged = seat.id;
    } else {
      engageIfAlone(table, enemy, null);
    }
  }

  function isFoeCode(code, trait) {
    return (MKH.data.card(code) || {}).type_code === 'enemy' && (!trait || traitsFit(code, trait.split('|')));
  }

  function effectDigFoe(table, seat, item, effect) {
    let dropped = 0;
    const most = table.enc.deck.length;
    while (dropped < most) {
      const code = table.enc.deck.shift();
      if (isFoeCode(code, effect.trait) && (!effect.hunter || MKH.auto.hasKeyword(code, KEYWORD_HUNTER))) {
        log(table, '조우 덱에서 ' + dropped + '장을 버리고 적을 찾았어요.');
        bringFoe(table, seat, item, code, effect);
        return;
      }
      table.enc.discard.push(code);
      dropped += 1;
    }
    log(table, '알림 — 「' + nameOf(item.code) + '」: 조우 덱에 맞는 적이 없었어요(' + dropped + '장 버림).');
  }

  function effectPileFoe(table, seat, item, effect) {
    const pile = table.enc.discard;
    const index = pile.findLastIndex((code) => isFoeCode(code, effect.trait));
    if (index < 0) {
      runEffects(table, seat, item, effect.none);
      return;
    }
    const [code] = pile.splice(index, 1);
    if (effect.draw && seat) {
      drawThisFor(table, seat, code);
    } else {
      bringFoe(table, seat, item, code, effect);
    }
  }

  function effectAssetsHere(table, seat, item, effect) {
    const here = hereOf(table, item) || (seat && placeOf(table, seat.at));
    standingSeats(table)
      .filter((one) => here && one.at === here.uid)
      .flatMap((one) => one.play.map((asset) => [one, asset]))
      .filter(([, asset]) => cardHurtMax(asset, effect.take) > 0 && (!effect.trait || traitsFit(asset.code, effect.trait.split('|'))))
      .forEach(([one, asset]) => {
        asset[effect.take] = (asset[effect.take] || 0) + effect.count;
        autoLog(table, one.name + ': 「' + nameOf(asset.code) + '」 — ' + (effect.take === 'damage' ? '피해' : '공포') + ' +' + effect.count + '.');
        if (soakFull(asset)) {
          fallNow(table, one, asset);
        }
      });
  }

  function cardHurtMax(asset, take) {
    return Number((MKH.data.card(asset.code) || {})[take === 'damage' ? 'health' : 'sanity']) || 0;
  }

  /* ── 피 토큰(피의 강 · 아컴의 불꽃): 조사자에게 봉인 ── */
  function effectSealBlood(table, seat, item, effect) {
    let missing = 0;
    Array.from({ length: effect.count }).forEach(() => {
      const at = table.bag.indexOf('blood');
      if (at < 0) {
        missing += 1;
        return;
      }
      table.bag.splice(at, 1);
      seat.blood = (seat.blood || 0) + 1;
    });
    if (missing < effect.count) {
      happen('피 봉인', { seat: seat.id, place: seat.at, count: effect.count - missing });
    }
    log(table, seat.name + ': 피 토큰 ' + (effect.count - missing) + '개를 봉인했어요(모두 ' + (seat.blood || 0) + '개).');
    if (missing && effect.orHand) {
      runEffects(table, seat, item, MKH.auto.parseEffects('손 ' + missing + '장 골라 버리기'));
    }
  }

  function effectFreeBlood(table, seat, item, effect) {
    const count = Math.min(seat.blood || 0, effect.count);
    seat.blood = (seat.blood || 0) - count;
    table.bag.push(...Array.from({ length: count }, () => 'blood'));
    log(table, seat.name + ': 봉인한 피 토큰 ' + count + '개를 주머니에 되돌렸어요.');
  }

  /* 「비용의 합이 n 이상이 될 때까지 버린다」 — 한 장씩 고른다. 한 장도 못 버리면 뒤의 일(급증 · 공포). */
  function dropOptions(table, seat, effect) {
    const cost = (code) => Math.max(0, Number((MKH.data.card(code) || {}).cost) || 0);
    const fits = (code) =>
      cost(code) > 0 &&
      (!effect.type || (MKH.data.card(code) || {}).type_code === effect.type) &&
      (!effect.trait || traitsFit(code, effect.trait.split('|')));
    const hand = Array.from(new Set(effect.noHand ? [] : seat.hand.filter(fits))).map((code) => ({ code, uid: '', worth: cost(code) }));
    const board = effect.board ? seat.play.filter((one) => fits(one.code) && !isPermanent(one.code)) : [];
    return hand.concat(board.map((one) => ({ code: one.code, uid: one.uid, worth: cost(one.code) })));
  }

  /* 12-23: 셈 표에 함께 둔다 — 따로 두었더니 「전투 = 셈 이 장소 장막」인 적 여섯(바퀴벌레 떼 …)의 수치가 0 이었다. */
  Object.assign(COUNT_OF, {
    '내 장소 장막': (table, seat) => (seat.at ? testDifficulty(table, 'investigate', seat.at) : 0),
    '이 장소 장막': (table, seat, item) => (hereOf(table, item) ? testDifficulty(table, 'investigate', hereOf(table, item).uid) : 0),
  });

  function effectCostDrop(table, seat, item, effect) {
    const word = String(effect.count);
    const need = numberOf(table, seat, item, word);
    const options = dropOptions(table, seat, effect);
    if (need <= 0) {
      return;
    }
    if (!options.length) {
      runEffects(table, seat, item, effect.none);
      return;
    }
    log(table, '알림 — 「' + nameOf(item.code) + '」: ' + seat.name + '은(는) 비용의 합이 ' + need + ' 이상이 될 때까지 골라 버려요.');
    askOne(
      table,
      seat,
      item,
      options.map((one) => ({
        text: nameOf(one.code) + ' (' + (one.uid ? '판' : '손') + ' · 비용 ' + one.worth + ')',
        tile: { card: one.code, owner: seat.id },
        effects: [
          { op: 'costDropOne', code: one.code, uid: one.uid },
          Object.assign({}, effect, { count: String(Math.max(0, need - one.worth)), none: [] }),
        ],
      })),
      '버릴 카드가 없어요.',
    );
  }

  /* 「3」이나 「방금 수」처럼 적힌 수. */
  function numberOf(table, seat, item, word) {
    return /^\d+$/.test(word) ? Number(word) : countOf(table, seat, item, word);
  }

  function effectMillWeak(table, seat, item, effect) {
    const count = effect.count === '약점까지' ? seat.deck.findIndex(isWeakness) + 1 : numberOf(table, seat, item, effect.count);
    const codes = seat.deck.splice(0, count);
    codes.forEach((code) => {
      if (isWeakness(code)) {
        seat.hand.push(code);
        revealWeakness(table, seat, code);
        noteDrawn(table, seat, code);
      } else {
        seat.discard.push(code);
      }
    });
    moveLog(table, seat.name + ': 덱 맨 위 ' + codes.length + '장을 버리고 그 가운데 약점은 뽑았어요.', '', { seat });
  }

  function effectLowTest(table, seat, item, effect) {
    const names = { 의지: 'willpower', 지식: 'intellect', 힘: 'combat', 민첩: 'agility' };
    const low = Math.min(...Object.values(names).map((key) => seatStat(seat, key)));
    askOne(
      table,
      seat,
      item,
      Object.keys(names)
        .filter((name) => seatStat(seat, names[name]) === low)
        .map((name) => ({ text: name + ' 판정', effects: MKH.auto.parseEffects('판정 ' + name + ' ' + effect.difficulty) })),
      '판정할 능력이 없어요.',
    );
  }

  Object.assign(CARD_EFFECTS, {
    digFoe: effectDigFoe,
    pileFoe: effectPileFoe,
    eachTest: effectEachTest,
    assetsHere: effectAssetsHere,
    sealBlood: effectSealBlood,
    freeBlood: effectFreeBlood,
    costDrop: effectCostDrop,
    costDropOne: (table, seat, item, effect) => {
      const at = effect.uid ? -1 : seat.hand.indexOf(effect.code);
      if (effect.uid) {
        leaveZone(table, seat, 'play', effect.uid);
      } else if (at >= 0) {
        dropFromHand(table, seat, at);
      }
    },
    millWeak: effectMillWeak,
    lowTest: effectLowTest,
    threatPick: (table, seat, item) =>
      askOne(
        table,
        seat,
        item,
        standingSeats(table).map((one) => ({ text: one.name, tile: { seat: one.id }, effects: [{ op: 'threatPut', to: one.id }] })),
        '놓을 조사자가 없어요.',
      ),
    threatPut: (table, seat, item, effect) => {
      const spot = cardSpot(table, item);
      if (spot) {
        LEAVE_SELF[spot.kind](table, spot);
        table.seats[effect.to].threat.push({ uid: nextUid(table), code: item.code, exhausted: false, tokens: 0 });
        moveLog(table, '「' + nameOf(item.code) + '」을(를) ' + table.seats[effect.to].name + '의 위협 영역에 놓았어요.', item.code);
      }
    },
    advanceNow: (table, seat, item, effect) => advance(table, effect.deck),
    selfClues: (table, seat, item, effect) => {
      const spot = tokenSpot(table, item);
      const count = spot ? spot.card.clues || 0 : 0;
      if (count) {
        spot.card.clues = 0;
        seat.clues += effect.mine ? count : 0;
        log(table, '「' + nameOf(item.code) + '」 위의 단서 ' + count + '개를 ' + (effect.mine ? seat.name + '이(가) 가져왔어요.' : '치웠어요.'));
      }
    },
    selfCluesUp: (table, seat, item, effect) => {
      const spot = tokenSpot(table, item);
      const count = effect.count * (effect.per ? Math.max(1, table.order.length) : 1);
      if (spot) {
        spot.card.clues = (spot.card.clues || 0) + count;
        autoLog(table, '「' + nameOf(item.code) + '」에 단서 ' + count + '개를 놓았어요.');
      }
    },
    clearDoom: (table, seat, item, { keep = [] }) => {
      const kept = boardCards(table, keep).map((card) => [card, card.doom]);
      threadDecks(table).forEach((name) => (table[name].doom = 0));
      clearBoardDoom(table);
      kept.forEach(([card, doom]) => (card.doom = doom));
      autoLog(table, '판의 파멸을 모두 치웠어요.');
    },
    selfTurn: (table, seat, item, effect) => {
      const spot = selfSpot(table, item);
      if (spot) {
        spot.card.exhausted = effect.how === '소진';
      }
    },
    seatFor: () => {},
  });

  function dropFromHand(table, seat, at) {
    const [code] = seat.hand.splice(at, 1);
    discardPileOf(table, seat, code).push(code);
    moveLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 버렸어요.', code, { seat });
  }

  /* ── 장소를 골라(가장 가까운 · 모든 …) 하는 일: 뒤의 일을 하는 동안 이 카드의 장소(item.place)가 그 장소다 ── */
  const PLACE_TESTS = {
    '안 무너진': (table, place) => !place.fallen,
    '이 카드 없는': (table, place, seat, item) => !(place.attach || []).some((one) => nameOf(one.code || one) === nameOf(item.code)),
    '단서 있는': (table, place) => place.clues > 0,
    '단서 없는': (table, place) => !place.clues,
    '조사자 있는': (table, place) => standingSeats(table).some((one) => one.at === place.uid),
    '조사자 없는': (table, place) => !standingSeats(table).some((one) => one.at === place.uid),
    '적 있는': (table, place) => table.enemies.some((enemy) => enemy.at === place.uid),
    '적 없는': (table, place) => !table.enemies.some((enemy) => enemy.at === place.uid),
    공개된: (table, place) => place.revealed,
    덮인: (table, place) => !place.revealed,
    '밀 수 있는': (table, place) => !pinnedPlace(table, place),
    '파멸 없는': (table, place) => !place.doom,
    '파멸 있는': (table, place) => (place.doom || 0) > 0,
    이어진: (table, place, seat, item) => {
      const here = hereOf(table, item) || (seat && placeOf(table, seat.at));
      return Boolean(here) && neighbors(table, here).includes(place);
    },
    '내 장소 빼고': (table, place, seat) => !seat || place.uid !== seat.at,
    '같은 줄 오른쪽': (table, place, seat) => sameRow(table, place, seat) > 0,
    '같은 줄 왼쪽': (table, place, seat) => sameRow(table, place, seat) < 0,
  };

  Object.assign(PLACE_TESTS, {
    '표시 있는': (table, place) => (place.marks || 0) > 0,
    '신기루 남은': (table, place) => {
      const mirage = MKH.auto.mirage(place.code);
      return Boolean(mirage) && mirageShown(table, mirage) < mirage.codes.length;
    },
    '표시 없는': (table, place) => !place.marks,
    '열쇠 있는': (table, place) => (place.keys || []).length > 0,
    범람된: (table, place) => (place.flood || 0) > 0,
    /* 커튼콜 「공포가 있는 장소와 이어진」. */
    '표시 이어진': (table, place) => neighbors(table, place).some((other) => (other.marks || 0) > 0),
    '여기 빼고': (table, place, seat, item) => place !== hereOf(table, item),
    '은폐 있는': (table, place) => minisAt(table, place.uid).length > 0,
    '이어진 곳까지': (table, place, seat, item) => place === baseOf(table, seat, item) || PLACE_TESTS['이어진'](table, place, seat, item),
    '바로 아래': (table, place, seat, item) => gridStep(table, place, seat, item, 1, 0),
    '바로 위': (table, place, seat, item) => gridStep(table, place, seat, item, -1, 0),
    '옆 칸': (table, place, seat, item) => {
      const here = baseOf(table, seat, item);
      return Boolean(here) && Math.abs(place.row - here.row) + Math.abs(place.col - here.col) === 1;
    },
    '같은 열': (table, place, seat, item) => (baseOf(table, seat, item) || {}).col === place.col,
    '같은 줄': (table, place, seat, item) => (baseOf(table, seat, item) || {}).row === place.row,
  });

  Object.assign(PLACE_TESTS, {
    /* 조사자도 적도 없는 곳 — 이 적 자신은 세지 않는다(순찰하는 적이 이미 거기 있으면 머문다). */
    빈: (table, place, seat, item) => PLACE_TESTS['조사자 없는'](table, place) && !enemiesHere(table, place, item).length,
    '덜 범람된': (table, place) => (place.flood || 0) < 2,
    '범람 가능한': (table, place) => canFlood(place),
  });

  /* 이 카드 자신을 뺀, 그 장소의 적들. */
  function enemiesHere(table, place, item) {
    return table.enemies.filter((enemy) => enemy.at === place.uid && enemy.uid !== item.uid);
  }

  /* 그 장소의 자산: 장소에 놓인 것과 거기 선 조사자들의 플레이 영역. */
  function assetsHere(table, place) {
    const laid = (place.attach || []).map((one) => ({ code: one.code || one }));
    const held = standingSeats(table)
      .filter((one) => one.at === place.uid)
      .flatMap((one) => one.play);
    return laid.concat(held).filter((one) => (MKH.data.card(one.code) || {}).type_code === 'asset');
  }

  /* 「[적 특성 Cultist] 있는」의 대괄호 안: 무엇을(종류) 어떻게(특성 X · 카드 번호 · 정예 · 파멸 없음) 세는지. */
  const BRACKET_KINDS = {
    적: enemiesHere,
    /* 12-23 이름 없는 것: 「그 적의 사본이 있는 장소와 이어진」 — 이어진 장소들의 적. */
    곁: (table, place, item) => neighbors(table, place).flatMap((other) => enemiesHere(table, other, item)),
    자산: assetsHere,
    모두: (table, place, item) => enemiesHere(table, place, item).concat(assetsHere(table, place)),
    붙음: (table, place) => (place.attach || []).map((one) => ({ code: one.code || one })),
    카드: (table, place) => [place],
    /* 12-23 전쟁의 사냥개: 「가장 가까운 핵심 거점(놓인 카드) 또는 거점 지역(장소)」 — 장소 자신과 거기 놓인 카드를 함께. */
    곳: (table, place) => [place].concat(BRACKET_KINDS.붙음(table, place)),
    탑승물: (table, place) => (table.vehicles || []).filter((one) => one.at === place.uid),
  };

  function bracketFits(card, what) {
    const [head, rest] = [what.split(' ')[0], what.slice(what.indexOf(' ') + 1)];
    const FITS = {
      '': () => true,
      특성: () => hasTrait(card, rest),
      정예: () => hasTrait(card, 'Elite'),
      파멸: () => !card.doom,
    };
    return FITS[head] ? FITS[head]() : (head === '카드' ? rest : what).split('|').includes(card.code);
  }

  function bracketCount(table, place, item, word) {
    const [, kind, what] = word.match(/^\[(\S+?)(?: ([^\]]+))?\]/);
    return BRACKET_KINDS[kind](table, place, item).filter((card) => bracketFits(card, what || '')).length;
  }

  function placeWordFits(table, place, seat, item, word) {
    if (!word.startsWith('[')) {
      return PLACE_TESTS[word](table, place, seat, item);
    }
    if (/\] (적은|많은)$/.test(word)) {
      return true;
    }
    const count = bracketCount(table, place, item, word);
    return word.endsWith('있는') ? count > 0 : count === 0;
  }

  /* 고르는 기준이 되는 장소: 이 카드의 장소, 없으면 내 장소. */
  function baseOf(table, seat, item) {
    return hereOf(table, item) || (seat && placeOf(table, seat.at));
  }

  function gridStep(table, place, seat, item, down, right) {
    const here = baseOf(table, seat, item);
    return Boolean(here) && place.row === here.row + down && place.col === here.col + right;
  }

  function sameRow(table, place, seat) {
    const here = seat && placeOf(table, seat.at);
    return here && here.row === place.row ? place.col - here.col : 0;
  }

  function placeFits(table, place, seat, item, effect) {
    return (
      (!effect.trait || effect.trait.split('|').some((trait) => hasTrait(place, trait))) &&
      (!effect.notTrait || !effect.notTrait.split('|').some((trait) => hasTrait(place, trait))) &&
      (!effect.codes.length || codeFits(effect.codes, place)) &&
      effect.words.every((word) => placeWordFits(table, place, seat, item, word))
    );
  }

  function nearestPlaces(table, seat, pool, far) {
    const here = seat && placeOf(table, seat.at);
    const map = here ? distancesFrom(table, [here]) : new Map();
    const reach = (place) => (map.has(place.uid) ? map.get(place.uid) : far ? -1 : Infinity);
    const best = (far ? Math.max : Math.min)(...pool.map(reach));
    return pool.filter((place) => reach(place) === best);
  }

  function topPlaces(pool, value, low) {
    const best = (low ? Math.min : Math.max)(...pool.map(value));
    return pool.filter((place) => value(place) === best);
  }

  function cartFacing(table) {
    const cart = (table.vehicles || []).find((one) => one.facing) || (table.vehicles || [])[0];
    const here = cart && placeOf(table, cart.at);
    const [row, col] = FACING_STEPS[(cart && cart.facing) || DEFAULT_FACING];
    return here ? table.places.filter((place) => place.row === here.row + row && place.col === here.col + col) : [];
  }

  /* 원으로 놓인 장소에서 내 장소의 맞은편 · 시계 반대 방향으로 돌아 처음 맞는 곳(공포의 사육제 「across from」 · 「counter-clockwise」). */
  function ringPick(table, seat, pool, back) {
    const round = MKH.auto.ring(table.places);
    const at = round.findIndex((place) => seat && place.uid === seat.at);
    if (at < 0) {
      return [];
    }
    if (!back) {
      return round.length % 2 ? [] : pool.filter((place) => place === round[(at + round.length / 2) % round.length]);
    }
    const walk = round.map((place, step) => round[(at - step + round.length) % round.length]);
    return walk.filter((place) => pool.includes(place)).slice(0, 1);
  }

  const PLACE_PICKS = {
    맞은편: (table, seat, pool) => ringPick(table, seat, pool, false),
    반시계: (table, seat, pool) => ringPick(table, seat, pool, true),
    '조사자 많은': (table, seat, pool) => topPlaces(pool, (place) => standingSeats(table).filter((one) => one.at === place.uid).length),
    '밑 카드 많은': (table, seat, pool) => topPlaces(pool, (place) => (place.under || []).length),
    '단서 많은': (table, seat, pool) => topPlaces(pool, (place) => place.clues || 0),
    '단서 적은': (table, seat, pool) => topPlaces(pool, (place) => place.clues || 0, true),
    '파멸 많은': (table, seat, pool) => topPlaces(pool, (place) => place.doom || 0),
    '장막 높은': (table, seat, pool) => topPlaces(pool, (place) => testDifficulty(table, 'investigate', place.uid)),
    '광차 앞': (table, seat, pool) => cartFacing(table).filter((place) => pool.includes(place)),
    '왼쪽 끝': (table, seat, pool) => topPlaces(pool, (place) => place.col, true),
    '오른쪽 끝': (table, seat, pool) => topPlaces(pool, (place) => place.col),
    '맨 위': (table, seat, pool) => topPlaces(pool, (place) => place.row, true),
    '맨 아래': (table, seat, pool) => topPlaces(pool, (place) => place.row),
    내: (table, seat, pool) => pool.filter((place) => Boolean(seat) && place.uid === seat.at),
    사건: (table, seat, pool) => pool.filter((place) => Boolean(table.event) && place.uid === table.event.place),
    가까운: (table, seat, pool) => nearestPlaces(table, seat, pool, false),
    먼: (table, seat, pool) => nearestPlaces(table, seat, pool, true),
    무작위: (table, seat, pool) => shuffle(pool.slice()).slice(0, 1),
    골라: (table, seat, pool) => pool,
  };

  /* 고르는 말 하나에 맞는 장소들 — 거르고, 「[…] 많은」으로 좁히고, 고르는 법(가까운 · 먼 …)으로 좁힌다. */
  function placesByRule(table, seat, item, rule) {
    const fits = (asksVoid(rule) ? table.places : realPlaces(table)).filter((place) => placeFits(table, place, seat, item, rule));
    const pool = rule.words
      .filter((word) => /\] (많은|적은)$/.test(word))
      .reduce((left, word) => (left.length ? topPlaces(left, (place) => bracketCount(table, place, item, word), word.endsWith('적은')) : left), fits);
    return pool.length && PLACE_PICKS[rule.how] ? PLACE_PICKS[rule.how](table, seat, pool, item) : pool;
  }

  function placesByRules(table, seat, item, rules) {
    return rules.reduce((found, rule) => (found.length ? found : placesByRule(table, seat, item, rule)), []);
  }

  /* 12-23 아치형 통로: 고를 장소의 이름이 같으면 내 자리에서 몇 칸 떨어진 곳인지 덧붙인다. */
  function placeApart(table, seat, place, pool) {
    const word = placeWord(place);
    const twin = pool.some((other) => other !== place && placeWord(other) === word);
    const steps = twin && seat && seat.at ? stepsApart(table, seat.at, place.uid) : -1;
    return steps > 0 ? word + ' (' + steps + '칸 떨어짐)' : word;
  }

  function effectOnPlaces(table, seat, item, effect) {
    const pool = placesByRule(table, seat, item, effect);
    if (!pool.length) {
      runEffects(table, seat, item, effect.none);
      return;
    }
    if (effect.how === '모든') {
      pool.forEach((place) => runEffects(table, seat, Object.assign({}, item, { place: place.uid }), effect.effects));
      return;
    }
    askOne(
      table,
      seat || seatList(table)[0],
      item,
      pool.map((place) => ({
        text: placeApart(table, seat, place, pool),
        tile: { place: place.uid },
        effects: [{ op: 'atPlace', place: place.uid, uid: item.uid || '', shown: item.shown, effects: effect.effects }],
      })),
      '맞는 장소가 없어요.',
    );
  }

  /* 고른 장소에 하는 일. */
  function thatPlace(run) {
    return (table, seat, item, effect) => {
      const place = placeOf(table, item.place);
      if (place) {
        run(table, seat, place, effect, item);
      }
    };
  }

  const THAT_PLACE = {
    공개: (table, place) => place.revealed || toggleReveal(table, place),
    덮기: (table, place) => {
      place.revealed = false;
      place.clues = 0;
    },
    뒤집기: (table, place) => flipPlace(table, place.uid),
  };

  Object.assign(CARD_EFFECTS, {
    onPlaces: effectOnPlaces,
    atPlace: (table, seat, item, effect) =>
      runEffects(table, seat, Object.assign({}, item, { uid: effect.uid, shown: effect.shown, place: effect.place }), effect.effects),
    selfToPlace: thatPlace((table, seat, place, effect, item) => {
      const spot = cardSpot(table, { code: item.code, uid: item.uid, shown: item.shown });
      const kept = spot && spot.card ? { tokens: spot.card.tokens || 0, doom: spot.card.doom || 0 } : {};
      if (spot) {
        LEAVE_SELF[spot.kind](table, spot);
      } else if (seat.discard.includes(item.code)) {
        /* 12-23 은신처: 내면서 붙일 장소를 고르는 이벤트는 고르는 동안 버린 더미에 있다 — 거기서 꺼내 주인을 적어 붙인다. */
        seat.discard.splice(seat.discard.lastIndexOf(item.code), 1);
        kept.owner = seat.id;
      }
      place.attach = (place.attach || []).concat(Object.assign({ code: item.code }, kept));
      moveLog(table, '「' + nameOf(item.code) + '」을(를) 「' + placeWord(place) + '」에 붙였어요.', item.code, { place });
    }),
    goPlace: thatPlace((table, seat, place) => walkSeat(table, seat, place.uid)),
    thatPlace: thatPlace((table, seat, place, effect) => {
      if (THAT_PLACE[effect.how]) {
        THAT_PLACE[effect.how](table, place);
        log(table, '「' + placeWord(place) + '」 — ' + effect.how + '.');
      } else {
        effectPlaceGoes(table, seat, { code: place.code, place: place.uid }, effect);
      }
    }),
    thatClues: thatPlace((table, seat, place, effect) => {
      const by = effect.by * (effect.per ? Math.max(1, table.order.length) : 1);
      place.clues = effect.by ? Math.max(0, (place.clues || 0) + by) : 0;
      autoLog(table, '「' + placeWord(place) + '」 — 단서 ' + place.clues + '개.');
    }),
    thatMarks: thatPlace((table, seat, place, effect) => {
      addMarks(table, seat, place, effect.by * (effect.each ? table.order.length : 1));
    }),
  });

  /* ── 덱 · 손 · 자산 ── */
  function isStoryAsset(code) {
    const card = MKH.data.card(code) || {};
    return Boolean(card.encounter_code) || card.faction_code === 'mythos';
  }

  function effectAssetToDeck(table, seat, item, effect) {
    const pool = assetsOf(seat, { traits: [] }).filter((asset) => !isStoryAsset(asset.code) && !isPermanent(asset.code));
    if (!pool.length) {
      runEffects(table, seat, item, effect.none);
      return;
    }
    askOne(
      table,
      seat,
      item,
      pool.map((asset) => ({
        text: '「' + nameOf(asset.code) + '」',
        tile: { card: asset.code, owner: seat.id },
        effects: [{ op: 'assetToDeckAt', uid: asset.uid, wounds: effect.wounds, mill: effect.mill }],
      })),
      '고를 자산이 없어요.',
    );
  }

  function effectAssetToDeckAt(table, seat, item, effect) {
    const picked = zoneItem(seat, 'play', effect.uid);
    if (picked && !isPermanent(picked.code) && mixBarred(table, seat, [picked.code])) {
      return;
    }
    const asset = liftZoneItem(table, seat, 'play', effect.uid);
    if (!asset) {
      return;
    }
    table.bag.push(...(asset.sealed || []));
    shedAttached(table, asset);
    seat.deck = shuffle(seat.deck.concat(asset.code));
    moveLog(table, seat.name + ': 「' + nameOf(asset.code) + '」을(를) 덱에 섞었어요.', asset.code, { seat });
    if (effect.wounds) {
      seat.damage += asset.damage || 0;
      seat.horror += asset.horror || 0;
    }
    if (effect.mill) {
      const dropped = seat.deck.splice(0, 3);
      seat.discard.push(...dropped);
      moveLog(table, seat.name + ': 덱 맨 위 ' + dropped.length + '장을 버렸어요.', dropped[0] || '', { seat });
      if (dropped.some((code) => nameOf(code) === nameOf(asset.code))) {
        seat.horror += 2;
        autoLog(table, seat.name + ': 섞은 자산이 버려져 공포 2.');
      }
    }
  }

  function effectTwinDrop(table, seat, item, effect) {
    const dropped = seat.deck.splice(0, effect.count);
    const names = new Set(dropped.map(nameOf));
    const twins = seat.hand.filter((code) => names.has(nameOf(code)));
    seat.hand = seat.hand.filter((code) => !twins.includes(code));
    seat.discard.push(...twins, ...dropped.filter((code) => !isWeakness(code)));
    seat.actions = Math.max(0, seat.actions - twins.length);
    seat.deck = shuffle(seat.deck.concat(dropped.filter(isWeakness)));
    log(
      table,
      seat.name +
        ': 덱 맨 위 ' +
        dropped.length +
        '장을 버리고, 손에서 같은 이름 ' +
        twins.length +
        '장을 버려 행동 ' +
        twins.length +
        '을 잃었어요.',
    );
  }

  /* 지금 이 카드에 밤인가(모르면 null). 주요사건 「카드 규칙: 낮밤 장소 특성 X」(동굴 속으로) 동안은 카드가 있는 곳이 그 특성이면 밤, 아니면 낮. */
  function nightFor(table, seat, item) {
    const [split] = MKH.auto.cardRulesLike(table.agenda.codes[table.agenda.at] || '', /^낮밤 장소 특성 (\S+)$/);
    if (split) {
      const here = placeOf(table, (item && item.at) || '') || (item && hereOf(table, item)) || (seat && placeOf(table, seat.at));
      return Boolean(here) && hasTrait(here, split[1]);
    }
    const when = String((table.answers || {}).시점 || '');
    if (when) {
      return when.includes('밤');
    }
    const lit = ['낮', '밤'].find((name) => (counterOf(table, name) || {}).value > 0);
    return lit ? lit === '밤' : null;
  }

  function timeCount(table, seat, item, name) {
    const night = nightFor(table, seat, item);
    return Number(night !== null && night === (name === '밤'));
  }

  /* 펼 때 고른 「시점」(1일 낮 · 2일 밤 …)이 있으면 그대로, 없으면 고르게. */
  function effectByTime(table, seat, item, effect) {
    const night = nightFor(table, seat, item);
    if (night !== null) {
      runEffects(table, seat, item, night ? effect.night : effect.day);
      return;
    }
    askOne(
      table,
      seat,
      item,
      [
        { text: '낮', effects: effect.day },
        { text: '밤', effects: effect.night },
      ],
      '',
    );
  }

  function effectDearDoom(table, seat, item, effect) {
    const cost = (asset) => Number((MKH.data.card(asset.code) || {}).cost) || 0;
    const pool = assetsOf(seat, { traits: [] });
    const best = Math.max(-1, ...pool.map(cost));
    const dear = pool.filter((asset) => cost(asset) === best);
    if (!dear.length) {
      runEffects(table, seat, item, effect.none);
      return;
    }
    askOne(
      table,
      seat,
      item,
      dear.map((asset) => ({
        text: '「' + nameOf(asset.code) + '」',
        tile: { card: asset.code, owner: seat.id },
        effects: [{ op: 'onAsset', owner: seat.id, uid: asset.uid, effects: MKH.auto.parseEffects('고른 자산 파멸 +' + effect.count) }],
      })),
      '',
    );
  }

  const ASSET_WORDS = {
    '이야기 빼고': (table, seat, asset) => !isStoryAsset(asset.code),
    '이 카드 없는': (table, seat, asset, item) => !(asset.attached || []).some((one) => nameOf(one.code) === nameOf(item.code)),
    준비된: (table, seat, asset) => !asset.exhausted,
    '체력 있는': (table, seat, asset) => cardHurtMax(asset, 'damage') > 0,
    '정신력 있는': (table, seat, asset) => cardHurtMax(asset, 'horror') > 0,
  };

  function myAssetPool(table, seat, item, effect) {
    const cost = (asset) => Number((MKH.data.card(asset.code) || {}).cost) || 0;
    const words = effect.words.filter((word) => word !== '비싼');
    const pool = assetsOf(seat, { traits: effect.trait ? effect.trait.split('|') : [] }).filter(
      (asset) =>
        !isPermanent(asset.code) &&
        !isWeakness(asset.code) &&
        (!effect.codes.length || effect.codes.includes(asset.code)) &&
        words.every((word) => ASSET_WORDS[word](table, seat, asset, item)),
    );
    const best = effect.words.includes('비싼') ? Math.max(-1, ...pool.map(cost)) : -1;
    return pool.filter((asset) => best < 0 || cost(asset) === best);
  }

  function effectMyAssetPick(table, seat, item, effect) {
    const options = myAssetPool(table, seat, item, effect);
    if (!options.length) {
      runEffects(table, seat, item, effect.none);
      return;
    }
    askOne(
      table,
      seat,
      item,
      options.map((asset) => ({
        text: '「' + nameOf(asset.code) + '」',
        tile: { card: asset.code, owner: seat.id },
        effects: [{ op: 'onAsset', owner: seat.id, uid: asset.uid, effects: effect.effects }],
      })),
      '고를 자산이 없어요.',
    );
  }

  /* 조우 덱을 그런 카드가 나올 때까지 버리고 뽑는다. */
  function digFits(code, effect) {
    const type = (MKH.data.card(code) || {}).type_code;
    return (
      { 장소: type === 'location', 적: type === 'enemy', 재앙: type === 'treachery' }[effect.what] ||
      (effect.trait && traitsFit(code, effect.trait.split('|'))) ||
      effect.codes.includes(code) ||
      Boolean(effect.or && digFits(code, effect.or))
    );
  }

  function effectDigUntil(table, seat, item, effect) {
    const at = table.enc.deck.findIndex((code) => digFits(code, effect));
    const dropped = table.enc.deck.splice(0, at < 0 ? table.enc.deck.length : at);
    const goesBack = (code) => effect.placesBack && (MKH.data.card(code) || {}).type_code === 'location';
    table.enc.discard.push(...dropped.filter((code) => !goesBack(code)));
    log(table, '조우 덱 맨 위에서 ' + dropped.length + '장을 버렸어요' + (at < 0 ? ' — 맞는 카드가 없었어요.' : '.'));
    if (at >= 0 && effect.draw && seat) {
      drawEncounter(table, seat, true);
    } else if (at >= 0) {
      table.enc.discard.push(table.enc.deck.shift());
    }
    if (dropped.some(goesBack)) {
      table.enc.deck = shuffle(table.enc.deck.concat(dropped.filter(goesBack)));
    }
  }

  function dropCopy(table, place, code) {
    place.attach = (place.attach || []).filter((one) => (one.code || one) !== code);
  }

  function effectDropCopies(table, seat, item) {
    const count = copiesOnBoard(table, [item.code]);
    table.places.forEach((place) => dropCopy(table, place, item.code));
    table.agendaSide = (table.agendaSide || []).filter((one) => one.code !== item.code);
    seatList(table).forEach((one) => (one.threat = one.threat.filter((card) => card.code !== item.code)));
    [threadDecks(table).map((name) => table[name]), table.enemies]
      .flat()
      .filter((one) => (one.attached || []).some((card) => card.code === item.code))
      .forEach((one) => (one.attached = one.attached.filter((card) => card.code !== item.code)));
    table.enc.discard.push(...Array.from({ length: count }, () => item.code));
    moveLog(table, '판의 「' + nameOf(item.code) + '」 ' + count + '장을 모두 버렸어요.', item.code);
  }

  function effectWallAround(table, seat, item, effect) {
    const here = placeOf(table, item.place) || placeOf(table, seat.at);
    const open = here ? neighbors(table, here).filter((place) => !barrierBetween(table, here.uid, place.uid)) : [];
    open.forEach((place) => setBarrier(table, here.uid, place.uid, 1));
    if (!open.length) {
      runEffects(table, seat, item, effect.none);
    }
  }

  function counterOf(table, name) {
    const plain = (text) => String(text).replace(/_/g, ' ');
    return (table.counters || []).find((one) => plain(one.name) === plain(name));
  }

  /* 「그 행동을 할 수 없다」: 탁자에 적어 두고 이동 · 자원 · 뽑기 행동은 막는다. 나머지는 알린다(손으로 하는 길은 남긴다). */
  function effectBanAct(table, seat, item, effect) {
    (effect.all ? standingSeats(table) : [seat]).forEach((one) => {
      one.bans = (one.bans || []).concat(effect.acts.map((act) => ({ act, until: effect.until, code: item.code })));
      log(
        table,
        one.name +
          ': ' +
          (effect.until === '라운드' ? '이번 라운드' : '이번 차례') +
          '에 ' +
          effect.acts.join(' · ') +
          ' 행동을 못 해요(「' +
          nameOf(item.code) +
          '」).',
      );
    });
  }

  /* uid 가 적힌 막기(부상 넷 — groupBans)는 그 카드가 아직 그 조사자 앞에 있을 때만. */
  function banOf(seat, act) {
    const live = (one) => !one.uid || seat.threat.concat(seat.play).some((item) => item.uid === one.uid);
    return ((seat && seat.bans) || [])
      .filter(live)
      .concat(seat ? heldRules(seat) : [])
      .find((one) => one.act === act || one.blocks === act + ' 막기');
  }

  function actBanned(table, seat, act) {
    const ban = autoOn(table) && (banOf(seat, act) || mustBan(table, seat, act) || ruleBan(table, seat, act) || injuryBan(table, seat, act));
    if (ban) {
      log(table, '알림 — ' + seat.name + ': 「' + nameOf(ban.code) + '」 때문에 ' + act + ' 행동을 할 수 없어요.');
    }
    return Boolean(ban);
  }

  function warnBanned(table, seat, label) {
    const ban =
      ((seat && seat.bans) || []).find((one) => label.includes(one.act)) ||
      ['조사', '전투', '회피']
        .filter((act) => label.includes(act))
        .reduce((found, act) => found || mustBan(table, seat, act) || ruleBan(table, seat, act) || injuryBan(table, seat, act), null);
    if (ban) {
      log(
        table,
        '알림 — ' + seat.name + ': 「' + nameOf(ban.code) + '」 때문에 ' + ban.act + ' 행동을 할 수 없어요. 행동으로 연 판정이면 되돌려 주세요.',
      );
    }
  }

  function dropBans(seat, until) {
    if (seat.bans) {
      seat.bans = seat.bans.filter((one) => one.until !== until);
    }
  }

  Object.assign(CARD_EFFECTS, {
    purgeWeak: (table, seat, item, effect) => {
      const top = seat.deck.splice(0, effect.count);
      log(table, seat.name + ': 덱 위 ' + top.length + '장을 게임에서 빼요(약점은 뽑아요).');
      top.filter(isWeakness).forEach((code) => {
        seat.deck.unshift(code);
        drawCard(table, seat, false);
      });
    },
    failNow: (table) => {
      if (table.test) {
        table.test.autoFail = true;
        log(table, table.seats[table.test.seat].name + ': 이 판정은 자동 실패예요.');
      }
    },
    handAll: (table, seat) => CARD_EFFECTS.handClear(table, seat),
    needMyTurn: () => {},
    lowTwoTest: (table, seat, item, effect) => {
      const names = Object.entries({ 의지: 'willpower', 지식: 'intellect', 힘: 'combat', 민첩: 'agility' }).sort(
        (one, two) => seatStat(seat, one[1]) - seatStat(seat, two[1]),
      );
      runEffects(table, seat, item, MKH.auto.parseEffects('판정 ' + names[0][0] + '+' + names[1][0] + ' ' + effect.difficulty));
    },
    pickedClueLess: picked((table, seat, enemy, effect) => (enemy.clues = Math.max(0, (enemy.clues || 0) - effect.count))),
    pickedHunt: picked((table, seat, enemy) => {
      hunterMoves(
        table,
        enemy,
        spotsOfSeats(table).map((place) => place.uid),
      );
      engageIfAlone(table, enemy, null);
    }),
    pickedAside: picked((table, seat, enemy) => moveCard(table, { from: 'enemy', uid: enemy.uid }, 'aside')),
    pickedHere: picked((table, seat, enemy, effect, item) => {
      const here = hereOf(table, item);
      if (here && enemy.at !== here.uid) {
        enemy.at = here.uid;
        log(table, '「' + nameOf(enemy.code) + '」 → 「' + placeWord(here) + '」.');
        engageIfAlone(table, enemy, null);
      }
    }),
    myAssetsTake: (table, seat, item, effect) =>
      assetsOf(seat, { traits: effect.trait ? effect.trait.split('|') : [] })
        .filter((asset) => cardHurtMax(asset, effect.take) > 0)
        .forEach((asset) => hurtAsset(table, seat, asset, { take: effect.take, by: effect.count })),
    dropMany: (table, seat, item, effect) => {
      const count = Math.min(seat.hand.length, numberOf(table, seat, item, effect.count));
      if (count > 0) {
        runEffects(table, seat, item, MKH.auto.parseEffects('손 ' + count + '장 골라 버리기'));
      }
    },
    assetToDeck: effectAssetToDeck,
    assetToDeckAt: effectAssetToDeckAt,
    twinDrop: effectTwinDrop,
    typeDrop: (table, seat, item, effect) => {
      const gone = seat.hand.filter((code) => (MKH.data.card(code) || {}).type_code === effect.type);
      seat.hand = seat.hand.filter((code) => !gone.includes(code));
      gone.forEach((code) => discardPileOf(table, seat, code).push(code));
      moveLog(table, seat.name + ': 손에서 ' + gone.length + '장을 버렸어요.', gone[0] || '', { seat });
    },
    eachRider: (table, seat, item, effect) => {
      const ride = vehicleOf(table, seat);
      (ride ? ride.riders : []).map((id) => table.seats[id]).forEach((one) => one && runEffects(table, one, item, effect.effects));
    },
    byTime: effectByTime,
    dearDoom: effectDearDoom,
    counterBy: (table, seat, item, effect) => {
      const counter = counterOf(table, effect.name) || { name: effect.name, value: 0, manual: true };
      if (!counterOf(table, effect.name)) {
        table.counters = (table.counters || []).concat(counter);
      }
      counter.value += effect.by;
      autoLog(table, '수치 「' + effect.name.replace(/_/g, ' ') + '」 → ' + counter.value + '.');
    },
    mixDiscard: (table) => {
      table.enc.deck = shuffle(table.enc.deck.concat(table.enc.discard.splice(0)));
      log(table, '조우 버린 더미를 조우 덱에 섞었어요.');
    },
    pileDraw: (table, seat, item, effect) => {
      if (!pileCard(table, seat, effect.name, effect.bottom)) {
        log(table, '알림 — 시나리오 더미 「' + effect.name.replace(/_/g, ' ') + '」이(가) 비었어요. 카드대로 해 주세요.');
      }
    },
    banAct: effectBanAct,
    myAssetPick: effectMyAssetPick,
    selfToAsset: (table, seat, item) => {
      const at = table.pickedAsset;
      const asset = at && zoneItem(table.seats[at.owner], 'play', at.uid);
      const spot = cardSpot(table, item);
      if (asset) {
        if (spot) {
          LEAVE_SELF[spot.kind](table, spot);
        }
        asset.attached = (asset.attached || []).concat({ code: item.code, owner: attachOwner(item.code, at.owner) });
        moveLog(table, '「' + nameOf(item.code) + '」을(를) 「' + nameOf(asset.code) + '」에 붙였어요.', item.code, { seat });
      }
    },
    digUntil: effectDigUntil,
    dropCopies: effectDropCopies,
    wallAround: effectWallAround,
    thenTest: (table, seat, item, effect) => {
      queueTest(table, seat, item, effect.effects);
      nextQueuedTest(table);
    },
    bagMany: (table, seat, item, effect) => {
      const count = numberOf(table, seat, item, effect.count);
      Array.from({ length: count }).forEach(() => runEffects(table, seat, item, MKH.auto.parseEffects('주머니 +' + effect.token)));
    },
    handClear: (table, seat) => {
      const gone = seat.hand.filter((code) => !isWeakness(code));
      seat.hand = seat.hand.filter(isWeakness);
      gone.forEach((code) => discardPileOf(table, seat, code).push(code));
      moveLog(table, seat.name + ': 손에서 약점이 아닌 카드 ' + gone.length + '장을 모두 버렸어요.', gone[0] || '', { seat });
    },
    moveRow: (table, seat, item, effect) => {
      const here = placeOf(table, seat.at);
      const next = here && table.places.find((place) => place.col === here.col && place.row === here.row + effect.by);
      if (next) {
        walkSeat(table, seat, next.uid);
      } else {
        log(table, '알림 — 「' + nameOf(item.code) + '」: 바로 ' + (effect.by > 0 ? '아래' : '위') + ' 칸에 장소가 없어요.');
      }
    },
    sumTest: (table, seat, item, effect) => {
      runEffects(table, seat, item, MKH.auto.parseEffects('판정 ' + effect.skill + ' ' + effect.difficulty));
      const more = effect.others.reduce((sum, skill) => sum + seatStat(seat, skill), 0);
      table.test.mod += more;
      log(table, seat.name + ': 여러 능력을 더해 판정해요(보정 +' + more + ').');
    },
    hauntThat: (table, seat, item) => hauntsAt(table, seat, hereOf(table, item) || placeOf(table, seat.at)),
    decideTimes: (table, seat, item, effect) => {
      const left = numberOf(table, seat, item, effect.count);
      if (left > 0) {
        pushDecide(table, seat, item, { options: effect.options, left, again: true });
        log(table, '알림 — 「' + nameOf(item.code) + '」: ' + seat.name + '이(가) ' + left + '번 골라요. 판 위 띠의 「결정」.');
      }
    },
  });

  /* 뒤의 일을 받을 조사자: 대표 조사자 · 이 적(이 장소)에서 가장 가까운 조사자(여럿이면 먼저 앉은 사람으로 정하고 알린다). */
  SEAT_SWITCHES.seatFor = (table, seat, item, effect) => {
    if (effect.who === '대표') {
      return standingSeats(table)[0];
    }
    if (effect.who === '운전자인') {
      const ride = vehicleOf(table, seat);
      return ride && table.seats[ride.driver || ride.riders[0]];
    }
    if (effect.who === '교전한') {
      const foe = selfHost(table, item);
      return foe && table.seats[foe.engaged];
    }
    if (effect.who.endsWith('많은')) {
      return richestSeat(table, item, effect.who.split(' ')[0]);
    }
    const here = hereOf(table, item);
    const far = here ? distancesFrom(table, [here]) : new Map();
    const reach = (one) => (far.has(one.at) ? far.get(one.at) : Infinity);
    const best = Math.min(...standingSeats(table).map(reach));
    const near = standingSeats(table).filter((one) => reach(one) === best);
    if (near.length > 1) {
      log(
        table,
        '알림 — 「' + nameOf(item.code) + '」: 가장 가까운 조사자가 여럿이라 ' + near[0].name + '(으)로 했어요. 다르게 하려면 되돌리고 손으로.',
      );
    }
    return near[0];
  };

  /* ── 사건 · 이 카드를 묻는 조건 ── */
  const eventOf = (table) => table.event || {};
  const eventCodes = (table) => eventOf(table).codes || [];
  const CARD_TYPES = { 자산: 'asset', 이벤트: 'event', 능력: 'skill', 재앙: 'treachery', 적: 'enemy' };

  /* 「라운드 1회」: 그 카드의 표시를 적어 두고, 이미 있으면 안 맞는다. 라운드 · 단계 · 차례가 바뀌면 표시가 달라져 저절로 풀린다. */
  const ONCE_STAMPS = {
    게임: () => 'g',
    캠페인: () => 'c',
    장: (table) => 'k' + (table.act.codes[table.act.at] || ''),
    깊이: (table) => 'd' + (((table.counters || []).find((counter) => counter.name === '깊이') || {}).value || 0),
    라운드: (table) => 'r' + table.round,
    단계: (table) => 'r' + table.round + 'p' + table.phase,
    차례: (table) => 'r' + table.round + 't' + (table.active || ''),
  };

  function onceInTest(test, key) {
    if (!test || (test.once || []).includes(key)) {
      return false;
    }
    test.once = (test.once || []).concat(key);
    return true;
  }

  /* 한도를 세는 단위: 보통은 카드 한 장에 모두 합쳐. 「조사자마다」는 사람마다, 「장소마다」는 그 일이 생긴 장소마다(떠난 뒤라면 떠난 장소). */
  function onceKey(table, seat, cond, item) {
    const event = table.event || {};
    const spot = event.what === '떠남' ? event.from : seat && seat.at;
    return [item.code, cond.group ? '모두' : item.uid || item.place || item.host || '']
      .concat(cond.perSeat && seat ? seat.id : [])
      .concat(cond.perPlace && spot ? spot : [])
      .concat(cond.tag || [])
      .join('/');
  }

  function onceIn(table, seat, cond, item) {
    const key = onceKey(table, seat, cond, item);
    if (cond.span === '캠페인') {
      return onceInCampaign(table, key, cond.peek);
    }
    if (cond.span === '판정') {
      return onceInTest(table.test, key);
    }
    const stamp = ONCE_STAMPS[cond.span](table);
    const used = table.onceUsed || {};
    if (used[key] === stamp) {
      return false;
    }
    if (!cond.peek) {
      table.onceUsed = Object.assign({}, used, { [key]: stamp });
    }
    return true;
  }

  function onceInCampaign(table, key, peek) {
    if ((table.campaignUsed || []).includes(key)) {
      return false;
    }
    if (!peek) {
      table.campaignUsed = (table.campaignUsed || []).concat(key);
    }
    return true;
  }

  const SELF_FOE_IS = {
    준비됨: (enemy) => !enemy.exhausted,
    소진됨: (enemy) => enemy.exhausted,
    교전함: (enemy) => Boolean(enemy.engaged),
    '교전 안 함': (enemy) => !enemy.engaged,
    '나와 교전': (enemy, seat) => Boolean(seat) && enemy.engaged === seat.id,
  };
  const SELF_COUNTS = { 단서: 'clues', 자원: 'tokens', 파멸: 'doom', 피해: 'damage', 공포: 'horror' };

  function selfCountOf(table, item, what) {
    const spot = tokenSpot(table, item) || { card: item };
    const card = spot.card;
    const marks = what === '자원' && spot.kind === 'place' ? card.marks || 0 : 0;
    return (card[SELF_COUNTS[what]] || 0) + (what === '자원' ? card.res || 0 : 0) + marks;
  }

  function movedSide(table) {
    const [from, to] = [placeOf(table, eventOf(table).from), placeOf(table, eventOf(table).to)];
    if (!from || !to) {
      return '';
    }
    const rows = Math.sign(from.row - to.row);
    return rows ? (rows < 0 ? '위' : '아래') : from.col < to.col ? '왼쪽' : '오른쪽';
  }

  const nowTest = (table) => table.test || eventOf(table).test || table.lastTest || {};

  NEEDS.needMyTurn = (table, card, effect, seat) => table.active === seat.id && !seat.done;
  NEED_WORDS.needMyTurn = '내 차례에만 써요';

  function floodFits(level, flood) {
    return { 범람됨: flood > 0, '일부 범람': flood === 1, '완전 범람': flood >= 2 }[level];
  }

  /* 판정이 얼마나 갈렸나(이겼으면 넘긴 수, 졌으면 모자란 수): 일어난 일에 적힌 것 → 지금 닫는 판정 → 뒤의 일에 적어 둔 것 → 강제 동안 적어 둔 것. */
  function gapNow(table, item) {
    const told = eventOf(table).margin;
    if (told !== undefined) {
      return Math.abs(told);
    }
    if (table.test && testResult(table)) {
      return testResult(table).success ? testMargin(table, testResult(table)) : shortfall(table);
    }
    return Math.abs((item || {}).margin !== undefined ? item.margin : table.lastMargin || 0);
  }

  Object.assign(IF_CHECKS, {
    onceIn,
    onceCommitter: (table, seat, cond, item) => {
      const key = seat && freshCommitter(table, seat, item);
      if (key) {
        eachUsed(table, key);
      }
      return Boolean(key);
    },
    parleyTest: (table) => Boolean(nowTest(table).parley),
    didTurn: (table, seat, cond) => Boolean(seat) && cond.what.some((what) => (seat.did || []).includes(what)),
    eventCount: (table, seat, cond) => (eventOf(table).count || 0) >= cond.count,
    eventCard: (table, seat, cond) =>
      eventCodes(table).some((code) =>
        cond.type.startsWith('약점') ? isWeakness(code) === (cond.type === '약점') : (MKH.data.card(code) || {}).type_code === CARD_TYPES[cond.type],
      ),
    eventCardTrait: (table, seat, cond) => eventCodes(table).some((code) => traitsFit(code, cond.traits)),
    foeTrait: (table, seat, cond) => traitsFit(eventFoeCode(table), cond.traits),
    foeCode: (table, seat, cond) => cond.codes.includes(eventFoeCode(table)),
    foeWeak: (table) => isWeakness(eventFoeCode(table)),
    selfFoe: (table, seat, cond, item) => Boolean(selfHost(table, item)) && SELF_FOE_IS[cond.how](selfHost(table, item), seat),
    selfHurtAt: (table, seat, cond, item) =>
      Boolean(selfHost(table, item)) && selfHost(table, item).damage >= cond.count * (cond.per ? Math.max(1, table.order.length) : 1),
    cardHereWho: (table, seat, cond, item) => {
      const here = hereOf(table, item);
      const pool = cond.who === '적' ? table.enemies : standingSeats(table);
      return Boolean(here) && pool.some((one) => one.at === here.uid);
    },
    cardHereTrait: (table, seat, cond, item) => Boolean(hereOf(table, item)) && hasTrait(hereOf(table, item), cond.trait),
    cardHereClues: (table, seat, cond, item) => Boolean((hereOf(table, item) || {}).clues),
    cardHereFlood: (table, seat, cond, item) => floodFits(cond.level, (hereOf(table, item) || {}).flood || 0),
    foeWears: (table, seat, cond, item) => ((selfHost(table, item) || {}).attached || []).some((one) => cond.codes.includes(one.code)),
    countAbove: (table, seat, cond, item) => (countOf(table, seat, item, cond.word) || 0) > cond.count,
    cardHereWears: (table, seat, cond, item) => ((hereOf(table, item) || {}).attach || []).some((one) => cond.codes.includes(one.code || one)),
    cardHereCode: (table, seat, cond, item) => Boolean(hereOf(table, item)) && cond.codes.includes(hereOf(table, item).code),
    selfTokenAt: (table, seat, cond, item) => {
      const need = cond.count * (cond.per ? Math.max(1, table.order.length) : 1) + cond.more;
      const has = selfCountOf(table, item, cond.what);
      return cond.want ? has >= need : has > need;
    },
    poisoned: (table, seat) => Boolean(seat) && seat.threat.some((one) => hasTraitCode(one.code, 'Poison')),
    testSkill: (table, seat, cond) => cond.skills.includes(nowTest(table).skill),
    testOnSelf: (table, seat, cond, item) => {
      const spot = selfSpot(table, item);
      const uid = spot && (spot.kind === 'attached' ? spot.place.uid : spot.card.uid);
      return Boolean(uid) && nowTest(table).target === uid;
    },
    testCardTrait: (table, seat, cond) => Boolean(nowTest(table).source) && traitsFit(nowTest(table).source, cond.traits),
    marginAt: (table, seat, cond, item) => {
      const margin = gapNow(table, item);
      return cond.below ? margin <= cond.count : margin >= cond.count;
    },
    testTokens: (table, seat, cond) =>
      (eventOf(table).tokens || (table.test ? table.drawn : (table.lastTest || {}).tokens) || []).some((token) => tokenIn(cond.tokens, token)),
    onBoard: (table, seat, cond) =>
      table.places.concat(table.enemies, zoneItems(table), table.agendaSide || []).some((one) => cond.codes.includes(one.code)) ||
      threadsNow(table).some((code) => cond.codes.includes(code)) ||
      table.places.some((place) => (place.attach || []).some((one) => cond.codes.includes(one.code || one))),
    inVictory: (table, seat, cond) => table.victory.some((code) => cond.codes.includes(code)),
    inAside: (table, seat, cond) => table.aside.some((code) => cond.codes.includes(code)),
    actStage: (table, seat, cond) => cond.stages.includes((MKH.data.card(table.act.codes[table.act.at]) || {}).stage),
    phaseIs: (table, seat, cond) => PHASES[table.phase] === cond.phase,
    deckOut: (table, seat) => Boolean(seat) && !seat.deck.length,
    meHere: (table, seat, cond, item) => Boolean(seat && hereOf(table, item)) && seat.at === hereOf(table, item).uid,
    headcount: (table, seat, cond) => {
      const count = table.order.length;
      return cond.how === '이상' ? count >= cond.count : cond.how === '이하' ? count <= cond.count : count === cond.count;
    },
    movedFrom: (table, seat, cond) => (cond.side === '옆' ? ['왼쪽', '오른쪽'].includes(movedSide(table)) : movedSide(table) === cond.side),
    movedFromTrait: (table, seat, cond) => Boolean(placeOf(table, eventOf(table).from)) && hasTrait(placeOf(table, eventOf(table).from), cond.trait),
    movedFromCode: (table, seat, cond) => cond.codes.includes((placeOf(table, eventOf(table).from) || {}).code),
    traitFoeHere: (table, seat, cond, item) => {
      const here = hereOf(table, item);
      return Boolean(here) && table.enemies.some((enemy) => enemy.at === here.uid && hasTraitCode(enemy.code, cond.trait));
    },
    bloodAt: (table, seat, cond) => (seat.blood || 0) >= cond.count,
    traitDoom: (table, seat, cond) => table.enemies.some((enemy) => enemy.doom && traitsFit(enemy.code, cond.trait.split('|'))),
    traitFoeClue: (table, seat, cond) =>
      table.enemies.some((enemy) => traitsFit(enemy.code, cond.trait.split('|')) && (placeOf(table, enemy.at) || {}).clues > 0),
    canFloodHere: (table, seat, cond, item) => Boolean(hereOf(table, item)) && canFlood(hereOf(table, item)),
    myFlood: (table, seat) => Boolean(seat) && ((placeOf(table, seat.at) || {}).flood || 0) > 0,
    keyHere: (table, seat) => Boolean(seat) && ((placeOf(table, seat.at) || {}).keys || []).length > 0,
    pickedHurt: (table) => Boolean(targetEnemy(table)) && targetEnemy(table).damage > 0,
    pickedReady: (table) => Boolean(targetEnemy(table)) && !targetEnemy(table).exhausted,
    pickedHere: (table, seat) => Boolean(seat && targetEnemy(table)) && targetEnemy(table).at === seat.at,
    pickedEngaged: (table, seat, cond) =>
      Boolean(targetEnemy(table)) && (cond.me ? targetEnemy(table).engaged === seat.id : Boolean(targetEnemy(table).engaged)),
    pickedAt: (table, seat, cond) => Boolean(targetEnemy(table)) && cond.codes.includes((placeOf(table, targetEnemy(table).at) || {}).code),
    pursuitHas: (table, seat, cond) => (table.pursuit || []).some((enemy) => hasTraitCode(enemy.code, cond.trait)),
    threatHas: (table, seat, cond) => Boolean(seat) && seat.threat.some((one) => cond.codes.includes(one.code)),
    deckHas: (table, seat, cond) => Boolean(seat) && seat.deck.some((code) => cond.codes.includes(code)),
    myKey: (table, seat, cond) => Boolean(seat) && (seat.keys || []).includes(cond.key),
    seatNearFoe: (table, seat, cond) => standingSeats(table).some((one) => nearFoeWord(table, one, cond.word)),
    counterAt: (table, seat, cond) => (counterOf(table, cond.name) || { value: 0 }).value >= cond.count,
    placeIs: (table, seat, cond) => table.places.some((place) => (cond.trait ? hasTrait(place, cond.trait) : cond.codes.includes(place.code))),
    pileHasFoe: (table, seat, cond) => table.enc.discard.some((code) => isFoeCode(code, cond.trait)),
    levelIs: (table, seat, cond) => (DIFFICULTIES.find(([key]) => key === table.difficulty) || [])[1] === cond.level,
    myAsset: (table, seat, cond) => Boolean(seat) && seat.play.some((one) => hasTraitCode(one.code, cond.trait)),
  });

  /* 사건의 적 카드(쓰러진 뒤라 판에 없을 수 있다). */
  function eventFoeCode(table) {
    const enemy = targetEnemy(table);
    return enemy ? enemy.code : eventOf(table).foe || '';
  }

  /* 그 특성(카드 번호)의 적과 같은 장소인 조사자. */
  function nearFoeWord(table, seat, word) {
    const words = word.split('|');
    return table.enemies.some((enemy) => enemy.at && enemy.at === seat.at && (words.includes(enemy.code) || traitsFit(enemy.code, words)));
  }

  /* 셈: 「방금 수」 = 받은 피해 · 뽑은 장수처럼 그 사건의 수. */
  Object.assign(COUNT_OF, {
    '방금 수': (table) => eventOf(table).count || 0,
    '방금 비용': (table) => Math.max(0, Number((MKH.data.card(eventCodes(table)[0]) || {}).cost) || 0),
    '이 카드 단서': (table, seat, item) => selfCountOf(table, item, '단서'),
    '이 카드 피해': (table, seat, item) => selfCountOf(table, item, '피해'),
    '봉인한 피': (table, seat) => seat.blood || 0,
    '소진된 자산': (table, seat) => seat.play.filter((one) => one.exhausted).length,
  });

  TAILED_COUNTS.push(
    [
      /^(.+) 최대 (\d+)$/,
      (table, seat, found, item) => {
        const count = countOf(table, seat, item, found[1]);
        return count === null ? null : Math.min(count, Number(found[2]));
      },
    ],
    [
      /^(.+) (\d+)마다$/,
      (table, seat, found, item) => {
        const count = countOf(table, seat, item, found[1]);
        return count === null ? null : Math.floor(count / Number(found[2]));
      },
    ],
    [/^수치 (낮|밤)$/, (table, seat, found, item) => timeCount(table, seat, item, found[1])],
    [/^수치 (\S+)$/, (table, seat, found) => (counterOf(table, found[1]) ? counterOf(table, found[1]).value : 0)],
    [/^특성 적 (\S+)$/, (table, seat, found) => table.enemies.filter((enemy) => traitsFit(enemy.code, found[1].split('|'))).length],
    [/^특성 장소 (\S+)$/, (table, seat, found) => table.places.filter((place) => hasTrait(place, found[1])).length],
    [/^이름 적 (\S+)$/, (table, seat, found) => table.enemies.filter((enemy) => found[1].split('|').includes(enemy.code)).length],
    [/^더미 (\S+)$/, (table, seat, found) => ((table.piles || []).find((pile) => pile.name === found[1]) || { codes: [] }).codes.length],
    [/^승점 더미 특성 (\S+)$/, (table, seat, found) => table.victory.filter((code) => traitsFit(code, found[1].split('|'))).length],
    [/^판의 카드 (\S+)$/, (table, seat, found) => copiesOnBoard(table, found[1].split('|'))],
  );

  TAILED_COUNTS.push(
    [/^손 카드 (\S+)$/, (table, seat, found) => seat.hand.filter((code) => found[1].split('|').includes(code)).length],
    [/^모자란 자원 (\d+)$/, (table, seat, found) => Math.max(0, Number(found[1]) - seat.resources)],
    [/^단서 (\d+) 이상 조사자$/, (table, seat, found) => standingSeats(table).filter((one) => one.clues >= Number(found[1])).length],
    [/^위협 (\S+)$/, (table, seat, found) => seat.threat.filter((one) => found[1].split('|').includes(one.code)).length],
    [
      /^이름 적 파멸 (\S+)$/,
      (table, seat, found) => allDoomOn(table, found[1]) || foeDoom(table, (enemy) => found[1].split('|').includes(enemy.code)),
    ],
    [/^특성 적 파멸 (\S+)$/, (table, seat, found) => foeDoom(table, (enemy) => traitsFit(enemy.code, found[1].split('|')))],
    [
      /^내 장소 붙은 특성 (\S+)$/,
      (table, seat, found) => ((placeOf(table, seat.at) || {}).attach || []).filter((one) => hasTraitCode(one.code || one, found[1])).length,
    ],
  );

  function foeDoom(table, fits) {
    return table.enemies.filter(fits).reduce((sum, enemy) => sum + (enemy.doom || 0), 0);
  }

  /* 판에 나와 있는 그 카드의 장수(영역 · 장소에 붙은 것 · 장에 붙은 것 · 주요사건 옆 · 적). */
  function copiesOnBoard(table, codes) {
    const has = (one) => codes.includes(one.code || one);
    return [zoneItems(table), table.enemies, table.agendaSide || []]
      .concat(
        table.places.map((place) => place.attach || []),
        table.enemies.map((enemy) => enemy.attached || []),
        threadDecks(table).map((name) => table[name].attached || []),
      )
      .reduce((sum, list) => sum + list.filter(has).length, 0);
  }

  Object.assign(COUNT_OF, {
    '위협 장수': (table, seat) => seat.threat.length,
    '고른 적 단서 파멸': (table) => (targetEnemy(table) ? (targetEnemy(table).clues || 0) + (targetEnemy(table).doom || 0) : 0),
    '내 장소 조사자': (table, seat) => standingSeats(table).filter((one) => one.at === seat.at).length,
    '인원 두 배': (table) => 2 * Math.max(1, table.order.length),
    '고른 자산 비용': (table) => {
      const at = table.pickedAsset;
      const asset = at && zoneItem(table.seats[at.owner], 'play', at.uid);
      return Math.max(0, Number(((asset && MKH.data.card(asset.code)) || {}).cost) || 0);
    },
    '고른 적 전투': (table) => (targetEnemy(table) ? enemyValue(table, targetEnemy(table), 'fight') : 0),
    '고른 적 회피': (table) => (targetEnemy(table) ? enemyValue(table, targetEnemy(table), 'evade') : 0),
    '방금 버린 비용': (table, seat) => Math.max(0, Number((MKH.data.card(seat.lastDropped) || {}).cost) || 0),
    '이 장소 파멸': (table, seat, item) => (hereOf(table, item) || {}).doom || 0,
    '내 장소 파멸': (table, seat) => (placeOf(table, seat.at) || {}).doom || 0,
    '이 장소 단서': (table, seat, item) => (hereOf(table, item) || {}).clues || 0,
    '이 장소 표시': (table, seat, item) => (hereOf(table, item) || {}).marks || 0,
    '내 장소 표시': (table, seat) => (placeOf(table, seat.at) || {}).marks || 0,
    '모자란 만큼': (table) => (eventOf(table).test ? eventOf(table).count : (table.lastTest || {}).short || 0),
    '남은 행동': (table, seat) => seat.actions || 0,
    '내 열쇠': (table, seat) => (seat.keys || []).length,
    경보: (table, seat) => seat.alarm || 0,
    '이 카드 자원': (table, seat, item) => selfCountOf(table, item, '자원'),
    '이 카드 파멸 수': (table, seat, item) => selfCountOf(table, item, '파멸'),
    '주요사건 단계': (table) => (MKH.data.card(table.agenda.codes[table.agenda.at]) || {}).stage || 1,
    '주요목적 단계': (table) => (MKH.data.card(table.act.codes[table.act.at]) || {}).stage || 1,
    '마지막 토큰': (table) => (eventOf(table).tokens || []).length,
  });

  /* 조건 하나를 본다(이 카드까지 — 「이 적 …」 · 「여기 …」). */
  function condMet(table, seat, cond, item) {
    const check = cond && IF_CHECKS[cond.kind];
    return Boolean(check) && Boolean(check(table, seat, cond, item)) === cond.want;
  }

