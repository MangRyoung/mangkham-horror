  /* ── 조각 01_effects_world_zzzzzzzmore7.js — 검토 뒤 바로 한 카드(12-24): 이 카드 토큰이 딱 n개일 때(붉은 시계)(실행 room/state 079999_zzzzzzzzzzzzleft8) ── */
  /* 12-24 01:20 망령 「바로 할건 바로 해」(노트 807 의 3 · 6 · 9 · 10 · 11 · 12 · 1번): 대부분 있던 구문으로 적었고, 없던 조건 하나만 여기에. */
  MORE_IF_CONDS.push([/^이 카드 토큰 딱 (\d+)$/, (found) => ({ kind: 'tokensExactly', want: true, count: Number(found[1]) })]);
  /* 12-24 01:40 망령 「'조사자에 할당된 공포'만 계산하고 자산에 할당된 공포는 계산하면 안 됨」(검은 바람에 맞서서). */
  MORE_IF_CONDS.push([/^이번 라운드 조사자 공포 남음$/, () => ({ kind: 'roundHorrorKept', want: true })]);
