  /* ── 조각 079994_reveal_rest.js — 폭로 판정에서 「실패하면」 뒤에 하는 일 ── */
  /* 12-22 10:50 망령 「차례대로 전부」: 판정만 열리고 실패 뒤가 손으로 남아 있던 재앙 142장이 함께 쓰는 일. 구문은 js/auto/01_effects_world_reveal.js. */

  /* 판정이 끝난 뒤 · 결정 뒤에는 공개한 줄의 차례(shown)를 잃는다 — 아직 줄에 있는 같은 번호의 카드(뒤에서부터)로 다시 찾는다. */
  function shownAgain(table, code) {
    const index = shownList(table).findLastIndex((one) => one.code === code && one.held);
    return index >= 0 ? { shown: index } : {};
  }

  /* 허물어지는 유적: 내 장소의 열쇠 · 그 장소 조사자들이 가진 열쇠와 같은 토큰. */
  function keysNearby(table, seat) {
    const here = placeOf(table, seat.at);
    const held = standingSeats(table).filter((one) => one.at === seat.at);
    return ((here && here.keys) || []).concat(held.flatMap((one) => one.keys || []));
  }

  function effectTestNoCommit(table, seat, item) {
    if (table.test) {
      table.test.noCommit = { seat: seat.id, code: item.code };
      autoLog(table, seat.name + ': 이 판정에는 카드를 올릴 수 없어요.');
    }
  }

  /* 올린 아이콘을 세는 다른 길(꿈꾸는 자의 저주 · 수면공포증 = 모두 맞음, 뒤집힌 각본 = 빼기, 흑요석 유물 = 두 배). */
  function iconsNow(test, code, iconSkill) {
    const count = iconsOf(code, iconSkill);
    if (test.iconWay === 'minus') {
      return -count;
    }
    if (test.iconWay === 'double') {
      return count * 2;
    }
    if (test.iconWay !== 'any') {
      return count;
    }
    const others = ['willpower', 'intellect', 'combat', 'agility'].filter((skill) => skill !== iconSkill);
    const wild = iconsOf(code, '');
    return count * 2 + others.reduce((sum, skill) => sum + iconsOf(code, skill) - wild, 0);
  }

  /* 조우 덱 위 n장: 공개하고 섞거나 버린다. 일을 하는 동안만 table.peeked 에 공개한 카드를 둔다. */
  function effectEncounterPeek(table, seat, item, effect) {
    const count = numberOf(table, seat, item, effect.count) || 0;
    const codes = effect.drop ? table.enc.deck.splice(0, count) : table.enc.deck.slice(0, count);
    if (!codes.length) {
      return;
    }
    if (effect.drop) {
      table.enc.discard.push(...codes);
    } else {
      table.enc.deck = shuffle(table.enc.deck);
    }
    autoLog(
      table,
      '조우 덱 위 ' + codes.length + '장을 ' + (effect.drop ? '버렸어요' : '공개하고 섞었어요') + ' — ' + codes.map(nameOf).join(', ') + '.',
    );
    table.peeked = codes;
    table.peekedGone = effect.drop;
    runEffects(table, seat, item, effect.effects);
    delete table.peeked;
    delete table.peekedGone;
  }

  function effectPeekDraw(table, seat, item, effect) {
    const fits = (code) => (MKH.data.card(code) || {}).type_code === 'enemy' && traitsFit(code, effect.traits);
    const foes = Array.from(new Set((table.peeked || []).filter(fits)));
    if (foes.length) {
      askOne(
        table,
        seat,
        item,
        foes.map((code) => ({
          text: '「' + nameOf(code) + '」 뽑기',
          tile: { card: code },
          effects: [{ op: 'drawCode', code, gone: table.peekedGone }],
        })),
        '뽑을 적이 없어요.',
      );
    }
  }

  function effectDrawCode(table, seat, item, effect) {
    const zones = [table.enc.deck, table.enc.discard];
    const zone = (effect.gone ? zones.reverse() : zones).find((cards) => cards.includes(effect.code));
    if (zone) {
      zone.splice(zone.indexOf(effect.code), 1);
      table.enc.deck = shuffle(table.enc.deck);
      table.dugUp = zone === table.enc.discard ? effect.code : '';
      drawThisFor(table, seat, effect.code);
    }
  }

  function effectDiscardStrike(table, seat) {
    const code = table.enc.discard.findLast((one) => (MKH.data.card(one) || {}).type_code === 'enemy');
    if (code) {
      enemyHits(table, { uid: '', code, damage: 0, at: seat.at, engaged: seat.id }, seat);
    }
  }

  /* 손에서 그 카드들을 버린다(판정에 올린 카드는 이미 자리가 정해져 있어 판정이 끝난 뒤에만 부른다). */
  function dropCodes(table, seat, fits, why) {
    const gone = seat.hand.filter((code, at) => fits(code) && !committedAt(table, seat, at));
    gone.forEach((code) => dropFromHand(table, seat, seat.hand.lastIndexOf(code)));
    if (!gone.length) {
      log(table, seat.name + ': ' + why + ' 버릴 카드가 손에 없어요.');
    }
  }

  function effectDropByCost(table, seat, item, effect) {
    const fits = (code) => {
      const card = MKH.data.card(code) || {};
      return ['event', 'asset'].includes(card.type_code) && card.cost === effect.cost;
    };
    dropCodes(table, seat, fits, '비용 ' + effect.cost + ' —');
  }

  function effectDropDear(table, seat, item) {
    const cost = (code) => (MKH.data.card(code) || {}).cost;
    const cards = seat.hand.filter((code, at) => Number.isFinite(cost(code)) && !committedAt(table, seat, at));
    const top = Math.max(...cards.map(cost));
    askOne(
      table,
      seat,
      item,
      Array.from(new Set(cards.filter((code) => cost(code) === top))).map((code) => ({
        text: '「' + nameOf(code) + '」 버리기',
        tile: { card: code },
        effects: [{ op: 'costDropOne', code }],
      })),
      '버릴 카드가 손에 없어요.',
    );
  }

  /* 적을 하나씩 n번 고른다: 고른 적은 다음 차례의 후보에서 빼고(「같은 적도」면 그대로, 「고르게」면 가장 적게 고른 적부터), 후보가 떨어지면 끝. */
  function timesPool(table, seat, item, effect) {
    const seen = effect.seen || [];
    const times = (enemy) => seen.filter((uid) => uid === enemy.uid).length;
    const all = foesWithin(table, seat, item, effect);
    if (effect.again === '같은 적도') {
      return all;
    }
    if (effect.again === '고르게') {
      return topEnemies(all, times, true);
    }
    return all.filter((enemy) => !times(enemy));
  }

  function nearSpot(table, pool, codes) {
    const spot = codes.length ? placesWith(table, codes)[0] : null;
    if (!spot) {
      return pool;
    }
    const far = distancesFrom(table, [spot]);
    return topEnemies(pool, (enemy) => (far.has(enemy.at) ? far.get(enemy.at) : Infinity), true);
  }

  function effectFoeTimes(table, seat, item, effect) {
    const left = numberOf(table, seat, item, effect.count) || 0;
    const pool = left > 0 ? nearSpot(table, timesPool(table, seat, item, effect), effect.near) : [];
    if (left > 0 && !pool.length && !effect.seen) {
      runEffects(table, seat, item, effect.none);
    }
    if (!pool.length) {
      return;
    }
    const next = (enemy) => Object.assign({}, effect, { count: String(left - 1), seen: (effect.seen || []).concat(enemy.uid) });
    askOne(
      table,
      seat,
      item,
      pool.map((enemy) => ({
        text: nameOf(enemy.code) + (left > 1 ? ' (남은 ' + left + '번)' : ''),
        tile: { enemy: enemy.uid },
        effects: [{ op: 'onFoe', uid: enemy.uid, effects: effect.effects }].concat(left > 1 ? next(enemy) : []),
      })),
      '맞는 적이 없어요.',
    );
  }

  /* 시나리오 더미로: 심연 위에 놓기 · 피험체 8L-08이 삼키기. */
  const PILE_ENDS = {
    위로: (cards, code) => cards.unshift(code),
    밑으로: (cards, code) => cards.push(code),
    '에 섞기': (cards, code) => {
      cards.push(code);
      shuffle(cards);
    },
  };

  function ontoPile(table, seat, code, effect) {
    PILE_ENDS[effect.where](pileOf(table, effect.name), code);
    moveLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 「' + pileLabel(effect.name) + '」 더미로 보냈어요.', code, { seat });
  }

  const effectAssetToPile = pickedAsset((table, owner, asset, effect) => {
    const lifted = liftZoneItem(table, owner, 'play', asset.uid);
    if (lifted) {
      table.bag.push(...(lifted.sealed || []));
      shedAttached(table, lifted);
      ontoPile(table, owner, lifted.code, effect);
    }
  });

  function effectHandToPile(table, seat, item, effect) {
    const free = seat.hand.filter((code, at) => !committedAt(table, seat, at));
    const count = Math.min(effect.count, free.length);
    if (!count) {
      log(table, seat.name + ': 손에 옮길 카드가 없어요.');
      return;
    }
    if (effect.random) {
      shuffle(free.slice())
        .slice(0, count)
        .forEach((code) => effectHandCodeToPile(table, seat, item, Object.assign({}, effect, { code })));
      return;
    }
    const rest = count > 1 ? [Object.assign({}, effect, { count: count - 1 })] : [];
    askOne(
      table,
      seat,
      item,
      Array.from(new Set(free)).map((code) => ({
        text: '「' + nameOf(code) + '」' + (count > 1 ? ' (남은 ' + count + '장)' : ''),
        tile: { card: code },
        effects: [Object.assign({}, effect, { op: 'handCodeToPile', code })].concat(rest),
      })),
      '손에 옮길 카드가 없어요.',
    );
  }

  function effectHandCodeToPile(table, seat, item, effect) {
    if (pickFromHand(table, seat, effect.code)) {
      ontoPile(table, seat, effect.code, effect);
    }
  }

  /* 골짜기 등불 · 창백한 등불: 조종하는 조사자에게서 떼어 다른 면으로 — 이어진 장소(여럿이면 고르기)나 그 적에. */
  function effectHeldFlipOff(table, seat, item, effect) {
    const holder = (effect.mine ? [seat] : seatList(table)).find((one) => one.play.some((card) => effect.codes.includes(card.code)));
    if (effect.mine && !holder) {
      return;
    }
    const card = holder && holder.play.find((one) => effect.codes.includes(one.code));
    const foe = effect.foe.length ? table.enemies.find((enemy) => effect.foe.includes(enemy.code)) : null;
    if (!card || (effect.foe.length && !foe)) {
      log(table, '알림 — 「' + nameOf(effect.codes[0]) + '」을(를) 조종하는 조사자가 없어(받을 적이 없어) 아무 일도 없어요.');
      return;
    }
    if (foe) {
      flipZoneItem(table, holder, 'play', card.uid);
      const lifted = liftZoneItem(table, holder, 'play', card.uid);
      attachToCard(table, foe, lifted.code, '');
      moveLog(table, '「' + nameOf(lifted.code) + '」을(를) 뒤집어 「' + nameOf(foe.code) + '」에 붙였어요.', lifted.code);
      return;
    }
    const here = placeOf(table, holder.at);
    askOne(
      table,
      seat,
      item,
      (here ? (effect.mine ? [here] : neighbors(table, here)) : []).map((place) => ({
        text: '「' + placeWord(place) + '」에 놓기',
        tile: { place: place.uid },
        effects: [{ op: 'heldFlipAt', holder: holder.id, uid: card.uid, place: place.uid }],
      })),
      '이어진 장소가 없어요.',
    );
  }

  function effectHeldFlipAt(table, seat, item, effect) {
    const holder = table.seats[effect.holder];
    const place = placeOf(table, effect.place);
    flipZoneItem(table, holder, 'play', effect.uid);
    const lifted = place && liftZoneItem(table, holder, 'play', effect.uid);
    if (lifted) {
      place.attach = (place.attach || []).concat({ code: lifted.code, tokens: lifted.tokens || 0 });
      moveLog(table, '「' + nameOf(lifted.code) + '」을(를) 뒤집어 「' + placeWord(place) + '」에 놓았어요.', lifted.code, { place });
    }
  }

  /* 이 판정에서 공개한 피 토큰은 주머니로 돌아가지 않고 봉인된다. */
  function effectSealDrawn(table, seat, item, effect) {
    const room = Math.max(0, effect.most - (seat.blood || 0));
    const count = Math.min(room, (table.drawn || []).filter((token) => token === 'blood').length);
    Array.from({ length: count }).forEach(() => table.drawn.splice(table.drawn.indexOf('blood'), 1));
    if (count) {
      seat.blood = (seat.blood || 0) + count;
      happen('피 봉인', { seat: seat.id, place: seat.at, count });
      autoLog(table, seat.name + ': 공개한 피 토큰 ' + count + '개를 봉인했어요(모두 ' + seat.blood + '개).');
    }
  }

  function effectGatherDoom(table, seat, item, effect) {
    const host = table.enemies.find((enemy) => effect.codes.includes(enemy.code));
    const foes = table.enemies.filter((enemy) => enemy.at && enemy !== host && hasTraitCode(enemy.code, effect.trait));
    if (!host) {
      log(table, '알림 — 「' + nameOf(effect.codes[0]) + '」이(가) 판에 없어요.');
      return;
    }
    const doom = foes.length ? sumBy(foes, (enemy) => enemy.doom || 0) : effect.least;
    foes.forEach((enemy) => (enemy.doom = 0));
    host.doom = (host.doom || 0) + doom;
    autoLog(table, '「' + nameOf(host.code) + '」에 파멸 +' + doom + '.');
  }

  function effectClueAway(table, seat, item, effect) {
    const here = placeOf(table, seat.at);
    const crowded = (place) => standingSeats(table).some((one) => one.at === place.uid);
    const pool = table.places.filter(
      (place) => place !== here && place.revealed && hasTrait(place, effect.trait) && !(effect.empty && crowded(place)),
    );
    const left = Math.min(numberOf(table, seat, item, effect.count) || 0, (here || {}).clues || 0);
    if (!left || !pool.length) {
      runEffects(table, seat, item, effect.none);
      return;
    }
    const rest = left > 1 ? [Object.assign({}, effect, { count: String(left - 1), none: [] })] : [];
    askOne(
      table,
      seat,
      item,
      pool.map((place) => ({
        text: placeWord(place) + (left > 1 ? ' (남은 ' + left + '개)' : ''),
        tile: { place: place.uid },
        effects: [{ op: 'clueMoved', from: here.uid, to: place.uid }].concat(rest),
      })),
      '옮길 장소가 없어요.',
    );
  }

  function effectClueMoved(table, seat, item, effect) {
    const from = placeOf(table, effect.from);
    const to = placeOf(table, effect.to);
    if (from && to && from.clues) {
      from.clues -= 1;
      to.clues = (to.clues || 0) + 1;
      autoLog(table, '「' + placeWord(from) + '」의 단서 1개를 「' + placeWord(to) + '」로 옮겼어요.');
    }
  }

  /* 황색의 표식 「덱에서 [광기] 약점을 찾아 뽑는다」. */
  function effectFindWeakness(table, seat, item, effect) {
    const codes = Array.from(new Set(seat.deck.filter((code) => isWeakness(code) && traitsFit(code, effect.traits))));
    askOne(
      table,
      seat,
      item,
      codes.map((code) => ({ text: '「' + nameOf(code) + '」 뽑기', tile: { card: code }, effects: [{ op: 'takeWeakness', code }] })),
      '덱에 그 약점이 없어요.',
    );
    shuffle(seat.deck);
  }

  function effectTakeWeakness(table, seat, item, effect) {
    const at = seat.deck.indexOf(effect.code);
    if (at >= 0) {
      seat.deck.splice(at, 1);
      seat.hand.push(effect.code);
      revealWeakness(table, seat, effect.code);
      noteDrawn(table, seat, effect.code);
    }
  }

  function effectDrawAside(table, seat, item, effect) {
    const at = table.aside.findIndex((code) => effect.codes.includes(code));
    if (at < 0 && effect.quiet) {
      return;
    }
    if (at < 0) {
      log(table, '알림 — 따로 둔 카드에 「' + nameOf(effect.codes[0]) + '」이(가) 없어요.');
      return;
    }
    drawThisFor(table, seat, table.aside.splice(at, 1)[0]);
  }

  Object.assign(IF_CHECKS, {
    peeked: (table, seat, cond) =>
      (table.peeked || []).some((code) => (MKH.data.card(code) || {}).type_code === cond.type && traitsFit(code, cond.traits)),
    noAgenda: (table) => !table.agenda || table.agenda.done || !(table.agenda.codes || [])[table.agenda.at],
    foePlace: (table, seat) => Boolean(placeOf(table, seat.at)) && Boolean(bodyOf(table, placeOf(table, seat.at))),
    foeByMe: (table, seat, cond) => foesAt(table, seat.at).some((enemy) => cond.codes.includes(enemy.code)),
    markByMe: (table, seat) => Boolean((placeOf(table, seat.at) || {}).marks),
  });

  Object.assign(COUNT_OF, {
    '완료한 주요목적': (table) => (table.actName ? (table.actDecks || 1) - actDeckCount(table) : 0),
    '내 장소 열쇠': (table, seat) => ((placeOf(table, seat.at) || {}).keys || []).length,
    '손 모자란 수': (table, seat) => Math.max(0, countOf(table, seat, { code: '' }, '모자란 만큼') - seat.hand.length),
    '내 장소 조사자 단서': (table, seat) =>
      sumBy(
        standingSeats(table).filter((one) => one.at === seat.at),
        (one) => one.clues || 0,
      ),
    '정신력 두 배': (table, seat) => seatStat(seat, 'sanity') * 2,
    '조우 버린 더미': (table) => table.enc.discard.length,
    '위협 재앙': (table, seat) =>
      seat.threat.filter((one) => (MKH.data.card(one.code) || {}).type_code === 'treachery' && !isWeakness(one.code)).length,
  });
  TAILED_COUNTS.unshift(
    [
      /^걸음 (\S+)$/,
      (table, seat, found) => {
        const goal = placesWith(table, found[1].split('|'))[0];
        const steps = goal && seat.at ? distancesFrom(table, [goal]).get(seat.at) : undefined;
        return steps === undefined ? null : steps;
      },
    ],
    [/^조우 버린 더미 카드 (\S+)$/, (table, seat, found) => table.enc.discard.filter((code) => found[1].split('|').includes(code)).length],
    [/^판정 토큰 수 (\S+)$/, (table, seat, found) => (table.drawn || []).filter((token) => found[1].split('|').includes(token)).length],
    [/^주요사건 옆 (\S+)$/, (table, seat, found) => (table.agendaSide || []).filter((one) => found[1].split('|').includes(one.code)).length],
  );

  Object.assign(CARD_EFFECTS, {
    testNoCommit: effectTestNoCommit,
    testIcons: (table, seat, item, effect) => table.test && (table.test.iconWay = effect.way),
    encounterPeek: effectEncounterPeek,
    peekDraw: effectPeekDraw,
    drawCode: effectDrawCode,
    discardStrike: effectDiscardStrike,
    dropByCost: effectDropByCost,
    dropDear: effectDropDear,
    foeTimes: effectFoeTimes,
    assetToPile: effectAssetToPile,
    handToPile: effectHandToPile,
    handCodeToPile: effectHandCodeToPile,
    heldFlipOff: effectHeldFlipOff,
    heldFlipAt: effectHeldFlipAt,
    sealDrawn: effectSealDrawn,
    gatherDoom: effectGatherDoom,
    clueAway: effectClueAway,
    clueMoved: effectClueMoved,
    findWeakness: effectFindWeakness,
    takeWeakness: effectTakeWeakness,
    drawAside: effectDrawAside,
    myPlaceTurns: (table, seat) => {
      const here = placeOf(table, seat.at);
      if (here && enemyFaceOf(here.code)) {
        flipToEnemy(table, here);
      }
    },
  });
