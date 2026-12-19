/* 자동화 구문 DB 읽기. data/auto.json 은 tools/build_auto.py 가 TTS 모드(SCED)의 자료에서 만들고, 손으로 보탠 줄은 tools/auto_manual.json 에 둔다.
   12-09 망령 「카드 중에 자동화 스크립트들 있는 거 … 구문 DB 에 넣어둬. 마찬가지로 시나리오 자동화도 기본 DB 에서 작업해」:
   카드 · 시나리오의 자동화는 코드에 박지 않고 구문 줄(한 줄 = 한 가지 일)로 DB 에 둔다. 탁자(room/)는 이 줄을 읽어 움직이고, 카드 DB · 시나리오 DB 는 그대로 보여 준다.
   커스텀 카드 · 오리지널 시나리오는 문서의 auto 칸(줄 목록)에 같은 꼴로 적으면 된다. */
MKH.auto = (function () {
  let db = { assets: { chaos: {} }, cards: {}, scen: {} };
  const DIFFICULTY_WORDS = { easy: '쉬움', standard: '보통', hard: '어려움', expert: '전문가' };
  const SIDE_WORDS = { front: '앞', back: '뒤' };
  /* 12-19 교섭 단추의 「이 카드 …」 일이 읽는 말(EFFECTS 의 selfTo · selfToken · selfIf). */
  const SELF_DESTS = { '승점 더미로': 'victory', '게임에서 빼기': 'gone', '따로 두기': 'aside' };
  const SELF_TOKENS = { 단서: 'clues', 자원: 'res', 파멸: 'doom' };
  const SELF_BY = { '모두 제거': null, 차이만큼: 'margin' };
  /* 카드 단추가 하는 일의 표: [꼴, 동작 이름(room/state.js 의 CARD_EFFECTS 가 실행), 읽은 값]. 「단추 <이름>: <일>; <일>」의 <일> 하나하나.
     12-09 망령 「카드 작업 먼저」: TTS 카드 스크립트의 단추를 카드마다 코드로 짜지 않고, 이 일들의 조합으로 DB 에 적는다. */
  const EFFECTS = [
    [
      /^필요 (\S+) (>=|>) (\S+)$/,
      'need',
      (found) => ({ left: found[1], more: found[2] === '>', right: found[3] }),
      ['조건(모자라면 멈춤)', '필요 토큰 > 0'],
    ],
    [/^필요 준비됨$/, 'needReady', () => ({}), ['준비된 카드만', '필요 준비됨']],
    /* 12-17 01:38 망령 「참고: 고른 가설은 채팅에 적어 두고 … 실제로 작동은 안 하는 듯?」(실험적 가설): 라운드마다 고른 준거를 카드에 적어 두고(item.hypothesis),
       그 준거의 반응 단추만 쓸 수 있게. 라운드가 시작되면 비우고 다시 고르라고 알린다. */
    [/^가설 비우기$/, 'hypothesisClear', () => ({}), ['고른 준거 비우기(라운드 시작)', '가설 비우기']],
    [/^가설 (.+)$/, 'hypothesis', (found) => ({ name: found[1] }), ['이번 라운드 준거를 이 카드에 적기', '가설 2 이상 차로 실패']],
    /* 12-17 02:39 망령 「라운드 시작시에 강제로 가설 고르게 창 띄우기」: 그 이름으로 시작하는 이 카드의 단추들을 고르는 창을 카드 주인에게 띄운다(판 위 띠에도 남는다). */
    /* 12-17 02:52 망령 「추천대로 해둬」(은코시 마바티 · 붉은 장갑을 낀 남자 · 살아있는 잉크): 「고름 …」은 「가설 …」과 같은 일 — 이 카드에 고른 것을 적는다(item.hypothesis).
       「같은 장소 누구나」 = 이 카드 주인과 같은 장소의 조사자가 판정할 때도 판정 띠에 띄운다. 「인장으로 바꾸기」 = 방금 뽑은 추종자 · 석판 · 옛 존재를 주머니에 되돌리고 고른 토큰을 대신 공개. */
    [/^고름 (.+)$/, 'hypothesis', (found) => ({ name: found[1] }), ['고른 것을 이 카드에 적기', '고름 skull']],
    [/^필요 고름 (.+)$/, 'needHypothesis', (found) => ({ name: found[1] }), ['고른 것이 그것일 때만(「있음」 = 아무거나)', '필요 고름 있음']],
    [/^같은 장소 누구나$/, 'anyHere', () => ({}), ['같은 장소의 다른 조사자 판정에도 띄우기', '같은 장소 누구나']],
    [
      /^인장으로 바꾸기$/,
      'sigilSwap',
      () => ({ tokens: ['cultist', 'tablet', 'elder_thing'] }),
      ['뽑은 기호 토큰을 고른 토큰으로 바꾸기', '인장으로 바꾸기'],
    ],
    /* 12-17 03:21 팀원 제보 「계획 엄수 구문이 없이 그냥 깡통」 · 망령 「암시장도 그렇고 tts 쪽에 이런거 자동화 되있을텐데」: 카드 밑에 붙이는 카드(SCED 덱 불러오기의 cardsWithAttachments ·
       AttachmentHelper 와 같은 카드들). 「붙일 카드 고르기 <찾는 것>」 = 덱(이나 덱 위 n장)에서 골라 이 카드 밑에, 「붙은 카드 뽑기」 = 붙은 카드 하나를 손으로(창),
       「시장 보기 n」 = 밑에 쌓은 덱의 위 n장을 펴고 자원 1 로 하나 사기, 「암시장 n」 = 조사자들 덱 위에서 n장을 펴서 누구나 내는 자리에(다음 조사 단계에 주인 덱으로). */
    [
      /^붙일 카드 고르기 (.+)$/,
      'attachAsk',
      (found) => ({ spec: attachSpec(found[1]) }),
      ['덱에서 골라 이 카드 밑에', '붙일 카드 고르기 위 6 카드 Item|Supply 3장'],
    ],
    [/^붙은 카드 뽑기$/, 'drawAttached', () => ({}), ['붙은 카드 하나를 손으로(창)', '붙은 카드 뽑기']],
    [/^시장 보기 (\d+)$/, 'marketPeek', (found) => ({ count: Number(found[1]) }), ['밑에 쌓은 덱 위 n장 펴기', '시장 보기 2']],
    [/^암시장 (\d+)$/, 'blackMarket', (found) => ({ count: Number(found[1]) }), ['조사자 덱 위에서 n장 펴 두기', '암시장 5']],
    /* 12-17 03:31 망령 「응」(덱 불러오기 쪽 남은 것 — 조 다이아몬드 직감 덱 · 평행 짐 컬버 영혼 덱): 따로 덱(seat.sideDecks[이름])을 다루는 일.
       「따로 덱 공개 <이름> 비용 -n」 = 위 한 장을 펴 두기(손처럼 내기 — 비용 −n), 「따로 덱 되돌리기 <이름>」 = 펴 둔 채 남은 것을 되돌려 섞기, 「따로 덱 붙이기 <이름>」 = 위 한 장을 이 카드 밑에,
       「따로 덱 넣기 <이름> <찾는 것>」 = 버린 더미에서 골라 그 덱 맨 밑에(창). */
    [
      /^따로 덱 공개 (\S+ \S+) 비용 -(\d+)$/,
      'sideReveal',
      (found) => ({ name: found[1], cut: Number(found[2]) }),
      ['따로 덱 위 한 장 펴 두기', '따로 덱 공개 직감 덱 비용 -2'],
    ],
    [/^따로 덱 되돌리기 (.+)$/, 'sideReturn', (found) => ({ name: found[1] }), ['펴 둔 카드 되돌려 섞기', '따로 덱 되돌리기 직감 덱']],
    [/^따로 덱 붙이기 (.+)$/, 'sideAttach', (found) => ({ name: found[1] }), ['따로 덱 위 한 장을 이 카드 밑에', '따로 덱 붙이기 영혼 덱']],
    [
      /^따로 덱 넣기 (\S+ \S+) (.+)$/,
      'sideBury',
      (found) => ({ name: found[1], spec: attachSpec('덱 ' + found[2] + ' 1장') }),
      ['버린 더미에서 골라 그 덱 밑에', '따로 덱 넣기 직감 덱 사건 Insight'],
    ],
    [/^고르기 창 (.+)$/, 'askButtons', (found) => ({ prefix: found[1] }), ['그 이름으로 시작하는 단추를 고르는 창 띄우기', '고르기 창 준거 고르기']],
    [
      /^필요 가설 (.+)$/,
      'needHypothesis',
      (found) => ({ name: found[1] }),
      ['고른 준거가 그것일 때만(「있음」 = 아무거나 골랐으면)', '필요 가설 2 이상 차로 실패'],
    ],
    /* 12-17 02:34 망령 「실험적 가설이 업그레이드 된 뒤로 … 눌러도 증거가 쌓이거나 소진되지 않네요」: 맞춤형 카드의 향상을 연 뒤에만 쓰는 단추(n = 시트 향상 칸의 차례, 1부터)와
       누르면 할 일을 알리기만 하는 일(비용 낮추기처럼 탁자가 따로 들고 있지 않은 것). */
    [/^필요 향상 (\d+)$/, 'needUpgrade', (found) => ({ index: Number(found[1]) - 1 }), ['맞춤형 카드의 그 향상을 열었을 때만', '필요 향상 6']],
    [/^알림 (.+)$/, 'tell', (found) => ({ text: found[1] }), ['할 일을 기록에 알리기', '알림 다음 카드 비용을 3 낮춰 주세요']],
    /* 12-10 00:22 망령 「플레이어 카드 중에선 자동화 할 거 있는지 봐봐」: 재능 카드(체력 단련 · 과민한 지각 …)의 「자원 1: 이 판정에 +1」 단추가 쓰는 조건과 일. */
    /* 12-19 아컴(외부 신들의 전쟁)의 「자원 1[조사자당]」: 뒤에 「인원」이 붙으면 조사자 수만큼 곱한다(필요 자원 · 자원 둘 다). */
    [
      /^필요 자원 (\d+)(인원)?$/,
      'needResources',
      (found) => ({ count: Number(found[1]), per: Boolean(found[2]) }),
      ['자원이 그만큼 있을 때만(인원 = 조사자당)', '필요 자원 1'],
    ],
    [
      /^필요 판정 (의지|지식|힘|민첩)(?: ((?:조사|전투|회피)(?:\|(?:조사|전투|회피))*))?$/,
      'needTest',
      /* 12-17 08:36: 뒤에 「조사|전투」 처럼 판정 종류를 적으면 그 판정일 때만(빈틈없는 논법 · 인내력의 「조사 · 교섭이면 +2」). */
      (found) => ({ skill: SKILL_KEYS[found[1]], kinds: found[2] ? found[2].split('|').map((word) => TEST_KIND_KEYS[word]) : null }),
      ['내가 그 능력으로 판정 중일 때만', '필요 판정 의지'],
    ],
    /* 12-10 00:35 망령 「응 계속 해」(대상 고르기): 대상을 골라야 하는 일 — 누르면 탁자가 후보(같은 장소의 적 · 조사자)를 묻는다. */
    [/^적 피해 (\d+)$/, 'hitEnemy', (found) => ({ count: Number(found[1]), target: 'enemy' }), ['같은 장소의 적 하나에게 피해', '적 피해 1']],
    /* 12-19 외부 신들의 전쟁 거리 세 장: 「그 특성 장소의 (그 특성이 아닌) 적」 — 같은 장소가 아니어도 고른다. */
    [
      /^적 피해 (\d+) @ 장소 특성 (.+?)(?: 빼고 (.+))?$/,
      'hitEnemy',
      (found) => ({ count: Number(found[1]), target: 'enemy', placeTrait: found[2], notTrait: found[3] || '' }),
      ['그 특성 장소의 적 하나에게 피해(빼고 = 그 특성 적은 못 고름)', '적 피해 3 @ 장소 특성 Providence 빼고 Ancient One'],
    ],
    [
      /^치유 (피해|공포|피해\|공포) (\d+)$/,
      'heal',
      (found) => ({ kinds: found[1].split('|').map((word) => TAKE_KEYS[word]), count: Number(found[2]), target: 'heal' }),
      ['같은 장소의 조사자 하나를 치유', '치유 피해|공포 1'],
    ],
    /* 12-10 01:40 망령 「692 노트 읽고 계속」(반응 단추를 더 맞는 자리에만): 반응이 언제 터지는지. 판정 띠에 그 단추를 띄울 때만 쓰고, 누르는 것은 막지 않는다. */
    [
      /^때 (조사 성공|회피 성공|판정 성공|판정 실패|적 쓰러뜨림|카드 1장 올림|토큰 [a-z_]+(?:\|[a-z_]+)*)(?: 차이 (\d+)(\+|(?:\|\d+)*))?$/,
      'when',
      (found) => ({ when: found[1], margin: whenMargin(found) }),
      ['판정 띠에 띄울 때(조사 성공 뒤 …)', '때 조사 성공'],
    ],
    [/^덱 검색 (\d+|모두)$/, 'searchDeck', (found) => ({ count: Number(found[1]) || 0 }), ['덱 위 N장(모두)에서 찾아 뽑기', '덱 검색 3']],
    [/^판정 보정 ([+-]\d+)$/, 'testMod', (found) => ({ by: Number(found[1]) }), ['지금 판정의 보정', '판정 보정 +1']],
    [/^주머니 \+(\S+)$/, 'bagAdd', (found) => ({ token: found[1] }), ['주머니에 토큰 넣기', '주머니 +bless']],
    [/^주머니 -(\S+)$/, 'bagRemove', (found) => ({ token: found[1] }), ['주머니에서 토큰 빼기', '주머니 -curse']],
    [/^주머니에서 판정에 (\S+)$/, 'bagToTest', (found) => ({ token: found[1] })],
    [/^토큰 → 행동$/, 'tokensToActions', () => ({})],
    [/^봉인 (\S+)$/, 'sealOne', (found) => ({ token: found[1] })],
    [/^봉인 우선 (\S+) (\d+)$/, 'sealPriority', (found) => ({ tokens: found[1].split('|'), count: Number(found[2]) })],
    [/^봉인 모두 풀기$/, 'releaseAll', () => ({})],
    [/^정비 자원 켜고 끄기$/, 'toggleUpkeepResource', () => ({})],
    /* 12-14 망령 「계속 할거 해」(고르기 폭로): 「단서 1 소모」 — 가진 단서가 모자라면 그 선택지는 고를 수 없다(room/state.js chooseReveal). */
    [/^단서 ([+-]\d+)$/, 'clues', (found) => ({ by: Number(found[1]) }), ['가진 단서', '단서 -1']],
    [/^자원 ([+-]\d+)(인원)?$/, 'resources', (found) => ({ by: Number(found[1]), per: Boolean(found[2]) }), ['자원(인원 = 조사자당)', '자원 +2']],
    [/^행동 ([+-]\d+)$/, 'actions', (found) => ({ by: Number(found[1]) }), ['행동', '행동 +1']],
    [/^피해 ([+-]\d+)$/, 'damage', (found) => ({ by: Number(found[1]) }), ['피해(− 는 치유)', '피해 -1']],
    [/^공포 ([+-]\d+)$/, 'horror', (found) => ({ by: Number(found[1]) }), ['공포(− 는 치유)', '공포 +1']],
    [
      /^카드 뽑기 차이만큼 최대 (\d+)$/,
      'drawByMargin',
      (found) => ({ max: Number(found[1]) }),
      ['성공한 차이만큼 카드 뽑기(최대 n)', '카드 뽑기 차이만큼 최대 5'],
    ],
    [/^판정한 적 회피$/, 'evadeTested', () => ({}), ['방금 공격한 적을 저절로 회피(소진 · 교전 풀기)', '판정한 적 회피']],
    [/^카드 뽑기 (\d+)$/, 'draw', (found) => ({ count: Number(found[1]) }), ['카드 뽑기', '카드 뽑기 1']],
    [/^덱 버리기 (\d+)$/, 'mill', (found) => ({ count: Number(found[1]) }), ['덱 위에서 버리기', '덱 버리기 3']],
    [/^소진$/, 'exhaust', () => ({}), ['이 카드 소진', '소진']],
    [/^준비$/, 'ready', () => ({}), ['이 카드 준비', '준비']],
    [/^토큰 ([+-]\d+)$/, 'tokens', (found) => ({ by: Number(found[1]) }), ['이 카드의 토큰', '토큰 -1']],
    [/^토큰 채우기 (\d+)$/, 'refill', (found) => ({ count: Number(found[1]) }), ['토큰을 그 수까지 채우기', '토큰 채우기 4']],
    [/^토큰 → 자원$/, 'cashOut', () => ({}), ['토큰을 모두 자원으로', '토큰 → 자원']],
    [/^토큰 비우기$/, 'clearTokens', () => ({}), ['토큰 비우기', '토큰 비우기']],
    [
      /^토큰 보충 (\d+|모두)$/,
      'replenish',
      (found) => ({ count: found[1] === '모두' ? 0 : Number(found[1]) }),
      ['사용 토큰을 처음 수까지 보충', '토큰 보충 1'],
    ],
    [/^조우 덱 위 (\d+)장에 섞기$/, 'intoEncounterTop', (found) => ({ count: Number(found[1]) })],
    [/^덱 밑으로$/, 'underDeck', () => ({}), ['이 카드를 덱 밑으로', '덱 밑으로']],
    /* 12-09 23:00 망령 「폭로 … 작업해보고」: 재앙의 폭로(「폭로: …」)가 쓰는 일들. 단추에도 같이 쓴다. */
    [/^파멸 ([+-]\d+)$/, 'doom', (found) => ({ by: Number(found[1]) }), ['주요사건 파멸', '파멸 +1']],
    [
      /^판정 (의지|지식|힘|민첩) (\d+|X)( 무리마다 \+1)?(?: = (.+))?$/,
      'test',
      (found) => ({
        skill: SKILL_KEYS[found[1]],
        difficulty: number(found[2]),
        perSwarm: Boolean(found[3]),
        count: found[4] ? readTable(DIFFICULTY_COUNTS, found[4]) : null,
      }),
      ['판정 시작(난이도 — 「무리마다 +1」 = 판의 무리 카드마다 +1, 「X = <셈>」 = 판에서 센 수)', '판정 의지 X = 판 파멸'],
    ],
    [
      /^실패하면 모자란 만큼 (피해|공포)$/,
      'failShort',
      (found) => ({ take: TAKE_KEYS[found[1]] }),
      ['판정에 실패하면 모자란 만큼', '실패하면 모자란 만큼 공포'],
    ],
    [
      /^실패하면 (피해|공포) \+(\d+)(?: \(차이 (\d+) 이상 (\d+)\))?$/,
      'failTake',
      (found) => ({ take: TAKE_KEYS[found[1]], count: Number(found[2]), bigAt: Number(found[3] || 0), bigCount: Number(found[4] || 0) }),
      ['판정에 실패하면 받기(n 이상 차이로 실패하면 그 대신 m)', '실패하면 공포 +2 (차이 4 이상 3)'],
    ],
    /* 12-14 망령 「할 수 있는거 전부 다 해」(판정 뒤에 고르는 폭로): 「실패하면, A 또는 B 를 고른다」 · 「실패한 만큼, A 또는 B 를 고른다」 —
       선택지는 ` | ` 로, 한 선택지 안의 일은 ` 그리고 ` 로 잇는다. 판정 띠에 선택지 단추가 뜨고(모자란 만큼이면 그 수만큼 누른다) 탁자가 대신 고르지 않는다. */
    [
      /^실패하면 (모자란 만큼 )?고르기(?: \(단서 (\d+) 이상이면 모두\))?: (.+)$/,
      'failChoose',
      (found) => ({ each: Boolean(found[1]), allAt: Number(found[2] || 0), options: found[3].split(' | ').map((text) => failOption(text)) }),
      ['판정에 실패하면 하나 고르기', '실패하면 모자란 만큼 고르기: 행동 -1 | 공포 +1'],
    ],
    /* 12-14 「품이 드는거 전부 다 해」: 선택지에 자주 나오는 일 둘 — 손에서 무작위로 버리기(무작위는 규칙이 시키는 것이라 탁자가 고른다) · 실패한 만큼 받기. */
    [/^손 무작위 버리기 (\d+)$/, 'discardRandom', (found) => ({ count: Number(found[1]) }), ['손에서 무작위로 버리기', '손 무작위 버리기 1']],
    [/^모자란 만큼 (피해|공포)$/, 'takeShort', (found) => ({ take: TAKE_KEYS[found[1]] }), ['판정에 모자란 만큼 받기(선택지)', '모자란 만큼 공포']],
    [/^단서 놓기 (\d+)$/, 'dropClues', (found) => ({ count: Number(found[1]) }), ['가진 단서를 지금 장소에 놓기', '단서 놓기 1']],
    [/^위협 영역에(?: 토큰 (\d+))?$/, 'toThreat', (found) => ({ tokens: Number(found[1] || 0) }), ['이 카드를 위협 영역에', '위협 영역에']],
    /* 12-16 「조사자 약점 상당수가 폭로 효과 처리가 안 된 것 같습니다」(조이 「악을 처단하라」 · 「심판의 날」): 약점 재앙의 폭로에 자주 나오는 꼴.
       「조우 덱에서 적 찾기」 = 적이 나올 때까지 조우 덱을 버리고 그 적을 가장 먼 · 이어진 장소에 출현시켜 이 카드를 붙인다(장소를 하나로 못 정하면 내 장소에 두고 알림). */
    [/^조우 덱에서 적 찾기 (가장 먼|이어진) 장소$/, 'digEnemy', (found) => ({ where: found[1] === '가장 먼' ? 'far' : 'next' })],
    [/^가장 먼 장소에 붙이기$/, 'attachFarthest', () => ({})],
    [/^주요사건에 붙이기$/, 'toThreat', () => ({ agenda: true })],
    [/^자원 모두 버리기$/, 'dropResources', () => ({})],
    [/^자산 모두 소진$/, 'exhaustAssets', () => ({})],
    /* 12-16 23:51 교활한 움직임 · 유인: 판정 없이 회피(같은 장소의 적 — 「1」은 엘리트가 아닌 적이 하나일 때만, 여럿이면 알림). */
    [/^회피 자동 (모두|1)$/, 'autoEvade', (found) => ({ all: found[1] === '모두' }), ['같은 장소의 적을 판정 없이 회피', '회피 자동 모두']],
    [/^피해 (\d)마다 공포 1$/, 'horrorPerDamage', (found) => ({ per: Number(found[1]) })],
    /* 12-14 망령 「계속 할거 해」: 「주요사건 덱 옆에 놓는다」 재앙(시끄러운 군중 · 어둠 속 속삭임 등 20장) — 탁자의 주요사건 옆 자리(table.agendaSide)로. */
    [/^주요사건 옆에$/, 'toAgendaSide', () => ({}), ['이 카드를 주요사건 옆에', '주요사건 옆에']],
    [/^실패하면 위협 영역에$/, 'failThreat', () => ({}), ['판정에 실패하면 이 카드를 위협 영역에', '실패하면 위협 영역에']],
    /* 12-10 커튼콜 2인 시험: 「숨김」 재앙(머릿속의 속삭임 등 30장)의 「비밀리에 당신의 손에 넣는다」 — 공개한 카드를 뽑은 조사자의 손으로. */
    [/^손에 넣기$/, 'toHand', () => ({}), ['이 카드를 뽑은 조사자의 손에', '손에 넣기']],
    [/^내 장소에 붙이기$/, 'attachPlayedHere', () => ({}), ['낸 이 사건을 내 장소에 부착(바리케이드 · 함정 …)', '내 장소에 붙이기']],
    [/^장소에 붙이기$/, 'attachHere', () => ({}), ['이 카드를 내 장소에 부착', '장소에 붙이기']],
    /* 12-19 망령 「폭로 「판에 내기 · 붙이기」 약 80장」: 조우 덱에서 나온 자산 · 장소 · 재앙을 판에 놓는 꼴.
       플레이 영역에 = 뽑은 조사자가 조종(이야기 자산 · 유물) · 장소에 놓기 = 내(이름이 있으면 그) 장소에 놓인 이야기 자산.
       「(같은 카드 없으면)」 = 이미 같은 카드가 있으면 버린다(「, 아니면 급증」이면 급증까지). */
    [/^플레이 영역에$/, 'toPlay', () => ({}), ['이 카드를 뽑은 조사자의 플레이 영역에(조종)', '플레이 영역에']],
    [
      /^장소에 놓기(?: (\S+))?$/,
      'putAtPlace',
      (found) => ({ codes: found[1] ? found[1].split('|') : [] }),
      ['이 카드를 내(그) 장소에 놓기', '장소에 놓기 07067'],
    ],
    [
      /^(위협 영역에|장소에 붙이기) \(같은 카드 없으면(, 아니면 급증)?\)$/,
      'putOnce',
      (found) => ({ where: found[1] === '위협 영역에' ? 'threat' : 'place', surge: Boolean(found[2]) }),
      ['같은 카드가 없을 때만 놓기(있으면 버림 · 급증)', '위협 영역에 (같은 카드 없으면, 아니면 급증)'],
    ],
    [
      /^붙이기 (조사자|단서) 가장 많은 장소$/,
      'attachMost',
      (found) => ({ by: found[1] === '조사자' ? 'seats' : 'clues' }),
      ['같은 카드가 없는 장소 중 조사자 · 단서가 가장 많은 곳에 부착', '붙이기 단서 가장 많은 장소'],
    ],
    [/^무작위 장소에 붙이기$/, 'attachRandom', () => ({}), ['판의 장소 하나를 무작위로 골라 부착', '무작위 장소에 붙이기']],
    [/^주요목적에 붙이기$/, 'toThreat', () => ({ act: true }), ['현재 주요목적에 붙이기(위협 영역에 두고 알림)', '주요목적에 붙이기']],
    [/^이 장소로 이동$/, 'moveToDrawn', () => ({}), ['방금 판에 들어온 이 장소로 이동', '이 장소로 이동']],
    [/^내 장소 파멸 \+(\d+)$/, 'placeDoomHere', (found) => ({ by: Number(found[1]) }), ['내 장소에 파멸', '내 장소 파멸 +1']],
    [
      /^가까운 특성 적에 붙이기 (.+?)( 아니면 급증)?$/,
      'attachNearestTrait',
      (found) => ({ trait: found[1], surge: Boolean(found[2]) }),
      ['가장 가까운 그 특성 적에 붙이기(없으면 급증 · 알림)', '가까운 특성 적에 붙이기 Criminal 아니면 급증'],
    ],
    [/^적에 붙이기 (\S+)$/, 'attachEnemyCode', (found) => ({ codes: found[1].split('|') }), ['판의 그 적에 붙이기', '적에 붙이기 81032']],
    [/^이 카드 버리기$/, 'discardSelf', () => ({}), ['이 카드 버리기', '이 카드 버리기']],
    /* 12-14 망령 「조우카드 자동화 해볼법한건 시도해」: 강제 효과(「강제 <때>: …」)가 쓰는 일 — 차례 끝 판정에 성공하면 버리기(공포에 얼어붙다),
       라운드 끝에 부착된 장소의 조사자가 받기(고요하고 음산한 · 바닥의 구덩이). */
    [/^성공하면 이 카드 버리기$/, 'successDiscard', () => ({}), ['판정에 성공하면 이 카드 버리기', '성공하면 이 카드 버리기']],
    /* 12-19 외부 신들의 전쟁 「차원문 봉인」: 단추가 연 판정에 성공하면 하는 일(판정을 끝낼 때). 「이 카드 버리기」는 위 줄이 먼저 읽는다. */
    /* 12-19 교섭 단추: 성공한 뒤의 일이 여럿이면 「 그리고 」로 잇는다(「; 」는 단추의 다음 일이라 — 「성공하면 이 카드 단서 가져오기 1 그리고 이 카드 단서 없으면 승점 더미로」). */
    [/^성공하면 (.+)$/, 'successDo', (found) => ({ effects: parseLinked(found[1]) }), ['단추가 연 판정에 성공하면', '성공하면 둘레 단서 +1 86024']],
    /* 「라운드 끝에 이 카드 한 장을 버린다(라운드에 한 번)」 — 같은 카드가 여럿이어도 라운드마다 한 장만. */
    [/^한 장만 버리기$/, 'discardOneCopy', () => ({}), ['같은 카드 가운데 한 장만 버리기(라운드에 한 번)', '한 장만 버리기']],
    [
      /^부착된 장소의 조사자마다 (피해|공포) \+(\d+)$/,
      'hitAttachedPlace',
      (found) => ({ take: TAKE_KEYS[found[1]], count: Number(found[2]) }),
      ['부착된 장소의 조사자마다 받기', '부착된 장소의 조사자마다 공포 +1'],
    ],
    [
      /^이 적에 파멸 \+(\d+)( \(준비됐고 파멸이 없으면\))?$/,
      'selfDoom',
      (found) => ({ count: Number(found[1]), onlyIfClear: Boolean(found[2]) }),
      ['이 적에 파멸(강제 — 신화 끝 · 라운드 끝)', '이 적에 파멸 +1'],
    ],
    [/^단서 발견 (\d+)$/, 'discover', (found) => ({ count: Number(found[1]) }), ['내 장소에서 단서 발견', '단서 발견 1']],
    /* 12-17 08:19 망령 「자동화 할만한건 하자」: 장소의 강제 효과 — 들어오면 조우 카드(급류 등 7장) · 차례 끝에 범람 올리기 · 기회주의자(차이 n 이상이면 손으로). */
    /* 결속 카드 찾기(신성한 거울 · 비술 전서 · 꿈 일기 · 게걸스러운 균사체): 따로 둔 결속 카드에서 그 카드를 손으로 n장, 덱에 m장 섞기. */
    [
      /^결속에서 (\S+) 손 (\d+)(?: 덱 (\d+))?$/,
      'bondedFetch',
      (found) => ({ code: found[1], hand: Number(found[2]), deck: Number(found[3]) || 0 }),
      ['결속 카드를 손 · 덱으로', '결속에서 05314 손 1 덱 2'],
    ],
    [/^탑승물 아무도 없으면 급증$/, 'surgeNoRiders', () => ({}), ['탄 조사자가 없으면 급증', '탑승물 아무도 없으면 급증']],
    [
      /^탑승물이면 내리기 아니면 자원 -(\d+)$/,
      'leaveOrLose',
      (found) => ({ count: Number(found[1]) }),
      ['탑승물에 탔으면 내리기, 아니면 자원 잃기', '탑승물이면 내리기 아니면 자원 -2'],
    ],
    [/^탑승물에서 내리기$/, 'leaveVehicle', () => ({}), ['타 있는 탑승물에서 내리기(카드 효과 — 라운드 제한 없음)', '탑승물에서 내리기']],
    [/^공격 취소$/, 'cancelAttack', () => ({}), ['방금 받은 적의 공격을 무름', '공격 취소']],
    [/^폭로 취소$/, 'cancelReveal', () => ({}), ['방금 뽑은 재앙의 폭로를 무름(카드를 버림)', '폭로 취소']],
    /* 12-17 09:44 망령 「다른 조사자를 고르거나 효과를 바꾸는 카드 … 검토해보자」: 뒤의 일을 받을 조사자를 바꾸는 일(「나에게」로 돌아옴) —
       「조사자 고르기」는 누르거나 낼 때 탁자가 조사자를 묻는다(같은 장소 · 이어진 곳까지 · 아무나, 「다른」이면 나 빼고). */
    [
      /^조사자 고르기( 다른)?(?: (이어진 곳까지|아무나))?$/,
      'pickSeat',
      (found) => ({ target: 'seat', other: Boolean(found[1]), reach: found[2] || '같은 장소' }),
      ['뒤의 일을 받을 조사자 고르기(같은 장소)', '조사자 고르기 다른'],
    ],
    [/^판정하는 조사자$/, 'testSeat', () => ({}), ['뒤의 일은 지금 판정하는 조사자에게', '판정하는 조사자']],
    [/^공격받은 조사자$/, 'attackedSeat', () => ({}), ['뒤의 일은 방금 공격받은 조사자에게', '공격받은 조사자']],
    [
      /^남의 판정이면 판정하는 조사자$/,
      'testerIfOther',
      () => ({}),
      ['남의 판정에 올렸을 때만 뒤의 일을 판정하는 조사자에게(내 판정이면 뒤의 일은 안 함)', '남의 판정이면 판정하는 조사자'],
    ],
    [/^나에게$/, 'backToMe', () => ({}), ['뒤의 일은 다시 나에게', '나에게']],
    [/^공격한 적 피해 (\d+)$/, 'hitAttacker', (found) => ({ count: Number(found[1]) }), ['방금 공격한 적에게 피해', '공격한 적 피해 1']],
    [/^이 장소 적의 공격$/, 'placeBodyAttack', () => ({}), ['이 조사자가 선 적-장소가 그 조사자를 공격', '이 장소 적의 공격']],
    [/^공격한 적과 교전$/, 'engageAttacker', () => ({}), ['방금 공격한 적과 내가 교전', '공격한 적과 교전']],
    [/^공격 대신 받기$/, 'takeAttack', () => ({}), ['방금 공격의 피해 · 공포를 내가 대신 받음', '공격 대신 받기']],
    [
      /^토큰 공개해 기호면 공격한 적에게 (피해|피해 또는 공포)$/,
      'gazeToken',
      (found) => ({ either: found[1] !== '피해' }),
      ['주머니에서 토큰 하나를 보고, 기호면 공격한 적이 제 피해를 받음', '토큰 공개해 기호면 공격한 적에게 피해'],
    ],
    [/^주머니 축복 공격만큼$/, 'blessByAttack', () => ({}), ['공격한 적의 피해 + 공포만큼 축복 토큰', '주머니 축복 공격만큼']],
    [/^뽑은 조우 카드 받기$/, 'takeReveal', () => ({}), ['방금 뽑은 조우 카드를 내가(바꾼 조사자가) 뽑은 것으로', '뽑은 조우 카드 받기']],
    [/^경보 ([+-]\d+)$/, 'alarm', (found) => ({ by: Number(found[1]) }), ['내 경보 수치', '경보 +1']],
    [
      /^특성 적과 같은 장소 경보 \+(\d+) (\S+)$/,
      'alarmNearTrait',
      (found) => ({ count: Number(found[1]), trait: found[2] }),
      ['준비된 그 특성 적과 같은 장소의 조사자마다 경보 +n', '특성 적과 같은 장소 경보 +1 Casino'],
    ],
    [
      /^가까운 장소에 붙이기(?: 특성 (.+))?$/,
      'attachNearest',
      (found) => ({ trait: found[1] || '' }),
      ['가장 가까운, 같은 카드가 없는 (그 특성) 장소에 부착', '가까운 장소에 붙이기 특성 Portal'],
    ],
    [
      /^급증 조건 (단서 없음|장소 단서 없음|범람 없음|그림자 적 없음|적 없음|특성 적 없음 (\S+))( 아니면 손으로)?$/,
      'surgeIf',
      (found) => ({ when: found[2] ? '특성 적 없음' : found[1], trait: found[2] || '', elseByHand: Boolean(found[3]) }),
      ['조건이 맞으면 급증(한 장 더)', '급증 조건 단서 없음'],
    ],
    /* 12-19 망령 「남은 추가 작업 계속 진행」: 「If …, A. Otherwise, B.」 폭로 — 조건이 맞으면 앞 일들, 아니면 「 / 아니면: 」 뒤의 일들(일은 「 그리고 」로 잇는다).
       조건은 표 IF_CONDS, 판단은 room/state 0797_reveal_if.js IF_CHECKS. */
    [
      /^만약 (.+?): (.+?)(?: \/ 아니면: (.+))?$/,
      'ifThen',
      (found) => ({ cond: readTable(IF_CONDS, found[1]), then: parseLinked(found[2]), otherwise: found[3] ? parseLinked(found[3]) : [] }),
      ['조건이 맞으면 앞 일들, 아니면 뒤 일들', '만약 특성 적 없음 Cultist: 급증 / 아니면: 판정 의지 3 그리고 실패하면 공포 +2'],
    ],
    [/^급증$/, 'surgeNow', () => ({}), ['급증(한 장 더 뽑기)', '급증']],
    [
      /^가까운 특성 적 파멸 \+(\d+) (.+)$/,
      'nearTraitDoom',
      (found) => ({ by: Number(found[1]), trait: found[2] }),
      ['나에게서 가장 가까운 그 특성 적에 파멸', '가까운 특성 적 파멸 +1 Cultist'],
    ],
    [
      /^가까운 특성 적 와서 공격 (.+)$/,
      'nearTraitStrike',
      (found) => ({ trait: found[1] }),
      ['가장 가까운 그 특성 적이 준비 · 내 장소로 와서 교전 · 공격', '가까운 특성 적 와서 공격 Monster'],
    ],
    [
      /^특성 적 찾아 뽑기 (.+)$/,
      'findTraitEnemy',
      (found) => ({ trait: found[1] }),
      ['조우 덱 · 버린 더미에서 그 특성 적을 찾아 뽑기(이름이 여럿이면 찾기 창)', '특성 적 찾아 뽑기 Humanoid'],
    ],
    [
      /^이름 적 파멸 \+(\d+) (\S+)$/,
      'namedDoom',
      (found) => ({ by: Number(found[1]), codes: found[2].split('|') }),
      ['그 적에 파멸', '이름 적 파멸 +1 02141'],
    ],
    [
      /^이름 적 와서 공격 (\S+)( 여기 모두)?$/,
      'namedStrike',
      (found) => ({ codes: found[1].split('|'), all: Boolean(found[2]) }),
      ['그 적이 준비 · 내 장소로 와서 교전 · 공격(「여기 모두」 = 이 장소의 조사자마다)', '이름 적 와서 공격 02141 여기 모두'],
    ],
    [
      /^이름 적 찾아 출현 (내게|여기) (\S+)$/,
      'namedSpawn',
      (found) => ({ engage: found[1] === '내게', codes: found[2].split('|') }),
      ['조우 덱 · 버린 더미 · 따로 둔 곳에서 그 적을 찾아 내 장소에 출현(「내게」 = 나와 교전)', '이름 적 찾아 출현 내게 02141'],
    ],
    [
      /^범람 장소 조사자마다 공포$/,
      'floodHorror',
      () => ({}),
      ['부분 범람 장소의 조사자 공포 1 · 완전 범람은 직접 공포 1', '범람 장소 조사자마다 공포'],
    ],
    [/^조우 카드 뽑기 (\d+)$/, 'drawEncounter', (found) => ({ count: Number(found[1]) }), ['조우 덱 맨 위 카드를 뽑기', '조우 카드 뽑기 1']],
    [/^범람 올리기$/, 'floodUp', () => ({}), ['이 장소의 범람 한 단계 올리기', '범람 올리기']],
    [/^이 카드 손으로$/, 'returnToHand', () => ({}), ['올린 이 카드를 버리지 않고 손으로', '이 카드 손으로']],
    /* 주요사건 앞면의 때 맞춘 강제(광신도의 밤 · 마녀 집회 · …): 그 특성의 교전 안 한 적이 그 장소 쪽으로 한 걸음, 그 장소들의 그 특성 적마다 파멸. */
    [
      /^특성 적 한 걸음 (\S+) → (\S+)$/,
      'traitStep',
      (found) => ({ trait: found[1], toward: found[2].split('|') }),
      ['그 특성의 교전 안 한 적마다 그 장소 쪽으로 한 걸음', '특성 적 한 걸음 Ghoul → 01115'],
    ],
    [
      /^파멸 적마다 (\S+) @ (\S+)$/,
      'doomPerEnemy',
      (found) => ({ trait: found[1], at: found[2].split('|') }),
      ['그 장소들의 그 특성 적마다 주요사건에 파멸 1', '파멸 적마다 Ghoul @ 01112|01115'],
    ],
    /* 12-19 망령 「자동화가 남은 덩어리들 처리해」: 남을 돕는 카드 — 백과사전(그 단계 끝까지 +2) · 지름길(이어진 장소로, 여럿이면 판에서 고르기) ·
       「나중에 갚을게!」(같은 장소 다른 조사자의 자원을 모두 가져오고 라운드 끝에 내 자원을 모두 돌려줌) · 고무적인 연설 · 찰스 로스(다음에 내는 그 카드의 비용 깎기). */
    [
      /^단계 끝까지 (의지|지식|힘|민첩) \+(\d+)$/,
      'phaseBoost',
      (found) => ({ skill: SKILL_KEYS[found[1]], by: Number(found[2]) }),
      ['이번 단계가 끝날 때까지 능력치', '단계 끝까지 지식 +2'],
    ],
    [/^이어진 장소로 이동$/, 'moveNext', () => ({}), ['이어진 장소로 옮기기(행동 없이 — 여럿이면 판에서 고르기)', '이어진 장소로 이동']],
    [
      /^자원 빌리기$/,
      'borrowResources',
      () => ({ target: 'seat', other: true, reach: '같은 장소' }),
      ['같은 장소 다른 조사자의 자원을 모두 가져오기(라운드 끝에 내 자원을 모두 돌려줌)', '자원 빌리기'],
    ],
    [
      /^다음 카드 비용 -(\d+) (자산|사건|카드)(?: ([A-Za-z|]+))?$/,
      'nextCut',
      (found) => ({ by: Number(found[1]), type: ATTACH_TYPES[found[2]], traits: found[3] ? found[3].split('|') : [] }),
      ['다음에 내는 그 카드(종류 · 영어 특성)의 비용 깎기', '다음 카드 비용 -3 자산 Ally'],
    ],
    /* 12-19: 열쇠 — 내가 가진 열쇠를 모두 내 장소에(퇴각 · 데이곤의 침소 석판 …). */
    [/^열쇠 모두 내려놓기$/, 'dropAllKeys', () => ({}), ['가진 열쇠를 모두 내 장소에 내려놓기', '열쇠 모두 내려놓기']],
    /* 12-19 제레마이어 커비: 덱 위 n장을 펴서 비용이 짝수(홀수)인 카드를 모두 뽑고 나머지는 덱에 섞는다(비용 없는 카드는 어느 쪽도 아님). */
    [
      /^덱 위 비용 (짝|홀) (\d+)$/,
      'drawParity',
      (found) => ({ odd: found[1] === '홀', count: Number(found[2]) }),
      ['덱 위 n장 중 비용이 짝수(홀수)인 카드 뽑기 · 나머지 섞기', '덱 위 비용 짝 5'],
    ],
    [/^거점 고르기$/, 'pickLocus', () => ({}), ['이 카드의 거점(공개된 장소) 고르기 — 판에서', '거점 고르기']],
    [/^거점으로 이동$/, 'moveLocus', () => ({}), ['이 카드의 거점으로 옮기기', '거점으로 이동']],
    /* 12-19 망령 「아직 손으로 하는 것 … 작업」(외부 신들의 전쟁): 세력 주요사건 덱에 파멸 — 이름이 없으면 이 카드의 세력. */
    [
      /^세력 파멸 \+(\d+)(?: (\S+))?$/,
      'factionDoom',
      (found) => ({ by: Number(found[1]), name: found[2] || '' }),
      ['세력 주요사건에 파멸(이름이 없으면 이 카드의 세력)', '세력 파멸 +1 파랑'],
    ],
    [
      /^다른 세력 적 없으면 세력 파멸 \+(\d+)$/,
      'factionDoomAlone',
      (found) => ({ by: Number(found[1]) }),
      ['다른 세력 적이 판에 없을 때만 이 카드 세력에 파멸', '다른 세력 적 없으면 세력 파멸 +1'],
    ],
    /* 12-19 13:10 망령 「그 외에도 손으로 남은거 검토」(외부 신들의 전쟁 변이): 적 위의 자원(room/state 076_mutations.js). */
    [/^변이 ([+-]\d+)$/, 'mutate', (found) => ({ by: Number(found[1]) }), ['이 적에 변이(적 위의 자원)', '변이 +1']],
    [
      /^변이 \+(\d+) (가장 가까운|모든) (.+)$/,
      'mutateTrait',
      (found) => ({ count: Number(found[1]), nearest: found[2] === '가장 가까운', trait: found[3] }),
      ['가장 가까운 · 모든 그 특성(영어) 적에 변이', '변이 +1 가장 가까운 Mutated'],
    ],
    [
      /^같은 장소 특성 적 변이 \+(\d+) (.+)$/,
      'mutateHere',
      (found) => ({ count: Number(found[1]), trait: found[2] }),
      ['이 적과 같은 장소의 그 특성 적마다 변이', '같은 장소 특성 적 변이 +1 Mutated'],
    ],
    [
      /^같은 장소 조사자마다 피해 변이만큼$/,
      'hitHereByMutations',
      () => ({}),
      ['이 적의 변이만큼 같은 장소 조사자마다 피해', '같은 장소 조사자마다 피해 변이만큼'],
    ],
    [
      /^변이 (\d+) 이상이면 (\d+) 덜고 세력 파멸 \+(\d+)$/,
      'mutationCash',
      (found) => ({ at: Number(found[1]), take: Number(found[2]), doom: Number(found[3]) }),
      ['변이가 n 이상이면 덜고 세력 주요사건에 파멸', '변이 3 이상이면 2 덜고 세력 파멸 +2'],
    ],
    [
      /^버린 더미 맨 위 특성 (.+) 뽑기$/,
      'drawDiscardTrait',
      (found) => ({ trait: found[1] }),
      ['조우 버린 더미 맨 위의 그 특성 카드 뽑기(판정 중이면 끝낸 뒤)', '버린 더미 맨 위 특성 Hex 뽑기'],
    ],
    [
      /^올린 카드 (하나|모두) 특성 적 (.+) 밑 무리로$/,
      'committedToSwarm',
      (found) => ({ all: found[1] === '모두', trait: found[2] }),
      ['판정에 올린 카드를 그 특성 적 밑 무리 카드로', '올린 카드 하나 특성 적 Insect 밑 무리로'],
    ],
    /* 12-19 13:10 망령 「그 외에도 손으로 남은거 검토」(외부 신들의 전쟁 조우 카드): 「결정해야 합니다(하나를 선택합니다)」 — 폭로 · 강제 어디서 나와도
       판 위 띠의 「결정」으로 고른다(room/state 077_decide.js). 같은 장소 조사자마다 · 조사자마다면 사람마다 하나씩. 할 수 없는 선택지는 흐리게. */
    [
      /^결정(?: (같은 장소 조사자마다|조사자마다))?: (.+)$/,
      'decide',
      (found) => ({ scope: found[1] || '', options: found[2].split(' | ').map((text) => failOption(text)) }),
      ['하나 고르기(판 위 띠 「결정」)', '결정: 세력 파멸 +1 | 단서 놓기 1 | 공포 +2'],
    ],
    [
      /^(?:(같은 장소 조사자마다|조사자마다) )?(?:손 (\d+)장|자산(?: 특성 (\S+))?) 골라 (게임에서 빼기|버리기|특성 적 (.+) 밑 무리로)$/,
      'pick',
      (found) => ({
        scope: found[1] || '',
        from: found[2] ? 'hand' : 'asset',
        count: Number(found[2] || 1),
        trait: found[3] || '',
        swarm: found[5] || '',
        /* 12-19 교섭의 대가 「손에서 n장 골라 버린다」(허먼 콜린스). */
        discard: found[4] === '버리기',
      }),
      ['손 · 자산에서 골라 게임에서 빼기 · 그 특성 적 밑 무리 카드로', '손 3장 골라 게임에서 빼기'],
    ],
    [/^손 모두 게임에서 빼기$/, 'handPurge', () => ({}), ['손의 카드를 모두 게임에서 빼기', '손 모두 게임에서 빼기']],
    [
      /^덱 위 (\d+)장 게임에서 빼기 \(약점 섞기\)$/,
      'deckPurge',
      (found) => ({ count: Number(found[1]) }),
      ['덱 위 n장을 게임에서 빼고, 그중 약점은 덱에 섞기', '덱 위 6장 게임에서 빼기 (약점 섞기)'],
    ],
    [
      /^직접 피해 (\d+) 나와 자산 모두$/,
      'directHitAll',
      (found) => ({ count: Number(found[1]) }),
      ['나와 내 자산(체력이 있는) 모두에 직접 피해', '직접 피해 1 나와 자산 모두'],
    ],
    [
      /^둘레 단서 -(\d+) (\S+)$/,
      'aroundClueDrop',
      (found) => ({ count: Number(found[1]), code: found[2] }),
      ['그 장소 둘레의 단서 덜기', '둘레 단서 -2 86024'],
    ],
    [/^이 적의 공격$/, 'selfAttack', () => ({}), ['이 카드(적)가 나를 공격', '이 적의 공격']],
    [
      /^가장 가까운 세력 적에 붙이기 (\S+)(?: 변이체면 변이 \+(\d+))?$/,
      'attachNearestFaction',
      (found) => ({ name: found[1], mutate: Number(found[2] || 0) }),
      ['이 카드를 가장 가까운 그 세력 적에 붙이기(없으면 급증)', '가장 가까운 세력 적에 붙이기 초록 변이체면 변이 +1'],
    ],
    [
      /^전투 가장 높은 특성 적 (.+) 변이 \+(\d+) 뒤 내게 와서 공격$/,
      'huntDown',
      (found) => ({ trait: found[1], mutate: Number(found[2]) }),
      [
        '전투값이 가장 높은 그 특성 적이 변이를 받고 준비 · 내 장소로 와서 교전 · 공격(없으면 급증)',
        '전투 가장 높은 특성 적 Mutated 변이 +1 뒤 내게 와서 공격',
      ],
    ],
    [
      /^특성 적 없으면 찾아 출현 (\S+) (\S+)$/,
      'findSpawnIf',
      (found) => ({ trait: found[1], code: found[2] }),
      ['그 특성 적이 판에 없으면 조우 덱 · 버린 더미에서 그 카드를 찾아 출현(덱은 섞음)', '특성 적 없으면 찾아 출현 Insect 86049'],
    ],
    /* 12-19 같은 검토(외부 신들의 전쟁 이야기 자산 5장): 바깥 세계의 망토 · 주머니 차원문 · 두려운 종말 · 마법이 걸린 해골. */
    [
      /^교전한 적 소진 \(정예 빼고\)$/,
      'exhaustEngaged',
      () => ({ target: 'enemy', notTrait: 'Elite', engagedOnly: true }),
      ['나와 교전한(정예가 아닌) 적을 소진하고 교전을 풀기', '교전한 적 소진 (정예 빼고)'],
    ],
    [
      /^차원문에 들기$/,
      'portalIn',
      () => ({}),
      ['어느 장소에도 없게(교전이 풀림) · 차례 끝, 다음 차례 시작에 이 카드를 버리고 장소 고르기', '차원문에 들기'],
    ],
    [
      /^적 조우 덱 위로 \(정예 빼고\)$/,
      'enemyToDeck',
      () => ({ target: 'enemy', notTrait: 'Elite' }),
      ['같은 장소의(정예가 아닌) 적을 조우 덱 맨 위로', '적 조우 덱 위로 (정예 빼고)'],
    ],
    [
      /^조우 덱 위 (\d+)장 보고 (\d+)장 버리기$/,
      'peekDiscard',
      (found) => ({ top: Number(found[1]), count: Number(found[2]) }),
      ['조우 덱 위 n장을 보고 m장을 골라 버리기(판 위 띠 「결정」)', '조우 덱 위 5장 보고 2장 버리기'],
    ],
    [/^덱 위 카드 밑에$/, 'deckUnder', () => ({}), ['내 덱 맨 위 카드를 이 카드 밑에 뒷면으로', '덱 위 카드 밑에']],
    [/^판정 보정 붙은 카드만큼$/, 'testModAttached', () => ({}), ['이 카드 밑(붙은) 카드 수만큼 지금 판정에 +', '판정 보정 붙은 카드만큼']],
    [
      /^붙은 카드 무작위 (\d+)장 버리기$/,
      'dropAttachedRandom',
      (found) => ({ count: Number(found[1]) }),
      ['이 카드 밑(붙은) 카드를 무작위로 버리기', '붙은 카드 무작위 1장 버리기'],
    ],
    [/^필요 내 판정$/, 'needMyTest', () => ({}), ['내가 판정 중일 때만(판정 띠에 뜸)', '필요 내 판정']],
    [/^결계 \+(\d+) (\S+)$/, 'wardAdd', (found) => ({ by: Number(found[1]), name: found[2] }), ['그 세력 주요사건에 결계', '결계 +1 파랑']],
    [
      /^둘레 단서 \+(\d+) (\S+)$/,
      'aroundClue',
      (found) => ({ count: Number(found[1]), code: found[2] }),
      ['내 단서를 그 장소 둘레에(장소의 단서가 아님)', '둘레 단서 +1 86024'],
    ],
    /* 12-19 망령 「중심 차원 관문 면의 고대의 존재에게 피해 2~3」: 단추가 연 판정에 성공하면(「성공하면 …」) 그 특성의 적에게 피해 n(차이 m 이상이면 k).
       대가가 적혀 있으면 그 장소 둘레의 단서를 먼저, 모자라면 내 단서를 낸다 — 관문 면은 봉인이 끝난 뒤라 둘레 단서는 달리 쓸 데가 없다. 둘 다 모자라면 피해 없음. */
    [
      /^특성 적 피해 (.+?) (\d+)(?: \(차이 (\d+) 이상 (\d+)\))?(?: 대가 둘레 단서 (\d+) (\S+) 또는 단서 (\d+))?$/,
      'traitEnemyHit',
      (found) => ({
        trait: found[1],
        count: Number(found[2]),
        margin: Number(found[3] || 0),
        bigCount: Number(found[4] || 0),
        cost: found[5] ? { around: Number(found[5]), code: found[6], clues: Number(found[7]) } : null,
      }),
      ['그 특성(영어)의 적에게 피해(차이 · 대가)', '특성 적 피해 Ancient One 2 (차이 3 이상 3) 대가 둘레 단서 2 86024 또는 단서 3'],
    ],
    [/^필요 특성 적 (.+)$/, 'needTraitEnemy', (found) => ({ trait: found[1] }), ['그 특성(영어)의 적이 판에 있을 때만', '필요 특성 적 Ancient One']],
    [/^필요 장소 특성 (.+)$/, 'needPlaceTrait', (found) => ({ trait: found[1] }), ['그 특성(영어) 장소에 있을 때만', '필요 장소 특성 Ritual Site']],
    [
      /^적 단계처럼 움직이고 공격 \(정예 빼고\)$/,
      'ravage',
      () => ({}),
      ['정예가 아닌 적이 적 단계처럼 움직이고 공격(소진 안 함), 공격이 없으면 급증', '적 단계처럼 움직이고 공격 (정예 빼고)'],
    ],
    [
      /^앞선 세력 파멸 \+(\d+)$/,
      'factionDoomMost',
      (found) => ({ by: Number(found[1]) }),
      ['판에 적이 가장 많은 세력마다 파멸', '앞선 세력 파멸 +1'],
    ],
    /* 12-19 「잘 봐!」: 올릴 때 쓴 자원(구문 「올릴 때 비용: 자원 최대 3」)의 n배를 받는다. */
    [
      /^쓴 자원 (\d+)배 받기$/,
      'spentPayback',
      (found) => ({ times: Number(found[1]) }),
      ['올릴 때 쓴 자원의 n배 받기', '쓴 자원 2배 받기'],
    ] /* 12-19 망령 「교섭 카드부터 … 다 제작해」(교섭 · [행동] 판정 단추 약 150장): 단추를 단 카드 자신에게 하는 일 — 판의 적 · 장소에 놓인 이야기 자산 ·
       조사자 영역의 카드 · 판의 장소 어디에 있든(room/state/078_parley.js selfSpot). 「단추 교섭 …」은 tools/build_auto.py parley_lines 가 카드 글에서 만든다. */,
    [
      /^이 카드 (승점 더미로|게임에서 빼기|따로 두기)$/,
      'selfTo',
      (found) => ({ dest: SELF_DESTS[found[1]] }),
      ['이 카드(적 · 장소의 이야기 자산 · 영역의 카드)를 승점 더미 · 게임 밖 · 따로 둔 곳으로', '이 카드 승점 더미로'],
    ],
    [/^이 카드 조종$/, 'selfControl', () => ({}), ['장소에 놓인 이 카드(이야기 자산)를 내 플레이 영역으로', '이 카드 조종']],
    [
      /^조종하기 (\S+)$/,
      'controlCard',
      (found) => ({ codes: found[1].split('|') }),
      ['장소 · 따로 둔 곳의 그 카드를 내 플레이 영역으로', '조종하기 01117'],
    ],
    [
      /^이 적 (소진|회피|준비)$/,
      'selfExhaust',
      (found) => ({ evade: found[1] === '회피', ready: found[1] === '준비' }),
      ['이 적을 소진(회피는 교전도 풂) · 준비', '이 적 회피'],
    ],
    [/^이 적 피해 (-?\d+)$/, 'selfHit', (found) => ({ count: Number(found[1]) }), ['이 적에게 피해(- 면 치유)', '이 적 피해 1']],
    /* 12-19 망령 「강제 「라운드 · 단계 끝 / 들어오면」 약 120장」: 강제의 조건 · 이 카드가 있는 장소의 조사자마다(room/state 0785_board_forced.js). */
    [
      /^조건 (이 적 준비됨|여기 조사자 있음|여기 조사자 없음|여기 단서 있음|여기 단서 없음)$/,
      'forcedIf',
      (found) => ({ when: found[1] }),
      ['조건이 안 맞으면 뒤의 일을 하지 않기(강제)', '조건 이 적 준비됨'],
    ],
    [
      /^이 장소 단서 채우기 (?:(\d+)(인원)?|값)$/,
      'placeFill',
      (found) => ({ count: found[1] ? Number(found[1]) : null, per: Boolean(found[2]) }),
      ['이 장소의 단서를 그 수까지 채우기(값 = 카드의 단서 값)', '이 장소 단서 채우기 3'],
    ],
    [/^이 카드 장소 파멸 \+(\d+)$/, 'placeDoomAt', (found) => ({ by: Number(found[1]) }), ['이 카드(적)가 있는 장소에 파멸', '이 카드 장소 파멸 +1']],
    [
      /^이 카드 장소의 조사자마다 (피해|공포) \+(\d+)$/,
      'hitHere',
      (found) => ({ take: TAKE_KEYS[found[1]], count: Number(found[2]) }),
      ['이 카드(장소 · 적 · 붙은 카드)가 있는 장소의 조사자마다 받기', '이 카드 장소의 조사자마다 공포 +1'],
    ],
    [
      /^이 카드 (단서|자원|파멸) ([+-]\d+|모두 제거|차이만큼)$/,
      'selfToken',
      (found) => ({ kind: SELF_TOKENS[found[1]], by: SELF_BY[found[2]] === undefined ? Number(found[2]) : SELF_BY[found[2]] }),
      ['이 카드 위의 단서 · 자원 · 파멸(토큰 은행에서 — 「차이만큼」 = 성공한 차이만큼)', '이 카드 자원 +1'],
    ],
    [
      /^이 카드 단서 가져오기 (\d+)$/,
      'selfClueTake',
      (found) => ({ count: Number(found[1]) }),
      ['이 카드 위의 단서를 내 단서로', '이 카드 단서 가져오기 1'],
    ],
    [/^이 카드에 내 단서 (\d+)$/, 'selfClueGive', (found) => ({ count: Number(found[1]) }), ['내 단서를 이 카드 위에', '이 카드에 내 단서 1']],
    [
      /^이 카드 (단서|자원) (?:(\d+)(인원)? 이상|없음)이면 (승점 더미로|게임에서 빼기|따로 두기|조종|버리기)$/,
      'selfIf',
      (found) => ({ kind: SELF_TOKENS[found[1]], at: found[2] ? Number(found[2]) : 0, per: Boolean(found[3]), none: !found[2], then: found[4] }),
      ['이 카드 위의 토큰이 그만큼 모이면(없으면)', '이 카드 자원 1인원 이상이면 승점 더미로'],
    ],
    [
      /^필요 단서 (\d+)(인원)?$/,
      'needClues',
      (found) => ({ count: Number(found[1]), per: Boolean(found[2]) }),
      ['단서가 그만큼 있을 때만', '필요 단서 2'],
    ],
    [/^필요 손 (\d+)$/, 'needHand', (found) => ({ count: Number(found[1]) }), ['손 카드가 그만큼 있을 때만', '필요 손 4']],
    [/^단서 -(\d+)인원$/, 'cluesPer', (found) => ({ count: Number(found[1]) }), ['조사자당 단서 내기', '단서 -1인원']],
    /* 「실패하면 피해 +1」 · 「실패하면 고르기 …」처럼 꼴이 정해진 줄이 먼저 읽힌다. 그 밖의 일(「이 적의 공격」 …)은 판정에 실패하면 탁자가 한다(endTest → failDoEffects). */
    [/^실패하면 (.+)$/, 'failDo', (found) => ({ effects: parseLinked(found[1]) }), ['단추가 연 판정에 실패하면', '실패하면 이 적의 공격']],
  ];

  /* 붙일 카드 찾는 법: 「덱|위 n」 「사건|기술|자산|카드」 「영어 특성|…」 「n장」 「 서로 다른」 「 무작위」 「 내기」(찾은 카드를 붙이지 않고 비용을 내고 플레이) 「 숨김」(밑에 쌓은 덱 — 시장). 못 읽으면 null. */
  const ATTACH_SPEC = /^(덱|위 (\d+)) (사건|기술|자산|카드)(?: ([A-Za-z|]+))? (\d+)장( 서로 다른)?( 무작위)?( 내기)?( 숨김)?$/;
  const ATTACH_TYPES = { 사건: 'event', 기술: 'skill', 자산: 'asset', 카드: '' };

  function attachSpec(text) {
    const found = ATTACH_SPEC.exec(text);
    return found
      ? {
          top: found[2] ? Number(found[2]) : 0,
          type: ATTACH_TYPES[found[3]],
          traits: found[4] ? found[4].split('|') : [],
          count: Number(found[5]),
          distinct: Boolean(found[6]),
          random: Boolean(found[7]),
          play: Boolean(found[8]),
          hidden: Boolean(found[9]),
        }
      : null;
  }

  /* 「때 … 차이 2+」 = 2 이상, 「차이 1|3」 = 꼭 그 수. 차이가 없으면 null. */
  function whenMargin(found) {
    if (!found[2]) {
      return null;
    }
    const first = Number(found[2]);
    return found[3] === '+' ? { min: first } : { exact: [first].concat(found[3].split('|').filter(Boolean).map(Number)) };
  }

  /* 12-09 23:00 망령 「무기/주문 공격」 · 「능력치 상시 상승」: 구문 줄의 한국어 이름 → 탁자의 이름. */
  const SKILL_KEYS = { 의지: 'willpower', 지식: 'intellect', 힘: 'combat', 민첩: 'agility' };
  const STAT_KEYS = Object.assign({ 체력: 'health', 정신력: 'sanity' }, SKILL_KEYS);
  const ACT_KINDS = { 조사: 'investigate', 전투: 'fight', 회피: 'evade' };
  const TAKE_KEYS = { 피해: 'damage', 공포: 'horror' };

  /* 「행동 <이름>: …」의 조각 하나하나 — 판정을 꾸미는 것. 표에 없는 조각은 누를 때 먼저 하는 일(EFFECTS — 탄약 쓰기 · 소진 · 조건)로 읽는다. */
  const ACT_PARTS = [
    [/^(조사|전투|회피)$/, (found) => ({ kind: ACT_KINDS[found[1]] })],
    [/^능력 (의지|지식|힘|민첩)$/, (found) => ({ skill: SKILL_KEYS[found[1]] })],
    [/^보정 ([+-]\d+)$/, (found) => ({ mod: Number(found[1]) })],
    [/^능력 더하기 (의지|지식|힘|민첩)$/, (found) => ({ addSkill: SKILL_KEYS[found[1]] })],
    [/^추가 (?:피해|단서) \+(\d+)$/, (found) => ({ extra: Number(found[1]) })],
    [/^기호면 (피해|공포) \+(\d+)$/, (found) => ({ onSymbol: { take: TAKE_KEYS[found[1]], count: Number(found[2]) } })],
    /* 12-16 23:51 망령 「이런건 구현 못해?」(판정 단추가 없던 23장): [fast] 판정 능력(행동을 안 씀) · 자동 성공(맞대결 · 원 투 펀치) · 난이도가 카드대로인 사건(해석된 현실 · 유물 발굴). */
    [/^신속$/, () => ({ fast: true })],
    [/^자동 성공$/, () => ({ autoSuccess: true })],
    [/^난이도 (손으로|가장 높은 장막)$/, (found) => ({ difficulty: found[1] })],
    /* 12-19 아르카트의 칼날: 이 카드의 토큰(자원) 1개마다 +1, 성공하면 토큰을 최대 n 덜어 그만큼 피해를 더. */
    [/^보정 토큰마다 \+1$/, () => ({ perToken: true })],
    [/^성공하면 토큰 최대 (\d+) 덜어 추가 피해$/, (found) => ({ tokenExtra: Number(found[1]) })],
  ];

  /* 「올리면: …」의 조각: 그 판정 종류에서 성공했을 때 더 넣는 양(추가 피해 = 전투 · 추가 단서 = 조사)과 「성공하면 <일>」. */
  const TEST_KIND_KEYS = { 조사: 'investigate', 전투: 'fight', 회피: 'evade' };
  const COMMIT_EXTRA = { 피해: 'fight', 단서: 'investigate' };

  /* 12-17 08:19 망령 「자동화 할만한건 하자」: 「차이 n 이상이면 …」(n 이상 차로 성공하면 — 무자비한 일격 · 추론 · 용맹 · 제압 · 기회주의자)는 margin 으로. */
  const COMMIT_MARGIN = /^차이 (\d+) 이상이면 (.+)$/;

  /* 12-17 10:03 망령 「해봐 그럼」(지도력 · 「분부대로」 · 문밖으로): 「실패하면 …」은 판정에 실패했을 때, 「올릴 때 …」는 올린 그 자리에서 한다. 그 밖은 성공했을 때. */
  const COMMIT_WHEN = [
    [/^실패하면 /, 'fail'],
    [/^올릴 때 /, 'onCommit'],
    [/^성공하면 /, 'success'],
  ];

  /* 「아이콘: …」의 조건 글 → { kind: 'test' | 'at' | 'per' | 'equal', … }. 못 읽으면 null(그 줄은 아이콘을 안 더한다). */
  const ICON_CONDITIONS = [
    [
      /^판정 (기본 )?((?:전투|조사|회피)(?:\|(?:전투|조사|회피))*)$/,
      (found) => ({ kind: 'test', basic: Boolean(found[1]), tests: found[2].split('|').map((word) => ACT_KINDS[word]) }),
    ],
    [/^(.+) (이상|이하) (\d+)$/, (found) => ({ kind: 'at', count: found[1], more: found[2] === '이상', value: Number(found[3]) })],
    [
      /^(.+) (\d+)마다( 올림)?(?: 최대 (\d+))?$/,
      (found) => ({ kind: 'per', count: found[1], unit: Number(found[2]), up: Boolean(found[3]), max: Number(found[4]) || 0 }),
    ],
    [/^(.+)만큼(?: 최대 (\d+))?$/, (found) => ({ kind: 'per', count: found[1], unit: 1, up: false, max: Number(found[2]) || 0 })],
  ];

  const COMMIT_WORDS = { '내 판정': { kind: 'mine' }, '올린 카드 없음': { kind: 'alone' } };

  function commitCondition(text) {
    return COMMIT_WORDS[text] || iconCondition(text) || { kind: 'unknown', text };
  }

  function iconCondition(text) {
    const hit = ICON_CONDITIONS.map(([pattern, make]) => [text.match(pattern), make]).find(([found]) => found);
    return hit ? hit[1](hit[0]) : null;
  }

  function commitPart(into, part) {
    const extra = part.match(/^추가 (피해|단서) \+(\d+)$/);
    if (extra) {
      into.extra[COMMIT_EXTRA[extra[1]]] = Number(extra[2]);
      return;
    }
    const [head, list] = COMMIT_WHEN.find(([pattern]) => pattern.test(part)) || [/^/, 'success'];
    into[list].push(parseEffect(part.replace(head, '')));
  }

  /* 「예: 결말 R2; 알림 …」 → { label, does } (일이 없는 답은 does 가 빈 글). */
  function branchOption(text) {
    const at = text.indexOf(': ');
    return at < 0 ? { label: text.trim(), does: '' } : { label: text.slice(0, at), does: text.slice(at + 2) };
  }

  function parseCommit(text) {
    const commit = { extra: {}, success: [], fail: [], onCommit: [], margin: [] };
    text.split('; ').forEach((part) => {
      const margin = part.match(COMMIT_MARGIN);
      if (!margin) {
        commitPart(commit, part);
        return;
      }
      const at = Number(margin[1]);
      let entry = commit.margin.find((item) => item.at === at);
      if (!entry) {
        entry = { at, extra: {}, success: [], fail: [], onCommit: [] };
        commit.margin.push(entry);
      }
      commitPart(entry, margin[2]);
    });
    return commit;
  }

  function actPart(text) {
    for (const [pattern, build] of ACT_PARTS) {
      const found = text.match(pattern);
      if (found) {
        return build(found);
      }
    }
    return null;
  }

  function parseAct(label, text) {
    const act = {
      label,
      kind: '',
      skill: '',
      addSkill: '',
      mod: 0,
      extra: 0,
      onSymbol: null,
      fast: false,
      autoSuccess: false,
      difficulty: '',
      perToken: false,
      tokenExtra: 0,
      effects: [],
    };
    text.split('; ').forEach((part) => {
      const known = actPart(part);
      if (known) {
        Object.assign(act, known);
      } else {
        act.effects.push(...repeated(part));
      }
    });
    return act;
  }

  /* 12-19 「만약 …」의 조건 · 「판정 … X = …」의 셈: 꼴 → 값. 못 읽으면 { kind: 'unknown' }(조건은 늘 아님 · 셈은 X 그대로). */
  const IF_CONDS = [
    [/^특성 적 (있음|없음) (.+)$/, (found) => ({ kind: 'traitEnemy', want: found[1] === '있음', trait: found[2] })],
    [/^교전 안 한 특성 적 (있음|없음) (.+)$/, (found) => ({ kind: 'freeTraitEnemy', want: found[1] === '있음', trait: found[2] })],
    [/^적 (있음|없음)$/, (found) => ({ kind: 'enemy', want: found[1] === '있음' })],
    [/^이름 적 (있음|없음) (\S+)$/, (found) => ({ kind: 'namedEnemy', want: found[1] === '있음', codes: found[2].split('|') })],
    [/^장소 단서 (있음|없음)$/, (found) => ({ kind: 'placeClues', want: found[1] === '있음' })],
    [/^단서 (있음|없음)$/, (found) => ({ kind: 'clues', want: found[1] === '있음' })],
    [/^내 장소 특성 (.+)$/, (found) => ({ kind: 'hereTrait', want: true, trait: found[1] })],
    [/^특성 장소 (있음|없음) (.+)$/, (found) => ({ kind: 'traitPlace', want: found[1] === '있음', trait: found[2] })],
    [/^공포 (\d+) 이상$/, (found) => ({ kind: 'horrorAtLeast', want: true, count: Number(found[1]) })],
    [/^남은 정신력 없음$/, () => ({ kind: 'noSanity', want: true })],
    [/^남은 체력 또는 정신력 (\d+) 이하$/, (found) => ({ kind: 'lowEither', want: true, count: Number(found[1]) })],
    [/^손 (있음|없음)$/, (found) => ({ kind: 'hand', want: found[1] === '있음' })],
    [/^판 파멸 (있음|없음)$/, (found) => ({ kind: 'doomInPlay', want: found[1] === '있음' })],
    [/^범람 장소 조사자 (있음|없음)$/, (found) => ({ kind: 'floodSeats', want: found[1] === '있음' })],
    [/^탑승물에 탐$/, () => ({ kind: 'riding', want: true })],
    [/^주요사건 ([\d|]+)$/, (found) => ({ kind: 'agendaStage', want: true, stages: found[1].split('|').map(Number) })],
  ];
  const DIFFICULTY_COUNTS = [
    [/^판 파멸$/, () => ({ kind: 'doom' })],
    [/^특성 장소 수 (.+?)(?: 최대 (\d+))?$/, (found) => ({ kind: 'places', trait: found[1], max: Number(found[2] || 0) })],
    [/^특성 적 (전투|회피) 최고 (.+)$/, (found) => ({ kind: 'topEnemy', stat: found[1] === '전투' ? 'fight' : 'evade', trait: found[2] })],
    [/^가까운 특성 적 (전투|회피) (.+)$/, (found) => ({ kind: 'nearEnemy', stat: found[1] === '전투' ? 'fight' : 'evade', trait: found[2] })],
    [/^장소 장막( 인쇄)?$/, (found) => ({ kind: 'shroud', printed: Boolean(found[1]) })],
    [/^경보$/, () => ({ kind: 'alarm' })],
    [/^손 장수$/, () => ({ kind: 'hand' })],
    [/^공포$/, () => ({ kind: 'horror' })],
    [/^주요목적 단계 \+1$/, () => ({ kind: 'actStage' })],
  ];

  function readTable(table, text) {
    for (const [pattern, build] of table) {
      const found = text.match(pattern);
      if (found) {
        return Object.assign({ text }, build(found));
      }
    }
    return { kind: 'unknown', text };
  }

  function parseEffect(text) {
    for (const [pattern, op, build] of EFFECTS) {
      const found = text.match(pattern);
      if (found) {
        return Object.assign({ op }, build(found));
      }
    }
    return { op: 'unknown', text };
  }

  /* 「<일> ×n」은 그 일을 n번. */
  function repeated(text) {
    const found = text.match(/^(.+) ×(\d+)$/);
    return found ? Array.from({ length: Number(found[2]) }, () => parseEffect(found[1])) : [parseEffect(text)];
  }

  /* 「폭로 고르기」의 선택지 하나: { text(적힌 그대로 — 단추 글), manual(손으로), all(조사자마다), effects } */
  const OPTION_MANUAL = '손으로';
  const OPTION_ALL = '모두: ';

  /* 12-14 뒷면 고르기: 「대표: 」 = 대표 조사자가 받는다, 「결말 R1」 = 그 결말로 간다(일은 없다 — 탁자가 결말을 적어 둔다). */
  const OPTION_LEAD = '대표: ';
  const OPTION_RESOLUTION = /^결말 R(\d+)$/;

  function parseOption(text) {
    const all = text.startsWith(OPTION_ALL);
    const lead = text.startsWith(OPTION_LEAD);
    const manual = text === OPTION_MANUAL;
    const resolution = OPTION_RESOLUTION.exec(text);
    const does = text.slice(all ? OPTION_ALL.length : lead ? OPTION_LEAD.length : 0);
    return { text, manual, all, lead, resolution: resolution ? Number(resolution[1]) : 0, effects: manual || resolution ? [] : parseEffects(does) };
  }

  /* 「실패하면 고르기」의 선택지 하나: 보이는 글은 적힌 그대로, 일은 ` 그리고 ` 로 나눠 읽는다. */
  function failOption(text) {
    return Object.assign(parseOption(text.split(' 그리고 ').join('; ')), { text });
  }

  function parseEffects(text) {
    return text.split('; ').flatMap(repeated);
  }

  /* 「성공하면 · 실패하면」 뒤의 일들 — 「 그리고 」로 이은 것. */
  function parseLinked(text) {
    return text.split(' 그리고 ').flatMap(repeated);
  }

  /* 구문 표: [꼴(정규식), 종류, 읽은 값을 만드는 함수, 본보기 [이름, 줄]]. 새 구문은 여기에 줄을 더한다 — 다른 곳에서 줄을 따로 뜯어 읽지 않는다.
     본보기는 카드에 적을 수 있는 구문에만 단다(커스텀 카드 편집기가 그 줄을 단추로 보여 준다 — cardGuide). EFFECTS 의 넷째 칸도 같은 본보기. */
  const SYNTAX = [
    [
      /^사용: (\S+) 조사자당 (\d+)$/,
      'uses',
      (found) => ({ type: found[1], perInvestigator: Number(found[2]) }),
      ['사용 횟수(조사자당)', '사용: 단서 조사자당 1'],
    ],
    [/^사용: (\S+) (\d+)$/, 'uses', (found) => ({ type: found[1], count: Number(found[2]) }), ['사용 횟수', '사용: 탄약 4']],
    [/^고대 표식: (X|[+-]?\d+)$/, 'elderSign', (found) => ({ modifier: number(found[1]) })],
    [/^손 크기: ([+-]?\d+)$/, 'handSize', (found) => ({ by: Number(found[1]) }), ['손 크기', '손 크기: +2']],
    [/^칸: (\S+) ([+-]\d+)$/, 'slot', (found) => ({ slot: found[1], by: Number(found[2]) }), ['슬롯 칸 늘리기', '칸: 조력자 +1']],
    [
      /^봉인: (\S+)(?: 제외 (\S+))?(?: 최대 (\d+))?$/,
      'seal',
      (found) => ({
        tokens: found[1] === '아무거나' ? null : found[1].split('|'),
        except: found[2] ? found[2].split('|') : [],
        max: Number(found[3] || 0),
      }),
      ['토큰 봉인', '봉인: bless|curse 최대 3'],
    ],
    [/^봉인 출처: 뽑은 토큰$/, 'sealFromDrawn', () => ({})],
    [/^봉인 풀어 쓰기(?:: (.+))?$/, 'sealUse', (found) => ({ effects: found[1] ? parseEffects(found[1]) : [] })],
    [
      /^다시 뽑기: (\S+)(?: 제외 (\S+))?$/,
      'redraw',
      (found) => ({ tokens: found[1] === '아무거나' ? null : found[1].split('|'), except: found[2] ? found[2].split('|') : [] }),
      ['뽑은 토큰 무르기', '다시 뽑기: 아무거나 제외 auto_fail'],
    ],
    /* 12-17 03:21 시작 카드를 뽑기 전에 덱에서 찾아 이 카드 밑에 붙인다(계획 엄수 · 환혹 · 선조의 지식 · 밀거래 · 섬뜩한 낙인), 붙은 카드를 손에 있는 것처럼 낸다(계획 엄수 · 배낭). */
    [
      /^시작 붙이기: (.+)$/,
      'startAttach',
      (found) => ({ spec: attachSpec(found[1]) }),
      ['시작 카드 전에 덱에서 붙이기', '시작 붙이기: 덱 사건 Tactic|Supply 3장 서로 다른'],
    ],
    [
      /^시작 따로 덱: (.+?) = (.+?)(?: 더하기 (\S+))?$/,
      'sideDeck',
      (found) => ({ name: found[1], spec: attachSpec(found[2]), plus: found[3] ? found[3].split('|') : [] }),
      ['시작 때 덱에서 따로 덱 만들기', '시작 따로 덱: 직감 덱 = 덱 사건 Insight 11장'],
    ],
    [
      /^붙은 카드 내기(?:: (소진))?$/,
      'attachedPlay',
      (found) => ({ exhaust: Boolean(found[1]) }),
      ['붙은 카드를 손처럼 내기', '붙은 카드 내기: 소진'],
    ],
    /* 12-17 02:52 고른 능력(붉은 장갑을 낀 남자 「고른 둘의 기본값을 6 으로」 · 살아있는 잉크 「동그라미 친 능력 +1」): 이 카드에 고른 것(item.hypothesis)과
       시트 향상 칸의 「능력 고르기」에 적은 것을 능력으로 읽는다. 「기본」 = 그 능력의 기본값을 그 수로 올림, 「향상 n」 = 그 향상을 열었을 때만, 「나머지」 = 안 고른 능력에. */
    [
      /^능력치 고른 것( 기본)?(?: 향상 (\d+))?: ([+-]?\d+)(?: 나머지 ([+-]\d+))?$/,
      'choiceStat',
      (found) => ({
        base: Boolean(found[1]),
        upgrade: found[2] ? Number(found[2]) - 1 : -1,
        by: Number(found[3]),
        others: found[4] ? Number(found[4]) : 0,
      }),
      ['고른 능력의 수치', '능력치 고른 것: +1'],
    ],
    /* 12-09 23:00 망령 「능력치 상시 상승하는 계통의 카드들은 구문 넣어서 자동화」: 플레이 영역 · 위협 영역에 있는 동안 늘 붙는 수치(「… 중」이면 그 판정에서만). */
    [
      /^능력치: (의지|지식|힘|민첩|체력|정신력) ([+-]\d+)(?: (조사|전투|회피) 중)?$/,
      'stat',
      (found) => ({ stat: STAT_KEYS[found[1]], by: Number(found[2]), during: found[3] ? ACT_KINDS[found[3]] : '' }),
      ['늘 붙는 능력치', '능력치: 지식 +1 조사 중'],
    ],
    [/^행동: ([+-]\d+)$/, 'extraActions', (found) => ({ by: Number(found[1]) }), ['차례마다 행동 수', '행동: +1']],
    /* 12-14 (테스트 플레이): 장소에 부착된 동안 그 장소의 장막값을 올리는 카드(자욱한 안개 · 유물을 찾아라). 조사 난이도에 더한다(room/state.js testDifficulty). */
    /* 12-17 05:16 팀원 제보 「지하 세계의 포식자 주요 사건 2a 『모든 적은 +1 전투와 +1 회피를 얻습니다』 반영이 안 됩니다」:
       판에 있는 동안 적에게 늘 붙는 수치. 「여기」면 이 장소(부착 카드는 부착된 장소)의 적만, 아니면 모든 적 — 주요사건 · 주요목적은 지금 장일 때만(room/state.js enemyBonus). */
    [
      /^적 보정( 여기| 붙은)?(?: 특성 (\S+))?: (.+)$/,
      'enemyMod',
      (found) => Object.assign({ here: found[1] === ' 여기', host: found[1] === ' 붙은', trait: found[2] || '' }, enemyModParts(found[3])),
      ['적에게 늘 붙는 수치', '적 보정: 전투 +1; 회피 +1'],
    ],
    /* 12-17 07:59: 먹잇감 — 같은 장소에 조사자가 여럿일 때 교전할 사람(room/state.js preyPick). */
    [
      /^먹잇감: 가장 (높은|낮은|많은|적은) (의지|지식|힘|민첩|단서|손 카드|남은 체력|남은 정신력|피해|공포)$/,
      'prey',
      (found) => ({ most: ['높은', '많은'].includes(found[1]), what: found[2] }),
      ['먹잇감(여럿일 때 교전할 조사자)', '먹잇감: 가장 높은 민첩'],
    ],
    /* 12-17 07:59: 장소의 「[action]: 능력 판정 (N)」 — 장소 창의 단추가 그 판정을 연다(행동 1). 판정 뒤의 일은 카드 글대로. */
    [
      /^장소 판정: (의지|지식|힘|민첩) (\d+)(?:; 성공하면 (.+))?$/,
      'placeTest',
      /* 12-19: 「; 성공하면 <일>」 이 붙으면 성공한 뒤의 일도 탁자가(아케이드 「단서 1을 얻는다」). */
      (found) => ({ skill: SKILL_KEYS[found[1]], difficulty: Number(found[2]), label: found[1], success: found[3] ? parseEffects(found[3]) : null }),
      ['장소의 능력 판정 단추', '장소 판정: 의지 3'],
    ],
    [/^부착된 장소 장막값: \+(\d+)$/, 'attachShroud', (found) => ({ by: Number(found[1]) }), ['부착된 장소의 장막값', '부착된 장소 장막값: +2']],
    /* 12-09 23:00 망령 「무기/주문 공격」: 카드의 [행동] 능력 — 누르면 비용을 치르고 그 꾸밈대로 조사 · 전투 · 회피 판정을 연다. */
    [
      /^행동 (.+?): (.+)$/,
      'act',
      (found) => ({ act: parseAct(found[1], found[2]) }),
      ['조사 · 전투 · 회피 능력', '행동 전투 (충전): 전투; 필요 토큰 > 0; 토큰 -1; 능력 의지; 추가 피해 +1; 기호면 공포 +1'],
    ],
    /* 12-09 23:45 망령 「더 공통 자동화 할만한 것들이 있는지 검토하고 넣어봐」: 적 · 재앙의 키워드, 적의 출현 장소, 판정에 올린 기술 카드, 손에서 낸 사건. */
    [
      /^키워드: (급증|냉담|사냥꾼|거대|끈질김|달아남|전쟁)$/,
      'keyword',
      (found) => ({ word: found[1] }),
      ['키워드(급증 · 냉담 · 사냥꾼 · 거대 · 끈질김 · 달아남 · 전쟁)', '키워드: 사냥꾼'],
    ],
    /* 12-17 01:35 망령 「은폐랑 무리떼 자동화는?」 · 「몹 키워드 자동화는 전체적으로 검토해」: 무리 n · 은폐 n(인원 = 조사자마다) · 순찰(갈 곳). room/state.js 가 출현 · 적 단계에 쓴다. */
    [
      /^무리: (\d+)( 인원)?$/,
      'swarm',
      (found) => ({ count: Number(found[1]), perInvestigator: Boolean(found[2]) }),
      ['무리 n(조사자 덱 위에서 무리 카드)', '무리: 2'],
    ],
    [
      /^은폐: (\d+)( 인원)?$/,
      'conceal',
      (found) => ({ count: Number(found[1]), perInvestigator: Boolean(found[2]) }),
      ['은폐 n(미끼 n장과 숨음)', '은폐: 2'],
    ],
    [
      /^순찰: (장소 .+|단서 있는 곳|빈 장소|손으로)$/,
      'patrol',
      (found) => ({ goal: found[1].replace(/^장소 /, ''), named: found[1].startsWith('장소 ') }),
      ['순찰(적 단계에 그곳으로 한 걸음)', '순찰: 장소 The Farmhouse'],
    ],
    /* 12-10 엑셀시어 2인 시험: 「출현 — 가장 가까운 [[복도]] 장소」가 뽑은 조사자 자리에 나왔다 — 특성으로 정하는 출현(영어 특성 이름). 가장 가까운 곳이 하나일 때만 놓는다(state.js nearestWithTrait). */
    [/^출현 특성: (.+)$/, 'spawnTrait', (found) => ({ trait: found[1] }), ['출현 — 가장 가까운 그 특성의 장소', '출현 특성: Hall']],
    /* 12-17 01:08 망령 「적의 출현 키워드랑 폭로 키워드는 하나도 반영을 안 한 듯? 한밤에 가면에 나온 사교도들은 조사자가 없는 곳에 출현시키라고 선택지를 주지도 않고
       파멸이 놓인 채로 들어오지도 않아요 … 적들 전체적으로 검토」: 고르는 출현(빈 장소 · 이어진 장소 · 가장 먼 장소 · 단서 가장 많은 장소 · 그 특성의 장소) —
       후보가 하나면 탁자가 놓고, 여럿이면 판 위 띠에서 고른다(room/state.js spawnCandidates). 나타날 때 이 적에 놓는 파멸은 「출현 파멸: n」(enemiesEntered). */
    [
      /^출현 고르기: (빈 장소|이어진 장소|가장 먼 장소|모두에게서 가장 먼 장소|단서 가장 많은 장소|단서 가장 많은 조사자|손으로|특성 (.+)|빈 특성 (.+))$/,
      'spawnPick',
      (found) => ({ pick: found[2] ? '특성' : found[3] ? '빈 특성' : found[1], trait: found[2] || found[3] || '' }),
      ['출현 — 후보 중에서(하나면 저절로)', '출현 고르기: 빈 장소'],
    ],
    /* 12-17 01:22 「적의 폭로 글 — 자동화 여지 없나?」: 「파멸 1 또는 2」(바깥 공허의 기사 — 적은 수를 얹고 고르라고 알림) · 「조사자마다 단서 n 을 얹은 채로」(인스머스 주민 6장). */
    [
      /^출현 파멸: (\d+)( 또는 \d+)?$/,
      'spawnDoom',
      (found) => ({ count: Number(found[1]), more: Boolean(found[2]) }),
      ['나타날 때 이 적에 파멸', '출현 파멸: 1'],
    ],
    /* 12-17 01:27 망령 「조사자마다 스케일링 되는 것들」: 글로만 적힌 「조사자마다 체력 +N」(적) · 「조사자마다 파멸 한도 +N」(주요사건) — 탁자의 체력 · 파멸 한도에 더한다. */
    [/^체력 조사자마다: \+(\d+)$/, 'healthPer', (found) => ({ count: Number(found[1]) }), ['조사자마다 체력 +N', '체력 조사자마다: +2']],
    [/^파멸 한도 조사자마다: \+(\d+)$/, 'doomPer', (found) => ({ count: Number(found[1]) }), ['조사자마다 파멸 한도 +N', '파멸 한도 조사자마다: +1']],
    [
      /^출현 단서: (\d+)( 인원)?$/,
      'spawnClues',
      (found) => ({ count: Number(found[1]), perInvestigator: Boolean(found[2]) }),
      ['나타날 때 이 적에 단서(인원 = 조사자마다)', '출현 단서: 1 인원'],
    ],
    [/^출현: (.+)$/, 'spawn', (found) => ({ place: found[1] }), ['출현 장소(장소 이름)', '출현: 다락방']],
    [/^올리면: (.+)$/, 'commit', (found) => ({ commit: parseCommit(found[1]) }), ['판정에 올렸을 때', '올리면: 성공하면 카드 뽑기 1']],
    [/^내면: (.+)$/, 'onPlay', (found) => ({ effects: parseEffects(found[1]) }), ['손에서 냈을 때', '내면: 자원 +3']],
    /* 12-14 망령 「계속 할거 해」: 「둘(셋) 중 하나를 고른다」 재앙 — 선택지를 ` | ` 로 나눠 적는다. 읽힌 선택지는 공개 카드 창의 단추가 되고,
       못 읽은 선택지는 「손으로」(카드 글대로 손으로 한다). 앞에 「모두: 」가 붙으면 조사자마다. 탁자가 대신 고르지 않는다. */
    [
      /^폭로 고르기: (.+)$/,
      'revealChoice',
      (found) => ({ options: found[1].split(' | ').map(parseOption) }),
      ['폭로 — 하나 고르기', '폭로 고르기: 단서 -1 | 피해 +2 | 손으로'],
    ],
    /* 12-14 망령 「시나리오마다 있는 선택지들은 자동화 다 되있어?」 → 「할거 계속 해」: 주요사건 · 주요목적 뒷면의 「하나를 고른다」 — 선택지를 ` | ` 로.
       「결말 R1」 · 「모두: 피해 +1」 · 「대표: 공포 +2」 · 「손으로」. 단추의 글은 카드 뒷면 글의 선택지 줄(room/state.js flipLabels). 탁자가 대신 고르지 않는다. */
    /* 12-14 망령 「할 수 있는거 전부 다 해」: 뒷면의 「조사자 하나를 골라 따로 둔 ○○을 조종한다」 — 넘기면 탁자가 「누구에게 줄까요?」 창을 연다(고르는 것은 사람). */
    [
      /^넘기면 맡기기: (\S+)$/,
      'flipGive',
      (found) => ({ codes: found[1].split('|') }),
      ['주요사건 · 목적 뒷면 — 따로 둔 카드를 맡길 조사자 고르기', '넘기면 맡기기: <카드>'],
    ],
    [
      /^넘기면 고르기: (.+)$/,
      'flipChoice',
      (found) => ({ options: found[1].split(' | ').map(parseOption) }),
      ['주요사건 · 목적 뒷면 — 하나 고르기', '넘기면 고르기: 결말 R1 | 모두: 공포 +1 | 손으로'],
    ],
    [
      /^폭로: (.+)$/,
      'reveal',
      (found) => ({ effects: parseEffects(found[1]) }),
      ['폭로(뽑으면 바로)', '폭로: 판정 민첩 3; 실패하면 모자란 만큼 피해'],
    ],
    /* 12-19 망령 「손으로 남은거 검토」: 「(라운드 1회)」 · 「(게임 1회)」 = 조사자마다, 앞에 「모두 」가 붙으면 탁자 하나에(Group limit). */
    [
      /^단추 (.+?)(?: \((모두 )?(라운드|게임) 1회\))?: (.+)$/,
      'button',
      (found) => ({ label: found[1], once: Boolean(found[3]), group: Boolean(found[2]), game: found[3] === '게임', effects: parseEffects(found[4]) }),
      ['단추', '단추 쓰기: 필요 토큰 > 0; 토큰 -1; 자원 +1'],
    ],
    /* 12-14 망령 「조우카드 자동화 해볼법한건 시도해」: 위협 영역 · 플레이 영역 · 장소에 붙은 카드의 강제 효과 — 그 때가 오면 탁자가 한다(room/state.js runForced).
       때는 차례 끝(그 카드를 가진 조사자) · 라운드 끝(정비 단계를 마칠 때) · 조사 성공 뒤(부착된 장소를 조사에 성공했을 때). */
    [
      /^강제 (차례 끝 여기|차례 끝|라운드 시작|신화 끝|라운드 끝|조사 성공 뒤|조사 실패|마지막 단서|들어올 때|교전하면|조사 시작|조사 끝|적 시작|적 끝|공격할 때|출현 뒤): (.+)$/,
      'forced',
      (found) => ({ when: found[1], effects: parseEffects(found[2]) }),
      ['강제 효과(차례 끝 · 라운드 끝 · 부착된 장소 조사 성공 뒤)', '강제 차례 끝: 판정 의지 3; 성공하면 이 카드 버리기'],
    ],
    [/^참고: (.+)$/, 'note', (found) => ({ text: found[1] }), ['참고 글', '참고: 손으로 처리해요']],
    /* 12-09 「회합」 2인 시험: 다락방(들어온 뒤 공포 1) · 지하실(피해 1)의 강제 효과를 손으로 해야 했다 — 장소에 들어온 조사자에게 거는 일. */
    [/^들어오면: (.+)$/, 'onEnter', (found) => ({ effects: parseEffects(found[1]) }), ['장소에 들어온 뒤', '들어오면: 공포 +1']],
    /* 12-10 커튼콜 2인 시험: 로비 · 무대 뒤편을 공개할 때 「치워 둔 출입구 장소 중 무작위 2장을 놓는다」를 손으로 해야 했다 —
       장소를 공개할 때 하는 세팅 일(진행 단추와 같은 꼴 — 「세팅: 」을 뗀 것). 실행은 room/state.js revealEffects. */
    [
      /^공개하면: (.+)$/,
      'onReveal',
      (found) => ({ does: found[1] }),
      ['장소를 공개할 때(세팅 일)', '공개하면: 더미 <이름>에서 2장 <카드> 옆에 놓기'],
    ],
    /* 12-10 엑셀시어 2인 시험: 주요사건 「살인 사건」을 넘기자 뒷면(먼로 경사 · 아컴 경찰관 · 약점)을 손으로 해야 했다 —
       주요사건 · 주요목적을 넘길 때 그 카드 뒷면이 하는 세팅 일(공개하면과 같은 꼴). 실행은 room/state.js flipEffects. */
    /* 12-17 08:19 망령 「자동화 할만한건 하자」(캠페인 기록지를 보고 갈리는 뒷면 67장): 넘기면 물음 창 — 답을 누르면 그 답의 일(세팅 일)을 한다. 탁자는 고르지 않는다. */
    [
      /^넘기면 갈림: ([^|]+?) \| (.+)$/,
      'flipBranch',
      (found) => ({ question: found[1], options: found[2].split(' | ').map(branchOption) }),
      ['주요사건 · 목적 뒷면 — 기록지를 보고 답하기', '넘기면 갈림: 「…」가 기록돼 있나요? | 예: 결말 R2 | 아니요: 결말 R1'],
    ],
    /* 침수 시나리오 주요사건(20장)의 「숨이 막힌다」: 차례를 완전 범람 장소에서 시작해 차례 동안 덜 범람한 곳에 들어가지 못하면 직접 피해 n. */
    /* 12-17 09:27 망령 「다른 자동화는?」: 쓰러지면 뒤집어 다른 면 글을 하는 적(이단자 · 기억 · 기묘한 그림자 …) — 쓰러뜨리면 모두의 화면에 뒷면 창. */
    /* 12-17 09:34 망령 「할 거 해」: 피해를 받지 않는 적(요그 소토스의 새끼) · 주요사건 · 목적이 막는 적(「[[Silver Twilight]] 적은 피해를 받지 않는다」),
       경보 수치(달의 어두운 면 · 카지노 — 조사자마다 seat.alarm), 쓰러지면 알림(기록지에서 이름 지우기). */
    /* 12-17 11:30 망령 「응」(조건 따라 붙는 아이콘 — 굳건함 · 호기심 · 완력 · 방어적인 태세 …): 「아이콘: <조건> = <아이콘들>( 빼기)」. 조건은 셋 꼴 —
       「판정 (기본 )전투|조사|회피」(그 판정일 때) · 「<셈> 이상|이하 n」(맞으면 — 같은 카드의 줄 가운데 맞는 줄의 아이콘이 가장 많은 것 하나) ·
       「<셈> n마다( 올림)( 최대 m)」 · 「<셈>만큼( 최대 m)」(그 수만큼 아이콘을 곱함). 셈은 room/state.js 표 ICON_COUNTS. */
    [
      /^아이콘: (.+?) = ((?:의지|지식|힘|민첩|와일드)(?: (?:의지|지식|힘|민첩|와일드))*)( 빼기)?$/,
      'iconRule',
      (found) => ({ cond: iconCondition(found[1]), icons: found[2].split(' ').map((word) => SKILL_KEYS[word] || 'wild'), minus: Boolean(found[3]) }),
      ['조건에 따라 판정에 올린 이 카드에 더 붙는 아이콘', '아이콘: 손 카드 이상 4 = 의지 지식'],
    ],
    /* 12-17 11:30: 판정에 올릴 수 있는 때 — 「내 판정」 · 「올린 카드 없음」 · 「판정 (기본 )전투|조사|회피」 · 「<셈> 이상|이하 n」을 「; 」로. 안 맞으면 탁자가 막고 까닭을 알린다. */
    [
      /^올리기 조건: (.+)$/,
      'commitRule',
      (found) => ({ parts: found[1].split('; ').map(commitCondition) }),
      ['판정에 올릴 수 있는 때', '올리기 조건: 남은 정신력 이하 3'],
    ],
    /* 12-17 10:03 지도력: 다른 조사자의 판정에 올렸을 때 더 붙는 아이콘. */
    [
      /^남의 판정 아이콘: ((?:의지|지식|힘|민첩|와일드)(?: (?:의지|지식|힘|민첩|와일드))*)$/,
      'assistIcons',
      (found) => ({ icons: found[1].split(' ').map((word) => SKILL_KEYS[word] || 'wild') }),
      ['남의 판정에 올렸을 때 더 붙는 아이콘', '남의 판정 아이콘: 의지 와일드'],
    ],
    /* 12-17 11:43 망령 「해」(이야기 카드): 뒷면 이야기 글의 꼴이 정해진 일 — 승점 더미로 · 붙은 카드 버리기 · 모두 옮기기 <장소> · 주요목적 넘길 수 있음(고르는 일이라 단추만). */
    [
      /^이야기: (.+)$/,
      'story',
      (found) => ({ steps: found[1].split('; ') }),
      ['뒷면 이야기의 일(뒷면 창 단추가 앞면 카드에 한다)', '이야기: 승점 더미로'],
    ],
    /* 12-17 11:30 망령 「응」(적-장소 — 헴록 저택): 장소가 적-장소 면으로 뒤집힐 때 그 장소(· 이어진 장소)의 조사자마다 하는 일. 일이 알림뿐이면 한 번만. */
    [
      /^뒤집히면( 이어진 곳까지)?( 단서 있으면)?: (.+)$/,
      'onFlipEnemy',
      (found) => ({ near: Boolean(found[1]), needClues: Boolean(found[2]), effects: parseEffects(found[3]) }),
      ['적-장소 면으로 뒤집힐 때 그 장소의 조사자마다', '뒤집히면: 이 장소 적의 공격'],
    ],
    [/^피해 안 받음$/, 'noDamage', () => ({}), ['이 적은 피해를 받지 않음(카드 효과로만)', '피해 안 받음']],
    [
      /^적 피해 막기: (\S+)$/,
      'shieldEnemies',
      (found) => ({ who: found[1] }),
      ['지금 장 동안 그 특성(또는 카드)의 적은 피해 없음', '적 피해 막기: Silver Twilight'],
    ],
    [/^쓰러지면 알림: (.+)$/, 'defeatNote', (found) => ({ text: found[1] }), ['쓰러지면 할 일 알림', '쓰러지면 알림: 기록지에서 이름 지우기']],
    [/^경보 쓰기$/, 'alarmOn', () => ({}), ['조사자마다 경보 수치를 씀', '경보 쓰기']],
    [
      /^쓰러뜨린 특성 적 경보 \+(\d+) (\S+)$/,
      'alarmOnDefeat',
      (found) => ({ count: Number(found[1]), trait: found[2] }),
      ['그 특성 적을 쓰러뜨린 조사자 경보 +n', '쓰러뜨린 특성 적 경보 +1 Casino'],
    ],
    [/^쓰러지면 뒤집기$/, 'flipOnDefeat', () => ({}), ['쓰러지면 뒤집어 다른 면 글대로', '쓰러지면 뒤집기']],
    /* 12-17 08:54 망령 「장소류들은 자동화 할만한거 좀 해봐」: 뽑히면 판에 들어오는 조우 덱 장소(「Revelation - Put into play」) · 범람 한도 ·
       글로 적힌 연결(위아래 · 왼쪽 · 같은 이름끼리 · 같은 특성끼리). 「자산류도」: 첫 손에 있으면 게임 시작에 내는 카드(타로 등). */
    /* 주요사건 · 목적이 거는 판 전체 연결(「같은 줄의 장소끼리」 · 「이웃 칸끼리」)과 「신화 단계에 조우 카드를 뽑지 않는다」. */
    [/^판 연결: (같은 줄|이웃 칸)$/, 'boardLink', (found) => ({ how: found[1] }), ['지금 장이 거는 판 전체 연결', '판 연결: 이웃 칸']],
    [/^신화 조우 없음$/, 'noMythosDraw', () => ({}), ['신화 단계에 조우 카드를 뽑지 않음', '신화 조우 없음']],
    [/^판에 들어옴$/, 'enterBoard', () => ({}), ['조우 덱에서 뽑히면 판에 들어오는 장소', '판에 들어옴']],
    [/^범람 최대 (\d)$/, 'floodCap', (found) => ({ max: Number(found[1]) }), ['이 장소의 범람 한도(0 = 범람 안 함)', '범람 최대 1']],
    [
      /^연결: (위아래|왼쪽|오른쪽|앞뒤 열|같은 이름|특성 (.+))$/,
      'linkRule',
      (found) => ({ how: found[2] ? '특성' : found[1], trait: found[2] || '' }),
      ['글로 적힌 연결', '연결: 위아래'],
    ],
    [/^시작 손에 있으면 내기$/, 'openingPlay', () => ({}), ['게임이 시작될 때 첫 손에 있으면 플레이', '시작 손에 있으면 내기']],
    /* 12-17 08:54 망령 「탈 것은 배라던가 비슷한 계통이 꽤 있어서 해두는게 나을 것 같은데」: 탑승물(어선 · 토머스 도슨/엘리나 하퍼의 차 · 장갑차 · 로켓선 · 광차).
       「탑승물( 최대 n)」 = 판에 탑승물로 놓이는 카드, 「탑승물 이동: <영어 특성|아무>( 운전자)( 조우 카드 먼저)( 라운드에 한 번)」 = [행동] 이어진 장소로 옮기기,
       「탑승물 시동」 = 달림 · 멈춤 면 뒤집기(운전자), 「탑승물 잠김」 = 달리는 동안 타고 내리지 못함, 「탑승물 안 범람 없음」 = 탄 동안 범람하지 않은 곳으로 친다. */
    [/^탑승물(?: 최대 (\d+))?$/, 'vehicle', (found) => ({ limit: Number(found[1]) || 0 }), ['판에 탑승물로 놓이는 카드', '탑승물 최대 2']],
    [
      /^탑승물 이동: (\S+)( 운전자)?( 조우 카드 먼저)?( 라운드에 한 번)?$/,
      'vehicleMove',
      (found) => ({
        trait: found[1] === '아무' ? '' : found[1],
        driver: Boolean(found[2]),
        drawFirst: Boolean(found[3]),
        oncePerRound: Boolean(found[4]),
      }),
      ['[행동] 탑승물을 이어진 장소로', '탑승물 이동: Road 운전자 조우 카드 먼저 라운드에 한 번'],
    ],
    /* 12-17 09:10 망령 「자동화 할거 해둬」(탑승물 남은 것):
       「탑승물 떠날 때: 단서 n 사람마다; 모자라면 <피해|공포> m 나눠 | 판정 | <세팅 일>」(고속 추격전 도로 — 게임에 한 번 탑승물마다),
       「탑승물 발사: <특성> 단서 n 인원」(로켓선 — 모두 단서를 내고 그 특성 장소로, 토큰이 기호면 모두 내리고 뒷면 적으로),
       「광차」(적 단계 끝 바라보는 쪽으로 한 칸 — 레일에서 벗어나면 알림), 「바다 이동 행동 2」(탑승물 없이 해양 ↔ 해양), 「교전 중 탑승 막기」. */
    [
      /^탑승물 떠날 때: 단서 (\d+) 사람마다; 모자라면 (?:(피해|공포) (\d+) 나눠|(판정)|(.+))$/,
      'vehicleToll',
      (found) => ({
        per: Number(found[1]),
        take: found[2] ? TAKE_KEYS[found[2]] : '',
        amount: Number(found[3]) || 0,
        test: Boolean(found[4]),
        does: found[5] || '',
      }),
      ['탑승물이 이 장소를 떠날 때 단서 내기', '탑승물 떠날 때: 단서 2 사람마다; 모자라면 공포 2 나눠'],
    ],
    [
      /^탑승물 발사: (\S+) 단서 (\d+) 인원$/,
      'vehicleLaunch',
      (found) => ({ trait: found[1], per: Number(found[2]) }),
      ['[신속] 모두 단서를 내고 그 특성 장소로 발사', '탑승물 발사: Cosmos 단서 1 인원'],
    ],
    [/^광차$/, 'mineCart', () => ({}), ['적 단계 끝에 바라보는 쪽으로 한 칸', '광차']],
    [
      /^바다 이동 행동 (\d+)$/,
      'oceanToll',
      (found) => ({ actions: Number(found[1]) }),
      ['탑승물 없이 해양 ↔ 해양 이동에 행동 더', '바다 이동 행동 2'],
    ],
    [/^교전 중 탑승 막기$/, 'noBoardEngaged', () => ({}), ['이 적과 교전한 조사자는 탑승물에 못 탐', '교전 중 탑승 막기']],
    [/^탑승물 시동$/, 'vehicleFlip', () => ({}), ['[행동] 운전자가 시동을 켜고 끔(뒤집기)', '탑승물 시동']],
    [/^탑승물 잠김$/, 'vehicleLocked', () => ({}), ['달리는 동안 타고 내리지 못함', '탑승물 잠김']],
    [/^탑승물 안 범람 없음$/, 'vehicleDry', () => ({}), ['탄 동안 범람하지 않은 곳으로 침', '탑승물 안 범람 없음']],
    /* 12-17 08:47 「시나리오 고유 키워드」: 장막(카다스를 찾아서 · 돌아올 수 없는 지점 — 단서 없는 장막 장소에 선 조사자가 뒤집어 뒷면 이야기를 읽는다),
       좌우 연결(던위치 열차 칸 — 기호 대신 판의 왼쪽 · 오른쪽 칸과 이어짐), 장소 표시(대피소 n · 길 n — 장소 칩). */
    [/^장막$/, 'veiled', () => ({}), ['장막 — 단서가 없으면 뒤집어 뒷면 읽기', '장막']],
    [/^연결: 좌우$/, 'sideLinks', () => ({}), ['판의 왼쪽 · 오른쪽 장소와 연결', '연결: 좌우']],
    [/^표시: (.+)$/, 'placeTag', (found) => ({ text: found[1] }), ['장소 칩에 보이는 표시', '표시: 대피소 2']],
    /* 12-17 08:47 망령 「세개 다 해」(제단 위의 피 · 돌아온 던위치): 「[fast] 단서가 없으면 이 장소 밑의 조우 카드를 뽑는다(모두 합쳐 라운드에 한 번)」. */
    [/^밑 카드 뽑기$/, 'underDraw', () => ({}), ['단서가 없을 때 장소 밑의 조우 카드 뽑기', '밑 카드 뽑기']],
    /* 12-17 08:47 망령 「세개 다 해」: 「다른 조사자에게 가는 피해 · 공포를 대신 받을 수 있다」(경호원 · 신참 경찰 · 자비에 수사 …) — 피해 나누기 창에 같은 장소 조사자의 이 자산도. */
    [
      /^대신 받기: 같은 장소( 이어진 장소)?( 피해만| 공포만)?$/,
      'guard',
      (found) => ({ linked: Boolean(found[1]), kinds: found[2] ? [found[2].includes('피해') ? 'damage' : 'horror'] : ['damage', 'horror'] }),
      ['같은 장소 다른 조사자의 피해 · 공포를 대신 받음', '대신 받기: 같은 장소'],
    ],
    /* 12-17 08:43: 「이 주요사건이 넘어갈 때 그 위의 파멸을 다음 주요사건으로 옮긴다」(5장). */
    [/^넘길 때 파멸 이어 가기$/, 'doomCarry', () => ({}), ['넘길 때 파멸을 다음 주요사건으로', '넘길 때 파멸 이어 가기']],
    [
      /^숨막힘: (\d+)( 범람 줄여도)?( 차량)?$/,
      'air',
      (found) => ({ damage: Number(found[1]), lowerOk: Boolean(found[2]), vehicle: Boolean(found[3]) }),
      ['완전 범람 장소에서 숨이 막힘(차례 끝 직접 피해)', '숨막힘: 5'],
    ],
    [/^넘기면: (.+)$/, 'onFlip', (found) => ({ does: found[1] }), ['주요사건 · 목적을 넘길 때(세팅 일)', '넘기면: 시작 적: <카드> 1 @ <카드>']],
    [/^영구$/, 'permanent', () => ({}), ['영구', '영구']],
    /* 12-15 16:03 망령 「위니 약점의 '… 능력값에 더하는 대신 뺍니다'가 적용이 안 돼요」: 판정에 올리면 그 카드의 아이콘만큼 뺀다(room/state.js testResult). */
    [/^아이콘 빼기$/, 'negativeIcons', () => ({}), ['올린 아이콘이 능력값에서 빠짐', '아이콘 빼기']],
    /* 12-19 망령 「자동화가 남은 덩어리들 처리해」: 올릴 때 더 치르는 비용을 고르는 기술(「잘 봐!」 자원 · 힘의 격류 충전 — 판정 띠에서 0 ~ 최대를 고른다)과
       쓴 만큼 붙는 아이콘, 손에 있으면 꼭 올려야 하는 카드(오만함 · 꿈 기생충), 어맨다 샤프의 밑 카드(조사 단계 시작에 손에서 골라 밑에 — 내 판정마다 저절로 올라감). */
    [
      /^올릴 때 비용: (자원|충전) 최대 (\d+)$/,
      'commitSpend',
      (found) => ({ from: found[1], max: Number(found[2]) }),
      ['판정에 올릴 때 더 치르는 비용(판정 띠에서 고르기)', '올릴 때 비용: 자원 최대 3'],
    ],
    [
      /^쓴 만큼 아이콘: ((?:의지|지식|힘|민첩|와일드)(?: (?:의지|지식|힘|민첩|와일드))*)$/,
      'spentIcons',
      (found) => ({ icons: found[1].split(' ').map((word) => SKILL_KEYS[word] || 'wild') }),
      ['올릴 때 쓴 비용 하나마다 붙는 아이콘', '쓴 만큼 아이콘: 의지 와일드'],
    ],
    [/^강제 올리기$/, 'mustCommit', () => ({}), ['손에 있으면 내 판정마다 저절로 올림', '강제 올리기']],
    [
      /^밑 카드: 조사 시작$/,
      'beneath',
      () => ({}),
      ['조사 단계 시작에 카드 1장 뽑고 밑 카드를 손에서 고름 · 내 판정마다 올림', '밑 카드: 조사 시작'],
    ],
    /* 12-19 열쇠: 나타날 때 따로 둔 열쇠 n개를 이 적 위에(황혼회 간수 · 교도관 — 무작위라 「숨김」, 가져갈 때 색을 적는다). */
    [/^출현 열쇠: (\d+)$/, 'spawnKey', (found) => ({ count: Number(found[1]) }), ['나타날 때 이 적 위에 열쇠', '출현 열쇠: 1']],
    /* 12-19 망령 「계속 해」: 외부 신들의 전쟁 — 적 · 재앙의 세력(전쟁 키워드 적은 다른 세력 적 쪽으로 움직이고 공격한다), 인쇄되지 않은 파멸 한도(「그룹마다 6」),
       마지막 주요사건이 그 세력 적에게서 냉담 · 전쟁을 빼고 사냥꾼을 준다. */
    /* 12-19 벗어날 수 없는 아가리 「그 세력 조우 카드로 결정할 때 둘을 고른다」 · 웅웅대는 무리 · 트라일로고그 「피해와 공포 중 하나만 — 받는 사람이 고른다」(12-19 망령). */
    [/^결정 둘: (\S+)$/, 'decideTwice', (found) => ({ name: found[1] }), ['판에 있는 동안 그 세력 카드의 「결정」은 둘을 고름', '결정 둘: 파랑']],
    [/^공격 하나만: 피해 또는 공포$/, 'strikeOne', () => ({}), ['공격이 피해 · 공포 중 하나만(받는 사람이 고름)', '공격 하나만: 피해 또는 공포']],
    [/^변이 더: (\d+)$/, 'mutationExtra', (found) => ({ by: Number(found[1]) }), ['변이를 놓을 때마다 n 더(판에 있는 동안)', '변이 더: 1']],
    [/^체력 변이마다: \+(\d+)$/, 'mutationHealth', (found) => ({ by: Number(found[1]) }), ['변이마다 체력 +n', '체력 변이마다: +1']],
    [/^피해 변이마다: \+(\d+)$/, 'mutationDamage', (found) => ({ by: Number(found[1]) }), ['변이마다 공격 피해 +n', '피해 변이마다: +1']],
    [/^세력: (\S+)$/, 'faction', (found) => ({ name: found[1] }), ['적 · 재앙의 세력(외부 신들의 전쟁)', '세력: 파랑']],
    [/^파멸 한도: (\d+)$/, 'doomFixed', (found) => ({ count: Number(found[1]) }), ['카드에 인쇄되지 않은 파멸 한도', '파멸 한도: 6']],
    [
      /^세력 사냥꾼: (\S+)$/,
      'factionHunts',
      (found) => ({ name: found[1] }),
      ['이 주요사건 동안 그 세력 적은 냉담 · 전쟁 없이 사냥꾼', '세력 사냥꾼: 파랑'],
    ],
    /* 12-19 프로페시아 프로파나: 들어올 때 고른 공개된 장소가 「거점」 — 거점 밖에 있으면 능력치가 붙고, 단추로 아무 조사자를 거점으로 옮긴다. */
    [
      /^거점 밖 능력치: (의지|지식|힘|민첩) \+(\d+)$/,
      'locusStat',
      (found) => ({ stat: SKILL_KEYS[found[1]], by: Number(found[2]) }),
      ['거점(이 카드로 고른 장소) 밖에 있으면 붙는 능력치', '거점 밖 능력치: 지식 +1'],
    ],
    /* 12-19 명민한 거래 수완 · 아컴 동부 · 골동품 상점 · 포부르 마리니: 플레이 영역에 있는 동안(장소면 그 장소에 있는 동안) 내는 그 카드의 비용 깎기,
       남의 플레이 영역에 내기(같은 장소 조사자 — 손 카드 창 단추). 정신분석: 덱 검색 대신 치유 · 검색 뒤 치유 · 같은 장소 모두 차례로. */
    [
      /^(여기 )?비용 깎기: -(\d+) (자산|사건|카드)(?: ([A-Za-z|]+))?$/,
      'standingCut',
      (found) => ({ here: Boolean(found[1]), by: Number(found[2]), type: ATTACH_TYPES[found[3]], traits: found[4] ? found[4].split('|') : [] }),
      ['늘 그 카드의 비용 깎기(여기 = 이 장소에 있는 동안)', '비용 깎기: -1 자산 Item'],
    ],
    [
      /^남의 영역에 내기: (자산|사건|카드)(?: ([A-Za-z|]+))?$/,
      'playForOther',
      (found) => ({ type: ATTACH_TYPES[found[1]], traits: found[2] ? found[2].split('|') : [] }),
      ['그 카드를 같은 장소 다른 조사자의 플레이 영역에 내기', '남의 영역에 내기: 자산 Item'],
    ],
    [
      /^덱 검색 대신: 공포 -(\d+)$/,
      'searchInstead',
      (found) => ({ count: Number(found[1]) }),
      ['덱 검색 창에서 고르지 않고 공포 치유', '덱 검색 대신: 공포 -2'],
    ],
    [/^덱 검색 뒤: 공포 -(\d+)$/, 'searchAfter', (found) => ({ count: Number(found[1]) }), ['덱 검색으로 뽑은 뒤 공포 치유', '덱 검색 뒤: 공포 -2']],
    [/^덱 검색 차례: 같은 장소 모두$/, 'searchEach', () => ({}), ['같은 장소 조사자마다 차례로 덱 검색', '덱 검색 차례: 같은 장소 모두']],
    /* 12-19 외부 신들의 전쟁 주요목적: 「플레이어 카드에 파멸이 놓이면 아무 주요사건에도 그만큼」 — 탁자가 판 위 띠로 어느 덱에 놓을지 묻는다. */
    [
      /^강제 플레이어 카드 파멸: 주요사건에도$/,
      'doomEcho',
      () => ({}),
      ['플레이어 카드에 파멸이 놓이면 주요사건에도(고르기)', '강제 플레이어 카드 파멸: 주요사건에도'],
    ],
    /* 12-15 16:13 망령 「'이 카드를 다른 카드에 부착합니다' 같은 효과 처리도」 · 「'다른 카드에 부착'하는 효과 있는 카드에만」: 내면(또는 공개하면) 다른 카드에 붙는 카드 —
       자산 = 조사자의 플레이 영역 자산, 적 = 판의 적. 붙는 일은 room/state.js attachToCard. */
    [/^부착: (자산|적)$/, 'attachTo', (found) => ({ target: found[1] }), ['다른 카드에 붙는 카드', '부착: 자산']],
    [/^시작: 플레이 영역$/, 'startsInPlay', () => ({}), ['플레이 영역에서 시작', '시작: 플레이 영역']],
    [/^시작: 손$/, 'startsInHand', () => ({}), ['손에서 시작', '시작: 손']],
    /* 12-15 16:27 망령 「기본 약점이 부채라면 시작할 때 자원 3개 들고 시작」: 덱에 있으면 시작 자원이 바뀌는 카드(room/state.js newSeat). */
    [/^시작 자원: ([+-]\d+)$/, 'startResources', (found) => ({ amount: number(found[1]) }), ['시작 자원 바꿈', '시작 자원: -2']],
    [/^주머니 (\S+): (.+)$/, 'bag', (found) => ({ difficulty: found[1], tokens: found[2].split(' ') })],
    [/^토큰 (앞|뒤) (\S+): (X|[+-]?\d+)$/, 'token', (found) => ({ side: found[1], token: found[2], modifier: number(found[3]) })],
    /* 12-14 망령 「계속 할거 해」: 참조 카드의 기호 토큰에 붙은 「실패하면, 공포를 1 받습니다」 · 「실패하면, 단서 1개를 당신의 장소에 놓습니다」 —
       그 토큰을 뽑고 판정에 실패했을 때 판정 띠의 실패 효과 단추에 같이 뜬다(누르는 단추 — 저절로 주지 않는다). */
    [
      /^토큰 실패 (앞|뒤) (\S+): (피해|공포) \+(\d+)$/,
      'tokenFail',
      (found) => ({ side: found[1], token: found[2], take: TAKE_KEYS[found[3]], count: Number(found[4]) }),
      ['기호 토큰 — 실패하면 받기', '토큰 실패 앞 cultist: 공포 +1'],
    ],
    /* 12-16 22:29 망령 (「실패하면 … 조우 덱과 버린 조우 카드 더미에서 구울 적을 하나 찾아 그 카드를 뽑습니다」 — 「이런류가 꽤 많으니까」):
       실패하면 조우 덱 · 버린 더미에서 그 특성(「…」면 그 이름)의 적을 찾아 뽑기 — 판정 띠에 찾기 단추(누르면 걸러진 찾기 창, 고르는 것은 사람). */
    [
      /^토큰 실패 (앞|뒤) (\S+): 찾아 뽑기 (.+)$/,
      'tokenFail',
      (found) => ({ side: found[1], token: found[2], find: found[3] }),
      ['기호 토큰 — 실패하면 적 찾아 뽑기', '토큰 실패 앞 skull: 찾아 뽑기 Ghoul'],
    ],
    /* 12-17 00:17 망령 「구울 사제를 쓰러뜨리는 게 주요 목적 진행 조건인데 단서 외의 주요 목적 진행도 검토」: 주요목적 카드의 「목표 –」 가운데 꼴이 정해진 것.
       쓰러뜨리면 · 들어오면 <영어 이름> = 그 일이 일어나면, 단서 없음 <장소> · 모두 그 장소 <장소>( · 단서 없음) · 모두 후퇴 · 단서 모이면 바로 = 탁자가 그렇게 되면 넘긴다(room/state.js checkObjective).
       단서 낼 곳 <장소> = 그 장소의 조사자만 단서를 낸다(지불 창). */
    /* 12-19 외부 신들의 전쟁 마지막 주요사건: 「고대의 존재를 쓰러뜨리면 (→Rn)」 — 주요사건 · 주요목적 어디에 있든 넘기지 않고 결말을 적는다. 아래 줄보다 먼저 읽는다. */
    [
      /^목표: 쓰러뜨리면 (.+?) → 결말 (\S+)$/,
      'objective',
      (found) => ({ goal: '쓰러뜨리면', name: found[1], resolution: found[2] }),
      ['그 적을 쓰러뜨리면 결말(마지막 주요사건 등)', '목표: 쓰러뜨리면 Silenus → 결말 R3'],
    ],
    [
      /^목표: (쓰러뜨리면|들어오면|단서 없음|모두 그 장소|단서 낼 곳) (.+?)( · 단서 없음)?$/,
      'objective',
      (found) => ({ goal: found[1], name: found[2], noClues: Boolean(found[3]) }),
      ['주요목적 — 그 적을 쓰러뜨리면 넘김', '목표: 쓰러뜨리면 Ghoul Priest'],
    ],
    /* 12-19 외부 신들의 전쟁 주요목적 2: 「차원문 둘레에 조사자당 6 이상이면 봉인」. */
    [
      /^목표: 둘레 단서 (\S+) (\d+)(인원)?$/,
      'objective',
      (found) => ({ goal: '둘레 단서', name: found[1], count: Number(found[2]), per: Boolean(found[3]) }),
      ['주요목적 — 그 장소 둘레의 단서가 n(조사자당) 이상이면 넘김', '목표: 둘레 단서 86024 6인원'],
    ],
    /* 12-19 외부 신들의 전쟁 주요목적 1 「추종자 적이 판에 없을 때만 단서를 낸다」: 그 특성의 적이 판에 있으면 단서 지불 창을 막는다. */
    [
      /^단서 지불 막기: 특성 적 (.+)$/,
      'payBlock',
      (found) => ({ trait: found[1] }),
      ['그 특성 적이 판에 있으면 단서를 못 냄', '단서 지불 막기: 특성 적 Cultist'],
    ],
    [
      /^목표: (모두 후퇴|단서 모이면 바로)$/,
      'objective',
      (found) => ({ goal: found[1], name: '' }),
      ['주요목적 — 모두 후퇴하면 넘김', '목표: 모두 후퇴'],
    ],
    /* 12-16 22:36 망령 「추가 몬해?」: 조우 · 장소 · 주요사건 · 주요목적 · 이야기 · 적 카드 글의 「조우 덱과 버린 더미에서 X 를 찾아 …」 — 그 카드 창에 걸러진 찾기 단추
       (값은 특성 「Ghoul|Geist」 · 이름 「「Swarm of Rats」」 · 아무 적 「적」. 어디에 놓을지 · 몇 장인지는 글대로 사람이 — room/table.js findButtons). */
    [/^찾기( 뒷면)?: (.+)$/, 'find', (found) => ({ find: found[2], back: Boolean(found[1]) }), ['조우 덱 · 버린 더미에서 찾기 단추', '찾기: Ghoul']],
    [
      /^토큰 실패 (앞|뒤) (\S+): 단서 놓기 (\d+)$/,
      'tokenFail',
      (found) => ({ side: found[1], token: found[2], dropClues: Number(found[3]) }),
      ['기호 토큰 — 실패하면 단서를 장소에', '토큰 실패 앞 skull: 단서 놓기 1'],
    ],
    [
      /^시작 적: (\S+) (\S+) @ (\S+)(?: 파멸 (\d+))?$/,
      'step',
      (found) => ({ op: 'startEnemies', code: found[1], count: found[2], places: found[3].split('|'), doom: Number(found[4] || 0) }),
      ['시작할 때 놓는 적', '시작 적: <카드> 1 @ <카드>'],
    ],
    [
      /^세팅: 장소 놓기 (\S+) @ (-?\d+),(-?\d+)( 나머지 빼기)?$/,
      'step',
      (found) => ({ op: 'place', codes: found[1].split('|'), row: Number(found[2]), col: Number(found[3]), dropRest: Boolean(found[4]) }),
      ['장소 놓기 (줄,칸)', '세팅: 장소 놓기 <카드> @ 0,0'],
    ],
    [
      /^세팅: 더미 (\S+): (\S+)( 차례대로)?$/,
      'step',
      (found) => ({ op: 'pile', name: found[1], codes: found[2].split('|'), ordered: Boolean(found[3]) }),
    ],
    [
      /^세팅: 더미 (\S+) 밑 (\d+)장과 섞기: (\S+)$/,
      'step',
      (found) => ({ op: 'pileBottom', name: found[1], count: Number(found[2]), codes: found[3].split('|') }),
    ],
    [
      /^세팅: 더미 (\S+)에서 놓기 @ (-?\d+),(-?\d+)$/,
      'step',
      (found) => ({ op: 'pilePlace', name: found[1], row: Number(found[2]), col: Number(found[3]) }),
    ],
    [/^세팅: 더미 (\S+) 빼기 (\d+)$/, 'step', (found) => ({ op: 'pileDrop', name: found[1], count: Number(found[2]) })],
    [
      /^세팅: 더미 (\S+) 둘 중 하나: (\S+) \/ (\S+)$/,
      'step',
      (found) => ({ op: 'pileEither', name: found[1], lists: [found[2].split('|'), found[3].split('|')] }),
    ],
    [
      /^세팅: 더미 (\S+)에서 더미 (\S+?)(?:으)?로 (\d+)$/,
      'step',
      (found) => ({ op: 'pileMove', name: found[1], to: found[2], count: Number(found[3]) }),
    ],
    [/^세팅: 더미 (\S+) 섞기$/, 'step', (found) => ({ op: 'pileShuffle', name: found[1] })],
    [/^세팅: 장소 거두기 (\S+)$/, 'step', (found) => ({ op: 'pickUp', codes: found[1].split('|') })],
    [
      /^세팅: 장소 섞어 놓기 (\S+) @ (\S+)$/,
      'step',
      (found) => ({ op: 'scatter', codes: found[1].split('|'), cells: found[2].split('|').map((cell) => cell.split(',').map(Number)) }),
    ],
    [/^세팅: 주요목적 남기기 (\S+)$/, 'step', (found) => ({ op: 'keepThread', thread: 'act', codes: found[1].split('|') })],
    [/^세팅: 주요사건 남기기 (\S+)$/, 'step', (found) => ({ op: 'keepThread', thread: 'agenda', codes: found[1].split('|') })],
    [/^세팅: 주요목적 따로 두기$/, 'step', () => ({ op: 'threadAside', thread: 'act' })],
    [
      /^세팅: 수치 (\S+) (-?\d+)$/,
      'step',
      (found) => ({ op: 'counter', name: found[1], value: Number(found[2]) }),
      ['세는 수치', '세팅: 수치 경보 0'],
    ],
    [
      /^세팅: 수치 (\S+) (올리기|내리기) (\d+)$/,
      'step',
      (found) => ({ op: 'counterBy', name: found[1], by: (found[2] === '올리기' ? 1 : -1) * Number(found[3]) }),
    ],
    [/^세팅: 더미 (\S+) 뽑기 (\d+)$/, 'step', (found) => ({ op: 'pileDraw', name: found[1], count: Number(found[2]) })],
    [/^세팅: 더미 (\S+)에서 조우 덱에 섞기 (\d+)$/, 'step', (found) => ({ op: 'pileIntoDeck', name: found[1], count: Number(found[2]) })],
    [/^세팅: 장소 없애기 (\S+)$/, 'step', (found) => ({ op: 'removePlaces', codes: found[1].split('|') })],
    /* 12-14 (테스트 플레이 — 회합 1막 뒷면 「서재의 적을 모두 버린다」): 그 장소에 있는 적(교전 중이어도)을 조우 버린 더미로. */
    [/^세팅: 장소의 적 버리기 (\S+)$/, 'step', (found) => ({ op: 'discardEnemiesAt', codes: found[1].split('|') })],
    [/^세팅: 장소 공개 (\S+)$/, 'step', (found) => ({ op: 'revealPlaces', codes: found[1].split('|') })],
    [/^세팅: 장소 파멸 (\S+) ([+-]\d+)$/, 'step', (found) => ({ op: 'placeDoom', codes: found[1].split('|'), by: Number(found[2]) })],
    [/^세팅: 따로 두기 (\S+)$/, 'step', (found) => ({ op: 'setAside', codes: found[1].split('|') }), ['따로 두기', '세팅: 따로 두기 <카드>']],
    [/^세팅: 조우 덱 버린 더미와 섞기$/, 'step', () => ({ op: 'reshuffle' })],
    [/^세팅: 따로 둔 카드에 더하기 (\S+)$/, 'step', (found) => ({ op: 'addAside', codes: found[1].split('|') })],
    [/^세팅: 주요사건 빼기 (\S+)$/, 'step', (found) => ({ op: 'dropThread', thread: 'agenda', codes: found[1].split('|') })],
    [/^세팅: 주요목적 빼기 (\S+)$/, 'step', (found) => ({ op: 'dropThread', thread: 'act', codes: found[1].split('|') })],
    [
      /^세팅: 주요사건 파멸 \+인원$/,
      'step',
      () => ({ op: 'agendaDoom', perInvestigator: true }),
      ['주요사건 파멸 +인원', '세팅: 주요사건 파멸 +인원'],
    ],
    [/^세팅: 주요사건 파멸 ([+-]\d+)$/, 'step', (found) => ({ op: 'agendaDoom', by: Number(found[1]) })],
    [/^세팅: 더미 (\S+)에서 꺼내기 (\S+)$/, 'step', (found) => ({ op: 'pileTake', name: found[1], codes: found[2].split('|') })],
    [
      /^세팅: 더미 (\S+)에서 하나 놓기 (\S+)$/,
      'step',
      (found) => ({ op: 'pilePlaceBy', name: found[1], spots: found[2].split('|').map((spot) => spot.split(/[@,]/)) }),
    ],
    [/^세팅: 조우 덱 밑 (\d+)장에 섞기 (\S+)$/, 'step', (found) => ({ op: 'deckBottom', count: Number(found[1]), codes: found[2].split('|') })],
    [
      /^세팅: 더미 (\S+) 위 (\d+)장에 섞기 (\S+)$/,
      'step',
      (found) => ({ op: 'pileTop', name: found[1], count: Number(found[2]), codes: found[3].split('|') }),
    ],
    [
      /^세팅: 더미 (\S+) 밑에서 놓기 @ (-?\d+),(-?\d+)$/,
      'step',
      (found) => ({ op: 'pilePlace', name: found[1], row: Number(found[2]), col: Number(found[3]), bottom: true }),
    ],
    [/^세팅: 장소 거두어 더미 (\S+?)(?:으)?로 남기기 (\S+)$/, 'step', (found) => ({ op: 'boardToPile', name: found[1], keep: found[2].split('|') })],
    [/^세팅: 더미 (\S+)에 조사자 덱 (\d+)$/, 'step', (found) => ({ op: 'seatDecksToPile', name: found[1], count: Number(found[2]) })],
    [/^세팅: 더미 (\S+) 위 절반에 조사자 카드 섞기$/, 'step', (found) => ({ op: 'pileHalves', name: found[1] })],
    [/^세팅: 조우 덱 비우기$/, 'step', () => ({ op: 'deckToAside' })],
    [
      /^세팅: 장소 범람 (\S+) (부분|완전|올리기)$/,
      'step',
      (found) => ({ op: 'flood', codes: found[1] === '모두' ? null : found[1].split('|'), level: found[2] }),
    ],
    [
      /^세팅: 칸 범람 (\S+) (부분|완전|올리기)$/,
      'step',
      (found) => ({ op: 'flood', cells: found[1].split('|').map((cell) => cell.split(',').map(Number)), level: found[2] }),
    ],
    [
      /^세팅: 장소 표시 (\S+) (\d+|인원)$/,
      'step',
      (found) => ({ op: 'mark', codes: found[1].split('|'), count: Number(found[2]) || 0, perInvestigator: found[2] === '인원' }),
    ],
    [
      /^세팅: 칸 표시 (\S+) (\d+|인원)$/,
      'step',
      (found) => ({
        op: 'mark',
        cells: found[1].split('|').map((cell) => cell.split(',').map(Number)),
        count: Number(found[2]) || 0,
        perInvestigator: found[2] === '인원',
      }),
    ],
    [/^세팅: 판 치우기$/, 'step', () => ({ op: 'clearBoard' })],
    [/^세팅: 게임에서 빼기 (\S+)$/, 'step', (found) => ({ op: 'purge', codes: found[1].split('|') })],
    [/^세팅: 조사자 단서 비우기$/, 'step', () => ({ op: 'seatCluesClear' })],
    /* 12-17 01:11 주요사건 · 목적 뒷면 「(→R1)」: 그 결말을 적어 둔다(끝내기 창이 미리 고른다 — 탁자는 시나리오를 끝내지 않는다). */
    [/^세팅: 결말 R(\d+)$/, 'step', (found) => ({ op: 'resolution', at: 'R' + found[1] })],
    [/^세팅: 조사자 이동 (\S+)$/, 'step', (found) => ({ op: 'seatsTo', code: found[1] })],
    [
      /^세팅: 더미 (\S+)에서 (\d+)장 (\S+) 옆에 놓기$/,
      'step',
      (found) => ({ op: 'pileNear', name: found[1], count: Number(found[2]), code: found[3] }),
    ],
    [/^세팅: 단서 쓰기 (\d+)(인원)?$/, 'step', (found) => ({ op: 'spendClues', count: Number(found[1]), perInvestigator: Boolean(found[2]) })],
    /* 12-10 미스캐토닉 박물관 2인 시험: 박물관 로비의 「거기 있는 조사자들이 단서 1[인원]을 모아 쓰면 전시장 한 장」 — 그 장소의 조사자만 내고, 모자라면 아무것도 쓰지 않고 그 단추를 멈춘다. */
    [
      /^세팅: 단서 모아 쓰기 (\d+)(인원)? @ (\S+)$/,
      'step',
      (found) => ({ op: 'spendCluesAt', count: Number(found[1]), perInvestigator: Boolean(found[2]), code: found[3] }),
    ],
    [/^세팅: 따로 둔 카드에서 조우 덱에 섞기 (\S+)$/, 'step', (found) => ({ op: 'asideIntoDeck', codes: found[1].split('|') })],
    [/^세팅: 주머니 최소 (\S+) (\d+)$/, 'step', (found) => ({ op: 'bagAtLeast', token: found[1], count: Number(found[2]) })],
    /* 12-17 04:08 「혼돈 주머니에 … 추가」(이 시나리오만 — 심연의 공물 축복 · 저주 등): 이 탁자의 주머니만. */
    [
      /^세팅: 주머니 바꾸기 (\S+) ([+-]\d+)$/,
      'step',
      (found) => ({ op: 'bagShift', token: found[1], by: Number(found[2]) }),
      ['주머니 바꾸기(이 탁자만)', '세팅: 주머니 바꾸기 bless +5'],
    ],
    /* 12-17 03:51 「캠페인이 끝날 때까지 혼돈 주머니에 … 추가」(지하 세계의 포식자 옛 존재 등): 주머니에 넣고 진행에도 적는다(끝내기). */
    [
      /^세팅: 캠페인 주머니 (\S+) ([+-]\d+)$/,
      'step',
      (found) => ({ op: 'campaignBag', token: found[1], by: Number(found[2]) }),
      ['캠페인 주머니 바꾸기', '세팅: 캠페인 주머니 elder_thing +1'],
    ],
    [/^세팅: 더미 (\S+)에서 장소에 놓기 @ (\S+)$/, 'step', (found) => ({ op: 'pileSpread', name: found[1], codes: found[2].split('|') })],
    [/^세팅: 더미 (\S+)에 조우 덱 (\d+)$/, 'step', (found) => ({ op: 'deckToPile', name: found[1], count: Number(found[2]) })],
    [/^세팅: 주요목적 다음$/, 'step', () => ({ op: 'advanceThread', thread: 'act' })],
    /* 12-19 망령 「계속 해」(대규모 플레이 — 외부 신들의 전쟁): 세력마다 따로 넘기는 주요사건 덱(세력 차례대로 적는다 — 첫 줄이 탁자의 주요사건 칸).
       > 뒤는 그 세력 덱의 마지막 장을 넘기면 들어오는 따로 둔 주요사건(그때 다른 덱 · 주요목적은 게임에서 빠진다). */
    [
      /^세팅: 주요사건 갈래 (\S+) (\S+) > (\S+)$/,
      'step',
      (found) => ({ op: 'agendaTrack', name: found[1], codes: found[2].split('|'), final: found[3] }),
      ['세력마다 따로 넘기는 주요사건 덱', '세팅: 주요사건 갈래 초록 86005|86006|86007 > 86040'],
    ],
    [/^세팅: 주요사건 다음$/, 'step', () => ({ op: 'advanceThread', thread: 'agenda' })],
    [/^세팅: 조우 덱에 섞기 (\S+)$/, 'step', (found) => ({ op: 'intoDeck', codes: found[1].split('|') })],
    [/^세팅: 조사자 단서 (\d+)$/, 'step', (found) => ({ op: 'seatClues', count: Number(found[1]) })],
    [/^세팅: 승점 더미 (\S+)$/, 'step', (found) => ({ op: 'toVictory', codes: found[1].split('|') })],
    [
      /^질문 (\S+): (.+) = (.+)$/,
      'ask',
      (found) => ({ key: found[1], text: found[2], answers: found[3].split('|') }),
      ['펴기 전에 묻기', '질문 길: 어느 길로 왔나요? = 숲|강'],
    ],
    [
      /^기록 (\S+)=(.+?): (.+)$/,
      'record',
      (found) => ({ key: found[1], answer: found[2], text: found[3] }),
      ['진행 기록(기록지)에 이 글이 적혀 있으면 그 답을 먼저 골라 둠', '기록 길=숲: 조사자들이 숲길로 들어섰다'],
    ],
    [/^세팅: 장소 빼기 (\d+) @ (\S+)$/, 'step', (found) => ({ op: 'dropPlaces', count: Number(found[1]), codes: found[2].split('|') })],
    [
      /^세팅: 장소 밑에 조우 덱 (\d+)(?: \+ (\S+))? @ (\S+)$/,
      'step',
      (found) => ({ op: 'under', count: Number(found[1]), extra: found[2] ? found[2].split('|') : [], codes: found[3].split('|') }),
    ],
    [
      /^세팅: 카드 놓기 (\S+) @ (\S+)(?: 단서 (\S+))?$/,
      'step',
      (found) => ({ op: 'spread', cards: found[1].split('|'), codes: found[2].split('|'), clues: found[3] || '0' }),
    ],
    [
      /^세팅: 대표 조사자 위협 영역에 (\S+)$/,
      'step',
      (found) => ({ op: 'leadThreat', code: found[1] }),
      ['대표 조사자 위협 영역에', '세팅: 대표 조사자 위협 영역에 <카드>'],
    ],
    [/^세팅: 주요사건 무작위 (\S+)$/, 'step', (found) => ({ op: 'agenda', codes: found[1].split('|') })],
    /* 12-13 커튼콜 「깨어나다」 뒷면 「3장의 주요목적 2a 중 무작위로 하나로 진행하고 나머지 2장은 게임에서 제외」 */
    [
      /^세팅: 주요목적 무작위 하나 남기기 (\S+)$/,
      'step',
      (found) => ({ op: 'pickThread', thread: 'act', codes: found[1].split('|') }),
      ['주요목적 여러 판 중 무작위 하나', '세팅: 주요목적 무작위 하나 남기기 <카드>|<카드>'],
    ],
    /* 12-13 커튼콜 「깨어나다」 뒷면 「따로 둔 장소 중 무작위 하나를 놓고 거기에 창백한 가면을 쓴 남자 출현」 — 더미 이름@옆에 둘 장소, 그 장소에 놓을 적 */
    [
      /^세팅: 더미 중 무작위 장소 놓기 (\S+) 적 (\S+)$/,
      'step',
      (found) => ({ op: 'pilesRandomNear', piles: found[1].split('|').map((part) => part.split('@')), foe: found[2] }),
    ],
    /* 12-13 커튼콜 「이방인」 뒷면 「창백한 가면을 쓴 남자를 버리는 대신 로비로 이동」 — 판에 없으면 버린 더미 · 승점 더미 · 따로 둔 카드에서 꺼내 놓는다 */
    [
      /^세팅: 적 옮기기 (\S+) @ (\S+)(?: 떠난 자리 표시 (\d+))?$/,
      'step',
      (found) => ({ op: 'foeTo', code: found[1], place: found[2], markLeft: Number(found[3] || 0) }),
      ['적을 그 장소로(판에 없으면 꺼내서)', '세팅: 적 옮기기 <카드> @ <카드> 떠난 자리 표시 1'],
    ],
    [
      /^세팅: 더미 (\S+)에서 이어진 자리에 모두 놓기$/,
      'step',
      (found) => ({ op: 'pileLinked', name: found[1] }),
      ['따로 둔 장소를 연결대로 놓기', '세팅: 더미 <이름>에서 이어진 자리에 모두 놓기'],
    ],
    [/^세팅: 주머니에 넣기 (\S+) (\d+)$/, 'step', (found) => ({ op: 'bagAdd', token: found[1], count: Number(found[2]) })],
    [/^세팅: 특성 장소 표시 (\S+) (\d+)$/, 'step', (found) => ({ op: 'markTrait', trait: found[1], count: Number(found[2]) })],
    /* 12-17 05:16 팀원 제보(지하 세계의 포식자): 「무작위로 조우 세트 4개 중 하나를 골라 조우 덱에 섞기」 — 따로 둔 카드 중 그 세트(조우 세트 번호)의 카드를 모두. */
    [
      /^세팅: 따로 둔 세트 중 무작위 하나 조우 덱에 섞기 (\S+)$/,
      'step',
      (found) => ({ op: 'asideSetIntoDeck', sets: found[1].split('|') }),
      ['따로 둔 조우 세트 중 무작위 하나를 조우 덱에', '세팅: 따로 둔 세트 중 무작위 하나 조우 덱에 섞기 agents_of_yog|agents_of_shub'],
    ],
    /* 「~ 적이 나올 때까지 조우 덱 맨 위를 버리고 그 적을 X 에 출현(대표 조사자가 뽑음)」 — 찾는 것 = 영어 특성 · 「적」, 「3인이상 m」이면 그때 m마리, 「파멸 n」이면 그 적에 파멸. */
    [
      /^세팅: 조우 덱 버려 적 찾기 (\S+) (\d+)(?: 3인이상 (\d+))? @ (\S+)(?: 파멸 (\d+))?$/,
      'step',
      (found) => ({
        op: 'digEnemy',
        find: found[1],
        count: Number(found[2]),
        many: found[3] ? Number(found[3]) : Number(found[2]),
        where: found[4],
        doom: Number(found[5] || 0),
      }),
      ['적이 나올 때까지 조우 덱 버리기', '세팅: 조우 덱 버려 적 찾기 Monster 1 @ <장소|대표> 파멸 1'],
    ],
    /* 따로 둔 장소를 이어진(연결 기호) 장소 옆 빈 칸에 — 이미 판에 있으면 그대로(「플레이 중이 아니면 따로 둔 의식 장소를 놓는다」). */
    [
      /^세팅: 장소 이어 놓기 (\S+)$/,
      'step',
      (found) => ({ op: 'placeLinked', codes: found[1].split('|') }),
      ['따로 둔 장소를 이어진 곳 옆에(판이 여럿이면 |)', '세팅: 장소 이어 놓기 <장소>'],
    ],
    [
      /^세팅: 무리 더하기 (\S+) (\d+)$/,
      'step',
      (found) => ({ op: 'swarmAdd', code: found[1], count: Number(found[2]) }),
      ['판의 그 적에 무리 카드 더하기', '세팅: 무리 더하기 <카드> 2'],
    ],
    [/^세팅: 판의 적 모두 버리기$/, 'step', () => ({ op: 'discardAllEnemies' })],
    [/^세팅: 모든 장소 공개$/, 'step', () => ({ op: 'revealAll' })],
    /* 12-17 09:34 「경보 수치를 쓰는 시나리오」(달의 어두운 면 · 카지노): 탁자에 경보 칸을 켠다. 참조 카드 토큰 X = 경보 절반(올림)은 「토큰 X <토큰>: 경보 절반」. */
    [/^세팅: 경보 쓰기$/, 'step', () => ({ op: 'alarmOn' })],
    [/^토큰 X (\S+): 경보 절반$/, 'tokenAlarm', (found) => ({ token: found[1] })],
    /* 12-19 외부 신들의 전쟁 참조 카드: 기호 토큰이 하는 일(실패하면 · 뽑자마자) — 일은 표 EFFECTS(변이 · 버린 더미 뽑기 · 올린 카드 무리로). */
    [
      /^토큰 (실패|공개) (앞|뒤) (\S+): 일 (.+)$/,
      'tokenDo',
      (found) => ({ when: found[1], side: found[2], token: found[3], effects: parseEffects(found[4]) }),
      ['기호 토큰의 일(실패하면 · 뽑자마자)', '토큰 실패 앞 cultist: 일 변이 +1 가장 가까운 Mutated'],
    ],
    /* 12-19 망령 「손으로 남은거 검토」: 참조 카드의 「-n for each …」 — TTS 자료는 한 개 몫(-n)만 적혀 고정값처럼 들어갔다(외부 신들의 전쟁 해골 등 9장).
       「토큰 마다 앞|뒤 <토큰>: <셈> -n( 최대 -m)」 = 판정할 때 셈만큼 곱한다(셈은 room/state.js TOKEN_COUNTS 표). 셀 수 없는 것은 「손으로」(판정 띠에서 보정). */
    [
      /^토큰 마다 (앞|뒤) (\S+): (?:손으로|(\S+ \S+)(?: (.+?))? (-\d+)(?: 최대 -(\d+))?)$/,
      'tokenEach',
      (found) => ({
        side: found[1],
        token: found[2],
        count: found[3] || '',
        arg: found[4] || '',
        per: Number(found[5] || 0),
        max: Number(found[6] || 0),
      }),
    ],
    /* 12-17 08:19 (기록지 갈림 — 「VIP 살해」에 없으면 보유 카드에서 찾아 출현): 덱 · 따로 둔 곳에 없는 카드를 보유에서 꺼내 그 장소에 적으로. 「대표」 = 대표 조사자의 장소. */
    [/^세팅: 보유에서 적 출현 (\S+) @ (\S+)$/, 'step', (found) => ({ op: 'collectionSpawn', code: found[1], places: found[2].split('|') })],
    /* 12-17 08:19 (인스머스 열쇠 15장): 「따로 둔 열쇠를 이 장소에」 — 색 이름이나 「숨김」(무작위 뒷면 열쇠 — 앞면은 손으로 확인). @ 여기 = 방금 공개한 장소. */
    /* 12-17 08:54 탑승물: 「탑승물 놓기 <카드> @ <장소>( 모두 태우기)」(악마의 암초 — 모든 조사자는 어선에서 시작). */
    [
      /^세팅: 탑승물 놓기 (\S+) @ (\S+)( 모두 태우기)?$/,
      'step',
      (found) => ({ op: 'vehiclePut', code: found[1], places: found[2].split('|'), boardAll: Boolean(found[3]) }),
    ],
    [/^세팅: 열쇠 놓기 (\S+) @ (\S+)$/, 'step', (found) => ({ op: 'keyPut', key: found[1], code: found[2] })],
    [/^세팅: 더미 (\S+)에 더하기 (\S+)$/, 'step', (found) => ({ op: 'pileAdd', name: found[1], codes: found[2].split('|') })],
    [/^세팅: 더미 (\S+) 적 모두 출현 @ (\S+)$/, 'step', (found) => ({ op: 'pileSpawn', name: found[1], code: found[2] })],
    /* 12-17 05:30 팀원 제보 · 05:40 망령 「특정 특성 범위의 약점을 무작위로 찾아서 플레이어 손에 집어넣는 (+ 이후 아예 시트에 있는 덱에 쳐넣는) 기능」. */
    [
      /^세팅: 약점 찾기 (\S+) (손|덱) (모두|대표)$/,
      'step',
      (found) => ({ op: 'weakness', trait: found[1], to: found[2] === '손' ? 'hand' : 'deck', who: found[3] }),
      ['무작위 기본 약점 넣기', '세팅: 약점 찾기 Madness 손 대표'],
    ],
    [/^세팅: 빼기 무작위 (\d+) @ (\S+)$/, 'step', (found) => ({ op: 'dropAside', count: Number(found[1]), codes: found[2].split('|') })],
    [/^알림: (.+)$/, 'step', (found) => ({ op: 'notice', text: found[1] }), ['알림 글', '알림: 조사자는 모두 서재에서 시작해요']],
    [
      /^진행 단추 (.+?)( \(한 번\))?: (.+)$/,
      'sceneButton',
      (found) => ({ label: found[1], once: Boolean(found[2]), does: found[3] }),
      ['진행 중에 누르는 단추', '진행 단추 문 열기 (한 번): 장소 공개 <카드>'],
    ],
    [/^스크립트: (.+)$/, 'script', (found) => ({ name: found[1] })],
  ];

  /* 「X」(글에서 세어야 하는 값)는 null 로 — 탁자가 손으로 보정하라고 알린다. */
  function number(text) {
    return text === 'X' ? null : Number(text);
  }

  async function load() {
    db = await MKH.data.fetchJson('auto').catch(() => db);
  }

  function parsePlain(line) {
    for (const [pattern, kind, build] of SYNTAX) {
      const found = line.match(pattern);
      if (found) {
        return Object.assign({ kind, line }, build(found));
      }
    }
    return { kind: 'unknown', line };
  }

  /* 줄 앞의 「[질문=답] 」은 조건: 그 질문에 그 답을 골랐을 때만 하는 일이다. 답을 「|」로 이으면 그중 하나일 때.
     12-17 04:08 조건은 겹쳐 적을 수 있다 — 「[선택1=아니요] [선택2=예] 세팅: …」(갈림 안의 갈림 — 모두 맞을 때만, guards). 「난이도」는 탁자가 펴는 난이도(쉬움 · 보통 · 어려움 · 전문가). */
  function parse(line) {
    const found = line.match(/^\[(\S+?)=([^\]]+)\] (.+)$/);
    if (!found) {
      return parsePlain(line);
    }
    const inner = parse(found[3]);
    const guards = [{ key: found[1], answer: found[2] }].concat(inner.guards || []);
    return Object.assign(inner, { line, when: guards[0], guards });
  }

  /* 12-09 14:22 망령 「스크립트도 구문으로 넣을 수 있게」: 커스텀 카드 편집기가 쓰는 것 둘 — 쓸 수 있는 구문의 본보기(cardGuide)와 적은 줄의 확인(check).
     카드에 적을 수 있는 종류는 표 CARD_KINDS(시나리오 준비 · 주머니 구문은 카드에 적어도 탁자가 읽지 않는다). */
  const CARD_KINDS = [
    'story',
    'commitRule',
    'iconRule',
    'onFlipEnemy',
    'assistIcons',
    'noDamage',
    'shieldEnemies',
    'defeatNote',
    'alarmOn',
    'alarmOnDefeat',
    'flipOnDefeat',
    'vehicleToll',
    'vehicleLaunch',
    'mineCart',
    'oceanToll',
    'noBoardEngaged',
    'boardLink',
    'noMythosDraw',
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
    'placeTag',
    'underDraw',
    'guard',
    'doomCarry',
    'flipBranch',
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
    'handSize',
    'slot',
    'seal',
    'sealFromDrawn',
    'sealUse',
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
    'placeTest',
    'prey',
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
    'factionHunts',
    'locusStat',
    'standingCut',
    'playForOther',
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
    story: '이야기 카드의 일',
    commitRule: '올리기 조건',
    iconRule: '조건 아이콘',
    onFlipEnemy: '적-장소로 뒤집히면',
    assistIcons: '남의 판정 아이콘',
    noDamage: '피해 안 받음',
    shieldEnemies: '적 피해 막기',
    defeatNote: '쓰러지면 알림',
    alarmOn: '경보 수치 씀',
    alarmOnDefeat: '쓰러뜨리면 경보',
    flipOnDefeat: '쓰러지면 뒤집기',
    vehicleToll: '탑승물이 떠날 때 단서',
    vehicleLaunch: '탑승물 발사',
    mineCart: '광차',
    oceanToll: '바다 이동 행동',
    noBoardEngaged: '교전 중 탑승 막기',
    boardLink: '판 전체 연결',
    noMythosDraw: '신화 단계 조우 카드 없음',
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
    placeTag: '장소 표시',
    underDraw: '장소 밑의 조우 카드 뽑기',
    guard: '다른 조사자 피해 대신 받기',
    doomCarry: '넘길 때 파멸 이어 가기',
    flipBranch: '뒷면 — 기록지를 보고 답하기',
    air: '숨이 막힘(완전 범람)',
    objective: '주요목적의 목표',
    uses: '사용 횟수',
    elderSign: '고대 표식 보정',
    handSize: '손 크기',
    slot: '슬롯 칸',
    seal: '토큰 봉인',
    sealFromDrawn: '봉인 출처',
    sealUse: '봉인 풀어 쓰기',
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
    factionHunts: '세력 적이 사냥꾼으로',
    locusStat: '거점 밖 능력치',
    standingCut: '늘 비용 깎기',
    playForOther: '남의 영역에 내기',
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
     (공식 조사자를 영어 원문에서 읽는 tools/build_auto.py investigator_lines 와 같은 꼴). 추천은 넣기 전에 사람이 본다 — 못 읽은 능력은 추천하지 않는다. */
  const SUGGEST_DOES = [
    [/단서를 (\d)개 발견합니다/, (found) => [['단서 발견 ' + found[1]], '단서 ' + found[1]]],
    [
      /카드를 (\d)장 뽑고,? 자원을 (\d)개 획득합니다/,
      (found) => [['카드 뽑기 ' + found[1], '자원 +' + found[2]], '카드 ' + found[1] + '장 · 자원 ' + found[2]],
    ],
    [/자원을 (\d)개 획득합니다/, (found) => [['자원 +' + found[1]], '자원 ' + found[1]]],
    [/카드를 (\d)장 뽑습니다/, (found) => [['카드 뽑기 ' + found[1]], '카드 ' + found[1] + '장']],
    [/적 하나에게 피해를 1 줍니다/, () => [['적 피해 1'], '적 피해 1']],
    [/\[(bless|curse)\] 토큰을 1개 추가합니다/, (found) => [['주머니 +' + found[1]], '주머니 +' + found[1]]],
    [/추가로 행동(?:을)? (?:하나를 |1번 )?더 해도 됩니다/, () => [['행동 +1'], '추가 행동']],
  ];
  const SUGGEST_WHEN = [
    [/적을? 하나(?:를)? 쓰러뜨린 후/, '적 쓰러뜨림'],
    [/^(?!.*차이).*조사(?:하는 데|에) 성공한 후/, '조사 성공'],
    [/^(?!.*차이).*회피(?:하는 데|에) 성공한 후/, '회피 성공'],
    [/능력 테스트에 실패한 후/, '판정 실패'],
  ];
  const SUGGEST_LIMITS = [
    [/(라운드|차례) ?당 1번/, ' (라운드 1회)'],
    [/단계 ?당 1번/, ' · 단계 1회'],
    [/(테스트|판정) ?당 1번/, ' · 판정 1회'],
    [/게임 ?당 1번/, ' · 게임 1회'],
  ];
  const SUGGEST_ABILITY = /^\[(reaction|fast|free)\]\s*(.*?)[:：]\s*(.+)$/;
  const SUGGEST_EXTRA_ACTION = /추가로 행동 하나를 더 해도 됩니다\.? ?단, 이 추가 행동은/;

  function firstMatch(table, text) {
    for (const [pattern, build] of table) {
      const found = text.match(pattern);
      if (found) {
        return typeof build === 'function' ? build(found) : build;
      }
    }
    return null;
  }

  /* 능력 한 줄 → 추천 줄(못 읽으면 ''). */
  function suggestAbility(line) {
    if (SUGGEST_EXTRA_ACTION.test(line)) {
      return '단추 추가 행동 — 카드 글의 그 일에만 (라운드 1회): 행동 +1';
    }
    const found = line.match(SUGGEST_ABILITY);
    const made = found && firstMatch(SUGGEST_DOES, found[3]);
    if (!made) {
      return '';
    }
    const [kind, trigger] = [found[1], found[2]];
    const limit = firstMatch(SUGGEST_LIMITS, found[3]) || '';
    const cost = trigger.match(/자원을 (\d)개 소비합니다/);
    if (kind !== 'reaction' && trigger && !cost && !/^당신의 차례 (?:도중|동안)$/.test(trigger.trim())) {
      return '';
    }
    if (kind === 'reaction' && /소비|버립|소진|제거합니다/.test(trigger)) {
      return '';
    }
    const when = kind === 'reaction' ? firstMatch(SUGGEST_WHEN, trigger) : '';
    const steps = (when ? ['때 ' + when] : []).concat(cost ? ['필요 자원 ' + cost[1], '자원 -' + cost[1]] : [], made[0]);
    const label = (kind === 'reaction' ? '반응 — ' : '') + made[1] + (cost ? ' (자원 ' + cost[1] + ')' : '');
    const once = limit === ' (라운드 1회)';
    return '단추 ' + label + (once ? '' : limit) + (once ? limit : '') + ': ' + steps.join('; ');
  }

  /* 고대 표식 칸(「+1. …」 · 「+0. 성공하면 …」 · 「… 마다 +1」) → 「고대 표식: +1」(세어야 하면 X). */
  function suggestElder(elder) {
    const text = String(elder || '').trim();
    const fixed = text.match(/^([+-]?\d+)(?:\.|$)/);
    if (fixed) {
      return '고대 표식: ' + (Number(fixed[1]) > 0 ? '+' : '') + Number(fixed[1]);
    }
    return /마다 \+\d/.test(text) ? '고대 표식: X' : '';
  }

  /* 조사자 문서(능력 글 · 고대 표식 칸)에서 추천 줄들 — 이미 적힌 줄은 뺀다. */
  function suggestInvestigator(ability, elder, have = []) {
    const lines = String(ability || '')
      .split('\n')
      .map((line) => suggestAbility(line.trim()))
      .concat(suggestElder(elder))
      .filter(Boolean);
    return [...new Set(lines)].filter((line) => !have.includes(line));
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

  /* 줄 하나가 카드 구문으로 읽히는지: { ok, note(무엇으로 읽혔는지 · 왜 안 되는지) }. forScenario = 시나리오 참조 카드(시나리오 구문도 읽는다). */
  function check(line, forScenario) {
    if (line.includes(PLACEHOLDER)) {
      return { ok: false, note: PLACEHOLDER + ' 자리에 카드를 넣어 주세요(아래 카드 딱지를 눌러요).' };
    }
    const parsed = parse(line);
    if (parsed.kind === 'unknown') {
      return { ok: false, note: '모르는 구문이에요.' };
    }
    if (forScenario) {
      return { ok: true, note: KIND_WORDS[parsed.kind] || '시나리오 구문' };
    }
    if (!CARD_KINDS.includes(parsed.kind)) {
      return { ok: false, note: '시나리오 구문이라 카드에서는 읽지 않아요.' };
    }
    if (parsed.kind === 'flipBranch') {
      const wrong = parsed.options.flatMap((option) => (option.does ? sceneSteps(option.does) : [])).filter((step) => step.kind !== 'step');
      return wrong.length
        ? { ok: false, note: '모르는 일: ' + wrong.map((step) => step.line).join(' / ') }
        : { ok: true, note: KIND_WORDS.flipBranch };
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
  function linesOf(bucket, code) {
    const custom = (MKH.data.card(code) || {}).auto || [];
    return (db[bucket][code] || []).concat(custom);
  }

  function effects(bucket, code, kind) {
    return linesOf(bucket, code)
      .map(parse)
      .filter((effect) => effect.kind === kind);
  }

  /* 자산이 들어올 때 얹는 토큰 수(사용 횟수). investigators = 조사자 수. */
  function startingUses(code, investigators) {
    return effects('cards', code, 'uses').reduce((sum, use) => sum + (use.count || use.perInvestigator * investigators), 0);
  }

  /* 이 카드에 얹는 토큰의 종류 이름(구문 「사용: 탄약 4」의 「탄약」). 구문이 없으면 빈 글. TTS 자료에 영어로 적힌 종류는 표 USE_WORDS 로 옮긴다. */
  const USE_WORDS = { Universal: '토큰', Horror: '공포', Damage: '피해', Doom: '파멸', Key: '열쇠' };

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

  /* 혼돈 토큰을 봉인하는 카드: { tokens(봉인할 수 있는 것, null 이면 아무거나), except(안 되는 것), max(0 이면 제한 없음) }. 아니면 null. */
  function seal(code) {
    return effects('cards', code, 'seal')[0] || null;
  }

  /* 그 카드의 단추들: [{ label, effects }] */
  function buttons(code) {
    return effects('cards', code, 'button');
  }

  /* 장소에 들어온 조사자에게 거는 일들(구문 「들어오면: …」). 없으면 빈 배열. */
  function onEnter(code) {
    return effects('cards', code, 'onEnter').flatMap((line) => line.effects);
  }

  /* 장소를 공개할 때 하는 세팅 일들(구문 「공개하면: …」). */
  function onReveal(code) {
    return effects('cards', code, 'onReveal').flatMap((line) => sceneSteps(line.does));
  }

  /* 주요사건 · 목적을 넘길 때 그 카드 뒷면이 하는 세팅 일들(구문 「넘기면: …」). */
  /* 넘기면 갈림: [{ question, options: [{ label, does }] }] */
  function flipBranches(code) {
    return effects('cards', code, 'flipBranch').map((line) => ({ question: line.question, options: line.options }));
  }

  function storySteps(code) {
    return effects('cards', code, 'story').flatMap((line) => line.steps);
  }

  function commitRules(code) {
    return effects('cards', code, 'commitRule').flatMap((line) => line.parts);
  }

  /* 12-19: 올릴 때 더 치르는 비용({ from: 자원|충전, max }) · 쓴 만큼 붙는 아이콘 — 없으면 null / 빈 목록. */
  function commitSpend(code) {
    return effects('cards', code, 'commitSpend')[0] || null;
  }

  function spentIcons(code) {
    return effects('cards', code, 'spentIcons').flatMap((line) => line.icons);
  }

  /* 12-19 외부 신들의 전쟁 · 프로페시아 프로파나 · 비용 깎기 · 정신분석의 줄 읽기. */
  function faction(code) {
    const [line] = effects('cards', code, 'faction');
    return line ? line.name : '';
  }

  function doomFixed(code) {
    const [line] = effects('cards', code, 'doomFixed');
    return line ? line.count : 0;
  }

  function factionHunts(code) {
    return effects('cards', code, 'factionHunts').map((line) => line.name);
  }

  function locusStats(code) {
    return effects('cards', code, 'locusStat');
  }

  function standingCuts(code) {
    return effects('cards', code, 'standingCut');
  }

  function playsForOther(code) {
    return effects('cards', code, 'playForOther');
  }

  function doomEcho(code) {
    return effects('cards', code, 'doomEcho').length > 0;
  }

  function searchRule(code, kind) {
    return effects('cards', code, kind)[0] || null;
  }

  function spawnKeys(code) {
    return effects('cards', code, 'spawnKey').reduce((sum, line) => sum + line.count, 0);
  }

  function iconRules(code) {
    return effects('cards', code, 'iconRule').filter((line) => line.cond);
  }

  function enemyFlipLines(code) {
    return effects('cards', code, 'onFlipEnemy');
  }

  function assistIcons(code) {
    return effects('cards', code, 'assistIcons').flatMap((line) => line.icons);
  }

  function noDamage(code) {
    return effects('cards', code, 'noDamage').length > 0;
  }

  function shieldEnemies(code) {
    return effects('cards', code, 'shieldEnemies').map((line) => line.who);
  }

  function defeatNotes(code) {
    return effects('cards', code, 'defeatNote').map((line) => line.text);
  }

  function alarmOn(code) {
    return effects('cards', code, 'alarmOn').length > 0;
  }

  function alarmOnDefeat(code) {
    return effects('cards', code, 'alarmOnDefeat');
  }

  function flipOnDefeat(code) {
    return effects('cards', code, 'flipOnDefeat').length > 0;
  }

  function vehicleToll(code) {
    return effects('cards', code, 'vehicleToll')[0] || null;
  }

  function vehicleLaunch(code) {
    return effects('cards', code, 'vehicleLaunch')[0] || null;
  }

  function mineCart(code) {
    return effects('cards', code, 'mineCart').length > 0;
  }

  function oceanToll(code) {
    const line = effects('cards', code, 'oceanToll')[0];
    return line ? line.actions : 0;
  }

  function noBoardEngaged(code) {
    return effects('cards', code, 'noBoardEngaged').length > 0;
  }

  function boardLink(code) {
    const line = effects('cards', code, 'boardLink')[0];
    return line ? line.how : '';
  }

  function noMythosDraw(code) {
    return effects('cards', code, 'noMythosDraw').length > 0;
  }

  function enterBoard(code) {
    return effects('cards', code, 'enterBoard').length > 0;
  }

  function floodCap(code) {
    const line = effects('cards', code, 'floodCap')[0];
    return line ? line.max : null;
  }

  function linkRules(code) {
    return effects('cards', code, 'linkRule');
  }

  /* 글로 적힌 연결(「연결: 좌우 · 위아래 · 왼쪽 · 오른쪽 · 같은 이름 · 특성 X」) — 두 장소 { code, row, col } 중 한쪽에 있으면 이어진 것으로.
     탁자(room/state.js neighbors)와 판의 길 선(js/locmap.js)이 같이 쓴다. */
  const TEXT_LINKS = {
    위아래: (place, other) => place.col === other.col && Math.abs(place.row - other.row) === 1,
    왼쪽: (place, other) => place.row === other.row && other.col === place.col - 1,
    오른쪽: (place, other) => place.row === other.row && other.col === place.col + 1,
    /* 고속 추격전의 길 n: 바로 뒤 · 앞 열의 장소와 이어지고 같은 열끼리는 안 이어진다(규칙서 「Road X」). */
    '앞뒤 열': (place, other) => Math.abs(place.col - other.col) === 1,
    '같은 이름': (place, other) => (MKH.data.card(place.code) || {}).name === (MKH.data.card(other.code) || {}).name,
    특성: (place, other, rule) =>
      String((MKH.data.card(other.code) || {}).traits_en || '')
        .split(/\.\s*/)
        .includes(rule.trait),
  };

  function oneWayLinked(place, other) {
    const side = sideLinks(place.code) && place.row === other.row && Math.abs(place.col - other.col) === 1;
    return side || linkRules(place.code).some((rule) => TEXT_LINKS[rule.how](place, other, rule));
  }

  function textLinked(place, other) {
    return oneWayLinked(place, other) || oneWayLinked(other, place);
  }

  function openingPlay(code) {
    return effects('cards', code, 'openingPlay').length > 0;
  }

  /* 탑승물: { limit, move: { trait, driver, drawFirst, oncePerRound } | null, flip, locked, dry } 또는 null */
  function vehicle(code) {
    const base = effects('cards', code, 'vehicle')[0];
    if (!base) {
      return null;
    }
    return {
      limit: base.limit,
      move: effects('cards', code, 'vehicleMove')[0] || null,
      flip: effects('cards', code, 'vehicleFlip').length > 0,
      locked: effects('cards', code, 'vehicleLocked').length > 0,
      dry: effects('cards', code, 'vehicleDry').length > 0,
    };
  }

  function veiled(code) {
    return effects('cards', code, 'veiled').length > 0;
  }

  function sideLinks(code) {
    return effects('cards', code, 'sideLinks').length > 0;
  }

  function placeTags(code) {
    return effects('cards', code, 'placeTag').map((line) => line.text);
  }

  function underDraw(code) {
    return effects('cards', code, 'underDraw').length > 0;
  }

  function guard(code) {
    return effects('cards', code, 'guard')[0] || null;
  }

  function doomCarry(code) {
    return effects('cards', code, 'doomCarry').length > 0;
  }

  /* 숨막힘: 지금 주요사건 · 목적의 것 — { damage, lowerOk, vehicle } 또는 null */
  function airRule(code) {
    return effects('cards', code, 'air')[0] || null;
  }

  function onFlip(code) {
    return effects('cards', code, 'onFlip').flatMap((line) => sceneSteps(line.does));
  }

  /* 이 카드가 늘 붙여 주는 수치(구문 「능력치: …」). testKind 가 그 줄의 「… 중」과 같을 때만 「중」 줄도 센다. */
  function statBonus(code, stat, testKind = '') {
    return effects('cards', code, 'stat')
      .filter((line) => line.stat === stat && (!line.during || line.during === testKind))
      .reduce((sum, line) => sum + line.by, 0);
  }

  /* 시작 카드 전에 붙일 것(구문 「시작 붙이기: …」) — 없으면 null. */
  function startAttach(code) {
    const line = effects('cards', code, 'startAttach')[0];
    return (line && line.spec) || null;
  }

  /* 시작 때 만들 따로 덱(구문 「시작 따로 덱: …」) — [{ name, spec, plus }]. */
  function sideDecks(code) {
    return effects('cards', code, 'sideDeck');
  }

  /* 붙은 카드를 손처럼 낼 수 있나(구문 「붙은 카드 내기」) — { exhaust } 또는 null. */
  function attachedPlay(code) {
    return effects('cards', code, 'attachedPlay')[0] || null;
  }

  /* 고른 능력에 붙는 수치 줄들(구문 「능력치 고른 것 …」). */
  function choiceStats(code) {
    return effects('cards', code, 'choiceStat');
  }

  /* 차례마다 더 얻는 행동 수(구문 「행동: +1」). */
  function extraActions(code) {
    return effects('cards', code, 'extraActions').reduce((sum, line) => sum + line.by, 0);
  }

  /* 플레이 · 위협 영역에 있는 동안 손 크기 한도에 더하는 수(구문 「손 크기: +2」). */
  function handSize(code) {
    return effects('cards', code, 'handSize').reduce((sum, line) => sum + line.by, 0);
  }

  /* 장소에 부착된 동안 그 장소에 더하는 장막값(구문 「부착된 장소 장막값: +N」). */
  /* 「전투 +1; 회피 +1; 체력 +1」 → { fight, evade, health }. 못 읽는 조각이 있으면 빈 것(줄 전체를 모르는 구문으로). */
  const ENEMY_MOD_KEYS = { 전투: 'fight', 회피: 'evade', 체력: 'health', 피해: 'damage', 공포: 'horror' };

  function enemyModParts(text) {
    const parts = { fight: 0, evade: 0, health: 0, damage: 0, horror: 0 };
    const read = text.split('; ').every((part) => {
      const found = /^(전투|회피|체력|피해|공포) ([+-]\d+)$/.exec(part);
      if (found) {
        parts[ENEMY_MOD_KEYS[found[1]]] += Number(found[2]);
      }
      return Boolean(found);
    });
    return read ? parts : { fight: 0, evade: 0, health: 0, damage: 0, horror: 0, bad: true };
  }

  function prey(code) {
    return effects('cards', code, 'prey')[0] || null;
  }

  function placeTests(code) {
    return effects('cards', code, 'placeTest');
  }

  function enemyMods(code) {
    return effects('cards', code, 'enemyMod').filter((line) => !line.bad);
  }

  function attachShroud(code) {
    return effects('cards', code, 'attachShroud').reduce((sum, line) => sum + line.by, 0);
  }

  /* 그 때(차례 끝 · 라운드 끝 · 조사 성공 뒤)에 하는 강제 효과(구문 「강제 <때>: …」): 줄마다 일 목록. */
  /* 주요목적 카드의 목표(구문 「목표: …」) — 없으면 null. */
  function objective(code) {
    return effects('cards', code, 'objective')[0] || null;
  }

  function payBlock(code) {
    return effects('cards', code, 'payBlock')[0] || null;
  }

  function forced(code, when) {
    return effects('cards', code, 'forced')
      .filter((line) => line.when === when)
      .map((line) => line.effects);
  }

  /* 카드의 조사 · 전투 · 회피 능력들: [{ label, kind, skill, mod, extra, onSymbol, effects }] */
  function acts(code) {
    return effects('cards', code, 'act').map((line) => line.act);
  }

  /* 고르는 폭로의 선택지들(구문 「폭로 고르기: …」). 없으면 빈 배열. */
  function revealChoices(code) {
    const [line] = effects('cards', code, 'revealChoice');
    return line ? line.options : [];
  }

  /* 뒷면이 조사자에게 맡기라는 따로 둔 카드들(구문 「넘기면 맡기기: …」). */
  function flipGives(code) {
    return effects('cards', code, 'flipGive').flatMap((line) => line.codes);
  }

  /* 폭로가 연 판정에 실패했을 때 고르는 것(구문 「폭로: …; 실패하면 고르기: …」) — { each, options }. 없으면 null. */
  function failChoice(code) {
    return reveal(code).find((effect) => effect.op === 'failChoose') || null;
  }

  /* 주요사건 · 주요목적 뒷면의 선택지들(구문 「넘기면 고르기: …」). 없으면 빈 배열. */
  function flipChoices(code) {
    const [line] = effects('cards', code, 'flipChoice');
    return line ? line.options : [];
  }

  /* 재앙을 뽑자마자 하는 일들(구문 「폭로: …」). 없으면 빈 배열. */
  function reveal(code) {
    return effects('cards', code, 'reveal').flatMap((line) => line.effects);
  }

  function hasKeyword(code, word) {
    return effects('cards', code, 'keyword').some((line) => line.word === word);
  }

  /* 적이 출현하는 장소의 이름(구문 「출현: …」 — 공식 카드는 영어 이름). 없으면 빈 글. */
  function spawnPlace(code) {
    const [line] = effects('cards', code, 'spawn');
    return line ? line.place : '';
  }

  /* 출현 장소의 특성(구문 「출현 특성: …」, 영어 특성 이름). 없으면 ''. */
  /* 고르는 출현(구문 「출현 고르기: …」) — { pick, trait } 또는 null. */
  function spawnPick(code) {
    return effects('cards', code, 'spawnPick')[0] || null;
  }

  /* 나타날 때 이 적에 놓는 파멸(구문 「출현 파멸: n」). 없으면 0. */
  function spawnDoom(code) {
    return effects('cards', code, 'spawnDoom').reduce((sum, line) => sum + line.count, 0);
  }

  /* 조사자마다 더하는 체력 · 파멸 한도(구문 「체력 조사자마다: +N」 · 「파멸 한도 조사자마다: +N」)에 조사자 수를 곱한 값. */
  /* 변이 줄(「변이 더」 · 「체력 변이마다」 · 「피해 변이마다」)의 합. 없으면 0. */
  function perMutation(code, kind) {
    return effects('cards', code, kind).reduce((sum, line) => sum + line.by, 0);
  }

  /* 판에 있는 동안 「결정」을 둘 고르게 하는 세력들(구문 「결정 둘: 파랑」). */
  function decideTwice(code) {
    return effects('cards', code, 'decideTwice').map((line) => line.name);
  }

  function strikeOne(code) {
    return effects('cards', code, 'strikeOne').length > 0;
  }

  function mutationExtra(code) {
    return perMutation(code, 'mutationExtra');
  }

  function perInvestigator(code, kind, players) {
    return effects('cards', code, kind).reduce((sum, line) => sum + line.count, 0) * players;
  }

  /* 무리 · 은폐의 수(조사자마다면 곱해서). 없으면 0. */
  function mobCount(code, kind, players) {
    const [line] = effects('cards', code, kind);
    return line ? line.count * (line.perInvestigator ? players : 1) : 0;
  }

  /* 순찰 갈 곳 { goal, named } 또는 null. */
  function patrol(code) {
    return effects('cards', code, 'patrol')[0] || null;
  }

  /* 파멸을 더 얹을지 고르는 적인가(「출현 파멸: 1 또는 2」). */
  function spawnDoomMore(code) {
    return effects('cards', code, 'spawnDoom').some((line) => line.more);
  }

  /* 나타날 때 이 적에 얹는 단서(구문 「출현 단서: n( 인원)」). */
  function spawnClues(code, players) {
    return effects('cards', code, 'spawnClues').reduce((sum, line) => sum + line.count * (line.perInvestigator ? players : 1), 0);
  }

  function spawnTrait(code) {
    const [line] = effects('cards', code, 'spawnTrait');
    return line ? line.trait : '';
  }

  /* 판정에 올린 카드가 하는 일들: [{ extra: { fight, investigate }, success: [일] }] */
  function commits(code) {
    return effects('cards', code, 'commit').map((line) => line.commit);
  }

  /* 손에서 냈을 때 하는 일들(구문 「내면: …」). */
  function onPlay(code) {
    return effects('cards', code, 'onPlay').flatMap((line) => line.effects);
  }

  /* 뽑은 혼돈 토큰을 무르고 다시 뽑게 하는 카드: { tokens(null 이면 아무거나), except }. 아니면 null. */
  function redraw(code) {
    return effects('cards', code, 'redraw')[0] || null;
  }

  /* 봉인한 토큰을 풀어 판정에 쓰는 카드: 풀 때 같이 하는 일들. 아니면 null. */
  /* 덱에 있으면 시작 자원이 바뀌는 만큼(부채 −2 · 하루 벌어 하루 살기 +2). 없으면 0. */
  function startResources(code) {
    return effects('cards', code, 'startResources').reduce((sum, effect) => sum + effect.amount, 0);
  }

  /* 다른 카드에 붙는 카드면 붙는 대상('자산' · '적'), 아니면 빈 글. */
  function attachTarget(code) {
    const [effect] = effects('cards', code, 'attachTo');
    return effect ? effect.target : '';
  }

  function sealUse(code) {
    return effects('cards', code, 'sealUse')[0] || null;
  }

  /* 봉인할 토큰을 주머니가 아니라 방금 뽑은 토큰에서 가져오는 카드인가(「오큘라 옵스큐라」). */
  function sealsDrawn(code) {
    return effects('cards', code, 'sealFromDrawn').length > 0;
  }

  function has(code, kind) {
    return effects('cards', code, kind).length > 0;
  }

  /* 조사자의 고대 표식 보정: 숫자, 글에서 세어야 하면 null, 자료가 없으면 undefined. */
  function elderSign(code) {
    const [effect] = effects('cards', code, 'elderSign');
    return effect ? effect.modifier : undefined;
  }

  function bag(referenceCode, difficulty) {
    const found = effects('scen', referenceCode, 'bag').find((effect) => effect.difficulty === DIFFICULTY_WORDS[difficulty]);
    return found ? found.tokens.slice() : null;
  }

  /* 시나리오 기호 토큰의 보정: 숫자, 세어야 하면 null, 자료가 없으면 undefined. side = 'front'(쉬움 · 보통) | 'back'(어려움 · 전문가) */
  function tokenModifier(referenceCode, side, token) {
    const found = effects('scen', referenceCode, 'token').find((effect) => effect.side === SIDE_WORDS[side] && effect.token === token);
    return found ? found.modifier : undefined;
  }

  /* 「토큰 마다 …」 — 그 토큰의 값을 셈으로 정하는 줄(없으면 null). */
  function tokenEach(referenceCode, side, token) {
    return effects('scen', referenceCode, 'tokenEach').find((effect) => effect.side === SIDE_WORDS[side] && effect.token === token) || null;
  }

  /* 그 기호 토큰을 뽑고 실패했을 때 받는 것들(구문 「토큰 실패 …」): [{ take, count } | { dropClues }] */
  /* 「토큰 실패|공개 …: 일 …」 — when = '실패' | '공개'. */
  function tokenDos(referenceCode, side, token, when) {
    return effects('scen', referenceCode, 'tokenDo').filter(
      (effect) => effect.side === SIDE_WORDS[side] && effect.token === token && effect.when === when,
    );
  }

  function tokenFails(referenceCode, side, token) {
    return effects('scen', referenceCode, 'tokenFail').filter((effect) => effect.side === SIDE_WORDS[side] && effect.token === token);
  }

  /* 12-16 23:34 팀원 제보(공개 전 장소의 구문이 스포일러): 주요사건 · 주요목적의 뒷면 일(넘기면 … · 찾기 뒷면) — 앞면만 보이는 자리에서는 뺀다. */
  function backLine(line) {
    return /^(넘기면|찾기 뒷면)/.test(line);
  }

  /* 카드 글의 「조우 덱 · 버린 더미에서 찾기」 값들(구문 「찾기: …」 · 뒷면 글이면 「찾기 뒷면: …」 — back 이면 뒷면 것만, 아니면 앞면 것만). */
  function finds(code, back = false) {
    return effects('cards', code, 'find')
      .filter((effect) => effect.back === back)
      .map((effect) => effect.find);
  }

  /* 찾을 것의 글: 아무 적 · [특성] 적 · 「이름」(영어 이름이면 codes 가운데 같은 영어 이름 카드의 한국어 이름으로). */
  function findLabel(find, codes = []) {
    if (find === '적') {
      return '아무 적';
    }
    if (!find.startsWith('「')) {
      return (
        find
          .split('|')
          .map((trait) => '[' + MKH.data.traitName(trait) + ']')
          .join(' · ') + ' 적'
      );
    }
    const english = find.slice(1, -1).toLowerCase();
    const same = codes.map((code) => MKH.data.card(code)).find((card) => card && String(card.name_en || '').toLowerCase() === english);
    return '「' + (same ? same.name : find.slice(1, -1)) + '」';
  }

  /* 시나리오의 세팅 동작들(「세팅: …」 · 「시작 적: …」 · 「알림: …」)을 적힌 차례대로. */
  /* 펴기 전에 묻는 것(기록지를 봐야 하는 갈림): [{ key, text, answers }] */
  /* 「토큰 X <토큰>: 경보 절반」 — 그 토큰의 X 가 판정하는 조사자 경보의 절반(올림)인 토큰들. */
  function alarmTokens(referenceCode) {
    return effects('scen', referenceCode, 'tokenAlarm').map((line) => line.token);
  }

  function questions(referenceCode) {
    return effects('scen', referenceCode, 'ask');
  }

  /* 12-14: 「기록 <키>=<답>: <기록지 글>」 — 끝낸 시나리오의 기록지 줄로 펴기 전 질문의 답을 먼저 골라 두는 데 쓴다(room/dialogs.js recordedAnswer). */
  function records(referenceCode) {
    return effects('scen', referenceCode, 'record');
  }

  /* answers = { 질문: 고른 답 } — 안 고른 질문은 첫 답으로 친다. 조건이 붙은 줄은 답이 맞을 때만 남긴다. */
  function answered(referenceCode, answers) {
    const chosen = (key) => answers[key] || (questions(referenceCode).find((ask) => ask.key === key) || { answers: [] }).answers[0];
    return (effect) => (effect.guards || []).every((guard) => guard.answer.split('|').includes(chosen(guard.key)));
  }

  function setupSteps(referenceCode, answers = {}) {
    return effects('scen', referenceCode, 'step').filter(answered(referenceCode, answers));
  }

  /* 12-09 망령 「시나리오 진행 중 단추」: 준비가 아니라 진행 중에 누르는 시나리오의 단추. 「진행 단추 <이름>: <일>; <일>」 — <일>은 세팅 줄에서
     앞의 「세팅: 」을 뗀 것(「알림: …」 · 「시작 적: …」은 그대로). 이름 뒤에 「 (한 번)」을 붙이면 한 번 누르면 꺼진다.
     주요목적이 넘어갈 때 놓는 장소 · 범람 단계 · 지역 이동처럼 TTS 도우미가 진행 중에 해 주던 일을 이 단추로 적는다. */
  const WHOLE_STEP_HEADS = ['알림: ', '시작 적: '];

  /* 일 앞의 조건 「[…] 」 표(실행은 room/state.js stepApplies 의 STEP_GUARDS). 줄마다 조건은 하나.
     12-13 망령 「남은 일 해」(엑셀시어 주요목적 84004 뒷면 「단서 자산이 플레이 중이면 …」): 「[플레이 중 <카드>|<카드>] 」 — 조사자 누구든 그 카드를 플레이 영역에 두고 있을 때만.
     12-17 05:16 지하 세계의 포식자 주요사건 3 「주요목적 1이면 … / 2나 3이면 …」: 「[주요목적 1|2] 」 — 지금 주요목적이 그 장일 때만(1부터). */
  const STEP_GUARDS = [
    [/^\[플레이 중 (\S+)\] (.+)$/, (found) => ({ inPlay: found[1].split('|') })],
    [/^\[주요목적 ([\d|]+)\] (.+)$/, (found) => ({ actAt: found[1].split('|').map(Number) })],
    /* 12-19 외부 신들의 전쟁 「이 장이 그 단계(1b · 2b)로 처음 넘어간 주요사건이면」 · 「따로 둔 ○○이 있으면」. */
    [/^\[처음 넘김\] (.+)$/, () => ({ firstFlip: true })],
    [/^\[따로 둠 (\S+)\] (.+)$/, (found) => ({ asideHas: found[1].split('|') })],
  ];

  function sceneStep(text) {
    const guard = STEP_GUARDS.map(([pattern, read]) => [text.match(pattern), read]).find(([found]) => found);
    const body = guard ? guard[0][guard[0].length - 1] : text;
    const step = parsePlain(WHOLE_STEP_HEADS.some((head) => body.startsWith(head)) ? body : '세팅: ' + body);
    return guard ? Object.assign(step, { line: text }, guard[1](guard[0])) : step;
  }

  /* 단추가 하는 일의 글 → 세팅 동작들(모르는 꼴은 kind 가 'unknown'). */
  function sceneSteps(does) {
    return does.split('; ').map(sceneStep);
  }

  /* 그 시나리오의 진행 단추들: [{ label, once, does }] — 조건이 붙은 줄은 답이 맞을 때만. 탁자에 그대로 적어 둔다. */
  function sceneButtons(referenceCode, answers = {}) {
    return effects('scen', referenceCode, 'sceneButton')
      .filter(answered(referenceCode, answers))
      .map((button) => ({ label: button.label, once: button.once, does: button.does }));
  }

  /* 수를 적는 꼴: 숫자, 「인원」, 「인원+1」, 「인원-1」. */
  /* 「인원」 · 「인원-1」 · 「3인이상」(조사자가 3명 이상이면 1 — 「3~4명이면 하나 더」). */
  function count(text, investigators) {
    const found = String(text).match(/^인원([+-]\d+)?$/);
    const atLeast = String(text).match(/^(\d+)인이상$/);
    if (atLeast) {
      return investigators >= Number(atLeast[1]) ? 1 : 0;
    }
    return found ? investigators + Number(found[1] || 0) : Number(text) || 0;
  }

  return {
    commitSpend,
    faction,
    doomFixed,
    factionHunts,
    locusStats,
    standingCuts,
    playsForOther,
    searchRule,
    doomEcho,
    spentIcons,
    spawnKeys,
    startResources,
    attachTarget,
    load,
    parse,
    check,
    cardGuide,
    suggestInvestigator,
    sceneGuide,
    PLACEHOLDER,
    linesOf,
    startingUses,
    usesLabel,
    slotBonus,
    seal,
    sealsDrawn,
    sealUse,
    buttons,
    onEnter,
    onReveal,
    onFlip,
    flipBranches,
    airRule,
    doomCarry,
    guard,
    underDraw,
    veiled,
    vehicle,
    enterBoard,
    boardLink,
    vehicleToll,
    flipOnDefeat,
    noDamage,
    assistIcons,
    enemyFlipLines,
    iconRules,
    commitRules,
    storySteps,
    alarmTokens,
    shieldEnemies,
    defeatNotes,
    alarmOn,
    alarmOnDefeat,
    vehicleLaunch,
    mineCart,
    oceanToll,
    noBoardEngaged,
    noMythosDraw,
    floodCap,
    linkRules,
    textLinked,
    openingPlay,
    sideLinks,
    placeTags,
    statBonus,
    enemyMods,
    placeTests,
    prey,
    choiceStats,
    startAttach,
    attachedPlay,
    sideDecks,
    extraActions,
    attachShroud,
    handSize,
    forced,
    acts,
    reveal,
    revealChoices,
    flipChoices,
    flipGives,
    failChoice,
    tokenFails,
    tokenDos,
    perMutation,
    decideTwice,
    strikeOne,
    mutationExtra,
    finds,
    findLabel,
    spawnPick,
    spawnDoom,
    spawnDoomMore,
    spawnClues,
    perInvestigator,
    mobCount,
    patrol,
    objective,
    payBlock,
    backLine,
    hasKeyword,
    spawnPlace,
    spawnTrait,
    commits,
    onPlay,
    redraw,
    has,
    elderSign,
    bag,
    tokenModifier,
    tokenEach,
    questions,
    records,
    setupSteps,
    sceneSteps,
    sceneButtons,
    count,
    assets: () => db.assets,
  };
})();
