  /* ── 조각 01_effects_world_zzzzface3.js — 진홍색 열쇠 · 헴록 베일 뒷면에서 고르는 일(실행 room/state 079999_zzzzzzface3) ── */
  /* 12-23 09:35 망령 「뒷면과 토큰 몇 장 … 마저 하다」. */
  EFFECTS.push(
    [
      /^팀의 비싼 자산 버리고 X = 비용 (\S+): (.+)$/,
      'teamPricey',
      (found) => ({ trait: found[1], text: found[2] }),
      ['판의 그 특성 자산 가운데 인쇄 비용이 가장 높은 것을 버리고 그 비용을 X 로', '팀의 비싼 자산 버리고 X = 비용 Ally: 판정 의지 X'],
    ],
    [
      /^조종 카드 하나 희생 (\S+)$/,
      'sacrificeOne',
      (found) => ({ codes: found[1].split('|') }),
      ['누군가 조종하는 그 카드 하나를 골라 게임에서 빼고 기억해 둠', '조종 카드 하나 희생 10694|10695'],
    ],
    [/^그 장소 비우기$/, 'emptyThat', () => ({}), ['고른 장소의 토큰과 붙은 플레이어 카드를 모두 버리기', '모든 장소 특성 Bog: 그 장소 비우기']],
  );
  MORE_IF_CONDS.push([/^드러난 적 (\S+)$/, (found) => ({ kind: 'foeShown', want: true, codes: found[1].split('|') })]);
