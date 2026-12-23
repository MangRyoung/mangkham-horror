  /* ── 조각 079999_zzzzzzzzzzzzknown.js — 탁자가 이미 아는 것으로 결정을 대신하기(구문 js/auto 01_effects_world_zzzzzzzknown) ── */
  /* 12-23 망령 「손으로 남은거 못해본 것 다 해봐」. */

  /* 이번 라운드에 한 행동 · 성공한 판정(noteAct · noteCounts 가 적는다). */
  function roundBook(table, seat, key) {
    const book = (seat || {})[key];
    return book && book.round === table.round ? book.list : [];
  }

  function writeRound(table, seat, key, word) {
    seat[key] = { round: table.round, list: roundBook(table, seat, key).concat(word) };
  }

  /* table.asides 에서 카드가 켠 표시의 자리. */
  const CARD_MARKS = '카드';

  const memoFor = (seat, text) => seat.name + ' — ' + text;

  const SPANS = {
    첫째까지: (spent, during) => spent < 1 || (spent === 1 && during),
    '첫째와 셋째 사이': (spent, during) => (spent === 1 && !during) || spent === 2,
    셋째부터: (spent) => spent >= 3,
  };

  /* 이 판정이 이번 차례의 몇째 행동에 걸치나(철두철미). 쓴 행동에는 판정을 연 행동도 들어 있고, 그 행동의 판정 중이면 기다리는 행동(actsWait)이 있다. */
  function inSpan(table, seat, span) {
    const during = (table.actsWait || []).some((one) => one.seat === seat.id);
    return table.active === seat.id && SPANS[span](seat.actsSpent || 0, during);
  }

  Object.assign(IF_CHECKS, {
    wonRound: (table, seat, cond) => roundBook(table, seat, 'wonActs').includes(cond.act),
    actedRound: (table, seat, cond) => cond.acts.some((act) => roundBook(table, seat, 'didActs').includes(act)),
    firedRound: (table, seat, cond, item) => (zoneItem(seat, 'play', item.uid) || item).firedAt === table.round,
    dugUp: (table, seat, cond, item) => table.dugUp === item.code,
    encThrown: (table, seat, cond) => table.enc.discard.some((code) => cond.codes.includes(code)),
    drawnTrait: (table, seat, cond) => Boolean(table.lastDrawn) && traitsFit(table.lastDrawn.code, cond.traits),
    plainFoe: (table) => table.enemies.some((enemy) => !isElite(enemy)),
    assetInPlay: (table, seat, cond) =>
      seatList(table)
        .flatMap((one) => one.play)
        .concat(table.places.flatMap((place) => place.attach || []))
        .some((one) => (MKH.data.card(one.code) || {}).type_code === 'asset' && traitsFit(one.code, cond.traits)),
    actCard: (table, seat, cond) => cond.codes.includes(table.act.codes[table.act.at]),
    felledElite: (table) => hasTraitCode(table.lastDefeated, 'Elite'),
    traitFoeNear: (table, seat, cond) => {
      const here = placeOf(table, seat.at);
      const spots = here ? [here].concat(neighbors(table, here)).map((place) => place.uid) : [];
      return table.enemies.some((enemy) => spots.includes(enemy.at) && traitsFit(enemy.code, cond.traits));
    },
    huntersNext: (table, seat) => {
      const here = placeOf(table, seat.at);
      const spots = here ? neighbors(table, here).map((place) => place.uid) : [];
      return table.enemies.some(
        (enemy) => spots.includes(enemy.at) && foeKeyword(table, enemy, KEYWORD_HUNTER) && !foeRule(table, enemy, '이동 안 함'),
      );
    },
    actSpan: (table, seat, cond) => inSpan(table, seat, cond.span),
    paidClue: (table, seat) => (table.cluePayers || []).includes(seat.id),
    doomedThread: (table, seat, cond) => cond.codes.includes(eventOf(table).code),
  });

  function effectDecideKnown(table, seat, item, effect) {
    const code = item.code || '';
    const known = autoOn(table) && !unknownWhen(table, effect.when, code);
    if (!known) {
      effectDecide(table, seat, item, { scope: '', options: effect.options });
      return;
    }
    const option = effect.options[stepApplies(table, effect.when, code) ? 0 : 1];
    autoLog(table, seat.name + ': 「' + nameOf(code) + '」 — 진행 기록을 보고 저절로: ' + option.text.replace(/^무시: /, ''));
    runEffects(table, seat, item, option.effects || []);
  }

  /* 기록지의 「○○은(는) 울타르의 율법을 어겼다」 — 막간 · 에필로그가 읽는 명단은 시나리오 도중의 막간과 같은 자리(table.asides)에 두어 끝내기 창이 진행으로 옮긴다. */
  function effectLogMe(table, seat, item, effect) {
    stepLogNote(table, { text: MKH.text.josa(nameOf(seat.code) + effect.text) });
    if (effect.key) {
      const marks = ((table.asides || {})[CARD_MARKS] || {}).marks || {};
      const names = Array.from(new Set((marks[effect.key] || []).concat(seat.code)));
      table.asides = Object.assign({}, table.asides, { [CARD_MARKS]: { marks: Object.assign({}, marks, { [effect.key]: names }), answers: {} } });
    }
  }

  Object.assign(CARD_EFFECTS, { decideKnown: effectDecideKnown, logMe: effectLogMe });

  Object.assign(COUNT_OF, {
    '조우 덱 남은': (table) => table.enc.deck.length,
    '이 장소 붙은 카드': (table, seat, item) => ((hereOf(table, item) || {}).attach || []).length,
  });
