  /* ── 조각 079999_zzzzzzzzmarks.js — 적이 아닌 표적(은폐 카드 · 공격할 수 있는 장소)과 그 묶음의 나머지 규칙(동상 · 신기루의 대가 · 봉인 · 공허) ── */
  /* 12-23 망령 「손으로 남은거 못해본 것 다 해봐」: 은폐 카드는 그 장소의 장막값으로 전투 · 회피(성공하면 피해 대신 드러내기)하거나 조사해 성공하면 단서 대신 드러낸다 —
     전에는 능력 판정을 열고 난이도를 손으로 맞춘 뒤 장소 창에서 드러냈다. 표적의 uid 는 「은폐:<장소>( :줄,칸)」 · 「탑:<장소>」이고, 판정의 대상(test.target)으로 적 대신 들어간다. */
  const AIM_MINI = '은폐';
  const AIM_PLACE = '탑';
  const AIM_EXPOSE = 'expose';
  const AIM_KINDS = { [AIM_MINI]: ['fight', 'evade'], [AIM_PLACE]: ['fight'] };

  function aimOf(table, uid) {
    const [kind, placeUid, cell] = String(uid || '').split(':');
    const place = AIM_KINDS[kind] ? placeOf(table, placeUid) : null;
    return place ? { uid, kind, place, cell: cell ? cell.split(',').map(Number) : null } : null;
  }

  /* 그 장소에서 드러낼 수 있는 곳: 보통은 하나(''), 그림자 속 장소면 둘레의 칸마다. */
  function exposeSpots(table, place) {
    const hidden = minisAt(table, place.uid).filter((mini) => !mini.open);
    return Array.from(new Set(hidden.map((mini) => (mini.cell ? mini.cell.join() : ''))));
  }

  function cellSide(place, cell) {
    const [row, col] = cell.split(',').map(Number);
    return Object.keys(CELL_SIDES).find((side) => sameCell(cellBeside(place, side), [row, col])) || '';
  }

  function markable(table, place) {
    const opens = currentThreadCodes(table).some((code) => MKH.auto.hasCardRule(code, '표적 장소 공격'));
    return opens && place.revealed && !place.fallen && MKH.auto.hasCardRule(place.code, '표적 장소');
  }

  function markHealth(table, place) {
    return clueCount(table, MKH.data.card(place.code) || {});
  }

  /* 그 조사자가 지금 장소에서 전투 · 회피할 수 있는 적 아닌 것들: [{ uid, kind, code, name, acts }]. */
  function aimsAt(table, seat) {
    const place = seat && placeOf(table, seat.at);
    if (!place) {
      return [];
    }
    const minis = exposeSpots(table, place).map((cell) => ({
      uid: [AIM_MINI, place.uid].concat(cell ? cell : []).join(':'),
      name: '은폐 카드' + (cell ? ' (' + cellSide(place, cell) + ')' : ''),
      code: '',
    }));
    const marks = markable(table, place) ? [{ uid: AIM_PLACE + ':' + place.uid, name: placeWord(place), code: place.code }] : [];
    return minis.concat(marks).map((aim) => Object.assign({ acts: AIM_KINDS[aim.uid.split(':')[0]] }, aim));
  }

  function aimTargets(table, seat, act) {
    return aimsAt(table, seat)
      .filter((aim) => aim.acts.includes(act))
      .map((aim) => aim.uid);
  }

  /* 난이도 = 그 장소의 장막값(대시장은 은폐 카드의 전투 · 회피에 +2). */
  function aimDifficulty(table, aim, seat) {
    const hard = aim.kind === AIM_MINI && MKH.auto.hasCardRule(aim.place.code, '은폐 전투 회피 난이도 2');
    return testDifficulty(table, 'investigate', aim.place.uid, seat) + (hard ? 2 : 0);
  }

  /* 판정의 결과를 표적에 넣는다. 표적의 판정이 아니면 false — 적 · 장소의 보통 길로. */
  function aimOutcome(table, test, seat, outcome, amount) {
    if (outcome.startsWith(AIM_EXPOSE)) {
      const [, cell] = outcome.split(':');
      exposeMini(table, test.target, seat, cell ? cell.split(',').map(Number) : null);
      return true;
    }
    const aim = ['hit', 'evade'].includes(outcome) && aimOf(table, test.target);
    if (!aim) {
      return false;
    }
    if (aim.kind === AIM_MINI) {
      exposeMini(table, aim.place.uid, seat, aim.cell);
    } else {
      hurtMark(table, seat, aim.place, amount);
    }
    return true;
  }

  /* 공격할 수 있는 장소(안개 수정탑)에 피해: 준비된 채 지키는 적이 있으면 못 준다. 봉인 A 를 풀었으면 1 더. */
  function hurtMark(table, seat, place, count) {
    const guard = table.enemies.find((enemy) => enemy.at === place.uid && !enemy.exhausted && MKH.auto.hasCardRule(enemy.code, '표적 장소 지키기'));
    if (guard) {
      log(table, '알림 — 「' + nameOf(guard.code) + '」이(가) 준비된 채 있어 「' + placeWord(place) + '」은(는) 피해를 받지 않아요.');
      return;
    }
    const more = (table.memos || []).some((memo) => memo === '봉인 A 를 풀었다') ? 1 : 0;
    const health = markHealth(table, place);
    place.hurt = Math.min(health, (place.hurt || 0) + count + more);
    log(
      table,
      seat.name +
        ': 「' +
        placeWord(place) +
        '」에 피해 ' +
        (count + more) +
        (more ? '(봉인 A 의 힘 +1)' : '') +
        ' — ' +
        place.hurt +
        '/' +
        health +
        '.',
    );
    if (place.hurt >= health) {
      place.fallen = true;
      autoLog(table, '「' + placeWord(place) + '」이(가) 무너졌어요(판에는 그대로 남아요).');
    }
  }

  /* 단서를 발견한 뒤 「그 단서를 써서 그만큼 피해」. */
  function effectCluesToMark(table, seat) {
    const event = eventOf(table);
    const place = placeOf(table, event.place);
    const count = Math.min(event.count || 0, seat.clues);
    if (place && count && markable(table, place)) {
      seat.clues -= count;
      hurtMark(table, seat, place, count);
    }
  }

  /* ── 은폐 카드의 미끼 ── */
  function effectDropOpenDecoy(table, seat) {
    const mini = (table.minis || []).find((one) => one.open && miniFace(table, one) === '미끼');
    if (mini) {
      table.minis = table.minis.filter((one) => one !== mini);
      log(table, seat.name + ': 드러난 미끼 하나를 게임에서 뺐어요.');
    }
  }

  function effectCoverDecoy(table, seat) {
    const { place } = eventOf(table);
    const at = placeOf(table, place) ? place : seat.at;
    if (at) {
      table.minis = (table.minis || []).concat({ id: nextUid(table), uid: '', at, seen: '미끼' });
      log(table, seat.name + ': 드러난 미끼를 취소하고 「' + placeWord(placeOf(table, at)) + '」에 도로 덮어 뒀어요.');
    }
  }

  /* ── 피해가 다른 데로 가는 적: 의태하는 대적자(그만큼 공허를 버림) · 데시데리오(같은 장소의 다른 결사단 적의 피해를 대신) ── */
  function hurtElsewhere(table, enemy, given) {
    if (!autoOn(table)) {
      return false;
    }
    if (snareEats(table, enemy)) {
      return true;
    }
    if (MKH.auto.hasCardRule(enemy.code, '피해 대신 공허 버리기')) {
      const seat = table.seats[(table.test || {}).seat] || table.seats[table.active] || table.seats[table.order[0]];
      const left = Math.min(given, (table.hollows || []).length);
      if (left) {
        pushDecide(table, seat, { code: enemy.code, uid: enemy.uid }, { pick: { from: 'hollows', gone: '버림' }, left });
      }
      autoLog(table, '「' + nameOf(enemy.code) + '」 — 피해 대신 공허 ' + left + '장을 골라 버려요.');
      return true;
    }
    const guard = table.enemies.find(
      (one) => one !== enemy && !one.shadow && one.at && one.at === enemy.at && MKH.auto.hasCardRule(one.code, '다른 결사단 피해 대신'),
    );
    if (!guard || !hasTraitCode(enemy.code, 'Coterie')) {
      return false;
    }
    autoLog(table, '「' + nameOf(guard.code) + '」이(가) 「' + nameOf(enemy.code) + '」의 피해 ' + given + '을(를) 대신 받아요.');
    guard.damage += given;
    const item = { code: guard.code, uid: guard.uid };
    runEffects(table, null, item, [{ op: 'foeShift', twice: false }]);
    defeatIfDead(table, guard);
    return true;
  }

  /* 실체 은폐(09733): 따로 둔 내 공허와 같은 카드를 손 · 플레이 영역에서 모두 버리고, 공허마다 피해 1 · 공포 1. */
  function hollowTwins(table, seat) {
    const mine = Array.from(new Set((table.hollows || []).filter((one) => one.owner === seat.id).map((one) => one.code)));
    return mine.filter((code) => seat.hand.includes(code) || seat.play.some((item) => item.code === code));
  }

  function effectHollowTwinsOut(table, seat) {
    const twins = hollowTwins(table, seat);
    const count = (table.hollows || []).filter((one) => one.owner === seat.id && twins.includes(one.code)).length;
    twins.forEach((code) => {
      while (seat.hand.includes(code)) {
        seat.discard.push(pickFromHand(table, seat, code));
      }
      seat.play.filter((item) => item.code === code).forEach((item) => leaveZone(table, seat, 'play', item.uid, false));
    });
    seat.damage += count;
    seat.horror += count;
    log(
      table,
      seat.name +
        ': 공허와 같은 ' +
        twins.map((code) => '「' + nameOf(code) + '」').join(' · ') +
        '을(를) 버리고 피해 ' +
        count +
        ' · 공포 ' +
        count +
        '을(를) 받았어요.',
    );
  }

  /* ── 동상 · 빙의(08646 · 08647): 위협 영역의 그 카드는 나에게 놓인 피해(공포) 1처럼 치유할 수 있고, 치유하면 버린다. ── */
  const FROST_RULES = { damage: '피해처럼 치유', horror: '공포처럼 치유' };

  function frostKind(code) {
    return WOUND_KINDS.find((kind) => MKH.auto.hasCardRule(code, FROST_RULES[kind]));
  }

  function frostWounds(one) {
    return one.threat
      .filter((item) => frostKind(item.code))
      .map((item) => {
        delete item.tokens;
        item[frostKind(item.code)] = item[frostKind(item.code)] === undefined ? 1 : item[frostKind(item.code)];
        return { id: item.uid, holder: item, owner: one.id, code: item.code, seat: false };
      });
  }

  function frostTargets(one, kinds) {
    return frostWounds(one).flatMap((spot) =>
      kinds
        .filter((kind) => spot.holder[kind])
        .map((kind) => ({ id: one.id + ':' + kind + ':' + spot.id, plain: '「' + nameOf(spot.code) + '」 (' + one.name + ') 치유해 버리기' })),
    );
  }

  /* 「피해 -1」 꼴의 치유: 동상이 있으면 나누기 창에서 무엇을 치유할지 고른다. */
  function gainWound(table, seat, item, kind, by) {
    if (by < 0 && seat[kind] && healBarred(table, seat, kind)) {
      return;
    }
    if (by < 0 && frostWounds(seat).some((spot) => spot.holder[kind])) {
      effectHealSplit(table, seat, item, { kinds: [kind], scope: { who: '나만' }, one: false, each: [], count: -by });
      return;
    }
    const was = seat[kind];
    seat[kind] = Math.max(0, was + by);
    tellWound(table, seat, item, kind, seat[kind] - was);
    directWound(table, seat, item, kind, seat[kind] - was);
  }

  /* 12-23 22:17 망령 「내상 약점이 … 신화단계 시점에 피해를 줌」: 방 기록을 보니 그 피해는 「파수꾼 언덕 정상」의 강제였는데 줄에 「강제」만 적혀 누구 때문인지 알 수 없었다 —
     카드 때문에 받은 피해 · 공포는 몇을, 무엇 때문인지 적는다. */
  function tellWound(table, seat, item, kind, got) {
    if (got > 0 && item && item.code) {
      autoLog(
        table,
        seat.name + ': ' + (kind === 'damage' ? '피해 ' : '공포 ') + got + '을(를) 받았어요 — 「' + nameOf(item.code) + '」 때문이에요.',
      );
    }
  }

  function frostSweep(table) {
    seatList(table).forEach((seat) => {
      seat.threat
        .filter((item) => frostKind(item.code) && item[frostKind(item.code)] === 0)
        .forEach((item) => {
          leaveZone(table, seat, 'threat', item.uid, false);
          autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」 — 치유해서 버렸어요.');
        });
    });
  }

  /* ── 신기루를 뒤집을 때의 대가 ── */
  /* 대학 회관(08559): 낸 단서 하나마다 덱 위 3장을 버리고, 버린 테켈리리는 뽑고 다른 약점은 덱에 도로 섞는다. */
  function mirageToll(table, place, had) {
    if (!autoOn(table) || !MKH.auto.hasCardRule(place.code, '신기루 단서마다 덱 위 3장')) {
      return;
    }
    seatList(table)
      .filter((seat) => had.get(seat.id) > seat.clues)
      .forEach((seat) => {
        const before = seat.discard.length;
        discardDeckTop(table, seat, 3 * (had.get(seat.id) - seat.clues));
        const weak = seat.discard.slice(before).filter(isWeakness);
        weak.forEach((code) => seat.discard.splice(seat.discard.lastIndexOf(code), 1));
        const back = weak.filter((code) => !isTekeli(code));
        if (back.length) {
          seat.deck.push(...back);
          seat.deck = shuffle(seat.deck);
          autoLog(table, seat.name + ': 버린 약점 ' + back.map((code) => '「' + nameOf(code) + '」').join(' · ') + '을(를) 덱에 도로 섞었어요.');
        }
        weak.filter(isTekeli).forEach((code) => {
          seat.deck.unshift(code);
          drawCard(table, seat);
        });
      });
  }

  const mistsOn = (place) => (place.attach || []).filter((entry) => MKH.auto.hasCardRule(entry.code || entry, '신기루 대가 더')).length;

  /* 덧없는 안개(08585)가 붙었으면 카드마다 단서 2를 더 내거나 저마다 피해 2 — 물었으면 true(고른 뒤 how 를 들고 다시 온다). */
  function askMist(table, place, seat, cost, pool, how) {
    const mists = autoOn(table) ? mistsOn(place) : 0;
    if (!mists || how) {
      return false;
    }
    const options = Array.from({ length: mists + 1 }, (none, paid) => paid)
      .filter((paid) => pool >= cost + 2 * paid)
      .map((paid) => {
        const words = [paid ? '단서 ' + 2 * paid + '개를 더 모아 내기' : '', mists - paid ? '저마다 피해 ' + 2 * (mists - paid) : ''].filter(Boolean);
        return {
          text: words.join(' · '),
          manual: false,
          effects: [{ op: 'mirageGo', place: place.uid, how: { clues: 2 * paid, damage: 2 * (mists - paid) } }],
        };
      });
    const mist = place.attach.map((entry) => entry.code || entry).find((code) => MKH.auto.hasCardRule(code, '신기루 대가 더'));
    askOne(table, seat, { code: mist }, options, '');
    return true;
  }

  function mistHurts(table, place, how) {
    if (how && how.damage) {
      standingSeats(table)
        .filter((one) => one.at === place.uid)
        .forEach((one) => (one.damage += how.damage));
      autoLog(table, '덧없는 안개 — 「' + placeWord(place) + '」의 조사자마다 피해 ' + how.damage + '.');
    }
  }

  /* 신기루가 다 걷힌 장소의 안개는 버린다. */
  function mistSweep(table) {
    table.places.filter(mistsOn).forEach((place) => {
      const mirage = MKH.auto.mirage(place.code);
      if (mirage && mirageShown(table, mirage) >= mirage.codes.length) {
        place.attach
          .map((entry, index) => ({ code: entry.code || entry, index }))
          .filter((entry) => MKH.auto.hasCardRule(entry.code, '신기루 대가 더'))
          .reverse()
          .forEach((entry) => moveAttached(table, place, entry.index, 'discard'));
      }
    });
  }

  /* ── 활성 봉인(광기의 산맥): 가진 조사자들이 같은 장소에서 둘 이상이면 끝 ── */
  const SEAL_KEYS = { seal_a: 'A', seal_b: 'B', seal_c: 'C', seal_d: 'D', seal_e: 'E' };

  function awakeSeals(table, seat) {
    return (seat.keys || []).filter((key) => SEAL_KEYS[key] && (table.memos || []).includes('봉인 ' + SEAL_KEYS[key] + ' 활성'));
  }

  function sealBlast(table) {
    if (table.resolution || !autoOn(table) || !currentThreadCodes(table).some((code) => MKH.auto.hasCardRule(code, '활성 봉인이 만나면 결말 R3'))) {
      return;
    }
    const meets = table.places.some(
      (place) =>
        standingSeats(table)
          .filter((seat) => seat.at === place.uid)
          .flatMap((seat) => awakeSeals(table, seat)).length >= 2,
    );
    if (meets) {
      table.resolution = '결말 R3';
      autoLog(table, '활성화된 봉인 둘이 한자리에서 만났어요 — 결말 R3. 시나리오를 끝내 주세요.');
    }
  }

  /* ── 감염 토큰 취소(시바니 마헤스와란 06080) ── */
  function askInfestCancel(table, token, drawn) {
    const keeper = ['skull', 'cultist'].includes(token) && autoOn(table) ? standingSeats(table).find((seat) => infestGuard(seat)) : null;
    if (!keeper) {
      return false;
    }
    const item = infestGuard(keeper);
    pushDecide(table, keeper, item, {
      options: [
        { text: '이 카드를 게임에서 빼고 감염 토큰을 취소', manual: false, effects: [{ op: 'infestCancel', drawn }] },
        { text: '그대로 — 감염 토큰대로', manual: false, effects: [{ op: 'infestGo', token }] },
      ],
      left: 1,
    });
    return true;
  }

  function infestGuard(seat) {
    return seat.play.find((item) => MKH.auto.hasCardRule(item.code, '감염 토큰 취소'));
  }

  function effectInfestCancel(table, seat, item, effect) {
    const { aside, bag } = table.infest;
    const index = aside.lastIndexOf(effect.drawn);
    bag.push(...(index >= 0 ? aside.splice(index, 1) : []));
    leaveZone(table, seat, 'play', item.uid, false);
    seat.discard.splice(seat.discard.lastIndexOf(item.code), 1);
    seat.removed = (seat.removed || []).concat(item.code);
    log(table, seat.name + ': 「' + nameOf(item.code) + '」을(를) 게임에서 빼고 감염 토큰을 취소했어요(주머니로 되돌림).');
  }

  /* ── 판을 새로 깔 때 따로 뒀다 돌아오는 적(어둠의 나이트곤트 06150) ── */
  function keepAway(table, enemy) {
    const kept = autoOn(table) && MKH.auto.hasCardRule(enemy.code, '판 새로 깔면 돌아옴');
    if (kept) {
      table.returning = (table.returning || []).concat(Object.assign(enemy, { at: '', engaged: '' }));
    }
    return kept;
  }

  function returnSweep(table) {
    const city = table.places.filter((place) => hasTrait(place, 'City'));
    if (!(table.returning || []).length || !city.length) {
      return;
    }
    const back = table.returning;
    delete table.returning;
    back.forEach((enemy) => {
      table.enemies.push(enemy);
      if (city.length === 1) {
        enemy.at = city[0].uid;
        autoLog(table, '「' + nameOf(enemy.code) + '」이(가) 토큰을 그대로 든 채 「' + placeWord(city[0]) + '」에 다시 나왔어요.');
      } else {
        askSpawn(table, enemy, city, '아무 [도시] 장소');
      }
    });
  }

  /* ── 「제 값을 하다」(07259)가 붙은 오세이로스 마시: 사냥꾼으로 움직인 곳에 조사자가 없으면 라운드에 한 번 더, 그 단계에는 공격하지 않는다 ── */
  function huntAgain(table, enemy, place, goals) {
    const spurred = (enemy.attached || []).some((card) => MKH.auto.hasCardRule(card.code, '사냥꾼 한 번 더'));
    if (!spurred || enemy.huntedOn === table.round || standingSeats(table).some((seat) => seat.at === place.uid)) {
      return;
    }
    enemy.huntedOn = table.round;
    enemy.restPhase = table.round + ':' + table.phase;
    autoLog(table, '「' + nameOf(enemy.code) + '」 — 교전하지 않아 사냥꾼으로 한 번 더 움직여요(이 단계에는 공격하지 않아요).');
    hunterMoves(table, enemy, goals);
  }

  function huntedOut(table, enemy) {
    return enemy.restPhase === table.round + ':' + table.phase;
  }

  function aimSweep(before, after) {
    frostSweep(after);
    mistSweep(after);
    returnSweep(after);
    sealBlast(after);
  }

  /* 공허 키메라(09626): 미끼마다 따로 둔 네 모습 가운데 하나 — 은폐 카드는 뒷면이라 어느 미끼인지는 무작위. */
  function stepAsideFoeAny(table, step) {
    const code = shuffle(step.codes.filter((one) => table.aside.includes(one)))[0];
    const place = boardPlaceOf(table, step.places);
    if (!code || !place) {
      return;
    }
    takeAside(table, code);
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: false, at: place.uid, engaged: '' };
    table.enemies.push(enemy);
    log(
      table,
      '따로 둔 「' + nameOf(code) + '」(' + ((MKH.data.card(code) || {}).subname || '') + ')이(가) 「' + placeWord(place) + '」에 나왔어요.',
    );
    engageIfAlone(table, enemy, null);
  }

  /* 종복(09539): 라운드마다 처음 뽑은 한 장은 급증. */
  function firstCopySurges(table, code) {
    if (!MKH.auto.hasCardRule(code, '라운드 첫 장 급증')) {
      return false;
    }
    const seen = (table.firstCopy || {})[code] === table.round;
    table.firstCopy = Object.assign({}, table.firstCopy, { [code]: table.round });
    return !seen;
  }

  Object.assign(SETUP_STEPS, { asideFoeAny: stepAsideFoeAny });

  Object.assign(CARD_EFFECTS, {
    selfPhase: (table, seat, item) => {
      const held = table.target;
      table.target = item.uid;
      CARD_EFFECTS.pickedPhase(table, seat || table.seats[table.order[0]], item, { op: 'pickedPhase' });
      table.target = held;
    },
    /* 행동 없이 이 적에게서 회피 시도(종복 — 신속). */
    evadeSelf: (table, seat, item) => startTest(table, seat, 'evade', item.uid, true),
    cluesToMark: effectCluesToMark,
    dropOpenDecoy: effectDropOpenDecoy,
    coverDecoy: effectCoverDecoy,
    hollowTwinsOut: effectHollowTwinsOut,
    infestCancel: effectInfestCancel,
    infestGo: (table, seat, item, effect) => infestDoes(table, seat, effect.token),
    mirageGo: (table, seat, item, effect) => mirageFlip(table, placeOf(table, effect.place), seat, effect.how),
  });
  Object.assign(IF_CHECKS, {
    marksDown: (table) => {
      const marks = table.places.filter((place) => MKH.auto.hasCardRule(place.code, '표적 장소'));
      return marks.length > 0 && marks.every((place) => place.fallen);
    },
    hollowTwin: (table, seat) => hollowTwins(table, seat).length > 0,
    openDecoy: (table) => (table.minis || []).some((mini) => mini.open && miniFace(table, mini) === '미끼'),
    stableKey: (table, seat) => myKeys(seat, KEY_STABLE).length > 0,
    sealAwake: (table) => standingSeats(table).some((seat) => awakeSeals(table, seat).length > 0),
  });
