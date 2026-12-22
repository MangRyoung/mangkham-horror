  /* ── 조각 01_effects_world_under.js — 일의 표에 더하는 줄: 단추의 남은 대가와 장소 밑 카드(실행은 room/state 079995_buttons.js) ── */
  /* 12-22 10:50 망령 「차례대로 전부」: 「나머지 글은 카드대로」 · 「대가는 카드 글」로 끝나던 단추가 쓰는 일. */
  EFFECTS.push(
    [
      /^(같은 장소 )?아이콘 합 (\d+) 버리기 (의지|지식|힘|민첩|아무거나)$/,
      'iconPay',
      (found) => ({ group: Boolean(found[1]), count: Number(found[2]), icon: SKILL_KEYS[found[3]] || '' }),
      [
        '그 아이콘(만능도 셈 — 아무거나면 모든 아이콘)의 합이 n이 될 때까지 나나 같은 장소 조사자들의 손에서 버리기',
        '같은 장소 아이콘 합 4 버리기 의지',
      ],
    ],
    [
      /^필요 (같은 장소 )?아이콘 합 (\d+) (의지|지식|힘|민첩|아무거나)$/,
      'needIcons',
      (found) => ({ group: Boolean(found[1]), count: Number(found[2]), icon: SKILL_KEYS[found[3]] || '' }),
      ['손에 그만큼의 아이콘이 있을 때만', '필요 아이콘 합 3 아무거나'],
    ],
    [
      /^필요 같은 장소 자원 (\d+)(인원)?$/,
      'needGroupCash',
      (found) => ({ count: Number(found[1]), per: Boolean(found[2]) }),
      ['같은 장소 조사자들의 자원을 합쳐 그만큼 있을 때만', '필요 같은 장소 자원 3인원'],
    ],
    [
      /^같은 장소 자원 -(\d+)(인원)?$/,
      'groupCash',
      (found) => ({ count: Number(found[1]), per: Boolean(found[2]) }),
      ['같은 장소 조사자들이 자원을 모아 내기(많이 가진 사람부터)', '같은 장소 자원 -3인원'],
    ],
    [
      /^공개한 카드 (골라|모두) 뽑기 (장소|숨김|특성 (\S+))$/,
      'peekTake',
      (found) => ({ all: found[1] === '모두', what: found[3] ? '특성' : found[2], traits: found[3] ? found[3].split('|') : [] }),
      ['조우 덱 위에서 버린 카드 가운데 맞는 것 하나를 골라(모두면 차례로) 뽑기', '공개한 카드 골라 뽑기 장소'],
    ],
    [
      /^따로 둔 조우 카드 무작위 뽑기 (\S+)$/,
      'drawAsideAny',
      (found) => ({ traits: found[1].split('|') }),
      ['따로 둔 그 특성 조우 카드 하나를 무작위로 뽑기', '따로 둔 조우 카드 무작위 뽑기 Monster'],
    ],
    [
      /^내 장소 밑 카드 뽑기( 무작위)?( 자산이면 조종)?$/,
      'underDraw',
      (found) => ({ any: Boolean(found[1]), control: Boolean(found[2]) }),
      ['내 장소 밑에 뒤집혀 있는 맨 위 카드 뽑기(자산이면 조종도)', '내 장소 밑 카드 뽑기 자산이면 조종'],
    ],
    [/^필요 내 장소 밑 카드$/, 'needUnder', () => ({}), ['내 장소 밑에 뒤집힌 카드가 있을 때만', '필요 내 장소 밑 카드']],
    [
      /^내 열쇠 (\S+) 고른 적에$/,
      'namedKeysToFoe',
      (found) => ({ keys: found[1].split(',') }),
      ['내가 가진 그 열쇠들을 고른 적에 얹기', '내 열쇠 skull,cultist 고른 적에'],
    ],
    [
      /^놓인 카드 아이콘으로 판정 (\d+) 특성 (\S+): (.+)$/,
      'iconTest',
      (found) => ({ difficulty: Number(found[1]), trait: found[2], win: found[3] }),
      [
        '내 장소에 놓인 그 특성 카드와 그 카드의 능력 아이콘 하나를 골라 판정 — 뒤의 「그 카드」는 고른 카드',
        '놓인 카드 아이콘으로 판정 3 특성 Guest: 조종하기 그 카드',
      ],
    ],
    [
      /^준비될 때까지 장소 장막 -(\d+)$/,
      'shadePlace',
      (found) => ({ by: Number(found[1]) }),
      ['장소 하나를 골라 이 카드가 소진된 동안 장막 빼기', '준비될 때까지 장소 장막 -1'],
    ],
    [
      /^이 카드에 덱 위 (\d+)장에서 (\S+) (\d+)장까지 붙이기$/,
      'packUnder',
      (found) => ({ count: Number(found[1]), traits: found[2].split('|'), most: Number(found[3]) }),
      ['이 일을 받는 조사자의 덱 위에서 그 특성 카드를 골라 이 카드에 붙이고 덱 섞기', '이 카드에 덱 위 6장에서 Item|Supply 3장까지 붙이기'],
    ],
    [/^올린 아이콘 두 배$/, 'testIcons', () => ({ way: 'double' }), ['이 판정에 올린 카드의 아이콘을 두 배로', '올린 아이콘 두 배']],
    [
      /^내 장소를 더미 (\S+)에\(모두 (\S+)로\)$/,
      'placeToPile',
      (found) => ({ name: found[1], codes: found[2].split('|') }),
      ['내 장소의 조사자 · 적을 그 장소로 옮기고, 이 장소는 뒤집어 더미에', '내 장소를 더미 시대의_성물에(모두 04330로)'],
    ],
    [
      /^주요사건 골라 파멸 ([+-]\d+)$/,
      'agendaPickDoom',
      (found) => ({ count: Number(found[1]) }),
      ['지금 주요사건(여럿이면 골라)에 파멸 놓기', '주요사건 골라 파멸 +1'],
    ],
    [/^버린 더미 약점 덱에 섞기$/, 'weakBack', () => ({}), ['내 버린 더미의 약점 하나를 골라 덱에 섞기', '버린 더미 약점 덱에 섞기']],
  );
