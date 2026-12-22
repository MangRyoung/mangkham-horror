  /* ── 조각 03_syntax_vaside.js — 시나리오 도중의 막간(실행 room/state 079999_zzasides) ── */
  /* 12-23 02:00 망령 「시나리오 막간들도 이런 케이스들 다 검토해」: 뒷면의 「시나리오 막간 …을 읽습니다」가 판 위에 막간을 편다. 막간을 마친 뒤의 일은 「막간 뒤」 줄. */
  SYNTAX.push(
    [
      /^세팅: 중간 막간 (\S+)$/,
      'step',
      (found) => ({ op: 'midInterlude', id: found[1] }),
      ['캠페인 안내의 그 시나리오 막간을 판 위에 편다', '세팅: 중간 막간 cast_a_light'],
    ],
    [
      /^막간 뒤 (\S+): (.+)$/,
      'afterAside',
      (found) => ({ id: found[1], does: found[2] }),
      ['시나리오 도중의 막간을 마친 뒤 하는 일(고른 답은 「[막간에서 X] 」)', '막간 뒤 raw_deal: [막간에서 accept] 게임에서 빼기 <카드>'],
    ],
  );
