  /* ── 조각 079999_zzzzzzzzzzzzleft8.js — 검토 뒤 바로 한 카드(12-24): 떠난 장소의 적(Drawing Heat) · 토큰이 딱 n개(붉은 시계) ── */
  /* 12-24 01:20 망령 「바로 할건 바로 해」: 「적 모두 떠난 곳 …」 — 「강제 떠남 뒤」에 방금 떠난 장소의 적들. */
  EACH_REACH['떠난 곳'] = (table) => [placeOf(table, eventOf(table).from)];

  /* 붉은 시계 「충전이 정확히 n개면」. */
  IF_CHECKS.tokensExactly = (table, seat, cond, item) => ((zoneItem(seat, 'play', item.uid) || item).tokens || 0) === cond.count;
  /* 12-24 01:40 망령(검은 바람에 맞서서): 이번 라운드에 조사자 카드에 놓인 공포가 치유한 것보다 많은 조사자가 있나 —
     자산에 나눈 공포는 조사자 카드에 남지 않으니 세지 않는다. 라운드 시작 값은 05_actions nextPhase 가 적는다. */
  IF_CHECKS.roundHorrorKept = (table) => seatList(table).some((seat) => seat.horror > (seat.roundHorror || 0));
