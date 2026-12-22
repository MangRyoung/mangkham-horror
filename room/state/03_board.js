  /* ── 조각 03_board.js — 범람 · 탑승물 · 탁자 펴기 · 카드 내기 · 봉인 ── */
  /* ── 범람(인스머스 · 가라앉은 도시): 장소마다 0 없음 · 1 부분 · 2 완전. place.flood ──
     12-09: TTS 도우미가 놓아 주던 범람 토큰을 알림 글로만 남겨 두었던 것을 장소의 수치로 옮김. */
  const FLOOD_MAX = 2;
  const FLOOD_LEVELS = { 부분: 1, 완전: 2 };

  /* 12-17 08:54: 「범람 최대 n」 장소(완전 범람하지 않는 곳 9 · 범람하지 않는 곳 6)는 그 위로 올리지 않는다. */
  function setFlood(place, level) {
    const cap = MKH.auto.floodCap(place.code);
    place.flood = place.noFlood ? 0 : Math.max(0, Math.min(cap === null ? FLOOD_MAX : cap, level));
  }

  /* 장소 범람 · 칸 범람: 적힌 장소(「모두」면 판 전체) 또는 적힌 칸의 장소를 그 단계로(「올리기」면 한 단계 위로). */
  function stepFlood(table, step) {
    const cells = (step.cells || []).map(([row, col]) => cellOf(table, row, col).join(','));
    const hit = (place) => (step.cells ? cells.includes(place.row + ',' + place.col) : !step.codes || step.codes.includes(place.code));
    table.places.filter(hit).forEach((place) => setFlood(place, FLOOD_LEVELS[step.level] || (place.flood || 0) + 1));
  }

  /* 장소 표시 · 칸 표시: 장소에 얹는 표시 토큰(TTS 에서 자원 토큰으로 표시하던 것 — 「작동」 · 시작 지점 · 낱개 범람 토큰). place.marks.
     12-09: 알림 글로 「자원을 얹어 주세요」 하던 것을 수치로. 적힌 수만큼(「인원」이면 조사자 수만큼) 얹는다. */
  function stepMark(table, step) {
    const cells = (step.cells || []).map(([row, col]) => cellOf(table, row, col).join(','));
    const hit = (place) =>
      step.cells ? cells.includes(place.row + ',' + place.col) : step.codes.includes('모두') || step.codes.includes(place.code);
    const count = step.perInvestigator ? table.order.length : step.count;
    table.places.filter(hit).forEach((place) => (place.marks = (place.marks || 0) + count));
  }

  /* 주요사건 파멸: 적힌 수만큼(「+인원」이면 조사자 수만큼) 얹는다. */
  function stepAgendaDoom(table, step) {
    if (table.order.length >= (step.least || 0)) {
      doomToAgenda(table, step.perInvestigator ? table.order.length : step.by);
    }
  }

  /* 세팅 동작 표: 구문의 동작 이름 → 실행 함수. */
  const SETUP_STEPS = {
    flood: stepFlood,
    mark: stepMark,
    pileTop: stepPileTop,
    boardToPile: stepBoardToPile,
    seatDecksToPile: stepSeatDecksToPile,
    pileHalves: stepPileHalves,
    deckToAside: (table) => table.aside.push(...table.enc.deck.splice(0)),
    pileTake: stepPileTake,
    pilePlaceBy: stepPilePlaceBy,
    deckBottom: stepDeckBottom,
    clearBoard: stepClearBoard,
    purge: stepPurge,
    addSets: stepAddSets,
    seatCluesClear: (table) => seatList(table).forEach((seat) => (seat.clues = 0)),
    resolution: (table, step) => {
      table.resolution = '결말 ' + step.at;
      log(table, '결말 ' + step.at + '(으)로 가요 — 「시나리오 끝내기」에 미리 골라 두었어요.');
    },
    seatsTo: stepSeatsTo,
    spendClues: stepSpendClues,
    spendCluesAt: stepSpendCluesAt,
    pileNear: stepPileNear,
    asideIntoDeck: stepAsideIntoDeck,
    bagAtLeast: stepBagAtLeast,
    campaignBag: stepCampaignBag,
    agendaTrack: stepAgendaTrack,
    bagShift: stepBagShift,
    pileSpread: stepPileSpread,
    deckToPile: (table, step) => pileOf(table, step.name).push(...table.enc.deck.splice(0, step.count)),
    addAside: (table, step) => table.aside.push(...step.codes),
    dropThread: stepDropThread,
    agendaDoom: stepAgendaDoom,
    counterBy: stepCounterBy,
    pileDraw: stepPileDraw,
    pileIntoDeck: stepPileIntoDeck,
    removePlaces: stepRemovePlaces,
    discardEnemiesAt: stepDiscardEnemiesAt,
    revealPlaces: stepRevealPlaces,
    placeDoom: stepPlaceDoom,
    setAside: stepSetAside,
    reshuffle: (table) => shuffleEncounter(table, true),
    advanceThread: (table, step) => advance(table, step.thread),
    place: stepPlace,
    dropPlaces: stepDropPlaces,
    under: stepUnder,
    spread: stepSpread,
    agenda: stepAgenda,
    dropAside: stepDropAside,
    startEnemies: stepStartEnemies,
    leadThreat: stepLeadThreat,
    notice: stepNotice,
    pileEither: stepPileEither,
    pileMove: stepPileMove,
    pileShuffle: (table, step) => shufflePile(table, step.name),
    pickUp: stepPickUp,
    scatter: stepScatter,
    keepThread: stepKeepThread,
    threadAside: stepThreadAside,
    counter: stepCounter,
    pile: stepPile,
    pileBottom: stepPileBottom,
    pilePlace: stepPilePlace,
    pileDrop: stepPileDrop,
    intoDeck: stepIntoDeck,
    seatClues: stepSeatClues,
    toVictory: stepToVictory,
    pickThread: stepPickThread,
    pilesRandomNear: stepPilesRandomNear,
    foeTo: stepFoeTo,
    bagAdd: stepBagAdd,
    markTrait: stepMarkTrait,
    pileLinked: stepPileLinked,
    asideSetIntoDeck: stepAsideSetIntoDeck,
    digEnemy: stepDigEnemy,
    placeLinked: stepPlaceLinked,
    pileAdd: stepPileAdd,
    pileSpawn: stepPileSpawn,
    weakness: stepWeakness,
    discardAllEnemies: stepDiscardAllEnemies,
    swarmAdd: stepSwarmAdd,
    revealAll: (table) => table.places.filter((place) => !place.revealed).forEach((place) => toggleReveal(table, place)),
    keyPut: stepKeyPut,
    collectionSpawn: stepCollectionSpawn,
    vehiclePut: stepVehiclePut,
    alarmOn: (table) => {
      table.alarmOn = true;
    },
  };

  /* ── 탑승물(12-17 08:54 망령 「탈 것은 배라던가 비슷한 계통이 꽤 있어서」) ──
     table.vehicles = [{ uid, code, at(장소 uid), riders[자리 id], driver, movedRound }]. 탄 조사자는 탑승물의 장소에 있고 스스로 움직이지 못한다(moveSeat 가 막는다),
     탑승물이 이어진 장소로 옮기면 탄 사람도 같이 들어간다(들어온 뒤 효과 그대로). 타고 내리기는 조사자마다 라운드에 한 번(seat.vehicleRound). 첫 탑승자가 운전자. */
  function vehicleOf(table, seat) {
    return (table.vehicles || []).find((vehicle) => vehicle.riders.includes(seat.id));
  }

  function vehicleByUid(table, uid) {
    return (table.vehicles || []).find((vehicle) => vehicle.uid === uid);
  }

  function putVehicle(table, code, placeUid) {
    const made = { uid: nextUid(table), code, at: placeUid, riders: [], driver: '', movedRound: 0 };
    table.vehicles = (table.vehicles || []).concat(made);
    return made;
  }

  /* 맞는 장소가 여럿이면 가장 앞(오른쪽 — 고속 추격전의 「맨 앞 도로」). */
  function stepVehiclePut(table, step) {
    const place = placesWith(table, step.places).sort((left, right) => right.col - left.col)[0];
    if (!place) {
      log(table, '알림 — 탑승물 「' + nameOf(step.code) + '」을(를) 놓을 장소가 판에 없어요. 「옮기기 → 판에 탑승물로」로 놓아 주세요.');
      return;
    }
    takeAside(table, step.code);
    const made = putVehicle(table, step.code, place.uid);
    if (step.boardAll) {
      seatList(table).forEach((seat) => {
        seat.at = place.uid;
        made.riders.push(seat.id);
      });
      made.driver = made.riders[0] || '';
    }
  }

  function vehicleRule(vehicle) {
    return MKH.auto.vehicle(vehicle.code) || { limit: 0, move: null, flip: false, locked: false, dry: false };
  }

  /* 타기 · 내리기: 같은 장소 · 달리는 동안 잠김 · 자리 수 · 라운드에 한 번. 안 되면 까닭을 기록에. */
  function boardVehicle(table, seat, uid) {
    const vehicle = vehicleByUid(table, uid);
    const rule = vehicle && vehicleRule(vehicle);
    const why = !vehicle
      ? '탑승물이 없어요'
      : vehicleOf(table, seat)
        ? '이미 다른 탑승물에 타 있어요'
        : seat.at !== vehicle.at
          ? '탑승물과 같은 장소에 있어야 해요'
          : table.enemies.some((enemy) => enemy.engaged === seat.id && MKH.auto.noBoardEngaged(enemy.code))
            ? '교전 중인 적 때문에 탑승물에 탈 수 없어요'
            : ruleBan(table, seat, '탑승')
              ? '「' + nameOf(ruleBan(table, seat, '탑승').code) + '」 때문에 탑승물에 탈 수 없어요'
              : rule.locked
                ? '달리는 중이라 타고 내릴 수 없어요'
                : rule.limit && vehicle.riders.length >= rule.limit
                  ? '자리가 다 찼어요(최대 ' + rule.limit + '명)'
                  : seat.vehicleRound === table.round
                    ? '이번 라운드에 이미 타고 내렸어요'
                    : '';
    if (why) {
      log(table, '알림 — ' + seat.name + ': ' + why + '.');
      return;
    }
    vehicle.riders.push(seat.id);
    vehicle.driver = vehicle.driver || seat.id;
    seat.vehicleRound = table.round;
    if (seat.air && (airRuleNow(table) || {}).vehicle) {
      seat.air.breathed = true;
    }
    log(table, seat.name + ': 「' + nameOf(vehicle.code) + '」에 탔어요' + (vehicle.driver === seat.id ? '(운전자)' : '') + '.');
  }

  function leaveVehicle(table, seat, uid) {
    const vehicle = vehicleByUid(table, uid);
    if (!vehicle || !vehicle.riders.includes(seat.id)) {
      return;
    }
    if (vehicleRule(vehicle).locked) {
      log(table, '알림 — 「' + nameOf(vehicle.code) + '」은(는) 달리는 중이라 내릴 수 없어요.');
      return;
    }
    if (seat.vehicleRound === table.round) {
      log(table, '알림 — ' + seat.name + ': 이번 라운드에 이미 타고 내렸어요.');
      return;
    }
    dropRider(vehicle, seat.id);
    seat.vehicleRound = table.round;
    log(table, seat.name + ': 「' + nameOf(vehicle.code) + '」에서 내렸어요.');
  }

  /* 카드 효과로 내릴 때(밀항자 · 끌려 들어가다 · 쓰러짐)도 같은 길 — 운전자가 내리면 남은 사람 중 첫째가 운전자. */
  function dropRider(vehicle, seatId) {
    vehicle.riders = vehicle.riders.filter((id) => id !== seatId);
    vehicle.driver = vehicle.driver === seatId ? vehicle.riders[0] || '' : vehicle.driver;
  }

  /* 카드 효과로 내리기: 라운드 제한 없이 내리고, 이번 라운드에 다시 타지 못하게(seat.vehicleRound). */
  function forceLeave(table, seat, vehicle) {
    dropRider(vehicle, seat.id);
    seat.vehicleRound = table.round;
    log(table, seat.name + ': 「' + nameOf(vehicle.code) + '」에서 내렸어요(카드 효과 — 이번 라운드 다시 못 탐).');
  }

  function setDriver(table, uid, seatId) {
    const vehicle = vehicleByUid(table, uid);
    if (vehicle && vehicle.riders.includes(seatId)) {
      vehicle.driver = seatId;
      log(table, '「' + nameOf(vehicle.code) + '」 운전자: ' + table.seats[seatId].name + '.');
    }
  }

  /* 탑승물이 갈 수 있는 곳: 이어진 장소 중 적힌 특성(Road · Ocean)인 곳. */
  function vehicleTargets(table, vehicle) {
    const here = placeOf(table, vehicle.at);
    const rule = vehicleRule(vehicle);
    const trait = rule.move && rule.move.trait;
    return here ? neighbors(table, here).filter((place) => !trait || hasTraitCode(place.code, trait)) : [];
  }

  /* [행동] 탑승물 옮기기(by = 누른 조사자): 운전자만 · 라운드에 한 번 · 먼저 조우 카드(달리는 차). 손으로 옮길 때(byHand)는 조건 없이 옮기기만. */
  function moveVehicle(table, seat, uid, placeUid, byHand) {
    const vehicle = vehicleByUid(table, uid);
    const place = placeOf(table, placeUid);
    if (!vehicle || !place) {
      return;
    }
    if (!byHand && vehicleStuck(table, vehicle)) {
      log(table, '알림 — 「' + nameOf(vehicle.code) + '」은(는) 아직 이 장소를 떠날 수 없어요.');
      return;
    }
    const move = vehicleRule(vehicle).move;
    if (!byHand) {
      const why = !move
        ? '이 탑승물은 스스로 옮기는 능력이 없어요'
        : move.driver && vehicle.driver !== seat.id
          ? '운전자만 옮길 수 있어요'
          : move.oncePerRound && vehicle.movedRound === table.round
            ? '이번 라운드에 이미 옮겼어요'
            : !vehicleTargets(table, vehicle).includes(place)
              ? '그 장소로는 갈 수 없어요(이어진 ' + (move.trait ? MKH.data.traitName(move.trait) || move.trait : '') + ' 장소만)'
              : '';
      if (why) {
        log(table, '알림 — ' + why + '.');
        return;
      }
      spendAction(seat, true);
      vehicle.movedRound = table.round;
      if (move.drawFirst) {
        drawEncounter(table, seat, true);
      }
    }
    vehicleToll(table, vehicle, placeOf(table, vehicle.at));
    vehicle.at = place.uid;
    log(table, '「' + nameOf(vehicle.code) + '」이(가) 「' + nameOf(place.code) + '」(으)로 갔어요.');
    vehicle.riders.forEach((id) => moveSeat(table, table.seats[id], place.uid, false, true));
  }

  /* 12-17 09:10 「탑승물 떠날 때」(고속 추격전 도로 10장): 그 장소의 조사자들이 탄 사람마다 n 단서를 모아 낸다(많이 가진 사람부터 — 강제라 저절로).
     모자라면 카드대로 — 피해 · 공포는 탄 사람에게 나눌 양을 알리고, 판정(절벽 도로)은 판정할 수(X)를 알리고, 세팅 일(호젓한 도로 — 탑승물 적 찾기)은 한다.
     탑승물마다 게임에 한 번(place.tolled). */
  function vehicleToll(table, vehicle, from) {
    const rule = from && MKH.auto.vehicleToll(from.code);
    if (!rule || !vehicle.riders.length || (from.tolled || []).includes(vehicle.uid) || !autoOn(table)) {
      return;
    }
    from.tolled = (from.tolled || []).concat(vehicle.uid);
    const need = rule.per * vehicle.riders.length;
    const paid = groupPay(table, from.uid, need);
    const short = need - paid;
    autoLog(table, '「' + nameOf(from.code) + '」 — 탑승물이 떠나며 단서 ' + paid + ' / ' + need + '을(를) 냈어요.');
    if (!short) {
      return;
    }
    if (rule.take) {
      log(
        table,
        '알림 — 모자란 단서 ' +
          short +
          ': 탄 사람이 ' +
          TAKE_WORDS[rule.take] +
          ' ' +
          short * rule.amount +
          '을(를) 나눠 받아요(한 단서에 ' +
          rule.amount +
          '씩).',
      );
    } else if (rule.test) {
      log(
        table,
        '알림 — 모자란 단서 ' + short + ': 운전자가 의지 또는 민첩 (' + short + ') 판정 — 실패하면 탑승물을 게임에서 빼고 탄 사람마다 피해 10.',
      );
    } else {
      const steps = MKH.auto.sceneSteps(rule.does).filter((step) => step.kind === 'step');
      steps.forEach((step) => SETUP_STEPS[step.op](table, step));
      autoSteps(table, '「' + nameOf(from.code) + '」 — 단서가 모자라', steps);
    }
  }

  /* 그 장소의 조사자들이 함께 단서를 낸다(많이 가진 사람부터). 낸 만큼을 돌려준다. */
  function groupPay(table, placeUid, need) {
    let paid = 0;
    standingSeats(table)
      .filter((seat) => seat.at === placeUid && !ruleBan(table, seat, '단서 쓰기'))
      .sort((left, right) => right.clues - left.clues)
      .forEach((seat) => {
        const give = Math.min(seat.clues, need - paid);
        seat.clues -= give;
        paid += give;
      });
    return paid;
  }

  /* 12-17 09:10 로켓선: 그 장소의 조사자들이 인원마다 n 단서를 모아 내고 그 특성 장소(판 위에서 고름)로, 토큰 하나를 공개해 기호면 모두 내리고, 카드를 뒤집어(b — 적) 그 장소에 둔다. */
  const LAUNCH_SYMBOLS = ['skull', 'cultist', 'tablet', 'elder_thing'];

  function launchVehicle(table, seat, uid, placeUid) {
    const vehicle = vehicleByUid(table, uid);
    const rule = vehicle && MKH.auto.vehicleLaunch(vehicle.code);
    const place = placeOf(table, placeUid);
    if (!rule || !place) {
      return;
    }
    const need = rule.per * table.order.length;
    const pool = standingSeats(table)
      .filter((other) => other.at === vehicle.at)
      .reduce((sum, other) => sum + other.clues, 0);
    if (pool < need) {
      log(table, '알림 — 발사에 단서 ' + need + '이(가) 필요해요(같은 장소의 조사자들이 모아서).');
      return;
    }
    groupPay(table, vehicle.at, need);
    vehicle.at = place.uid;
    vehicle.riders.forEach((id) => moveSeat(table, table.seats[id], place.uid, false, true));
    const token = table.bag.length ? table.bag[Math.floor(Math.random() * table.bag.length)] : '';
    log(
      table,
      '「' +
        nameOf(vehicle.code) +
        '」 발사! 단서 ' +
        need +
        ' — 「' +
        nameOf(place.code) +
        '」(으)로. 토큰: ' +
        (MKH.text.ICONS[token] || token || '없음') +
        '.',
    );
    if (LAUNCH_SYMBOLS.includes(token)) {
      vehicle.riders = [];
      vehicle.driver = '';
      log(table, '기호 토큰 — 모두 로켓선에서 내렸어요.');
    }
    const back = vehicle.code + 'b';
    if (MKH.data.card(back)) {
      table.vehicles = table.vehicles.filter((item) => item !== vehicle);
      table.enemies.push({ uid: nextUid(table), code: back, damage: 0, exhausted: false, at: place.uid, engaged: '' });
      log(table, '로켓선을 뒤집었어요 — 「' + nameOf(back) + '」.');
    }
  }

  function launchTargets(table, vehicle) {
    const rule = MKH.auto.vehicleLaunch(vehicle.code);
    return rule ? table.places.filter((place) => place.uid !== vehicle.at && hasTraitCode(place.code, rule.trait)) : [];
  }

  /* 12-17 09:10 광차: 바라보는 쪽(vehicle.facing — 위 · 아래 · 왼쪽 · 오른쪽) 바로 옆 칸의 장소로 한 칸. 그 칸에 장소가 없으면 레일을 벗어나는 것 — 탁자는 옮기지 않고 알린다. */
  const FACING_STEPS = { 위: [-1, 0], 아래: [1, 0], 왼쪽: [0, -1], 오른쪽: [0, 1] };
  const DEFAULT_FACING = '오른쪽';

  function stepMineCart(table, uid, again) {
    const vehicle = vehicleByUid(table, uid);
    const here = vehicle && placeOf(table, vehicle.at);
    const facing = (vehicle && vehicle.facing) || DEFAULT_FACING;
    if (!here) {
      return;
    }
    const [rowStep, colStep] = FACING_STEPS[facing];
    const next = table.places.find((place) => place.row === here.row + rowStep && place.col === here.col + colStep);
    if (!next) {
      log(
        table,
        '알림 — 광차가 바라보는 쪽(' + facing + ')에 장소가 없어요 — 레일을 벗어나요. 카드대로(모든 조사자 쓰러짐 · 육체적 외상 1) 해 주세요.',
      );
      return;
    }
    vehicle.at = next.uid;
    log(table, '광차가 「' + nameOf(next.code) + '」(으)로 한 칸 갔어요(' + facing + ').');
    vehicle.riders.forEach((id) => moveSeat(table, table.seats[id], next.uid, false, true));
    if (hasTraitCode(next.code, 'Rail') && /회전/.test(nameOf(next.code))) {
      log(table, '알림 — 회전 선로예요. 광차가 바라보는 쪽을 탑승물 창에서 맞춰 주세요.');
    }
    /* 12-20 비틀린 선로 「광차가 들어온 뒤 한 번 더 움직인다」: 한 번만 더(이어서 같은 장소가 와도 더 가지 않는다). */
    if (!again && MKH.auto.mineCartAgain(next.code)) {
      autoLog(table, '「' + nameOf(next.code) + '」 — 광차가 한 번 더 움직여요.');
      stepMineCart(table, uid, true);
    }
  }

  function setFacing(table, uid, facing) {
    const vehicle = vehicleByUid(table, uid);
    if (vehicle && FACING_STEPS[facing]) {
      vehicle.facing = facing;
      log(table, '「' + nameOf(vehicle.code) + '」 — 바라보는 쪽: ' + facing + '.');
    }
  }

  function mineCartsMove(table) {
    if (!autoOn(table)) {
      return;
    }
    (table.vehicles || [])
      .filter((vehicle) => MKH.auto.mineCart(vehicle.code))
      .forEach((vehicle) => {
        autoLog(table, '광차 — 적 단계 끝에 한 번 움직여요.');
        stepMineCart(table, vehicle.uid);
      });
  }

  /* 12-17 09:10 「교전하면」 강제(심해인 추적자 — 탑승물이면 내리기, 아니면 자원 2): 이번 조작으로 새로 교전한 적마다. */
  function engagedForced(before, after) {
    if (!autoOn(after)) {
      return;
    }
    const was = new Map(((before && before.enemies) || []).map((enemy) => [enemy.uid, enemy.engaged]));
    after.enemies
      .filter((enemy) => enemy.engaged && after.seats[enemy.engaged] && was.get(enemy.uid) !== enemy.engaged)
      .forEach((enemy) => runForced(after, after.seats[enemy.engaged], { code: enemy.code, uid: enemy.uid }, '교전하면'));
  }

  /* 시동 켜고 끄기: 운전자가 a ↔ b 면을 뒤집는다(달림 · 멈춤). */
  function flipVehicle(table, seat, uid) {
    const vehicle = vehicleByUid(table, uid);
    const twin = vehicle && vehicle.code.replace(/[ab]$/, (side) => (side === 'a' ? 'b' : 'a'));
    if (!vehicle || twin === vehicle.code || !MKH.data.card(twin)) {
      return;
    }
    if (vehicle.driver && vehicle.driver !== seat.id) {
      log(table, '알림 — 시동은 운전자만 켜고 꺼요.');
      return;
    }
    spendAction(seat, true);
    vehicle.code = twin;
    log(table, '「' + nameOf(twin) + '」 — ' + (vehicleRule(vehicle).locked ? '시동을 켰어요(달림).' : '시동을 껐어요(멈춤).'));
  }

  function removeVehicle(table, uid) {
    const vehicle = vehicleByUid(table, uid);
    if (vehicle) {
      table.vehicles = table.vehicles.filter((item) => item !== vehicle);
      log(table, '탑승물 「' + nameOf(vehicle.code) + '」을(를) 판에서 치웠어요(탄 사람은 그 장소에 남아요).');
    }
  }

  /* 보유에서 꺼낸 적을 그 장소에(「대표」 = 대표 조사자 자리). 장소가 판에 없으면 알린다. */
  function stepCollectionSpawn(table, step) {
    const lead = table.seats[table.order[0]];
    const place = step.places.includes('대표') ? lead && placeOf(table, lead.at) : placesWith(table, step.places)[0];
    if (!place) {
      log(table, '알림 — 「' + nameOf(step.code) + '」을(를) 놓을 장소가 판에 없어요. 손으로 놓아 주세요(「보유 카드에서 찾아 들이기」).');
      return;
    }
    const enemy = { uid: nextUid(table), code: step.code, damage: 0, exhausted: false, at: place.uid, engaged: '' };
    table.enemies.push(enemy);
    log(table, '「' + nameOf(step.code) + '」을(를) 보유에서 꺼내 「' + nameOf(place.code) + '」에 출현시켰어요.');
    engageIfAlone(table, enemy, null);
  }

  /* 12-17 08:19 (인스머스 열쇠): 장소에 열쇠를 놓는다(place.keys — 색 이름이나 「숨김」). 장소가 판에 없으면 알린다. */
  /* 12-22 등대 · 성난 군중: 그 번호가 판의 적이면 적 위에(enemy.keys). */
  function stepKeyPut(table, step) {
    const enemy = table.enemies.find((item) => item.code === step.code);
    if (enemy) {
      enemy.keys = (enemy.keys || []).concat(step.key);
      autoLog(table, '「' + nameOf(enemy.code) + '」 위에 열쇠(' + step.key + ')를 놓았어요.');
      return;
    }
    const place = table.places.find((item) => standsFor(table, item, step.code));
    if (!place) {
      log(table, '알림 — 열쇠(' + step.key + ')를 놓을 「' + nameOf(step.code) + '」이(가) 판에 없어요. 손으로 놓아 주세요.');
      return;
    }
    place.keys = (place.keys || []).concat(step.key);
  }

  /* 열쇠 옮기기: 장소 → 조사자(가져가기), 조사자 → 그 조사자의 장소(내려놓기). 「숨김」 열쇠는 가져가며 색을 적을 수 있다. */
  function takeKey(table, seat, placeUid, index) {
    const place = placeOf(table, placeUid);
    const key = place && (place.keys || [])[index];
    if (!key) {
      return;
    }
    place.keys = place.keys.filter((_, at) => at !== index);
    seat.keys = (seat.keys || []).concat(key);
    log(table, seat.name + ': 「' + nameOf(place.code) + '」의 열쇠(' + key + ')를 가져갔어요.');
  }

  function dropKey(table, seat, index) {
    const key = (seat.keys || [])[index];
    const place = placeOf(table, seat.at);
    if (!key || !place) {
      return;
    }
    seat.keys = seat.keys.filter((_, at) => at !== index);
    place.keys = (place.keys || []).concat(key);
    log(table, seat.name + ': 열쇠(' + key + ')를 「' + nameOf(place.code) + '」에 내려놓았어요.');
  }

  /* 12-17 08:47 (제단 위의 피): 장소에 단서가 없으면 그 밑의 조우 카드를 이 조사자가 뽑는다 — 조우 덱 맨 위에 얹고 뽑기와 같은 길(적 출현 · 폭로 · 급증).
     12-23 01:13 망령 「라운드 당 1번 그룹 한정 … 지멋대로 룰을 추가했어요 … 각 장소별로 게임당 1번」: 한도는 카드 글대로 장소마다 게임에 한 번(place.underDrawn).
     막히면 까닭을 기록에. */
  function drawUnder(table, seat, place) {
    if (!place || !(place.under || []).length) {
      return;
    }
    if (place.clues > 0) {
      log(table, '알림 — 「' + nameOf(place.code) + '」에 단서가 남아 있어 밑의 카드를 뽑을 수 없어요.');
      return;
    }
    if (place.underDrawn) {
      log(table, '알림 — 「' + nameOf(place.code) + '」 밑의 카드는 이미 뽑았어요(이 장소에서 게임에 한 번).');
      return;
    }
    place.underDrawn = true;
    table.enc.deck.unshift(place.under.shift());
    log(table, seat.name + ': 「' + nameOf(place.code) + '」 밑의 조우 카드를 뽑아요.');
    drawEncounter(table, seat, true);
  }

  /* 장소 밑에 둔 카드를 꺼낸다: 따로 둔 카드로 보내고 무엇인지 알린다. */
  function revealUnder(table, place) {
    (place.under || []).forEach((code) => {
      table.aside.push(code);
      log(table, '「' + nameOf(place.code) + '」 밑의 카드: 「' + nameOf(code) + '」 — 따로 둔 카드로 꺼냈어요.');
    });
    place.under = [];
  }

  /* 적을 연결된 장소 중 하나로 무작위 이동(「요그 소토스의 자손」 같은 것). 연결을 모르면 판의 다른 장소 중에서. */
  /* 12-10 엑셀시어 2인 시험: 적을 「다른 장소로」 옮겨도 다른 장소의 조사자와 교전한 채 남았다 — 교전 상대가 그 장소에 없으면 교전을 풀고,
     옮긴 장소에 조사자가 하나뿐이면 교전한다(engageIfAlone — 냉담 · 거대 · 자동 처리 꺼짐이면 하지 않음). */
  function moveEnemyTo(table, enemy, placeUid) {
    enemy.at = placeUid;
    const engaged = table.seats[enemy.engaged];
    if (engaged && engaged.at !== placeUid) {
      enemy.engaged = '';
    }
    const place = placeOf(table, placeUid);
    log(table, '「' + nameOf(enemy.code) + '」을(를) ' + (place ? '「' + nameOf(place.code) + '」(으)로' : '판 밖으로') + ' 옮겼어요.');
    engageIfAlone(table, enemy, null);
  }

  function moveEnemyRandom(table, enemy) {
    const here = placeOf(table, enemy.at);
    const links = (here && MKH.data.locationLinks(here.code)) || [];
    const icons = links.flatMap((link) => link.connections);
    const others = table.places.filter((place) => place !== here);
    const linked = others.filter((place) => (MKH.data.locationLinks(place.code) || []).some((link) => icons.includes(link.icon)));
    const target = shuffle(linked.length ? linked : others)[0];
    if (target) {
      enemy.at = target.uid;
      log(table, '「' + nameOf(enemy.code) + '」이(가) 무작위로 「' + nameOf(target.code) + '」(으)로 이동했어요.');
    }
  }

  /* 탁자를 편다. scene = MKH.data.sceneOf(참조 카드) — 조우 덱 구성 · 주요사건 · 주요목적 · 처음 놓이는 장소 · 따로 둔 카드. */
  function setup({ id, name, reference, scene, steps, buttons, sheets, run, difficulty, manualBag, returned, carry }) {
    const table = {
      name,
      scen: id,
      ref: reference.code,
      difficulty,
      round: 1,
      phase: 1,
      seq: 0,
      bag: bagOf(run, difficulty, reference.code, id, manualBag),
      campaignUsed: MKH.campaign.usedLimits(run, id),
      campaignBag: {},
      drawn: [],
      agenda: { codes: threadCodes(scene, 'agenda'), at: 0, doom: 0 },
      act: { codes: threadCodes(scene, 'act'), at: 0 },
      enc: { deck: shuffle(encounterCodes(scene)), discard: [], shown: '' },
      aside: asideCodes(scene),
      victory: [],
      places: [],
      enemies: [],
      seats: {},
      order: [],
      active: '',
      log: [],
    };
    table.places = startPlaces(table, scene);
    sheets.forEach((sheet) => addSeat(table, sheet));
    if (carry) {
      takePrelude(table, carry);
    }
    table.noted = MKH.campaign.bookHere(run, reference.code);
    table.told = Object.assign({ alarms: MKH.campaign.alarmsLeft(run, reference.code) }, MKH.campaign.toldHere(run, reference.code));
    bindKeys(table);
    /* 12-23 상태 보고서로 섞는 동지회는 조우 덱이 다 짜인 뒤(「조우 덱 세트」 줄이 덱을 새로 짠다). */
    const late = steps.filter((step) => step.op === 'ifMarked');
    steps.filter((step) => !late.includes(step)).forEach((step) => bookedStep(table, step));
    late.forEach((step) => bookedStep(table, step));
    /* 준비에서 놓은 적도 「판에 들어왔다」 — 들어오며 얹는 파멸 · 단서 · 열쇠 · 무리(한밤의 가면의 사교도가 파멸 없이 서 있었다). */
    enemiesEntered(null, table);
    delete table.noted;
    delete table.told;
    settleBoard(table);
    startAtOnlyPlace(table);
    tellUnplaced(table);
    if (buttons && buttons.length) {
      table.helpers = buttons;
    }
    if (returned) {
      table.returned = true;
    }
    log(table, '「' + table.name + '」 탁자를 폈어요. 조우 덱 ' + table.enc.deck.length + '장.');
    return table;
  }

  /* 12-09 망령 「시나리오 진행 중 단추」: 탁자에 적어 둔 진행 단추(table.helpers)를 누른다. 하는 일은 세팅 동작과 같은 표로 실행한다.
     모르는 꼴이 하나라도 있으면 아무 일도 하지 않고 알린다. 「(한 번)」 단추는 누르면 꺼진다. */
  function pressSceneButton(table, index) {
    const helper = table.helpers[index];
    const steps = MKH.auto.sceneSteps(helper.does);
    const unknown = steps.filter((step) => step.kind !== 'step');
    if (helper.done || unknown.length) {
      log(table, '시나리오 단추 「' + helper.label + '」 — ' + (helper.done ? '이미 눌렀어요.' : '모르는 구문이에요: ' + unknown[0].line));
      return;
    }
    log(table, '시나리오 단추 — ' + helper.label + '.');
    /* 단계가 false 를 돌려주면(단서가 모자라는 등) 거기서 멈추고 「한 번」 단추도 끄지 않는다. */
    const finished = steps.filter((step) => stepApplies(table, step)).every((step) => SETUP_STEPS[step.op](table, step) !== false);
    settleBoard(table);
    helper.done = helper.once && finished;
  }

  /* 조사자를 탁자에 앉힌다(이미 있으면 덱 · 손을 새로 편다). */
  function addSeat(table, sheet) {
    table.seats[sheet.id] = newSeat(table, sheet);
    if (!table.order.includes(sheet.id)) {
      table.order.push(sheet.id);
    }
    table.active = table.active || sheet.id;
    log(table, table.seats[sheet.id].name + ': 자리에 앉았어요(손 ' + OPENING_HAND + '장 · 자원 ' + START_RESOURCES + ').');
    setBondedAside(table, sheet);
  }

  /* 12-17 02:00 결속: 덱 · 조사자 카드에 묶인 결속 카드(신성한 거울 → 위로의 선율 3장 …)를 따로 둔 카드에 놓는다(이미 있는 장수만큼은 더 놓지 않는다).
     부르는 카드가 시키면 따로 둔 카드에서 그 조사자에게 준다(따로 둔 카드 창의 「…에게 주기」). */
  function setBondedAside(table, sheet) {
    const bonded = MKH.data.bondedFor(Object.keys(sheet.deck || {}).concat(sheet.investigator || []));
    const fresh = bonded.filter(
      (code, index) => bonded.slice(0, index).filter((item) => item === code).length >= table.aside.filter((item) => item === code).length,
    );
    if (fresh.length) {
      table.aside.push(...fresh);
      log(table, '결속 카드 ' + fresh.length + '장을 따로 둔 카드에 놓았어요: ' + Array.from(new Set(fresh.map(nameOf))).join(', ') + '.');
    }
  }

  function removeSeat(table, seatId) {
    const seat = table.seats[seatId];
    table.enemies.filter((enemy) => enemy.engaged === seatId).forEach((enemy) => (enemy.engaged = ''));
    /* 12-14 (전부 검토 — 눌러 보기): 판정 중인 조사자를 내리면 판정 띠가 없는 자리를 읽다 탁자가 멈췄다 — 그 판정을 거두고(토큰은 주머니로),
       그 조사자의 카드에 봉인해 둔 토큰도 주머니로 돌린다. */
    if (table.test && table.test.seat === seatId) {
      returnTokens(table);
      returnAssists(table);
      delete table.test;
    }
    if (table.test && table.test.assist) {
      table.test.assist = table.test.assist.filter((item) => item.seat !== seatId);
    }
    seat.play.concat(seat.threat).forEach((item) => table.bag.push(...(item.sealed || [])));
    delete table.seats[seatId];
    table.order = table.order.filter((id) => id !== seatId);
    table.active = table.active === seatId ? table.order[0] || '' : table.active;
    log(table, seat.name + ': 탁자에서 내려왔어요.');
  }

  /* 행동으로 한 일이면 남은 행동을 하나 줄인다(남은 것이 없으면 그대로 — 막지는 않는다). */
  function spendAction(seat, asAction) {
    if (asAction && seat.actions > 0) {
      seat.actions -= 1;
    }
  }

  /* 행동으로 자원 1개. */
  function gainResource(table, seat) {
    if (actBanned(table, seat, '자원') || ruleBarred(table, seat, '자원 얻기', '자원을 얻지 못해요')) {
      return;
    }
    spendAction(seat, true);
    payExtra(table, seat, '자원');
    seat.resources += 1;
    log(table, seat.name + ': 자원 1개를 얻었어요(행동 1).');
  }

  /* 덱이 비면 버린 더미를 섞어 덱으로 만들고 공포 1(규칙). asAction 이면 행동 1. */
  function drawCard(table, seat, asAction) {
    if (deckLock(seat)) {
      log(table, '알림 — ' + seat.name + ': 덱 맨 위의 「' + nameOf(deckLock(seat)) + '」 때문에 카드를 뽑지 못해요.');
      return;
    }
    if ((asAction && actBanned(table, seat, '뽑기')) || ruleBarred(table, seat, '카드 뽑기', '카드를 뽑지 못해요')) {
      return;
    }
    spendAction(seat, asAction);
    if (asAction) {
      payExtra(table, seat, '뽑기');
    }
    if (!seat.deck.length && seat.discard.length) {
      seat.deck = shuffle(seat.discard.splice(0));
      seat.horror += 1;
      /* 12-10 09:06 망령 「덱 다 뽑았을 때의 처리는 자동화 되있니」: 규칙대로 대신 한 일이라 자동 처리 띠(되돌리기)에도 뜨게. */
      autoLog(table, seat.name + ': 덱이 비어 버린 더미를 섞어 새 덱으로 하고 공포 1을 받았어요.');
    }
    const code = seat.deck.shift();
    if (code) {
      seat.hand.push(code);
      moveLog(table, seat.name + ': 카드를 뽑았어요.', '', { seat });
      revealWeakness(table, seat, code);
      noteDrawn(table, seat, code);
      offerDrawn(table, seat, code);
      happen('카드 뽑음', { seat: seat.id, place: seat.at, codes: [code] });
    }
  }

  /* 12-09 23:45 망령 「더 공통 자동화」: 덱에서 뽑은 약점 재앙의 폭로(구문 「폭로: …」)를 바로 한다 — 위협 영역에 놓는 것은 놓고, 그 밖은 하고 나서 버린다.
     판정이 열려 있을 때 판정을 여는 폭로는 손에 둔 채 알린다(손으로). */
  /* 12-22 약점인 적(행동 대장 · 뒤따라 오는 존재 …)은 뽑아도 손에 남아 있기만 했다 — 조우 덱에서 뽑은 것처럼 출현 글대로 판에 놓고(없으면 뽑은 조사자와 교전) 주인을 적어 둔다.
     「비밀리에 손에」 적(다른 차원에서 온 감시자)은 손에 둔다. */
  /* 12-23 02:10 망령: 자동 처리가 꺼져 있거나 조사자가 아직 판에 서지 않았을 때도 손에 남기지 않는다 — 손에 있던 적 카드를 장소에 끌어 놓으면 부착 카드가 되어 버렸다. */
  function spawnWeakness(table, seat, code) {
    const secret = MKH.auto.reveal(code).some((effect) => effect.op === 'toHand');
    if (secret || !table.places.length) {
      log(
        table,
        '알림 — ' + seat.name + ': 약점 적 「' + nameOf(code) + '」을(를) 뽑았어요(손에 있어요).' + (secret ? ' 숨긴 채 카드대로 해 주세요.' : ''),
      );
      return;
    }
    seat.hand.splice(seat.hand.lastIndexOf(code), 1);
    autoLog(table, seat.name + ': 약점 적 「' + nameOf(code) + '」을(를) 뽑아 판에 놓았어요.');
    const enemy = ownFoe(table, seat, code);
    if (enemy.gone) {
      seat.discard.push(code);
      log(table, '알림 — 「' + nameOf(code) + '」이(가) 나올 곳이 없어 버렸어요.');
      return;
    }
    table.enemies.push(enemy);
  }

  /* 조사자의 카드인 적 하나를 세운다(판에 넣는 것은 부르는 쪽). 조사자가 판에 서지 않았으면 장소를 고르게 한다. */
  function ownFoe(table, seat, code) {
    const enemy = Object.assign(drawnEnemy(table, code, seat, false), { owner: seat.id });
    if (!enemy.gone && !enemy.at && !spawnAsked(table, enemy)) {
      enemy.engaged = '';
      askSpawn(table, enemy, table.places, seat.name + '이(가) 아직 판에 서지 않았어요');
    }
    return enemy;
  }

  function spawnAsked(table, enemy) {
    return (table.spawnAsk || []).some((ask) => ask.uid === enemy.uid);
  }

  function revealWeakness(table, seat, code) {
    const card = MKH.data.card(code) || {};
    if (card.type_code === 'enemy') {
      spawnWeakness(table, seat, code);
      return;
    }
    /* 12-22 딜레마(09106 …)는 약점이 아닌 사건이지만 뽑으면 바로 해야 한다 — 「폭로:」 줄이 있는 사건도. */
    const effects = (/^(treachery|asset)$/.test(card.type_code) && card.subtype_code) || card.type_code === 'event' ? MKH.auto.reveal(code) : [];
    if (!effects.length || !autoOn(table)) {
      /* 12-16 「조사자 약점 상당수가 폭로 효과 처리가 안 된 것 같습니다」: 읽지 못한 약점은 말없이 손에 남았다 — 무엇을 해야 하는지 알린다. */
      if (card.type_code === 'treachery' && card.subtype_code) {
        log(table, '알림 — ' + seat.name + ': 약점 「' + card.name + '」을(를) 뽑았어요(손에 있어요). 폭로 효과는 카드대로 손으로 처리해 주세요.');
      }
      return;
    }
    if (table.test && hasTestEffect(effects)) {
      log(table, '알림 — ' + seat.name + ': 약점 「' + card.name + '」을(를) 뽑았어요. 지금 판정을 끝낸 뒤 카드대로 처리해 주세요.');
      return;
    }
    const overLimit = card.type_code === 'event' && playLimit(table, seat, code);
    if (overLimit) {
      log(table, '알림 — ' + seat.name + ': 「' + card.name + '」을(를) 뽑았어요 — ' + overLimit + '. 처리하지 않고 손에 둬요.');
      return;
    }
    if (card.type_code === 'event') {
      notePlayed(table, seat, code);
    }
    autoLog(table, seat.name + ': ' + (card.type_code === 'event' ? '딜레마' : '약점') + ' 「' + card.name + '」 폭로.');
    tekeliAgain(table, seat, code, effects);
    runEffects(table, seat, { code, fromHand: true }, effects);
    if (seat.hand.includes(code)) {
      seat.hand.splice(seat.hand.lastIndexOf(code), 1);
      seat.discard.push(code);
    }
  }

  /* 손에서 낸다. 자산은 플레이 영역에 남고, 약점인 적 · 재앙은 위협 영역에, 그 밖은 버린 더미로 간다.
     pay = 낼 자원(할인 효과가 많아서 누르는 쪽이 「비용만큼」 · 「그대로」를 고른다). */
  /* 「신속」 카드는 내는 데 행동이 들지 않는다. */
  function isFast(card) {
    /* 12-17 금기로 신속이 빠진 카드(망원 관찰 — 그리무아르 1.2). */
    if ((MKH.data.tabooOf(card.code) || {}).fast === false) {
      return false;
    }
    return /(^|\n|>)\s*(신속|Fast)\./.test(String(card.text || ''));
  }

  function playCard(table, seat, handIndex, pay = 0, target = '') {
    if (playBarred(table, seat, seat.hand[handIndex])) {
      return;
    }
    const [code] = seat.hand.splice(handIndex, 1);
    notePlayed(table, seat, code);
    const free = nextCutFree(seat, code);
    if (nextCutFor(seat, code) || free) {
      useNextCut(table, seat, code);
    }
    markFirstCuts(table, seat, code);
    if (seat.costCut && seat.costCut.code === code) {
      delete seat.costCut;
      delete seat.sideTaken;
    }
    const card = MKH.data.card(code) || { name: code };
    seat.resources = Math.max(0, seat.resources - pay);
    spendAction(seat, !isFast(card) && !free);
    if (!isFast(card) && !free) {
      payExtra(table, seat, '내기');
    }
    if (card.type_code === 'asset') {
      putInPlay(table, seat, withCustomBonus(seat, playItem(table, code)));
    } else if (card.type_code === 'enemy' && table.places.length) {
      table.enemies.push(ownFoe(table, seat, code));
    } else if (card.type_code === 'enemy' || card.type_code === 'treachery') {
      seat.threat.push({ uid: nextUid(table), code, exhausted: false, tokens: 0 });
    } else if (MKH.data.exilesItself(code)) {
      /* 12-17 02:00 추방: 버린 더미가 아니라 게임에서 빼고(seat.exiled), 끝내기 창에 다시 살 카드로 보인다. */
      seat.exiled = (seat.exiled || []).concat(code);
      log(table, seat.name + ': 「' + card.name + '」을(를) 추방했어요 — 다음 시나리오 전에 경험치로 다시 사야 덱에 돌아와요.');
    } else {
      seat.discard.push(code);
    }
    if (card.type_code === 'event') {
      seat.lastEvent = code;
    }
    log(table, seat.name + ': 「' + card.name + '」을(를) 냈어요' + (pay ? '(자원 ' + pay + ').' : '.'));
    const effects = MKH.auto.onPlay(code);
    if (effects.length && autoOn(table)) {
      autoLog(table, seat.name + ': 「' + card.name + '」 — 낸 효과를 받았어요.');
      table.target = target;
      runEffects(table, seat, { code }, effects);
      delete table.target;
    }
    settleAfterPlay(table, seat, code);
    happen('카드 냄', { seat: seat.id, place: seat.at, codes: [code] });
  }

  function discardFromHand(table, seat, handIndex) {
    const [code] = seat.hand.splice(handIndex, 1);
    seat.discard.push(code);
    moveLog(table, seat.name + ': 손에서 「' + nameOf(code) + '」을(를) 버렸어요.', code, { seat });
  }

  function zoneItem(seat, zone, uid) {
    return seat[zone].find((item) => item.uid === uid);
  }

  /* 12-14 (테스트 플레이): 버린 카드가 가는 더미 — 조우 카드(직업 mythos)는 조우 버린 더미, 조사자의 카드(약점 포함)는 그 조사자의 버린 더미.
     위협 영역의 「공포에 얼어붙다」를 버리면 조사자의 버린 더미로 가던 것. */
  function discardPileOf(table, seat, code) {
    return (MKH.data.card(code) || {}).faction_code === 'mythos' ? table.enc.discard : seat.discard;
  }

  /* 12-22 남의 플레이 영역에 낸(건넨) 조사자 카드는 주인(item.home)이 있다 — 판을 떠나면 주인의 버린 더미 · 손 · 덱으로 간다. */
  function lendItem(item, from, to) {
    const home = item.home || from.id;
    if (home === to.id || (MKH.data.card(item.code) || {}).faction_code === 'mythos') {
      delete item.home;
    } else {
      item.home = home;
    }
    return item;
  }

  /* 플레이 영역 · 위협 영역의 카드를 버린 더미(toHand 면 손)로. */
  /* 12-15 15:54 망령 「영속 카드를 누르면 손에 들거나 버리거나 낼 수 있는 버그」: 영구(Permanent) 카드는 플레이 영역을 떠나지 않는다 —
     손으로 · 버리기 · 장소에 부착을 막고 까닭을 「탁자」 줄로 알린다(화면은 단추 · 끌기를 아예 안 단다 — table.js openZoneCard · view.js boardCardHtml). */
  function isPermanent(code) {
    return MKH.auto.has(code, 'permanent');
  }

  function refusePermanent(table, code) {
    noteLog(table, '「' + nameOf(code) + '」은(는) 영구 카드라 놓인 자리를 떠나지 않아요.');
  }

  function leaveZone(table, seat, zone, uid, toHand) {
    const index = seat[zone].findIndex((item) => item.uid === uid);
    if (index >= 0 && isPermanent(seat[zone][index].code)) {
      refusePermanent(table, seat[zone][index].code);
      return;
    }
    const [item] = seat[zone].splice(index, 1);
    const home = table.seats[item.home] || seat;
    table.bag.push(...(item.sealed || []));
    shedAttached(table, item);
    layCluesDown(table, seat, item);
    if (!toHand && soakFull(item) && MKH.auto.defeatShuffle(item.code) && !mixBarred(table, home, [item.code])) {
      home.deck.push(item.code);
      shuffle(home.deck);
      moveLog(table, seat.name + ': 쓰러진 「' + nameOf(item.code) + '」을(를) 덱에 섞었어요.', item.code, { seat });
      return;
    }
    (toHand ? home.hand : discardPileOf(table, home, item.code)).push(item.code);
    moveLog(table, home.name + ': 「' + nameOf(item.code) + '」을(를) ' + (toHand ? '손으로 되돌렸어요.' : '버렸어요.'), item.code, { seat });
  }

  /* ── 봉인(구문 「봉인: …」): 주머니의 토큰을 카드 위에 올려 둔다. 카드가 플레이 영역을 떠나면 주머니로 돌아간다. ── */
  function sealable(table, item) {
    const rule = MKH.auto.seal(item.code);
    const full = !rule || (rule.max && (item.sealed || []).length >= rule.max);
    const allowed = (token) => (rule.tokens ? rule.tokens.includes(token) : !rule.except.includes(token));
    return full ? [] : Array.from(new Set(sealSource(table, item).filter(allowed)));
  }

  /* 봉인할 토큰을 가져오는 곳: 보통은 주머니, 「봉인 출처: 뽑은 토큰」 카드는 방금 뽑은 토큰. */
  function sealSource(table, item) {
    return MKH.auto.sealsDrawn(item.code) ? table.drawn : table.bag;
  }

  function sealToken(table, seat, item, token) {
    const source = sealSource(table, item);
    if (!source.includes(token)) {
      return;
    }
    source.splice(source.indexOf(token), 1);
    item.sealed = (item.sealed || []).concat(token);
    log(table, seat.name + ': 「' + nameOf(item.code) + '」에 토큰을 봉인했어요.');
  }

  function releaseToken(table, seat, item, index) {
    const [token] = item.sealed.splice(index, 1);
    table.bag.push(token);
    log(table, seat.name + ': 「' + nameOf(item.code) + '」의 봉인을 풀어 토큰을 주머니에 넣었어요.');
  }

  /* 봉인한 토큰을 풀어 지금 판정의 토큰으로 쓴다(구문 「봉인 풀어 쓰기」). 판정 중이 아니면 주머니로 돌아간다. */
  function useSealed(table, seat, item, index) {
    const [token] = item.sealed.splice(index, 1);
    log(table, seat.name + ': 「' + nameOf(item.code) + '」의 봉인을 풀어 토큰을 ' + (table.test ? '판정에 썼어요.' : '주머니에 넣었어요.'));
    if (table.test) {
      resolveToken(table, token);
    } else {
      table.bag.push(token);
    }
    runEffects(table, seat, item, MKH.auto.sealUse(item.code).effects);
  }

