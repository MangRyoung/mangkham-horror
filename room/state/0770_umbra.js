  /* ── 조각 0770_umbra.js — 「그림자 속 장소」: 장소 둘레 빈 칸에 놓는 은폐 카드(흔적도 없이 · 열쇠 의회의 마지막) ── */

  /* 12-23 03:34 망령 「진홍색 열쇠처럼 시나리오 특수 기믹 있는거 그 외 있으면 정비 해두고」:
     table.shade = { pile(바깥세계 더미 이름), spots: [왼쪽 · 가운데 · 오른쪽에 놓인 장소 번호 | ''] }. 이것이 있는 동안 은폐 카드(table.minis)는 장소가 아니라
     빈 칸(mini.cell = [줄, 칸])에 놓이고, 이웃한 장소 모두에 「있는」 것으로 친다. mini.spot(0 · 1 · 2)이 있으면 그 자리의 장소를 드러내는 카드, mini.open 이면 드러난 채 남은 것. */
  const UMBRA_SPOTS = ['왼쪽', '가운데', '오른쪽'];
  const CELL_SIDES = { 왼쪽: [0, -1], 오른쪽: [0, 1], 위: [-1, 0], 아래: [1, 0] };
  const sameCell = (left, right) => left[0] === right[0] && left[1] === right[1];
  const cellBeside = (place, side) => [place.row + CELL_SIDES[side][0], place.col + CELL_SIDES[side][1]];
  const isBeside = (place, cell) => Math.abs(place.row - cell[0]) + Math.abs(place.col - cell[1]) === 1;

  function miniTouches(table, mini, placeUid) {
    const place = mini.cell && placeOf(table, placeUid);
    return mini.cell ? Boolean(place) && isBeside(place, mini.cell) : mini.at === placeUid;
  }

  /* 드러내거나 봤을 때 부르는 이름: 적 · 미끼 · 왼쪽|가운데|오른쪽 장소. */
  function miniFace(table, mini) {
    if (mini.spot !== undefined) {
      return UMBRA_SPOTS[mini.spot];
    }
    return mini.uid && table.enemies.some((enemy) => enemy.uid === mini.uid) ? '적' : '미끼';
  }

  function miniName(table, mini) {
    const face = miniFace(table, mini);
    const enemy = face === '적' && table.enemies.find((one) => one.uid === mini.uid);
    return enemy ? '「' + nameOf(enemy.code) + '」' : face === '미끼' ? '미끼' : '「잔재의 도시」 ' + face;
  }

  /* 지금 주요목적이 「탑 옆에는 놓지 못한다」고 하면 그 특성 장소의 옆 칸은 뺀다. */
  function barredCell(table, cell) {
    const traits = currentThreadCodes(table).flatMap((code) => MKH.auto.umbraBars(code));
    return table.places.some((place) => isBeside(place, cell) && traits.some((trait) => hasTrait(place, trait)));
  }

  function umbraCells(table, places) {
    const seen = new Set(table.places.map((place) => place.row + ',' + place.col));
    return places
      .flatMap((place) => Object.keys(CELL_SIDES).map((side) => cellBeside(place, side)))
      .filter((cell) => !seen.has(cell.join()) && !barredCell(table, cell) && seen.add(cell.join()));
  }

  /* 가능한 한 고르게: 한 장씩, 이미 놓인 은폐 카드가 가장 적은 빈 칸(같으면 무작위)에. */
  function dealToCells(table, minis, cells) {
    const load = (cell) => (table.minis || []).filter((mini) => mini.cell && sameCell(mini.cell, cell) && !minis.includes(mini)).length;
    const loads = shuffle(cells.slice()).map((cell) => ({ cell, count: load(cell) }));
    minis.forEach((mini) => {
      const [least] = loads.sort((left, right) => left.count - right.count);
      mini.cell = least.cell.slice();
      mini.at = '';
      least.count += 1;
    });
  }

  /* 그 장소들 둘레에. 빈 칸이 하나도 없으면 판의 다른 장소 둘레로. */
  function dealAround(table, minis, places) {
    const near = umbraCells(table, places);
    const cells = near.length ? near : umbraCells(table, table.places);
    if (cells.length) {
      dealToCells(table, minis, cells);
    }
  }

  /* 은폐 키워드로 장소에 놓인 카드(그림자 속 적)도 이 시나리오에서는 그 장소 둘레의 빈 칸으로 — settleBoard 가 부른다. */
  function settleMinis(table) {
    if (table.shade) {
      (table.minis || [])
        .filter((mini) => !mini.cell && mini.at)
        .forEach((mini) =>
          dealAround(
            table,
            [mini],
            table.places.filter((place) => place.uid === mini.at),
          ),
        );
    }
  }

  const newMini = (table, fields = {}) => Object.assign({ id: nextUid(table), uid: '', at: '' }, fields);
  const decoys = (table, count) => Array.from({ length: count }, () => newMini(table));
  const cityMinis = (table) => UMBRA_SPOTS.map((_, spot) => newMini(table, { spot }));

  /* ── 준비 · 뒷면의 일 ── */
  const DECOY_COUNTS = {
    파멸: (table) => table.agenda.doom || 0,
  };

  /* 「미끼 1」 · 「미끼 2인원」(조사자마다 둘) · 「미끼 파멸」. */
  function decoyCount(table, word = '0') {
    const each = word.match(/^(\d+)인원$/);
    if (each) {
      return Number(each[1]) * table.order.length;
    }
    return DECOY_COUNTS[word] ? DECOY_COUNTS[word](table) : MKH.auto.count(word, table.order.length);
  }

  function stepUmbra(table, step) {
    const place = placesWith(table, step.codes)[0];
    if (!place) {
      return;
    }
    const pile = pileOf(table, step.pile);
    table.shade = { pile: step.pile, spots: UMBRA_SPOTS.map(() => pile.shift() || '') };
    table.minis = shuffle(cityMinis(table).concat(decoys(table, decoyCount(table, step.decoys))));
    dealToCells(
      table,
      table.minis,
      step.sides.map((side) => cellBeside(place, side)),
    );
    autoLog(
      table,
      '「' +
        step.pile +
        '」 맨 위 3장을 그림자 속에 놓고, 은폐 카드 ' +
        table.minis.length +
        '장을 섞어 「' +
        nameOf(place.code) +
        '」 둘레에 놓았어요.',
    );
  }

  /* 탑: 그림자 속 장소와 더미를 걷고, 은폐 카드를 그 장소 둘레에 새로 두른다 — 잔재의 도시 석 장이나 그 적의 카드 + 미끼. */
  function stepUmbraRing(table, step) {
    const place = placesWith(table, step.codes)[0];
    if (!place) {
      return;
    }
    if (table.shade && table.shade.pile) {
      table.piles = (table.piles || []).filter((pile) => pile.name !== table.shade.pile);
    }
    const enemy = step.foe && table.enemies.find((one) => step.foe.split('|').includes(one.code));
    const main = enemy ? [newMini(table, { uid: enemy.uid })] : cityMinis(table);
    table.shade = { pile: '', spots: [] };
    table.minis = shuffle(main.concat(decoys(table, decoyCount(table, step.decoys))));
    dealAround(table, table.minis, [place]);
    autoLog(table, '은폐 카드 ' + table.minis.length + '장을 섞어 「' + nameOf(place.code) + '」 둘레에 놓았어요.');
  }

  /* 놓인 자리는 그대로 두고 카드만 섞는다(다른 세계의 공포 · 초차원적인 공포 · 초대받지 않은 세계). 드러난 미끼도 다시 덮는다. */
  function shuffleMinis(table, minis) {
    const faces = shuffle(minis.map(({ uid, spot }) => ({ uid, spot })));
    minis.forEach((mini, index) => {
      mini.uid = faces[index].uid;
      mini.spot = faces[index].spot;
      coverMini(mini);
    });
  }

  function coverMini(mini) {
    delete mini.seen;
    delete mini.open;
    if (mini.spot === undefined) {
      delete mini.spot;
    }
  }

  function stepShuffleMinis(table) {
    shuffleMinis(table, table.minis || []);
    autoLog(table, '은폐 카드 ' + (table.minis || []).length + '장을 모두 덮어 섞고, 있던 자리에 다시 놓았어요.');
  }

  Object.assign(SETUP_STEPS, { umbra: stepUmbra, umbraRing: stepUmbraRing, shuffleMinis: stepShuffleMinis });

  /* ── 드러내기 ── */
  /* 고른 칸(없으면 그 장소 둘레 모두)에서: 본 것 가운데 미끼가 아닌 것 → 안 본 것 → 본 미끼. */
  function pickToExpose(table, placeUid, cell) {
    const here = minisAt(table, placeUid).filter((mini) => !mini.open && (!cell || (mini.cell && sameCell(mini.cell, cell))));
    const groups = [(mini) => mini.seen && mini.seen !== '미끼', (mini) => !mini.seen, (mini) => mini.seen === '미끼'];
    const pool = groups.map((fits) => here.filter(fits)).find((group) => group.length) || [];
    return pool[Math.floor(Math.random() * pool.length)];
  }

  /* 둘레의 카드를 드러낼 때 제 규칙이 있는 장소(중력을 거스르는 오르막 · 높이 솟은 탑꼭대기)와 그림자 속 장소. 했으면 true. */
  function exposeInUmbra(table, place, seat, mini) {
    const rule = table.shade && MKH.auto.umbraRule(place.code);
    if (rule) {
      UMBRA_RULES[rule.how](table, place, seat, mini, rule);
      return true;
    }
    if (table.shade && mini.spot !== undefined) {
      exposeSpot(table, place, seat, mini);
      return true;
    }
    return false;
  }

  const UMBRA_RULES = {
    /* 왼쪽 → 가운데 → 오른쪽 차례로 드러나야 한다. 다음 차례면 드러난 채 두고, 아니면 둘레를 모두 덮는다(섞지 않음). */
    차례: (table, place, seat, mini) => {
      const around = minisAt(table, place.uid);
      const next = around.filter((one) => one.open).length;
      log(table, seat.name + ': 은폐 카드를 드러냈어요 — ' + miniName(table, mini) + '.');
      if (mini.spot !== next) {
        around.forEach((one) => delete one.open);
        mini.seen = miniFace(table, mini);
        autoLog(table, '다음 차례(' + UMBRA_SPOTS[next] + ')가 아니라 둘레의 은폐 카드를 모두 다시 덮었어요(섞지 않음).');
        return;
      }
      mini.open = true;
      autoLog(
        table,
        next + 1 < UMBRA_SPOTS.length
          ? '차례가 맞아 드러난 채 두었어요 — 은폐 카드를 하나 더 드러내도 돼요(다음은 ' + UMBRA_SPOTS[next + 1] + ').'
          : '차례대로 모두 드러났어요 — 이제 탑꼭대기로 들어갈 수 있어요.',
      );
    },
    /* 의태하는 대적자의 카드면 피해 3을 주고 모두 덮어 섞고, 미끼면 드러난 채 둔다. */
    피해: (table, place, seat, mini, rule) => {
      const enemy = mini.uid && table.enemies.find((one) => one.uid === mini.uid);
      log(table, seat.name + ': 은폐 카드를 드러냈어요 — ' + miniName(table, mini) + '.');
      if (!enemy) {
        mini.open = true;
        return;
      }
      enemy.damage += rule.count;
      autoLog(table, '「' + nameOf(enemy.code) + '」이(가) 피해 ' + rule.count + '을(를) 받았어요. 은폐 카드를 모두 덮어 섞었어요.');
      shuffleMinis(table, table.minis);
      if (enemy.damage >= enemyHealth(table, enemyCard(enemy), enemy)) {
        defeatEnemy(table, enemy.uid);
      }
    },
  };

  /* 「왼쪽 · 가운데 · 오른쪽」이 드러났다: 그 자리의 장소를 은폐 카드가 있던 칸에 덮인 채 놓고, 그 칸의 다른 은폐 카드는 새 장소 둘레로,
     더미 맨 위 1장이 빈 자리를 채우며 그 장소의 은폐를 푼다. 「드러낼 때」 글은 새 장소의 뒷면(드러나면 …)에. */
  function exposeSpot(table, from, seat, mini) {
    const code = table.shade.spots[mini.spot];
    table.minis = table.minis.filter((one) => one !== mini);
    if (!code) {
      log(table, '알림 — 그림자 속 ' + UMBRA_SPOTS[mini.spot] + ' 자리가 비어 있어요.');
      return;
    }
    const place = newPlace(table, code, mini.cell[0], mini.cell[1]);
    table.places.push(place);
    log(table, seat.name + ': 그림자 속 ' + UMBRA_SPOTS[mini.spot] + '의 장소를 드러냈어요 — 「' + nameOf(code) + '」을(를) 그 칸에 놓았어요.');
    const crowded = table.minis.filter((one) => one.cell && sameCell(one.cell, mini.cell));
    dealAround(table, crowded, [place]);
    refillSpot(table, mini.spot, place);
    runEffects(table, seat, { code, place: place.uid }, MKH.auto.umbraForced(code, UMBRA_SPOTS[mini.spot]));
    happen('장소 드러남', { seat: seat.id, place: place.uid });
  }

  function refillSpot(table, spot, place) {
    const code = pileOf(table, table.shade.pile).shift() || '';
    table.shade.spots[spot] = code;
    if (!code) {
      log(table, '알림 — 「' + table.shade.pile + '」 더미가 비어 그림자 속 ' + UMBRA_SPOTS[spot] + ' 자리를 채우지 못했어요.');
      return;
    }
    const fresh = shuffle([newMini(table, { spot })].concat(decoys(table, MKH.auto.umbraConceal(code))));
    dealAround(table, fresh, [place]);
    table.minis = table.minis.concat(fresh);
    autoLog(table, '더미 맨 위 1장으로 ' + UMBRA_SPOTS[spot] + ' 자리를 채우고, 은폐 카드 ' + fresh.length + '장을 새 장소 둘레에 놓았어요.');
  }

  /* 의태하는 대적자: 공격이나 카드로 피해를 받으려 하면 은폐 카드 하나를 드러낸다 — 미끼면 그 피해를 취소하고 드러난 채, 아니면 받고 드러난 것을 덮어 섞는다. */
  function decoyShields(table, enemy) {
    const hidden = shuffle((table.minis || []).filter((mini) => !mini.open));
    if (!table.shade || !autoOn(table) || !hidden.length || !MKH.auto.decoyShield(enemy.code)) {
      return false;
    }
    const mini = hidden.find((one) => one.seen && one.seen !== '미끼') || hidden.find((one) => !one.seen) || hidden[0];
    if (miniFace(table, mini) === '미끼') {
      mini.open = true;
      autoLog(table, '「' + nameOf(enemy.code) + '」 — 드러난 은폐 카드가 미끼라 그 피해를 취소했어요.');
      return true;
    }
    shuffleMinis(table, table.minis);
    autoLog(table, '「' + nameOf(enemy.code) + '」 — 드러난 은폐 카드가 진짜라 피해를 그대로 받아요. 은폐 카드를 모두 덮어 섞었어요.');
    return false;
  }

  /* ── 손으로: 은폐 카드 보기 · 옮기기 · 자리 바꾸기, 그림자 속 장소 바꾸기(석상의 광야 · 외계의 경계지) ── */
  const miniById = (table, id) => (table.minis || []).find((mini) => mini.id === id);

  /* 판에서 고른 은폐 카드를 드러낸다 — 그 조사자가 이웃해 있으면 그 장소에서, 아니면 이웃한 장소에서. */
  function exposeById(table, seat, id) {
    const mini = miniById(table, id);
    const near = table.places.filter((place) => miniTouches(table, mini, place.uid));
    const from = near.find((place) => place.uid === seat.at) || near[0];
    if (from && !mini.open) {
      revealMini(table, from.uid, seat, mini);
    }
  }

  function peekCell(table, seat, id) {
    const mini = miniById(table, id);
    mini.seen = miniFace(table, mini);
    log(table, seat.name + ': 은폐 카드 1장을 드러내지 않고 봤어요 — ' + miniName(table, mini) + '.');
  }

  function moveMiniTo(table, id, cell) {
    miniById(table, id).cell = cell;
    log(table, '은폐 카드 1장을 다른 칸으로 옮겼어요.');
  }

  function swapCells(table, id, otherId) {
    const [one, other] = [miniById(table, id), miniById(table, otherId)];
    [one.cell, other.cell] = [other.cell, one.cell];
    log(table, '은폐 카드 2장의 자리를 바꿨어요.');
  }

  function dropMini(table, id) {
    const mini = miniById(table, id);
    table.minis = table.minis.filter((one) => one !== mini);
    log(table, '은폐 카드 1장을 치웠어요 — ' + miniName(table, mini) + '.');
  }

  function swapSpots(table, left, right) {
    const spots = table.shade.spots;
    [spots[left], spots[right]] = [spots[right], spots[left]];
    log(table, '그림자 속 ' + UMBRA_SPOTS[left] + ' ↔ ' + UMBRA_SPOTS[right] + ' 장소의 자리를 바꿨어요.');
  }

  function peekSpot(table, seat, spot) {
    log(table, seat.name + ': 그림자 속 ' + UMBRA_SPOTS[spot] + ' 장소의 앞면을 봤어요 — 「' + nameOf(table.shade.spots[spot]) + '」.');
  }
