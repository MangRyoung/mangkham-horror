  /* ── 조각 079993_tokens.js — 참조 카드 기호 토큰이 하는 일: 올린 카드 취소 · 판정 피해 줄이기 · 더미에서 한 장 · 지금 판정의 적을 묻는 조건 ── */
  /* 12-22 10:50 망령 「차례대로 전부」. 구문은 js/auto/01_effects_world_tokens.js, 때는 076_mutations.js · 07_cards.js · 08_test.js. */

  /* 「판정에 올린 (기술) 카드를 모두 취소한다」: 카드는 올라간 채(끝나면 버림) 아이콘 · 효과만 없다. */
  function liveCards(table, cards) {
    const { mute } = table.test;
    if (!mute) {
      return cards;
    }
    return mute === 'skill' ? cards.filter(([, code]) => (MKH.data.card(code) || {}).type_code !== 'skill') : [];
  }

  function effectMuteCommitted(table, seat, item, effect) {
    if (table.test) {
      table.test.mute = effect.skillOnly ? 'skill' : 'all';
      autoLog(table, '이 판정에 올린 ' + (effect.skillOnly ? '능력 ' : '') + '카드의 아이콘과 효과가 없어져요.');
    }
  }

  function effectTestLess(table, seat, item, effect) {
    if (table.test) {
      table.test.less = effect.none ? Infinity : (table.test.less || 0) + effect.by;
    }
  }

  function effectAllAgendaDoom(table, seat, item, effect) {
    threadDecks(table)
      .filter(isAgendaDeck)
      .filter((name) => !table[name].done)
      .forEach((name) => {
        placeDoom(table, name, effect.count);
        tellDoomFull(table, name);
      });
    autoLog(table, '주요사건마다 파멸 +' + effect.count + '.');
  }

  function effectMoveCol(table, seat, item, effect) {
    const here = placeOf(table, seat.at);
    const next = here && table.places.find((place) => place.row === here.row && place.col === here.col + effect.by);
    if (next) {
      walkSeat(table, seat, next.uid);
    } else {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 바로 ' + (effect.by > 0 ? '오른쪽' : '왼쪽') + ' 칸에 장소가 없어요.');
    }
  }

  const effectAssetDown = pickedAsset((table, owner, asset) => {
    const place = placeOf(table, owner.at);
    const lifted = place && liftZoneItem(table, owner, 'play', asset.uid);
    if (lifted) {
      place.attach = (place.attach || []).concat({ code: lifted.code, tokens: lifted.tokens || 0 });
      autoLog(table, owner.name + ': 「' + nameOf(lifted.code) + '」을(를) 「' + placeWord(place) + '」에 내려놓았어요.');
    }
  });

  function effectCartOnce(table) {
    (table.vehicles || []).filter((vehicle) => MKH.auto.mineCart(vehicle.code)).forEach((vehicle) => stepMineCart(table, vehicle.uid));
  }

  function effectVictoryFoeBack(table, seat, item, effect) {
    const foes = Array.from(new Set(table.victory)).filter((code) => isFoeCode(code, '') && !(effect.plain && hasTraitCode(code, 'Elite')));
    askOne(
      table,
      seat,
      item,
      foes.map((code) => ({ text: nameOf(code), tile: { card: code }, effects: [{ op: 'victoryToDeck', code }] })),
      '승점 더미에 맞는 적이 없어요.',
    );
  }

  function effectVictoryToDeck(table, seat, item, effect) {
    const index = table.victory.indexOf(effect.code);
    if (index >= 0 && !mixBarred(table, null, [effect.code])) {
      table.enc.deck.push(...table.victory.splice(index, 1));
      shuffle(table.enc.deck);
      autoLog(table, '승점 더미의 「' + nameOf(effect.code) + '」을(를) 조우 덱에 섞었어요.');
    }
  }

  /* 「장소 카드가 나올 때까지 조우 덱을 버린다 — 그 장소를 판에 놓고 그리로 이동」(시간의 균열 02311 어려움). */
  function effectDigPlace(table, seat, item) {
    const at = table.enc.deck.findIndex((code) => (MKH.data.card(code) || {}).type_code === 'location');
    const dropped = table.enc.deck.splice(0, at < 0 ? Infinity : at);
    table.enc.discard.push(...dropped);
    if (at < 0) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 조우 덱에 장소가 없었어요(' + dropped.length + '장 버림).');
      return;
    }
    const code = table.enc.deck.shift();
    const here = placeOf(table, seat.at) || table.places[0];
    const place = newPlace(table, code, ...(here ? cellsNear(table, here)[0] : [0, 0]));
    table.places.push(place);
    settleBoard(table);
    autoLog(table, seat.name + ': 조우 덱 ' + dropped.length + '장을 버리고 「' + nameOf(code) + '」을(를) 놓았어요.');
    moveSeat(table, seat, place.uid, false);
  }

  function pileFits(code, effect) {
    return (
      (!effect.type || (MKH.data.card(code) || {}).type_code === effect.type) &&
      (effect.by !== '특성' || traitsFit(code, effect.words)) &&
      (effect.by !== '카드' || effect.words.includes(code))
    );
  }

  /* 「조우 버린 더미의 맨 위 (맨 아래) 재앙을 뽑는다 · 승점 더미로 · 더미에 섞는다」. */
  function effectPileCard(table, seat, item, effect) {
    const fits = table.enc.discard.filter((code) => pileFits(code, effect));
    if (effect.end === '골라') {
      askOne(
        table,
        seat,
        item,
        Array.from(new Set(fits)).map((code) => ({
          text: nameOf(code),
          tile: { card: code },
          effects: [Object.assign({}, effect, { end: '맨 위', by: '카드', words: [code] })],
        })),
        '조우 버린 더미에 맞는 카드가 없어요.',
      );
      return;
    }
    const code = effect.end === '맨 위' ? fits[fits.length - 1] : fits[0];
    if (!code) {
      autoLog(table, '「' + nameOf(item.code) + '」: 조우 버린 더미에 맞는 카드가 없어요.');
      runEffects(table, seat, item, effect.none || []);
      return;
    }
    table.enc.discard.splice(effect.end === '맨 위' ? table.enc.discard.lastIndexOf(code) : table.enc.discard.indexOf(code), 1);
    PILE_CARD_TO[effect.to](table, seat, code, effect);
  }

  const PILE_CARD_TO = {
    뽑기: (table, seat, code) => {
      autoLog(table, seat.name + ': 조우 버린 더미의 「' + nameOf(code) + '」을(를) 뽑아요.');
      table.dugUp = code;
      drawThisFor(table, seat, code);
    },
    '위협 영역에': (table, seat, code) => {
      seat.threat.push({ uid: nextUid(table), code, exhausted: false, tokens: 0 });
      autoLog(table, seat.name + ': 조우 버린 더미의 「' + nameOf(code) + '」을(를) 위협 영역에 놓았어요.');
    },
    '승점 더미로': (table, seat, code) => {
      table.victory.push(code);
      autoLog(table, '조우 버린 더미의 「' + nameOf(code) + '」을(를) 승점 더미에 놓았어요.');
    },
    '게임에서 빼기': (table, seat, code) => autoLog(table, '조우 버린 더미의 「' + nameOf(code) + '」을(를) 게임에서 뺐어요.'),
    더미: (table, seat, code, effect) => intoPile(table, code, effect.name),
  };

  function intoPile(table, code, name) {
    pileOf(table, name).push(code);
    shufflePile(table, name);
    autoLog(table, '「' + nameOf(code) + '」을(를) 더미 「' + name.replace(/_/g, ' ') + '」에 섞었어요.');
  }

  function effectTopToPile(table, seat, item, effect) {
    const code = table.enc.deck.shift();
    if (code) {
      intoPile(table, code, effect.name);
    }
  }

  /* 더미 → 다른 더미 · 조우 덱(보지 않고 하나 — 이루 말할 수 없는 맹세의 괴물을 주요목적 밑에). */
  function effectPileAcross(table, seat, item, effect) {
    const from = pileOf(table, effect.name);
    if (!from.length) {
      log(table, '알림 — 「' + pileLabel(effect.name) + '」 더미가 비었어요.');
      return;
    }
    const [code] = from.splice(Math.floor(Math.random() * from.length), 1);
    if (effect.to) {
      intoPile(table, code, effect.to);
    } else if (mixBarred(table, null, [code])) {
      from.push(code);
      return;
    } else {
      table.enc.deck = shuffle(table.enc.deck.concat(code));
    }
    autoLog(
      table,
      '「' + pileLabel(effect.name) + '」 더미에서 무작위 하나를 보지 않고 ' + (effect.to ? pileLabel(effect.to) : '조우 덱') + '에 넣었어요.',
    );
  }

  const pileLabel = (name) => name.replace(/_/g, ' ');

  function effectKeyDownOne(table, seat, item) {
    const keys = Array.from(new Set(seat.keys || []));
    if (keys.length) {
      askOne(
        table,
        seat,
        item,
        keys.map((key) => ({ text: '열쇠 ' + key, effects: [{ op: 'keyLay', key, count: 1 }] })),
        '',
      );
    }
  }

  function effectDirectHit(table, seat, item, effect) {
    seat[effect.take] = (seat[effect.take] || 0) + effect.count;
    seat.dealt = (seat.dealt || 0) + 1;
    autoLog(table, seat.name + ': 직접 ' + (effect.take === 'horror' ? '공포 ' : '피해 ') + effect.count + '.');
  }

  function effectMyFloodUp(table, seat, item) {
    runEffects(table, seat, { code: item.code, place: seat.at }, [{ op: 'floodSelfPlace' }]);
  }

  function testFoe(table) {
    const uid = nowTest(table).target;
    return uid ? table.enemies.find((enemy) => enemy.uid === uid) : null;
  }

  const effectPickedCluesGone = picked((table, seat, enemy) => {
    autoLog(table, '「' + nameOf(enemy.code) + '」 위의 단서 ' + (enemy.clues || 0) + '개를 없앴어요.');
    enemy.clues = 0;
  });

  const effectPickedDoomUp = picked((table, seat, enemy) => {
    const doom = enemy.doom || 0;
    enemy.doom = 0;
    autoLog(table, '「' + nameOf(enemy.code) + '」의 파멸 ' + doom + '을(를) 주요사건으로 옮겼어요.');
    doomToAgenda(table, doom);
    tellDoomFull(table, 'agenda');
  });

  /* 「조우 덱 위 n장을 버리고, 그 가운데 범죄자 적 하나를 골라 나와 교전한 채 출현(곧바로 공격)」(마지막 한탕 11501). */
  function effectMillOne(table, seat, item, effect) {
    const milled = table.enc.deck.splice(0, effect.count);
    table.enc.discard.push(...milled);
    autoLog(table, '조우 덱 맨 위 ' + milled.length + '장을 버렸어요(' + milled.map(nameOf).join(' · ') + ').');
    const foes = Array.from(new Set(milled.filter((code) => isFoeCode(code, effect.trait))));
    if (foes.length) {
      askOne(
        table,
        seat,
        item,
        foes.map((code) => ({ text: nameOf(code), tile: { card: code }, effects: [{ op: 'milledIn', code, strike: effect.strike }] })),
        '',
      );
    }
  }

  function effectMilledIn(table, seat, item, effect) {
    const at = table.enc.discard.lastIndexOf(effect.code);
    if (at < 0) {
      return;
    }
    table.enc.discard.splice(at, 1);
    bringFoe(table, seat, item, effect.code, { to: '내게' });
    const enemy = table.enemies[table.enemies.length - 1];
    if (effect.strike && enemy.engaged === seat.id) {
      enemyHits(table, enemy, seat);
    }
  }

  const TEST_FOE_STATES = {
    적: () => true,
    정예: (table, enemy) => isElite(enemy),
    '정예 아님': (table, enemy) => !isElite(enemy),
    '파멸 있음': (table, enemy) => (enemy.doom || 0) > 0,
    '단서 있음': (table, enemy) => (enemy.clues || 0) > 0,
    준비됨: (table, enemy) => !enemy.exhausted,
    무리: (table, enemy) => (enemy.swarm || []).length > 0,
    순찰: (table, enemy) => Boolean(patrolRule(table, enemy)),
    사냥꾼: (table, enemy) => foeKeyword(table, enemy, KEYWORD_HUNTER),
    보복: (table, enemy) => foeKeyword(table, enemy, STRIKE_BACK.fight),
    유일: (table, enemy) => Boolean((MKH.data.card(enemy.code) || {}).is_unique),
  };

  const engagedFoes = (table, seat) => table.enemies.filter((enemy) => enemy.engaged === seat.id);

  Object.assign(IF_CHECKS, {
    testFoeIs: (table, seat, cond) => {
      const enemy = testFoe(table);
      return Boolean(enemy) && (cond.by === '특성' ? traitsFit(enemy.code, cond.words) : cond.words.some((code) => sameCard(enemy.code, code)));
    },
    testFoeState: (table, seat, cond) => {
      const enemy = testFoe(table);
      return Boolean(enemy) && TEST_FOE_STATES[cond.word](table, enemy);
    },
    both: (table, seat, cond, item) => cond.conds.every((one) => condMet(table, seat, one, item)),
    foeTest: (table) => ['fight', 'evade'].includes(nowTest(table).kind),
    doomFoeHere: (table, seat) => table.enemies.some((enemy) => enemy.at && enemy.at === seat.at && enemy.doom > 0),
    testShort: (table, seat, cond) => countOf(table, seat, { code: '' }, '실패 차이') >= cond.count,
    engagedTrait: (table, seat, cond) => engagedFoes(table, seat).some((enemy) => traitsFit(enemy.code, cond.traits)),
    engagedElite: (table, seat) => engagedFoes(table, seat).some(isElite),
    hauntHere: (table, seat) => Boolean(placeOf(table, seat.at)) && hauntSources(table, placeOf(table, seat.at)).length > 0,
  });

  Object.assign(COUNT_OF, {
    '판정 합': (table) => {
      const result = table.test ? testResult(table) : nowTest(table);
      return result.fail ? 0 : result.total || 0;
    },
    '판정 난이도': (table) => nowTest(table).difficulty || 0,
    '승점 보통 적': (table) => table.victory.filter((code) => isFoeCode(code, '') && !hasTraitCode(code, 'Elite')).length,
    '조종 직업 수': (table, seat) =>
      new Set(seat.play.map((one) => (MKH.data.card(one.code) || {}).faction_code).filter((name) => name && !['neutral', 'mythos'].includes(name)))
        .size,
    '내 장소 동쪽 장소': (table, seat) => {
      const here = placeOf(table, seat.at);
      return here ? table.places.filter((place) => place.row === here.row && place.col > here.col).length : 0;
    },
    '내 장소 옆 개활지': (table, seat) => {
      const here = placeOf(table, seat.at);
      return here ? table.places.filter((place) => isSky(place) && Math.abs(place.row - here.row) + Math.abs(place.col - here.col) === 1).length : 0;
    },
  });

  TAILED_COUNTS.push(
    [/^마른 특성 장소 (.+)$/, (table, seat, found) => table.places.filter((place) => !place.flood && hasTrait(place, found[1])).length],
    [/^더미 (\S+) 특성 (\S+)$/, (table, seat, found) => pileOf(table, found[1]).filter((code) => traitsFit(code, found[2].split('|'))).length],
  );

  Object.assign(CARD_EFFECTS, {
    muteCommitted: effectMuteCommitted,
    plainSkill: (table) => table.test && (table.test.plain = true),
    testLess: effectTestLess,
    allAgendaDoom: effectAllAgendaDoom,
    moveCol: effectMoveCol,
    assetDown: effectAssetDown,
    cartOnce: effectCartOnce,
    victoryFoeBack: effectVictoryFoeBack,
    victoryToDeck: effectVictoryToDeck,
    digPlace: effectDigPlace,
    pileCard: effectPileCard,
    topToPile: effectTopToPile,
    pileAcross: effectPileAcross,
    keyDownOne: effectKeyDownOne,
    directHit: effectDirectHit,
    myFloodUp: effectMyFloodUp,
    pickedPatrol: picked((table, seat, enemy) =>
      patrolRule(table, enemy) ? patrolMoves(table, enemy) : hunterMoves(table, enemy, spotsOfSeats(table)),
    ),
    pickedCluesGone: effectPickedCluesGone,
    pickedDoomUp: effectPickedDoomUp,
    millOne: effectMillOne,
    milledIn: effectMilledIn,
    threadRes: effectThreadToken,
  });

