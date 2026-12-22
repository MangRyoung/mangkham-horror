  /* ── 조각 01_effects_world_places.js — 일의 표에 더하는 줄: 장소가 묻고 하는 일(드나드는 값 · 기억하기 · 장소 위 표시) ── */
  /* 12-22 10:50 망령 「차례대로 전부」(장소 묶음): 판단 · 실행은 room/state 079989_places. 드나드는 규칙 줄(「들어가는 값: …」 · 「못 들어감: …」)은 구문 표(03)에. */
  WORLD_EVENTS.push('적 사라짐', '장소 사라짐', '장소 감염', '장소 붙음', '단서 발견', '범람 빠짐', '민간인 구함', '조우 덱 버림', '탑승물 들어옴');

  EFFECTS.push(
    [/^이동 마저$/, 'moveFinish', () => ({}), ['미뤄 둔 이동을 마저 하기(「강제 떠나려 할 때」 뒤)', '이동 마저']],
    [/^이동 그만$/, 'moveStop', () => ({}), ['미뤄 둔 이동을 그만두기', '이동 그만']],
    [/^기억 지우기 (.+)$/, 'forget', (found) => ({ text: found[1] }), ['기억해 둔 것을 지우기', '기억 지우기 층쇠 잠김']],
    [/^기억 ([^|]+)$/, 'remember', (found) => ({ text: found[1] }), ['이 시나리오 동안 기억해 두기(수치 칸 옆에 보임)', '기억 부엌에 불을 질렀다']],
    [
      /^이 장소 표시 ([+-]\d+)(인원)?$/,
      'hereMarks',
      (found) => ({ by: Number(found[1]), per: Boolean(found[2]) }),
      ['이 장소 위의 표시 토큰(자원) ±n', '이 장소 표시 +1'],
    ],
    [
      /^내 장소 장막 \+(\d+) (차례|라운드|계속)$/,
      'shroudDown',
      (found) => ({ by: -Number(found[1]), margin: false, until: found[2] }),
      ['내 장소의 장막값을 그때까지 올리기', '내 장소 장막 +1 라운드'],
    ],
    [/^이 장소 범람 막기$/, 'neverFlood', () => ({}), ['이 장소의 범람을 없애고 이제 범람하지 않게', '이 장소 범람 막기']],
    [
      /^토큰 공개해 (.+?) \/ 아니면: (.+)$/,
      'tokenCases',
      (found) => ({
        cases: found[1].split(' / ').map((one) => {
          const [, tokens, does] = /^(\S+) 이면: (.+)$/.exec(one) || [];
          return { tokens: (tokens || '').split('|'), effects: parseLinked(does || one) };
        }),
        effects: parseLinked(found[2]),
      }),
      ['혼돈 토큰 하나를 공개해 보고 토큰마다 다른 일', '토큰 공개해 elder_sign 이면: 단서 +2 / 짝수 이면: 단서 +1 / 아니면: 무시: 없음'],
    ],
    [
      /^탐사 한 장 (위에 놓기|놓고 이동)$/,
      'exploreTop',
      (found) => ({ go: found[1] === '놓고 이동' }),
      ['탐사 덱 맨 위 한 장을 봐서 맞는 장소면 놓기', '탐사 한 장 위에 놓기'],
    ],
    [
      /^카드 파멸 (\S+) \+(\d+)$/,
      'cardDoomAt',
      (found) => ({ codes: found[1].split('|'), by: Number(found[2]) }),
      ['판에 나와 있는(누구의 영역이든) 그 카드에 파멸', '카드 파멸 11552 +1'],
    ],
    [/^방금 카드 이 장소 밑에$/, 'underHere', () => ({}), ['방금 뽑은 카드를 이 장소 밑에(붙은 카드 줄에 주인과 함께)', '방금 카드 이 장소 밑에']],
    [
      /^이 장소 밑 카드 (손으로|무작위 버리기)$/,
      'underGive',
      (found) => ({ lose: found[1] !== '손으로' }),
      ['이 장소 밑의 카드를 주인 손으로 모두 · 하나 버리기', '이 장소 밑 카드 손으로'],
    ],
    [
      /^쓰러뜨린 적 더미 (\S+)에 섞기$/,
      'fallenToPile',
      (found) => ({ name: found[1] }),
      ['방금 쓰러뜨린 적을 버리는 대신 시나리오 더미에', '쓰러뜨린 적 더미 단서_추적에 섞기'],
    ],
    [
      /^내 열쇠 (\S+)(?: (\d+)개)? (여기 놓기|버리기)$/,
      'keyLay',
      (found) => ({ key: found[1], count: Number(found[2] || 1), gone: found[3] === '버리기' }),
      ['내 열쇠 하나 내려놓기 · 쓰기', '내 열쇠 검정 여기 놓기'],
    ],
    [
      /^필요 내 열쇠 (\S+)(?: (\d+)개)?$/,
      'needMyKey',
      (found) => ({ key: found[1], count: Number(found[2] || 1) }),
      ['그 열쇠를 (n개) 조종할 때만', '필요 내 열쇠 검정'],
    ],
    [
      /^그 장소 은폐 보기(?: (\d+)장)?$/,
      'miniPeek',
      (found) => ({ count: Number(found[1] || 1) }),
      ['고른 장소의 은폐 카드를 드러내지 않고 보기(아직 안 본 것부터)', '골라 장소 은폐 있는: 그 장소 은폐 보기'],
    ],
    [/^그 장소 파멸 ([+-]\d+)$/, 'thatDoom', (found) => ({ by: Number(found[1]) }), ['고른 장소의 파멸을 늘리거나 줄이기', '그 장소 파멸 -1']],
    [/^그 장소 은폐 드러내기$/, 'miniExpose', () => ({}), ['고른 장소의 은폐 카드 하나를 드러내기', '골라 장소 은폐 있는: 그 장소 은폐 드러내기']],
    [
      /^자리 바꾸기( 이 장소와)?( 옆 칸)?(?: 특성 (\S+))?$/,
      'swapPlaces',
      (found) => ({ self: Boolean(found[1]), near: Boolean(found[2]), trait: found[3] || '' }),
      ['장소 둘(이 장소와 하나)을 골라 판에서 자리 바꾸기', '자리 바꾸기 옆 칸 특성 Rail'],
    ],
    [
      /^자리 바꾼다 (\S+) (\S+)$/,
      'swapPair',
      (found) => ({ pair: [found[1], found[2]] }),
      ['(고른 뒤) 두 장소의 자리를 바꾸기', '자리 바꾼다 p1 p2'],
    ],
    [
      /^이 장소 열쇠 가져가기(?: (\S+))?$/,
      'keyLift',
      (found) => ({ key: found[1] || '' }),
      ['이 장소에 놓인 열쇠(모두 · 그 열쇠)를 내가 조종', '이 장소 열쇠 가져가기 보라'],
    ],
    [
      /^이 장소 표시 (\d+|모두) 주요목적으로$/,
      'marksToAct',
      (found) => ({ count: found[1] === '모두' ? Infinity : Number(found[1]) }),
      ['이 장소의 표시 토큰(균열 …)을 지금 주요목적의 자원 칸으로', '이 장소 표시 모두 주요목적으로'],
    ],
    [/^이 장소 조사하기$/, 'investHere', () => ({}), ['내 장소를 조사하는 판정을 열기(행동은 앞에서 냄)', '행동 -1; 이 장소 조사하기; 판정 보정 +3']],
    [/^자리 잃은 모두 여기로$/, 'lostHere', () => ({}), ['방금 판에서 사라진 장소에 있던 조사자 · 적을 이 장소로', '자리 잃은 모두 여기로']],
  );

  MORE_IF_CONDS.push(
    [/^판정 카드 재앙$/, () => ({ kind: 'testTreachery', want: true })],
    [/^탐사 이동$/, () => ({ kind: 'exploreMove', want: true })],
    [/^이 장소 (덮임|공개됨)$/, (found) => ({ kind: 'placeHidden', want: found[1] === '덮임' })],
    [/^간 곳 (왼쪽|오른쪽|위|아래|옆|덮임)$/, (found) => ({ kind: 'goalSide', want: true, side: found[1] })],
    [/^간 곳 (카드|특성) (\S+)$/, (found) => ({ kind: 'goalIs', want: true, by: found[1], words: found[2].split('|') })],
    [/^(왼쪽|오른쪽|위|아래) 장소 단서 (있음|없음)$/, (found) => ({ kind: 'besideClues', want: found[2] === '있음', side: found[1] })],
    [/^여기 열쇠 (\S+)$/, (found) => ({ kind: 'hereKey', want: true, keys: found[1].split('|') })],
    [/^여기 표시 (있음|없음)$/, (found) => ({ kind: 'hereMarked', want: found[1] === '있음' })],
    [/^이번 차례 여기 단서 (\d+) 이상$/, (found) => ({ kind: 'cluesHereTurn', want: true, count: Number(found[1]) })],
    [/^여기 조사자 열쇠 (\S+)$/, (found) => ({ kind: 'hereSeatKeys', want: true, keys: found[1].split(',') })],
    [/^기억함 (.+)$/, (found) => ({ kind: 'remembered', want: true, text: found[1] })],
  );
