  /* ── 조각 03_syntax_gather.js — 준비: 혼돈 주머니를 보고 갈리는 조우 세트 · 따로 덱에 섞기 · 최소 단서(실행 room/state 079999_zzgather) ── */
  /* 12-23 03:34 망령 「시나리오 특수 기믹 있는거 그 외 있으면 정비 해두고」: 안내서의 준비 가운데 빠져 있던 것(경계 너머 · 영면). */
  function bagFork(text) {
    const [, token, count, does] = /^(?:(\S+) (\d+)|아니면): (.+)$/.exec(text) || [];
    return { token: token || '', count: Number(count || 0), steps: (does || '').split(' 그리고 ').map(sceneStep) };
  }

  SYNTAX.push(
    [
      /^세팅: 주머니 갈림 (\S+ \d+: .+)$/,
      'step',
      (found) => ({ op: 'bagFork', forks: found[1].split(' / ').map(bagFork) }),
      [
        '주머니에 그 토큰이 n개 이상이면 그 일 — 앞에서부터 처음 맞는 것 하나',
        '세팅: 주머니 갈림 cultist 2: 따로 둔 세트 조우 덱에 섞기 pentagram / 아니면: 따로 둔 세트 조우 덱에 섞기 venom',
      ],
    ],
    [
      /^세팅: 더미 (\S+) 따로 덱에 섞기 (.+)$/,
      'step',
      (found) => ({ op: 'pileToSide', name: found[1], side: found[2] }),
      ['그 이름의 따로 덱을 가진 조사자의 따로 덱에 더미를 섞기', '세팅: 더미 이단자 따로 덱에 섞기 영혼 덱'],
    ],
    [
      /^세팅: 단서 없는 장소 단서 (\d+)인원$/,
      'step',
      (found) => ({ op: 'leastClues', count: Number(found[1]) }),
      ['판의 장소마다 단서가 적어도 그만큼 되게', '세팅: 단서 없는 장소 단서 1인원'],
    ],
  );

  EFFECTS.push([
    /^따로 덱 맨 위 버리기 (.+)$/,
    'sideMill',
    (found) => ({ name: found[1] }),
    ['그 이름의 따로 덱(누구 것이든) 맨 위 카드를 버리기', '따로 덱 맨 위 버리기 영혼 덱'],
  ]);
