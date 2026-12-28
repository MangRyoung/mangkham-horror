/* 탁자가 웹툴 채팅에 남기는 줄을 만든다: { text(카드를 못 그리는 곳에서 보일 글), mkh(채팅 카드 자료 — room/log.js 가 그린다) }.
   12-09 망령 「로그 출력도 되게」: 판정 · 조우 · 카드 내기 · 카드 사용 · 격파 · 단계처럼 모두가 알아야 하는 것만 남긴다(수치를 손으로 고친 것은 남기지 않는다). */
MKH.tablesays = (function () {
  const rules = () => MKH.tablestate;
  const cardOf = (code) => MKH.data.card(code) || { name: code, code };
  const tokenLabel = (token) => MKH.text.ICONS[token] || token.replace('-', '−');

  function targetName(table, test) {
    const place = rules().placeOf(table, test.target);
    const enemy = table.enemies.find((item) => item.uid === test.target);
    const aim = rules().aimOf(table, test.target);
    const aimed = aim ? (aim.kind === '은폐' ? '은폐 카드' : MKH.data.placeName(aim.place)) : '';
    return place ? MKH.data.placeName(place) : enemy ? cardOf(enemy.code).name : aimed;
  }

  /* 판정 결과(토큰을 뽑을 때마다). */
  function test(table) {
    const result = rules().testResult(table);
    const seat = table.seats[table.test.seat];
    const [label] = rules().TEST_KINDS[table.test.kind];
    /* 쓰는 능력을 바꾼 판정(쭈그러뜨리기 — 힘 대신 의지)은 바꾼 능력 이름으로 적는다. */
    const skill = table.test.skill;
    const verdict = result.fail ? 'auto' : result.success ? 'ok' : 'bad';
    const words = { ok: '성공', bad: '실패', auto: '자동 실패' };
    const tokens = table.drawn.map(tokenLabel).join(' · ');
    return {
      text: `【판정】 ${seat.name} · ${label}: 토큰 ${tokens} → 합 ${result.fail ? 0 : result.total} 대 난이도 ${table.test.difficulty} — ${words[verdict]}`,
      mkh: {
        kind: 'test',
        who: seat.name,
        img: seat.portrait,
        label,
        skill: MKH.text.ICONS[skill],
        target: targetName(table, table.test),
        base: result.base,
        icons: result.icons,
        mod: table.test.mod,
        tokenSum: result.tokenSum,
        tokens: table.drawn.slice(),
        total: result.total,
        difficulty: table.test.difficulty,
        verdict,
      },
    };
  }

  /* 카드가 나오는 줄. items: [{ code, who, note }] */
  function cards(head, items, tone) {
    const named = items.map((item) => Object.assign({ name: cardOf(item.code).name }, item));
    const parts = named.map((item) => (item.who ? item.who + ' — ' : '') + '「' + item.name + '」' + (item.note ? ' ' + item.note : ''));
    return { text: `【${head}】 ${parts.join(' · ')}`, mkh: { kind: 'cards', head, tone, items: named } };
  }

  /* 한 조사자가 카드 한 장으로 한 일(카드 내기 · 카드 사용 · 격파). */
  function card(head, seat, code, note, tone) {
    return cards(head, [{ code, who: seat ? seat.name : '', note }], tone);
  }

  /* 방금 공개한 조우 카드들(누가 무엇을 뽑았는지). 뽑은 것이 없으면 빈 글. */
  /* 방금 뽑은 조우 카드들(state.js drawEncounter 가 돌려준 [{ code, seat }]). */
  function drawn(table, items) {
    const named = items.map((item) => ({ code: item.code, who: (table.seats[item.seat] || {}).name || '' }));
    return named.length ? cards('조우', named, 'enemy') : '';
  }

  function phase(table) {
    return {
      text: `【라운드 ${table.round} · ${rules().PHASES[table.phase]} 단계】`,
      mkh: { kind: 'phase', round: table.round, phase: table.phase },
    };
  }

  function token(drawn) {
    return { text: '【혼돈 토큰】 ' + tokenLabel(drawn), mkh: { kind: 'token', token: drawn } };
  }

  /* 12-23: 채팅 줄도 토씨를 골라 보낸다 — 탁자 기록만 고르고 채팅에는 「을(를)」이 그대로 나갔다(카드 이동은 state moveLog 에서). */
  function line(head, raw) {
    const text = MKH.text.josa(raw);
    return { text: `【${head}】 ${text}`, mkh: { kind: 'line', head, text } };
  }

  /* 12-10 08:56 망령 「이러지 말고 이미지가 뜨게 하면 용량 문제가 생길까?」: 카드 이동은 줄마다 그 카드의 작은 그림과 함께 —
     채팅에는 카드 번호만 적고 그림은 보는 쪽이 탁자와 같은 그림 보관(cardimg)에서 그린다(용량이 늘지 않는다). moves = [{ text, code }] */
  function moves(items) {
    return { text: '【카드 이동】 ' + items.map((item) => item.text).join(' / '), mkh: { kind: 'moves', items } };
  }

  /* 탁자가 대신 한 일(자동 처리)들을 한 장으로. */
  function auto(lines) {
    return { text: '【자동 처리】 ' + lines.join(' / '), mkh: { kind: 'auto', lines } };
  }

  /* 탁자 기록의 맨 윗줄(방금 규칙 동작이 적은 것)을 그대로 채팅 줄로. */
  function lastLog(head, table) {
    return line(head, table.log[0].replace(/^.*? · /, ''));
  }

  return { test, cards, card, drawn, phase, token, line, moves, auto, lastLog };
})();
