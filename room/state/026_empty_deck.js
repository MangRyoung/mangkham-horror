  /* ── 조각 026_empty_deck.js — 빈 덱에는 카드 한 장을 섞어 넣지 못한다(FAQ 1.13) ── */
  /* 12-22 23:39 망령 「덱에 카드 1장도 없으면 섞여들어갑니다 작동 안하고 덱 맨 위(밑)에 둡니다만 작동하는 거」 = 공식 FAQ 1.13
     (23:46 「덱 0장이면 섞여들어갑니다는 묘지로 간다」로 잠시 모두 버린 더미에 두었다가, 23:59 「공식대로 해줘」로 정함):
     카드 효과로 한 장을 빈 조사자 덱 · 조우 덱에 섞어 넣을 수 없다. 사건 · 재앙처럼 처리 뒤 버리는 카드는 버리고, 그 밖의 카드는 있던 곳에 남는다.
     여러 장을 한꺼번에 섞는 일 · 덱이 비어 버린 더미로 새 덱을 만드는 일 · 시나리오 세팅(덱 만들기) · 시나리오 더미는 그대로 한다. */

  /* 조우 덱은 비면 곧바로 버린 더미를 섞어 새 덱이 된다(규칙서) — 뽑을 때까지 미뤄 둔 그 일을 먼저 한다. 그래도 비었으면 참. */
  function encounterEmpty(table) {
    if (!table.enc.deck.length && table.enc.discard.length) {
      table.enc.deck = shuffle(table.enc.discard.splice(0));
      autoLog(table, '조우 덱이 비어 조우 버린 더미를 섞어 새 조우 덱으로 했어요.');
    }
    return !table.enc.deck.length;
  }

  /* 이 카드들을 그 덱(seat 이 없으면 조우 덱)에 섞어 넣지 못하면 참 — 알림에 적는다. 부르는 쪽은 카드를 꺼내기 전에 묻고, 참이면 그 자리에 둔다. */
  function mixBarred(table, seat, codes) {
    if (codes.length !== 1 || !(seat ? !seat.deck.length : encounterEmpty(table))) {
      return false;
    }
    noteLog(
      table,
      '알림 — ' +
        (seat ? seat.name + '의 덱' : '조우 덱') +
        '에 카드가 한 장도 없어 「' +
        nameOf(codes[0]) +
        '」을(를) 섞어 넣지 못해요(FAQ 1.13 — 덱 맨 위 · 맨 밑에 놓는 것은 돼요).',
    );
    return true;
  }

