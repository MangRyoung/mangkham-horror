  /* ── 조각 079999_zzbreach.js — 혼돈의 손아귀에서: 장소에 쌓이는 균열 · 침습 ── */
  /* 12-23 03:34 망령 「시나리오 특수 기믹 있는거 그 외 있으면 정비 해두고」: 장소의 표시 토큰(place.marks)을 늘리는 일은 모두 addMarks 한 벌로.
     지금 주요사건에 「침습: 3 균열」이 있으면 한 개씩 놓고, 가득 찬 장소에는 놓는 대신 침습이 일어난다. */
  const markRule = (table) => MKH.auto.incursion(table.agenda.codes[table.agenda.at] || '');

  /* 장소의 표시 토큰을 부르는 이름. */
  function markWord(table, place) {
    const own = [place].concat(table.agendaSide || []).map((one) => (one ? MKH.auto.cardMarkName(one.code) : ''));
    return (markRule(table) || { name: own.find(Boolean) || MKH.auto.markName(table.ref) || '표시 토큰' }).name;
  }

  function addMarks(table, seat, place, by) {
    const rule = by > 0 && autoOn(table) ? markRule(table) : null;
    if (!rule) {
      place.marks = Math.max(0, (place.marks || 0) + by);
      autoLog(table, '「' + placeWord(place) + '」 — ' + markWord(table, place) + ' ' + place.marks + '개.');
      tellMarked(seat, place, by);
      return;
    }
    Array.from({ length: by }).forEach(() => addBreach(table, seat, place, rule));
  }

  /* 「그 장소에 균열이 놓인 뒤」(애닛 메이슨)를 부른다. */
  function tellMarked(seat, place, count) {
    if (count > 0) {
      happen('장소 표시', { seat: seat ? seat.id : '', place: place.uid, count });
    }
  }

  function addBreach(table, seat, place, rule) {
    if ((place.marks || 0) >= rule.limit) {
      incur(table, seat, place);
      return;
    }
    place.marks = (place.marks || 0) + 1;
    autoLog(table, '「' + placeWord(place) + '」 — ' + rule.name + ' ' + place.marks + '개' + (place.marks >= rule.limit ? '(가득 참).' : '.'));
    tellMarked(seat, place, 1);
  }

  /* 침습: 균열을 모두 없애고 → 파멸 1 → 이어진 장소마다 균열 1(가득 찬 곳은 이어서 침습). 이번 단계에 침습이 일어난 장소에는 다른 침습의 균열이 놓이지 않는다. */
  function incur(table, seat, place) {
    const now = table.round + ':' + table.phase;
    const rule = markRule(table) || { name: '균열', limit: Infinity };
    place.marks = 0;
    place.doom = (place.doom || 0) + 1;
    place.incursed = now;
    autoLog(table, '침습 — 「' + placeWord(place) + '」의 ' + rule.name + '을 모두 없애고 파멸 1을 놓았어요. 이어진 장소마다 ' + rule.name + ' 1.');
    neighbors(table, place)
      .filter((other) => !isVoid(other))
      .forEach((other) => other.incursed !== now && addBreach(table, seat, other, rule));
  }

  /* 창의 단추로 손수 — 카드 글이 침습을 일으킬 때. */
  function incurByHand(table, uid) {
    const place = placeOf(table, uid);
    if (place) {
      log(table, '「' + placeWord(place) + '」에서 침습을 처리했어요(손으로).');
      incur(table, table.seats[table.active] || null, place);
    }
  }

  CARD_EFFECTS.incur = (table, seat, item, effect) => {
    const place = effect.mine ? placeOf(table, seat.at) : hereOf(table, item);
    if (place) {
      incur(table, seat, place);
    }
  };
