  /* ── 조각 0785_board_forced.js — 판 전체의 때 맞춘 강제(라운드 · 단계 끝) ── */
  /* 12-19 망령 「강제 「라운드 · 단계 끝 / 들어오면 판정」 약 120장」: 라운드 끝 · 신화 끝 · 조사 끝 · 적 시작 · 적 끝에
     조사자의 플레이 · 위협 영역, 판의 장소, 장소에 붙은 카드, 주요사건 옆 카드, 판의 적에 적힌 「강제 <때>: …」를 한 벌로 돈다.
     적은 교전한 조사자를 「나」로(없으면 없음 — 조사자마다 받는 일은 장소로 찾는다). seats: false 면 조사자 영역은 건너뛴다(이미 다른 곳이 도는 때). */
  function boardForced(table, when, { seats = true } = {}) {
    if (!autoOn(table)) {
      return;
    }
    if (seats) {
      seatList(table).forEach((seat) => seat.play.concat(seat.threat).forEach((item) => runForced(table, seat, item, when)));
    }
    table.places.slice().forEach((place) => {
      runForced(table, null, { code: place.code, place: place.uid }, when);
      (place.attach || []).slice().forEach((entry) => runForced(table, null, { code: entry.code || entry, place: place.uid }, when));
    });
    (table.agendaSide || []).slice().forEach((item) => runForced(table, null, { code: item.code, uid: item.uid, side: true }, when));
    threadDecks(table).forEach((name) =>
      (table[name].attached || []).slice().forEach((item) => runForced(table, null, { code: item.code, uid: item.uid, side: true }, when)),
    );
    table.enemies.slice().forEach((enemy) => {
      runForced(table, table.seats[enemy.engaged] || null, { code: enemy.code, uid: enemy.uid }, when);
      /* 12-22 적에 붙은 조사자 카드(구속) — 주인이 있으면 주인이 한다. */
      (enemy.attached || [])
        .slice()
        .forEach((card) => runForced(table, table.seats[card.owner] || null, Object.assign({}, card, { uid: '', host: enemy.uid }), when));
    });
  }

  /* 이 카드가 있는 장소: 장소 · 붙은 카드면 item.place, 적이면 그 적의 자리. */
  function hereOf(table, item) {
    if (item.place) {
      return placeOf(table, item.place);
    }
    const enemy = selfHost(table, item);
    const holder = enemy || !item.uid ? null : seatList(table).find((seat) => seat.play.concat(seat.threat).some((card) => card.uid === item.uid));
    return enemy || holder ? placeOf(table, (enemy || holder).at) : null;
  }

  const FORCED_IF = {
    '이 적 준비됨': (table, item) => Boolean(itemEnemy(table, item)) && !itemEnemy(table, item).exhausted,
    '여기 조사자 있음': (table, item) => Boolean(hereOf(table, item)) && standingSeats(table).some((seat) => seat.at === hereOf(table, item).uid),
    '여기 조사자 없음': (table, item) => !hereOf(table, item) || !standingSeats(table).some((seat) => seat.at === hereOf(table, item).uid),
    '여기 준비된 적 있음': (table, item) =>
      Boolean(hereOf(table, item)) && table.enemies.some((enemy) => enemy.at === hereOf(table, item).uid && !enemy.exhausted),
    '여기 단서 있음': (table, item) => Boolean(hereOf(table, item)) && hereOf(table, item).clues > 0,
    '여기 단서 없음': (table, item) => Boolean(hereOf(table, item)) && !hereOf(table, item).clues,
    /* 12-19 「계속」: 차례를 끝내는 조사자가 완전 범람한 곳에(인스머스 주요사건) · 이 카드가 그 특성 장소에(호텔 손님). */
    '내 장소 완전 범람': (table, item, seat) => Boolean(seat) && ((placeOf(table, seat.at) || {}).flood || 0) >= FLOOD_MAX,
    '손 없음': (table, item, seat) => Boolean(seat) && !seat.hand.length,
    '여기 특성': (table, item, seat, trait) => Boolean(hereOf(table, item)) && hasTrait(hereOf(table, item), trait),
  };

  /* 12-19 「계속」: 차례 끝 강제의 「조우 덱 맨 위 버리기」(잊힌 것들의 저주 등). */
  function effectEncounterTopDiscard(table, seat, item, effect) {
    const codes = table.enc.deck.slice(0, effect.count);
    discardEncounterTop(table, effect.count);
    autoLog(table, '「' + nameOf(item.code) + '」 — 조우 덱 맨 위 ' + effect.count + '장을 버렸어요.');
    happen('조우 덱 버림', { seat: seat && seat.id, place: seat && seat.at, codes });
  }

  /* 「여기 조사자마다( 이어진 곳까지): …」: 이 카드가 있는 장소(와 이어진 장소)의 조사자마다 뒤의 일을 한다. */
  function effectEachHere(table, seat, item, effect) {
    const place = hereOf(table, item);
    const near = new Set(place ? [place.uid].concat(effect.near ? neighbors(table, place).map((one) => one.uid) : []) : []);
    standingSeats(table)
      .filter((one) => near.has(one.at))
      .forEach((one) => runEffects(table, one, item, effect.effects));
  }

  function effectHealAll(table, seat, item, effect) {
    table.enemies
      .filter((enemy) => enemy.damage)
      .forEach((enemy) => {
        enemy.damage = Math.max(0, enemy.damage - effect.count);
        autoLog(table, '「' + nameOf(enemy.code) + '」 — 피해 ' + effect.count + ' 치유(남은 피해 ' + enemy.damage + ').');
      });
  }

  /* 해저 리바이어던 · 메두사: 이 적이 있는 장소의 범람 한 단계(못 올리면 알림). */
  function effectFloodSelfPlace(table, seat, item) {
    const place = hereOf(table, item);
    if (place && canFlood(place)) {
      setFlood(place, (place.flood || 0) + 1);
      autoLog(table, '「' + placeWord(place) + '」의 범람을 한 단계 올렸어요(「' + nameOf(item.code) + '」).');
    } else {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 장소의 범람을 더 올릴 수 없어요. 카드대로 해 주세요.');
    }
  }

  /* 12-19 아케인 스포트라이트: 경보도(seat.alarm). */
  const HERE_WORDS = { damage: '피해', horror: '공포', alarm: '경보 +' };

  /* 12-19 균류 동굴: 이 장소의 적마다 피해를 치유. */
  function effectHealHere(table, seat, item, effect) {
    const place = hereOf(table, item);
    table.enemies
      .filter((enemy) => place && enemy.at === place.uid && enemy.damage)
      .forEach((enemy) => {
        enemy.damage = Math.max(0, enemy.damage - effect.count);
        autoLog(table, '「' + nameOf(enemy.code) + '」 — 피해 ' + effect.count + ' 치유(남은 피해 ' + enemy.damage + ').');
      });
  }

  function effectHitHere(table, seat, item, effect) {
    const place = hereOf(table, item);
    standingSeats(table)
      .filter((other) => place && other.at === place.uid)
      .forEach((other) => {
        other[effect.take] = (other[effect.take] || 0) + effect.count;
        log(table, other.name + ': 「' + nameOf(item.code) + '」 — ' + (HERE_WORDS[effect.take] || '') + ' ' + effect.count + '.');
      });
  }

  /* 라운드 끝에 단서를 채우는 장소(우주의 입구 · 위대한 도서관 · 의식 장소 …): 그 수(인원이면 곱하기 · 값이면 카드의 단서 값)보다 적을 때만 채운다. */
  function effectPlaceFill(table, seat, item, effect) {
    const place = hereOf(table, item);
    if (!place) {
      return;
    }
    const want =
      effect.count === null ? clueCount(table, MKH.data.card(place.code) || {}) : effect.count * (effect.per ? Math.max(1, table.order.length) : 1);
    if ((place.clues || 0) < want) {
      autoLog(table, '「' + placeWord(place) + '」의 단서 ' + (place.clues || 0) + ' → ' + want + '.');
      place.clues = want;
    }
  }

  function effectPlaceDoomAt(table, seat, item, effect) {
    const place = hereOf(table, item);
    if (place) {
      const by = effect.by * (effect.per ? Math.max(1, table.order.length) : 1);
      place.doom = (place.doom || 0) + by;
      autoLog(table, '「' + placeWord(place) + '」에 파멸 +' + by + ' (지금 ' + place.doom + ').');
    }
  }
