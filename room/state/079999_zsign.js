  /* ── 조각 079999_zsign.js — 고대 표식 효과와 조사자 능력의 남은 일(구문 01_effects_world_zsign) ── */
  /* 12-22 10:50 망령 「차례대로 전부」: 짐 컬버(해골로 보기) · 어맨다 샤프(밑 카드 두 배) · 리타 영(한도 풀기) · 아미나 지단(파멸 옮기기) …. */
  function effectTokenAs(table, seat, item, effect) {
    if (table.test) {
      table.test.readAs = { from: 'elder_sign', to: effect.to };
      log(table, seat.name + ': 이 토큰을 ' + tokenName(effect.to) + '(으)로 봐요.');
    }
  }

  /* 올린 카드 한 장만 아이콘을 한 번 더 센다(test.twice — 카드 번호 하나가 카드 한 장). */
  function effectIconTwice(table, seat, item, effect) {
    if (!table.test) {
      tell(table, item, '판정 중일 때만 돼요.');
      return;
    }
    const mine = committedCards(table)
      .filter(([owner]) => owner === seat)
      .map(([, code]) => code);
    const codes = Array.from(new Set(effect.beneath ? [].concat(seat.beneath || []) : mine));
    const options = codes.map((code) => ({
      text: '「' + nameOf(code) + '」',
      tile: { card: code, owner: seat.id },
      effects: [{ op: 'iconTwiceAt', code }],
    }));
    askOne(table, seat, item, options, '아이콘을 두 배로 할 카드가 없어요.');
  }

  function twiceIcons(test, iconSkill) {
    return (test.twice || []).reduce((sum, code) => sum + iconsOf(code, iconSkill), 0);
  }

  /* 내 장소에 있는 카드들(적 · 조사자들의 플레이 · 위협 영역 — 장소 자신은 빼고). */
  function doomSpots(table, seat) {
    const foes = table.enemies.filter((enemy) => enemy.at === seat.at).map((enemy) => ({ holder: enemy, tile: { enemy: enemy.uid } }));
    const cards = seatsNear(table, seat, '같은 장소').flatMap((owner) =>
      owner.play.concat(owner.threat).map((card) => ({ holder: card, tile: { card: card.code, owner: owner.id } })),
    );
    return foes.concat(cards);
  }

  function effectDoomShift(table, seat, item) {
    const options = doomSpots(table, seat)
      .filter((one) => one.holder.doom > 0)
      .map((one) => ({
        text: '「' + nameOf(one.holder.code) + '」에서 (파멸 ' + one.holder.doom + ')',
        tile: one.tile,
        effects: [{ op: 'doomShiftTo', from: one.holder.uid }],
      }));
    askOne(table, seat, item, options, '내 장소에 파멸이 놓인 카드가 없어요.');
  }

  function effectDoomShiftTo(table, seat, item, effect) {
    const options = doomSpots(table, seat)
      .filter((one) => one.holder.uid !== effect.from)
      .map((one) => ({
        text: '「' + nameOf(one.holder.code) + '」(으)로',
        tile: one.tile,
        effects: [{ op: 'doomShiftAt', from: effect.from, to: one.holder.uid }],
      }));
    askOne(table, seat, item, options, '파멸을 받을 다른 카드가 없어요.');
  }

  function effectDoomShiftAt(table, seat, item, effect) {
    const spots = doomSpots(table, seat).map((one) => one.holder);
    const from = spots.find((holder) => holder.uid === effect.from);
    const to = spots.find((holder) => holder.uid === effect.to);
    if (from && to) {
      const count = from.doom || 0;
      to.doom = (to.doom || 0) + count;
      from.doom = 0;
      log(table, seat.name + ': 「' + placeWord(from) + '」의 파멸 ' + count + '을(를) 「' + placeWord(to) + '」(으)로 옮겼어요.');
    }
  }

  function effectDiscardKeep(table, seat, item) {
    const options = Array.from(new Set(seat.discard)).map((code) => ({
      text: '「' + nameOf(code) + '」 남기기',
      tile: { card: code, owner: seat.id },
      effects: [{ op: 'discardKeepAt', code }],
    }));
    askOne(table, seat, item, options, '버린 더미가 비었어요.');
  }

  function effectDiscardKeepAt(table, seat, item, effect) {
    const at = seat.discard.lastIndexOf(effect.code);
    if (at < 0) {
      return;
    }
    const [kept] = seat.discard.splice(at, 1);
    if (mixBarred(table, seat, seat.discard)) {
      seat.discard.push(kept);
      return;
    }
    seat.deck.push(...seat.discard);
    seat.discard = [kept];
    shuffle(seat.deck);
    moveLog(table, seat.name + ': 「' + nameOf(kept) + '」만 남기고 버린 더미를 덱에 섞었어요.', kept);
  }

  function effectUnderToHand(table, seat, item, effect) {
    const holder = seat.play.find((card) => effect.codes.includes(card.code));
    const options = ((holder && holder.attached) || []).map((entry, at) => ({
      text: '「' + nameOf(entry.code) + '」',
      tile: { card: entry.code, owner: entry.owner || seat.id },
      effects: [{ op: 'underToHandAt', uid: holder.uid, at }],
    }));
    askOne(table, seat, item, options, '밑에 카드가 없어요.');
  }

  function effectUnderToHandAt(table, seat, item, effect) {
    const holder = zoneItem(seat, 'play', effect.uid);
    const [entry] = holder ? holder.attached.splice(effect.at, 1) : [];
    const owner = entry && (table.seats[entry.owner] || seat);
    if (owner) {
      owner.hand.push(entry.code);
      moveLog(table, owner.name + ': 「' + nameOf(entry.code) + '」을(를) 손으로 가져왔어요.', entry.code);
    }
  }

  /* 시나리오 카드(장소 · 적 · 주요사건 · 주요목적)에 붙은 내 카드. 꺼내면 붙어 있던 줄에서 빠진다. */
  function myLaidCards(table, seat, here = false) {
    const holders = table.places
      .filter((place) => !here || place.uid === seat.at)
      .map((place) => ({ list: place.attach || [], host: place.code }))
      .concat((here ? [] : table.enemies).map((enemy) => ({ list: enemy.attached || [], host: enemy.code })))
      .concat((here ? [] : ['agenda', 'act']).map((name) => table[name] || {}).map((deck) => ({ list: deck.attached || [], host: '' })));
    return holders.flatMap(({ list, host }) => list.filter((entry) => entry.owner === seat.id).map((entry) => ({ list, entry, host })));
  }

  function effectLaidBack(table, seat, item, effect) {
    const options = myLaidCards(table, seat, effect.here).map(({ entry, host }, at) => ({
      text: '「' + nameOf(entry.code) + '」' + (host ? ' (' + nameOf(host) + ')' : ''),
      tile: { card: entry.code, owner: seat.id },
      effects: [{ op: 'laidBackAt', at, here: effect.here }],
    }));
    askOne(table, seat, item, options, '시나리오 카드에 붙은 내 카드가 없어요.');
  }

  function effectLaidBackAt(table, seat, item, effect) {
    const one = myLaidCards(table, seat, effect.here)[effect.at];
    if (one) {
      one.list.splice(one.list.indexOf(one.entry), 1);
      seat.hand.push(one.entry.code);
      moveLog(table, seat.name + ': 「' + nameOf(one.entry.code) + '」을(를) 손으로 되돌렸어요.', one.entry.code);
    }
  }

  function effectReadyCode(table, seat, item, effect) {
    seat.play
      .filter((card) => card.exhausted && effect.codes.includes(card.code))
      .forEach((card) => {
        card.exhausted = false;
        log(table, seat.name + ': 「' + nameOf(card.code) + '」을(를) 준비했어요.');
      });
  }

  /* ── 웬디 애덤스(파도에 떠밀려온 증표) — 적에 봉인한 축복 · 저주(enemy.sealed) ── */
  function effectSealFoe(table, seat, item, effect) {
    const enemy = testedEnemy(table);
    if (!enemy || isElite(enemy)) {
      tell(table, item, '정예가 아닌 적을 회피한 뒤에만 돼요.');
      return;
    }
    if (effect.drawn) {
      wishSeal(table, 'enemy:' + enemy.uid, effect.tokens);
      log(table, seat.name + ': 이 판정에 나온 축복 · 저주는 판정이 끝날 때 「' + nameOf(enemy.code) + '」에 봉인돼요.');
      return;
    }
    const options = effect.tokens
      .filter((token) => table.bag.includes(token))
      .map((token) => ({ text: tokenName(token) + ' 봉인', effects: [{ op: 'sealFoeAt', uid: enemy.uid, token }] }));
    askOne(table, seat, item, options, '주머니에 축복 · 저주가 없어요.');
  }

  function sealFoeWith(table, seat, enemy, tokens) {
    if (tokens.length) {
      enemy.sealed = (enemy.sealed || []).concat(tokens);
      log(table, seat.name + ': 「' + nameOf(enemy.code) + '」에 ' + tokens.map(tokenName).join(' · ') + '을(를) 봉인했어요.');
    }
  }

  function effectSealFoeAt(table, seat, item, effect) {
    const enemy = table.enemies.find((one) => one.uid === effect.uid);
    if (enemy && table.bag.includes(effect.token)) {
      table.bag.splice(table.bag.indexOf(effect.token), 1);
      sealFoeWith(table, seat, enemy, [effect.token]);
    }
  }

  function effectFoeSealUse(table, seat, item, effect) {
    const marks = ['bless', 'curse'];
    const options = table.enemies.flatMap((enemy) =>
      marks
        .filter((token) => (enemy.sealed || []).includes(token))
        .map((token) => ({
          text: '「' + nameOf(enemy.code) + '」 (' + tokenName(token) + ')',
          tile: { enemy: enemy.uid },
          effects: [{ op: 'foeSealUseAt', uid: enemy.uid, token, how: effect.how }],
        })),
    );
    askOne(table, seat, item, options, '축복 · 저주가 봉인된 적이 없어요.');
  }

  function effectFoeSealUseAt(table, seat, item, effect) {
    const enemy = table.enemies.find((one) => one.uid === effect.uid);
    const at = enemy ? (enemy.sealed || []).indexOf(effect.token) : -1;
    if (at < 0) {
      return;
    }
    enemy.sealed.splice(at, 1);
    const inTest = effect.how === '이 판정에' && table.test;
    (inTest ? table.drawn : table.bag).push(effect.token);
    if (effect.how.endsWith('소진')) {
      enemy.exhausted = true;
    } else if (effect.how.endsWith('-1')) {
      enemy.doom = Math.max(0, (enemy.doom || 0) - 1);
    }
    log(table, seat.name + ': 「' + nameOf(enemy.code) + '」에 봉인한 ' + tokenName(effect.token) + '을(를) 썼어요.');
  }

  Object.assign(IF_CHECKS, {
    struckNow: (table, seat) => seat.struckRound === table.round,
    farFromStart: (table, seat, cond) => {
      const start = placeOf(table, seat.roundAt || table.startedAt);
      const steps = start && seat.at ? distancesFrom(table, [start]).get(seat.at) : 0;
      return (steps === undefined ? cond.count : steps) >= cond.count;
    },
  });

  Object.assign(CARD_EFFECTS, {
    tokenAs: effectTokenAs,
    iconTwice: effectIconTwice,
    iconTwiceAt: (table, seat, item, effect) => table.test && (table.test.twice = (table.test.twice || []).concat(effect.code)),
    limitOff: (table, seat) => {
      seat.limitOff = table.round;
      log(table, seat.name + ': 이번 라운드 동안 조사자 능력의 횟수를 세지 않아요.');
    },
    doomShift: effectDoomShift,
    doomShiftTo: effectDoomShiftTo,
    doomShiftAt: effectDoomShiftAt,
    discardKeep: effectDiscardKeep,
    discardKeepAt: effectDiscardKeepAt,
    underToHand: effectUnderToHand,
    underToHandAt: effectUnderToHandAt,
    laidBack: effectLaidBack,
    laidBackAt: effectLaidBackAt,
    discoverHere: (table, seat, item) => effectDiscoverAt(table, seat, item, { uid: (hereOf(table, item) || {}).uid }),
    readyCode: effectReadyCode,
    sealFoe: effectSealFoe,
    sealFoeAt: effectSealFoeAt,
    foeSealUse: effectFoeSealUse,
    foeSealUseAt: effectFoeSealUseAt,
  });
