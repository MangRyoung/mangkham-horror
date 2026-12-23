  /* ── 조각 01_effects_world_zzzzzzglyph.js — 가라앉은 도시의 외계 상형문자(실행 room/state 079999_zzzzzzzzzglyph) ── */
  /* 12-23 망령 「손으로 남은거 못해본 것 다 해봐」: 게임 중에 푼 상형문자가 기록지의 「외계 상형문자」 칸으로 가지 않아 뒤 시나리오가 푼 수를 못 세던 것. */
  EFFECTS.push([
    /^상형문자 ([a-z]) (\S+)$/,
    'glyphFound',
    (found) => ({ letter: found[1], word: found[2] }),
    ['상형문자 하나를 해독 — 푼 수가 오르고 끝낼 때 기록지 칸에', '상형문자 w 기생충'],
  ]);
  MORE_IF_CONDS.push([
    /^해독한 상형문자 (\S+) 가운데 (\d+) 이상$/,
    (found) => ({ kind: 'glyphsOf', want: true, words: found[1].split('|'), count: Number(found[2]) }),
  ]);
  WORLD_EVENTS.push('상형문자');
