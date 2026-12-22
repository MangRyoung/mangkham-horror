  /* ── 조각 026_empty_deck.js — 빈 덱에는 카드 한 장을 섞어 넣지 못한다(FAQ 1.13) ── */
  /* 12-22 23:39 망령 「덱에 카드 1장도 없으면 섞여들어갑니다 작동 안하고 덱 맨 위(밑)에 둡니다만 작동하는 거」 · 23:46 「덱 0장이면 섞여들어갑니다는 묘지로 간다」:
     카드 한 장을 빈 조사자 덱 · 조우 덱에 섞으려 하면 버린 더미로 간다(공식 FAQ 1.13 은 플레이 중인 카드면 그 자리에 남긴다 — 망령 결정은 모두 버린 더미).
     여러 장을 한꺼번에 섞는 일 · 덱이 비어 버린 더미로 새 덱을 만드는 일 · 시나리오 세팅(덱 만들기) · 시나리오 더미는 그대로 한다.
     새 「덱에 섞기」 일도 덱에 바로 넣지 말고 mixInto 를 부른다. */

  /* 조우 덱은 비면 곧바로 버린 더미를 섞어 새 덱이 된다(규칙서) — 뽑을 때까지 미뤄 둔 그 일을 먼저 한다. 그래도 비었으면 참. */
  function encounterEmpty(table) {
    if (!table.enc.deck.length && table.enc.discard.length) {
      table.enc.deck = shuffle(table.enc.discard.splice(0));
      autoLog(table, '조우 덱이 비어 조우 버린 더미를 섞어 새 조우 덱으로 했어요.');
    }
    return !table.enc.deck.length;
  }

  /* 이미 꺼낸 카드들을 그 덱(seat 이 없으면 조우 덱)에 섞는다. 빈 덱에 한 장이면 버린 더미에 놓고 거짓. */
  function mixInto(table, seat, codes) {
    if (codes.length === 1 && (seat ? !seat.deck.length : encounterEmpty(table))) {
      const [code] = codes;
      (seat ? discardPileOf(table, seat, code) : table.enc.discard).push(code);
      log(
        table,
        '알림 — ' +
          (seat ? seat.name + '의 덱' : '조우 덱') +
          '에 카드가 한 장도 없어 「' +
          nameOf(code) +
          '」을(를) 섞지 못하고 버린 더미에 놓았어요.',
      );
      return false;
    }
    const pile = seat || table.enc;
    pile.deck = shuffle(pile.deck.concat(codes));
    return true;
  }

