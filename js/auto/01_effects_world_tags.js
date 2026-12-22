  /* ── 조각 01_effects_world_tags.js — 이름표 붙이기 · 한 장짜리 장치들의 일과 조건 ── */
  /* 12-22 10:50 망령 「차례대로 전부」(한 장짜리 장치). 실행은 room/state 079997_tags. 이름표의 띄어쓰기는 _ 로 적는다. */
  EFFECTS.push(
    [/^고른 적 이름표 (\S+)$/, 'foeTag', (found) => ({ tag: found[1] }), ['고른 적에 이름표 붙이기', '고른 적 이름표 납치범']],
    [/^그 장소 이름표 (\S+)$/, 'placeTag', (found) => ({ tag: found[1] }), ['고른 장소에 이름표 붙이기', '그 장소 이름표 목적지']],
    [
      /^덱 위 1장 버리고 같은 카드마다 고르기$/,
      'topOrTwin',
      () => ({}),
      ['덱 맨 위를 버리고 손 · 판의 같은 카드마다 공포 1이나 그 카드 버리기', '덱 위 1장 버리고 같은 카드마다 고르기'],
    ],
    [/^사본 버리기 (\w+)$/, 'copyDrop', (found) => ({ code: found[1] }), ['손이나 판의 그 카드 한 장 버리기', '사본 버리기 01088']],
  );

  MORE_IF_CONDS.push(
    [/^판정 순환$/, () => ({ kind: 'circle', want: true })],
    [/^여기 신기루 걷힘$/, () => ({ kind: 'mirageGone', want: true })],
    [/^그 적 적-장소$/, () => ({ kind: 'foeBody', want: true })],
    [/^떠난 장소 표시 있음$/, () => ({ kind: 'leftMarked', want: true })],
    [/^내 장소 이름표 (\S+)$/, (found) => ({ kind: 'tagSpot', want: true, tag: found[1] })],
    [/^이름표 장소 단서 없음 (\S+)$/, (found) => ({ kind: 'tagClean', want: true, tag: found[1] })],
  );
