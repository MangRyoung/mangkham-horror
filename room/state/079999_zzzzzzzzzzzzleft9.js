  /* ── 조각 079999_zzzzzzzzzzzzleft9.js — 글과 줄의 수를 맞대 찾은 빈 곳(01-02): 손 · 저편의 적 · 자산의 반격 · 렉스의 저주 · 저편 뒷면 · 정한 장소(구문 js/auto 01_effects_world_zzzzzzzmore8) ── */

  /* ── 판 밖의 적과 싸우기 ── 다른 차원에서 온 감시자(손) · 복수심에 불타는 암령(저편에 붙음): 교전한 것처럼 판에 세워 판정을 열고,
     성공하면 버리고(피해 · 회피 대신) 실패하면 그대로 교전한 채 남는다. */
  function effectOffBoardTest(table, seat, item, effect) {
    const code = effect.code || item.code;
    if (table.test) {
      log(table, '알림 — 지금 판정을 끝낸 뒤에 해 주세요.');
      return;
    }
    const acts = { fight: '전투', evade: '회피' };
    if (!seat.at || seat.actions < 1 || actBanned(table, seat, acts[effect.kind])) {
      log(table, '알림 — ' + seat.name + ': 「' + nameOf(code) + '」 — 지금은 ' + acts[effect.kind] + ' 행동을 할 수 없어요.');
      return;
    }
    if (effect.code) {
      const at = (item.attached || []).findIndex((entry) => entry.code === code);
      if (at < 0) {
        log(table, '알림 — 「' + nameOf(code) + '」이(가) 붙어 있지 않아요.');
        return;
      }
      item.attached.splice(at, 1);
    } else if (!takeHeld(seat, code)) {
      return;
    }
    const foe = { uid: nextUid(table), code, damage: 0, exhausted: false, at: seat.at, engaged: seat.id, owner: seat.id };
    table.enemies.push(foe);
    startTest(table, seat, effect.kind, foe.uid);
    Object.assign(table.test, { noOutcome: true, outcomeDone: true });
    const later = (op) => ({ seat: seat.id, code, uid: foe.uid, target: foe.uid, effects: [{ op, uid: foe.uid }] });
    table.test.successDo = (table.test.successDo || []).concat(later('offBoardGone'));
    table.test.failDo = (table.test.failDo || []).concat(later('offBoardStays'));
  }

  function takeHeld(seat, code) {
    const at = seat.hand.indexOf(code);
    if (at >= 0) {
      seat.hand.splice(at, 1);
    }
    return at >= 0;
  }

  /* 판에 없는 적의 공격(저편의 암령 · 손의 감시자) — 「어디에 있든 공격한다」. */
  function strikeOffBoard(table, seat, code) {
    enemyHits(table, { uid: '', code, damage: 0, exhausted: false, at: seat.at, engaged: seat.id, attached: [] }, seat);
  }

  function effectHandFoeStrike(table, seat, item) {
    if (seat.hand.includes(item.code)) {
      strikeOffBoard(table, seat, item.code);
    }
  }

  /* 이스의 열쇠: 내게 놓이는 공포 가운데 하나는 이 카드에. */
  function effectHorrorHere(table, seat, item) {
    const card = zoneItem(seat, 'play', item.uid);
    if (card && seat.horror > 0) {
      seat.horror -= 1;
      card.horror = (card.horror || 0) + 1;
      autoLog(table, seat.name + ': 공포 1을(를) 「' + nameOf(item.code) + '」에 놓았어요(지금 ' + card.horror + ').');
    }
  }

  /* 「적의 공격이 이 카드에 피해를 준 때」(경비견): 피해 나누기 창이 공격 묶음에서 옮긴 것만. 공격마다 한 번 — 「고른 적」은 그 공격한 적. */
  /* 조건은 한 일에 두 번 묻는다(runForced 의 forcedFits · runEffects) — 같은 일(table.event)의 둘째 물음에는 첫 답을 그대로 준다. */
  function bittenByFoe(table, seat, cond, item) {
    const event = eventOf(table);
    if ((event.bitten || {})[item.uid]) {
      return true;
    }
    const hit = seatList(table)
      .flatMap(hitsOf)
      .find(
        (one) =>
          one.enemy &&
          !(one.bitten || []).includes(item.uid) &&
          one.moved.some((part) => part.uid === item.uid && cond.kinds.includes(part.kind)) &&
          table.enemies.some((enemy) => enemy.uid === one.enemy),
      );
    if (!hit) {
      return false;
    }
    hit.bitten = (hit.bitten || []).concat(item.uid);
    event.bitten = Object.assign({}, event.bitten, { [item.uid]: true });
    table.target = hit.enemy;
    return true;
  }

  /* ── 견줘서 찾는 일: 피해가 줄었나 · 내 카드에 파멸이 놓였나 · 덱이 떨어졌나 ── */
  function quietEvents(before, after) {
    return seatList(after).flatMap((seat) => {
      const was = before.seats[seat.id];
      if (!was) {
        return [];
      }
      const base = { seat: seat.id, place: seat.at };
      const doomed = seat.play.some((item) => (item.doom || 0) > ((zoneItem(was, 'play', item.uid) || {}).doom || 0));
      return [seat.damage < was.damage && '피해 줄음', doomed && '내 카드 파멸', was.deck.length > 0 && !seat.deck.length && '덱 떨어짐']
        .filter(Boolean)
        .map((what) => Object.assign({ what }, base));
    });
  }

  /* 쓰러뜨린 피해도 「적에게 피해를 준 뒤」다 — 그 적은 이미 판에 없어 견줘서는 안 보인다(자초한 위험 · 피의 대가). 조사자 쪽 줄만 듣는다(slain). */
  function slayingBlows(before, events) {
    return events
      .filter((event) => event.what === '적 쓰러짐' && event.gone)
      .map((event) => {
        const was = before.enemies.find((enemy) => enemy.uid === event.gone);
        return { what: '적 피해', seat: event.seat, place: event.place, foe: event.foe, slain: true, count: event.hurt - ((was || {}).damage || 0) };
      })
      .filter((event) => event.count > 0);
  }

  /* ── 렉스의 저주 ── 「성공하게 됐을 때」: 「판정 끝내기」를 누른 그때 저절로 다시 뽑고(고급판은 하나 더), 실패로 바뀌었으면 덱에 섞는다.
     바뀐 결과를 보고 다시 끝내기를 누른다. 판정마다 한 번. */
  const REX_RULE = /^성공하면 토큰 (다시|하나 더)$/;

  function rexTurns(table) {
    const test = table.test;
    const seat = test && table.seats[test.seat];
    const result = test && testResult(table);
    if (!seat || !autoOn(table) || test.rexDone || !result.drawn || !result.success || !table.drawn.length) {
      return false;
    }
    const found = seat.threat.flatMap((item) => MKH.auto.cardRulesLike(item.code, REX_RULE).map((rule) => ({ item, more: rule[1] !== '다시' })))[0];
    if (!found) {
      return false;
    }
    test.rexDone = true;
    if (!found.more) {
      table.drawn.slice().forEach(() => takeDrawn(table, 0, false));
    }
    autoLog(
      table,
      seat.name + ': 「' + nameOf(found.item.code) + '」 — 성공하게 돼 토큰을 ' + (found.more ? '하나 더 공개했어요.' : '되돌리고 다시 뽑았어요.'),
    );
    drawToken(table);
    if (testResult(table).success) {
      log(table, '알림 — 그래도 성공이에요. 「판정 끝내기」를 한 번 더 눌러 주세요.');
    } else {
      runEffects(table, seat, found.item, MKH.auto.parseSteps('이 카드 덱에 섞기'));
      log(table, '알림 — 실패로 바뀌었어요. 결과를 보고 「판정 끝내기」를 한 번 더 눌러 주세요.');
    }
    return true;
  }

  /* ── 저편 ── 영혼이 넷이면 뒤집어 약점 아닌 영혼마다 토큰 하나. 떠나는 영혼은 영혼 덱 맨 밑으로. */
  const SPIRIT_DECK = '영혼 덱';
  const BEYOND_CODES = ['90052', '90052b'];

  function spiritsAttached(table) {
    return seatList(table)
      .flatMap((seat) => seat.play)
      .filter((item) => BEYOND_CODES.includes(item.code))
      .reduce((sum, item) => sum + (item.attached || []).length, 0);
  }

  function effectBeyondBack(table, seat, item) {
    const spirits = (item.attached || []).filter((entry) => !isWeakness(entry.code)).map((entry) => entry.code);
    autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」을(를) 뒤집어 영혼 ' + spirits.length + '장을 하나씩 처리해요(끝나면 다시 앞면).');
    spirits.forEach((code) => {
      const [token] = shuffle(table.bag.slice());
      log(table, '「' + nameOf(code) + '」 — 토큰 ' + tokenName(token) + '.');
      spiritFate(table, seat, item, code, token);
    });
  }

  function spiritFate(table, seat, item, code, token) {
    const off = { op: 'spiritOff', code };
    const steps = (text) => MKH.auto.parseSteps(text);
    const ask = (options) =>
      pushDecide(table, seat, item, {
        ask: '「' + nameOf(code) + '」 — 토큰 ' + tokenName(token) + '. 하나를 골라 주세요.',
        options: options.map((option) => Object.assign({ manual: false }, option)),
        left: 1,
      });
    if (token === 'elder_sign') {
      ask([
        { text: '공포 1 회복', effects: steps('공포 -1') },
        { text: '영혼 덱 맨 위 카드를 붙이기', effects: [{ op: 'sideAttach', name: SPIRIT_DECK, calm: true }] },
        { text: '안 함', effects: [] },
      ]);
    } else if (['cultist', 'elder_thing', 'tablet', 'curse'].includes(token)) {
      ask([
        { text: '이 영혼 버리기', tile: { card: code }, effects: [off] },
        { text: '직접 피해 1', effects: steps('직접 피해 1') },
      ]);
    } else {
      const extra = { auto_fail: '직접 피해 1; 직접 공포 1', skull: '공포 -1' }[token];
      runEffects(table, seat, item, [off].concat(extra ? steps(extra) : []));
    }
  }

  function effectSpiritOff(table, seat, item, effect) {
    const card = zoneItem(seat, 'play', item.uid) || item;
    const at = (card.attached || []).findIndex((entry) => entry.code === effect.code);
    if (at < 0) {
      return;
    }
    card.attached.splice(at, 1);
    seat.sideDecks = seat.sideDecks || {};
    seat.sideDecks[SPIRIT_DECK] = (seat.sideDecks[SPIRIT_DECK] || []).concat(effect.code);
    moveLog(table, seat.name + ': 「' + nameOf(effect.code) + '」을(를) 영혼 덱 맨 밑으로 버렸어요.', effect.code, { seat });
  }

  /* ── 미지의 부름 ── 정한 장소는 카드가 기억하고(item.aim), 이번 차례에 조사에 성공한 장소는 seat.turnSearched 에. */
  function effectAimPlace(table, seat, item) {
    const card = zoneItem(seat, 'threat', item.uid) || zoneItem(seat, 'play', item.uid);
    const place = placeOf(table, item.place);
    if (card && place) {
      card.aim = place.uid;
      log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 이번 차례에 조사할 곳은 「' + placeWord(place) + '」이에요.');
    }
  }

  function noteSearched(table, event) {
    const seat = table.seats[event.seat];
    if (seat && event.what === '판정 성공' && event.test.kind === 'investigate') {
      const place = placeOf(table, event.test.target) ? event.test.target : event.place;
      seat.turnSearched = (seat.turnSearched || []).concat(place);
    }
  }

  /* ── 종말의 예언(글로리아) · 심해로부터의 속삭임(어맨다): 반드시 골라야 하는 카드 ── */
  const GLORIA_MUST = '글로리아 먼저';
  const AMANDA_MUST = '밑에 먼저';

  function gloriaMust(codes) {
    const forced = codes.filter((code) => MKH.auto.hasCardRule(code, GLORIA_MUST));
    return forced.length ? forced.slice(0, 1) : codes;
  }

  /* 밑이 꽉 찼으면 약점 아닌 카드를 먼저 버리고 놓는다. 셋이 모이면 쓰러지고 정신 외상 1. */
  function prophecyUnder(table, seat, code) {
    if (!MKH.auto.hasCardRule(code, GLORIA_MUST)) {
      return false;
    }
    const under = underOf(seat).slice();
    const spare = under.findIndex((one) => !isWeakness(one));
    if (under.length >= GLORIA_UNDER && spare >= 0) {
      table.enc.discard.push(...under.splice(spare, 1));
      setUnder(seat, under);
    }
    effectGloriaPut(table, seat, null, { code, way: 'under' });
    if (underOf(seat).filter((one) => one === code).length >= 3) {
      autoLog(table, seat.name + ': 밑에 「' + nameOf(code) + '」이(가) 3장이에요 — 쓰러지고 정신적 외상 1.');
      addTrauma(table, seat, 'mental', 1);
      cardDefeat(table, seat);
    }
    return true;
  }

  function beneathBarred(table, seat, code) {
    const must = autoOn(table) && seat.hand.find((one) => one !== code && MKH.auto.hasCardRule(one, AMANDA_MUST));
    if (!must || MKH.auto.hasCardRule(code, AMANDA_MUST)) {
      return false;
    }
    log(table, '알림 — ' + seat.name + ': 손에 「' + nameOf(must) + '」이(가) 있으면 그 카드를 밑에 놓아야 해요.');
    return true;
  }

  Object.assign(COUNT_OF, {
    '쓴 열쇠': (table) => (table.spentKeys || []).length,
    '저편에 붙은 카드': spiritsAttached,
    '고른 자산 비용 절반': (table, seat, item) => Math.floor(COUNT_OF['고른 자산 비용'](table, seat, item) / 2),
  });
  Object.assign(SEAT_SWITCHES, { eventSeat: (table) => table.seats[eventOf(table).seat] });
  Object.assign(IF_CHECKS, {
    bittenByFoe,
    actKind: (table, seat, cond) => (eventOf(table).kinds || []).includes(cond.act),
    foeOwnerDid: (table, seat, cond, item) => Boolean(seat) && (table.enemies.find((enemy) => enemy.uid === item.uid) || {}).owner === seat.id,
    /* 정한 장소가 없으면(고르기를 건너뜀 · 자동 처리를 켜기 전) 벌을 주지 않는다. */
    aimSearched: (table, seat, cond, item) => !item.aim || (seat.turnSearched || []).includes(item.aim),
    testOnPlace: (table, seat) => {
      const test = table.test || {};
      const source = MKH.data.card(test.source) || {};
      const here = placeOf(table, (table.seats[test.seat] || seat).at);
      const attached = ((here || {}).attach || []).some((entry) => (entry.code || entry) === test.source);
      return test.kind === 'investigate' || source.type_code === 'location' || (source.type_code === 'treachery' && attached);
    },
  });
  Object.assign(CARD_EFFECTS, {
    offBoardTest: effectOffBoardTest,
    offBoardGone: (table, seat, item, effect) => {
      discardEnemy(table, effect.uid);
      log(table, '「' + nameOf(item.code) + '」을(를) 버렸어요.');
    },
    offBoardStays: (table, seat, item) => autoLog(table, '「' + nameOf(item.code) + '」이(가) ' + seat.name + '와(과) 교전한 채 출현했어요.'),
    handFoeStrike: effectHandFoeStrike,
    horrorHere: effectHorrorHere,
    eventSeat: () => {},
    aimPlace: effectAimPlace,
    beyondBack: effectBeyondBack,
    spiritOff: effectSpiritOff,
  });
