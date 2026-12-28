  /* ── 조각 07_cards.js — 주요목적의 목표 · 카드 옮기기 · 뒷면 카드 · 뒷면 고르기 ── */
  /* ── 주요목적의 목표(구문 「목표: …」 — 12-17 00:17 망령 「단서 외의 주요 목적 진행도 검토」) ──
     목표를 이루면 자동 처리가 켜진 동안 주요목적을 넘긴다(넘기면 구문 · 뒷면 고르기는 손으로 넘길 때와 같이). 마지막 장이면 알림만.
     장소 이름은 판에 그 이름의 장소가 하나일 때만 본다(확실할 때만). 한 장의 목표는 한 번만(table.objectiveDone). */
  function englishName(code) {
    const card = MKH.data.card(code) || {};
    return String(card.name_en || card.name || '')
      .toLowerCase()
      .replace(/^the /, '');
  }

  function namedPlaces(table, name) {
    if (/^\d{5}/.test(name)) {
      return table.places.filter((place) => name.split('|').includes(place.code));
    }
    const wanted = name.toLowerCase().replace(/^the /, '');
    return table.places.filter((place) => englishName(place.code) === wanted);
  }

  function onlyPlace(table, name) {
    const found = namedPlaces(table, name);
    return found.length === 1 ? found[0] : null;
  }

  /* 지금 주요목적이 「둘레 단서」 목표로 이 장소를 가리키면 그 목표(장소 창의 둘레 단서 칸). */
  function aroundGoal(table, code) {
    const act = table.act.codes[table.act.at];
    return (act && MKH.auto.objectives(act).find((goal) => goal.goal === '둘레 단서' && goal.name === code)) || null;
  }

  /* 목표에 적힌 카드인가: 영어 이름이나 카드 번호(판이 여럿이면 「|」). */
  function goalNames(goal, code) {
    return /^\d{5}/.test(goal.name) ? goal.name.split('|').includes(code) : englishName(code) === goal.name.toLowerCase().replace(/^the /, '');
  }

  const OBJECTIVE_MET = {
    쓰러뜨리면: (table, goal, event) => Boolean(event.defeated) && goalNames(goal, event.defeated),
    들어오면: (table, goal, event) => Boolean(event.entered) && goalNames(goal, event.entered),
    '단서 없음': (table, goal) => {
      const place = onlyPlace(table, goal.name);
      return Boolean(place && place.revealed && !place.clues);
    },
    '모두 그 장소': (table, goal) => {
      const place = onlyPlace(table, goal.name);
      const standing = standingSeats(table);
      return Boolean(place && standing.length && standing.every((seat) => seat.at === place.uid) && (!goal.noClues || !place.clues));
    },
    '모두 후퇴': (table) =>
      seatList(table).length > 0 && seatList(table).every((seat) => seat.defeated) && seatList(table).some((seat) => seat.defeated === 'resign'),
    '단서 모이면 바로': (table) =>
      actNeed(table) > 0 && standingSeats(table).reduce((sum, seat) => sum + seat.clues, 0) + (table.act.clues || 0) >= actNeed(table),
    '단서 낼 곳': () => false,
    '단서 낼 특성': () => false,
    조건: (table, goal, event, deckName) => objectiveConds(table, goal, event, deckName),
    /* 12-20 창궐을 억제하라(깨어난 악몽): 감염된 장소가 하나도 없으면(room/state 0799_more_hooks.js). */
    '감염 없음': (table) => Boolean(table.infest) && !infestedPlaces(table).length,
    /* 12-20 생명과 죽음의 의식 「희생된 민간인이 4[인원] 이상이면 넘긴다」 — 탁자 수치 칸. */
    수치: (table, goal) => {
      const counter = (table.counters || []).find((item) => item.name === goal.name);
      return Boolean(counter) && counter.value >= goal.count * (goal.per ? Math.max(1, table.order.length) : 1);
    },
    '둘레 단서': (table, goal) => {
      const place = table.places.find((one) => one.code === goal.name);
      return Boolean(place) && (place.around || 0) >= goal.count * (goal.per ? Math.max(1, table.order.length) : 1);
    },
  };

  /* 12-19 망령 「마지막 주요사건의 「고대의 존재를 쓰러뜨리면 결말」」: 주요사건 카드에도 목표를 둘 수 있다 — 그때는 주요목적이 이미 치워져 있다.
     「목표: … → 결말 Rn」은 넘기지 않고 결말을 적어 둔다. 12-22 「차례대로 전부」: 목표 줄은 여럿 둘 수 있고(하나라도 이루면), 주요사건도 결말이 없는 목표면 넘긴다. */
  function checkObjective(table, event = {}) {
    sweepTally(table);
    eachAct(table, () => checkDeckObjective(table, 'act', event));
    checkDeckObjective(table, 'agenda', event);
    checkPlaceObjectives(table, event);
    syncRoads(table);
    foeCluesToDoom(table);
    hollowCapCheck(table);
  }

  const goalWords = (goal) => (goal.goal === '조건' ? '' : '(' + goal.goal + (goal.name ? ' ' + goal.name : '') + ')');

  function checkDeckObjective(table, deck, event) {
    const pile = table[deck];
    const code = pile && pile.codes[pile.at];
    if (!code || pile.done || !autoOn(table) || table.objectiveDone === code) {
      return;
    }
    const goal = MKH.auto.objectives(code).find((one) => OBJECTIVE_MET[one.goal](table, one, event, deck));
    if (!goal) {
      return;
    }
    table.objectiveDone = code;
    if (goal.resolution) {
      table.resolution = '결말 ' + goal.resolution;
      autoLog(
        table,
        '「' +
          nameOf(code) +
          '」의 목표를 이뤘어요' +
          goalWords(goal) +
          ' — 결말 ' +
          goal.resolution +
          '(으)로 가요. 안내서의 결말을 읽고 「시나리오 끝내기」로 정산해 주세요.',
      );
      return;
    }
    if (goal.goal === '단서 모이면 바로') {
      payClues(table, payDefault(table));
    }
    advance(table, deck);
    autoLog(table, threadWord(deck) + ' 「' + nameOf(code) + '」의 목표를 이뤄' + goalWords(goal) + ' 다음 장으로 넘겼어요.');
  }

  /* 「단서 낼 곳」 목표가 있으면 그 장소(판에 하나일 때) — 그 장소의 조사자만 단서를 낸다. 없으면 null. */
  function payPlace(table) {
    const goal = payGoal(table, '단서 낼 곳');
    return goal ? onlyPlace(table, goal.name) : null;
  }

  function payGoal(table, word) {
    const code = table.act.codes[table.act.at];
    return code && MKH.auto.objectives(code).find((goal) => goal.goal === word);
  }

  /* 12-22 「[항구] 장소의 조사자가 단서를 낸다」 — 「목표: 단서 낼 특성 Port」(「아닌 …」이면 그 특성이 아닌 장소). */
  function canPay(table, seat) {
    const place = payPlace(table);
    const kind = payGoal(table, '단서 낼 특성');
    const here = placeOf(table, seat.at);
    const fits = !kind || (Boolean(here) && kind.name.split('|').some((trait) => hasTrait(here, trait)) !== kind.not);
    return (!place || seat.at === place.uid) && fits && !ruleBan(table, seat, '단서 쓰기');
  }

  /* 주요사건 · 주요목적을 다음 장으로. 주요사건이 넘어가면 그 위의 파멸을 치운다. */
  /* 주요목적에 필요한 단서(조사자당이면 인원만큼 곱한다). 적히지 않았으면 0. */
  function actNeed(table) {
    const card = MKH.data.card(table.act.codes[table.act.at]) || {};
    return (card.clues || 0) * (card.clues_fixed ? 1 : Math.max(1, table.order.length));
  }

  /* 12-09 망령 「단서 지불 버튼 만들어서 ui 띄워야지」: 조사자마다 낼 만큼(pay — { 자리 id: 수 })을 덜어 주요목적에 올린다. 가진 것보다 많이는 못 낸다. */
  function payClues(table, pay) {
    if (payBlocker(table)) {
      log(
        table,
        '알림 — 「' + nameOf(table.act.codes[table.act.at]) + '」: ' + MKH.data.traitName(payBlocker(table)) + ' 적이 판에 있어 단서를 낼 수 없어요.',
      );
      return false;
    }
    const parts = [];
    seatList(table)
      .filter((seat) => canPay(table, seat))
      .forEach((seat) => {
        const paid = Math.min(seat.clues, Math.max(0, pay[seat.id] || 0));
        if (paid) {
          seat.clues -= paid;
          table.act.clues = (table.act.clues || 0) + paid;
          parts.push(seat.name + ' ' + paid);
        }
      });
    log(
      table,
      '단서 지불: ' +
        (parts.join(' · ') || '없음') +
        ' — 주요목적에 ' +
        (table.act.clues || 0) +
        (actNeed(table) ? ' / ' + actNeed(table) : '') +
        '.',
    );
    return true;
  }

  /* 12-19 외부 신들의 전쟁 주요목적 1: 「단서 지불 막기: 특성 적 X」 — 그 특성의 적이 판에 있으면 X(영어 특성), 아니면 ''. */
  function payBlocker(table) {
    const code = table.act.codes[table.act.at];
    const rule = code && MKH.auto.payBlock(code);
    return rule && table.enemies.some((enemy) => hasTraitCode(enemy.code, rule.trait)) ? rule.trait : '';
  }

  /* 지불 창의 처음 값: 모자란 만큼을 차례 순서대로 가진 것에서 채운다. */
  function payDefault(table) {
    let left = Math.max(0, actNeed(table) - (table.act.clues || 0));
    const pay = {};
    seatList(table)
      .filter((seat) => canPay(table, seat))
      .forEach((seat) => {
        pay[seat.id] = Math.min(seat.clues, left);
        left -= pay[seat.id];
      });
    return pay;
  }

  /* ── 카드 옮기기(12-17 06:57 망령 「조작 자유도도 대폭 개선하고. 수동처리 하려면 이거저거 할 수 있어야지」) ──
     어디에 있든(따로 둔 카드 · 승점 더미 · 조우 덱 · 조우 버린 더미 · 시나리오 더미 · 판의 적 · 보유 카드) 한 장을 꺼내(MOVE_FROM)
     어디로든(손 · 플레이 · 위협 영역 · 조사자 덱 · 조우 덱 위/밑/섞기 · 조우 버린 더미 · 따로 두기 · 승점 더미 · 게임에서 빼기 · 적으로 출현 · 장소에 부착 · 판에 장소로) 놓는다(MOVE_TO).
     src = { from, index, name, uid, code }, arg = 조사자 id · 장소 uid · [줄, 칸]. */
  const MOVE_FROM = {
    aside: (table, src) => table.aside.splice(src.index, 1)[0],
    victory: (table, src) => table.victory.splice(src.index, 1)[0],
    deck: (table, src) => table.enc.deck.splice(src.index, 1)[0],
    discard: (table, src) => table.enc.discard.splice(src.index, 1)[0],
    pile: (table, src) => pileOf(table, src.name).splice(src.index, 1)[0],
    collection: (table, src) => src.code,
    hollow: (table, src) => {
      const one = (table.hollows || []).find((entry) => entry.uid === src.uid);
      table.hollows = (table.hollows || []).filter((entry) => entry !== one);
      return one ? one.code : '';
    },
    /* 12-22 추격 영역의 적도 어디로든. */
    pursuit: (table, src) => {
      const enemy = (table.pursuit || [])[src.index];
      table.pursuit = (table.pursuit || []).filter((one) => one !== enemy);
      shedAttached(table, enemy);
      return enemy ? enemy.code : '';
    },
    enemy: (table, src) => {
      const enemy = table.enemies.find((item) => item.uid === src.uid);
      if (!enemy) {
        return '';
      }
      rememberSpot(table, enemy);
      freeSeals(table, enemy);
      shedAttached(table, enemy);
      shedSwarm(table, enemy);
      table.enemies = table.enemies.filter((item) => item !== enemy);
      return enemy.code;
    },
    /* 12-20 16:05 망령 「일단 계속 해」(손 조작 빈 곳): 조사자의 손 · 버린 더미 · 덱 · 플레이/위협 영역의 카드와 판의 장소도 어디로든 —
       남에게 넘기기 · 조우 덱에 섞기 · 승점 더미 · 게임에서 빼기 · 시나리오 더미. */
    /* 12-22 21:29 망령 「직접 처리 … 조작으로 다 할 수 있는건지」: 붙은 카드 · 공개한 카드 · 따로 덱(밑 카드)도 어디로든(0798_manual_hands). */
    placeAttached: takePlaceAttached,
    hostAttached: takeHostAttached,
    threadAttached: takeThreadAttached,
    shown: pullShown,
    sideDeck: takeSideDeck,
    seatHand: (table, src) => table.seats[src.seat].hand.splice(src.index, 1)[0],
    seatDiscard: (table, src) => table.seats[src.seat].discard.splice(src.index, 1)[0],
    seatDeck: (table, src) => table.seats[src.seat].deck.splice(src.index, 1)[0],
    zone: (table, src) => {
      const item = liftZoneItem(table, table.seats[src.seat], src.zone, src.uid);
      if (item) {
        table.bag.push(...(item.sealed || []));
        shedAttached(table, item);
      }
      return item ? item.code : '';
    },
    side: (table, src) => {
      table.agendaSide = (table.agendaSide || []).filter((one) => one.uid !== src.uid);
      return src.code;
    },
    place: (table, src) => {
      const place = placeOf(table, src.uid);
      return place ? liftPlace(table, place).code : '';
    },
  };

  /* 영역에서 카드 하나를 들어낸다(영구 카드는 떠나지 않는다 — 알리고 null). */
  function liftZoneItem(table, seat, zone, uid) {
    const item = zoneItem(seat, zone, uid);
    if (!item) {
      return null;
    }
    if (isPermanent(item.code)) {
      refusePermanent(table, item.code);
      return null;
    }
    seat[zone] = seat[zone].filter((one) => one !== item);
    return item;
  }

  /* 플레이 · 위협 영역의 카드를 다른 조사자의 영역으로 그대로(토큰 · 피해 · 봉인 · 붙은 카드 · 소진 그대로 — 「협동」 · 넘겨주기). */
  function passZoneItem(table, src, dest, seatId) {
    const from = table.seats[src.seat];
    const item = liftZoneItem(table, from, src.zone, src.uid);
    if (!item) {
      return;
    }
    const to = table.seats[seatId];
    to[dest].push(lendItem(item, from, to));
    moveLog(
      table,
      from.name +
        '의 ' +
        ZONE_WORDS[src.zone] +
        '에서 「' +
        nameOf(item.code) +
        '」을(를) ' +
        to.name +
        '의 ' +
        ZONE_WORDS[dest] +
        '(으)로 옮겼어요.',
      item.code,
    );
  }

  const MOVE_FROM_WORDS = {
    aside: '따로 둔 카드',
    victory: '승점 더미',
    deck: '조우 덱',
    discard: '조우 버린 더미',
    pile: '시나리오 더미',
    collection: '보유 카드',
    hollow: '공허',
    enemy: '판',
    seatHand: (table, src) => table.seats[src.seat].name + '의 손',
    seatDiscard: (table, src) => table.seats[src.seat].name + '의 버린 더미',
    seatDeck: (table, src) => table.seats[src.seat].name + '의 덱',
    zone: (table, src) => table.seats[src.seat].name + '의 ' + ZONE_WORDS[src.zone],
    place: '판(장소)',
    side: '주요사건 옆',
    placeAttached: (table, src) => '「' + placeWord(placeOf(table, src.uid)) + '」',
    hostAttached: (table, src) => '「' + nameOf(cardHost(table, src.host).code) + '」',
    threadAttached: '주요사건 · 주요목적',
    shown: '공개한 카드',
    sideDeck: (table, src) => table.seats[src.seat].name + '의 ' + src.name,
  };

  const MOVE_TO = {
    /* 12-20 16:24 추격 영역(잊힌 시대 · 헴록 베일 — 0799 toPursuit). */
    pursuit: (table, code) => codeToPursuit(table, code),
    /* 12-22 21:29: 덱 맨 위 · 맨 밑 n장 사이에 섞기(「조우 덱 맨 밑 10장에 섞는다」) · 뒷면 적으로. */
    mixIn: mixIntoDeck,
    turned: (table, code, placeUid, src) => {
      const enemy = facedownFoe(table, code, { at: placeUid, owner: src.seat });
      engageIfAlone(table, enemy);
      return '「' + placeWord(placeOf(table, placeUid)) + '」(뒷면 적 — 전투 1 · 체력 1 · 회피 1 · 피해 1)';
    },
    /* 12-20 16:28 망령 「시나리오 조작도 검토」: 바꿔 쓰는 장(요스의 심연 3g · 죄의 대가 1a 다른 판 …) · 특수 주요사건(다시 헴록 베일로!)을 덱에 넣기. */
    /* 「X 를 Y 로 바꾼다」(장소 갈아 끼우기): 같은 자리 · 같은 장소로 카드만 — 조사자 · 적 · 단서 · 붙은 카드는 그대로, 원래 카드는 따로 둔다. */
    replace: (table, code, placeUid) => {
      const place = placeOf(table, placeUid);
      if (!place) {
        table.aside.push(code);
        return '따로 둔 카드(바꿀 장소가 없어요)';
      }
      const before = place.code;
      place.code = code;
      delete place.revealDone;
      table.aside.push(before);
      return '판의 「' + nameOf(before) + '」 자리(원래 카드는 따로 둠 — 단서 · 토큰은 그대로)';
    },
    agendaNext: (table, code) => threadInsert(table, 'agenda', code),
    actNext: (table, code) => threadInsert(table, 'act', code),
    agendaSwap: (table, code) => threadSwap(table, 'agenda', code),
    actSwap: (table, code) => threadSwap(table, 'act', code),
    hand: (table, code, seatId) => table.seats[seatId].hand.push(code) && table.seats[seatId].name + '의 손',
    play: (table, code, seatId) => {
      putInPlay(table, table.seats[seatId], playItem(table, code));
      return table.seats[seatId].name + '의 플레이 영역';
    },
    threat: (table, code, seatId) => {
      table.seats[seatId].threat.push({ uid: nextUid(table), code, exhausted: false, tokens: 0 });
      return table.seats[seatId].name + '의 위협 영역';
    },
    seatDeck: (table, code, seatId) => {
      table.seats[seatId].deck = shuffle(table.seats[seatId].deck.concat(code));
      return table.seats[seatId].name + '의 덱(섞음)';
    },
    hollow: (table, code, seatId) => {
      addHollow(table, table.seats[seatId], code);
      return table.seats[seatId].name + '의 공허';
    },
    /* 12-20 「덱 맨 위에 놓는다」 · 「원하는 순서로 되돌린다」(조사자 덱 — 섞지 않고). */
    seatDeckTop: (table, code, seatId) => table.seats[seatId].deck.unshift(code) && table.seats[seatId].name + '의 덱 맨 위',
    seatDeckBottom: (table, code, seatId) => table.seats[seatId].deck.push(code) && table.seats[seatId].name + '의 덱 맨 밑',
    seatDiscard: (table, code, seatId) => {
      table.seats[seatId].discard.push(code);
      return table.seats[seatId].name + '의 버린 더미';
    },
    deckTop: (table, code) => table.enc.deck.unshift(code) && '조우 덱 맨 위',
    deckBottom: (table, code) => table.enc.deck.push(code) && '조우 덱 맨 밑',
    deckShuffle: (table, code) => {
      table.enc.deck = shuffle(table.enc.deck.concat(code));
      return '조우 덱(섞음)';
    },
    discard: (table, code) => table.enc.discard.push(code) && '조우 버린 더미',
    aside: (table, code) => table.aside.push(code) && '따로 둔 카드',
    victory: (table, code) => table.victory.push(code) && '승점 더미',
    agendaAttach: (table, code) => attachToThread(table, 'agenda', code) && '주요사건에 붙임',
    actAttach: (table, code) => attachToThread(table, 'act', code) && '주요목적에 붙임',
    cardAttach: moveToCard,
    gone: () => '게임 밖(빼기)',
    /* 12-20 15:56 망령 「없으면 진행이 불가하거나 … 수동 조작이 불가한 것들」: 시나리오 더미(단서 덱 · 크툴루 덱 · 탐사 덱 · 테켈리리 …)로 — 맨 위 · 맨 밑 · 섞기. */
    pileTop: (table, code, name) => pileOf(table, name).unshift(code) && '더미 「' + name.replace(/_/g, ' ') + '」 맨 위',
    pileBottom: (table, code, name) => pileOf(table, name).push(code) && '더미 「' + name.replace(/_/g, ' ') + '」 맨 밑',
    pileShuffle: (table, code, name) => {
      const codes = pileOf(table, name);
      codes.splice(0, codes.length, ...shuffle(codes.concat(code)));
      return '더미 「' + name.replace(/_/g, ' ') + '」(섞음)';
    },
    spawn: (table, code, placeUid) => {
      const place = placeOf(table, placeUid);
      const enemy = { uid: nextUid(table), code, damage: 0, exhausted: false, at: placeUid, engaged: '' };
      table.enemies.push(enemy);
      engageIfAlone(table, enemy);
      return '「' + placeWord(place) + '」(적으로 출현)';
    },
    /* 12-22 10:50 장소 밑에 뒷면으로(장소 밑에 카드를 까는 시나리오 — 079996_under). */
    under: (table, code, placeUid) => {
      const place = placeOf(table, placeUid);
      place.under = (place.under || []).concat(code);
      return '「' + placeWord(place) + '」 밑(뒷면)';
    },
    vehicle: (table, code, placeUid) => {
      putVehicle(table, code, placeUid);
      return '「' + placeWord(placeOf(table, placeUid)) + '」(탑승물로)';
    },
    attach: (table, code, placeUid) => {
      const place = placeOf(table, placeUid);
      place.attach = (place.attach || []).concat(code);
      return '「' + placeWord(place) + '」에 부착';
    },
    board: (table, code, cell) => {
      table.places.push(newPlace(table, code, cell[0], cell[1]));
      settleBoard(table);
      return '판(장소로)';
    },
  };

  /* 손으로 「덱에 섞기」도 빈 덱이면 하지 않는다(FAQ 1.13 — 맨 위 · 맨 밑으로는 놓인다). */
  function moveMixBarred(table, src, dest, arg) {
    const [kind, id] = dest === 'mixIn' ? arg.key.split(':') : [{ seatDeck: 'seat', deckShuffle: 'enc' }[dest], arg];
    return (kind === 'seat' || kind === 'enc') && mixBarred(table, kind === 'seat' ? table.seats[id] : null, [src.code]);
  }

  const OWN_PILES = ['hand', 'seatDeck', 'seatDeckTop', 'seatDeckBottom', 'seatDiscard'];

  function moveCard(table, src, dest, arg) {
    if (src.from === 'zone' && ZONE_WORDS[dest]) {
      passZoneItem(table, src, dest, arg);
      return;
    }
    /* 12-20 16:24 판의 적을 추격 영역으로: 피해 · 파멸을 남긴 채(새 적으로 만들지 않는다). */
    if (src.from === 'enemy' && dest === 'pursuit') {
      toPursuit(table, src.uid);
      return;
    }
    if (moveMixBarred(table, src, dest, arg)) {
      return;
    }
    /* 들어내기 전에 이름을 적어 둔다(손 · 덱의 자리가 바뀐다). */
    const word = MOVE_FROM_WORDS[src.from];
    const from = typeof word === 'function' ? word(table, src) : word;
    const code = MOVE_FROM[src.from](table, src);
    if (!code) {
      return;
    }
    /* 사람이 조사자의 손 · 덱 · 버린 더미로 옮긴 이야기 카드는 그 조사자의 카드로 친다(게임에서 저절로 빼지 않게 — 0753_owner.js). */
    if (OWN_PILES.includes(dest)) {
      ownCards(table.seats[arg], [code]);
    }
    const where = MOVE_TO[dest](table, code, arg, src);
    moveLog(table, from + '에서 「' + nameOf(code) + '」을(를) ' + where + '(으)로 옮겼어요.', code);
  }

  /* 지금 장 바로 다음에 넣는다(넘기면 그 장이 나온다). 덱이 없으면 따로 둔다. */
  function threadInsert(table, deckName, code) {
    const deck = table[deckName];
    if (!deck || !deck.codes) {
      table.aside.push(code);
      return '따로 둔 카드(그 덱이 없어요)';
    }
    deck.codes.splice(deck.at + 1, 0, code);
    return threadWord(deckName) + ' 덱의 다음 장';
  }

  /* 지금 장을 그 카드로 바꾸고 원래 장은 따로 둔다 — 파멸 · 낸 단서 · 자원은 그대로. */
  function threadSwap(table, deckName, code) {
    const deck = table[deckName];
    if (!deck || !deck.codes || !deck.codes.length) {
      table.aside.push(code);
      return '따로 둔 카드(그 덱이 없어요)';
    }
    const before = deck.codes[deck.at];
    deck.codes[deck.at] = code;
    ['done', 'fork', 'forkMates'].forEach((key) => delete deck[key]);
    table.aside.push(before);
    return '지금 ' + threadWord(deckName) + '(「' + nameOf(before) + '」은(는) 따로 둠)';
  }

  /* 덱의 마지막 장이어도 뒷면의 갈림이 따로 둔 다음 장으로 이어지나. */
  function flipGoesOn(code) {
    return MKH.auto.flipBranches(code).some((branch) => branch.options.some((option) => (option.does || '').includes('다음 장 ')));
  }

  /* 주요사건 · 주요목적을 그 장으로 바로(「agenda 2a 로 곧바로 넘긴다(1b 는 처리하지 않는다)」 · 잘못 넘긴 것 고치기) — 뒷면 일은 하지 않는다. */
  function jumpThread(table, deckName, at) {
    turnThread(table, deckName, at);
    log(table, threadWord(deckName) + '을 「' + nameOf(table[deckName].codes[table[deckName].at]) + '」(으)로 바로 옮겼어요(뒷면 일은 하지 않음).');
  }

  function turnThread(table, deckName, at) {
    const deck = table[deckName];
    ['done', 'fork', 'forkMates'].forEach((key) => delete deck[key]);
    deck.at = Math.max(0, Math.min(deck.codes.length - 1, at));
    deck.clues = 0;
    deck.res = 0;
    delete deck.limitBy;
    if (isAgendaDeck(deckName)) {
      deck.doom = 0;
    }
  }

  /* 12-17 05:16 팀원 제보 「조우 덱에 맨 위 카드 버리는 기능도 하나 넣죠?」: 조우 덱 맨 위 n장을 버린 더미로(무엇을 버렸는지 기록에). */
  function discardEncounterTop(table, count) {
    const thrown = table.enc.deck.splice(0, count);
    table.enc.discard.push(...thrown);
    return moveLog(
      table,
      thrown.length ? '조우 덱 맨 위 ' + thrown.map((code) => '「' + nameOf(code) + '」').join(' · ') + '을(를) 버렸어요.' : '조우 덱이 비었어요.',
      thrown[0] || '',
    );
  }

  /* 잘못 넘긴 장을 되돌린다(앞 장으로). 파멸 · 낸 단서는 0 에서 다시 — 손으로 맞춘다. */
  function retreat(table, deckName) {
    const deck = table[deckName];
    if (unFork(deck)) {
      log(table, '「' + nameOf(deck.codes[deck.at]) + '」을(를) 다시 앞면으로 돌렸어요.');
      return;
    }
    if (deck.done) {
      delete deck.done;
      log(table, threadWord(deckName) + ' 마지막 장 「' + nameOf(deck.codes[deck.at]) + '」을(를) 다시 앞면으로 돌렸어요.');
      return;
    }
    if (deck.at > 0) {
      deck.at -= 1;
      log(table, threadWord(deckName) + '을 앞 장 「' + nameOf(deck.codes[deck.at]) + '」(으)로 되돌렸어요.');
    }
  }

  /* 12-17 00:19 망령 「마지막 장 넘기는 기능이 안 된 듯」 · 「다음 장 눌러도 아무 반응 없는 데」: 마지막 장은 넘길 다음 장이 없어 아무 일도 없었다 —
     마지막 장은 뒤집는다(deck.done — 칸에 뒷면 그림, 넘기면 구문 · 뒷면 고르기는 같이). 결말은 「시나리오 끝내기」로. 「이전 장」이 먼저 다시 앞면으로. */
  /* 12-19 20:16 망령 「주요 사건이나 주요 목적에 카드를 붙이는 기능이 미구현」 · 「던위치에 첫 등장하는 기믹이 먹통이고 그냥 위협 영역에 뜹니다」(아포고몬의 빛 · 납치당하다!):
     주요사건 · 주요목적 덱의 지금 장에 붙은 카드 = deck.attached [{ uid, code, owner }]. 그 장이 넘어가면 버린다(주인이 있으면 주인의 버린 더미, 없으면 조우 버린 더미).
     주요사건 옆(agendaSide — 장이 넘어가도 남는 카드)과는 다른 자리다. */
  function attachToThread(table, deckName, code, owner = '') {
    const deck = table[deckName];
    if (!deck || !deck.codes || !deck.codes.length) {
      return false;
    }
    deck.attached = (deck.attached || []).concat({ uid: nextUid(table), code, owner });
    moveLog(table, '「' + nameOf(code) + '」을(를) ' + threadWord(deckName) + ' 「' + nameOf(deck.codes[deck.at]) + '」에 붙였어요.', code);
    return true;
  }

  /* 붙은 카드 하나 — { deckName, item } 또는 null. */
  function threadAttached(table, uid) {
    for (const deckName of threadDecks(table)) {
      const item = (table[deckName].attached || []).find((entry) => entry.uid === uid);
      if (item) {
        return { deckName, item };
      }
    }
    return null;
  }

  function threadDecks(table) {
    return ['agenda', 'act']
      .concat((table.tracks || []).map((track) => track.deck))
      .filter((name, index, all) => table[name] && all.indexOf(name) === index);
  }
  /* 지금 펴 둔 주요사건 · 주요목적 장들의 카드 번호(갈래로 나뉜 덱도). */
  function threadsNow(table) {
    return threadDecks(table)
      .map((name) => table[name])
      .concat((table.acts || []).map((one) => one.deck))
      .filter((deck) => deck && !deck.done)
      .map((deck) => (deck.codes || [])[deck.at])
      .filter(Boolean);
  }

  /* 붙은 카드를 뗀다: to = 'discard'(주인 · 조우 버린 더미) · 'threat'(그 조사자의 위협 영역) · 다른 덱 이름(그 장에 붙이기). */
  function leaveThread(table, uid, to, seatId = '') {
    const found = threadAttached(table, uid);
    if (!found) {
      return;
    }
    const deck = table[found.deckName];
    deck.attached = deck.attached.filter((entry) => entry !== found.item);
    const code = found.item.code;
    const seat = table.seats[seatId];
    if (to === 'threat' && seat) {
      seat.threat.push({ uid: nextUid(table), code, exhausted: false, tokens: 0 });
      moveLog(table, seat.name + ': ' + threadWord(found.deckName) + '에 붙어 있던 「' + nameOf(code) + '」을(를) 위협 영역에 놓았어요.', code, {
        seat,
      });
    } else if (to !== 'discard' && table[to]) {
      deck.attached = deck.attached || [];
      attachToThread(table, to, code, found.item.owner);
    } else {
      discardThreadCard(table, found.item);
      moveLog(table, threadWord(found.deckName) + '에 붙어 있던 「' + nameOf(code) + '」을(를) 버렸어요.', code);
    }
  }

  function discardThreadCard(table, item) {
    const owner = table.seats[item.owner];
    (owner ? owner.discard : table.enc.discard).push(item.code);
  }

  /* 장이 넘어가면 그 장에 붙은 카드는 버린다. */
  function shedThreadAttached(table, deckName) {
    const attached = table[deckName].attached || [];
    if (!attached.length) {
      return;
    }
    attached.forEach((item) => discardThreadCard(table, item));
    table[deckName].attached = [];
    moveLog(
      table,
      threadWord(deckName) + '이 넘어가 붙어 있던 카드를 버렸어요 — ' + attached.map((item) => '「' + nameOf(item.code) + '」').join(', ') + '.',
    );
  }

  function advance(table, deckName) {
    if (advanceTrack(table, deckName)) {
      return;
    }
    const deck = table[deckName];
    if (deck.fork) {
      log(table, '알림 — ' + threadWord(deckName) + '의 다음 장이 갈려요. 「다음 장 고르기」로 먼저 골라 주세요.');
      return;
    }
    notePaid(table, deckName);
    if (threadWord(deckName) === '주요목적') {
      happen('주요목적 넘어감', { seat: table.active || table.order[0] });
    }
    if (deck.at >= deck.codes.length - 1 && !deck.done) {
      const code = deck.codes[deck.at];
      deck.done = true;
      log(
        table,
        threadWord(deckName) +
          ' 마지막 장 「' +
          nameOf(code) +
          '」을(를) 뒤집었어요. ' +
          ((deckName === 'act' && (table.acts || []).length) || flipGoesOn(code)
            ? '뒷면대로 처리해 주세요.'
            : '뒷면대로 처리하고 「시나리오 끝내기」로 결말을 적어 주세요.'),
      );
      markFlipShow(table, code, deckName);
      enterBack(table, code);
      flipEffects(table, code);
      askFlip(table, code);
      if (deckName === 'act') {
        finishActTrack(table, code);
      }
      return;
    }
    if (deck.at < deck.codes.length - 1) {
      happen('장 떠남', { items: (deck.attached || []).map((one) => ({ code: one.code, thread: deckName })), seat: table.active || table.order[0] });
      shedThreadAttached(table, deckName);
      deck.at += 1;
      if (deckName === 'agenda') {
        endFirstAgenda(table);
      }
      /* 12-17 08:43: 「넘길 때 파멸 이어 가기」 주요사건(잊혀진 섬 · 09502 …)은 파멸을 다음 장으로 옮긴다. */
      if (isAgendaDeck(deckName) && deck.doom && MKH.auto.doomCarry(deck.codes[deck.at - 1])) {
        log(table, '「' + nameOf(deck.codes[deck.at - 1]) + '」의 파멸 ' + deck.doom + '개를 다음 주요사건으로 옮겼어요.');
      } else if (isAgendaDeck(deckName)) {
        deck.doom = 0;
      }
      deck.clues = 0;
      deck.res = MKH.auto.resCarry(deck.codes[deck.at - 1]) ? deck.res || 0 : 0;
      delete deck.limitBy;
      const flipped = deck.codes[deck.at - 1];
      const forked = openFork(deck);
      log(
        table,
        forked
          ? '「' + nameOf(flipped) + '」을(를) 넘겼어요 — 다음 장이 갈려요. 뒷면 글을 보고 골라 주세요.'
          : threadWord(deckName) + '이 「' + nameOf(deck.codes[deck.at]) + '」(으)로 넘어갔어요.',
      );
      markFlipShow(table, flipped, deckName);
      enterBack(table, flipped);
      flipEffects(table, flipped);
      askFlip(table, flipped);
      /* 12-28 단추를 마구 눌러 본 시험(검은 별이 떠오른다): 뒷면의 일이 이 덱을 걷어 내면(「주요사건 덱 대신 주요목적」 — 0766_twin stepAgendaToAct) 다음 장이 없다 —
         둘째 덱(agenda2)을 넘길 때 여기서 멈춰 「다음 장」이 안 눌렸다. 덱이 그대로일 때만 새 장의 일을 한다. */
      if (!forked && table[deckName] === deck) {
        threadBegins(table, deckName);
      }
    }
  }

  /* 12-17 05:09 · 05:16 팀원 제보 「주요 사건이 넘어갈 때 강제로 주요 사건 문구를 띄우는 과정이 있어야」 · 「지 맘대로 넘겨버리니까 진행했을 때 뭐인지 알 방법이 없어서」
     · 05:38 망령 「자동화가 안 되면 수동으로 처리할 수 있게라도 뒷면 문구 창으로 띄워줘야」: 넘긴 카드를 적어 두면 모두의 화면이 그 뒷면 창을 한 번 연다(room/table.js offerFlipShow). */
  function markFlipShow(table, code, deckName) {
    table.flipShow = { code, deck: deckName, stamp: showStamp() };
  }

  /* ── 뒷면이 다른 카드인 주요사건 · 주요목적(12-17 01:11 망령 「한밤의 가면에 매우 중대한 찐빠 — 주요사건 뒷면이 적 카드인 경우는 감우가 전혀 인식을 못 했어요 …
     주요 사건 뒷면에 무언가 효과나 변환있는 것들 전체적 검토」) ──
     가면 쓴 사냥꾼(01121b) · 죽음의 악령 · 악마의 암초의 공포처럼 넘기면 적이 되는 카드는 그 적을 판에 들이고(출현은 조우 카드와 같은 길 — drawnEnemy),
     장소가 되는 카드(에스틀리 전시실 · 히브의 가로변식당 …)는 이어진 장소 옆 빈 칸에, 자산이 되는 카드는 적힌 장소(없으면 대표 조사자의 플레이 영역)에 놓는다.
     「이 카드를 다른 판과 바꾼다」(바꿔치기) 카드와 그 밖의 글은 알림으로 — 탁자는 뒷면 카드의 나머지 글을 하지 않는다. */
  const BACK_ENTERS = {
    enemy: (table, code, lead) => {
      /* 「출현 — 시작 장소」 · 「낚싯배가 있는 장소」처럼 읽지 못한 출현은 대표 조사자 자리에 두지 않고 고르게 한다. */
      const named = MKH.auto.spawnPlace(code);
      const readable =
        MKH.auto.spawnPick(code) || MKH.auto.spawnTrait(code) || (named && named.split(' or ').some((name) => placesNamed(table, name).length));
      if (/<b>Spawn<\/b>/.test(englishText(code)) && !readable && table.places.length) {
        table.enemies.push(
          askSpawn(table, { uid: nextUid(table), code, damage: 0, exhausted: false, at: '', engaged: '' }, table.places, '카드의 출현 글대로'),
        );
        return '「' + nameOf(code) + '」이(가) 판 밖에서 출현 장소를 기다려요';
      }
      const enemy = drawnEnemy(table, code, lead);
      table.enemies.push(enemy);
      return enemy.at ? '「' + nameOf(code) + '」이(가) 판에 나왔어요' : '「' + nameOf(code) + '」이(가) 판 밖에서 출현 장소를 기다려요';
    },
    location: (table, code, lead) => {
      const linked = table.places.find((place) => linkedPlaces(place.code, code));
      const near = linked || placeOf(table, lead && lead.at) || table.places[0];
      const cell = near ? cellsNear(table, near)[0] : [0, 0];
      const [row, col] = cell || [0, Math.max(0, ...table.places.map((place) => place.col)) + 1];
      table.places.push(newPlace(table, code, row, col));
      settleBoard(table);
      return '장소 「' + placeWord({ code }) + '」을(를) ' + (near ? '「' + placeWord(near) + '」 옆에' : '판에') + ' 놓았어요';
    },
    asset: (table, code, lead) => {
      const found = /into play (?:in|at) (?:the )?([^.]+?)(?:\.| with )/.exec(englishText(code));
      const places = found ? placesNamed(table, found[1]) : [];
      if (places.length === 1) {
        places[0].attach = (places[0].attach || []).concat(code);
        return '「' + nameOf(code) + '」을(를) 「' + placeWord(places[0]) + '」에 놓았어요';
      }
      if (!lead) {
        table.aside.push(code);
        return '「' + nameOf(code) + '」을(를) 따로 둔 카드에 두었어요';
      }
      putInPlay(table, lead, playItem(table, code));
      return '「' + nameOf(code) + '」을(를) ' + lead.name + '의 플레이 영역에 놓았어요';
    },
  };

  const BACK_SWAP = /Switch this card with/;

  /* 뒷면 글이 있는데 탁자가 읽은 줄(넘기면 · 넘기면 고르기 · 넘기면 맡기기)이 하나도 없으면, 손으로 할 일이 있다고 알린다. */
  function backNotice(table, code) {
    const card = MKH.data.card(code) || {};
    const read =
      MKH.auto.onFlip(code).length || MKH.auto.flipChoices(code).length || MKH.auto.flipGives(code).length || MKH.auto.flipBranches(code).length;
    if (card.back_text && !read) {
      log(table, '알림 — 「' + nameOf(code) + '」 뒷면 글을 처리해 주세요(주요사건 · 주요목적 칸의 카드를 눌러 뒷면을 봐요).');
    }
  }

  function englishText(code) {
    const card = MKH.data.card(code) || {};
    return String(card.text_en || card.text || '');
  }

  function enterBack(table, frontCode) {
    backNotice(table, frontCode);
    const back = MKH.data.card((MKH.data.card(frontCode) || {}).back_link || '');
    const enter = back && BACK_ENTERS[back.type_code];
    table.flippedIn = table.flippedIn || [];
    if (!enter || table.flippedIn.includes(back.code)) {
      return;
    }
    const swap = BACK_SWAP.test(englishText(back.code));
    if (swap && autoOn(table) && swapBystander(table, back.code)) {
      table.flippedIn.push(back.code);
      return;
    }
    if (!autoOn(table) || swap) {
      log(table, '알림 — 「' + nameOf(frontCode) + '」의 뒷면은 「' + nameOf(back.code) + '」 카드예요. 뒷면 카드의 글대로 판에 들여 주세요.');
      return;
    }
    table.flippedIn.push(back.code);
    const lead = table.seats[table.order[0]];
    autoLog(table, '「' + nameOf(frontCode) + '」 뒷면 — ' + enter(table, back.code, lead) + '. 뒷면 카드의 나머지 글은 카드를 눌러 확인해 주세요.');
  }

  /* ── 뒷면에서 하나 고르기(구문 「넘기면 고르기: …」) ──
     12-14 망령 「시나리오마다 있는 선택지들은 자동화 다 되있어?」 → 「할거 계속 해」: 주요사건 · 주요목적 뒷면의 선택지를 단추로 띄운다.
     탁자는 고르지 않는다 — 누른 선택지를 기록하고(table.choices — 끝내기 창의 메모로), 결말로 가는 선택지는 결말을 적어 두고(table.resolution),
     읽힌 일(모두 · 대표 조사자가 피해 · 공포)만 한다. 「손으로」 선택지는 기록만. 한 카드는 한 번만 고른다(table.flipChosen). */
  function askFlip(table, code) {
    MKH.auto
      .flipGives(code)
      .filter((card) => table.aside.includes(card))
      .forEach((card) => log(table, '알림 — 「' + nameOf(code) + '」 뒷면: 따로 둔 「' + nameOf(card) + '」을(를) 맡을 조사자를 골라 주세요.'));
    if (MKH.auto.flipChoices(code).length && !(table.flipChosen || []).includes(code)) {
      table.flipChoice = code;
      log(table, '알림 — 「' + nameOf(code) + '」 뒷면에서 하나를 골라 주세요(주요사건 · 주요목적 칸의 「뒷면 고르기」).');
    }
  }

  /* 선택지 단추의 글: 카드 뒷면 글의 「- 」 줄을 차례대로(한 줄에 「(또는)」으로 적힌 것은 나눠서). 줄 수가 안 맞으면 「선택지 n」. */
  function flipLabels(code) {
    const count = MKH.auto.flipChoices(code).length;
    const text = String((MKH.data.card(code) || {}).back_text || '').replace(/<[^>]+>/g, '');
    const listed = text
      .split('\n')
      .filter((line) => line.trim().startsWith('- '))
      .map((line) => line.trim().slice(2));
    const inline = (text.split('\n').find((line) => line.includes(' (또는) ')) || '').replace(/^.*?: /, '').split(' (또는) ');
    const found = [listed, inline].find((labels) => labels.length === count);
    return MKH.auto.flipChoices(code).map((option, index) => (found ? cleanLabel(found[index]) : '선택지 ' + (index + 1)));
  }

  /* 선택지 글의 기호 표기([combat])는 이름으로, 끝의 결말 표시((→결1) — 단추가 따로 적는다)는 뗀다. */
  function cleanLabel(label) {
    return MKH.text
      .plainName(label)
      .replace(/\s*\(→[^)]*\)\.?\s*$/, '')
      .trim();
  }

  function chooseFlip(table, optionIndex) {
    const code = table.flipChoice;
    const option = code ? MKH.auto.flipChoices(code)[optionIndex] : null;
    if (!option || option.effects.some((effect) => effect.op === 'unknown')) {
      return false;
    }
    const label = flipLabels(code)[optionIndex];
    table.flipChosen = (table.flipChosen || []).concat(code);
    table.choices = (table.choices || []).concat('「' + nameOf(code) + '」 — ' + label);
    delete table.flipChoice;
    log(table, '「' + nameOf(code) + '」 뒷면 — 고른 것: ' + label);
    const lead = table.seats[table.order[0]];
    const takers = option.all ? standingSeats(table) : option.lead && lead ? [lead] : [];
    takers.forEach((taker) => runEffects(table, taker, { code }, option.effects));
    if (option.resolution) {
      table.resolution = '결말 ' + option.resolution;
      log(table, '알림 — 결말 ' + option.resolution + '(으)로 가요. 안내서의 결말을 읽고 「시나리오 끝내기」로 정산해 주세요.');
    } else if (!takers.length) {
      log(table, '알림 — 고른 선택지의 일은 카드 뒷면 글대로 손으로 해 주세요.');
    }
    return true;
  }

  /* 잘못 연 뒷면 고르기를 거둔다(마지막 장의 선택지는 askFlip 을 그대로 부른다 — 내보낸 이름 openFlip). */
  function dismissFlip(table) {
    delete table.flipChoice;
  }

  /* 넘긴 주요사건 · 목적 카드 뒷면의 세팅 일(구문 「넘기면: …」)을 한다. 한 카드는 한 번만(되돌렸다 다시 넘겨도) — 모르는 줄이 있으면 손에 맡긴다. */
  /* 12-17 08:19 망령 「자동화 할만한건 하자」(캠페인 기록지를 보고 갈리는 뒷면): 「넘기면 갈림」이 있는 카드를 넘기면 table.flipBranch 에 적어 두고
     (모두의 뒷면 창에 물음과 답 단추 — 탁자는 고르지 않는다), 누른 답의 일을 세팅 일로 한다. 한 물음에 한 번. */
  function markFlipBranch(table, code) {
    if (MKH.auto.flipBranches(code).length && !(table.branchDone || []).some((done) => done.startsWith(code + ':'))) {
      table.flipBranch = { code, stamp: Date.now() + ':' + Math.random().toString(36).slice(2, 6) };
    }
  }

  function flipBranchRun(table, code, questionIndex, optionIndex) {
    const branch = MKH.auto.flipBranches(code)[questionIndex];
    const option = branch && branch.options[optionIndex];
    const key = code + ':' + questionIndex;
    table.branchDone = table.branchDone || [];
    if (!option || table.branchDone.includes(key)) {
      return;
    }
    table.branchDone.push(key);
    const left = MKH.auto.flipBranches(code).some((_, index) => !table.branchDone.includes(code + ':' + index));
    if (!left) {
      delete table.flipBranch;
    }
    log(table, '「' + nameOf(code) + '」 뒷면 — ' + branch.question + ' → ' + option.label);
    const steps = option.does ? MKH.auto.sceneSteps(option.does) : [];
    const unknown = steps.filter((step) => step.kind !== 'step');
    if (unknown.length) {
      log(table, '알림 — 고른 답의 일에 모르는 구문이 있어 손으로 해 주세요: ' + unknown[0].line);
      return;
    }
    const applied = steps.filter((step) => stepApplies(table, step));
    runSteps(table, code, applied);
    settleBoard(table);
    /* 답 뒤 괄호는 언제 고를 수 있는지의 설명이라 기록 제목에는 빼 둔다. */
    autoSteps(table, '「' + nameOf(code) + '」 뒷면(' + option.label.replace(/ \([^()]*\)$/, '') + ')', applied);
  }

  /* 12-22: 세팅 일을 차례로 — 그동안 어느 카드의 일인지 적어 둔다(「대표 조사자: 결정 …」의 띠 · 판정 차례 줄이 그 카드 이름으로 뜬다). */
  /* 제 기록 줄을 스스로 남긴 일(autoSteps 가 같은 말을 또 적지 않게). */
  const toldSteps = new WeakSet();

  function runSteps(table, code, steps) {
    const outer = table.stepFrom;
    table.stepFrom = code;
    steps.forEach((step) => {
      const lines = table.logN;
      SETUP_STEPS[step.op](table, step);
      toldSteps[table.logN > lines ? 'add' : 'delete'](step);
    });
    table.stepFrom = outer;
    if (!outer) {
      delete table.stepFrom;
    }
  }

  function flipEffects(table, code) {
    markFlipBranch(table, code);
    runThreadSteps(table, code, MKH.auto.onFlip(code), 'flipped', '뒷면');
    judgeBranches(table, code);
  }

  /* 이 장이 된 바로 뒤의 일(카드 줄 「이 장이 되면: …」). 갈리는 장은 고른 뒤에 온다. */
  function threadBegins(table, deckName) {
    const deck = table[deckName];
    const code = deck.codes[deck.at];
    runThreadSteps(table, code, MKH.auto.onBegin(code), 'begun', '준비');
  }

  /* 주요사건 · 목적 한 장의 세팅 일을 한 번만 한다(doneKey = 한 것을 적어 두는 칸). */
  function runThreadSteps(table, code, steps, doneKey, word) {
    table[doneKey] = table[doneKey] || [];
    if (!steps.length || table[doneKey].includes(code) || !autoOn(table)) {
      return;
    }
    const unknown = steps.filter((step) => step.kind !== 'step');
    if (unknown.length) {
      log(table, '알림 — 「' + nameOf(code) + '」 ' + word + ' 효과에 모르는 구문이 있어 손으로 해 주세요: ' + unknown[0].line);
      return;
    }
    table[doneKey].push(code);
    const applied = steps.filter((step) => stepApplies(table, step, code));
    runSteps(table, code, applied);
    settleBoard(table);
    autoSteps(table, '「' + nameOf(code) + '」 ' + word, applied);
  }

  /* 혼돈 토큰 뽑기. 뽑은 토큰은 「돌려놓기」 전까지 주머니 밖에 있다. */
  function drawToken(table) {
    if (!table.bag.length) {
      return '';
    }
    const token = sealedToken(table) || passShunned(table, grabToken(table));
    resolveToken(table, token);
    return token;
  }

  /* 12-22: 나온 토큰 하나를 판정에 적용한다(뽑은 것 · 여럿 가운데 고른 것 · 카드가 그 토큰으로 친 것 모두). */
  function resolveToken(table, token) {
    table.drawn.push(token);
    log(table, '혼돈 토큰: ' + (MKH.text.ICONS[token] || token));
    symbolHit(table, token);
    runTokenDos(table, '공개', [token]);
    placeTokenForced(table, token);
    if (table.test && table.seats[table.test.seat]) {
      happen('토큰 공개', { seat: table.test.seat, place: table.seats[table.test.seat].at, tokens: [token], enemy: table.test.target });
    }
    if (token === 'elder_sign') {
      runElder(table, '공개');
    }
    revealAnother(table, token);
  }

  /* 12-15 망령 「'다른 토큰을 공개합니다' 기능이 제대로 자동화가 안 돼서 회합 어려움에서 추종자 뽑자마자 바로 성공 떠버리고」:
     판정 중에 뽑은 토큰의 글이 곧바로 「다른 혼돈 토큰을 하나 더 공개합니다」로 시작하면(보정 숫자 뒤 포함 — 회합 어려움의 추종자) 한 개를 더 뽑는다. 축복 · 저주도 같다.
     「~라면 다른 토큰을 …」처럼 조건이 붙은 글은 탁자가 판단하지 않고 알림만 남긴다(확실할 때만). 자동 처리를 껐으면 하지 않는다. */
  const ANOTHER_TOKEN = /다른 (?:혼돈 )?토큰을 하나 더 공개|reveal (?:another|an additional) (?:chaos )?token/i;
  const ALWAYS_ANOTHER = ['bless', 'curse'];

  function anotherToken(table, token) {
    if (ALWAYS_ANOTHER.includes(token)) {
      return 'always';
    }
    const effect = tokenLine(table, token)
      .replace(/^.*?\[[a-z_]+\]\s*:?\s*/, '')
      .replace(/^[+−-]?\s*(?:\d+|X)\s*\.\s*/, '');
    if (!ANOTHER_TOKEN.test(effect)) {
      return '';
    }
    return effect.search(ANOTHER_TOKEN) === 0 ? 'always' : 'maybe';
  }

  /* 12-22 「~라면 다른 토큰을 하나 더 공개」(구문 「토큰 더 …」): 조건이 맞으면 뽑고, 안 맞으면 뽑지 않는다. 줄이 없는 토큰은 전처럼 글을 보고(anotherToken). */
  function anotherByRule(table, token) {
    const rules = tokenIfRules(table, 'tokenMore', token);
    const seat = table.seats[table.test.seat];
    if (!rules.length || tokenMuted(table, token)) {
      return '';
    }
    return rules.some((rule) => condMet(table, seat, rule.cond, tokenItem(table, seat))) ? 'always' : 'no';
  }

  function revealAnother(table, token) {
    const name = MKH.text.ICONS[token] || token;
    const kind = table.test && autoOn(table) ? anotherByRule(table, token) || anotherToken(table, token) : '';
    if (kind === 'maybe') {
      log(table, '알림 — ' + name + ': 글의 조건이 맞으면 토큰을 하나 더 뽑아 주세요(「토큰 뽑기」).');
    } else if (kind === 'always' && table.bag.length) {
      autoLog(table, name + ' 토큰의 글대로 혼돈 토큰을 하나 더 뽑았어요.');
      drawToken(table);
    }
  }

  /* 올린 카드의 봉인(끈기)은 판정이 끝날 때 같이 풀린다 — 판정 중에 토큰만 돌려놓을 때(keepSeals)는 그대로. */
  function returnTokens(table, keepSeals = false) {
    if (!keepSeals) {
      freeCommitSeals(table);
      sealWishes(table);
    }
    clearSideTokens(table);
    tokensHome(table, table.drawn);
    table.drawn = [];
  }

  /* 12-09 09:20 망령 「여기서 토큰을 골라 취소하거나 그것만 선택할 수 있는 기능도」: 뽑은 토큰 하나를 무르거나(주머니로), 그것만 남기고 나머지를 무른다. */
  function dropDrawn(table, index, keepOnly) {
    const back = realTokens(
      table,
      table.drawn.filter((token, at) => (keepOnly ? at !== index : at === index)),
    );
    table.drawn = table.drawn.filter((token, at) => (keepOnly ? at === index : at !== index));
    tokensHome(table, back);
  }

  function changeBag(table, token, by) {
    const index = table.bag.indexOf(token);
    if (by > 0) {
      table.bag.push(token);
    } else if (index >= 0) {
      table.bag.splice(index, 1);
    }
  }

  /* 난이도에 맞는 참조 카드 면에서 그 토큰의 효과 줄을 찾는다. */
  function tokenEffect(table, token) {
    const { code, side } = refFace(table);
    const reference = MKH.data.card(code);
    if (!reference || !MKH.text.ICONS[token]) {
      return '';
    }
    const face = side === 'back' ? reference.back_text : reference.text;
    return (
      String(face || '')
        .split('\n')
        .find((line) => line.includes('[' + token + ']')) || ''
    );
  }

