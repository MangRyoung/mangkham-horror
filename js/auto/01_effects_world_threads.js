  /* ── 조각 01_effects_world_threads.js — 일의 표에 더하는 줄: 주요사건 · 주요목적이 묻고 하는 일 ── */
  /* 12-22 10:50 망령 「차례대로 전부」(주요사건 · 목적 묶음): 「목표: 조건 …」 · 「만약 …」이 묻는 판 전체의 모습과, 장(주요사건 · 주요목적) 위의 토큰.
     판단 · 실행은 room/state 079987_threads. */
  const TEST_KIND_WORDS = { 조사: 'investigate', 전투: 'fight', 회피: 'evade' };

  EFFECTS.push(
    /* 12-22 요그소토스 「장소에 상관없이 조사자마다 공격」 · 쯔싼냥 「그 장소의 조사자마다 공격」 — 어디 있든 그 적이 (그 장소의 모두 / 나를) 공격. */
    [
      /^이름 적의 공격 (\S+)( 그 장소 모두)?$/,
      'foeStrike',
      (found) => ({ codes: found[1].split('|'), all: Boolean(found[2]) }),
      ['어디 있든 그 적이 나를(또는 제 장소의 모두를) 공격', '이름 적의 공격 02323'],
    ],
    [/^이름 적 소진 (\S+)$/, 'namedExhaust', (found) => ({ codes: found[1].split('|') }), ['판의 그 적을 소진', '이름 적 소진 11635']],
    [
      /^필요 모두 단서 (\d+)(인원)?(?:\+(\d+))?$/,
      'needAllClues',
      (found) => ({ count: Number(found[1]), per: Boolean(found[2]), more: Number(found[3] || 0) }),
      ['조사자들의 단서를 다 합쳐 그만큼 있을 때만(어디 있든)', '필요 모두 단서 1인원'],
    ],
    [
      /^모두 단서 -(\d+)(인원)?(?:\+(\d+))?$/,
      'allClues',
      (found) => ({ count: Number(found[1]), per: Boolean(found[2]), more: Number(found[3] || 0) }),
      ['조사자들이 어디 있든 단서를 모아 내기(많이 가진 사람부터)', '모두 단서 -1인원'],
    ],
    [
      new RegExp('^무작위 장소 (\\d+)(인원)?(?:\\+(\\d+))?곳' + PLACE_TAIL + ': (.+)$'),
      'somePlaces',
      (found) =>
        Object.assign(
          { count: Number(found[1]), per: Boolean(found[2]), more: Number(found[3] || 0), effects: parseLinked(found[8]) },
          placeFilter(found.slice(2)),
        ),
      ['무작위 장소 여럿에 차례로 「그 장소 …」 일들을', '무작위 장소 1인원곳 공개된: 그 장소 표시 +1'],
    ],
    [
      /^필요 (조사|전투|회피) 판정$/,
      'needTestKind',
      (found) => ({ kind: TEST_KIND_WORDS[found[1]] }),
      ['그 판정이 열려 있을 때만(판정 띠에 뜬다)', '필요 전투 판정'],
    ],
    [
      /^더미 (\S+) (위|밑) (\d+)장 보고 골라 (뽑기|옆에 놓고 이동) 나머지 (섞기|위로|섞어 위로|섞어 밑으로|게임에서 빼기)( 안 골라도 됨)?$/,
      'pilePick',
      (found) => ({
        name: found[1],
        bottom: found[2] === '밑',
        count: Number(found[3]),
        use: found[4] === '뽑기' ? 'draw' : 'place',
        rest: found[5],
        optional: Boolean(found[6]),
      }),
      ['시나리오 더미에서 몇 장 보고 한 장을 골라 뽑거나 내 장소 옆에 놓기', '더미 우주 위 2장 보고 골라 옆에 놓고 이동 나머지 섞기'],
    ],
    [
      /^내 장소 방벽 골라 ([+-]\d+)$/,
      'barrierPick',
      (found) => ({ by: Number(found[1]) }),
      ['내 장소와 이어진 길 하나를 골라 방벽', '내 장소 방벽 골라 -1'],
    ],
    [/^그 장소 범람 ([+-]\d+)$/, 'thatFlood', (found) => ({ by: Number(found[1]) }), ['고른 장소의 범람을 한 단계씩', '그 장소 범람 -1']],
    [
      /^이 판정 (?:피해|단서) \+(\d+)$/,
      'testAmount',
      (found) => ({ by: Number(found[1]) }),
      ['지금 판정이 성공하면 넣을 피해(단서)를 더하기', '이 판정 피해 +1'],
    ],
    [
      /^카드 (단서|자원) (\S+) ([+-]\d+)$/,
      'cardTokens',
      (found) => ({ kind: found[1] === '단서' ? 'clues' : 'res', codes: found[2].split('|'), by: Number(found[3]) }),
      ['판에 있는 그 카드 위의 단서 · 자원', '카드 단서 88045 -1'],
    ],
    [
      /^가장 (높은|낮은) (의지|지식|힘|민첩) 조사자( 여기)?: (.+?)(?: \/ 없으면: (.+))?$/,
      'topSeat',
      (found) => ({
        most: found[1] === '높은',
        skill: found[2],
        here: Boolean(found[3]),
        effects: parseLinked(found[4]),
        none: found[5] ? parseLinked(found[5]) : [],
      }),
      [
        '그 능력이 가장 높은(낮은) 조사자에게(여기 = 이 카드의 장소에서) — 같으면 고르기',
        '가장 높은 의지 조사자 여기: 판정 의지 3 / 없으면: 조우 카드 뽑기 1',
      ],
    ],
    [/^고른 적 무리 \+(\d+)$/, 'pickedSwarm', (found) => ({ count: Number(found[1]) }), ['고른 적에 무리 카드 더하기', '고른 적 무리 +1']],
    [/^단서 \+(\d+)인원$/, 'cluesGainPer', (found) => ({ count: Number(found[1]) }), ['조사자당 단서 받기(더미에서)', '단서 +2인원']],
    [/^고른 적 단서 \+(\d+)$/, 'pickedClueMore', (found) => ({ count: Number(found[1]) }), ['고른 적 위에 단서 놓기', '고른 적 단서 +1']],
    [
      /^고른 적 피해 (-?\d+)인원$/,
      'pickedHurtPer',
      (found) => ({ count: Number(found[1]) }),
      ['고른 적에게 조사자 수만큼의 피해(빼기는 치유)', '고른 적 피해 1인원'],
    ],
    [
      /^덱이나 버린 더미의 (\S+) 손으로$/,
      'codeToHand',
      (found) => ({ codes: found[1].split('|') }),
      ['그 카드를 덱 · 버린 더미에서 찾아 손으로(덱을 섞음)', '덱이나 버린 더미의 04061 손으로'],
    ],
    [/^이어진 따로 둔 장소 놓기$/, 'linkedAside', () => ({}), ['내 장소와 이어지는 따로 둔 장소를 모두 옆에 놓기', '이어진 따로 둔 장소 놓기']],
    [
      /^지금 (주요사건|주요목적) 파멸 ([+-]\d+)(인원)?$/,
      'threadDoom',
      readThreadTokens('doom'),
      ['그 장 위의 파멸(넘기지는 않음)', '지금 주요사건 파멸 -1'],
    ],
    [/^지금 (주요사건|주요목적) 단서 ([+-]\d+)(인원)?$/, 'threadClues', readThreadTokens('clues'), ['그 장 위의 단서', '지금 주요목적 단서 +1']],
  );

  function readThreadTokens(kind) {
    return (found) => ({ kind, deck: found[1] === '주요사건' ? 'agenda' : 'act', by: Number(found[2]), per: Boolean(found[3]) });
  }

  const placeWord = (how, text) => ({ how, words: text.split('|') });

  MORE_IF_CONDS.push(
    [/^조종 중 (\S+)$/, (found) => ({ kind: 'someoneHolds', want: true, codes: found[1].split('|') })],
    [/^누군가 장소 (카드|특성) (\S+)$/, (found) => ({ kind: 'someoneAt', want: true, spot: placeWord(found[1], found[2]) })],
    [/^모두 장소 (카드|특성) (\S+)$/, (found) => ({ kind: 'everyoneAt', want: true, spot: placeWord(found[1], found[2]) })],
    [/^대표 장소 (카드|특성) (\S+)$/, (found) => ({ kind: 'leadAt', want: true, spot: placeWord(found[1], found[2]) })],
    [/^내 장소 카드 (\S+)$/, (found) => ({ kind: 'meAt', want: true, spot: placeWord('카드', found[1]) })],
    [/^모두 같은 장소$/, () => ({ kind: 'allTogether', want: true })],
    [/^모두 쓰러짐$/, () => ({ kind: 'allDown', want: true })],
    [/^모두 떠남$/, () => ({ kind: 'allGone', want: true })],
    [/^카드 장소 비었음 (\S+)$/, (found) => ({ kind: 'emptyPlace', want: true, codes: found[1].split('|') })],
    [/^특성 장소 단서 없음 (\S+)$/, (found) => ({ kind: 'emptyTrait', want: true, trait: found[1] })],
    [/^카드 붙은 장소 단서 없음 (\S+)$/, (found) => ({ kind: 'emptyUnder', want: true, codes: found[1].split('|') })],
    [/^판 범람 (있음|없음)$/, (found) => ({ kind: 'anyFlood', want: found[1] === '있음' })],
    [/^열쇠 조종 (\S+)$/, (found) => ({ kind: 'teamKeys', want: true, keys: found[1].split(',') })],
    [/^누군가 (단서|자원|피해|공포) (\d+) 이상$/, (found) => ({ kind: 'someoneHas', want: true, what: found[1], count: Number(found[2]) })],
    [/^모두 손 (\d+) 이상$/, (found) => ({ kind: 'handsFull', want: true, count: Number(found[1]) })],
    [/^내 조사자 카드 (\S+)$/, (found) => ({ kind: 'myInvestigator', want: true, codes: found[1].split('|') })],
    [
      /^셈 (.+) 이상 (\d+)인원(?:\+(\d+))?$/,
      (found) => ({ kind: 'countPer', want: true, word: found[1], count: Number(found[2]), more: Number(found[3] || 0) }),
    ],
    /* 「이제 …」: 이 장에서 한 번이라도 안 맞았다가 맞게 된 때만 — 펴자마자 참인 「판에 없으면」에 곧장 넘어가지 않게. */
    [/^이제 (.+)$/, (found) => ({ kind: 'turned', want: true, word: found[1], inner: readTable(IF_CONDS, found[1]) })],
    [/^적에 붙음 (\S+)$/, (found) => ({ kind: 'onFoe', want: true, codes: found[1].split('|') })],
    [
      /^카드 자리 (\S+) (카드|특성) (\S+)$/,
      (found) => ({ kind: 'cardStands', want: true, codes: found[1].split('|'), spot: placeWord(found[2], found[3]) }),
    ],
    [/^공개됨 (\S+)$/, (found) => ({ kind: 'isRevealed', want: true, codes: found[1].split('|') })],
    [/^교전 중 (\S+)$/, (found) => ({ kind: 'foeHeld', want: true, codes: found[1].split('|') })],
    [/^판 장소 없음$/, () => ({ kind: 'noPlaces', want: true })],
    [/^모두 후퇴$/, () => ({ kind: 'allResigned', want: true })],
    [/^이 장 단서 참$/, () => ({ kind: 'actPaid', want: true })],
    [/^라운드 (\d+) 이상$/, (found) => ({ kind: 'roundAt', want: true, count: Number(found[1]) })],
    [/^더미 비었음 (\S+)$/, (found) => ({ kind: 'pileOut', want: true, name: found[1] })],
  );
