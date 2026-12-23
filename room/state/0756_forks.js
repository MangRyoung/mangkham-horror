  /* ── 조각 0756_forks.js — 적의 갈림길: 갈 길 · 받을 적이 여럿이면 판 위 띠에서 고르기 · 다 고른 뒤 이어지는 적의 공격 ── */
  /* 12-23 09:35 망령 「아직 손으로 하는 것 … 마저 하다」: 사냥꾼 · 순찰 · 전쟁 적의 길이 갈리거나 「가장 가까운 적」이 여럿이면 「손으로 옮겨 주세요」 하고 말던 것.
     탁자가 대신 고르지는 않는다(12-09 23:52 「확실한 것만」) — 규칙대로 대표 조사자가 장소 · 적 그림에서 고르면 나머지를 마저 한다. */
  const foeOf = (table, uid) => table.enemies.find((enemy) => enemy.uid === uid);

  /* 고를 길을 띠에 올린다. how: { word(「사냥꾼」 …), goals(사냥꾼이 가던 곳), again(한 번 더 움직이는 장), strike(움직인 자리에서 바로 공격) }. */
  function askStep(table, enemy, steps, how = {}) {
    const lead = standingSeats(table)[0] || seatList(table)[0];
    if (!lead || moveAskOf(table, enemy)) {
      return;
    }
    pushDecide(table, lead, enemy, {
      hunt: enemy.uid,
      from: enemy.at,
      phase: table.phase,
      left: 1,
      options: steps.map((place) => ({
        text: placeWord(place),
        manual: false,
        tile: { place: place.uid },
        effects: [Object.assign({ op: 'foeStepTo', uid: enemy.uid, place: place.uid }, how)],
      })),
    });
    log(
      table,
      '알림 — ' +
        (how.word ? how.word + ' ' : '') +
        '「' +
        nameOf(enemy.code) +
        '」이(가) 갈 길이 ' +
        steps.length +
        '곳이에요. 대표 조사자가 판 위 띠의 「결정」에서 골라 주세요.',
    );
  }

  const moveAskOf = (table, enemy) => (table.decides || []).find((entry) => entry.hunt === enemy.uid);

  function effectFoeStepTo(table, seat, item, effect) {
    const enemy = foeOf(table, effect.uid);
    const place = placeOf(table, effect.place);
    if (!enemy || !place) {
      return;
    }
    if (effect.goals) {
      hunterArrives(table, enemy, place, effect.goals);
    } else if (effect.word === '순찰') {
      patrolStep(table, enemy, place);
    } else {
      enemy.at = place.uid;
      autoLog(table, (effect.word ? effect.word + ' ' : '') + '「' + nameOf(enemy.code) + '」이(가) 「' + placeWord(place) + '」(으)로 이동했어요.');
    }
    if (enemy.engaged && (table.seats[enemy.engaged] || {}).at !== enemy.at) {
      enemy.engaged = '';
    }
    engageIfAlone(table, enemy, null);
    if (effect.again && !enemy.engaged && !moveAskOf(table, enemy)) {
      hunterMoves(table, enemy, hunterGoals(table, enemy));
      engageIfAlone(table, enemy, null);
    }
    if (effect.strike && table.seats[enemy.engaged]) {
      enemyHits(table, enemy, table.seats[enemy.engaged]);
    }
  }

  /* 고르기 전에 그 적이 떠났거나(이동 · 소진 · 교전 · 쓰러짐) 단계가 바뀌었으면 고를 것이 없다. */
  function dropMoveAsks(table) {
    if ((table.decides || []).some((entry) => entry.hunt)) {
      table.decides = table.decides.filter((entry) => {
        const enemy = entry.hunt && foeOf(table, entry.hunt);
        return !entry.hunt || (enemy && !enemy.exhausted && enemy.at === entry.from && entry.phase === table.phase);
      });
    }
  }

  /* 규칙: 적 단계는 모두 움직인 뒤에 공격한다 — 고를 길이나 교전할 조사자가 남아 있으면 공격을 미뤄 두고, 다 고른 조작의 끝에 이어서 한다. */
  const foeAsks = (table) => (table.decides || []).filter((entry) => entry.hunt || entry.engage);

  function holdAttacks(table) {
    if (!foeAsks(table).length) {
      return false;
    }
    table.strikeWait = table.round + '|' + table.phase;
    log(table, '적의 움직임 · 교전을 먼저 정해 주세요 — 판 위 띠의 「결정」에서 다 고르면 적의 공격이 저절로 이어져요.');
    return true;
  }

  function resumeAttacks(table) {
    if (!table.strikeWait) {
      return;
    }
    if (table.strikeWait !== table.round + '|' + table.phase) {
      delete table.strikeWait;
      log(table, '알림 — 적의 움직임을 다 고르지 않고 넘어가서 적의 공격을 하지 않았어요. 필요하면 적을 눌러 「공격」을 해 주세요.');
    } else if (!foeAsks(table).length) {
      delete table.strikeWait;
      strikeAll(table);
    }
  }

  /* ── 받을 적이 여럿일 때 ── */
  /* 고른 적(effect.pin)이 있으면 그 적, 후보가 하나면 그것, 여럿이면 그 조사자(없으면 대표)에게 묻고 null — 고르면 같은 일을 그 적으로 다시 한다. */
  function oneFoe(table, seat, item, effect, foes) {
    if (effect.pin) {
      return foeOf(table, effect.pin) || null;
    }
    if (foes.length > 1) {
      askOne(
        table,
        seat || standingSeats(table)[0] || seatList(table)[0],
        item,
        foes.map((enemy) => ({ text: nameOf(enemy.code), tile: { enemy: enemy.uid }, effects: [Object.assign({}, effect, { pin: enemy.uid })] })),
        '맞는 적이 없어요.',
      );
      return null;
    }
    return foes[0] || null;
  }

  Object.assign(CARD_EFFECTS, {
    foeStepTo: effectFoeStepTo,
    warHit: (table, seat, item, effect) => {
      const [enemy, target] = [foeOf(table, effect.from), foeOf(table, effect.uid)];
      if (enemy && target) {
        warStrike(table, enemy, target);
      }
    },
  });
