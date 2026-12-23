  /* ── 조각 01_effects_world_zzzzzzlast.js — 「참고」로만 알리던 카드들의 일 · 조건(실행 room/state 079999_zzzzzzzzlast) ── */
  /* 12-23 망령 「손으로 남은거 못해본 것 다 해봐」: 카드 창에 글로만 적어 두던 조우 카드의 나머지. */
  EFFECTS.push(
    [
      /^뽑은 토큰을 주머니의 토큰으로 보기$/,
      'tokenAsAny',
      () => ({}),
      ['뽑은 토큰을 주머니에 있는 다른 토큰 하나로 치기(고르기)', '뽑은 토큰을 주머니의 토큰으로 보기'],
    ],
    [
      /^라운드까지 순환 난이도 ([+-]\d+)$/,
      'circleHard',
      (found) => ({ by: Number(found[1]) }),
      ['이번 라운드의 「순환」 판정 난이도', '라운드까지 순환 난이도 +2'],
    ],
    [
      /^이번 라운드 다음 이동 행동 \+(\d+)$/,
      'nextMoveToll',
      (found) => ({ by: Number(found[1]) }),
      ['이번 라운드의 다음 이동에 행동을 더', '이번 라운드 다음 이동 행동 +1'],
    ],
  );
  MORE_IF_CONDS.push(
    [/^방금 장소 카드 (\S+)$/, (found) => ({ kind: 'eventPlaceIs', want: true, codes: found[1].split('|') })],
    [/^어디든 지님 (\S+)$/, (found) => ({ kind: 'keepsCard', want: true, codes: found[1].split('|') })],
  );
