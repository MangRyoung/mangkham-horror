  /* ── 조각 079999_zztheft.js — 핏빛 그림자의 표적 · 시대에 없는 물건 ── */
  /* 12-23 03:34 망령 「시나리오 특수 기믹 있는거 그 외 있으면 정비 해두고」: 위대한 종족의 도시 — 이 시대에 없는 유일한 물건과 동료는
     덱 · 시작 손 · 플레이 영역에서 꺼내 따로 둔다(손에서 빠진 만큼 다시 채운다). */
  function stepLeaveBehind(table, step) {
    const unique = (code) => (MKH.data.card(code) || {}).is_unique && (MKH.data.card(code) || {}).type_code === 'asset';
    const left = (code) => step.codes.includes(code) || Boolean(step.trait && unique(code) && hasTraitCode(code, step.trait));
    seatList(table).forEach((seat) => {
      const taken = seat.deck
        .concat(
          seat.hand,
          seat.play.map((item) => item.code),
        )
        .filter(left);
      if (!taken.length) {
        return;
      }
      const missing = seat.hand.filter(left).length;
      seat.deck = seat.deck.filter((code) => !left(code));
      seat.hand = seat.hand.filter((code) => !left(code));
      seat.play = seat.play.filter((item) => !left(item.code));
      seat.hand.push(...openingHand(seat.deck, missing));
      table.aside.push(...taken);
      autoLog(table, seat.name + ': ' + taken.map((code) => '「' + nameOf(code) + '」').join(' · ') + '을(를) 따로 두었어요(이 시대에 없는 것).');
    });
  }

  /* ── 핏빛 그림자 ── 표적은 장소의 표시(place.marks), 라 치카 로하가 챙긴 것은 그 적의 자원 칸(enemy.res). */
  function stepShadowBack(table, step) {
    const lead = leadOf(table);
    const spots = placesByRules(table, lead, {}, step.rules);
    const found = table.enemies.find((enemy) => step.codes.includes(enemy.code));
    if (found && found.shadow && step.onlyOut) {
      return;
    }
    if (!found && !step.codes.some((code) => table.aside.includes(code))) {
      log(table, '알림 — 그림자 속으로 보낼 「' + nameOf(step.codes[0]) + '」이(가) 없어요.');
      return;
    }
    if (!found) {
      const code = step.codes.find((one) => table.aside.includes(one));
      spawnShadow(table, code, lead, { places: spots });
      return;
    }
    table.minis = (table.minis || []).filter((mini) => mini.uid !== found.uid);
    if (!table.enemies.some((enemy) => enemy.shadow && enemy !== found)) {
      table.minis = [];
    }
    found.exhausted = false;
    conceal(table, found, lead, { places: spots });
  }

  /* 그 적이 있는 곳 — 그림자 속이면 은폐 카드가 놓인 자리. */
  function thiefSpots(table, thief) {
    const minis = (table.minis || []).filter((mini) => mini.uid === thief.uid).map((mini) => placeOf(table, mini.at));
    return (thief.shadow ? minis : [placeOf(table, thief.at)]).filter(Boolean);
  }

  function stepLoot(table, step) {
    const thief = table.enemies.find((enemy) => step.codes.includes(enemy.code));
    const marked = table.places.filter((place) => place.marks > 0);
    if (!thief || !marked.length) {
      log(table, '알림 — 챙길 표적이나 「' + nameOf(step.codes[0]) + '」이(가) 판에 없어요. 뒷면 글대로 손으로 처리해 주세요.');
      return;
    }
    const far = distancesFrom(table, thiefSpots(table, thief));
    const reach = (place) => (far.has(place.uid) ? far.get(place.uid) : Infinity);
    const least = Math.min(...marked.map(reach));
    const options = marked
      .filter((place) => reach(place) === least)
      .map((place) => ({
        text: placeWord(place),
        tile: { place: place.uid },
        effects: [{ op: 'lootTake', place: place.uid, thief: thief.uid, step }],
      }));
    askOne(table, leadOf(table), { code: thief.code }, options, '챙길 표적이 없어요.');
  }

  function effectLootTake(table, seat, item, { place, thief, step }) {
    const spot = placeOf(table, place);
    const enemy = table.enemies.find((one) => one.uid === thief);
    if (!spot || !spot.marks) {
      return;
    }
    spot.marks -= 1;
    if (!step.counter && enemy) {
      enemy.res = (enemy.res || 0) + 1;
    }
    if (step.counter) {
      SETUP_STEPS.counterBy(table, { name: step.counter, by: 1 });
    }
    const count = step.counter ? table.counters.find((one) => one.name === step.counter).value : (enemy || {}).res || 0;
    const goes = step.counter ? '시나리오 참조 카드에' : '「' + nameOf(item.code) + '」에게';
    autoLog(table, '「' + placeWord(spot) + '」의 표적을 ' + goes + ' 놓았어요(' + count + '/' + step.enough + ').');
    const does = (count >= step.enough ? step.done : step.rest).map((line) => MKH.auto.sceneSteps(line)[0]);
    runSteps(
      table,
      item.code,
      does.filter((one) => stepApplies(table, one)),
    );
  }

  Object.assign(SETUP_STEPS, { leaveBehind: stepLeaveBehind, shadowBack: stepShadowBack, loot: stepLoot });
  Object.assign(CARD_EFFECTS, { lootTake: effectLootTake });
  ['leaveBehind', 'shadowBack', 'loot'].forEach((op) => (STEP_WORDS[op] = () => ''));
