  /* ── 조각 01_effects_world_zzzzzzzknown.js — 탁자가 이미 아는 것을 묻지 않게 하는 조건 · 일(실행 room/state 079999_zzzzzzzzzzzzknown) ── */
  /* 12-23 망령 「손으로 남은거 못해본 것 다 해봐」: 「이번 라운드에 했음 / 안 했음」 · 「버린 더미에서 뽑았음」처럼 사람에게 되묻던 결정. */
  EFFECTS.push(
    [
      /^내 기억 ([^|]+)$/,
      'remember',
      (found) => ({ text: found[1], mine: true }),
      ['그 조사자가 했다고 이 시나리오 동안 기억하기(수치 칸 옆에 이름과 함께)', '내 기억 한잔했다'],
    ],
    [
      /^안내 항목 (\S+)$/,
      'guideEntry',
      (found) => ({ entry: found[1] }),
      ['캠페인 안내의 그 항목(서고 8 · 회상_II)을 판 위에 펴서 읽기', '안내 항목 8'],
    ],
    [
      /^기록지에 내 이름 \+ (.+?)(?: 칸 (\S+))?$/,
      'logMe',
      (found) => ({ text: found[1], key: found[2] || '' }),
      ['조사자 이름을 넣어 기록지에 적기(「칸」 = 캠페인 안내가 읽는 그 이름의 명단에도)', '기록지에 내 이름 + 은(는) 울타르의 율법을 어겼다'],
    ],
    /* 진행 기록(「갈림 판단」과 같은 조건)이 답을 알면 저절로 — 모르면 사람에게 묻는다. */
    [
      /^결정 판단 (\[[^\]]+\]): (.+)$/,
      'decideKnown',
      (found) => ({ when: sceneStep(found[1] + ' 알림: 물음'), options: splitOut(found[2], ' | ').map((text) => failOption(text)) }),
      ['진행 기록이 알면 저절로 고르는 두 갈래(맞으면 앞, 아니면 뒤)', '결정 판단 [기록 campaign_notes/x]: 「있음」 공포 +1 | 「없음」 무시: 없음'],
    ],
  );
  MORE_IF_CONDS.push(
    [/^내 기억함 (.+)$/, (found) => ({ kind: 'remembered', want: true, text: found[1], mine: true })],
    [/^이번 라운드 (전투|회피|조사) 성공함$/, (found) => ({ kind: 'wonRound', want: true, act: found[1] })],
    [/^이번 라운드 행동 (\S+) 함$/, (found) => ({ kind: 'actedRound', want: true, acts: found[1].split('|') })],
    [/^이번 라운드 이 카드 행동 씀$/, () => ({ kind: 'firedRound', want: true })],
    [/^조우 버린 더미에서 뽑음$/, () => ({ kind: 'dugUp', want: true })],
    [/^조우 버린 더미에 (\S+) 있음$/, (found) => ({ kind: 'encThrown', want: true, codes: found[1].split('|') })],
    [/^뽑은 조우 카드 특성 (\S+)$/, (found) => ({ kind: 'drawnTrait', want: true, traits: found[1].split('|') })],
    [/^정예 아닌 적 있음$/, () => ({ kind: 'plainFoe', want: true })],
    [/^판 자산 특성 (\S+) 있음$/, (found) => ({ kind: 'assetInPlay', want: true, traits: found[1].split('|') })],
    [/^주요목적 카드 (\S+)$/, (found) => ({ kind: 'actCard', want: true, codes: found[1].split('|') })],
    [/^쓰러뜨린 적 정예$/, () => ({ kind: 'felledElite', want: true })],
    [/^이어진 곳까지 특성 적 (\S+) 있음$/, (found) => ({ kind: 'traitFoeNear', want: true, traits: found[1].split('|') })],
    [/^행동 (첫째까지|첫째와 셋째 사이|셋째부터)$/, (found) => ({ kind: 'actSpan', want: true, span: found[1] })],
    [/^이어진 곳 사냥꾼 있음$/, () => ({ kind: 'huntersNext', want: true })],
    [/^방금 단서 냄$/, () => ({ kind: 'paidClue', want: true })],
    [/^방금 파멸 장 (\S+)$/, (found) => ({ kind: 'doomedThread', want: true, codes: found[1].split('|') })],
  );
