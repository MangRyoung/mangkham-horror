  /* ── 조각 079988_acts.js — 여러 주요목적 덱(실타래 같은 운명) · 뒷면이 시키는 카드 옮기기 ── */
  /* 12-22 망령 「차례대로 전부」(실타래 같은 운명 04113 — 주요목적 덱 셋이 저마다 넘어간다): 전에는 더미 셋이라 넘겨도 뒷면 일이 돌지 않았다.
     주요목적 칸(table.act)에는 한 덱만 보이고 나머지는 table.acts = [{ name, deck }] 에서 기다린다 — 칸의 이름 단추로 바꿔 본다(swapAct).
     목표는 모든 덱을 차례로 본다(eachAct). 덱의 마지막 장을 넘기면 그 덱을 치우고 남은 덱을 칸에 올린다 — 남은 덱이 없으면 결말 R1. */
  function stepActTrack(table, step) {
    const codes = step.options[Math.floor(Math.random() * step.options.length)];
    const deck = { codes, at: 0, clues: 0 };
    table.aside = table.aside.filter((code) => !codes.includes(code));
    table.actDecks = (table.actDecks || 0) + 1;
    if (table.actName) {
      table.acts = (table.acts || []).concat({ name: step.name, deck });
    } else {
      table.act = deck;
      table.actName = step.name;
    }
    log(table, '주요목적 — 「' + step.name + '」 덱(' + codes.length + '장)을 놓았어요.');
  }

  function swapAct(table, name) {
    const next = (table.acts || []).find((one) => one.name === name);
    if (!next) {
      return;
    }
    table.acts = table.acts.map((one) => (one === next ? { name: table.actName, deck: table.act } : one));
    table.act = next.deck;
    table.actName = next.name;
  }

  function eachAct(table, look) {
    const shown = table.actName;
    look();
    (table.acts || [])
      .map((one) => one.name)
      .forEach((name) => {
        if ((table.acts || []).some((one) => one.name === name)) {
          swapAct(table, name);
          look();
        }
      });
    if (table.actName !== shown) {
      swapAct(table, shown);
    }
  }

  const actDeckCount = (table) => 1 + (table.acts || []).length;

  /* 이름 붙은 덱의 마지막 장을 넘겼을 때(07_cards advance). 남은 덱이 있으면 true — 칸을 비우지 않고 다음 덱을 올린다. */
  function finishActTrack(table, code) {
    if (!table.actName) {
      return;
    }
    /* 나란히 놓인 두 장(0766_twin)은 하나를 넘기면 끝 — 결말은 그 장의 뒷면이 정한다. */
    if (table.actBeside) {
      ['actName', 'acts', 'actBeside'].forEach((key) => delete table[key]);
      return;
    }
    const [next, ...rest] = table.acts || [];
    log(table, '주요목적 「' + table.actName + '」 덱을 마쳤어요(「' + nameOf(code) + '」).');
    if (next) {
      table.act = next.deck;
      table.actName = next.name;
      table.acts = rest;
      return;
    }
    table.resolution = '결말 R1';
    autoLog(table, '주요목적 덱을 모두 마쳐 결말 R1(으)로 가요. 안내서의 결말을 읽고 「시나리오 끝내기」로 정산해 주세요.');
  }

  /* 뒷면이 「이 카드를 ○○의 [방관자] 판과 바꾼다」인 적: 장소에 놓인 같은 이름의 자산을 게임에서 빼고 그 자리에 적을 세운다. */
  function swapBystander(table, code) {
    const same = (one) => (MKH.data.card(one.code || one) || {}).name === (MKH.data.card(code) || {}).name;
    const place = table.places.find((one) => (one.attach || []).some(same));
    if (!place) {
      return false;
    }
    place.attach.splice(place.attach.findIndex(same), 1);
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: false, at: place.uid, engaged: '' };
    table.enemies.push(enemy);
    engageIfAlone(table, enemy);
    autoLog(table, '「' + placeWord(place) + '」의 「' + nameOf(code) + '」이(가) 적으로 바뀌었어요 — 전의 카드는 게임에서 뺐어요.');
    return true;
  }

  /* 그 번호의 카드를 어디에 있든 꺼낸다(적에 붙은 것 · 장소에 놓인 것 · 따로 둔 카드 · 더미 · 조우 버린 더미 · 조우 덱 · 승점 더미). 있던 장소의 uid 를 돌려주고, 없으면 null. */
  function pullCard(table, codes) {
    const hit = (one) => codes.includes(one.code || one);
    const spots = table.enemies
      .map((enemy) => [enemy.attached, enemy.at])
      .concat(
        table.places.map((place) => [place.attach, place.uid]),
        [table.aside, ...(table.piles || []).map((pile) => pile.codes), table.enc.discard, table.enc.deck, table.victory].map((list) => [list, '']),
      );
    const found = spots.find(([list]) => (list || []).some(hit));
    if (!found) {
      return null;
    }
    const [list, at] = found;
    const taken = list.splice(list.findIndex(hit), 1)[0];
    return { code: taken.code || taken, at };
  }

  /* 12-23 두 면이 제 번호를 가진 카드(열쇠 · 동지회 일원 — 적 a / 자산 b): 다른 면으로 놓여 있으면 그것을 꺼내 적은 면으로 돌려준다. */
  function pullFace(table, code) {
    const base = code.replace(/[ab]$/, '');
    const found = pullCard(table, [code]) || pullCard(table, [base, base + 'a', base + 'b']);
    return found && { code, at: found.at };
  }

  /* 「○○에서 가장 가까운 조사자가 X 를 조종한다」: 거리가 같으면(자리를 모르면) 먼저 앉은 사람으로 하고 알린다. */
  function stepGiveNearest(table, step) {
    const taken = pullCard(table, step.codes);
    if (!taken) {
      log(table, '알림 — 「' + nameOf(step.codes[0]) + '」이(가) 판 · 따로 둔 카드에 없어요. 이미 조종하고 있으면 그대로 두세요.');
      return;
    }
    const spot = step.place ? boardPlaceOf(table, step.place) : placeOf(table, taken.at);
    const far = spot ? distancesFrom(table, [spot]) : new Map();
    const away = (seat) => (far.has(seat.at) ? far.get(seat.at) : 99);
    const pool = standingSeats(table);
    const best = Math.min(...pool.map(away));
    const near = pool.filter((seat) => away(seat) === best);
    if (!near.length) {
      table.aside.push(taken.code);
      return;
    }
    putInPlay(table, near[0], playItem(table, taken.code));
    const unsure = near.length > 1 ? ' — 같은 거리의 조사자가 여럿이면 카드 창 「옮기기」로 넘겨 주세요' : '';
    autoLog(table, near[0].name + '이(가) 「' + nameOf(taken.code) + '」을(를) 조종해요' + unsure + '.');
  }

  /* 「따로 둔 X 를 그 적에 붙인다」 — 같은 적이 여럿이면 모든 조사자에게서 가장 먼 적에. */
  function stepAttachFoe(table, step) {
    /* 출현 장소를 고르는 중인 적(방금 찾은 그 적)이 있으면 그 적에. */
    const waiting = table.enemies.filter((enemy) => step.foes.includes(enemy.code) && !enemy.at);
    const foes = waiting.length ? waiting : table.enemies.filter((enemy) => step.foes.includes(enemy.code));
    if (!foes.length) {
      log(table, '알림 — 「' + nameOf(step.foes[0]) + '」이(가) 판에 없어 「' + nameOf(step.codes[0]) + '」을(를) 붙이지 못했어요.');
      return;
    }
    const taken = pullCard(table, step.codes) || pullFace(table, step.codes[0]);
    if (!taken) {
      return;
    }
    const far = distancesFrom(table, spotsOfSeats(table));
    const away = (one) => far.get(one.at) || 0;
    const enemy = foes.reduce((best, one) => (away(one) > away(best) ? one : best));
    enemy.attached = (enemy.attached || []).concat(Object.assign({ code: taken.code, owner: '' }, takeAsideTokens(table, taken.code)));
    log(table, '「' + nameOf(taken.code) + '」을(를) 「' + nameOf(enemy.code) + '」에 붙였어요.');
  }

  /* 「○○에 있는 조사자마다 △△로 이동한다」 — 적은 두고 조사자만. */
  function stepSeatsFrom(table, step) {
    const goal = boardPlaceOf(table, step.places);
    const from = placesWith(table, step.from).map((place) => place.uid);
    const moved = goal ? standingSeats(table).filter((seat) => from.includes(seat.at)) : [];
    moved.forEach((seat) => moveSeat(table, seat, goal.uid, false));
    if (!goal) {
      log(table, '알림 — 조사자를 옮길 장소가 판에 없어요. 손으로 옮겨 주세요.');
    }
  }

  function stepBagPurge(table, step) {
    const held = [table.bag, table.drawn].map((list) => list.filter((token) => token === step.token).length);
    const sealed = seatList(table).flatMap((seat) =>
      seat.play.concat(seat.threat).flatMap((item) => (item.sealed || []).filter((token) => token === step.token)),
    );
    seatList(table).forEach((seat) =>
      seat.play
        .concat(seat.threat)
        .filter((item) => (item.sealed || []).includes(step.token))
        .forEach((item) => (item.sealed = item.sealed.filter((token) => token !== step.token))),
    );
    table.bag = table.bag.concat(sealed);
    const count = held[0] + held[1] + sealed.length;
    if (count) {
      campaignBagChange(table, step.token, -count);
    }
    log(table, '혼돈 주머니에서 ' + (MKH.text.ICONS[step.token] || step.token) + ' ' + count + '개를 모두 뺐어요 (캠페인이 끝날 때까지).');
  }

  /* 「다른 장소를 모두 게임에서 뺀다 — 거기 있는 적 · 자산도」(곤돌라). */
  function stepOnlyPlace(table, step) {
    const keep = placesWith(table, step.codes);
    if (!keep.length) {
      return;
    }
    const uids = keep.map((place) => place.uid);
    table.enemies = table.enemies.filter((enemy) => uids.includes(enemy.at));
    table.places = keep;
    log(table, '「' + nameOf(keep[0].code) + '」만 남기고 다른 장소와 거기 있던 적 · 카드를 게임에서 뺐어요.');
  }

  function stepVictoryToDeck(table, step) {
    const taken = table.victory.filter((code) => step.codes.includes(code));
    if (taken.length) {
      table.victory = table.victory.filter((code) => !step.codes.includes(code));
      table.enc.deck = shuffle(table.enc.deck.concat(taken));
      log(table, '승점 더미의 「' + nameOf(taken[0]) + '」을(를) 조우 덱에 섞었어요.');
    }
  }

  /* 「이 주요사건을 다시 a 면으로 되돌린다」: 같은 장이 또 넘어가면 뒷면 일을 다시 한다. */
  function stepFlipBack(table) {
    retreat(table, 'agenda');
    const deck = table.agenda;
    table.flipped = (table.flipped || []).filter((code) => code !== deck.codes[deck.at]);
    table.branchDone = (table.branchDone || []).filter((done) => !done.startsWith(deck.codes[deck.at] + ':'));
    deck.doom = 0;
  }

  function stepCluesToValue(table, step) {
    placesWith(table, step.codes)
      .filter((place) => place.revealed || !step.revealed)
      .forEach((place) => {
        const now = place.clues || 0;
        const value = clueCount(table, MKH.data.card(place.code) || {});
        const add = Math.min(Math.max(0, value - now), step.most ? step.most * Math.max(1, table.order.length) : value);
        place.clues = now + add;
        if (add) {
          autoLog(table, '「' + placeWord(place) + '」 단서 +' + add + ' (' + place.clues + ').');
        }
      });
  }

  function namedFoe(table, item, effect) {
    const enemy = table.enemies.find((one) => effect.codes.includes(one.code));
    if (!enemy) {
      log(table, '알림 — 「' + nameOf(effect.codes[0]) + '」이(가) 판에 없어요.');
    }
    return enemy;
  }

  function effectFoeStrike(table, seat, item, effect) {
    const enemy = namedFoe(table, item, effect);
    if (enemy) {
      const seats = effect.all ? standingSeats(table).filter((one) => one.at === enemy.at) : [seat];
      seats.forEach((one) => enemyHits(table, enemy, one));
    }
  }

  Object.assign(CARD_EFFECTS, {
    foeStrike: effectFoeStrike,
    namedExhaust: (table, seat, item, effect) => {
      const enemy = namedFoe(table, item, effect);
      if (enemy) {
        enemy.exhausted = true;
        log(table, '「' + nameOf(enemy.code) + '」을(를) 소진시켰어요.');
      }
    },
  });

  /* 뒷면 글의 「그 적이 받은 피해를 모두 치유」. */
  function stepFoeMend(table, step) {
    table.enemies.filter((enemy) => step.codes.includes(enemy.code)).forEach((enemy) => (enemy.damage = 0));
  }

  /* 바로 넘기기 — 그 장의 뒷면 일 없이(「2b 는 처리하지 않는다」). 파멸을 옮기라면 그대로 가져간다. */
  function stepThreadJump(table, step) {
    const deck = table[step.thread];
    /* 12-23 경계 너머: 따로 둔 장이면 그 덱의 끝에 넣고 바로 간다. */
    const set = step.codes.find((code) => !deck.codes.includes(code) && table.aside.includes(code));
    if (set && takeAside(table, set)) {
      deck.codes.push(set);
    }
    const at = deck.codes.findIndex((code) => step.codes.includes(code));
    if (at < 0) {
      log(
        table,
        '알림 — ' +
          threadWord(step.thread) +
          ' 덱에 「' +
          nameOf(step.codes[0]) +
          '」이(가) 없어요. 따로 둔 카드에서 「지금 장과 바꾸기」로 놓아 주세요.',
      );
      return;
    }
    const doom = deck.doom || 0;
    jumpThread(table, step.thread, at);
    if (step.keep) {
      deck.doom = doom;
    }
  }

  Object.assign(SETUP_STEPS, {
    actTrack: stepActTrack,
    giveNearest: stepGiveNearest,
    attachFoe: stepAttachFoe,
    foeMend: stepFoeMend,
    seatsFrom: stepSeatsFrom,
    bagPurge: stepBagPurge,
    onlyPlace: stepOnlyPlace,
    victoryToDeck: stepVictoryToDeck,
    flipBack: stepFlipBack,
    cluesToValue: stepCluesToValue,
    threadJump: stepThreadJump,
  });
  Object.assign(STEP_GUARD_CHECKS, { actDecks: (table, step) => step.actDecks.includes(actDeckCount(table)) });
