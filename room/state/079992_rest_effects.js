  /* ── 조각 079992_rest_effects.js — 「손으로」로 남았던 선택지의 일(js/auto/01_effects_world_rest.js, 12-22 망령 「차례대로 전부」) ── */
  function effectSelfToPile(table, seat, item, effect) {
    const spot = cardSpot(table, item);
    if (!spot) {
      lostSelf(table, item);
      return;
    }
    LEAVE_SELF[spot.kind](table, spot);
    pileOf(table, effect.name).push(item.code);
    shufflePile(table, effect.name);
    moveLog(table, '「' + nameOf(item.code) + '」을(를) 더미 「' + effect.name + '」에 섞었어요.', item.code);
  }

  /* 「그 아이콘이 모두 n개 되게 손에서 버린다」(에식스 카운티 특급열차) — 만능 아이콘도 그 아이콘으로 센다. 한 장씩 고른다. */
  function effectIconDrop(table, seat, item, effect) {
    const icons = (code) => (effect.icon === 'wild' ? (MKH.data.card(code) || {}).skill_wild || 0 : Math.max(0, iconsOf(code, effect.icon)));
    const hand = Array.from(new Set(seat.hand)).filter((code) => icons(code) > 0);
    if (effect.count <= 0) {
      return;
    }
    if (!hand.length && (effect.none || []).length) {
      runEffects(table, seat, item, effect.none);
      return;
    }
    askOne(
      table,
      seat,
      item,
      hand.map((code) => ({
        text: nameOf(code) + ' (아이콘 ' + icons(code) + ')',
        tile: { card: code, owner: seat.id },
        effects: [{ op: 'costDropOne', code, uid: '' }, Object.assign({}, effect, { count: effect.count - icons(code) })],
      })),
      seat.name + '의 손에 버릴 아이콘이 모자라요 — 다른 쪽을 골라야 했다면 되돌려 주세요.',
    );
  }

  /* 위협 영역에 그 카드가 있는 조사자 하나를 골라(「마다」면 모두) 그 조사자에게. */
  function effectSeatWith(table, seat, item, effect) {
    const seats = standingSeats(table).filter((one) => one[effect.zone].some((card) => effect.codes.includes(card.code)));
    if (effect.each) {
      seats.forEach((one) => runEffects(table, one, item, effect.effects));
      return;
    }
    askOne(
      table,
      seat || seatList(table)[0],
      item,
      seats.map((one) => ({ text: one.name, tile: { who: one.id }, effects: [{ op: 'forSeat', to: one.id, effects: effect.effects }] })),
      '그 카드가 있는 조사자가 없어요.',
    );
  }

  function effectForgetPick(table, seat, item) {
    askOne(
      table,
      seat,
      item,
      (table.memos || []).map((text) => ({ text: '「' + text + '」 잊기', effects: [{ op: 'forget', text }] })),
      '적어 둔 기억이 없어요 — 캠페인 기록에서 하나를 지워 주세요.',
    );
  }

  /* ── 가린 채 장소에 놓인 카드(가면 쓴 축제 손님): 붙은 카드 { code: 가린 면, veiled: 정체 } ── */
  function veiledCards(table) {
    return table.places.flatMap((place) => (place.attach || []).map((entry, index) => ({ place, index, entry })).filter(({ entry }) => entry.veiled));
  }

  /* 정체를 드러낸다: 적이면 그 장소에 나오고(「공격」이면 거기 조사자마다 공격), 아니면 드러난 면으로 붙어 있는다. */
  function unveilAt(table, placeUid, index, attacks) {
    const place = placeOf(table, placeUid);
    const entry = place && (place.attach || [])[index];
    if (!entry || !entry.veiled) {
      return;
    }
    const code = entry.veiled;
    log(table, '「' + placeWord(place) + '」의 「' + nameOf(entry.code) + '」을(를) 뒤집었어요 — 「' + nameOf(code) + '」.');
    if ((MKH.data.card(code) || {}).type_code !== 'enemy') {
      place.attach[index] = Object.assign({}, entry, { code });
      delete place.attach[index].veiled;
      return;
    }
    place.attach.splice(index, 1);
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: false, at: place.uid, engaged: '', clues: 0 };
    table.enemies.push(enemy);
    standingSeats(table)
      .filter((seat) => attacks && autoOn(table) && seat.at === place.uid)
      .forEach((seat) => enemyHits(table, enemy, seat));
  }

  function peekVeiled(table, place, index) {
    const entry = place.attach[index];
    log(table, '「' + placeWord(place) + '」의 「' + nameOf(entry.code) + '」 뒷면은 「' + nameOf(entry.veiled) + '」이에요.');
    if (MKH.auto.peekFlips(entry.veiled)) {
      unveilAt(table, place.uid, index);
    }
  }

  function effectUnveil(table, seat, item, effect) {
    const found = veiledCards(table);
    if (effect.at) {
      const picked = found.find((one) => one.place.uid === effect.at && one.index === effect.index);
      if (picked && effect.how === '골라 보기') {
        peekVeiled(table, picked.place, picked.index);
      } else if (picked) {
        unveilAt(table, picked.place.uid, picked.index);
      }
      return;
    }
    if (!effect.how.startsWith('골라')) {
      const spot = effect.how === '여기 뒤집기' ? seat.at : item.place;
      const mine = found.find(({ place }) => place.uid === spot);
      if (mine) {
        unveilAt(table, mine.place.uid, mine.index, effect.how === '뒤집고 공격');
      } else {
        lostSelf(table, item);
      }
      return;
    }
    const options = found.map(({ place, index }) => ({
      text: '「' + placeWord(place) + '」의 카드',
      tile: { place: place.uid },
      effects: [Object.assign({}, effect, { at: place.uid, index })],
    }));
    askOne(table, seat, item, options, '가린 카드가 없어요.');
  }

  /* 집단 히스테리: 가린 카드를 모두 거둬 섞고, 내 장소의 시계 방향 다음부터 한 장씩 놓는다. */
  function effectVeilShuffle(table, seat) {
    const cards = shuffle(veiledCards(table).map(({ entry }) => entry));
    const round = MKH.auto.ring(table.places);
    const start = round.findIndex((place) => place.uid === seat.at) + 1;
    table.places.forEach((place) => (place.attach = (place.attach || []).filter((entry) => !entry.veiled)));
    cards.forEach((entry, index) => round.length && round[(start + index) % round.length].attach.push(entry));
    log(table, '가린 카드 ' + cards.length + '장을 섞어 다시 놓았어요.');
  }

  function effectMoveAcross(table, seat) {
    const here = placeOf(table, seat.at);
    const across = here && table.places.find((place) => MKH.auto.ringAcross(table.places, here, place));
    if (across) {
      moveSeat(table, seat, across.uid, false);
    } else {
      log(table, '알림 — ' + seat.name + ': 맞은편 장소를 정하지 못했어요. 판에서 골라 옮겨 주세요.');
    }
  }

  /* ── 뒷면 갈림 ── */
  /* 「실패하면 아직 고르지 않은 것을 고른다」(아컴 정신병원 뒷면): 같은 물음을 다시 연다. */
  function effectFlipAgain(table, seat, item, effect) {
    table.branchDone = (table.branchDone || []).filter((done) => !done.startsWith(effect.code + ':'));
    markFlipBranch(table, effect.code);
  }

  function stepPressHelper(table, step) {
    const index = (table.helpers || []).findIndex((helper) => helper.label === step.label);
    if (index < 0) {
      log(table, '알림 — 시나리오 단추 「' + step.label + '」이(가) 없어요. 손으로 해 주세요.');
    } else {
      pressSceneButton(table, index);
    }
  }

  /* 넘긴 장을 다시 앞면으로 돌려 놓고 파멸을 놓는다(대참사의 조짐 — 한도에 닿으면 다시 넘어가게 뒷면 물음의 기록도 지운다). */
  function stepThreadBack(table, step) {
    const deck = ['agenda', 'act'].map((name) => table[name]).find((one) => one.codes.includes(step.code));
    if (!deck) {
      return;
    }
    ['done', 'fork', 'forkMates'].forEach((key) => delete deck[key]);
    deck.at = deck.codes.indexOf(step.code);
    deck.doom = step.doom * (step.perInvestigator ? table.order.length : 1);
    table.flipped = (table.flipped || []).filter((code) => code !== step.code);
    table.branchDone = (table.branchDone || []).filter((done) => !done.startsWith(step.code + ':'));
    log(table, '「' + nameOf(step.code) + '」(으)로 갔어요' + (deck.doom ? ' — 파멸 ' + deck.doom : '') + '.');
  }

  /* 일 「다음 장 <번호>|…」: 갈린 다음 장을 정한다(여럿 적으면 지금 고를 수 있는 것 — 본편 · 돌아온 판의 번호). */
  /* 12-23 헴록 베일의 운명: 다음 장을 준비 때 따로 둔 시나리오 — 지금 장 뒤에 끼우고 그리로 넘어간다. */
  function nextFromAside(table, code) {
    const deckName = { act: 'act', agenda: 'agenda' }[(MKH.data.card(code) || {}).type_code];
    if (!deckName || !table[deckName] || !takeAside(table, code)) {
      return false;
    }
    threadInsert(table, deckName, code);
    turnThread(table, deckName, table[deckName].at + 1);
    log(table, threadWord(deckName) + '이 「' + nameOf(code) + '」(으)로 넘어갔어요.');
    return true;
  }

  function stepNextThread(table, step) {
    const chosen = ['act', ...agendaDecks(table)].some((deckName) => step.codes.some((code) => chooseFork(table, deckName, code)));
    if (!chosen && !nextFromAside(table, step.codes[0])) {
      log(table, '알림 — 다음 장은 「' + nameOf(step.codes[0]) + '」이에요. 다르면 칸의 「크게 보기 → 다른 장으로 바로 가기」로 맞춰 주세요.');
    }
  }

  Object.assign(SETUP_STEPS, { pressHelper: stepPressHelper, threadBack: stepThreadBack, nextThread: stepNextThread });
  Object.assign(SETUP_STEPS, {
    twinAgendas: stepTwinAgendas,
    purgeOneSet: stepPurgeOneSet,
    agendaToAct: stepAgendaToAct,
    actBeside: stepActBeside,
    giveAsk: stepGiveAsk,
  });
  STEP_GUARD_CHECKS.otherDeck = otherDeckFits;

  /* ── 열쇠의 변환 ── */
  /* 그늘 수확자: 고른 적이 같은 장소의 다른 적을 때린다 — 그 적의 피해와 공포를 모두 피해로. */
  function effectFoeOnFoe(table, seat, item) {
    const striker = targetEnemy(table);
    const others = striker ? foesAt(table, striker.at).filter((enemy) => enemy.uid !== striker.uid) : [];
    const hit = striker ? enemyStrike(table, striker) : { damage: 0, horror: 0 };
    const count = (hit.damage || 0) + (hit.horror || 0);
    askOne(
      table,
      seat,
      item,
      others.map((enemy) => ({
        text: '「' + nameOf(enemy.code) + '」에게 피해 ' + count,
        tile: { enemy: enemy.uid },
        effects: [{ op: 'foeHurt', uid: enemy.uid, count }],
      })),
      '같은 장소에 다른 적이 없어요.',
    );
  }

  function effectFoeHurt(table, seat, item, effect) {
    const enemy = table.enemies.find((one) => one.uid === effect.uid);
    if (enemy && !enemyImmune(table, enemy)) {
      enemy.damage += cappedDamage(table, enemy, effect.count, true);
      log(table, '「' + nameOf(enemy.code) + '」에게 피해 ' + effect.count + '.');
      defeatIfDead(table, enemy);
    }
  }

  /* 거뭇한 확대경(불안정): 약점이 아닌 손 카드 가운데 인쇄된 비용이 가장 높은 것 — 같으면 고른다. */
  function effectDearHollow(table, seat, item) {
    const cost = (code) => (MKH.data.card(code) || {}).cost;
    const cards = seat.hand.filter((code) => !isWeakness(code) && Number.isFinite(cost(code)));
    const top = Math.max(...cards.map(cost));
    const best = Array.from(new Set(cards.filter((code) => cost(code) === top)));
    askOne(
      table,
      seat,
      item,
      best.map((code) => ({ text: '「' + nameOf(code) + '」을(를) 공허로', tile: { card: code }, effects: [{ op: 'handHollow', code }] })),
      '공허로 둘 카드가 없어요.',
      best.length === 1,
    );
  }

  function effectHandHollow(table, seat, item, effect) {
    const index = seat.hand.indexOf(effect.code);
    if (index >= 0) {
      seat.hand.splice(index, 1);
      addHollow(table, seat, effect.code);
      autoLog(table, seat.name + ': 「' + nameOf(effect.code) + '」을(를) 공허로 따로 뒀어요.');
    }
  }

  /* 심심풀이 드라이브 「가장 뒤의 장소부터 탑승물 · 적 · 조사자가 없는 장소를 따로 둔다」: 가장 왼쪽 줄부터, 누가 있는 장소에 닿으면 멈춘다. */
  function effectRearTidy(table) {
    const crowded = (place) => table.enemies.concat(table.vehicles || [], standingSeats(table)).some((one) => one.at === place.uid);
    /* 12-23 「맨 뒤 조사자의 바로 뒤 장소에 이르면 멈춘다」 — 뒤로 물러날 한 칸은 남는다. */
    const stands = standingSeats(table)
      .map((seat) => placeOf(table, seat.at))
      .filter(Boolean);
    const behindRear = Math.min(...stands.map((place) => place.col)) - 1;
    while (table.places.length) {
      const left = Math.min(...table.places.map((place) => place.col));
      const rear = table.places.filter((place) => place.col === left);
      if (rear.some(crowded) || left >= behindRear) {
        return;
      }
      rear.forEach((place) => clearPlace(table, place));
    }
  }

  /* 뒤틀린 숲 · 베일 랜턴: 추격 영역의 적을 골라 나와 교전한 채(또는 고른 장소에) 출현. 비었으면 「없으면 덱에서」는 적이 나올 때까지 조우 덱을 버린다. */
  function effectPursuitChoose(table, seat, item, effect) {
    const place = placeOf(table, effect.engage ? seat.at : item.place);
    if (!place) {
      log(table, '알림 — 추격 영역의 적이 나올 장소를 정하지 못했어요. 추격 영역 창에서 놓아 주세요.');
      return;
    }
    if (!(table.pursuit || []).length && effect.orDeck) {
      stepDigEnemy(table, { find: '적', count: 1, many: 1, where: place.uid, doom: 0 });
      return;
    }
    askPursuit(table, seat, item, table.pursuit || [], place.uid, effect.engage ? seat.id : '');
  }

  function askPursuit(table, seat, item, foes, placeUid, engaged) {
    askOne(
      table,
      seat,
      item,
      foes.map((enemy) => ({
        text: nameOf(enemy.code),
        tile: { card: enemy.code },
        effects: [{ op: 'pursuitThis', enemy: enemy.uid, place: placeUid, engaged }],
      })),
      '추격 영역에 적이 없어요.',
    );
  }

  /* 덮인(공개 전) 그 특성 장소를 걷어 더미 맨 위 n장과 섞어 더미 위로 — 거기 있던 적은 조우 버린 더미로. 공개 전 장소의 특성은 뒷면(지금 보이는 면)에서 읽는다. */
  function stepFoldPlaces(table, step) {
    const gone = table.places.filter(
      (place) => !place.revealed && hasTrait(place, step.trait) && !seatList(table).some((seat) => seat.at === place.uid),
    );
    const pile = pileOf(table, step.name);
    const uids = gone.map((place) => place.uid);
    throwFoes(
      table,
      table.enemies.filter((enemy) => uids.includes(enemy.at)),
    );
    table.enemies = table.enemies.filter((enemy) => !uids.includes(enemy.at));
    table.places = table.places.filter((place) => !gone.includes(place));
    pile.unshift(...shuffle(pile.splice(0, step.count).concat(gone.map((place) => place.code))));
    log(table, '덮인 장소 ' + gone.length + '곳을 더미 「' + step.name + '」 맨 위 ' + step.count + '장과 섞어 더미 위에 놓았어요.');
  }

  /* 더미 맨 위 장소를 시작 장소로 — 공개하되 「공개하면」 일은 하지 않는다(안내서 「그 장소의 강제 능력은 모두 무시」). */
  function stepPileStart(table, step) {
    const code = pileOf(table, step.name).shift();
    if (!code) {
      return;
    }
    const place = newPlaceAt(table, code, step.row, step.col);
    Object.assign(place, { revealed: true, revealDone: true, clues: clueCount(table, MKH.data.card(code) || {}) });
    table.places.push(place);
    table.startedAt = place.uid;
    seatList(table).forEach((seat) => (seat.at = place.uid));
    log(table, '「' + nameOf(code) + '」에서 시작해요(공개했을 때의 강제 능력은 무시).');
  }

  /* ── 크툴루 판(아컴에 닥친 파멸 2부) ── */
  /* 「함께 움직임: <번호>」 적은 그 적이 있는 장소에 늘 같이 있는다. */
  function followHosts(table) {
    table.enemies.forEach((enemy) => {
      const hosts = MKH.auto.movesWith(enemy.code);
      const host = hosts.length && table.enemies.find((one) => one !== enemy && hosts.includes(one.code));
      if (host && enemy.at !== host.at) {
        enemy.at = host.at;
      }
    });
  }

  /* 12-28 검토: 더미에 「이 더미에서 또 뽑기」 카드 한 장만 남으면(정신적 응징 — 나머지가 판에 나가 있을 때) 그 카드가 저를 끝없이 다시 뽑아 조작이 통째로 멈췄다 — 한 조작 안에서 이어 뽑는 깊이를 세어 멈춘다. */
  const PILE_CHAIN = 12;
  let pileDepth = 0;

  /* 조우 카드가 아닌 카드(이야기 — 크툴루 덱의 행동)로 된 더미는 제 버린 더미(pile.gone)가 따로 있다. 다 뽑으면 그것을 섞어 다시 만든다.
     뽑은 카드는 pile.own 에 적어 두고, 조우 버린 더미로 간 것을 조작 끝에 제 버린 더미로 옮긴다(sweepPiles — 어디로 버리든 한 곳에서). */
  function pileCard(table, seat, name, bottom) {
    const pile = (table.piles || []).find((one) => one.name === name);
    if (pileDepth >= PILE_CHAIN) {
      log(table, '알림 — 더미 「' + name.replace(/_/g, ' ') + '」에서 카드가 끝없이 이어 뽑혀 멈췄어요. 카드대로 해 주세요.');
      return true;
    }
    sweepPiles(table);
    if (pile && !pile.codes.length && (pile.gone || []).length) {
      pile.codes.push(...shuffle(pile.gone.splice(0)));
      log(table, '더미 「' + name.replace(/_/g, ' ') + '」이(가) 떨어져 버린 카드를 섞어 다시 만들었어요.');
    }
    const code = pile && (bottom ? pile.codes.pop() : pile.codes.shift());
    if (!code) {
      return false;
    }
    if ((MKH.data.card(code) || {}).type_code === 'story') {
      pile.own = Array.from(new Set((pile.own || []).concat(code)));
    }
    pileDepth += 1;
    try {
      drawThisFor(table, seat, code);
    } finally {
      pileDepth -= 1;
    }
    return true;
  }

  function sweepPiles(table) {
    sweepSecond(table);
    (table.piles || [])
      .filter((pile) => (pile.own || []).length)
      .forEach((pile) => {
        const mine = (code) => pile.own.includes(code);
        pile.gone = (pile.gone || []).concat(table.enc.discard.filter(mine));
        table.enc.discard = table.enc.discard.filter((code) => !mine(code));
      });
  }

  function stepVictorySpawn(table, step) {
    const place = boardPlaceOf(table, step.places);
    step.codes.forEach((code) => {
      const at = table.victory.findIndex((one) => one.slice(0, 5) === code.slice(0, 5));
      if (at < 0) {
        return;
      }
      table.victory.splice(at, 1);
      table.enemies.push({ uid: nextUid(table), code, damage: 0, exhausted: Boolean(step.tired), at: place ? place.uid : '', engaged: '' });
      log(table, '승점 더미의 「' + nameOf(code) + '」을(를) 판에 되돌려 놓았어요.');
    });
  }

  /* 가장 가까운(적에게서) 완전 범람 · 폐허 아닌 장소로 옮기고 그곳을 폐허로 — 여럿이면 고른다. */
  function stepRuinNear(table, step) {
    const enemy = table.enemies.find((one) => one.code === step.code);
    const lead = table.seats[table.order[0]];
    const fits = table.places.filter((place) => place.flood === FLOOD_MAX && !hasTrait(place, 'Ruined'));
    if (!enemy || !fits.length) {
      log(table, '폐허가 될 완전 범람 장소가 없어 더미 「' + step.orDraw.replace(/_/g, ' ') + '」에서 뽑아요.');
      pileCard(table, lead, step.orDraw);
      return;
    }
    const near = nearestPlaces(table, { at: enemy.at }, fits);
    askOne(
      table,
      lead,
      { code: step.code },
      near.map((place) => ({
        text: placeWord(place),
        tile: { place: place.uid },
        effects: [{ op: 'ruinHere', place: place.uid, enemy: enemy.uid, name: step.name }],
      })),
      '맞는 장소가 없어요.',
    );
  }

  const RUIN_END = 7;

  function effectRuinHere(table, seat, item, effect) {
    const place = placeOf(table, effect.place);
    const enemy = table.enemies.find((one) => one.uid === effect.enemy);
    if (!place) {
      return;
    }
    if (enemy) {
      enemy.at = place.uid;
    }
    const before = place.code;
    const pile = pileOf(table, effect.name);
    const at = pile.findIndex((code) => englishName(code) === englishName(before));
    setFlood(place, (place.flood || 0) - 1);
    (place.attach || []).splice(0).forEach((card) => attachedPile(table, card).push(card.code));
    Object.assign(place, { clues: 0, revealed: false });
    if (at < 0) {
      log(table, '알림 — 더미 「' + effect.name + '」에 「' + nameOf(before) + '」의 폐허 판이 없어요. 손으로 바꿔 주세요.');
      return;
    }
    place.code = pile.splice(at, 1)[0];
    delete place.revealDone;
    table.aside.push(before);
    log(table, '「' + nameOf(before) + '」이(가) 폐허가 됐어요(공개 전 면 · 단서와 부착 카드는 버림).');
    const ruined = table.places.filter((one) => hasTrait(one, 'Ruined')).length;
    if (ruined >= RUIN_END) {
      log(table, '알림 — 폐허 장소가 ' + ruined + '곳이에요. 조사자는 모두 죽어요(사망 — 끝내기 창에서 적어 주세요).');
      runSteps(table, '', MKH.auto.parseSteps('모두 쓰러짐'));
    }
  }

  function stepAgendaSwapTo(table, step) {
    const deckName = step.deck || 'agenda';
    const deck = table[deckName];
    const doom = step.keep ? deck.doom || 0 : step.doom * (step.per ? table.order.length : 1);
    takeAside(table, step.code);
    log(table, '「' + nameOf(step.code) + '」 → ' + threadSwap(table, deckName, step.code) + '.');
    Object.assign(deck, { doom, clues: 0 });
    delete deck.limitBy;
  }

  Object.assign(SETUP_STEPS, {
    agendaSwapTo: stepAgendaSwapTo,
    foldPlaces: stepFoldPlaces,
    pileStart: stepPileStart,
    victorySpawn: stepVictorySpawn,
    ruinNear: stepRuinNear,
  });

  Object.assign(CARD_EFFECTS, {
    ruinHere: effectRuinHere,
    pursuitChoose: effectPursuitChoose,
    pursuitThis: (table, seat, item, effect) =>
      fromPursuit(table, effect.enemy, effect.place, effect.engaged) ||
      log(table, '알림 — 그 적은 이미 추격 영역을 떠났어요. 추격 영역 창에서 다른 적을 골라 주세요.'),
    rearTidy: effectRearTidy,
    selfToPile: effectSelfToPile,
    iconDrop: effectIconDrop,
    seatWith: effectSeatWith,
    forSeat: (table, seat, item, effect) => runEffects(table, table.seats[effect.to], item, effect.effects),
    forgetPick: effectForgetPick,
    unveil: effectUnveil,
    veilShuffle: effectVeilShuffle,
    moveAcross: effectMoveAcross,
    flipAgain: effectFlipAgain,
    foeOnFoe: effectFoeOnFoe,
    foeHurt: effectFoeHurt,
    dearHollow: effectDearHollow,
    handHollow: effectHandHollow,
    miniPeekHere: effectMiniPeekHere,
    assetAside: pickedAsset((table, owner, asset) => {
      leaveZones(table, owner, asset);
      table.aside.push(asset.code);
      moveLog(table, owner.name + ': 「' + nameOf(asset.code) + '」을(를) 따로 두었어요.', asset.code, { seat: owner });
    }),
  });

  Object.assign(COUNT_OF, {
    '경보 절반': (table, seat) => Math.ceil((seat.alarm || 0) / 2),
    '손 절반 약점 빼고': (table, seat) => Math.ceil(seat.hand.filter((code) => !isWeakness(code)).length / 2),
  });
