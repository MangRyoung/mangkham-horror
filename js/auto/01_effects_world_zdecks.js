  /* ── 조각 01_effects_world_zdecks.js — 덱 들여다보기 · 묶인 행동 · 만능으로 올리기(실행 room/state 079998_slide · 079999_zdecks) ── */
  /* 12-22 10:50 망령 「차례대로 전부」(조사자 카드 다시 훑기): 점술 · 비밀의 두루마리 · 앨리사 그레이엄 …, 「추가 행동은 이동에만」(탐사 일지 …). */
  EFFECTS.push(
    [
      /^(아무 덱|내 덱|조우 덱) (위|밑|위나 밑) (\d+)(인원)?장 보고 차례 정하기( 위나 밑으로)?(?: 버리기 (\d+)까지( 위험 정예 빼고)?)?(?: 손으로 (\d+)까지)?( 섞어도 됨)?(?: 밑으로 보내면 (\{.+?\}))?(?: 본 특성 (\S+)면 (.+))?$/,
      'deckLook',
      (found) => ({
        which: found[1],
        sides: found[2].split('나 '),
        count: Number(found[3]),
        per: Boolean(found[4]),
        ends: Boolean(found[5]),
        drop: Number(found[6]) || 0,
        safe: Boolean(found[7]),
        hand: Number(found[8]) || 0,
        mix: Boolean(found[9]),
        sink: found[10] ? parseLinked(found[10]) : null,
        sinkText: found[10] ? unwrapped(found[10]) : '',
        omen: found[11] ? { traits: found[11].split('|'), effects: parseLinked(found[12]) } : null,
      }),
      ['덱을 골라 몇 장을 보고 원하는 차례로(버리기 · 주인 손 · 맨 밑도)', '아무 덱 위 3장 보고 차례 정하기'],
    ],
    [
      /^조우 덱 위 (\d+)장과 같은 판의 카드 버리기( 정예 빼고)?$/,
      'twinPurge',
      (found) => ({ count: Number(found[1]), notElite: Boolean(found[2]) }),
      ['조우 덱 위 몇 장을 보고 그 가운데 하나와 같은 판의 카드를 버린 뒤 섞기', '조우 덱 위 9장과 같은 판의 카드 버리기 정예 빼고'],
    ],
    [
      /^손 카드 골라 만능으로 올리기$/,
      'commitWild',
      () => ({}),
      ['손의 약점 아닌 카드를 이 판정에 — 아이콘을 모두 만능으로', '손 카드 골라 만능으로 올리기'],
    ],
    [
      /^다음 전투 이어진 곳까지( 보복 없이)?( 정예 빼고)?$/,
      'farFight',
      (found) => ({ calm: Boolean(found[1]), notElite: Boolean(found[2]) }),
      ['이번 차례 다음 카드 전투는 이어진 장소의 적도 고를 수 있음', '다음 전투 이어진 곳까지'],
    ],
    [
      new RegExp('^묶인 행동 \\+(\\d+) (' + GRANT_WORDS + ')$'),
      'grantActs',
      (found) => Object.assign({ count: Number(found[1]) }, grantOf(found[2])),
      ['그 일에만 쓸 수 있는 행동을 더(행동 구슬 옆 딱지)', '묶인 행동 +1 이동|조사|회피'],
    ],
  );
