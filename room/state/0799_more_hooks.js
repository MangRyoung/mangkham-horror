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
    }
  }

  /* 판정 차이(성공이면 +, 실패면 − 모자란 수): endTest 가 조사 성공 뒤 · 조사 실패 강제 동안 table.lastMargin 에 적어 둔다. */
  function marginNow(table) {
    return typeof table.lastMargin === 'number' ? table.lastMargin : null;
  }

  Object.assign(FORCED_IF, {
    토큰: (table, item, seat, tokens) => Boolean(table.lastToken) && tokens.split('|').includes(table.lastToken),
    '조사 중': (table) => Boolean(table.test) && table.test.kind === 'investigate',
    '회피 중': (table) => Boolean(table.test) && table.test.kind === 'evade',
    '전투 또는 회피 중': (table) => Boolean(table.test) && ['fight', 'evade'].includes(table.test.kind),
    '판정 차이 이상': (table, item, seat, least) => marginNow(table) !== null && marginNow(table) >= Number(least),
    '판정 차이 이하': (table, item, seat, most) => marginNow(table) !== null && marginNow(table) >= 0 && marginNow(table) <= Number(most),
    '실패 차이 이상': (table, item, seat, least) => marginNow(table) !== null && marginNow(table) < 0 && -marginNow(table) >= Number(least),
    '내 열쇠 없음': (table, item, seat) => Boolean(seat) && !(seat.keys || []).length,
    '내 장소 범람': (table, item, seat) => Boolean(seat) && ((placeOf(table, seat.at) || {}).flood || 0) > 0,
  });

  /* 「무시: <까닭>」 — 보급품(밧줄 · 분필 · 지도 …)이 있어 효과를 받지 않는 선택지. 탁자는 까닭만 적는다. */
  function effectIgnoreNote(table, seat, item, effect) {
    log(table, (seat ? seat.name + ': ' : '') + '「' + nameOf(item.code) + '」 효과를 받지 않아요(' + effect.why + ').');
  }

  /* 「손 n장만 남기기」 — 손이 n장이 될 때까지 골라 버린다(판 위 띠의 고르기). */
  function effectHandKeep(table, seat, item, effect) {
    const over = seat ? seat.hand.length - effect.keep : 0;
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
  function effectTopEnemyDraw(table, seat) {
    const top = table.enc.deck.shift();
    if (!top) {
      return;
    }
    if ((MKH.data.card(top) || {}).type_code === 'enemy' && seat) {
      autoLog(table, seat.name + ': 조우 덱 맨 위 「' + nameOf(top) + '」 — 적이라 뽑아요.');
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
