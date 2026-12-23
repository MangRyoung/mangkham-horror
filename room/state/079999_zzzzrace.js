  /* ── 조각 079999_zzzzrace.js — 어둠 속의 거래(이스탄불): 단서 겨루기 · 판 접어 두기 · 혼돈 토큰으로 정하는 배치 · 추격전 ── */
  /* 12-23 09:35 망령 「마저 하다」. 안내서의 「주요목적 2 준비」: 1막 장소를 그 위의 것까지 그대로 접어 두고, 그랜드 바자르 여섯 곳을 혼돈 토큰 하나로 정한 모양으로 놓는다.
     table.folded[이름] = 접어 둔 { places, enemies } — 판에 없는 것이라 세지도 겨누지도 않는다. */
  const sideCard = (table, code) => (table.agendaSide || []).find((one) => one.code === code);

  /* ── 단서 겨루기 ── */
  function cultClues(table, trait, side) {
    const foes = table.enemies.filter((enemy) => hasTraitCode(enemy.code, trait));
    return sumBy(foes, (enemy) => enemy.clues || 0) + ((sideCard(table, side) || {}).clues || 0);
  }

  function teamClues(table, at) {
    const spot = at ? boardPlaceOf(table, [at]) : null;
    return sumBy(
      standingSeats(table).filter((seat) => !at || (spot && seat.at === spot.uid)),
      (seat) => seat.clues || 0,
    );
  }

  /* 이긴 쪽을 table.raceWon 에 — 뒷면의 「먼저 도달했으면」이 읽는다. */
  function raceMet(table, seat, cond) {
    const need = actNeed(table);
    const team = teamClues(table, cond.at) >= need;
    if (!need || !(team || cultClues(table, cond.trait, cond.side) >= need)) {
      return false;
    }
    table.raceWon = team ? '조사자' : '적';
    return true;
  }

  const keyHolder = (table, codes) => seatList(table).find((seat) => seat.play.some((item) => codes.includes(item.code)));
  const keyBearer = (table, codes) => table.enemies.find((enemy) => (enemy.attached || []).some((one) => codes.includes(one.code)));

  Object.assign(IF_CHECKS, {
    clueRace: raceMet,
    keyAt: (table, seat, cond) => {
      const holder = cond.foe ? keyBearer(table, cond.codes) : keyHolder(table, cond.codes);
      const spot = boardPlaceOf(table, [cond.at]);
      return Boolean(holder && spot) && !holder.defeated && holder.at === spot.uid;
    },
    keyLost: (table, seat, cond) => {
      const holder = keyHolder(table, cond.codes);
      return Boolean(holder && holder.defeated && holder.defeated !== 'resign');
    },
  });

  STEP_GUARD_CHECKS.raceWon = (table, step) => table.raceWon === step.raceWon;

  /* 적 위의 파멸을 단서 면으로. 단서가 cap 을 넘으면 넘친 만큼 이야기 카드(드러난 단서)로. */
  function doomToClue(table, enemy, cap, side) {
    if (!enemy.doom) {
      return;
    }
    enemy.clues = (enemy.clues || 0) + enemy.doom;
    autoLog(table, '「' + nameOf(enemy.code) + '」 위의 파멸 ' + enemy.doom + '을(를) 단서 면으로 뒤집었어요 — 단서 ' + enemy.clues + '.');
    enemy.doom = 0;
    const over = cap && side ? Math.max(0, enemy.clues - cap) : 0;
    if (over) {
      enemy.clues = cap;
      side.clues = (side.clues || 0) + over;
      autoLog(
        table,
        '「' + nameOf(enemy.code) + '」 — ' + cap + '개를 넘은 단서 ' + over + '을(를) 「' + nameOf(side.code) + '」의 드러난 단서로 옮겼어요.',
      );
    }
  }

  const effectFoeDoomClue = picked((table, seat, enemy, effect, item) => doomToClue(table, enemy, effect.cap, sideCard(table, item.code)));

  function stepDoomToClue(table, step) {
    table.enemies
      .filter((enemy) => hasTraitCode(enemy.code, step.trait))
      .forEach((enemy) => doomToClue(table, enemy, step.cap, sideCard(table, step.side)));
  }

  function effectSideClue(table, seat, item, effect) {
    const side = sideCard(table, effect.code);
    if (side) {
      side.clues = Math.max(0, (side.clues || 0) + effect.by);
      autoLog(table, '「' + nameOf(side.code) + '」의 드러난 단서 ' + side.clues + '.');
    }
  }

  function effectSideClueMine(table, seat, item, effect) {
    const side = sideCard(table, effect.code);
    if (side && side.clues > 0) {
      side.clues -= 1;
      seat.clues += 1;
      autoLog(table, seat.name + ': 「' + nameOf(side.code) + '」의 드러난 단서 1개를 가져왔어요.');
    } else {
      autoLog(table, '「' + nameOf(effect.code) + '」에 가져올 단서가 없어요.');
    }
  }

  /* 어둠 속의 교단 뒷면: 앞면으로 되돌리며 일식을 하나 더하고, 조사자마다 차례대로 고른다 — 넘어갈 때 있던 일식마다 한 번 더.
     (장을 넘기면 자원 칸이 비므로 일식 수는 table.eclipse 에도 적어 둔다.) */
  function stepEclipse(table, step) {
    const had = table.eclipse || 0;
    SETUP_STEPS.threadBack(table, { code: step.code, doom: 0 });
    table.eclipse = had + 1;
    table.agenda.res = table.eclipse;
    autoLog(table, '「' + nameOf(step.code) + '」을(를) 앞면으로 되돌리고 일식 ' + table.eclipse + '개를 두었어요.');
    const hidden = table.enc.deck.concat(table.enc.discard).some((code) => isFoeOf(code, step.trait));
    const clue = { text: '드러난 단서에 단서 1 놓기', manual: false, effects: MKH.auto.parseEffects('주요사건 옆 ' + step.side + ' 단서 +1') };
    const dig = {
      text: MKH.data.traitName(step.trait) + ' 적을 찾아 뽑기 (은폐 1)',
      manual: false,
      effects: MKH.auto.parseEffects('특성 적 찾아 뽑기 ' + step.trait),
    };
    Array.from({ length: had + 1 }).forEach(() =>
      standingSeats(table).forEach((seat) => askOne(table, seat, { code: step.code }, hidden ? [clue, dig] : [clue], '')),
    );
  }

  const isFoeOf = (code, trait) => (MKH.data.card(code) || {}).type_code === 'enemy' && hasTraitCode(code, trait);

  /* ── 은폐 카드 ── */
  function stepConcealAgain(table, step) {
    const lead = standingSeats(table)[0];
    table.enemies
      .filter((enemy) => !enemy.shadow && !enemy.owner && enemy.at && hasTraitCode(enemy.code, step.trait))
      .forEach((enemy) => conceal(table, enemy, table.seats[enemy.engaged] || lead));
  }

  /* 판의 은폐 카드를 모두 섞어 판에 놓인 장소들에 고르게. */
  function stepMinisDeal(table) {
    const minis = table.minis || [];
    if (minis.length && table.places.length) {
      table.minis = shuffle(minis.slice());
      dealMinis(table, table.minis, table.places);
      autoLog(table, '은폐 카드 ' + minis.length + '장을 섞어 ' + table.places.length + '곳에 고르게 놓았어요.');
    }
  }

  /* 은폐 카드를 모두 드러낸다 — 적은 제 카드가 있던 장소로 나오고, 나머지는 치운다. */
  function stepMinisOpen(table) {
    (table.minis || [])
      .filter((mini) => mini.uid)
      .forEach((mini) => {
        const enemy = table.enemies.find((one) => one.uid === mini.uid);
        if (enemy) {
          Object.assign(enemy, { at: mini.at, shadow: false, engaged: '' });
          log(table, '은폐 카드를 드러냈어요 — 「' + nameOf(enemy.code) + '」이(가) 「' + placeWord(placeOf(table, mini.at)) + '」에 나왔어요.');
        }
      });
    table.minis = [];
  }

  /* ── 판 접어 두기 · 다시 펴기 ── 교전 중인 적은 조사자를 따라간다. */
  function stepFold(table, step) {
    const stays = (enemy) => enemy.at && !table.seats[enemy.engaged];
    table.folded = Object.assign({}, table.folded, { [step.name]: { places: table.places, enemies: table.enemies.filter(stays) } });
    table.enemies = table.enemies.filter((enemy) => !stays(enemy));
    table.places = [];
    autoLog(table, '장소 ' + table.folded[step.name].places.length + '곳을 그 위의 카드 · 토큰까지 그대로 따로 접어 뒀어요.');
  }

  /* 「○○이 그 장소의 왼쪽에 오게」: 기준 장소가 앵커에서 (row, col) 떨어진 칸에 오도록 통째로 옮겨 놓는다. */
  function stepUnfold(table, step) {
    const kept = (table.folded || {})[step.name];
    const anchor = boardPlaceOf(table, [step.at]);
    const pivot = kept && kept.places.find((place) => place.code === step.code);
    if (!kept || !anchor || !pivot) {
      return;
    }
    const [down, right] = [anchor.row + step.row - pivot.row, anchor.col + step.col - pivot.col];
    kept.places.forEach((place) => Object.assign(place, { row: place.row + down, col: place.col + right }));
    table.places = table.places.concat(kept.places);
    table.enemies = table.enemies.concat(kept.enemies);
    delete table.folded[step.name];
    settleBoard(table);
    autoLog(
      table,
      '접어 둔 장소 ' + kept.places.length + '곳을 그대로 다시 폈어요(「' + nameOf(step.code) + '」이(가) 「' + placeWord(anchor) + '」 옆).',
    );
  }

  /* 혼돈 토큰 하나를 보고 정하는 배치: 맞는 줄이 없는 토큰이면 다시 뽑는다. 더미에서 한 장은 보지 않고 게임에서 뺀다. */
  function stepTokenLayout(table, step) {
    const pile = (table.piles || []).find((one) => one.name === step.name);
    const pool = shuffle(table.bag.filter((token) => step.maps.some((map) => map.tokens.includes(token))));
    const map = step.maps.find((one) => one.tokens.includes(pool[0])) || step.maps[0];
    if (!pile) {
      return;
    }
    pile.codes = shuffle(pile.codes);
    map.cells.forEach((cell) => {
      const code = pile.codes.pop();
      if (code) {
        const place = newPlace(table, code, cell.row, cell.col);
        table.places.push(place);
        if (cell.tag) {
          setTag(table, place, cell.tag);
        }
      }
    });
    table.piles = table.piles.filter((one) => one !== pile);
    settleBoard(table);
    autoLog(table, '혼돈 토큰 「' + tokenName(pool[0] || '') + '」 — 그 배치로 장소 ' + map.cells.length + '곳을 덮어 놓았어요.');
  }

  /* ── 추격전 ── 규칙은 카드 줄 「열쇠 추격: <열쇠> → <장소>」 한 줄(결박 풀기). */
  function chaseRule(table) {
    return (table.agendaSide || []).map((one) => MKH.auto.keyChase(one.code)).find(Boolean) || null;
  }

  const carriesKey = (enemy, rule) => (enemy.attached || []).some((one) => rule.codes.includes(one.code));

  /* 약점이 아닌 적은 사냥꾼을 얻고, 열쇠가 붙은 적은 대신 그 장소로 순찰한다. 규칙이 없으면 null. */
  function chaseHunter(table, enemy) {
    const rule = chaseRule(table);
    return rule && !isWeakness(enemy.code) ? !carriesKey(enemy, rule) : null;
  }

  function chasePatrol(table, enemy) {
    const rule = chaseRule(table);
    return rule && !isWeakness(enemy.code) && carriesKey(enemy, rule) ? { goal: nameOf(rule.goal), named: true } : null;
  }

  /* 먹잇감 = 그 열쇠를 가진 조사자(가까운 조사자가 여럿일 때). */
  function chasePrey(table, enemy, seats) {
    const rule = chaseRule(table);
    const wanted = rule && !isWeakness(enemy.code) ? seats.filter((seat) => seat.play.some((item) => rule.codes.includes(item.code))) : [];
    return wanted.length ? wanted : seats;
  }

  /* 적 하나가 적 단계처럼(소진하지 않고). */
  function marchAndStrike(table, enemies) {
    const exhausted = new Map(table.enemies.map((enemy) => [enemy.uid, enemy.exhausted]));
    const others = table.enemies.filter((enemy) => !enemies.includes(enemy));
    table.enemies = enemies.filter((enemy) => !enemy.exhausted);
    enemyAttacks(table, true);
    table.enemies = others.concat(enemies.filter((enemy) => table.enemies.includes(enemy) || enemy.exhausted));
    table.enemies.forEach((enemy) => (enemy.exhausted = exhausted.get(enemy.uid)));
  }

  const effectDoomMarch = picked((table, seat, enemy) => {
    enemy.doom = 0;
    autoLog(table, '「' + nameOf(enemy.code) + '」 — 파멸 대신 적 단계처럼 움직이고 공격해요.');
    marchAndStrike(table, [enemy]);
  });

  const effectFoeGrabKey = picked((table, seat, enemy, effect) => {
    const key = seat && !isWeakness(enemy.code) && seat.play.find((item) => effect.codes.includes(item.code));
    if (!key) {
      return;
    }
    seat.play = seat.play.filter((item) => item !== key);
    attachKeyToFoe(table, enemy, effect.codes[1] || key.code);
    shiftHeldKey(table, 'enemy:' + enemy.uid, enemy.attached.length - 1);
  });

  function attachKeyToFoe(table, enemy, code) {
    enemy.attached = (enemy.attached || []).concat({ code, owner: '' });
    moveLog(table, '「' + nameOf(enemy.code) + '」이(가) 열쇠 「' + nameOf(code) + '」을(를) 가져갔어요.', code);
  }

  const effectKeyFromFoe = picked((table, seat, enemy) => {
    const rule = chaseRule(table);
    const keys = (enemy.attached || []).filter((one) => isKeyCard(one.code) && (!rule || rule.codes.includes(one.code)));
    enemy.attached = (enemy.attached || []).filter((one) => !keys.includes(one));
    keys.forEach((one) => {
      seat.play.push(playItem(table, one.code));
      moveLog(table, seat.name + ': 「' + nameOf(enemy.code) + '」에게서 열쇠 「' + nameOf(one.code) + '」을(를) 되찾았어요.', one.code, { seat });
    });
  });

  function effectFallenKeyMine(table, seat) {
    ((table.fallenHeld || {}).keys || []).forEach((code) => effectKeyToSeat(table, seat, null, { code, seat: seat.id }));
  }

  /* 주구를 찾아서 뒷면: 이긴 쪽이 열쇠를 갖는다 — 조사자면 그 장소의 조사자 가운데 고르고, 교단이면 단서가 가장 많은 적(여럿이면 대표가 고름). */
  function stepRaceKey(table, step) {
    const lead = standingSeats(table)[0];
    const item = { code: step.keys[0] };
    const spot = boardPlaceOf(table, [step.at]);
    if (table.raceWon === '조사자') {
      const near = standingSeats(table).filter((seat) => spot && seat.at === spot.uid);
      const options = (near.length ? near : standingSeats(table)).map((seat) => ({
        text: seat.name + '이(가) 열쇠를 갖기',
        tile: { who: seat.id },
        effects: [{ op: 'keyToSeat', code: step.keys[0], seat: seat.id }],
      }));
      askOne(table, lead, item, options, '열쇠를 받을 조사자가 없어요.');
      return;
    }
    const foes = table.enemies.filter((enemy) => enemy.at && !isWeakness(enemy.code) && hasTraitCode(enemy.code, step.trait));
    const most = Math.max(...foes.map((enemy) => enemy.clues || 0));
    const options = foes
      .filter((enemy) => (enemy.clues || 0) === most)
      .map((enemy) => ({
        text: '「' + nameOf(enemy.code) + '」이(가) 열쇠를 갖고 달아나기',
        tile: { enemy: enemy.uid },
        effects: [{ op: 'foeRunsWith', uid: enemy.uid, code: step.keys[1], goal: step.goal, steps: raceLead(table, step) }],
      }));
    askOne(table, lead, item, options, '열쇠를 가질 적이 판에 없어요.');
  }

  /* 교단이 조사자보다 앞선 단서 [인원]개마다 한 걸음. */
  function raceLead(table, step) {
    const more = cultClues(table, step.trait, step.side) - teamClues(table, '');
    return Math.max(0, Math.floor(more / Math.max(1, table.order.length)));
  }

  function effectFoeRunsWith(table, seat, item, effect) {
    const enemy = table.enemies.find((one) => one.uid === effect.uid);
    const goal = boardPlaceOf(table, [effect.goal]);
    if (!enemy || !takeAside(table, item.code)) {
      return;
    }
    attachKeyToFoe(table, enemy, effect.code);
    Array.from({ length: effect.steps }).forEach(() => {
      const steps = goal && enemy.at !== goal.uid ? stepsToward(table, placeOf(table, enemy.at), [goal.uid], enemy) : [];
      if (steps.length) {
        Object.assign(enemy, { at: steps[0].uid, engaged: '' });
      }
    });
    if (effect.steps) {
      autoLog(
        table,
        '「' +
          nameOf(enemy.code) +
          '」이(가) 앞선 단서만큼 ' +
          effect.steps +
          '걸음 달아나 「' +
          placeWord(placeOf(table, enemy.at)) +
          '」에 있어요.',
      );
    }
  }

  function stepAllCluesOff(table, step) {
    standingSeats(table).forEach((seat) => (seat.clues = 0));
    table.enemies.filter((enemy) => hasTraitCode(enemy.code, step.trait)).forEach((enemy) => (enemy.clues = 0));
    (table.agendaSide || []).forEach((one) => (one.clues = 0));
    autoLog(table, '조사자와 ' + MKH.data.traitName(step.trait) + ' 적, 이야기 카드 위의 단서를 모두 치웠어요.');
  }

  /* 추격전 뒷면 「조사자 수만큼 적이 있을 때까지, 차례대로 추종자가 나올 때까지 버리고 뽑는다」. */
  function stepFoesUpTo(table, step) {
    const seats = standingSeats(table);
    let turn = 0;
    while (seats.length && table.enemies.length < table.order.length && turn < 12) {
      const before = table.enemies.length;
      digTraitFoe(table, seats[turn % seats.length], step.trait);
      turn += 1;
      if (table.enemies.length === before) {
        break;
      }
    }
  }

  function digTraitFoe(table, seat, trait) {
    if (!table.enc.deck.some((code) => isFoeOf(code, trait))) {
      table.enc.deck = shuffle(table.enc.deck.concat(table.enc.discard.splice(0)));
    }
    const at = table.enc.deck.findIndex((code) => isFoeOf(code, trait));
    if (at < 0) {
      log(table, '알림 — 조우 덱 · 버린 더미에 ' + MKH.data.traitName(trait) + ' 적이 남아 있지 않아요.');
      return;
    }
    table.enc.discard.push(...table.enc.deck.splice(0, at));
    drawThisFor(table, seat, table.enc.deck.shift());
  }

  /* 「적 단계를 즉시 한 번 더 처리한다」 · 「판의 적마다 적 단계처럼(소진 없이)」. */
  function stepEnemyPhaseNow(table, step) {
    autoLog(table, step.tire ? '적 단계를 한 번 더 처리해요.' : '판의 적마다 적 단계처럼 움직이고 공격해요(소진하지 않음).');
    if (step.tire) {
      enemyAttacks(table);
    } else {
      marchAndStrike(table, table.enemies.slice());
    }
  }

  Object.assign(SETUP_STEPS, {
    doomToClue: stepDoomToClue,
    eclipse: stepEclipse,
    concealAgain: stepConcealAgain,
    minisDeal: stepMinisDeal,
    minisOpen: stepMinisOpen,
    fold: stepFold,
    unfold: stepUnfold,
    tokenLayout: stepTokenLayout,
    raceKey: stepRaceKey,
    allCluesOff: stepAllCluesOff,
    foesUpTo: stepFoesUpTo,
    enemyPhaseNow: stepEnemyPhaseNow,
  });

  Object.assign(CARD_EFFECTS, {
    foeDoomClue: effectFoeDoomClue,
    doomMarch: effectDoomMarch,
    foeGrabKey: effectFoeGrabKey,
    keyFromFoe: effectKeyFromFoe,
    fallenKeyMine: effectFallenKeyMine,
    foeRunsWith: effectFoeRunsWith,
    sideClue: effectSideClue,
    sideClueMine: effectSideClueMine,
  });
