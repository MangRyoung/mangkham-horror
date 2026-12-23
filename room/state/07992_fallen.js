  /* ── 조각 07992_fallen.js — 쓰러진 자산: 버리기 · 쓰러질 때의 반응이 뒤늦게 골라도 통하게 ── */
  /* 12-23 23:12 망령 「토미 멀둔 … 창만 띄우고 눌러도 아무 효과도 실행되지 않음」: 반응을 고르기 전에 자산을 버리면(「쓰러짐 — 버리기」) 판에서 그 자산을 못 찾아 말없이 끝났다.
     ① 쓰러져 판을 떠난 자산은 받은 만큼과 함께 table.fallen 에 적어 두고 거기서도 찾는다.
     ② 한도에 닿은 자산은 반응을 다 고른 뒤 조작 끝에 저절로 버린다(카드 효과 도중에 바로 버리면 「쓰러질 때」가 안 울렸다). 피해 나누기 창에서 나누는 동안(item.soaking)은 창을 닫을 때까지 둔다. */
  const FALLEN_KEPT = 8;

  function noteAssetFell(table, home, item) {
    if (soakFull(item)) {
      const note = { uid: item.uid, code: item.code, home: home.id, wounds: woundsOf(item) };
      table.fallen = [note].concat(table.fallen || []).slice(0, FALLEN_KEPT);
    }
  }

  function tellFull(table, item, kind) {
    log(
      table,
      '알림 — 「' +
        nameOf(item.code) +
        '」의 ' +
        TAKE_WORDS[kind] +
        '이(가) 한도에 닿았어요. 쓰러졌' +
        (!autoOn(table) ? '으니 버려 주세요.' : item.soaking ? '어요 — 피해 나누기 창을 닫으면 버려요.' : '어요.'),
    );
  }

  const soakStamp = (table) => 'r' + table.round + 'p' + table.phase;

  /* 나누기 창에서 하나 옮긴 뒤: 다 찼으면 창을 닫을 때까지 두고, 되돌려 다시 버티게 됐으면 그 자산이 쓰러져 물은 것을 거둔다. */
  function soakTurned(table, item, kind) {
    if (soakFull(item)) {
      item.soaking = soakStamp(table);
      if (kind) {
        tellFull(table, item, kind);
      }
      return;
    }
    delete item.soaking;
    table.decides = (table.decides || []).filter((entry) => !asksFall(entry, item.uid));
  }

  function asksFall(entry, uid) {
    const event = entry.event || {};
    return (event.asset || {}).uid === uid || (event.what === '한도 참' && (event.items || []).some((one) => one.uid === uid));
  }

  /* 자산이 쓰러져 물은 것들(쓰러진 카드 자신의 것부터 — 적힌 차례). */
  function fallAsks(table) {
    return (table.decides || []).filter((entry) => {
      const event = entry.event || {};
      return event.what === '한도 참' || event.what === '자산 쓰러짐';
    });
  }

  function soakEnds(table) {
    hitsEnd(table);
    seatList(table).forEach((seat) => seat.play.forEach((item) => delete item.soaking));
  }

  function anySoaking(table) {
    return seatList(table).some((seat) => seat.play.some((item) => item.soaking)) || shieldWaits(table);
  }

  /* 카드 효과로 한도에 닿은 자산: 자동 처리 중이면 조작 끝의 fallenSweep 이 버리고, 껐으면 전처럼 바로 버린다. */
  function fallNow(table, owner, asset) {
    if (!autoOn(table)) {
      dropFallen(table, owner, asset);
    }
  }

  function readyToDrop(table, item) {
    const waits = item.soaking === soakStamp(table) || (table.decides || []).some((entry) => asksFall(entry, item.uid));
    const healed = !item.damage && MKH.auto.hasCardRule(item.code, '피해 없으면 버림');
    return (soakFull(item) || healed) && !waits && (MKH.data.card(item.code) || {}).type_code === 'asset';
  }

  function fallenSweep(table) {
    if (!autoOn(table)) {
      return;
    }
    const down = seatList(table).flatMap((seat) => seat.play.filter((item) => readyToDrop(table, item)).map((item) => [seat, item]));
    if (!down.length) {
      return;
    }
    const before = structuredClone(table);
    down.forEach(([seat, item]) => {
      autoLog(table, seat.name + ': 「' + nameOf(item.code) + (soakFull(item) ? '」이(가) 쓰러졌어요.' : '」에 피해가 없어 버려요.'));
      dropFallen(table, seat, item);
    });
    happenings(before, table);
  }

  /* ── 토미 멀둔: 쓰러진 자산이 받은 만큼 자원, 그 자산은 덱에 ── 아직 판에 있으면 거기서, 이미 버렸으면 버린 더미에서. */
  function effectTommyShuffle(table, seat) {
    const uid = (eventOf(table).asset || {}).uid;
    const asset = zoneItem(seat, 'play', uid);
    if (asset) {
      dropFallen(table, seat, asset);
    }
    const fell = (table.fallen || []).find((one) => one.uid === uid);
    if (!fell) {
      log(table, '알림 — 「' + nameOf(seat.code) + '」: 쓰러진 자산을 찾지 못했어요. 자원과 덱에 섞기를 손으로 해 주세요.');
      return;
    }
    seat.resources += fell.wounds;
    autoLog(table, seat.name + ': 쓰러진 「' + nameOf(fell.code) + '」이(가) 받은 만큼 자원 ' + fell.wounds + '을(를) 얻었어요.');
    const pile = (table.seats[fell.home] || seat).discard;
    const at = pile.lastIndexOf(fell.code);
    if (at < 0 || mixBarred(table, seat, [fell.code])) {
      return;
    }
    pile.splice(at, 1);
    seat.deck = shuffle(seat.deck.concat(fell.code));
    moveLog(table, seat.name + ': 「' + nameOf(fell.code) + '」을(를) 덱에 섞었어요.', fell.code, { seat });
  }

  /* 사냥용 재킷 「쓰러질 때 붙은 카드를 모두 뽑는다」. */
  function effectTuckedAll(table, seat, item) {
    const card = zoneItem(seat, 'play', item.uid);
    const tucked = (card && card.attached) || [];
    if (!tucked.length) {
      return;
    }
    card.attached = [];
    seat.hand.push(...tucked.map((one) => one.code));
    autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」에 붙은 카드 ' + tucked.length + '장을 뽑았어요.');
  }

  Object.assign(CARD_EFFECTS, { tommyShuffle: effectTommyShuffle, tuckedAll: effectTuckedAll });

