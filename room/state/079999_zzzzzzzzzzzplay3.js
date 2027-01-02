  /* ── 조각 079999_zzzzzzzzzzzplay3.js — 「참고」로만 알리던 플레이어 카드 셋째 묶음: 룬 각인 · 늘 걸리는 한 장짜리 규칙 · 손에서 쓰는 자산(구문 js/auto 01_effects_world_zzzzzzqplay) ── */
  /* 12-23 14:38 망령 「손으로 남은거 못해본 것 다 해봐」. */

  Object.assign(IF_CHECKS, {
    drawnTwin: (table, seat) => Boolean(seat.justDrawn) && seat.hand.filter((code) => code === seat.justDrawn).length > 1,
    othersTest: (table, seat) => Boolean(table.test) && table.test.seat !== seat.id,
    selfSpent: (table, seat, cond, item) => Boolean((zoneItem(seat, 'play', item.uid) || {}).exhausted),
    underBelow: (table, seat, cond) => underOf(seat).length < cond.count,
  });

  const seatHasRule = (seat, rule) => seat.play.some((item) => MKH.auto.hasCardRule(item.code, rule));
  const handHasRule = (seat, rule) => seat.hand.some((code) => MKH.auto.hasCardRule(code, rule));
  const doText = (table, seat, item, text) => runEffects(table, seat, item, MKH.auto.parseEffects(text));

  /* ── 룬새김 도끼: 공격을 연 뒤 충전을 내고 각인을 고른다. 각인마다 한 번(향상 6 이면 세 번), 향상 8 이면 충전 하나에 서로 다른 둘. ── */
  const RUNES = [
    { name: '정확 (힘 +2)', do: '판정 보정 +2' },
    { name: '위력 (피해 +1)', do: '판정 결과 +1' },
    { name: '영광 (쓰러뜨리면 카드 1장 · 회복)', up: 2, do: '끝나면 {만약 쓰러뜨림: 룬 영광}' },
    { name: '고대인 (장막값 이상 차이면 단서 1)', up: 3, do: '성공하면 룬 고대인' },
    { name: '격노 (성공하면 다른 교전 적 피해 1)', up: 5, do: '성공하면 룬 격노' },
  ];
  const GLORY = '결정: 「카드 1장」 카드 뽑기 1 | 「피해 1 회복」 피해 -1 | 「공포 1 회복」 공포 -1';

  const upgradeOpen = (seat, item, number) => Boolean((customOf(seat, item.code).options[number - 1] || {}).open);

  function effectRuneCut(table, seat, item) {
    const { test } = table;
    if (!test) {
      return;
    }
    const cut = test.runes || (test.runes = { picks: [], half: false });
    const most = upgradeOpen(seat, item, 6) ? 3 : 1;
    const last = cut.picks[cut.picks.length - 1];
    const options = RUNES.map((rune, at) => ({ rune, at }))
      .filter(({ rune, at }) => (!rune.up || upgradeOpen(seat, item, rune.up)) && cut.picks.filter((pick) => pick === at).length < most)
      .filter(({ at }) => (cut.half ? at !== last : item.tokens > 0))
      .map(({ rune, at }) => ({
        text: rune.name + (cut.half ? ' — 같은 충전으로' : ' — 충전 1'),
        effects: [{ op: 'runeSet', at, paid: !cut.half }, { op: 'runeCut' }],
      }));
    if (options.length) {
      pushDecide(table, seat, item, {
        inTest: true,
        ask: '이 공격에 새길 룬 각인을 골라 주세요(남은 충전 ' + (item.tokens || 0) + ')',
        options: options.map((option) => Object.assign({ manual: false }, option)).concat(STOP_OPTION),
        left: 1,
      });
    }
  }

  function effectRuneSet(table, seat, item, effect) {
    const cut = table.test && table.test.runes;
    if (!cut) {
      return;
    }
    item.tokens -= effect.paid ? 1 : 0;
    cut.half = effect.paid && upgradeOpen(seat, item, 8);
    cut.picks.push(effect.at);
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 룬 각인 ' + RUNES[effect.at].name + '.');
    doText(table, seat, item, RUNES[effect.at].do);
  }

  const RUNE_ENDS = {
    영광: (table, seat, item) => doText(table, seat, item, GLORY),
    고대인: (table, seat, item) => {
      const place = placeOf(table, seat.at);
      if (place && wonBy(table, item) >= testDifficulty(table, 'investigate', place.uid, seat)) {
        doText(table, seat, item, '단서 발견 1');
      }
    },
    격노: (table, seat) => {
      const target = (testedEnemy(table) || {}).uid;
      table.enemies.filter((enemy) => enemy.engaged === seat.id && enemy.uid !== target).forEach((enemy) => hurtEnemy(table, seat, enemy, 1));
    },
  };

  /* 사냥의 룬은 공격할 적을 고르기 전에 옮기거나 교전하는 것이라 공격 단추보다 먼저 누른다. */
  function effectRuneHunt(table, seat, item) {
    item.tokens -= 1;
    doText(table, seat, item, '결정: 「이어진 장소로 이동」 이어진 장소로 이동 | 「내 장소의 적과 교전」 적과 교전 고르기');
  }

  /* ── 실험적 가설 「대립가설」: 이번 라운드에 고른 적 없는 준거를 골라 준비한다. 고른 것은 item.tried(라운드가 바뀌면 다시). ── */
  function effectRivalHypo(table, seat, item) {
    const tried = item.tried && item.tried.round === table.round ? item.tried.names : [];
    const used = Array.from(new Set(tried.concat(item.hypothesis || [])));
    const options = MKH.auto
      .buttons(item.code)
      .map((button) => ({ button, pick: button.effects.find((effect) => effect.op === 'hypothesis') }))
      .filter(
        ({ button, pick }) =>
          pick && !used.includes(pick.name) && button.effects.every((one) => !NEEDS[one.op] || NEEDS[one.op](table, item, one, seat)),
      )
      .map(({ pick }) => ({ text: choiceWords(pick.name), effects: [{ op: 'rivalSet', name: pick.name, used }] }));
    askOne(table, seat, item, options.length ? options.concat(STOP_OPTION) : [], '이번 라운드에 안 고른 준거가 없어요.');
  }

  function effectRivalSet(table, seat, item, effect) {
    item.tried = { round: table.round, names: effect.used };
    item.hypothesis = effect.name;
    item.exhausted = false;
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 준거를 ' + choiceWords(effect.name) + '(으)로 바꾸고 준비했어요.');
  }

  /* ── 올린 카드의 아이콘에 걸리는 규칙(testResult) ── */
  function moreIcons(table, owner, code, test, iconSkill) {
    if (!autoOn(table)) {
      return 0;
    }
    const seat = owner || table.seats[test.seat];
    const plain = iconsNow(test, code, iconSkill) + assistBonus(owner, code, test) + ruleIcons(table, owner, code, test);
    const wild = MKH.auto.hasCardRule(code, '고른 특성마다 와일드 2')
      ? 2 * grizzledTraits(seat, code).filter((trait) => testTrait(table, trait)).length
      : 0;
    const helped = committedCards(table).some(([, other]) => other !== code && MKH.auto.hasCardRule(other, '다른 올린 카드 아이콘 두 배'));
    const less = plain + wild > 0 && handHasRule(seat, '손에 있으면 올린 아이콘 -1') ? 1 : 0;
    return (plain + wild) * (helped ? 2 : 1) - plain - less;
  }

  /* 판정하는 조우 카드(적이면 그 적, 아니면 판정을 연 카드). */
  function testCard(table) {
    const enemy = table.test && table.enemies.find((one) => one.uid === table.test.target);
    const code = enemy ? enemy.code : (table.test || {}).source;
    return code && (MKH.data.card(code) || {}).faction_code === 'mythos' ? code : '';
  }

  const traitList = (code) =>
    String((MKH.data.card(code) || {}).traits_en || '')
      .split(/\.\s*/)
      .filter(Boolean);
  const testTrait = (table, trait) => Boolean(testCard(table)) && sameTrait(testCard(table), trait);

  /* 시트에 적은 특성(한국어나 영어). */
  function sameTrait(code, word) {
    return traitList(code).some((trait) => [trait, MKH.data.traitName(trait)].some((name) => name && name.toLowerCase() === word.toLowerCase()));
  }

  function grizzledTraits(seat, code) {
    const notes = (seat.customNote || {})[code] || {};
    const words = customOf(seat, code).options.map((option, index) =>
      option.option.choice === 'choose_trait' && option.open ? notes[index] || '' : '',
    );
    return Array.from(
      new Set(
        words
          .join(',')
          .split(/[,·/|]| {2,}/)
          .map((word) => word.trim())
          .filter(Boolean),
      ),
    );
  }

  function effectGrizzledWin(table, seat, item) {
    const source = testCard(table);
    if (!source || !grizzledTraits(seat, item.code).some((trait) => sameTrait(source, trait))) {
      return;
    }
    const enemy = testedEnemy(table);
    const lies = !enemy && (MKH.data.card(source) || {}).type_code === 'treachery';
    const options = [];
    if (enemy && upgradeOpen(seat, item, 4)) {
      options.push({ text: '「' + nameOf(enemy.code) + '」에 붙이기 (난이도 -1)', effects: [{ op: 'selfAttach', to: '판정한 적' }] });
    }
    if (lies && upgradeOpen(seat, item, 5)) {
      options.push({ text: '「' + nameOf(source) + '」과(와) 함께 승점 더미로', effects: [{ op: 'grizzledVictory', source }] });
    }
    if (options.length) {
      askOne(table, seat, item, options.concat(STOP_OPTION), '');
    }
  }

  function effectGrizzledVictory(table, seat, item, effect) {
    const own = pullSelf(table, seat, item);
    const pile = [table.enc.discard, table.aside].find((one) => one.includes(effect.source));
    const holder = seatList(table).find((one) => one.threat.some((entry) => entry.code === effect.source));
    const shownAt = shownList(table).findIndex((one) => one.code === effect.source);
    if (pile) {
      pile.splice(pile.lastIndexOf(effect.source), 1);
    } else if (holder) {
      holder.threat = holder.threat.filter((entry) => entry !== holder.threat.find((one) => one.code === effect.source));
    } else if (shownAt >= 0) {
      table.enc.shown = shownList(table).filter((one, at) => at !== shownAt);
    }
    table.victory.push(...[effect.source, own].filter(Boolean));
    autoLog(table, '「' + nameOf(effect.source) + '」과(와) 「' + nameOf(item.code) + '」을(를) 승점 더미에 놓았어요.');
  }

  /* 백전노장 향상 6: 고른 특성의 조우 카드를 뽑으면 버린 더미의 사본 하나를 손으로(라운드 1회). */
  function grizzledSweep(before, after) {
    const drawn = after.lastDrawn;
    if (!drawn || JSON.stringify(drawn) === JSON.stringify(before.lastDrawn)) {
      return;
    }
    const seat = after.seats[drawn.seat];
    const code = seat && seat.discard.find((one) => MKH.auto.hasCardRule(one, '고른 특성마다 와일드 2'));
    if (!code || seat.grizzledRound === after.round || !upgradeOpen(seat, { code }, 6)) {
      return;
    }
    if (grizzledTraits(seat, code).some((trait) => sameTrait(drawn.code, trait))) {
      seat.grizzledRound = after.round;
      seat.discard.splice(seat.discard.lastIndexOf(code), 1);
      seat.hand.push(code);
      autoLog(after, seat.name + ': 고른 특성의 조우 카드를 뽑아 버린 더미의 「' + nameOf(code) + '」을(를) 손으로 가져왔어요.');
    }
  }

  /* ── 프레스턴: 카드 효과로 얻는 자원은 「가문의 유산」 위로(resources). ── */
  function toHeirloom(table, seat, by) {
    const [found] = by > 0 && autoOn(table) ? MKH.auto.cardRulesLike(seat.code, /^카드 효과 자원은 (\S+) 위로$/) : [];
    const chest = found && seat.play.find((item) => item.code === found[1]);
    if (!chest) {
      return false;
    }
    chest.tokens = (chest.tokens || 0) + by;
    autoLog(table, seat.name + ': 얻은 자원 ' + by + '을(를) 「' + nameOf(chest.code) + '」 위에 놓았어요.');
    return true;
  }

  function effectPurseSpend(table, seat, item) {
    const most = item.tokens || 0;
    const options = Array.from({ length: most }, (unused, at) => ({
      text: '자원 ' + (at + 1),
      effects: [
        { op: 'tokens', by: -(at + 1) },
        { op: 'purseGain', by: at + 1 },
      ],
    }));
    askOne(table, seat, item, options, '이 카드 위에 자원이 없어요.');
  }

  /* 미제 사건: 따로 덱에 되섞일 때 대신 위협 영역으로. */
  function threatInstead(table, seat, code) {
    if (!MKH.auto.hasCardRule(code, '덱에 섞이면 위협 영역에') || !autoOn(table)) {
      return false;
    }
    seat.threat.push({ uid: nextUid(table), code, exhausted: false, tokens: 0 });
    autoLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 덱에 섞는 대신 위협 영역에 놓았어요.');
    return true;
  }

  /* 결정화 장치의 수호자 · 꿈의 정수: 있을 수 없는 곳에 가면 따로 둔다. */
  function bondSweep(table) {
    table.enemies
      .filter((enemy) => {
        const [need] = MKH.auto.cardRulesLike(enemy.code, /^없으면 따로 둠 (\S+)$/);
        return need && !seatList(table).some((seat) => seat.play.some((item) => item.code === need[1]));
      })
      .forEach((enemy) => {
        shedAttached(table, enemy);
        table.enemies = table.enemies.filter((one) => one !== enemy);
        table.aside.push(enemy.code);
        autoLog(table, '「' + nameOf(enemy.code) + '」을(를) 따로 뒀어요 — 결속된 카드가 플레이 중이 아니에요.');
      });
    seatList(table).forEach((seat) =>
      ['discard', 'deck'].forEach((pile) => {
        const kept = seat[pile].filter((code) => !MKH.auto.hasCardRule(code, '버리거나 섞이면 따로 둠'));
        if (kept.length < seat[pile].length) {
          const gone = seat[pile].filter((code) => !kept.includes(code));
          seat[pile] = kept;
          table.aside.push(...gone);
          autoLog(table, seat.name + ': 「' + nameOf(gone[0]) + '」을(를) 버리거나 섞는 대신 따로 뒀어요.');
        }
      }),
    );
  }

  /* 꿈 향상 영액: 손 크기를 셀 때 같은 카드는 한 장만. */
  function handCount(seat) {
    return seatHasRule(seat, '손 크기에서 같은 카드는 한 장만') ? new Set(seat.hand).size : seat.hand.length;
  }

  /* 트리스탄 보틀리: 다음 내 차례가 시작될 때까지(seat.turnMods — turnBegins 가 비운다). */
  function effectUntilMyTurn(table, seat, item, effect) {
    const mods = Object.assign({}, seat.turnMods);
    effect.skills.forEach((skill) => (mods[skill] = (mods[skill] || 0) + effect.by));
    seat.turnMods = mods;
    log(
      table,
      seat.name +
        ': 「' +
        nameOf(item.code) +
        '」 — 다음 내 차례가 시작될 때까지 ' +
        effect.skills.map((skill) => MKH.text.ICONS[skill]).join(' · ') +
        ' +' +
        effect.by +
        '.',
    );
  }

  /* 프로페시아 프로파나: 거점 밖에서는 기회 공격을 무시한다. */
  function unprovoked(seat) {
    return seat.play.some((item) => item.locus && seat.at && seat.at !== item.locus && MKH.auto.hasCardRule(item.code, '거점 밖 기회 공격 무시'));
  }

  /* 운명을 짊어지다: 부러뜨린 규율은 이번 라운드에 되뒤집지 못한다(카드 창의 손 뒤집기는 그대로). */
  function effectPinAsset(table) {
    const at = table.pickedAsset;
    const asset = at && zoneItem(table.seats[at.owner], 'play', at.uid);
    if (asset) {
      asset.pinned = table.round;
    }
  }

  function pinnedNow(table, asset) {
    const held = Boolean(asset) && asset.pinned === table.round && autoOn(table);
    if (held) {
      log(table, '알림 — 「' + nameOf(asset.code) + '」은(는) 이번 라운드에 다시 뒤집지 못해요.');
    }
    return held;
  }

  /* 천구 도해서: 덱 맨 위가 약점이면 붙이지 않고 그대로 둔다. */
  function weaknessOnTop(table, seat, item) {
    const [code] = seat.deck;
    const weak = Boolean(code) && MKH.auto.hasCardRule(item.code, '약점은 밑에 안 놓음') && isWeakness(code);
    if (weak) {
      log(table, seat.name + ': 덱 맨 위가 약점 「' + nameOf(code) + '」이라 붙이지 않고 그대로 뒀어요.');
    }
    return weak;
  }

  /* 작업용 허리띠: 얹은 도구는 특성 말고는 글이 없다. */
  function ridesBlank(seat, asset) {
    const belt = asset.rides && seat.play.find((one) => one.uid === asset.rides);
    return Boolean(belt) && MKH.auto.hasCardRule(belt.code, '얹은 자산 글 없음');
  }

  /* 재클린 파인: 셋 가운데 자동 실패가 있으면 그것 하나만 취소하고 나머지를 다 적용해도 된다(자동 실패를 두고 다른 둘만 취소하는 것도). */
  function failOnlyCancel(item, tokens, options, left) {
    const fails = tokens.filter((token) => token === 'auto_fail');
    if (left !== 1 || tokens.length < 3 || !fails.length || !MKH.auto.hasCardRule(item.code, '자동 실패는 그것만 취소')) {
      return options;
    }
    const [first, ...rest] = tokens.filter((token) => token !== 'auto_fail');
    return options
      .filter((option) => option.effects[0].token === 'auto_fail')
      .concat({
        text: '자동 실패만 취소 — ' + [first, ...rest].map(tokenName).join(' · ') + ' 적용',
        effects: [{ op: 'tokenUse', token: first, rest, left: rest.length, badFirst: false }],
      });
  }

  /* ── 마법 깃든 갑주: 피해 · 공포를 받을 때마다 모아(item.fresh) 주인이 한 번 판정한다. 실패하면 버리고 방금 받은 것은 조종하던 조사자에게. ── */
  function effectArmorTest(table, seat, told) {
    const item = zoneItem(seat, 'play', told.uid) || told;
    const { damage = 0, horror = 0 } = item;
    const seen = item.seen || { damage: 0, horror: 0 };
    item.fresh = { damage: Math.max(0, damage - seen.damage), horror: Math.max(0, horror - seen.horror) };
    if (!(table.decides || []).some((entry) => entry.uid === item.uid)) {
      const owner = table.seats[item.home] || seat;
      pushDecide(table, owner, item, {
        ask: '「' + nameOf(item.code) + '」이(가) 피해 · 공포를 받았어요 — 다 나눴으면 의지 판정을 해 주세요.',
        options: [{ text: '의지 판정 시작', manual: false, effects: [{ op: 'armorGo', holder: seat.id }] }],
        left: 1,
      });
    }
  }

  function effectArmorGo(table, seat, item, effect) {
    const armor = zoneItem(table.seats[effect.holder], 'play', item.uid);
    if (armor) {
      doText(table, seat, item, '판정 의지 ' + ((armor.damage || 0) + (armor.horror || 0)));
      Object.assign(table.test, {
        failDo: [laterEntry(table, seat, item, { effects: [{ op: 'armorBreaks', holder: effect.holder }] })],
        thenDo: [laterEntry(table, seat, item, { effects: [{ op: 'armorSeen', holder: effect.holder }] })],
      });
    }
  }

  function effectArmorBreaks(table, seat, item, effect) {
    const holder = table.seats[effect.holder];
    const armor = zoneItem(holder, 'play', item.uid);
    if (armor) {
      const { damage, horror } = armor.fresh || { damage: 0, horror: 0 };
      leaveZone(table, holder, 'play', armor.uid, false);
      holder.damage += damage;
      holder.horror += horror;
      autoLog(table, holder.name + ': 방금 「' + nameOf(item.code) + '」이(가) 받은 피해 ' + damage + ' · 공포 ' + horror + '이(가) 돌아왔어요.');
    }
  }

  function effectArmorSeen(table, seat, item, effect) {
    const armor = zoneItem(table.seats[effect.holder], 'play', item.uid);
    if (armor) {
      armor.seen = { damage: armor.damage || 0, horror: armor.horror || 0 };
      delete armor.fresh;
    }
  }

  /* 손도끼: 붙은 적이 쓰러지면 그 자리의 조사자가 가져간다(여럿이면 고른다). */
  function hatchetDrops(table, enemy) {
    const back = (enemy.attached || []).filter((one) => MKH.auto.hostRules(one.code).includes('쓰러지면 그 자리 조사자가 가져감'));
    const here = standingSeats(table).filter((seat) => seat.at && seat.at === enemy.at);
    if (!back.length || !here.length || !autoOn(table)) {
      return;
    }
    enemy.attached = enemy.attached.filter((one) => !back.includes(one));
    back.forEach((one) => {
      const owner = one.owner || here[0].id;
      const options = here.map((seat) => ({ text: seat.name, tile: { who: seat.id }, effects: [{ op: 'takeFallen', seat: seat.id, owner }] }));
      askOne(table, here[0], { code: one.code, uid: '' }, options, '');
    });
  }

  function effectTakeFallen(table, seat, item, effect) {
    const taker = table.seats[effect.seat];
    taker.play.push(Object.assign(playItem(table, item.code), effect.owner === taker.id ? {} : { home: effect.owner }));
    autoLog(table, taker.name + ': 「' + nameOf(item.code) + '」을(를) 가져왔어요.');
  }

  /* 수목화 변이: 피해가 없는 동안 플레이를 떠나지 않는다. */
  function staysUnhurt(table, item) {
    const rule = (words) => Boolean(item) && autoOn(table) && MKH.auto.hasCardRule(item.code, words);
    if (rule('피해 있으면 안 떠남') && item.damage && !soakFull(item)) {
      log(table, '알림 — 「' + nameOf(item.code) + '」은(는) 피해가 있는 동안 플레이를 떠나지 않아요. 옮기려면 카드 창의 「옮기기…」.');
      return true;
    }
    const stays = rule('피해 없으면 안 떠남') && !item.damage;
    if (stays) {
      log(table, '알림 — 「' + nameOf(item.code) + '」은(는) 피해가 없는 동안 플레이를 떠나지 않아요. 옮기려면 카드 창의 「옮기기…」.');
    }
    return stays;
  }

  /* 소중한 기념품 · 가죽 코트: 그 상처로 쓰러지면 추방. */
  const FALL_EXILES = { damage: '피해로 쓰러지면 추방', horror: '공포로 쓰러지면 추방' };

  function exiledByFall(table, item) {
    return (
      autoOn(table) &&
      Object.entries(FALL_EXILES).some(
        ([kind, rule]) => MKH.auto.hasCardRule(item.code, rule) && soakLimit(item, kind) > 0 && (item[kind] || 0) >= soakLimit(item, kind),
      )
    );
  }

  /* ── 글로리아 골드버그: 조우 덱을 볼 때 한 장 더 보고, 정예 아닌 카드 하나를 버리거나 · 맨 위에 · 밑에(3장까지). ── */
  const GLORIA_UNDER = 3;

  function looksDeeper(table, seat) {
    return Boolean(seat) && autoOn(table) && MKH.auto.hasCardRule(seat.code, '조우 덱 볼 때 한 장 더') ? 1 : 0;
  }

  function askGloria(table, seat, count) {
    if (!looksDeeper(table, seat)) {
      return;
    }
    const codes = gloriaMust(table.enc.deck.slice(0, count + 1).filter((code) => !hasTraitCode(code, 'Elite')));
    const options = codes.map((code) => ({
      text: '「' + nameOf(code) + '」',
      tile: { card: code },
      effects: [{ op: 'gloriaPick', code }],
    }));
    if (options.length) {
      pushDecide(
        table,
        seat,
        { code: seat.code, uid: '' },
        {
          ask: '조우 덱 위 ' + Math.min(count + 1, table.enc.deck.length) + '장을 봤어요 — 버리거나 맨 위 · 밑에 놓을 한 장을 골라 주세요.',
          options: options
            .map((option) => Object.assign({ manual: false }, option))
            .concat(MKH.auto.hasCardRule(codes[0], GLORIA_MUST) ? [] : STOP_OPTION),
          left: 1,
        },
      );
    }
  }

  function effectGloriaPick(table, seat, item, effect) {
    if (prophecyUnder(table, seat, effect.code)) {
      return;
    }
    const ways = [
      { text: '버리기', way: 'discard' },
      { text: '조우 덱 맨 위에', way: 'top' },
    ].concat(underOf(seat).length < GLORIA_UNDER ? { text: seat.name + ' 밑에 뒷면으로', way: 'under' } : []);
    pushDecide(table, seat, item, {
      ask: '「' + nameOf(effect.code) + '」을(를) 어디에 둘까요?',
      options: ways.map(({ text, way }) => ({ text, manual: false, effects: [{ op: 'gloriaPut', code: effect.code, way }] })),
      left: 1,
    });
  }

  function effectGloriaPut(table, seat, item, effect) {
    const at = table.enc.deck.indexOf(effect.code);
    if (at < 0) {
      return;
    }
    table.enc.deck.splice(at, 1);
    const put = {
      discard: () => table.enc.discard.push(effect.code),
      top: () => table.enc.deck.unshift(effect.code),
      under: () => setUnder(seat, underOf(seat).concat(effect.code)),
    };
    put[effect.way]();
    const word = { discard: '버렸어요', top: '조우 덱 맨 위에 놓았어요', under: '조사자 밑에 놓았어요' }[effect.way];
    log(table, seat.name + ': 「' + nameOf(effect.code) + '」을(를) ' + word + '.');
  }

  /* 조우 덱 살펴보기 창의 「○○ 밑에」. */
  function gloriaUnder(table, seat, index) {
    effectGloriaPut(table, seat, null, { code: table.enc.deck[index], way: 'under' });
  }

  function effectEncTopSee(table, seat, item) {
    const [code] = table.enc.deck;
    if (!code) {
      log(table, '알림 — 조우 덱이 비었어요.');
    } else if (looksDeeper(table, seat)) {
      askGloria(table, seat, 1);
    } else {
      pushDecide(table, seat, item, {
        ask: '조우 덱 맨 위 카드예요.',
        options: [{ text: '「' + nameOf(code) + '」', tile: { card: code }, manual: false, effects: [] }],
        left: 1,
      });
    }
  }

  function effectUnderTraitPay(table, seat, item, effect) {
    const source = testCard(table);
    const shares = (code) => traitList(code).some((trait) => traitList(source).includes(trait));
    const options = source
      ? underOf(seat)
          .filter(shares)
          .map((code) => ({ text: '「' + nameOf(code) + '」', tile: { card: code }, effects: [{ op: 'underTraitGo', code, by: effect.by }] }))
      : [];
    askInTest(table, seat, item, options, source ? '밑에 그 카드와 특성이 같은 조우 카드가 없어요.' : '조우 카드에 대한 판정이 아니에요.');
  }

  function effectUnderTraitGo(table, seat, item, effect) {
    const under = underOf(seat).slice();
    under.splice(under.indexOf(effect.code), 1);
    setUnder(seat, under);
    table.enc.discard.push(effect.code);
    if (table.test) {
      table.test.difficulty = Math.max(0, table.test.difficulty - effect.by);
    }
    log(table, seat.name + ': 밑의 「' + nameOf(effect.code) + '」을(를) 버려 이 판정의 난이도 −' + effect.by + '.');
  }

  /* ── 닻줄 · 주먹 갈고리 · 해도: 손에 든 채 소진하는 대신 버리고 그 [행동]을 쓴다. ── */
  const EXHAUST_STEPS = ['needReady', 'exhaust'];

  function handUse(table, seat, handIndex, targetUid, actIndex = 0) {
    const code = seat.hand[handIndex];
    const act = MKH.auto.acts(code)[actIndex];
    const item = { code, uid: '' };
    if (!act || !MKH.auto.hasCardRule(code, '손에서 행동') || actStopped(table, seat, item, '행동')) {
      return;
    }
    const bare = Object.assign({}, act, { effects: act.effects.filter((effect) => !EXHAUST_STEPS.includes(effect.op)) });
    seat.hand.splice(handIndex, 1);
    seat.discard.push(code);
    log(table, seat.name + ': 손의 「' + nameOf(code) + '」을(를) 버리고 그 능력을 써요.');
    runEffects(table, seat, item, actSteps(bare, false));
    openActTest(table, seat, code, bare, targetUid);
    runEffects(table, seat, item, actSteps(bare, true));
  }

  /* ── 미겔의 배낭: 다음 이벤트를 이어진 장소에 있는 것처럼(seat.asIf). 내는 동안만 자리를 바꿔 센다. ── */
  function effectKnapPlace(table, seat, item) {
    const here = placeOf(table, seat.at);
    const options = here
      ? neighbors(table, here).map((place) => ({
          text: '「' + placeWord(place) + '」',
          tile: { place: place.uid },
          effects: [{ op: 'knapSet', place: place.uid }],
        }))
      : [];
    askOne(table, seat, item, options, '이어진 장소가 없어요.');
  }

  function effectKnapSet(table, seat, item, effect) {
    seat.asIf = effect.place;
    log(
      table,
      seat.name + ': 다음에 내는 이벤트는 「' + placeWord(placeOf(table, effect.place)) + '」에 있는 것처럼 써요(이번 단계 안에 손에서 내 주세요).',
    );
  }

  /* 그 이벤트를 내는 동안만 자리를 바꾼다(asIfBegin → asIfEnd). 이벤트가 정말 옮겼으면 그 자리에 둔다. */
  function asIfBegin(table, seat, code) {
    if (!seat.asIf || seat.asIfReal || (MKH.data.card(code) || {}).type_code !== 'event' || !placeOf(table, seat.asIf)) {
      return false;
    }
    seat.asIfReal = seat.at;
    seat.at = seat.asIf;
    return true;
  }

  function asIfEnd(table, seat, code) {
    const place = seat.asIf;
    if (seat.at === place) {
      seat.at = seat.asIfReal;
    }
    delete seat.asIf;
    delete seat.asIfReal;
    effectTestPlaceAt(table, seat, { code }, { place });
  }

  /* 낼 때 고를 후보도 그 자리에서 센다(손 카드 창). */
  function asIfThere(table, seat, code, look) {
    if (!asIfBegin(table, seat, code)) {
      return look();
    }
    const found = look();
    seat.at = seat.asIfReal;
    delete seat.asIfReal;
    return found;
  }

  function handActTargets(table, seat, code, act) {
    return asIfThere(table, seat, code, () => actTargets(table, seat, act));
  }

  /* ── 마테오 신부: 봉인한 축복을 토큰 대신 — 축복은 +2 로 치고, 판정이 끝나면 주머니로 돌아간다. ── */
  const BLESS_WORTH = 2;

  function blessSources(table, seat) {
    return (seat.sealed || []).includes('bless')
      ? standingSeats(table)
          .filter((one) => MKH.auto.hasCardRule(one.code, '봉인 축복 대신') && one.id !== seat.id && one.at !== seat.at)
          .map((one) => ({ code: one.code, id: 'seat', owner: one, here: true }))
      : [];
  }

  function effectSealedBless(table, seat) {
    const tester = table.test && table.seats[table.test.seat];
    if (!tester || !(tester.sealed || []).includes('bless')) {
      log(table, '알림 — 판정하는 조사자에게 봉인한 축복이 없어요.');
      return;
    }
    tester.sealed.splice(tester.sealed.indexOf('bless'), 1);
    table.test.mod += BLESS_WORTH;
    table.blessBack = (table.blessBack || 0) + 1;
    log(table, seat.name + ': ' + tester.name + '에게 봉인한 축복을 써요 — 판정 +2, 이어서 토큰을 하나 더 공개해요.');
  }

  function blessBackSweep(table) {
    if (table.blessBack && !table.test) {
      table.bag.push(...Array.from({ length: table.blessBack }, () => 'bless'));
      autoLog(table, '봉인에서 쓴 축복 ' + table.blessBack + '개를 주머니로 풀었어요.');
      delete table.blessBack;
    }
  }

  /* ── 새뮤얼 블레이크(롤라): 손에 있는 동안 역할이 묶이고, 플레이 중이면 바꿀 때 공포 1. ── */
  function roleHeld(table, seat) {
    const held = autoOn(table) && handHasRule(seat, '손에 있으면 역할 고정');
    if (held) {
      log(table, '알림 — ' + seat.name + ': 손의 카드 때문에 지금은 역할을 바꿀 수 없어요.');
    } else if (autoOn(table) && seatHasRule(seat, '역할 바꿀 때 공포 1')) {
      seat.horror += 1;
      autoLog(table, seat.name + ': 역할을 바꾸는 비용으로 공포 1.');
    }
    return held;
  }

  function roleBan(table, seat, code) {
    const by = autoOn(table) && seat.hand.find((one) => one !== code && MKH.auto.hasCardRule(one, '손에 있으면 역할 고정'));
    const classes = factionsOf(code).filter((name) => name !== 'neutral');
    return by && classes.length && !classes.includes(seat.role || 'neutral') ? by : '';
  }

  /* 복수심에 불타는 사냥개: 교전한 동안 플레이어 카드 효과로 뽑지 못한다. */
  function drawShut(table, seat, item) {
    const mine = item && item.code && (MKH.data.card(item.code) || {}).faction_code !== 'mythos';
    const foe =
      mine &&
      autoOn(table) &&
      table.enemies.find((enemy) => enemy.engaged === seat.id && MKH.auto.hasCardRule(enemy.code, '교전 중 카드 효과 뽑기 막기'));
    if (foe) {
      log(table, '알림 — ' + seat.name + ': 「' + nameOf(foe.code) + '」과(와) 교전 중이라 카드 효과로 카드를 뽑지 못해요.');
    }
    return Boolean(foe);
  }

  /* 몰리 맥스웰: 특성을 대고(덱의 자산에 있는 것) 덱 위에서부터 그 특성의 첫 자산. */
  function effectTraitCall(table, seat, item) {
    const isAsset = (code) => (MKH.data.card(code) || {}).type_code === 'asset';
    const traits = Array.from(new Set(seat.deck.filter(isAsset).flatMap((code) => traitList(code))));
    const options = traits
      .map((trait) => ({ text: MKH.data.traitName(trait) || trait, effects: [{ op: 'traitCallGo', trait }] }))
      .sort((left, right) => left.text.localeCompare(right.text, 'ko'));
    askOne(table, seat, item, options, '덱에 자산이 없어요.');
  }

  function effectTraitCallGo(table, seat, item, effect) {
    const at = seat.deck.findIndex((code) => (MKH.data.card(code) || {}).type_code === 'asset' && hasTraitCode(code, effect.trait));
    const [code] = seat.deck.splice(at, 1);
    seat.hand.push(code);
    seat.deck = shuffle(seat.deck);
    log(table, seat.name + ': 덱 위 ' + (at + 1) + '장을 공개해 「' + nameOf(code) + '」을(를) 뽑고 나머지는 덱에 섞었어요.');
  }

  /* 맨디 톰슨: 같은 장소의 조사자가 찾을 때 3장 더 보거나 하나 더 고르기(라운드 1회). */
  function searchHelper(table, seatId) {
    const seat = table.seats[seatId];
    return standingSeats(table).find(
      (one) => autoOn(table) && one.at && one.at === seat.at && one.searchRound !== table.round && MKH.auto.hasCardRule(one.code, '찾기 3장 더'),
    );
  }

  function spendSearchHelp(table, seatId, what) {
    const helper = searchHelper(table, seatId);
    if (helper) {
      helper.searchRound = table.round;
      log(table, helper.name + ': 「' + nameOf(helper.code) + '」 — 이 찾기에서 ' + what + '.');
    }
  }

  Object.assign(CARD_EFFECTS, {
    runeCut: effectRuneCut,
    runeSet: effectRuneSet,
    runeEnd: (table, seat, item, effect) => RUNE_ENDS[effect.rune](table, seat, item),
    runeHunt: effectRuneHunt,
    rivalHypo: effectRivalHypo,
    rivalSet: effectRivalSet,
    grizzledWin: effectGrizzledWin,
    grizzledVictory: effectGrizzledVictory,
    purseSpend: effectPurseSpend,
    purseGain: (table, seat, item, effect) => (seat.resources += effect.by),
    untilMyTurn: effectUntilMyTurn,
    pinAsset: effectPinAsset,
    armorTest: effectArmorTest,
    armorGo: effectArmorGo,
    armorBreaks: effectArmorBreaks,
    armorSeen: effectArmorSeen,
    takeFallen: effectTakeFallen,
    gloriaPick: effectGloriaPick,
    gloriaPut: effectGloriaPut,
    encTopSee: effectEncTopSee,
    underTraitPay: effectUnderTraitPay,
    underTraitGo: effectUnderTraitGo,
    knapPlace: effectKnapPlace,
    knapSet: effectKnapSet,
    sealedBless: effectSealedBless,
    traitCall: effectTraitCall,
    traitCallGo: effectTraitCallGo,
  });

  /* 조작이 끝날 때마다(restSweep). */
  function playSweepLast(before, after) {
    if (before.phase !== after.phase) {
      seatList(after).forEach((seat) => delete seat.asIf);
    }
    blessBackSweep(after);
    if (autoOn(after)) {
      grizzledSweep(before, after);
      bondSweep(after);
    }
  }
