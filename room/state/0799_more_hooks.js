  /* ── 조각 0799_more_hooks.js — 장소 강제의 때 더(떠날 때 · 차례 시작 · 토큰 공개 · 탐사) · 판정 차이 조건 · 보급품 결정 ── */
  /* 12-20 망령 「남은 것 더 진행」(구문이 없던 185장 — 잊힌 시대 · 꿈을 먹는 자 · 카르코사 · 진홍색 열쇠 · 땅끝 …의 장소 강제):
     장소 카드의 「강제 <때>: …」를 그 장소에 선 조사자에게 — 떠날 때(옮긴 뒤 떠난 장소의 줄을 돈다 · 「이동을 취소」는 알림으로) · 차례를 거기서 시작할 때 ·
     거기서 판정하다 혼돈 토큰이 나왔을 때(조건 「토큰 a|b」 · 「조사 중」 · 「회피 중」) · 거기서 탐사할 때 · 탐사한 뒤. */
  function placeItem(place) {
    return { code: place.code, place: place.uid };
  }

  function leaveEffects(table, seat, fromUid) {
    const place = placeOf(table, fromUid);
    if (place && autoOn(table)) {
      runForced(table, seat, placeItem(place), '떠날 때');
    }
  }

  function turnBeginsHere(table, seat) {
    const place = placeOf(table, seat.at);
    if (place && autoOn(table)) {
      runForced(table, seat, placeItem(place), '차례 시작 여기');
    }
  }

  /* 판정 중 토큰이 나오면 판정하는 조사자가 선 장소의 「강제 토큰 공개:」(조건 「토큰 …」이 방금 나온 토큰을 본다 — table.lastToken). */
  function placeTokenForced(table, token) {
    const seat = table.test && table.seats[table.test.seat];
    const place = seat && placeOf(table, seat.at);
    if (!place || !autoOn(table)) {
      return;
    }
    table.lastToken = token;
    runForced(table, seat, placeItem(place), '토큰 공개');
    delete table.lastToken;
  }

  function exploreForced(table, seat, place, when) {
    if (place && autoOn(table)) {
      runForced(table, seat, placeItem(place), when);
      (place.attach || []).slice().forEach((card) => runForced(table, seat, { code: card.code || card, place: place.uid }, when));
    }
  }

  /* 판정 차이(성공이면 +, 실패면 − 모자란 수): endTest 가 조사 성공 뒤 · 조사 실패 강제 동안 table.lastMargin 에 적어 둔다. */
  function marginNow(table) {
    return typeof table.lastMargin === 'number' ? table.lastMargin : null;
  }

  Object.assign(FORCED_IF, {
    토큰: (table, item, seat, tokens) => {
      const shown = table.lastToken ? [table.lastToken] : (table.event || {}).tokens || [];
      return shown.some((token) => tokens.split('|').includes(token));
    },
    '조사 중': (table) => Boolean(table.test) && table.test.kind === 'investigate',
    '회피 중': (table) => Boolean(table.test) && table.test.kind === 'evade',
    '전투 또는 회피 중': (table) => Boolean(table.test) && ['fight', 'evade'].includes(table.test.kind),
    '판정 차이 이상': (table, item, seat, least) => marginNow(table) !== null && marginNow(table) >= Number(least),
    '판정 차이 이하': (table, item, seat, most) => marginNow(table) !== null && marginNow(table) >= 0 && marginNow(table) <= Number(most),
    '실패 차이 이상': (table, item, seat, least) => marginNow(table) !== null && marginNow(table) < 0 && -marginNow(table) >= Number(least),
    '내 열쇠 없음': (table, item, seat) => Boolean(seat) && !(seat.keys || []).length,
    '내 열쇠 있음': (table, item, seat) => Boolean(seat) && (seat.keys || []).length > 0,
    '적 단계': (table) => table.phase === ENEMY_PHASE,
    '내 장소 범람': (table, item, seat) => Boolean(seat) && ((placeOf(table, seat.at) || {}).flood || 0) > 0,
  });

  /* 「무시: <까닭>」 — 보급품(밧줄 · 분필 · 지도 …)이 있어 효과를 받지 않는 선택지. 탁자는 까닭만 적는다. */
  function effectIgnoreNote(table, seat, item, effect) {
    log(table, (seat ? seat.name + ': ' : '') + '「' + nameOf(item.code) + '」 효과를 받지 않아요(' + effect.why + ').');
  }

  /* 「손 n장만 남기기」 — 손이 n장이 될 때까지 골라 버린다(판 위 띠의 고르기). */
  function effectHandKeep(table, seat, item, effect) {
    /* 폭로 중인 약점 자신은 아직 손에 있지만 손으로 세지 않는다(12-22 기억상실). */
    const over = seat ? seat.hand.length - (item.fromHand ? 1 : 0) - effect.keep : 0;
    if (over > 0) {
      effectPick(table, seat, item, { scope: '', from: 'hand', count: over, trait: '', swarm: '', discard: true });
    }
  }

  function effectHorrorOverHand(table, seat, item, effect) {
    const over = seat ? Math.max(0, seat.hand.length - effect.over) : 0;
    if (over) {
      seat.horror += over;
      autoLog(table, seat.name + ': 손이 ' + effect.over + '장을 ' + over + '장 넘어 공포 ' + over + '(「' + nameOf(item.code) + '」).');
    }
  }

  /* 「토큰 공개해 a|b 이면: …」 — 판정 밖에서 혼돈 토큰 하나를 공개해 보고 곧바로 주머니에 둔다. 맞는 토큰이면 뒤의 일. */
  function effectTokenPeek(table, seat, item, effect) {
    if (!table.bag.length) {
      return;
    }
    const token = table.bag[Math.floor(Math.random() * table.bag.length)];
    const hit = effect.tokens.includes(token);
    autoLog(
      table,
      (seat ? seat.name + ': ' : '') +
        '「' +
        nameOf(item.code) +
        '」 — 혼돈 토큰 ' +
        (MKH.text.ICONS[token] || token) +
        (hit ? ' → 효과를 받아요.' : ' → 아무 일 없어요.'),
    );
    if (hit) {
      runEffects(table, seat, item, effect.effects);
    }
  }

  function effectActionOrHorror(table, seat) {
    if (!seat) {
      return;
    }
    if (seat.actions > 0) {
      seat.actions -= 1;
      autoLog(table, seat.name + ': 행동 1을 잃었어요.');
    } else {
      seat.horror += 1;
      autoLog(table, seat.name + ': 잃을 행동이 없어 공포 1.');
    }
  }

  /* 「조우 덱 위 버려 적이면 뽑기」(안뜰): 맨 위 한 장을 버리고, 적이면 그 적을 뽑는다. */
  function effectTopEnemyDraw(table, seat, item, effect) {
    const type = effect.type || 'enemy';
    const top = table.enc.deck.shift();
    if (!top) {
      return;
    }
    if ((MKH.data.card(top) || {}).type_code === type && seat) {
      autoLog(table, seat.name + ': 조우 덱 맨 위 「' + nameOf(top) + '」 — ' + (type === 'enemy' ? '적이라' : '재앙이라') + ' 뽑아요.');
      drawThisFor(table, seat, top);
      return;
    }
    table.enc.discard.push(top);
    autoLog(table, '조우 덱 맨 위 「' + nameOf(top) + '」을(를) 버렸어요.');
  }

  /* ── 유령(미완의 순환) ──
     12-20 망령 「시나리오 기믹들도 다 되고 있는건지 검토하고」: 장소의 「유령 — …」은 그 장소를 조사하다 실패하면, 또 카드 일 「유령 처리」(그림자 사냥개 · 안개 속의 형체 …)가
     내 장소에서 모두 한다. 그 장소의 카드 · 거기 있는 적(황천의 안개) · 장소에 붙은 카드 · 주요사건 옆 카드(어둠 속의 속삭임 — 모든 장소가 유령)의 「유령:」 줄. */
  function hauntSources(table, place) {
    const here = [placeItem(place)]
      .concat((place.attach || []).map((entry) => ({ code: entry.code || entry, place: place.uid })))
      .concat(table.enemies.filter((enemy) => enemy.at === place.uid).map((enemy) => ({ code: enemy.code, uid: enemy.uid })))
      .concat((table.agendaSide || []).map((item) => ({ code: item.code, uid: item.uid, side: true })));
    return here.filter((item) => MKH.auto.haunted(item.code).length);
  }

  function hauntsAt(table, seat, place) {
    const sources = place ? hauntSources(table, place) : [];
    if (!sources.length) {
      autoLog(table, seat.name + ': 「' + (place ? nameOf(place.code) : '?') + '」에는 유령 능력이 없어요.');
      return;
    }
    sources.forEach((item) =>
      MKH.auto.haunted(item.code).forEach((effects) => {
        if (effects.some((effect) => effect.op === 'unknown') || (table.test && hasTestEffect(effects))) {
          log(table, '알림 — 「' + nameOf(item.code) + '」의 유령 능력을 손으로 해 주세요.');
          return;
        }
        autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」 유령.');
        runEffects(table, seat, item, effects);
      }),
    );
  }

  /* 조사 실패: endTest → investigateFailedForced 다음에. */
  function hauntedOnFail(table) {
    const test = table.test;
    const place = test && test.kind === 'investigate' && placeOf(table, test.target);
    const seat = test && table.seats[test.seat];
    if (place && seat && autoOn(table) && hauntSources(table, place).length) {
      hauntsAt(table, seat, place);
    }
  }

  function effectHauntDo(table, seat) {
    if (seat) {
      hauntsAt(table, seat, placeOf(table, seat.at));
    }
  }

  /* 「자원 -n 모자란 만큼 공포」(트로피 전시실). */
  function effectResourceShortHorror(table, seat, item, effect) {
    const paid = Math.min(seat.resources, effect.count);
    seat.resources -= paid;
    seat.horror += effect.count - paid;
    autoLog(table, seat.name + ': 자원 ' + paid + ' 잃음' + (effect.count > paid ? ', 모자란 ' + (effect.count - paid) + '만큼 공포.' : '.'));
  }

  /* ── 감염(깨어난 악몽) ──
     12-20 망령 「시나리오 기믹들도 다 되고 있는건지 검토하고」: 「창궐이 시작된다」(06078)의 감염 주머니(해골 1 · 석판 4 · 추종자 2 — 혼돈 토큰이 아니다)와
     감염된 장소(place.infested — 카드의 피해 토큰 자리). 감염 판정은 주머니에서 하나를 꺼내 옆에 두고:
     해골 = 조우 덱 · 버린 더미의 [[거미]] 적을 조사자에게 가장 가까운 감염 장소에 출현(여럿이면 판 위 띠), 석판 = 그냥 둠,
     추종자 = 감염 장소와 이어진 장소 하나를 감염(하나면 저절로, 여럿이면 알림 → 장소 창 「감염시키기」) · 옆에 둔 추종자가 둘 이상이면 모두 주머니로. */
  const INFEST_BAG = ['skull', 'tablet', 'tablet', 'tablet', 'tablet', 'cultist', 'cultist'];

  function infestWords(tokens) {
    return tokens.map((token) => MKH.text.ICONS[token] || token).join(' ');
  }

  /* 세팅 일 「감염 시작 n( 3인이상 m)」: 단서가 가장 많은 장소 n곳을 감염시키고 주머니를 만든다. */
  function stepInfestStart(table, step) {
    const count = table.order.length >= 3 ? step.many : step.count;
    table.infest = { bag: INFEST_BAG.slice(), aside: [] };
    const ranked = table.places
      .filter((place) => place.revealed)
      .slice()
      .sort((left, right) => (right.clues || 0) - (left.clues || 0));
    const cut = ranked[count - 1] ? ranked[count - 1].clues || 0 : 0;
    const sure = ranked.filter((place) => (place.clues || 0) > cut);
    const tied = ranked.filter((place) => (place.clues || 0) === cut);
    if (sure.length + tied.length === count || !tied.length) {
      sure.concat(tied).forEach((place) => (place.infested = true));
      autoLog(
        table,
        '감염 시작 — ' +
          sure
            .concat(tied)
            .map((place) => '「' + placeWord(place) + '」')
            .join(' · ') +
          ' 감염. 감염 주머니: ' +
          infestWords(table.infest.bag) +
          '.',
      );
      return;
    }
    sure.forEach((place) => (place.infested = true));
    log(
      table,
      '알림 — 감염 주머니를 만들었어요. 단서가 가장 많은 장소가 같아요(' +
        tied.map((place) => '「' + placeWord(place) + '」').join(' · ') +
        ') — ' +
        (count - sure.length) +
        '곳을 골라 장소 창 「감염시키기」로 감염시켜 주세요.',
    );
  }

  /* 세팅 일 「감염 주머니에 넣기 <토큰> …」(감염이 퍼진다 — 해골 · 추종자). */
  function stepInfestAdd(table, step) {
    if (!table.infest) {
      table.infest = { bag: INFEST_BAG.slice(), aside: [] };
    }
    table.infest.bag.push(...step.tokens);
    autoLog(table, '감염 주머니에 ' + infestWords(step.tokens) + '을(를) 넣었어요.');
  }

  function isEnemyCode(code) {
    return (MKH.data.card(code) || {}).type_code === 'enemy';
  }

  function infestedPlaces(table) {
    return table.places.filter((place) => place.infested);
  }

  function infestSpider(table, seat) {
    const zone = [table.enc.deck, table.enc.discard].find((cards) => cards.some((code) => isEnemyCode(code) && hasTraitCode(code, 'Spider')));
    if (!zone) {
      log(table, '알림 — 조우 덱 · 버린 더미에 거미 적이 없어요.');
      return;
    }
    const code = zone.splice(
      zone.findIndex((one) => isEnemyCode(one) && hasTraitCode(one, 'Spider')),
      1,
    )[0];
    table.enc.deck = shuffle(table.enc.deck);
    const near = distancesFrom(
      table,
      standingSeats(table)
        .map((one) => placeOf(table, one.at))
        .filter(Boolean),
    );
    const infested = infestedPlaces(table).filter((place) => near.has(place.uid));
    const least = Math.min(...infested.map((place) => near.get(place.uid)));
    const spots = infested.filter((place) => near.get(place.uid) === least);
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: false, at: '', engaged: '' };
    if (spots.length === 1) {
      enemy.at = spots[0].uid;
      table.enemies.push(enemy);
      autoLog(table, '감염 — 「' + nameOf(code) + '」이(가) 「' + nameOf(spots[0].code) + '」에 출현했어요.');
      engageIfAlone(table, enemy, seat);
      return;
    }
    table.enemies.push(askSpawn(table, enemy, spots.length ? spots : table.places, '조사자에게 가장 가까운 감염 장소'));
  }

  function infestSpread(table) {
    const infested = infestedPlaces(table);
    const seen = new Set();
    const next = infested
      .flatMap((place) => neighbors(table, place))
      .filter((place) => !place.infested && !place.infestSealed && !seen.has(place.uid) && seen.add(place.uid));
    if (next.length === 1) {
      next[0].infested = true;
      autoLog(table, '감염 — 「' + nameOf(next[0].code) + '」이(가) 감염됐어요.');
    } else {
      log(
        table,
        '알림 — 감염이 퍼져요: ' +
          (next.length ? next.map((place) => '「' + placeWord(place) + '」').join(' · ') + ' 중 한 곳을 골라' : '이어진 장소를 골라') +
          ' 장소 창 「감염시키기」를 눌러 주세요.',
      );
    }
    const infest = table.infest;
    if (infest.aside.filter((token) => token === 'cultist').length >= 2) {
      infest.bag.push(...infest.aside);
      infest.aside = [];
      autoLog(table, '옆에 둔 감염 토큰을 모두 감염 주머니로 되돌렸어요.');
    }
  }

  /* 「감염 판정( 감염 장소면 석판은 해골)」 — 창궐(06083). */
  function infestTest(table, seat, tabletSkull) {
    const infest = table.infest;
    if (!infest || !infest.bag.length) {
      log(table, '알림 — 감염 주머니가 ' + (infest ? '비었어요.' : '아직 없어요(「창궐이 시작된다」 뒤에).'));
      return;
    }
    const [drawn] = infest.bag.splice(Math.floor(Math.random() * infest.bag.length), 1);
    infest.aside.push(drawn);
    const here = seat && placeOf(table, seat.at);
    const token = tabletSkull && drawn === 'tablet' && here && here.infested ? 'skull' : drawn;
    autoLog(
      table,
      (seat ? seat.name + ': ' : '') +
        '감염 판정 — ' +
        infestWords([drawn]) +
        (token !== drawn ? '(감염 장소라 해골로)' : '') +
        '. 남은 감염 토큰 ' +
        infest.bag.length +
        '개.',
    );
    if (!askInfestCancel(table, token, drawn)) {
      infestDoes(table, seat, token);
    }
  }

  function infestDoes(table, seat, token) {
    if (token === 'skull') {
      infestSpider(table, seat);
    } else if (token === 'cultist') {
      infestSpread(table);
    }
  }

  function effectInfestTest(table, seat, item, effect) {
    infestTest(table, seat, effect.tabletSkull);
  }

  function stepInfestTest(table) {
    infestTest(table, table.seats[table.active] || table.seats[table.order[0]], false);
  }

  /* 장소 창 「감염시키기 · 감염 풀기」(손으로) · 「창궐을 억제하라」의 봉인(감염을 풀고 다시는 감염되지 않음). */
  function toggleInfest(table, place) {
    place.infested = !place.infested;
    log(table, '「' + placeWord(place) + '」 ' + (place.infested ? '감염됐어요.' : '감염을 풀었어요.'));
  }

  function effectInfestSeal(table, seat) {
    const place = placeOf(table, seat.at);
    if (place && place.infested) {
      place.infested = false;
      place.infestSealed = true;
      autoLog(table, seat.name + ': 「' + placeWord(place) + '」의 균열을 봉인했어요 — 이제 감염되지 않아요.');
    }
  }

  Object.assign(SETUP_STEPS, { infestStart: stepInfestStart, infestAdd: stepInfestAdd, infestTest: stepInfestTest });
  Object.assign(NEEDS, { needInfested: (table, card, effect, seat) => Boolean((placeOf(table, seat.at) || {}).infested) });
  Object.assign(NEED_WORDS, { needInfested: '감염된 장소에서만 써요' });

  /* ── 테켈리리 덱(땅끝 — 12-20 망령 「시나리오 기믹들도 다 되고 있는건지 검토하고」) ──
     캠페인 내내 쓰는 약점 덱: 펼 때 조사자 덱에 아직 없는 테켈리리 카드를 모두 섞어 더미 「테켈리리」로(맨 위 = codes[0]).
     조사자 덱에 섞은 카드는 seat.gained 에도 — 끝내기 창이 정산 칸의 얻은 카드로 넣는다(캠페인 동안 그 덱에 남는다).
     뽑으면 약점처럼 폭로(revealWeakness), 폭로 끝의 「테켈리리 덱 밑으로」가 더미 밑으로 돌려놓는다. */
  const TEKELI = '테켈리리';
  const TEKELI_SET = 'tekelili';

  function isTekeli(code) {
    return encounterSetOf(code) === TEKELI_SET;
  }

  function seatCards(seat) {
    return (seat.deck || []).concat(seat.hand || [], seat.discard || []);
  }

  /* 세팅 「테켈리리 덱 만들기 <번호>|…」: 카드마다 인쇄 장수에서 조사자 덱 · 손 · 버린 더미에 이미 있는 장수를 빼고 쌓는다. */
  function stepTekeliBuild(table, step) {
    const held = seatList(table).flatMap(seatCards);
    const codes = step.codes.flatMap((code) => {
      const copies = Number((MKH.data.card(code) || {}).quantity) || 1;
      const have = held.filter((other) => sameCard(other, code)).length;
      return Array.from({ length: Math.max(0, copies - have) }, () => code);
    });
    pileOf(table, TEKELI).splice(0, pileOf(table, TEKELI).length, ...shuffle(codes));
    autoLog(table, '테켈리리 덱 ' + codes.length + '장을 만들었어요(조사자 덱에 이미 있는 ' + (held.filter(isTekeli).length || 0) + '장 빼고).');
  }

  /* 덱에 무작위로 섞어 넣는다. */
  function shuffleInto(seat, code) {
    seat.deck.splice(Math.floor(Math.random() * (seat.deck.length + 1)), 0, code);
  }

  /* 동질적인 안개(08691)가 붙은 장소에서는 섞는 대신 뽑는다(돌려놓는 곳은 내 덱 밑). */
  function mistHere(table, seat) {
    const place = placeOf(table, seat.at);
    return Boolean(place && (place.attach || []).some((entry) => MKH.auto.tekeliMist((entry && entry.code) || entry)));
  }

  /* 「테켈리리 섞기 n|모자란 만큼( 못 섞은 만큼 공포| 못 섞으면 이 적의 공격| 못 섞은 만큼 피해 공포 +1)」 */
  function effectTekeliShuffle(table, seat, item, effect) {
    if (!seat) {
      return;
    }
    const want = effect.short ? (table.test ? shortfall(table) : 0) : effect.count;
    const pile = pileOf(table, TEKELI);
    const taken = pile.splice(0, Math.min(want, pile.length));
    if (taken.length && mistHere(table, seat)) {
      autoLog(table, seat.name + ': 동질적인 안개 — 테켈리리 ' + taken.length + '장을 섞는 대신 뽑아요.');
      taken.forEach((code) => tekeliReveal(table, seat, code, { ownBottom: true }));
    } else if (mixBarred(table, seat, taken)) {
      pile.unshift(taken.pop());
    } else if (taken.length) {
      taken.forEach((code) => shuffleInto(seat, code));
      seat.gained = (seat.gained || []).concat(taken);
      autoLog(table, seat.name + ': 테켈리리 덱 맨 위 ' + taken.length + '장을 보지 않고 덱에 섞었어요(테켈리리 덱 ' + pile.length + '장).');
    }
    tekeliLack(table, seat, item, effect, want - taken.length);
  }

  /* 못 섞은(못 뽑은) 만큼: 공포 · 그 적의 공격 · 이번 공격 피해 · 공포 +1. */
  function tekeliLack(table, seat, item, effect, lack) {
    if (lack <= 0 || !effect.lack) {
      return;
    }
    if (effect.lack === 'horror') {
      seat.horror += lack;
      autoLog(table, seat.name + ': 테켈리리 덱이 모자라 공포 ' + lack + '.');
    } else if (effect.lack === 'hit') {
      seat.damage += lack;
      seat.horror += lack;
      autoLog(table, seat.name + ': 테켈리리 덱이 모자라 이번 공격 피해 · 공포 +' + lack + '.');
    } else if (itemEnemy(table, item)) {
      autoLog(table, '테켈리리 덱이 비어 「' + nameOf(item.code) + '」이(가) ' + seat.name + '을(를) 공격해요.');
      enemyHits(table, itemEnemy(table, item), seat);
    } else {
      const strike = MKH.data.card(item.code) || {};
      seat.damage += strike.enemy_damage || 0;
      seat.horror += strike.enemy_horror || 0;
      autoLog(
        table,
        '테켈리리 덱이 비어 「' + nameOf(item.code) + '」의 공격(피해 ' + (strike.enemy_damage || 0) + ' · 공포 ' + (strike.enemy_horror || 0) + ').',
      );
    }
  }

  /* 테켈리리 덱에서 한 장을 뽑아 폭로한다(손으로 받고 약점처럼 — revealWeakness). how = 돌려놓을 곳(내 덱 밑 · 내 덱에 섞기). */
  function tekeliReveal(table, seat, code, how = {}) {
    seat.hand.push(code);
    moveLog(table, seat.name + ': 테켈리리 「' + nameOf(code) + '」을(를) 뽑았어요.', '', { seat });
    table.tekeliHow = how;
    revealWeakness(table, seat, code);
    delete table.tekeliHow;
  }

  /* 테켈리리를 폭로하기 전(revealWeakness): 리버뷰 극장에 있거나 신성모독적인 환상이 위협 영역에 있으면 효과를 한 번 더(극장은 단서 1 발견) —
     덱에서 뽑았든 테켈리리 덱에서 뽑았든. 돌려놓기(「테켈리리 덱 밑으로」)는 한 번만. */
  function tekeliAgain(table, seat, code, effects) {
    if (!isTekeli(code)) {
      return;
    }
    const here = placeOf(table, seat.at);
    const theatre = Boolean(here && MKH.auto.tekeliTwice(here.code));
    const extra = (theatre ? 1 : 0) + seat.threat.filter((entry) => MKH.auto.tekeliTwice(entry.code)).length;
    const again = effects.filter((effect) => effect.op !== 'tekeliBottom');
    Array.from({ length: extra }).forEach(() => {
      autoLog(table, seat.name + ': 테켈리리 「' + nameOf(code) + '」 — 한 번 더 처리해요.');
      runEffects(table, seat, { code, fromHand: true }, again);
    });
    if (theatre) {
      effectDiscover(table, seat, { code: here.code }, { count: 1 });
    }
  }

  /* 「테켈리리 뽑기 n( 못 뽑으면 이 적의 공격)( 내 덱에 섞기)( 없으면 급증)」 */
  function effectTekeliDraw(table, seat, item, effect) {
    if (!seat) {
      return;
    }
    const pile = pileOf(table, TEKELI);
    const taken = pile.splice(0, Math.min(effect.count, pile.length));
    taken.forEach((code) => tekeliReveal(table, seat, code, { toDeck: effect.toDeck }));
    tekeliLack(table, seat, item, effect, effect.count - taken.length);
    if (effect.surge && !taken.length) {
      surgeFor(table, seat, item, '테켈리리를 뽑지 못해');
    }
  }

  /* 폭로 끝 「테켈리리 덱 밑으로」: 손(폭로 중)에서 테켈리리 덱 밑으로. 어수선한 기숙사에 있으면 내 덱에 다시 섞고, 동질적인 안개로 뽑은 것은 내 덱 밑,
     형언치 못할 것을 목도하다로 뽑은 것은 내 덱에 섞는다(「아무 조사자의 덱」 — 다른 덱이면 옮기기로). */
  function effectTekeliBottom(table, seat, item) {
    const at = seat ? seat.hand.lastIndexOf(item.code) : -1;
    if (at < 0) {
      return;
    }
    seat.hand.splice(at, 1);
    const how = table.tekeliHow || {};
    const here = placeOf(table, seat.at);
    if (how.ownBottom) {
      seat.deck.push(item.code);
      autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」을(를) 내 덱 밑에 놓았어요(동질적인 안개).');
    } else if ((how.toDeck || (here && MKH.auto.tekeliKeep(here.code))) && mixBarred(table, seat, [item.code])) {
      seat.discard.push(item.code);
    } else if (how.toDeck || (here && MKH.auto.tekeliKeep(here.code))) {
      shuffleInto(seat, item.code);
      autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」을(를) 테켈리리 덱 대신 내 덱에 다시 섞었어요.');
    } else {
      pileOf(table, TEKELI).push(item.code);
      tekeliLeaves(table, seat, item.code);
      autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」을(를) 테켈리리 덱 밑에 놓았어요.');
    }
  }

  /* 내 덱을 떠나 테켈리리 덱으로 간 카드: 이번에 얻은 것이면 정산에서 빼고, 시트의 덱에 있던 것이면 시트에서 빼라고 알린다. */
  function tekeliLeaves(table, seat, code) {
    const at = (seat.gained || []).lastIndexOf(code);
    if (at >= 0) {
      seat.gained.splice(at, 1);
      return;
    }
    log(
      table,
      '알림 — ' + seat.name + ': 시트 덱에 있던 「' + nameOf(code) + '」이(가) 테켈리리 덱으로 돌아갔어요. 시나리오가 끝나면 시트 덱에서 빼 주세요.',
    );
  }

  /* 「테켈리리 돌려놓기 덱|위 n( 하나)( 섞기)」: 내 덱(위 n장)에서 테켈리리를 찾아(하나 · 모두) 처리하지 않고 테켈리리 덱 밑으로(섞기면 테켈리리 덱에 섞음), 내 덱을 섞는다. */
  function tekeliReturn(table, seat, effect) {
    const range = effect.top ? seat.deck.slice(0, effect.top) : seat.deck.slice();
    const found = range.filter(isTekeli).slice(0, effect.one ? 1 : undefined);
    found.forEach((code) => {
      seat.deck.splice(seat.deck.indexOf(code), 1);
      tekeliLeaves(table, seat, code);
    });
    const pile = pileOf(table, TEKELI);
    pile.push(...found);
    if (effect.shuffle) {
      pile.splice(0, pile.length, ...shuffle(pile.slice()));
    }
    seat.deck = shuffle(seat.deck);
    autoLog(
      table,
      seat.name +
        ': 덱' +
        (effect.top ? ' 위 ' + effect.top + '장' : '') +
        '에서 테켈리리 ' +
        found.length +
        '장을 찾아 테켈리리 덱' +
        (effect.shuffle ? '에 섞고' : ' 밑에 놓고') +
        ' 덱을 섞었어요.',
    );
  }

  function effectTekeliReturn(table, seat, item, effect) {
    if (seat) {
      tekeliReturn(table, seat, effect);
    }
  }

  /* 이야기 카드(한밤중의 실종 — 갈라진 얼음 · 해부된 탐험가 …)의 「이야기: 테켈리리 돌려놓기 …」 — 차례인 조사자의 덱에서. */
  function storyTekeliReturn(table, ctx, found) {
    const seat = table.seats[table.active] || table.seats[table.order[0]];
    if (seat) {
      tekeliReturn(table, seat, MKH.auto.tekeliReturnSpec(found[0]));
    }
  }

  /* 세팅 「(남은 )조사자마다 테켈리리 섞기 n」(뒷면 — 「남은」이 없으면 쓰러진 조사자까지). */
  function stepTekeliEach(table, step) {
    (step.standing ? standingSeats(table) : seatList(table)).forEach((seat) => effectTekeliShuffle(table, seat, { code: '' }, { count: step.count }));
  }

  STORY_STEPS.push([/^테켈리리 돌려놓기 .+$/, storyTekeliReturn]);
  Object.assign(SETUP_STEPS, { tekeliBuild: stepTekeliBuild, tekeliEach: stepTekeliEach });

  /* 「행동 -1 다음 차례까지」: 남은 행동이 있고 차례를 마치지 않았으면 지금, 아니면 다음 정비에 채운 행동에서 덜어 둔다. */
  function effectActionDebt(table, seat) {
    if (seat.actions > 0 && !seat.done) {
      seat.actions -= 1;
      return;
    }
    seat.actionDebt = (seat.actionDebt || 0) + 1;
    autoLog(table, seat.name + ': 다음 차례에 행동 1을 잃어요.');
  }

  /* ── 신기루(땅끝 — 치명적인 신기루, 12-20 같은 검토) ──
     장소 줄 「신기루: n( 인원) <번호>|…」(괄호 안의 카드) · 「신기루 뒤집으면: <일>」(뒷면 이야기의 일 — 고르는 것은 「결정:」).
     미공개 면이 없어 판에 들어오면 바로 공개하고(펼 때는 조사자가 들어올 때), 괄호 안의 카드가 판 · 승점 더미에 있는 만큼 단서값을 신기루값씩 낮춘다.
     [신속] 그 장소의 조사자들이 신기루값만큼 단서를 모아 내고 뒤집는다 — 모두의 화면에 뒷면 창, 「신기루 뒤집으면」의 일. 괄호 안의 카드가 모두 나왔으면 사라진 신기루(못 뒤집음). */
  function mirageCount(table, mirage) {
    return mirage.value * (mirage.per ? Math.max(1, table.order.length) : 1);
  }

  /* 괄호 안의 카드 가운데 판(장소 · 적 · 조사자 영역) · 승점 더미에 있는 수. */
  function mirageShown(table, mirage) {
    const inPlay = (code) =>
      table.places.some((place) => sameCard(place.code, code)) ||
      table.enemies.some((enemy) => sameCard(enemy.code, code)) ||
      table.victory.some((other) => sameCard(other, code)) ||
      seatList(table).some((seat) => seat.play.some((item) => sameCard(item.code, code)));
    return mirage.codes.filter(inPlay).length;
  }

  /* 공개할 때의 단서(toggleReveal): 신기루 장소면 나와 있는 괄호 카드마다 신기루값씩 덜어 낸다. */
  function mirageClues(table, place, clues) {
    const mirage = MKH.auto.mirage(place.code);
    if (!mirage) {
      return clues;
    }
    const cut = mirageShown(table, mirage) * mirageCount(table, mirage);
    if (cut) {
      autoLog(table, '「' + placeWord(place) + '」 신기루 — 이미 나온 기억 ' + mirageShown(table, mirage) + '개만큼 단서값을 ' + cut + ' 낮췄어요.');
    }
    return Math.max(0, clues - cut);
  }

  /* 판에 들어오는 신기루 장소는 공개 면으로(펼 때는 조사자가 아직 없어 들어갈 때 공개). */
  function mirageEnters(table, place) {
    if (MKH.auto.mirage(place.code) && table.order && table.order.length) {
      toggleReveal(table, place);
    }
    return place;
  }

  /* 장소 창 「신기루 뒤집기」를 띄울지: 신기루 장소 · 그 장소에 선 조사자 · 사라지지 않음. */
  function mirageOffer(table, place, seat) {
    const mirage = place && MKH.auto.mirage(place.code);
    if (!mirage || !seat || seat.at !== place.uid) {
      return null;
    }
    return { cost: mirageCount(table, mirage), gone: mirageShown(table, mirage) >= mirage.codes.length };
  }

  function mirageFlip(table, place, seat, how = null) {
    const offer = mirageOffer(table, place, seat);
    if (!offer) {
      return;
    }
    const pool = standingSeats(table)
      .filter((other) => other.at === place.uid)
      .reduce((sum, other) => sum + other.clues, 0);
    if (offer.gone || pool < offer.cost) {
      log(
        table,
        '알림 — 「' +
          placeWord(place) +
          '」: ' +
          (offer.gone ? '신기루가 사라져 다시 뒤집을 수 없어요.' : '이 장소의 조사자들 단서가 ' + offer.cost + '개 모자라요.'),
      );
      return;
    }
    const had = new Map(seatList(table).map((other) => [other.id, other.clues]));
    if (askMist(table, place, seat, offer.cost, pool, how)) {
      return;
    }
    groupPay(table, place.uid, offer.cost + (how ? how.clues : 0));
    mistHurts(table, place, how);
    mirageToll(table, place, had);
    const card = MKH.data.card(place.code) || {};
    if (card.back_link) {
      table.backShow = { code: card.back_link, from: place.code, stamp: showStamp() };
    }
    log(table, seat.name + ': 「' + placeWord(place) + '」 신기루 — 단서 ' + offer.cost + '개를 모아 내고 뒤집었어요.');
    const effects = MKH.auto.mirageFlipEffects(place.code);
    if (effects.length && autoOn(table)) {
      runEffects(table, seat, placeItem(place), effects);
    } else {
      log(table, '알림 — 뒷면 글대로 해 주세요(신기루 장소는 다시 앞면으로).');
    }
  }

  /* 일 「판 일: <세팅 일>」 — 카드 효과 안에서 세팅 일을 한다(「여기」 = 이 카드의 장소). */
  function effectSceneStep(table, seat, item, effect) {
    if (effect.step.kind !== 'step') {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 「' + effect.text + '」은(는) 손으로 해 주세요.');
      return;
    }
    /* 12-20 「남은 것도 계속」: 적의 강제(어미 심해인 「이 장소에 출현」)면 그 적의 장소. */
    const place = hereOf(table, item) || placeOf(table, (seat || {}).at);
    const step = place ? hereStep(effect.step, place.code) : effect.step;
    if (stepApplies(table, step)) {
      SETUP_STEPS[step.op](table, step);
    }
  }

  /* 세팅 일 「장소 붙은 카드 버리기 <장소>」. */
  function stepShedPlaceAttach(table, step) {
    placesWith(table, step.codes).forEach((place) => {
      while ((place.attach || []).length) {
        moveAttached(table, place, 0, 'discard');
      }
    });
  }

  Object.assign(SETUP_STEPS, { shedPlaceAttach: stepShedPlaceAttach });

  /* ── 민간인(죽음과 혹서 — 12-20 같은 검토) ──
     장소 위의 자원 토큰 = 민간인(place.civilians). 구한 수 · 희생된 수는 탁자 수치 칸(구한 민간인 · 희생된 민간인 — 판 위 수치 칸에서 손으로도 고친다).
     장소 줄 「민간인 없으면 바꾸기」: 민간인이 다 떨어지면 따로 둔(더미의) 같은 이름 장소(버려진 판)로 바꾼다 — 토큰 · 조사자 · 적은 그대로. */
  const CIV_SAVED = '구한_민간인';
  const CIV_SLAIN = '희생된_민간인';

  function civCounter(table, name) {
    table.counters = table.counters || [];
    if (!table.counters.some((item) => item.name === name)) {
      table.counters.push({ name, value: 0 });
    }
    return table.counters.find((item) => item.name === name);
  }

  function civSlain(table) {
    return (table.counters || []).reduce((sum, item) => sum + (item.name === CIV_SLAIN ? item.value : 0), 0);
  }

  /* 세팅 「민간인 놓기 <수>」: 판의 장소마다(인원+1 등). */
  function stepCiviliansPlace(table, step) {
    const each = MKH.auto.count(step.count, Math.max(1, table.order.length));
    table.places.forEach((place) => (place.civilians = each));
    civCounter(table, CIV_SAVED);
    civCounter(table, CIV_SLAIN);
    autoLog(table, '장소마다 민간인 ' + each + '명을 놓았어요.');
  }

  /* 세팅 「민간인 희생 <수>」: 판의 모든 장소에서 고르게(많은 곳부터). */
  function stepCiviliansSlay(table, step) {
    let left = MKH.auto.count(step.count, Math.max(1, table.order.length));
    while (left > 0 && table.places.some((place) => place.civilians > 0)) {
      const most = table.places.filter((place) => place.civilians > 0).sort((a, b) => b.civilians - a.civilians)[0];
      civLose(table, most, CIV_SLAIN);
      left -= 1;
    }
    autoLog(table, '민간인이 고르게 희생됐어요(희생 ' + civSlain(table) + ').');
  }

  /* 장소의 민간인 하나를 구함 · 희생으로. 다 떨어지면 버려진 판으로. */
  function civLose(table, place, name) {
    place.civilians -= 1;
    civCounter(table, name).value += 1;
    if (!place.civilians && MKH.auto.civiliansSwap(place.code)) {
      civSwap(table, place);
    }
  }

  function civSwap(table, place) {
    const name = nameOf(place.code);
    const spare = (table.piles || [])
      .flatMap((pile) => pile.codes)
      .concat(table.aside)
      .find((code) => code !== place.code && nameOf(code) === name && !MKH.auto.civiliansSwap(code));
    if (!spare) {
      log(table, '알림 — 「' + name + '」에 민간인이 없어요. 버려진 판으로 손으로 바꿔 주세요.');
      return;
    }
    if (!takeFromPiles(table, spare)) {
      table.aside.splice(table.aside.indexOf(spare), 1);
    }
    table.aside.push(place.code);
    place.code = spare;
    autoLog(table, '「' + name + '」에 민간인이 남지 않아 버려진 판으로 바꿨어요.');
  }

  function effectCivRescue(table, seat) {
    const place = placeOf(table, seat.at);
    if (!place || !(place.civilians > 0)) {
      log(table, '알림 — ' + seat.name + ': 내 장소에 민간인이 없어요.');
      return;
    }
    const name = nameOf(place.code);
    civLose(table, place, CIV_SAVED);
    happen('민간인 구함', { seat: seat.id, place: place.uid });
    autoLog(table, seat.name + ': 「' + name + '」의 민간인 1명을 구했어요(구함 ' + civCounter(table, CIV_SAVED).value + ').');
  }

  /* 「민간인 희생 n」: 내 장소의 민간인. */
  function effectCivSlay(table, seat, item, effect) {
    const place = placeOf(table, (seat || {}).at);
    const count = Math.min(effect.count, (place && place.civilians) || 0);
    if (!count) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 내 장소에 민간인이 없어 희생되지 않았어요.');
      return;
    }
    const name = nameOf(place.code);
    Array.from({ length: count }).forEach(() => civLose(table, place, CIV_SLAIN));
    autoLog(table, '「' + name + '」의 민간인 ' + count + '명이 희생됐어요(희생 ' + civSlain(table) + ').');
    checkObjective(table);
  }

  /* 장소 창의 민간인 수 − +(손으로 — 구함 · 희생으로 세지 않음). */
  function setCivilians(place, by) {
    place.civilians = Math.max(0, (place.civilians || 0) + by);
  }

  Object.assign(SETUP_STEPS, { civiliansPlace: stepCiviliansPlace, civiliansSlay: stepCiviliansSlay });
  Object.assign(NEEDS, { needCivilians: (table, card, effect, seat) => ((placeOf(table, seat.at) || {}).civilians || 0) > 0 });
  Object.assign(NEED_WORDS, { needCivilians: '내 장소에 민간인이 있을 때만' });

  /* ── 공허(진홍색 열쇠 — 12-20 망령 「시나리오 기믹들도 다 되고 있는건지 검토하고」) ──
     「약점이 아닌 카드를 비플레이 상태로 따로 둔다, 공허로」: 탁자 `table.hollows` [{ uid, code, owner }](주인 = 그 카드의 조사자),
     효과로 게임에서 뺀 공허는 `table.hollowGone`(시나리오 끝의 추방이 함께 센다). 따로 둔 카드 칸 옆 「공허」 창에서 손으로도 옮긴다. */
  function addHollow(table, seat, code) {
    table.hollowOn = true;
    table.hollows = (table.hollows || []).concat({ uid: nextUid(table), code, owner: seat.id });
  }

  /* 모두가 주인인 공허(바깥세계를 가로질러 — 붉은 장갑을 낀 남자)의 주인 칸. */
  const HOLLOW_ALL = '모두';

  function ownedHollows(table, seat) {
    return (table.hollows || []).filter((one) => one.owner === seat.id || one.owner === HOLLOW_ALL);
  }

  function hollowWho(table, one) {
    return one.owner === HOLLOW_ALL ? '모두의 것' : (table.seats[one.owner] || {}).name || '?';
  }

  function stepHollowOn(table) {
    table.hollowOn = true;
  }

  /* 「덱 위 공허로( 이 적 치유)」: 덱 맨 위를 보고 약점이 아니면 공허로(인과를 벗어난 존재 · 공허 키메라 · 패러다임 말소자 · 석상의 광야 · 살얼음판). */
  function effectDeckTopHollow(table, seat, item, effect) {
    const code = seat.deck[0];
    if (!code) {
      log(table, '알림 — ' + seat.name + ': 덱이 비어 공허로 둘 카드가 없어요.');
      return;
    }
    if (isWeakness(code)) {
      autoLog(table, seat.name + ': 덱 맨 위 「' + nameOf(code) + '」은(는) 약점이라 그대로 둬요.');
      return;
    }
    seat.deck.shift();
    addHollow(table, seat, code);
    autoLog(table, seat.name + ': 덱 맨 위 「' + nameOf(code) + '」을(를) 공허로 따로 뒀어요(공허 ' + ownedHollows(table, seat).length + ').');
    const enemy = effect.heal && itemEnemy(table, item);
    const cost = Number((MKH.data.card(code) || {}).cost) || 0;
    if (enemy && cost && enemy.damage) {
      const healed = Math.min(cost, enemy.damage);
      enemy.damage -= healed;
      autoLog(table, '「' + nameOf(enemy.code) + '」의 피해를 ' + healed + ' 치유했어요(공허의 비용 ' + cost + ').');
    }
  }

  /* 「공허 돌려주기( 게임에서 빼기)( n)」: 따로 둔 공허를 골라 주인 손으로(앵커리지 · 하르디네스) — 고르는 것은 이 효과를 쓴 조사자. */
  function effectHollowReturn(table, seat, item, effect) {
    const count = Math.min(effect.count, (table.hollows || []).length);
    if (!count) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 따로 둔 공허가 없어요.');
      return;
    }
    pushDecide(table, seat, item, { pick: { from: 'hollows', gone: effect.gone }, left: count });
  }

  function hollowChoices(table) {
    return (table.hollows || []).map((one) => ({ text: nameOf(one.code) + ' — ' + hollowWho(table, one), ref: one.uid }));
  }

  /* 공허 하나를 꺼내 주인 손으로 · 게임 밖(hollowGone)으로. */
  function takeHollow(table, uid, gone, taker) {
    const one = (table.hollows || []).find((entry) => entry.uid === uid);
    if (!one) {
      return null;
    }
    table.hollows = table.hollows.filter((entry) => entry !== one);
    const owner = table.seats[one.owner] || taker;
    if (gone === '버림' && owner) {
      owner.discard.push(one.code);
    } else if (gone) {
      table.hollowGone = (table.hollowGone || []).concat(one);
    } else if (owner) {
      owner.hand.push(one.code);
    }
    return one;
  }

  function hollowTaken(table, seat, uid, gone) {
    const one = takeHollow(table, uid, gone, seat);
    if (one) {
      const went = gone === '버림' ? '버렸어요.' : gone ? '게임에서 뺐어요.' : hollowWho(table, one) + '의 손으로 돌려줬어요.';
      log(table, seat.name + ': 공허 「' + nameOf(one.code) + '」을(를) ' + went);
    }
    return Boolean(one);
  }

  /* 「올린 카드 모두 공허로」(춤추는 광기 석판): 판정을 끝낼 때 올린 약점 아닌 카드를 버리지 않고 공허로 — endTest 가 묻는다. */
  function effectCommittedToHollow(table) {
    if (table.test) {
      table.test.toHollow = true;
    }
  }

  function committedHollow(table, handIndex, code) {
    return Boolean(table.test && table.test.toHollow && !isWeakness(code));
  }

  /* 주요사건 「공허 한도: n(인원) 빼기 m(인원)」: 따로 둔 공허가 n 이상이면 대표 조사자가 m 장을 골라 게임에서 빼고 이 주요사건에 파멸 1(넘길 수 있음).
     고르기가 걸린 동안은 다시 걸지 않는다(checkObjective 마다 본다). */
  function hollowCapCheck(table) {
    const code = table.agenda && !table.agenda.done && (table.agenda.codes || [])[table.agenda.at];
    const cap = code && MKH.auto.hollowCap(code);
    const people = Math.max(1, table.order.length);
    if (!cap || !autoOn(table) || (table.hollows || []).length < cap.at * (cap.atEach ? people : 1)) {
      return;
    }
    if ((table.decides || []).some((entry) => entry.pick && entry.pick.cap)) {
      return;
    }
    const lead = table.seats[table.order[0]];
    const take = Math.min(cap.take * (cap.takeEach ? people : 1), table.hollows.length);
    pushDecide(table, lead, { code }, { pick: { from: 'hollows', gone: true, cap: true }, left: take });
    autoLog(
      table,
      '「' +
        nameOf(code) +
        '」 강제 — 공허가 ' +
        table.hollows.length +
        '장이라 ' +
        lead.name +
        '이(가) ' +
        take +
        '장을 골라 게임에서 빼요(판 위 띠 「고르기」).',
    );
    effectDoom(table, lead, { code }, { by: 1, advance: true });
  }

  /* 세팅 「공허 모두 게임에서 빼고 추방」(눈의 배신 · 절멸): 남은 공허를 모두 빼고, 이 시나리오에서 뺀 공허 가운데 조사자마다 경험치가 가장 높은 것을 추방(seat.exiled).
     경험치가 같은 것이 여럿이면 탁자가 고르지 않고 알린다. 기록지 「존재에서 지워짐」은 사람이. */
  function stepHollowExile(table) {
    table.hollowGone = (table.hollowGone || []).concat(table.hollows || []);
    table.hollows = [];
    seatList(table).forEach((seat) => {
      const mine = table.hollowGone.filter((one) => one.owner === seat.id);
      const xpOf = (one) => Number((MKH.data.card(one.code) || {}).xp) || 0;
      const top = mine.length ? Math.max(...mine.map(xpOf)) : -1;
      const tied = mine.filter((one) => xpOf(one) === top);
      if (!mine.length) {
        return;
      }
      if (new Set(tied.map((one) => nameOf(one.code))).size > 1) {
        log(
          table,
          '알림 — ' +
            seat.name +
            ': 경험치가 가장 높은(' +
            top +
            ') 공허가 여럿이에요(' +
            tied.map((one) => '「' + nameOf(one.code) + '」').join(' · ') +
            ') — 하나를 골라 추방해 주세요(옮기기 · 끝내기 창).',
        );
        return;
      }
      seat.exiled = (seat.exiled || []).concat(tied[0].code);
      autoLog(table, seat.name + ': 공허 「' + nameOf(tied[0].code) + '」(경험치 ' + top + ')을(를) 추방했어요.');
    });
    log(table, '알림 — 기록지에 「존재에서 지워짐:」과 추방된 고유 카드 이름을 적어 주세요.');
  }

  Object.assign(SETUP_STEPS, { hollowOn: stepHollowOn, hollowExile: stepHollowExile });

  /* 공허 창(손으로): 주인 손 · 주인 덱에 섞기 · 게임에서 빼기. */
  function hollowByHand(table, uid, how) {
    const one = (table.hollows || []).find((entry) => entry.uid === uid);
    const owner = one && (table.seats[one.owner] || leadOf(table));
    if (!one) {
      return;
    }
    if (how === 'deck' && owner && mixBarred(table, owner, [one.code])) {
      return;
    }
    if (how === 'deck' && owner) {
      table.hollows = table.hollows.filter((entry) => entry !== one);
      owner.deck = shuffle(owner.deck.concat(one.code));
      log(table, '공허 「' + nameOf(one.code) + '」을(를) ' + owner.name + '의 덱에 섞었어요.');
      return;
    }
    hollowTaken(table, owner || { name: '?' }, uid, how === 'gone');
  }

  /* 손 카드 · 플레이 영역 카드 창의 「공허로 따로 두기」(손으로 — 카드 글대로 고른 것). */
  function hollowFromSeat(table, seatId, where, ref) {
    const seat = table.seats[seatId];
    if (!seat) {
      return;
    }
    let code = '';
    if (where === 'hand') {
      code = seat.hand.includes(ref) ? pickFromHand(table, seat, ref) : '';
    } else {
      const item = seat.play.find((one) => one.uid === ref);
      if (item) {
        seat.play = seat.play.filter((one) => one !== item);
        shedAttached(table, item);
        code = item.code;
      }
    }
    if (code) {
      addHollow(table, seat, code);
      log(table, seat.name + ': 「' + nameOf(code) + '」을(를) 공허로 따로 뒀어요(공허 ' + ownedHollows(table, seat).length + ').');
    }
  }

  /* 패러다임 말소자 「그 뒤 당신이 소유한 따로 둔 공허가 3장 이상이면」. */
  Object.assign(FORCED_IF, { '내 공허 이상': (table, item, seat, count) => Boolean(seat) && ownedHollows(table, seat).length >= Number(count) });

  /* 12-20 12:09 망령 「열쇠 같은 카드 앞면 뒷면 뒤집을 수 있어?」: 양면 카드(진홍색 열쇠의 안정 · 불안정 면 09519a ↔ 09519b, 행운의 원천 88045 ↔ 88045b …)를 손으로 뒤집는다.
     다른 면이 제 번호를 가진 카드만(back_link, 또는 그 면을 back_link 로 가리키는 카드) — 그림만 있는 뒷면은 「뒷면 크게 보기」로 본다. 변환(Shift)의 글은 사람이 한다. */
  let faceOwners = null;

  function otherFace(code) {
    const card = MKH.data.card(code);
    if (!card) {
      return '';
    }
    if (card.back_link && MKH.data.card(card.back_link)) {
      return card.back_link;
    }
    if (!faceOwners) {
      faceOwners = new Map();
      (MKH.data.state.byCode || new Map()).forEach((one) => one.back_link && faceOwners.set(one.back_link, one.code));
    }
    return faceOwners.get(code) || '';
  }

  /* 두 면 이름이 같으면(열쇠) 앞면 · 뒷면으로 적는다 — 뒷면 = 다른 카드의 back_link 가 가리키는 면. */
  function flipLog(table, from, to, where) {
    /* 12-20 데이곤(07292a 에는 back_link 가 없다): 번호 끝 글자가 a/b 면 그것으로, 아니면 back_link 로. */
    const tail = /([ab])$/.exec(to);
    const side = tail ? (tail[1] === 'b' ? '뒷면' : '앞면') : MKH.data.card(from).back_link === to ? '뒷면' : '앞면';
    const words = nameOf(from) === nameOf(to) ? '을(를) ' + side + '으로' : '을(를) 다른 면 「' + nameOf(to) + '」(으)로';
    log(table, where + '「' + nameOf(from) + '」' + words + ' 뒤집었어요.');
  }

  /* 플레이 · 위협 영역의 카드. */
  function flipZoneItem(table, seat, zone, uid) {
    const item = zoneItem(seat, zone, uid);
    const to = item && otherFace(item.code);
    if (to) {
      flipLog(table, item.code, to, seat.name + ': ');
      item.code = to;
    }
  }

  /* 장소에 붙은 카드(place.attach — 칸이 번호 그대로인 옛 꼴도). */
  function flipPlaceAttached(table, placeUid, index) {
    const place = placeOf(table, placeUid);
    const item = place && (place.attach || [])[index];
    const code = item && (item.code || item);
    const to = code && otherFace(code);
    if (item && item.veiled) {
      unveilAt(table, placeUid, index);
      return;
    }
    if (!to) {
      return;
    }
    flipLog(table, code, to, '「' + placeWord(place) + '」에 붙은 ');
    if (typeof item === 'string') {
      place.attach[index] = to;
    } else {
      item.code = to;
    }
  }

  /* 적 · 자산에 붙은 카드(적이 쥔 열쇠). */
  function flipCardAttached(table, target, index) {
    const host = cardHost(table, target);
    const attached = host && (host.attached || [])[index];
    const to = attached && otherFace(attached.code);
    if (to) {
      flipLog(table, attached.code, to, '「' + nameOf(host.code) + '」에 붙은 ');
      attached.code = to;
    }
  }

  /* 12-20 망령 「계속 해」(적 강제): 「이 적을 회피한 뒤 · 회피당한 뒤」(루스 터너 승점 · 밤의 기수 버리기) — 판정 회피 · 판정 없는 회피 모두. */
  function evadedForced(table, seat, enemy) {
    if (autoOn(table) && seat && table.enemies.includes(enemy)) {
      runForced(table, seat, { code: enemy.code, uid: enemy.uid }, '회피당하면');
      offerEvadeHurt(table, seat, enemy);
    }
    if (seat && enemy) {
      happen('적 회피', { seat: seat.id, place: seat.at, enemy: enemy.uid, foe: enemy.code });
    }
  }

  /* 12-20 망령 「남은 것도 계속」(적 강제): 「이 공격은 피해 · 공포 +n」 — 「강제 공격할 때」가 적어 두면 enemyHits 가 이 공격에 더하고 지운다. */
  function effectAttackExtra(table, seat, item, effect) {
    const extra = (table.attackExtra = table.attackExtra || {});
    extra[effect.take] = (extra[effect.take] || 0) + effect.count;
    autoLog(table, '「' + nameOf(item.code) + '」 — 이 공격은 ' + (effect.take === 'damage' ? '피해' : '공포') + ' +' + effect.count + '.');
  }

  /* 「무리 +n 특성|이름 X」: 판의 무리 적(밑에 무리 카드를 둔 숙주) 가운데 그 특성 · 그 카드마다 무리 카드를 더한다(고대의 주그 · 렝 거미). */
  function effectSwarmMore(table, seat, item, effect) {
    const hosts = table.enemies.filter(
      (enemy) => Array.isArray(enemy.swarm) && (effect.byName ? enemy.code === effect.who : hasTraitCode(enemy.code, effect.who.replace(/_/g, ' '))),
    );
    hosts.forEach((enemy) => addSwarmCards(table, enemy, effect.count));
    if (!hosts.length) {
      autoLog(table, '「' + nameOf(item.code) + '」 — 무리 카드를 더할 적이 판에 없어요. 그때의 일은 카드 글대로 해 주세요.');
    }
  }

  /* 「이 적 파멸 장소로」: 쓰러진 이 적에 있던 파멸(defeatEnemy 가 item.doom 으로 넘긴다)을 그 장소에. */
  function effectDoomToPlace(table, seat, item) {
    const place = hereOf(table, item);
    const doom = item.doom || 0;
    if (place && doom) {
      place.doom = (place.doom || 0) + doom;
      autoLog(table, '「' + nameOf(item.code) + '」 — 파멸 ' + doom + '개를 「' + placeWord(place) + '」에 옮겼어요.');
    }
  }

  /* 「특성 적 모두 피해 -n X( 이 적 빼고)」: 판의 그 특성 적을 모두 치유. */
  function effectHealTrait(table, seat, item, effect) {
    table.enemies
      .filter((enemy) => enemy.damage && hasTraitCode(enemy.code, effect.trait.replace(/_/g, ' ')) && !(effect.notSelf && enemy.uid === item.uid))
      .forEach((enemy) => {
        enemy.damage = Math.max(0, enemy.damage - effect.count);
        autoLog(table, '「' + nameOf(enemy.code) + '」 — 피해 ' + effect.count + ' 치유(남은 피해 ' + enemy.damage + ').');
      });
  }

  /* 카드 줄 「받는 피해 최대 n( 공격만)」(털갈이하는 혼종 조류 · 혼종 말 · 혼종 가재 낮): 한 번에 받는 피해를 줄인다. attack = 판정 공격인지. */
  function cappedDamage(table, enemy, given, attack) {
    if (given > 0 && (decoyShields(table, enemy) || hurtElsewhere(table, enemy, given))) {
      return 0;
    }
    const eased = given > 0 && attack && autoOn(table) ? alwaysSum(table, alwaysForFoe(table, enemy, null), 'taken') : 0;
    const dealt = Math.max(0, given + eased) + (given > 0 ? enemy.nextHurt || 0 : 0);
    const amount = dreamerShield(table, enemy, dealt, attack);
    if (given > 0) {
      delete enemy.nextHurt;
    }
    const cap = autoOn(table) && MKH.auto.damageCap(enemy.code);
    if (!cap || (cap.attackOnly && !attack) || amount <= cap.most || capLifted(table, enemy)) {
      return amount;
    }
    autoLog(table, '「' + nameOf(enemy.code) + '」 — 받는 피해 ' + amount + ' → ' + cap.most + '(카드 효과).');
    return cap.most;
  }

  /* 12-20 15:56 망령 「없으면 진행이 불가하거나 심각하게 불편한 것들 … 수동 조작이 불가한 것들」: 판의 적 · 장소를 다른 면(제 번호가 있는 면)으로 뒤집기 —
     데이곤 · 하이드라 · 크툴루 · 낮/밤 혼종 · 기생충 / 혼령 면 장소(죄의 대가) · 크느 얀의 아가리 · 진창 소택지 …. 피해 · 파멸 · 단서 · 교전 · 붙은 카드는 그대로 두고, 뒤집힐 때의 글은 사람이 한다. */
  function flipFaceOf(code, type) {
    const to = otherFace(code);
    return to && (MKH.data.card(to) || {}).type_code === type ? to : '';
  }

  function flipEnemy(table, uid) {
    const enemy = table.enemies.find((item) => item.uid === uid);
    const to = enemy && flipFaceOf(enemy.code, 'enemy');
    if (to) {
      flipLog(table, enemy.code, to, '판의 적 ');
      enemy.code = to;
    }
  }

  function flipPlace(table, uid) {
    const place = placeOf(table, uid);
    const to = place && flipFaceOf(place.code, 'location');
    if (to) {
      flipLog(table, place.code, to, '장소 ');
      place.code = to;
      place.revealed = true;
    }
  }

  /* 12-20 15:56 망령 「수동 조작이 불가한 것들」: 두 장소 사이의 방벽(깊은 곳으로 · 기나긴 밤 …). 양쪽 장소의 place.barriers[상대 uid] 에 같은 수를 둔다.
     판의 길 위에 수를 그리고(js/locmap.js linesSvg), 이동 행동으로는 건너지 못한다(moveSeat — 「행동 없이 이동」은 손으로 넘을 때). 놓고 치우는 것은 사람이. */
  function barrierBetween(table, fromUid, toUid) {
    const place = placeOf(table, fromUid);
    return ((place && place.barriers) || {})[toUid] || 0;
  }

  function setBarrier(table, fromUid, toUid, by) {
    const ends = [placeOf(table, fromUid), placeOf(table, toUid)];
    if (!ends[0] || !ends[1]) {
      return;
    }
    const count = Math.max(0, barrierBetween(table, fromUid, toUid) + by);
    ends.forEach((place, index) => {
      const other = ends[1 - index].uid;
      place.barriers = Object.assign({}, place.barriers);
      if (count) {
        place.barriers[other] = count;
      } else {
        delete place.barriers[other];
      }
    });
    log(table, '「' + nameOf(ends[0].code) + '」 ↔ 「' + nameOf(ends[1].code) + '」 사이 방벽 ' + count + '개.');
  }

  /* 방벽을 놓을 수 있는 상대: 이어진 장소 + 이미 방벽이 있는 장소. */
  function barrierSides(table, place) {
    const linked = neighbors(table, place).map((other) => other.uid);
    const held = Object.keys(place.barriers || {});
    return table.places.filter((other) => other !== place && (linked.includes(other.uid) || held.includes(other.uid)));
  }

  /* 12-20 16:24 망령 「계 속 계 속 해」(손 조작 빈 곳): 추격 영역 — 잊힌 시대 요스의 심연 · 헴록 베일 뒤틀린 숲의 판 밖 적 자리(약 20장이 「추격 중인 적 가운데
     회피가 가장 높은 적을 찾아 출현」 · 「판의 적을 모두 추격 영역으로」). 탁자 table.pursuit [적 그대로 — 피해 · 파멸은 남기고 교전 · 소진만 푼다].
     붙은 카드 · 무리는 판을 떠날 때처럼 버린다. 같은 수치가 여럿이면 탁자가 고르지 않고 알린다(추격 영역 창에서 고른다). */
  const PURSUIT_STATS = { 회피: 'evade', 전투: 'fight', 체력: 'health' };

  function toPursuit(table, uid) {
    const enemy = table.enemies.find((item) => item.uid === uid);
    if (!enemy) {
      return false;
    }
    shedAttached(table, enemy);
    shedSwarm(table, enemy);
    table.enemies = table.enemies.filter((item) => item !== enemy);
    table.pursuit = (table.pursuit || []).concat([Object.assign({}, enemy, { at: '', engaged: '', exhausted: false })]);
    table.pursuitOn = true;
    clingBack(table);
    moveLog(table, '「' + nameOf(enemy.code) + '」을(를) 추격 영역으로 옮겼어요.', enemy.code);
    return true;
  }

  /* 판 밖의 카드(따로 둔 카드 · 조우 덱 · 버린 더미 · 승점)를 추격 영역에 새 적으로 — 옮기기 갈 곳 「추격 영역」과 세팅 일. */
  function codeToPursuit(table, code) {
    table.pursuit = (table.pursuit || []).concat([{ uid: nextUid(table), code, damage: 0, exhausted: false, at: '', engaged: '' }]);
    table.pursuitOn = true;
    return '추격 영역';
  }

  /* 추격 영역의 적을 그 장소에 출현 — seatId 가 있고 그 조사자가 거기 있으면 그 조사자와 교전, 아니면 규칙대로(engageIfAlone). */
  function fromPursuit(table, uid, placeUid, seatId = '') {
    const enemy = (table.pursuit || []).find((item) => item.uid === uid);
    const place = placeOf(table, placeUid);
    if (!enemy || !place) {
      return false;
    }
    const seat = table.seats[seatId];
    table.pursuit = table.pursuit.filter((item) => item !== enemy);
    enemy.at = place.uid;
    enemy.engaged = seat && seat.at === place.uid ? seat.id : '';
    table.enemies.push(enemy);
    log(
      table,
      '추격 영역의 「' +
        nameOf(enemy.code) +
        '」이(가) 「' +
        placeWord(place) +
        '」에 출현했어요' +
        (enemy.engaged ? ' — ' + seat.name + '와(과) 교전.' : '.'),
    );
    if (!enemy.engaged) {
      engageIfAlone(table, enemy, null);
    }
    return true;
  }

  /* 「추격 중인 적 가운데 회피가 가장 높은 적」: 그 수치가 가장 높은(낮은) 적들 — 여럿이면 부른 쪽이 고르게 한다. */
  function pursuitPick(table, stat, dir) {
    const field = PURSUIT_STATS[stat];
    const value = (enemy) => foePrinted(table, enemy, field);
    const list = table.pursuit || [];
    if (!list.length) {
      log(table, '알림 — 추격 영역에 적이 없어요.');
      return [];
    }
    const best = (dir === '최저' ? Math.min : Math.max)(...list.map(value));
    return list.filter((enemy) => value(enemy) === best);
  }

  /* 세팅 일 「추격 영역으로 판의 적 모두( 교전 안 한)( 특성 장소 <영어>)」(요스의 심연 다음 깊이 · 버티는 어디 있지?) · 「추격 영역으로 <카드>」(판 · 판 밖 어디서든). */
  function stepPursuitAll(table, step) {
    /* 12-20 헴록 베일 깊어지는 어둠 「어둠(Dark) 장소의, 교전하지 않은 적」: 특성 장소 X. */
    table.enemies
      .filter((enemy) => !step.unengaged || !enemy.engaged)
      .filter((enemy) => !step.trait || hasTrait(placeOf(table, enemy.at) || { code: '' }, step.trait))
      .map((enemy) => enemy.uid)
      .forEach((uid) => toPursuit(table, uid));
    table.pursuitOn = true;
  }

  function stepPursuitCard(table, step) {
    const enemy = table.enemies.find((item) => sameCard(item.code, step.code));
    if (enemy) {
      toPursuit(table, enemy.uid);
      return;
    }
    const zone = [table.aside, table.enc.deck, table.enc.discard, table.victory].find((cards) => cards.some((code) => sameCard(code, step.code)));
    if (!zone) {
      log(table, '알림 — 「' + nameOf(step.code) + '」을(를) 찾지 못했어요. 추격 영역에는 손으로 놓아 주세요(옮기기 → 추격 영역).');
      return;
    }
    const code = zone.find((one) => sameCard(one, step.code));
    zone.splice(zone.indexOf(code), 1);
    codeToPursuit(table, code);
    log(table, '「' + nameOf(code) + '」을(를) 추격 영역에 놓았어요.');
  }

  /* 세팅 일 「추격에서 출현 <회피|전투|체력> <최고|최저> @ <장소|대표|여기>」 — 「여기」는 공개한 장소 · 넘긴 카드(hereStep). */
  function stepPursuitSpawn(table, step) {
    const place = boardPlaceOf(table, step.places);
    if (!place) {
      log(table, '알림 — 추격 영역의 적이 나올 장소가 판에 없어요. 손으로 해 주세요.');
      return;
    }
    const top = pursuitPick(table, step.stat, step.dir);
    if (top.length) {
      const lead = table.seats[table.order[0]];
      askPursuit(table, lead, { code: top[0].code }, top, place.uid, step.places.includes('대표') ? lead.id : '');
    }
  }

  /* 카드 일 「추격에서 출현 <회피|전투|체력> <최고|최저>( 교전)( 없으면 조우 카드 뽑기)」 — 내 장소에(교전이면 나와). 판 밖이면 알림.
     곰 굴(10620) 「If you cannot, draw the top card of the encounter deck」: 추격 영역이 비었을 때만 뽑는다(같은 수치가 여럿이면 고른다). */
  function effectPursuitSpawn(table, seat, item, effect) {
    if (effect.orDraw && !(table.pursuit || []).length) {
      log(table, '추격 영역에 적이 없어 ' + seat.name + '이(가) 조우 카드를 뽑아요.');
      effectDrawEncounter(table, seat, item, { count: 1 });
      return;
    }
    const place = placeOf(table, seat.at);
    if (!place) {
      log(table, '알림 — ' + seat.name + '이(가) 판에 없어 추격 영역의 적을 놓지 못했어요.');
      return;
    }
    const top = pursuitPick(table, effect.stat, effect.dir);
    if (top.length) {
      askPursuit(table, seat, item, top, place.uid, effect.engage ? seat.id : '');
    }
  }

  /* 「이 깊이 단계에서 조사자들이 시작한 장소」(요스의 심연 주요사건 뒷면): table.pursuitStart — 세팅 일 「추격 출발 장소 @ <장소|대표|처음>」(처음 = 판의 첫 장소)
     · 장소 창 「이 깊이의 출발 장소로」. 자리 칸의 「출발」은 boardPlaceOf 가 읽는다. */
  function stepPursuitStart(table, step) {
    const place = step.places.includes('처음') ? table.places[0] : boardPlaceOf(table, step.places);
    if (place) {
      table.pursuitStart = place.uid;
      log(table, '「' + placeWord(place) + '」을(를) 이 깊이의 출발 장소로 적어 뒀어요.');
    }
  }

  function setPursuitStart(table, placeUid) {
    stepPursuitStart(table, { places: [(placeOf(table, placeUid) || {}).code || ''] });
  }

  Object.assign(SETUP_STEPS, {
    pursuitStart: stepPursuitStart,
    pursuitOn: (table) => {
      table.pursuitOn = true;
    },
    pursuitAll: stepPursuitAll,
    pursuitCard: stepPursuitCard,
    pursuitSpawn: stepPursuitSpawn,
  });
