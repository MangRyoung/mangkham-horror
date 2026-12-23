  /* ── 조각 07996_rest.js — 여러 장 한꺼번에 · 조사자 밑 카드 · 뽑은 조우 카드 무르기 · 단계 건너뛰기 · 조사자 본인 능력 ── */
  /* 12-22 09:59 망령 「더 자동화 해 남은 것도」: 줄이 하나도 없던 조사자 카드(약점 폭로 · 반응 · 조사자 본인 능력)가 함께 쓰는 일.
     고르는 것은 판 위 띠 「결정」, 탁자가 알 수 없는 것(이름 대기 · 비밀리에 보기)은 알림으로 남긴다. */
  const UNDER = '밑 카드';

  function tell(table, item, text) {
    log(table, '알림 — 「' + nameOf(item.code) + '」: ' + text);
  }

  /* ── 여러 장 한꺼번에 ── */
  function assetsOf(seat, effect) {
    return seat.play.filter(
      (asset) =>
        (MKH.data.card(asset.code) || {}).type_code === 'asset' &&
        traitsFit(asset.code, effect.traits || []) &&
        (!effect.hurt || (asset.damage || 0) + (asset.horror || 0) > 0),
    );
  }

  function effectPurgeDiscard(table, seat, item, effect) {
    const gone = seat.discard.filter((code) => !effect.keepWeak || !isWeakness(code));
    seat.discard = seat.discard.filter((code) => effect.keepWeak && isWeakness(code));
    seat.removed = (seat.removed || []).concat(gone);
    autoLog(table, seat.name + ': 버린 더미 ' + gone.length + '장을 게임에서 뺐어요.');
  }

  function shuffleAssetIn(table, seat, asset) {
    removeFromZones(seat, asset);
    table.bag.push(...(asset.sealed || []));
    shedAttached(table, asset);
    seat.deck = shuffle(seat.deck.concat(asset.code));
    autoLog(table, seat.name + ': 「' + nameOf(asset.code) + '」을(를) 덱에 섞었어요.');
  }

  function effectAssetsAll(table, seat, item, effect) {
    const assets = assetsOf(seat, effect).filter((asset) => effect.how !== '덱에 섞기' || !isPermanent(asset.code));
    if (
      effect.how === '덱에 섞기' &&
      mixBarred(
        table,
        seat,
        assets.map((asset) => asset.code),
      )
    ) {
      return;
    }
    assets.forEach((asset) => {
      if (effect.how === '덱에 섞기') {
        shuffleAssetIn(table, seat, asset);
      } else {
        ASSET_DOES[effect.how](table, seat, asset);
      }
    });
  }

  function effectHandToss(table, seat, item, effect) {
    const gone = seat.hand.filter((code) => traitsFit(code, effect.traits));
    seat.hand = seat.hand.filter((code) => !traitsFit(code, effect.traits));
    seat.discard.push(...gone);
    autoLog(table, seat.name + ': 손에서 ' + (gone.map((code) => '「' + nameOf(code) + '」').join(' · ') || '0장') + '을(를) 버렸어요.');
  }

  function effectEachAsset(table, seat, item, effect) {
    assetsOf(seat, effect).forEach((asset) => {
      const options = effect.options.map((option) => ({
        text: '「' + nameOf(asset.code) + '」 — ' + option.text,
        effects: [{ op: 'onAsset', owner: seat.id, uid: asset.uid, effects: option.effects }],
      }));
      askOne(table, seat, item, options, '');
    });
  }

  function hurtAsset(table, owner, asset, effect) {
    asset[effect.take] = Math.max(0, (asset[effect.take] || 0) + effect.by);
    log(table, owner.name + ': 「' + nameOf(asset.code) + '」의 ' + TAKE_WORDS[effect.take] + ' ' + asset[effect.take] + '.');
    if (effect.by > 0 && soakFull(asset) && !threadTakesFallen(table, asset.code)) {
      dropFallen(table, owner, asset);
    }
  }

  function effectAssetGive(table, seat, item) {
    const at = table.pickedAsset;
    const owner = at && table.seats[at.owner];
    const options = standingSeats(table)
      .filter((one) => owner && one !== owner && one.at === owner.at)
      .map((one) => ({ text: one.name, tile: { who: one.id }, effects: [{ op: 'passAsset', from: owner.id, uid: at.uid, to: one.id }] }));
    askOne(table, seat, item, options, '같은 장소에 건넬 조사자가 없어요.');
  }

  /* 얹기: 플레이 중인 채 칸만 안 차지한다(도서관 이용권 · 엘리 호로비츠 박사 …) — 얹은 카드의 능력은 그대로 쓴다. */
  function hostItem(seat, item, code) {
    return code ? seat.play.find((one) => one.code.startsWith(code)) : zoneItem(seat, 'play', item.uid);
  }

  function effectAssetOnto(table, seat, item, effect) {
    const at = table.pickedAsset;
    const owner = at && table.seats[at.owner];
    const asset = owner && zoneItem(owner, 'play', at.uid);
    const host = hostItem(seat, item, effect.host);
    if (!asset || !host || asset === host) {
      return;
    }
    if (!effect.under) {
      asset.rides = host.uid;
      log(table, seat.name + ': 「' + nameOf(asset.code) + '」을(를) 「' + nameOf(host.code) + '」에 얹었어요(칸을 차지하지 않아요).');
      return;
    }
    if (isPermanent(asset.code)) {
      refusePermanent(table, asset.code);
      return;
    }
    removeFromZones(owner, asset);
    table.bag.push(...(asset.sealed || []));
    shedAttached(table, asset);
    host.attached = (host.attached || []).concat({ code: asset.code, owner: owner.id });
    autoLog(table, '「' + nameOf(asset.code) + '」을(를) 「' + nameOf(host.code) + '」 밑에 놓았어요.');
  }

  function effectRidersOff(table, seat, item, effect) {
    seat.play
      .filter((asset) => asset.rides && asset.rides === item.uid)
      .forEach((asset) => {
        if (effect.how === '내리기') {
          delete asset.rides;
          return;
        }
        leaveZone(table, seat, 'play', asset.uid, false);
        if (effect.how === '덱 밑으로' && seat.discard.includes(asset.code)) {
          seat.discard.splice(seat.discard.lastIndexOf(asset.code), 1);
          seat.deck.push(asset.code);
          autoLog(table, seat.name + ': 「' + nameOf(asset.code) + '」을(를) 덱 맨 밑에 놓았어요.');
        }
      });
  }

  function effectSwapBonded(table, seat, item, effect) {
    const asset = zoneItem(seat, 'play', item.uid);
    const at = table.aside.indexOf(effect.code);
    if (!asset || at < 0) {
      tell(table, item, '바꿀 결속 카드가 없어요.');
      return;
    }
    table.aside.splice(at, 1, asset.code);
    autoLog(table, seat.name + ': 「' + nameOf(asset.code) + '」을(를) 결속 카드 「' + nameOf(effect.code) + '」(으)로 바꿨어요.');
    asset.code = effect.code;
    asset.tokens = effect.carry ? asset.tokens : playItem(table, effect.code).tokens;
  }

  function copiesOf(seat, item) {
    return seat.play.filter((asset) => asset.code === item.code);
  }

  function effectSetAsideCopies(table, seat, item, effect) {
    copiesOf(seat, item)
      .slice(0, effect.count)
      .forEach((asset) => {
        removeFromZones(seat, asset);
        shedAttached(table, asset);
        table.aside.push(asset.code);
      });
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 ' + effect.count + '장을 따로 두었어요.');
  }

  function effectBurnCopy(table, seat, item) {
    seat.hand.splice(seat.hand.lastIndexOf(item.code), 1);
    seat.discard.push(item.code);
    log(table, seat.name + ': 손의 「' + nameOf(item.code) + '」 한 장을 버렸어요.');
  }

  function effectBondedDeal(table, seat, item, effect) {
    const codes = shuffle(effect.codes.filter((code) => table.aside.includes(code)));
    if (!codes.length) {
      tell(table, item, '따로 둔 결속 카드가 없어요.');
      return;
    }
    codes.forEach((code) => table.aside.splice(table.aside.indexOf(code), 1));
    seat.play.push(playItem(table, codes[0]));
    if (mixBarred(table, seat, codes.slice(1))) {
      table.aside.push(codes[1]);
      return;
    }
    seat.deck = shuffle(seat.deck.concat(codes.slice(1)));
    autoLog(table, seat.name + ': 결속 카드 「' + nameOf(codes[0]) + '」을(를) 들이고 나머지 ' + (codes.length - 1) + '장은 덱에 섞었어요.');
  }

  function effectAttachDiscarded(table, seat, item, effect) {
    const fits = (code) =>
      code !== item.code &&
      (!effect.type || (MKH.data.card(code) || {}).type_code === effect.type) &&
      traitsFit(code, effect.traits) &&
      !isWeakness(code);
    const options = Array.from(new Set(seat.discard.slice().reverse().filter(fits))).map((code) => ({
      text: '「' + nameOf(code) + '」',
      tile: { card: code, owner: seat.id },
      effects: [{ op: 'attachFromDiscard', code }],
    }));
    askOne(table, seat, item, options, '버린 더미에 붙일 카드가 없어요.');
  }

  function effectAttachFromDiscard(table, seat, item, effect) {
    const host = zoneItem(seat, 'play', item.uid);
    const at = seat.discard.lastIndexOf(effect.code);
    if (host && at >= 0) {
      seat.discard.splice(at, 1);
      host.attached = (host.attached || []).concat({ code: effect.code, owner: seat.id });
      log(table, seat.name + ': 「' + nameOf(effect.code) + '」을(를) 「' + nameOf(host.code) + '」에 붙였어요.');
    }
  }

  /* 손에 들고 있는 동안 걸리는 약점(탑·XVI · 악마·XV · 불가사의한 종잇장 · 모피 수송품). */
  function heldRules(seat) {
    const rulesIn = (zone, codes) =>
      codes.flatMap((code) =>
        MKH.auto
          .whileHeld(code)
          .filter((rule) => rule.zone === zone)
          .map((rule) => Object.assign({ code }, rule)),
      );
    return rulesIn('hand', seat.hand).concat(
      rulesIn(
        'threat',
        seat.threat.map((item) => item.code),
      ),
    );
  }

  function heldBlock(seat, what) {
    const rule = heldRules(seat).find((one) => one.blocks === what);
    return rule ? rule.code : '';
  }

  function heldSum(seat, fits, key) {
    return heldRules(seat)
      .filter(fits)
      .reduce((sum, rule) => sum + rule[key], 0);
  }

  /* 고른 자산의 아이콘 가운데 지금 판정에 맞는 수(만반의 대비 · 찰리 케인). */
  function matchingIcons(table) {
    const at = table.pickedAsset;
    const asset = at && zoneItem(table.seats[at.owner], 'play', at.uid);
    return asset && table.test ? iconsOf(asset.code, table.test.skill) : 0;
  }

  /* 버린 더미 맨 위 카드의 아이콘 가운데 지금 판정 능력과 같은 수(만능은 안 센다 — 야오틀). */
  function topDiscardIcons(table, seat) {
    const top = MKH.data.card(seat.discard[seat.discard.length - 1]) || {};
    return table.test ? top['skill_' + table.test.skill] || 0 : 0;
  }

  /* ── 덱 · 컬렉션 ── */
  const PUT_CARD = {
    '버린 더미로': (seat, code) => seat.discard.push(code),
    '덱 밑으로': (seat, code) => seat.deck.push(code),
    '덱에 섞기': (seat, code) => (seat.deck = shuffle(seat.deck.concat(code))),
    손으로: (seat, code) => seat.hand.push(code),
  };

  function effectCollectCard(table, seat, item, effect) {
    if (effect.to === '덱에 섞기' && mixBarred(table, seat, [effect.code])) {
      return;
    }
    PUT_CARD[effect.to](seat, effect.code);
    seat.gained = (seat.gained || []).concat(effect.code);
    autoLog(table, seat.name + ': 컬렉션의 「' + nameOf(effect.code) + '」 — ' + effect.to + '(끝내기 창의 얻은 카드에도 적었어요).');
  }

  /* 폭로 중인 약점은 아직 손에(revealWeakness), 낸 카드는 버린 더미에, 그 밖은 영역 · 공개한 카드에 있다. */
  function pullAny(table, seat, item) {
    if (item.fromHand && seat.hand.includes(item.code)) {
      return seat.hand.splice(seat.hand.lastIndexOf(item.code), 1)[0];
    }
    return pullSelf(table, seat, seat.play.concat(seat.threat).find((one) => one.uid && one.uid === item.uid) || item);
  }

  function effectRetireSelf(table, seat, item) {
    const code = pullAny(table, seat, item);
    if (code) {
      seat.removed = (seat.removed || []).concat(code);
      log(table, '알림 — ' + seat.name + ': 「' + nameOf(code) + '」을(를) 게임에서 뺐어요. 시트의 덱에서도 빼 주세요.');
    }
  }

  function effectSelfToDeckTop(table, seat, item) {
    const code = pullAny(table, seat, item);
    if (code) {
      seat.deck.unshift(code);
      autoLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 덱 맨 위에 놓았어요.');
    }
  }

  function effectCodeFromDiscard(table, seat, item, effect) {
    const found = seat.discard.filter((code) => code === effect.code).length;
    const count = effect.all ? found : Math.min(1, found);
    if (effect.to === '덱에 섞기' && count === 1 && mixBarred(table, seat, [effect.code])) {
      return;
    }
    Array.from({ length: count }).forEach(() => {
      seat.discard.splice(seat.discard.lastIndexOf(effect.code), 1);
      PUT_CARD[effect.to](seat, effect.code);
    });
    log(table, seat.name + ': 버린 더미의 「' + nameOf(effect.code) + '」 ' + count + '장 — ' + effect.to + '.');
  }

  function effectFromDeck(table, seat, item, effect) {
    const at = seat.deck.indexOf(item.code);
    if (at < 0) {
      return;
    }
    seat.deck.splice(at, 1);
    if (effect.to === '플레이 영역에') {
      putInPlay(table, seat, playItem(table, item.code));
    } else {
      PUT_CARD[effect.to === '버리기' ? '버린 더미로' : effect.to](seat, item.code);
    }
    autoLog(table, seat.name + ': 덱에서 찾은 「' + nameOf(item.code) + '」 — ' + effect.to + '.');
  }

  function searchWatched(table, seatId, count) {
    const seat = table.seats[seatId];
    return seat.deck.slice(0, count || seat.deck.length).some((code) => MKH.auto.whenSearched(code).length);
  }

  /* 덱을 찾는 창을 열기 직전: 찾는 카드 가운데 「찾을 때」 줄이 있는 것(놀라운 발견 · 충격적인 발견 …). 찾기를 취소시키면 false. */
  function searchFound(table, seatId, count) {
    const seat = table.seats[seatId];
    const looked = new Set(seat.deck.slice(0, count || seat.deck.length));
    let goesOn = true;
    looked.forEach((code) =>
      MKH.auto.whenSearched(code).forEach((line) => {
        if (!autoOn(table)) {
          log(table, '알림 — ' + seat.name + ': 찾는 카드 가운데 「' + nameOf(code) + '」이(가) 있어요. 카드대로 해 주세요.');
          return;
        }
        autoLog(table, seat.name + ': 덱을 찾다가 「' + nameOf(code) + '」이(가) 나왔어요.');
        runEffects(table, seat, { code }, line.effects);
        if (line.cancels) {
          seat.deck = shuffle(seat.deck);
          autoLog(table, seat.name + ': 덱 찾기를 취소하고 덱을 섞었어요.');
          goesOn = false;
        }
      }),
    );
    return goesOn;
  }

  function effectDigSkill(table, seat, item, effect) {
    if (!table.test) {
      tell(table, item, '판정 중일 때만 돼요.');
      return;
    }
    const fits = (code) => {
      const card = MKH.data.card(code) || {};
      return card.type_code === 'skill' && !isWeakness(code) && [card.faction_code, card.faction2_code, card.faction3_code].includes(effect.faction);
    };
    const at = seat.deck.findIndex((code) => fits(code) && !commitBlocked(table, seat, code));
    const passed = seat.deck.splice(0, at < 0 ? seat.deck.length : at);
    const back = passed.filter((code) => effect.shuffle || isWeakness(code));
    const found = at < 0 ? '' : seat.deck.shift();
    seat.discard.push(...passed.filter((code) => !back.includes(code)));
    seat.deck = shuffle(seat.deck.concat(back));
    log(
      table,
      seat.name + ': 덱에서 ' + (found ? passed.length + '장을 넘겨 「' + nameOf(found) + '」을(를) 찾았어요.' : '올릴 능력을 못 찾았어요.'),
    );
    if (found) {
      assistWith(table, seat, found, false);
      commitNowEffects(table, seat, found);
    }
  }

  function effectPurgeTop(table, seat) {
    const code = seat.deck[0];
    if (!code || isWeakness(code)) {
      drawCard(table, seat);
      return;
    }
    const same = (one) => nameOf(one) === nameOf(code);
    let gone = 0;
    ['deck', 'hand', 'discard'].forEach((pile) => {
      gone += seat[pile].filter(same).length;
      seat[pile] = seat[pile].filter((one) => !same(one));
    });
    seat.play
      .filter((one) => same(one.code) && !isPermanent(one.code))
      .forEach((one) => {
        removeFromZones(seat, one);
        table.bag.push(...(one.sealed || []));
        shedAttached(table, one);
        gone += 1;
      });
    seat.removed = (seat.removed || []).concat(Array(gone).fill(code));
    autoLog(table, seat.name + ': 「' + nameOf(code) + '」 ' + gone + '장을 덱 · 손 · 버린 더미 · 플레이 영역에서 모두 찾아 게임에서 뺐어요.');
  }

  /* 노먼 위더스: 덱 맨 위를 펴 두고, 약점이 드러나면 뽑는다(table.js change() 뒤마다). */
  function topShown(table) {
    if (!autoOn(table)) {
      return;
    }
    standingSeats(table)
      .filter((seat) => MKH.auto.has(seat.code, 'openTop') && !seat.mulligan && seat.deck[0] && isWeakness(seat.deck[0]) && !deckLock(seat))
      .forEach((seat) => {
        autoLog(table, seat.name + ': 덱 맨 위에 약점 「' + nameOf(seat.deck[0]) + '」이(가) 드러나 뽑았어요.');
        drawCard(table, seat);
      });
  }

  /* 종말의 전조가 덱 맨 위에 있으면 덱을 뽑거나 찾지 못한다. */
  function deckLock(seat) {
    return seat.deck[0] && MKH.auto.has(seat.deck[0], 'deckLock') ? seat.deck[0] : '';
  }

  function effectPlayTop(table, seat, item, effect) {
    const code = seat.deck[0];
    if (!code || (MKH.data.card(code) || {}).type_code === 'skill' || isWeakness(code)) {
      tell(table, item, '덱 맨 위에 낼 수 있는 카드가 없어요.');
      return;
    }
    seat.deck.shift();
    seat.hand.push(code);
    seat.nextCuts = (seat.nextCuts || []).concat({ by: effect.by, type: '', traits: [], from: item.code, free: false, code });
    log(
      table,
      '알림 — ' + seat.name + ': 덱 맨 위의 「' + nameOf(code) + '」을(를) 손에 들었어요. 손에서 눌러 바로 내 주세요(비용 −' + effect.by + ').',
    );
  }

  /* ── 조사자 밑 카드(세피나 · 다이애나 · 조지 · 글로리아) — 따로 덱과 같은 자리(seat.sideDecks)라 조사자 칸에 장수가 뜬다 ── */
  function underOf(seat) {
    return (seat.sideDecks || {})[UNDER] || [];
  }

  function setUnder(seat, codes) {
    seat.sideDecks = Object.assign({}, seat.sideDecks, { [UNDER]: codes });
  }

  function takeUnder(seat, code) {
    const codes = underOf(seat).slice();
    codes.splice(codes.indexOf(code), 1);
    setUnder(seat, codes);
  }

  function effectTuckUnder(table, seat, item, effect) {
    const pile = effect.from === '손' ? 'hand' : 'discard';
    const busy = pile === 'hand' && table.test && table.test.seat === seat.id ? table.test.committed.map((at) => seat.hand[at]) : [];
    const fits = (code) =>
      (!effect.type || (MKH.data.card(code) || {}).type_code === effect.type) && (!effect.notWeak || !isWeakness(code)) && !busy.includes(code);
    const rest = effect.left > 1 ? [Object.assign({}, effect, { left: effect.left - 1 })] : [];
    const options = Array.from(new Set(seat[pile].filter(fits))).map((code) => ({
      text: '「' + nameOf(code) + '」',
      tile: { card: code, owner: seat.id },
      effects: [{ op: 'underPut', code, pile }].concat(rest),
    }));
    askOne(table, seat, item, options.length && effect.left > 1 ? options.concat(STOP_OPTION) : options, '밑에 놓을 카드가 없어요.');
  }

  function effectUnderPut(table, seat, item, effect) {
    const at = seat[effect.pile].lastIndexOf(effect.code);
    if (at >= 0) {
      seat[effect.pile].splice(at, 1);
      setUnder(seat, underOf(seat).concat(effect.code));
      log(table, seat.name + ': 카드 1장을 조사자 카드 밑에 놓았어요.');
    }
  }

  const UNDER_TO = {
    뽑기: (table, seat, code) => drawThisFor(table, seat, code),
    손으로: (table, seat, code) => seat.hand.push(code),
    버리기: (table, seat, code) => discardPileOf(table, seat, code).push(code),
    '게임에서 빼기': (table, seat, code) => (seat.removed = (seat.removed || []).concat(code)),
    '판정에 올리기': (table, seat, code) => {
      if (table.test) {
        assistWith(table, seat, code, false);
        commitNowEffects(table, seat, code);
      } else {
        seat.hand.push(code);
      }
    },
  };

  function effectUnderPick(table, seat, item, effect) {
    const rest = effect.left > 1 ? [Object.assign({}, effect, { left: effect.left - 1 })] : [];
    const options = Array.from(new Set(underOf(seat))).map((code) => ({
      text: '「' + nameOf(code) + '」',
      tile: { card: code, owner: seat.id },
      effects: [{ op: 'underGo', code, to: effect.to }].concat(rest),
    }));
    askOne(table, seat, item, options.length && effect.left > 1 ? options.concat(STOP_OPTION) : options, '밑에 카드가 없어요.');
  }

  function effectUnderGo(table, seat, item, effect) {
    if (underOf(seat).includes(effect.code)) {
      takeUnder(seat, effect.code);
      UNDER_TO[effect.to](table, seat, effect.code);
      log(table, seat.name + ': 밑의 「' + nameOf(effect.code) + '」 — ' + effect.to + '.');
    }
  }

  function effectUnderRandom(table, seat, item, effect) {
    const codes = underOf(seat);
    if (codes.length) {
      effectUnderGo(table, seat, item, { code: codes[Math.floor(Math.random() * codes.length)], to: effect.to });
    }
  }

  function effectUnderClear(table, seat, item) {
    underOf(seat).forEach((code) => effectUnderGo(table, seat, item, { code, to: '버리기' }));
  }

  function effectSelfUnder(table, seat, item) {
    const code = pullAny(table, seat, item);
    if (code) {
      setUnder(seat, underOf(seat).concat(code));
      autoLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 조사자 카드 밑에 놓았어요.');
    }
  }

  /* 완전기억능력 · 그림 속 세계: 똑같은 사건을 손에 들려 준다 — 내면 게임에서 빠진다. 밑 카드에서 베낀 것은 원래 카드가 밑에 남는다. */
  function effectCopyPlay(table, seat, item, effect) {
    const fits = (code) =>
      (MKH.data.card(code) || {}).type_code === 'event' && !isWeakness(code) && code !== item.code && traitsFit(code, effect.traits);
    const pool =
      effect.from === UNDER
        ? Array.from(new Set(underOf(seat).filter(fits))).map((code) => ({ code, owner: null }))
        : cardsIn(table, seat, effect.from, fits);
    const options = pool.map(({ code, owner }) => ({
      text: '「' + nameOf(code) + '」',
      tile: { card: code, owner: (owner || seat).id },
      effects: [{ op: 'copyTake', code, owner: owner ? owner.id : '' }],
    }));
    askOne(table, seat, item, options, '베낄 이벤트가 없어요.');
  }

  function effectCopyTake(table, seat, item, effect) {
    const owner = table.seats[effect.owner];
    if (owner && owner.discard.includes(effect.code)) {
      owner.discard.splice(owner.discard.lastIndexOf(effect.code), 1);
    }
    seat.hand.push(effect.code);
    seat.nextCuts = (seat.nextCuts || []).concat({ by: 0, type: '', traits: [], from: item.code, free: true, code: effect.code });
    seat.afterPlay = (seat.afterPlay || []).concat({ code: effect.code, to: '게임에서 빼기' });
    log(
      table,
      '알림 — ' +
        seat.name +
        ': 「' +
        nameOf(effect.code) +
        '」을(를) 손에 들었어요. 손에서 눌러 바로 내 주세요(비용은 내고 행동 없이 · 끝나면 게임에서 빠져요).',
    );
  }

  function effectReplayEvent(table, seat, item) {
    const code = seat.lastEvent;
    if (!code || !seat.discard.includes(code)) {
      tell(table, item, '버린 더미에 방금 낸 이벤트가 없어요.');
      return;
    }
    seat.discard.splice(seat.discard.lastIndexOf(code), 1);
    seat.hand.push(code);
    seat.nextCuts = (seat.nextCuts || []).concat({ by: 0, type: '', traits: [], from: item.code, free: true, code });
    log(table, '알림 — ' + seat.name + ': 「' + nameOf(code) + '」을(를) 다시 손에 들었어요. 손에서 눌러 바로 내 주세요(비용은 내고 행동 없이).');
  }

  /* 의례용 단검: 방금 낸 주문 사건을 버리는 대신 덱에 섞는다. */
  function effectEventIntoDeck(table, seat, item, effect) {
    const code = seat.lastEvent;
    if (!code || !seat.discard.includes(code) || !traitsFit(code, effect.traits)) {
      tell(table, item, '버린 더미에 방금 낸 그 특성의 이벤트가 없어요.');
      return;
    }
    if (mixBarred(table, seat, [code])) {
      return;
    }
    seat.discard.splice(seat.discard.lastIndexOf(code), 1);
    seat.deck = shuffle(seat.deck.concat(code));
    autoLog(table, '「' + nameOf(item.code) + '」 — ' + seat.name + ': 「' + nameOf(code) + '」을(를) 덱에 섞었어요.');
  }

  /* ── 공격 · 조우 카드 무르기 ── */
  function effectCancelAttackPart(table, seat, item, effect) {
    const attack = table.lastAttack;
    const target = attack && !attack.cancelled && table.seats[attack.seat];
    const count = target ? (effect.max ? Math.min(effect.max, attack[effect.take]) : attack[effect.take]) : 0;
    if (!count) {
      tell(table, item, '방금 받은 공격의 ' + TAKE_WORDS[effect.take] + '이(가) 없어요. − 로 고쳐 주세요.');
      return;
    }
    target[effect.take] = Math.max(0, target[effect.take] - count);
    attack.saved = Object.assign({}, attack.saved, { [effect.take]: count });
    attack[effect.take] -= count;
    autoLog(
      table,
      '「' + nameOf(item.code) + '」 — ' + target.name + '이(가) 받은 공격의 ' + TAKE_WORDS[effect.take] + ' ' + count + '을(를) 취소했어요.',
    );
  }

  function effectHurtPickedBy(table, seat, item, effect) {
    const enemy = targetEnemy(table);
    const count = (countOf(table, seat, item, effect.count) || 0) + effect.more;
    if (enemy && count) {
      hurtEnemy(table, seat, enemy, count);
    }
  }

  function effectWithOtherEnemy(table, seat, item, effect) {
    const busy = [(table.lastAttack || {}).enemy, table.test ? table.test.target : (table.lastTest || {}).target];
    const pool = enemiesWithin(table, seat, effect.reach).filter((enemy) => !busy.includes(enemy.uid));
    askOne(table, seat, item, enemyOptions(pool, effect.effects), '고를 다른 적이 없어요.');
  }

  const RECALL_TO = {
    버리기: (table, code) => table.enc.discard.push(code),
    '덱에 섞기': (table, code) => {
      if (mixBarred(table, null, [code])) {
        table.enc.discard.push(code);
      } else {
        table.enc.deck = shuffle(table.enc.deck.concat(code));
      }
    },
    '덱 위로': (table, code) => table.enc.deck.unshift(code),
    '게임에서 빼기': () => {},
  };

  /* 방금 뽑은 조우 카드(table.lastDrawn — 05_actions drawEncounter)를 어디에 있든 거둔다. 폭로 · 출현으로 이미 생긴 일은 되돌리기로. */
  function effectRecallDrawn(table, seat, item, effect) {
    const last = table.lastDrawn;
    const drawer = last && table.seats[last.seat];
    if (!drawer) {
      tell(table, item, '무를 조우 카드를 찾지 못했어요. 카드대로 손으로 해 주세요.');
      return;
    }
    const { code } = last;
    delete table.lastDrawn;
    const enemy = table.enemies.find((one) => one.uid === last.uid);
    const threat = drawer.threat.find((one) => one.code === code);
    const place = table.places.find((one) => (one.attach || []).some((entry) => (entry.code || entry) === code));
    const inDiscard = table.enc.discard.lastIndexOf(code);
    table.enc.shown = shownList(table).filter((entry) => entry.code !== code);
    if (enemy) {
      table.enemies = table.enemies.filter((one) => one !== enemy);
    } else if (threat) {
      removeFromZones(drawer, threat);
    } else if (place) {
      place.attach = place.attach.filter((entry) => (entry.code || entry) !== code);
    } else if (inDiscard >= 0) {
      table.enc.discard.splice(inDiscard, 1);
    }
    if (table.test && table.test.source === code) {
      returnTokens(table);
      delete table.test;
    }
    const host = zoneItem(seat, 'play', item.uid);
    if (effect.to === '이 카드에 붙이기' && host) {
      host.attached = (host.attached || []).concat({ code, owner: '' });
    } else {
      (RECALL_TO[effect.to] || RECALL_TO.버리기)(table, code);
    }
    autoLog(
      table,
      '「' + nameOf(item.code) + '」 — 「' + nameOf(code) + '」을(를) 물렀어요(' + effect.to + '). 이미 받은 피해 · 공포는 되돌리기 · − + 로.',
    );
  }

  /* ── 판정 ── */
  function effectDoubleDifficulty(table) {
    if (table.test) {
      table.test.difficulty *= 2;
      log(table, '이 판정의 난이도가 두 배가 돼 ' + table.test.difficulty + '이(가) 됐어요.');
    }
  }

  function effectOutcomeAgain(table) {
    const outcome = table.test && SUCCESS_OUTCOME[table.test.kind];
    if (outcome) {
      applyOutcome(table, outcome);
    }
    if (table.test) {
      laterEffects(table, table.test.successDo);
    }
  }

  function parleyMods(seat) {
    return seatCodes(seat).reduce(
      (sum, code) => ({ hard: sum.hard + MKH.auto.parleyMod(code, '난이도'), mod: sum.mod + MKH.auto.parleyMod(code, '보정') }),
      { hard: 0, mod: (seat.turnKinds || {}).parley || 0 },
    );
  }

  /* 교섭으로 연 판정이면 표시하고, 교섭 때만 붙는 카드(멋들어진 의상 · 순찰 …)를 넣는다. */
  function markParley(table, foe) {
    const { test } = table;
    if (!test || test.parley) {
      return;
    }
    test.parley = true;
    const mods = parleyMods(table.seats[test.seat]);
    mods.hard += foe ? markBonus(foe, 'parley') : 0;
    test.difficulty = Math.max(0, test.difficulty + mods.hard);
    test.mod += mods.mod;
    if (mods.hard || mods.mod) {
      autoLog(table, table.seats[test.seat].name + ': 교섭 판정 — 난이도 ' + signedOf(mods.hard) + ' · 보정 ' + signedOf(mods.mod) + '.');
    }
  }

  function signedOf(value) {
    return (value > 0 ? '+' : '') + value;
  }

  function effectCommitFromDiscard(table, seat, item, effect) {
    if (!table.test) {
      tell(table, item, '판정 중일 때만 돼요.');
      return;
    }
    const fits = (code) => {
      const card = MKH.data.card(code) || {};
      const factions = [card.faction_code, card.faction2_code, card.faction3_code];
      return card.type_code === 'skill' && !commitBlocked(table, seat, code) && (!effect.faction || factions.includes(effect.faction));
    };
    const owners = effect.others ? seatList(table).filter((other) => other.id !== seat.id) : [seat];
    const options = owners.flatMap((owner) =>
      Array.from(new Set(owner.discard))
        .filter((code) => (effect.self ? code === item.code && !commitBlocked(table, seat, code) : fits(code)))
        .map((code) => ({
          text: '「' + nameOf(code) + '」',
          tile: { card: code, owner: owner.id },
          effects: [{ op: 'commitDiscarded', code, owner: owner.id, to: effect.to }],
        })),
    );
    askOne(table, seat, item, options, '버린 더미에 올릴 능력이 없어요.');
  }

  function effectCommitDiscarded(table, seat, item, effect) {
    const owner = table.seats[effect.owner];
    owner.discard.splice(owner.discard.lastIndexOf(effect.code), 1);
    assistWith(table, owner, effect.code, false);
    table.test.keep = (table.test.keep || []).concat({ seat: owner.id, code: effect.code, to: effect.to === '끝나면 손으로' ? '' : effect.to });
    commitNowEffects(table, seat, effect.code);
  }

  /* ── 단계 ── */
  function effectSkipPhase(table) {
    table.phaseSkipped = true;
    if (table.phase === 0) {
      log(table, '알림 — 신화 단계에 이미 놓은 파멸은 주요사건 칸의 − 로 거둬 주세요.');
    }
    nextPhase(table);
    delete table.phaseSkipped;
  }

  /* 「조사 단계 다시」(궁극적 희생)는 아직 조사 단계일 때 내도 그 단계를 처음부터. */
  function effectRepeatPhase(table, seat, item, effect) {
    const before = effect.phase === '조사' ? INVESTIGATION_PHASE : (table.phase + PHASES.length - 1) % PHASES.length;
    table.phase = before;
    if (before === PHASES.length - 1) {
      table.round -= 1;
    }
    if (before === 0) {
      mythosDoom(table);
    }
    if (before === INVESTIGATION_PHASE) {
      standingSeats(table).forEach((seat) => Object.assign(seat, { actions: turnActions(seat), done: false }));
    }
    log(table, PHASES[before] + ' 단계를 한 번 더 해요.');
  }

  /* ── 판의 카드 ── */
  /* 12-22: 장소에 놓인 카드(위니프리드 · 콘스탄스의 단서 떨어짐)도. */
  function effectFlipSelf(table, seat, item) {
    if (isKeyCard(item.code)) {
      turnKey(table, seat, item);
      return;
    }
    if (storyFace(item.code)) {
      effectBackStory(table, seat, item);
      return;
    }
    const zone = zoneItem(seat, 'play', item.uid) ? 'play' : 'threat';
    if (pinnedNow(table, zoneItem(seat, zone, item.uid))) {
      return;
    }
    if (zoneItem(seat, zone, item.uid) && otherFace(item.code)) {
      flipZoneItem(table, seat, zone, item.uid);
      return;
    }
    const attached = ((placeOf(table, item.place) || {}).attach || []).findIndex((one) => (one.code || one) === item.code);
    if (attached >= 0 && otherFace(item.code)) {
      flipPlaceAttached(table, item.place, attached);
    } else {
      tell(table, item, '카드 창의 「뒤집기」로 뒤집어 주세요.');
    }
  }

  /* 행크 샘슨: 쓰러지는 대신 결속된 면으로 — 양면 중 어느 쪽인지 고른다. */
  function effectSwapSelf(table, seat, item, effect) {
    const options = effect.codes.map((code) => ({
      text: '「' + nameOf(code) + '」 — 체력 ' + (MKH.data.card(code) || {}).health + ' · 정신력 ' + (MKH.data.card(code) || {}).sanity,
      tile: { card: code },
      effects: [{ op: 'swapSelfTo', code }],
    }));
    askOne(table, seat, item, options, '바꿀 조사자 카드가 없어요.');
  }

  /* 쓰러지는 대신 바뀌는 조사자는 그 단추를 누를 때까지 쓰러뜨리지 않고 「위태」로 둔다(08_test holdOrDefeat). */
  function swapsWhenDown(seat) {
    return MKH.auto.buttons(seat.code).some((button) => button.effects.some((effect) => effect.op === 'swapSelf'));
  }

  function effectBondedIn(table, seat, item, effect) {
    const code = effect.codes.find((one) => table.aside.includes(one));
    if (!code) {
      tell(table, item, '따로 둔 결속 카드가 없어요.');
      return;
    }
    table.aside.splice(table.aside.indexOf(code), 1);
    const made = playItem(table, code);
    if (effect.count) {
      made.tokens = countOf(table, seat, item, effect.count) || 0;
    }
    (isWeakness(code) && (MKH.data.card(code) || {}).type_code !== 'asset' ? seat.threat : seat.play).push(made);
    autoLog(table, seat.name + ': 결속 카드 「' + nameOf(code) + '」을(를) 들였어요.');
  }

  function treacheriesIn(table, seat, effect) {
    const fits = (code) => (MKH.data.card(code) || {}).type_code === 'treachery' && !isWeakness(code) && traitsFit(code, effect.traits);
    const here = (at) => !effect.here || (seat.at && at === seat.at);
    const threats = seatList(table)
      .filter((one) => here(one.at))
      .flatMap((one) =>
        one.threat.filter((entry) => fits(entry.code)).map((entry) => ({ code: entry.code, on: 'threat', id: one.id, uid: entry.uid })),
      );
    const places = table.places
      .filter((place) => here(place.uid))
      .flatMap((place) =>
        (place.attach || [])
          .map((entry) => entry.code || entry)
          .filter(fits)
          .map((code) => ({ code, on: 'place', id: place.uid })),
      );
    const enemies = table.enemies
      .filter((enemy) => here(enemy.at) && !isElite(enemy))
      .flatMap((enemy) =>
        (enemy.attached || []).filter((entry) => fits(entry.code)).map((entry) => ({ code: entry.code, on: 'enemy', id: enemy.uid })),
      );
    const side = effect.here
      ? []
      : (table.agendaSide || []).filter((entry) => fits(entry.code)).map((entry) => ({ code: entry.code, on: 'side', id: '' }));
    return threats.concat(places, enemies, side);
  }

  function effectTreacheryPick(table, seat, item, effect) {
    const options = treacheriesIn(table, seat, effect).map((spot) => ({
      text: '「' + nameOf(spot.code) + '」',
      tile: { card: spot.code, owner: seat.id },
      effects: [{ op: 'treacheryDrop', spot }],
    }));
    askOne(table, seat, item, options, '버릴 재앙이 없어요.');
  }

  const DROP_FROM = {
    threat: (table, spot) => {
      const seat = table.seats[spot.id];
      seat.threat = seat.threat.filter((entry) => entry.uid !== spot.uid);
    },
    place: (table, spot) => {
      const place = placeOf(table, spot.id);
      place.attach.splice(
        place.attach.findIndex((entry) => (entry.code || entry) === spot.code),
        1,
      );
    },
    enemy: (table, spot) => {
      const enemy = table.enemies.find((one) => one.uid === spot.id);
      enemy.attached.splice(
        enemy.attached.findIndex((entry) => entry.code === spot.code),
        1,
      );
    },
    side: (table, spot) => (table.agendaSide = table.agendaSide.filter((entry) => entry.code !== spot.code)),
  };

  function effectTreacheryDrop(table, seat, item, { spot }) {
    DROP_FROM[spot.on](table, spot);
    table.enc.discard.push(spot.code);
    autoLog(table, seat.name + ': 「' + nameOf(spot.code) + '」을(를) 판에서 버렸어요.');
  }

  function effectBuryDefeated(table, seat, item) {
    const code = table.lastDefeated;
    const at = table.enc.discard.lastIndexOf(code);
    if (at < 0) {
      tell(table, item, '방금 쓰러뜨린 적이 버린 더미에 없어요.');
      return;
    }
    table.enc.discard.splice(at, 1);
    table.victory.push(code);
    autoLog(table, '「' + nameOf(code) + '」을(를) 승점 더미에 놓았어요.');
  }

  function effectClearThreat(table, seat) {
    seat.threat.slice().forEach((item) => leaveZone(table, seat, 'threat', item.uid, false));
  }

  /* 낸 사건이 버린 더미로 가지 않고 플레이 영역에 남는다. */
  function eventIntoPlay(table, seat, code) {
    const at = seat.discard.lastIndexOf(code);
    if (at >= 0) {
      seat.discard.splice(at, 1);
    }
    const live = playItem(table, code);
    seat.play.push(live);
    return live;
  }

  function effectKeepTreachery(table, seat, item) {
    const code = (table.lastReveal || {}).code;
    const at = code ? table.enc.discard.lastIndexOf(code) : -1;
    const shown = shownList(table).some((entry) => entry.code === code);
    if (at < 0 && !shown) {
      tell(table, item, '방금 처리한 재앙을 찾지 못했어요. 공개한 카드 창에서 붙여 주세요.');
      return;
    }
    const live = zoneItem(seat, 'play', item.uid) || eventIntoPlay(table, seat, item.code);
    if (shown) {
      table.enc.shown = shownList(table).filter((entry) => entry.code !== code);
    } else {
      table.enc.discard.splice(at, 1);
    }
    live.attached = (live.attached || []).concat({ code, owner: '' });
    autoLog(table, '「' + nameOf(code) + '」을(를) 「' + nameOf(item.code) + '」에 붙였어요.');
  }

  /* 케이트 윈스럽: 단서를 단서 없는 과학 · 도구 자산에. */
  function effectClueToAsset(table, seat, item, effect) {
    if (!seat.clues) {
      tell(table, item, '가진 단서가 없어요.');
      return;
    }
    const options = assetsOf(seat, effect)
      .filter((asset) => !asset.clues)
      .map((asset) => ({
        text: '「' + nameOf(asset.code) + '」',
        tile: { card: asset.code, owner: seat.id },
        effects: [{ op: 'onAsset', owner: seat.id, uid: asset.uid, effects: [{ op: 'assetClue', by: 1, mine: true }] }],
      }));
    askOne(table, seat, item, options, '단서를 놓을 자산이 없어요.');
  }

  function clueOnAsset(table, owner, asset, effect) {
    asset.clues = Math.max(0, (asset.clues || 0) + effect.by);
    owner.clues -= effect.mine ? effect.by : 0;
    log(table, owner.name + ': 「' + nameOf(asset.code) + '」 위 단서 ' + asset.clues + '.');
  }

  /* ── 적과 떨어져 있기 ── */
  function effectVortex(table, seat, item) {
    const options = table.places
      .filter((place) => table.enemies.some((enemy) => enemy.at === place.uid && !isElite(enemy)))
      .map((place) => ({ text: '「' + placeWord(place) + '」', tile: { place: place.uid }, effects: [{ op: 'vortexAt', place: place.uid }] }));
    askOne(table, seat, item, options, '정예가 아닌 적이 있는 장소가 없어요.');
  }

  function effectVortexAt(table, seat, item, effect) {
    const gone = table.enemies.filter((enemy) => enemy.at === effect.place && !isElite(enemy));
    table.enemies = table.enemies.filter((enemy) => !gone.includes(enemy));
    table.vortex = (table.vortex || []).concat(gone.map((enemy) => Object.assign(enemy, { engaged: '' })));
    autoLog(table, '적 ' + gone.length + '명을 라운드 끝까지 따로 뒀어요(토큰 · 붙은 카드는 그대로).');
  }

  function vortexReturns(table) {
    if (!(table.vortex || []).length) {
      return;
    }
    table.enemies.push(...table.vortex.map((enemy) => Object.assign(enemy, { exhausted: true })));
    autoLog(table, '따로 둔 적 ' + table.vortex.length + '명이 소진된 채 제 장소로 돌아왔어요.');
    delete table.vortex;
  }

  /* 라운드 끝까지 교전하지 못하는 조사자(그림자 속으로) · 그 장소의 정예 아닌 적(세크메트의 두건). */
  function hiddenFrom(table, enemy, seat) {
    const calm = (table.calm || []).some((one) => one.uid === enemy.uid && one.seat === seat.id);
    return Boolean(seat.hiddenRound) || calm || marksOf(enemy, CALM_MARK + seat.id);
  }

  function effectCalmHere(table, seat) {
    const calm = table.enemies.filter((enemy) => enemy.at === seat.at && !isElite(enemy));
    calm.filter((enemy) => enemy.engaged === seat.id).forEach((enemy) => (enemy.engaged = ''));
    table.calm = (table.calm || []).concat(calm.map((enemy) => ({ uid: enemy.uid, seat: seat.id })));
    autoLog(
      table,
      seat.name + ': 이 장소의 적 ' + calm.length + '명은 라운드 끝까지 ' + seat.name + '과(와) 교전하지 못해요(나도 그 적에게 피해를 못 줘요).',
    );
  }

  function roundCalmEnds(table) {
    vortexReturns(table);
    delete table.calm;
    endNextHurt(table);
    seatList(table).forEach((seat) => delete seat.hiddenRound);
  }

  /* ── 신화 단계의 조우 카드 ── */
  function effectDealDraws(table, seat, item) {
    const count = Math.min(standingSeats(table).length, table.enc.deck.length);
    const codes = table.enc.deck.splice(0, count);
    table.skipDraw = { round: table.round, code: item.code };
    codes.forEach((code) =>
      askOne(
        table,
        seat,
        item,
        standingSeats(table).map((one) => ({
          text: '「' + nameOf(code) + '」 → ' + one.name,
          tile: { who: one.id },
          effects: [{ op: 'dealTo', code, to: one.id }],
        })),
        '',
      ),
    );
    log(table, '알림 — ' + seat.name + ': 조우 카드 ' + count + '장을 나눠 주세요. 나 말고는 한 사람에 1장까지예요.');
  }

  function effectDealTo(table, seat, item, effect) {
    table.enc.deck.unshift(effect.code);
    drawEncounter(table, table.seats[effect.to], true);
  }

  function effectDrawAllMine(table, seat, item) {
    const count = standingSeats(table).length + 1;
    table.skipDraw = { round: table.round, code: item.code, next: true };
    log(table, seat.name + ': 이번 신화 단계의 조우 카드를 모두 뽑아요(첫 장은 급증 — 모두 ' + count + '장). 취소할 수 없어요.');
    Array.from({ length: count }).forEach(() => drawEncounter(table, seat, true));
  }

  /* ── 역할(롤라 헤이즈) ── */
  const ROLES = { guardian: '수호자', seeker: '탐구자', rogue: '무법자', mystic: '신비주의자', survivor: '생존자', neutral: '중립' };

  function effectRoleAsk(table, seat, item) {
    const options = Object.entries(ROLES)
      .filter(([role]) => role !== seat.role)
      .map(([role, word]) => ({ text: word, effects: [{ op: 'roleSet', role }] }));
    askOne(table, seat, item, options, '');
  }

  function effectRoleSet(table, seat, item, effect) {
    if (roleHeld(table, seat)) {
      return;
    }
    seat.role = effect.role;
    log(table, seat.name + ': 역할을 ' + ROLES[effect.role] + '(으)로 바꿨어요. 중립 카드와 이 역할의 카드만 내고 올릴 수 있어요.');
  }

  function effectRoleCrisis(table, seat) {
    const role = seat.role || 'neutral';
    seat.play
      .filter((item) => (MKH.data.card(item.code) || {}).faction_code === role && !isPermanent(item.code))
      .forEach((item) => leaveZone(table, seat, 'play', item.uid, false));
    const code = seat.deck.shift();
    if (code) {
      seat.discard.push(code);
      log(table, seat.name + ': 덱 맨 위의 「' + nameOf(code) + '」을(를) 버렸어요.');
      const next = (MKH.data.card(code) || {}).faction_code;
      effectRoleSet(table, seat, null, { role: isWeakness(code) || !ROLES[next] ? 'neutral' : next });
    }
  }

  /* ── 매트 · 판정 띠에 더 뜨는 단추: 버린 더미에서 쓰는 카드(뱃심 · 한 줄기 희망)와 덱 맨 위에서 쓰는 카드(종말의 전조) ── */
  function pileButtons(seat) {
    const from = (codes, op) =>
      Array.from(new Set(codes)).flatMap((code) =>
        MKH.auto
          .buttons(code)
          .map((button, index) => ({ code, index, label: button.label, button }))
          .filter(({ button }) => button.effects.some((effect) => effect.op === op)),
      );
    return from(seat.discard, 'fromDiscard').concat(from(seat.deck.slice(0, 1), 'fromDeckTop'));
  }

  /* ── 정산: 끝내기 창이 더하는 경험치 · 외상(교단에 진 “빚” · 난관에 봉착하다 · 이자벨을 찾아서 …) ── */
  function endTally(table, seat) {
    /* 12-22 장소 · 적에 붙은 내 카드와 내 조사자 카드도, 조건이 붙은 줄(「단서가 남아 있으면 외상」 — 은폐)도 센다. */
    const pinned = table.places
      .flatMap((place) => (place.attach || []).map((entry) => Object.assign({}, entry, { place: place.uid })))
      .concat(table.enemies.flatMap((enemy) => (enemy.attached || []).map((entry) => Object.assign({}, entry, { host: enemy.uid }))))
      .filter((entry) => entry.owner === seat.id);
    const spots = { 손: seat.hand.map((code) => ({ code })), 판: [{ code: seat.code }].concat(seat.play, seat.threat, pinned) };
    const tally = { xp: seat.bonusXp || 0, physical: 0, mental: 0 };
    Object.entries(spots).forEach(([where, items]) =>
      items.forEach((item) =>
        MKH.auto
          .atGameEnd(item.code, where)
          .filter((line) => line.key && line.conds.every((cond) => condMet(table, seat, cond, item)))
          .forEach((line) => (tally[line.key] += line.by)),
      ),
    );
    return tally;
  }

  /* ── 정비 ── */
  function upkeepCards(table, seat) {
    if (ruleBarred(table, seat, '정비 뽑기', '정비 단계에 카드를 뽑지 않아요')) {
      return;
    }
    const rules = seatCodes(seat).flatMap((code) => MKH.auto.upkeepRules(code));
    const renew = rules.find((rule) => rule.kind === '새 손');
    if (!renew) {
      const more = rules.filter((rule) => rule.kind === '카드').reduce((sum, rule) => sum + rule.by, 1);
      Array.from({ length: more }).forEach(() => drawCard(table, seat));
      return;
    }
    const gone = seat.hand.filter((code) => !isWeakness(code));
    seat.hand = seat.hand.filter(isWeakness);
    seat.discard.push(...gone);
    log(table, seat.name + ': 손의 약점 아닌 카드 ' + gone.length + '장을 버리고 ' + renew.by + '장까지 뽑아요.');
    let guard = renew.by;
    while (seat.hand.length < renew.by && guard > 0) {
      drawCard(table, seat);
      guard -= 1;
    }
  }

  function upkeepResources(seat) {
    return seatCodes(seat)
      .flatMap((code) => MKH.auto.upkeepRules(code))
      .filter((rule) => rule.kind === '자원')
      .reduce((sum, rule) => sum + rule.by, 1);
  }

  /* 아카치 오니엘레: 충전을 쓰는 자산이 하나 더 얹고 들어온다. */
  function moreUses(seat, item) {
    const kind = MKH.auto.usesLabel(item.code);
    const more = seatCodes(seat)
      .flatMap((code) => MKH.auto.usesBonus(code))
      .filter((rule) => rule.kind === kind);
    item.tokens += item.tokens > 0 ? more.reduce((sum, rule) => sum + rule.by, 0) : 0;
  }

  /* 차례를 시작할 때 · 끝낼 때 조사자 카드와 플레이 영역 카드의 강제. */
  /* 「이번 차례 다음에 받는 피해 +1」(청부업자)은 다음 차례가 시작되거나 라운드가 끝나면 사라진다. */
  function endNextHurt(table) {
    table.enemies.forEach((enemy) => delete enemy.nextHurt);
  }

  function turnForced(table, seat, when) {
    if (when === '차례 시작') {
      endNextHurt(table);
    }
    if (autoOn(table)) {
      [{ code: seat.code }].concat(seat.play.slice(), seat.threat.slice()).forEach((item) => runForced(table, seat, item, when));
    }
  }

  /* ── 뒤 문장이 손으로 남아 있던 카드들(12-22) ── */
  /* 이번 라운드에 뽑은 카드의 종류(한숨 돌리기 · 뭐가 닥치든 준비돼 있어). */
  function noteDrawn(table, seat, code) {
    const type = (MKH.data.card(code) || {}).type_code;
    const drew = seat.drew && seat.drew.round === table.round ? seat.drew.types : [];
    seat.drew = { round: table.round, types: Array.from(new Set(drew.concat(type))) };
  }

  /* 손의 이 카드를 행동 없이 깎은 비용으로 낼 수 있게 — 내는 것은 사람이 손 카드 창에서. */
  function offerPlay(table, seat, code, by) {
    seat.nextCuts = (seat.nextCuts || []).concat({ by, type: '', traits: [], from: code, free: true, code });
    log(table, '알림 — ' + seat.name + ': 손의 「' + nameOf(code) + '」을(를) 바로 낼 수 있어요(행동 없이). 손에서 눌러 주세요.');
  }

  function offerDrawn(table, seat, code) {
    const [rule] = MKH.auto.playDrawn(code);
    if (rule && table.active === seat.id && !seat.done && autoOn(table)) {
      offerPlay(table, seat, code, rule.by);
    }
  }

  function effectPlayTwin(table, seat, item, effect) {
    const twin = seat.hand.find((code) => nameOf(code) === nameOf(item.code));
    if (twin) {
      offerPlay(table, seat, twin, effect.by);
    }
  }

  function effectUnsealOne(table, seat, item) {
    const live = zoneItem(seat, 'play', item.uid);
    if (live && (live.sealed || []).length) {
      releaseToken(table, seat, live, live.sealed.length - 1);
    }
  }

  function effectTokenEach(table, seat, item, effect) {
    const seen = [];
    for (let left = effect.count; left > 0; left -= 1) {
      seen.push(...[nextFrom(table, seen)].filter(Boolean));
    }
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 공개한 토큰: ' + seen.map(tokenName).join(' · ') + '.');
    seen.filter((token) => tokenIn(effect.tokens, token)).forEach(() => runEffects(table, seat, item, effect.effects));
  }

  function effectCoin(table, seat, item, effect) {
    const heads = Math.random() < 0.5;
    autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」 — 동전 ' + (heads ? '앞면' : '뒷면') + '.');
    runEffects(table, seat, item, heads ? effect.heads : effect.tails);
  }

  /* 롤라 산티아고 · 알튼 오코널: X = 지금 장소의 장막값. 단추 조건(NEEDS)이 먼저 모자란지 본다. */
  function shroudHere(table, seat) {
    return testDifficulty(table, 'investigate', seat.at);
  }

  function effectPayShroud(table, seat, item, effect) {
    const count = shroudHere(table, seat);
    if (effect.pay === '자원') {
      seat.resources = Math.max(0, seat.resources - count);
    } else {
      const live = zoneItem(seat, 'play', item.uid) || item;
      live.tokens = Math.max(0, (live.tokens || 0) - count);
    }
    log(table, seat.name + ': 장막값만큼 ' + effect.pay + ' ' + count + '을(를) 냈어요.');
  }

  /* 별들 사이에 쓰여 있나니: 버린 맨 위 카드를 차례가 끝날 때까지 맞는 판정마다 올린다(버린 더미에 있는 동안). */
  function effectStarTop(table, seat) {
    const code = seat.deck.shift();
    if (code && isWeakness(code) && mixBarred(table, seat, [code])) {
      seat.discard.push(code);
    } else if (code && isWeakness(code)) {
      seat.deck = shuffle(seat.deck.concat(code));
      autoLog(table, seat.name + ': 맨 위 카드가 약점 「' + nameOf(code) + '」이라 덱에 섞었어요.');
    } else if (code) {
      seat.discard.push(code);
      seat.starred = code;
      autoLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 버렸어요 — 이번 차례 동안 맞는 판정마다 저절로 올려요.');
    }
  }

  function starCommit(table, seat) {
    const code = seat.starred;
    const at = code ? seat.discard.lastIndexOf(code) : -1;
    if (at >= 0 && table.active === seat.id && autoOn(table) && iconsOf(code, table.test.skill) > 0 && !commitBlocked(table, seat, code)) {
      seat.discard.splice(at, 1);
      assistWith(table, seat, code, false);
      commitNowEffects(table, seat, code);
    }
  }

  /* 성공한 차이만큼 쓰되 이 카드의 토큰(· 장소의 단서)보다 많이는 못 쓴다(현세적인 안락 · 연구 일지). */
  function spendable(table, seat, item) {
    return Math.min(wonBy(table, item), (zoneItem(seat, 'play', item.uid) || item).tokens || 0);
  }

  Object.assign(COUNT_OF, {
    '섞은 카드': (table, seat) => seat.mixed || 0,
    '손 초과': (table, seat) => Math.max(0, handCount(seat) - handLimit(seat, table)),
    '이 카드 토큰': (table, seat, item) => (zoneItem(seat, 'play', item.uid) || item).tokens || 0,
    '쓸 토큰': spendable,
    '버린 더미 맨 위 맞는 아이콘': topDiscardIcons,
    '쓸 토큰과 단서': (table, seat, item) => Math.min(spendable(table, seat, item), (placeOf(table, seat.at) || {}).clues || 0),
    자원: (table, seat) => seat.resources,
    손: (table, seat, item) => seat.hand.length - (item && item.fromHand ? 1 : 0),
    '버린 더미': (table, seat) => seat.discard.length,
    '버린 더미 약점 아님': (table, seat) => seat.discard.filter((code) => !isWeakness(code)).length,
    덱: (table, seat) => seat.deck.length,
    [UNDER]: (table, seat) => underOf(seat).length,
    '공격 피해': (table) => ((table.lastAttack || {}).saved || {}).damage || (table.lastAttack || {}).damage || 0,
    '공격 공포': (table) => ((table.lastAttack || {}).saved || {}).horror || (table.lastAttack || {}).horror || 0,
    '지난 판정 피해': (table) => (table.test ? testAmount(table) : (table.lastTest || {}).amount || 0),
    '실패 차이': (table) => (table.test ? shortfall(table) : (table.lastTest || {}).short || 0),
    인원: (table) => standingSeats(table).length,
    '내 장소 소진된 적': (table, seat) => table.enemies.filter((enemy) => enemy.at === seat.at && enemy.exhausted).length,
    '남은 정신력': (table, seat) => ICON_COUNTS['남은 정신력'](table, seat),
    '단서 있는 자산': (table, seat) => seat.play.filter((asset) => asset.clues).length,
    '고른 적 자원': (table) => (targetEnemy(table) || {}).res || 0,
    '고른 자산 맞는 아이콘': matchingIcons,
    '파멸 있는 내 카드': (table, seat) => seat.play.concat(seat.threat).filter((one) => one.doom).length,
    '이 카드 피해 공포': (table, seat, item) => (item.damage || 0) + (item.horror || 0),
  });

  /* 「자산 특성 Firearm」 · 「자산 상처 있는」 · 「손 특성 Ally」 · 「뽑은 bless」처럼 꼬리말이 붙는 셈(countOf 가 표에 없으면 여기로). */
  const TAILED_COUNTS = [
    [/^주머니와 봉인 (\S+)$/, (table, seat, found) => bagAndSealed(table, found[1])],
    [
      /^(같은 장소 )?자산(?: 특성 (\S+))?( 상처 있는)?$/,
      (table, seat, found) => assetsOf(seat, { traits: found[2] ? found[2].split('|') : [], hurt: found[3] }).length,
    ],
    [/^손 특성 (\S+)$/, (table, seat, found) => seat.hand.filter((code) => traitsFit(code, found[1].split('|'))).length],
  ];

  function tailedCount(table, seat, word, item) {
    const hit = TAILED_COUNTS.map(([pattern, count]) => [word.match(pattern), count]).find(([found]) => found);
    return hit ? hit[1](table, seat, hit[0], item || { code: '' }) : null;
  }

  Object.assign(SEAT_COUNTS, {
    피해: (seat) => seat.damage || 0,
    공포: (seat) => seat.horror || 0,
    [UNDER]: (seat) => underOf(seat).length,
    '고서 자산': (seat) => seat.play.filter((asset) => hasTraitCode(asset.code, 'Tome')).length,
    '붙은 카드': (seat, item) => (item.attached || []).length,
  });

  Object.assign(IF_CHECKS, {
    myTurn: (table, seat) => table.active === seat.id && !seat.done,
    drewKind: (table, seat, cond) => Boolean(seat.drew) && seat.drew.round === table.round && seat.drew.types.includes(cond.type),
    sourceScenario: (table) => (MKH.data.card((table.test || {}).source) || {}).faction_code === 'mythos',
    sourceTrait: (table, seat, cond) => Boolean((table.test || {}).source) && traitsFit(table.test.source, cond.traits),
    strikerTrait: (table, seat, cond) => {
      const striker = table.enemies.find((enemy) => enemy.uid === (table.lastAttack || {}).enemy);
      return Boolean(striker) && hasTraitCode(striker.code, cond.trait);
    },
    myRole: (table, seat, cond) => (seat.role || 'neutral') === cond.role,
    pickedHunter: (table) => Boolean(targetEnemy(table)) && foeKeyword(table, targetEnemy(table), KEYWORD_HUNTER),
    drewTreachery: (table) => (MKH.data.card((table.lastDrawn || {}).code) || {}).type_code === 'treachery',
    inMyPlay: (table, seat, cond) => seat.play.some((item) => cond.codes.includes(item.code)),
  });

  /* 12-22 망령 「더 자동화 해 남은 것도」: 「손으로 해 주세요」로 남아 있던 한 문장들. */
  function printedShroud(place) {
    return (MKH.data.card(place.code) || {}).shroud || 0;
  }

  function effectExileSelf(table, seat, item) {
    const at = seat.discard.lastIndexOf(item.code);
    if (at >= 0) {
      seat.discard.splice(at, 1);
    }
    seat.exiled = (seat.exiled || []).concat(item.code);
    moveLog(table, seat.name + ': 「' + nameOf(item.code) + '」을(를) 추방했어요 — 다음 시나리오 전에 다시 사야 덱에 돌아와요.', item.code, { seat });
  }

  function effectDifficultyFrom(table, seat, item, effect) {
    const test = table.test;
    if (test && table.enemies.some((enemy) => enemy.uid === test.target)) {
      test.difficulty = testDifficulty(table, effect.from === '회피값' ? 'evade' : 'fight', test.target);
      log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 난이도를 적의 ' + effect.from + ' ' + test.difficulty + '(으)로.');
    }
  }

  /* 낡은 사냥용 소총: 걸리면(item.jammed) 풀 때까지 그 전투 능력을 못 쓴다. */
  function effectJamSelf(table, seat, item, effect) {
    const own = zoneItem(seat, 'play', item.uid);
    if (own) {
      own.jammed = effect.on;
      log(table, seat.name + ': 「' + nameOf(item.code) + '」' + (effect.on ? '이(가) 걸렸어요 — 풀기 전에는 못 써요.' : ' — 걸린 것을 풀었어요.'));
    }
  }

  /* 미제 사건: 장막값이 가장 높은 장소가 여럿이면 고르게 한다. */
  function effectClueOnDarkest(table, seat, item, effect) {
    const open = table.places.filter((place) => place.revealed);
    const best = Math.max(...open.map(printedShroud));
    const options = open
      .filter((place) => printedShroud(place) === best)
      .map((place) => ({
        text: '「' + placeWord(place) + '」에 단서 ' + effect.count,
        tile: { place: place.uid },
        effects: [{ op: 'clueOnPlace', uid: place.uid, count: effect.count }],
      }));
    if (options.length === 1) {
      runEffects(table, seat, item, options[0].effects);
    } else {
      askOne(table, seat, item, options, '공개된 장소가 없어요.');
    }
  }

  function clueOnPlace(table, seat, item, effect) {
    const place = placeOf(table, effect.uid);
    if (place) {
      place.clues = Math.max(0, (place.clues || 0) + effect.count);
      log(table, '「' + placeWord(place) + '」의 단서 ' + signedOf(effect.count) + '.');
    }
  }

  /* 아미나 지단의 파멸 · 토미 멀둔의 탄약: 다음에 들어오는 자산에 얹는다(seat.nextEnter — 차례가 끝나면 사라짐). */
  function enterExtras(table, seat, item) {
    if (!seat.nextEnter || (MKH.data.card(item.code) || {}).type_code !== 'asset') {
      return;
    }
    const { field, count } = seat.nextEnter;
    item[field] = (item[field] || 0) + count;
    delete seat.nextEnter;
    log(table, seat.name + ': 들어온 「' + nameOf(item.code) + '」에 ' + (field === 'doom' ? '파멸' : '토큰') + ' ' + count + '을(를) 더 얹었어요.');
  }

  function effectAtTurnEnd(table, seat, item, effect) {
    seat.turnEndDo = (seat.turnEndDo || []).concat({ code: item.code, text: effect.text });
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 차례가 끝날 때 할 일을 적어 두었어요.');
  }

  function turnEndDue(table, seat) {
    const due = seat.turnEndDo || [];
    delete seat.turnEndDo;
    delete seat.nextEnter;
    due.forEach((one) => {
      autoLog(table, seat.name + ': 「' + nameOf(one.code) + '」 — 차례가 끝날 때의 일.');
      runEffects(table, seat, { code: one.code, uid: '' }, MKH.auto.parseSteps(one.text));
    });
  }

  function effectSelfFromHand(table, seat, item) {
    const at = seat.hand.indexOf(item.code);
    if (at >= 0) {
      seat.hand.splice(at, 1);
      discardPileOf(table, seat, item.code).push(item.code);
      moveLog(table, seat.name + ': 손의 「' + nameOf(item.code) + '」을(를) 버렸어요.', item.code, { seat });
    }
  }

  function effectSelfEngage(table, seat, item) {
    const enemy = table.enemies.find((one) => one.uid === item.uid);
    if (enemy) {
      engageNow(table, seat, enemy);
    }
  }

  function tellEncounterTop(table, seat) {
    const [top] = table.enc.deck;
    log(table, top ? '조우 덱 맨 위 카드는 「' + nameOf(top) + '」이에요.' : '조우 덱이 비었어요.');
  }

  Object.assign(NEEDS, {
    needJam: (table, card, effect, seat) => Boolean((zoneItem(seat, 'play', card.uid) || {}).jammed) === effect.on,
    needSeal: (table, card, effect, seat) => ((zoneItem(seat, 'play', card.uid) || {}).sealed || []).length > 0,
    needShroud: (table, card, effect, seat) =>
      (effect.pay === '자원' ? seat.resources : (zoneItem(seat, 'play', card.uid) || {}).tokens || 0) >= shroudHere(table, seat),
    needCopies: (table, card, effect, seat) => copiesOf(seat, card).length >= effect.count,
    needParley: (table) => Boolean(table.test && table.test.parley),
    fromDiscard: (table, card, effect, seat) => seat.discard.includes(card.code),
    fromDeckTop: (table, card, effect, seat) => seat.deck[0] === card.code,
  });

  Object.assign(NEED_WORDS, {
    needJam: '걸린 상태가 안 맞아요 — 걸렸으면 먼저 풀어 주세요',
    needSeal: '봉인한 토큰이 없어요',
    needShroud: '장막값만큼 낼 것이 모자라요',
    needCopies: '같은 카드가 모자라요',
    needParley: '교섭 판정 중일 때만 써요',
    fromDiscard: '이 카드가 버린 더미에 있을 때만 써요',
    fromDeckTop: '이 카드가 덱 맨 위에 있을 때만 써요',
  });

  Object.assign(CARD_EFFECTS, {
    exileSelf: effectExileSelf,
    testStrikes: (table) => table.test && (table.test.strikes = true),
    difficultyFrom: effectDifficultyFrom,
    fixedTokens: (table, seat, item, effect) =>
      table.test && (table.test[effect.field] = effect.tokens.includes('열쇠') ? keysNearby(table, seat) : effect.tokens),
    jamSelf: effectJamSelf,
    clueOnDarkest: effectClueOnDarkest,
    clueOnPlace,
    clueOffHere: (table, seat, item, effect) => clueOnPlace(table, seat, item, { uid: seat.at, count: -effect.count }),
    nextEnter: (table, seat, item, effect) => (seat.nextEnter = { field: effect.field, count: effect.count }),
    mixEncounter: (table) => {
      shuffle(table.enc.deck);
      log(table, '조우 덱을 섞었어요.');
    },
    tellEncounterTop,
    toAttacker: (table, seat, item) => {
      const enemy = lastAttacker(table, item);
      if (enemy && enemy.at !== seat.at) {
        walkSeat(table, seat, enemy.at);
      }
    },
    selfEngage: effectSelfEngage,
    keepEngaged: picked((table, seat, enemy) => (enemy.engaged = seat.id)),
    selfFromHand: effectSelfFromHand,
    atTurnEnd: effectAtTurnEnd,
    purgeDiscard: effectPurgeDiscard,
    assetsAll: effectAssetsAll,
    handToss: effectHandToss,
    eachAsset: effectEachAsset,
    assetHurt: pickedAsset(hurtAsset),
    assetGive: effectAssetGive,
    passAsset: (table, seat, item, effect) => passZoneItem(table, { seat: effect.from, zone: 'play', uid: effect.uid }, 'play', effect.to),
    assetOnto: effectAssetOnto,
    ridersOff: effectRidersOff,
    collectCard: effectCollectCard,
    retireSelf: effectRetireSelf,
    codeFromDiscard: effectCodeFromDiscard,
    cancelAttackPart: effectCancelAttackPart,
    hurtPickedBy: effectHurtPickedBy,
    withOtherEnemy: effectWithOtherEnemy,
    recallDrawn: effectRecallDrawn,
    doubleDifficulty: effectDoubleDifficulty,
    outcomeAgain: effectOutcomeAgain,
    parleyNow: markParley,
    tuckUnder: effectTuckUnder,
    underPut: effectUnderPut,
    underPick: effectUnderPick,
    underGo: effectUnderGo,
    underRandom: effectUnderRandom,
    underClear: effectUnderClear,
    selfUnder: effectSelfUnder,
    copyPlay: effectCopyPlay,
    copyTake: effectCopyTake,
    replayEvent: effectReplayEvent,
    eventIntoDeck: effectEventIntoDeck,
    skipPhase: effectSkipPhase,
    repeatPhase: effectRepeatPhase,
    playTwin: effectPlayTwin,
    unsealOne: effectUnsealOne,
    tokenEach: effectTokenEach,
    coin: effectCoin,
    payShroud: effectPayShroud,
    starTop: effectStarTop,
    flipSelf: effectFlipSelf,
    swapSelf: effectSwapSelf,
    swapSelfTo: (table, seat, item, effect) => {
      swapInvestigator(table, seat, effect.code);
      checkDefeats(table);
    },
    bondedIn: effectBondedIn,
    bondedDeal: effectBondedDeal,
    swapBonded: effectSwapBonded,
    setAsideCopies: effectSetAsideCopies,
    burnCopy: effectBurnCopy,
    attachDiscarded: effectAttachDiscarded,
    attachFromDiscard: effectAttachFromDiscard,
    dropMine: (table, seat, item, effect) =>
      seat.play.filter((asset) => effect.codes.includes(asset.code)).forEach((asset) => leaveZone(table, seat, 'play', asset.uid, false)),
    pickedReady: picked((table, seat, enemy) => (enemy.exhausted = false)),
    pickedOpen: picked((table, seat, enemy, effect) => (enemy.nextHurt = (enemy.nextHurt || 0) + effect.by)),
    pickedRes: picked((table, seat, enemy, effect) => (enemy.res = Math.max(0, (enemy.res || 0) + effect.by))),
    pickedToDeck: picked((table, seat, enemy) => {
      if (mixBarred(table, null, [enemy.code])) {
        return;
      }
      const code = MOVE_FROM.enemy(table, { uid: enemy.uid });
      AWAY_TO['조우 덱에 섞기'](table, code);
      moveLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 조우 덱에 섞었어요.', code);
    }),
    assetFlip: pickedAsset((table, owner, asset) => flipZoneItem(table, owner, 'play', asset.uid)),
    assetCash: pickedAsset((table, owner, asset) => {
      owner.resources += asset.tokens || 0;
      log(table, owner.name + ': 「' + nameOf(asset.code) + '」의 토큰 ' + (asset.tokens || 0) + '개를 자원으로 받았어요.');
      asset.tokens = 0;
    }),
    selfToDeckTop: effectSelfToDeckTop,
    treacheryPick: effectTreacheryPick,
    treacheryDrop: effectTreacheryDrop,
    buryDefeated: effectBuryDefeated,
    clearThreat: effectClearThreat,
    commitFromDiscard: effectCommitFromDiscard,
    commitDiscarded: effectCommitDiscarded,
    fromDeck: effectFromDeck,
    digSkill: effectDigSkill,
    tallyXp: (table, seat, item, effect) => {
      seat.bonusXp = (seat.bonusXp || 0) + effect.by;
      log(table, seat.name + ': 이번 시나리오 경험치 ' + signedOf(effect.by) + ' — 끝내기 창에 더해져요.');
    },
    hideFromFoes: (table, seat) => {
      seat.hiddenRound = true;
      log(table, seat.name + ': 라운드 끝까지 적이 교전하지 못해요(나도 적에게 피해를 못 줘요).');
    },
    calmHere: effectCalmHere,
    vortex: effectVortex,
    vortexAt: effectVortexAt,
    dealDraws: effectDealDraws,
    dealTo: effectDealTo,
    drawAllMine: effectDrawAllMine,
    playTop: effectPlayTop,
    purgeTop: effectPurgeTop,
    roleAsk: effectRoleAsk,
    roleSet: effectRoleSet,
    roleCrisis: effectRoleCrisis,
    keepTreachery: effectKeepTreachery,
    clueToAsset: effectClueToAsset,
    assetClue: pickedAsset(clueOnAsset),
  });

