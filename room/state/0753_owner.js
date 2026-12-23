  /* ── 조각 0753_owner.js — 소유자 없는 카드: 덱에 들지 않은 이야기 자산은 판을 떠나거나 버려지면 게임에서 뺀다 ── */
  /* 12-23 00:57 망령 「'소유권이 없는 카드는 플레이어의 플레이 영역을 벗어날 때 게임에서 제거된다' … 덱에 추가되지 않고 일시적으로 플레이 영역이나 손에 들어오는
     모든 시나리오의 이야기 자산은 플레이 영역을 벗어나거나 버린 카드 더미로 갈 때 대신 게임에서 제거됨」(던위치 승객이 내 버린 더미로 가던 것).
     버리는 길이 여럿이라 길마다 고치지 않고, 한 조작이 끝날 때(table.js change) 조사자의 더미에 새로 들어온 그런 카드를 걷는다.
     카드에 제 갈 곳이 적힌 것(「판을 떠나면 조우 덱에 섞는다」 …)은 그 일이 먼저 끝난 뒤라 여기 남지 않는다. */
  const STORY_KINDS = ['asset', 'event', 'skill'];

  function isStoryCard(code) {
    const card = MKH.data.card(code) || {};
    return STORY_KINDS.includes(card.type_code) && Boolean(card.encounter_code) && !isWeakness(code);
  }

  /* 조사자의 카드인가: 덱에 있던 것(seat.owned — 이야기 카드만 적는다)이면 그의 것. 이 칸이 없던 때 편 탁자는 덱에 들 수 있는 카드(장수 제한이 있는 카드)를 그의 것으로 본다. */
  function isUnowned(seat, code) {
    return isStoryCard(code) && !(seat.owned ? seat.owned.includes(code) : (MKH.data.card(code) || {}).deck_limit);
  }

  function ownCards(seat, codes) {
    const fresh = Array.from(new Set(codes)).filter((code) => isStoryCard(code) && !(seat.owned || []).includes(code));
    if (fresh.length) {
      seat.owned = (seat.owned || []).concat(fresh);
    }
  }

  const copiesIn = (codes, code) => codes.filter((one) => one === code).length;

  /* 판(조사자 영역 · 장소 · 적 · 카드에 붙은 것)에 놓인 그 카드의 장수. */
  function standingCount(table, code) {
    const attached = (list) => (list || []).map((entry) => entry.code || entry);
    const zones = seatList(table).flatMap((seat) => seat.play.concat(seat.threat).flatMap((item) => [item.code].concat(attached(item.attached))));
    const board = table.places.flatMap((place) => attached(place.attach)).concat(table.enemies.flatMap((enemy) => attached(enemy.attached)));
    return zones.concat(board).filter((one) => sameFace(one, code)).length;
  }

  function dropUnowned(before, after) {
    if (!before || !before.seats || !autoOn(after)) {
      return;
    }
    seatList(after).forEach((seat) => {
      const was = before.seats[seat.id];
      if (was) {
        ownCards(seat, was.deck);
        purgeUnowned(before, after, seat, was);
        ownCards(seat, seat.deck);
      }
    });
  }

  /* 버린 더미에 새로 들어온 것은 모두, 손 · 덱에 들어온 것은 판에서 온 것만(시나리오가 손에 쥐여 주거나 덱에 섞어 준 카드는 그대로). */
  function purgeUnowned(before, after, seat, was) {
    const piles = [
      [seat.discard, was.discard, true],
      [seat.hand, was.hand, false],
      [seat.deck, was.deck, false],
      [after.enc.discard, before.enc.discard, false],
    ];
    piles.forEach(([pile, old, always]) => {
      Array.from(new Set(pile))
        .filter((code) => isUnowned(seat, code))
        .forEach((code) => {
          const came = copiesIn(pile, code) - copiesIn(old, code);
          const left = heldCount(before, code) - heldCount(after, code);
          takeOut(after, seat, pile, code, always ? came : Math.min(came, left));
        });
    });
  }

  function heldCount(table, code) {
    return seatList(table)
      .flatMap((seat) => seat.play.concat(seat.threat))
      .filter((item) => item.code === code).length;
  }

  function takeOut(table, seat, pile, code, count) {
    for (let done = 0; done < count; done += 1) {
      pile.splice(pile.lastIndexOf(code), 1);
      seat.removed = (seat.removed || []).concat(code);
      autoLog(table, '「' + nameOf(code) + '」 — ' + seat.name + '의 덱에 든 카드가 아니라 게임에서 뺐어요.');
    }
  }

  /* 쓰러지거나 후퇴한 조사자가 조종하던 이야기 자산: 카드 글에 따라 갈 곳이 갈려(판을 떠남 · 다른 조사자에게) 탁자가 치우지 않고 알린다. */
  function noteLeftBehind(table, seat) {
    /* 「강제 쓰러짐 뒤」가 적힌 카드는 제 줄이 넘겨준다. */
    const left = seat.play.filter((item) => isUnowned(seat, item.code) && !MKH.auto.forced(item.code, '쓰러짐 뒤').length);
    if (left.length) {
      log(
        table,
        '알림 — ' +
          seat.name +
          '이(가) 조종하던 ' +
          left.map((item) => '「' + nameOf(item.code) + '」').join(' · ') +
          '은(는) 조사자와 함께 판을 떠나요. 카드를 눌러 버리거나, 카드 글이 다르면 「옮기기…」로 넘겨 주세요.',
      );
    }
  }
