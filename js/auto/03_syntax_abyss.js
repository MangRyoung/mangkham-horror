  /* ── 조각 03_syntax_abyss.js — 헴록 베일의 운명: 밑에서 뽑는 조우 덱(심연) · 특사 · 골짜기로 나온 뒤의 준비(실행 room/state 079999_abyss) ── */
  /* 12-23 03:34 망령 「시나리오 특수 기믹 있는거 그 외 있으면 정비 해두고」. */
  const pairsOf = (text) => text.split('|').map((pair) => pair.split('='));

  SYNTAX.push(
    [
      /^세팅: 조우 덱은 더미 (\S+) 밑에서$/,
      'step',
      (found) => ({ op: 'abyssDeck', name: found[1] }),
      ['조우 카드를 늘 그 더미 맨 밑에서 뽑고, 버리면 맨 위로', '세팅: 조우 덱은 더미 심연 밑에서'],
    ],
    [
      /^세팅: 첫 손 뒤: (.+)$/,
      'step',
      (found) => ({ op: 'afterOpening', does: found[1] }),
      ['모두 첫 손을 정한 뒤에 할 준비', '세팅: 첫 손 뒤: 더미 심연에 조사자 덱 5'],
    ],
    [
      /^세팅: 모두 조사자 카드 (\S+)(?:으)?로$/,
      'step',
      (found) => ({ op: 'swapAll', code: found[1] }),
      ['조사자 카드를 모두 그 카드로 바꾸기', '세팅: 모두 조사자 카드 10661로'],
    ],
    [
      /^세팅: 칸의 장소에 적 (\S+)$/,
      'step',
      (found) => ({ op: 'foesAtCells', foes: pairsOf(found[1]).map(([code, cell]) => [code, cell.split(',').map(Number)]) }),
      ['무작위로 놓인 장소에 칸으로 적 세우기', '세팅: 칸의 장소에 적 10662a=0,1|10663a=1,0'],
    ],
    [
      /^세팅: 특성 적 뒤집기 (\S+)$/,
      'step',
      (found) => ({ op: 'flipFoes', trait: found[1] }),
      ['그 특성의 적을 모두 다른 면으로', '세팅: 특성 적 뒤집기 Emissary'],
    ],
    [
      /^세팅: 특성 장소 모두 게임에서 빼기 (\S+?)(?: 적 남기기 (\S+))?$/,
      'step',
      (found) => ({ op: 'purgeLands', trait: found[1], keep: found[2] || '' }),
      [
        '그 특성의 장소를 게임에서 빼고 거기 있던 적 · 붙은 카드는 버리기(남길 적은 판 밖에)',
        '세팅: 특성 장소 모두 게임에서 빼기 Lair|Cave 적 남기기 Emissary',
      ],
    ],
    [
      /^세팅: 적 섞어 한 곳에 하나씩 (\S+) @ (\S+)$/,
      'step',
      (found) => ({ op: 'dealFoes', codes: found[1].split('|'), places: found[2].split('|') }),
      ['적을 섞어 적힌 장소마다 하나씩', '세팅: 적 섞어 한 곳에 하나씩 10663b|10664b @ 10705b|10712b'],
    ],
    [
      /^세팅: 남은 주민 나눠 (장소 밑에|빈 장소에) (\S+) 더하기 (\S+) 빼고 (\S+)$/,
      'step',
      (found) => ({
        op: 'dealResidents',
        under: found[1] === '장소 밑에',
        codes: found[2].split('|'),
        extra: found[3].split('|'),
        except: found[4].split('|'),
      }),
      ['남은 주민(적 면)과 적힌 카드를 섞어 고르게 나눠 놓기', '세팅: 남은 주민 나눠 장소 밑에 10693|10694 더하기 10692|10692 빼고 10706b'],
    ],
    [
      /^세팅: 줄 그은 주민 더미 (\S+)에 섞기 (\S+) 늘 (\S+)$/,
      'step',
      (found) => ({ op: 'crossedToPile', name: found[1], pairs: pairsOf(found[2]), always: found[3].split('|') }),
      ['기록지에서 줄을 그은 주민(과 늘 넣는 카드)을 더미에 섞기', '세팅: 줄 그은 주민 더미 심연에 섞기 leah=10694 늘 10693'],
    ],
    [
      /^세팅: 친한 주민 하나씩 (\d+) (\S+)$/,
      'step',
      (found) => ({ op: 'friendEach', least: Number(found[1]), pairs: pairsOf(found[2]) }),
      ['조사자마다 친밀도가 그만큼인 주민 하나를 골라 조종', '세팅: 친한 주민 하나씩 4 leah=10694|simeon=10695'],
    ],
    [
      /^세팅: 덱에서라도 맡기기 (\S+)( 칸 없이)?$/,
      'step',
      (found) => ({ op: 'giveFromDecks', code: found[1], to: (found[2] || '').trim() }),
      ['조사자 덱 · 손에 있어도 꺼내 맡길 조사자 고르기(이미 플레이 중이면 그대로)', '세팅: 덱에서라도 맡기기 10702 칸 없이'],
    ],
  );
