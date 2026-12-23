  /* ── 조각 01_effects_world_zzzzzzrest.js — 「참고」로만 알리던 가라앉은 도시 · 사이드 시나리오 카드의 일 · 조건(실행 room/state 079999_zzzzzzzzzrest) ── */
  /* 12-23 망령 「손으로 남은거 못해본 것 다 해봐」. */
  EFFECTS.push(
    [
      /^물음 「([^」]+)」: (.+)$/,
      'askNamed',
      (found) => ({ ask: found[1], effects: parseLinked(found[2]) }),
      ['뒤의 일이 여는 고르기에 무엇을 고르는지 적어 주기', '물음 「덫을 놓을 장소」: 골라 장소: 그 장소 표시 +1'],
    ],
    [/^열린 판정 모두 올리기 막기$/, 'noCommitAll', () => ({}), ['지금 열린 판정에 누구도 카드를 올리지 못하게', '열린 판정 모두 올리기 막기']],
    [
      /^버려진 이 카드 다른 자산에 붙이기$/,
      'reattachSelf',
      () => ({}),
      ['버린 더미로 간 이 카드를 꺼내 내 다른(영구가 아닌) 자산에', '버려진 이 카드 다른 자산에 붙이기'],
    ],
    [
      /^조종 (\S+) 가진 다른 조사자도: (.+)$/,
      'othersWith',
      (found) => ({ codes: found[1].split('|'), effects: parseLinked(found[2]) }),
      ['그 카드를 조종하는 다른 조사자마다 차례로 같은 일(판정)', '조종 82021 가진 다른 조사자도: 판정 의지 4 그리고 실패하면 공포 +1'],
    ],
    [
      /^(피해|공포) \+(\d+) 먼저 카드 (\S+)$/,
      'hurtFirst',
      (found) => ({ take: found[1] === '피해' ? 'damage' : 'horror', by: Number(found[2]), codes: found[3].split('|') }),
      ['피해 · 공포를 내가 조종하는 그 카드가 먼저 받기', '공포 +1 먼저 카드 82021'],
    ],
    [
      /^서로 다른 능력 (\d+)개 게임 끝까지 \+(\d+)$/,
      'skillsUp',
      (found) => ({ count: Number(found[1]), by: Number(found[2]) }),
      ['고른 능력들이 게임이 끝날 때까지 오름', '서로 다른 능력 2개 게임 끝까지 +1'],
    ],
    [
      /^정예 아닌 적이나 재앙 하나 게임에서 빼기$/,
      'ceaseOne',
      () => ({}),
      ['판의 적(정예 빼고)이나 재앙 하나를 골라 없애기', '정예 아닌 적이나 재앙 하나 게임에서 빼기'],
    ],
    [
      /^내 (\S+) 토큰은 늘 (\S+)$/,
      'mineReadAs',
      (found) => ({ from: found[1], to: found[2] }),
      ['게임이 끝날 때까지 내 그 토큰을 다른 토큰으로', '내 elder_sign 토큰은 늘 auto_fail'],
    ],
    [
      /^카드 (\S+)에서 가장 먼 장소에 탑승물 (\S+)$/,
      'vehicleFar',
      (found) => ({ from: found[1], code: found[2] }),
      ['그 장소에서 가장 먼 장소에 탑승물을 놓기', '카드 85013에서 가장 먼 장소에 탑승물 89012'],
    ],
    [/^부상 (이동|조사|전투|활성화)$/, 'injure', (found) => ({ act: found[1] }), ['게임이 끝날 때까지 그 행동은 차례마다 한 번', '부상 이동']],
    [/^내 부상 차례 끝까지 무시$/, 'injuryFree', () => ({}), ['이번 차례에는 부상을 무시', '내 부상 차례 끝까지 무시']],
    [
      /^더미 (.+)에서 특성 (\S+) 나올 때까지 뽑기$/,
      'pileUntil',
      (found) => ({ name: found[1], traits: found[2].split('|') }),
      ['그 더미를 그 특성 카드가 나올 때까지 차례로 뽑기', '더미 실마리에서 특성 Suspect|Hideout 나올 때까지 뽑기'],
    ],
    [
      /^난이도 = 고른 적 (회피|전투)값( 피해 (\d+))?$/,
      'foeAsDifficulty',
      (found) => ({ key: found[1] === '회피' ? 'evade' : 'fight', damage: Number(found[3] || 0) }),
      ['열린 판정의 난이도를 고른 적의 값으로(피해 = 성공하면 그 적에게)', '난이도 = 고른 적 회피값 피해 1'],
    ],
    [/^손 칸 자산 골라 버리기$/, 'handAssetOut', () => ({}), ['손 칸을 쓰는 내 자산 하나를 골라 버리기', '손 칸 자산 골라 버리기']],
    [
      /^손의 이 카드 비용 내고 내기$/,
      'playHeld',
      () => ({}),
      ['손의 이 카드를 비용을 내고 플레이 영역에(판정 중에도)', '손의 이 카드 비용 내고 내기'],
    ],
    [
      /^버려진 이 카드 비용 내고 내기$/,
      'playFallen',
      () => ({}),
      ['버린 더미로 간 이 카드를 비용을 내고 플레이 영역에', '버려진 이 카드 비용 내고 내기'],
    ],
  );
  EFFECTS.push(
    [
      /^필요 주요사건 (\S+)$/,
      'needAgendaCode',
      (found) => ({ codes: found[1].split('|') }),
      ['지금 주요사건이 그 카드일 때만', '필요 주요사건 84046'],
    ],
    [
      /^필요 이 카드 단서 (\d+)$/,
      'needOwnClues',
      (found) => ({ count: Number(found[1]) }),
      ['이 카드 위에 단서가 그만큼 있을 때만', '필요 이 카드 단서 2'],
    ],
  );
  MORE_IF_CONDS.push(
    [/^그 일이 이 적 곁$/, () => ({ kind: 'nearThisFoe', want: true })],
    [/^카드 (\S+) 준비됨$/, (found) => ({ kind: 'codeReady', want: true, codes: found[1].split('|') })],
    [/^움직여 들어옴$/, () => ({ kind: 'steppedIn', want: true })],
    [/^같은 행동 잇달아$/, () => ({ kind: 'twinAct', want: true })],
    [/^그 행동 이 카드( 아님)?$/, (found) => ({ kind: 'actOfThis', want: !found[1] })],
    [/^고른 적 키워드 (\S+)$/, (found) => ({ kind: 'pickedWord', want: true, word: found[1] })],
  );
  WORLD_EVENTS.push('행동');
