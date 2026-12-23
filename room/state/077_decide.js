  /* ── 조각 077_decide.js — 결정(고르는 폭로 · 강제) · 손 · 자산에서 골라 옮기기 · 붙는 · 쫓아오는 조우 카드 ── */
  /* 12-19 13:10 망령 「그 외에도 손으로 남은거 검토 하란 뜻이야」(외부 신들의 전쟁 조우 카드): 「결정해야 합니다(하나를 선택합니다)」와 「손 · 자산에서 골라 …」는
     폭로 · 강제 어디서 나와도 table.decides 에 쌓고 판 위 띠 「결정」에서 사람이 고른다(room/table.js openDecide). 탁자가 대신 고르지 않는다.
     한 줄 = { id, seat, code, uid, left, chosen, options(고를 일) | pick(손 · 자산에서 고르기) }. 「고르기 폭로」(구문 「폭로 고르기」)는 공개한 카드 창에 그대로 둔다. */
  function decideSeats(table, seat, item, scope) {
    if (scope === '조사자마다') {
      return standingSeats(table);
    }
    /* 12-20 고대의 전당 「그 장소의 조사자 누구든 자원 3을 내 취소」: 그 장소에 선 첫 조사자 한 사람이 고른다(다른 사람이 내면 그 사람이 손으로). */
    if (scope === '같은 장소 한 사람') {
      return decideSeats(table, seat, item, '같은 장소 조사자마다').slice(0, 1);
    }
    if (scope === '같은 장소 조사자마다') {
      const enemy = itemEnemy(table, item);
      /* 12-19 「계속」: 판의 장소(뼈 구덩이 — 「이 장소의 조사자마다 결정」)는 그 장소. */
      const place = !enemy && item.place ? placeOf(table, item.place) : null;
      const at = enemy ? enemy.at : place ? place.uid : seat && seat.at;
      return standingSeats(table).filter((other) => at && other.at === at);
    }
    return seat ? [seat] : [];
  }

  /* 벗어날 수 없는 아가리: 판의 「결정 둘: <세력>」 적이 그 카드의 세력을 말하면 둘을 고른다. */
  function decideCount(table, code) {
    const faction = MKH.auto.faction(code);
    return faction && table.enemies.some((enemy) => MKH.auto.decideTwice(enemy.code).includes(faction)) ? 2 : 1;
  }

  function pushDecide(table, seat, item, entry) {
    table.decideN = (table.decideN || 0) + 1;
    /* 12-20 요스의 하강로 「각자 이 장소에 파멸 또는 조우 카드 2장」: 장소 카드의 결정은 그 장소(item.place)도 적어 「이 카드」가 장소를 찾게. */
    const made = Object.assign(
      {
        id: 'd' + table.decideN,
        seat: seat.id,
        code: item.code,
        uid: item.uid || '',
        place: item.place || '',
        target: table.target || '',
        chosen: [],
      },
      item.margin === undefined ? {} : { margin: item.margin },
      item.host ? { host: item.host } : {},
      table.event ? { event: table.event } : {},
      table.askWords ? { ask: table.askWords } : {},
      entry,
    );
    table.decides = (table.decides || []).concat(made);
  }

  function effectDecide(table, seat, item, effect) {
    const seats = decideSeats(table, seat, item, effect.scope);
    const left = decideCount(table, item.code);
    const asked = seats.filter((one) => {
      const options = packedOptions(table, one, effect.options);
      return options.length === 1 && effect.options.length > 1 ? packAnswers(table, one, item, options[0]) : true;
    });
    asked.forEach((one) => pushDecide(table, one, item, { options: packedOptions(table, one, effect.options), left }));
    if (asked.length) {
      log(
        table,
        '알림 — 「' +
          nameOf(item.code) +
          '」: ' +
          asked.map((one) => one.name).join(' · ') +
          '이(가) 결정해야 해요' +
          (left > 1 ? '(둘을 골라요)' : '') +
          '. 판 위 띠의 「결정」.',
      );
    }
  }

  /* 선택지를 고를 수 있나 — 낼 것이 모자라거나(cannotPay) · 「필요 …」가 안 맞거나 · 아무것도 바꾸지 못하는 선택지는 못 고른다. 일마다 따로 보는 것은 이 표에. */
  const DECIDE_CAN = {
    pick: (table, seat, item, effect) =>
      pickChoices(table, seat, effect).length > 0 && (!effect.swarm || Boolean(swarmHostFor(table, seat, item, effect.swarm))),
    handPurge: (table, seat) => seat.hand.length > 0,
    /* 12-23 니콜라 테슬라 「고른 것은 게임에 한 번씩」: 이미 쓴 선택지는 흐리게. */
    forcedCond: (table, seat, item, effect) =>
      effect.cond.kind !== 'onceIn' || onceIn(table, seat, Object.assign({}, effect.cond, { peek: true }), item) || !effect.cond.tag,
    deckPurge: (table, seat) => seat.deck.length > 0,
    drawDiscardTrait: (table, seat, item, effect) => table.enc.discard.some((code) => hasTraitCode(code, effect.trait)),
    aroundClueDrop: (table, seat, item, effect) => ((table.places.find((place) => place.code === effect.code) || {}).around || 0) > 0,
  };

  function canDecide(table, seat, item, option) {
    if (option.manual) {
      return true;
    }
    return (
      !cannotPay(seat, option) &&
      option.effects.every((effect) => effect.op !== 'unknown' && (!NEEDS[effect.op] || NEEDS[effect.op](table, item, effect, seat))) &&
      hasTargets(table, seat, item, option)
    );
  }

  /* 그 선택지에 드는 카드 · 적 · 자산이 있는가(표 DECIDE_CAN). */
  function hasTargets(table, seat, item, option) {
    return option.effects.every((effect) => !DECIDE_CAN[effect.op] || DECIDE_CAN[effect.op](table, seat, item, effect));
  }

  /* 12-22: 할 수 있는 선택지가 없거나 손으로 이미 처리한 결정을 띠에서 치운다. */
  function skipDecide(table, id) {
    const entry = (table.decides || []).find((one) => one.id === id);
    if (!entry) {
      return false;
    }
    table.decides = table.decides.filter((one) => one !== entry);
    const waiting = entry.engage && table.enemies.find((enemy) => enemy.uid === entry.engage);
    if (waiting) {
      waiting.calm = CALM_BY_HAND;
    }
    log(table, (table.seats[entry.seat] || { name: '' }).name + ': 「' + nameOf(entry.code) + '」의 고르기를 건너뛰었어요.');
    return true;
  }

  /* 띠 · 창에 보일 선택지: [{ text, ref, ok }]. 손에서 고르는 것은 카드 번호(ref), 자산은 uid. */
  function decideChoices(table, entry) {
    const seat = table.seats[entry.seat];
    if (entry.pick) {
      return pickChoices(table, seat, entry.pick).map((choice) => Object.assign({ ok: true }, choice));
    }
    return withLiveItem(table, entry, entry.margin, (item) =>
      entry.options.map((option, at) => ({
        text: option.manual ? '다른 선택지 — 손으로' : MKH.auto.optionWords(option.text, nameOf),
        ref: String(at),
        tile: option.tile,
        cell: option.cell,
        ok: (entry.again || !entry.chosen.includes(at)) && canDecide(table, seat, item, option),
      })),
    );
  }

  function chooseDecide(table, id, ref) {
    const entry = (table.decides || []).find((one) => one.id === id);
    const seat = entry && table.seats[entry.seat];
    if (!seat) {
      return false;
    }
    /* 12-22: 고른 적 · 자산(table.target)도 이어서 — 「적 고르기 …: 결정: …」. */
    table.target = entry.target || '';
    if (entry.event) {
      table.event = entry.event;
    }
    const choose = (item) => (entry.pick ? choosePick(table, entry, seat, ref) : chooseOption(table, entry, seat, item, Number(ref)));
    const settle = () => withLiveItem(table, entry, entry.margin, choose);
    const done = entry.second ? inSecond(table, settle) : settle();
    delete table.target;
    delete table.event;
    if (done) {
      entry.left -= 1;
      const more = entry.left > 0 && decideChoices(table, entry).some((choice) => choice.ok);
      table.decides = (table.decides || []).filter((one) => one !== entry || more);
    }
    return done;
  }

  function chooseOption(table, entry, seat, item, index) {
    const option = entry.options[index];
    /* 12-19 「판정 A 또는 B」 결정: 다른 판정이 열려 있으면 그 판정을 끝낸 뒤에. */
    if (option && table.test && hasTestEffect(option.effects)) {
      log(table, seat.name + ': 「' + nameOf(entry.code) + '」 — 지금 판정을 끝낸 뒤에 골라 주세요.');
      return false;
    }
    if (!option || (entry.chosen.includes(index) && !entry.again) || !canDecide(table, seat, item, option)) {
      log(table, seat.name + ': 「' + nameOf(entry.code) + '」 — 그 선택지는 지금 고를 수 없어요.');
      return false;
    }
    entry.chosen.push(index);
    log(
      table,
      seat.name +
        ': 「' +
        nameOf(entry.code) +
        '」 결정 — ' +
        (option.manual ? '다른 선택지(카드 글대로 손으로 해 주세요).' : MKH.auto.optionWords(option.text, nameOf) + '.'),
    );
    const before = option.effects.length ? tableMark(table) : '';
    runEffects(table, seat, item, option.effects);
    if (before && before === tableMark(table)) {
      log(table, '알림 — 「' + nameOf(entry.code) + '」: 고른 일을 탁자가 할 수 없어요. 카드 글대로 손으로 해 주세요.');
    }
    return true;
  }

  /* 12-23 23:12 망령 「창만 띄우고 눌러도 아무 효과도 실행되지 않음」: 고른 뒤 탁자도 기록도 그대로면 말없이 끝내지 않고 알린다(줄이 하나라도 적혔으면 까닭이 적힌 것이다). */
  function tableMark(table) {
    return JSON.stringify(table);
  }

  /* ── 손 · 자산 · 조우 덱 위에서 골라 옮기기(구문 「손 n장 골라 …」 · 「자산(특성 X) 골라 …」 — 게임에서 빼기 · 그 특성 적 밑 무리 카드로, 「조우 덱 위 n장 보고 m장 버리기」) ── */
  function pickChoices(table, seat, pick) {
    if (pick.from === 'encTop') {
      return table.enc.deck.slice(0, pick.top).map((code) => ({ text: nameOf(code), ref: code, tile: { card: code } }));
    }
    if (pick.from === 'hollows') {
      return hollowChoices(table);
    }
    /* 12-20 공허는 약점이 아닌 카드만, 손에서는 지금 판정에 올린 카드를 빼고(올린 카드는 판정이 끝날 때 버린 더미로). */
    const fits = (code) => (!pick.hollow || !isWeakness(code)) && (!pick.trait || hasTraitCode(code, pick.trait)) && fitsFilter(code, pick.filter);
    const hand = seat.hand
      .map((code, at) => ({ code, at }))
      .filter((one) => fits(one.code) && !committedAt(table, seat, one.at))
      .map((one) => ({ text: nameOf(one.code) + (pick.from === 'handAsset' ? ' (손)' : ''), ref: one.code, tile: { card: one.code } }));
    if (pick.from === 'hand') {
      return hand;
    }
    if (pick.from === 'discard') {
      return withoutPlayed(seat.discard, (pick.filter || {}).self)
        .filter(fits)
        .map((code) => ({ text: nameOf(code), ref: code, tile: { card: code } }));
    }
    const assets = seat.play
      .filter((item) => fits(item.code) && !isPermanent(item.code))
      .map((item) => ({ text: nameOf(item.code), ref: item.uid, tile: { card: item.code, owner: seat.id } }));
    /* 「손 또는 자산 특성 X」 = 손의 그 특성 자산 + 플레이 영역의 그 특성 자산, 특성이 없으면 손의 아무 카드 + 플레이 영역 자산(궤멸의 전조). */
    return pick.from === 'handAsset' ? hand.filter((one) => !pick.trait || isAssetCode(one.ref)).concat(assets) : assets;
  }

  /* 방금 낸 사건은 효과를 마친 뒤에야 버린 더미로 간다(탁자는 먼저 올려 둔다) — 맨 위의 그 한 장은 버린 더미에 없는 셈 친다. */
  function withoutPlayed(discard, code) {
    const own = code && (MKH.data.card(code) || {}).type_code === 'event' && discard[discard.length - 1] === code;
    return own ? discard.slice(0, -1) : discard;
  }

  /* 12-22 「버린 더미에서 손으로 1장 자산 Item」 · 「기술 Innate」 · 「직업 survivor」 · 「레벨 0」: 고를 수 있는 카드. 약점은 뺀다. */
  function fitsFilter(code, filter) {
    if (!filter) {
      return true;
    }
    const card = MKH.data.card(code) || {};
    return (
      !isWeakness(code) &&
      (!filter.types.length || filter.types.includes(card.type_code)) &&
      (!filter.traits.length || filter.traits.some((trait) => hasTraitCode(code, trait))) &&
      (!filter.faction || [card.faction_code, card.faction2_code, card.faction3_code].includes(filter.faction)) &&
      (filter.level === null || ((card.xp || 0) >= filter.level && (card.xp || 0) <= filter.topLevel)) &&
      !(filter.other && filter.self === code)
    );
  }

  function committedAt(table, seat, at) {
    return Boolean(table.test && table.test.seat === seat.id && table.test.committed.includes(at));
  }

  function isAssetCode(code) {
    return (MKH.data.card(code) || {}).type_code === 'asset';
  }

  /* 무리 카드를 받을 적: 이 카드가 그 특성 적이면 이 카드, 아니면 조사자에게서 가장 가까운 그 특성 적(같은 거리면 첫 적). */
  function swarmHostFor(table, seat, item, trait) {
    const self = itemEnemy(table, item);
    if (self && hasTraitCode(self.code, trait)) {
      return self;
    }
    const pool = table.enemies.filter((enemy) => enemy.at && hasTraitCode(enemy.code, trait));
    return pool.length ? nearestEnemies(table, seat, pool)[0] : null;
  }

  function effectPick(table, seat, item, given) {
    const effect = given.filter ? Object.assign({}, given, { filter: Object.assign({ self: item.code }, given.filter) }) : given;
    decideSeats(table, seat, item, effect.scope).forEach((one) => {
      const want = effect.short ? (table.test ? shortfall(table) : 0) : effect.count;
      const count = Math.min(want, pickChoices(table, one, effect).length);
      if (effect.swarm && !swarmHostFor(table, one, item, effect.swarm)) {
        log(table, '알림 — 「' + nameOf(item.code) + '」: ' + MKH.data.traitName(effect.swarm) + ' 적이 판에 없어요.');
      } else if (!count && effect.otherwise && want) {
        autoLog(table, one.name + ': 「' + nameOf(item.code) + '」 — 고를 카드가 없어 대신 해요.');
        runEffects(table, one, item, effect.otherwise);
      } else if (!count && effect.short) {
        return;
      } else if (!count) {
        log(table, '알림 — 「' + nameOf(item.code) + '」: ' + one.name + '은(는) 고를 카드가 없어요.');
      } else {
        pushDecide(table, one, item, { pick: effect, left: count });
      }
    });
  }

  function choosePick(table, entry, seat, ref) {
    const pick = entry.pick;
    const host = pick.swarm ? swarmHostFor(table, seat, { code: entry.code, uid: entry.uid }, pick.swarm) : null;
    if (!pickChoices(table, seat, pick).some((choice) => choice.ref === ref) || (pick.swarm && !host)) {
      return false;
    }
    if (pick.from === 'hollows') {
      return hollowTaken(table, seat, ref, pick.gone);
    }
    const code = takePicked(table, seat, pick, ref);
    if (pick.hollow) {
      addHollow(table, seat, code);
      log(table, seat.name + ': 「' + nameOf(code) + '」을(를) 공허로 따로 뒀어요(공허 ' + ownedHollows(table, seat).length + ').');
    } else if (pick.from === 'encTop') {
      table.enc.discard.push(code);
      log(table, seat.name + ': 조우 덱 위의 「' + nameOf(code) + '」을(를) 버렸어요.');
    } else if (host) {
      host.swarm = (host.swarm || []).concat({ code, owner: seat.id });
      log(
        table,
        seat.name + ': 「' + nameOf(code) + '」을(를) 「' + nameOf(host.code) + '」 밑에 무리 카드로 놓았어요(무리 ' + host.swarm.length + ').',
      );
    } else if (pick.toHand) {
      seat.hand.push(code);
      moveLog(table, seat.name + ': 버린 더미의 「' + nameOf(code) + '」을(를) 손으로 가져왔어요.', code, { seat });
    } else if (pick.discard) {
      seat.discard.push(code);
      log(table, seat.name + ': 손의 「' + nameOf(code) + '」을(를) 버렸어요.');
    } else {
      log(table, seat.name + ': 「' + nameOf(code) + '」을(를) 게임에서 뺐어요.');
    }
    return true;
  }

  function takePicked(table, seat, pick, ref) {
    if (pick.from === 'encTop') {
      return table.enc.deck.splice(table.enc.deck.indexOf(ref), 1)[0];
    }
    if (pick.from === 'discard') {
      return seat.discard.splice(seat.discard.lastIndexOf(ref), 1)[0];
    }
    if (pick.from === 'hand' || (pick.from === 'handAsset' && !seat.play.some((one) => one.uid === ref))) {
      return pickFromHand(table, seat, ref);
    }
    const [item] = seat.play.splice(
      seat.play.findIndex((one) => one.uid === ref),
      1,
    );
    shedAttached(table, item);
    return item.code;
  }

  /* 손에서 그 카드 한 장(판정에 올린 사본은 건드리지 않고) — 뒤의 올린 카드 자리는 한 칸씩 당긴다. */
  function pickFromHand(table, seat, code) {
    const at = seat.hand.findIndex((one, index) => one === code && !committedAt(table, seat, index));
    if (at < 0) {
      return seat.hand.splice(seat.hand.indexOf(code), 1)[0];
    }
    if (table.test && table.test.seat === seat.id) {
      table.test.committed = table.test.committed.map((index) => (index > at ? index - 1 : index));
    }
    return seat.hand.splice(at, 1)[0];
  }

  /* ── 결정의 선택지에 자주 나오는 일 ── */
  function effectHandPurge(table, seat) {
    const gone = seat.hand.splice(0);
    log(table, seat.name + ': 손의 카드 ' + gone.length + '장을 게임에서 뺐어요' + (gone.length ? '(' + gone.map(nameOf).join(' · ') + ').' : '.'));
  }

  /* 덱 위 n장을 게임에서 빼고, 그 가운데 약점은 덱에 섞는다(피할 수 없는 종말). */
  function effectDeckPurge(table, seat, item, effect) {
    const top = seat.deck.splice(0, effect.count);
    const weak = effect.all ? [] : top.filter(isWeakness);
    seat.deck = weak.length || !effect.all ? shuffle(seat.deck.concat(weak)) : seat.deck;
    log(
      table,
      seat.name +
        ': 덱 위 ' +
        (top.length - weak.length) +
        '장을 게임에서 뺐어요' +
        (weak.length ? ' — 약점 ' + weak.map((code) => '「' + nameOf(code) + '」').join(' · ') + '은(는) 덱에 섞었어요.' : '.'),
    );
  }

  /* 나와 내 자산(체력이 있는 것) 모두에 직접 피해 — 자산이 한도에 닿으면 알린다(버리기는 사람이). */
  function directAll(table, seat, count, kind) {
    seat.dealt = (seat.dealt || 0) + 1;
    seat[kind] += count;
    const hit = seat.play.filter((one) => soakLimit(one, kind) > 0);
    hit.forEach((one) => (one[kind] = (one[kind] || 0) + count));
    log(
      table,
      seat.name +
        ': 직접 ' +
        TAKE_WORDS[kind] +
        ' ' +
        count +
        (hit.length ? ' — 자산 ' + hit.map((one) => '「' + nameOf(one.code) + '」').join(' · ') + '도.' : '.'),
    );
    hit.filter(soakFull).forEach((one) => tellFull(table, one, kind));
  }

  function effectAroundClueDrop(table, seat, item, effect) {
    const place = table.places.find((one) => one.code === effect.code);
    const count = Math.min(effect.count, (place && place.around) || 0);
    if (count) {
      place.around -= count;
      log(table, '「' + placeWord(place) + '」 둘레에서 단서 ' + count + '을(를) 덜었어요(둘레 ' + place.around + ').');
    }
  }

  function effectSelfAttack(table, seat, item) {
    const enemy = itemEnemy(table, item);
    if (enemy && seat) {
      enemyHits(table, enemy, seat);
    }
  }

  /* 웅웅대는 무리 · 트라일로고그(구문 「공격 하나만: 피해 또는 공포」): 둘 다 주지 않고 하나만 — 받는 사람이 고른다(12-19 망령 「받는 사람이」). */
  function strikeOneAsk(table, enemy, seat, strike) {
    const hit = (op, by, word) => ({ text: word + ' ' + by, manual: false, effects: [{ op, by }] });
    pushDecide(table, seat, enemy, { options: [hit('damage', strike.damage, '피해'), hit('horror', strike.horror, '공포')], left: 1 });
    table.lastAttack = { seat: seat.id, enemy: enemy.uid, damage: 0, horror: 0, logN: table.logN || 0 };
    log(
      table,
      '「' +
        nameOf(enemy.code) +
        '」이(가) ' +
        seat.name +
        '을(를) 공격: 피해 ' +
        strike.damage +
        ' 또는 공포 ' +
        strike.horror +
        ' — 받는 사람이 하나를 골라요(판 위 띠의 「결정」).',
    );
  }

  /* ── 붙는 · 쫓아오는 조우 카드 ── */
  function surgeFor(table, seat, item, why) {
    if (table.noSurge) {
      return;
    }
    autoLog(table, '「' + nameOf(item.code) + '」 — ' + why + ' 급증: 한 장 더 뽑아요.');
    drawEncounter(table, seat, true);
  }

  /* 포식자의 부름: 가장 가까운 그 세력 적에 붙인다(같은 거리면 고른 적). 변이체면 변이. 그 세력 적이 없으면 급증. 붙은 수치는 「적 보정 붙은: …」. */
  function effectAttachNearestFaction(table, seat, item, effect) {
    const pool = table.enemies.filter((enemy) => enemy.at && MKH.auto.faction(enemy.code) === effect.name);
    if (!pool.length) {
      surgeFor(table, seat, item, effect.name + ' 적이 없어');
      return;
    }
    const enemy = oneFoe(table, seat, item, effect, nearestEnemies(table, seat, pool));
    if (!enemy) {
      return;
    }
    const { shown = item.shown } = shownAgain(table, item.code);
    if (shown !== undefined) {
      shownToCard(table, shown, 'enemy:' + enemy.uid);
    }
    if (effect.mutate && hasTraitCode(enemy.code, MUTATED)) {
      addMutations(table, enemy, effect.mutate);
    }
  }

  const MUTATED = 'Mutated';

  function enemyFight(table, enemy) {
    return enemyValue(table, enemy, 'fight');
  }

  /* 추적: 전투값이 가장 높은 그 특성 적(같으면 고른 적)에 변이를 놓고, 준비시켜 내 장소로 데려와 교전 · 공격. 없으면 급증. */
  function effectHuntDown(table, seat, item, effect) {
    const pool = table.enemies.filter((enemy) => enemy.at && hasTraitCode(enemy.code, effect.trait));
    if (!pool.length || !seat || !seat.at) {
      surgeFor(table, seat, item, MKH.data.traitName(effect.trait) + ' 적이 없어');
      return;
    }
    const top = Math.max(...pool.map((enemy) => enemyFight(table, enemy)));
    const best = pool.filter((enemy) => enemyFight(table, enemy) === top);
    const hunter = oneFoe(table, seat, item, effect, best);
    if (!hunter) {
      return;
    }
    addMutations(table, hunter, effect.mutate);
    hunter.exhausted = false;
    hunter.at = seat.at;
    hunter.engaged = seat.id;
    autoLog(table, '「' + nameOf(hunter.code) + '」이(가) 준비돼 ' + seat.name + '에게 와서 교전했어요.');
    enemyHits(table, hunter, seat);
  }

  /* 변형: 그 특성 적이 판에 없으면 조우 덱(없으면 버린 더미)에서 그 카드를 찾아 출현시키고 덱을 섞는다. */
  function effectFindSpawnIf(table, seat, item, effect) {
    if (table.enemies.some((enemy) => hasTraitCode(enemy.code, effect.trait))) {
      return;
    }
    const deckAt = table.enc.deck.indexOf(effect.code);
    const discardAt = table.enc.discard.indexOf(effect.code);
    if (deckAt < 0 && discardAt < 0) {
      log(table, '알림 — 「' + nameOf(effect.code) + '」이(가) 조우 덱 · 버린 더미에 없어요. 카드 글대로 손으로 해 주세요.');
      return;
    }
    takeEncounter(table, seat, deckAt >= 0 ? 'deck' : 'discard', deckAt >= 0 ? deckAt : discardAt, 'draw', true);
  }

  /* ── 이야기 자산(외부 신들의 전쟁 86051 ~ 86055) ── */
  /* 바깥 세계의 망토: 교전하려던 적을 소진시킨다 — 탁자는 이미 교전을 걸었으니 교전을 풀고 소진(누르는 것은 사람 — 반응). */
  function effectExhaustEngaged(table, seat) {
    const enemy = table.enemies.find((one) => one.uid === table.target);
    if (enemy) {
      enemy.exhausted = true;
      enemy.engaged = '';
      log(table, seat.name + ': 「' + nameOf(enemy.code) + '」이(가) 교전하는 대신 소진됐어요.');
    }
  }

  /* 주머니 차원문: 어느 장소에도 없게(seat.portal — 교전한 적은 그 장소에 남아 교전이 풀린다) 하고 차례를 끝낸다.
     다음 차례가 시작되면 카드를 버리고 판 위 띠 「시작 장소」로 장소를 고른다(portalOut — 카드 글은 공개된 장소). */
  function effectPortalIn(table, seat, item) {
    table.enemies.filter((enemy) => enemy.engaged === seat.id).forEach((enemy) => (enemy.engaged = ''));
    seat.portal = item.uid;
    seat.at = '';
    autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」에 들어가 어느 장소에도 없어요 — 차례를 끝내요.');
    if (!seat.done && table.active === seat.id) {
      endTurn(table, seat);
    }
  }

  function portalOut(table, seat) {
    const index = seat.portal ? seat.play.findIndex((one) => one.uid === seat.portal) : -1;
    if (!seat.portal) {
      return;
    }
    if (seat.portalFrom !== undefined) {
      shadeOut(table, seat);
      return;
    }
    delete seat.portal;
    if (index >= 0) {
      seat.discard.push(seat.play.splice(index, 1)[0].code);
    }
    autoLog(table, seat.name + ': 주머니 차원문을 버렸어요 — 판 위 띠에서 공개된 장소를 골라 나오세요.');
  }

  /* 두려운 종말: 같은 장소의 정예가 아닌 적을 조우 덱 맨 위로(붙은 카드 · 무리는 판을 떠날 때처럼). */
  function effectEnemyToDeck(table, seat) {
    const code = MOVE_FROM.enemy(table, { uid: table.target });
    if (code) {
      table.enc.deck.unshift(code);
      moveLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 조우 덱 맨 위에 놓았어요.', code);
    }
  }

  /* 두려운 종말: 조우 덱 위 n장을 보고 m장을 골라 버린다(판 위 띠 「결정」 — 남은 카드의 차례는 그대로, 바꾸려면 조우 덱 찾기로). */
  function effectPeekDiscard(table, seat, item, effect) {
    askGloria(table, seat, effect.top);
    const pick = { from: 'encTop', top: effect.top, count: effect.count };
    const count = Math.min(effect.count, table.enc.deck.slice(0, effect.top).length);
    if (count) {
      pushDecide(table, seat, item, { pick, left: count });
      log(table, seat.name + ': 조우 덱 위 ' + effect.top + '장을 봐요 — 버릴 ' + count + '장을 판 위 띠의 「결정」에서 골라 주세요.');
    }
  }

  /* 마법이 걸린 해골: 덱 맨 위 카드를 이 카드 밑에 뒷면으로(붙은 카드 hidden). */
  function effectDeckUnder(table, seat, item) {
    if (weaknessOnTop(table, seat, item)) {
      return;
    }
    const code = seat.deck.shift();
    if (code) {
      item.attached = (item.attached || []).concat({ code, owner: seat.id, hidden: true });
      log(table, seat.name + ': 덱 맨 위 카드를 「' + nameOf(item.code) + '」 밑에 놓았어요(밑 ' + item.attached.length + '장).');
    }
  }

  function effectTestModAttached(table, seat, item) {
    const count = (item.attached || []).length;
    if (table.test && count) {
      table.test.mod += count;
      log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 판정 +' + count + '.');
    }
  }

  function effectDropAttachedRandom(table, seat, item, effect) {
    Array.from({ length: Math.min(effect.count, (item.attached || []).length) }).forEach(() => {
      const [card] = item.attached.splice(Math.floor(Math.random() * item.attached.length), 1);
      attachedPile(table, card).push(card.code);
      moveLog(table, seat.name + ': 「' + nameOf(item.code) + '」 밑의 「' + nameOf(card.code) + '」을(를) 버렸어요.', card.code, { seat });
    });
  }
