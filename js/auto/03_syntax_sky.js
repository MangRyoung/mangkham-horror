  /* ── 조각 03_syntax_sky.js — 흑요석 협곡의 개활지 · 바람(실행 room/state 0772_sky) ── */
  /* 12-23 03:34 망령 「시나리오 특수 기믹 있는거 그 외 있으면 정비 해두고」. */
  SYNTAX.push(
    [
      /^세팅: 개활지 카드 (\d+)$/,
      'step',
      (found) => ({ op: 'skySpare', count: Number(found[1]) }),
      ['개활지로 쓰려고 따로 둔 조우 카드 장수', '세팅: 개활지 카드 14'],
    ],
    [
      /^세팅: 개활지 판 (\S+) (-?\d+),(-?\d+) (\d+)줄 (\d+)칸: (\S+)$/,
      'step',
      (found) => ({
        op: 'skyGrid',
        pile: found[1],
        row: Number(found[2]),
        col: Number(found[3]),
        rows: Number(found[4]),
        cols: Number(found[5]),
        cells: found[6].split('|').map((cell) => cell.split(',').map(Number)),
      }),
      ['왼쪽 위 칸부터 그 크기의 판 — 적힌 칸은 개활지, 나머지 빈칸은 더미 맨 밑에서', '세팅: 개활지 판 정상 3,1 3줄 4칸: 3,2|4,1|4,3|5,2'],
    ],
    [
      /^세팅: 더미 (\S+) 위 (\d+)장에 남은 개활지와 섞기 (\S+)$/,
      'step',
      (found) => ({ op: 'skyRest', pile: found[1], count: Number(found[2]), codes: found[3].split('|') }),
      ['적힌 장소와 남은 개활지를 모두 더미 맨 위 몇 장에 섞기', '세팅: 더미 정상 위 5장에 남은 개활지와 섞기 11660|11652'],
    ],
    [/^밀리지 않음$/, 'staysPut', () => ({}), ['가로줄이 밀려도 그 자리에 남는 장소', '밀리지 않음']],
    [
      /^바람: (줄 밀기 (\S+) (왼쪽|오른쪽).*)$/,
      'wind',
      (found) => ({ effects: parseLinked(found[1]), rows: found[2].split('|').map(Number), way: found[3] }),
      ['바람 카드 — 「지금 바람 불기」가 하는 일(판에 화살표로 보임)', '바람: 줄 밀기 2|4 오른쪽'],
    ],
  );
