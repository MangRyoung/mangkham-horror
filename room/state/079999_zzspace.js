  /* ── 조각 079999_zzspace.js — 검은 옥좌 앞에: 텅 빈 공간 · 우주 장소 놓기 · 주요목적마다 판 새로 짜기 ── */
  /* 12-23 03:34 망령 「시나리오 특수 기믹 있는거 그 외 있으면 정비 해두고」: 손으로 표시하던 텅 빈 공간을 개활지처럼 판의 자리로 둔다.
     자리 하나 = { code: 'emptyspace', card(덮인 카드 — 화면에는 알리지 않는다), owner(그 카드의 주인) }. table.cosmos = 이 규칙을 쓰는 판. */
  const GAP = MKH.data.EMPTY_SPACE;
  const VOID_TRAITS = ['EmptySpace', 'OpenSky'];
  const GAP_STEED = '54061';

  function isGap(place) {
    return Boolean(place) && place.code === GAP;
  }

  /* 장소가 아닌 자리(텅 빈 공간 · 개활지) — 거리를 셀 때만 장소로 친다. */
  function isVoid(place) {
    return isGap(place) || isSky(place);
  }

  function realPlaces(table) {
    return table.places.filter((place) => !isVoid(place));
  }

  /* 고르는 말이 텅 빈 공간을 콕 집었나(「가장 먼 텅 빈 공간」). */
  function asksVoid(rule) {
    const traits = (rule.trait || '').split('|');
    return traits.some((trait) => VOID_TRAITS.includes(trait)) || (rule.codes || []).some((code) => isVoid({ code }));
  }

  /* 고분고분한 나이트건트를 조종하면 텅 빈 공간에 장소처럼 들어간다. */
  function mayEnterVoid(seat, place) {
    return isGap(place) && seat.play.some((asset) => asset.code === GAP_STEED);
  }

  /* 덮어 놓을 카드의 주인: 차례인 조사자, 없으면 대표. */
  function gapSeat(table) {
    const active = table.seats[table.active];
    return active && !active.defeated ? active : standingSeats(table)[0] || seatList(table)[0];
  }

  function layGap(table, row, col) {
    if (placesAt(table, [row, col]).length) {
      return;
    }
    const seat = gapSeat(table);
    const card = seat ? seat.deck.shift() || '' : '';
    table.places.push(Object.assign(newPlace(table, GAP, row, col), card ? { card, owner: seat.id } : {}));
  }

  function layGaps(table, cells) {
    const before = table.places.length;
    cells.forEach(([row, col]) => layGap(table, row, col));
    const laid = table.places.length - before;
    if (laid) {
      autoLog(table, '텅 빈 공간 ' + laid + '곳을 놓았어요(' + gapSeat(table).name + '의 덱 맨 위 카드를 덮어서).');
    }
  }

  /* 덮인 카드를 주인의 덱에 섞는다(덱이 비었으면 공식 규칙대로 섞지 못하니 버린 더미로). */
  function gapCardBack(table, place) {
    const seat = table.seats[place.owner];
    if (!seat || !place.card) {
      return;
    }
    if (mixBarred(table, seat, [place.card])) {
      seat.discard.push(place.card);
      return;
    }
    seat.deck = shuffle(seat.deck.concat(place.card));
  }

  function dropGap(table, place) {
    table.places = table.places.filter((one) => one !== place);
    gapCardBack(table, place);
  }

  /* 텅 빈 공간 칸에 장소가 놓였으면: 거기 있던 적 · 조사자는 그 장소로, 덮인 카드는 주인의 덱으로. */
  function keepGaps(table) {
    const covered = table.places.filter((place) => isGap(place) && placesAt(table, [place.row, place.col])[0] !== place);
    const under = table.places.filter((place) => isGap(place) && placesAt(table, [place.row, place.col]).some((one) => !isVoid(one)));
    new Set(covered.concat(under)).forEach((gap) => {
      const real = placesAt(table, [gap.row, gap.col]).find((one) => one !== gap);
      seatList(table)
        .concat(table.enemies)
        .filter((one) => one.at === gap.uid)
        .forEach((one) => (one.at = real.uid));
      const had = gap.card;
      dropGap(table, gap);
      if (!had) {
        return;
      }
      autoLog(table, '텅 빈 공간에 장소가 놓여, 덮여 있던 카드를 ' + ((table.seats[gap.owner] || {}).name || '주인') + '의 덱에 섞었어요.');
    });
  }

  /* 조작이 끝날 때마다(room/table change). */
  function keepSpace(table) {
    if (table.cosmos) {
      keepGaps(table);
    }
    if (table.noAgenda && !table.resolution && autoOn(table) && totalDoom(table) >= table.noAgenda.limit) {
      runSteps(table, table.noAgenda.foe, MKH.auto.sceneSteps('결말 ' + table.noAgenda.end));
      autoLog(table, '판의 파멸이 ' + table.noAgenda.limit + '에 닿았어요 — 결말 ' + table.noAgenda.end + '.');
    }
  }

  /* 칸 창의 「치우기」: 거기 있던 적은 버리고 덮인 카드는 주인의 덱으로. */
  function gapAway(table, place) {
    clearAway(table, place);
    gapCardBack(table, place);
    log(table, '텅 빈 공간 한 곳을 치웠어요.');
  }

  /* ── 우주 덱에서 뽑은 장소 놓기 ── */
  const COSMOS_FROM = {
    여기: (table, seat) => [placeOf(table, seat.at)].filter(Boolean),
    '공개된 곳': (table) => realPlaces(table).filter((place) => place.revealed),
    '맨 위': (table) => topPlaces(COSMOS_FROM['공개된 곳'](table), (place) => place.row, true),
    '맨 아래': (table) => topPlaces(COSMOS_FROM['공개된 곳'](table), (place) => place.row),
    '맨 왼쪽': (table) => topPlaces(COSMOS_FROM['공개된 곳'](table), (place) => place.col, true),
  };

  /* 그 카드 쪽으로 가장 가까워지는 방향들(공개된 그 카드가 판에 없으면 어느 쪽이든 — 덮여 있으면 어디인지 아직 모른다). */
  function waysToward(table, base, code) {
    const goal = table.places.find((place) => place.revealed && codeFits([code], place));
    if (!goal) {
      return SLIDE_WAYS;
    }
    const left = ([, down, right]) => Math.abs(base.row + down - goal.row) + Math.abs(base.col + right - goal.col);
    const best = Math.min(...SLIDE_WAYS.map(left));
    return SLIDE_WAYS.filter((way) => left(way) === best);
  }

  function cosmosTurns(table, base, way) {
    if (way.way === '쪽') {
      return waysToward(table, base, way.code);
    }
    return way.way === '사방' ? SLIDE_WAYS : SLIDE_WAYS.filter(([word]) => word === way.way);
  }

  /* 놓을 수 있는 칸들. 같은 칸을 대가 없이도 놓을 수 있으면 대가 있는 쪽은 빼고, 이미 장소가 있는 칸은 뺀다. */
  function cosmosSpots(table, seat, code) {
    const spots = new Map();
    MKH.auto.cosmosWays(code).forEach((way) =>
      COSMOS_FROM[way.from](table, seat).forEach((base) =>
        cosmosTurns(table, base, way).forEach(([, down, right]) => {
          const cell = [base.row + down, base.col + right];
          const there = placesAt(table, cell);
          const free = way.gapOnly ? there.some(isGap) : !there.some((place) => !isVoid(place));
          const known = spots.get(cell.join());
          if (free && (!known || (known.price && !way.price))) {
            spots.set(cell.join(), { base: base.uid, down, right, price: way.price, gapOnly: way.gapOnly });
          }
        }),
      ),
    );
    return Array.from(spots.values());
  }

  function layCosmos(table, seat, item, pile, code) {
    const spots = cosmosSpots(table, seat, code);
    const name = '「' + nameOf(code) + '」';
    if (!spots.length) {
      pile.codes = shuffle(pile.codes.concat(code));
      autoLog(table, name + ' — 놓을 수 있는 자리가 없어 우주 더미에 도로 섞고 이동은 취소했어요.');
      return;
    }
    table.aside.push(code);
    askOne(
      table,
      seat,
      { code },
      spots.map((spot) => ({
        text: spot.price ? MKH.auto.optionWords(spot.price, nameOf) + ' — 여기에' : '여기에',
        cell: { place: spot.base, down: spot.down, right: spot.right, note: spot.price ? MKH.auto.optionWords(spot.price, nameOf) : '' },
        effects: [Object.assign({ op: 'cosmosLand', code }, spot)],
      })),
      '',
    );
  }

  /* 악몽의 틈: 덮여 있던 카드는 덱에 돌아가지 않고 게임에서 빠지고, 판과 손의 다른 사본은 버린다. */
  function purgeGapCard(table, gap) {
    const owner = table.seats[gap.owner];
    const code = gap.card;
    if (!owner || !code) {
      return;
    }
    owner.removed = (owner.removed || []).concat(code);
    gap.card = '';
    seatList(table).forEach((seat) => {
      seat.discard.push(...seat.hand.filter((one) => one === code));
      seat.hand = seat.hand.filter((one) => one !== code);
      ['play', 'threat'].forEach((zone) =>
        seat[zone].filter((one) => one.code === code).forEach((one) => leaveZone(table, seat, zone, one.uid, false)),
      );
    });
    autoLog(table, '텅 빈 공간에 덮여 있던 「' + nameOf(code) + '」을(를) 게임에서 빼고, 판과 손에 있던 다른 사본은 버렸어요.');
  }

  function effectCosmosLand(table, seat, item, effect) {
    const base = placeOf(table, effect.base);
    if (!base || !takeAside(table, effect.code)) {
      return;
    }
    const cell = [base.row + effect.down, base.col + effect.right];
    if (effect.price) {
      runEffects(table, seat, item, MKH.auto.parseEffects(effect.price));
    }
    if (effect.gapOnly) {
      placesAt(table, cell)
        .filter(isGap)
        .forEach((gap) => purgeGapCard(table, gap));
    }
    const place = newPlace(table, effect.code, ...cell);
    table.places.push(place);
    keepGaps(table);
    autoLog(table, '「' + nameOf(effect.code) + '」을(를) 판에 놓았어요.');
    if (seat.defeated || seat.atRisk) {
      return;
    }
    const go = { text: '그 장소로 이동', effects: [{ op: 'cosmosGo', uid: place.uid }] };
    const instead = MKH.auto.cosmosInstead(effect.code);
    askOne(table, seat, { code: effect.code }, instead ? [go, { text: instead.text, effects: instead.effects }] : [go], '');
  }

  function effectCosmosGo(table, seat, item, effect) {
    if (placeOf(table, effect.uid)) {
      moveSeat(table, seat, effect.uid, false);
    }
  }

  /* ── 준비 · 주요목적을 넘길 때 ── */
  function stepGapsLaid(table, step) {
    table.cosmos = true;
    layGaps(
      table,
      step.cells.map(([row, col]) => cellOf(table, row, col)),
    );
  }

  /* 아자토스: 판에 있지만 어느 장소에도 있지 않다(판 아래 「장소에 없는 적」 줄). */
  function stepFoeApart(table, step) {
    step.codes
      .filter((code) => takeAside(table, code))
      .forEach((code) => {
        table.enemies.push({ uid: nextUid(table), code, damage: 0, exhausted: false, at: '', engaged: '' });
        log(table, '「' + nameOf(code) + '」을(를) 주요사건 옆에 놓았어요(어느 장소에도 있지 않아요).');
      });
  }

  /* 남겨진 곳의 적은 조우 덱 맨 위 5장에 섞는다(조사자의 약점 적은 주인의 버린 더미로). */
  const LEFT_TOP = 5;
  function foesLeftBehind(table, foes) {
    const own = foes.filter((enemy) => ownerOf(table, enemy));
    const rest = foes.filter((enemy) => !own.includes(enemy));
    throwFoes(table, own);
    rest.forEach((enemy) => freeSeals(table, enemy));
    table.enemies = table.enemies.filter((enemy) => !foes.includes(enemy));
    table.enc.deck.unshift(...shuffle(table.enc.deck.splice(0, LEFT_TOP).concat(rest.map((enemy) => enemy.code))));
    if (rest.length) {
      autoLog(
        table,
        '남겨진 적 ' + rest.map((enemy) => '「' + nameOf(enemy.code) + '」').join(' · ') + '을(를) 조우 덱 맨 위 ' + LEFT_TOP + '장에 섞었어요.',
      );
    }
  }

  function seatsLeftBehind(table, uids) {
    standingSeats(table)
      .filter((seat) => uids.includes(seat.at))
      .forEach((seat) => {
        cardDefeat(table, seat);
        setFate(table, seat, 'killed');
      });
  }

  function stepCosmosRelaid(table, step) {
    const keep = table.places.find((place) => codeFits([step.keep], place));
    if (!keep) {
      log(table, '알림 — 「' + nameOf(step.keep) + '」이(가) 판에 없어 판을 새로 짜지 못했어요. 안내서의 배치대로 놓아 주세요.');
      return;
    }
    const gone = realPlaces(table).filter((place) => place !== keep);
    const uids = gone.map((place) => place.uid);
    seatsLeftBehind(table, uids);
    foesLeftBehind(
      table,
      table.enemies.filter((enemy) => uids.includes(enemy.at)),
    );
    table.places.filter(isGap).forEach((gap) => {
      clearAway(table, gap);
      gapCardBack(table, gap);
    });
    gone.forEach((place) => liftPlace(table, place));
    const pile = pileOf(table, step.pile);
    pile.push(...gone.filter((place) => !codeFits([step.drop], place)).map((place) => place.code));
    shufflePile(table, step.pile);
    const laid = shuffle(
      pileOf(table, step.pile)
        .splice(0, step.count)
        .concat(takeAside(table, step.add) ? step.add : []),
    );
    step.cells.forEach(([down, right]) => laid.length && table.places.push(newPlace(table, laid.shift(), keep.row + down, keep.col + right)));
    layGaps(
      table,
      step.gaps.map(([down, right]) => [keep.row + down, keep.col + right]),
    );
    autoLog(
      table,
      '「' + placeWord(keep) + '」만 남기고 판을 새로 짰어요 — 다른 장소는 우주 더미에 섞고, 새 장소 ' + step.cells.length + '곳을 덮은 채 놓았어요.',
    );
  }

  /* ── 주요사건 덱이 없어진 뒤 ── */
  function stepAgendaGone(table, step) {
    clearBoardDoom(table, true);
    table.agenda.doom = 0;
    table.noAgenda = { foe: step.foe, link: step.link, limit: step.limit, end: step.end };
    autoLog(
      table,
      '주요사건 덱이 없어졌어요 — 이제 주요사건에 놓일 파멸은 「' + nameOf(step.foe) + '」에게 놓고, 판의 파멸을 모두 거기 있는 것으로 세요.',
    );
  }

  /* 주요사건에 놓일 파멸을 대신 받는 적(없으면 false). */
  function doomToFoe(table, count) {
    const foe = table.noAgenda && count > 0 && table.enemies.find((enemy) => enemy.code === table.noAgenda.foe);
    if (!foe) {
      return false;
    }
    foe.doom = (foe.doom || 0) + count;
    autoLog(table, '「' + nameOf(foe.code) + '」에 파멸 ' + count + '(주요사건 대신) — 모두 ' + foe.doom + '.');
    return true;
  }

  function allDoomOn(table, codes) {
    return table.noAgenda && codes.split('|').includes(table.noAgenda.foe) ? totalDoom(table) : 0;
  }

  ['foeApart', 'gapsLaid', 'cosmosRelaid', 'agendaGone'].forEach((op) => (STEP_WORDS[op] = () => ''));
  Object.assign(SETUP_STEPS, { foeApart: stepFoeApart, gapsLaid: stepGapsLaid, cosmosRelaid: stepCosmosRelaid, agendaGone: stepAgendaGone });
  Object.assign(CARD_EFFECTS, { cosmosLand: effectCosmosLand, cosmosGo: effectCosmosGo });
