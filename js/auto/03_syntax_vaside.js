  /* ── 조각 03_syntax_vaside.js — 시나리오 도중의 막간(실행 room/state 079999_zzasides) ── */
  /* 12-23 02:00 망령 「시나리오 막간들도 이런 케이스들 다 검토해」: 뒷면의 「시나리오 막간 …을 읽습니다」가 판 위에 막간을 편다. 막간을 마친 뒤의 일은 「막간 뒤」 줄. */
  EFFECTS.push(
    [
      /^고른 적에 주머니 (\S+) 봉인(?: (\S+) 먼저)?$/,
      'sealOnFoe',
      (found) => ({ token: found[1], first: found[2] || '' }),
      ['주머니의 그 토큰을 고른 적에게 봉인(「먼저」 = 그 적이 판에 있으면 대신 그 적에게)', '고른 적에 주머니 skull 봉인 13083 먼저'],
    ],
    [
      /^따로 둔 특성 적 무작위 교전 (\S+)$/,
      'asideFoeOnMe',
      (found) => ({ trait: found[1] }),
      ['따로 둔 그 특성 적 하나를 나와 교전한 채로 — 뒤의 「고른 적」', '따로 둔 특성 적 무작위 교전 Cultist'],
    ],
  );
  SYNTAX.push(
    [
      /^세팅: 중간 막간 (\S+)$/,
      'step',
      (found) => ({ op: 'midInterlude', id: found[1] }),
      ['캠페인 안내의 그 시나리오 막간을 판 위에 편다', '세팅: 중간 막간 cast_a_light'],
    ],
    [
      /^세팅: 읽은 조사자: (.+)$/,
      'step',
      (found) => ({ op: 'readerDo', effects: parseLinked(found[1]) }),
      ['안내의 항목을 읽은 조사자가 하는 일(「막간 뒤 entry:8: …」)', '세팅: 읽은 조사자: 공포 -1'],
    ],
    [
      /^세팅: 놓인 카드 (\S+) (승점 더미로|게임에서 빼기)$/,
      'step',
      (found) => ({ op: 'storyAway', code: found[1], win: found[2] === '승점 더미로' }),
      ['장소에 놓였거나 조종 중인 그 이야기 자산을 거두기', '세팅: 놓인 카드 <카드> 승점 더미로'],
    ],
    [
      /^세팅: 모두 납치 특성 (\S+) @ 특성 (\S+) 더미 (\S+)$/,
      'step',
      (found) => ({ op: 'abductAll', trait: found[1], where: found[2], pile: found[3] }),
      ['그 특성 장소의 그 특성 이야기 자산과 그 더미의 카드를 모두 「납치된 카드」 더미로', '세팅: 모두 납치 특성 Suspect @ 특성 Arkham 더미 실마리'],
    ],
    [
      /^세팅: 납치된 카드 나누기 (\S+) (\d+)인원 @ (\S+)$/,
      'step',
      (found) => ({ op: 'abductedOut', enemy: found[1], count: Number(found[2]), place: found[3] }),
      ['납치된 카드를 섞어 그만큼은 그 적에 뒷면으로, 나머지는 그 장소 밑에', '세팅: 납치된 카드 나누기 73053b 1인원 @ 73052'],
    ],
    [
      /^세팅: 봉인 풀어 공포로 (\S+)$/,
      'step',
      (found) => ({ op: 'sealsToHorror', code: found[1] }),
      ['그 적에 봉인된 토큰을 풀고 그만큼 공포(자원 칸)로', '세팅: 봉인 풀어 공포로 13083'],
    ],
    [
      /^세팅: 조종하는 조사자 (\S+): (.+)$/,
      'step',
      (found) => ({ op: 'holderDo', code: found[1], effects: parseLinked(found[2]) }),
      ['그 카드를 조종하는 조사자가 하는 일(아무도 없으면 넘어감)', '세팅: 조종하는 조사자 13029: 단서 +1'],
    ],
    [
      /^막간 뒤 (\S+): (.+)$/,
      'afterAside',
      (found) => ({ id: found[1], does: found[2] }),
      ['시나리오 도중의 막간을 마친 뒤 하는 일(고른 답은 「[막간에서 X] 」)', '막간 뒤 raw_deal: [막간에서 accept] 게임에서 빼기 <카드>'],
    ],
  );
