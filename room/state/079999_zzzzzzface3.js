  /* ── 조각 079999_zzzzzzface3.js — 진홍색 열쇠 · 헴록 베일 · 가라앉은 도시 뒷면의 일(구문 js/auto 03_syntax_vtsface3 · 01_effects_world_zzzzface3) ── */
  /* 12-23 09:35 망령 「뒷면과 토큰 몇 장 … 마저 하다」. */

  const foeNamed = (table, codes) => table.enemies.find((enemy) => codes.includes(enemy.code));

  function askHand(table, text) {
    log(table, '알림 — ' + text + ' 뒷면 글대로 손으로 해 주세요.');
  }

  /* ── 은폐 카드 · 데시데리오 ── */
  function stepMinisTo(table, step) {
    const goal = boardPlaceOf(table, step.places);
    const minis = table.minis || [];
    if (goal && minis.length) {
      table.minis = shuffle(minis.slice());
      dealMinis(table, table.minis, [goal]);
      autoLog(table, '은폐 카드 ' + minis.length + '장을 모두 「' + placeWord(goal) + '」(으)로 옮겼어요.');
    }
  }

  /* 똑같이 생긴 두 적: 하나를 처음처럼 되돌리고, 다른 하나를 같은 곳에(다시 숨지 않게 plain) — 누가 누구인지 모르게 번호를 섞는다. */
  function stepTwinFoes(table, step) {
    const first = table.enemies.find((enemy) => step.codes.includes(enemy.code));
    const other = first && step.codes.find((code) => code !== first.code);
    if (!first || !pullFace(table, other)) {
      askHand(table, '판의 「' + nameOf(step.codes[0]) + '」이나 따로 둔 다른 한 장이 없어요.');
      return;
    }
    shedAttached(table, first);
    Object.assign(first, { damage: 0, clues: 0, doom: 0, res: 0, exhausted: false, attached: [] });
    const [one, two] = shuffle([first.code, other]);
    first.code = one;
    outFoe(table, two, placeOf(table, first.at), null).plain = true;
    autoLog(table, '두 「' + nameOf(one) + '」을(를) 섞어 놓았어요 — 어느 쪽이 처음 것인지는 아무도 몰라요.');
  }

  function stepCluesHeal(table) {
    table.enemies
      .filter((enemy) => enemy.clues > 0)
      .forEach((enemy) => {
        enemy.damage = Math.max(0, (enemy.damage || 0) - enemy.clues);
        autoLog(table, '「' + nameOf(enemy.code) + '」의 단서 ' + enemy.clues + '개를 치우고 그만큼 피해를 치유했어요.');
        enemy.clues = 0;
      });
  }

  /* ── 쯔싼냥 ── */
  function stepFoesUnder(table, step) {
    const host = foeNamed(table, step.hosts);
    const prey = host ? table.enemies.filter((enemy) => enemy !== host && enemy.at === host.at && plainTraitFoe(enemy, step.trait)) : [];
    prey.forEach((enemy) => {
      liftFoe(table, enemy);
      host.attached = (host.attached || []).concat({ code: enemy.code, owner: '', hidden: true });
    });
    if (prey.length) {
      autoLog(table, '적 ' + prey.length + '장을 뒤집어 「' + nameOf(host.code) + '」 밑에 놓았어요.');
    }
  }

  const plainTraitFoe = (enemy, trait) => !isWeakness(enemy.code) && hasTraitCode(enemy.code, trait);

  /* 판의 그 특성 자산 가운데 인쇄 비용이 가장 높은 것(여럿이면 고름). */
  function effectTeamPricey(table, seat, item, effect) {
    const all = seatList(table).flatMap((owner) =>
      owner.play
        .filter((asset) => (MKH.data.card(asset.code) || {}).type_code === 'asset' && hasTraitCode(asset.code, effect.trait))
        .map((asset) => ({ owner, asset, cost: putCost(owner, asset.code, '그대로') })),
    );
    const top = Math.max(...all.map((one) => one.cost));
    const options = all
      .filter((one) => one.cost === top)
      .map(({ owner, asset }) => ({
        text: '「' + nameOf(asset.code) + '」 (' + owner.name + ' · 비용 ' + top + ')',
        tile: { card: asset.code, owner: owner.id },
        effects: [{ op: 'teamToss', owner: owner.id, uid: asset.uid }].concat(withX(effect.text, top)),
      }));
    askOne(table, seat, item, options, '버릴 자산이 없어요.');
  }

  function effectTeamToss(table, seat, item, effect) {
    leaveZone(table, table.seats[effect.owner], 'play', effect.uid, false);
  }

  /* ── 판에 놓기 ── */
  function stepAtPlace(table, step) {
    const place = boardPlaceOf(table, step.places);
    if (!place) {
      askHand(table, '그 장소가 판에 없어요.');
      return;
    }
    runEffects(table, leadOf(table), { code: table.stepFrom || table.ref, place: place.uid }, step.effects);
  }

  function stepSpawnNear(table, step) {
    const place = boardPlaceOf(table, step.places);
    const code = step.codes.find((one) => takeAside(table, one));
    const near = place ? touching(table, place) : [];
    if (!code || !near.length) {
      table.aside.push(...[code].filter(Boolean));
      askHand(table, '따로 둔 「' + nameOf(step.codes[0]) + '」이나 그 옆 장소가 없어요.');
      return;
    }
    const options = near.map((one) => ({ text: placeWord(one), tile: { place: one.uid }, effects: [{ op: 'outFoeAt', code, place: one.uid }] }));
    askOne(table, leadOf(table), { code }, options, '');
  }

  function effectOutFoeAt(table, seat, item, effect) {
    outFoe(table, effect.code, placeOf(table, effect.place), null);
  }

  /* 판 안팎 어디서든 그 카드를 한 장 꺼낸다(판의 적은 붙은 카드를 버리고). 없으면 빈 글. */
  function pullOut(table, codes) {
    const foe = foeNamed(table, codes);
    if (foe) {
      liftFoe(table, foe);
      return foe.code;
    }
    const seat = seatList(table).find((one) => one.threat.some((item) => codes.includes(item.code)));
    if (seat) {
      const item = seat.threat.find((one) => codes.includes(one.code));
      shedAttached(table, item);
      seat.threat = seat.threat.filter((one) => one !== item);
      return item.code;
    }
    const chased = (table.pursuit || []).find((one) => codes.includes(one.code));
    if (chased) {
      table.pursuit = table.pursuit.filter((one) => one !== chased);
      return chased.code;
    }
    const taken = pullCard(table, codes);
    return taken ? taken.code : '';
  }

  function stepSpawnAnywhere(table, step) {
    const place = boardPlaceOf(table, step.places);
    const code = place && pullOut(table, step.codes);
    if (code) {
      outFoe(table, code, place, null);
    } else {
      askHand(table, '「' + nameOf(step.codes[0]) + '」이나 나올 장소를 찾지 못했어요.');
    }
  }

  const GATHER_TO = {
    '따로 두기': (table, cards) => table.aside.push(...cards),
    '조우 덱에 섞기': (table, cards) => (table.enc.deck = shuffle(table.enc.deck.concat(cards))),
    '게임에서 빼기': () => undefined,
  };

  function stepGatherCards(table, step) {
    const cards = [];
    for (let code = pullOut(table, step.codes); code; code = pullOut(table, step.codes)) {
      cards.push(code);
    }
    GATHER_TO[step.to](table, cards);
    if (cards.length) {
      autoLog(table, '「' + nameOf(cards[0]) + '」 ' + cards.length + '장을 모두 찾았어요 — ' + step.to + '.');
    }
  }

  function stepLayAround(table, step) {
    const anchor = boardPlaceOf(table, step.places);
    const pile = pileOf(table, step.name);
    if (!anchor || !pile) {
      askHand(table, '가운데 장소나 「' + step.name + '」 더미가 없어요.');
      return;
    }
    const cells = step.cells.map(([row, col]) => [anchor.row + row, anchor.col + col]);
    const free = cells.filter(([row, col]) => !table.places.some((place) => place.row === row && place.col === col)).slice(0, pile.length);
    free.forEach(([row, col]) => table.places.push(newPlace(table, pile.shift(), row, col)));
    autoLog(table, '더미 「' + step.name + '」에서 장소 ' + free.length + '곳을 「' + placeWord(anchor) + '」 둘레에 깔았어요.');
  }

  function stepLaneNear(table, step) {
    if (!pullFace(table, step.code)) {
      askHand(table, '따로 둔 「' + nameOf(step.code) + '」이(가) 없어요.');
      return;
    }
    const [row, middle] = cellOf(table, step.row, step.col);
    const taken = (col) => table.places.some((place) => place.row === row && place.col === col);
    const col = [0, 1, -1, 2, -2, 3, -3].map((away) => middle + away).find((one) => !taken(one));
    const place = newPlace(table, step.code, row, col);
    table.places.push(place);
    flipToEnemy(table, place);
    autoLog(table, '「' + nameOf(step.code) + '」을(를) 판에 놓았어요.');
  }

  /* ── 셸던 · 오베니언 갱단 ── */
  function stepFoeCluesOut(table, step) {
    const from = foeNamed(table, step.from);
    const place = boardPlaceOf(table, step.places);
    const heirs = place
      ? table.enemies.filter(
          (enemy) => enemy !== from && enemy.at === place.uid && hasTraitCode(enemy.code, step.trait) && !hasTraitCode(enemy.code, 'Elite'),
        )
      : [];
    const count = Math.min(step.count, (from && from.clues) || 0);
    if (count && heirs.length) {
      const options = heirs.map((enemy) => ({
        text: '「' + nameOf(enemy.code) + '」에게 단서 1',
        tile: { card: enemy.code },
        effects: [{ op: 'clueToFoe', from: from.uid, to: enemy.uid }],
      }));
      const none = { text: '더 옮기지 않기', effects: [{ op: 'clueToFoe', from: '', to: '' }] };
      Array.from({ length: count }).forEach(() => askOne(table, leadOf(table), { code: from.code }, options.concat(none), ''));
    }
    freeClueFoes(table);
  }

  function freeClueFoes(table) {
    table.enemies.filter((enemy) => enemy.clues > 0 && enemy.engaged).forEach((enemy) => (enemy.engaged = ''));
  }

  function effectClueToFoe(table, seat, item, effect) {
    const [from, to] = [effect.from, effect.to].map((uid) => table.enemies.find((enemy) => enemy.uid === uid));
    if (from && to && from.clues > 0) {
      from.clues -= 1;
      to.clues = (to.clues || 0) + 1;
      autoLog(table, '「' + nameOf(from.code) + '」의 단서 1개를 「' + nameOf(to.code) + '」에게 옮겼어요.');
      freeClueFoes(table);
    }
  }

  /* ── 조우 덱 ── */
  function stepDiscardUnder(table, step) {
    const more = step.codes.filter((code) => takeAside(table, code));
    const cards = shuffle(table.enc.discard.splice(0).concat(more));
    table.enc.deck.push(...cards);
    autoLog(table, '조우 버린 더미를 섞어 조우 덱 맨 밑에 ' + cards.length + '장 놓았어요.');
  }

  /* 따로 둔 카드가 시나리오 더미(별의 자손)에 있을 때도 거기서 함께 고른다. */
  function stepAsideTraitSome(table, step) {
    const fits = (code) => isFoeCard(code) && hasTraitCode(code, step.trait);
    (table.piles || []).forEach((pile) => {
      table.aside.push(...pile.codes.filter(fits));
      pile.codes = pile.codes.filter((code) => !fits(code));
    });
    table.piles = (table.piles || []).filter((pile) => pile.codes.length);
    const cards = shuffle(table.aside.filter(fits)).slice(0, step.count);
    cards.forEach((code) => takeAside(table, code));
    table.enc.deck = shuffle(table.enc.deck.concat(cards));
    autoLog(table, '따로 둔 적 ' + cards.length + '장을 무작위로 조우 덱에 섞었어요.');
  }

  /* 이웃한 칸은 모두 이어진 것으로 보고 가장 가까운 조사자까지의 칸 수. */
  const touching = (table, here) => table.places.filter((place) => Math.abs(place.row - here.row) + Math.abs(place.col - here.col) === 1);

  function gridReach(table, start) {
    const reach = new Map([[start.uid, 0]]);
    const queue = [start];
    while (queue.length) {
      const here = queue.shift();
      touching(table, here)
        .filter((place) => !reach.has(place.uid))
        .forEach((place) => {
          reach.set(place.uid, reach.get(here.uid) + 1);
          queue.push(place);
        });
    }
    return Math.min(...standingSeats(table).map((seat) => (reach.has(seat.at) ? reach.get(seat.at) : Infinity)));
  }

  function stepGridStep(table, step) {
    const enemy = foeNamed(table, step.codes);
    const here = enemy && placeOf(table, enemy.at);
    if (!here || gridReach(table, here) === 0) {
      return;
    }
    const near = touching(table, here);
    const least = Math.min(...near.map((place) => gridReach(table, place)));
    const options = near
      .filter((place) => gridReach(table, place) === least && least < Infinity)
      .map((place) => ({ text: placeWord(place), tile: { place: place.uid }, effects: [{ op: 'foeToCell', uid: enemy.uid, place: place.uid }] }));
    askOne(table, leadOf(table), { code: enemy.code }, options, '갈 수 있는 이웃 장소가 없어요.');
  }

  function effectFoeToCell(table, seat, item, effect) {
    const enemy = table.enemies.find((one) => one.uid === effect.uid);
    const place = placeOf(table, effect.place);
    if (enemy && place) {
      Object.assign(enemy, { at: place.uid, engaged: '' });
      moveLog(table, '「' + nameOf(enemy.code) + '」이(가) 「' + placeWord(place) + '」(으)로 움직였어요.', enemy.code);
    }
  }

  /* ── 가장 긴 밤: 주민이 대신 희생 ── */
  function effectSacrificeOne(table, seat, item, effect) {
    const options = seatList(table).flatMap((owner) =>
      owner.play
        .filter((asset) => effect.codes.includes(asset.code))
        .map((asset) => ({
          text: '「' + nameOf(asset.code) + '」 (' + owner.name + ')',
          tile: { card: asset.code, owner: owner.id },
          effects: [{ op: 'sacrificed', owner: owner.id, uid: asset.uid, code: asset.code }],
        })),
    );
    askOne(table, seat, item, options, '희생할 카드를 조종하는 조사자가 없어요 — 다른 쪽을 골라 주세요.');
  }

  function effectSacrificed(table, seat, item, effect) {
    const owner = table.seats[effect.owner];
    const card = owner.play.find((one) => one.uid === effect.uid);
    shedAttached(table, card);
    owner.play = owner.play.filter((one) => one !== card);
    runEffects(table, seat, item, MKH.auto.parseSteps('기억 희생 ' + effect.code));
    log(table, '「' + nameOf(effect.code) + '」이(가) 조사자들을 위해 희생했어요 — 게임에서 뺐어요.');
  }

  Object.assign(SETUP_STEPS, {
    minisTo: stepMinisTo,
    twinFoes: stepTwinFoes,
    cluesHeal: stepCluesHeal,
    foesUnder: stepFoesUnder,
    atPlace: stepAtPlace,
    spawnNear: stepSpawnNear,
    spawnAnywhere: stepSpawnAnywhere,
    gatherCards: stepGatherCards,
    layAround: stepLayAround,
    laneNear: stepLaneNear,
    foeCluesOut: stepFoeCluesOut,
    discardUnder: stepDiscardUnder,
    asideTraitSome: stepAsideTraitSome,
    gridStep: stepGridStep,
  });
  Object.assign(CARD_EFFECTS, {
    teamPricey: effectTeamPricey,
    teamToss: effectTeamToss,
    outFoeAt: effectOutFoeAt,
    clueToFoe: effectClueToFoe,
    foeToCell: effectFoeToCell,
    sacrificeOne: effectSacrificeOne,
    sacrificed: effectSacrificed,
  });

  /* ── 바깥세계를 가로질러 ── */
  function stepAsideHollow(table, step) {
    step.codes
      .filter((code) => takeAside(table, code))
      .forEach((code) => {
        table.hollowOn = true;
        table.hollows = (table.hollows || []).concat({ uid: nextUid(table), code, owner: HOLLOW_ALL });
        autoLog(table, '「' + nameOf(code) + '」을(를) 모두의 공허로 따로 뒀어요.');
      });
  }

  /* 뒷면이 장소를 뒤집거나 걷기 전에: 토큰은 치우고, 조사자의 붙은 카드는 주인의 버린 더미로. */
  function emptyPlace(table, place) {
    Object.assign(place, { clues: 0, doom: 0, marks: 0 });
    const mine = (place.attach || []).filter((entry) => table.seats[entry.owner]);
    place.attach = (place.attach || []).filter((entry) => !mine.includes(entry));
    mine.forEach((entry) => {
      freeSeals(table, entry);
      attachedPile(table, entry).push(entry.code);
    });
  }

  Object.assign(SETUP_STEPS, { asideHollow: stepAsideHollow });
  Object.assign(CARD_EFFECTS, { emptyThat: thatPlace(emptyPlace) });
  Object.assign(IF_CHECKS, {
    foeShown: (table, seat, cond) => table.enemies.some((enemy) => cond.codes.includes(enemy.code) && enemy.at && !enemy.shadow),
  });
  Object.assign(STEP_GUARD_CHECKS, {
    foeUnder: (table, step) => {
      const foe = foeNamed(table, step.foeUnder.codes);
      return step.foeUnder.no !== Boolean(foe && (foe.attached || []).some((card) => card.hidden));
    },
  });
  /* 물어뜯는 이빨 뒷면 「민간인 희생 1[인원]마다」. */
  COUNT_OF['인원마다 희생 민간인'] = (table) => TOKEN_COUNTS['희생 민간인'](table);
