  /* ── 조각 0798_manual_hands.js — 손 조작 빈 곳(붙은 카드 · 공개한 카드 옮기기 · 덱 몇 장 사이에 섞기 · 뒷면 카드 · 은폐 카드 · 열쇠 · 자리 바꾸기 · 토큰 놓기) ── */
  /* 12-22 21:29 망령 「효과 일부를 직접 처리 자체는 조작으로 다 할 수 있는건지 검토해」: 알림이 시키는 일을 하나씩 손 조작과 맞춰 보고, 길이 없던 것을 채웠다. */

  /* ── 옮기기의 꺼낼 곳 더(07_cards MOVE_FROM) ── */
  function pullFrom(list, index, code) {
    const at = list[index] && (list[index].code || list[index]) === code ? index : -1;
    return at < 0 ? null : list.splice(at, 1)[0];
  }

  function takePlaceAttached(table, src) {
    const place = placeOf(table, src.uid);
    const item = place && pullFrom(place.attach || [], src.index, src.code);
    if (!item) {
      return '';
    }
    freeSeals(table, item);
    return src.code;
  }

  function takeHostAttached(table, src) {
    const host = cardHost(table, src.host);
    const item = host && pullFrom(host.attached || [], src.index, src.code);
    if (!item) {
      return '';
    }
    freeSeals(table, item);
    return src.code;
  }

  function takeThreadAttached(table, src) {
    const found = threadAttached(table, src.uid);
    if (!found) {
      return '';
    }
    const deck = table[found.deckName];
    deck.attached = deck.attached.filter((entry) => entry !== found.item);
    freeSeals(table, found.item);
    return found.item.code;
  }

  /* 공개한 조우 카드(줄에 놓인 채인 것). 적 · 장소는 뽑을 때 이미 판 · 따로 둔 카드로 갔으니 거기서 옮긴다. */
  function pullShown(table, src) {
    const item = shownList(table)[src.index];
    if (!item || item.code !== src.code || !takeShown(table, item)) {
      return '';
    }
    table.enc.shown = shownList(table).filter((other) => other !== item);
    return src.code;
  }

  function takeSideDeck(table, src) {
    const decks = table.seats[src.seat].sideDecks || {};
    return pullFrom(decks[src.name] || [], src.index, src.code) ? src.code : '';
  }

  /* ── 덱의 맨 위 · 맨 밑 n장 사이에 섞어 넣기 ── key = 'enc' · 'seat:<자리>' · 'pile:<더미>'. */
  function deckByKey(table, key) {
    const [kind, ...rest] = key.split(':');
    const id = rest.join(':');
    return kind === 'enc' ? table.enc.deck : kind === 'seat' ? table.seats[id].deck : pileOf(table, id);
  }

  function deckKeyWord(table, key) {
    const [kind, ...rest] = key.split(':');
    const id = rest.join(':');
    return kind === 'enc' ? '조우 덱' : kind === 'seat' ? table.seats[id].name + '의 덱' : '더미 「' + id.replace(/_/g, ' ') + '」';
  }

  function deckKeys(table) {
    return ['enc'].concat(
      seatList(table).map((seat) => 'seat:' + seat.id),
      (table.piles || []).map((pile) => 'pile:' + pile.name),
    );
  }

  function mixIntoDeck(table, code, { key, end, count }) {
    const deck = deckByKey(table, key);
    const from = end === 'top' ? 0 : Math.max(0, deck.length - count);
    const mixed = shuffle(deck.slice(from, from + count).concat(code));
    deck.splice(from, count, ...mixed);
    return deckKeyWord(table, key) + ' 맨 ' + (end === 'top' ? '위 ' : '밑 ') + count + '장 사이(섞음)';
  }

  /* ── 뒷면 카드 ──
     적으로: 플레이어 카드 한 장을 뒷면으로 놓고 「전투 1 · 체력 1 · 회피 1 · 피해 1」인 적으로 친다(차원 복제기 · 되살아난 시체). 인쇄 수치는 안 읽고(foePrinted · enemyStrike) enemy.mods 가 수치다.
     영역 · 장소의 카드: 뒷면이면 글이 없는 것으로 친다(blank). */
  const FACEDOWN = '뒷면';

  function facedownFoe(table, code, spot) {
    const enemy = {
      uid: nextUid(table),
      code,
      damage: 0,
      exhausted: false,
      at: spot.at,
      engaged: spot.engaged || '',
      owner: spot.owner || '',
      facedown: true,
      mods: Object.assign({ fight: 1, health: 1, evade: 1, damage: 1, horror: 0 }, spot.mods),
    };
    table.enemies.push(enemy);
    return enemy;
  }

  /* 내 덱 맨 위 카드를 뒷면 적으로 내 앞에(무슨 카드인지는 기록에 안 적는다). */
  function deckTopAsFoe(table, seat, mods) {
    const code = seat.deck.shift();
    if (!code) {
      log(table, '알림 — ' + seat.name + '의 덱이 비어 뒷면 적으로 놓을 카드가 없어요.');
      return;
    }
    facedownFoe(table, code, { at: seat.at, engaged: seat.id, owner: seat.id, mods });
    log(table, seat.name + ': 덱 맨 위 카드를 뒷면 적으로 내 앞에 놓았어요(교전 중 — 수치는 적 창의 「수치 보정」).');
  }

  function toggleFacedown(table, item) {
    if (item.facedown) {
      delete item.facedown;
      delete item.blank;
    } else {
      item.facedown = true;
      item.blank = FACEDOWN;
    }
    log(table, '「' + nameOf(item.code) + '」을(를) ' + (item.facedown ? '뒷면으로 놓았어요(글이 없는 카드로 쳐요).' : '앞면으로 돌렸어요.'));
  }

  /* 장소에 붙은 카드는 번호만 적힌 것도 있어 고칠 때 { code } 로 바꿔 둔다. */
  function facedownAttached(table, place, index) {
    const entry = place.attach[index];
    place.attach[index] = entry.code ? entry : { code: entry };
    toggleFacedown(table, place.attach[index]);
  }

  /* ── 은폐 카드(장소 창 「은폐 카드 다루기」) ── */
  function pickMini(table, placeUid, seen) {
    const pool = minisAt(table, placeUid).filter((mini) => (seen === undefined ? true : (mini.seen || '') === seen));
    return pool[Math.floor(Math.random() * pool.length)];
  }

  const MINI_WORDS = { '': '안 본 은폐 카드', 적: '본 은폐 카드(적)', 미끼: '본 은폐 카드(미끼)' };

  function miniKinds(table, placeUid) {
    return Object.keys(MINI_WORDS).filter((seen) => pickMini(table, placeUid, seen));
  }

  function spotWord(table, uid) {
    return '「' + nameOf((placeOf(table, uid) || {}).code) + '」';
  }

  function moveMini(table, from, seen, to) {
    const mini = pickMini(table, from, seen);
    if (mini && from !== to) {
      mini.at = to;
      log(table, MINI_WORDS[seen] + ' 1장을 ' + spotWord(table, from) + '에서 ' + spotWord(table, to) + '(으)로 옮겼어요.');
    }
  }

  function swapMinis(table, from, to) {
    const [one, other] = [pickMini(table, from), pickMini(table, to)];
    if (one && other && from !== to) {
      Object.assign(one, { at: to });
      Object.assign(other, { at: from });
      log(table, spotWord(table, from) + ' ↔ ' + spotWord(table, to) + ' 은폐 카드를 1장씩 바꿨어요.');
    }
  }

  /* 적힌 장소들의 은폐 카드를 한데 섞어 놓인 자리 수대로 다시 놓는다(본 것도 다시 모르게). */
  function mixMinis(table, uids) {
    if (table.shade) {
      stepShuffleMinis(table);
      return;
    }
    const minis = (table.minis || []).filter((mini) => uids.includes(mini.at));
    const spots = shuffle(minis.map((mini) => mini.at));
    minis.forEach((mini, index) => {
      mini.at = spots[index];
      delete mini.seen;
    });
    log(table, '은폐 카드 ' + minis.length + '장을 섞어 다시 놓았어요.');
  }

  function addDecoy(table, placeUid) {
    table.minis = (table.minis || []).concat({ id: nextUid(table), uid: '', at: placeUid });
    log(table, spotWord(table, placeUid) + '에 미끼 1장을 놓았어요.');
  }

  /* 미끼 하나 치우기: 본 미끼부터, 없으면 안 본 것 중 미끼. 적 카드는 치우지 않는다(드러내야 한다). */
  function dropDecoy(table, placeUid) {
    const decoys = minisAt(table, placeUid).filter((mini) => !mini.uid);
    const mini = decoys.find((one) => one.seen) || decoys[0];
    table.minis = (table.minis || []).filter((one) => one !== mini);
    log(table, mini ? spotWord(table, placeUid) + '의 미끼 1장을 치웠어요.' : '알림 — ' + spotWord(table, placeUid) + '에는 치울 미끼가 없어요.');
  }

  function canHide(table, enemy) {
    return !enemy.shadow && (concealCount(table, enemy) > 0 || (table.minis || []).length > 0);
  }

  /* 판의 적을 다시 그림자 속으로: 은폐 키워드가 있으면 처음처럼 다시 놓고, 없으면 있던 장소에 그 적의 은폐 카드만. */
  function hideFoe(table, uid, seat) {
    const enemy = table.enemies.find((one) => one.uid === uid);
    const at = enemy && enemy.at;
    if (!enemy || enemy.shadow) {
      return;
    }
    conceal(table, enemy, seat);
    if (!enemy.shadow && at) {
      Object.assign(enemy, { at: '', engaged: '', shadow: true });
      table.minis = (table.minis || []).concat({ id: nextUid(table), uid: enemy.uid, at });
      log(table, '「' + nameOf(enemy.code) + '」을(를) 그림자 속으로 되돌리고 ' + spotWord(table, at) + '에 은폐 카드를 놓았어요.');
    }
  }

  /* ── 판의 무엇이든 가리키는 이름 「seat:… · place:… · enemy:… · thread:act」 ── */
  const SPOT_THINGS = {
    seat: (table, id) => table.seats[id],
    place: (table, id) => placeOf(table, id),
    enemy: (table, id) => table.enemies.find((enemy) => enemy.uid === id),
    thread: (table, id) => table[id],
  };

  /* 봉인하는 자리(영역의 카드 · 붙은 카드 · 올린 카드 — 0794_seals)도 같은 이름으로 찾는다. */
  function thingAt(table, ref) {
    const kind = ref.split(':')[0];
    const find = SPOT_THINGS[kind] || SEAL_SPOTS[kind];
    return (find && find(table, ref.slice(kind.length + 1))) || null;
  }

  function thingWord(table, ref) {
    const [kind, id] = ref.split(':');
    const thing = thingAt(table, ref);
    if (!thing) {
      return '';
    }
    const name = kind === 'seat' ? thing.name : kind === 'thread' ? threadWord(id) : '「' + nameOf(thing.code) + '」';
    return (kind === 'commit' ? '올린 ' : '') + name;
  }

  function thingRefs(table) {
    return seatList(table)
      .map((seat) => 'seat:' + seat.id)
      .concat(
        table.places.map((place) => 'place:' + place.uid),
        table.enemies.map((enemy) => 'enemy:' + enemy.uid),
        threadDecks(table).map((name) => 'thread:' + name),
      );
  }

  /* ── 열쇠: 어디에 있든 어디로든 ── 따로 둔 열쇠는 table.keysAside. */
  const KEYS_ASIDE = 'aside';

  function keysOn(table, ref) {
    return ref === KEYS_ASIDE ? table.keysAside || [] : (thingAt(table, ref) || {}).keys || [];
  }

  function setKeysOn(table, ref, keys) {
    if (ref === KEYS_ASIDE) {
      table.keysAside = keys;
    } else {
      thingAt(table, ref).keys = keys;
    }
  }

  function keyRows(table) {
    return thingRefs(table)
      .concat(KEYS_ASIDE)
      .flatMap((ref) => keysOn(table, ref).map((key, index) => ({ ref, index, key, where: ref === KEYS_ASIDE ? '따로 둠' : thingWord(table, ref) })));
  }

  /* from = { ref, index } 또는 null(새 열쇠), to = 가리키는 이름 · 'aside' · ''(게임에서 빼기). */
  function moveKey(table, from, key, to) {
    if (from) {
      if (keysOn(table, from.ref)[from.index] !== key) {
        return;
      }
      setKeysOn(
        table,
        from.ref,
        keysOn(table, from.ref).filter((_, at) => at !== from.index),
      );
    }
    if (to) {
      setKeysOn(table, to, keysOn(table, to).concat(key));
    }
    const where = !to ? '게임에서 뺐어요.' : to === KEYS_ASIDE ? '따로 뒀어요.' : thingWord(table, to) + '(으)로 옮겼어요.';
    log(table, '열쇠(' + key + ')를 ' + where);
  }

  /* ── 판 위의 혼돈 토큰(봉인) — thing.sealed. 놓기는 sealAt(0794_seals), 자리가 판을 떠나면 주머니로(freeSeals). ── */
  function laidTokens(table) {
    return sealedRefs(table).flatMap((ref) =>
      (thingAt(table, ref).sealed || []).map((token, index) => ({ ref, index, token, where: thingWord(table, ref) })),
    );
  }

  function liftToken(table, ref, index) {
    const thing = thingAt(table, ref);
    const [token] = thing ? (thing.sealed || []).splice(index, 1) : [];
    if (token) {
      table.bag.push(token);
      log(table, thingWord(table, ref) + ' 위의 혼돈 토큰(' + tokenName(token) + ')을 주머니로 돌려놓았어요.');
    }
  }

  /* ── 장소 자리 맞바꾸기 · 섞기 ── 카드의 자리만 바뀌고 조사자 · 적 · 토큰은 제 장소를 따라간다. */
  function swapPlacesByHand(table, left, right) {
    if (left !== right) {
      effectSwapPair(table, null, null, { pair: [left, right] });
    }
  }

  const PLACE_MIXES = {
    all: ['판의 모든 장소', () => true],
    backs: [
      '공개 전 장소를 뒷면이 같은 것끼리',
      (place, table) =>
        sameBacks(table.places.filter((one) => !one.revealed))
          .flat()
          .includes(place),
    ],
    hidden: ['공개 전 장소만', (place) => !place.revealed],
    shown: ['공개한 장소만', (place) => place.revealed],
    empty: ['조사자가 없는 장소만', (place, table) => !seatList(table).some((seat) => seat.at === place.uid)],
  };

  function placeMixKinds(table) {
    return Object.entries(PLACE_MIXES)
      .map(([kind, [label, fits]]) => [kind, label, table.places.filter((place) => fits(place, table)).length])
      .filter(([, , count]) => count > 1);
  }

  function mixPlaces(table, kind) {
    const [label, fits] = PLACE_MIXES[kind];
    const places = table.places.filter((place) => fits(place, table));
    (kind === 'backs' ? sameBacks(places) : [places]).forEach((group) => {
      const cells = shuffle(group.map(({ row, col }) => ({ row, col })));
      group.forEach((place, index) => Object.assign(place, cells[index]));
    });
    log(table, label + ' ' + places.length + '곳의 자리를 무작위로 섞었어요.');
  }

  /* 장소가 판을 떠날 때 그 위에 있던 것: 붙은 카드는 주인 · 조우 버린 더미로, 열쇠는 따로, 놓인 토큰은 주머니로(전에는 말없이 사라졌다). */
  function shedPlace(table, place) {
    const attached = place.attach || [];
    attached.forEach((entry) => {
      freeSeals(table, entry.code ? entry : {});
      attachedPile(table, entry.code ? entry : { code: entry }).push(entry.code || entry);
    });
    place.attach = [];
    if (attached.length) {
      log(table, '「' + placeWord(place) + '」에 붙어 있던 카드 ' + attached.length + '장은 버렸어요.');
    }
    if ((place.keys || []).length) {
      table.keysAside = (table.keysAside || []).concat(place.keys);
      log(table, '「' + placeWord(place) + '」의 열쇠(' + place.keys.join(' · ') + ')는 따로 뒀어요.');
      place.keys = [];
    }
    freeSeals(table, place);
  }

  /* ── 손으로 적는 메모(수치 칸의 「기억해 둔 것」) ── 새 메모는 「메모 n」 으로 놓고 그 자리에서 글을 적는다. */
  function addMemo(table) {
    const memos = table.memos || [];
    let number = 1;
    while (memos.includes('메모 ' + number)) {
      number += 1;
    }
    table.memos = memos.concat('메모 ' + number);
  }

  function renameMemo(table, before, after) {
    const text = after.trim();
    if (text && !(table.memos || []).includes(text)) {
      table.memos = table.memos.map((one) => (one === before ? text : one));
      log(table, '메모 — ' + text);
    }
  }

  /* 판의 뒷면 적은 그 카드의 강제 효과를 하지 않는다. */
  function facedownAt(table, item) {
    const enemy = item.uid && table.enemies.find((one) => one.uid === item.uid);
    return Boolean(enemy && enemy.facedown);
  }
