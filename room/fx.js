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
  /* 움직임이 이어지는 동안(ms). 그 사이에 화면이 또 그려지면(내가 고친 것이 방을 돌아 다시 들어올 때) 움직임을 처음부터가 아니라 흐른 만큼 뒤에서 잇는다. */
  const LASTS = 700;
  /* 앞 화면의 열쇠들과 그때 매트에 보이던 자리. 처음 그릴 때와 매트의 자리를 바꿨을 때는 견줄 것이 없으므로 움직이지 않는다. */
  let seen = null;
  let seenScope = '';
  /* 방금 새로 생긴 열쇠 → 처음 본 때. */
  let fresh = new Map();

  function keysOf(element) {
    return element.dataset.fx.split(' ');
  }

  function kindOf(key) {
    return KINDS[key.split(':')[0]];
  }

  /* 아직 움직이는 중인 열쇠가 붙은 조각에 움직임 class 를 달고, 흐른 시간만큼 앞당긴다. */
  function animate(elements, now) {
    elements.forEach((element) => {
      keysOf(element)
        .filter((key) => fresh.has(key))
        .forEach((key) => {
          element.classList.add(kindOf(key)[0]);
          element.style.animationDelay = fresh.get(key) - now + 'ms';
        });
    });
  }

  /* 새 열쇠들 가운데 우선순위가 가장 높은 소리의 이름(없으면 빈 글). */
  function soundOf(keys) {
    const kinds = keys.map(kindOf).sort((left, right) => right[2] - left[2]);
    return kinds.length ? kinds[0][1] : '';
  }

  /* 움직임 설정(이 브라우저에 기억): 자동 = 기기의 「움직임 줄이기」를 따름 · 항상 켜기 · 끄기. 탁자 메뉴에서 차례로 바꾼다.
     12-09: 기기에서 애니메이션 효과를 꺼 둔 사람은 움직임이 아예 안 보여 고장으로 보인다 — 그래도 보고 싶으면 「항상 켜기」. */
  const MOTION_KEY = 'mkh.room.motion';
  const MOTIONS = [
    ['auto', '자동(기기 설정을 따름)', ''],
    ['on', '항상 켜기', 'fx-force'],
    ['off', '끄기', 'fx-none'],
  ];

  function motion() {
    try {
      return MOTIONS.find(([name]) => name === localStorage.getItem(MOTION_KEY)) || MOTIONS[0];
    } catch (error) {
      return MOTIONS[0];
    }
  }

  /* 다음 설정으로 바꾸고 그 이름(글)을 돌려준다. */
  function cycleMotion() {
    const next = MOTIONS[(MOTIONS.indexOf(motion()) + 1) % MOTIONS.length];
    try {
      localStorage.setItem(MOTION_KEY, next[0]);
    } catch (error) {
      MKH.app.status('이 브라우저에서는 움직임 설정을 기억하지 못해요.');
    }
    return next[1];
  }

  /* 설정에 맞는 class 를 탁자 묶음에 단다(css/room.css 가 이것을 보고 움직임을 켜고 끈다). */
  function applyMotion(frame) {
    MOTIONS.filter(([, , className]) => className).forEach(([name, , className]) => frame.classList.toggle(className, motion()[0] === name));
  }

  /* 방금 그린 화면(root)에서 새로 생긴 것을 움직이고 소리 낸다. scope = 지금 매트에 보이는 자리. */
  function play(root, scope) {
    const now = Date.now();
    applyMotion(root.parentNode);
    const elements = Array.from(root.querySelectorAll('[data-fx]'));
    const keys = new Set(elements.flatMap(keysOf));
    const added = seen && scope === seenScope ? Array.from(keys).filter((key) => !seen.has(key) && kindOf(key)) : [];
    fresh = new Map(Array.from(fresh).filter(([, since]) => now - since < LASTS));
    added.forEach((key) => fresh.set(key, now));
    animate(elements, now);
    MKH.tablesound.play(soundOf(added));
    seen = keys;
    seenScope = scope;
  }

  return { play, cycleMotion, motionLabel: () => motion()[1] };
})();
