  /* ── 조각 079999_zzreveal.js — 폭로에 끝까지 「손으로」 남아 있던 일의 실행 ── */
  /* 12-23 09:35 망령 「마저 하다」. 과거의 장소는 현재의 장소 위에 놓이고, 밑의 것은 따로 둔 카드에 있다(시대 바꾸기 · 탐사 한 장 위에 놓기와 한 벌). */
  function coveredBase(table, place) {
    return table.aside.find((code) => (MKH.data.card(code) || {}).type_code === 'location' && sameSign(code, place.code));
  }

  function effectPlaceToPast(table, seat, item, effect) {
    const pool = table.places.filter((place) => hasTraitCode(place.code, effect.trait));
    askOne(
      table,
      seat,
      item,
      pool.map((place) => ({
        text: placeWord(place),
        tile: { place: place.uid },
        effects: [{ op: 'thisToPast', place: place.uid, name: effect.name }],
      })),
      '되돌릴 장소가 없어요.',
    );
  }

  function effectThisToPast(table, seat, item, effect) {
    const place = placeOf(table, effect.place);
    const base = place && coveredBase(table, place);
    if (!base) {
      log(table, '알림 — 「' + placeWord(place) + '」 밑에 있던 장소를 따로 둔 카드에서 찾지 못했어요. 장소 창의 「옮기기…」로 해 주세요.');
      return;
    }
    const old = place.code;
    pileOf(table, effect.name).push(old);
    shufflePile(table, effect.name);
    takeAside(table, base);
    Object.assign(place, { code: base, revealed: false, clues: 0 });
    autoLog(table, '「' + nameOf(old) + '」을(를) 「' + effect.name + '」 더미에 섞고, 그 밑의 장소가 자리를 대신해요.');
    toggleReveal(table, place);
  }

  function effectDecoyMost(table, seat, item) {
    const count = (place) => minisAt(table, place.uid).length;
    const pool = topPlaces(
      table.places.filter((place) => count(place)),
      count,
    );
    askOne(
      table,
      seat,
      item,
      pool.map((place) => ({ text: placeWord(place), tile: { place: place.uid }, effects: [{ op: 'decoyThere', place: place.uid }] })),
      '은폐 카드가 놓인 장소가 없어요.',
    );
  }

  /* 폭로가 어느 장소에서 뽑혔든 카드를 찾아 뒤집어 놓는다 — 이미 꺼져 있으면 놓기만. */
  function liftAnywhere(table, codes) {
    const owner = seatList(table).find((seat) => seat.play.some((one) => codes.includes(one.code)));
    if (owner) {
      const code = owner.play.find((one) => codes.includes(one.code)).code;
      owner.play = owner.play.filter((one) => one.code !== code);
      return code;
    }
    const place = table.places.find((one) => (one.attach || []).some((entry) => codes.includes(entry.code || entry)));
    if (!place) {
      return '';
    }
    const at = place.attach.findIndex((entry) => codes.includes(entry.code || entry));
    const [entry] = place.attach.splice(at, 1);
    return entry.code || entry;
  }

  function effectCastAway(table, seat, item, effect) {
    const pool = farthestFromAll(
      table,
      table.places.filter((place) => isEmptyPlace(table, place)),
    );
    askOne(
      table,
      seat,
      item,
      pool.map((place) => ({
        text: placeWord(place),
        tile: { place: place.uid },
        effects: [{ op: 'castThere', place: place.uid, codes: effect.codes }],
      })),
      '빈 장소가 없어요.',
    );
  }

  function effectCastThere(table, seat, item, effect) {
    const place = placeOf(table, effect.place);
    const backs = effect.codes.map((code) => otherFace(code)).filter(Boolean);
    const code = place && liftAnywhere(table, effect.codes.concat(backs));
    if (!code) {
      log(table, '알림 — 「' + nameOf(effect.codes[0]) + '」이(가) 판에 없어요.');
      return;
    }
    const face = effect.codes.includes(code) ? otherFace(code) || code : code;
    place.attach = (place.attach || []).concat({ code: face });
    autoLog(table, '「' + nameOf(face) + '」을(를) 뒤집어 「' + placeWord(place) + '」에 놓았어요.');
  }

  IF_CHECKS.shadeFoe = (table) => table.enemies.some((enemy) => enemy.shadow);
  Object.assign(CARD_EFFECTS, {
    placeToPast: effectPlaceToPast,
    thisToPast: effectThisToPast,
    decoyMost: effectDecoyMost,
    decoyThere: (table, seat, item, effect) => {
      addDecoy(table, effect.place);
      mixMinis(table, [effect.place]);
    },
    shadeStrikes: (table, seat) => table.enemies.filter((enemy) => enemy.shadow).forEach((enemy) => enemyHits(table, enemy, seat)),
    castAway: effectCastAway,
    castThere: effectCastThere,
  });
