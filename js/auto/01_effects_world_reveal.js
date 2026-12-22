  /* ── 조각 01_effects_world_reveal.js — 일의 표에 더하는 줄: 폭로 판정에서 「실패하면」 뒤에 하는 일 ── */
  /* 12-22 10:50 망령 「차례대로 전부」 — 판정만 열리고 실패 뒤가 손으로 남아 있던 재앙 142장. 실행은 room/state/079994_reveal_rest.js. */
  EFFECTS.push(
    [
      /^이 판정 올리기 막기$/,
      'testNoCommit',
      () => ({}),
      ['이 판정에 판정하는 조사자가 카드를 올리지 못함(다른 조사자는 올릴 수 있음)', '이 판정 올리기 막기'],
    ],
    [
      /^이 판정 아이콘 (빼기|모두 맞음)$/,
      'testIcons',
      (found) => ({ way: found[1] === '빼기' ? 'minus' : 'any' }),
      ['올린 맞는 아이콘을 더하는 대신 빼기 · 다른 능력 아이콘도 맞는 것으로(맞는 것과 만능은 2개로)', '이 판정 아이콘 모두 맞음'],
    ],
    [
      /^조우 덱 위 (.+?)장 (공개하고 섞기|버리기): (.+)$/,
      'encounterPeek',
      (found) => ({ count: found[1], drop: found[2] === '버리기', effects: parseLinked(found[3]) }),
      [
        '조우 덱 위 n장을 공개하고 섞거나 버린 뒤 「공개한 카드 …」를 보고 하는 일',
        '조우 덱 위 모자란 만큼장 버리기: 만약 공개한 카드 재앙 Curse: 직접 피해 1',
      ],
    ],
    [
      /^공개한 적 골라 뽑기 (\S+)$/,
      'peekDraw',
      (found) => ({ traits: found[1].split('|') }),
      ['공개한 카드 가운데 그 특성 적 하나를 골라 뽑기', '공개한 적 골라 뽑기 Byakhee'],
    ],
    [/^버린 더미 적의 공격$/, 'discardStrike', () => ({}), ['조우 버린 더미 맨 위의 적이 나를 공격', '버린 더미 적의 공격']],
    [
      /^손의 비용 (\d+) 이벤트와 자산 버리기$/,
      'dropByCost',
      (found) => ({ cost: Number(found[1]) }),
      ['인쇄 비용이 그 수인 이벤트 · 자산을 손에서 모두 버리기', '손의 비용 2 이벤트와 자산 버리기'],
    ],
    [/^손 비싼 카드 버리기$/, 'dropDear', () => ({}), ['손에서 인쇄 비용이 가장 높은 카드 하나 버리기', '손 비싼 카드 버리기']],
    [
      new RegExp(
        '^(.+?)번 적 골라( 고르게| 같은 적도)?(?: 곳 가까운 (\\S+))?(?: (여기|내 장소|이어진 곳까지|이어진 곳|어디든))?' +
          FOE_TAIL +
          ': (.+?)(?: / 없으면: (.+))?$',
      ),
      'foeTimes',
      (found) =>
        Object.assign(
          {
            count: found[1],
            again: (found[2] || '').trim(),
            near: found[3] ? found[3].split('|') : [],
            reach: found[4] || '',
            effects: parseLinked(found[8]),
            none: found[9] ? parseLinked(found[9]) : [],
          },
          foeFilter(found, 5),
        ),
      ['그 수만큼 서로 다른 적을 골라 「고른 적 …」(「고르게」 = 골고루 나눠서)', '모자란 만큼번 적 골라 특성 Cultist 파멸 없는: 고른 적 파멸 +1'],
    ],
    [
      /^고른 자산 더미 (\S+) (위로|밑으로|에 섞기)$/,
      'assetToPile',
      (found) => ({ name: found[1], where: found[2] }),
      ['고른 자산을 시나리오 더미로', '고른 자산 더미 심연 위로'],
    ],
    [
      /^손 (\d+)장 (골라|무작위) 더미 (\S+) (위로|밑으로|에 섞기)$/,
      'handToPile',
      (found) => ({ count: Number(found[1]), random: found[2] === '무작위', name: found[3], where: found[4] }),
      ['손 카드를 시나리오 더미로', '손 1장 골라 더미 심연 위로'],
    ],
    [
      /^조종 중인 (\S+) 뒤집어 (이어진 장소에|내 장소에|적 (\S+)에) 놓기$/,
      'heldFlipOff',
      (found) => ({ codes: found[1].split('|'), foe: found[3] ? found[3].split('|') : [], mine: found[2] === '내 장소에' }),
      ['누군가 조종하는 그 카드를 다른 면으로 뒤집어 이어진 장소나 판의 그 적에', '조종 중인 10610a|10611a 뒤집어 이어진 장소에 놓기'],
    ],
    [
      /^뽑은 피 봉인 최대 (\d+)$/,
      'sealDrawn',
      (found) => ({ most: Number(found[1]) }),
      ['이 판정에서 공개한 피 토큰을 내 조사자에 봉인', '뽑은 피 봉인 최대 3'],
    ],
    [
      /^특성 적 파멸 (\S+) 모아 (\S+)에(?: 없으면 \+(\d+))?$/,
      'gatherDoom',
      (found) => ({ trait: found[1], codes: found[2].split('|'), least: Number(found[3] || 0) }),
      ['그 특성 적의 파멸을 모두 그 적에게 옮기기(그 특성 적이 판에 없으면 +n)', '특성 적 파멸 Cultist 모아 05346에 없으면 +1'],
    ],
    [
      /^내 장소 단서 (.+?)개 옮기기 (\S+)( 조사자 없는)?(?: \/ 없으면: (.+))?$/,
      'clueAway',
      (found) => ({ count: found[1], trait: found[2], empty: Boolean(found[3]), none: found[4] ? parseLinked(found[4]) : [] }),
      ['내 장소의 단서를 하나씩 그 특성의 공개된 장소로 골라 옮기기', '내 장소 단서 모자란 만큼개 옮기기 Crime_Scene 조사자 없는 / 없으면: 공포 +2'],
    ],
    [
      /^덱에서 약점 찾아 뽑기 (\S+)$/,
      'findWeakness',
      (found) => ({ traits: found[1].split('|') }),
      ['내 덱에서 그 특성 약점을 골라 뽑고 덱을 섞기', '덱에서 약점 찾아 뽑기 Madness'],
    ],
    [
      /^따로 둔 조우 카드 뽑기 (\S+)( 있으면)?$/,
      'drawAside',
      (found) => ({ codes: found[1].split('|'), quiet: Boolean(found[2]) }),
      ['따로 둔 그 카드를 조우 카드처럼 뽑기', '따로 둔 조우 카드 뽑기 11606'],
    ],
    [/^내 장소 적-장소 면으로$/, 'myPlaceTurns', () => ({}), ['내 장소를 적-장소 면으로 뒤집기', '내 장소 적-장소 면으로']],
  );

  MORE_IF_CONDS.push(
    [
      /^공개한 카드 (적|재앙) (\S+)$/,
      (found) => ({ kind: 'peeked', want: true, type: found[1] === '적' ? 'enemy' : 'treachery', traits: found[2].split('|') }),
    ],
    [/^주요사건 없음$/, () => ({ kind: 'noAgenda', want: true })],
    [/^내 장소 적-장소$/, () => ({ kind: 'foePlace', want: true })],
    [/^내 장소 적 카드 (\S+)$/, (found) => ({ kind: 'foeByMe', want: true, codes: found[1].split('|') })],
    [/^내 장소 표시 (있음|없음)$/, (found) => ({ kind: 'markByMe', want: found[1] === '있음' })],
  );
