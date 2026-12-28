  /* ── 조각 079999_zzzzzzzzzzzzleft5.js — 알림만 띄우던 카드의 일 둘째 묶음: 나눠 받기 · 함께 쓰는 비용 깎기 · 창 열기 · 길 · 순찰(구문 js/auto 01_effects_world_zzzzzzzmore5) ── */
  /* 12-23 22:03 망령 「알림만 띄우는 요소 더 자동화 할만한건 없고?」 — 둘째 묶음. */

  /* ── 카드가 정한 대로 나눠 받기 ── */
  const roomOf = (asset, field) => soakLimit(asset, field) - (asset[field] || 0);

  /* 이번 1을 받을 수 있는 자리: 빈 글 = 조사자 자신, 그 밖은 자산의 uid. */
  function splitSpots(seat, field, how, got) {
    const assets = seat.play.filter((asset) => roomOf(asset, field) > 0).map((asset) => asset.uid);
    if (how === '자산 먼저') {
      return assets.length ? assets : [''];
    }
    const all = [''].concat(assets);
    const least = Math.min(...all.map((uid) => got[uid] || 0));
    return how === '고르게' ? all.filter((uid) => (got[uid] || 0) === least) : all;
  }

  /* 고를 것 없이 자리마다 하나씩 돌아가나. */
  function splitPlain(seat, spots, effect, left) {
    const space = seat.play.reduce((sum, asset) => sum + Math.max(0, roomOf(asset, effect.field)), 0);
    return spots.length === 1 || (effect.how === '고르게' && spots.length <= left) || (effect.how === '자산 먼저' && space <= left);
  }

  function splitTake(seat, uid, field) {
    const taker = uid ? zoneItem(seat, 'play', uid) : seat;
    taker[field] = (taker[field] || 0) + 1;
  }

  function effectSplitHurt(table, seat, item, effect) {
    const count = effect.count || (table.test ? shortfall(table) : 0);
    seat.dealt = (seat.dealt || 0) + 1;
    splitOn(table, seat, item, { field: effect.field, how: effect.how, left: count, got: {} });
  }

  function splitOn(table, seat, item, effect) {
    const got = Object.assign({}, effect.got);
    let { left } = effect;
    while (left > 0) {
      const spots = splitSpots(seat, effect.field, effect.how, got);
      if (!splitPlain(seat, spots, effect, left)) {
        askSplit(table, seat, item, Object.assign({}, effect, { left, got }), spots);
        return;
      }
      spots.forEach((uid) => {
        splitTake(seat, uid, effect.field);
        got[uid] = (got[uid] || 0) + 1;
      });
      left -= spots.length;
    }
    splitDone(table, seat, item, effect, got);
  }

  function askSplit(table, seat, item, effect, spots) {
    const word = TAKE_WORDS[effect.field] + ' 1 (' + effect.left + ' 남음)';
    const options = spots.map((uid) => {
      const asset = uid && zoneItem(seat, 'play', uid);
      return {
        text: (asset ? '「' + nameOf(asset.code) + '」' : seat.name) + ' — ' + word,
        tile: asset ? { card: asset.code, owner: seat.id } : { who: seat.id },
        effects: [Object.assign({}, effect, { op: 'splitStep', uid })],
      };
    });
    askOne(table, seat, item, options, '');
  }

  function effectSplitStep(table, seat, item, effect) {
    if (effect.uid && !zoneItem(seat, 'play', effect.uid)) {
      splitOn(table, seat, item, effect);
      return;
    }
    seat.dealt = (seat.dealt || 0) + 1;
    splitTake(seat, effect.uid, effect.field);
    const got = Object.assign({}, effect.got, { [effect.uid]: (effect.got[effect.uid] || 0) + 1 });
    splitOn(table, seat, item, { field: effect.field, how: effect.how, left: effect.left - 1, got });
  }

  function splitDone(table, seat, item, effect, got) {
    const parts = Object.keys(got).map((uid) => (uid ? '「' + nameOf((zoneItem(seat, 'play', uid) || {}).code) + '」' : seat.name) + ' ' + got[uid]);
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — ' + TAKE_WORDS[effect.field] + ' ' + parts.join(' · ') + '.');
    if (effect.how === '버틴 자산은 덱에') {
      seat.play.filter((asset) => got[asset.uid] && !soakFull(asset)).forEach((asset) => assetToDeck(table, seat, asset));
    }
  }

  /* 자산을 주인의 덱에 섞기(덱이 비었으면 공식대로 그 자리에 남는다). */
  function assetToDeck(table, seat, asset) {
    const owner = table.seats[asset.home] || seat;
    if (mixBarred(table, owner, [asset.code])) {
      return;
    }
    const held = owner.hand.length;
    leaveZone(table, seat, 'play', asset.uid, true);
    if (owner.hand.length > held) {
      owner.deck = shuffle(owner.deck.concat(owner.hand.splice(held)));
      autoLog(table, owner.name + ': 「' + nameOf(asset.code) + '」을(를) 덱에 섞었어요.');
    }
  }

  /* 그 카드(그늘 수확자)의 충전을 판정 차이만큼 덜고, 던 만큼 피해와 공포를 반씩 — 홀수면 어느 쪽이 1 많을지 고른다. */
  function effectReapHurt(table, seat, item, effect) {
    const key = boardCards(table, effect.codes).find((one) => one.tokens);
    const count = key ? Math.min(key.tokens, Math.max(0, table.lastMargin || 0)) : 0;
    if (!count) {
      return;
    }
    key.tokens -= count;
    log(table, '「' + nameOf(key.code) + '」의 충전 ' + count + '개를 덜었어요.');
    const half = Math.floor(count / 2);
    const share = (damage, horror) => ({
      text: '피해 ' + damage + ' · 공포 ' + horror,
      effects: [
        { op: 'damage', by: damage },
        { op: 'horror', by: horror },
      ],
    });
    askOne(table, seat, item, count % 2 ? [share(half + 1, half), share(half, half + 1)] : [share(half, half)], '');
  }

  function effectOverFear(table, seat, item, effect) {
    const enemy = table.enemies.find((one) => one.uid === item.uid);
    if (!enemy) {
      return;
    }
    const left = seatStat(seat, 'sanity') - seat.horror;
    const before = seat.horror;
    enemyHits(table, enemy, seat);
    if (seat.horror - before > left) {
      seat.damage += effect.more;
      autoLog(table, seat.name + ': 공격의 공포가 남은 정신력을 넘어 피해 ' + effect.more + '을(를) 더 받았어요.');
    }
  }

  /* 「넌 더한 것도 이겨냈잖아…」: 다친 조사자를 고르고, 그 조사자가 자원 1마다 피해나 공포 1을 던다(받을 사람 to — 5레벨은 카드 주인). */
  function effectBuyRelief(table, seat, item, effect) {
    const here = placeOf(table, seat.at);
    const near = here ? [here.uid].concat(neighbors(table, here).map((place) => place.uid)) : [];
    const options = standingSeats(table)
      .filter((one) => (one === seat || near.includes(one.at)) && one.resources > 0 && one.damage + one.horror > 0)
      .map((one) => ({
        text: one.name,
        tile: { who: one.id },
        effects: [{ op: 'asSeat', seat: one.id, effects: [{ op: 'reliefStep', left: effect.left, to: effect.mine ? seat.id : '' }] }],
      }));
    askOne(table, seat, item, options, '피해나 공포를 받고 자원이 있는 조사자가 이어진 곳까지에 없어요.');
  }

  function effectReliefStep(table, seat, item, effect) {
    if (effect.field) {
      seat[effect.field] -= 1;
      seat.resources -= 1;
      const taker = effect.to && effect.to !== seat.id && table.seats[effect.to];
      if (taker) {
        taker.resources += 1;
      }
      log(table, seat.name + ': 자원 1을 ' + (taker ? taker.name + '에게 주고 ' : '쓰고 ') + TAKE_WORDS[effect.field] + ' 1을 덜었어요.');
    }
    const left = effect.left - (effect.field ? 1 : 0);
    const fields = left > 0 && seat.resources > 0 ? ['damage', 'horror'].filter((field) => seat[field] > 0) : [];
    if (fields.length) {
      const options = fields.map((field) => ({
        text: '자원 1로 ' + TAKE_WORDS[field] + ' 1 덜기 (' + left + '번 남음)',
        effects: [{ op: 'reliefStep', left, to: effect.to, field }],
      }));
      askOne(table, seat, item, options.concat(STOP_OPTION), '');
    }
  }

  /* 안개 수정탑(봉인 D): 거기 있는 조사자가 피해 · 공포를 받을 때마다 1 덜기. 매트의 − + 로 고친 것(seat.byHand)과 자산에서 되돌린 것은 받은 것이 아니다. */
  const MIST_RULE = /^받는 피해 공포 1 덜기 기억 (.+)$/;

  function mistGuards(table, seat) {
    const place = placeOf(table, seat.at);
    return Boolean(place) && MKH.auto.cardRulesLike(place.code, MIST_RULE).some(([, memo]) => (table.memos || []).includes(memo));
  }

  function takenSince(before, seat, field) {
    const was = before.seats[seat.id];
    const kept = seat.play.filter((asset) => zoneItem(was, 'play', asset.uid));
    const sum = (owner) => owner[field] + kept.reduce((total, asset) => total + (zoneItem(owner, 'play', asset.uid)[field] || 0), 0);
    return sum(seat) - sum(was);
  }

  function mistEaseSweep(before, after) {
    seatList(after)
      .filter((seat) => before.seats[seat.id] && (seat.byHand || 0) === (before.seats[seat.id].byHand || 0) && mistGuards(after, seat))
      .forEach((seat) => {
        const options = ['damage', 'horror']
          .filter((field) => seat[field] > 0 && takenSince(before, seat, field) > 0)
          .map((field) => ({ text: TAKE_WORDS[field] + ' 1 덜기', effects: [{ op: 'mistEase', field }] }));
        if (options.length) {
          askOne(after, seat, { code: placeOf(after, seat.at).code, place: seat.at }, options, '');
        }
      });
  }

  function effectMistEase(table, seat, item, effect) {
    seat[effect.field] = Math.max(0, seat[effect.field] - 1);
    autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」의 봉인이 ' + TAKE_WORDS[effect.field] + ' 1을 막았어요.');
  }

  /* ── 내기 ── */
  /* 만사에 대비하라: 같은 장소 조사자 모두에게 같은 몫(pool)을 걸고, 누가 하나 쓰면 모두에게서 하나씩 준다(useNextCut). */
  function effectPooledCut(table, seat, item, effect) {
    const pool = nextUid(table);
    const cut = { by: effect.by, type: 'asset', traits: [], faction: '', from: item.code, free: true, pool };
    const here = standingSeats(table).filter((one) => one === seat || (seat.at && one.at === seat.at));
    here.forEach((one) => (one.nextCuts = (one.nextCuts || []).concat(Array.from({ length: effect.count }, () => Object.assign({}, cut)))));
    log(
      table,
      '「' +
        nameOf(item.code) +
        '」 — ' +
        here.map((one) => one.name).join(' · ') +
        ': 모두 합쳐 자산 ' +
        effect.count +
        '장까지 비용 −' +
        effect.by +
        ', 행동 없이(각자 손 카드 창에서 하나씩 내요).',
    );
  }

  function spendPool(table, seat, pool) {
    seatList(table)
      .filter((one) => pool && one !== seat && one.nextCuts)
      .forEach((one) => {
        const at = one.nextCuts.findIndex((cut) => cut.pool === pool);
        one.nextCuts = one.nextCuts.filter((cut, index) => index !== at);
        if (!one.nextCuts.length) {
          delete one.nextCuts;
        }
      });
  }

  /* 시의적절치 못한 거래: 내 손의 물품 자산을 같은 장소의 다른 조사자가 자기 손의 것처럼 낸다. */
  function effectSellAsset(table, seat, item, effect) {
    const buyers = standingSeats(table).filter((one) => one !== seat && one.at === seat.at);
    const goods = Array.from(new Set(seat.hand)).filter(
      (code) => (MKH.data.card(code) || {}).type_code === 'asset' && !isWeakness(code) && hasTraitCode(code, effect.trait),
    );
    const options = goods.flatMap((code) =>
      buyers
        .filter((one) => putCost(one, code, '그대로') <= one.resources && !playWhy(table, one, code))
        .map((one) => ({
          text: '「' + nameOf(code) + '」 — ' + one.name + '에게 (자원 ' + putCost(one, code, '그대로') + ')',
          tile: { card: code, owner: seat.id },
          effects: [{ op: 'sellGo', code, to: one.id, effects: effect.effects }],
        })),
    );
    askOne(table, seat, item, options.length ? options.concat(STOP_OPTION) : [], '낼 물품 자산이나 자원이 되는 같은 장소의 조사자가 없어요.');
  }

  function effectSellGo(table, seat, item, effect) {
    const buyer = table.seats[effect.to];
    const at = seat.hand.indexOf(effect.code);
    const cost = putCost(buyer, effect.code, '그대로');
    if (at < 0 || cost > buyer.resources) {
      return;
    }
    seat.hand.splice(at, 1);
    buyer.resources -= cost;
    const card = lendItem(playItem(table, effect.code), seat, buyer);
    putInPlay(table, buyer, card);
    log(table, buyer.name + ': ' + seat.name + '의 「' + nameOf(effect.code) + '」을(를) 냈어요(자원 ' + cost + ').');
    runEffects(table, seat, Object.assign({}, item, { sold: cost }), effect.effects);
  }

  /* ── 화면에 창 열기: 누른 사람의 화면에만 바로(room/table 01_base change → openTool). ── */
  function effectOpenTool(table, seat, item, effect) {
    table.tool = { tool: effect.tool, query: effect.query, seat: seat.id, stamp: showStamp() };
  }

  /* ── 장소 · 길 ── */
  function effectRoadTwins(table, seat, item) {
    const there = placeOf(table, item.place);
    table.places
      .filter((place) => there && place !== there && nameOf(place.code) === nameOf(item.code) && !roadBetween(place, there))
      .forEach((place) => setRoad(table, place, there, true));
  }

  /* 판정 결과를 넣는 대신(13081 Office) 발견했을 단서의 두 배만큼 자원. */
  function effectCluesToGold(table, seat) {
    const place = table.test && placeOf(table, table.test.target);
    const count = place ? clueCap(table, place, Math.min(testAmount(table), place.clues)) : 0;
    if (count > 0) {
      Object.assign(table.test, { noOutcome: true, outcomeDone: true });
      seat.resources += count * 2;
      log(table, seat.name + ': 단서 ' + count + '개 대신 자원 ' + count * 2 + '을(를) 얻었어요.');
    }
  }

  function effectTakeClueAt(table, seat, item, effect) {
    const rooms = table.places.filter((place) => effect.codes.includes(place.code)).map((place) => place.uid);
    const alone = seatList(table).length === 1;
    const place = placeOf(table, seat.at);
    if (alone && place && place.clues > 0) {
      place.clues -= 1;
      seat.clues += 1;
      log(table, seat.name + ': 「' + placeWord(place) + '」의 단서 1개를 가져왔어요.');
      return;
    }
    const options = standingSeats(table)
      .filter((one) => one !== seat && rooms.includes(one.at) && one.clues > 0)
      .map((one) => ({
        text: one.name + '의 단서 1 (' + one.clues + '개 있음)',
        tile: { who: one.id },
        effects: [{ op: 'giveGo', from: one.id, to: seat.id, field: 'clues', count: 1 }],
      }));
    askOne(table, seat, item, options, '가져올 단서가 없어요.');
  }

  function effectTradeFunds(table, seat, item, effect) {
    const mine = placeOf(table, seat.at);
    const twins = table.places.filter((place) => mine && place !== mine && nameOf(place.code) === nameOf(mine.code)).map((place) => place.uid);
    const deal = (one, from, to, word) =>
      Array.from({ length: Math.min(effect.most, from.resources) }, (_, index) => ({
        text: one.name + word + (index + 1),
        tile: { who: one.id },
        effects: [{ op: 'giveGo', from: from.id, to: to.id, field: 'resources', count: index + 1 }],
      }));
    const options = standingSeats(table)
      .filter((one) => one !== seat && twins.includes(one.at))
      .flatMap((one) => deal(one, seat, one, '에게 자원 주기 ').concat(deal(one, one, seat, '에게서 자원 받기 ')));
    askOne(table, seat, item, options.length ? options.concat(STOP_OPTION) : [], '같은 이름의 다른 장소에 자원을 주고받을 조사자가 없어요.');
  }

  /* 헴록 베일의 랜턴: 옮긴 장소의 강제(공개 · 들어옴 · 뒤이은 사건)를 이 조작 동안 하지 않는다(table.hush). */
  function effectHushedWalk(table, seat, item) {
    const place = placeOf(table, item.place);
    if (place && seat.at !== place.uid) {
      table.hush = place.uid;
      walkSeat(table, seat, place.uid);
      autoLog(table, '「' + nameOf(item.code) + '」 — 「' + placeWord(place) + '」의 강제 효과는 무시해요.');
    }
  }

  const hushed = (table, placeUid) => Boolean(placeUid) && table.hush === placeUid;

  const PATROL_TURNED = '반대로 순찰';

  const effectPatrolBack = picked((table, seat, enemy) => {
    enemy.patrolTurn = table.round;
    log(table, '「' + nameOf(enemy.code) + '」 — 이번 라운드의 다음 순찰은 ' + PATROL_TURNED + '해요.');
  });

  /* 이번 순찰을 거꾸로 도나 — 한 번 쓰면 지운다. */
  function takePatrolTurn(table, enemy) {
    const turned = enemy.patrolTurn === table.round;
    delete enemy.patrolTurn;
    return turned;
  }

  /* ── 조우 카드 · 판정 ── */
  const titleOf = (code) => (MKH.data.card(code) || {}).name_en || nameOf(code);

  /* 진실의 눈: 판정을 연 재앙을 어디에 있든 찾아 승점 더미로. */
  function pullTreachery(table, code) {
    const shown = shownList(table).findIndex((one) => one.code === code);
    if (shown >= 0) {
      dismissShown(table, shown);
    }
    const keep = (list) => {
      const at = (list || []).findIndex((one) => (one.code || one) === code);
      return at >= 0 && Boolean(list.splice(at, 1));
    };
    return (
      seatList(table).some((seat) => keep(seat.threat)) ||
      table.places.some((place) => keep(place.attach)) ||
      keep(table.agendaSide) ||
      keep(table.enc.discard) ||
      shown >= 0
    );
  }

  function effectTruthEye(table, seat, item) {
    const source = (table.test || {}).source;
    if (!source || (MKH.data.card(source) || {}).type_code !== 'treachery' || !pullTreachery(table, source)) {
      return;
    }
    const at = seat.discard.lastIndexOf(item.code);
    if (at >= 0) {
      seat.discard.splice(at, 1);
    }
    table.victory = (table.victory || []).concat(source);
    table.truths = (table.truths || []).concat({ eye: item.code, code: source });
    log(
      table,
      '「' + nameOf(source) + '」을(를) 승점 더미로 옮기고 「' + nameOf(item.code) + '」을(를) 붙였어요 — 같은 재앙의 판정에 아이콘을 더해요.',
    );
  }

  function truthIcons(table) {
    const { source, skill } = table.test;
    return (table.truths || [])
      .filter((one) => source && titleOf(one.code) === titleOf(source))
      .reduce((sum, one) => sum + iconsOf(one.eye, skill), 0);
  }

  function effectBondedToTop(table, seat, item, effect) {
    const at = table.aside.indexOf(effect.code);
    if (at < 0) {
      log(table, '알림 — 따로 둔 결속 카드 「' + nameOf(effect.code) + '」이(가) 없어요.');
      return;
    }
    if (!mixBarred(table, null, [effect.code])) {
      table.aside.splice(at, 1);
      const top = table.enc.deck.splice(0, effect.count);
      table.enc.deck.unshift(...shuffle(top.concat(effect.code)));
      autoLog(table, seat.name + ': 「' + nameOf(effect.code) + '」을(를) 조우 덱 위 ' + effect.count + '장에 섞었어요.');
    }
  }

  /* 리베르 옴니움 피니움: 뽑은 카드가 여는 판정에는 능력치를 빼고(harshBase), 적이면 놓이자마자 공격한다. */
  function effectHarshDraw(table, seat, item, effect) {
    const pool = underOf(seat).filter((code) => !isWeakness(code));
    const code = pool[Math.floor(Math.random() * pool.length)];
    if (!code) {
      return;
    }
    table.harsh = { seat: seat.id, code, by: effect.by, stamp: ONCE_STAMPS.단계(table) };
    log(table, seat.name + ': 밑에서 「' + nameOf(code) + '」 — 위험 · 취소할 수 없어요. 이 카드의 판정에는 모든 능력치 −' + effect.by + '.');
    const stood = new Set(table.enemies.map((enemy) => enemy.uid));
    effectUnderGo(table, seat, item, { code, to: '뽑기' });
    const enemy = table.enemies.find((one) => one.code === code && !stood.has(one.uid));
    if (enemy) {
      enemyHits(table, enemy, seat);
    }
  }

  function harshBase(table, base) {
    const { harsh, test } = table;
    const on = harsh && test.seat === harsh.seat && test.source === harsh.code && harsh.stamp === ONCE_STAMPS.단계(table);
    return on ? Math.max(0, base - harsh.by) : base;
  }

  /* 자기 희생: 실패 효과를 받는 조사자 — 그 카드를 올린 조사자, 없으면 판정하는 조사자. */
  function failSeat(table) {
    const cards = table.test.endCards || committedCards(table);
    const [bearer] = cards.find(([owner, code]) => owner && MKH.auto.hasCardRule(code, '실패 효과 떠맡음')) || [];
    return bearer || table.seats[table.test.seat];
  }

  /* 실패 뒤의 일(test.failDo) — 떠맡은 조사자가 있으면 판정한 조사자의 몫을 그 조사자가. */
  function failEntries(table) {
    const bearer = failSeat(table).id;
    return (table.test.failDo || []).map((entry) => (entry.seat === table.test.seat ? Object.assign({}, entry, { seat: bearer }) : entry));
  }

  function effectDrawEither(table, seat, item, effect) {
    const tester = table.test && table.seats[table.test.seat];
    const options = [seat].concat(tester && tester !== seat ? tester : []).map((one) => ({
      text: one.name + ' — 카드 ' + effect.count + '장',
      tile: { who: one.id },
      effects: [{ op: 'asSeat', seat: one.id, effects: MKH.auto.parseEffects('카드 뽑기 ' + effect.count) }],
    }));
    askOne(table, seat, item, options, '');
  }

  /* 나오미 오베니언: 이 판정에서 한 번 취소한 토큰이 또 나오면 저절로 취소하고 새로(주머니에 다른 토큰이 있을 때만). */
  function passShunned(table, token) {
    const shunned = (table.test && table.test.shunned) || [];
    const others = table.bag.filter((one) => !shunned.includes(one));
    if (!shunned.includes(token) || !others.length) {
      return token;
    }
    const fresh = others[Math.floor(Math.random() * others.length)];
    table.bag.splice(table.bag.indexOf(fresh), 1);
    table.bag.push(token);
    autoLog(table, '토큰 ' + tokenName(token) + '이(가) 또 나와 취소하고 새로 공개해요.');
    return fresh;
  }

  function effectPlayedToHollow(table) {
    const [code] = eventCodes(table);
    const owner = table.seats[eventOf(table).seat];
    const at = owner ? owner.discard.lastIndexOf(code) : -1;
    if (at >= 0) {
      owner.discard.splice(at, 1);
      addHollow(table, owner, code);
      autoLog(table, owner.name + ': 「' + nameOf(code) + '」은(는) 버리는 대신 공허로 따로 뒀어요.');
    }
  }

  function effectSoftExpose(table, seat, item) {
    const mini = seat.at && pickToExpose(table, seat.at);
    if (!mini) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 여기에는 드러낼 은폐 카드가 없어요.');
      return;
    }
    const enemy = mini.uid && table.enemies.find((one) => one.uid === mini.uid);
    if (!enemy) {
      exposeMini(table, seat.at, seat, mini.cell);
      return;
    }
    shuffleMinis(
      table,
      minisAt(table, seat.at).filter((one) => !one.open),
    );
    log(table, seat.name + ': 드러낸 은폐 카드가 「' + nameOf(enemy.code) + '」의 것이라 도로 덮어 이 장소의 은폐 카드와 섞었어요.');
  }

  function moreLeftSweep(before, after) {
    mistEaseSweep(before, after);
    delete after.hush;
  }

  Object.assign(CARD_EFFECTS, {
    splitHurt: effectSplitHurt,
    splitStep: effectSplitStep,
    directFearAll: (table, seat, item, effect) => directAll(table, seat, effect.count, 'horror'),
    reapHurt: effectReapHurt,
    overFear: effectOverFear,
    buyRelief: effectBuyRelief,
    reliefStep: effectReliefStep,
    mistEase: effectMistEase,
    pooledCut: effectPooledCut,
    sellAsset: effectSellAsset,
    sellGo: effectSellGo,
    soldWorth: (table, seat, item) => (seat.resources += item.sold || 0),
    openTool: effectOpenTool,
    roadTwins: effectRoadTwins,
    cluesToGold: effectCluesToGold,
    takeClueAt: effectTakeClueAt,
    tradeFunds: effectTradeFunds,
    giveGo: (table, seat, item, effect) => giveTo(table, effect.from, effect.to, effect.field, effect.count),
    truthEye: effectTruthEye,
    bondedToTop: effectBondedToTop,
    harshDraw: effectHarshDraw,
    hushedWalk: effectHushedWalk,
    patrolBack: effectPatrolBack,
    playedToHollow: effectPlayedToHollow,
    softExpose: effectSoftExpose,
    drawEither: effectDrawEither,
  });

  Object.assign(IF_CHECKS, {
    pickedAway: (table, seat) => {
      const enemy = targetEnemy(table);
      return Boolean(enemy) && enemy.at !== seat.at;
    },
  });
