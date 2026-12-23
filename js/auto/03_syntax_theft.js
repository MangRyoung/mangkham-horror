  /* ── 조각 03_syntax_theft.js — 핏빛 그림자의 표적 · 시대에 없는 물건(실행 room/state 079999_zztheft) ── */
  /* 12-23 03:34 망령 「시나리오 특수 기믹 있는거 그 외 있으면 정비 해두고」: 알림 글로만 있던 준비와 뒷면. */
  SYNTAX.push(
    [
      /^세팅: 조사자 카드 두고 오기(?: 유일 (\S+))?(?: 카드 (\S+))?$/,
      'step',
      (found) => ({ op: 'leaveBehind', trait: found[1] || '', codes: found[2] ? found[2].split('|') : [] }),
      ['조사자의 덱 · 시작 손 · 플레이 영역에서 그 특성의 유일한 자산(또는 그 카드)을 따로 둔다', '세팅: 조사자 카드 두고 오기 유일 Item 카드 04032'],
    ],
    [
      new RegExp('^세팅: 그림자 (?:속으로|밖에 있으면) 되돌리기 (\\S+) @ (' + PLACE_RULES + ')$'),
      'step',
      (found) => ({ op: 'shadowBack', codes: found[1].split('|'), rules: placeRules(found[2]), onlyOut: found[0].includes('밖에 있으면') }),
      ['판이나 따로 둔 곳의 그 적을 그림자 속으로 보내고 은폐 카드를 맞는 장소에 고르게', '세팅: 그림자 속으로 되돌리기 09557 @ 모든 표시 있는'],
    ],
    [
      /^세팅: 표적 챙기기 (\S+) → (적|수치 \S+) (\d+)개면 (.+?) 아니면 (.+)$/,
      'step',
      (found) => ({
        op: 'loot',
        codes: found[1].split('|'),
        counter: found[2] === '적' ? '' : found[2].replace('수치 ', ''),
        enough: Number(found[3]),
        done: found[4].split(' 그리고 '),
        rest: found[5].split(' 그리고 '),
      }),
      [
        '그 적에게서 가장 가까운 표시 하나를 적(이나 수치)으로 옮기고, 모인 수에 따라 갈리는 일',
        '세팅: 표적 챙기기 09557 → 적 3개면 결말 R3 아니면 장 되돌리기 09547',
      ],
    ],
  );
