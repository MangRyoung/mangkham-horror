  /* ── 조각 01_effects_world_zyspace.js — 검은 옥좌 앞에: 고른 칸에 우주 장소 놓기(실행 room/state 079999_zzspace) ── */
  MORE_IF_CONDS.push([/^플레이 중 아님 (\S+)$/, (found) => ({ kind: 'inMyPlay', want: false, codes: found[1].split('|') })]);
