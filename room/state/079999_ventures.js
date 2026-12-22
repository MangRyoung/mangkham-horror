  /* ── 조각 079999_ventures.js — 펴면 판이 비어 있던 시나리오 넷(루가루의 저주 · 시간을 넘나드는 계략 · 한탕과 허탕 · 광기의 미궁)의 준비와 카드놀이 ── */
  /* 12-22 10:50 망령 「차례대로 전부」. ── 게임 아이콘 「패」(한탕과 허탕) ── 조우 카드 글 끝에 적힌 「♥4 · ♣Q」. J · Q · K 는 10 으로 세고, 연속은 4 ~ 10 · J · Q · K 차례다. */
  const RANK_ORDER = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const FACE_VALUE = 10;
  const SUITS = ['♥', '♦', '♣', '♠'];
  const RED_SUITS = ['♥', '♦'];

  function iconOf(code) {
    const card = MKH.data.card(code) || {};
    const found = String(card.text_en || card.text || '').match(/([♥♦♣♠])\s*(10|[2-9AJQK])\s*$/);
    return found ? { code, suit: found[1], rank: found[2] } : null;
  }

  const iconWord = (icon) => icon.suit + icon.rank;
  const iconValue = (icon) => (icon.rank === 'A' ? 1 : Number(icon.rank) || FACE_VALUE);
  const iconSum = (icons) => sumBy(icons, iconValue);

  function inSequence(icons) {
    const spots = icons.map((icon) => RANK_ORDER.indexOf(icon.rank)).sort((one, other) => one - other);
    return spots.every((spot, at) => !at || spot === spots[at - 1] + 1);
  }

  /* 바카라: 두 장의 합이 18 을 넘으면 플레이어, 못 미치면 뱅커, 같으면 타이. */
  const BACCARAT_LINE = 18;

  function calledRight(icons, word) {
    const total = iconSum(icons);
    const answers = {
      빨강: () => RED_SUITS.includes(icons[0].suit),
      검정: () => !RED_SUITS.includes(icons[0].suit),
      플레이어: () => total > BACCARAT_LINE,
      뱅커: () => total < BACCARAT_LINE,
      타이: () => total === BACCARAT_LINE,
    };
    return answers[word] ? answers[word]() : icons[0].rank === word.replace('랭크 ', '');
  }

  /* 「만약 패 …」의 말 → 판단. */
  const DEAL_TESTS = [
    [/^연속$/, (table, icons) => inSequence(icons)],
    [/^같은 무늬$/, (table, icons) => icons.every((icon) => icon.suit === icons[0].suit)],
    [/^같은 랭크 (\d+)$/, (table, icons, found) => icons.some((icon) => icons.filter((one) => one.rank === icon.rank).length >= Number(found[1]))],
    [/^무늬 (\S+)$/, (table, icons, found) => icons.some((icon) => found[1].split('|').includes(icon.suit))],
    [/^아이콘 (\S+)$/, (table, icons, found) => icons.some((icon) => iconWord(icon) === found[1])],
    [/^합 (\d+) 이상$/, (table, icons, found) => iconSum(icons) >= Number(found[1])],
    [
      /^판의 적 랭크$/,
      (table, icons) => {
        const ranks = table.enemies.map((enemy) => (iconOf(enemy.code) || {}).rank);
        return icons.some((icon) => ranks.includes(icon.rank));
      },
    ],
    [/^부른 대로$/, (table, icons) => (table.called || []).every((word) => calledRight(icons, word))],
  ];

  function dealFits(table, tests, icons) {
    return (
      icons.length > 0 &&
      tests.some((test) => {
        const [pattern, check] = DEAL_TESTS.find(([one]) => one.test(test)) || [];
        return pattern ? check(table, icons, test.match(pattern)) : false;
      })
    );
  }

  /* 아이콘 n개를 마음대로 바꾸면 되는가 — 되면 바꾼 패를 돌려준다. */
  function wildDeal(table, tests, icons, count) {
    if (dealFits(table, tests, icons)) {
      return icons;
    }
    if (!count) {
      return null;
    }
    for (let at = 0; at < icons.length; at += 1) {
      for (const suit of SUITS) {
        for (const rank of RANK_ORDER) {
          const made = wildDeal(
            table,
            tests,
            icons.map((icon, index) => (index === at ? { code: icon.code, suit, rank } : icon)),
            count - 1,
          );
          if (made) {
            return made;
          }
        }
      }
    }
    return null;
  }

  /* 피해로 쓰러지지 않는 적의 체력이 다했나(광기의 미궁 — 에익소돌론). */
  IF_CHECKS.foeSpent = (table, seat, cond) =>
    table.enemies.some((enemy) => codeFits(cond.codes, enemy) && enemy.damage >= enemyHealth(table, MKH.data.card(enemy.code), enemy));

  /* 내 장소나 이어진 장소에 적이 있나. */
  IF_CHECKS.foeClose = (table, seat) => {
    const here = placeOf(table, seat.at);
    const near = here ? [here].concat(neighbors(table, here)).map((place) => place.uid) : [];
    return table.enemies.some((enemy) => near.includes(enemy.at));
  };

  IF_CHECKS.dealt = (table, seat, cond) => dealFits(table, cond.tests, table.dealt || []);

  /* 조우 덱이 떨어지면 이번에 버린 것은 두고 나머지 버린 더미를 섞어 잇는다. */
  function dealFrom(table, count, kept) {
    const codes = [];
    while (codes.length < count) {
      if (!table.enc.deck.length) {
        const held = kept.concat(codes);
        const rest = table.enc.discard.slice();
        held.forEach((code) => rest.includes(code) && rest.splice(rest.indexOf(code), 1));
        table.enc.discard = held;
        table.enc.deck = shuffle(rest);
        if (!rest.length) {
          break;
        }
        log(table, '조우 덱이 떨어져 버린 더미를 섞었어요.');
      }
      const code = table.enc.deck.shift();
      table.enc.discard.push(code);
      codes.push(code);
    }
    return codes;
  }

  Object.assign(
    COUNT_OF,
    Object.fromEntries(SUITS.map((suit) => ['패 ' + suit, (table) => (table.dealt || []).filter((icon) => icon.suit === suit).length])),
  );

  function tellDeal(table, item, word) {
    autoLog(
      table,
      '「' +
        nameOf(item.code) +
        '」 — ' +
        word +
        ': ' +
        (table.dealt.map((icon) => iconWord(icon) + ' 「' + nameOf(icon.code) + '」').join(' · ') || '없음'),
    );
  }

  const readIcons = (codes) => codes.map(iconOf).filter(Boolean);

  function effectDeal(table, seat, item, effect) {
    const codes = dealFrom(table, effect.count, []);
    table.dealt = readIcons(codes);
    tellDeal(table, item, '조우 덱 맨 위 ' + codes.length + '장');
    happen('조우 덱 버림', { seat: seat && seat.id, place: seat && seat.at });
    dealSettle(table, seat, item, effect);
  }

  /* 이긴 패가 아니면 멀리건 · 아이콘 바꾸기를 묻고, 할 것이 없으면 뒤의 일을 한다. */
  function dealSettle(table, seat, item, effect) {
    const goal = effect.effects.find((one) => one.op === 'ifThen' && one.cond.kind === 'dealt');
    const won = !goal || dealFits(table, goal.cond.tests, table.dealt);
    const choices = won ? [] : swapChoices(table, seat, item, goal.cond.tests, effect).concat(redoChoices(table, effect));
    if (!choices.length) {
      runEffects(table, seat, item, effect.effects);
      return;
    }
    const stay = { text: '이대로 (' + table.dealt.map(iconWord).join(' ') + ')', effects: effect.effects };
    askOne(table, seat, item, [stay].concat(choices), '');
  }

  /* 멀리건: 바꿀 카드를 하나씩 고르고(picked) 「고른 것 새로 뽑기」. */
  function redoChoices(table, effect) {
    if (!effect.redo) {
      return [];
    }
    const picked = effect.picked || [];
    const keep = Object.assign({}, effect);
    const swaps = table.dealt
      .map((icon, at) => ({ icon, at }))
      .filter(({ at }) => !picked.includes(at))
      .map(({ icon, at }) => ({
        text: iconWord(icon) + ' 바꾸기 (「' + nameOf(icon.code) + '」)',
        tile: { card: icon.code },
        effects: [Object.assign({}, keep, { op: 'dealPick', picked: picked.concat(at) })],
      }));
    const draw = {
      text: '고른 ' + picked.length + '장 새로 뽑기',
      effects: [Object.assign({}, keep, { op: 'dealRedo', picked })],
    };
    return (picked.length ? [draw] : []).concat(swaps);
  }

  function effectDealRedo(table, seat, item, effect) {
    const fresh = readIcons(
      dealFrom(
        table,
        effect.picked.length,
        table.dealt.map((icon) => icon.code),
      ),
    );
    table.dealt = table.dealt.filter((icon, at) => !effect.picked.includes(at)).concat(fresh);
    tellDeal(table, item, '멀리건 뒤');
    dealSettle(table, seat, item, Object.assign({}, effect, { op: 'deal', redo: effect.redo - 1, picked: [] }));
  }

  /* 타짜: 게임 장소에서 소진 · 경보 +1 로 아이콘을 바꾼다 — 바꾸면 이기는 때만 묻는다. */
  function swapChoices(table, seat, item, tests, effect) {
    const isGame = hasTrait({ code: item.code }, 'Game');
    const [asset] = seat.play.filter((one) => !one.exhausted && MKH.auto.dealSwap(one.code) && (isGame || MKH.auto.dealSwap(one.code).anywhere));
    const made = asset && wildDeal(table, tests, table.dealt, MKH.auto.dealSwap(asset.code).count);
    return made
      ? [
          {
            text: '「' + nameOf(asset.code) + '」 소진 · 경보 +1 — ' + made.map(iconWord).join(' ') + ' (으)로 바꾸기',
            tile: { card: asset.code, owner: seat.id },
            effects: [{ op: 'dealWild', asset: asset.uid, icons: made, effects: effect.effects }],
          },
        ]
      : [];
  }

  function effectDealWild(table, seat, item, effect) {
    const asset = zoneItem(seat, 'play', effect.asset);
    if (asset) {
      asset.exhausted = true;
      raiseAlarm(table, seat, 1);
    }
    table.dealt = effect.icons;
    tellDeal(table, item, '아이콘을 바꾼 패');
    runEffects(table, seat, item, effect.effects);
  }

  /* 부르기는 여러 겹일 수 있다(색 → 랭크) — 첫 겹에서 비운다. */
  function effectDealCall(table, seat, item, effect) {
    askOne(
      table,
      seat,
      item,
      effect.words.map((word) => ({ text: word, effects: [{ op: 'dealCalled', word, more: Boolean(effect.more), effects: effect.effects }] })),
      '',
    );
  }

  function effectDealCalled(table, seat, item, effect) {
    table.called = (effect.more ? table.called || [] : []).concat(effect.word);
    log(table, seat.name + ': 「' + table.called.join(' · ') + '」을(를) 불렀어요.');
    runEffects(
      table,
      seat,
      item,
      effect.effects.map((one) => (one.op === 'dealCall' ? Object.assign({}, one, { more: true }) : one)),
    );
  }

  /* ── 그 밖의 일 ── */
  function walkTo(table, enemy, place) {
    enemy.at = place.uid;
    autoLog(table, '「' + nameOf(enemy.code) + '」이(가) 「' + nameOf(place.code) + '」(으)로 옮겨 갔어요.');
    if (!enemy.engaged) {
      engageIfAlone(table, enemy, null);
    }
  }

  function effectNamedWalk(table, seat, item, effect) {
    const enemy = table.enemies.find((one) => codeFits(effect.codes, one));
    if (!enemy) {
      return;
    }
    const spots = placesByRules(table, seat, item, effect.rules);
    askOne(
      table,
      seat || standingSeats(table)[0] || seatList(table)[0],
      item,
      spots.map((place) => ({
        text: nameOf(place.code),
        tile: { place: place.uid },
        effects: [{ op: 'walkEnemy', enemy: enemy.uid, place: place.uid }],
      })),
      '「' + nameOf(enemy.code) + '」이(가) 옮겨 갈 장소가 없어요.',
    );
  }

  /* 「한 단계에 그만큼 피해를 받으면」: 그 적의 이번 단계 피해를 모아, 처음 닿는 순간에만. */
  function effectPhaseHurt(table, seat, item, effect) {
    const enemy = table.enemies.find((one) => one.uid === item.uid);
    if (!enemy) {
      return;
    }
    const now = table.round + '/' + table.phase;
    const before = enemy.hurtIn && enemy.hurtIn.when === now ? enemy.hurtIn.sum : 0;
    const sum = before + ((table.event || {}).count || 1);
    enemy.hurtIn = { when: now, sum };
    const line = effect.count * (effect.per ? table.order.length : 1);
    if (before < line && sum >= line) {
      runEffects(table, seat, item, effect.effects);
    }
  }

  /* 가능성의 덱: 따로 쌓은 카드를 한 장 뽑아 그 아이콘의 일을 하고, 캠페인 동안 빠진다. */
  function effectDealPile(table, seat, item, effect) {
    const code = pileOf(table, effect.name).shift();
    if (!code) {
      log(table, '알림 — 「' + effect.name.replace(/_/g, ' ') + '」 더미에 카드가 없어요.');
      return;
    }
    table.dealt = readIcons([code]);
    tellDeal(table, item, '뽑은 카드');
    runEffects(table, seat, item, effect.effects);
  }

  function effectRandomOf(table, seat, item, effect) {
    const [option] = shuffle(effect.options.slice());
    log(table, '「' + nameOf(item.code) + '」: 무작위로 하나를 골랐어요.');
    runEffects(table, seat, item, option.effects);
  }

  function takeThreadCard(table, code) {
    const name = threadDecks(table).find((one) => (table[one].attached || []).some((card) => card.code === code));
    if (!name) {
      return null;
    }
    const card = table[name].attached.find((one) => one.code === code);
    table[name].attached = table[name].attached.filter((one) => one !== card);
    return card;
  }

  function effectControlAnywhere(table, seat, item, effect) {
    if (!takeThreadCard(table, effect.code)) {
      effectControlCard(table, seat, item, { codes: [effect.code] });
      return;
    }
    putInPlay(table, seat, playItem(table, effect.code));
    moveLog(table, seat.name + ': 「' + nameOf(effect.code) + '」을(를) 조종해요.', effect.code, { seat });
  }

  Object.assign(CARD_EFFECTS, {
    deal: effectDeal,
    dealPick: (table, seat, item, effect) => dealSettle(table, seat, item, effect),
    dealRedo: effectDealRedo,
    dealWild: effectDealWild,
    dealCall: effectDealCall,
    randomOf: effectRandomOf,
    dealPile: effectDealPile,
    dealCalled: effectDealCalled,
    namedWalk: effectNamedWalk,
    walkEnemy: (table, seat, item, effect) => {
      const enemy = table.enemies.find((one) => one.uid === effect.enemy);
      const place = placeOf(table, effect.place);
      if (enemy && place) {
        walkTo(table, enemy, place);
      }
    },
    phaseHurt: effectPhaseHurt,
    controlAnywhere: effectControlAnywhere,
    roleTake: effectRoleTake,
  });

  /* ── 준비 ── */
  STEP_GUARD_CHECKS.besideHas = (table, step) => (table.agendaSide || []).some((item) => step.besideHas.some((code) => sameCard(item.code, code)));
  STEP_GUARD_CHECKS.maxPlayers = (table, step) => table.order.length <= step.maxPlayers;

  /* 더미마다 한 줄: 이름 차례 = 줄, 더미 안의 카드 번호 차례 = 칸. */
  function layRegion(table, names, name) {
    const pile = pileOf(table, name);
    pile
      .splice(0)
      .sort()
      .forEach((code, col) => table.places.push(newPlaceAt(table, code, names.indexOf(name), col)));
    log(table, '「' + name.replace(/_/g, ' ') + '」의 장소를 판에 놓았어요.');
  }

  function stepRegions(table, step) {
    const full = shuffle(step.names.filter((name) => pileOf(table, name).length));
    if (step.all) {
      full.forEach((name) => layRegion(table, step.names, name));
      return;
    }
    const [gone, first] = full;
    pileOf(table, gone).splice(0);
    log(table, '「' + gone.replace(/_/g, ' ') + '」의 장소 셋을 게임에서 뺐어요.');
    layRegion(table, step.names, first);
  }

  function stepRoles(table, step) {
    const seats = seatList(table);
    seats.concat(seats.length === 1 ? seats : []).forEach((seat) => askRole(table, seat, step.codes));
  }

  function askRole(table, seat, codes) {
    const item = { code: table.ref || seat.code };
    askOne(
      table,
      seat,
      item,
      codes.map((code) => ({ text: '「' + nameOf(code) + '」', tile: { card: code }, effects: [{ op: 'roleTake', code, codes }] })),
      '',
    );
  }

  DECIDE_CAN.roleTake = (table, seat, item, effect) => table.aside.some((code) => sameCard(code, effect.code));

  function effectRoleTake(table, seat, item, effect) {
    table.aside.splice(
      table.aside.findIndex((code) => sameCard(code, effect.code)),
      1,
    );
    putInPlay(table, seat, playItem(table, effect.code));
    moveLog(table, seat.name + ': 역할 「' + nameOf(effect.code) + '」을(를) 맡았어요.', effect.code, { seat });
    const asking = (table.decides || []).filter(
      (entry) => entry.options && entry.options.some((option) => (option.effects[0] || {}).op === 'roleTake'),
    );
    if (asking.length <= 1) {
      table.aside = table.aside.filter((code) => !effect.codes.some((role) => sameCard(code, role)));
    }
  }

  function stepCluesToPlace(table, step) {
    const place = boardPlaceOf(table, step.places);
    const card = boardCards(table, step.codes)[0];
    if (!place || !card) {
      log(table, '알림 — 「' + nameOf(step.codes[0]) + '」이나 옮길 장소가 판에 없어요. 단서를 손으로 옮겨 주세요.');
      return;
    }
    place.clues = (place.clues || 0) + (card.clues || 0);
    autoLog(table, '「' + nameOf(card.code) + '」의 단서 ' + (card.clues || 0) + '개를 「' + nameOf(place.code) + '」(으)로 옮겼어요.');
    card.clues = 0;
  }

  function stepOntoAct(table, step) {
    takeAnywhere(table, step.code);
    if (attachToThread(table, 'act', step.code)) {
      table.act.attached[table.act.attached.length - 1].clues = step.clues;
    }
  }

  function stepBesideAgenda(table, step) {
    step.codes.forEach((code) => {
      takeAnywhere(table, code);
      table.agendaSide = (table.agendaSide || []).concat({
        uid: nextUid(table),
        code,
        clues: MKH.auto.count(step.clues, Math.max(1, table.order.length)),
      });
      moveLog(table, '「' + nameOf(code) + '」을(를) 주요사건 옆에 놓았어요.', code);
    });
  }

  function stepBesideFlip(table, step) {
    (table.agendaSide || [])
      .filter((item) => step.codes.includes(item.code) && otherFace(item.code))
      .forEach((item) => {
        item.code = otherFace(item.code);
        moveLog(table, '주요사건 옆의 「' + nameOf(item.code) + '」을(를) 뒤집었어요.', item.code);
      });
  }

  function stepOneSeatTo(table, step) {
    const place = placesWith(table, [step.code])[0];
    const [seat] = shuffle(standingSeats(table).slice());
    if (place && seat) {
      seat.at = place.uid;
      log(table, '무작위로 ' + seat.name + '이(가) 「' + nameOf(place.code) + '」에 있어요.');
      if (!place.revealed) {
        toggleReveal(table, place);
      }
    }
  }

  Object.assign(SETUP_STEPS, {
    threadDeck: (table, step) => {
      step.codes.forEach((code) => takeAside(table, code) || takeFromPiles(table, code));
      table[step.thread].codes = step.codes.slice();
      table[step.thread].at = 0;
    },
    besideAgenda: stepBesideAgenda,
    besideFlip: stepBesideFlip,
    ontoAct: stepOntoAct,
    ring: (table, step) => {
      table.rings = (table.rings || []).concat([step.codes]);
    },
    alarmStart: (table, step) => {
      table.alarmOn = true;
      Object.assign(table, step.most ? { alarmLeast: step.count, alarmMost: step.most } : {});
      seatList(table).forEach((seat) => (seat.alarm = step.count));
    },
    regions: stepRegions,
    oneSeatTo: stepOneSeatTo,
    cluesToPlace: stepCluesToPlace,
    roles: stepRoles,
  });

  /* 고리에서 그 적의 다음 장소(시계 · 반대) — 고리의 장소가 판에 없으면 건너뛴다. */
  function ringNext(table, enemy, back) {
    const here = placeOf(table, enemy.at);
    const fits = (place, code) => sameCard(place.code, code);
    const ring = (table.rings || []).find((codes) => here && codes.some((code) => fits(here, code)));
    const stops = ring ? ring.map((code) => table.places.find((place) => fits(place, code))).filter(Boolean) : [];
    const at = stops.indexOf(here);
    return stops.length > 1 ? stops[(at + (back ? stops.length - 1 : 1)) % stops.length] : null;
  }
