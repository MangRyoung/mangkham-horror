  /* ── 조각 04_check.js — 줄 종류 · 추천기 · 본보기 · 구문 확인 ── */
  /* 12-09 14:22 망령 「스크립트도 구문으로 넣을 수 있게」: 커스텀 카드 편집기가 쓰는 것 둘 — 쓸 수 있는 구문의 본보기(cardGuide)와 적은 줄의 확인(check).
     카드에 적을 수 있는 종류는 표 CARD_KINDS(시나리오 준비 · 주머니 구문은 카드에 적어도 탁자가 읽지 않는다). */
  const CARD_KINDS = [
    'wind',
    'staysPut',
    'markName',
    'cosmosWays',
    'cosmosInstead',
    'doomKept',
    'doomStays',
    'gate',
    'payBlock',
    'insteadDefeat',
    'foeInstead',
    'insteadAdvance',
    'insteadDoom',
    'incursion',
    'resCarry',
    'onBegin',
    'fleeTo',
    'foeClueDoom',
    'keyChase',
    'find',
    'startAttach',
    'sideDeck',
    'attachedPlay',
    'story',
    'commitRule',
    'iconRule',
    'condStat',
    'handStats',
    'selfCut',
    'auraStat',
    'onFlipEnemy',
    'assistIcons',
    'hostRule',
    'purgeUnder',
    'leavePursuit',
    'whileCommitted',
    'sealedFirst',
    'eventsToBottom',
    'discardPlay',
    'defeatShuffle',
    'noDamage',
    'damageCap',
    'shieldEnemies',
    'defeatNote',
    'alarmOn',
    'alarmOnDefeat',
    'flipOnDefeat',
    'vehicleToll',
    'vehicleLaunch',
    'mineCart',
    'mineCartAgain',
    'rails',
    'cartHold',
    'cartBlock',
    'cartBefore',
    'pinned',
    'reachNext',
    'huntTwice',
    'haunted',
    'tekeliRule',
    'mirage',
    'mirageFlip',
    'civiliansSwap',
    'hollowCap',
    'oceanToll',
    'noBoardEngaged',
    'boardLink',
    'noMythosDraw',
    'plainToPursuit',
    'movesWith',
    'enterBoard',
    'floodCap',
    'linkRule',
    'openingPlay',
    'vehicle',
    'vehicleMove',
    'vehicleFlip',
    'vehicleLocked',
    'vehicleDry',
    'veiled',
    'sideLinks',
    'ringLink',
    'peekFlips',
    'spawnTired',
    'placeTag',
    'underDraw',
    'sharedLimit',
    'guard',
    'doomCarry',
    'stageBefore',
    'flipBranch',
    'flipJudge',
    'air',
    'swarm',
    'conceal',
    'patrol',
    'healthPer',
    'doomPer',
    'spawnPick',
    'spawnClues',
    'spawnDoom',
    'objective',
    'uses',
    'elderSign',
    'elderCount',
    'elderWin',
    'elderReveal',
    'elderSuccess',
    'handSize',
    'upkeepRule',
    'fixedToken',
    'whileHeld',
    'playDrawn',
    'usesBonus',
    'parleyMod',
    'openTop',
    'deckLock',
    'handByUnder',
    'whenSearched',
    'gameEnd',
    'turnGrant',
    'slot',
    'seal',
    'sealFromDrawn',
    'sealUse',
    'sealInstead',
    'cardRule',
    'playIf',
    'handPut',
    'redraw',
    'button',
    'note',
    'onEnter',
    'onReveal',
    'onFlip',
    'forced',
    'stat',
    'choiceStat',
    'extraActions',
    'attachShroud',
    'enemyMod',
    'always',
    'swarmCount',
    'dealSwap',
    'placeTest',
    'prey',
    'preyOnly',
    'act',
    'reveal',
    'revealChoice',
    'flipChoice',
    'flipGive',
    'keyword',
    'spawn',
    'spawnTrait',
    'commit',
    'onPlay',
    'permanent',
    'negativeIcons',
    'commitSpend',
    'commitSeal',
    'spentIcons',
    'mustCommit',
    'beneath',
    'spawnKey',
    'faction',
    'decideTwice',
    'strikeOne',
    'mutationExtra',
    'mutationHealth',
    'mutationDamage',
    'doomFixed',
    'doomAlone',
    'factionHunts',
    'givenConceal',
    'umbraForced',
    'umbraConceal',
    'umbraRule',
    'decoyShield',
    'umbraBar',
    'traitKeyword',
    'victoryZero',
    'drawInstead',
    'traitHurtAdvance',
    'locusStat',
    'standingCut',
    'playForOther',
    'forOthers',
    'searchInstead',
    'searchAfter',
    'searchEach',
    'doomEcho',
    'attachTo',
    'startsInPlay',
    'startsInHand',
    'startResources',
  ];
  const KIND_WORDS = {
    gate: '드나드는 문',
    always: '판에 있는 동안 늘',
    insteadDefeat: '쓰러지는 대신',
    foeInstead: '적이 쓰러지는 대신',
    insteadAdvance: '파멸로 넘어가는 대신',
    purgeUnder: '떠나면 밑 카드 빼기',
    leavePursuit: '떠나면 추격 영역으로',
    insteadDoom: '파멸이 놓이는 대신',
    incursion: '침습',
    resCarry: '넘길 때 자원 이어 가기',
    onBegin: '이 장이 되면',
    fleeTo: '달아나는 곳',
    foeClueDoom: '적 위 단서는 파멸로',
    keyChase: '열쇠 추격',
    swarmCount: '무리 수 셈',
    dealSwap: '패 바꾸기',
    payBlock: '단서 지불 막기',
    find: '조우 덱 · 버린 더미에서 찾기',
    story: '이야기 카드의 일',
    commitRule: '올리기 조건',
    iconRule: '조건 아이콘',
    onFlipEnemy: '적-장소로 뒤집히면',
    assistIcons: '남의 판정 아이콘',
    hostRule: '붙은 적의 규칙',
    whileCommitted: '올린 동안',
    sealedFirst: '봉인 먼저 뽑기',
    eventsToBottom: '낸 이벤트는 덱 밑으로',
    discardPlay: '버린 더미에서 내기',
    defeatShuffle: '쓰러지면 덱에 섞기',
    noDamage: '피해 안 받음',
    damageCap: '받는 피해 최대',
    shieldEnemies: '적 피해 막기',
    defeatNote: '쓰러지면 알림',
    alarmOn: '경보 수치 씀',
    alarmOnDefeat: '쓰러뜨리면 경보',
    flipOnDefeat: '쓰러지면 뒤집기',
    vehicleToll: '탑승물이 떠날 때 단서',
    vehicleLaunch: '탑승물 발사',
    mineCart: '광차',
    mineCartAgain: '광차 한 칸 더',
    rails: '선로',
    cartHold: '광차 붙듦',
    cartBlock: '광차 막음',
    cartBefore: '광차 움직이기 전',
    pinned: '밀 수 없는 장소',
    reachNext: '옆 칸에서도',
    huntTwice: '사냥꾼 한 번 더',
    refTwins: '난이도별 참조 카드',
    haunted: '유령',
    tekeliRule: '테켈리리',
    mirage: '신기루',
    mirageFlip: '신기루 뒤집으면',
    civiliansSwap: '민간인 없으면 바꾸기',
    hollowCap: '공허 한도',
    oceanToll: '바다 이동 행동',
    noBoardEngaged: '교전 중 탑승 막기',
    boardLink: '판 전체 연결',
    noMythosDraw: '신화 단계 조우 카드 없음',
    movesWith: '그 적과 늘 같은 장소',
    plainToPursuit: '출현 글 없는 적은 추격 영역',
    enterBoard: '뽑히면 판에 들어옴',
    floodCap: '범람 한도',
    linkRule: '글로 적힌 연결',
    openingPlay: '첫 손에 있으면 게임 시작에 냄',
    vehicle: '탑승물',
    vehicleMove: '탑승물 옮기기',
    vehicleFlip: '탑승물 시동',
    vehicleLocked: '탑승물 잠김',
    vehicleDry: '탑승물 안 범람 없음',
    veiled: '장막',
    sideLinks: '좌우 연결',
    ringLink: '시계 방향 연결',
    peekFlips: '보면 뒤집힘',
    spawnTired: '소진된 채 출현',
    placeTag: '장소 표시',
    underDraw: '장소 밑의 조우 카드 뽑기',
    sharedLimit: '단추들이 한도를 함께 쓰기',
    guard: '다른 조사자 피해 대신 받기',
    doomCarry: '넘길 때 파멸 이어 가기',
    doomKept: '넘길 때 치우지 않는 파멸',
    doomStays: '주요사건이 넘어가도 파멸이 남음',
    cosmosWays: '우주 덱에서 놓을 자리',
    cosmosInstead: '놓은 뒤 이동 대신 고를 일',
    stageBefore: '앞 장: ',
    flipBranch: '뒷면 — 기록지를 보고 답하기',
    flipJudge: '뒷면 물음을 기록 · 판으로 저절로 답하기',
    air: '숨이 막힘(완전 범람)',
    objective: '주요목적의 목표',
    uses: '사용 횟수',
    elderSign: '고대 표식 보정',
    elderCount: '고대 표식 — 마다 셈',
    elderWin: '고대 표식 — 자동 성공',
    elderReveal: '고대 표식 — 뽑자마자',
    elderSuccess: '고대 표식 — 성공하면',
    handSize: '손 크기',
    upkeepRule: '정비 때 더',
    fixedToken: '토큰값',
    whileHeld: '있는 동안',
    playDrawn: '뽑으면',
    usesBonus: '들어오는 토큰',
    parleyMod: '교섭 판정',
    openTop: '덱 위 공개',
    deckLock: '덱 잠금',
    handByUnder: '손 크기',
    whenSearched: '덱을 찾을 때',
    gameEnd: '게임이 끝날 때',
    turnGrant: '묶인 행동',
    condStat: '조건 능력치',
    handStats: '기본 능력치',
    selfCut: '제 비용 깎기',
    auraStat: '같은 장소 모두 능력치',
    slot: '슬롯 칸',
    seal: '토큰 봉인',
    sealFromDrawn: '봉인 출처',
    sealUse: '봉인 풀어 쓰기',
    sealInstead: '사라질 토큰 봉인',
    cardRule: '카드 규칙',
    playIf: '내는 조건',
    handPut: '손에서 들이기',
    redraw: '다시 뽑기',
    button: '단추',
    note: '참고 글',
    onEnter: '들어온 뒤',
    stat: '늘 붙는 능력치',
    choiceStat: '고른 능력의 수치',
    startAttach: '시작 카드 전에 붙이기',
    attachedPlay: '붙은 카드 내기',
    sideDeck: '시작 때 따로 덱',
    extraActions: '행동 수',
    attachShroud: '부착된 장소 장막값',
    forced: '강제 효과',
    act: '행동 능력',
    reveal: '폭로',
    revealChoice: '폭로 — 하나 고르기',
    flipChoice: '뒷면 — 하나 고르기',
    flipGive: '뒷면 — 맡길 조사자 고르기',
    keyword: '키워드',
    spawn: '출현 장소',
    spawnPick: '출현 장소(고르기)',
    spawnClues: '나타날 때 단서',
    healthPer: '조사자마다 체력',
    swarm: '무리',
    conceal: '은폐',
    patrol: '순찰',
    doomPer: '조사자마다 파멸 한도',
    spawnDoom: '나타날 때 파멸',
    spawnTrait: '출현 장소(특성)',
    onReveal: '공개할 때',
    onFlip: '넘길 때',
    commit: '올렸을 때',
    onPlay: '냈을 때',
    permanent: '영구',
    negativeIcons: '아이콘 빼기',
    commitSpend: '올릴 때 더 치르는 비용',
    commitSeal: '올릴 때 봉인',
    spentIcons: '쓴 만큼 아이콘',
    mustCommit: '꼭 올리기',
    beneath: '밑 카드',
    spawnKey: '나타날 때 열쇠',
    faction: '세력',
    decideTwice: '결정 둘',
    strikeOne: '공격 하나만',
    mutationExtra: '변이 더',
    mutationHealth: '변이마다 체력',
    mutationDamage: '변이마다 피해',
    doomFixed: '파멸 한도',
    doomAlone: '혼자일 때 파멸 한도',
    factionHunts: '세력 적이 사냥꾼으로',
    givenConceal: '이 장 동안 적이 얻는 은폐',
    umbraForced: '그림자 속에서 드러낼 때',
    umbraConceal: '그림자 속 은폐',
    umbraRule: '둘레의 은폐 카드를 드러낼 때',
    decoyShield: '미끼로 피해 막기',
    umbraBar: '둘레에 놓지 않음',
    traitKeyword: '이 장 동안 그 특성 적의 키워드',
    traitHurtAdvance: '그 특성 적이 피해를 받으면 넘김',
    locusStat: '거점 밖 능력치',
    standingCut: '늘 비용 깎기',
    playForOther: '남의 영역에 내기',
    forOthers: '남의 영역에 낼 수 있음',
    searchInstead: '덱 검색 대신 치유',
    searchAfter: '덱 검색 뒤 치유',
    searchEach: '같은 장소 모두 덱 검색',
    doomEcho: '플레이어 카드 파멸을 주요사건에도',
    attachTo: '붙는 대상',
    startsInPlay: '시작 자리',
    startsInHand: '시작 자리',
    startResources: '시작 자원',
  };

  /* ── 조사자 구문 추천 ──
     12-16 23:42 망령 「커스텀 조사자도 자동화 구문이나 추천기로 기본적인건 넣어볼 수 있게?」: 한국어 능력 글 · 고대 표식 칸에서 꼴이 정해진 것만 줄로 추천한다
     (공식 조사자를 영어 원문에서 읽는 tools/build_auto.py investigator_lines · elder_lines 와 같은 꼴). 추천은 넣기 전에 사람이 본다 — 못 읽은 능력은 추천하지 않는다.
     12-19 20:00 망령 「능력 구문 더 다양하게, 추천기도 더 정비」 · 「엘더 사인 효과도 … 커스텀 조사자들도 추천기」: 하는 일 · 때 · 비용 표를 넓히고, 늘 붙는 것(행동 · 칸 · 손 크기 ·
     시작 자원 · 능력치 · 토큰 무르기)과 고대 표식의 셈 · 자동 성공 · 공개 · 성공하면 · 「~해도 됩니다」 단추를 읽는다. 못 읽은 문장은 화면에 따로 보여 준다(suggestDetail). */
  const SUGGEST_SKILLS = { willpower: '의지', intellect: '지식', combat: '힘', agility: '민첩' };
  const SUGGEST_HARM = { 피해: '피해', 공포: '공포' };
  /* 하는 일: [꼴, (found) => [일들, 단추 이름]] — 위에서부터 처음 맞는 것. 「마다」 · 「대신」 · 조건(「~라면」)이 든 글은 읽지 않는다(suggestDoes). */
  const SUGGEST_DOES = [
    [/단서를 (\d)개 발견/, (found) => [['단서 발견 ' + found[1]], '단서 ' + found[1]]],
    [
      /카드를 (\d)장 뽑고,? 자원을 (\d)개 획득/,
      (found) => [['카드 뽑기 ' + found[1], '자원 +' + found[2]], '카드 ' + found[1] + '장 · 자원 ' + found[2]],
    ],
    [/자원을 (\d)개 획득/, (found) => [['자원 +' + found[1]], '자원 ' + found[1]]],
    [/카드를 (\d)장 뽑/, (found) => [['카드 뽑기 ' + found[1]], '카드 ' + found[1] + '장']],
    [/적 하나에게 피해를 (\d) 줍/, (found) => [['적 피해 ' + found[1]], '적 피해 ' + found[1]]],
    [/\[bless\] 토큰 1개와 \[curse\] 토큰 1개를 추가/, () => [['주머니 +bless', '주머니 +curse'], '축복 · 저주 넣기']],
    [/\[(bless|curse)\] 토큰을 1개 추가/, (found) => [['주머니 +' + found[1]], (found[1] === 'bless' ? '축복' : '저주') + ' 넣기']],
    [
      /조사자 한 명(?: 또는 \[\[조력자\]\] 자산 하나)?(?:의|에게서) (피해|공포)를 (\d) 회복/,
      (found) => [['치유 ' + SUGGEST_HARM[found[1]] + ' ' + found[2]], '같은 장소 조사자 ' + found[1] + ' ' + found[2] + ' 회복'],
    ],
    [/피해 (\d)(?:과|와) 공포 (\d)(?:을|를) 회복/, (found) => [['피해 -' + found[1], '공포 -' + found[2]], '피해 · 공포 회복']],
    [/(피해|공포)를 (\d) 회복/, (found) => [[found[1] + ' -' + found[2]], found[1] + ' ' + found[2] + ' 회복']],
    [/이어진 장소(?: 한 곳)?(?:으)?로 이동/, () => [['이어진 장소로 이동'], '이어진 장소로 이동']],
    [/덱 맨 위 카드 (\d)장 중에서 .*찾아(?:서)? 뽑/, (found) => [['덱 검색 ' + found[1]], '덱 위 ' + found[1] + '장에서 찾기']],
    [/덱에서 .*찾아(?:서)? (?:뽑|손으로)/, () => [['덱 검색 모두'], '덱에서 찾기']],
    [/추가로 행동(?:을)? (?:하나를 |1번 )?더 (?:수행)?해도 됩니다|행동을 1번 추가로/, () => [['행동 +1'], '추가 행동']],
  ];
  const SUGGEST_NOT_READ = /마다|대신|라면|다면|경우|선택합니다|선택해서|중 하나|자동 실패|[가-힣]면,/;
  /* 하는 일 꼴에 맞고 남은 글이 이 말들뿐일 때만 읽는다(「자산 하나를 손으로 가져오고 카드를 1장 뽑습니다」의 뒤쪽만 읽어 버리지 않게). */
  const SUGGEST_FILLER =
    /당신(?:은|이|의)|자신(?:이|의|은)|(?:당신이 )?위치한 장소(?:에 있는|에서|의)|혼돈 주머니에|이번 차례에|즉시|추가로|[습읍]니다|(?:아|어|해|시켜)?도 됩니다|시킵니다|합니다|니다|[\s,.!]/g;
  /* 고르는 창이 뜨는 일 — 고대 표식이면 저절로 하지 않고 판정 띠 단추로. */
  const SUGGEST_ASKS = /^(?:덱 검색|적 피해|치유|이어진 장소로 이동)/;

  function doesWhole(text) {
    for (const [pattern, build] of SUGGEST_DOES) {
      const found = text.match(pattern);
      if (found && !/[가-힣]/.test(text.replace(found[0], '').replace(SUGGEST_FILLER, ''))) {
        return build(found);
      }
    }
    return null;
  }
  /* 반응이 언제 터지는지(판정 띠에 띄울 때 — 구문 「때 …」). 차이가 붙은 것을 먼저 본다. */
  const SUGGEST_WHEN = [
    [/(?:차이 (\d) 이상으로|(\d) 이상 높은 차이로) 조사(?:하는 데|에) 성공한 후/, (found) => '조사 성공 차이 ' + (found[1] || found[2]) + '+'],
    [
      /(?:차이 (\d) 이상으로|(\d) 이상 높은 차이로) (?:적 하나를 )?회피(?:하는 데|에) 성공한 후/,
      (found) => '회피 성공 차이 ' + (found[1] || found[2]) + '+',
    ],
    [/(?:차이 (\d) 이상으로|(\d) 이상 높은 차이로) (?:능력 )?테스트에 성공한 후/, (found) => '판정 성공 차이 ' + (found[1] || found[2]) + '+'],
    [/적을? 하나(?:를)? 쓰러뜨린 후/, '적 쓰러뜨림'],
    [/^(?!.*차이).*조사(?:하는 데|에) 성공한 후/, '조사 성공'],
    [/^(?!.*차이).*회피(?:하는 데|에) 성공한 후/, '회피 성공'],
    [/^(?!.*차이).*(?:능력 )?테스트에 성공한 후/, '판정 성공'],
    [/(?:능력 )?테스트에 실패한 후/, '판정 실패'],
    [/카드를 1장 (?:소모|올린)한? 후/, '카드 1장 올림'],
    [/\[(skull|cultist|tablet|elder_thing|elder_sign|auto_fail|bless|curse)\] 토큰을 공개한 후/, (found) => '토큰 ' + found[1]],
  ];
  const SUGGEST_LIMITS = [
    [/(라운드|차례) ?당 1번/, ' (라운드 1회)'],
    [/단계 ?당 1번/, ' · 단계 1회'],
    [/(테스트|판정) ?당 1번/, ' · 판정 1회'],
    [/게임 ?당 1번/, ' (게임 1회)'],
  ];
  /* 능력의 비용(콜론 앞): [꼴, (found) => [이름에 붙일 말, 일들]]. 여기 없는 비용(소진 · 버리기 …)이 있으면 읽지 않는다. */
  const SUGGEST_COSTS = [
    [/자원을 (\d)개 소비/, (found) => ['자원 ' + found[1], ['필요 자원 ' + found[1], '자원 -' + found[1]]]],
    [/단서를 (\d)개 소비/, (found) => ['단서 ' + found[1], ['필요 단서 ' + found[1], '단서 -' + found[1]]]],
  ];
  /* 태그 없는 늘 붙는 문장: [꼴, (found) => 줄]. */
  const SUGGEST_CONSTANT = [
    [
      /추가로 행동(?:을)? (?:하나를 |1번 )?더 (?:수행)?해도 됩니다\.? ?단, 이 추가 행동은/,
      () => '단추 추가 행동 — 카드 글의 그 일에만 (라운드 1회): 행동 +1',
    ],
    [/차례 (?:동안|도중),? 당신은 (?:추가로 행동(?:을)? 1번 더|행동을 1번 추가로) (?:수행)?(?:해도 됩니다|할 수 있습니다)\.?$/, () => '행동: +1'],
    [/(손|마법|액세서리|신체|조력자|타로|머리) 슬롯이 (\d)칸 (?:추가|더)/, (found) => '칸: ' + found[1] + ' +' + found[2]],
    [/(?:최대 )?손 (?:카드 )?(?:한도|크기)(?:가|를)? (\d)장? (?:늘|증가|추가|더)/, (found) => '손 크기: +' + found[1]],
    [/(?:게임|시나리오)(?:을|를)? 시작할 때,? 자원을 (\d)개 (?:추가로|더)/, (found) => '시작 자원: +' + found[1]],
    [
      /(조사|전투|회피)(?:하는 동안|할 때|하는 중)?,? 당신은 \[(willpower|intellect|combat|agility)\] ?\+(\d)(?:을|를)? 얻습니다/,
      (found) => '능력치: ' + SUGGEST_SKILLS[found[2]] + ' +' + found[3] + ' ' + found[1] + ' 중',
    ],
    [
      /당신은 \[(willpower|intellect|combat|agility)\] ?\+(\d)(?:을|를)? 얻습니다/,
      (found) => '능력치: ' + SUGGEST_SKILLS[found[1]] + ' +' + found[2],
    ],
    [/혼돈 토큰을 공개할 때.*(?:취소|무르).*새로운? 혼돈 토큰을 공개/, () => '다시 뽑기: 아무거나'],
  ];
  const SUGGEST_ABILITY = /^\[(reaction|fast|free|action)\]\s*(?:\[action\]\s*)*(.*?)[:：]\s*(.+)$/;

  function firstMatch(table, text) {
    for (const [pattern, build] of table) {
      const found = text.match(pattern);
      if (found) {
        return typeof build === 'function' ? build(found) : build;
      }
    }
    return null;
  }

  /* 하는 일 글 → [일들, 이름] — 「~고, ~」로 이은 일은 차례로 읽고, 하나라도 못 읽으면 null. */
  function suggestDoes(text) {
    const body = String(text)
      .replace(/<[^>]+>/g, '')
      .replace(/\((?:라운드|차례|단계|테스트|판정|게임)[^)]*\)/g, '')
      .trim();
    if (!body || SUGGEST_NOT_READ.test(body)) {
      return null;
    }
    const whole = doesWhole(body);
    if (whole) {
      return whole;
    }
    const parts = body.split(/(?:하고|고),?\s+(?:그런 다음,?\s*)?|\.\s*(?:그런 다음,?\s*)?/).filter((part) => part.trim());
    const read = parts.map(doesWhole);
    return parts.length > 1 && read.every(Boolean) ? [read.flatMap((item) => item[0]), read.map((item) => item[1]).join(' · ')] : null;
  }

  /* 능력 한 줄 → 추천 줄(못 읽으면 ''). */
  function suggestAbility(line) {
    const constant = firstMatch(SUGGEST_CONSTANT, line);
    if (constant) {
      return constant;
    }
    const found = line.match(SUGGEST_ABILITY);
    const made = found && suggestDoes(found[3]);
    if (!made) {
      return '';
    }
    const kind = found[1];
    const actions = kind === 'action' ? (line.match(/\[action\]/g) || []).length : 0;
    const trigger = found[2].trim();
    const limit = firstMatch(SUGGEST_LIMITS, found[3]) || '';
    const timing = /^당신의 차례 (?:도중|동안)$/;
    const costParts = trigger
      .split(/[,，]\s*|\s*그리고\s*/)
      .map((part) => part.trim())
      .filter((part) => part && !(kind !== 'reaction' && timing.test(part)));
    const when = kind === 'reaction' ? firstMatch(SUGGEST_WHEN, trigger) || '' : '';
    const costs = costParts.map((part) => firstMatch(SUGGEST_COSTS, part));
    const freeTiming = !costParts.length;
    if (kind !== 'reaction' && trigger && !freeTiming && !costs.every(Boolean)) {
      return '';
    }
    if (kind === 'reaction' && /소비|버립|소진|제거합니다/.test(trigger) && !costs.some(Boolean)) {
      return '';
    }
    const paid = kind === 'reaction' ? costs.filter(Boolean) : freeTiming ? [] : costs;
    const steps = (when ? ['때 ' + when] : []).concat(
      actions ? ['행동 -' + actions] : [],
      paid.flatMap((cost) => cost[1]),
      made[0],
    );
    const tags = [actions ? '행동 ' + actions : ''].concat(paid.map((cost) => cost[0])).filter(Boolean);
    const label = (kind === 'reaction' ? '반응 — ' : '') + made[1] + (tags.length ? ' (' + tags.join(' · ') + ')' : '');
    const paren = limit.startsWith(' (');
    return '단추 ' + label + (paren ? '' : limit) + (paren ? limit : '') + ': ' + steps.join('; ');
  }

  /* 고대 표식의 「…마다 +n」 셈: [꼴, (found) => 셈 이름]. 셈 이름은 탁자의 ELDER_COUNTS 와 같은 말. */
  const SUGGEST_ELDER_EACH = [
    [/위치한 장소에 있는 단서/, () => '내 장소 단서'],
    [/위치한 장소에 있는 적/, () => '내 장소 적'],
    [/소진(?:된| 상태인) 적/, () => '소진된 적'],
    [/조종하는 \[\[(.+?)\]\](?: 자산| 카드)/, (found) => '특성 자산 ' + traitEnglish(found[1])],
    [/공개된 \[(bless|curse)\] 토큰/, (found) => '판정 토큰 ' + found[1]],
    [/주머니에 있는 \[(bless|curse)\] 토큰/, (found) => '주머니 ' + found[1]],
    [/손에 있는 카드/, () => '손 카드'],
    [/가진 공포|공포마다/, () => '공포'],
    [/가진 피해|피해마다/, () => '피해'],
    [/가진 자원|자원마다/, () => '자원'],
  ];

  /* 한국어 특성 → 영어 특성(탁자는 영어 특성으로 센다). 목록에 없으면 받은 글 그대로. */
  function traitEnglish(korean) {
    const list = MKH.data && MKH.data.traits ? MKH.data.traits() : [];
    const found = list.find((item) => item.ko === korean);
    return found ? found.en : korean;
  }

  /* 고대 표식 칸 → [{ line, from }] 와 못 읽은 문장. 첫 문장이 보정(「+1.」 · 「… 마다 +1」), 나머지는 문장마다. */
  function suggestElderDetail(elder) {
    const sentences = String(elder || '')
      .replace(/<[^>]+>/g, '')
      .replace(/^\[elder_sign\]\s*(?:효과)?\s*[:：]?\s*/, '')
      .split(/(?<=\.)\s+/)
      .map((sentence) => sentence.trim())
      .filter(Boolean);
    const items = [];
    const unread = [];
    const first = sentences[0] || '';
    const fixed = first.match(/^([+-]?\d+)\.?$/);
    const each = first.match(/^(.+?)마다 \+(\d)\.?$/);
    if (fixed) {
      items.push({ line: '고대 표식: ' + (Number(fixed[1]) > 0 ? '+' : '') + Number(fixed[1]), from: first });
    } else if (each) {
      const count = firstMatch(SUGGEST_ELDER_EACH, each[1]);
      items.push({ line: count ? '고대 표식: X = ' + count + (each[2] === '1' ? '' : ' ×' + each[2]) : '고대 표식: X', from: first });
    } else if (/^\+X\.?$/.test(first)) {
      items.push({ line: '고대 표식: X', from: first });
    } else if (first) {
      sentences.unshift('');
    }
    sentences.slice(1).forEach((sentence, index) => {
      const after = /^(?:그런 다음|그렇게 한다면|그 후)/.test(sentence);
      const line = after && unread.includes(sentences[index]) ? '' : suggestElderSentence(sentence);
      if (line) {
        items.push({ line, from: sentence });
      } else if (!/덱을 섞습니다/.test(sentence)) {
        unread.push(sentence);
      }
    });
    return { items, unread };
  }

  /* 고대 표식의 둘째 문장부터: 자동 성공 · 성공하면 · 「~해도 됩니다」(판정 띠 단추) · 그 밖(뽑자마자). */
  function suggestElderSentence(sentence) {
    const named = sentence.match(/^‘(.+?)’(?:이|가) 플레이 상태라면,? (?:\+\d+ 대신 )?(?:당신은 )?자동 성공합니다\.?$/);
    if (named) {
      return '고대 표식 자동 성공: 플레이 중 ' + named[1];
    }
    if (/^(?:당신이 )?위치한 장소에 소진(?:된| 상태인) 적이 있다면,? (?:그 대신 )?(?:당신은 )?자동 성공합니다\.?$/.test(sentence)) {
      return '고대 표식 자동 성공: 내 장소 소진된 적';
    }
    if (/^(?:당신은 )?자동 성공합니다\.?$/.test(sentence)) {
      return '고대 표식 자동 성공';
    }
    const success = sentence.match(/^성공하면,? (.+)$/);
    if (success) {
      const made = !/도 됩니다/.test(success[1]) && suggestDoes(success[1]);
      return made ? '고대 표식 성공하면: ' + made[0].join('; ') : '';
    }
    const made = suggestDoes(sentence.replace(/^이번 (?:능력 )?테스트가 끝난 후,?\s*/, '').replace(/^당신은\s*/, ''));
    if (!made) {
      return '';
    }
    const asks = /도 됩니다/.test(sentence) || made[0].some((step) => SUGGEST_ASKS.test(step));
    return asks ? '단추 고대 표식 — ' + made[1] + ': 때 토큰 elder_sign; ' + made[0].join('; ') : '고대 표식 공개: ' + made[0].join('; ');
  }

  /* 조사자 문서(능력 글 · 고대 표식 칸)에서 추천 줄과 못 읽은 문장 — 이미 적힌 줄은 뺀다. */
  function suggestDetail(ability, elder, have = []) {
    const items = [];
    const unread = [];
    String(ability || '')
      .split('\n')
      .map((line) => line.replace(/<[^>]+>/g, '').trim())
      .filter(Boolean)
      .forEach((line) => {
        const made = suggestAbility(line);
        if (made) {
          items.push({ line: made, from: line });
        } else {
          unread.push(line);
        }
      });
    const elderPart = suggestElderDetail(elder);
    const seen = new Set(have);
    const fresh = items.concat(elderPart.items).filter((item) => !seen.has(item.line) && seen.add(item.line));
    return { items: fresh, unread: unread.concat(elderPart.unread) };
  }

  function suggestInvestigator(ability, elder, have = []) {
    return suggestDetail(ability, elder, have).items.map((item) => item.line);
  }

  /* 12-19 20:00 망령 「커스텀 조사자는 저거 능력 구문 더 다양하게」: 커스텀 조사자의 본보기 줄은 조사자 카드에 쓰는 것만 묶음으로(전에는 카드 구문 100줄 남짓을 다 늘어놓았다).
     [묶음 이름, 구문 종류들, 표] — 표가 EFFECTS 면 단추 줄 안에 「; 」로 잇는 일. */
  const INVESTIGATOR_GROUPS = [
    ['고대 표식', ['elderSign', 'elderCount', 'elderWin', 'elderReveal', 'elderSuccess'], 'lines'],
    [
      '늘 붙는 것',
      [
        'stat',
        'condStat',
        'handStats',
        'extraActions',
        'slot',
        'handSize',
        'startResources',
        'redraw',
        'upkeepRule',
        'usesBonus',
        'parleyMod',
        'openTop',
      ],
      'lines',
    ],
    [
      '단추',
      [],
      'lines',
      [
        ['반응 — 판정 띠에(때)', '단추 반응 — 단서 1 (라운드 1회): 때 조사 성공; 단서 발견 1'],
        ['신속 — 자원 내고 보정', '단추 의지 +1 (자원 1): 필요 판정 의지; 필요 자원 1; 자원 -1; 판정 보정 +1'],
        ['행동 — 행동 쓰는 능력', '단추 자원 2 (행동 1): 행동 -1; 자원 +2'],
        ['고대 표식 — 「~해도 됩니다」', '단추 고대 표식 — 피해 1 회복: 때 토큰 elder_sign; 피해 -1'],
        ['추가 행동 — 정해진 일에만', '단추 추가 행동 — 카드 글의 그 일에만 (라운드 1회): 행동 +1'],
      ],
    ],
    [
      '단추 안의 일',
      [
        'when',
        'needResources',
        'needTest',
        'need',
        'resources',
        'draw',
        'discover',
        'heal',
        'damage',
        'horror',
        'clues',
        'actions',
        'hitEnemy',
        'autoEvade',
        'bagAdd',
        'searchDeck',
        'moveNext',
        'testMod',
        'phaseBoost',
        'pickSeat',
        'tell',
      ],
      'effects',
    ],
  ];

  function investigatorGuide() {
    return INVESTIGATOR_GROUPS.map(([name, kinds, from, extra = []]) => {
      const rows = (from === 'lines' ? SYNTAX : EFFECTS).filter((row) => row[3] && kinds.includes(row[1]));
      return { name, effects: from === 'effects', rows: rows.map((row) => row[3]).concat(extra) };
    }).filter((group) => group.rows.length);
  }

  function cardGuide() {
    const examples = (table) => table.filter((row) => row[3]).map((row) => row[3]);
    return { lines: examples(SYNTAX.filter((row) => CARD_KINDS.includes(row[1]))), effects: examples(EFFECTS) };
  }

  /* 12-09 15:37 망령 「자작 시나리오 제작도 저거랑 연동해서」: 시나리오 참조 카드에 적는 줄의 본보기(준비 · 질문 · 진행 단추).
     본보기 안의 PLACEHOLDER 는 카드 번호가 들어갈 자리 — 편집 칸에서 그 시나리오의 카드를 누르면 채워진다. */
  const PLACEHOLDER = '<카드>';

  function sceneGuide() {
    return { lines: SYNTAX.filter((row) => row[3] && !CARD_KINDS.includes(row[1])).map((row) => row[3]), effects: [] };
  }

  /* 12-23 망령 「사건 말고 이벤트로 해둬」 · 「기술도 능력으로 바꾸죠」: 카드 종류 이름을 카드 글대로 바꿨다 — 전에 커스텀 카드에 적어 둔 옛 이름의 줄도 그대로 읽는다(「주요사건」 · 더미 이름 · 「사건 장소」는 그대로). */
  const EVENT_JOSA = { 으로: '로', 이면: '면', 을: '를', 은: '는', 과: '와' };

  function renamed(line) {
    return line
      .replace(/(주요 ?)?사건(?! 장소|의_)(으로|이면|을|은|과)?/g, (all, main, josa) => (main ? all : '이벤트' + (josa ? EVENT_JOSA[josa] : '')))
      .replace(/기술(?=[ :;}|만]|$)/g, '능력');
  }

  /* 줄 하나가 카드 구문으로 읽히는지: { ok, note(무엇으로 읽혔는지 · 왜 안 되는지) }. forScenario = 시나리오 참조 카드(시나리오 구문도 읽는다). */
  /* 12-23 넘기면 · 공개하면 · 진행 단추 줄의 뒷부분(세팅 일)은 읽히는지 보지 않아 틀린 일도 통과했다 — 여기서 같이 본다. */
  const DOES_KINDS = ['onFlip', 'onBegin', 'onReveal', 'sceneButton', 'afterAside'];

  /* 묶음 「{…}」 · 결정 · 「만약」 안쪽 깊은 데 있는 못 읽은 일 · 조건까지 — 겉만 보면 통과하고 판에서야 「모르는 구문」이 떴다. */
  function deepUnknown(value) {
    if (!value || typeof value !== 'object') {
      return [];
    }
    const own = (value.op === 'unknown' || value.kind === 'unknown') && value.text ? [value.text] : [];
    return own.concat(Object.values(value).flatMap(deepUnknown), Array.isArray(value) ? looseFails(value) : []);
  }

  /* 「조사자마다 판정: 판정 의지 3 그리고 실패하면 …」 — 묶음 없이 적으면 「실패하면」이 첫 사람 판정에만 걸린다. */
  function looseFails(effects) {
    return effects
      .filter((effect, index) => effect && effect.op === 'eachTest' && /^fail/.test((effects[index + 1] || {}).op || ''))
      .map(() => '「조사자마다 판정: 」 뒤의 판정과 「실패하면」은 { } 로 묶어 주세요');
  }

  function unknownSteps(parsed) {
    const texts = parsed.kind === 'flipBranch' ? parsed.options.map((option) => option.does) : DOES_KINDS.includes(parsed.kind) ? [parsed.does] : [];
    const steps = texts.filter(Boolean).flatMap(sceneSteps);
    return steps
      .filter((step) => step.kind !== 'step')
      .map((step) => step.line)
      .concat(deepUnknown(parsed), deepUnknown(steps));
  }

  function check(line, forScenario) {
    if (line.includes(PLACEHOLDER)) {
      return { ok: false, note: PLACEHOLDER + ' 자리에 카드를 넣어 주세요(아래 카드 딱지를 눌러요).' };
    }
    const parsed = parse(renamed(line));
    if (parsed.kind === 'unknown') {
      return { ok: false, note: '모르는 구문이에요.' };
    }
    const lostSteps = unknownSteps(parsed);
    if (lostSteps.length) {
      return { ok: false, note: '모르는 일: ' + lostSteps.join(' / ') };
    }
    if (forScenario) {
      return { ok: true, note: KIND_WORDS[parsed.kind] || '시나리오 구문' };
    }
    if (!CARD_KINDS.includes(parsed.kind)) {
      return { ok: false, note: '시나리오 구문이라 카드에서는 읽지 않아요.' };
    }
    if (parsed.kind === 'flipJudge') {
      return { ok: true, note: KIND_WORDS.flipJudge };
    }
    if (parsed.kind === 'flipBranch') {
      return { ok: true, note: KIND_WORDS.flipBranch };
    }
    if (parsed.kind === 'always') {
      const bad = parsed.parts.filter((part) => part.bad).map((part) => part.bad);
      const lost = parsed.conds.some((cond) => cond.kind === 'unknown') ? ['조건'] : [];
      return bad.concat(lost).length ? { ok: false, note: '모르는 조각: ' + bad.concat(lost).join(' / ') } : { ok: true, note: KIND_WORDS.always };
    }
    if (['playIf', 'handPut'].includes(parsed.kind)) {
      const lost = parsed.conds.filter((cond) => cond.kind === 'unknown').map((cond) => cond.text);
      return lost.length ? { ok: false, note: '모르는 조건: ' + lost.join(' / ') } : { ok: true, note: KIND_WORDS[parsed.kind] };
    }
    const optionEffects = (parsed.options || []).flatMap((option) => option.effects || []);
    const effects = parsed.act
      ? parsed.act.effects
      : parsed.commit
        ? parsed.commit.success.concat(parsed.commit.fail, parsed.commit.onCommit, ...parsed.commit.margin.map((entry) => entry.success))
        : parsed.effects || optionEffects;
    const unknown = effects.filter((effect) => effect.op === 'unknown').map((effect) => effect.text);
    if (unknown.length) {
      return { ok: false, note: '모르는 일: ' + unknown.join(' / ') };
    }
    if (parsed.act && !parsed.act.kind) {
      return { ok: false, note: '조사 · 전투 · 회피 중 하나를 적어 주세요.' };
    }
    const named =
      parsed.kind === 'button'
        ? ' 「' + parsed.label + '」 — 일 ' + parsed.effects.length + '가지'
        : parsed.act
          ? ' 「' + parsed.act.label + '」'
          : '';
    return { ok: true, note: KIND_WORDS[parsed.kind] + named };
  }

  /* 카드(또는 시나리오 참조 카드)의 구문 줄: 기본 DB 의 것 + 커스텀 문서의 auto 칸. */
  /* 12-23 헴록 베일 점검: 줄에 적힌 카드 번호 · 찾는 번호를 카드 자료의 번호로(js/data.js trueCode — 「10706」 ↔ 「10706a」). 조우 자료를 받기 전에 읽은 줄은 적어 두지 않는다. */
  const LINE_CODES = /(?<![\dA-Za-z])\d{5}a?(?![\da-z])/g;
  const trueLines = new Map();

  function trueLine(line) {
    if (trueLines.has(line)) {
      return trueLines.get(line);
    }
    const codes = line.match(LINE_CODES) || [];
    const made = codes.length ? line.replace(LINE_CODES, (code) => MKH.data.trueCode(code)) : line;
    if (codes.every((code) => MKH.data.card(code))) {
      trueLines.set(line, made);
    }
    return made;
  }

  const officialLines = (bucket, code) => (db[bucket][code] || db[bucket][MKH.data.trueCode(code)] || []).map(trueLine);

  function linesOf(bucket, code) {
    const custom = (MKH.data.card(code) || {}).auto || [];
    return officialLines(bucket, code).concat(custom.map(renamed));
  }

  /* 12-22 점검: 같은 줄을 부를 때마다 표 전체와 다시 견줘 판정 하나에 0.1초 가까이 걸렸다 — 한 번 읽은 줄은 적어 두고, 쓰는 쪽이 고쳐도 되게 사본을 준다. */
  const readLines = new Map();

  function readOnce(line) {
    if (!readLines.has(line)) {
      readLines.set(line, parse(line));
    }
    return readLines.get(line);
  }

  function effects(bucket, code, kind) {
    return linesOf(bucket, code)
      .map(readOnce)
      .filter((effect) => effect.kind === kind)
      .map((effect) => structuredClone(effect));
  }

  /* 자산이 들어올 때 얹는 토큰 수(사용 횟수). investigators = 조사자 수. */
  function startingUses(code, investigators) {
    return effects('cards', code, 'uses').reduce((sum, use) => sum + (use.count || use.perInvestigator * investigators), 0);
  }

  /* 이 카드에 얹는 토큰의 종류 이름(구문 「사용: 탄약 4」의 「탄약」). 구문이 없으면 빈 글. TTS 자료에 영어로 적힌 종류는 표 USE_WORDS 로 옮긴다. */
  const USE_WORDS = {
    Universal: '토큰',
    Horror: '공포',
    Damage: '피해',
    Doom: '파멸',
    Key: '열쇠',
    Click: '째깍',
    Shell: '대구경탄',
    Inspiration: '영감',
    Bounty: '현상금',
    Chance: '기회',
    Growth: '생장',
    Renown: '명성',
    Wish: '염원',
    Discovery: '발견',
    Obligation: '의무',
    Sign: '징조',
    Suspicion: '의심',
    Portent: '전조',
    Obsession: '집착',
    Brilliance: '광휘',
    Truth: '진실',
    Arrow: '화살',
    Rumor: '소문',
    Corruption: '타락',
    Leads: '실마리',
    Try: '시도',
    Aether: '에테르',
    /* TTS 도우미가 「쓸 수 있는 횟수」로 단 것(카드 글에는 토큰 이름이 없다). */
    Explore: '횟수',
    PlayItem: '횟수',
    Fight: '횟수',
    Move: '횟수',
    Reaction: '횟수',
    Engage: '횟수',
  };

  function usesLabel(code) {
    const [use] = effects('cards', code, 'uses');
    return use ? USE_WORDS[use.type] || use.type : '';
  }

  /* 이 카드가 플레이 영역에 있는 동안 늘려 주는 슬롯 칸 수(구문 「칸: 조력자 +1」). */
  function slotBonus(code, slot) {
    return effects('cards', code, 'slot')
      .filter((effect) => effect.slot === slot)
      .reduce((sum, effect) => sum + effect.by, 0);
  }

