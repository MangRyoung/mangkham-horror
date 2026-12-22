  /* ── 조각 03_syntax_road.js — 공포의 추격전: 앞으로 이어지는 도로 · 차에 나눠 타기(실행 room/state 079999_zzroad) ── */
  /* 12-23 03:34 망령 「시나리오 특수 기믹 있는거 그 외 있으면 정비 해두고」. */
  SYNTAX.push(
    [
      /^세팅: 앞 열에 놓기 (\d+) 더미 (\S+) 나머지 (\S+) @ (\S+)$/,
      'step',
      (found) => ({ op: 'laneAhead', count: Number(found[1]), name: found[2], filler: found[3], places: [found[4]] }),
      ['그 장소 앞이 비어 있으면 앞 열에 더미 맨 위 1장 + 나머지 카드로 n곳(섞어서)', '세팅: 앞 열에 놓기 2 더미 도로 나머지 07210 @ 여기'],
    ],
    [
      /^세팅: 탑승물에 나눠 타기 (\S+)( 고르게)?$/,
      'step',
      (found) => ({ op: 'boardFleet', codes: found[1].split('|'), even: Boolean(found[2]) }),
      ['맨 앞 장소에 탑승물을 놓고 조사자를 자리 차례대로 태우기(안 쓰는 것은 게임에서 빼기)', '세팅: 탑승물에 나눠 타기 07211a|07212a 고르게'],
    ],
    [
      /^세팅: 인원마다 ([\d|]+)번: (.+)$/,
      'step',
      (found) => ({ op: 'perHeads', times: found[1].split('|').map(Number), does: found[2] }),
      ['조사자 1 · 2 · 3 · 4명일 때 몇 번 할지', '세팅: 인원마다 0|1|1|2번: 찾아 적 출현 Vehicle @ 가장왼쪽'],
    ],
    [/^세팅: 달리는 탑승물 멈추기$/, 'step', () => ({ op: 'stopFleet' }), ['달리는 탑승물을 모두 멈춘 면으로', '세팅: 달리는 탑승물 멈추기']],
  );
