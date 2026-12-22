  /* ── 조각 0754_limits.js — 카드 글의 한도: 성공 횟수 · 대상마다 · 낼 수 있는 장수 · 판에 둘 수 있는 장수 · 판정에 올릴 수 있는 장수 ── */
  /* 12-23 01:28 망령 「개선해 그럼」(아직 직접 세셔야 하는 한도): 01:13 의 「한도는 카드 글대로만」을 지키며, 세지 않던 한도를 탁자가 센다.
     글의 한도 문장은 js/data.js cardLimits 한 벌로 읽는다. 자동 처리를 끄면 막지 않는다(카드 효과로 한도를 넘기는 때). */

  /* 「성공은 게임에 한 번」 단추(구문 「(모두 게임 성공 1회)」): 누를 때가 아니라 그 단추가 연 판정에 성공했을 때 쓴 것으로 친다.
     누른 단추를 table.winAsk 에 적어 두었다가 그 카드의 판정이 열리면 판정(test.win)에 건다 — 결정 · 대상 고르기 뒤에 열리는 판정도. */
  function askWin(table, seat, card, index) {
    table.winAsk = { seat: seat.id, code: card.code, index };
  }

  function claimWin(table, seat, code) {
    const ask = table.winAsk;
    if (ask && ask.code === code && ask.seat === seat.id) {
      table.test.win = ask;
      delete table.winAsk;
    }
  }

  function countWin(table) {
    const { win } = table.test;
    const seat = win && table.seats[win.seat];
    const button = seat && MKH.auto.buttons(win.code)[win.index];
    if (button) {
      pressedSpot(table, seat, button, pressKey(win.code, win.index)).mark();
    }
  }

  /* 대상(조사자 · 자산)마다 한 번(구문 「… 라운드 한 번씩」). 표시는 조건 「라운드 1회」와 같은 자리(table.onceUsed)에. */
  const EACH_ROUND = '라운드';

  function eachFree(table, key) {
    return (table.onceUsed || {})[key] !== ONCE_STAMPS[EACH_ROUND](table);
  }

  function eachUsed(table, key) {
    table.onceUsed = Object.assign({}, table.onceUsed, { [key]: ONCE_STAMPS[EACH_ROUND](table) });
  }

  /* 민 티 판 「판정에 카드를 올린 조사자마다 라운드에 한 번」: 같은 장소에서 지금 판정에 올린 조사자 가운데 아직 안 받은 사람 하나. */
  function freshCommitter(table, seat, item) {
    const owners = table.test ? committedCards(table).map(([owner]) => owner) : [];
    const key = (owner) => item.code + '/올림/' + owner.id;
    const owner = owners.find((one) => one && one.at === seat.at && eachFree(table, key(one)));
    return owner ? key(owner) : '';
  }

  /* 제니 반즈 「버린 재능의 인쇄된 비용만큼 자원 — 라운드에 5까지」: 이번 라운드에 받은 수를 세어 남은 몫만 준다. */
  function effectAssetWorth(table, owner, asset, effect) {
    const taken = owner.worth && owner.worth.round === table.round ? owner.worth.count : 0;
    const cost = Math.max(0, Number((MKH.data.card(asset.code) || {}).cost) || 0);
    const count = Math.min(cost, Math.max(0, effect.most - taken));
    owner.resources += count;
    owner.worth = { round: table.round, count: taken + count };
    autoLog(
      table,
      owner.name + ': 자원 ' + count + '을(를) 얻었어요(인쇄된 비용 ' + cost + ' · 이번 라운드 ' + (taken + count) + '/' + effect.most + ').',
    );
  }

  /* ── 장수 한도 ── */
  function sameTitle(left, right) {
    const title = (code) => (MKH.data.card(code) || {}).name_en || nameOf(code);
    return left === right || title(left) === title(right);
  }

  /* 그 한도가 세는 카드인가: 특성이 적혀 있으면(가면 · 신발 · 침착 · 함정 · 딜레마) 그 특성 카드, 아니면 같은 이름. */
  function countsFor(limit, code) {
    return (other) => (limit.trait ? hasTraitCode(other, limit.trait) : sameTitle(other, code));
  }

  const attachCodes = (host) => (host.attach || host.attached || []).map((entry) => entry.code || entry);

  function codesInPlay(table) {
    const seats = seatList(table).flatMap((seat) => seat.play.concat(seat.threat).flatMap((item) => [item.code].concat(attachCodes(item))));
    return seats.concat(table.places.flatMap(attachCodes), table.enemies.flatMap(attachCodes));
  }

  /* 낸 이벤트 가운데 한도가 있는 것: table.playedLimits [{ code, seat, stamps }]. 공격마다는 그 공격(기록 줄 번호)으로 가른다. */
  function playStamp(table, span) {
    return span === '공격' ? 'a' + ((table.lastAttack || {}).logN || 0) : ONCE_STAMPS[span](table);
  }

  function playsCounted(table, seat, code, limit) {
    const stamp = playStamp(table, limit.span);
    return (table.playedLimits || []).filter(
      (one) => one.stamps[limit.span] === stamp && (!limit.perSeat || one.seat === seat.id) && countsFor(limit, code)(one.code),
    ).length;
  }

  function notePlayed(table, seat, code) {
    const spans = MKH.data
      .cardLimits(code)
      .filter((limit) => limit.kind === 'event')
      .map((limit) => limit.span);
    if (spans.length) {
      const stamps = Object.fromEntries(spans.map((span) => [span, playStamp(table, span)]));
      table.playedLimits = (table.playedLimits || []).concat({ code, seat: seat.id, stamps });
    }
  }

  /* 한도의 종류마다 지금 몇 장인가. place 는 내 장소에 붙는 이벤트만(그 밖의 「장소마다」는 붙일 때 본다). */
  const LIMIT_COUNTS = {
    event: playsCounted,
    seat: (table, seat, code, limit) => seat.play.concat(seat.threat).filter((item) => countsFor(limit, code)(item.code)).length,
    all: (table, seat, code, limit) => codesInPlay(table).filter(countsFor(limit, code)).length,
    place: (table, seat, code, limit) => {
      const place = placeOf(table, seat.at);
      return place ? attachCodes(place).filter(countsFor(limit, code)).length : 0;
    },
  };
  const LIMIT_SPAN_WORDS = { 게임: '게임에', 라운드: '라운드에', 차례: '차례에', 단계: '단계에', 공격: '공격마다' };

  function limitWords(limit) {
    const what = limit.trait ? '[' + MKH.data.traitName(limit.trait) + '] 카드 ' : '';
    const where = {
      event: () => (limit.perSeat ? '조사자마다 ' : '모두 합쳐 ') + LIMIT_SPAN_WORDS[limit.span],
      seat: () => '조사자마다 판에',
      all: () => '모두 합쳐 판에',
      place: () => '장소마다',
    };
    return what + where[limit.kind]() + ' ' + limit.count + '장까지예요';
  }

  function limitReached(table, seat, code, kinds) {
    return autoOn(table)
      ? MKH.data.cardLimits(code).find((limit) => kinds.includes(limit.kind) && LIMIT_COUNTS[limit.kind](table, seat, code, limit) >= limit.count)
      : null;
  }

  /* 손에서 못 내는 까닭(카드 창의 붉은 줄 · 기록 줄). 비면 낼 수 있다. */
  function playLimit(table, seat, code) {
    const here = MKH.auto.onPlay(code).some((effect) => effect.op === 'attachPlayedHere');
    const limit = limitReached(table, seat, code, here ? ['event', 'all', 'place'] : ['event', 'seat', 'all']);
    return limit ? limitWords(limit) : '';
  }

  /* 카드 효과로 들어온 카드가 한도를 넘기면 막지 않고 알린다. */
  function tellOverLimit(table, seat, code) {
    const over = autoOn(table)
      ? MKH.data
          .cardLimits(code)
          .find((limit) => ['seat', 'all'].includes(limit.kind) && LIMIT_COUNTS[limit.kind](table, seat, code, limit) > limit.count)
      : null;
    if (over) {
      log(table, '알림 — ' + seat.name + ': 「' + nameOf(code) + '」은(는) ' + limitWords(over) + '. 넘친 것은 버려 주세요.');
    }
  }

  /* 폭로로 위협 영역 · 장소에 놓일 재앙이 이미 한도만큼 있으면 놓이지 못하고 버려진다. 버렸으면 true. */
  function overflowDiscarded(table, seat, item, kind) {
    const limit = limitReached(table, seat, item.code, [kind]);
    if (!limit) {
      return false;
    }
    autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」은(는) ' + limitWords(limit) + ' — 놓지 않고 버려요.');
    if (item.shown !== undefined) {
      dismissShown(table, item.shown);
    }
    return true;
  }

  /* 「판정마다 1장까지 올릴 수 있음」: 누가 올렸든 같은 이름을 센다. */
  function commitFull(table, code) {
    const limit = autoOn(table) && MKH.data.cardLimits(code).find((one) => one.kind === 'commit');
    const laid = limit ? committedCards(table).filter(([, other]) => other && sameTitle(other, code)).length : 0;
    return limit && laid >= limit.count ? '판정마다 모두 합쳐 ' + limit.count + '장까지만' : '';
  }

  /* 자산 · 적마다 한 장만 붙는 카드(맞춤형 탄약 · 사냥꾼의 표식 …): 이미 붙은 곳은 후보에서 뺀다. */
  function hostHasRoom(table, code) {
    const limit = autoOn(table) && MKH.data.cardLimits(code).find((one) => one.kind === 'host');
    return (host) => !limit || attachCodes(host || {}).filter(countsFor(limit, code)).length < limit.count;
  }
