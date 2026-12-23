  /* ── 조각 079999_zzzzzzzzzzzzleft2.js — 「~해 주세요」로 남아 있던 카드의 일 둘째 묶음(구문 js/auto 01_effects_world_zzzzzzzmore2) ── */
  /* 12-23 망령 「손으로 남은거 못해본 것 다 해봐」. */

  /* 「양육장 입구에서 가장 먼 장소」 — 조사자가 아니라 그 장소에서 잰다. 여러 곳이면 먼 곳부터 하나씩, 같은 거리면 고른다. */
  function effectFarFromCard(table, seat, item, effect) {
    const base = placesWith(table, effect.from.split('|'))[0];
    if (!base) {
      log(table, '알림 — 「' + nameOf(effect.from.split('|')[0]) + '」이(가) 판에 없어요. 카드 글대로 손으로 해 주세요.');
      return;
    }
    const left = effect.left === undefined ? effect.count * perInvestigators(table, effect) : effect.left;
    const done = effect.done || [];
    const map = distancesFrom(table, [base]);
    const pool = placesByRule(table, seat, item, effect).filter((place) => map.has(place.uid) && !done.includes(place.uid));
    if (left < 1 || !pool.length) {
      return;
    }
    const best = Math.max(...pool.map((place) => map.get(place.uid)));
    const far = pool.filter((place) => map.get(place.uid) === best);
    const next = (uids) => (left > uids.length ? [Object.assign({}, effect, { left: left - uids.length, done: done.concat(uids) })] : []);
    const at = (place) => ({ op: 'atPlace', place: place.uid, uid: item.uid || '', shown: item.shown, effects: effect.effects });
    if (far.length <= left) {
      runEffects(table, seat, item, far.map(at).concat(next(far.map((place) => place.uid))));
      return;
    }
    const who = seat || seatList(table)[0];
    const options = far.map((place) => ({
      text: placeApart(table, who, place, far),
      tile: { place: place.uid },
      effects: [at(place)].concat(next([place.uid])),
    }));
    askOne(table, who, item, options, '맞는 장소가 없어요.');
  }

  /* 허수아비 숲: 은폐 카드 둘(뒷면인 채)이나 그림자 속 장소 둘의 자리를 서로. 본 카드는 이름을, 안 본 것은 어디에 있는지만 적는다. */
  function miniWhere(table, mini) {
    const places = table.places.filter((place) => miniTouches(table, mini, place.uid)).map((place) => placeWord(place));
    return (mini.seen ? '본 카드(' + mini.seen + ')' : '은폐 카드') + ' — ' + (places.join(' · ') || '장소 밖') + ' 옆';
  }

  function effectMiniSwap(table, seat, item, effect) {
    const minis = (table.minis || []).filter((mini) => mini.id !== effect.first);
    const options = minis.map((mini) => ({
      text: miniWhere(table, mini),
      effects: [effect.first ? { op: 'miniSwapPair', pair: [effect.first, mini.id] } : { op: 'miniSwap', first: mini.id }],
    }));
    askOne(table, seat, item, (table.minis || []).length > 1 ? options : [], '자리를 바꿀 은폐 카드가 둘이 안 돼요.');
  }

  function effectMiniSwapPair(table, seat, item, effect) {
    const [left, right] = effect.pair.map((id) => (table.minis || []).find((mini) => mini.id === id));
    if (left && right) {
      const spot = { at: left.at, cell: left.cell };
      Object.assign(left, { at: right.at, cell: right.cell });
      Object.assign(right, spot);
      autoLog(table, seat.name + ': 은폐 카드 둘의 자리를 바꿨어요.');
    }
  }

  function effectUmbraSwap(table, seat, item) {
    const spots = ((table.shade || {}).spots || []).map((code, at) => ({ code, at })).filter((one) => one.code);
    const pairs = spots.flatMap((left, index) => spots.slice(index + 1).map((right) => [left, right]));
    const options = pairs.map(([left, right]) => ({
      text: UMBRA_SPOTS[left.at] + ' ↔ ' + UMBRA_SPOTS[right.at],
      effects: [{ op: 'umbraSwapPair', pair: [left.at, right.at] }],
    }));
    askOne(table, seat, item, options, '그림자 속 장소가 둘이 안 돼요.');
  }

  function effectUmbraSwapPair(table, seat, item, effect) {
    const { spots } = table.shade || { spots: [] };
    const [left, right] = effect.pair;
    [spots[left], spots[right]] = [spots[right], spots[left]];
    autoLog(table, '그림자 속 ' + UMBRA_SPOTS[left] + ' 장소와 ' + UMBRA_SPOTS[right] + ' 장소의 자리를 바꿨어요.');
  }

  /* 불가사의한 마도서: 뽑기 전에 걸어 두면 이번 라운드의 다음 조우 카드 대신 한다(05_actions drawInstead 자리). */
  function effectSwapNextDraw(table, seat, item, effect) {
    seat.drawSwap = { round: table.round, code: item.code, effects: effect.effects };
    autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」 — 이번 라운드에 뽑을 다음 조우 카드 대신 카드의 일을 해요.');
  }

  function swappedDraw(table, seat) {
    const swap = seat.drawSwap;
    delete seat.drawSwap;
    if (!swap || swap.round !== table.round) {
      return false;
    }
    autoLog(table, seat.name + ': 「' + nameOf(swap.code) + '」 — 조우 카드를 뽑는 대신이에요.');
    runEffects(table, seat, { code: swap.code, uid: '' }, swap.effects);
    return true;
  }

  /* 메일슨 박사: 이미 뽑은 카드를 무르고 덱 맨 위에 되돌린 다음, 맨 위 두 장 가운데 하나를 그 조사자가 고른다. */
  function effectSecondThought(table, seat, item) {
    const drawer = table.seats[(table.lastDrawn || {}).seat];
    if (!drawer) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 방금 뽑은 조우 카드를 찾지 못했어요.');
      return;
    }
    const { code } = table.lastDrawn;
    effectRecallDrawn(table, seat, item, { to: '버리기' });
    const at = table.enc.discard.lastIndexOf(code);
    if (at >= 0) {
      table.enc.discard.splice(at, 1);
    }
    table.enc.deck.unshift(code);
    effectEncTopPick(table, drawer, item, { count: 2 });
  }

  /* 창백한 가면의 손짓: 탈락한 조사자의 덱까지 찾는다. */
  function effectHuntOwner(table, seat, item, effect) {
    const owner = table.order.map((id) => table.seats[id]).find((one) => one && one.deck.concat(one.discard).includes(effect.code));
    if (!owner) {
      log(table, '알림 — 「' + nameOf(effect.code) + '」을(를) 어느 조사자의 덱 · 버린 더미에서도 찾지 못했어요.');
      return;
    }
    const pile = owner.deck.includes(effect.code) ? owner.deck : owner.discard;
    pile.splice(pile.indexOf(effect.code), 1);
    owner.deck = shuffle(owner.deck);
    owner.hand.push(effect.code);
    autoLog(table, owner.name + ': 「' + nameOf(effect.code) + '」을(를) 찾아 뽑고 덱을 섞었어요.');
    revealWeakness(table, owner, effect.code);
  }

  function effectGraveFoe(table, seat, item, effect) {
    const codes = Array.from(new Set(table.enc.discard.filter((code) => isFoeCode(code, effect.trait))));
    const options = codes.map((code) => ({ text: '「' + nameOf(code) + '」', tile: { card: code }, effects: [{ op: 'graveFoeThat', code }] }));
    askOne(table, seat, item, options, '조우 버린 더미에 그런 적이 없어요.');
  }

  function effectGraveFoeThat(table, seat, item, effect) {
    effectMilledIn(table, seat, item, { code: effect.code });
    const place = hereOf(table, item) || placeOf(table, seat.at);
    const count = printedHealth(table, effect.code);
    if (place) {
      place.clues = (place.clues || 0) + count;
      autoLog(table, '「' + placeWord(place) + '」에 단서 ' + count + '을(를) 놓았어요.');
    }
  }

  function effectDrawAround(table, seat, item, effect) {
    const seats = standingSeats(table);
    for (let left = 0; seats.length && left < effect.count; left += 1) {
      drawEncounter(table, seats[left % seats.length], left > 0);
    }
  }

  function effectVictoryUnder(table, seat, item, effect) {
    const codes = Array.from(new Set(table.victory.filter((code) => effect.codes.includes(code))));
    const options = codes.map((code) => ({
      text: '「' + nameOf(code) + '」',
      tile: { card: code },
      effects: [{ op: 'victoryUnderThat', code, host: effect.host }],
    }));
    askOne(table, seat, item, options, '승점 더미에 그 카드가 없어요.');
  }

  function effectVictoryUnderThat(table, seat, item, effect) {
    const hosts = seatList(table)
      .flatMap((one) => one.play)
      .concat(table.enemies);
    const host = hosts.find((one) => one.code === effect.host);
    const laid = table.places.flatMap((place) => (place.attach || []).filter((one) => one.code === effect.host))[0];
    const under = host || laid;
    const at = table.victory.indexOf(effect.code);
    if (!under || at < 0) {
      log(table, '알림 — 「' + nameOf(effect.host) + '」이(가) 판에 없어요.');
      return;
    }
    table.victory.splice(at, 1);
    under.attached = (under.attached || []).concat({ code: effect.code, owner: '' });
    autoLog(table, '「' + nameOf(effect.code) + '」을(를) 「' + nameOf(effect.host) + '」 밑에 놓았어요.');
  }

  function effectEncToVictory(table, seat, item, effect) {
    const codes = Array.from(new Set(table.enc.discard.concat(table.enc.deck).filter((code) => effect.codes.includes(code))));
    const options = codes.map((code) => ({
      text: '「' + nameOf(code) + '」 (' + (table.enc.discard.includes(code) ? '버린 더미' : '조우 덱') + ')',
      tile: { card: code },
      effects: [{ op: 'encToVictoryThat', code }],
    }));
    askOne(table, seat, item, options, '조우 덱과 버린 더미에 그 카드가 없어요.');
  }

  function effectEncToVictoryThat(table, seat, item, effect) {
    const fromDiscard = table.enc.discard.includes(effect.code);
    const pile = fromDiscard ? table.enc.discard : table.enc.deck;
    pile.splice(pile.indexOf(effect.code), 1);
    if (!fromDiscard) {
      table.enc.deck = shuffle(table.enc.deck);
    }
    table.victory.push(effect.code);
    autoLog(table, '「' + nameOf(effect.code) + '」을(를) 승점 더미에 놓았어요.' + (fromDiscard ? '' : ' 조우 덱을 섞었어요.'));
  }

  /* 나비 효과: 토큰이 나온 뒤에도 한 장 더. */
  function effectCommitPick(table, seat, item) {
    const free = (code) => {
      const taken = table.test.seat === seat.id ? table.test.committed.filter((at) => seat.hand[at] === code).length : 0;
      return seat.hand.filter((one) => one === code).length > taken;
    };
    const options = table.test
      ? handOptions(
          seat,
          item,
          (code) => !isWeakness(code) && free(code) && iconsOf(code, table.test.skill) > 0,
          (code) => [{ op: 'commitPickAt', code }],
        )
      : [];
    askInTest(table, seat, item, options, table.test ? '올릴 손 카드가 없어요.' : '판정 중에 써 주세요.');
  }

  function effectCommitPickAt(table, seat, item, effect) {
    const test = table.test;
    const at = seat.hand.findIndex((code, index) => code === effect.code && !(test && test.seat === seat.id && test.committed.includes(index)));
    if (!test || at < 0) {
      return;
    }
    if (test.seat === seat.id) {
      test.committed = test.committed.concat(at);
    } else {
      seat.hand.splice(at, 1);
      test.assist = (test.assist || []).concat([{ seat: seat.id, code: effect.code }]);
    }
    log(table, seat.name + ': 「' + nameOf(effect.code) + '」을(를) 올렸어요.');
    commitNowEffects(table, seat, effect.code);
  }

  const effectPickedHalfFill = pickedAsset((table, owner, asset) => {
    const full = MKH.auto.startingUses(asset.code, table.order.length);
    const more = Math.min(Math.floor(full / 2), Math.max(0, full - (asset.tokens || 0)));
    asset.tokens = (asset.tokens || 0) + more;
    autoLog(table, owner.name + ': 「' + nameOf(asset.code) + '」에 토큰 ' + more + '을(를) 보충했어요(지금 ' + asset.tokens + ').');
  });

  function effectUnfindClue(table, seat, item) {
    const place = hereOf(table, item) || placeOf(table, seat.at);
    if (place && seat.clues > 0) {
      seat.clues -= 1;
      place.clues = (place.clues || 0) + 1;
      autoLog(table, seat.name + ': 방금 발견한 단서 하나를 「' + placeWord(place) + '」에 도로 놓았어요.');
    }
  }

  /* 미지의 것을 쫓아서: 외상은 시트에 있으니 어느 쪽인지 사람이 고른다. 끝내기 창 정산에서 그만큼 뺀다. */
  function effectTraumaHeal(table, seat, item) {
    const option = (kind) => ({ text: TRAUMA_WORDS[kind] + ' 외상 1 치유', effects: [{ op: 'traumaLess', kind }] });
    askOne(table, seat, item, [option('physical'), option('mental'), { text: '외상 없음', effects: [] }], '');
  }

  function effectTraumaLess(table, seat, item, effect) {
    seat.trauma = Object.assign({ physical: 0, mental: 0 }, seat.trauma);
    seat.trauma[effect.kind] -= 1;
    autoLog(table, seat.name + ': ' + TRAUMA_WORDS[effect.kind] + ' 외상 1 치유 — 끝내기 창의 정산 칸에서 빼 둘게요.');
  }

  function effectExploreOn(table, seat) {
    const { actions } = seat;
    explorePile(table, seat, '탐사');
    seat.actions = Math.max(seat.actions, actions);
  }

  /* 와드 극장의 유령: 직업마다 서로 다른 카드 한 장씩(여러 직업 카드는 한 직업으로만). */
  function classesFit(codes, factions) {
    if (!factions.length) {
      return true;
    }
    const [first, ...rest] = factions;
    return codes.some((code, at) => factionsOf(code).includes(first) && classesFit(codes.slice(0, at).concat(codes.slice(at + 1)), rest));
  }

  function effectClassTithe(table, seat, item, effect) {
    const hand = seat.hand.filter((code) => !isWeakness(code));
    const [first, ...rest] = effect.left;
    if (!first) {
      runEffects(table, seat, item, effect.effects);
      return;
    }
    const without = (code) => hand.slice(0, hand.indexOf(code)).concat(hand.slice(hand.indexOf(code) + 1));
    const options = handOptions(
      seat,
      item,
      (code) => !isWeakness(code) && factionsOf(code).includes(first) && classesFit(without(code), rest),
      (code) => [{ op: 'dropCode', code }, Object.assign({}, effect, { left: rest })],
    );
    askOne(table, seat, item, options, '손에 직업마다 한 장씩(수호자 · 탐구자 · 무법자 · 신비주의자 · 생존자)이 없어요.');
  }

  function effectDropCode(table, seat, item, effect) {
    const at = seat.hand.indexOf(effect.code);
    if (at >= 0) {
      dropFromHand(table, seat, at);
    }
  }

  /* 빈센트 리: 회복세는 내 결속 카드지만 치유받은 조사자의 손으로(조사자를 고른 뒤의 seat 가 그 조사자). */
  function effectBondedPass(table, seat, item, effect) {
    effectBondedFetch(table, seat, item, { code: effect.code, hand: 1, deck: 0 });
  }

  function effectNotePicked(table, seat, item, effect) {
    const at = table.pickedAsset;
    const asset = at && zoneItem(table.seats[at.owner], 'play', at.uid);
    stepLogNote(table, { text: MKH.text.josa((asset ? nameOf(asset.code) : '') + effect.text) });
  }

  /* ── 이키아크: 같은 장소의 조사자가 기본 약점을 뽑으면, 하기 전에 취소하고 밑에 둘지 묻는다. 떠나면 밑의 약점을 주인이 뽑는다. ── */
  const UNDER_RULE = '기본 약점 대신 밑에';

  function weaknessWarded(table, seat, code) {
    if (!autoOn(table) || (MKH.data.card(code) || {}).subtype_code !== 'basicweakness' || !seat.at || !seat.hand.includes(code)) {
      return false;
    }
    const keeper = standingSeats(table)
      .filter((one) => one.at === seat.at)
      .flatMap((one) => one.play.map((item) => ({ one, item })))
      .find(({ item }) => !item.exhausted && MKH.auto.hasCardRule(item.code, UNDER_RULE));
    if (!keeper) {
      return false;
    }
    const act = (op) => [{ op, code, owner: seat.id }];
    pushDecide(table, keeper.one, keeper.item, {
      options: [
        { text: '「' + nameOf(code) + '」 취소하고 밑에 두기 (소진)', manual: false, effects: act('weaknessUnder') },
        { text: '그대로 뽑기', manual: false, effects: act('weaknessGo') },
      ],
      left: 1,
    });
    log(table, '알림 — ' + seat.name + ': 기본 약점 「' + nameOf(code) + '」 — 「' + nameOf(keeper.item.code) + '」을(를) 쓸지 골라 주세요.');
    return true;
  }

  function effectWeaknessUnder(table, seat, item, effect) {
    const owner = table.seats[effect.owner];
    const host = zoneItem(seat, 'play', item.uid);
    const at = owner ? owner.hand.lastIndexOf(effect.code) : -1;
    if (host && at >= 0) {
      owner.hand.splice(at, 1);
      host.exhausted = true;
      host.attached = (host.attached || []).concat({ code: effect.code, owner: owner.id, hidden: true });
      autoLog(table, '「' + nameOf(host.code) + '」 — ' + owner.name + '의 「' + nameOf(effect.code) + '」을(를) 취소하고 밑에 두었어요.');
    }
  }

  function effectWeaknessGo(table, seat, item, effect) {
    const owner = table.seats[effect.owner];
    if (owner && owner.hand.includes(effect.code)) {
      revealWeakness(table, owner, effect.code, true);
    }
  }

  /* 밑에 약점을 둔 카드가 떠날 때(06_enemies shedAttached 가 먼저 부른다). */
  function weaknessesBack(table, host) {
    if (!autoOn(table) || !MKH.auto.hasCardRule(host.code, UNDER_RULE)) {
      return;
    }
    const back = (host.attached || []).filter((one) => table.seats[one.owner] && isWeakness(one.code));
    host.attached = (host.attached || []).filter((one) => !back.includes(one));
    back.forEach((one) => {
      const owner = table.seats[one.owner];
      owner.hand.push(one.code);
      autoLog(table, owner.name + ': 「' + nameOf(host.code) + '」 밑의 「' + nameOf(one.code) + '」을(를) 뽑아요.');
      revealWeakness(table, owner, one.code, true);
    });
  }

  /* ── 기만하는 악: n 이상 차로 성공할 판정이면 대신 자동 실패(손의 「손에 있는 동안: 차이 n 이상 성공이면 자동 실패」). ── */
  function winFlipper(table, seat, margin) {
    const rule =
      autoOn(table) &&
      heldRules(seat).find((one) => {
        const found = one.blocks.match(/^차이 (\d+) 이상 성공이면 자동 실패$/);
        return found && margin >= Number(found[1]);
      });
    return rule ? rule.code : '';
  }

  function dropFlipper(table, seat, result) {
    const at = result.flipped ? seat.hand.lastIndexOf(result.flipped) : -1;
    if (at >= 0) {
      autoLog(table, seat.name + ': 「' + nameOf(result.flipped) + '」 — 성공할 판정이 자동 실패가 됐어요.');
      dropFromHand(table, seat, at);
    }
  }

  /* 미고 고장: 탈것에 붙는 대신 탈것이 있는 장소에 — 그동안 거기 탈것은 [행동]으로 옮기지 못한다. */
  function vehicleJammed(table, vehicle) {
    const place = placeOf(table, vehicle.at);
    return ((place && place.attach) || []).some((one) => MKH.auto.hasCardRule(one.code || one, '여기 탑승물 행동 막기'));
  }

  /* 제시의 부탁: 참조 카드 밑(더미)의 적 하나를 보지 않고. */
  function effectPileRandomFoe(table, seat, item, effect) {
    const pile = pileOf(table, effect.pile);
    const [code] = shuffle(pile.filter((one) => isFoeCode(one, '')));
    if (!code) {
      log(table, '알림 — 「' + effect.pile + '」 더미에 적이 없어요.');
      return;
    }
    pile.splice(pile.indexOf(code), 1);
    autoLog(table, '「' + effect.pile + '」 더미에서 무작위로 「' + nameOf(code) + '」이(가) 나왔어요.');
    const foe = drawnEnemy(table, code, seat, true);
    if (foe && !foe.gone) {
      table.enemies.push(foe);
    }
  }

  function effectPayValue(table, seat, item, effect) {
    const place = placeOf(table, seat.at);
    const need = place ? clueCount(table, MKH.data.card(place.code) || {}) : 0;
    const have = standingSeats(table)
      .filter((one) => one.at === seat.at)
      .reduce((sum, one) => sum + one.clues, 0);
    if (!place || have < need) {
      log(table, '알림 — 여기 조사자들의 단서가 모자라요(인쇄된 단서 값 ' + need + ' · 가진 단서 ' + have + ').');
      return;
    }
    groupPay(table, place.uid, need);
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 같은 장소의 조사자들이 단서 ' + need + '을(를) 모아 냈어요.');
    runEffects(table, seat, item, effect.effects);
  }

  /* 암흑가의 연줄: 본 여섯 장에서 자원을 내는 만큼 하나씩. 다 고르면 덱을 섞는다. */
  function effectBuyFromTop(table, seat, item, effect) {
    const codes = effect.codes || seat.deck.slice(0, effect.count);
    const traits = effect.noted ? grizzledTraits(seat, item.code) : [];
    const fits = (code) => !traits.length || traits.some((trait) => sameTrait(code, trait));
    const good = seat.resources >= effect.cost ? Array.from(new Set(codes.filter(fits))) : [];
    const options = good.map((code) => ({
      text: '「' + nameOf(code) + '」 — 자원 ' + effect.cost,
      tile: { card: code, owner: seat.id },
      effects: [{ op: 'buyOne', code, codes, count: effect.count, cost: effect.cost, noted: effect.noted }],
    }));
    if (!effect.codes) {
      log(table, seat.name + ': 덱 맨 위 ' + codes.length + '장을 봤어요.');
    }
    if (!options.length) {
      autoLog(table, seat.name + ': ' + (effect.codes ? '더 가져올 카드가 없어' : '가져올 카드가 없어') + ' 덱을 섞었어요.');
      seat.deck = shuffle(seat.deck);
      return;
    }
    pushDecide(table, seat, item, {
      options: options
        .map((option) => Object.assign({ manual: false }, option))
        .concat({ text: '그만 — 덱 섞기', manual: false, effects: [{ op: 'mixDeck' }] }),
      left: 1,
    });
  }

  function effectBuyOne(table, seat, item, effect) {
    const at = seat.deck.indexOf(effect.code);
    if (at < 0 || seat.resources < effect.cost) {
      return;
    }
    seat.deck.splice(at, 1);
    seat.hand.push(effect.code);
    seat.resources -= effect.cost;
    autoLog(table, seat.name + ': 자원 ' + effect.cost + '을(를) 내고 「' + nameOf(effect.code) + '」을(를) 손으로 가져왔어요.');
    const codes = effect.codes.slice();
    codes.splice(codes.indexOf(effect.code), 1);
    effectBuyFromTop(table, seat, item, Object.assign({}, effect, { codes }));
  }

  function effectMixDeck(table, seat) {
    seat.deck = shuffle(seat.deck);
    autoLog(table, seat.name + ': 덱을 섞었어요.');
  }

  /* 이름 없는 것: 조사자 누구에게든 가장 가까운 장소. */
  Object.assign(PLACE_PICKS, {
    '조사자 가까운': (table, seat, pool) => {
      const map = distancesFrom(
        table,
        table.places.filter((place) => standingSeats(table).some((one) => one.at === place.uid)),
      );
      return topPlaces(pool, (place) => (map.has(place.uid) ? map.get(place.uid) : Infinity), true);
    },
  });

  Object.assign(ASSET_SUITS, {
    pickedHalfFill: (asset) => (asset.tokens || 0) < MKH.auto.startingUses(asset.code, 1),
  });

  Object.assign(IF_CHECKS, {
    heldTogether: (table, seat, cond) =>
      table.places.some((place) => {
        const here = standingSeats(table).filter((one) => one.at === place.uid);
        const keys = here.flatMap((one) => one.keys || []);
        return here.some((one) => one.play.some((item) => item.code === cond.code)) && cond.keys.every((key) => keys.includes(key));
      }),
  });

  Object.assign(COUNT_OF, {
    /* 뒤엉킨 길: 고른 장소까지 이어진 수. */
    '그 장소 거리': (table, seat, item) => {
      const here = placeOf(table, seat.at);
      return (here && distancesFrom(table, [here]).get(item.place)) || 0;
    },
    '내 장소 단서값': (table, seat) => clueCount(table, MKH.data.card((placeOf(table, seat.at) || {}).code) || {}),
  });

  Object.assign(CARD_EFFECTS, {
    farFromCard: effectFarFromCard,
    miniSwap: effectMiniSwap,
    miniSwapPair: effectMiniSwapPair,
    umbraSwap: effectUmbraSwap,
    umbraSwapPair: effectUmbraSwapPair,
    swapNextDraw: effectSwapNextDraw,
    secondThought: effectSecondThought,
    huntOwner: effectHuntOwner,
    pileRandomFoe: effectPileRandomFoe,
    pickedGone: picked((table, seat, enemy) => moveCard(table, { from: 'enemy', uid: enemy.uid }, 'gone')),
    payValue: effectPayValue,
    buyFromTop: effectBuyFromTop,
    buyOne: effectBuyOne,
    mixDeck: effectMixDeck,
    graveFoe: effectGraveFoe,
    graveFoeThat: effectGraveFoeThat,
    pickedConceal: picked((table, seat, enemy) => !enemy.shadow && conceal(table, enemy, seat)),
    drawAround: effectDrawAround,
    victoryUnder: effectVictoryUnder,
    victoryUnderThat: effectVictoryUnderThat,
    encToVictory: effectEncToVictory,
    encToVictoryThat: effectEncToVictoryThat,
    commitPick: effectCommitPick,
    commitPickAt: effectCommitPickAt,
    pickedHalfFill: effectPickedHalfFill,
    unfindClue: effectUnfindClue,
    traumaHeal: effectTraumaHeal,
    traumaLess: effectTraumaLess,
    exploreOn: effectExploreOn,
    classTithe: effectClassTithe,
    dropCode: effectDropCode,
    bondedPass: effectBondedPass,
    notePicked: effectNotePicked,
    weaknessUnder: effectWeaknessUnder,
    weaknessGo: effectWeaknessGo,
  });
