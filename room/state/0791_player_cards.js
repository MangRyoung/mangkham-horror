  /* ── 조각 0791_player_cards.js — 플레이어 카드가 함께 쓰는 일(버린 더미 회수 · 장소/적/자산 고르기 · 공격 막기 · 라운드 보정) ── */
  /* 12-22 망령 「1번 2번 해보고」(자동화 구문이 없던 조사자 덱 카드): 카드마다 코드를 짜지 않고 여러 장이 함께 쓰는 일만 둔다.
     고를 것이 여럿이면 판 위 띠 「결정」에 그림 타일로 쌓고(askOne), 하나뿐이면 바로 한다. 탁자가 대신 고르지 않는다. */
  const STOP_OPTION = { text: '그만', manual: false, effects: [] };

  /* options = [{ text, effects, tile(그림 — { enemy } · { place } · { card, owner } · { who }) }]. 「그만」이 끼면 하나뿐이어도 묻는다. */
  function askOne(table, seat, item, options, none) {
    if (!options.length) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: ' + none);
    } else if (options.length === 1) {
      runEffects(table, seat, item, options[0].effects);
    } else {
      pushDecide(table, seat, item, { options: options.map((option) => Object.assign({ manual: false }, option)), left: 1 });
      log(table, '알림 — 「' + nameOf(item.code) + '」: ' + seat.name + '이(가) 골라 주세요. 판 위 띠의 「결정」.');
    }
  }

  function herePlaces(table, seat, reach) {
    const here = placeOf(table, seat.at);
    const reaches = {
      '이어진 곳까지': () => (here ? [here].concat(neighbors(table, here)) : []),
      '이어진 곳만': () => (here ? neighbors(table, here) : []),
      '2칸': () =>
        here ? Array.from(new Set([here].concat(neighbors(table, here).flatMap((place) => [place].concat(neighbors(table, place)))))) : [],
      '아무 곳': () => table.places,
      '장막 낮은 곳': () => table.places.filter((place) => here && printedShroud(place) < printedShroud(here)),
      '다른 곳': () => table.places.filter((place) => place !== here),
    };
    return reaches[reach]().filter((place) => place.revealed || place === here);
  }

  function isElite(enemy) {
    return hasTraitCode(enemy.code, 'Elite');
  }

  /* ── 단서 · 카드 · 자원 ── */
  /* 「찾았다!」(2레벨) · 답을 찾아서: 단서를 n개, 놓인 장소를 하나씩 골라 발견한다. */
  /* 「한 장소에서 단서 2」(연관성을 찾다 · 첩보 보고서)는 고른 장소에서 모두, 아니면 하나씩 다시 고른다. */
  function discoverSteps(place, effect) {
    const once = { op: 'discoverAt', uid: place.uid };
    if (effect.one) {
      return Array.from({ length: Math.min(effect.count, place.clues) }, () => once);
    }
    return [once].concat(effect.count > 1 ? Object.assign({}, effect, { count: effect.count - 1 }) : []);
  }

  function effectDiscoverPick(table, seat, item, effect) {
    const places = herePlaces(table, seat, effect.reach).filter((place) => place.clues > 0 && !clueBarred(table, place, true));
    const options = places.map((place) => ({
      text: '「' + nameOf(place.code) + '」의 단서 ' + (effect.one ? Math.min(effect.count, place.clues) : 1),
      tile: { place: place.uid },
      effects: discoverSteps(place, effect),
    }));
    askOne(table, seat, item, options, '발견할 단서가 없어요.');
  }

  function effectDiscoverAt(table, seat, item, effect) {
    const place = placeOf(table, effect.uid);
    if (place && place.clues > 0 && !clueBarred(table, place, true)) {
      place.clues -= 1;
      seat.clues += 1;
      log(table, seat.name + ': 「' + nameOf(place.code) + '」에서 단서 1개를 발견했어요.');
    }
  }

  const SEAT_AMOUNTS = { 단서: 'clues', 자원: 'resources', 공포: 'horror', 피해: 'damage' };

  function effectDrawByCount(table, seat, item, effect) {
    const have = seat[SEAT_AMOUNTS[effect.from]] || 0;
    effectDraw(table, seat, item, { count: effect.max ? Math.min(effect.max, have) : have });
  }

  function effectFillUp(table, seat, item, effect) {
    if (effect.what === '자원') {
      seat.resources = Math.max(seat.resources, effect.count);
    } else {
      effectDraw(table, seat, item, { count: Math.max(0, effect.count - seat.hand.length) });
    }
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — ' + (effect.what === '자원' ? '자원을 ' : '손을 ') + effect.count + '까지 채웠어요.');
  }

  /* 심오한 지식 · 파우스트식 거래: 같은 장소의 조사자끼리 하나씩 나눠 갖는다(혼자면 모두 나에게). */
  const SHARE_OPS = { 카드: { op: 'draw', count: 1 }, 자원: { op: 'resources', by: 1 } };

  function effectShareOut(table, seat, item, given) {
    /* 사건 해결: 「장막만큼」 = 내 장소의 장막값. */
    const effect = given.byShroud ? Object.assign({}, given, { byShroud: false, count: testDifficulty(table, 'investigate', seat.at) }) : given;
    const here = standingSeats(table).filter((other) => other.id === seat.id || (seat.at && other.at === seat.at));
    if (here.length === 1) {
      Array.from({ length: effect.count }).forEach(() => runEffects(table, seat, item, [SHARE_OPS[effect.what]]));
      return;
    }
    const rest = effect.count > 1 ? [Object.assign({}, effect, { count: effect.count - 1 })] : [];
    const options = here.map((other) => ({
      text: other.name + '에게 ' + effect.what + ' 1',
      tile: { who: other.id },
      effects: [{ op: 'giveSeat', seat: other.id, does: SHARE_OPS[effect.what] }].concat(rest),
    }));
    askOne(table, seat, item, options, '');
  }

  function effectGiveSeat(table, seat, item, effect) {
    runEffects(table, table.seats[effect.seat], item, [effect.does]);
    log(table, '「' + nameOf(item.code) + '」 — ' + table.seats[effect.seat].name + ': ' + (effect.does.op === 'draw' ? '카드' : '자원') + ' 1.');
  }

  /* 위로의 선율: 같은 장소의 조사자 · 조력자에게 쌓인 피해 · 공포를 하나씩 골라 치유한다. */
  function effectHealPick(table, seat, item, effect) {
    const rest = effect.count > 1 ? [Object.assign({}, effect, { count: effect.count - 1 })] : [];
    const here = standingSeats(table).filter((other) => other.id === seat.id || (seat.at && other.at === seat.at));
    const wounds = here.flatMap((other) =>
      [{ name: other.name, holder: other, id: other.id, tile: { who: other.id } }]
        .concat(
          other.play
            .filter((asset) => hasTraitCode(asset.code, 'Ally'))
            .map((asset) => ({ name: '「' + nameOf(asset.code) + '」', holder: asset, id: asset.uid, tile: { card: asset.code, owner: other.id } })),
        )
        .flatMap((wound) => effect.kinds.filter((kind) => wound.holder[kind] > 0).map((kind) => Object.assign({ kind }, wound))),
    );
    if (effect.both) {
      askOne(table, seat, item, healBothOptions(wounds, effect.count), '치유할 피해 · 공포가 없어요.');
      return;
    }
    const options = wounds.map((wound) => ({
      text: wound.name + ' ' + TAKE_WORDS[wound.kind] + ' 1 치유',
      effects: [{ op: 'healOne', id: wound.id, kind: wound.kind }].concat(rest),
    }));
    askOne(table, seat, item, options, '치유할 피해 · 공포가 없어요.');
  }

  /* 12-22 「한 조사자나 조력자에게서 피해 1과 공포 1」(신경 쇠약 치료 · 기적의 물약 …): 대상 하나를 고르면 있는 것을 모두. */
  function healBothOptions(wounds, count) {
    return Array.from(new Set(wounds.map((wound) => wound.id))).map((id) => {
      const mine = wounds.filter((wound) => wound.id === id);
      return {
        text: mine[0].name + ' ' + mine.map((wound) => TAKE_WORDS[wound.kind]).join(' · ') + ' ' + count + ' 치유',
        tile: mine[0].tile,
        effects: mine.flatMap((wound) => Array.from({ length: count }, () => ({ op: 'healOne', id, kind: wound.kind }))),
      };
    });
  }

  function effectHealOne(table, seat, item, effect) {
    const holder =
      table.seats[effect.id] ||
      seatList(table)
        .flatMap((other) => other.play)
        .find((asset) => asset.uid === effect.id);
    if (holder && !(table.seats[effect.id] && healBarred(table, holder, effect.kind))) {
      holder[effect.kind] = Math.max(0, (holder[effect.kind] || 0) - 1);
      log(table, seat.name + ': ' + (holder.name || '「' + nameOf(holder.code) + '」') + '의 ' + TAKE_WORDS[effect.kind] + ' 1을 치유했어요.');
    }
  }

  function effectDiscardIntoDeck(table, seat, item) {
    const rest = withoutPlayed(seat.discard, item.code);
    const played = seat.discard.slice(rest.length);
    seat.discard = rest;
    shuffleDeck(table, seat, true);
    seat.discard.push(...played);
  }

  /* ── 자산의 토큰(탄약 · 충전 · 보급 …) ── */
  /* 예비 탄약 · 재충전 · 그림자의 서 · 신속한 재장전 · 밀수품: 특성이 맞고 토큰을 쓰는 자산을 골라 얹는다. */
  function effectAssetTokens(table, seat, item, effect) {
    const owners = effect.here ? standingSeats(table).filter((other) => other.id === seat.id || (seat.at && other.at === seat.at)) : [seat];
    const fits = (asset) =>
      MKH.auto.startingUses(asset.code, 1) > 0 &&
      (!effect.traits.length || effect.traits.some((trait) => hasTraitCode(asset.code, trait))) &&
      (!effect.uses.length || effect.uses.includes(MKH.auto.usesLabel(asset.code)));
    const options = owners.flatMap((owner) =>
      owner.play.filter(fits).map((asset) => ({
        text: '「' + nameOf(asset.code) + '」 (' + (asset.tokens || 0) + ')',
        tile: { card: asset.code, owner: owner.id },
        effects: [{ op: 'assetTokensAt', uid: asset.uid, how: effect.how, by: effect.by }],
      })),
    );
    askOne(table, seat, item, options, '토큰을 얹을 자산이 없어요.');
  }

  const TOKEN_HOW = {
    더하기: (asset, by) => (asset.tokens || 0) + by,
    '두 배': (asset) => (asset.tokens || 0) * 2,
    채우기: (asset, by, table) => Math.max(asset.tokens || 0, MKH.auto.startingUses(asset.code, seatList(table).length)),
  };

  function effectAssetTokensAt(table, seat, item, effect) {
    const asset = seatList(table)
      .flatMap((other) => other.play)
      .find((one) => one.uid === effect.uid);
    if (asset) {
      asset.tokens = TOKEN_HOW[effect.how](asset, effect.by, table);
      log(
        table,
        seat.name + ': 「' + nameOf(asset.code) + '」의 ' + (MKH.auto.usesLabel(asset.code) || '토큰') + '이(가) ' + asset.tokens + '이(가) 됐어요.',
      );
    }
  }

  /* 데이비드 렌필드: 이 카드에 놓인 파멸만큼 자원. */
  function effectResourcesByDoom(table, seat, item) {
    const card = zoneItem(seat, 'play', item.uid) || item;
    seat.resources += card.doom || 0;
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 자원 ' + (card.doom || 0) + '을(를) 얻었어요.');
  }

  /* 월광 의식: 내가 조종하는 카드 한 장의 파멸을 모두 없앤다. */
  function effectClearOwnDoom(table, seat, item) {
    const options = seat.play
      .filter((asset) => asset.doom > 0)
      .map((asset) => ({
        text: '「' + nameOf(asset.code) + '」의 파멸 ' + asset.doom,
        tile: { card: asset.code, owner: seat.id },
        effects: [{ op: 'clearDoomAt', uid: asset.uid }],
      }));
    askOne(table, seat, item, options, '파멸이 놓인 내 카드가 없어요.');
  }

  function effectClearDoomAt(table, seat, item, effect) {
    const asset = zoneItem(seat, 'play', effect.uid);
    if (asset) {
      log(table, seat.name + ': 「' + nameOf(asset.code) + '」의 파멸 ' + asset.doom + '을(를) 없앴어요.');
      asset.doom = 0;
    }
  }

  /* ── 적 ── */
  /* 고른 적(table.target)을 판에서 보낸다 — 버리기 · 조우 덱 섞기 · 덱 밑 · 승점 더미. 「(정예 빼고)」는 후보에서 이미 뺀다. */
  const AWAY_TO = {
    '버린 더미로': (table, code) => table.enc.discard.push(code),
    '조우 덱에 섞기': (table, code) => {
      table.enc.deck.push(code);
      shuffle(table.enc.deck);
    },
    '조우 덱 밑으로': (table, code) => table.enc.deck.push(code),
    '승점 더미로': (table, code) => table.victory.push(code),
  };

  function targetEnemy(table) {
    return table.enemies.find((enemy) => enemy.uid === table.target);
  }

  function effectEnemyAway(table, seat, item, effect) {
    const enemy = targetEnemy(table);
    if (!enemy || (effect.notTrait && hasTraitCode(enemy.code, effect.notTrait))) {
      return;
    }
    if (effect.to === '조우 덱에 섞기' && mixBarred(table, null, [enemy.code])) {
      return;
    }
    const code = MOVE_FROM.enemy(table, { uid: enemy.uid });
    AWAY_TO[effect.to](table, code);
    moveLog(table, seat.name + ': 「' + nameOf(code) + '」 → ' + effect.to + '.', code);
  }

  /* 파멸의 속삭임 「정예면 그 대신 피해 3」. */
  function effectEnemyDown(table, seat, item, effect) {
    const enemy = targetEnemy(table);
    if (enemy && effect.eliteHit && isElite(enemy)) {
      hurtEnemy(table, seat, enemy, effect.eliteHit);
    } else if (enemy) {
      defeatEnemy(table, enemy.uid);
    }
  }

  /* 반박 · 「전부 불어」: 고른 적을 회피한다(정예 빼고 · 다음 정비에 준비 안 함은 카드 글대로). */
  function effectPickedEvade(table, seat, item, effect) {
    const enemy = targetEnemy(table);
    if (!enemy || (effect.notElite && isElite(enemy))) {
      return;
    }
    Object.assign(enemy, { exhausted: true, engaged: '', stayDown: effect.stay });
    log(table, seat.name + ': 「' + nameOf(enemy.code) + '」을(를) 회피했어요(소진 · 교전 해제).');
    evadedForced(table, seat, enemy);
  }

  function effectPickedStrikes(table, seat) {
    const enemy = targetEnemy(table);
    if (enemy) {
      enemyHits(table, enemy, seat);
    }
  }

  function effectHitAllHere(table, seat, item, effect) {
    table.enemies.filter((enemy) => seat.at && enemy.at === seat.at).forEach((enemy) => hurtEnemy(table, seat, enemy, effect.count));
  }

  /* 야바위: 성공한 차이만큼 자원(최대 n). */
  function effectGainByMargin(table, seat, item, effect) {
    const gain = Math.min(effect.max, item.margin || 0);
    seat.resources += gain;
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 자원 ' + gain + '.');
  }

  /* 잠복 공격 · 엿듣기 · 설득 · 심문: 고른 적의 수치로 판정을 연다. 성공한 뒤의 일은 같은 적에게(laterEntry 가 대상을 적어 둔다). */
  const ENEMY_VALUES = {
    전투값: (table, enemy) => testDifficulty(table, 'fight', enemy.uid),
    회피값: (table, enemy) => testDifficulty(table, 'evade', enemy.uid),
    '남은 체력': (table, enemy) => Math.max(0, enemyHealth(table, MKH.data.card(enemy.code) || {}, enemy) - (enemy.damage || 0)),
    체력: (table, enemy) => printedHealth(table, enemy.code),
    '낮은 값': (table, enemy) => Math.min(testDifficulty(table, 'fight', enemy.uid), testDifficulty(table, 'evade', enemy.uid)),
    공포값: (table, enemy) => (MKH.data.card(enemy.code) || {}).enemy_horror || 0,
    피해값: (table, enemy) => (MKH.data.card(enemy.code) || {}).enemy_damage || 0,
  };

  function effectEnemyTest(table, seat, item, effect) {
    const enemy = targetEnemy(table);
    if (!enemy) {
      return;
    }
    startTest(table, seat, effect.skill, '');
    table.test.source = item.code;
    table.test.difficulty = effect.values.reduce((sum, word) => sum + (ENEMY_VALUES[word] ? ENEMY_VALUES[word](table, enemy) : Number(word)), 0);
    log(table, seat.name + ': 「' + nameOf(enemy.code) + '」 — 난이도 ' + table.test.difficulty + '.');
  }

  /* 도발: 같은 장소의 적을 몇이든 골라 교전한다(「그만」까지). 적마다 피해 · 카드가 붙는 판도 있다. */
  function effectEngagePick(table, seat, item, effect) {
    const options = table.enemies
      .filter((enemy) => seat.at && enemy.at === seat.at && enemy.engaged !== seat.id && !isMassive(enemy))
      .map((enemy) => ({
        text: '「' + nameOf(enemy.code) + '」와(과) 교전',
        tile: { enemy: enemy.uid },
        effects: [{ op: 'engageAt', uid: enemy.uid, damage: effect.damage, draw: effect.draw }, effect],
      }));
    if (options.length) {
      askOne(table, seat, item, options.concat(STOP_OPTION), '');
    }
  }

  function effectEngageAt(table, seat, item, effect) {
    const enemy = table.enemies.find((one) => one.uid === effect.uid);
    if (!enemy) {
      return;
    }
    enemy.engaged = seat.id;
    log(table, seat.name + ': 「' + nameOf(enemy.code) + '」와(과) 교전했어요.');
    effectDraw(table, seat, item, { count: effect.draw });
    if (effect.damage) {
      hurtEnemy(table, seat, enemy, effect.damage);
    }
  }

  function hurtEnemy(table, seat, enemy, count) {
    if (enemyImmune(table, enemy)) {
      log(table, '알림 — 「' + nameOf(enemy.code) + '」은(는) 피해를 받지 않아요.');
      return;
    }
    const dealt = cappedDamage(table, enemy, count, false);
    enemy.damage += dealt;
    log(table, (seat ? seat.name + ': ' : '') + '「' + nameOf(enemy.code) + '」에게 피해 ' + dealt + '.');
    defeatIfDead(table, enemy);
  }

  function testedEnemy(table) {
    return table.test && table.enemies.find((enemy) => enemy.uid === table.test.target);
  }

  function effectHitTested(table, seat, item, effect) {
    const enemy = testedEnemy(table);
    if (enemy) {
      hurtEnemy(table, seat, enemy, effect.count);
    }
  }

  /* 몰래 빠져나가기: 회피한 적(정예 빼고)은 다음 정비에 준비되지 않는다. */
  function effectTestedStaysDown(table) {
    const enemy = testedEnemy(table);
    if (enemy && table.test.kind === 'evade' && !isElite(enemy)) {
      enemy.stayDown = true;
      log(table, '「' + nameOf(enemy.code) + '」은(는) 다음 정비 단계에 준비되지 않아요.');
    }
  }

  const SNARE_RULE = '준비되려 하면 이 카드를 버림';

  /* 12-22 올가미 덫: 붙은 적이 준비되려 하면 준비하는 대신 그 카드를 버린다(「붙은 적: 준비되려 하면 이 카드를 버림」). */
  function snareHolds(table, enemy) {
    const at = enemy.exhausted ? (enemy.attached || []).findIndex((card) => MKH.auto.hostRules(card.code).includes(SNARE_RULE)) : -1;
    if (at >= 0) {
      autoLog(table, '「' + nameOf(enemy.code) + '」 — 준비되는 대신 「' + nameOf(enemy.attached[at].code) + '」을(를) 버려요.');
      detachCard(table, 'enemy:' + enemy.uid, at, false);
    }
    return at >= 0;
  }

  function readyEnemies(table) {
    table.enemies.forEach((enemy) => {
      enemy.stayDown = snareHolds(table, enemy) || enemy.stayDown;
      enemy.exhausted = Boolean(enemy.stayDown && enemy.exhausted);
      delete enemy.stayDown;
    });
  }

  /* 미끼와 바꿔치기: 회피한 적(정예 빼고)을 이어진 장소로. */
  function effectTestedMoves(table, seat, item) {
    const enemy = testedEnemy(table);
    const from = enemy && !isElite(enemy) && placeOf(table, enemy.at);
    const options = (from ? neighbors(table, from) : []).map((place) => ({
      text: '「' + nameOf(place.code) + '」(으)로',
      tile: { place: place.uid },
      effects: [{ op: 'enemyMoveAt', uid: enemy.uid, place: place.uid }],
    }));
    if (enemy) {
      askOne(table, seat, item, options, '적을 옮길 수 없어요(정예이거나 이어진 장소가 없어요).');
    }
  }

  function effectEnemyMoveAt(table, seat, item, effect) {
    const enemy = table.enemies.find((one) => one.uid === effect.uid);
    if (enemy) {
      enemy.at = effect.place;
      enemy.engaged = '';
      log(table, '「' + nameOf(enemy.code) + '」을(를) 「' + nameOf(placeOf(table, effect.place).code) + '」(으)로 옮겼어요.');
    }
  }

  function effectDisengageAll(table, seat) {
    const mine = table.enemies.filter((enemy) => enemy.engaged === seat.id);
    mine.forEach((enemy) => (enemy.engaged = ''));
    if (mine.length) {
      log(table, seat.name + ': 적 ' + mine.length + '과(와)의 교전을 풀었어요.');
    }
  }

  /* 도피 · 죽음 모면(적이 없는 곳만) · 행렬을 따라서: 공개된 장소를 골라 옮긴다. */
  function effectMovePick(table, seat, item, effect) {
    const clear = (place) => !effect.empty || !table.enemies.some((enemy) => enemy.at === place.uid);
    const places = table.places.filter((place) => place.revealed && place.uid !== seat.at && clear(place));
    const options = places.map((place) => ({
      text: '「' + nameOf(place.code) + '」(으)로',
      tile: { place: place.uid },
      effects: [{ op: 'moveTo', uid: place.uid }],
    }));
    askOne(table, seat, item, options, '옮겨 갈 공개된 장소가 없어요.');
  }

  function effectMoveTo(table, seat, item, effect) {
    walkSeat(table, seat, effect.uid);
  }

  /* 다이너마이트 폭발: 고른 장소의 적과 조사자 모두에게 피해. */
  function effectBlast(table, seat, item, effect) {
    const options = herePlaces(table, seat, '이어진 곳까지').map((place) => ({
      text: '「' + nameOf(place.code) + '」',
      tile: { place: place.uid },
      effects: [{ op: 'blastAt', uid: place.uid, count: effect.count }],
    }));
    askOne(table, seat, item, options, '고를 장소가 없어요.');
  }

  function effectBlastAt(table, seat, item, effect) {
    table.enemies.filter((enemy) => enemy.at === effect.uid).forEach((enemy) => hurtEnemy(table, seat, enemy, effect.count));
    standingSeats(table)
      .filter((other) => other.at === effect.uid)
      .forEach((other) => {
        other.damage += effect.count;
        log(table, other.name + ': 「' + nameOf(item.code) + '」 — 피해 ' + effect.count + '.');
      });
  }

  /* ── 공격 막기 · 받은 피해 줄이기 ── */
  /* 줄행랑(라운드) · 내분(단계): 그때까지 (정예가 아닌) 적은 이 조사자를 공격하지 못한다. */
  function effectNoAttacks(table, seat, item, effect) {
    seat.noAttacks = { until: effect.until, notElite: effect.notElite, code: item.code };
    log(
      table,
      seat.name +
        ': 「' +
        nameOf(item.code) +
        '」 — 이번 ' +
        effect.until +
        ' 동안 ' +
        (effect.notElite ? '정예가 아닌 ' : '') +
        '적의 공격을 받지 않아요.',
    );
  }

  function attackBarred(table, enemy, seat) {
    return Boolean(seat && seat.noAttacks && !(seat.noAttacks.notElite && isElite(enemy))) || foeCalmed(table, enemy, seat);
  }

  /* 「난 더한 것도 이겨냈어」 · 끝내주는 운 · 인내: 방금 받은 공격의 피해 · 공포를 n까지 무른다. 넘치면 어떻게 나눌지 고른다. */
  function effectSoften(table, seat, item, effect) {
    const attack = table.lastAttack;
    if (!attack || attack.cancelled || attack.seat !== seat.id) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 방금 받은 적의 공격이 없어요. 줄일 피해 · 공포를 − 로 고쳐 주세요.');
      return;
    }
    const splits = Array.from({ length: attack.damage + 1 }, (none, damage) => [
      damage,
      Math.min(attack.horror, Math.min(effect.max, attack.damage + attack.horror) - damage),
    ]).filter(([damage, horror]) => horror >= 0 && damage + horror === Math.min(effect.max, attack.damage + attack.horror));
    const options = splits.map(([damage, horror]) => ({
      text: '피해 ' + damage + ' · 공포 ' + horror + ' 취소',
      effects: [{ op: 'softenBy', damage, horror, gain: effect.gain }],
    }));
    askOne(table, seat, item, options, '줄일 피해 · 공포가 없어요.');
  }

  function effectSoftenBy(table, seat, item, effect) {
    seat.damage = Math.max(0, seat.damage - effect.damage);
    seat.horror = Math.max(0, seat.horror - effect.horror);
    if (table.lastAttack) {
      table.lastAttack.cancelled = true;
    }
    const total = effect.damage + effect.horror;
    seat.resources += effect.gain ? total : 0;
    autoLog(
      table,
      seat.name +
        ': 「' +
        nameOf(item.code) +
        '」 — 피해 ' +
        effect.damage +
        ' · 공포 ' +
        effect.horror +
        ' 취소' +
        (effect.gain ? ', 자원 ' + total : '') +
        '.',
    );
  }

  /* ── 라운드 · 다음 판정 보정 ── */
  /* 투쟁 혹은 도피(공포만큼) · 이를 악물고서: 라운드 끝까지 붙는 능력치. 단계 보정(phaseMods)과 같은 자리에서 센다(phaseMod). */
  function effectRoundBoost(table, seat, item, effect) {
    const by = effect.from === '지식' ? seatStat(seat, 'intellect') : effect.from ? seat[SEAT_AMOUNTS[effect.from]] || 0 : effect.by;
    seat.roundMods = Object.assign({}, seat.roundMods);
    effect.skills.forEach((skill) => (seat.roundMods[skill] = (seat.roundMods[skill] || 0) + by));
    log(
      table,
      seat.name +
        ': 「' +
        nameOf(item.code) +
        '」 — 라운드 끝까지 ' +
        effect.skills.map((skill) => MKH.text.ICONS[skill]).join(' · ') +
        ' ' +
        (by < 0 ? by : '+' + by) +
        '.',
    );
  }

  function effectNextTest(table, seat, item, effect) {
    const field = effect.round ? 'nextTestRound' : 'nextTest';
    seat[field] = (seat[field] || 0) + effect.by;
    log(
      table,
      seat.name + ': 「' + nameOf(item.code) + '」 — 이번 ' + (effect.round ? '라운드' : '단계') + '의 다음 판정에 ' + signedOf(effect.by) + '.',
    );
  }

  function takeNextTest(table, seat) {
    const by = (seat.nextTest || 0) + (seat.nextTestRound || 0);
    if (by) {
      table.test.mod += by;
      log(table, seat.name + ': 걸어 둔 보정 ' + signedOf(by) + '을(를) 이 판정에 더했어요.');
      delete seat.nextTest;
      delete seat.nextTestRound;
    }
  }

  /* 그 때(「단계」 · 「라운드」)가 끝나면 걸어 둔 것을 지운다. */
  function clearTimedEffects(table, until) {
    if (until === '라운드') {
      clearRoundEffects(table);
    } else {
      clearMarks(table, until);
      delete table.holdAgenda;
    }
    seatList(table).forEach((seat) => {
      delete seat.nextTest;
      if (until === '라운드') {
        delete seat.roundMods;
        delete seat.nextTestRound;
        dropBans(seat, '라운드');
      }
      if (seat.noAttacks && (seat.noAttacks.until === until || until === '라운드')) {
        delete seat.noAttacks;
      }
    });
  }

  function effectHarder(table, seat, item, effect) {
    if (table.test) {
      table.test.difficulty += effect.by * (effect.perSeat ? table.order.length : 1);
    }
  }

  /* 짜고 치는 도박: 방금 뽑은 토큰의 − 를 + 로. */
  function effectFlipMinus(table, seat, item) {
    const values = (table.test ? table.drawn : []).map((token) => tokenValue(table, token).value).filter((value) => value < 0);
    if (!values.length) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 뽑은 토큰에 − 보정이 없어요.');
      return;
    }
    const worst = Math.min(...values);
    table.test.mod -= 2 * worst;
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — ' + worst + ' 을(를) +' + -worst + ' 로 바꿨어요(보정 +' + -2 * worst + ').');
  }

  /* ── 이 카드의 자리 ── */
  /* 용감무쌍: 판정에 올린 이 기술을 자산으로 플레이 영역에. */
  function effectCommittedToPlay(table, seat, item) {
    const at = seat.discard.lastIndexOf(item.code);
    if (at >= 0) {
      seat.discard.splice(at, 1);
      putInPlay(table, seat, playItem(table, item.code));
      log(table, seat.name + ': 「' + nameOf(item.code) + '」을(를) 플레이 영역에 놓았어요.');
    }
  }

  /* 뒤통수치기(3레벨) 등 「차례 끝에 손으로 되돌린다」. */
  function effectBackAtTurnEnd(table, seat, item) {
    seat.handBack = (seat.handBack || []).concat(item.code);
    log(table, seat.name + ': 「' + nameOf(item.code) + '」은(는) 차례가 끝나면 손으로 돌아와요.');
  }

  function returnHandBack(table, seat) {
    (seat.handBack || []).forEach((code) => {
      const at = seat.discard.lastIndexOf(code);
      if (at >= 0) {
        seat.hand.push(...seat.discard.splice(at, 1));
        autoLog(table, seat.name + ': 「' + nameOf(code) + '」이(가) 손으로 돌아왔어요.');
      }
    });
    delete seat.handBack;
  }

  /* 방금 낸 사건은 버린 더미 맨 위에 있다 — 「이 카드 게임에서 빼기 · 승점 더미로」가 찾는 자리. */
  function playedSpot(seat, item) {
    /* 12-22 별들이 정렬하다(뽑자마자 「게임에서 뺀다」): 아직 손에 든 카드. */
    if (item.fromHand && seat && seat.hand.includes(item.code)) {
      return { kind: 'held', seat, index: seat.hand.lastIndexOf(item.code) };
    }
    const index = seat ? seat.discard.lastIndexOf(item.code) : -1;
    return index >= 0 ? { kind: 'played', seat, index } : null;
  }

  /* 「난 여기서 나가겠어!」: 카드를 내는 데 행동을 이미 썼으니 후퇴는 행동을 더 쓰지 않는다. */
  function effectResign(table, seat) {
    const actions = seat.actions;
    resignSeat(table, seat);
    seat.actions = actions;
  }

  /* 「차이 n 이상이면 <일>」 — 「성공하면 」 뒤에서(판정 차이는 laterEffects 가 item.margin 에). */
  function effectIfMargin(table, seat, item, effect) {
    if ((item.margin || 0) >= effect.at) {
      runEffects(table, seat, item, effect.effects);
    }
  }

  /* ── 조건 따라 붙는 능력치(구문 「조건 능력치: 손 카드 이상 5 = 지식 +1」) ──
     셈은 카드 주인 기준. handOut = 판정에 올려 손에서 빠질 카드 수. */
  const SEAT_COUNTS = {
    '손 카드': (seat, item, handOut) => seat.hand.length - handOut,
    단서: (seat) => seat.clues || 0,
    자원: (seat) => seat.resources || 0,
    '이 카드 파멸': (seat, item) => item.doom || 0,
    '이 카드 공포': (seat, item) => item.horror || 0,
  };

  function condTimes(cond, value) {
    if (cond.kind === 'at') {
      return (cond.more ? value >= cond.value : value <= cond.value) ? 1 : 0;
    }
    const times = Math.floor(value / cond.unit);
    return cond.max ? Math.min(cond.max, times) : times;
  }

  /* 리타 챈들러: 주인과 같은 장소의 조사자 모두에게 붙는 능력치(판정 때만 더한다). */
  function auraBonus(table, seat, skill) {
    return Object.values(table.seats)
      .filter((owner) => owner.at && owner.at === seat.at)
      .flatMap((owner) => owner.play.flatMap((item) => MKH.auto.auraStats(item.code)))
      .filter((line) => line.stat === skill)
      .reduce((sum, line) => sum + line.by, 0);
  }

  /* 반구형 지도 · 다코타 거로펄로: 탁자를 봐야 셀 수 있는 조건(이어진 장소 · 내 장소의 그 특성 적) — 리타 챈들러처럼 판정 때 더한다. */
  const PLACE_COUNTS = [
    [
      /^이어진 장소$/,
      (table, seat) => {
        const here = placeOf(table, seat.at);
        return here ? neighbors(table, here).length : 0;
      },
    ],
    [
      /^내 장소 특성 적 (\S+)$/,
      (table, seat, found) => table.enemies.filter((enemy) => seat.at && enemy.at === seat.at && traitsFit(enemy.code, found[1].split('|'))).length,
    ],
  ];

  function placeStatBonus(table, seat, skill) {
    return seat.play
      .flatMap((item) => MKH.auto.condStats(item.code))
      .filter((line) => line.cond && line.stats.includes(skill))
      .reduce((sum, line) => {
        const [pattern, count] = PLACE_COUNTS.find(([one]) => one.test(line.cond.count)) || [];
        return sum + (pattern ? line.by * condTimes(line.cond, count(table, seat, line.cond.count.match(pattern))) : 0);
      }, 0);
  }

  function condStatBonus(seat, key, testKind, handOut) {
    return [{ code: seat.code }].concat(seat.play, seat.threat || []).reduce(
      (total, item) =>
        total +
        MKH.auto
          .condStats(item.code)
          .filter((line) => line.stats.includes(key) && (!line.during || line.during === testKind) && line.cond && SEAT_COUNTS[line.cond.count])
          .reduce((sum, line) => sum + line.by * condTimes(line.cond, SEAT_COUNTS[line.cond.count](seat, item, handOut)), 0),
      0,
    );
  }

