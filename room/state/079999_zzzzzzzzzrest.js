  /* ── 조각 079999_zzzzzzzzzrest.js — 「참고」로만 알리던 가라앉은 도시 · 사이드 시나리오 카드의 실행(구문 js/auto 01_effects_world_zzzzzzrest) ── */
  /* 12-23 망령 「손으로 남은거 못해본 것 다 해봐」. 조작이 끝날 때마다 보는 것은 맨 아래 restSweep(조각 zzzzzzzzlast 의 lastSweep 이 부른다). */

  /* ── 판에서 얻고 잃는 장소 특성 ── 카드 규칙 「여기 특성 얻음 Crime Scene」 · 「이어진 곳까지 특성 잃음 Dark」(베일 랜턴 — 조종하는 조사자의 장소부터). */
  const TRAIT_SHIFT = /^(여기|이어진 곳까지) 특성 (얻음|잃음) (.+)$/;

  function shiftTraits(table) {
    table.places.forEach((place) => ['traitsMore', 'traitsLess'].forEach((field) => delete place[field]));
    table.places.forEach((place) => traitsPinned(table, place));
    standingCards(table).forEach((one) => {
      const here = placeOf(table, one.place || (table.seats[one.seat] || {}).at);
      if (!here || one.card.blank) {
        return;
      }
      MKH.auto.cardRulesLike(one.code, TRAIT_SHIFT).forEach(([, reach, way, trait]) => {
        const field = way === '얻음' ? 'traitsMore' : 'traitsLess';
        [here].concat(reach === '여기' ? [] : neighbors(table, here)).forEach((place) => (place[field] = (place[field] || []).concat(trait)));
      });
    });
  }

  /* ── 카드를 공격하는 적 ── 억류된 희생양(교전하지 않은 적이, 공포도 피해로) · 장갑차(같은 장소의 준비된 적이 다른 표적 대신). */
  function strikeThing(table, enemy, name, hit) {
    const strike = enemyStrike(table, enemy);
    const against = MKH.auto.cardRulesLike(enemy.code, /^(\S+) 공격 피해 \+(\d+)$/).find(([, code]) => code === hit.code);
    const damage = strike.damage + (hit.horrorToo ? strike.horror : 0) + (against ? Number(against[2]) : 0);
    hit.card.damage = (hit.card.damage || 0) + damage;
    enemy.exhausted = !foeKeyword(table, enemy, KEYWORD_RELENTLESS);
    autoLog(table, '「' + nameOf(enemy.code) + '」이(가) 「' + name + '」을(를) 공격: 피해 ' + damage + ' (모두 ' + hit.card.damage + ').');
  }

  function strikeLaid(table) {
    const laid = table.places.flatMap((place) =>
      (place.attach || [])
        .map((card, index) => attachedEntry(place, index))
        .filter((card) => MKH.auto.hasCardRule(card.code, '적 단계에 공격받음'))
        .map((card) => ({ place, card })),
    );
    return laid.flatMap(({ place, card }) => {
      const foes = table.enemies.filter((enemy) => {
        const busy = enemy.engaged || (isMassive(enemy) && standingSeats(table).some((seat) => seat.at === place.uid));
        return enemy.at === place.uid && !enemy.exhausted && !enemy.shadow && !busy;
      });
      foes.forEach((enemy) => strikeThing(table, enemy, nameOf(card.code), { card, code: card.code, horrorToo: true }));
      return foes;
    });
  }

  function strikeCars(table) {
    const cars = (table.vehicles || []).filter((car) => MKH.auto.hasCardRule(car.code, '적이 대신 공격'));
    return cars.flatMap((car) => {
      const foes = table.enemies.filter((enemy) => enemy.at === car.at && !enemy.exhausted && !enemy.shadow);
      foes.forEach((enemy) => strikeThing(table, enemy, nameOf(car.code), { card: car, code: car.code }));
      if (foes.length && car.damage >= ((MKH.data.card(car.code) || {}).health || Infinity)) {
        log(table, '알림 — 「' + nameOf(car.code) + '」이(가) 부서졌어요. 「호위」 카드의 「호위 실패」 단추를 눌러 주세요.');
      }
      return foes;
    });
  }

  /* 적 단계의 공격 앞에서: 무엇이든 공격했으면 true(「공격할 적이 없어요」를 적지 않게). */
  function strikeThings(table) {
    return autoOn(table) && strikeLaid(table).concat(strikeCars(table)).length > 0;
  }

  function effectVehicleFar(table, seat, item, effect) {
    const from = table.places.find((place) => place.code === effect.from);
    const far = from ? distancesFrom(table, [from]) : new Map();
    const most = Math.max(0, ...far.values());
    const spots = table.places.filter((place) => far.get(place.uid) === most);
    table.aside = table.aside.filter((code) => code !== effect.code);
    askOne(
      table,
      seat || seatList(table)[0],
      item,
      spots.map((place) => ({
        text: placeWord(place),
        tile: { place: place.uid },
        effects: [{ op: 'vehiclePutAt', code: effect.code, at: place.uid }],
      })),
      '놓을 장소가 없어요 — 「옮기기 → 판에 탑승물로」로 놓아 주세요.',
    );
  }

  /* ── 줄리아 스턴의 올가미 ── 피해를 받으려 하면 올가미(적 위 자원) 하나를 치우고, 치울 것이 없으면 그 피해는 0. */
  function snareEats(table, enemy) {
    if (!MKH.auto.hasCardRule(enemy.code, '올가미로 버팀')) {
      return false;
    }
    if (!enemy.res) {
      autoLog(table, '「' + nameOf(enemy.code) + '」 — 치울 올가미가 없어 피해를 받지 않아요.');
      return true;
    }
    enemy.res -= 1;
    autoLog(table, '「' + nameOf(enemy.code) + '」 — 올가미 하나를 치우고 피해를 받아요(남은 올가미 ' + enemy.res + ').');
    return false;
  }

  /* 네이스: 공격 피해를 받을 때 그 장소에 꿈꾸는 이(표시 토큰)가 있으면 하나를 치우고 피해 1을 취소. */
  function dreamerShield(table, enemy, amount, attack) {
    const place = placeOf(table, enemy.at);
    if (!attack || !amount || !autoOn(table) || !place || !place.marks || !MKH.auto.hasCardRule(enemy.code, '꿈꾸는 이가 막음')) {
      return amount;
    }
    addMarks(table, null, place, -1);
    autoLog(table, '「' + nameOf(enemy.code) + '」 — 꿈꾸는 이 하나를 치우고 피해 1을 취소했어요.');
    return amount - 1;
  }

  /* 복수심에 불타는 유령: 주문 · 유물 · 부적의 공격이면 피해를 줄이지 않는다. */
  function capLifted(table, enemy) {
    const [open] = MKH.auto.cardRulesLike(enemy.code, /^피해 그대로 (\S+)$/);
    const source = (table.test || {}).source;
    return Boolean(open && source) && traitsFit(source, open[1].split('|'));
  }

  /* ── 행동 하나하나 ── 무엇을 했는지 적어 두고(판정을 여는 행동은 그 판정이 끝난 뒤) 「강제 행동 뒤」를 부른다. 한 번 누름에 한 행동. */
  /* 12-24 01:40 망령 「그 분류에 해당하는 행동을 가를 수 있도록 기록에 남길 것」: 한 행동이 두 종류일 수 있다([행동] 협상 능력 = 협상 + 활성화,
     카드의 전투 능력 = 전투 + 활성화, 전투 이벤트 = 플레이 + 전투) — 첫 종류는 act, 모두는 kinds 에 적는다. */
  function noteAct(table, seat, act, code = '') {
    const waiting = table.actsWait || [];
    const mine = waiting.find((one) => one.seat === seat.id);
    if (act && !mine) {
      table.actsWait = waiting.concat({ seat: seat.id, act, code, kinds: [act] });
    } else if (act && !actKinds(mine).includes(act)) {
      mine.kinds = actKinds(mine).concat(act);
    }
  }

  const actKinds = (entry) => entry.kinds || [entry.act];

  function actsSweep(table) {
    if (table.test || !(table.actsWait || []).length) {
      return;
    }
    const waiting = table.actsWait;
    delete table.actsWait;
    const before = structuredClone(table);
    waiting.forEach((entry) => {
      const { seat: id, act, code } = entry;
      const seat = table.seats[id];
      const phase = ONCE_STAMPS.단계(table);
      const twin = Boolean(seat.lastAct) && seat.lastAct.act === act && seat.lastAct.phase === phase;
      seat.lastAct = { act, phase };
      actKinds(entry).forEach((kind) => writeRound(table, seat, 'didActs', kind));
      noteInjury(table, seat, act);
      groupBans(table, seat, actKinds(entry));
      happen('행동', { seat: id, place: seat.at, codes: code ? [code] : [], kinds: actKinds(entry), twin });
    });
    happenings(before, table);
  }

  /* 12-24 부상 넷(팔 부상 · 다리 부상 · 공황 · 인사불성 — 「카드 규칙: 행동 묶음 전투|활성화」): 묶음 가운데 하나를 한 뒤에는
     남은 차례 동안 그 묶음의 행동을 모두 못 한다. 막는 것은 seat.bans(차례가 끝나면 지워진다 — 카드가 떠나면 banOf 가 안 본다). */
  const ACT_GROUP = /^행동 묶음 (\S+)$/;

  function groupBans(table, seat, kinds) {
    if (!autoOn(table)) {
      return;
    }
    seat.threat.concat(seat.play).forEach((item) => {
      MKH.auto.cardRulesLike(item.code, ACT_GROUP).forEach((found) => {
        const group = found[1].split('|');
        const did = kinds.find((kind) => group.includes(kind));
        if (did && !(seat.bans || []).some((ban) => ban.uid === item.uid)) {
          seat.bans = (seat.bans || []).concat(group.map((act) => ({ act, until: '차례', code: item.code, uid: item.uid })));
          autoLog(
            table,
            seat.name + ': 「' + nameOf(item.code) + '」 — ' + did + ' 행동을 했으니 이번 차례에는 ' + group.join(' · ') + ' 행동을 못 해요.',
          );
        }
      });
    });
  }

  /* 부상(행운의 냉대): 정해진 행동은 차례마다 한 번 — 피해나 공포 1을 받으면 그 차례는 무시. */
  function noteInjury(table, seat, act) {
    if (seat.injury && seat.injury.act === act) {
      seat.injury.used = ONCE_STAMPS.차례(table);
    }
  }

  function injuryBan(table, seat, act) {
    const { injury } = seat;
    const turn = ONCE_STAMPS.차례(table);
    return injury && injury.act === act && injury.used === turn && injury.free !== turn ? { code: injury.code, act } : null;
  }

  /* ── 불 꺼진 장소 ── 능력을 쓸 때마다 행동 1이나 공포 1을 더. */
  function darkToll(table, seat, code) {
    const place = placeOf(table, seat.at);
    const dark = (table.agendaSide || []).find((item) => MKH.auto.hasCardRule(item.code, '표시 장소 능력마다 행동이나 공포'));
    if (!dark || !place || place.code !== code || !place.marks || !autoOn(table)) {
      return;
    }
    const ways = [{ text: '공포 1 받기', effects: [{ op: 'horror', by: 1 }] }];
    if (seat.actions > 0) {
      ways.unshift({ text: '행동 1 더 쓰기', effects: [{ op: 'actions', by: -1 }] });
    }
    askOne(table, seat, { code: dark.code, uid: dark.uid }, ways, '');
  }

  /* ── 덱 · 손 ── */
  function fullCost(table, seat, code) {
    const printed = Math.max(0, Number((MKH.data.card(code) || {}).cost) || 0);
    return Math.max(0, printed - standingCut(table, seat, code));
  }

  function playFrom(table, seat, code, pile) {
    const cost = fullCost(table, seat, code);
    const at = pile.lastIndexOf(code);
    if (at < 0 || cost > seat.resources) {
      log(table, '알림 — ' + seat.name + ': 「' + nameOf(code) + '」을(를) 낼 수 없어요(자원 ' + cost + ').');
      return;
    }
    pile.splice(at, 1);
    seat.resources -= cost;
    putInPlay(table, seat, withCustomBonus(seat, playItem(table, code)));
    log(table, seat.name + ': 「' + nameOf(code) + '」을(를) 냈어요(자원 ' + cost + ').');
  }

  function offerPaidPlay(table, seat, code, op, why) {
    const cost = fullCost(table, seat, code);
    if (cost <= seat.resources) {
      pushDecide(
        table,
        seat,
        { code },
        {
          options: [
            { text: '내기 (자원 ' + cost + ')', manual: false, effects: [{ op }] },
            { text: '안 함', manual: false, effects: [{ op: 'skip' }] },
          ],
          left: 1,
        },
      );
      log(table, '알림 — ' + seat.name + ': 「' + nameOf(code) + '」 — ' + why + ' 판 위 띠의 「결정」.');
    }
  }

  /* 두려운 기계장치: 손 칸을 하나라도 쓰는 자산 하나를 골라 버리기. */
  function effectHandAssetOut(table, seat, item) {
    const held = seat.play.filter((asset) =>
      String((MKH.data.card(asset.code) || {}).real_slot || (MKH.data.card(asset.code) || {}).slot || '').match(/Hand|손/),
    );
    askOne(
      table,
      seat,
      item,
      held.map((asset) => ({ text: '「' + nameOf(asset.code) + '」', tile: { card: asset.code }, effects: [{ op: 'dropMineUid', uid: asset.uid }] })),
      '손 칸을 쓰는 자산이 없어요.',
    );
  }

  /* ── 칸을 더 주는 주요사건(필멸의 탐구: 아미티지 박사) ── 카드 규칙 「카드 02040 있으면 칸 손 +2」. 매트의 칸 수(slotBonus)가 seat.gift 를 더한다. */
  function giftSweep(table) {
    const gifts = currentThreadCodes(table).flatMap((code) => MKH.auto.cardRulesLike(code, /^카드 (\S+) 있으면 칸 (\S+) \+(\d+)$/));
    seatList(table).forEach((seat) => {
      delete seat.gift;
      gifts
        .filter(([, code]) => seat.play.some((asset) => asset.code === code))
        .forEach(([, , slot, by]) => (seat.gift = Object.assign({}, seat.gift, { [slot]: Number(by) })));
    });
  }

  const countIn = (list, code) => (list || []).filter((one) => one === code).length;

  /* 어린 실비: 손 · 덱에서 버려지면(판에서 버려진 것이 아니면) 비용을 내고 낼 수 있다. */
  function sylvieSweep(before, after) {
    seatList(after).forEach((seat) => {
      const was = before.seats[seat.id];
      const code = Array.from(new Set(seat.discard)).find((one) => MKH.auto.hasCardRule(one, '버려지면 내기'));
      const fell = was && code && countIn(seat.discard, code) > countIn(was.discard, code);
      if (fell && !was.play.some((item) => item.code === code)) {
        offerPaidPlay(after, seat, code, 'playFallen', '버려져서 비용을 내고 낼 수 있어요.');
      }
    });
  }

  /* 정부 요원: 딱 1 차이로 실패하려 할 때 손에서. 판정마다 한 번만 묻는다. */
  function nearMissSweep(table) {
    const { test } = table;
    const seat = test && table.seats[test.seat];
    const code = seat && seat.hand.find((one) => MKH.auto.hasCardRule(one, '1 차이 실패 때 내기'));
    if (!code || test.nearMiss === table.drawn.length) {
      return;
    }
    const result = testResult(table);
    if (result.drawn && !result.success && !result.fail && shortfall(table) === 1) {
      test.nearMiss = table.drawn.length;
      offerPaidPlay(table, seat, code, 'playHeld', '딱 1 차이로 실패하려 해요. 내면 성공으로 바뀔 수 있어요.');
    }
  }

  /* ── 붙은 자산이 판을 떠나면(악덕과 악행) ── 카드 규칙 「붙은 자산 떠나면 의지 3」: 실패하면 다른 자산으로 옮겨 붙는다. */
  function wornSweep(before, after) {
    seatList(before).forEach((was) =>
      was.play
        .filter((asset) => (asset.attached || []).some((one) => MKH.auto.hasCardRule(one.code, '붙은 자산 떠나면 의지 3')))
        .filter((asset) => !seatList(after).some((seat) => zoneItem(seat, 'play', asset.uid)))
        .forEach((asset) => {
          const worn = asset.attached.find((one) => MKH.auto.hasCardRule(one.code, '붙은 자산 떠나면 의지 3'));
          const seat = after.seats[was.id];
          if (seat && !seat.defeated) {
            queueTest(after, seat, { code: worn.code }, MKH.auto.parseEffects('판정 의지 3; 실패하면 버려진 이 카드 다른 자산에 붙이기'));
            nextQueuedTest(after);
          }
        }),
    );
  }

  function effectReattachSelf(table, seat, item) {
    const free = seat.play.filter((asset) => {
      const card = MKH.data.card(asset.code) || {};
      return card.type_code === 'asset' && !card.permanent && !(asset.attached || []).some((one) => one.code === item.code);
    });
    askOne(
      table,
      seat,
      item,
      free.map((asset) => ({ text: '「' + nameOf(asset.code) + '」', tile: { card: asset.code }, effects: [{ op: 'reattachTo', uid: asset.uid }] })),
      '옮겨 붙을 다른 자산이 없어요.',
    );
  }

  function effectReattachTo(table, seat, item, effect) {
    const asset = zoneItem(seat, 'play', effect.uid);
    const at = table.enc.discard.lastIndexOf(item.code);
    if (asset && at >= 0) {
      table.enc.discard.splice(at, 1);
      asset.attached = (asset.attached || []).concat({ code: item.code, owner: '' });
      log(table, '「' + nameOf(item.code) + '」이(가) 「' + nameOf(asset.code) + '」에 옮겨 붙었어요.');
    }
  }

  /* 균류 부패: 붙은 자산의 글을 없는 것으로(특성은 그대로). 떨어지면 되돌린다. */
  const WORN_BLANK = '붙은 카드';

  function wornBlankSweep(table) {
    seatList(table).forEach((seat) =>
      seat.play.forEach((asset) => {
        const covered = (asset.attached || []).some((one) => MKH.auto.hasCardRule(one.code, '붙은 자산 글 없음')) || ridesBlank(seat, asset);
        if (covered && !asset.blank && autoOn(table)) {
          asset.blank = WORN_BLANK;
          autoLog(table, seat.name + ': 「' + nameOf(asset.code) + '」의 글은 붙은 카드가 떨어질 때까지 없는 것으로 쳐요.');
        } else if (!covered && asset.blank === WORN_BLANK) {
          delete asset.blank;
        }
      }),
    );
  }

  /* 식어 버린 흔적: 지금 주요사건이 그 특성의 적 · 장소에 단서를 더 얹는다(카드 규칙 「단서값 특성 Hideout +1인원」 · 「나올 때 단서 특성 Suspect +1인원」). */
  function threadClues(table, code, what) {
    return currentThreadCodes(table)
      .flatMap((thread) => MKH.auto.cardRulesLike(thread, /^(단서값|나올 때 단서) 특성 (\S+) \+(\d+)인원$/))
      .filter(([, kind, trait]) => kind === what && hasTraitCode(code, trait))
      .reduce((sum, found) => sum + Number(found[3]) * Math.max(1, table.order.length), 0);
  }

  /* ── 더미 · 승점 더미 ── */
  function effectPileUntil(table, seat, item, effect) {
    const pile = pileOf(table, effect.name);
    let drawn = '';
    while (pile.length && !(drawn && traitsFit(drawn, effect.traits))) {
      drawn = pile.shift();
      drawThisFor(table, seat, drawn);
    }
  }

  /* 형제단 적이 승점 더미에 들어가면 뒷면 글을 모두에게. */
  function victorySweep(before, after) {
    const rule = currentThreadCodes(after).flatMap((code) => MKH.auto.cardRulesLike(code, /^승점에 들면 뒷면 (\S+)$/))[0];
    const fresh = rule && after.victory.find((code) => hasTraitCode(code, rule[1]) && countIn(after.victory, code) > countIn(before.victory, code));
    const back = fresh && (MKH.data.card(fresh) || {}).back_link;
    if (back) {
      after.backShow = { code: back, from: fresh, stamp: showStamp() };
    }
  }

  /* 용의자 · 은신처가 판에 하나도 없으면 실마리에서 나올 때까지. */
  function leadsSweep(table) {
    const rule = currentThreadCodes(table).flatMap((code) =>
      MKH.auto.cardRulesLike(code, /^판에 (\S+) 없으면 더미 (\S+)에서$/).map((found) => [code].concat(found.slice(1))),
    )[0];
    if (!rule || !table.places.length || !(table.piles || []).some((pile) => pile.name === rule[2] && pile.codes.length)) {
      return;
    }
    const traits = rule[1].split('|');
    const onBoard =
      table.places.concat(table.enemies).some((one) => traitsFit(one.code, traits)) || shownList(table).some((one) => traitsFit(one.code, traits));
    if (!onBoard && !(table.decides || []).length && !table.test) {
      autoLog(table, '「' + nameOf(rule[0]) + '」 — 판에 맞는 카드가 없어 「' + rule[2] + '」 더미에서 나올 때까지 뽑아요.');
      effectPileUntil(table, table.seats[table.active] || seatList(table)[0], { code: rule[0] }, { name: rule[2], traits });
    }
  }

  /* 복제하는 변이체: 판을 떠나면 버린 더미가 아니라 게임에서. */
  function purgeSweep(before, after) {
    const pile = after.enc.discard;
    Array.from(new Set(pile))
      .filter((code) => MKH.auto.hasCardRule(code, '떠나면 게임에서') && countIn(pile, code) > countIn(before.enc.discard, code))
      .forEach((code) => {
        pile.splice(pile.lastIndexOf(code), 1);
        autoLog(after, '「' + nameOf(code) + '」을(를) 게임에서 뺐어요.');
      });
  }

  /* ── 카드의 일 ── */
  function effectOthersWith(table, seat, item, effect) {
    standingSeats(table)
      .filter((one) => one !== seat && one.play.some((asset) => effect.codes.includes(asset.code)))
      .forEach((one) => queueTest(table, one, item, effect.effects));
    if (!table.test) {
      nextQueuedTest(table);
    }
  }

  function effectHurtFirst(table, seat, item, effect) {
    const guest = seat.play.find((asset) => effect.codes.includes(asset.code) && soakLimit(asset, effect.take) > (asset[effect.take] || 0));
    if (guest) {
      hurtAsset(table, seat, guest, effect);
    } else {
      seat[effect.take] += effect.by;
      log(table, seat.name + ': ' + TAKE_WORDS[effect.take] + ' +' + effect.by + '.');
    }
  }

  function effectSkillsUp(table, seat, item, effect) {
    pushDecide(table, seat, item, {
      options: Object.keys(ICON_NAMES).map((key) => ({
        text: ICON_NAMES[key] + ' +' + effect.by,
        manual: false,
        effects: [{ op: 'skillMod', key, by: effect.by }],
      })),
      left: effect.count,
    });
    log(table, '알림 — ' + seat.name + ': 능력 ' + effect.count + '개를 골라 주세요. 판 위 띠의 「결정」.');
  }

  /* 등불: 판의 적(정예 빼고) · 재앙 하나를 없앤다. */
  function effectCeaseOne(table, seat, item) {
    const isTreachery = (code) => (MKH.data.card(code) || {}).type_code === 'treachery';
    const foes = table.enemies
      .filter((enemy) => !isElite(enemy))
      .map((enemy) => ({ text: '「' + nameOf(enemy.code) + '」', tile: { enemy: enemy.uid }, uid: enemy.uid }));
    const worn = seatList(table).flatMap((one) =>
      one.threat
        .filter((card) => isTreachery(card.code))
        .map((card) => ({ text: '「' + nameOf(card.code) + '」 (' + one.name + ')', tile: { card: card.code }, uid: card.uid })),
    );
    const laid = table.places.flatMap((place) =>
      (place.attach || [])
        .filter((card) => isTreachery(card.code || card))
        .map((card) => ({
          text: '「' + nameOf(card.code || card) + '」 (' + placeWord(place) + ')',
          tile: { place: place.uid },
          at: place.uid,
          code: card.code || card,
        })),
    );
    const options = foes
      .concat(worn, laid)
      .map(({ text, tile, uid, at, code }) => ({ text, tile, effects: [{ op: 'ceaseThis', uid: uid || '', at: at || '', code: code || '' }] }));
    askOne(table, seat, item, options, '없앨 적이나 재앙이 없어요.');
  }

  function effectCeaseThis(table, seat, item, effect) {
    const enemy = table.enemies.find((one) => one.uid === effect.uid);
    if (enemy) {
      table.enemies.splice(table.enemies.indexOf(enemy), 1);
      shedAttached(table, enemy);
      shedSwarm(table, enemy);
    }
    seatList(table).forEach((one) => (one.threat = one.threat.filter((card) => card.uid !== effect.uid)));
    const place = effect.at && placeOf(table, effect.at);
    if (place) {
      place.attach.splice(
        place.attach.findIndex((card) => (card.code || card) === effect.code),
        1,
      );
    }
    log(table, '「' + nameOf(enemy ? enemy.code : effect.code || item.code) + '」을(를) 게임에서 뺐어요.');
  }

  function effectFoeAsDifficulty(table, seat, item, effect) {
    const enemy = targetEnemy(table);
    if (enemy && table.test) {
      table.test.difficulty = enemyValue(table, enemy, effect.key);
      autoLog(table, '난이도 = 「' + nameOf(enemy.code) + '」의 ' + (effect.key === 'evade' ? '회피값 ' : '전투값 ') + table.test.difficulty + '.');
      if (effect.damage) {
        const effects = [{ op: 'hurtUid', uid: enemy.uid, count: effect.damage }];
        table.test.successDo = (table.test.successDo || []).concat({ seat: seat.id, code: item.code, uid: item.uid || '', effects });
      }
    }
  }

  Object.assign(CARD_EFFECTS, {
    noCommitAll: (table, seat, item) => {
      if (table.test) {
        table.test.noCommit = { all: true, code: item.code };
      }
    },
    reattachSelf: effectReattachSelf,
    reattachTo: effectReattachTo,
    othersWith: effectOthersWith,
    hurtFirst: effectHurtFirst,
    skillsUp: effectSkillsUp,
    skillMod: (table, seat, item, effect) => {
      seat.mods = Object.assign({}, seat.mods, { [effect.key]: ((seat.mods || {})[effect.key] || 0) + effect.by });
      log(table, seat.name + ': ' + ICON_NAMES[effect.key] + ' +' + effect.by + ' (게임이 끝날 때까지).');
    },
    ceaseOne: effectCeaseOne,
    ceaseThis: effectCeaseThis,
    mineReadAs: (table, seat, item, effect) => (seat.readAs = { from: effect.from, to: effect.to }),
    vehicleFar: effectVehicleFar,
    vehiclePutAt: (table, seat, item, effect) => {
      putVehicle(table, effect.code, effect.at);
      autoLog(table, '「' + nameOf(effect.code) + '」을(를) 「' + placeWord(placeOf(table, effect.at)) + '」에 놓았어요.');
    },
    injure: (table, seat, item, effect) => {
      seat.injury = { act: effect.act, code: item.code };
      log(table, seat.name + ': 부상 — 게임이 끝날 때까지 ' + effect.act + ' 행동은 차례마다 한 번이에요.');
    },
    injuryFree: (table, seat) => {
      if (seat.injury) {
        seat.injury.free = ONCE_STAMPS.차례(table);
      }
    },
    pileUntil: effectPileUntil,
    foeAsDifficulty: effectFoeAsDifficulty,
    hurtUid: (table, seat, item, effect) => {
      const enemy = table.enemies.find((one) => one.uid === effect.uid);
      if (enemy) {
        hurtEnemy(table, seat, enemy, effect.count);
      }
    },
    handAssetOut: effectHandAssetOut,
    askNamed: (table, seat, item, effect) => {
      table.askWords = effect.ask;
      runEffects(table, seat, item, effect.effects);
      delete table.askWords;
    },
    dropMineUid: (table, seat, item, effect) => leaveZone(table, seat, 'play', effect.uid),
    playHeld: (table, seat, item) => playFrom(table, seat, item.code, seat.hand),
    playFallen: (table, seat, item) => playFrom(table, seat, item.code, seat.discard),
  });

  FOE_TESTS['어둠 장소의'] = (table, enemy) => hasTrait(placeOf(table, enemy.at), 'Dark');

  Object.assign(NEEDS, {
    needAgendaCode: (table, card, effect) => effect.codes.includes(table.agenda.codes[table.agenda.at]),
    needOwnClues: (table, card, effect) => (card.clues || 0) >= effect.count,
  });
  NEED_WORDS.needAgendaCode = '그 주요사건에서만 써요';
  NEED_WORDS.needOwnClues = '이 카드 위의 단서가 모자라요';

  /* 별세한 이들의 묘소: 지금 장까지 넣어 주요목적 덱에 남은 장수. */
  COUNT_OF['남은 주요목적'] = (table) => (table.act.done ? 0 : table.act.codes.length - table.act.at);

  PLACE_TESTS['3칸 안'] = (table, place, seat, item) => {
    const from = (seat && placeOf(table, seat.at)) || hereOf(table, item);
    return Boolean(from) && place !== from && distancesFrom(table, [from]).get(place.uid) <= 3;
  };

  Object.assign(IF_CHECKS, {
    /* 검은 광대버섯: 그 일이 이 적의 장소나 이어진 장소에서 났나. */
    nearThisFoe: (table, seat, cond, item) => {
      const at = placeOf(table, (table.event || {}).place);
      const foe = selfHost(table, item);
      const home = foe && placeOf(table, foe.at);
      return Boolean(at && home) && (at === home || neighbors(table, home).includes(at));
    },
    codeReady: (table, seat, cond) => seatList(table).some((one) => one.play.some((asset) => cond.codes.includes(asset.code) && !asset.exhausted)),
    steppedIn: (table) => Boolean((table.event || {}).from),
    twinAct: (table) => Boolean((table.event || {}).twin),
    actOfThis: (table, seat, cond, item) => ((table.event || {}).codes || []).includes(item.code),
    pickedWord: (table, seat, cond) => Boolean(targetEnemy(table)) && foeKeyword(table, targetEnemy(table), cond.word),
  });

  /* 조작이 끝날 때마다. */
  function restSweep(before, after) {
    justSweep(before, after);
    wornBlankSweep(after);
    giftSweep(after);
    playSweep(before, after);
    playSweepMore(before, after);
    playSweepLast(before, after);
    if (!autoOn(after)) {
      return;
    }
    leftSweep(before, after);
    sylvieSweep(before, after);
    nearMissSweep(after);
    wornSweep(before, after);
    victorySweep(before, after);
    purgeSweep(before, after);
    leadsSweep(after);
    actsSweep(after);
  }
