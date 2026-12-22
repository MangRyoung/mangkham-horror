  /* ── 조각 0755_bagbook.js — 혼돈 주머니 내역: 토큰이 언제 왜 들어가고 나갔는지 ── */
  /* 12-23 01:39 망령 「토큰 언제 들어갔는 지 내역도」: 조작 하나마다 앞뒤의 토큰 수(주머니 · 뽑은 것 · 옆에 둔 것 · 봉인한 것)를 견줘 늘거나 준 것만 table.bagBook 에
     [{ token, by, why, at, round, camp }] 로 적는다 — 뽑고 돌려놓는 것 · 봉인은 수가 같아 안 적힌다. 축복 · 저주는 뽑을 때마다 빠지는 토큰이라 뺀다.
     camp 는 「캠페인이 끝날 때까지」의 것(table.campaignBag) — 끝내기 창이 진행 기록에 같이 적는다. */
  const BOOK_KEEP = 80;

  function countInto(counts, tokens, by = 1) {
    (tokens || []).filter((token) => !SINGLE_USE_TOKENS.includes(token)).forEach((token) => (counts[token] = (counts[token] || 0) + by));
  }

  /* 카드 · 장소 · 적 · 판정에 봉인한 토큰(어느 깊이에 있든 이름이 sealed 인 목록). */
  function countSealed(counts, node) {
    Object.entries(node || {}).forEach(([key, value]) => {
      if (key === 'sealed' && Array.isArray(value)) {
        countInto(counts, value);
      } else if (value && typeof value === 'object') {
        countSealed(counts, value);
      }
    });
  }

  function tokenCounts(table) {
    const counts = {};
    [table.bag, table.drawn, table.sideTokens].forEach((tokens) => countInto(counts, tokens));
    countInto(counts, table.fakeTokens, -1);
    countSealed(counts, table);
    return counts;
  }

  function sameBag(before, after) {
    return [before.bag, before.drawn].join() === [after.bag, after.drawn].join();
  }

  function bookLines(before, after, why) {
    const [had, has] = [tokenCounts(before), tokenCounts(after)];
    const kept = (table, token) => (table.campaignBag || {})[token] || 0;
    const tokens = Array.from(new Set(Object.keys(had).concat(Object.keys(has))));
    return tokens
      .map((token) => {
        const by = (has[token] || 0) - (had[token] || 0);
        const camp = kept(after, token) !== kept(before, token);
        return Object.assign({ token, by, why, at: Date.now(), round: after.round }, camp ? { camp: true } : {});
      })
      .filter((line) => line.by);
  }

  function bookBag(before, after, why) {
    if (!sameBag(before, after)) {
      const lines = bookLines(before, after, why);
      after.bagBook = lines.length ? (after.bagBook || []).concat(lines).slice(-BOOK_KEEP) : after.bagBook || [];
    }
  }

  /* 펼 때의 세팅 일 하나 + 그 일이 바꾼 토큰 적기. */
  function bookedStep(table, step) {
    const before = { bag: table.bag.slice(), drawn: table.drawn.slice(), campaignBag: Object.assign({}, table.campaignBag) };
    SETUP_STEPS[step.op](table, step);
    bookBag(before, table, '시나리오 준비에서');
  }

