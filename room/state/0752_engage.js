  /* ── 조각 0752_engage.js — 교전: 준비된 적이 같은 장소의 조사자와 저절로 교전 · 교전 행동 · 여럿이면 고르기 ── */
  /* 12-23 00:57 망령 「회피에 성공한 후 다시 준비된 적이 조사자가 있는 자리에 자동으로 교전하지 않음」 · 「교전 행동 메뉴가 없음」:
     교전은 적이 나오거나 옮길 때 한 번 하는 일이 아니라 늘 지키는 규칙이다 — 준비됐고 교전하지 않은 적이 조사자와 같은 장소에 있으면 언제든 교전한다.
     준비되는 길(정비 · 카드 · 손)마다 끼워 넣지 않고, 한 조작이 끝날 때마다(table.js change) 판의 적을 모두 본다. */

  /* 교전이 풀린 채 두는 적: '손' = 사람이 푼 것(그 적이 소진되거나 옮기거나 교전할 때까지), '차례' = 카드 효과로 소진 없이 푼 것(다음 차례 · 단계까지). */
  const CALM_BY_HAND = '손';
  const CALM_THIS_TURN = '차례';

  function engageSweep(before, after) {
    dropEngageAsks(after);
    dropMoveAsks(after);
    after.enemies.forEach((enemy) => {
      const was = ((before && before.enemies) || []).find((one) => one.uid === enemy.uid);
      settleCalm(before, after, was, enemy);
      if (!enemy.calm && !engageAskOf(after, enemy)) {
        engageIfAlone(after, enemy, null);
      }
    });
    if (before) {
      resumeAttacks(after);
    }
  }

  function settleCalm(before, after, was, enemy) {
    const turned = before && (before.phase !== after.phase || before.round !== after.round || before.active !== after.active);
    const moved = was && was.at !== enemy.at;
    if (enemy.engaged || enemy.exhausted || moved || (enemy.calm === CALM_THIS_TURN && turned)) {
      delete enemy.calm;
      return;
    }
    const partner = was && was.engaged && after.seats[was.engaged];
    if (partner && !was.exhausted && !partner.defeated && partner.at === enemy.at && !enemy.calm) {
      enemy.calm = CALM_THIS_TURN;
    }
  }

  /* 규칙: 같은 장소에 조사자가 여럿이면 먹잇감에 맞는 사람, 그래도 여럿이면 대표 조사자가 고른다 — 판 위 띠의 「결정」에 조사자 그림으로. */
  function askEngage(table, enemy, seats) {
    const ids = seats.map((seat) => seat.id).join();
    const open = engageAskOf(table, enemy);
    if (open && open.among === ids) {
      return;
    }
    table.decides = (table.decides || []).filter((entry) => entry !== open);
    const lead = standingSeats(table)[0];
    pushDecide(table, lead, enemy, {
      engage: enemy.uid,
      among: ids,
      left: 1,
      options: seats.map((seat) => ({
        text: MKH.text.josa(seat.name + '과(와) 교전'),
        manual: false,
        tile: { who: seat.id },
        effects: [{ op: 'engageWith', uid: enemy.uid, seat: seat.id }],
      })),
    });
    log(
      table,
      '알림 — 「' +
        nameOf(enemy.code) +
        '」이(가) 교전할 조사자를 골라 주세요(' +
        seats.map((seat) => seat.name).join(' · ') +
        '). 대표 조사자가 판 위 띠의 「결정」에서.',
    );
  }

  function engageAskOf(table, enemy) {
    return (table.decides || []).find((entry) => entry.engage === enemy.uid);
  }

  /* 그 사이에 적이 교전 · 소진 · 이동 · 쓰러졌거나 조사자가 떠났으면 고를 것이 없다. */
  function dropEngageAsks(table) {
    if (!(table.decides || []).some((entry) => entry.engage)) {
      return;
    }
    table.decides = table.decides.filter((entry) => {
      const enemy = entry.engage && table.enemies.find((one) => one.uid === entry.engage);
      const here = enemy && canEngage(table, enemy) ? engageCandidates(table, enemy) : [];
      return !entry.engage || (Boolean(enemy) && !enemy.calm && here.map((seat) => seat.id).join() === entry.among);
    });
  }

  /* 규칙대로 교전할 수 있는 적인가(냉담 · 거대는 저절로 교전하지 않는다). */
  function canEngage(table, enemy) {
    const skip = [KEYWORD_ALOOF, KEYWORD_MASSIVE].some((word) => foeKeyword(table, enemy, word));
    return autoOn(table) && !skip && !enemy.exhausted && !table.seats[enemy.engaged] && Boolean(enemy.at) && !foeRule(table, enemy, '교전 안 함');
  }

  /* 그 적이 교전할 조사자들 — 먹잇감이 적혀 있으면 가장 맞는 사람만(같은 값이면 모두). */
  function engageCandidates(table, enemy) {
    return chasePrey(table, enemy, preyTop(enemy, engageable(table, enemy)));
  }

  /* 먹잇감의 순서를 따지기 전, 그 적과 교전할 수 있는 같은 장소의 조사자들. */
  function engageable(table, enemy) {
    return standingSeats(table).filter(
      (seat) => seat.at === enemy.at && !hiddenFrom(table, enemy, seat) && !stillUnengaged(seat) && preyFits(enemy, seat),
    );
  }

  function engageWith(table, enemy, seat) {
    enemy.engaged = seat.id;
    delete enemy.calm;
    dropEngageAsks(table);
  }

  /* 적 창의 「교전 상대 바꾸기」: 카드 효과로 붙거나 떨어질 때 — 행동 없이. 빈 글이면 교전을 풀고 그대로 둔다. */
  function engageByHand(table, enemy, seatId) {
    const seat = table.seats[seatId];
    if (seat) {
      enemy.at = seat.at;
      engageWith(table, enemy, seat);
      return;
    }
    enemy.engaged = '';
    enemy.calm = CALM_BY_HAND;
  }

  /* ── 교전 행동 ── */
  /* 규칙: 같은 장소의 적 하나를 골라 교전한다. 소진된 적 · 냉담한 적 · 다른 조사자와 교전 중인 적(그쪽은 풀린다)도 된다. 이미 나와 교전한 적 · 거대한 적은 안 된다. */
  function engageTargets(table, seat) {
    return table.enemies.filter(
      (enemy) => seat.at && enemy.at === seat.at && enemy.engaged !== seat.id && !enemy.shadow && !foeKeyword(table, enemy, KEYWORD_MASSIVE),
    );
  }

  function engageAction(table, seat, uid) {
    const enemy = engageTargets(table, seat).find((one) => one.uid === uid);
    if (!enemy) {
      log(table, '알림 — ' + seat.name + ': 그 적과는 교전할 수 없어요(같은 장소의, 나와 교전하지 않은 적만).');
      return false;
    }
    if (actBanned(table, seat, '교전') || hiddenFrom(table, enemy, seat) || foeRule(table, enemy, '교전 안 함')) {
      log(table, '알림 — ' + seat.name + ': 카드 효과 때문에 「' + nameOf(enemy.code) + '」과(와) 교전할 수 없어요.');
      return false;
    }
    const from = table.seats[enemy.engaged];
    spendAction(seat, true);
    payExtra(table, seat, '교전');
    engageWith(table, enemy, seat);
    log(
      table,
      seat.name + ': 「' + nameOf(enemy.code) + '」과(와) 교전했어요(행동 1' + (from ? ' — ' + from.name + '과(와)의 교전은 풀려요' : '') + ').',
    );
    warnProvoked(table, seat, enemy);
    return true;
  }

  /* 교전 행동은 기회 공격을 부른다 — 이미 나와 교전 중이던 준비된 적(방금 고른 적은 빼고). 공격은 적 창의 「공격」으로 사람이. */
  function warnProvoked(table, seat, except) {
    if (unprovoked(seat)) {
      return;
    }
    const foes = table.enemies.filter((enemy) => enemy !== except && enemy.engaged === seat.id && !enemy.exhausted);
    if (foes.length) {
      log(
        table,
        '알림 — ' +
          seat.name +
          ': 교전 중이던 ' +
          foes.map((enemy) => '「' + nameOf(enemy.code) + '」').join(' · ') +
          '의 기회 공격 — 적을 눌러 「공격」을 해 주세요.',
      );
    }
  }

  Object.assign(CARD_EFFECTS, {
    engageWith: (table, seat, item, effect) => {
      const enemy = table.enemies.find((one) => one.uid === effect.uid);
      const target = table.seats[effect.seat];
      if (enemy && target) {
        engageWith(table, enemy, target);
        log(table, '「' + nameOf(enemy.code) + '」이(가) ' + target.name + '과(와) 교전해요.');
      }
    },
  });
