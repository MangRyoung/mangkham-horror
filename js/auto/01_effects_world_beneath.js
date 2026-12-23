  /* ── 조각 01_effects_world_beneath.js — 장소 밑에 까는 카드(나누기 · 뽑기 · 구하기 · 납치) ── */
  /* 12-22 10:50 망령 「차례대로 전부」(장소 밑에 카드를 까는 시나리오): 밑에 놓을 카드는 「A + B」로 잇는다 —
     조우 덱 n(인원) · 더미 X( n) · 조사자 <번호> 덱 특성 X · 따로 둔 특성 X · <카드>|<카드>. 자리는 장소 번호 · 모두( 빼고 <번호>) · 특성 X. */
  const UNDER_SOURCES = [
    [/^조우 덱 (\d+)(인원)?$/, (found) => ({ from: 'enc', count: Number(found[1]), per: Boolean(found[2]) })],
    [/^더미 (\S+)(?: (\d+))?$/, (found) => ({ from: 'pile', name: found[1], count: Number(found[2]) || Infinity })],
    [/^조사자 (\S+) 덱 특성 (\S+)$/, (found) => ({ from: 'seat', codes: found[1].split('|'), trait: found[2] })],
    [/^따로 둔 특성 (\S+)$/, (found) => ({ from: 'aside', trait: found[1] })],
    [/^(\w+(?:\|\w+)*)$/, (found) => ({ from: 'codes', codes: found[1].split('|') })],
  ];

  function underSources(text) {
    return text.split(' + ').map((part) => {
      const row = UNDER_SOURCES.find(([pattern]) => pattern.test(part));
      return row ? row[1](part.match(row[0])) : { from: 'codes', codes: [] };
    });
  }

  function underSpots(text) {
    const found = text.match(/^(?:모두(?: 빼고 (\S+))?|특성 (\S+)|(\S+))$/);
    const list = (part) => (part ? part.split('|') : []);
    return { all: text.startsWith('모두'), except: list(found[1]), trait: found[2] || '', codes: text.startsWith('모두') ? [] : list(found[3]) };
  }

  EFFECTS.push(
    [
      /^(?:그|이) 장소 밑에 섞기 (.+)$/,
      'underMix',
      (found) => ({ sources: underSources(found[1]) }),
      ['고른(이 카드가 있는) 장소 밑에 그 카드들을 섞어 뒷면으로', '그 장소 밑에 섞기 조우 덱 2 + 10566'],
    ],
    [/^내 장소 밑 카드 모두 뽑기$/, 'underDrawAll', () => ({}), ['내 장소 밑의 카드를 한 장씩 모두 뽑기', '내 장소 밑 카드 모두 뽑기']],
    [/^내 장소 밑 카드 승점 더미로$/, 'underWin', () => ({}), ['내 장소 밑의 맨 위 카드를 승점 더미로', '내 장소 밑 카드 승점 더미로']],
    [
      /^내 장소 밑 카드 보기( 밑으로 고르기)?$/,
      'underPeek',
      (found) => ({ sink: Boolean(found[1]) }),
      ['내 장소 밑의 맨 위 카드를 보기(그 더미 맨 밑으로 보낼지 고르기)', '내 장소 밑 카드 보기 밑으로 고르기'],
    ],
    [/^장소 골라 밑 카드 보기$/, 'underPeekAny', () => ({}), ['밑에 카드가 있는 장소 하나를 골라 맨 위 카드를 보기', '장소 골라 밑 카드 보기']],
    [
      /^내 장소 밑 카드 (\d+)장 무작위 (\S+) 밑으로$/,
      'underPass',
      (found) => ({ count: Number(found[1]), codes: found[2].split('|') }),
      ['내 장소 밑의 카드를 무작위로 그 장소 밑으로', '내 장소 밑 카드 1장 무작위 73050 밑으로'],
    ],
    [
      /^내 장소 밑 조사자 카드 덱에 섞기$/,
      'underToDeck',
      () => ({}),
      ['내 장소 밑의 조사자 카드 하나를 내 덱에 섞기', '내 장소 밑 조사자 카드 덱에 섞기'],
    ],
    [/^내 장소 밑 적 나와 교전$/, 'underFoe', () => ({}), ['내 장소 밑의 맨 위 카드를 뒤집어 나와 교전한 채로 판에', '내 장소 밑 적 나와 교전']],
    [
      /^내 장소 밑 카드 (\d+)장 구하기$/,
      'underRescue',
      (found) => ({ count: Number(found[1]) }),
      ['밑의 카드를 무작위로 구하기(조사자 카드는 주인 손 · 조우 카드는 뽑기 · 이야기 자산은 승점 더미)', '내 장소 밑 카드 1장 구하기'],
    ],
    [/^(고른|방금) 자산 납치$/, 'abductAsset', (found) => ({ event: found[1] === '방금' }), ['그 자산을 「납치된 카드」 더미로', '고른 자산 납치']],
    [
      /^(고른 자산|내 자산 모두)(?: 카드 (\S+))? 승점 더미로$/,
      'assetWin',
      (found) => ({ all: found[1] === '내 자산 모두', codes: found[2] ? found[2].split('|') : [] }),
      ['고른 자산을(내가 조종하는 그 카드를 모두) 승점 더미로', '고른 자산 승점 더미로'],
    ],
    [
      /^(여기|아무|가까운) 자산 (골라|모두) (납치|피해|공포|소진|준비|단서|데려오기)(?: ([+-]?\d+))? (특성|카드) (\S+)$/,
      'laidAsset',
      (found) => ({
        here: found[1] === '여기',
        near: found[1] === '가까운',
        all: found[2] === '모두',
        how: found[3],
        by: Number(found[4] || 1),
        traits: found[5] === '특성' ? found[6].split('|') : [],
        codes: found[5] === '카드' ? found[6].split('|') : [],
      }),
      [
        '이 카드 장소의(판의 아무 · 내게 가장 가까운) 자산 — 조종하는 것 · 장소에 놓인 것 — 하나를 골라(또는 모두)',
        '여기 자산 골라 납치 특성 Ally|Witness',
      ],
    ],
    [
      /^납치된 자산 골라 여기 놓기( 소진)? 특성 (\S+)$/,
      'rescueHere',
      (found) => ({ spent: Boolean(found[1]), traits: found[2].split('|') }),
      ['「납치된 카드」 더미의 자산 하나를 이 장소에', '납치된 자산 골라 여기 놓기 소진 특성 Scientist'],
    ],
    [
      /^떠난 곳 자산 데려오기 특성 (\S+)$/,
      'bringLaid',
      (found) => ({ traits: found[1].split('|') }),
      ['(「강제 이동 뒤」에) 떠난 장소에 놓인 그 특성 자산을 몇이든 함께', '떠난 곳 자산 데려오기 특성 Scientist'],
    ],
    [
      /^내 덱 위 (\d+)장 납치$/,
      'abductTop',
      (found) => ({ count: Number(found[1]) }),
      ['내 덱 맨 위 카드를 「납치된 카드」 더미로', '내 덱 위 1장 납치'],
    ],
    [
      /^고른 적 장소 밑으로(?: 조우 덱 (\d+)장과)?$/,
      'foeUnder',
      (found) => ({ count: Number(found[1]) || 0 }),
      ['고른 적을 뒤집어(토큰 · 붙은 카드는 버리고) 그 장소 밑에', '고른 적 장소 밑으로 조우 덱 1장과'],
    ],
    [
      /^고른 적에 그 장소 밑 카드 (\d+)장 붙이기$/,
      'underToFoe',
      (found) => ({ count: Number(found[1]) }),
      ['고른 적이 있는 장소 밑의 카드를 무작위로 뒷면인 채 그 적에', '고른 적에 그 장소 밑 카드 1장 붙이기'],
    ],
    [
      /^고른 적 이름 적 (\S+)에 붙이기$/,
      'foeOntoFoe',
      (found) => ({ codes: found[1].split('|') }),
      ['고른 적을 뒤집어 판의 그 적에 붙이기', '고른 적 이름 적 73053b에 붙이기'],
    ],
    [
      /^고른 적 밑 카드 무작위 출현$/,
      'foeUnderSpawn',
      () => ({}),
      ['고른 적 밑(붙은) 뒷면 카드 하나를 무작위로 그 적의 장소에 출현', '고른 적 밑 카드 무작위 출현'],
    ],
    [
      /^이 적 밑 카드 (모두|\d+장) 게임에서 빼기$/,
      'foeUnderPurge',
      (found) => ({ count: found[1] === '모두' ? Infinity : Number(found[1].slice(0, -1)) }),
      ['이 적 밑(붙은) 뒷면 카드를 게임에서 빼기', '이 적 밑 카드 모두 게임에서 빼기'],
    ],
  );

  /* 자산이 한도에 닿았을 때 지금 주요사건 · 목적이 듣는 때(「이야기 자산이 쓰러지려 하면 대신 …」). */
  WORLD_EVENTS.push('자산 쓰러짐', '구해짐');

  MORE_IF_CONDS.push(
    [/^방금 카드 이야기$/, () => ({ kind: 'eventStory', want: true })],
    [/^고른 적 밑 카드 있음$/, () => ({ kind: 'pickedOver', want: true })],
    [
      /^자산 모임 (\S+(?: \+ \S+)*?)( 준비됨)?(?: @ (\S+))?$/,
      (found) => ({
        kind: 'assetsMet',
        groups: found[1].split(' + ').map((part) => part.split('|')),
        ready: Boolean(found[2]),
        spots: found[3] ? found[3].split('|') : [],
        want: true,
      }),
    ],
    [/^자산 단서 있음 (\S+)$/, (found) => ({ kind: 'laidClues', codes: found[1].split('|'), want: true })],
  );
