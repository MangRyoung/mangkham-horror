  /* ── 조각 079999_zzzzzzface.js — 주요사건 · 목적 뒷면이 판을 바꾸는 일(구문 js/auto 03_syntax_vtsface · 01_effects_world_zzzzface) ── */
  /* 12-23 09:35 망령 「아직 손으로 하는 것 … 뒷면과 토큰 몇 장 … 마저 하다」: 알림 글로만 남아 있던 뒷면을 카드 번호 차례로. */

  /* 「이 주요목적은 복수 1을 얻는다」: 카드에 인쇄된 것보다 여기 적은 것이 우선. */
  function vengeanceOf(table, code) {
    return (table.avenged || {})[code] ?? ((MKH.data.card(code) || {}).vengeance || 0);
  }

  function stepAvenge(table, step) {
    table.avenged = Object.assign({}, table.avenged, Object.fromEntries(step.codes.map((code) => [code, step.count])));
  }

  const seatOption = (seat, effects) => ({ text: seat.name, tile: { who: seat.id }, effects });

  /* 「○○에 있는 조사자 하나를 골라 …」. 거기 아무도 없으면 서 있는 조사자 모두에서 고른다. */
  function pickThere(table, places, effects) {
    const place = boardPlaceOf(table, places);
    const there = standingSeats(table).filter((seat) => place && seat.at === place.uid);
    const pool = there.length ? there : standingSeats(table);
    const options = pool.map((seat) => seatOption(seat, [{ op: 'asSeat', seat: seat.id, effects }]));
    askOne(table, pool[0] || table.seats[table.order[0]], { code: table.stepFrom || table.ref }, options, '맡을 조사자가 없어요.');
  }

  function stepGiveThere(table, step) {
    pickThere(table, step.places, [{ op: 'takeCard', codes: step.codes, wear: step.wear }]);
  }

  function stepThereDo(table, step) {
    pickThere(table, step.places, step.effects);
  }

  function effectTakeCard(table, seat, item, effect) {
    const taken = pullCard(table, effect.codes) || pullFace(table, effect.codes[0]);
    if (taken) {
      const held = playItem(table, taken.code);
      putInPlay(table, seat, held);
      if (effect.wear && takeAside(table, effect.wear)) {
        held.attached = (held.attached || []).concat({ code: effect.wear, owner: '' });
      }
      autoLog(table, seat.name + '이(가) 「' + nameOf(taken.code) + '」을(를) 조종해요.');
    } else {
      log(table, '알림 — 「' + nameOf(effect.codes[0]) + '」이(가) 판 · 따로 둔 카드에 없어요. 이미 조종하고 있으면 그대로 두세요.');
    }
  }

  /* ── 경계 너머 2b ── 테노치티틀란 장소는 승점 더미로, 그 밑의 현재 장소가 드러나고, 현재 장소마다 탐사 덱의 같은 기호 장소가 그 위에. */
  const placeSigns = (code) => (MKH.data.locationLinks(code) || []).flatMap(MKH.data.placeSigns);
  const sameSign = (one, other) => placeSigns(one).some((icon) => placeSigns(other).includes(icon));

  function stepEraShift(table, step) {
    const old = table.places.filter((place) => hasTraitCode(place.code, step.from) && !(step.bare && place.clues));
    old.forEach((place) => {
      const base = table.aside.find((code) => hasTraitCode(code, step.base) && sameSign(code, place.code));
      table.victory.push(place.code);
      log(table, '「' + placeWord(place) + '」 → 승점 더미.');
      if (base) {
        takeAside(table, base);
        Object.assign(place, { code: base, clues: 0 });
      } else {
        liftPlace(table, place);
      }
    });
    const pile = pileOf(table, step.name);
    table.places
      .filter((place) => hasTraitCode(place.code, step.base))
      .forEach((place) => {
        const code = pile.find((one) => hasTraitCode(one, step.from) && sameSign(one, place.code));
        if (code) {
          pile.splice(pile.indexOf(code), 1);
          table.aside.push(place.code);
          Object.assign(place, { code, revealed: false, clues: 0 });
          toggleReveal(table, place);
        }
      });
    shufflePile(table, step.name);
    autoLog(table, '현재의 장소마다 같은 기호의 장소를 「' + step.name + '」 더미에서 찾아 그 위에 놓았어요.');
  }

  /* ── 영겁의 파멸 2b ── 파멸이 적은 장소부터 왼쪽에서 오른쪽으로 한 줄. 같으면 지금 줄 차례대로(바꾸려면 「장소 옮기기」). */
  function stepLineUp(table, step) {
    const at = (code) => table.places.filter((place) => place.code === code);
    const ends = at(step.left).concat(at(step.right));
    const middle = table.places.filter((place) => !ends.includes(place)).sort((one, other) => (one.doom || 0) - (other.doom || 0));
    at(step.left)
      .concat(middle, at(step.right))
      .forEach((place, col) => Object.assign(place, { row: 0, col }));
    const tied = middle.some((place, index) => index && (place.doom || 0) === (middle[index - 1].doom || 0));
    autoLog(table, '장소를 파멸이 적은 곳부터 한 줄로 놓았어요' + (tied ? ' — 파멸이 같은 장소끼리는 「장소 옮기기」로 차례를 바꿔도 돼요.' : '.'));
  }

  /* 장소에 놓인 이야기 자산(서고 관리자)을 단서가 가장 많은 곳 · 무작위 한 곳으로. 조사자가 조종하고 있으면 그대로. */
  function laidGoals(table, where) {
    if (where === '단서최다') {
      const most = Math.max(0, ...table.places.map((place) => place.clues || 0));
      return table.places.filter((place) => (place.clues || 0) === most);
    }
    if (where.startsWith('무작위:')) {
      return shuffle(placesWith(table, where.slice(4).split('|'))).slice(0, 1);
    }
    return [boardPlaceOf(table, where.split('|'))].filter(Boolean);
  }

  function stepLaidTo(table, step) {
    const held = seatList(table).some((seat) => seat.play.some((item) => step.codes.includes(item.code)));
    const laid = table.places.some((place) => (place.attach || []).some((one) => step.codes.includes(one.code || one)));
    if (held || (step.where === '단서최다' && !laid)) {
      return;
    }
    const goals = laidGoals(table, step.where);
    const options = goals.map((place) => ({
      text: placeWord(place),
      tile: { place: place.uid },
      effects: [{ op: 'laidPut', codes: step.codes, at: place.uid }],
    }));
    askOne(table, table.seats[table.order[0]], { code: step.codes[0] }, options, '옮길 장소가 판에 없어요.');
  }

  function effectLaidPut(table, seat, item, effect) {
    const from = table.places.find((place) => (place.attach || []).some((one) => effect.codes.includes(one.code || one)));
    const goal = placeOf(table, effect.at);
    if (from === goal) {
      return;
    }
    const entry = from
      ? from.attach.splice(
          from.attach.findIndex((one) => effect.codes.includes(one.code || one)),
          1,
        )[0]
      : effect.codes.filter((code) => takeAside(table, code)).map((code) => ({ code, owner: '' }))[0];
    if (entry) {
      goal.attach = (goal.attach || []).concat(entry);
      autoLog(table, '「' + nameOf(entry.code || entry) + '」 → 「' + placeWord(goal) + '」.');
    }
  }

  function stepDiscardToPile(table, step) {
    const pile = pileOf(table, step.name);
    const fits = (code) => hasTraitCode(code, step.trait) && (MKH.data.card(code) || {}).type_code === 'treachery';
    const taken = table.enc.discard.filter(fits).slice(-(step.each ? table.order.length : 1));
    taken.forEach((code) => table.enc.discard.splice(table.enc.discard.lastIndexOf(code), 1));
    if (taken.length) {
      pile.push(...taken);
      shufflePile(table, step.name);
    }
    log(
      table,
      taken.length
        ? taken.map((code) => '「' + nameOf(code) + '」').join(' · ') + ' → 더미 「' + step.name + '」에 섞었어요.'
        : '조우 버린 더미에 맞는 재앙이 없어요.',
    );
  }

  /* ── 조사자가 하는 일 ── */
  function effectExplorerSeat(table, seat) {
    const now = table.seats[table.active];
    return (now && !now.defeated && now) || seat;
  }

  Object.assign(COUNT_OF, {
    '플레이 영역 카드': (table, seat) => seat.play.length + seat.threat.length,
  });

  function effectCountSeat(table, seat, item, effect) {
    const pool = standingSeats(table);
    const score = (one) => (countOf(table, one, item, effect.what) || 0) * (effect.most ? 1 : -1);
    const best = Math.max(...pool.map(score));
    const options = pool
      .filter((one) => score(one) === best)
      .map((one) => seatOption(one, [{ op: 'asSeat', seat: one.id, effects: effect.effects }]));
    askOne(table, seat || pool[0], item, options, '맞는 조사자가 없어요.');
  }

  /* 카르코사로 가는 길의 오르간 연주자: 「가장 가까운 조사자에게서 한 장소 멀리(되도록 조사자가 없는 곳으로)」. */
  function effectFoeBack(table, seat, item, effect) {
    table.enemies
      .filter((enemy) => effect.codes.includes(enemy.code) && placeOf(table, enemy.at))
      .forEach((enemy) => {
        const goals = awaySteps(table, placeOf(table, enemy.at));
        const options = goals.map((place) => ({
          text: placeWord(place),
          tile: { place: place.uid },
          effects: [{ op: 'foeMoveTo', foe: enemy.uid, at: place.uid }],
        }));
        askOne(table, seat, { code: enemy.code }, options, '물러날 곳이 없어요.');
      });
  }

  function effectFoeMoveTo(table, seat, item, effect) {
    const enemy = table.enemies.find((one) => one.uid === effect.foe);
    if (enemy) {
      putFoe(table, enemy, effect.at);
    }
  }

  function effectHandSteady(table, seat) {
    seat.handSteady = true;
    log(table, seat.name + ': 이 시나리오 동안 손 크기가 줄어들지 않아요.');
  }

  function effectFoldBack(table, seat, item, effect) {
    const here = placeOf(table, seat.at);
    const pile = pileOf(table, effect.name);
    if (!here || (MKH.data.card(here.code) || {}).double_sided) {
      return;
    }
    const goal = boardPlaceOf(table, [effect.goal]);
    const far = distancesFrom(table, [goal].filter(Boolean));
    const away = (place) => (far.has(place.uid) ? far.get(place.uid) : 99);
    const [next] = neighbors(table, here).sort((one, other) => away(one) - away(other));
    const seats = standingSeats(table).filter((one) => one.at === here.uid);
    const foes = table.enemies.filter((enemy) => enemy.at === here.uid);
    liftPlace(table, here);
    pile.push(here.code);
    shufflePile(table, effect.name);
    autoLog(table, '「' + placeWord(here) + '」을(를) 더미 「' + effect.name + '」에 도로 섞었어요.');
    if (next) {
      moveTogether(table, seats, next.uid);
      foes.forEach((enemy) => putFoe(table, enemy, next.uid));
    }
  }

  Object.assign(SETUP_STEPS, {
    avenge: stepAvenge,
    giveThere: stepGiveThere,
    thereDo: stepThereDo,
    eraShift: stepEraShift,
    lineUp: stepLineUp,
    laidTo: stepLaidTo,
    discardToPile: stepDiscardToPile,
  });
  Object.assign(SEAT_SWITCHES, { explorerSeat: effectExplorerSeat });
  Object.assign(CARD_EFFECTS, {
    /* 12-24: 받는 사람만 바꾸는 일이라 하는 일은 없다 — 이 줄이 없어 「탐사한 조사자에게」가 든 뒷면(기원의 탐색 등)이 넘길 때 멈췄다. */
    explorerSeat: () => undefined,
    takeCard: effectTakeCard,
    laidPut: effectLaidPut,
    countSeat: effectCountSeat,
    foeBack: effectFoeBack,
    foeMoveTo: effectFoeMoveTo,
    handSteady: effectHandSteady,
    foldBack: effectFoldBack,
  });
