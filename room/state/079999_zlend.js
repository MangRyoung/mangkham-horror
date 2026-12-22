  /* ── 조각 079999_zlend.js — 다른 카드의 능력 빌려 쓰기 · 재앙 글 비우기 · 그 밖의 한 장짜리 일(구문 01_effects_world_zlend) ── */
  /* 12-22 10:50 망령 「차례대로 전부」(남은 안내 줄): 눈손협응 · 지식은 힘이다 · 즉석 개조 …. 고른 카드의 단추 · 행동 줄에서 비용만 덜어 그대로 한다 —
     손 · 버린 더미의 카드는 판에 없는 카드({ code, uid: '' })로 쓴다. 되풀이는 판정이 닫힌 뒤에 다시 묻는다(test.thenDo). */
  const COST_NEEDS = ['needReady', 'need', 'needResources', 'needClues', 'needHand', 'needGroupClues'];
  const COST_FALLS = ['tokens', 'resources', 'clues'];
  const LEND_KINDS = { fight: '전투', evade: '회피', investigate: '조사' };

  function paidByAction(effect) {
    return effect.op === 'actions' && effect.by < 0;
  }

  /* 첫 일이 나오기 전까지가 비용이다(소진 · 토큰 · 자원 · 이름의 괄호에 적힌 피해 · 공포 · 이 카드 버리기). */
  function withoutCost(effects, label) {
    const tag = (label.match(/\(([^()]*)\)[^(]*$/) || [])[1] || '';
    const isCost = (effect) =>
      paidByAction(effect) ||
      COST_NEEDS.includes(effect.op) ||
      effect.op === 'exhaust' ||
      (COST_FALLS.includes(effect.op) && effect.by < 0) ||
      (TAKE_WORDS[effect.op] && effect.by > 0 && tag.includes(TAKE_WORDS[effect.op])) ||
      (effect.op === 'directHit' && tag.includes(TAKE_WORDS[effect.take])) ||
      (effect.op === 'discardSelf' && tag.includes('버리기'));
    return effects.filter((effect) => !isCost(effect));
  }

  const FREE_WAYS = {
    '행동 없이': (effects) => effects.filter((effect) => !paidByAction(effect)),
    '비용 없이': withoutCost,
    '행동만 내고': (effects, label) => effects.filter(paidByAction).concat(withoutCost(effects, label)),
  };

  /* 그 카드의 쓸 수 있는 능력 [{ act | effects, label }] — [반응] · 때가 정해진 단추는 뺀다. only = 「전투만」 · 「행동만」. */
  function lendAbilities(code, only) {
    const acts = MKH.auto
      .acts(code)
      .filter((act) => only !== '전투만' || act.kind === 'fight')
      .filter((act) => only !== '행동만' || !act.fast)
      .map((act) => ({ act, label: act.label }));
    const buttons = MKH.auto
      .buttons(code)
      .filter((button) => only !== '전투만' && !button.label.startsWith('반응') && !button.effects.some((effect) => effect.op === 'when'))
      .filter((button) => only !== '행동만' || button.effects.some(paidByAction))
      .map((button) => ({ effects: button.effects, label: button.label }));
    return acts.concat(buttons);
  }

  function lendSources(table, seat, item, effect) {
    const held = seat.play.filter((asset) => asset.uid !== item.uid);
    const cardsOf = (codes, pile) => Array.from(new Set(codes)).map((code) => ({ code, uid: '', pile }));
    const picked = table.pickedAsset && zoneItem(table.seats[table.pickedAsset.owner], 'play', table.pickedAsset.uid);
    const pools = {
      '이 카드': () => seat.play.filter((asset) => asset.uid === item.uid),
      '고른 자산': () => (picked ? [picked] : []),
      '내 자산': () => held,
      '얹은 자산': () => seat.play.filter((asset) => asset.rides && asset.rides === item.uid),
      손: () => cardsOf(seat.hand, 'hand'),
      '내 자산과 손': () => held.concat(cardsOf(seat.hand, 'hand')),
      '버린 더미': () => cardsOf(seat.discard, 'discard'),
      카드: () => cardsOf(effect.codes, '').filter((one) => !seatList(table).some((other) => other.play.some((asset) => asset.code === one.code))),
    };
    return pools[effect.from]().filter(
      (one) =>
        (MKH.data.card(one.code) || {}).type_code === 'asset' &&
        traitsFit(one.code, effect.traits) &&
        (!effect.oneHand || !/x2/.test(String((MKH.data.card(one.code) || {}).real_slot || (MKH.data.card(one.code) || {}).slot || ''))) &&
        !(effect.used || []).includes(one.uid),
    );
  }

  /* 그 능력을 지금 쓸 수 있으면 [대상 …](대상이 없는 능력은 [null]), 아니면 []. */
  function lendTargets(table, seat, card, ability, free) {
    const effects = FREE_WAYS[free](ability.act ? ability.act.effects : ability.effects, ability.label);
    if (effects.some((effect) => NEEDS[effect.op] && !NEEDS[effect.op](table, card, effect, seat))) {
      return [];
    }
    if (ability.act) {
      return actTargets(table, seat, ability.act).map((id) => ({ id, enemy: ability.act.kind === 'investigate' ? '' : id }));
    }
    const lead = effects.findIndex((effect) => effect.op !== 'forcedCond');
    if (!effects.slice(0, lead).every((effect) => condMet(table, seat, effect.cond, card)) || noTargetLeft(table, seat, card, effects)) {
      return [];
    }
    return effectTargets(table, seat, effects) || [null];
  }

  function lendLabel(ability) {
    return ability.act ? LEND_KINDS[ability.act.kind] : ability.label.replace(/ \([^()]*\)$/, '');
  }

  function effectBorrow(table, seat, item, effect) {
    if (table.test) {
      table.test.thenDo = (table.test.thenDo || []).concat(laterEntry(table, seat, item, { effects: [effect] }));
      return;
    }
    const options = lendSources(table, seat, item, effect).flatMap((card) =>
      lendAbilities(card.code, effect.only)
        .map((ability, index) => ({ ability, index }))
        .filter(({ ability }) => lendTargets(table, seat, card, ability, effect.free).length)
        .map(({ ability, index }) => ({
          text: '「' + nameOf(card.code) + '」 (' + lendLabel(ability) + ')',
          tile: { card: card.code, owner: seat.id },
          effects: [{ op: 'borrowAt', lend: effect, code: card.code, uid: card.uid, pile: card.pile || '', index }],
        })),
    );
    if (effect.used && options.length) {
      options.push({
        text: '그만 쓰기',
        tile: { plain: '그만 쓰기' },
        effects: effect.then.length ? effect.then : [{ op: 'ignoreNote', why: '그만 쓰기' }],
      });
    }
    if (effect.used && !options.length) {
      runEffects(table, seat, item, effect.then);
      return;
    }
    askOne(table, seat, item, options, '지금 쓸 수 있는 능력이 없어요(특성 · 대상을 봐 주세요).');
  }

  function lentCard(seat, effect) {
    return (effect.uid && zoneItem(seat, 'play', effect.uid)) || { code: effect.code, uid: '' };
  }

  function effectBorrowAt(table, seat, item, effect) {
    const card = lentCard(seat, effect);
    const ability = lendAbilities(effect.code, effect.lend.only)[effect.index];
    const targets = lendTargets(table, seat, card, ability, effect.lend.free);
    const options = targets.map((target) => ({
      text: target ? lendTargetName(table, target) : '',
      tile: target ? lendTile(target) : undefined,
      effects: [Object.assign({}, effect, { op: 'borrowRun', target: target ? target.id : '' })],
    }));
    askOne(table, seat, item, options, '그 능력의 대상이 없어요.');
  }

  function lendTile(target) {
    return target.enemy ? { enemy: target.enemy } : target.seat ? { who: target.seat } : { who: target.who };
  }

  function lendTargetName(table, target) {
    const foe = table.enemies.find((enemy) => enemy.uid === target.id);
    const who = table.seats[target.seat || target.who];
    return foe ? '「' + nameOf(foe.code) + '」' : who ? who.name + (target.take ? ' (' + TAKE_WORDS[target.take] + ')' : '') : '이 장소';
  }

  function effectBorrowRun(table, seat, item, effect) {
    const { lend } = effect;
    const card = lentCard(seat, effect);
    const ability = lendAbilities(effect.code, lend.only)[effect.index];
    if (lend.drop === '버리며' && seat.hand.includes(effect.code)) {
      seat.discard.push(pickFromHand(table, seat, effect.code));
    }
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 「' + nameOf(effect.code) + '」의 능력을 ' + lend.free + ' 써요.');
    const steps = FREE_WAYS[lend.free](ability.act ? ability.act.effects : ability.effects, ability.label).filter((step) => !NEEDS[step.op]);
    if (ability.act) {
      const act = Object.assign({}, ability.act, { effects: steps, fast: lend.free !== '행동만 내고' || ability.act.fast });
      runEffects(table, seat, card, actSteps(act, false));
      openActTest(table, seat, effect.code, act, effect.target, card);
      runEffects(table, seat, card, actSteps(act, true));
    } else {
      table.target = effect.target;
      runEffects(table, seat, card, steps.map(lentSearch));
      delete table.target;
    }
    if (lend.base && table.test) {
      table.test.baseSet = { value: lend.base, pure: false };
    }
    afterLent(table, seat, item, effect);
  }

  /* 덱 검색은 화면의 창이라 여기서는 판 위 띠로 고르게 바꾼다. */
  function lentSearch(step) {
    return step.op === 'searchDeck' ? { op: 'topPick', count: step.count || 999, left: 1, bury: false, type: '', traits: [] } : step;
  }

  /* 다 쓴 뒤: 되풀이(「×3까지」 · 「하나씩」)면 다시 묻고, 아니면 뒤의 일. 판정이 열렸으면 그 판정이 닫힌 뒤에. */
  function afterLent(table, seat, item, effect) {
    const { lend } = effect;
    const again = lend.left > 1;
    const home = lend.drop === '덱에 섞으며' ? [{ op: 'lentHome', code: effect.code }] : [];
    const next = home.concat(
      again ? [Object.assign({}, lend, { left: lend.left - 1, used: (lend.used || []).concat(lend.each ? effect.uid : []) })] : lend.then,
    );
    if (!next.length) {
      return;
    }
    if (table.test) {
      table.test.thenDo = (table.test.thenDo || []).concat(laterEntry(table, seat, item, { effects: next }));
    } else {
      runEffects(table, seat, item, next);
    }
  }

  /* ── 재앙 글 비우기(로얼드 엘스워스 · 오르페우스 교의): 그 카드에 blank 를 적어 두고 늘 붙는 줄 · 강제 · 수치 · 장막에서 뺀다. ── */
  function effectBlankPick(table, seat, item, effect) {
    const options = treacheriesIn(table, seat, { here: false, traits: [] })
      .filter((spot) => !effect.placed || spot.on === 'place')
      .map((spot) => ({
        text: '「' + nameOf(spot.code) + '」',
        tile: { card: spot.code, owner: seat.id },
        effects: [{ op: 'blankAt', spot, until: effect.until }],
      }));
    askOne(table, seat, item, options, '글을 비울 재앙이 없어요.');
  }

  const BLANK_SPOTS = {
    threat: (table, spot) => zoneItem(table.seats[spot.id], 'threat', spot.uid),
    place: (table, spot) => {
      const place = placeOf(table, spot.id);
      const at = ((place || {}).attach || []).findIndex((entry) => (entry.code || entry) === spot.code);
      return at < 0 ? null : attachedEntry(place, at);
    },
    enemy: (table, spot) => ((table.enemies.find((enemy) => enemy.uid === spot.id) || {}).attached || []).find((entry) => entry.code === spot.code),
    side: (table, spot) => (table.agendaSide || []).find((entry) => entry.code === spot.code),
  };

  function effectBlankAt(table, seat, item, effect) {
    const entry = BLANK_SPOTS[effect.spot.on](table, effect.spot);
    if (entry) {
      entry.blank = effect.until;
      log(table, '「' + nameOf(item.code) + '」: 「' + nameOf(effect.spot.code) + '」의 글은 ' + effect.until + '가 끝날 때까지 없는 것으로 쳐요.');
    }
  }

  /* 비울 수 있는 카드가 놓인 칸 모두. */
  function blankables(table) {
    return seatList(table)
      .flatMap((seat) => seat.threat.concat(seat.play))
      .concat(
        table.places.flatMap((place) => place.attach || []),
        table.enemies.flatMap((enemy) => enemy.attached || []),
        table.agendaSide || [],
      );
  }

  function clearBlanks(table, until) {
    blankables(table)
      .filter((entry) => entry.blank === until)
      .forEach((entry) => {
        delete entry.blank;
        log(table, '「' + nameOf(entry.code) + '」의 글이 돌아왔어요.');
      });
  }

  /* 강제를 부르는 쪽은 카드의 사본을 넘기기도 해서 자리에서 다시 찾는다. */
  function isBlank(table, item) {
    const place = item.place && placeOf(table, item.place);
    const host = item.host && table.enemies.find((enemy) => enemy.uid === item.host);
    const near = ((place && place.attach) || []).concat((host && host.attached) || []);
    return Boolean(item.blank) || near.some((entry) => entry.blank && entry.code === item.code);
  }

  /* ── 덱을 찾으며 나온 약점도(떼까마귀 · 기이한 마도서) ── */
  function effectDigWeak(table, seat, item, effect) {
    if (!searchFound(table, seat.id, effect.count)) {
      return;
    }
    const options = Array.from(new Set(seat.deck.slice(0, effect.count))).map((code) => ({
      text: '「' + nameOf(code) + '」' + (isWeakness(code) ? ' (약점)' : ''),
      tile: { card: code, owner: seat.id },
      effects: [{ op: 'digWeakTake', code, count: effect.count, all: effect.all }],
    }));
    askOne(table, seat, item, options, '덱이 비었어요.');
  }

  function effectDigWeakTake(table, seat, item, effect) {
    const seen = seat.deck.splice(0, effect.count);
    seen.splice(seen.indexOf(effect.code), 1);
    const weak = seen.filter(isWeakness).slice(0, effect.all ? seen.length : 1);
    weak.forEach((code) => seen.splice(seen.indexOf(code), 1));
    const drawn = [effect.code].concat(weak);
    seat.deck = drawn.concat(shuffle(seat.deck.concat(seen)));
    log(table, seat.name + ': 덱에서 ' + drawn.map((code) => '「' + nameOf(code) + '」').join(' · ') + '을(를) 뽑고 덱을 섞었어요.');
    drawn.forEach(() => drawCard(table, seat));
  }

  /* ── 윌슨 스튜어트 중위: 손이나 덱 맨 위 한 장을 버리고 아이콘마다 ── */
  function effectIconSpoils(table, seat, item, effect) {
    const done = (code, top) => [{ op: 'iconSpoil', code, top, spoils: effect.spoils }];
    const options = handOptions(
      seat,
      item,
      (code) => !isWeakness(code),
      (code) => done(code, false),
    ).concat(seat.deck.length ? { text: '덱 맨 위 카드', tile: { plain: '덱 맨 위 카드' }, effects: done('', true) } : []);
    askOne(table, seat, item, options, '버릴 카드가 없어요.');
  }

  function effectIconSpoil(table, seat, item, effect) {
    const code = effect.top ? seat.deck.shift() : pickFromHand(table, seat, effect.code);
    if (!code) {
      return;
    }
    seat.discard.push(code);
    const card = MKH.data.card(code) || {};
    log(table, seat.name + ': 「' + nameOf(code) + '」을(를) 버렸어요 — 아이콘마다 받아요.');
    effect.spoils.forEach((spoil) =>
      Array.from({ length: Number(card['skill_' + spoil.skill]) || 0 }).forEach(() => runEffects(table, seat, item, spoil.effects)),
    );
  }

  /* ── 망가진 필름: 내 카드들의 증거를 덜고 모자란 만큼 공포. 카드가 하나면 바로, 여럿이면 하나씩 고른다. ── */
  function effectKindDrain(table, seat, item, effect) {
    const pool = seat.play.filter((asset) => asset.tokens > 0 && MKH.auto.usesLabel(asset.code) === effect.kind);
    const total = pool.reduce((sum, asset) => sum + asset.tokens, 0);
    if (total <= effect.left) {
      pool.forEach((asset) => (asset.tokens = 0));
      seat.horror += effect.left - total;
      log(table, seat.name + ': ' + effect.kind + ' ' + total + '을(를) 덜고 공포 ' + (effect.left - total) + '을(를) 받았어요.');
      return;
    }
    const options = pool.map((asset) => ({
      text: '「' + nameOf(asset.code) + '」 (' + effect.kind + ' ' + asset.tokens + ')',
      tile: { card: asset.code, owner: seat.id },
      effects: [{ op: 'kindDrainAt', uid: asset.uid }].concat(effect.left > 1 ? [Object.assign({}, effect, { left: effect.left - 1 })] : []),
    }));
    askOne(table, seat, item, options, '');
  }

  function effectKindDrainAt(table, seat, item, effect) {
    const asset = zoneItem(seat, 'play', effect.uid);
    if (asset) {
      asset.tokens -= 1;
      log(table, seat.name + ': 「' + nameOf(asset.code) + '」에서 1을 덜었어요.');
    }
  }

  /* ── 「내 뒤로 와!」: 이 단계 동안 같은 장소의 다른 조사자가 받을 공격은 내가 받는다(seat.guards — 단계 도장). ── */
  const CALM_MARK = '교전 안 함:';

  function guardFor(table, seat) {
    const guards = (one) => (one.guards || {}).stamp === ONCE_STAMPS.단계(table);
    return guards(seat) ? undefined : standingSeats(table).find((other) => seat.at && other.at === seat.at && guards(other));
  }

  function guardTakes(table, enemy, guard) {
    const horror = guard.horror;
    autoLog(table, '「' + nameOf(guard.guards.code) + '」: 「' + nameOf(enemy.code) + '」은(는) 대신 ' + guard.name + '을(를) 공격해요.');
    enemyHits(table, enemy, guard);
    guard.horror -= Math.min(guard.guards.less, Math.max(0, guard.horror - horror));
    if (table.enemies.includes(enemy) && enemy.at === guard.at) {
      enemy.engaged = guard.id;
    }
  }

  /* ── 「솟아날 구멍은 있다」: 내 피해 · 공포를 하나씩 같은 장소 조사자의 자산으로 ── */
  function effectWoundsAway(table, seat, item, effect) {
    const room = (asset, kind) => soakLimit(asset, kind) > (asset[kind] || 0);
    const options = standingSeats(table)
      .filter((owner) => owner.id === seat.id || (seat.at && owner.at === seat.at))
      .flatMap((owner) =>
        owner.play.flatMap((asset) =>
          Object.keys(TAKE_WORDS)
            .filter((kind) => seat[kind] > 0 && room(asset, kind))
            .map((kind) => ({
              text: '「' + nameOf(asset.code) + '」 (' + TAKE_WORDS[kind] + ' 1)',
              tile: { card: asset.code, owner: owner.id },
              effects: [{ op: 'woundTo', owner: owner.id, uid: asset.uid, kind, fallen: effect.fallen }].concat(
                effect.left > 1 ? [Object.assign({}, effect, { left: effect.left - 1, begun: true })] : [],
              ),
            })),
        ),
      );
    if (options.length) {
      options.push({ text: '그만 옮기기', tile: { plain: '그만 옮기기' }, effects: [{ op: 'ignoreNote', why: '그만 옮기기' }] });
    } else if (effect.begun) {
      return;
    }
    askOne(table, seat, item, options, '옮길 피해 · 공포나 받을 자산이 없어요.');
  }

  function effectWoundTo(table, seat, item, effect) {
    const owner = table.seats[effect.owner];
    const asset = zoneItem(owner, 'play', effect.uid);
    if (!asset || !(seat[effect.kind] > 0)) {
      return;
    }
    seat[effect.kind] -= 1;
    asset[effect.kind] = (asset[effect.kind] || 0) + 1;
    log(table, seat.name + ': ' + TAKE_WORDS[effect.kind] + ' 1을 「' + nameOf(asset.code) + '」(으)로 옮겼어요.');
    if (soakFull(asset)) {
      leaveZone(table, owner, 'play', asset.uid, false);
      runEffects(table, seat, item, effect.fallen);
    }
  }

  /* ── 머를 가빈: 놓인 카드가 나에게서 그만큼 떨어진 장소로 ── */
  function effectLaidFlee(table, seat, item, effect) {
    const from = placeOf(table, item.place);
    const mine = placeOf(table, seat.at);
    if (!from || !mine) {
      return;
    }
    const far = distancesFrom(table, [mine]);
    const reach = Math.min(effect.count, Math.max(...far.values()));
    const options = table.places
      .filter((place) => far.get(place.uid) === reach && place !== from)
      .map((place) => ({
        text: nameOf(place.code),
        tile: { place: place.uid },
        effects: [{ op: 'attachedTo', from: from.uid, to: place.uid }],
      }));
    askOne(table, seat, item, options, '옮겨 갈 장소가 없어요.');
  }

  /* ── 베다 휘츨리: 탐사 덱 · 조우 덱 맨 위를 보고, 적 · 재앙이면 값을 치르고 버리기 ── */
  function effectTopPeek(table, seat, item, effect) {
    const pile = effect.pile === '조우 덱' ? table.enc.deck : pileOf(table, '탐사');
    const code = pile[0];
    if (!code) {
      log(table, '알림 — ' + effect.pile + '이 비었어요.');
      return;
    }
    const pay = { enemy: effect.foe, treachery: effect.treachery }[(MKH.data.card(code) || {}).type_code];
    const keep = { text: '「' + nameOf(code) + '」 그대로 두기', tile: { card: code }, effects: [{ op: 'ignoreNote', why: '맨 위에 그대로' }] };
    const drop = {
      text: '「' + nameOf(code) + '」 버리기',
      tile: { card: code },
      effects: (pay || []).concat({ op: 'topPeekDrop', pile: effect.pile, code }),
    };
    pushDecide(table, seat, item, { left: 1, options: pay ? [drop, keep] : [keep] });
  }

  /* ── 굳은 맹세: 내(내 자산의) 피해 · 공포 하나를 이 카드 주인(item.home)이나 그 자산으로 ── */
  function effectWoundHome(table, seat, item) {
    const owner = table.seats[item.home];
    if (!owner || owner.id === seat.id || owner.at !== seat.at) {
      log(table, '알림 — 「' + nameOf(item.code) + '」의 주인이 내 장소에 없어요.');
      return;
    }
    const cardsOf = (one) =>
      [{ uid: '', code: one.code, held: one }].concat(one.play.map((asset) => ({ uid: asset.uid, code: asset.code, held: asset })));
    const options = cardsOf(seat).flatMap((from) =>
      Object.keys(TAKE_WORDS)
        .filter((kind) => from.held[kind] > 0)
        .flatMap((kind) =>
          cardsOf(owner)
            .filter((to) => !to.uid || soakLimit(to.held, kind) > (to.held[kind] || 0))
            .map((to) => ({
              text: '「' + nameOf(to.code) + '」 (' + nameOf(from.code) + '의 ' + TAKE_WORDS[kind] + ' 1)',
              tile: { card: to.code, owner: owner.id },
              effects: [{ op: 'woundHomeAt', kind, from: from.uid, to: to.uid, owner: owner.id }],
            })),
        ),
    );
    askOne(table, seat, item, options, '옮길 피해 · 공포가 없어요.');
  }

  function effectWoundHomeAt(table, seat, item, effect) {
    const owner = table.seats[effect.owner];
    const from = effect.from ? zoneItem(seat, 'play', effect.from) : seat;
    const to = effect.to ? zoneItem(owner, 'play', effect.to) : owner;
    if (!from || !to || !(from[effect.kind] > 0)) {
      return;
    }
    from[effect.kind] -= 1;
    to[effect.kind] = (to[effect.kind] || 0) + 1;
    log(table, seat.name + ': ' + TAKE_WORDS[effect.kind] + ' 1을 ' + owner.name + '의 「' + nameOf(to.code) + '」(으)로 옮겼어요.');
    if (effect.to && soakFull(to)) {
      leaveZone(table, owner, 'play', to.uid, false);
    }
  }

  /* ── 휘몰아치는 역청: 이름이 같은 장소들의 카드만 서로 바꾼다 — 조사자 · 적은 그 자리(칸)에 남는다. ── */
  function effectMixTwins(table, seat, item) {
    const name = nameOf(otherFace(item.code) || item.code);
    const spot = item.place && placeOf(table, item.place);
    const twins = table.places.filter((place) => nameOf(place.code) === (spot ? nameOf(spot.code) : name));
    const codes = shuffle(twins.map((place) => place.code));
    const clues = twins.reduce((sum, place) => sum + (place.clues || 0), 0);
    twins.forEach((place, index) => {
      while ((place.attach || []).length) {
        moveAttached(table, place, 0, 'discard');
      }
      Object.assign(place, {
        code: codes[index],
        doom: 0,
        marks: 0,
        clues: Math.floor(clues / twins.length) + (index < clues % twins.length ? 1 : 0),
      });
      delete place.veilDone;
    });
    log(
      table,
      '「' +
        (spot ? nameOf(spot.code) : name) +
        '」 ' +
        twins.length +
        '곳의 자리를 섞고 단서 ' +
        clues +
        '개를 고르게 나눴어요 — 장막을 다시 걷을 수 있어요.',
    );
  }

  Object.assign(CARD_EFFECTS, {
    borrow: effectBorrow,
    borrowAt: effectBorrowAt,
    borrowRun: effectBorrowRun,
    blankPick: effectBlankPick,
    blankAt: effectBlankAt,
    noStrikes: (table) => {
      if (table.test) {
        table.test.noStrikes = true;
      }
    },
    failFixed: (table, seat, item, effect) => {
      if (table.test) {
        table.test.shortFixed = effect.value;
        log(table, '「' + nameOf(item.code) + '」: 이 판정은 ' + effect.value + ' 모자라 실패한 것으로 쳐요.');
      }
    },
    pickedCalm: picked((table, seat, enemy) => {
      enemy.engaged = enemy.engaged === seat.id ? '' : enemy.engaged;
      enemy.marks = (enemy.marks || []).concat({ until: '차례', what: CALM_MARK + seat.id, mods: {} });
      log(table, '「' + nameOf(enemy.code) + '」 — 차례 끝까지 ' + seat.name + '과(와) 교전하지 못해요.');
    }),
    digWeak: effectDigWeak,
    digWeakTake: effectDigWeakTake,
    iconSpoils: effectIconSpoils,
    iconSpoil: effectIconSpoil,
    kindDrain: effectKindDrain,
    kindDrainAt: effectKindDrainAt,
    guardPhase: (table, seat, item, effect) => {
      seat.guards = { stamp: ONCE_STAMPS.단계(table), less: effect.less, code: item.code };
      log(table, seat.name + ': 이 단계 동안 같은 장소의 다른 조사자가 받을 공격을 대신 받아요.');
    },
    woundsAway: effectWoundsAway,
    woundTo: effectWoundTo,
    laidFlee: effectLaidFlee,
    topPeek: effectTopPeek,
    topPeekDrop: (table, seat, item, effect) => dropFromPile(table, effect.pile === '조우 덱' ? table.enc.deck : pileOf(table, '탐사'), effect.code),
    blankSelf: (table, seat, item) => {
      const asset = zoneItem(seat, 'play', item.uid);
      if (asset) {
        asset.blank = '라운드';
        log(table, '「' + nameOf(item.code) + '」의 글은 라운드가 끝날 때까지 없는 것으로 쳐요.');
      }
    },
    woundHome: effectWoundHome,
    woundHomeAt: effectWoundHomeAt,
    lentHome: (table, seat, item, effect) => {
      if (seat.discard.includes(effect.code) && !mixBarred(table, seat, [effect.code])) {
        seat.discard.splice(seat.discard.lastIndexOf(effect.code), 1);
        seat.deck.push(effect.code);
        shuffle(seat.deck);
        moveLog(table, seat.name + ': 「' + nameOf(effect.code) + '」을(를) 덱에 섞었어요.', effect.code);
      }
    },
    mixTwins: effectMixTwins,
  });
