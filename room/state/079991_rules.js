  /* ── 조각 079991_rules.js — 「…에 있는 동안」의 규칙: 막기 · 비용 · 행동 더 · 난이도 · 토큰 · 적이 다니는 길(구문 「늘 …」의 js/auto/01_effects_world_rest.js SEAT_RULE_PARTS) ── */
  /* 12-22 10:50 망령 「차례대로 전부」: 장소 · 재앙 · 주요사건/목적 · 적의 「…에 있는 동안 자산을 낼 수 없다 · 조사에 행동 1 더 · 의지로 조사한다」. 자동 처리를 끄면 아무것도 막지 않는다. */
  function seatRules(table, seat, rule) {
    if (!seat || !autoOn(table)) {
      return [];
    }
    const has = (part) => part.rule === rule;
    return alwaysNow(table)
      .filter(({ line }) => line.parts.some(has))
      .filter((entry) => reachesSeat(table, entry, seat) && alwaysHolds(table, entry, seat))
      .flatMap(({ source, line }) => line.parts.filter(has).map((part) => ({ source, part })));
  }

  const ruleSum = (table, seat, rule) =>
    seatRules(table, seat, rule).reduce((sum, { source, part }) => sum + (part.count ? alwaysAmount(table, source, part, seat) : part.by), 0);

  /* 그 일을 막는 카드 { code, act } — 없으면 undefined. */
  function ruleBan(table, seat, act) {
    const found = seatRules(table, seat, '못 함').find(({ part }) => part.bans.includes(act));
    const held = !found && seat && autoOn(table) && heldBlock(seat, '못 함 ' + act);
    return found ? { code: found.source.code, act } : held ? { code: held, act } : undefined;
  }

  function ruleBarred(table, seat, act, words) {
    const ban = ruleBan(table, seat, act);
    if (ban) {
      log(table, '알림 — ' + seat.name + ': 「' + nameOf(ban.code) + '」 때문에 ' + words + '.');
    }
    return Boolean(ban);
  }

  /* 그 조사자가 피해(damage) · 공포(horror)를 치유할 수 없는가. */
  function healBarred(table, seat, kind) {
    return ruleBarred(table, seat, TAKE_WORDS[kind] + ' 치유', TAKE_WORDS[kind] + '을(를) 치유할 수 없어요');
  }

  /* ── 카드 내기 · 비용 ── */
  const PLAY_BANS = {
    내기: () => true,
    '자산 내기': (card) => card.type_code === 'asset',
    '이벤트 내기': (card) => card.type_code === 'event',
    '신속 내기': (card) => isFast(card),
  };

  /* 손에 들거나 위협 영역에 둔 약점의 「자산 내기 막기 · 이벤트 내기 막기」(그 카드 자신은 막지 않는다). */
  const PLAY_BLOCKS = { asset: '자산 내기 막기', event: '이벤트 내기 막기' };

  function heldPlayBan(table, seat, code) {
    const what = PLAY_BLOCKS[(MKH.data.card(code) || {}).type_code];
    const by = what && autoOn(table) ? heldBlock(seat, what) : '';
    return by === code ? '' : by;
  }

  function playBan(table, seat, code) {
    const card = MKH.data.card(code) || {};
    const shuts = (ban) => (PLAY_BANS[ban] ? PLAY_BANS[ban](card) : ban.startsWith('내기 특성 ') && traitsFit(code, ban.slice(6).split('|')));
    const found = seatRules(table, seat, '못 함').find(({ part }) => part.bans.some(shuts));
    return found
      ? found.source.code
      : heldPlayBan(table, seat, code) || roleBan(table, seat, code) || oddBar(table, seat, code, ODD_PLAY) || kindBanned(table, seat, code);
  }

  /* 못 내는 까닭 한 줄(카드 창의 붉은 줄과 기록 줄이 같이 쓴다) — 막는 카드 또는 카드에 적힌 장수 한도(0754_limits playLimit). */
  function playWhy(table, seat, code) {
    const by = playBan(table, seat, code);
    return by
      ? '「' + nameOf(by) + '」 때문에 지금은 낼 수 없어요'
      : playActionWhy(table, seat, code) || playLimit(table, seat, code) || playIfWhy(table, seat, code);
  }

  /* 12-24 공황: 플레이 행동(신속이 아니고 행동을 쓰는 내기)이 막혔으면 그 까닭. */
  function playActionWhy(table, seat, code) {
    const asAction = !isFast(MKH.data.card(code) || {}) && !nextCutFree(seat, code);
    const ban = autoOn(table) && asAction && banOf(seat, '플레이');
    return ban ? '「' + nameOf(ban.code) + '」 때문에 이번 차례에는 플레이 행동을 할 수 없어요' : '';
  }

  function playBarred(table, seat, code) {
    const why = playWhy(table, seat, code);
    if (why) {
      log(
        table,
        '알림 — ' + seat.name + ': 「' + nameOf(code) + '」을(를) 낼 수 없어요 — ' + why + '. 카드 효과로 낼 때는 자동 처리를 잠깐 꺼 주세요.',
      );
    }
    return Boolean(why);
  }

  /* 늘 오르내리는 비용의 합(+ = 비싸짐). */
  function ruleCost(table, seat, code) {
    const card = MKH.data.card(code) || {};
    const fits = ({ source, part }) =>
      (!part.type || card.type_code === part.type) &&
      (!part.traits.length || traitsFit(code, part.traits) !== part.not) &&
      !(part.others && source.code === code);
    return seatRules(table, seat, '비용')
      .filter(fits)
      .reduce((sum, { part }) => sum + part.by, 0);
  }

  /* ── 「행동을 1 더 써야 한다」: 이미 쓴 행동 1 위에 더 낸다. 모자라면 있는 만큼 내고 알린다. ── */
  function payExtra(table, seat, act) {
    noteAct(table, seat, act);
    mustDone(seat, act);
    useGrant(table, seat, act);
    if (act === '이동') {
      payNextMove(table, seat);
    }
    const due = seatRules(table, seat, '행동 더').filter(({ source, part }) => {
      const key = source.code + ':' + part.acts.join();
      const done = part.first && (seat.firstActs || {})[key] === table.round;
      if (part.first && part.acts.includes(act)) {
        seat.firstActs = Object.assign({}, seat.firstActs, { [key]: table.round });
      }
      return part.acts.includes(act) && !done;
    });
    due.forEach(({ source, part }) => {
      const short = Math.max(0, part.by - seat.actions);
      seat.actions -= part.by - short;
      autoLog(
        table,
        seat.name +
          ': 「' +
          nameOf(source.code) +
          '」 — ' +
          act +
          '에 행동 ' +
          part.by +
          '을(를) 더 썼어요' +
          (short ? '(남은 행동이 ' + short + ' 모자라요 — 할 수 없는 행동이면 되돌려 주세요)' : '') +
          '.',
      );
    });
  }

  /* ── 판정: 쓰는 능력 · 난이도 · 두 배 ── */
  function ruleSkill(table) {
    const test = table.test;
    const seat = test && table.seats[test.seat];
    const by = test && test.kind === 'investigate' ? seatRules(table, seat, '조사 능력')[0] : null;
    const swap = test ? seatRules(table, seat, '맞바꿈').find(({ part }) => part.pair.includes(test.skill)) : null;
    const to = by ? by.part.skill : swap ? swap.part.pair.find((skill) => skill !== test.skill) : '';
    if (to && to !== test.skill && !test.skillSet) {
      test.skill = to;
      test.skillSet = true;
      autoLog(table, '「' + nameOf((by || swap).source.code) + '」 — 이 판정은 ' + MKH.text.ICONS[to] + '(으)로 해요.');
    }
  }

  /* 능력값에 얹는 것: 난이도 +n 은 능력 -n 으로 센다(판정 띠에서 난이도를 손으로 고쳐도 남는다). */
  function ruleBase(table, seat, test, stat) {
    const printed = (MKH.data.card(seat.code) || {})[SEAT_STATS[test.skill]] || 0;
    const mine = (rule) => seatRules(table, seat, rule).filter(({ part }) => !part.skill || part.skill === test.skill);
    const fixed = mine('기본')[0];
    const capped = mine('안 늘어남').length ? Math.min(stat, printed) : stat;
    return capped + (fixed ? fixed.part.value - printed : 0) + (mine('능력 두 배').length ? printed : 0) - ruleHard(table, seat);
  }

  function ruleHard(table, seat) {
    return seatRules(table, seat, '난이도').reduce((sum, { source, part }) => sum + alwaysAmount(table, source, part, seat), spanHard(table, seat));
  }

  /* 토큰이 늘 다르게 읽히는 것의 차이(첫 서리 = -3 · 음수 두 배 · 열쇠가 있는 토큰 두 배). */
  function ruleTokens(table, seat, values) {
    const worth = (token) => values[table.drawn.indexOf(token)] || 0;
    const first = seatRules(table, seat, '첫 토큰')
      .filter(({ part }) => table.drawn.includes(part.token) && (part.each || table.firstTokenRound !== table.round))
      .reduce((sum, { part }) => sum + part.value - worth(part.token), 0);
    const minus = seatRules(table, seat, '음수 두 배').length ? values.reduce((sum, value) => sum + Math.min(0, value), 0) : 0;
    const place = placeOf(table, seat.at) || {};
    const keys = standingSeats(table)
      .filter((one) => seat.at && one.at === seat.at)
      .flatMap((one) => one.keys || [])
      .concat(place.keys || []);
    const twice = seatRules(table, seat, '열쇠 두 배').length
      ? table.drawn.reduce((sum, token, at) => sum + (keys.includes(token) ? values[at] || 0 : 0), 0)
      : 0;
    return first + minus + twice;
  }

  function ruleToken(table, token) {
    const read = table.test && table.test.readAs;
    if (read && read.from === token) {
      return read.to;
    }
    const seat = table.test && table.seats[table.test.seat];
    if (seat && seat.readAs && seat.readAs.from === token) {
      return seat.readAs.to;
    }
    const swap = seat && seatRules(table, seat, '토큰 바꿈').find(({ part }) => part.from.includes(token));
    return swap ? swap.part.to : token;
  }

  /* ── 급증: 그 카드가 늘 급증 · 이 장소에서 라운드의 첫 조우 카드가 급증(table.firstSurge — 카드마다 쓴 라운드) ── */
  function ruleSurge(table, seat, code) {
    const always = seatRules(table, seat || seatList(table)[0], '급증').find(({ part }) =>
      part.by === '카드' ? part.words.some((word) => nameOf(word) === nameOf(code)) : traitsFit(code, part.words),
    );
    if (always) {
      return always.source.code;
    }
    const treachery = (MKH.data.card(code) || {}).type_code === 'treachery';
    const first = seatRules(table, seat, '첫 조우 급증').find(
      ({ source, part }) =>
        (!part.treachery || treachery) &&
        (!part.trait || traitsFit(code, part.trait.split('|'))) &&
        (table.firstSurge || {})[source.code] !== table.round,
    );
    if (first) {
      table.firstSurge = Object.assign({}, table.firstSurge, { [first.source.code]: table.round });
    }
    return first ? first.source.code : '';
  }

  /* ── 적이 다니는 길: 적이 움직이는 동안만 이어지는 곳(「길 …」)과 들어갈 수 없는 곳(「못 들어감 …」) ── */
  const wayFits = (table, part, place) =>
    part.by === '마른 곳'
      ? !place.flood
      : !part.by || (part.by === '카드' ? part.words.some((word) => sameCard(place.code, word)) : part.words.some((word) => hasTrait(place, word)));
  const apart = (from, to) => Math.abs(from.row - to.row) + Math.abs(from.col - to.col);
  const FOE_WAYS = {
    '이웃 칸': (table, from, to) => apart(from, to) === 1,
    '같은 줄': (table, from, to) => from.row === to.row,
    /* 여기와 그 특성 장소 사이(이동하는 동안 여기가 그 특성을 얻는 곳 — 비밀 서재). */
    여기와: (table, from, to, part, source) =>
      (from.uid === source.place && wayFits(table, part, to)) || (to.uid === source.place && wayFits(table, part, from)),
    서로: (table, from, to, part) => wayFits(table, part, from) && wayFits(table, part, to),
    어디서든: (table, from, to, part) => wayFits(table, part, to),
    '표시 있는 곳': (table, from, to) => to.marks > 0,
    '완전 범람끼리': (table, from, to) => from.flood === FLOOD_MAX && to.flood === FLOOD_MAX,
    '붙은 곳끼리': (table, from, to, part) => [from, to].every((place) => (place.attach || []).some((one) => part.words.includes(one.code || one))),
    여기: (table, from, to, part, source) => to.uid === source.place,
    '조사자 있으면 여기': (table, from, to, part, source) => to.uid === source.place && standingSeats(table).some((seat) => seat.at === to.uid),
    '시계 반대 방향': (table, from, to) => MKH.auto.ringLinked(table.places, to, from),
    맞은편: (table, from, to) => MKH.auto.ringAcross(table.places, from, to),
  };

  function foeParts(table, enemy, rule) {
    return enemy && autoOn(table)
      ? alwaysForFoe(table, enemy).flatMap(({ source, line }) => line.parts.filter((part) => part.rule === rule).map((part) => ({ source, part })))
      : [];
  }

  /* 그 적이 그 장소에서 한 걸음에 갈 수 있는 곳. */
  function foeNeighbors(table, place, enemy) {
    const ways = foeParts(table, enemy, '길');
    const near = neighbors(table, place);
    const more = ways.length
      ? table.places.filter(
          (other) =>
            other !== place && !near.includes(other) && ways.some(({ source, part }) => FOE_WAYS[part.how](table, place, other, part, source)),
        )
      : [];
    return near.concat(more).filter((other) => !foeShutOut(table, enemy, other));
  }

  /* 그 적이 들어갈 수 없는 장소인가 — 적의 「못 들어감 특성 X」와 장소의 「적 못 들어감」. */
  function foeShutOut(table, enemy, place) {
    const shut = foeParts(table, enemy, '못 들어감').some(({ part }) => wayFits(table, part, place) !== part.not);
    if (isGap(place) && !foeRule(table, enemy, '빈 공간 들어감')) {
      return true;
    }
    return shut || (Boolean(enemy) && placeRule(table, place, '적 못 들어감', enemy));
  }

  function placeRule(table, place, rule, enemy) {
    return (
      autoOn(table) &&
      alwaysForPlace(table, place).some(({ line }) =>
        line.parts.some((part) => part.rule === rule && (!part.trait || !enemy || traitsFit(enemy.code, part.trait.split('|')))),
      )
    );
  }

  /* 적의 규칙 하나(이동 안 함 · 교전 안 함 …). */
  function foeRule(table, enemy, rule) {
    return foeParts(table, enemy, rule).length > 0;
  }

  Object.assign(IF_CHECKS, {
    handSize: (table, seat, cond) => (cond.more ? seat.hand.length >= cond.count : seat.hand.length <= cond.count),
    readyHere: (table, seat, cond, item) =>
      foesAt(table, (hereOf(table, item) || {}).uid).some(
        (enemy) => !enemy.exhausted && (!cond.trait || traitsFit(enemy.code, cond.trait.split('|'))),
      ),
    spentFoeHere: (table, seat, cond, item) => foesAt(table, (hereOf(table, item) || {}).uid).some((enemy) => enemy.exhausted),
    threatHere: (table, seat, cond, item) =>
      seatsAt(table, item).some((one) => one.threat.some((card) => traitsFit(card.code, cond.trait.split('|')))),
    heldHere: (table, seat, cond, item) => seatsAt(table, item).some((one) => one.play.some((card) => cond.codes.includes(card.code))),
    selfThrown: (table, seat, cond, item) => [seat.discard, table.enc.discard].some((pile) => pile.includes(item.code)),
    veiledHere: (table, seat) => ((placeOf(table, seat.at) || {}).attach || []).some((one) => one.veiled),
    topWeak: (table, seat) => isWeakness(seat.deck[0] || ''),
    hiddenInHand: (table, seat) => seat.hand.some(isHidden),
    emptyHandHere: (table, seat, cond, item) => seatsAt(table, item).some((one) => !one.hand.length),
    firstTest: (table, seat) => Boolean(table.test) && (seat.tests || {}).round === table.round && seat.tests.count === 1,
    attachedKind: (table, seat, cond, item) =>
      ((hereOf(table, item) || {}).attach || []).some((one) => {
        const card = MKH.data.card(one.code || one) || {};
        return cond.treachery ? card.type_code === 'treachery' : Boolean(card.encounter_code);
      }),
    presentHere: (table, seat, cond, item) => {
      const here = hereOf(table, item) || {};
      return (here.attach || [])
        .map((one) => one.code || one)
        .concat(
          foesAt(table, here.uid).map((enemy) => enemy.code),
          seatsAt(table, item).flatMap((one) => one.play.map((card) => card.code)),
        )
        .some((code) => cond.codes.includes(code));
    },
    eventFaction: (table, seat, cond) => (eventOf(table).codes || []).some((code) => (MKH.data.card(code) || {}).faction_code === cond.faction),
    countOver: (table, seat, cond, item) => (countOf(table, seat, item, cond.word) || 0) > (countOf(table, seat, item, cond.other) || 0),
  });

  function foesAt(table, uid) {
    return uid ? table.enemies.filter((enemy) => enemy.at === uid) : [];
  }

  function seatsAt(table, item) {
    const here = (hereOf(table, item) || {}).uid;
    return here ? standingSeats(table).filter((one) => one.at === here) : [];
  }

  /* 숨김 카드(「비밀리에 손에 넣는다」)와 조우 카드 뒷면인 손 카드. */
  const isHidden = (code) => MKH.auto.reveal(code).some((effect) => effect.op === 'toHand');
  const isEncounter = (code) => Boolean((MKH.data.card(code) || {}).encounter_code);

  Object.assign(COUNT_OF, {
    '손 숨김 카드': (table, seat) => seat.hand.filter(isHidden).length,
    '손 조우 카드': (table, seat) => seat.hand.filter(isEncounter).length,
    /* 판정에 올린 카드를 뺀 손. */
    '남은 손': (table, seat) => seat.hand.length - (table.test && table.test.seat === seat.id ? table.test.committed.length : 0),
    '남은 체력': (table, seat) => seatStat(seat, 'health') - seat.damage,
    '내 단서': (table, seat) => seat.clues,
    '내 장소 범람': (table, seat) => (placeOf(table, seat.at) || {}).flood || 0,
    '이어진 장소': (table, seat) => (seat.at ? neighbors(table, placeOf(table, seat.at)).length : 0),
    '조사자 수': (table) => table.order.length,
    '여기 단서': (table, seat, item) => (hereOf(table, item) || {}).clues || 0,
    '이 카드 자원 수': (table, seat, item) => selfCountOf(table, item, '자원'),
    '이 장소 조사자': (table, seat, item) => seatsAt(table, item).length,
    '이 장소 조사자 열쇠': (table, seat, item) => sumBy(seatsAt(table, item), (one) => (one.keys || []).length),
    '이 장소 범람': (table, seat, item) => (hereOf(table, item) || {}).flood || 0,
    '이 장소 밑 비용': (table, seat, item) =>
      sumBy((hereOf(table, item) || {}).under || [], (one) => Math.max(0, Number((MKH.data.card(one.code || one) || {}).cost) || 0)),
  });

  TAILED_COUNTS.unshift(
    [/^(.+) 절반 올림$/, (table, seat, found, item) => Math.ceil((countOf(table, seat, item, found[1]) || 0) / 2)],
    [/^(.+) 절반(?: 내림)?$/, (table, seat, found, item) => Math.floor((countOf(table, seat, item, found[1]) || 0) / 2)],
    [/^덮인 장소 (\S+)$/, (table, seat, found) => table.places.filter((place) => !place.revealed && found[1].split('|').includes(place.code)).length],
    [
      /^이 장소 카드 (\S+)$/,
      (table, seat, found, item) => foesAt(table, (hereOf(table, item) || {}).uid).filter((enemy) => found[1].split('|').includes(enemy.code)).length,
    ],
    [
      /^이 장소 붙은 특성 (\S+)$/,
      (table, seat, found, item) => ((hereOf(table, item) || {}).attach || []).filter((one) => hasTraitCode(one.code || one, found[1])).length,
    ],
    [
      /^판의 특성 카드 (\S+)$/,
      (table, seat, found) =>
        table.enemies
          .flatMap((enemy) => [enemy].concat(enemy.attached || []))
          .concat(
            zoneItems(table),
            table.places.flatMap((place) => place.attach || []),
          )
          .filter((one) => hasTraitCode(one.code || one, found[1])).length,
    ],
  );
