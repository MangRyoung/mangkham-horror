  /* ── 조각 079999_zztally.js — 장소에 놓인 혼돈 토큰 겨루기(나쁜 피) · 손의 니알라토텝 하나 · 그림자 속 적의 공격 · 탐사에 성공하면 ── */
  /* 12-23 09:35 망령 「뒷면과 토큰 몇 장이 남았어요. 마저 하다」. 장소의 토큰은 place.sealed(봉인과 한 벌 — 장소 칩 · 혼돈 주머니 창에서 보고 푼다). */
  function foeTallySpot(table, codes) {
    const enemy = table.enemies.find((one) => codes.includes(one.code));
    const place = enemy && placeOf(table, enemy.at);
    return place && place.marks > 0 ? place : null;
  }

  function effectTokenToFoePlace(table, seat, item, effect) {
    const place = foeTallySpot(table, effect.codes);
    if (!place) {
      return;
    }
    if (effect.drawn) {
      wishSeal(table, 'place:' + place.uid, ['tablet'], 1);
      return;
    }
    const [token] = shuffle(table.bag.slice());
    if (token) {
      sealAt(table, 'place:' + place.uid, token);
    }
  }

  /* 장소의 토큰 합: 부호는 무시하고 자동 실패 · 고대 표식은 6으로. */
  function tallyWorth(table, token) {
    return ['auto_fail', 'elder_sign'].includes(token) ? 6 : Math.abs(tokenValue(table, token).value || 0);
  }

  /* 구문 「표시 토큰 합: 6 <적> <수치>」 — 표시가 없어진 장소의 토큰은 주머니로, 합이 차면 그 표시를 그 적이 가져간다. 조작이 끝날 때마다 본다. */
  function sweepTally(table) {
    const rule = MKH.auto.markTally(table.ref);
    if (!rule || !autoOn(table) || table.test) {
      return;
    }
    table.places
      .filter((place) => (place.sealed || []).length)
      .forEach((place) => {
        const sum = place.sealed.reduce((all, token) => all + tallyWorth(table, token), 0);
        const taken = place.marks > 0 && sum >= rule.limit;
        if (place.marks > 0 && !taken) {
          return;
        }
        freeSeals(table, place);
        if (taken) {
          place.marks -= 1;
          stepCounterBy(table, { name: rule.counter, by: 1 });
          autoLog(
            table,
            '「' + placeWord(place) + '」의 토큰 합이 ' + sum + ' — 「' + nameOf(rule.code) + '」이(가) ' + markWord(table) + ' 하나를 가져갔어요.',
          );
        } else {
          autoLog(table, '「' + placeWord(place) + '」의 토큰을 주머니로 돌려놓았어요.');
        }
      });
  }

  function effectHandStrikeOne(table, seat, item, effect) {
    const kinds = Array.from(new Set(seat.hand.filter((code) => effect.codes.includes(code))));
    askOne(
      table,
      seat,
      item,
      kinds.map((code) => ({ text: nameOf(code), tile: { card: code }, effects: [{ op: 'handStrikeThis', code }] })),
      '손에 숨긴 적이 없어요.',
    );
  }

  function effectHandStrikeThis(table, seat, item, effect) {
    const at = seat.hand.indexOf(effect.code);
    if (at < 0) {
      return;
    }
    enemyHits(table, { uid: '', code: effect.code, damage: 0, at: seat.at, engaged: seat.id }, seat);
    if (mixBarred(table, null, [effect.code])) {
      return;
    }
    seat.hand.splice(at, 1);
    table.enc.deck = shuffle(table.enc.deck.concat(effect.code));
    log(table, seat.name + ': 손에 숨긴 「' + nameOf(effect.code) + '」이(가) 공격하고 조우 덱에 섞였어요.');
  }

  /* 그림자 속 적까지 센 가장 가까운 적 — 그림자 속 적은 제 은폐 카드가 있는 장소를 자리로 본다(어느 카드인지는 말하지 않는다). */
  function effectNearStrikeShade(table, seat, item, effect) {
    const here = placeOf(table, seat.at);
    const far = here ? distancesFrom(table, [here]) : new Map();
    const reach = (uid) => (far.has(uid) ? far.get(uid) : Infinity);
    const spotOf = (enemy) => {
      const mini = enemy.shadow && (table.minis || []).find((one) => one.uid === enemy.uid);
      return mini ? mini.at : enemy.at;
    };
    const foes = table.enemies.filter((enemy) => hasTraitCode(enemy.code, effect.trait));
    const least = Math.min(...foes.map((enemy) => reach(spotOf(enemy))));
    askOne(
      table,
      seat,
      item,
      foes
        .filter((enemy) => reach(spotOf(enemy)) === least)
        .map((enemy) => ({
          text: nameOf(enemy.code) + (enemy.shadow ? ' (그림자 속)' : ''),
          tile: { enemy: enemy.uid },
          effects: [{ op: 'foeUidStrike', uid: enemy.uid }],
        })),
      '공격할 적이 없어요.',
    );
  }

  /* 세팅 일 「탐사 성공마다 조우 덱 위 카드 섞기」(돌아온 고대 문명의 심장부) 뒤로, 탐사로 장소를 찾을 때마다. */
  function feedExplore(table) {
    const pile = (table.piles || []).find((one) => /탐사/.test(one.name));
    if (!table.exploreFeeds || !pile || !table.enc.deck.length) {
      return;
    }
    pile.codes = shuffle(pile.codes.concat(table.enc.deck.shift()));
    autoLog(table, '탐사에 성공해서 조우 덱 맨 위 카드 1장을 탐사 덱에 섞었어요.');
  }

  Object.assign(SETUP_STEPS, { exploreFeeds: (table) => (table.exploreFeeds = true) });
  Object.assign(CARD_EFFECTS, {
    tokenToFoePlace: effectTokenToFoePlace,
    handStrikeOne: effectHandStrikeOne,
    handStrikeThis: effectHandStrikeThis,
    nearStrikeShade: effectNearStrikeShade,
    foeUidStrike: (table, seat, item, effect) => {
      const enemy = table.enemies.find((one) => one.uid === effect.uid);
      if (enemy) {
        enemyHits(table, enemy, seat);
      }
    },
  });
  Object.assign(IF_CHECKS, {
    seatCodeDown: (table, seat, cond) => seatList(table).some((one) => cond.codes.includes(one.code) && one.defeated && one.defeated !== 'resign'),
    seatCodeHere: (table, seat, cond) => standingSeats(table).some((one) => one.at === seat.at && cond.codes.includes(one.code)),
  });
