  /* ── 조각 0798_manual_more.js — 따로 둔 조우 세트 · 더미 통째로 · 장소에 카드 놓기 · 장소 비우기 · 장 동안 특성 적 키워드 ── */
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
  function boardPlaceOf(table, codes) {
    const lead = table.seats[table.order[0]];
    if (codes.includes('대표')) {
      return lead ? placeOf(table, lead.at) : null;
    }
    return table.places.find((place) => codes.some((code) => place.code === code || sameLocation(place.code, code))) || null;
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
    const taken = sets.flatMap((set) => takeAsideSet(table, set));
    if (!taken.length) {
      log(table, '알림 — 따로 둔 카드 · 더미에 섞을 조우 세트(' + sets.map(encounterSetName).join(' · ') + ')가 없어요.');
      return 0;
    }
    table.enc.deck = shuffle(table.enc.deck.concat(taken));
    moveLog(table, '조우 세트 「' + sets.map(encounterSetName).join(' · ') + '」 ' + taken.length + '장을 조우 덱에 섞었어요.', taken[0]);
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
        nameOf(place.code) +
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
      moveLog(table, '「' + nameOf(code) + '」을(를) 「' + nameOf(place.code) + '」에 놓았어요.', code);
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
    log(table, '「' + nameOf(from.code) + '」의 조사자 · 적을 「' + nameOf(to.code) + '」(으)로 옮겼어요.');
  }

  /* 찾아 적 출현: 조우 덱 → 버린 더미 → 따로 둔 카드 · 더미 차례로 그 특성(「적」이면 아무) 적을 찾아 그 장소에. 조우 덱은 섞는다. */
  function stepFindSpawn(table, step) {
    const place = boardPlaceOf(table, step.places);
    const fits = (code) => (MKH.data.card(code) || {}).type_code === 'enemy' && (step.find === '적' || hasTraitCode(code, step.find));
    const zones = [table.enc.deck, table.enc.discard, table.aside].concat((table.piles || []).map((pile) => pile.codes));
    const zone = zones.find((cards) => cards.some(fits));
    if (!place || !zone) {
      log(table, '알림 — ' + (place ? '찾는 적(' + step.find + ')이 없어요.' : '적이 나올 장소가 판에 없어요.') + ' 손으로 해 주세요.');
      return;
    }
    const code = zone.find(fits);
    zone.splice(zone.indexOf(code), 1);
    shuffle(table.enc.deck);
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: false, at: place.uid, engaged: '' };
    table.enemies.push(enemy);
    log(table, '「' + nameOf(code) + '」을(를) 찾아 「' + nameOf(place.code) + '」에 출현시켰어요(조우 덱을 섞음).');
    engageIfAlone(table, enemy, null);
  }

  /* 판의 그 적을 그 장소 쪽으로 한 걸음 — 첫 걸음이 하나로 정해질 때만(실험체 → 기숙사). */
  function stepFoeStep(table, step) {
    const goal = boardPlaceOf(table, step.places);
    table.enemies
      .filter((enemy) => step.codes.includes(enemy.code) && enemy.at)
      .forEach((enemy) => {
        const steps = goal && enemy.at !== goal.uid ? stepsToward(table, placeOf(table, enemy.at), [goal.uid]) : [];
        if (steps.length !== 1) {
          log(
            table,
            '알림 — 「' +
              nameOf(enemy.code) +
              '」을(를) ' +
              (goal ? '한 걸음 옮길 길이 하나로 정해지지 않아요' : '옮길 장소가 판에 없어요') +
              '. 손으로 옮겨 주세요.',
          );
          return;
        }
        moveEnemyTo(table, enemy, steps[0].uid);
        log(table, '「' + nameOf(enemy.code) + '」이(가) 「' + nameOf(steps[0].code) + '」(으)로 한 걸음 움직였어요.');
      });
  }

  function stepEveryoneTakes(table, step) {
    standingSeats(table).forEach((seat) => (seat[step.field] = (seat[step.field] || 0) + step.by));
    autoLog(table, '모든 조사자가 ' + (step.field === 'damage' ? '피해' : '공포') + ' ' + step.by + '을(를) 받았어요.');
  }

  Object.assign(SETUP_STEPS, {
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
    moveLog(table, '「' + nameOf(place.code) + '」의 「' + nameOf(code) + '」을(를) 「' + nameOf(host.code) + '」에 붙였어요.', code, { place });
  }

  Object.assign(NEEDS, {
    needActAt: (table, card, effect) => effect.stages.includes(table.act.at + 1),
    needGroupClues: (table, card, effect, seat) => hereClues(table, seat) >= effect.count * perInvestigators(table, effect),
  });
  NEED_WORDS.needActAt = '지금 주요목적에서만 써요';
  NEED_WORDS.needGroupClues = '같은 장소의 조사자들 단서가 모자라요';
