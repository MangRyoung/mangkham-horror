  /* ── 조각 079986_foes.js — 적의 강제 능력이 하는 일: 쓰러뜨리기 · 장소나 자산에 붙기 · 열쇠 · 은폐 · 무리 · 방벽 ── */
  /* 12-22 10:50 망령 「차례대로 전부」(적 묶음). 구문은 js/auto/01_effects_world_foes.js. */
  /* 쓰러진 것이 아니라 다른 카드에 붙거나 되돌아가는 것: 무리 · 붙은 카드 · 열쇠를 정리하고 판에서 뺀다. */
  function liftFoe(table, enemy) {
    shedKeys(table, enemy);
    shedSwarm(table, enemy);
    shedAttached(table, enemy);
    table.enemies = table.enemies.filter((one) => one !== enemy);
  }

  function effectFoeToPlace(table, seat, enemy) {
    const place = placeOf(table, enemy.at);
    if (!place) {
      return;
    }
    liftFoe(table, enemy);
    place.attach = (place.attach || []).concat(enemy.code);
    moveLog(table, '「' + nameOf(enemy.code) + '」을(를) 「' + placeWord(place) + '」에 붙였어요.', enemy.code);
  }

  function effectCardToFoe(table, seat, item) {
    const spot = selfSpot(table, item);
    if (!spot || spot.kind !== 'attached') {
      return;
    }
    spot.place.attach.splice(spot.index, 1);
    const enemy = { uid: nextUid(table), code: item.code, damage: 0, exhausted: false, at: spot.place.uid, engaged: '' };
    table.enemies.push(enemy);
    autoLog(table, '「' + nameOf(item.code) + '」 — 「' + nameOf(spot.place.code) + '」에 출현했어요.');
    engageIfAlone(table, enemy, seat);
  }

  function effectFoeToAsset(table, seat, item) {
    const enemy = selfHost(table, item);
    pickedAsset((board, owner, asset) => {
      if (enemy) {
        liftFoe(board, enemy);
        asset.attached = (asset.attached || []).concat({ code: enemy.code, owner: '' });
        moveLog(board, '「' + nameOf(enemy.code) + '」을(를) 「' + nameOf(asset.code) + '」에 붙였어요.', enemy.code);
      }
    })(table, seat, item);
  }

  function effectFoeSwarm(table, seat, enemy, effect) {
    if (effect.by > 0) {
      addSwarmCards(table, enemy, effect.by);
    } else {
      Array.from({ length: -effect.by }).forEach(() => dropSwarmCard(table, enemy));
    }
  }

  function effectKeysToFoe(table, seat, enemy, effect) {
    const count = ((seat && seat.keys) || []).length;
    Array.from({ length: effect.all ? count : Math.min(1, count) }).forEach(() => putEnemyKey(table, seat, enemy.uid, 0));
    if (count > 1 && !effect.all) {
      log(table, '알림 — ' + seat.name + ': 열쇠가 여럿이라 첫 것을 놓았어요. 다른 것을 놓으려면 적 창에서 바꿔 주세요.');
    }
  }

  function effectKeysFromFoe(table, seat, enemy, effect) {
    const taken = (enemy.keys || []).splice(0, effect.all ? Infinity : 1);
    if (seat && taken.length) {
      seat.keys = (seat.keys || []).concat(taken);
      autoLog(table, seat.name + ': 「' + nameOf(enemy.code) + '」 위의 열쇠(' + taken.join(' · ') + ')를 가져왔어요.');
    }
  }

  function effectThreatCard(table, seat, item, effect) {
    pileToAside(table, [effect.code]);
    takeAsideCode(
      table,
      table.aside.find((code) => sameCard(code, effect.code)),
    );
    seat.threat.push({ uid: nextUid(table), code: effect.code, exhausted: false, tokens: 0 });
    autoLog(table, seat.name + ': 「' + nameOf(effect.code) + '」을(를) 위협 영역에 놓았어요.');
  }

  function effectMillFoes(table, seat, item, effect) {
    const milled = table.enc.deck.splice(0, effect.count * (effect.per ? Math.max(1, table.order.length) : 1));
    const foes = milled.filter((code) => isFoeCode(code, effect.trait) && (!effect.only.length || effect.only.includes(code)));
    table.enc.discard.push(...milled.filter((code) => !foes.includes(code)));
    autoLog(table, '「' + nameOf(item.code) + '」 — 조우 덱 맨 위 ' + milled.length + '장을 버렸어요(맞는 적 ' + foes.length + '장).');
    if (effect.only.length) {
      foes.forEach((code) => (outFoe(table, code, placeOf(table, seat.at), seat).engaged = seat.id));
    } else {
      foes.forEach((code) => bringFoe(table, seat, item, code, { to: '여기' }));
    }
    if (!foes.length) {
      runEffects(table, seat, item, effect.none);
    }
  }

  function effectVictoryBack(table, seat, item, effect) {
    const back = table.victory.filter((code) => effect.codes.includes(code));
    table.victory = table.victory.filter((code) => !effect.codes.includes(code));
    back.forEach((code) => {
      if (effect.draw && seat) {
        drawThisFor(table, seat, code);
      } else {
        bringFoe(table, seat, item, code, { to: effect.here ? '여기' : '내 장소', spent: effect.spent });
      }
    });
  }

  const SIDE_STEPS = { 위: [-1, 0], 아래: [1, 0], 왼쪽: [0, -1], 오른쪽: [0, 1] };

  function effectBarrierSide(table, seat, item, effect) {
    const here = seat && placeOf(table, seat.at);
    const [row, col] = SIDE_STEPS[effect.side];
    const next = here && table.places.find((place) => place.row === here.row + row && place.col === here.col + col);
    if (next) {
      setBarrier(table, here.uid, next.uid, effect.by);
    } else {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 그쪽에 장소가 없어 방벽을 놓지 않았어요.');
    }
  }

  function effectEachAtMini(table, seat, item, effect) {
    standingSeats(table)
      .filter((one) => minisAt(table, one.at).length)
      .forEach((one) => runEffects(table, one, item, effect.effects));
  }

  function effectPlaceCluesBy(table, seat, item, effect) {
    const place = hereOf(table, item) || (seat && placeOf(table, seat.at));
    if (place) {
      const by = effect.by * (effect.per ? Math.max(1, table.order.length) : 1);
      place.clues = Math.max(0, (place.clues || 0) + by);
      autoLog(table, '「' + placeWord(place) + '」 단서 ' + (by > 0 ? '+' : '') + by + ' (지금 ' + place.clues + ').');
    }
  }

  function effectAssetsSpent(table, seat, item, effect) {
    const here = hereOf(table, item);
    standingSeats(table)
      .filter((one) => here && one.at === here.uid)
      .flatMap((one) => one.play)
      .filter((asset) => isAssetCode(asset.code) && (!effect.trait || traitsFit(asset.code, effect.trait.split('|'))))
      .forEach((asset) => {
        asset.exhausted = true;
        autoLog(table, '「' + nameOf(asset.code) + '」을(를) 소진했어요(「' + nameOf(item.code) + '」).');
      });
  }

  Object.assign(CARD_EFFECTS, {
    foeDown: whoFoe((table, seat, enemy) => defeatEnemy(table, enemy.uid)),
    foeDoomHere: (table, seat, item) => {
      const [from, to] = [targetEnemy(table), selfHost(table, item)];
      if (from && to && from !== to && from.doom) {
        to.doom = (to.doom || 0) + from.doom;
        autoLog(table, '「' + placeWord(from) + '」의 파멸 ' + from.doom + '을(를) 「' + placeWord(to) + '」(으)로 옮겼어요.');
        from.doom = 0;
      }
    },
    foeToPlace: onSelfFoe(effectFoeToPlace),
    cardToFoe: effectCardToFoe,
    foeToAsset: effectFoeToAsset,
    foeHurtSet: onSelfFoe((table, seat, enemy, effect) => {
      enemy.damage = effect.count * (effect.per ? Math.max(1, table.order.length) : 1);
      autoLog(table, '「' + nameOf(enemy.code) + '」에 놓인 피해를 ' + enemy.damage + '(으)로 했어요.');
    }),
    foeSwarm: onSelfFoe(effectFoeSwarm),
    foeHide: onSelfFoe((table, seat, enemy) => conceal(table, enemy, seat)),
    keysToFoe: onSelfFoe(effectKeysToFoe),
    keysFromFoe: onSelfFoe(effectKeysFromFoe),
    threatCard: effectThreatCard,
    millFoes: effectMillFoes,
    victoryBack: effectVictoryBack,
    barrierSide: effectBarrierSide,
    eachAtMini: effectEachAtMini,
    placeCluesBy: effectPlaceCluesBy,
    assetsSpent: effectAssetsSpent,
    stayDownMine: (table, seat) => {
      seat.stayDown = true;
      autoLog(table, seat.name + ': 다음 정비 단계에 소진된 카드가 준비되지 않아요.');
    },
  });

  Object.assign(IF_CHECKS, {
    inner: (table, seat, cond, item) => condMet(table, seat, cond.inner, item),
    selfHidden: (table, seat, cond, item) => Boolean((selfHost(table, item) || {}).shadow),
    miniHere: (table, seat) => Boolean(seat) && minisAt(table, seat.at).length > 0,
    hereInfested: (table, seat, cond, item) => Boolean((hereOf(table, item) || {}).infested),
    inHand: (table, seat, cond) => Boolean(seat) && seat.hand.some((code) => cond.codes.includes(code)),
    foeCardHere: (table, seat, cond, item) => {
      const here = hereOf(table, item);
      return Boolean(here) && table.enemies.some((enemy) => enemy.at === here.uid && cond.codes.includes(enemy.code));
    },
  });
