  /* ── 조각 01_effects_world_zytally.js — 기호 토큰이 부르는 일: 장소에 토큰 놓기 · 손의 니알라토텝 하나 · 그림자 속 측근(실행 room/state 079999_zztally) ── */
  /* 12-23 09:35 망령 「뒷면과 토큰 몇 장이 남았어요. 마저 하다」. */
  EFFECTS.push(
    [
      /^(무작위|판정) 토큰 적 장소에 (\S+)$/,
      'tokenToFoePlace',
      (found) => ({ drawn: found[1] === '판정', codes: found[2].split('|') }),
      ['주머니의 무작위(또는 이 판정에 나온) 토큰을 그 적이 있는 장소에 — 표시가 있는 장소일 때만', '무작위 토큰 적 장소에 90023'],
    ],
    [
      /^손의 (\S+) 하나 공격하고 조우 덱에 섞기$/,
      'handStrikeOne',
      (found) => ({ codes: found[1].split('|') }),
      ['손에 숨긴 그 적 가운데 고른 하나가 나를 공격하고 조우 덱으로', '손의 06306|06307 하나 공격하고 조우 덱에 섞기'],
    ],
    [
      /^가까운 적의 공격 그림자까지 특성 (\S+)$/,
      'nearStrikeShade',
      (found) => ({ trait: found[1] }),
      ['가장 가까운 그 특성 적의 공격 — 그림자 속 적은 그 적의 은폐 카드가 있는 곳으로 잼', '가까운 적의 공격 그림자까지 특성 Coterie'],
    ],
  );
  MORE_IF_CONDS.push(
    [/^쓰러진 조사자 카드 (\S+)$/, (found) => ({ kind: 'seatCodeDown', want: true, codes: found[1].split('|') })],
    [/^내 장소 조사자 카드 (\S+)$/, (found) => ({ kind: 'seatCodeHere', want: true, codes: found[1].split('|') })],
  );
