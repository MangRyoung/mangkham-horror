  /* ── 조각 03_syntax_vspin.js — 도중 막간 뒤의 판 갈아 놓기 · 안내 답 미리 채우기(실행 room/state 079999_zzzturns) ── */
  /* 12-23 03:34 망령 「시나리오 특수 기믹 있는거 그 외 있으면 정비 해두고」. 칸은 「줄,칸」. */
  const pairList = (text) => text.split('|').map((part) => part.split('='));

  SYNTAX.push(
    [
      /^세팅: 장소 자리 (\S+)( 나머지 빼기)?$/,
      'step',
      (found) => ({
        op: 'placeCells',
        cells: pairList(found[1]).map(([code, cell]) => ({ code, cell: cell.split(',').map(Number) })),
        rest: Boolean(found[2]),
      }),
      ['그 장소들을 적힌 칸으로(판에 없으면 꺼내서) — 「나머지 빼기」는 다른 장소를 모두 걷음', '세팅: 장소 자리 11569=0,1|11570=1,0 나머지 빼기'],
    ],
    [
      /^세팅: 거미줄 고리 (\S+)$/,
      'step',
      (found) => ({ op: 'webRing', name: found[1] }),
      ['맨 아래 장소만 남겨 맨 위로 올리고, 더미에서 무작위 일곱 장으로 고리를 두른다', '세팅: 거미줄 고리 거대한_거미줄'],
    ],
    [
      /^세팅: 더미 (\S+) 밝히기: 단서 \+(\S+), 밑에 (\S+), 이름표 (\S+)$/,
      'step',
      (found) => ({ op: 'openAnswer', name: found[1], clues: found[2], under: found[3], tag: found[4] }),
      [
        '더미에 숨겨 둔 장소와 적을 판에(단서를 더하고, 카드를 그 장소에, 적은 폭로 없이)',
        '세팅: 더미 해답 밝히기: 단서 +1인원, 밑에 07083, 이름표 납치범',
      ],
    ],
    [
      /^세팅: 장소의 조사자마다 @ (\S+): (.+)$/,
      'step',
      (found) => ({ op: 'eachThere', places: found[1].split('|'), effects: parseLinked(found[2]) }),
      ['그 장소(나 그 적이 있는 장소)의 조사자마다 하는 일', '세팅: 장소의 조사자마다 @ 08608: 공포 +1'],
    ],
    [
      /^세팅: 자산에 붙이기 (\S+) @ (\S+)$/,
      'step',
      (found) => ({ op: 'attachAsset', codes: found[1].split('|'), hosts: found[2].split('|') }),
      ['따로 둔 카드를 플레이 중인 그 자산에', '세팅: 자산에 붙이기 09634a @ 09625b'],
    ],
    [
      /^세팅: 표시 치우기 빼고 (\S+)$/,
      'step',
      (found) => ({ op: 'clearMarks', places: found[1].split('|') }),
      ['그 장소(나 그 적이 있는 장소) 말고는 장소의 표시를 모두 치움', '세팅: 표시 치우기 빼고 09563'],
    ],
    [
      /^세팅: 특성 적 모아 장소 밑에 (\S+) @ (\S+)$/,
      'step',
      (found) => ({ op: 'gatherUnder', trait: found[1], places: found[2].split('|') }),
      ['약점이 아닌 그 특성 적을 어디서든(판 · 조우 덱 · 승점 더미) 모아 섞어 그 장소 밑에', '세팅: 특성 적 모아 장소 밑에 Cultist @ 11567'],
    ],
    [
      /^세팅: 카드 무리 하나 고르기 (\S+) = (\S+)(?: 손님 (\S+))?$/,
      'step',
      (found) => ({
        op: 'oneGroup',
        name: found[1],
        groups: found[2].split('|').map((group) => group.split('/').map((part) => part.split('+'))),
        pile: found[3] || '',
      }),
      [
        '무리 하나만 무작위로 그 이름의 더미에 남기고 다른 무리는 뺌(「/」 뒤는 고른 무리일 때 「손님」 더미에서 뺄 카드)',
        '세팅: 카드 무리 하나 고르기 경쟁자 = 71021+71022/71023|71027+71028/71029 손님 손님',
      ],
    ],
    [
      /^세팅: 더미 (\S+) 비우기$/,
      'step',
      (found) => ({ op: 'pileEmpty', name: found[1] }),
      ['그 더미에 남은 카드를 모두 게임에서 뺌', '세팅: 더미 버려진_탑 비우기'],
    ],
    [
      /^세팅: 놓인 카드 승점 더미로 (\S+)$/,
      'step',
      (found) => ({ op: 'laidToVictory', codes: found[1].split('|') }),
      ['장소에 놓인 그 카드들을 모두 승점 더미로', '세팅: 놓인 카드 승점 더미로 09653a|09653b'],
    ],
    [
      /^세팅: 잃은 대원의 조사자 (\S+): (.+)$/,
      'step',
      (found) => ({ op: 'lostHolder', code: found[1], effects: parseLinked(found[2]) }),
      ['막간에서 잃은 그 대원을 조종하던(없었으면 대표) 조사자가 하는 일', '세팅: 잃은 대원의 조사자 08715: 공포 +1'],
    ],
    [/^표시 이름: (.+)$/, 'markName', (found) => ({ name: found[1] }), ['이 시나리오에서 장소의 표시 토큰을 부르는 이름', '표시 이름: 표적']],
    /* 12-23 09:35 「토큰 몇 장」 — 기억을 두고 겨루기(나쁜 피). 실행 079999_zztally. */
    [
      /^표시 토큰 합: (\d+) (\S+) (\S+)$/,
      'markTally',
      (found) => ({ limit: Number(found[1]), code: found[2], counter: found[3] }),
      [
        '장소에 놓인 혼돈 토큰의 합(부호 무시)이 그만큼이면 토큰을 주머니로 돌리고 그 장소의 표시를 그 적의 수치로',
        '표시 토큰 합: 6 90023 엘스페스_기억',
      ],
    ],
    [
      /^세팅: 탐사 성공마다 조우 덱 위 카드 섞기$/,
      'step',
      () => ({ op: 'exploreFeeds' }),
      ['이 시나리오 동안 탐사에 성공할 때마다 조우 덱 맨 위 카드를 탐사 덱에', '세팅: 탐사 성공마다 조우 덱 위 카드 섞기'],
    ],
    /* 막간 · 준비 안내의 물음 가운데 탁자가 아는 답(숨겨 둔 카드 · 지금 주요사건 …)을 미리 골라 둔다. 막간 id 자리의 「준비」는 펴기 전 안내. */
    [
      /^안내 답 (\S+) (\S+): (.+)$/,
      'guideAnswer',
      (found) => ({ aside: found[1], ask: found[2], picks: pairsWithGuard(found[3]) }),
      ['안내의 물음에서 조건이 맞는 답을 미리 고름', '안내 답 raw_deal raw_deal_ask_agenda: one=[주요사건 1] | two=[주요사건 2]'],
    ],
    [
      /^안내 수 (\S+) (\S+): (.+)$/,
      'guideCount',
      (found) => ({ aside: found[1], ask: found[2], picks: countsWithGuard(found[3]) }),
      ['안내의 수를 적는 물음에 탁자가 센 수를 미리 넣음(「결말」 = 끝내기 창)', '안내 수 결말 ask_guest_assets_controlled: 팀 자산 Guest'],
    ],
  );

  /* 「[조건] 셈」들을 「 | 」로 — 셈은 카드 줄의 「셈 …」과 같은 말. */
  function countsWithGuard(text) {
    return text.split(' | ').map((part) => {
      const found = part.match(/^((?:\[[^\]]+\] )*)(.+)$/);
      return { when: found[1].trim(), word: found[2] };
    });
  }

  /* 「답=[조건]」들을 「 | 」로 — 조건은 세팅 일 앞에 붙이는 것과 같다. */
  function pairsWithGuard(text) {
    return text.split(' | ').map((part) => {
      const at = part.indexOf('=');
      return { answer: part.slice(0, at), when: part.slice(at + 1) };
    });
  }
