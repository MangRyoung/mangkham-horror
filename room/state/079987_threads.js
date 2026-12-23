  /* ── 조각 079987_threads.js — 주요사건 · 주요목적: 조건으로 된 목표 · 파멸 대신 하는 일 · 장 위의 토큰 ── */
  /* 12-22 10:50 망령 「차례대로 전부」(주요사건 · 목적 묶음): 글은 js/auto 01_effects_world_threads, 물리는 곳은 07_cards checkDeckObjective ·
     05_actions tellDoomFull · 075_factions mythosDoom · 04_effects effectDoom. */

  /* 이 카드가 지금 주요사건 · 주요목적이면 그 덱(파멸 · 단서 · 자원이 거기 얹힌다). */
  function threadSpot(table, item) {
    const deck = threadDecks(table).find((name) => table[name].codes[table[name].at] === item.code);
    return deck ? { kind: 'thread', deck, card: table[deck] } : null;
  }

  /* 토큰을 얹고 덜 자리: 판의 이 카드, 아니면 지금 장. */
  function tokenSpot(table, item) {
    return selfSpot(table, item) || threadSpot(table, item);
  }

  function runThreadSwap(table, deckName, effects, count) {
    const code = table[deckName].codes[table[deckName].at];
    const kept = table.event;
    table.event = { what: '파멸 대신', count };
    autoLog(table, '「' + nameOf(code) + '」: 대신 하는 일을 했어요.');
    runEffects(table, standingSeats(table)[0] || seatList(table)[0], { code, uid: 'thread:' + deckName }, effects);
    table.event = kept;
    if (!kept) {
      delete table.event;
    }
  }

  /* 「파멸 한도에 닿아 넘어가려 하면, 대신 …」(실험체 · 역겨운 현실 …). 했으면 true. */
  function insteadOfAdvance(table, deckName) {
    const effects = MKH.auto.insteadAdvance(table[deckName].codes[table[deckName].at]);
    if (effects) {
      runThreadSwap(table, deckName, effects, totalDoom(table, deckName));
    }
    return Boolean(effects);
  }

  /* 「주요사건에 파멸이 놓이려 하면, 대신 …」(크툴루가 깨어난 뒤의 장들). 했으면 true. */
  function insteadOfDoom(table, count, byCard) {
    if (doomToFoe(table, count)) {
      return true;
    }
    const code = table.agenda.codes[table.agenda.at];
    const effects = count > 0 && autoOn(table) && code ? MKH.auto.insteadDoom(code, byCard) : null;
    if (effects) {
      runThreadSwap(table, 'agenda', effects, count);
    }
    return Boolean(effects);
  }

  /* 「적 위의 단서를 파멸 면으로 뒤집는다」 주요사건이 있는 동안: 적 위에 단서가 놓이면 파멸로. */
  function foeCluesToDoom(table) {
    const code = table.agenda.codes[table.agenda.at];
    if (!code || !autoOn(table) || !MKH.auto.foeClueDoom(code)) {
      return;
    }
    table.enemies
      .filter((enemy) => enemy.clues > 0)
      .forEach((enemy) => {
        enemy.doom = (enemy.doom || 0) + enemy.clues;
        autoLog(table, '「' + nameOf(enemy.code) + '」 위의 단서 ' + enemy.clues + '개를 파멸 면으로 뒤집었어요(「' + nameOf(code) + '」).');
        enemy.clues = 0;
      });
  }

  /* 「목표: 조건 …」: 적힌 조건이 모두 맞나(라운드 끝 목표는 라운드를 마칠 때만). */
  function objectiveConds(table, goal, event, deckName) {
    const seat = standingSeats(table)[0] || seatList(table)[0];
    const item = { code: table[deckName].codes[table[deckName].at], uid: 'thread:' + deckName };
    return Boolean(seat) && (!goal.roundEnd || Boolean(event.roundEnd)) && goal.conds.every((cond) => condMet(table, seat, cond, item));
  }

  const SPOT_HOW = {
    특성: (table, place, word) => hasTrait(place, word),
    이름표: (table, place, word) => place.tag === word,
    카드: standsFor,
  };
  const spotFits = (table, place, spot) => Boolean(place) && spot.words.some((word) => SPOT_HOW[spot.how](table, place, word));
  const emptied = (place) => place.revealed && !place.clues;
  const allClueCount = (table) => sumBy(standingSeats(table), (seat) => seat.clues);
  const SEAT_HAS = { 단서: 'clues', 자원: 'resources', 피해: 'damage', 공포: 'horror' };

  /* 그 카드가 있는 장소: 적 · 장소에 놓인 카드 · 그 카드를 조종하는 조사자의 자리. */
  function cardPlaces(table, codes) {
    const has = (one) => codes.includes(one.code || one);
    return table.enemies
      .filter(has)
      .map((enemy) => placeOf(table, enemy.at))
      .concat(
        table.places.filter((place) => (place.attach || []).some(has)),
        standingSeats(table)
          .filter((seat) => seat.play.some(has))
          .map((seat) => placeOf(table, seat.at)),
      )
      .filter(Boolean);
  }

  /* 「이제 …」: 이 장에서 안 맞던 것을 본 적이 있어야 한다(table.sawOff). */
  function turnedOn(table, seat, cond, item) {
    const key = item.code + '/' + cond.word;
    if (condMet(table, seat, cond.inner, item)) {
      return Boolean((table.sawOff || {})[key]);
    }
    if (!(table.sawOff || {})[key]) {
      table.sawOff = Object.assign({}, table.sawOff, { [key]: true });
    }
    return false;
  }

  Object.assign(IF_CHECKS, {
    turned: turnedOn,
    onFoe: (table, seat, cond) => table.enemies.some((enemy) => (enemy.attached || []).some((one) => cond.codes.includes(one.code))),
    cardStands: (table, seat, cond) => cardPlaces(table, cond.codes).some((place) => spotFits(table, place, cond.spot)),
    isRevealed: (table, seat, cond) => table.places.some((place) => place.revealed && cond.codes.includes(place.code)),
    foeHeld: (table, seat, cond) => table.enemies.some((enemy) => enemy.engaged && cond.codes.includes(enemy.code)),
    noPlaces: (table) => !table.places.length,
    allResigned: (table) => OBJECTIVE_MET['모두 후퇴'](table),
    actPaid: (table) => actNeed(table) > 0 && (table.act.clues || 0) >= actNeed(table),
    someoneHolds: (table, seat, cond) => seatList(table).some((one) => one.play.some((card) => cond.codes.includes(card.code))),
    someoneAt: (table, seat, cond) => standingSeats(table).some((one) => spotFits(table, placeOf(table, one.at), cond.spot)),
    everyoneAt: (table, seat, cond) =>
      standingSeats(table).length > 0 && standingSeats(table).every((one) => spotFits(table, placeOf(table, one.at), cond.spot)),
    leadAt: (table, seat, cond) => Boolean(standingSeats(table)[0]) && spotFits(table, placeOf(table, standingSeats(table)[0].at), cond.spot),
    meAt: (table, seat, cond) => Boolean(seat && seat.at) && spotFits(table, placeOf(table, seat.at), cond.spot),
    allTogether: (table) => standingSeats(table).length > 0 && new Set(standingSeats(table).map((one) => one.at)).size === 1,
    allDown: (table) => seatList(table).length > 0 && seatList(table).every((one) => one.defeated && one.defeated !== 'resign'),
    allGone: (table) => seatList(table).length > 0 && seatList(table).every((one) => one.defeated),
    umbraOpen: (table, seat, cond) =>
      placesWith(table, cond.codes).some((place) => minisAt(table, place.uid).filter((mini) => mini.open).length === UMBRA_SPOTS.length),
    emptyPlace: (table, seat, cond) => table.places.some((place) => cond.codes.includes(place.code) && emptied(place)),
    emptyTrait: (table, seat, cond) => {
      const pool = table.places.filter((place) => hasTrait(place, cond.trait));
      return pool.length > 0 && pool.every(emptied);
    },
    emptyUnder: (table, seat, cond) =>
      table.places.some((place) => emptied(place) && (place.attach || []).some((one) => cond.codes.includes(one.code || one))),
    anyFlood: (table) => table.places.some((place) => place.flood > 0),
    teamKeys: (table, seat, cond) => cond.keys.every((key) => seatList(table).some((one) => (one.keys || []).includes(key))),
    someoneHas: (table, seat, cond) => standingSeats(table).some((one) => (one[SEAT_HAS[cond.what]] || 0) >= cond.count),
    handsFull: (table, seat, cond) => standingSeats(table).length > 0 && standingSeats(table).every((one) => one.hand.length >= cond.count),
    myInvestigator: (table, seat, cond) => Boolean(seat) && cond.codes.includes(seat.code),
    countPer: (table, seat, cond, item) => (countOf(table, seat, item, cond.word) || 0) >= cond.count * Math.max(1, table.order.length) + cond.more,
    roundAt: (table, seat, cond) => table.round >= cond.count,
    /* 더미를 쓰는 시나리오인데 다 떨어졌을 때(없는 더미는 아니다). */
    pileOut: (table, seat, cond) => (table.piles || []).some((pile) => pile.name === cond.name && !pile.codes.length),
  });

  TAILED_COUNTS.unshift(
    [/^빈 특성 장소 (\S+)$/, (table, seat, found) => table.places.filter((place) => hasTrait(place, found[1]) && emptied(place)).length],
    /* 장소 위의 자원은 「표시 토큰」 칸(marks)이다 — 곤돌라 · 크느 얀의 아가리. */
    [
      /^카드 (단서|자원|공포) (\S+)$/,
      (table, seat, found) => {
        const value = { 단서: (one) => one.clues, 자원: (one) => (one.res || 0) + (one.tokens || 0) + (one.marks || 0), 공포: (one) => one.horror }[
          found[1]
        ];
        const pool = table.enemies.concat(
          zoneItems(table),
          table.agendaSide || [],
          table.places,
          table.places.flatMap((place) => place.attach || []),
        );
        return sumBy(
          pool.filter((one) => found[2].split('|').includes(one.code)),
          (one) => value(one) || 0,
        );
      },
    ],
    [
      /^승점 유일 (\S+)$/,
      (table, seat, found) => {
        const unique = (code) => Boolean((MKH.data.card(code) || {}).is_unique) && traitsFit(code, found[1].split('|'));
        return new Set(table.victory.filter(unique).map(nameOf)).size;
      },
    ],
    [/^팀 자산 (\S+)$/, (table, seat, found) => sumBy(seatList(table), (one) => one.play.filter((card) => hasTraitCode(card.code, found[1])).length)],
    [/^승점 이름 (\S+)$/, (table, seat, found) => new Set(table.victory.filter((code) => traitsFit(code, found[1].split('|'))).map(nameOf)).size],
  );

  Object.assign(COUNT_OF, {
    '승점 정예': (table) => table.victory.filter((code) => (MKH.data.card(code) || {}).type_code === 'enemy' && hasTraitCode(code, 'Elite')).length,
    '승점 적장소': (table) => table.victory.filter((code) => (MKH.data.card(code) || {}).type_code === 'enemy_location').length,
    '표시 장소': (table) => table.places.filter((place) => place.marks > 0).length,
    '적 단서 합': (table) => sumBy(table.enemies, (enemy) => enemy.clues || 0),
    '모두 단서': allClueCount,
    '쓰러뜨린 적 단서': (table) => (table.event ? table.event.clues : table.fallenClues) || 0,
    '승점 더미 장수': (table) => table.victory.length,
    '공개된 장소': (table) => table.places.filter((place) => place.revealed).length,
  });

  const allNeed = (table, effect) => effect.count * perInvestigators(table, effect) + effect.more;

  NEEDS.needAllClues = (table, card, effect) => allClueCount(table) >= allNeed(table, effect);
  NEED_WORDS.needAllClues = '조사자들의 단서를 다 합쳐도 모자라요';

  function effectAllClues(table, seat, item, effect) {
    const need = allNeed(table, effect);
    let left = need;
    standingSeats(table)
      .slice()
      .sort((one, two) => two.clues - one.clues)
      .forEach((one) => {
        const give = Math.min(one.clues, left);
        one.clues -= give;
        left -= give;
      });
    log(table, '「' + nameOf(item.code) + '」 — 조사자들이 단서 ' + (need - left) + '을(를) 모아 냈어요.');
  }

  function effectSomePlaces(table, seat, item, effect) {
    const pool = shuffle(table.places.filter((place) => placeFits(table, place, seat, item, effect)));
    pool.slice(0, allNeed(table, effect)).forEach((place) => runEffects(table, seat, Object.assign({}, item, { place: place.uid }), effect.effects));
  }

  /* 처음 들어간 장소와 이어지는 따로 둔 장소를 그 옆에(르뤼에의 거리 …). */
  function effectLinkedAside(table, seat) {
    const here = seat && placeOf(table, seat.at);
    if (!here) {
      return;
    }
    table.aside
      .filter((code) => (MKH.data.card(code) || {}).type_code === 'location' && linkedPlaces(here.code, code))
      .forEach((code) => stepPlaceLinked(table, { codes: [code], where: here.code }));
  }

  function effectThreadToken(table, seat, item, effect) {
    const deck = table[effect.deck];
    deck[effect.kind] = Math.max(0, (deck[effect.kind] || 0) + effect.by * perInvestigators(table, effect));
    autoLog(table, '「' + nameOf(deck.codes[deck.at]) + '」 — ' + SELF_TOKEN_WORDS[effect.kind] + ' ' + deck[effect.kind] + '.');
  }

  /* 우주 덱 · 정상 덱 · 심연 · 단서 추적(「위 X장을 보고 하나를 골라 …, 나머지는 섞어요」): 몇 장을 볼지는 단추가 정하고, 고르는 것은 사람이.
     판에 놓는 장소는 빈 옆 칸(여럿이면 첫 칸)에 놓고 알린다 — 카드가 자리를 따로 적었으면 「장소 옮기기」로. */
  function effectPilePick(table, seat, item, effect) {
    const pile = (table.piles || []).find((one) => one.name === effect.name);
    const seen = pile ? (effect.bottom ? pile.codes.slice(-effect.count) : pile.codes.slice(0, effect.count)) : [];
    const fits = seen.filter((code) => effect.use === 'draw' || (!isVoid({ code }) && (MKH.data.card(code) || {}).type_code === 'location'));
    const take = (code) => [Object.assign({}, effect, { op: 'pileTake', code, count: seen.length })];
    log(
      table,
      '「' +
        nameOf(item.code) +
        '」 — 더미 「' +
        effect.name.replace(/_/g, ' ') +
        '」: ' +
        (seen.map((code) => nameOf(code)).join(' · ') || '비었어요'),
    );
    askOne(
      table,
      seat,
      item,
      Array.from(new Set(fits))
        .map((code) => ({ text: nameOf(code), effects: take(code), tile: { card: code } }))
        .concat(seen.length && (effect.optional || !fits.length) ? [{ text: '고르지 않기', effects: take('') }] : []),
      '더미 「' + effect.name.replace(/_/g, ' ') + '」에 볼 카드가 없어요. 카드 글대로 해 주세요.',
    );
  }

  const PILE_REST = {
    섞기: (pile, rest) => shuffle(pile.codes.splice(0).concat(rest)).forEach((code) => pile.codes.push(code)),
    위로: (pile, rest) => pile.codes.unshift(...rest),
    '섞어 위로': (pile, rest) => pile.codes.unshift(...shuffle(rest)),
    '섞어 밑으로': (pile, rest) => pile.codes.push(...shuffle(rest)),
    '게임에서 빼기': () => {},
  };

  function effectPileTake(table, seat, item, effect) {
    const pile = (table.piles || []).find((one) => one.name === effect.name);
    const rest = pile ? pile.codes.splice(effect.bottom ? Math.max(0, pile.codes.length - effect.count) : 0, effect.count) : [];
    const at = effect.code ? rest.indexOf(effect.code) : -1;
    if (at >= 0) {
      rest.splice(at, 1);
    }
    if (pile) {
      PILE_REST[effect.rest](pile, rest);
    }
    if (at < 0) {
      return;
    }
    if (effect.use === 'draw') {
      drawThisFor(table, seat, effect.code);
      return;
    }
    if (table.sky) {
      if (rest.length > 1) {
        runEffects(table, seat, item, MKH.auto.parseEffects('더미 ' + effect.name + ' 위 ' + rest.length + '장 보고 차례 정하기'));
      }
      placeOnSky(table, seat, effect.code);
      return;
    }
    if (MKH.auto.cosmosWays(effect.code).length) {
      layCosmos(table, seat, item, pile, effect.code);
      return;
    }
    exploreFound(table, seat, placeOf(table, seat.at), effect.code);
    log(table, '알림 — 「' + nameOf(effect.code) + '」: 놓을 자리가 따로 적혀 있으면 「장소 옮기기」로 옮겨 주세요.');
  }

  function effectBarrierPick(table, seat, item, effect) {
    const here = placeOf(table, seat.at);
    const sides = here ? barrierSides(table, here).filter((place) => effect.by > 0 || barrierBetween(table, here.uid, place.uid) > 0) : [];
    askOne(
      table,
      seat,
      item,
      sides.map((place) => ({
        text: placeWord(place) + ' 쪽 (방벽 ' + barrierBetween(table, here.uid, place.uid) + ')',
        effects: [{ op: 'barrierSet', to: place.uid, by: effect.by }],
        tile: { place: place.uid },
      })),
      '방벽을 바꿀 길이 없어요.',
    );
  }

  NEEDS.needTestKind = (table, card, effect) => Boolean(table.test && table.test.kind === effect.kind);
  NEED_WORDS.needTestKind = '그 판정이 열려 있을 때만 써요';

  /* 판에 있는 그 카드들(적 · 장소에 놓인 카드 · 조사자 영역 · 주요사건 옆 · 주요사건/목적에 붙은 것). */
  function boardCards(table, codes) {
    const pool = table.enemies.concat(
      zoneItems(table),
      table.agendaSide || [],
      table.places.flatMap((place) => (place.attach || []).map((one, index) => attachedEntry(place, index))),
      threadDecks(table).flatMap((name) => table[name].attached || []),
      stuckCards(table),
    );
    return pool.filter((one) => codes.includes(one.code));
  }

  function effectCardTokens(table, seat, item, effect) {
    const [card] = boardCards(table, effect.codes);
    const by = effect.by * (effect.per ? Math.max(1, table.order.length) : 1) + (effect.more || 0);
    if (!card && tokensOnAside(table, effect.codes[0], effect.kind, by)) {
      return;
    }
    if (!card) {
      log(table, '알림 — 「' + nameOf(effect.codes[0]) + '」이(가) 판에 없어요. 카드 글대로 해 주세요.');
      return;
    }
    card[effect.kind] = Math.max(0, (card[effect.kind] || 0) + by);
    autoLog(table, '「' + nameOf(card.code) + '」 — ' + SELF_TOKEN_WORDS[effect.kind] + ' ' + card[effect.kind] + '개.');
  }

  function effectCodeToHand(table, seat, item, effect) {
    const pile = ['discard', 'deck'].find((name) => seat[name].some((code) => effect.codes.includes(code)));
    if (!pile) {
      log(table, '알림 — ' + seat.name + ': 덱 · 버린 더미에 「' + nameOf(effect.codes[0]) + '」이(가) 없어요.');
      return;
    }
    takeFromPile(
      table,
      seat,
      pile,
      seat[pile].findIndex((code) => effect.codes.includes(code)),
    );
    seat.deck = shuffle(seat.deck);
  }

  Object.assign(CARD_EFFECTS, {
    thatFlood: thatPlace((table, seat, place, effect) => {
      setFlood(place, (place.flood || 0) + effect.by);
      autoLog(table, '「' + placeWord(place) + '」 — 범람 ' + ['없음', '부분', '완전'][place.flood] + '.');
    }),
    testAmount: (table, seat, item, effect) => {
      if (table.test) {
        table.test.amount = (table.test.amount || 1) + effect.by;
      }
    },
    cardTokens: effectCardTokens,
    codeToHand: effectCodeToHand,
    pickedSwarm: picked((table, seat, enemy, effect) => addSwarmCards(table, enemy, effect.count)),
    cluesGainPer: (table, seat, item, effect) => runEffects(table, seat, item, [{ op: 'clues', by: effect.count * Math.max(1, table.order.length) }]),
    pickedHurtPer: (table, seat, item, effect) => {
      const count = Math.abs(effect.count) * Math.max(1, table.order.length);
      runEffects(table, seat, item, [{ op: effect.count < 0 ? 'pickedMend' : 'hurtPicked', count }]);
    },
    needTestKind: () => {},
    pilePick: effectPilePick,
    pileTake: effectPileTake,
    barrierPick: effectBarrierPick,
    barrierSet: (table, seat, item, effect) => setBarrier(table, seat.at, effect.to, effect.by),
    needAllClues: () => {},
    allClues: effectAllClues,
    somePlaces: effectSomePlaces,
    linkedAside: effectLinkedAside,
    threadDoom: effectThreadToken,
    threadClues: effectThreadToken,
  });

  const MOST_OF = { 단서: 'clues', 공포: 'horror', 피해: 'damage', 자원: 'resources' };

  /* 「단서가 가장 많은 조사자에게」 — 같으면 먼저 앉은 사람으로 하고 알린다. */
  function richestSeat(table, item, word) {
    const pool = standingSeats(table);
    const value = (one) => (word === '손' ? one.hand.length : one[MOST_OF[word]] || 0);
    const best = Math.max(...pool.map(value));
    const top = pool.filter((one) => value(one) === best);
    if (top.length > 1) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: ' + word + '이(가) 가장 많은 조사자가 여럿이라 ' + top[0].name + '(으)로 했어요.');
    }
    return top[0];
  }

