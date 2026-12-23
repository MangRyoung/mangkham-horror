  /* ── 조각 079999_zzzzzwrap.js — 크툴루 판(아컴에 닥친 파멸 2부) · 한겨울 축하연의 남은 일 · 결말 물음 미리 채우기 ── */
  /* 12-23 09:35 망령 「아직 손으로 하는 것 … 마저 하다」. */

  function seatOptions(pool, effects) {
    return pool.map((one) => ({ text: one.name, tile: { who: one.id }, effects: [{ op: 'asSeat', seat: one.id, effects }] }));
  }

  function effectSeatNearFoe(table, seat, item, effect) {
    const here = hereOf(table, item);
    const foe = targetEnemy(table);
    const start = foe && placeOf(table, foe.at);
    const near = start ? nearestPlaces(table, { at: start.uid }, seatedPlaces(table)) : [];
    const spots = effect.from === '여기' ? [here] : near;
    const pool = standingSeats(table).filter((one) => spots.some((place) => place && place.uid === one.at));
    askOne(table, seat || standingSeats(table)[0], item, seatOptions(pool, effect.effects), '맞는 조사자가 없어요.');
  }

  function seatedPlaces(table) {
    return table.places.filter((place) => standingSeats(table).some((seat) => seat.at === place.uid));
  }

  function effectPlaceFrom(table, seat, item, effect) {
    const foe = targetEnemy(table);
    const pool = foe ? realPlaces(table).filter((place) => hasTrait(place, effect.trait)) : [];
    const options = (pool.length ? nearestPlaces(table, { at: foe.at }, pool) : []).map((place) => ({
      text: placeWord(place),
      tile: { place: place.uid },
      effects: [{ op: 'atPlace', place: place.uid, uid: item.uid || '', shown: item.shown, effects: effect.effects }],
    }));
    askOne(table, seat || standingSeats(table)[0], item, options, '맞는 장소가 없어요.');
  }

  /* 「한 명이라도 실패하면 …」: 줄 세운 판정이 다 끝날 때까지 기다린다(settleWatch — 판정이 끝날 때마다 noteWatched 가 실패를 적는다). */
  function effectAnyFailed(table, seat, item, effect) {
    watchTests(table, seat, item, effect, false);
  }

  /* all: 한 사람도 성공하지 못했을 때만(「모두 실패하면」). */
  function watchTests(table, seat, item, effect, all) {
    const from = { code: item.code, uid: item.uid || '', place: item.place || '' };
    table.failWatch = { seat: seat ? seat.id : '', item: from, effects: effect.effects, all };
    settleWatch(table);
  }

  function noteWatched(table, result) {
    if (table.failWatch && result.drawn) {
      table.failWatch[result.success ? 'passed' : 'failed'] = true;
    }
  }

  function settleWatch(table) {
    const watch = table.failWatch;
    if (!watch || table.test || (table.testQueue || []).length) {
      return;
    }
    delete table.failWatch;
    if (watch.failed && !(watch.all && watch.passed)) {
      runEffects(table, table.seats[watch.seat] || standingSeats(table)[0], watch.item, watch.effects);
    }
  }

  function effectSelfIntoPile(table, seat, item, effect) {
    const pile = (table.piles || []).find((one) => one.name === effect.name);
    const spot = cardSpot(table, item);
    if (!pile) {
      return;
    }
    if (spot) {
      LEAVE_SELF[spot.kind](table, spot);
      pile.codes.push(item.code);
    }
    sweepPiles(table);
    pile.codes = shuffle(pile.codes.concat((pile.gone || []).splice(0)));
    moveLog(table, '「' + nameOf(item.code) + '」과(와) 버린 카드를 더미 「' + effect.name.replace(/_/g, ' ') + '」에 섞었어요.', item.code);
  }

  function effectScoredBack(table, seat, item, effect) {
    const options = effect.codes
      .filter((code) => table.victory.some((one) => one.slice(0, 5) === code.slice(0, 5)))
      .map((code) => ({
        text: '「' + nameOf(code) + '」',
        tile: { card: code },
        effects: [{ op: 'scoredBackThat', code, at: effect.at }],
      }));
    askOne(table, seat, item, options, '승점 더미에 그런 적이 없어요.');
  }

  /* 차례대로 하나씩 — 앞 사람이 고른 카드는 뒷사람에게 안 보이게, 한 사람이 고르면 다음 사람에게 묻는다. */
  function effectAsideRound(table, seat, item, effect) {
    const left = effect.left || table.order.filter((id) => !table.seats[id].defeated);
    const codes = Array.from(new Set(table.aside.filter((code) => isAsset(code) && hasTraitCode(code, effect.trait))));
    const [first, ...rest] = left;
    if (!first || !codes.length) {
      return;
    }
    const next = { op: 'asideRound', trait: effect.trait, left: rest };
    const takes = codes.map((code) => ({
      text: '「' + nameOf(code) + '」 조종하기',
      tile: { card: code },
      manual: false,
      effects: [{ op: 'asideSlotless', code }, next],
    }));
    pushDecide(table, table.seats[first], item, { options: takes.concat({ text: '안 받기', manual: false, effects: [next] }), left: 1 });
    log(table, '알림 — ' + table.seats[first].name + ': 따로 둔 자산 하나를 조종할 수 있어요. 판 위 띠의 「결정」.');
  }

  const isAsset = (code) => (MKH.data.card(code) || {}).type_code === 'asset';

  function effectAsideSlotless(table, seat, item, effect) {
    if (takeAside(table, effect.code)) {
      playSlotless(table, seat, effect.code);
    }
  }

  function effectGoneCharmed(table, seat, item) {
    const place = placeOf(table, (table.event || {}).place) || (seat && placeOf(table, seat.at));
    const pile = [table.enc.discard, seat && seat.discard, seat && seat.removed].find((one) => one && one.lastIndexOf(item.code) >= 0);
    if (!pile || !place) {
      return;
    }
    pile.splice(pile.lastIndexOf(item.code), 1);
    place.attach = (place.attach || []).concat({ code: item.code, owner: '', facedown: true, blank: FACEDOWN, charmed: true });
    moveLog(table, '「' + nameOf(item.code) + '」 — 판을 떠나는 대신 매혹돼 뒤집힌 채 「' + placeWord(place) + '」에 놓였어요.', item.code, {
      place,
    });
  }

  function effectDrawThrown(table, seat) {
    const code = table.enc.discard.pop();
    if (code) {
      drawThisFor(table, seat, code);
    }
  }

  Object.assign(CARD_EFFECTS, {
    seatNearFoe: effectSeatNearFoe,
    placeFrom: effectPlaceFrom,
    anyFailed: effectAnyFailed,
    selfIntoPile: effectSelfIntoPile,
    scoredBack: effectScoredBack,
    scoredBackThat: (table, seat, item, effect) => stepVictorySpawn(table, { codes: [effect.code], places: effect.at }),
    asideRound: effectAsideRound,
    asideSlotless: effectAsideSlotless,
    goneCharmed: effectGoneCharmed,
    drawThrown: effectDrawThrown,
  });

  Object.assign(IF_CHECKS, {
    laidHere: (table, seat, cond) => ((placeOf(table, seat.at) || {}).attach || []).some((one) => cond.codes.includes(one.code || one)),
    heldAt: (table, seat, cond) =>
      standingSeats(table).some(
        (one) => cond.places.includes((placeOf(table, one.at) || {}).code) && one.play.some((card) => cond.codes.includes(card.code)),
      ),
  });

  /* 「이벤트를 내면 그 효과를 취소하고 공포 1을 받은 뒤 이 카드를 버린다」(보존의 결계 — 카드 규칙 「이벤트 무효」): 낸 이벤트의 일을 하지 않는다. true = 막힘. */
  function eventVoided(table, seat, code) {
    const ward = (MKH.data.card(code) || {}).type_code === 'event' ? seat.threat.find((one) => MKH.auto.hasCardRule(one.code, '이벤트 무효')) : null;
    if (!ward) {
      return false;
    }
    autoLog(table, '「' + nameOf(ward.code) + '」 — 「' + nameOf(code) + '」의 효과를 취소했어요. ' + seat.name + ': 공포 +1.');
    runEffects(table, seat, ward, MKH.auto.parseEffects('공포 +1; 이 카드 버리기'));
    return true;
  }

  /* ── 셈 ── */
  const foesNotWeak = (table) => table.enemies.filter((enemy) => !isWeakness(enemy.code)).length;
  const plainTreachery = (code) => (MKH.data.card(code) || {}).type_code === 'treachery' && !printedVictory(code);

  Object.assign(COUNT_OF, {
    '모두 손': (table) => sumBy(seatList(table), (seat) => seat.hand.length),
    '모두 피해': (table) => sumBy(seatList(table), (seat) => seat.damage),
    '모두 공포': (table) => sumBy(seatList(table), (seat) => seat.horror),
    '매혹된 카드': (table) => charmedCards(table).length,
    '약점 아닌 적': foesNotWeak,
    '승점 없는 재앙': (table) => table.victory.filter(plainTreachery).length,
  });
  TAILED_COUNTS.unshift(
    [
      /^(.+) (\d+)인원마다$/,
      (table, seat, found, item) => Math.floor(countOf(table, seat, item, found[1]) / (Number(found[2]) * table.order.length)),
    ],
    [/^(\d+)에서 (.+) 뺀$/, (table, seat, found, item) => Math.max(0, Number(found[1]) - countOf(table, seat, item, found[2]))],
  );

  /* ── 결말 물음 미리 채우기 ── 줄 「안내 답 결말 …」 · 「안내 수 결말 …」. 사람이 다른 답을 누르면 그것이 이긴다. */
  Object.assign(STEP_GUARD_CHECKS, {
    counted: (table, step) =>
      step.counted.every(({ word, least, count, each }) => {
        const bar = count * (each ? table.order.length : 1);
        const now = countOf(table, standingSeats(table)[0] || seatList(table)[0], { code: table.ref || '' }, word) || 0;
        return least ? now >= bar : now <= bar;
      }),
  });

  function guideCounts(table, aside) {
    const lead = standingSeats(table)[0] || seatList(table)[0];
    const rows = [table.ref].concat(table.returned ? ['return:' + table.ref] : []).flatMap((ref) => MKH.auto.guideCounts(ref, aside));
    const picked = rows.map((row) => [row.ask, row.picks.find(({ step }) => stepApplies(table, step))]);
    return Object.fromEntries(
      picked.filter(([, pick]) => pick).map(([ask, pick]) => ['count:' + ask, countOf(table, lead, { code: table.ref || '' }, pick.word) || 0]),
    );
  }

  /* 끝내기 창이 결말을 걸을 때 미리 넣는 답. */
  const endingAnswers = (table) => Object.assign(guideAnswers(table, '결말'), guideCounts(table, '결말'));

  /* 「판에 있는 핵심 거점을 모두 승점 더미로」: 장소에 놓인 이야기 자산은 붙은 카드 줄에 있다. */
  SETUP_STEPS.laidToVictory = (table, step) => {
    const mine = (entry) => step.codes.includes(entry.code || entry);
    table.places.forEach((place) => {
      const going = (place.attach || []).filter(mine);
      if (going.length) {
        place.attach = place.attach.filter((entry) => !mine(entry));
        table.victory.push(...going.map((entry) => entry.code || entry));
        log(table, '「' + placeWord(place) + '」의 「' + nameOf(going[0].code || going[0]) + '」 → 승점 더미.');
      }
    });
  };
