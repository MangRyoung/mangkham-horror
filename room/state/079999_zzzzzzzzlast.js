  /* ── 조각 079999_zzzzzzzzlast.js — 「참고」로만 알리던 카드들의 실행(출현 막기 · 순환 · 탐사 재앙 되섞기 …, 구문 js/auto 01_effects_world_zzzzzzlast) ── */
  /* 12-23 망령 「손으로 남은거 못해본 것 다 해봐」: 카드 창에 글로만 적어 두던 조우 카드의 나머지. */

  /* 집회소 정문 「여기에는 적이 출현할 수 없다」(카드 규칙 「적 출현 안 함」). */
  function noSpawnAt(place) {
    return Boolean(place) && MKH.auto.hasCardRule(place.code, '적 출현 안 함');
  }

  /* 출현할 곳: 막힌 장소를 빼고, 빈 장소에 나와야 하는데 없으면 렝 고원 · 「저 너머의 세계」가 대신할 곳을 준다. */
  function spawnPlaces(table, found, wantsEmpty) {
    const open = found.filter((place) => !noSpawnAt(place));
    if (open.length || !wantsEmpty || !autoOn(table)) {
      return open;
    }
    const plateau = table.places.filter((place) => place.revealed && MKH.auto.hasCardRule(place.code, '빈 장소 대신 출현'));
    return plateau.length ? plateau : placeFromExplore(table);
  }

  /* 저 너머의 세계(04318): 탐사 더미에서 장소가 나올 때까지 공개해 놓고 더미를 섞는다. */
  function placeFromExplore(table) {
    const source = currentThreadCodes(table).find((code) => MKH.auto.hasCardRule(code, '빈 장소 없으면 탐사에서'));
    const pile = source ? pileOf(table, '탐사') : [];
    const index = pile.findIndex(isPlaceCard);
    if (index < 0) {
      return [];
    }
    const [code] = pile.splice(index, 1);
    pile.splice(0, pile.length, ...shuffle(pile));
    autoLog(table, '「' + nameOf(source) + '」 — 빈 장소가 없어 탐사 더미에서 「' + nameOf(code) + '」을(를) 놓아요.');
    return laidPlace(table, code);
  }

  function isPlaceCard(code) {
    return (MKH.data.card(code) || {}).type_code === 'location';
  }

  /* 따로 둔 곳을 거쳐 판에 놓고 그 장소를 돌려준다. */
  function laidPlace(table, code) {
    const had = table.places.map((place) => place.uid);
    table.aside.push(code);
    stepPlaceLinked(table, { codes: [code] });
    return table.places.filter((place) => !had.includes(place.uid));
  }

  /* 서재(50013) 「판에 없는 장소에 출현하려 하면 그 장소를 판에 놓는다」 — 이름이 맞는 따로 둔 장소를 찾는다. */
  function spawnNamed(table, names) {
    const found = names.flatMap((name) => placesNamed(table, name));
    const opens = table.places.some((place) => place.revealed && MKH.auto.hasCardRule(place.code, '없는 출현 장소 놓기'));
    if (found.length || !opens || !autoOn(table)) {
      return found;
    }
    const code = table.aside.find((each) => {
      const card = MKH.data.card(each) || {};
      return isPlaceCard(each) && names.some((name) => [card.name, card.name_en].includes(name));
    });
    if (!code) {
      return found;
    }
    autoLog(table, '「' + nameOf(code) + '」이(가) 판에 없어 놓고 거기에 출현시켜요(서재).');
    table.aside.splice(table.aside.indexOf(code), 1);
    return laidPlace(table, code);
  }

  /* 무저갱의 포식자(04298): 따로 둔 장소(그 더미)에서 무작위 하나를 놓고 거기 출현. */
  SPAWN_WAYS['새 장소'] = (table, enemy, seat, pick) => {
    const pile = pileOf(table, pick.pile);
    const codes = pile.filter(isPlaceCard);
    if (!codes.length) {
      return askSpawn(table, enemy, realPlaces(table), '따로 둔 장소가 없어요 — 카드의 출현 글대로');
    }
    const code = codes[Math.floor(Math.random() * codes.length)];
    pile.splice(pile.indexOf(code), 1);
    return spawnsAt(table, enemy, seat, laidPlace(table, code)[0]);
  };

  /* 인적 없는 섬(05251)의 유령 「라운드 끝까지 순환 판정 난이도 +2」. */
  function markCircle(table) {
    const { circleHard, test } = table;
    if (test && circleHard && circleHard.round === table.round) {
      test.difficulty += circleHard.by;
      autoLog(table, table.seats[test.seat].name + ': 순환 판정 — 유령 때문에 난이도 +' + circleHard.by + '.');
    }
  }

  /* 인적 없는 섬(05254)의 유령 「이번 라운드의 다음 이동은 행동 1을 더」 — 한 번 내면 끝. */
  function payNextMove(table, seat) {
    const toll = seat.moveToll;
    delete seat.moveToll;
    if (toll && toll.round === table.round) {
      const paid = Math.min(toll.by, seat.actions);
      seat.actions -= paid;
      autoLog(
        table,
        seat.name + ': 유령 — 이동에 행동 ' + toll.by + '을(를) 더 썼어요' + (paid < toll.by ? '(남은 행동이 모자라요 — 되돌려 주세요)' : '') + '.',
      );
    }
  }

  /* 시대의 유물(04343): 탐사에서 나온 재앙은 처리한 뒤 조우 버린 더미가 아니라 탐사 더미로 — 버려지는 때가 여럿이라 버린 더미의 장수를 본다. */
  function noteExploreBack(table, seat, code, name) {
    const keeper = seat.play.some((item) => MKH.auto.hasCardRule(item.code, '탐사 재앙 되섞기'));
    if (keeper && autoOn(table) && (MKH.data.card(code) || {}).type_code === 'treachery') {
      table.exploreBack = { code, name, had: table.enc.discard.filter((each) => each === code).length };
    }
  }

  function exploreBackSweep(table) {
    const back = table.exploreBack;
    if (!back) {
      return;
    }
    if (table.enc.discard.filter((each) => each === back.code).length <= back.had) {
      /* 위협 영역에 남는 재앙이면 버려진 것이 아니다 — 공개한 카드 줄에서 떠나면 표시를 지운다. */
      if (!table.test && !shownList(table).some((item) => item.code === back.code)) {
        delete table.exploreBack;
      }
      return;
    }
    delete table.exploreBack;
    table.enc.discard.splice(table.enc.discard.lastIndexOf(back.code), 1);
    const pile = pileOf(table, back.name);
    pile.push(back.code);
    pile.splice(0, pile.length, ...shuffle(pile));
    autoLog(table, '시대의 유물 — 「' + nameOf(back.code) + '」을(를) 버리지 않고 탐사 더미에 섞었어요.');
  }

  /* 조작이 끝날 때마다 보는 것들. */
  function lastSweep(before, after) {
    hitsSweep(before, after);
    exploreBackSweep(after);
    aimSweep(before, after);
    foesEnter(before, after, true);
    restSweep(before, after);
    winEmptyPlaces(after);
    landAwayDoom(after);
    moreLeftSweep(before, after);
    fallenSweep(after);
  }

  /* 피해가 차서 쓰러지는 것은 「…한 뒤」를 다 돌고 나서 정해진다 — 전에는 그 뒤에 아무도 보지 않아 「강제 쓰러짐 뒤」(이야기 자산 건네기 · 시간의 실 가닥)가
     울리지 않았다. 새로 쓰러진 조사자가 있으면 그 일만 한 번 더 돌린다. */
  function settleDefeats(table, react) {
    const stood = seatList(table).filter((seat) => !seat.defeated);
    checkDefeats(table);
    const fell = stood.filter((seat) => seat.defeated).map((seat) => seat.id);
    if (react && fell.length) {
      const before = structuredClone(table);
      fell.forEach((id) => (before.seats[id].defeated = ''));
      happenings(before, table);
    }
  }

  /* 초심자의 행운(02066) 「주머니에 있는 다른 토큰으로 칠 수 있다」: 주머니의 토큰 종류를 늘어놓고 고른다. */
  function effectTokenAsAny(table, seat, item) {
    const index = table.drawn.length - 1;
    if (!table.test || index < 0) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 뽑은 토큰이 있을 때만 쓸 수 있어요.');
      return;
    }
    const kinds = Array.from(new Set(table.bag)).filter((token) => token !== table.drawn[index]);
    askInTest(
      table,
      seat,
      item,
      kinds.map((to) => ({ text: tokenName(to) + ' 토큰으로 치기', effects: [{ op: 'tokenSwapAt', index, to }] })),
      '주머니에 다른 토큰이 없어요.',
    );
  }

  Object.assign(CARD_EFFECTS, {
    tokenAsAny: effectTokenAsAny,
    circleHard: (table, seat, item, effect) => {
      table.circleHard = { round: table.round, by: effect.by };
      log(table, '「' + nameOf(item.code) + '」 — 이번 라운드가 끝날 때까지 순환 판정의 난이도 +' + effect.by + '.');
    },
    nextMoveToll: (table, seat, item, effect) => {
      seat.moveToll = { round: table.round, by: effect.by };
      log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 이번 라운드의 다음 이동에 행동 ' + effect.by + '을(를) 더 내요.');
    },
  });
  Object.assign(IF_CHECKS, {
    eventPlaceIs: (table, seat, cond) => cond.codes.includes((placeOf(table, eventOf(table).place) || {}).code),
    keepsCard: (table, seat, cond) =>
      ['hand', 'deck', 'discard']
        .flatMap((zone) => seat[zone])
        .concat(seat.play.map((item) => item.code))
        .some((code) => cond.codes.includes(code)),
  });
  /* 「기록지 줄 <글>」: 진행 기록지에서 그 글로 끝나는 줄의 수(이븐 가지의 분말 — 던위치의 유산에서 살아남은 사람 수). */
  TAILED_COUNTS.unshift([
    /^기록지 줄 (\S+)$/,
    (table, seat, found) => {
      const run = !table.told && table.run ? MKH.store.get('campaigns', table.run) : null;
      const told = table.told || MKH.campaign.toldHere(run, table.ref);
      return new Set((told.lines || []).filter((line) => line.endsWith(found[1].replace(/_/g, ' ')))).size;
    },
  ]);
