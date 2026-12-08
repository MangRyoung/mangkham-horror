/* 탁자의 상태와 규칙 동작. 화면을 모른다(그리기는 tableview, 눌림은 table).
   12-09 망령 「웹툴과 시트 제작기 기반의 아컴호러 카드게임」: TTS 모드(SCED)가 해 주던 탁자 도우미 일을 옮긴 것 —
   카드 효과를 자동으로 처리하지 않는다. 뽑기 · 섞기 · 세기 · 단계 진행만 대신 해 준다. */
MKH.tablestate = (function () {
  const PHASES = ['신화', '조사', '적', '정비'];
  /* 조우 덱에 들어가는 종류. 나머지(장소 · 주요사건 · 주요목적 · 이야기 · 열쇠)는 따로 둔다. */
  const ENCOUNTER_TYPES = ['enemy', 'treachery'];
  const OPENING_HAND = 5;
  const START_RESOURCES = 5;
  const ACTIONS_PER_TURN = 3;
  /* 뽑으면 주머니에서 빠지는 토큰. */
  const SINGLE_USE_TOKENS = ['bless', 'curse'];

  function shuffle(list) {
    for (let index = list.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(Math.random() * (index + 1));
      [list[index], list[swap]] = [list[swap], list[index]];
    }
    return list;
  }

  function expand(cards) {
    return cards.flatMap((card) => Array.from({ length: card.quantity || 1 }, () => card.code));
  }

  function nextUid(table) {
    table.uidSeq += 1;
    return 'u' + table.uidSeq;
  }

  function log(table, line) {
    table.log.unshift('R' + table.round + ' ' + PHASES[table.phase] + ' · ' + line);
    table.log.length = Math.min(table.log.length, 80);
  }

  function nameOf(code) {
    return (MKH.data.card(code) || { name: code }).name;
  }

  function byStage(cards, type) {
    return cards
      .filter((card) => card.type_code === type)
      .sort((left, right) => (left.stage || 0) - (right.stage || 0) || (left.position || 0) - (right.position || 0))
      .map((card) => card.code);
  }

  function seatOf(sheet) {
    const investigator = MKH.data.card(sheet.investigator);
    const deck = shuffle(Object.entries(sheet.deck || {}).flatMap(([code, quantity]) => Array.from({ length: quantity }, () => code)));
    return {
      sheetId: sheet.id,
      code: investigator.code,
      name: sheet.name || investigator.name,
      portrait: sheet.portrait || investigator.portrait || '',
      deck,
      hand: deck.splice(0, OPENING_HAND),
      discard: [],
      play: [],
      threat: [],
      resources: START_RESOURCES,
      damage: sheet.physical || 0,
      horror: sheet.mental || 0,
      clues: 0,
      actions: ACTIONS_PER_TURN,
      at: '',
      done: false,
    };
  }

  /* 탁자를 편다. cards = 이 시나리오의 자기 카드 + 함께 쓰는 조우 세트의 카드. */
  function setup({ scenarioId, scenarioName, referenceCode, cards, sheets, bag, difficulty, runId }) {
    const table = {
      id: MKH.store.newId('tb'),
      name: scenarioName,
      scenarioId,
      referenceCode,
      runId: runId || '',
      difficulty,
      round: 1,
      phase: 1,
      uidSeq: 0,
      bag: Object.entries(bag || {}).flatMap(([token, count]) => Array.from({ length: count }, () => token)),
      drawn: [],
      agenda: { codes: byStage(cards, 'agenda'), at: 0, doom: 0 },
      act: { codes: byStage(cards, 'act'), at: 0 },
      encounter: { deck: shuffle(expand(cards.filter((card) => ENCOUNTER_TYPES.includes(card.type_code)))), discard: [], shown: '' },
      aside: cards.filter((card) => !ENCOUNTER_TYPES.concat(['agenda', 'act', 'scenario']).includes(card.type_code)).map((card) => card.code),
      locations: [],
      enemies: [],
      investigators: sheets.map(seatOf),
      active: 0,
      victory: [],
      log: [],
    };
    log(table, '탁자를 폈어요. 조우 덱 ' + table.encounter.deck.length + '장, 조사자 ' + table.investigators.length + '명.');
    return table;
  }

  /* 덱이 비면 버린 더미를 섞어 덱으로 만들고 공포 1(규칙). */
  function drawCard(table, seat) {
    if (!seat.deck.length && seat.discard.length) {
      seat.deck = shuffle(seat.discard.splice(0));
      seat.horror += 1;
      log(table, seat.name + ': 덱이 비어 버린 더미를 섞었어요(공포 +1).');
    }
    const code = seat.deck.shift();
    if (code) {
      seat.hand.push(code);
      log(table, seat.name + ': 카드를 뽑았어요.');
    }
  }

  /* 손에서 낸다. 자산은 플레이 영역에 남고, 그 밖은 버린 더미로 간다. 자원은 자동으로 빼지 않는다(할인 효과가 많아서). */
  function playCard(table, seat, handIndex) {
    const [code] = seat.hand.splice(handIndex, 1);
    const card = MKH.data.card(code);
    if (card.type_code === 'asset') {
      seat.play.push({ uid: nextUid(table), code, exhausted: false, tokens: 0 });
    } else if (card.type_code === 'enemy' || card.type_code === 'treachery') {
      seat.threat.push({ uid: nextUid(table), code });
    } else {
      seat.discard.push(code);
    }
    log(table, seat.name + ': 「' + card.name + '」을(를) 냈어요.');
  }

  function discardFromHand(table, seat, handIndex) {
    const [code] = seat.hand.splice(handIndex, 1);
    seat.discard.push(code);
    log(table, seat.name + ': 손에서 「' + nameOf(code) + '」을(를) 버렸어요.');
  }

  /* 플레이 영역 · 위협 영역의 카드를 버린 더미로. */
  function discardFromZone(table, seat, zone, uid) {
    const index = seat[zone].findIndex((item) => item.uid === uid);
    const [item] = seat[zone].splice(index, 1);
    seat.discard.push(item.code);
    log(table, seat.name + ': 「' + nameOf(item.code) + '」을(를) 버렸어요.');
  }

  function returnToHand(table, seat, uid) {
    const index = seat.play.findIndex((item) => item.uid === uid);
    const [item] = seat.play.splice(index, 1);
    seat.hand.push(item.code);
  }

  /* 정비 단계: 행동 채우기 → 소진한 카드 준비 → 카드 1장 · 자원 1개. */
  function upkeep(table) {
    table.investigators.forEach((seat) => {
      seat.actions = ACTIONS_PER_TURN;
      seat.done = false;
      seat.play.forEach((item) => {
        item.exhausted = false;
      });
      drawCard(table, seat);
      seat.resources += 1;
    });
    table.enemies.forEach((enemy) => {
      enemy.exhausted = false;
    });
    table.active = 0;
    log(table, '정비: 모두 준비하고 카드 1장 · 자원 1개를 얻었어요.');
    table.investigators
      .filter((seat) => seat.hand.length > 8)
      .forEach((seat) => log(table, seat.name + ': 손이 ' + seat.hand.length + '장이에요. 8장까지 버려 주세요.'));
  }

  /* 다음 단계로. 정비에서 넘어가면 라운드가 오르고, 신화 단계에 들어서면 파멸 1 을 놓는다. */
  function nextPhase(table) {
    if (table.phase === 3) {
      upkeep(table);
      table.round += 1;
    }
    table.phase = (table.phase + 1) % PHASES.length;
    if (table.phase === 0) {
      table.agenda.doom += 1;
      log(table, '신화 단계: 주요사건에 파멸 1 을 놓았어요. 조사자마다 조우 카드를 뽑아 주세요.');
    } else {
      log(table, PHASES[table.phase] + ' 단계가 됐어요.');
    }
  }

  function drawEncounter(table, seat) {
    if (!table.encounter.deck.length) {
      table.encounter.deck = shuffle(table.encounter.discard.splice(0));
      log(table, '조우 덱이 비어 버린 더미를 섞었어요.');
    }
    const code = table.encounter.deck.shift();
    if (!code) {
      return;
    }
    const card = MKH.data.card(code);
    table.encounter.shown = code;
    if (card.type_code === 'enemy') {
      table.enemies.push({ uid: nextUid(table), code, damage: 0, exhausted: false, where: seat.at, engaged: table.investigators.indexOf(seat) });
    } else {
      table.encounter.discard.push(code);
    }
    log(table, seat.name + ': 조우 카드 「' + card.name + '」');
  }

  function clueCount(table, card) {
    return (card.clues || 0) * (card.clues_fixed ? 1 : table.investigators.length);
  }

  function placeLocation(table, code) {
    table.aside.splice(table.aside.indexOf(code), 1);
    table.locations.push({ uid: nextUid(table), code, clues: 0, doom: 0, revealed: false });
    log(table, '장소 「' + nameOf(code) + '」을(를) 놓았어요.');
  }

  /* 공개하면 단서를 놓는다(조사자당 표기가 있으면 인원수만큼). */
  function revealLocation(table, location) {
    location.revealed = true;
    location.clues = clueCount(table, MKH.data.card(location.code));
    log(table, '장소 「' + nameOf(location.code) + '」을(를) 공개했어요. 단서 ' + location.clues + '.');
  }

  function moveSeat(table, seat, locationUid) {
    const location = table.locations.find((item) => item.uid === locationUid);
    seat.at = locationUid;
    table.enemies
      .filter((enemy) => enemy.engaged === table.investigators.indexOf(seat))
      .forEach((enemy) => {
        enemy.where = locationUid;
      });
    if (!location.revealed) {
      revealLocation(table, location);
    }
    log(table, seat.name + ': 「' + nameOf(location.code) + '」(으)로 이동했어요.');
  }

  function defeatEnemy(table, uid) {
    const index = table.enemies.findIndex((enemy) => enemy.uid === uid);
    const [enemy] = table.enemies.splice(index, 1);
    const card = MKH.data.card(enemy.code);
    (card.victory ? table.victory : table.encounter.discard).push(enemy.code);
    log(table, '「' + card.name + '」을(를) 쓰러뜨렸어요.' + (card.victory ? ' 승점 ' + card.victory + '.' : ''));
  }

  function advance(table, deckName) {
    const deck = table[deckName];
    if (deck.at < deck.codes.length - 1) {
      deck.at += 1;
      if (deckName === 'agenda') {
        deck.doom = 0;
      }
      log(table, (deckName === 'agenda' ? '주요사건' : '주요목적') + '이 「' + nameOf(deck.codes[deck.at]) + '」(으)로 넘어갔어요.');
    }
  }

  /* 혼돈 토큰 뽑기. 뽑은 토큰은 「돌려놓기」 전까지 주머니 밖에 있다. */
  function drawToken(table) {
    if (!table.bag.length) {
      return;
    }
    const [token] = table.bag.splice(Math.floor(Math.random() * table.bag.length), 1);
    table.drawn.push(token);
    log(table, '혼돈 토큰: ' + (MKH.text.ICONS[token] || token));
  }

  function returnTokens(table) {
    table.bag.push(...table.drawn.filter((token) => !SINGLE_USE_TOKENS.includes(token)));
    table.drawn = [];
  }

  /* 난이도에 맞는 참조 카드 면에서 그 토큰의 효과 줄을 찾는다. */
  function tokenEffect(table, token) {
    const reference = MKH.data.card(table.referenceCode);
    if (!reference || !MKH.text.ICONS[token]) {
      return '';
    }
    const face = ['hard', 'expert'].includes(table.difficulty) ? reference.back_text : reference.text;
    return (
      String(face || '')
        .split('\n')
        .find((line) => line.includes('[' + token + ']')) || ''
    );
  }

  /* ── 판정 ── 12-09 망령 「판정 굴리기, 커밋, 업킵 처리, 전투 등등 어느 정도는 자동화하되 손으로도 할 수 있게」.
     계산(능력치 + 커밋 아이콘 + 보정 + 토큰)과 결과 단추만 제안한다. 난이도 · 보정은 언제든 손으로 고친다. */
  /* 판정 종류: [딱지, 능력, 행동을 쓰는가]. 대상이 있으면 난이도를 거기서 읽는다(장막 · 전투 · 회피). */
  const TEST_KINDS = {
    investigate: ['조사', 'intellect', true],
    fight: ['전투', 'combat', true],
    evade: ['회피', 'agility', true],
    plain: ['판정', 'willpower', false],
  };
  /* 숫자가 정해진 기호 토큰. 나머지 기호는 시나리오 참조 카드의 글에서 숫자를 읽는다. */
  const FIXED_TOKEN_VALUES = { bless: 2, curse: -2, frost: -1 };

  function testDifficulty(table, kind, targetUid) {
    if (kind === 'investigate') {
      const location = table.locations.find((item) => item.uid === targetUid);
      return location ? MKH.data.card(location.code).shroud || 0 : 0;
    }
    const enemy = table.enemies.find((item) => item.uid === targetUid);
    const card = enemy ? MKH.data.card(enemy.code) : {};
    return (kind === 'fight' ? card.enemy_fight : card.enemy_evade) || 0;
  }

  function startTest(table, kind, targetUid) {
    const seat = table.investigators[table.active];
    const [label, skill, usesAction] = TEST_KINDS[kind];
    returnTokens(table);
    table.test = {
      kind,
      skill,
      seat: table.active,
      target: targetUid || '',
      difficulty: kind === 'plain' ? 2 : testDifficulty(table, kind, targetUid),
      committed: [],
      mod: 0,
    };
    if (usesAction && seat.actions > 0) {
      seat.actions -= 1;
    }
    log(table, seat.name + ': ' + label + ' 판정을 시작했어요' + (usesAction ? '(행동 1)' : '') + '.');
  }

  /* 손의 카드를 판정에 올리거나 내린다. */
  function toggleCommit(table, handIndex) {
    const index = table.test.committed.indexOf(handIndex);
    if (index >= 0) {
      table.test.committed.splice(index, 1);
    } else {
      table.test.committed.push(handIndex);
    }
  }

  /* 토큰 하나의 보정값. { value, fail(자동 실패), unknown(글에서 숫자를 못 읽음 — 손으로 보정) } */
  function tokenValue(table, token) {
    if (token === 'auto_fail') {
      return { value: 0, fail: true };
    }
    if (!MKH.text.ICONS[token]) {
      return { value: Number(token) };
    }
    if (FIXED_TOKEN_VALUES[token] !== undefined) {
      return { value: FIXED_TOKEN_VALUES[token] };
    }
    const seat = table.investigators[table.test ? table.test.seat : table.active];
    const line =
      token === 'elder_sign'
        ? String(MKH.data.card(seat.code).text || '')
            .split('\n')
            .find((part) => part.includes('[elder_sign]')) || ''
        : tokenEffect(table, token);
    const match = line.match(/[+−-]\s*\d+/);
    return match ? { value: Number(match[0].replace('−', '-').replace(/\s/g, '')) } : { value: 0, unknown: true };
  }

  function testResult(table) {
    const test = table.test;
    const seat = table.investigators[test.seat];
    const base = MKH.data.card(seat.code)['skill_' + test.skill] || 0;
    const icons = test.committed.reduce((sum, handIndex) => {
      const card = MKH.data.card(seat.hand[handIndex]) || {};
      return sum + (card['skill_' + test.skill] || 0) + (card.skill_wild || 0);
    }, 0);
    const tokens = table.drawn.map((token) => tokenValue(table, token));
    const tokenSum = tokens.reduce((sum, item) => sum + item.value, 0);
    const total = Math.max(0, base + icons + test.mod + tokenSum);
    const fail = tokens.some((item) => item.fail);
    return {
      base,
      icons,
      tokenSum,
      total,
      fail,
      unknown: tokens.some((item) => item.unknown),
      drawn: tokens.length > 0,
      success: !fail && total >= test.difficulty,
    };
  }

  /* 판정 결과에 따라 눌러 쓰는 마무리 동작들. 자동으로 실행되지 않는다. */
  function applyOutcome(table, outcome) {
    const test = table.test;
    const seat = table.investigators[test.seat];
    const location = table.locations.find((item) => item.uid === test.target);
    const enemy = table.enemies.find((item) => item.uid === test.target);
    if (outcome === 'clue' && location && location.clues > 0) {
      location.clues -= 1;
      seat.clues += 1;
      log(table, seat.name + ': 단서 1개를 발견했어요.');
    } else if (outcome === 'hit' && enemy) {
      enemy.damage += 1;
      log(table, seat.name + ': 「' + nameOf(enemy.code) + '」에게 피해 1.');
    } else if (outcome === 'evade' && enemy) {
      enemy.exhausted = true;
      enemy.engaged = null;
      log(table, seat.name + ': 「' + nameOf(enemy.code) + '」을(를) 회피했어요(소진 · 교전 해제).');
    }
  }

  /* 판정을 끝낸다: 올린 카드는 버린 더미로, 토큰은 주머니로. */
  function endTest(table) {
    const seat = table.investigators[table.test.seat];
    table.test.committed
      .slice()
      .sort((left, right) => right - left)
      .forEach((handIndex) => seat.discard.push(...seat.hand.splice(handIndex, 1)));
    returnTokens(table);
    delete table.test;
  }

  /* 적 단계: 준비된 교전 중인 적이 교전 상대에게 피해 · 공포를 주고 소진한다. 추적 이동 · 특수 공격은 손으로. */
  function enemyAttacks(table) {
    let count = 0;
    table.enemies
      .filter((enemy) => !enemy.exhausted && enemy.engaged !== null && enemy.engaged !== undefined)
      .forEach((enemy) => {
        const card = MKH.data.card(enemy.code);
        const seat = table.investigators[enemy.engaged];
        seat.damage += card.enemy_damage || 0;
        seat.horror += card.enemy_horror || 0;
        enemy.exhausted = true;
        count += 1;
        log(
          table,
          '「' + card.name + '」이(가) ' + seat.name + '을(를) 공격: 피해 ' + (card.enemy_damage || 0) + ' · 공포 ' + (card.enemy_horror || 0) + '.',
        );
      });
    if (!count) {
      log(table, '공격할 적이 없어요.');
    }
  }

  /* 신화 단계: 조사자 모두가 차례로 조우 카드를 한 장씩 뽑는다. */
  function drawEncounterForAll(table) {
    table.investigators.forEach((seat) => drawEncounter(table, seat));
  }

  /* 12-09 망령 「턴 잡은 플레이어가 누군지, 턴 종료 했는지」: 턴을 끝내면 표시하고 아직 안 끝낸 다음 조사자에게 넘긴다. */
  function endTurn(table, seatIndex) {
    const seat = table.investigators[seatIndex];
    seat.done = !seat.done;
    if (seat.done) {
      log(table, seat.name + ': 턴을 끝냈어요.');
      const next = table.investigators.findIndex((item) => !item.done);
      if (next >= 0) {
        table.active = next;
      }
    }
  }

  /* 덱 · 버린 더미에서 한 장을 손으로(찾기 효과용). */
  function takeFromPile(table, seat, pile, index) {
    const [code] = seat[pile].splice(index, 1);
    seat.hand.push(code);
    log(table, seat.name + ': ' + (pile === 'deck' ? '덱' : '버린 더미') + '에서 「' + nameOf(code) + '」을(를) 손으로 가져왔어요.');
  }

  function shuffleDeck(table, seat) {
    shuffle(seat.deck);
    log(table, seat.name + ': 덱을 섞었어요.');
  }

  function totalDoom(table) {
    return table.agenda.doom + table.locations.reduce((sum, location) => sum + location.doom, 0);
  }

  return {
    PHASES,
    setup,
    log,
    drawCard,
    playCard,
    discardFromHand,
    discardFromZone,
    returnToHand,
    nextPhase,
    drawEncounter,
    placeLocation,
    revealLocation,
    moveSeat,
    defeatEnemy,
    advance,
    drawToken,
    returnTokens,
    tokenEffect,
    TEST_KINDS,
    startTest,
    toggleCommit,
    testResult,
    applyOutcome,
    endTest,
    enemyAttacks,
    drawEncounterForAll,
    endTurn,
    takeFromPile,
    shuffleDeck,
    totalDoom,
    shuffle,
  };
})();
