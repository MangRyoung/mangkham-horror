  /* ── 조각 01_effects_world_zsky.js — 흑요석 협곡의 바람 · 개활지로 옮기는 일(실행 room/state 0772_sky) ── */
  EFFECTS.push(
    [
      /^줄 밀기 (\S+) (왼쪽|오른쪽)$/,
      'rowSlide',
      (found) => ({ rows: found[1].split('|').map(Number), way: found[2] }),
      ['개활지 판의 그 가로줄들을 한 칸 밀기', '줄 밀기 2|4 오른쪽'],
    ],
    [
      /^토큰 (\d+)개 보고 하나라도 (\S+): (.+)$/,
      'tokenAny',
      (found) => ({ count: Number(found[1]), tokens: tokenWords(found[2]), effects: parseLinked(found[3]) }),
      ['주머니에서 토큰을 보고, 그 토큰이 하나라도 있으면', '토큰 3개 보고 하나라도 나쁜기호: 줄 밀기 2|4 오른쪽'],
    ],
    [/^지금 바람 불기$/, 'windBlow', () => ({}), ['주요사건 옆 바람 카드의 일을 토큰 없이', '지금 바람 불기']],
    [
      /^이 장소 개활지(로 밀기|와 맞바꾸기 (\d+)칸)$/,
      'toSky',
      (found) => ({ swap: Boolean(found[2]), reach: Number(found[2] || 1) }),
      ['이 장소를 가까운 개활지 자리로', '이 장소 개활지로 밀기'],
    ],
    [/^이 장소 정상 더미 위로$/, 'skyDrop', () => ({}), ['이 장소를 정상 더미 맨 위로 버리기', '이 장소 정상 더미 위로']],
  );
