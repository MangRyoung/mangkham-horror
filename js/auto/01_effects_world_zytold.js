  /* ── 조각 01_effects_world_zytold.js — 참조 카드의 토큰 글에 남아 있던 알림을 일로(실행 room/state 079999_zztold) ── */
  /* 12-23 03:34 망령 「시나리오 특수 기믹 있는거 그 외 있으면 정비 해두고」: 은폐 카드 다시 섞기 · 시나리오 더미가 삼키기 · 포식 주머니 · 정해진 조사자에게 · 조사자 카드의 파멸. */
  EFFECTS.push(
    [
      /^(미끼 놓고 )?내 장소( 와 이어진 곳)? 은폐 섞기$/,
      'mixMinis',
      (found) => ({ decoy: Boolean(found[1]), near: Boolean(found[2]) }),
      ['그 장소(들)의 은폐 카드를 가린 채 섞어 있던 자리에 다시', '내 장소 와 이어진 곳 은폐 섞기'],
    ],
    [
      /^올린 카드 모두 더미 (\S+) 위로$/,
      'committedToPile',
      (found) => ({ name: found[1] }),
      ['판정에 올린 카드를 버리지 않고 시나리오 더미로', '올린 카드 모두 더미 삼킨_카드 위로'],
    ],
    [
      /^손 (\d+)장까지 골라 더미 (\S+) 위로 장마다 판정 보정 \+1$/,
      'feedHand',
      (found) => ({ left: Number(found[1]), name: found[2] }),
      ['손 카드를 하나씩 골라 시나리오 더미로 — 한 장마다 이 판정 +1', '손 5장까지 골라 더미 삼킨_카드 위로 장마다 판정 보정 +1'],
    ],
    [
      /^토큰 (\S+) 포식 주머니로$/,
      'tokenToPrey',
      (found) => ({ token: found[1] }),
      ['혼돈 주머니의 그 토큰 하나를 포식 주머니로', '토큰 elder_thing 포식 주머니로'],
    ],
    [
      /^조사자 카드 (\S+) 조사자에게$/,
      'seatByCard',
      (found) => ({ codes: found[1].split('|') }),
      ['뒤의 일은 그 조사자가(「조사자 있음 …」과 함께)', '조사자 카드 01002|90001 조사자에게'],
    ],
    [
      /^조사자 카드 파멸 ([+-]\d+)$/,
      'seatDoom',
      (found) => ({ by: Number(found[1]) }),
      ['내 조사자 카드에 파멸(판의 파멸로 셈)', '조사자 카드 파멸 +1'],
    ],
  );
  MORE_IF_CONDS.push([/^조사자 있음 (\S+)$/, (found) => ({ kind: 'investigatorPlays', want: true, codes: found[1].split('|') })]);
