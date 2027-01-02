  /* ── 조각 04_effects.js — 카드 단추의 일(CARD_EFFECTS) · 실패 고르기 · 이야기 카드 · 적-장소 ── */
  /* ── 카드 단추(구문 「단추 <이름>: <일>; <일>」): 일 하나하나를 실행하는 표. item = 그 카드(조사자 카드의 단추면 { code }만 있다). ── */
  const BLESS_CURSE_LIMIT = 10;

  function removeFromZones(seat, item) {
    ['play', 'threat'].forEach((zone) => (seat[zone] = seat[zone].filter((other) => other !== item)));
  }

  /* 12-23 이키아크: 제 글로 판을 떠나는 카드도 붙은 카드를 같이 버린다(전에는 「이 카드 버리기」 · 「손으로」가 붙은 카드를 말없이 없앴다). */
  function leaveZones(table, seat, item) {
    removeFromZones(seat, item);
    shedAttached(table, item);
  }

  function effectBagAdd(table, seat, item, effect) {
    const full = SINGLE_USE_TOKENS.includes(effect.token) && table.bag.filter((token) => token === effect.token).length >= BLESS_CURSE_LIMIT;
    if (full) {
      log(table, '주머니에 그 토큰이 이미 ' + BLESS_CURSE_LIMIT + '개예요.');
    } else {
      table.bag.push(effect.token);
    }
  }

  function effectBagRemove(table, seat, item, effect) {
    const index = table.bag.indexOf(effect.token);
    if (index >= 0) {
      table.bag.splice(index, 1);
    } else {
      log(table, '주머니에 그 토큰이 없어요.');
    }
  }

  /* 주머니에서 그 토큰을 골라 꺼내 지금 판정의 뽑은 토큰으로 쓴다. */
  function effectBagToTest(table, seat, item, effect) {
    const index = table.bag.indexOf(effect.token);
    if (index >= 0) {
      table.drawn.push(...table.bag.splice(index, 1));
    } else {
      log(table, '주머니에 그 토큰이 없어요.');
    }
  }

  function effectTokensToActions(table, seat, item) {
    seat.actions += item.tokens || 0;
    item.tokens = 0;
  }

  /* 정비 단계의 자원 1개를 받지 않게 켜고 끈다(「다크호스」). */
  function effectToggleUpkeepResource(table, seat) {
    seat.noUpkeepResource = !seat.noUpkeepResource;
    log(table, seat.name + ': 정비 단계 자원을 ' + (seat.noUpkeepResource ? '받지 않아요.' : '다시 받아요.'));
  }

  /* 주머니에 그 토큰이 있고 카드에 자리가 남았으면 하나 봉인한다. 봉인했는지를 돌려준다. */
  function sealIfPossible(table, one, token) {
    /* 12-22 이그의 뱀(폭로로 고대 표식을 봉인하는 적) · 심판의 날: 강제 · 폭로의 「이 카드」는 사본이라 봉인이 남지 않았다 — 판의 진짜 카드에. */
    const item = (selfSpot(table, one) || { card: one }).card;
    const rule = MKH.auto.seal(item.code) || { max: 0 };
    const index = table.bag.indexOf(token);
    const full = rule.max && (item.sealed || []).length >= rule.max;
    if (index < 0 || full) {
      return false;
    }
    table.bag.splice(index, 1);
    item.sealed = (item.sealed || []).concat(token);
    return true;
  }

  /* 봉인 우선: 적힌 차례대로 토큰을 골라 n개까지 봉인한다(「집요함」의 똑똑한 봉인). */
  function effectSealPriority(table, seat, item, effect) {
    let left = effect.count;
    effect.tokens.forEach((token) => {
      while (left > 0 && sealIfPossible(table, item, token)) {
        left -= 1;
      }
    });
  }

  function effectReleaseAll(table, seat, item) {
    table.bag.push(...(item.sealed || []));
    item.sealed = [];
  }

  /* 「덱 버리기 공포만큼」(인문관 — 12-19 22:55 시험방 제보): 수 대신 그 조사자의 공포 · 피해 · 단서. */
  const MILL_BY = { 공포: 'horror', 피해: 'damage', 단서: 'clues', '남은 행동': 'actions' };

  function effectMill(table, seat, item, effect) {
    const count = effect.by ? (seat[MILL_BY[effect.by]] || 0) * (effect.times || 1) : effect.count;
    seat.milled = seat.deck.splice(0, count);
    seat.discard.push(...seat.milled);
    if (effect.by) {
      log(table, seat.name + '의 ' + effect.by + ' ' + count + ' — 덱 맨 위 ' + count + '장을 버렸어요.');
    }
  }

  function effectDraw(table, seat, item, effect) {
    if (drawShut(table, seat, item)) {
      return;
    }
    Array.from({ length: effect.count }).forEach(() => drawCard(table, seat, false));
  }

  function effectIntoEncounterTop(table, seat, item, effect) {
    if (mixBarred(table, null, [item.code])) {
      return;
    }
    leaveZones(table, seat, item);
    const top = table.enc.deck.splice(0, effect.count);
    table.enc.deck.unshift(...shuffle(top.concat(item.code)));
  }

  function effectUnderDeck(table, seat, item) {
    leaveZones(table, seat, item);
    seat.deck.push(item.code);
  }

  /* 12-09 23:00 망령 「폭로 … 작업해보고」: 폭로 · 단추가 쓰는 일들 — 주요사건 파멸, 판정 열기, 실패했을 때 받을 것, 이 카드를 위협 영역 · 장소로. */
  function effectDoom(table, seat, item, effect) {
    if (insteadOfDoom(table, effect.by, true)) {
      return;
    }
    doomToAgenda(table, effect.by);
    log(table, '주요사건에 파멸 ' + effect.by + '.');
    tellDoomFull(table, 'agenda', Boolean(effect.advance));
  }

  function effectTest(table, seat, item, effect) {
    startTest(table, seat, effect.skill, '');
    /* 12-19 「판정 … X = <셈>」(끔찍한 자장가 · 그림자 · 광대한 공간 …): 판에서 센 수를 난이도로 — 못 세면 X 그대로(손으로). */
    const counted = effect.count ? countedDifficulty(table, seat, effect.count, item) : null;
    const base = counted !== null ? counted : effect.difficulty === null ? PLAIN_DIFFICULTY : effect.difficulty;
    table.test.difficulty = base + (effect.perSwarm ? swarmInPlay(table) : 0);
    table.test.source = item.code;
    claimWin(table, seat, item.code);
    if (counted !== null) {
      autoLog(table, '판정 난이도 X = ' + counted + '(' + effect.count.text + ').');
    } else if (effect.difficulty === null) {
      log(table, '판정 난이도가 X 예요 — 카드를 보고 판정 띠의 난이도를 고쳐 주세요.');
    }
  }

  /* 12-19 메뚜기 떼의 만찬: 「플레이 중인 무리 카드 1장마다 난이도 +1」 — 판의 적 밑에 깔린 무리 카드 수. */
  function swarmInPlay(table) {
    return table.enemies.reduce((sum, enemy) => sum + (enemy.swarm || []).length, 0);
  }

  function effectOnFail(table, seat, item, effect) {
    if (table.test) {
      const rule = {
        take: effect.take,
        count: effect.count || 0,
        short: effect.op === 'failShort',
        bigAt: effect.bigAt || 0,
        bigCount: effect.bigCount || 0,
      };
      table.test.onFail = (table.test.onFail || []).concat(rule);
    }
  }

  /* 실패해서 받는 수: 모자란 만큼 · 「(차이 n 이상 m)」이면 n 이상 차이로 실패했을 때 그 대신 m · 그 밖은 적힌 수. 판정 띠와 받기가 같이 쓴다. */
  function failRuleCount(rule, short) {
    if (rule.short) {
      return short;
    }
    return rule.bigAt && short >= rule.bigAt ? rule.bigCount : rule.count;
  }

  /* ── 판정에 실패하면 고르기(구문 「실패하면 (모자란 만큼 )고르기: A | B」) ──
     12-14 망령 「할 수 있는거 전부 다 해」: 폭로가 연 판정에 그 카드를 걸어 두고(test.failChoice), 실패하면 판정 띠에 선택지 단추가 뜬다.
     모자란 만큼 고르는 카드는 그 수만큼 누른다(남은 수 test.failChoice.left). 고르는 것은 사람이다. 낼 것이 모자란 선택지는 못 고른다. */
  function effectFailChoose(table, seat, item) {
    if (table.test) {
      table.test.failChoice = { code: item.code };
    }
  }

  /* 아직 골라야 하는 수: 처음에는 모자란 만큼(한 번만 고르는 카드는 1). 실패가 아니면 0. */
  function failChoiceLeft(table) {
    const pending = table.test && table.test.failChoice;
    const rule = pending ? MKH.auto.failChoice(pending.code) : null;
    const short = rule ? shortfall(table) : 0;
    const first = rule && rule.differ ? Math.min(short, rule.options.length) : rule && rule.each ? short : 1;
    return rule && short ? (pending.left === undefined ? first : pending.left) : 0;
  }

  /* 12-22 「모자란 만큼 서로 다른 선택지」(신들로부터 버림받다 · 트루넴브라의 목소리 …): 이미 고른 선택지는 다시 못 고른다. */
  function failChosen(table, optionIndex) {
    return ((table.test && table.test.failChoice && table.test.failChoice.done) || []).includes(optionIndex);
  }

  const SPENDS = { clues: 'clues', resources: 'resources', actions: 'actions', dropClues: 'clues' };

  /* 그 선택지가 내라는 것(단서 · 자원 · 행동 · 놓을 단서)이 모자란가 — 고르는 폭로 · 실패 고르기가 같이 쓴다(낼 수 없는 선택지는 못 고른다). */
  function cannotPay(seat, option) {
    return option.effects.some(
      (effect) => SPENDS[effect.op] && seat[SPENDS[effect.op]] + (effect.op === 'dropClues' ? -effect.count : effect.by) < 0,
    );
  }

  /* 12-19 지옥불: 「실패했고 단서가 n 개 이상이면 그 대신 둘 다」(구문 「실패하면 고르기 (단서 n 이상이면 모두): …」) — 그때는 「모두」 단추 하나(optionIndex -1). */
  function failChoiceAll(table) {
    const rule = failChoiceLeft(table) ? MKH.auto.failChoice(table.test.failChoice.code) : null;
    return Boolean(rule && rule.allAt && table.seats[table.test.seat].clues >= rule.allAt);
  }

  function chooseFailAll(table) {
    const seat = failSeat(table);
    const code = table.test.failChoice.code;
    table.test.failChoice.left = 0;
    log(table, seat.name + ': 「' + nameOf(code) + '」 — 단서가 많아 둘 다 받아요.');
    MKH.auto
      .failChoice(code)
      .options.forEach((option) => withLiveItem(table, { seat: seat.id, code }, undefined, (item) => runEffects(table, seat, item, option.effects)));
    return true;
  }

  function chooseFail(table, optionIndex) {
    if (failChoiceAll(table) !== (optionIndex === -1)) {
      return false;
    }
    if (optionIndex === -1) {
      return chooseFailAll(table);
    }
    const left = failChoiceLeft(table);
    const seat = left ? failSeat(table) : null;
    const code = left ? table.test.failChoice.code : '';
    const option = left ? MKH.auto.failChoice(code).options[optionIndex] : null;
    if (!option || option.effects.some((effect) => effect.op === 'unknown') || failChosen(table, optionIndex)) {
      return false;
    }
    if (cannotPay(seat, option)) {
      log(table, seat.name + ': 「' + nameOf(code) + '」 — 낼 것이 모자라 그 선택지는 고를 수 없어요.');
      return false;
    }
    if (!withLiveItem(table, { seat: seat.id, code }, undefined, (item) => hasTargets(table, seat, item, option))) {
      log(table, seat.name + ': 「' + nameOf(code) + '」 — 고를 카드가 없어 그 선택지는 고를 수 없어요.');
      return false;
    }
    table.test.failChoice.left = left - 1;
    if (MKH.auto.failChoice(code).differ) {
      table.test.failChoice.done = (table.test.failChoice.done || []).concat(optionIndex);
    }
    log(
      table,
      seat.name +
        ': 「' +
        nameOf(code) +
        '」 — ' +
        (option.manual ? '다른 선택지를 골랐어요(카드 글대로 손으로 해 주세요).' : MKH.auto.optionWords(option.text, nameOf) + '.'),
    );
    withLiveItem(table, { seat: seat.id, code }, undefined, (item) => runEffects(table, seat, item, option.effects));
    return true;
  }

  function effectDiscardRandom(table, seat, item, effect) {
    for (let left = effect.count; left > 0; left -= 1) {
      const pool = seat.hand.map((code, index) => index).filter((index) => !effect.safe || !isWeakness(seat.hand[index]));
      if (!pool.length) {
        return;
      }
      discardFromHand(table, seat, pool[Math.floor(Math.random() * pool.length)]);
    }
  }

  /* 판정에 모자란 만큼 받는다(선택지 「모자란 만큼 공포」) — 판정이 열려 있을 때만. */
  function effectTakeShort(table, seat, item, effect) {
    const short = table.test ? shortfall(table) : 0;
    seat[effect.take] += short;
    log(table, seat.name + ': 모자란 만큼 ' + TAKE_WORDS[effect.take] + ' ' + short + '.');
  }

  function effectDropClues(table, seat, item, effect) {
    const place = placeOf(table, seat.at);
    const dropped = place ? Math.min(effect.count, seat.clues) : 0;
    if (dropped) {
      seat.clues -= dropped;
      place.clues += dropped;
      log(table, seat.name + ': 단서 ' + dropped + '개를 「' + placeWord(place) + '」에 놓았어요.');
    }
    /* 12-19 혼란: 「놓지 못한 단서마다 공포 1」. */
    if (effect.shortHorror && effect.count > dropped) {
      seat.horror += effect.count - dropped;
      autoLog(table, seat.name + ': 놓지 못한 단서 ' + (effect.count - dropped) + '개 — 공포 ' + (effect.count - dropped) + '.');
    }
  }

  /* 공개한 줄의 카드(item.shown — 폭로)면 줄에서 옮기고, 플레이 · 위협 영역의 카드면 그 자리에서 옮긴다. */
  /* effect.tokens = 그 카드에 올려놓을 토큰(은폐 「단서 3개」 · 이성적인 사고 「공포 4개」 — 카드 위 토큰 칸 하나에), effect.agenda = 「현재 주요사건에 부착」하는 약점
     (플레이어 카드라 조우 버린 더미로 가면 안 되므로 위협 영역에 두고 알린다 — 심판의 날 · 검은 바람에 맞서서). 손에서 놓은 카드는 item.entry 로 — 뒤따르는 「봉인」이 그 카드에 봉인한다. */
  function effectToThreat(table, seat, item, effect = {}) {
    /* 12-19 20:16: 「주요사건 · 주요목적에 붙이기」는 그 덱의 지금 장에 붙인다(전에는 위협 영역에 두고 알림만). */
    if (!effect.agenda && !effect.act && overflowDiscarded(table, seat, item, 'seat')) {
      return;
    }
    if (item.shown !== undefined && (effect.agenda || effect.act)) {
      shownTo(table, item.shown, 'thread', effect.act ? 'act' : 'agenda');
    } else if (item.shown !== undefined) {
      shownTo(table, item.shown, 'threat', seat.id);
    } else if (item.fromHand && seat.hand.includes(item.code)) {
      seat.hand.splice(seat.hand.lastIndexOf(item.code), 1);
      item.entry = { uid: nextUid(table), code: item.code, exhausted: false, tokens: effect.tokens || 0 };
      seat.threat.push(item.entry);
      log(
        table,
        seat.name +
          ': 「' +
          nameOf(item.code) +
          '」을(를) 위협 영역에 놓았어요' +
          (effect.tokens ? '(토큰 ' + effect.tokens + ')' : '') +
          (effect.agenda ? ' — 현재 주요사건에 붙은 카드로 여겨 주세요.' : '.'),
      );
    }
  }

  /* 손에서 꺼낸다(폭로한 약점) — 꺼냈으면 true. */
  function takeFromHand(seat, item) {
    if (!item.fromHand || !seat.hand.includes(item.code)) {
      return false;
    }
    seat.hand.splice(seat.hand.lastIndexOf(item.code), 1);
    return true;
  }

  /* 조사자 자리에서 가장 먼(where 'far') · 이어진(where 'next') 장소 — 하나로 정해질 때만, 아니면 null(확실할 때만 — 12-09 23:52). */
  function placeFrom(table, seat, where) {
    const from = placeOf(table, seat.at);
    if (!from) {
      return null;
    }
    if (where === 'next') {
      const next = neighbors(table, from);
      return next.length === 1 ? next[0] : null;
    }
    const seen = new Set([from.uid]);
    let layer = [from];
    let last = [];
    while (layer.length) {
      last = layer;
      layer = Array.from(new Set(layer.flatMap((place) => neighbors(table, place)))).filter((place) => !seen.has(place.uid));
      layer.forEach((place) => seen.add(place.uid));
    }
    return last.length === 1 && last[0] !== from ? last[0] : null;
  }

  /* 12-16 「조이는 적이 나올 때까지 덱을 한 장 씩 버려야 하는 데 그 기능이 없습니다」: 적이 나올 때까지 조우 덱 맨 위를 버리고, 그 적을 정한 장소에 출현시켜
     이 카드(폭로한 약점)를 붙인다(악을 처단하라 · 대체 아빠는 어디 갔지?). 장소를 하나로 못 정하면 내 장소에 두고 알린다(교전은 걸지 않는다). */
  function effectDigEnemy(table, seat, item, effect) {
    const thrown = [];
    let code = '';
    while (!code && table.enc.deck.length) {
      const top = table.enc.deck.shift();
      if ((MKH.data.card(top) || {}).type_code === 'enemy') {
        code = top;
      } else {
        table.enc.discard.push(top);
        thrown.push(top);
      }
    }
    const tossed = thrown.length ? '조우 덱에서 ' + thrown.map((card) => '「' + nameOf(card) + '」').join(' · ') + '을(를) 버리고 ' : '';
    if (!code) {
      log(table, '알림 — ' + tossed + '조우 덱에 적이 없어요. 「' + nameOf(item.code) + '」은(는) 카드대로 처리해 주세요.');
      return;
    }
    const place = placeFrom(table, seat, effect.where);
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: false, at: place ? place.uid : seat.at, engaged: '' };
    if (takeFromHand(seat, item)) {
      enemy.attached = [{ code: item.code, owner: seat.id }];
    }
    table.enemies.push(enemy);
    autoLog(
      table,
      tossed +
        '「' +
        nameOf(code) +
        '」이(가) ' +
        (place ? '「' + placeWord(place) + '」에 ' : '') +
        '출현 — 「' +
        nameOf(item.code) +
        '」을(를) 붙였어요.',
    );
    if (!place) {
      log(
        table,
        '알림 — 「' +
          nameOf(code) +
          '」이(가) 나올 장소를 하나로 정하지 못해 ' +
          seat.name +
          '의 장소에 두었어요. 카드대로 옮겨 주세요(교전은 걸지 않았어요).',
      );
    }
  }

  /* 「당신의 위치에서 가장 먼 장소에 부착」(이자벨을 찾아서) — 하나로 못 정하면 위협 영역에 두고 알린다. */
  function effectAttachFarthest(table, seat, item) {
    const place = placeFrom(table, seat, 'far');
    if (!place) {
      effectToThreat(table, seat, item);
      log(table, '알림 — 가장 먼 장소를 하나로 정하지 못했어요. 「' + nameOf(item.code) + '」을(를) 그 장소로 옮겨 주세요.');
      return;
    }
    if (takeFromHand(seat, item)) {
      place.attach = (place.attach || []).concat(item.code);
      moveLog(table, '「' + nameOf(item.code) + '」을(를) 「' + placeWord(place) + '」에 부착했어요.', item.code, { place });
    }
  }

  /* 판정 없이 회피(교활한 움직임 「같은 장소의 적 모두」 · 유인 「엘리트가 아닌 적 하나」 — 하나로 정해질 때만, 아니면 알림). */
  function effectAutoEvade(table, seat, item, effect) {
    const elite = (enemy) => /\bElite\b/.test(String((MKH.data.card(enemy.code) || {}).traits_en || ''));
    const here = table.enemies.filter(
      (enemy) => seat.at && enemy.at === seat.at && (effect.all || !elite(enemy)) && (!effect.trait || hasTraitCode(enemy.code, effect.trait)),
    );
    if (!effect.all && here.length > 1) {
      const picked = oneFoe(table, seat, item, effect, here);
      if (!picked) {
        return;
      }
      here.splice(0, here.length, picked);
    }
    here.forEach((enemy) => slipAway(table, enemy));
    here.forEach((enemy) => evadedForced(table, seat, enemy));
    log(
      table,
      seat.name +
        ': 「' +
        nameOf(item.code) +
        '」 — ' +
        (here.length ? here.map((enemy) => nameOf(enemy.code)).join(', ') + '을(를) 회피했어요(소진 · 교전 해제).' : '회피할 적이 없어요.'),
    );
  }

  function effectExhaustAssets(table, seat) {
    seat.play.forEach((asset) => (asset.exhausted = true));
    log(table, seat.name + ': 조종하는 자산을 모두 소진했어요.');
  }

  function effectHorrorPerDamage(table, seat, item, effect) {
    const horror = Math.floor(seat.damage / effect.per);
    seat.horror += horror;
    log(table, seat.name + ': 피해 ' + seat.damage + ' → 공포 ' + horror + '.');
  }

  /* 12-17 08:36: 「같은 카드가 없는 가장 가까운 장소에 붙인다」 — 내 장소부터 거리 차례로, 그 거리의 후보가 하나일 때만(여럿이면 내 장소에 두지 않고 알림). */
  function effectAttachNearest(table, seat, item, effect = {}) {
    const from = seat && placeOf(table, seat.at);
    if (item.shown === undefined || !from) {
      return;
    }
    /* 12-19: 「가장 가까운 [[특성]] 장소」(끈끈한 발 · 차원의 틈) — 그 특성 장소만. */
    const free = (place) =>
      !(place.attach || []).some((other) => (other.code || other) === item.code) && (!effect.trait || hasTrait(place, effect.trait));
    const seen = new Set([from.uid]);
    let layer = [from];
    while (layer.length) {
      const hits = layer.filter(free);
      if (hits.length === 1) {
        shownTo(table, item.shown, 'place', hits[0].uid);
        return;
      }
      if (hits.length > 1) {
        log(
          table,
          '알림 — 「' + nameOf(item.code) + '」을(를) 붙일 가장 가까운 장소가 ' + hits.length + '곳이에요. 공개한 카드를 눌러 골라 붙여 주세요.',
        );
        return;
      }
      layer = Array.from(new Set(layer.flatMap((place) => neighbors(table, place)))).filter((place) => !seen.has(place.uid));
      layer.forEach((place) => seen.add(place.uid));
    }
    log(table, '알림 — 「' + nameOf(item.code) + '」을(를) 붙일 장소가 없어요. 카드대로 처리해 주세요.');
  }

  /* 조건 급증: 맞으면 한 장 더 뽑는다(키워드 급증과 같은 길). */
  const SURGE_CHECKS = {
    '단서 없음': (table, seat) => !seat.clues,
    '장소 단서 없음': (table, seat) => !(placeOf(table, seat.at) || {}).clues,
    '범람 없음': (table, seat) => !(placeOf(table, seat.at) || {}).flood,
    '그림자 적 없음': (table) => !table.enemies.some((enemy) => enemy.shadow),
    '적 없음': (table) => !table.enemies.length,
    '특성 적 없음': (table, seat, effect) => !table.enemies.some((enemy) => hasTraitCode(enemy.code, effect.trait)),
  };

  function effectSurgeIf(table, seat, item, effect) {
    if (seat && SURGE_CHECKS[effect.when](table, seat, effect)) {
      autoLog(table, '「' + nameOf(item.code) + '」 — 급증(' + effect.when + (effect.trait ? ' ' + effect.trait : '') + '): 한 장 더 뽑아요.');
      drawEncounter(table, seat, true);
    } else if (seat && effect.elseByHand) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 급증 조건이 아니에요. 나머지 폭로는 카드대로 손으로 해 주세요.');
    }
  }

  function effectAttachHere(table, seat, item) {
    const place = placeOf(table, seat.at);
    if (item.shown === undefined || !place) {
      return;
    }
    /* 12-23: 「장소마다 1장」이라고 적힌 카드만 막고 버린다(전에는 그런 말이 없는 카드도 둘째 장을 못 붙였다). */
    if (overflowDiscarded(table, seat, item, 'place')) {
      return;
    }
    shownTo(table, item.shown, 'place', seat.at);
  }

  /* 12-17 11:30 망령 「응」: 「Attach to your location.」 사건(바리케이드 · 미끼 · 매복 · 함정 …) — 낸 뒤 버린 더미가 아니라 내 장소에 붙는다(주인 = 낸 조사자).
     붙은 뒤의 일(적이 못 들어옴 · 들어오면 반응 …)은 카드 글대로 사람이. 같은 장소에 같은 카드가 이미 있으면 붙이지 않고 알린다. */
  function effectAttachPlayedHere(table, seat, item) {
    /* 12-23: 폭로 줄에 「내 장소에 붙이기」로 적힌 재앙은 공개한 카드라 버린 더미에 없다. */
    if (item.shown !== undefined) {
      effectAttachHere(table, seat, item);
      return;
    }
    const place = placeOf(table, seat.at);
    const at = seat.discard.lastIndexOf(item.code);
    if (!place || at < 0) {
      log(table, '알림 — 「' + nameOf(item.code) + '」을(를) 붙일 장소가 없어요(버린 더미에 있어요).');
      return;
    }
    const full = limitReached(table, seat, item.code, ['place']);
    if (full) {
      log(table, '알림 — 「' + placeWord(place) + '」: 「' + nameOf(item.code) + '」은(는) ' + limitWords(full) + ' — 버린 더미에 뒀어요.');
      return;
    }
    seat.discard.splice(at, 1);
    const uses = MKH.auto.startingUses(item.code, Math.max(1, table.order.length));
    place.attach = (place.attach || []).concat({ code: item.code, owner: seat.id, tokens: uses });
    autoLog(table, '「' + nameOf(item.code) + '」을(를) 「' + placeWord(place) + '」에 붙였어요 — 붙은 뒤의 일은 카드 글대로.');
  }

  /* 이 카드 버리기: 주요사건 옆의 카드(item.side)면 조우 버린 더미로, 장소에 부착된 카드(item.place)면 그 장소에서 떼어,
     플레이 · 위협 영역의 카드면 그 영역에서 버린 더미로. */
  /* 12-21 「Return X to your hand」(돋보기): 플레이 영역의 이 카드를 주인 손으로. 봉인한 토큰은 주머니로. */
  function effectSelfBackToHand(table, seat, item) {
    const spot = selfSpot(table, item);
    if (!spot || spot.kind !== 'seat') {
      log(table, '알림 — 「' + nameOf(item.code) + '」은(는) 플레이 영역에 없어 손으로 되돌리지 못했어요.');
      return;
    }
    const { seat: owner, card } = spot;
    leaveZones(table, owner, card);
    freeSeals(table, card);
    owner.hand.push(card.code);
    moveLog(table, owner.name + ': 「' + nameOf(card.code) + '」을(를) 손으로 되돌렸어요.', card.code, { seat: owner });
  }

  function effectDiscardSelf(table, seat, item) {
    /* 12-19 협상 단추: 판의 적이면 조우 버린 더미로, 판정 뒤(성공하면 …)에 받은 카드 자리 사본이면 진짜 카드를 찾아서(078_parley selfSpot). */
    const spot = (item.uid || item.host) && !item.side ? selfSpot(table, item) : null;
    if (spot && spot.kind === 'enemy') {
      discardEnemy(table, spot.card.uid);
      return;
    }
    if (spot && spot.kind === 'seat' && spot.card !== item) {
      effectDiscardSelf(table, spot.seat, spot.card);
      return;
    }
    if (spot && spot.kind === 'host') {
      const holder = seatList(table).find((one) => one.play.includes(spot.host));
      detachCard(table, (holder ? holder.id : 'enemy') + ':' + spot.host.uid, spot.index);
      return;
    }
    if (item.thread || (spot && spot.kind === 'thread')) {
      leaveThread(table, item.uid, 'discard');
      return;
    }
    if (item.side || (spot && spot.kind === 'side')) {
      leaveAgendaSide(table, item.uid, '');
      return;
    }
    const place = item.place && placeOf(table, item.place);
    if (place) {
      const index = (place.attach || []).findIndex((entry) => (entry.code || entry) === item.code);
      if (index >= 0) {
        moveAttached(table, place, index, 'discard');
      }
      return;
    }
    leaveZones(table, seat, item);
    table.bag.push(...(item.sealed || []));
    discardPileOf(table, seat, item.code).push(item.code);
    moveLog(table, seat.name + ': 「' + nameOf(item.code) + '」을(를) 버렸어요.', item.code, { seat });
  }

  /* 라운드에 한 번, 같은 카드 가운데 한 장만 버린다(구문 「한 장만 버리기」 — 깊은 어둠 · 다락방의 비밀 등). 라운드 끝(roundEndForced)이 table.roundOnce 를 둔다. */
  function effectDiscardOneCopy(table, seat, item) {
    const done = table.roundOnce || [];
    if (!done.includes(item.code)) {
      done.push(item.code);
      effectDiscardSelf(table, seat, item);
    }
  }

  /* 주요사건 옆 자리의 카드 한 장을 조우 버린 더미(seatId 가 빈 글) 또는 그 조사자의 위협 영역으로. 12-14 망령 「손으로 할 수도 있어야」: 탁자 창에서도 같은 길. */
  function leaveAgendaSide(table, uid, seatId) {
    const index = (table.agendaSide || []).findIndex((item) => item.uid === uid);
    if (index < 0) {
      return;
    }
    const [item] = table.agendaSide.splice(index, 1);
    freeSeals(table, item);
    const seat = table.seats[seatId];
    if (seat) {
      seat.threat.push({ uid: nextUid(table), code: item.code, exhausted: false, tokens: 0 });
      moveLog(table, seat.name + ': 주요사건 옆의 「' + nameOf(item.code) + '」을(를) 위협 영역에 놓았어요.', item.code, { seat });
    } else {
      table.enc.discard.push(item.code);
      moveLog(table, '주요사건 옆의 「' + nameOf(item.code) + '」을(를) 버렸어요.', item.code);
    }
  }

  /* 판정에 실패하면 이 카드를 위협 영역에(구문 「실패하면 위협 영역에」) — 「실패 효과 받기」 때(takeFailEffects). 공개한 줄의 카드만. */
  function effectFailThreat(table, seat, item) {
    if (table.test && item.shown !== undefined) {
      table.test.onFailThreat = { code: item.code, seat: seat.id };
    }
  }

  /* 판정에 성공하면 이 카드를 버린다(구문 「성공하면 이 카드 버리기」) — 판정을 끝낼 때(endTest → discardOnSuccess). */
  function effectSuccessDiscard(table, seat, item) {
    if (table.test) {
      table.test.onSuccess = { seat: seat.id, uid: item.uid || '' };
    }
  }

  /* 12-19 차원문 봉인: 단추가 연 판정에 성공하면 하는 일을 걸어 둔다(endTest → successDoEffects). */
  function effectSuccessDo(table, seat, item, effect) {
    if (table.test) {
      table.test.successDo = (table.test.successDo || []).concat(laterEntry(table, seat, item, effect));
    }
  }
  /* 12-19 협상 단추: 판정을 끝낼 때 「이 카드」를 다시 찾을 수 있게 누른 카드의 자리(uid · 장소)도 적어 둔다(078_parley selfSpot). */
  /* 12-22: 고른 대상(table.target)도 — 「성공하면 적 쓰러뜨리기」가 판정을 열 때 고른 그 적에게. */
  function laterEntry(table, seat, item, effect) {
    return {
      seat: seat.id,
      code: item.code,
      uid: item.uid || '',
      place: item.place || '',
      host: item.host || '',
      target: table.target || '',
      effects: effect.effects,
    };
  }
  function successDoEffects(table) {
    laterEffects(table, table.test.successDo);
  }
  function laterEffects(table, entries) {
    const margin = table.test ? testMargin(table, testResult(table)) : undefined;
    (entries || []).forEach((entry) => {
      const seat = table.seats[entry.seat];
      if (seat) {
        table.target = entry.target;
        withLiveItem(table, entry, margin, (item) => runEffects(table, seat, item, entry.effects));
        delete table.target;
      }
    });
  }

  /* 12-19 중심 차원 관문 면: 그 특성의 적에게 피해(구문 「특성 적 피해 …」). 여럿이면 고른 적에게. */
  function effectTraitEnemyHit(table, seat, item, effect) {
    const targets = table.enemies.filter((enemy) => hasTraitCode(enemy.code, effect.trait));
    const enemy = oneFoe(table, seat, item, effect, targets);
    if (!enemy && targets.length) {
      return;
    }
    if (!enemy || foeUnhurt(table, seat, enemy)) {
      log(
        table,
        '알림 — 「' +
          nameOf(item.code) +
          '」: ' +
          (enemy ? '「' + nameOf(enemy.code) + '」은(는) 피해를 받지 않아요.' : effect.trait + ' 적이 판에 없어요.'),
      );
      return;
    }
    if (effect.cost && !payTraitHit(table, seat, item, effect.cost)) {
      return;
    }
    const count = effect.margin && (item.margin || 0) >= effect.margin ? effect.bigCount : effect.count;
    enemy.damage += count;
    autoLog(table, '「' + nameOf(item.code) + '」 — 「' + nameOf(enemy.code) + '」에게 피해 ' + count + '.');
    defeatIfDead(table, enemy);
  }

  /* 대가: 그 장소 둘레의 단서를 먼저, 모자라면 내 단서. 둘 다 모자라면 false. */
  function payTraitHit(table, seat, item, cost) {
    const place = table.places.find((one) => one.code === cost.code);
    if (place && (place.around || 0) >= cost.around) {
      place.around -= cost.around;
      log(table, seat.name + ': 「' + placeWord(place) + '」 둘레의 단서 ' + cost.around + '을(를) 치웠어요(둘레 ' + place.around + ').');
      return true;
    }
    if (seat.clues >= cost.clues) {
      seat.clues -= cost.clues;
      log(table, seat.name + ': 단서 ' + cost.clues + '을(를) 냈어요.');
      return true;
    }
    log(table, '알림 — 「' + nameOf(item.code) + '」: 둘레 단서 ' + cost.around + '도, 내 단서 ' + cost.clues + '도 모자라 피해를 주지 못했어요.');
    return false;
  }

  /* 12-19 외부 신들의 전쟁: 내 단서를 그 장소의 「둘레」에(place.around — 장소의 단서가 아니라 발견할 수 없다). */
  function effectAroundClue(table, seat, item, effect) {
    const place = table.places.find((one) => one.code === effect.code);
    const count = Math.min(seat.clues, effect.count);
    if (!place || !count) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: ' + (place ? '낼 단서가 없어요.' : '「' + nameOf(effect.code) + '」이(가) 판에 없어요.'));
      return;
    }
    seat.clues -= count;
    place.around = (place.around || 0) + count;
    log(table, seat.name + ': 단서 ' + count + '을(를) 「' + placeWord(place) + '」 둘레에 놓았어요(둘레 ' + place.around + ').');
  }

  /* 부착된 장소에 있는 조사자마다 피해 · 공포(구문 「부착된 장소의 조사자마다 공포 +1」). */
  function effectHitAttachedPlace(table, seat, item, effect) {
    standingSeats(table)
      .filter((other) => other.at && other.at === item.place)
      .forEach((other) => {
        other[effect.take] += effect.count;
        log(table, other.name + ': 「' + nameOf(item.code) + '」 — ' + TAKE_WORDS[effect.take] + ' ' + effect.count + '.');
      });
  }

  function effectDiscover(table, seat, item, effect) {
    const place = placeOf(table, seat.at);
    const found = Math.min(
      effect.count,
      place && !clueBarred(table, place, true) && !ruleBarred(table, seat, '단서 찾기', '단서를 발견하지 못해요')
        ? clueCap(table, place, place.clues)
        : 0,
    );
    if (found) {
      place.clues -= found;
      seat.clues += found;
    }
    log(table, seat.name + ': 단서 ' + found + '개를 발견했어요.');
  }

  /* 12-10 00:35 망령 「응 계속 해」: 대상을 고르는 일(구문 「적 피해 1」 · 「치유 피해|공포 1」). 고른 대상은 누르는 동안 table.target 에 있다.
     적은 uid, 치유는 「자리:damage」 · 「자리:horror」. */
  /* 12-17 09:34 피해를 받지 않는 적: 그 적의 「피해 안 받음」, 또는 지금 주요사건 · 목적의 「적 피해 막기: <특성|카드>」. */
  function enemyImmune(table, enemy) {
    if (MKH.auto.noDamage(enemy.code) || marksOf(enemy, '피해 안 받음') || alwaysRule(table, enemy, '피해 안 받음')) {
      return true;
    }
    return currentThreadCodes(table).some((code) =>
      MKH.auto
        .shieldEnemies(code)
        .some((who) => who === enemy.code || hasTraitCode(enemy.code, who) || englishName(enemy.code) === who.toLowerCase()),
    );
  }

  function effectHitEnemy(table, seat, item, effect) {
    const enemy = table.enemies.find((other) => other.uid === table.target);
    if (enemy && foeUnhurt(table, seat, enemy)) {
      tellImmune(table, enemy);
    } else if (enemy) {
      const dealt = cappedDamage(table, enemy, effect.count, false);
      enemy.damage += dealt;
      noteLog(table, seat.name + ': 「' + nameOf(enemy.code) + '」에게 피해 ' + dealt + '.');
      defeatIfDead(table, enemy);
    }
  }

  function effectHeal(table, seat, item, effect) {
    const [seatId, kind, frost] = String(table.target || '').split(':');
    const healed = table.seats[seatId];
    if (healed && frost) {
      healSpot(table, seat, woundSpot(table, frost), kind, 1);
    } else if (healed && effect.kinds.includes(kind) && !healBarred(table, healed, kind)) {
      healed[kind] = Math.max(0, healed[kind] - effect.count);
      log(table, seat.name + ': ' + healed.name + '의 ' + TAKE_WORDS[kind] + ' ' + effect.count + '을(를) 치유했어요.');
    }
  }

  /* 그 단추가 대상을 골라야 하면 후보 [{ id, enemy(uid) } | { id, seat, take, count } | { id, who }], 아니면 null(대상 창 — dialogs.js targetHtml 이 그림과 함께 보여 준다). 적 = 같은 장소의 적, 치유 = 같은 장소의 조사자가 받은 피해 · 공포(0 인 것은 빼고). */
  function buttonTargets(table, seat, item, index) {
    const button = MKH.auto.buttons((item || { code: seat.code }).code)[index];
    return effectTargets(table, seat, button.effects);
  }

  /* 12-17 09:44: 손에서 낼 때 대상을 골라야 하는 카드(「내면: 조사자 고르기; 카드 뽑기 3」 · 「내면: 치유 피해 2」)의 후보 — 단추와 같은 길. */
  function playTargets(table, seat, code) {
    return asIfThere(table, seat, code, () => effectTargets(table, seat, MKH.auto.onPlay(code)));
  }

  function effectTargets(table, seat, effects) {
    const effect = effects.find((other) => other.target);
    if (!effect) {
      return null;
    }
    if (effect.target === 'enemy') {
      return table.enemies.filter((enemy) => enemyInReach(table, seat, effect, enemy)).map((enemy) => ({ id: enemy.uid, enemy: enemy.uid }));
    }
    if (effect.target === 'seat') {
      return seatChoices(table, seat, effect).map((other) => ({ id: other.id, who: other.id }));
    }
    return standingSeats(table)
      .filter((other) => seat.at && other.at === seat.at)
      .flatMap((other) =>
        effect.kinds
          .filter((kind) => other[kind] > 0)
          .map((kind) => ({ id: other.id + ':' + kind, seat: other.id, take: kind, count: Math.min(effect.count, other[kind]) }))
          .concat(frostTargets(other, effect.kinds)),
      );
  }

  /* 적 피해의 후보: 같은 장소(기본), 「@ 장소 특성 X」면 그 특성 장소의 적(「빼고 Y」 특성 적은 빼고). */
  /* 12-19 「교전한 적」(engagedOnly)이면 나와 교전한 적만. 「빼고」 특성은 어느 쪽이든 뺀다(정예 빼고). */
  function enemyInReach(table, seat, effect, enemy) {
    const place = placeOf(table, enemy.at);
    const near = effect.engagedOnly
      ? enemy.engaged === seat.id
      : effect.placeTrait
        ? Boolean(place) && hasTrait(place, effect.placeTrait)
        : Boolean(seat.at) && enemy.at === seat.at;
    return (
      near &&
      !(effect.notTrait && hasTraitCode(enemy.code, effect.notTrait)) &&
      (!effect.trait || hasTraitCode(enemy.code, effect.trait)) &&
      (!effect.exhausted || enemy.exhausted)
    );
  }

  /* 「인원」이 붙은 수(조사자당)는 조사자 수만큼, 아니면 1. */
  function perInvestigators(table, effect) {
    return effect.per ? Math.max(1, table.order.length) : 1;
  }

  /* 「조사자 고르기」의 후보: 같은 장소(기본) · 이어진 곳까지 · 아무나, 「다른」이면 나는 빼고. */
  function seatChoices(table, seat, effect) {
    const here = placeOf(table, seat.at);
    const near = here ? neighbors(table, here).map((place) => place.uid) : [];
    const reaches = {
      '같은 장소': (other) => seat.at && other.at === seat.at,
      '이어진 곳까지': (other) => seat.at && (other.at === seat.at || near.includes(other.at)),
      아무나: () => true,
    };
    return standingSeats(table).filter(
      (other) => reaches[effect.reach](other) && !(effect.other && other.id === seat.id) && !(effect.once && !eachFree(table, '고르기/' + other.id)),
    );
  }

  /* 고른 것을 읽히는 말로: 토큰 이름(skull → 해골)은 기호 표로. */
  function choiceWords(name) {
    return MKH.text.ICONS[name] || name;
  }

  /* 12-17 02:52 은코시 마바티: 방금 뽑은 추종자 · 석판 · 옛 존재 하나를 주머니에 되돌리고, 고른 인장 토큰을 주머니에서 꺼내 대신 공개한다. */
  function effectSigilSwap(table, seat, item, effect) {
    const at = table.drawn.findLastIndex((token) => effect.tokens.includes(token));
    const sigil = table.bag.indexOf(item.hypothesis);
    if (at < 0 || sigil < 0) {
      log(
        table,
        '알림 — 「' +
          nameOf(item.code) +
          '」: ' +
          (at < 0 ? '바꿀 기호 토큰이 없어요' : '주머니에 인장(' + choiceWords(item.hypothesis) + ')이 없어요') +
          '.',
      );
      return;
    }
    const [returned] = table.drawn.splice(at, 1, table.bag.splice(sigil, 1)[0]);
    table.bag.push(returned);
    log(table, '「' + nameOf(item.code) + '」: ' + choiceWords(returned) + ' 대신 인장 ' + choiceWords(item.hypothesis) + '을(를) 공개해요.');
  }

  /* 12-17 08:19 망령 「자동화 할만한건 하자」 — 장소 · 주요사건 강제 효과의 일. */
  function effectDrawEncounter(table, seat, item, effect) {
    if (!seat) {
      return;
    }
    for (let left = effect.count; left > 0; left -= 1) {
      drawEncounter(table, seat, true);
    }
  }

  /* 12-17 09:34 「그 공격을 취소한다」: 가장 최근 적의 공격(table.lastAttack)으로 받은 피해 · 공포를 되돌린다(같은 장소의 공격만 — 카드 글대로 사람이 본다). */
  function effectCancelAttack(table, seat, item) {
    const attack = table.lastAttack;
    const target = attack && !attack.cancelled && table.seats[attack.seat];
    if (!target) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 무를 공격이 없어요. 피해 · 공포를 손으로 되돌려 주세요.');
      return;
    }
    target.damage = Math.max(0, target.damage - attack.damage);
    target.horror = Math.max(0, target.horror - attack.horror);
    /* 12-17 09:44: 기록은 남겨 둔다 — 뒤의 일(「공격한 적 피해 1」 · 「공격받은 조사자」)이 같은 공격을 읽는다. 두 번 무르지는 않는다. */
    attack.cancelled = true;
    autoLog(
      table,
      '「' + nameOf(item.code) + '」 — ' + target.name + '이(가) 받은 공격(피해 ' + attack.damage + ' · 공포 ' + attack.horror + ')을 취소했어요.',
    );
  }

  /* 「그 카드의 폭로 효과를 취소한다」: 이 조사자가 가장 최근에 뽑은 재앙을 버린다(위협 영역 · 장소 · 주요사건 옆 · 공개한 줄에서). 폭로로 이미 생긴 일은 되돌리기로. */
  function effectCancelReveal(table, seat, item) {
    const last = table.lastReveal;
    const drawer = last && table.seats[last.seat];
    /* 12-17 09:44: 「당신의 장소에 있는 조사자가 재앙을 뽑았을 때」 — 같은 장소의 다른 조사자가 뽑은 재앙도 취소한다. */
    if (!drawer || !(drawer.id === seat.id || (seat.at && drawer.at === seat.at))) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 취소할 재앙을 찾지 못했어요. 카드대로 손으로 해 주세요.');
      return;
    }
    delete table.lastReveal;
    const code = last.code;
    const shown = shownList(table);
    const shownAt = shown.map((entry) => entry.code).lastIndexOf(code);
    const threatAt = drawer.threat.map((other) => other.code).lastIndexOf(code);
    const place = table.places.find((other) => (other.attach || []).some((entry) => (entry.code || entry) === code));
    const side = (table.agendaSide || []).find((entry) => entry.code === code);
    const onThread = threadDecks(table)
      .flatMap((name) => table[name].attached || [])
      .find((entry) => entry.code === code);
    if (shownAt >= 0) {
      table.enc.shown = shown.filter((entry, index) => index !== shownAt);
    } else if (threatAt >= 0) {
      drawer.threat.splice(threatAt, 1);
    } else if (place) {
      place.attach = place.attach.filter((entry) => (entry.code || entry) !== code);
    } else if (side) {
      table.agendaSide = table.agendaSide.filter((entry) => entry !== side);
    } else if (onThread) {
      threadDecks(table).forEach((name) => {
        table[name].attached = (table[name].attached || []).filter((entry) => entry !== onThread);
      });
    } else {
      log(table, '알림 — 「' + nameOf(code) + '」이(가) 판에 없어요. 폭로로 생긴 일만 손으로 되돌려 주세요.');
      return;
    }
    table.enc.discard.push(code);
    autoLog(table, '「' + nameOf(item.code) + '」 — 「' + nameOf(code) + '」의 폭로를 취소하고 버렸어요(폭로로 이미 생긴 일은 되돌리기 · − + 로).');
  }

  /* ── 이야기 카드(12-17 11:43 망령 「해」) ──
     뒷면 이야기 창의 「뒷면 글대로 처리」: 이야기 카드 줄(「이야기: …」)의 일을 앞면 카드에 한다 — ctx = { story: 이야기 카드, place: 장소 uid(장소 뒷면), front: 앞면 카드 }.
     「주요목적 넘길 수 있음」은 고르는 일이라 창의 단추로만(여기서는 하지 않는다). */
  const STORY_STEPS = [
    [/^모두 옮기기 (.+)$/, storyMoveAll],
    [/^붙은 카드 버리기$/, storyDiscardAttached],
    [/^승점 더미로$/, storyToVictory],
  ];

  /* 12-22: 표에 없는 일은 카드 효과로 — 앞면 카드가 「이 카드」, 카드를 뒤집은 조사자(없으면 그 장소 · 차례인 조사자)가 「나」. */
  function storyResolve(table, ctx) {
    const seat =
      table.seats[ctx.seat] || seatList(table).find((one) => ctx.place && one.at === ctx.place) || table.seats[table.active] || seatList(table)[0];
    /* 판 밖의 이야기 카드(더미에서 뽑음 · 따로 둠)면 「여기」는 그 조사자의 장소다. */
    const loose = ctx.story === ctx.front || !(ctx.uid || ctx.place);
    const item = { code: ctx.front, uid: ctx.uid || '', place: ctx.place || (loose ? seat.at : '') };
    MKH.auto.storySteps(ctx.story).forEach((step) => {
      const hit = STORY_STEPS.map(([pattern, run]) => [step.match(pattern), run]).find(([found]) => found);
      if (hit) {
        hit[1](table, ctx, hit[0]);
      } else if (step !== '주요목적 넘길 수 있음') {
        runEffects(table, seat, item, MKH.auto.parseSteps(step));
      }
    });
    autoLog(table, '「' + nameOf(ctx.story) + '」 — 뒷면 글대로 처리했어요.');
  }

  function storyMoveAll(table, ctx, found) {
    const target = table.places.find((place) => standsFor(table, place, found[1]));
    if (!target || !ctx.place) {
      log(table, '알림 — 「' + nameOf(found[1]) + '」이(가) 판에 없어요. 조사자 · 적을 손으로 옮겨 주세요.');
      return;
    }
    const here = (item) => item.at === ctx.place;
    seatList(table)
      .filter(here)
      .forEach((seat) => (seat.at = target.uid));
    table.enemies.filter(here).forEach((enemy) => (enemy.at = target.uid));
  }

  function storyDiscardAttached(table, ctx) {
    const place = placeOf(table, ctx.place);
    while (place && (place.attach || []).length) {
      moveAttached(table, place, 0, 'discard');
    }
  }

  /* 앞면 카드를 승점 더미로: 장소면 판에서 빼고(남은 조사자 · 적은 자리를 비움), 버린 더미 · 따로 둔 곳 · 위협 영역에 있으면 거기서. */
  function storyToVictory(table, ctx) {
    const place = placeOf(table, ctx.place);
    const spot = selfSpot(table, { code: ctx.front, uid: ctx.uid || '', place: ctx.place || '' });
    if (spot && spot.kind !== 'place') {
      LEAVE_SELF[spot.kind](table, spot);
    } else if (place) {
      table.places = table.places.filter((other) => other !== place);
      seatList(table)
        .filter((seat) => seat.at === place.uid)
        .forEach((seat) => (seat.at = ''));
      table.enemies.filter((enemy) => enemy.at === place.uid).forEach((enemy) => (enemy.at = ''));
    } else {
      [table.enc.discard, table.aside].concat(seatList(table).map((seat) => seat.discard)).forEach((pile) => {
        const at = pile.indexOf(ctx.front);
        if (at >= 0) {
          pile.splice(at, 1);
        }
      });
      seatList(table).forEach((seat) => (seat.threat = seat.threat.filter((item) => item.code !== ctx.front)));
    }
    if (!table.victory.includes(ctx.front)) {
      table.victory.push(ctx.front);
    }
  }

  /* ── 적-장소(12-17 11:30 망령 「응」 — 헴록 저택 13장) ──
     규칙(헴록 골짜기 캠페인 규칙서): 적-장소는 적이면서 장소이고, 그 적은 그 장소에 있다. 조사 · 전투 · 회피가 다 되고, 뒤집혀도 조사자 · 적 · 붙은 카드 · 토큰은 그대로.
     쓰러뜨리면 승점 더미로 가고 빈 자리가 남는다 — 그 위층 장소들이 한 층씩 내려오고, 있던 조사자 · 적은 내려온 장소로(위가 비었으면 이웃 장소를 사람이 고른다).
     탁자는 장소를 그대로 두고(카드만 적-장소 면으로) 같은 장소에 「몸」 적(enemy.body = 장소 uid)을 세운다 — 판정 · 피해 · 공격은 적의 길 그대로. */
  function isEnemyLocation(code) {
    return (MKH.data.card(code) || {}).type_code === 'enemy_location';
  }

  /* 이 장소 카드의 적-장소 면(back_link 가 적-장소인 카드) — 없으면 빈 글. */
  function enemyFaceOf(code) {
    const back = (MKH.data.card(code) || {}).back_link;
    return back && isEnemyLocation(back) ? back : '';
  }

  function bodyOf(table, place) {
    return table.enemies.find((enemy) => enemy.body === place.uid);
  }

  function flipToEnemy(table, place) {
    const face = enemyFaceOf(place.code);
    if (face) {
      place.front = place.code;
      place.code = face;
    }
    if (!isEnemyLocation(place.code) || bodyOf(table, place)) {
      return false;
    }
    place.revealed = true;
    const body = {
      uid: nextUid(table),
      code: place.code,
      damage: place.bodyDamage || 0,
      exhausted: false,
      at: place.uid,
      engaged: '',
      body: place.uid,
    };
    table.enemies.push(body);
    delete place.bodyDamage;
    log(table, '「' + nameOf(place.front || place.code) + '」을(를) 적-장소 면 「' + placeWord(place) + '」(으)로 뒤집었어요.');
    enemyFlipEffects(table, place, body);
    return true;
  }

  /* 뒤집힐 때의 강제(구문 「뒤집히면( 이어진 곳까지)( 단서 있으면): …」) — 그 장소(· 이어진 장소)의 조사자마다. 알림뿐이면 한 번. */
  function enemyFlipEffects(table, place, body) {
    if (!autoOn(table)) {
      return;
    }
    MKH.auto.enemyFlipLines(place.code).forEach((line) => {
      if (line.needClues && !place.clues) {
        return;
      }
      const reach = [place.uid].concat(line.near ? neighbors(table, place).map((other) => other.uid) : []);
      const seats = line.effects.every((effect) => effect.op === 'tell')
        ? standingSeats(table).slice(0, 1)
        : standingSeats(table).filter((seat) => reach.includes(seat.at));
      seats.forEach((seat) => runEffects(table, seat, { code: body.code, place: place.uid }, line.effects));
    });
  }

  function flipToLocation(table, place) {
    const body = bodyOf(table, place);
    if (body) {
      place.bodyDamage = body.damage;
      table.enemies = table.enemies.filter((enemy) => enemy !== body);
    }
    if (place.front) {
      place.code = place.front;
      delete place.front;
    }
    log(table, '「' + placeWord(place) + '」을(를) 장소 면으로 되돌렸어요(피해는 카드에 남겨 둠).');
  }

  /* 쓰러진 적-장소: 승점 더미로(defeatEnemy 가 넣음), 장소를 빼고 같은 열의 위층 장소들을 한 층씩 내린다. */
  function enemyLocationDown(table, body) {
    const place = placeOf(table, body.body);
    if (!place) {
      return;
    }
    const above = table.places.filter((other) => other.col === place.col && other.row < place.row).sort((left, right) => right.row - left.row);
    const landing = above[0];
    table.places = table.places.filter((other) => other !== place);
    above.forEach((other) => (other.row += 1));
    const here = (item) => item.at === place.uid;
    seatList(table)
      .filter(here)
      .forEach((seat) => (seat.at = landing ? landing.uid : ''));
    table.enemies.filter(here).forEach((enemy) => (enemy.at = landing ? landing.uid : ''));
    if (landing) {
      autoLog(
        table,
        '「' + placeWord(place) + '」 자리에 위층 장소들이 한 층씩 내려왔어요. 있던 조사자 · 적은 「' + placeWord(landing) + '」(으)로.',
      );
    } else {
      log(table, '알림 — 「' + placeWord(place) + '」 위에 장소가 없어요. 있던 조사자는 판 위 띠에서 이웃 장소를 골라 주세요(적은 판 밖에).');
    }
  }

  function effectPlaceBodyAttack(table, seat) {
    const body = table.enemies.find((enemy) => enemy.body && enemy.at === seat.at);
    if (body) {
      enemyHits(table, body, seat);
    }
  }

  /* 12-17 09:44 망령 「다른 조사자를 고르거나 효과를 바꾸는 카드 … 검토해보자」: 방금 공격(table.lastAttack)을 읽는 일 —
     공격한 적에게 피해(반격 · 영웅적인 구출), 내가 대신 받기(응징 · 영웅적인 구출), 그 적과 교전, 적의 피해 + 공포만큼 축복(운명의 손). */
  function lastAttacker(table, item) {
    const attack = table.lastAttack;
    const enemy = attack && table.enemies.find((other) => other.uid === attack.enemy);
    if (!enemy) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 방금 공격한 적이 판에 없어요. 카드대로 손으로 해 주세요.');
    }
    return enemy;
  }

  function effectHitAttacker(table, seat, item, effect) {
    const enemy = lastAttacker(table, item);
    if (enemy && foeUnhurt(table, seat, enemy)) {
      tellImmune(table, enemy);
    } else if (enemy) {
      enemy.damage += effect.count;
      autoLog(table, '「' + nameOf(item.code) + '」 — 공격한 「' + nameOf(enemy.code) + '」에게 피해 ' + effect.count + '.');
      defeatIfDead(table, enemy);
    }
  }

  function effectEngageAttacker(table, seat, item) {
    const enemy = lastAttacker(table, item);
    if (enemy) {
      enemy.engaged = seat.id;
      autoLog(table, '「' + nameOf(item.code) + '」 — ' + seat.name + '이(가) 「' + nameOf(enemy.code) + '」와(과) 교전해요.');
    }
  }

  function effectTakeAttack(table, seat, item) {
    const attack = table.lastAttack;
    const from = attack && !attack.cancelled && table.seats[attack.seat];
    if (!from || from.id === seat.id) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 대신 받을 공격이 없어요(다른 조사자가 방금 받은 공격만). 손으로 옮겨 주세요.');
      return;
    }
    from.damage = Math.max(0, from.damage - attack.damage);
    from.horror = Math.max(0, from.horror - attack.horror);
    seat.damage += attack.damage;
    seat.horror += attack.horror;
    attack.seat = seat.id;
    autoLog(
      table,
      '「' +
        nameOf(item.code) +
        '」 — ' +
        seat.name +
        '이(가) ' +
        from.name +
        ' 대신 공격(피해 ' +
        attack.damage +
        ' · 공포 ' +
        attack.horror +
        ')을 받았어요.',
    );
  }

  function effectBlessByAttack(table, seat, item) {
    const attack = table.lastAttack;
    if (!attack) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 방금 공격이 없어요. 축복 토큰을 손으로 넣어 주세요.');
      return;
    }
    const before = table.bag.length;
    for (let left = attack.damage + attack.horror; left > 0; left -= 1) {
      effectBagAdd(table, seat, item, { token: 'bless' });
    }
    autoLog(table, '「' + nameOf(item.code) + '」 — 주머니에 축복 토큰 ' + (table.bag.length - before) + '개.');
  }

  /* 최면을 거는 시선: 주머니에서 무작위 토큰 하나를 보고(주머니에 그대로), 기호 토큰이면 공격한 적에게 그 적의 피해(「피해 또는 공포」면 큰 쪽). */
  function effectGazeToken(table, seat, item, effect) {
    const enemy = lastAttacker(table, item);
    if (!enemy || !table.bag.length) {
      return;
    }
    const token = table.bag[Math.floor(Math.random() * table.bag.length)];
    const card = MKH.data.card(enemy.code) || {};
    const amount = effect.either ? Math.max(card.enemy_damage || 0, card.enemy_horror || 0) : card.enemy_damage || 0;
    autoLog(table, '「' + nameOf(item.code) + '」 — 주머니에서 ' + choiceWords(token) + '이(가) 나왔어요.');
    if (SYMBOL_TOKENS.includes(token)) {
      effectHitAttacker(table, seat, item, { count: amount });
    }
  }

  /* 방금 뽑은 조우 카드(table.lastReveal)를 이 조사자가 뽑은 것으로(「내가 처리할게!」 · 「이건 네가 처리해!」 · 순교자의 팔보호대):
     위협 영역의 카드와 공개 줄의 주인을 옮기고, 그 카드의 폭로가 연 판정이 열려 있으면 판정하는 조사자를 바꾼다. 폭로로 이미 받은 피해 · 공포는 손으로. */
  function effectTakeReveal(table, seat, item) {
    const last = table.lastReveal;
    const from = last && table.seats[last.seat];
    if (!from || from.id === seat.id) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 넘겨받을 조우 카드가 없어요. 카드대로 손으로 해 주세요.');
      return;
    }
    const threatAt = from.threat.map((other) => other.code).lastIndexOf(last.code);
    if (threatAt >= 0) {
      seat.threat.push(from.threat.splice(threatAt, 1)[0]);
    }
    shownList(table)
      .filter((entry) => entry.code === last.code && entry.seat === from.id)
      .forEach((entry) => (entry.seat = seat.id));
    const test = table.test;
    const moved = test && test.seat === from.id && test.source === last.code;
    if (moved) {
      test.seat = seat.id;
    }
    last.seat = seat.id;
    autoLog(
      table,
      '「' +
        nameOf(item.code) +
        '」 — 「' +
        nameOf(last.code) +
        '」을(를) ' +
        seat.name +
        '이(가) 뽑은 것으로' +
        (moved ? '(판정도 ' + seat.name + '이(가))' : '') +
        '. ' +
        from.name +
        '이(가) 폭로로 이미 받은 것은 손으로 옮겨 주세요.',
    );
  }

  /* 12-17 09:34 경보 수치(달의 어두운 면 · 카지노): 조사자마다 seat.alarm. */
  function raiseAlarm(table, seat, by) {
    seat.alarm = Math.min(table.alarmMost || Infinity, Math.max(table.alarmLeast || 0, (seat.alarm || 0) + by));
    autoLog(table, seat.name + ': 경보 ' + (by > 0 ? '+' : '') + by + ' → ' + seat.alarm + '.');
  }

  /* 지금 주요사건 · 목적의 「쓰러뜨린 특성 적 경보 +n」: 그 적을 쓰러뜨린 조사자(판정 중이면 판정한 사람, 아니면 차례인 사람). */
  function alarmOnDefeat(table, enemy) {
    const killer = table.seats[(table.test && table.test.seat) || table.active];
    currentThreadCodes(table).forEach((code) =>
      MKH.auto
        .alarmOnDefeat(code)
        .filter((rule) => hasTraitCode(enemy.code, rule.trait))
        .forEach((rule) => killer && raiseAlarm(table, killer, rule.count)),
    );
  }

  /* 12-17 08:54 결속 카드 찾기: 따로 둔 카드(앉을 때 결속 카드를 둔 곳)에서 그 번호를 손으로 n장 · 덱에 m장(섞기). 모자라면 알림. */
  function effectBondedFetch(table, seat, item, effect) {
    if (!seat) {
      return;
    }
    const take = (count) => {
      const got = [];
      while (got.length < count && table.aside.includes(effect.code)) {
        table.aside.splice(table.aside.indexOf(effect.code), 1);
        got.push(effect.code);
      }
      return got;
    };
    const toHand = take(effect.hand);
    const toDeck = take(effect.deck);
    seat.hand.push(...toHand);
    if (mixBarred(table, seat, toDeck)) {
      table.aside.push(...toDeck.splice(0));
    } else if (toDeck.length) {
      seat.deck = shuffle(seat.deck.concat(toDeck));
    }
    autoLog(
      table,
      seat.name +
        ': 결속 카드 「' +
        nameOf(effect.code) +
        '」 — 손 ' +
        toHand.length +
        '장' +
        (effect.deck ? ' · 덱에 ' + toDeck.length + '장' : '') +
        '.',
    );
    if (toHand.length + toDeck.length < effect.hand + effect.deck) {
      log(table, '알림 — 따로 둔 결속 카드 「' + nameOf(effect.code) + '」이(가) 모자라요. 카드대로 손으로 맞춰 주세요.');
    }
  }

  /* 12-17 08:54 「게임이 시작될 때 첫 손에 있으면 플레이」(타로 등): 멀리건을 마칠 때(또는 첫 단계로 넘어갈 때) 첫 손의 그 카드를 플레이 영역에. */
  function gameBeginsHand(table, seat) {
    openingToll(table, seat);
    if (!autoOn(table)) {
      return;
    }
    seat.hand
      .filter((code) => MKH.auto.openingPlay(code))
      .forEach((code) => {
        seat.hand.splice(seat.hand.indexOf(code), 1);
        putInPlay(table, seat, playItem(table, code));
        autoLog(table, seat.name + ': 「' + nameOf(code) + '」 — 첫 손에 있어 게임 시작에 냈어요.');
      });
    runForced(table, seat, { code: seat.code }, '게임 시작');
  }

  /* 기회주의자: 판정이 끝나 버린 더미로 간 이 카드를 손으로. */
  function effectReturnToHand(table, seat, item) {
    const at = seat ? seat.discard.lastIndexOf(item.code) : -1;
    if (at >= 0) {
      seat.hand.push(...seat.discard.splice(at, 1));
    }
  }

  /* 「특성 적 한 걸음 Ghoul → 01115」: 그 특성의 교전 안 한 적마다 그 장소 쪽으로 한 걸음 — 첫 걸음이 하나로 정해질 때만(갈리면 알림). */
  function effectTraitStep(table, seat, item, effect) {
    const goals = table.places.filter((place) => effect.toward.some((code) => standsFor(table, place, code)));
    if (!goals.length) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 적이 갈 「' + nameOf(effect.toward[0]) + '」이(가) 판에 없어요.');
      return;
    }
    const uids = goals.map((place) => place.uid);
    table.enemies
      .filter((enemy) => !enemy.engaged && hasTraitCode(enemy.code, effect.trait) && !uids.includes(enemy.at))
      .forEach((enemy) => {
        const steps = stepsToward(table, placeOf(table, enemy.at), uids, enemy);
        if (steps.length !== 1) {
          if (steps.length) {
            askStep(table, enemy, steps);
          } else {
            log(table, '알림 — 「' + nameOf(enemy.code) + '」: 갈 길이 없어요. 손으로 옮겨 주세요.');
          }
          return;
        }
        enemy.at = steps[0].uid;
        autoLog(table, '「' + nameOf(enemy.code) + '」이(가) 「' + nameOf(steps[0].code) + '」(으)로 한 걸음 움직였어요.');
        engageIfAlone(table, enemy, null);
      });
  }

  /* 「파멸 적마다 Ghoul @ 01112|01115」: 그 장소들에 있는 그 특성 적마다 지금 주요사건에 파멸 1. */
  function effectDoomPerEnemy(table, seat, item, effect) {
    const places = table.places.filter((place) => effect.at.some((code) => standsFor(table, place, code))).map((place) => place.uid);
    const count = table.enemies.filter((enemy) => places.includes(enemy.at) && hasTraitCode(enemy.code, effect.trait)).length;
    if (count && !insteadOfDoom(table, count, true)) {
      doomToAgenda(table, count);
      autoLog(
        table,
        '「' + nameOf(item.code) + '」: 파멸 ' + count + '(그 장소의 ' + (MKH.data.traitName(effect.trait) || effect.trait) + ' 적마다).',
      );
    }
  }

  /* 12-19 망령 「자동화가 남은 덩어리들 처리해」: 그 단계가 끝날 때까지 붙는 능력치(백과사전 — 고른 조사자에게) — seat.phaseMods, 단계를 넘길 때 지운다(nextPhase). */
  function effectPhaseBoost(table, seat, item, effect) {
    const now = (seat.phaseMods || {})[effect.skill] || 0;
    seat.phaseMods = Object.assign({}, seat.phaseMods, { [effect.skill]: now + effect.by });
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 이번 단계가 끝날 때까지 ' + MKH.text.ICONS[effect.skill] + ' +' + effect.by + '.');
  }

  function phaseMod(seat, key) {
    return ((seat.phaseMods || {})[key] || 0) + ((seat.roundMods || {})[key] || 0) + ((seat.turnMods || {})[key] || 0) + firstAgendaMod(seat, key);
  }

  function clearPhaseBoosts(table) {
    clearFreeCuts(table);
    clearTimedEffects(table, '단계');
    seatList(table)
      .filter((seat) => seat.phaseMods)
      .forEach((seat) => {
        delete seat.phaseMods;
        log(table, seat.name + ': 이번 단계 동안 붙었던 능력치가 끝났어요.');
      });
  }

  /* 지름길: 이어진 장소로 옮긴다(행동 없이). 이어진 곳이 여럿이면 판 위 띠에서 고르게 둔다(table.moveAsk — view.js moveAskHtml → table.js openMoveAsk). */
  function effectMoveNext(table, seat, item) {
    const here = placeOf(table, seat.at);
    const near = here ? neighbors(table, here) : [];
    if (near.length === 1) {
      walkSeat(table, seat, near[0].uid);
      return;
    }
    if (!near.length) {
      log(table, '알림 — ' + seat.name + ': 「' + nameOf(item.code) + '」 — 이어진 장소가 없어요.');
      return;
    }
    table.moveAsk = (table.moveAsk || [])
      .filter((ask) => ask.seat !== seat.id)
      .concat({ seat: seat.id, code: item.code, places: near.map((place) => place.uid) });
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 옮겨 갈 이어진 장소를 판에서 골라 주세요(판 위 띠).');
  }

  function moveAskDone(table, seatId, placeUid) {
    table.moveAsk = (table.moveAsk || []).filter((ask) => ask.seat !== seatId);
    if (!table.moveAsk.length) {
      delete table.moveAsk;
    }
    if (table.seats[seatId] && placeUid) {
      walkSeat(table, table.seats[seatId], placeUid);
    }
  }

  /* 「나중에 갚을게!」: 고른 조사자의 자원을 모두 가져오고, 라운드 끝에 내 자원을 모두 그 조사자에게 돌려준다(table.loans — returnLoans). */
  function effectBorrowResources(table, seat, item) {
    const lender = table.seats[table.target];
    if (!lender || lender.id === seat.id) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 자원을 가져올 다른 조사자를 고르지 않았어요.');
      return;
    }
    const count = lender.resources;
    lender.resources = 0;
    seat.resources += count;
    table.loans = (table.loans || []).concat({ from: lender.id, to: seat.id, code: item.code });
    log(
      table,
      seat.name + ': 「' + nameOf(item.code) + '」 — ' + lender.name + '의 자원 ' + count + '개를 가져왔어요(라운드 끝에 내 자원을 모두 돌려줘요).',
    );
  }

  function returnLoans(table) {
    (table.loans || []).forEach((loan) => {
      const from = table.seats[loan.from];
      const to = table.seats[loan.to];
      if (from && to) {
        const count = to.resources;
        to.resources = 0;
        from.resources += count;
        autoLog(table, '「' + nameOf(loan.code) + '」 — 라운드 끝: ' + to.name + '의 자원 ' + count + '개를 ' + from.name + '에게 돌려줬어요.');
      }
    });
    delete table.loans;
  }

  /* 고무적인 연설 · 찰스 로스 · 척 퍼거스: 다음에 내는 그 카드(종류 · 영어 특성)의 비용을 깎는다(seat.nextCuts — 손 카드 창이 깎은 값을 보여 주고, 내면 하나를 쓴다). */
  function effectNextCut(table, seat, item, effect) {
    const cut = { by: effect.by, type: effect.type, traits: effect.traits, faction: effect.faction || '', from: item.code, free: effect.free };
    seat.nextCuts = (seat.nextCuts || []).concat(Array.from({ length: effect.count || 1 }, () => Object.assign({}, cut)));
    log(
      table,
      seat.name +
        ': 「' +
        nameOf(item.code) +
        '」 — ' +
        (effect.count > 1 ? '다음에 내는 카드 ' + effect.count + '장까지' : '다음에 내는 카드의') +
        ' 비용 −' +
        effect.by +
        (effect.free ? ', 행동 없이(손 카드 창에서 하나씩 내요)' : '') +
        '.',
    );
  }

  function cutFits(cut, code) {
    const card = MKH.data.card(code) || {};
    if ((cut.code && cut.code !== code) || (cut.faction && ![card.faction_code, card.faction2_code, card.faction3_code].includes(cut.faction))) {
      return false;
    }
    return (!cut.type || card.type_code === cut.type) && (!cut.traits.length || cut.traits.some((trait) => hasTraitCode(code, trait)));
  }

  function nextCutFor(seat, code) {
    return (seat.nextCuts || []).filter((cut) => cutFits(cut, code)).reduce((best, cut) => Math.max(best, cut.by), 0);
  }

  /* 만사에 대비하라: 지금 낼 카드에 걸린 깎기가 「행동 없이」인가(손 카드 창 · playCard). */
  function nextCutFree(seat, code) {
    return (seat.nextCuts || []).some((cut) => cutFits(cut, code) && cut.free && cut.by === nextCutFor(seat, code));
  }

  /* 단계가 바뀌면 「행동 없이」 깎기의 남은 몫은 사라진다(그 카드를 낸 동안만). */
  function clearFreeCuts(table) {
    seatList(table)
      .filter((seat) => (seat.nextCuts || []).some((cut) => cut.free))
      .forEach((seat) => {
        seat.nextCuts = seat.nextCuts.filter((cut) => !cut.free);
        if (!seat.nextCuts.length) {
          delete seat.nextCuts;
        }
        log(table, seat.name + ': 행동 없이 내는 몫이 남았지만 단계가 바뀌어 사라졌어요.');
      });
  }

  function useNextCut(table, seat, code) {
    const best = nextCutFor(seat, code);
    const index = (seat.nextCuts || []).findIndex((cut) => cutFits(cut, code) && cut.by === best);
    if (index < 0) {
      return;
    }
    const [cut] = seat.nextCuts.splice(index, 1);
    spendPool(table, seat, cut.pool);
    if (!seat.nextCuts.length) {
      delete seat.nextCuts;
    }
    log(table, seat.name + ': 「' + nameOf(cut.from) + '」의 비용 깎기(−' + cut.by + ')를 「' + nameOf(code) + '」에 썼어요.');
  }

  /* 12-19 열쇠: 가진 열쇠를 모두 내 장소에(퇴각 · 데이곤의 침소 석판). 적 위의 열쇠(enemy.keys — 황혼회 간수 · 융합체 · 오세이로스 마쉬 …)는 적 창에서 가져가고 얹으며,
     적이 판을 떠나면 그 장소에 남는다(shedAttached). */
  function effectDropAllKeys(table, seat) {
    const place = placeOf(table, seat.at);
    const keys = seat.keys || [];
    if (!place || !keys.length) {
      return;
    }
    place.keys = (place.keys || []).concat(keys);
    seat.keys = [];
    log(table, seat.name + ': 가진 열쇠 ' + keys.length + '개(' + keys.join(' · ') + ')를 「' + placeWord(place) + '」에 내려놓았어요.');
  }

  function takeEnemyKey(table, seat, uid, index) {
    const enemy = table.enemies.find((item) => item.uid === uid);
    const key = enemy && (enemy.keys || [])[index];
    if (!key) {
      return;
    }
    enemy.keys = enemy.keys.filter((_, at) => at !== index);
    seat.keys = (seat.keys || []).concat(key);
    log(table, seat.name + ': 「' + nameOf(enemy.code) + '」 위의 열쇠(' + key + ')를 가져갔어요.');
  }

  function putEnemyKey(table, seat, uid, index) {
    const enemy = table.enemies.find((item) => item.uid === uid);
    const key = (seat.keys || [])[index];
    if (!enemy || !key) {
      return;
    }
    seat.keys = seat.keys.filter((_, at) => at !== index);
    enemy.keys = (enemy.keys || []).concat(key);
    log(table, seat.name + ': 열쇠(' + key + ')를 「' + nameOf(enemy.code) + '」 위에 놓았어요.');
  }

  function shedKeys(table, host) {
    const place = placeOf(table, host.at);
    if (!(host.keys || []).length) {
      return;
    }
    if (place) {
      place.keys = (place.keys || []).concat(host.keys);
      table.fallenKeys = { place: place.uid, foe: host.code, keys: host.keys.slice() };
      log(table, '「' + nameOf(host.code) + '」 위의 열쇠 ' + host.keys.length + '개를 「' + placeWord(place) + '」에 남겼어요.');
    } else {
      log(table, '알림 — 「' + nameOf(host.code) + '」 위의 열쇠(' + host.keys.join(' · ') + ')를 둘 장소가 없어요. 손으로 놓아 주세요.');
    }
    host.keys = [];
  }

  function spawnKeys(table, enemy) {
    const count = MKH.auto.spawnKeys(enemy.code);
    if (count) {
      enemy.keys = (enemy.keys || []).concat(Array.from({ length: count }, () => '숨김'));
      autoLog(table, '「' + nameOf(enemy.code) + '」 — 들어오며 따로 둔 열쇠 ' + count + '개를 얹었어요(가져갈 때 색을 적어 주세요).');
    }
  }

  /* 12-19 제레마이어 커비: 덱 위 n장을 펴서 비용이 짝수(홀수)인 카드를 모두 뽑고 나머지는 덱에 섞는다(비용이 없는 카드는 어느 쪽도 아니다). */
  function effectDrawParity(table, seat, item, effect) {
    const shown = seat.deck.splice(0, effect.count);
    const fits = (code) => {
      const cost = (MKH.data.card(code) || {}).cost;
      return typeof cost === 'number' && cost % 2 === (effect.odd ? 1 : 0);
    };
    const drawn = shown.filter(fits);
    seat.hand.push(...drawn);
    seat.deck.push(...shown.filter((code) => !fits(code)));
    shuffle(seat.deck);
    moveLog(
      table,
      seat.name +
        ': 「' +
        nameOf(item.code) +
        '」 — 덱 위 ' +
        shown.length +
        '장 중 비용 ' +
        (effect.odd ? '홀수' : '짝수') +
        ' ' +
        drawn.length +
        '장을 뽑고 나머지는 섞었어요' +
        (drawn.length ? '(' + drawn.map(nameOf).join(', ') + ').' : '.'),
      drawn[0] || item.code,
      { seat },
    );
  }

  /* 12-19 「잘 봐!」 · 힘의 격류: 올릴 때 더 치르는 비용(구문 「올릴 때 비용: 자원|충전 최대 n」) — 판정 띠에서 0 ~ 최대를 고른다(test.spent { 카드: n }).
     바꾸면 차이만큼 치르거나 돌려준다. 충전은 올린 사람의 충전 자산에서 많이 남은 것부터 쓰고, 돌려줄 때는 가져온 자리로(test.charged). */
  const SPEND_FROM = {
    자원: (table, seat, by) => {
      const take = Math.min(by, seat.resources);
      seat.resources -= take;
      return take;
    },
    충전: (table, seat, by, code) => (by >= 0 ? takeCharges(table, seat, by, code) : -giveCharges(table, seat, -by, code)),
  };

  function chargeAssets(seat) {
    return seat.play
      .filter((item) => MKH.auto.usesLabel(item.code) === '충전' && (item.tokens || 0) > 0)
      .sort((left, right) => right.tokens - left.tokens);
  }

  function takeCharges(table, seat, count, code) {
    const taken = (table.test.charged = Object.assign({}, table.test.charged));
    taken[code] = (taken[code] || []).slice();
    let left = count;
    while (left > 0 && chargeAssets(seat).length) {
      const item = chargeAssets(seat)[0];
      item.tokens -= 1;
      taken[code].push(item.uid);
      left -= 1;
    }
    return count - left;
  }

  function giveCharges(table, seat, count, code) {
    const list = ((table.test.charged || {})[code] || []).slice();
    let given = 0;
    while (given < count && list.length) {
      const item = seat.play.find((entry) => entry.uid === list.pop());
      if (item) {
        item.tokens = (item.tokens || 0) + 1;
      }
      given += 1;
    }
    table.test.charged = Object.assign({}, table.test.charged, { [code]: list });
    return given;
  }

  function spendOwner(table, code) {
    const hit = committedCards(table).find(([, card]) => card === code);
    return hit ? hit[0] : null;
  }

  function setSpent(table, code, count) {
    const test = table.test;
    const rule = MKH.auto.commitSpend(code);
    const owner = test && rule && spendOwner(table, code);
    if (!owner) {
      return;
    }
    const before = (test.spent || {})[code] || 0;
    const want = Math.max(0, Math.min(rule.max, count));
    const moved = want > before ? SPEND_FROM[rule.from](table, owner, want - before, code) : -refund(table, owner, rule, code, before - want);
    test.spent = Object.assign({}, test.spent, { [code]: before + moved });
    log(table, owner.name + ': 「' + nameOf(code) + '」에 ' + rule.from + ' ' + test.spent[code] + '개를 썼어요.');
  }

  function refund(table, seat, rule, code, count) {
    if (rule.from === '자원') {
      seat.resources += count;
      return count;
    }
    return giveCharges(table, seat, count, code);
  }

  /* 내린 카드의 쓴 비용은 돌려준다. */
  function refundSpent(table, code) {
    if (table.test && (table.test.spent || {})[code]) {
      setSpent(table, code, 0);
    }
  }

  function spentIconsOf(test, code) {
    const spent = (test.spent || {})[code] || 0;
    return spent ? spent * MKH.auto.spentIcons(code).filter((icon) => icon === test.skill || icon === 'wild').length : 0;
  }

  function effectSpentPayback(table, seat, item, effect) {
    const spent = ((table.test && table.test.spent) || {})[item.code] || 0;
    if (spent) {
      seat.resources += spent * effect.times;
      log(
        table,
        seat.name +
          ': 「' +
          nameOf(item.code) +
          '」 — 쓴 자원 ' +
          spent +
          '개의 ' +
          effect.times +
          '배, 자원 ' +
          spent * effect.times +
          '개를 받았어요.',
      );
    }
  }

  /* 12-19 오만함 · 꿈 기생충: 손에 있으면 내 판정마다 저절로 올린다. 어맨다 샤프의 밑 카드(seat.beneath)도 내 판정마다 올리고 끝나도 버리지 않는다(test.assist 의 beneath). */
  function forcedCommits(table, seat) {
    if (!autoOn(table)) {
      return;
    }
    seat.hand.forEach((code, index) => {
      if (MKH.auto.has(code, 'mustCommit') && !table.test.committed.includes(index) && !commitBlocked(table, seat, code)) {
        table.test.committed.push(index);
        autoLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 판정에 저절로 올렸어요(꼭 올려야 하는 카드).');
      }
    });
    if (seat.beneath) {
      table.test.assist.push({ seat: seat.id, code: seat.beneath, beneath: true });
      autoLog(table, seat.name + ': 밑 카드 「' + nameOf(seat.beneath) + '」을(를) 판정에 올렸어요(끝나도 버리지 않아요).');
    }
  }

  /* 어맨다 샤프(구문 「밑 카드: 조사 시작」): 조사 단계 시작에 카드 1장을 뽑고 밑 카드를 버린 뒤, 손에서 한 장을 골라 밑에(손 카드 창 「밑에 놓기」 — placeBeneath). */
  function beneathTurnover(table) {
    seatList(table)
      .filter((seat) => MKH.auto.has(seat.code, 'beneath'))
      .forEach((seat) => {
        if (!autoOn(table)) {
          log(table, '알림 — ' + seat.name + ': 카드 1장 뽑기 · 밑 카드 버리기 · 손에서 밑에 놓을 카드 고르기.');
          return;
        }
        effectDraw(table, seat, { code: seat.code }, { count: 1 });
        if (seat.beneath) {
          seat.discard.push(seat.beneath);
          autoLog(table, seat.name + ': 밑 카드 「' + nameOf(seat.beneath) + '」을(를) 버리고 카드 1장을 뽑았어요.');
          delete seat.beneath;
        }
        seat.beneathAsk = true;
        log(table, seat.name + ': 손에서 밑에 놓을 카드를 골라 주세요(손 카드 창 「밑에 놓기」).');
      });
  }

  function placeBeneath(table, seat, handIndex) {
    if (beneathBarred(table, seat, seat.hand[handIndex])) {
      return;
    }
    const [code] = seat.hand.splice(handIndex, 1);
    if (!code) {
      return;
    }
    if (seat.beneath) {
      seat.hand.push(seat.beneath);
    }
    seat.beneath = code;
    delete seat.beneathAsk;
    moveLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 밑에 놓았어요.', code, { seat });
  }

  const CARD_EFFECTS = {
    /* 12-17 01:08: 적의 강제 「신화 단계 끝에 / 라운드 끝에 이 적에 파멸」(마법사 교단 · 다곤의 사제) — 「준비됐고 파멸이 없으면」은 그때만. */
    selfDoom: (table, seat, item, effect) => {
      const enemy = table.enemies.find((foe) => foe.uid === item.uid);
      if (enemy && !(effect.onlyIfClear && (enemy.exhausted || enemy.doom))) {
        enemy.doom = (enemy.doom || 0) + effect.count;
      }
    },
    /* 「때 …」는 판정 띠에 단추를 띄울 자리만 정한다(WHEN_TESTS). 누를 때 하는 일은 없다. */
    when: () => {},
    anyHere: () => {},
    attachAsk: (table, seat, item, effect) => seat && addAttachAsk(seat, item, effect.spec),
    sideReveal: (table, seat, item, effect) => {
      const deck = seat && (seat.sideDecks || {})[effect.name];
      if (!deck || !deck.length) {
        log(table, '알림 — ' + (seat ? seat.name + ': ' : '') + effect.name + '이(가) 비었어요.');
        return;
      }
      seat.sideShown = { name: effect.name, code: deck.shift(), cut: effect.cut };
      log(
        table,
        seat.name +
          ': ' +
          effect.name +
          ' 위 「' +
          nameOf(seat.sideShown.code) +
          '」을(를) 펴 두었어요 — 이번 단계 동안 비용 −' +
          effect.cut +
          ' 로 낼 수 있어요.',
      );
    },
    sideReturn: (table, seat, item, effect) => {
      const shown = seat && (seat.sideShown || seat.sideTaken);
      if (!shown || shown.name !== effect.name) {
        return;
      }
      const inHand = !seat.sideShown && seat.hand.lastIndexOf(shown.code);
      if (seat.sideShown || inHand >= 0) {
        if (!seat.sideShown) {
          seat.hand.splice(inHand, 1);
        }
        if (!threatInstead(table, seat, shown.code)) {
          seat.sideDecks[effect.name].push(shown.code);
          shuffle(seat.sideDecks[effect.name]);
          log(table, seat.name + ': 내지 않은 「' + nameOf(shown.code) + '」을(를) ' + effect.name + '에 되돌려 섞었어요.');
        }
      }
      delete seat.sideShown;
      delete seat.sideTaken;
      delete seat.costCut;
    },
    sideAttach: (table, seat, item, effect) => {
      const deck = seat && (seat.sideDecks || {})[effect.name];
      if (!deck || !deck.length) {
        log(table, '알림 — ' + (seat ? seat.name + ': ' : '') + effect.name + '이(가) 비었어요.');
        return;
      }
      const code = deck.shift();
      const shade = !effect.calm && (item.attached || []).some((entry) => entry.code === VENGEFUL_SHADE);
      item.attached = (item.attached || []).concat({ code, owner: seat.id });
      moveLog(table, seat.name + ': ' + effect.name + ' 위 「' + nameOf(code) + '」을(를) 「' + nameOf(item.code) + '」에 붙였어요.', code, { seat });
      if (shade || (code === VENGEFUL_SHADE && !effect.calm)) {
        strikeOffBoard(table, seat, VENGEFUL_SHADE);
      }
      /* 01-02: 넷이 되면 뒤집어 뒷면 글을 바로 처리한다(전에는 알리기만). 뒷면이 붙인 것(calm)은 다시 부르지 않는다. */
      if (item.attached.length >= 4 && !effect.calm) {
        effectBeyondBack(table, seat, item);
      }
    },
    /* 따로 덱 넣기는 화면이 버린 더미 창을 연다(table.js pressSeatButton). */
    sideBury: () => {},
    /* 붙은 카드 뽑기 · 시장 보기는 화면이 창을 연다(table.js runCardButton). */
    drawAttached: () => {},
    marketPeek: () => {},
    blackMarket: (table, seat, item, effect) => {
      table.marketAsk = { left: effect.count, seat: seat ? seat.id : '' };
      table.blackMarketRound = table.round;
      log(table, '암시장: 조사자들의 덱 위에서 ' + effect.count + '장을 펴 주세요(판 위 띠).');
    },
    sigilSwap: effectSigilSwap,
    tell: (table, seat, item, effect) => log(table, '알림 — 「' + nameOf(item.code) + '」: ' + effect.text),
    /* 덱 검색은 화면이 한다(table.js openSearch — 그림으로 펴서 고른다). 여기서는 기록만. */
    searchDeck: (table, seat, item, effect) =>
      log(table, seat.name + ': 덱 ' + (effect.count ? '맨 위 ' + effect.count + '장' : '전체') + '을(를) 살펴봐요.'),
    hitEnemy: effectHitEnemy,
    heal: effectHeal,
    testMod: (table, seat, item, effect) => {
      if (table.test) {
        table.test.mod += effect.by;
      } else {
        log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 열린 판정이 없어 보정 ' + effect.by + ' 은(는) 손으로 해 주세요.');
      }
    },
    discover: effectDiscover,
    doom: effectDoom,
    test: effectTest,
    failShort: effectOnFail,
    failTake: effectOnFail,
    toThreat: effectToThreat,
    toHand: (table, seat, item) => item.shown !== undefined && shownTo(table, item.shown, 'hand', seat.id),
    attachHere: effectAttachHere,
    forcedIf: () => {},
    hitHere: effectHitHere,
    placeFill: effectPlaceFill,
    placeDoomAt: effectPlaceDoomAt,
    toPlay: effectToPlay,
    putAtPlace: effectPutAtPlace,
    putOnce: effectPutOnce,
    attachMost: effectAttachMost,
    attachRandom: effectAttachRandom,
    moveToDrawn: effectMoveToDrawn,
    placeDoomHere: effectPlaceDoomHere,
    attachNearestTrait: effectAttachNearestTrait,
    attachEnemyCode: effectAttachEnemyCode,
    attachPlayedHere: effectAttachPlayedHere,
    discardSelf: effectDiscardSelf,
    selfBackToHand: effectSelfBackToHand,
    drawEncounter: effectDrawEncounter,
    bondedFetch: effectBondedFetch,
    cancelAttack: effectCancelAttack,
    cancelReveal: effectCancelReveal,
    pickSeat: (table, seat, item, effect) => effect.once && eachUsed(table, '고르기/' + seat.id),
    pickLocus: effectPickLocus,
    moveLocus: effectMoveLocus,
    factionDoom: effectFactionDoom,
    factionDoomAlone: effectFactionDoomAlone,
    factionDoomMost: effectFactionDoomMost,
    testSeat: () => {},
    attackedSeat: () => {},
    backToMe: () => {},
    testerIfOther: () => {},
    hitAttacker: effectHitAttacker,
    engageAttacker: effectEngageAttacker,
    takeAttack: effectTakeAttack,
    blessByAttack: effectBlessByAttack,
    gazeToken: effectGazeToken,
    drawByMargin: effectDrawByMargin,
    evadeTested: effectEvadeTested,
    placeBodyAttack: effectPlaceBodyAttack,
    takeReveal: effectTakeReveal,
    alarm: (table, seat, item, effect) => seat && raiseAlarm(table, seat, effect.by),
    alarmNearTrait: (table, seat, item, effect) =>
      standingSeats(table)
        .filter((other) => table.enemies.some((enemy) => !enemy.exhausted && enemy.at === other.at && hasTraitCode(enemy.code, effect.trait)))
        .forEach((other) => raiseAlarm(table, other, effect.count)),
    surgeNoRiders: (table, seat, item) => {
      const riding = (table.vehicles || []).some((vehicle) => vehicle.riders.length);
      if (!riding && seat) {
        autoLog(table, '「' + nameOf(item.code) + '」 — 탑승물에 탄 조사자가 없어 급증: 한 장 더 뽑아요.');
        drawEncounter(table, seat, true);
      } else if (riding) {
        log(
          table,
          '알림 — 「' +
            nameOf(item.code) +
            '」: 탄 조사자는 각자 피해 1 · 공포 1 또는 내리기(탑승물 창 「카드 효과로 내리기」 — 이번 라운드 다시 못 탐).',
        );
      }
    },
    leaveOrLose: (table, seat, item, effect) => {
      const ride = seat && vehicleOf(table, seat);
      if (ride) {
        forceLeave(table, seat, ride);
      } else if (seat) {
        seat.resources = Math.max(0, seat.resources - effect.count);
        log(table, seat.name + ': 자원 ' + effect.count + '을(를) 잃었어요(「' + nameOf(item.code) + '」).');
      }
    },
    leaveVehicle: (table, seat) => {
      const ride = seat && vehicleOf(table, seat);
      if (ride) {
        dropRider(ride, seat.id);
        log(table, seat.name + ': 「' + nameOf(ride.code) + '」에서 내렸어요(카드 효과).');
      }
    },
    attachNearest: effectAttachNearest,
    surgeIf: effectSurgeIf,
    floodUp: (table, seat, item) => {
      const place = placeOf(table, item.place || item.uid) || (seat && placeOf(table, seat.at));
      if (place) {
        setFlood(place, (place.flood || 0) + 1);
      }
    },
    returnToHand: effectReturnToHand,
    traitStep: effectTraitStep,
    doomPerEnemy: effectDoomPerEnemy,
    successDiscard: effectSuccessDiscard,
    successDo: effectSuccessDo,
    failDo: effectFailDo,
    selfTo: effectSelfTo,
    selfControl: effectSelfControl,
    controlCard: effectControlCard,
    selfExhaust: effectSelfExhaust,
    selfHit: effectSelfHit,
    selfToken: effectSelfToken,
    selfHurt: effectSelfHurt,
    selfClueTake: effectSelfClueTake,
    selfClueGive: effectSelfClueGive,
    selfIf: effectSelfIf,
    cluesPer: effectCluesPer,
    groupClues: effectGroupClues,
    digDraw: effectDigDraw,
    findDraw: effectFindDraw,
    ignoreNote: effectIgnoreNote,
    handKeep: effectHandKeep,
    horrorOverHand: effectHorrorOverHand,
    tokenPeek: effectTokenPeek,
    attackExtra: effectAttackExtra,
    swarmMore: effectSwarmMore,
    doomToPlace: effectDoomToPlace,
    healTrait: effectHealTrait,
    actionOrHorror: effectActionOrHorror,
    topEnemyDraw: effectTopEnemyDraw,
    hauntDo: effectHauntDo,
    tekeliShuffle: effectTekeliShuffle,
    actionDebt: effectActionDebt,
    sceneStep: effectSceneStep,
    civRescue: effectCivRescue,
    civSlay: effectCivSlay,
    tekeliDraw: effectTekeliDraw,
    pursuitSpawn: effectPursuitSpawn,
    tekeliBottom: effectTekeliBottom,
    tekeliReturn: effectTekeliReturn,
    infestTest: effectInfestTest,
    infestSeal: effectInfestSeal,
    resourceShortHorror: effectResourceShortHorror,
    traitEnemyHit: effectTraitEnemyHit,
    mutate: effectMutate,
    mutateTrait: effectMutateTrait,
    mutateHere: effectMutateHere,
    hitHereByMutations: effectHitHereByMutations,
    mutationCash: effectMutationCash,
    drawDiscardTrait: effectDrawDiscardTrait,
    committedToSwarm: effectCommittedToSwarm,
    deckTopHollow: effectDeckTopHollow,
    hollowReturn: effectHollowReturn,
    committedToHollow: effectCommittedToHollow,
    decide: effectDecide,
    pick: effectPick,
    handPurge: effectHandPurge,
    deckPurge: effectDeckPurge,
    directHitAll: (table, seat, item, effect) => directAll(table, seat, effect.count, 'damage'),
    aroundClueDrop: effectAroundClueDrop,
    selfAttack: effectSelfAttack,
    attachNearestFaction: effectAttachNearestFaction,
    huntDown: effectHuntDown,
    ifThen: effectIfThen,
    surgeNow: effectSurgeNow,
    nearTraitDoom: effectNearTraitDoom,
    nearTraitStrike: effectNearTraitStrike,
    findTraitEnemy: effectFindTraitEnemy,
    namedDoom: effectNamedDoom,
    namedStrike: effectNamedStrike,
    namedSpawn: effectNamedSpawn,
    floodHorror: effectFloodHorror,
    eachSeat: effectEachSeat,
    nearDoom: effectNearDoom,
    hereTraitDoom: effectHereTraitDoom,
    floodNear: effectFloodNear,
    floodThat: effectFloodUp,
    placeCluesHere: effectPlaceCluesHere,
    healHere: effectHealHere,
    eachHere: effectEachHere,
    healAll: effectHealAll,
    encounterTopDiscard: effectEncounterTopDiscard,
    floodSelfPlace: effectFloodSelfPlace,
    findSpawnIf: effectFindSpawnIf,
    exhaustEngaged: effectExhaustEngaged,
    portalIn: effectPortalIn,
    enemyToDeck: effectEnemyToDeck,
    peekDiscard: effectPeekDiscard,
    deckUnder: effectDeckUnder,
    testModAttached: effectTestModAttached,
    dropAttachedRandom: effectDropAttachedRandom,
    aroundClue: effectAroundClue,
    wardAdd: effectWardAdd,
    ravage: effectRavage,
    discardOneCopy: effectDiscardOneCopy,
    toAgendaSide: (table, seat, item) => item.shown !== undefined && shownTo(table, item.shown, 'agendaSide'),
    failThreat: effectFailThreat,
    hitAttachedPlace: effectHitAttachedPlace,
    bagAdd: effectBagAdd,
    sealOne: (table, seat, item, effect) => sealIfPossible(table, item.entry || item, effect.token),
    digEnemy: effectDigEnemy,
    attachFarthest: effectAttachFarthest,
    exhaustAssets: effectExhaustAssets,
    autoEvade: effectAutoEvade,
    horrorPerDamage: effectHorrorPerDamage,
    dropResources: (table, seat) => {
      log(table, seat.name + ': 자원 ' + seat.resources + '개를 모두 버렸어요.');
      seat.resources = 0;
    },
    sealPriority: effectSealPriority,
    releaseAll: effectReleaseAll,
    bagRemove: effectBagRemove,
    bagToTest: effectBagToTest,
    tokensToActions: effectTokensToActions,
    toggleUpkeepResource: effectToggleUpkeepResource,
    failChoose: effectFailChoose,
    dropClues: effectDropClues,
    discardRandom: effectDiscardRandom,
    takeShort: effectTakeShort,
    clues: (table, seat, item, effect) => (seat.clues = Math.max(0, seat.clues + effect.by)),
    resources: (table, seat, item, effect) => {
      if (effect.by < 0 || !ruleBarred(table, seat, '자원 얻기', '자원을 얻지 못해요')) {
        const by = effect.by * perInvestigators(table, effect);
        seat.resources = toHeirloom(table, seat, by) ? seat.resources : Math.max(0, seat.resources + by);
      }
    },
    actions: (table, seat, item, effect) => (seat.actions = Math.max(0, seat.actions + effect.by)),
    damage: (table, seat, item, effect) => gainWound(table, seat, item, 'damage', effect.by),
    horror: (table, seat, item, effect) => gainWound(table, seat, item, 'horror', effect.by),
    draw: effectDraw,
    mill: effectMill,
    exhaust: (table, seat, item) => (item.exhausted = true),
    ready: (table, seat, item) => (item.exhausted = item.exhausted && heldDown(table, item)),
    tokens: (table, seat, item, effect) => (item.tokens = Math.max(0, (item.tokens || 0) + effect.by)),
    hypothesis: (table, seat, item, effect) => {
      item.hypothesis = effect.name;
      log(table, (seat ? seat.name + ': ' : '') + '「' + nameOf(item.code) + '」 고른 것 — ' + choiceWords(effect.name) + '.');
    },
    hypothesisClear: (table, seat, item) => {
      item.hypothesis = '';
      log(table, '알림 — ' + (seat ? seat.name + ': ' : '') + '「' + nameOf(item.code) + '」 이번 라운드 준거를 골라 주세요.');
    },
    askButtons: (table, seat, item, effect) => {
      if (seat && item.uid) {
        seat.askButtons = (seat.askButtons || [])
          .filter((ask) => ask.uid !== item.uid)
          .concat({ uid: item.uid, prefix: effect.prefix, round: table.round || 0 });
      }
    },
    refill: (table, seat, item, effect) => (item.tokens = Math.max(item.tokens || 0, effect.count)),
    /* 「토큰 보충 1」 = 처음 수(사용 n)를 넘지 않게 1 더, 「토큰 보충 모두」 = 처음 수까지. */
    replenish: (table, seat, item, effect) => {
      const cap = MKH.auto.startingUses(item.code, seatList(table).length);
      item.tokens = effect.count ? Math.min(cap, (item.tokens || 0) + effect.count) : Math.max(item.tokens || 0, cap);
    },
    cashOut: (table, seat, item) => {
      seat.resources += item.tokens || 0;
      item.tokens = 0;
    },
    clearTokens: (table, seat, item) => (item.tokens = 0),
    intoEncounterTop: effectIntoEncounterTop,
    underDeck: effectUnderDeck,
    phaseBoost: effectPhaseBoost,
    moveNext: effectMoveNext,
    moveToPlace: effectMoveToPlace,
    takePerAction: effectTakePerAction,
    loseActions: effectLoseActions,
    borrowResources: effectBorrowResources,
    nextCut: effectNextCut,
    dropAllKeys: effectDropAllKeys,
    drawParity: effectDrawParity,
    spentPayback: effectSpentPayback,
    discoverPick: effectDiscoverPick,
    discoverAt: effectDiscoverAt,
    drawByCount: effectDrawByCount,
    fillUp: effectFillUp,
    shareOut: effectShareOut,
    giveSeat: effectGiveSeat,
    healPick: effectHealPick,
    healOne: effectHealOne,
    healSplit: effectHealSplit,
    healSweep: effectHealSweep,
    woundMove: effectWoundMove,
    discardIntoDeck: effectDiscardIntoDeck,
    assetTokens: effectAssetTokens,
    assetTokensAt: effectAssetTokensAt,
    clearOwnDoom: effectClearOwnDoom,
    resourcesByDoom: effectResourcesByDoom,
    clearDoomAt: effectClearDoomAt,
    enemyAway: effectEnemyAway,
    enemyDown: effectEnemyDown,
    enemyTest: effectEnemyTest,
    engagePick: effectEngagePick,
    engageAt: effectEngageAt,
    hitTested: effectHitTested,
    testedStaysDown: effectTestedStaysDown,
    testedMoves: effectTestedMoves,
    enemyMoveAt: effectEnemyMoveAt,
    disengageAll: effectDisengageAll,
    movePick: effectMovePick,
    pickedEvade: effectPickedEvade,
    pickedStrikes: effectPickedStrikes,
    hitAllHere: effectHitAllHere,
    gainByMargin: effectGainByMargin,
    moveTo: effectMoveTo,
    blast: effectBlast,
    blastAt: effectBlastAt,
    noAttacks: effectNoAttacks,
    soften: effectSoften,
    softenBy: effectSoftenBy,
    roundBoost: effectRoundBoost,
    nextTest: effectNextTest,
    harder: effectHarder,
    flipMinus: effectFlipMinus,
    committedToPlay: effectCommittedToPlay,
    backAtTurnEnd: effectBackAtTurnEnd,
    resign: effectResign,
    ifMargin: effectIfMargin,
    markSeat: () => {},
    pickedSeat: () => {},
    unknown: (table, seat, item, effect) => log(table, '모르는 구문이에요: ' + effect.text),
  };

  /* 12-22 화물칸(「실패하면 한 번 더 판정」): 판정을 끝내는 중에 여는 판정은 지금 판정이 닫히며 같이 사라졌다 — 닫힌 뒤에 이어서 연다. */
  function testAfterThis(table, effect) {
    return Boolean(['test', 'lowTest'].concat(EXPLORE_ON).includes(effect.op) && table.test && table.test.endResult);
  }

  function runEffects(table, seat, item, effects) {
    asWorkOf((item || {}).code, () => runEach(table, seat, item, effects));
  }

  function runEach(table, seat, item, effects) {
    let doer = seat;
    effects.every((effect, index) => {
      if (effect.op === 'testerIfOther' && !(table.test && table.test.seat !== seat.id)) {
        return false;
      }
      /* 12-19 강제의 조건(「…, if THIS is ready」 · 「if there is at least 1 investigator at this location」): 안 맞으면 뒤의 일을 하지 않는다. */
      if (effect.op === 'forcedIf' && !FORCED_IF[effect.when](table, item, seat, effect.arg)) {
        return false;
      }
      if (effect.op === 'forcedCond' && !condMet(table, seat, effect.cond, item)) {
        return false;
      }
      /* 12-22 결정 선택지 · 묶음 안의 「필요 …」: 하는 일이 아니라 조건이라, 안 맞으면 뒤의 일을 하지 않는다. */
      if (!CARD_EFFECTS[effect.op] && NEEDS[effect.op]) {
        return !!NEEDS[effect.op](table, item, effect, doer);
      }
      if (testAfterThis(table, effect)) {
        table.test.thenDo = (table.test.thenDo || []).concat(laterEntry(table, doer, item, { effects: effects.slice(index) }));
        return false;
      }
      const next = SEAT_SWITCHES[effect.op] ? SEAT_SWITCHES[effect.op](table, seat, item, effect) : doer;
      if (next !== doer && next) {
        log(table, '「' + nameOf(item.code) + '」 — 뒤의 일은 ' + next.name + '에게.');
      }
      doer = next || doer;
      CARD_EFFECTS[effect.op](table, doer, item, effect);
      return true;
    });
  }

  /* 12-17 09:44: 뒤의 일을 받을 조사자를 바꾸는 일 — 고른 조사자(table.target) · 판정하는 조사자 · 방금 공격받은 조사자 · 다시 나. */
  const SEAT_SWITCHES = {
    pickSeat: (table) => table.seats[table.target],
    /* 12-22 의학 서적: 판정은 내가 하고, 성공 · 실패한 뒤의 일은 「대상 조사자 고르기」로 고른 조사자에게. */
    pickedSeat: (table) => table.seats[table.target],
    testSeat: (table) => table.test && table.seats[table.test.seat],
    testerIfOther: (table) => table.test && table.seats[table.test.seat],
    attackedSeat: (table) => table.lastAttack && table.seats[table.lastAttack.seat],
    backToMe: (table, seat) => seat,
  };

  /* 단추의 조건(구문 「필요 …」): 하나라도 안 맞으면 그 단추는 아무 일도 하지 않는다. 수는 주머니에 든 그 토큰의 수(숫자를 적으면 그 수). */
  function bagCount(table, word) {
    return /^\d+$/.test(word) ? Number(word) : table.bag.filter((token) => token === word).length;
  }

  /* 조건의 한쪽 값: 「토큰」 = 그 카드에 놓인 토큰(탄약 · 충전) 수, 그 밖은 주머니의 토큰 수(숫자는 숫자 그대로).
     12-09 감우 조사자 시험: 본보기 「필요 토큰 > 0」 이 주머니만 세어 늘 「조건이 안 맞아요」 였다. */
  const CARD_TOKENS = '토큰';
  /* 12-19 마법이 걸린 해골: 「필요 붙은 > 0」 = 이 카드 밑(붙은) 카드 수. */
  const CARD_COUNTS = { [CARD_TOKENS]: (card) => card.tokens || 0, 붙은: (card) => (card.attached || []).length };

  function needCount(table, card, word) {
    return CARD_COUNTS[word] ? CARD_COUNTS[word](card) : bagCount(table, word);
  }

  /* 평행 짐 컬버의 복수심에 불타는 암령 — 저편에 영혼이 붙을 때마다 공격(카드 글). */
  const VENGEFUL_SHADE = '90053';

  /* 「필요 가설 있음」 = 이번 라운드 준거를 아무거나 골랐으면. */
  const HYPOTHESIS_ANY = '있음';

  /* 단추가 지금 안 되는 까닭(누른 사람에게 알리는 말 — 12-17 02:34 실험적 가설: 준거를 안 고른 채 반응을 누르면 아무 말 없이 꺼져 보였다). */
  const NEED_WORDS = {
    need: '카드의 토큰(증거 · 탄약 …)이나 주머니의 수가 모자라요',
    needReady: '카드가 소진돼 있어요',
    needHypothesis: '이번 라운드 준거를 먼저 골라야 해요(카드의 「준거 고르기」 단추) — 고른 준거가 다르면 그 반응은 못 써요',
    needResources: '자원이 모자라요',
    needActions: '행동이 모자라요',
    needPlaceTrait: '그 특성의 장소에 있을 때만 써요',
    needTraitEnemy: '그 특성의 적이 판에 있을 때만 써요',
    needTest: '그 능력으로 판정 중일 때만 써요',
    needMyTest: '내가 판정 중일 때만 써요',
    needClues: '단서가 모자라요',
    needHand: '손 카드가 모자라요',
    needPlaceClear: '이 장소에 단서가 남아 있을 때는 못 써요',
    needUpgrade: '시트에서 그 향상을 열어야 써요',
  };

  function unmetWords(table, seat, item, index) {
    const card = item || { code: seat.code };
    const button = MKH.auto.buttons(card.code)[index];
    const unmet = button ? button.effects.filter((effect) => NEEDS[effect.op] && !NEEDS[effect.op](table, card, effect, seat)) : [];
    const spent = spentWords(table, seat, card.code, index);
    const barred = button ? buttonBarred(table, seat, card, button) : '';
    return Array.from(new Set([spent, barred].filter(Boolean).concat(unmet.map((effect) => NEED_WORDS[effect.op]))));
  }

  /* 12-23 「같은 장소 누구나」 단추(재클린 · 60406 …): 「내 판정」은 같은 장소 조사자의 판정도 친다(effect.any — js/auto 03_syntax 가 단추를 읽을 때 적는다). */
  function testerFits(table, card, effect, seat) {
    const tester = table.test && table.seats[table.test.seat];
    return (
      Boolean(tester) &&
      (tester.id === seat.id || Boolean(effect.any && ((tester.at && tester.at === seat.at) || MKH.auto.hasCardRule(card.code, '봉인 축복 대신'))))
    );
  }

  const NEEDS = {
    need: (table, card, effect) => {
      const left = needCount(table, card, effect.left);
      const right = needCount(table, card, effect.right);
      return effect.more ? left > right : left >= right;
    },
    needReady: (table, card) => !card.exhausted,
    needHypothesis: (table, card, effect) => (effect.name === HYPOTHESIS_ANY ? Boolean(card.hypothesis) : card.hypothesis === effect.name),
    needUpgrade: (table, card, effect, seat) => Boolean((customOf(seat, card.code).options[effect.index] || {}).open),
    needActions: (table, card, effect, seat) => seat.actions >= effect.count,
    needResources: (table, card, effect, seat) => seat.resources >= effect.count * perInvestigators(table, effect),
    needTraitEnemy: (table, card, effect) => table.enemies.some((enemy) => hasTraitCode(enemy.code, effect.trait)),
    needPlaceTrait: (table, card, effect, seat) => Boolean(placeOf(table, seat.at)) && hasTrait(placeOf(table, seat.at), effect.trait),
    needMyTest: (table, card, effect, seat) => testerFits(table, card, effect, seat),
    needClues: (table, card, effect, seat) => seat.clues >= effect.count * perInvestigators(table, effect),
    needHand: (table, card, effect, seat) => seat.hand.length >= effect.count,
    needPlaceClear: (table, card, effect, seat) => Boolean(placeOf(table, seat.at)) && !placeOf(table, seat.at).clues,
    needTest: (table, card, effect, seat) =>
      Boolean(
        table.test &&
        table.test.seat === seat.id &&
        effect.skills.includes(table.test.skill) &&
        (!effect.kinds || effect.kinds.includes(table.test.kind)),
      ),
  };

  /* 고르기 창(구문 「고르기 창 …」)에 걸린 단추를 누르면 그 물음을 지운다. */
  function answerAsk(seat, card, button) {
    const left = (seat.askButtons || []).filter((ask) => !(ask.uid === card.uid && button.label.startsWith(ask.prefix)));
    if (left.length) {
      seat.askButtons = left;
    } else {
      delete seat.askButtons;
    }
  }

  /* 아직 답하지 않은 고르기 창: [{ seat, item, prefix, round }](카드가 플레이 영역에 남아 있는 것만). */
  function buttonAsks(table) {
    return seatList(table).flatMap((seat) =>
      (seat.askButtons || [])
        .map((ask) => Object.assign({ seat, item: seat.play.find((item) => item.uid === ask.uid) }, ask))
        .filter((ask) => ask.item),
    );
  }

  /* 12-22: 마지막에 적 · 자산을 고르는 단추인데 고를 것이 하나도 없으면 값을 치르기 전에 막는다(앞의 일이 받는 사람 · 판을 바꾸면 미리 알 수 없어 그대로 한다). */
  const PICKING_OPS = ['nearFoe', 'myAssetPick', 'withAsset', 'withEnemy'];
  const SHIFTING_OPS = ['toSeat', 'decide', 'sceneStep', 'when'];

  function noTargetLeft(table, seat, card, effects) {
    const doing = effects.filter((effect) => effect.op !== 'tell');
    const last = doing[doing.length - 1];
    return Boolean(
      last &&
      PICKING_OPS.includes(last.op) &&
      !doing.some((effect) => SHIFTING_OPS.includes(effect.op)) &&
      !DECIDE_CAN[last.op](table, seat, card, last),
    );
  }

  /* 12-19 「(모두 …)」(Group limit)는 탁자 하나에, 그 밖은 조사자마다 센다. 라운드 · 단계 · 차례는 pressed(정비 때 비움 — 단계 · 차례는 도장을 붙여 센다),
     게임은 pressedGame, 판정은 그 판정에(12-22 — 판정이 끝나면 같이 사라진다). */
  const PRESS_SPANS = {
    라운드: '이번 라운드에',
    게임: '이번 게임에',
    차례: '이번 차례에',
    단계: '이번 단계에',
    판정: '이번 판정에',
    캠페인: '이번 캠페인에',
    장: '지금 장에',
    깊이: '이 깊이 단계에',
  };
  /* 12-23: 정비 때 비우는 pressed 에 두면 안 되는 긴 한도. 캠페인은 table.campaignUsed(끝내기 창이 진행 기록 used 로 — 다음 탁자가 이어받는다). */
  const PRESS_LISTS = { 게임: 'pressedGame', 장: 'pressedGame', 깊이: 'pressedGame', 캠페인: 'campaignUsed' };

  /* 12-22 리타 영: 고대 표식을 뽑은 라운드에는 조사자 능력의 「라운드 1회」를 세지 않는다(「내 능력 한도 풀기 라운드까지」). */
  function limitLifted(table, seat, button, code) {
    return seat.limitOff === table.round && button.span === '라운드' && !button.group && code.startsWith(seat.code + ':');
  }

  function pressedSpot(table, seat, button, code) {
    const list = PRESS_LISTS[button.span] || 'pressed';
    const holder = button.span === '판정' && table.test ? table.test : button.group ? table : seat;
    const stamp = ['차례', '단계', '장', '깊이'].includes(button.span) ? '@' + ONCE_STAMPS[button.span](table) : '';
    const key = code + stamp + (button.perPlace ? '@' + seat.at : '');
    return {
      count: () => (limitLifted(table, seat, button, code) ? 0 : (holder[list] || []).filter((one) => one === key).length),
      mark: () => (holder[list] = (holder[list] || []).concat(key)),
    };
  }

  /* 12-23 규칙서 「(이름이 같은) 열쇠는 라운드에 한 번만 변환」: 두 면이 한도를 같이 쓴다. */
  function pressKey(code, index) {
    if (isKeyCard(code)) {
      return '열쇠:' + (MKH.data.card(code).name_en || code);
    }
    return code + ':' + (MKH.auto.sharedLimit(code) ? '함께' : index);
  }

  /* 이미 다 쓴 단추면 까닭(「…은(는) 이번 게임에 이미 썼어요」), 아니면 빈 글. 「성공 1회」 단추는 성공한 횟수를 센다. */
  function spentWords(table, seat, code, index) {
    const button = MKH.auto.buttons(code)[index];
    if (!button || !button.times || pressedSpot(table, seat, button, pressKey(code, index)).count() < button.times) {
      return '';
    }
    const did = button.onWin ? '성공했어요' : '썼어요';
    return button.label + '은(는) ' + PRESS_SPANS[button.span] + (button.times > 1 ? ' ' + button.times + '번 모두 ' : ' 이미 ') + did;
  }

  /* 카드의 단추를 누른다. item 이 없으면 조사자 카드의 단추. 「(라운드 1회)」 단추는 누른 것을 자리에 적어 두고 정비 때 지운다. */
  function pressButton(table, seat, item, index, target = '') {
    const card = item || { code: seat.code };
    const button = MKH.auto.buttons(card.code)[index];
    const spent = spentWords(table, seat, card.code, index);
    if (spent) {
      log(table, seat.name + ': 「' + nameOf(card.code) + '」 — ' + spent + '.');
      return;
    }
    const unmet = button.effects.filter((effect) => NEEDS[effect.op] && !NEEDS[effect.op](table, card, effect, seat));
    if (unmet.length || buttonBarred(table, seat, card, button)) {
      log(
        table,
        seat.name +
          ': 「' +
          nameOf(card.code) +
          '」 — ' +
          button.label +
          '은(는) 지금 쓸 수 없어요 — ' +
          unmetWords(table, seat, item, index).join(' · ') +
          '.',
      );
      return;
    }
    if (noTargetLeft(table, seat, card, button.effects)) {
      log(table, seat.name + ': 「' + nameOf(card.code) + '」 — ' + button.label + '은(는) 지금 쓸 수 없어요 — 고를 적 · 자산이 없어요.');
      return;
    }
    if (button.effects.some((effect) => effect.target) && !target) {
      log(table, seat.name + ': 「' + nameOf(card.code) + '」 — ' + button.label + '은(는) 대상을 골라야 해요.');
      return;
    }
    const parley = button.label.startsWith('협상');
    const foe = table.enemies.find((enemy) => enemy.uid === card.uid);
    if (parley && (actBanned(table, seat, '협상') || (foe && foeRule(table, foe, '협상 안 됨')))) {
      log(table, '알림 — 「' + nameOf(card.code) + '」: 지금은 협상할 수 없어요(판에 나온 카드의 효과).');
      return;
    }
    /* 12-22 단추 맨 앞의 「조건 …」: 안 맞으면 쓴 것으로 치지 않고 말한다.
       12-28 「민티판 … 조건 안 맞는다고 안 켜져요」: 횟수를 세는 조건(「… 라운드 1회」)은 물을 때 쓴 것으로 적으므로 딱 한 번만 묻는다 —
       전에는 여기서 묻고 일을 할 때 또 물어, 두 번째에 「이미 썼다」가 돼 아무 일도 안 했다(민 티 판 · 불 지르기). 대상 고르기보다 뒤에 묻는다. */
    const lead = button.effects.findIndex((effect) => effect.op !== 'forcedCond');
    const conds = button.effects.slice(0, lead < 0 ? button.effects.length : lead);
    if (!conds.every((effect) => condMet(table, seat, effect.cond, card))) {
      log(table, seat.name + ': 「' + nameOf(card.code) + '」 — ' + button.label + '은(는) 지금 쓸 수 없어요 — 카드에 적힌 조건이 안 맞아요.');
      return;
    }
    if (parley && !parleyToll(table, seat)) {
      return;
    }
    if (parley) {
      payExtra(table, seat, '협상');
    }
    /* 12-24: [행동] 협상 능력은 협상 행동이면서 활성화 행동이기도 하다(부상 넷이 가른다). */
    if (parley && button.effects.some((effect) => effect.op === 'actions' && effect.by < 0)) {
      noteAct(table, seat, '활성화', card.code);
    }
    if (button.effects.some((effect) => effect.op === 'actions') && (MKH.data.card(card.code) || {}).type_code === 'location') {
      payExtra(table, seat, '활성화');
    } else if (!parley && button.effects.some((effect) => effect.op === 'actions' && effect.by < 0)) {
      useGrant(table, seat, '', card.code);
      noteAct(table, seat, '활성화', card.code);
    }
    darkToll(table, seat, card.code);
    delete table.winAsk;
    if (button.onWin) {
      askWin(table, seat, card, index);
    } else {
      pressedSpot(table, seat, button, pressKey(card.code, index)).mark();
    }
    const testBefore = table.test;
    answerAsk(seat, card, button);
    noteSpent(table, seat, costOf(button.effects));
    log(table, seat.name + ': 「' + nameOf(card.code) + '」 — ' + button.label + '.');
    table.target = target;
    runEffects(
      table,
      seat,
      card,
      button.effects.slice(conds.length).filter((effect) => !NEEDS[effect.op]),
    );
    delete table.target;
    if (table.test !== testBefore && parley) {
      markParley(table, foe);
    }
    if (table.test !== testBefore && button.label.startsWith('순환')) {
      markCircle(table);
    }
    return true;
  }

