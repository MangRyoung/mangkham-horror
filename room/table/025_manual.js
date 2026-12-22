  /* ── 조각 025_manual.js — 손으로 더 하는 일의 창: 은폐 카드 · 열쇠 · 토큰 놓기 · 장소 자리 · 덱 사이에 섞기 ── */
  /* 12-22 21:29 망령 「효과 일부를 직접 처리 자체는 조작으로 다 할 수 있는건지 검토해」: 알림이 시키는데 길이 없던 일. 규칙은 room/state/0798_manual_hands.js. */

  /* 판의 무엇이든 고르는 그림 타일(조사자 · 장소 · 적 + 글만 있는 후보). id 는 state 의 「seat:… · place:… · enemy:…」. */
  function thingTargets(extras = []) {
    const kinds = { seat: 'who', place: 'place', enemy: 'enemy' };
    const refs = rules().thingRefs(table());
    const tiles = refs.map((ref) => ref.split(':')).filter(([kind]) => kinds[kind]);
    const threads = refs.filter((ref) => ref.startsWith('thread:')).map((ref) => [ref, rules().threadWord(ref.slice(7)) + ' 위']);
    return tiles
      .map(([kind, id]) => ({ id: kind + ':' + id, [kinds[kind]]: id }))
      .concat(threads.concat(extras).map(([id, plain]) => ({ id, plain })));
  }

  /* ── 장소 창 「손으로 더…」 ── 자주 안 쓰는 것은 이 한 단추에(장소 창의 줄 수를 늘리지 않는다). */
  function placeMoreItems(place) {
    const current = table();
    /* 그림자 속 장소에서는 판 위의 은폐 카드를 눌러 하나씩 다룬다(026_umbra.js openMini). */
    const minis = current.shade ? 0 : rules().minisAt(current, place.uid).length;
    const hiding = (current.minis || []).length || current.enemies.some((enemy) => enemy.shadow);
    return [
      current.places.length > 1 ? ['swap', '다른 장소와 자리 맞바꾸기 (조사자 · 적 · 토큰은 제 장소를 따라가요)'] : null,
      current.places.length > 1 ? ['mix', '장소들의 자리 무작위로 섞기…'] : null,
      ['key', '열쇠 옮기기 · 새로 놓기…'],
      ['token', '혼돈 토큰을 이 장소에 봉인 · 풀기…'],
      minis ? ['miniPeek', '은폐 카드 1장 몰래 보기'] : null,
      minis ? ['miniMove', '은폐 카드 1장을 다른 장소로…'] : null,
      minis ? ['miniSwap', '은폐 카드를 다른 장소의 것과 1장씩 바꾸기…'] : null,
      minis ? ['miniMix', '은폐 카드를 다른 장소의 것과 섞기…'] : null,
      (current.minis || []).length > 1 ? ['miniMixAll', '판의 은폐 카드를 모두 섞어 다시 놓기'] : null,
      hiding ? ['miniAdd', '미끼 1장 놓기'] : null,
      minis ? ['miniDrop', '미끼 1장 치우기'] : null,
    ].filter(Boolean);
  }

  function openPlaceMore() {
    const place = focusPlace(table());
    choose(
      '「' + MKH.data.placeName(place) + '」 — 손으로 더',
      'placeMoreDo',
      placeMoreItems(place),
      '카드 효과대로 손으로 할 때 써요. 한 일은 기록에 남고 되돌리기로 무를 수 있어요.',
    );
  }

  /* 「다른 장소」를 판 위에서 고른다. done(next, 지금 장소, 고른 장소). */
  function pickOther(hint, done, fits = () => true) {
    const uid = ui.focus.uid;
    const others = table().places.filter((place) => place.uid !== uid && fits(place));
    if (!others.length) {
      MKH.app.status('고를 다른 장소가 없어요.');
      return;
    }
    pickPlace(
      hint,
      (next, other) => done(next, uid, other),
      others.map((place) => place.uid),
    );
  }

  const hasMini = (place) => rules().minisAt(table(), place.uid).length > 0;

  const PLACE_MORE = {
    swap: () => pickOther('자리를 맞바꿀 장소를 판에서 눌러 주세요.', (next, from, to) => rules().swapPlacesByHand(next, from, to)),
    mix: () =>
      choose(
        '어느 장소들의 자리를 섞을까요?',
        'placeMix',
        rules()
          .placeMixKinds(table())
          .map(([kind, label, count]) => [kind, label + ' (' + count + '곳)']),
        '장소 카드의 자리만 섞여요 — 조사자 · 적 · 토큰은 제 장소를 따라가요.',
      ),
    key: () => openKeys(),
    token: () => openSeals('place:' + ui.focus.uid),
    miniPeek: () => change((next) => rules().peekMini(next, actor(next), ui.focus.uid)),
    miniMove: () => openMiniMove(),
    miniSwap: () => pickOther('은폐 카드를 1장씩 바꿀 장소를 눌러 주세요.', (next, from, to) => rules().swapMinis(next, from, to), hasMini),
    miniMix: () => pickOther('은폐 카드를 함께 섞을 장소를 눌러 주세요.', (next, from, to) => rules().mixMinis(next, [from, to]), hasMini),
    miniMixAll: () =>
      change((next) =>
        rules().mixMinis(
          next,
          next.places.map((place) => place.uid),
        ),
      ),
    miniAdd: () => change((next) => rules().addDecoy(next, ui.focus.uid)),
    miniDrop: () => change((next) => rules().dropDecoy(next, ui.focus.uid)),
  };

  /* 본 것이 있으면 어느 것을 옮길지 먼저 묻는다. */
  function openMiniMove() {
    const kinds = rules().miniKinds(table(), ui.focus.uid);
    if (kinds.length === 1) {
      pickMiniPlace(kinds[0]);
      return;
    }
    choose(
      '어느 은폐 카드를 옮길까요?',
      'miniMoveKind',
      kinds.map((seen) => [seen || '안 봄', rules().MINI_WORDS[seen]]),
    );
  }

  function pickMiniPlace(seen) {
    pickOther('은폐 카드를 옮길 장소를 눌러 주세요.', (next, from, to) => rules().moveMini(next, from, seen, to));
  }

  /* ── 열쇠: 있는 열쇠를 골라 어디로든, 새 열쇠 놓기, 따로 두기(쓰기) ── */
  const KEY_COLORS = ['빨강', '파랑', '초록', '노랑', '보라', '하양', '검정', '숨김'];
  const KEY_SIGNS = ['skull', 'cultist', 'tablet', 'elder_thing'];

  function openKeys() {
    const rows = rules().keyRows(table());
    ui.keyRows = rows;
    choose(
      '열쇠',
      'keyPick',
      rows.map((row, index) => [String(index), '열쇠(' + row.key + ') — ' + row.where]).concat([['new', '새 열쇠 놓기…']]),
      rows.length ? '옮길 열쇠를 골라 주세요. 쓴 열쇠는 「따로 두기」, 둘을 바꿀 때는 하나씩 옮겨요.' : '판에 열쇠가 없어요.',
    );
  }

  function openKeyTo(from, key) {
    ui.keyMove = { from, key };
    openTargets('keyTo', '', thingTargets([[rules().KEYS_ASIDE, '따로 두기 (쓰기)']].concat(from ? [['gone', '게임에서 빼기']] : [])), {
      title: '열쇠(' + key + ')를 어디로?',
      hint: '조사자 · 장소 · 적을 누르면 그리로 옮겨요.',
    });
  }

  function pickKey(id) {
    if (id === 'new') {
      choose(
        '어떤 열쇠를 놓을까요?',
        'keyNew',
        KEY_COLORS.concat(KEY_SIGNS).map((key) => [key, MKH.text.ICONS[key] || key]),
      );
      return;
    }
    const row = ui.keyRows[Number(id)];
    openKeyTo({ ref: row.ref, index: row.index }, row.key);
  }

  function moveKeyTo(id) {
    dialogs().close();
    change((next) => rules().moveKey(next, ui.keyMove.from, ui.keyMove.key, id === 'gone' ? '' : id));
  }

  /* ── 봉인 창(dialogs.js sealsHtml) ── ref = 봉인할 자리(state 0794_seals). 누를 때마다 다시 그려 여러 개를 이어서 고른다. */
  function openSeals(ref) {
    ui.focus = { reopen: () => openSeals(ref) };
    openDialog('seals', { table: structuredClone(table()), ref });
  }

  /* 혼돈 주머니 창의 「…에 봉인」: 자리를 고르면 봉인 창. 판정 중이면 올린 카드도. */
  function openLayToken() {
    const committed = table().test ? rules().committedCards(table()) : [];
    openTargets('sealOpen', '', committed.map(([seat, code]) => ({ id: 'commit:' + seat.id + '|' + code, card: code })).concat(thingTargets()), {
      title: '어디에 봉인할까요?',
      hint: '토큰을 봉인할 조사자 · 장소 · 적 · 올린 카드를 눌러 주세요. 다른 카드는 그 카드 창의 「봉인…」에서 해요.',
    });
  }

  /* 판정에 카드를 올렸을 때: 봉인하는 카드(끈기)면 봉인 창을 바로 연다. */
  function commitThenSeal(seatId, code, work) {
    const count = () =>
      table().test
        ? rules()
            .committedCards(table())
            .filter(([seat, one]) => seat.id === seatId && one === code).length
        : 0;
    const before = count();
    work();
    if (MKH.auto.commitSeal(code) && count() > before) {
      openSeals('commit:' + seatId + '|' + code);
    }
  }

  /* ── 덱 맨 위 · 맨 밑 n장 사이에 섞기(옮기기의 갈 곳 하나 — 덱을 고르고 장수를 고른다) ── */
  const MIX_COUNTS = [1, 2, 3, 4, 5, 6, 8, 10, 15, 20];

  function openMixDeck() {
    choose(
      '어느 덱의 어디에 섞을까요?',
      'mixDeck',
      rules()
        .deckKeys(table())
        .flatMap((key) => {
          const word = rules().deckKeyWord(table(), key);
          return [
            ['top|' + key, word + ' — 맨 위 몇 장 사이'],
            ['bottom|' + key, word + ' — 맨 밑 몇 장 사이'],
          ];
        }),
    );
  }

  function openMixCount(id) {
    const [end, key] = id.split('|');
    ui.mixDeck = { end, key };
    choose(
      '맨 ' + (end === 'top' ? '위' : '밑') + ' 몇 장 사이에 섞을까요?',
      'mixCount',
      MIX_COUNTS.map((count) => [String(count), count + '장']),
    );
  }

  function mixCardIn(count) {
    dialogs().close();
    change((next) => rules().moveCard(next, ui.move, 'mixIn', Object.assign({ count }, ui.mixDeck)));
  }

  /* 따로 덱 · 밑 카드가 있으면 덱 메뉴에 그 덱을 보는 줄. */
  function sideDeckItems(seat) {
    return Object.entries(seat.sideDecks || {})
      .filter(([, codes]) => codes.length)
      .map(([name, codes]) => ['side:' + name, name + ' 보기 · 옮기기 (' + codes.length + '장)']);
  }

  function openSideDeck(seat, name) {
    ui.sideDeck = { seat: seat.id, name };
    openPile(seat.name + ' — ' + name, seat.sideDecks[name], [['sideDeckMove', '옮기기…']]);
  }
