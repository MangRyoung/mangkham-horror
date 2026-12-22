  /* ── 조각 079999_zzgather.js — 준비: 혼돈 주머니를 보고 갈리는 조우 세트 · 따로 덱에 섞기 · 최소 단서 ── */
  /* 12-23 03:34 망령 「시나리오 특수 기믹 있는거 그 외 있으면 정비 해두고」: 경계 너머는 주머니의 토큰 수로 조우 세트가 갈리고, 영면은 이단자를 짐 컬버의 영혼 덱에 섞는다. */
  function stepBagFork(table, step) {
    const held = (token) => table.bag.filter((one) => one === token).length;
    const fork = step.forks.find((one) => !one.token || held(one.token) >= one.count);
    if (!fork) {
      return;
    }
    const why = fork.token
      ? '혼돈 주머니에 ' + tokenName(fork.token) + ' 토큰이 ' + held(fork.token) + '개 있어서'
      : '혼돈 주머니에 ' +
        step.forks
          .map((one) => one.token && tokenName(one.token))
          .filter(Boolean)
          .join(' · ') +
        ' 토큰이 적어서';
    log(table, why + ' 아래 조우 세트를 써요.');
    runSteps(table, table.stepFrom || '', fork.steps);
  }

  const sideHolder = (table, name) => seatList(table).find((seat) => (seat.sideDecks || {})[name]);

  function stepPileToSide(table, step) {
    const seat = sideHolder(table, step.side);
    const pile = (table.piles || []).find((one) => one.name === step.name);
    if (!seat || !pile) {
      log(table, '알림 — ' + step.side + '을 가진 조사자가 없어 더미 「' + step.name + '」을(를) 섞지 못했어요. 더미 창에서 옮겨 주세요.');
      return;
    }
    seat.sideDecks[step.side] = shuffle(seat.sideDecks[step.side].concat(pile.codes));
    log(table, '더미 「' + step.name + '」 ' + pile.codes.length + '장을 ' + seat.name + '의 ' + step.side + '에 섞었어요.');
    table.piles = table.piles.filter((one) => one !== pile);
  }

  function stepLeastClues(table, step) {
    const least = step.count * Math.max(1, table.order.length);
    const poor = table.places.filter((place) => (place.clues || 0) < least);
    poor.forEach((place) => (place.clues = least));
    if (poor.length) {
      autoLog(table, '단서가 모자란 장소 ' + poor.length + '곳에 단서가 ' + least + '개씩 되게 놓았어요.');
    }
  }

  /* 영면 주요사건의 교섭 「혼령을 쫓아낸다. 영혼 덱의 맨 위 카드를 버린다」 — 조우 카드면 조우 버린 더미로. */
  function effectSideMill(table, seat, item, effect) {
    const holder = sideHolder(table, effect.name);
    const code = holder && holder.sideDecks[effect.name].shift();
    if (!code) {
      log(table, '알림 — ' + effect.name + '이 비었거나 가진 조사자가 없어요.');
      return;
    }
    discardPileOf(table, holder, code).push(code);
    moveLog(table, holder.name + ': ' + effect.name + ' 맨 위 「' + nameOf(code) + '」을(를) 버렸어요.', code, { seat: holder });
  }

  ['bagFork', 'pileToSide', 'leastClues'].forEach((op) => (STEP_WORDS[op] = () => ''));
  Object.assign(SETUP_STEPS, { bagFork: stepBagFork, pileToSide: stepPileToSide, leastClues: stepLeastClues });
  CARD_EFFECTS.sideMill = effectSideMill;
