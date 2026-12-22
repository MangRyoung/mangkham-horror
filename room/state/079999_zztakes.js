  /* ── 조각 079999_zztakes.js — 필름 파탈: 소품 셋 가운데 남긴 하나의 영화로 넘어가기 ── */
  /* 12-23 03:34 망령 「시나리오 특수 기믹 있는거 그 외 있으면 정비 해두고」: 1막 뒷면에서 남은 소품이 어느 영화인지를 정하고,
     그 영화의 촬영장 · 조우 세트 · 필름 덱을 「이 장이 되면: …」 줄(threadBegins)이 한꺼번에 깐다. */
  function stepUnderToVictory(table, step) {
    placesWith(table, step.codes).forEach((place) => {
      const [kept, ...rest] = shuffle((place.under || []).splice(0));
      if (!kept) {
        return;
      }
      table.aside.push(kept);
      table.victory.push(...rest);
      const others = rest.length ? ' 나머지 ' + rest.length + '장은 승점 더미로.' : '';
      autoLog(table, '「' + placeWord(place) + '」 밑의 카드 가운데 무작위로 「' + nameOf(kept) + '」을(를) 따로 두었어요.' + others);
    });
  }

  /* 주요사건 · 목적 옆(또는 거기 붙어) 있던 카드를 위의 토큰째 따로 둔다 — 이어서 누가 조종할지 고른다(헬리오스 망원경의 파편). */
  function liftBeside(table, code) {
    const lists = [table.agendaSide || [], ...threadDecks(table).map((name) => table[name].attached || [])];
    const list = lists.find((cards) => cards.some((one) => one.code === code));
    if (!list) {
      return;
    }
    const [card] = list.splice(
      list.findIndex((one) => one.code === code),
      1,
    );
    table.aside.push(code);
    const kept = Object.fromEntries(['tokens', 'res', 'damage', 'horror', 'doom'].filter((key) => card[key]).map((key) => [key, card[key]]));
    if (Object.keys(kept).length) {
      table.asideTokens = Object.assign({}, table.asideTokens, { [code]: kept });
    }
  }

  function stepFromVictory(table, step) {
    const back = step.codes.filter((code) => table.victory.includes(code));
    back.forEach((code) => table.victory.splice(table.victory.indexOf(code), 1));
    table.aside.push(...back);
  }

  function stepFoeFace(table, step) {
    table.enemies.filter((enemy) => flipFaceOf(enemy.code, 'enemy') === step.code).forEach((enemy) => flipEnemy(table, enemy.uid));
  }

  /* 백작 부인의 성: 장소를 공개하다 실패하면 준비된 채 그 장소로, 피의 옥좌를 공개하면 어디에 있든 그리로. */
  function effectFoeToMe(table, seat, item, effect) {
    const here = seat && placeOf(table, seat.at);
    if (!here) {
      return;
    }
    const found = () => table.enemies.find((enemy) => effect.codes.includes(enemy.code));
    if (!found()) {
      spawnFoeAt(table, effect.codes[0], here);
    } else if (found().at !== here.uid) {
      moveEnemyTo(table, found(), here.uid);
    }
    const enemy = found();
    if (enemy) {
      Object.assign(enemy, effect.ready ? { exhausted: false } : {}, effect.heal ? { damage: 0 } : {});
    }
  }

  /* 잊혀진 섬: 유적의 봉인을 알로사우루스에게 — 넷이 모이면 봉인을 치우고 뒤집는다. */
  function effectSealAcross(table, seat, item, effect) {
    const place = table.places.find((one) => one.code === effect.place);
    const enemy = table.enemies.find((one) => one.code === effect.foe);
    if (!place || !place.marks || !enemy) {
      log(table, '알림 — 옮길 봉인이나 받을 「' + nameOf(effect.foe) + '」이(가) 판에 없어요.');
      return;
    }
    place.marks -= 1;
    enemy.res = (enemy.res || 0) + 1;
    autoLog(table, '봉인 하나를 「' + nameOf(enemy.code) + '」에게 옮겼어요(' + enemy.res + '/' + effect.count + ').');
    if (enemy.res >= effect.count) {
      enemy.res = 0;
      flipEnemy(table, enemy.uid);
    }
  }

  function effectTopFoeCrowd(table, seat, item, effect) {
    const heads = (place) => standingSeats(table).filter((one) => one.at === place.uid).length;
    const most = Math.max(0, ...table.places.map(heads));
    const crowded = table.places.filter((place) => most && heads(place) === most);
    const foes = Array.from(new Set(table.enc.deck.slice(0, effect.count))).filter((code) => isFoeCode(code, ''));
    const options = foes.flatMap((code) =>
      crowded.map((place) => ({
        text: nameOf(code) + (crowded.length > 1 ? ' (「' + placeWord(place) + '」에)' : ''),
        tile: { card: code },
        effects: [{ op: 'deckFoeAt', code, place: place.uid }],
      })),
    );
    askOne(table, seat, item, options, '조우 덱 맨 위 ' + effect.count + '장에 적이 없어요 — 조우 덱을 섞었어요.');
    if (!options.length) {
      table.enc.deck = shuffle(table.enc.deck);
    }
  }

  function effectDeckFoeAt(table, seat, item, effect) {
    if (takeFromDeck(table, effect.code)) {
      standFoe(table, effect.code, effect.place);
    }
    table.enc.deck = shuffle(table.enc.deck);
  }

  /* 티타운 의식터: 손이나 플레이 영역의 이야기가 아닌 자산을 두 장까지 통로 밑에 — 한 장씩 고르고 그만둘 수 있다. */
  function effectOfferAssets(table, seat, item, effect) {
    const offers = (code) => (MKH.data.card(code) || {}).type_code === 'asset' && !isStoryAsset(code);
    const next = effect.left > 1 ? [Object.assign({}, effect, { left: effect.left - 1 })] : [];
    const option = (code, from, ref) => ({
      text: nameOf(code) + ' (' + from + ')',
      tile: { card: code, owner: seat.id },
      effects: [{ op: 'offerOne', from, ref, place: effect.place }].concat(next),
    });
    const options = Array.from(new Set(seat.hand))
      .filter(offers)
      .map((code) => option(code, '손', code))
      .concat(seat.play.filter((one) => offers(one.code) && !isPermanent(one.code)).map((one) => option(one.code, '판', one.uid)));
    if (options.length) {
      askOne(table, seat, item, options.concat({ text: '그만 바치기', effects: [] }), '');
    }
  }

  function effectOfferOne(table, seat, item, effect) {
    const place = table.places.find((one) => one.code === effect.place);
    if (!place) {
      log(table, '알림 — 「' + nameOf(effect.place) + '」이(가) 판에 없어요.');
      return;
    }
    const fromHand = effect.from === '손' && takeFromHand(seat, { fromHand: true, code: effect.ref });
    const lifted = effect.from === '판' && liftZoneItem(table, seat, 'play', effect.ref);
    const code = fromHand ? effect.ref : (lifted || {}).code;
    if (!code) {
      return;
    }
    if (lifted) {
      shedAttached(table, lifted);
    }
    place.under = (place.under || []).concat(code);
    autoLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 「' + placeWord(place) + '」 밑에 바쳤어요.');
  }

  IF_CHECKS.eventCodeIs = (table, seat, cond) => eventCodes(table).some((code) => cond.codes.includes(code));
  ['underToVictory', 'fromVictory', 'foeFace'].forEach((op) => (STEP_WORDS[op] = () => ''));
  Object.assign(SETUP_STEPS, { underToVictory: stepUnderToVictory, fromVictory: stepFromVictory, foeFace: stepFoeFace });
  Object.assign(CARD_EFFECTS, {
    foeToMe: effectFoeToMe,
    sealAcross: effectSealAcross,
    topFoeCrowd: effectTopFoeCrowd,
    deckFoeAt: effectDeckFoeAt,
    offerAssets: effectOfferAssets,
    offerOne: effectOfferOne,
  });
