  /* ── 조각 05_actions.js — 폭로 · 행동 능력 · 다시 뽑기 · 달아남 · 무리 · 은폐 ── */
  /* ── 폭로(구문 「폭로: …」): 재앙을 뽑자마자 그 조사자에게 하는 일 ──
     판정을 여는 폭로는 다른 판정이 열려 있으면 미뤄 둔다(신화 단계에 여럿이 뽑을 때) — 앞 판정을 끝내고 공개한 카드의 「폭로 처리」로. */
  function revealShown(table, index) {
    const item = shownList(table)[index];
    const seat = item && table.seats[item.seat];
    const effects = item ? MKH.auto.reveal(item.code) : [];
    if (!seat || !effects.length) {
      return false;
    }
    if (table.test && hasTestEffect(effects)) {
      log(table, '알림 — 「' + nameOf(item.code) + '」의 폭로 판정은 지금 판정을 끝낸 뒤, 공개한 카드를 눌러 「폭로 처리」로 해 주세요.');
      return false;
    }
    item.revealed = true;
    autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」 폭로.');
    runEffects(table, seat, { code: item.code, shown: index }, effects);
    return true;
  }

  /* 12-14 망령 「계속 할거 해」: 고르는 폭로(구문 「폭로 고르기: …」) — 공개한 카드 창에서 누른 선택지를 한다. 탁자가 대신 고르지 않는다.
     단서를 내는 선택지는 가진 단서가 모자라면 못 고른다. 「손으로」 선택지는 기록만 남긴다(카드 글대로 손으로). 했으면 true. */
  function chooseReveal(table, index, optionIndex) {
    const item = shownList(table)[index];
    const seat = item && table.seats[item.seat];
    const option = item ? MKH.auto.revealChoices(item.code)[optionIndex] : null;
    if (!seat || !option || item.revealed) {
      return false;
    }
    const short = cannotPay(seat, option);
    if (short || option.effects.some((effect) => effect.op === 'unknown')) {
      log(
        table,
        seat.name +
          ': 「' +
          nameOf(item.code) +
          '」 — ' +
          (short ? '낼 것이 모자라 그 선택지는 고를 수 없어요.' : '모르는 구문이라 손으로 해 주세요.'),
      );
      return false;
    }
    item.revealed = true;
    log(
      table,
      seat.name +
        ': 「' +
        nameOf(item.code) +
        '」 — ' +
        (option.manual ? '다른 선택지를 골랐어요(카드 글대로 손으로 해 주세요).' : MKH.auto.optionWords(option.text, nameOf) + '.'),
    );
    const takers = option.all ? standingSeats(table) : [seat];
    takers.forEach((taker) => runEffects(table, taker, { code: item.code, shown: index }, option.effects));
    return true;
  }

  /* ── 행동 능력(구문 「행동 <이름>: …」): 비용을 치르고 꾸민 대로 조사 · 전투 · 회피를 연다 ── */
  const SYMBOL_TOKENS = ['skull', 'cultist', 'tablet', 'elder_thing', 'auto_fail'];
  const TAKE_WORDS = { damage: '피해', horror: '공포' };

  /* 12-23 시험 방(둘이 앉은 탁자): 회피는 나와 교전한 적만 할 수 있는데 다른 조사자와 교전한 적까지 대상 창에 떴다.
     거대한 적은 그 장소의 모두와 교전한 것으로 친다. */
  function canEvade(seat, enemy) {
    return enemy.engaged === seat.id || Boolean(enemy.at && enemy.at === seat.at && isMassive(enemy));
  }

  /* 12-23 같은 장소의 다른 조사자와 교전한 적도 칠 수 있다(빗나가면 그 조사자가 맞는다 — strayShot). 나와 교전한 적이 먼저.
     아무와도 교전하지 않은 냉담한 적은 규칙상 칠 수 없다 — 다른 적이 없을 때만 남긴다(카드가 허락할 때 손으로). */
  function fightable(table, seat, near) {
    const mine = table.enemies.filter((enemy) => enemy.engaged === seat.id);
    const rest = near.filter((enemy) => !mine.includes(enemy) && (enemy.engaged || !foeKeyword(table, enemy, KEYWORD_ALOOF)));
    const found = mine.concat(rest);
    return found.length ? found : near;
  }

  /* 그 능력의 대상 후보: 조사는 지금 장소, 전투는 같은 장소의 적(fightable), 회피는 나와 교전한 적(canEvade). */
  function actTargets(table, seat, act, item = null) {
    if (act.kind === 'investigate') {
      return seat.at ? [seat.at] : [];
    }
    if (act.kind === 'fight' && seat.hiddenRound) {
      return [];
    }
    if (act.aim) {
      return foesWithin(table, seat, { code: '', uid: '' }, act.aim).map((enemy) => enemy.uid);
    }
    const reach = act.reach || (act.kind === 'fight' && seat.farFight ? '까지' : '');
    const near = table.enemies.filter((enemy) => enemy.at && enemy.at === seat.at);
    const traits = act.onlyTrait ? act.onlyTrait.split('|') : [];
    const usual = () =>
      act.kind === 'evade' ? table.enemies.filter((enemy) => canEvade(seat, enemy)) : traits.length ? near : fightable(table, seat, near);
    const pool = reach ? near : usual();
    return enemiesByReach(table, seat, reach, pool)
      .filter((enemy) => act.kind !== 'fight' || gunReaches(seat, enemy, item))
      .filter((enemy) => traitsFit(enemy.code, traits))
      .map((enemy) => enemy.uid)
      .concat(traits.length ? [] : aimTargets(table, seat, act.kind));
  }

  function enemiesByReach(table, seat, reach, here) {
    if (!reach) {
      return here;
    }
    const near = neighbors(table, placeOf(table, seat.at)).map((place) => place.uid);
    return (reach === '만' ? [] : here).concat(table.enemies.filter((enemy) => near.includes(enemy.at)));
  }

  function pressAct(table, seat, item, index, targetUid) {
    const act = MKH.auto.acts(item.code)[index];
    const unmet = act.effects.filter((effect) => NEEDS[effect.op] && !NEEDS[effect.op](table, item, effect, seat));
    if (unmet.length) {
      log(table, seat.name + ': 「' + nameOf(item.code) + '」 — ' + act.label + '은(는) 지금 쓸 수 없어요(조건이 안 맞아요).');
      return;
    }
    if (actStopped(table, seat, item, act.fast ? '신속' : '행동') || actSpent(table, item, act)) {
      return;
    }
    if (!act.fast && actBanned(table, seat, TEST_ACTS[act.kind])) {
      return;
    }
    (zoneItem(seat, 'play', item.uid) || {}).firedAt = table.round;
    noteSpent(table, seat, costOf(act.effects));
    runEffects(table, seat, item, actSteps(act, false));
    openActTest(table, seat, item.code, act, targetUid, item);
    runEffects(table, seat, item, actSteps(act, true));
    if (!act.fast) {
      useGrant(table, seat, '', item.code);
      /* 카드의 [행동] 전투 · 조사 · 회피 능력은 그 행동이면서 활성화 행동이기도 하다. */
      noteAct(table, seat, '활성화', item.code);
    }
  }

  /* 12-22 망령 「1번 2번 해보고」: 판정을 연 뒤에 걸어 두는 일(「성공하면 … · 실패하면 …」)과 그 앞에 하는 일(자원 · 토큰)을 나눈다. */
  const AFTER_TEST_OPENS = ['successDo', 'successDiscard', 'failDo', 'afterDo', 'openDo'];

  function actSteps(act, after) {
    return act.effects.filter((effect) => !NEEDS[effect.op] && AFTER_TEST_OPENS.includes(effect.op) === after);
  }

  /* 행동 능력의 꾸밈대로 판정을 연다(startTest 가 행동 1 을 쓴다). 「능력 더하기 민첩」은 그 능력치만큼 보정에 더한다. */
  function openActTest(table, seat, code, act, targetUid, item = null) {
    const actions = seat.actions;
    const { actsWait } = table;
    const calm = seat.farFight === '보복 없이';
    delete seat.farFight;
    startTest(table, seat, act.kind, targetUid, Boolean(act.fast));
    if (!table.test) {
      return;
    }
    if (calm && act.kind === 'fight') {
      table.test.noStrikes = true;
    }
    if (act.skill && !table.test.skillSet) {
      table.test.skill = act.skill;
    }
    ruleSkill(table);
    takeNextUse(table, seat, item);
    /* 12-16 23:51: [fast] 판정 능력(교살용 와이어 · 루거)은 행동을 쓰지 않는다. */
    if (act.fast) {
      seat.actions = actions;
      table.actsWait = actsWait;
    }
    const test = table.test;
    Object.assign(test, {
      mod: test.mod + act.mod + (act.addSkill ? seatStat(seat, act.addSkill) : 0) + (act.perToken && item ? item.tokens || 0 : 0),
      tokenExtra: act.tokenExtra && item ? { uid: item.uid, max: act.tokenExtra } : null,
      amount: 1 + act.extra,
      onSymbol: act.onSymbol,
      source: code,
      autoSuccess: act.autoSuccess,
      noOutcome: act.noOutcome,
      outcomeDone: act.noOutcome,
    });
    setActDifficulty(table, act.difficulty);
    shiftShroud(table, act.shroud);
    log(table, seat.name + ': 「' + nameOf(code) + '」 — ' + act.label + (act.autoSuccess ? ' — 자동 성공(토큰을 뽑지 않아요).' : '.'));
  }

  /* 카드대로 정하는 난이도: 「가장 높은 장막」 = 공개한 장소 가운데 가장 높은 장막값(해석된 현실), 「손으로」 = 판정 띠에서 고치라고 알림(유물 발굴). */
  function setActDifficulty(table, how) {
    if (how === '가장 높은 장막') {
      const shrouds = table.places.filter((place) => place.revealed).map((place) => Number((MKH.data.card(place.code) || {}).shroud) || 0);
      table.test.difficulty = Math.max(0, ...shrouds);
      log(table, '난이도 = 공개한 장소 가운데 가장 높은 장막값 ' + table.test.difficulty + '.');
    } else if (how === '손으로') {
      log(table, '알림 — 이 판정의 난이도는 카드 글대로 정해요. 판정 띠의 난이도를 고쳐 주세요.');
    }
  }

  /* 12-10 00:35 망령 「응 계속 해」: 전투 · 회피 · 조사를 하는 사건(뒤통수치기 · 눈부신 빛)을 손에서 내며 그 판정을 연다.
     카드를 내는 것이 곧 그 행동이라 판정은 행동을 더 쓰지 않는다(「신속」 사건이면 행동이 들지 않는다 — playCard 가 정한 대로). */
  function playAct(table, seat, handIndex, pay, targetUid, actIndex = 0) {
    const code = seat.hand[handIndex];
    if (MKH.auto.hasCardRule(code, '손에서 행동')) {
      handUse(table, seat, handIndex, targetUid, actIndex);
      return;
    }
    if (playBarred(table, seat, code)) {
      return;
    }
    const act = MKH.auto.acts(code)[actIndex];
    if (!act.fast && !isFast(MKH.data.card(code) || {}) && actBanned(table, seat, TEST_ACTS[act.kind])) {
      return;
    }
    const away = asIfBegin(table, seat, code);
    /* 조명탄: 「하나를 고른다」의 전투 쪽을 골라 냈으면 다른 쪽(내면 줄)은 하지 않는다. */
    seat.playedAct = /\(선택지/.test(act.label);
    playCard(table, seat, handIndex, pay);
    delete seat.playedAct;
    /* 12-24: 효과가 취소된 이벤트(보존의 결계 · 고통스러운 반영)는 판정도 열지 않는다. */
    if (!seat.voided) {
      openPlayedAct(table, seat, code, act, targetUid);
    }
    if (away) {
      asIfEnd(table, seat, code);
    }
    if (!seat.voided) {
      runEffects(table, seat, { code }, actSteps(act, true));
    }
  }

  function openPlayedAct(table, seat, code, act, targetUid) {
    /* 12-16 23:34 「야근」: 판정을 열 때 하는 일(「자원 +2」)은 판정 앞에. */
    runEffects(table, seat, { code }, actSteps(act, false));
    const actions = seat.actions;
    openActTest(table, seat, code, act, targetUid);
    seat.actions = actions;
  }

  /* 판정 중에 기호 토큰이 나오면 받는 것(구문 「기호면 공포 +1」 — 쭈그러뜨리기). */
  function symbolHit(table, token) {
    const test = table.test;
    if (!autoOn(table) || !test || !test.onSymbol || !SYMBOL_TOKENS.includes(token) || tokenMuted(table, token)) {
      return;
    }
    const seat = table.seats[test.seat];
    seat[test.onSymbol.take] += test.onSymbol.count;
    autoLog(
      table,
      seat.name + ': 기호 토큰이 나와 「' + nameOf(test.source) + '」의 ' + TAKE_WORDS[test.onSymbol.take] + ' ' + test.onSymbol.count + '.',
    );
  }

  /* 판정에 실패했을 때 카드가 주는 것(구문 「실패하면 …」)을 받는다 — 한 번만. */
  function takeFailEffects(table) {
    const test = table.test;
    if (commitRulesNow(table).some((rule) => rule.noFail)) {
      log(table, '올린 카드가 실패 효과를 모두 취소해요.');
      test.failTaken = true;
      return;
    }
    const seat = failSeat(table);
    const short = shortfall(table);
    (test.onFail || []).forEach((rule) => {
      const count = failRuleCount(rule, short);
      seat[rule.take] += count;
      log(table, seat.name + ': 「' + nameOf(test.source) + '」 — 판정에 실패해 ' + TAKE_WORDS[rule.take] + ' ' + count + '.');
    });
    tokenFailRules(table).forEach((rule) => takeTokenFail(table, seat, rule));
    runTokenDos(table, '실패', table.drawn || []);
    failToThreat(table);
    test.failTaken = true;
  }

  /* 12-14 망령 「계속 할거 해」: 뽑은 기호 토큰에 붙은 실패 효과(구문 「토큰 실패 …」 — 참조 카드의 지금 난이도 면). */
  function tokenFailRules(table) {
    const { code, side } = refFace(table);
    const seat = table.test ? table.seats[table.test.seat] : null;
    return (table.drawn || [])
      .filter((token) => !tokenMuted(table, token))
      .flatMap((token) => MKH.auto.tokenFails(code, side, token))
      .filter((rule) => !rule.dropClues || (seat && seat.clues > 0));
  }

  /* 찾아 뽑기(rule.find)는 고르는 일이라 여기서 하지 않는다 — 판정 띠의 찾기 단추(table.js openEncounterSearch). */
  function takeTokenFail(table, seat, rule) {
    const place = placeOf(table, seat.at);
    if (rule.find) {
      return;
    }
    if (rule.take) {
      seat[rule.take] += rule.count;
      log(table, seat.name + ': 기호 토큰 — 판정에 실패해 ' + TAKE_WORDS[rule.take] + ' ' + rule.count + '.');
    } else if (place) {
      const dropped = Math.min(rule.dropClues, seat.clues);
      seat.clues -= dropped;
      place.clues += dropped;
      log(table, seat.name + ': 기호 토큰 — 판정에 실패해 단서 ' + dropped + '개를 「' + placeWord(place) + '」에 놓았어요.');
    }
  }

  /* 「실패하면 위협 영역에」: 공개한 줄에 그 카드가 아직 있으면 판정한 조사자의 위협 영역으로(손으로 옮겼으면 그대로). */
  function failToThreat(table) {
    const rule = table.test.onFailThreat;
    const index = rule ? shownList(table).findIndex((item) => item.code === rule.code && item.seat === rule.seat) : -1;
    if (index >= 0) {
      shownTo(table, index, 'threat', rule.seat === table.test.seat ? failSeat(table).id : rule.seat);
    }
  }

  /* 12-10 00:58 망령 「자산이 대신 받는 피해 나누기」: 체력 · 정신력이 있는 자산(조력자 · 방호구)이 조사자의 피해 · 공포를 대신 받는다.
     누가 얼마나 받을지는 고르는 일이라 저절로 하지 않고, 「피해 나누기」 창에서 1씩 옮긴다(되돌리기도 1씩). 자산에 쌓인 것은 item.damage · item.horror.
     받을 수 있는 한도는 그 카드의 체력 · 정신력 — 다 차면 쓰러진 것이니 버리라고 알린다(버리기는 창의 단추로). */
  const SOAK_LIMITS = { damage: 'health', horror: 'sanity' };

  function soakLimit(item, kind) {
    const printed = item.facedown ? {} : MKH.data.card(item.code) || {};
    return (printed[SOAK_LIMITS[kind]] || 0) + ((item.bonus || {})[SOAK_LIMITS[kind]] || 0);
  }

  /* 맞춤형 카드의 연 향상: { cost, health, sanity, options }(시트에서 받은 seat.custom). */
  function customOf(seat, code) {
    return MKH.data.customState(code, ((seat && seat.custom) || {})[code]);
  }

  /* 플레이 영역에 들어올 때 연 향상의 체력 · 정신력(사냥꾼의 갑옷 「견고화」)을 그 카드에 적어 둔다. */
  function withCustomBonus(seat, item) {
    const state = customOf(seat, item.code);
    if (state.health || state.sanity) {
      item.bonus = { health: state.health, sanity: state.sanity };
    }
    return item;
  }

  /* table 을 주면 같은 장소(「이어진 장소」면 이웃도) 다른 조사자의 「대신 받기」 자산도 — 그 자산은 item.guardKinds 의 것만 받는다(12-17 08:47). */
  function soakItems(seat, table) {
    const own = seat.play.filter((item) => soakLimit(item, 'damage') > 0 || soakLimit(item, 'horror') > 0);
    return table ? own.concat(guardItems(table, seat).map((entry) => entry.item)) : own;
  }

  function guardReach(table, seat, other, rule) {
    if (!seat.at || !other.at) {
      return false;
    }
    if (seat.at === other.at) {
      return true;
    }
    const here = placeOf(table, seat.at);
    return rule.linked && Boolean(here) && neighbors(table, here).some((place) => place.uid === other.at);
  }

  function guardItems(table, seat) {
    return seatList(table)
      .filter((other) => other.id !== seat.id && !other.defeated)
      .flatMap((other) =>
        other.play
          .filter((item) => MKH.auto.guard(item.code) && guardReach(table, seat, other, MKH.auto.guard(item.code)))
          .map((item) => ({ owner: other, item })),
      );
  }

  /* 그 자산이 이 피해(kind)를 받을 수 있나 — 내 자산은 늘, 남의 자산은 「대신 받기」에 적힌 것만. */
  function soakAllows(table, seat, item, kind) {
    if (seat.play.includes(item)) {
      return true;
    }
    const rule = MKH.auto.guard(item.code);
    return Boolean(rule && rule.kinds.includes(kind));
  }

  function soakItemOf(table, seat, uid) {
    return zoneItem(seat, 'play', uid) || (guardItems(table, seat).find((entry) => entry.item.uid === uid) || {}).item;
  }

  /* 그 자산이 쓰러졌나(체력이나 정신력이 다 찼다). */
  function soakFull(item) {
    return Object.keys(SOAK_LIMITS).some((kind) => soakLimit(item, kind) > 0 && (item[kind] || 0) >= soakLimit(item, kind));
  }

  /* 조사자의 피해 · 공포 1 을 자산으로(by 1), 또는 자산의 것을 조사자에게 되돌린다(by -1). 옮길 것이 없거나 한도를 넘으면 그대로 둔다. */
  /* 12-24 01:40 망령 「각 공격 별로 피해/공포를 나누기」: hitId = 지금 나누는 묶음(07993_hits — 묶음에 남은 것만 옮기고, 고고학 기금 · 혼령 방패가 여기서 걸린다). */
  function moveSoak(table, seat, uid, kind, by, hitId) {
    const item = soakItemOf(table, seat, uid);
    if (!item) {
      return;
    }
    const held = item[kind] || 0;
    const fits = by > 0 ? seat[kind] > 0 && held < soakLimit(item, kind) && soakAllows(table, seat, item, kind) : held > 0;
    if (!fits) {
      return;
    }
    const why = by > 0 ? soakWhyNot(table, seat, item, kind, hitId) : '';
    if (why) {
      noteLog(table, why);
      return;
    }
    if (hitMoves(table, seat, item, kind, by, hitId)) {
      return;
    }
    seat[kind] -= by;
    item[kind] = held + by;
    noteSoakBack(seat, kind, by);
    const word = TAKE_WORDS[kind];
    log(
      table,
      seat.name +
        ': ' +
        word +
        ' 1을(를) ' +
        (by > 0 ? '「' + nameOf(item.code) + '」이(가) 대신 받았어요.' : '「' + nameOf(item.code) + '」에서 되돌렸어요.'),
    );
    soakTurned(table, item, by > 0 ? kind : '');
  }

  /* 12-10 00:22 망령 「플레이어 카드 중에선 자동화 할 거 있는지 봐봐」: 지금 판정에 쓸 수 있는 카드 단추들(조건에 「필요 판정 …」이 있는 단추 — 재능 카드).
     판정하는 조사자의 플레이 영역에서 찾아 [{ id('play:uid'), index, name, label, ready(지금 누를 수 있나) }]. 판정 띠가 바로 누르게 보여 준다. */
  /* 판정 띠에 띄울 단추인가: 그 능력으로 판정 중일 때 쓰는 단추(재능), 또는 「때 …」가 지금 판정과 맞는 반응 단추.
     12-10 01:20 망령 「계속 해」로 뽑은 뒤 반응 단추를 모두 띄웠다가, 01:40 「692 노트 읽고 계속」으로 맞는 자리에만 —
     언제 터지는지 못 읽은 반응(「때」 없음)은 판정 띠에 띄우지 않고 카드 위 단추로만 둔다. */
  const TEST_NEEDS = ['needTest', 'needMyTest', 'needDrawn', 'needUndrawn', 'needTestKind'];

  function forThisTest(table, item, button, seat) {
    const talent = button.effects.some((effect) => TEST_NEEDS.includes(effect.op) && NEEDS[effect.op](table, item, effect, seat));
    const whens = button.effects.filter((effect) => effect.op === 'when');
    return (talent || (whens.length > 0 && whens.every((effect) => whenNow(table, effect)))) && fitsChoice(table, item, button, seat);
  }

  /* 12-17 02:38 망령 「반응은 내가 준거를 골랐든 안 골랐든 무조건 띄우고 고른 가설에 해당되는 반응만 눌러도 작동」: 고른 것 · 연 향상에 달린 단추는
     그것이 맞을 때만 띄운다(자원 · 소진처럼 잠깐 모자란 것은 흐리게 띄우고 까닭을 적는다). */
  const CHOICE_NEEDS = ['needHypothesis', 'needUpgrade'];

  function fitsChoice(table, item, button, seat) {
    return button.effects.every((effect) => !CHOICE_NEEDS.includes(effect.op) || NEEDS[effect.op](table, item, effect, seat));
  }

  /* 카드 창에 띄울 단추: 열지 않은 향상의 단추는 뺀다. [{ button, index }] */
  function cardButtonsFor(seat, item) {
    const card = item || { code: seat.code };
    return MKH.auto
      .buttons(card.code)
      .map((button, index) => ({ button, index }))
      .filter(({ button }) => button.effects.every((effect) => effect.op !== 'needUpgrade' || NEEDS.needUpgrade(null, card, effect, seat)));
  }

  /* 「때 토큰 cultist|tablet」 = 지금 판정에서 그 토큰 가운데 하나가 나왔을 때(은코시 마바티). */
  const WHEN_TOKEN = '토큰 ';

  /* 「때 …」 → [토큰을 뽑아야 아는가, 지금 판정이 그런가(table, 결과)]. 성공 · 실패는 뽑은 뒤에만 안다. */
  const WHEN_TESTS = {
    '조사 성공': [true, (table, result) => table.test.kind === 'investigate' && result.success],
    '회피 성공': [true, (table, result) => table.test.kind === 'evade' && result.success],
    '판정 성공': [true, (table, result) => result.success],
    '판정 실패': [true, (table, result) => !result.success],
    '적 쓰러뜨림': [true, (table) => table.test.kind === 'fight' && Boolean(table.test.defeated)],
    '카드 1장 올림': [false, (table) => table.test.committed.length === 1],
    /* 12-28 「민티판 조사자 능력이 작동을 안 하는 듯?」: 「카드를 올린 뒤」(몇 장이든 · 남이 올린 것도) — 「딱 1장」과 가른다. */
    '카드 올림': [false, (table) => committedCards(table).length > 0],
  };

  function whenNow(table, effect) {
    if (effect.when.startsWith(WHEN_TOKEN)) {
      const tokens = effect.when.slice(WHEN_TOKEN.length).split('|');
      return table.drawn.some((token) => tokens.includes(token));
    }
    const [afterDraw, check] = WHEN_TESTS[effect.when];
    const result = testResult(table);
    if (afterDraw && !result.drawn) {
      return false;
    }
    return check(table, result) && marginFits(table, result, effect.margin);
  }

  /* 「차이 …」: 성공한 만큼(합 − 난이도)이 그 조건에 맞나. 조건이 없으면 늘 맞다. */
  function marginFits(table, result, margin) {
    if (!margin) {
      return true;
    }
    /* 「판정 실패 차이 2+」는 모자란 만큼(자동 실패는 합 0)으로 본다(12-17 실험적 가설). */
    const failed = !result.success;
    const by = failed ? shortfall(table) : passedBy(table, result);
    return margin.min !== undefined ? by >= margin.min : margin.exact.includes(by);
  }

  /* 판정하는 조사자와 같은 장소에 선 다른 조사자들(구문 「같은 장소 누구나」 단추의 주인 후보). */
  function neighborsHere(table, seat) {
    return seat.at ? standingSeats(table).filter((other) => other.id !== seat.id && other.at === seat.at) : [];
  }

  /* 12-22 망령 「남긴것 자동화 해」: 올린 기술 카드의 능력(분석 · 철완 「토큰이 나온 뒤 … 다시 뽑기」)도 판정 띠에 — 카드마다 한 줄, id 'commit:번호'. */
  function committedSources(table) {
    const seen = new Set();
    return committedCards(table)
      .filter(([owner, code]) => owner && !seen.has(code) && seen.add(code))
      .concat((table.test.hung || []).filter((one) => one.left > 0).map((one) => [table.seats[table.test.seat], one.code]))
      .map(([owner, code]) => ({ code, id: 'commit:' + code, owner }));
  }

  /* 12-22 10:50 망령 「차례대로 전부」: 지금 주요사건 · 주요목적의 「이 판정 난이도 -2 · 이 공격 피해 +1」도 판정 띠에 — id 'thread:덱'. */
  function threadSources(table, seat) {
    return ['agenda', 'agenda2', 'agenda3', 'act']
      .filter((deckName) => table[deckName] && !table[deckName].done && table[deckName].codes[table[deckName].at])
      .map((deckName) => ({ code: table[deckName].codes[table[deckName].at], id: 'thread:' + deckName, uid: 'thread:' + deckName, owner: seat }));
  }

  /* 12-23: 판정하는 조사자가 선 장소의 「조사에 성공한 뒤 …」 단추도 판정 띠에(전에는 장소 창을 열어야만 보였다) — id 'place:<uid>'. */
  function placeSources(table, seat) {
    const place = placeOf(table, seat.at);
    return place && place.revealed ? [{ code: place.code, id: 'place:' + place.uid, uid: place.uid, place: place.uid, owner: seat }] : [];
  }

  function testButtons(table) {
    const seat = table.test && table.seats[table.test.seat];
    if (!seat) {
      return [];
    }
    /* 12-16 23:42 조사자 능력(로랜드 「적을 쓰러뜨린 뒤: 단서 1」 · 조 다이아몬드)도 — 조사자 카드는 id 'seat'(table.js itemOfSeat). */
    const sources = [{ code: seat.code, id: 'seat', owner: seat }]
      .concat(seat.play.map((item) => Object.assign({}, item, { id: 'play:' + item.uid, owner: seat })))
      .concat(threatSources(seat))
      .concat(
        neighborsHere(table, seat).flatMap((other) =>
          [{ code: other.code, id: 'seat', owner: other, here: true }].concat(
            other.play.map((item) => Object.assign({}, item, { id: 'play:' + item.uid, owner: other, here: true })),
          ),
        ),
      )
      .concat(attachedSources(table, seat))
      .concat(committedSources(table))
      .concat(threadSources(table, seat))
      .concat(placeSources(table, seat))
      .concat(blessSources(table, seat))
      .concat(Array.from(new Set(pileButtons(seat).map((one) => one.code))).map((code) => ({ code, id: 'pile:' + code, owner: seat })));
    return sources.flatMap((item) =>
      MKH.auto
        .buttons(item.code)
        .map((button, index) => ({ button, index }))
        .filter(
          ({ button }) => (!item.here || button.effects.some((effect) => effect.op === 'anyHere')) && forThisTest(table, item, button, item.owner),
        )
        .map(({ button, index }) => ({
          id: item.id,
          seat: item.owner.id,
          index,
          name: nameOf(item.code) + (item.here ? ' (' + item.owner.name + ')' : ''),
          label: button.label,
          ready:
            !spentWords(table, item.owner, item.code, index) &&
            !buttonBarred(table, item.owner, item, button) &&
            button.effects.every((effect) => !NEEDS[effect.op] || NEEDS[effect.op](table, item, effect, item.owner)),
          why: unmetWords(table, item.owner, item.id === 'seat' ? null : item, index).join(' · '),
        })),
    );
  }

  /* ── 다시 뽑기(구문 「다시 뽑기: …」): 판정에서 뽑은 토큰을 무르고 새로 뽑는다 ── */
  function redrawable(rule, token) {
    return rule.tokens ? rule.tokens.includes(token) : !rule.except.includes(token);
  }

  /* 판정하는 조사자가 지금 쓸 수 있는 다시 뽑기 카드들(조사자 카드 + 플레이 영역): 뽑은 토큰 중 무를 수 있는 것이 있는 카드의 번호. */
  function redrawSources(table) {
    const seat = table.test && table.seats[table.test.seat];
    const codes = seat ? [seat.code].concat(seat.play.map((item) => item.code)) : [];
    return Array.from(new Set(codes)).filter((code) => {
      const rule = MKH.auto.redraw(code);
      return rule && table.drawn.some((token) => redrawable(rule, token));
    });
  }

  function redrawToken(table, code) {
    const rule = MKH.auto.redraw(code);
    const index = table.drawn.findLastIndex((token) => redrawable(rule, token));
    const token = takeDrawn(table, index, false);
    log(table, '「' + nameOf(code) + '」: 토큰 ' + (MKH.text.ICONS[token] || token) + '을(를) 무르고 다시 뽑아요.');
    drawToken(table);
  }

  /* 덱 · 버린 더미에서 한 장을 손으로(찾기 효과용). */
  function takeFromPile(table, seat, pile, index) {
    const [code] = seat[pile].splice(index, 1);
    seat.hand.push(code);
    moveLog(table, seat.name + ': ' + (pile === 'deck' ? '덱' : '버린 더미') + '에서 「' + nameOf(code) + '」을(를) 손으로 가져왔어요.', code, {
      seat,
    });
  }

  /* 12-09 09:29 망령 「패 / 버린 더미에서 덱으로 드래그 … 덱 가장 아래로도 있긴 해야 돼」: 손 · 버린 더미의 카드 한 장을 덱 맨 위(bottom 이면 맨 아래)에 놓는다. */
  function toDeck(table, seat, pile, index, bottom) {
    const [code] = seat[pile].splice(index, 1);
    seat.deck[bottom ? 'push' : 'unshift'](code);
    moveLog(
      table,
      seat.name +
        ': ' +
        (pile === 'hand' ? '손' : '버린 더미') +
        '의 「' +
        nameOf(code) +
        '」을(를) 덱 맨 ' +
        (bottom ? '아래' : '위') +
        '에 놓았어요.',
      code,
      { seat },
    );
  }

  /* 12-15 15:58 망령 「버린 카드 더미 전체를 한 번에 덱에 넣고 섞기 있어야 할 듯」: withDiscard 면 버린 더미를 모두 덱에 넣고 섞는다. */
  function shuffleDeck(table, seat, withDiscard = false) {
    if (withDiscard && mixBarred(table, seat, seat.discard)) {
      return;
    }
    const moved = withDiscard ? seat.discard.splice(0) : [];
    seat.deck.push(...moved);
    shuffle(seat.deck);
    log(table, seat.name + ': ' + (withDiscard ? '버린 더미 ' + moved.length + '장을 덱에 넣고 ' : '') + '덱을 섞었어요.');
  }

  /* 12-19 20:15 망령 「덱에서 카드를 X장 버리는 기능 · 덱탑 드래그해서 묘지로」: 덱 맨 위 count 장을 버린 더미로(덱 메뉴 「맨 위 n장 버리기」 · 덱을 버린 더미에 끌어 놓기 = 1장).
     덱이 모자라면 있는 만큼. 버린 카드 이름을 기록에. */
  function discardDeckTop(table, seat, count) {
    const moved = seat.deck.splice(0, Math.max(0, count));
    seat.discard.push(...moved);
    if (moved.length) {
      moveLog(table, seat.name + ': 덱 맨 위 ' + moved.length + '장을 버렸어요 — ' + moved.map((code) => nameOf(code)).join(', ') + '.');
    }
    return moved.length;
  }

  /* 12-15 망령 「멀리건 기회도 안 주고」: 자리에 앉으면 첫 손을 한 번 바꿀 수 있다(seat.mulligan — 손 줄의 「멀리건」 단추).
     고른 카드(indexes — 손에서의 자리)를 옆에 두고 그만큼 새로 뽑은 뒤(약점은 첫 손처럼 건너뛴다) 옆에 둔 카드를 덱에 섞는다. 안 고르면 그대로 시작.
     단계가 넘어가면 기회는 사라진다(nextPhase). */
  function mulligan(table, seat, indexes) {
    const picked = Array.from(new Set(indexes))
      .filter((index) => index >= 0 && index < seat.hand.length)
      .sort((left, right) => right - left);
    const aside = picked.map((index) => seat.hand.splice(index, 1)[0]);
    seat.hand.push(...openingHand(seat.deck, aside.length));
    if (aside.length) {
      seat.deck.push(...aside);
      shuffle(seat.deck);
    }
    delete seat.mulligan;
    gameBeginsHand(table, seat);
    log(table, seat.name + (aside.length ? ': 멀리건 — 첫 손 ' + aside.length + '장을 바꿨어요.' : ': 첫 손 그대로 시작해요.'));
    return aside.length;
  }

  /* 정비 단계: 행동 채우기 → 소진한 카드 준비 → 카드 1장 · 자원 1개. */
  function upkeep(table) {
    standingSeats(table).forEach((seat) => {
      seat.actions = Math.max(0, turnActions(seat) + ruleSum(table, seat, '행동') + renewGrants(seat) - (seat.actionDebt || 0));
      delete seat.actionDebt;
      seat.once = false;
      seat.done = false;
      /* 12-22 보아뱀 「다음 정비에 소진된 카드가 준비되지 않는다」. */
      seat.play.forEach((item) => (item.exhausted = Boolean((seat.stayDown || heldDown(table, item)) && item.exhausted)));
      delete seat.stayDown;
      seat.pressed = [];
      upkeepCards(table, seat);
      seat.resources += seat.noUpkeepResource || ruleBarred(table, seat, '정비 자원', '정비 단계의 자원을 얻지 못해요') ? 0 : upkeepResources(seat);
    });
    readyEnemies(table);
    engageSweep(null, table);
    table.pressed = [];
    table.active = (standingSeats(table)[0] || { id: table.order[0] || '' }).id;
    readyAttached(table);
    log(table, '정비: 모두 준비하고 카드 1장 · 자원 1개를 얻었어요.');
    seatList(table)
      .filter((seat) => handCount(seat) > handLimit(seat, table))
      .forEach((seat) => log(table, seat.name + ': 손이 ' + handCount(seat) + '장이에요. ' + handLimit(seat, table) + '장까지 버려 주세요.'));
  }

  /* 손 크기 한도: 기본 8 + 플레이 · 위협 영역 카드의 구문 「손 크기: +2」(12-14 전체 검토 — 구문은 있는데 세지 않아 한도가 늘 8 이었다). */
  function handLimit(seat, table = null) {
    /* 12-23 기억을 잃어가다: 팬던트를 가진 조사자는 손 크기를 줄이는 효과를 무시한다. */
    const steady = (size) => (seat.handSteady ? Math.max(0, size) : size);
    const byUnder = MKH.auto.handByUnder(seat.code);
    const base = byUnder ? Math.min(byUnder, underOf(seat).length) : HAND_LIMIT;
    return (
      [{ code: seat.code }].concat(seat.play, seat.threat).reduce((sum, item) => sum + steady(MKH.auto.handSize(item.code)), base) +
      steady(heldSum(seat, (rule) => rule.hand, 'hand')) +
      steady(table ? ruleSum(table, seat, '손 크기') : 0)
    );
  }

  /* 다음 단계로. 정비에서 넘어가면 라운드가 오르고, 신화 단계에 들어서면 파멸 1 을 놓는다. */
  const INVESTIGATION_PHASE = 1;
  const ENEMY_PHASE = 2;

  function nextPhase(table) {
    resumeAuto(table);
    clearPhaseBoosts(table);
    seatList(table).forEach((seat) => {
      if (seat.mulligan) {
        gameBeginsHand(table, seat);
      }
      delete seat.mulligan;
    });
    const skipped = Boolean(table.phaseSkipped);
    if (table.phase === 0 && !skipped) {
      mythosEndForced(table);
    }
    if (table.phase === INVESTIGATION_PHASE && !skipped) {
      seatPhaseForced(table, '조사 끝');
      seatList(table).forEach((seat) => searchEndDue(table, seat));
      boardForced(table, '조사 끝', { seats: false });
      threadForced(table, '조사 끝');
    }
    if (table.phase === ENEMY_PHASE && !skipped) {
      boardForced(table, '적 끝');
      threadForced(table, '적 끝');
      mineCartsMove(table);
    }
    if (table.phase === 3) {
      if (!skipped) {
        upkeep(table);
        returnLoans(table);
      }
      roundEndForced(table);
      clearTimedEffects(table, '라운드');
      table.round += 1;
      seatList(table).forEach((seat) => (seat.roundAt = seat.at));
      /* 12-24 검은 바람에 맞서서: 라운드를 시작할 때 조사자 카드에 놓여 있던 공포(079999_zzzzzzzzzzzzleft8 roundHorrorKept). */
      seatList(table).forEach((seat) => (seat.roundHorror = seat.horror));
    }
    table.phase = (table.phase + 1) % PHASES.length;
    clearShown(table);
    if (table.phase === 0) {
      roundStartForced(table);
      mythosDoom(table);
    } else {
      log(table, PHASES[table.phase] + ' 단계가 됐어요.');
    }
    if (table.phase === INVESTIGATION_PHASE) {
      blackMarketReturn(table);
      beneathTurnover(table);
      seatPhaseForced(table, '조사 시작');
      turnBegins(table, table.seats[table.active]);
    }
    if (table.phase === ENEMY_PHASE) {
      boardForced(table, '적 시작');
      threadForced(table, '적 시작');
    }
  }

  /* 조사 단계가 시작 · 끝날 때 조사자 카드 · 플레이 영역 카드의 「강제 조사 시작|조사 끝: …」(조 다이아몬드 직감 덱 — 12-17 03:31). */
  function seatPhaseForced(table, when) {
    if (!autoOn(table)) {
      return;
    }
    seatList(table).forEach((seat) => [{ code: seat.code }].concat(seat.play.slice()).forEach((item) => runForced(table, seat, item, when)));
  }

  /* 지금까지 번 승점: 승점 더미의 카드 + 공개했고 단서가 남지 않은 장소의 승점. 「시나리오 끝내기」가 경험치의 처음 값으로 쓴다. */
  function victoryPoints(table) {
    const cleared = table.places.filter((place) => place.revealed && !place.clues).map((place) => place.code);
    return table.victory.concat(cleared).reduce((sum, code) => sum + ((MKH.data.card(code) || {}).victory || 0), 0);
  }

  /* 12-19: 세력 주요사건 덱이 여럿이면(table.tracks) 그 덱의 파멸만 센다(판의 다른 카드 파멸은 어느 덱에도 세지 않는다 — 075_factions). */
  function totalDoom(table, deckName = 'agenda') {
    if (table.tracks && !table.sharedDoom) {
      return table[deckName] ? table[deckName].doom : 0;
    }
    const onBoard = table.places.concat(table.enemies).reduce((sum, item) => sum + (item.doom || 0), 0);
    const onSeats = seatList(table).reduce((sum, seat) => sum + (seat.doom || 0), 0);
    const others = onBoard + onSeats + zoneDoom(table);
    return Math.max(0, ((table[deckName] || {}).doom || 0) + (agendaRule(table, '다른 파멸 빼기') ? -others : others));
  }

  /* 12-20 15:56 망령 「수동 조작이 불가한 것들」: 조사자 영역(플레이 · 위협)의 카드 위 파멸 — 비전 입문자 · 흉측한 융합체가 무기에 놓는 파멸 …
     규칙대로 판의 파멸에 넣어 세고, 파멸이 차서 주요사건이 넘어갈 때 같이 치운다. 파멸이 쓰임새인 카드(usesLabel 「파멸」)의 토큰은 그 카드의 몫이라 세지 않는다(세력 덱 playerDoom). */
  function zoneItems(table) {
    return seatList(table).flatMap((seat) => seat.play.concat(seat.threat));
  }

  /* 12-22 22:24 망령 「붙인 카드에 자원을 놓을 방법이 없네」: 다른 카드 · 장소에 붙은 카드도 판의 카드라 그 위의 파멸을 같이 세고 같이 치운다. */
  function cardsOnCards(table) {
    const hosts = table.enemies.concat(zoneItems(table));
    return hosts
      .flatMap((host) => host.attached || [])
      .concat(table.places.flatMap((place) => place.attach || []).filter((one) => typeof one === 'object'));
  }

  function zoneDoom(table) {
    return zoneItems(table)
      .concat(cardsOnCards(table))
      .reduce((sum, item) => sum + countedDoom(table, item), 0);
  }

  /* 12-23 검은 옥좌 앞에 정비: 「이 주요사건이 넘어갈 때 적(장소)의 파멸은 치우지 않습니다」(광란의 밀림 · 아자토스 · 나합 …)까지 모두 치우고 있었다 —
     넘길 때(byFlip)는 그 글대로 남긴다. 판의 파멸을 없애는 카드 효과는 전처럼 모두. */
  function clearBoardDoom(table, byFlip = false) {
    const kept = byFlip ? MKH.auto.doomKept(table.agenda.codes[table.agenda.at]) : [];
    const keeps = (what) => kept.includes('모두') || kept.includes(what);
    const foes = table.enemies.filter((enemy) => !keeps('적') && !(byFlip && MKH.auto.doomStays(enemy.code)));
    const others = keeps('모두') ? [] : zoneItems(table).concat(cardsOnCards(table), seatList(table));
    (keeps('장소') ? [] : table.places).concat(foes, others).forEach((item) => item.doom && (item.doom = 0));
  }

  /* 12-19: 카드에 인쇄되지 않은 한도(구문 「파멸 한도: n」 — 외부 신들의 전쟁 「그룹마다 6」)가 먼저. */
  function doomLimit(table, code, deckName = 'agenda') {
    const shown = code || (table[deckName] ? table[deckName].codes[table[deckName].at] : '');
    const fixed = MKH.auto.doomFixed(shown);
    const base = fixed || (MKH.data.card(shown) || {}).doom || 0;
    /* 12-20 손으로 건 한도 보정(주요사건 창 — 「이 주요사건의 파멸 한도 +1」 같은 효과). 지금 장에만, 넘기면 지운다. */
    const deck = table[deckName];
    const by = deck && deck.codes && shown === deck.codes[deck.at] ? deck.limitBy || 0 : 0;
    return base > 0
      ? Math.max(
          1,
          base +
            MKH.auto.perInvestigator(shown, 'doomPer', Math.max(1, table.order.length)) +
            (table.order.length === 1 ? MKH.auto.doomAlone(shown) : 0) +
            by,
        )
      : 0;
  }

  /* 파멸이 주요사건의 한도에 닿았나(한도가 적히지 않은 주요사건은 아니다). */
  function doomFull(table, deckName = 'agenda') {
    const limit = doomLimit(table, '', deckName);
    return limit > 0 && totalDoom(table, deckName) >= limit;
  }

  /* 12-09 「회합」 2인 시험: 신화 단계에 파멸이 한도(3)에 닿았는데 아무 말이 없어 그대로 조우 카드를 뽑을 뻔했다 —
     규칙대로 조우 카드보다 먼저 주요사건을 넘기라고 알린다(뒷면 처리는 카드마다 달라 손으로 · 탁자의 주요사건 칸도 빛난다). */
  /* 12-16 23:40 망령 「주요 사건에 파멸 한계값까지 차면 아예 자동으로 뒷면으로 진행되게 하죠」: 자동 처리가 켜져 있으면 한도에 닿는 순간 주요사건을 넘긴다 —
     규칙대로 판의 파멸(주요사건 · 장소 · 적)을 모두 치우고, 넘기면 구문 · 뒷면 고르기는 손으로 넘길 때와 같이(advance). 마지막 장은 넘길 곳이 없으니 알림만.
     자동 처리 기록에 남아 「되돌리기」로 무를 수 있다. 자동 처리를 끄면 전처럼 알림만. */
  /* 12-19 19:26 망령 「파멸 한계값을 실시간 체크해서 … 추종자로 파멸 한계값 넘어가도 걍 주요사건 진행시켜요 — 진행시킬 수 있다 효과가 아닌데도」:
     규칙대로 한도는 신화 단계의 파멸 확인(mythosDoom — check)과 「이 효과로 주요사건이 진행될 수 있습니다」 효과(구문 `파멸 +n 넘길 수 있음`)에서만 본다.
     그 밖(적이 들어오며 얹은 파멸 · 손으로 올린 파멸 · 강제)은 한도에 닿아도 넘기지 않고 한 번만 알린다(같은 파멸 수로는 다시 알리지 않음 — deck.doomTold).
     세력 주요사건 덱(외부 신들의 전쟁 — table.tracks)은 전처럼 닿는 순간 넘긴다. */
  function tellDoomFull(table, deckName = 'agenda', check = false) {
    const agenda = table[deckName];
    if (agenda.fork) {
      return;
    }
    const lastTrack = trackOf(table, deckName) && agenda.at === agenda.codes.length - 1;
    const full = doomFull(table, deckName);
    if (!full) {
      delete agenda.doomTold;
      return;
    }
    if (check && autoOn(table) && insteadOfAdvance(table, deckName)) {
      return;
    }
    if ((check || (table.tracks && !table.sharedDoom)) && autoOn(table) && (agenda.at < agenda.codes.length - 1 || lastTrack)) {
      const code = agenda.codes[agenda.at];
      const cleared = totalDoom(table, deckName);
      const board = !table.tracks || table.sharedDoom;
      if (board) {
        clearBoardDoom(table, true);
      }
      table.doomFlip = true;
      table.doomWas = cleared;
      advance(table, deckName);
      delete table.doomFlip;
      autoLog(
        table,
        '파멸이 「' +
          nameOf(code) +
          '」의 한도(' +
          doomLimit(table, code, deckName) +
          ')에 닿아 주요사건을 넘겼어요(' +
          (board ? '판의 파멸 ' + cleared + ' 치움' : '넘친 파멸은 다음 장으로') +
          '). 뒷면 글을 처리해 주세요.',
      );
      return;
    }
    const total = totalDoom(table, deckName);
    if (agenda.doomTold === total) {
      return;
    }
    agenda.doomTold = total;
    log(
      table,
      '알림 — 판의 파멸(' +
        total +
        ')이 주요사건 「' +
        nameOf(agenda.codes[agenda.at]) +
        '」의 한도(' +
        doomLimit(table, '', deckName) +
        ')에 닿았어요. ' +
        (check
          ? '조우 카드를 뽑기 전에 주요사건을 넘기고 뒷면을 처리해 주세요.'
          : '주요사건은 다음 신화 단계의 파멸 확인 때 넘어가요(카드가 「진행될 수 있다」고 하면 주요사건 창의 「다음 장으로」).'),
    );
  }

  /* 조우 카드 한 장. 적이면 뽑은 조사자와 교전한 채 그 장소에 놓고, 장소는 따로 둔 카드로. 그 밖은 공개한 줄에 「놓인 채로」(held) 남는다 —
     12-09 14:27 망령 「치우기 하기전엔 버린 더미로 가면 안되지」: 버린 더미로는 치우기 · 버린 더미에 끌어 놓기 · 다음 공개(줄이 바뀔 때)에서 간다. */
  /* 12-14 망령 「테스트 플레이 진행하면서 이상한 점 없는지」: 폭로로 곧장 위협 영역에 간 재앙은 공개한 줄에서 빠져 채팅에 「조우」 줄이 안 남았다 —
     뽑은 카드들([{ code, seat }] — 급증으로 더 뽑은 것까지)을 돌려주어 채팅은 그것으로 적는다. */
  /* 12-23 00:40 망령 「시끄러운 소음을 폭로를 우측 채팅창으로만 처리하고 안 보여줘서」: 폭로로 바로 위협 영역 · 장소로 간 카드는 공개한 줄에서 사라져 무엇이 나왔는지 보이지 않았다 —
     공개한 카드와 탁자가 한 일을 적어 두면 뽑은 사람과 조작한 사람의 화면에 폭로 창이 뜬다(room/table/04_flow.js offerReveals). 한 조작에서 뽑은 것(모두 뽑기 · 급증)은 한 창에.
     고르는 폭로 · 결정은 그 카드의 고르기 창이 따로 뜨므로 뺀다. */
  function noteReveal(table, seat, code, since) {
    if (MKH.auto.revealChoices(code).length || (table.decides || []).some((entry) => entry.code === code)) {
      return;
    }
    const did = table.log
      .slice(0, (table.logN || 0) - since)
      .map((line) => line.replace(/^R\d+ \S+ · /, '').replace(AUTO_MARK, ''))
      .filter((line) => !line.includes('조우 카드 「' + nameOf(code) + '」') && !line.endsWith('「' + nameOf(code) + '」 폭로.'))
      .reverse();
    const now = table.revealShow;
    const kept = now && now.rev === (table.rev || 0) ? now.cards : [];
    table.revealShow = { cards: kept.concat({ code, seat: seat.id, did }), rev: table.rev || 0, stamp: showStamp() };
  }

  /* 노를 저어라!(82007): 지금 장의 「뽑기 대신: …」. */
  function drewInstead(table, seat) {
    /* 12-23 불가사의한 마도서: 조사자가 걸어 둔 「다음 조우 카드 대신」. */
    if (swappedDraw(table, seat)) {
      return true;
    }
    const code = autoOn(table) && threadsNow(table).find((one) => MKH.auto.drawInstead(one).length);
    if (code) {
      autoLog(table, seat.name + ': 「' + nameOf(code) + '」 — 조우 카드를 뽑는 대신 카드의 일을 해요.');
      runEffects(table, seat, { code }, MKH.auto.drawInstead(code));
    }
    return Boolean(code);
  }

  function drawEncounter(table, seat, keepShown) {
    /* 12-23 과제 「믿음의 길을 따라」: 첫 조우 카드 대신 자기 덱에서 뽑을 수 있다(0772_onward). */
    if (asksOwnDraw(table, seat)) {
      return [];
    }
    /* 12-22 「죗값」: 혼령계 장소의 조사자는 둘째 조우 덱에서 뽑는다(079999_yonder). */
    if (usesSecond(table, seat)) {
      return inSecond(table, () => drawEncounter(table, seat, keepShown));
    }
    if (secondDeck(table) && !secondDeck(table).swapped) {
      secondDeck(table).last = false;
    }
    /* 12-23 헴록 베일의 운명: 조우 덱 대신 심연 밑에서(079999_abyss). */
    if (table.abyss && !table.enc.deck.length) {
      return drawFromAbyss(table, seat, keepShown);
    }
    if (seat && drewInstead(table, seat)) {
      return [];
    }
    if (!table.enc.deck.length) {
      table.enc.deck = shuffle(table.enc.discard.splice(0));
      autoLog(table, '조우 덱이 비어 조우 버린 더미를 섞어 새 조우 덱으로 했어요.');
      happen('조우 덱 바닥', { seat: seat ? seat.id : table.order[0], place: seat ? seat.at : '' });
    }
    const code = table.enc.deck.shift();
    if (!code) {
      return [];
    }
    const card = MKH.data.card(code) || { name: code };
    const since = table.logN || 0;
    if (!keepShown) {
      clearShown(table);
    }
    /* 12-17 01:22: 「비밀리에 손에 넣는다」 적(니알라토텝 5장)은 출현하지 않고 숨김 재앙처럼 폭로로 손에. */
    const secret = card.type_code === 'enemy' && MKH.auto.reveal(code).some((effect) => effect.op === 'toHand') && autoOn(table);
    const held = secret || (card.type_code !== 'enemy' && card.type_code !== 'location');
    table.enc.shown = shownList(table).concat({ code, seat: seat ? seat.id : '', held });
    const foe = card.type_code === 'enemy' && !secret ? drawnEnemy(table, code, seat, true) : null;
    if (foe && !foe.gone) {
      table.enemies.push(foe);
    } else if (card.type_code === 'location' && autoOn(table) && MKH.auto.enterBoard(code) && seat && placeOf(table, seat.at)) {
      const [cell] = cellsNear(table, placeOf(table, seat.at));
      if (cell) {
        table.places.push(newPlace(table, code, cell[0], cell[1]));
        /* 12-19 예시샷에서 찾음: 위 · 왼쪽 빈 칸(음수 칸)에 놓이면 판 밖으로 잘렸다 — 판을 붙인다. */
        settleBoard(table);
        autoLog(table, '「' + card.name + '」 — 뽑은 조사자의 장소 옆 빈 칸에 놓았어요(폭로: 판에 들어옴).');
      } else {
        table.aside.push(code);
      }
    } else if (card.type_code === 'location') {
      table.aside.push(code);
    }
    log(
      table,
      (seat ? seat.name + ': ' : '') +
        '조우 카드 「' +
        card.name +
        '」' +
        (card.type_code === 'location' && table.aside[table.aside.length - 1] === code ? ' — 장소예요. 따로 둔 카드에서 판에 놓아 주세요.' : ''),
    );
    if (seat) {
      noteDrawn(table, seat, code);
      happen('조우 카드 뽑음', { seat: seat.id, place: seat.at, codes: [code] });
      /* 12-22 방금 뽑은 조우 카드(재앙 · 적) — 「그 카드를 무르고 …」가 거둔다. */
      table.lastDrawn = { seat: seat.id, code, uid: foe && !foe.gone ? foe.uid : '' };
    }
    if (card.type_code === 'treachery' && seat) {
      table.lastReveal = { seat: seat.id, code };
    }
    /* 12-19 폭로 「판에 내기」: 조우 덱에서 나온 자산 · 이야기 · 장소도 폭로 줄이 있으면 한다(플레이 영역에 · 장소에 놓기 · 이 장소로 이동 …). */
    const revealsToo = ['asset', 'story', 'location'].includes(card.type_code) && MKH.auto.reveal(code).length > 0;
    if ((card.type_code === 'treachery' || secret || revealsToo) && autoOn(table)) {
      revealShown(table, shownList(table).length - 1);
    }
    delete table.dugUp;
    if (MKH.auto.revealChoices(code).length) {
      log(table, '알림 — 「' + card.name + '」: 하나를 골라야 해요. 공개한 카드를 눌러 골라 주세요.');
    }
    if (seat && !secret && (card.type_code === 'treachery' || revealsToo)) {
      noteReveal(table, seat, code, since);
    }
    const drawn = [{ code, seat: seat ? seat.id : '' }];
    const failed = foe && foe.gone && spawnFails(table, foe, table.enc.shown[table.enc.shown.length - 1]);
    const surged = autoOn(table) ? ruleSurge(table, seat, code) : '';
    const firstSurge = autoOn(table) && (firstDrawSurges(seat) || firstCopySurges(table, code));
    if (!table.noSurge && (failed || surged || firstSurge || (autoOn(table) && MKH.auto.hasKeyword(code, KEYWORD_SURGE)))) {
      autoLog(table, '「' + card.name + '」 — 급증' + (surged ? '(「' + nameOf(surged) + '」)' : '') + ': 한 장 더 뽑아요.');
      return drawn.concat(drawEncounter(table, seat, true));
    }
    return drawn;
  }

  /* 12-09 23:45 망령 「더 공통 자동화」: 적 · 재앙의 키워드(구문 「키워드: …」)와 적의 출현 장소(「출현: …」).
     출현 장소가 판에 있으면 거기에 놓고 그 장소의 조사자와만 교전한다. 냉담은 교전하지 않고 놓인다. */
  const KEYWORD_SURGE = '급증';
  const KEYWORD_ALOOF = '냉담';
  const KEYWORD_HUNTER = '사냥꾼';
  const KEYWORD_WARRING = '전쟁';
  const KEYWORD_RELENTLESS = '끈질김';
  const KEYWORD_ELUSIVE = '달아남';

  /* ── 달아남(Elusive — 12-17 01:35): 준비된 채로 공격하거나 공격받은 뒤 모든 교전을 풀고 이어진 장소(조사자가 없는 곳 먼저)로 가서 소진한다.
     갈 곳이 하나면 탁자가 옮기고, 여럿이면 판 밖에서 「출현 장소 고르기」와 같은 띠로 고르게 한다. */
  function flee(table, enemy) {
    const here = placeOf(table, enemy.at);
    if (!autoOn(table) || !here || !foeKeyword(table, enemy, KEYWORD_ELUSIVE) || foeRule(table, enemy, '이동 안 함')) {
      return;
    }
    const home = boardPlaceOf(table, MKH.auto.fleeHome(enemy.code));
    const near = home ? [home] : neighbors(table, here);
    const empty = near.filter((place) => !standingSeats(table).some((seat) => seat.at === place.uid));
    const choices = empty.length ? empty : near;
    Object.assign(enemy, { engaged: '', exhausted: true });
    if (choices.length === 1) {
      enemy.at = choices[0].uid;
      autoLog(table, '달아남 — 「' + nameOf(enemy.code) + '」이(가) 「' + nameOf(choices[0].code) + '」(으)로 달아나 소진했어요.');
    } else if (choices.length) {
      enemy.at = '';
      askSpawn(table, enemy, choices, '달아남 — 이어진 장소');
    }
  }

  /* ── 무리(Swarming — 12-17 01:35 망령 「은폐랑 무리떼 자동화는?」) ──
     나올 때 조사자(교전한 · 차례인 · 대표 조사자 순) 덱 위 n장을 뒷면으로 밑에 깐다(enemy.swarm — [{ code, owner }]). 무리 카드는 같은 수치의 적 한 장씩:
     적 단계에 한 번씩 따로 공격하고, 피해는 무리 카드부터 체력만큼 채우면 하나씩 쓰러뜨려 주인 덱 맨 밑으로(넘친 피해는 다음 장으로), 무리 카드가 남아 있는 동안 본체는 쓰러지지 않는다.
     본체가 다른 길로 판을 떠나면 무리 카드도 주인 덱 맨 밑으로. */
  function addSwarm(table, enemy) {
    const seat = table.seats[enemy.engaged] || table.seats[table.active] || table.seats[table.order[0]];
    const word = MKH.auto.swarmWord(enemy.code);
    const count = word
      ? countOf(table, seat, { code: enemy.code, uid: enemy.uid }, word) || 0
      : Math.max(
          MKH.auto.mobCount(enemy.code, 'swarm', Math.max(1, table.order.length)),
          ...foeParts(table, enemy, '무리').map(({ part }) => part.by),
        );
    if (!count || !seat) {
      return;
    }
    enemy.swarm = seat.deck.splice(0, count).map((code) => ({ code, owner: seat.id }));
    autoLog(table, '무리 — 「' + nameOf(enemy.code) + '」 밑에 ' + seat.name + '의 덱 위 ' + enemy.swarm.length + '장을 무리 카드로 깔았어요.');
  }

  /* 12-19 트라일로고그 「무리 2를 하나 더」: 판의 그 적(가장 나중에 나온 것)에 무리 카드를 더한다 — 세팅 일 「무리 더하기」 · 적 창의 무리 +. */
  function addSwarmCards(table, enemy, count) {
    const seat = table.seats[enemy.engaged] || table.seats[table.active] || table.seats[table.order[0]];
    if (!seat) {
      return;
    }
    enemy.swarm = (enemy.swarm || []).concat(seat.deck.splice(0, count).map((code) => ({ code, owner: seat.id })));
    log(
      table,
      '무리 — 「' + nameOf(enemy.code) + '」 밑에 ' + seat.name + '의 덱 위 카드를 무리 카드로 더 깔았어요(무리 ' + enemy.swarm.length + ').',
    );
  }
  function stepSwarmAdd(table, step) {
    const enemy = table.enemies.filter((one) => one.code === step.code).pop();
    if (enemy) {
      addSwarmCards(table, enemy, step.count);
    }
  }
  /* 적 창의 무리 −: 맨 위 무리 카드를 주인 덱 맨 밑으로. */
  function dropSwarmCard(table, enemy) {
    const card = (enemy.swarm || []).pop();
    if (card) {
      swarmHome(table, card);
      log(table, '무리 — 「' + nameOf(enemy.code) + '」의 무리 카드 하나를 주인 덱 맨 밑으로(남은 무리 ' + enemy.swarm.length + ').');
    }
  }

  function swarmHome(table, card) {
    const seat = table.seats[card.owner];
    if (seat) {
      seat.deck.push(card.code);
    }
  }

  function shedSwarm(table, enemy) {
    (enemy.swarm || []).forEach((card) => swarmHome(table, card));
    enemy.swarm = [];
  }

  /* 피해가 체력에 닿은 만큼 무리 카드를 쓰러뜨린다. 무리 카드가 남았으면 true(본체는 그대로). */
  function swarmTakes(table, enemy, health) {
    while ((enemy.swarm || []).length && enemy.damage >= health) {
      swarmHome(table, enemy.swarm.pop());
      enemy.damage -= health;
      happen('적 무리 쓰러짐', { enemy: enemy.uid, place: enemy.at, seat: (table.test && table.test.seat) || enemy.engaged || table.active });
      autoLog(table, '무리 — 「' + nameOf(enemy.code) + '」의 무리 카드 하나를 쓰러뜨렸어요(남은 무리 ' + enemy.swarm.length + ').');
    }
    return (enemy.swarm || []).length > 0;
  }

  /* ── 은폐(Concealed — 12-17 01:35) ──
     나오면 적은 그림자 속(판 밖 · enemy.shadow)에 두고, 그 적의 카드 하나 + 미끼 n장을 섞어 뽑은 조사자에게서 가까운 장소부터 고르게 하나씩 놓는다(table.minis — [{ id, uid(적 · 미끼는 빈 글), at }]).
     드러내기(장소 창 — 그 장소 장막값으로 전투 · 회피하거나 조사에 성공했을 때, 단서 · 피해 대신)는 그 장소의 카드 하나를 무작위로 뒤집는다: 미끼는 치우고, 적이면 그 장소에 나와 드러낸 조사자와 교전.
     그림자 속 적이 남지 않으면 남은 카드를 모두 치운다. */
  function conceal(table, enemy, seat, { extra = 0, but = [], places = null } = {}) {
    const own = concealCount(table, enemy);
    const count = own && own + extra;
    const near = placesByDistance(table, placeOf(table, seat && seat.at) || table.places[0]).filter((place) => !but.includes(place.uid));
    /* 탑 감옥(09517): 은폐 카드는 어디에 놓이려 하든 여기로. */
    const jail = table.places.filter((place) => place.revealed && MKH.auto.hasCardRule(place.code, '은폐 카드 여기로'));
    const order = jail.length ? jail : places && places.length ? shuffle(places.slice()) : near;
    if (!count || !order.length) {
      return;
    }
    table.spawnAsk = (table.spawnAsk || []).filter((ask) => ask.uid !== enemy.uid);
    Object.assign(enemy, { at: '', engaged: '', shadow: true });
    const cards = shuffle([enemy.uid].concat(Array.from({ length: count }, () => '')));
    table.minis = (table.minis || []).concat(cards.map((uid, index) => ({ id: nextUid(table), uid, at: order[index % order.length].uid })));
    const spread = places && places.length ? '맞는 장소에 고르게' : '가까운 장소부터';
    autoLog(table, '은폐 — 「' + nameOf(enemy.code) + '」이(가) 그림자 속으로 숨었어요(은폐 카드 ' + cards.length + '장을 ' + spread + ' 놓음).');
  }

  /* 12-23 진홍색 열쇠: 적에 인쇄된 은폐 + 지금 주요사건 · 주요목적이 주는 은폐(「은폐 얻음: …」 — 어둠 속의 교단 · 진실과 거짓). */
  function concealCount(table, enemy) {
    const players = Math.max(1, table.order.length);
    const printed = MKH.auto.mobCount(enemy.code, 'conceal', players);
    const given = ['agenda', 'act']
      .map((name) => (table[name] && table[name].codes[table[name].at]) || '')
      .flatMap((thread) => MKH.auto.givenConceal(thread))
      .filter((line) => (line.trait ? !enemy.owner && hasTraitCode(enemy.code, line.trait) : line.codes.includes(enemy.code)))
      .map((line) => line.count * (line.perInvestigator ? players : 1));
    return printed || Math.max(0, ...given);
  }

  function placesByDistance(table, from) {
    if (!from) {
      return [];
    }
    const far = distancesFrom(table, [from]);
    return table.places.slice().sort((left, right) => (far.has(left.uid) ? far.get(left.uid) : 99) - (far.has(right.uid) ? far.get(right.uid) : 99));
  }

  function minisAt(table, placeUid) {
    return (table.minis || []).filter((mini) => miniTouches(table, mini, placeUid));
  }

  /* cell 이 있으면 그 칸의 은폐 카드(장소 둘레에 놓는 시나리오 — 0770_umbra). 미리 본 은폐 카드가 있으면 본 적부터, 본 미끼는 맨 나중에. */
  function exposeMini(table, placeUid, seat, cell) {
    const bar = table.enemies.find((enemy) => !enemy.shadow && MKH.auto.hasCardRule(enemy.code, '은폐 드러내기 막음'));
    if (bar && autoOn(table)) {
      log(table, '알림 — 「' + nameOf(bar.code) + '」이(가) 판에 있는 동안은 은폐 카드를 드러낼 수 없어요.');
      return;
    }
    if (shutThisRound(table, placeOf(table, placeUid))) {
      log(table, '알림 — 이번 라운드에는 「' + placeWord(placeOf(table, placeUid)) + '」의 은폐 카드를 드러낼 수 없어요.');
      return;
    }
    const mini = pickToExpose(table, placeUid, cell);
    if (mini) {
      revealMini(table, placeUid, seat, mini);
    }
  }

  function revealMini(table, placeUid, seat, mini) {
    const place = placeOf(table, placeUid);
    if (exposeInUmbra(table, place, seat, mini)) {
      return;
    }
    table.minis = table.minis.filter((item) => item !== mini);
    const enemy = mini.uid && table.enemies.find((item) => item.uid === mini.uid);
    if (!enemy) {
      log(table, (seat ? seat.name + ': ' : '') + '「' + placeWord(place) + '」의 은폐 카드를 드러냈어요 — 미끼였어요.');
      happen('미끼 드러남', { seat: seat ? seat.id : table.active, place: placeUid });
      return;
    }
    Object.assign(enemy, { at: placeUid, shadow: false, engaged: seat && seat.at === placeUid ? seat.id : '' });
    log(
      table,
      (seat ? seat.name + ': ' : '') + '은폐 카드를 드러냈어요 — 「' + nameOf(enemy.code) + '」이(가) 「' + placeWord(place) + '」에 나왔어요.',
    );
    if (!table.shade && !table.enemies.some((item) => item.shadow)) {
      table.minis = [];
      autoLog(table, '그림자 속에 남은 적이 없어 남은 은폐 카드를 모두 치웠어요.');
    }
  }

  /* 12-23 숨어 있던 적이 드러나지 않은 채 판을 떠나면(「붉은 장갑을 낀 남자와 은폐 카드를 따로 둡니다」) 그 은폐 카드도, 남은 숨은 적이 없으면 미끼까지 함께 치운다. */
  function sweepMinis(before, after) {
    const left = (before.enemies || [])
      .filter((enemy) => enemy.shadow && !after.enemies.some((one) => one.uid === enemy.uid))
      .map((enemy) => enemy.uid);
    if (!left.length || after.shade) {
      return;
    }
    const alone = !after.enemies.some((enemy) => enemy.shadow);
    const kept = (after.minis || []).filter((mini) => !alone && !left.includes(mini.uid));
    if (kept.length < (after.minis || []).length) {
      after.minis = kept;
      autoLog(after, alone ? '그림자 속에 남은 적이 없어 은폐 카드를 모두 치웠어요.' : '판을 떠난 적의 은폐 카드를 치웠어요.');
    }
  }

  const KEYWORD_MASSIVE = '거대';

  function placesNamed(table, name) {
    return table.places.filter((place) => {
      const card = MKH.data.card(place.code) || {};
      return [card.name, card.name_en].includes(name);
    });
  }

  /* 규칙: 준비됐고 교전하지 않은 적은 같은 장소의 조사자와 교전한다(냉담 · 거대는 아니다). 조사자가 하나면 그 조사자와, 여럿이면 먹잇감에 가장 맞는 조사자와.
     그래도 여럿이면 대표 조사자에게 묻는다(0752_engage.js askEngage).
     12-23 22:45 망령 「누구와 교전할 지 선택할 수 있는 상황에도 묻지 않고 그냥 임의로 교전」: drawer(카드를 뽑은 조사자)는 출현 글이 없어 그 사람과 교전한 채
     나오는 적에만 넘긴다(먹잇감도 안 따진다). 장소가 적힌 출현 · 효과로 나오거나 옮긴 적은 null — 뽑은 사람 · 효과를 낸 사람과 저절로 붙이지 않는다. */
  function engageIfAlone(table, enemy, drawer) {
    if (!canEngage(table, enemy)) {
      return;
    }
    const mine = drawer && engageable(table, enemy).includes(drawer);
    const here = mine ? [drawer] : engageCandidates(table, enemy);
    const target = here.length === 1 ? here[0] : null;
    if (target) {
      engageWith(table, enemy, target);
      autoLog(table, '「' + nameOf(enemy.code) + '」이(가) ' + target.name + '과(와) 교전해요.');
    } else if (here.length) {
      askEngage(table, enemy, here);
    }
  }

  /* 12-17 07:59: 먹잇감(구문 「먹잇감: 가장 높은 민첩」 …)에 가장 맞는 조사자들 — 같은 값이면 여럿(사람이 정한다). */
  const PREY_VALUES = {
    의지: (seat) => seatStat(seat, 'willpower'),
    지식: (seat) => seatStat(seat, 'intellect'),
    힘: (seat) => seatStat(seat, 'combat'),
    민첩: (seat) => seatStat(seat, 'agility'),
    단서: (seat) => seat.clues || 0,
    '손 카드': (seat) => seat.hand.length,
    '남은 체력': (seat) => seatStat(seat, 'health') - (seat.damage || 0),
    '남은 정신력': (seat) => seatStat(seat, 'sanity') - (seat.horror || 0),
    피해: (seat) => seat.damage || 0,
    공포: (seat) => seat.horror || 0,
    '봉인한 피': (seat) => seat.blood || 0,
  };

  /* 「먹잇감: 주인만」 — 주인을 모르는(손으로 놓은) 적이면 가리지 않는다. */
  function preyFits(enemy, seat) {
    const rule = MKH.auto.preyOnly(enemy.code);
    if (!rule) {
      return true;
    }
    if (rule.who) {
      return (MKH.data.card(seat.origCode || seat.code) || {}).name_en === rule.who;
    }
    return !enemy.owner || enemy.owner === seat.id;
  }

  function preyTop(enemy, here) {
    const rule = MKH.auto.prey(enemy.code);
    if (!rule || here.length < 2) {
      return here;
    }
    const score = (seat) => PREY_VALUES[rule.what](seat) * (rule.most ? 1 : -1);
    const best = Math.max(...here.map(score));
    return here.filter((seat) => score(seat) === best);
  }

  function engageAt(table, placeUid) {
    table.enemies.filter((enemy) => enemy.at === placeUid).forEach((enemy) => engageIfAlone(table, enemy, null));
  }

  function drawnEnemy(table, code, seat, fresh) {
    if (!autoOn(table)) {
      return { uid: nextUid(table), code, damage: 0, exhausted: false, at: seat ? seat.at : '', engaged: seat ? seat.id : '' };
    }
    /* 12-20 당신의 집(01124) 「구울 사제가 출현할 때 여기에 대신」: 「출현: <장소> 아니면 그대로」 — 판에 그 장소가 없으면 출현 글이 없는 적처럼. */
    const named = MKH.auto.spawnPlace(code);
    const fallback = / 아니면 그대로$/.test(named);
    const wanted = named.replace(/ 아니면 그대로$/, '');
    const spawn = fallback && !placesNamed(table, wanted).length ? '' : wanted;
    const trait = MKH.auto.spawnTrait(code);
    const pick = MKH.auto.spawnPick(code);
    if (pick) {
      return pickedSpawn(table, code, seat, pick, fresh);
    }
    /* 12-17 「출현 — 다락방 또는 위층 복도」(이름 없는 것 06169b): 이름이 여럿이면 판에 있는 것 가운데서 — 둘 다 있으면 고른다. */
    if (fresh && !spawn && !trait && currentThreadCodes(table).some((one) => MKH.auto.plainToPursuit(one))) {
      return { uid: nextUid(table), code, damage: 0, exhausted: false, at: '', engaged: '', gone: '추격' };
    }
    const found = spawn ? spawnPlaces(table, spawnNamed(table, spawn.split(' or ')), false) : [];
    if (found.length > 1 && autoOn(table)) {
      return askSpawn(table, { uid: nextUid(table), code, damage: 0, exhausted: false, at: '', engaged: '' }, found, '적힌 장소');
    }
    const place = found.length === 1 ? found[0] : trait && seat ? nearestWithTrait(table, placeOf(table, seat.at), trait) : null;
    const enemy = {
      uid: nextUid(table),
      code,
      damage: 0,
      exhausted: false,
      at: place ? place.uid : (seat && (seat.at || seat.portalFrom)) || '',
      engaged: '',
    };
    if (fresh && !place && !spawn && !trait && noSpawnAt(placeOf(table, enemy.at))) {
      return Object.assign(enemy, { at: '', gone: '버리기' });
    }
    if (place) {
      autoLog(table, '「' + nameOf(code) + '」 — 「' + placeWord(place) + '」에 출현했어요.');
    } else if ((spawn || trait) && table.places.length) {
      /* 12-17 01:22: 판에서 하나로 정하지 못한 출현(「낚싯배가 있는 장소」 · 「가장 뒤쪽 장소」 · 같은 특성 둘) — 판 밖에 두고 장소를 고르게 한다. */
      return askSpawn(table, Object.assign(enemy, { at: '' }), table.places, '카드의 출현 글대로');
    } else if (spawn || trait) {
      /* 12-14 (전부 검토 — 시나리오 117개 끝까지 돌려 보기): 출현 장소를 못 정한 적을 뽑은 조사자 자리에 놓고 교전까지 걸었다 —
         출현 장소가 적힌 적은 그 조사자와 저절로 교전하지 않는다(카드대로 손으로 옮긴 뒤 교전은 적 창에서). 알림에 영어 원문이 그대로 뜨던 것도 뺀다. */
      log(
        table,
        '알림 — 「' +
          nameOf(code) +
          '」은(는) 출현 장소가 따로 적힌 적이에요. 판에서 하나로 정하지 못해 뽑은 자리에 두었으니 카드대로 옮겨 주세요(교전은 걸지 않았어요).',
      );
      enemy.calm = CALM_BY_HAND;
      return enemy;
    }
    engageIfAlone(table, enemy, place ? null : seat);
    return enemy;
  }

