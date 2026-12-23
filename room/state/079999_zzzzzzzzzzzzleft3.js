  /* ── 조각 079999_zzzzzzzzzzzzleft3.js — 「~해 주세요」로 남아 있던 카드의 실행 셋째(구문 js/auto 01_effects_world_zzzzzzzmore3) ── */
  /* 12-23 망령 「손으로 남은거 못해본 것 다 해봐」. */

  /* 문턱을 넘어서: 준비된 [혼령] 적마다 같은 장소의 [인간형] 적 모두에게 제 피해값만큼(수를 먼저 다 세고 한꺼번에). */
  function effectFoesOnFoes(table, seat, item, effect) {
    const onBoard = table.enemies.filter((enemy) => enemy.at);
    const strikers = onBoard.filter((enemy) => !enemy.exhausted && hasTraitCode(enemy.code, effect.from));
    const hits = onBoard
      .filter((enemy) => hasTraitCode(enemy.code, effect.to))
      .map((enemy) => ({
        enemy,
        count: strikers.filter((one) => one.at === enemy.at && one !== enemy).reduce((sum, one) => sum + enemyStrike(table, one).damage, 0),
      }))
      .filter((hit) => hit.count > 0);
    hits.forEach(({ enemy, count }) => {
      autoLog(table, '「' + nameOf(item.code) + '」 — 「' + nameOf(enemy.code) + '」에게 피해 ' + count + '.');
      hurtEnemy(table, seat || seatList(table)[0], enemy, count);
    });
  }

  /* 라 치카 로하: 내 미니 카드를 그림자 속에 — 주머니 차원문(077_decide portalOut)과 달리 카드는 남고, 다음 차례 시작에 있던 장소로. */
  function effectShadeIn(table, seat, item) {
    const from = seat.at;
    effectPortalIn(table, seat, item);
    seat.portalFrom = from;
  }

  function shadeOut(table, seat) {
    const back = placeOf(table, seat.portalFrom);
    delete seat.portal;
    delete seat.portalFrom;
    if (back && back.revealed) {
      seat.at = back.uid;
      autoLog(table, seat.name + ': 그림자에서 나와 「' + placeWord(back) + '」(으)로 돌아왔어요.');
    } else {
      autoLog(table, seat.name + ': 있던 장소로 돌아갈 수 없어요 — 판 위 띠에서 공개된 장소를 골라 나오세요.');
    }
  }

  /* 실책: 그 장소의 조사자끼리 피해를 나누는 꼴 모두(고르게 나눈 것부터). 하나하나 누르지 않고 한 번에 고른다. */
  function splitsOf(total, people) {
    if (people === 1) {
      return [[total]];
    }
    return Array.from({ length: total + 1 }, (none, mine) => splitsOf(total - mine, people - 1).map((rest) => [mine].concat(rest))).flat();
  }

  function effectShareHurt(table, seat, item, effect) {
    const place = placesWith(table, effect.codes)[0];
    const people = place ? standingSeats(table).filter((one) => one.at === place.uid) : [];
    if (!people.length || effect.count < 1) {
      autoLog(table, '「' + nameOf(item.code) + '」 — ' + (people.length ? '나눌 피해가 없어요.' : '거기 있는 조사자가 없어요.'));
      return;
    }
    const spread = (split) => Math.max(...split) - Math.min(...split);
    const splits = splitsOf(effect.count, people.length).sort((one, other) => spread(one) - spread(other));
    const options = splits.map((split) => ({
      text: people
        .map((one, at) => (split[at] ? one.name + ' ' + split[at] : ''))
        .filter(Boolean)
        .join(' · '),
      effects: people.flatMap((one, at) => (split[at] ? [{ op: 'hurtSeat', id: one.id, count: split[at] }] : [])),
    }));
    askOne(table, seatList(table)[0], item, options, '');
  }

  function effectHurtSeat(table, seat, item, effect) {
    const one = table.seats[effect.id];
    runEffects(table, one, item, [{ op: 'damage', by: effect.count }]);
  }

  /* 데위 이라완 박사: 공허를 주인 덱에 섞고 하나마다 자원 1. */
  function effectHollowTwinsHome(table, seat, item) {
    const list = table.hollows || [];
    const codes = Array.from(new Set(seat.hand)).filter((code) => list.some((one) => sameCard(one.code, code)));
    const options = codes.map((code) => ({
      text: '「' + nameOf(code) + '」 공개',
      tile: { card: code, owner: seat.id },
      effects: [{ op: 'hollowsToDeck', uids: list.filter((one) => sameCard(one.code, code)).map((one) => one.uid) }],
    }));
    askOne(table, seat, item, options, '손의 카드와 같은 공허가 없어요.');
  }

  function effectHollowHome(table, seat, item) {
    const options = (table.hollows || []).map((one) => ({
      text: '「' + nameOf(one.code) + '」 — ' + hollowWho(table, one),
      tile: { card: one.code, owner: one.owner },
      effects: [{ op: 'hollowsToDeck', uids: [one.uid] }],
    }));
    askOne(table, seat, item, options, '따로 둔 공허가 없어요.');
  }

  function effectHollowsToDeck(table, seat, item, effect) {
    const list = (table.hollows || []).filter((one) => effect.uids.includes(one.uid));
    const moved = list.filter((one) => {
      const owner = table.seats[one.owner] || seat;
      if (mixBarred(table, owner, [one.code])) {
        return false;
      }
      owner.deck = shuffle(owner.deck.concat(one.code));
      return true;
    });
    table.hollows = (table.hollows || []).filter((one) => !moved.includes(one));
    seat.resources += moved.length;
    autoLog(table, seat.name + ': 공허 ' + moved.length + '장을 주인 덱에 섞고 자원 ' + moved.length + '을(를) 얻었어요.');
  }

  /* 버섯 군락: 추격 중인 채로 공격(판에 나오지 않는다). */
  function effectPursuitStrike(table, seat, item, effect) {
    const options = pursuitPick(table, effect.stat, effect.dir).map((enemy) => ({
      text: '「' + nameOf(enemy.code) + '」',
      tile: { card: enemy.code },
      effects: [{ op: 'pursuitStrikeBy', uid: enemy.uid }],
    }));
    if (options.length) {
      askOne(table, seat, item, options, '');
    }
  }

  function effectPursuitStrikeBy(table, seat, item, effect) {
    const enemy = (table.pursuit || []).find((one) => one.uid === effect.uid);
    if (enemy) {
      enemyHits(table, enemy, seat);
    }
  }

  /* 클로버 클럽 라운지: 덱 맨 위가 [조력자] 자산이면 들일지 고르고, 아니면 뽑는다. */
  function effectTopAllyOrDraw(table, seat, item, effect) {
    const code = seat.deck[0];
    if (!code || (MKH.data.card(code) || {}).type_code !== 'asset' || !hasTraitCode(code, effect.trait)) {
      runEffects(table, seat, item, [{ op: 'draw', count: 1 }]);
      return;
    }
    askOne(
      table,
      seat,
      item,
      [
        { text: '「' + nameOf(code) + '」 플레이 영역에', tile: { card: code }, effects: [{ op: 'topOf', who: seat.id, what: '들이기', code }] },
        { text: '「' + nameOf(code) + '」 맨 위에 그대로', tile: { card: code }, effects: [{ op: 'ignoreNote', why: '맨 위에 그대로' }] },
      ],
      '',
    );
  }

  /* 덱 하나의 맨 위 카드: who = 조사자 id | 조우 | 탐사. */
  function topDeck(table, who) {
    const shared = { 조우: () => table.enc.deck, 탐사: () => pileOf(table, '탐사') }[who];
    return shared ? shared() : table.seats[who].deck;
  }

  const TOP_DOES = {
    들이기: (table, seat, item, code) => {
      putInPlay(table, seat, withCustomBonus(seat, playItem(table, code)));
      moveLog(table, seat.name + ': 덱 맨 위의 「' + nameOf(code) + '」을(를) 플레이 영역에 놓았어요.', code, { seat });
    },
    버리기: (table, seat, item, code, owner) => {
      discardPileOf(table, owner || seat, code).push(code);
      moveLog(table, seat.name + ': 맨 위의 「' + nameOf(code) + '」을(를) 버렸어요.', code, { seat });
    },
    밑에: (table, seat, item, code, owner) => {
      item.attached = (item.attached || []).concat({ code, owner: owner.id, hidden: true });
      log(table, owner.name + '의 덱 맨 위 카드를 「' + nameOf(item.code) + '」 밑에 놓았어요(밑 ' + item.attached.length + '장).');
    },
  };

  function effectTopOf(table, seat, item, effect) {
    const deck = topDeck(table, effect.who);
    if (deck[0] !== effect.code) {
      return;
    }
    deck.shift();
    TOP_DOES[effect.what](table, seat, item, effect.code, table.seats[effect.who]);
  }

  /* 덱 고르기 → 본 카드를 어떻게 할지(두 번 고른다 — 보기 전에는 무엇인지 모른다). */
  function askTopDeck(table, seat, item, whos, what) {
    const names = { 조우: '조우 덱', 탐사: '탐사 덱' };
    const options = whos
      .filter((who) => topDeck(table, who).length)
      .map((who) => ({ text: names[who] || table.seats[who].name + '의 덱', effects: [{ op: 'topLook', who, what }] }));
    askOne(table, seat, item, options, '볼 덱이 없어요.');
  }

  function effectTopLook(table, seat, item, effect) {
    const [code] = topDeck(table, effect.who);
    const keep = { text: '「' + nameOf(code) + '」 맨 위에 그대로', tile: { card: code }, effects: [{ op: 'ignoreNote', why: '맨 위에 그대로' }] };
    const does = { text: '「' + nameOf(code) + '」 ' + (effect.what === '밑에' ? '밑에 놓기' : effect.what), tile: { card: code } };
    const barred = effect.what === '밑에' && isWeakness(code);
    pushDecide(table, seat, item, {
      left: 1,
      options: (barred ? [] : [Object.assign(does, { effects: [{ op: 'topOf', who: effect.who, what: effect.what, code }] })])
        .concat(keep)
        .map((option) => Object.assign({ manual: false }, option)),
    });
  }

  function effectAnyTopUnder(table, seat, item, effect) {
    if ((item.attached || []).length >= effect.limit) {
      log(table, '알림 — 「' + nameOf(item.code) + '」 밑에는 ' + effect.limit + '장까지예요.');
      return;
    }
    askTopDeck(
      table,
      seat,
      item,
      standingSeats(table).map((one) => one.id),
      '밑에',
    );
  }

  /* 탐사대 야영지: 본 카드 가운데 n장까지 맨 밑으로, 나머지는 섞어 위에. */
  function effectSinkTop(table, seat, item, effect) {
    if (effect.count < 1) {
      return;
    }
    const names = { 조우: '조우 덱', 탐사: '탐사 덱' };
    const options = ['탐사', '조우']
      .filter((who) => topDeck(table, who).length)
      .map((who) => ({ text: names[who] + ' 위 ' + effect.count + '장', effects: [{ op: 'sinkPick', who, left: effect.sink, seen: effect.count }] }));
    askOne(table, seat, item, options, '볼 덱이 없어요.');
  }

  function effectSinkPick(table, seat, item, effect) {
    const deck = topDeck(table, effect.who);
    if (effect.code !== undefined) {
      deck.push(...deck.splice(deck.slice(0, effect.seen + 1).indexOf(effect.code), 1));
    }
    const seen = deck.slice(0, effect.seen);
    const done = { op: 'sinkDone', who: effect.who, seen: seen.length };
    if (!effect.left || !seen.length) {
      effectSinkDone(table, seat, item, done);
      return;
    }
    const options = Array.from(new Set(seen)).map((code) => ({
      text: '「' + nameOf(code) + '」 맨 밑으로',
      tile: { card: code },
      effects: [Object.assign({}, effect, { code, left: effect.left - 1, seen: effect.seen - 1 })],
    }));
    pushDecide(table, seat, item, {
      left: 1,
      options: options.concat({ text: '그만 — 나머지는 섞어 위에', effects: [done] }).map((option) => Object.assign({ manual: false }, option)),
    });
  }

  function effectSinkDone(table, seat, item, effect) {
    const deck = topDeck(table, effect.who);
    deck.unshift(...shuffle(deck.splice(0, effect.seen)));
    autoLog(table, seat.name + ': 본 카드 가운데 나머지 ' + effect.seen + '장을 섞어 덱 위에 돌려놓았어요.');
  }

  /* 안쪽 방: 공개한 카드 가운데 장소가 아닌 것을 골라 뽑고, 탐사 덱을 섞는다. */
  function effectExploreDraw(table, seat, item, effect) {
    const deck = topDeck(table, '탐사');
    const seen = deck.slice(0, effect.count);
    const pool = seen.filter((code) => (MKH.data.card(code) || {}).type_code !== 'location');
    log(table, seat.name + ': 탐사 덱 위 ' + seen.length + '장을 공개했어요 — ' + seen.map((code) => '「' + nameOf(code) + '」').join(' · '));
    if (!pool.length) {
      deck.splice(0, deck.length, ...shuffle(deck));
      return;
    }
    const options = pool.map((code) => ({
      text: '「' + nameOf(code) + '」 뽑기',
      tile: { card: code },
      effects: [{ op: 'exploreTake', code, rest: pool, left: effect.draw - 1 }],
    }));
    askOne(table, seat, item, options, '');
  }

  function effectExploreTake(table, seat, item, effect) {
    const deck = topDeck(table, '탐사');
    const rest = effect.rest.slice();
    rest.splice(rest.indexOf(effect.code), 1);
    deck.splice(deck.indexOf(effect.code), 1);
    if (effect.left > 0 && rest.length) {
      const options = rest
        .map((code) => ({
          text: '「' + nameOf(code) + '」도 뽑기',
          tile: { card: code },
          effects: [{ op: 'exploreTake', code, rest, left: effect.left - 1 }],
        }))
        .concat({ text: '그만', effects: [{ op: 'mixExplore' }] });
      pushDecide(table, seat, item, { left: 1, options: options.map((option) => Object.assign({ manual: false }, option)) });
    } else {
      effectMixExplore(table);
    }
    drawThisFor(table, seat, effect.code);
  }

  function effectMixExplore(table) {
    const deck = topDeck(table, '탐사');
    deck.splice(0, deck.length, ...shuffle(deck));
  }

  /* 장소가 얻고 잃은 특성(079999_zzzzzzzzzrest shiftTraits 가 늘 붙는 것과 함께 다시 센다). 짧은 것은 다음 조사 단계가 시작될 때까지. */
  function traitsPinned(table, place) {
    const live = (place.traitPins || []).filter(
      (pin) => pin.round === undefined || table.round === pin.round || (table.round === pin.round + 1 && !table.phase),
    );
    if (place.traitPins && live.length !== place.traitPins.length) {
      place.traitPins = live;
    }
    live.forEach((pin) => {
      const field = pin.gain ? 'traitsMore' : 'traitsLess';
      place[field] = (place[field] || []).concat(pin.trait);
    });
  }

  const placeTrait = thatPlace((table, seat, place, effect) => {
    const pin = { gain: effect.gain, trait: effect.trait };
    place.traitPins = (place.traitPins || []).concat(effect.short ? Object.assign(pin, { round: table.round }) : pin);
    shiftTraits(table);
    autoLog(
      table,
      '「' +
        placeWord(place) +
        '」 — [' +
        MKH.data.traitName(effect.trait) +
        '] 특성을 ' +
        (effect.gain ? '얻었어요' : '잃었어요') +
        (effect.short ? '(다음 조사 단계까지)' : '') +
        '.',
    );
  });

  Object.assign(CARD_EFFECTS, {
    foesOnFoes: effectFoesOnFoes,
    shadeIn: effectShadeIn,
    shareHurt: effectShareHurt,
    hurtSeat: effectHurtSeat,
    hollowTwinsHome: effectHollowTwinsHome,
    hollowHome: effectHollowHome,
    hollowsToDeck: effectHollowsToDeck,
    pursuitStrike: effectPursuitStrike,
    pursuitStrikeBy: effectPursuitStrikeBy,
    topAllyOrDraw: effectTopAllyOrDraw,
    anyTopPeek: (table, seat, item) => askTopDeck(table, seat, item, ['조우', '탐사'].concat(standingSeats(table).map((one) => one.id)), '버리기'),
    anyTopUnder: effectAnyTopUnder,
    topLook: effectTopLook,
    topOf: effectTopOf,
    sinkTop: effectSinkTop,
    sinkPick: effectSinkPick,
    sinkDone: effectSinkDone,
    exploreDraw: effectExploreDraw,
    exploreTake: effectExploreTake,
    mixExplore: effectMixExplore,
    placeTrait,
    mixAllDecks: (table) => {
      seatList(table).forEach((one) => (one.deck = shuffle(one.deck)));
      autoLog(table, '조사자마다 덱을 섞었어요.');
    },
  });

  Object.assign(IF_CHECKS, {
    supplyMine: (table, seat, cond) => NEEDS.needSupply(table, {}, { name: cond.name }, seat),
  });

  Object.assign(COUNT_OF, {
    '내 장소 준비된 적': (table, seat) => table.enemies.filter((enemy) => enemy.at && enemy.at === seat.at && !enemy.exhausted).length,
  });
