  /* ── 조각 079999_zzzzzzzzzzzzleft6.js — 알림만 띄우던 카드의 일 셋째 묶음: 탐사 전 판정 · 테켈리리 취소 · 탐사대원 지우기 · 쓴 열쇠 · 심연으로(구문 js/auto 01_effects_world_zzzzzzzmore6 · 03_syntax_vymore) ── */
  /* 12-24 00:00 망령 「2해」 — 알림이 든 카드를 다시 전부 펴서 사람이 할 일이 남은 것. */

  /* ── 탐사할 때(흔들다리 · 바스라지는 낭떠러지 · 갈림길) ── 「강제 탐사할 때」 줄에 「이어 탐사」가 있으면 탐사를 미루고, 그 일이 정해 준 뒤에 잇는다. */
  const EXPLORE_ON = ['exploreGo', 'exploreTwice'];

  function exploreHeld(table, seat, here) {
    const lines = here && autoOn(table) ? MKH.auto.forced(here.code, '탐사할 때') : [];
    if (!lines.some((effects) => EXPLORE_ON.some((op) => JSON.stringify(effects).includes('"' + op + '"')))) {
      return false;
    }
    if (table.test) {
      log(table, '알림 — 열린 판정을 끝낸 뒤 다시 탐사해 주세요.');
      return true;
    }
    spendAction(seat, true);
    log(table, seat.name + ': 탐사하려 해요 — 「' + placeWord(here) + '」의 강제 효과부터 해요.');
    exploreForced(table, seat, here, '탐사할 때');
    return true;
  }

  const effectExploreGo = (table, seat) => explorePile(table, seat, '탐사', { past: true });
  const effectExploreTwice = (table, seat) => explorePile(table, seat, '탐사', { past: true, twice: true });

  /* 갈림길: 첫 장소를 찾은 뒤에도 이어진 장소가 하나 더 나올 때까지. 넘긴 재앙을 어떻게 할지는 카드 · 규칙서에 없어 처리하지 않고 알린다. */
  function exploreBoth(table, seat, here, first, fits) {
    const pile = pileOf(table, '탐사');
    const isPlace = (code) => (MKH.data.card(code) || {}).type_code === 'location';
    const at = pile.findIndex((code) => isPlace(code) && fits(code));
    const passed = pile.slice(0, Math.max(0, at)).filter((code) => !isPlace(code));
    const codes = [first].concat(at < 0 ? [] : pile.splice(at, 1));
    pile.splice(0, pile.length, ...shuffle(pile));
    if (passed.length) {
      log(
        table,
        '알림 — 넘긴 카드 가운데 ' + passed.map((code) => '「' + nameOf(code) + '」').join(' · ') + '이(가) 있었어요. 처리하지 않고 섞었어요.',
      );
    }
    const laid = codes.flatMap((code) => {
      const [cell] = cellsNear(table, here);
      if (!cell) {
        table.aside.push(code);
        log(table, '알림 — 옆에 빈 칸이 없어 「' + nameOf(code) + '」을(를) 따로 두었어요. 판에 놓아 주세요.');
        return [];
      }
      table.places.push(newPlace(table, code, ...cell));
      return [table.places[table.places.length - 1]];
    });
    seat.did = (seat.did || []).concat('탐사 성공');
    settleBoard(table);
    feedExplore(table);
    autoLog(table, seat.name + ': 탐사 — 장소 ' + laid.length + '곳을 옆에 놓았어요. 들어갈 곳을 골라 주세요.');
    exploreForced(table, seat, here, '탐사 뒤');
    exploreForced(table, seat, here, '탐사 성공 뒤');
    askOne(
      table,
      seat,
      placeItem(here),
      laid.map((place) => ({
        text: '「' + placeWord(place) + '」(으)로 이동',
        tile: { place: place.uid },
        effects: [{ op: 'walkTo', uid: place.uid }],
      })),
      '들어갈 장소가 없어요.',
    );
    return -1;
  }

  function effectExploreFall(table, seat, item, effect) {
    const here = placeOf(table, seat.at);
    if (!boardPlaceOf(table, [effect.code])) {
      const pile = pileOf(table, '탐사');
      const at = pile.indexOf(effect.code);
      const [cell] = here && at >= 0 ? cellsNear(table, here) : [];
      if (!cell) {
        log(table, '알림 — 「' + nameOf(effect.code) + '」을(를) 탐사 덱에서 찾지 못했어요. 손으로 옮겨 주세요.');
        return;
      }
      pile.splice(at, 1);
      table.places.push(newPlace(table, effect.code, ...cell));
      pile.splice(0, pile.length, ...shuffle(pile));
      autoLog(table, '탐사 덱에서 「' + nameOf(effect.code) + '」을(를) 찾아 놓고 탐사 덱을 섞었어요.');
    }
    moveSeat(table, seat, boardPlaceOf(table, [effect.code]).uid, false);
    settleBoard(table);
  }

  /* ── 테켈리리 ── 독기 서린 수정(뽑을 때 취소) · 댄포스(처리한 뒤 카드). 뽑은 사람과 같은 장소의 누구 것이든, 주인이 고른다. */
  const TEKELI_WARD = '테켈리리 취소';
  const TEKELI_BOON = /^테켈리리 뒤 카드 (\d+)( 테켈리리는 버림)?$/;

  function tekeliKeeper(table, seat, has) {
    return (
      standingSeats(table)
        .filter((one) => one.at === seat.at)
        .flatMap((one) => one.play.map((item) => ({ one, item })))
        .find(({ item }) => !item.exhausted && (item.tokens || 0) > 0 && has(item)) || null
    );
  }

  function tekeliWarded(table, seat, code) {
    const keeper = autoOn(table) && isTekeli(code) && seat.at && tekeliKeeper(table, seat, (item) => MKH.auto.hasCardRule(item.code, TEKELI_WARD));
    if (!keeper) {
      return false;
    }
    const act = (op) => [{ op, code, owner: seat.id, how: table.tekeliHow || {} }];
    pushDecide(table, keeper.one, keeper.item, {
      options: [
        { text: '「' + nameOf(code) + '」 취소하고 ' + seat.name + ' 카드 1장 (충전 1)', manual: false, effects: act('tekeliVoid') },
        { text: '그대로 처리', manual: false, effects: act('tekeliGo') },
      ],
      left: 1,
    });
    log(table, '알림 — ' + seat.name + ': 테켈리리 「' + nameOf(code) + '」 — 「' + nameOf(keeper.item.code) + '」을(를) 쓸지 골라 주세요.');
    return true;
  }

  function effectTekeliVoid(table, seat, item, effect) {
    const owner = table.seats[effect.owner];
    const card = seat.play.find((one) => one.uid === item.uid);
    if (!card || !(card.tokens > 0)) {
      effectTekeliGo(table, seat, item, effect);
      return;
    }
    card.tokens -= 1;
    takeFromHand(owner, { code: effect.code, fromHand: true });
    pileOf(table, TEKELI).push(effect.code);
    tekeliLeaves(table, owner, effect.code);
    autoLog(table, '「' + nameOf(item.code) + '」 — 「' + nameOf(effect.code) + '」의 효과를 취소하고 테켈리리 덱 맨 밑에 놓았어요.');
    drawCard(table, owner, false);
  }

  function effectTekeliGo(table, seat, item, effect) {
    table.tekeliHow = effect.how;
    revealWeakness(table, table.seats[effect.owner], effect.code, true);
    delete table.tekeliHow;
  }

  /* 댄포스 앞면: 그 효과로 뽑은 테켈리리는 처리하지 않고 버린다(seat.tossTekeli 동안). */
  function tekeliTossed(table, seat, code) {
    if (!seat.tossTekeli || !isTekeli(code)) {
      return false;
    }
    takeFromHand(seat, { code, fromHand: true });
    seat.discard.push(code);
    autoLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 처리하지 않고 버렸어요.');
    return true;
  }

  function tekeliBoon(table, seat, code) {
    const boonOf = (item) => MKH.auto.cardRulesLike(item.code, TEKELI_BOON)[0];
    const keeper = autoOn(table) && isTekeli(code) && seat.at && !seat.defeated && tekeliKeeper(table, seat, boonOf);
    if (!keeper) {
      return;
    }
    const [, count, toss] = boonOf(keeper.item);
    const boon = { op: 'tekeliDraws', owner: seat.id, count: Number(count), toss: Boolean(toss) };
    pushDecide(table, keeper.one, keeper.item, {
      options: [
        { text: seat.name + ' — 카드 ' + count + '장 (비밀 1 · 소진)', manual: false, effects: [boon] },
        { text: '안 함', manual: false, effects: [] },
      ],
      left: 1,
    });
  }

  function effectTekeliDraws(table, seat, item, effect) {
    const card = seat.play.find((one) => one.uid === item.uid);
    const owner = table.seats[effect.owner];
    if (!card || card.exhausted || !(card.tokens > 0)) {
      log(table, '알림 — 「' + nameOf(item.code) + '」이(가) 이미 소진됐거나 비밀이 없어요.');
      return;
    }
    Object.assign(card, { exhausted: true, tokens: card.tokens - 1 });
    owner.tossTekeli = effect.toss;
    Array.from({ length: effect.count }).forEach(() => drawCard(table, owner, false));
    delete owner.tossTekeli;
  }

  /* ── 탐사대원 지우기 ── 끝내기 창이 기록지에 줄을 긋는다(room/table/04_flow — crossLines). 게임 중의 물음 「[대원 지워짐 …]」도 같이 본다. */
  const TEAM = 'expedition_team';

  function effectCrossPerson(table, seat, item, effect) {
    table.crossed = Array.from(new Set((table.crossed || []).concat(effect.code)));
    log(table, '기록지에서 지울 이름 — 「' + nameOf(effect.code) + '」(끝내기 창이 기록지에 줄을 그어요).');
  }

  const crossLines = (table) => (table.crossed || []).map((code) => ({ kind: 'cross', sec: TEAM, code }));

  RECORD_ASKS.person = ({ state, rows }, ask, table) =>
    (table.crossed || []).includes(ask.code) || (rows.length ? Boolean(state.partner(TEAM, ask.code).out) : undefined);

  /* ── 쓴 열쇠 ── 쓴 열쇠는 참조 카드 위에 남는다(table.spentKeys). */
  function noteSpentKey(table, key) {
    table.spentKeys = (table.spentKeys || []).concat(key);
  }

  function effectSpentKeyTake(table, seat, item) {
    if (table.keyGift !== item.code) {
      return;
    }
    delete table.keyGift;
    const options = Array.from(new Set(table.spentKeys || [])).map((key) => ({
      text: '열쇠 ' + koreanWord(key) + ' — 가져오기',
      effects: [{ op: 'spentKeyGet', key }],
    }));
    askOne(table, seat, item, options.concat(options.length ? { text: '안 함', effects: [] } : []), '쓴 열쇠가 없어요.');
  }

  function effectSpentKeyGet(table, seat, item, effect) {
    const at = (table.spentKeys || []).indexOf(effect.key);
    if (at >= 0) {
      table.spentKeys = table.spentKeys.filter((_, index) => index !== at);
      seat.keys = (seat.keys || []).concat(effect.key);
      log(table, seat.name + ': 쓴 열쇠(' + koreanWord(effect.key) + ')를 가져왔어요.');
    }
  }

  /* ── 심연으로 끌려갔다(심연의 수호자) ── */
  const ABYSS_POWER = '심연의_힘';

  function stepTakenByAbyss(table, step) {
    const taken = step.standing ? standingSeats(table) : seatList(table).filter((seat) => seat.defeated !== 'resign');
    taken.forEach((seat) => {
      if (!seat.defeated) {
        cardDefeat(table, seat);
      }
      const power = counterOf(table, ABYSS_POWER);
      if (power) {
        power.value += 1;
      }
      stepLogNote(table, { text: '(' + seat.name + ')의 존재가 심연으로 끌려갔다' });
    });
    if (taken.length) {
      log(
        table,
        '심연으로 끌려간 조사자 ' +
          taken.length +
          '명 — 심연의 힘 +' +
          taken.length +
          '. 캠페인에서는 사망이나 광기로 쳐요(끝내기 창의 정산에 적어 주세요).',
      );
    }
  }

  /* ── 장소 · 조사자에 잠깐 걸리는 것 ── */
  function effectNoResignHere(table, seat, item) {
    const place = placeOf(table, item.place) || placeOf(table, seat.at);
    if (place) {
      place.noResign = table.round;
      log(table, '「' + placeWord(place) + '」 — 이번 라운드 동안 이 장소의 후퇴 능력을 쓸 수 없어요.');
    }
  }

  function resignShut(table, seat) {
    const place = placeOf(table, seat.at);
    const shut = autoOn(table) && place && place.noResign === table.round;
    if (shut) {
      log(table, '알림 — ' + seat.name + ': 「' + placeWord(place) + '」의 후퇴 능력은 이번 라운드에 쓸 수 없어요.');
    }
    return Boolean(shut);
  }

  /* 「다음 내 차례 끝까지」: 지금이 내 차례면 이번 차례 끝을 한 번 넘긴다(clearTurnEffects). */
  const NEXT_TURN = '다음 차례';

  function effectBaseSetNext(table, seat, item, effect) {
    const turns = table.active === seat.id ? 2 : 1;
    seat.baseSets = (seat.baseSets || []).concat(effect.skills.map((skill) => ({ skill, value: effect.value, until: NEXT_TURN, turns })));
    log(
      table,
      seat.name +
        ': 「' +
        nameOf(item.code) +
        '」 — 다음 차례가 끝날 때까지 ' +
        effect.skills.map((skill) => MKH.text.ICONS[skill]).join(' · ') +
        '의 기본값 ' +
        effect.value +
        '.',
    );
  }

  function passBaseSets(seat) {
    seat.baseSets = (seat.baseSets || [])
      .map((one) => (one.until === NEXT_TURN ? Object.assign({}, one, { turns: one.turns - 1 }) : one))
      .filter((one) => one.until !== NEXT_TURN || one.turns > 0);
  }

  /* 소름 끼치는 “가면”: 내 차례가 다시 시작할 때까지 이동 · 피해 · 교전을 못 한다. */
  const MY_TURN = '내 차례';
  const STILL_HURT = '적 피해';

  function effectStillness(table, seat, item) {
    seat.bans = (seat.bans || []).concat(['이동', '교전', STILL_HURT].map((act) => ({ act, until: MY_TURN, code: item.code })));
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 다음 차례가 시작할 때까지 이동하거나 적과 교전하거나 적에게 피해를 주지 못해요.');
  }

  function stillStanding(table, seat) {
    const ban = (seat.bans || []).find((one) => one.act === '이동' && one.until === MY_TURN);
    if (ban) {
      log(table, '알림 — ' + seat.name + ': 「' + nameOf(ban.code) + '」 때문에 다음 차례가 시작할 때까지 이동하지 못해요.');
    }
    return Boolean(ban);
  }

  /* 조사자가 적에게 주는 피해를 막나(판정의 피해 · 카드 효과). */
  function hurtShut(table, seat, enemy) {
    const ban = autoOn(table) && banOf(seat, STILL_HURT);
    if (ban) {
      log(table, '알림 — ' + seat.name + ': 「' + nameOf(ban.code) + '」 때문에 「' + nameOf(enemy.code) + '」에게 피해를 주지 못해요.');
    }
    return Boolean(ban);
  }

  /* 그 조사자와는 다음 차례가 시작할 때까지 적도 교전하지 않는다(0752 engageable). */
  const stillUnengaged = (seat) => (seat.bans || []).some((one) => one.act === '교전' && one.until === MY_TURN);

  /* 피해를 받지 않는 적이라는 알림(가면 때문이면 hurtShut 이 이미 알렸다). */
  function tellImmune(table, enemy) {
    if (enemyImmune(table, enemy)) {
      log(table, '알림 — 「' + nameOf(enemy.code) + '」은(는) 피해를 받지 않아요.');
    }
  }

  const foeUnhurt = (table, seat, enemy) => enemyImmune(table, enemy) || hurtShut(table, seat, enemy);

  /* ── 조우 덱 · 더미 ── */
  /* 숨김 키워드가 인쇄된 카드(폭로가 고르기로 시작하는 「망상 속의 악」도). */
  const HIDDEN_WORD = /(^|\n|\. )Hidden\./;
  const printedHidden = (code) => HIDDEN_WORD.test(englishText(code));

  function effectHiddenToHand(table, seat, item, effect) {
    const taken = [];
    while (taken.length < effect.count) {
      const at = table.enc.deck.findIndex(printedHidden);
      if (at < 0) {
        break;
      }
      taken.push(...table.enc.deck.splice(at, 1));
    }
    seat.hand.push(...taken);
    table.enc.deck = shuffle(table.enc.deck);
    autoLog(table, seat.name + ': 조우 덱 위쪽의 숨김 카드 ' + taken.length + '장을 몰래 손에 넣고 조우 덱을 섞었어요.');
  }

  const sideCells = (table, place, sides) => sides.filter((side) => !cellTaken(table, place.row + SIDES[side][0], place.col + SIDES[side][1]));

  function effectPileBesideAny(table, seat, item, effect) {
    if (!pileOf(table, effect.pile).length) {
      log(table, '알림 — 더미 「' + effect.pile.replace(/_/g, ' ') + '」에 남은 장소가 없어요.');
      return;
    }
    const options = table.places
      .filter((place) => sideCells(table, place, effect.sides).length)
      .map((place) => ({
        text: '「' + placeWord(place) + '」',
        tile: { place: place.uid },
        effects: [Object.assign({}, effect, { op: 'pileSideAsk', uid: place.uid })],
      }));
    askOne(table, seat, item, options, '놓을 빈 칸이 있는 장소가 없어요.');
  }

  function effectPileSideAsk(table, seat, item, effect) {
    const place = placeOf(table, effect.uid);
    const options = sideCells(table, place, effect.sides).map((side) => ({
      text: '「' + placeWord(place) + '」의 ' + side,
      effects: [{ op: 'pileSidePut', pile: effect.pile, uid: place.uid, side }],
    }));
    askOne(table, seat, item, options, '빈 칸이 없어요.');
  }

  function effectPileSidePut(table, seat, item, effect) {
    pileAround(table, effect.pile, placeOf(table, effect.uid), [effect.side], autoLog);
    settleBoard(table);
  }

  function effectStoryRedraw(table, seat, item, effect) {
    const pile = pileOf(table, effect.pile);
    const face = item.code.replace(/b$/, '');
    table.aside = table.aside.filter((code, index) => index !== table.aside.lastIndexOf(face));
    pile.push(face);
    const others = pile.filter((code) => code !== face);
    if (!others.length) {
      log(table, '알림 — 더미 「' + effect.pile.replace(/_/g, ' ') + '」에 다른 이야기가 없어요.');
      return;
    }
    const next = others[Math.floor(Math.random() * others.length)];
    pile.splice(pile.indexOf(next), 1);
    pile.unshift(next);
    log(table, '「' + nameOf(item.code) + '」을(를) 더미에 되돌리고 다른 이야기를 골랐어요.');
    runEffects(table, seat, item, MKH.auto.parseEffects('더미 ' + effect.pile + '에서 이야기 처리'));
  }

  /* 미끼 소포: 조사자 → 그 덱의 자산 → 장소 밑. */
  function effectVaultPick(table, seat, item, effect) {
    const options = standingSeats(table).map((one) => ({
      text: one.name + ' — 덱에서 찾기',
      tile: { who: one.id },
      effects: [Object.assign({}, effect, { op: 'vaultCard', who: one.id })],
    }));
    askOne(table, seat, item, options, '덱에서 찾을 조사자가 없어요.');
  }

  function effectVaultCard(table, seat, item, effect) {
    const owner = table.seats[effect.who];
    const codes = Array.from(new Set(owner.deck)).filter(
      (code) => (MKH.data.card(code) || {}).type_code === 'asset' && traitsFit(code, effect.traits),
    );
    const options = codes.map((code) => ({
      text: '「' + nameOf(code) + '」',
      tile: { card: code },
      effects: [{ op: 'vaultPut', who: owner.id, code, place: effect.place }],
    }));
    askOne(table, owner, item, options, owner.name + '의 덱에 놓을 자산이 없어요.');
  }

  function effectVaultPut(table, seat, item, effect) {
    const owner = table.seats[effect.who];
    const place = boardPlaceOf(table, [effect.place]);
    const at = owner.deck.indexOf(effect.code);
    if (!place || at < 0) {
      log(table, '알림 — 「' + nameOf(effect.place) + '」이(가) 판에 없어 놓지 못했어요.');
      return;
    }
    owner.deck.splice(at, 1);
    owner.deck = shuffle(owner.deck);
    layUnder(place, [effect.code]);
    autoLog(table, owner.name + ': 덱에서 자산 1장을 찾아 「' + placeWord(place) + '」 밑에 뒷면으로 놓고 덱을 섞었어요.');
  }

  /* 날아다니는 폴립(폐허가 된 뉴욕): 대표 조사자 덱 맨 위를 뒷면 적으로. */
  function stepLeadDeckFoes(table, step) {
    const [lead] = seatList(table);
    const place = boardPlaceOf(table, [step.code]);
    const codes = place ? lead.deck.splice(0, table.order.length >= 3 ? step.many : step.count) : [];
    codes.forEach((code) => {
      facedownFoe(table, code, { at: place.uid, owner: lead.id, mods: step.mods }).traitsMore = [step.trait];
    });
    autoLog(
      table,
      lead.name +
        ': 덱 맨 위 ' +
        codes.length +
        '장을 뒷면 적으로 「' +
        (place ? placeWord(place) : '') +
        '」에 놓았어요(전투 ' +
        step.mods.fight +
        ' · 체력 ' +
        step.mods.health +
        ' · 회피 ' +
        step.mods.evade +
        ' · 피해 ' +
        step.mods.damage +
        ').',
    );
  }

  /* 고통스러운 반영: 이벤트를 낼 때 토큰을 하나 공개해 나쁜 기호면 그 이벤트를 취소한다. true = 취소됨. */
  const EVENT_TOKEN = '이벤트 토큰 무효';
  const VOID_TOKENS = ['나쁜기호', 'auto_fail'];

  function eventTokenVoid(table, seat, code) {
    const ward = (MKH.data.card(code) || {}).type_code === 'event' ? seat.threat.find((one) => MKH.auto.hasCardRule(one.code, EVENT_TOKEN)) : null;
    const token = ward ? nextFrom(table, []) : '';
    if (!token) {
      return false;
    }
    const bad = tokenIn(VOID_TOKENS, token);
    autoLog(
      table,
      '「' +
        nameOf(ward.code) +
        '」 — 공개한 토큰 ' +
        tokenName(token) +
        (bad ? ' · 「' + nameOf(code) + '」의 효과를 취소했어요.' : ' · 이벤트는 그대로 해요.'),
    );
    if (bad) {
      runEffects(table, seat, ward, MKH.auto.parseEffects('공포 +1; 이 카드 버리기'));
    }
    return bad;
  }

  /* ── 12-24 둘째 묶음 ── */
  /* 비운 · 저주받은 운명: 기록지에 조사자 이름으로 적고, 이미 적혀 있으면 뒤의 일을. 이어 둔 진행이 없으면 앞 시나리오를 몰라 사람에게 묻는다. */
  const myRecordText = (seat, text) => seat.name + ' — ' + text;

  function effectMyRecordWrite(table, seat, item, effect) {
    table.logNotes = (table.logNotes || []).concat(myRecordText(seat, effect.text));
    autoLog(table, seat.name + ': 기록지에 「' + effect.text + '」(이)라고 적었어요 — 시나리오를 끝낼 때 진행에 같이 적혀요.');
  }

  function effectMyRecord(table, seat, item, effect) {
    if (toldHas(table, myRecordText(seat, effect.text))) {
      autoLog(table, seat.name + ': 기록지에 이미 「' + effect.text + '」이(가) 적혀 있어요.');
      runEffects(table, seat, item, effect.effects);
      return;
    }
    if (table.run || table.told) {
      effectMyRecordWrite(table, seat, item, effect);
      return;
    }
    pushDecide(table, seat, item, {
      options: [
        { text: '처음 — 기록지에 「' + effect.text + '」 적기', manual: false, effects: [{ op: 'myRecordWrite', text: effect.text }] },
        { text: '앞 시나리오에서 이미 적음 — 다음 약점으로', manual: false, effects: effect.effects },
      ],
      left: 1,
    });
  }

  /* 즉흥 연기: 역할을 고르면 그 역할의 다음 카드 비용을 이번 차례 끝까지 깎는다(seat.nextCuts 의 until 「차례」 — clearTurnEffects 가 거둔다). */
  function effectRoleCut(table, seat, item, effect) {
    const options = Object.entries(ROLES)
      .filter(([role]) => role !== seat.role)
      .map(([role, word]) => ({ text: word, manual: false, effects: [{ op: 'roleCutSet', role, by: effect.by }] }));
    pushDecide(table, seat, item, { options, left: 1 });
  }

  function effectRoleCutSet(table, seat, item, effect) {
    effectRoleSet(table, seat, item, effect);
    if (seat.role !== effect.role) {
      return;
    }
    seat.nextCuts = (seat.nextCuts || []).concat({ by: effect.by, type: '', traits: [], faction: effect.role, from: item.code, until: '차례' });
    log(table, seat.name + ': 이번 차례 끝까지 다음에 내는 ' + ROLES[effect.role] + ' 카드의 비용 −' + effect.by + '.');
  }

  function dropTurnCuts(seat) {
    seat.nextCuts = (seat.nextCuts || []).filter((cut) => cut.until !== '차례');
    if (!seat.nextCuts.length) {
      delete seat.nextCuts;
    }
  }

  /* 불이야!: 같은 카드가 붙은 장소와 이어진 곳이 후보에 있으면 그 가운데 가장 가까운 곳, 없으면 후보 가운데 가장 가까운 곳. */
  PLACE_PICKS.번지는 = (table, seat, pool, item) => {
    const burning = table.places.filter((place) => (place.attach || []).some((one) => (one.code || one) === item.code));
    const beside = pool.filter((place) => neighbors(table, place).some((other) => burning.includes(other)));
    return nearestPlaces(table, seat, beside.length ? beside : pool, false);
  };

  /* 붙잡힌 영혼: 이 판정에 카드를 올리는 조사자는 판정하는 장소의 유령 능력을 먼저 처리한다(조사자마다 한 번 — test.tolled). */
  function effectCommitHaunt(table) {
    if (table.test) {
      table.test.hauntToll = true;
    }
  }

  function commitToll(table, seat) {
    const test = table.test;
    noteAssist(table, seat);
    const place = test && test.hauntToll ? placeOf(table, table.seats[test.seat].at) : null;
    if (!place || (test.tolled || []).includes(seat.id) || !hauntSources(table, place).length) {
      return;
    }
    test.tolled = (test.tolled || []).concat(seat.id);
    autoLog(table, seat.name + ': 이 판정에 카드를 올리는 값으로 「' + placeWord(place) + '」의 유령 능력을 처리해요.');
    hauntsAt(table, seat, place);
  }

  /* 우주의 계시: 조사자마다 손의 약점 아닌 짝 · 홀 비용 카드를 보이고, 자리 차례대로 「카드 1장 뽑기 | 보인 카드 1장 내기」. */
  function effectParityReveal(table, seat, item, effect) {
    const fits = (code) => {
      const cost = (MKH.data.card(code) || {}).cost;
      return !isWeakness(code) && Number.isInteger(cost) && (cost % 2 === 0) === effect.even;
    };
    const playable = (code) => ['asset', 'event'].includes((MKH.data.card(code) || {}).type_code);
    standingSeats(table).forEach((one) => {
      const shown = one.hand.filter(fits);
      log(
        table,
        one.name + ': ' + (shown.length ? shown.map((code) => '「' + nameOf(code) + '」').join(' · ') + '을(를) 보였어요.' : '보일 카드가 없어요.'),
      );
      const play = {
        text: '보인 카드 1장 내기 (비용은 내고 행동은 안 써요)',
        manual: false,
        effects: MKH.auto.parseEffects('다음 카드 비용 -0 카드 행동 없이'),
      };
      const options = [{ text: '카드 1장 뽑기', manual: false, effects: MKH.auto.parseEffects('카드 뽑기 1') }];
      pushDecide(table, one, item, { options: options.concat(shown.some(playable) ? [play] : []), left: 1 });
    });
  }

  /* 차원 너머의 보이지 않는 존재: 그 카드가 덱(이나 첫 손)에 있는 조사자마다 플레이 영역에 둘지 묻는다. */
  function stepDeckToPlayAsk(table, step) {
    seatList(table)
      .filter((one) => one.deck.includes(step.code) || one.hand.includes(step.code))
      .forEach((one) =>
        pushDecide(
          table,
          one,
          { code: step.code },
          {
            options: [
              {
                text: '「' + nameOf(step.code) + '」 — 덱에서 찾아 플레이 영역에 두기',
                manual: false,
                effects: [{ op: 'deckCardToPlay', code: step.code }],
              },
              { text: '그대로 두기', manual: false, effects: MKH.auto.parseEffects('무시: 없음') },
            ],
            left: 1,
          },
        ),
      );
  }

  function effectDeckCardToPlay(table, seat, item, effect) {
    const from = [seat.deck, seat.hand].find((list) => list.includes(effect.code));
    if (!from) {
      return;
    }
    from.splice(from.indexOf(effect.code), 1);
    putInPlay(table, seat, playItem(table, effect.code));
    moveLog(
      table,
      seat.name + ': 「' + nameOf(effect.code) + '」을(를) ' + (from === seat.deck ? '덱에서 찾아' : '손에서') + ' 플레이 영역에 뒀어요.',
    );
    if (from === seat.deck) {
      shuffle(seat.deck);
    } else {
      drawCard(table, seat, false);
    }
  }

  /* 「차장」: 있던 장소가 사라질 때 버리지 않고 오른쪽 칸으로(카드 규칙 「장소가 사라지면 오른쪽으로」). 오른쪽에 장소가 없으면 전처럼 버린다. */
  function ridesRight(table, place) {
    const right = table.places.filter((other) => other.row === place.row && other.col > place.col).sort((a, b) => a.col - b.col)[0];
    const riders = right
      ? table.enemies.filter((enemy) => enemy.at === place.uid && MKH.auto.hasCardRule(enemy.code, '장소가 사라지면 오른쪽으로'))
      : [];
    riders.forEach((enemy) => {
      enemy.at = right.uid;
      enemy.engaged = '';
      autoLog(table, '「' + nameOf(enemy.code) + '」은(는) 버리지 않고 오른쪽 「' + placeWord(right) + '」(으)로 옮겼어요.');
    });
  }

  Object.assign(SETUP_STEPS, {
    takenByAbyss: stepTakenByAbyss,
    leadDeckFoes: stepLeadDeckFoes,
    keyWithCard: (table, step) => (table.keyGift = step.code),
    deckToPlayAsk: stepDeckToPlayAsk,
  });

  Object.assign(CARD_EFFECTS, {
    myRecord: effectMyRecord,
    myRecordWrite: effectMyRecordWrite,
    roleCut: effectRoleCut,
    roleCutSet: effectRoleCutSet,
    commitHaunt: effectCommitHaunt,
    parityReveal: effectParityReveal,
    deckCardToPlay: effectDeckCardToPlay,
    exploreGo: effectExploreGo,
    exploreTwice: effectExploreTwice,
    exploreFall: effectExploreFall,
    tekeliVoid: effectTekeliVoid,
    tekeliGo: effectTekeliGo,
    tekeliDraws: effectTekeliDraws,
    crossPerson: effectCrossPerson,
    spentKeyTake: effectSpentKeyTake,
    spentKeyGet: effectSpentKeyGet,
    noResignHere: effectNoResignHere,
    baseSetNext: effectBaseSetNext,
    stillness: effectStillness,
    hiddenToHand: effectHiddenToHand,
    pileBesideAny: effectPileBesideAny,
    pileSideAsk: effectPileSideAsk,
    pileSidePut: effectPileSidePut,
    storyRedraw: effectStoryRedraw,
    vaultPick: effectVaultPick,
    vaultCard: effectVaultCard,
    vaultPut: effectVaultPut,
  });

  /* 그 카드가 어느 장소에든 놓여 있나(연회 참석객). */
  IF_CHECKS.laidAnywhere = (table, seat, cond) => laidCards(table, { codes: cond.codes }).length > 0;
