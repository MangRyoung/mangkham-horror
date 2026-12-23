  /* ── 조각 01_effects_world_foes.js — 일의 표에 더하는 줄: 적의 강제 능력이 하는 일(쓰러뜨리기 · 열쇠 · 은폐 · 무리 · 방벽) ── */
  /* 12-22 10:50 망령 「차례대로 전부」(적 묶음): 「이 적」은 줄을 단 적, 「고른 적」은 앞의 일이 고른 적이나 그 사건의 적. 실행은 room/state 079986_foes. */
  const foeNone = (text) => (text ? parseLinked(text) : []);

  EFFECTS.push(
    [/^(이|고른) 적 쓰러뜨리기$/, 'foeDown', (found) => ({ who: found[1] }), ['그 적을 쓰러뜨림(판정 없이)', '이 적 쓰러뜨리기']],
    [/^고른 적 파멸 이 적으로$/, 'foeDoomHere', () => ({}), ['고른 적 위의 파멸을 모두 이 적으로', '고른 적 파멸 이 적으로']],
    [/^이 적 장소에 붙이기$/, 'foeToPlace', () => ({}), ['이 적을 판에서 거두어 그 장소에 붙은 카드로', '이 적 장소에 붙이기']],
    [/^이 카드 적으로 출현$/, 'cardToFoe', () => ({}), ['장소에 붙은 이 카드를 그 장소의 적으로', '이 카드 적으로 출현']],
    [/^이 적 고른 자산에 붙이기$/, 'foeToAsset', () => ({}), ['이 적을 판에서 거두어 고른 자산에 붙은 카드로', '이 적 고른 자산에 붙이기']],
    [
      /^이 적 피해 = (\d+)(인원)?$/,
      'foeHurtSet',
      (found) => ({ count: Number(found[1]), per: Boolean(found[2]) }),
      ['이 적에 놓인 피해를 그 수로', '이 적 피해 = 3인원'],
    ],
    [/^이 적 무리 ([+-]\d+)$/, 'foeSwarm', (found) => ({ by: Number(found[1]) }), ['이 적의 무리 카드를 늘리거나 버림', '이 적 무리 -1']],
    [/^이 적 그림자 속으로$/, 'foeHide', () => ({}), ['이 적을 은폐 카드와 함께 다시 숨김', '이 적 그림자 속으로']],
    [/^내 열쇠 (모두|하나) 이 적에$/, 'keysToFoe', (found) => ({ all: found[1] === '모두' }), ['내 열쇠를 이 적 위에', '내 열쇠 하나 이 적에']],
    [/^이 적 열쇠 (모두|하나) 내게$/, 'keysFromFoe', (found) => ({ all: found[1] === '모두' }), ['이 적 위의 열쇠를 내게', '이 적 열쇠 하나 내게']],
    [
      /^따로 둔 카드 위협 영역에 (\S+)$/,
      'threatCard',
      (found) => ({ code: found[1] }),
      ['따로 둔(없으면 보유한) 그 카드를 내 위협 영역에', '따로 둔 카드 위협 영역에 04102'],
    ],
    [
      /^조우 덱 위 (\d+)(인원)?장 버려 적 출현 여기(?: 특성 (\S+))?(?: 카드 (\S+) 교전)?(?: \/ 없으면: (.+))?$/,
      'millFoes',
      (found) => ({ count: Number(found[1]), per: Boolean(found[2]), trait: found[3] || '', only: codesIn(found[4]), none: foeNone(found[5]) }),
      ['조우 덱 맨 위 n장을 버리고 그 가운데 맞는 적을 모두 이 장소에 출현', '조우 덱 위 3장 버려 적 출현 여기 특성 Witch'],
    ],
    [
      /^승점 더미의 (\S+) 모두 (출현 내 장소|출현 여기|뽑기)( 소진)?$/,
      'victoryBack',
      (found) => ({ codes: found[1].split('|'), draw: found[2] === '뽑기', here: found[2] === '출현 여기', spent: Boolean(found[3]) }),
      ['승점 더미의 그 적을 모두 되돌려 출현하거나 뽑음', '승점 더미의 11751 모두 출현 내 장소 소진'],
    ],
    [
      /^내 장소 (위|아래|왼쪽|오른쪽)쪽? 방벽 ([+-]\d+)$/,
      'barrierSide',
      (found) => ({ side: found[1], by: Number(found[2]) }),
      ['내 장소와 그쪽 옆 장소 사이의 방벽', '내 장소 왼쪽 방벽 +1'],
    ],
    [
      /^은폐 장소 조사자마다: (.+)$/,
      'eachAtMini',
      (found) => ({ effects: parseLinked(found[1]) }),
      ['은폐 카드가 있는 장소의 조사자마다', '은폐 장소 조사자마다: 이 적의 공격'],
    ],
    [
      /^이 장소 단서 ([+-]\d+)(인원)?$/,
      'placeCluesBy',
      (found) => ({ by: Number(found[1]), per: Boolean(found[2]) }),
      ['이 카드가 있는 장소의 단서', '이 장소 단서 -1'],
    ],
    [
      /^여기 자산 모두 소진(?: 특성 (\S+))?$/,
      'assetsSpent',
      (found) => ({ trait: found[1] || '' }),
      ['이 카드가 있는 장소의 자산을 모두 소진', '여기 자산 모두 소진 특성 Guest'],
    ],
    [
      /^내 카드 다음 정비에 준비 안 함$/,
      'stayDownMine',
      () => ({}),
      ['다음 정비 단계에 내 소진된 카드가 준비되지 않음', '내 카드 다음 정비에 준비 안 함'],
    ],
  );

  MORE_IF_CONDS.push(
    /* 뒤의 조건이 아닐 때(「판정 전투」가 아니면 …). */
    [/^아님 (.+)$/, (found) => ({ kind: 'inner', want: false, inner: readTable(IF_CONDS, found[1]) })],
    [/^이 적 그림자 속$/, () => ({ kind: 'selfHidden', want: true })],
    [/^내 장소 은폐 카드 있음$/, () => ({ kind: 'miniHere', want: true })],
    [/^여기 감염됨$/, () => ({ kind: 'hereInfested', want: true })],
    [/^손에 (\S+)$/, (found) => ({ kind: 'inHand', want: true, codes: found[1].split('|') })],
    [/^여기 적 카드 (\S+)$/, (found) => ({ kind: 'foeCardHere', want: true, codes: found[1].split('|') })],
  );
