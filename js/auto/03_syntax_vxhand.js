  /* ── 조각 03_syntax_vxhand.js — 손에 있는 카드를 조건이 맞을 때 비용 없이 들이는 줄(실행 room/state 079999_zzzzzzzzzzplay2) ── */
  SYNTAX.push([
    /^손에서 들이기 「([^」]+)」: (.+)$/,
    'handPut',
    (found) => ({ why: found[1], conds: found[2].split('; ').map((text) => readTable(IF_CONDS, text)) }),
    ['판정이 끝난 바로 뒤 조건이 맞으면 손의 이 카드를 비용 없이 들일지 묻기', '손에서 들이기 「교섭 판정에 실패했어요 —」: 교섭 판정 실패함'],
  ]);

