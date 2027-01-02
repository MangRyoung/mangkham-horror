  /* ── 조각 078_parley.js — 협상 · [행동] 판정 단추가 「이 카드」에 하는 일 ── */
  /* 12-19 망령 「교섭 카드부터 … 다 제작해」(협상 · [행동] 판정 단추 약 150장 — 리타 챈틀러 · 허먼 콜린스 · 피터 워렌 · 빅토리아 데버루 …):
     단추를 단 카드 자신에게 하는 일. 카드는 판의 적 · 장소에 놓인 이야기 자산 · 조사자 영역의 카드 · 판의 장소 가운데 어디에나 있을 수 있어서
     자리를 한 벌로 찾는다(selfSpot). 판정을 연 단추의 「성공하면 · 실패하면」은 누른 카드의 uid · 장소를 적어 두었다가 판정을 끝낼 때 쓴다(laterEntry). */
  function selfSpot(table, item) {
    const enemy = item.uid && table.enemies.find((one) => one.uid === item.uid);
    if (enemy) {
      return { kind: 'enemy', card: enemy };
    }
    const place = item.place && placeOf(table, item.place);
    const index = place ? (place.attach || []).findIndex((one) => (one.code || one) === item.code) : -1;
    if (index >= 0) {
      return { kind: 'attached', place, index, card: attachedEntry(place, index) };
    }
    /* 12-19 강제(라운드 · 단계 끝)의 장소 자신은 { code, place } 로 온다. */
    const board = (item.uid && table.places.find((one) => one.uid === item.uid)) || (place && place.code === item.code ? place : null);
    if (board) {
      return { kind: 'place', card: board };
    }
    const host = item.host && table.enemies.concat(seatList(table).flatMap((seat) => seat.play)).find((one) => one.uid === item.host);
    const on = host ? (host.attached || []).findIndex((one) => one.code === item.code) : -1;
    if (on >= 0) {
      return { kind: 'host', host, index: on, card: host.attached[on] };
    }
    /* 12-22 고귀한 유산(셋을 다 이루면 승점 더미로): 주요사건 옆의 카드 · 주요사건/목적에 붙은 카드도 「이 카드」다. */
    const side = item.uid && (table.agendaSide || []).find((one) => one.uid === item.uid);
    if (side) {
      return { kind: 'side', card: side };
    }
    const hung = item.uid && threadAttached(table, item.uid);
    if (hung) {
      return { kind: 'thread', deckName: hung.deckName, card: hung.item };
    }
    const owner = seatList(table).find((seat) => zoneItem(seat, 'play', item.uid) || zoneItem(seat, 'threat', item.uid));
    return owner ? { kind: 'seat', seat: owner, card: zoneItem(owner, 'play', item.uid) || zoneItem(owner, 'threat', item.uid) } : null;
  }

  /* 장소에 붙은 카드는 번호(문자열)로만 놓인 것도 있다 — 토큰을 얹을 때 { code } 로 바꿔 둔다. */
  function attachedEntry(place, index) {
    if (typeof place.attach[index] === 'string') {
      place.attach[index] = { code: place.attach[index] };
    }
    return place.attach[index];
  }

  function lostSelf(table, item) {
    log(table, '알림 — 「' + nameOf(item.code) + '」이(가) 판에 없어요. 카드 글대로 손으로 해 주세요.');
  }

  /* 이 카드 → 승점 더미 · 게임 밖 · 따로 둔 곳(「이 카드 승점 더미로」 · 「…게임에서 빼기」 · 「…따로 두기」). */
  const SELF_DEST_WORDS = { victory: '승점 더미에 놓았어요', gone: '게임에서 뺐어요', aside: '따로 두었어요' };

  function effectSelfTo(table, seat, item, effect) {
    const spot = selfSpot(table, item) || shownSpot(table, item) || playedSpot(seat, item);
    if (!spot) {
      lostSelf(table, item);
      return;
    }
    LEAVE_SELF[spot.kind](table, spot);
    if (effect.dest === 'victory' && !table.victory.includes(item.code)) {
      table.victory.push(item.code);
    } else if (effect.dest === 'aside') {
      table.aside.push(item.code);
    }
    moveLog(table, (seat ? seat.name + ': ' : '') + '「' + nameOf(item.code) + '」을(를) ' + SELF_DEST_WORDS[effect.dest] + '.', item.code, { seat });
  }

  /* 자리에서 카드를 걷는다(어디로 가는지는 부른 쪽이). */
  const LEAVE_SELF = {
    enemy: (table, spot) => {
      rememberSpot(table, spot.card);
      freeSeals(table, spot.card);
      shedAttached(table, spot.card);
      shedSwarm(table, spot.card);
      table.enemies = table.enemies.filter((one) => one !== spot.card);
    },
    attached: (table, spot) => spot.place.attach.splice(spot.index, 1),
    host: (table, spot) => spot.host.attached.splice(spot.index, 1),
    place: (table, spot) => {
      table.places = table.places.filter((one) => one !== spot.card);
      seatList(table)
        .filter((seat) => seat.at === spot.card.uid)
        .forEach((seat) => (seat.at = ''));
      table.enemies.filter((enemy) => enemy.at === spot.card.uid).forEach((enemy) => (enemy.at = ''));
    },
    seat: (table, spot) => leaveZones(table, spot.seat, spot.card),
    side: (table, spot) => (table.agendaSide = table.agendaSide.filter((one) => one !== spot.card)),
    thread: (table, spot) => (table[spot.deckName].attached = table[spot.deckName].attached.filter((one) => one !== spot.card)),
    played: (table, spot) => spot.seat.discard.splice(spot.index, 1),
    held: (table, spot) => spot.seat.hand.splice(spot.index, 1),
    shown: (table, spot) => (table.enc.shown = shownList(table).filter((one, at) => at !== spot.index)),
  };

  /* 12-19 고통 수확(「승점 더미에 놓는다」 폭로): 방금 공개한 조우 카드 줄의 이 카드. */
  function shownSpot(table, item) {
    const shown = item.shown !== undefined ? shownList(table)[item.shown] : null;
    return shown && shown.code === item.code ? { kind: 'shown', index: item.shown, card: shown } : null;
  }

  /* 장소에 놓인 이 카드(이야기 자산)를 누른 조사자의 플레이 영역으로 — 「리타 챈틀러를 조종한다」. */
  function effectSelfControl(table, seat, item) {
    const spot = selfSpot(table, item);
    if (spot && spot.kind === 'attached') {
      takeAttached(table, seat, spot.place, spot.index);
    } else if (spot && spot.kind === 'seat' && spot.seat !== seat) {
      removeFromZones(spot.seat, spot.card);
      seat.play.push(spot.card);
      moveLog(table, seat.name + ': 「' + nameOf(item.code) + '」을(를) 조종해요.', item.code, { seat });
    } else if (!spot) {
      lostSelf(table, item);
    }
  }

  /* 장소 카드의 협상(거실 「리타 챈틀러를 조종한다」): 그 카드를 판의 장소 · 따로 둔 곳에서 찾아 플레이 영역으로. */
  function effectControlCard(table, seat, item, effect) {
    const holder = table.places.find((place) => (place.attach || []).some((one) => effect.codes.includes(one.code || one)));
    if (holder) {
      takeAttached(
        table,
        seat,
        holder,
        holder.attach.findIndex((one) => effect.codes.includes(one.code || one)),
      );
      return;
    }
    const aside = table.aside.findIndex((code) => effect.codes.includes(code));
    if (aside >= 0) {
      putInPlay(table, seat, playItem(table, table.aside.splice(aside, 1)[0]));
      moveLog(table, seat.name + ': 따로 둔 「' + nameOf(effect.codes[0]) + '」을(를) 조종해요.', effect.codes[0], { seat });
      return;
    }
    log(table, '알림 — 「' + nameOf(effect.codes[0]) + '」이(가) 장소나 따로 둔 곳에 없어요. 옮기기로 가져와 주세요.');
  }

  function selfEnemy(table, item) {
    const spot = selfSpot(table, item);
    if (spot && ['enemy', 'host'].includes(spot.kind)) {
      return spot.kind === 'enemy' ? spot.card : spot.host;
    }
    lostSelf(table, item);
    return null;
  }

  /* 「이 적 소진」 · 「이 적 회피」(소진 + 교전 풀기). */
  /* 강제(라운드 · 단계 끝)에서 부르면 조사자가 없을 수 있다 — 기록 앞머리만 뺀다. */
  function whoOf(seat) {
    return seat ? seat.name + ': ' : '';
  }

  function effectSelfExhaust(table, seat, item, effect) {
    const enemy = selfEnemy(table, item);
    if (enemy) {
      enemy.exhausted = !effect.ready;
      if (effect.evade) {
        enemy.engaged = '';
      }
      const done = effect.ready ? '준비시켰어요.' : effect.evade ? '회피했어요.' : '소진시켰어요.';
      log(table, whoOf(seat) + '「' + nameOf(enemy.code) + '」을(를) ' + done);
    }
  }

  function effectSelfHit(table, seat, item, effect) {
    const enemy = selfEnemy(table, item);
    if (enemy && enemyImmune(table, enemy)) {
      log(table, '알림 — 「' + nameOf(enemy.code) + '」은(는) 피해를 받지 않아요.');
    } else if (enemy && effect.count < 0) {
      enemy.damage = Math.max(0, enemy.damage + effect.count);
      log(table, '「' + nameOf(enemy.code) + '」의 피해 ' + -effect.count + '을(를) 치유했어요.');
    } else if (enemy) {
      enemy.damage += effect.count;
      log(table, whoOf(seat) + '「' + nameOf(enemy.code) + '」에게 피해 ' + effect.count + '.');
      defeatIfDead(table, enemy);
    }
  }

  /* 이 카드 위의 단서 · 자원 · 파멸(토큰 은행에서 놓기 · 덜기 · 「모두 제거」 · 「차이만큼」 — 성공한 차이, laterEffects 가 item.margin 에). 장소면 장소의 단서 · 파멸. */
  const SELF_TOKEN_WORDS = { clues: '단서', res: '자원', doom: '파멸', tokens: '토큰', damage: '피해' };

  function effectSelfToken(table, seat, item, effect) {
    const spot = tokenSpot(table, item);
    if (!spot) {
      lostSelf(table, item);
      return;
    }
    /* 12-24: 장소 위의 자원은 판에 보이는 「표시 토큰」(place.marks) 한 벌 — 전에는 안 보이는 칸(res)에 따로 세어 선적 부두 · 04181 이 어긋났다. */
    const key = spot.kind === 'place' && effect.kind === 'res' ? 'marks' : effect.kind;
    const before = spot.card[key] || 0;
    const each = effect.per ? Math.max(1, table.order.length) : 1;
    const by = effect.by === 'margin' ? item.margin || 0 : effect.by === null ? null : effect.by * each;
    /* 01-02: 「사용: …」 카드의 제물 · 생장은 토큰 칸(tokens)에 있다 — 「자원 모두 제거」가 그것을 못 지워 되풀이해 쓸 수 있었다(토트의 피 · 생장 카드 넷). */
    if (by === null && effect.kind === 'res' && spot.card.tokens > 0) {
      log(table, whoOf(seat) + '「' + nameOf(item.code) + '」의 토큰 ' + spot.card.tokens + '개를 모두 치웠어요.');
      spot.card.tokens = 0;
      return;
    }
    spot.card[key] = by === null ? 0 : Math.max(0, before + by);
    log(table, whoOf(seat) + '「' + nameOf(item.code) + '」의 ' + SELF_TOKEN_WORDS[effect.kind] + ' ' + before + ' → ' + spot.card[key] + '.');
  }

  /* 12-21 「Exhaust X and deal 1 damage to it」 · 「Heal 1 horror from X」: 이 자산이 받은 피해 · 공포를 올리고 내린다(피해 나누기와 같은 칸 — 한도에 닿으면 버리라고 알린다). */
  function effectSelfHurt(table, seat, item, effect) {
    const spot = selfSpot(table, item);
    if (!spot) {
      lostSelf(table, item);
      return;
    }
    const before = spot.card[effect.take] || 0;
    spot.card[effect.take] = Math.max(0, before + effect.by);
    log(table, whoOf(seat) + '「' + nameOf(item.code) + '」의 ' + TAKE_WORDS[effect.take] + ' ' + before + ' → ' + spot.card[effect.take] + '.');
    if (effect.by > 0 && soakFull(spot.card)) {
      tellFull(table, spot.card, effect.take);
    }
  }

  /* 이 카드 위의 단서를 내 단서로(「Take control of 1 of the clues on …」). */
  function effectSelfClueTake(table, seat, item, effect) {
    const spot = tokenSpot(table, item);
    const count = spot ? Math.min(effect.count, spot.card.clues || 0) : 0;
    if (!count) {
      log(table, '알림 — 「' + nameOf(item.code) + '」 위에 가져올 단서가 없어요.');
      return;
    }
    spot.card.clues -= count;
    seat.clues += count;
    log(table, seat.name + ': 「' + nameOf(item.code) + '」의 단서 ' + count + '을(를) 가져왔어요.');
  }

  /* 내 단서를 이 카드 위에(「Place 1 of your clues on …」). */
  function effectSelfClueGive(table, seat, item, effect) {
    const spot = tokenSpot(table, item);
    const count = spot ? Math.min(effect.count, seat.clues) : 0;
    if (!count) {
      log(table, '알림 — ' + seat.name + '에게 놓을 단서가 없어요.');
      return;
    }
    seat.clues -= count;
    spot.card.clues = (spot.card.clues || 0) + count;
    log(table, seat.name + ': 단서 ' + count + '을(를) 「' + nameOf(item.code) + '」 위에 놓았어요.');
  }

  /* 「Then, if there are N [per_investigator] resources on him, add him to the victory display」 · 「if there are no clues on her, …」. */
  const SELF_THEN = {
    '승점 더미로': (table, seat, item) => effectSelfTo(table, seat, item, { dest: 'victory' }),
    '게임에서 빼기': (table, seat, item) => effectSelfTo(table, seat, item, { dest: 'gone' }),
    '따로 두기': (table, seat, item) => effectSelfTo(table, seat, item, { dest: 'aside' }),
    조종: effectSelfControl,
    버리기: effectDiscardSelf,
  };

  function effectSelfIf(table, seat, item, effect) {
    const spot = tokenSpot(table, item);
    if (!spot) {
      return;
    }
    const have = spot.card[effect.kind] || 0;
    const need = effect.at * (effect.per ? Math.max(1, table.order.length) : 1);
    if (effect.none ? have === 0 : have >= need) {
      SELF_THEN[effect.then](table, seat, item);
    }
  }

  /* 판정에 실패하면 하는 일을 걸어 둔다(endTest → laterEffects). */
  function effectFailDo(table, seat, item, effect) {
    if (table.test) {
      table.test.failDo = (table.test.failDo || []).concat(laterEntry(table, seat, item, effect));
    }
  }

  /* 「단서 -1인원」: 조사자 수만큼 단서를 낸다(모자라면 있는 만큼 — 단추의 「필요 단서 n인원」이 먼저 막는다). */
  function effectCluesPer(table, seat, item, effect) {
    const count = effect.count * Math.max(1, table.order.length);
    seat.clues = Math.max(0, seat.clues - count);
  }

