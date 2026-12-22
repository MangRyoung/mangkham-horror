  /* ── 조각 0767_parts.js — 한 참조 카드로 여러 부를 하는 시나리오의 준비(얼음과 죽음 · 광기의 심장부 · 고대 문명의 심장부) ── */

  /* 12-23 망령 「시나리오 막간들도 이런 케이스들 다 검토해」: 진행은 부마다 따로 적히는데 탁자는 늘 1부로 펴졌다.
     준비 줄은 「질문 부: … = 1부|2부」와 「[부=2부] 세팅: …」으로 적고, 기록지를 읽어야 하는 일(table.noted = 진행의 칸들, 펼 때만)만 여기서 한다. */
  const takeEverywhere = (table, code) => takeAnywhere(table, code) || takeFromPiles(table, code);

  /* 더미 걷기: SCED 가 나눠 쌓아 둔 더미를 따로 둔 카드로 되돌린다(부마다 다르게 다시 쌓으려고). */
  function stepPilesDown(table, step) {
    const gone = (table.piles || []).filter((pile) => step.names.includes(pile.name));
    table.piles = (table.piles || []).filter((pile) => !gone.includes(pile));
    table.aside.push(...gone.flatMap((pile) => pile.codes));
  }

  /* 기록지의 그 칸에 적힌(줄 긋지 않은) 이름과 카드가 맞나 — 앱의 표기는 「호」가 빠지거나 영어인 것이 있다(테오도시아 갑판 · The Black Stone). */
  function notedCards(table, section, codes) {
    const bare = (name) => String(name || '').replace(/ 호(?= )|[\s"“”]/g, '');
    const names = ((table.noted || {})[section] || []).filter((line) => !line.out).map((line) => bare(line.text));
    return codes.filter((code) => [nameOf(code), (MKH.data.card(code) || {}).name_en].some((name) => names.includes(bare(name))));
  }

  /* 기록지 장소 공개: 기록지의 그 칸에 이름이 적힌 장소를 공개 면으로(처음 공개한 것이 아니니 「공개하면」은 하지 않는다). */
  function stepNotedPlaces(table, step) {
    const noted = notedCards(
      table,
      step.section,
      table.places.map((place) => place.code),
    );
    const found = table.places.filter((place) => !place.revealed && noted.includes(place.code));
    found.forEach((place) => {
      place.revealed = true;
      place.clues = clueCount(table, MKH.data.card(place.code) || {});
    });
    log(
      table,
      found.length
        ? '기록지에 적힌 장소 ' + found.length + '곳을 공개해 두었어요.'
        : '알림 — 기록지에 공개된 장소가 적혀 있으면 그 장소를 공개해 주세요.',
    );
  }

  const strewn = (table) => table.aside.concat((table.piles || []).flatMap((pile) => pile.codes));

  /* 기록지 카드 승점 더미로(치명적인 신기루 2 · 3부 — 「사라진 기억」). */
  function stepNotedVictory(table, step) {
    const found = notedCards(table, step.section, [...new Set(strewn(table))]);
    found.forEach((code) => takeEverywhere(table, code));
    table.victory.push(...found);
    log(
      table,
      found.length
        ? '기록지에 적힌 카드 ' + found.length + '장을 승점 더미에 두었어요: ' + found.map(nameOf).join(', ')
        : '알림 — 기록지의 「사라진 기억」에 적힌 카드가 있으면 승점 더미에 두어 주세요.',
    );
  }

  /* 기록지 장소 놓기(「발견한 기억」): 신기루 장소를 모두 공개 면으로 놓고 나서, 서로 나와 있는 만큼 단서값을 낮춘다. */
  function stepNotedLand(table, step) {
    const found = notedCards(table, step.section, [...new Set(strewn(table))]).filter((code) => (MKH.data.card(code) || {}).type_code === 'location');
    found.forEach((code, index) => {
      takeEverywhere(table, code);
      table.places.push(newPlace(table, code, 1 + Math.floor(index / step.wide), index % step.wide));
    });
    table.places
      .filter((place) => MKH.auto.mirage(place.code))
      .forEach((place) => {
        place.revealed = true;
        place.clues = mirageClues(table, place, clueCount(table, MKH.data.card(place.code) || {}));
      });
    log(
      table,
      found.length
        ? '기록지에 적힌 장소 ' + found.length + '곳을 놓았어요.'
        : '알림 — 기록지의 「발견한 기억」에 적힌 장소가 있으면 판에 놓아 주세요.',
    );
  }

  /* 실종 나누기: 기록지에 실종으로 적힌 탐사대원의 적 + 무작위 이야기 카드로 장소 수만큼 채워 밑에 한 장씩. 나머지는 게임에서 뺀다. */
  function stepMissingUnder(table, step) {
    const people = (table.noted || {})[step.section] || {};
    const english = (code) => (MKH.data.card(code) || {}).name_en;
    const missing = Object.keys(people)
      .filter((code) => people[code].mia && !people[code].out)
      .map(english);
    const places = spotPlaces(table, { trait: step.trait });
    const foes = step.foes.filter((code) => missing.includes(english(code)));
    const cards = shuffle(foes.concat(shuffle(step.stories.slice()).slice(0, Math.max(0, places.length - foes.length))));
    step.foes.concat(step.stories).forEach((code) => takeEverywhere(table, code));
    places.forEach((place) => layUnder(place, cards.splice(0, 1)));
    log(table, '장소 ' + places.length + '곳 밑에 카드를 한 장씩 놓았어요 — 실종된 탐사대원 ' + foes.length + '명이 섞여 있어요.');
  }

  /* 적 밑에 나누기: 카드를 섞어 판의 그 적들 밑에 고르게. */
  function stepDealUnderFoes(table, step) {
    const cards = shuffle(step.codes.filter((code) => takeEverywhere(table, code)));
    const foes = table.enemies.filter((enemy) => sameCard(enemy.code, step.foe));
    cards.forEach((code, index) => foes.length && hideOn(foes[index % foes.length], [code]));
    table.aside.push(...(foes.length ? [] : cards));
  }

  /* 시작 자원: 기본 5 대신 그 수만큼(시작 자원을 바꾸는 카드의 몫은 그대로). */
  function stepStartPurse(table, step) {
    seatList(table).forEach((seat) => (seat.resources = Math.max(0, seat.resources + step.count - START_RESOURCES)));
  }

  /* 보유에서 따로 두기: 펼 때 상자에 없던 카드(다음 부의 장소)를 따로 둔다. 이미 어디든(조사자의 덱 · 손에도) 있으면 그대로 옮긴다. */
  function stepAsideFromBox(table, step) {
    step.codes.forEach((code) => takeEverywhere(table, code) || takeFromInvestigators(table, code));
    table.aside.push(...step.codes);
  }

  Object.assign(SETUP_STEPS, {
    asideFromBox: stepAsideFromBox,
    notedVictory: stepNotedVictory,
    notedLand: stepNotedLand,
    pilesDown: stepPilesDown,
    notedPlaces: stepNotedPlaces,
    missingUnder: stepMissingUnder,
    dealUnderFoes: stepDealUnderFoes,
    startPurse: stepStartPurse,
    placeCluesOff: (table, step) => placesWith(table, step.codes).forEach((place) => (place.clues = 0)),
  });

