  /* ── 조각 079999_zzzzzzzzzzzzleft7.js — 전체 검토(12-24)에서 찾은 빈 곳: 자원을 쓴 뒤 · 판정을 시작한 뒤 · 장막 -n 조사 · 직접 피해 · 남의 판정에 올림 ── */
  /* 12-24 00:10 망령 「전체 검토도 한번 하고」: 카드 글과 구문 줄을 맞대 보니 위협 영역 약점의 「~한 뒤」 강제가 20여 장 비어 있었다(정신병 · 심기증 …).
     대부분은 있던 때(피해 · 공포 · 판정 실패 · 이동 …)로 적었고, 없던 때 둘만 여기서 만든다. */

  /* 「자원을 쓴 뒤」(조직에 진 채무): 잃는 것과 가르려고 값을 치르는 자리(카드 내기 · 단추 · 행동의 값)에서만 적는다. */
  function noteSpent(table, seat, count) {
    if (count > 0) {
      happen('자원 씀', { seat: seat.id, place: seat.at, count });
    }
  }

  function costOf(effects) {
    return effects.filter((effect) => effect.op === 'resources' && effect.by < 0).reduce((sum, effect) => sum - effect.by, 0);
  }

  /* 「판정을 시작한 뒤」(안개의 부름 — 난이도 4 이상): 조작이 끝났을 때 새로 열린 판정을 한 번만 알린다(그때는 난이도가 다 정해져 있다). */
  function testEvents(after) {
    const test = after.test;
    if (!test || test.begun) {
      return [];
    }
    test.begun = true;
    return [{ what: '판정 시작', seat: test.seat, place: (after.seats[test.seat] || {}).at || '', count: test.difficulty || 0 }];
  }

  /* 「이 조사 동안 내 장소의 장막 -n」(행동 줄의 「장막 -2」): 전에는 보정 +n 으로 적혀 있어 장막 1 인 곳에서 어긋났고,
     낡은 열쇠 뭉치의 「난이도가 0 이면 단서 하나 더」가 영영 안 맞았다. */
  function shiftShroud(table, by) {
    if (by && table.test) {
      table.test.difficulty = Math.max(0, table.test.difficulty + by);
    }
  }

  /* 「직접 피해 · 직접 공포」는 자산이 대신 받지 못한다 — 피해 나누기 창을 열지 않는다(seat.dealt). 카드 글이 직접으로만 말하는 카드(data.onlyDirect)도 같다. */
  function directWound(table, seat, item, kind, got) {
    if (got > 0 && item && item.code && MKH.data.onlyDirect(item.code, kind)) {
      seat.dealt = (seat.dealt || 0) + 1;
      autoLog(
        table,
        seat.name + ': 「' + nameOf(item.code) + '」의 ' + (kind === 'damage' ? '피해' : '공포') + '는 직접 받는 것이라 자산에 나눌 수 없어요.',
      );
    }
  }

  /* 「이번 차례에 다른 조사자의 판정에 카드를 올리지 않았으면」(지나친 이타심) — 올린 것을 이번 차례에 한 일로 적는다(조건 「이번 차례 남 판정 올림 안 함」). */
  function noteAssist(table, seat) {
    if (table.test && table.test.seat !== seat.id) {
      happen('남 판정 올림', { seat: seat.id, place: seat.at });
    }
  }

  IF_CHECKS.lastDrawnFoe = (table) => isFoeCode((table.lastDrawn || {}).code || '', '');

  /* 위협 영역의 약점도 판정 띠에 단추를 띄운다(렉스의 저주 — 「성공하게 됐을 때 토큰을 다시 뽑는다」). 전에는 플레이 영역 카드만 봤다. */
  function threatSources(seat) {
    return seat.threat.map((item) => Object.assign({}, item, { id: 'threat:' + item.uid, owner: seat }));
  }

  /* 피해 나누기 창에서 자산에 나눴던 것을 조사자에게 되돌린 것은 새로 받은 피해 · 공포가 아니다 — 「피해를 받은 뒤」(심기증)가 울리지 않게 적어 둔다. */
  function noteSoakBack(seat, kind, by) {
    if (by < 0) {
      seat.soakBack = Object.assign({}, seat.soakBack, { [kind]: ((seat.soakBack || {})[kind] || 0) - by });
    }
  }

  function takeSoakBack(seat) {
    const back = seat.soakBack || {};
    delete seat.soakBack;
    return back;
  }
