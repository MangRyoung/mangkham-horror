  /* ── 조각 079999_zzzzzzzzzplay.js — 「참고」로만 알리던 플레이어 카드: 빗나간 공격 · 내는 조건 · 때릴 적 좁히기 · 그 일들(구문 js/auto 01_effects_world_zzzzzznplay · 03_syntax_vwplay) ── */
  /* 12-23 14:38 망령 「손으로 남은거 못해본 것 다 해봐」. */

  /* 규칙서 「빗나간 공격」: 다른 조사자 한 명과 교전한 적을 치다 실패하면 그 공격의 피해를 그 조사자가 받는다(산탄총은 모자란 만큼, 블랙잭은 받지 않음). */
  function strayShot(table) {
    const { test } = table;
    const enemy = test.kind === 'fight' && table.enemies.find((one) => one.uid === test.target);
    const hit = enemy && enemy.engaged !== test.seat && !isMassive(enemy) && table.seats[enemy.engaged];
    if (!hit) {
      return;
    }
    const source = test.source || '';
    const [range] = MKH.auto.cardRulesLike(source, /^빗나가면 모자란 만큼 (\d+)~(\d+)$/);
    const amount = range ? Math.min(Number(range[2]), Math.max(Number(range[1]), shortfall(table))) : testAmount(table);
    if (!amount || MKH.auto.hasCardRule(source, '빗나가면 피해 없음')) {
      return;
    }
    hit.damage += amount;
    autoLog(table, '빗나간 공격 — 「' + nameOf(enemy.code) + '」과(와) 교전한 ' + hit.name + '이(가) 피해 ' + amount + '을(를) 받았어요.');
  }

  /* 구문 「내는 조건 「…」: …」 — 안 맞는 첫 줄의 까닭. */
  function playIfWhy(table, seat, code) {
    if (!autoOn(table)) {
      return '';
    }
    const shut = MKH.auto.playIfs(code).find((line) => !line.conds.every((cond) => condMet(table, seat, cond, { code, uid: '', fromHand: false })));
    return shut ? shut.why + ' 낼 수 있어요' : '';
  }

  Object.assign(FOE_TESTS, {
    '방금 나를 공격한': (table, enemy, item, seat) => (table.lastAttack || {}).enemy === enemy.uid && table.lastAttack.seat === seat.id,
    '지난 차례부터 나를 공격한': (table, enemy, item, seat) => (enemy.struck || []).includes(seat.id),
    '남은 체력 1인': (table, enemy) => ENEMY_VALUES['남은 체력'](table, enemy) === 1,
    '전투 가장 높은': (table, enemy, item, seat) =>
      table.enemies
        .filter((other) => other.engaged === seat.id)
        .every((other) => enemyValue(table, other, 'fight') <= enemyValue(table, enemy, 'fight')),
    '회피 차이 이하': (table, enemy, item) => enemyValue(table, enemy, 'evade') <= wonBy(table, item),
  });

  /* 차례 안에서 한 행동 · 실패한 판정 수(첫 행동으로만 내는 카드 · 일당 · 구명줄). 차례가 시작될 때 비운다(turnBegins).
     12-28 「행동 2개 짜리 능력은 행동 2개가 아니라 하나만 세야 해요」: 쓴 행동 수가 아니라 한 조작 = 행동 하나로 센다. */
  function turnActsSweep(before, after) {
    if (before.round !== after.round || before.phase !== after.phase || PHASES[before.phase] !== '조사') {
      return;
    }
    const spentNow = {};
    seatList(after).forEach((seat) => {
      const was = before.seats[seat.id];
      const spent = was ? was.actions - seat.actions : 0;
      if (spent > 0) {
        seat.actsSpent = (seat.actsSpent || 0) + 1;
        spentNow[seat.id] = 1;
      }
    });
    notePhaseActs(after, spentNow);
  }

  /* 12-28 망령 「선수치기: 이번 턴에 수행된 행동 갯수만큼 ? 아이콘을 잃는 효과 미구현」: 이번 조사 단계에 모든 조사자가 한 행동 수.
     seat.actsSpent 는 제 차례가 다시 올 때까지 남아 단계의 합으로 못 쓴다. 판정을 연 조작에서 쓴 행동은 아직 끝나지 않은 행동이라 그 판정에 적어 둔다. */
  function notePhaseActs(table, spentNow) {
    const total = Object.values(spentNow).reduce((sum, spent) => sum + spent, 0);
    if (total > 0) {
      const book = table.phaseActs && table.phaseActs.round === table.round ? table.phaseActs : { round: table.round, spent: 0 };
      table.phaseActs = { round: book.round, spent: book.spent + total };
    }
    if (table.test && !table.test.actNoted) {
      table.test.actNoted = true;
      table.test.actSpent = spentNow[table.test.seat] || 0;
    }
  }

  function phaseActsDone(table, seat, test) {
    const book = table.phaseActs || {};
    const counts = book.round === table.round && PHASES[table.phase] === '조사';
    return counts ? Math.max(0, book.spent - ((test || {}).actSpent || 0)) : 0;
  }

  function clearTurnCounts(seat) {
    delete seat.actsSpent;
    delete seat.turnFails;
    delete seat.turnMoves;
    delete seat.turnHard;
  }

  Object.assign(IF_CHECKS, {
    firstAct: (table, seat) => !seat.actsSpent,
    lastAgenda: (table) => agendaDecks(table).some((name) => table[name].at >= table[name].codes.length - 1),
    testClass: (table, seat, cond) => {
      const card = MKH.data.card((table.test || {}).source) || {};
      return [card.faction_code, card.faction2_code, card.faction3_code].includes(cond.faction);
    },
  });

  /* 이 카드가 지금 판정(플레이 영역의 카드 · 이벤트)에 거는 덤: 데린저의 「다음에 다시 쏠 때」. */
  function takeNextUse(table, seat, item) {
    if (seat.nextFightOnly && item && hasTraitCode(item.code, seat.nextFightOnly)) {
      takeFightWorth(table, seat);
    }
    const live = item && item.uid && zoneItem(seat, 'play', item.uid);
    if (!live || !live.nextUse) {
      return;
    }
    if (live.nextUse.round === table.round) {
      table.test.mod += live.nextUse.by;
      autoLog(table, '「' + nameOf(live.code) + '」 — 앞서 빗나간 덤으로 이 판정 +' + live.nextUse.by + '.');
    }
    delete live.nextUse;
  }

  function effectNextUse(table, seat, item, effect) {
    const live = item.uid && zoneItem(seat, 'play', item.uid);
    if (live) {
      live.nextUse = { round: table.round, by: effect.by };
      autoLog(table, '「' + nameOf(live.code) + '」 — 이번 라운드에 다시 쓰면 판정 +' + effect.by + '.');
    }
  }

  const effectAttackAgain = picked((table, seat, enemy) => hurtEnemy(table, seat, enemy, (table.lastTest || {}).amount || 1));

  /* 마법 걸린 칼: 강화한 일격으로(또는 이미 이 공격으로) 쓰러졌으면 뒤의 일. */
  function effectHitThen(table, seat, item, effect) {
    const { target } = table.test || table.lastTest || {};
    const enemy = testedEnemy(table);
    if (enemy) {
      hurtEnemy(table, seat, enemy, effect.count);
    }
    if (target && !table.enemies.some((one) => one.uid === target)) {
      runEffects(table, seat, item, effect.effects);
    }
  }

  /* 거석 망치: 내게서 먼 쪽으로만. */
  const effectPushAway = picked((table, seat, enemy, effect, item) => {
    const from = placeOf(table, enemy.at);
    const mine = placeOf(table, seat.at);
    if (isElite(enemy) || !from || !mine) {
      return;
    }
    const near = distancesFrom(table, [from]);
    const away = distancesFrom(table, [mine]);
    const options = table.places
      .filter((place) => place !== from && near.has(place.uid) && near.get(place.uid) <= effect.steps)
      .filter((place) => (away.get(place.uid) || 0) > (away.get(from.uid) || 0))
      .map((place) => ({
        text: '「' + placeWord(place) + '」(으)로',
        tile: { place: place.uid },
        effects: [{ op: 'enemyMoveAt', uid: enemy.uid, place: place.uid }],
      }));
    askOne(table, seat, item, options.length ? options.concat(STOP_OPTION) : [], '밀어낼 장소가 없어요.');
  });

  /* 위협 사격: 여기의 정예 아닌 적을 모두 고른 한 장소로. */
  function effectHerdFoes(table, seat, item) {
    const here = placeOf(table, seat.at);
    const herd = table.enemies.filter((enemy) => here && enemy.at === here.uid && !isElite(enemy));
    const options = (herd.length ? neighbors(table, here) : []).map((place) => ({
      text: '「' + placeWord(place) + '」(으)로',
      tile: { place: place.uid },
      effects: herd.map((enemy) => ({ op: 'enemyMoveAt', uid: enemy.uid, place: place.uid })),
    }));
    askOne(table, seat, item, options, '옮길 적이나 이어진 장소가 없어요.');
  }

  /* 크느얀의 피: 정예 아닌 적을 쓰러뜨리면 그 적과 이 카드를 승점 더미로. */
  function effectTrophy(table, seat, item) {
    const code = table.lastDefeated;
    if (!code || !(table.test || {}).defeated || hasTraitCode(code, 'Elite')) {
      return;
    }
    if (!table.victory.includes(code)) {
      effectBuryDefeated(table, seat, item);
    }
    const mine = pullSelf(table, seat, item);
    if (mine) {
      table.victory.push(mine);
      autoLog(table, '「' + nameOf(mine) + '」을(를) 그 적에 붙여 승점 더미에 놓았어요.');
    }
  }

  function assetsCoded(seat, codes) {
    return seat.play.filter((asset) => codes.includes(asset.code));
  }

  function effectCluesOffAssets(table, seat, item) {
    const count = seat.play.reduce((sum, asset) => sum + (asset.clues || 0), 0);
    seat.play.forEach((asset) => asset.clues && (asset.clues = 0));
    if (count) {
      seat.clues += count;
      autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」 — 자산 위의 단서 ' + count + '개를 가져왔어요.');
    }
  }

  /* 기괴한 생장: 성공한 차이만큼 균사체가 자란다. */
  function effectGrowMine(table, seat, item, effect) {
    const [asset] = assetsCoded(seat, effect.codes);
    const by = wonBy(table, item);
    if (asset && by) {
      asset.tokens = (asset.tokens || 0) + by;
      autoLog(table, '「' + nameOf(asset.code) + '」 토큰 +' + by + '.');
    }
  }

  /* 희망이 · 열정이 · 약속이: 버리고 자동 성공한 고양이를 덱에 섞고 다른 고양이를 버린 더미에서 들인다. */
  function effectCatSwap(table, seat, item, effect) {
    const others = effect.codes.filter((code) => seat.discard.includes(code));
    const at = seat.discard.lastIndexOf(item.code);
    if (at < 0 || !others.length || mixBarred(table, seat, [item.code])) {
      return;
    }
    const options = others.map((code) => ({
      text: '「' + nameOf(code) + '」을(를) 들이기',
      tile: { card: code, owner: seat.id },
      effects: [
        { op: 'codeFromDiscard', code: item.code, to: '덱에 섞기', all: false },
        { op: 'putTake', code, owner: seat.id, pile: 'discard', cost: 0, after: '', then: [] },
      ],
    }));
    askOne(table, seat, item, options.concat(STOP_OPTION), '');
  }

  /* ── 적에 붙은 카드 ── 수갑(정예가 아니면 준비 · 파멸 안 됨) · 괴물 속박(준비하려 할 때 붙인 사람이 의지 3). */
  const STAY_DOWN_RULE = '준비 안 됨 정예 빼고';
  const NO_DOOM_RULE = '파멸 안 놓임 정예 빼고';
  const READY_TEST_RULE = /^준비하려 할 때 (의지|지식|힘|민첩) (\d+)$/;

  function boundDown(table, enemy) {
    if (!enemy.exhausted) {
      return false;
    }
    if (!isElite(enemy) && attachedRule(enemy, STAY_DOWN_RULE)) {
      autoLog(table, '「' + nameOf(enemy.code) + '」 — 붙은 카드 때문에 준비되지 않아요.');
      return true;
    }
    const tie = (enemy.attached || [])
      .map((card) => ({
        card,
        rule: MKH.auto
          .hostRules(card.code)
          .map((rule) => rule.match(READY_TEST_RULE))
          .find(Boolean),
      }))
      .find(({ rule }) => rule);
    const owner = tie && (table.seats[tie.card.owner] || seatList(table)[0]);
    if (!owner || !autoOn(table)) {
      return false;
    }
    const steps = '판정 ' + tie.rule[1] + ' ' + tie.rule[2] + ' 그리고 실패하면 {묶인 적 풀어 주기 ' + enemy.uid + '}';
    autoLog(table, '「' + nameOf(enemy.code) + '」이(가) 준비하려 해요 — 「' + nameOf(tie.card.code) + '」 판정.');
    runEffects(table, owner, { code: tie.card.code, uid: '' }, MKH.auto.parseSteps(steps));
    return true;
  }

  function effectUntie(table, seat, item, effect) {
    const enemy = table.enemies.find((one) => one.uid === effect.uid);
    const at = enemy ? (enemy.attached || []).findIndex((card) => card.code === item.code) : -1;
    if (at >= 0) {
      detachCard(table, 'enemy:' + enemy.uid, at, false);
      enemy.exhausted = false;
      log(table, '「' + nameOf(enemy.code) + '」이(가) 준비됐어요.');
    }
  }

  function noDoomSweep(before, after) {
    after.enemies
      .filter((enemy) => doomlessTrait(after, enemy) || (!isElite(enemy) && attachedRule(enemy, NO_DOOM_RULE)))
      .forEach((enemy) => {
        const was = (before.enemies.find((one) => one.uid === enemy.uid) || {}).doom || 0;
        if ((enemy.doom || 0) > was) {
          enemy.doom = was;
          autoLog(after, '「' + nameOf(enemy.code) + '」에는 카드 효과 때문에 파멸을 놓지 못해요.');
        }
      });
  }

  /* 「(모두 게임 1회)」가 이름에 적힌 행동 능력(고대 흑요석 검). */
  function actSpent(table, item, act) {
    if (!/\(모두 게임 1회\)$/.test(act.label)) {
      return false;
    }
    const key = item.code + '|' + act.label;
    if ((table.actsOnce || []).includes(key)) {
      log(table, '알림 — 「' + nameOf(item.code) + '」의 이 능력은 이번 게임에 이미 썼어요.');
      return true;
    }
    table.actsOnce = (table.actsOnce || []).concat(key);
    return false;
  }

  Object.assign(COUNT_OF, { '조우 덱': (table) => table.enc.deck.length });

  Object.assign(CARD_EFFECTS, {
    untie: effectUntie,
    goInvestigated: (table, seat) => {
      const place = placeOf(table, (table.test || table.lastTest || {}).target);
      if (place && place.uid !== seat.at) {
        moveSeat(table, seat, place.uid, false);
      }
    },
    attackAgain: effectAttackAgain,
    hitThen: effectHitThen,
    pushAway: effectPushAway,
    herdFoes: effectHerdFoes,
    goToPicked: picked((table, seat, enemy) => enemy.at !== seat.at && moveSeat(table, seat, enemy.at, false)),
    nextUse: effectNextUse,
    trophy: effectTrophy,
    cluesOffAssets: effectCluesOffAssets,
    flipMine: (table, seat, item, effect) => assetsCoded(seat, effect.codes).forEach((asset) => flipZoneItem(table, seat, 'play', asset.uid)),
    growMine: effectGrowMine,
    catSwap: effectCatSwap,
    calmAllHere: (table, seat) =>
      table.enemies.filter((enemy) => enemy.at === seat.at).forEach((enemy) => addMark(table, enemy, '공격 안 함:' + seat.id)),
  });

  /* 조작이 끝날 때마다(restSweep) — 자동 처리를 꺼도 도는 셈은 always 쪽. */
  function playSweep(before, after) {
    turnActsSweep(before, after);
    if (autoOn(after)) {
      noDoomSweep(before, after);
    }
  }
