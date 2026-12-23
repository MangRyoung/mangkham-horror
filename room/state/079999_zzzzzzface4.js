  /* ── 조각 079999_zzzzzzface4.js — 2장(아컴의 불꽃 · 피의 강) · 돌아온 · 외전 뒷면의 일(구문 js/auto 03_syntax_vtsface4 · 01_effects_world_zzzzface4) ── */
  /* 12-23 09:35 망령 「뒷면과 토큰 몇 장 … 마저 하다」. */

  /* ── 카드 찾아 옮기기 ── */
  function stepAsideCopiesIn(table, step) {
    const cards = table.aside.filter((code) => step.codes.includes(code));
    table.aside = table.aside.filter((code) => !step.codes.includes(code));
    table.enc.deck = shuffle(table.enc.deck.concat(cards));
    if (cards.length) {
      autoLog(table, '따로 둔 「' + nameOf(cards[0]) + '」 ' + cards.length + '장을 조우 덱에 섞었어요.');
    }
  }

  const isTrap = (code) => (MKH.data.card(code) || {}).type_code === 'treachery';

  function stepPileTrapsBack(table, step) {
    const pile = pileOf(table, step.name);
    const traps = pile.filter(isTrap);
    const rest = pile.filter((code) => !isTrap(code));
    pile.splice(0, pile.length, ...rest);
    table.enc.deck = shuffle(table.enc.deck.concat(traps));
  }

  function stepOneEachToPile(table, step) {
    const found = step.codes.filter((code) => {
      const zone = [table.enc.deck, table.enc.discard].find((cards) => cards.includes(code));
      return zone && zone.splice(zone.indexOf(code), 1);
    });
    const pile = pileOf(table, step.name);
    const cards = shuffle(pile.concat(found));
    pile.splice(0, pile.length, ...cards);
    autoLog(
      table,
      '조우 덱 · 버린 더미에서 ' + found.map((code) => '「' + nameOf(code) + '」').join(', ') + '을(를) 찾아 더미 「' + step.name + '」에 섞었어요.',
    );
  }

  function stepFoesToPile(table, step) {
    const foes = table.enemies.filter((enemy) => hasTraitCode(enemy.code, step.trait));
    foes.forEach((enemy) => {
      liftFoe(table, enemy);
      pileOf(table, step.name).push(enemy.code);
    });
    if (foes.length) {
      autoLog(
        table,
        '판의 적 ' + foes.map((enemy) => '「' + nameOf(enemy.code) + '」').join(', ') + '을(를) 더미 「' + step.name + '」(으)로 거뒀어요.',
      );
    }
  }

  function stepTraitPlacesDry(table, step) {
    const wet = table.places.filter((place) => hasTrait(place, step.trait) && place.clues > 0);
    wet.forEach((place) => (place.clues = 0));
    autoLog(table, '장소 ' + wet.length + '곳의 단서를 모두 치웠어요.');
  }

  function stepOneAsideToPile(table, step) {
    const fits = (code) => isFoeCard(code) && hasTraitCode(code, step.trait);
    const [code] = shuffle(table.aside.filter(fits));
    if (code) {
      takeAside(table, code);
      const pile = pileOf(table, step.name);
      pile.splice(0, pile.length, ...shuffle(pile.concat(code)));
      autoLog(table, '따로 둔 적 하나를 보지 않고 더미 「' + step.name + '」에 섞었어요.');
    }
    if (step.ends && !table.aside.some(fits)) {
      autoLog(table, '더 섞을 적이 없어 주요사건을 넘겨요.');
      advance(table, 'agenda');
    }
  }

  /* 허물어지는 유적(90068): 단면 장소는 도로 탐사 더미로, 이그의 일족은 복수 점수만큼. */
  function stepFlatPlacesToPile(table, step) {
    const flat = table.places.filter((place) => !MKH.locmap.hasBack(place.code));
    flat.forEach((place) => {
      const gone = table.enemies.filter((enemy) => enemy.at === place.uid);
      table.enemies = table.enemies.filter((enemy) => !gone.includes(enemy));
      throwFoes(table, gone);
      liftPlace(table, place);
      pileOf(table, step.name).push(place.code);
    });
    if (flat.length) {
      autoLog(table, '장소 ' + flat.map((place) => '「' + placeWord(place) + '」').join(', ') + '을(를) 더미 「' + step.name + '」에 넣었어요.');
    }
  }

  function stepCopiesToPile(table, step) {
    const wanted = Math.max(0, countOf(table, leadOf(table), {}, step.count) || 0);
    const cards = table.aside.filter((code) => step.codes.includes(code)).slice(0, wanted);
    cards.forEach((code) => takeAside(table, code));
    pileOf(table, step.name).push(...cards);
    autoLog(table, '더미 「' + step.name + '」에 「' + nameOf(step.codes[0]) + '」 ' + cards.length + '장을 넣었어요.');
  }

  function stepFoeSealsFree(table) {
    const sealed = table.enemies.filter((enemy) => (enemy.sealed || []).length);
    sealed.forEach((enemy) => freeSeals(table, enemy));
    if (sealed.length) {
      autoLog(table, '적에 봉인된 토큰을 모두 주머니로 되돌렸어요.');
    }
  }

  const effectPickedToPile = picked((table, seat, enemy, effect) => {
    liftFoe(table, enemy);
    pileOf(table, effect.name).push(enemy.code);
    autoLog(table, '「' + nameOf(enemy.code) + '」을(를) 더미 「' + effect.name.replace(/_/g, ' ') + '」(으)로 옮겼어요.');
  });

  const effectPickedToPlace = picked((table, seat, enemy, effect) => {
    const [goal] = placesWith(table, effect.codes);
    if (!goal) {
      log(table, '알림 — 장소 「' + nameOf(effect.codes[0]) + '」이(가) 판에 없어요. 「' + nameOf(enemy.code) + '」을(를) 손으로 옮겨 주세요.');
      return;
    }
    if (enemy.at !== goal.uid) {
      enemy.at = goal.uid;
      moveLog(table, '「' + nameOf(enemy.code) + '」을(를) 「' + placeWord(goal) + '」(으)로 옮겼어요.');
    }
  });

  /* 점액이 모든 것을 삼키도다 3장: 남은 이야기 카드 가운데 하나를 무작위로 — 시나리오 더미 안에 있는 것도 꺼낸다. */
  function effectDrawAsideOne(table, seat, item, effect) {
    const waiting = table.aside.concat((table.piles || []).flatMap((pile) => pile.codes));
    const [code] = shuffle(effect.codes.filter((one) => waiting.includes(one)));
    if (!code) {
      log(table, '알림 — 따로 둔 카드 가운데 뽑을 것이 남지 않았어요.');
      return;
    }
    if (!takeAside(table, code)) {
      takeFromPiles(table, code);
    }
    drawThisFor(table, seat, code);
  }

  /* ── 승점 더미 ── */
  function stepScoredBrood(table, step) {
    const count = table.victory.filter((code) => hasTraitCode(code, step.trait)).length;
    const crowd = topPlaces(table.places, (place) => standingSeats(table).filter((seat) => seat.at === place.uid).length);
    const cards = table.aside.filter((code) => step.codes.includes(code)).slice(0, count);
    const short = count - cards.length;
    if (cards.length) {
      cards.forEach((code) => takeAside(table, code));
      const options = crowd.map((place) => ({
        text: placeWord(place),
        tile: { place: place.uid },
        effects: cards.map((code) => ({ op: 'spentFoeAt', code, place: place.uid })),
      }));
      askOne(table, leadOf(table), { code: cards[0] }, options, '');
    }
    if (short > 0 && step.token) {
      table.bag.push(...Array(short).fill(step.token));
      autoLog(table, '내보내지 못한 ' + short + '장만큼 혼돈 주머니에 토큰을 넣었어요.');
    }
  }

  function effectSpentFoeAt(table, seat, item, effect) {
    const enemy = { uid: nextUid(table), code: effect.code, damage: 0, exhausted: true, at: effect.place, engaged: '' };
    table.enemies.push(enemy);
    autoLog(table, '「' + nameOf(effect.code) + '」이(가) 「' + placeWord(placeOf(table, effect.place)) + '」에 소진된 채 출현했어요.');
  }

  /* 조우 덱 · 버린 더미 · 판에서 그 특성 적 하나를 승점 더미로 — 고를 것이 여럿이면 대표 조사자가 그림으로 고른다. */
  function stepFoesScored(table, step) {
    const hard = ['hard', 'expert'].includes(table.difficulty);
    const picks = hard ? step.hard : step.count;
    if (step.turn >= picks) {
      return;
    }
    const next = Object.assign({}, step, { turn: (step.turn || 0) + 1 });
    const hidden = [...new Set(table.enc.deck.concat(table.enc.discard))].filter((code) => isFoeCard(code) && hasTraitCode(code, step.trait));
    const live = table.enemies.filter((enemy) => hasTraitCode(enemy.code, step.trait));
    const options = hidden
      .map((code) => ({ text: '「' + nameOf(code) + '」 (조우 덱 · 버린 더미)', tile: { card: code }, effects: [{ op: 'foeScored', code, next }] }))
      .concat(
        live.map((enemy) => ({
          text: '「' + nameOf(enemy.code) + '」 (판)',
          tile: { enemy: enemy.uid },
          effects: [{ op: 'foeScored', uid: enemy.uid, next }],
        })),
      );
    askOne(table, leadOf(table), { code: table.stepFrom || table.ref }, options, '승점 더미에 넣을 적이 없어요.');
  }

  function effectFoeScored(table, seat, item, effect) {
    const live = table.enemies.find((enemy) => enemy.uid === effect.uid);
    const zone = [table.enc.discard, table.enc.deck].find((cards) => cards.includes(effect.code));
    if (live) {
      liftFoe(table, live);
    } else if (zone) {
      zone.splice(zone.indexOf(effect.code), 1);
      table.enc.deck = shuffle(table.enc.deck);
    }
    const code = live ? live.code : effect.code;
    table.victory.push(code);
    autoLog(table, '「' + nameOf(code) + '」을(를) 승점 더미에 놓았어요.');
    stepFoesScored(table, effect.next);
  }

  function stepScoredGone(table, step) {
    const fits = table.victory.filter((code) => isFoeCard(code) && hasTraitCode(code, step.trait));
    const first = fits.filter((code) => step.first.includes(code));
    const options = [...new Set(first.length ? first : fits)].map((code) => ({
      text: nameOf(code),
      tile: { card: code },
      effects: [{ op: 'scoredDrop', code }],
    }));
    askOne(table, leadOf(table), { code: table.stepFrom || table.ref }, options, '승점 더미에 뺄 적이 없어요.');
  }

  function effectScoredDrop(table, seat, item, effect) {
    table.victory.splice(table.victory.indexOf(effect.code), 1);
    autoLog(table, '승점 더미의 「' + nameOf(effect.code) + '」을(를) 게임에서 뺐어요.');
  }

  /* ── 서로 다른 장소에 하나씩 ── */
  /* rest 의 적을 하나씩: 아직 안 쓴 곳 가운데(되도록 조사자 없는 곳) 고른다. */
  function spreadFoes(table, plan) {
    const [code, ...rest] = plan.rest;
    if (!code) {
      return;
    }
    const pool = table.places.filter((place) => !plan.trait || hasTrait(place, plan.trait));
    const fresh = pool.filter((place) => !plan.used.includes(place.uid));
    const quiet = fresh.filter((place) => !standingSeats(table).some((seat) => seat.at === place.uid));
    const best = [plan.quiet ? quiet : [], fresh, pool].find((places) => places.length) || [];
    const options = best.map((place) => ({
      text: placeWord(place),
      tile: { place: place.uid },
      effects: [{ op: 'spreadOne', code, place: place.uid, plan: Object.assign({}, plan, { rest, used: plan.used.concat(place.uid) }) }],
    }));
    askOne(table, leadOf(table), { code }, options, '출현할 장소가 없어요.');
  }

  function effectSpreadOne(table, seat, item, effect) {
    outFoe(table, effect.code, placeOf(table, effect.place), null);
    spreadFoes(table, effect.plan);
  }

  function stepFoesApart(table, step) {
    const wanted = step.count * (step.perInvestigator ? table.order.length : 1);
    const found = [];
    [table.enc.discard, table.enc.deck].forEach((zone) => {
      for (let index = zone.length - 1; index >= 0 && found.length < wanted; index -= 1) {
        if (isFoeCard(zone[index]) && hasTraitCode(zone[index], step.trait)) {
          found.push(...zone.splice(index, 1));
        }
      }
    });
    table.enc.deck = shuffle(table.enc.deck);
    spreadFoes(table, { rest: found, used: [], trait: '', quiet: true });
  }

  /* 형제단: 차례대로 무작위 하나씩 교전한 채, 남은 것은 그 장소에서 가장 먼 빈 장소에 하나씩(출현 글 무시). */
  function stepPileFoesOut(table, step) {
    const pile = shuffle(pileOf(table, step.name).splice(0));
    standingSeats(table).forEach((seat) => {
      const code = pile.shift();
      if (code) {
        outFoe(table, code, placeOf(table, seat.at), seat).engaged = seat.id;
      }
    });
    farFoes(table, { rest: pile, from: step.from });
  }

  function farFoes(table, plan) {
    const [code, ...rest] = plan.rest;
    if (!code) {
      return;
    }
    const start = table.places.find((place) => plan.from.includes(place.code));
    const map = distancesFrom(table, [start].filter(Boolean));
    const empty = table.places.filter((place) => PLACE_TESTS['조사자 없는'](table, place) && PLACE_TESTS['적 없는'](table, place));
    const options = topPlaces(empty, (place) => map.get(place.uid) || 0).map((place) => ({
      text: placeWord(place),
      tile: { place: place.uid },
      effects: [{ op: 'farOne', code, place: place.uid, plan: Object.assign({}, plan, { rest }) }],
    }));
    if (options.length) {
      askOne(table, leadOf(table), { code }, options, '');
      return;
    }
    table.aside.push(code, ...rest);
    askHand(table, '빈 장소가 없어 「' + nameOf(code) + '」 등 적 ' + (rest.length + 1) + '장을 따로 뒀어요.');
  }

  function effectFarOne(table, seat, item, effect) {
    outFoe(table, effect.code, placeOf(table, effect.place), null);
    farFoes(table, effect.plan);
  }

  /* ── 모든 것을 먹어 치우는 점액 ── */
  /* 규칙서: 그 장소를 삼켜 다른 장소의 길이 모두 끊기면 고를 수 없다. */
  function strandsNone(table, place) {
    return table.places.every(
      (other) => other === place || neighbors(table, other).some((next) => next !== place) || !neighbors(table, other).length,
    );
  }

  function effectDevourPick(table, seat, item, effect) {
    const barred = (place) =>
      effect.except.includes(place.code) || table.enemies.some((enemy) => enemy.at === place.uid && effect.except.includes(enemy.code));
    if (effect.count > 0) {
      const next = Object.assign({}, effect, { count: effect.count - 1 });
      const options = table.places
        .filter((place) => hasTrait(place, effect.trait) && !barred(place) && strandsNone(table, place))
        .map((place) => ({ text: placeWord(place) + ' 삼키기', tile: { place: place.uid }, effects: [{ op: 'devourOne', place: place.uid, next }] }));
      askOne(table, seat, item, options, '삼킬 수 있는 장소가 없어요.');
    }
  }

  function effectDevourOne(table, seat, item, effect) {
    const place = placeOf(table, effect.place);
    const pile = pileOf(table, effect.next.name);
    const eaten = (place.attach || []).splice(0).map((entry) => entry.veiled || entry.code || entry);
    table.enemies
      .filter((enemy) => enemy.at === place.uid)
      .forEach((enemy) => {
        liftFoe(table, enemy);
        if (hasTraitCode(enemy.code, 'Ooze')) {
          throwFoes(table, [enemy]);
        } else {
          eaten.push(enemy.code);
        }
      });
    standingSeats(table)
      .filter((one) => one.at === place.uid)
      .forEach((one) => runEffects(table, one, item, MKH.auto.parseSteps('쓰러짐; 사망')));
    pile.push(place.code, ...eaten);
    liftPlace(table, place);
    autoLog(table, '「' + placeWord(place) + '」' + (eaten.length ? '와(과) 거기 있던 카드 ' + eaten.length + '장' : '') + '을(를) 삼켰어요.');
    effectDevourPick(table, seat, item, effect.next);
  }

  function stepHeartBrood(table, step) {
    const heart = foeNamed(table, step.codes);
    if (!heart) {
      return;
    }
    const worth = heart.damage || 0;
    liftFoe(table, heart);
    table.aside.push(heart.code);
    autoLog(table, '「' + nameOf(heart.code) + '」의 피해 ' + worth + '을(를) 치우고 따로 뒀어요.');
    if (worth < 1) {
      return;
    }
    table.enc.deck = shuffle(table.enc.deck.concat(table.enc.discard.splice(0)));
    const brood = [];
    let sum = 0;
    while (sum < worth && table.enc.deck.length) {
      const code = table.enc.deck.shift();
      if (isFoeCard(code) && hasTraitCode(code, step.trait)) {
        brood.push(code);
        sum += enemyHealth(table, MKH.data.card(code));
      } else {
        table.enc.discard.push(code);
      }
    }
    autoLog(table, '체력 합 ' + sum + ' — 적 ' + brood.length + '장이 튀어나와요.');
    spreadFoes(table, { rest: shuffle(brood), used: [], trait: step.places, quiet: false });
  }

  /* ── 놈들이 온다(납치범) ── */
  function assetSpots(table, trait) {
    const fits = (one) => (MKH.data.card(one.code || one) || {}).type_code === 'asset' && hasTraitCode(one.code || one, trait);
    return table.places.filter(
      (place) => (place.attach || []).some(fits) || standingSeats(table).some((seat) => seat.at === place.uid && seat.play.some(fits)),
    );
  }

  function stepFoeAtWitness(table, step) {
    const pile = pileOf(table, step.name);
    if (!assetSpots(table, step.trait).length) {
      const index = pile.findIndex((code) => (MKH.data.card(code) || {}).type_code === 'asset' && hasTraitCode(code, step.trait));
      if (index >= 0) {
        const [code] = pile.splice(index, 1);
        pile.splice(0, pile.length, ...shuffle(pile.slice()));
        autoLog(table, '더미 「' + step.name + '」을(를) 공개해 「' + nameOf(code) + '」을(를) 찾았어요.');
        drawThisFor(table, leadOf(table), code);
      }
    }
    const options = farthestFromAll(table, assetSpots(table, step.trait)).map((place) => ({
      text: placeWord(place),
      tile: { place: place.uid },
      effects: [{ op: 'foeComes', codes: step.codes, place: place.uid }],
    }));
    askOne(table, leadOf(table), { code: step.codes[0] }, options, '갈 곳을 정하지 못했어요 — 목격자가 놓인 장소에 손으로 출현시켜 주세요.');
  }

  function effectFoeComes(table, seat, item, effect) {
    const place = placeOf(table, effect.place);
    const live = foeNamed(table, effect.codes);
    if (live) {
      Object.assign(live, { at: place.uid, engaged: '' });
      moveLog(table, '「' + nameOf(live.code) + '」이(가) 「' + placeWord(place) + '」(으)로 옮겨 왔어요.', live.code);
      return;
    }
    const code = pullOut(table, effect.codes);
    if (code) {
      outFoe(table, code, place, null);
    } else {
      askHand(table, '「' + nameOf(effect.codes[0]) + '」을(를) 찾지 못했어요.');
    }
  }

  function stepPlaceSwapped(table, step) {
    const place = table.places.find((one) => step.from.includes(one.code));
    const code = place && step.to.find((one) => takeAside(table, one));
    if (code) {
      table.aside.push(place.code);
      place.code = code;
      delete place.revealDone;
      autoLog(table, '「' + placeWord(place) + '」을(를) 따로 둔 다른 카드로 바꿨어요(토큰 · 붙은 카드 그대로).');
    }
  }

  /* ── 가면 쓴 손님 ── */
  function effectUnveilThen(table, seat, item, effect) {
    const after = { op: 'unveilRest', left: effect.left, none: effect.none };
    const options = veiledCards(table).map(({ place, index }) => ({
      text: '「' + placeWord(place) + '」의 카드',
      tile: { place: place.uid },
      effects: [{ op: 'unveil', how: '골라 뒤집기', at: place.uid, index }, after],
    }));
    if (options.length) {
      askOne(table, seat, item, options, '');
    } else {
      runEffects(table, seat, item, effect.none);
    }
  }

  /* 홀림(82035): 뒤집은 것이 무고한 손님이면 시계 방향으로 가장 먼 조사자 없는 장소로 옮기고 다친다. */
  function effectGuestAway(table, seat, item, effect) {
    const veiled = veiledCards(table).find(({ place }) => place.uid === seat.at);
    if (!veiled) {
      return;
    }
    unveilAt(table, seat.at, veiled.index);
    const guest = laidCard(veiled.place, veiled.index);
    if (!guest || !effect.codes.includes(guest.code)) {
      return;
    }
    const round = MKH.auto.ring(table.places);
    const start = round.indexOf(veiled.place);
    const later = round.slice(start + 1).concat(round.slice(0, Math.max(0, start)));
    const goal = later.reverse().find((place) => !standingSeats(table).some((one) => one.at === place.uid));
    const place = goal || veiled.place;
    if (goal) {
      veiled.place.attach.splice(veiled.index, 1);
      goal.attach = (goal.attach || []).concat(Object.assign(guest, { place: goal.uid }));
      moveLog(table, '「' + nameOf(guest.code) + '」을(를) 「' + placeWord(goal) + '」(으)로 옮겼어요.', guest.code, { seat });
    }
    ['damage', 'horror'].forEach((take) => (place.attach || []).includes(guest) && hurtLaid(table, seat, place, guest, { take, by: 1 }));
  }

  function effectUnveilRest(table, seat, item, effect) {
    runEffects(table, seat, item, veiledCards(table).length ? effect.left : effect.none);
  }

  Object.assign(SETUP_STEPS, {
    asideCopiesIn: stepAsideCopiesIn,
    pileTrapsBack: stepPileTrapsBack,
    oneEachToPile: stepOneEachToPile,
    foesToPile: stepFoesToPile,
    traitPlacesDry: stepTraitPlacesDry,
    scoredBrood: stepScoredBrood,
    foesScored: stepFoesScored,
    scoredGone: stepScoredGone,
    foesApart: stepFoesApart,
    pileFoesOut: stepPileFoesOut,
    heartBrood: stepHeartBrood,
    foeAtWitness: stepFoeAtWitness,
    oneAsideToPile: stepOneAsideToPile,
    foeSealsFree: stepFoeSealsFree,
    flatPlacesToPile: stepFlatPlacesToPile,
    copiesToPile: stepCopiesToPile,
    placeSwapped: stepPlaceSwapped,
  });
  Object.assign(CARD_EFFECTS, {
    spentFoeAt: effectSpentFoeAt,
    foeScored: effectFoeScored,
    scoredDrop: effectScoredDrop,
    spreadOne: effectSpreadOne,
    farOne: effectFarOne,
    devourPick: effectDevourPick,
    devourOne: effectDevourOne,
    foeComes: effectFoeComes,
    unveilThen: effectUnveilThen,
    pickedToPile: effectPickedToPile,
    pickedToPlace: effectPickedToPlace,
    drawAsideOne: effectDrawAsideOne,
    unveilRest: effectUnveilRest,
    guestAway: effectGuestAway,
    allFailed: (table, seat, item, effect) => watchTests(table, seat, item, effect, true),
  });

  /* 미궁: 「주요사건이 넘어갈 때 판에 파멸이 11 이상 있었으면」 · 「같은 장소의 조사자들이 단서 2[인원]을 가졌으면」. */
  Object.assign(COUNT_OF, {
    '넘긴 파멸': (table) => table.doomWas || 0,
    '한 장소 단서 합': (table) =>
      Math.max(0, ...table.places.map((place) => standingSeats(table).reduce((sum, seat) => sum + (seat.at === place.uid ? seat.clues || 0 : 0), 0))),
  });
