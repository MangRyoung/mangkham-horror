  /* ── 조각 079998_slide.js — 장소 밀기 · 공개된 면 보기 · 시나리오 더미 차례 정하기 ── */
  /* 12-22 10:50 망령 「차례대로 전부」: 장소 글에 있던 「장소를 옆 빈칸으로 밀기 · 공개된 면 보기 · 더미 위를 보고 차례 정하기」가 손으로 하라는 알림으로만 남아 있던 것. */
  const SLIDE_WAYS = [
    ['위', -1, 0],
    ['아래', 1, 0],
    ['왼쪽', 0, -1],
    ['오른쪽', 0, 1],
  ];

  /* 「그 장소」: 고른 장소(atPlace), 없으면 일을 하는 장소 카드 자신(장소 창의 단추). */
  function thatPlaceOf(table, item) {
    return placeOf(table, item.place) || placeOf(table, item.uid);
  }

  function effectSlidePlace(table, seat, item, effect) {
    const place = thatPlaceOf(table, item);
    if (!place) {
      return;
    }
    if (effect.row !== undefined) {
      Object.assign(place, { row: effect.row, col: effect.col });
      log(table, '「' + nameOf(place.code) + '」을(를) ' + effect.word + '으로 한 칸 밀었어요.');
      return;
    }
    const taken = new Set(table.places.map((one) => one.row + ',' + one.col));
    const options = SLIDE_WAYS.filter(([word]) => !effect.way || effect.way.includes(word))
      .map(([word, down, right]) => ({ word: word === '위' || word === '아래' ? word + '쪽' : word, row: place.row + down, col: place.col + right }))
      .filter((cell) => !taken.has(cell.row + ',' + cell.col))
      .map((cell) => ({
        text: '「' + nameOf(place.code) + '」 — ' + cell.word + '으로 한 칸',
        effects: [Object.assign({}, effect, cell, { op: 'slidePlace' })],
      }));
    askOne(table, seat, item, withPlace(options, place), '옆에 빈 칸이 없어요.');
  }

  /* 고른 뒤에도 같은 장소에 일을 하게 — 결정의 일은 장소를 새로 받는다. */
  function withPlace(options, place) {
    return options.map((option) => Object.assign(option, { effects: [{ op: 'atPlace', place: place.uid, uid: '', effects: option.effects }] }));
  }

  /* 혼자 보는 카드: 그림을 펴 두고, 보고 나면 닫거나 모두에게 알린다. */
  function showCardTo(table, seat, item, code, more) {
    pushDecide(table, seat, item, {
      left: 1,
      options: [
        { text: '「' + nameOf(code) + '」 — 봤어요', tile: { card: code }, effects: [], manual: false },
        { text: '「' + nameOf(code) + '」 — 모두에게 알리기', tile: { card: code }, effects: [{ op: 'tellCard', code }], manual: false },
      ].concat(more || []),
    });
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 덮인 카드 한 장을 봐요.');
  }

  function effectFacePeek(table, seat, item) {
    const place = thatPlaceOf(table, item);
    if (place) {
      showCardTo(table, seat, item, place.code);
    }
  }

  function effectPilePeek(table, seat, item, effect) {
    const pile = pileOf(table, effect.name);
    const code = pile[0];
    if (!code) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 더미 「' + effect.name.replace(/_/g, ' ') + '」이(가) 비었어요.');
      return;
    }
    if (effect.after === '승점 없으면 버리기' && !(MKH.data.card(code) || {}).victory) {
      pile.shift();
      table.enc.discard.push(code);
      moveLog(table, '더미 「' + effect.name.replace(/_/g, ' ') + '」 맨 위의 「' + nameOf(code) + '」은(는) 승점이 없어 버렸어요.', code);
      return;
    }
    const sink = {
      text: '「' + nameOf(code) + '」 — 더미 맨 밑으로',
      tile: { card: code },
      effects: [{ op: 'pileSink', name: effect.name }],
      manual: false,
    };
    showCardTo(table, seat, item, code, effect.after === '원하면 맨 밑으로' ? [sink] : []);
  }

  const pileWord = (name) => '더미 「' + name.replace(/_/g, ' ') + '」';

  /* 더미의 몇 장을 보고 한 장씩 골라 다시 쌓는다 — 다 고를 때까지 더미는 그대로 둔다. */
  function effectPileOrder(table, seat, item, effect) {
    const pile = pileOf(table, effect.name);
    const count = effect.count * perInvestigators(table, effect);
    const seen = effect.seen || (effect.from === '밑' ? pile.slice(-count) : pile.slice(0, count));
    const state = { seen, left: effect.left || seen, up: effect.up || [], gone: effect.gone || [] };
    if (!seen.length) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: ' + pileWord(effect.name) + '이(가) 비었어요.');
      return;
    }
    if (state.left.length > (effect.drop ? 0 : 1)) {
      pushDecide(table, seat, item, { left: 1, options: orderChoices(effect, state) });
      return;
    }
    const order = state.up.concat(state.left);
    if (effect.ends && order.length) {
      const ways = ['위', '밑'].map((to) => ({
        text: order.length + '장을 더미 맨 ' + to + '(으)로',
        effects: [Object.assign({}, effect, { ends: false, to, seen, left: [], up: order, gone: state.gone })],
      }));
      askOne(table, seat, item, ways, '');
      return;
    }
    putPileOrder(table, pile, effect, Object.assign(state, { order }));
  }

  /* 다음 자리에 놓을 카드(버릴 수 있으면 버리기도). */
  function orderChoices(effect, state) {
    const rest = (at) => state.left.filter((one, index) => index !== at);
    const next = (change) => [
      Object.assign({}, effect, { op: 'pileOrder', seen: state.seen, left: state.left, up: state.up, gone: state.gone }, change),
    ];
    return state.left.flatMap((code, at) => {
      const put = {
        text: '「' + nameOf(code) + '」 — ' + (state.up.length ? state.up.length + 1 + '번째' : '가장 위에'),
        tile: { card: code },
        manual: false,
        effects: next({ left: rest(at), up: state.up.concat(code) }),
      };
      const drop = {
        text: '「' + nameOf(code) + '」 — 버리기',
        tile: { card: code },
        manual: false,
        effects: next({ left: rest(at), gone: state.gone.concat(code) }),
      };
      return effect.drop ? [put, drop] : [put];
    });
  }

  function putPileOrder(table, pile, effect, state) {
    const size = state.seen.length;
    const held = effect.from === '밑' ? pile.slice(-size) : pile.slice(0, size);
    if (held.slice().sort().join() !== state.seen.slice().sort().join()) {
      log(table, '알림 — 그 사이에 ' + pileWord(effect.name) + '이(가) 바뀌어 차례를 정하지 않았어요.');
      return;
    }
    pile.splice(effect.from === '밑' ? pile.length - size : 0, size);
    const last = effect.lastDown && state.order.length > 1 ? state.order.splice(-1) : [];
    if ((effect.to || effect.from) === '밑') {
      pile.push(...state.order);
    } else {
      pile.unshift(...state.order);
    }
    pile.push(...last);
    table.enc.discard.push(...state.gone);
    log(
      table,
      pileWord(effect.name) +
        '의 ' +
        size +
        '장을 고른 차례로 돌려놓았어요' +
        (state.gone.length ? '(' + state.gone.length + '장은 버렸어요)' : '') +
        '.',
    );
  }

  /* 보급품 「횃불」: 탐사 덱 위 두 장을 보고 재앙을(다시 찾은 사원은 재앙이나 적 하나를) 버린 뒤 섞는다. */
  function effectPileCull(table, seat, item, effect) {
    const pile = pileOf(table, effect.name);
    const top = pile.slice(0, effect.count);
    const kinds = effect.one ? ['treachery', 'enemy'] : ['treachery'];
    const bad = top.filter((code) => kinds.includes((MKH.data.card(code) || {}).type_code));
    log(
      table,
      seat.name +
        ': ' +
        pileWord(effect.name) +
        ' 맨 위 ' +
        top.length +
        '장을 봤어요 — ' +
        top.map((code) => '「' + nameOf(code) + '」').join(' · '),
    );
    if (!effect.one) {
      bad.forEach((code) => dropFromPile(table, pile, code));
      shuffle(pile);
      return;
    }
    const options = bad.map((code) => ({
      text: '「' + nameOf(code) + '」 버리기',
      tile: { card: code },
      effects: [{ op: 'pileDropOne', name: effect.name, code }],
    }));
    shuffle(pile);
    askOne(table, seat, item, options, '버릴 재앙이나 적이 없어 섞기만 했어요.');
  }

  function dropFromPile(table, pile, code) {
    if (pile.includes(code)) {
      pile.splice(pile.indexOf(code), 1);
      table.enc.discard.push(code);
      moveLog(table, '더미의 「' + nameOf(code) + '」을(를) 버렸어요.', code);
    }
  }

  /* 같은 장소 조사자들이 손 카드를 모아 버리기: 누가 낼지 한 장씩 고른다(혼자면 바로 그 조사자가). */
  const handsHere = (table, seat) => standingSeats(table).filter((one) => one.at === seat.at && one.hand.length);

  function effectGroupHand(table, seat, item, effect) {
    const left = effect.count * perInvestigators(table, effect);
    const seats = handsHere(table, seat);
    if (left < 1 || !seats.length) {
      return;
    }
    if (seats.length === 1) {
      runEffects(table, seats[0], item, MKH.auto.parseEffects('손 ' + left + '장 골라 버리기'));
      return;
    }
    const options = seats.map((one) => ({
      text: one.name + ' — 손 1장 버리기(' + left + '장 남음)',
      effects: [
        { op: 'handFrom', who: one.id },
        { op: 'groupHand', count: left - 1, per: false },
      ],
    }));
    askOne(table, seat, item, options, '');
  }

  function effectAsidePick(table, seat, item, effect) {
    const fits = (code) =>
      (MKH.data.card(code) || {}).type_code === 'asset' &&
      (!effect.trait || hasTraitCode(code, effect.trait)) &&
      (!effect.codes.length || effect.codes.includes(code));
    const options = Array.from(new Set(table.aside.filter(fits))).map((code) => ({
      text: '「' + nameOf(code) + '」',
      tile: { card: code },
      effects: effect.to === '조종' ? [{ op: 'controlCard', codes: [code] }] : [{ op: 'asideToHand', code }],
    }));
    askOne(table, seat, item, options, '따로 둔 카드에 그런 자산이 없어요.');
  }

  /* 상형문자 천체 모형: 빈 하늘(덮인 정상 카드) 자리에 놓고, 있던 카드는 정상 더미 맨 위로. */
  function effectPlaceOver(table, seat, item, effect) {
    const place = thatPlaceOf(table, item);
    if (!place || !(takeAside(table, effect.code) || takeFromPiles(table, effect.code))) {
      log(table, '알림 — 따로 둔 카드에 「' + nameOf(effect.code) + '」이(가) 없어요.');
      return;
    }
    const { row, col, code } = liftPlace(table, place);
    pileOf(table, effect.name).unshift(code);
    table.places.push(mirageEnters(table, newPlace(table, effect.code, row, col)));
    log(table, '장소 「' + nameOf(effect.code) + '」을(를) 그 자리에 놓고, 있던 카드는 ' + pileWord(effect.name) + ' 맨 위로 보냈어요.');
  }

  /* 더미를 뒤져 한 장(거울상 소굴의 심연): 고르면 나머지를 섞는다. */
  function effectPileChoose(table, seat, item, effect) {
    const pile = pileOf(table, effect.name);
    if (effect.code) {
      if (pile.includes(effect.code)) {
        pile.splice(pile.indexOf(effect.code), 1);
        shuffle(pile);
        drawThisFor(table, seat, effect.code);
      }
      return;
    }
    const options = Array.from(new Set(pile)).map((code) => ({
      text: '「' + nameOf(code) + '」',
      tile: { card: code },
      effects: [Object.assign({}, effect, { op: 'pileChoose', code })],
    }));
    askOne(table, seat, item, options, '더미 「' + effect.name.replace(/_/g, ' ') + '」이(가) 비었어요.');
  }

  /* 공허 장소를 우주 더미에 섞고, 거기 있던 모두를 우주의 진입로로. */
  function effectPlaceSink(table, seat, item, effect) {
    const place = thatPlaceOf(table, item);
    const to = boardPlaceOf(table, effect.codes);
    if (!place || !to || place === to) {
      return;
    }
    stepEmptyPlace(table, { from: [place.code], to: effect.codes });
    const pile = pileOf(table, effect.name);
    pile.push(liftPlace(table, place).code);
    shuffle(pile);
    moveLog(table, '「' + nameOf(place.code) + '」을(를) 더미 「' + effect.name.replace(/_/g, ' ') + '」에 섞었어요.', place.code);
  }

  NEEDS.needGroupHand = (table, card, effect, seat) =>
    handsHere(table, seat).reduce((sum, one) => sum + one.hand.length, 0) >= effect.count * perInvestigators(table, effect);
  NEED_WORDS.needGroupHand = '같은 장소 조사자들의 손 카드가 모자라요';

  Object.assign(CARD_EFFECTS, {
    slidePlace: effectSlidePlace,
    facePeek: effectFacePeek,
    pilePeek: effectPilePeek,
    pileOrder: effectPileOrder,
    pileChoose: effectPileChoose,
    placeSink: effectPlaceSink,
    pileSink: (table, seat, item, effect) => {
      const pile = pileOf(table, effect.name);
      pile.push(...pile.splice(0, 1));
    },
    pileCull: effectPileCull,
    pileDropOne: (table, seat, item, effect) => dropFromPile(table, pileOf(table, effect.name), effect.code),
    groupHand: effectGroupHand,
    handFrom: (table, seat, item, effect) => runEffects(table, table.seats[effect.who], item, MKH.auto.parseEffects('손 1장 골라 버리기')),
    asidePick: effectAsidePick,
    asideToHand: (table, seat, item, effect) => {
      if (takeAside(table, effect.code)) {
        seat.hand.push(effect.code);
        moveLog(table, seat.name + ': 따로 둔 「' + nameOf(effect.code) + '」을(를) 손으로 가져왔어요.', effect.code);
      }
    },
    placeOver: effectPlaceOver,
    timesDo: (table, seat, item, effect) => {
      const times = Math.min(20, numberOf(table, seat, item, effect.count));
      for (let nth = 0; nth < times; nth += 1) {
        runEffects(table, seat, item, effect.effects);
      }
    },
    tellCard: (table, seat, item, effect) => log(table, seat.name + '이(가) 본 카드는 「' + nameOf(effect.code) + '」이에요.'),
    thatClueFill: thatPlace((table, seat, place) => {
      place.clues = Math.max(place.clues || 0, clueCount(table, MKH.data.card(place.code) || {}));
      autoLog(table, '「' + nameOf(place.code) + '」 — 단서 ' + place.clues + '개.');
    }),
  });

  /* 갈림길 · 곁방: 아직 판에 없는 것 가운데 무작위로 몇 장. */
  function stepPlaceLinkedSome(table, step) {
    const aside = table.aside.concat((table.piles || []).flatMap((pile) => pile.codes));
    const left = step.codes.filter((code) => !placesWith(table, [code]).length && aside.includes(code));
    shuffle(left);
    left.slice(0, step.count).forEach((code) => stepPlaceLinked(table, { codes: [code], where: step.where }));
    if (!left.length) {
      log(table, '알림 — 따로 둔 카드에 놓을 장소가 더 없어요.');
    }
  }

  SETUP_STEPS.placeLinkedSome = stepPlaceLinkedSome;
