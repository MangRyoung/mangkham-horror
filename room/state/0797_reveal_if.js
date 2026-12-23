  /* ── 조각 0797_reveal_if.js — 「만약 …」 조건 폭로 · 판에서 센 난이도 · 이름 · 특성 적을 부르는 폭로 ── */
  /* 12-19 망령 「남은 추가 작업 계속 진행」: 폭로 줄이 하나도 없던 재앙 가운데 「If …, A. Otherwise, B.」 꼴(약 60장 — 그림자 · 습격 · 끔찍한 자장가 …).
     조건(js/auto.js IF_CONDS)이 맞는지 여기서 보고, 맞으면 앞 일들 · 아니면 뒤 일들을 한다(runEffects — 일은 다른 폭로와 같은 표).
     「확실할 때만」(12-09 23:52): 가장 가까운 적이 같은 거리에 여럿이면 탁자가 고르지 않고 알린다. */
  const IF_CHECKS = {
    traitEnemy: (table, seat, cond) => table.enemies.some((enemy) => hasTraitCode(enemy.code, cond.trait)),
    freeTraitEnemy: (table, seat, cond) => table.enemies.some((enemy) => !table.seats[enemy.engaged] && hasTraitCode(enemy.code, cond.trait)),
    enemy: (table) => table.enemies.length > 0,
    namedEnemy: (table, seat, cond) => table.enemies.some((enemy) => codeFits(cond.codes, enemy)),
    placeClues: (table, seat) => ((placeOf(table, seat.at) || {}).clues || 0) > 0,
    clues: (table, seat) => seat.clues > 0,
    hereTrait: (table, seat, cond) => Boolean(placeOf(table, seat.at)) && hasTrait(placeOf(table, seat.at), cond.trait),
    traitPlace: (table, seat, cond) => table.places.some((place) => hasTrait(place, cond.trait)),
    horrorAtLeast: (table, seat, cond) => seat.horror >= cond.count,
    noSanity: (table, seat) => seat.horror >= seatStat(seat, 'sanity'),
    lowEither: (table, seat, cond) => seatStat(seat, 'health') - seat.damage <= cond.count || seatStat(seat, 'sanity') - seat.horror <= cond.count,
    hand: (table, seat) => seat.hand.length > 0,
    handCard: (table, seat, cond) => seat.hand.some((code) => cond.codes.includes(code)),
    resources: (table, seat) => seat.resources > 0,
    doomInPlay: (table) => totalDoom(table) > 0,
    floodSeats: (table) => standingSeats(table).some((one) => ((placeOf(table, one.at) || {}).flood || 0) > 0),
    riding: (table, seat) => Boolean(vehicleOf(table, seat)),
    noDoomEnemy: (table, seat, cond) => doomlessEnemies(table, { noDoom: true, notElite: cond.notElite }).length > 0,
    hereTraitEnemy: (table, seat, cond) => table.enemies.some((enemy) => enemy.at && enemy.at === seat.at && hasTraitCode(enemy.code, cond.trait)),
    floodable: (table) => table.places.some(canFlood),
    agendaStage: (table, seat, cond) => cond.stages.includes((MKH.data.card(table.agenda.codes[table.agenda.at]) || {}).stage),
  };

  /* 12-22 망령 「남긴것 자동화 해」: 조사자 카드의 「만약 …」. */
  Object.assign(IF_CHECKS, {
    testKind: (table, seat, cond) => (table.test || eventOf(table).test || {}).kind === cond.test,
    drawnToken: (table, seat, cond) => lastTokens(table).some((token) => tokenIn(cond.tokens, token)),
    /* 쓰러진 적은 판에 없으니 그 일(「적 쓰러짐 뒤」)의 카드 번호로 본다. */
    pickedElite: (table) => {
      const foe = targetEnemy(table) || (eventOf(table).foe && { code: eventOf(table).foe });
      return Boolean(foe) && isElite(foe);
    },
    pickedDoom: (table) => ((targetEnemy(table) || {}).doom || 0) > 0,
    myClass: (table, seat, cond) => myClasses(seat).has(cond.faction),
    freeOfEnemies: (table, seat) => !table.enemies.some((enemy) => enemy.engaged === seat.id),
    clearHere: (table, seat) => !table.enemies.some((enemy) => enemy.at === seat.at),
    hasRiders: (table, seat, cond, item) => seat.play.some((asset) => asset.rides && asset.rides === item.uid),
    hasTucked: (table, seat, cond, item) => ((zoneItem(seat, 'play', item.uid) || {}).attached || []).length > 0,
    noTokens: (table, seat, cond, item) => !(zoneItem(seat, 'play', item.uid) || {}).tokens,
    tokensAtMax: (table, seat, cond, item) => ((zoneItem(seat, 'play', item.uid) || {}).tokens || 0) >= seatStat(seat, cond.stat),
  });

  function effectIfThen(table, seat, item, effect) {
    const check = IF_CHECKS[effect.cond.kind];
    /* 조사자가 없는 때(단계 끝 · 적 단계 시작의 판 위 카드)는 대표 조사자로 조건을 본다. */
    const who = seat || standingSeats(table)[0];
    if (!check || !who) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 조건 「' + effect.cond.text + '」을(를) 탁자가 못 봐요. 카드 글대로 손으로 해 주세요.');
      return;
    }
    const yes = check(table, who, effect.cond, item) === effect.cond.want;
    /* 뒷면이 조사자마다 여러 조건을 훑을 때(독기가 손짓하다) 할 일이 없는 「아니에요」까지 적으면 기록이 길어진다. */
    const quiet = !yes && !effect.otherwise.length && ['act', 'agenda'].includes((MKH.data.card(item.code) || {}).type_code);
    if (!quiet) {
      autoLog(table, '「' + nameOf(item.code) + '」 — ' + stepLine(effect.cond.text) + (yes ? ' — 맞아요.' : ' — 아니에요.'));
    }
    runEffects(table, seat, item, yes ? effect.then : effect.otherwise);
  }

  /* 폭로 줄에 판정이 있나(「만약」의 갈래 안까지) — 다른 판정이 열려 있으면 폭로를 미룬다(revealShown). */
  function hasTestEffect(effects) {
    return effects.some(
      (effect) => effect.op === 'test' || effect.op === 'lowTest' || (effect.op === 'ifThen' && hasTestEffect(effect.then.concat(effect.otherwise))),
    );
  }

  /* 「판정 … X = <셈>」: 판에서 센 난이도. 셀 수 없으면(대상 적이 같은 거리에 여럿이고 값이 다르면) null — 판정 띠에서 손으로. */
  const DIFFICULTY_CHECKS = {
    word: (table, seat, count, item) => countOf(table, seat, item, count.word),
    doom: (table) => totalDoom(table),
    places: (table, seat, count) => {
      const found = table.places.filter((place) => hasTrait(place, count.trait)).length;
      return count.max ? Math.min(count.max, found) : found;
    },
    topEnemy: (table, seat, count) => {
      const pool = table.enemies.filter((enemy) => hasTraitCode(enemy.code, count.trait));
      return pool.length ? Math.max(...pool.map((enemy) => enemyValue(table, enemy, count.stat))) : null;
    },
    nearEnemy: (table, seat, count) => {
      const pool = table.enemies.filter((enemy) => hasTraitCode(enemy.code, count.trait));
      const values = new Set(nearestEnemies(table, seat, pool).map((enemy) => enemyValue(table, enemy, count.stat)));
      return values.size === 1 ? Array.from(values)[0] : null;
    },
  };

  /* 12-19 「X 는 내 장소의 장막값 · 경보 · 손 장수 · 공포 · 주요목적 단계 + 1」(거대한 석조 건축물 · 숨어야 한다 · 기묘한 환영 …). */
  Object.assign(DIFFICULTY_CHECKS, {
    shroud: (table, seat, count) => {
      const place = placeOf(table, seat.at);
      return place ? (count.printed ? (MKH.data.card(place.code) || {}).shroud || 0 : testDifficulty(table, 'investigate', place.uid)) : null;
    },
    alarm: (table, seat) => seat.alarm || 0,
    hand: (table, seat) => seat.hand.length,
    horror: (table, seat) => seat.horror,
    actStage: (table) => ((MKH.data.card(table.act.codes[table.act.at]) || {}).stage || 0) + 1,
    vengeance: (table) => table.victory.reduce((sum, code) => sum + vengeanceOf(table, code), 1),
  });

  function enemyValue(table, enemy, stat, seat) {
    return foePrinted(table, enemy, stat, seat) + enemyBonus(table, enemy, seat)[stat];
  }

  function countedDifficulty(table, seat, count, item) {
    return DIFFICULTY_CHECKS[count.kind] ? DIFFICULTY_CHECKS[count.kind](table, seat, count, item) : null;
  }

  /* 「급증」: 이 카드를 버리고 한 장 더(조건 폭로의 「THIS gains surge」). */
  function effectSurgeNow(table, seat, item) {
    if (item.shown !== undefined) {
      dismissShown(table, item.shown);
    }
    surgeFor(table, seat, item, '조건대로');
  }

  /* 가장 가까운 그 특성 적 하나(같은 거리에 여럿이면 고르게 하고 null). */
  /* 12-20 요제프의 침실 「라운드 끝에 … 가장 가까운 은빛 황혼회 적에 파멸」: 조사자가 없는 판의 강제(장소)면 그 장소에서 센다. */
  function nearestTraitEnemy(table, seat, item, effect) {
    const { trait } = effect;
    const pool = table.enemies.filter((enemy) => enemy.at && hasTraitCode(enemy.code, trait));
    const from = seat && seat.at ? seat : item.place ? { at: item.place } : seat;
    const near = pool.length ? nearestEnemies(table, from, pool) : [];
    if (!near.length) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: ' + MKH.data.traitName(trait) + ' 적이 판에 없어요.');
    }
    return oneFoe(table, seat, item, effect, near);
  }

  function effectNearTraitDoom(table, seat, item, effect) {
    const enemy = nearestTraitEnemy(table, seat, item, effect);
    if (enemy) {
      enemy.doom = Math.max(0, (enemy.doom || 0) + effect.by);
      autoLog(table, '「' + nameOf(enemy.code) + '」에 파멸 ' + signedOf(effect.by) + ' (지금 ' + enemy.doom + ').');
    }
  }

  /* 준비시켜 내 장소로 데려와 교전 · 공격(「여기 모두」면 이 장소의 조사자마다). */
  function strikeFrom(table, seat, enemy, all) {
    enemy.exhausted = false;
    enemy.at = seat.at;
    enemy.engaged = seat.id;
    autoLog(table, '「' + nameOf(enemy.code) + '」이(가) 준비돼 ' + seat.name + '에게 와서 교전했어요.');
    const targets = all ? standingSeats(table).filter((one) => one.at === seat.at) : [seat];
    targets.forEach((one) => enemyHits(table, enemy, one));
  }

  function effectNearTraitStrike(table, seat, item, effect) {
    const enemy = seat.at ? nearestTraitEnemy(table, seat, item, effect) : null;
    if (enemy) {
      strikeFrom(table, seat, enemy, false);
    }
  }

  function effectNamedStrike(table, seat, item, effect) {
    const enemy = table.enemies.find((one) => effect.codes.includes(one.code));
    if (!enemy || !seat.at) {
      log(table, '알림 — 「' + nameOf(effect.codes[0]) + '」이(가) 판에 없어요. 카드 글대로 해 주세요.');
      return;
    }
    strikeFrom(table, seat, enemy, effect.all);
  }

  function effectNamedDoom(table, seat, item, effect) {
    const enemy = table.enemies.find((one) => effect.codes.includes(one.code));
    if (!enemy) {
      log(table, '알림 — 「' + nameOf(effect.codes[0]) + '」이(가) 판에 없어요. 카드 글대로 해 주세요.');
      return;
    }
    enemy.doom = Math.max(0, (enemy.doom || 0) + effect.by);
    autoLog(table, '「' + nameOf(enemy.code) + '」에 파멸 ' + signedOf(effect.by) + ' (지금 ' + enemy.doom + ').');
  }

  /* 조우 덱 · 버린 더미 · 따로 둔 곳에서 그 적을 찾아 내 장소에 출현(「내게」면 나와 교전, 아니면 규칙대로). 덱에서 찾았으면 섞는다. */
  const NAMED_SOURCES = [
    ['deck', (table) => table.enc.deck],
    ['discard', (table) => table.enc.discard],
    ['aside', (table) => table.aside],
  ];

  /* 12-20 마녀의 의식진(조우 덱에서 나와 판에 들어오는 장소) 「따로 둔 애닛 메이슨을 마녀의 의식진에」: 「이 장소」 = 판에 놓인 이 카드. */
  function effectNamedSpawn(table, reader, item, effect) {
    if (effect.toPrey) {
      spawnAtPrey(table, reader, item, effect);
      return;
    }
    const seat = table.seats[effect.to] || reader;
    const source = NAMED_SOURCES.find(([, pile]) => pile(table).some((code) => effect.codes.includes(code)));
    const at = effect.atSelf ? (table.places.find((place) => place.code === item.code) || {}).uid || '' : seat.at;
    const held = voidFoe(table, (code) => effect.codes.includes(code));
    if (held && at) {
      fromPursuit(table, held.uid, at, effect.engage ? seat.id : '');
      return;
    }
    if (!source || !at) {
      log(table, '알림 — 「' + nameOf(effect.codes[0]) + '」을(를) 조우 덱 · 버린 더미 · 따로 둔 곳에서 못 찾았어요. 카드 글대로 해 주세요.');
      return;
    }
    const pile = source[1](table);
    const [code] = pile.splice(
      pile.findIndex((one) => effect.codes.includes(one)),
      1,
    );
    if (source[0] === 'deck') {
      shuffle(table.enc.deck);
    }
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: false, at, engaged: effect.engage ? seat.id : '' };
    table.enemies.push(enemy);
    const where = effect.atSelf ? '「' + nameOf(item.code) + '」' : seat.name + '의 장소';
    autoLog(table, '「' + nameOf(code) + '」을(를) 찾아 ' + where + '에 출현시켰어요' + (effect.engage ? '(교전).' : '.'));
    if (!effect.engage) {
      engageIfAlone(table, enemy, null);
    }
  }

  /* 12-23 악마의 피리 소리(05089) 「spawn … engaged with its prey」: 판 어디에 있든 먹잇감인 조사자에게 — 여럿이 같으면 대표 조사자가 고른다. */
  function spawnAtPrey(table, seat, item, effect) {
    const prey = preyTop(
      { code: effect.codes[0] },
      standingSeats(table).filter((other) => other.at),
    );
    const options = prey.map((other) => ({
      text: other.name + '에게',
      tile: { who: other.id },
      effects: [{ op: 'namedSpawn', engage: true, codes: effect.codes, to: other.id }],
    }));
    if (options.length === 1) {
      runEffects(table, seat, item, options[0].effects);
      return;
    }
    askOne(table, leadOf(table), item, options, '먹잇감이 될 조사자가 판에 없어요.');
  }

  /* 「특성 적 찾아 뽑기」: 조우 덱 · 버린 더미의 그 특성 적이 한 이름뿐이면 뽑은 것처럼 공개, 여럿이면 그림 타일로 고른다(고르는 것은 사람이). */
  function effectFindTraitEnemy(table, seat, item, effect) {
    const fits = (code) => (MKH.data.card(code) || {}).type_code === 'enemy' && hasTraitCode(code, effect.trait);
    const names = new Set(table.enc.deck.concat(table.enc.discard).filter(fits).map(nameOf));
    if (names.size > 1) {
      effectHuntDeck(table, seat, item, { trait: effect.trait, discard: true, how: '뽑기', effects: [] });
      return;
    }
    if (!names.size) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 조우 덱 · 버린 더미에 그 적이 없어요.');
      return;
    }
    const deckAt = table.enc.deck.findIndex(fits);
    takeEncounter(table, seat, deckAt >= 0 ? 'deck' : 'discard', deckAt >= 0 ? deckAt : table.enc.discard.findIndex(fits), 'draw', true);
  }

  /* 12-19 「계속」: 「Each investigator (at your location) …」 — 조사자마다 뒤의 일(뽑은 조사자부터). 판정이 든 일은 만들지 않는다(build_auto). */
  function effectEachSeat(table, seat, item, effect) {
    const at = seat && seat.at;
    const seats = standingSeats(table).filter((one) => (!effect.here || (at && one.at === at)) && !(effect.others && one === seat));
    seats.sort((a, b) => (b === seat) - (a === seat)).forEach((one) => runEffects(table, one, item, effect.effects));
  }

  /* 탈라소포비아: 부분 범람 장소의 조사자는 공포 1, 완전 범람 장소의 조사자는 직접 공포 1(자산이 대신 받지 못한다 — 탁자는 조사자에게 바로 얹는다). */
  function effectFloodHorror(table) {
    standingSeats(table).forEach((one) => {
      const flood = (placeOf(table, one.at) || {}).flood || 0;
      if (flood) {
        one.horror += 1;
        autoLog(table, one.name + ': ' + (flood > 1 ? '완전 범람 — 직접 공포 1.' : '부분 범람 — 공포 1.'));
      }
    });
  }

  /* 12-19 「파멸이 없는 가장 가까운 (정예가 아닌) 적에 파멸 1」(외계의 알 · 부자연스러운 성장 · 의심을 사다). */
  function doomlessEnemies(table, effect) {
    return table.enemies.filter((enemy) => enemy.at && !(effect.noDoom && enemy.doom) && !(effect.notElite && hasTraitCode(enemy.code, 'Elite')));
  }

  function effectNearDoom(table, seat, item, effect) {
    const pool = doomlessEnemies(table, effect);
    const near = pool.length ? nearestEnemies(table, seat, pool) : [];
    if (!near.length) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 파멸을 놓을 적이 없어요.');
    }
    const enemy = oneFoe(table, seat, item, effect, near);
    if (enemy) {
      enemy.doom = (enemy.doom || 0) + effect.by;
      autoLog(table, '「' + nameOf(enemy.code) + '」에 파멸 ' + signedOf(effect.by) + ' (지금 ' + enemy.doom + ').');
    }
  }

  function effectHereTraitDoom(table, seat, item, effect) {
    table.enemies
      .filter((enemy) => enemy.at && enemy.at === seat.at && hasTraitCode(enemy.code, effect.trait))
      .forEach((enemy) => {
        enemy.doom = Math.max(0, (enemy.doom || 0) + effect.by);
        autoLog(table, '「' + nameOf(enemy.code) + '」에 파멸 ' + signedOf(effect.by) + ' (지금 ' + enemy.doom + ').');
      });
  }

  /* 범람을 올릴 수 있는 곳: 한도(「범람 최대 n」, 없으면 완전 범람)보다 낮은 장소. */
  function canFlood(place) {
    const cap = MKH.auto.floodCap(place.code);
    return !place.noFlood && (place.flood || 0) < (cap === null ? FLOOD_MAX : cap);
  }

  /* 차오르는 물 · 물속의 무언가: 내 장소부터 가장 가까운, 범람을 올릴 수 있는 장소 — 같은 거리에 여럿이면 고른 곳. */
  function effectFloodNear(table, seat, item) {
    const here = placeOf(table, seat.at);
    const far = here ? distancesFrom(table, [here]) : new Map();
    const pool = table.places.filter((place) => canFlood(place) && far.has(place.uid));
    const best = Math.min(...pool.map((place) => far.get(place.uid)));
    const near = pool.filter((place) => far.get(place.uid) === best);
    askOne(
      table,
      seat,
      item,
      near.map((place) => ({ text: placeWord(place), tile: { place: place.uid }, effects: [{ op: 'floodThat', place: place.uid }] })),
      '범람을 올릴 장소가 없어요.',
    );
  }

  function effectFloodUp(table, seat, item, effect) {
    const place = placeOf(table, effect.place);
    if (place && canFlood(place)) {
      setFlood(place, (place.flood || 0) + 1);
      autoLog(table, '「' + placeWord(place) + '」의 범람을 한 단계 올렸어요.');
    }
  }

  function effectPlaceCluesHere(table, seat, item, effect) {
    const place = placeOf(table, seat.at);
    const by = effect.by * (effect.per ? Math.max(1, table.order.length) : 1);
    if (place) {
      place.clues = (place.clues || 0) + by;
      autoLog(table, '「' + placeWord(place) + '」에 단서 +' + by + '.');
    }
  }
