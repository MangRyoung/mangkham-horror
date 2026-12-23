  /* ── 조각 06_enemies.js — 고르는 출현 · 적 이동 · 조우 덱 · 순찰 · 단계 ── */
  /* ── 고르는 출현(구문 「출현 고르기: …」 — 12-17 01:08 망령 「적들 전체적으로 검토」) ──
     후보 장소를 표로 정한다. 하나면 거기에 놓고(교전은 규칙대로), 여럿이면 적을 판 밖에 두고 「출현 장소 고르기」를 띄운다(table.spawnAsk — 판 위 띠 · 그림 타일).
     후보가 없으면(빈 장소가 없는 등) 판의 모든 장소에서 고르게 하고 알린다. */
  function distancesFrom(table, starts) {
    const far = new Map(starts.map((place) => [place.uid, 0]));
    let layer = starts;
    let step = 0;
    while (layer.length) {
      step += 1;
      layer = Array.from(new Set(layer.flatMap((place) => neighbors(table, place)))).filter((place) => !far.has(place.uid));
      layer.forEach((place) => far.set(place.uid, step));
    }
    return far;
  }

  function farthest(table, starts) {
    if (!starts.length) {
      return [];
    }
    const far = distancesFrom(table, starts);
    const most = Math.max(...far.values());
    return most > 0 ? table.places.filter((place) => far.get(place.uid) === most) : [];
  }

  /* 인쇄된 특성이 아니라 카드 글이 이름으로 부르는 무리: 뒷면 이름(카타콤 · 조수 동굴), 카드 이름(요원 수칙), 대원(얼음 대륙 탐사대).
     12-23: 특성 칸에는 없는 말이라 이 말을 쓰는 카드가 아무것도 못 찾고 있었다. */
  const NAMED_KINDS = {
    Catacombs: (card) => card.back_name === '카타콤',
    'Tidal Tunnel': (card) => card.back_name === '조수 동굴',
    'Unfathomable Depths': (card) => card.back_name === '무저갱의 해저',
    Directive: (card) => card.name_en === 'Directive',
    Partner: (card) => card.type_code === 'asset' && (card.encounter_code === 'expedition_team' || /\bResolute\b/.test(card.traits_en || '')),
  };

  /* 12-20 끝없는 순환: 「|」 로 여럿(Omen|Curse — 어느 하나), 띄어 쓴 특성은 「_」(Silver_Twilight)로도. */
  function hasTrait(place, trait) {
    /* 장소가 판에서 얻고 잃은 특성(범죄 현장이 된 곳 · 베일 랜턴이 밝힌 어둠 — 079999_zzzzzzzzzrest shiftTraits). */
    const traits = String((MKH.data.card(place.code) || {}).traits_en || '')
      .split(/\.\s*/)
      .concat(place.traitsMore || [])
      .filter((one) => !(place.traitsLess || []).includes(one));
    return String(trait)
      .split('|')
      .map((one) => one.replace(/_/g, ' '))
      .some((one) => traits.includes(one) || (NAMED_KINDS[one] || (() => false))(MKH.data.card(place.code) || {}));
  }

  function byMarks(table, pick) {
    const best = pick(...table.places.map((place) => place.marks || 0));
    return table.places.some((place) => place.marks) ? table.places.filter((place) => (place.marks || 0) === best) : [];
  }

  const SPAWN_PICKS = {
    /* 12-17 02:38 망령 「'텅 빈 장소'의 의미를 잘 못 알고 있어요 — 조사자도 적도 없는 장소」: 빈 장소 = 선 조사자도, 판 위 적도 없는 곳. */
    '빈 장소': (table) => table.places.filter((place) => isEmptyPlace(table, place)),
    '이어진 장소': (table, seat) => {
      const here = seat && placeOf(table, seat.at);
      return here ? neighbors(table, here) : [];
    },
    '가장 먼 장소': (table, seat) => {
      const here = seat && placeOf(table, seat.at);
      return here ? farthest(table, [here]) : [];
    },
    '모두에게서 가장 먼 장소': (table) =>
      farthest(
        table,
        table.places.filter((place) => standingSeats(table).some((seat) => seat.at === place.uid)),
      ),
    '단서 가장 많은 장소': (table) => {
      const most = Math.max(0, ...table.places.map((place) => place.clues || 0));
      return most ? table.places.filter((place) => (place.clues || 0) === most) : [];
    },
    /* 균열처럼 장소에 쌓인 표시 토큰 — 하나도 없으면 후보가 없다(손으로). */
    '표시 가장 많은 장소': (table) => byMarks(table, Math.max),
    '표시 가장 적은 장소': (table) => byMarks(table, Math.min),
    /* 먹잇감 — 단서가 가장 많은 조사자(가면 쓴 사냥꾼)와 교전해 나온다. 후보는 그 조사자들이 선 장소. */
    '단서 가장 많은 조사자': (table) => {
      const uids = preyByClues(table).map((seat) => seat.at);
      return table.places.filter((place) => uids.includes(place.uid));
    },
    /* 「가장 뒤쪽 장소」 · 「먹잇감과 교전」처럼 기준이 갈리는 출현 — 판의 장소 가운데 사람이 고른다(12-17 01:22 망령 「나와있는 장소 중 한 군데 배치하는 배치 기능」). */
    손으로: (table) => (realPlaces(table).length === 1 ? realPlaces(table) : []),
    특성: (table, seat, trait) => table.places.filter((place) => hasTrait(place, trait)),
    '빈 특성': (table, seat, trait) => SPAWN_PICKS['빈 장소'](table).filter((place) => hasTrait(place, trait)),
  };

  function isEmptyPlace(table, place) {
    return !isVoid(place) && !standingSeats(table).some((seat) => seat.at === place.uid) && !table.enemies.some((enemy) => enemy.at === place.uid);
  }

  function preyByClues(table) {
    const seats = standingSeats(table).filter((item) => item.at);
    const most = Math.max(0, ...seats.map((item) => item.clues || 0));
    return seats.filter((item) => (item.clues || 0) === most);
  }

  function pickedSpawn(table, code, seat, pick, fresh) {
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: MKH.auto.spawnTired(code), at: '', engaged: '' };
    if (SPAWN_WAYS[pick.pick]) {
      return SPAWN_WAYS[pick.pick](table, enemy, seat, pick, fresh);
    }
    const prey = pick.pick === '단서 가장 많은 조사자' ? preyByClues(table) : [];
    if (prey.length === 1) {
      Object.assign(enemy, { at: prey[0].at, engaged: prey[0].id });
      autoLog(table, '「' + nameOf(code) + '」 — 단서가 가장 많은 ' + prey[0].name + '과(와) 교전한 채 출현했어요.');
      return enemy;
    }
    const found = spawnPlaces(
      table,
      SPAWN_PICKS[pick.pick](table, seat, pick.trait).filter((place) => pick.trait || !isVoid(place)),
      pick.pick.startsWith('빈'),
    );
    if (found.length === 1) {
      enemy.at = found[0].uid;
      autoLog(
        table,
        '「' + nameOf(code) + '」 — 「' + nameOf(found[0].code) + '」에 출현했어요(' + pick.pick + (pick.trait ? ' ' + pick.trait : '') + ').',
      );
      engageIfAlone(table, enemy, null);
      return enemy;
    }
    const how = pick.pick === '손으로' ? '카드의 출현 글대로' : pick.pick + (found.length ? '' : ' — 맞는 곳이 없어 모든 장소에서');
    return askSpawn(table, enemy, found.length ? found : realPlaces(table), how);
  }

  function spawnsAt(table, enemy, seat, place) {
    enemy.at = place.uid;
    autoLog(
      table,
      '「' + nameOf(enemy.code) + '」 — 「' + placeWord(place) + '」에 ' + (enemy.exhausted ? '소진된 채 ' : '') + '출현했어요(카드의 출현 글대로).',
    );
    engageIfAlone(table, enemy, null);
    return enemy;
  }

  /* 12-22 「손으로」로 남은 출현: 적힌 말대로 — 맞는 곳이 하나면 거기, 여럿이면 그 가운데서 고르기, 하나도 없으면 다음 말로.
     다 없으면 「없으면 …」(급증 · 섞고 급증 · 추격)은 갓 뽑은 적(fresh)만 — 그 밖에는 판의 모든 장소에서 사람이 고른다. */
  const SPAWN_WAYS = {
    곳: (table, enemy, seat, pick, fresh) => {
      const empty = pick.rules.some((rule) => rule.words.includes('빈'));
      const found = spawnPlaces(table, placesByRules(table, seat, { code: enemy.code, uid: enemy.uid }, pick.rules), empty);
      if (found.length === 1) {
        return spawnsAt(table, enemy, seat, found[0]);
      }
      if (!found.length && pick.none && fresh) {
        return Object.assign(enemy, { gone: pick.none });
      }
      return askSpawn(
        table,
        enemy,
        found.length ? found : realPlaces(table),
        '카드의 출현 글대로' + (found.length ? '' : ' — 맞는 곳이 없어 모든 장소에서'),
      );
    },
    교전: (table, enemy, seat, pick) => {
      const all = standingSeats(table).filter((one) => one.at && (!pick.here || !seat || one.at === seat.at));
      const near = pick.codes.length ? all.filter((one) => pick.codes.includes(one.code) || pick.codes.includes(one.origCode)) : all;
      const top = chasePrey(table, enemy, preyTop(enemy, near));
      const prey = top.length === 1 ? top[0] : null;
      if (prey) {
        Object.assign(enemy, { at: prey.at, engaged: prey.id });
        autoLog(table, '「' + nameOf(enemy.code) + '」 — ' + prey.name + '과(와) 교전한 채 출현했어요(카드의 출현 글대로).');
        return enemy;
      }
      const uids = near.map((one) => one.at);
      const found = table.places.filter((place) => uids.includes(place.uid));
      return askSpawn(table, enemy, found.length ? found : table.places, '먹잇감과 교전');
    },
  };

  /* 갓 뽑은 적이 나올 곳이 없을 때(구문 「/ 없으면 …」): 공개한 카드 줄에 두었다가 버리거나, 조우 덱에 도로 섞거나, 추격 영역으로. 급증이면 참. */
  function spawnFails(table, enemy, shown) {
    const name = '「' + nameOf(enemy.code) + '」 — 나올 곳이 없어요: ';
    if (enemy.gone === '추격') {
      table.pursuit = (table.pursuit || []).concat([{ uid: enemy.uid, code: enemy.code, damage: 0, exhausted: false, at: '', engaged: '' }]);
      table.pursuitOn = true;
      autoLog(table, name + '추격 영역에 놓았어요.');
      return false;
    }
    if (enemy.gone === '섞고 급증') {
      /* 조우 덱에 이 카드뿐이면 섞고 뽑기가 끝없이 되풀이되니 거기서 멈춘다. */
      const others = table.enc.deck.concat(table.enc.discard).some((code) => code !== enemy.code);
      if (mixBarred(table, null, [enemy.code])) {
        shown.held = true;
        return others;
      }
      table.enc.deck = shuffle(table.enc.deck.concat(enemy.code));
      autoLog(table, name + '조우 덱에 도로 섞었어요.' + (others ? '' : ' 다른 조우 카드가 없어 더 뽑지 않아요.'));
      return others;
    }
    shown.held = true;
    autoLog(table, name + '버려요.');
    return enemy.gone !== '버리기';
  }

  /* 출현 장소를 사람이 고르게 둔다: 적은 판 밖(at 비움)에서 기다리고 판 위 띠에 「출현 장소 고르기」(view.js spawnAskHtml). */
  function askSpawn(table, enemy, places, how) {
    table.spawnAsk = (table.spawnAsk || []).concat({ uid: enemy.uid, places: places.map((place) => place.uid), how });
    log(
      table,
      '알림 — 「' + nameOf(enemy.code) + '」 출현 장소를 골라 주세요(' + how + ' — 후보 ' + places.length + '곳). 판 위 띠의 「출현 장소 고르기」.',
    );
    return enemy;
  }

  /* 「출현 장소 고르기」에서 고른 곳에 놓는다(교전은 규칙대로). */
  function spawnAt(table, uid, placeUid) {
    const enemy = table.enemies.find((item) => item.uid === uid);
    table.spawnAsk = (table.spawnAsk || []).filter((ask) => ask.uid !== uid);
    const place = placeOf(table, placeUid);
    if (!enemy || !place) {
      return;
    }
    enemy.at = place.uid;
    log(table, '「' + nameOf(enemy.code) + '」이(가) 「' + placeWord(place) + '」에 출현했어요.');
    engageIfAlone(table, enemy, null);
  }

  /* 이번 조작으로 판에 새로 들어온 적에 「출현 파멸: n」을 놓는다(조우 · 시작 적 · 더미 · 따로 둔 카드 어디서 왔든 — table.js change 가 부른다). */
  function enemiesEntered(before, after) {
    if (!autoOn(after)) {
      return;
    }
    const old = new Set(((before && before.enemies) || []).map((enemy) => enemy.uid));
    const arrived = after.enemies.filter((enemy) => !old.has(enemy.uid));
    /* plain: 「폭로는 무시하고」 나온 적(밝혀진 납치범) — 들어올 때의 일을 하지 않는다. */
    const fresh = arrived.filter((enemy) => !enemy.plain);
    const drawer = after.seats[after.active] || after.seats[after.order[0]];
    fresh.forEach((enemy) => {
      bringHurt(after, enemy);
      addSwarm(after, enemy);
      /* 12-23 춤추는 광기: 그림자 속에서 시작하는 적은 놓을 때 이미 숨었다 — 또 숨기면 은폐 카드가 두 벌 놓인다. */
      if (!enemy.shadow) {
        conceal(after, enemy, after.seats[enemy.engaged] || drawer);
      }
      spawnKeys(after, enemy);
      runForced(after, after.seats[enemy.engaged] || drawer, { code: enemy.code, uid: enemy.uid }, '출현 뒤');
    });
    fresh.forEach((enemy) => {
      const clues = MKH.auto.spawnClues(enemy.code, Math.max(1, after.order.length)) + threadClues(after, enemy.code, '나올 때 단서');
      if (clues) {
        enemy.clues = (enemy.clues || 0) + clues;
        autoLog(after, '「' + nameOf(enemy.code) + '」 — 들어오며 단서 ' + clues + '을(를) 얹었어요.');
      }
    });
    fresh.forEach((enemy) => bearKeys(after, enemy, enemy.code, false));
    const dooming = fresh.filter((enemy) => MKH.auto.spawnDoom(enemy.code));
    dooming.forEach((enemy) => {
      const doom = MKH.auto.spawnDoom(enemy.code);
      enemy.doom = (enemy.doom || 0) + doom;
      const more = MKH.auto.spawnDoomMore(enemy.code) ? ' — 더 얹기로 골랐다면 적 창에서 + 로 하나 더' : '';
      autoLog(after, '「' + nameOf(enemy.code) + '」 — 들어오며 파멸 ' + doom + '을(를) 얹었어요' + more + '.');
    });
    if (dooming.length) {
      tellDoomFull(after);
    }
  }

  /* 그 특성(영어 이름)이 있는 장소 가운데 from 에서 가장 가까운 곳 — 같은 거리에 둘 이상이거나 길이 없으면 null(손으로). from 이 그 특성이면 from. */
  function nearestWithTrait(table, from, trait) {
    if (!from) {
      return null;
    }
    const fits = (place) =>
      String((MKH.data.card(place.code) || {}).traits_en || '')
        .split(/\.\s*/)
        .includes(trait);
    const seen = new Set([from.uid]);
    let layer = [from];
    while (layer.length) {
      const hits = layer.filter(fits);
      if (hits.length) {
        return hits.length === 1 ? hits[0] : null;
      }
      layer = Array.from(new Set(layer.flatMap((place) => neighbors(table, place)))).filter((place) => !seen.has(place.uid));
      layer.forEach((place) => seen.add(place.uid));
    }
    return null;
  }

  /* 장소에서 한 걸음에 갈 수 있는 장소들(지금 보이는 면의 연결 기호로). 연결 자료가 없으면 빈 배열. */
  /* 지금 주요사건 · 목적의 「판 연결」: 같은 줄끼리(잊혀진 섬) · 상하좌우 이웃 칸끼리(유령 같은 진실 · 카르코사 …). */
  const BOARD_LINKS = {
    '같은 줄': (place, other) => place.row === other.row,
    '이웃 칸': (place, other) => Math.abs(place.row - other.row) + Math.abs(place.col - other.col) === 1,
    위아래: (place, other) => place.col === other.col && Math.abs(place.row - other.row) === 1,
    특성: (place, other, link) => [place, other].every((one) => hasTrait(one, link.trait)),
  };

  function currentThreadCodes(table) {
    return ['agenda', 'act']
      .map((name) => table[name])
      .filter((deck) => deck && !deck.done && (deck.codes || [])[deck.at])
      .map((deck) => deck.codes[deck.at]);
  }

  /* 주요사건 덱이 없어진 뒤에도(검은 옥좌 앞에) 마지막 장의 「이웃한 장소끼리 이어짐」은 이어 간다. */
  function linkingThreads(table) {
    return currentThreadCodes(table).concat(table.noAgenda ? table.noAgenda.link : []);
  }

  function boardLinked(table, place, other) {
    return linkingThreads(table)
      .map((code) => MKH.auto.boardLink(code))
      .concat(table.boardRoads)
      .some((link) => Boolean(link) && BOARD_LINKS[link.how](place, other, link));
  }

  /* 12-23 영겁의 파멸 「모든 장소 연결을 무시하고 대신 …」(판 연결 … 기호 대신): 지금 장의 연결만 있으면 그 판정 함수, 아니면 null. */
  function onlyRoads(table) {
    const links = linkingThreads(table)
      .map((code) => MKH.auto.boardLink(code))
      .filter((link) => link && link.only);
    return links.length ? (place, other) => links.some((link) => BOARD_LINKS[link.how](place, other, link)) : null;
  }

  function neighbors(table, place) {
    const road = onlyRoads(table);
    if (road) {
      return table.places.filter((other) => other !== place && road(place, other));
    }
    const side = (links) => links && links[place.revealed ? 1 : 0];
    const mine = side(MKH.data.locationLinks(place.code));
    return table.places.filter((other) => {
      if (other === place) {
        return false;
      }
      if (MKH.auto.textLinked(place, other) || MKH.auto.ringLinked(table.places, place, other) || boardLinked(table, place, other)) {
        return true;
      }
      const links = MKH.data.locationLinks(other.code);
      const theirs = links && links[other.revealed ? 1 : 0];
      return MKH.data.linkReaches(mine, theirs);
    });
  }

  /* 12-17 08:47 장막: 그 장소에 선 조사자가, 단서가 없을 때 뒤집어 뒷면(이야기)을 읽는다 — 한 번만(place.veilDone). 뒷면 글의 일은 사람이. */
  function liftVeil(table, seat, place) {
    if (!place || place.veilDone) {
      return false;
    }
    if (seat.at !== place.uid || place.clues > 0) {
      log(table, '알림 — 장막은 그 장소에 서 있고 단서가 없을 때 뒤집어요.');
      return false;
    }
    place.veilDone = true;
    log(table, seat.name + ': 「' + placeWord(place) + '」의 장막을 걷었어요 — 뒷면 이야기대로 해 주세요.');
    return true;
  }

  /* 조사자가 있는 가장 가까운 장소로 가는 첫 걸음들(너비 우선 — 같은 거리의 길이 여럿이면 여럿). 갈 길이 없으면 빈 배열. */
  function stepsToward(table, from, goals, enemy = null) {
    const seen = new Set([from.uid]);
    /* 12-20 방벽이 있는 길은 건너지 않는다(깊은 곳으로 · 기나긴 밤 — 사냥꾼 · 순찰). */
    const walls = !barriersYield(table, enemy);
    const open = (place) => foeNeighbors(table, place, enemy).filter((next) => !walls || !barrierBetween(table, place.uid, next.uid));
    let frontier = open(from).map((place) => [place, place]);
    while (frontier.length) {
      frontier.forEach(([place]) => seen.add(place.uid));
      const hits = frontier.filter(([place]) => goals.includes(place.uid)).map(([, first]) => first);
      if (hits.length) {
        return Array.from(new Set(hits));
      }
      frontier = frontier.flatMap(([place, first]) =>
        open(place)
          .filter((next) => !seen.has(next.uid))
          .map((next) => [next, first]),
      );
    }
    return [];
  }

  /* 적 단계의 사냥꾼 이동: 준비됐고 교전하지 않은 사냥꾼이 가장 가까운 조사자 쪽으로 한 걸음. 길이 하나로 정해질 때만 옮긴다 —
     12-09 23:52 망령 「너무 자동화 하려다가 에러나는 것도 별로니까 좀 확실한 것만」: 같은 거리의 길이 여럿이면 판 위 띠에서 고르고(0756_forks askStep), 길을 모르면 알린다. 닿으면 교전(engageIfAlone). */
  function hunterMoves(table, enemy, goals, how = {}) {
    const here = placeOf(table, enemy.at);
    if (!here || !goals.length || goals.includes(enemy.at)) {
      return;
    }
    const steps = stepsToward(table, here, goals, enemy);
    if (steps.length > 1) {
      askStep(table, enemy, steps, Object.assign({ word: '사냥꾼', goals }, how));
    } else if (steps.length) {
      hunterArrives(table, enemy, steps[0], goals);
    } else {
      log(table, '알림 — 사냥꾼 「' + nameOf(enemy.code) + '」: 조사자에게 가는 길을 찾지 못했어요. 손으로 옮겨 주세요.');
    }
  }

  function hunterArrives(table, enemy, place, goals) {
    if (barrierStops(table, enemy, place)) {
      return;
    }
    enemy.at = place.uid;
    autoLog(table, '사냥꾼 「' + nameOf(enemy.code) + '」이(가) 「' + placeWord(place) + '」(으)로 이동했어요.');
    if (foeCaught(table, enemy)) {
      return;
    }
    /* 무념무상의 무희: 사냥꾼으로 텅 빈 공간에 들어갔으면 한 번 더(라운드에 한 번). */
    if (isGap(place) && enemy.leapt !== table.round) {
      enemy.leapt = table.round;
      hunterMoves(table, enemy, goals);
    }
    huntAgain(table, enemy, place, goals);
  }

  /* 사냥꾼이 갈 곳: 먹잇감에 맞는 가장 가까운 조사자들의 장소. */
  function hunterGoals(table, enemy) {
    return nearestPrey(
      table,
      enemy,
      standingSeats(table).filter((seat) => seat.at && preyFits(enemy, seat)),
    ).map((seat) => seat.at);
  }

  /* 규칙: 사냥꾼은 가장 가까운 조사자에게 — 같은 거리에 여럿이면 먹잇감에 맞는 조사자에게 간다. */
  function nearestPrey(table, enemy, seats) {
    const here = placeOf(table, enemy.at);
    const far = here ? distancesFrom(table, [here]) : new Map();
    const least = Math.min(...seats.filter((seat) => far.has(seat.at)).map((seat) => far.get(seat.at)));
    const near = seats.filter((seat) => far.get(seat.at) === least);
    return near.length > 1 ? chasePrey(table, enemy, preyTop(enemy, near)) : seats;
  }

  function huntersMove(table, how = {}) {
    if (!autoOn(table)) {
      return;
    }
    table.enemies
      .filter((enemy) => !enemy.exhausted && !table.seats[enemy.engaged] && enemy.at && foeKeyword(table, enemy, KEYWORD_HUNTER))
      .filter((enemy) => !attachedRule(enemy, '이동 안 함') && !marksOf(enemy, '이동 안 함') && !foeRule(table, enemy, '이동 안 함'))
      .forEach((enemy) => {
        hunterMoves(table, enemy, hunterGoals(table, enemy), how);
        engageIfAlone(table, enemy, null);
      });
    table.enemies
      .filter((enemy) => !enemy.exhausted && !table.seats[enemy.engaged] && enemy.at && patrolRule(table, enemy))
      .filter((enemy) => !foeKeyword(table, enemy, KEYWORD_HUNTER) && !marksOf(enemy, '이동 안 함') && !foeRule(table, enemy, '이동 안 함'))
      .forEach((enemy) => patrolMoves(table, enemy, how));
    warringMoves(table);
  }

  /* ── 순찰(12-17 01:35 망령 「몹 키워드 자동화는 전체적으로 검토해」) ── 적 단계에 준비된 · 교전하지 않은 순찰 적이 갈 곳 쪽으로 한 걸음(사냥꾼과 같은 때).
     갈 곳: 적힌 장소 이름 · 단서가 있는 가장 가까운 곳 · 가장 가까운 빈 곳. 첫 걸음이 하나일 때만 — 그 밖의 기준(시계 방향 · 특정 적 쪽)은 알림. */
  const PATROL_GOALS = {
    '단서 있는 곳': (table) => table.places.filter((place) => place.clues > 0),
    '빈 장소': (table) => SPAWN_PICKS['빈 장소'](table),
  };

  function patrolGoals(table, enemy, rule) {
    if (rule.uid) {
      return table.places.filter((place) => place.uid === rule.uid);
    }
    if (rule.named) {
      return placesNamed(table, rule.goal);
    }
    if (rule.rules) {
      return placesByRules(table, null, { code: enemy.code, uid: enemy.uid, place: enemy.at }, rule.rules);
    }
    return PATROL_GOALS[rule.goal] ? PATROL_GOALS[rule.goal](table) : null;
  }

  /* 그 적의 순찰 — 카드 구문 「순찰: …」이나 지금 장이 붙여 준 것(「늘 모든 적: 순찰 …」 — 대참사의 조짐). */
  function patrolRule(table, enemy) {
    const { patrolTo } = enemy;
    if (patrolTo && patrolTo.round === table.round) {
      return { goal: '바꾼 곳', uid: patrolTo.uid };
    }
    const given = alwaysForFoe(table, enemy).flatMap(({ line }) => line.parts.filter((part) => part.patrol));
    return chasePatrol(table, enemy) || (given.length ? given[0].patrol : MKH.auto.patrol(enemy.code));
  }

  function patrolMoves(table, enemy, how = {}) {
    const rule = patrolRule(table, enemy);
    const goals = patrolGoals(table, enemy, rule);
    const here = placeOf(table, enemy.at);
    /* 12-22 한탕과 허탕: 카지노의 장소는 고리로 돈다(「세팅: 도는 길 …」). */
    const next = rule.goal.startsWith('시계') && ringNext(table, enemy, rule.goal.includes('반대') !== takePatrolTurn(table, enemy));
    if (next) {
      patrolStep(table, enemy, next);
      return;
    }
    if (!goals || !here) {
      const way = rule.goal.startsWith('시계') ? rule.goal + '으로 한 칸' : '카드에 적힌 곳 쪽으로';
      log(table, '알림 — 순찰 「' + nameOf(enemy.code) + '」: ' + way + ' 손으로 옮겨 주세요.');
      return;
    }
    const uids = goals.map((place) => place.uid);
    if (!uids.length || uids.includes(here.uid)) {
      return;
    }
    const steps = stepsToward(table, here, uids, enemy);
    if (steps.length !== 1) {
      if (steps.length) {
        askStep(table, enemy, steps, { word: '순찰', strike: how.strike });
      } else {
        log(table, '알림 — 순찰 「' + nameOf(enemy.code) + '」: 갈 길이 없어요. 손으로 옮겨 주세요.');
      }
      return;
    }
    patrolStep(table, enemy, steps[0]);
  }

  function patrolStep(table, enemy, place) {
    if (barrierStops(table, enemy, place)) {
      return;
    }
    enemy.at = place.uid;
    autoLog(table, '순찰 「' + nameOf(enemy.code) + '」이(가) 「' + placeWord(place) + '」(으)로 이동했어요.');
    if (!foeCaught(table, enemy)) {
      engageIfAlone(table, enemy, null);
    }
  }

  /* 방금 공개한 조우 카드들: [{ code, seat(뽑은 자리) }]. 첫 판 탁자는 카드 하나를 글로 적어 두었으므로 그것도 읽는다. */
  function shownList(table) {
    const shown = table.enc.shown;
    return typeof shown === 'string' ? (shown ? [{ code: shown, seat: '' }] : []) : shown || [];
  }

  /* 신화 단계: 조사자 모두가 차례로 조우 카드를 한 장씩 뽑는다(뽑은 카드를 나란히 보여 준다). */
  function drawEncounterForAll(table) {
    const blocked = currentThreadCodes(table).find((code) => MKH.auto.noMythosDraw(code));
    const skip = table.skipDraw;
    if (skip && (skip.round === table.round || (skip.next && skip.round + 1 === table.round))) {
      log(table, '「' + nameOf(skip.code) + '」 — 이번 신화 단계의 조우 카드 뽑기를 건너뛰어요.');
      if (!skip.next || skip.round !== table.round) {
        delete table.skipDraw;
      }
      return [];
    }
    if (blocked) {
      log(table, '알림 — 「' + nameOf(blocked) + '」: 신화 단계에 조우 카드를 뽑지 않아요.');
      return [];
    }
    clearShown(table);
    return standingSeats(table).flatMap((seat) => drawEncounter(table, seat, true));
  }

  /* 공개한 줄에서 카드를 치운다: 줄에 놓인 채인 카드(held)는 조우 버린 더미로 간다(적 · 장소는 이미 판 · 따로 둔 카드에 있다). index 가 −1 이면 모두. */
  function dismissShown(table, index) {
    shownList(table)
      .filter((item, at) => item.held && (index < 0 || at === index))
      .forEach((item) => table.enc.discard.push(item.code));
    table.enc.shown = index < 0 ? [] : shownList(table).filter((item, at) => at !== index);
  }

  function clearShown(table) {
    delete table.revealShow;
    dismissShown(table, -1);
  }

  /* 공개한 카드를 꺼낸다: 줄에 놓인 채면 줄에서, 옛 탁자(뽑을 때 버린 더미로 보냈던 판)면 버린 더미에서. 꺼냈으면 true. */
  function takeShown(table, item) {
    if (item.held) {
      item.held = false;
      return true;
    }
    const inDiscard = table.enc.discard.lastIndexOf(item.code);
    if (inDiscard >= 0) {
      table.enc.discard.splice(inDiscard, 1);
    }
    return inDiscard >= 0;
  }

  /* 12-09 14:27 망령 「뽑은거 조우덱에 넣으면 다시 되돌아가야지」: 공개한 카드를 조우 덱 맨 위로 되돌린다(적 · 장소는 판 · 따로 둔 카드에서 걷어 온다). */
  function shownToDeck(table, index) {
    const item = shownList(table)[index];
    if (!item) {
      return;
    }
    if (!takeShown(table, item)) {
      const enemyAt = table.enemies.map((enemy) => enemy.code).lastIndexOf(item.code);
      const asideAt = table.aside.lastIndexOf(item.code);
      if (enemyAt >= 0) {
        table.enemies.splice(enemyAt, 1);
      } else if (asideAt >= 0) {
        table.aside.splice(asideAt, 1);
      } else {
        return;
      }
    }
    table.enc.deck.unshift(item.code);
    moveLog(table, '「' + nameOf(item.code) + '」을(를) 조우 덱 맨 위로 되돌렸어요.', item.code);
    table.enc.shown = shownList(table).filter((other, at) => at !== index);
  }

  /* 공개한 조우 카드를 옮긴다: where = 'place'(그 장소에 부착) · 'hand'(그 조사자의 손) · 'play'(그 조사자의 플레이 영역 — 조종) · 'threat'(그 조사자의 위협 영역). 카드는 조우 버린 더미에서 꺼내 온다.
     적 · 장소는 뽑을 때 이미 판 · 따로 둔 카드로 갔으므로 줄에서 치우기만 한다. */
  function shownTo(table, index, where, id) {
    const item = shownList(table)[index];
    if (takeShown(table, item)) {
      if (where === 'place' && isFoeCard(item.code)) {
        standFoe(table, item.code, id, '');
      } else if (where === 'place') {
        const place = placeOf(table, id);
        place.attach = (place.attach || []).concat(item.code);
        moveLog(table, '「' + nameOf(item.code) + '」을(를) 「' + placeWord(place) + '」에 부착했어요.', item.code, { place });
      } else if (where === 'thread') {
        attachToThread(table, id, item.code);
      } else if (where === 'agendaSide') {
        table.agendaSide = (table.agendaSide || []).concat({ uid: nextUid(table), code: item.code });
        moveLog(table, '「' + nameOf(item.code) + '」을(를) 주요사건 옆에 놓았어요.', item.code);
      } else if (where === 'play') {
        const seat = table.seats[id];
        putInPlay(table, seat, playItem(table, item.code));
        moveLog(table, seat.name + ': 「' + nameOf(item.code) + '」을(를) 플레이 영역에 놓았어요(조종).', item.code, { seat });
      } else if (where === 'hand') {
        table.seats[id].hand.push(item.code);
        moveLog(table, table.seats[id].name + ': 「' + nameOf(item.code) + '」을(를) 손에 받았어요.', item.code, { seat: table.seats[id] });
      } else {
        table.seats[id].threat.push({ uid: nextUid(table), code: item.code, exhausted: false, tokens: 0 });
        moveLog(table, table.seats[id].name + ': 「' + nameOf(item.code) + '」을(를) 위협 영역에 놓았어요.', item.code, { seat: table.seats[id] });
      }
    }
    dismissShown(table, index);
  }

  /* 12-09 09:59 망령 「자기 손패 카드도 드래그 해서 장소에 부착할 수 있게 … 손패던 플레이 영역이던」: 조사자의 카드(손 — from 'hand' · ref 차례, 플레이 · 위협 영역 — from 그 영역 · ref uid)를 장소에 부착한다.
     부착한 카드는 { code, owner(자리 id) } 로 적어 두어, 뗄 때 그 조사자의 버린 더미로 돌아간다(조우 카드는 code 글 그대로 — 조우 버린 더미로). */
  /* 12-23 02:10 망령 「저주받은 신봉자가 음모 카드가 되는 증상」: 적 카드를 장소에 놓으면 붙은 카드가 아니라 그 장소의 적으로 선다(교전은 규칙대로).
     적 카드를 정말로 장소에 붙이는 일은 「옮기기… → 장소에 부착」으로 남아 있다. owner = 조사자 덱의 적이면 그 조사자(떠날 때 그의 버린 더미로). */
  function isFoeCard(code) {
    return (MKH.data.card(code) || {}).type_code === 'enemy';
  }

  function standFoe(table, code, placeUid, owner) {
    const place = placeOf(table, placeUid);
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: false, at: placeUid, engaged: '' };
    const mine = owner && table.seats[owner] && discardPileOf(table, table.seats[owner], code) !== table.enc.discard;
    table.enemies.push(mine ? Object.assign(enemy, { owner }) : enemy);
    moveLog(table, '적 「' + nameOf(code) + '」을(를) 「' + placeWord(place) + '」에 놓았어요.', code, { place });
    engageIfAlone(table, enemy, table.seats[owner] || null);
  }

  function attachToPlace(table, seat, from, ref, placeUid) {
    const kept = from !== 'hand' && seat[from].find((item) => item.uid === ref);
    if (kept && isPermanent(kept.code)) {
      refusePermanent(table, kept.code);
      return;
    }
    const place = placeOf(table, placeUid);
    const code =
      from === 'hand'
        ? seat.hand.splice(ref, 1)[0]
        : seat[from].splice(
            seat[from].findIndex((item) => item.uid === ref),
            1,
          )[0].code;
    if (isFoeCard(code)) {
      standFoe(table, code, placeUid, seat.id);
      return;
    }
    place.attach = (place.attach || []).concat({ code, owner: seat.id });
    moveLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 「' + placeWord(place) + '」에 부착했어요.', code, { seat, place });
  }

  /* 12-15 16:13 망령 「'이 카드를 다른 카드에 부착합니다' 같은 효과 처리도 필요할 듯」 · 「'다른 카드에 부착'하는 효과 있는 카드에만」:
     구문 「부착: 자산|적」 카드는 다른 카드에 붙는다 — 붙은 카드는 그 카드의 attached([{ code, owner }]). 대상 id 는 「자리 id:자산 uid」 또는 「enemy:적 uid」.
     붙은 대상이 판을 떠나면 붙은 카드도 주인의 버린 더미로(조우 카드는 조우 버린 더미 — shedAttached). */
  function cardHost(table, target) {
    const [owner, uid] = String(target).split(':');
    if (owner === 'enemy') {
      return table.enemies.find((enemy) => enemy.uid === uid) || null;
    }
    const seat = table.seats[owner];
    return (seat && seat.play.find((item) => item.uid === uid)) || null;
  }

  /* 붙일 수 있는 대상(그림 타일 후보): 자산 = 나와 같은 장소에 선 조사자들의 플레이 영역 자산, 적 = 내 장소의 적 · 나와 교전한 적(장소가 없으면 판의 적 모두). */
  function attachCandidates(table, seat, code) {
    const kind = MKH.auto.attachTarget(code);
    const hasRoom = hostHasRoom(table, code);
    if (kind === '자산') {
      return seatList(table)
        .filter((other) => other.id === seat.id || (seat.at && other.at === seat.at))
        .flatMap((other) => other.play.filter(hasRoom).map((item) => ({ id: other.id + ':' + item.uid, card: item.code, owner: other.id })));
    }
    if (kind === '체력 카드') {
      return healthHosts(table, seat, hasRoom);
    }
    if (kind === '적') {
      return table.enemies
        .filter((enemy) => (!seat || !seat.at || enemy.at === seat.at || enemy.engaged === seat.id) && hasRoom(enemy))
        .map((enemy) => ({ id: 'enemy:' + enemy.uid, enemy: enemy.uid }));
    }
    return [];
  }

  /* 12-23 진홍색 열쇠: 적에 붙는 열쇠는 늘 불안정 면(규칙서). */
  function attachToCard(table, host, code, owner) {
    const face = table.enemies.includes(host) && keySide(code) === KEY_STABLE && otherFace(code) ? otherFace(code) : code;
    host.attached = (host.attached || []).concat({ code: face, owner: owner || '', tokens: playItem(table, face).tokens });
  }

  /* 손에서 내며 붙인다(비용 pay · 빠르지 않으면 행동 1). */
  function playAttached(table, seat, handIndex, pay, target) {
    if (String(target).startsWith('seat:')) {
      playOntoSeat(table, seat, handIndex, pay, table.seats[String(target).slice(5)]);
      return;
    }
    const host = cardHost(table, target);
    if (!host) {
      return;
    }
    if (playBarred(table, seat, seat.hand[handIndex])) {
      return;
    }
    const [code] = seat.hand.splice(handIndex, 1);
    seat.resources = Math.max(0, seat.resources - pay);
    noteSpent(table, seat, pay);
    spendAction(seat, !isFast(MKH.data.card(code) || {}));
    attachToCard(table, host, code, seat.id);
    moveLog(
      table,
      seat.name + ': 「' + nameOf(code) + '」을(를) 「' + nameOf(host.code) + '」에 붙였어요' + (pay ? '(자원 ' + pay + ').' : '.'),
      code,
      { seat },
    );
  }

  /* 공개한 조우 카드를 판의 카드에 붙인다(악을 처단하라 · 피의 갈망 같은 폭로). */
  function shownToCard(table, index, target) {
    const item = shownList(table)[index];
    const host = cardHost(table, target);
    if (!item || !host || !takeShown(table, item)) {
      return;
    }
    attachToCard(table, host, item.code, item.seat && (MKH.data.card(item.code) || {}).faction_code !== 'mythos' ? item.seat : '');
    moveLog(table, '「' + nameOf(item.code) + '」을(를) 「' + nameOf(host.code) + '」에 붙였어요.', item.code);
    table.enc.shown = shownList(table).filter((other, at) => at !== index);
  }

  function attachedPile(table, attached) {
    const seat = table.seats[attached.owner];
    return seat ? discardPileOf(table, seat, attached.code) : table.enc.discard;
  }

  /* 붙은 카드 한 장을 떼어 버린 더미(toHand 면 주인의 손)로. */
  function detachCard(table, target, index, toHand) {
    const host = cardHost(table, target);
    const [attached] = host ? (host.attached || []).splice(index, 1) : [];
    if (!attached) {
      return;
    }
    freeSeals(table, attached);
    const seat = table.seats[attached.owner];
    (toHand && seat ? seat.hand : attachedPile(table, attached)).push(attached.code);
    moveLog(
      table,
      '「' +
        nameOf(host.code) +
        '」에 붙은 「' +
        nameOf(attached.code) +
        '」을(를) ' +
        (toHand && seat ? seat.name + '의 손으로 되돌렸어요.' : '버렸어요.'),
      attached.code,
    );
  }

  /* 12-19 19:26 붙은 카드 소진 · 준비(무기 마법 부여 · 섬세한 손질 · 혼령 방패 — 반응을 쓰면 소진). 정비 단계에 준비된다(readyAttached). */
  function exhaustAttached(table, target, index) {
    const host = cardHost(table, target);
    const attached = host && (host.attached || [])[index];
    if (!attached) {
      return;
    }
    attached.exhausted = !attached.exhausted;
    log(
      table,
      '「' + nameOf(host.code) + '」에 붙은 「' + nameOf(attached.code) + '」을(를) ' + (attached.exhausted ? '소진했어요.' : '준비했어요.'),
    );
  }

  function readyAttached(table) {
    seatList(table)
      .flatMap((seat) => seat.play.concat(seat.threat))
      .concat(table.enemies)
      .flatMap((host) => host.attached || [])
      .concat(table.places.flatMap((place) => place.attach || []).filter((entry) => typeof entry === 'object'))
      .forEach((attached) => delete attached.exhausted);
  }

  /* 붙은 대상이 판을 떠날 때: 붙은 카드 모두 버린 더미로. */
  function shedAttached(table, host) {
    if (host) {
      shedKeys(table, host);
      weaknessesBack(table, host);
    }
    const purges = host && MKH.auto.purgesUnder(host.code);
    const all = (host && host.attached) || [];
    const stuck = all.filter((one) => isStuck(one.code));
    const attached = all.filter((one) => !(purges && one.hidden) && !stuck.includes(one));
    if (stuck.length) {
      rememberStuck(table, host.code, stuck);
    }
    all.forEach((item) => freeSeals(table, item));
    attached.forEach((item) =>
      (MKH.auto.hostRules(item.code).includes('떠나면 따로 둠') || isKeyCard(item.code) ? table.aside : attachedPile(table, item)).push(item.code),
    );
    if (attached.length) {
      moveLog(
        table,
        '「' +
          nameOf(host.code) +
          '」에 붙어 있던 카드 ' +
          attached.length +
          '장도 ' +
          (attached.every((one) => isKeyCard(one.code)) ? '따로 뒀어요.' : '버렸어요.'),
        attached[0].code,
      );
    }
    if (host) {
      host.attached = [];
    }
  }

  /* 장소에 부착한 카드 한 장을 조사자의 플레이 영역(zone 'play') · 위협 영역('threat')으로 가져온다(리타 챈들러 · 먼로 경사처럼 장소에 놓였다가 조사자가 맡는 이야기 자산). */
  function takeAttached(table, seat, place, index, zone = 'play') {
    const [item] = (place.attach || []).splice(index, 1);
    if (!item) {
      return;
    }
    freeSeals(table, item);
    const code = item.code || item;
    if (isFoeCard(code) && placeOf(table, seat.at)) {
      standFoe(table, code, seat.at, item.owner || '');
      return;
    }
    seat[zone].push(zone === 'play' ? playItem(table, code) : { uid: nextUid(table), code, exhausted: false, tokens: 0 });
    moveLog(table, seat.name + ': 「' + placeWord(place) + '」의 「' + nameOf(code) + '」을(를) ' + ZONE_WORDS[zone] + '으로 가져왔어요.', code, {
      seat,
      place,
    });
  }

  const ZONE_WORDS = { play: '플레이 영역', threat: '위협 영역' };

  /* 12-10 08:44 망령 「장소에 부착된 인물이나 자산 … 플레이 보드나 승점 더미로 드래그 해서 옮길 수 있거나 클릭 후 나오는 메뉴에서 보낼 수 있어야지」:
     부착한 카드 한 장을 승점 더미(where 'victory') · 버린 더미('discard' — 주인이 있으면 그 조사자의, 아니면 조우) · 다른 장소(where = 장소 uid)로. */
  function moveAttached(table, place, index, where) {
    const [item] = (place.attach || []).splice(index, 1);
    if (!item) {
      return;
    }
    const code = item.code || item;
    const owner = table.seats[item.owner];
    const other = placeOf(table, where);
    if (!other) {
      freeSeals(table, item);
    }
    if (where === 'victory') {
      table.victory.push(code);
      moveLog(table, '「' + placeWord(place) + '」의 「' + nameOf(code) + '」을(를) 승점 더미에 놓았어요.', code, { place });
    } else if (other && isFoeCard(code)) {
      standFoe(table, code, other.uid, item.owner || '');
    } else if (other) {
      other.attach = (other.attach || []).concat(item);
      moveLog(table, '「' + nameOf(code) + '」을(를) 「' + placeWord(place) + '」에서 「' + nameOf(other.code) + '」(으)로 옮겼어요.', code, {
        place: other,
      });
    } else {
      (owner ? owner.discard : table.enc.discard).push(code);
      moveLog(table, '「' + placeWord(place) + '」의 「' + nameOf(code) + '」을(를) 버렸어요.', code, { place });
    }
  }

  /* 장소에 부착한 카드를 모두 뗀다: 조사자의 카드는 그 조사자의 버린 더미로, 조우 카드는 조우 버린 더미로. */
  function detachPlace(table, place) {
    (place.attach || []).forEach((item) => {
      const owner = table.seats[item.owner];
      freeSeals(table, item);
      (owner ? owner.discard : table.enc.discard).push(item.code || item);
      moveLog(table, '「' + placeWord(place) + '」의 「' + nameOf(item.code || item) + '」을(를) 버렸어요.', item.code || item, { place });
    });
    place.attach = [];
  }

  /* 공개한 재앙을 뽑은 조사자의 위협 영역에 놓는다(버린 더미에서 꺼내 온다). */
  function shownToThreat(table, index) {
    const item = shownList(table)[index];
    const seat = table.seats[item.seat];
    if (seat && takeShown(table, item)) {
      seat.threat.push({ uid: nextUid(table), code: item.code, exhausted: false, tokens: 0 });
      moveLog(table, seat.name + ': 「' + nameOf(item.code) + '」을(를) 위협 영역에 놓았어요.', item.code, { seat });
    }
  }

  function shuffleEncounter(table, withDiscard) {
    if (withDiscard) {
      table.enc.deck.push(...table.enc.discard.splice(0));
    }
    shuffle(table.enc.deck);
    log(table, '조우 덱을 섞었어요' + (withDiscard ? '(버린 더미 포함).' : '.'));
  }

  /* 12-16 22:27 「조우 덱에서 카드를 찾는 기능이 필요해보여요 지금은 눌렀을 때 뽑는 기능 밖에 없음」: 조우 덱 · 조우 버린 더미에서 카드 한 장을 꺼낸다.
     where 'draw' = 뽑은 것처럼 공개(적은 출현 · 재앙은 폭로 — drawEncounter 와 한 길), 'aside' = 따로 둔 카드로. 덱에서 꺼냈으면 남은 덱을 섞는다(카드 글의 「찾은 뒤 섞는다」). */
  function takeEncounter(table, seat, from, index, where, shuffleAfter = from === 'deck') {
    if (from === 'pursuit') {
      takeVoid(table, seat, index);
      return;
    }
    const pile = from === 'discard' ? table.enc.discard : table.enc.deck;
    const [code] = pile.splice(index, 1);
    if (!code) {
      return;
    }
    if (shuffleAfter) {
      shuffle(table.enc.deck);
    }
    const whence = from === 'discard' ? '조우 버린 더미' : '조우 덱';
    if (where === 'aside') {
      table.aside.push(code);
      moveLog(
        table,
        (seat ? seat.name + ': ' : '') + whence + '에서 「' + nameOf(code) + '」을(를) 찾아 따로 두었어요' + (shuffleAfter ? '(덱은 섞음).' : '.'),
        code,
      );
      return;
    }
    table.dugUp = from === 'discard' ? code : '';
    log(table, (seat ? seat.name + ': ' : '') + whence + '에서 「' + nameOf(code) + '」을(를) 찾아 공개해요' + (shuffleAfter ? '(덱은 섞음).' : '.'));
    table.enc.deck.unshift(code);
    drawEncounter(table, seat, true);
  }

  function clueCount(table, card) {
    return (card.clues || 0) * (card.clues_fixed ? 1 : Math.max(1, table.order.length)) + threadClues(table, card.code, '단서값');
  }

  /* 따로 둔 카드를 판에 올린다: 장소는 고른 칸에, 적은 고른 장소(없으면 판 밖)에. */
  function placeAside(table, asideIndex, row, col) {
    const [code] = table.aside.splice(asideIndex, 1);
    table.places.push(newPlace(table, code, row, col));
    log(table, '장소 「' + placeWord({ code }) + '」을(를) 놓았어요.');
  }

  function spawnAside(table, asideIndex, placeUid) {
    const [code] = table.aside.splice(asideIndex, 1);
    table.enemies.push({ uid: nextUid(table), code, damage: 0, exhausted: false, at: placeUid || '', engaged: '' });
    log(table, '「' + nameOf(code) + '」이(가) 나타났어요.');
  }

  /* 따로 둔 카드를 조사자에게 준다: 자산은 그 조사자의 플레이 영역에, 그 밖의 카드는 손에(12-09 09:22 망령 「조력자 카드는 판에 놓기가 안 먹히는데?」 — 이야기 조력자 등). */
  function giveAside(table, asideIndex, seatId) {
    const [code] = table.aside.splice(asideIndex, 1);
    const seat = table.seats[seatId];
    if (giveAsTold(table, seat, code)) {
      return;
    }
    const toPlay = (MKH.data.card(code) || {}).type_code === 'asset';
    if (toPlay) {
      putInPlay(table, seat, Object.assign(playItem(table, code), takeAsideTokens(table, code)));
    } else {
      seat.hand.push(code);
    }
    log(table, seat.name + ': 따로 둔 「' + nameOf(code) + '」을(를) ' + (toPlay ? '플레이 영역에 놓았어요.' : '손에 받았어요.'));
  }

  function placeOf(table, uid) {
    return table.places.find((place) => place.uid === uid);
  }

  /* 공개하면 단서를 놓는다(조사자당 표기가 있으면 인원수만큼). 다시 누르면 공개 전 면으로 되돌린다(단서는 그대로). */
  function toggleReveal(table, place) {
    place.revealed = !place.revealed;
    if (place.revealed) {
      /* moreClues: 공개되기 전에 「단서를 추가로」 놓아 둔 몫(감금 장소). */
      place.clues = mirageClues(table, place, clueCount(table, MKH.data.card(place.code) || {})) + (place.moreClues || 0);
      delete place.moreClues;
      log(table, '장소 「' + placeWord(place) + '」을(를) 공개했어요. 단서 ' + place.clues + '.');
      revealEffects(table, place);
    }
  }

  /* 공개 전 면이 없는 장소는 공개 면으로 판에 들어온다(data.openOnly) — 놓는 길이 마흔 군데라 준비가 끝날 때와 조작이 끝날 때마다 한 번에 본다.
     단서는 그때 바로 놓이고, 「판에 들어온 뒤」 효과(공개하면 · 강제 이 장소 공개 뒤)도 이때. 놓으면서 얹은 단서는 그대로 더한다. */
  function openFaceup(table) {
    table.places
      .filter((place) => !place.revealed && MKH.data.openOnly(place.code))
      .forEach((place) => {
        const laid = place.clues || 0;
        toggleReveal(table, place);
        place.clues += laid;
      });
  }

  /* 장소의 「공개하면: …」 줄(커튼콜 로비 · 무대 뒤편의 출입구 놓기)을 한다. 모르는 꼴이 하나라도 있으면 하지 않고 알린다. 처음 공개할 때 한 번만. */
  /* 공개 효과의 「여기」(@ 여기 · 장소 범람 여기 …)는 방금 공개한 장소. */
  const HERE = '여기';

  function hereStep(step, code) {
    const fixed = Object.assign({}, step);
    if (fixed.code === HERE) {
      fixed.code = code;
    }
    /* 12-20 차원의 틈새(02289) 「적이 나올 때까지 버려 여기에 출현」: 자리 칸(where · places)의 「여기」도. */
    if (fixed.where === HERE) {
      fixed.where = code;
    }
    /* 12-20 불가사의한 계단(06187) 「공개하면 형언할 수 없는 형체를 여기로」: 적 옮기기의 자리 칸(place)도. */
    if (fixed.place === HERE) {
      fixed.place = code;
    }
    /* 12-20 신기루 「이 장소의 조사자 · 적을 기억의 감옥으로」(장소 비우기 여기 → …): from · to 칸도. */
    ['codes', 'places', 'from', 'to']
      .filter((key) => Array.isArray(fixed[key]) && fixed[key].includes(HERE))
      .forEach((key) => {
        fixed[key] = fixed[key].map((item) => (item === HERE ? code : item));
      });
    return fixed;
  }

  /* 12-23 공포의 추격전 「멀고 먼 우회로」(같은 카드 여섯 장): 똑같은 장소가 판에 여럿이면 「여기」가 다른 사본을 가리켰다 — 공개하는 동안 그 자리를 table.revealing 에
     적어 두고, 번호로 장소를 찾는 일(placesWith · boardPlaceOf)이 그 사본을 먼저 고른다. */
  function revealEffects(table, place) {
    const steps = MKH.auto.onReveal(place.code);
    if (!steps.length || place.revealDone || !autoOn(table) || hushed(table, place.uid)) {
      return;
    }
    const unknown = steps.filter((step) => step.kind !== 'step');
    if (unknown.length) {
      log(table, '알림 — 「' + placeWord(place) + '」 공개 효과에 모르는 구문이 있어 손으로 해 주세요: ' + unknown[0].line);
      return;
    }
    place.revealDone = true;
    const before = table.revealing;
    table.revealing = place.uid;
    steps
      .map((step) => hereStep(step, place.code))
      .filter((step) => stepApplies(table, step))
      .forEach((step) => SETUP_STEPS[step.op](table, step));
    table.revealing = before;
    if (!before) {
      delete table.revealing;
    }
    settleBoard(table);
    autoSteps(table, '「' + placeWord(place) + '」 공개', steps);
  }

  /* 12-10 08:39 망령 「이런건 좀 줄마다 나눠야 가시성이 좋지」: 카드 하나가 한 세팅 일들은 한 줄에 몰지 않고 일마다 한 줄로 적는다.
     알림 줄은 따로 남으므로 빼고, 인원 때문에 0이 된 일(「3인이상」)도 뺀다. */
  /* 12-23: 일이 제 줄을 이미 적었으면(「…을 맞바꿨어요」) 구문 그대로의 줄을 또 적지 않는다 — 그런 일뿐이면 한 줄로 갈음한다. */
  function autoSteps(table, title, steps) {
    const done = steps.filter((step) => step.op !== 'notice' && !(step.op === 'startEnemies' && MKH.auto.count(step.count, table.order.length) < 1));
    const lines = done
      .filter((step) => !toldSteps.has(step))
      .reduce(joinPlacings, [])
      .filter(Boolean);
    lines.forEach((words) => autoLog(table, title + ' — ' + words));
    if (done.length && !lines.length) {
      autoLog(table, title + ' — 글대로 처리했어요.');
    }
  }

  const PLACING = '장소 놓기 ';

  /* 12-23 헴록 베일의 운명: 골짜기 여덟 곳을 놓는 줄이 기록을 여덟 줄 차지했다 — 이어진 「장소 놓기」는 한 줄로. */
  function joinPlacings(lines, step) {
    const last = lines[lines.length - 1] || '';
    const place = step.op === 'place' && step.codes.length === 1 && !step.inPlay && '「' + nameOf(step.codes[0]) + '」';
    if (place && last.startsWith(PLACING)) {
      return lines.slice(0, -1).concat(last + ' · ' + place);
    }
    return lines.concat(place ? PLACING + place : stepWords(step));
  }

  /* 12-14 망령 「2 다 하고」(자동 처리 기록 줄을 사람 말로): 12-13 에 새로 넣은 세팅 일은 구문이 그대로 보였다 — 일(op)마다 읽히는 말로. 표에 없는 일은 아래 stepLine 그대로.
     토큰 이름은 글 기호 표(MKH.text.ICONS), 특성은 data.traitName. */
  const STEP_WORDS = {
    vehiclePut: (step) => `탑승물 「${nameOf(step.code)}」을(를) 놓았어요${step.boardAll ? ' — 모두 태움' : ''}`,
    collectionSpawn: (step) => `「${nameOf(step.code)}」을(를) 보유에서 꺼내 출현시켰어요`,
    keyPut: (step) => `「${nameOf(step.code)}」에 열쇠(${step.key})를 놓았어요`,
    pickThread: (step) =>
      `${step.thread === 'act' ? '주요목적' : '주요사건'} 「${nameOf(step.codes[0])}」 ${step.codes.length}판 가운데 하나를 무작위로 남겼어요`,
    pilesRandomNear: (step) =>
      `따로 둔 장소(${step.piles.map(([name]) => name.replace(/_/g, ' ')).join(' · ')}) 가운데 하나를 무작위로 놓고 「${nameOf(step.foe)}」을(를) 거기 놓았어요`,
    foeTo: (step) =>
      `「${nameOf(step.code)}」을(를) 「${nameOf(step.place)}」(으)로 옮겼어요${step.markLeft ? ` — 떠난 자리에 표시 토큰 ${step.markLeft}개` : ''}`,
    bagAdd: (step) => `혼돈 주머니에 ${MKH.text.ICONS[step.token] || step.token} 토큰 ${step.count}개를 넣었어요`,
    markTrait: (step) => `${MKH.data.traitName(step.trait) || step.trait} 특성 장소마다 표시 토큰 ${step.count}개를 놓았어요`,
    pileLinked: (step) => `따로 둔 장소(${step.name.replace(/_/g, ' ')})를 연결 기호대로 이어 놓았어요`,
  };

  const IN_PLAY_HEAD = /^\[플레이 중 \S+\] /;

  /* 기록에 남길 세팅 줄. 「[플레이 중 <카드>] 」 조건이 붙은 일은 「<카드>가 플레이 중이라 — 」로. */
  function stepWords(step) {
    const words = STEP_WORDS[step.op] ? STEP_WORDS[step.op](step) : stepLine(step.line.replace(IN_PLAY_HEAD, ''));
    return step.inPlay ? `「${step.inPlay.map(nameOf).join('」 · 「')}」이(가) 플레이 중이라 — ${words}` : words;
  }

  /* 카드 번호는 이름으로, 더미 이름의 「_」는 띄어 쓴다(「더미 로비_출입구에서 2장 03050 옆에 놓기」 → 「더미 로비 출입구에서 2장 「로비」 옆에 놓기」). */
  function stepLine(line) {
    return sameNamesOnce(
      line
        .replace(/^세팅: /, '')
        .replace(STEP_GUARD_HEADS, '')
        .replace(/^시작 적: (\S+) (?:1|\d+인이상) @/, '적 놓기 $1 @')
        .replace(/세트 (.*?섞기 )(.+)$/, (all, words, sets) => '세트 ' + words + sets.split('|').map(encounterSetName).join('|'))
        .replace(/ @ /g, ' → ')
        .replace(/\b\d{5}[a-z]?\b/g, (code) => '「' + nameOf(code) + '」')
        .replace(/ 그리고 /g, ', ')
        .replace(/[A-Za-z][A-Za-z_]+(?:,[A-Za-z_]+)*/g, (words) => words.split(',').map(koreanWord).join(' · '))
        .replace(/[{}]/g, '')
        .replace(/_/g, ' ')
        .replace(/\|/g, ' · '),
    );
  }

  /* 12-23 시험 방: 구문의 영어(토큰 skull · 특성 Humanoid)가 기록에 그대로 보였다 — 기호 · 특성 이름으로 바꿔 적는다. */
  function koreanWord(word) {
    return MKH.text.ICONS[word] || MKH.data.traitName(word.replace(/_/g, ' ')) || word;
  }

  /* 줄 앞의 조건(「[주요목적 1|2] 」 · 「[판에 없음 81028] 」)은 이미 맞은 것이라 기록에는 적지 않는다. */
  const STEP_GUARD_HEADS = /^(?:\[[^\]]+\] )+/;

  /* 12-22: 같은 이름의 판이 여럿인 카드(「버려진 탑」 여섯 판)는 기록에 이름을 한 번만. */
  function sameNamesOnce(words) {
    return words.replace(/「[^」]+」(?: · 「[^」]+」)+/g, (names) => [...new Set(names.split(' · '))].join(' · '));
  }

  /* 그 장소 옆 빈 칸들 — 위 · 아래 · 바깥쪽 옆(판 가운데에서 먼 쪽) · 안쪽 옆 차례. [[줄, 칸]] */
  function cellsNear(table, place) {
    const taken = new Set(table.places.map((item) => item.row + ',' + item.col));
    const middle = table.places.reduce((sum, item) => sum + item.col, 0) / table.places.length;
    const outward = place.col < middle ? -1 : 1;
    return [
      [place.row - 1, place.col],
      [place.row + 1, place.col],
      [place.row, place.col + outward],
      [place.row, place.col - outward],
    ].filter(([row, col]) => !taken.has(row + ',' + col));
  }

  /* 두 장소가 연결 기호로 이어져 있는가(어느 면이든, 어느 쪽에서든). */
  function linkedPlaces(left, right) {
    const sides = (code) => MKH.data.locationLinks(code) || [];
    const reaches = (from, to) => sides(from).some((link) => sides(to).some((other) => MKH.data.linkReaches(link, other)));
    return reaches(left, right) || reaches(right, left);
  }

  /* 12-13 망령 「남은 일 해」(엑셀시어 84004 「따로 둔 장소를 모두 놓는다」 — 놓을 자리는 안내서에만 있다): 더미의 장소를 하나씩,
     판에 있는 장소 가운데 연결 기호로 이어진 곳 옆 빈 칸(위 · 아래 · 옆, 없으면 대각선)에 놓는다. 이어진 곳이 아직 없으면 다른 것을 먼저 놓고 다시 본다.
     끝까지 못 놓은 것은 더미에 남기고 알린다. */
  function stepPileLinked(table, step) {
    const pile = pileOf(table, step.name);
    let placed = true;
    while (pile.length && placed) {
      placed = false;
      for (const code of pile.slice()) {
        const anchor = table.places.find((place) => linkedPlaces(code, place.code) && cellsAround(table, place).length);
        if (anchor) {
          const [row, col] = cellsAround(table, anchor)[0];
          pile.splice(pile.indexOf(code), 1);
          table.places.push(newPlace(table, code, row, col));
          log(table, '장소 「' + placeWord({ code }) + '」을(를) 이어진 「' + placeWord(anchor) + '」 옆에 놓았어요.');
          placed = true;
        }
      }
    }
    if (pile.length) {
      log(table, '알림 — 이어진 장소를 찾지 못한 「' + pile.map(nameOf).join('」 · 「') + '」은(는) 더미에 남겼어요. 손으로 놓아 주세요.');
    }
  }

  /* 그 장소 둘레의 빈 칸: 위 · 아래 · 옆(cellsNear) 다음에 대각선. */
  function cellsAround(table, place) {
    const taken = new Set(table.places.map((item) => item.row + ',' + item.col));
    const corners = [
      [place.row - 1, place.col - 1],
      [place.row - 1, place.col + 1],
      [place.row + 1, place.col - 1],
      [place.row + 1, place.col + 1],
    ].filter(([row, col]) => !taken.has(row + ',' + col));
    return cellsNear(table, place).concat(corners);
  }

  /* 12-13 커튼콜 「깨어나다」 뒷면: 적힌 더미들에 남은 장소 가운데 무작위 한 장을, 그 더미의 장소(더미 이름@장소) 옆 빈 칸에 놓고 거기에 적(step.foe)을 놓는다.
     빈 칸이 없으면 아무것도 하지 않고 알린다. */
  function stepPilesRandomNear(table, step) {
    const choices = step.piles.flatMap(([name, anchor]) => pileOf(table, name).map((code) => ({ name, anchor, code })));
    const pick = shuffle(choices)[0];
    const anchor = pick && table.places.find((item) => standsFor(table, item, pick.anchor));
    const cell = anchor && cellsNear(table, anchor)[0];
    if (!cell) {
      log(table, '알림 — 따로 둔 장소를 놓을 빈 칸이 없어요. 손으로 놓아 주세요.');
      return;
    }
    const pile = pileOf(table, pick.name);
    pile.splice(pile.indexOf(pick.code), 1);
    const place = newPlace(table, pick.code, cell[0], cell[1]);
    table.places.push(place);
    log(table, '장소 「' + placeWord(pick) + '」을(를) 무작위로 골라 「' + placeWord(anchor) + '」 옆에 놓았어요.');
    spawnFoeAt(table, step.foe, place);
  }

  /* 적 하나를 판 밖(조우 덱 · 버린 더미 · 승점 더미 · 따로 둔 카드)에서 꺼내 그 장소에 놓는다. 장소에 조사자가 하나면 교전(engageIfAlone). 꺼낼 데가 없으면 false. */
  function spawnFoeAt(table, code, place) {
    const zones = [table.enc.deck, table.enc.discard, table.victory, table.aside];
    const zone = zones.find((cards) => cards.includes(code));
    if (!zone) {
      log(table, '알림 — 「' + nameOf(code) + '」을(를) 찾지 못했어요. 손으로 놓아 주세요.');
      return false;
    }
    zone.splice(zone.indexOf(code), 1);
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: false, at: place.uid, engaged: '' };
    table.enemies.push(enemy);
    log(table, '「' + nameOf(code) + '」을(를) 「' + placeWord(place) + '」에 놓았어요.');
    engageIfAlone(table, enemy, null);
    return true;
  }

  /* 12-13 커튼콜 「이방인」 뒷면: 그 적을 그 장소로 — 판에 있으면 옮기고, 없으면(쓰러뜨려 버렸으면) 꺼내 놓는다. */
  function stepFoeTo(table, step) {
    /* 12-20 비밀의 이름 「브라운 젠킨을 나하브가 있는 장소로」: 자리가 판의 적 번호면 그 적이 있는 장소(boardPlaceOf). */
    const place = boardPlaceOf(table, [step.place]);
    if (!place) {
      log(table, '알림 — 「' + nameOf(step.place) + '」이(가) 판에 없어요. 「' + nameOf(step.code) + '」은(는) 손으로 옮겨 주세요.');
      return;
    }
    const enemy = table.enemies.find((item) => item.code === step.code);
    const left = placeOf(table, enemy ? enemy.at : (table.leftAt || {})[step.code]);
    if (enemy) {
      moveEnemyTo(table, enemy, place.uid);
    } else {
      spawnFoeAt(table, step.code, place);
    }
    if (step.markLeft) {
      markLeftPlace(table, step, left);
    }
  }

  /* 「떠난 자리 표시 n」: 그 적이 옮기기 전에(판에 없으면 쓰러질 때) 있던 장소에 표시 토큰 n. 모르면 알린다. */
  function markLeftPlace(table, step, left) {
    if (!left) {
      log(table, '알림 — 「' + nameOf(step.code) + '」이(가) 있던 장소를 몰라요. 표시 토큰 ' + step.markLeft + ' 을(를) 손으로 올려 주세요.');
      return;
    }
    left.marks = (left.marks || 0) + step.markLeft;
    log(table, '「' + nameOf(left.code) + '」에 표시 토큰 ' + step.markLeft + ' — 「' + nameOf(step.code) + '」이(가) 떠난 자리.');
  }

  /* 12-13 커튼콜 「깨어나다」 뒷면: 주요목적(주요사건)의 여러 판 가운데 무작위 하나만 남긴다 — 지금 그 판들 중 하나를 보고 있으면 남긴 판을 본다. */
  function stepPickThread(table, step) {
    const deck = table[step.thread];
    const present = step.codes.filter((code) => deck.codes.includes(code));
    if (present.length < 2) {
      return;
    }
    const keep = shuffle(present)[0];
    if (chooseFork(table, step.thread, keep)) {
      return;
    }
    const current = deck.codes[deck.at];
    const first = deck.codes.findIndex((code) => step.codes.includes(code));
    deck.codes = deck.codes.filter((code) => !step.codes.includes(code));
    deck.codes.splice(first, 0, keep);
    deck.at = step.codes.includes(current) ? first : deck.codes.indexOf(current);
    log(table, (step.thread === 'act' ? '주요목적' : '주요사건') + ' 「' + nameOf(keep) + '」 판 ' + keep.slice(-1) + ' 을(를) 무작위로 남겼어요.');
  }

  /* 혼돈 주머니에 토큰을 n개 더한다(「주머니 최소」와 달리 이미 있어도 더한다). */
  function stepBagAdd(table, step) {
    table.bag.push(...Array.from({ length: step.count }, () => step.token));
  }

  /* 그 특성(영어 — 카드의 traits_en)을 가진 판 위 장소마다 표시 토큰 n. */
  function stepMarkTrait(table, step) {
    const hasTrait = (code) => ((MKH.data.card(code) || {}).traits_en || '').split('.').some((trait) => trait.trim() === step.trait);
    table.places.filter((place) => hasTrait(place.code)).forEach((place) => (place.marks = Math.max(0, (place.marks || 0) + step.count)));
  }

  /* 일 앞의 조건(js/auto.js STEP_GUARDS)마다 판정 하나. 조건이 없는 일은 늘 한다.
     12-13 망령 「남은 일 해」(엑셀시어 84004 뒷면): 「[플레이 중 <카드>] 」 — 조사자 누군가의 플레이 영역에 그 카드가 있을 때만. */
  const STEP_GUARD_CHECKS = {
    actAt: (table, step) => step.actAt.includes(table.act.at + 1),
    allInPlay: (table, step) => step.allInPlay.every((code) => seatList(table).some((seat) => seat.play.some((item) => item.code === code))),
    inPlay: (table, step) => seatList(table).some((seat) => seat.play.some((item) => step.inPlay.includes(item.code))),
    firstFlip: (table, step, code) => firstToStage(table, code),
    doomFlip: (table, step) => (step.doomFlip === 'yes') === Boolean(table.doomFlip),
    paidFlip: (table, step) => (step.paidFlip === 'yes') === Boolean(table.actPaid),
    told: (table, step) => toldHas(table, step.told),
    scored: (table, step) => step.scored.every((code) => table.victory.includes(code)),
    notScored: (table, step) => !table.victory.some((code) => step.notScored.includes(code)),
    actHas: (table, step) => table.act.codes.some((code) => step.actHas.includes(code)),
    untold: (table, step) => !toldHas(table, step.untold),
    asideHas: (table, step) =>
      step.asideHas.some((code) => table.aside.includes(code) || (table.piles || []).some((pile) => pile.codes.includes(code))),
  };
  /* code: 뒷면을 넘기는 카드(「[처음 넘김] 」을 볼 때). */
  function stepApplies(table, step, code = '') {
    return Object.keys(STEP_GUARD_CHECKS).every((key) => !step[key] || STEP_GUARD_CHECKS[key](table, step, code));
  }

  /* 더미에서 n장을 그 장소 옆 빈 칸(위 · 아래 · 바깥쪽 옆 · 안쪽 옆 차례)에 공개 전 면으로 놓는다. 빈 칸이 모자라면 남은 카드는 더미에 둔다. */
  function stepPileNear(table, step) {
    const place = table.places.find((item) => standsFor(table, item, step.code));
    if (!place) {
      return;
    }
    const pile = pileOf(table, step.name);
    cellsNear(table, place)
      .slice(0, step.count)
      .forEach(([row, col]) => {
        const code = pile.shift();
        if (code) {
          table.places.push(newPlace(table, code, row, col));
          log(table, '장소 「' + placeWord({ code }) + '」을(를) 「' + placeWord(place) + '」 옆에 놓았어요.');
        }
      });
  }

  function removePlace(table, place) {
    table.aside.push(liftPlace(table, place).code);
    log(table, '장소 「' + placeWord(place) + '」을(를) 판에서 치웠어요.');
  }

  /* 판에서 장소를 들어낸다 — 거기 있던 조사자 · 적은 자리 없음(판 위 띠 「시작 장소」로 다시 세운다). */
  function liftPlace(table, place) {
    table.places = table.places.filter((item) => item !== place);
    seatList(table)
      .filter((seat) => seat.at === place.uid)
      .forEach((seat) => (seat.at = ''));
    table.enemies.filter((enemy) => enemy.at === place.uid).forEach((enemy) => (enemy.at = ''));
    shedPlace(table, place);
    return place;
  }

  /* 조사자를 옮긴다. 교전 중인 적이 따라오고, 공개 전 장소면 공개한다. asAction 이면 행동 1(처음 자리 잡기는 행동이 아니다). */
  function moveSeat(table, seat, placeUid, asAction, withVehicle) {
    const place = placeOf(table, placeUid);
    const riding = !withVehicle && vehicleOf(table, seat);
    if (riding && riding.at !== placeUid) {
      log(table, '알림 — ' + seat.name + '은(는) 「' + nameOf(riding.code) + '」에 타 있어 스스로 움직이지 못해요. 내리거나 탑승물을 옮겨 주세요.');
      return;
    }
    if (asAction && (actBanned(table, seat, '이동') || !oceanTollPaid(table, seat, place))) {
      return;
    }
    if (asAction && seat.at && barrierBetween(table, seat.at, placeUid)) {
      log(
        table,
        '알림 — 「' +
          nameOf(placeOf(table, seat.at).code) +
          '」과(와) 「' +
          placeWord(place) +
          '」 사이에 방벽이 있어 이동할 수 없어요. 카드 효과로 넘을 때는 장소 창의 「행동 없이 이동」.',
      );
      return;
    }
    if (asAction && (moveSpent(table, seat) || !throughGates(table, seat, placeUid, true))) {
      return;
    }
    const from = seat.at;
    dropPending(seat);
    spendAction(seat, asAction && Boolean(seat.at));
    if (asAction && from) {
      payExtra(table, seat, '이동');
    }
    if (from && from !== placeUid) {
      noteMove(table, seat);
    }
    seat.at = placeUid;
    if (seat.air && (place.flood || 0) < FLOOD_MAX) {
      seat.air.breathed = true;
    }
    table.enemies.filter((enemy) => enemy.engaged === seat.id).forEach((enemy) => (enemy.at = placeUid));
    if (!place.revealed && !isVoid(place)) {
      toggleReveal(table, place);
    }
    log(table, seat.name + ': 「' + placeWord(place) + '」(으)로 이동했어요.');
    if (from && from !== placeUid) {
      leaveEffects(table, seat, from);
      enterEffects(table, seat, place, from);
      if (!asAction) {
        noteCarried(table, seat, placeUid);
      }
    }
    if (!movingTogether) {
      engageAt(table, placeUid);
    }
  }

  /* 여럿이 한꺼번에 옮기는 일(탑승물 · 「모든 조사자는 …로 이동」): 다 옮긴 뒤에 교전을 본다 — 한 사람씩 옮기면 거기 있던 적이 먼저 옮긴 사람과 저절로 붙는다(12-23 22:45). */
  let movingTogether = false;

  function moveTogether(table, seats, placeUid, withVehicle) {
    movingTogether = true;
    try {
      seats.forEach((seat) => moveSeat(table, seat, placeUid, false, withVehicle));
    } finally {
      movingTogether = false;
    }
    engageAt(table, placeUid);
  }

  /* 12-17 09:10 「바다 이동 행동 2」(악마의 암초 주요사건): 탑승물 없이 해양 장소에서 해양 장소로 옮기려면 행동을 더 낸다 — 모자라면 막는다. */
  function oceanTollPaid(table, seat, place) {
    const from = placeOf(table, seat.at);
    const toll = currentThreadCodes(table).reduce((most, code) => Math.max(most, MKH.auto.oceanToll(code)), 0);
    if (!toll || !from || !place || vehicleOf(table, seat) || !hasTrait(from, 'Ocean') || !hasTrait(place, 'Ocean')) {
      return true;
    }
    if (seat.actions < toll + 1) {
      log(table, '알림 — 탑승물 없이 해양에서 해양으로 가려면 행동 ' + (toll + 1) + '이(가) 들어요(남은 행동 ' + seat.actions + ').');
      return false;
    }
    seat.actions -= toll;
    autoLog(table, seat.name + ': 탑승물 없이 해양 → 해양 — 행동 ' + toll + '을(를) 더 냈어요.');
    return true;
  }

  /* 기록에는 구문 줄의 일 부분을 그대로 적는다(「들어오면: 공포 +1」 → 「공포 +1」). */
  const ENTER_PREFIX = '들어오면: ';

  /* 장소의 「들어오면: …」 줄(다락방의 공포 1 같은 강제 효과)을 들어온 조사자에게 건다. */
  function enterEffects(table, seat, place, from = '') {
    checkObjective(table, { entered: place.code });
    const effects = MKH.auto.onEnter(place.code);
    if (!effects.length || !autoOn(table) || seat.quietEnter || hushed(table, place.uid)) {
      return;
    }
    if (effects.some((effect) => effect.op === 'unknown') || (table.test && hasTestEffect(effects))) {
      log(table, '알림 — 「' + placeWord(place) + '」에 들어온 강제 효과를 손으로 해 주세요(장소를 눌러 글을 봐요).');
      return;
    }
    const kept = table.event;
    table.event = { what: '들어옴', seat: seat.id, place: place.uid, from, to: place.uid };
    runEffects(table, seat, { code: place.code, place: place.uid }, effects);
    table.event = kept;
    if (!kept) {
      delete table.event;
    }
    const words = MKH.auto
      .linesOf('cards', place.code)
      .filter((line) => line.startsWith(ENTER_PREFIX))
      .map((line) => line.slice(ENTER_PREFIX.length));
    words.forEach((word) => autoLog(table, seat.name + ': 「' + placeWord(place) + '」에 들어온 뒤 — ' + word));
  }

  /* 12-19: 인쇄된 체력이 「*」(자료에 음수 — 실레누스 「전체 체력 조사자당 8」)이면 0 으로 치고 구문 「체력 조사자마다」만 쓴다. */
  function enemyHealth(table, card, enemy) {
    const players = Math.max(1, table.order.length);
    const bonus = enemy ? enemyBonus(table, enemy).health : 0;
    const printed = enemy ? foePrinted(table, enemy, 'health') : Math.max(0, card.health || 0);
    const mutated = enemy ? (enemy.mutations || 0) * MKH.auto.perMutation(card.code, 'mutationHealth') : 0;
    return printed * (card.health_per_investigator ? players : 1) + MKH.auto.perInvestigator(card.code, 'healthPer', players) + bonus + mutated;
  }

  /* 12-17 05:16 팀원 제보(지하 세계의 포식자 주요사건 2a 「모든 적은 +1 전투와 +1 회피」): 판의 카드가 적에게 늘 붙여 주는 수치(구문 「적 보정( 여기): …」).
     주요사건 · 주요목적은 지금 장(뒤집지 않은 것), 장소는 공개한 것(「여기」 = 그 장소의 적), 장소에 부착된 카드는 부착된 장소의 적, 위협 영역 카드는 모든 적. */
  /* 12-19 포식자의 부름: 이 적에 붙은 카드의 「적 보정 붙은: …」은 이 적에만(피해 · 공포도 — enemyStrike). 붙은 줄은 다른 자리에서는 안 센다. */
  function enemyBonus(table, enemy, seat) {
    const sum = { fight: 0, evade: 0, health: 0, damage: 0, horror: 0 };
    const add = (code, at, host = false) =>
      MKH.auto.enemyMods(code).forEach((mod) => {
        const fits = mod.host ? host : !host && (!mod.here || at === enemy.at) && (!mod.trait || hasTraitCode(enemy.code, mod.trait));
        if (fits) {
          Object.keys(sum).forEach((key) => (sum[key] += mod[key] || 0));
        }
      });
    (enemy.attached || []).forEach((card) => add(card.code, enemy.at, true));
    ['agenda', 'act'].forEach((name) => {
      const deck = table[name];
      if (deck && deck.codes && !deck.done) {
        add(deck.codes[deck.at], '');
      }
    });
    table.places.forEach((place) => {
      if (place.revealed) {
        add(place.code, place.uid);
      }
      (place.attach || []).forEach((item) => add(item.code || item, place.uid));
    });
    seatList(table).forEach((seat) => (seat.threat || []).forEach((item) => add(item.code || item, '')));
    /* 12-20 손으로 건 보정(적 창 「수치 보정」). */
    const always = alwaysForFoe(table, enemy, seat);
    Object.keys(sum).forEach((key) => (sum[key] += ((enemy.mods || {})[key] || 0) + markBonus(enemy, key) + alwaysSum(table, always, key, seat)));
    return sum;
  }

  /* 12-09 「회합」을 끝까지 돌려 보니 피해가 체력에 닿아도 「쓰러뜨림」을 따로 눌러야 했다 — 판정으로 넣은 피해가 체력을 채우면 바로 쓰러뜨린다.
     체력이 적히지 않은 적(0)과 손으로 고친 피해는 그대로 둔다(손으로 「쓰러뜨림」). */
  function defeatIfDead(table, enemy) {
    const health = enemyHealth(table, MKH.data.card(enemy.code) || {}, enemy);
    if (health > 0 && enemy.damage >= health && !swarmTakes(table, enemy, health) && !undying(table, enemy)) {
      defeatEnemy(table, enemy.uid);
    }
  }

  /* 12-13 커튼콜 「이방인」 b 「창백한 가면을 쓴 남자가 떠난 장소에 공포 1」: 판에서 내려간 적이 마지막으로 있던 장소를 카드 번호마다 기억한다(table.leftAt). */
  function rememberSpot(table, enemy) {
    if (enemy && enemy.at) {
      table.leftAt = Object.assign({}, table.leftAt, { [enemy.code]: enemy.at });
    }
  }

  /* 12-15 15:19 망령 「조우 몬스터 카드는 맵에서 드래그 해서 버린더미로 왜 못 보내」: 판의 적을 조우 버린 더미로(쓰러뜨림이 아니라 승점 없이).
     그 적이 공개한 줄에도 있으면 줄에서 뺀다. */
  function discardEnemy(table, uid) {
    const enemy = table.enemies.find((item) => item.uid === uid);
    if (!enemy) {
      return;
    }
    rememberSpot(table, enemy);
    shedAttached(table, enemy);
    shedSwarm(table, enemy);
    table.enemies = table.enemies.filter((item) => item !== enemy);
    throwFoes(table, [enemy]);
    const shownAt = shownList(table).findIndex((item) => !item.held && item.code === enemy.code);
    if (shownAt >= 0) {
      table.enc.shown = shownList(table).filter((item, at) => at !== shownAt);
    }
    moveLog(
      table,
      '「' + nameOf(enemy.code) + '」을(를) 판에서 ' + (ownerOf(table, enemy) ? '주인의' : '조우') + ' 버린 더미로 보냈어요.',
      enemy.code,
    );
  }

  /* 15:19 「조우덱에서 버린 더미로 드래그 했는데 왜 맵으로 배치되고」: 공개한 줄의 적을 버린 더미에 놓으면 판에 놓인 그 적(같은 번호의 마지막)도 버린 더미로.
     적이 아니면 전처럼 줄에서 치우기만. */
  function shownToDiscard(table, index) {
    const item = shownList(table)[index];
    const enemy = item && !item.held && table.enemies.filter((other) => other.code === item.code).pop();
    if (enemy) {
      discardEnemy(table, enemy.uid);
    } else {
      dismissShown(table, index);
    }
  }

  function defeatEnemy(table, uid) {
    const index = table.enemies.findIndex((enemy) => enemy.uid === uid);
    if (index < 0 || defeatInstead(table, table.enemies[index])) {
      return;
    }
    const [enemy] = table.enemies.splice(index, 1);
    rememberSpot(table, enemy);
    table.lastDefeated = enemy.code;
    table.fallenClues = enemy.clues || 0;
    table.fallenRes = enemy.res || 0;
    defeatHappened(table, enemy);
    attachedDefeat(table, enemy);
    hatchetDrops(table, enemy);
    noteFallenHeld(table, enemy);
    shedAttached(table, enemy);
    shedSwarm(table, enemy);
    shedMerged(table, enemy);
    const card = MKH.data.card(enemy.code) || { name: enemy.code };
    if ((hasVictory(table, enemy.code) && !enemy.facedown) || enemy.body) {
      table.victory.push(enemy.code);
    } else {
      throwFoes(table, [enemy]);
    }
    /* 12-23 시험 방: 「n 이상 차로 회피하면 피해」처럼 판정 뒤에 준 피해 · 쓰러뜨림이 기록에만 있고 채팅에는 안 보였다 — noteLog 로. */
    noteLog(table, '「' + card.name + '」을(를) 쓰러뜨렸어요.' + (card.victory ? ' 승점 ' + card.victory + '.' : ''));
    MKH.auto.defeatNotes(enemy.code).forEach((text) => log(table, '알림 — 「' + card.name + '」: ' + text));
    /* 12-20 땅끝 「이 적을 쓰러뜨릴 때」(설원을 가르는 괴형체): 판정한 조사자(없으면 교전했던 · 차례인 조사자)에게. */
    const killer = table.seats[(table.test && table.test.seat) || enemy.engaged || table.active];
    if (killer && autoOn(table)) {
      /* 12-20: 판을 떠난 뒤라 「이 카드 장소」는 쓰러진 자리(place)로 센다(염소 새끼 「이 장소의 조사자마다 공포 1」). */
      runForced(table, killer, { code: enemy.code, uid: enemy.uid, place: enemy.at, doom: enemy.doom || 0 }, '쓰러뜨리면');
    }
    alarmOnDefeat(table, enemy);
    if (enemy.body) {
      enemyLocationDown(table, enemy);
    }
    /* 12-17 09:27 「쓰러지면 뒤집기」: 다른 면(back_link)의 글을 모두에게 창으로 보여 준다 — 그 글의 일은 사람이. */
    if (card.back_link && MKH.auto.flipOnDefeat(enemy.code)) {
      table.backShow = { code: card.back_link, from: enemy.code, stamp: showStamp() };
      log(table, '알림 — 「' + card.name + '」을(를) 뒤집었어요. 다른 면 「' + nameOf(card.back_link) + '」의 글대로 해 주세요.');
    }
    checkObjective(table, { defeated: enemy.code });
  }

