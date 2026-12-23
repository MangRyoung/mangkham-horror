  /* ── 조각 01_effects_world_zzzyback.js — 주요사건 · 목적 뒷면의 남은 일(실행 room/state 079999_zzzzzyback) ── */
  /* 12-23 09:35 망령 「아직 손으로 하는 것 … 마저 하다」(뒷면). */
  EFFECTS.push(
    [
      /^기록 X (\S+) 모르면 (\d+)~(\d+) (.+?): (.+)$/,
      'recordX',
      (found) => ({ key: found[1], ask: { op: 'askX', from: Number(found[2]), to: Number(found[3]), what: found[4], text: found[5] } }),
      [
        '이어 둔 진행의 기록지에 적힌 수(캠페인 안내의 「칸/이름」)를 뒤의 일의 X 로, 모르면 사람이 고름',
        '기록 X campaign_notes/harbinger_alive 모르면 0~9 받은 피해: 고른 적 피해 X',
      ],
    ],
    [
      /^이름 적 놓인 피해 (\d+) (\S+)$/,
      'foeWounds',
      (found) => ({ count: Number(found[1]), codes: found[2].split('|') }),
      ['피해가 놓인 채 들어오는 적(출현할 장소를 고르는 중이어도 · 피해를 「준」 것은 아님)', '이름 적 놓인 피해 3 04062'],
    ],
    [
      /^필요 보급품 (\S+)( 여기)?$/,
      'needSupply',
      (found) => ({ name: found[1], here: Boolean(found[2]) }),
      ['진행의 기록지에 그 보급품이 있는 조사자만(「여기」면 같은 장소 누구든 · 진행을 이어 두지 않았으면 막지 않음)', '필요 보급품 쌍안경'],
    ],
    [
      /^고른 적 더미 (\S+) (위로|밑으로|에 섞기)$/,
      'foeToPile',
      (found) => ({ name: found[1], where: found[2] }),
      ['고른 적을 판에서 거둬 시나리오 더미로', '고른 적 더미 주요목적_밑 위로'],
    ],
  );
