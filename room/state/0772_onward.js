  /* ── 조각 0772_onward.js — 앞 시나리오 · 막간에서 넘어온 「다음 시나리오에서 …」(시작 손 · 자원 · 단서 · 첫 조우 카드 …) ── */

  /* 12-23 09:35 망령 「침수된 도시의 방향과 과제 … 마저 하다」: 과제에서 고른 것이 다음 시나리오를 펼 때 저절로 걸리게. 무엇이 넘어오는지는 js/guidecarry.js 의 표,
     읽는 것은 MKH.campaign.carriedInto — [{ what, seats(없으면 모두) }]. */
  function moreCards(table, seat, by) {
    if (seat.openingLeft) {
      seat.openingLeft = Math.max(0, seat.openingLeft + by);
    } else if (by > 0) {
      seat.hand.push(...openingHand(seat.deck, by));
    } else {
      seat.deck = shuffle(seat.deck.concat(seat.hand.splice(Math.max(0, seat.hand.length + by))));
    }
  }

  const ONWARD = {
    resources: (table, seat, by) => (seat.resources = Math.max(0, seat.resources + by)),
    clues: (table, seat, by) => (seat.clues += by),
    cards: moreCards,
    skills: (table, seat, by) => (seat.firstAgenda = (seat.firstAgenda || 0) + by),
    firstDraw: (table, seat, way) => (seat.firstDraw = way),
    noUpkeep: (table, seat) => (seat.noUpkeepResource = true),
    noMulligan: (table, seat) => delete seat.mulligan,
    bareStart: (table) => (table.bareStart = true),
  };

  function applyOnward(table, rows) {
    rows.forEach(({ what, seats }) => {
      const mine = seatList(table).filter((seat) => !seats || seats.includes(seat.id));
      mine.forEach((seat) => Object.keys(what).forEach((key) => ONWARD[key](table, seat, what[key])));
      if (mine.length) {
        log(
          table,
          '지난번에 정한 것 — ' +
            (mine.length === table.order.length ? '모두' : mine.map((seat) => seat.name).join(' · ')) +
            ': ' +
            MKH.guidecarry.words(what) +
            '.',
        );
      }
    });
  }

  /* 「다음 시나리오의 시작 장소를 공개할 때 단서를 놓지 않는다」 — 조사자들이 처음 선 장소. */
  function bareStartPlace(table) {
    const place = table.bareStart && placeOf(table, table.startedAt);
    if (place) {
      delete table.bareStart;
      place.clues = 0;
      log(table, '「' + placeWord(place) + '」에는 단서를 놓지 않았어요(지난번에 정한 것).');
    }
  }

  /* 첫 번째 주요사건 동안만 — 주요사건이 넘어가면 advance 가 걷는다. */
  const firstAgendaMod = (seat, key) => (['willpower', 'intellect', 'combat', 'agility'].includes(key) && seat.firstAgenda) || 0;
  const endFirstAgenda = (table) => seatList(table).forEach((seat) => delete seat.firstAgenda);

  /* 「조우 덱에서 처음으로 카드를 뽑으려 할 때 대신 내 덱에서 1장 뽑아도 된다」 — 고를 때까지 조우 덱에서 뽑지 않는다. true = 여기서 멈춘다. */
  const OWN_DRAW = '결정: 「내 덱에서 카드 1장」 카드 뽑기 1 | 「조우 카드 1장」 조우 카드 뽑기 1';

  function asksOwnDraw(table, seat) {
    if (!seat || seat.firstDraw !== 'own' || !autoOn(table)) {
      return false;
    }
    delete seat.firstDraw;
    pushDecide(table, seat, { code: seat.code, uid: '' }, { options: MKH.auto.parseSteps(OWN_DRAW)[0].options });
    log(table, '알림 — ' + seat.name + ': 첫 조우 카드 대신 자기 덱에서 1장 뽑을 수 있어요. 판 위 띠의 「결정」.');
    return true;
  }

  function firstDrawSurges(seat) {
    const surges = Boolean(seat) && seat.firstDraw === 'surge';
    if (surges) {
      delete seat.firstDraw;
    }
    return surges;
  }
