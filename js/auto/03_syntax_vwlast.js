  /* ── 조각 03_syntax_vwlast.js — 「참고」로만 알리던 카드들의 줄(실행 room/state 079999_zzzzzzzzlast) ── */
  SYNTAX.push(
    [
      /^출현 고르기: 새 장소 더미 (\S+)$/,
      'spawnPick',
      (found) => ({ pick: '새 장소', trait: '', pile: found[1] }),
      ['출현 — 그 더미의 무작위 장소를 판에 놓고 거기에', '출현 고르기: 새 장소 더미 요스_장소'],
    ],
    [
      /^세팅: 따로 둔 적 하나 출현 (\S+) @ (\S+)$/,
      'step',
      (found) => ({ op: 'asideFoeAny', codes: found[1].split('|'), places: found[2].split('|') }),
      ['따로 둔 그 적들 가운데 무작위 하나를 출현', '세팅: 따로 둔 적 하나 출현 09627|09628 @ <장소>'],
    ],
  );
