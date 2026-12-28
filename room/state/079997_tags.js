  /* ── 조각 079997_tags.js — 이름표(「이치타카의 사냥감」 · 「납치범」) · 장소에 적힌 목표 · 한 장짜리 장치들 ── */
  /* 12-22 10:50 망령 「차례대로 전부」(한 장짜리 장치): 「…을 기억하세요 — 그 적이 이치타카의 사냥감입니다」처럼 판의 적 · 장소 하나를 가리켜 두는 것.
     구문의 카드 번호 자리에 「#이름표」를 적으면 그 이름표가 붙은 것을 가리킨다(적 모두 … 카드 #X · 이름 적 있음 #X · 늘 모든 적 카드 #X · @ #X). 적 · 장소 창에서 손으로도 붙인다. */
  const tagWord = (text) => text.trim().replace(/\s+/g, '_');
  const tagText = (text) => text.replace(/_/g, ' ');

  function codeFits(codes, thing) {
    return codes.includes(thing.code) || Boolean(thing.tag && codes.includes('#' + thing.tag));
  }

  function setTag(table, thing, text) {
    const word = tagWord(text || '');
    if (word) {
      thing.tag = word;
      /* 그 카드가 판을 떠난 뒤에도 누구였는지(결말 「납치범이 ○○였다면」). */
      table.tagWas = Object.assign({}, table.tagWas, { [word]: thing.code });
      log(
        table,
        '「' + (table.places.includes(thing) ? placeWord(thing) : nameOf(thing.code)) + '」에 이름표 「' + tagText(word) + '」을(를) 붙였어요.',
      );
    } else {
      delete thing.tag;
    }
  }

  function effectFoeTag(table, seat, item, effect) {
    const enemy = targetEnemy(table);
    if (enemy) {
      setTag(table, enemy, effect.tag);
    }
  }

  function effectPlaceTag(table, seat, item, effect) {
    const place = hereOf(table, item);
    if (place) {
      setTag(table, place, effect.tag);
    }
  }

  function stepTag(table, step) {
    if (step.newest) {
      const spot = boardPlaceOf(table, step.codes);
      const enemy = table.enemies.filter((one) => spot && one.at === spot.uid && !one.tag).pop();
      return enemy ? setTag(table, enemy, step.tag) : undefined;
    }
    /* 자리로 가리키는 장소(「칸:줄,칸」 — 덮인 채 무작위로 놓인 장소의 시작 자리). */
    const cell = step.codes[0].startsWith(CELL_MARK) ? boardPlaceOf(table, step.codes) : null;
    return table.places
      .concat(table.enemies)
      .filter((one) => one === cell || step.codes.some((code) => sameCard(one.code, code)))
      .forEach((one) => setTag(table, one, step.tag));
  }

  /* 지금 주요사건에 그 규칙(「늘 모든 적: 다른 파멸 빼기」)이 있는가. */
  function agendaRule(table, rule) {
    const code = table.agenda.codes[table.agenda.at];
    return Boolean(code) && MKH.auto.always(code).some((line) => line.parts.some((part) => part.rule === rule));
  }

  /* 장소에 적힌 목표(묘비명 없는 묘지 · 송골매 곶 진입로): 이루면 주요목적을 넘긴다. 같은 주요목적에서 한 번만. */
  /* 12-28 칸 이름 검토: 한 번 했다는 표시를 주요사건 · 주요목적의 목표(table.objectiveDone — 07_cards.js)와 한 칸에 적어 서로 지웠다 — 둘 다 이룬 판에서는 조작마다 번갈아 다시 울린다. 칸을 가른다(placeGoalDone). */
  function checkPlaceObjectives(table, event) {
    const act = table.act && table.act.codes[table.act.at];
    if (!act || table.act.done || !autoOn(table)) {
      return;
    }
    table.places
      .filter((place) => place.revealed && table.placeGoalDone !== act + '@' + place.code)
      .forEach((place) => {
        if (MKH.auto.objectives(place.code).some((goal) => OBJECTIVE_MET[goal.goal](table, goal, event, 'act'))) {
          table.placeGoalDone = act + '@' + place.code;
          advance(table, 'act');
          autoLog(table, '「' + placeWord(place) + '」에 적힌 목표를 이뤄 주요목적을 넘겼어요.');
        }
      });
  }

  /* ── 길: 연결 기호에 없는 길을 놓고 끊는다(place.linked — 양쪽에 상대 uid). ── */
  function setRoad(table, from, to, on) {
    [
      [from, to],
      [to, from],
    ].forEach(([place, other]) => {
      const rest = (place.linked || []).filter((uid) => uid !== other.uid);
      place.linked = on ? rest.concat(other.uid) : rest;
    });
    log(table, '「' + placeWord(from) + '」 ↔ 「' + placeWord(to) + '」 ' + (on ? '사이에 길을 놓았어요.' : '사이의 길을 끊었어요.'));
  }

  const roadBetween = (from, to) => (from.linked || []).includes(to.uid);

  function stepRoad(table, step) {
    const [from, to] = step.ends.map((codes) => boardPlaceOf(table, codes));
    if (from && to && from !== to && roadBetween(from, to) !== step.on) {
      setRoad(table, from, to, step.on);
    }
  }

  /* 「열쇠를 조종하는 동안 · 환기로가 열려 있는 동안 이어져 있다」(구문 「늘 여기 장막 조건 …: 길 여기와 카드 X」): 조작마다 맞춘다. */
  function syncRoads(table) {
    if (!autoOn(table)) {
      return;
    }
    table.places.forEach((place) => {
      const source = { code: place.code, place: place.uid, at: place.uid };
      MKH.auto
        .always(place.code)
        .filter((line) => line.who === '여기 장막')
        .forEach((line) =>
          line.parts
            .filter((part) => part.rule === '길')
            .forEach((part) => {
              const on = place.revealed && alwaysHolds(table, { source, line }, null);
              table.places
                .filter((other) => other !== place && wayFits(table, part, other) && roadBetween(place, other) !== Boolean(on))
                .forEach((other) => setRoad(table, place, other, Boolean(on)));
            }),
        );
    });
  }

  /* 순환(Circle) 행동에서 연 판정인가 — 장소 단추의 이름이 「순환 …」. */
  function circleTest(table) {
    const code = nowTest(table).source;
    return Boolean(code) && table.places.some((place) => place.code === code) && MKH.auto.buttons(code).some((one) => one.label.startsWith('순환'));
  }

  /* 무한한 문간: 덱 맨 위를 버리고, 손 · 플레이 영역의 같은 카드마다 공포 1이나 그 카드 버리기. */
  function effectTopOrTwin(table, seat, item) {
    const code = seat.deck.shift();
    if (!code) {
      return;
    }
    if (isWeakness(code)) {
      seat.deck.unshift(code);
      drawCard(table, seat, false);
      return;
    }
    seat.discard.push(code);
    log(table, seat.name + ': 덱 맨 위 「' + nameOf(code) + '」을(를) 버렸어요.');
    const twins = seat.hand.filter((held) => sameCard(held, code)).length + seat.play.filter((asset) => sameCard(asset.code, code)).length;
    const choices = ['공포 +1', '사본 버리기 ' + code].map((text) => MKH.auto.parseEffects(text));
    Array.from({ length: twins }).forEach(() =>
      askOne(table, seat, item, [
        { text: '공포 1 (손 · 플레이 영역에 같은 카드가 있어요)', effects: choices[0] },
        { text: '「' + nameOf(code) + '」 한 장 버리기', effects: choices[1] },
      ]),
    );
  }

  function effectCopyDrop(table, seat, item, effect) {
    const held = seat.hand.findIndex((code) => sameCard(code, effect.code));
    if (held >= 0) {
      seat.discard.push(...seat.hand.splice(held, 1));
      return;
    }
    const asset = seat.play.find((one) => sameCard(one.code, effect.code));
    if (asset) {
      leaveZone(table, seat, 'play', asset.uid, false);
    }
  }

  Object.assign(CARD_EFFECTS, {
    foeTag: effectFoeTag,
    placeTag: effectPlaceTag,
    topOrTwin: effectTopOrTwin,
    copyDrop: effectCopyDrop,
  });
  Object.assign(SETUP_STEPS, { tag: stepTag, road: stepRoad });
  Object.assign(IF_CHECKS, {
    circle: circleTest,
    mirageGone: (table, seat, cond, item) => {
      const here = hereOf(table, item);
      const mirage = here && MKH.auto.mirage(here.code);
      return Boolean(mirage) && mirageShown(table, mirage) >= mirage.codes.length;
    },
    foeBody: (table) => Boolean((table.enemies.find((enemy) => enemy.uid === eventOf(table).enemy) || {}).body),
    leftMarked: (table) => ((placeOf(table, eventOf(table).from) || {}).marks || 0) > 0,
    tagSpot: (table, seat, cond) => Boolean(seat) && ((placeOf(table, seat.at) || {}).tag || '') === cond.tag,
    tagClean: (table, seat, cond) => {
      const spots = table.places.filter((place) => place.tag === cond.tag);
      return spots.length > 0 && spots.every((place) => place.revealed && !place.clues);
    },
  });
