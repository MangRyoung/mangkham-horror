  /* ── 조각 079985_always.js — 판에 있는 동안 늘 붙는 것(구문 「늘 …」): 적의 수치 · X 값 · 키워드 · 장소 장막 · 조사자 능력치 ── */
  /* 12-22 10:50 망령 「차례대로 전부」: 「…인 동안 +n」 · 「X 는 …의 수」 · 「다른 광신도 적은 사냥꾼을 얻는다」. 구문은 js/auto/03_syntax.js 의 'always' 줄. */
  function alwaysSources(table) {
    const spots = table.places.flatMap((place) =>
      (place.revealed ? [{ code: place.code, place: place.uid, at: place.uid }] : []).concat(
        (place.attach || []).filter((entry) => !entry.blank).map((entry) => ({ code: entry.code || entry, place: place.uid, at: place.uid })),
      ),
    );
    const foes = table.enemies.filter((enemy) => !enemy.facedown).map((enemy) => ({ code: enemy.code, uid: enemy.uid, at: enemy.at, enemy }));
    const hosted = table.enemies.flatMap((enemy) =>
      (enemy.attached || []).filter((card) => !card.blank).map((card) => ({ code: card.code, host: enemy.uid, uid: card.uid, at: enemy.at, enemy })),
    );
    const threads = currentThreadCodes(table).map((code) => ({ code, at: '', thread: true }));
    const sides = (table.agendaSide || []).filter((one) => !one.blank).map((one) => ({ code: one.code, uid: one.uid, at: '' }));
    const zones = seatList(table).flatMap((seat) =>
      seat.play
        .concat(seat.threat)
        .filter((item) => !item.blank)
        .map((item) => Object.assign({}, item, { at: seat.at, holder: seat })),
    );
    /* 01-02: 조사자 카드에 적힌 「늘 나 …」도(방황하는 호문쿨루스 — 주문 카드의 판정 +2). */
    const selves = seatList(table).map((seat) => ({ code: seat.code, uid: 'seat', at: seat.at, holder: seat }));
    return foes.concat(hosted, spots, threads, sides, zones, selves);
  }

  function alwaysSeat(table, source) {
    return source.holder || (source.enemy && table.seats[source.enemy.engaged]) || null;
  }

  /* 지금 붙는 「늘」 줄 [{ source, line }] — 글이 없는 적(「글 없음」)의 줄은 뺀다. */
  function alwaysNow(table) {
    return alwaysSources(table)
      .filter((source) => !source.enemy || source.host || !marksOf(source.enemy, '글 없음'))
      .flatMap((source) => MKH.auto.always(source.code).map((line) => ({ source, line })));
  }

  function alwaysHolds(table, { source, line }, seat) {
    return line.conds.every((cond) => condMet(table, seat || alwaysSeat(table, source) || seatList(table)[0] || null, cond, source));
  }

  function alwaysReaches(table, source, line, at) {
    const near = () => neighbors(table, placeOf(table, source.at) || { code: '' }).some((place) => place.uid === at);
    return !line.reach || (Boolean(at) && (source.at === at || (line.reach === '이어진 곳까지' && Boolean(placeOf(table, source.at)) && near())));
  }

  function alwaysForFoe(table, enemy, seat) {
    return alwaysNow(table).filter((entry) => {
      const { source, line } = entry;
      const mine = Boolean(source.enemy) && source.enemy.uid === enemy.uid;
      const aimed = { '이 적': mine, '다른 적': !mine, '모든 적': true }[line.who];
      return (
        aimed &&
        (!line.ready || !enemy.exhausted) &&
        (!line.clued || enemy.clues > 0) &&
        (!line.plain || !isElite(enemy)) &&
        (!line.spot || foeSpotFits(table, enemy, line.spot)) &&
        alwaysReaches(table, source, line, enemy.at) &&
        (!line.trait || traitsFit(enemy.code, line.trait.split('|'))) &&
        (!line.codes.length || codeFits(line.codes, enemy)) &&
        alwaysHolds(table, entry, mine ? seat : null)
      );
    });
  }

  /* 「감염된 곳」 · 「단서 없는 곳」의 적 · 「경보 n 이상인 곳」(그 경보의 조사자가 있는 장소) · 「장소 특성 X」에 있는 적에만. */
  function foeSpotFits(table, enemy, spot) {
    const place = placeOf(table, enemy.at);
    const alarm = spot.match(/^경보 (\d+) 이상인 곳$/);
    if (alarm) {
      return Boolean(place) && standingSeats(table).some((seat) => seat.at === place.uid && (seat.alarm || 0) >= Number(alarm[1]));
    }
    const known = { '감염된 곳': (one) => Boolean(one.infested), '단서 없는 곳': (one) => !one.clues };
    return Boolean(place) && (known[spot] ? known[spot](place) : hasTrait(place, spot.replace(/_/g, ' ')));
  }

  /* 셈 하나(그 적이 누구와도 교전하지 않았으면 「아니면 n」). */
  function alwaysCount(table, source, part, seat) {
    const who = seat || alwaysSeat(table, source);
    if (!who && part.lone !== undefined && part.lone !== null) {
      return part.lone;
    }
    const value = countOf(table, who || seatList(table)[0], source, part.count);
    return Math.max(part.least || 0, value === null ? 0 : value);
  }

  function alwaysAmount(table, source, part, seat) {
    const times = part.count ? Math.min(part.most, Math.floor(alwaysCount(table, source, part, seat) / part.every)) : 1;
    return part.by * times * (part.per ? Math.max(1, table.order.length) : 1);
  }

  function alwaysSum(table, entries, stat, seat) {
    return entries.reduce(
      (sum, { source, line }) =>
        sum + line.parts.filter((part) => part.stat === stat && !part.set).reduce((all, part) => all + alwaysAmount(table, source, part, seat), 0),
      0,
    );
  }

  const FOE_PRINTED = { fight: 'enemy_fight', evade: 'enemy_evade', health: 'health' };

  /* 적의 인쇄된 값 — X 면 그 카드의 셈(「늘 이 적: 전투 = 셈 …」), 셈이 없으면 0(적 창의 수치 보정으로). */
  function foePrinted(table, enemy, stat, seat) {
    if (enemy.facedown) {
      return 0;
    }
    const entry = alwaysForFoe(table, enemy, seat).find(({ line }) => line.parts.some((part) => part.set && part.stat === stat));
    if (entry) {
      return alwaysCount(
        table,
        entry.source,
        entry.line.parts.find((part) => part.set && part.stat === stat),
        seat,
      );
    }
    return Math.max(0, (MKH.data.card(enemy.code) || {})[FOE_PRINTED[stat]] || 0);
  }

  /* 늘 붙는 키워드: 'gain' · 'lose' · ''. */
  function alwaysWord(table, enemy, word, seat = null) {
    const parts = alwaysForFoe(table, enemy, seat).flatMap(({ line }) => line.parts.filter((part) => part.word === word));
    return parts.some((part) => part.lose) ? 'lose' : parts.length ? 'gain' : '';
  }

  function alwaysRule(table, enemy, rule) {
    return alwaysForFoe(table, enemy).some(({ line }) => line.parts.some((part) => part.rule === rule));
  }

  /* 실패하면 되받아치는 키워드(보복 · 경계)가 지금 있는가 — 「…이면 경계를 얻는다」가 구문으로 있으면 글에 그 말이 있어도 조건을 따른다. */
  function foeStrikes(table, enemy, word) {
    if (marksOf(enemy, word + ' 없음') || marksOf(enemy, '글 없음')) {
      return false;
    }
    const now = marksOf(enemy, word) ? 'gain' : alwaysWord(table, enemy, word, table.test ? table.seats[table.test.seat] : null);
    const conditional = MKH.auto.always(enemy.code).some((line) => line.who === '이 적' && line.parts.some((part) => part.word === word));
    const printed =
      [enemy.code].concat(enemy.merged || []).some((code) => String((MKH.data.card(code) || {}).text || '').includes(word)) &&
      !MKH.auto.hasCardRule(enemy.code, word + ' 아님');
    return now ? now === 'gain' : !conditional && printed;
  }

  /* 그 장소에 늘 붙는 것: 「여기 장막」 = 그 카드가 있는 장소, 「장소 특성 X」 = 판의 그 장소들. */
  function alwaysForPlace(table, place, seat = null) {
    const reaches = ({ source, line }) =>
      line.who === '장소'
        ? (!line.marked || (place.marks || 0) > 0) &&
          (!line.trait || hasTrait(place, line.trait)) &&
          (!line.codes.length || codeFits(line.codes, place))
        : line.who === '여기 장막' && source.at === place.uid;
    return alwaysNow(table).filter((entry) => reaches(entry) && alwaysHolds(table, entry, seat));
  }

  /* seat = 조사하는 조사자(「이 장소를 조사하는 동안 손 카드마다 +1」) — 안 주면 거기 선 차례인 조사자, 없으면 거기 선 첫 조사자. */
  function alwaysShroud(table, place, seat = null) {
    const active = table.seats[table.active];
    const who = seat || (active && active.at === place.uid ? active : standingSeats(table).find((one) => one.at === place.uid)) || null;
    return alwaysSum(table, alwaysForPlace(table, place, who), 'shroud', who);
  }

  /* 그 장소에서 단서를 발견할 수 없다(파드마 암리타 · 에드윈 베넷). */
  /* 회피한 적: 소진하고 교전을 푼다. 「회피할 수 없다」 · 「소진할 수 없다」(구문 「늘 …: 회피 안 됨 | 소진 안 됨」)면 그만큼 하지 않는다. */
  function slipAway(table, enemy) {
    const barred = autoOn(table) && alwaysRule(table, enemy, '회피 안 됨');
    if (!barred) {
      enemy.exhausted = enemy.exhausted || !(autoOn(table) && alwaysRule(table, enemy, '소진 안 됨'));
      enemy.engaged = '';
    }
    return !barred;
  }

  function escapeFrom(table, seat, enemy) {
    const word = nameOf(enemy.code);
    if (!slipAway(table, enemy)) {
      noteLog(table, seat.name + ': 「' + word + '」은(는) 회피할 수 없는 적이에요 — 소진하거나 교전을 풀지 않았어요.');
      return;
    }
    noteLog(table, seat.name + ': 「' + word + '」을(를) 회피했어요(' + (enemy.exhausted ? '소진 · ' : '') + '교전 해제).');
  }

  /* 「피해로 쓰러지지 않는다」(에이소돌론) — 한도에 닿아도 판에 둔다. */
  function undying(table, enemy) {
    return autoOn(table) && alwaysRule(table, enemy, '쓰러지지 않음');
  }

  /* 그 장소에 있는 카드의 파멸을 모두(장소 · 적 · 붙은 카드 · 거기 선 조사자의 자산). */
  function doomAround(table, place) {
    const cards = seatList(table)
      .filter((seat) => seat.at === place.uid)
      .flatMap((seat) => seat.play.concat(seat.threat));
    const foes = table.enemies.filter((enemy) => enemy.at === place.uid);
    return (place.doom || 0) + sumBy(foes, doomOn) + sumBy((place.attach || []).concat(cards), (one) => one.doom || 0);
  }

  /* byCard = 조사가 아니라 카드 효과로 발견할 때(「조사로만 단서를 발견할 수 있다」도 막는다). */
  function clueBarred(table, place, byCard = false) {
    const shuts = byCard ? ['단서 못 찾음', '조사로만 단서'] : ['단서 못 찾음'];
    return (
      shutThisRound(table, place) ||
      (autoOn(table) && alwaysForPlace(table, place).some(({ line }) => line.parts.some((part) => shuts.includes(part.rule))))
    );
  }

  /* 장소의 인쇄된 장막값 — X 면 그 셈(「늘 여기 장막: 장막 = 셈 이 장소 층」). */
  function placePrinted(table, place) {
    const source = { code: place.code, place: place.uid, at: place.uid };
    const part = MKH.auto
      .always(place.code)
      .filter((line) => line.who === '여기 장막')
      .flatMap((line) => line.parts)
      .find((one) => one.set);
    return part ? alwaysCount(table, source, part) : Math.max(0, (MKH.data.card(place.code) || {}).shroud || 0);
  }

  /* 「늘 나 …」 = 그 카드를 앞에 둔 조사자만(12-22 이야기 묶음 — 해럴드 월스테드 · 숨은 실력자). */
  function reachesSeat(table, { source, line }, seat) {
    if (line.who === '나') {
      return source.holder ? source.holder.id === seat.id : Boolean(source.enemy) && !source.host && source.enemy.engaged === seat.id;
    }
    if (line.who === '모든 조사자') {
      return !line.trait || traitsFit(seat.code, line.trait.split('|'));
    }
    return line.who === '여기 조사자' && seat.at && alwaysReaches(table, source, Object.assign({}, line, { reach: line.reach || '여기' }), seat.at);
  }

  function alwaysSeatStat(table, seat, skill) {
    const entries = alwaysNow(table).filter((entry) => reachesSeat(table, entry, seat) && alwaysHolds(table, entry, seat));
    return alwaysSum(table, entries, skill, seat);
  }

  const sumBy = (list, value) => list.reduce((sum, one) => sum + (value(one) || 0), 0);
  const topBy = (list, value) => Math.max(0, ...list.map((one) => value(one) || 0));
  const doomOn = (place) => place.doom || 0;
  const foesOf = (table, trait) => table.enemies.filter((enemy) => traitsFit(enemy.code, trait.split('|')));

  /* 층: 맨 아래 줄이 0. 층이 정해진 장소(번호 · 층)를 적으면 거기서 센다(헴록 저택 — 지하가 나중에 생긴다). */
  function levelOf(table, place, base, at) {
    const ground = base && table.places.find((one) => one.code === base);
    return !place ? 0 : ground ? Number(at) + ground.row - place.row : topBy(table.places, (one) => one.row) - place.row;
  }

  function depthOf(table, place) {
    const start = placeOf(table, table.startedAt);
    return start && place ? Math.abs(place.row - start.row) + 1 : null;
  }

  function columnOf(table, place) {
    return place ? place.col - Math.min(...table.places.map((one) => one.col)) + 1 : 0;
  }

  /* 시작 장소(준비에서 조사자를 세운 곳 — table.startedAt)에서 몇 걸음 떨어졌나. */
  function stepsFromStart(table, seat) {
    const start = placeOf(table, table.startedAt);
    return start && seat.at ? distancesFrom(table, [start]).get(seat.at) || 0 : null;
  }

  /* 그 장소와 이어진 길에 놓인 방벽의 합. */
  function barrierSum(place) {
    return Object.values((place && place.barriers) || {}).reduce((sum, count) => sum + count, 0);
  }

  /* 그 장소의 「대피소 n」(구문 「표시: 대피소 n」). */
  function shelterOf(place) {
    const tag = place ? MKH.auto.placeTags(place.code).find((text) => text.startsWith('대피소 ')) : '';
    return tag ? Number(tag.split(' ')[1]) : 0;
  }

  const seatPlace = (table, seat) => placeOf(table, seat.at);

  /* 「늘 …」 · 「토큰 X …」 · 「무리 X」가 쓰는 셈. */
  Object.assign(COUNT_OF, {
    '이 장소 층': (table, seat, item) => levelOf(table, hereOf(table, item)),
    '내 장소 층': (table, seat) => levelOf(table, seatPlace(table, seat)),
    /* 서부 장벽: 층을 시작 장소부터 센다(시작 장소 = 1). */
    '이 장소 수심': (table, seat, item) => depthOf(table, hereOf(table, item)),
    '내 장소 수심': (table, seat) => depthOf(table, seatPlace(table, seat)),
    '이 장소 열': (table, seat, item) => columnOf(table, hereOf(table, item)),
    '내 장소 열': (table, seat) => columnOf(table, seatPlace(table, seat)),
    '손 카드': (table, seat) => seat.hand.length,
    '경보 최고': (table) => (table.seats[table.active] ? table.seats[table.active].alarm || 0 : topBy(seatList(table), (seat) => seat.alarm)),
    '경보 가장 높은': (table) => topBy(seatList(table), (seat) => seat.alarm),
    '여기 경보 최고': (table, seat, item) =>
      topBy(
        seatList(table).filter((one) => hereOf(table, item) && one.at === hereOf(table, item).uid),
        (one) => one.alarm,
      ),
    '인쇄 힘': (table, seat) => (MKH.data.card(seat.code) || {}).skill_combat || 0,
    '인쇄 민첩': (table, seat) => (MKH.data.card(seat.code) || {}).skill_agility || 0,
    '이 장소 파멸 모두': (table, seat, item) => (hereOf(table, item) ? doomAround(table, hereOf(table, item)) : 0),
    '이 적 무리 수': (table, seat, item) => ((item.enemy || {}).swarm || []).length,
    '주요목적 단계 앞섬': (table, seat, item) => countOf(table, seat, item, '주요목적 단계') - countOf(table, seat, item, '주요사건 단계'),
    '붙은 카드 수': (table, seat, item) => ((item.enemy || {}).attached || []).length,
    '다른 적 수': (table) => table.enemies.length - 1,
    '조사자 단서 합': (table) => sumBy(seatList(table), (seat) => seat.clues),
    '조사자 열쇠 합': (table) => sumBy(seatList(table), (seat) => (seat.keys || []).length),
    '판 파멸': (table) => totalDoom(table),
    '적 파멸 합': (table) => sumBy(table.enemies, doomOn),
    '적 파멸 최고': (table) => topBy(table.enemies, doomOn),
    '장소 파멸 합': (table) => sumBy(table.places, doomOn),
    '장소 파멸 최고': (table) => topBy(table.places, doomOn),
    '파멸 있는 장소': (table) => table.places.filter(doomOn).length,
    '적과 자산 파멸': (table) => sumBy(table.enemies.concat(seatList(table).flatMap((seat) => seat.play)), doomOn),
    '주요사건 파멸 합': (table) => sumBy(threadDecks(table).filter(isAgendaDeck), (name) => table[name].doom),
    '주요사건 파멸 최고': (table) => topBy(threadDecks(table).filter(isAgendaDeck), (name) => table[name].doom),
    '판 장소': (table) => table.places.length,
    '공개한 장소': (table) => table.places.filter((place) => place.revealed).length,
    '그림자 적': (table) => table.enemies.filter((enemy) => enemy.shadow).length,
    '내 장소 방벽': (table, seat) => barrierSum(seatPlace(table, seat)),
    '시작에서 걸음': (table, seat) => stepsFromStart(table, seat),
    '내 장소 대피소': (table, seat) => shelterOf(seatPlace(table, seat)),
    '밑 카드 없는 장소': (table) => table.places.filter((place) => !(place.under || []).length).length,
    '버린 덱 카드 비용': (table, seat) => sumBy(seat.milled || [], (code) => Math.max(0, Number((MKH.data.card(code) || {}).cost) || 0)),
    '승점 이야기': (table) => table.victory.filter((code) => (MKH.data.card(code) || {}).type_code === 'story').length,
    '복수 점수': (table) =>
      sumBy(table.victory.concat(table.places.filter((place) => placeRule(table, place, '복수로 침')).map((place) => place.code)), (code) =>
        vengeanceOf(table, code),
      ),
    '내 장소 이야기 자산': (table, seat) => storyAssetsAt(table, seat.at).length,
  });

  /* 그 장소에 있는 이야기 자산(놓인 것 · 거기 선 조사자가 조종하는 것). */
  function storyAssetsAt(table, at) {
    const place = placeOf(table, at);
    const laid = place ? (place.attach || []).map((one) => one.code || one) : [];
    const held = seatList(table).filter((one) => one.at && one.at === at);
    return laid.concat(held.flatMap((one) => one.play.map((item) => item.code))).filter((code) => {
      const card = MKH.data.card(code) || {};
      return card.type_code === 'asset' && Boolean(card.encounter_code);
    });
  }

  /* 판에 나와 있는 재앙(위협 영역 · 장소 · 적 · 장에 붙은 것 · 주요사건 옆). */
  function treacheriesOut(table) {
    return zoneItems(table)
      .concat(
        table.agendaSide || [],
        table.places.flatMap((place) => place.attach || []),
        table.enemies.flatMap((enemy) => enemy.attached || []),
        threadDecks(table).flatMap((name) => table[name].attached || []),
      )
      .map((one) => one.code || one)
      .filter((code) => (MKH.data.card(code) || {}).type_code === 'treachery');
  }

  TAILED_COUNTS.push(
    [
      /^무리까지 (\S+)$/,
      (table, seat, found, item) => {
        const here = hereOf(table, item);
        const same = table.enemies.filter((enemy) => here && enemy.at === here.uid && found[1].split('|').includes(enemy.code));
        return sumBy(same, (enemy) => 1 + (enemy.swarm || []).length);
      },
    ],
    [
      /^(이|내) 장소 층 (\S+)=(\d+)$/,
      (table, seat, found, item) => levelOf(table, found[1] === '내' ? seatPlace(table, seat) : hereOf(table, item), found[2], found[3]),
    ],
    [/^내 장소 특성 적 (\S+)$/, (table, seat, found) => foesOf(table, found[1]).filter((enemy) => enemy.at && enemy.at === seat.at).length],
    [
      /^(내|이) 장소 특성 자산 (\S+)$/,
      (table, seat, found, item) =>
        storyAssetsAt(table, found[1] === '내' ? seat.at : (hereOf(table, item) || {}).uid).filter((code) => traitsFit(code, [found[2]])).length,
    ],
    [/^표시 (\S+)$/, (table, seat, found) => (table.places.find((place) => found[1].split('|').includes(place.code)) || {}).marks || 0],
    [/^버린 더미 특성 (\S+)$/, (table, seat, found) => table.enc.discard.filter((code) => isFoeCode(code, found[1])).length],
    [/^특성 열쇠 장소 (\S+)$/, (table, seat, found) => table.places.filter((place) => hasTrait(place, found[1]) && (place.keys || []).length).length],
    [
      /^고른 적 장소 준비된 다른 적 (\S+)$/,
      (table, seat, found) => {
        const enemy = targetEnemy(table);
        return enemy ? foesOf(table, found[1]).filter((one) => one !== enemy && one.at === enemy.at && !one.exhausted).length : 0;
      },
    ],
    [
      /^이 장소 준비된 다른 적 (\S+)$/,
      (table, seat, found, item) => foesOf(table, found[1]).filter((one) => one !== item.enemy && one.at === item.at && !one.exhausted).length,
    ],
    [
      /^밑 카드 (\S+)$/,
      (table, seat, found) => sumBy(table.places, (place) => (found[1].split('|').includes(place.code) ? (place.under || []).length : 0)),
    ],
    [/^다른 특성 적 (\S+)$/, (table, seat, found, item) => foesOf(table, found[1]).filter((one) => one !== item.enemy).length],
    [/^특성 적 파멸 최고 (\S+)$/, (table, seat, found) => topBy(foesOf(table, found[1]), doomOn)],
    [/^특성 적 단서 (합|최고) (\S+)$/, (table, seat, found) => (found[1] === '합' ? sumBy : topBy)(foesOf(table, found[2]), (enemy) => enemy.clues)],
    [/^공개한 특성 장소 (\S+)$/, (table, seat, found) => table.places.filter((place) => place.revealed && hasTrait(place, found[1])).length],
    [/^승점 카드 (\S+)$/, (table, seat, found) => table.victory.filter((code) => found[1].split('|').includes(code)).length],
    [/^판의 특성 재앙 (\S+)$/, (table, seat, found) => treacheriesOut(table).filter((code) => traitsFit(code, [found[1]])).length],
    [/^내 특성 자산 (\S+)$/, (table, seat, found) => seat.play.filter((one) => traitsFit(one.code, found[1].split('|'))).length],
    [
      /^공개한 이름 장소 (\S+)$/,
      (table, seat, found) => table.places.filter((place) => place.revealed && found[1].split('|').includes(place.code)).length,
    ],
    [
      /^난이도마다 (\d+) (\d+) (\d+) (\d+)$/,
      (table, seat, found) =>
        Number(
          found[
            1 +
              Math.max(
                0,
                DIFFICULTIES.findIndex(([key]) => key === table.difficulty),
              )
          ],
        ),
    ],
    [
      /^카드 토큰 (\S+)$/,
      (table, seat, found) =>
        sumBy(
          zoneItems(table).filter((one) => found[1].split('|').includes(one.code)),
          (one) => one.tokens,
        ),
    ],
    [
      /^카드 (파멸|피해) (\S+)$/,
      (table, seat, found) => {
        const key = found[1] === '파멸' ? 'doom' : 'damage';
        return sumBy(
          table.enemies.concat(zoneItems(table), table.agendaSide || []).filter((one) => found[2].split('|').includes(one.code)),
          (one) => one[key],
        );
      },
    ],
    [/^(.+?) 및 (.+)$/, (table, seat, found, item) => (countOf(table, seat, item, found[1]) || 0) + (countOf(table, seat, item, found[2]) || 0)],
  );
