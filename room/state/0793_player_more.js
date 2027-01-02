  /* ── 조각 0793_player_more.js — 셈만큼 되풀이 · 기본값 바꾸기 · 거리 안의 적 고르기 · 골라 내기 · 밑 카드 ── */
  /* 12-22 망령 「남긴것 자동화 해」: 한 장짜리로 남겼던 조사자 카드들이 함께 쓰는 일. 고르는 것은 판 위 띠 「결정」(그림 타일)으로 사람이 하고,
     탁자가 셀 수 없는 수(이번 차례에 한 행동 …)는 「수 X 고르기」로 묻는다. */

  /* ── 셈 ── */
  function wonBy(table, item) {
    return Math.max(0, item.margin !== undefined ? item.margin : table.margin || 0);
  }

  function lastTokens(table) {
    return table.test ? table.drawn : (table.lastTest || {}).tokens || [];
  }

  function printedHealth(table, code) {
    return enemyHealth(table, MKH.data.card(code) || {});
  }

  function enemyCard(enemy) {
    return MKH.data.card((enemy || {}).code) || {};
  }

  function myCards(seat) {
    return seat.play.map((item) => MKH.data.card(item.code) || {});
  }

  /* 플레이어 카드의 직업 이름들(중립은 빼고 — 겹직업은 둘 다). */
  function myClasses(seat) {
    const all = myCards(seat).flatMap((card) => [card.faction_code, card.faction2_code, card.faction3_code]);
    return new Set(all.filter((name) => name && !['neutral', 'mythos'].includes(name)));
  }

  function arcaneFilled(seat) {
    return myCards(seat).reduce((sum, card) => {
      const found = String(card.real_slot || card.slot || '').match(/(?:Arcane|비전)(?: ?x(\d))?/i);
      return sum + (found ? Number(found[1] || 1) : 0);
    }, 0);
  }

  const ARCANE_SLOTS = 2;
  const COUNT_OF = {
    '성공 차이': (table, seat, item) => wonBy(table, item),
    '판정 차이': (table) => (table.test ? Math.abs(testResult(table).total - table.test.difficulty) : 0),
    난이도: (table) => (table.test ? table.test.difficulty : 0),
    '난이도 초과': (table, seat) =>
      table.test ? Math.max(0, table.test.difficulty - ((MKH.data.card(seat.code) || {})[SEAT_STATS[table.test.skill]] || 0)) : 0,
    장막: (table, seat) => testDifficulty(table, 'investigate', seat.at),
    '고른 적 공포': (table) => enemyCard(targetEnemy(table)).enemy_horror || 0,
    '고른 적 피해 공포': (table) => (enemyCard(targetEnemy(table)).enemy_horror || 0) + (enemyCard(targetEnemy(table)).enemy_damage || 0),
    '고른 적 체력': (table) => (targetEnemy(table) ? printedHealth(table, targetEnemy(table).code) : 0),
    '고른 적 남은 체력': (table) => (targetEnemy(table) ? ENEMY_VALUES['남은 체력'](table, targetEnemy(table)) : 0),
    '고른 적 단서': (table) => (targetEnemy(table) || {}).clues || 0,
    '고른 적 파멸': (table) => (targetEnemy(table) || {}).doom || 0,
    '쓰러뜨린 적 공포': (table) => (MKH.data.card(table.lastDefeated) || {}).enemy_horror || 0,
    '쓰러뜨린 적 체력': (table) => (table.lastDefeated ? printedHealth(table, table.lastDefeated) : 0),
    '피해 공포 중 적은 쪽': (table, seat) => Math.min(seat.damage, seat.horror),
    '내 카드 직업': (table, seat) => myClasses(seat).size,
    '주머니 짝': (table) => Math.min(countOf(table, null, null, '주머니 bless'), countOf(table, null, null, '주머니 curse')),
    '비전 칸': (table, seat) => ARCANE_SLOTS + slotBonus(seat, '마법'),
    '찬 비전 칸': (table, seat) => arcaneFilled(seat),
    '받은 공격': (table, seat) => (table.lastAttack && table.lastAttack.seat === seat.id ? table.lastAttack.damage + table.lastAttack.horror : 0),
    '붙은 카드': (table, seat, item) => ((zoneItem(seat, 'play', item.uid) || {}).attached || []).length,
    '고른 적 받은 피해': (table) => (targetEnemy(table) || {}).damage || 0,
    '버린 더미 같은 카드': otherCopiesInDiscard,
    의지: (table, seat) => seatStat(seat, 'willpower'),
    지식: (table, seat) => seatStat(seat, 'intellect'),
    힘: (table, seat) => seatStat(seat, 'combat'),
    민첩: (table, seat) => seatStat(seat, 'agility'),
    '교전 적': (table, seat) => table.enemies.filter((enemy) => enemy.engaged === seat.id).length,
    '내 장소 적': (table, seat) => table.enemies.filter((enemy) => enemy.at === seat.at).length,
    '이어진 공개 장소': (table, seat) => neighbors(table, placeOf(table, seat.at)).filter((place) => place.revealed).length,
    '이 카드 파멸': (table, seat, item) => item.doom || 0,
    '성공 차이 절반': (table, seat, item) => Math.floor(wonBy(table, item) / 2),
    '올린 카드': (table) => ((table.test || {}).endCards || (table.test ? committedCards(table) : [])).length,
    단서: (table, seat) => seat.clues,
    공포: (table, seat) => seat.horror,
    피해: (table, seat) => seat.damage,
  };

  function countOf(table, seat, item, word) {
    if (COUNT_OF[word]) {
      return COUNT_OF[word](table, seat, item);
    }
    /* 「X만큼: …」 — X 를 고른 뒤에는 그대로 수. */
    if (/^\d+$/.test(word)) {
      return Number(word);
    }
    const bag = word.match(/^주머니 (\S+)$/);
    if (bag) {
      return table.bag.filter((token) => tokenIn(bag[1].split(','), token)).length;
    }
    const sealed = word.match(/^봉인한 (\S+)$/);
    if (sealed) {
      return (item.sealed || []).filter((token) => tokenIn(sealed[1].split(','), token)).length;
    }
    const drawn = word.match(/^뽑은 (\S+)$/);
    if (drawn) {
      return lastTokens(table).filter((token) => tokenIn(drawn[1].split(','), token)).length;
    }
    return tailedCount(table, seat, word, item);
  }

  /* 셈 이름을 기록에 적을 때: 카드 번호는 카드 이름으로(「주요사건 옆 54066」 → 「주요사건 옆 「피할 수 없는 죽음」」). */
  function countWord(count) {
    return count.replace(/\b\d{5}[a-z]?\b/g, (code) => '「' + nameOf(code) + '」');
  }

  function effectTimes(table, seat, item, effect) {
    const found = countOf(table, seat, item, effect.count);
    if (found === null) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 「' + countWord(effect.count) + '」을(를) 탁자가 못 세요. 카드 글대로 손으로 해 주세요.');
      return;
    }
    const times = effect.max ? Math.min(effect.max, found) : found;
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — ' + countWord(effect.count) + ' ' + times + '.');
    Array.from({ length: times }).forEach(() => runEffects(table, seat, item, effect.effects));
  }

  /* 「X」 자리에 고른 수를 넣어 읽는다(「3+X」는 더한 수로). */
  function withX(text, value) {
    return MKH.auto.parseSteps(text.replace(/(\d+)\+X/g, (all, base) => String(Number(base) + value)).replace(/X/g, String(value)));
  }

  const PAY_KEYS = { 자원: 'resources', 단서: 'clues', 공포: 'horror', 피해: 'damage' };

  function payStep(kind, count, spend) {
    if (!count) {
      return [];
    }
    if (kind === '단서') {
      return [spend ? { op: 'clues', by: -count } : { op: 'dropClues', count }];
    }
    return [{ op: PAY_KEYS[kind], by: kind === '자원' ? -count : count }];
  }

  function numbers(from, to) {
    return Array.from({ length: Math.max(0, to - from + 1) }, (none, at) => from + at);
  }

  function effectPayX(table, seat, item, effect) {
    const most = ['자원', '단서'].includes(effect.pay) ? Math.min(effect.to, seat[PAY_KEYS[effect.pay]]) : effect.to;
    const options = numbers(effect.from, most).map((value) => ({
      text: effect.pay + ' ' + value + (effect.pay === '단서' ? (effect.spend ? '개 쓰기' : '개를 내 장소에 놓기') : value ? '' : ' (안 냄)'),
      effects: payStep(effect.pay, value, effect.spend).concat(
        value || /\+X|판정 (의지|지식|힘|민첩)/.test(effect.text) ? withX(effect.text, value) : [],
      ),
    }));
    askOne(table, seat, item, options, effect.pay + '이(가) 모자라요.');
  }

  /* 고대 돌 달력: 탁자가 센 수가 X. */
  function effectCountX(table, seat, item, effect) {
    const found = countOf(table, seat, item, effect.count);
    if (found === null) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 「' + countWord(effect.count) + '」을(를) 탁자가 못 세요. 카드 글대로 손으로 해 주세요.');
    } else {
      runEffects(table, seat, item, withX(effect.text, found));
    }
  }

  /* 01-02: 「토큰 -X」를 쓰는 고르기는 그 카드에 남은 토큰까지만(전에는 충전 2개로 3을 골라 3만큼 받을 수 있었다). */
  function askTop(seat, item, effect) {
    const live = /^\{?토큰 -X(?= |\}|$)/.test(effect.text) && zoneItem(seat, 'play', item.uid);
    return live ? Math.min(effect.to, live.tokens || 0) : effect.to;
  }

  function effectAskX(table, seat, item, effect) {
    const top = askTop(seat, item, effect);
    if (top < effect.from) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 쓸 토큰이 남아 있지 않아요.');
      return;
    }
    const known = effect.known ? knownCount(table, seat, item, effect.known) : -1;
    if (known >= effect.from) {
      const value = Math.min(known, top);
      log(table, '「' + nameOf(item.code) + '」 — ' + effect.what + ' ' + value + '.');
      runEffects(table, seat, item, value ? withX(effect.text, value) : []);
      return;
    }
    const options = numbers(effect.from, top).map((value) => ({
      text: effect.what + ' ' + value,
      effects: value ? withX(effect.text, value) : [],
    }));
    askOne(table, seat, item, options, '');
  }

  /* 에이스 트리플: 세 장이 저마다 부르니 판정마다 한 번만. */
  function effectIfCopies(table, seat, item, effect) {
    const cards = table.test ? table.test.endCards || committedCards(table) : [];
    const same = cards.filter(([, code]) => nameOf(code) === nameOf(item.code)).length;
    if (same === effect.count && !table.test.copiesDone) {
      table.test.copiesDone = true;
      runEffects(table, seat, item, effect.effects);
    }
  }

  /* ── 능력 ── */
  function baseSetValue(table, seat, effect) {
    if (effect.shroud) {
      return testDifficulty(table, 'investigate', seat.at, seat);
    }
    return effect.half ? Math.floor(seat.resources / 2) : effect.value;
  }

  function effectBaseSet(table, seat, item, effect) {
    const value = baseSetValue(table, seat, effect);
    if (effect.until === '판정') {
      if (table.test) {
        table.test.baseSet = { value, pure: effect.half };
        log(
          table,
          '「' + nameOf(item.code) + '」 — 이 판정의 기본 능력값은 ' + value + (effect.half ? '(자원의 절반 — 만능 아이콘만 세요)' : '') + '.',
        );
      }
      return;
    }
    const skills = effect.skills.length ? effect.skills : table.test ? [table.test.skill] : [];
    seat.baseSets = (seat.baseSets || []).concat(skills.map((skill) => ({ skill, value, until: effect.until })));
    log(
      table,
      seat.name +
        ': 「' +
        nameOf(item.code) +
        '」 — ' +
        effect.until +
        ' 끝까지 ' +
        skills.map((skill) => MKH.text.ICONS[skill]).join(' · ') +
        '의 기본값 ' +
        value +
        '.',
    );
  }

  /* 고난의 시험대: 정해 둔 기본값(없으면 카드에 인쇄된 값). seatStat 이 묻는다. */
  function setBase(seat, key, printed, handOut) {
    const set = (seat.baseSets || []).filter((one) => one.skill === key).pop();
    if (set) {
      return set.value;
    }
    const byHand = key === 'health' || key === 'sanity' ? 0 : MKH.auto.handStats(seat.code);
    return byHand ? Math.min(byHand, seat.hand.length - handOut) : printed;
  }

  function effectUseInstead(table, seat, item, effect) {
    seat.instead = Object.assign({}, seat.instead, Object.fromEntries(effect.skills.map((skill) => [skill, effect.to])));
    const skills = effect.skills.map((skill) => MKH.text.ICONS[skill]).join(' · ');
    log(
      table,
      seat.name +
        ': 「' +
        nameOf(item.code) +
        '」 — 라운드 끝까지 ' +
        skills +
        ' 대신 ' +
        MKH.text.ICONS[effect.to] +
        '을(를) 쓸 수 있어요(높은 쪽을 셈).',
    );
  }

  function effectTurnKind(table, seat, item, effect) {
    seat.turnKinds = Object.assign({}, seat.turnKinds, { [effect.kind]: ((seat.turnKinds || {})[effect.kind] || 0) + effect.by });
    log(
      table,
      seat.name + ': 「' + nameOf(item.code) + '」 — 차례가 끝날 때까지 ' + (TEST_KINDS[effect.kind] || ['협상'])[0] + '에 +' + effect.by + '.',
    );
  }

  /* 판정에 쓰는 능력값: 정해 둔 값(실험 · 재력 과시) · 대신 쓰는 능력(정신력에 달린 문제) · 차례 보정(순찰)까지. */
  function testBase(table, seat, test, handOut) {
    if (test.baseSet && test.baseSet.pure) {
      return test.baseSet.value;
    }
    const stat = (skill) =>
      seatStat(seat, skill, test.kind, handOut) +
      auraBonus(table, seat, skill) +
      placeStatBonus(table, seat, skill) +
      alwaysSeatStat(table, seat, skill);
    const swapped = (seat.instead || {})[test.skill];
    const printed = setBase(seat, test.skill, (MKH.data.card(seat.code) || {})[SEAT_STATS[test.skill]] || 0);
    const base = Math.max(stat(test.skill), swapped ? stat(swapped) : 0) + ((seat.turnKinds || {})[test.kind] || 0);
    return test.baseSet ? Math.max(0, base - printed + test.baseSet.value) : base;
  }

  function effectNextByMargin(table, seat, item, effect) {
    effectNextTest(table, seat, item, { by: Math.min(effect.max, wonBy(table, item)) });
  }

  function effectEasier(table, seat, item, effect) {
    if (table.test) {
      table.test.difficulty = Math.max(0, table.test.difficulty - effect.by);
      log(table, '「' + nameOf(item.code) + '」 — 난이도 −' + effect.by + ' → ' + table.test.difficulty + '.');
    }
  }

  function effectMarginBy(table, seat, item, effect) {
    if (table.test) {
      const key = effect.lost ? 'shortBy' : 'marginBy';
      table.test[key] = (table.test[key] || 0) + effect.by;
      log(
        table,
        '「' + nameOf(item.code) + '」 — ' + (effect.lost ? '실패' : '성공') + '한 차이 ' + (effect.by > 0 ? '+' : '−') + Math.abs(effect.by) + '.',
      );
    }
  }

  /* 판정을 끝낼 때 적어 둔다 — 「그러면서 배우는 거지」 · 신념의 증표가 다시 열고 그 토큰을 센다. */
  /* 12-28 「우연한 발견은 자기 자신 외의 … 사본 개수만큼 … 자기 자신 포함해서 세버려요」: 낸 이벤트는 처리되는 동안 이미 버린 더미에 있다 —
     「다른 사본」을 세는 것이라 그 한 장은 뺀다. */
  function otherCopiesInDiscard(table, seat, item) {
    const copies = seat.discard.filter((code) => nameOf(code) === nameOf(item.code)).length;
    const self = (MKH.data.card(item.code) || {}).type_code === 'event' ? 1 : 0;
    return Math.max(0, copies - self);
  }

  /* 12-28 「카르코사의 첨탑 … 단서를 발견하는 대신 파멸을 제거하는 데, 둘 다 하는 버그」: 「판정 결과 넣지 않기」가 끝내기의 자동 결과만 막고
     판정 칸의 「단서 발견 · 피해 · 회피」 단추는 남겨 두어 눌리면 둘 다 됐다 — 단추도 같이 걷는다(test.noOutcome). */
  function effectNoOutcome(table) {
    if (table.test) {
      Object.assign(table.test, { noOutcome: true, outcomeDone: true });
    }
  }

  const KEEP_FOR_RETEST = ['onSymbol', 'onFail', 'onSuccess', 'successDo', 'failDo', 'amount', 'noOutcome', 'source'];

  function rememberTest(table, result) {
    const test = table.test;
    const kept = Object.fromEntries(KEEP_FOR_RETEST.filter((key) => test[key] !== undefined).map((key) => [key, test[key]]));
    table.lastTest = {
      kind: test.kind,
      skill: test.skill,
      parley: Boolean(test.parley),
      seat: test.seat,
      target: test.target,
      difficulty: test.difficulty,
      failed: result.drawn && !result.success,
      amount: testAmount(table),
      short: shortfall(table),
      total: result.fail ? 0 : result.total,
      tokens: table.drawn.concat(table.sideTokens || []),
      kept,
    };
  }

  function effectRetest(table, seat, item, effect) {
    const last = table.lastTest;
    const tester = last && table.seats[last.seat];
    if (!tester || !last.failed || table.test) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 다시 할 실패한 판정이 없어요.');
      return;
    }
    startTest(table, tester, last.kind, last.target, true);
    Object.assign(table.test, last.kept, { skill: last.skill, difficulty: last.difficulty });
    table.test.mod += effect.by;
    log(table, tester.name + ': 「' + nameOf(item.code) + '」 — 방금 실패한 판정을 다시 해요' + (effect.by ? '(+' + effect.by + ')' : '') + '.');
  }

  function effectPhaseAll(table, seat, item, effect) {
    standingSeats(table).forEach((one) => {
      const key = effect.span === '라운드' ? 'roundMods' : 'phaseMods';
      one[key] = Object.assign({}, one[key]);
      effect.mods.forEach(([skill, by]) => (one[key][skill] = (one[key][skill] || 0) + by));
    });
    const words = effect.mods.map(([skill, by]) => MKH.text.ICONS[skill] + ' ' + (by > 0 ? '+' : '−') + Math.abs(by)).join(' · ');
    log(table, '「' + nameOf(item.code) + '」 — 이번 ' + effect.span + ' 동안 조사자 모두 ' + words + '.');
  }

  function seatsNear(table, seat, reach) {
    const here = placeOf(table, seat.at);
    const uids = reach === '1칸' && here ? [here].concat(neighbors(table, here)).map((place) => place.uid) : [seat.at];
    return standingSeats(table).filter((one) => !reach || one === seat || uids.includes(one.at));
  }

  /* 판정이 열려 있는데 또 판정을 여는 일이면 줄을 세운다(크툴루 덱 — 여러 면이 저마다 판정을 시킨다). */
  function effectAsSeat(table, seat, item, effect) {
    const one = table.seats[effect.seat];
    if (table.test && hasTestEffect(effect.effects)) {
      queueTest(table, one, item, effect.effects);
      return;
    }
    runEffects(table, one, item, effect.effects);
  }

  /* 12-22 크툴루 덱 「의지가 가장 높은 조사자가 …」: 그 능력이 가장 높은(낮은) 사람 — 같으면 고르고, 여기 아무도 없으면 「없으면」. */
  function effectTopSeat(table, seat, item, effect) {
    const here = effect.here ? hereOf(table, item) : null;
    const pool = standingSeats(table).filter((one) => !effect.here || (here && one.at === here.uid));
    if (!pool.length) {
      runEffects(table, seat, item, effect.none);
      return;
    }
    const score = (one) => PREY_VALUES[effect.skill](one) * (effect.most ? 1 : -1);
    const best = Math.max(...pool.map(score));
    const options = pool
      .filter((one) => score(one) === best)
      .map((one) => ({ text: one.name, tile: { who: one.id }, effects: [{ op: 'asSeat', seat: one.id, effects: effect.effects }] }));
    askOne(table, seat || pool[0], item, options, '');
  }

  function effectToSeat(table, seat, item, effect) {
    const pool = seatsNear(table, seat, effect.reach);
    if (effect.all) {
      pool.forEach((one) => runEffects(table, one, item, effect.effects));
      return;
    }
    const options = pool.map((one) => ({
      text: one.name,
      tile: { who: one.id },
      effects: [{ op: 'asSeat', seat: one.id, effects: effect.effects }],
    }));
    askOne(table, seat, item, options, '');
  }

  /* ── 적 고르기 ── */
  const ENEMY_REACH = { 여기: 0, '1칸': 1, '2칸': 2, '2칸 공개': 2, '3칸 공개': 3 };

  function enemiesWithin(table, seat, reach) {
    if (reach === '교전') {
      return table.enemies.filter((enemy) => enemy.engaged === seat.id);
    }
    if (reach === '아무 곳' || reach === '다른 곳') {
      return table.enemies.filter((enemy) => enemy.at && (reach === '아무 곳' || enemy.at !== seat.at));
    }
    const here = placeOf(table, seat.at);
    const far = here ? distancesFrom(table, [here]) : new Map();
    const open = (enemy) => !/공개/.test(reach) || (placeOf(table, enemy.at).revealed && enemy.at !== seat.at);
    return table.enemies.filter((enemy) => far.has(enemy.at) && far.get(enemy.at) <= ENEMY_REACH[reach] && open(enemy));
  }

  function pickableEnemies(table, seat, effect) {
    return enemiesWithin(table, seat, effect.reach)
      .filter((enemy) => !effect.notElite || !isElite(enemy))
      .filter((enemy) => !effect.trait || traitsFit(enemy.code, [effect.trait]))
      .filter((enemy) => !(effect.codes || []).length || effect.codes.includes(enemy.code));
  }

  function effectWithEnemy(table, seat, item, effect) {
    askOne(table, seat, item, enemyOptions(pickableEnemies(table, seat, effect), effect.effects), '고를 적이 없어요.');
  }

  /* 12-24 01:20 망령 「바로 할건 바로 해」(길고양이 — 정예만 있는데 고양이만 버려졌다): 「적 고르기」로 끝나는 단추도 고를 적이 없으면 값을 치르기 전에 막는다. */
  DECIDE_CAN.withEnemy = (table, seat, item, effect) => pickableEnemies(table, seat, effect).length > 0;

  function enemyOptions(enemies, effects) {
    return enemies.map((enemy) => ({
      text: '「' + nameOf(enemy.code) + '」',
      tile: { enemy: enemy.uid },
      effects: [{ op: 'onEnemy', uid: enemy.uid, effects }],
    }));
  }

  /* 고른 적을 대상(table.target)으로 두고 뒤의 일을 한다. */
  function effectOnEnemy(table, seat, item, effect) {
    const before = table.target;
    table.target = effect.uid;
    runEffects(table, seat, item, effect.effects);
    if (before) {
      table.target = before;
    } else {
      delete table.target;
    }
  }

  /* 「고른 적 …」 일들은 고른 적이 아직 판에 있을 때만 한다. */
  function picked(run) {
    return (table, seat, item, effect) => {
      const enemy = targetEnemy(table);
      if (enemy) {
        run(table, seat, enemy, effect, item);
      }
    };
  }

  function engageNow(table, seat, enemy) {
    if (!isMassive(enemy)) {
      enemy.engaged = seat.id;
      log(table, seat.name + ': 「' + nameOf(enemy.code) + '」와(과) 교전했어요.');
    }
  }

  const effectPullEnemy = picked((table, seat, enemy) => {
    enemy.at = seat.at;
    log(table, '「' + nameOf(enemy.code) + '」을(를) ' + seat.name + '의 장소로 불러왔어요.');
    engageNow(table, seat, enemy);
  });

  const effectChaseEnemy = picked((table, seat, enemy) => {
    if (enemy.at !== seat.at) {
      walkSeat(table, seat, enemy.at);
    }
    if (seat.at === enemy.at) {
      engageNow(table, seat, enemy);
    }
  });

  const effectSwapEnemy = picked((table, seat, enemy) => {
    const [mine, theirs] = [seat.at, enemy.at];
    Object.assign(enemy, { at: mine, engaged: '' });
    moveSeat(table, seat, theirs, false);
    log(table, seat.name + ': 「' + nameOf(enemy.code) + '」와(과) 자리를 바꿨어요.');
  });

  /* 가장 짧은 길로 한 칸씩. 갈림길이면 고르게 한다. 닿으면 멈춘다. */
  const effectTowardEnemy = picked((table, seat, enemy, effect, item) => {
    const here = placeOf(table, seat.at);
    if (!here || enemy.at === seat.at || effect.steps < 1) {
      return;
    }
    const steps = stepsToward(table, here, [enemy.at]);
    const rest = { op: 'onEnemy', uid: enemy.uid, effects: [Object.assign({}, effect, { steps: effect.steps - 1 })] };
    const options = steps.map((place) => ({
      text: '「' + placeWord(place) + '」(으)로',
      tile: { place: place.uid },
      effects: [{ op: 'moveTo', uid: place.uid }].concat(effect.clue ? { op: 'discoverAt', uid: place.uid } : [], rest),
    }));
    askOne(table, seat, item, options, '그 적에게 가는 길을 못 찾았어요.');
  });

  const effectNudgePicked = picked((table, seat, enemy, effect, item) => {
    const from = !isElite(enemy) && placeOf(table, enemy.at);
    const reach = effect.anywhere ? table.places.filter((place) => place !== from) : from && neighbors(table, from);
    const options = (from ? reach : []).map((place) => ({
      text: '「' + placeWord(place) + '」(으)로',
      tile: { place: place.uid },
      effects: [{ op: 'enemyMoveAt', uid: enemy.uid, place: place.uid }].concat(
        effect.then && effect.then.length ? { op: 'onEnemy', uid: enemy.uid, effects: effect.then } : [],
      ),
    }));
    if (from) {
      askOne(table, seat, item, options, '이어진 장소가 없어요.');
    }
  });

  const effectTestPicked = picked((table, seat, enemy, effect, item) => {
    if (table.test) {
      log(table, '알림 — 지금 판정을 끝낸 뒤 「' + nameOf(enemy.code) + '」에게 ' + TEST_KINDS[effect.kind][0] + '을(를) 해 주세요.');
      return;
    }
    startTest(table, seat, effect.kind, enemy.uid, true);
    table.test.skill = effect.skill || table.test.skill;
    table.test.source = item.code;
  });

  const effectTapPicked = picked((table, seat, enemy, effect) => {
    enemy.exhausted = true;
    enemy.stayDown = effect.stay && !isElite(enemy);
    log(table, seat.name + ': 「' + nameOf(enemy.code) + '」을(를) 소진했어요(교전은 그대로).');
  });

  /* 적에 그때까지 붙는 것(냉담 · 글 없음 · 수치). enemyBonus · foeKeyword · enemyImmune 이 읽는다. */
  const effectMarkPicked = picked((table, seat, enemy, effect, item) => {
    const mark = { until: effect.until, what: effect.what, mods: {} };
    if (effect.what === '전투 0') {
      mark.mods.fight = -testDifficulty(table, 'fight', enemy.uid);
    }
    Array.from(effect.what.matchAll(/(전투|회피|체력|피해|공포) -(\d+|차이)/g)).forEach(([, word, count]) => {
      mark.mods[MARK_KEYS[word]] = -(count === '차이' ? wonBy(table, item) : Number(count));
    });
    /* 체력은 1 밑으로 내려가지 않는다(약화). */
    if (mark.mods.health) {
      mark.mods.health = Math.max(mark.mods.health, Math.min(0, 1 - enemyHealth(table, enemyCard(enemy), enemy)));
    }
    enemy.marks = (enemy.marks || []).concat(mark);
    log(table, '「' + nameOf(enemy.code) + '」 — ' + effect.until + '까지 ' + effect.what.replace('차이', String(wonBy(table, item))) + '.');
    if (effect.what === '냉담') {
      enemy.engaged = '';
    }
  });
  const MARK_KEYS = { 전투: 'fight', 회피: 'evade', 체력: 'health', 피해: 'damage', 공포: 'horror', 협상: 'parley' };

  function marksOf(enemy, what) {
    return (enemy.marks || []).some((mark) => mark.what === what);
  }

  function markBonus(enemy, key) {
    return (enemy.marks || []).reduce((sum, mark) => sum + (mark.mods[key] || 0), 0);
  }

  /* 이 적 하나의 키워드: 붙은 표시(냉담 · 글 없음)를 먼저 본다. */
  function foeKeyword(table, enemy, word) {
    if (marksOf(enemy, word)) {
      return true;
    }
    if (marksOf(enemy, word + ' 없음')) {
      return false;
    }
    const chased = word === KEYWORD_HUNTER ? chaseHunter(table, enemy) : null;
    if (chased !== null) {
      return chased;
    }
    const always = alwaysWord(table, enemy, word);
    return always ? always === 'gain' : !marksOf(enemy, '글 없음') && enemyKeyword(table, enemy.code, word);
  }

  function clearMarks(table, until) {
    table.enemies
      .filter((enemy) => (enemy.marks || []).some((mark) => mark.until === until))
      .forEach((enemy) => {
        enemy.marks = enemy.marks.filter((mark) => mark.until !== until);
        log(table, '「' + nameOf(enemy.code) + '」 — ' + until + '까지 붙었던 효과가 끝났어요.');
      });
  }

  /* 카나마고스의 지팡이: 따로 둔 결속 카드(그 특성)를 고른 적에. */
  const effectBondPicked = picked((table, seat, enemy, effect, item) => {
    const pool = table.aside.filter((code) => hasTraitCode(code, effect.trait));
    const options = (effect.random ? shuffle(pool.slice()).slice(0, 1) : Array.from(new Set(pool))).map((code) => ({
      text: '「' + nameOf(code) + '」',
      tile: { card: code, owner: seat.id },
      effects: [{ op: 'onEnemy', uid: enemy.uid, effects: [{ op: 'bondAt', code }] }],
    }));
    askOne(table, seat, item, options, '따로 둔 그 카드가 없어요.');
  });

  const effectBondAt = picked((table, seat, enemy, effect) => {
    const at = table.aside.indexOf(effect.code);
    if (at >= 0) {
      table.aside.splice(at, 1);
      attachToCard(table, enemy, effect.code, seat.id);
      log(table, seat.name + ': 「' + nameOf(effect.code) + '」을(를) 「' + nameOf(enemy.code) + '」에 붙였어요.');
    }
  });

  /* 적에 붙은 카드의 규칙(구문 「붙은 적: 공격 안 함 …」 — 심연의 부패 · 녹색 부패 · 진홍색 부패 · 호박색 부패). */
  function attachedRule(enemy, rule) {
    return (enemy.attached || []).some((card) => MKH.auto.hostRules(card.code).includes(rule));
  }

  function attachedRoundEnd(table) {
    table.enemies
      .filter((enemy) => attachedRule(enemy, '라운드 끝 피해 1'))
      .forEach((enemy) => {
        enemy.damage += 1;
        autoLog(table, '「' + nameOf(enemy.code) + '」 — 붙은 카드로 피해 1.');
        defeatIfDead(table, enemy);
      });
  }

  const ROT_GAIN_MAX = 5;

  function attachedDefeat(table, enemy) {
    const card = (enemy.attached || []).find((one) => MKH.auto.hostRules(one.code).includes('쓰러지면 자원'));
    const owner = card && table.seats[card.owner];
    if (owner) {
      const gain = Math.min(ROT_GAIN_MAX, printedHealth(table, enemy.code));
      owner.resources += gain;
      autoLog(table, owner.name + ': 「' + nameOf(card.code) + '」 — 자원 ' + gain + '.');
    }
  }

  /* 내 피해(공포)를 적에게: 어떻게 나눌지 여럿이면 고른다. */
  function effectPassHurt(table, seat, item, effect) {
    const enemy = effect.tested ? testedEnemy(table) : targetEnemy(table);
    if (!enemy) {
      return;
    }
    const most = isElite(enemy) ? effect.elite : effect.count;
    const have = { damage: effect.from === '공포' ? 0 : seat.damage, horror: effect.from === '피해' ? 0 : seat.horror };
    const total = Math.min(most, have.damage + have.horror);
    const options = numbers(0, total)
      .map((damage) => ({ damage, horror: total - damage }))
      .filter((split) => total && split.damage <= have.damage && split.horror <= have.horror)
      .map((split) => ({
        text: [split.damage && '피해 ' + split.damage, split.horror && '공포 ' + split.horror].filter(Boolean).join(' · ') + '을(를) 옮기기',
        effects: [Object.assign({ op: 'passHurtAt', uid: enemy.uid }, split)],
      }));
    askOne(table, seat, item, options, '옮길 피해 · 공포가 없어요.');
  }

  function effectPassHurtAt(table, seat, item, effect) {
    const enemy = table.enemies.find((one) => one.uid === effect.uid);
    if (enemy) {
      seat.damage -= effect.damage;
      seat.horror -= effect.horror;
      hurtEnemy(table, seat, enemy, effect.damage + effect.horror);
    }
  }

  function effectSplitHits(table, seat, item, effect) {
    const pool = enemiesWithin(table, seat, effect.engaged ? '교전' : effect.near ? '1칸' : '여기');
    /* 화염 방사기: 판정에서 얻은 추가 피해도 나눌 몫에 더한다. */
    const count = effect.count + (effect.more ? Math.max(0, ((table.lastTest || {}).amount || 1) - 1) : 0);
    const rest = count > 1 ? [Object.assign({}, effect, { count: count - 1, more: false })] : [];
    const options = pool.map((enemy) => ({
      text: '「' + nameOf(enemy.code) + '」에게 피해 1 (남은 ' + count + ')',
      tile: { enemy: enemy.uid },
      effects: [{ op: 'onEnemy', uid: enemy.uid, effects: [{ op: 'hurtPicked', count: 1, elite: 0 }] }].concat(rest),
    }));
    askOne(table, seat, item, options, '피해를 줄 적이 없어요.');
  }

  function effectOthersOff(table, seat, item, effect) {
    const target = table.test ? table.test.target : '';
    table.enemies
      .filter((enemy) => enemy.engaged === seat.id && enemy.uid !== target)
      .forEach((enemy) => {
        enemy.engaged = '';
        enemy.exhausted = enemy.exhausted || effect.evade;
        log(table, seat.name + ': 「' + nameOf(enemy.code) + (effect.evade ? '」을(를) 회피했어요.' : '」와(과)의 교전을 풀었어요.'));
      });
  }

  /* ── 조우 덱에서 적 고르기 ── */
  function effectHuntDeck(table, seat, item, effect) {
    const isFoe = (code) =>
      enemyCard({ code }).type_code === 'enemy' &&
      !(effect.notElite && hasTraitCode(code, 'Elite')) &&
      (!effect.trait || hasTraitCode(code, effect.trait));
    const deck = effect.top ? table.enc.deck.slice(0, effect.top) : table.enc.deck;
    const pool = Array.from(new Set(deck.concat(effect.discard ? table.enc.discard : []).filter(isFoe)));
    const options = pool.map((code) => ({
      text: '「' + nameOf(code) + '」',
      tile: { card: code },
      effects: [Object.assign({}, effect, { op: 'huntTake', code })],
    }));
    if (!options.length) {
      shuffle(table.enc.deck);
      if ((effect.none || []).length) {
        autoLog(table, '「' + nameOf(item.code) + '」 — 그런 적이 없어 조우 덱을 섞었어요.');
        runEffects(table, seat, item, effect.none);
        return;
      }
    }
    askOne(table, seat, item, options, '그런 적이 없어요(조우 덱은 섞었어요). 카드의 「없으면」 글이 있으면 손으로 해 주세요.');
  }

  function effectHuntTake(table, seat, item, effect) {
    const pile = [table.enc.deck, table.enc.discard].find((codes) => codes.includes(effect.code));
    if (!pile) {
      return;
    }
    pile.splice(pile.indexOf(effect.code), 1);
    shuffle(table.enc.deck);
    const old = new Set(table.enemies.map((enemy) => enemy.uid));
    drawThisFor(table, seat, effect.code);
    const fresh = table.enemies.find((enemy) => !old.has(enemy.uid));
    if (!fresh) {
      return;
    }
    if (effect.how !== '뽑기') {
      table.spawnAsk = (table.spawnAsk || []).filter((ask) => ask.uid !== fresh.uid);
      Object.assign(fresh, { at: seat.at, engaged: seat.id, exhausted: effect.how === '소진 교전' });
      log(table, seat.name + ': 「' + nameOf(fresh.code) + '」이(가) ' + (fresh.exhausted ? '소진된 채 ' : '') + '교전한 채 나타났어요.');
    }
    effectOnEnemy(table, seat, item, { uid: fresh.uid, effects: effect.effects });
  }

  /* ── 이동 ── */
  /* 조사자가 들어갈 수 있는 곳만(텅 빈 공간 · 개활지는 카드가 허락할 때만). */
  function walkPlaces(table, seat, effect) {
    return walkReach(table, seat, effect).filter((place) => !isVoid(place) || mayEnterVoid(seat, place));
  }

  function walkReach(table, seat, effect) {
    const here = placeOf(table, seat.at);
    if (/^\d칸$/.test(effect.reach)) {
      const far = here ? distancesFrom(table, [here]) : new Map();
      return table.places.filter((place) => far.get(place.uid) > 0 && far.get(place.uid) <= parseInt(effect.reach, 10));
    }
    if (effect.reach === '이어진 곳') {
      return here ? neighbors(table, here) : [];
    }
    return table.places.filter((place) => place !== here && Boolean(place.revealed) === (effect.reach === '공개된 곳'));
  }

  function effectWalkPick(table, seat, item, effect) {
    /* 재빠름: 성공한 차이만큼(최대 3번). */
    const left = effect.margin ? Math.min(3, wonBy(table, item)) : effect.left;
    if (!left) {
      return;
    }
    const rest = left > 1 ? [Object.assign({}, effect, { left: left - 1, margin: false })] : [];
    const options = walkPlaces(table, seat, effect)
      .filter((place) => !effect.open || place.revealed)
      .map((place) => ({
        text: '「' + placeWord(place) + '」(으)로',
        tile: { place: place.uid },
        effects: [{ op: 'walkTo', uid: place.uid, quiet: effect.quiet }].concat(rest),
      }));
    askOne(table, seat, item, options.length ? options.concat(STOP_OPTION) : [], '옮겨 갈 장소가 없어요.');
  }

  function effectWalkTo(table, seat, item, effect) {
    const mine = new Set(table.enemies.filter((enemy) => enemy.engaged === seat.id).map((enemy) => enemy.uid));
    walkSeat(table, seat, effect.uid);
    if (effect.quiet) {
      table.enemies
        .filter((enemy) => enemy.at === seat.at && !mine.has(enemy.uid))
        .forEach((enemy) => {
          enemy.engaged = enemy.engaged === seat.id ? '' : enemy.engaged;
          enemy.calm = CALM_THIS_TURN;
        });
    }
  }

  /* ── 골라 내기 ── */
  const PLAY_PILES = {
    손: (table, seat) => [[seat, 'hand']],
    '버린 더미': (table, seat) => [[seat, 'discard']],
    '버린 더미 맨 위': (table, seat) => [[seat, 'discard']],
    '모두의 버린 더미': (table) => seatList(table).map((one) => [one, 'discard']),
    덱: (table, seat) => [[seat, 'deck']],
    '아무 덱': (table) => standingSeats(table).map((one) => [one, 'deck']),
    '덱과 버린 더미': (table, seat) => [
      [seat, 'deck'],
      [seat, 'discard'],
    ],
  };

  /* 그 더미의 카드들: [{ code, owner, pile }] (같은 카드는 하나만). 「덱 위 9장」은 위에서 그만큼. */
  function cardsIn(table, seat, from, fits) {
    const top = from.match(/덱 위 (\d+)장$/);
    const piles = top ? PLAY_PILES[from.startsWith('아무') ? '아무 덱' : '덱'](table, seat) : PLAY_PILES[from](table, seat);
    const seen = new Set();
    return piles.flatMap(([owner, pile]) =>
      owner[pile]
        .slice(0, top ? Number(top[1]) : owner[pile].length)
        .filter((code) => fits(code) && !seen.has(owner.id + pile + code) && seen.add(owner.id + pile + code))
        .map((code) => ({ code, owner, pile })),
    );
  }

  function traitsFit(code, traits) {
    /* 「!Innocent」 = 그 특성이 아닌 것(먼로 경사). */
    return !traits.length || traits.some((trait) => (trait[0] === '!' ? !hasTraitCode(code, trait.slice(1)) : hasTraitCode(code, trait)));
  }

  function putCost(seat, code, cost, margin) {
    const printed = Math.max(0, Number((MKH.data.card(code) || {}).cost) || 0);
    /* 윌슨 리처즈: 방금 손으로 되돌린 도구보다 비싸지 않은 것만, 비용 없이. */
    if (cost === '이하') {
      return printed <= (seat.backCost || 0) ? 0 : Infinity;
    }
    const cut = cost === '그대로' ? 0 : cost === '-X' ? seat.backCost || 0 : cost === '-차이' ? margin || 0 : Number(cost.slice(1)) || 0;
    return cost ? Math.max(0, printed - cut) : 0;
  }

  function effectPutPick(table, seat, item, effect) {
    const pool = cardsIn(
      table,
      seat,
      effect.from,
      (code) => (MKH.data.card(code) || {}).type_code === 'asset' && !isWeakness(code) && traitsFit(code, effect.traits),
    ).filter(({ code }) => putCost(seat, code, effect.cost, wonBy(table, item)) <= seat.resources);
    const options = pool.map(({ code, owner, pile }) => ({
      text:
        '「' +
        nameOf(code) +
        '」' +
        (effect.cost && effect.cost !== '이하' ? ' (자원 ' + putCost(seat, code, effect.cost, wonBy(table, item)) + ')' : ''),
      tile: { card: code, owner: owner.id },
      effects: [
        {
          op: 'putTake',
          code,
          owner: owner.id,
          pile,
          cost: putCost(seat, code, effect.cost, wonBy(table, item)),
          after: effect.after,
          then: effect.then,
        },
      ],
    }));
    if (/^덱/.test(effect.from) && !options.length) {
      shuffle(seat.deck);
    }
    askOne(table, seat, item, options, '들일 자산이 없어요(특성 · 자원을 봐 주세요).');
  }

  function effectPutTake(table, seat, item, effect) {
    const pile = table.seats[effect.owner][effect.pile];
    const at = pile.indexOf(effect.code);
    if (at < 0) {
      return;
    }
    pile.splice(at, 1);
    if (effect.pile === 'deck') {
      shuffle(pile);
    }
    seat.resources -= effect.cost;
    const card = withCustomBonus(seat, playItem(table, effect.code));
    putInPlay(table, seat, card);
    log(
      table,
      seat.name + ': 「' + nameOf(effect.code) + '」을(를) 플레이 영역에 들였어요' + (effect.cost ? '(자원 ' + effect.cost + ')' : '') + '.',
    );
    if (effect.after === '이 카드에 얹기') {
      card.rides = item.uid;
    } else if (effect.after) {
      seat.putBacks = (seat.putBacks || []).concat({ uid: card.uid, after: effect.after });
      log(table, '「' + nameOf(effect.code) + '」 — ' + effect.after + '.');
    }
    runEffects(table, seat, card, effect.then || []);
  }

  /* 교묘한 술책 · 거울상 · 우연한 만남: 때가 되면 아직 플레이 중인 그 자산을 손 · 덱 · 버린 더미로. */
  const PUT_BACK = {
    '차례 끝에 손으로': (table, seat, uid) => leaveZone(table, seat, 'play', uid, true),
    '라운드 끝에 버리기': (table, seat, uid) => leaveZone(table, seat, 'play', uid, false),
    '라운드 끝에 덱에 섞기': (table, seat, uid) => {
      if (mixBarred(table, seat, [zoneItem(seat, 'play', uid).code])) {
        return;
      }
      leaveZone(table, seat, 'play', uid, true);
      seat.deck.push(seat.hand.pop());
      shuffle(seat.deck);
    },
  };

  function putBacksDue(table, seat, when) {
    const due = (seat.putBacks || []).filter((one) => one.after.startsWith(when));
    seat.putBacks = (seat.putBacks || []).filter((one) => !due.includes(one));
    due.filter((one) => zoneItem(seat, 'play', one.uid)).forEach((one) => PUT_BACK[one.after](table, seat, one.uid));
    if (!seat.putBacks.length) {
      delete seat.putBacks;
    }
  }

  /* 골라 손에 들면 그 카드에 「행동 없이 · 비용 −n」이 걸려 손 카드 창에서 전처럼 낸다(대상 고르기 · 판정이 그대로 되게). 낸 뒤 갈 곳은 seat.afterPlay. */
  function effectFetchPlay(table, seat, item, effect) {
    const fits = (code) =>
      (!effect.type || (MKH.data.card(code) || {}).type_code === effect.type) &&
      (MKH.data.card(code) || {}).type_code !== 'skill' &&
      !isWeakness(code) &&
      traitsFit(code, effect.traits);
    const found = cardsIn(table, seat, effect.from, fits).filter(({ code, pile }) => pile !== 'discard' || code !== item.code);
    /* 웬디의 부적: 버린 더미의 맨 위 사건 하나만. */
    const topmost = seat.discard.filter(fits).pop();
    const pool = effect.from === '버린 더미 맨 위' ? found.filter(({ code }) => code === topmost) : found;
    const options = pool.map(({ code, pile }) => ({
      text: '「' + nameOf(code) + '」',
      tile: { card: code, owner: seat.id },
      effects: [{ op: 'fetchTake', code, pile, by: effect.by, after: effect.after, paid: effect.paid }],
    }));
    askOne(table, seat, item, options, '고를 카드가 없어요.');
  }

  function effectFetchTake(table, seat, item, effect) {
    const at = seat[effect.pile].indexOf(effect.code);
    if (at < 0) {
      return;
    }
    seat[effect.pile].splice(effect.pile === 'discard' ? seat.discard.lastIndexOf(effect.code) : at, 1);
    if (effect.pile === 'deck') {
      shuffle(seat.deck);
    }
    seat.hand.push(effect.code);
    seat.nextCuts = (seat.nextCuts || []).concat({ by: effect.by, type: '', traits: [], from: item.code, free: !effect.paid, code: effect.code });
    if (effect.after) {
      seat.afterPlay = (seat.afterPlay || []).concat({ code: effect.code, to: effect.after });
    }
    log(
      table,
      '알림 — ' +
        seat.name +
        ': 「' +
        nameOf(effect.code) +
        '」을(를) 손에 들었어요. 손에서 눌러 바로 내 주세요(' +
        (effect.paid ? '행동은 전처럼' : '행동 없이') +
        (effect.by ? ' · 비용 −' + effect.by : '') +
        ').',
    );
  }

  /* 낸 사건을 버린 더미 대신 둘 곳(걸어 둔 것이 있을 때) — 낸 효과까지 하고 나서. */
  const AFTER_PLAY = {
    '덱 밑으로': (table, seat, code) => seat.deck.push(code),
    '덱에 섞기': (table, seat, code) => {
      if (mixBarred(table, seat, [code])) {
        seat.discard.push(code);
        return;
      }
      seat.deck.push(code);
      shuffle(seat.deck);
    },
    '게임에서 빼기': (table, seat, code) => (seat.removed = (seat.removed || []).concat(code)),
  };

  function settleAfterPlay(table, seat, code) {
    const mine = (seat.afterPlay || []).find((one) => one.code === code);
    const always = (MKH.data.card(code) || {}).type_code === 'event' && seat.play.some((item) => MKH.auto.eventsToBottom(item.code));
    const to = mine ? mine.to : always ? '덱 밑으로' : '';
    if (mine) {
      seat.afterPlay = seat.afterPlay.filter((one) => one !== mine);
    }
    const at = to ? seat.discard.lastIndexOf(code) : -1;
    if (at >= 0) {
      seat.discard.splice(at, 1);
      AFTER_PLAY[to](table, seat, code);
      autoLog(table, seat.name + ': 낸 「' + nameOf(code) + '」 — ' + to + '.');
    }
  }

  function effectAssetBack(table, seat, item, effect) {
    const options = seat.play
      .filter((asset) => asset.uid !== item.uid && !isPermanent(asset.code) && traitsFit(asset.code, effect.traits))
      .map((asset) => ({
        text: '「' + nameOf(asset.code) + '」',
        tile: { card: asset.code, owner: seat.id },
        effects: [{ op: 'assetBackAt', uid: asset.uid }],
      }));
    askOne(table, seat, item, options, '손으로 되돌릴 자산이 없어요.');
  }

  function effectAssetBackAt(table, seat, item, effect) {
    const asset = zoneItem(seat, 'play', effect.uid);
    if (asset) {
      seat.backCost = Math.max(0, Number((MKH.data.card(asset.code) || {}).cost) || 0);
      leaveZone(table, seat, 'play', effect.uid, true);
    }
  }

  /* ── 올린 카드 · 손 · 밑 카드 ── */
  function effectCommitBack(table, seat, item, effect) {
    if (!table.test) {
      return;
    }
    const ended = Boolean(table.test.endCards);
    const mine = ([owner, code]) => effect.all || (owner === seat && (effect.own || (MKH.data.card(code) || {}).type_code === 'skill'));
    const others = (table.test.endCards || committedCards(table)).filter((entry) => mine(entry) && entry[1] !== item.code);
    if (effect.all) {
      others.forEach(([owner, code]) => (ended ? backToHand(table, owner, code) : keepLater(table, owner, code)));
      return;
    }
    const options = others.map(([owner, code]) => ({
      text: '「' + nameOf(code) + '」',
      tile: { card: code, owner: owner.id },
      effects: [{ op: ended ? 'commitBackAt' : 'commitKeep', code }],
    }));
    askOne(table, seat, item, options, '돌려받을 다른 능력 카드가 없어요.');
  }

  function keepLater(table, owner, code) {
    table.test.keep = (table.test.keep || []).concat({ seat: owner.id, code });
    log(table, owner.name + ': 「' + nameOf(code) + '」은(는) 판정이 끝나면 손으로 돌아와요.');
  }

  function backToHand(table, owner, code) {
    const at = owner ? owner.discard.lastIndexOf(code) : -1;
    if (at >= 0) {
      owner.hand.push(...owner.discard.splice(at, 1));
      autoLog(table, owner.name + ': 올린 「' + nameOf(code) + '」이(가) 손으로 돌아왔어요.');
    }
  }

  /* 판정을 끝낼 때 버린 더미로 간 뒤 손으로 되돌릴 카드들(시행착오 · 천구 도해서). */
  function keepCommitted(table, result) {
    (table.test.keep || [])
      .filter((one) => !one.onSuccess || result.success)
      .forEach((one) => {
        const owner = table.seats[one.seat];
        const at = one.to ? owner.discard.lastIndexOf(one.code) : -1;
        if (at >= 0) {
          owner.discard.splice(at, 1);
          AFTER_PLAY[one.to](table, owner, one.code);
          autoLog(table, owner.name + ': 올린 「' + nameOf(one.code) + '」 — ' + one.to + '.');
        } else if (!one.to) {
          backToHand(table, owner, one.code);
        }
      });
  }

  function effectCommitLater(table, seat, item, effect) {
    if (table.test) {
      const to = effect.to === '손으로' ? '' : effect.to;
      table.test.keep = (table.test.keep || []).concat({ seat: seat.id, code: item.code, onSuccess: effect.onSuccess, to });
      log(table, seat.name + ': 「' + nameOf(item.code) + '」은(는) 판정이 끝나면' + (effect.onSuccess ? '(성공하면) ' : ' ') + effect.to + '.');
    } else if (effect.to === '게임에서 빼기' && seat.discard.includes(item.code)) {
      /* 12-23 또 다른 삶의 기억: 판정 뒤에 고르면 카드는 벌써 버린 더미에 있다. */
      seat.discard.splice(seat.discard.lastIndexOf(item.code), 1);
      seat.removed = (seat.removed || []).concat(item.code);
      moveLog(table, seat.name + ': 「' + nameOf(item.code) + '」을(를) 게임에서 뺐어요.', item.code);
    }
  }

  /* ── 자산 고르기(재충전 · 심야 근무 …) ── */
  /* 12-22 망령 「더 자동화 해 남은 것도」: 고른 자산에 할 일을 할 수 없는 자산은 고르기 창에 띄우지 않는다(토큰 빼기 = 토큰 있는 것 · 버리기 = 영구 아닌 것 …). */
  const ASSET_SUITS = {
    pickedTokens: (asset, effect) => (asset.tokens || 0) > 0 || (effect.by > 0 && MKH.auto.startingUses(asset.code, 1) > 0),
    assetCash: (asset) => (asset.tokens || 0) > 0,
    assetGive: (asset) => !(MKH.data.card(asset.code) || {}).permanent,
    assetOnto: (asset, effect) => !effect.under || !(MKH.data.card(asset.code) || {}).permanent,
    assetHurt: (asset, effect) => (effect.by > 0 ? soakLimit(asset, effect.take) > 0 : (asset[effect.take] || 0) > 0),
    assetClue: (asset, effect) => effect.by > 0 || (asset.clues || 0) > 0,
    assetDoom: (asset, effect) => effect.by > 0 || (asset.doom || 0) > 0,
    assetDo: (asset, effect) => {
      const only = { 준비: asset.exhausted, 소진: !asset.exhausted };
      return effect.what in only ? only[effect.what] : !(MKH.data.card(asset.code) || {}).permanent;
    },
  };

  /* 71010 무도회장: 「소진합니다. 그런 다음 치유합니다」 — 소진할 수 있으면 치유할 것이 없어도 고를 수 있다. */
  function assetSuits(asset, effects) {
    const exhausts = effects.some((effect) => effect.op === 'assetDo' && effect.what === '소진');
    const mustSuit = exhausts ? effects.filter((effect) => effect.op !== 'assetHurt' || effect.by > 0) : effects;
    return mustSuit.every((effect) => !ASSET_SUITS[effect.op] || ASSET_SUITS[effect.op](asset, effect));
  }

  function withAssetOptions(table, seat, item, effect) {
    const owners = effect.here ? seatsNear(table, seat, '같은 장소') : [seat];
    return owners.flatMap((owner) =>
      owner.play
        .filter((asset) => asset.uid !== item.uid && (MKH.data.card(asset.code) || {}).type_code === 'asset' && traitsFit(asset.code, effect.traits))
        .filter((asset) => !effect.slotted || (MKH.data.card(asset.code) || {}).slot)
        .filter((asset) => !effect.faction || factionsOf(asset.code).includes(effect.faction))
        .filter((asset) => !effect.oneHand || !/x2/.test(String((MKH.data.card(asset.code) || {}).real_slot || '')))
        .filter((asset) => !effect.uses.length || effect.uses.includes(MKH.auto.usesLabel(asset.code)))
        .filter((asset) => assetSuits(asset, effect.effects) && !(effect.once && !eachFree(table, item.code + '/' + asset.uid)))
        .map((asset) => ({
          text: '「' + nameOf(asset.code) + '」',
          tile: { card: asset.code, owner: owner.id },
          effects: [{ op: 'onAsset', owner: owner.id, uid: asset.uid, once: effect.once, effects: effect.effects }],
        })),
    );
  }

  function effectWithAsset(table, seat, item, effect) {
    askOne(table, seat, item, withAssetOptions(table, seat, item, effect), '고를 자산이 없어요.');
  }

  function effectOnAsset(table, seat, item, effect) {
    if (effect.once) {
      eachUsed(table, item.code + '/' + effect.uid);
    }
    table.pickedAsset = { owner: effect.owner, uid: effect.uid };
    runEffects(table, seat, item, effect.effects);
    delete table.pickedAsset;
  }

  function pickedAsset(run) {
    return (table, seat, item, effect) => {
      const at = table.pickedAsset;
      const asset = at && zoneItem(table.seats[at.owner], 'play', at.uid);
      if (asset) {
        run(table, table.seats[at.owner], asset, effect);
      }
    };
  }

  const ASSET_DOES = {
    버리기: (table, owner, asset) => leaveZone(table, owner, 'play', asset.uid, false),
    손으로: (table, owner, asset) => {
      owner.backCost = Math.max(0, Number((MKH.data.card(asset.code) || {}).cost) || 0);
      leaveZone(table, owner, 'play', asset.uid, true);
    },
    준비: (table, owner, asset) => (asset.exhausted = asset.exhausted && heldDown(table, asset)),
    소진: (table, owner, asset) => (asset.exhausted = true),
  };

  function effectSourceSpend(table, seat, item, effect) {
    const source = table.test && seat.play.find((one) => one.uid === table.test.sourceUid || one.code === table.test.source);
    if (source) {
      source.tokens = Math.max(0, (source.tokens || 0) + effect.by);
      log(table, seat.name + ': 「' + nameOf(source.code) + '」의 토큰 ' + signedOf(effect.by) + '(지금 ' + source.tokens + ').');
    } else {
      log(table, '알림 — 판정에 쓴 카드의 토큰 ' + signedOf(effect.by) + '을(를) 고쳐 주세요.');
    }
  }

  function effectBondedHere(table, seat, item, effect) {
    const card = zoneItem(seat, 'play', item.uid);
    const found = table.aside.filter((code) => code === effect.code);
    if (card && found.length) {
      table.aside = table.aside.filter((code) => code !== effect.code);
      card.attached = (card.attached || []).concat(found.map((code) => ({ code, owner: seat.id })));
      log(table, seat.name + ': 「' + nameOf(effect.code) + '」 ' + found.length + '장을 「' + nameOf(card.code) + '」에 붙였어요.');
    }
  }

  function effectAttachedToDeck(table, seat, item) {
    const card = zoneItem(seat, 'play', item.uid);
    const held = (card && card.attached) || [];
    const one = held[held.length - 1];
    if (one && !mixBarred(table, seat, [one.code])) {
      held.pop();
      seat.deck.push(one.code);
      shuffle(seat.deck);
      log(table, seat.name + ': 「' + nameOf(item.code) + '」에 붙은 카드 한 장을 덱에 섞었어요.');
    }
  }

  function tuckTo(table, seat, item, code) {
    const card = zoneItem(seat, 'play', item.uid);
    if (!card) {
      return false;
    }
    card.attached = (card.attached || []).concat({ code, owner: seat.id, hidden: true });
    log(table, seat.name + ': 카드 한 장을 「' + nameOf(card.code) + '」 밑에 놓았어요(' + card.attached.length + '장).');
    return true;
  }

  function handOptions(seat, item, fits, effectOf) {
    const seen = new Set();
    return seat.hand
      .filter((code) => fits(code) && !seen.has(code) && seen.add(code))
      .map((code) => ({ text: '「' + nameOf(code) + '」', tile: { card: code, owner: seat.id }, effects: effectOf(code) }));
  }

  function effectTuckHand(table, seat, item, effect) {
    const options = handOptions(
      seat,
      item,
      (code) => !effect.safe || !isWeakness(code),
      (code) => [{ op: 'tuckAt', code }],
    );
    askOne(table, seat, item, options, '손에 그런 카드가 없어요.');
  }

  /* 몇 장을 고를지는 고르기가 끝나야 안다 — 빈 덱에 한 장만 골랐으면 그 카드는 손에 남는다(FAQ 1.13). */
  function effectDeckShuffled(table, seat) {
    const only = seat.mixedCode;
    delete seat.mixedCode;
    if (only && seat.mixed === 1 && seat.deck.length === 1 && seat.deck[0] === only) {
      seat.deck = [];
      mixBarred(table, seat, [only]);
      seat.hand.push(only);
      seat.mixed = 0;
    }
    shuffle(seat.deck);
  }

  function effectHandToDeckPick(table, seat, item, effect) {
    seat.mixed = effect.again ? seat.mixed : 0;
    const next = Object.assign({}, effect, { again: true });
    const done = { text: '그만 — 덱 섞기', effects: [{ op: 'deckShuffled' }].concat(effect.effects) };
    const options = handOptions(
      seat,
      item,
      (code) => !isWeakness(code),
      (code) => [{ op: 'handIntoDeck', code }, next],
    );
    pushDecide(table, seat, item, { options: options.concat(done).map((one) => Object.assign({ manual: false }, one)), left: 1 });
  }

  function effectBurnHand(table, seat, item, effect) {
    const rest = effect.count > 1 ? [Object.assign({}, effect, { count: effect.count - 1 })] : [];
    const options = handOptions(
      seat,
      item,
      (code) => !effect.icon || ((MKH.data.card(code) || {})['skill_' + effect.icon] || 0) > 0,
      (code) => [{ op: 'handDrop', code }].concat(effect.effects, rest),
    );
    askOne(table, seat, item, options.length ? options.concat(STOP_OPTION) : [], '손에 카드가 없어요.');
  }

  function effectSwapTop(table, seat, item) {
    const options = handOptions(
      seat,
      item,
      () => true,
      (code) => [{ op: 'swapTopAt', code }],
    );
    askOne(table, seat, item, seat.deck.length ? options : [], '바꿀 카드가 없어요.');
  }

  function assistWith(table, seat, code, onSuccess) {
    table.test.assist = (table.test.assist || []).concat({ seat: seat.id, code });
    if (onSuccess) {
      table.test.keep = (table.test.keep || []).concat({ seat: seat.id, code, onSuccess: true });
    }
    log(table, seat.name + ': 「' + nameOf(code) + '」을(를) 판정에 올렸어요.');
  }

  function effectUseTucked(table, seat, item, effect) {
    const card = zoneItem(seat, 'play', item.uid);
    const options = ((card && card.attached) || []).map((one, index) => ({
      text: '「' + nameOf(one.code) + '」',
      tile: { card: one.code, owner: seat.id },
      effects: [{ op: 'tuckedOut', index, draw: effect.draw }],
    }));
    askOne(table, seat, item, options, '밑에 카드가 없어요.');
  }

  function effectTuckedOut(table, seat, item, effect) {
    const card = zoneItem(seat, 'play', item.uid);
    const [one] = card ? card.attached.splice(effect.index, 1) : [];
    if (!one) {
      return;
    }
    if (effect.draw || !table.test) {
      seat.hand.push(one.code);
      log(table, seat.name + ': 「' + nameOf(item.code) + '」 밑의 카드를 뽑았어요.');
    } else {
      assistWith(table, seat, one.code, true);
    }
  }

  /* ── 파멸 · 장막 · 쓰러짐 ── */
  function doomHolders(table) {
    const decks = agendaDecks(table).map((name) => ({ holder: table[name], text: '주요사건', tile: {} }));
    return decks
      .concat(table.enemies.map((enemy) => ({ holder: enemy, text: '「' + nameOf(enemy.code) + '」', tile: { enemy: enemy.uid } })))
      .concat(table.places.map((place) => ({ holder: place, text: '「' + placeWord(place) + '」', tile: { place: place.uid } })))
      .concat(
        seatList(table).flatMap((seat) =>
          seat.play
            .concat(seat.threat)
            .map((card) => ({ holder: card, text: '「' + nameOf(card.code) + '」', tile: { card: card.code, owner: seat.id } })),
        ),
      )
      .filter((one) => one.holder && one.holder.doom > 0);
  }

  function effectDoomAway(table, seat, item, effect) {
    const rest = effect.count > 1 ? [Object.assign({}, effect, { count: effect.count - 1 })] : [];
    const options = doomHolders(table).map((one, at) => ({
      text: one.text + '의 파멸 1',
      tile: one.tile.enemy || one.tile.place || one.tile.card ? one.tile : { plain: '주요사건의 파멸 1' },
      effects: [{ op: 'doomOffAt', at }].concat(rest),
    }));
    askOne(table, seat, item, options, '파멸이 놓인 카드가 없어요.');
  }

  function effectDoomOffAt(table, seat, item, effect) {
    const one = doomHolders(table)[effect.at];
    if (one) {
      one.holder.doom -= 1;
      log(table, seat.name + ': 「' + nameOf(item.code) + '」 — ' + one.text + '에서 파멸 1을 뺐어요.');
    }
  }

  function effectShroudDown(table, seat, item, effect) {
    const place = placeOf(table, seat.at);
    const by = effect.margin ? wonBy(table, item) : effect.by;
    if (!place || !by) {
      return;
    }
    place.shroudBy = (place.shroudBy || 0) - by;
    if (effect.until !== '계속') {
      table.shroudBacks = (table.shroudBacks || []).concat({ uid: place.uid, by, until: effect.until });
    }
    log(
      table,
      '「' +
        placeWord(place) +
        '」의 장막값 ' +
        (by > 0 ? '−' : '+') +
        Math.abs(by) +
        (effect.until === '계속' ? '' : ' (' + effect.until + ' 끝까지)') +
        '.',
    );
  }

  function clearShrouds(table, until) {
    (table.shroudBacks || [])
      .filter((one) => one.until === until)
      .forEach((one) => {
        const place = placeOf(table, one.uid);
        if (place) {
          place.shroudBy = (place.shroudBy || 0) + one.by;
        }
      });
    table.shroudBacks = (table.shroudBacks || []).filter((one) => one.until !== until);
  }

  function effectSlayEngaged(table, seat) {
    table.enemies.filter((enemy) => enemy.engaged === seat.id && !isElite(enemy)).forEach((enemy) => defeatEnemy(table, enemy.uid));
  }

  /* 「차례 끝까지」로 걸어 둔 것을 거둔다(endTurn). */
  function clearTurnEffects(table, seat) {
    clearMarks(table, '차례');
    clearBlanks(table, '차례');
    clearShrouds(table, '차례');
    seat.baseSets = (seat.baseSets || []).filter((one) => one.until !== '차례');
    passBaseSets(seat);
    dropTurnCuts(seat);
    delete seat.turnKinds;
    delete seat.grants;
    delete seat.farFight;
    delete seat.noTokens;
    delete seat.ease;
    delete seat.evadeHurt;
    putBacksDue(table, seat, '차례 끝');
  }

  /* 운명의 파도 · 줄행랑: 이번 라운드가 끝날 때 하는 일(seat.roundEnd — 정비를 마칠 때). */
  function effectAtRoundEnd(table, seat, item, effect) {
    seat.roundEnd = (seat.roundEnd || []).concat({ code: item.code, text: effect.text });
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 라운드가 끝날 때 할 일을 적어 두었어요(' + effect.text + ').');
  }

  function roundEndDue(table, seat) {
    const due = seat.roundEnd || [];
    delete seat.roundEnd;
    due.forEach((one) => {
      autoLog(table, seat.name + ': 「' + nameOf(one.code) + '」 — 라운드가 끝날 때의 일.');
      runEffects(table, seat, { code: one.code, uid: '' }, MKH.auto.parseSteps(one.text));
    });
  }

  /* 안티키티라 기계: 다음 차례에 행동 더(「행동 -1 다음 차례까지」의 반대 — seat.actionDebt 를 덜어 둔다). */
  function effectActionBonus(table, seat, item, effect) {
    seat.actionDebt = (seat.actionDebt || 0) - effect.count;
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 다음 차례에 행동 ' + (effect.count > 0 ? '+' : '−') + Math.abs(effect.count) + '.');
  }

  /* 불안한 평화: 이번 라운드의 신화 단계 조우 카드 뽑기를 건너뛴다(06 drawEncounterForAll). */
  function effectSkipDraw(table, seat, item) {
    table.skipDraw = { round: table.round, code: item.code };
    log(table, '「' + nameOf(item.code) + '」 — 이번 신화 단계에는 조우 카드를 뽑지 않아요.');
  }

  /* 재활용: 버린 더미의 자산을 골라 게임에서 빼고 인쇄 비용만큼 자원. */
  function effectScrapAsset(table, seat, item, effect) {
    const pool = cardsIn(table, seat, '버린 더미', (code) => (MKH.data.card(code) || {}).type_code === 'asset' && traitsFit(code, effect.traits));
    const options = pool.map(({ code }) => ({
      text: '「' + nameOf(code) + '」 (자원 ' + putCost(seat, code, '그대로') + ')',
      tile: { card: code, owner: seat.id },
      effects: [{ op: 'scrapAt', code }],
    }));
    askOne(table, seat, item, options, '버린 더미에 그 자산이 없어요.');
  }

  function effectScrapAt(table, seat, item, effect) {
    const at = seat.discard.lastIndexOf(effect.code);
    if (at >= 0) {
      seat.discard.splice(at, 1);
      seat.removed = (seat.removed || []).concat(effect.code);
      seat.resources += putCost(seat, effect.code, '그대로');
      log(
        table,
        seat.name + ': 「' + nameOf(effect.code) + '」을(를) 게임에서 빼고 자원 ' + putCost(seat, effect.code, '그대로') + '을(를) 얻었어요.',
      );
    }
  }

  /* 정교한 교란: 가까운 적마다 뒤의 일(고르는 일이면 적마다 하나씩). */
  function effectEachEnemy(table, seat, item, effect) {
    const before = table.target;
    enemiesWithin(table, seat, effect.reach).forEach((enemy) => {
      table.target = enemy.uid;
      runEffects(table, seat, item, effect.effects);
    });
    table.target = before;
  }

  /* 쫓느냐 쫓기느냐: 교전하지 않은 적마다 사냥꾼처럼 가장 가까운 조사자 쪽으로 한 걸음(첫 걸음이 갈리면 알림만). */
  function effectFoesStep(table, seat, item, effect) {
    const goals = standingSeats(table)
      .map((one) => one.at)
      .filter(Boolean);
    table.enemies
      .filter((enemy) => enemy.at && !table.seats[enemy.engaged] && !(effect.notElite && isElite(enemy)))
      .forEach((enemy) => {
        hunterMoves(table, enemy, goals);
        engageIfAlone(table, enemy, null);
      });
  }

  /* 괴수의 본질: 조우 덱 위 n장 중 하나를 골라 (고른 조사자가) 뽑고 나머지는 버린다. */
  function effectEncTopPick(table, seat, item, effect) {
    askGloria(table, seat, effect.count);
    const codes = table.enc.deck.slice(0, effect.count);
    const options = codes.map((code, at) => ({
      text: '「' + nameOf(code) + '」',
      tile: { card: code },
      effects: [{ op: 'encTopTake', codes, at }],
    }));
    askOne(table, seat, item, options, '조우 덱이 비었어요.');
  }

  function effectEncTopTake(table, seat, item, effect) {
    effect.codes.forEach((code) => {
      const at = table.enc.deck.indexOf(code);
      if (at >= 0) {
        table.enc.deck.splice(at, 1);
      }
    });
    table.enc.discard.push(...effect.codes.filter((code, at) => at !== effect.at));
    drawThisFor(table, seat, effect.codes[effect.at]);
  }

  /* 매혹적인 발견: 덱 위 n장 중 몇 장을 하나씩 골라 손으로, 다 고르면 덱을 섞는다. */
  function effectTopPick(table, seat, item, effect) {
    const codes = effect.codes || seat.deck.slice(0, effect.count);
    const fits = (code) => (!effect.type || (MKH.data.card(code) || {}).type_code === effect.type) && traitsFit(code, effect.traits || []);
    const done = effect.bury ? [] : [{ op: 'deckShuffled' }];
    const options = codes.map((code, at) => {
      if (!fits(code)) {
        return null;
      }
      const rest = codes.filter((one, index) => index !== at);
      const next = effect.left > 1 && rest.length ? [Object.assign({}, effect, { codes: rest, left: effect.left - 1 })] : done;
      return { text: '「' + nameOf(code) + '」', tile: { card: code, owner: seat.id }, effects: [{ op: 'deckTake', code }].concat(next) };
    });
    const found = options.filter(Boolean);
    if (!found.length) {
      log(table, seat.name + ': 덱 위 ' + codes.length + '장에 맞는 카드가 없어요' + (effect.bury ? '.' : ' — 덱을 섞었어요.'));
      seat.deck = effect.bury ? seat.deck : shuffle(seat.deck);
      return;
    }
    askOne(table, seat, item, effect.upTo ? found.concat({ text: '그만 고르기', effects: done }) : found, '');
  }

  function effectDeckTake(table, seat, item, effect) {
    const at = seat.deck.indexOf(effect.code);
    if (at >= 0) {
      seat.hand.push(...seat.deck.splice(at, 1));
      moveLog(table, seat.name + ': 덱에서 「' + nameOf(effect.code) + '」을(를) 손으로 가져왔어요.', effect.code, { seat });
    }
  }

  /* 꿈을 따라서: 조사자마다 덱 위에서 한 장씩 모은 더미를 여럿 만들어 하나를 고른다 — 고른 더미는 각자 손으로, 남은 더미의 약점은 덱에, 나머지는 게임에서 뺀다. */
  function effectThreePiles(table, seat, item, effect) {
    const piles = numbers(0, effect.rounds - 1).map((round) =>
      standingSeats(table)
        .filter((one) => one.deck[round])
        .map((one) => [one.id, one.deck[round]]),
    );
    const options = piles
      .map((pile, at) => ({
        text: pile.map(([id, code]) => table.seats[id].name + ' 「' + nameOf(code) + '」').join(' · '),
        effects: [{ op: 'pileChosen', piles, at }],
      }))
      .filter((option) => option.text);
    askOne(table, seat, item, options, '덱이 비었어요.');
  }

  function effectPileChosen(table, seat, item, effect) {
    effect.piles.flat().forEach(([id]) => table.seats[id].deck.shift());
    effect.piles.forEach((pile, at) =>
      pile.forEach(([id, code]) => {
        const owner = table.seats[id];
        if (at === effect.at) {
          owner.hand.push(code);
        } else if (isWeakness(code)) {
          owner.deck.push(code);
          shuffle(owner.deck);
        } else {
          owner.removed = (owner.removed || []).concat(code);
        }
      }),
    );
    log(table, '「' + nameOf(item.code) + '」 — 고른 더미를 각자 손으로 가져가고, 나머지는 게임에서 뺐어요(약점은 덱에 섞음).');
    effect.piles[effect.at]
      .filter(([, code]) => isWeakness(code))
      .forEach(([id, code]) =>
        log(table, '알림 — ' + table.seats[id].name + ': 뽑은 「' + nameOf(code) + '」은(는) 약점이에요. 손에서 눌러 처리해 주세요.'),
      );
  }

  /* 관찰하기 좋은 위치: 다른 장소의 단서를 내 장소로. */
  function effectClueHere(table, seat, item, effect) {
    const options = table.places
      .filter((place) => place.uid !== seat.at && place.clues > 0)
      .map((place) => ({
        text: '「' + placeWord(place) + '」에서',
        tile: { place: place.uid },
        effects: [{ op: 'clueFrom', uid: place.uid, count: effect.count }],
      }));
    askOne(table, seat, item, options.length ? options.concat(STOP_OPTION) : [], '옮겨 올 단서가 없어요.');
  }

  function effectClueFrom(table, seat, item, effect) {
    const from = placeOf(table, effect.uid);
    const here = placeOf(table, seat.at);
    if (from && here) {
      const count = Math.min(effect.count, from.clues || 0);
      from.clues -= count;
      here.clues = (here.clues || 0) + count;
      log(table, '「' + placeWord(from) + '」의 단서 ' + count + '개를 「' + placeWord(here) + '」(으)로 옮겼어요.');
    }
  }

  function clearRoundEffects(table) {
    clearMarks(table, '라운드');
    clearBlanks(table, '라운드');
    clearShrouds(table, '라운드');
    roundCalmEnds(table);
    attachedRoundEnd(table);
    seatList(table).forEach((seat) => {
      delete seat.baseSets;
      delete seat.instead;
      putBacksDue(table, seat, '라운드 끝');
      roundEndDue(table, seat);
    });
  }

  Object.assign(CARD_EFFECTS, {
    times: effectTimes,
    assetWorth: pickedAsset(effectAssetWorth),
    assetDoom: pickedAsset((table, owner, asset, effect) => (asset.doom = Math.max(0, (asset.doom || 0) + effect.by))),
    eachEnemy: effectEachEnemy,
    foesStep: effectFoesStep,
    encTopPick: effectEncTopPick,
    encTopTake: effectEncTopTake,
    topPick: effectTopPick,
    deckTake: effectDeckTake,
    threePiles: effectThreePiles,
    pileChosen: effectPileChosen,
    clueHere: effectClueHere,
    clueFrom: effectClueFrom,
    atRoundEnd: effectAtRoundEnd,
    actionBonus: effectActionBonus,
    skipDraw: effectSkipDraw,
    countX: effectCountX,
    scrapAsset: effectScrapAsset,
    scrapAt: effectScrapAt,
    payX: effectPayX,
    askX: effectAskX,
    ifCopies: effectIfCopies,
    baseSet: effectBaseSet,
    useInstead: effectUseInstead,
    turnKind: effectTurnKind,
    nextByMargin: effectNextByMargin,
    easier: effectEasier,
    marginBy: effectMarginBy,
    retest: effectRetest,
    phaseAll: effectPhaseAll,
    toSeat: effectToSeat,
    topSeat: effectTopSeat,
    asSeat: effectAsSeat,
    withEnemy: effectWithEnemy,
    onEnemy: effectOnEnemy,
    pullEnemy: effectPullEnemy,
    chaseEnemy: effectChaseEnemy,
    swapEnemy: effectSwapEnemy,
    towardEnemy: effectTowardEnemy,
    hurtPicked: picked((table, seat, enemy, effect) => hurtEnemy(table, seat, enemy, effect.elite && isElite(enemy) ? effect.elite : effect.count)),
    doomPicked: picked((table, seat, enemy, effect) => (enemy.doom = Math.max(0, (enemy.doom || 0) + effect.by))),
    tapPicked: effectTapPicked,
    testPicked: effectTestPicked,
    nudgePicked: effectNudgePicked,
    markPicked: effectMarkPicked,
    freePicked: picked((table, seat, enemy) => (enemy.engaged = '')),
    bondPicked: effectBondPicked,
    bondAt: effectBondAt,
    passHurt: effectPassHurt,
    passHurtAt: effectPassHurtAt,
    splitHits: effectSplitHits,
    othersOff: effectOthersOff,
    huntDeck: effectHuntDeck,
    huntTake: effectHuntTake,
    walkPick: effectWalkPick,
    walkTo: effectWalkTo,
    putPick: effectPutPick,
    putTake: effectPutTake,
    fetchPlay: effectFetchPlay,
    fetchTake: effectFetchTake,
    assetBack: effectAssetBack,
    assetBackAt: effectAssetBackAt,
    commitBack: effectCommitBack,
    commitKeep: (table, seat, item, effect) => table.test && keepLater(table, seat, effect.code),
    commitBackAt: (table, seat, item, effect) => backToHand(table, seat, effect.code),
    tuckHand: effectTuckHand,
    tuckAt: (table, seat, item, effect) => tuckTo(table, seat, item, effect.code) && pickFromHand(table, seat, effect.code),
    handToDeckPick: effectHandToDeckPick,
    handIntoDeck: (table, seat, item, effect) => {
      seat.deck.push(pickFromHand(table, seat, effect.code));
      seat.mixed = (seat.mixed || 0) + 1;
      seat.mixedCode = effect.code;
    },
    deckShuffled: effectDeckShuffled,
    burnHand: effectBurnHand,
    handDrop: (table, seat, item, effect) => {
      seat.discard.push(pickFromHand(table, seat, effect.code));
      log(table, seat.name + ': 「' + nameOf(effect.code) + '」을(를) 손에서 버렸어요.');
    },
    swapTop: effectSwapTop,
    swapTopAt: (table, seat, item, effect) => {
      const at = seat.hand.indexOf(effect.code);
      if (at >= 0 && seat.deck.length) {
        [seat.hand[at], seat.deck[0]] = [seat.deck[0], seat.hand[at]];
        log(table, seat.name + ': 덱 맨 위 카드와 손의 「' + nameOf(effect.code) + '」을(를) 바꿨어요.');
      }
    },
    commitTop: (table, seat) => table.test && seat.deck.length && assistWith(table, seat, seat.deck.shift(), false),
    useTucked: effectUseTucked,
    tuckedOut: effectTuckedOut,
    doomAway: effectDoomAway,
    doomOffAt: effectDoomOffAt,
    holdAgenda: (table) => {
      table.holdAgenda = true;
      log(table, '이번 신화 단계가 끝날 때까지 파멸이 차도 주요사건을 넘기지 않아요.');
    },
    shroudDown: effectShroudDown,
    trauma: (table, seat, item, effect) => addTrauma(table, seat, effect.kind, effect.count),
    fallNow: (table, seat) => cardDefeat(table, seat),
    slayEngaged: effectSlayEngaged,
    hang: (table, seat, item, effect) => {
      if (table.test) {
        table.test.hung = (table.test.hung || []).concat({ code: item.code, left: effect.count });
        log(table, '「' + nameOf(item.code) + '」 — 이 판정 동안 ' + effect.count + '번, 판정 띠의 단추로 써요.');
      }
    },
    hangUse: (table, seat, item) => {
      const hung = table.test && (table.test.hung || []).find((one) => one.code === item.code && one.left > 0);
      if (hung) {
        hung.left -= 1;
      }
    },
    sourceSpend: effectSourceSpend,
    withTested: (table, seat, item, effect) => {
      const enemy = testedEnemy(table);
      if (enemy) {
        effectOnEnemy(table, seat, item, { uid: enemy.uid, effects: effect.effects });
      }
    },
    noOutcome: effectNoOutcome,
    amountBy: (table, seat, item, effect) => table.test && (table.test.amount = (table.test.amount || 1) + effect.by),
    commitLater: effectCommitLater,
    withAsset: effectWithAsset,
    onAsset: effectOnAsset,
    pickedTokens: pickedAsset((table, owner, asset, effect) => (asset.tokens = Math.max(0, (asset.tokens || 0) + effect.by))),
    assetDo: pickedAsset((table, owner, asset, effect) => ASSET_DOES[effect.what](table, owner, asset)),
    discardPicked: picked((table, seat, enemy) => discardEnemy(table, enemy.uid)),
    bondedHere: effectBondedHere,
    attachedToDeck: effectAttachedToDeck,
  });
