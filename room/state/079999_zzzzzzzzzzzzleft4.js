  /* ── 조각 079999_zzzzzzzzzzzzleft4.js — 알림만 띄우던 카드의 일: 다른 면 살펴보기 · 거른 고르기 · 라운드 · 차례 동안의 제한(구문 js/auto 01_effects_world_zzzzzzzmore4) ── */
  /* 12-23 22:03 망령 「알림만 띄우는 요소 더 자동화 할만한건 없고?」. 보기만 하는 창은 table.backShow 의 look — 글대로 처리하는 단추가 없다(room/table/04_flow offerBackShow). */
  function lookAtFace(table, code) {
    table.backShow = { code: otherFace(code) || code, from: code, look: true, stamp: showStamp() };
    log(table, '「' + nameOf(code) + '」의 다른 면을 살펴봐요(글대로 하지는 않아요).');
  }

  const effectLookPicked = picked((table, seat, enemy) => lookAtFace(table, enemy.code));

  function effectLookTwin(table, seat, item) {
    const here = placeOf(table, item.place) || placeOf(table, item.uid) || placeOf(table, seat.at);
    const options = table.places
      .filter((place) => place !== here && nameOf(place.code) === nameOf(item.code === (here || {}).code ? item.code : (here || item).code))
      .map((place) => ({ text: '「' + placeWord(place) + '」', tile: { place: place.uid }, effects: [{ op: 'lookFaceOf', code: place.code }] }));
    askOne(table, seat, item, options, '살펴볼 다른 장소가 없어요.');
  }

  const LOOKS = {
    '이 카드': (table, seat, item) => lookAtFace(table, item.code),
    '고른 적': effectLookPicked,
    '다른 같은 이름 장소': effectLookTwin,
  };

  /* 그림자 속 장소(왼쪽 · 가운데 · 오른쪽)는 어느 카드인지 모르니 자리로 고른다. */
  function effectLookShade(table, seat, item) {
    const { spots = [], pile = '' } = table.shade || {};
    const shaded = spots
      .map((code, at) => ({ text: '그림자 속 장소 — ' + UMBRA_SPOTS[at], code }))
      .concat({ text: '더미 「' + pile + '」 맨 위', code: pile ? pileOf(table, pile)[0] : '' })
      .filter((one) => one.code)
      .map((one) => ({ text: one.text, effects: [{ op: 'peekCode', code: one.code }] }));
    askOne(table, seat, item, shaded, '살펴볼 카드가 없어요.');
  }

  /* 후보마다 그 적을 「고른 적」으로 놓고 조건을 본다. */
  function effectSiftEnemy(table, seat, item, effect) {
    const saved = table.target;
    const fits = (enemy) => {
      table.target = enemy.uid;
      return effect.conds.every((cond) => condMet(table, seat, cond, item));
    };
    const pool = enemiesWithin(table, seat, effect.reach)
      .filter((enemy) => !effect.notElite || !isElite(enemy))
      .filter(fits);
    if (saved) {
      table.target = saved;
    } else {
      delete table.target;
    }
    askOne(table, seat, item, enemyOptions(pool, effect.effects), '고를 수 있는 적이 없어요. 낸 것은 되돌려 주세요.');
  }

  const effectSwapQuiet = picked((table, seat, enemy) => {
    const [mine, theirs] = [seat.at, enemy.at];
    Object.assign(enemy, { at: mine, engaged: '' });
    seat.quietEnter = true;
    moveSeat(table, seat, theirs, false);
    delete seat.quietEnter;
    log(table, seat.name + ': 「' + nameOf(enemy.code) + '」와(과) 자리를 바꿨어요.');
  });

  const NOT_ENGAGED_RULE = '교전한 적 못 침';

  /* 전투로 칠 수 있는 적인가: 이 무기나 붙은 카드가 나와 교전한 적을 못 치거나(소총 · 조준경), 이어진 곳의 정예를 못 고른다. */
  function gunReaches(seat, enemy, item) {
    const codes = item ? [item.code].concat((item.attached || []).map((one) => one.code)) : [];
    const barred = enemy.engaged === seat.id && codes.some((code) => MKH.auto.hasCardRule(code, NOT_ENGAGED_RULE));
    return !barred && !(seat.farFight && seat.farPlain && enemy.at !== seat.at && isElite(enemy));
  }

  /* 「이어진 장소의 조사자도 쓸 수 있다」가 적힌 적(인스머스 말썽꾼). */
  function reachesFoe(table, seat, enemy) {
    const [here, there] = [placeOf(table, seat.at), placeOf(table, enemy.at)];
    return Boolean(here && there) && MKH.auto.hasCardRule(enemy.code, '이어진 곳에서도 판정') && neighbors(table, here).includes(there);
  }

  /* 버리기 후보에서 빼는 카드(파라오의 두루마리 — 위험 · 정예). */
  function keptCard(code) {
    return MKH.data.hasPeril(code) || hasTraitCode(code, 'Elite');
  }

  /* ── 라운드 · 차례 동안의 제한 ── */
  function effectShutClues(table, seat, item) {
    const place = thatPlaceOf(table, item);
    if (place) {
      place.shutRound = table.round;
      autoLog(table, '「' + placeWord(place) + '」 — 이번 라운드에는 단서를 발견하거나 은폐 카드를 드러낼 수 없어요.');
    }
  }

  function shutThisRound(table, place) {
    return Boolean(place) && autoOn(table) && place.shutRound === table.round;
  }

  function effectHardHere(table, seat, item, effect) {
    const place = thatPlaceOf(table, item);
    if (place) {
      place.hard = { round: table.round, by: hardAt(table, place) + effect.by };
      autoLog(table, '「' + placeWord(place) + '」 — 이번 라운드에 여기서 하는 판정은 난이도 +' + place.hard.by + '.');
    }
  }

  function hardAt(table, place) {
    return place && place.hard && place.hard.round === table.round ? place.hard.by : 0;
  }

  function effectHardTurn(table, seat, item, effect) {
    seat.turnHard = (seat.turnHard || 0) + effect.by;
    autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」 — 이번 차례의 뒤 판정은 난이도 +' + seat.turnHard + '.');
  }

  /* 판정 난이도에 더하는 것(ruleHard). */
  function spanHard(table, seat) {
    return autoOn(table) ? hardAt(table, placeOf(table, seat.at)) + (table.active === seat.id ? seat.turnHard || 0 : 0) : 0;
  }

  const KIND_BAN = '종류 ';

  function effectKindBan(table, seat, item) {
    const [code] = seat.deck;
    if (!code) {
      return;
    }
    if (isWeakness(code)) {
      log(table, seat.name + ': 덱 맨 위는 약점 「' + nameOf(code) + '」 — 뽑아요.');
      drawCard(table, seat, false);
      return;
    }
    seat.discard.push(seat.deck.shift());
    const type = (MKH.data.card(code) || {}).type_code;
    seat.bans = (seat.bans || []).concat({ act: KIND_BAN + type, until: '라운드', code: item.code });
    moveLog(
      table,
      seat.name +
        ': 덱 맨 위 「' +
        nameOf(code) +
        '」을(를) 버렸어요 — 이번 라운드에는 ' +
        MKH.data.nameOf('types', type) +
        ' 카드를 내거나 올릴 수 없어요.',
      code,
      { seat },
    );
  }

  /* 이번 라운드에 막힌 종류의 카드인가 — 막은 카드의 번호. */
  function kindBanned(table, seat, code) {
    const type = (MKH.data.card(code) || {}).type_code;
    const ban = autoOn(table) && ((seat && seat.bans) || []).find((one) => one.act === KIND_BAN + type);
    return ban ? ban.code : '';
  }

  function effectShunMe(table, seat, item) {
    const enemy = table.enemies.find((one) => one.uid === item.uid);
    if (enemy && seat) {
      enemy.marks = (enemy.marks || []).concat({ until: '단계', what: CALM_MARK + seat.id, mods: {}, at: phaseStamp(table) });
      autoLog(table, '「' + nameOf(enemy.code) + '」 — 이번 단계가 끝날 때까지 ' + seat.name + '과(와) 교전하지 못해요.');
    }
  }

  const phaseStamp = (table) => table.round + ':' + table.phase;

  /* 「단계 끝까지」 붙은 표시를 단계가 바뀌면 거둔다(조작이 끝날 때마다). */
  function phaseMarksSweep(table) {
    const old = (mark) => mark.until === '단계' && mark.at && mark.at !== phaseStamp(table);
    table.enemies.filter((enemy) => (enemy.marks || []).some(old)).forEach((enemy) => (enemy.marks = enemy.marks.filter((mark) => !old(mark))));
  }

  function effectSelfStayDown(table, seat, item) {
    const enemy = table.enemies.find((one) => one.uid === item.uid);
    if (enemy) {
      enemy.stayDown = true;
      log(table, '「' + nameOf(enemy.code) + '」은(는) 다음 정비 단계에 준비되지 않아요.');
    }
  }

  /* 「다음 행동은 ~여야 한다」: seat.must { act, code, uid, round }. act 가 비면 「이 카드 버리기」가 먼저. */
  function setMust(table, seat, item, act) {
    seat.must = { act, code: item.code, uid: item.uid || '', round: table.round };
    autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」 — 다음 행동은 ' + (act ? act + '여야 해요.' : '이 카드를 버리는 것이어야 해요.'));
  }

  function mustBan(table, seat, act) {
    const must = seat && seat.must;
    if (!must || must.round !== table.round || table.active !== seat.id || must.act === act) {
      return null;
    }
    const able = must.act || (seat.actions >= 2 && seat.threat.some((one) => one.uid === must.uid));
    return able ? { code: must.code, act } : null;
  }

  function mustDone(seat, act) {
    if (seat.must && seat.must.act === act) {
      delete seat.must;
    }
  }

  function effectStuckAct(table, seat) {
    seat.stuck = { place: seat.at, act: table.act.at };
    autoLog(table, seat.name + ': 지금 주요목적이 끝날 때까지 「' + placeWord(placeOf(table, seat.at)) + '」을(를) 떠날 수 없어요.');
  }

  function stuckWhy(table, seat, from) {
    const held = seat.stuck && seat.stuck.place === from.uid && seat.stuck.act === table.act.at && !table.act.done;
    return held ? '지금 주요목적이 끝날 때까지 「' + placeWord(from) + '」을(를) 떠날 수 없어요.' : '';
  }

  function effectNoDoomTrait(table, seat, item, effect) {
    table.noDoomTraits = Array.from(new Set((table.noDoomTraits || []).concat(effect.trait)));
    autoLog(table, '게임이 끝날 때까지 [' + MKH.data.traitName(effect.trait) + '] 적에는 파멸을 놓을 수 없어요.');
  }

  function doomlessTrait(table, enemy) {
    return (table.noDoomTraits || []).some((trait) => hasTraitCode(enemy.code, trait));
  }

  /* 서로 다른 행동(그래플링 훅 · 억겁의 지도): 쓴 행동은 고를 수 있는 것에서 빠진다(useGrant). */
  function effectGrantMixed(table, seat, item, effect) {
    seat.actions += effect.count;
    seat.grants = (seat.grants || []).concat({
      code: '',
      acts: effect.acts,
      traits: [],
      name: effect.acts.join(' · ') + ' (서로 다르게)',
      left: effect.count,
      mixed: true,
      agile: effect.agile,
    });
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — ' + effect.acts.join(' · ') + ' 가운데 서로 다른 행동 ' + effect.count + '까지.');
  }

  function spendMixed(table, seat, grant, act) {
    grant.acts = grant.acts.filter((one) => one !== act);
    grant.name = grant.acts.join(' · ') + ' (서로 다르게)';
    if (grant.agile && act === '조사' && table.test && table.test.kind === 'investigate') {
      Object.assign(table.test, { skill: 'agility', skillSet: true });
    }
  }

  /* 판정에 카드를 올린 것도 사건으로(「강제 카드 올림 뒤」 — 금칙의 서약). */
  function commitSweep(before, after) {
    const mine = (table, seat) =>
      table.test
        ? (table.test.seat === seat.id ? table.test.committed.length : 0) + (table.test.assist || []).filter((one) => one.seat === seat.id).length
        : 0;
    if (!after.test) {
      return;
    }
    seatList(after)
      .filter((seat) => mine(after, seat) > (before.test ? mine(before, seat) : 0))
      .forEach((seat) => fireEvent(after, { what: '카드 올림', seat: seat.id, place: seat.at }, new Set()));
  }

  function leftSweep(before, after) {
    phaseMarksSweep(after);
    commitSweep(before, after);
  }

  Object.assign(CARD_EFFECTS, {
    lookFace: (table, seat, item, effect) => LOOKS[effect.who](table, seat, item, effect),
    lookFaceOf: (table, seat, item, effect) => lookAtFace(table, effect.code),
    lookShade: effectLookShade,
    peekCode: (table, seat, item, effect) => showCardTo(table, seat, item, effect.code),
    siftEnemy: effectSiftEnemy,
    swapQuiet: effectSwapQuiet,
    shutClues: effectShutClues,
    hardHere: effectHardHere,
    hardTurn: effectHardTurn,
    kindBan: effectKindBan,
    shunMe: effectShunMe,
    selfStayDown: effectSelfStayDown,
    mustNext: (table, seat, item, effect) => setMust(table, seat, item, effect.act),
    mustDrop: (table, seat, item) => setMust(table, seat, item, ''),
    stuckAct: effectStuckAct,
    noDoomTrait: effectNoDoomTrait,
    grantMixed: effectGrantMixed,
  });

  Object.assign(IF_CHECKS, {
    cardChose: (table, seat, cond, item) => item.hypothesis === cond.name,
    pickedOnTrait: (table, seat, cond) => {
      const enemy = targetEnemy(table);
      return Boolean(enemy) && hasTrait(placeOf(table, enemy.at), cond.trait);
    },
  });
