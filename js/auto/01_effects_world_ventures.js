  /* ── 조각 01_effects_world_ventures.js — 펴면 판이 비어 있던 시나리오 넷(한탕과 허탕의 카드놀이 · 루가루의 걸음 · 광기의 미궁의 막 준비)의 일 ── */
  /* 12-22 10:50 망령 「차례대로 전부」: 실행은 room/state 079999_ventures. 「패」 = 조우 덱 맨 위에서 버려 게임 아이콘(♥4 · ♣Q …)을 보는 카드들. */
  EFFECTS.push(
    [
      /^패 (\d+)장(?: 다시 (\d+))?: (.+)$/,
      'deal',
      (found) => ({ count: Number(found[1]), redo: Number(found[2] || 0), effects: parseLinked(found[3]) }),
      [
        '조우 덱 맨 위 n장의 게임 아이콘을 보고(「다시 1」 = 멀리건 한 번) 「만약 패 …」로 가른다',
        '패 5장 다시 1: {만약 패 연속 또는 같은 랭크 3: 자원 +5}',
      ],
    ],
    [
      /^패 부르기 (\S+): (.+)$/,
      'dealCall',
      (found) => ({ words: found[1].split('|').map((word) => word.replace(/_/g, ' ')), effects: parseLinked(found[2]) }),
      ['패를 보기 전에 하나를 대기(「만약 패 부른 대로」)', '패 부르기 빨강|검정: 패 1장: {만약 패 부른 대로: 자원 +5}'],
    ],
    [
      /^이름 적 장소로 (\S+) (.+)$/,
      'namedWalk',
      (found) => ({ codes: found[1].split('|'), rules: placeRules(found[2]) }),
      ['판의 그 적을 고르는 말에 맞는 장소로(여럿이면 고름)', '이름 적 장소로 81028 단서 적은 특성 아닌 Bayou'],
    ],
    [
      /^이 적 단계 피해 (\d+)(인원)? 닿으면: (.+)$/,
      'phaseHurt',
      (found) => ({ count: Number(found[1]), per: Boolean(found[2]), effects: parseLinked(found[3]) }),
      [
        '이번 단계에 이 적이 받은 피해가 그 수에 닿는 순간 한 번(「이 적 피해 뒤」에)',
        '이 적 단계 피해 1인원 닿으면: 이름 적 장소로 81028 모두에게서 먼',
      ],
    ],
    [
      /^어디서든 조종 (\S+)$/,
      'controlAnywhere',
      (found) => ({ code: found[1] }),
      ['어디에 있든 그 카드를 내 플레이 영역으로', '어디서든 조종 88045'],
    ],
    [
      /^패 더미 (\S+): (.+)$/,
      'dealPile',
      (found) => ({ name: found[1], effects: parseLinked(found[2]) }),
      [
        '그 더미 맨 위 카드를 뽑아 아이콘을 보고 「만약 패 아이콘 ♥K」로 가른다(뽑은 카드는 게임에서 뺌)',
        '패 더미 가능성: {만약 패 아이콘 ♦J: 자원 +10}',
      ],
    ],
    [
      /^무작위로 하나: (.+)$/,
      'randomOf',
      (found) => ({ options: splitOut(found[1], ' | ').map((text) => failOption(text)) }),
      ['적힌 일 가운데 하나를 무작위로', '무작위로 하나: {판 일: 주요사건 옆에 놓기 88025} | {판 일: 주요사건 옆에 놓기 88026}'],
    ],
  );
  MORE_IF_CONDS.push(
    [/^패 (.+)$/, (found) => ({ kind: 'dealt', want: true, tests: found[1].split(' 또는 ') })],
    [/^이름 적 체력 다함 (\S+)$/, (found) => ({ kind: 'foeSpent', want: true, codes: found[1].split('|') })],
    [/^가까이 적 있음$/, () => ({ kind: 'foeClose', want: true })],
  );
