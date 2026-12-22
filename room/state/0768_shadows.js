  /* ── 조각 0768_shadows.js — 그림자 속에서 시작하는 적 · 열쇠 보유자 · 기록지와 표결로 정해지는 동지회(진홍색 열쇠의 준비) ── */

  /* 12-23 02:01 망령 「진홍빛 열쇠 … 날짜 처리, 그에 관련된 시나리오 처리 되있어?」: 도시마다 준비가 시간 · 기록에 따라 갈리는데 알림 글로만 남아 있었다. */
  const leadOf = (table) => table.seats[table.order[0]];

  /* 그 카드를 어디 있든 꺼내(없으면 컬렉션에서) 그림자 속 적으로. 은폐가 없는 적이면 장소를 고르게 남긴다. */
  function spawnShadow(table, code, seat, options) {
    pullFace(table, code);
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: false, at: '', engaged: '' };
    table.enemies.push(enemy);
    conceal(table, enemy, seat, options);
    if (!enemy.shadow) {
      askSpawn(table, enemy, table.places, '은폐가 없는 적');
    }
  }

  function stepShadowSpawn(table, step) {
    const seat = leadOf(table);
    const extra = MKH.auto.count(step.extra, table.order.length);
    step.codes.forEach((code) => spawnShadow(table, code, seat, { extra, but: step.notStart && seat ? [seat.at] : [] }));
  }

  /* 조사자마다 차례대로 그 특성 적이 나올 때까지 버리고, 그 적을 뽑아 은폐를 푼다. 버린 나머지는 다시 섞는다. */
  function stepShadowDig(table, step) {
    const passed = [];
    const wanted = (code) => (MKH.data.card(code) || {}).type_code === 'enemy' && hasTraitCode(code, step.trait);
    standingSeats(table)
      .slice(step.others ? 1 : 0)
      .forEach((seat) => {
        const at = table.enc.deck.findIndex(wanted);
        if (at < 0) {
          log(table, '알림 — ' + seat.name + ': 조우 덱에 ' + MKH.data.traitName(step.trait) + ' 적이 남아 있지 않아요.');
          return;
        }
        passed.push(...table.enc.deck.splice(0, at));
        spawnShadow(table, table.enc.deck.shift(), seat);
      });
    table.enc.deck = shuffle(table.enc.deck.concat(passed));
  }

  /* ── 기록지 · 안내의 표시 ── table.told = { lines, marks } — 펼 때와 표결 단추를 누를 때만 있다. */
  const isMarked = (table, mark) => Boolean(((table.told || {}).marks || {})['hidden/' + mark]);

  function stepIfMarked(table, step) {
    if (isMarked(table, step.mark)) {
      bookedStep(table, step.step);
    }
  }

  const UNSEEN = /^당신은 (.+)의 최후를 목도하지 못했다/;

  /* 기록에는 줄인 이름(「데시」)도 적힌다 — 카드 이름의 앞부분이면 그 카드. */
  function stepUnseenMix(table, step) {
    const names = ((table.told || {}).lines || []).map((line) => (String(line).match(UNSEEN) || [])[1]).filter(Boolean);
    const pool = step.always.concat(step.codes.filter((code) => names.some((name) => nameOf(code).startsWith(name))));
    const [code] = shuffle(pool);
    pullCard(table, [code]);
    table.enc.deck = shuffle(table.enc.deck.concat(code));
    autoLog(table, '상태 보고서 입실론 — 최후를 목도하지 못한 동지회 ' + pool.length + '장 가운데 하나를 조우 덱에 섞었어요.');
  }

  /* 12-23 열쇠 의회: 표결(캠페인 안내)에서 찬성 · 반대 · 침묵한 동지회. 나눠 뽑기 = 대표 빼고 한 장씩, 나머지는 조우 덱에. */
  const VOTED = {
    '나눠 뽑기': (table, codes) => {
      const cards = shuffle(codes);
      const drawn = standingSeats(table)
        .slice(1)
        .filter((_, index) => index < cards.length);
      const rest = cards.splice(drawn.length);
      drawn.forEach((seat, index) => drawThisFor(table, seat, cards[index]));
      table.enc.deck = shuffle(table.enc.deck.concat(rest));
      autoLog(table, '동지회 ' + drawn.length + '장을 뽑고 ' + rest.length + '장을 조우 덱에 섞었어요.');
    },
    '따로 두기': (table, codes) => table.aside.push(...codes),
    맡기기: (table, codes) => {
      table.aside.push(...codes);
      table.giveAsk = codes;
    },
  };

  function stepVotedFoes(table, step) {
    const codes = step.votes.filter(([mark]) => isMarked(table, mark)).map(([, code]) => code);
    codes.forEach((code) => pullFace(table, code));
    if (codes.length) {
      VOTED[step.how](table, codes);
    }
  }

  /* ── 열쇠 보유자 ── 기록지의 열쇠 칸에 적힌 조사자는 그 열쇠를 안정 면으로 붙인 채 시작하고, 동지회 일원은 들어올 때 붙는다(적이면 불안정 면 · 이야기 자산이면 안정 면). */
  function bindKeys(table) {
    const held = Object.entries((table.noted || {}).keys || {}).filter(([id, name]) => MKH.atlas.KEY_CARDS[id] && typeof name === 'string' && name);
    const seatFor = (name) => seatList(table).find((seat) => [seat.name, nameOf(seat.code)].includes(name));
    held.forEach(([id, name]) => {
      const faces = MKH.atlas.KEY_CARDS[id];
      const seat = seatFor(name);
      if (seat) {
        faces.forEach((code) => takeEverywhere(table, code));
        putInPlay(table, seat, playItem(table, faces[0]));
        log(table, seat.name + ': 열쇠 「' + nameOf(faces[0]) + '」을(를) 가지고 시작해요.');
      } else {
        table.bearers = (table.bearers || []).concat({ name, faces });
      }
    });
  }

  function bearKeys(table, host, code, stable) {
    const mine = (table.bearers || []).filter((one) => one.name === nameOf(code));
    if (!mine.length) {
      return;
    }
    table.bearers = table.bearers.filter((one) => !mine.includes(one));
    const has = (faces) => (host.attached || []).some((one) => faces.includes(one.code));
    mine
      .filter((one) => !has(one.faces))
      .forEach(({ name, faces }) => {
        faces.forEach((face) => takeEverywhere(table, face));
        host.attached = (host.attached || []).concat({ code: faces[stable ? 0 : 1], owner: '' });
        autoLog(table, '「' + name + '」이(가) 가진 열쇠 「' + nameOf(faces[0]) + '」을(를) 붙였어요.');
      });
  }

  Object.assign(SETUP_STEPS, {
    ifMarked: stepIfMarked,
    shadowSpawn: stepShadowSpawn,
    shadowDig: stepShadowDig,
    unseenMix: stepUnseenMix,
    votedFoes: stepVotedFoes,
  });
