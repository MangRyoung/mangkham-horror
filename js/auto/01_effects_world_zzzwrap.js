  /* ── 조각 01_effects_world_zzzwrap.js — 크툴루 판(아컴에 닥친 파멸 2부) · 한겨울 축하연의 남은 일(실행 room/state 079999_zzzzzwrap) ── */
  /* 12-23 09:35 망령 「아직 손으로 하는 것 … 마저 하다」. */
  EFFECTS.push(
    [
      /^(여기|고른 적에서 가까운) 조사자에게 (.+)$/,
      'seatNearFoe',
      (found) => ({ from: found[1], effects: parseLinked(found[2]) }),
      ['이 카드의 장소에 선 · 고른 적에게 가장 가까운 조사자(여럿이면 고름)에게', '고른 적에서 가까운 조사자에게 공포 +1'],
    ],
    [
      /^고른 적에서 가까운 장소 특성 (\S+): (.+)$/,
      'placeFrom',
      (found) => ({ trait: found[1], effects: parseLinked(found[2]) }),
      ['고른 적에게 가장 가까운 그 특성 장소(여럿이면 고름)에 「그 장소 …」 일들을', '고른 적에서 가까운 장소 특성 Rooftop: 그 장소 표시 +1'],
    ],
    [
      /^하나라도 실패하면: (.+)$/,
      'anyFailed',
      (found) => ({ effects: parseLinked(found[1]) }),
      ['바로 앞의 「조사자마다 판정」을 모두 마친 뒤 한 사람이라도 실패했으면', '하나라도 실패하면: 더미 크툴루에서 조우 카드 뽑기'],
    ],
    [
      /^이 카드 더미 (\S+)에 버린 카드와 섞기$/,
      'selfIntoPile',
      (found) => ({ name: found[1] }),
      ['이 카드와 그 더미의 버린 카드를 더미에 섞기', '이 카드 더미 크툴루에 버린 카드와 섞기'],
    ],
    [
      /^승점 더미 적 골라 되돌리기 (\S+) @ (\S+)$/,
      'scoredBack',
      (found) => ({ codes: found[1].split('|'), at: found[2].split('|') }),
      ['승점 더미의 그 적 하나를 골라 적힌 면으로 되돌려 놓기', '승점 더미 적 골라 되돌리기 11702b|11703b|11704b @ 11701'],
    ],
    [
      /^차례로 따로 둔 자산 하나씩 특성 (\S+)$/,
      'asideRound',
      (found) => ({ trait: found[1] }),
      ['조사자마다 차례로 따로 둔 자산 하나를 칸 없이 조종(안 받아도 됨)', '차례로 따로 둔 자산 하나씩 특성 Ally'],
    ],
    [/^떠난 카드 매혹$/, 'goneCharmed', () => ({}), ['방금 판을 떠난 이 카드를 버린 더미 대신 뒤집어 내 장소에', '떠난 카드 매혹']],
    [/^방금 버린 조우 카드 뽑기$/, 'drawThrown', () => ({}), ['조우 버린 더미 맨 위 카드를 뽑기', '방금 버린 조우 카드 뽑기']],
  );

  MORE_IF_CONDS.push(
    [/^내 장소에 놓임 (\S+)$/, (found) => ({ kind: 'laidHere', want: true, codes: found[1].split('|') })],
    [/^장소 (\S+)에서 조종 (\S+)$/, (found) => ({ kind: 'heldAt', want: true, places: found[1].split('|'), codes: found[2].split('|') })],
  );
