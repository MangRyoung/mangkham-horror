/* 탁자의 움직임. 화면은 바뀔 때마다 통째로 다시 그리므로(room/table.js show), 그릴 때 화면 조각에 붙인 data-fx 열쇠를 앞 화면의 것과 견줘
   「새로 생긴 것」에만 움직임 class 를 붙이고 소리를 하나 낸다. 열쇠는 「종류:무엇」(예: place:u4 · hand:01030:1), 한 조각에 여럿이면 빈칸으로 잇는다.
   12-09 망령 「효과음이나 모션 작업도 해두고」. 남이 고친 것이 들어와 다시 그려질 때도 같은 길을 타므로 다른 사람의 뽑기 · 이동도 보이고 들린다. */
MKH.tablefx = (function () {
  /* 종류 표: 열쇠의 종류 → [움직임 class(css/room.css 의 「움직임」 묶음), 소리 이름(room/sound.js 의 표 SOUNDS), 소리 우선순위].
     한 번 그릴 때 새로 생긴 것이 여럿이면 우선순위가 가장 높은 소리 하나만 낸다. 새 종류는 여기에 줄을 더하고 화면에는 data-fx 만 단다. */
  const KINDS = {
    hand: ['fx-deal', 'card', 1],
    play: ['fx-deal', 'card', 2],
    shown: ['fx-deal', 'card', 2],
    bump: ['fx-bump', 'bump', 2],
    doom: ['fx-pulse', 'doom', 3],
    phase: ['fx-pulse', 'phase', 3],
    place: ['fx-rise', 'place', 4],
    flip: ['fx-flip', 'flip', 5],
    enemy: ['fx-drop', 'enemy', 6],
    token: ['fx-spin', 'token', 7],
    helper: ['fx-pulse', 'scene', 8],
    ok: ['fx-pop', 'ok', 9],
    bad: ['fx-pop', 'bad', 9],
  };
  /* 앞 화면의 열쇠들과 그때 매트에 보이던 자리. 처음 그릴 때와 매트의 자리를 바꿨을 때는 견줄 것이 없으므로 움직이지 않는다. */
  let seen = null;
  let seenScope = '';

  function keysOf(element) {
    return element.dataset.fx.split(' ');
  }

  function kindOf(key) {
    return KINDS[key.split(':')[0]];
  }

  /* 새 열쇠가 붙은 조각에 움직임 class 를 달고, 낼 소리의 이름을 돌려준다(없으면 빈 글). */
  function mark(elements, known) {
    let best = null;
    elements.forEach((element) => {
      keysOf(element)
        .filter((key) => !known.has(key) && kindOf(key))
        .forEach((key) => {
          const kind = kindOf(key);
          element.classList.add(kind[0]);
          best = best && best[2] >= kind[2] ? best : kind;
        });
    });
    return best ? best[1] : '';
  }

  /* 방금 그린 화면(root)에서 새로 생긴 것을 움직이고 소리 낸다. scope = 지금 매트에 보이는 자리. */
  function play(root, scope) {
    const elements = Array.from(root.querySelectorAll('[data-fx]'));
    const keys = new Set(elements.flatMap(keysOf));
    if (seen && scope === seenScope) {
      MKH.tablesound.play(mark(elements, seen));
    }
    seen = keys;
    seenScope = scope;
  }

  return { play };
})();
