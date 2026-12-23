  /* ── 조각 079999_zzzzzzface2.js — 뒷면이 판을 새로 까는 일: 조사자 앞의 장소 · 새 판 · 여러 적(구문 js/auto 03_syntax_vtsface2 · 01_effects_world_zzzzface2) ── */
  /* 12-23 09:35 망령 「뒷면과 토큰 몇 장 … 마저 하다」: 끝없는 순환 ~ 땅끝의 뒷면. */

  /* ── 조사자 앞의 장소(place.ownSeat) — 마녀의 시간 · 죽음의 문턱에서 ── */
  /* 자기 줄의 오른쪽 빈 칸, 아직 자기 줄이 없으면 판 맨 아래에 새 줄. */
  function ownCell(table, seat) {
    const mine = table.places.filter((place) => place.ownSeat === seat.id);
    if (mine.length) {
      return [mine[0].row, Math.max(...mine.map((place) => place.col)) + 1];
    }
    return [table.places.length ? Math.max(...table.places.map((place) => place.row)) + 1 : 0, 0];
  }

  function ownStock(table, from) {
    if (from.startsWith('더미:')) {
      return pileOf(table, from.slice(3));
    }
    const wanted = from.split('|');
    const stock = shuffle(table.aside.filter((code) => wanted.includes(code)));
    stock.forEach((code) => takeAside(table, code));
    return stock;
  }

  /* 한 조사자 앞에 새 장소 하나. 같은 사람 앞의 장소끼리는 서로 이어진다(「당신 앞쪽의 장소들은 서로 연결되어 있다」). */
  function ownPlace(table, seat, code, marks) {
    const place = newPlace(table, code, ...ownCell(table, seat));
    const mine = table.places.filter((other) => other.ownSeat === seat.id);
    Object.assign(place, { ownSeat: seat.id, linked: mine.map((other) => other.uid) }, marks ? { marks } : {});
    mine.forEach((other) => (other.linked = (other.linked || []).concat(place.uid)));
    table.places.push(place);
    return place;
  }

  function stepOwnPlaces(table, step) {
    const seats = standingSeats(table);
    const stock = ownStock(table, step.from);
    const fresh = [];
    for (let turn = 0; turn < (step.count || seats.length) && stock.length && seats.length; turn += 1) {
      fresh.push(ownPlace(table, seats[turn % seats.length], stock.shift(), step.marks));
    }
    if (!step.from.startsWith('더미:')) {
      table.aside.push(...stock);
    }
    table.frontOpen = false;
    table.frontHold = step.hold;
    autoLog(table, '조사자마다 무작위 장소를 앞에 놓고 거기로 갔어요 — 다른 조사자 앞의 장소에는 들어갈 수 없어요.');
    seats.forEach((seat) => {
      const [goal] = shuffle(fresh.filter((place) => place.ownSeat === seat.id));
      if (goal) {
        moveSeat(table, seat, goal.uid, false);
      }
    });
  }

  /* 앞의 장소 때문에 못 가면 그 까닭, 갈 수 있으면 빈 글. */
  function frontBar(table, seat, from, to) {
    const stuck = stuckWhy(table, seat, from);
    if (stuck) {
      return stuck;
    }
    if (table.frontHold && from.ownSeat === seat.id) {
      return '자기 앞의 장소를 아직 떠날 수 없어요.';
    }
    return to.ownSeat && to.ownSeat !== seat.id && !table.frontOpen ? '다른 조사자 앞의 장소에는 들어갈 수 없어요.' : '';
  }

  function stepOpenOwn(table) {
    table.frontOpen = true;
    autoLog(table, '이제부터 다른 조사자 앞의 장소에도 들어갈 수 있어요.');
  }

  function stepMergeOwn(table) {
    table.places.forEach((place) => delete place.ownSeat);
    table.frontHold = false;
    autoLog(table, '조사자 앞의 장소를 판 가운데로 돌려 놓았어요 — 이제 떠날 수 있어요.');
  }

  /* ── 따로 둔 적 ── */
  function stepHandOutFoes(table, step) {
    const seats = standingSeats(table).slice(step.others ? 1 : 0);
    const left = [...new Set(table.aside.filter((code) => isFoeCard(code) && hasTraitCode(code, step.trait) && !step.except.includes(code)))];
    const seat = seats[(step.turn || 0) % (seats.length || 1)];
    if (!seat || !left.length || (step.others && (step.turn || 0) >= seats.length)) {
      return;
    }
    const next = Object.assign({}, step, { turn: (step.turn || 0) + 1 });
    const options = left.map((code) => ({ text: nameOf(code), tile: { card: code }, effects: [{ op: 'dealFoe', code, next }] }));
    askOne(table, seat, { code: table.stepFrom || table.ref }, options, '');
  }

  function effectDealFoe(table, seat, item, effect) {
    if (takeAside(table, effect.code) && effect.next.draw) {
      drawThisFor(table, seat, effect.code);
    } else {
      outFoe(table, effect.code, placeOf(table, seat.at), null);
    }
    stepHandOutFoes(table, effect.next);
  }

  function stepOwnFoes(table, step) {
    const seats = standingSeats(table);
    seats.forEach((seat, index) => {
      const code = seats.length === 4 && !index ? step.lead : step.code;
      takeAside(table, code);
      outFoe(table, code, placeOf(table, seat.at), null);
    });
  }

  /* drawer 는 카드 글이 「그 조사자와 교전한 채」일 때만(아니면 null — 여럿이면 고른다). */
  function outFoe(table, code, place, drawer) {
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: false, at: place ? place.uid : '', engaged: '' };
    table.enemies.push(enemy);
    autoLog(table, '「' + nameOf(code) + '」이(가) ' + (place ? '「' + placeWord(place) + '」에 ' : '') + '출현했어요.');
    if (place) {
      engageIfAlone(table, enemy, drawer);
    }
    return enemy;
  }

  function stepAgendaDoomTo(table, step) {
    const enemy = table.enemies.find((one) => step.codes.includes(one.code));
    if (enemy && table.agenda.doom) {
      enemy.doom = (enemy.doom || 0) + table.agenda.doom;
      autoLog(table, '주요사건의 파멸 ' + table.agenda.doom + '개를 「' + nameOf(enemy.code) + '」에게 옮겼어요.');
      table.agenda.doom = 0;
    }
  }

  /* 그 카드가 있는 장소: 장소 · 적에 붙은 카드 · 조사자가 가진 카드. */
  function spotWith(table, codes) {
    const hit = (one) => codes.includes(one.code || one);
    const laid = table.places.find((place) => (place.attach || []).some(hit));
    const foe = table.enemies.find((enemy) => (enemy.attached || []).some(hit));
    const holder = seatList(table).find((seat) => seat.play.concat(seat.threat).some(hit));
    return laid || placeOf(table, (foe || holder || {}).at) || null;
  }

  function stepSpawnBeside(table, step) {
    const place = spotWith(table, step.beside);
    SETUP_STEPS.asideSpawn(table, { codes: [step.code], places: place ? [place.code] : [step.other], damage: 0 });
  }

  /* ── 판을 새로 깔기 ── */
  function clearedPlace(table, place, step) {
    const away = table.enemies.filter((enemy) => enemy.at === place.uid);
    const [kept, thrown] = [away.filter((enemy) => step.foes.includes(enemy.code)), away.filter((enemy) => !step.foes.includes(enemy.code))];
    thrown.forEach((enemy) => liftFoe(table, enemy));
    throwFoes(table, thrown);
    const victory = hasVictory(table, place.code) && !place.clues;
    liftPlace(table, place);
    kept.forEach((enemy) => Object.assign(enemy, { at: '' }));
    if (victory) {
      table.victory.push(place.code);
    }
  }

  function stepFreshBoard(table, step) {
    const gone = table.places.filter((place) => !step.except.includes(place.code));
    gone.forEach((place) => clearedPlace(table, place, step));
    /* 빈 판이면 다음에 놓는 칸이 처음 칸 기준 그대로가 되게 밀린 만큼을 지운다. */
    if (!table.places.length) {
      delete table.shift;
    }
    autoLog(table, '장소 ' + gone.length + '곳을 치웠어요(조사자는 쓰러지지 않아요).');
  }

  /* 이름조차 붙지 않은 것: 「최후의 신기루」는 지금 주요목적이자 지금 주요사건. */
  function stepBothDecks(table, step) {
    takeAside(table, step.code);
    table.act = { codes: [step.code], at: 0, clues: 0 };
    table.agenda = { codes: [step.code], at: 0, doom: step.keep ? table.agenda.doom || 0 : 0 };
    autoLog(table, '「' + nameOf(step.code) + '」이(가) 주요목적이자 주요사건이 됐어요.');
  }

  function stepGatherAll(table, step) {
    const goal = boardPlaceOf(table, step.places);
    if (!goal) {
      log(table, '알림 — 모일 장소가 판에 없어요. 장소 창의 「모든 조사자를 여기로 옮기기」로 해 주세요.');
      return;
    }
    table.enemies.filter((enemy) => step.foes.includes(enemy.code)).forEach((enemy) => (enemy.at = goal.uid));
    moveTogether(table, standingSeats(table), goal.uid);
  }

  function asideFoes(table, foes) {
    foes.forEach((enemy) => {
      liftFoe(table, enemy);
      table.aside.push(enemy.code);
    });
    if (foes.length) {
      autoLog(table, '「' + nameOf(foes[0].code) + '」 ' + foes.length + '장을 따로 뒀어요.');
    }
  }

  function stepKeepFoes(table, step) {
    asideFoes(table, table.enemies.filter((enemy) => step.codes.includes(enemy.code)).slice(step.count));
  }

  function stepAsideFoesBy(table, step) {
    const fallen = step.gone.filter((code) => !table.places.some((place) => place.code === code)).length;
    asideFoes(table, table.enemies.filter((enemy) => step.codes.includes(enemy.code)).slice(0, fallen * step.count));
  }

  function stepAsideDeck(table, step) {
    const fits = (code) => DECK_TYPES.includes((MKH.data.card(code) || {}).type_code) && !step.except.includes(code);
    const taken = table.aside.filter(fits);
    table.aside = table.aside.filter((code) => !fits(code));
    table.enc.deck = shuffle(table.enc.deck.concat(taken));
    autoLog(table, '따로 둔 조우 카드 ' + taken.length + '장을 섞어 조우 덱을 만들었어요.');
  }

  function stepSwapFoes(table, step) {
    table.enemies
      .filter((enemy) => enemy.code === step.from)
      .forEach((enemy) => {
        takeAside(table, step.to);
        enemy.code = step.to;
        autoLog(table, '「' + nameOf(step.from) + '」 → 「' + nameOf(step.to) + '」(토큰은 그대로).');
      });
  }

  /* ── 진실과 거짓 ── 승점 더미의 니알라토텝을 한 적으로. 합친 나머지 카드는 enemy.merged 에 두고, 쓰러지면 같이 승점 더미로. */
  function stepMergeFoes(table, step) {
    const goal = boardPlaceOf(table, step.places);
    const codes = table.victory.filter((code) => step.codes.includes(code));
    if (!codes.length || !goal) {
      log(table, '알림 — 합칠 적이 승점 더미에 없어요.');
      return;
    }
    table.victory = table.victory.filter((code) => !step.codes.includes(code));
    const cards = codes.map((code) => MKH.data.card(code) || {});
    const worth = (card, key) => Number(card['enemy_' + key] ?? card[key]) || 0;
    const top = (key) => Math.max(...cards.map((card) => worth(card, key))) - worth(cards[0], key);
    const more = (key) => cards.slice(1).reduce((sum, card) => sum + worth(card, key), 0);
    const enemy = outFoe(table, codes[0], goal, null);
    enemy.merged = codes.slice(1);
    const scale = cards.slice(1).reduce((sum, card) => sum + (card.health || 0) * (card.health_per_investigator ? table.order.length : 1), 0);
    enemy.mods = { fight: top('fight'), evade: top('evade'), health: scale, damage: more('damage'), horror: more('horror') };
    table.moreWords = Object.assign({}, table.moreWords, { [codes[0]]: enemy.merged });
    autoLog(table, '승점 더미의 ' + codes.length + '장이 한 적으로 합쳐졌어요 — 전투 · 회피는 가장 높은 값, 체력 · 피해 · 공포는 합, 키워드는 모두.');
  }

  /* 합쳐진 적의 다른 카드에 있는 키워드(enemyKeyword · foeStrikes 가 묻는다). */
  const mergedWord = (table, code, word) => ((table.moreWords || {})[code] || []).some((other) => MKH.auto.hasKeyword(other, word));

  function shedMerged(table, enemy) {
    (enemy.merged || []).forEach((code) => table.victory.push(code));
  }

  /* ── 조사자가 하는 일 ── */
  function effectResignThere(table) {
    const place = placeOf(table, table.target) || placeOf(table, (table.event || {}).place);
    if (place) {
      moveTogether(
        table,
        standingSeats(table).filter((seat) => seat.at !== place.uid),
        place.uid,
      );
    }
    stepAllResign(table);
  }

  function effectTekeliAll(table, seat) {
    const taken = shuffle(seat.deck.filter(isTekeli));
    taken.forEach((code) => {
      seat.deck.splice(seat.deck.indexOf(code), 1);
      tekeliReveal(table, seat, code, { toDeck: true });
    });
    log(table, seat.name + ': 덱의 테켈리리 ' + taken.length + '장을 차례로 처리했어요.');
  }

  function effectHandGamble(table, seat, item, effect) {
    seat.hand
      .filter((code) => effect.codes.includes(code))
      .forEach((code) =>
        pushDecide(
          table,
          seat,
          { code },
          {
            options: [
              { text: '한 번 공격 — 조우 덱에 섞기', effects: [{ op: 'handStrike', codes: [code] }] },
              { text: '세 번 공격 — 손에 되돌리기', effects: [{ op: 'handThrice', code }] },
            ],
            left: 1,
          },
        ),
      );
  }

  function effectHandThrice(table, seat, item, effect) {
    [1, 2, 3].forEach(() => enemyHits(table, { uid: '', code: effect.code, damage: 0, at: seat.at, engaged: seat.id }, seat));
  }

  /* 죽음의 문턱에서 「시나리오 참조 카드 밑의 이야기 카드를 섞어 다 나눠 줄 때까지 한 장씩, 차례대로 처리」. */
  function stepDealStories(table, step) {
    const seats = standingSeats(table);
    shuffle(step.codes.slice()).forEach((code, turn) => {
      const seat = seats[turn % seats.length];
      takeAside(table, code);
      log(table, seat.name + ': 이야기 카드 「' + nameOf(code) + '」을(를) 받았어요.');
      storyResolve(table, { story: code, front: code, seat: seat.id });
    });
  }

  PLACE_PICKS['대피소 높은'] = (table, seat, pool) => topPlaces(pool, shelterOf);

  Object.assign(SETUP_STEPS, {
    ownPlaces: stepOwnPlaces,
    openOwn: stepOpenOwn,
    mergeOwn: stepMergeOwn,
    handOutFoes: stepHandOutFoes,
    agendaDoomTo: stepAgendaDoomTo,
    spawnBeside: stepSpawnBeside,
    freshBoard: stepFreshBoard,
    gatherAll: stepGatherAll,
    keepFoes: stepKeepFoes,
    asideFoesBy: stepAsideFoesBy,
    asideDeck: stepAsideDeck,
    swapFoes: stepSwapFoes,
    mergeFoes: stepMergeFoes,
    dealStories: stepDealStories,
    ownFoes: stepOwnFoes,
    bothDecks: stepBothDecks,
  });
  Object.assign(SEAT_SWITCHES, { activeSeat: effectExplorerSeat });
  Object.assign(CARD_EFFECTS, {
    activeSeat: () => undefined,
    dealFoe: effectDealFoe,
    resignThere: effectResignThere,
    tekeliAll: effectTekeliAll,
    handGamble: effectHandGamble,
    handThrice: effectHandThrice,
  });
