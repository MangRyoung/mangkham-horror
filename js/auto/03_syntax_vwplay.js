  /* ── 조각 03_syntax_vwplay.js — 플레이어 카드의 「내는 조건」 줄(실행 room/state 079999_zzzzzzzzzplay) ── */
  SYNTAX.push([
    /^내는 조건 「([^」]+)」: (.+)$/,
    'playIf',
    (found) => ({ why: found[1], conds: found[2].split('; ').map((text) => readTable(IF_CONDS, text)) }),
    ['「…할 때만 낼 수 있다」 — 안 맞으면 못 내게 하고 까닭을 띄움', '내는 조건 「판정 난이도가 0일 때만」: 난이도 0'],
  ]);
