  /* ── 조각 03_syntax_vtsface4.js — 2장(아컴의 불꽃 · 피의 강) · 돌아온 · 외전 뒷면의 일(실행 room/state 079999_zzzzzzface4) ── */
  /* 12-23 09:35 망령 「뒷면과 토큰 몇 장 … 마저 하다」. */
  SYNTAX.push(
    [
      /^세팅: 따로 둔 사본 모두 조우 덱에 섞기 (\S+)$/,
      'step',
      (found) => ({ op: 'asideCopiesIn', codes: codesIn(found[1]) }),
      ['따로 둔 그 카드를 몇 장이든 모두 조우 덱에', '세팅: 따로 둔 사본 모두 조우 덱에 섞기 12129'],
    ],
    [
      /^세팅: 승점 카드마다 적 출현 (\S+) → (\S+)(?: 모자라면 (\S+))?$/,
      'step',
      (found) => ({ op: 'scoredBrood', trait: found[1], codes: codesIn(found[2]), token: found[3] || '' }),
      [
        '승점 더미의 그 특성 카드마다 따로 둔 적 하나를 조사자가 가장 많은 장소에 소진된 채(모자란 만큼 주머니에 그 토큰)',
        '세팅: 승점 카드마다 적 출현 Ally|Civilian|Cultist → 13091|13103 모자라면 blood',
      ],
    ],
    [
      /^세팅: 특성 적 찾아 승점 더미로 (\S+) (\d+)(?: 어려우면 (\d+))?$/,
      'step',
      (found) => ({ op: 'foesScored', trait: found[1], count: Number(found[2]), hard: Number(found[3] || found[2]) }),
      ['조우 덱 · 버린 더미 · 판에서 그 특성 적 n장을 골라 승점 더미로', '세팅: 특성 적 찾아 승점 더미로 Civilian 1 어려우면 2'],
    ],
    [
      /^세팅: 특성 적 찾아 흩어 출현 (\S+) (\d+)(인원)?$/,
      'step',
      (found) => ({ op: 'foesApart', trait: found[1], count: Number(found[2]), perInvestigator: Boolean(found[3]) }),
      ['조우 덱 · 버린 더미의 그 특성 적 n장을 서로 다른 장소(되도록 조사자 없는 곳)에', '세팅: 특성 적 찾아 흩어 출현 Civilian 1인원'],
    ],
    [
      /^세팅: 특성 장소 단서 비우기 (\S+)$/,
      'step',
      (found) => ({ op: 'traitPlacesDry', trait: found[1] }),
      ['그 특성 장소의 단서를 모두 치우기', '세팅: 특성 장소 단서 비우기 Cairo'],
    ],
    [
      /^세팅: 더미 (\S+) 재앙 조우 덱으로$/,
      'step',
      (found) => ({ op: 'pileTrapsBack', name: found[1] }),
      ['그 더미에 든 재앙을 조우 덱으로 돌려놓기', '세팅: 더미 탐사 재앙 조우 덱으로'],
    ],
    [
      /^세팅: 더미 (\S+)에 조우 덱에서 하나씩 (\S+)$/,
      'step',
      (found) => ({ op: 'oneEachToPile', name: found[1], codes: codesIn(found[2]) }),
      ['조우 덱 · 버린 더미에서 그 카드를 한 장씩 찾아 더미에 섞기', '세팅: 더미 탐사에 조우 덱에서 하나씩 83049|83050'],
    ],
    [
      /^세팅: 특성 적 모두 더미 (\S+?)(?:으로|로) (\S+)$/,
      'step',
      (found) => ({ op: 'foesToPile', name: found[1], trait: found[2] }),
      ['판의 그 특성 적을 모두(교전 중이어도) 더미로', '세팅: 특성 적 모두 더미 형제단으로 Brotherhood'],
    ],
    [
      /^세팅: 더미 (\S+) 적 하나씩 교전 나머지 먼 곳 (\S+)$/,
      'step',
      (found) => ({ op: 'pileFoesOut', name: found[1], from: codesIn(found[2]) }),
      [
        '차례대로 더미의 무작위 적 하나씩 교전한 채, 남은 것은 그 장소에서 가장 먼 빈 장소에 하나씩',
        '세팅: 더미 형제단 적 하나씩 교전 나머지 먼 곳 83037',
      ],
    ],
    [
      /^세팅: 승점 더미에서 하나 게임에서 빼기 (\S+)(?: 먼저 (\S+))?$/,
      'step',
      (found) => ({ op: 'scoredGone', trait: found[1], first: codesIn(found[2]) }),
      ['승점 더미의 그 특성 카드 하나(적힌 카드가 있으면 그것)를 빼기', '세팅: 승점 더미에서 하나 게임에서 빼기 Cultist 먼저 90033b'],
    ],
    [
      /^세팅: 피해만큼 적 부르기 (\S+): (\S+) @ (\S+)$/,
      'step',
      (found) => ({ op: 'heartBrood', codes: codesIn(found[1]), trait: found[2], places: found[3] }),
      [
        '그 적을 피해(X)를 치우고 따로 둔 뒤, 체력 합이 X 이상이 될 때까지 조우 덱을 버려 나온 그 특성 적들을 서로 다른 특성 장소에',
        '세팅: 피해만큼 적 부르기 85043: Manifold @ Oozified',
      ],
    ],
    [
      /^세팅: 자산 따라 적 출현 (\S+) @ (\S+) 더미 (\S+)$/,
      'step',
      (found) => ({ op: 'foeAtWitness', codes: codesIn(found[1]), trait: found[2], name: found[3] }),
      [
        '모든 조사자에게서 가장 먼 그 특성 자산의 장소에 그 적을(판에 있으면 옮김) — 없으면 더미에서 그 자산이 나올 때까지 공개',
        '세팅: 자산 따라 적 출현 73053a @ Witness 더미 실마리',
      ],
    ],
    [
      /^세팅: 장소 바꿔 놓기 (\S+) → (\S+)$/,
      'step',
      (found) => ({ op: 'placeSwapped', from: codesIn(found[1]), to: codesIn(found[2]) }),
      ['판의 그 장소를 따로 둔 다른 카드로(토큰 · 붙은 카드 · 조사자 그대로)', '세팅: 장소 바꿔 놓기 73030 → 73031'],
    ],
    [
      /^세팅: 따로 둔 적 하나 더미 (\S+)에 섞기 (\S+)( 다 떨어지면 주요사건 다음)?$/,
      'step',
      (found) => ({ op: 'oneAsideToPile', name: found[1], trait: found[2], ends: Boolean(found[3]) }),
      [
        '따로 둔 그 특성 적 하나를 무작위로 더미에 섞기(더 없으면 주요사건을 넘김)',
        '세팅: 따로 둔 적 하나 더미 실마리에 섞기 Monster 다 떨어지면 주요사건 다음',
      ],
    ],
    [
      /^세팅: 판의 적 봉인 모두 풀기$/,
      'step',
      () => ({ op: 'foeSealsFree' }),
      ['판의 적에 봉인된 토큰을 모두 주머니로', '세팅: 판의 적 봉인 모두 풀기'],
    ],
    [
      /^세팅: 단면 장소 모두 더미 (\S+)에 넣기$/,
      'step',
      (found) => ({ op: 'flatPlacesToPile', name: found[1] }),
      ['판의 뒷면 없는 장소를 모두 더미로(거기 있던 적은 버림)', '세팅: 단면 장소 모두 더미 탐사에 넣기'],
    ],
    [
      /^세팅: 더미 (\S+)에 (.+)만큼 더하기 (\S+)$/,
      'step',
      (found) => ({ op: 'copiesToPile', name: found[1], count: found[2], codes: codesIn(found[3]) }),
      ['따로 둔 그 카드를 셈만큼 더미로', '세팅: 더미 탐사에 복수 점수만큼 더하기 04083'],
    ],
  );
