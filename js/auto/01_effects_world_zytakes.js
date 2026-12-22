  /* ── 조각 01_effects_world_zytakes.js — 필름 파탈: 봉인 옮기기 · 백작 부인 불러오기(실행 room/state 079999_zztakes) ── */
  EFFECTS.push(
    [
      /^이름 적 내 장소로 (\S+)( 준비)?( 치유)?$/,
      'foeToMe',
      (found) => ({ codes: found[1].split('|'), ready: Boolean(found[2]), heal: Boolean(found[3]) }),
      ['그 적을 내 장소로(판에 없으면 따로 둔 곳에서 꺼내서)', '이름 적 내 장소로 <카드> 준비'],
    ],
    [
      /^봉인 옮기기 (\S+) → (\S+) (\d+)개면 뒤집기$/,
      'sealAcross',
      (found) => ({ place: found[1], foe: found[2], count: Number(found[3]) }),
      ['장소의 표시 하나를 적에게 — 그만큼 모이면 표시를 치우고 뒤집기', '봉인 옮기기 72043 → 72044 4개면 뒤집기'],
    ],
    [
      /^조우 덱 위 (\d+)장에서 적 골라 사람 많은 곳에 출현$/,
      'topFoeCrowd',
      (found) => ({ count: Number(found[1]) }),
      ['맨 위 n장에서 적 하나를 골라 조사자가 가장 많은 장소에(덱은 섞음)', '조우 덱 위 6장에서 적 골라 사람 많은 곳에 출현'],
    ],
    [
      /^장소 밑에 자산 바치기 (\d+) (\S+)$/,
      'offerAssets',
      (found) => ({ left: Number(found[1]), place: found[2] }),
      ['손 · 플레이 영역의 이야기 아닌 자산을 n장까지 그 장소 밑에', '장소 밑에 자산 바치기 2 72028'],
    ],
    [/^자산 바치기 하나 (손|판) (\S+) (\S+)$/, 'offerOne', (found) => ({ from: found[1], ref: found[2], place: found[3] })],
    [/^조우 덱에서 꺼내 출현 (\S+) @ (\S+)$/, 'deckFoeAt', (found) => ({ code: found[1], place: found[2] })],
  );
  MORE_IF_CONDS.push([/^방금 카드 번호 (\S+)$/, (found) => ({ kind: 'eventCodeIs', want: true, codes: found[1].split('|') })]);
