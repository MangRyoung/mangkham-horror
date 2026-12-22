  /* ── 조각 03_syntax_prep.js — 캠페인 기록을 읽는 준비 줄(실행 room/state 0771_prep) ── */
  /* 12-23 03:34 망령 「시나리오 특수 기믹 있는거 그 외 있으면 정비 해두고」: 알림 글로만 남아 있던 준비를 탁자가 한다. */
  SYNTAX.push(
    [
      /^세팅: 시작 손 무작위 버리기 (\d+)$/,
      'step',
      (found) => ({ op: 'openingToll', count: Number(found[1]) }),
      ['멀리건을 마치면 시작 손에서 무작위로 버리기', '세팅: 시작 손 무작위 버리기 2'],
    ],
    [
      /^세팅: 첫 차례 행동 \+(\d+)$/,
      'step',
      (found) => ({ op: 'firstTurn', by: Number(found[1]) }),
      ['조사자마다 첫 차례에 행동을 더', '세팅: 첫 차례 행동 +1'],
    ],
    [
      /^세팅: 용기 카드 (\d+)$/,
      'step',
      (found) => ({ op: 'courage', sanity: Number(found[1]) }),
      ['조사자마다 덱 맨 위 카드를 뒷면으로 — 그만큼 정신력이 있는 자산', '세팅: 용기 카드 2'],
    ],
    [
      /^세팅: 대표 조사자 자산 (\S+)$/,
      'step',
      (found) => ({ op: 'leadAsset', code: found[1] }),
      ['따로 둔 이야기 자산을 대표 조사자가 조종', '세팅: 대표 조사자 자산 06080'],
    ],
    [
      /^세팅: 기록지 카드 맡기기 (\S+) (\S+)$/,
      'step',
      (found) => ({ op: 'notedGive', section: found[1], codes: found[2].split('|') }),
      ['기록지의 그 칸에 적힌 카드를 꺼내 누구에게 줄지 고르기', '세팅: 기록지 카드 맡기기 artifacts_earned 11552|11582'],
    ],
    [
      /^세팅: 기록지 카드 따로 두기 (\S+)$/,
      'step',
      (found) => ({ op: 'notedAside', section: found[1] }),
      ['기록지의 표시 칸에서 고른 카드를 따로 둠', '세팅: 기록지 카드 따로 두기 possible_suspects'],
    ],
    [
      /^세팅: 기록지 장소 범람 (\S+)$/,
      'step',
      (found) => ({ op: 'notedFlood', section: found[1] }),
      ['기록지의 그 칸에 적힌 장소마다 범람 한 단계', '세팅: 기록지 장소 범람 flooded_neighborhoods'],
    ],
    [
      /^세팅: 기록된 조사자 이동 (\S+)(?: 단서 (\d+))?: (.+)$/,
      'step',
      (found) => ({ op: 'notedSeats', places: found[1].split('|'), clues: Number(found[2]) || 0, word: found[3] }),
      ['기록지에 이름과 그 말이 함께 적힌 조사자만 그 장소에서(장소에 단서 더하기)', '세팅: 기록된 조사자 이동 06214 단서 2: 납치당했다'],
    ],
    [
      /^세팅: 기록된 피해 (\S+): (.+)$/,
      'step',
      (found) => ({ op: 'notedHurt', codes: found[1].split('|'), word: found[2] }),
      ['기록지의 그 줄에 적힌 수만큼 피해를 입은 채 나오는 적', '세팅: 기록된 피해 04062: 발루시아의 선봉장'],
    ],
    [
      /^세팅: 기록된 카드 승점 더미로: (.+)$/,
      'step',
      (found) => ({ op: 'notedVengeance', word: found[1] }),
      ['기록지의 그 줄 괄호 안에 적힌 복수 카드를 승점 더미로', '세팅: 기록된 카드 승점 더미로: 밀림이 지켜본다'],
    ],
    [
      /^세팅: 적 흩어 놓기 (\S+) (\S+) @ (\S+)$/,
      'step',
      (found) => ({ op: 'scatterFoes', count: found[1], codes: found[2].split('|'), places: found[3].split('|') }),
      ['적힌 적을 섞어 그 수만큼 서로 다른 장소에', '세팅: 적 흩어 놓기 인원 12188|12188 @ 12183|12184'],
    ],
    [/^세팅: 경보 이어 가기$/, 'step', () => ({ op: 'alarmCarry' }), ['앞 부를 끝낼 때의 경보로 시작', '세팅: 경보 이어 가기']],
    [
      /^세팅: 봉인 나누기 (\S+) (\S+)$/,
      'step',
      (found) => ({ op: 'sealShare', placed: found[1], held: found[2] }),
      ['기록지의 배치한(활성) · 회수한(휴면) 봉인을 조사자에게 차례로', '세팅: 봉인 나누기 seals_placed seals_recovered'],
    ],
    [
      /^세팅: 덱에 있으면 물어 내기 (\S+)( 칸 없이)?$/,
      'step',
      (found) => ({ op: 'deckPlayAsk', code: found[1], slotless: Boolean(found[2]) }),
      ['그 카드가 덱에 있는 조사자에게 플레이 영역에 둘지 묻기', '세팅: 덱에 있으면 물어 내기 09762 칸 없이'],
    ],
  );
