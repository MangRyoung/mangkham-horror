  /* ── 조각 01_effects_world_tokens.js — 일의 표에 더하는 줄: 참조 카드 기호 토큰이 하는 일(12-22 망령 「차례대로 전부」) ── */
  /* 실행은 room/state/079993_tokens.js. 때는 「토큰 (실패|공개|성공|판정뒤|실패뒤) (앞|뒤) <토큰>: 일 …」. */
  EFFECTS.push(
    [
      /^올린 카드 취소( 능력만)?$/,
      'muteCommitted',
      (found) => ({ skillOnly: Boolean(found[1]) }),
      ['이 판정에 올린 카드의 아이콘과 효과를 없애기', '올린 카드 취소 능력만'],
    ],
    [/^이 판정 능력 보너스 무시$/, 'plainSkill', () => ({}), ['이 판정에서는 카드에 적힌 능력치만', '이 판정 능력 보너스 무시']],
    [/^모든 주요사건 파멸 \+(\d+)$/, 'allAgendaDoom', (found) => ({ count: Number(found[1]) }), ['주요사건 덱마다 파멸', '모든 주요사건 파멸 +1']],
    [
      /^이 판정 (?:피해|단서) (없음|-\d+)$/,
      'testLess',
      (found) => ({ none: found[1] === '없음', by: Math.abs(Number(found[1])) || 0 }),
      ['이 판정이 성공해도 피해(단서)가 그만큼 적음', '이 판정 피해 -1'],
    ],
    [
      /^(왼쪽|오른쪽) 장소로 이동$/,
      'moveCol',
      (found) => ({ by: found[1] === '오른쪽' ? 1 : -1 }),
      ['바로 옆 칸의 장소로 이동', '오른쪽 장소로 이동'],
    ],
    [/^고른 자산 내 장소에 놓기$/, 'assetDown', () => ({}), ['고른 자산을 내 장소에 내려놓기(조종하지 않음)', '고른 자산 내 장소에 놓기']],
    [/^광차 한 칸$/, 'cartOnce', () => ({}), ['광차를 바라보는 쪽으로 한 칸', '광차 한 칸']],
    [
      /^승점 더미의 적 골라 조우 덱에 섞기( 정예 빼고)?$/,
      'victoryFoeBack',
      (found) => ({ plain: Boolean(found[1]) }),
      ['승점 더미의 적 하나를 골라 조우 덱에 섞기', '승점 더미의 적 골라 조우 덱에 섞기 정예 빼고'],
    ],
    [
      /^조우 덱 버려 장소 놓고 이동$/,
      'digPlace',
      () => ({}),
      ['장소가 나올 때까지 조우 덱을 버리고, 내 장소 옆에 놓아 그리로 이동', '조우 덱 버려 장소 놓고 이동'],
    ],
    [
      /^조우 버린 더미 (맨 위|맨 아래|골라)(?: (재앙|적))?(?: (특성|카드) (\S+))? (뽑기|위협 영역에|승점 더미로|게임에서 빼기|더미 (\S+)에 섞기)(?: \/ 없으면: (.+))?$/,
      'pileCard',
      (found) => ({
        end: found[1],
        type: found[2] ? { 재앙: 'treachery', 적: 'enemy' }[found[2]] : '',
        by: found[3] || '',
        words: found[4] ? found[4].split('|') : [],
        to: found[6] ? '더미' : found[5],
        name: found[6] || '',
        none: found[7] ? parseLinked(found[7]) : [],
      }),
      ['조우 버린 더미에서 맞는 카드 한 장을', '조우 버린 더미 맨 위 재앙 특성 Hex 뽑기'],
    ],
    [
      /^조우 덱 맨 위 더미 (\S+)에 섞기$/,
      'topToPile',
      (found) => ({ name: found[1] }),
      ['조우 덱 맨 위 카드를 시나리오 더미에 섞기', '조우 덱 맨 위 더미 실마리에 섞기'],
    ],
    [
      /^카드 (토큰|파멸|피해) (\S+) ([+-]\d+)(인원)?(\+\d+)?$/,
      'cardTokens',
      (found) => ({
        kind: { 토큰: 'tokens', 파멸: 'doom', 피해: 'damage' }[found[1]],
        codes: found[2].split('|'),
        by: Number(found[3]),
        per: Boolean(found[4]),
        more: Number(found[5]) || 0,
      }),
      ['판에 있는 그 카드 위의 토큰 · 파멸 · 피해(「+2인원+2」 = 조사자마다 2, 거기에 2 더)', '카드 토큰 10651 +1'],
    ],
    [
      /^직접 (피해|공포) (\d+)$/,
      'directHit',
      (found) => ({ take: TAKE_KEYS[found[1]], count: Number(found[2]) }),
      ['자산이 대신 받을 수 없는 피해 · 공포', '직접 피해 1'],
    ],
    [/^내 열쇠 하나 내려놓기$/, 'keyDownOne', () => ({}), ['가진 열쇠 하나를 골라 내 장소에', '내 열쇠 하나 내려놓기']],
    [/^내 장소 범람 올리기$/, 'myFloodUp', () => ({}), ['내 장소의 범람 한 단계', '내 장소 범람 올리기']],
    [
      /^더미 (\S+) 무작위 하나 (?:더미 (\S+)|(조우 덱))에 섞기$/,
      'pileAcross',
      (found) => ({ name: found[1], to: found[2] || '' }),
      ['시나리오 더미의 카드 하나를 보지 않고 다른 더미나 조우 덱에', '더미 괴물 무작위 하나 더미 주요목적_밑에 섞기'],
    ],
    [/^고른 적 순찰$/, 'pickedPatrol', () => ({}), ['고른 적이 지금 순찰대로 한 칸', '고른 적 순찰']],
    [/^고른 적 단서 모두 없애기$/, 'pickedCluesGone', () => ({}), ['고른 적 위의 단서를 모두 더미로', '고른 적 단서 모두 없애기']],
    [
      /^고른 적 파멸 모두 주요사건으로$/,
      'pickedDoomUp',
      () => ({}),
      ['고른 적의 파멸을 모두 지금 주요사건으로 옮기기', '고른 적 파멸 모두 주요사건으로'],
    ],
    [
      /^조우 덱 위 (\d+)장 버려 적 하나 골라 내게 특성 (\S+)( 공격)?$/,
      'millOne',
      (found) => ({ count: Number(found[1]), trait: found[2], strike: Boolean(found[3]) }),
      ['조우 덱 위 n장을 버리고 그 가운데 적 하나를 골라 나와 교전한 채 출현', '조우 덱 위 6장 버려 적 하나 골라 내게 특성 Criminal 공격'],
    ],
    [
      /^지금 (주요사건|주요목적) 자원 ([+-]\d+)(인원)?$/,
      'threadRes',
      (found) => ({ kind: 'res', deck: found[1] === '주요사건' ? 'agenda' : 'act', by: Number(found[2]), per: Boolean(found[3]) }),
      ['그 장 위의 자원', '지금 주요목적 자원 +1'],
    ],
  );

  /* 조건에 더하는 줄 — 지금(방금) 판정의 적 · 모자란 만큼 · 교전한 적. */
  MORE_IF_CONDS.push(
    [/^판정 대상 (특성|카드) (\S+)$/, (found) => ({ kind: 'testFoeIs', by: found[1], words: found[2].split('|'), want: true })],
    [
      /^판정 대상 (적|정예|정예 아님|파멸 있음|단서 있음|준비됨|무리|순찰|사냥꾼|보복|유일)$/,
      (found) => ({ kind: 'testFoeState', word: found[1], want: true }),
    ],
    [/^실패 차이 (\d+) 이상$/, (found) => ({ kind: 'testShort', count: Number(found[1]), want: true })],
    [/^교전 적 특성 (\S+)$/, (found) => ({ kind: 'engagedTrait', traits: found[1].split('|'), want: true })],
    [/^교전 적 정예$/, () => ({ kind: 'engagedElite', want: true })],
    [/^판정 전투 또는 회피$/, () => ({ kind: 'foeTest', want: true })],
    [/^내 장소 파멸 적 있음$/, () => ({ kind: 'doomFoeHere', want: true })],
    [/^내 장소 유령 있음$/, () => ({ kind: 'hauntHere', want: true })],
  );

