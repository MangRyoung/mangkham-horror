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
    mend: ['fx-mend', 'mend', 2],
    doom: ['fx-pulse', 'doom', 3],
    phase: ['fx-pulse', 'phase', 3],
    place: ['fx-rise', 'place', 4],
    stand: ['fx-drop', 'place', 4],
    flip: ['fx-flip', 'flip', 5],
    enemy: ['fx-drop', 'enemy', 6],
    token: ['fx-spin', 'token', 7],
    helper: ['fx-pulse', 'scene', 8],
    ok: ['fx-pop', 'ok', 9],
    bad: ['fx-pop', 'bad', 9],
    hurt: ['fx-hurt', 'hurt', 10, 'mend'],
    fear: ['fx-fear', 'fear', 10, 'mend'],
    foehit: ['fx-hit', 'hit', 10, 'mend'],
  };
  /* 12-09 망령 「피격 이펙트는 넣은 거지?」: 수치가 딸린 열쇠 「종류:무엇=수」(피해 · 공포 · 적의 피해)는 수가 「올랐을 때」만 그 종류의 움직임을 낸다.
     내렸을 때(치유)는 표의 넷째 칸에 적힌 종류로 바꿔 낸다. 바뀐 만큼은 조각의 data-fx-delta 에 적어 css 가 숫자를 띄운다.
     사라졌을 때 소리를 내는 종류(쓰러진 적)는 표 GONE. */
  const AMOUNT_MARK = '=';
  const GONE = { enemy: 'fall' };
  /* 움직임이 이어지는 동안(ms). 그 사이에 화면이 또 그려지면(내가 고친 것이 방을 돌아 다시 들어올 때) 움직임을 처음부터가 아니라 흐른 만큼 뒤에서 잇는다. */
  const LASTS = 700;
  /* 앞 화면의 열쇠들(이름 → 수치)과 그때 매트에 보이던 자리. 처음 그릴 때와 매트의 자리를 바꿨을 때는 견줄 것이 없으므로 움직이지 않는다. */
  let seen = null;
  let seenScope = '';
  /* 방금 움직이기 시작한 열쇠 → { kind 낼 종류, delta 바뀐 만큼, since 처음 본 때 }. */
  let fresh = new Map();

  function keysOf(element) {
    return element.dataset.fx.split(' ');
  }

  function kindOf(key) {
    return KINDS[key.split(':')[0]];
  }

  /* 열쇠 묶음 → 이름별 수치(수치 없는 열쇠는 null). 「hurt:u1=3」 → hurt:u1 → 3. */
  function amountsOf(keys) {
    return new Map(
      keys.map((key) => {
        const [name, amount] = key.split(AMOUNT_MARK);
        return [name, amount === undefined ? null : Number(amount)];
      }),
    );
  }

  /* 앞 화면과 견줘 새로 움직일 것들: [조각에 붙은 열쇠, 낼 종류의 이름, 바뀐 만큼(수치 열쇠만)]. */
  function changesOf(keys, amounts) {
    return keys
      .map((key) => {
        const name = key.split(AMOUNT_MARK)[0];
        const now = amounts.get(name);
        if (now === null) {
          return seen.has(name) ? null : [key, name.split(':')[0], 0];
        }
        const delta = seen.has(name) ? now - seen.get(name) : 0;
        const kind = delta > 0 ? name.split(':')[0] : KINDS[name.split(':')[0]][3];
        return delta ? [key, kind, delta] : null;
      })
      .filter((change) => change && KINDS[change[1]]);
  }

  /* 앞 화면에 있다가 사라진 것 가운데 소리가 정해진 종류(표 GONE)의 소리 이름. */
  function goneSound(amounts) {
    const lost = Array.from(seen.keys()).find((name) => !amounts.has(name) && GONE[name.split(':')[0]]);
    return lost ? GONE[lost.split(':')[0]] : '';
  }

  /* 아직 움직이는 중인 열쇠가 붙은 조각에 움직임 class 를 달고, 흐른 시간만큼 앞당긴다. */
  function animate(elements, now) {
    elements.forEach((element) => {
      keysOf(element)
        .filter((key) => fresh.has(key))
        .forEach((key) => {
          const { kind, delta, since } = fresh.get(key);
          element.classList.add(KINDS[kind][0]);
          element.style.setProperty('--fx-delay', since - now + 'ms');
          element.style.animationDelay = since - now + 'ms';
          if (delta) {
            element.dataset.fxDelta = (delta > 0 ? '+' : '−') + Math.abs(delta);
          }
        });
    });
  }

  /* 새 열쇠들 가운데 우선순위가 가장 높은 소리의 이름(없으면 빈 글). */
  function soundOf(changes) {
    const kinds = changes.map(([, kind]) => KINDS[kind]).sort((left, right) => right[2] - left[2]);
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
    const keys = Array.from(new Set(elements.flatMap(keysOf))).filter(kindOf);
    const amounts = amountsOf(keys);
    const comparable = seen && scope === seenScope;
    const changes = comparable ? changesOf(keys, amounts) : [];
    fresh = new Map(Array.from(fresh).filter(([, { since }]) => now - since < LASTS));
    changes.forEach(([key, kind, delta]) => fresh.set(key, { kind, delta, since: now }));
    animate(elements, now);
    MKH.tablesound.play(soundOf(changes) || (comparable ? goneSound(amounts) : ''));
    seen = amounts;
    seenScope = scope;
  }

  return { play, cycleMotion, motionLabel: () => motion()[1] };
})();
