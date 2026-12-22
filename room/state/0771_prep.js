  /* ── 조각 0771_prep.js — 캠페인 기록을 읽는 준비(맡기기 · 기록지 카드 · 납치된 조사자 · 이어 가는 피해와 경보) ── */

  /* 12-23 03:34 망령 「시나리오 특수 기믹 있는거 그 외 있으면 정비 해두고」: 펴기 전 물음의 답 아래에 알림 글로만 있던 준비.
     기록을 못 읽었으면(진행 없이 폈거나 다르게 적었으면) 하지 않고 무엇을 하면 되는지 알린다. */
  const inDecks = (table, code) => seatList(table).find((seat) => seat.deck.concat(seat.hand).includes(code));

  /* 조사자의 덱 · 시작 손에서 한 장 꺼낸다(손에서 빠지면 한 장 다시). */
  function takeFromInvestigators(table, code) {
    const seat = inDecks(table, code);
    if (!seat) {
      return false;
    }
    if (seat.hand.includes(code)) {
      seat.hand.splice(seat.hand.indexOf(code), 1);
      seat.hand.push(...openingHand(seat.deck, 1));
    } else {
      seat.deck.splice(seat.deck.indexOf(code), 1);
    }
    return true;
  }

  function playSlotless(table, seat, code) {
    putInPlay(table, seat, Object.assign(playItem(table, code), { slotless: true }));
  }

  /* 맡기기의 갈 곳(「누구에게 줄까요?」에서 고른 뒤). 적지 않았으면 false — 자산은 플레이 영역, 나머지는 손. */
  const GIVE_WAYS = {
    손으로: (table, seat, code) => seat.hand.push(code),
    '덱에 섞기': (table, seat, code) => shuffle(seat.deck.concat(code)).forEach((card, index) => (seat.deck[index] = card)),
    '칸 없이': playSlotless,
  };

  function giveAsTold(table, seat, code) {
    const way = (table.giveTo || {})[code];
    if (!way) {
      return false;
    }
    delete table.giveTo[code];
    GIVE_WAYS[way](table, seat, code);
    log(table, seat.name + ': 「' + nameOf(code) + '」을(를) 받았어요(' + way + ').');
    return true;
  }

  /* ── 시작 손 · 첫 차례 ── */
  function openingToll(table, seat) {
    const count = Math.min(table.openingToll || 0, seat.hand.length);
    for (let left = count; left > 0; left -= 1) {
      const at = Math.floor(Math.random() * seat.hand.length);
      seat.discard.push(...seat.hand.splice(at, 1));
    }
    if (count) {
      autoLog(table, seat.name + ': 시작 손에서 무작위로 ' + count + '장을 버렸어요.');
    }
  }

  function stepFirstTurn(table, step) {
    seatList(table).forEach((seat) => (seat.actions += step.by));
    log(table, '조사자마다 첫 차례에 행동을 ' + step.by + '번 더 해요.');
  }

  /* 입에 담아선 안 될 맹세의 「용기」: 덱 맨 위 카드를 보지 않고 뒷면으로 — 정신력만 있는 자산. 떠나면 제 카드로 버린 더미에 간다. */
  function stepCourage(table, step) {
    seatList(table).forEach((seat) => {
      const code = seat.deck.shift();
      if (code) {
        seat.play.push({ uid: nextUid(table), code, exhausted: false, tokens: 0, facedown: true, blank: FACEDOWN, bonus: { sanity: step.sanity } });
      }
    });
    log(table, '조사자마다 덱 맨 위 카드를 뒷면으로 놓았어요 — 정신력 ' + step.sanity + '의 용기 자산이에요.');
  }

  /* ── 기록지에 적힌 카드 · 장소 · 조사자 ── */
  function stepNotedGive(table, step) {
    const found = notedCards(table, step.section, step.codes);
    if (found.length) {
      stepAsideFromBox(table, { codes: found });
      stepGiveAsk(table, { codes: found });
      log(table, '기록지에 적힌 카드 ' + found.length + '장을 따로 두었어요 — 되도록 고르게 나눠 가져요: ' + found.map(nameOf).join(', '));
    }
  }

  function stepLeadAsset(table, step) {
    const lead = table.seats[table.order[0]];
    if (lead && (takeAside(table, step.code) || takeFromPiles(table, step.code) || pullFace(table, step.code))) {
      putInPlay(table, lead, playItem(table, step.code));
      log(table, lead.name + ': 「' + nameOf(step.code) + '」을(를) 조종해요.');
    }
  }

  function stepNotedAside(table, step) {
    const marked = (table.noted || {})[step.section] || {};
    const codes = Object.keys(marked).filter((code) => marked[code] && MKH.data.card(code));
    stepAsideFromBox(table, { codes });
    log(
      table,
      codes.length
        ? '기록지에서 고른 「' + codes.map(nameOf).join(' · ') + '」을(를) 따로 두었어요.'
        : '알림 — 기록지에 표시한 카드가 없어요. 있으면 따로 둬 주세요.',
    );
  }

  function stepNotedFlood(table, step) {
    // 기록지에는 「강변」, 카드에는 「아컴 강변」으로 적힌 곳이 있다.
    const names = ((table.noted || {})[step.section] || []).filter((line) => !line.out).map((line) => line.text.trim());
    const flooded = table.places.filter((place) => names.some((name) => nameOf(place.code) === name || nameOf(place.code).endsWith(' ' + name)));
    flooded.forEach((place) => setFlood(place, (place.flood || 0) + 1));
    log(
      table,
      flooded.length
        ? '기록지에 적힌 침수된 곳의 범람을 한 단계 올렸어요: ' + flooded.map((place) => nameOf(place.code)).join(', ')
        : '알림 — 기록지에 침수된 곳이 적혀 있으면 그 장소의 범람을 한 단계씩 올려 주세요(장소 창).',
    );
  }

  const toldLines = (table, word) => ((table.told || {}).lines || []).filter((line) => line.includes(word));

  function stepNotedSeats(table, step) {
    const lines = toldLines(table, step.word);
    const names = (seat) => [seat.name, nameOf(seat.code)];
    const seats = seatList(table).filter((seat) => lines.some((line) => names(seat).some((name) => line.includes(name))));
    const place = boardPlaceOf(table, step.places);
    if (!seats.length || !place) {
      log(
        table,
        '알림 — 기록지에 「' +
          step.word +
          '」(으)로 적힌 조사자를 「' +
          nameOf(step.places[0]) +
          '」(으)로 옮기고, 그런 조사자마다 거기에 단서 ' +
          step.clues +
          '개를 더 놓아 주세요.',
      );
      return;
    }
    seats.forEach((seat) => (seat.at = place.uid));
    place.clues = (place.clues || 0) + step.clues * seats.length;
    log(table, seats.map((seat) => seat.name).join(' · ') + ' — 「' + placeWord(place) + '」에서 시작해요(단서 +' + step.clues * seats.length + ').');
  }

  /* 피해를 입은 채 나오는 적: 판 · 추격 영역에 있으면 바로, 아직이면 판에 들어올 때(enemiesEntered). */
  function stepNotedHurt(table, step) {
    const found = toldLines(table, step.word).map((line) => line.match(/\d+/));
    const damage = Number((found[found.length - 1] || [])[0]);
    const name = nameOf(step.codes[0]);
    if (Number.isNaN(damage)) {
      log(table, '알림 — 「' + name + '」에 기록지 괄호 안의 수만큼 피해를 올려 주세요(적 창 · 추격 영역).');
      return;
    }
    const enemy = table.enemies.concat(table.pursuit || []).find((one) => step.codes.includes(one.code));
    if (enemy) {
      enemy.damage = damage;
    } else {
      table.keptHurt = Object.assign({}, table.keptHurt, Object.fromEntries(step.codes.map((code) => [code, damage])));
    }
    log(table, '「' + name + '」 — 지난 시나리오에서 입은 피해 ' + damage + '이(가) 남아 있어요.');
  }

  function bringHurt(table, enemy) {
    const damage = (table.keptHurt || {})[enemy.code];
    if (damage) {
      enemy.damage = (enemy.damage || 0) + damage;
      delete table.keptHurt;
      autoLog(table, '「' + nameOf(enemy.code) + '」 — 전에 입은 피해 ' + damage + '을(를) 안고 나왔어요.');
    }
  }

  /* 「밀림이 지켜본다 (이름 x2)」 — 지난 시나리오의 승점 더미에 있던 복수 카드. 한 줄에 한 장이다. */
  function stepNotedVengeance(table, step) {
    const cards = MKH.data.state.encounter.filter((card) => card.vengeance);
    const found = toldLines(table, step.word)
      .map((line) => line.match(/\((.+?)(?: x(\d+))?\)/))
      .filter(Boolean)
      .map(([, name, count]) => [cards.find((card) => card.name === name), Number(count) || 1])
      .filter(([card]) => card);
    found.forEach(([card, count]) => table.victory.push(...Array(count).fill(card.code)));
    log(
      table,
      found.length
        ? '기록지에 적힌 복수 카드를 승점 더미에 두었어요: ' + found.map(([card, count]) => card.name + ' ' + count + '장').join(', ')
        : '알림 — 기록지의 「' + step.word + '」 괄호 속 카드가 있으면 승점 더미에 넣어 주세요(탁자 메뉴 「보유 카드에서 찾아 들이기」).',
    );
  }

  /* 적힌 적을 섞어 인원만큼, 서로 다른 장소에 하나씩(잿불의 여왕 「말썽을 일으켰다」). */
  function stepScatterFoes(table, step) {
    const spots = shuffle(step.places.slice());
    shuffle(step.codes.slice())
      .slice(0, MKH.auto.count(step.count, table.order.length))
      .forEach((code, index) => stepStartEnemies(table, { code, count: '1', places: [spots[index]], doom: 0 }));
  }

  /* ── 앞 부에서 이어 가는 것 ── */
  function stepAlarmCarry(table) {
    const kept = (table.told || {}).alarms || {};
    const seats = seatList(table).filter((seat) => kept[seat.id]);
    seats.forEach((seat) => (seat.alarm = kept[seat.id]));
    log(
      table,
      seats.length
        ? '앞 부의 경보를 이어 가요: ' +
            seats.map((seat) => seat.name + ' ' + seat.alarm).join(' · ') +
            '. 앞 부가 결말 1이었으면 후퇴하지 못한 조사자는 2를 더 올려요(매트의 「경보」).'
        : '알림 — 앞 부의 기록이 없어 경보 1로 시작해요. 이어서 하는 판이면 매트의 「경보」를 맞춰 주세요.',
    );
  }

  /* 봉인(광기의 심장부 2부): 조사자가 고르는 일이라 차례대로 하나씩 나눠 주고 알린다 — 열쇠 창에서 옮긴다. */
  function stepSealShare(table, step) {
    const seats = seatList(table);
    const seals = (section) =>
      ((table.noted || {})[section] || [])
        .filter((line) => !line.out)
        .map((line) => (line.text.match(/seal_[a-e]/) || [])[0])
        .filter(Boolean);
    const placed = seals(step.placed);
    const all = placed.concat(seals(step.held));
    if (!all.length || !seats.length) {
      log(table, '알림 — 기록지의 「배치한 봉인」 · 「회수한 봉인」을 조사자가 나눠 가져요(열쇠 옮기기 · 새로 놓기).');
      return;
    }
    all.forEach((seal, index) => {
      const seat = seats[index % seats.length];
      seat.keys = (seat.keys || []).concat(seal);
    });
    table.memos = (table.memos || []).concat(placed.map((seal) => '봉인 ' + seal.slice(-1).toUpperCase() + ' 활성'));
    log(table, '봉인 ' + all.length + '개를 차례대로 나눠 가졌어요(활성 ' + placed.length + '). 다르게 나누려면 「열쇠 옮기기」로 바꿔 주세요.');
  }

  /* 「덱에서 찾아 플레이 영역에 두어도 된다」. */
  function stepDeckPlayAsk(table, step) {
    const seat = inDecks(table, step.code);
    if (seat) {
      const bring = { text: '플레이 영역에 두고 시작', manual: false, effects: [{ op: 'deckBring', code: step.code, slotless: step.slotless }] };
      const leave = { text: '덱에 그대로', manual: false, effects: [{ op: 'ignoreNote', why: '덱에 그대로' }] };
      pushDecide(table, seat, { code: step.code }, { options: [bring, leave], left: 1 });
    }
  }

  function effectDeckBring(table, seat, item, effect) {
    if (takeFromInvestigators(table, effect.code)) {
      putInPlay(table, seat, Object.assign(playItem(table, effect.code), effect.slotless ? { slotless: true } : {}));
      shuffle(seat.deck);
      log(table, seat.name + ': 「' + nameOf(effect.code) + '」을(를) 플레이 영역에 두고 덱을 섞었어요.');
    }
  }

  Object.assign(CARD_EFFECTS, { deckBring: effectDeckBring });
  Object.assign(SETUP_STEPS, {
    openingToll: (table, step) => (table.openingToll = step.count),
    firstTurn: stepFirstTurn,
    courage: stepCourage,
    leadAsset: stepLeadAsset,
    notedGive: stepNotedGive,
    notedAside: stepNotedAside,
    notedFlood: stepNotedFlood,
    notedSeats: stepNotedSeats,
    notedHurt: stepNotedHurt,
    notedVengeance: stepNotedVengeance,
    scatterFoes: stepScatterFoes,
    alarmCarry: stepAlarmCarry,
    sealShare: stepSealShare,
    deckPlayAsk: stepDeckPlayAsk,
  });
