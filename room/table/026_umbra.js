  /* ── 조각 026_umbra.js — 「그림자 속 장소」의 창: 판 위 빈 칸의 은폐 카드 · 그림자 속 세 장소(규칙은 room/state/0770_umbra.js) ── */
  /* 12-23 03:34 망령 「시나리오 특수 기믹 있는거 그 외 있으면 정비 해두고」: 드러내기는 저절로 이어지고, 보기 · 옮기기 · 바꾸기 · 치우기는 카드 글이 시킬 때 손으로. */

  function miniItems(mini) {
    const others = (table().minis || []).filter((one) => one.cell && one !== mini).length;
    return [
      mini.open ? null : ['expose', '드러내기 — 장막값 판정에 성공했을 때'],
      mini.open || mini.seen ? null : ['peek', '드러내지 않고 보기'],
      ['move', '다른 빈 칸으로 옮기기…'],
      others ? ['swap', '다른 은폐 카드와 자리 바꾸기…'] : null,
      ['drop', '치우기'],
    ].filter(Boolean);
  }

  function openMini(id) {
    const mini = rules().miniById(table(), id);
    ui.miniId = id;
    choose(
      mini.open || mini.seen ? '은폐 카드 — ' + rules().miniName(table(), mini) : '은폐 카드',
      'miniDo',
      miniItems(mini),
      '이웃한 장소 모두에 있는 것으로 쳐요. 조사 · 전투 · 회피를 그 장소의 장막값으로 판정해 성공하면 드러내요.',
    );
  }

  const MINI_DOES = {
    expose: (id) => thenDecide(() => change((next) => rules().exposeById(next, actor(next), id))),
    peek: (id) => change((next) => rules().peekCell(next, actor(next), id)),
    move: (id) =>
      pickSlot(
        '은폐 카드를 옮길 빈 칸을 눌러 주세요.',
        (next, row, col) => rules().moveMiniTo(next, id, [row, col]),
        rules().umbraCells(table(), table().places),
      ),
    swap: (id) => pickMini('자리를 바꿀 은폐 카드를 눌러 주세요.', cellMiniIds(id), (next, other) => rules().swapCells(next, id, other)),
    drop: (id) => change((next) => rules().dropMini(next, id)),
  };

  function cellMiniIds(except) {
    return table()
      .minis.filter((mini) => mini.cell && mini.id !== except)
      .map((mini) => mini.id);
  }

  /* 장소 창 「은폐 카드 드러내기」: 그림자 속 장소에서는 둘레의 어느 카드인지 판에서 고른다. */
  function exposeHere() {
    const uid = ui.focus.uid;
    if (!table().shade) {
      change((next) => rules().exposeMini(next, uid, actor(next)));
      return;
    }
    const ids = rules()
      .minisAt(table(), uid)
      .filter((mini) => !mini.open)
      .map((mini) => mini.id);
    pickMini('드러낼 은폐 카드를 판에서 눌러 주세요 — 빛나는 카드가 이 장소의 둘레예요.', ids, (next, id) =>
      rules().exposeById(next, actor(next), id),
    );
  }

  /* 그림자 속 장소 하나: 앞면 보기 · 자리 바꾸기(석상의 광야 · 외계의 경계지). */
  function openShade(index) {
    const words = rules().UMBRA_SPOTS;
    const filled = table().shade.spots[index];
    ui.shadeSpot = index;
    choose(
      '그림자 속 장소 — ' + words[index],
      'shadeDo',
      [filled ? ['peek', '앞면 보기 (채팅에 이름이 남아요)'] : null]
        .concat(words.map((word, at) => (at === index ? null : ['swap' + at, word + ' 장소와 자리 바꾸기'])))
        .filter(Boolean),
      '덮인 채 놓인 장소예요. 둘레에서 「' + words[index] + '」 은폐 카드를 드러내면 그 칸에 놓이고, 더미 맨 위 1장이 이 자리를 채워요.',
    );
  }

  function shadeDo(what) {
    const spot = ui.shadeSpot;
    if (what !== 'peek') {
      dialogs().close();
      change((next) => rules().swapSpots(next, spot, Number(what.slice(4))));
      return;
    }
    const code = table().shade.spots[spot];
    change((next) => rules().peekSpot(next, actor(next), spot));
    openDialog('zoom', { code });
  }

