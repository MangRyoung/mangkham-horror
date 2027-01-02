  /* ── 조각 07997_events.js — 「…한 뒤」를 알아채는 때: 조작 앞뒤의 탁자를 견줘 생긴 일을 찾고 그 줄을 단 카드를 부른다 ── */
  /* 12-22 10:50 망령 「차례대로 전부」(시나리오 · 적 쪽 남은 자동화): 「네가 이동한 뒤 · 피해를 받은 뒤 · 이 장소에서 판정에 실패한 뒤 · 이 적이 피해를 받은 뒤 …」.
     동작마다 끼워 넣지 않고 한 조작이 끝나면(table.js change) 앞뒤를 견준다 — 손으로 고친 값도 같은 길. 견줘서 모르는 것(판정 · 카드 내기 · 쓰러뜨림)만
     그 자리에서 happen 으로 적는다. 한 조작에서 한 카드의 같은 줄은 한 번만 한다(서로 부르며 도는 일을 막는다). */
  const EVENT_ROUNDS = 4;
  /* 「강제 되풀이」 카드가 울린 동안은 더 돈다 — 체력 + 정신력을 다 채우고도 남는 수. */
  const REPEAT_ROUNDS = 60;
  let happened = [];

  function clearHappened() {
    happened = [];
  }

  /* 12-23 22:17 망령 「파멸이 기다리는 곳」 방 기록에서 찾음: 한 조작에서 조우 카드를 두 장 뽑아도(급증 · 모두 뽑기) 「…을 뽑은 뒤」 강제가 첫 장만 보고 끝났다 —
     같은 일이 여러 번 일어나면 하나하나 따로 센다(nth). 카드 뽑기는 「1장 이상 뽑은 뒤」(카드 뽑음 — 모아서 한 번)와 「그 카드를 뽑은 뒤」(카드마다 뽑음)를 가른다. */
  const EACH_TIME = ['조우 카드 뽑음', '카드마다 뽑음', '적 쓰러짐', '붙은 적 쓰러짐', '자산 쓰러짐', '조우 카드로 옮겨짐'];
  let eachTime = 0;

  /* what = 사건 이름(구문 「강제 <사건> 뒤」), detail = { seat, enemy, place, count, codes, margin … }. */
  function happen(what, detail) {
    if (what === '카드 뽑음') {
      drewOne(detail);
      return;
    }
    if (EACH_TIME.includes(what)) {
      eachTime += 1;
      happened.push(Object.assign({ what, nth: 'n' + eachTime }, detail));
      return;
    }
    happened.push(Object.assign({ what }, detail));
  }

  function drewOne(detail) {
    const same = happened.find((event) => event.what === '카드 뽑음' && event.seat === detail.seat);
    if (same) {
      same.codes = same.codes.concat(detail.codes);
      same.count += detail.codes.length;
    } else {
      happened.push(Object.assign({ what: '카드 뽑음', count: detail.codes.length }, detail));
    }
    detail.codes.forEach((code) => happen('카드마다 뽑음', Object.assign({}, detail, { codes: [code] })));
  }

  /* 같은 줄을 다시 할지 가르는 「무엇에 일어난 일인가」 — 그 적 · 그 카드마다 따로. */
  function eventMark(event) {
    /* 01-02 사메디 남작: 한꺼번에 둘이 피해를 받으면 저마다 한 번씩. */
    const hurt = ['피해', '공포', '상처'].includes(event.what) ? event.seat : '';
    return [event.enemy || event.foe || '', event.enemy ? '' : (event.codes || []).join('+'), event.nth || '', hurt].join('/');
  }

  /* 한꺼번에 여럿이어도 한 번만 하는 줄: 「조건 한꺼번에 1회」(심판·XX) · 소진해야 쓰는 카드(「조건 이 카드 준비됨」). */
  function onceTogether(code, when) {
    return MKH.auto
      .forced(code, when)
      .some((effects) => effects.some((effect) => effect.op === 'forcedCond' && ['together', 'selfReady'].includes((effect.cond || {}).kind)));
  }

  const SEAT_GAINS = [
    ['피해', 'damage'],
    ['공포', 'horror'],
    ['단서', 'clues'],
    ['자원', 'resources'],
    ['경보', 'alarm'],
  ];

  function seatEvents(before, after, seat) {
    const was = before.seats[seat.id];
    if (!was) {
      return [];
    }
    const place = seat.at;
    const back = takeSoakBack(seat);
    const made = SEAT_GAINS.filter(([, key]) => (seat[key] || 0) - (back[key] || 0) > (was[key] || 0)).map(([what, key]) => ({
      what,
      seat: seat.id,
      place,
      count: seat[key] - (back[key] || 0) - (was[key] || 0),
    }));
    const hurt = made.filter((event) => ['피해', '공포'].includes(event.what));
    if (hurt.length) {
      made.push({ what: '상처', seat: seat.id, place, count: hurt.reduce((sum, event) => sum + event.count, 0) });
    }
    if (was.at && place && was.at !== place) {
      made.push({ what: '떠남', seat: seat.id, place: was.at, from: was.at, to: place });
      made.push({ what: '이동', seat: seat.id, place, from: was.at, to: place });
    }
    seat.threat
      .filter((item) => !zoneItem(was, 'threat', item.uid))
      .forEach((item) => made.push({ what: '위협 들어옴', seat: seat.id, place, codes: [item.code], skip: item.uid }));
    was.play.concat(was.threat).forEach((item) => {
      if (!zoneItem(seat, 'play', item.uid) && !zoneItem(seat, 'threat', item.uid) && leftBoard(before, after, item)) {
        made.push({ what: '판 떠남', seat: seat.id, place, items: [{ code: item.code, uid: item.uid, gone: true }] });
      }
    });
    if (seat.defeated && !was.defeated) {
      made.push({ what: seat.defeated === 'resign' ? '후퇴' : '쓰러짐', seat: seat.id, place });
    }
    return made;
  }

  /* 다른 조사자의 영역이나 장소로 옮겨 간 카드는 판을 떠난 것이 아니다. 12-23 00:59 망령 「승객이 플레이 영역을 떠날 때 … 자동화 누락」:
     같은 이름의 카드가 판에 또 있으면(승객 여럿) 옮겨 간 것으로 잘못 알았다 — 판에 놓인 장수가 줄었는지로 본다. */
  function leftBoard(before, after, item) {
    const held = seatList(after).some((seat) => zoneItem(seat, 'play', item.uid) || zoneItem(seat, 'threat', item.uid));
    return !held && standingCount(after, item.code) < standingCount(before, item.code);
  }

  /* 적에게 생긴 일. 조사자는 한 사람을 정한다 — 교전한 사람, 아니면 판정한 · 차례인 사람(doer). */
  function enemyEvents(before, enemy, doer) {
    const was = before.enemies.find((one) => one.uid === enemy.uid);
    if (!was) {
      const came = { enemy: enemy.uid, place: enemy.at, seat: enemy.engaged || doer };
      /* 12-23 공식 재정(올가미 덫): 출현한 적도 그 장소에 「들어온」 것이다 — 「움직인 뒤」인 카드는 「조건 움직여 들어옴」으로 가린다. */
      return [Object.assign({ what: '적 나옴' }, came)].concat(
        enemy.at && !enemy.shadow ? Object.assign({ what: '적 들어옴' }, came) : [],
        enemy.shadow ? Object.assign({ what: '적 숨음' }, came) : [],
        enemy.doom ? Object.assign({ what: '적 파멸', count: enemy.doom }, came) : [],
      );
    }
    const base = { enemy: enemy.uid, place: enemy.at, seat: enemy.engaged || doer };
    const made = enemy.shadow && !was.shadow ? [Object.assign({ what: '적 숨음' }, base)] : [];
    if (enemy.damage > was.damage) {
      made.push(Object.assign({ what: '적 피해', count: enemy.damage - was.damage }, base, { seat: doer || enemy.engaged }));
    }
    if ((enemy.doom || 0) > (was.doom || 0)) {
      made.push(Object.assign({ what: '적 파멸', count: enemy.doom - (was.doom || 0) }, base));
    }
    if (enemy.at && was.at && enemy.at !== was.at) {
      made.push(Object.assign({ what: '적 떠남' }, base, { place: was.at, from: was.at }));
      made.push(Object.assign({ what: '적 들어옴', from: was.at }, base));
    }
    if (enemy.exhausted !== was.exhausted) {
      made.push(Object.assign({ what: enemy.exhausted ? '적 소진' : '적 준비' }, base));
    }
    if (enemy.engaged && enemy.engaged !== was.engaged) {
      made.push(Object.assign({ what: '적 교전' }, base));
    }
    if (enemy.code !== was.code) {
      made.push(Object.assign({ what: '적 뒤집힘' }, base));
    }
    if (was.shadow && !enemy.shadow) {
      made.push(Object.assign({ what: '적 드러남' }, base));
    }
    return made;
  }

  /* 준비에서 놓은 적이 파멸을 얹고 들어왔을 때(이스탄불 — 추종자 위의 파멸은 바로 단서 면으로). */
  function doomedAtStart(table) {
    table.enemies
      .filter((enemy) => enemy.doom)
      .forEach((enemy) =>
        fireEvent(table, { what: '적 파멸', enemy: enemy.uid, place: enemy.at, seat: table.order[0], count: enemy.doom }, new Set()),
      );
  }

  function placeEvents(before, place, doer) {
    const was = before.places.find((one) => one.uid === place.uid);
    if (!was) {
      const came = { what: '장소 나옴', seat: doer, place: place.uid };
      return place.revealed ? [came, Object.assign({}, came, { what: '장소 공개' })] : [came];
    }
    const made = [];
    const base = { seat: doer, place: place.uid };
    if (was.clues > 0 && !place.clues) {
      made.push(Object.assign({ what: '장소 단서 없음' }, base));
    }
    if ((place.doom || 0) > (was.doom || 0)) {
      made.push(Object.assign({ what: '장소 파멸', count: place.doom - (was.doom || 0) }, base));
    }
    if (place.revealed && !was.revealed) {
      made.push(Object.assign({ what: '장소 공개' }, base));
    }
    if ((place.flood || 0) !== (was.flood || 0)) {
      made.push(Object.assign({ what: (place.flood || 0) > (was.flood || 0) ? '범람' : '범람 빠짐' }, base));
    }
    if (place.infested && !was.infested) {
      made.push(Object.assign({ what: '장소 감염' }, base));
    }
    const newly = (place.attach || []).map((one) => one.code || one).slice((was.attach || []).length);
    if (newly.length) {
      made.push(Object.assign({ what: '장소 붙음', codes: newly }, base));
    }
    return made;
  }

  /* 판에서 사라진 적 · 장소. 장소는 거기 있던 조사자 id · 적 uid 를 who 에 — 「자리 잃은 모두 여기로」. */
  function goneEvents(before, after, doer) {
    const foes = before.enemies
      .filter((enemy) => !after.enemies.some((one) => one.uid === enemy.uid))
      .map((enemy) => ({ what: '적 사라짐', seat: enemy.engaged || doer, place: enemy.at, foe: enemy.code }));
    const places = before.places
      .filter((place) => !after.places.some((one) => one.uid === place.uid))
      .map((place) => ({
        what: '장소 사라짐',
        seat: doer,
        place: place.uid,
        codes: [place.code],
        who: seatList(before)
          .filter((seat) => seat.at === place.uid)
          .map((seat) => seat.id)
          .concat(before.enemies.filter((enemy) => enemy.at === place.uid).map((enemy) => enemy.uid)),
      }));
    return foes.concat(places);
  }

  /* 장소의 단서가 줄고 조사자의 단서가 는 만큼 = 발견. 그 차례의 장소별 합은 seat.turnClues(조건 「이번 차례 여기 단서 n 이상」). */
  function clueEvents(before, after) {
    const drops = after.places
      .map((place) => ({ place: place.uid, count: ((before.places.find((one) => one.uid === place.uid) || {}).clues || 0) - (place.clues || 0) }))
      .filter((drop) => drop.count > 0);
    return seatList(after).flatMap((seat) => {
      let gain = seat.clues - (before.seats[seat.id] || seat).clues;
      return drops.flatMap((drop) => {
        const count = Math.min(gain, drop.count);
        gain -= Math.max(0, count);
        return count > 0 ? [{ what: '단서 발견', seat: seat.id, place: drop.place, count }] : [];
      });
    });
  }

  function vehicleEvents(before, after, doer) {
    return (after.vehicles || [])
      .filter((vehicle) => {
        const was = (before.vehicles || []).find((one) => one.uid === vehicle.uid);
        return was && was.at !== vehicle.at;
      })
      .map((vehicle) => ({
        what: '탑승물 들어옴',
        seat: vehicle.driver || (vehicle.riders || [])[0] || doer,
        place: vehicle.at,
        codes: [vehicle.code],
      }));
  }

  function threadEvents(before, after, doer) {
    return threadDecks(after).flatMap((name) => {
      const [was, now] = [before[name], after[name]];
      if (was && was.at === now.at && (now.res || 0) < (was.res || 0)) {
        return [{ what: '장 자원 빠짐', seat: doer, count: was.res - (now.res || 0) }];
      }
      if (!was || was.at !== now.at || (now.doom || 0) <= (was.doom || 0)) {
        return [];
      }
      return [{ what: '장 파멸', seat: doer, count: now.doom - (was.doom || 0), code: now.codes[now.at], total: now.doom }];
    });
  }

  function boardEvents(before, after) {
    const doer = (before.test && before.test.seat) || after.active || after.order[0];
    return seatList(after)
      .flatMap((seat) => seatEvents(before, after, seat))
      .concat(
        after.enemies.flatMap((enemy) => enemyEvents(before, enemy, doer)),
        after.places.flatMap((place) => placeEvents(before, place, doer)),
        threadEvents(before, after, doer),
        goneEvents(before, after, doer),
        cardEvents(before, after, doer),
        clueEvents(before, after),
        vehicleEvents(before, after, doer),
        testEvents(after),
        quietEvents(before, after),
      );
  }

  /* 사건 하나가 부르는 카드: [앞말, 카드 자리, 받는 조사자]. 앞말 없음 = 그 조사자의 카드 · 지금 주요사건 · 목적과 그 옆, 「여기」 = 그 장소와 거기 있는 것(12-22: 거기 선 조사자의 카드도 — 호부 · 결박의 단지),
     「이 적」 · 「이 장소」 · 「이 장」 = 그 자신, 「어디든」 = 판의 장소 · 적 모두. */
  function eventListeners(table, event) {
    const seat = table.seats[event.seat] || null;
    const list = [];
    const add = (scope, item) => item && list.push([scope, item, seat]);
    if (event.items) {
      event.items.forEach((item) => add('이 카드 ', item));
      return list;
    }
    if (seat) {
      [{ code: seat.code }].concat(seat.play, seat.threat).forEach((item) => (!event.skip || item.uid !== event.skip) && add('', item));
      seat.hand.forEach((code) => add('손 ', { code }));
    }
    threadDecks(table).forEach((name) => {
      const deck = table[name];
      const code = !deck.done && (deck.codes || [])[deck.at];
      add('', code && { code });
      add('이 ', event.code && event.code === code && { code });
      (deck.attached || []).forEach((item) => add('', { code: item.code, uid: item.uid, side: true, thread: name }));
    });
    (table.agendaSide || []).forEach((item) => add('', { code: item.code, uid: item.uid, side: true }));
    seatList(table).forEach((one) => {
      const scopes = event.place && one.at === event.place ? ['어디든 ', '여기 '] : ['어디든 '];
      one.play.concat(one.threat).forEach((item) => scopes.forEach((scope) => list.push([scope, item, one])));
      wornCards(one).forEach((item) => list.push(['어디든 ', item, one]));
    });
    placeListeners(table, event, add);
    enemyListeners(table, event, add);
    return list;
  }

  /* 자산에 붙은 카드(「부착: 자산」)만 — 카드 밑에 놓인 카드는 듣지 않는다(악덕과 악행 — 12-22). */
  function wornCards(seat) {
    return seat.play.flatMap((item) =>
      (item.attached || [])
        .filter((entry) => MKH.auto.attachTarget(entry.code) === '자산')
        .map((entry) => ({ code: entry.code, uid: '', host: item.uid, owner: entry.owner })),
    );
  }

  function placeListeners(table, event, add) {
    table.places.forEach((place) => {
      const items = [{ code: place.code, place: place.uid }].concat(
        (place.attach || []).map((entry) => ({ code: entry.code || entry, place: place.uid })),
        table.enemies.filter((enemy) => enemy.at === place.uid).map((enemy) => ({ code: enemy.code, uid: enemy.uid })),
      );
      items.forEach((item) => {
        add('어디든 ', item);
        if (place.uid === event.place) {
          add('여기 ', item);
          if (item.code === place.code && !item.uid && !event.enemy) {
            add('이 ', item);
          }
        }
      });
    });
    /* 어느 장소에도 있지 않은 적(크니다트쿠아 · 하스터)도 듣는다. */
    const decoy = event.what === '미끼 드러남';
    table.enemies.filter((enemy) => (enemy.shadow ? decoy : !enemy.at)).forEach((enemy) => add('어디든 ', { code: enemy.code, uid: enemy.uid }));
  }

  function enemyListeners(table, event, add) {
    const enemy = event.enemy && table.enemies.find((one) => one.uid === event.enemy);
    if (enemy) {
      add('이 ', { code: enemy.code, uid: enemy.uid });
      (enemy.attached || []).forEach((entry) => add('이 ', { code: entry.code, uid: '', host: enemy.uid, owner: entry.owner }));
    }
  }

  /* 한 사건을 알리고, 그 줄을 단 카드의 일을 한다. 하는 동안 table.event 는 그 사건, 「고른 적」은 그 사건의 적. */
  /* 12-24 01:40 망령 「두 개 같이 붙어있으면 무한 루프로 죽는 게 맞음」(정신병 + 심기증): 「카드 규칙: 강제 되풀이」 카드는
     같은 조작 안에서도 새로 받을 때마다 다시 울린다. 끝은 그 조사자의 체력 · 정신력 한도(쓰러짐은 조작 끝의 checkDefeats 가). */
  function repeatsForced(item, seat) {
    return Boolean(seat) && MKH.auto.hasCardRule(item.code, '강제 되풀이');
  }

  function repeatSpent(item, seat) {
    return repeatsForced(item, seat) && (seat.damage >= seatStat(seat, 'health') || seat.horror >= seatStat(seat, 'sanity'));
  }

  function fireEvent(table, event, done) {
    const saved = { target: table.target, margin: table.lastMargin };
    eventListeners(table, event).forEach(([scope, item, seat]) => {
      if (hushed(table, item.place) || (event.slain && scope)) {
        return;
      }
      const when = scope + event.what + ' 뒤';
      /* nth: 한 번에 여러 칸을 도는 적은 칸마다 따로(아틀락나차). */
      const line = [when, seat ? seat.id : '', item.code, item.uid || item.key || item.place || item.host || ''].join('/');
      const key = line + '/' + eventMark(event) + (repeatsForced(item, seat) ? '/' + done.size : '');
      if (done.has(line) || done.has(key) || !MKH.auto.forced(item.code, when).length || repeatSpent(item, seat)) {
        return;
      }
      done.add(key);
      if (repeatsForced(item, seat)) {
        done.repeating = true;
      }
      table.event = event;
      table.target = event.enemy || '';
      if (event.margin !== undefined) {
        table.lastMargin = event.margin;
      }
      if (runForced(table, seat, item, when) && onceTogether(item.code, when)) {
        done.add(line);
      }
    });
    delete table.event;
    ['target', 'margin'].forEach((key) => {
      const field = key === 'target' ? 'target' : 'lastMargin';
      if (saved[key] === undefined) {
        delete table[field];
      } else {
        table[field] = saved[key];
      }
    });
  }

  /* 이번 차례에 한 것(「이번 차례에 이동하지 않았으면」) — 차례를 시작할 때 비운다(startTurnNotes). */
  function noteDeeds(table, events) {
    events.forEach((event) => {
      const seat = table.seats[event.seat];
      noteCounts(table, event);
      noteSearched(table, event);
      if (seat && table.active === seat.id && !(seat.did || []).includes(event.what)) {
        seat.did = (seat.did || []).concat(event.what);
      }
      if (seat && table.active === seat.id && event.what === '단서 발견') {
        seat.turnClues = Object.assign({}, seat.turnClues, { [event.place]: ((seat.turnClues || {})[event.place] || 0) + event.count });
      }
    });
  }

  /* 쓰러진 적(판에서 빠진 뒤라 카드 번호 foe 로) · 그 적에 붙어 있던 카드. 받는 조사자는 판정한 · 교전했던 · 차례인 사람. */
  function defeatHappened(table, enemy) {
    const seat = (table.test && table.test.seat) || enemy.engaged || table.active || table.order[0];
    happen('적 쓰러짐', {
      seat,
      place: enemy.at,
      foe: enemy.code,
      count: enemy.doom || 0,
      clues: enemy.clues || 0,
      res: enemy.res || 0,
      gone: enemy.uid,
      hurt: enemy.damage || 0,
    });
    const items = (enemy.attached || []).map((one) => ({ code: one.code, place: enemy.at, owner: one.owner }));
    if (items.length) {
      happen('붙은 적 쓰러짐', { seat, place: enemy.at, foe: enemy.code, items });
    }
  }

  /* 「쓰러지는 대신 …」: 앞의 조건이 맞으면 그 일을 하고 판에 남는다. */
  function defeatInstead(table, enemy) {
    const seat = table.seats[(table.test && table.test.seat) || enemy.engaged || table.active] || seatList(table)[0];
    const item = { code: enemy.code, uid: enemy.uid };
    const fits = (effects) =>
      effects.filter((effect) => effect.op === 'forcedCond').every((effect) => condMet(table, seat, effect.cond, item)) &&
      effects.filter((effect) => effect.op === 'forcedIf').every((effect) => FORCED_IF[effect.when](table, item, seat, effect.arg));
    const line = autoOn(table) && MKH.auto.insteadDefeat(enemy.code).find(fits);
    if (!line) {
      return foeSaved(table, seat, enemy);
    }
    autoLog(table, '「' + nameOf(enemy.code) + '」 — 쓰러지는 대신 카드대로 했어요.');
    runEffects(
      table,
      seat,
      item,
      line.filter((effect) => !['forcedCond', 'forcedIf'].includes(effect.op)),
    );
    return true;
  }

  /* 「이 적은 (나를) 공격하지 못한다」 표시. */
  function foeCalmed(table, enemy, seat) {
    return marksOf(enemy, '공격 안 함') || alwaysRule(table, enemy, '공격 안 함') || Boolean(seat && marksOf(enemy, '공격 안 함:' + seat.id));
  }

  /* 판정으로 받은 피해에는 그 판정을 함께 적는다 — 「공격이 아닌 피해를 받은 뒤」. */
  function noteStruck(events) {
    const won = events.find((event) => event.what === '판정 성공' && event.enemy);
    events
      .filter((event) => won && event.what === '적 피해' && event.enemy === won.enemy)
      .forEach((event) => {
        event.test = won.test;
      });
  }

  const clueFinders = (before, after) => seatList(after).filter((seat) => (seat.clues || 0) > ((before.seats[seat.id] || {}).clues || 0));

  /* 12-23 산속 개울 시험에서 찾음: 「마지막 단서를 발견한 뒤」 강제가 조사로 발견했을 때만 돌았다 — 카드 효과로 발견해도(조사한 것은 08_test 가 이미 했다). */
  function lastCluesFound(table, events, finders) {
    events
      .filter((event) => event.what === '장소 단서 없음' && event.place !== table.lastClueAt && finders.length)
      .forEach((event) => {
        const place = placeOf(table, event.place);
        if (place) {
          runForced(table, finders[0], { code: place.code, place: place.uid }, '마지막 단서');
        }
      });
  }

  function happenings(before, after) {
    if (!before || !before.seats || !before.places) {
      return;
    }
    followHosts(after);
    settleWatch(after);
    const done = new Set();
    let last = before;
    for (let round = 0; round < EVENT_ROUNDS || (done.repeating && round < REPEAT_ROUNDS); round += 1) {
      done.repeating = false;
      const seen = happened.splice(0).concat(boardEvents(last, after));
      const events = seen.concat(slayingBlows(last, seen));
      if (!events.length) {
        break;
      }
      const finders = clueFinders(last, after);
      last = structuredClone(after);
      noteStruck(events);
      noteDeeds(after, events);
      if (autoOn(after)) {
        events.forEach((event) => fireEvent(after, event, done));
        lastCluesFound(after, events, finders);
      }
    }
    delete after.lastClueAt;
    clearHappened();
    followHosts(after);
    sweepPiles(after);
    nextQueuedTest(after);
  }

  /* 판정에 성공 · 실패한 뒤(endTest 끝 — 판정은 이미 닫혔다). 「이 적 판정 성공」은 그 적을 겨눈 전투 · 회피. */
  function testHappened(table, test, result) {
    if (!result.drawn) {
      return;
    }
    const place = (table.seats[test.seat] || {}).at || '';
    const enemy = ['fight', 'evade'].includes(test.kind) ? test.target : '';
    const margin = result.success ? result.total - test.difficulty : test.difficulty - result.total;
    happen(result.success ? '판정 성공' : '판정 실패', {
      seat: test.seat,
      place,
      enemy,
      test: { kind: test.kind, skill: test.skill, target: test.target, source: test.source || '' },
      tokens: ((table.lastTest || {}).tokens || []).slice(),
      codes: (test.endCards || []).slice(),
      margin: Number.isFinite(margin) ? Math.max(0, margin) : 0,
      count: Number.isFinite(margin) ? Math.max(0, margin) : 0,
    });
  }

  /* ── 차례를 기다리는 판정: 판정이 열려 있을 때 또 판정을 여는 일은 줄을 세워, 지금 판정이 끝나면 이어서 연다 ── */
  function queueTest(table, seat, item, effects) {
    table.testQueue = (table.testQueue || []).concat({
      seat: seat.id,
      item: { code: item.code, uid: item.uid || '', place: item.place || '', host: item.host || '' },
      target: table.target || '',
      effects,
    });
  }

  function nextQueuedTest(table) {
    while (!table.test && (table.testQueue || []).length) {
      const [entry, ...rest] = table.testQueue;
      table.testQueue = rest;
      const seat = table.seats[entry.seat];
      if (seat && !seat.defeated) {
        autoLog(table, seat.name + ': ' + (entry.item.code ? '「' + nameOf(entry.item.code) + '」의 ' : '') + '판정 차례예요.');
        table.target = entry.target;
        runEffects(table, seat, entry.item, entry.effects);
        delete table.target;
      }
    }
  }

  function effectEachTest(table, seat, item, effect) {
    const fits = (one) => {
      const place = placeOf(table, one.at);
      const [, kind, word] = /^장소 (특성|카드) (\S+)$/.exec(effect.where) || [];
      const beside = /^적 곁 (\S+)$/.exec(effect.where);
      if (effect.notMe && one === seat) {
        return false;
      }
      if (effect.where === '여기') {
        return Boolean(place) && place === hereOf(table, item);
      }
      if (effect.where === '이어진 곳까지') {
        const here = hereOf(table, item);
        return Boolean(here && place) && (here === place || neighbors(table, here).includes(place));
      }
      if (beside) {
        return nearFoeWord(table, one, beside[1]);
      }
      if (effect.where === '범람 장소') {
        return Boolean(place) && (place.flood || 0) > 0;
      }
      if (effect.where === '내 장소') {
        return Boolean(seat) && one.at === seat.at;
      }
      return !kind || (Boolean(place) && (kind === '특성' ? traitsFit(place.code, word.split('|')) : word.split('|').includes(place.code)));
    };
    standingSeats(table)
      .filter(fits)
      .forEach((one) => queueTest(table, one, item, effect.effects));
    nextQueuedTest(table);
  }

