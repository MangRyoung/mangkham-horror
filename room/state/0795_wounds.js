  /* ── 조각 0795_wounds.js — 치유(한 대상 · 도합) · 피해와 공포 옮기기: 창 하나에서 ── */
  /* 12-23 00:30 망령 「피해/공포를 2 이상 회복시키는 카드들 싹 전수조사 … 한 번만 누르게」 · 00:31 「토미 고대 표식 … ui 창 하나에서 해결 할 수 있게」:
     한 대상 치유(healPick)는 대상을 한 번 고르면 끝. 도합 치유(healSplit)와 옮기기(woundMove)는 결정 줄에 board 로 쌓고 「나누기 창」(room/table/04_flow.js openWounds)에서
     나눈 뒤 한 번에 처리한다. 나누는 중의 모습(draft = { hub, moves: { '<카드>|<종류>': n } })은 그 화면의 것이고, 탁자에는 「이대로」를 누를 때만 쓴다. */
  const WOUND_KINDS = ['damage', 'horror'];

  /* 피해 · 공포가 놓이는 카드 한 장: { id(자리 id · 자산 uid), holder(그 수를 든 것), owner, code, seat(조사자면 참) }. */
  function seatWound(one) {
    return { id: one.id, holder: one, owner: one.id, code: one.code, seat: true };
  }

  function assetWounds(owner, fits = () => true) {
    return owner.play.filter(fits).map((asset) => ({ id: asset.uid, holder: asset, owner: owner.id, code: asset.code, seat: false }));
  }

  function woundName(table, spot) {
    return spot.seat ? spot.holder.name : '「' + nameOf(spot.code) + '」';
  }

  /* 치유할 수 있는 카드들(구문의 「누구를 · 어디까지」). */
  const HEAL_WHO = {
    '': (one, scope) => [seatWound(one)].concat(assetWounds(one, (asset) => hasTraitCode(asset.code, scope.trait))),
    조사자만: (one) => [seatWound(one)],
    '아무 카드': (one) => [seatWound(one)].concat(assetWounds(one)),
  };
  const HEAL_MINE = { '내 카드': '아무 카드', '이 카드': '아무 카드', '나와 조력자': '', 나만: '조사자만' };

  function healSpots(table, seat, item, scope) {
    const near = { '이어진 곳까지': () => seatsNear(table, seat, '1칸'), 어디든: () => standingSeats(table) };
    const seats = scope.who in HEAL_MINE ? [seat] : (near[scope.reach] || (() => seatsNear(table, seat, '같은 장소')))();
    const pick = HEAL_WHO[scope.who in HEAL_MINE ? HEAL_MINE[scope.who] : scope.who];
    return seats
      .flatMap((one) => pick(one, scope).concat(frostWounds(one)))
      .filter((spot) => (scope.who !== '이 카드' || spot.id === item.uid) && (!scope.except || spot.id !== item.uid));
  }

  function canHeal(table, spot, kind) {
    return (spot.holder[kind] || 0) > 0 && !(spot.seat && ruleBan(table, spot.holder, TAKE_WORDS[kind] + ' 치유'));
  }

  function healSpot(table, seat, spot, kind, count) {
    const healed = Math.min(count, spot.holder[kind] || 0);
    if (healed > 0 && canHeal(table, spot, kind)) {
      spot.holder[kind] -= healed;
      log(table, seat.name + ': ' + woundName(table, spot) + '의 ' + TAKE_WORDS[kind] + ' ' + healed + '을(를) 치유했어요.');
    }
  }

  const NO_WOUNDS = '치유할 피해 · 공포가 없어요.';

  /* 한 대상: 타일 하나를 누르면 그 카드에서 count 만큼(both 면 피해와 공포를 저마다). */
  function effectHealPick(table, seat, item, effect) {
    const options = healSpots(table, seat, item, effect.scope).flatMap((spot) => {
      const kinds = effect.kinds.filter((kind) => canHeal(table, spot, kind));
      const groups = effect.both ? [kinds] : kinds.map((kind) => [kind]);
      return groups.filter((group) => group.length).map((group) => healOption(table, spot, group, effect));
    });
    askOne(table, seat, item, options, NO_WOUNDS);
  }

  function healOption(table, spot, kinds, effect) {
    const words = kinds.map((kind) => TAKE_WORDS[kind] + ' ' + Math.min(effect.count, spot.holder[kind])).join(' · ') + ' 치유';
    return {
      text: woundName(table, spot) + ' (' + words + ')',
      tile: spot.seat ? { who: spot.id, does: words } : { card: spot.code, owner: spot.owner },
      effects: kinds.map((kind) => ({ op: 'healOne', id: spot.id, kind, count: effect.count })).concat(effect.then),
    };
  }

  function woundSpot(table, id) {
    return standingSeats(table)
      .flatMap((one) => HEAL_WHO['아무 카드'](one).concat(frostWounds(one)))
      .find((spot) => spot.id === id);
  }

  function effectHealOne(table, seat, item, effect) {
    const spot = woundSpot(table, effect.id);
    if (spot) {
      healSpot(table, seat, spot, effect.kind, effect.count);
    }
  }

  function effectHealSweep(table, seat, item, effect) {
    healSpots(table, seat, item, effect.scope).forEach((spot) => effect.kinds.forEach((kind) => healSpot(table, seat, spot, kind, effect.count)));
  }

  /* 도합 치유: 나눌 것이 없으면(다친 것이 모두 낫거나 한 카드의 한 종류뿐) 바로, 아니면 나누기 창. 값을 하나씩 치르는 치유(「하나마다 …」)는 늘 묻는다.
     같은 카드가 잇달아 시키면(면죄 — 공개한 축복마다) 한 창에 보탠다. */
  function effectHealSplit(table, seat, item, effect) {
    const { kinds, scope, one, each } = effect;
    const board = { mode: 'heal', kinds, scope, one, each, limit: effect.count };
    const same = (table.decides || []).find(
      (entry) => entry.board && entry.seat === seat.id && entry.code === item.code && entry.board.mode === 'heal' && !entry.board.each.length,
    );
    if (same) {
      board.limit += same.board.limit;
      table.decides = table.decides.filter((entry) => entry !== same);
    }
    const cells = healSpots(table, seat, item, scope).flatMap((spot) =>
      kinds.filter((kind) => canHeal(table, spot, kind)).map((kind) => ({ spot, kind })),
    );
    const total = cells.reduce((sum, cell) => sum + cell.spot.holder[cell.kind], 0);
    const single = new Set(cells.map((cell) => cell.spot.id)).size === 1;
    if (!cells.length) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: ' + NO_WOUNDS);
    } else if (!each.length && (cells.length === 1 || (total <= board.limit && (!one || single)))) {
      cells.forEach((cell) => healSpot(table, seat, cell.spot, cell.kind, board.limit));
    } else if (board.limit > 0) {
      pushBoard(table, seat, item, board, '치유를 나눠 주세요');
    }
  }

  function pushBoard(table, seat, item, board, words) {
    pushDecide(table, seat, item, { board, left: 1 });
    log(table, '알림 — 「' + nameOf(item.code) + '」: ' + seat.name + '이(가) ' + words + '. 판 위 띠의 「결정」.');
  }

  /* 옮기기의 두 끝(구문 「A → B」의 이름). */
  const WOUND_ENDS = {
    나: (table, seat) => [seatWound(seat)],
    '이 카드': (table, seat, item) => assetWounds(seat, (asset) => asset.uid === item.uid),
    '내 자산': (table, seat) => assetWounds(seat),
    '내 카드': (table, seat) => HEAL_WHO['아무 카드'](seat),
    '주인 카드': (table, seat, item) => {
      const owner = table.seats[item.home];
      return owner && owner.id !== seat.id && owner.at === seat.at ? HEAL_WHO['아무 카드'](owner) : [];
    },
    '같은 장소 자산': (table, seat) => seatsNear(table, seat, '같은 장소').flatMap((one) => assetWounds(one)),
    '같은 장소 카드': (table, seat) => seatsNear(table, seat, '같은 장소').flatMap((one) => HEAL_WHO['아무 카드'](one)),
    '같은 장소 조사자와 조력자': (table, seat) => seatsNear(table, seat, '같은 장소').flatMap((one) => HEAL_WHO[''](one, { trait: 'Ally' })),
  };
  const WOUND_SINGLE = ['나', '이 카드'];

  /* 그 카드가 그 종류를 더 받을 수 있는 수(조사자는 끝없이 — 한도를 넘으면 쓰러진다). */
  function woundRoom(spot, kind) {
    return spot.seat ? Infinity : Math.max(0, soakLimit(spot.holder, kind) - (spot.holder[kind] || 0));
  }

  function effectWoundMove(table, seat, item, effect) {
    const { kinds, from, to, one, back, fallen } = effect;
    const board = { mode: 'move', kinds, from, to, one, back, fallen, limit: effect.count };
    const spots = (end) => WOUND_ENDS[end](table, seat, item);
    const flows = (givers, takers) =>
      kinds.some((kind) => givers.some((give) => give.holder[kind] > 0 && takers.some((take) => take.id !== give.id && woundRoom(take, kind) > 0)));
    if (flows(spots(from), spots(to)) || (back && flows(spots(to), spots(from)))) {
      pushBoard(table, seat, item, board, '피해 · 공포를 옮겨 주세요');
    } else {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 옮길 피해 · 공포나 받을 카드가 없어요.');
    }
  }

  /* 나누기 창의 한가운데 카드(hub)와 줄(rows): 옮기기에서 한 장뿐인 쪽(나 · 이 카드)이 가운데, 아니면 받을 쪽에서 하나를 고른다. */
  function boardSpots(table, seat, item, board, draft) {
    if (board.mode === 'heal') {
      return { hubs: [], hub: null, rows: healSpots(table, seat, item, board.scope) };
    }
    const [from, to] = [board.from, board.to].map((end) => WOUND_ENDS[end](table, seat, item));
    const giving = WOUND_SINGLE.includes(board.from);
    const hubs = giving ? from : to.filter((spot) => board.kinds.some((kind) => woundRoom(spot, kind) > 0));
    const hub = hubs.find((spot) => spot.id === draft.hub) || hubs[0] || null;
    return { hubs, hub, giving, rows: (giving ? to : from).filter((spot) => hub && spot.id !== hub.id) };
  }

  function draftKey(spot, kind) {
    return spot.id + '|' + kind;
  }

  function draftSum(moves, fits = () => true) {
    return Object.keys(moves)
      .filter(fits)
      .reduce((sum, key) => sum + moves[key], 0);
  }

  /* 한 번 더 누를 수 있나: by = +1(치유 · 가운데 → 줄) · -1(줄 → 가운데). 이미 누른 것을 무르는 쪽은 늘 된다. */
  function canStep(table, board, spots, moves, spot, kind, by) {
    const now = moves[draftKey(spot, kind)] || 0;
    if (now * by < 0) {
      return true;
    }
    const used = Object.values(moves).reduce((sum, count) => sum + Math.abs(count), 0);
    const elsewhere = Object.keys(moves).some((key) => moves[key] && !key.startsWith(spot.id + '|'));
    if (used >= board.limit || (board.one && elsewhere)) {
      return false;
    }
    if (board.mode === 'heal') {
      return by > 0 && canHeal(table, spot, kind) && spot.holder[kind] > now;
    }
    const allowed = board.back || by > 0 === spots.giving;
    const turned = Object.values(moves).some((count) => count * by < 0);
    const moved = draftSum(moves, (key) => key.endsWith('|' + kind));
    const [give, gone, take, got] = by > 0 ? [spots.hub, moved, spot, now] : [spot, -now, spots.hub, -moved];
    return allowed && !turned && (give.holder[kind] || 0) > gone && woundRoom(take, kind) > got;
  }

  /* 나누기 창에 보일 모습: { mode, limit, used, hubs, hub, rows: [{ id, name, cells: [{ kind, held, limit, by, plus, minus }] }] }. 줄은 다친 카드 · 받을 수 있는 카드만. */
  function woundBoard(table, id, draft) {
    const entry = (table.decides || []).find((one) => one.id === id);
    const seat = entry && entry.board && table.seats[entry.seat];
    if (!seat) {
      return null;
    }
    const { board } = entry;
    const moves = draft.moves || {};
    return withLiveItem(table, entry, entry.margin, (item) => {
      const spots = boardSpots(table, seat, item, board, draft);
      const shown = (spot, cells) => ({ id: spot.id, code: spot.code, owner: spot.owner, seat: spot.seat, name: woundName(table, spot), cells });
      const cell = (spot, kind, by, steps) => ({ kind, held: (spot.holder[kind] || 0) + by, limit: spotLimit(spot, kind), by, ...steps });
      const rowCell = (spot, kind) => {
        const by = moves[draftKey(spot, kind)] || 0;
        const steps = { plus: canStep(table, board, spots, moves, spot, kind, 1), minus: canStep(table, board, spots, moves, spot, kind, -1) };
        return cell(spot, kind, board.mode === 'heal' ? -by : by, steps);
      };
      const fits = (one) => one.plus || one.minus || one.by || one.held;
      const hubCells = (spot) => board.kinds.map((kind) => cell(spot, kind, -draftSum(moves, (key) => key.endsWith('|' + kind)), {}));
      return {
        mode: board.mode,
        one: board.one,
        giving: spots.giving,
        back: board.back,
        limit: board.limit,
        used: Object.values(moves).reduce((sum, count) => sum + Math.abs(count), 0),
        hubs: spots.hubs.map((spot) => shown(spot, [])),
        hub: spots.hub && shown(spots.hub, hubCells(spots.hub)),
        rows: spots.rows
          .map((spot) =>
            shown(
              spot,
              board.kinds.filter((kind) => spot.holder[kind] || woundRoom(spot, kind) > 0).map((kind) => rowCell(spot, kind)),
            ),
          )
          .filter((row) => row.cells.some(fits)),
      };
    });
  }

  function spotLimit(spot, kind) {
    return spot.seat ? seatStat(spot.holder, SOAK_LIMITS[kind]) : soakLimit(spot.holder, kind);
  }

  /* 한 번 누른 다음의 draft(누를 수 없으면 null). */
  function stepWounds(table, id, draft, rowId, kind, by) {
    const entry = (table.decides || []).find((one) => one.id === id);
    const moves = draft.moves || {};
    return withLiveItem(table, entry, entry.margin, (item) => {
      const spots = boardSpots(table, table.seats[entry.seat], item, entry.board, draft);
      const spot = spots.rows.find((one) => one.id === rowId);
      if (!spot || !canStep(table, entry.board, spots, moves, spot, kind, by)) {
        return null;
      }
      const key = draftKey(spot, kind);
      return { hub: spots.hub ? spots.hub.id : '', moves: Object.assign({}, moves, { [key]: (moves[key] || 0) + by }) };
    });
  }

  /* 「이대로」: 그새 탁자가 바뀌었을 수 있으니 하나씩 다시 눌러 보고, 다 되면 한 번에 한다. */
  function settleWounds(table, id, draft) {
    const entry = (table.decides || []).find((one) => one.id === id);
    const seat = entry && entry.board && table.seats[entry.seat];
    const units = Object.entries(draft.moves || {}).flatMap(([key, count]) => Array.from({ length: Math.abs(count) }, () => [key, Math.sign(count)]));
    const checked =
      seat && units.reduce((made, [key, by]) => made && stepWounds(table, id, made, ...key.split('|'), by), { hub: draft.hub, moves: {} });
    if (!checked || !units.length) {
      return false;
    }
    withLiveItem(table, entry, entry.margin, (item) => {
      const spots = boardSpots(table, seat, item, entry.board, checked);
      table.decides = table.decides.filter((one) => one !== entry);
      const run = entry.board.mode === 'heal' ? healByDraft : moveByDraft;
      run(table, seat, item, entry.board, spots, checked.moves);
    });
    return true;
  }

  function draftCells(spots, moves) {
    return spots.rows.flatMap((spot) =>
      WOUND_KINDS.filter((kind) => moves[draftKey(spot, kind)]).map((kind) => ({ spot, kind, by: moves[draftKey(spot, kind)] })),
    );
  }

  function healByDraft(table, seat, item, board, spots, moves) {
    draftCells(spots, moves).forEach(({ spot, kind, by }) => {
      healSpot(table, seat, spot, kind, by);
      Array.from({ length: by }).forEach(() => runEffects(table, seat, item, board.each));
    });
  }

  function moveByDraft(table, seat, item, board, spots, moves) {
    draftCells(spots, moves).forEach(({ spot, kind, by }) => {
      const [give, take] = by > 0 ? [spots.hub, spot] : [spot, spots.hub];
      give.holder[kind] -= Math.abs(by);
      take.holder[kind] = (take.holder[kind] || 0) + Math.abs(by);
      log(
        table,
        seat.name +
          ': ' +
          woundName(table, give) +
          '의 ' +
          TAKE_WORDS[kind] +
          ' ' +
          Math.abs(by) +
          '을(를) ' +
          woundName(table, take) +
          '(으)로 옮겼어요.',
      );
    });
    [spots.hub].concat(spots.rows).forEach((spot) => {
      if (!spot.seat && soakFull(spot.holder) && !threadTakesFallen(table, spot.code)) {
        dropFallen(table, table.seats[spot.owner], spot.holder);
        runEffects(table, seat, item, board.fallen);
      }
    });
  }

