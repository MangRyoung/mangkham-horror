  /* ── 조각 03_syntax_vtsface.js — 주요사건 · 목적 뒷면이 판을 바꾸는 세팅 일(실행 room/state 079999_zzzzzzface) ── */
  /* 12-23 09:35 망령 「아직 손으로 하는 것 … 뒷면과 토큰 몇 장 … 마저 하다」. */
  SYNTAX.push(
    [
      /^세팅: 복수로 치기 (\S+) (\d+)$/,
      'step',
      (found) => ({ op: 'avenge', codes: found[1].split('|'), count: Number(found[2]) }),
      ['이 카드는 승점 더미에서 복수 n으로 침', '세팅: 복수로 치기 04057 1'],
    ],
    [
      /^세팅: 거기서 맡기기 (\S+) @ (\S+)(?: 붙여 (\S+))?$/,
      'step',
      (found) => ({ op: 'giveThere', codes: found[1].split('|'), places: found[2].split('|'), wear: found[3] || '' }),
      [
        '그 장소에 있는 조사자 하나가 그 카드를 조종(여럿이면 대표가 고름 — 「붙여 <번호>」면 따로 둔 그 카드를 거기에 붙임)',
        '세팅: 거기서 맡기기 04061 @ 04068',
      ],
    ],
    [
      /^세팅: 거기서 하나 @ (\S+): (.+)$/,
      'step',
      (found) => ({ op: 'thereDo', places: found[1].split('|'), effects: parseLinked(found[2]) }),
      ['그 장소에 있는 조사자 하나를 골라 그 조사자가 하는 일', '세팅: 거기서 하나 @ 50012: 판정 의지 4'],
    ],
    [
      /^세팅: 시대 바꾸기 (\S+) → (\S+) 더미 (\S+)( 단서 없는 곳만)?$/,
      'step',
      (found) => ({ op: 'eraShift', from: found[1], base: found[2], name: found[3], bare: Boolean(found[4]) }),
      [
        '그 특성의 장소를 승점 더미로 옮기고, 바탕 장소마다 같은 기호의 장소를 더미에서 찾아 그 자리에',
        '세팅: 시대 바꾸기 Tenochtitlán → Present-Day 더미 탐사',
      ],
    ],
    [
      /^세팅: 파멸 차례로 한 줄 (\S+) … (\S+)$/,
      'step',
      (found) => ({ op: 'lineUp', left: found[1], right: found[2] }),
      ['두 장소를 양 끝에, 나머지를 파멸이 적은 곳부터 왼쪽에서 한 줄로', '세팅: 파멸 차례로 한 줄 04068 … 04060'],
    ],
    [
      /^세팅: 놓인 카드 옮기기 (\S+) @ (단서최다|무작위:\S+|\S+)$/,
      'step',
      (found) => ({ op: 'laidTo', codes: found[1].split('|'), where: found[2] }),
      ['아무도 조종하지 않는 이야기 자산을 그 장소로(따로 둔 카드면 거기에 놓기)', '세팅: 놓인 카드 옮기기 04256 @ 단서최다'],
    ],
    [
      /^세팅: 버린 더미 특성 재앙 (\S+) 더미 (\S+)에 섞기( 인원)?$/,
      'step',
      (found) => ({ op: 'discardToPile', trait: found[1], name: found[2], each: Boolean(found[3]) }),
      ['조우 버린 더미 맨 위의 그 특성 재앙을(인원 = 조사자마다 한 장) 시나리오 더미에', '세팅: 버린 더미 특성 재앙 Hex 더미 탐사에 섞기 인원'],
    ],
  );
