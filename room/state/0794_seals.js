  /* ── 조각 0794_seals.js — 봉인: 주머니에서 골라 어느 카드에든 올리고, 풀면 주머니로 · 판정에 올린 카드의 봉인 ── */
  /* 12-22 22:49 망령 「봉인은 주머니에서 찾아서 봉인하고 해제해서 되돌려놓을 수도 있어야 하고」: 봉인할 수 있는 자리를 모두 같은 이름(가리키는 말)으로 —
     조사자 · 장소 · 적 · 주요사건/목적(0798_manual_hands SPOT_THINGS)에 더해 영역의 카드 · 장소에 붙은 카드 · 적/자산에 붙은 카드 · 판정에 올린 카드. */
  const splitRef = (id) => {
    const at = id.lastIndexOf('|');
    return [id.slice(0, at), id.slice(at + 1)];
  };

  const SEAL_SPOTS = {
    card: (table, id) => sealCards(table).find((item) => item.uid === id),
    laid: (table, id) => {
      const [uid, index] = splitRef(id);
      const place = placeOf(table, uid);
      return place && (place.attach || [])[index] ? attachedEntry(place, Number(index)) : null;
    },
    held: (table, id) => {
      const [target, index] = splitRef(id);
      const host = cardHost(table, target);
      return host && (host.attached || [])[index];
    },
    commit: (table, id) => commitSeal(table, ...splitRef(id)),
  };

  /* 조사자 영역 · 주요사건 옆 · 주요사건/목적에 붙은 카드. */
  function sealCards(table) {
    return seatList(table)
      .flatMap((seat) => seat.play.concat(seat.threat))
      .concat(
        table.agendaSide || [],
        threadDecks(table).flatMap((name) => table[name].attached || []),
      );
  }

  /* 판정에 올린 카드의 봉인은 test.seals([{ seat, code, sealed }])에 — 올린 카드는 손 번호 · 번호뿐이라 토큰을 둘 자리가 없다. */
  function commitSeal(table, seatId, code) {
    const seals = (table.test || {}).seals || [];
    return seals.find((entry) => entry.seat === seatId && entry.code === code) || null;
  }

  /* 봉인된 토큰이 있는 자리 모두(혼돈 주머니 창의 「판 위의 토큰」 — 어디에 봉인했든 여기서 찾아 푼다). */
  function sealedRefs(table) {
    const attached = (list, head) =>
      (list || []).map((entry, index) => [head + '|' + index, entry]).filter(([, entry]) => (entry.sealed || []).length);
    const hosts = table.enemies
      .map((enemy) => ['enemy:' + enemy.uid, enemy])
      .concat(seatList(table).flatMap((seat) => seat.play.map((item) => [seat.id + ':' + item.uid, item])));
    return thingRefs(table)
      .concat(
        sealCards(table).map((item) => 'card:' + item.uid),
        table.places.flatMap((place) => attached(place.attach, 'laid:' + place.uid)).map(([ref]) => ref),
        hosts.flatMap(([target, host]) => attached(host.attached, 'held:' + target)).map(([ref]) => ref),
        ((table.test || {}).seals || []).map((entry) => 'commit:' + entry.seat + '|' + entry.code),
      )
      .filter((ref) => ((thingAt(table, ref) || {}).sealed || []).length);
  }

  /* 토큰을 판정에 올린 카드에 봉인할 자리(없으면 만든다). 카드가 지금 올라가 있을 때만. */
  function openCommitSeal(table, ref) {
    if (!ref.startsWith('commit:') || !table.test) {
      return;
    }
    const [seatId, code] = splitRef(ref.slice('commit:'.length));
    if (!commitSeal(table, seatId, code) && committedCards(table).some(([seat, one]) => seat.id === seatId && one === code)) {
      table.test.seals = (table.test.seals || []).concat({ seat: seatId, code, sealed: [] });
    }
  }

  /* 주머니의 토큰 하나를 그 자리에. 올린 카드의 「모두 …이면」(끈기 — 카드 2장)은 마지막 토큰이 올라갈 때 한 번. */
  function sealAt(table, ref, token) {
    openCommitSeal(table, ref);
    const thing = thingAt(table, ref);
    const at = table.bag.indexOf(token);
    if (!thing || at < 0) {
      return;
    }
    table.bag.splice(at, 1);
    thing.sealed = (thing.sealed || []).concat(token);
    log(table, thingWord(table, ref) + '에 혼돈 토큰(' + tokenName(token) + ')을 봉인했어요(주머니에서 뺌).');
    if (ref.startsWith('commit:')) {
      rewardSeal(table, thing);
    }
  }

  function rewardSeal(table, entry) {
    const rule = MKH.auto.commitSeal(entry.code);
    if (!rule || !rule.good.length || entry.paid || entry.sealed.length !== rule.max || !entry.sealed.every((token) => rule.good.includes(token))) {
      return;
    }
    entry.paid = true;
    const seat = table.seats[entry.seat];
    autoLog(table, seat.name + ': 「' + nameOf(entry.code) + '」 — 봉인한 토큰이 모두 맞아 효과를 받았어요.');
    runEffects(table, seat, { code: entry.code }, rule.effects);
  }

  /* 올린 카드에 한꺼번에 봉인: 좋은 것('good' — 구문에 적힌 차례) 또는 가장 나쁜 것('bad'). 이미 봉인한 것은 두고 남은 자리만. */
  function sealPicks(table, code, seatId, kind) {
    const rule = MKH.auto.commitSeal(code);
    if (!rule || !table.test) {
      return [];
    }
    const left = rule.max - ((commitSeal(table, seatId, code) || {}).sealed || []).length;
    const worth = (token) => (kind === 'good' ? -rule.good.indexOf(token) : -tokenValue(table, token).value);
    return table.bag
      .filter((token) => !rule.except.includes(token) && (kind !== 'good' || rule.good.includes(token)))
      .sort((one, other) => (worth(other) || 0) - (worth(one) || 0))
      .slice(0, left);
  }

  function sealMany(table, ref, kind) {
    const [seatId, code] = splitRef(ref.slice('commit:'.length));
    sealPicks(table, code, seatId, kind).forEach((token) => sealAt(table, ref, token));
  }

  /* 올린 카드의 봉인을 모두 풀어 주머니로: 카드를 내리면 그 카드 것만, 판정이 끝나면(returnTokens) 전부. */
  function freeCommitSeals(table, seatId = '', code = '') {
    const test = table.test || {};
    const mine = (entry) => !code || (entry.seat === seatId && entry.code === code);
    const freed = (test.seals || []).filter(mine);
    freed.forEach((entry) => {
      const count = entry.sealed.length;
      freeSeals(table, entry);
      if (count) {
        log(table, '「' + nameOf(entry.code) + '」의 봉인이 풀려 토큰 ' + count + '개가 주머니로 돌아갔어요.');
      }
    });
    if (freed.length) {
      test.seals = test.seals.filter((entry) => !mine(entry));
    }
  }

  /* 봉인한 토큰을 풀어 지금 판정의 공개된 토큰으로 쓴다(어느 자리의 것이든). 나온 토큰이 하는 일(고대 표식 …)도 그대로. */
  function spendSeal(table, ref, index) {
    const thing = thingAt(table, ref);
    const [token] = thing && table.test ? (thing.sealed || []).splice(index, 1) : [];
    if (!token) {
      return;
    }
    log(table, thingWord(table, ref) + '에 봉인한 토큰(' + tokenName(token) + ')을 풀어 판정에 썼어요.');
    resolveToken(table, token);
  }

  /* 판정 띠에서 풀어 쓸 수 있는 봉인: 구문 「봉인 풀어 쓰기」 카드(같은 장소)와 판정하는 조사자에게 봉인된 토큰. */
  function sealsToSpend(table) {
    const tester = table.seats[table.test.seat];
    const near = seatList(table).filter((seat) => seat.id === tester.id || (tester.at && seat.at === tester.at));
    const cards = near.flatMap((seat) => seat.play.filter((item) => MKH.auto.sealUse(item.code)).map((item) => 'card:' + item.uid));
    return cards
      .concat('seat:' + tester.id)
      .flatMap((ref) => (thingAt(table, ref).sealed || []).map((token, index) => ({ ref, index, token, where: thingWord(table, ref) })));
  }

  /* 봉인 창에 보일 것: 이름 · 봉인한 토큰 · 카드 글의 한도와 맞는 토큰 · 한 번에 봉인하는 단추. */
  function sealSheet(table, ref) {
    openCommitSeal(table, ref);
    const thing = thingAt(table, ref) || {};
    const onCommit = ref.startsWith('commit:');
    const rule = !thing.code ? null : onCommit ? MKH.auto.commitSeal(thing.code) : MKH.auto.seal(thing.code);
    const except = (rule && rule.except) || [];
    const only = rule && rule.tokens;
    const full = Boolean(rule && rule.max && (thing.sealed || []).length >= rule.max);
    return {
      name: thingWord(table, ref) || '이 카드는 이제 판에 없어요',
      sealed: thing.sealed || [],
      max: rule ? rule.max : 0,
      fits: (token) => !full && (only ? only.includes(token) : !except.includes(token)),
      quick: onCommit && rule && !full ? quickSeals(table, thing, rule) : [],
      note: onCommit
        ? '카드를 내리거나 판정이 끝나면 봉인이 저절로 풀려 주머니로 돌아가요.'
        : '카드가 판을 떠나면 봉인이 풀려 주머니로 돌아가요. 푸는 것은 이 창 · 카드 창 · 혼돈 주머니 창 어디서나 돼요.',
    };
  }

  function quickSeals(table, entry, rule) {
    const words = (picks) => picks.map(tokenName).join(' · ');
    const good = sealPicks(table, entry.code, entry.seat, 'good');
    const bad = sealPicks(table, entry.code, entry.seat, 'bad');
    const all = entry.sealed.concat(good);
    const pays = all.length === rule.max && all.every((token) => rule.good.includes(token));
    return (
      rule.good.length ? [['good', pays ? '카드 효과를 받는 토큰으로 — ' + words(good) : '카드 효과를 받을 토큰이 모자라요', pays]] : []
    ).concat([['bad', '가장 나쁜 토큰으로 — ' + words(bad), bad.length > 0]]);
  }
