/* 자동화 구문을 단추로 조합하는 칸의 조각 표 — 구문 한 줄 ↔ 조합 모형(종류 · 때 · 비용 · 하는 일 · 한도)을 오간다. 화면은 js/autobuild.js.
   12-23 17:48 망령 「커스텀 조사자도 제작 ui 개선, 구문 추천기 / 버튼 있는지」: 본보기 글을 고쳐 적는 대신 눌러서 만들고, 만든 줄 · 추천 줄 · 손으로 적은 줄을 읽히는 말로 보여 준다.
   조각 하나 = [구문 꼴, 읽히는 말, 칸]. 꼴의 {n} 은 칸의 값이 들어가는 자리, [ … ] 는 그 안의 칸이 기본값이면 빠지는 부분. 되읽기도 이 꼴 하나로 한다.
   새 조각은 표에 줄을 더한다 — 그 꼴이 js/auto.js 의 구문 표로 읽혀야 한다. */
MKH.autoblocks = (function () {
  const SKILLS = ['의지', '지식', '힘', '민첩'];
  const TAKES = ['피해', '공포'];
  const TOKEN_WORDS = [
    ['bless', '축복'],
    ['curse', '저주'],
  ];
  const DRAWN_TOKENS = [
    ['skull', '해골'],
    ['cultist', '추종자'],
    ['tablet', '석판'],
    ['elder_thing', '고대의 존재'],
    ['auto_fail', '자동 실패'],
    ['bless', '축복'],
    ['curse', '저주'],
  ];
  const DURING = [
    ['', '늘'],
    ['조사', '조사할 때'],
    ['전투', '싸울 때'],
    ['회피', '회피할 때'],
  ];
  const USES = ['탄약', '충전', '비밀', '보급품', '자원', '공물'];
  /* 고르는 칸이면서 제 말도 적는 칸(12-23 시험 방 「설화 결계」의 「냉기」 — 커스텀 카드는 토큰에 제 이름을 붙인다). */
  const open = (list) => Object.assign(list, { open: true });
  const SLOTS = ['손', '마법', '액세서리', '신체', '조력자', '타로'];

  const few = { n: [1, 5] };
  const margin = { m: [0, 5] };

  /* 비용: 앞에서 먼저 치르는 것. only 가 있으면 그 카드 종류에만. */
  const COSTS = [
    { key: 'res', text: '필요 자원 {n}; 자원 -{n}', say: '자원 {n}', fields: few },
    { key: 'clue', text: '필요 단서 {n}; 단서 -{n}', say: '단서 {n}', fields: few },
    { key: 'hand', text: '필요 손 {n}; 손 {n}장 골라 버리기', say: '손 카드 {n}장', fields: few },
    { key: 'tap', text: '필요 준비됨; 소진', say: '소진', only: ['asset'] },
    /* u = 그 토큰을 부르는 이름(단추 이름의 괄호에만 적힌다 — 구문은 어느 토큰이든 같다). */
    { key: 'use', text: '필요 토큰 > 0; 토큰 -1', say: '{u} 1', fields: { u: open(['토큰'].concat(USES)) }, only: ['asset'] },
    { key: 'uses', text: '필요 토큰 >= {n}; 토큰 -{n}', say: '{u} {n}', fields: { u: open(['토큰'].concat(USES)), n: [2, 5] }, only: ['asset'] },
    { key: 'hurt', text: '피해 +{n}', say: '피해 {n}', fields: few },
    { key: 'fear', text: '공포 +{n}', say: '공포 {n}', fields: few },
  ];

  /* 하는 일: group 은 화면에서 묶는 이름. */
  const DOES = [
    { key: 'draw', group: '얻기', text: '카드 뽑기 {n}', say: '카드 {n}장 뽑기', fields: few },
    { key: 'gain', group: '얻기', text: '자원 +{n}', say: '자원 {n} 얻기', fields: few },
    { key: 'clue', group: '얻기', text: '단서 발견 {n}', say: '단서 {n}개 발견', fields: few },
    { key: 'act', group: '얻기', text: '행동 +{n}', say: '행동 {n}번 더', fields: few },
    { key: 'search', group: '얻기', text: '덱 검색 {n}', say: '덱 위 {n}장에서 찾기', fields: { n: [1, 9, 3] } },
    { key: 'searchall', group: '얻기', text: '덱 검색 모두', say: '덱 전체에서 찾기' },
    { key: 'healself', group: '돌보기', text: '{x} -{n}', say: '내 {x} {n} 회복', fields: { x: TAKES, n: [1, 5] } },
    { key: 'heal', group: '돌보기', text: '골라 치유 {x} {n}', say: '같은 장소 한 명의 {x} {n} 회복', fields: { x: TAKES, n: [1, 5] } },
    { key: 'healask', group: '돌보기', text: '치유 {x} {n}', say: '같은 장소 조사자의 {x} {n} 회복', fields: { x: TAKES, n: [1, 5] }, hidden: true },
    { key: 'give', group: '돌보기', text: '같은 장소 한 조사자에게 자원 +{n}', say: '같은 장소 한 명에게 자원 {n}', fields: few },
    {
      key: 'other',
      group: '돌보기',
      text: '조사자 고르기[ {x}]',
      say: '고른 [{x} ]조사자에게 —',
      fields: {
        x: [
          ['', '누구든'],
          ['다른', '다른'],
        ],
      },
    },
    { key: 'mod', group: '판정', text: '판정 보정 +{n}', say: '이 판정 +{n}', fields: few },
    { key: 'more', group: '판정', text: '판정 결과 +{n}', say: '이 판정의 단서 · 피해 {n} 더', fields: few },
    { key: 'redo', group: '판정', text: '토큰 다시 뽑기', say: '토큰 다시 뽑기' },
    { key: 'hit', group: '적 · 장소', text: '적 피해 {n}', say: '같은 장소 적에게 피해 {n}', fields: few },
    { key: 'evade', group: '적 · 장소', text: '적 고르기 여기: 고른 적 회피', say: '같은 장소 적 하나 회피' },
    { key: 'free', group: '적 · 장소', text: '교전 모두 풀기', say: '교전 모두 풀기' },
    { key: 'move', group: '적 · 장소', text: '이어진 장소로 이동', say: '이어진 장소로 이동' },
    { key: 'shroud', group: '적 · 장소', text: '내 장소 장막 -{n} 차례', say: '이번 차례 내 장소 장막 -{n}', fields: few },
    { key: 'nohit', group: '적 · 장소', text: '공격 취소', say: '방금 받은 공격 취소' },
    { key: 'attach', group: '적 · 장소', text: '내 장소에 붙이기', say: '내 장소에 붙이기', only: ['event'] },
    { key: 'noreveal', group: '적 · 장소', text: '폭로 취소', say: '방금 뽑은 재앙의 폭로 취소' },
    { key: 'bagadd', group: '주머니 · 그 밖', text: '주머니 +{x}[ ×{n}]', say: '{x} 토큰 {n}개 넣기', fields: { x: TOKEN_WORDS, n: [1, 5] } },
    { key: 'take', group: '주머니 · 그 밖', text: '{x} +{n}', say: '{x} {n} 받기', fields: { x: TAKES, n: [1, 5] } },
    { key: 'direct', group: '주머니 · 그 밖', text: '직접 {x} {n}', say: '직접 {x} {n} 받기', fields: { x: TAKES, n: [1, 5] } },
    { key: 'lose', group: '주머니 · 그 밖', text: '자원 -{n}', say: '자원 {n} 잃기', fields: few },
    { key: 'discard', group: '주머니 · 그 밖', text: '손 무작위 버리기 {n}', say: '손 카드 무작위 {n}장 버리기', fields: few },
    { key: 'doom', group: '주머니 · 그 밖', text: '파멸 +{n}', say: '주요사건에 파멸 {n}', fields: few },
    { key: 'ready', group: '이 카드', text: '준비', say: '이 카드 준비', only: ['asset'] },
    { key: 'load', group: '이 카드', text: '토큰 +{n}', say: '이 카드에 토큰 {n}', fields: few, only: ['asset'] },
    { key: 'trash', group: '이 카드', text: '이 카드 버리기', say: '이 카드 버리기', only: ['asset', 'treachery'] },
    { key: 'gone', group: '이 카드', text: '이 카드 게임에서 빼기', say: '이 카드를 게임에서 빼기', only: ['asset', 'event'] },
    { key: 'refill', group: '이 카드', text: '토큰 보충 모두', say: '토큰을 처음 수까지 채우기', only: ['asset'] },
    { key: 'back', group: '이 카드', text: '이 카드 손에 되돌리기', say: '이 카드를 손으로', only: ['asset'] },
    { key: 'tell', group: '주머니 · 그 밖', text: '알림 {t}', say: '알림 「{t}」', fields: { t: '나머지는 카드 글대로' } },
  ];

  /* 전투 · 조사 · 회피 행동의 꾸밈(「행동 …:」 줄). */
  const ACT_DOES = [
    { key: 'use', text: '능력 {x}', say: '{x}로 판정', fields: { x: SKILLS } },
    { key: 'bonus', text: '보정 +{n}', say: '이 판정 +{n}', fields: few },
    { key: 'addskill', text: '능력 더하기 {x}', say: '{x}만큼 더하기', fields: { x: SKILLS } },
    { key: 'extrahit', text: '추가 피해 +{n}', say: '피해 {n} 더', fields: few },
    { key: 'extraclue', text: '추가 단서 +{n}', say: '단서 {n} 더', fields: few },
    { key: 'symbol', text: '기호면 {x} +{n}', say: '기호 토큰이면 {x} {n} 받기', fields: { x: TAKES, n: [1, 5] } },
    { key: 'windraw', text: '성공하면 카드 뽑기 {n}', say: '성공하면 카드 {n}장', fields: few },
    { key: 'winhit', text: '성공하면 판정한 적 피해 {n}', say: '성공하면 그 적에게 피해 {n}', fields: few },
    { key: 'wintrash', text: '성공하면 이 카드 버리기', say: '성공하면 이 카드 버리기', only: ['treachery'] },
    { key: 'wingain', text: '성공하면 자원 +{n}', say: '성공하면 자원 {n}', fields: few },
    { key: 'fast', text: '신속', say: '행동을 쓰지 않음' },
  ];

  /* 능력 카드를 올렸을 때 — 「성공하면」 없이 적는 것. */
  const COMMIT_DOES = [
    { key: 'extrahit', text: '추가 피해 +{n}', say: '공격이면 피해 {n} 더', fields: few, bare: true },
    { key: 'extraclue', text: '추가 단서 +{n}', say: '조사면 단서 {n} 더', fields: few, bare: true },
    { key: 'keep', text: '이 카드 손으로', say: '이 카드를 손으로' },
  ];

  /* 약점 재앙을 뽑았을 때. */
  const REVEAL_DOES = [
    { key: 'threat', text: '위협 영역에', say: '위협 영역에 두기' },
    { key: 'test', text: '판정 {x} {n}', say: '{x} ({n}) 판정', fields: { x: SKILLS, n: [1, 9, 3] } },
    { key: 'short', text: '실패하면 모자란 만큼 {x}', say: '실패하면 모자란 만큼 {x}', fields: { x: TAKES } },
    { key: 'fail', text: '실패하면 {x} +{n}', say: '실패하면 {x} {n}', fields: { x: TAKES, n: [1, 5] } },
    { key: 'lostact', text: '행동 -{n}', say: '행동 {n}번 잃기', fields: few },
  ];

  /* 종류(frames): head = 줄 머리, modes = 언제 · 어느 것(lead 는 그 때를 적는 첫 일, whole 은 줄 전체가 그 꼴), costs · limit 는 그 칸이 있는지, rows 는 하는 일 표. */
  const BUTTON = '단추 ';
  const FRAMES = [
    {
      key: 'react',
      name: '반응',
      hosts: ['investigator', 'asset'],
      ask: '언제',
      head: BUTTON,
      label: '반응 — ',
      costs: true,
      limit: true,
      rows: [DOES],
      modes: [
        { key: 'kill', name: '적을 쓰러뜨린 뒤', lead: '때 적 쓰러뜨림' },
        { key: 'found', name: '조사에 성공한 뒤', lead: '때 조사 성공[ 차이 {m}+]', fields: margin },
        { key: 'evaded', name: '회피에 성공한 뒤', lead: '때 회피 성공[ 차이 {m}+]', fields: margin },
        { key: 'win', name: '판정에 성공한 뒤', lead: '때 판정 성공[ 차이 {m}+]', fields: margin },
        { key: 'lose', name: '판정에 실패한 뒤', lead: '때 판정 실패[ 차이 {m}+]', fields: margin },
        { key: 'commit', name: '카드 1장만 올렸을 때', lead: '때 카드 1장 올림' },
        { key: 'token', name: '토큰이 나왔을 때', lead: '때 토큰 {t}', say: '{t} 토큰이 나왔을 때', fields: { t: DRAWN_TOKENS } },
        { key: 'any', name: '그 밖 (직접 눌러요)', lead: '', say: '' },
      ],
    },
    {
      key: 'fast',
      name: '신속',
      hosts: ['investigator', 'asset'],
      ask: '언제',
      head: BUTTON,
      costs: true,
      limit: true,
      rows: [DOES],
      modes: [
        { key: 'any', name: '아무 때나', lead: '', say: '' },
        { key: 'turn', name: '내 차례에만', lead: '필요 내 차례', say: '내 차례에' },
        { key: 'test', name: '내 판정 중에', lead: '필요 내 판정', say: '내 판정 중' },
        { key: 'skill', name: '정한 능력의 판정 중에', lead: '필요 판정 {s}', say: '{s} 판정 중', fields: { s: SKILLS } },
      ],
    },
    {
      key: 'action',
      name: '행동',
      hosts: ['investigator', 'asset', 'treachery'],
      ask: '행동',
      head: BUTTON,
      costs: true,
      limit: true,
      rows: [DOES],
      modes: [{ key: 'spend', name: '행동 쓰기', lead: '행동 -{a}', say: '', tag: '행동 {a}', fields: { a: [1, 3] } }],
    },
    {
      key: 'elder',
      name: '고대 표식',
      hosts: ['investigator'],
      ask: '무엇을',
      rows: [DOES],
      modes: [
        { key: 'value', name: '보정 숫자', whole: '고대 표식: +{n}', say: '+{n}', fields: { n: [0, 5, 1] } },
        {
          key: 'count',
          name: '~마다 +n',
          whole: '고대 표식: X = {c}[ ×{n}]',
          say: '{c} 하나마다 +{n}',
          fields: {
            c: [
              '내 장소 단서',
              '내 장소 적',
              '소진된 적',
              '손 카드',
              '피해',
              '공포',
              '자원',
              ['주머니 bless', '주머니의 축복'],
              ['주머니 curse', '주머니의 저주'],
              ['판정 토큰 bless', '이 판정에서 뽑은 축복'],
              ['판정 토큰 curse', '이 판정에서 뽑은 저주'],
            ],
            n: [1, 3],
          },
        },
        { key: 'trait', name: '~ 자산마다 +1', whole: '고대 표식: X = 특성 자산 {t}', say: '조종하는 {t} 자산마다 +1', fields: { t: '물품' } },
        { key: 'hand', name: '손으로 세기', whole: '고대 표식: X', say: '값은 탁자에서 손으로' },
        { key: 'win', name: '자동 성공', whole: '고대 표식 자동 성공', say: '자동 성공' },
        {
          key: 'winif',
          name: '~가 판에 있으면 자동 성공',
          whole: '고대 표식 자동 성공: 플레이 중 {t}',
          say: '「{t}」이(가) 판에 있으면 자동 성공',
          fields: { t: '카드 이름' },
        },
        {
          key: 'winspent',
          name: '소진된 적이 있으면 자동 성공',
          whole: '고대 표식 자동 성공: 내 장소 소진된 적',
          say: '내 장소에 소진된 적이 있으면 자동 성공',
        },
        { key: 'success', name: '성공하면', head: '고대 표식 성공하면: ' },
        { key: 'reveal', name: '뽑자마자', head: '고대 표식 공개: ' },
        { key: 'press', name: '눌러서 (~해도 됩니다)', head: BUTTON, label: '고대 표식 — ', lead: '때 토큰 elder_sign', say: '눌러서' },
      ],
    },
    {
      key: 'play',
      name: '내면',
      hosts: ['event'],
      rows: [DOES],
      modes: [{ key: 'play', name: '이 카드를 내면', head: '내면: ', say: '' }],
    },
    {
      key: 'act',
      name: '전투 · 조사 · 회피',
      hosts: ['asset', 'event', 'treachery'],
      ask: '무엇을',
      head: '행동 ',
      costs: true,
      rows: [ACT_DOES],
      bare: true,
      modes: [
        { key: 'fight', name: '전투', lead: '전투', fixed: '전투' },
        { key: 'investigate', name: '조사', lead: '조사', fixed: '조사' },
        { key: 'evade', name: '회피', lead: '회피', fixed: '회피' },
      ],
    },
    {
      key: 'commit',
      name: '판정에 올리면',
      hosts: ['skill'],
      ask: '언제',
      rows: [COMMIT_DOES, DOES],
      modes: [
        { key: 'win', name: '성공하면', head: '올리면: ', prefix: '성공하면 ' },
        {
          key: 'margin',
          name: 'n 이상 차로 성공하면',
          head: '올리면: ',
          prefix: '차이 {m} 이상이면 ',
          say: '{m} 이상 차로 성공하면',
          fields: { m: [1, 5, 2] },
        },
        { key: 'lose', name: '실패하면', head: '올리면: ', prefix: '실패하면 ' },
      ],
    },
    {
      key: 'reveal',
      name: '폭로',
      hosts: ['treachery', 'asset'],
      rows: [REVEAL_DOES, DOES],
      modes: [{ key: 'reveal', name: '뽑으면', head: '폭로: ', say: '' }],
    },
    {
      key: 'forced',
      name: '강제 (저절로)',
      hosts: ['investigator', 'asset', 'treachery'],
      ask: '언제',
      rows: [REVEAL_DOES.slice(1), DOES],
      modes: [
        { key: 'turnend', name: '내 차례 끝', head: '강제 차례 끝: ' },
        { key: 'turn', name: '내 차례 시작', head: '강제 차례 시작: ' },
        { key: 'hurt', name: '피해를 받은 뒤', head: '강제 피해 뒤: ' },
        { key: 'fear', name: '공포를 받은 뒤', head: '강제 공포 뒤: ' },
        { key: 'round', name: '라운드 시작', head: '강제 라운드 시작: ' },
        { key: 'roundend', name: '라운드 끝', head: '강제 라운드 끝: ' },
        { key: 'begin', name: '게임 시작', head: '강제 게임 시작: ', only: ['investigator'] },
        { key: 'enter', name: '들어올 때', head: '강제 들어올 때: ', only: ['asset'] },
        { key: 'empty', name: '이 카드 토큰이 다 떨어지면', head: '강제 이 카드 토큰 떨어짐 뒤: ', only: ['asset'] },
      ],
    },
    {
      key: 'join',
      name: '올리는 조건',
      hosts: ['skill'],
      ask: '언제만',
      modes: [
        { key: 'own', name: '내 판정에만', whole: '올리기 조건: 내 판정', say: '내가 하는 판정에만 올릴 수 있음' },
        { key: 'alone', name: '다른 카드가 없을 때만', whole: '올리기 조건: 올린 카드 없음', say: '아무 카드도 올리지 않은 판정에만' },
        { key: 'minus', name: '아이콘을 뺌', whole: '아이콘 빼기', say: '아이콘만큼 더하지 않고 뺌' },
      ],
    },
    {
      key: 'always',
      name: '늘 붙는 것',
      hosts: ['investigator', 'asset', 'treachery'],
      ask: '무엇을',
      modes: [
        {
          key: 'uses',
          name: '사용 횟수',
          whole: '사용: {u} {n}',
          say: '{u} {n}개를 얹고 시작',
          fields: { u: open(USES.slice()), n: [1, 9, 4] },
          only: ['asset'],
        },
        { key: 'stat', name: '능력치', whole: '능력치: {s} +{n}[ {d} 중]', say: '{s} +{n} ({d})', fields: { s: SKILLS, n: [1, 5], d: DURING } },
        {
          key: 'perstat',
          name: '~만큼 능력치',
          whole: '조건 능력치: {c}만큼 = {s} +{n}',
          say: '{c} 하나마다 {s} +{n}',
          fields: { c: ['피해', '공포', '손 카드', '단서', '자원'], s: SKILLS, n: [1, 3] },
          only: ['investigator', 'asset'],
        },
        { key: 'actions', name: '차례마다 행동', whole: '행동: +{n}', say: '차례마다 행동 {n}번 더', fields: { n: [1, 3] } },
        { key: 'slot', name: '슬롯', whole: '칸: {x} +{n}', say: '{x} 슬롯 {n}칸 더', fields: { x: SLOTS, n: [1, 3] } },
        { key: 'handsize', name: '손 크기', whole: '손 크기: +{n}', say: '손 크기 +{n}', fields: few },
        {
          key: 'cheap',
          name: '비용 깎기',
          whole: '비용 깎기: -{n} {x}',
          say: '{x}의 비용 -{n}',
          fields: { n: [1, 3], x: ['카드', '자산', '이벤트'] },
        },
        { key: 'startres', name: '시작 자원', whole: '시작 자원: +{n}', say: '시작 자원 {n} 더', fields: few },
        { key: 'upres', name: '정비 때 자원', whole: '정비 자원: +{n}', say: '정비 때 자원 {n} 더', fields: { n: [1, 3] } },
        { key: 'updraw', name: '정비 때 카드', whole: '정비 카드: +{n}', say: '정비 때 카드 {n}장 더', fields: { n: [1, 3] } },
        { key: 'redraw', name: '토큰 무르기', whole: '다시 뽑기: 아무거나', say: '손 카드를 버리고 토큰 다시 뽑기' },
        { key: 'permanent', name: '영속', whole: '영구', say: '영속 (시작부터 판에)', only: ['asset'] },
        { key: 'opening', name: '시작 손에 있으면', whole: '시작 손에 있으면 내기', say: '첫 손에 있으면 시작할 때 저절로 내기', only: ['asset'] },
        { key: 'shield', name: '대신 받기', whole: '대신 받기: 같은 장소', say: '같은 장소 조사자의 피해 · 공포를 대신 받기', only: ['asset'] },
      ],
    },
  ];

  const LIMITS = [
    ['', '없음'],
    ['판정 1회', '판정마다 1번'],
    ['단계 1회', '단계마다 1번'],
    ['차례 1회', '차례마다 1번'],
    ['라운드 1회', '라운드마다 1번'],
    ['게임 1회', '게임에 1번'],
  ];
  const LIMIT_WORD = /^(?:모두 |장소마다 )?(?:판정|단계|차례|라운드|게임|캠페인)(?: 성공)? \d+회$/;

  /* ── 꼴 하나를 채우고 되읽기 ── */
  const optionsOf = (field) => field.map((item) => (Array.isArray(item) ? item : [item, item]));
  const isNumber = (field) => typeof field[0] === 'number';
  const isText = (field) => typeof field === 'string';

  function firstValue(field) {
    return isText(field) ? field : isNumber(field) ? (field[2] === undefined ? field[0] : field[2]) : optionsOf(field)[0][0];
  }

  /* 칸의 기본값 묶음. */
  function blankValues(fields = {}) {
    return Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, firstValue(field)]));
  }

  const emptyValue = (field, value) => (isNumber(field) ? value === field[0] : value === '');

  function fill(text, fields = {}, values = {}, word = (field, value) => value) {
    return text
      .replace(/\[([^\]]*)\]/g, (whole, inner) =>
        /\{(\w+)\}/.test(inner) && emptyValue(fields[/\{(\w+)\}/.exec(inner)[1]], values[/\{(\w+)\}/.exec(inner)[1]]) ? '' : inner,
      )
      .replace(/\{(\w+)\}/g, (whole, name) => word(fields[name], values[name]));
  }

  function wordOf(field, value) {
    const found = Array.isArray(field) && !isNumber(field) ? optionsOf(field).find(([own]) => own === value) : null;
    return found ? found[1] : value;
  }

  const sayOf = (row, values) => fill(row.say === undefined ? row.name : row.say, row.fields, values, wordOf);
  const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  /* 꼴 → 정규식과 칸 이름들. 같은 칸이 두 번 나오면 뒤의 것은 앞과 같은 값이어야 한다. */
  const patterns = new Map();

  function patternOf(text, fields = {}) {
    if (!patterns.has(text)) {
      const names = [];
      const source = text
        .split(/(\{\w+\}|\[|\])/)
        .map((part) => {
          const name = (part.match(/^\{(\w+)\}$/) || [])[1];
          if (part === '[' || part === ']') {
            return part === '[' ? '(?:' : ')?';
          }
          if (!name) {
            return escaped(part);
          }
          if (names.includes(name)) {
            return '\\' + (names.indexOf(name) + 1);
          }
          names.push(name);
          const field = fields[name];
          return isText(field)
            ? '([^;{}]+)'
            : isNumber(field)
              ? '(\\d+)'
              : field.open
                ? '([^;{} ]+)'
                : '(' +
                  optionsOf(field)
                    .map(([value]) => escaped(value))
                    .filter(Boolean)
                    .join('|') +
                  ')';
        })
        .join('');
      patterns.set(text, { names, source });
    }
    return patterns.get(text);
  }

  /* 글의 앞머리에서 그 꼴을 읽는다: { v, rest } 또는 null. 뒤에는 「; 」나 끝이 와야 한다. */
  function readHead(row, text, body = row.text) {
    const { names, source } = patternOf(body, row.fields);
    const found = text.match(new RegExp('^' + source + '(?:; |$)'));
    if (!found) {
      return null;
    }
    const values = blankValues(row.fields);
    names.forEach((name, index) => {
      const field = row.fields[name];
      const got = found[index + 1];
      values[name] = isNumber(field) ? (got === undefined ? field[0] : Number(got)) : got === undefined ? '' : got;
    });
    return { v: values, rest: text.slice(found[0].length) };
  }

  /* ── 모형 ↔ 줄 ── */
  const usable = (row, host) => (!row.only || row.only.includes(host)) && !row.hidden;
  const frameOf = (key) => FRAMES.find((frame) => frame.key === key);
  const framesFor = (host) => FRAMES.filter((frame) => frame.hosts.includes(host));
  const modesFor = (frame, host) => frame.modes.filter((mode) => usable(mode, host));
  const modeOf = (recipe) => frameOf(recipe.frame).modes.find((mode) => mode.key === recipe.mode);
  const doesRows = (frame) => (frame.rows || []).flat();
  const rowOf = (rows, key) => rows.find((row) => row.key === key);
  const doRow = (recipe, item) => rowOf(doesRows(frameOf(recipe.frame)), item.k);

  function blank(host, frameKey, modeKey) {
    const frame = frameOf(frameKey) || framesFor(host)[0];
    const mode = frame.modes.find((item) => item.key === modeKey) || modesFor(frame, host)[0];
    return { host, frame: frame.key, mode: mode.key, v: blankValues(mode.fields), costs: [], does: [], limit: '', name: '', tags: [] };
  }

  const item = (row) => ({ k: row.key, v: blankValues(row.fields) });
  const doesText = (recipe, one) => (one.raw ? one.raw : fill(doRow(recipe, one).text, doRow(recipe, one).fields, one.v));
  const doesSay = (recipe, one) => (one.raw ? one.raw : sayOf(doRow(recipe, one), one.v));
  const costSay = (one) => sayOf(rowOf(COSTS, one.k), one.v);

  /* 단추 이름을 적지 않았을 때의 이름: 하는 일들. */
  function autoName(recipe) {
    const known = recipe.does.filter((one) => !one.raw && one.k !== 'tell');
    const name = known.map((one) => doesSay(recipe, one)).join(' · ');
    return (name || '능력').replace(/: /g, ' ');
  }

  function tagsOf(recipe) {
    const mode = modeOf(recipe);
    return [mode.tag ? fill(mode.tag, mode.fields, recipe.v) : ''].concat(recipe.costs.map(costSay), recipe.tags, recipe.limit).filter(Boolean);
  }

  function stepsOf(recipe) {
    const mode = modeOf(recipe);
    const prefix = fill(mode.prefix || '', mode.fields, recipe.v);
    const costs = recipe.costs.map((one) => fill(rowOf(COSTS, one.k).text, rowOf(COSTS, one.k).fields, one.v));
    const does = recipe.does.map((one) => (one.raw || (doRow(recipe, one) || {}).bare ? '' : prefix) + doesText(recipe, one));
    return [mode.lead ? fill(mode.lead, mode.fields, recipe.v) : ''].concat(costs, does).filter(Boolean);
  }

  /* 모형 → 구문 한 줄. 아직 하는 일이 없으면 빈 글. */
  function build(recipe) {
    const frame = frameOf(recipe.frame);
    const mode = modeOf(recipe);
    if (mode.whole) {
      return fill(mode.whole, mode.fields, recipe.v);
    }
    if (!recipe.does.length && !frame.bare) {
      return '';
    }
    const head = mode.head || frame.head;
    const steps = stepsOf(recipe).join('; ');
    if (head !== BUTTON && !frame.bare) {
      return head + steps;
    }
    const tags = tagsOf(recipe);
    const name = (mode.label || frame.label || '') + (recipe.name || mode.fixed || autoName(recipe));
    return head + name + (tags.length ? ' (' + tags.join(' · ') + ')' : '') + ': ' + steps;
  }

  /* 단추 이름 → { name, tags, limit }: 끝의 괄호를 뗀다. */
  function readLabel(label) {
    const found = label.match(/^(.*?)((?: \([^()]*\))+)$/);
    const tags = found ? found[2].slice(2, -1).split(/\) \(| · /) : [];
    return {
      name: found ? found[1] : label,
      limit: tags.find((tag) => LIMIT_WORD.test(tag)) || '',
      tags: tags.filter((tag) => !LIMIT_WORD.test(tag)),
    };
  }

  /* 글 앞의 비용들을 읽는다 — 하는 일이 하나는 남아 있을 때까지. */
  function readCosts(text, bare) {
    const costs = [];
    let rest = text;
    for (;;) {
      const hit = COSTS.map((row) => [row, readHead(row, rest)]).find(([, found]) => found && (found.rest || bare));
      if (!hit) {
        return { costs, rest };
      }
      costs.push({ k: hit[0].key, v: hit[1].v });
      rest = hit[1].rest;
    }
  }

  function readDoes(rows, text, prefix) {
    const does = [];
    let rest = text;
    while (rest) {
      const own = prefix && rest.startsWith(prefix) ? rest.slice(prefix.length) : rest;
      const plain = prefix && own === rest;
      const hit = rows
        .filter((row) => !prefix || Boolean(row.bare) === plain)
        .map((row) => [row, readHead(row, own)])
        .find(([, found]) => found);
      if (hit) {
        does.push({ k: hit[0].key, v: hit[1].v });
        rest = hit[1].rest;
      } else {
        const [raw] = rest.split('; ');
        does.push({ raw });
        rest = rest.slice(raw.length + 2);
      }
    }
    return does;
  }

  /* 단추 줄이 어느 종류인지: 반응 · 행동 · 고대 표식은 표시가 있고, 나머지는 신속. */
  function readButton(host, line, label, body) {
    const tries = ['elder', 'react', 'action', 'fast'].map(frameOf).filter((frame) => frame.hosts.includes(host));
    for (const frame of tries) {
      for (const mode of frame.modes.filter((one) => (one.head || frame.head) === BUTTON && !one.whole)) {
        const lead = mode.lead ? readHead(mode, body, mode.lead) : { v: {}, rest: body };
        const own = mode.label || frame.label || '';
        if (lead && label.startsWith(own) && (own || !/^때 /.test(body)) && !(mode.key === 'any' && /^(?:때 |행동 -)/.test(body))) {
          return withSteps(host, frame, mode, lead, readLabel(label.slice(own.length)));
        }
      }
    }
    return null;
  }

  /* 괄호의 「탄약 1」 · 「충전」에서 토큰을 부르는 이름을 가져온다. */
  function nameTokens(recipe, tags) {
    const cost = recipe.costs.find((one) => one.v.u);
    if (!cost) {
      return;
    }
    const others = tagsOf(recipe);
    const own = tags.filter((tag) => !others.includes(tag)).map((tag) => (tag.match(/^([가-힣]+)(?: (\d+))?$/) || []).slice(1));
    const found = own.find(([word, count]) => word && Number(count || 1) === (cost.v.n || 1));
    cost.v.u = USES.find((use) => tags.some((tag) => tag === use || tag.startsWith(use + ' '))) || (found ? found[0] : cost.v.u);
  }

  function withSteps(host, frame, mode, lead, label = { name: '', limit: '', tags: [] }) {
    const recipe = Object.assign(blank(host, frame.key, mode.key), { v: Object.assign(blankValues(mode.fields), lead.v) });
    const paid = frame.costs ? readCosts(lead.rest, frame.bare) : { costs: [], rest: lead.rest };
    recipe.costs = paid.costs;
    recipe.does = readDoes(doesRows(frame), paid.rest, fill(mode.prefix || '', mode.fields, recipe.v));
    recipe.limit = label.limit;
    recipe.name = label.name === (mode.fixed || autoName(recipe)) ? '' : label.name;
    nameTokens(recipe, label.tags);
    const made = tagsOf(recipe);
    recipe.tags = label.tags.filter((tag) => !made.includes(tag) && !made.includes(tag + ' 1'));
    return recipe;
  }

  function readWhole(host, line) {
    for (const frame of framesFor(host)) {
      for (const mode of frame.modes.filter((one) => one.whole)) {
        const found = readHead(mode, line, mode.whole);
        if (found && !found.rest) {
          return Object.assign(blank(host, frame.key, mode.key), { v: found.v });
        }
      }
    }
    return null;
  }

  /* 구문 한 줄 → 모형. 표에 없는 꼴이면 null(그 줄은 「직접 쓰기」에서 고친다). 모르는 일은 raw 로 그대로 남긴다. */
  function read(text, host) {
    const line = text.replace(/^고대 표식: 0$/, '고대 표식: +0');
    const whole = readWhole(host, line);
    if (whole) {
      return whole;
    }
    const button = line.match(/^단추 (.+?): (.+)$/);
    if (button) {
      return readButton(host, line, button[1], button[2]);
    }
    const act = line.match(/^행동 (.+?): (.+)$/);
    const frames = framesFor(host);
    if (act && frames.includes(frameOf('act'))) {
      const mode = frameOf('act').modes.find((one) => act[2].split('; ')[0] === one.lead);
      return mode ? withSteps(host, frameOf('act'), mode, readHead({ fields: {} }, act[2], mode.lead), readLabel(act[1])) : null;
    }
    for (const frame of frames) {
      const modes = frame.modes.filter((one) => one.head && one.head !== BUTTON && line.startsWith(one.head));
      const mode = modes.find((one) => prefixFits(one, line.slice(one.head.length))) || modes[0];
      if (mode) {
        const body = line.slice(mode.head.length);
        return withSteps(host, frame, mode, { v: prefixValues(mode, body), rest: body });
      }
    }
    return null;
  }

  /* 「올리면」 줄의 때는 일 앞에 붙은 말(성공하면 · 실패하면 · 차이 n 이상이면)로 안다. */
  function prefixFits(mode, body) {
    return new RegExp('(?:^|; )' + patternOf(mode.prefix || '', mode.fields).source).test(body);
  }

  function prefixValues(mode, body) {
    const { names, source } = patternOf(mode.prefix || '', mode.fields);
    const found = body.match(new RegExp('(?:^|; )' + source));
    return Object.fromEntries(names.filter(() => found).map((name, index) => [name, Number(found[index + 1])]));
  }

  /* 못 읽은 글의 힌트(js/auto.js suggestHint)로 채워 둔 모형. */
  function start(host, hint) {
    const frame = framesFor(host).find((one) => one.key === { reaction: 'react' }[hint.tag] || one.key === hint.tag);
    if (!frame) {
      return Object.assign(blank(host), { limit: hint.limit });
    }
    const recipe = Object.assign(blank(host, frame.key), { limit: frame.limit ? hint.limit : '' });
    const lead = hint.when ? '때 ' + hint.when : '';
    const mode = modesFor(frame, host).find((one) =>
      frame.key === 'react' ? (lead ? readHead(one, lead, one.lead) : one.key === 'any') : one.head && one.head === '강제 ' + hint.forced + ': ',
    );
    if (!mode) {
      return hint.actions && frame.key === 'action' ? Object.assign(recipe, { v: { a: Math.min(3, hint.actions) } }) : recipe;
    }
    return Object.assign(recipe, { mode: mode.key, v: Object.assign(blankValues(mode.fields), lead ? readHead(mode, lead, mode.lead).v : {}) });
  }

  /* 모형 → 읽히는 말 { kind, text }. */
  function say(recipe) {
    const frame = frameOf(recipe.frame);
    const mode = modeOf(recipe);
    const when = sayOf(mode, recipe.v);
    if (mode.whole) {
      return { kind: frame.name, text: when };
    }
    const costs = recipe.costs.map(costSay).join(' · ');
    const does = recipe.does.map((one) => doesSay(recipe, one)).join(', ');
    const act = mode.tag ? fill(mode.tag, mode.fields, recipe.v) : '';
    const before = [when, [act, costs].filter(Boolean).join(' · ')].filter(Boolean).join(', ');
    const limits = recipe.tags.concat(recipe.limit).filter(Boolean).join(' · ');
    return { kind: frame.name, text: [before, does].filter(Boolean).join(' → ') + (limits ? ' (' + limits + ')' : '') };
  }

  return {
    COSTS,
    LIMITS,
    frameOf,
    framesFor,
    modesFor,
    modeOf,
    doesRows,
    doRow,
    rowOf,
    usable,
    optionsOf,
    isNumber,
    isText,
    sayOf,
    blank,
    item,
    build,
    read,
    say,
    start,
    autoName,
  };
})();
