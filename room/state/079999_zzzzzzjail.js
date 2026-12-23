  /* ── 조각 079999_zzzzzzjail.js — 붙잡힘: 안개 속의 불빛의 「납치당하다! / 구금실」(구문 js/auto 01_effects_world_zzzzjail) ── */
  /* 12-23 09:35 망령 「아직 손으로 하는 것 … 마저 하다」: 붙잡힌 조사자는 이동 · 전투 · 교전을 못 한다(seat.bans 의 until 「풀려날 때」). */
  const CELLS = '07252b';
  const JAIL_ACTS = ['이동', '전투', '교전'];
  const UNTIL_FREE = '풀려날 때';

  /* 구금실은 어느 줄에도 들지 않는다 — 판 맨 위에 제 줄을 새로 만든다(나중에 지하가 아래로 깔려도 겹치지 않게). */
  function openCells(table) {
    const laid = table.places.find((place) => place.code === CELLS);
    if (laid) {
      return laid;
    }
    const rows = table.places.map((place) => place.row);
    const place = newPlace(table, CELLS, Math.min(0, ...rows) - 1, Math.min(...table.places.map((one) => one.col)));
    place.revealed = true;
    table.aside = table.aside.filter((code) => !sameCard(code, '07252'));
    table.places.push(place);
    autoLog(table, '「' + nameOf(CELLS) + '」을(를) 판에 놓았어요.');
    return place;
  }

  function inHandSlot(item) {
    const card = MKH.data.card(item.code) || {};
    return card.type_code === 'asset' && MKH.ui.slotsOf(card).some(([name]) => name === '손');
  }

  function effectCaptured(table, seat, item, effect) {
    if (!seat || seat.defeated) {
      return;
    }
    const cells = openCells(table);
    seat.play.filter(inHandSlot).forEach((held) => effectSelfBackToHand(table, seat, held));
    table.enemies.filter((enemy) => enemy.engaged === seat.id).forEach((enemy) => (enemy.engaged = ''));
    seat.at = cells.uid;
    if (effect.keys && (seat.keys || []).length) {
      dropKeysHere(table, seat);
    }
    seat.captured = true;
    dropBans(seat, UNTIL_FREE);
    seat.bans = (seat.bans || []).concat(JAIL_ACTS.map((act) => ({ act, until: UNTIL_FREE, code: CELLS })));
    autoLog(table, seat.name + ': 붙잡혔어요 — 「' + nameOf(CELLS) + '」에 갇혀 풀려날 때까지 이동 · 전투 · 교전을 못 해요.');
  }

  function dropKeysHere(table, seat) {
    [...seat.keys].forEach(() => dropKey(table, seat, 0));
  }

  function setFree(table, seat) {
    delete seat.captured;
    dropBans(seat, UNTIL_FREE);
    autoLog(table, seat.name + ': 풀려났어요.');
  }

  function effectFreeCaptured(table, seat, item) {
    const held = seatList(table).filter((one) => one.captured && one.at === seat.at);
    if (held.length === 1) {
      setFree(table, held[0]);
      return;
    }
    const options = held.map((one) => ({ text: one.name, tile: { who: one.id }, effects: [{ op: 'pickedSeatFree', who: one.id }] }));
    if (options.length) {
      askOne(table, seat, item, options, '');
    }
  }

  Object.assign(CARD_EFFECTS, {
    captured: effectCaptured,
    freeCaptured: effectFreeCaptured,
    freeMe: (table, seat) => setFree(table, seat),
    pickedSeatFree: (table, seat, item, effect) => setFree(table, table.seats[effect.who]),
  });
