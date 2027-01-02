  /* ── 조각 08_test.js — 판정 · 내보내는 표 ── */
  /* ── 판정 ── 계산(능력치 + 커밋 아이콘 + 보정 + 토큰)과 결과 단추만 제안한다. 난이도 · 보정은 언제든 손으로 고친다. */
  /* 판정 종류: [딱지, 능력, 행동을 쓰는가]. 대상이 있으면 난이도를 거기서 읽는다(장막 · 전투 · 회피). */
  const TEST_KINDS = {
    investigate: ['조사', 'intellect', true],
    fight: ['전투', 'combat', true],
    evade: ['회피', 'agility', true],
    willpower: ['의지 판정', 'willpower', false],
    intellect: ['지식 판정', 'intellect', false],
    combat: ['힘 판정', 'combat', false],
    agility: ['민첩 판정', 'agility', false],
  };
  const PLAIN_DIFFICULTY = 2;
  /* 숫자가 정해진 기호 토큰. 나머지 기호는 시나리오 참조 카드의 글에서 숫자를 읽는다. */
  const FIXED_TOKEN_VALUES = { bless: 2, curse: -2, frost: -1 };

  function testDifficulty(table, kind, targetUid, seat) {
    if (kind === 'investigate') {
      const place = placeOf(table, targetUid);
      const attached = place
        ? (place.attach || []).reduce((sum, code) => sum + (code.blank ? 0 : MKH.auto.attachShroud(code.code || code, code.res)), 0)
        : 0;
      /* 12-21 손 보정(장소 창 「장막값 보정」 — 손전등 · 「이 장소의 장막값 -n」 효과를 손으로): 0 밑으로는 안 내려간다. */
      /* 해골 만능 열쇠: 「장막값: =1」이 붙어 있으면 인쇄된 값 대신. */
      const set = place
        ? (place.attach || [])
            .filter((code) => !code.blank)
            .map((code) => MKH.auto.attachShroudSet(code.code || code))
            .find((value) => value !== null)
        : undefined;
      const printed = set !== undefined ? set : place ? placePrinted(table, place) : 0;
      return place ? Math.max(0, printed + attached + (place.shroudBy || 0) - shadeOver(table, place) + alwaysShroud(table, place, seat)) : 0;
    }
    const enemy = table.enemies.find((item) => item.uid === targetUid);
    if (!enemy) {
      const aim = aimOf(table, targetUid);
      return aim ? aimDifficulty(table, aim, seat) : PLAIN_DIFFICULTY;
    }
    return Math.max(0, enemyValue(table, enemy, kind, seat));
  }

  const TEST_ACTS = { investigate: '조사', fight: '전투', evade: '회피' };

  /* 12-23: free = 행동 없이 여는 판정(카드가 시키는 회피 · 단추가 행동을 따로 낸 조사) — 행동을 쓰지 않고, 「(행동 1)」이라고 적지도 않는다. */
  function startTest(table, seat, kind, targetUid, free = false) {
    const [label, skill, asAction] = TEST_KINDS[kind];
    const usesAction = asAction && !free;
    /* 12-24 부상 넷: 막힌 행동으로는 판정을 열지 않는다(전에는 알리기만 했다 — 손으로 할 때는 자동 처리를 끈다). */
    if (usesAction && actBanned(table, seat, TEST_ACTS[kind])) {
      return;
    }
    returnTokens(table);
    table.test = {
      kind,
      skill,
      seat: seat.id,
      target: targetUid || '',
      difficulty: testDifficulty(table, kind, targetUid, seat),
      committed: [],
      assist: [],
      mod: 0,
    };
    if (usesAction && seat.actions > 0) {
      seat.actions -= 1;
    }
    log(table, seat.name + ': ' + label + '을(를) 시작했어요' + (usesAction ? '(행동 1)' : '') + '.');
    seat.tests = { round: table.round, count: (seat.tests || {}).round === table.round ? seat.tests.count + 1 : 1 };
    warnBanned(table, seat, label);
    warnFoeBan(table, seat, kind, targetUid);
    if (usesAction) {
      payExtra(table, seat, TEST_ACTS[kind]);
    }
    ruleSkill(table);
    takeNextTest(table, seat);
    takeTokenRules(table, seat);
    forcedCommits(table, seat);
    starCommit(table, seat);
    struckForced(table, seat, kind, targetUid);
    testHereForced(table, seat, kind, targetUid);
  }

  /* 12-22 「차례대로 전부」(장소 묶음 — 「이 장소를 조사하려 할 때」 · 「이 장소에서 공격할 때」): 판정하는 조사자가 선 장소의 줄. 난이도를 다시 본다. */
  const TEST_HERE = { investigate: '조사할 때', fight: '전투할 때', evade: '회피할 때' };

  function testHereForced(table, seat, kind, targetUid) {
    const place = autoOn(table) && placeOf(table, seat.at);
    if (place && TEST_HERE[kind] && MKH.auto.forced(place.code, TEST_HERE[kind]).length) {
      runForced(table, seat, placeItem(place), TEST_HERE[kind]);
      if (table.test) {
        table.test.difficulty = testDifficulty(table, kind, targetUid, seat);
      }
    }
  }

  /* 12-22 「차례대로 전부」(결사단 추종자 「이 적을 공격하려 할 때 파멸 1」): 공격을 시작하자마자 하고 난이도를 다시 본다. */
  function struckForced(table, seat, kind, targetUid) {
    const enemy = kind === 'fight' && autoOn(table) && table.enemies.find((one) => one.uid === targetUid);
    if (enemy && MKH.auto.forced(enemy.code, '공격받을 때').length) {
      runForced(table, seat, { code: enemy.code, uid: enemy.uid }, '공격받을 때');
      table.test.difficulty = testDifficulty(table, kind, targetUid, seat);
    }
  }

  /* 12-17 07:59: 장소 능력의 판정(「[action]: Test [willpower] (3)」) — 능력 판정을 행동 1로 열고 난이도를 그 수로. 판정 뒤의 일은 카드 글대로 손으로. */
  /* 12-19: code 를 주면 그 장소에 놓인 카드(이야기 자산)의 판정. */
  function startPlaceTest(table, seat, placeUid, index, code = '') {
    const place = placeOf(table, placeUid);
    const source = code || place.code;
    const test = MKH.auto.placeTests(source)[index];
    if (actStopped(table, seat, { code: source }, '행동')) {
      return;
    }
    darkToll(table, seat, source);
    noteAct(table, seat, '활성화', source);
    startTest(table, seat, test.skill);
    table.test.difficulty = test.difficulty;
    table.test.source = source;
    if (test.success) {
      table.test.successDo = [{ seat: seat.id, code: source, effects: test.success }];
    }
    if (seat.actions > 0) {
      seat.actions -= 1;
    }
    log(
      table,
      seat.name +
        ': 「' +
        nameOf(source) +
        '」의 능력 — ' +
        test.label +
        ' 판정 (' +
        test.difficulty +
        ', 행동 1). ' +
        (test.success ? '성공하면 탁자가 카드 글대로 해요.' : '판정 뒤의 일은 카드 글대로 해 주세요.'),
    );
  }

  /* 하던 판정의 종류만 바꾼다(올린 카드 · 보정은 그대로, 난이도는 새 종류에 맞게). 조사는 지금 있는 장소가 대상. 행동은 더 쓰지 않는다. */
  /* 전투 · 회피의 상대가 될 수 있는 적: 그 조사자와 교전한 적과 같은 장소의 적(판정 창 · 판정 칸의 대상 고르기가 같이 쓴다). */
  function testFoes(table, seat) {
    return table.enemies.filter((enemy) => enemy.engaged === seat.id || (seat.at && enemy.at === seat.at));
  }

  /* target 을 주면 전투 · 회피의 상대를 그 적으로(17:11 망령 「전투/회피는 대상 지정도 편하면」). */
  function setTestKind(table, kind, chosen = '') {
    const test = table.test;
    const seat = table.seats[test.seat];
    const target = kind === 'investigate' ? seat.at : ['fight', 'evade'].includes(kind) ? chosen || test.target : '';
    Object.assign(test, { kind, skill: TEST_KINDS[kind][1], target, difficulty: testDifficulty(table, kind, target) });
  }

  /* 판정의 종류는 그대로 두고 쓰는 능력만 바꾼다(카드의 「… 대신 …을 사용」). 올린 카드의 아이콘도 그 능력으로 센다. */
  function setTestSkill(table, skill) {
    table.test.skill = skill;
  }

  /* 손의 카드를 판정에 올리거나 내린다. */
  function toggleCommit(table, handIndex) {
    const index = table.test.committed.indexOf(handIndex);
    if (index >= 0) {
      const code = table.seats[table.test.seat].hand[handIndex];
      refundSpent(table, code);
      freeCommitSeals(table, table.test.seat, code);
      table.test.committed.splice(index, 1);
    } else {
      const seat = table.seats[table.test.seat];
      const blocked = commitBlocked(table, seat, seat.hand[handIndex]);
      if (blocked) {
        log(table, '알림 — 「' + nameOf(seat.hand[handIndex]) + '」은(는) ' + blocked + ' 올릴 수 있어요.');
        return;
      }
      table.test.committed.push(handIndex);
      commitToll(table, seat);
      commitNowEffects(table, seat, seat.hand[handIndex]);
    }
  }

  /* 12-15 16:59 망령 「남들도 다른 사람 판정창 보고 커밋 던져줄 수 있게」: 판정하는 조사자가 아닌 사람이 올린 카드는 손에서 꺼내 test.assist([{ seat, code }])에 둔다
     (손 번호로 적는 committed 와 달리 그 사람의 손이 바뀌어도 그대로). 판정이 끝나면 주인의 버린 더미로, 내리면 주인의 손으로.
     같은 장소가 아니거나 한 사람이 둘째 장을 올리면 규칙을 알리기만 한다(막지 않는다 — 카드 효과로 되는 경우가 있다). */
  function assistCommit(table, seatId, handIndex) {
    const test = table.test;
    const seat = table.seats[seatId];
    const tester = table.seats[test.seat];
    /* 12-17 02:00 위험(Peril): 위험 카드가 연 판정에는 다른 조사자가 카드를 올리지 못한다. */
    if (test.source && MKH.data.hasPeril(test.source)) {
      log(table, '알림 — 「' + nameOf(test.source) + '」은(는) 위험 카드라 다른 조사자가 판정에 카드를 올릴 수 없어요.');
      return;
    }
    const blocked = commitBlocked(table, seat, seat.hand[handIndex]);
    if (blocked) {
      log(table, '알림 — 「' + nameOf(seat.hand[handIndex]) + '」은(는) ' + blocked + ' 올릴 수 있어요.');
      return;
    }
    const code = seat.hand.splice(handIndex, 1)[0];
    test.assist = (test.assist || []).concat([{ seat: seatId, code }]);
    log(table, seat.name + ': 「' + nameOf(code) + '」을(를) ' + tester.name + '의 판정에 올렸어요.');
    commitToll(table, seat);
    commitNowEffects(table, seat, code);
    if (seat.at !== tester.at) {
      noteLog(table, '규칙상 다른 조사자의 판정에는 같은 장소에 있어야 카드를 올릴 수 있어요(' + seat.name + '은(는) 다른 장소).');
    } else if (test.assist.filter((item) => item.seat === seatId).length > 1) {
      noteLog(
        table,
        '규칙상 다른 조사자의 판정에는 한 사람이 카드 1장까지 올려요(' +
          seat.name +
          ' ' +
          test.assist.filter((item) => item.seat === seatId).length +
          '장).',
      );
    }
  }

  function assistReturn(table, index) {
    refundSpent(table, (table.test.assist[index] || {}).code);
    const item = table.test.assist.splice(index, 1)[0];
    const seat = item && table.seats[item.seat];
    if (seat) {
      freeCommitSeals(table, seat.id, item.code);
    }
    if (seat && item.beneath) {
      log(table, seat.name + ': 밑 카드 「' + nameOf(item.code) + '」을(를) 이번 판정에서 내렸어요.');
    } else if (seat) {
      seat.hand.push(item.code);
      log(table, seat.name + ': 판정에 올린 「' + nameOf(item.code) + '」을(를) 손으로 되돌렸어요.');
    }
  }

  /* 판정을 끝내지 않고 거둘 때(판정하던 조사자를 내릴 때): 남이 올린 카드는 주인의 손으로. */
  function returnAssists(table) {
    (table.test.assist || [])
      .filter((item) => !item.beneath)
      .forEach((item) => table.seats[item.seat] && table.seats[item.seat].hand.push(item.code));
  }

  /* 판정에 올린 카드 전부 [자리, 카드] — 판정하는 조사자의 것과 남이 올린 것. */
  function committedCards(table) {
    const test = table.test;
    const tester = table.seats[test.seat];
    return test.committed
      .map((handIndex) => [tester, tester.hand[handIndex]])
      .concat((test.assist || []).map((item) => [table.seats[item.seat], item.code]));
  }

  /* 12-09 23:45 망령 「더 공통 자동화」: 판정에 올린 카드의 구문 「올리면: …」 — 추가 피해 · 추가 단서는 넣을 양을 셀 때 더하고(testAmount), 「성공하면 …」은 판정을 끝낼 때 한다. */
  /* 12-17 08:19: 「차이 n 이상이면 …」 — 성공한 차(합 − 난이도)가 n 이상일 때만 더한다. 판정 전 · 실패면 margin 은 -1. */
  function marginParts(commit, margin) {
    return [commit].concat((commit.margin || []).filter((entry) => margin >= entry.at));
  }

  function commitExtra(code, kind, margin) {
    return MKH.auto
      .commits(code)
      .flatMap((commit) => marginParts(commit, margin))
      .reduce((sum, part) => sum + (part.extra[kind] || 0), 0);
  }

  /* 성공한 차이(카드가 바꾼 만큼 더하고 0 밑으로는 안 간다 — 「차이 0 으로 성공」은 0). */
  function passedBy(table, result) {
    return table.test.zeroMargin ? 0 : Math.max(0, result.total - table.test.difficulty + (table.test.marginBy || 0));
  }

  function testMargin(table, result) {
    return result.drawn && result.success && !table.test.autoSuccess ? passedBy(table, result) : -1;
  }

  /* 성공했을 때 넣을 양(피해 · 단서): 손으로 정한 양(test.amount — 기본 1) + 지금 올려 둔 카드의 추가분(그 판정 종류에 맞는 것만). */
  function testAmount(table) {
    const base = baseAmount(table);
    return base + tokenExtra(table, base);
  }

  function baseAmount(table) {
    const test = table.test;
    const margin = testMargin(table, testResult(table));
    const extra = liveCards(table, committedCards(table)).reduce((sum, [, code]) => sum + commitExtra(code, test.kind, margin), 0);
    return Math.max(0, (test.amount || 1) + extra - (test.less || 0));
  }

  /* 12-19 아르카트의 칼날(꾸밈 「성공하면 토큰 최대 n 덜어 추가 피해」): 적을 쓰러뜨리는 데 드는 만큼만 덜어 더한다 — 남는 자원은 카드에 남긴다. */
  function tokenExtra(table, base) {
    const rule = table.test.tokenExtra;
    const item = rule ? table.seats[table.test.seat].play.find((one) => one.uid === rule.uid) : null;
    const enemy = table.enemies.find((one) => one.uid === table.test.target);
    return item && enemy ? Math.min(rule.max, item.tokens || 0, Math.max(0, healthLeft(table, enemy) - base)) : 0;
  }

  function spendTokenExtra(table, count) {
    const item = table.seats[table.test.seat].play.find((one) => one.uid === table.test.tokenExtra.uid);
    item.tokens -= count;
    log(table, '「' + nameOf(item.code) + '」에서 자원 ' + count + '을(를) 덜어 피해를 더했어요(남은 ' + item.tokens + ').');
  }

  /* 12-17 10:03: 판정에 실패했을 때 올린 카드의 「실패하면 …」(「분부대로」 · 문밖으로) — 카드의 주인이 받는다. */
  function commitFailEffects(table, cards) {
    cards.forEach(([seat, code]) => {
      const effects = MKH.auto.commits(code).flatMap((commit) => commit.fail || []);
      if (effects.length && seat) {
        autoLog(table, seat.name + ': 「' + nameOf(code) + '」 — 판정에 실패해 카드의 효과를 받았어요.');
        runEffects(table, seat, { code }, effects);
      }
    });
  }

  /* 올린 그 자리에서 하는 일(「올릴 때 …」 — 문밖으로의 자원 · 자기 희생 알림). 내렸다 다시 올려도 다시 하니 그때는 손으로 되돌린다. */
  function commitNowEffects(table, seat, code) {
    const effects = MKH.auto.commits(code).flatMap((commit) => commit.onCommit || []);
    if (effects.length && autoOn(table)) {
      autoLog(table, seat.name + ': 「' + nameOf(code) + '」 — 올린 효과를 받았어요.');
      runEffects(table, seat, { code }, effects);
    }
  }

  /* cards = [[자리, 카드]] — 카드의 효과는 그 카드의 주인이 받는다(남이 올린 카드도). */
  /* 「카드 뽑기 차이만큼 최대 n」(올 인): 성공한 차이만큼. commitSuccessEffects 가 그 동안 table.margin 에 적어 둔다. */
  function effectDrawByMargin(table, seat, item, effect) {
    effectDraw(table, seat, item, { count: Math.min(effect.max, table.margin || 0) });
  }

  /* 「판정한 적 회피」(기절 타격): 공격 판정에 성공했으면 그 적을 소진하고 교전을 푼다. */
  function effectEvadeTested(table) {
    const test = table.test;
    const enemy = test && test.kind === 'fight' && table.enemies.find((other) => other.uid === test.target);
    if (enemy && table.enemies.includes(enemy)) {
      Object.assign(enemy, { exhausted: true, engaged: '' });
      autoLog(table, '「' + nameOf(enemy.code) + '」을(를) 저절로 회피했어요(소진 · 교전 풀림).');
    }
  }

  function commitSuccessEffects(table, cards, margin) {
    cards.forEach(([seat, code]) => {
      const effects = MKH.auto
        .commits(code)
        .flatMap((commit) => marginParts(commit, margin))
        .flatMap((part) => part.success);
      if (effects.length && seat) {
        autoLog(table, seat.name + ': 「' + nameOf(code) + '」 — 판정에 성공해 카드의 효과를 받았어요.');
        table.margin = margin;
        runEffects(table, seat, { code }, effects);
        delete table.margin;
      }
    });
  }

  function tokenLine(table, token) {
    if (token !== 'elder_sign') {
      return tokenEffect(table, token);
    }
    const seat = table.seats[table.test ? table.test.seat : table.active] || {};
    return (
      String((MKH.data.card(seat.code) || {}).text || '')
        .split('\n')
        .find((part) => part.includes('[elder_sign]')) || ''
    );
  }

  /* 구문 DB 가 아는 보정: 고대 표식은 판정하는 조사자의 것, 기호 토큰은 시나리오 참조 카드의 난이도 면 것. 모르면 undefined, 세어야 하는 값(X)이면 null. */
  function knownModifier(table, token) {
    if (token === 'elder_sign') {
      const seat = table.seats[table.test ? table.test.seat : table.active] || {};
      return MKH.auto.elderSign(seat.code);
    }
    const { code, side } = refFace(table);
    return MKH.auto.tokenModifier(code, side, token);
  }

  /* 12-19 「토큰 마다 …」의 셈: 판정하는 조사자의 단서 · 그 영어 이름의 적 · 그 특성의 장소. */
  const TOKEN_COUNTS = {
    '내 단서': (table, seat) => seat.clues || 0,
    '이름 적': (table, seat, arg) => table.enemies.filter((enemy) => englishName(enemy.code) === arg.toLowerCase().replace(/^the /, '')).length,
    '특성 장소': (table, seat, arg) => table.places.filter((place) => hasTrait(place, arg)).length,
    /* 12-20 깨어난 악몽 「X 는 감염된 장소 수(어려움 · 전문가 +1)」 — 「감염 장소 +1 -1」의 +n 은 더하는 수. */
    '감염 장소': (table, seat, plus) => infestedPlaces(table).length + (Number(plus) || 0),
    /* 12-20 죽음과 혹서 「희생된 민간인 1[인원]명마다」. */
    '희생 민간인': (table) => Math.floor(civSlain(table) / Math.max(1, table.order.length)),
    /* 12-20 진홍색 열쇠 「X 는 당신이 소유한 따로 둔 공허 수」(어려움 · 전문가 「1 + …」은 「내 공허 +1 -1」). */
    '내 공허': (table, seat, plus) => ownedHollows(table, seat).length + (Number(plus) || 0),
  };

  /* 12-19 20:00 망령 「엘더 사인 효과도 공식 조사자들 거 자동화」: 고대 표식 「X = <셈>」의 셈 — 판정하는 조사자 기준(구문 js/auto.js ELDER_COUNT_NAMES).
     못 세는 셈이면 손으로(X — 판정 띠에서 보정). */
  const ELDER_COUNTS = {
    '내 장소 단서': (table, seat) => (placeOf(table, seat.at) || {}).clues || 0,
    '내 장소 적': (table, seat) => table.enemies.filter((enemy) => enemy.at === seat.at).length,
    '소진된 적': (table) => table.enemies.filter((enemy) => enemy.exhausted).length,
    '특성 자산': (table, seat, arg) => seat.play.filter((item) => arg.split('|').some((trait) => hasTraitCode(item.code, trait))).length,
    '판정 토큰': (table, seat, arg) => table.drawn.filter((token) => token === arg).length,
    '손 카드': (table, seat) => seat.hand.length,
    주머니: (table, seat, arg) => table.bag.filter((token) => token === arg).length,
    '덱 위 비용': (table, seat) => Number((MKH.data.card(seat.deck[0]) || {}).cost) || 0,
    공포: (table, seat) => seat.horror,
    피해: (table, seat) => seat.damage,
    자원: (table, seat) => seat.resources,
  };

  function countedElder(table) {
    const seat = table.seats[table.test ? table.test.seat : table.active];
    const rule = seat && MKH.auto.elderCount(seat.code);
    if (!rule) {
      return null;
    }
    return ELDER_COUNTS[rule.count] ? { value: rule.per * ELDER_COUNTS[rule.count](table, seat, rule.arg) } : { value: 0, unknown: true };
  }

  /* 고대 표식 「자동 성공(: 조건)」 — 조건이 맞으면 판정은 성공(보정값은 그대로 더해 보여 준다). */
  const ELDER_WINS = [
    [/^$/, () => true],
    [/^플레이 중 (\S+)$/, (table, seat, found) => seat.play.some((item) => item.code === found[1] || nameOf(item.code) === found[1])],
    [/^내 장소 소진된 적$/, (table, seat) => table.enemies.some((enemy) => enemy.at === seat.at && enemy.exhausted)],
  ];

  function elderWins(table) {
    const test = table.test;
    const seat = test && table.seats[test.seat];
    if (!seat || !table.drawn.includes('elder_sign')) {
      return false;
    }
    return MKH.auto.elderWins(seat.code).some((cond) =>
      ELDER_WINS.some(([pattern, check]) => {
        const found = cond.match(pattern);
        return found && check(table, seat, found);
      }),
    );
  }

  /* 고대 표식을 뽑은 자리 · 판정에 성공한 뒤 그 조사자 카드의 일(구문 「고대 표식 공개: …」 · 「고대 표식 성공하면: …」). */
  function runElder(table, when) {
    const seat = table.test && table.seats[table.test.seat];
    const steps = seat ? MKH.auto.elderEffects(seat.code, when) : [];
    if (!steps.length || !autoOn(table)) {
      return;
    }
    autoLog(table, seat.name + ': 고대 표식 — ' + (when === '성공' ? '판정에 성공해 ' : '') + '조사자 카드의 일.');
    runEffects(table, seat, { code: seat.code }, steps);
  }

  /* 그 토큰이 「토큰 마다」 줄이면 { value } · 셀 수 없으면 { unknown }, 아니면 null. */
  function countedToken(table, token) {
    const { code, side } = refFace(table);
    const counted = MKH.auto.tokenCount(code, side, token);
    if (counted) {
      return tokenWorth(table, counted);
    }
    const rule = MKH.auto.tokenEach(code, side, token);
    if (!rule) {
      return null;
    }
    if (!TOKEN_COUNTS[rule.count]) {
      return { value: 0, unknown: true };
    }
    const seat = table.seats[table.test ? table.test.seat : table.active] || {};
    const value = rule.per * TOKEN_COUNTS[rule.count](table, seat, rule.arg);
    return { value: rule.max ? Math.max(-rule.max, value) : value };
  }

  const TOKEN_SCALES = {
    '': (count) => count,
    '절반 올림': (count) => Math.ceil(count / 2),
    '절반 내림': (count) => Math.floor(count / 2),
    '두 배': (count) => count * 2,
  };

  /* 12-23 「삼킨 카드 5장마다 -1」(모든 것을 먹어 치우는 점액)은 「5마다」. */
  function scaledCount(scale, count) {
    const each = parseInt(scale, 10);
    return each ? Math.floor(count / each) : TOKEN_SCALES[scale](count);
  }

  /* 「X 는 …의 수」인 기호 토큰(구문 「토큰 X …」). 셀 수 없으면(수치 칸이 없음) 전처럼 모름 — 판정 띠에서 보정한다. */
  function tokenWorth(table, rule) {
    const seat = table.seats[table.test ? table.test.seat : table.active] || seatList(table)[0];
    const count = seat ? countOf(table, seat, { code: '' }, rule.word) : null;
    if (count === null) {
      return { value: 0, unknown: true };
    }
    return { value: -Math.min(rule.most, Math.max(rule.least, scaledCount(rule.scale, count) + rule.more)) };
  }

  /* 12-22 「차례대로 전부」: 참조 카드의 「~라면 이 토큰의 보정은 …」 · 「~라면 자동으로 실패(성공)」(구문 「토큰 값 …」) — 맞는 첫 줄. 판정 중에만 본다. */
  function turnedToken(table, token) {
    const seat = table.test && table.seats[table.test.seat];
    if (!seat || !autoOn(table)) {
      return null;
    }
    const rule = tokenIfRules(table, 'tokenWhen', token).find((one) => condMet(table, seat, one.cond, tokenItem(table, seat)));
    if (!rule) {
      return null;
    }
    return { value: Number(rule.worth) || 0, fail: rule.worth === '자동 실패', win: rule.worth === '자동 성공' };
  }

  function tokenIfRules(table, op, token) {
    const { code, side } = refFace(table);
    return MKH.auto.tokenIfs(code, op, side, token);
  }

  /* 토큰 하나의 보정값. { value, fail(자동 실패), unknown(숫자를 모름 — 손으로 보정) }
     숫자는 구문 DB 에서 먼저 찾고, 없으면(커스텀 조사자 · 오리지널 시나리오) 카드 글에서 읽는다. */
  function tokenValue(table, token) {
    if (tokenMuted(table, token)) {
      return { value: mutedWorth(table, token) };
    }
    if (token === 'auto_fail') {
      return { value: 0, fail: true };
    }
    const fixed = table.test && MKH.auto.fixedToken(table.seats[table.test.seat].code, token);
    if (fixed) {
      return fixed.fail ? { value: 0, fail: true } : { value: fixed.value };
    }
    if (!MKH.text.ICONS[token]) {
      return { value: Number(token) };
    }
    if (FIXED_TOKEN_VALUES[token] !== undefined) {
      return { value: FIXED_TOKEN_VALUES[token] };
    }
    const turned = turnedToken(table, token);
    if (turned) {
      return turned;
    }
    const counted = token === 'elder_sign' ? countedElder(table) : countedToken(table, token);
    if (counted) {
      return counted;
    }
    const known = knownModifier(table, token);
    if (known === null && MKH.auto.alarmTokens(table.ref).includes(token)) {
      const seat = table.seats[table.test ? table.test.seat : table.active] || {};
      return { value: -Math.ceil((seat.alarm || 0) / 2) };
    }
    if (known !== undefined) {
      return known === null ? { value: 0, unknown: true } : { value: known };
    }
    const match = tokenLine(table, token).match(/[+−-]\s*\d+/);
    return match ? { value: Number(match[0].replace('−', '-').replace(/\s/g, '')) } : { value: 0, unknown: true };
  }

  /* 12-09 망령 「의지 지식 힘 민첩 같은 스테이터스는 클릭해서 변동을 줄 수 있게(장비에 그런 것들이 많으니까) … 체력, 정신력도 일시적으로 최대치를 변동(트라우마라던가)」:
     조사자 카드의 수치는 그대로 두고 자리에 보정(seat.mods — { willpower: +1, health: -1 … })을 따로 적는다. 수치 이름 → 카드 자료의 칸. */
  const SEAT_STATS = {
    willpower: 'skill_willpower',
    intellect: 'skill_intellect',
    combat: 'skill_combat',
    agility: 'skill_agility',
    health: 'health',
    sanity: 'sanity',
  };

  function seatMod(seat, key) {
    return (seat.mods || {})[key] || 0;
  }

  /* 12-09 23:00 망령 「능력치 상시 상승하는 계통의 카드들은 구문 넣어서 자동화」: 조사자 카드 · 플레이 영역 · 위협 영역의 카드가 늘 붙여 주는 수치(구문 「능력치: …」).
     testKind 를 주면 「조사 중」 같은 그 판정에서만 붙는 줄도 센다. */
  function seatCodes(seat) {
    return [seat.code].concat(
      seat.play.filter((item) => !item.blank).map((item) => item.code),
      (seat.threat || []).filter((item) => !item.blank).map((item) => item.code),
    );
  }

  function cardStatBonus(seat, key, testKind) {
    return seatCodes(seat).reduce((sum, code) => sum + MKH.auto.statBonus(code, key, testKind), 0);
  }

  /* 보정 · 카드를 더한 지금 수치(0 아래로는 안 내려간다). */
  function seatStat(seat, key, testKind = '', handOut = 0) {
    const printed = setBase(seat, key, (MKH.data.card(seat.code) || {})[SEAT_STATS[key]] || 0, handOut);
    const base = Math.max(printed, chosenBase(seat, key));
    return Math.max(
      0,
      base +
        seatMod(seat, key) +
        phaseMod(seat, key) +
        locusMod(seat, key) +
        cardStatBonus(seat, key, testKind) +
        condStatBonus(seat, key, testKind, handOut) +
        chosenBonus(seat, key) +
        heldSum(seat, (rule) => rule.stat === key, 'by'),
    );
  }

  /* 12-17 02:52 고른 능력(구문 「능력치 고른 것 …」): 그 카드에 고른 것(item.hypothesis — 「의지 · 지식」)과 시트 향상 칸 「능력 고르기」에 적은 것. */
  const SKILL_WORDS = {
    의지: 'willpower',
    지식: 'intellect',
    힘: 'combat',
    민첩: 'agility',
    willpower: 'willpower',
    intellect: 'intellect',
    combat: 'combat',
    agility: 'agility',
  };

  function chosenSkills(seat, item) {
    const state = customOf(seat, item.code);
    const notes = (seat.customNote || {})[item.code] || {};
    const written = state.options
      .map((option, index) => (option.option.choice === 'choose_skill' && option.open ? notes[index] || '' : ''))
      .concat(item.hypothesis || '')
      .join(' ');
    return Object.keys(SKILL_WORDS)
      .filter((word) => written.toLowerCase().includes(word))
      .map((word) => SKILL_WORDS[word]);
  }

  /* 그 줄이 지금 쓰이나(「향상 n」이면 그 향상을 열었을 때만). */
  function choiceLines(seat, item) {
    return MKH.auto
      .choiceStats(item.code)
      .filter((line) => line.upgrade < 0 || Boolean((customOf(seat, item.code).options[line.upgrade] || {}).open));
  }

  function chosenBase(seat, key) {
    return seat.play.reduce((high, item) => {
      const lines = choiceLines(seat, item).filter((line) => line.base);
      return lines.length && chosenSkills(seat, item).includes(key) ? Math.max(high, ...lines.map((line) => line.by)) : high;
    }, 0);
  }

  function chosenBonus(seat, key) {
    return seat.play.reduce((sum, item) => {
      const chosen = chosenSkills(seat, item).includes(key);
      return (
        sum +
        choiceLines(seat, item)
          .filter((line) => !line.base)
          .reduce((add, line) => add + (chosen ? line.by : line.others), 0)
      );
    }, 0);
  }

  /* 차례마다 얻는 행동 수: 3 + 카드의 「행동: +1」(레오 데 루카). */
  function turnActions(seat) {
    return ACTIONS_PER_TURN + seatCodes(seat).reduce((sum, code) => sum + MKH.auto.extraActions(code), 0);
  }

  function changeSeatMod(seat, key, by) {
    seat.mods = Object.assign({}, seat.mods, { [key]: seatMod(seat, key) + by });
  }

  /* 12-09 망령 「칸 추가할 수 있는 기능은? 카리스마 같은 거 어떻게 처리하게」: 슬롯 칸 수 = 기본 + 플레이 영역 카드의 구문(「칸: 조력자 +1」) + 손으로 늘린 것(seat.slots). */
  function slotBonus(seat, name) {
    const fromCards = [seat.code].concat(seat.play.map((item) => item.code)).reduce((sum, code) => sum + MKH.auto.slotBonus(code, name), 0);
    return fromCards + underSlots(seat, name) + ((seat.slots || {})[name] || 0) + ((seat.gift || {})[name] || 0);
  }

  function changeSlot(seat, name, by) {
    seat.slots = Object.assign({}, seat.slots, { [name]: ((seat.slots || {})[name] || 0) + by });
  }

  /* 지금 판정을 주머니의 토큰 하나하나로 해 봤을 때 성공하는 비율(0 ~ 100). 12-09 망령 「아니면 차라리 확률표를 보여주던가」 — 주머니 칸 대신 판정 띠에 보인다.
     글에서 숫자를 못 읽는 토큰은 0 으로, 다시 뽑는 토큰(축복 · 저주 · 서리)은 그 값만 센 어림이다. */
  /* 주머니를 토큰 종류별로: [{ token, count, draw(이 토큰이 나올 %), atLeast(이 토큰이거나 보정이 더 좋은 토큰이 나올 % — 이 보정을 버티면 성공할 확률) }], 좋은 것부터.
     자동 실패는 맨 끝(늘 실패), 숫자를 모르는 토큰(X)은 0 으로 센다. */
  function bagRows(table) {
    const total = table.bag.length;
    const kinds = Array.from(new Set(table.bag)).map((token) => {
      const value = tokenValue(table, token);
      return { token, count: table.bag.filter((item) => item === token).length, value: value.fail ? -Infinity : value.value };
    });
    kinds.sort((left, right) => right.value - left.value);
    const percent = (count) => Math.round((count / total) * 100);
    return kinds.map((kind) => ({
      token: kind.token,
      count: kind.count,
      draw: percent(kind.count),
      atLeast:
        kind.value === -Infinity ? 100 : percent(kinds.filter((other) => other.value >= kind.value).reduce((sum, other) => sum + other.count, 0)),
    }));
  }

  /* 올린 카드 한 장의 아이콘 수. 구문 「아이콘 빼기」 카드(꿈 기생충 · 심해로부터의 속삭임 · 오만함 …)는 그만큼 뺀다. */
  function iconsOf(code, skill) {
    const card = MKH.data.card(code) || {};
    /* 12-17 금기로 빠진 아이콘(탈주의 와일드 — 그리무아르 1.2). */
    const gone = (MKH.data.tabooOf(code) || {}).noIcons || [];
    const count = (gone.includes(skill) ? 0 : card['skill_' + skill] || 0) + (gone.includes('wild') ? 0 : card.skill_wild || 0);
    return MKH.auto.has(code, 'negativeIcons') ? -count : count;
  }

  /* 12-17 11:30 망령 「응」: 판정에 올릴 수 있는 때(구문 「올리기 조건: …」) — 안 맞는 조건 글 하나, 다 맞으면 빈 글. seat = 올리는 조사자. */
  const COMMIT_CHECKS = {
    mine: (table, seat, test) => (seat.id === test.seat ? '' : '자기 판정에만'),
    alone: (table, seat, test) => (test.committed.length + (test.assist || []).length ? '다른 카드가 올라가지 않은 판정에만' : ''),
    test: (table, seat, test, cond) => (ICON_TIMES.test(table, seat, test, cond) ? '' : '그 판정(' + cond.tests.join(' · ') + ')에만'),
    at: (table, seat, test, cond) =>
      ICON_TIMES.at(table, seat, test, cond) ? '' : cond.count + ' ' + (cond.more ? '이상' : '이하') + ' ' + cond.value + '일 때만',
    per: () => '',
    unknown: () => '',
  };

  function commitBlocked(table, seat, code) {
    const test = table.test;
    const full = commitFull(table, code);
    if (full) {
      return full;
    }
    const held = heldBlock(seat, '올리기 막기');
    if (held) {
      return '손에 「' + nameOf(held) + '」이(가) 없을 때만';
    }
    if (test.noCommit && (test.noCommit.all || test.noCommit.seat === seat.id)) {
      return '이 판정에는 올릴 수 없어요(' + nameOf(test.noCommit.code) + ') — 다른 판정에만';
    }
    const ban = ruleBan(table, seat, '올리기') || ((MKH.data.card(code) || {}).type_code === 'skill' && ruleBan(table, seat, '능력 올리기'));
    if (ban) {
      return '「' + nameOf(ban.code) + '」이(가) 없을 때만';
    }
    const barred = commitBar(table, seat, code);
    if (barred) {
      return barred;
    }
    return MKH.auto
      .commitRules(code)
      .map((cond) => COMMIT_CHECKS[cond.kind](table, seat, test, cond))
      .find(Boolean);
  }

  /* 12-17 11:30 망령 「응」: 조건 따라 붙는 아이콘(구문 「아이콘: …」 — js/auto.js ICON_CONDITIONS). 셈은 올린 카드의 주인 기준. */
  const ICON_COUNTS = {
    '남은 체력정신력': (table, seat) => seatStat(seat, 'health') - seat.damage + seatStat(seat, 'sanity') - seat.horror,
    '손 카드': (table, seat, test) => seat.hand.length - (seat.id === test.seat ? test.committed.length : 0),
    '남은 정신력': (table, seat) => seatStat(seat, 'sanity') - seat.horror,
    '내 장소 단서': (table, seat) => (placeOf(table, seat.at) || {}).clues || 0,
    자원: (table, seat) => seat.resources,
    '판의 파멸': (table) => totalDoom(table),
    '아이템 자산': (table, seat) => seat.play.filter((item) => hasTraitCode(item.code, 'Item')).length,
    '과학 도구 자산': (table, seat) => seat.play.filter((item) => hasTraitCode(item.code, 'Science') || hasTraitCode(item.code, 'Tool')).length,
    피해: (table, seat) => seat.damage,
    '교전 적': (table, seat) => table.enemies.filter((enemy) => enemy.engaged === seat.id).length,
    의지: (table, seat) => seatStat(seat, 'willpower'),
    지식: (table, seat) => seatStat(seat, 'intellect'),
    힘: (table, seat) => seatStat(seat, 'combat'),
    민첩: (table, seat) => seatStat(seat, 'agility'),
    '가장 낮은 다른 능력': (table, seat, test) =>
      Math.min(...['willpower', 'intellect', 'combat', 'agility'].filter((key) => key !== test.skill).map((key) => seatStat(seat, key))),
    '난이도 차이': (table, seat, test) => Math.max(0, test.difficulty - ((MKH.data.card(seat.code) || {})[SEAT_STATS[test.skill]] || 0)),
  };

  /* 12-22 망령 「남긴것 자동화 해」(빈틈없는 무장 · 백발백중 · 기민한 사고 · 수적 우위 · 확신): 카드에 따라 갈리는 셈 — 「판정한 카드 <영어 특성|…>」은 지금 판정을 연 카드. */
  Object.assign(ICON_COUNTS, {
    '내 카드 직업': (table, seat) => myClasses(seat).size,
    '조우 카드 판정': (table, seat, test) => ((MKH.data.card(test.source) || {}).faction_code === 'mythos' ? 1 : 0),
    '더 나온 토큰': (table) => Math.max(0, table.drawn.length - 1),
    '버린 더미 같은 카드': (table, seat, test, code) => seat.discard.filter((one) => nameOf(one) === nameOf(code)).length,
    /* 12-23 위험성 계산 · 비정함: 이번 차례에 쓴 행동(지금 판정의 것까지) · 이번 라운드에 성공한 공격. */
    '이번 차례 쓴 행동': (table, seat) => seat.actsSpent || 0,
    '이번 라운드 성공한 공격': roundHits,
    /* 12-28 선수치기: 이번 단계에 누구든 끝낸 행동(지금 판정을 연 행동은 빼고). */
    '이번 단계 끝난 행동': phaseActsDone,
  });
  const SOURCE_COUNT = '판정한 카드 ';

  function iconCount(table, seat, test, count, code) {
    if (count.startsWith(SOURCE_COUNT)) {
      return test.source && traitsFit(test.source, count.slice(SOURCE_COUNT.length).split('|')) ? 1 : 0;
    }
    return ICON_COUNTS[count] ? ICON_COUNTS[count](table, seat, test, code) : NaN;
  }

  /* 조건 하나가 몇 번 맞나(0 이면 안 붙음). */
  const ICON_TIMES = {
    test: (table, seat, test, cond) => (cond.tests.includes(test.kind) && (!cond.basic || !test.source) ? 1 : 0),
    at: (table, seat, test, cond, code) => {
      const value = iconCount(table, seat, test, cond.count, code);
      return (cond.more ? value >= cond.value : value <= cond.value) ? 1 : 0;
    },
    per: (table, seat, test, cond, code) => {
      const value = iconCount(table, seat, test, cond.count, code) || 0;
      const times = cond.up ? Math.ceil(value / cond.unit) : Math.floor(value / cond.unit);
      return cond.max ? Math.min(cond.max, times) : times;
    },
  };

  function ruleIcons(table, owner, code, test) {
    const seat = owner || table.seats[test.seat];
    const counts = MKH.auto.iconRules(code).map((rule) => {
      const fits = rule.icons.filter((icon) => icon === 'wild' || icon === test.skill).length;
      const times = ICON_TIMES[rule.cond.kind](table, seat, test, rule.cond, code);
      return { at: rule.cond.kind === 'at', value: (rule.minus ? -1 : 1) * fits * times };
    });
    const best = counts.filter((count) => count.at).reduce((most, count) => Math.max(most, count.value), 0);
    return best + counts.filter((count) => !count.at).reduce((sum, count) => sum + count.value, 0);
  }

  /* 12-17 10:03 지도력: 다른 조사자의 판정에 올렸으면 구문 「남의 판정 아이콘: 의지 와일드」의 아이콘을 더한다. */
  function assistBonus(owner, code, test) {
    const extra = owner && owner.id !== test.seat ? MKH.auto.assistIcons(code) : [];
    return extra.filter((icon) => icon === 'wild' || icon === test.skill).length;
  }

  function testResult(table) {
    const test = table.test;
    /* 12-20 판정을 끝내는 동안(올린 카드를 손에서 뺀 뒤)은 끝내기 전의 결과로 — 「모자란 만큼」 · 「차이만큼」이 엇갈리지 않게(endTest). */
    if (test.endResult) {
      return test.endResult;
    }
    const seat = table.seats[test.seat];
    const handOut = test.committed.length;
    const base = test.plain
      ? (MKH.data.card(seat.code) || {})[SEAT_STATS[test.skill]] || 0
      : harshBase(table, ruleBase(table, seat, test, testBase(table, seat, test, handOut)));
    /* 자원으로 하는 판정(재력 과시)은 능력 판정이 아니라 만능 아이콘만 센다. */
    const iconSkill = test.baseSet && test.baseSet.pure ? '' : test.skill;
    const iconsTwice = seatRules(table, seat, '아이콘 두 배').length > 0;
    const icons = liveCards(table, committedCards(table)).reduce(
      (sum, [owner, code]) =>
        sum +
        iconsNow(test, code, iconSkill) * (iconsTwice ? 2 : 1) +
        assistBonus(owner, code, test) +
        ruleIcons(table, owner, code, test) +
        moreIcons(table, owner, code, test, iconSkill) +
        spentIconsOf(test, code),
      twiceIcons(test, iconSkill) + truthIcons(table),
    );
    const tokens = table.drawn.map((token) => tokenValue(table, ruleToken(table, token)));
    const tokenSum = tokens.reduce(
      (sum, item) => sum + item.value,
      ruleTokens(
        table,
        seat,
        tokens.map((item) => item.value),
      ),
    );
    const total = Math.max(0, base + icons + test.mod + tokenSum);
    const drew = (field) => table.drawn.some((token) => (test[field] || []).includes(token));
    const wins = Boolean(test.autoSuccess) || commitRulesNow(table).some((rule) => rule.wins) || tokens.some((item) => item.win) || drew('winTokens');
    const fail = Boolean(test.autoFail) || tokens.some((item) => item.fail) || drew('failTokens');
    const won = wins || elderWins(table) || (!fail && total >= test.difficulty);
    /* 12-23 기만하는 악: 크게 성공할 판정이면 대신 자동 실패. */
    const flipped = won ? winFlipper(table, seat, total - test.difficulty) : '';
    return {
      base,
      fromCards: cardStatBonus(seat, test.skill, test.kind) + condStatBonus(seat, test.skill, test.kind, handOut),
      icons,
      tokenSum,
      total,
      fail: fail || Boolean(flipped),
      flipped,
      unknown: tokens.some((item) => item.unknown),
      drawn: tokens.length > 0 || wins || Boolean(test.noToken),
      success: won && !flipped,
    };
  }

  /* 판정 결과에 따라 눌러 쓰는 마무리 동작들. 자동으로 실행되지 않는다. */
  function applyOutcome(table, outcome) {
    const test = table.test;
    const seat = table.seats[test.seat];
    const place = placeOf(table, test.target);
    const enemy = table.enemies.find((item) => item.uid === test.target);
    /* 12-09 09:26 망령 「피해량 조절은 어떻게 해? 추가 피해가 있을 수도 있잖아」: 성공했을 때 넣을 양(test.amount — 기본 1)을 판정 띠에서 − + 로 정한다. 단서도 같은 칸을 쓴다. */
    const amount = testAmount(table);
    /* 12-28: 「단서 대신 …」 판정(test.noOutcome)은 보통 결과(단서 · 피해 · 회피)를 넣지 않는다 — 단추가 남은 옛 화면에서 눌려도. */
    if (test.noOutcome && Object.values(SUCCESS_OUTCOME).includes(outcome)) {
      return;
    }
    test.outcomeDone = test.outcomeDone || Object.values(SUCCESS_OUTCOME).includes(outcome) || outcome.startsWith(AIM_EXPOSE);
    if (aimOutcome(table, test, seat, outcome, amount)) {
      return;
    }
    if (outcome === 'clue' && place && (clueBarred(table, place) || ruleBan(table, seat, '단서 찾기'))) {
      log(table, '알림 — 「' + placeWord(place) + '」에서는 지금 단서를 발견할 수 없어요(판에 나온 카드의 효과).');
    } else if (outcome === 'clue' && place && place.clues > 0) {
      const found = clueCap(table, place, Math.min(amount, place.clues));
      place.clues -= found;
      seat.clues += found;
      noteLog(table, seat.name + ': 단서 ' + found + '개를 발견했어요.');
      /* 12-17 08:54: 「이 장소의 마지막 단서를 발견한 뒤」 강제(카르코사 폐허 · 어둑한 거리 …). */
      test.lastClue = !place.clues;
      if (!place.clues && autoOn(table)) {
        table.lastClueAt = place.uid;
        runForced(table, seat, { code: place.code, place: place.uid }, '마지막 단서');
      }
    } else if (outcome === 'hit' && enemy && hurtShut(table, seat, enemy)) {
      /* 12-24 소름 끼치는 “가면”: 알림은 hurtShut 이 남긴다. */
    } else if (outcome === 'hit' && enemy && enemyImmune(table, enemy)) {
      log(table, '알림 — 「' + nameOf(enemy.code) + '」은(는) 피해를 받지 않아요(카드 효과로 줄 때는 적 창의 − + 로).');
    } else if (outcome === 'hit' && enemy) {
      const spent = tokenExtra(table, baseAmount(table));
      if (spent) {
        spendTokenExtra(table, spent);
      }
      const dealt = cappedDamage(table, enemy, amount, true);
      enemy.damage += dealt;
      noteLog(table, seat.name + ': 「' + nameOf(enemy.code) + '」에게 피해 ' + dealt + '.');
      defeatIfDead(table, enemy);
      test.defeated = !table.enemies.includes(enemy);
    } else if (outcome === 'evade' && enemy) {
      escapeFrom(table, seat, enemy);
      /* 12-20 「n 이상(이하) 차로 회피하면」(할리 호수의 피조물 · 할런 언스톤 · 네이선 윅): 회피당하면 강제 동안 판정 차이를 적어 둔다. */
      table.lastMargin = testMargin(table, testResult(table));
      evadedForced(table, seat, enemy);
      delete table.lastMargin;
    } else if (outcome === 'strikeBack' && enemy) {
      log(table, '「' + nameOf(enemy.code) + '」의 ' + strikeBack(table) + '!');
      enemyHits(table, enemy, seat);
    } else if (outcome === 'failEffects' && !test.failTaken) {
      takeFailEffects(table);
    } else if (SHORTFALL_TAKES[outcome]) {
      const [field, word] = SHORTFALL_TAKES[outcome];
      const short = shortfall(table);
      const bearer = failSeat(table);
      bearer[field] += short;
      noteLog(table, bearer.name + ': 판정에 ' + short + ' 모자라 ' + word + ' ' + short + '을(를) 받았어요.');
    }
  }

  /* 12-09 「회합」 2인 시험: 구울 사제(보복)에게 공격이 빗나가면 그 적이 공격해 오는데 손으로 해야 했다 —
     판정 종류 → 실패하면 적이 되받아치는 키워드(전투 = 보복, 회피 = 경계). */
  const STRIKE_BACK = { fight: '보복', evade: '경계' };

  /* 지금 판정이 실패했을 때 적이 되받아치면 그 키워드 이름, 아니면 빈 글. */
  function strikeBack(table) {
    const test = table.test;
    const word = STRIKE_BACK[test.kind];
    const enemy = table.enemies.find((item) => item.uid === test.target);
    return word && enemy && !test.noStrikes && (test.strikes || foeStrikes(table, enemy, word)) ? word : '';
  }

  /* 실패했을 때 모자란 만큼 받는 것: 마무리 이름 → [자리 칸, 이름]. */
  const SHORTFALL_TAKES = { failDamage: ['damage', '피해'], failHorror: ['horror', '공포'] };

  /* 판정에 모자란 수(성공했거나 아직 안 뽑았으면 0). 자동 실패는 합을 0 으로 친다. */
  function shortfall(table) {
    const result = testResult(table);
    if (!result.drawn || result.success) {
      return 0;
    }
    if (table.test.shortFixed !== undefined) {
      return table.test.shortFixed;
    }
    return Math.max(0, table.test.difficulty - (result.fail ? 0 : result.total) + (table.test.shortBy || 0));
  }

  /* 판정을 끝낸다: 올린 카드는 버린 더미로, 토큰은 주머니로. */
  /* 12-15 망령 「조사 기능을 만들어놓고 성공했을 때 거기에서 단서를 발견하는 게 자동화가 안 되어 있어요」: 성공한 조사 · 전투 · 회피를 끝낼 때
     결과 단추(단서 발견 · 피해 · 회피)를 아직 안 눌렀으면 탁자가 넣고 끝낸다(자동 처리 — 넣을 양은 판정 띠의 − + 그대로). bare 면 넣지 않고 끝낸다(「결과 없이 끝내기」). */
  const SUCCESS_OUTCOME = { investigate: 'clue', fight: 'hit', evade: 'evade' };

  function settleSuccess(table) {
    const test = table.test;
    const outcome = SUCCESS_OUTCOME[test.kind];
    const result = testResult(table);
    if (outcome && result.drawn && result.success && !test.outcomeDone && autoOn(table)) {
      autoLog(table, table.seats[test.seat].name + ': 판정에 성공해 결과를 넣었어요.');
      applyOutcome(table, outcome);
    }
  }

  function endTest(table, bare = false) {
    if (rexTurns(table)) {
      return;
    }
    if (!bare) {
      settleSuccess(table);
    }
    const seat = table.seats[table.test.seat];
    const result = testResult(table);
    const cards = committedCards(table);
    rememberTest(table, result);
    noteCommits(table);
    table.test.endResult = result;
    if (seatRules(table, seat, '첫 토큰').some(({ part }) => table.drawn.includes(part.token))) {
      table.firstTokenRound = table.round;
    }
    table.test.endCards = cards;
    const toSwarm = swarmTargets(table, seat);
    table.test.committed
      .slice()
      .sort((left, right) => right - left)
      .forEach((handIndex) => {
        const [code] = seat.hand.splice(handIndex, 1);
        if (toSwarm.has(handIndex)) {
          toSwarm.get(handIndex).swarm.push({ code, owner: seat.id });
        } else if (committedHollow(table, handIndex, code)) {
          addHollow(table, seat, code);
          autoLog(table, seat.name + ': 올린 「' + nameOf(code) + '」을(를) 공허로 따로 뒀어요.');
        } else if (table.test.toPile) {
          ontoPile(table, seat, code, { name: table.test.toPile, where: '위로' });
        } else {
          seat.discard.push(code);
        }
      });
    /* 올린 카드는 손에서 빠졌다 — 뒤의 일(「손 n장 골라 …」)이 옛 자리를 올린 카드로 여기지 않게 비운다(결과는 endResult). */
    table.test.committed = [];
    dropFlipper(table, seat, result);
    (table.test.assist || [])
      .filter((item) => !item.beneath)
      .forEach((item) => {
        const owner = table.seats[item.seat];
        if (owner && table.test.toPile) {
          ontoPile(table, owner, item.code, { name: table.test.toPile, where: '위로' });
        } else if (owner) {
          owner.discard.push(item.code);
        }
      });
    keepCommitted(table, result);
    if (result.drawn && result.success) {
      countWin(table);
    }
    if (result.drawn && result.success && autoOn(table)) {
      commitSuccessEffects(table, liveCards(table, cards), testMargin(table, result));
      if (table.drawn.includes('elder_sign') && !tokenMuted(table, 'elder_sign')) {
        runElder(table, '성공');
      }
      runTokenDos(table, '성공', table.drawn, testMargin(table, result));
      discardOnSuccess(table);
      successDoEffects(table);
      table.lastMargin = testMargin(table, result);
      investigatedForced(table);
      delete table.lastMargin;
    }
    const failed = result.drawn && !result.success && !commitRulesNow(table).some((rule) => rule.noFail);
    if (failed && autoOn(table)) {
      commitFailEffects(table, liveCards(table, cards));
      seat.turnFails = (seat.turnFails || 0) + 1;
      strayShot(table);
      laterEffects(table, failEntries(table));
      table.lastMargin = -shortfall(table);
      investigateFailedForced(table);
      hauntedOnFail(table);
      delete table.lastMargin;
    }
    const attacked = table.test.kind === 'fight' && table.enemies.find((enemy) => enemy.uid === table.test.target);
    if (attacked && result.drawn && !attacked.exhausted) {
      flee(table, attacked);
    }
    if (table.test.kind === 'fight') {
      clearMarks(table, '다음 공격');
    }
    const tokenDos = tokenDosAfter(table, failed);
    returnTokens(table);
    const { drawAfter, thenDo } = table.test;
    const ended = table.test;
    delete table.test;
    testHappened(table, ended, result);
    noteWatched(table, result);
    drawAfterTest(table, drawAfter);
    laterEffects(table, thenDo);
    tokenDos.forEach((rule) => doTokenRule(table, seat, rule, '판정을 끝낸 뒤 ', result.success ? testMargin({ test: ended }, result) : 0));
  }

  /* 12-22 「이 판정이 끝난 뒤 …」 · 「n 이상 차로 성공하지 못하면 …」(구문 「토큰 판정뒤 …」)과 실패했을 때 판정을 닫고 할 일(「토큰 실패뒤 …」 — 조우 카드 뽑기 · 이동):
     토큰을 돌려놓기 전에 걸어 두고, 판정이 닫힌 뒤 한다. */
  function tokenDosAfter(table, failed) {
    if (!autoOn(table)) {
      return [];
    }
    const live = (table.drawn || []).filter((token) => !tokenMuted(table, token));
    return tokenDoRules(table, '판정뒤', live).concat(failed ? tokenDoRules(table, '실패뒤', live) : []);
  }

  /* 판정에 성공했으니 「성공하면 이 카드 버리기」로 걸어 둔 카드를 버린다(그 사이 영역을 떠났으면 그대로). */
  function discardOnSuccess(table) {
    const rule = table.test.onSuccess;
    const seat = rule && table.seats[rule.seat];
    const item = seat && ['play', 'threat'].map((zone) => zoneItem(seat, zone, rule.uid)).find(Boolean);
    if (item) {
      autoLog(table, seat.name + ': 판정에 성공해 「' + nameOf(item.code) + '」을(를) 버려요.');
      effectDiscardSelf(table, seat, item);
    }
  }

  /* 조사에 성공한 장소에 부착된 카드의 「강제 조사 성공 뒤: …」(자욱한 안개 — 버리기). */
  /* 12-17 08:19: 장소의 「이 장소를 조사하다 판정에 실패하면 …」(강제 조사 실패 — 미술관 · 불탄 폐허 …). */
  function investigateFailedForced(table) {
    const test = table.test;
    const place = test.kind === 'investigate' && placeOf(table, test.target);
    if (place) {
      runForced(table, table.seats[test.seat], { code: place.code, place: place.uid }, '조사 실패');
    }
  }

  function investigatedForced(table) {
    const test = table.test;
    const place = test.kind === 'investigate' && placeOf(table, test.target);
    /* 12-20 식당(03173) 「조사에 성공한 뒤 손 1장 골라 버리기」: 장소 카드 자신의 줄도. */
    (place ? [place.code].concat(place.attach || []) : []).forEach((entry) =>
      runForced(table, table.seats[test.seat], { code: entry.code || entry, place: place.uid }, '조사 성공 뒤'),
    );
  }

  /* 12-22 망령 「차례대로 전부」: 적의 때 맞춘 강제는 그 적에 붙은 카드의 것도(어둠의 명령 · 제 몫을 다하라 「공격할 때」). */
  function enemyForced(table, seat, enemy, when) {
    const cards = (enemy.attached || []).map((entry) => ({ code: entry.code, uid: '', host: enemy.uid, owner: entry.owner }));
    [{ code: enemy.code, uid: enemy.uid }].concat(cards).forEach((item) => runForced(table, seat, item, when));
  }

  /* 적 하나가 조사자 하나를 공격한다: 그 적의 피해 · 공포를 준다. 소진은 부르는 쪽이 정한다(적 단계의 공격만 소진). */
  /* 12-19: 공격할 때의 강제(「강제 공격할 때: 변이 +1」 — 끔찍한 쇼고스)를 먼저 하고, 피해는 변이까지 센 값(enemyStrike). */
  function enemyHits(table, enemy, seat) {
    const guard = guardFor(table, seat);
    if (guard) {
      guardTakes(table, enemy, guard);
      return;
    }
    const card = MKH.data.card(enemy.code) || { name: enemy.code };
    if (attackBarred(table, enemy, seat)) {
      autoLog(
        table,
        '「' + card.name + '」은(는) ' + seat.name + '을(를) 공격하지 못해요' + (seat.noAttacks ? '(「' + nameOf(seat.noAttacks.code) + '」).' : '.'),
      );
      return;
    }
    if (attachedRule(enemy, '공격 안 함')) {
      autoLog(table, '「' + card.name + '」은(는) 붙은 카드 때문에 공격하지 못해요.');
      return;
    }
    if (autoOn(table)) {
      enemyForced(table, seat, enemy, '공격할 때');
    }
    const strike = Object.assign({}, enemyStrike(table, enemy));
    /* 12-20 「이 공격 피해 +n」(공격할 때의 강제가 적어 둔 것) — 이 공격 한 번만. */
    const extra = table.attackExtra || {};
    delete table.attackExtra;
    strike.damage += extra.damage || 0;
    strike.horror += extra.horror || 0;
    if (autoOn(table) && MKH.auto.strikeOne(enemy.code)) {
      strikeOneAsk(table, enemy, seat, strike);
      return;
    }
    seat.damage += strike.damage;
    seat.horror += strike.horror;
    noteHit(table, seat, enemy.code, strike.damage, strike.horror, enemy.uid);
    /* 12-17 09:34 「공격을 취소한다」 사건(포위 · 몸으로 막기 …)이 무르도록 가장 최근 공격을 적어 둔다. */
    table.lastAttack = { seat: seat.id, enemy: enemy.uid, damage: strike.damage, horror: strike.horror, logN: table.logN || 0 };
    seat.struckRound = table.round;
    /* 12-23 정비공의 렌치: 지난 내 차례가 끝난 뒤로 나를 공격한 적(차례가 끝날 때 비운다). */
    enemy.struck = (enemy.struck || []).concat(seat.id);
    log(table, '「' + card.name + '」이(가) ' + seat.name + '을(를) 공격: 피해 ' + strike.damage + ' · 공포 ' + strike.horror + '.');
    /* 12-20 망령 「계속 해」(적 강제): 「이 적이 공격한 뒤」(어린 늑대 혼종 치유 · 순례자 시종 파멸 · 매복하는 그림자 …). */
    if (autoOn(table)) {
      enemyForced(table, seat, enemy, '공격 뒤');
    }
    happen('맞음', { seat: seat.id, place: seat.at, enemy: enemy.uid, foe: enemy.code, count: strike.damage + strike.horror });
  }

  /* 12-09 「회합」 2인 시험: 브라니티가 피해 8/8 · 공포 7/6 이 됐는데 아무 표시가 없었다 — 체력이나 정신력이 다하면 쓰러짐으로 적고 알린다.
     규칙대로 교전 중인 적은 그 장소에 남아 교전이 풀리고, 가진 단서는 그 장소에 놓인다. 외상(시트) · 카드 정리는 손으로(알림에 적는다). 탁자를 바꿀 때마다(table.js change) 본다.
     12-15 16:21 망령 「체력/정신력 다 깎여도 쓰러지는 기능이 없네요」: 자동 처리를 꺼도 한다 — 카드 효과가 아니라 기본 규칙이다(틀리면 되돌리기). */
  /* 12-16 23:59 팀원 제보 「한 번 쓰러지면 되돌리기로 되돌려도 계속 쓰러진 걸로 취급되서 턴이 안 와요」: 쓰러짐(후퇴 말고)은 피해 · 공포가 한도 밑으로 내려오면 푼다 —
     − 단추 · 치유 · 기록 창의 되돌리기 어느 길로 내려와도. 장소에 놓인 단서 · 풀린 교전은 되돌리지 않는다(알림). */
  /* 12-17 00:01 망령 「자산으로 할당 받아서 쓰러지지 않고 넘겼는 데도 쓰러진 것도 있긴 한데 … 쓰러진 거 복구시키는 기능 넣고 검토」:
     피해를 받는 순간 쓰러짐을 보던 것이 피해 나누기보다 먼저였다 — 자산(체력 · 정신력이 남은)에 나누면 버틸 수 있으면 쓰러뜨리지 않고 「위태」(seat.atRisk)로 두고 알린다.
     나눠서 한도 밑으로 내려오면 풀리고, 나누지 않기로 하면 매트의 「쓰러짐 처리」로. 쓰러진 조사자는 매트의 「쓰러짐 되돌리기」로 돌아온다(reviveSeat). */
  function checkDefeats(table) {
    seatList(table).forEach((seat) => {
      const body = seat.damage >= seatStat(seat, 'health');
      const mind = seat.horror >= seatStat(seat, 'sanity');
      if (!body && !mind) {
        delete seat.atRisk;
      }
      if (!seat.defeated && (body || mind)) {
        holdOrDefeat(table, seat, body, mind);
      } else if (DEFEAT_KINDS.includes(seat.defeated) && !body && !mind) {
        standUp(table, seat);
      }
    });
  }

  /* 남은 자산의 자리(체력 · 정신력 한도 − 쌓인 것)에 나눠도 버틸 수 없을 때만 쓰러뜨린다. */
  function holdOrDefeat(table, seat, body, mind) {
    const room = (kind) =>
      soakItems(seat, table)
        .filter((item) => soakAllows(table, seat, item, kind))
        .reduce((sum, item) => sum + Math.max(0, soakLimit(item, kind) - (item[kind] || 0)), 0);
    const survives = seat.damage - room('damage') < seatStat(seat, 'health') && seat.horror - room('horror') < seatStat(seat, 'sanity');
    if (!survives && swapsWhenDown(seat)) {
      if (!seat.atRisk) {
        seat.atRisk = true;
        log(table, '알림 — ' + seat.name + ': 쓰러지는 대신 조사자 카드를 바꿀 수 있어요. 매트의 조사자 단추를 눌러 주세요.');
      }
    } else if (!survives) {
      delete seat.atRisk;
      defeatSeat(table, seat, body, mind);
    } else if (!seat.atRisk) {
      seat.atRisk = true;
      log(
        table,
        '알림 — ' +
          seat.name +
          ': 이대로면 쓰러지지만, 자산에 피해 · 공포를 나누면 버틸 수 있어요(매트의 「피해 나누기」). 나누지 않으면 매트의 「쓰러짐 처리」를 눌러 주세요.',
      );
    }
  }

  /* 매트의 「쓰러짐 처리」(나누지 않기로 한 위태한 조사자) — 한도에 닿은 쪽으로. */
  function defeatByHand(table, seat) {
    const body = seat.damage >= seatStat(seat, 'health');
    const mind = seat.horror >= seatStat(seat, 'sanity');
    delete seat.atRisk;
    defeatSeat(table, seat, body || !mind, mind);
  }

  /* 매트의 「쓰러짐 되돌리기」: 쓰러짐 · 후퇴를 푼다. 피해 · 공포가 아직 한도면 한도 − 1 로 내린다(바로 다시 쓰러지지 않게). 놓인 단서 · 풀린 교전은 손으로. */
  function reviveSeat(table, seat) {
    const lowered = [
      ['damage', 'health'],
      ['horror', 'sanity'],
    ]
      .filter(([kind, limit]) => seat[kind] >= seatStat(seat, limit))
      .map(([kind, limit]) => {
        seat[kind] = Math.max(0, seatStat(seat, limit) - 1);
        return TAKE_WORDS[kind] + ' ' + seat[kind];
      });
    delete seat.defeated;
    delete seat.atRisk;
    log(
      table,
      seat.name +
        ': 쓰러짐을 되돌렸어요' +
        (lowered.length ? '(' + lowered.join(' · ') + '으로 내림)' : '') +
        '. 쓰러질 때 장소에 놓은 단서 · 풀린 교전은 손으로 맞춰 주세요.',
    );
  }

  const DEFEAT_KINDS = ['body', 'mind', 'both'];

  function standUp(table, seat) {
    delete seat.defeated;
    log(
      table,
      seat.name +
        ': 피해 · 공포가 한도 밑이라 쓰러짐을 풀었어요 — 다시 탁자에 돌아와요. 쓰러질 때 장소에 놓은 단서 · 풀린 교전은 손으로 맞춰 주세요.',
    );
  }

  function defeatSeat(table, seat, body, mind) {
    seat.defeated = body && mind ? 'both' : body ? 'body' : 'mind';
    table.enemies.filter((enemy) => enemy.engaged === seat.id).forEach((enemy) => (enemy.engaged = ''));
    const trauma = [body ? '육체 외상 1' : '', mind ? '정신 외상 1' : ''].filter(Boolean).join(' · ');
    autoLog(table, seat.name + ': 쓰러져 이번 시나리오에서 빠져요.');
    autoLog(table, seat.name + ': ' + trauma + '을(를) 받아요 — 세션 노트 시트에 적어 주세요.');
    autoLog(table, seat.name + ': 교전하던 적은 그 자리에 남아요.');
    dropHeld(table, seat, '쓰러짐');
    noteLeftBehind(table, seat);
  }

  /* 12-09 「회합」 2인 시험: 거실의 「[행동]: 후퇴.」로 빠질 길이 없었다 — 후퇴한 조사자는 쓰러짐과 같이 판에서 빠지되 외상은 없다. 남은 조사자가 없으면 끝내기를 알린다. */
  const RESIGN_MARK = '<b>후퇴.</b>';

  function canResignAt(table, placeUid) {
    const place = placeOf(table, placeUid);
    return Boolean(place && place.revealed && String((MKH.data.card(place.code) || {}).text || '').includes(RESIGN_MARK));
  }

  /* atPlace = 장소에 적힌 후퇴(「장소의 [행동] 능력을 쓸 수 없다」에도 막힌다). */
  function resignSeat(table, seat, atPlace = false) {
    const barred = actBanned(table, seat, '후퇴') || ruleBarred(table, seat, '후퇴', '후퇴할 수 없어요');
    if (barred || (atPlace && (ruleBarred(table, seat, '장소 행동 활성화', '이 장소의 후퇴를 쓸 수 없어요') || resignShut(table, seat)))) {
      return;
    }
    spendAction(seat, true);
    seat.defeated = 'resign';
    table.enemies.filter((enemy) => enemy.engaged === seat.id).forEach((enemy) => (enemy.engaged = ''));
    log(table, seat.name + ': 후퇴했어요. 이번 시나리오에서 빠져요.');
    dropHeld(table, seat, '후퇴');
    noteLeftBehind(table, seat);
    if (!standingSeats(table).length) {
      log(
        table,
        '알림 — 남은 조사자가 없어요. 「시나리오 끝내기」로 결과를 적어 주세요(모두 후퇴 · 쓰러짐 — 시나리오 안내의 「결말 없음」을 보세요).',
      );
    }
  }

  /* 적 단계: 준비된 교전 중인 적이 교전 상대에게 피해 · 공포를 주고 소진한다. 사냥꾼(구문 「키워드: 사냥꾼」)은 먼저 한 걸음 움직인다. 특수 공격은 손으로. */
  /* 12-17 11:30: 거대한 적(적-장소 포함)은 교전 대신 그 장소의 조사자 모두와 교전한 것으로 친다 — 적 단계에 그 장소의 조사자마다 공격한다(규칙서 「거대」). 전에는 교전이 없어 공격하지 않았다. */
  function isMassive(enemy) {
    return [enemy.code].concat(enemy.merged || []).some((code) => MKH.auto.hasKeyword(code, KEYWORD_MASSIVE)) || isEnemyLocation(enemy.code);
  }

  /* 거대 적 하나가 그 장소의 조사자마다 공격하고 소진한다. */
  function massiveHits(table, enemy) {
    const here = standingSeats(table).filter((seat) => seat.at === enemy.at);
    here.forEach((seat) => enemyHits(table, enemy, seat));
    if (here.length) {
      enemy.exhausted = !foeKeyword(table, enemy, KEYWORD_RELENTLESS);
    }
  }

  function massiveAttacks(table) {
    const giants = table.enemies.filter((enemy) => !enemy.exhausted && enemy.at && isMassive(enemy));
    giants.forEach((enemy) => massiveHits(table, enemy));
    return giants.filter((enemy) => standingSeats(table).some((seat) => seat.at === enemy.at)).length;
  }

  /* 12-19 전쟁의 참화: 정예가 아닌 적이 적 단계처럼 움직이고 공격한다 — 공격해도 소진하지 않고, 공격이 하나도 없었으면 급증. */
  function effectRavage(table, seat, item) {
    const elites = table.enemies.filter((enemy) => hasTraitCode(enemy.code, 'Elite'));
    const exhausted = new Map(table.enemies.map((enemy) => [enemy.uid, enemy.exhausted]));
    const before = { attack: table.lastAttack, damage: enemyDamage(table), count: table.enemies.length - elites.length };
    delete table.lastAttack;
    table.enemies = table.enemies.filter((enemy) => !elites.includes(enemy));
    enemyAttacks(table, true);
    const attacked =
      foeAsks(table).length > 0 || Boolean(table.lastAttack) || enemyDamage(table) !== before.damage || table.enemies.length < before.count;
    table.enemies.forEach((enemy) => exhausted.has(enemy.uid) && (enemy.exhausted = exhausted.get(enemy.uid)));
    table.enemies = table.enemies.concat(elites);
    if (!attacked) {
      table.lastAttack = before.attack;
      if (seat) {
        autoLog(table, '「' + nameOf(item.code) + '」 — 공격이 없어 급증: 한 장 더 뽑아요.');
        drawEncounter(table, seat, true);
      }
    }
  }
  function enemyDamage(table) {
    return table.enemies.reduce((sum, enemy) => sum + (enemy.damage || 0), 0);
  }

  /* now: 적 단계 밖에서 「적 단계처럼」(고른 적은 고른 자리에서 바로 공격) — 그 밖에는 갈림길을 다 고를 때까지 공격을 미룬다. */
  function enemyAttacks(table, now = false) {
    if (!now && table.strikeWait && holdAttacks(table)) {
      return;
    }
    const twice = currentThreadCodes(table).some((code) => MKH.auto.huntTwice(code));
    huntersMove(table, { strike: now, again: twice });
    if (twice) {
      huntersMove(table, { strike: now });
    }
    if (now || !holdAttacks(table)) {
      strikeAll(table);
    }
  }

  function strikeAll(table) {
    threadForced(table, '사냥꾼 뒤');
    const onThings = strikeThings(table);
    const struck = massiveAttacks(table) || onThings;
    warringAttacks(table);
    const attackers = table.enemies.filter(
      (enemy) => !enemy.exhausted && table.seats[enemy.engaged] && !isMassive(enemy) && !attackBarred(table, enemy, table.seats[enemy.engaged]),
    );
    attackers.forEach((enemy) => {
      const seat = table.seats[enemy.engaged];
      /* 무리: 무리 카드도 한 번씩 따로 공격한다 · 끈질김: 공격한 뒤 소진하지 않는다 · 달아남: 공격한 뒤 달아난다(12-17 01:35). */
      Array.from({ length: 1 + (enemy.swarm || []).length }).forEach(() => enemyHits(table, enemy, seat));
      enemy.exhausted = !foeKeyword(table, enemy, KEYWORD_RELENTLESS);
      flee(table, enemy);
    });
    if (!attackers.length && !struck) {
      log(table, '공격할 적이 없어요.');
    }
  }

  /* 12-09 14:31 망령 「몬스터가 기회 공격 하거나 추가 공격할 때도 있을테니 공격하는 버튼 따로 만들어야지」: 적 창의 「공격」 —
     그 적이 고른 조사자(들)를 한 번 공격한다. 기회 공격 · 추가 공격이라 적을 소진시키지 않는다(적 단계의 공격과 같은 enemyHits). */
  function enemyAttackNow(table, enemy, seatIds) {
    const seats = seatIds.map((seatId) => table.seats[seatId]).filter(Boolean);
    seats.forEach((seat) => enemyHits(table, enemy, seat));
    if (seats.length && !enemy.exhausted) {
      flee(table, enemy);
    }
    return seats.length;
  }

  /* 「공격」이 고를 수 있는 조사자: 그 적과 같은 장소에 있는 조사자(거대한 적은 교전 없이 그 장소의 모두를 친다), 아무도 없으면 모든 조사자. */
  function enemyTargets(table, enemy) {
    const here = seatList(table).filter((seat) => seat.at === enemy.at);
    return here.length ? here : seatList(table);
  }

  /* 12-09 망령 「턴 잡은 플레이어가 누군지, 턴 종료 했는지」: 턴을 끝내면 표시하고 아직 안 끝낸 다음 조사자에게 넘긴다. */
  /* 턴은 정해진 차례가 없다 — 누구든 「턴 시작하기」로 자기 턴을 잡는다(끝낸 턴을 다시 잡으면 끝냄이 풀린다). */
  function startTurn(table, seat) {
    resumeAuto(table);
    table.active = seat.id;
    seat.done = false;
    log(table, seat.name + ': 턴을 시작했어요.');
    turnBegins(table, seat);
  }

  /* 12-17 08:19 망령 「자동화 할만한건 하자」(침수 시나리오 주요사건 20장 「숨이 막힌다」): 지금 주요사건 · 목적의 「숨막힘: n」 — 차례를 완전 범람 장소에서
     시작하면 seat.air 를 적고, 차례 동안 덜 범람한 장소에 들어가면 풀고(moveSeat), 풀리지 않은 채 차례를 끝내면 직접 피해 n(airAtTurnEnd). 차량은 알림. */
  function airRuleNow(table) {
    return ['agenda', 'act']
      .map((name) => table[name])
      .filter((deck) => deck && !deck.done && (deck.codes || [])[deck.at])
      .map((deck) => MKH.auto.airRule(deck.codes[deck.at]))
      .find(Boolean);
  }

  function turnBegins(table, seat) {
    if (!seat) {
      return;
    }
    seat.did = [];
    delete seat.turnMods;
    delete seat.turnClues;
    delete seat.turnSearched;
    clearTurnCounts(seat);
    seatList(table).forEach((one) => dropBans(one, '차례'));
    dropBans(seat, MY_TURN);
    portalOut(table, seat);
    turnForced(table, seat, '차례 시작');
    turnBeginsHere(table, seat);
    threadForced(table, '차례 시작', seat);
    delete seat.air;
    const place = placeOf(table, seat.at);
    const ride = vehicleOf(table, seat);
    if (!autoOn(table) || !airRuleNow(table) || !place || (place.flood || 0) < FLOOD_MAX || (ride && vehicleRule(ride).dry)) {
      return;
    }
    seat.air = { at: place.uid };
    autoLog(
      table,
      seat.name + ': 완전 범람한 「' + placeWord(place) + '」에서 차례를 시작해 숨이 막혀요 — 덜 범람한 곳으로 가지 않으면 차례 끝에 직접 피해.',
    );
  }

  function airAtTurnEnd(table, seat) {
    const rule = airRuleNow(table);
    const air = seat.air;
    delete seat.air;
    if (!air || air.breathed || !rule || !autoOn(table)) {
      return;
    }
    const place = placeOf(table, seat.at);
    if (rule.lowerOk && place && (place.flood || 0) < FLOOD_MAX) {
      return;
    }
    seat.damage += rule.damage;
    autoLog(table, seat.name + ': 숨이 막혀 직접 피해 ' + rule.damage + '.' + (rule.vehicle ? ' (차량에 탔다면 되돌려 주세요)' : ''));
  }

  /* 12-14 망령 「테스트 플레이 … 이상한 점 없는지」: 「공포에 얼어붙다」의 「강제 - 당신의 차례 끝에: 의지 판정」을 탁자가 아무 말 없이 지나쳤다 —
     판정 · 선택이 갈려 저절로 하지는 않고(12-09 「확실한 것만」), 차례를 끝낼 때 그런 카드를 알림으로 짚는다. 카드 글에서 찾는 말은 이 표에. */
  /* 12-14 (테스트 플레이): 카드 글은 「<b>강제</b> - …」 꼴이라 태그를 걷고 본다(걷기 전에는 알림이 한 번도 안 떴다). */
  const TURN_END_FORCED = [/강제\s*-\s*당신의 차례(?: 끝에|가 끝날 때)/, /Forced\s*-\s*(?:At the end of your turn|When your turn ends)/i];
  const plainText = (code) => String((MKH.data.card(code) || {}).text || '').replace(/<[^>]+>/g, '');

  /* 줄 맨 앞의 조건들이 맞는가(「라운드 1회」 는 세는 일이라 여기서 보지 않는다). */
  function forcedFits(table, seat, item, effects) {
    const lead = effects.findIndex((effect) => !['forcedCond', 'forcedIf'].includes(effect.op) || (effect.cond || {}).kind === 'onceIn');
    return effects
      .slice(0, lead < 0 ? effects.length : lead)
      .every((effect) =>
        effect.op === 'forcedIf' ? FORCED_IF[effect.when](table, item, seat, effect.arg) : condMet(table, seat, effect.cond, item),
      );
  }

  /* 12-14 망령 「조우카드 자동화 해볼법한건 시도해」: 카드 하나의 그 때 강제 효과(구문 「강제 <때>: …」)를 한다.
     확실할 때만 — 앞의 조건이 안 맞으면 말없이 지나가고, 모르는 일이 든 줄, 판정을 여는데 다른 판정이 열려 있거나 판정할 조사자가 없는 줄은 알림만 남긴다. */
  /* 돌려주는 값: 조건이 맞아 한 줄이라도 했으면 true(fireEvent 가 「한꺼번에 한 번」을 센다). */
  function runForced(table, seat, item, when) {
    let ran = false;
    if (isBlank(table, item) || facedownAt(table, item)) {
      return ran;
    }
    MKH.auto.forced(item.code, when).forEach((effects) => {
      const opensTest = hasTestEffect(effects);
      const alreadyOnce = effects.every((effect) => effect.op === 'discardOneCopy') && (table.roundOnce || []).includes(item.code);
      if (alreadyOnce || !forcedFits(table, seat, item, effects)) {
        return;
      }
      ran = true;
      if (opensTest && table.test && seat && autoOn(table)) {
        queueTest(table, seat, item, effects);
        return;
      }
      if (effects.some((effect) => effect.op === 'unknown') || (opensTest && !seat)) {
        log(table, '알림 — 「' + nameOf(item.code) + '」의 강제 효과(' + when + ')를 손으로 해 주세요(카드를 눌러 글을 봐요).');
        return;
      }
      autoLog(table, (seat ? seat.name + ': ' : '') + '「' + nameOf(item.code) + '」 강제 — ' + when + '.');
      runEffects(table, seat, item, effects);
    });
    return ran;
  }

  /* 차례 끝: 구문이 있는 카드는 탁자가 하고, 구문 없이 글에만 「차례 끝에」 강제가 있는 카드는 알린다. */
  /* 자산에 붙은 카드의 때 맞춘 강제(독기 서린 고통) — item.uid 는 그 자산(「붙은 자산 …」이 찾는다). */
  function attachedAssetForced(table, seat, when) {
    seat.play.slice().forEach((asset) => (asset.attached || []).forEach((one) => runForced(table, seat, { code: one.code, uid: asset.uid }, when)));
  }

  function turnEndForced(table, seat) {
    turnEndDue(table, seat);
    const here = placeOf(table, seat.at);
    /* 12-22 「차례대로 전부」(우몰도스 「조사자의 차례가 끝날 때마다 준비」): 판의 적은 어디에 있든. */
    if (autoOn(table)) {
      table.enemies.slice().forEach((enemy) => runForced(table, seat, { code: enemy.code, uid: enemy.uid }, '차례 끝'));
    }
    if (here && autoOn(table)) {
      runForced(table, seat, { code: here.code, place: here.uid }, '차례 끝 여기');
      /* 12-20 진홍색 열쇠: 장소에 붙은 카드(뒤틀린 현실) · 그 장소의 적(패러다임 말소자)의 「차례를 끝낼 때 여기」. */
      (here.attach || []).forEach((code) => runForced(table, seat, { code, place: here.uid }, '차례 끝 여기'));
      table.enemies
        .filter((enemy) => enemy.at === here.uid)
        .forEach((enemy) => runForced(table, seat, { code: enemy.code, uid: enemy.uid }, '차례 끝 여기'));
    }
    [{ code: seat.code }].concat(seat.play, seat.threat).forEach((item) => {
      if (autoOn(table) && MKH.auto.forced(item.code, '차례 끝').length) {
        runForced(table, seat, item, '차례 끝');
      } else if (TURN_END_FORCED.some((mark) => mark.test(plainText(item.code)))) {
        log(table, '알림 — ' + seat.name + ': 「' + nameOf(item.code) + '」의 「강제 - 차례 끝에」를 처리해 주세요(카드를 눌러 글을 봐요).');
      }
    });
    if (autoOn(table)) {
      attachedAssetForced(table, seat, '차례 끝');
    }
    /* 12-19 「계속」: 손에 든 채 차례를 끝내면 드러내는 카드(양자 역설 · 무모함 …)와 지금 주요사건 · 목적의 「차례 끝」(인스머스 「완전 범람한 곳이면」). */
    if (autoOn(table)) {
      seat.hand.slice().forEach((code) => runForced(table, seat, { code }, '손 차례 끝'));
      threadForced(table, '차례 끝', seat);
    }
  }

  /* 12-17 00:01 망령 「룬 새김 도끼 같이 '매 라운드 시작에, 이 카드에 충전을 1회 보충합니다.' 이거는 자동화 가능할까요?」:
     라운드 시작(신화 단계에 들어설 때)에 플레이 영역 카드의 「강제 라운드 시작: …」(토큰 보충 — 룬새김 도끼 · 초지각 · 진정한 마법 …). */
  function roundStartForced(table) {
    if (!autoOn(table)) {
      return;
    }
    seatList(table).forEach((seat) => seat.play.forEach((item) => runForced(table, seat, item, '라운드 시작')));
    threadForced(table, '라운드 시작');
  }

  /* 라운드 끝(정비 단계를 마칠 때): 조사자의 플레이 · 위협 영역과 장소에 부착된 카드의 「강제 라운드 끝: …」. */
  function roundEndForced(table) {
    if (!autoOn(table)) {
      return;
    }
    table.roundOnce = [];
    boardForced(table, '라운드 끝');
    threadForced(table, '라운드 끝');
    checkObjective(table, { roundEnd: true });
    delete table.roundOnce;
    tellDoomFull(table);
  }

  /* 12-17 08:19 망령 「자동화 할만한건 하자」: 지금 주요사건 · 주요목적 앞면의 때 맞춘 강제(「강제 라운드 끝 · 적 시작 · 적 끝: …」 — 광신도의 밤 · 마녀 집회 · 지하 저수조 …). */
  function threadForced(table, when, seat = null) {
    if (!autoOn(table)) {
      return;
    }
    ['agenda', 'act'].forEach((name) => {
      const deck = table[name];
      const code = deck && !deck.done && (deck.codes || [])[deck.at];
      if (code) {
        runForced(table, seat || table.seats[table.order[0]] || null, { code }, when);
      }
    });
    tellDoomFull(table);
  }

  /* 12-17 01:08 「적들 전체적으로 검토」: 신화 단계를 마칠 때 판 위 적의 「강제 신화 끝: …」(마법사 교단 · 비밀의 수호자 · 시체 수집자 …). */
  function mythosEndForced(table) {
    if (!autoOn(table)) {
      return;
    }
    /* 12-17 02:52 붉은 장갑을 낀 남자 「신화 단계 끝에 버린다」: 조사자의 플레이 영역 카드도 — 12-19 부터 판 전체(boardForced). */
    boardForced(table, '신화 끝');
    /* 12-20 감염이 퍼진다(06065) 「신화 단계 끝에 감염 판정」: 지금 주요사건 · 목적의 신화 끝 강제도. */
    threadForced(table, '신화 끝');
  }

  function endTurn(table, seat) {
    resumeAuto(table);
    seat.done = !seat.done;
    if (seat.done) {
      log(table, seat.name + ': 턴을 끝냈어요.');
      airAtTurnEnd(table, seat);
      turnEndForced(table, seat);
      returnHandBack(table, seat);
      returnLoaned(table, seat);
      delete seat.starred;
      table.enemies.forEach((enemy) => enemy.struck && (enemy.struck = enemy.struck.filter((id) => id !== seat.id)));
      clearTurnEffects(table, seat);
      const next = standingSeats(table).find((item) => !item.done);
      table.active = next ? next.id : table.active;
      if (next) {
        turnBegins(table, next);
      }
    }
  }

  return {
    deckKeys,
    deckKeyWord,
    deckTopAsFoe,
    toggleFacedown,
    facedownAttached,
    miniKinds,
    MINI_WORDS,
    moveMini,
    swapMinis,
    mixMinis,
    addDecoy,
    dropDecoy,
    canHide,
    hideFoe,
    peekMini: (table, seat, placeUid) => effectMiniPeek(table, seat, { code: placeOf(table, placeUid).code, place: placeUid }, { count: 1 }),
    thingRefs,
    thingAt,
    KEYS_ASIDE,
    keyRows,
    moveKey,
    sealAt,
    sealMany,
    sealSheet,
    sealsToSpend,
    spendSeal,
    laidTokens,
    liftToken,
    swapPlacesByHand,
    placeMixKinds,
    mixPlaces,
    addMemo,
    renameMemo,
    attachedOn,
    dropGrant,
    moveAskDone,
    agendaDecks,
    trackOf,
    isAgendaDeck,
    threadWord,
    playerDoomPlaced,
    addSwarmCards,
    dropSwarmCard,
    aroundGoal,
    doomAskPut,
    changeWards,
    placeDoom,
    locusAskDone,
    standingCut,
    setTag,
    setRoad,
    roadBetween,
    othersToPlayFor,
    playForOther,
    searchHeal,
    nextCutFor,
    nextCutFree,
    takeEnemyKey,
    putEnemyKey,
    setSpent,
    placeBeneath,
    raiseAlarm,
    forceLeave,
    forceBoard,
    launchVehicle,
    launchTargets,
    stepMineCart,
    cartNextPlace,
    switchesOn,
    reachesLaid,
    refFace,
    setFacing,
    engagedForced,
    openFaceup,
    moveTogether,
    engageSweep,
    lastSweep,
    settleDefeats,
    sweepMinis,
    foesEnter,
    glyphLines,
    bookWithGlyphs,
    farmOn,
    setFarm,
    dropUnowned,
    isUnowned,
    engageTargets,
    engageAction,
    engageByHand,
    happenings,
    clearHappened,
    vehicleOf,
    vehicleByUid,
    vehicleRule,
    vehicleTargets,
    putVehicle,
    boardVehicle,
    leaveVehicle,
    setDriver,
    moveVehicle,
    flipVehicle,
    removeVehicle,
    takeKey,
    dropKey,
    flipBranchRun,
    openAnswers,
    markRule,
    markWord,
    incurByHand,
    givesPrelude,
    takesPrelude,
    carryAssets,
    bagOf,
    campaignBagChange,
    bookBag,
    isFast,
    exposeMini,
    aimsAt,
    cellSide,
    aimOf,
    aimTargets,
    exposeSpots,
    markHealth,
    minisAt,
    miniName,
    miniById,
    miniTouches,
    umbraCells,
    UMBRA_SPOTS,
    peekCell,
    exposeById,
    moveMiniTo,
    swapCells,
    dropMini,
    swapSpots,
    peekSpot,
    spawnAt,
    enemiesEntered,
    customOf,
    checkObjective,
    payBlocker,
    addMutations,
    hasTraitCode,
    tokenDoRules,
    enemyStrike,
    canPay,
    payPlace,
    reviveSeat,
    defeatByHand,
    roundStartForced,
    tellDoomFull,
    mulligan,
    autoOn,
    failChoiceLeft,
    failChosen,
    chooseFail,
    failChoiceAll,
    failRuleCount,
    decideChoices,
    chooseDecide,
    skipDecide,
    woundBoard,
    stepWounds,
    settleWounds,
    cannotPay,
    flipLabels,
    chooseFlip,
    openFlip: askFlip,
    dismissFlip,
    PHASES,
    seatMod,
    revealShown,
    soakItems,
    soakAllows,
    guardItems,
    soakLimit,
    soakFull,
    soakEnds,
    activeHit,
    hitName,
    soakWhyNot,
    seatShieldKinds,
    shieldCancel,
    shieldOnAsset,
    soakOpens,
    fallAsks,
    anySoaking,
    moveSoak,
    buttonTargets,
    playTargets,
    testButtons,
    trackUndo,
    undoAuto,
    dismissUndo,
    setAuto,
    AUTO_MARK,
    testAmount,
    actTargets,
    canEvade,
    pressAct,
    playAct,
    turnActions,
    attachToPlace,
    moveAttached,
    leaveAgendaSide,
    attachToThread,
    leaveThread,
    threadAttached,
    chooseReveal,
    tokenFailRules,
    takeMoves,
    takeNotes,
    noteLog,
    takeAttached,
    retreat,
    chooseFork,
    threadLength,
    shownTo,
    detachPlace,
    toDeck,
    giveAside,
    dropDrawn,
    setTestKind,
    testFoes,
    setTestSkill,
    startTurn,
    actNeed,
    payClues,
    payDefault,
    testOdds,
    moveCards,
    oddsReport,
    commitGain,
    previewTest,
    testActs,
    bagRows,
    tokenValue,
    seatStat,
    testDifficulty,
    changeSeatMod,
    slotBonus,
    changeSlot,
    DIFFICULTIES,
    TEST_KINDS,
    setup,
    addSeat,
    removeSeat,
    seatList,
    log,
    drawCard,
    playCard,
    discardFromHand,
    zoneItem,
    leaveZone,
    takeFromPile,
    shuffleDeck,
    discardDeckTop,
    nextPhase,
    victoryPoints,
    totalDoom,
    doomLimit,
    doomFull,
    drawEncounter,
    drawEncounterForAll,
    shownList,
    clearShown,
    shownToThreat,
    shownToDeck,
    dismissShown,
    gainResource,
    shuffleEncounter,
    takeEncounter,
    placeAside,
    spawnAside,
    placeOf,
    isEnemyLocation,
    enemyFaceOf,
    bodyOf,
    flipToEnemy,
    storyResolve,
    flipToLocation,
    toggleReveal,
    removePlace,
    drawPile,
    asideToPile,
    asideToDeck,
    explorePile,
    sealable,
    sealToken,
    releaseToken,
    useSealed,
    pressButton,
    unmetWords,
    attachAsks,
    sideTake,
    sideBury,
    attachPick,
    attachDone,
    takeAttachedToPlay,
    marketBuy,
    blackMarketReveal,
    blackMarketTake,
    buttonAsks,
    cardButtonsFor,
    pressSceneButton,
    setFlood,
    redrawSources,
    redrawToken,
    shufflePile,
    revealUnder,
    drawUnder,
    liftVeil,
    toggleInfest,
    mirageOffer,
    mirageFlip,
    setCivilians,
    hollowByHand,
    hollowFromSeat,
    otherFace,
    barrierBetween,
    setBarrier,
    setLead,
    setPhaseByHand,
    setRoundByHand,
    randomPickKinds,
    randomPick,
    hurtMoveTargets,
    moveHurt,
    barrierSides,
    flipFaceOf,
    guideAnswers,
    endingAnswers,
    flipEnemy,
    flipPlace,
    dropMemo,
    runForced,
    clingBack,
    shedAttached,
    voidEntries,
    flipZoneItem,
    shiftHeldKey,
    attachedUser,
    flipPlaceAttached,
    flipCardAttached,
    hollowChoices,
    hollowWho,
    moveEnemyRandom,
    moveEnemyTo,
    moveSeat,
    standingSeats,
    enemyHealth,
    enemyBonus,
    foePrinted,
    giveWeakness,
    takePrep,
    beginAside,
    endAside,
    closeInterlude,
    textSteps,
    weaknessPool,
    packsOf,
    packLines,
    crossLines,
    discardEncounterTop,
    settleBoard,
    keepSky,
    keepSpace,
    isVoid,
    isGap,
    gapAway,
    mayEnterVoid,
    keepAbyss,
    pileCard,
    isSky,
    skyLeave,
    windNow,
    skyRows,
    threadHurtForced,
    pileAllTo,
    asideSets,
    asideSetsIntoDeck,
    asideSetSpawn,
    manualAct,
    anyHosts,
    zoneToCard,
    placeAttachedToCard,
    moveCard,
    giveTo,
    swapInvestigator,
    toPursuit,
    fromPursuit,
    setPursuitStart,
    pileAroundPlace,
    encounterSets,
    purgeSetByHand,
    asideSetByHand,
    discardHandRandom,
    jumpThread,
    onlyRoads,
    boardLinked,
    swapAct,
    startPlaceTest,
    ANY_TRAIT,
    defeatEnemy,
    attachCandidates,
    playAttached,
    shownToCard,
    detachCard,
    exhaustAttached,
    laidCard,
    cardHost,
    isPermanent,
    discardEnemy,
    shownToDiscard,
    rememberSpot,
    advance,
    drawToken,
    returnTokens,
    changeBag,
    tokenEffect,
    startTest,
    toggleCommit,
    assistCommit,
    assistReturn,
    committedCards,
    testResult,
    shortfall,
    checkDefeats,
    canResignAt,
    resignSeat,
    strikeBack,
    applyOutcome,
    endTest,
    enemyAttacks,
    searchFound,
    searchWatched,
    playBan,
    playWhy,
    handActTargets,
    reachesFoe,
    looksDeeper,
    gloriaUnder,
    underOf,
    searchHelper,
    spendSearchHelp,
    countOf,
    topShown,
    dropLoose,
    endTally,
    endNotes,
    pileButtons,
    ROLES,
    enemyAttackNow,
    enemyTargets,
    endTurn,
  };
})();
