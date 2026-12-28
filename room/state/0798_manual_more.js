  /* ── 조각 0798_manual_more.js — 따로 둔 조우 세트 · 더미 통째로 · 장소에 카드 놓기 · 장소 비우기 · 장 동안 특성 적 키워드 ── */
  /* 12-21 망령 「1~4 전부 다 해봐」(조작 검토의 넷):
     ① 단계 · 라운드를 손으로 고친다 — 「다음 단계」를 잘못 눌렀을 때 · 효과로 단계를 건너뛸 때. 단계가 하는 일(파멸 · 정비 · 강제)은 하지 않는다(이미 생긴 일은 되돌리기 · − + 로). */
  function setPhaseByHand(table, phase) {
    if (!PHASES[phase] || table.phase === phase) {
      return;
    }
    table.phase = phase;
    log(table, '단계를 손으로 ' + PHASES[phase] + ' 단계로 바꿨어요(단계가 하는 일은 하지 않았어요).');
  }

  function setRoundByHand(table, by) {
    const before = table.round;
    table.round = Math.max(1, table.round + Number(by));
    if (table.round !== before) {
      log(table, '라운드 수를 손으로 ' + before + ' → ' + table.round + '(으)로 고쳤어요.');
    }
  }

  /* ② 무작위 고르기 도우미(「무작위 조사자 · 장소 · 적 하나」 — 주사위 대신): 고르기만 하고 기록에 남긴다. 표: 종류 → [이름, 후보(table, seat) → 이름들]. */
  const RANDOM_PICKS = {
    seat: ['조사자', (table) => standingSeats(table).map((seat) => seat.name)],
    place: ['공개한 장소', (table) => table.places.filter((place) => place.revealed).map((place) => nameOf(place.code))],
    anyPlace: [
      '판의 장소(공개 전 포함)',
      (table) =>
        table.places.map((place) => (place.revealed ? nameOf(place.code) : '공개 전 장소 (' + (place.row + 1) + '줄 ' + (place.col + 1) + '칸)')),
    ],
    enemy: [
      '판의 적',
      (table) => table.enemies.map((enemy) => nameOf(enemy.code) + (placeOf(table, enemy.at) ? ' @ ' + placeWord(placeOf(table, enemy.at)) : '')),
    ],
    enemyHere: ['내 장소의 적', (table, seat) => table.enemies.filter((enemy) => seat && enemy.at === seat.at).map((enemy) => nameOf(enemy.code))],
    hand: ['내 손 카드', (table, seat) => (seat ? seat.hand.map((code) => nameOf(code)) : [])],
    asset: ['내 플레이 영역 카드', (table, seat) => (seat ? seat.play.map((item) => nameOf(item.code)) : [])],
  };

  function randomPickKinds() {
    return Object.entries(RANDOM_PICKS).map(([kind, [label]]) => [kind, label]);
  }

  function randomPick(table, kind, seat) {
    const [label, list] = RANDOM_PICKS[kind] || ['', () => []];
    const names = list(table, seat);
    if (!names.length) {
      log(table, '알림 — 무작위로 고를 ' + label + '이(가) 없어요.');
      return '';
    }
    const picked = names[Math.floor(Math.random() * names.length)];
    log(
      table,
      (seat && ['hand', 'asset', 'enemyHere'].includes(kind) ? seat.name + ': ' : '') +
        '무작위 — ' +
        label +
        ' ' +
        names.length +
        ' 가운데 「' +
        picked +
        '」.',
    );
    return picked;
  }

  /* ④ 자산이 받은 피해 · 공포 1을 다른 자산 · 조사자에게 옮긴다(「Move 1 horror from X to …」 — 네크로노미콘 · 얼어붙은 자의 서 …). 손으로 하는 일이라 거리를 따지지 않는다.
     받을 곳: 조사자 누구든(「seat:<자리>」), 그 종류의 한도(체력 · 정신력)가 있는 다른 자산(「<자리>:<uid>」). */
  function hurtMoveTargets(table, kind, skipUid) {
    const seats = seatList(table).map((seat) => ({ id: 'seat:' + seat.id, who: seat.id }));
    const assets = seatList(table).flatMap((seat) =>
      seat.play
        .filter((item) => item.uid !== skipUid && soakLimit(item, kind) > 0)
        .map((item) => ({ id: seat.id + ':' + item.uid, card: item.code, owner: seat.id })),
    );
    return seats.concat(assets);
  }

  function moveHurt(table, seat, uid, kind, target) {
    const item = seat.play.concat(seat.threat || []).find((entry) => entry.uid === uid);
    const [where, rest] = String(target).split(':');
    const toSeat = where === 'seat' ? table.seats[rest] : null;
    const toItem = where === 'seat' ? null : (table.seats[where] || { play: [] }).play.find((entry) => entry.uid === rest) || null;
    if (!item || !(item[kind] > 0) || (!toSeat && !toItem)) {
      return;
    }
    item[kind] -= 1;
    (toSeat || toItem)[kind] = ((toSeat || toItem)[kind] || 0) + 1;
    const word = TAKE_WORDS[kind];
    log(
      table,
      seat.name +
        ': 「' +
        nameOf(item.code) +
        '」의 ' +
        word +
        ' 1을(를) ' +
        (toSeat ? toSeat.name : '「' + nameOf(toItem.code) + '」') +
        '(으)로 옮겼어요.',
    );
    if (toItem && soakFull(toItem)) {
      tellFull(table, toItem, kind);
    }
  }

  /* 12-21 망령 「조작쪽도 더 개선할 만한 것이 있나 검토」: 대표 조사자를 손으로 바꾼다 — 대표는 차례 맨 앞 자리(table.order[0])라 그 조사자를 맨 앞으로 옮긴다
     (대표가 쓰러졌을 때 · 라운드마다 대표를 다시 정하는 팀 · 「대표 조사자가 …」 효과를 받을 사람을 바꿀 때). */
  function setLead(table, seatId) {
    if (!table.seats[seatId] || table.order[0] === seatId) {
      return;
    }
    table.order = [seatId].concat(table.order.filter((id) => id !== seatId));
    log(table, '대표 조사자를 ' + table.seats[seatId].name + '(으)로 바꿨어요.');
  }

  /* 12-19 22:55 시험방 제보(과외 활동 · 도박장은 언제나 이긴다) · 망령 「손 조작 자유도 좀 늘리고. 수동 처리는 다 할 수 있어야」:
     뒷면 · 장소 글이 쓰는 일을 세팅 일로 더하고(js/auto.js SYNTAX 의 「세팅: …」), 같은 일을 탁자의 손 조작(더미 창 · 따로 둔 카드 창)도 쓴다. */
  function encounterSetOf(code) {
    return (MKH.data.card(code) || {}).encounter_code || '';
  }

  function encounterSetName(set) {
    const meta = ((MKH.data.state.meta || {}).encounters || {})[set];
    return (meta && meta.name) || set.replace(/_/g, ' ');
  }

  /* 적힌 장소(번호 · 같은 영어 이름 · 「대표」 = 대표 조사자의 장소) 가운데 판에 있는 첫 장소. */
  /* 12-23 문제의 실마리를 따라서 「머를 가빈이 있는 장소」: 장소에 놓인 이야기 자산의 번호면 그 장소. */
  function laidSpot(table, codes) {
    return table.places.find((place) => (place.attach || []).some((one) => codes.includes(one.code || one))) || null;
  }

  /* 12-28 단추를 마구 눌러 본 시험(달아남 적의 공격): 적힌 장소가 하나도 없으면(달아남 적 거의 모두 — 갈 곳이 따로 안 적혀 있다) 찾을 장소도 없다.
     12-23 에 아래 「곳:」 줄이 생긴 뒤로 빈 목록에서 멈춰, 달아남 적을 공격하거나 그 적이 공격할 때마다 조작이 들어가지 않았다. */
  function boardPlaceOf(table, codes) {
    if (!codes.length) {
      return null;
    }
    const lead = table.seats[table.order[0]];
    if (codes.includes('대표')) {
      return lead ? placeOf(table, lead.at) : null;
    }
    /* 12-23 한겨울 무도회 「가장 오른쪽 [2층]」 · 「로비 바로 위」: 준비 때의 칸 「칸:줄,칸」. */
    const cell = codes.find((code) => code.startsWith('칸:'));
    if (cell) {
      const [row, col] = cellOf(table, ...cell.slice(2).split(',').map(Number));
      return table.places.find((one) => one.row === row && one.col === col) || null;
    }
    /* 12-23 생명과 죽음의 의식 뒷면 「조사자가 없는 무작위 장소로」: 자리를 고르는 말(「곳:무작위.조사자.없는」)로 한 곳이 정해질 때만. */
    if (codes[0].startsWith(SPOT_WORDS)) {
      const spots = asidePickPlaces(table, codes);
      return spots.length === 1 ? spots[0] : null;
    }
    /* 12-20 16:24 요스의 심연 「이 깊이 단계에서 조사자들이 시작한 장소」(0799 stepPursuitStart). */
    if (codes.includes('출발')) {
      return placeOf(table, table.pursuitStart) || null;
    }
    /* 12-21 돌아온 에식스 카운티 특급열차 「차장」 「출현 — 가장 왼쪽에 있는 장소」: 가장 왼쪽 칸의 장소가 하나일 때만. */
    if (codes.includes('가장왼쪽')) {
      const col = Math.min(...table.places.map((one) => one.col));
      const edge = table.places.filter((one) => one.col === col);
      return edge.length === 1 ? edge[0] : null;
    }
    const live = placeOf(table, table.revealing);
    if (live && codeFits(codes, live)) {
      return live;
    }
    const place =
      table.places.find((one) => codeFits(codes, one) || codes.some((code) => standsFor(table, one, code))) || spreadPlaces(table, codes)[0];
    /* 12-20 꿈속의 카르코사 「창백한 가면을 쓴 남자가 있는 장소에 하스터 출현」: 장소가 아니라 판의 적 번호면 그 적이 있는 장소. */
    const foe = place
      ? null
      : table.enemies.find((enemy) => enemy.at && (codeFits(codes, enemy) || codes.some((code) => sameCard(enemy.code, code))));
    /* 12-22 이방인을 찾아서(v.III): 방금 쓰러진 적이 있던 장소(table.leftAt). */
    const gone = place || foe ? '' : codes.map((code) => (table.leftAt || {})[code]).find(Boolean);
    return place || (foe && placeOf(table, foe.at)) || placeOf(table, gone) || laidSpot(table, codes);
  }

  /* 조우 덱에 들어가는 카드(적 · 재앙)만 — 시나리오 세트의 장소 · 이야기 자산은 따로 둔 채로. */
  function deckCardOf(set) {
    return (code) => encounterSetOf(code) === set && DECK_TYPES.includes((MKH.data.card(code) || {}).type_code);
  }

  /* 따로 둔 카드 · 시나리오 더미에서 그 세트의 적 · 재앙을 모두 꺼낸다(꺼낸 번호들). */
  function takeAsideSet(table, set) {
    const fits = deckCardOf(set);
    const taken = table.aside.filter(fits);
    table.aside = table.aside.filter((code) => !fits(code));
    (table.piles || []).forEach((pile) => {
      taken.push(...pile.codes.filter(fits));
      pile.codes = pile.codes.filter((code) => !fits(code));
    });
    return taken;
  }

  /* 따로 둔 세트(들)를 통째로 조우 덱에 섞는다. */
  function asideSetsIntoDeck(table, sets) {
    const found = sets.map((set) => ({ set, codes: takeAsideSet(table, set) })).filter((one) => one.codes.length);
    const taken = found.flatMap((one) => one.codes);
    if (!taken.length) {
      log(table, '알림 — 따로 둔 카드 · 더미에 섞을 조우 세트(' + sets.map(encounterSetName).join(' · ') + ')가 없어요.');
      return 0;
    }
    table.enc.deck = shuffle(table.enc.deck.concat(taken));
    moveLog(
      table,
      '조우 세트 「' + found.map((one) => encounterSetName(one.set)).join(' · ') + '」 ' + taken.length + '장을 조우 덱에 섞었어요.',
      taken[0],
    );
    return taken.length;
  }

  function stepAsideSetsIntoDeck(table, step) {
    asideSetsIntoDeck(table, step.sets);
  }

  /* 따로 둔 세트의 적 가운데 무작위 하나를 그 장소에 출현시킨다(나머지는 따로 둔 채로). */
  function asideSetSpawn(table, sets, place) {
    const enemies = table.aside.filter((code) => sets.includes(encounterSetOf(code)) && (MKH.data.card(code) || {}).type_code === 'enemy');
    const piled = (table.piles || []).flatMap((pile) =>
      pile.codes.filter((code) => sets.includes(encounterSetOf(code)) && (MKH.data.card(code) || {}).type_code === 'enemy'),
    );
    const code = shuffle(enemies.concat(piled))[0];
    if (!code || !place) {
      log(
        table,
        '알림 — 따로 둔 세트(' +
          sets.map(encounterSetName).join(' · ') +
          ')의 적' +
          (code ? '이 나올 장소가 판에 없어요.' : '이 없어요.') +
          ' 손으로 해 주세요.',
      );
      return false;
    }
    if (!takeAside(table, code)) {
      takeFromPiles(table, code);
    }
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: false, at: place.uid, engaged: '' };
    table.enemies.push(enemy);
    log(
      table,
      '따로 둔 「' +
        encounterSetName(encounterSetOf(code)) +
        '」에서 무작위로 「' +
        nameOf(code) +
        '」을(를) 「' +
        placeWord(place) +
        '」에 출현시켰어요.',
    );
    engageIfAlone(table, enemy, null);
    return true;
  }

  function stepAsideSetSpawn(table, step) {
    asideSetSpawn(table, step.sets, boardPlaceOf(table, step.places));
  }

  /* 장소에 카드 놓기: 따로 둔 카드(없으면 더미 · 조우 덱 · 버린 더미)에서 꺼내 그 장소의 붙은 카드 줄에(이야기 자산 — 피터 클로버 등). */
  function stepPlaceCard(table, step) {
    const place = boardPlaceOf(table, step.places);
    step.codes.forEach((code) => {
      if (!place) {
        log(table, '알림 — 「' + nameOf(code) + '」을(를) 놓을 장소가 판에 없어요. 따로 둔 카드 창의 「장소에 놓기」로 손으로 놓아 주세요.');
        return;
      }
      const zones = [table.enc.deck, table.enc.discard];
      const zone = zones.find((cards) => cards.includes(code));
      if (!takeAside(table, code) && !takeFromPiles(table, code) && zone) {
        zone.splice(zone.indexOf(code), 1);
      }
      place.attach = (place.attach || []).concat(code);
      moveLog(table, '「' + nameOf(code) + '」을(를) 「' + placeWord(place) + '」에 놓았어요.', code);
    });
  }

  /* 장소 비우기: 그 장소의 조사자와 교전하지 않은 적을 다른 장소로(교전한 적은 조사자를 따라간다). */
  function stepEmptyPlace(table, step) {
    const from = boardPlaceOf(table, step.from);
    const to = boardPlaceOf(table, step.to);
    if (!from || !to) {
      log(table, '알림 — 옮길 장소(' + nameOf(step.from[0]) + ' → ' + nameOf(step.to[0]) + ')가 판에 없어요. 손으로 옮겨 주세요.');
      return;
    }
    const seats = seatList(table).filter((seat) => seat.at === from.uid);
    seats.forEach((seat) => (seat.at = to.uid));
    table.enemies
      .filter((enemy) => enemy.at === from.uid)
      .forEach((enemy) => {
        enemy.at = to.uid;
      });
    log(table, '「' + placeWord(from) + '」의 조사자 · 적을 「' + placeWord(to) + '」(으)로 옮겼어요.');
  }

  /* 찾아 적 출현: 조우 덱 → 버린 더미 → 따로 둔 카드 · 더미 차례로 그 특성(「적」이면 아무) 적을 찾아 그 장소에. 조우 덱은 섞는다. */
  function stepFindSpawn(table, step) {
    /* 12-22 실타래 같은 운명 「가장 먼 장소에 출현」: 후보가 여럿이면 판 위 띠에서 고른다. */
    const picks = asidePickPlaces(table, step.places);
    const place = picks ? picks[0] : boardPlaceOf(table, step.places);
    /* 12-20: 찾는 것이 카드 번호면 그 카드(공포의 추격자 02141). */
    const byCode = /^\d{5}/.test(step.find);
    const fits = (code) =>
      (MKH.data.card(code) || {}).type_code === 'enemy' && (byCode ? sameCard(code, step.find) : step.find === '적' || hasTraitCode(code, step.find));
    const zones = [table.enc.deck, table.enc.discard, table.aside].concat(
      (table.piles || []).map((pile) => pile.codes),
      step.victory ? [table.victory] : [],
    );
    const zone = zones.find((cards) => cards.some(fits));
    const held = voidFoe(table, fits);
    if (held && place) {
      fromPursuit(table, held.uid, place.uid);
      shuffle(table.enc.deck);
      return;
    }
    if (!place || !zone) {
      log(table, '알림 — ' + (place ? '찾는 적(' + step.find + ')이 없어요.' : '적이 나올 장소가 판에 없어요.') + ' 손으로 해 주세요.');
      return;
    }
    const code = zone.find(fits);
    zone.splice(zone.indexOf(code), 1);
    shuffle(table.enc.deck);
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: Boolean(step.exhausted), at: place.uid, engaged: '' };
    if (step.clues) {
      enemy.clues = step.clues * (step.perSeat ? table.order.length : 1);
    }
    if (picks && picks.length > 1) {
      table.enemies.push(askSpawn(table, Object.assign(enemy, { at: '' }), picks, (ASIDE_PICKS[step.places[0]] || { name: '카드 글의 장소' }).name));
      return;
    }
    table.enemies.push(enemy);
    log(
      table,
      '「' +
        nameOf(code) +
        '」을(를) 찾아 「' +
        placeWord(place) +
        '」에 ' +
        (step.exhausted ? '소진된 채로 ' : '') +
        '출현시켰어요(조우 덱을 섞음).',
    );
    if (!step.exhausted) {
      engageIfAlone(table, enemy, null);
    }
  }

  /* 판의 그 적을 그 장소 쪽으로 한 걸음 — 길이 갈리면 고른다(실험체 → 기숙사). */
  function stepFoeStep(table, step) {
    const goal = boardPlaceOf(table, step.places);
    table.enemies
      .filter((enemy) => step.codes.includes(enemy.code) && enemy.at)
      .forEach((enemy) => {
        const steps = goal && enemy.at !== goal.uid ? stepsToward(table, placeOf(table, enemy.at), [goal.uid], enemy) : [];
        if (steps.length > 1) {
          askStep(table, enemy, steps);
          return;
        }
        if (!steps.length) {
          log(
            table,
            '알림 — 「' +
              nameOf(enemy.code) +
              '」을(를) ' +
              (goal ? '한 걸음 옮길 길이 없어요' : '옮길 장소가 판에 없어요') +
              '. 손으로 옮겨 주세요.',
          );
          return;
        }
        moveEnemyTo(table, enemy, steps[0].uid);
        log(table, '「' + nameOf(enemy.code) + '」이(가) 「' + nameOf(steps[0].code) + '」(으)로 한 걸음 움직였어요.');
      });
  }

  function stepEveryoneTakes(table, step) {
    const seats = step.fallen
      ? seatList(table).filter((seat) => DEFEAT_KINDS.includes(seat.defeated) || seat.defeated === 'card')
      : standingSeats(table);
    if (step.field === 'alarm') {
      seats.forEach((seat) => raiseAlarm(table, seat, step.by));
      return;
    }
    seats.forEach((seat) => (seat[step.field] = (seat[step.field] || 0) + step.by));
    autoLog(table, '모든 조사자가 ' + (step.field === 'damage' ? '피해 ' : '공포 ') + step.by + '을(를) 받았어요.');
  }

  /* ── 12-20 주요사건 · 목적 뒷면 채우기(카드 번호 순서대로)에서 늘어난 세팅 일 ── */
  function stepEnemyDoom(table, step) {
    const foes = table.enemies.filter((enemy) => step.codes.some((code) => sameCard(enemy.code, code)));
    foes.forEach((enemy) => (enemy.doom = (enemy.doom || 0) + step.by));
    autoLog(
      table,
      foes.length ? foes.map((enemy) => nameOf(enemy.code)).join(', ') + '에 파멸 ' + step.by + '을(를) 놓았어요.' : '파멸을 놓을 적이 판에 없어요.',
    );
  }

  function sameCard(code, wanted) {
    return code === wanted || code.replace(/[ab]$/, '') === wanted.replace(/[ab]$/, '');
  }

  /* 따로 둔 카드의 적 하나를 그 장소(「무작위」 = 판의 장소 중 무작위 · 「대표」 = 대표 조사자 장소)에 — 피해를 얹을 수 있다(인원 = 조사자 수만큼). */
  /* 12-20 「남은 것 더 진행」: 컬렉션에서(따로 둔 곳에 없으면 그 번호로 새로 — 발루시아의 선봉장 · 애슐리 클라크),
     장소 「파멸최다」(파멸이 가장 많은 장소) · 「먼곳」(모든 조사자에게서 가장 먼 장소) — 후보가 여럿이면 판 위 띠 「출현 장소 고르기」. */
  function stepAsideSpawn(table, step) {
    /* 12-20 치명적인 신기루: 따로 둔 적이 시나리오 더미(「기억」 적)에 있으면 거기서 꺼내 온다. */
    pileToAside(table, step.codes);
    const kept = table.aside.find((item) => step.codes.some((wanted) => sameCard(item, wanted)));
    const code = kept || (step.collection && MKH.data.card(step.codes[0]) ? step.codes[0] : '');
    const picks = asidePickPlaces(table, step.places);
    const place = picks
      ? picks.length === 1 && picks[0]
      : step.places.includes('무작위')
        ? shuffle(table.places.slice())[0]
        : boardPlaceOf(table, step.places);
    if (code && picks && picks.length > 1) {
      takeAsideCode(table, kept);
      const enemy = { uid: nextUid(table), code, damage: spawnDamage(table, step), exhausted: Boolean(step.exhausted), at: '', engaged: '' };
      table.enemies.push(askSpawn(table, enemy, picks, (ASIDE_PICKS[step.places[0]] || { name: '적힌 곳' }).name));
      return;
    }
    if (!code || !place) {
      log(
        table,
        '알림 — ' + (code ? '적이 나올 장소가 판에 없어요.' : '따로 둔 「' + nameOf(step.codes[0]) + '」이(가) 없어요.') + ' 손으로 해 주세요.',
      );
      return;
    }
    takeAsideCode(table, kept);
    const damage = spawnDamage(table, step);
    /* 12-20 대니얼 체스터필드(03182 — 앞 자산 · 뒤 적): 적힌 번호가 면(a · b)까지 적혀 있으면 그 면으로. */
    const face = step.codes.find((wanted) => /[ab]$/.test(wanted) && sameCard(code, wanted)) || code;
    /* 12-20 달 도마뱀 · 인스머스 쇼고스 · 오세이로스 마쉬 「소진된 채로」: 소진이면 교전하지 않는다. */
    const enemy = { uid: nextUid(table), code: face, damage, exhausted: Boolean(step.exhausted), at: place.uid, engaged: '' };
    table.enemies.push(enemy);
    autoLog(
      table,
      (kept ? '따로 둔 「' : '컬렉션의 「') +
        nameOf(face) +
        '」을(를) 「' +
        placeWord(place) +
        '」에 ' +
        (step.exhausted ? '소진된 채로 ' : '') +
        '출현시켰어요' +
        (damage ? '(피해 ' + damage + ').' : '.'),
    );
    /* 은폐가 있는 적은 곧 그림자 속으로 숨으니(enemiesEntered) 교전을 묻지 않는다. 「대표 조사자와 교전한 채로」면 그 사람과 바로. */
    if (!step.exhausted && !concealCount(table, enemy)) {
      engageIfAlone(table, enemy, step.withLead ? leadOf(table) : null);
    }
  }

  function pileToAside(table, codes) {
    const piled = (table.piles || []).flatMap((pile) => pile.codes).find((item) => codes.some((wanted) => sameCard(item, wanted)));
    if (piled && !table.aside.some((item) => codes.some((wanted) => sameCard(item, wanted))) && takeFromPiles(table, piled)) {
      table.aside.push(piled);
    }
  }

  function spawnDamage(table, step) {
    return step.damage * (step.per ? Math.max(1, table.order.length) : 1);
  }

  function takeAsideCode(table, code) {
    if (code) {
      table.aside.splice(table.aside.indexOf(code), 1);
    }
  }

  /* 출현 장소 낱말: 맞는 장소들(없으면 판의 모든 장소). 낱말이 아니면 null. */
  const ASIDE_PICKS = {
    파멸최다: {
      name: '파멸이 가장 많은 장소',
      find: (table) => {
        const most = Math.max(0, ...table.places.map((place) => place.doom || 0));
        return table.places.filter((place) => (place.doom || 0) === most);
      },
    },
    먼곳: { name: '모든 조사자에게서 가장 먼 장소', find: (table) => SPAWN_PICKS['모두에게서 가장 먼 장소'](table) },
  };

  const SPOT_WORDS = '곳:';

  function asidePickPlaces(table, places) {
    if (places[0].startsWith(SPOT_WORDS)) {
      const spots = spotsByWords(table, places.join('|').slice(SPOT_WORDS.length));
      return spots.length ? spots : [];
    }
    const pick = ASIDE_PICKS[places[0]];
    if (!pick) {
      return null;
    }
    const found = pick.find(table);
    return found.length ? found : table.places.slice();
  }

  /* 카드 효과로 쓰러진 조사자: 외상은 카드 · 결말 글대로(탁자는 적지 않는다). 「card」는 피해 · 공포 한도와 상관없어 저절로 일어서지 않는다. */
  function cardDefeat(table, seat) {
    seat.defeated = 'card';
    table.enemies.filter((enemy) => enemy.engaged === seat.id).forEach((enemy) => (enemy.engaged = ''));
    dropHeld(table, seat, '쓰러짐');
    autoLog(table, seat.name + ': 카드 효과로 쓰러져 이번 시나리오에서 빠져요(외상은 카드 · 결말 글대로).');
    noteLeftBehind(table, seat);
  }

  /* 에식스 카운티 특급열차: 가장 왼쪽 장소(들)를 게임에서 — 승점이 있고 단서가 없으면 승점 더미로. 거기 조사자는 쓰러지고 적 · 붙은 카드는 버린다. */
  function stepRemoveLeftmost(table, step) {
    for (let left = 0; left < step.count && table.places.length; left += 1) {
      const col = Math.min(...table.places.map((place) => place.col));
      const edge = table.places.filter((place) => place.col === col);
      if (edge.length !== 1) {
        log(table, '알림 — 가장 왼쪽 장소가 여럿이에요. 손으로 치워 주세요.');
        return;
      }
      const place = edge[0];
      standingSeats(table)
        .filter((seat) => seat.at === place.uid)
        .forEach((seat) => cardDefeat(table, seat));
      ridesRight(table, place);
      table.enemies
        .filter((enemy) => enemy.at === place.uid)
        .forEach((enemy) => {
          shedAttached(table, enemy);
          throwFoes(table, [enemy]);
        });
      table.enemies = table.enemies.filter((enemy) => enemy.at !== place.uid);
      (place.attach || []).forEach((item) => table.enc.discard.push(item.code || item));
      table.places = table.places.filter((item) => item !== place);
      const victory = hasVictory(table, place.code) && !place.clues;
      (victory ? table.victory : []).push(place.code);
      autoLog(
        table,
        '가장 왼쪽 장소 「' + placeWord(place) + '」을(를) ' + (victory ? '승점 더미로' : '게임에서 뺐어요') + ' — 거기 있던 적 · 카드는 버렸어요.',
      );
    }
  }

  function stepGatherClues(table, step) {
    const place = boardPlaceOf(table, step.places);
    if (!place) {
      log(table, '알림 — 단서를 모을 장소가 판에 없어요. 손으로 해 주세요.');
      return;
    }
    let total = 0;
    table.places.forEach((other) => {
      total += other.clues || 0;
      other.clues = 0;
    });
    seatList(table).forEach((seat) => {
      total += seat.clues || 0;
      seat.clues = 0;
    });
    place.clues = total;
    autoLog(table, '판의 단서 ' + total + '개를 모두 「' + placeWord(place) + '」에 모았어요.');
  }

  function stepClearPlaceClues(table) {
    table.places.forEach((place) => (place.clues = 0));
    autoLog(table, '모든 장소의 단서를 치웠어요.');
  }

  function stepAsideToEach(table, step) {
    standingSeats(table).forEach((seat) => {
      const code = table.aside.find((item) => step.codes.some((wanted) => sameCard(item, wanted)));
      if (!code) {
        log(table, '알림 — ' + seat.name + '에게 줄 따로 둔 「' + nameOf(step.codes[0]) + '」이(가) 없어요.');
        return;
      }
      table.aside.splice(table.aside.indexOf(code), 1);
      putInPlay(table, seat, playItem(table, code));
      autoLog(table, seat.name + ': 따로 둔 「' + nameOf(code) + '」을(를) 플레이 영역에 놓았어요.');
    });
  }

  /* 과외 활동 1b: 버린 더미가 n장 이상인 조사자마다 공포(높은 칸이 먼저). */
  function stepDiscardHorror(table, step) {
    const rungs = step.rungs.slice().sort((left, right) => right[0] - left[0]);
    standingSeats(table).forEach((seat) => {
      const rung = rungs.find(([at]) => seat.discard.length >= at);
      if (rung) {
        seat.horror += rung[1];
        autoLog(table, seat.name + ': 버린 더미 ' + seat.discard.length + '장 — 공포 ' + rung[1] + '.');
      }
    });
  }

  /* 12-21: 외상이 적힌 꼴(「모두 쓰러짐 외상 육체 1」)이면 쓰러진 조사자의 자리에 외상을 적어 둔다 — 끝내기 창 정산 칸이 미리 넣는다(room/table settleBase). */
  const TRAUMA_WORDS = { physical: '육체적', mental: '정신적' };

  function addTrauma(table, seat, kind, count) {
    seat.trauma = Object.assign({ physical: 0, mental: 0 }, seat.trauma);
    seat.trauma[kind] += count;
    autoLog(table, seat.name + ': ' + TRAUMA_WORDS[kind] + ' 외상 ' + count + ' — 끝내기 창의 정산 칸에 넣어 둘게요.');
  }

  function stepAllDefeated(table, step) {
    standingSeats(table).forEach((seat) => {
      cardDefeat(table, seat);
      if (step && step.trauma) {
        addTrauma(table, seat, step.trauma, step.count);
      }
    });
  }

  /* 12-21 「가장 왼쪽 장소를 공개하고 모두 거기서 시작」(에식스 카운티 특급열차): 가장 왼쪽 칸의 장소가 하나일 때만 — 여럿이면 알리고 띠로. */
  function stepSeatsToLeft(table) {
    const col = Math.min(...table.places.map((place) => place.col));
    const edge = table.places.filter((place) => place.col === col);
    if (edge.length !== 1) {
      log(table, '알림 — 가장 왼쪽 장소가 하나가 아니라 시작 장소를 정하지 못했어요. 판 위 띠에서 골라 주세요.');
      return;
    }
    seatList(table).forEach((seat) => (seat.at = edge[0].uid));
    if (!edge[0].revealed) {
      toggleReveal(table, edge[0]);
    }
  }

  /* 12-21 「조사자마다 외상 n」(쓰러뜨리지 않음): 카드 효과는 판에 남은 조사자에게만 — 이미 후퇴하거나 쓰러진 조사자는 받지 않는다. */
  function stepAllTrauma(table, step) {
    standingSeats(table).forEach((seat) => addTrauma(table, seat, step.trauma, step.count));
  }

  /* 12-21 뒷면의 「기록지에 ○○를 적는다」: 탁자에 적어 두고(table.logNotes) 끝내기 창이 진행 기록에 같이 적는다 — 다음 시나리오 펴기 창이 그 글로 답을 먼저 고른다. */
  function stepLogNote(table, step) {
    table.logNotes = (table.logNotes || []).filter((text) => text !== step.text).concat(step.text);
    autoLog(table, '캠페인 기록지에 적을 것 — 「' + step.text + '」(끝내기 창이 진행에 적어요).');
  }

  function stepAllResign(table) {
    standingSeats(table).forEach((seat) => {
      seat.defeated = 'resign';
      table.enemies.filter((enemy) => enemy.engaged === seat.id).forEach((enemy) => (enemy.engaged = ''));
      autoLog(table, seat.name + ': 카드 효과로 후퇴해 이번 시나리오에서 빠져요.');
      dropHeld(table, seat, '후퇴');
    });
  }

  const SIDES = { 위: [-1, 0], 아래: [1, 0], 왼쪽: [0, -1], 오른쪽: [0, 1] };

  function cellTaken(table, row, col) {
    return table.places.some((place) => place.row === row && place.col === col);
  }

  /* 지하묘지: 더미 맨 위 카드부터 그 장소의 적힌 쪽(위 · 아래 · 왼쪽 · 오른쪽)에 공개 전 면으로 — 이미 장소가 있는 쪽은 건너뛴다. */
  function stepPileBeside(table, step) {
    const place = boardPlaceOf(table, [step.code]);
    if (!place) {
      log(table, '알림 — 더미 「' + step.name + '」의 카드를 놓을 기준 장소가 판에 없어요. 손으로 놓아 주세요.');
      return;
    }
    pileAround(table, step.name, place, step.sides, autoLog);
  }

  /* 더미 맨 위 카드를 그 장소의 위 · 아래 · 왼쪽 · 오른쪽 빈 칸에 차례로(차 있는 쪽은 건너뜀). 12-20 16:28 망령 「시나리오 조작도 검토」:
     장소 창 「시나리오 더미에서 둘레에 놓기」(헴록 베일 숲 더미 · 탐사 뒤 둘레 채우기)도 이 한 벌 — 손으로 할 때는 log. 놓은 장수를 돌려준다. */
  const AROUND = ['위', '아래', '왼쪽', '오른쪽'];

  function pileAround(table, name, place, sides = AROUND, write = log) {
    const pile = pileOf(table, name);
    return sides.filter((side) => {
      const [row, col] = [place.row + SIDES[side][0], place.col + SIDES[side][1]];
      if (!pile.length || cellTaken(table, row, col)) {
        return false;
      }
      const code = pile.shift();
      table.places.push(newPlace(table, code, row, col));
      write(table, '더미 「' + name + '」 맨 위 카드를 「' + placeWord(place) + '」 ' + side + '에 놓았어요.');
      return true;
    }).length;
  }

  function pileAroundPlace(table, name, placeUid) {
    const place = placeOf(table, placeUid);
    if (place && !pileAround(table, name, place)) {
      log(table, '알림 — 「' + placeWord(place) + '」 둘레에 빈 칸이 없거나 더미 「' + name + '」이(가) 비었어요.');
    }
  }

  /* 따로 둔 장소를 그 장소에서 (줄, 칸)만큼 떨어진 자리에 — 자리가 차 있으면 알림. */
  function stepAsidePlaceAt(table, step) {
    const place = boardPlaceOf(table, [step.code]);
    const [row, col] = place ? [place.row + step.row, place.col + step.col] : [0, 0];
    if (!place || !(takeAside(table, step.placeCode) || takeAside(table, flipFaceOf(step.placeCode, 'location')))) {
      log(
        table,
        '알림 — 따로 둔 「' +
          nameOf(step.placeCode) +
          '」을(를) 놓지 못했어요(' +
          (place ? '따로 둔 카드에 없음' : '기준 장소가 판에 없음') +
          '). 손으로 놓아 주세요.',
      );
      return;
    }
    if (cellTaken(table, row, col)) {
      table.aside.push(step.placeCode);
      log(table, '알림 — 「' + nameOf(step.placeCode) + '」을(를) 놓을 자리에 이미 장소가 있어요. 따로 둔 카드 창에서 손으로 놓아 주세요.');
      return;
    }
    table.places.push(newPlace(table, step.placeCode, row, col));
    autoLog(table, '따로 둔 「' + nameOf(step.placeCode) + '」을(를) 판에 놓았어요.');
  }

  /* 장소를 공개한 조사자(그 장소에 선 차례인 조사자, 없으면 그 장소의 첫 조사자)에게 카드 일을 — 「공개한 조사자 @ 여기: 조건 행동 없음 그리고 공포 +2」. */
  function stepRevealerDo(table, step) {
    const place = boardPlaceOf(table, [step.code]);
    const here = place ? standingSeats(table).filter((seat) => seat.at === place.uid) : [];
    const seat = here.find((one) => one.id === table.active) || here[0];
    /* 12-23 경계 너머: 아무도 없는 곳에 장소가 들어오면 「여기 조사자마다」 는 할 일이 없다. */
    if (!seat && place && step.effects.every((effect) => effect.op === 'eachHere')) {
      return;
    }
    if (!seat) {
      log(table, '알림 — 「' + nameOf(step.code) + '」을(를) 공개한 조사자를 몰라요. 카드 글대로 손으로 해 주세요.');
      return;
    }
    runEffects(table, seat, { code: place.code, place: place.uid }, step.effects);
  }

  Object.assign(SETUP_STEPS, {
    enemyDoom: stepEnemyDoom,
    asideSpawn: stepAsideSpawn,
    removeLeftmost: stepRemoveLeftmost,
    gatherClues: stepGatherClues,
    clearPlaceClues: stepClearPlaceClues,
    asideToEach: stepAsideToEach,
    discardHorror: stepDiscardHorror,
    allDefeated: stepAllDefeated,
    allTrauma: stepAllTrauma,
    seatsToLeft: stepSeatsToLeft,
    logNote: stepLogNote,
    allResign: stepAllResign,
    pileBeside: stepPileBeside,
    asidePlaceAt: stepAsidePlaceAt,
    revealerDo: stepRevealerDo,
    everyoneTakes: stepEveryoneTakes,
    asideSetsIntoDeck: stepAsideSetsIntoDeck,
    asideSetSpawn: stepAsideSetSpawn,
    placeCard: stepPlaceCard,
    emptyPlace: stepEmptyPlace,
    findSpawn: stepFindSpawn,
    foeStep: stepFoeStep,
  });

  /* 일 앞 조건 「[주요사건 n|m] 」 · 「[판에 X] 」 · 「[판에 없음 X] 」(판 = 장소 · 적 · 장소에 놓인 카드). */
  function onBoard(table, codes) {
    const attached = table.places.flatMap((place) => (place.attach || []).map((entry) => entry.code || entry));
    return table.places
      .map((place) => place.code)
      .concat(
        table.enemies.filter((enemy) => enemy.at).map((enemy) => enemy.code),
        attached,
      )
      .some((code) => codes.includes(code));
  }

  Object.assign(STEP_GUARD_CHECKS, {
    notInPlay: (table, step) => !seatList(table).some((seat) => seat.play.some((item) => step.notInPlay.includes(item.code))),
    agendaAt: (table, step) => step.agendaAt.includes(table.agenda.at + 1),
    onBoard: (table, step) => onBoard(table, step.onBoard),
    offBoard: (table, step) => !onBoard(table, step.offBoard),
  });

  /* 손 조작(12-19 「4단계를 카드 장수만큼 개노가다」): 시나리오 더미를 통째로 조우 덱 · 조우 버린 더미 · 따로 둔 카드로. */
  const PILE_TO = {
    deck: (table, codes) => (table.enc.deck = shuffle(table.enc.deck.concat(codes))),
    discard: (table, codes) => table.enc.discard.push(...codes),
    aside: (table, codes) => table.aside.push(...codes),
  };
  const PILE_TO_WORDS = { deck: '조우 덱에 섞었어요', discard: '조우 버린 더미에 놓았어요', aside: '따로 둔 카드로 옮겼어요' };

  function pileAllTo(table, name, dest) {
    const pile = (table.piles || []).find((item) => item.name === name);
    if (!pile || !PILE_TO[dest]) {
      return;
    }
    const codes = pile.codes.splice(0);
    PILE_TO[dest](table, codes);
    moveLog(table, '더미 「' + name.replace(/_/g, ' ') + '」 ' + codes.length + '장을 모두 ' + PILE_TO_WORDS[dest] + '.', codes[0] || '');
  }

  /* 따로 둔 카드 창의 고르기: 따로 둔 카드 · 더미에 든 조우 세트들 [{ set, name, count(적 · 재앙), enemies }]. */
  function asideSets(table) {
    const codes = table.aside.concat((table.piles || []).flatMap((pile) => pile.codes));
    const sets = [...new Set(codes.map(encounterSetOf).filter(Boolean))];
    return sets
      .map((set) => {
        const mine = codes.filter(deckCardOf(set));
        const enemies = mine.filter((code) => (MKH.data.card(code) || {}).type_code === 'enemy').length;
        return { set, name: encounterSetName(set), count: mine.length, enemies };
      })
      .filter((item) => item.count);
  }

  /* 지금 주요사건 · 주요목적의 「특성 적 키워드: X 냉담」 — 그 특성 적이 이 장 동안 그 키워드를 얻는다. */
  function threadKeyword(table, code, word) {
    return ['agenda', 'act']
      .map((name) => (table[name] && table[name].codes[table[name].at]) || '')
      .flatMap((thread) => MKH.auto.traitKeywords(thread))
      .some((line) => line.word === word && hasTraitCode(code, line.trait));
  }

  /* 「강제 특성 적 피해: Criminal 넘기기」(클로버 클럽): 이번 조작에서 그 특성 적의 피해가 늘었으면 그 장을 바로 넘긴다. */
  function threadHurtForced(before, after) {
    if (!autoOn(after)) {
      return;
    }
    ['agenda', 'act'].forEach((name) => {
      const deck = after[name];
      const code = deck && !deck.done && deck.codes[deck.at];
      const traits = code ? MKH.auto.traitHurtAdvance(code) : [];
      const hurt = after.enemies.find((enemy) => {
        const old = before.enemies.find((item) => item.uid === enemy.uid);
        return old && (enemy.damage || 0) > (old.damage || 0) && traits.some((trait) => hasTraitCode(enemy.code, trait));
      });
      const gone = before.enemies.find(
        (enemy) =>
          !after.enemies.some((item) => item.uid === enemy.uid) &&
          traits.some((trait) => hasTraitCode(enemy.code, trait)) &&
          after.enc.discard.length + after.victory.length > before.enc.discard.length + before.victory.length,
      );
      if (hurt || gone) {
        autoLog(after, '「' + nameOf((hurt || gone).code) + '」이(가) 피해를 받아 「' + nameOf(code) + '」을(를) 바로 넘겨요.');
        advance(after, name);
      }
    });
  }

  /* 카드의 [행동] 능력을 손으로 쓸 때: 행동 1만 빼고 기록에 남긴다(나머지는 카드대로). */
  function manualAct(table, seat, code) {
    if (actBanned(table, seat, '활성화')) {
      return;
    }
    darkToll(table, seat, code);
    noteAct(table, seat, '활성화', code);
    spendAction(seat, true);
    log(table, seat.name + ': 「' + nameOf(code) + '」의 [행동] 능력을 썼어요(행동 1). 나머지는 카드 글대로 손으로 해 주세요.');
  }

  /* 12-20 망령 「어 뭐 해봐」([행동] 카드 단추): 「(그 장소의) 조사자들이 단서 n[인원]을 모아 낸다」 — 누른 사람의 장소에 선 조사자들이 많이 가진 사람부터(groupPay). */
  function hereClues(table, seat) {
    return standingSeats(table)
      .filter((other) => seat.at && other.at === seat.at)
      .reduce((sum, other) => sum + other.clues, 0);
  }

  function effectGroupClues(table, seat, item, effect) {
    const need = effect.count * perInvestigators(table, effect);
    const paid = seat.at ? groupPay(table, seat.at, need) : 0;
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 같은 장소의 조사자들이 단서 ' + paid + '을(를) 모아 냈어요.');
  }

  /* 12-20 01:05 망령 「적에게 카드 부착하는 기능은?」 · 「플카/시나 양쪽으로 이거 요구하는 부분 많을텐데」: 구문이 없는 카드도 손으로 판의 적 · 조사자 자산에 붙인다.
     후보는 판의 적 모두와 모든 조사자의 플레이 영역 자산(손으로 하는 일이라 거리를 따지지 않는다). 붙은 카드는 전처럼 대상의 attached(떼기 · 버리기 · 같이 버림). */
  function anyHosts(table, skipUid = '') {
    const enemies = table.enemies.map((enemy) => ({ id: 'enemy:' + enemy.uid, enemy: enemy.uid }));
    const assets = seatList(table).flatMap((seat) =>
      seat.play.filter((item) => item.uid !== skipUid).map((item) => ({ id: seat.id + ':' + item.uid, card: item.code, owner: seat.id })),
    );
    return enemies.concat(assets);
  }

  /* 붙인 카드의 주인: 조우 카드(직업 mythos)는 없음(조우 버린 더미로), 조사자 카드는 그 자리의 조사자 · 자산이면 자산의 주인. */
  function attachOwner(code, target, fallback = '') {
    if ((MKH.data.card(code) || {}).faction_code === 'mythos') {
      return '';
    }
    const [owner] = String(target).split(':');
    return fallback || (owner === 'enemy' ? '' : owner);
  }

  function hostWords(table, target) {
    const host = cardHost(table, target);
    return host ? '「' + nameOf(host.code) + '」(붙임)' : '';
  }

  function moveToCard(table, code, target) {
    const host = cardHost(table, target);
    if (!host) {
      table.aside.push(code);
      return '따로 둔 카드(붙일 카드가 없어서)';
    }
    attachToCard(table, host, code, attachOwner(code, target));
    return hostWords(table, target);
  }

  /* 플레이 · 위협 영역의 카드를 판의 다른 카드에 옮겨 붙인다(그 카드에 붙어 있던 카드는 같이 버림). */
  function zoneToCard(table, seat, zone, uid, target) {
    const item = (seat[zone] || []).find((entry) => entry.uid === uid);
    const host = cardHost(table, target);
    if (!item || !host || host === item) {
      return;
    }
    shedAttached(table, item);
    seat[zone] = seat[zone].filter((entry) => entry !== item);
    attachToCard(table, host, item.code, attachOwner(item.code, target, seat.id));
    moveLog(table, seat.name + ': 「' + nameOf(item.code) + '」을(를) 「' + nameOf(host.code) + '」에 붙였어요.', item.code, { seat });
  }

  /* 장소에 붙은 카드(place.attach — 올가미 덫 · 곰 덫)를 판의 적 · 자산에 옮겨 붙인다. */
  function placeAttachedToCard(table, placeUid, index, target) {
    const place = placeOf(table, placeUid);
    const host = cardHost(table, target);
    const [item] = place && host ? (place.attach || []).splice(index, 1) : [];
    if (!item) {
      return;
    }
    const code = item.code || item;
    attachToCard(table, host, code, attachOwner(code, target, item.owner || ''));
    moveLog(table, '「' + placeWord(place) + '」의 「' + nameOf(code) + '」을(를) 「' + nameOf(host.code) + '」에 붙였어요.', code, { place });
  }

  Object.assign(NEEDS, {
    needActAt: (table, card, effect) => effect.stages.includes(table.act.at + 1),
    needGroupClues: (table, card, effect, seat) => hereClues(table, seat) >= effect.count * perInvestigators(table, effect),
  });
  NEED_WORDS.needActAt = '지금 주요목적에서만 써요';
  NEED_WORDS.needGroupClues = '같은 장소의 조사자들 단서가 모자라요';

  /* 12-20 망령 「전체적으로 순번대로」 — 묘지(01133) 실패 고르기 「리버타운으로 이동」: 판에 있는 그 장소로 옮긴다(행동 없이). 판에 없으면 알림. */
  function effectMoveToPlace(table, seat, item, effect) {
    const place = boardPlaceOf(table, effect.codes);
    if (!place) {
      log(table, '알림 — ' + seat.name + ': 「' + nameOf(item.code) + '」 — 옮겨 갈 「' + nameOf(effect.codes[0]) + '」이(가) 판에 없어요.');
      return;
    }
    walkSeat(table, seat, place.uid);
  }

  /* 운명의 언덕 「남은 행동마다 공포 1」. */
  function effectTakePerAction(table, seat, item, effect) {
    const count = Math.max(0, seat.actions || 0);
    if (count) {
      seat[effect.field] += count;
      autoLog(
        table,
        seat.name +
          ': 「' +
          nameOf(item.code) +
          '」 — 남은 행동 ' +
          count +
          '만큼 ' +
          (effect.field === 'damage' ? '피해' : '공포') +
          ' ' +
          count +
          '.',
      );
    }
  }

  /* 전시장 · 얼어붙은 샘 「남은 행동을 모두 잃고 차례를 끝낸다」: 행동을 0으로 — 차례 끝내기는 사람이 누른다. */
  function effectLoseActions(table, seat, item) {
    seat.actions = 0;
    autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」 — 남은 행동을 모두 잃었어요. 차례를 끝내 주세요.');
  }

  Object.assign(FORCED_IF, {
    '행동 없음': (table, item, seat) => Boolean(seat) && !(seat.actions > 0),
    /* 12-20 깊이를 헤아릴 수 없는 호수 「행동이 2 이상 남았으면」: 뒤에 수를 적으면 그만큼. */
    '행동 있음': (table, item, seat, least) => Boolean(seat) && seat.actions >= (Number(least) || 1),
    /* 잊힌 시대 「중독되어 있으면」: 위협 영역에 「중독」 약점이 있다. */
    중독됨: (table, item, seat) => Boolean(seat) && seat.threat.some((one) => (MKH.data.card(one.code || one) || {}).name_en === 'Poisoned'),
  });

  /* 12-20 끝없는 순환(05): 주요사건 · 주요목적 뒷면과 장소 공개 강제의 빈 곳.
     마녀의 시간 「조우 덱 맨 밑 5장만 남기고 버린다」 · 「악마의 피리 소리 하나는 조우 덱에, 둘은 조우 버린 더미에」,
     대의를 위하여 「따로 둔 열쇠 중 무작위 하나를 놓는다」 · 「조우 덱 맨 위 5장을 버리고 조사자마다 그중 추종자 적을 뽑는다」 · 의식실 「해골 열쇠를 가진 조사자가 있으면 취소」,
     검은 왕좌 앞에서 「추종자 적은 모두 버리고 그 파멸을 아자토스에게」 · 「대표 조사자가 악마의 피리 소리를 찾아 뽑는다」. */
  function stepEncKeepBottom(table, step) {
    const cut = Math.max(0, table.enc.deck.length - step.count);
    table.enc.discard.push(...table.enc.deck.splice(0, cut));
    autoLog(table, '조우 덱 맨 밑 ' + step.count + '장만 남기고 ' + cut + '장을 버렸어요.');
  }

  function stepAsideToDiscard(table, step) {
    const moved = step.codes.filter((code) => takeAside(table, code));
    table.enc.discard.push(...moved);
    if (moved.length < step.codes.length) {
      log(table, '알림 — 따로 둔 카드에 「' + nameOf(step.codes[0]) + '」이(가) 모자라요. 남은 것은 손으로 조우 버린 더미에 놓아 주세요.');
    }
  }

  /* 무작위 열쇠: 적힌 열쇠 가운데 이 시나리오에서 아직 놓지 않은 것(table.keysDealt) 하나. */
  function stepKeyRandom(table, step) {
    const dealt = table.keysDealt || [];
    const left = step.pool.filter((key) => !dealt.includes(key));
    if (!left.length) {
      log(table, '알림 — 따로 둔 열쇠(' + step.pool.join(' · ') + ')가 더 없어요.');
      return;
    }
    const key = shuffle(left.slice())[0];
    table.keysDealt = dealt.concat(key);
    stepKeyPut(table, { key, code: step.code });
    autoLog(table, '따로 둔 열쇠 중 무작위로 「' + key + '」 열쇠를 「' + nameOf(step.code) + '」에 놓았어요.');
  }

  function stepTraitPurgeDoom(table, step) {
    const foes = table.enemies.filter((enemy) => enemy.at && hasTraitCode(enemy.code, step.trait));
    const doom = foes.reduce((sum, enemy) => sum + (enemy.doom || 0), 0);
    foes.forEach((enemy) => discardEnemy(table, enemy.uid));
    const goal = table.enemies.find((enemy) => sameCard(enemy.code, step.code));
    if (goal) {
      goal.doom = (goal.doom || 0) + doom;
    } else if (doom) {
      log(table, '알림 — 파멸 ' + doom + '을(를) 옮길 「' + nameOf(step.code) + '」이(가) 판에 없어요. 손으로 놓아 주세요.');
    }
    autoLog(
      table,
      MKH.data.traitName(step.trait) + ' 적 ' + foes.length + '을(를) 버리고 파멸 ' + doom + '을(를) 「' + nameOf(step.code) + '」에 옮겼어요.',
    );
  }

  /* 그 카드를 조우 덱 맨 위에 얹어 그 조사자가 뽑는다(뽑기와 같은 길 — 출현 · 폭로). */
  function drawThisFor(table, seat, code) {
    if (drawAbyssCard(table, seat, code)) {
      return;
    }
    table.enc.deck.unshift(code);
    drawEncounter(table, seat, true);
  }

  function stepLeadDrawFind(table, step) {
    const lead = table.seats[table.order[0]];
    const zone = [table.enc.deck, table.enc.discard].find((cards) => cards.some((code) => step.codes.includes(code)));
    if (!lead || !zone) {
      log(table, '알림 — 조우 덱 · 버린 더미에 「' + nameOf(step.codes[0]) + '」이(가) 없어요. 카드 글대로 손으로 해 주세요.');
      return;
    }
    const code = zone.splice(
      zone.findIndex((one) => step.codes.includes(one)),
      1,
    )[0];
    shuffle(table.enc.deck);
    autoLog(table, lead.name + ': 「' + nameOf(code) + '」을(를) 찾아 뽑아요(조우 덱을 섞음).');
    drawThisFor(table, lead, code);
  }

  function stepMillDrawEach(table, step) {
    const top = table.enc.deck.splice(0, step.count);
    table.enc.discard.push(...top);
    const foes = top.filter((code) => (MKH.data.card(code) || {}).type_code === 'enemy' && hasTraitCode(code, step.trait));
    autoLog(table, '조우 덱 맨 위 ' + top.length + '장을 버렸어요 — ' + MKH.data.traitName(step.trait) + ' 적 ' + foes.length + '장.');
    standingSeats(table).forEach((seat) => {
      const code = foes.shift();
      if (code) {
        table.enc.discard.splice(table.enc.discard.lastIndexOf(code), 1);
        drawThisFor(table, seat, code);
      }
    });
  }

  /* 그 조우 세트의 카드를 어디에 있든(조우 덱 · 버린 더미 · 따로 둔 곳 · 더미 · 판의 적 · 위협 영역 · 승점 더미) 게임에서 뺀다. */
  function stepPurgeSets(table, step, write = autoLog) {
    const fits = (code) => step.sets.includes(encounterSetOf(code));
    const stays = (code) => !fits(code);
    const before = table.enc.deck.length + table.enc.discard.length + table.aside.length + table.enemies.length;
    table.enc.deck = table.enc.deck.filter(stays);
    table.enc.discard = table.enc.discard.filter(stays);
    table.aside = table.aside.filter(stays);
    table.victory = (table.victory || []).filter(stays);
    (table.piles || []).forEach((pile) => (pile.codes = pile.codes.filter(stays)));
    table.enemies.filter((enemy) => fits(enemy.code)).forEach((enemy) => discardEnemy(table, enemy.uid));
    table.enc.discard = table.enc.discard.filter(stays);
    seatList(table).forEach((seat) => (seat.threat = seat.threat.filter((item) => stays(item.code || item))));
    const after = table.enc.deck.length + table.enc.discard.length + table.aside.length + table.enemies.length;
    write(
      table,
      '조우 세트 ' + step.sets.map(encounterSetName).join(' · ') + '의 카드 ' + (before - after) + '장을 게임에서 뺐어요(위협 영역 · 승점 더미도).',
    );
  }

  /* 12-20 16:28 망령 「시나리오 조작도 검토」: 조우 덱 · 버린 더미에 섞인 세트를 통째로 — 「X 세트를 조우 덱과 버린 더미에서 찾아 게임에서 뺀다 / 따로 둔다」.
     조우 덱 메뉴 「조우 세트 통째로 …」(같은 세팅 일 「세트 게임에서 빼기」와 한 벌). */
  function encounterSets(table) {
    const codes = table.enc.deck.concat(table.enc.discard);
    return [...new Set(codes.map(encounterSetOf).filter(Boolean))]
      .map((set) => ({ set, name: encounterSetName(set), count: codes.filter((code) => encounterSetOf(code) === set).length }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  function purgeSetByHand(table, set) {
    stepPurgeSets(table, { sets: [set] }, log);
  }

  function asideSetByHand(table, set) {
    const fits = (code) => encounterSetOf(code) === set;
    const taken = table.enc.deck.filter(fits).concat(table.enc.discard.filter(fits));
    table.enc.deck = table.enc.deck.filter((code) => !fits(code));
    table.enc.discard = table.enc.discard.filter((code) => !fits(code));
    table.aside = table.aside.concat(taken);
    log(table, '조우 세트 ' + encounterSetName(set) + '의 카드 ' + taken.length + '장을 조우 덱 · 버린 더미에서 따로 뒀어요.');
  }

  function stepLeadDo(table, step) {
    const lead = table.seats[table.order[0]];
    const item = { code: table.stepFrom || table.ref };
    const [first, ...rest] = step.effects;
    if (lead && first && first.op === 'pickSeat') {
      const pool = standingSeats(table).filter((seat) => !first.other || seat !== lead);
      askOne(
        table,
        lead,
        item,
        pool.map((seat) => seatOption(seat, [{ op: 'asSeat', seat: seat.id, effects: rest }])),
        '맡을 조사자가 없어요.',
      );
    } else if (lead) {
      runEffects(table, lead, item, step.effects);
    }
  }

  function stepFloodWhere(table, step) {
    const hit = (place) => step.all || (step.trait ? hasTrait(place, step.trait) : place.revealed);
    const places = table.places.filter(hit);
    const by = step.level === '낮추기' ? -1 : 1;
    places.forEach((place) => setFlood(place, FLOOD_LEVELS[step.level] || (place.flood || 0) + by));
    autoLog(
      table,
      (step.all ? '모든 ' : step.trait ? MKH.data.traitName(step.trait) + ' ' : '공개한 ') + '장소 ' + places.length + '곳의 범람을 바꿨어요.',
    );
  }

  function stepDrawEach(table) {
    standingSeats(table).forEach((seat) => drawEncounter(table, seat, true));
  }

  /* 12-20 멜라티의 상점 「모든 조사자는 교전을 풀고 그리로 이동」. */
  function stepDisengageAll(table) {
    table.enemies.forEach((enemy) => (enemy.engaged = ''));
  }

  Object.assign(SETUP_STEPS, {
    disengageAll: stepDisengageAll,
    floodWhere: stepFloodWhere,
    drawEach: stepDrawEach,
    purgeSets: stepPurgeSets,
    leadDo: stepLeadDo,
    encKeepBottom: stepEncKeepBottom,
    asideToDiscard: stepAsideToDiscard,
    keyRandom: stepKeyRandom,
    traitPurgeDoom: stepTraitPurgeDoom,
    leadDrawFind: stepLeadDrawFind,
    millDrawEach: stepMillDrawEach,
  });

  /* 12-20 헴록 베일 광산 깊은 곳을 향해: 조사자마다 단서를 n개만 남긴다. */
  function stepSeatCluesKeep(table, step) {
    seatList(table)
      .filter((seat) => seat.clues > step.count)
      .forEach((seat) => {
        autoLog(table, seat.name + ' — 단서 ' + seat.clues + ' → ' + step.count + '.');
        seat.clues = step.count;
      });
  }

  function stepRevealedClueFill(table, step) {
    table.places
      .filter((place) => place.revealed && !(step.noVictory && hasVictory(table, place.code)))
      .forEach((place) => {
        const full = clueCount(table, MKH.data.card(place.code) || {});
        const want = step.most ? Math.min(full, (place.clues || 0) + step.most * table.order.length) : full;
        if ((place.clues || 0) < want) {
          autoLog(table, '「' + placeWord(place) + '」의 단서 ' + (place.clues || 0) + ' → ' + want + '.');
          place.clues = want;
        }
      });
  }

  function stepDiscardTraitShuffle(table, step) {
    const fits = (code) => (step.codes ? step.codes.includes(code) : hasTraitCode(code, step.trait));
    const spots = table.enc.discard.map((code, at) => (fits(code) ? at : -1)).filter((at) => at >= 0);
    const picked = step.one ? spots.slice(-1) : spots;
    const taken = picked.map((at) => table.enc.discard[at]);
    table.enc.discard = table.enc.discard.filter((code, at) => !picked.includes(at));
    table.enc.deck = shuffle(table.enc.deck.concat(taken));
    autoLog(
      table,
      '조우 버린 더미에서 ' + (step.trait || '「' + nameOf((step.codes || [''])[0]) + '」') + ' 카드 ' + taken.length + '장을 조우 덱에 섞었어요.',
    );
  }

  function effectDigDraw(table, seat) {
    const thrown = [];
    let found = '';
    while (!found && table.enc.deck.length) {
      const top = table.enc.deck.shift();
      if ((MKH.data.card(top) || {}).type_code === 'enemy') {
        found = top;
      } else {
        thrown.push(top);
      }
    }
    table.enc.discard.push(...thrown);
    if (thrown.length) {
      autoLog(table, '조우 덱에서 ' + thrown.map((code) => '「' + nameOf(code) + '」').join(' · ') + '을(를) 버렸어요.');
    }
    if (!found) {
      log(table, '알림 — 조우 덱에 적이 없어요. 카드 글대로 손으로 해 주세요.');
      return;
    }
    drawThisFor(table, seat, found);
  }

  /* 12-20 돌아온 제단 위의 피 「조우 덱 · 버린 더미에서 납치를 찾아 뽑고 조우 덱을 섞는다」. */
  function effectFindDraw(table, seat, item, effect) {
    const zone = [table.enc.deck, table.enc.discard].find((cards) => cards.some((code) => effect.codes.some((want) => sameCard(code, want))));
    if (!zone) {
      log(table, '알림 — 조우 덱 · 버린 더미에 「' + nameOf(effect.codes[0]) + '」이(가) 없어요.');
      return;
    }
    const code = zone.find((one) => effect.codes.some((want) => sameCard(one, want)));
    zone.splice(zone.indexOf(code), 1);
    shuffle(table.enc.deck);
    autoLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 찾아 뽑았어요(조우 덱을 섞음).');
    drawThisFor(table, seat, code);
  }

  function stepPlaceClues(table, step) {
    /* 12-20 크느 얀 정찰 「판의 장소마다 단서 1」: @ 모두. */
    if (step.places.includes('모두')) {
      table.places.forEach((place) => stepPlaceClues(table, Object.assign({}, step, { places: [place.code] })));
      return;
    }
    const place = boardPlaceOf(table, step.places);
    if (!place) {
      log(table, '알림 — 단서를 놓을 장소가 판에 없어요. 손으로 해 주세요.');
      return;
    }
    const by = step.by * (step.per ? Math.max(1, table.order.length) : 1);
    place.clues = (place.clues || 0) + by;
    autoLog(table, '「' + placeWord(place) + '」에 단서 ' + by + '.');
  }

  Object.assign(SETUP_STEPS, {
    seatCluesKeep: stepSeatCluesKeep,
    placeClues: stepPlaceClues,
    revealedClueFill: stepRevealedClueFill,
    discardTraitShuffle: stepDiscardTraitShuffle,
  });

  Object.assign(FORCED_IF, {
    /* 12-20 분기로 「광차가 여기 있으면」. */
    '여기 탑승물 있음': (table, item) =>
      Boolean(hereOf(table, item)) && (table.vehicles || []).some((vehicle) => vehicle.at === hereOf(table, item).uid),
    '여기 열쇠 없음': (table, item, seat, key) =>
      Boolean(hereOf(table, item)) && !standingSeats(table).some((one) => one.at === hereOf(table, item).uid && (one.keys || []).includes(key)),
  });

  /* 12-20 16:14 망령 「남은거 계속 해」(손 조작 빈 곳): 조사자끼리 자원 · 단서 넘기기 — 전에는 내 − 와 상대 + 를 따로 눌러야 했다(카드 효과로 넘길 때 · 실수 고치기).
     n 이 'all' 이면 가진 것 모두. 규칙상 넘기는 것은 카드 효과가 있을 때뿐 — 탁자는 막지 않고 기록만 남긴다. */
  const GIVE_WORDS = { resources: '자원', clues: '단서' };

  function giveTo(table, fromId, toId, kind, count) {
    const from = table.seats[fromId];
    const to = table.seats[toId];
    if (!from || !to || from === to || !GIVE_WORDS[kind]) {
      return;
    }
    const amount = Math.min(from[kind] || 0, count === 'all' ? from[kind] || 0 : Number(count) || 0);
    if (!amount) {
      return;
    }
    from[kind] -= amount;
    to[kind] = (to[kind] || 0) + amount;
    log(table, from.name + ' → ' + to.name + ': ' + GIVE_WORDS[kind] + ' ' + amount + '개를 넘겼어요.');
  }

  /* 12-20 16:24 망령 「계 속 계 속 해」(손 조작 빈 곳): 조사자 카드 바꾸기 — 이스인의 육신(04244) · 기억을 잃은 조사자(05046 ~ 05049) · 산산이 조각난 자아(10661)처럼
     시나리오가 조사자 카드를 갈아 끼우는 때. 능력치 · 체력 · 정신력 · 고대 표식 · 조사자 단추는 모두 seat.code 를 따르니 그것만 바꾸고, 처음 카드는 seat.origCode 에 둔다
     (처음 카드로 돌아오면 지움). 피해 · 공포 · 손 · 덱은 그대로 — 시나리오 글이 옮기라는 것은 사람이 한다. */
  function swapInvestigator(table, seat, code) {
    const card = MKH.data.card(code);
    if (!card || (card.type_code !== 'investigator' && code !== seat.origCode) || code === seat.code) {
      return false;
    }
    const before = seat.code;
    seat.origCode = seat.origCode || before;
    if (code === seat.origCode) {
      delete seat.origCode;
    }
    seat.code = code;
    log(table, seat.name + ': 조사자 카드를 「' + nameOf(before) + '」에서 「' + nameOf(code) + '」(으)로 바꿨어요.');
    return true;
  }

  /* 손에서 무작위로 n장 버리기 — 카드 효과(「무작위로 1장 버린다」)를 손으로 할 때. 구문 일 「손 무작위 버리기 n」과 한 벌(버린 카드마다 기록은 discardFromHand). */
  function discardHandRandom(table, seat, count) {
    effectDiscardRandom(table, seat, null, { count });
  }
