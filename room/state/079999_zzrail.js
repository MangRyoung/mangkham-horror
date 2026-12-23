  /* ── 조각 079999_zzrail.js — 갱도 선로와 광차(바위에 새겨져 있나니 2막) ── */
  /* 12-23 03:34 망령 「시나리오 특수 기믹 있는거 그 외 있으면 정비 해두고」: 광차는 맞물린 선로를 따라서만 가고, 아니면 탈선(모두 쓰러짐 · 육체적 외상 1).
     움직이기 전에 멈추는 것(지하 괴수 · 붕괴 · 격렬한 질주)과 스위치(참조 카드의 자원 — 취소 · 한 칸 더, 단계마다 두 번)를 차례로 보고,
     들어간 뒤 돌릴 수 있는 쪽이 여럿이면 대표 조사자가 고른다. 아직 갈 칸 수는 vehicle.due 에 남긴다(고르는 동안 멈춰 있게). */
  const RAIL_BACK = { 위: '아래', 아래: '위', 왼쪽: '오른쪽', 오른쪽: '왼쪽' };
  const SWITCHES = '참조_카드_자원';
  const SWITCH_USES = 2;

  const railCart = (table) => (table.vehicles || []).find((vehicle) => MKH.auto.mineCart(vehicle.code));

  function besidePlace(table, place, way) {
    const [down, right] = FACING_STEPS[way];
    return table.places.find((other) => other.row === place.row + down && other.col === place.col + right);
  }

  /* 광차가 그쪽으로 가면 닿는 곳. 선로가 적힌 장소끼리는 맞물려야 하고, 선로가 안 적힌 장소(커스텀)는 옆 칸이면 된다. */
  function cartNextPlace(table, vehicle, way = vehicle.facing || DEFAULT_FACING) {
    const here = placeOf(table, vehicle.at);
    const next = here && besidePlace(table, here, way);
    const rails = [here, next].map((place) => (place ? MKH.auto.rails(place.code) : []));
    return next && (!rails[0].length || (rails[0].includes(way) && rails[1].includes(RAIL_BACK[way]))) ? next : null;
  }

  function switchesOn(table) {
    return (counterOf(table, SWITCHES) || { value: 0 }).value;
  }

  function switchTurn(table) {
    const key = table.round + ':' + table.phase;
    return table.cartSwitch && table.cartSwitch.key === key ? table.cartSwitch : { key, used: 0 };
  }

  function cartGo(table, vehicle, count) {
    vehicle.due = (vehicle.due || 0) + count;
    cartTurn(table, vehicle);
  }

  /* 다음 한 칸 — 못 떠나면 멈추고, 먼저 할 일이 있으면 그것부터, 그다음 스위치를 묻고, 간다. */
  function cartTurn(table, vehicle) {
    if (!vehicle.due || !standingSeats(table).length) {
      return;
    }
    const holder = table.enemies.find((enemy) => enemy.at === vehicle.at && !enemy.exhausted && MKH.auto.cartHolds(enemy.code));
    if (holder) {
      vehicle.due = 0;
      autoLog(table, '「' + nameOf(holder.code) + '」이(가) 준비된 채 이곳에 있어 광차가 움직이지 못해요.');
      return;
    }
    if (!cartFirst(table) && !askSwitch(table, vehicle)) {
      cartRoll(table, vehicle);
    }
  }

  /* 위협 영역의 「광차 움직이기 전: …」 — 하나라도 있으면 그 일이 「광차 이어 가기」로 돌아온다. */
  function cartFirst(table) {
    const found = seatList(table)
      .flatMap((seat) => seat.threat.map((item) => ({ seat, item, effects: MKH.auto.cartBefore(item.code) })))
      .find((one) => one.effects.length);
    if (found) {
      autoLog(table, found.seat.name + ': 「' + nameOf(found.item.code) + '」 — 광차가 움직일 때.');
      runEffects(table, found.seat, found.item, found.effects);
    }
    return Boolean(found);
  }

  function askSwitch(table, vehicle) {
    const left = SWITCH_USES - switchTurn(table).used;
    if (left <= 0 || switchesOn(table) <= 0) {
      return false;
    }
    const next = cartNextPlace(table, vehicle);
    const facing = vehicle.facing || DEFAULT_FACING;
    const where = next ? '「' + placeWord(next) + '」(으)로' : '선로가 이어지지 않아 탈선해요!';
    askOne(
      table,
      leadOf(table),
      { code: vehicle.code },
      [
        { text: '그대로 이동 — ' + facing + ', ' + where, effects: [{ op: 'cartRoll' }] },
        { text: '스위치 1개로 이번 이동 취소', effects: [{ op: 'cartSwitch', by: -1 }] },
        { text: '스위치 1개로 한 칸 더 이동', effects: [{ op: 'cartSwitch', by: 1 }] },
      ],
      '',
    );
    return true;
  }

  function effectCartSwitch(table, seat, item, effect) {
    const vehicle = railCart(table);
    const turn = switchTurn(table);
    table.cartSwitch = { key: turn.key, used: turn.used + 1 };
    stepCounterBy(table, { name: SWITCHES, by: -1 });
    vehicle.due = Math.max(0, (vehicle.due || 0) + effect.by);
    log(table, '스위치 1개 — 광차가 ' + (effect.by > 0 ? '한 칸 더 움직여요.' : '이번에는 움직이지 않아요.'));
    if (effect.by > 0) {
      cartRoll(table, vehicle);
    } else {
      cartTurn(table, vehicle);
    }
  }

  function cartRoll(table, vehicle) {
    vehicle.due = Math.max(0, (vehicle.due || 0) - 1);
    const next = cartNextPlace(table, vehicle);
    if (!next) {
      cartDerails(table, vehicle);
      return;
    }
    if (cartBlocked(table, next)) {
      cartTurn(table, vehicle);
      return;
    }
    const facing = vehicle.facing || DEFAULT_FACING;
    vehicle.at = next.uid;
    log(table, '광차가 「' + placeWord(next) + '」(으)로 한 칸 갔어요(' + facing + ').');
    vehicle.riders.forEach((id) => moveSeat(table, table.seats[id], next.uid, false, true));
    if (vehicle.due < 1 && MKH.auto.mineCartAgain(next.code) && vehicle.bonus !== next.uid) {
      vehicle.bonus = next.uid;
      vehicle.due = 1;
      autoLog(table, '「' + placeWord(next) + '」 — 광차가 한 번 더 움직여요.');
    }
    cartTurns(table, vehicle, facing);
  }

  function cartDerails(table, vehicle) {
    vehicle.due = 0;
    const here = placeOf(table, vehicle.at);
    if (!here || !MKH.auto.rails(here.code).length) {
      log(table, '알림 — 광차가 바라보는 쪽(' + (vehicle.facing || DEFAULT_FACING) + ')에 장소가 없어요. 카드대로 해 주세요.');
      return;
    }
    autoLog(table, '선로가 이어지지 않아 광차가 탈선했어요 — 모든 조사자가 쓰러지고 육체적 외상을 1씩 받아요.');
    stepAllDefeated(table, { trauma: 'physical', count: 1 });
  }

  /* 붕괴가 붙은 장소로 가려 하면: 그 이동을 취소하고 카드의 일. */
  function cartBlocked(table, next) {
    const wall = (next.attach || []).find((one) => MKH.auto.cartBlock(one.code || one).length);
    if (wall) {
      const code = wall.code || wall;
      autoLog(table, '「' + nameOf(code) + '」 때문에 광차가 「' + placeWord(next) + '」(으)로 가지 못했어요.');
      runEffects(table, leadOf(table), { code, place: next.uid }, MKH.auto.cartBlock(code));
    }
    return Boolean(wall);
  }

  /* 들어간 뒤 90도까지 돌리기: 온 길로 되돌아서는 것만 빼고 그 장소의 선로 가운데서 — 하나면 저절로, 여럿이면 고른다. from 이 없으면(처음 놓을 때) 모두. */
  function cartTurns(table, vehicle, from) {
    const here = placeOf(table, vehicle.at);
    const ways = (here ? MKH.auto.rails(here.code) : []).filter((way) => !from || way !== RAIL_BACK[from]);
    if (!ways.length) {
      cartTurn(table, vehicle);
      return;
    }
    askOne(
      table,
      leadOf(table),
      { code: vehicle.code, place: vehicle.at },
      ways.map((way) => {
        const next = cartNextPlace(table, vehicle, way);
        return {
          text: '광차 방향 ' + way + ' — ' + (next ? '「' + placeWord(next) + '」 쪽' : '아직 이어진 선로 없음'),
          effects: [{ op: 'cartFace', way }],
        };
      }),
      '',
    );
  }

  function effectCartFace(table, seat, item, effect) {
    const vehicle = railCart(table);
    if (vehicle.facing !== effect.way) {
      setFacing(table, vehicle.uid, effect.way);
    }
    cartTurn(table, vehicle);
  }

  /* ── 밀 수 없는 장소 ── 선로 출구 · (위험천만한 질주) 이야기 자산이 있는 장소 — 광차도 이야기 자산이다. */
  function pinnedPlace(table, place) {
    const story = currentThreadCodes(table).some((code) => MKH.auto.pinned(code) === 'every');
    const asset = (code) => (MKH.data.card(code) || {}).type_code === 'asset';
    return (
      MKH.auto.pinned(place.code) === 'here' ||
      (story && ((place.attach || []).some((one) => asset(one.code || one)) || (table.vehicles || []).some((vehicle) => vehicle.at === place.uid)))
    );
  }

  /* 굴을 파는 혼종: 광차가 이어진 장소를 보고 있으면 그 장소를 옆 빈 칸으로, 빈 칸이 없으면 이웃한 장소와 맞바꾼다. */
  function effectCartShove(table, seat, item) {
    const vehicle = railCart(table);
    const next = vehicle && cartNextPlace(table, vehicle);
    if (!next || pinnedPlace(table, next)) {
      log(table, '「' + nameOf(item.code) + '」 — 광차 앞에 밀 수 있는 이어진 장소가 없어요.');
      return;
    }
    const room = Object.keys(FACING_STEPS).some((way) => !besidePlace(table, next, way));
    const push = room ? { op: 'slidePlace' } : { op: 'swapPlaces', self: true, near: true };
    runEffects(table, seat || leadOf(table), Object.assign({}, item, { uid: '', place: next.uid }), [push]);
  }

  /* 「장소에 붙은 이 카드의 능력은 이웃한 장소에서도」(붕괴). */
  function reachesLaid(table, seat, place, code) {
    const here = placeOf(table, seat.at);
    const near = here && Math.abs(here.row - place.row) + Math.abs(here.col - place.col);
    /* 12-23 퇴로가 막혔다(04228): 「이어진 장소의 조사자도 이 능력을 쓸 수 있다」 — 옆 칸이 아니라 길로 이어진 곳. */
    const linked = here && MKH.auto.hasCardRule(code, '이어진 곳에서도 판정') && neighbors(table, here).some((one) => one.uid === place.uid);
    return near === 0 || (near === 1 && MKH.auto.reachesNext(code)) || Boolean(linked);
  }

  /* ── 참조 카드 ── 지금 쓰는 카드와 면. 여느 시나리오는 난이도가 면을 정하고, 짝이 있는 시나리오(바위에 새겨져 있나니)는 난이도가 카드를, 진행이 면을 정한다. */
  function refFace(table) {
    const hard = ['hard', 'expert'].includes(table.difficulty);
    const twins = MKH.auto.refTwins(table.ref);
    return twins ? { code: twins[hard ? 1 : 0], side: table.refBack ? 'back' : 'front' } : { code: table.ref, side: hard ? 'back' : 'front' };
  }

  function stepRefFlip(table) {
    table.refBack = !table.refBack;
    autoLog(table, '시나리오 참조 카드를 뒤집었어요.');
  }

  Object.assign(CARD_EFFECTS, {
    cartMore: (table, seat, item, effect) => (railCart(table).due = (railCart(table).due || 0) + effect.count),
    cartGoOn: (table) => cartTurn(table, railCart(table)),
    cartRoll: (table) => cartRoll(table, railCart(table)),
    cartSwitch: effectCartSwitch,
    cartFace: effectCartFace,
    cartShove: effectCartShove,
  });
  Object.assign(SETUP_STEPS, {
    refFlip: stepRefFlip,
    cartAim: (table) => cartTurns(table, railCart(table), ''),
  });
  ['refFlip', 'cartAim'].forEach((op) => (STEP_WORDS[op] = () => ''));
  STEP_GUARD_CHECKS.asideNone = (table, step) => !STEP_GUARD_CHECKS.asideHas(table, { asideHas: step.asideNone });
