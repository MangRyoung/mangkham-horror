  /* ── 조각 01_effects_world.js — 일의 표에 더하는 줄: 조우 카드(재앙 · 적 · 장소 · 주요사건)가 「…한 뒤」에 하는 일 ── */
  /* 12-22 10:50 망령 「차례대로 전부」(시나리오 · 적 쪽 남은 자동화): 때는 「강제 (여기 |어디든 |이 적 |이 장소 )<사건> 뒤: …」(02 구문 표 WORLD_EVENTS),
     때를 알아채는 것은 room/state 07997_events, 일의 실행은 07998_world. */

  /* 「적 모두 …」 · 「가까운 적 …」의 거르는 꼬리말: 특성 · 이 적 빼고 · 정예 빼고 · 준비된 · 소진된 · 교전 안 한 · 카드 번호. */
  const FOE_TAIL =
    '(?: 특성 (\\S+))?(?: 카드 (\\S+))?((?: (?:방금 나를 공격한|지난 차례부터 나를 공격한|남은 체력 1인|전투 가장 높은|회피 차이 이하|이 적 빼고|고른 적 빼고|정예 빼고|정예인|준비된|소진된|교전 안 한|교전한|나와 교전한|나와 교전 안 한|파멸 없는|파멸 있는|피해 있는|이 카드 없는|사냥꾼|그림자 속|적-장소|공개된 곳|유일 빼고|단서 있는|자원 있는|자원 없는|전투 차이 이하|어둠 장소의|이 카드 안 무시하는))*)';
  const FOE_WORDS =
    /방금 나를 공격한|지난 차례부터 나를 공격한|남은 체력 1인|전투 가장 높은|회피 차이 이하|이 적 빼고|고른 적 빼고|정예 빼고|정예인|준비된|소진된|나와 교전 안 한|나와 교전한|교전 안 한|교전한|파멸 없는|파멸 있는|피해 있는|이 카드 없는|사냥꾼|그림자 속|적-장소|공개된 곳|유일 빼고|단서 있는|자원 있는|자원 없는|전투 차이 이하|어둠 장소의|이 카드 안 무시하는/g;

  function foeFilter(found, from) {
    const [trait, codes, words] = found.slice(from, from + 3).map((part) => (part || '').trim());
    return { trait, codes: codes ? codes.split('|') : [], words: words.match(FOE_WORDS) || [] };
  }

  /* 장소를 고르는 꼬리말: 특성 · 특성 아닌 · 카드 번호, 그 뒤 말들은 차례와 상관없이. */
  /* 12-22 「손으로」로 남은 출현 · 순찰: 「[적 특성 Cultist] 있는」처럼 대괄호 안에 무엇이 있는지를 적는다(적 · 자산 · 붙음 · 모두 · 카드 — 07998_world bracketTest). */
  const PLACE_WORDS =
    '\\[(?:적|곁|자산|붙음|모두|카드|곳|탑승물)(?: [^\\]]+)?\\] (?:있는|없는|많은|적은|아닌)|빈|안 무너진|덜 범람된|범람 가능한|표시 이어진|은폐 있는|이어진 곳까지|바로 아래|바로 위|옆 칸|같은 열|이 카드 없는|단서 있는|단서 없는|조사자 있는|조사자 없는|적 있는|적 없는|공개된|덮인|밀 수 있는|파멸 없는|파멸 있는|표시 있는|표시 없는|신기루 남은|열쇠 있는|범람된|이어진|내 장소 빼고|여기 빼고|같은 줄 오른쪽|같은 줄 왼쪽|같은 줄이나 열|같은 줄|승점 없는|미끼 있는|덫 있는|방벽 있는|미끼 덫 되는|3칸 안';
  const PLACE_TAIL = '(?: 특성 (\\S+))?(?: 특성 아닌 (\\S+))?(?: 카드 (\\S+))?((?: (?:' + PLACE_WORDS + '))*)';
  const PLACE_HOWS =
    '모두에게서 먼|여럿에게 가까운|내|번지는|가까운|먼|모든|골라|조사자 많은|밑 카드 많은|맞은편|반시계|무작위|단서 많은|단서 적은|조사자 가까운|파멸 많은|장막 높은|대피소 높은|광차 앞|왼쪽 끝|오른쪽 끝|맨 위|맨 아래|사건';

  function placeFilter(found) {
    const [trait, notTrait, codes, words] = found.slice(2, 6).map((part) => (part || '').trim());
    return { trait, notTrait, codes: codes ? codes.split('|') : [], words: words.match(new RegExp(PLACE_WORDS, 'g')) || [] };
  }

  /* 장소 하나를 가리키는 말 「<고르는 법>( 특성 X)( 카드 n)( 있는 …)」 한 벌 — 고르는 출현 · 순찰이 「 / 」로 여럿을 차례로 적는다(앞의 것에 맞는 곳이 없으면 다음). */
  const PLACE_RULE = '(?:' + PLACE_HOWS + ')' + PLACE_TAIL.replace(/\((?!\?)/g, '(?:');
  const PLACE_RULES = PLACE_RULE + '(?: / ' + PLACE_RULE + ')*';

  function placeRules(text) {
    return text.split(' / ').map((one) => {
      const found = one.match(new RegExp('^(' + PLACE_HOWS + ')' + PLACE_TAIL + '$'));
      return Object.assign({ how: found[1] }, placeFilter(found));
    });
  }

  /* 알아채는 사건 이름(room/state 07997_events 가 같은 이름으로 적는다). */
  /* 묶인 행동(12-22 — 탐사 일지 「추가 행동은 탐사에만」): 정해진 행동들 · 「카드」(그 특성의 카드 능력) · 「이 카드」. */
  const GRANT_WORDS = '이 카드|카드 특성 \\S+|[가-힣|]+';

  function grantOf(text) {
    const trait = text.match(/^카드 특성 (\S+)$/);
    return { self: text === '이 카드', traits: trait ? trait[1].split('|') : [], acts: trait || text === '이 카드' ? [] : text.split('|'), text };
  }

  const WORLD_EVENTS = [
    '이동',
    '떠남',
    '피해',
    '공포',
    '상처',
    '단서',
    '자원',
    '위협 들어옴',
    '후퇴',
    '쓰러짐',
    '판 떠남',
    '판정 성공',
    '판정 실패',
    '카드 냄',
    '카드 뽑음',
    '카드마다 뽑음',
    '조우 카드 뽑음',
    '토큰 공개',
    '맞음',
    '적 쓰러짐',
    '붙은 적 쓰러짐',
    '적 회피',
    '열쇠 변환',
    '열쇠 안정',
    '적 피해',
    '적 무리 쓰러짐',
    '적 파멸',
    '적 나옴',
    '적 들어옴',
    '적 떠남',
    '적 소진',
    '적 준비',
    '적 교전',
    '적 뒤집힘',
    '적 드러남',
    '적 숨음',
    '미끼 드러남',
    '장소 드러남',
    '장소 나옴',
    '장소 단서 없음',
    '장소 파멸',
    '장소 표시',
    '장소 공개',
    '범람',
    '장 파멸',
    '장 자원 빠짐',
    '장 떠남',
    '조우 덱 바닥',
  ];

  EFFECTS.push(
    [/^조건 (.+)$/, 'forcedCond', (found) => ({ cond: readTable(IF_CONDS, found[1]) }), ['조건이 안 맞으면 뒤의 일을 하지 않기', '조건 라운드 1회']],
    [
      /^이 적 한 걸음 (가까운 조사자|나|단서 있는 곳|조사자 많은 곳|멀리|무작위|교전한 곳|\S+)$/,
      'selfStep',
      (found) => ({ goal: found[1] }),
      ['이 적이 그쪽으로 한 걸음(길이 하나일 때만)', '이 적 한 걸음 가까운 조사자'],
    ],
    [/^이 적 사냥꾼 이동$/, 'selfHunt', () => ({}), ['이 적의 사냥꾼 이동을 한 번 더', '이 적 사냥꾼 이동']],
    [/^이 적 장소로 (나|처음|\S+)$/, 'selfPut', (found) => ({ to: found[1] }), ['이 적을 그 장소에', '이 적 장소로 01115']],
    [/^이 적 피해 모두 치유$/, 'selfMend', () => ({}), ['이 적의 피해를 모두 치유', '이 적 피해 모두 치유']],
    [
      /^이 적 피해 ([+-]\d+)인원$/,
      'selfHurtPer',
      (found) => ({ by: Number(found[1]) }),
      ['이 적의 피해를 조사자 수만큼 곱해 받거나 치유', '이 적 피해 -1인원'],
    ],
    [/^이 적 교전 풀기$/, 'selfFree', () => ({}), ['이 적의 교전 풀기', '이 적 교전 풀기']],
    [/^이 적 뒤집기$/, 'selfFlipFoe', () => ({}), ['이 적을 다른 면으로', '이 적 뒤집기']],
    [
      /^(이|고른) 적 (냉담|사냥꾼|보복|경계|거대) (잃음|얻음)$/,
      'foeWord',
      (found) => ({ who: found[1], word: found[2], gain: found[3] === '얻음' }),
      ['라운드 끝까지 키워드를 잃거나 얻음', '이 적 냉담 잃음'],
    ],
    [
      /^(이|고른) 적 (나를 )?공격 안 함$/,
      'foeCalm',
      (found) => ({ who: found[1], me: Boolean(found[2]) }),
      ['라운드 끝까지 (나를) 공격하지 못함', '이 적 나를 공격 안 함'],
    ],
    [
      /^이 적으로: (.+)$/,
      'selfAsPick',
      (found) => ({ effects: parseLinked(found[1]) }),
      ['이 적에게 「고른 적 …」 일들을', '이 적으로: 고른 적 피해 1'],
    ],
    [
      new RegExp('^적 모두 (여기|내 장소|이어진 곳까지|어디든|이어진 곳|떠난 곳)' + FOE_TAIL + ': (.+?)(?: / 없으면: (.+))?$'),
      'eachFoe',
      (found) => Object.assign({ reach: found[1], effects: parseLinked(found[5]), none: found[6] ? parseLinked(found[6]) : [] }, foeFilter(found, 2)),
      ['그 적마다 「고른 적 …」 일들을(여기 = 이 카드가 있는 장소)', '적 모두 어디든 특성 Spider: 고른 적 준비'],
    ],
    [
      new RegExp(
        '^(가까운|먼|골라|파멸 많은|밑 카드 많은|피해 많은|전투 높은|회피 높은|체력 많은|체력 적은|무작위) 적(?: (여기|내 장소|이어진 곳까지|이어진 곳))?' +
          FOE_TAIL +
          ': (.+?)(?: / 없으면: (.+))?$',
      ),
      'nearFoe',
      (found) =>
        Object.assign(
          { how: found[1], reach: found[2] || '', effects: parseLinked(found[6]), none: found[7] ? parseLinked(found[7]) : [] },
          foeFilter(found, 3),
        ),
      ['가장 가까운(먼 · 파멸 많은 …) 그 적 하나에 「고른 적 …」 일들을', '가까운 적 특성 Cultist: 고른 적 파멸 +1 / 없으면: 급증'],
    ],
    [
      /^고른 적 한 걸음 (나|가까운 조사자|이 카드|\S+)$/,
      'pickedStep',
      (found) => ({ goal: found[1] }),
      ['고른 적이 그쪽으로 한 걸음', '고른 적 한 걸음 나'],
    ],
    [/^고른 적 나와 교전하고 공격$/, 'pickedStrike', () => ({}), ['고른 적이 준비 · 내 장소로 와서 교전 · 공격', '고른 적 나와 교전하고 공격']],
    [/^고른 적 피해 -(\d+)$/, 'pickedMend', (found) => ({ count: Number(found[1]) }), ['고른 적의 피해 치유', '고른 적 피해 -1']],
    [/^고른 적 승점 더미로$/, 'pickedWin', () => ({}), ['고른 적을 승점 더미로', '고른 적 승점 더미로']],
    [/^고른 적의 단서 모두 내게$/, 'pickedClues', () => ({}), ['고른 적 위의 단서를 모두 가져오기', '고른 적의 단서 모두 내게']],
    [/^이 카드 고른 적에 붙이기$/, 'selfToFoe', () => ({}), ['이 카드를 고른 적에 붙이기', '이 카드 고른 적에 붙이기']],
    [/^이 카드 다른 조사자에게$/, 'selfPass', () => ({}), ['이 카드의 조종을 다른 조사자에게(고르기)', '이 카드 다른 조사자에게']],
    [/^이 카드 내 장소에 놓기$/, 'selfDrop', () => ({}), ['이 카드를 내 장소에 내려놓기', '이 카드 내 장소에 놓기']],
    [
      /^이 카드 옆 장소로( 조사자 있는| 조사자 없는)?$/,
      'selfHop',
      (found) => ({ seats: found[1] === ' 조사자 있는', empty: found[1] === ' 조사자 없는' }),
      ['장소에 붙은 이 카드 · 이 적을 이어진 장소로(조사자 없는 = 그런 곳이 있으면 거기로만)', '이 카드 옆 장소로'],
    ],
    [/^이 카드 주요사건으로$/, 'selfToAgenda', () => ({}), ['이 카드를 주요사건 옆으로', '이 카드 주요사건으로']],
    [
      /^이 장소 (버리기|조우 덱에 섞기|승점 더미로|따로 두기|게임에서 빼기|뒤집기)$/,
      'placeGoes',
      (found) => ({ how: found[1] }),
      ['이 장소를 판에서 걷거나 뒤집기', '이 장소 버리기'],
    ],
    [
      /^떠난 카드 (게임에서 빼기|승점 더미로|따로 두기|조우 덱에 섞기|조우 버린 더미로|주요사건에 붙이기)$/,
      'goneTo',
      (found) => ({ how: found[1] }),
      ['방금 판을 떠난 이 카드를 버린 더미 대신', '떠난 카드 게임에서 빼기'],
    ],
    [/^이동 되돌리기$/, 'undoMove', () => ({}), ['방금 한 이동을 취소(있던 장소로)', '이동 되돌리기']],
    [
      /^여기 자산마다(?: 특성 (\S+))? (피해|공포) \+(\d+)$/,
      'assetsHere',
      (found) => ({ trait: found[1] || '', take: found[2] === '피해' ? 'damage' : 'horror', count: Number(found[3]) }),
      ['이 카드가 있는 장소의 자산마다', '여기 자산마다 특성 Ally 피해 +1'],
    ],
    [
      /^조우 덱 버려 적 출현 (내게|내 장소|여기)(?: 특성 (\S+))?( 소진)?$/,
      'digFoe',
      (found) => ({ to: found[1], trait: found[2] || '', spent: Boolean(found[3]) }),
      ['적이 나올 때까지 조우 덱을 버리고 거기 출현', '조우 덱 버려 적 출현 여기 특성 Ghoul'],
    ],
    [
      /^버린 더미 적 (출현|뽑기) (내게|내 장소|여기)(?: 특성 (\S+))?(?: \/ 없으면: (.+))?$/,
      'pileFoe',
      (found) => ({ draw: found[1] === '뽑기', to: found[2], trait: found[3] || '', none: found[4] ? parseLinked(found[4]) : [] }),
      ['조우 버린 더미 맨 위쪽의 그 적', '버린 더미 적 출현 내게 특성 Cultist'],
    ],
    [
      /^조사자마다 판정(?: (여기|이어진 곳까지|내 장소|장소 특성 \S+|장소 카드 \S+|적 곁 \S+|범람 장소))?( 나 빼고)?: (.+)$/,
      'eachTest',
      (found) => ({ where: found[1] || '', notMe: Boolean(found[2]), effects: parseLinked(found[3]) }),
      ['조사자마다 차례로 판정을 연다', '조사자마다 판정 여기: 판정 민첩 2 그리고 실패하면 피해 +1'],
    ],
    [
      /^(대표|가장 가까운|운전자인|교전한|(?:단서|공포|피해|자원|손) 가장 많은) 조사자에게$/,
      'seatFor',
      (found) => ({ who: found[1] }),
      ['뒤의 일은 대표(이 적에서 가장 가까운) 조사자에게', '대표 조사자에게'],
    ],
    [/^위협 영역에 고르기$/, 'threatPick', () => ({}), ['누구의 위협 영역에 놓을지 고르기', '위협 영역에 고르기']],
    [
      /^(주요사건|주요목적) 넘기기$/,
      'advanceNow',
      (found) => ({ deck: found[1] === '주요사건' ? 'agenda' : 'act' }),
      ['지금 장을 넘기기', '주요사건 넘기기'],
    ],
    [
      /^이 카드 단서 모두 (가져오기|비우기)$/,
      'selfClues',
      (found) => ({ mine: found[1] === '가져오기' }),
      ['이 카드 위의 단서를 모두 내게(또는 치우기)', '이 카드 단서 모두 가져오기'],
    ],
    [
      /^이 카드 단서 채우기 (\d+)(인원)?$/,
      'selfCluesUp',
      (found) => ({ count: Number(found[1]), per: Boolean(found[2]) }),
      ['이 카드에 토큰 은행의 단서', '이 카드 단서 채우기 1인원'],
    ],
    [
      /^피 봉인 (\d+)( 모자란 만큼 손 버리기)?$/,
      'sealBlood',
      (found) => ({ count: Number(found[1]), orHand: Boolean(found[2]) }),
      ['주머니의 피 토큰을 내게 봉인', '피 봉인 1'],
    ],
    [/^피 풀기 (\d+)$/, 'freeBlood', (found) => ({ count: Number(found[1]) }), ['내게 봉인한 피 토큰을 주머니로', '피 풀기 1']],
    [
      /^비용 합 (\S+|이 장소 장막|내 장소 장막) 버리기 (손과 판|손) (이벤트|자산|능력|카드)(?: 특성 (\S+))?(?: \/ 못 버리면: (.+))?$/,
      'costDrop',
      (found) => ({
        count: found[1],
        board: found[2] !== '손',
        type: ATTACH_TYPES[found[3]],
        trait: found[4] || '',
        none: found[5] ? parseLinked(found[5]) : [],
      }),
      ['비용의 합이 그만큼 될 때까지 한 장씩 골라 버리기', '비용 합 내 장소 장막 버리기 손 이벤트 / 못 버리면: 급증'],
    ],
    [
      /^판의 파멸 모두 비우기(?: 빼고 (\S+))?$/,
      'clearDoom',
      (found) => ({ on: '', keep: found[1] ? found[1].split('|') : [] }),
      ['판의 파멸을 모두 치우기(주요사건까지 — 「빼고」 카드의 것은 남김)', '판의 파멸 모두 비우기'],
    ],
    [
      /^덱 위 (\d+장|방금 수장|실패 차이만큼|약점까지) 버리고 약점 뽑기$/,
      'millWeak',
      (found) => ({ count: found[1].replace(/장$|만큼$/, '') }),
      ['내 덱 맨 위를 버리고 그 가운데 약점은 뽑기', '덱 위 3장 버리고 약점 뽑기'],
    ],
    [/^이 카드 (소진|준비)$/, 'selfTurn', (found) => ({ how: found[1] }), ['이 카드를 소진 · 준비', '이 카드 소진']],
    [/^판정 가장 낮은 능력 (\d+)$/, 'lowTest', (found) => ({ difficulty: Number(found[1]) }), ['가장 낮은 능력치로 판정', '판정 가장 낮은 능력 2']],
    [
      /^(\S+)번 결정: (.+)$/,
      'decideTimes',
      (found) => ({ count: found[1].replace(/_/g, ' '), options: splitOut(found[2], ' | ').map((text) => failOption(text)) }),
      ['같은 고르기를 그 수만큼 되풀이', '방금_수번 결정: 피해 +1 | 공포 +1'],
    ],
    [
      new RegExp('^(' + PLACE_HOWS + ') 장소' + PLACE_TAIL + ': (.+?)(?: / 없으면: (.+))?$'),
      'onPlaces',
      (found) => Object.assign({ how: found[1], effects: parseLinked(found[6]), none: found[7] ? parseLinked(found[7]) : [] }, placeFilter(found)),
      [
        '그 장소를 「이 카드 장소」로 두고 뒤의 일을(여럿이면 고르기, 모든 = 하나하나)',
        '가까운 장소 단서 있는: 이 카드 그 장소에 붙이기 / 없으면: 급증',
      ],
    ],
    [/^이 카드 그 장소에 붙이기$/, 'selfToPlace', () => ({}), ['고른 장소에 이 카드를 붙이기', '이 카드 그 장소에 붙이기']],
    [/^그 장소로 이동$/, 'goPlace', () => ({}), ['고른 장소로 이동', '그 장소로 이동']],
    [
      /^그 장소 (공개|덮기|뒤집기|버리기|게임에서 빼기|승점 더미로|따로 두기)$/,
      'thatPlace',
      (found) => ({ how: found[1] }),
      ['고른 장소를 공개 · 덮기 · 뒤집기 · 걷기', '그 장소 덮기'],
    ],
    [
      /^그 장소 단서 (모두 비우기|[+-]\d+)(인원)?$/,
      'thatClues',
      (found) => ({ by: Number(found[1]) || 0, per: Boolean(found[2]) }),
      ['고른 장소의 단서를 늘리거나 줄이기', '그 장소 단서 +1'],
    ],
    [
      /^그 장소 표시 ([+-]\d+)(인원)?$/,
      'thatMarks',
      (found) => ({ by: Number(found[1]), each: Boolean(found[2]) }),
      ['고른 장소의 표시 토큰', '그 장소 표시 +1'],
    ],
    [
      /^자산 골라 덱에 섞기( 상처 내게)?( 위 3장 버려 같은 카드면 공포 2)?(?: \/ 없으면: (.+))?$/,
      'assetToDeck',
      (found) => ({ wounds: Boolean(found[1]), mill: Boolean(found[2]), none: found[3] ? parseLinked(found[3]) : [] }),
      ['이야기가 아닌 내 자산 하나를 덱에 섞기', '자산 골라 덱에 섞기 상처 내게 / 없으면: 손 3장 골라 버리기'],
    ],
    [
      /^덱 위 (\d+)장 버려 손의 같은 이름 버리기$/,
      'twinDrop',
      (found) => ({ count: Number(found[1]) }),
      ['덱 맨 위를 버리고 손의 같은 이름마다 버리고 행동 1을 잃기', '덱 위 5장 버려 손의 같은 이름 버리기'],
    ],
    [
      /^손의 (이벤트|자산|능력) 모두 버리기$/,
      'typeDrop',
      (found) => ({ type: ATTACH_TYPES[found[1]] }),
      ['손의 그 종류 카드를 모두 버리기', '손의 이벤트 모두 버리기'],
    ],
    [
      /^같은 탑승물마다: (.+)$/,
      'eachRider',
      (found) => ({ effects: parseLinked(found[1]) }),
      ['같은 탑승물에 탄 조사자마다', '같은 탑승물마다: 피해 +2'],
    ],
    [
      /^낮이면: (.+) \/ 밤이면: (.+)$/,
      'byTime',
      (found) => ({ day: parseLinked(found[1]), night: parseLinked(found[2]) }),
      ['낮 · 밤에 따라 갈리는 일(탁자가 모르면 묻는다)', '낮이면: 피해 +1 / 밤이면: 공포 +1'],
    ],
    [
      /^비싼 자산 파멸 \+(\d+)(?: \/ 없으면: (.+))?$/,
      'dearDoom',
      (found) => ({ count: Number(found[1]), none: found[2] ? parseLinked(found[2]) : [] }),
      ['인쇄 비용이 가장 높은 내 자산에 파멸', '비싼 자산 파멸 +1 / 없으면: 급증'],
    ],
    [/^수치 (\S+) ([+-]\d+)$/, 'counterBy', (found) => ({ name: found[1], by: Number(found[2]) }), ['시나리오 수치 칸', '수치 구한_민간인 +1']],
    [/^조우 버린 더미를 덱에 섞기$/, 'mixDiscard', () => ({}), ['조우 버린 더미를 조우 덱에 섞기', '조우 버린 더미를 덱에 섞기']],
    [
      /^더미 (\S+)에서 조우 카드 뽑기( 밑에서)?$/,
      'pileDraw',
      (found) => ({ name: found[1], bottom: Boolean(found[2]) }),
      ['시나리오 더미 맨 위를 조우 카드처럼 뽑기', '더미 크툴루에서 조우 카드 뽑기'],
    ],
    [
      /^이번 (라운드|차례) (\S+) 못 함( 모두)?$/,
      'banAct',
      (found) => ({ until: found[1], acts: found[2].split('|'), all: Boolean(found[3]) }),
      ['그때까지 그 행동(조사 · 전투 · 회피 · 이동 · 내기 · 뽑기 · 자원)을 막기', '이번 라운드 이동 못 함 모두'],
    ],
    [
      /^덱 위 (\d+)장 게임에서 빼기 약점 뽑기$/,
      'purgeWeak',
      (found) => ({ count: Number(found[1]) }),
      ['덱 맨 위를 게임에서 빼고 그 가운데 약점은 뽑기', '덱 위 3장 게임에서 빼기 약점 뽑기'],
    ],
    [/^이 판정 자동 실패$/, 'failNow', () => ({}), ['지금 판정을 자동 실패로', '이 판정 자동 실패']],
    [/^손 모두 버리기$/, 'handAll', () => ({}), ['손을 모두 버리기(약점은 남김)', '손 모두 버리기']],
    [/^필요 내 차례$/, 'needMyTurn', () => ({}), ['내 차례일 때만', '필요 내 차례']],
    [
      /^판정 가장 낮은 두 능력 (\d+)$/,
      'lowTwoTest',
      (found) => ({ difficulty: Number(found[1]) }),
      ['가장 낮은 두 능력을 더해 판정', '판정 가장 낮은 두 능력 6'],
    ],
    [/^고른 적 단서 ([+-]\d+)$/, 'pickedClueLess', (found) => ({ count: -Number(found[1]) }), ['고른 적 위의 단서 ±n', '고른 적 단서 -1']],
    [/^고른 적 사냥꾼 이동$/, 'pickedHunt', () => ({}), ['고른 적의 사냥꾼 이동', '고른 적 사냥꾼 이동']],
    [/^고른 적 따로 두기$/, 'pickedAside', () => ({}), ['고른 적을 판에서 걷어 따로 둔 카드로', '고른 적 따로 두기']],
    [/^고른 적 이 장소로$/, 'pickedHere', () => ({}), ['고른 적을 고른(이 카드가 있는) 장소로', '고른 적 이 장소로']],
    [
      /^내 자산마다(?: 특성 (\S+))? (피해|공포) \+(\d+)$/,
      'myAssetsTake',
      (found) => ({ trait: found[1] || '', take: found[2] === '피해' ? 'damage' : 'horror', count: Number(found[3]) }),
      ['내 자산마다(그 특성만)', '내 자산마다 특성 Ally 피해 +1'],
    ],
    [
      /^손 (.+?)만큼 골라 버리기$/,
      'dropMany',
      (found) => ({ count: found[1] }),
      ['손에서 그 수만큼 골라 버리기(모자라면 모두)', '손 모자란 만큼만큼 골라 버리기'],
    ],
    [
      /^고른 적 장소에서: (.+)$/,
      'foePlace',
      (found) => ({ effects: parseLinked(found[1]) }),
      ['고른 적이 있는 장소를 「이 카드 장소」로 두고', '고른 적 장소에서: 이 카드 장소 파멸 +1'],
    ],
    [/^고른 적 내 장소로$/, 'pickedCome', () => ({}), ['고른 적을 내 장소로(교전은 따로)', '고른 적 내 장소로']],
    [/^고른 적 나와 교전$/, 'pickedEngage', () => ({}), ['고른 적을 내 장소로 옮겨 나와 교전', '고른 적 나와 교전']],
    [/^고른 적 적 단계처럼$/, 'pickedPhase', () => ({}), ['고른 적이 사냥꾼 이동하고 교전한 조사자를 공격', '고른 적 적 단계처럼']],
    [/^고른 적 교전한 조사자 공격$/, 'pickedHitHeld', () => ({}), ['고른 적이 교전한 조사자를 공격', '고른 적 교전한 조사자 공격']],
    [
      /^고른 적 장소 단서 (\d+) 가져가기$/,
      'pickedGrab',
      (found) => ({ count: Number(found[1]) }),
      ['고른 적이 그 장소의 단서를 제 위로', '고른 적 장소 단서 1 가져가기'],
    ],
    [
      /^고른 적 ((?:(?:전투|회피|체력|피해|공포|협상) \+(?:\d+|X) ?)+)(차례|단계|라운드)까지$/,
      'pickedPlus',
      (found) => ({ words: found[1], until: found[2] }),
      ['고른 적의 수치를 그때까지 올림', '고른 적 전투 +1 회피 +1 라운드까지'],
    ],
    [
      /^특성 적 파멸 주요사건으로 (\S+)$/,
      'doomToAgenda',
      (found) => ({ trait: found[1] }),
      ['그 특성 적 위의 파멸을 모두 주요사건으로(넘길 수 있음)', '특성 적 파멸 주요사건으로 Cultist'],
    ],
    [
      /^조우 덱 버려 (장소|적|재앙|특성 (\S+)|카드 (\S+)) (뽑기|버리기만)( 버린 장소는 섞기)?$/,
      'digUntil',
      (found) => ({
        what: found[1].split(' ')[0],
        trait: found[2] || '',
        codes: (found[3] || '').split('|').filter(Boolean),
        draw: found[4] === '뽑기',
        placesBack: Boolean(found[5]),
      }),
      ['그런 카드가 나올 때까지 조우 덱을 버리고 뽑기', '조우 덱 버려 특성 Flora 뽑기'],
    ],
    [
      /^이어 판정: (.+)$/,
      'thenTest',
      (found) => ({ effects: parseLinked(found[1]) }),
      ['지금 판정(없으면 바로) 다음에 이어서 할 일', '이어 판정: 판정 힘 2 그리고 실패하면 피해 +1'],
    ],
    [
      /^주머니에 토큰 (\S+) (.+?)개( 못 넣으면 급증)?$/,
      'bagMany',
      (found) => ({ token: found[1], count: found[2], surge: Boolean(found[3]) }),
      ['그 토큰을 그 수만큼 주머니에', '주머니에 토큰 curse 모자란 만큼개'],
    ],
    [
      /^손의 (\S+) 공격하고 조우 덱에 섞기$/,
      'handStrike',
      (found) => ({ codes: found[1].split('|') }),
      ['손에 숨긴 그 적들이 나를 공격하고 조우 덱으로', '손의 06306|06307 공격하고 조우 덱에 섞기'],
    ],
    [
      /^위협 카드 강제 (\S+) (라운드 끝|차례 끝)$/,
      'fireThreat',
      (found) => ({ codes: found[1].split('|'), when: found[2] }),
      ['내 위협 영역의 그 카드의 강제 능력을 지금', '위협 카드 강제 05183 라운드 끝'],
    ],
    [
      /^내 자산 고르기(?: 특성 (\S+))?(?: 카드 (\S+))?( 이야기 빼고)?( 이 카드 없는)?( 비싼)?( 준비된)?( 체력 있는| 정신력 있는)?: (.+?)(?: \/ 없으면: (.+))?$/,
      'myAssetPick',
      (found) => ({
        trait: found[1] || '',
        codes: found[2] ? found[2].split('|') : [],
        words: found
          .slice(3, 8)
          .filter(Boolean)
          .map((word) => word.trim()),
        effects: parseLinked(found[8]),
        none: found[9] ? parseLinked(found[9]) : [],
      }),
      [
        '내 자산 하나를 골라(비싼 = 인쇄 비용 가장 높은 것) 「고른 자산 …」 일들을',
        '내 자산 고르기 특성 Item 이 카드 없는: 이 카드 고른 자산에 붙이기 / 없으면: 급증',
      ],
    ],
    [/^이 카드 고른 자산에 붙이기$/, 'selfToAsset', () => ({}), ['이 카드를 고른 자산에 붙이기', '이 카드 고른 자산에 붙이기']],
    [
      /^모든 사냥꾼 이동(?: \/ 없으면: (.+))?$/,
      'huntAll',
      (found) => ({ none: found[1] ? parseLinked(found[1]) : [] }),
      ['판의 사냥꾼 모두 한 번 이동(하나도 안 움직이면 뒤의 일)', '모든 사냥꾼 이동 / 없으면: 급증'],
    ],
    [
      /^그 장소 방벽 두르기(?: \/ 없으면: (.+))?$/,
      'wallAround',
      (found) => ({ none: found[1] ? parseLinked(found[1]) : [] }),
      ['내(고른) 장소와 방벽 없는 이어진 길마다 방벽 1', '그 장소 방벽 두르기 / 없으면: 급증'],
    ],
    [/^판의 같은 카드 모두 버리기$/, 'dropCopies', () => ({}), ['판에 나온 이 카드의 사본을 모두 버리기', '판의 같은 카드 모두 버리기']],
    [/^손의 약점 아닌 카드 모두 버리기$/, 'handClear', () => ({}), ['손에서 약점이 아닌 카드를 모두 버리기', '손의 약점 아닌 카드 모두 버리기']],
    [/^(아래|위) 장소로 이동$/, 'moveRow', (found) => ({ by: found[1] === '아래' ? 1 : -1 }), ['바로 아래(위) 칸의 장소로 이동', '아래 장소로 이동']],
    [
      /^판정 (의지|지식|힘|민첩)((?:\+(?:의지|지식|힘|민첩))+) (\d+)$/,
      'sumTest',
      (found) => ({
        skill: found[1],
        others: found[2]
          .slice(1)
          .split('+')
          .map((word) => SKILL_KEYS[word]),
        difficulty: Number(found[3]),
      }),
      ['여러 능력을 더해 판정', '판정 지식+힘 5'],
    ],
    [/^그 장소 유령 처리$/, 'hauntThat', () => ({}), ['고른 장소의 유령 능력을 모두', '그 장소 유령 처리']],
    [/^이 장소 유령 처리$/, 'hauntThat', () => ({}), ['이 카드가 있는 장소의 유령 능력을 모두', '이 장소 유령 처리']],
  );

  MORE_IF_CONDS.push(
    [/^협상 판정$/, () => ({ kind: 'parleyTest', want: true })],
    [/^특성 적 파멸 (있음|없음) (\S+)$/, (found) => ({ kind: 'traitDoom', want: found[1] === '있음', trait: found[2] })],
    [/^특성 적 장소 단서 (있음|없음) (\S+)$/, (found) => ({ kind: 'traitFoeClue', want: found[1] === '있음', trait: found[2] })],
    [/^이 장소 범람 가능$/, () => ({ kind: 'canFloodHere', want: true })],
    [/^내 장소 범람됨$/, () => ({ kind: 'myFlood', want: true })],
    [/^내 장소 열쇠 있음$/, () => ({ kind: 'keyHere', want: true })],
    [/^고른 적 피해 있음$/, () => ({ kind: 'pickedHurt', want: true })],
    [/^고른 적 준비됨$/, () => ({ kind: 'pickedReady', want: true })],
    [/^고른 적 카드 (\S+)$/, (found) => ({ kind: 'foeCode', want: true, codes: found[1].split('|') })],
    [/^고른 적 특성 (\S+)$/, (found) => ({ kind: 'foeTrait', want: true, traits: found[1].split('|') })],
    [/^고른 적 내 장소에$/, () => ({ kind: 'pickedHere', want: true })],
    [/^고른 적 (나와 )?교전함$/, (found) => ({ kind: 'pickedEngaged', want: true, me: Boolean(found[1]) })],
    [/^고른 적 장소 카드 (\S+)$/, (found) => ({ kind: 'pickedAt', want: true, codes: found[1].split('|') })],
    [/^추격 특성 있음 (\S+)$/, (found) => ({ kind: 'pursuitHas', want: true, trait: found[1] })],
    [/^위협에 (\S+)$/, (found) => ({ kind: 'threatHas', want: true, codes: found[1].split('|') })],
    [/^내 덱에 (\S+)$/, (found) => ({ kind: 'deckHas', want: true, codes: found[1].split('|') })],
    [
      /^(조사자마다 |모두 )?(장소마다 )?(라운드|차례|단계|게임|판정|캠페인|장|깊이) 1회(?: 「(.+)」)?( 남음)?$/,
      (found) => ({
        kind: 'onceIn',
        want: true,
        span: found[3],
        perSeat: found[1] === '조사자마다 ',
        group: found[1] === '모두 ',
        perPlace: Boolean(found[2]),
        tag: found[4] || '',
        peek: Boolean(found[5]),
      }),
    ],
    [/^올린 조사자마다 라운드 1회$/, () => ({ kind: 'onceCommitter', want: true })],
    [/^이번 차례 (.+?) (안 함|함)$/, (found) => ({ kind: 'didTurn', want: found[2] === '함', what: found[1].split('|') })],
    [/^방금 (\d+) 이상$/, (found) => ({ kind: 'eventCount', want: true, count: Number(found[1]) })],
    [/^방금 카드 (자산|이벤트|능력|재앙|적|약점|약점 아님)$/, (found) => ({ kind: 'eventCard', want: true, type: found[1] })],
    [/^방금 카드 특성 (\S+)$/, (found) => ({ kind: 'eventCardTrait', want: true, traits: found[1].split('|') })],
    [/^그 적 (아님 )?특성 (\S+)$/, (found) => ({ kind: 'foeTrait', want: !found[1], traits: found[2].split('|') })],
    [/^그 적 (아님 )?카드 (\S+)$/, (found) => ({ kind: 'foeCode', want: !found[1], codes: found[2].split('|') })],
    [/^그 적 정예 아님$/, () => ({ kind: 'pickedElite', want: false })],
    [/^그 적 약점 아님$/, () => ({ kind: 'foeWeak', want: false })],
    [/^이 적 (준비됨|소진됨|교전함|교전 안 함|나와 교전)$/, (found) => ({ kind: 'selfFoe', want: true, how: found[1] })],
    [/^이 적 피해 (\d+)(인원)? 이상$/, (found) => ({ kind: 'selfHurtAt', want: true, count: Number(found[1]), per: Boolean(found[2]) })],
    [/^여기 (아님 )?특성 (\S+)$/, (found) => ({ kind: 'cardHereTrait', want: !found[1], trait: found[2] })],
    [/^여기 단서 (있음|없음)$/, (found) => ({ kind: 'cardHereClues', want: found[1] === '있음' })],
    [/^여기 (범람됨|일부 범람|완전 범람)$/, (found) => ({ kind: 'cardHereFlood', want: true, level: found[1] })],
    [/^이 적에 붙음 (\S+)$/, (found) => ({ kind: 'foeWears', want: true, codes: found[1].split('|') })],
    [/^셈 (.+) 이하 (\d+)$/, (found) => ({ kind: 'countAbove', want: false, word: found[1], count: Number(found[2]) })],
    [/^여기 (조사자|적) (있음|없음)$/, (found) => ({ kind: 'cardHereWho', want: found[2] === '있음', who: found[1] })],
    [/^여기 붙음 (있음|없음) (\S+)$/, (found) => ({ kind: 'cardHereWears', want: found[1] === '있음', codes: found[2].split('|') })],
    [/^여기 카드 (\S+)$/, (found) => ({ kind: 'cardHereCode', want: true, codes: found[1].split('|') })],
    [
      /^이 카드 (단서|자원|파멸|피해|공포) (\d+)(인원)?(?:\+(\d+))? (이상|이하)$/,
      (found) => ({
        kind: 'selfTokenAt',
        want: found[5] === '이상',
        what: found[1],
        count: Number(found[2]),
        per: Boolean(found[3]),
        more: Number(found[4] || 0),
      }),
    ],
    [/^중독(됨| 안 됨)$/, (found) => ({ kind: 'poisoned', want: found[1] === '됨' })],
    [/^판정 능력 (\S+)$/, (found) => ({ kind: 'testSkill', want: true, skills: found[1].split('|').map((word) => SKILL_KEYS[word]) })],
    [/^판정 대상 (이 적|이 장소)$/, () => ({ kind: 'testOnSelf', want: true })],
    [/^판정 (전투|조사|회피) 아님$/, (found) => ({ kind: 'testKind', want: false, test: ACT_KINDS[found[1]] })],
    [/^판정 카드 특성 (\S+)$/, (found) => ({ kind: 'testCardTrait', want: true, traits: found[1].split('|') })],
    [/^판정 차이 (\d+) (이상|이하)$/, (found) => ({ kind: 'marginAt', want: true, count: Number(found[1]), below: found[2] === '이하' })],
    [/^판정 토큰 (\S+)$/, (found) => ({ kind: 'testTokens', want: true, tokens: tokenWords(found[1]) })],
    [/^판에 (없음 )?(\S+)$/, (found) => ({ kind: 'onBoard', want: !found[1], codes: found[2].split('|') })],
    [/^승점 더미에 (\S+)$/, (found) => ({ kind: 'inVictory', want: true, codes: found[1].split('|') })],
    [/^따로 둠 (\S+)$/, (found) => ({ kind: 'inAside', want: true, codes: found[1].split('|') })],
    [/^주요목적 ([\d|]+)$/, (found) => ({ kind: 'actStage', want: true, stages: found[1].split('|').map(Number) })],
    [/^단계 (신화|조사|적|정비)$/, (found) => ({ kind: 'phaseIs', want: true, phase: found[1] })],
    [/^내 덱 비었음$/, () => ({ kind: 'deckOut', want: true })],
    [/^내 장소 여기$/, () => ({ kind: 'meHere', want: true })],
    [/^조사자 (\d+)명( 이상| 이하)?$/, (found) => ({ kind: 'headcount', want: true, count: Number(found[1]), how: (found[2] || '').trim() })],
    [/^이동한 곳 (위|아래|왼쪽|오른쪽|옆)에서$/, (found) => ({ kind: 'movedFrom', want: true, side: found[1] })],
    [/^이동한 곳 특성 (\S+)에서$/, (found) => ({ kind: 'movedFromTrait', want: true, trait: found[1] })],
    [/^이동한 곳 카드 (\S+)에서$/, (found) => ({ kind: 'movedFromCode', want: true, codes: found[1].split('|') })],
    [/^특성 적 여기 (있음|없음) (\S+)$/, (found) => ({ kind: 'traitFoeHere', want: found[1] === '있음', trait: found[2] })],
    [/^봉인한 피 (\d+) 이상$/, (found) => ({ kind: 'bloodAt', want: true, count: Number(found[1]) })],
    [/^내 열쇠 (\S+) 있음$/, (found) => ({ kind: 'myKey', want: true, key: found[1] })],
    [/^적 곁 조사자 (있음|없음) (\S+)$/, (found) => ({ kind: 'seatNearFoe', want: found[1] === '있음', word: found[2] })],
    [/^수치 (\S+) (\d+) 이상$/, (found) => ({ kind: 'counterAt', want: true, name: found[1], count: Number(found[2]) })],
    [
      /^장소 (있음|없음)(?: 특성 (\S+))?(?: 카드 (\S+))?$/,
      (found) => ({ kind: 'placeIs', want: found[1] === '있음', trait: found[2] || '', codes: (found[3] || '').split('|') }),
    ],
    [/^버린 더미에 적 (있음|없음)(?: (\S+))?$/, (found) => ({ kind: 'pileHasFoe', want: found[1] === '있음', trait: found[2] || '' })],
    [/^난이도 (쉬움|보통|어려움|전문가)$/, (found) => ({ kind: 'levelIs', want: true, level: found[1] })],
    [/^내 자산 특성 (있음|없음) (\S+)$/, (found) => ({ kind: 'myAsset', want: found[1] === '있음', trait: found[2] })],
  );
