  /* ── 조각 079_reveal_put.js — 폭로 「판에 내기 · 붙이기」 ── */
  /* 12-19 망령 「폭로 「판에 내기 · 붙이기」 약 80장」: 조우 덱에서 나온 자산 · 장소 · 재앙을 판에 놓는 일.
     공개한 카드(item.shown)를 옮기는 것이라 공개한 카드 창이 닫혔으면(이미 옮겼으면) 아무것도 하지 않는다.
     놓을 곳이 하나로 정해지지 않으면(같은 거리 · 같은 수가 여럿) 탁자가 대신 고르지 않고 알린다 — 공개한 카드를 눌러 골라 놓는다. */
  function hasCopy(list, code) {
    return (list || []).some((other) => (other.code || other) === code);
  }

  function effectToPlay(table, seat, item) {
    if (item.shown !== undefined) {
      shownTo(table, item.shown, 'play', seat.id);
    }
  }

  /* 장소에 놓기: 이름이 적혔으면 그 장소(판에 없으면 알림), 아니면 내 장소. 장소에 놓인 이야기 자산은 장소의 붙은 카드 줄에 선다(교섭 단추가 거기서 보인다). */
  function effectPutAtPlace(table, seat, item, effect) {
    if (item.shown === undefined) {
      return;
    }
    const place = effect.codes.length ? placesWith(table, effect.codes)[0] : placeOf(table, seat.at);
    if (!place) {
      log(table, '알림 — 「' + nameOf(item.code) + '」을(를) 놓을 장소가 판에 없어요. 장소를 놓은 뒤 공개한 카드를 눌러 놓아 주세요.');
      return;
    }
    shownTo(table, item.shown, 'place', place.uid);
  }

  /* 같은 카드가 없을 때만: 위협 영역(내 위협 영역에 같은 카드) · 내 장소(붙은 같은 카드). 있으면 버리고, 「아니면 급증」이면 한 장 더. */
  function effectPutOnce(table, seat, item, effect) {
    if (item.shown === undefined) {
      return;
    }
    const place = placeOf(table, seat.at);
    const taken = effect.where === 'threat' ? hasCopy(seat.threat, item.code) : place && hasCopy(place.attach, item.code);
    if (!taken && effect.where === 'threat') {
      shownTo(table, item.shown, 'threat', seat.id);
      return;
    }
    if (!taken && place) {
      shownTo(table, item.shown, 'place', place.uid);
      return;
    }
    dismissShown(table, item.shown);
    autoLog(table, '「' + nameOf(item.code) + '」 — 같은 카드가 이미 있어 버렸어요.');
    if (effect.surge) {
      surgeFor(table, seat, item, '같은 카드가 있어');
    }
  }

  const MOST_COUNT = {
    seats: (table, place) => standingSeats(table).filter((other) => other.at === place.uid).length,
    clues: (table, place) => place.clues || 0,
  };

  /* 잠긴 문 · 비밀 문: 같은 카드가 없는 장소 중 단서 · 조사자가 가장 많은 곳. 같은 수가 여럿이면 알림. */
  function effectAttachMost(table, seat, item, effect) {
    if (item.shown === undefined) {
      return;
    }
    const pool = table.places.filter((place) => !hasCopy(place.attach, item.code));
    const count = (place) => MOST_COUNT[effect.by](table, place);
    const top = Math.max(...pool.map(count));
    const best = pool.filter((place) => count(place) === top);
    if (best.length === 1) {
      shownTo(table, item.shown, 'place', best[0].uid);
    } else {
      log(
        table,
        '알림 — 「' +
          nameOf(item.code) +
          '」을(를) 붙일 장소가 ' +
          (best.length ? best.map((place) => '「' + nameOf(place.code) + '」').join(' · ') + ' 중 하나예요' : '없어요') +
          '. 공개한 카드를 눌러 골라 붙여 주세요.',
      );
    }
  }

  function effectAttachRandom(table, seat, item) {
    if (item.shown === undefined || !table.places.length) {
      return;
    }
    const place = table.places[Math.floor(Math.random() * table.places.length)];
    shownTo(table, item.shown, 'place', place.uid);
  }

  /* 판에 들어온 장소(조우 덱에서 뽑혀 판에 놓인 이 카드)로 이동 — 행동 없이. */
  function effectMoveToDrawn(table, seat, item) {
    const place = table.places.filter((one) => one.code === item.code).pop();
    if (!place) {
      log(table, '알림 — 「' + nameOf(item.code) + '」이(가) 판에 없어요. 판에 놓은 뒤 옮겨 가 주세요.');
      return;
    }
    moveSeat(table, seat, place.uid, false);
  }

  function effectPlaceDoomHere(table, seat, item, effect) {
    const place = placeOf(table, seat.at);
    if (!place) {
      return;
    }
    place.doom = (place.doom || 0) + effect.by;
    autoLog(table, '「' + nameOf(place.code) + '」에 파멸 +' + effect.by + ' (지금 ' + place.doom + ').');
  }

  function enemyTarget(table, seat, item, pool, what, surge) {
    const free = pool.filter((enemy) => enemy.at && !hasCopy(enemy.attached, item.code));
    if (!free.length) {
      if (surge) {
        dismissShown(table, item.shown);
        surgeFor(table, seat, item, what + ' 적이 없어');
      } else {
        log(table, '알림 — 「' + nameOf(item.code) + '」을(를) 붙일 ' + what + ' 적이 판에 없어요. 카드 글대로 해 주세요.');
      }
      return null;
    }
    const near = nearestEnemies(table, seat, free);
    if (near.length > 1) {
      log(table, '알림 — 가장 가까운 ' + what + ' 적이 여럿이라 「' + nameOf(near[0].code) + '」에 붙였어요. 다른 적이면 손으로 옮겨 주세요.');
    }
    return near[0];
  }

  /* 가장 가까운 그 특성 적에 붙이기(어둠 속의 방적자 · 협상 결렬). 같은 카드가 붙은 적은 빼고, 없으면 급증 · 알림. */
  function effectAttachNearestTrait(table, seat, item, effect) {
    if (item.shown === undefined) {
      return;
    }
    const pool = table.enemies.filter((enemy) => hasTraitCode(enemy.code, effect.trait));
    const enemy = enemyTarget(table, seat, item, pool, MKH.data.traitName(effect.trait), effect.surge);
    if (enemy) {
      shownToCard(table, item.shown, 'enemy:' + enemy.uid);
    }
  }

  /* 이름이 적힌 적에 붙이기(채울 수 없는 피의 갈망 → 루가루). */
  function effectAttachEnemyCode(table, seat, item, effect) {
    if (item.shown === undefined) {
      return;
    }
    const pool = table.enemies.filter((enemy) => effect.codes.includes(enemy.code));
    const enemy = enemyTarget(table, seat, item, pool, '「' + nameOf(effect.codes[0]) + '」', false);
    if (enemy) {
      shownToCard(table, item.shown, 'enemy:' + enemy.uid);
    }
  }
