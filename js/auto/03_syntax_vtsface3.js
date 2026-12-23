  /* ── 조각 03_syntax_vtsface3.js — 진홍색 열쇠 · 헴록 베일 · 가라앉은 도시 뒷면의 일(실행 room/state 079999_zzzzzzface3) ── */
  /* 12-23 09:35 망령 「뒷면과 토큰 몇 장 … 마저 하다」. */
  const codesIn = (text) => (text || '').split('|').filter(Boolean);
  SYNTAX.push(
    [
      /^세팅: 은폐 카드 모두 옮기기 @ (\S+)$/,
      'step',
      (found) => ({ op: 'minisTo', places: codesIn(found[1]) }),
      ['판의 은폐 카드를 가린 채 모두 그 장소로', '세팅: 은폐 카드 모두 옮기기 @ 09517'],
    ],
    [
      /^세팅: 똑같은 적 섞기 (\S+)$/,
      'step',
      (found) => ({ op: 'twinFoes', codes: codesIn(found[1]) }),
      ['그 적을 준비 · 토큰과 붙은 카드 치우고, 따로 둔 똑같은 적을 같은 곳에 — 어느 쪽인지 섞음', '세팅: 똑같은 적 섞기 09606a|09607a'],
    ],
    [/^세팅: 적 단서만큼 치유$/, 'step', () => ({ op: 'cluesHeal' }), ['판의 적마다 단서를 모두 치우고 그만큼 피해 치유', '세팅: 적 단서만큼 치유']],
    [
      /^세팅: 적 밑에 모으기 (\S+) → (\S+)$/,
      'step',
      (found) => ({ op: 'foesUnder', trait: found[1], hosts: codesIn(found[2]) }),
      ['그 적과 같은 장소의 약점 아닌 특성 적을 뒤집어 그 적 밑에', '세팅: 적 밑에 모으기 Geist → 09679a'],
    ],
    [
      /^세팅: 그 장소 @ (\S+): (.+)$/,
      'step',
      (found) => ({ op: 'atPlace', places: codesIn(found[1]), effects: parseLinked(found[2]) }),
      ['그 장소에서 대표 조사자가 하는 카드 일(그 장소 … · 이 장소 …)', '세팅: 그 장소 @ 칸:1,1: 그 장소 뒤집기'],
    ],
    [
      /^세팅: 옆에 골라 출현 (\S+) @ (\S+)$/,
      'step',
      (found) => ({ op: 'spawnNear', codes: codesIn(found[1]), places: codesIn(found[2]) }),
      ['그 장소와 맞닿은 칸의 장소 하나를 골라 따로 둔 적 하나를', '세팅: 옆에 골라 출현 10602 @ 칸:0,2'],
    ],
    [
      /^세팅: 어디서든 적 출현 (\S+) @ (\S+)$/,
      'step',
      (found) => ({ op: 'spawnAnywhere', codes: codesIn(found[1]), places: codesIn(found[2]) }),
      ['판 안팎 어디서든 그 적을 찾아 피해 없이 그 장소에', '세팅: 어디서든 적 출현 10607b @ 10621'],
    ],
    [
      /^세팅: 어디서든 모아 (따로 두기|조우 덱에 섞기|게임에서 빼기) (\S+)$/,
      'step',
      (found) => ({ op: 'gatherCards', to: found[1], codes: codesIn(found[2]) }),
      ['판 안팎의 그 카드를 모두 찾아(판의 적은 토큰을 치우고) 그리로', '세팅: 어디서든 모아 조우 덱에 섞기 11745'],
    ],
    [
      /^세팅: 더미 (\S+) 둘레 깔기 (\S+): (\S+)$/,
      'step',
      (found) => ({
        op: 'layAround',
        name: found[1],
        places: codesIn(found[2]),
        cells: found[3].split('|').map((cell) => cell.split(',').map(Number)),
      }),
      ['더미 맨 위부터 그 장소에서 떨어진 칸(줄,칸)마다 한 장씩', '세팅: 더미 숲 둘레 깔기 10621: -1,-1|-1,0|-1,1'],
    ],
    [
      /^세팅: 줄에 놓기 (\S+) @ (-?\d+) 가운데 (-?\d+)$/,
      'step',
      (found) => ({ op: 'laneNear', code: found[1], row: Number(found[2]), col: Number(found[3]) }),
      ['준비 때의 그 줄에서 가운데 칸에 가장 가까운 빈 칸에(적-장소면 적 면으로)', '세팅: 줄에 놓기 10547 @ 0 가운데 1'],
    ],
    [
      /^세팅: 적 단서 나누기 (\S+) → (\S+) @ (\S+) 최대 (\d+)$/,
      'step',
      (found) => ({ op: 'foeCluesOut', from: codesIn(found[1]), trait: found[2], places: codesIn(found[3]), count: Number(found[4]) }),
      [
        '그 적의 단서를 n개까지 그 장소의 정예 아닌 특성 적에게(하나씩 고름), 단서가 있는 적은 교전을 풂',
        '세팅: 적 단서 나누기 11510 → Criminal @ 11504b 최대 2',
      ],
    ],
    [
      /^세팅: 조우 버린 더미 덱 밑으로(?: 더하기 (\S+))?$/,
      'step',
      (found) => ({ op: 'discardUnder', codes: codesIn(found[1]) }),
      ['(따로 둔 카드와) 조우 버린 더미를 섞어 조우 덱 맨 밑에', '세팅: 조우 버린 더미 덱 밑으로 더하기 11566'],
    ],
    [
      /^세팅: 따로 둔 특성 카드 (\S+) 무작위 (\d+)장 조우 덱에 섞기$/,
      'step',
      (found) => ({ op: 'asideTraitSome', trait: found[1], count: Number(found[2]) }),
      ['따로 둔 그 특성 카드 가운데 무작위 n장을 조우 덱에', '세팅: 따로 둔 특성 카드 Star_Spawn 무작위 1장 조우 덱에 섞기'],
    ],
    [
      /^세팅: 이웃으로 한 걸음 (\S+)$/,
      'step',
      (found) => ({ op: 'gridStep', codes: codesIn(found[1]) }),
      ['그 적을 가장 가까운 조사자 쪽으로 한 칸(이웃 칸은 모두 이어진 것으로)', '세팅: 이웃으로 한 걸음 11744'],
    ],
    [
      /^세팅: 공허로 두기 (\S+)$/,
      'step',
      (found) => ({ op: 'asideHollow', codes: codesIn(found[1]) }),
      ['따로 둔 그 카드를 모두의 공허로(주인은 조사자 모두)', '세팅: 공허로 두기 09692'],
    ],
  );
