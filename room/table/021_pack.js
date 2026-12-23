  /* ── 조각 021_pack.js — 맵 칸에 판 놓기: 떠 있는 칸(현황판 · 확대 단추 · 더미 · 판정 칸)을 비켜 가장 크게 ── */
  /* 12-23 망령 「화면 개선 … 다 해봐」(가운데 판은 비는데 장소 카드가 작다): 전에는 현황판 폭만큼을 통째로 비우고 남은 폭에 맞췄다 —
     이제 장소마다 그린 자리를 재어, 떠 있는 칸과 하나도 안 겹치는 자리 가운데 가장 큰 배율 · 가장 가운데에 놓는다.
     12-15 15:50 「맵이 하나여도 기본적으로 저 9개 사이즈 정돈 유지」는 그대로: 3 × 3 판의 크기에서 PACK_MORE 배까지만(제 크기보다 작으면 제 크기까지) 키운다. */
  const PACK_MORE = 1.3;
  const PACK_LESS = 0.85;
  const PACK_ZOOM_STEP = 0.02;
  const PACK_STEP = 12;
  const PACK_EDGE = 10;
  const PACK_GAP = 6;
  const PACK_TIGHT = 0.7;
  const PACK_WORTH = 1.15;
  const FLOATING = '.bcorner, .zoombar, .boardpiles, .rtest';

  /* 요소의 자리를 맵 칸 안쪽 왼쪽 위에서 잰다. */
  function boxIn(element, origin) {
    const rect = element.getBoundingClientRect();
    return [rect.left - origin.left, rect.top - origin.top, rect.right - origin.left, rect.bottom - origin.top];
  }

  const joined = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
  const touches = (a, b, gap) => a[0] < b[2] + gap && b[0] < a[2] + gap && a[1] < b[3] + gap && b[1] < a[3] + gap;

  /* 맵 칸 위에 떠 있는 칸들. */
  function floatingBoxes(felt) {
    const inner = felt.getBoundingClientRect();
    const origin = { left: inner.left + felt.clientLeft, top: inner.top + felt.clientTop };
    return Array.from(felt.closest('.rboard').querySelectorAll(FLOATING))
      .filter((part) => part.getClientRects().length && getComputedStyle(part).position === 'absolute')
      .flatMap((part) => (part.classList.contains('many') ? Array.from(part.querySelectorAll('.tcard.pile, .boardscene')) : [part]))
      .map((part) => boxIn(part, origin));
  }

  /* 확대 단추 · 더미를 양옆으로 비켜 세운다(slim). 세로로 선 더미가 맵 칸보다 길면 여러 줄로(many — css). */
  function setSlim(frame, on) {
    const piles = frame.querySelector('.boardpiles');
    frame.classList.toggle('slim', on);
    if (piles) {
      const height = frame.querySelector('.felt').clientHeight;
      piles.classList.remove('many');
      piles.style.setProperty('--felt', height + 'px');
      piles.classList.toggle('many', on && !frame.classList.contains('testing') && piles.offsetHeight > height - 24);
    }
  }

  /* 장소마다 카드 · 말 · 적 · 딱지를 다 감싼 자리(판의 제 크기에서). */
  function placeBoxes(map) {
    const origin = map.getBoundingClientRect();
    return Array.from(map.querySelectorAll('.place')).map((spot) =>
      Array.from(spot.querySelectorAll('*'))
        .filter((part) => part.getClientRects().length)
        .reduce((box, part) => joined(box, boxIn(part, origin)), boxIn(spot, origin)),
    );
  }

  /* 그 배율의 판을 (x, y)에 놓으면 떠 있는 칸에 안 걸리나. */
  function clearAt(zoom, places, floats) {
    const cards = places.map((box) => box.map((edge) => edge * zoom));
    return (x, y) => !cards.some((box) => floats.some((part) => touches([box[0] + x, box[1] + y, box[2] + x, box[3] + y], part, PACK_GAP)));
  }

  /* 말이 움직이고 적이 나올 때마다 판이 커졌다 작아졌다 하지 않게: 판의 모양 · 칸 크기 · 떠 있는 칸의 꼴이 그대로고 전에 놓은 자리에 아직 안 걸리면 거기 그대로 둔다. */
  let lastPack = null;

  function packKey(felt, map) {
    const frame = felt.closest('.rboard');
    const folded = frame.querySelectorAll('.folded').length;
    return [map.style.width, map.style.height, felt.clientWidth, felt.clientHeight, frame.classList.contains('testing'), folded].join('/');
  }

  function stays(key, places, whole, floats, room) {
    if (!lastPack || lastPack.key !== key) {
      return false;
    }
    const { zoom, x, y } = lastPack;
    const inside = x + whole[0] * zoom >= 0 && y + whole[1] * zoom >= 0 && x + whole[2] * zoom <= room.width && y + whole[3] * zoom <= room.height;
    return inside && clearAt(zoom, places, floats)(x, y);
  }

  function putBoard(felt, map, { zoom, x, y }) {
    felt.classList.add('packed');
    map.style.zoom = zoom;
    map.style.margin = `${y / zoom}px 0 0 ${x / zoom}px`;
    return zoom;
  }

  /* 그 배율에서 아무것도 안 겹치는 자리 가운데 맵 칸 한가운데에 가장 가까운 곳(없으면 null). */
  function freeSpot(zoom, places, whole, floats, room) {
    const size = whole.map((edge) => edge * zoom);
    const [left, top] = [PACK_EDGE - size[0], PACK_EDGE - size[1]];
    const [right, bottom] = [room.width - PACK_EDGE - size[2], room.height - PACK_EDGE - size[3]];
    const center = { x: (left + right) / 2, y: (top + bottom) / 2 };
    const clear = clearAt(zoom, places, floats);
    let best = null;
    for (let y = top; y <= bottom; y += PACK_STEP) {
      for (let x = left; x <= right; x += PACK_STEP) {
        const away = Math.hypot(x - center.x, y - center.y);
        if ((!best || away < best.away) && clear(x, y)) {
          best = { x, y, away };
        }
      }
    }
    return best;
  }

  /* 가장 큰 배율부터 내려오며 처음으로 놓이는 곳. */
  function largestSpot(most, least, places, whole, floats, room) {
    for (let zoom = most; zoom >= least; zoom -= PACK_ZOOM_STEP) {
      const spot = freeSpot(zoom, places, whole, floats, room);
      if (spot) {
        return { zoom, x: spot.x, y: spot.y };
      }
    }
    return null;
  }

  /* 12-23 노트북 폭에서 판정 중이면 현황판과 판정 칸 사이에 판이 안 들어가 첫 장소가 통째로 덮였다 —
     그때와, 판이 눈에 띄게(PACK_WORTH 배) 커질 때만 현황판을 한 사람 한 줄로 납작하게(snug) 하고 다시 잰다. */
  function snugSpot(frame, felt, most, plain, places, whole, room, best) {
    const before = frame.className;
    frame.classList.add('snug');
    setSlim(frame, true);
    const least = best ? best.zoom * PACK_WORTH : plain * PACK_TIGHT;
    const spot = largestSpot(most, least, places, whole, floatingBoxes(felt), room);
    if (!spot && best) {
      frame.className = before;
    }
    setSlim(frame, Boolean(spot || (best && best.slim)));
    return spot ? { ...spot, slim: true, snug: true } : best;
  }

  /* 놓을 수 있으면 놓고 그 배율을, 아니면 0. plain = 칸 폭 · 높이에만 맞춘 배율.
     맵 칸이 낮아(보드 칸을 편 화면) 아래쪽의 확대 단추 · 더미가 판을 가리면 그 둘을 양옆으로 비켜 세우고(slim) 다시 재어 더 큰 쪽을 쓴다. */
  function packBoard(felt, plain) {
    const map = felt.querySelector('.mapbox');
    const frame = felt.closest('.rboard');
    const room = { width: felt.clientWidth, height: felt.clientHeight };
    const { columns, rows } = FIT_LEAST;
    const least = Math.min(room.width / (columns * MKH.locmap.CELL.width), room.height / (rows * MKH.locmap.CELL.height));
    const most = Math.min(FIT_GROW, Math.max(1, least * PACK_MORE));
    map.style.zoom = 1;
    const places = placeBoxes(map);
    const whole = places.reduce(joined);
    const key = packKey(felt, map);
    setSlim(frame, Boolean(lastPack && lastPack.slim));
    frame.classList.toggle('snug', Boolean(lastPack && lastPack.snug));
    if (stays(key, places, whole, floatingBoxes(felt), room)) {
      return putBoard(felt, map, lastPack);
    }
    frame.classList.remove('snug');
    setSlim(frame, false);
    let best = largestSpot(most, plain * PACK_LESS, places, whole, floatingBoxes(felt), room);
    if (!best || best.zoom < Math.min(1, most) - PACK_ZOOM_STEP) {
      setSlim(frame, true);
      const slim = largestSpot(most, best ? best.zoom + PACK_ZOOM_STEP : plain * PACK_LESS, places, whole, floatingBoxes(felt), room);
      setSlim(frame, Boolean(slim));
      best = slim ? { ...slim, slim: true } : best;
    }
    if (frame.classList.contains('testing')) {
      best = snugSpot(frame, felt, most, plain, places, whole, room, best);
    }
    lastPack = best && { key, ...best };
    if (best) {
      return putBoard(felt, map, best);
    }
    map.style.zoom = plain;
    return 0;
  }

