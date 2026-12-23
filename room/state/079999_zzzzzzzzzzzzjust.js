  /* ── 조각 079999_zzzzzzzzzzzzjust.js — 「방금 …」 수를 탁자가 적어 두고 대신 세기 ── */
  /* 12-23 망령 「손으로 남은거 못해본 것 다 해봐」: 「방금 뽑은 카드 수 · 받은 피해 · 이번 라운드에 성공한 공격 …」처럼 탁자에서 일어난 수를
     사람에게 묻고 있었다. 조작이 끝날 때 앞뒤를 견줘 적어 두고(justSweep) 「수 X 고르기 … = <셈>: …」이 읽는다 — 못 셌으면 전처럼 묻는다. */
  function woundsOf(item) {
    return (item.damage || 0) + (item.horror || 0);
  }

  /* 조사자와 자산의 피해 · 공포 합(두 때에 다 있는 것만 — 옮긴 것은 합이 그대로다). */
  function healedBetween(before, after) {
    const sides = seatList(after).flatMap((seat) => {
      const was = before.seats[seat.id];
      return was ? [[was, seat]].concat(seat.play.map((item) => [zoneItem(was, 'play', item.uid), item]).filter(([old]) => old)) : [];
    });
    return Math.max(
      0,
      sumBy(sides, ([old, now]) => (old.damage || 0) - (now.damage || 0)),
    );
  }

  function justSweep(before, after) {
    const healed = healedBetween(before, after);
    if (healed) {
      after.justHealed = healed;
    }
    seatList(after).forEach((seat) => {
      const was = before.seats[seat.id];
      if (!was) {
        return;
      }
      const drew = (seat.drawCount || 0) - (was.drawCount || 0);
      if (drew > 0) {
        seat.justDrew = drew;
      }
      const here = placeOf(after, seat.at);
      const hereWas = placeOf(before, seat.at);
      const laid = here && hereWas ? Math.min(was.clues - seat.clues, (here.clues || 0) - (hereWas.clues || 0)) : 0;
      if (laid > 0) {
        seat.justLaid = laid;
      }
      seat.play.forEach((item) => {
        const old = zoneItem(was, 'play', item.uid);
        if (old && woundsOf(item) > woundsOf(old)) {
          item.took = woundsOf(item) - woundsOf(old);
        }
      });
    });
  }

  /* 이번 차례의 이동 · 이번 라운드에 성공한 공격(noteDeeds 가 사건마다 부른다). */
  function noteCounts(table, event) {
    const seat = table.seats[event.seat];
    if (event.what === '카드 냄') {
      table.lastPlayed = event.codes[0];
    }
    if (seat && event.what === '이동') {
      seat.turnMoves = (seat.turnMoves || 0) + 1;
    }
    if (seat && event.what === '판정 성공' && TEST_ACTS[event.test.kind]) {
      writeRound(table, seat, 'wonActs', TEST_ACTS[event.test.kind]);
    }
    if (seat && event.what === '판정 성공' && event.test.kind === 'fight') {
      seat.hits = { round: table.round, count: roundHits(table, seat) + 1 };
    }
  }

  function roundHits(table, seat) {
    return seat.hits && seat.hits.round === table.round ? seat.hits.count : 0;
  }

  /* 「수 X 고르기 a~b <글> = <셈>: …」의 셈. 모르면 -1(사람에게 묻는다). */
  function knownCount(table, seat, item, word) {
    const count = autoOn(table) ? countOf(table, seat, item, word) : -1;
    return Number.isFinite(count) ? count : -1;
  }

  /* 두 장소 사이의 걸음(이어진 길로 가장 짧게). 못 가면 -1. */
  function stepsApart(table, fromUid, toUid) {
    const seen = new Set([fromUid]);
    let frontier = [placeOf(table, fromUid)].filter(Boolean);
    for (let steps = 0; frontier.length; steps += 1) {
      if (frontier.some((place) => place.uid === toUid)) {
        return steps;
      }
      frontier = frontier.flatMap((place) => neighbors(table, place)).filter((next) => !seen.has(next.uid) && seen.add(next.uid));
    }
    return -1;
  }

  Object.assign(COUNT_OF, {
    '방금 뽑은 카드 수': (table, seat) => seat.justDrew || -1,
    '방금 놓은 단서': (table, seat) => seat.justLaid || -1,
    '방금 치유한 피해': (table) => table.justHealed || -1,
    '이 카드 방금 받은 것': (table, seat, item) => item.took || -1,
    '이번 차례 이동': (table, seat) => seat.turnMoves || 0,
    '이번 차례 쓴 행동': (table, seat) => seat.actsSpent || 0,
    '이번 라운드 성공한 공격': roundHits,
    '남은 두 걸음 피해': (table, seat) => Math.max(0, 2 - (seat.turnMoves || 0)),
    /* 시의적절치 못한 거래: 그 뒤에 누가 낸 자산의 비용(자산이 아니면 모름). */
    '방금 낸 자산 비용': (table) => {
      const card = MKH.data.card(table.lastPlayed) || {};
      return card.type_code === 'asset' ? Math.max(0, Number(card.cost) || 0) : -1;
    },
    '고른 장소까지 걸음': (table, seat, item) => stepsApart(table, seat.at, item.place),
    '쓰러뜨린 적 자원': (table) => (table.event ? table.event.res : table.fallenRes) || 0,
  });
  /* ── 토미 멀둔: 쓰러진 자산이 받은 만큼 자원, 그 자산은 덱에 ── */
  function effectTommyShuffle(table, seat) {
    const at = (eventOf(table).asset || {}).uid;
    const index = seat.play.findIndex((item) => item.uid === at);
    if (index < 0) {
      return;
    }
    const asset = seat.play[index];
    const gain = woundsOf(asset);
    seat.resources += gain;
    autoLog(table, seat.name + ': 쓰러진 「' + nameOf(asset.code) + '」이(가) 받은 만큼 자원 ' + gain + '을(를) 얻었어요.');
    if (mixBarred(table, seat, [asset.code])) {
      leaveZone(table, seat, 'play', asset.uid, false);
      return;
    }
    seat.play.splice(index, 1);
    table.bag.push(...(asset.sealed || []));
    shedAttached(table, asset);
    layCluesDown(table, seat, asset);
    seat.deck = shuffle(seat.deck.concat(asset.code));
    moveLog(table, seat.name + ': 「' + nameOf(asset.code) + '」을(를) 덱에 섞었어요.', asset.code, { seat });
  }

  /* ── 현상금 계약서: 들어온 적에 1 ~ 3개(그 적의 체력까지) ── */
  function effectTokensToFoe(table, seat, item, effect) {
    const enemy = targetEnemy(table);
    const live = zoneItem(seat, 'play', item.uid);
    const most = enemy && live ? Math.min(effect.most, live.tokens || 0, enemyHealth(table, enemyCard(enemy), enemy) - (enemy.res || 0)) : 0;
    if (most < 1) {
      return;
    }
    const picks = numbers(1, most).map((count) => ({
      text: '「' + nameOf(enemy.code) + '」에 ' + count + '개 (' + MKH.auto.usesLabel(item.code) + ' ' + (live.tokens || 0) + ')',
      tile: { card: enemy.code },
      effects: MKH.auto.parseSteps('토큰 -' + count + ' 그리고 고른 적 자원 +' + count),
    }));
    askOne(table, seat, item, picks.concat({ text: '놓지 않기', effects: [] }), '');
  }

  /* ── 손 1장을 버리고 그 카드의 아이콘 수를 X 로(생드니 · 리버타운 · 업타운의 균열 — 판정이 아니니 만능 아이콘은 세지 않는다) ── */
  function effectHandIcons(table, seat, item, effect) {
    const iconsOn = (code) => Number((MKH.data.card(code) || {})['skill_' + effect.skill]) || 0;
    const options = seat.hand
      .filter((code, index) => !isWeakness(code) && seat.hand.indexOf(code) === index)
      .map((code) => ({
        text: '「' + nameOf(code) + '」 (' + iconsOn(code) + '개)',
        tile: { card: code, owner: seat.id },
        effects: [{ op: 'handIconsAt', code, then: iconsOn(code) ? withX(effect.text, iconsOn(code)) : [] }],
      }));
    askOne(table, seat, item, options, '버릴 카드가 없어요.');
  }

  function effectHandIconsAt(table, seat, item, effect) {
    if (!seat.hand.includes(effect.code)) {
      return;
    }
    seat.discard.push(pickFromHand(table, seat, effect.code));
    log(table, seat.name + ': 손에서 「' + nameOf(effect.code) + '」을(를) 버렸어요.');
    runEffects(table, seat, item, effect.then);
  }

  Object.assign(CARD_EFFECTS, {
    tommyShuffle: effectTommyShuffle,
    tokensToFoe: effectTokensToFoe,
    handIcons: effectHandIcons,
    handIconsAt: effectHandIconsAt,
  });

