  /* ── 조각 07999_odds.js — 판정 미리보기: 성공 확률 · 실패하는 토큰 · 손 카드 한 장의 몫 · 「지금 이걸로 판정하면」 ── */
  /* 12-23 22:11 망령 「스킬체크/덱 ui나 구조, 조작 더 개선」: 판정 띠 · 판정 창 · 손 카드가 같은 셈을 쓴다. 탁자는 고치지 않는다(사본으로만). */

  /* 토큰 하나하나를 뽑아 본 결과. extra = 올린 아이콘이 그만큼 더 있을 때. 저주 · 축복 · 서리처럼 더 뽑는 토큰은 그 하나의 값만 본 어림. */
  function losingTokens(table, extra = 0) {
    const test = extra ? Object.assign({}, table.test, { mod: table.test.mod + extra }) : table.test;
    const seen = {};
    return table.bag.filter((token) => {
      if (!(token in seen)) {
        seen[token] = !testResult(Object.assign({}, table, { test, drawn: [token] })).success;
      }
      return seen[token];
    });
  }

  function oddsWith(table, extra = 0) {
    if (table.test.autoSuccess) {
      return 100;
    }
    return table.bag.length ? Math.round((1 - losingTokens(table, extra).length / table.bag.length) * 100) : 0;
  }

  function testOdds(table) {
    return oddsWith(table);
  }

  /* 판정 띠의 확률 칸: 지금 확률 · 아이콘 하나/둘을 더 올렸을 때 · 실패하는 토큰 [[토큰, 개수]]. */
  function oddsReport(table) {
    const losing = losingTokens(table);
    const counts = losing.reduce((all, token) => Object.assign(all, { [token]: (all[token] || 0) + 1 }), {});
    return { now: oddsWith(table), more: [oddsWith(table, 1), oddsWith(table, 2)], losing: Object.entries(counts) };
  }

  /* 손 카드 한 장을 지금 판정에 올리면 합이 얼마나 오르나(이미 올린 카드 · 올릴 수 없는 카드는 why 에 까닭). */
  function commitGain(table, seat, index) {
    const test = table.test;
    const code = seat.hand[index];
    const own = test.seat === seat.id;
    if (own && test.committed.includes(index)) {
      return { gain: 0, on: true, why: '' };
    }
    const peril = !own && test.source && MKH.data.hasPeril(test.source) ? '위험 카드의 판정이라 다른 조사자는 못 올려요' : '';
    const blocked = peril || commitBlocked(table, seat, code) || '';
    const more = own ? { committed: test.committed.concat(index) } : { assist: (test.assist || []).concat({ seat: seat.id, code }) };
    const before = testResult(Object.assign({}, table, { drawn: [] })).total;
    const after = testResult(Object.assign({}, table, { drawn: [], test: Object.assign({}, test, more) })).total;
    return { gain: after - before, on: false, why: blocked };
  }

  /* 「지금 이걸로 판정하면」: 사본에서 그 판정을 열어 보고 합 · 난이도 · 확률을 읽는다(강제 효과 · 카드 꾸밈까지 든 값). 못 여는 판정이면 null. */
  function previewTest(table, seatId, begin) {
    const copy = JSON.parse(JSON.stringify(table));
    copy.test = null;
    try {
      begin(copy, copy.seats[seatId]);
      return copy.test
        ? {
            odds: oddsWith(copy),
            total: testResult(Object.assign({}, copy, { drawn: [] })).total,
            difficulty: copy.test.difficulty,
            skill: copy.test.skill,
          }
        : null;
    } catch (error) {
      return null;
    } finally {
      /* 사본에서 생긴 채팅 줄은 버린다. */
      takeMoves();
      takeNotes();
    }
  }

  /* 플레이 영역 카드의 판정 능력들(소진 · 탄약이 모자란 것은 ready 가 거짓) — 판정 창의 「카드로」 줄. */
  function testActs(table, seat) {
    return seat.play
      .filter((item) => !item.facedown)
      .flatMap((item) =>
        MKH.auto.acts(item.code).map((act, index) => {
          const targets = actTargets(table, seat, act, item);
          const tries = targets.map((uid) =>
            previewTest(table, seat.id, (copy, me) => pressAct(copy, me, zoneItem(me, 'play', item.uid), index, uid)),
          );
          const good = tries.filter(Boolean);
          return { uid: item.uid, code: item.code, index, act, targets, ready: good.length > 0, tries: good };
        }),
      );
  }

