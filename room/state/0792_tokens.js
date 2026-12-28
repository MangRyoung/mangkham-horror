  /* ── 조각 0792_tokens.js — 토큰을 골라 무르기 · 바꾸기 · 여러 개 공개해 고르기 · 판정 밖에서 공개해 보기 ── */
  /* 12-22 망령 「남긴것 자동화 해」: 토큰을 다루는 조사자 카드들. 무른 · 안 고른 토큰은 table.sideTokens 에 두었다가 판정이 끝날 때 주머니로(returnTokens),
     카드가 「그 토큰으로 친다」고 한 가짜 토큰은 table.fakeTokens 에 적어 주머니에 넣지 않는다. 고르는 것은 판 위 띠 「결정」으로 사람이 한다. */
  const TOKEN_GROUPS = {
    기호: (token) => Boolean(MKH.text.ICONS[token]),
    나쁜기호: (token) => SYMBOL_TOKENS.includes(token),
    보통: (token) => token !== 'auto_fail',
    숫자: (token) => !MKH.text.ICONS[token],
    모두: () => true,
  };

  function tokenIn(words, token) {
    return words.some((word) => (TOKEN_GROUPS[word] ? TOKEN_GROUPS[word](token) : word === token));
  }

  function tokenName(token) {
    return MKH.text.ICONS[token] || token;
  }

  /* 뽑은 토큰 자리에서 하나를 꺼낸다. 가짜는 사라지고, 진짜는 옆(side)이나 주머니로. */
  function takeDrawn(table, index, side) {
    const [token] = table.drawn.splice(index, 1);
    if (!realTokens(table, [token]).length) {
      return token;
    }
    if (side && !SINGLE_USE_TOKENS.includes(token)) {
      table.sideTokens = (table.sideTokens || []).concat(token);
    } else {
      tokensHome(table, [token]);
    }
    return token;
  }

  /* 주머니에서 나온 것만(카드가 「그 토큰으로 친다」고 한 가짜는 여기서 사라진다). */
  function realTokens(table, tokens) {
    return tokens.filter((token) => {
      const fake = (table.fakeTokens || []).indexOf(token);
      if (fake >= 0) {
        table.fakeTokens.splice(fake, 1);
      }
      return fake < 0;
    });
  }

  /* 판정이 끝나면: 옆에 둔 토큰은 주머니로, 가짜는 버리고, 남은 토큰 고르기는 지운다. */
  function clearSideTokens(table) {
    table.drawn = realTokens(table, table.drawn);
    tokensHome(table, table.sideTokens || []);
    delete table.fakeTokens;
    delete table.sideTokens;
    table.decides = (table.decides || []).filter((entry) => !entry.inTest);
  }

  /* 뽑은 토큰 가운데 하나를 고르게 한다(하나뿐이면 바로). effect 는 고른 자리(index)를 받아 한다. */
  function askDrawn(table, seat, item, fits, effect, none) {
    const options = (table.test ? table.drawn : [])
      .map((token, index) => ({ token, index }))
      .filter(({ token }) => fits(token))
      .map(({ token, index }) => ({ text: '뽑은 토큰 ' + tokenName(token), effects: [Object.assign({ index }, effect)] }));
    askInTest(table, seat, item, options, none);
  }

  /* askOne 과 같지만 판정이 끝나면 사라지는 결정. */
  function askInTest(table, seat, item, options, none) {
    const before = (table.decides || []).length;
    askOne(table, seat, item, options, none);
    (table.decides || []).slice(before).forEach((entry) => (entry.inTest = true));
  }

  function effectTokenRedo(table, seat, item, effect) {
    askDrawn(
      table,
      seat,
      item,
      (token) => !tokenIn(effect.except, token),
      { op: 'tokenRedoAt', then: effect.then, effects: effect.effects, shun: effect.shun },
      '무를 수 있는 토큰이 없어요.',
    );
  }

  function effectTokenRedoAt(table, seat, item, effect) {
    const token = takeDrawn(table, effect.index, false);
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 토큰 ' + tokenName(token) + '을(를) 무르고 다시 뽑아요.');
    const before = table.drawn.length;
    if (effect.shun && table.test) {
      table.test.shunned = (table.test.shunned || []).concat(token);
    }
    drawToken(table);
    if (effect.effects.length && table.drawn.slice(before).some((fresh) => tokenIn(effect.then, fresh))) {
      runEffects(table, seat, item, effect.effects);
    }
  }

  function effectTokenCancel(table, seat, item, effect) {
    const fits = (token) => !effect.tokens.length || tokenIn(effect.tokens, token);
    askDrawn(table, seat, item, fits, { op: 'tokenCancelAt' }, '무를 토큰이 없어요.');
  }

  /* 무른 뒤 남은 토큰이 없으면 토큰 없이(보정 0) 판정한다. */
  function effectTokenCancelAt(table, seat, item, effect) {
    const token = takeDrawn(table, effect.index, true);
    table.test.noToken = !table.drawn.length;
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 토큰 ' + tokenName(token) + '을(를) 취소했어요(새로 뽑지 않아요).');
  }

  function effectTokenSwap(table, seat, item, effect) {
    askDrawn(
      table,
      seat,
      item,
      (token) => tokenIn(effect.tokens, token),
      { op: 'tokenSwapAt', to: effect.to, back: effect.back },
      '바꿀 토큰이 없어요.',
    );
  }

  function effectTokenSwapAt(table, seat, item, effect) {
    const token = takeDrawn(table, effect.index, true);
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 토큰 ' + tokenName(token) + '을(를) ' + tokenName(effect.to) + ' 토큰으로 쳐요.');
    if (effect.back && SINGLE_USE_TOKENS.includes(token)) {
      table.bag.push(token);
    }
    pretendToken(table, effect.to);
  }

  function pretendToken(table, token) {
    table.fakeTokens = (table.fakeTokens || []).concat(token);
    resolveToken(table, token);
  }

  function effectTokenPretend(table, seat, item, effect) {
    if (table.test && !table.drawn.length) {
      log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 토큰을 뽑지 않고 ' + tokenName(effect.to) + '이(가) 나온 것으로 쳐요.');
      pretendToken(table, effect.to);
    }
  }

  function grabToken(table) {
    return table.bag.splice(Math.floor(Math.random() * table.bag.length), 1)[0];
  }

  /* 올리브 맥브라이드 · 어두운 예언 · 카타리나 소이카 · 모든 역경을 딛고서: 토큰을 여럿 공개해 옆에 두고, 그중에서 적용할 것을 고른다. */
  function effectTokenChoose(table, seat, item, effect) {
    if (!table.test || table.drawn.length) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 토큰을 뽑기 전에 써야 해요.');
      return;
    }
    const count = effect.over ? countOf(table, seat, item, '난이도 초과') + 1 : effect.count;
    const shown = [];
    while (table.bag.length && (effect.until ? !shown.some((token) => tokenIn(['기호'], token)) : shown.length < count)) {
      shown.push(grabToken(table));
    }
    table.sideTokens = (table.sideTokens || []).concat(shown);
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 공개한 토큰: ' + shown.map(tokenName).join(' · ') + '.');
    const last = shown[shown.length - 1];
    const picks = effect.until ? [last].filter(Boolean) : shown;
    askSideToken(table, seat, item, picks, effect.keep, effect.badFirst);
  }

  function askSideToken(table, seat, item, tokens, left, badFirst) {
    const bad = badFirst ? tokens.filter((token) => tokenIn(['나쁜기호'], token)) : [];
    const pool = bad.length ? bad : tokens;
    const options = pool.map((token) => {
      const rest = tokens.slice();
      rest.splice(rest.indexOf(token), 1);
      return { text: tokenName(token) + ' 적용', effects: [{ op: 'tokenUse', token, rest, left: left - 1, badFirst }] };
    });
    askInTest(table, seat, item, failOnlyCancel(item, tokens, options, left), '고를 토큰이 없어요.');
  }

  function effectTokenUse(table, seat, item, effect) {
    const at = (table.sideTokens || []).indexOf(effect.token);
    if (!table.test || at < 0) {
      return;
    }
    table.sideTokens.splice(at, 1);
    resolveToken(table, effect.token);
    if (effect.left > 0 && effect.rest.length) {
      askSideToken(table, seat, item, effect.rest, effect.left, effect.badFirst);
    }
  }

  /* 「한 장 더!」: 하나 더 공개해 − 를 + 로, 해골이면 자동 실패. */
  function effectTokenMoreFlip(table, seat) {
    if (!table.test || !table.bag.length) {
      return;
    }
    const token = drawToken(table);
    const { value } = tokenValue(table, token);
    if (token === 'skull') {
      table.test.autoFail = true;
      log(table, seat.name + ': 해골이 나와 판정에 자동으로 실패해요.');
    } else if (value < 0) {
      table.test.mod -= 2 * value;
      log(table, seat.name + ': ' + tokenName(token) + '의 ' + value + ' 을(를) +' + -value + ' 로 쳐요.');
    }
  }

  function effectTestWins(table, seat, item, effect) {
    if (table.test) {
      table.test.autoSuccess = true;
      table.test.zeroMargin = effect.zero;
      log(table, '「' + nameOf(item.code) + '」 — 이 판정은 자동으로 성공해요' + (effect.zero ? '(차이 0)' : '') + '.');
    }
  }

  function effectTestNoToken(table, seat, item) {
    if (table.test && !table.drawn.length) {
      table.test.noToken = true;
      log(table, '「' + nameOf(item.code) + '」 — 이 판정은 토큰을 뽑지 않아요.');
    }
  }

  function effectLaterNoToken(table, seat, item, effect) {
    seat.noTokens = effect.until;
    log(
      table,
      seat.name +
        ': 「' +
        nameOf(item.code) +
        '」 — ' +
        (effect.until === '다음 판정' ? '다음 판정에' : '차례가 끝날 때까지 판정에') +
        ' 토큰을 뽑지 않아요.',
    );
  }

  function effectTokenWorth(table, seat, item, effect) {
    const worth = Object.fromEntries(effect.tokens.map((token) => [token, effect.value]));
    if (effect.later) {
      seat.nextFightWorth = worth;
      seat.nextFightOnly = effect.trait;
    } else if (table.test) {
      table.test.tokenWorth = Object.assign({}, table.test.tokenWorth, worth);
    }
    log(
      table,
      '「' +
        nameOf(item.code) +
        '」 — ' +
        (effect.later ? '다음 전투' : '이 판정') +
        ' 동안 ' +
        effect.tokens.map(tokenName).join(' · ') +
        ' 토큰은 ' +
        effect.value +
        '로 쳐요.',
    );
  }

  function takeFightWorth(table, seat) {
    if (seat.nextFightWorth && table.test.kind === 'fight') {
      table.test.tokenWorth = seat.nextFightWorth;
      delete seat.nextFightWorth;
      delete seat.nextFightOnly;
    }
  }

  /* 판정을 열 때(startTest): 걸어 둔 「토큰 안 뽑기」 · 「다음 전투 토큰값」 · 차례 보정을 이 판정에. */
  function takeTokenRules(table, seat) {
    if (seat.noTokens) {
      table.test.noToken = true;
      log(table, seat.name + ': 이 판정은 토큰을 뽑지 않아요.');
      if (seat.noTokens === '다음 판정') {
        delete seat.noTokens;
      }
    }
    if (!seat.nextFightOnly) {
      takeFightWorth(table, seat);
    }
  }

  /* 그 토큰의 효과를 무시하는 판정인가(저항 · 저격 · 회의론 — 값은 tokenWorth 로). */
  function tokenMuted(table, token) {
    return mutedWorth(table, token) !== undefined;
  }

  function mutedWorth(table, token) {
    if (!table.test) {
      return undefined;
    }
    const set = (table.test.tokenWorth || {})[token];
    const rule = set === undefined && commitRulesNow(table).find((one) => one.tokens.includes(token));
    return rule ? rule.value : set;
  }

  /* 올려 둔 카드들의 「올린 동안: …」(수단 정당화 · 회의론 · 비가 오나 눈이 오나). 「같은 카드 n장」은 그만큼 올렸을 때만. */
  function commitRulesNow(table) {
    const codes = liveCards(table, table.test.endCards || committedCards(table)).map(([, code]) => code);
    return codes.flatMap((code) =>
      MKH.auto.whileCommitted(code).filter((rule) => codes.filter((other) => nameOf(other) === nameOf(code)).length >= rule.copies),
    );
  }

  /* 불길한 예감: 봉인해 둔 토큰이 먼저 나온다. */
  function sealedToken(table) {
    const owner = seatList(table).find((seat) => seat.play.some((item) => (item.sealed || []).length && MKH.auto.sealedFirst(item.code)));
    if (!owner) {
      return '';
    }
    const item = owner.play.find((one) => (one.sealed || []).length && MKH.auto.sealedFirst(one.code));
    const token = item.sealed.shift();
    log(table, '「' + nameOf(item.code) + '」에 봉인한 토큰이 대신 나와요.');
    leaveZone(table, owner, 'play', item.uid, false);
    return token;
  }

  /* ── 판정 밖에서 공개해 보기 ── */
  const PEEK_RUNS = { 하나마다: (count) => count, 있으면: (count) => (count ? 1 : 0), 없으면: (count) => (count ? 0 : 1) };

  function effectTokenShow(table, seat, item, effect) {
    const pool = shuffle(table.bag.slice());
    const stop = effect.until.length ? pool.findIndex((token) => tokenIn(effect.until, token)) : effect.count - 1;
    const shown = pool.slice(0, stop < 0 ? pool.length : stop + 1);
    /* 12-28 적 카드를 하나씩 세워 본 시험(에리카 스트랜드): 교전하지 않은 적의 강제는 「나」가 없다 — 이름을 읽다 멈춰 적 단계로 넘어가지 못했다. */
    const who = seat ? seat.name + ': ' : '';
    log(table, who + '「' + nameOf(item.code) + '」 — 공개한 토큰: ' + shown.map(tokenName).join(' · ') + '(주머니로 돌아가요).');
    effect.clauses.forEach((clause) => {
      const count = shown.filter((token) => tokenIn(clause.tokens, token)).length;
      const times = PEEK_RUNS[clause.how] ? PEEK_RUNS[clause.how](count) : 1;
      Array.from({ length: times }).forEach(() => runEffects(table, seat, item, clause.effects));
    });
  }

  /* 헨리 완: 멈출 때까지 하나씩. 공개한 토큰(seen)은 선택지가 들고 다닌다(주머니에는 그대로 — 같은 토큰이 두 번 나오지 않게 뺀 나머지에서 뽑는다). */
  function nextFrom(table, seen) {
    const pool = table.bag.slice();
    seen.forEach((token) => pool.splice(pool.indexOf(token), 1));
    return pool.length ? pool[Math.floor(Math.random() * pool.length)] : '';
  }

  function effectTokenPush(table, seat, item, effect) {
    const token = nextFrom(table, effect.seen);
    const seen = effect.seen.concat(token);
    log(table, seat.name + ': 공개한 토큰 ' + tokenName(token) + '.');
    if (!token || tokenIn(['나쁜기호'], token)) {
      log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 나쁜 기호가 나와 아무 일도 없어요.');
      return;
    }
    askOne(
      table,
      seat,
      item,
      [
        { text: '하나 더 공개(지금 ' + seen.length + '개)', effects: [Object.assign({}, effect, { seen })] },
        { text: '멈추기 — ' + seen.length + '번 받기', effects: seen.flatMap(() => effect.effects) },
      ],
      '',
    );
  }

  /* 21 아니면 버스트: 기호 5 · 자동 실패 10 · 고대 표식 1 또는 11, 숫자는 ± 를 떼고. */
  function jackSum(seen) {
    const base = seen.reduce((sum, token) => {
      if (token === 'elder_sign') {
        return sum + 1;
      }
      if (token === 'auto_fail') {
        return sum + 10;
      }
      return sum + (tokenIn(['나쁜기호'], token) ? 5 : Math.abs(Number(token) || FIXED_TOKEN_VALUES[token] || 0));
    }, 0);
    return seen.includes('elder_sign') && base + 10 <= 21 ? base + 10 : base;
  }

  const JACK_GAINS = { least: 4, 19: 5, 20: 6, 21: 9 };

  function effectTokenJack(table, seat, item, effect) {
    const token = nextFrom(table, effect.seen);
    const seen = effect.seen.concat(token || []);
    const sum = jackSum(seen);
    const gains = effect.gains || JACK_GAINS;
    const gain = sum > 21 ? 0 : gains[sum] || gains.least;
    log(table, seat.name + ': 공개한 토큰 ' + seen.map(tokenName).join(' · ') + ' — 합 ' + sum + '.');
    if (sum > 21 || !token) {
      log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 21을 넘어 자원을 못 받아요.');
      return;
    }
    askOne(
      table,
      seat,
      item,
      [
        { text: '하나 더 공개(지금 합 ' + sum + ')', effects: [Object.assign({}, effect, { seen })] },
        { text: '멈추기 — 자원 ' + gain, effects: [{ op: 'resources', by: gain }] },
      ],
      '',
    );
  }

  /* 불길한 예감: 무작위 토큰을 봉인한 채 플레이 영역에. 방금 낸 사건이면 버린 더미에서 옮긴다. */
  function effectSealRandom(table, seat, item) {
    effectCommittedToPlay(table, seat, item);
    const card = seat.play.filter((one) => one.code === item.code).pop();
    if (card && table.bag.length) {
      card.sealed = (card.sealed || []).concat(grabToken(table));
      log(table, seat.name + ': 「' + nameOf(item.code) + '」에 ' + tokenName(card.sealed[card.sealed.length - 1]) + '을(를) 봉인했어요.');
    }
  }

  const TOKEN_EFFECTS = {
    tokenRedo: effectTokenRedo,
    tokenRedoAt: effectTokenRedoAt,
    tokenChoose: effectTokenChoose,
    tokenUse: effectTokenUse,
    tokenCancel: effectTokenCancel,
    tokenCancelAt: effectTokenCancelAt,
    tokenSwap: effectTokenSwap,
    tokenSwapAt: effectTokenSwapAt,
    tokenPretend: effectTokenPretend,
    tokenMore: (table) => table.test && drawToken(table),
    tokenMoreFlip: effectTokenMoreFlip,
    testWins: effectTestWins,
    testNoToken: effectTestNoToken,
    laterNoToken: effectLaterNoToken,
    tokenWorth: effectTokenWorth,
    tokenShow: effectTokenShow,
    tokenPush: effectTokenPush,
    tokenJack: effectTokenJack,
    sealRandom: effectSealRandom,
  };
  Object.assign(CARD_EFFECTS, TOKEN_EFFECTS);

  /* 판정 띠에 뜨는 조건 둘. 내 판정이거나, 남의 판정이라도 내가 이 카드를 올렸을 때. */
  function ownTest(table, seat, card) {
    return (
      Boolean(table.test) && (table.test.seat === seat.id || committedCards(table).some(([owner, code]) => owner === seat && code === card.code))
    );
  }

  Object.assign(NEEDS, {
    needDrawn: (table, card, effect, seat) =>
      (ownTest(table, seat, card) || testerFits(table, card, effect, seat)) &&
      table.drawn.filter((token) => !effect.tokens.length || tokenIn(effect.tokens, token) !== effect.except).length >= effect.count,
    needUndrawn: (table, card, effect, seat) =>
      testerFits(table, card, effect, seat) && !table.drawn.length && !table.test.noToken && !(table.sideTokens || []).length,
  });
  Object.assign(NEED_WORDS, { needDrawn: '그 토큰이 나왔을 때만 써요', needUndrawn: '토큰을 뽑기 전에만 써요' });
