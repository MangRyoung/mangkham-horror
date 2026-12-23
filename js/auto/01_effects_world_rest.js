  /* ── 조각 01_effects_world_rest.js — 일의 표에 더하는 줄: 「손으로」로 남았던 선택지의 일(12-22 망령 「차례대로 전부」) ── */
  EFFECTS.push(
    [
      /^왼쪽 빈 장소 치우기$/,
      'rearTidy',
      () => ({}),
      ['가장 왼쪽 줄부터 아무도 없는 장소 치우기(탑승물 · 적 · 조사자가 있는 곳에서 멈춤)', '왼쪽 빈 장소 치우기'],
    ],
    [/^이 카드 더미 (\S+)에 섞기$/, 'selfToPile', (found) => ({ name: found[1] }), ['이 카드를 시나리오 더미에 섞기', '이 카드 더미 탐사에 섞기']],
    [/^필요 행동 (\d+)$/, 'needActions', (found) => ({ count: Number(found[1]) }), ['남은 행동이 그만큼 있을 때만', '필요 행동 1']],
    [/^고른 자산 따로 두기$/, 'assetAside', () => ({}), ['고른 자산을 판에서 빼 따로 두기', '고른 자산 따로 두기']],
    [
      /^라운드 끝까지 ((?:의지|지식|힘|민첩)(?: (?:의지|지식|힘|민첩))*) -(\d+)$/,
      'roundBoost',
      (found) => ({ skills: found[1].split(' ').map((word) => SKILL_KEYS[word]), by: -Number(found[2]), from: '' }),
      ['라운드가 끝날 때까지 능력치 빼기', '라운드 끝까지 의지 지식 힘 민첩 -1'],
    ],
    [
      /^아이콘 합 (\d+) 버리기 (의지|지식|힘|민첩|만능)( 자산도)?(?: \/ 못 버리면: (.+))?$/,
      'iconDrop',
      (found) => ({
        count: Number(found[1]),
        icon: found[2] === '만능' ? 'wild' : SKILL_KEYS[found[2]],
        board: Boolean(found[3]),
        none: found[4] ? parseLinked(found[4]) : [],
      }),
      ['그 아이콘의 합이 n이 될 때까지 손에서 골라 버리기(만능도 셈)', '아이콘 합 2 버리기 민첩'],
    ],
    [
      /^비용 합 (이 장소 장막|내 장소 장막) 버리기 판 자산$/,
      'costDrop',
      (found) => ({ count: found[1], board: true, noHand: true, type: 'asset', trait: '', none: [] }),
      ['비용의 합이 그 수가 될 때까지 판의 자산 버리기', '비용 합 내 장소 장막 버리기 판 자산'],
    ],
    [
      /^다른 조사자마다: (.+)$/,
      'eachSeat',
      (found) => ({ here: false, others: true, effects: parseLinked(found[1]) }),
      ['나 말고 다른 조사자마다', '다른 조사자마다: 공포 +1'],
    ],
    [
      /^(위협|플레이) 카드 (\S+) 가진 조사자(마다)?: (.+)$/,
      'seatWith',
      (found) => ({
        zone: found[1] === '위협' ? 'threat' : 'play',
        codes: found[2].split('|'),
        each: Boolean(found[3]),
        effects: parseLinked(found[4]),
      }),
      ['위협(플레이) 영역에 그 카드가 있는 조사자를 골라(마다) 하는 일', '위협 카드 05108 가진 조사자: 피해 +2'],
    ],
    [
      /^추격에서 골라 출현 (교전|그 장소)( 없으면 덱에서)?$/,
      'pursuitChoose',
      (found) => ({ engage: found[1] === '교전', orDeck: Boolean(found[2]) }),
      ['추격 영역의 적 하나를 골라 나와 교전한 채(고른 장소에) 출현 — 없으면 적이 나올 때까지 조우 덱을 버려서', '추격에서 골라 출현 교전'],
    ],
    [/^기억 골라 지우기$/, 'forgetPick', () => ({}), ['적어 둔 기억 하나를 골라 지우기', '기억 골라 지우기']],
    [
      /^가린 카드 (뒤집기|뒤집고 공격|여기 뒤집기|골라 뒤집기|골라 보기)$/,
      'unveil',
      (found) => ({ how: found[1] }),
      [
        '가린 채 장소에 놓인 카드(「… 가린 채」)를 뒤집어 정체를 드러내기 — 적이면 그 장소에 나오고 「공격」이면 거기 조사자마다 공격',
        '가린 카드 뒤집고 공격',
      ],
    ],
    [/^가린 카드 섞어 다시 놓기$/, 'veilShuffle', () => ({}), ['가린 카드를 모두 섞어 시계 방향 다음 장소부터 한 장씩', '가린 카드 섞어 다시 놓기']],
    [/^맞은편 장소로 이동$/, 'moveAcross', () => ({}), ['원으로 이어진 장소의 맞은편으로 이동', '맞은편 장소로 이동']],
    [/^뒷면 다시 묻기 (\S+)$/, 'flipAgain', (found) => ({ code: found[1] }), ['그 장의 「넘기면 갈림」을 다시 묻기', '뒷면 다시 묻기 03163']],
    [
      /^고른 적이 같은 장소 적 골라 공격$/,
      'foeOnFoe',
      () => ({}),
      ['고른 적이 같은 장소의 다른 적을 공격(공포도 피해로)', '고른 적이 같은 장소 적 골라 공격'],
    ],
    [/^손 비싼 카드 공허로$/, 'dearHollow', () => ({}), ['손에서 인쇄된 비용이 가장 높은(약점 아닌) 카드를 공허로', '손 비싼 카드 공허로']],
    [/^내 장소 은폐 모두 보기$/, 'miniPeekHere', () => ({}), ['내 장소의 은폐 카드를 드러내지 않고 모두 보기', '내 장소 은폐 모두 보기']],
  );

  MORE_IF_CONDS.push(
    [/^손 (\d+)장 (이상|이하)$/, (found) => ({ kind: 'handSize', want: true, count: Number(found[1]), more: found[2] === '이상' })],
    [/^여기 준비된 적 (있음|없음)(?: (\S+))?$/, (found) => ({ kind: 'readyHere', want: found[1] === '있음', trait: found[2] || '' })],
    [/^여기 소진된 적 있음$/, () => ({ kind: 'spentFoeHere', want: true })],
    [/^여기 위협 특성 (있음|없음) (\S+)$/, (found) => ({ kind: 'threatHere', want: found[1] === '있음', trait: found[2] })],
    [/^여기 조종 (\S+)$/, (found) => ({ kind: 'heldHere', want: true, codes: found[1].split('|') })],
    [/^여기 손 없는 조사자 있음$/, () => ({ kind: 'emptyHandHere', want: true })],
    [/^라운드 첫 판정$/, () => ({ kind: 'firstTest', want: true })],
    [/^여기 붙은 (조우 카드|재앙) 있음$/, (found) => ({ kind: 'attachedKind', want: true, treachery: found[1] === '재앙' })],
    [/^여기 있음 (\S+)$/, (found) => ({ kind: 'presentHere', want: true, codes: found[1].split('|') })],
    [/^방금 카드 직업 (\S+)$/, (found) => ({ kind: 'eventFaction', want: true, faction: found[1] })],
    [/^이 카드 버려짐$/, () => ({ kind: 'selfThrown', want: true })],
    [/^여기 가린 카드 있음$/, () => ({ kind: 'veiledHere', want: true })],
    [/^덱 위 약점$/, () => ({ kind: 'topWeak', want: true })],
    [/^손 숨김 카드 있음$/, () => ({ kind: 'hiddenInHand', want: true })],
    [/^셈 (.+?) 초과 셈 (.+)$/, (found) => ({ kind: 'countOver', want: true, word: found[1], other: found[2] })],
  );

  /* 12-22 「…에 있는 동안」의 규칙(room/state 079991_rules.js): 행동 이름 · 막는 것의 말. */
  const RULE_ACTS = '조사|이동|협상|전투|회피|교전|탐사|뽑기|자원|플레이|활성화|후퇴';
  const RULE_BANS = [
    RULE_ACTS,
    /* 「내기」 = 카드를 아예 못 냄(신속도). 행동 종류 이름은 「플레이」(12-24). */
    '내기|자원 얻기|카드 뽑기|정비 뽑기|정비 자원|단서 찾기|단서 쓰기|올리기|능력 올리기|신속 내기|공포 치유|피해 치유|탑승',
    '자산 내기|이벤트 내기',
    /* 12-23 참고 글로만 있던 것(room/state 079999_zzzzzzzbars.js). */
    '신속 활성화|장소 (?:신속|행동|반응) 활성화|홀수 비용|홀수 아이콘|홀수 낱말|올리기 둘째|둘째 이동|협상 손 없이|이야기 카드 활성화',
    '내기 특성 [A-Za-z_|]+',
  ].join('|');
  const SEAT_RULE_PARTS = [
    [
      /^비용 ([+-]\d+)(?: (자산|이벤트|능력))?(?: (말고 )?특성 (\S+))?( 다른 카드)?$/,
      (found) => ({
        rule: '비용',
        by: Number(found[1]),
        type: found[2] ? ATTACH_TYPES[found[2]] : '',
        not: Boolean(found[3]),
        traits: found[4] ? found[4].split('|') : [],
        others: Boolean(found[5]),
      }),
    ],
    [new RegExp('^못 함 ((?:' + RULE_BANS + ')(?:, (?:' + RULE_BANS + '))*)$'), (found) => ({ rule: '못 함', bans: found[1].split(', ') })],
    [
      new RegExp('^행동 더 (\\d+) ((?:' + RULE_ACTS + ')(?:, (?:' + RULE_ACTS + '))*)( 첫)?$'),
      (found) => ({ rule: '행동 더', by: Number(found[1]), acts: found[2].split(', '), first: Boolean(found[3]) }),
    ],
    [
      /^난이도 ([+-]\d+)( 인원)?(?: 셈 (.+?)(?: 최대 (\d+))?)?$/,
      (found) => ({
        rule: '난이도',
        stat: 'difficulty',
        by: Number(found[1]),
        per: Boolean(found[2]),
        count: found[3] || '',
        every: 1,
        most: found[4] ? Number(found[4]) : Infinity,
      }),
    ],
    [/^조사는 (의지|힘|민첩)(?:로|으로)$/, (found) => ({ rule: '조사 능력', skill: SKILL_KEYS[found[1]] })],
    [/^(의지|지식|힘|민첩) (의지|지식|힘|민첩) 맞바꿈$/, (found) => ({ rule: '맞바꿈', pair: [SKILL_KEYS[found[1]], SKILL_KEYS[found[2]]] })],
    [/^(의지|지식|힘|민첩) 기본 (\d+)$/, (found) => ({ rule: '기본', skill: SKILL_KEYS[found[1]], value: Number(found[2]) })],
    [/^(의지|지식|힘|민첩) 안 늘어남$/, (found) => ({ rule: '안 늘어남', skill: SKILL_KEYS[found[1]] })],
    [/^손 크기 ([+-]\d+)(?: 셈 (.+))?$/, (found) => ({ rule: '손 크기', by: Number(found[1]), count: found[2] || '', every: 1, most: Infinity })],
    [/^무리 (\d+)$/, (found) => ({ rule: '무리', by: Number(found[1]) })],
    [/^행동 ([+-]\d+)$/, (found) => ({ rule: '행동', by: Number(found[1]) })],
    [/^(아이콘 두 배|능력 두 배)$/, (found) => ({ rule: found[1] })],
    [/^첫 조우 급증( 재앙)?(?: 특성 (\S+))?$/, (found) => ({ rule: '첫 조우 급증', treachery: Boolean(found[1]), trait: found[2] || '' })],
    [/^급증 (카드|특성) (\S+)$/, (found) => ({ rule: '급증', by: found[1], words: found[2].split('|') })],
    [/^토큰 (\S+) → (\S+)$/, (found) => ({ rule: '토큰 바꿈', from: found[1].split('|'), to: found[2] })],
    [/^(판정마다 )?첫 토큰 (\S+) = (-?\d+)$/, (found) => ({ rule: '첫 토큰', each: Boolean(found[1]), token: found[2], value: Number(found[3]) })],
    [/^음수 토큰 두 배$/, () => ({ rule: '음수 두 배' })],
    [/^열쇠 토큰 두 배$/, () => ({ rule: '열쇠 두 배' })],
    /* 적 · 장소에 붙는 규칙. */
    [/^(이동 안 함|빈 공간 들어감|교전 안 함|협상 안 됨|조사로만 단서|복수로 침|단서 하나씩)$/, (found) => ({ rule: found[1] })],
    [/^적 못 들어감(?: 특성 (\S+))?$/, (found) => ({ rule: '적 못 들어감', trait: found[1] || '' })],
    [/^못 들어감 범람 안 된 곳$/, () => ({ rule: '못 들어감', not: false, by: '마른 곳', words: [] })],
    [/^못 들어감 (아님 )?(특성|카드) (\S+)$/, (found) => ({ rule: '못 들어감', not: Boolean(found[1]), by: found[2], words: found[3].split('|') })],
    [
      /^길 (이웃 칸|서로|같은 줄|조사자 있으면 여기|여기와|여기|어디서든|시계 반대 방향|맞은편|표시 있는 곳|완전 범람끼리|붙은 곳끼리)(?: (특성|카드) (\S+))?$/,
      (found) => ({ rule: '길', how: found[1], by: found[2] || '', words: found[3] ? found[3].split('|') : [] }),
    ],
  ];
