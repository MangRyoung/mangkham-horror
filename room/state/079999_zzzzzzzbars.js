  /* ── 조각 079999_zzzzzzzbars.js — 「…할 수 없다」를 탁자가 지키기: 능력 단추 · 홀수 규칙 · 라운드에 한 장 올리기 · 쓰러지는 대신 · 탈락한 조사자의 토큰 ── */
  /* 12-23 망령 「아직 손으로 하는 것 … 마저 하다」: 참고 글로만 알려 주던 규칙. 막는 말은 판의 「늘 …: 못 함 X」와
     손 · 위협 영역 카드의 「손에 있는 동안: 못 함 X」 두 곳에 적을 수 있다. 막는 카드의 번호, 없으면 빈 글. */
  function barredBy(table, seat, word) {
    return (ruleBan(table, seat, word) || {}).code || '';
  }

  /* 그 말들 가운데 지금 막힌 첫째 것의 카드. */
  function firstBar(table, seat, words) {
    return words.reduce((found, word) => found || barredBy(table, seat, word), '');
  }

  /* ── 능력 활성화 ── */
  const isPlayerCard = (code) => (MKH.data.card(code) || {}).faction_code !== 'mythos';
  const oddNumber = (value) => value > 0 && value % 2 === 1;
  const oddCost = (code) => isPlayerCard(code) && oddNumber(Number((MKH.data.card(code) || {}).cost));
  const oddWords = (code) =>
    oddNumber(
      String((MKH.data.card(code) || {}).name_en || nameOf(code))
        .trim()
        .split(/\s+/).length,
    );
  const SKILL_ICON_KEYS = ['willpower', 'intellect', 'combat', 'agility', 'wild'];
  const oddIcons = (code) => oddNumber(SKILL_ICON_KEYS.reduce((sum, key) => sum + ((MKH.data.card(code) || {})['skill_' + key] || 0), 0));

  /* 단추의 때: 신속 · 반응 · 행동. 이름에 안 적힌 단추(재능의 「의지 +1 (자원 1)」)는 행동도 안 쓰면 카드 글의 [fast] 로 본다. 모르면 빈 글. */
  function buttonTiming(button, code) {
    const spends = button.effects.some((effect) => effect.op === 'actions' && effect.by < 0);
    const written = ['신속', '반응'].find((word) => button.label.includes(word));
    const printed = String((MKH.data.card(code) || {}).text || '').match(/\[(fast|free)\]/) ? '신속' : '';
    return written || (spends ? '행동' : askedByForced(button, code) ? '' : printed);
  }

  /* 12-28 「머릿속의 속삭임(불안)은 … 실험적 가설의 '강제' 효과(준거 선택)까지 막아버립니다」: 강제가 띄운 고르기 창(「고르기 창 준거 고르기」)의
     답 단추는 능력이 아니다 — 카드 글에 [fast] 가 있다고 신속 능력으로 보지 않는다. */
  function askedByForced(button, code) {
    return MKH.auto.linesOf('cards', code).some((line) => {
      const found = /고르기 창 ([^;]+)/.exec(line);
      return Boolean(found) && button.label.startsWith(found[1].trim());
    });
  }

  /* 그 카드의 능력(때 — 신속 · 반응 · 행동)을 지금 쓸 수 없게 하는 카드. */
  function abilityBar(table, seat, item, timing) {
    const kind = (MKH.data.card(item.code) || {}).type_code;
    const words = [
      timing === '신속' ? '신속 활성화' : '',
      kind === 'location' && timing ? '장소 ' + timing + ' 활성화' : '',
      oddCost(item.code) ? '홀수 비용' : '',
      kind === 'story' ? '이야기 카드 활성화' : '',
    ];
    const pinned = timing === '행동' ? (item.attached || []).find((card) => MKH.auto.hasCardRule(card.code, '붙은 카드 행동 막기')) : null;
    /* 12-24 팔 부상: [행동] 능력은 활성화 행동이다 — 차례 동안 막힌 활성화(seat.bans)도 본다. */
    const banned = timing === '행동' && autoOn(table) ? banOf(seat, '활성화') : null;
    return firstBar(table, seat, words.filter(Boolean)) || (pinned && autoOn(table) ? pinned.code : '') || (banned ? banned.code : '');
  }

  const barWords = (code) => '「' + nameOf(code) + '」 때문에 지금은 쓸 수 없어요';

  function buttonBarred(table, seat, item, button) {
    const by = abilityBar(table, seat, item, buttonTiming(button, item.code));
    return by && by !== item.code ? barWords(by) : '';
  }

  /* 카드 · 장소의 판정 능력(「행동 …」 · 「장소 판정」 줄)이 막혔으면 알리고 true. */
  function actStopped(table, seat, item, timing) {
    const by = abilityBar(table, seat, item, timing);
    if (by) {
      log(table, '알림 — ' + seat.name + ': 「' + nameOf(item.code) + '」 — ' + barWords(by) + '.');
    }
    return Boolean(by);
  }

  /* 공격할 수 없는 적(광기의 선물 — 빙의된 적). 판정은 카드 효과로도 열리니 막지 않고 알린다. */
  function warnFoeBan(table, seat, kind, targetUid) {
    const enemy = kind === 'fight' && table.enemies.find((one) => one.uid === targetUid);
    const rule =
      enemy && heldRules(seat).find((one) => one.blocks.startsWith('못 함 공격 특성 ') && traitsFit(enemy.code, one.blocks.slice(12).split('|')));
    if (rule && autoOn(table)) {
      log(
        table,
        '알림 — ' + seat.name + ': 「' + nameOf(rule.code) + '」 때문에 「' + nameOf(enemy.code) + '」을(를) 공격할 수 없어요. 되돌려 주세요.',
      );
    }
  }

  /* ── 내기 · 올리기 ── */
  const ODD_PLAY = { '홀수 비용': oddCost, '홀수 낱말': oddWords };
  const ODD_COMMIT = { '홀수 아이콘': oddIcons, '홀수 낱말': oddWords };

  const oddBar = (table, seat, code, rules) =>
    firstBar(
      table,
      seat,
      Object.keys(rules).filter((word) => rules[word](code)),
    );

  /* 이번 라운드에 끝난 판정에 올린 장수 + 지금 판정에 올린 장수. */
  function roundCommits(table, seat) {
    const past = (seat.commits || {}).round === table.round ? seat.commits.count : 0;
    const now = table.test ? committedCards(table).filter(([owner]) => owner === seat).length : 0;
    return past + now;
  }

  function noteCommits(table) {
    committedCards(table).forEach(([owner]) => {
      const past = (owner.commits || {}).round === table.round ? owner.commits.count : 0;
      owner.commits = { round: table.round, count: past + 1 };
    });
  }

  function commitBar(table, seat, code) {
    const by =
      kindBanned(table, seat, code) ||
      oddBar(table, seat, code, ODD_COMMIT) ||
      (roundCommits(table, seat) ? barredBy(table, seat, '올리기 둘째') : '');
    return by ? '「' + nameOf(by) + '」이(가) 없을 때만' : '';
  }

  /* ── 차례에 한 번만 이동(머릿속의 속삭임 — 공포) ── */
  function moveSpent(table, seat) {
    const by = seat.movedIn === ONCE_STAMPS.차례(table) ? barredBy(table, seat, '둘째 이동') : '';
    if (by) {
      log(table, '알림 — ' + seat.name + ': 「' + nameOf(by) + '」 때문에 이번 차례에는 더 이동할 수 없어요.');
    }
    return Boolean(by);
  }

  function noteMove(table, seat) {
    seat.movedIn = ONCE_STAMPS.차례(table);
  }

  /* ── 협상의 대가(내가 무슨 짓을 한 거지?): 손에서 무작위 1장. 낼 카드가 없으면 협상할 수 없다. ── */
  function parleyToll(table, seat) {
    const by = barredBy(table, seat, '협상 손 없이');
    if (by && !seat.hand.length) {
      log(table, '알림 — ' + seat.name + ': 「' + nameOf(by) + '」 때문에 협상하려면 손 카드 1장이 더 필요해요.');
      return false;
    }
    if (by) {
      autoLog(table, seat.name + ': 「' + nameOf(by) + '」 — 협상하려고 손에서 1장을 무작위로 버려요.');
      discardHandRandom(table, seat, 1);
    }
    return true;
  }

  /* ── 붙은 카드가 막는 준비 · 정예 ── */
  const heldDown = (table, item) => autoOn(table) && (item.attached || []).some((card) => MKH.auto.hasCardRule(card.code, '붙은 카드 준비 막기'));
  const madeElite = (enemy) => (enemy.attached || []).some((card) => MKH.auto.hasCardRule(card.code, '붙은 적 정예'));

  /* 한 번에 발견할 수 있는 단서(폭우 — 장소에서 1개씩). */
  function clueCap(table, place, count) {
    return placeRule(table, place, '단서 하나씩') ? Math.min(1, count) : count;
  }

  /* ── 장소 · 주요사건이 거는 「쓰러지는 대신」 ── */
  function foeSaved(table, seat, enemy) {
    if (!autoOn(table)) {
      return false;
    }
    const place = placeOf(table, enemy.at);
    const from = (code, here) => MKH.auto.foeInstead(code).map((line) => ({ code, here, line }));
    const lines = currentThreadCodes(table)
      .flatMap((code) => from(code, false))
      .concat(place && place.revealed ? from(place.code, true) : []);
    const weak = isPlayerCard(enemy.code) || Boolean((MKH.data.card(enemy.code) || {}).subtype_code);
    const found = lines.find(
      ({ here, line }) => line.here === here && (!line.trait || traitsFit(enemy.code, line.trait.split('|'))) && !(line.notWeak && weak),
    );
    if (found) {
      autoLog(table, '「' + nameOf(found.code) + '」 — 「' + nameOf(enemy.code) + '」은(는) 쓰러지는 대신 카드대로 했어요.');
      runEffects(table, seat, { code: enemy.code, uid: enemy.uid }, found.line.effects);
    }
    return Boolean(found);
  }

  /* 남은 체력이 n 이 되게 피해를 던다. */
  function leaveHealth(table, enemy, left) {
    const health = enemyHealth(table, MKH.data.card(enemy.code) || {}, enemy);
    enemy.damage = Math.max(0, Math.min(enemy.damage, health - left));
    log(table, '「' + nameOf(enemy.code) + '」의 남은 체력이 ' + left + '이에요.');
  }

  /* ── 게임에서 빠지는 조사자의 단서 · 자원: 규칙대로 단서는 있던 장소에, 지금 장이 「여기에」라면 그 장에 ── */
  function threadTaking(table, rule) {
    return autoOn(table) && ['act', 'agenda'].find((deck) => table[deck] && MKH.auto.hasCardRule(table[deck].codes[table[deck].at] || '', rule));
  }

  function dropHeld(table, seat, how) {
    const clueDeck = threadTaking(table, '빠진 조사자의 단서');
    const place = placeOf(table, seat.at);
    if (seat.clues && (clueDeck || place)) {
      const spot = clueDeck ? table[clueDeck] : place;
      spot.clues = (spot.clues || 0) + seat.clues;
      autoLog(
        table,
        seat.name +
          ': 가진 단서 ' +
          seat.clues +
          '개는 ' +
          (clueDeck ? '지금 ' + threadWord(clueDeck) + '에' : '「' + placeWord(place) + '」에') +
          ' 놓았어요.',
      );
      seat.clues = 0;
    }
    const payDeck = how === '후퇴' && seat.resources ? threadTaking(table, '후퇴한 조사자의 자원') : '';
    if (payDeck) {
      table[payDeck].res = (table[payDeck].res || 0) + seat.resources;
      autoLog(table, seat.name + ': 가진 자원 ' + seat.resources + '개를 지금 ' + threadWord(payDeck) + '에 놓았어요.');
      seat.resources = 0;
    }
  }

  function effectShedHere(table, seat, item, effect) {
    const place = placeOf(table, seat.at) || {};
    let gone = 0;
    for (let at = (place.attach || []).length - 1; at >= 0; at -= 1) {
      if (traitsFit(place.attach[at].code || place.attach[at], effect.traits)) {
        moveAttached(table, place, at, 'discard');
        gone += 1;
      }
    }
    if (!gone) {
      log(table, seat.name + ': 이 장소에 붙은 그런 카드가 없어요.');
    }
  }

  /* 등반(08599): 내 장소에 놓인 탐험대 자산 하나를 골라 조종한다. */
  function effectTakeLaid(table, seat, item, effect) {
    const place = placeOf(table, seat.at);
    const codes = ((place && place.attach) || [])
      .map((entry) => entry.code || entry)
      .filter((code) => (MKH.data.card(code) || {}).type_code === 'asset' && effect.traits.some((trait) => hasTrait({ code }, trait)));
    const options = Array.from(new Set(codes)).map((code) => ({
      text: '「' + nameOf(code) + '」',
      tile: { card: code },
      effects: [{ op: 'controlCard', codes: [code] }],
    }));
    askOne(table, seat, item, options, '내 장소에 그런 자산이 없어요.');
  }

  /* 일생일대의 발견(10592): 라운드가 끝날 때까지 그 적은 내 장소 쪽으로 순찰한다. */
  function effectPatrolHere(table, seat, item, effect) {
    const place = placeOf(table, seat.at);
    table.enemies
      .filter((enemy) => place && effect.codes.includes(enemy.code))
      .forEach((enemy) => {
        enemy.patrolTo = { uid: place.uid, round: table.round };
        log(table, '「' + nameOf(enemy.code) + '」은(는) 이번 라운드 동안 「' + placeWord(place) + '」 쪽으로 순찰해요.');
      });
  }

  /* 기록지에 보급품이 적혀 있을 때만 판단한다 — 안 적혀 있으면 모르는 것이라 거짓(막지 않는다). */
  function suppliesLack(table, placeUid, name) {
    const seen = MKH.tablejudge && MKH.tablejudge.peek(table);
    const packs = seen ? seatList(table).map((seat) => ({ seat, pack: seen.state.supplies('supplies', seat.id) })) : [];
    return packs.some(({ pack }) => pack.length) && !packs.some(({ seat, pack }) => seat.at === placeUid && !seat.defeated && pack.includes(name));
  }

  Object.assign(IF_CHECKS, {
    uniqueFoe: (table, seat, cond, item) => Boolean((MKH.data.card((item.enemy || item).code) || {}).is_unique),
    seatFell: (table, seat, cond) =>
      seatList(table).some(
        (one) =>
          one.defeated &&
          one.defeated !== 'resign' &&
          cond.codes.some((code) => sameCard(one.code, code) || englishName(one.code) === englishName(code)),
      ),
    foeBeside: (table, seat, cond) => {
      const here = seat && placeOf(table, seat.at);
      const near = here ? neighbors(table, here).map((place) => place.uid) : [];
      return table.enemies.some((enemy) => cond.codes.includes(enemy.code) && near.includes(enemy.at));
    },
    supplyLacks: (table, seat, cond, item) => suppliesLack(table, item.at || item.place || '', cond.name),
  });
  Object.assign(COUNT_OF, {
    '내 공허 수': (table, seat) => ownedHollows(table, seat).length,
    '내 자산 수': (table, seat) => seat.play.filter((item) => (MKH.data.card(item.code) || {}).type_code === 'asset').length,
  });
  Object.assign(CARD_EFFECTS, {
    foeToOne: (table, seat, item) => {
      const enemy = table.enemies.find((one) => one.uid === item.uid);
      if (enemy) {
        leaveHealth(table, enemy, 1);
      }
    },
    shedHere: effectShedHere,
    takeLaid: effectTakeLaid,
    patrolHere: effectPatrolHere,
  });
