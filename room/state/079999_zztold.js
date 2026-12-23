  /* ── 조각 079999_zztold.js — 참조 카드의 토큰 글: 은폐 섞기 · 더미가 삼키기 · 포식 주머니 · 정해진 조사자에게 · 조사자 카드의 파멸 ── */
  /* 12-23 03:34 망령 「시나리오 특수 기믹 있는거 그 외 있으면 정비 해두고」: 「…해 주세요」 알림으로만 남아 있던 토큰 글들. */
  function effectMixMinis(table, seat, item, effect) {
    const here = placeOf(table, seat.at);
    if (!here) {
      return;
    }
    if (effect.decoy) {
      addDecoy(table, here.uid);
    }
    mixMinis(
      table,
      [here].concat(effect.near ? neighbors(table, here) : []).map((place) => place.uid),
    );
  }

  function effectCommittedToPile(table, seat, item, effect) {
    if (table.test) {
      table.test.toPile = effect.name;
    }
  }

  /* 한 장씩 고르고 그만둘 때까지 — 올린 카드는 뺀다. */
  function effectFeedHand(table, seat, item, effect) {
    const free = Array.from(new Set(seat.hand.filter((code, at) => !committedAt(table, seat, at))));
    if (!effect.left || !free.length) {
      return;
    }
    const next = Object.assign({}, effect, { left: effect.left - 1 });
    const stop = { text: '그만 (' + effect.left + '장 더 고를 수 있어요)', effects: MKH.auto.parseEffects('무시: 없음') };
    const feed = (code) => ({
      text: '「' + nameOf(code) + '」 — 이 판정 +1',
      tile: { card: code },
      effects: [{ op: 'handCodeToPile', name: effect.name, where: '위로', code }].concat(MKH.auto.parseEffects('판정 보정 +1'), next),
    });
    askOne(table, seat, item, free.map(feed).concat(stop), '');
  }

  /* 뽑은 토큰은 이미 주머니로 돌아갔다(판정뒤) — 하나를 빼 포식 주머니에. */
  function effectTokenToPrey(table, seat, item, effect) {
    const at = table.bag.indexOf(effect.token);
    if (at < 0) {
      return;
    }
    table.bag.splice(at, 1);
    predationBag(table).bag.push(effect.token);
    autoLog(table, tokenName(effect.token) + ' 토큰 하나를 혼돈 주머니에서 빼 포식 주머니에 넣었어요.');
  }

  function investigatorSeat(table, codes) {
    return standingSeats(table).find((seat) => codes.includes(seat.code));
  }

  function effectSeatDoom(table, seat, item, effect) {
    seat.doom = Math.max(0, (seat.doom || 0) + effect.by);
    autoLog(table, seat.name + ': 조사자 카드의 파멸 → ' + seat.doom + '.');
    tellDoomFull(table);
  }

  SEAT_SWITCHES.seatByCard = (table, seat, item, effect) => investigatorSeat(table, effect.codes);
  Object.assign(CARD_EFFECTS, {
    seatByCard: () => {},
    mixMinis: effectMixMinis,
    committedToPile: effectCommittedToPile,
    feedHand: effectFeedHand,
    tokenToPrey: effectTokenToPrey,
    seatDoom: effectSeatDoom,
  });
  Object.assign(IF_CHECKS, { investigatorPlays: (table, seat, cond) => Boolean(investigatorSeat(table, cond.codes)) });

  /* ── 뒷면의 기록지 · 소유자 · 은폐 카드(js/auto 03_syntax_told) ── */
  /* 게임 중에 늘어난 기록지의 수(경과한 시간): 탁자에 모아 두고(table.logCounts) 끝내기 창이 진행에 적을 때 더한다. */
  function stepLogCount(table, step) {
    const counts = table.logCounts || {};
    table.logCounts = Object.assign({}, counts, { [step.section]: (counts[step.section] || 0) + step.by });
    autoLog(table, '기록지의 수 +' + step.by + ' — 끝내기 창이 진행에 적을 때 더해요.');
  }

  function stepOwnerHand(table, step) {
    const owner = seatList(table).find((seat) => (seat.owned || []).includes(step.code));
    if (!table.aside.includes(step.code)) {
      return;
    }
    if (!owner) {
      stepGiveAsk(table, { codes: [step.code], to: '손으로' });
      return;
    }
    takeAside(table, step.code);
    owner.hand.push(step.code);
    autoLog(table, owner.name + ': 「' + nameOf(step.code) + '」을(를) 손으로 가져왔어요.');
  }

  function stepStrikeAllHere(table, step) {
    const enemy = table.enemies.find((one) => step.codes.includes(one.code) && one.at);
    const near = enemy ? standingSeats(table).filter((seat) => seat.at === enemy.at) : [];
    near.forEach((seat) => enemyHits(table, enemy, seat));
  }

  function stepSpreadMinis(table, step) {
    const spots = shuffle(table.places.filter((place) => !step.but.includes(place.code)));
    const minis = shuffle((table.minis || []).slice());
    if (!spots.length || !minis.length) {
      return;
    }
    table.minis = minis.map((mini, index) => ({ id: mini.id, uid: mini.uid, at: spots[index % spots.length].uid }));
    autoLog(table, '은폐 카드 ' + minis.length + '장을 섞어 고르게 나눠 놓았어요.');
  }

  Object.assign(SETUP_STEPS, {
    logCount: stepLogCount,
    ownerHand: stepOwnerHand,
    strikeAllHere: stepStrikeAllHere,
    spreadMinis: stepSpreadMinis,
  });
  ['logCount', 'ownerHand', 'strikeAllHere', 'spreadMinis'].forEach((op) => (STEP_WORDS[op] = () => ''));
