  /* ── 조각 079999_yonder.js — 둘째 조우 덱(혼령계) · 판의 카드 쪽으로 걷고 붙이기 · 붙은 자산 · 남은 재앙과 적의 일(구문 01_effects_world_yonder) ── */
  /* 12-22 10:50 망령 「차례대로 전부」. 둘째 조우 덱은 시나리오 더미 하나(pile.trait 가 있는 것 — codes = 덱, gone = 그 버린 더미)라 판 구석의 더미에서 손으로도 다룬다.
     그 특성 장소에 선 조사자가 조우 카드를 뽑으면 이 덱에서 뽑고, 버린 카드는 조작 끝에 특성으로 갈라 놓는다(sweepSecond). */
  function secondDeck(table) {
    return (table.piles || []).find((pile) => pile.trait) || null;
  }

  function usesSecond(table, seat) {
    const pile = secondDeck(table);
    const here = seat && placeOf(table, seat.at);
    return Boolean(pile && !pile.swapped && here && hasTrait(here, pile.trait));
  }

  /* 하는 동안만 조우 덱 · 버린 더미를 둘째 것으로 바꿔 끼운다. */
  function inSecond(table, run) {
    const pile = secondDeck(table);
    if (!pile || pile.swapped) {
      return run();
    }
    const main = table.enc;
    const asked = (table.decides || []).slice();
    const kept = { deck: main.deck, discard: main.discard };
    Object.assign(main, { deck: pile.codes, discard: pile.gone || [] });
    Object.assign(pile, { swapped: true, last: true });
    const result = run();
    Object.assign(pile, { codes: main.deck, gone: main.discard, swapped: false });
    Object.assign(main, kept);
    /* 그 덱의 일을 하다 생긴 결정은 고를 때도 그 덱으로(chooseDecide). */
    (table.decides || []).filter((one) => !asked.includes(one)).forEach((one) => (one.second = true));
    sweepSecond(table);
    return result;
  }

  function sweepSecond(table) {
    const pile = secondDeck(table);
    if (!pile || pile.swapped) {
      return;
    }
    const mine = (code) => hasTraitCode(code, pile.trait);
    const own = pile.own || [];
    const gone = pile.gone || [];
    const back = gone.filter((code) => !mine(code) && !own.includes(code));
    pile.gone = gone.filter((code) => !back.includes(code)).concat(table.enc.discard.filter(mine));
    table.enc.discard = table.enc.discard.filter((code) => !mine(code)).concat(back);
  }

  function effectInSecondDeck(table, seat, item, effect) {
    inSecond(table, () => runEffects(table, seat, item, effect.effects));
  }

  /* 둘째 조우 덱도 비면 버린 더미가 새 덱이 되고, 둘 다 비었으면 한 장은 섞어 넣지 못한다(026 mixBarred 와 같은 규칙). */
  function secondBarred(table, home, deck, gone, code) {
    if (!home[deck].length) {
      home[deck] = shuffle((home[gone] || []).splice(0));
    }
    if (!home[deck].length) {
      noteLog(table, '알림 — 둘째 조우 덱에 카드가 한 장도 없어 「' + nameOf(code) + '」을(를) 섞어 넣지 못해요(FAQ 1.13).');
    }
    return !home[deck].length;
  }

  function effectSelfToSecond(table, seat, item, effect) {
    const pile = secondDeck(table);
    const spot = cardSpot(table, item);
    if (!pile || !spot) {
      lostSelf(table, item);
      return;
    }
    const [home, deck, gone] = pile.swapped ? [table.enc, 'deck', 'discard'] : [pile, 'codes', 'gone'];
    if (effect.mix && secondBarred(table, home, deck, gone, item.code)) {
      return;
    }
    LEAVE_SELF[spot.kind](table, spot);
    if (effect.mix) {
      home[deck] = shuffle(home[deck].concat(item.code));
    } else {
      home[gone] = (home[gone] || []).concat(item.code);
      pile.own = Array.from(new Set((pile.own || []).concat(item.code)));
    }
    const where = pile.name.replace(/_/g, ' ') + (effect.mix ? '에 섞었어요.' : '의 버린 더미에 놓았어요.');
    moveLog(table, '「' + nameOf(item.code) + '」을(를) ' + where, item.code);
  }

  /* 세팅: 조우 덱에서 그 특성의 카드를 모두 빼고, 따로 둔 카드 중 적힌 세트의 그 특성 적 · 재앙(양면 카드는 빼고)도 모아 둘째 조우 덱으로. */
  function stepSecondDeck(table, step) {
    const mine = (code) => hasTraitCode(code, step.trait);
    const waiting = (code) => {
      const card = MKH.data.card(code) || {};
      return mine(code) && step.sets.includes(card.encounter_code) && ['enemy', 'treachery'].includes(card.type_code) && !otherFace(code);
    };
    const codes = table.enc.deck.filter(mine).concat(table.aside.filter(waiting));
    table.enc.deck = table.enc.deck.filter((code) => !mine(code));
    table.aside = table.aside.filter((code) => !waiting(code));
    table.piles = (table.piles || [])
      .filter((pile) => pile.name !== step.name)
      .concat({ name: step.name, codes: shuffle(codes), gone: [], trait: step.trait });
    log(table, '「' + step.name.replace(/_/g, ' ') + '」 ' + codes.length + '장을 따로 만들었어요 — 그 특성 장소의 조사자는 여기서 뽑아요.');
  }

  function stepSecondMix(table, step) {
    const pile = secondDeck(table);
    if (!pile) {
      return;
    }
    const added = step.sets.flatMap((set) => takeAsideSet(table, set));
    pile.codes = shuffle(pile.codes.concat(added, pile.gone || []));
    pile.gone = [];
    log(table, '「' + pile.name.replace(/_/g, ' ') + '」에 버린 더미' + (added.length ? '와 따로 둔 ' + added.length + '장' : '') + '을 섞었어요.');
  }

  /* 뒤집힌 이야기 카드를 다시 적으로(이단자 ↔ 원혼의 미련): 그 카드를 가진 조사자와 교전한 채. */
  function turnToFoe(table, holder, card, half) {
    const code = otherFace(card.code);
    if (!code) {
      return;
    }
    removeFromZones(holder, card);
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: false, at: holder.at, engaged: holder.id };
    table.enemies.push(enemy);
    enemy.damage = half ? Math.ceil(enemyHealth(table, MKH.data.card(code), enemy) / 2) : 0;
    moveLog(table, holder.name + ': 「' + nameOf(card.code) + '」을(를) 「' + nameOf(code) + '」 면으로 뒤집었어요.', code, { seat: holder });
  }

  function effectThreatToFoe(table, seat, item, effect) {
    const options = seatList(table).flatMap((holder) =>
      holder.threat
        .filter((card) => effect.codes.includes(card.code))
        .map((card) => ({
          text: nameOf(card.code) + ' — ' + holder.name,
          tile: { card: card.code, owner: holder.id },
          effects: [{ op: 'turnThreat', holder: holder.id, uid: card.uid, half: effect.half }],
        })),
    );
    askOne(table, seat, item, options, '판에 그 카드가 없어요.');
  }

  /* ── 판의 카드가 있는 곳(누가 조종하든 · 장소에 놓였든 · 적에 붙었든 · 탑승물이든) ── */
  function homesOf(table, codes) {
    const fits = (card) => codes.includes(card.code || card);
    const held = seatList(table).flatMap((seat) =>
      seat.play
        .concat(seat.threat)
        .filter(fits)
        .map((card) => ({ place: seat.at, lift: () => removeFromZones(seat, card) })),
    );
    const laid = table.places
      .concat(table.enemies)
      .flatMap((host) =>
        (host.attach || host.attached || [])
          .filter(fits)
          .map((card) => ({ place: host.at || host.uid, host, lift: () => dropAttachment(host, card) })),
      );
    const rides = (table.vehicles || []).filter(fits).map((ride) => ({ place: ride.at, lift: () => {} }));
    return held.concat(laid, rides);
  }

  function dropAttachment(host, card) {
    const list = host.attach ? 'attach' : 'attached';
    host[list] = host[list].filter((one) => one !== card);
  }

  function effectCardOntoFoe(table, seat, item, effect) {
    const enemy = selfHost(table, item);
    const home = enemy && homesOf(table, effect.codes).find((one) => one.place === enemy.at && one.host !== enemy);
    if (!home) {
      return;
    }
    home.lift();
    enemy.attached = (enemy.attached || []).concat({ code: effect.codes[0], owner: '' });
    moveLog(table, '「' + nameOf(effect.codes[0]) + '」을(를) 「' + nameOf(enemy.code) + '」에 붙였어요.', effect.codes[0]);
  }

  /* 장소에 붙은 카드가 걷는다(저편으로부터의 안개): 갈 수 있는 길이 여럿이면 고른다. */
  function effectAttachedWalk(table, seat, item, effect) {
    const from = placeOf(table, item.place);
    const goals = from ? placesByRules(table, seat, item, effect.rules).map((place) => place.uid) : [];
    if (!from || goals.includes(from.uid)) {
      return;
    }
    askOne(
      table,
      seat || seatList(table)[0],
      item,
      stepsToward(table, from, goals).map((place) => ({
        text: placeWord(place),
        tile: { place: place.uid },
        effects: [{ op: 'attachedTo', from: from.uid, to: place.uid }],
      })),
      '옮겨 갈 장소가 없어요.',
    );
  }

  function effectAttachedTo(table, seat, item, effect) {
    const from = placeOf(table, effect.from);
    const to = placeOf(table, effect.to);
    const card = from && (from.attach || []).find((one) => (one.code || one) === item.code);
    if (card && to) {
      dropAttachment(from, card);
      to.attach = (to.attach || []).concat(card);
      moveLog(table, '「' + nameOf(item.code) + '」이(가) 「' + placeWord(to) + '」(으)로 옮겨 갔어요.', item.code, { place: to });
    }
  }

  /* 자산에 붙은 카드의 일 — item.uid 는 그 자산(turnEndForced 가 넘긴다). */
  function effectHostAsset(table, seat, item, effect) {
    const uid = item.host || item.uid;
    const owner = seatList(table).find((one) => zoneItem(one, 'play', uid));
    const asset = owner && zoneItem(owner, 'play', uid);
    if (!asset) {
      lostSelf(table, item);
    } else if (effect.to === '준비') {
      asset.exhausted = false;
      autoLog(table, '「' + nameOf(asset.code) + '」 — 준비(「' + nameOf(item.code) + '」).');
    } else if (effect.to) {
      leaveZone(table, owner, 'play', asset.uid, effect.to === '손으로');
    } else {
      asset[effect.take] = (asset[effect.take] || 0) + effect.by;
      autoLog(
        table,
        '「' + nameOf(asset.code) + '」 — ' + (effect.take === 'damage' ? '피해' : '공포') + ' ' + effect.by + '(「' + nameOf(item.code) + '」).',
      );
    }
  }

  /* ── 그 밖의 일 ── */
  function effectWeakHome(table, seat) {
    const weak = seat.discard.filter(isWeakness);
    if (weak.length && !mixBarred(table, seat, weak)) {
      seat.discard = seat.discard.filter((code) => !isWeakness(code));
      seat.deck = shuffle(seat.deck.concat(weak));
      autoLog(table, seat.name + ': 버린 더미의 약점 ' + weak.length + '장을 덱에 섞었어요.');
    }
  }

  function effectTrailClear(table) {
    const { from, place } = table.event || {};
    const walls = from && place ? barrierBetween(table, from, place) : 0;
    if (walls) {
      setBarrier(table, from, place, -walls);
      autoLog(table, '지나온 길의 방벽 ' + walls + '개를 치웠어요.');
    }
  }

  /* 칼리드: 다른 정예 아닌 적 · 민간인을 이어진 장소에 하나씩 돌아가며 — 어디로 갈지 바꾸고 싶으면 판에서 끌어 옮긴다. */
  function effectScatterHere(table, seat, item) {
    const here = hereOf(table, item);
    const around = here ? shuffle(neighbors(table, here)) : [];
    if (!around.length) {
      return;
    }
    let turn = 0;
    const next = () => around[turn++ % around.length];
    const foes = table.enemies.filter((enemy) => enemy.at === here.uid && enemy.uid !== item.uid && !isElite(enemy));
    foes.forEach((enemy) => putFoe(table, enemy, next().uid));
    const people = here.civilians || 0;
    Array.from({ length: people }).forEach(() => {
      const place = next();
      place.civilians = (place.civilians || 0) + 1;
    });
    here.civilians = 0;
    if (foes.length || people) {
      autoLog(table, '「' + placeWord(here) + '」의 적 ' + foes.length + ' · 민간인 ' + people + '을(를) 이어진 장소에 고르게 옮겼어요.');
    }
  }

  /* 눈사태: 1~4층이면 바로 아래로, 새 층만큼 판정, 실패하면 되풀이. */
  const SLIDE_TOP = 4;
  function effectSlideTest(table, seat, item, effect) {
    const here = placeOf(table, seat.at);
    const level = levelOf(table, here);
    const below = here && table.places.find((place) => place.col === here.col && place.row === here.row + 1);
    if (below && level >= 1 && level <= SLIDE_TOP) {
      walkSeat(table, seat, below.uid);
    }
    if (!below || seat.at !== below.uid) {
      runEffects(table, seat, item, effect.again ? [] : effect.none);
      return;
    }
    const again = { op: 'failDo', effects: [Object.assign({}, effect, { again: true })] };
    runEffects(table, seat, item, MKH.auto.parseEffects('판정 ' + effect.skill + ' ' + levelOf(table, below)).concat(again));
  }

  /* 쓰러질 때 장소에 내려놓인 열쇠(shedKeys 가 적어 둔 것)만 — 그 장소에 전부터 있던 열쇠는 두고. */
  function effectKeysFallen(table, seat, item) {
    const fallen = table.fallenKeys;
    const place = fallen && fallen.foe === item.code && placeOf(table, fallen.place);
    if (!place) {
      return;
    }
    const taken = fallen.keys.filter((key) => (place.keys || []).includes(key));
    taken.forEach((key) => place.keys.splice(place.keys.indexOf(key), 1));
    table.fallenKeys = null;
    seat.keys = (seat.keys || []).concat(taken);
    if (taken.length) {
      autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」의 열쇠(' + taken.join(' · ') + ')를 가져왔어요.');
    }
  }

  function effectKeySpendOne(table, seat, item) {
    const keys = Array.from(new Set(seat.keys || []));
    askOne(
      table,
      seat,
      item,
      keys.map((key) => ({ text: '열쇠 ' + koreanWord(key), effects: [{ op: 'keyLay', key, count: 1, gone: true }] })),
      '가진 열쇠가 없어요.',
    );
  }

  Object.assign(CARD_EFFECTS, {
    inSecondDeck: effectInSecondDeck,
    selfToSecond: effectSelfToSecond,
    threatToFoe: effectThreatToFoe,
    turnThreat: (table, seat, item, effect) => {
      const holder = table.seats[effect.holder];
      const card = holder && zoneItem(holder, 'threat', effect.uid);
      if (card) {
        turnToFoe(table, holder, card, effect.half);
      }
    },
    selfTurnFoe: (table, seat, item) => {
      const spot = selfSpot(table, item);
      if (spot && spot.kind === 'seat') {
        turnToFoe(table, spot.seat, spot.card, false);
      } else {
        lostSelf(table, item);
      }
    },
    cardOntoFoe: effectCardOntoFoe,
    attachedWalk: effectAttachedWalk,
    attachedTo: effectAttachedTo,
    hostAsset: effectHostAsset,
    thatMarksSet: thatPlace((table, seat, place, effect) => {
      tellMarked(seat, place, effect.count - (place.marks || 0));
      place.marks = effect.count;
      autoLog(table, '「' + placeWord(place) + '」 — ' + markWord(table, place) + ' ' + effect.count + '개로 맞췄어요.');
    }),
    weakHome: effectWeakHome,
    trailClear: effectTrailClear,
    atEventPlace: (table, seat, item, effect) => {
      const place = (table.event || {}).place;
      if (place) {
        runEffects(table, seat, Object.assign({}, item, { place }), effect.effects);
      }
    },
    scatterHere: effectScatterHere,
    slideTest: effectSlideTest,
    keySpendOne: effectKeySpendOne,
    keyOntoSelf: onSelfFoe((table, seat, enemy, effect) => {
      enemy.keys = (enemy.keys || []).concat(effect.key);
      autoLog(table, '「' + nameOf(enemy.code) + '」 위에 ' + effect.key + ' 열쇠를 놓았어요.');
    }),
    keysFallen: effectKeysFallen,
  });
  Object.assign(SETUP_STEPS, { secondDeck: stepSecondDeck, secondMix: stepSecondMix });

  Object.assign(IF_CHECKS, {
    cardWithMe: (table, seat, cond, item) => {
      const here = hereOf(table, item);
      return Boolean(here) && homesOf(table, cond.codes).some((one) => one.place === here.uid);
    },
    fromSecond: (table) => Boolean((secondDeck(table) || {}).last),
    sharesTrait: (table, seat, cond, item) => {
      const here = hereOf(table, item);
      const mine = seat && placeOf(table, seat.at);
      const traits = String((mine && (MKH.data.card(mine.code) || {}).traits_en) || '')
        .split(/\.\s*/)
        .filter(Boolean);
      return Boolean(here) && traits.some((trait) => hasTrait(here, trait.replace(/ /g, '_')));
    },
    eventTrait: (table, seat, cond) => {
      const place = placeOf(table, (table.event || {}).place);
      return Boolean(place) && hasTrait(place, cond.trait);
    },
    thatFlooded: (table, seat, cond, item) => ((placeOf(table, item.place) || {}).flood || 0) > 0,
  });

  /* 뇌리를 떠나지 않는 기억(손 카드마다 버린 더미에 같은 카드) · 예기치 않은 변신(그 자산의 아이콘). */
  Object.assign(COUNT_OF, {
    '손과 버린 더미 겹침': (table, seat) => seat.hand.filter((code) => seat.discard.some((other) => nameOf(other) === nameOf(code))).length,
    '고른 자산 정신 아이콘': (table) => assetIcons(table, ['willpower', 'intellect']),
    '고른 자산 몸 아이콘': (table) => assetIcons(table, ['combat', 'agility']),
  });

  function assetIcons(table, skills) {
    const at = table.pickedAsset;
    const asset = at && zoneItem(table.seats[at.owner], 'play', at.uid);
    const card = (asset && MKH.data.card(asset.code)) || {};
    return skills.reduce((sum, skill) => sum + (card['skill_' + skill] || 0), 0);
  }
