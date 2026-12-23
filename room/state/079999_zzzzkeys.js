  /* ── 조각 079999_zzzzkeys.js — 진홍색 열쇠의 변환(Shift): 적이 하는 변환 · 열쇠로 막기 · 힘 싣기 · 쓰러진 적의 열쇠와 자원 ── */
  /* 12-23 09:35 망령 「마저 하다」(진홍색 열쇠의 「바꾸기」 글): 변환할 때의 일은 그 열쇠 카드의 「단추 변환 — …」 줄 한 벌뿐이다. 조사자는 단추로 누르고,
     적은 여기서 같은 줄을 하되 면은 뒤집지 않는다(규칙서 — 적에 붙은 열쇠는 늘 불안정 면). 변환한 것은 사건 「열쇠 변환」, 조사자가 안정 면으로 돌린 것은 「열쇠 안정」으로 적어
     그것을 지켜보는 카드(라진 파르히 · 에제이 샤힌 · 붉은 장갑을 낀 남자)를 부른다. */
  const KEY_UNSTABLE = 'Unstable';
  const KEY_STABLE = 'Stable';

  function isKeyCard(code) {
    return (MKH.data.card(code) || {}).type_code === 'key';
  }

  function keySide(code) {
    return isKeyCard(code) ? (hasTraitCode(code, KEY_UNSTABLE) ? KEY_UNSTABLE : KEY_STABLE) : '';
  }

  function shiftLine(code) {
    const button = MKH.auto.buttons(code).find((one) => one.label.startsWith('변환'));
    return button ? button.effects.filter((effect) => effect.op !== 'flipSelf' && !NEEDS[effect.op]) : [];
  }

  function keyHappened(table, what, code, detail) {
    table.keyN = (table.keyN || 0) + 1;
    happen(what, Object.assign({ codes: [code], nth: table.keyN }, detail));
  }

  /* 적이 변환할 때 「가장 가까운 조사자」 · 카드를 뽑을 조사자: 교전한 조사자, 아니면 가장 가까운(같으면 불러낸) 조사자. */
  function shiftSeat(table, enemy, seat) {
    const engaged = table.seats[enemy.engaged];
    if (engaged && !engaged.defeated) {
      return engaged;
    }
    const here = placeOf(table, enemy.at);
    const far = here ? distancesFrom(table, [here]) : new Map();
    const reach = (one) => (far.has(one.at) ? far.get(one.at) : Infinity);
    const pool = standingSeats(table);
    const best = pool.filter((one) => reach(one) === Math.min(...pool.map(reach)));
    return best.includes(seat) ? seat : best[0] || seat;
  }

  function shiftKeyOf(table, enemy, seat, entry) {
    const doer = shiftSeat(table, enemy, seat);
    if (!doer) {
      return;
    }
    if (keySide(entry.code) === KEY_STABLE && otherFace(entry.code)) {
      entry.code = otherFace(entry.code);
    }
    autoLog(table, '「' + nameOf(enemy.code) + '」이(가) 열쇠 「' + nameOf(entry.code) + '」을(를) 변환해요.');
    runEffects(table, doer, { code: entry.code, uid: '', host: enemy.uid }, shiftLine(entry.code));
    keyHappened(table, '열쇠 변환', entry.code, { seat: doer.id, place: enemy.at });
  }

  function foeKeysOf(enemy) {
    return ((enemy && enemy.attached) || []).filter((entry) => isKeyCard(entry.code));
  }

  function shiftAllOf(table, enemy, seat) {
    foeKeysOf(enemy).forEach((entry) => shiftKeyOf(table, enemy, seat, entry));
  }

  /* 쓰러진 뒤의 강제(핏빛 감시자 「두 번」)는 판을 떠난 적이라, 떠날 때 적어 둔 열쇠(table.fallenHeld)로 한다. */
  function effectFoeShift(table, seat, item, effect) {
    const live = itemEnemy(table, item);
    const fallen = !live && (table.fallenHeld || {}).code === item.code ? table.fallenHeld : null;
    const enemy =
      live || (fallen && { code: fallen.code, uid: item.uid, at: fallen.at, engaged: '', attached: fallen.keys.map((code) => ({ code })) });
    if (!foeKeysOf(enemy).length) {
      return;
    }
    Array.from({ length: effect.twice ? 2 : 1 }).forEach(() => shiftAllOf(table, enemy, seat));
  }

  function effectFoesShift(table, seat, item, effect) {
    const pool = table.enemies.filter((enemy) => foeKeysOf(enemy).length && (!effect.trait || hasTraitCode(enemy.code, effect.trait)));
    const shift = (enemy) => ({
      text: '「' + nameOf(enemy.code) + '」의 열쇠',
      tile: { enemy: enemy.uid },
      effects: [{ op: 'foeShiftAt', uid: enemy.uid }],
    });
    if (!pool.length) {
      autoLog(table, '「' + nameOf(item.code) + '」 — 열쇠가 붙은 적이 판에 없어요.');
    } else if (effect.near) {
      askOne(table, seat, item, nearestEnemies(table, seat, pool).map(shift), '');
    } else {
      pool.forEach((enemy) => shiftAllOf(table, enemy, seat));
    }
  }

  function effectKeyShift(table, seat, item, effect) {
    const enemy = table.enemies.find((one) => foeKeysOf(one).some((entry) => effect.codes.includes(entry.code)));
    if (enemy) {
      foeKeysOf(enemy)
        .filter((entry) => effect.codes.includes(entry.code))
        .forEach((entry) => shiftKeyOf(table, enemy, seat, entry));
    } else {
      autoLog(table, '「' + nameOf(effect.codes[0]) + '」이(가) 적에 붙어 있지 않아 변환하지 않아요.');
    }
  }

  /* 적에 붙은 열쇠 카드 창의 「이 적이 변환」(손으로). */
  function shiftHeldKey(table, target, index) {
    const enemy = cardHost(table, target);
    const entry = enemy && (enemy.attached || [])[index];
    if (entry && isKeyCard(entry.code) && table.enemies.includes(enemy)) {
      shiftKeyOf(table, enemy, table.seats[table.active] || seatList(table)[0], entry);
    }
  }

  /* 붙은 카드의 단추를 쓰는 조사자: 주인, 주인이 없는 카드(이야기 자산에 붙은 열쇠)면 그 자산을 조종하는 조사자. */
  function attachedUser(table, target, attached) {
    const holder = table.seats[String(target).split(':')[0]];
    return table.seats[attached.owner] || (isKeyCard(attached.code) && holder) || null;
  }

  /* ── 조사자의 열쇠: 플레이 영역에 놓인 것과 이야기 자산에 붙은 것 ── */
  function myKeys(seat, side) {
    return seat.play.filter((item) => keySide(item.code) === side);
  }

  /* 단추 「변환」의 「이 카드 뒤집기」(effectFlipSelf 앞에서): 힘이 실린 안정한 열쇠는 뒤집는 대신 그 힘을 쓸 수 있다(열쇠 보관실). */
  function turnKey(table, seat, item) {
    const card = selfSpot(table, item);
    const entry = card && card.card;
    if (!entry) {
      return;
    }
    keyHappened(table, '열쇠 변환', entry.code, { seat: seat.id, place: seat.at });
    if (keySide(entry.code) === KEY_STABLE && entry.power) {
      pushDecide(table, seat, item, {
        options: [
          { text: '실린 힘을 쓰고 안정 면 그대로', manual: false, effects: [{ op: 'keyPowerSpend' }] },
          { text: '불안정 면으로 뒤집기', manual: false, effects: [{ op: 'keyTurnOver' }] },
        ],
        left: 1,
      });
      return;
    }
    keyTurnOver(table, seat, entry);
  }

  function keyTurnOver(table, seat, entry) {
    const to = otherFace(entry.code);
    if (!to) {
      return;
    }
    const wasUnstable = keySide(entry.code) === KEY_UNSTABLE;
    entry.code = to;
    autoLog(table, seat.name + ': 열쇠 「' + nameOf(to) + '」을(를) ' + (wasUnstable ? '안정' : '불안정') + ' 면으로 뒤집었어요.');
    if (wasUnstable) {
      keyHappened(table, '열쇠 안정', to, { seat: seat.id, place: seat.at });
    }
  }

  const selfEntry = (table, item) => (selfSpot(table, item) || {}).card;

  function effectMyShift(table, seat, item) {
    const options = myKeys(seat, KEY_UNSTABLE).map((key) => ({
      text: '「' + nameOf(key.code) + '」 변환',
      tile: { card: key.code },
      effects: [{ op: 'keyShiftMine', uid: key.uid, turn: true }],
    }));
    askOne(table, seat, item, options, seat.name + '에게 불안정한 열쇠가 없어요.');
  }

  function effectKeyShiftMine(table, seat, item, effect) {
    const key = seat.play.find((one) => one.uid === effect.uid);
    if (!key) {
      return;
    }
    autoLog(table, seat.name + ': 열쇠 「' + nameOf(key.code) + '」을(를) 변환해요.');
    runEffects(table, seat, key, shiftLine(key.code));
    if (effect.turn) {
      turnKey(table, seat, key);
    } else {
      keyHappened(table, '열쇠 변환', key.code, { seat: seat.id, place: seat.at });
    }
  }

  function effectUnsettle(table, seat, item, effect) {
    const key = seatList(table)
      .flatMap((one) => one.play)
      .find((one) => one.uid === effect.uid);
    if (key) {
      keyTurnOver(table, seatList(table).find((one) => one.play.includes(key)) || seat, key);
    }
  }

  function effectUnsettlePick(table, seat, item, effect) {
    const left = effect.count * (effect.per ? table.order.length : 1);
    const owners = effect.mine ? [seat] : seatList(table);
    const options = owners.flatMap((owner) =>
      myKeys(owner, KEY_STABLE).map((key) => ({
        text: owner.name + '의 「' + nameOf(key.code) + '」' + (left > 1 ? ' (남은 ' + left + '개)' : ''),
        tile: { card: key.code, owner: owner.id },
        effects: [{ op: 'unsettle', uid: key.uid }].concat(left > 1 ? [{ op: 'unsettlePick', count: left - 1, per: false }] : []),
      })),
    );
    if (options.length) {
      askOne(table, seat, item, options, '');
    } else {
      autoLog(table, '뒤집을 안정한 열쇠가 더 없어요.');
    }
  }

  /* 초대받지 않은 세계 뒷면: 불안정 열쇠를 (뒤집지 않고) 변환하면 모두 막고, 아니면 안정 열쇠를 뒤집는 수만큼 막는다 — 하나를 고르면 다른 길은 닫힌다. */
  function effectKeyShield(table, seat, item, effect) {
    const { damage, horror } = effect;
    const hurt = [
      { op: 'gain', key: 'damage', by: damage },
      { op: 'gain', key: 'horror', by: horror },
    ].filter((one) => one.by > 0);
    const less = (key, take) => ({
      text: '안정한 「' + nameOf(key.code) + '」을(를) 뒤집어 ' + TAKE_WORDS[take] + ' 1 막기',
      tile: { card: key.code },
      effects: [{ op: 'unsettle', uid: key.uid }, Object.assign({}, effect, { [take]: effect[take] - 1, only: KEY_STABLE })],
    });
    const shield = (key) => ({
      text: '불안정한 「' + nameOf(key.code) + '」을(를) 변환해 모두 막기 (안정 면으로 뒤집지 않음)',
      tile: { card: key.code },
      effects: [{ op: 'keyShiftMine', uid: key.uid, turn: false }],
    });
    const guards = (effect.only ? [] : myKeys(seat, KEY_UNSTABLE).map(shield)).concat(
      myKeys(seat, KEY_STABLE).flatMap((key) => ['damage', 'horror'].filter((take) => effect[take] > 0).map((take) => less(key, take))),
    );
    if (!hurt.length) {
      return;
    }
    if (!guards.length) {
      takeHurt(table, seat, damage, horror);
      return;
    }
    const plain = { text: '그대로 받기 — 피해 ' + damage + ' · 공포 ' + horror, manual: false, effects: [{ op: 'hurtBoth', damage, horror }] };
    askOne(table, seat, item, [plain].concat(guards), '');
  }

  function takeHurt(table, seat, damage, horror) {
    seat.damage += damage;
    seat.horror += horror;
    autoLog(table, seat.name + ': 피해 ' + damage + ' · 공포 ' + horror + '을(를) 받았어요.');
  }

  function effectKeyPower(table, seat, item) {
    const options = standingSeats(table)
      .filter((one) => one.at === seat.at)
      .flatMap((owner) =>
        owner.play
          .filter((key) => isKeyCard(key.code) && !key.power)
          .map((key) => ({
            text: owner.name + '의 「' + nameOf(key.code) + '」',
            tile: { card: key.code, owner: owner.id },
            effects: [{ op: 'keyPowerOn', uid: key.uid }],
          })),
      );
    askOne(table, seat, item, options, '이 장소의 조사자에게 힘을 실을 열쇠가 없어요.');
  }

  function effectKeyPowerOn(table, seat, item, effect) {
    const key = seatList(table)
      .flatMap((one) => one.play)
      .find((one) => one.uid === effect.uid);
    if (key) {
      key.power = 1;
      autoLog(table, '열쇠 「' + nameOf(key.code) + '」에 힘을 실었어요 — 변환할 때 불안정 면으로 뒤집는 대신 쓸 수 있어요.');
    }
  }

  /* ── 적이 판을 떠날 때 ── */
  /* 규칙서 「열쇠를 가진 것이 판을 떠나면 열쇠는 따로 둔다」. 쓰러뜨린 뒤의 강제가 쓰도록 무엇이 붙어 있었는지 적어 둔다(shedAttached · defeatEnemy 가 부른다). */
  function noteFallenHeld(table, enemy) {
    table.fallenHeld = { code: enemy.code, at: enemy.at, keys: foeKeysOf(enemy).map((entry) => entry.code), res: enemy.res || 0 };
  }

  function effectFallenKeys(table, seat, item) {
    const keys = ((table.fallenHeld || {}).keys || []).filter((code) => table.aside.includes(code));
    keys.forEach((code) =>
      askOne(
        table,
        seat,
        item,
        standingSeats(table).map((one) => ({
          text: one.name + ' — 「' + nameOf(code) + '」',
          tile: { who: one.id },
          effects: [{ op: 'keyToSeat', code, seat: one.id }],
        })),
        '열쇠를 받을 조사자가 없어요.',
      ),
    );
  }

  function effectKeyToSeat(table, seat, item, effect) {
    const owner = table.seats[effect.seat];
    if (owner && takeAside(table, effect.code)) {
      owner.play.push(playItem(table, effect.code));
      moveLog(table, owner.name + ': 열쇠 「' + nameOf(effect.code) + '」을(를) 가졌어요.', effect.code, { seat: owner });
    }
  }

  function effectFallenRes(table, seat, item) {
    const { res } = table.fallenHeld || {};
    const people = standingSeats(table);
    if (!res || !people.length) {
      return;
    }
    const even = { text: '고르게 나누기 (자원 ' + res + ')', manual: false, effects: [{ op: 'resShare', count: res }] };
    const each = people.map((one) => ({
      text: one.name + '에게 모두 (자원 ' + res + ')',
      tile: { who: one.id },
      effects: [{ op: 'resShare', count: res, seat: one.id }],
    }));
    askOne(table, seat, item, people.length > 1 ? [even].concat(each) : each, '');
  }

  function effectResShare(table, seat, item, effect) {
    const people = effect.seat ? [table.seats[effect.seat]] : standingSeats(table);
    people.forEach((one, index) => {
      const count = Math.floor(effect.count / people.length) + (index < effect.count % people.length ? 1 : 0);
      one.resources += count;
      autoLog(table, one.name + ': 자원 ' + count + '을(를) 받았어요.');
    });
  }

  /* 쏜: 내 열쇠 하나를 게임에서 빼고 새 주인을 기록지에. */
  function effectKeyGone(table, seat, item, effect) {
    const options = seat.play
      .filter((key) => isKeyCard(key.code))
      .map((key) => ({
        text: '「' + nameOf(key.code) + '」',
        tile: { card: key.code },
        effects: [{ op: 'keyRemove', uid: key.uid, to: effect.to }],
      }));
    askOne(table, seat, item, options, seat.name + '에게 넘길 열쇠가 없어요.');
  }

  function effectKeyRemove(table, seat, item, effect) {
    const key = seat.play.find((one) => one.uid === effect.uid);
    if (!key) {
      return;
    }
    seat.play = seat.play.filter((one) => one !== key);
    seat.removed = (seat.removed || []).concat(key.code);
    stepLogNote(table, { text: '「' + nameOf(key.code) + '」의 주인은 ' + effect.to });
  }

  /* 알리키: 공허로 두는 카드가 이미 공허에 있던 것이면 그 일. */
  function effectHollowTwin(table, seat, item, effect) {
    const code = seat.deck[0];
    const twin = Boolean(code) && !isWeakness(code) && (table.hollows || []).some((one) => one.code === code);
    effectDeckTopHollow(table, seat, item, {});
    if (twin) {
      autoLog(table, '「' + nameOf(code) + '」은(는) 이미 공허에 있던 카드예요.');
      runEffects(table, seat, item, effect.effects);
    }
  }

  /* 에제이 샤힌: 밑에 놓은 카드를 저마다 주인이 뽑는다. */
  function effectAttachedHome(table, seat, item) {
    const card = selfEntry(table, item);
    ((card && card.attached) || []).splice(0).forEach((entry) => {
      const owner = table.seats[entry.owner] || seat;
      owner.hand.push(entry.code);
      autoLog(table, owner.name + ': 「' + nameOf(card.code) + '」 밑에 있던 카드를 뽑았어요.');
    });
  }

  /* 뒤틀린 안티프리즘(불안정): 내 장소의 조우 카드 — 그 장소의 적 · 붙은 카드, 거기 선 조사자의 위협 영역. 파멸을 놓은 적은 사건 「적 파멸」이 알아본다. */
  function effectDoomHere(table, seat, item, effect) {
    const here = placeOf(table, seat.at);
    const isEncounter = (code) => (MKH.data.card(code) || {}).faction_code === 'mythos';
    const laid = here ? (here.attach || []).map((one, index) => attachedEntry(here, index)).filter((one) => isEncounter(one.code)) : [];
    const threats = standingSeats(table)
      .filter((one) => one.at === seat.at)
      .flatMap((one) => one.threat.filter((card) => isEncounter(card.code)));
    const mark = (card, tile) => ({
      text: '「' + nameOf(card.code) + '」에 파멸 ' + effect.count,
      tile,
      effects: [{ op: 'doomOnCard', uid: card.uid || '', at: seat.at, code: card.code, count: effect.count }],
    });
    const options = foesAt(table, seat.at)
      .map((enemy) => mark(enemy, { enemy: enemy.uid }))
      .concat(laid.concat(threats).map((card) => mark(card, { card: card.code })));
    askOne(table, seat, item, options, '이 장소에 조우 카드가 없어요.');
  }

  function effectDoomOnCard(table, seat, item, effect) {
    const place = placeOf(table, effect.at);
    const card = effect.uid
      ? table.enemies.concat(seatList(table).flatMap((one) => one.threat)).find((one) => one.uid === effect.uid)
      : ((place && place.attach) || []).find((one) => one.code === effect.code);
    if (card) {
      card.doom = (card.doom || 0) + effect.count;
      autoLog(table, '「' + nameOf(card.code) + '」에 파멸 ' + effect.count + '.');
    }
  }

  Object.assign(CARD_EFFECTS, {
    doomHere: effectDoomHere,
    doomOnCard: effectDoomOnCard,
    attachedHome: effectAttachedHome,
    foeShift: effectFoeShift,
    foesShift: effectFoesShift,
    foeShiftAt: (table, seat, item, effect) =>
      shiftAllOf(
        table,
        table.enemies.find((enemy) => enemy.uid === effect.uid),
        seat,
      ),
    keyShift: effectKeyShift,
    myShift: effectMyShift,
    keyShiftMine: effectKeyShiftMine,
    myUnsettle: (table, seat) => myKeys(seat, KEY_STABLE).forEach((key) => keyTurnOver(table, seat, key)),
    unsettle: effectUnsettle,
    unsettlePick: effectUnsettlePick,
    keyShield: effectKeyShield,
    hurtBoth: (table, seat, item, effect) => takeHurt(table, seat, effect.damage, effect.horror),
    keyPower: effectKeyPower,
    keyPowerOn: effectKeyPowerOn,
    keyPowerSpend: (table, seat, item) => {
      delete selfEntry(table, item).power;
      autoLog(table, seat.name + ': 열쇠에 실린 힘을 써서 안정 면 그대로 뒀어요.');
    },
    keyTurnOver: (table, seat, item) => keyTurnOver(table, seat, selfEntry(table, item)),
    fallenKeys: effectFallenKeys,
    keyToSeat: effectKeyToSeat,
    fallenRes: effectFallenRes,
    resShare: effectResShare,
    keyGone: effectKeyGone,
    keyRemove: effectKeyRemove,
    hollowTwin: effectHollowTwin,
  });
