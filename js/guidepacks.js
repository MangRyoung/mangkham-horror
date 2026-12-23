/* 캠페인 안내의 탐험 물자(잊힌 시대) 차례 — js/guiderun.js 가 부른다. 화면은 room/packview.js.
   12-23 14:38 망령 「손으로 남은거 못해본 것 다 해봐」 · 16:55 보급품: 사기(shop) · 비상식량 나눠 먹기(meal) · 약품 먹이기(dose) · 휘발유 쓰기(spent).
   전에는 휘발유가 없을 때의 「기름 부족」이 나오지 않았고, 중독이 두 장이면 약품 하나로 둘 다 나았고, 「돌아온」 판의 재보급 경험치를 세지 않았다. */
MKH.guidepacks = (function () {
  const effects = MKH.guideeffects;
  const list = (value) => (Array.isArray(value) ? value : []);

  /* 그 물건을 가진 것마다 한 줄 [{ seat, one(적힌 글) }] — first(쓰는 사람)의 것부터, 다음은 많이 가진 사람부터. */
  function owned(walk, ask, first = '') {
    const packs = walk.ctx.seats.map((seat) => ({
      seat: seat.id,
      own: walk.state.supplies(ask.section, seat.id).filter((one) => one.startsWith(ask.name)),
    }));
    packs.sort((left, right) => Number(right.seat === first) - Number(left.seat === first) || right.own.length - left.own.length);
    return packs.flatMap(({ seat, own }) => own.map((one) => ({ seat, one })));
  }

  /* 하나 쓰고 낸 사람을 돌려준다. */
  function spendOne(walk, ask, eater) {
    const [given] = owned(walk, ask, eater);
    if (!given) {
      return '';
    }
    const left = walk.state.supplies(ask.section, given.seat).slice();
    left.splice(left.indexOf(given.one), 1);
    effects.changeSupplies(walk, given.seat, ask.section, left, { lose: given.one, told: true });
    return given.seat;
  }

  const lacking = (ask) => list(ask.choices).find((choice) => choice.boolCondition === false);

  /* 비상식량: 모두 하나씩. 모자라면 굶을 조사자를 고른다(다 고를 때까지 쓰지 않는다). */
  function share(walk, ask, input, follow) {
    const key = walk.keyFor('checks');
    const seats = walk.ctx.seats.map((seat) => seat.id);
    const total = owned(walk, ask).length;
    const short = Math.max(0, seats.length - total);
    /* 하나도 없으면 고를 것 없이 모두 굶는다. */
    const hungry = total
      ? list(walk.answers[key])
          .filter((id) => seats.includes(id))
          .slice(0, short)
      : seats;
    const done = hungry.length === short;
    const rows = seats.map((id) => ({ id, hungry: hungry.includes(id), from: done && !hungry.includes(id) ? spendOne(walk, ask, id) : '' }));
    walk.push({ kind: 'meal', key, name: ask.name, total, short, done, rows, left: owned(walk, ask).length });
    walk.wait(!done);
    if (done && hungry.length && lacking(ask)) {
      follow(walk, lacking(ask), Object.assign({}, input, { seats: hungry }));
    }
  }

  /* 휘발유: 아무나 하나를 꼭 쓴다. 없으면 모자랄 때의 글. */
  function mustSpend(walk, ask, input, follow) {
    const total = owned(walk, ask).length;
    const enough = total >= ask.min;
    const from = enough ? Array.from({ length: ask.min }, () => spendOne(walk, ask, '')) : [];
    walk.push({ kind: 'spent', name: ask.name, from, left: total - from.length });
    if (!enough && lacking(ask)) {
      follow(walk, lacking(ask), input);
    }
  }

  /* 약품: 하나마다 「중독」 한 장. 누구에게 먹일지 조사자를 눌러 고른다. */
  function dose(walk, ask) {
    const key = walk.keyFor('dose');
    const given = walk.answers[key] || {};
    const used = list(ask.choices).find((choice) => choice.boolCondition);
    const cures = list(used && used.effects)
      .filter((effect) => effect.type === 'remove_card')
      .map((effect) => effect.card);
    const total = owned(walk, ask).length;
    let left = Math.min(total, ask.max === undefined ? total : ask.max);
    const rows = walk.ctx.seats.map((seat) => {
      const n = Math.min(left, given[seat.id] || 0);
      left -= n;
      return { id: seat.id, n, sick: cures.reduce((sum, code) => sum + walk.copies(seat, code), 0) };
    });
    walk.push({ kind: 'dose', key, name: ask.name, total, left, rows });
    rows.forEach((row) =>
      Array.from({ length: row.n }).forEach(() => {
        spendOne(walk, ask, row.id);
        cures.forEach((code) => effects.dropOne(walk, row.id, code));
      }),
    );
  }

  function use(walk, ask, input, follow) {
    if (ask.investigator === 'all') {
      share(walk, ask, input, follow);
    } else if (ask.min) {
      mustSpend(walk, ask, input, follow);
    } else {
      dose(walk, ask);
    }
  }

  /* 물자 사기: 조사자마다 점수(「돌아온」 판은 경험치로 바꾼 점수를 더해)로 산다. had = 전부터 배낭에 있던 것. */
  function shop(walk, ask) {
    const key = walk.keyFor('shop');
    const given = walk.answers[key] || {};
    const base = ask.points[Math.min(walk.ctx.seats.length, ask.points.length) - 1];
    const spent = (own) => ask.supplies.reduce((sum, supply) => sum + supply.cost * (own[supply.id] || 0), 0);
    const rows = walk.ctx.seats.map((seat) => {
      const own = given[seat.id] || {};
      const points = base + (ask.special_xp ? effects.purse(walk, ask.special_xp, seat.id) : 0);
      return { id: seat.id, own, points, left: points - spent(own), had: walk.state.supplies(ask.section, seat.id).slice() };
    });
    walk.push({ kind: 'shop', key, rows, goods: ask.supplies });
    rows.forEach((row) =>
      ask.supplies.forEach((supply) =>
        Array.from({ length: row.own[supply.id] || 0 }).forEach(() =>
          effects.changeSupplies(walk, row.id, ask.section, walk.state.supplies(ask.section, row.id).concat(supply.name), {
            gain: supply.name,
            told: true,
          }),
        ),
      ),
    );
  }

  return { use, shop };
})();
