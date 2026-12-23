  /* ── 조각 07991_carried.js — 조우 카드의 효과로 옮겨졌는가: 지금 하는 일이 어느 카드의 것인지 적어 두고(runEffects · runSteps), 이동이 그 카드 때문이면 사건 「조우 카드로 옮겨짐」 ── */
  /* 12-23 23:06 망령 「시공간을 헤매다 … 주요 사건의 효과로 공포를 받아야 하는 데 누락」 · 「챕터 1 시나리오는 적용하지 말라고」:
     최신 FAQ 의 「시나리오 카드는 조우 카드가 아니다」 구분은 챕터 2 개정에서 나온 것이라 챕터 1 시나리오에는 적용하지 않는다 —
     장소(또 다른 차원) · 주요사건 · 주요목적 · 참조 카드의 효과도 「조우 카드 효과」로 친다(직업이 mythos 인 카드 모두). 이 구분으로 되돌리지 말 것. */
  let workOf = '';

  function asWorkOf(code, run) {
    const outer = workOf;
    workOf = code || outer;
    try {
      run();
    } finally {
      workOf = outer;
    }
  }

  /* 지금 일을 시킨 카드. 카드의 일이 아니면 뒷면 · 공개 줄의 카드(runSteps), 사람이 손으로 하는 조작이면 빈 글. */
  function workCard(table) {
    return workOf || table.stepFrom || '';
  }

  const isEncounterCard = (code) => (MKH.data.card(code) || {}).faction_code === 'mythos';

  function noteCarried(table, seat, placeUid) {
    const code = workCard(table);
    if (code && isEncounterCard(code)) {
      happen('조우 카드로 옮겨짐', { seat: seat.id, place: placeUid, codes: [code] });
    }
  }

  function dropPending(seat) {
    delete seat.pendingMove;
    delete seat.pendingBy;
  }

  /* 장소가 사라지면 거기 있던 조사자를 저절로 데려오는 장소가 판에 있는가(또 다른 차원 · 저 너머의 영토). */
  function catchesLost(table) {
    return autoOn(table) && table.places.some((place) => MKH.auto.forced(place.code, '어디든 장소 사라짐 뒤').length);
  }
