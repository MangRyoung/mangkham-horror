  /* ── 조각 079999_zzroad.js — 공포의 추격전: 앞으로 이어지는 도로 · 차에 나눠 타기 · 달리는 차 · 떠날 때의 대가 ── */
  /* 12-23 03:34 망령 「시나리오 특수 기믹 있는거 그 외 있으면 정비 해두고」: 도로는 왼쪽(뒤)에서 오른쪽(앞)으로 놓이고, 「도로 X」 장소를 공개하면
     그 앞에 아무 장소도 없을 때 도로 더미 맨 위 1장과 「멀고 먼 우회로」 X-1장을 섞어 앞 열에 놓는다(어느 것이 어느 것인지 모르게). */
  function stepLaneAhead(table, step) {
    const from = boardPlaceOf(table, step.places);
    if (!from || table.places.some((place) => place.col > from.col)) {
      return;
    }
    const next = pileOf(table, step.name).shift();
    if (!next) {
      log(table, '알림 — 「' + step.name + '」 더미가 비어 앞에 놓을 장소가 없어요.');
      return;
    }
    const detours = Array.from({ length: step.count - 1 }, () => step.filler).filter((code) => takeAside(table, code));
    const middle = middleRow(table, from.col);
    shuffle([next].concat(detours)).forEach((code, at) => table.places.push(newPlace(table, code, middle + LANE_ROWS[at], from.col + 1)));
    log(
      table,
      '앞에 장소 ' + (detours.length + 1) + '곳을 덮어 놓았어요.' + (detours.length ? ' 그 가운데 어느 것이 우회로인지는 가 봐야 알아요.' : ''),
    );
  }

  /* 한 열에 여럿이면 가운데 · 아래 · 위 차례. */
  const LANE_ROWS = [0, 1, -1, 2, -2];

  function middleRow(table, col) {
    const rows = table.places
      .filter((place) => place.col === col)
      .map((place) => place.row)
      .sort((one, other) => one - other);
    return rows[Math.floor((rows.length - 1) / 2)];
  }

  /* 맨 앞 도로에 탑승물을 놓고 태운다. 「고르게」면 반씩, 아니면 앞의 차부터 자리가 찰 때까지. 첫 사람이 운전자, 아무도 안 탄 차는 게임에서 뺀다. */
  function stepBoardFleet(table, step) {
    const front = table.places.slice().sort((one, other) => other.col - one.col)[0];
    if (!front) {
      return;
    }
    const seats = seatList(table);
    const limit = (MKH.auto.vehicle(step.codes[0]) || {}).limit || seats.length;
    const size = step.even ? Math.ceil(seats.length / step.codes.length) : Math.min(limit, seats.length);
    step.codes.forEach((code, at) => {
      takeAside(table, code);
      const riders = seats.slice(at * size, (at + 1) * size);
      if (riders.length) {
        const made = putVehicle(table, code, front.uid);
        Object.assign(made, { riders: riders.map((seat) => seat.id), driver: riders[0].id });
        log(table, '「' + nameOf(code) + '」 — ' + riders.map((seat, i) => seat.name + (i ? '' : '(운전자)')).join(' · ') + '이(가) 탔어요.');
      }
    });
    seats.forEach((seat) => moveSeat(table, seat, front.uid, false, true));
  }

  function stepPerHeads(table, step) {
    const times = step.times[Math.min(table.order.length, step.times.length) - 1] || 0;
    Array.from({ length: times }).forEach(() => runSteps(table, table.stepFrom || '', MKH.auto.sceneSteps(step.does)));
  }

  const isRunning = (vehicle) => vehicleRule(vehicle).locked;

  function stepStopFleet(table) {
    (table.vehicles || []).filter(isRunning).forEach((vehicle) => {
      vehicle.code = vehicle.code.replace(/a$/, 'b');
      log(table, '「' + nameOf(vehicle.code) + '」의 시동이 꺼졌어요(멈춤).');
    });
  }

  /* 주요목적 「밟아!」: 조사 단계가 끝날 때마다 달리는 차는 운전자가 고른 이어진 도로로 가야 한다(뒤로도 갈 수 있다). */
  function effectFleetRolls(table) {
    (table.vehicles || []).filter(isRunning).forEach((vehicle) => {
      const driver = table.seats[vehicle.driver];
      if (!driver) {
        return;
      }
      if (vehicleStuck(table, vehicle)) {
        autoLog(table, '「' + nameOf(vehicle.code) + '」은(는) 아직 이 장소를 떠날 수 없어 그대로예요.');
        return;
      }
      const here = placeOf(table, vehicle.at);
      const options = vehicleTargets(table, vehicle).map((place) => ({
        text: placeWord(place) + ' (' + (place.col > here.col ? '앞으로' : '뒤로') + laneWord(table, place) + ')',
        tile: { place: place.uid },
        effects: [{ op: 'rollVehicle', vehicle: vehicle.uid, place: place.uid }],
      }));
      askOne(table, driver, { code: vehicle.code }, options, '갈 수 있는 이어진 도로가 없어요.');
    });
  }

  /* 한 열에 도로가 여럿이면 모두 같은 뒷면이라, 어느 줄인지 적는다. */
  function laneWord(table, place) {
    const rows = table.places
      .filter((one) => one.col === place.col)
      .map((one) => one.row)
      .sort((one, other) => one - other);
    const at = rows.indexOf(place.row);
    const words = rows.length === 2 ? ['위', '아래'] : ['위', '가운데', '아래'];
    return rows.length > 1 ? ' · ' + (words[at] || at + 1 + '번째 줄') : '';
  }

  function effectRollVehicle(table, seat, item, effect) {
    moveVehicle(table, seat, effect.vehicle, effect.place, true);
  }

  /* 12-17 09:10 「탑승물 떠날 때」(공포의 추격전 도로 10장): 그 장소의 조사자들이 탄 사람마다 n 단서를 모아 낸다(많이 가진 사람부터 — 강제라 저절로).
     모자라면 카드대로 — 12-23 「모자란 단서마다 탄 사람 하나가 받는다」는 혼자면 바로, 둘이면 누가 받을지 고르고, 절벽 도로는 운전자가 판정을 고른다.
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
    autoLog(table, '「' + placeWord(from) + '」 — 탑승물이 떠나며 단서 ' + paid + ' / ' + need + '을(를) 냈어요.');
    if (!short) {
      return;
    }
    if (rule.take) {
      tollHurts(table, vehicle, from, rule, short);
    } else if (rule.test) {
      tollTest(table, vehicle, from, short);
    } else {
      const steps = MKH.auto.sceneSteps(rule.does).filter((step) => step.kind === 'step');
      steps.forEach((step) => SETUP_STEPS[step.op](table, step));
      autoSteps(table, '「' + placeWord(from) + '」 — 단서가 모자라', steps);
    }
  }

  /* 모자란 단서마다 탄 사람 하나가 받는다 — 한 장씩 묻지 않고, 둘이 어떻게 나눌지 한 번에 고른다. */
  function tollHurts(table, vehicle, from, rule, short) {
    const riders = vehicle.riders.map((id) => table.seats[id]);
    const shares = riders.length === 1 ? [[short]] : Array.from({ length: short + 1 }, (_, second) => [short - second, second]);
    const options = shares.map((share) => {
      const parts = riders.map((seat, at) => [seat, (share[at] || 0) * rule.amount]).filter(([, sum]) => sum);
      return {
        text: parts.map(([seat, sum]) => seat.name + ' ' + TAKE_WORDS[rule.take] + ' ' + sum).join(' · '),
        effects: parts.map(([seat, sum]) => ({ op: 'asSeat', seat: seat.id, effects: [{ op: rule.take, by: sum }] })),
      };
    });
    if (options.length === 1) {
      log(table, '모자란 단서 ' + short + ' — ' + options[0].text + '.');
    }
    askOne(table, table.seats[vehicle.driver] || riders[0], { code: from.code, place: from.uid }, options, '');
  }

  function tollTest(table, vehicle, from, short) {
    const driver = table.seats[vehicle.driver] || table.seats[vehicle.riders[0]];
    const options = ['의지', '민첩'].map((skill) => ({
      text: skill + ' 판정 ' + short + ' (실패하면 차가 부서지고 탄 사람마다 피해 10)',
      effects: MKH.auto.parseEffects('판정 ' + skill + ' ' + short + '; 실패하면 탑승물 부서짐 ' + vehicle.uid + ' 피해 10'),
    }));
    askOne(table, driver, { code: from.code, place: from.uid }, options, '');
  }

  function effectWreckVehicle(table, seat, item, effect) {
    const vehicle = vehicleByUid(table, effect.vehicle);
    if (!vehicle) {
      return;
    }
    table.vehicles = table.vehicles.filter((one) => one !== vehicle);
    log(table, '「' + nameOf(vehicle.code) + '」이(가) 부서져 게임에서 뺐어요 — 탄 사람마다 피해 ' + effect.damage + '.');
    vehicle.riders.forEach((id) => runEffects(table, table.seats[id], item, [{ op: 'damage', by: effect.damage }]));
  }

  /* 달리는 중 · 라운드 제한과 상관없이 자리를 바꿔 앉는다(누가 어느 차에 탈지 고쳐 정할 때 · 카드 효과). */
  function forceBoard(table, seat, uid) {
    const vehicle = vehicleByUid(table, uid);
    const from = vehicleOf(table, seat);
    const limit = vehicle && vehicleRule(vehicle).limit;
    if (!vehicle || (limit && vehicle.riders.length >= limit)) {
      log(table, '알림 — 자리가 다 찼어요(최대 ' + limit + '명).');
      return;
    }
    if (from) {
      dropRider(from, seat.id);
    }
    vehicle.riders.push(seat.id);
    vehicle.driver = vehicle.driver || seat.id;
    seat.at = vehicle.at;
    log(table, seat.name + ': 「' + nameOf(vehicle.code) + '」에 옮겨 탔어요(손으로).');
  }

  ['laneAhead', 'boardFleet', 'perHeads', 'stopFleet'].forEach((op) => (STEP_WORDS[op] = () => ''));
  Object.assign(SETUP_STEPS, { laneAhead: stepLaneAhead, boardFleet: stepBoardFleet, perHeads: stepPerHeads, stopFleet: stepStopFleet });
  Object.assign(CARD_EFFECTS, { fleetRolls: effectFleetRolls, rollVehicle: effectRollVehicle, wreckVehicle: effectWreckVehicle });
