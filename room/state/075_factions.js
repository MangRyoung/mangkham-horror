  /* ── 조각 075_factions.js — 세력 주요사건 덱(외부 신들의 전쟁) · 전쟁 키워드 · 거점 · 늘 비용 깎기 ── */
  /* 12-19 망령 「계속 해」(대규모 플레이 주요사건 9장 — 외부 신들의 전쟁 86002 ~ 86010): 세력(초록 · 파랑 · 빨강)마다 주요사건 덱이 따로 있다.
     첫 세력 덱이 탁자의 주요사건 칸(table.agenda), 나머지는 table.agenda2 · agenda3 … (같은 꼴 — 칸 · 넘기기 · 되돌리기를 같이 쓴다).
     table.tracks = [{ deck, name, final }](세력 차례). 신화 단계에는 덱마다 파멸 1(결계가 있으면 그만큼 막고 결계를 치운다), 한도는 덱마다 따로 —
     판의 다른 카드 파멸은 어느 덱에도 세지 않는다(시나리오 안내 「While there are three agendas in play, doom on player cards does not contribute」).
     넘기면(싱글 그룹 모드) 한도만큼 치우고 남은 파멸은 같은 세력의 다음 장으로. 세력의 마지막 장을 넘기면 다른 덱 · 주요사건 · 주요목적을 모두 빼고
     따로 둔 그 세력의 마지막 주요사건(final)을 탁자의 주요사건으로 — 남은 파멸을 얹는다. 뒷면의 나머지 글(카드 찾아 빼기 · 적 출현)은 뒷면 창대로 손으로. */
  function stepAgendaTrack(table, step) {
    const tracks = table.tracks || [];
    const deck = tracks.length ? 'agenda' + (tracks.length + 1) : 'agenda';
    table[deck] = { codes: step.codes, at: 0, doom: 0 };
    table.tracks = tracks.concat({ deck, name: step.name, final: step.final });
    table.aside = table.aside.filter((code) => !step.codes.includes(code));
    log(table, '주요사건 — ' + step.name + ' 세력 덱(' + step.codes.length + '장)을 놓았어요.');
  }

  function agendaDecks(table) {
    return (table.tracks || [{ deck: 'agenda' }]).map((track) => track.deck);
  }

  function trackOf(table, deckName) {
    return (table.tracks || []).find((track) => track.deck === deckName) || null;
  }

  function isAgendaDeck(deckName) {
    return /^agenda\d*$/.test(deckName);
  }

  function threadWord(deckName) {
    return isAgendaDeck(deckName) ? '주요사건' : '주요목적';
  }

  /* 주요사건 덱에 파멸 n — 결계(deck.wards)가 있으면 그만큼 막고 막은 만큼 결계를 치운다. 올린 수를 돌려준다. */
  function placeDoom(table, deckName, count) {
    const deck = table[deckName];
    const blocked = Math.min(deck.wards || 0, count);
    deck.wards = (deck.wards || 0) - blocked;
    deck.doom += count - blocked;
    if (blocked) {
      log(table, '「' + nameOf(deck.codes[deck.at]) + '」의 결계가 파멸 ' + blocked + '을(를) 막았어요.');
    }
    return count - blocked;
  }

  function mythosDoom(table) {
    if (table.sharedDoom) {
      twinMythos(table);
      return;
    }
    if (!table.tracks) {
      if (insteadOfDoom(table, 1, false)) {
        return;
      }
      table.agenda.doom += 1;
      log(table, '신화 단계: 주요사건에 파멸 1 을 놓았어요. 조사자마다 조우 카드를 뽑아 주세요.');
      if (!table.holdAgenda) {
        tellDoomFull(table, 'agenda', true);
      }
      return;
    }
    const placed = table.tracks.map((track) => track.name + ' ' + placeDoom(table, track.deck, 1));
    log(table, '신화 단계: 세력 차례대로 주요사건마다 파멸 1(' + placed.join(' · ') + '). 조사자마다 조우 카드를 뽑아 주세요.');
    /* 한 갈래가 마지막 장을 넘기면 갈래가 모두 걷히니, 그 뒤의 갈래는 보지 않는다. */
    table.tracks.slice().forEach((track) => {
      if (table.tracks) {
        tellDoomFull(table, track.deck);
      }
    });
  }

  /* 세력 덱을 넘길 때(advance 가 부른다): 한도만큼 치우고 남은 것은 다음 장으로. 마지막 장이면 마지막 주요사건으로 모은다. true = 여기서 다 했다. */
  function advanceTrack(table, deckName) {
    const track = trackOf(table, deckName);
    if (!track || table.sharedDoom) {
      return false;
    }
    const deck = table[deckName];
    const code = deck.codes[deck.at];
    const excess = Math.max(0, deck.doom - doomLimit(table, code, deckName));
    markFlipShow(table, code, deckName);
    if (deck.at < deck.codes.length - 1) {
      deck.at += 1;
      deck.doom = excess;
      deck.res = 0;
      delete deck.limitBy;
      log(table, track.name + ' 주요사건이 「' + nameOf(deck.codes[deck.at]) + '」(으)로 넘어갔어요(남은 파멸 ' + excess + ' 옮김).');
      enterBack(table, code);
      flipEffects(table, code);
      return true;
    }
    finishTracks(table, track, excess);
    enterBack(table, code);
    flipEffects(table, code);
    return true;
  }

  function finishTracks(table, track, excess) {
    agendaDecks(table)
      .filter((deck) => deck !== 'agenda')
      .forEach((deck) => delete table[deck]);
    delete table.tracks;
    if (!takeAside(table, track.final)) {
      takeFromPiles(table, track.final);
    }
    table.agenda = { codes: [track.final], at: 0, doom: excess };
    table.act = { codes: [], at: 0 };
    if (table.flipShow) {
      table.flipShow.deck = 'agenda';
    }
    log(
      table,
      track.name +
        ' 세력이 마지막 장을 넘겼어요 — 다른 주요사건 · 주요목적을 빼고 「' +
        nameOf(track.final) +
        '」을(를) 주요사건으로 놓았어요(파멸 ' +
        excess +
        '). 뒷면 글의 나머지(카드 찾아 빼기 · 출현)는 뒷면 창대로 해 주세요.',
    );
  }

  /* 주요사건 칸의 결계 − +. */
  function changeWards(table, deckName, by) {
    const deck = table[deckName];
    deck.wards = Math.max(0, (deck.wards || 0) + by);
  }

  /* ── 전쟁(Warring): 적 단계의 사냥꾼 이동 때 준비되고 교전하지 않은 전쟁 적은 다른 세력의 가장 가까운 전쟁 적 쪽으로 한 걸음(세력 차례),
     공격 때 같은 장소의 다른 세력 전쟁 적 가운데 남은 체력이 가장 적은 적을 피해 + 공포 만큼 친다. 쓰러뜨리면 그 세력의 주요사건에 파멸 1.
     같은 거리 · 같은 체력이 여럿이면 대표 조사자가 고르므로 알림만(「확실할 때만」). */
  function enemyFaction(enemy) {
    return MKH.auto.faction(enemy.code);
  }

  /* 지금 주요사건이 「세력 사냥꾼: X」면 그 세력 적은 냉담 · 전쟁을 잃고 사냥꾼을 얻는다(마지막 주요사건 3장). */
  const HUNT_SWAP = { 사냥꾼: true, 냉담: false, 전쟁: false };

  function enemyKeyword(table, code, word) {
    const hunts = MKH.auto.factionHunts(table.agenda.codes[table.agenda.at] || '');
    if (word in HUNT_SWAP && hunts.includes(MKH.auto.faction(code))) {
      return HUNT_SWAP[word];
    }
    return MKH.auto.hasKeyword(code, word) || threadKeyword(table, code, word) || mergedWord(table, code, word);
  }

  function factionOrder(table) {
    return (table.tracks || []).map((track) => track.name);
  }

  function warriors(table) {
    const order = factionOrder(table);
    return table.enemies
      .filter((enemy) => enemy.at && enemyFaction(enemy) && enemyKeyword(table, enemy.code, KEYWORD_WARRING))
      .sort((one, two) => order.indexOf(enemyFaction(one)) - order.indexOf(enemyFaction(two)));
  }

  function warringMoves(table) {
    const all = warriors(table);
    all
      .filter((enemy) => !enemy.exhausted && !table.seats[enemy.engaged])
      .forEach((enemy) => {
        const foes = all.filter((other) => enemyFaction(other) !== enemyFaction(enemy));
        const here = placeOf(table, enemy.at);
        if (!foes.length || !here || foes.some((other) => other.at === enemy.at)) {
          return;
        }
        const steps = stepsToward(
          table,
          here,
          foes.map((other) => other.at),
        );
        if (steps.length === 1) {
          enemy.at = steps[0].uid;
          autoLog(table, '전쟁 「' + nameOf(enemy.code) + '」이(가) 다른 세력 적 쪽으로 「' + nameOf(steps[0].code) + '」에 갔어요.');
        } else if (steps.length > 1) {
          askStep(table, enemy, steps, { word: '전쟁' });
        }
      });
  }

  function healthLeft(table, enemy) {
    return enemyHealth(table, MKH.data.card(enemy.code) || {}, enemy) - enemy.damage;
  }

  /* 규칙 「교전하지 않은 전쟁 적마다」 — 준비 여부는 따지지 않고, 이 공격으로는 소진하지 않는다. */
  function warringAttacks(table) {
    warriors(table)
      .filter((enemy) => !table.seats[enemy.engaged])
      .forEach((enemy) => {
        const foes = warriors(table).filter((other) => other.at === enemy.at && enemyFaction(other) !== enemyFaction(enemy));
        if (!foes.length || !table.enemies.includes(enemy)) {
          return;
        }
        const least = Math.min(...foes.map((other) => healthLeft(table, other)));
        const weakest = foes.filter((other) => healthLeft(table, other) === least);
        if (weakest.length > 1) {
          askOne(
            table,
            standingSeats(table)[0] || seatList(table)[0],
            enemy,
            weakest.map((other) => ({
              text: nameOf(other.code),
              tile: { enemy: other.uid },
              effects: [{ op: 'warHit', from: enemy.uid, uid: other.uid }],
            })),
            '칠 적이 없어요.',
          );
          return;
        }
        warStrike(table, enemy, weakest[0]);
      });
  }

  function warStrike(table, enemy, target) {
    runForced(table, null, { code: enemy.code, uid: enemy.uid }, '공격할 때');
    const strike = enemyStrike(table, enemy);
    const hit = strike.damage + strike.horror;
    target.damage += hit;
    autoLog(table, '전쟁 「' + nameOf(enemy.code) + '」이(가) 「' + nameOf(target.code) + '」에게 ' + hit + ' 피해를 줬어요.');
    const before = table.enemies.length;
    defeatIfDead(table, target);
    const track = (table.tracks || []).find((item) => item.name === enemyFaction(enemy));
    if (table.enemies.length < before && track) {
      placeDoom(table, track.deck, 1);
      autoLog(table, '「' + nameOf(target.code) + '」을(를) 쓰러뜨려 ' + track.name + ' 주요사건에 파멸 1.');
      tellDoomFull(table, track.deck);
    }
  }

  /* ── 거점(프로페시아 프로파나 08045): 들어올 때 고른 공개된 장소(item.locus). 고르기는 판 위 띠(table.locusAsk → room/table.js openLocusAsk). ── */
  function effectPickLocus(table, seat, item) {
    const places = table.places.filter((place) => place.revealed);
    if (!item.uid || !places.length) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 거점으로 고를 공개된 장소가 없어요.');
      return;
    }
    table.locusAsk = (table.locusAsk || [])
      .filter((ask) => ask.uid !== item.uid)
      .concat({ seat: seat.id, uid: item.uid, code: item.code, places: places.map((place) => place.uid) });
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 거점으로 삼을 공개된 장소를 판에서 골라 주세요(판 위 띠).');
  }

  function locusAskDone(table, uid, placeUid) {
    const ask = (table.locusAsk || []).find((item) => item.uid === uid);
    table.locusAsk = (table.locusAsk || []).filter((item) => item.uid !== uid);
    if (!table.locusAsk.length) {
      delete table.locusAsk;
    }
    const seat = ask && table.seats[ask.seat];
    const item = seat && seat.play.find((card) => card.uid === uid);
    const place = placeOf(table, placeUid);
    if (item && place) {
      item.locus = place.uid;
      log(table, seat.name + ': 「' + nameOf(item.code) + '」의 거점은 「' + placeWord(place) + '」이에요.');
    }
  }

  function effectMoveLocus(table, seat, item) {
    const place = placeOf(table, item.locus);
    if (!place) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 거점을 아직 고르지 않았어요.');
      return;
    }
    walkSeat(table, seat, place.uid);
  }

  /* 거점 밖에 있을 때 붙는 능력치(seatStat). */
  function locusMod(seat, key) {
    return seat.play
      .filter((item) => item.locus && seat.at && seat.at !== item.locus)
      .flatMap((item) => MKH.auto.locusStats(item.code))
      .filter((line) => line.stat === key)
      .reduce((sum, line) => sum + line.by, 0);
  }

  /* ── 늘 비용 깎기(명민한 거래 수완 · 아컴 동부 · 골동품 상점 · 포부르 마리니): 플레이 영역의 카드, 또는 지금 장소(「여기」)의 줄. ── */
  function standingCut(table, seat, code) {
    const here = placeOf(table, seat.at);
    const live = (owned, atHere) =>
      MKH.auto.standingCuts(owned).filter((cut) => cut.here === atHere && !(cut.once && (seat.firstCuts || {})[owned] === table.round));
    const mine = seatCodes(seat).flatMap((owned) => live(owned, false));
    const place = here ? live(here.code, true) : [];
    return mine
      .concat(place)
      .filter((cut) => cutFits(cut, code))
      .reduce((sum, cut) => sum + cut.by, selfCut(table, seat, code) - ruleCost(table, seat, code) - handTax(seat, code) - xCost(seat, code));
  }

  /* 12-28 「비용 X도 제대로 적용 안 되고 무조건 0으로 들어가요」(우연한 발견): 인쇄 비용 X 가운데 탁자가 셀 수 있는 것 —
     카드 줄 「카드 규칙: 비용 X 버린 더미 같은 카드」. 손에 있을 때 세므로 버린 더미의 같은 이름이 곧 「다른 사본」이다. */
  function xCost(seat, code) {
    return MKH.auto.hasCardRule(code, '비용 X 버린 더미 같은 카드') ? seat.discard.filter((one) => nameOf(one) === nameOf(code)).length : 0;
  }

  /* 의례복: 라운드의 첫 그 카드에만 깎는다 — 쓴 라운드를 적어 둔다(seat.firstCuts). playCard 가 낼 때마다 부른다. */
  function markFirstCuts(table, seat, code) {
    const here = placeOf(table, seat.at);
    seatCodes(seat)
      .concat(here ? here.code : [])
      .filter((owned) => MKH.auto.standingCuts(owned).some((cut) => cut.once && cutFits(cut, code)))
      .forEach((owned) => (seat.firstCuts = Object.assign({}, seat.firstCuts, { [owned]: table.round })));
  }

  /* 검은 오닉스 장식 고리: 손에 있는 동안 손의 다른 카드가 비싸진다(구문 「손에 있는 동안: 비용 +1」 — 내려는 카드 자신의 줄은 빼고). */
  function handTax(seat, code) {
    const others = seat.hand.slice();
    others.splice(Math.max(0, others.indexOf(code)), 1);
    return others.flatMap((held) => MKH.auto.whileHeld(held).filter((line) => line.zone === 'hand')).reduce((sum, line) => sum + (line.cost || 0), 0);
  }

  /* 폭넓은 연구 · 스틱스의 눈: 그 수만큼 제 비용을 깎는다(낼 카드는 아직 손에 있다). */
  const SELF_CUTS = {
    '손의 다른 카드': (table, seat) => seat.hand.length - 1,
    '주머니 저주': (table) => table.bag.filter((token) => token === 'curse').length,
  };

  function selfCut(table, seat, code) {
    return MKH.auto.selfCuts(code).reduce((sum, line) => sum + Math.max(0, SELF_CUTS[line.per](table, seat)), 0);
  }

  /* 그 카드를 남의 플레이 영역에 낼 수 있으면 같은 장소의 다른 조사자들, 아니면 빈 목록. */
  function othersToPlayFor(table, seat, code) {
    const lets = seatCodes(seat).flatMap((owned) => MKH.auto.playsForOther(owned));
    if (!MKH.auto.forOthers(code) && !lets.some((rule) => cutFits(rule, code))) {
      return [];
    }
    return standingSeats(table).filter((other) => other.id !== seat.id && other.at && other.at === seat.at);
  }

  /* 내 카드로 내고(비용 · 행동은 나), 그 자산을 그 조사자의 플레이 영역으로 옮긴다. */
  function playForOther(table, seat, handIndex, pay, otherId) {
    const other = table.seats[otherId];
    const before = seat.play.length;
    playCard(table, seat, handIndex, pay);
    if (!other || seat.play.length <= before) {
      return;
    }
    const [item] = seat.play.splice(before, 1);
    other.play.push(lendItem(item, seat, other));
    log(table, '「' + nameOf(item.code) + '」을(를) ' + other.name + '의 플레이 영역에 냈어요.');
  }

  /* 정신분석: 덱 검색 창에서 고르지 않고 치유하거나(대신) 뽑은 뒤 치유(뒤). */
  function searchHeal(table, seat, count) {
    const healed = Math.min(seat.horror, count);
    seat.horror -= healed;
    log(table, seat.name + ': 공포 ' + healed + '을(를) 치유했어요.');
  }

  /* ── 12-19 망령 「아직 손으로 하는 것 … 작업」: 뒷면의 「처음 넘어간 주요사건이면」 · 세력 파멸 · 플레이어 카드 파멸 ── */
  /* 넘긴 카드가 세력 덱의 몇 번째 장인지 보고, 다른 세력 덱이 아직 그 장을 넘기지 않았으면 처음(넘긴 덱은 이미 다음 장에 있다). */
  function firstToStage(table, code) {
    const decks = agendaDecks(table).filter((deckName) => table[deckName]);
    const own = decks.find((deckName) => table[deckName].codes.includes(code));
    if (!own) {
      return false;
    }
    const stage = table[own].codes.indexOf(code);
    return decks.filter((deckName) => deckName !== own).every((deckName) => table[deckName].at <= stage);
  }
  function factionDoom(table, name, by, code) {
    const track = (table.tracks || []).find((item) => item.name === name);
    if (!track) {
      log(table, '알림 — 「' + nameOf(code) + '」: ' + (name || '세력') + ' 주요사건 덱이 없어요. 파멸 ' + by + '은(는) 손으로 놓아 주세요.');
      return;
    }
    const placed = placeDoom(table, track.deck, by);
    autoLog(table, '「' + nameOf(code) + '」 — ' + track.name + ' 주요사건에 파멸 ' + placed + '.');
    tellDoomFull(table, track.deck);
  }
  function effectFactionDoom(table, seat, item, effect) {
    factionDoom(table, effect.name || MKH.auto.faction(item.code), effect.by, item.code);
  }
  /* 허무주의 별지기 · 낙원의 광신자 · 무리의 사도: 라운드 끝에 다른 세력 적이 판에 없으면 제 세력에 파멸. */
  function effectFactionDoomAlone(table, seat, item, effect) {
    const mine = MKH.auto.faction(item.code);
    if (!table.enemies.some((enemy) => enemyFaction(enemy) && enemyFaction(enemy) !== mine)) {
      factionDoom(table, mine, effect.by, item.code);
    }
  }
  /* 잠든 사이에: 판에 적이 가장 많은 세력마다(동률이면 모두) 파멸. */
  function effectFactionDoomMost(table, seat, item, effect) {
    const counts = factionOrder(table).map((name) => [name, table.enemies.filter((enemy) => enemyFaction(enemy) === name).length]);
    const most = Math.max(0, ...counts.map(([, count]) => count));
    counts.filter(([, count]) => most && count === most).forEach(([name]) => factionDoom(table, name, effect.by, item.code));
  }
  /* 12-24: 비술 입문자의 파멸은 이제 카드 위 파멸(item.doom — 판의 파멸로 센다)이라 그것도 같이 센다. */
  function playerDoom(table) {
    return seatList(table)
      .flatMap((seat) => seat.play)
      .reduce((sum, item) => sum + (item.doom || 0) + (MKH.auto.usesLabel(item.code) === '파멸' ? item.tokens || 0 : 0), 0);
  }
  /* 고친 뒤 플레이어 카드의 파멸이 늘었고 지금 주요목적이 「강제 플레이어 카드 파멸: 주요사건에도」면, 늘어난 만큼 판 위 띠로 묻는다(table.doomAsk). */
  function playerDoomPlaced(before, after) {
    const act = after.act.codes[after.act.at];
    if (!before || !after.tracks || !autoOn(after) || !MKH.auto.doomEcho(act)) {
      return;
    }
    const grew = playerDoom(after) - playerDoom(before);
    if (grew > 0) {
      after.doomAsk = (after.doomAsk || 0) + grew;
      log(after, '「' + nameOf(act) + '」 — 플레이어 카드에 파멸 ' + grew + '이(가) 놓여 주요사건에도 놓아요. 판 위 띠에서 덱을 골라 주세요.');
    }
  }
  function doomAskPut(table, deckName) {
    if (!table.doomAsk || !trackOf(table, deckName)) {
      return;
    }
    if (table.sharedDoom) {
      twinDoomPut(table, deckName);
      return;
    }
    table.doomAsk -= 1;
    if (!table.doomAsk) {
      delete table.doomAsk;
    }
    const placed = placeDoom(table, deckName, 1);
    log(table, trackOf(table, deckName).name + ' 주요사건에 파멸 ' + placed + '(플레이어 카드의 파멸).');
    tellDoomFull(table, deckName);
  }
  /* 의식터 「조우 카드를 뽑고: 그 세력 주요사건에 결계 1」. */
  function effectWardAdd(table, seat, item, effect) {
    const track = (table.tracks || []).find((one) => one.name === effect.name);
    if (!track) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: ' + effect.name + ' 주요사건 덱이 없어요.');
      return;
    }
    changeWards(table, track.deck, effect.by);
    log(table, '「' + nameOf(item.code) + '」 — ' + track.name + ' 주요사건에 결계 ' + effect.by + '(결계 ' + table[track.deck].wards + ').');
  }
