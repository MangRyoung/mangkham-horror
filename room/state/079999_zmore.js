  /* ── 조각 079999_zmore.js — 「직접 처리해 주세요」로 남아 있던 한 장짜리 일(구문 js/auto 01_effects_world_zmore) ── */
  /* 12-22 21:35 망령 「자동화 할 수 있으면 해두고」: 고를 것이 하나로 정해지면 바로, 여럿이면 판 위 띠의 「결정」으로. */

  /* ── 뒷면 적 ── */
  function effectDeckTopFoe(table, seat, item, effect) {
    const before = table.enemies.length;
    deckTopAsFoe(table, seat, effect.mods);
    if (effect.loose && table.enemies.length > before) {
      table.enemies[table.enemies.length - 1].loose = true;
    }
  }

  /* 「교전이 풀리면 버린다」 뒷면 적(초차원 복제자) — 조작 하나가 끝날 때마다 본다. */
  function dropLoose(table) {
    const gone = table.enemies.filter((enemy) => enemy.loose && !enemy.engaged);
    if (gone.length && autoOn(table)) {
      table.enemies = table.enemies.filter((enemy) => !gone.includes(enemy));
      throwFoes(table, gone);
      autoLog(table, '교전이 풀린 뒷면 적 ' + gone.length + '장을 주인의 버린 더미에 놓았어요.');
    }
  }

  /* ── 사망 · 광기: 끝내기 창의 정산 줄에 미리 적힌다(room/table settleBase) ── */
  const FATE_LABELS = { killed: '사망', insane: '광기' };

  function setFate(table, seat, fate) {
    seat.fate = fate;
    autoLog(table, seat.name + ': ' + FATE_LABELS[fate] + ' — 시나리오 끝내기 창의 정산에 적어 둘게요.');
  }

  /* 후퇴하지 않은 조사자 모두(「남은 조사자는 사망한다」 뒷면). */
  function stepAllFate(table, step) {
    seatList(table)
      .filter((seat) => seat.defeated !== 'resign')
      .forEach((seat) => setFate(table, seat, step.fate));
  }

  /* ── 은폐 카드 ── */
  function dealMinis(table, minis, places) {
    if (table.shade) {
      dealAround(table, minis, places);
      return;
    }
    const spots = shuffle(places.slice());
    minis.forEach((mini, index) => {
      mini.at = spots[index % spots.length].uid;
      delete mini.seen;
    });
  }

  function effectFoeHideAt(table, seat, item, effect) {
    const enemy = effect.who === '이' ? selfHost(table, item) : targetEnemy(table);
    const places = placesByRules(table, seat, item, effect.rules);
    if (!enemy || enemy.shadow || !places.length) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 그림자 속으로 보낼 적이나 은폐 카드를 놓을 장소가 없어요.');
      return;
    }
    const count = effect.count || concealCount(table, enemy);
    Object.assign(enemy, { at: '', engaged: '', shadow: true });
    const minis = shuffle([enemy.uid].concat(Array.from({ length: count }, () => ''))).map((uid) => ({ id: nextUid(table), uid }));
    dealMinis(table, minis, places);
    table.minis = (table.minis || []).concat(minis);
    autoLog(table, '「' + nameOf(enemy.code) + '」이(가) 그림자 속으로 돌아갔어요(은폐 카드 ' + minis.length + '장을 고르게 놓음).');
  }

  function effectMinisSpread(table, seat, item, effect) {
    const here = effect.here ? hereOf(table, item) : null;
    const minis = shuffle((table.minis || []).filter((mini) => !effect.here || (here && miniTouches(table, mini, here.uid))));
    const places = placesByRules(table, seat, item, effect.rules);
    if (minis.length && places.length) {
      dealMinis(table, minis, places);
      autoLog(table, '은폐 카드 ' + minis.length + '장을 섞어 고르게 나눠 놓았어요.');
    }
  }

  /* ── 열쇠 ── */
  const placeRef = (place) => 'place:' + place.uid;

  function effectKeyHither(table, seat, item, effect) {
    const here = hereOf(table, item) || placeOf(table, seat.at);
    const pool = here ? placesByRules(table, seat, item, effect.rules).filter((place) => place !== here) : [];
    const options = pool.flatMap((place) =>
      (place.keys || []).map((key, index) => ({
        text: placeWord(place) + ' (' + key + ')',
        tile: { place: place.uid },
        effects: [{ op: 'keyMoveTo', from: { ref: placeRef(place), index }, key, to: placeRef(here) }],
      })),
    );
    askOne(table, seat, item, options, '옮길 열쇠가 없어요.');
  }

  function effectKeysCross(table, seat, item, effect) {
    const pool = table.places.filter((place) => (place.keys || []).length && place.uid !== effect.first);
    const first = placeOf(table, effect.first);
    if (!first && pool.length < 2) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 열쇠가 있는 장소가 둘이 안 돼요.');
      return;
    }
    const options = pool.map((place) => ({
      text: placeWord(place) + ' (' + place.keys.join(' · ') + ')',
      tile: { place: place.uid },
      effects: [first ? { op: 'keysCrossAt', pair: [first.uid, place.uid] } : { op: 'keysCross', first: place.uid }],
    }));
    askOne(table, seat, item, options, '');
  }

  function crossKeys(table, seat, item, effect) {
    const [one, other] = effect.pair.map((uid) => placeOf(table, uid));
    [one.keys, other.keys] = [other.keys || [], one.keys || []];
    log(table, '「' + nameOf(one.code) + '」 ↔ 「' + nameOf(other.code) + '」 열쇠를 서로 바꿨어요.');
  }

  /* 숨겨진 서고: 카드 위의 기호 열쇠 하나 ↔ 판의 다른 열쇠 · 따로 둔 열쇠. 하나씩 두 번 고른다. */
  function effectKeyTrade(table, seat, item, effect) {
    const rows = keyRows(table);
    const pool = effect.first
      ? rows.filter((row) => row.key !== effect.first.key)
      : rows.filter((row) => row.ref !== KEYS_ASIDE && effect.keys.includes(row.key));
    const options = pool.map((row) => {
      const at = { ref: row.ref, index: row.index, key: row.key };
      const place = row.ref.startsWith('place:') ? { tile: { place: row.ref.slice(6) } } : {};
      const next = effect.first ? { op: 'keyTradeAt', pair: [effect.first, at] } : { op: 'keyTrade', first: at };
      return Object.assign({ text: row.where + ' (' + row.key + ')', effects: [next] }, place);
    });
    askOne(table, seat, item, options, '바꿀 열쇠가 없어요.');
  }

  function effectKeyTradeAt(table, seat, item, effect) {
    const [one, other] = effect.pair;
    if (keysOn(table, one.ref)[one.index] !== one.key || keysOn(table, other.ref)[other.index] !== other.key) {
      return;
    }
    const put = (spot, key) =>
      setKeysOn(
        table,
        spot.ref,
        keysOn(table, spot.ref).map((old, index) => (index === spot.index ? key : old)),
      );
    put(one, other.key);
    put(other, one.key);
    log(table, '열쇠 ' + one.key + ' ↔ ' + other.key + '의 자리를 바꿨어요.');
  }

  function effectKeysToAct(table, seat, item, effect) {
    const owners = effect.all ? seatList(table) : [seat];
    owners.forEach((one) =>
      (one.keys || [])
        .filter((key) => effect.keys.includes(key))
        .forEach((key) => {
          moveKey(table, { ref: 'seat:' + one.id, index: one.keys.indexOf(key) }, key, 'thread:act');
        }),
    );
  }

  /* ── 손의 숨긴 적 · 숨김 카드 ── */
  const HAND_FOE_KINDS = { 조사: 'investigate', 전투: 'fight', 회피: 'evade' };

  function handFoeText(code, text) {
    const card = MKH.data.card(code) || {};
    return text
      .replace(/전투값/g, String(card.enemy_fight || 0))
      .replace(/회피값/g, String(card.enemy_evade || 0))
      .replace(/체력값/g, String(card.health || 0))
      .replace(/그카드/g, code);
  }

  function effectHandFoePick(table, seat, item, effect) {
    const pool = Array.from(new Set(seat.hand.filter((code) => effect.codes.includes(code))));
    const options = pool.map((code) => ({
      text: nameOf(code) + ' (' + (MKH.data.card(code) || {}).subname + ')',
      tile: { card: code },
      effects: [{ op: 'handFoeAt', kind: effect.kind, effects: MKH.auto.parseSteps(handFoeText(code, effect.text)) }],
    }));
    askOne(table, seat, item, options, '손에 그 적이 없어요.');
  }

  function effectHandFoeAt(table, seat, item, effect) {
    const before = table.test;
    runEffects(table, seat, item, effect.effects);
    if (effect.kind && table.test && table.test !== before) {
      Object.assign(table.test, { kind: HAND_FOE_KINDS[effect.kind], outcomeDone: true });
    }
  }

  function effectHandWin(table, seat, item, effect) {
    const at = seat.hand.findIndex((code) => effect.codes.includes(code));
    if (at >= 0) {
      const [code] = seat.hand.splice(at, 1);
      table.victory.push(code);
      moveLog(table, seat.name + ': 손의 「' + nameOf(code) + '」을(를) 승점 더미에 놓았어요.', code, { seat });
    }
  }

  function effectHandPass(table, seat, item) {
    const others = standingSeats(table).filter((one) => one !== seat && one.at === seat.at);
    const options = Array.from(new Set(seat.hand.filter(isHidden))).flatMap((code) =>
      others.map((one) => ({ text: nameOf(code) + ' → ' + one.name, tile: { card: code }, effects: [{ op: 'handPassTo', code, seat: one.id }] })),
    );
    askOne(table, seat, item, options, '넘길 숨김 카드나 같은 장소의 다른 조사자가 없어요.');
  }

  function effectHandPassTo(table, seat, item, effect) {
    const at = seat.hand.indexOf(effect.code);
    if (at >= 0) {
      table.seats[effect.seat].hand.push(...seat.hand.splice(at, 1));
      log(table, seat.name + ' → ' + table.seats[effect.seat].name + ': 숨김 카드 1장을 넘겼어요.');
    }
  }

  function effectHandCycle(table, seat, item, effect) {
    const done = {
      text: effect.count ? '그만 버리기 — ' + (effect.count + 1) + '장 뽑기' : '버리지 않기 — 1장 뽑기',
      effects: [{ op: 'handCycleEnd', count: effect.count }],
    };
    const drops = seat.hand
      .filter((code) => !isHidden(code))
      .map((code) => ({
        text: nameOf(code),
        tile: { card: code, owner: seat.id },
        effects: [{ op: 'handCycleDrop', code, count: effect.count }],
      }));
    askOne(table, seat, item, [done].concat(drops), '');
  }

  function effectHandCycleDrop(table, seat, item, effect) {
    const at = seat.hand.indexOf(effect.code);
    if (at >= 0) {
      seat.discard.push(...seat.hand.splice(at, 1));
      log(table, seat.name + ': 손에서 「' + nameOf(effect.code) + '」을(를) 버렸어요.');
    }
    effectHandCycle(table, seat, item, { count: effect.count + (at >= 0 ? 1 : 0) });
  }

  function effectHandCycleEnd(table, seat, item, effect) {
    if (!mixBarred(table, seat, seat.discard)) {
      seat.deck = shuffle(seat.deck.concat(seat.discard));
      seat.discard = [];
      log(table, seat.name + ': 버린 더미를 덱에 섞었어요.');
    }
    runEffects(table, seat, item, MKH.auto.parseSteps('카드 뽑기 ' + (effect.count + 1)));
  }

  /* ── 다른 조사자 고르기 ── */
  function effectSeatFrom(table, seat, item, effect) {
    const places = placesByRules(table, seat, item, effect.rules).map((place) => place.uid);
    const pool = standingSeats(table).filter((one) => (effect.self || one !== seat) && places.includes(one.at));
    if (!pool.length && effect.none.length) {
      runEffects(table, seat, item, effect.none);
      return;
    }
    const options = pool.map((one) => ({
      text: one.name,
      tile: { who: one.id },
      effects: [{ op: 'asSeat', seat: one.id, effects: effect.effects }],
    }));
    askOne(table, seat, item, options, '맞는 조사자가 없어요.');
  }

  /* ── 승점 더미 ── */
  const VICTORY_TYPES = { 적: 'enemy', 재앙: 'treachery' };
  const VICTORY_TO = {
    '조우 버린 더미로': (table, code) => table.enc.discard.push(code),
    '게임에서 빼기': () => 0,
    '따로 두기': (table, code) => table.aside.push(code),
    '조우 덱에 섞기': (table, code) => {
      table.enc.deck = shuffle(table.enc.deck.concat(code));
    },
  };

  function victoryFits(code, effect) {
    const card = MKH.data.card(code) || {};
    return (
      (!VICTORY_TYPES[effect.type] || card.type_code === VICTORY_TYPES[effect.type]) &&
      (!effect.vengeance || card.vengeance) &&
      (!effect.plain || !hasTraitCode(code, 'Elite')) &&
      (!effect.trait || hasTraitCode(code, effect.trait))
    );
  }

  function effectVictoryPick(table, seat, item, effect) {
    const options = Array.from(new Set(table.victory.filter((code) => victoryFits(code, effect)))).map((code) => ({
      text: nameOf(code),
      tile: { card: code },
      effects: [{ op: 'victoryMove', code, to: effect.to }],
    }));
    askOne(table, seat, item, options, '승점 더미에 맞는 카드가 없어요.');
  }

  function effectVictoryMove(table, seat, item, effect) {
    const at = table.victory.indexOf(effect.code);
    if (at >= 0 && !(effect.to === '조우 덱에 섞기' && mixBarred(table, null, [effect.code]))) {
      table.victory.splice(at, 1);
      VICTORY_TO[effect.to](table, effect.code);
      moveLog(table, '승점 더미의 「' + nameOf(effect.code) + '」 → ' + effect.to + '.', effect.code);
    }
  }

  /* ── 길 ── */
  function effectRoadThere(table, seat, item, effect) {
    const there = placeOf(table, item.place);
    const here = (item.code && table.places.find((place) => place.code === item.code)) || placeOf(table, seat.at);
    if (!there || !here || there === here || roadBetween(here, there)) {
      return;
    }
    setRoad(table, here, there, true);
    if (effect.round) {
      seat.roundEnd = (seat.roundEnd || []).concat({ code: item.code, text: '길 끊는다 ' + here.uid + ' ' + there.uid });
    }
  }

  function effectRoadCut(table, seat, item, effect) {
    const [one, other] = effect.ends.map((uid) => placeOf(table, uid));
    if (one && other && roadBetween(one, other)) {
      setRoad(table, one, other, false);
    }
  }

  /* ── 주요사건 덱끼리 파멸 옮기기 ── */
  function effectDoomCross(table, seat, item) {
    const decks = agendaDecks(table).filter((name) => table[name] && !table[name].done);
    const options = decks
      .filter((from) => table[from].doom > 0)
      .flatMap((from) => decks.filter((to) => to !== from).map((to) => [from, to]))
      .map(([from, to]) => ({
        text: nameOf(table[from].codes[table[from].at]) + ' → ' + nameOf(table[to].codes[table[to].at]),
        effects: [{ op: 'doomCrossAt', from, to }],
      }));
    askOne(table, seat, item, options, '옮길 파멸이 없어요.');
  }

  function effectDoomCrossAt(table, seat, item, effect) {
    if (table[effect.from].doom > 0) {
      table[effect.from].doom -= 1;
      table[effect.to].doom += 1;
      log(table, seat.name + ': 파멸 1을 「' + nameOf(table[effect.to].codes[table[effect.to].at]) + '」(으)로 옮겼어요.');
    }
  }

  /* ── 이번 차례 동안 쉬워지는 판정(바깥개체의 대궐) ── */
  function effectTestEase(table, seat, item, effect) {
    if (effect.add) {
      seat.ease = Object.assign({}, seat.ease, { [item.code]: ((seat.ease || {})[item.code] || 0) + 1 });
      autoLog(table, seat.name + ': 이번 차례 동안 이 판정의 난이도 −' + seat.ease[item.code] + '.');
      return;
    }
    const by = (seat.ease || {})[item.code] || 0;
    if (table.test && by) {
      table.test.difficulty = Math.max(0, table.test.difficulty - by);
      autoLog(table, '이번 차례에 실패한 만큼 난이도 −' + by + '.');
    }
  }

  /* ── 탑승물 붙들기 ── */
  function effectVehicleStick(table, seat, item) {
    const here = hereOf(table, item);
    (table.vehicles || [])
      .filter((vehicle) => here && vehicle.at === here.uid)
      .forEach((vehicle) => {
        vehicle.stuck = table.round + 1;
        autoLog(table, '「' + nameOf(vehicle.code) + '」은(는) 다음 라운드가 끝날 때까지 이 장소를 떠나지 못해요.');
      });
  }

  function vehicleStuck(table, vehicle) {
    return (Boolean(vehicle.stuck) && vehicle.stuck >= table.round) || vehicleJammed(table, vehicle);
  }

  /* ── 적 한 걸음(장소 말로) ── */
  function effectFoeStepRule(table, seat, item, effect) {
    const enemy = effect.who === '이' ? selfHost(table, item) : targetEnemy(table);
    const here = enemy && placeOf(table, enemy.at);
    if (!here) {
      return;
    }
    const goals = placesByRules(table, seat, Object.assign({}, item, { uid: enemy.uid, place: here.uid }), effect.rules).map((place) => place.uid);
    if (!goals.length || goals.includes(here.uid)) {
      return;
    }
    const steps = stepsToward(table, here, goals, enemy);
    if (steps.length === 1) {
      putFoe(table, enemy, steps[0].uid);
    } else {
      askOne(
        table,
        seat || seatList(table)[0],
        item,
        steps.map((place) => ({
          text: placeWord(place),
          tile: { place: place.uid },
          effects: [{ op: 'foePutAt', uid: enemy.uid, place: place.uid }],
        })),
        '「' + nameOf(enemy.code) + '」이(가) 갈 길을 찾지 못했어요.',
      );
    }
  }

  function effectFoePutAt(table, seat, item, effect) {
    const enemy = table.enemies.find((one) => one.uid === effect.uid);
    if (enemy && placeOf(table, effect.place)) {
      putFoe(table, enemy, effect.place);
    }
  }

  /* ── 칸을 비우며 자산을 손으로(구속복) ── */
  const SLOT_WORDS = { Body: ['신체', 1], Hand: ['손', 2] };

  function slotRoom(seat, name) {
    const [word, base] = SLOT_WORDS[name];
    return base + slotBonus(seat, word);
  }

  function slotTaken(item, word) {
    return MKH.ui.slotsOf(MKH.data.card(item.code) || {}).reduce((sum, [name, count]) => sum + (name === word ? count : 0), 0);
  }

  function effectSlotsBack(table, seat, item, effect) {
    Object.entries(effect.need).forEach(([name, need]) => {
      const word = SLOT_WORDS[name][0];
      const used = seat.play.filter((one) => slotTaken(one, word));
      const over = used.reduce((sum, one) => sum + slotTaken(one, word), 0) + need - slotRoom(seat, name);
      if (over <= 0) {
        return;
      }
      if (slotRoom(seat, name) <= need || used.length === 1) {
        used.forEach((one) => assetHome(table, seat, one));
        return;
      }
      askOne(
        table,
        seat,
        item,
        used.map((one) => ({
          text: nameOf(one.code) + ' → 손',
          tile: { card: one.code, owner: seat.id },
          effects: [
            { op: 'assetHomeAt', uid: one.uid },
            { op: 'slotsBack', need: { [name]: need } },
          ],
        })),
        '',
      );
    });
  }

  function assetHome(table, seat, asset) {
    leaveZone(table, seat, 'play', asset.uid, 'hand');
  }

  /* ── 매혹(한겨울 축제의 손님): 뒤집어 장소에 — place.attach { code, facedown, blank, charmed } ── */
  function charmAsset(table, owner, asset) {
    const place = placeOf(table, owner.at);
    if (!place) {
      return;
    }
    removeFromZones(owner, asset);
    shedAttached(table, asset);
    place.attach = (place.attach || []).concat({ code: asset.code, owner: '', facedown: true, blank: FACEDOWN, charmed: true });
    moveLog(table, owner.name + ': 「' + nameOf(asset.code) + '」이(가) 매혹됐어요 — 뒤집혀 「' + placeWord(place) + '」에 놓였어요.', asset.code, {
      place,
    });
  }

  function charmedCards(table) {
    return table.places.flatMap((place) =>
      (place.attach || []).map((entry, index) => ({ place, entry, index })).filter(({ entry }) => entry.charmed && entry.facedown),
    );
  }

  function wakeCharmed(table, entry) {
    ['facedown', 'blank', 'charmed'].forEach((field) => delete entry[field]);
    log(table, '「' + nameOf(entry.code) + '」의 매혹이 풀렸어요 — 앞면으로 돌아왔어요.');
  }

  function effectCharmBreak(table, seat, item, effect) {
    const pool = charmedCards(table).filter(({ place }) => effect.how !== '내 장소 하나' || place.uid === seat.at);
    if (effect.how === '모두') {
      pool.forEach(({ entry }) => wakeCharmed(table, entry));
      return;
    }
    const options = pool.map(({ place, entry, index }) => ({
      text: nameOf(entry.code) + ' (' + nameOf(place.code) + ')',
      tile: { card: entry.code },
      effects: [{ op: 'charmBreakAt', at: place.uid, index }],
    }));
    askOne(table, seat, item, options, '매혹된 카드가 없어요.');
  }

  function effectCharmBreakAt(table, seat, item, effect) {
    const place = placeOf(table, effect.at);
    const entry = place && (place.attach || [])[effect.index];
    if (entry && entry.charmed) {
      wakeCharmed(table, entry);
    }
  }

  /* ── 장소 자리 ── */
  function mixPlacesOf(table, places, name = '장소') {
    const cells = shuffle(places.map((place) => [place.row, place.col]));
    places.forEach((place, index) => Object.assign(place, { row: cells[index][0], col: cells[index][1] }));
    autoLog(table, name + ' ' + places.length + '곳의 자리를 섞었어요.');
  }

  /* 12-23 22:17 망령 「공간의 틈새 … 맵 전체의 배치를 섞어서」: 섞을 장소에서 그 특성을 빼고(아직 공개 안 한 파수꾼 언덕 정상까지 섞였다),
     공개 전 이름이 다른 것(갈림길 · 달라진 길)끼리는 섞지 않는다 — 뒷면이 달라 어차피 구별되고, 길이 이어지는 곳도 다르다. */
  function effectMixPlaces(table, seat, item, effect) {
    const places = table.places.filter((place) => MIX_KINDS[effect.kind](place) && !(effect.not && hasTraitCode(place.code, effect.not)));
    if (!effect.byBack) {
      mixPlacesOf(table, places);
      return;
    }
    sameBacks(places).forEach((group) =>
      mixPlacesOf(table, group, '「' + MKH.data.placeName(Object.assign({}, group[0], { revealed: false })) + '」'),
    );
  }

  /* 공개 전 이름이 같은 장소끼리의 묶음(둘 이상인 것만). */
  function sameBacks(places) {
    const groups = new Map();
    places.forEach((place) => {
      const back = MKH.data.placeName(Object.assign({}, place, { revealed: false }));
      groups.set(back, (groups.get(back) || []).concat(place));
    });
    return [...groups.values()].filter((group) => group.length > 1);
  }

  const MIX_KINDS = { hidden: (place) => !place.revealed, shown: (place) => place.revealed, all: () => true };

  /* 끝없는 하강: 맨 위 장소를 비우고 덮어 맨 아래로. */
  function effectTopPlaceDown(table) {
    const top = table.places.reduce((best, place) => (!best || place.row < best.row ? place : best), null);
    const below = top && table.places.filter((place) => place !== top).sort((left, right) => left.row - right.row)[0];
    if (!below) {
      return;
    }
    table.enemies.filter((enemy) => enemy.at === top.uid).forEach((enemy) => (enemy.at = below.uid));
    moveTogether(
      table,
      seatList(table).filter((seat) => seat.at === top.uid),
      below.uid,
    );
    const bottom = Math.max(...table.places.map((place) => place.row));
    shedPlace(table, top);
    ['attach', 'keys', 'sealed', 'marks', 'res'].forEach((field) => delete top[field]);
    Object.assign(top, { revealed: false, clues: 0, doom: 0, row: bottom + 1, col: below.col });
    settleBoard(table);
    autoLog(table, '맨 위 장소 「' + nameOf(top.code) + '」을(를) 덮어 맨 아래로 옮겼어요.');
  }

  /* 세계와 세계 사이: 재앙 카드가 장소로 — 인쇄된 장막이 없으니 보정으로 넣고, 적힌 장소와 길을 잇는다. */
  function effectSelfAsPlace(table, seat, item, effect) {
    const beside = boardPlaceOf(table, effect.beside) || placeOf(table, seat.at) || table.places[0];
    const spot = cardSpot(table, { code: item.code, uid: item.uid, shown: item.shown });
    if (!beside) {
      return;
    }
    if (spot) {
      LEAVE_SELF[spot.kind](table, spot);
    }
    const place = newPlace(table, item.code, ...cellsNear(table, beside)[0]);
    Object.assign(place, { revealed: true, clues: effect.clues, shroudBy: effect.shroud });
    table.places.push(place);
    setRoad(table, beside, place, true);
    settleBoard(table);
    moveLog(table, '「' + nameOf(item.code) + '」을(를) 장소로 놓았어요(장막 ' + effect.shroud + ' · 단서 ' + effect.clues + ').', item.code, {
      place,
    });
    moveSeat(table, seat, place.uid, false);
  }

  /* ── 나중에 그 적에게 ── */
  function effectFoeAtRoundEnd(table, seat, item, effect) {
    const enemy = targetEnemy(table);
    if (enemy) {
      seat.roundEnd = (seat.roundEnd || []).concat({ code: item.code, text: '그때 적 ' + enemy.uid + ': ' + effect.text });
    }
  }

  function effectFoeByUid(table, seat, item, effect) {
    if (table.enemies.some((enemy) => enemy.uid === effect.uid)) {
      const before = table.target;
      table.target = effect.uid;
      runEffects(table, seat, item, effect.effects);
      table.target = before;
    }
  }

  /* ── 「더는 도망치지 않겠어!」: 회피하면 소진 · 교전 풀기 대신 피해 1을 고를 수 있다(evadedForced 가 부른다) ── */
  function effectEvadeHurt(table, seat, item, effect) {
    if (effect.on) {
      seat.evadeHurt = item.code;
    } else {
      delete seat.evadeHurt;
    }
  }

  function offerEvadeHurt(table, seat, enemy) {
    if (seat.evadeHurt && autoOn(table) && table.enemies.includes(enemy)) {
      const options = [
        { text: '소진 · 교전 풀기 (그대로)', effects: [] },
        { text: '대신 「' + nameOf(enemy.code) + '」에게 피해 1', tile: { enemy: enemy.uid }, effects: [{ op: 'evadeTurn', uid: enemy.uid }] },
      ];
      askOne(table, seat, { code: seat.evadeHurt, uid: '' }, options, '');
    }
  }

  function effectEvadeTurn(table, seat, item, effect) {
    const enemy = table.enemies.find((one) => one.uid === effect.uid);
    if (enemy) {
      Object.assign(enemy, { exhausted: false, engaged: isMassive(enemy) ? '' : seat.id });
      effectFoeByUid(table, seat, item, { uid: enemy.uid, effects: MKH.auto.parseSteps('고른 적 피해 1') });
    }
  }

  /* ── 주요목적 덱 고치기 ── */
  /* 갱단과의 접촉: 고른 갈래의 다음 장들을 덱 끝에 잇고 그 첫 장으로. */
  function stepActAppend(table, step) {
    const deck = table.act;
    const codes = step.codes.filter((code) => takeAside(table, code));
    if (!codes.length) {
      return;
    }
    deck.codes = deck.codes.slice(0, deck.at + 1).concat(codes);
    delete deck.done;
    deck.at += 1;
    Object.assign(deck, { clues: 0, res: 0 });
    autoLog(table, '주요목적 덱에 ' + codes.map((code) => '「' + nameOf(code) + '」').join(' · ') + '을(를) 잇고 넘겼어요.');
  }

  /* ── 짧은 일들 ── */
  function effectRoadNew(table, seat, item, effect) {
    const before = table.places.map((place) => place.uid);
    runEffects(table, seat, item, effect.effects);
    const here = table.places.find((place) => place.code === item.code) || placeOf(table, seat.at);
    table.places
      .filter((place) => here && place !== here && !before.includes(place.uid) && !roadBetween(here, place))
      .forEach((place) => setRoad(table, here, place, true));
  }

  function effectFallenToDeck(table, seat, item) {
    const code = eventOf(table).foe || table.lastDefeated;
    const at = table.enc.discard.lastIndexOf(code);
    if (at < 0) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 쓰러뜨린 적을 조우 덱에 섞어 주세요.');
      return;
    }
    table.enc.discard.splice(at, 1);
    if (mixBarred(table, null, [code])) {
      table.enc.discard.push(code);
      return;
    }
    table.enc.deck = shuffle(table.enc.deck.concat(code));
    autoLog(table, '「' + nameOf(code) + '」을(를) 조우 덱에 섞었어요.');
  }

  function effectCodeExhaust(table, seat, item, effect) {
    const [card] = boardCards(table, effect.codes);
    if (!card) {
      log(table, '알림 — 「' + nameOf(effect.codes[0]) + '」이(가) 판에 없어요.');
      return;
    }
    card.exhausted = true;
    autoLog(table, '「' + nameOf(card.code) + '」 — 소진.');
  }

  const addClueToValue = (table, seat, place, effect) => {
    const room = clueCount(table, MKH.data.card(place.code) || {}) - (place.clues || 0);
    if (room > 0) {
      place.clues = (place.clues || 0) + Math.min(room, effect.each ? table.order.length : 1);
      autoLog(table, '「' + placeWord(place) + '」 — 단서 ' + place.clues + '개.');
    }
  };

  Object.assign(SETUP_STEPS, { allFate: stepAllFate, actAppend: stepActAppend });

  Object.assign(CARD_EFFECTS, {
    deckTopFoe: effectDeckTopFoe,
    seatFate: (table, seat, item, effect) => setFate(table, seat, effect.fate),
    foeHideAt: effectFoeHideAt,
    minisSpread: effectMinisSpread,
    keyHither: effectKeyHither,
    keyMoveTo: (table, seat, item, effect) => moveKey(table, effect.from, effect.key, effect.to),
    keysCross: effectKeysCross,
    keysCrossAt: crossKeys,
    keyTrade: effectKeyTrade,
    keyTradeAt: effectKeyTradeAt,
    keysToAct: effectKeysToAct,
    handFoePick: effectHandFoePick,
    handFoeAt: effectHandFoeAt,
    handWin: effectHandWin,
    handPass: effectHandPass,
    handPassTo: effectHandPassTo,
    handCycle: effectHandCycle,
    handCycleDrop: effectHandCycleDrop,
    handCycleEnd: effectHandCycleEnd,
    seatFrom: effectSeatFrom,
    victoryPick: effectVictoryPick,
    victoryMove: effectVictoryMove,
    roadThere: effectRoadThere,
    roadCut: effectRoadCut,
    doomCross: effectDoomCross,
    doomCrossAt: effectDoomCrossAt,
    testEase: effectTestEase,
    vehicleStick: effectVehicleStick,
    foeStepRule: effectFoeStepRule,
    foePutAt: effectFoePutAt,
    slotsBack: effectSlotsBack,
    assetHomeAt: (table, seat, item, effect) => {
      const asset = zoneItem(seat, 'play', effect.uid);
      if (asset) {
        assetHome(table, seat, asset);
      }
    },
    assetCharm: pickedAsset(charmAsset),
    charmBreak: effectCharmBreak,
    charmBreakAt: effectCharmBreakAt,
    topPlaceDown: effectTopPlaceDown,
    mixPlaces: effectMixPlaces,
    selfAsPlace: effectSelfAsPlace,
    foeAtRoundEnd: effectFoeAtRoundEnd,
    foeByUid: effectFoeByUid,
    evadeHurt: effectEvadeHurt,
    evadeTurn: effectEvadeTurn,
    roadNew: effectRoadNew,
    fallenToDeck: effectFallenToDeck,
    codeExhaust: effectCodeExhaust,
    clueUpToValue: thatPlace(addClueToValue),
  });
