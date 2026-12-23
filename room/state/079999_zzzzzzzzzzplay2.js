  /* ── 조각 079999_zzzzzzzzzzplay2.js — 「참고」로만 알리던 플레이어 카드 둘째 묶음: 손 · 덱에서 들이기, 장소 · 파멸, 차례대로 고르기(구문 js/auto 01_effects_world_zzzzzzoplay) ── */
  /* 12-23 14:38 망령 「손으로 남은거 못해본 것 다 해봐」. */

  Object.assign(IF_CHECKS, {
    upgraded: (table, seat, cond, item) => Boolean((customOf(seat, item.code).options[cond.index] || {}).open),
    parleyLost: (table, seat) => Boolean((table.lastTest || {}).parley && table.lastTest.failed && table.lastTest.seat === seat.id),
    tokensShown: (table, seat, cond) => ((table.lastTest || {}).tokens || []).filter((token) => cond.tokens.includes(token)).length >= cond.count,
    drawnByOther: (table, seat) => Boolean(table.lastDrawn && table.lastDrawn.seat !== seat.id),
    laidOut: (table, seat, cond, item) => (selfSpot(table, item) || {}).kind === 'attached',
  });

  const factionsOf = (code) => {
    const card = MKH.data.card(code) || {};
    return [card.faction_code, card.faction2_code, card.faction3_code].filter(Boolean);
  };

  /* 재빠른 대응: 적이 내 장소에 들어온 바로 뒤에 내니, 이미 건 교전을 풀어 그 자리에 남긴다. */
  function noteArrivals(before, after) {
    const came = after.enemies.filter((enemy) => {
      const was = before.enemies.find((one) => one.uid === enemy.uid);
      return !was || was.at !== enemy.at;
    });
    if (came.length) {
      after.lastCame = came.map((enemy) => enemy.uid);
    }
  }

  function effectLetCome(table, seat) {
    table.enemies
      .filter((enemy) => (table.lastCame || []).includes(enemy.uid) && enemy.at === seat.at)
      .forEach((enemy) => {
        enemy.engaged = enemy.engaged === seat.id ? '' : enemy.engaged;
      });
  }

  /* 유물 발굴: 연 판정에 자산을 걸어 두고(table.dug) 성공하면 들인다. */
  function effectDigPick(table, seat, item, effect) {
    const already = effect.first ? [] : table.dug || [];
    table.dug = already;
    const held = seat.hand.slice();
    already.forEach((code) => held.splice(held.indexOf(code), 1));
    const fits = (code) => (MKH.data.card(code) || {}).type_code === 'asset' && factionsOf(code).includes(effect.faction);
    const options = Array.from(new Set(held.filter(fits))).map((code) => ({
      text: '「' + nameOf(code) + '」 (난이도 +' + Math.max(0, Number(MKH.data.card(code).cost) || 0) + ')',
      tile: { card: code, owner: seat.id },
      effects: [{ op: 'digAt', code, faction: effect.faction, left: effect.left - 1 }],
    }));
    const stop = already.length ? [STOP_OPTION] : [];
    if (options.length || !already.length) {
      askInTest(table, seat, item, options.length ? options.concat(stop) : [], '손에 그런 자산이 없어요.');
    }
  }

  function effectDigAt(table, seat, item, effect) {
    const cost = Math.max(0, Number(MKH.data.card(effect.code).cost) || 0);
    table.test.difficulty = (table.dug.length ? table.test.difficulty : 0) + cost;
    table.dug = table.dug.concat(effect.code);
    autoLog(table, seat.name + ': 「' + nameOf(effect.code) + '」을(를) 걸었어요 — 이 조사의 난이도 ' + table.test.difficulty + '.');
    if (effect.left > 0) {
      effectDigPick(table, seat, item, { faction: effect.faction, left: effect.left, first: false });
    }
  }

  function effectDigOut(table, seat, item) {
    (table.dug || []).forEach((code) => {
      if (seat.hand.includes(code)) {
        effectPutTake(table, seat, item, { code, owner: seat.id, pile: 'hand', cost: 0, after: '', then: [] });
        if (hasTraitCode(code, 'Relic')) {
          effectDraw(table, seat, item, { count: 1 });
        }
      }
    });
    delete table.dug;
  }

  /* 관찰하기 좋은 위치: 방금 공개된 장소를 골라 장막 -1(지금 차례까지) 뒤, 다른 장소의 단서 하나를 그리로. */
  function effectVantage(table, seat, item) {
    const options = table.places
      .filter((place) => place.revealed)
      .map((place) => ({ text: placeWord(place), tile: { place: place.uid }, effects: [{ op: 'vantageAt', uid: place.uid }] }));
    askOne(table, seat, item, options, '공개된 장소가 없어요.');
  }

  function effectVantageAt(table, seat, item, effect) {
    const to = placeOf(table, effect.uid);
    to.shroudBy = (to.shroudBy || 0) - 1;
    table.shroudBacks = (table.shroudBacks || []).concat({ uid: to.uid, by: 1, until: '차례' });
    autoLog(table, '「' + placeWord(to) + '」의 장막값 −1 (차례 끝까지).');
    const options = table.places
      .filter((place) => place !== to && place.revealed && place.clues > 0)
      .map((place) => ({
        text: '「' + placeWord(place) + '」의 단서 1을 옮기기',
        tile: { place: place.uid },
        effects: [{ op: 'clueMoved', from: place.uid, to: to.uid }],
      }));
    if (options.length) {
      askOne(table, seat, item, options.concat(STOP_OPTION), '');
    }
  }

  /* 「신세 진 건 갚으셔야지?」: 고른 카드를 내 손으로 빌려 와 바로 낸다(비용은 냄 · 행동 없이). 내면 둘 다 카드 1장, 판을 떠나면 주인에게. */
  function effectBorrowHand(table, seat, item) {
    const options = standingSeats(table)
      .filter((other) => other !== seat)
      .flatMap((other) =>
        Array.from(new Set(other.hand))
          .filter((code) => !isWeakness(code) && ['asset', 'event'].includes((MKH.data.card(code) || {}).type_code))
          .map((code) => ({
            text: other.name + '의 「' + nameOf(code) + '」',
            tile: { card: code, owner: other.id },
            effects: [{ op: 'borrowCard', code, from: other.id }],
          })),
      );
    askOne(table, seat, item, options.length ? options.concat(STOP_OPTION) : [], '다른 조사자의 손에 낼 만한 카드가 없어요.');
  }

  function effectBorrowCard(table, seat, item, effect) {
    const owner = table.seats[effect.from];
    if (!owner.hand.includes(effect.code)) {
      return;
    }
    pickFromHand(table, owner, effect.code);
    seat.hand.push(effect.code);
    seat.nextCuts = (seat.nextCuts || []).concat({ by: 0, type: '', traits: [], from: item.code, free: true, code: effect.code });
    seat.loaned = (seat.loaned || []).concat({ code: effect.code, from: owner.id });
    log(
      table,
      '알림 — ' +
        seat.name +
        ': ' +
        owner.name +
        '의 「' +
        nameOf(effect.code) +
        '」을(를) 들었어요. 손에서 눌러 내 주세요(안 내면 차례 끝에 돌아가요).',
    );
  }

  function settleLoaned(table, seat, code) {
    const loan = (seat.loaned || []).find((one) => one.code === code);
    if (!loan) {
      return;
    }
    const owner = table.seats[loan.from];
    seat.loaned = seat.loaned.filter((one) => one !== loan);
    const at = seat.discard.lastIndexOf(code);
    const asset = seat.play.findLast((one) => one.code === code && !one.home);
    if ((MKH.data.card(code) || {}).type_code === 'asset' && asset) {
      asset.home = owner.id;
    } else if (at >= 0) {
      owner.discard.push(...seat.discard.splice(at, 1));
    }
    [seat, owner].forEach((one) => drawCard(table, one, false));
  }

  function returnLoaned(table, seat) {
    (seat.loaned || []).forEach((loan) => {
      if (seat.hand.includes(loan.code)) {
        table.seats[loan.from].hand.push(pickFromHand(table, seat, loan.code));
        log(table, seat.name + ': 내지 않은 「' + nameOf(loan.code) + '」을(를) ' + table.seats[loan.from].name + '에게 돌려줬어요.');
      }
    });
    delete seat.loaned;
  }

  /* 잠깐의 여유. */
  function effectRebury(table, seat, item, effect) {
    const fits = (code) => {
      const card = MKH.data.card(code) || {};
      return ['event', 'skill'].includes(card.type_code) && !(card.xp > 0) && !isWeakness(code);
    };
    const next = effect.left > 1 ? [{ op: 'rebury', left: effect.left - 1, then: effect.then }] : effect.then;
    const options = Array.from(new Set(seat.discard.filter(fits))).map((code) => ({
      text: '「' + nameOf(code) + '」',
      tile: { card: code, owner: seat.id },
      effects: [{ op: 'codeFromDiscard', code, to: '덱에 섞기', all: false }].concat(next),
    }));
    if (options.length) {
      askOne(table, seat, item, options.concat(Object.assign({}, STOP_OPTION, { effects: effect.then })), '');
    } else {
      runEffects(table, seat, item, effect.then);
    }
  }

  /* 진실이 손짓한다: 고른 덮인 장소까지 한 칸씩. 가는 길에 장소를 공개하거나 교전하거나 막히면 거기서 끝난다. */
  function effectTruthWalk(table, seat, item) {
    const far = distancesFrom(table, [placeOf(table, seat.at)]);
    const options = table.places
      .filter((place) => !place.revealed && !isVoid(place) && far.get(place.uid) > 0)
      .map((place) => ({ text: placeWord(place), tile: { place: place.uid }, effects: [{ op: 'truthStep', goal: place.uid }] }));
    askOne(table, seat, item, options, '갈 수 있는 덮인 장소가 없어요.');
  }

  function effectTruthStep(table, seat, item, effect) {
    const goal = placeOf(table, effect.goal);
    const back = goal && distancesFrom(table, [goal]);
    const here = placeOf(table, seat.at);
    const ahead = goal ? neighbors(table, here).filter((place) => back.get(place.uid) === back.get(here.uid) - 1) : [];
    const options = ahead.map((place) => ({
      text: '「' + placeWord(place) + '」(으)로',
      tile: { place: place.uid },
      effects: [{ op: 'truthGo', uid: place.uid, goal: effect.goal }],
    }));
    askOne(table, seat, item, options, '더 갈 길이 없어요.');
  }

  function effectTruthGo(table, seat, item, effect) {
    const from = seat.at;
    const wasOpen = placeOf(table, effect.uid).revealed;
    walkSeat(table, seat, effect.uid);
    const caught = table.enemies.some((enemy) => enemy.at === seat.at && !enemy.exhausted && (enemy.engaged === seat.id || isMassive(enemy)));
    if (seat.at !== from && wasOpen && !caught && seat.at !== effect.goal) {
      effectTruthStep(table, seat, item, { goal: effect.goal });
    }
  }

  /* 열람 후 소각하시오. */
  function effectBurnRead(table, seat, item) {
    const level = (code) => (MKH.data.card(code) || {}).xp;
    const options = handOptions(
      seat,
      item,
      (code) => level(code) >= 0 && level(code) <= 5 && !isWeakness(code),
      (code) => [{ op: 'burnAt', code }],
    );
    askOne(table, seat, item, options, '손에 추방할 카드가 없어요.');
  }

  function effectBurnAt(table, seat, item, effect) {
    exileCard(table, seat, pickFromHand(table, seat, effect.code));
    if ((MKH.data.card(effect.code) || {}).xp >= 2) {
      runEffects(table, seat, item, MKH.auto.parseSteps('지금 주요사건 파멸 -1'));
    }
  }

  function exileCard(table, seat, code) {
    seat.exiled = (seat.exiled || []).concat(code);
    moveLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 추방했어요 — 경험치로 다시 사야 덱에 돌아와요.', code, { seat });
  }

  /* 자취를 쫓아서: 나 → 그 적 사이, 가장 짧은 길 위의 조사자도 적도 없는 장소. */
  const effectTrailClue = picked((table, seat, enemy, effect, item) => {
    const here = placeOf(table, seat.at);
    const there = placeOf(table, enemy.at);
    const near = distancesFrom(table, [here]);
    const back = distancesFrom(table, [there]);
    const options = table.places
      .filter(
        (place) =>
          place !== here && place !== there && !clueBarred(table, place, true) && near.get(place.uid) + back.get(place.uid) === near.get(there.uid),
      )
      .filter((place) => place.clues > 0 && isEmptyPlace(table, place))
      .map((place) => ({
        text: '「' + placeWord(place) + '」에서 단서 ' + effect.count,
        tile: { place: place.uid },
        effects: discoverSteps(place, { count: effect.count, one: true }),
      }));
    askOne(table, seat, item, options, '그 길 위에 단서가 있는 빈 장소가 없어요.');
  });

  /* 아니르니크 갈무리: 방금 버려졌거나 쓰러진 조력자(그때 있던 장소까지 적어 둔다). */
  function noteFallen(before, after) {
    seatList(before).forEach((was) => {
      const now = after.seats[was.id];
      was.play
        .filter((item) => (MKH.data.card(item.code) || {}).type_code === 'asset' && hasTraitCode(item.code, 'Ally'))
        .filter((item) => now && !zoneItem(now, 'play', item.uid) && leftBoard(before, after, item))
        .forEach((item) => (after.fallenAlly = { code: item.code, owner: item.home || was.id, at: was.at }));
    });
  }

  function effectFallenAlly(table, seat, item, effect) {
    const fallen = table.fallenAlly;
    const owner = fallen && table.seats[fallen.owner];
    if (!owner || fallen.at !== seat.at || !owner.discard.includes(fallen.code)) {
      tell(table, item, '방금 내 장소에서 버려진 조력자가 없어요.');
      return;
    }
    if (effect.way === '손으로') {
      owner.discard.splice(owner.discard.lastIndexOf(fallen.code), 1);
      owner.hand.push(fallen.code);
      moveLog(table, owner.name + ': 「' + nameOf(fallen.code) + '」을(를) 손으로 되돌렸어요.', fallen.code, { seat: owner });
    } else {
      effectDraw(table, owner, item, { count: 3 });
    }
    delete table.fallenAlly;
  }

  /* 지원 요청 · 태스크 포스 · 말끔한 잠입: 서로 다른 선택지를 원하는 차례로. 고른 것은 빼고 다시 묻는다(판정이 열렸으면 끝난 뒤에). */
  function effectEachOnce(table, seat, item, effect) {
    const spent = table.enemies.filter((enemy) => enemy.at === seat.at && enemy.exhausted && !(enemy.swarmOf || enemy.isSwarm)).length;
    const left = effect.left === undefined ? { '한 번씩': effect.options.length, '소진된 적마다': spent }[effect.way] : effect.left;
    const many = left === undefined ? parseInt(effect.way, 10) : left;
    if (!many || !effect.options.length) {
      return;
    }
    const can = effect.options.filter((option) =>
      option.effects.filter((one) => one.op === 'forcedCond').every((one) => condMet(table, seat, one.cond, item)),
    );
    if (!can.length) {
      return;
    }
    const options = can.map((option) => ({
      text: option.text,
      effects: option.effects.concat({
        op: 'eachOnceNext',
        way: effect.way,
        left: many - 1,
        options: effect.options.filter((one) => one !== option),
      }),
    }));
    pushDecide(table, seat, item, { options: options.map((option) => Object.assign({ manual: false }, option)).concat(STOP_OPTION), left: 1 });
  }

  function effectEachOnceNext(table, seat, item, effect) {
    const next = Object.assign({}, effect, { op: 'eachOnce' });
    const waits = (table.decides || []).some((entry) => entry.seat === seat.id && entry.code === item.code);
    if (table.test) {
      table.test.thenDo = (table.test.thenDo || []).concat(laterEntry(table, seat, item, { effects: [next] }));
    } else if (waits) {
      table.onceWait = (table.onceWait || []).concat({ seat: seat.id, code: item.code, effect: next });
    } else {
      effectEachOnce(table, seat, item, next);
    }
  }

  /* 앞 선택지가 다시 물은 것(대상 고르기)에 답하고 나면 다음 선택지를 묻는다. */
  function onceWaitSweep(table) {
    const ready = (table.onceWait || []).filter(
      (one) => !table.test && !(table.decides || []).some((entry) => entry.seat === one.seat && entry.code === one.code),
    );
    if (ready.length) {
      table.onceWait = table.onceWait.filter((one) => !ready.includes(one));
      ready.forEach((one) => effectEachOnce(table, table.seats[one.seat], { code: one.code, uid: '' }, one.effect));
    }
  }

  /* 거짓 항복: 적을 고르고, 손의 무기를 1 싸게 들여 그 무기로 그 적과 전투(민첩 · 행동은 쓴다). */
  function effectFeint(table, seat, item, effect) {
    const foes = table.enemies.filter((enemy) => enemy.at === seat.at);
    const cost = (code) => putCost(seat, code, '-' + effect.by, 0);
    const arms = Array.from(new Set(seat.hand)).filter(
      (code) => (MKH.data.card(code) || {}).type_code === 'asset' && hasTraitCode(code, 'Weapon') && cost(code) <= seat.resources,
    );
    const options = foes.map((enemy) => ({
      text: '「' + nameOf(enemy.code) + '」',
      tile: { enemy: enemy.uid },
      effects: [{ op: 'feintArm', enemy: enemy.uid, arms: arms.map((code) => ({ code, cost: cost(code) })) }],
    }));
    askOne(
      table,
      seat,
      item,
      arms.length ? options : [],
      arms.length ? '내 장소에 적이 없어요.' : '손에 낼 수 있는 무기가 없어요(자원을 봐 주세요).',
    );
  }

  function effectFeintArm(table, seat, item, effect) {
    const options = effect.arms.map(({ code, cost }) => ({
      text: '「' + nameOf(code) + '」 (자원 ' + cost + ')',
      tile: { card: code, owner: seat.id },
      effects: [{ op: 'putTake', code, owner: seat.id, pile: 'hand', cost, after: '', then: [{ op: 'feintFight', enemy: effect.enemy }] }],
    }));
    askOne(table, seat, item, options, '');
  }

  function effectFeintFight(table, seat, item, effect) {
    const lend = { free: '그대로', only: '전투만', left: 1, then: [] };
    const options = lendAbilities(item.code, '전투만').map((ability, index) => ({
      text: '이 무기로 전투 — ' + ability.label + ' (행동 1 · 민첩)',
      effects: [
        { op: 'borrowRun', lend, code: item.code, uid: item.uid, index, target: effect.enemy },
        { op: 'testSkill', skill: 'agility' },
      ],
    }));
    if (options.length && seat.actions > 0) {
      askOne(table, seat, item, options.concat(STOP_OPTION), '');
    }
  }
  Object.assign(FREE_WAYS, { 그대로: (effects) => effects });

  function effectLifeline(table, seat, item) {
    const active = table.seats[table.active] || seat;
    const by = active.turnFails || 0;
    active.actions += by;
    log(table, active.name + ': 「' + nameOf(item.code) + '」 — 이번 차례에 실패한 판정 ' + by + '번만큼 행동 +' + by + '.');
  }

  function effectTuckDrawn(table, seat, item) {
    const code = seat.justDrawn;
    if (!code || !seat.hand.includes(code) || isWeakness(code)) {
      tell(table, item, '방금 뽑은(약점 아닌) 카드가 손에 없어요.');
    } else if (tuckTo(table, seat, item, code)) {
      pickFromHand(table, seat, code);
      delete seat.justDrawn;
    }
  }

  /* 월광 의식: 내 장소의 정예 아닌 카드(적 · 장소 · 거기 있는 조사자의 카드). */
  function effectMoonRite(table, seat, item) {
    const near = new Set(
      standingSeats(table)
        .filter((one) => one.at === seat.at)
        .map((one) => one.id),
    );
    const options = doomHolders(table)
      .map((one, at) => ({ one, at }))
      .filter(
        ({ one }) => one.tile.place === seat.at || near.has(one.tile.owner) || (one.tile.enemy && one.holder.at === seat.at && !isElite(one.holder)),
      )
      .map(({ one, at }) => ({
        text: one.text + '의 파멸 ' + one.holder.doom + ' 모두',
        tile: one.tile,
        effects: [{ op: 'doomWipe', at, code: one.holder.code }],
      }));
    askOne(table, seat, item, options, '내 장소에 파멸이 놓인 정예 아닌 카드가 없어요.');
  }

  function effectDoomWipe(table, seat, item, effect) {
    const one = doomHolders(table)[effect.at];
    if (one && one.holder.code === effect.code) {
      log(table, one.text + '의 파멸 ' + one.holder.doom + '을(를) 모두 없앴어요.');
      one.holder.doom = 0;
    }
  }

  /* 해골 만능 열쇠. */
  function effectLayOrLift(table, seat, item) {
    const laid = (selfSpot(table, item) || {}).kind === 'attached';
    runEffects(table, seat, item, MKH.auto.parseSteps(laid ? '이 카드 조종' : '이 카드 내 장소에 붙이기'));
  }

  /* 출입문 돌파: 붙은 카드의 자원(실마리)만큼 장막이 낮다(구문 「부착된 장소 장막값: -자원」). */
  function effectBreachLay(table, seat, item) {
    const place = placeOf(table, seat.at);
    const by = wonBy(table, item);
    const code = place && pullSelf(table, seat, item);
    if (code) {
      place.attach = (place.attach || []).concat({ code, owner: seat.id, res: by });
      autoLog(table, '「' + nameOf(code) + '」을(를) 「' + placeWord(place) + '」에 붙이고 실마리 ' + by + '개를 얹었어요.');
    }
  }

  /* 가장 큰 놈을 노려라: 마법 칸 자산을 하나씩 버리다 멈추면 빈 칸 수로. */
  function effectArcaneBlast(table, seat, item, effect) {
    const empty = Math.max(0, countOf(table, seat, item, '비전 칸') - countOf(table, seat, item, '찬 비전 칸'));
    const go = {
      text: '빈 마법 칸 ' + empty + '개로',
      effects: empty ? MKH.auto.parseSteps(effect.text.replace(/X/g, String(empty))) : [{ op: 'ignoreNote', why: '빈 칸 없음' }],
    };
    const options = seat.play
      .filter((asset) => /Arcane|비전|마법/.test(String((MKH.data.card(asset.code) || {}).real_slot || (MKH.data.card(asset.code) || {}).slot || '')))
      .filter((asset) => !isPermanent(asset.code))
      .map((asset) => ({
        text: '「' + nameOf(asset.code) + '」을(를) 먼저 버리기',
        tile: { card: asset.code, owner: seat.id },
        effects: [{ op: 'arcaneDrop', uid: asset.uid }, effect],
      }));
    askOne(table, seat, item, [go].concat(options), '');
  }

  /* 주문 이벤트의 판정에 더하는 것(금단의 경전 +1 · 에테르 엮기 +2) — 판정이 열리면 한 번. */
  function spellBoostSweep(table) {
    const { test } = table;
    const seat = test && table.seats[test.seat];
    if (!seat || test.boosted) {
      return;
    }
    test.boosted = true;
    if ((MKH.data.card(test.source) || {}).type_code !== 'event' || !hasTraitCode(test.source, 'Spell')) {
      return;
    }
    seat.play
      .filter((asset) => MKH.auto.hasCardRule(asset.code, '주문 이벤트 판정 +1'))
      .forEach((asset) => {
        test.mod += 1;
        autoLog(table, '「' + nameOf(asset.code) + '」 — 주문 이벤트를 푸는 동안 능력치 +1.');
      });
    if (seat.weave && seat.weave.codes.includes(test.source)) {
      test.mod += seat.weave.by;
      autoLog(table, seat.name + ': 「에테르 엮기」 — 이 이벤트를 푸는 동안 능력치 +' + seat.weave.by + '.');
    }
  }

  function noteWoven(table, seat, code) {
    const { weave } = seat;
    if (weave && weave.left > 0 && code !== weave.from && (MKH.data.card(code) || {}).type_code === 'event' && hasTraitCode(code, 'Spell')) {
      weave.left -= 1;
      weave.codes.push(code);
    }
  }

  /* 구문 「손에서 들이기 「…」: …」 — 판정이 끝난 바로 뒤 조건이 맞으면 묻는다(트리스탄 보틀리 · 브리티시 불독). */
  function handPutSweep(before, after) {
    if (
      !before.test ||
      (after.test && after.test === before.test) ||
      !after.lastTest ||
      JSON.stringify(before.lastTest) === JSON.stringify(after.lastTest)
    ) {
      return;
    }
    standingSeats(after).forEach((seat) =>
      Array.from(new Set(seat.hand)).forEach((code) => {
        const line = MKH.auto.handPuts(code).find((one) => one.conds.every((cond) => condMet(after, seat, cond, { code, uid: '' })));
        if (line) {
          pushDecide(
            after,
            seat,
            { code, uid: '' },
            {
              ask: line.why + ' 「' + nameOf(code) + '」을(를) 비용 없이 들일까요?',
              options: [
                {
                  manual: false,
                  text: '비용 없이 들이기',
                  tile: { card: code, owner: seat.id },
                  effects: [{ op: 'putTake', code, owner: seat.id, pile: 'hand', cost: 0, after: '', then: [] }],
                },
                STOP_OPTION,
              ],
              left: 1,
            },
          );
        }
      }),
    );
  }

  /* 비통 · 희락의 언령: 버린 더미에 없으면 그 선택지는 흐리게. */
  Object.assign(DECIDE_CAN, { codeFromDiscard: (table, seat, item, effect) => seat.discard.includes(effect.code) });

  /* 일당: 이 카드를 낸 행동까지(actsSpent 는 조작이 끝날 때 센다). */
  Object.assign(COUNT_OF, { '이번 차례 행동': (table, seat) => (seat.actsSpent || 0) + 1 });

  Object.assign(CARD_EFFECTS, {
    letCome: effectLetCome,
    digPick: effectDigPick,
    digAt: effectDigAt,
    digOut: effectDigOut,
    vantage: effectVantage,
    vantageAt: effectVantageAt,
    borrowHand: effectBorrowHand,
    borrowCard: effectBorrowCard,
    rebury: effectRebury,
    truthWalk: effectTruthWalk,
    truthStep: effectTruthStep,
    truthGo: effectTruthGo,
    burnRead: effectBurnRead,
    burnAt: effectBurnAt,
    trailClue: effectTrailClue,
    fallenAlly: effectFallenAlly,
    eachOnce: effectEachOnce,
    eachOnceNext: effectEachOnceNext,
    weaveBoost: (table, seat, item, effect) => (seat.weave = { left: effect.left, by: effect.by, from: item.code, codes: [] }),
    feint: effectFeint,
    feintArm: effectFeintArm,
    feintFight: effectFeintFight,
    lifeline: effectLifeline,
    tuckDrawn: effectTuckDrawn,
    moonRite: effectMoonRite,
    doomWipe: effectDoomWipe,
    layOrLift: effectLayOrLift,
    breachLay: effectBreachLay,
    arcaneBlast: effectArcaneBlast,
    arcaneDrop: (table, seat, item, effect) => leaveZone(table, seat, 'play', effect.uid, false),
  });

  /* 조작이 끝날 때마다(restSweep). */
  function playSweepMore(before, after) {
    noteArrivals(before, after);
    noteFallen(before, after);
    onceWaitSweep(after);
    if (autoOn(after)) {
      spellBoostSweep(after);
      handPutSweep(before, after);
    }
  }
