  /* ── 조각 0769_carry.js — 서막에서 이어받기(헴록 베일): 손 카드 · 자원 · 단서 · 자산 하나, 줄 그은 주민 빼기 ── */

  /* 12-23 03:34 망령 「시나리오 특수 기믹 있는거 그 외 있으면 정비 해두고」: 서막을 마치면 조사자마다 손 카드(시작 장수까지) · 자원(시작 개수까지) · 단서 · 자산 하나를 들고
     낮 시나리오로 간다 — 새로 뽑지도 멀리건도 하지 않고 외상도 다시 받지 않는다. 줄은 「서막: 이어 주기 부=…」 · 「서막: 이어받기 시점=…」, 고르기는 펴기 창(dialogs.js carryHtml). */
  function carries(table, line) {
    return line && (!line.key || line.answers.includes((table.answers || {})[line.key]));
  }

  const preludeLine = (reference, gives) => MKH.auto.records(reference, 'prelude').find((line) => line.gives === gives);
  const givesPrelude = (table) => Boolean(table && carries(table, preludeLine(table.ref, true)));
  const takesPrelude = (reference, answers) => Boolean(carries({ answers }, preludeLine(reference, false)));

  /* 하나만 유지할 수 있는 자산(플레이 영역에 두고 시작하는 카드는 늘 남는다). */
  function carryAssets(seat) {
    const starts = (code) => MKH.auto.has(code, 'permanent') || MKH.auto.has(code, 'startsInPlay');
    return seat.play.filter((item) => (MKH.data.card(item.code) || {}).type_code === 'asset' && !starts(item.code));
  }

  function carrySeat(table, old, keep) {
    const seat = table.seats[old.id];
    const pool = seat.deck.concat(seat.hand);
    const take = (code) => pool.includes(code) && Boolean(pool.splice(pool.indexOf(code), 1));
    const left = old.play.slice();
    /* 새 카드 자리에 서막의 그 카드(토큰 · 붙은 카드 그대로)를. */
    const same = (item) => {
      const at = left.findIndex((one) => one.code === item.code);
      return at < 0 ? item : broughtOver(table, left.splice(at, 1)[0], take);
    };
    const asset = carryAssets(old).find((item) => item.uid === keep);
    seat.play = seat.play.map(same);
    if (asset && take(asset.code)) {
      seat.play.push(broughtOver(table, asset, take));
    }
    seat.hand = old.hand.filter(take);
    seat.deck = shuffle(pool);
    Object.assign(seat, {
      attachAsks: [],
      mulligan: false,
      resources: Math.min(old.resources, seat.resources),
      clues: old.clues,
      damage: old.damage,
      horror: old.horror,
    });
    log(
      table,
      seat.name +
        ': 서막에서 이어받았어요 — 손 ' +
        seat.hand.length +
        '장 · 자원 ' +
        seat.resources +
        ' · 단서 ' +
        seat.clues +
        (asset ? ' · 「' + nameOf(asset.code) + '」' : '') +
        '.',
    );
    if (seat.hand.length > OPENING_HAND) {
      log(
        table,
        '알림 — ' +
          seat.name +
          ': 손이 시작 장수(' +
          OPENING_HAND +
          '장)보다 많아요. ' +
          (seat.hand.length - OPENING_HAND) +
          '장을 골라 덱에 섞어 주세요.',
      );
    }
  }

  function broughtOver(table, item, take) {
    (item.attached || []).forEach((one) => take(one.code));
    return Object.assign(structuredClone(item), { uid: nextUid(table), exhausted: false });
  }

  /* carry = { from(서막 탁자), keep: { 조사자 id: 자산 uid } } — setup 이 자리에 앉힌 바로 뒤에. */
  function takePrelude(table, carry) {
    table.order.filter((id) => carry.from.seats[id]).forEach((id) => carrySeat(table, carry.from.seats[id], carry.keep[id] || ''));
  }

  /* 기록지에서 이름에 줄을 그은 주민은 게임에서 뺀다(뒤의 「카드 놓기」도 told.dropped 의 카드는 놓지 않는다). 손으로 그은 줄(칸의 out)이 끝내기가 적은 표시보다 먼저. */
  function stepDropCrossed(table, step) {
    const marks = (table.told || {}).marks || {};
    const gone = step.pairs.filter(([section]) => marks[section] === 'out').map(([, code]) => code);
    table.told = Object.assign({}, table.told, { dropped: gone });
    const names = gone.filter((code) => takeAnywhere(table, code) || takeFromPiles(table, code)).map(nameOf);
    if (names.length) {
      log(table, '기록지에서 줄을 그은 주민을 뺐어요: ' + names.join(', '));
    }
  }

  /* 주민 세우기: 줄을 긋지 않은 주민을 그 장소에 — 기록지의 친밀도가 least 이상이면 자산 면으로 장소에 놓고, 모자라면 뒷면(적)으로 세운다(마지막 저녁). */
  function stepStandResident(table, step) {
    const place = boardPlaceOf(table, [step.place]);
    if (((table.told || {}).marks || {})[step.section] === 'out' || !place) {
      return;
    }
    const near = Number(((table.noted || {})[step.section] || {}).n) || 0;
    const friend = near >= step.least;
    if (!pullFace(table, step.code)) {
      return;
    }
    if (friend) {
      place.attach = (place.attach || []).concat(step.code);
    } else {
      table.enemies.push({ uid: nextUid(table), code: step.code + 'b', damage: 0, exhausted: false, at: place.uid, engaged: '', clues: 0 });
    }
    const why = step.least > 0 && step.least < Infinity ? ' (친밀도 ' + near + ' — ' + step.least + ' 이상이면 자산)' : '';
    log(table, '「' + nameOf(step.code) + '」을(를) 「' + placeWord(place) + '」에 ' + (friend ? '자산' : '적') + ' 면으로 놓았어요' + why + '.');
  }

  /* 춤을 춘 주민(가장 긴 밤): 기록지에 그 글이 있으면 조사자 한 명이 조종한다. */
  /* 펴는 동안은 table.told, 하고 있는 동안은 이어 둔 진행의 기록지 + 이번에 적은 줄. */
  function toldHas(table, text) {
    const run = !table.told && table.run ? MKH.store.get('campaigns', table.run) : null;
    const told = table.told || MKH.campaign.toldHere(run, table.ref);
    return (told.lines || []).concat(table.logNotes || []).includes(text);
  }

  function stepGiveIfTold(table, step) {
    if (toldHas(table, step.text)) {
      stepGiveAsk(table, { codes: [step.code] });
    }
  }

  function stepStartClues(table, step) {
    seatList(table).forEach((seat) => (seat.clues += step.count));
    log(table, '조사자마다 단서 ' + step.count + '개를 받고 시작해요.');
  }

  /* 피로 토큰(둘째 · 마지막 날 새벽): 기호가 아닌 토큰을 n번 무작위로 보고, 캠페인이 끝날 때까지 값이 1 낮은 것으로 바꾼다.
     상자에 든 장수가 모자라 바꿀 수 없는 토큰이면 다른 것을 다시 본다. */
  const BOXED = { '+1': 3, 0: 4, '-1': 5, '-2': 4, '-3': 3, '-4': 2, '-5': 2, '-6': 1, '-7': 1, '-8': 1 };
  const LOWER = Object.fromEntries(['+1', '0', '-1', '-2', '-3', '-4', '-5', '-6', '-7'].map((token, index, all) => [token, all[index + 1] || '-8']));

  const countBy = (tokens) => tokens.reduce((made, token) => Object.assign(made, { [token]: (made[token] || 0) + 1 }), {});

  function stepTire(table, step) {
    const swaps = [];
    for (let left = step.count; left > 0; left -= 1) {
      const seen = countBy(table.bag);
      const token = shuffle(table.bag.filter((one) => LOWER[one] && (seen[LOWER[one]] || 0) < BOXED[LOWER[one]]))[0];
      if (token) {
        campaignBagChange(table, token, -1);
        campaignBagChange(table, LOWER[token], 1);
        swaps.push(token + ' → ' + LOWER[token]);
      }
    }
    log(table, '간밤의 피로 — 혼돈 주머니의 토큰을 캠페인이 끝날 때까지 바꿨어요: ' + swaps.join(', ') + '.');
  }

  Object.assign(SETUP_STEPS, {
    dropCrossed: stepDropCrossed,
    standResident: stepStandResident,
    tire: stepTire,
    giveIfTold: stepGiveIfTold,
    startClues: stepStartClues,
  });
