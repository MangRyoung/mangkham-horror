  /* ── 조각 0772_sky.js — 흑요석 협곡: 개활지 · 정상 더미 · 바람에 밀리는 줄 ── */
  /* 12-23 03:34 망령 「시나리오 특수 기믹 있는거 그 외 있으면 정비 해두고」: 빈 칸으로만 치던 개활지(덮어 놓은 조우 카드)를 판의 카드로 두고,
     가로줄 밀기 · 빈자리 채우기(정상 더미 맨 밑에서) · 판 밖으로 밀려난 조사자를 탁자가 한다.
     table.sky = { pile, row, col, rows, cols } — 줄 · 칸은 준비 때의 칸 기준(cellOf). table.skySpare = 따로 남은 개활지 장수. */
  const SKY = MKH.data.OPEN_SKY;
  const SLIDE_SIGNS = { 오른쪽: 1, 왼쪽: -1 };

  function isSky(place) {
    return place.code === SKY;
  }

  /* 판의 줄마다 그 칸들 [[줄, 칸], …]. */
  function skyRows(table) {
    const { row, col, rows, cols } = table.sky;
    return Array.from({ length: rows }, (one, down) => Array.from({ length: cols }, (other, right) => cellOf(table, row + down, col + right)));
  }

  function placesAt(table, [row, col]) {
    return table.places.filter((place) => place.row === row && place.col === col);
  }

  function skyPile(table) {
    return pileOf(table, table.sky.pile);
  }

  /* 판을 떠난다: 거기 있던 적 · 토큰 · 붙은 카드는 버린다(쓸려 가는 조사자와 교전한 적은 그 조사자를 따라간다). */
  function clearAway(table, place) {
    const swept = seatList(table).filter((seat) => seat.at === place.uid);
    const foes = table.enemies.filter((enemy) => enemy.at === place.uid && !swept.some((seat) => seat.id === enemy.engaged));
    throwFoes(table, foes);
    table.enemies = table.enemies.filter((enemy) => !foes.includes(enemy));
    liftPlace(table, place);
    return swept;
  }

  /* 쓸려 간 조사자는 [중심부] 장소로 가고 직접 피해 2(주요사건). 공개된 곳이 둘 이상이면 고른다. */
  function sweepToCenter(table, seats) {
    const centers = table.places.filter((place) => hasTrait(place, 'Central'));
    const open = centers.filter((place) => place.revealed);
    const code = table.agenda.codes[table.agenda.at] || '';
    seats.forEach((seat) =>
      askOne(
        table,
        seat,
        { code },
        (open.length ? open : centers).map((place) => ({
          text: '「' + nameOf(place.code) + '」(으)로 쓸려 감',
          tile: { place: place.uid },
          effects: [{ op: 'sweepLand', to: place.uid }],
        })),
        seat.name + '이(가) 갈 [중심부] 장소가 판에 없어요.',
      ),
    );
  }

  function effectSweepLand(table, seat, item, effect) {
    moveSeat(table, seat, effect.to, false);
    runEffects(table, seat, item, MKH.auto.parseEffects('직접 피해 2'));
  }

  /* 정상 더미 맨 위로 — 승점이 있고 단서가 없는 공개된 장소는 승점 더미로. 여러 장이면 섞어서 얹는다. */
  function skyLeave(table, places) {
    const swept = places.flatMap((place) => clearAway(table, place));
    const [won, back] = [true, false].map((flag) =>
      places.filter((place) => (place.revealed && !place.clues && Boolean((MKH.data.card(place.code) || {}).victory)) === flag),
    );
    table.victory.push(...won.map((place) => place.code));
    skyPile(table).unshift(...shuffle(back.map((place) => place.code)));
    const told = [won.length ? '승점 더미로 ' + namesOf(won) : '', back.length ? '더미 「정상」 맨 위로 ' + namesOf(back) : ''].filter(Boolean);
    autoLog(table, '판을 떠났어요 — ' + told.join(', ') + '.');
    sweepToCenter(table, swept);
  }

  function namesOf(places) {
    return places.map((place) => '「' + nameOf(place.code) + '」').join(' · ');
  }

  /* 빈자리는 정상 더미 맨 밑에서 채운다. */
  function fillSky(table) {
    const pile = skyPile(table);
    const filled = [];
    skyRows(table)
      .flat()
      .filter((cell) => !placesAt(table, cell).length)
      .forEach(([row, col]) => {
        const code = pile.pop();
        if (code) {
          const place = newPlace(table, code, row, col);
          table.places.push(place);
          filled.push(place);
        }
      });
    if (filled.length) {
      const skies = filled.filter(isSky).length;
      const words = [filled.length > skies ? '장소 ' + (filled.length - skies) : '', skies ? '개활지 ' + skies : ''].filter(Boolean);
      autoLog(table, '빈자리 ' + filled.length + '곳을 더미 「정상」 맨 밑에서 채웠어요(' + words.join(' · ') + ').');
    }
  }

  /* 조작이 끝날 때마다(room/table change): 개활지 자리에 다른 장소가 놓였으면 개활지를 더미 위로, 빈자리는 채운다. */
  function keepSky(table) {
    if (!table.sky || !autoOn(table)) {
      return;
    }
    const covered = skyRows(table)
      .flat()
      .filter((cell) => placesAt(table, cell).length > 1)
      .flatMap((cell) => placesAt(table, cell).filter(isSky));
    if (covered.length) {
      skyLeave(table, covered);
    }
    fillSky(table);
  }

  function stepSkyGrid(table, step) {
    table.sky = { pile: step.pile, row: step.row, col: step.col, rows: step.rows, cols: step.cols };
    step.cells.forEach(([row, col]) => table.places.push(newPlaceAt(table, SKY, row, col)));
    table.skySpare = Math.max(0, (table.skySpare || 0) - step.cells.length);
    fillSky(table);
  }

  /* 남은 개활지: 적힌 장소들과 함께 정상 더미 맨 위 n장에 섞는다. */
  function stepSkySpare(table, step) {
    const pile = pileOf(table, step.pile);
    pile.unshift(...Array(table.skySpare || 0).fill(SKY));
    stepPileTop(table, { name: step.pile, count: step.count + (table.skySpare || 0), codes: step.codes });
    table.skySpare = 0;
  }

  /* 줄 하나를 한 칸 민다 — 밀리지 않는 장소([중심부])는 건너뛴다. 판 밖으로 나간 장소를 돌려준다. */
  function slideRow(table, cells, way) {
    const still = (cell) => placesAt(table, cell).some((place) => MKH.auto.staysPut(place.code));
    const track = cells.filter((cell) => !still(cell));
    const order = SLIDE_SIGNS[way] > 0 ? track.reverse() : track;
    const riders = order.map((cell) => placesAt(table, cell)[0]);
    riders.slice(1).forEach((place, at) => place && Object.assign(place, { row: order[at][0], col: order[at][1] }));
    return riders.slice(0, 1).filter(Boolean);
  }

  function effectRowSlide(table, seat, item, effect) {
    if (!table.sky) {
      return;
    }
    const rows = skyRows(table).filter((cells, at) => effect.rows.includes(at + 1));
    const gone = rows.flatMap((cells) => slideRow(table, cells, effect.way));
    log(table, '바람 — ' + effect.rows.filter((row) => row <= table.sky.rows).join('번 · ') + '번 가로줄이 ' + effect.way + '으로 한 칸 밀렸어요.');
    if (gone.length) {
      skyLeave(table, gone);
    }
    fillSky(table);
  }

  /* 토큰 여러 개를 공개해(주머니에 그대로) 하나라도 그 토큰이면. */
  function effectTokenAny(table, seat, item, effect) {
    const seen = [];
    for (let left = effect.count; left > 0; left -= 1) {
      seen.push(...[nextFrom(table, seen)].filter(Boolean));
    }
    const hit = seen.some((token) => tokenIn(effect.tokens, token));
    autoLog(
      table,
      '「' + nameOf(item.code) + '」 — 공개한 토큰: ' + (seen.map(tokenName).join(' · ') || '없음') + (hit ? '.' : ' → 아무 일 없어요.'),
    );
    if (hit) {
      runEffects(table, seat, item, effect.effects);
    }
  }

  /* 지금 부는 바람(주요사건 옆 이야기 카드)과 그 카드가 미는 줄. 판 그림의 화살표도 이것을 읽는다. */
  function windNow(table) {
    const found = (table.agendaSide || []).map((item) => ({ item, wind: MKH.auto.windOf(item.code) })).find((one) => one.wind);
    return table.sky && found ? found : null;
  }

  /* 「기호를 뽑은 것처럼」(광풍): 토큰을 보지 않고 지금 바람의 일을 한다. */
  function effectWindBlow(table, seat, item) {
    const now = windNow(table);
    if (now) {
      runEffects(table, seat, now.item, now.wind.effects);
    } else {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 주요사건 옆에 동풍 · 서풍 카드가 없어요.');
    }
  }

  /* 고를 개활지를 부르는 말: 바로 옆이면 방향, 멀면 줄 · 칸. */
  function skyWord(table, place, sky) {
    const near = SLIDE_WAYS.find(([, down, right]) => sky.row === place.row + down && sky.col === place.col + right);
    const cells = skyRows(table);
    const row = cells.findIndex((line) => line.some((cell) => cell[0] === sky.row));
    const col = cells[0].findIndex((cell) => cell[1] === sky.col);
    return '개활지 — ' + (near ? '바로 ' + near[0] : row + 1 + '번 줄 ' + (col + 1) + '번 칸');
  }

  /* 이 장소를 가까운 개활지로: 밀면 그 개활지는 더미 위로 가고 떠난 자리는 새로 채워지고, 맞바꾸면 둘이 자리를 바꾼다. */
  function effectToSky(table, seat, item, effect) {
    const place = thatPlaceOf(table, item);
    if (!table.sky || !place) {
      return;
    }
    const reach = (sky) => Math.abs(sky.row - place.row) + Math.abs(sky.col - place.col);
    const options = table.places
      .filter((sky) => isSky(sky) && reach(sky) <= effect.reach)
      .map((sky) => ({
        text: skyWord(table, place, sky),
        effects: [{ op: 'skyGo', place: place.uid, sky: sky.uid, swap: effect.swap }],
      }));
    askOne(table, seat, item, options, '갈 수 있는 개활지가 없어요.');
  }

  function effectSkyGo(table, seat, item, effect) {
    const [place, sky] = [placeOf(table, effect.place), placeOf(table, effect.sky)];
    if (!place || !sky) {
      return;
    }
    const [from, to] = [place, sky].map(({ row, col }) => ({ row, col }));
    if (effect.swap) {
      Object.assign(sky, from);
    } else {
      skyLeave(table, [sky]);
    }
    Object.assign(place, to);
    log(table, '「' + nameOf(place.code) + '」이(가) 개활지 자리로 갔어요.');
    fillSky(table);
  }

  function effectSkyDrop(table, seat, item) {
    const place = thatPlaceOf(table, item);
    if (table.sky && place) {
      skyLeave(table, [place]);
      fillSky(table);
    }
  }

  /* 정상 더미에서 고른 장소: 옆 개활지 하나를 골라 그 자리에 놓고 그곳으로 이동한다. */
  function placeOnSky(table, seat, code) {
    const here = placeOf(table, seat.at);
    const near = table.places.filter((sky) => here && isSky(sky) && Math.abs(sky.row - here.row) + Math.abs(sky.col - here.col) === 1);
    if (!near.length) {
      skyPile(table).unshift(code);
      log(table, '알림 — ' + seat.name + '의 장소 옆에 개활지가 없어 「' + nameOf(code) + '」을(를) 더미 맨 위로 돌려놓았어요.');
      return;
    }
    const options = near.map((sky) => ({ text: skyWord(table, here, sky), effects: [{ op: 'skyPlace', code, sky: sky.uid }] }));
    askOne(table, seat, { code }, options, '');
  }

  function effectSkyPlace(table, seat, item, effect) {
    const sky = placeOf(table, effect.sky);
    if (!sky) {
      return;
    }
    const { row, col } = sky;
    skyLeave(table, [sky]);
    const place = newPlace(table, effect.code, row, col);
    table.places.push(place);
    log(table, '장소 「' + nameOf(effect.code) + '」을(를) 개활지 자리에 놓았어요.');
    walkSeat(table, seat, place.uid);
  }

  Object.assign(SETUP_STEPS, {
    skySpare: (table, step) => (table.skySpare = step.count),
    skyGrid: stepSkyGrid,
    skyRest: stepSkySpare,
  });
  Object.assign(CARD_EFFECTS, {
    rowSlide: effectRowSlide,
    tokenAny: effectTokenAny,
    windBlow: effectWindBlow,
    sweepLand: effectSweepLand,
    toSky: effectToSky,
    skyGo: effectSkyGo,
    skyDrop: effectSkyDrop,
    skyPlace: effectSkyPlace,
  });
