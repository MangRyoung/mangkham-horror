  /* ── 조각 01_effects_world_zzzzzbars.js — 막는 규칙의 조건 · 일(능력 막기 · 쓰러지는 대신 · 방해물, 실행 room/state 079999_zzzzzzzbars) ── */
  EFFECTS.push(
    [/^이 적 남은 체력 1$/, 'foeToOne', () => ({}), ['이 적의 남은 체력이 1이 될 때까지 피해를 치유', '이 적 남은 체력 1']],
    [
      /^내 장소 붙은 카드 버리기 특성 (\S+)$/,
      'shedHere',
      (found) => ({ traits: found[1].split('|') }),
      ['내 장소에 붙은 그 특성 카드를 모두 버리기', '내 장소 붙은 카드 버리기 특성 Obstacle'],
    ],
  );
  MORE_IF_CONDS.push(
    [/^이 적 유일$/, () => ({ kind: 'uniqueFoe', want: true })],
    [/^이 적 유일 아님$/, () => ({ kind: 'uniqueFoe', want: false })],
    [/^조사자 쓰러짐 (\S+)$/, (found) => ({ kind: 'seatFell', want: true, codes: found[1].split('|') })],
    [/^여기 보급품 없음 (\S+)$/, (found) => ({ kind: 'supplyLacks', want: true, name: found[1] })],
  );
