  /* ── 조각 07999_piles.js — 여러 장을 한 번에 옮기기 ── */
  /* 12-23 더미 창에서 고른 카드들(room/table/035_piles.js)을 고른 차례대로 옮긴다. 맨 위에 놓을 때는 1번이 맨 위가 되게 뒤에서부터.
     앞 카드가 빠지면 뒤 카드의 자리 번호가 달라지니 한 장마다 따라간다. */
  const PILE_OF = {
    aside: (table) => table.aside,
    victory: (table) => table.victory,
    deck: (table) => table.enc.deck,
    discard: (table) => table.enc.discard,
    pursuit: (table) => table.pursuit || [],
    pile: (table, src) => pileOf(table, src.name),
    seatHand: (table, src) => table.seats[src.seat].hand,
    seatDiscard: (table, src) => table.seats[src.seat].discard,
    seatDeck: (table, src) => table.seats[src.seat].deck,
  };

  const samePile = (one, other) => one.from === other.from && one.name === other.name && one.seat === other.seat;

  const codeAt = (pile, index) => (pile[index] || {}).code || pile[index];

  /* 한 장(moved)이 빠진 뒤 other 의 새 자리. 같은 더미에 다시 들어갔으면(before === after) 맨 위 · 맨 밑 · 섞기에 따라. */
  function followSpot(other, moved, before, after, dest) {
    const down = other.index > moved.index ? -1 : 0;
    const top = after === before && dest.endsWith('Top') ? 1 : 0;
    return other.index + down + top;
  }

  function moveCards(table, list, dest, arg) {
    const queue = list.map((src) => Object.assign({}, src));
    if (dest.endsWith('Top')) {
      queue.reverse();
    }
    while (queue.length) {
      const src = queue.shift();
      const pile = PILE_OF[src.from];
      const now = pile(table, src);
      const before = now.length;
      /* 섞였거나 그새 남이 옮겼으면 자리가 뜻이 없으니 같은 카드를 찾는다. 없으면 건너뛴다. */
      if (codeAt(now, src.index) !== src.code) {
        src.index = now.findIndex((one, index) => codeAt(now, index) === src.code);
      }
      if (src.index >= 0) {
        moveCard(table, src, dest, arg);
        const after = pile(table, src).length;
        queue
          .filter((other) => samePile(other, src))
          .forEach((other) => {
            other.index = followSpot(other, src, before, after, dest);
          });
      }
    }
  }

