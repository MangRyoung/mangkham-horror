  /* ── 조각 079990_assets.js — 이야기 자산 · 이야기 카드가 판을 떠나고, 한도에 닿고, 게임이 끝날 때 하는 일(구문 01_effects_world_assets) ── */
  /* 12-22 10:50 망령 「차례대로 전부」(이야기 묶음): 플레이 · 위협 영역의 카드와 장소에 놓인 카드를 한 꼴로 — [{ code, uid, place, seat, card }]. */
  function standingCards(table) {
    const held = seatList(table).flatMap((seat) =>
      seat.play.concat(seat.threat).map((card) => ({ key: card.uid, code: card.code, uid: card.uid, seat: seat.id, card })),
    );
    const laid = table.places.flatMap((place) =>
      (place.attach || []).map((entry, index, all) => {
        const card = typeof entry === 'string' ? { code: entry } : entry;
        const twin = all.slice(0, index).filter((one) => (one.code || one) === card.code).length;
        return { key: place.uid + '/' + card.code + '/' + twin, code: card.code, place: place.uid, card };
      }),
    );
    return held.concat(laid);
  }

  /* 한도에 닿음 · 단서가 다 떨어짐 · (장소에 놓인 카드가) 판을 떠남. 영역의 카드가 떠난 것은 seatEvents 가 적는다. */
  function cardEvents(before, after, doer) {
    const now = new Map(standingCards(after).map((one) => [one.key, one]));
    return standingCards(before).flatMap((was) => {
      const one = now.get(was.key);
      const told = (what, from) => ({
        what,
        seat: from.seat || doer,
        place: from.place || '',
        items: [{ code: from.code, uid: from.uid || '', place: from.place || '', key: from.key }],
      });
      if (!one) {
        const moved = !was.place || standingCount(after, was.code) >= standingCount(before, was.code);
        return moved ? [] : [told('판 떠남', was)];
      }
      const made = [];
      if ((one.card.damage || 0) > (was.card.damage || 0)) {
        made.push(Object.assign(told('피해', one), { count: one.card.damage - (was.card.damage || 0) }));
      }
      if ((one.card.damage || 0) > (was.card.damage || 0) || (one.card.horror || 0) > (was.card.horror || 0)) {
        made.push(told('다침', one));
      }
      if (!soakFull(was.card) && soakFull(one.card)) {
        made.push(told('한도 참', one));
        made.push(...assetFell(after, one));
      }
      if (was.card.clues > 0 && !one.card.clues) {
        made.push(told('단서 떨어짐', one));
      }
      if (was.card.tokens > 0 && !one.card.tokens) {
        made.push(told('토큰 떨어짐', one));
      }
      if ((was.card.sealed || []).length && !(one.card.sealed || []).length) {
        made.push(told('봉인 떨어짐', one));
      }
      return made;
    });
  }

  /* 조종하는(장소에 놓인) 자산이 한도에 닿음 — 그 자산이 아니라 지금 주요사건 · 목적이 듣는다(「이야기 자산이 쓰러지려 하면 대신 납치」). */
  function assetFell(after, one) {
    const owner = after.seats[one.seat];
    if ((MKH.data.card(one.code) || {}).type_code !== 'asset') {
      return [];
    }
    const base = { what: '자산 쓰러짐', codes: [one.code] };
    return [
      owner
        ? Object.assign(base, { seat: owner.id, place: owner.at, asset: { owner: owner.id, uid: one.uid } })
        : Object.assign(base, { seat: after.active || after.order[0], place: one.place, asset: { place: one.place, code: one.code } }),
    ];
  }

  /* 뒤집힌 카드(다른 면 번호)는 같은 카드다. */
  function sameFace(one, other) {
    return one === other || otherFace(one) === other;
  }

  function effectGoneLand(table, seat, item, effect) {
    const place = placeOf(table, (table.event || {}).place) || (seat && placeOf(table, seat.at));
    const pile = [seat && seat.discard, table.enc.discard].find((one) => one && one.lastIndexOf(item.code) >= 0);
    if (!pile || !place) {
      return;
    }
    pile.splice(pile.lastIndexOf(item.code), 1);
    const code = (effect.flips && otherFace(item.code)) || item.code;
    place.attach = (place.attach || []).concat(effect.spent ? { code, exhausted: true } : { code });
    moveLog(table, '「' + nameOf(code) + '」 — 버리는 대신 「' + placeWord(place) + '」에 놓였어요.', code, { place });
  }

  /* 「뒤집어 다른 면의 글을 처리한다」: 카드는 앞면 그대로 두고 뒷면 창을 모두의 화면에 띄운다 — 뒷면의 일(「이야기: …」)은 그 창의 「뒷면 글대로 처리」가 앞면 카드에. */
  function showBack(table, seat, item, code) {
    table.backShow = {
      code,
      from: item.code,
      uid: item.uid || '',
      place: item.place || '',
      seat: seat ? seat.id : '',
      turned: true,
      stamp: showStamp(),
    };
    autoLog(table, '「' + nameOf(item.code) + '」을(를) 뒤집었어요 — 뒷면 「' + nameOf(code) + '」의 글을 처리해 주세요.');
  }

  /* 다른 면이 이야기 카드인 적 · 장소 · 자산(이야기 카드끼리 뒤집는 것은 빼고) — 뒤집어도 앞면 카드가 판에 남으니 뒷면 창으로 읽는다. */
  function storyFace(code) {
    const back = otherFace(code);
    const typeOf = (one) => (MKH.data.card(one) || {}).type_code;
    return back && typeOf(back) === 'story' && typeOf(code) !== 'story' ? back : '';
  }

  function effectBackStory(table, seat, item) {
    const back = otherFace(item.code);
    if (back) {
      showBack(table, seat, item, back);
    } else {
      tell(table, item, '카드를 뒤집어 뒷면 글대로 해 주세요.');
    }
  }

  /* 카드 맞바꾸기: 조사자 영역 · 장소에 놓인 카드 · 판의 장소 가운데 그 카드를 따로 둔 다른 판으로. 번호만 바뀌니 토큰 · 붙은 카드 · 그 장소의 조사자와 적은 그대로다. */
  function stepSwapCard(table, step) {
    const held = seatList(table).flatMap((seat) => seat.play.concat(seat.threat));
    const laid = table.places.flatMap((place) => (place.attach || []).map((entry, index) => attachedEntry(place, index)));
    const old = held.concat(laid, table.places).find((one) => step.from.includes(one.code));
    if (!old) {
      log(table, '알림 — 맞바꿀 「' + nameOf(step.from[0]) + '」이(가) 판에 없어요. 손으로 해 주세요.');
      return;
    }
    const ready = table.aside.filter((code) => step.to.some((to) => sameCard(code, to)));
    const next = shuffle(ready.slice())[0] || step.to[0];
    if (ready.length) {
      takeAsideCode(table, next);
    }
    // 같은 카드의 다른 면으로 뒤집는 것이면 남는 카드가 없다(양육장 입구 11559 → 11559b).
    if (!step.gone && !sameCard(old.code, next)) {
      table.aside.push(old.code);
    }
    moveLog(table, '「' + nameOf(old.code) + '」을(를) 「' + nameOf(next) + '」(으)로 맞바꿨어요(토큰 · 붙은 카드는 그대로).', next);
    old.code = next;
    if (step.fill) {
      old.clues = Math.max(old.clues || 0, clueCount(table, MKH.data.card(next) || {}));
    }
  }

  /* 장소에 놓인 카드 찾기: 번호나 특성 · 단서가 가장 적은/많은 것 → [{ place, entry }]. */
  function laidCards(table, effect) {
    const fits = (code) => (effect.codes.length ? effect.codes.includes(code) : hasTraitCode(code, effect.trait));
    const all = table.places
      .flatMap((place) => (place.attach || []).map((entry, index) => ({ place, entry: attachedEntry(place, index) })))
      .filter((one) => fits(one.entry.code) && (!effect.some || (one.entry.clues || 0) > 0));
    if (!effect.order) {
      return all;
    }
    const clues = all.map((one) => one.entry.clues || 0);
    const best = effect.order === '적은' ? Math.min(...clues) : Math.max(...clues);
    return all.filter((one) => (one.entry.clues || 0) === best);
  }

  function effectLaidAt(table, seat, item, effect) {
    const options = laidCards(table, effect).map((one) => ({
      text: nameOf(one.entry.code) + ' — ' + nameOf(one.place.code),
      tile: { place: one.place.uid },
      effects: [{ op: 'laidDo', place: one.place.uid, code: one.entry.code, effects: effect.effects }],
    }));
    askOne(table, seat || seatList(table)[0], item, options, '그 카드가 놓인 장소가 없어요.');
  }

  /* 놓인 카드(구경꾼)를 빼고 같은 자리에 적 면으로 — 카드 위 단서는 그 장소로. */
  function effectLaidFoe(table, seat, item, effect) {
    const place = placeOf(table, item.place);
    const index = place ? (place.attach || []).findIndex((one) => (one.code || one) === item.code) : -1;
    if (index < 0) {
      return;
    }
    const old = attachedEntry(place, index);
    place.attach.splice(index, 1);
    place.clues = (place.clues || 0) + (old.clues || 0);
    const enemy = { uid: nextUid(table), code: effect.code, damage: 0, exhausted: false, at: place.uid, engaged: '' };
    table.enemies.push(enemy);
    moveLog(
      table,
      '「' +
        nameOf(old.code) +
        '」이(가) 적으로 바뀌었어요 — 「' +
        placeWord(place) +
        '」' +
        (old.clues ? '에 단서 ' + old.clues + '개를 놓았어요.' : '.'),
      effect.code,
      { place },
    );
    engageIfAlone(table, enemy, null);
  }

  function effectLaidCome(table, seat, item, effect) {
    const to = placeOf(table, item.place);
    const from = table.places.find((place) => (place.attach || []).some((one) => (one.code || one) === effect.code));
    if (!to || !from || from === to) {
      return;
    }
    const index = from.attach.findIndex((one) => (one.code || one) === effect.code);
    to.attach = (to.attach || []).concat(from.attach.splice(index, 1));
    moveLog(table, '「' + nameOf(effect.code) + '」을(를) 「' + placeWord(to) + '」(으)로 옮겼어요.', effect.code, { place: to });
  }

  /* 더미의 맨 위 이야기 카드(적 면이 앞이면 그 이야기 면)를 꺼내 모두의 화면에 — 일은 그 창의 단추로. */
  function effectPileStory(table, seat, item, effect) {
    const code = pileOf(table, effect.pile).shift();
    if (!code) {
      tell(table, item, '더미 「' + effect.pile.replace(/_/g, ' ') + '」에 카드가 없어요 — 카드 글의 「한 장도 없으면」을 해 주세요.');
      return;
    }
    const story = storyFace(code) || code;
    table.aside.push(code);
    showBack(table, seat, { code }, story);
    table.backShow.drawn = true;
  }

  Object.assign(SETUP_STEPS, { swapCard: stepSwapCard });

  Object.assign(CARD_EFFECTS, {
    laidAt: effectLaidAt,
    laidDo: (table, seat, item, effect) => runEffects(table, seat, { code: effect.code, place: effect.place, uid: '' }, effect.effects),
    laidFoe: effectLaidFoe,
    laidCome: effectLaidCome,
    pileStory: effectPileStory,
    backStory: effectBackStory,
    goneLand: effectGoneLand,
    pickedRooted: whoFoe((table, seat, enemy) => addMark(table, enemy, '이동 안 함')),
  });

  /* 게임이 끝날 때 기록지에 적을 것(「게임 끝 판: 조건 …; 기록 …」 — 헴록 베일의 과제) — 끝내기 창이 미리 채운다. */
  function endNotes(table) {
    return handEndNotes(table).concat(standingEndNotes(table));
  }

  function handEndNotes(table) {
    const linesOf = (seat, code) =>
      MKH.auto.atGameEnd(code, '손').filter((line) => line.text && line.conds.every((cond) => condMet(table, seat, cond, { code })));
    return seatList(table).flatMap((seat) => seat.hand.flatMap((code) => linesOf(seat, code).map((line) => seat.name + ' — ' + line.text)));
  }

  function standingEndNotes(table) {
    return standingCards(table).flatMap((one) => {
      const seat = table.seats[one.seat] || null;
      const item = Object.assign({ code: one.code, uid: one.uid || '' }, one.place ? { place: one.place } : {});
      return MKH.auto
        .atGameEnd(one.code, '판')
        .filter((line) => line.text && line.conds.every((cond) => condMet(table, seat, cond, item)))
        .map((line) => (seat ? seat.name + ' — ' : '') + line.text);
    });
  }

