  /* ── 조각 079999_zzzculprit.js — 안내의 항목이 시키는 일: 놓인 이야기 자산 거두기 · 납치 · 적에게 토큰 봉인 ── */
  /* 12-23 망령 「손으로 남은거 못해본 것 다 해봐」: 흔적 없이 · 피 묻은 돈의 「캠페인 안내의 항목」이 적어 둔 일. */

  /* 장소에 놓였거나 조사자가 조종하는 그 이야기 자산을 판에서 들어낸다(없으면 거짓). */
  function liftStoryAsset(table, code) {
    const laid = table.places.find((place) => laidIndex(place, code) >= 0);
    if (laid) {
      laid.attach.splice(laidIndex(laid, code), 1);
      return true;
    }
    const owner = seatList(table).find((seat) => seat.play.some((item) => item.code === code));
    const item = owner && liftZoneItem(table, owner, 'play', owner.play.find((one) => one.code === code).uid);
    if (item) {
      table.bag.push(...(item.sealed || []));
      shedAttached(table, item);
    }
    return Boolean(item);
  }

  function stepStoryAway(table, step) {
    if (!liftStoryAsset(table, step.code)) {
      log(table, '알림 — 「' + nameOf(step.code) + '」이(가) 판에 없어요. 있던 곳에서 손으로 옮겨 주세요.');
      return;
    }
    if (step.win) {
      table.victory.push(step.code);
    }
    autoLog(table, '「' + nameOf(step.code) + '」을(를) ' + (step.win ? '승점 더미에 놓았어요.' : '게임에서 뺐어요.'));
  }

  /* 「그 특성 장소의 그 특성 이야기 자산과, 그 더미의 카드를 모두 납치」. */
  function stepAbductAll(table, step) {
    const lead = leadOf(table);
    const taken = laidAssetSpots(table, null, null, { traits: [step.trait] })
      .filter((spot) => hasTrait(placeOf(table, spot.place || table.seats[spot.owner].at) || {}, step.where))
      .map((spot) => spot.code)
      .filter((code) => liftStoryAsset(table, code));
    taken.concat(pileOf(table, step.pile).splice(0)).forEach((code) => abduct(table, code, lead));
  }

  /* 납치된 카드를 섞어 인원 × n장은 그 적에 뒷면으로, 나머지는 그 장소 밑에. */
  function stepAbductedOut(table, step) {
    const enemy = table.enemies.find((one) => one.code === step.enemy);
    const place = table.places.find((one) => one.code === step.place);
    if (!enemy || !place) {
      log(table, '알림 — 「' + nameOf(step.enemy) + '」이나 「' + nameOf(step.place) + '」이(가) 판에 없어 납치된 카드를 나누지 못했어요.');
      return;
    }
    const cards = shuffle(pileOf(table, ABDUCTED).splice(0));
    const held = cards.splice(0, step.count * table.order.length);
    hideOn(enemy, held);
    layUnder(place, cards);
    autoLog(
      table,
      '납치된 카드 ' +
        held.length +
        '장을 「' +
        nameOf(enemy.code) +
        '」에 붙이고, ' +
        cards.length +
        '장을 「' +
        placeWord(place) +
        '」 밑에 놓았어요.',
    );
  }

  /* 주머니의 그 토큰을 적에게 — 적힌 적이 판에 있으면 그 적, 없으면 고른 적. */
  function effectSealOnFoe(table, seat, item, effect) {
    const enemy = table.enemies.find((one) => effect.first && sameCard(one.code, effect.first)) || targetEnemy(table);
    const at = table.bag.indexOf(effect.token);
    if (!enemy || at < 0) {
      log(table, '알림 — ' + (enemy ? '주머니에 그 토큰이 없어요.' : '토큰을 봉인할 적이 없어요.'));
      return;
    }
    table.bag.splice(at, 1);
    enemy.sealed = (enemy.sealed || []).concat(effect.token);
    autoLog(table, '「' + tokenName(effect.token) + '」 토큰을 「' + nameOf(enemy.code) + '」에게 봉인했어요.');
  }

  /* 그 적에 봉인된 토큰을 모두 풀고, 푼 수만큼 자원 칸에(공포로 센다). */
  function stepSealsToHorror(table, step) {
    const enemy = table.enemies.find((one) => sameCard(one.code, step.code));
    const freed = enemy ? (enemy.sealed || []).splice(0) : [];
    if (!freed.length) {
      return;
    }
    table.bag.push(...freed);
    enemy.res = (enemy.res || 0) + freed.length;
    autoLog(table, '「' + nameOf(enemy.code) + '」에게 봉인된 토큰 ' + freed.length + '개를 풀고 공포 ' + enemy.res + '(적 창의 자원 칸)이 됐어요.');
  }

  /* 따로 둔 그 특성 적 하나를 무작위로, 나와 교전한 채로 — 이어지는 일의 「고른 적」이 된다. */
  function effectAsideFoeOnMe(table, seat, item, effect) {
    const foes = table.aside.filter((code) => typeOf(code) === 'enemy' && hasTraitCode(code, effect.trait));
    const code = shuffle(foes.slice())[0];
    if (!code) {
      log(table, '알림 — 따로 둔 그 특성의 적이 없어요.');
      return;
    }
    takeAside(table, code);
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: false, at: seat.at, engaged: seat.id };
    table.enemies.push(enemy);
    table.target = enemy.uid;
    autoLog(table, '따로 둔 「' + nameOf(code) + '」이(가) ' + seat.name + '과(와) 교전한 채로 나왔어요.');
  }

  function stepHolderDo(table, step) {
    seatList(table)
      .filter((seat) => seat.play.some((item) => sameCard(item.code, step.code)))
      .forEach((seat) => runEffects(table, seat, { code: step.code }, step.effects));
  }

  Object.assign(CARD_EFFECTS, { sealOnFoe: effectSealOnFoe, asideFoeOnMe: effectAsideFoeOnMe });
  Object.assign(SETUP_STEPS, {
    storyAway: stepStoryAway,
    abductAll: stepAbductAll,
    abductedOut: stepAbductedOut,
    sealsToHorror: stepSealsToHorror,
    holderDo: stepHolderDo,
  });
  ['storyAway', 'abductAll', 'abductedOut', 'sealsToHorror', 'holderDo'].forEach((op) => (STEP_WORDS[op] = () => ''));
