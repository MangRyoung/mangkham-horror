  /* ── 조각 03_syntax_space.js — 검은 옥좌 앞에: 텅 빈 공간 · 우주 장소의 자리 · 주요목적마다 판 새로 짜기(실행 room/state 079999_zzspace) ── */
  /* 12-23 03:34 망령 「시나리오 특수 기믹 있는거 그 외 있으면 정비 해두고」. */
  const cellList = (text) => text.split(' ').map((cell) => cell.split(',').map(Number));

  /* 우주 장소를 놓을 자리 하나: 어느 장소 옆의 어느 쪽인지, 치를 것, 빈 공간 위에만 놓는지. */
  const COSMOS_WAY = /^(여기|맨 위|맨 아래|맨 왼쪽|공개된 곳) (위|아래|왼쪽|오른쪽|사방|(\d\S*) 쪽)( 빈 공간만)?(?: 대가 (.+))?$/;

  function cosmosWay(text) {
    const found = COSMOS_WAY.exec(text) || [];
    return {
      from: found[1],
      way: found[3] ? '쪽' : found[2],
      code: found[3] || '',
      gapOnly: Boolean(found[4]),
      price: found[5] || '',
    };
  }

  SYNTAX.push(
    [
      /^세팅: 텅 빈 공간 놓기 ((?:-?\d+,-?\d+ ?)+)$/,
      'step',
      (found) => ({ op: 'gapsLaid', cells: cellList(found[1].trim()) }),
      ['차례인(없으면 대표) 조사자 덱 맨 위 카드를 덮어 그 칸마다 텅 빈 공간으로', '세팅: 텅 빈 공간 놓기 0,0 0,1'],
    ],
    [
      /^세팅: 우주 판 새로 짜기 (\S+)만 남기고 (\S+) 빼기: (\S+) 더하기 더미 (\S+) 위 (\d+)장 @ ([-\d, ]+) 빈 ([-\d, ]+)$/,
      'step',
      (found) => ({
        op: 'cosmosRelaid',
        keep: found[1],
        drop: found[2],
        add: found[3],
        pile: found[4],
        count: Number(found[5]),
        cells: cellList(found[6]),
        gaps: cellList(found[7]),
      }),
      [
        '남길 장소에서 떨어진 칸들(줄,칸)에 섞어 놓기 — 다른 장소의 조사자는 사망, 적은 조우 덱 맨 위 5장에',
        '세팅: 우주 판 새로 짜기 05333만 남기고 05332 빼기: 05334 더하기 더미 우주 위 2장 @ -2,1 0,2 2,1 빈 -1,0 0,1',
      ],
    ],
    [
      /^세팅: 주요사건 없이 파멸은 (\S+) 연결은 (\S+) 판 파멸 (\d+)이면 (R\d+)$/,
      'step',
      (found) => ({ op: 'agendaGone', foe: found[1], link: found[2], limit: Number(found[3]), end: found[4] }),
      [
        '주요사건 덱이 없어진 뒤: 놓일 파멸은 그 적에게, 판의 파멸도 그 적의 것으로 셈',
        '세팅: 주요사건 없이 파멸은 05346 연결은 05328 판 파멸 10이면 R1',
      ],
    ],
    [
      /^세팅: 장소 없이 적 놓기 (\S+)$/,
      'step',
      (found) => ({ op: 'foeApart', codes: found[1].split('|') }),
      ['판에 있지만 어느 장소에도 있지 않은 적(주요사건 옆)', '세팅: 장소 없이 적 놓기 05346'],
    ],
    [
      /^우주 자리: (.+)$/,
      'cosmosWays',
      (found) => ({ ways: found[1].split(' | ').map(cosmosWay) }),
      ['우주 덱에서 뽑아 놓을 때의 자리(판 위에서 칸을 누름)', '우주 자리: 여기 오른쪽 | 여기 사방 대가 자원 -2'],
    ],
    [
      /^우주 이동 대신: (.+)$/,
      'cosmosInstead',
      (found) => ({ text: found[1], effects: parseLinked(found[1]) }),
      ['놓은 뒤 그 장소로 이동하는 대신 고를 수 있는 일', '우주 이동 대신: 이름 적 파멸 +1 05346'],
    ],
    [
      /^넘길 때 파멸 남김: (적|장소|모두)$/,
      'doomKept',
      (found) => ({ on: found[1] }),
      ['이 주요사건이 넘어갈 때 치우지 않는 파멸', '넘길 때 파멸 남김: 적'],
    ],
    [/^파멸 남김$/, 'doomStays', () => ({}), ['주요사건이 넘어가도 이 적의 파멸은 남음', '파멸 남김']],
  );
