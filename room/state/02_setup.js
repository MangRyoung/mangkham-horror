  /* ── 조각 02_setup.js — 시나리오 세팅 구문 · 더미 · 진행 중 동작 ── */
  /* ── 시나리오 세팅 구문(구문 DB 의 「세팅: …」 · 「시작 적: …」 · 「알림: …」 줄)을 적힌 차례대로 실행한다 ──
     12-09 망령 「시나리오 자동화도 기본 DB 에서 작업해」: TTS 도우미 스크립트가 하던 준비를 시나리오마다 코드로 짜지 않고, 아래 동작 몇 가지의 조합으로 DB 에 적는다. */
  function takeAside(table, code) {
    const index = table.aside.indexOf(code);
    if (index >= 0) {
      table.aside.splice(index, 1);
    }
    return index >= 0;
  }

  function takeFromDeck(table, code) {
    const index = table.enc.deck.indexOf(code);
    if (index >= 0) {
      table.enc.deck.splice(index, 1);
    }
    return index >= 0;
  }

  /* 어디에 있든 꺼낸다: 따로 둔 카드 → 조우 덱 → 주요목적 · 주요사건 줄. */
  function takeAnywhere(table, code) {
    return takeAside(table, code) || takeFromDeck(table, code) || THREADS.some((thread) => takeFromThread(table, thread, code));
  }

  function takeFromThread(table, thread, code) {
    const index = table[thread].codes.indexOf(code);
    if (index >= 0) {
      table[thread].codes.splice(index, 1);
    }
    return index >= 0;
  }

  /* 더미 어딘가에 든 그 카드 한 장을 꺼낸다(판에 놓을 장소가 아직 더미에 남아 있을 때 겹쳐 생기지 않게). */
  function takeFromPiles(table, code) {
    const pile = (table.piles || []).find((item) => item.codes.includes(code));
    if (pile) {
      pile.codes.splice(pile.codes.indexOf(code), 1);
    }
    return Boolean(pile);
  }

  function placesWith(table, codes) {
    const fits = table.places.filter((place) => codes.includes(place.code));
    const live = fits.filter((place) => place.uid === table.revealing);
    return live.concat(fits.filter((place) => !live.includes(place)));
  }

  /* 장소 놓기: 적힌 것 중 하나를 무작위로 그 칸에 놓는다(이미 판에 있으면 칸만 옮긴다). 「나머지 빼기」면 안 고른 것을 게임에서 뺀다. */
  /* 뒷면(b)을 놓을 때 따로 둔 카드 · 더미에는 앞면 번호(a)로 있다 — 같은 카드이니 그것을 꺼낸다(헴록 베일 골짜기의 밤 면). */
  function takeTwinFace(table, code) {
    const front = /\d{5}b$/.test(code) && code.slice(0, -1);
    return Boolean(front) && [front + 'a', front].some((one) => takeAside(table, one) || takeFromPiles(table, one));
  }

  function stepPlace(table, step) {
    const chosen = shuffle(step.codes.slice())[0];
    const present = placesWith(table, step.codes)[0];
    (step.dropRest ? step.codes : [chosen]).forEach((code) => takeAside(table, code) || takeFromPiles(table, code) || takeTwinFace(table, code));
    if (step.dropRest) {
      table.places = table.places.filter((place) => place === present || !step.codes.includes(place.code));
    }
    if (present) {
      const [row, col] = cellOf(table, step.row, step.col);
      Object.assign(present, { row, col });
    } else {
      table.places.push(newPlaceAt(table, chosen, step.row, step.col));
    }
  }

  /* 장소 빼기: 판에 놓인 것 중 무작위 n곳을 게임에서 뺀다. */
  function stepDropPlaces(table, step) {
    const gone = shuffle(placesWith(table, step.codes)).slice(0, step.count);
    table.places = table.places.filter((place) => !gone.includes(place));
    gone.forEach((place) => log(table, '세팅: 장소 「' + placeWord(place) + '」을(를) 게임에서 뺐어요.'));
  }

  /* 장소 밑에: 조우 덱 맨 위 n장과 적힌 카드를 섞어, 적힌 장소들 밑에 한 장씩 뒤집어 둔다. */
  function stepUnder(table, step) {
    step.extra.forEach((code) => takeAside(table, code));
    const pile = shuffle(table.enc.deck.splice(0, step.count).concat(step.extra));
    placesWith(table, step.codes).forEach((place) => {
      place.under = (place.under || []).concat(pile.splice(0, 1));
    });
    table.aside.push(...pile);
  }

  /* 카드 놓기: 적힌 카드를 섞어 적힌 장소들에 한 장씩 놓는다(판에서는 적처럼 다룬다). 단서 수가 적혀 있으면 그 위에 얹는다. */
  /* 카드 놓기의 자리: 장소 번호, 또는 「칸:행,열」(준비 때의 칸 — 무작위로 놓인 장소를 자리로 가리킬 때). */
  const CELL_MARK = '칸:';

  /* 12-23 헴록 저택 「침실 가운데 가장 낮은 층」: 「아래:번호|번호」 — 적힌 장소 가운데 맨 아래 줄에 있는 곳. 그 줄에 둘이면 고르는 일이라 손으로. */
  const LOWEST_MARK = '아래:';

  function lowestPlaces(table, codes) {
    const wanted = codes.map((code) => code.replace(LOWEST_MARK, ''));
    const found = table.places.filter((place) => wanted.includes(place.code));
    const row = Math.max(...found.map((place) => place.row));
    const lowest = found.filter((place) => place.row === row);
    if (lowest.length > 1) {
      log(table, '맨 아래층의 「' + nameOf(lowest[0].code) + '」이(가) 둘이에요 — 놓을 카드는 따로 둔 카드에서 골라 놓아 주세요.');
    }
    return lowest.length === 1 ? lowest : [];
  }

  function spreadPlaces(table, codes) {
    if (codes.some((code) => code.startsWith(LOWEST_MARK))) {
      return lowestPlaces(table, codes);
    }
    const cells = codes
      .filter((code) => code.startsWith(CELL_MARK))
      .map((code) => cellOf(table, ...code.slice(CELL_MARK.length).split(',').map(Number)).join(','));
    return table.places.filter((place) => codes.includes(place.code) || cells.includes(place.row + ',' + place.col));
  }

  /* 12-09 「회합」 2인 시험: 리타 챈들러(이야기 자산)가 적으로 놓였다 — 적이 아닌 카드는 그 장소에 부착한다(장소 창에서 조사자가 가져갈 수 있다). */
  function stepSpread(table, step) {
    const dropped = (table.told || {}).dropped || [];
    const cards = shuffle(step.cards.filter((code) => !dropped.includes(code)));
    spreadPlaces(table, step.codes).forEach((place) => {
      const code = cards.shift();
      if (!code) {
        return;
      }
      takeAside(table, code);
      const clues = MKH.auto.count(step.clues, table.order.length);
      if ((MKH.data.card(code) || {}).type_code !== 'enemy') {
        place.attach = (place.attach || []).concat(clues ? { code, clues } : code);
        return;
      }
      table.enemies.push({ uid: nextUid(table), code, damage: 0, exhausted: false, at: place.uid, engaged: '', clues });
    });
  }

  /* 대표 조사자(차례의 첫 자리)의 위협 영역에 따로 둔 카드를 놓는다. */
  function stepLeadThreat(table, step) {
    const seat = table.seats[table.order[0]];
    if (seat && takeAside(table, step.code)) {
      seat.threat.push({ uid: nextUid(table), code: step.code, exhausted: false, tokens: 0 });
      log(table, '「' + nameOf(step.code) + '」을(를) ' + seat.name + '의 위협 영역에 놓았어요.');
    }
  }

  /* 주요사건 무작위: 적힌 주요사건 중 하나만, 그것들이 있던 첫 자리에 남기고 나머지는 뺀다. */
  function stepAgenda(table, step) {
    const keep = shuffle(step.codes.slice())[0];
    const first = table.agenda.codes.findIndex((code) => step.codes.includes(code));
    table.agenda.codes = table.agenda.codes.filter((code) => !step.codes.includes(code));
    table.agenda.codes.splice(Math.max(0, first), 0, keep);
  }

  /* 빼기 무작위: 따로 둔 카드 중 적힌 것에서 무작위 n장을 게임에서 뺀다. */
  function stepDropAside(table, step) {
    shuffle(step.codes.filter((code) => table.aside.includes(code)))
      .slice(0, step.count)
      .forEach((code) => takeAside(table, code));
  }

  /* 시작 적: 조우 덱에서 그 적을 (수)만큼 꺼내 적힌 장소 중 판에 있는 곳에 차례로 놓는다. 파멸이 적혀 있으면 그 적 위에 얹는다. */
  function stepStartEnemies(table, step) {
    const spots = placesWith(table, step.places).sort((left, right) => step.places.indexOf(left.code) - step.places.indexOf(right.code));
    spots.slice(0, Math.max(0, MKH.auto.count(step.count, table.order.length))).forEach((place) => {
      const index = table.enc.deck.indexOf(step.code);
      if (index >= 0) {
        table.enc.deck.splice(index, 1);
      }
      /* 12-09: 따로 둔 카드에 있는 적(「회합」의 구울 사제)도 꺼내 놓는다. 그 장소에 조사자가 있으면 첫 조사자와 교전(사냥감 규칙은 적 창에서 바꾼다). */
      if (index >= 0 || takeAside(table, step.code) || takeFromPiles(table, step.code)) {
        const skip = [KEYWORD_ALOOF, KEYWORD_MASSIVE].some((word) => MKH.auto.hasKeyword(step.code, word));
        const here = skip ? null : seatList(table).find((seat) => seat.at === place.uid);
        table.enemies.push({
          uid: nextUid(table),
          code: step.code,
          damage: 0,
          exhausted: false,
          at: place.uid,
          engaged: here ? here.id : '',
          doom: step.doom,
        });
        log(table, '「' + nameOf(step.code) + '」을(를) 「' + placeWord(place) + '」에 놓았어요.');
      }
    });
  }

  /* 알림: 자동으로 못 하는 준비(기록지를 봐야 하는 갈림 등)를 기록에 남겨 손으로 하게 한다. */
  function stepNotice(table, step) {
    log(table, '알림 — ' + step.text.replace(/\{(\w+)\}/g, (whole, code) => '「' + nameOf(code) + '」'));
  }

  /* 조우 덱에 섞기: 따로 둔 카드에서 꺼내 조우 덱에 섞는다. */
  function stepIntoDeck(table, step) {
    step.codes.forEach((code) => takeAside(table, code));
    table.enc.deck = shuffle(table.enc.deck.concat(step.codes));
  }

  function stepSeatClues(table, step) {
    seatList(table).forEach((seat) => (seat.clues += step.count));
  }

  /* 면이 둘인 카드(「09655a|09655b」)는 한 장만, 판에 있는 적이면 판에서 거두고, 이미 승점 더미에 있으면 그대로. */
  function stepToVictory(table, step) {
    const sides = {};
    step.codes.forEach((code) => (sides[code.slice(0, 5)] = (sides[code.slice(0, 5)] || []).concat(code)));
    Object.keys(sides).forEach((base) => {
      const foe = table.enemies.find((enemy) => sides[base].includes(enemy.code));
      const code = foe ? foe.code : sides[base][0];
      if (foe) {
        shedAttached(table, foe);
        table.enemies = table.enemies.filter((enemy) => enemy !== foe);
      } else {
        sides[base].some((side) => takeAside(table, side));
      }
      if (!table.victory.some((one) => sides[base].includes(one))) {
        table.victory.push(code);
      }
    });
  }

  /* ── 더미: 시나리오가 따로 쌓아 두고 차례로 뽑는 카드들(지하묘지 덱 · 사교도 덱 · 탐사 덱 …). table.piles = [{ name, codes: [맨 위부터] }] ──
     (이름을 열쇠로 쓰지 않는다 — 웹툴 방 상태의 열쇠에 한글 이름을 쓰면 저장되지 않는다.)
     12-09 「운명의 실타래 · 지하묘지처럼 덱을 차례로 뽑는 것」을 구문으로 적을 수 있게. */
  function pileOf(table, name) {
    table.piles = table.piles || [];
    if (!table.piles.some((pile) => pile.name === name)) {
      table.piles.push({ name, codes: [] });
    }
    return table.piles.find((pile) => pile.name === name).codes;
  }

  /* 더미 만들기: 적힌 카드를 따로 둔 카드(없으면 조우 덱)에서 꺼내 쌓는다(「차례대로」가 없으면 섞는다). */
  function stepPile(table, step) {
    const taken = step.codes.filter((code) => takeAnywhere(table, code));
    pileOf(table, step.name).push(...(step.ordered ? taken : shuffle(taken)));
  }

  /* 둘 중 하나: 적힌 두 묶음 중 하나를 무작위로 골라 적힌 차례대로 쌓는다(안 고른 묶음에만 있는 카드는 게임에서 뺀다). */
  function stepPileEither(table, step) {
    const chosen = shuffle(step.lists.slice())[0];
    step.lists.flat().forEach((code) => takeAnywhere(table, code));
    pileOf(table, step.name).push(...chosen);
  }

  function stepPileMove(table, step) {
    pileOf(table, step.to).push(...pileOf(table, step.name).splice(0, step.count));
  }

  /* 장소 거두기: 판에 놓인 그 장소를 따로 둔 카드로 되돌린다. */
  function stepPickUp(table, step) {
    placesWith(table, step.codes).forEach((place) => table.aside.push(place.code));
    table.places = table.places.filter((place) => !step.codes.includes(place.code));
  }

  /* 장소 섞어 놓기: 적힌 장소를 섞어 적힌 칸들에 차례로 한 곳씩 놓는다(칸보다 많으면 남은 것은 따로 둔 카드에). */
  function stepScatter(table, step) {
    const codes = shuffle(step.codes.slice());
    step.cells.forEach(([row, col]) => {
      const code = codes.shift();
      if (code && takeAside(table, code)) {
        table.places.push(newPlaceAt(table, code, row, col));
      }
    });
  }

  /* 주요목적 · 주요사건 남기기: 적힌 것만 그 줄에 남긴다(따로 둔 카드에 있으면 꺼내 온다). */
  /* 12-10 망령 「다른 시나리오도 테스트」: 깨어난 악몽은 SCED 가 주요목적 세 장을 「시나리오」 더미에 넣어 둬서 주요목적 칸이 비었다 —
     더미에 든 카드도 꺼내 오고, 그래서 빈 더미는 거둔다. */
  function stepKeepThread(table, step) {
    const touched = step.codes.map((code) => (takeAside(table, code) ? '' : pileNameTaken(table, code))).filter(Boolean);
    table.piles = (table.piles || []).filter((pile) => pile.codes.length || !touched.includes(pile.name));
    table[step.thread].codes = step.codes.slice();
  }

  /* 더미에서 그 카드를 꺼낸다: 꺼낸 더미의 이름(없으면 ''). */
  function pileNameTaken(table, code) {
    const pile = (table.piles || []).find((item) => item.codes.includes(code));
    return pile && takeFromPiles(table, code) ? pile.name : '';
  }

  /* 주요목적 따로 두기: 주요목적 줄에 남은 카드를 모두 따로 둔 카드로 보낸다(주요목적을 더미로 따로 쓰는 시나리오). */
  function stepThreadAside(table, step) {
    table.aside.push(...table[step.thread].codes.splice(0));
  }

  /* 수치: 탁자에 이름 붙은 수치 칸을 둔다(깊이 · 경보 단계 …). table.counters = [{ name, value }] */
  function stepCounter(table, step) {
    const players = Math.max(1, table.order.length);
    const value = step.few !== null && players <= 2 ? step.few : step.value * (step.per ? players : 1);
    const kept = (table.counters || []).filter((one) => one.name !== step.name);
    table.counters = kept.concat({ name: step.name, value });
  }

  /* 더미 밑 n장과 섞기: 더미의 맨 밑 n장에 적힌 카드를 섞어 다시 맨 밑에 둔다. */
  function stepPileBottom(table, step) {
    const pile = pileOf(table, step.name);
    const taken = step.codes.filter((code) => takeAnywhere(table, code));
    const tail = pile.splice(Math.max(0, pile.length - step.count));
    pile.push(...shuffle(tail.concat(taken)));
  }

  /* 더미에서 놓기: 더미 맨 위(「밑에서」면 맨 밑) 카드를 그 칸에 장소로 놓는다. */
  function stepPilePlace(table, step) {
    const pile = pileOf(table, step.name);
    const code = step.bottom ? pile.pop() : pile.shift();
    if (code) {
      table.places.push(newPlaceAt(table, code, step.row, step.col));
    }
  }

  /* 더미 빼기: 더미 맨 위 n장을 게임에서 뺀다. */
  function stepPileDrop(table, step) {
    pileOf(table, step.name).splice(0, MKH.auto.count(table.order.length >= 3 ? step.many : step.count, table.order.length));
  }

  /* 더미 맨 위 카드를 뽑아 「따로 둔 카드」로 꺼낸다(거기서 판에 놓는다). 뽑은 카드의 자리를 돌려준다. */
  function drawPile(table, name) {
    const code = pileOf(table, name).shift();
    if (!code) {
      return -1;
    }
    /* 12-17 01:08 「한밤의 가면 사교도 들도 출현이 없음」: 더미에서 뽑은 적이 출현을 적고 있으면(다운타운 · 빈 장소 …) 따로 두지 않고 바로 출현시킨다. */
    const card = MKH.data.card(code) || {};
    const spawns = MKH.auto.spawnPlace(code).replace(/.* 아니면 그대로$/, '') || MKH.auto.spawnTrait(code) || MKH.auto.spawnPick(code);
    if (card.type_code === 'enemy' && spawns && autoOn(table)) {
      log(table, '더미 「' + name + '」에서 「' + nameOf(code) + '」을(를) 뽑았어요.');
      table.enemies.push(drawnEnemy(table, code, table.seats[table.active] || table.seats[table.order[0]]));
      return -1;
    }
    table.aside.push(code);
    log(table, '더미 「' + name + '」에서 「' + nameOf(code) + '」을(를) 뽑았어요.');
    return table.aside.length - 1;
  }

  /* 탐사(잊힌 시대): 더미 위에서부터, 지금 장소와 이어진 장소이거나 장소가 아닌 카드가 나올 때까지 넘긴다. 넘긴 카드는 더미에 도로 섞는다. 행동 1. */
  function explorePile(table, seat, name, how = {}) {
    if (ruleBarred(table, seat, '탐사', '여기서 탐사할 수 없어요')) {
      return -1;
    }
    const pile = pileOf(table, name);
    const here = placeOf(table, seat.at);
    const wanted = { connections: ((here && MKH.data.locationLinks(here.code)) || []).flatMap((link) => link.connections) };
    const fits = (code) => {
      const links = MKH.data.locationLinks(code);
      return (
        (MKH.data.card(code) || {}).type_code !== 'location' ||
        !links ||
        !wanted.connections.length ||
        links.some((link) => MKH.data.linkReaches(wanted, link))
      );
    };
    const index = pile.findIndex(fits);
    if (index < 0) {
      log(table, seat.name + ': 탐사 — 맞는 카드가 없어요.');
      return -1;
    }
    /* 12-20 흔들다리 · 무너진 통로 · 갈림길 「탐사하려 할 때」 · 뱀 소굴 「탐사한 뒤」: 떠나기 전 장소의 강제. */
    if (!how.past && exploreHeld(table, seat, here)) {
      return -1;
    }
    if (!how.past) {
      exploreForced(table, seat, here, '탐사할 때');
      spendAction(seat, true);
    }
    const [code] = pile.splice(index, 1);
    log(table, seat.name + ': 탐사 — ' + index + '장을 넘기고 「' + nameOf(code) + '」을(를) 찾았어요.');
    if (how.twice && (MKH.data.card(code) || {}).type_code === 'location') {
      return exploreBoth(table, seat, here, code, fits);
    }
    pile.splice(0, pile.length, ...shuffle(pile));
    const found = exploreFound(table, seat, here, code, name);
    exploreForced(table, seat, here, '탐사 뒤');
    if ((MKH.data.card(code) || {}).type_code === 'location') {
      exploreForced(table, seat, here, '탐사 성공 뒤');
    }
    return found;
  }

  /* 12-17 04:16 망령 「잊힌 시대 탐험이라던지 등등도」: 탐사로 찾은 카드 — 장소면 지금 장소 옆 빈 칸에 놓고 그리로 이동(단서도 — 공개 면으로 들어온다),
     재앙 · 적이면 조우 카드처럼 공개(폭로 · 출현). 빈 칸이 없거나 지금 장소가 없으면 전처럼 따로 둔 카드로 꺼내 놓을 자리를 고른다(돌려주는 자리). */
  function exploreFound(table, seat, here, code, name = '탐사') {
    const isPlace = (MKH.data.card(code) || {}).type_code === 'location';
    const [cell] = here && isPlace ? cellsNear(table, here) : [];
    if (isPlace && cell) {
      const place = newPlace(table, code, ...cell);
      table.places.push(place);
      /* 12-22 「이번 차례에 탐사에 성공하지 못했으면」(밀림의 소리 — 조건 「이번 차례 탐사 성공 안 함」). */
      seat.did = (seat.did || []).concat('탐사 성공');
      moveSeat(table, seat, place.uid, false);
      settleBoard(table);
      feedExplore(table);
      autoLog(table, seat.name + ': 탐사 — 「' + nameOf(code) + '」을(를) 옆에 놓고 그리로 이동했어요.');
      return -1;
    }
    if (!isPlace) {
      noteExploreBack(table, seat, code, name);
      table.enc.deck.unshift(code);
      drawEncounter(table, seat, true);
      return -1;
    }
    table.aside.push(code);
    return table.aside.length - 1;
  }

  /* 따로 둔 카드 한 장을 더미에 넣고 섞는다(더미가 없으면 만든다). */
  function asideToPile(table, asideIndex, name) {
    const [code] = table.aside.splice(asideIndex, 1);
    pileOf(table, name).push(code);
    shufflePile(table, name);
    log(table, '「' + nameOf(code) + '」을(를) 더미 「' + name + '」에 넣었어요.');
  }

  /* 따로 둔 카드 한 장을 조우 덱에 섞는다. */
  function asideToDeck(table, asideIndex) {
    const [code] = table.aside.splice(asideIndex, 1);
    table.enc.deck = shuffle(table.enc.deck.concat(code));
    log(table, '「' + nameOf(code) + '」을(를) 조우 덱에 섞었어요.');
  }

  function shufflePile(table, name) {
    const codes = pileOf(table, name);
    codes.splice(0, codes.length, ...shuffle(codes));
    log(table, '더미 「' + name + '」을(를) 섞었어요.');
  }

  /* ── 진행 중에 쓰는 동작(「진행 단추」가 주로 쓴다 — 준비 줄에 적어도 된다) ── */
  /* 수치 올리기 · 내리기: 그 이름의 수치 칸을 고친다(없으면 0 에서 만든다). */
  function stepCounterBy(table, step) {
    table.counters = table.counters || [];
    if (!table.counters.some((item) => item.name === step.name)) {
      table.counters.push({ name: step.name, value: 0 });
    }
    const counter = table.counters.find((item) => item.name === step.name);
    counter.value += step.by;
    log(table, '수치 「' + step.name.replace(/_/g, ' ') + '」 → ' + counter.value);
  }

  /* 더미 뽑기: 맨 위 n장을 따로 둔 카드로 꺼낸다. */
  function stepPileDraw(table, step) {
    Array.from({ length: step.count }).forEach(() => drawPile(table, step.name));
  }

  /* 더미에서 조우 덱에 섞기: 맨 위 n장을 조우 덱에 섞는다. */
  function stepPileIntoDeck(table, step) {
    const taken = pileOf(table, step.name).splice(0, step.count + (step.per ? table.order.length : 0));
    table.enc.deck = shuffle(table.enc.deck.concat(taken));
    log(table, '더미 「' + step.name.replace(/_/g, ' ') + '」에서 ' + taken.length + '장을 조우 덱에 섞었어요.');
  }

  /* 장소 없애기: 판에 놓인 그 장소를 게임에서 뺀다(조사자 · 적은 판 밖으로). */
  /* 조사자 이동: 모든 조사자를 그 장소로 옮긴다(행동을 쓰지 않는다 — 주요목적이 넘어가며 옮기는 것). 그 장소가 판에 없으면 그대로. */
  /* 12-10 망령 「다른 시나리오도 테스트」: 차원 너머의 보이지 않는 존재는 던위치 마을이 두 판(02242 · 02243) 중 하나로 깔리고,
     돌아온 판은 장소가 부제 붙은 새 번호(마을 광장 51033)로 바뀌어 적힌 번호로는 시작 장소를 못 찾았다 —
     적힌 번호가 판에 없으면 같은 영어 이름의 장소가 판에 꼭 하나일 때만 거기로 본다(stepSeatsTo). */
  function sameLocation(left, right) {
    const one = MKH.data.card(left) || {};
    const other = MKH.data.card(right) || {};
    return Boolean(one.name_en) && one.name_en === other.name_en;
  }

  /* 그 번호의 카드가 아직 이 게임 안에 있나(판 · 따로 둔 카드 · 더미 · 조우 덱 · 버린 더미 · 승점 더미). */
  function stillInGame(table, code) {
    const lists = [table.aside, table.victory, table.enc.deck, table.enc.discard].concat((table.piles || []).map((pile) => pile.codes));
    return table.places.some((place) => place.code === code) || lists.some((list) => (list || []).includes(code));
  }

  /* 12-22 22:14 망령 제보 「전시장(제한 구역)에 들어가야 진행되는데 전시장(메두사 전시실)에 들어갔을 때도 터져서」: 이름이 같고 부제가 다른 장소가 한 판에 같이 놓이는
     시나리오가 있다. 적힌 번호의 카드가 게임 안에 있으면 그 카드만, 다른 판으로 바뀌어 없을 때만 같은 이름의 장소로 본다. 구문이 번호로 가리키는 장소는 모두 이것으로 견준다. */
  function standsFor(table, place, code) {
    return place.code === code || (sameLocation(place.code, code) && !stillInGame(table, code));
  }

  /* 12-10 망령 「다른 시나리오도 테스트」: 163개를 펴 보니 시작 장소가 적히지 않은 시나리오가 많았다 —
     판에 장소가 하나뿐이면 거기가 시작 장소다(규칙상 조사자는 판 위의 장소에서 시작한다). 아무도 서 있지 않을 때만. */
  function startAtOnlyPlace(table) {
    const seats = seatList(table);
    if (table.places.length !== 1 || !seats.length || seats.some((seat) => seat.at)) {
      return;
    }
    stepSeatsTo(table, { code: table.places[0].code });
    log(table, '조사자는 판에 하나뿐인 「' + nameOf(table.places[0].code) + '」에서 시작해요.');
  }

  /* 12-14 망령 「하나부터 전부 다 검토」(117개를 펴 보니 51개는 조사자가 아무 데도 안 놓였다): 시작 장소를 모르는 시나리오는 펴자마자 알린다 —
     탁자가 짐작해 놓지 않는다. 안내서의 시작 장소를 누르면 「모두 여기서 시작」이 뜬다(table.js openPlace). */
  function tellUnplaced(table) {
    if (table.places.length && seatList(table).some((seat) => !seat.at)) {
      log(table, '알림 — 시작 장소가 정해져 있지 않아요. 판 위 띠의 「모두의 시작 장소 고르기」로 정해 주세요.');
    }
  }

  /* 12-10 미스캐토닉 박물관 2인 시험: 박물관 입구에 세웠는데 공개 전이라 단서가 없었다(회합의 서재도 같았다) — 조사자가 선 장소는 공개한다(규칙). */
  /* 12-14 조건에 따라 갈리는 시작 장소(어스레한 카르코사 — 그 장소가 무작위 더미에 있다): 장소가 판에 없으면 말없이 넘어가지 않고 어느 장소인지 알린다. */
  /* 「81010|81013」 = 판에 있는 쪽(무작위로 놓인 지역의 늪 — 루가루의 저주). */
  /* 12-23 02:25 망령 제보(파멸이 기다리는 곳)를 보다 찾음: 무작위로 뽑거나 답에 따라 갈린 다른 판(던위치 마을 · 돌아온 아컴 강변)이 놓였으면 이름이 같은 그 장소에 세운다. */
  function stepSeatsTo(table, step) {
    const codes = step.code.split('|');
    const namesakes = table.places.filter((item) => codes.some((code) => standsFor(table, item, code)));
    const tagged = codes[0].startsWith('#') ? boardPlaceOf(table, codes) : null;
    const place = tagged || table.places.find((item) => codes.includes(item.code)) || onlyOne(namesakes) || onlyOne(sameNamePlaces(table, codes));
    if (!place) {
      log(table, '알림 — 조사자들이 설 장소 「' + nameOf(codes[0]) + '」이(가) 아직 판에 없어요. 그 장소를 놓은 뒤 조사자를 거기에 세워 주세요.');
      return;
    }
    seatsStandAt(table, place);
  }

  const onlyOne = (list) => (list.length === 1 ? list[0] : null);

  function sameNamePlaces(table, codes) {
    const names = codes.map(nameOf);
    return table.places.filter((item) => names.includes(nameOf(item.code)));
  }

  function seatsStandAt(table, place) {
    seatList(table).forEach((seat) => (seat.at = place.uid));
    table.startedAt = table.startedAt || place.uid;
    if (!place.revealed) {
      toggleReveal(table, place);
    }
  }

  /* 단서 쓰기: 조사자들이 모아서 쓴다(「인원」이면 조사자 수 × 적힌 수). 차례 순서대로 가진 만큼 덜어 낸다 — 모자라면 있는 만큼만. */
  function stepSpendClues(table, step) {
    let left = step.perInvestigator ? step.count * table.order.length : step.count;
    seatList(table).forEach((seat) => {
      const paid = Math.min(seat.clues, left);
      seat.clues -= paid;
      left -= paid;
    });
  }

  /* 그 장소의 조사자들이 단서를 모아 쓴다. 모자라면 쓰지 않고 false — 진행 단추가 거기서 멈춘다(pressSceneButton). */
  function stepSpendCluesAt(table, step) {
    const place = table.places.find((item) => item.code === step.code);
    const here = place ? seatList(table).filter((seat) => seat.at === place.uid) : [];
    const need = step.perInvestigator ? step.count * table.order.length : step.count;
    const have = here.reduce((sum, seat) => sum + seat.clues, 0);
    if (have < need) {
      log(table, '알림 — 「' + nameOf(step.code) + '」의 조사자들이 가진 단서가 ' + have + '개라 ' + need + '개를 낼 수 없어요.');
      return false;
    }
    let left = need;
    here.forEach((seat) => {
      const paid = Math.min(seat.clues, left);
      seat.clues -= paid;
      left -= paid;
    });
    log(table, '「' + nameOf(step.code) + '」의 조사자들이 단서 ' + need + '개를 냈어요.');
    return true;
  }

  function stepDiscardEnemiesAt(table, step) {
    const spots = placesWith(table, step.codes).map((place) => place.uid);
    const gone = table.enemies.filter((enemy) => spots.includes(enemy.at));
    table.enemies = table.enemies.filter((enemy) => !gone.includes(enemy));
    throwFoes(table, gone);
    gone.forEach((enemy) => log(table, '「' + nameOf(enemy.code) + '」을(를) 조우 버린 더미에 놓았어요.'));
  }

  /* 12-17 06:53 「Discard each enemy in play.」: 판의 적 모두(따로 둔 · 판 밖의 적 포함)를 조우 버린 더미로. */
  function stepDiscardAllEnemies(table, step) {
    const kept = table.enemies.filter((enemy) => (step.keep || []).includes(enemy.code));
    const gone = table.enemies.filter((enemy) => !kept.includes(enemy));
    table.enemies = kept;
    throwFoes(table, gone);
    if (gone.length) {
      log(table, '판의 적 ' + gone.map((enemy) => '「' + nameOf(enemy.code) + '」').join(' · ') + '을(를) 조우 버린 더미에 놓았어요.');
    }
  }

  function stepRemovePlaces(table, step) {
    placesWith(table, step.codes).forEach((place) => clearPlace(table, place));
  }

  /* 12-22 망령 「차례대로 전부」: 뒷면이 장소를 치울 때 — 공개했고 승점이 있고 단서가 없으면 승점 더미로, 아니면 따로 둔다. */
  function clearPlace(table, place) {
    if (!place.revealed || !hasVictory(table, place.code) || place.clues) {
      removePlace(table, place);
      return;
    }
    table.victory.push(liftPlace(table, place).code);
    log(table, '장소 「' + placeWord(place) + '」을(를) 승점 더미로 옮겼어요.');
  }

  /* 장소 공개: 아직 공개 전인 그 장소를 공개한다(단서를 놓는다). */
  function stepRevealPlaces(table, step) {
    placesWith(table, step.codes)
      .filter((place) => !place.revealed)
      .forEach((place) => toggleReveal(table, place));
  }

  function stepPlaceDoom(table, step) {
    placesWith(table, step.codes).forEach((place) => (place.doom = Math.max(0, place.doom + step.by)));
  }

  /* 따로 두기: 어디에 있든(조우 덱 · 버린 더미 · 줄) 꺼내 따로 둔 카드에 둔다. 이미 따로 둔 카드면 그대로. */
  /* 12-20 진홍색 열쇠 「붉은 장갑을 낀 남자를 플레이 밖에 따로 둔다」: 판의 적이면 판에서 거둬 따로 둔다(붙은 카드는 버림). */
  function stepSetAside(table, step) {
    step.codes.forEach((code, at) => {
      const nth = step.codes.slice(0, at + 1).filter((other) => other === code).length;
      const index = table.enc.discard.indexOf(code);
      if (index >= 0) {
        table.enc.discard.splice(index, 1);
      }
      const enemy = index < 0 && table.enemies.find((item) => item.code === code);
      if (enemy) {
        shedAttached(table, enemy);
        table.enemies = table.enemies.filter((item) => item !== enemy);
      }
      // 같은 번호를 여러 번 적으면 그 장수가 될 때까지 덱에서 더 꺼낸다(이미 따로 둔 것은 센다).
      const enough = table.aside.filter((other) => other === code).length >= nth;
      if (index >= 0 || enemy || (!enough && (takeFromDeck(table, code) || takeAnywhere(table, code)))) {
        table.aside.push(code);
      }
    });
  }

  /* 주요사건 · 주요목적 빼기: 적힌 카드를 그 줄에서 게임 밖으로 뺀다(날짜에 따라 안 쓰는 판본 등). */
  function stepDropThread(table, step) {
    step.codes.forEach((code) => takeFromThread(table, step.thread, code));
    trimForks(table);
  }

  /* 판 치우기: 판의 장소를 모두 따로 둔 카드로 보내고, 판에 있던 적은 조우 버린 더미로 보낸다(지역을 옮겨 가는 시나리오). 조사자는 판 밖으로. */
  function stepClearBoard(table) {
    table.aside.push(...table.places.map((place) => place.code));
    throwFoes(
      table,
      table.enemies.filter((enemy) => !keepAway(table, enemy)),
    );
    table.places = [];
    table.enemies = [];
    seatList(table).forEach((seat) => (seat.at = ''));
    log(table, '판을 치웠어요 — 장소는 따로 둔 카드로, 적은 조우 버린 더미로 갔어요.');
  }

  /* 게임에서 빼기: 조우 덱 · 버린 더미 · 판 위의 적 가운데 적힌 카드를 모두 없앤다(따로 둔 카드는 건드리지 않는다). */
  /* 12-22 조우 세트 더하기: 자료의 그 세트 적 · 재앙을 장수대로 조우 덱에 섞는다(「따로」면 따로 둔 카드에).
     이미 그 세트의 카드가 이 탁자에 있으면(시나리오 문서에서 고른 세트) 건너뛴다. */
  function stepAddSets(table, step) {
    if (table.order.length < step.least) {
      return;
    }
    const setOf = (code) => (MKH.data.card(code) || {}).encounter_code;
    const here = new Set(table.enc.deck.concat(table.aside).map(setOf));
    const codes = MKH.data.state.encounter
      .filter((card) => step.sets.includes(card.encounter_code) && !here.has(card.encounter_code) && !card.hidden)
      .filter((card) => ['enemy', 'treachery'].includes(card.type_code))
      .flatMap((card) => Array(card.quantity || 1).fill(card.code));
    if (step.aside) {
      table.aside.push(...codes);
    } else {
      table.enc.deck = shuffle(table.enc.deck.concat(codes));
    }
  }

  function stepPurge(table, step) {
    const stays = (code) => !step.codes.includes(code);
    table.enc.deck = table.enc.deck.filter(stays);
    table.enc.discard = table.enc.discard.filter(stays);
    table.enemies = table.enemies.filter((enemy) => stays(enemy.code));
    /* 12-20 운명의 언덕 주요목적 「따로 둔 세스 비숍을 게임에서 뺀다」: 따로 둔 카드에서도. */
    table.aside = table.aside.filter(stays);
    /* 12-23 한겨울 축하연 「모든 플레이 영역에서도 찾아」. */
    if (step.zones) {
      seatList(table).forEach((seat) => (seat.threat = seat.threat.filter((item) => stays(item.code))));
    }
  }

  /* 12-23 피 묻은 돈 「수상한 손님 2장을 게임에서 뺀다」: 여섯 장 가운데 적힌 장수만 — 나머지는 조우 덱에 남는다. */
  function stepPurgeSome(table, step) {
    Array.from({ length: Math.max(0, MKH.auto.count(step.count, table.order.length)) }).forEach(() => takeFromDeck(table, step.code));
  }

  /* 따로 둔 카드에서 조우 덱에 섞기: 따로 둔 카드에 있는 것만 꺼내 섞는다(여러 번 눌러도 늘어나지 않는다). */
  function stepAsideIntoDeck(table, step) {
    const taken = step.codes.filter((code) => takeAside(table, code));
    table.enc.deck = shuffle(table.enc.deck.concat(taken));
  }

  /* 12-17 05:16 팀원 제보 「지하 세계의 포식자를 시작할 때 무작위로 조우 세트 4개 중 하나를 골라서 조우 덱에 섞어넣는 과정이 생략」:
     따로 둔 카드 가운데 적힌 세트들 중 무작위 하나의 카드를 모두 조우 덱에 섞는다. 나머지 세트는 따로 둔 채로. */
  function stepAsideSetIntoDeck(table, step) {
    const setOf = (code) => (MKH.data.card(code) || {}).encounter_code;
    const present = step.sets.filter((set) => table.aside.some((code) => setOf(code) === set));
    const chosen = shuffle(present.slice())[0];
    if (!chosen) {
      log(table, '알림 — 따로 둔 카드에 섞을 조우 세트(' + step.sets.join(' · ') + ')가 없어요. 손으로 골라 조우 덱에 섞어 주세요.');
      return;
    }
    const taken = table.aside.filter((code) => setOf(code) === chosen);
    table.aside = table.aside.filter((code) => setOf(code) !== chosen);
    table.enc.deck = shuffle(table.enc.deck.concat(taken));
    const name = ((MKH.data.state.meta || {}).encounters || {})[chosen];
    log(table, '무작위로 고른 조우 세트 「' + ((name && name.name) || chosen) + '」 ' + taken.length + '장을 조우 덱에 섞었어요.');
  }

  /* 「~ 적이 나올 때까지 조우 덱 맨 위를 버린다. 그 적을 X 에 출현(대표 조사자가 뽑는다)」(아컴의 숲 · 구울이 나타나다 · 어둠 속으로 뒷면).
     찾는 것은 영어 특성이나 「적」. where = 장소 번호면 거기에, 「대표」면 대표 조사자가 뽑은 것처럼(출현 글대로). 덱이 바닥나면 알림. */
  function stepDigEnemy(table, step) {
    const want = table.order.length >= 3 ? step.many : step.count;
    const fits = (code) => (MKH.data.card(code) || {}).type_code === 'enemy' && (step.find === '적' || hasTraitCode(code, step.find));
    const found = [];
    const thrown = [];
    while (found.length < want && table.enc.deck.length) {
      const top = table.enc.deck.shift();
      (fits(top) ? found : thrown).push(top);
    }
    table.enc.discard.push(...thrown);
    const tossed = thrown.length ? '조우 덱에서 ' + thrown.map((code) => '「' + nameOf(code) + '」').join(' · ') + '을(를) 버렸어요' : '';
    if (tossed) {
      log(table, tossed + '.');
    }
    found.forEach((code) => digSpawn(table, code, step));
    if (found.length < want) {
      log(table, '알림 — 조우 덱이 바닥나 찾는 적(' + step.find + ')이 모자라요. 카드 글대로 손으로 해 주세요.');
    }
  }

  function digSpawn(table, code, step) {
    const lead = table.seats[table.order[0]];
    if (step.where === '대표') {
      const enemy = drawnEnemy(table, code, lead);
      enemy.doom = (enemy.doom || 0) + step.doom;
      if (step.tired) {
        Object.assign(enemy, { exhausted: true, engaged: '' });
      }
      table.enemies.push(enemy);
      log(table, (lead ? lead.name + '이(가) ' : '') + '「' + nameOf(code) + '」을(를) 뽑았어요.');
      return;
    }
    const worded = step.where.startsWith(SPOT_WORDS) && spotsByWords(table, step.where.slice(SPOT_WORDS.length))[0];
    const place = worded || placeOf(table, step.where) || boardPlaceOf(table, step.where.split('|'));
    const here = place && seatList(table).find((seat) => seat.at === place.uid);
    const skip = [KEYWORD_ALOOF, KEYWORD_MASSIVE].some((word) => MKH.auto.hasKeyword(code, word));
    table.enemies.push({
      uid: nextUid(table),
      code,
      damage: 0,
      exhausted: Boolean(step.tired),
      at: place ? place.uid : lead ? lead.at : '',
      engaged: here && !skip && !step.tired ? here.id : '',
      doom: step.doom,
    });
    log(
      table,
      '「' +
        nameOf(code) +
        '」이(가) ' +
        (place ? '「' + placeWord(place) + '」에 ' : '') +
        '출현했어요' +
        (step.doom ? ' — 파멸 ' + step.doom : '') +
        '.',
    );
  }

  /* 따로 둔 장소를 연결 기호로 이어진 장소 옆 빈 칸에 놓는다(이어진 곳을 모르면 빈 칸이 있는 첫 장소 옆). 이미 판에 있으면 그대로.
     판이 여럿인 이름(codes 가 여럿)은 따로 둔 카드 · 더미에 있는 쪽을. 따로 둔 곳에 없으면 놓지 않고 알린다. */
  /* 12-23 꿈의 경계(83022a)처럼 다른 면이 이야기 카드인 장소는 자료에 그 면의 번호로 들어 있기도 하다 — 그 카드도 꺼낸다. */
  function takeStoryFace(table, code) {
    const other = code.replace(/[ab]$/, (face) => (face === 'a' ? 'b' : 'a'));
    const isStory = other !== code && (MKH.data.card(other) || {}).type_code === 'story';
    return isStory && (takeAside(table, other) || takeFromPiles(table, other));
  }

  function stepPlaceLinked(table, step) {
    if (placesWith(table, step.codes).length) {
      return;
    }
    const code = step.codes.find((each) => takeAside(table, each) || takeFromPiles(table, each) || takeStoryFace(table, each));
    if (!code) {
      log(table, '알림 — 따로 둔 카드 · 더미에 장소 「' + nameOf(step.codes[0]) + '」이(가) 없어요. 뒷면 글대로 손으로 놓아 주세요.');
      return;
    }
    /* 12-19 19:26 망령 「의식 장소는 … 가운데 장소랑 연결된 건데, 위쪽 아컴 숲이랑 일자로 연결된 것처럼 헷갈리게 배치해요」:
       이어진 장소의 위아래 · 옆이 다 차 있으면 이어지지 않은 다른 장소 옆(일자로 늘어선 것처럼 보인다)이 아니라 이어진 장소의 대각선 칸에 놓는다. */
    const roomy = (place) => cellsNear(table, place).length > 0;
    /* 12-20 신기루 「따로 둔 장소를 판에」: 「@ 여기」면 뒤집은 그 장소 옆에(신기루 장소에는 연결 기호가 없다). */
    const linked = step.where ? placesWith(table, [step.where]) : table.places.filter((place) => linkedPlaces(place.code, code));
    const beside = linked.find(roomy);
    const corner = beside ? null : linked.find((place) => cornersNear(table, place).length);
    const near = beside || corner || table.places.find(roomy);
    const cells = corner ? cornersNear(table, corner) : near ? cellsNear(table, near) : [];
    const [row, col] = cells[0] || [0, Math.max(-1, ...table.places.map((place) => place.col)) + 1];
    table.places.push(newPlace(table, code, row, col));
    log(
      table,
      '장소 「' +
        placeWord({ code }) +
        '」을(를) ' +
        (near ? '「' + placeWord(near) + '」 ' + (corner ? '대각선 옆에' : '옆에') : '판에') +
        ' 놓았어요.',
    );
  }

  /* 대각선의 빈 칸(위쪽 먼저, 판 바깥쪽 먼저). */
  function cornersNear(table, place) {
    const taken = new Set(table.places.map((item) => item.row + ',' + item.col));
    const middle = table.places.reduce((sum, item) => sum + item.col, 0) / table.places.length;
    const outward = place.col < middle ? -1 : 1;
    return [
      [place.row - 1, place.col + outward],
      [place.row - 1, place.col - outward],
      [place.row + 1, place.col + outward],
      [place.row + 1, place.col - outward],
    ].filter(([row, col]) => !taken.has(row + ',' + col));
  }

  /* 더미에 더하기: 따로 둔 카드에서 꺼내 그 더미에(「도망친 추종자」처럼 준비 질문의 답으로 모아 두는 더미). */
  function stepPileAdd(table, step) {
    const pile = pileOf(table, step.name);
    /* 앞뒤가 한 카드인 것(가면 쓴 사냥꾼 01121b — 따로 둔 카드에는 01121a 로)도 그 짝을 꺼낸다. */
    const twin = (code) => code.replace(/b$/, 'a');
    step.codes.filter((code) => takeAside(table, code) || takeAside(table, twin(code))).forEach((code) => pile.push(code));
  }

  /* 더미의 적을 모두 그 장소에 출현시킨다(적이 아닌 카드는 더미에 남긴다). */
  function stepPileSpawn(table, step) {
    const pile = pileOf(table, step.name);
    const enemies = pile.filter((code) => (MKH.data.card(code) || {}).type_code === 'enemy');
    enemies.forEach((code) => {
      pile.splice(pile.indexOf(code), 1);
      digSpawn(table, code, { where: step.code, doom: 0 });
    });
  }

  function stepWeakness(table, step) {
    const seats = step.who === '모두' ? seatList(table) : [table.seats[table.order[0]]].filter(Boolean);
    seats.forEach((seat) => giveWeakness(table, seat, step.trait, step.to));
  }

  /* 주머니 최소: 주머니에 그 토큰이 n개가 되도록 모자란 만큼 넣는다. */
  function stepBagAtLeast(table, step) {
    const have = table.bag.filter((token) => token === step.token).length;
    table.bag.push(...Array.from({ length: Math.max(0, step.count - have) }, () => step.token));
  }

  /* 더미에서 장소에 놓기: 적힌 장소 중 판에 있는 곳마다 더미 맨 위 카드를 한 장씩 놓는다(판에서는 적처럼 다룬다). */
  function stepPileSpread(table, step) {
    const pile = pileOf(table, step.name);
    placesWith(table, step.codes).forEach((place) => {
      const code = pile.shift();
      if (code && step.veiled) {
        place.attach = (place.attach || []).concat({ code: otherFace(code) || code, veiled: code });
      } else if (code) {
        table.enemies.push({ uid: nextUid(table), code, damage: 0, exhausted: false, at: place.uid, engaged: '', clues: 0 });
      }
    });
  }

  /* 더미에서 꺼내기: 적힌 카드를 더미에서 따로 둔 카드로 꺼낸다(「돌아온」 판이 본편 더미의 카드를 판본으로 바꿔 넣을 때). */
  function stepPileTake(table, step) {
    const pile = pileOf(table, step.name);
    step.codes.forEach((code) => {
      const index = pile.indexOf(code);
      if (index >= 0) {
        table.aside.push(...pile.splice(index, 1));
      }
    });
  }

  /* 더미에서 하나 놓기: 더미 맨 위 카드를, 그 카드에 적힌 칸에 놓는다(spots = [[카드, 행, 열]] — 어느 카드가 나오느냐에 따라 자리가 다를 때). */
  function stepPilePlaceBy(table, step) {
    const code = pileOf(table, step.name).shift();
    const spot = step.spots.find(([spotCode]) => spotCode === code);
    if (code) {
      table.places.push(spot ? newPlaceAt(table, code, Number(spot[1]), Number(spot[2])) : newPlaceAt(table, code, 0, 0));
    }
  }

  /* 조우 덱 밑 n장에 섞기: 적힌 카드를(어디에 있든 꺼내) 조우 덱의 맨 밑 n장과 섞어 다시 맨 밑에 둔다. */
  function stepDeckBottom(table, step) {
    const taken = step.codes.filter((code) => takeAside(table, code));
    const tail = table.enc.deck.splice(Math.max(0, table.enc.deck.length - step.count));
    table.enc.deck.push(...shuffle(tail.concat(taken)));
  }

  /* 더미 위 n장에 섞기: 적힌 카드를 따로 둔 카드에서 꺼내 더미의 맨 위 n장과 섞어 다시 맨 위에 둔다. */
  function stepPileTop(table, step) {
    const pile = pileOf(table, step.name);
    const taken = step.codes.filter((code) => takeAside(table, code));
    pile.unshift(...shuffle(pile.splice(0, step.count).concat(taken)));
  }

  /* 장소 거두어 더미로: 적힌 곳만 남기고 판의 장소를 모두 그 더미에 넣어 섞는다. 거둔 장소에 있던 적은 조우 버린 더미로, 조사자는 판 밖으로. */
  function stepBoardToPile(table, step) {
    const gone = table.places.filter((place) => !step.keep.includes(place.code));
    const goneUids = gone.map((place) => place.uid);
    const leaving = table.enemies.filter((enemy) => goneUids.includes(enemy.at));
    throwFoes(table, leaving);
    table.enemies = table.enemies.filter((enemy) => !leaving.includes(enemy));
    seatList(table)
      .filter((seat) => goneUids.includes(seat.at))
      .forEach((seat) => (seat.at = ''));
    table.places = table.places.filter((place) => !gone.includes(place));
    gone.forEach((place) => shedPlace(table, place));
    pileOf(table, step.name).push(...gone.map((place) => place.code));
    shufflePile(table, step.name);
  }

  /* 더미에 조사자 덱 n: 조사자마다 덱 맨 위 n장을 그 더미에 넣는다(누구 것인지는 seat.lent — 조사자 카드가 섞이는 「심연」 같은 더미). */
  function stepSeatDecksToPile(table, step) {
    seatList(table).forEach((seat) => {
      const cards = seat.deck.splice(0, step.count);
      seat.lent = (seat.lent || []).concat(cards);
      pileOf(table, step.name).push(...cards);
    });
  }

  /* 더미 위 절반에 조사자 카드 섞기: 더미를 섞어 반으로 가르고, 위쪽 절반에 조사자 카드를 넣어 섞은 뒤 아래쪽 절반 위에 얹는다. */
  function stepPileHalves(table, step) {
    const pile = pileOf(table, step.name);
    const all = shuffle(pile.splice(0));
    const bottom = shuffle(all.splice(0, Math.floor(all.length / 2)));
    const top = shuffle(all.concat(seatList(table).map((seat) => seat.origCode || seat.code)));
    pile.push(...top, ...bottom);
  }

