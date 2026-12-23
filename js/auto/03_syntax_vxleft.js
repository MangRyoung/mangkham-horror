  /* ── 조각 03_syntax_vxleft.js — 이 장소에서 두 더미를 이어 놓는 세팅 일(실행 room/state 079999_zzzzzzzzzzzzleft) ── */
  SYNTAX.push([
    /^세팅: 더미 (\S+) (1|2)장 @ (\S+) 이어서 더미 (\S+) 1장$/,
    'step',
    (found) => ({ op: 'tunnelOn', first: found[1], count: Number(found[2]), code: found[3], next: found[4] }),
    [
      '이 장소 옆에 첫 더미의 장소를(둘이면 서로 떨어지게) 놓고, 놓은 곳 모두와 맞닿는 칸에 둘째 더미의 장소를',
      '세팅: 더미 조수_터널 2장 @ 여기 이어서 더미 미지의_심연 1장',
    ],
  ]);
