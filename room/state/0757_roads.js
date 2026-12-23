  /* ── 조각 0757_roads.js — 안내서가 정한 판 전체의 길(「세팅: 판 길 …」) ── */
  /* 12-23 망령 「아직 손으로 하는 것 … 마저 하다」: 절망의 구렁 · 금단의 봉우리 · 헴록 저택처럼 장소에 연결 기호가 없는 시나리오에서는
     길이 하나도 없어 사냥꾼 · 순찰이 멈추고 판에 길도 안 그려졌다. 이웃 칸 · 위아래는 장의 「판 연결」(BOARD_LINKS)과 한 벌. */
  const noIcon = (place) => !(MKH.data.locationLinks(place.code) || []).some((side) => side.icon);

  /* 광기의 심장부: 가운데에서 뻗는 축(같은 줄의 옆 칸)과 가운데를 둘러싼 고리(같은 칸 차례의 옆 축 — 끝과 처음도 이어짐). */
  function spokeOrRing(place, other, link) {
    const hub = [place, other].find((one) => one.code === link.hub);
    if (hub) {
      return Math.abs(place.col - other.col) === 1;
    }
    const spokes = Math.abs(place.row - other.row);
    return spokes ? place.col === other.col && (spokes === 1 || spokes === link.spokes - 1) : Math.abs(place.col - other.col) === 1;
  }

  /* 바위에 새겨져 있나니: 선로가 있는 장소끼리는 선로가 맞물려야 이어진다. */
  function railsMeet(place, other) {
    if (!BOARD_LINKS['이웃 칸'](place, other)) {
      return false;
    }
    const [mine, theirs] = [place, other].map((one) => MKH.auto.rails(one.code));
    const way = Object.keys(FACING_STEPS).find((one) => {
      const [down, right] = FACING_STEPS[one];
      return other.row === place.row + down && other.col === place.col + right;
    });
    return !mine.length || !theirs.length || (mine.includes(way) && theirs.includes(RAIL_BACK[way]));
  }

  Object.assign(BOARD_LINKS, {
    '이웃 줄': (place, other) => Math.abs(place.row - other.row) === 1,
    '기호 없는 이웃 칸': (place, other) => BOARD_LINKS['이웃 칸'](place, other) && (noIcon(place) || noIcon(other)),
    '이웃 선로': railsMeet,
    '축과 고리': spokeOrRing,
  });

  function stepBoardRoads(table, step) {
    table.boardRoads = { how: step.how, hub: step.hub, spokes: 5 };
  }
  Object.assign(SETUP_STEPS, { boardRoads: stepBoardRoads });
