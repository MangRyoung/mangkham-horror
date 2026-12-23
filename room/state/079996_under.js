  /* ── 조각 079996_under.js — 장소 밑에 까는 카드: 나누기 · 뽑기 · 구하기 · 납치 ── */
  /* 12-22 10:50 망령 「차례대로 전부」(쓸쓸한 황야 · 아컴에 닥친 파멸 1부 · 연기 속 눈가림 · 피의 강 · 영면 · 수칙대로 · 책이 아니면 죽음을 · 흔적 없이 …):
     장소 밑 = place.under(카드 번호, 맨 앞이 맨 위), 적 밑 = enemy.attached 의 hidden, 납치 = 시나리오 더미 「납치된_카드」. 주인은 table.taken 에 적어 둔다. */
  const ABDUCTED = '납치된_카드';

  const typeOf = (code) => (MKH.data.card(code) || {}).type_code;
  const allUnder = (table) => table.places.flatMap((place) => place.under || []);

  function takeListed(table, code) {
    return takeAside(table, code) || takeFromPiles(table, code) || takeFromDeck(table, code);
  }

  /* 조사자의 덱 · 손에서 그 특성 카드를 모두(손에서 빠진 만큼 다시 뽑는다). */
  function takeFromSeat(table, source) {
    const seat = seatList(table).find((one) => source.codes.includes(one.code));
    if (!seat) {
      return [];
    }
    const fits = (code) => hasTraitCode(code, source.trait);
    const taken = seat.deck.filter(fits).concat(seat.hand.filter(fits));
    const lost = seat.hand.filter(fits).length;
    seat.deck = seat.deck.filter((code) => !fits(code));
    seat.hand = seat.hand.filter((code) => !fits(code)).concat(seat.deck.splice(0, lost));
    taken.forEach((code) => ownCard(table, code, seat.id));
    return taken;
  }

  const UNDER_TAKES = {
    enc: (table, source) => table.enc.deck.splice(0, source.count * (source.per ? table.order.length : 1)),
    pile: (table, source) => pileOf(table, source.name).splice(0, source.count),
    seat: takeFromSeat,
    aside: (table, source) => {
      const taken = table.aside.filter((code) => hasTraitCode(code, source.trait));
      table.aside = table.aside.filter((code) => !taken.includes(code));
      return taken;
    },
    codes: (table, source) => source.codes.filter((code) => takeListed(table, code)),
  };

  function ownCard(table, code, owner) {
    table.taken = (table.taken || []).concat({ code, owner });
  }

  /* 밑에 있던 조사자 카드의 주인(적어 둔 것이 없으면 fallback). */
  function disownCard(table, code, fallback) {
    const at = (table.taken || []).findIndex((one) => one.code === code);
    return at < 0 ? fallback : table.seats[table.taken.splice(at, 1)[0].owner] || fallback;
  }

  function spotPlaces(table, spots) {
    return table.places.filter((place) =>
      spots.all
        ? !spots.except.some((code) => sameCard(place.code, code))
        : spots.trait
          ? hasTrait(place, spots.trait)
          : spots.codes.some((code) => sameCard(place.code, code)),
    );
  }

  function layUnder(place, codes) {
    place.under = (place.under || []).concat(codes);
  }

  /* 장소 밑에 나누기: 모은 카드를 섞어 장소마다 한 장씩(장소가 하나면 통째로 한 더미). 남은 것은 「남으면」 자리, 없으면 따로 둔 카드로. */
  function stepDealUnder(table, step) {
    const places = spotPlaces(table, step.spots);
    const cards = shuffle(step.sources.flatMap((source) => UNDER_TAKES[source.from](table, source)));
    if (!places.length || !cards.length) {
      table.aside.push(...cards);
      log(table, '알림 — 장소 밑에 놓을 ' + (cards.length ? '장소' : '카드') + '를 찾지 못했어요. 시나리오 안내대로 손으로 해 주세요.');
      return;
    }
    const total = cards.length;
    if (places.length === 1) {
      layUnder(places[0], cards.splice(0));
    }
    do {
      places.forEach((place) => layUnder(place, cards.splice(0, 1)));
    } while (step.even && cards.length);
    const [rest] = step.rest ? spotPlaces(table, step.rest) : [];
    if (rest) {
      layUnder(rest, cards.splice(0));
    }
    table.aside.push(...cards);
    autoLog(table, '장소 밑에 뒷면으로 카드 ' + (total - cards.length) + '장을 놓았어요.');
  }

  /* 「장소 밑의 카드를 하나씩 공개해 재앙은 버리고 적은 그 장소에 출현」(피의 강 주요사건 뒷면). */
  function stepUnveilUnder(table) {
    table.places
      .filter((place) => (place.under || []).length)
      .forEach((place) => {
        place.under.splice(0).forEach((code) => putFromUnder(table, place, code));
      });
  }

  function putFromUnder(table, place, code) {
    const word = '「' + placeWord(place) + '」 밑의 「' + nameOf(code) + '」 — ';
    if (typeOf(code) === 'enemy') {
      const enemy = foeAt(table, code, place.uid);
      moveLog(table, word + '그 장소에 출현했어요.', code, { place });
      engageIfAlone(table, enemy);
      return;
    }
    const gone = typeOf(code) === 'treachery';
    (gone ? table.enc.discard : table.aside).push(code);
    moveLog(table, word + (gone ? '재앙이라 버렸어요.' : '따로 둔 카드로 꺼냈어요.'), code, { place });
  }

  function foeAt(table, code, at, engaged = '') {
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: false, at, engaged };
    table.enemies.push(enemy);
    return enemy;
  }

  function stepAsideUnder(table, step) {
    spotPlaces(table, step.spots).forEach((place) => {
      table.aside.push(...(place.under || []).splice(0));
    });
  }

  /* 「조사자마다 덱 맨 위 카드가 납치된다」. */
  function stepAbductTops(table) {
    standingSeats(table).forEach((seat) => effectAbductTop(table, seat, null, { count: 1 }));
  }

  /* 「한 명씩 돌아가며 따로 둔 ○○ 적을 다 떨어질 때까지 뽑는다」(대표만이면 대표 조사자가 모두). */
  function stepDrawAsideAll(table, step) {
    const seats = step.lead ? [table.seats[table.order[0]]] : standingSeats(table);
    const codes = shuffle(table.aside.filter((code) => traitsFit(code, step.traits)));
    codes.forEach((code, index) => {
      takeAside(table, code);
      drawThisFor(table, seats[index % seats.length], code);
    });
  }

  Object.assign(SETUP_STEPS, {
    drawAsideAll: stepDrawAsideAll,
    dealUnder: stepDealUnder,
    unveilUnder: stepUnveilUnder,
    asideUnder: stepAsideUnder,
    abductTops: stepAbductTops,
  });

  /* ── 카드 일 ── */
  const noUnder = (table) => log(table, '알림 — 이 장소 밑에 카드가 없어요.');

  /* 내 장소 밑의 맨 위(무작위면 아무) 카드 한 장을 꺼내 run 에. */
  function fromUnder(run, fits = () => true) {
    return (table, seat, item, effect) => {
      const pile = underMe(table, seat);
      const at = pile.findIndex(fits);
      if (at < 0) {
        noUnder(table);
        return;
      }
      run(table, seat, pile.splice(at, 1)[0], effect);
    };
  }

  function effectUnderMix(table, seat, item, effect) {
    const place = hereOf(table, item);
    if (place) {
      stepDealUnder(table, { sources: effect.sources, spots: { all: false, except: [], trait: '', codes: [place.code] } });
    }
  }

  function effectUnderDrawAll(table, seat) {
    const pile = underMe(table, seat).splice(0);
    if (!pile.length) {
      noUnder(table);
    }
    pile.forEach((code) => drawThisFor(table, seat, code));
  }

  function tellUnder(table, seat, place) {
    const [code] = place.under || [];
    if (!code) {
      noUnder(table);
      return;
    }
    autoLog(table, seat.name + ': 「' + placeWord(place) + '」 밑의 맨 위 카드를 봤어요 — 「' + nameOf(code) + '」.');
  }

  function effectUnderPeek(table, seat, item, effect) {
    const place = placeOf(table, seat.at);
    if (place) {
      tellUnder(table, seat, place);
    }
    if (place && effect.sink && (place.under || []).length > 1) {
      const code = place.under[0];
      askOne(
        table,
        seat,
        item,
        [
          { text: '「' + nameOf(code) + '」 맨 위에 그대로', tile: { card: code }, effects: [] },
          { text: '「' + nameOf(code) + '」 이 더미 맨 밑으로', tile: { card: code }, effects: [{ op: 'underSink', at: place.uid }] },
        ],
        '',
      );
    }
  }

  function effectUnderPeekAny(table, seat, item) {
    askOne(
      table,
      seat,
      item,
      table.places
        .filter((place) => (place.under || []).length)
        .map((place) => ({
          text: placeWord(place) + ' 밑의 카드 보기',
          tile: { place: place.uid },
          effects: [{ op: 'underPeekAt', at: place.uid }],
        })),
      '밑에 카드가 있는 장소가 없어요.',
    );
  }

  function effectUnderPass(table, seat, item, effect) {
    const from = placeOf(table, seat.at);
    const to = table.places.find((place) => effect.codes.some((code) => sameCard(place.code, code)));
    const moved = to && from ? drawRandom(from.under || [], effect.count) : [];
    if (!moved.length) {
      log(table, '알림 — ' + (to ? '이 장소 밑에 카드가 없어요.' : '옮길 장소가 판에 없어요.'));
      return;
    }
    layUnder(to, moved);
    autoLog(table, seat.name + ': 카드 ' + moved.length + '장을 「' + placeWord(to) + '」 밑으로 옮겼어요.');
  }

  function drawRandom(pile, count) {
    return Array.from({ length: Math.min(count, pile.length) }, () => pile.splice(Math.floor(Math.random() * pile.length), 1)[0]);
  }

  /* 「구한다」(흔적 없이): 조사자 카드는 주인의 손, 조우 카드는 뽑기, 이야기 자산은 승점 더미 — 「강제 이 카드 구해짐 뒤」가 있으면 그것을. */
  function rescueOne(table, seat, code) {
    const encounter = (MKH.data.card(code) || {}).encounter_code;
    if (!encounter) {
      const owner = disownCard(table, code, seat);
      owner.hand.push(code);
      moveLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 구했어요 — ' + owner.name + '의 손으로.', code, { seat: owner });
      return;
    }
    disownCard(table, code, seat);
    if (typeOf(code) !== 'asset') {
      drawThisFor(table, seat, code);
      return;
    }
    const own = MKH.auto.forced(code, RESCUED).length > 0;
    (own ? table.aside : table.victory).push(code);
    moveLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 구했어요' + (own ? '.' : ' — 승점 더미로.'), code, { seat });
    if (own) {
      runForced(table, seat, { code }, RESCUED);
    }
  }

  const RESCUED = '이 카드 구해짐 뒤';

  function effectUnderRescue(table, seat, item, effect) {
    const saved = drawRandom(underMe(table, seat), effect.count);
    if (!saved.length) {
      noUnder(table);
    }
    saved.forEach((code) => rescueOne(table, seat, code));
  }

  function abduct(table, code, owner) {
    pileOf(table, ABDUCTED).push(code);
    ownCard(table, code, owner.id);
    moveLog(table, '「' + nameOf(code) + '」이(가) 무언가에게 납치됐어요(시나리오 더미 「납치된 카드」).', code, { seat: owner });
  }

  /* 고른(또는 방금 한도에 닿은) 자산을 납치한다 — 조종하는 것 { owner, uid } · 장소에 놓인 것 { place, code }. */
  function effectAbductAsset(table, seat, item, effect) {
    const at = effect.event ? (table.event || {}).asset : table.pickedAsset;
    if (at && at.place) {
      abductLaid(table, seat, at);
      return;
    }
    const owner = at && table.seats[at.owner];
    const asset = owner && liftZoneItem(table, owner, 'play', at.uid);
    if (asset) {
      table.bag.push(...(asset.sealed || []));
      shedAttached(table, asset);
      abduct(table, asset.code, owner);
    }
  }

  const laidIndex = (place, code) => ((place || {}).attach || []).findIndex((entry) => (entry.code || entry) === code);

  function abductLaid(table, seat, at) {
    const place = placeOf(table, at.place);
    const index = laidIndex(place, at.code);
    if (index >= 0) {
      place.attach.splice(index, 1);
      abduct(table, at.code, seat);
    }
  }

  function effectAssetWin(table, seat, item, effect) {
    const at = table.pickedAsset;
    const owner = effect.all ? seat : at && table.seats[at.owner];
    const assets = owner ? owner.play.filter((asset) => (effect.all ? effect.codes.includes(asset.code) : asset.uid === at.uid)) : [];
    assets.forEach((asset) => {
      liftZoneItem(table, owner, 'play', asset.uid);
      shedAttached(table, asset);
      table.victory.push(asset.code);
      moveLog(table, owner.name + ': 「' + nameOf(asset.code) + '」을(를) 승점 더미에 놓았어요.', asset.code, { seat: owner });
    });
  }

  /* 조종하는 자산과 장소에 놓인 이야기 자산(목격자)을 함께 후보로. */
  function laidAssetSpots(table, seat, item, effect) {
    const here = effect.here && (hereOf(table, item) || placeOf(table, (seat || {}).at));
    const named = effect.codes || [];
    const fits = (code) => typeOf(code) === 'asset' && (named.length ? named.includes(code) : traitsFit(code, effect.traits));
    const near = (uid) => !effect.here || (here && here.uid === uid);
    const held = standingSeats(table)
      .filter((one) => near(one.at))
      .flatMap((one) => one.play.filter((asset) => fits(asset.code)).map((asset) => ({ code: asset.code, owner: one.id, uid: asset.uid })));
    const laid = table.places
      .filter((place) => near(place.uid))
      .flatMap((place) =>
        (place.attach || [])
          .map((entry) => entry.code || entry)
          .filter(fits)
          .map((code) => ({ code, place: place.uid })),
      );
    return effect.near ? nearSpots(table, seat, held.concat(laid)) : held.concat(laid);
  }

  /* 12-23 공포의 사육제 석판 「가장 가까운 무고한 축제 참가자」. */
  function nearSpots(table, seat, spots) {
    const map = distancesFrom(table, [placeOf(table, seat.at)].filter(Boolean));
    const steps = (at) => map.get(at.place || table.seats[at.owner].at) ?? Infinity;
    const least = Math.min(...spots.map(steps));
    return spots.filter((at) => steps(at) === least);
  }

  function effectLaidAsset(table, seat, item, effect) {
    const doing = (at) => ({ op: 'laidAssetDo', at, how: effect.how, by: effect.by });
    const spots = laidAssetSpots(table, seat, item, effect);
    if (effect.all) {
      spots.forEach((at) => effectLaidAssetDo(table, seat, item, doing(at)));
      return;
    }
    askOne(
      table,
      seat,
      item,
      spots.map((at) => ({ text: '「' + nameOf(at.code) + '」', tile: { card: at.code, owner: at.owner }, effects: [doing(at)] })),
      '고를 자산이 없어요.',
    );
  }

  function effectLaidAssetDo(table, seat, item, effect) {
    const { at, how } = effect;
    if (how === '납치') {
      const kept = table.pickedAsset;
      table.pickedAsset = at;
      effectAbductAsset(table, seat, item, {});
      if (kept) {
        table.pickedAsset = kept;
      } else {
        delete table.pickedAsset;
      }
      return;
    }
    const place = at.place && placeOf(table, at.place);
    const asset = place ? laidCard(place, laidIndex(place, at.code)) : zoneItem(table.seats[at.owner], 'play', at.uid);
    if (!asset) {
      return;
    }
    if (['소진', '준비'].includes(how)) {
      asset.exhausted = how === '소진';
      log(table, '「' + nameOf(at.code) + '」을(를) ' + how + '했어요.');
      return;
    }
    if (how === '단서') {
      asset.clues = Math.max(0, (asset.clues || 0) + effect.by);
      log(table, '「' + nameOf(at.code) + '」의 단서 ' + asset.clues + '개.');
      return;
    }
    if (how === '데려오기') {
      callLaid(table, seat, place, asset);
      return;
    }
    const hurt = { take: how === '피해' ? 'damage' : 'horror', by: effect.by };
    if (place) {
      hurtLaid(table, seat, place, asset, hurt);
      return;
    }
    hurtAsset(table, table.seats[at.owner], asset, hurt);
  }

  /* 장소에 놓인 자산의 피해 · 공포 — 한도에 닿으면 판을 떠난다(12-23: 전에는 쓰러져도 그대로 놓여 있었다). */
  function hurtLaid(table, seat, place, asset, hurt) {
    asset[hurt.take] = Math.max(0, (asset[hurt.take] || 0) + hurt.by);
    log(table, '「' + placeWord(place) + '」의 「' + nameOf(asset.code) + '」 — ' + TAKE_WORDS[hurt.take] + ' ' + asset[hurt.take] + '.');
    if (hurt.by > 0 && soakFull(asset)) {
      const goes = givenVictory(table, asset.code, true) ? '이 카드 승점 더미로' : '이 카드 버리기';
      runEffects(table, seat, { code: asset.code, place: place.uid, uid: '' }, MKH.auto.parseSteps(goes));
    }
  }

  /* 12-22 불안한 동맹 「에드윈 베넷을 준비시키고 내 장소로」: 장소에 놓인 자산을 내 장소로 옮긴다. */
  function callLaid(table, seat, from, asset) {
    const to = placeOf(table, seat.at);
    asset.exhausted = false;
    if (!from || !to || from === to) {
      return;
    }
    from.attach.splice(from.attach.indexOf(asset), 1);
    to.attach = (to.attach || []).concat(Object.assign(asset, { place: to.uid }));
    moveLog(table, '「' + nameOf(asset.code) + '」을(를) 「' + placeWord(to) + '」(으)로 옮겼어요.', asset.code, { seat });
  }

  /* 「A 와 B 가 이 장소에 있으면」(고귀한 유산): 묶음마다 그중 한 장이 내 장소에. 적힌 장소가 있으면 내가 그 장소에 있을 때만. */
  IF_CHECKS.assetsMet = (table, seat, cond) => {
    const here = placeOf(table, seat.at);
    if (!here || (cond.spots.length && !cond.spots.includes(here.code))) {
      return false;
    }
    const spots = laidAssetSpots(table, seat, {}, { here: true, codes: cond.groups.flat() });
    const ready = (at) => !(at.place ? laidCard(here, laidIndex(here, at.code)) : zoneItem(table.seats[at.owner], 'play', at.uid)).exhausted;
    return cond.groups.every((group) => spots.some((at) => group.includes(at.code) && (!cond.ready || ready(at))));
  };

  IF_CHECKS.laidClues = (table, seat, cond) =>
    table.places.some((place) => (place.attach || []).some((entry) => cond.codes.includes(entry.code) && (entry.clues || 0) > 0));

  /* 장소에 놓인 카드 한 장(소진 · 피해를 적어 둘 수 있게 늘 객체로, 어느 장소인지도). */
  function laidCard(place, index) {
    return place && (place.attach || [])[index] ? Object.assign(attachedEntry(place, index), { place: place.uid }) : null;
  }

  /* 12-22 시간을 넘나드는 계략 「납치된 [과학자] 자산을 구해 틴달로스에 소진된 채」. */
  function effectRescueHere(table, seat, item, effect) {
    const taken = Array.from(new Set(pileOf(table, ABDUCTED))).filter((code) => traitsFit(code, effect.traits));
    askOne(
      table,
      seat,
      item,
      taken.map((code) => ({ text: '「' + nameOf(code) + '」', tile: { card: code }, effects: [{ op: 'rescueLay', code, spent: effect.spent }] })),
      '구할 카드가 「납치된 카드」 더미에 없어요.',
    );
  }

  function effectRescueLay(table, seat, item, effect) {
    const pile = pileOf(table, ABDUCTED);
    const place = hereOf(table, item) || placeOf(table, seat.at);
    if (place && pile.includes(effect.code)) {
      pile.splice(pile.indexOf(effect.code), 1);
      place.attach = (place.attach || []).concat({ code: effect.code, exhausted: effect.spent, place: place.uid });
      moveLog(table, seat.name + ': 「' + nameOf(effect.code) + '」을(를) 구해 「' + placeWord(place) + '」에 놓았어요.', effect.code, { seat });
    }
  }

  /* 「내가 이동하면 그 장소의 [과학자] 자산을 몇이든 함께」: 떠난 장소에 놓인 자산을 지금 내 장소로. */
  function effectBringLaid(table, seat, item, effect) {
    const from = placeOf(table, eventOf(table).from);
    const codes = ((from || {}).attach || []).map((entry) => entry.code || entry).filter((code) => traitsFit(code, effect.traits));
    if (!codes.length) {
      return;
    }
    const bring = (list) => ({ op: 'bringThese', from: from.uid, codes: list });
    const options = codes.map((code) => ({ text: '「' + nameOf(code) + '」만', tile: { card: code }, effects: [bring([code])] }));
    const all = codes.length > 1 ? [{ text: '모두 함께', effects: [bring(codes)] }] : [];
    askOne(table, seat, item, all.concat(options, { text: '두고 가기', effects: [{ op: 'ignoreNote', why: '두고 갔어요' }] }), '');
  }

  function effectBringThese(table, seat, item, effect) {
    const from = placeOf(table, effect.from);
    const to = placeOf(table, seat.at);
    if (!from || !to) {
      return;
    }
    effect.codes.forEach((code) => {
      const card = laidCard(from, laidIndex(from, code));
      if (card) {
        from.attach.splice(from.attach.indexOf(card), 1);
        to.attach = (to.attach || []).concat(Object.assign(card, { place: to.uid }));
        moveLog(table, '「' + nameOf(code) + '」이(가) ' + seat.name + '과(와) 함께 「' + placeWord(to) + '」(으)로 갔어요.', code, { seat });
      }
    });
  }

  /* 「이야기 자산이 쓰러지려 하면 대신 납치」하는 장이 나와 있으면 버리지 않고 그 장에 맡긴다. */
  function threadTakesFallen(table, code) {
    const story = Boolean((MKH.data.card(code) || {}).encounter_code);
    return story && autoOn(table) && threadsNow(table).some((one) => MKH.auto.forced(one, '자산 쓰러짐 뒤').length > 0);
  }

  function effectAbductTop(table, seat, item, effect) {
    seat.deck.splice(0, effect.count).forEach((code) => abduct(table, code, seat));
  }

  function hideOn(enemy, codes) {
    enemy.attached = (enemy.attached || []).concat(codes.map((code) => ({ code, owner: '', hidden: true })));
  }

  const hiddenOn = (enemy) => (enemy.attached || []).filter((one) => one.hidden);

  function dropHidden(enemy, gone) {
    enemy.attached = enemy.attached.filter((one) => !gone.includes(one));
  }

  /* 「뒤집어(토큰 · 붙은 카드를 버리고) 그 장소 밑에, 조우 덱 맨 위 카드와 함께」(줄리아 스턴). */
  const effectFoeUnder = picked((table, seat, enemy, effect) => {
    const place = placeOf(table, enemy.at);
    if (!place) {
      return;
    }
    const code = MOVE_FROM.enemy(table, { uid: enemy.uid });
    layUnder(place, shuffle([code].concat(table.enc.deck.splice(0, effect.count))));
    moveLog(table, '「' + nameOf(code) + '」을(를) 뒤집어 「' + placeWord(place) + '」 밑에 놓았어요.', code, { place });
  });

  const effectUnderToFoe = picked((table, seat, enemy, effect) => {
    const taken = drawRandom((placeOf(table, enemy.at) || {}).under || [], effect.count);
    hideOn(enemy, taken);
    if (taken.length) {
      autoLog(table, '「' + nameOf(enemy.code) + '」에 그 장소 밑의 카드 ' + taken.length + '장이 뒷면으로 붙었어요.');
    }
  });

  const effectFoeOntoFoe = picked((table, seat, enemy, effect) => {
    const host = table.enemies.find((one) => one !== enemy && effect.codes.some((code) => sameCard(one.code, code)));
    if (!host) {
      log(table, '알림 — 붙일 「' + nameOf(effect.codes[0]) + '」이(가) 판에 없어요.');
      return;
    }
    hideOn(host, [MOVE_FROM.enemy(table, { uid: enemy.uid })]);
    moveLog(table, '「' + nameOf(enemy.code) + '」이(가) 뒤집혀 「' + nameOf(host.code) + '」에 붙었어요.', enemy.code);
  });

  const effectFoeUnderSpawn = picked((table, seat, enemy) => {
    const [one] = shuffle(hiddenOn(enemy).slice());
    if (!one) {
      log(table, '알림 — 「' + nameOf(enemy.code) + '」 밑에 뒷면 카드가 없어요.');
      return;
    }
    dropHidden(enemy, [one]);
    const foe = foeAt(table, one.code, enemy.at);
    moveLog(table, '「' + nameOf(enemy.code) + '」 밑의 「' + nameOf(one.code) + '」이(가) 그 장소에 출현했어요.', one.code);
    engageIfAlone(table, foe);
  });

  /* 이 적(쓰러진 뒤면 붙어 있던 카드는 이미 버린 더미에 있다)의 밑 카드를 게임에서 뺀다. */
  function effectFoeUnderPurge(table, seat, item, effect) {
    const enemy = item.uid && table.enemies.find((one) => one.uid === item.uid);
    const gone = enemy ? shuffle(hiddenOn(enemy).slice()).slice(0, effect.count) : [];
    if (gone.length) {
      dropHidden(enemy, gone);
      autoLog(table, '「' + nameOf(enemy.code) + '」 밑의 카드 ' + gone.length + '장을 게임에서 뺐어요.');
    }
  }

  Object.assign(CARD_EFFECTS, {
    underMix: effectUnderMix,
    underDrawAll: effectUnderDrawAll,
    underWin: fromUnder((table, seat, code) => {
      table.victory.push(code);
      moveLog(table, seat.name + ': 장소 밑의 「' + nameOf(code) + '」을(를) 승점 더미에 놓았어요.', code, { seat });
    }),
    underPeek: effectUnderPeek,
    underSink: (table, seat, item, effect) => {
      const pile = (placeOf(table, effect.at) || {}).under || [];
      pile.push(...pile.splice(0, 1));
      log(table, seat.name + ': 본 카드를 그 더미 맨 밑으로 보냈어요.');
    },
    underPeekAny: effectUnderPeekAny,
    underPeekAt: (table, seat, item, effect) => tellUnder(table, seat, placeOf(table, effect.at)),
    underPass: effectUnderPass,
    underToDeck: fromUnder(
      (table, seat, code) => {
        if (mixBarred(table, seat, [code])) {
          underMe(table, seat).unshift(code);
          return;
        }
        disownCard(table, code, seat);
        seat.deck = shuffle(seat.deck.concat(code));
        moveLog(table, seat.name + ': 장소 밑의 「' + nameOf(code) + '」을(를) 덱에 섞었어요.', code, { seat });
      },
      (code) => !(MKH.data.card(code) || {}).encounter_code,
    ),
    underFoe: fromUnder(
      (table, seat, code) => {
        foeAt(table, code, seat.at, seat.id);
        moveLog(table, seat.name + ': 장소 밑의 「' + nameOf(code) + '」이(가) 드러나 교전했어요.', code, { seat });
      },
      (code) => typeOf(code) === 'enemy',
    ),
    underRescue: effectUnderRescue,
    abductAsset: effectAbductAsset,
    abductTop: effectAbductTop,
    assetWin: effectAssetWin,
    laidAsset: effectLaidAsset,
    laidAssetDo: effectLaidAssetDo,
    rescueHere: effectRescueHere,
    rescueLay: effectRescueLay,
    bringLaid: effectBringLaid,
    bringThese: effectBringThese,
    foeUnder: effectFoeUnder,
    underToFoe: effectUnderToFoe,
    foeOntoFoe: effectFoeOntoFoe,
    foeUnderSpawn: effectFoeUnderSpawn,
    foeUnderPurge: effectFoeUnderPurge,
  });

  Object.assign(COUNT_OF, {
    '장소 밑 카드': (table) => allUnder(table).length,
    '내 장소 밑 카드': (table, seat) => underMe(table, seat).length,
    '납치된 카드': (table) => pileOf(table, ABDUCTED).length + allUnder(table).length,
  });

  TAILED_COUNTS.unshift([
    /^적 밑 카드 (\S+)$/,
    (table, seat, found) =>
      Math.max(0, ...table.enemies.filter((enemy) => found[1].split('|').includes(enemy.code)).map((enemy) => hiddenOn(enemy).length)),
  ]);

  STEP_GUARD_CHECKS.noTraitFoe = (table, step) => !table.enemies.some((enemy) => hasTraitCode(enemy.code, step.noTraitFoe));
  IF_CHECKS.pickedOver = (table) => hiddenOn(targetEnemy(table) || {}).length > 0;
  IF_CHECKS.eventStory = (table) => eventCodes(table).some((code) => Boolean((MKH.data.card(code) || {}).encounter_code));
