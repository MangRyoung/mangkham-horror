  /* ── 조각 079989_places.js — 장소: 드나드는 문(값 · 막힘 · 떠나려 할 때) · 기억하기 · 장소 위 표시 ── */
  /* 12-22 10:50 망령 「차례대로 전부」(장소 묶음 — 구문이 없던 장소의 뒷면 「들어가려면 추가로 단서 …」 · 「들어갈 수 없다」 · 앞면 「떠나려 할 때 …」 124가지):
     글은 js/auto 03 구문 표(「들어가는 값」 · 「못 들어감」 · 「강제 떠나려 할 때」). 이동 행동(moveSeat)과 카드 효과의 이동(walkSeat)이 이 문을 지난다.
     장소 창의 「행동 없이 이동」 · 끌어 놓지 않은 손 처리 · 탑승물 · 세팅은 문을 거치지 않는다(탁자가 모르는 까닭으로 들어갈 수 있을 때 쓰는 길).
     뒷면 글의 규칙은 아직 덮인 장소일 때만, 「(공개된 뒤)」가 붙은 줄은 공개된 뒤에만. */

  function gatesOn(table, seat, from, to) {
    const read = (place, side) =>
      MKH.auto
        .gates(place.code)
        .filter((gate) => gate.side === side && (side === '나' || Boolean(gate.open) === Boolean(place.revealed)))
        .map((gate) => Object.assign({ place, item: placeItem(place) }, gate));
    /* 장소에 붙은 카드 · 거기 있는 적의 「못 나감 · 나가는 값 · 들어가는 값」(거미줄 · 막힌 길 · 알비노 펭귄)은 장소가 덮여 있어도.
       지금 장과 옮기는 조사자의 카드(다른 세계의 공포 · 한치 앞도 보이지 않는)도 읽는다. */
    const lines = (cards, place, side) =>
      cards.flatMap((item) =>
        MKH.auto
          .gates(item.code)
          .filter((gate) => gate.side === side)
          .map((gate) => Object.assign({ place, item }, gate)),
      );
    const carried = currentThreadCodes(table)
      .map((code) => ({ code }))
      .concat(seat.play, seat.threat);
    return read(from, '나').concat(
      lines(laidAt(table, from).concat(carried), from, '나'),
      read(to, '들어'),
      lines(laidAt(table, to).concat(carried), to, '들어'),
    );
  }

  /* 그 장소에 붙은 카드와 거기 있는 적. */
  function laidAt(table, place) {
    return (place.attach || [])
      .map((entry) => (entry.code ? Object.assign({}, entry, { place: place.uid }) : { code: entry, place: place.uid }))
      .concat(table.enemies.filter((enemy) => enemy.at === place.uid));
  }

  const FORCED_LEADS = ['forcedCond', 'forcedIf'];
  /* 문지기의 값을 사람이 읽는 말로 — 「필요 … · 조건 …」은 걷고 낼 것만. */
  const gateWords = (gate) =>
    gate.text
      .split('; ')
      .filter((part) => !/^(?:필요|조건) /.test(part))
      .map((part) => part.replace(/ -(\d)/, ' $1'))
      .join(' · ') || gate.text;
  const pastLeads = (effects) => effects.filter((effect) => !FORCED_LEADS.includes(effect.op));

  /* 그 값을 낼 수 있나 — 「필요 …」와 낼 것(cannotPay). 이동 행동이면 이동에 쓸 행동 1을 먼저 뺀다. */
  function gateUnmet(table, seat, item, effects, asAction) {
    const purse = Object.assign({}, seat, { actions: seat.actions - (asAction ? 1 : 0) });
    return cannotPay(purse, { effects }) || effects.some((effect) => NEEDS[effect.op] && !NEEDS[effect.op](table, item, effect, seat));
  }

  function tellShut(table, seat, gate, to, why) {
    log(
      table,
      '알림 — ' +
        seat.name +
        ': 「' +
        placeWord(gate.place) +
        '」' +
        why +
        ' 「' +
        placeWord(to) +
        '」(으)로 옮기지 않았어요. 손으로는 장소 창의 「행동 없이 이동」.',
    );
  }

  /* 문을 지나면 true. 막혔거나(값이 모자람 · 못 들어감) 판정 · 결정에 이동을 미뤘으면 false. */
  function throughGates(table, seat, placeUid, asAction) {
    const [from, to] = [placeOf(table, seat.at), placeOf(table, placeUid)];
    if (!autoOn(table) || !from || !to || from === to) {
      return true;
    }
    if (stillStanding(table, seat)) {
      return false;
    }
    const barred = frontBar(table, seat, from, to);
    if (barred) {
      log(table, '알림 — ' + seat.name + ': ' + barred + ' 손으로는 장소 창의 「행동 없이 이동」.');
      return false;
    }
    const kept = table.event;
    table.event = { what: '떠남', seat: seat.id, place: from.uid, from: from.uid, to: to.uid };
    const gates = gatesOn(table, seat, from, to).filter((gate) => forcedFits(table, seat, gate.item, gate.effects));
    const open = payGates(table, seat, to, gates, asAction) && !holdMove(table, seat, from, to, asAction);
    table.event = kept;
    if (!kept) {
      delete table.event;
    }
    return open;
  }

  function payGates(table, seat, to, gates, asAction) {
    const shut = gates.find((gate) => gate.shut);
    if (shut) {
      tellShut(table, seat, shut, to, shut.side === '나' ? '에서는 지금 나갈 수 없어요.' : '에는 아직 들어갈 수 없어요.');
      return false;
    }
    const costs = gates.map((gate) => [gate, pastLeads(gate.effects)]);
    const short = costs.find(([gate, effects]) => gateUnmet(table, seat, gate.item, effects, asAction));
    if (short) {
      tellShut(table, seat, short[0], to, (short[0].side === '나' ? '에서 나가는' : '에 들어가는') + ' 값(' + gateWords(short[0]) + ')이 모자라요.');
      return false;
    }
    costs.forEach(([gate, effects]) => {
      autoLog(
        table,
        seat.name + ': 「' + placeWord(gate.place) + '」 ' + (gate.side === '나' ? '나가는' : '들어가는') + ' 값 — ' + gateWords(gate) + '.',
      );
      runEffects(
        table,
        seat,
        gate.item,
        effects.filter((effect) => !NEEDS[effect.op]),
      );
    });
    return true;
  }

  /* 지금 장이 판의 장소들에 「떠나려 할 때 …」를 주기도 한다(커튼콜의 차오르는 물 · 안개). */
  function threadGates(table, place, when) {
    return when === '떠나려 할 때' ? threadsNow(table).map((code) => ({ code, place: place.uid })) : [];
  }

  /* 「떠나려 할 때 판정 …」: 조건이 맞는 줄이 있으면 이동을 미루고(seat.pendingMove) 그 일을 연다 — 「이동 마저」가 끝낸다. 다른 판정이 열려 있으면 알리고 그냥 옮긴다. */
  function holdMove(table, seat, from, to, asAction) {
    const found = [
      [from, '떠나려 할 때'],
      [to, '들어가려 할 때'],
    ]
      .flatMap(([place, when]) => [placeItem(place)].concat(laidAt(table, place), threadGates(table, place, when)).map((item) => [place, when, item]))
      .find(([, when, item]) => MKH.auto.forced(item.code, when).some((effects) => forcedFits(table, seat, item, effects)));
    if (!found) {
      return false;
    }
    const [place, when, item] = found;
    if (table.test) {
      log(table, '알림 — 판정이 열려 있어 「' + placeWord(place) + '」의 「' + when + '」를 하지 않고 옮겼어요. 카드대로 처리해 주세요.');
      return false;
    }
    spendAction(seat, asAction);
    seat.pendingMove = to.uid;
    seat.pendingBy = asAction ? '' : workCard(table);
    runForced(table, seat, item, when);
    return true;
  }

  /* 카드 효과로 스스로 옮기는 길 — 문을 지나야 옮긴다. */
  function walkSeat(table, seat, placeUid) {
    if (throughGates(table, seat, placeUid, false)) {
      moveSeat(table, seat, placeUid, false);
    }
  }

  function effectMoveFinish(table, seat) {
    const { pendingMove: to, pendingBy: by } = seat;
    dropPending(seat);
    if (to && placeOf(table, to)) {
      asWorkOf(by || seat.code, () => moveSeat(table, seat, to, false));
    }
  }

  function effectMoveStop(table, seat) {
    dropPending(seat);
    log(table, seat.name + ': 이동하지 않고 그 자리에 남았어요.');
  }

  /* ── 기억하기: 「○○했다는 것을 기억하세요」는 table.memos 에 적어 수치 칸에 띄우고(누르면 지움), 조건 「기억함 …」이 읽는다 ── */
  function effectRemember(table, seat, item, effect) {
    const text = effect.mine ? memoFor(seat, effect.text) : effect.text;
    if (!(table.memos || []).includes(text)) {
      table.memos = (table.memos || []).concat(text);
    }
    autoLog(table, '기억해 두었어요 — 「' + text + '」.');
  }

  function dropMemo(table, text) {
    table.memos = (table.memos || []).filter((one) => one !== text);
  }

  /* ── 토큰 하나를 공개해 토큰마다 다른 일. 토큰 이름 말고 「짝수 · 홀수」도 읽는다(0 은 짝수) ── */
  const TOKEN_SORTS = {
    짝수: (token) => /^[+-]?\d+$/.test(token) && Number(token) % 2 === 0,
    홀수: (token) => /^[+-]?\d+$/.test(token) && Number(token) % 2 !== 0,
  };

  function effectTokenCases(table, seat, item, effect) {
    if (!table.bag.length) {
      return;
    }
    const token = table.bag[Math.floor(Math.random() * table.bag.length)];
    const hit = effect.cases.find((one) => one.tokens.some((word) => (TOKEN_SORTS[word] ? TOKEN_SORTS[word](token) : word === token)));
    autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」 — 혼돈 토큰 ' + (MKH.text.ICONS[token] || token) + '.');
    runEffects(table, seat, item, (hit || effect).effects);
  }

  /* 탐사 덱 맨 위 한 장: 지금 장소의 기호와 같은 장소면 그 위에 놓고(차풀테펙 공원 …) 「놓고 이동」은 옆에 놓고 옮긴다. 아니면 뽑은 카드대로 알린다. */
  function effectExploreTop(table, seat, item, effect) {
    const pile = (table.piles || []).find((one) => /탐사/.test(one.name) && one.codes.length);
    const here = placeOf(table, seat.at);
    if (!pile || !here) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 탐사 덱이 비었어요.');
      return;
    }
    const code = pile.codes.shift();
    const isPlace = (MKH.data.card(code) || {}).type_code === 'location';
    if (!isPlace || effect.go) {
      log(table, seat.name + ': 탐사 — 「' + nameOf(code) + '」을(를) 뽑았어요.');
      exploreFound(table, seat, here, code);
      seat.explored = seat.at;
      return;
    }
    const icons = (one) => (MKH.data.locationLinks(one) || []).flatMap(MKH.data.placeSigns);
    if (icons(code).some((icon) => icons(here.code).includes(icon))) {
      table.aside.push(here.code);
      Object.assign(here, { code, revealed: false, clues: 0 });
      toggleReveal(table, here);
      autoLog(table, seat.name + ': 탐사 — 「' + nameOf(code) + '」을(를) 이 장소 위에 놓았어요. 전의 장소는 따로 두었어요.');
      return;
    }
    pile.codes.push(code);
    shufflePile(table, pile.name);
    log(table, seat.name + ': 탐사 — 「' + nameOf(code) + '」은(는) 맞지 않아 도로 섞었어요.');
  }

  /* 판에서 사라진 장소에 있던 조사자 · 적(사건 「장소 사라짐」이 적어 둔 who)을 이 장소로. */
  function effectLostHere(table, seat, item) {
    const place = hereOf(table, item);
    const lost = eventOf(table).who || [];
    if (!place || !lost.length) {
      return;
    }
    const homeless = seatList(table).filter((one) => lost.includes(one.id) && !one.at);
    moveTogether(table, homeless, place.uid);
    homeless.forEach((one) => noteCarried(table, one, place.uid));
    table.enemies.filter((enemy) => lost.includes(enemy.uid) && !enemy.at).forEach((enemy) => (enemy.at = place.uid));
  }

  function effectHereMarks(table, seat, item, effect) {
    const place = hereOf(table, item);
    if (place) {
      addMarks(table, seat, place, effect.by * (effect.per ? Math.max(1, table.order.length) : 1));
    }
  }

  function effectNeverFlood(table, seat, item) {
    const place = hereOf(table, item);
    if (place) {
      Object.assign(place, { flood: 0, noFlood: true });
      autoLog(table, '「' + placeWord(place) + '」은(는) 이제 범람하지 않아요.');
    }
  }

  /* 판에 나와 있는 그 카드(조사자 영역 · 장소에 붙은 것 · 적)에 파멸. */
  function effectCardDoomAt(table, seat, item, effect) {
    const [card] = boardCards(table, effect.codes);
    if (!card) {
      log(table, '알림 — 「' + nameOf(effect.codes[0]) + '」이(가) 판에 없어요. 카드대로 처리해 주세요.');
      return;
    }
    card.doom = (card.doom || 0) + effect.by;
    autoLog(table, '「' + nameOf(card.code) + '」에 파멸 +' + effect.by + ' (지금 ' + card.doom + ').');
  }

  /* 「그 카드를 이 장소 밑에」(예배당 다락): 붙은 카드 줄에 주인과 함께 두면 장소 창에서 손으로도 옮길 수 있다. under 표시로 밑의 카드임을 안다. */
  function effectUnderHere(table, seat, item) {
    const place = hereOf(table, item);
    eventCodes(table).forEach((code) => {
      const at = seat.hand.lastIndexOf(code);
      if (place && at >= 0 && !isWeakness(code)) {
        seat.hand.splice(at, 1);
        place.attach = (place.attach || []).concat({ code, owner: seat.id, under: true });
        autoLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 「' + placeWord(place) + '」 밑에 놓았어요.');
      }
    });
  }

  function effectUnderGive(table, seat, item, effect) {
    const place = hereOf(table, item);
    const under = ((place || {}).attach || []).filter((entry) => entry.under);
    const picked = effect.lose ? shuffle(under.slice()).slice(0, 1) : under;
    if (!picked.length) {
      return;
    }
    place.attach = place.attach.filter((entry) => !picked.includes(entry));
    picked.forEach((entry) => {
      const owner = table.seats[entry.owner] || seat;
      owner[effect.lose ? 'discard' : 'hand'].push(entry.code);
    });
    autoLog(table, '「' + placeWord(place) + '」 밑의 카드 ' + picked.length + '장 — ' + (effect.lose ? '주인의 버린 더미로.' : '주인의 손으로.'));
  }

  function effectFallenToPile(table, seat, item, effect) {
    const code = eventOf(table).foe || table.lastDefeated;
    const at = table.enc.discard.lastIndexOf(code);
    if (at < 0) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 쓰러뜨린 적을 「' + effect.name.replace(/_/g, ' ') + '」 더미에 섞어 주세요.');
      return;
    }
    table.enc.discard.splice(at, 1);
    pileOf(table, effect.name).push(code);
    shufflePile(table, effect.name);
    autoLog(table, '「' + nameOf(code) + '」을(를) 버리는 대신 「' + effect.name.replace(/_/g, ' ') + '」 더미에 섞었어요.');
  }

  function effectKeyLay(table, seat, item, effect) {
    for (let left = effect.count; left > 0; left -= 1) {
      const at = (seat.keys || []).indexOf(effect.key);
      if (at < 0) {
        return;
      }
      if (effect.gone) {
        seat.keys = seat.keys.filter((_, index) => index !== at);
        noteSpentKey(table, effect.key);
        log(table, seat.name + ': 열쇠(' + koreanWord(effect.key) + ')를 썼어요.');
      } else {
        dropKey(table, seat, at);
      }
    }
  }

  /* 은폐 카드를 드러내지 않고 보기: 아직 안 본 것부터. 본 것은 mini.seen 에 남아 판의 딱지에 보이고, 드러낼 때 본 적부터 · 본 미끼는 나중에 고른다. */
  function effectMiniPeek(table, seat, item, effect) {
    const fresh = shuffle(minisAt(table, item.place).filter((mini) => !mini.seen)).slice(0, effect.count);
    fresh.forEach((mini) => {
      mini.seen = miniFace(table, mini);
      autoLog(table, seat.name + ': 「' + nameOf(placeOf(table, item.place).code) + '」의 은폐 카드를 봤어요 — ' + miniName(table, mini) + '.');
    });
    if (!fresh.length) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 그 장소에는 아직 안 본 은폐 카드가 없어요.');
    }
  }

  /* 밝혀 주는 거울(안정): 내 장소의 은폐 카드를 모두 드러내지 않고 본다. */
  function effectMiniPeekHere(table, seat, item) {
    effectMiniPeek(table, seat, Object.assign({}, item, { place: seat.at }), { count: minisAt(table, seat.at).length });
  }

  /* 12-23 갱도 선로: 짝이 스무 가지 가까이 되면 글 목록이 길어져서, 한 곳을 먼저 고르고 그 이웃을 고른다. */
  const SWAP_LIST = 6;

  function askSwapFirst(table, seat, item, effect, pairs) {
    askOne(
      table,
      seat,
      item,
      Array.from(new Set(pairs.flat())).map((place) => ({
        text: placeWord(place),
        tile: { place: place.uid },
        effects: [Object.assign({}, effect, { self: true, from: place.uid })],
      })),
      '',
    );
  }

  /* 두 장소의 자리만 바꾼다(조사자 · 적 · 토큰은 장소를 따라간다). 고를 짝이 여럿이면 묻는다. */
  function effectSwapPlaces(table, seat, item, effect) {
    const fits = table.places
      .filter((place) => !effect.trait || effect.trait.split('|').some((trait) => hasTrait(place, trait)))
      .filter((place) => !pinnedPlace(table, place));
    const here = effect.from ? placeOf(table, effect.from) : hereOf(table, item);
    const firsts = effect.self ? [here].filter(Boolean) : fits;
    const near = (left, right) => Math.abs(left.row - right.row) + Math.abs(left.col - right.col) === 1;
    const pairs = firsts.flatMap((left) =>
      fits
        .filter((right) => right !== left && (effect.self || left.uid < right.uid) && (!effect.near || near(left, right)))
        .map((right) => [left, right]),
    );
    if (pairs.length > SWAP_LIST && !effect.self) {
      askSwapFirst(table, seat, item, effect, pairs);
      return;
    }
    askOne(
      table,
      seat,
      item,
      pairs.map(([left, right]) => ({
        text: placeWord(left) + ' ↔ ' + placeWord(right),
        tile: effect.self ? { place: right.uid } : undefined,
        effects: [{ op: 'swapPair', pair: [left.uid, right.uid] }],
      })),
      '자리를 바꿀 장소가 없어요.',
    );
  }

  function effectSwapPair(table, seat, item, effect) {
    const [left, right] = effect.pair.map((uid) => placeOf(table, uid));
    if (left && right) {
      const spot = { row: left.row, col: left.col };
      Object.assign(left, { row: right.row, col: right.col });
      Object.assign(right, spot);
      autoLog(table, '「' + nameOf(left.code) + '」과(와) 「' + nameOf(right.code) + '」의 자리를 바꿨어요.');
    }
  }

  /* 이 장소에 놓인 열쇠를 내가 조종한다(이름이 없으면 모두). */
  function effectKeyLift(table, seat, item, effect) {
    const place = hereOf(table, item);
    for (let at = ((place || {}).keys || []).length - 1; at >= 0; at -= 1) {
      if (!effect.key || place.keys[at] === effect.key) {
        takeKey(table, seat, place.uid, at);
      }
    }
  }

  /* 단추가 여는 조사 — 행동은 단추 줄이 따로 낸다. */
  function effectInvestHere(table, seat) {
    if (!table.test && placeOf(table, seat.at)) {
      startTest(table, seat, 'investigate', seat.at, true);
      payExtra(table, seat, '조사');
    }
  }

  /* 균열처럼 장소에 쌓인 표시 토큰을 지금 주요목적의 자원 칸으로. */
  function effectMarksToAct(table, seat, item, effect) {
    const place = hereOf(table, item);
    const count = Math.min((place || {}).marks || 0, effect.count);
    if (count > 0) {
      place.marks -= count;
      table.act.res = (table.act.res || 0) + count;
      autoLog(
        table,
        '「' + placeWord(place) + '」의 ' + markWord(table, place) + ' ' + count + '개를 주요목적으로 옮겼어요(지금 ' + table.act.res + ').',
      );
    }
  }

  NEEDS.needMyKey = (table, card, effect, seat) => (seat.keys || []).filter((key) => key === effect.key).length >= effect.count;
  NEED_WORDS.needMyKey = '그 열쇠를 조종할 때만';

  Object.assign(CARD_EFFECTS, {
    cardDoomAt: effectCardDoomAt,
    underHere: effectUnderHere,
    underGive: effectUnderGive,
    fallenToPile: effectFallenToPile,
    keyLay: effectKeyLay,
    miniPeek: effectMiniPeek,
    miniExpose: (table, seat, item) => exposeMini(table, item.place, seat),
    thatDoom: thatPlace((table, seat, place, effect) => {
      place.doom = Math.max(0, (place.doom || 0) + effect.by);
      autoLog(table, '「' + placeWord(place) + '」 — 파멸 ' + (effect.by > 0 ? '+' : '') + effect.by + ' (지금 ' + place.doom + ').');
    }),
    swapPlaces: effectSwapPlaces,
    swapPair: effectSwapPair,
    keyLift: effectKeyLift,
    investHere: effectInvestHere,
    marksToAct: effectMarksToAct,
    moveFinish: effectMoveFinish,
    moveStop: effectMoveStop,
    remember: effectRemember,
    forget: (table, seat, item, effect) => dropMemo(table, effect.text),
    tokenCases: effectTokenCases,
    exploreTop: effectExploreTop,
    lostHere: effectLostHere,
    hereMarks: effectHereMarks,
    neverFlood: effectNeverFlood,
  });

  /* ── 장소의 조건 ── */
  const besideOf = (table, place, side) =>
    table.places.find((one) => one.row === place.row + SIDE_STEPS[side][0] && one.col === place.col + SIDE_STEPS[side][1]);
  const goalOf = (table) => placeOf(table, eventOf(table).to);

  function goalAt(table, side) {
    const [from, to] = [placeOf(table, eventOf(table).from), goalOf(table)];
    if (!from || !to) {
      return false;
    }
    if (side === '덮임') {
      return !to.revealed;
    }
    return side === '옆' ? from.row === to.row : besideOf(table, from, side) === to;
  }

  Object.assign(IF_CHECKS, {
    testTreachery: (table) => (MKH.data.card(nowTest(table).source) || {}).type_code === 'treachery',
    exploreMove: (table, seat) => Boolean(seat) && seat.explored === (eventOf(table).to || ''),
    placeHidden: (table, seat, cond, item) => !(hereOf(table, item) || {}).revealed,
    goalSide: (table, seat, cond) => goalAt(table, cond.side),
    goalIs: (table, seat, cond) => {
      const to = goalOf(table);
      return Boolean(to) && (cond.by === '카드' ? cond.words.includes(to.code) : traitsFit(to.code, cond.words));
    },
    besideClues: (table, seat, cond, item) => {
      const here = hereOf(table, item);
      return ((here && besideOf(table, here, cond.side)) || {}).clues > 0;
    },
    hereKey: (table, seat, cond, item) => ((hereOf(table, item) || {}).keys || []).some((key) => cond.keys.includes(key)),
    hereMarked: (table, seat, cond, item) => (hereOf(table, item) || {}).marks > 0,
    /* 이 장소의 조사자들이 그 열쇠를 다(나눠서라도) 갖고 있나 — 「이 장소의 조사자들이 빨강 · 파랑을 조종하면」. */
    hereSeatKeys: (table, seat, cond, item) => {
      const here = (hereOf(table, item) || {}).uid;
      const held = standingSeats(table)
        .filter((one) => one.at === here)
        .flatMap((one) => one.keys || []);
      return cond.keys.every((key) => held.includes(key));
    },
    cluesHereTurn: (table, seat, cond, item) => (((seat || {}).turnClues || {})[(hereOf(table, item) || {}).uid] || 0) >= cond.count,
    remembered: (table, seat, cond) => (table.memos || []).includes(cond.mine ? memoFor(seat, cond.text) : cond.text),
  });

  Object.assign(COUNT_OF, {
    '떠난 장소 단서': (table) => (placeOf(table, eventOf(table).from) || {}).clues || 0,
    '간 장소 단서': (table) => (goalOf(table) || {}).clues || 0,
    '이 장소 방벽': (table, seat, item) => barrierSum(hereOf(table, item)),
    '이 장소 민간인': (table, seat, item) => (hereOf(table, item) || {}).civilians || 0,
  });

  TAILED_COUNTS.push(
    [
      /^안 잠긴 특성 장소 (\S+)$/,
      (table, seat, found) => table.places.filter((place) => place.revealed && !place.flood && traitsFit(place.code, found[1].split('|'))).length,
    ],
    [/^(.+) 빼기 (\d+)$/, (table, seat, found, item) => Math.max(0, countOf(table, seat, item, found[1]) - Number(found[2]))],
  );
