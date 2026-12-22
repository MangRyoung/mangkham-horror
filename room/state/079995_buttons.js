  /* ── 조각 079995_buttons.js — 단추의 남은 대가 · 장소 밑 카드(js/auto/01_effects_world_under.js, 12-22 망령 「차례대로 전부」) ── */
  const ANY_ICONS = ['willpower', 'intellect', 'combat', 'agility', 'wild'];

  /* 카드 한 장이 그 아이콘으로 몇 개인지(만능도 셈). 아이콘을 정하지 않으면 모든 아이콘. */
  function iconWorth(code, icon) {
    const card = MKH.data.card(code) || {};
    return icon ? Math.max(0, iconsOf(code, icon)) : sumBy(ANY_ICONS, (key) => card['skill_' + key] || 0);
  }

  function payingSeats(table, seat, effect) {
    return effect.group ? standingSeats(table).filter((one) => one.at === seat.at) : [seat];
  }

  /* 「손에서 아이콘 합이 n개 되게 버린다」 — 같은 장소의 조사자들이 함께 내기도 한다. 한 장씩 고른다. */
  function effectIconPay(table, seat, item, effect) {
    if (effect.count <= 0) {
      return;
    }
    const options = payingSeats(table, seat, effect).flatMap((one) =>
      Array.from(new Set(one.hand))
        .filter((code) => iconWorth(code, effect.icon) > 0)
        .map((code) => ({
          text: nameOf(code) + ' (' + (effect.group ? one.name + ' · ' : '') + '아이콘 ' + iconWorth(code, effect.icon) + ')',
          tile: { card: code, owner: one.id },
          effects: [
            { op: 'forSeat', to: one.id, effects: [{ op: 'costDropOne', code, uid: '' }] },
            Object.assign({}, effect, { count: effect.count - iconWorth(code, effect.icon) }),
          ],
        })),
    );
    askOne(table, seat, item, options, '버릴 아이콘이 모자라요 — 되돌리기를 눌러 주세요.');
  }

  NEEDS.needIcons = (table, card, effect, seat) =>
    sumBy(payingSeats(table, seat, effect), (one) => sumBy(one.hand, (code) => iconWorth(code, effect.icon))) >= effect.count;
  NEED_WORDS.needIcons = '손의 아이콘이 모자라요';

  const cashHere = (table, seat) =>
    sumBy(
      standingSeats(table).filter((one) => one.at === seat.at),
      (one) => one.resources || 0,
    );

  NEEDS.needGroupCash = (table, card, effect, seat) => cashHere(table, seat) >= effect.count * perInvestigators(table, effect);
  NEED_WORDS.needGroupCash = '같은 장소의 조사자들 자원이 모자라요';

  function effectGroupCash(table, seat, item, effect) {
    let left = effect.count * perInvestigators(table, effect);
    const paid = [];
    standingSeats(table)
      .filter((one) => one.at === seat.at)
      .sort((one, two) => two.resources - one.resources)
      .forEach((one) => {
        const give = Math.min(one.resources, left);
        one.resources -= give;
        left -= give;
        if (give) {
          paid.push(one.name + ' ' + give);
        }
      });
    log(table, '함께 낸 자원 — ' + paid.join(', ') + '.');
  }

  const PEEK_FITS = {
    장소: (code) => (MKH.data.card(code) || {}).type_code === 'location',
    숨김: (code) => isHidden(code),
    특성: (code, traits) => traitsFit(code, traits),
  };

  /* 조우 덱 위에서 버린 카드(table.peeked) 가운데 맞는 것을 뽑는다(에메랄드 문 너머 · 거인의 계단 · 진실과 거짓). */
  function effectPeekTake(table, seat, item, effect) {
    const fits = (table.peeked || []).filter((code) => PEEK_FITS[effect.what](code, effect.traits));
    if (effect.all) {
      fits.forEach((code) => runEffects(table, seat, item, [{ op: 'drawCode', code }]));
    } else if (fits.length) {
      askOne(
        table,
        seat,
        item,
        Array.from(new Set(fits)).map((code) => ({
          text: '「' + nameOf(code) + '」 뽑기',
          tile: { card: code },
          effects: [{ op: 'drawCode', code }],
        })),
        '뽑을 카드가 없어요.',
      );
    } else {
      log(table, '알림 — 버린 카드에 맞는 카드가 없어요.');
    }
  }

  function effectDrawAsideAny(table, seat, item, effect) {
    const pool = table.aside.filter((code) => (MKH.data.card(code) || {}).encounter_code && traitsFit(code, effect.traits));
    if (!pool.length) {
      log(table, '알림 — 따로 둔 카드에 뽑을 것이 없어요.');
      return;
    }
    const [code] = shuffle(pool);
    table.aside.splice(table.aside.indexOf(code), 1);
    drawThisFor(table, seat, code);
  }

  const underMe = (table, seat) => (placeOf(table, seat.at) || {}).under || [];

  NEEDS.needUnder = (table, card, effect, seat) => underMe(table, seat).length > 0;
  NEED_WORDS.needUnder = '이 장소 밑에 카드가 없어요';

  /* 장소 밑의 카드(place.under)를 뽑는다. 이야기 자산을 조종하는 시나리오면 따로 둔 곳을 거쳐 내 플레이 영역으로. */
  function effectUnderDraw(table, seat, item, effect) {
    const pile = underMe(table, seat);
    if (!pile.length) {
      log(table, '알림 — 이 장소 밑에 카드가 없어요.');
      return;
    }
    const at = effect.any ? pile.indexOf(shuffle(pile.slice())[0]) : 0;
    const [code] = pile.splice(at, 1);
    if (effect.control && (MKH.data.card(code) || {}).type_code === 'asset') {
      table.aside.push(code);
      runEffects(table, seat, item, MKH.auto.parseEffects('조종하기 ' + code));
      return;
    }
    drawThisFor(table, seat, code);
  }

  function effectNamedKeysToFoe(table, seat, item, effect) {
    const foe = targetEnemy(table);
    const moved = (seat.keys || []).filter((key) => effect.keys.includes(key));
    if (!foe || !moved.length) {
      return;
    }
    seat.keys = seat.keys.filter((key) => !effect.keys.includes(key));
    foe.keys = (foe.keys || []).concat(moved);
    log(table, seat.name + '의 열쇠 ' + moved.length + '개를 「' + nameOf(foe.code) + '」에 얹었어요.');
  }

  const ICON_NAMES = { willpower: '의지', intellect: '지식', combat: '힘', agility: '민첩' };

  /* 「손님 하나와 그 카드의 능력 아이콘 하나를 골라 그 능력으로 판정」(한겨울의 연회). */
  function effectIconTest(table, seat, item, effect) {
    const cards = ((placeOf(table, seat.at) || {}).attach || []).map((one) => one.code || one).filter((code) => hasTraitCode(code, effect.trait));
    const options = Array.from(new Set(cards)).flatMap((code) =>
      Object.keys(ICON_NAMES)
        .filter((key) => (MKH.data.card(code) || {})['skill_' + key])
        .map((key) => ({
          text: nameOf(code) + ' (' + ICON_NAMES[key] + ' 판정)',
          tile: { card: code },
          effects: MKH.auto.parseEffects(
            '판정 ' + ICON_NAMES[key] + ' ' + effect.difficulty + '; 이 판정 교섭; 성공하면 ' + effect.win.split('그 카드').join(code),
          ),
        })),
    );
    askOne(table, seat, item, options, '이 장소에 고를 카드가 없어요.');
  }

  /* 「준비될 때까지 그 장소의 장막 -1」(피버디 씨): 고른 곳은 카드에 적어 두고, 그 카드가 소진된 동안만 센다 — 준비되면 저절로 풀린다. */
  function effectShadePlace(table, seat, item, effect) {
    askOne(
      table,
      seat,
      item,
      table.places
        .filter((place) => place.revealed)
        .map((place) => ({ text: nameOf(place.code), tile: { place: place.uid }, effects: [{ op: 'shadeHere', place: place.uid, by: effect.by }] })),
      '고를 장소가 없어요.',
    );
  }

  function effectShadeHere(table, seat, item, effect) {
    const card = zoneItem(seat, 'play', item.uid);
    if (card) {
      card.shade = { place: effect.place, by: effect.by };
      log(
        table,
        '「' + nameOf(card.code) + '」이(가) 준비될 때까지 「' + nameOf(placeOf(table, effect.place).code) + '」의 장막값 -' + effect.by + '.',
      );
    }
  }

  function shadeOver(table, place) {
    return sumBy(
      zoneItems(table).filter((card) => card.exhausted && card.shade && card.shade.place === place.uid),
      (card) => card.shade.by,
    );
  }

  /* 나무 썰매: 고른 조사자의 덱 위에서 물품 · 보급품을 골라 이 카드에 뒷면으로 붙이고 그 덱을 섞는다. */
  function effectPackUnder(table, seat, item, effect) {
    const looked = effect.looked || seat.deck.slice(0, effect.count);
    const fits = Array.from(new Set(looked.filter((code) => traitsFit(code, effect.traits) && !isWeakness(code))));
    const host = zoneItems(table).find((card) => card.uid === item.uid);
    const done = [{ op: 'packDone' }];
    if (!host || !fits.length || effect.most <= 0) {
      runEffects(table, seat, item, done);
      return;
    }
    const rest = (code) => {
      const left = looked.slice();
      left.splice(left.indexOf(code), 1);
      return Object.assign({}, effect, { looked: left, most: effect.most - 1 });
    };
    askOne(
      table,
      seat,
      item,
      fits
        .map((code) => ({ text: nameOf(code) + ' 붙이기', tile: { card: code, owner: seat.id }, effects: [{ op: 'packOne', code }, rest(code)] }))
        .concat([{ text: '그만 고르고 덱 섞기', effects: done }]),
      '고를 카드가 없어요.',
    );
  }

  function effectPackOne(table, seat, item, effect) {
    const host = zoneItems(table).find((card) => card.uid === item.uid);
    const at = seat.deck.indexOf(effect.code);
    if (host && at >= 0) {
      seat.deck.splice(at, 1);
      host.attached = (host.attached || []).concat({ code: effect.code, owner: seat.id });
      moveLog(table, seat.name + ': 「' + nameOf(effect.code) + '」을(를) 「' + nameOf(host.code) + '」에 붙였어요.', effect.code, { seat });
    }
  }

  /* 몰락의 순간 앞 세 장: 성공한 장소를 시대의 성물에 뒷면으로 붙인다 — 더미에 두면 주요목적의 목표가 장수로 읽는다. */
  function effectPlaceToPile(table, seat, item, effect) {
    const here = placeOf(table, seat.at);
    const goal = placesWith(table, effect.codes)[0];
    if (!here || !goal || here === goal) {
      log(table, '알림 — 옮겨 갈 장소가 판에 없어요. 손으로 처리해 주세요.');
      return;
    }
    stepEmptyPlace(table, { from: [here.code], to: [goal.code] });
    pileOf(table, effect.name).push(liftPlace(table, here).code);
    moveLog(table, '「' + nameOf(here.code) + '」을(를) 「' + effect.name.split('_').join(' ') + '」 더미에 붙였어요.', here.code);
  }

  function effectAgendaPickDoom(table, seat, item, effect) {
    const decks = threadDecks(table).filter((name) => isAgendaDeck(name) && !table[name].done);
    askOne(
      table,
      seat,
      item,
      decks.map((name) => ({
        text: nameOf(table[name].codes[table[name].at]) + '에 파멸 ' + (effect.count > 0 ? '+' : '') + effect.count,
        tile: { card: table[name].codes[table[name].at] },
        effects: [{ op: 'agendaDoomOn', name, count: effect.count }],
      })),
      '주요사건이 없어요.',
    );
  }

  function effectWeakBack(table, seat, item) {
    const weak = Array.from(new Set(seat.discard.filter(isWeakness)));
    askOne(
      table,
      seat,
      item,
      weak.map((code) => ({ text: nameOf(code) + ' 섞기', tile: { card: code, owner: seat.id }, effects: [{ op: 'weakBackOne', code }] })),
      '버린 더미에 약점이 없어요.',
    );
  }

  TAILED_COUNTS.unshift(
    [/^더미 (\S+) 카드 (\S+)$/, (table, seat, found) => pileOf(table, found[1]).filter((code) => found[2].split('|').includes(code)).length],
    /* 요제프 마이거 「판의 다른 [은빛 황혼회] 적에 파멸이 없으면」. */
    [
      /^다른 특성 적 파멸 (\S+)$/,
      (table, seat, found, item) =>
        table.enemies
          .filter((enemy) => enemy.uid !== (item || {}).uid && traitsFit(enemy.code, found[1].split('|')))
          .reduce((sum, enemy) => sum + (enemy.doom || 0), 0),
    ],
  );

  Object.assign(COUNT_OF, {
    '내 장소 단서': (table, seat) => (placeOf(table, seat.at) || {}).clues || 0,
    '버린 더미 약점': (table, seat) => seat.discard.filter(isWeakness).length,
    '판 장소 단서': (table) => sumBy(table.places, (place) => place.clues || 0),
    '덮인 장소 수': (table) => table.places.filter((place) => !place.revealed).length,
  });

  Object.assign(CARD_EFFECTS, {
    iconPay: effectIconPay,
    groupCash: effectGroupCash,
    peekTake: effectPeekTake,
    drawAsideAny: effectDrawAsideAny,
    underDraw: effectUnderDraw,
    namedKeysToFoe: effectNamedKeysToFoe,
    iconTest: effectIconTest,
    shadePlace: effectShadePlace,
    shadeHere: effectShadeHere,
    placeToPile: effectPlaceToPile,
    agendaPickDoom: effectAgendaPickDoom,
    agendaDoomOn: (table, seat, item, effect) => {
      const deck = table[effect.name];
      if (effect.count > 0) {
        placeDoom(table, effect.name, effect.count);
      } else {
        deck.doom = Math.max(0, deck.doom + effect.count);
      }
      autoLog(table, '「' + nameOf(deck.codes[deck.at]) + '」 파멸 ' + (effect.count > 0 ? '+' : '') + effect.count + '.');
    },
    weakBack: effectWeakBack,
    weakBackOne: (table, seat, item, effect) => {
      if (mixBarred(table, seat, [effect.code])) {
        return;
      }
      seat.discard.splice(seat.discard.indexOf(effect.code), 1);
      seat.deck = shuffle(seat.deck.concat(effect.code));
      moveLog(table, seat.name + ': 「' + nameOf(effect.code) + '」을(를) 덱에 섞었어요.', effect.code, { seat });
    },
    packUnder: effectPackUnder,
    packOne: effectPackOne,
    packDone: (table, seat) => {
      seat.deck = shuffle(seat.deck);
      log(table, seat.name + ': 덱을 섞었어요.');
    },
  });
