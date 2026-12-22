  /* ── 조각 01_effects_world_zseal.js — 봉인 · 축복/저주 카드의 일(실행 room/state 0794_seals) ── */
  /* 12-22 22:12 망령 「축복이나 저주 같은 토큰 봉인류도 검토」: 판정에서 나온 토큰을 봉인 · 봉인까지 세고 치르기 · 조사자에 봉인. */
  EFFECTS.push(
    [
      /^나온 토큰 봉인 (\S+?)( 하나)?$/,
      'sealShown',
      (found) => ({ tokens: found[1] === '아무거나' ? null : found[1].split('|'), one: Boolean(found[2]) }),
      ['이 판정에서 나온(나올) 그 토큰을, 판정이 끝날 때 주머니 대신 이 카드에 봉인', '연 뒤 {나온 토큰 봉인 0}'],
    ],
    [
      /^주머니나 봉인 -(\S+) (\d+)개$/,
      'bagOrSealed',
      (found) => ({ token: found[1], count: Number(found[2]) }),
      ['주머니에서 먼저, 모자라면 판의 카드에 봉인된 것까지 그 토큰을 없애기', '주머니나 봉인 -bless 5개'],
    ],
    [
      /^봉인 -(\S+) (\d+)개$/,
      'sealedGone',
      (found) => ({ token: found[1], count: Number(found[2]) }),
      ['이 카드에 봉인된 그 토큰을 주머니로 풀지 않고 없애기', '봉인 -bless 3개'],
    ],
    [
      /^같은 장소 조사자에 (\S+) 봉인$/,
      'sealOnSeat',
      (found) => ({ token: found[1] }),
      ['그 토큰이 봉인되지 않은 같은 장소의 조사자를 골라 봉인', '같은 장소 조사자에 bless 봉인'],
    ],
    [
      /^주머니에서 골라 공개 최대 (\d) (\S+)$/,
      'showPicked',
      (found) => ({ most: Number(found[1]), tokens: found[2].split('|') }),
      ['주머니에서 골라 이 판정에 공개만 하고 효과는 무시', '주머니에서 골라 공개 최대 2 bless|curse'],
    ],
    [
      /^고대 표식 이 카드에 봉인( 없으면 가장 큰 수)?$/,
      'sealElderHere',
      (found) => ({ orBest: Boolean(found[1]) }),
      ['고대 표식 토큰을 어디에 있든 찾아 이 카드에 봉인', '고대 표식 이 카드에 봉인 없으면 가장 큰 수'],
    ],
    [
      /^고른 적의 피해를 같은 장소 적에게$/,
      'foeDamageOn',
      () => ({}),
      ['고른 적의 피해 수치만큼, 그 장소의 적을 골라 피해(공격이 아님)', '적 고르기 여기 정예 빼고: 고른 적의 피해를 같은 장소 적에게'],
    ],
  );
  WORLD_EVENTS.push('피 봉인', '주요목적 넘어감');
