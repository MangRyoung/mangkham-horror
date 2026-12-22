/* 진홍색 열쇠의 세계지도: 지금 있는 곳 · 들른 곳 · 갈 수 있는 곳과 걸리는 시간 · 기밀문서 · 경과한 시간.
   12-23 02:01 망령 「진홍빛 열쇠 세계지도 탐사랑 게임 진행 북, 그리고 날짜 처리, 그에 관련된 시나리오 처리 되있어?」 · 02:10 「그래 그거 ui도 이쁘게 잘 해놓고」:
   자료는 data/atlas.json(tools/build_atlas.py), 진행은 기록지의 칸 둘 — run.book['09'].time(경과한 시간) · map({ here, visited, open, dossier, trips }).
   탁자의 판(room/table/045_atlas.js)과 캠페인 기록지(js/logbook.js)가 같이 쓴다. 누르는 것의 표시는 부르는 쪽이 준다(ways). */
MKH.atlas = (function () {
  const { escape, markup } = MKH.text;
  const CAMP = '09';
  const FOLDER = 'tskc';
  /* 기록지에 인쇄된 상태 보고서 — 그 칸에 표시하면 읽는다. 프사이 · 쎄타는 도시에서 적어 둔 칸(안쪽 표시 sr_psi_time · sr_theta_time). */
  const REPORTS = [
    ['alpha', 'α', '알파', 7],
    ['epsilon', 'ε', '입실론', 10],
    ['beta', 'β', '베타', 15],
    ['zeta', 'ζ', '제타', 20],
    ['gamma', 'γ', '감마', 24],
    ['omega', 'Ω', '오메가', 35],
    ['theta', 'Θ', '쎄타', 0],
    ['psi', 'ψ', '프사이', 0],
  ];
  const LAST = 35;
  const list = (value) => (Array.isArray(value) ? value : []);
  let data = null;
  let asked = null;

  function load() {
    asked =
      asked ||
      MKH.data.fetchJson('atlas').then(
        (made) => (data = made),
        (error) => {
          asked = null;
          throw error;
        },
      );
    return asked;
  }

  const ready = () => data;
  const place = (id) => (data && data.places[id]) || null;

  /* ── 형편 ── */
  /* 끝낸 막간 · 시나리오에 남은 안쪽 표시(읽은 상태 보고서 · 적어 둔 칸). */
  function marksOf(run) {
    return Object.assign({}, ...Object.values((run && run.log) || {}).map((entry) => entry.marks || {}));
  }

  function stateOf(run) {
    const book = ((run && run.book) || {})[CAMP] || {};
    const map = book.map || {};
    return {
      time: Number(book.time) || 0,
      here: map.here || (data ? data.start : 'london'),
      visited: list(map.visited),
      open: list(map.open),
      dossier: list(map.dossier),
      trips: list(map.trips),
      keys: book.keys || {},
      marks: marksOf(run),
    };
  }

  /* 막간 · 결말의 조건이 읽는 표시(js/guidestate.js place · visited · mark). */
  function guideMarks(book) {
    const map = (book || {}).map;
    return map ? { 'map/here': map.here || '', 'map/visited': list(map.visited), 'map/open': list(map.open), 'map/dossier': list(map.dossier) } : {};
  }

  function reports(state) {
    return REPORTS.map(([id, sign, name, at]) => ({
      id,
      sign,
      name,
      at: at || Number(state.marks['hidden/sr_' + id + '_time']) || 0,
      read: Boolean(state.marks['hidden/read_sr_' + id]),
    })).filter((report) => report.at);
  }

  /* 왜 못 멈추나(갈 수 있으면 ''). 붉은 테두리는 허가를 받아야, 들른 곳은 다시 못 멈춘다 — 지나가는 것은 된다. */
  function barred(state, id) {
    const spot = place(id);
    if (id === state.here) {
      return '지금 있는 곳이에요.';
    }
    if (state.visited.includes(id)) {
      return '이미 들른 곳이에요 — 다시 멈출 수는 없고 지나갈 수는 있어요.';
    }
    return spot.kind === 'locked' && !state.open.includes(id) ? '아직 허가받지 못한 곳이에요 — 지나갈 수는 있어요.' : '';
  }

  /* 숨은 곳(버뮤다 삼각지대)은 열리기 전에는 지도에 없다. */
  const shown = (state, id) => !place(id).hidden || state.open.includes(id) || state.visited.includes(id) || state.here === id;

  /* 지금 있는 곳에서 모든 곳까지 { id: { cost, from } }. 외전 도시는 멈추지 않고 지나가면 길을 나누지 않으므로(그 길 하나 = 시간 1) 들어갈 때 값이 없고, 거기 멈추면 1이다. */
  function routes(state) {
    const found = { [state.here]: { cost: 0, from: '' } };
    const waiting = [state.here];
    while (waiting.length) {
      waiting.sort((a, b) => found[a].cost - found[b].cost);
      const at = waiting.shift();
      const passed = at === state.here || place(at).kind !== 'side';
      place(at)
        .to.filter((next) => shown(state, next))
        .forEach((next) => {
          const cost = found[at].cost + (passed ? 1 : 0);
          if (!found[next] || cost < found[next].cost) {
            found[next] = { cost, from: at };
            waiting.push(next);
          }
        });
    }
    return found;
  }

  function wayTo(found, id) {
    const way = [];
    for (let at = id; at; at = (found[at] || {}).from) {
      way.unshift(at);
    }
    return way;
  }

  /* ── 고치기(기록지의 칸) ── */
  function openMap(run) {
    run.book = run.book || {};
    run.book[CAMP] = run.book[CAMP] || {};
    const book = run.book[CAMP];
    book.map = Object.assign({ here: data ? data.start : 'london', visited: [], open: [], dossier: [], trips: [] }, book.map);
    return book.map;
  }

  const added = (rows, id) => (rows.includes(id) ? rows : rows.concat(id));
  const without = (rows, id) => rows.filter((one) => one !== id);
  const flipped = (rows, id) => (rows.includes(id) ? without(rows, id) : added(rows, id));

  function arrive(map, id) {
    map.trips = map.trips.concat({ from: map.here, to: id });
    map.here = id;
    map.visited = added(map.visited, id);
  }

  /* 막간 · 이동의 줄(kind: map — js/guideeffects.js) 하나를 적는다. */
  const WRITES = {
    embark: arrive,
    unlock_location: (map, id) => (map.open = added(map.open, id)),
    lock_location: (map, id) => (map.open = without(map.open, id)),
    unlock_dossier: (map, id) => (map.dossier = added(map.dossier, id)),
  };

  function write(run, line) {
    if (WRITES[line.what]) {
      WRITES[line.what](openMap(run), line.value);
    }
  }

  /* 손으로 고치기 — 잘못 적었거나 앱 · 종이로 하던 진행을 옮길 때. */
  const EDITS = {
    here: (map, id) => (map.here = id),
    visited: (map, id) => (map.visited = flipped(map.visited, id)),
    open: (map, id) => (map.open = flipped(map.open, id)),
  };

  function edit(run, what, id) {
    EDITS[what](openMap(run), id);
  }

  /* ── 경과한 시간 ── 칸 서른다섯. more = 고른 곳까지 가면 더 채워질 칸. */
  function timeHtml(state, more, stepper) {
    const signs = {};
    reports(state).forEach((report) => (signs[report.at] = (signs[report.at] || []).concat(report)));
    const cells = Array.from({ length: Math.max(LAST, state.time) }, (_, index) => {
      const at = index + 1;
      const here = signs[at] || [];
      const word = here.map((report) => `상태 보고서 ${report.name}${report.read ? ' — 읽음' : ''}`).join(' · ');
      const kinds = [
        at <= state.time ? 'on' : at <= state.time + more ? 'soon' : '',
        here.length ? 'sign' : '',
        here.some((one) => one.read) ? 'read' : '',
      ];
      return `<i class="${kinds.filter(Boolean).join(' ')}"${word ? ` title="${at}칸 · ${word}"` : ''}>${here.map((report) => report.sign).join('')}</i>`;
    });
    return `<div class="attime"><b>경과한 시간 <em>${state.time}</em></b>${stepper || ''}<div class="atcells">${cells.join('')}</div></div>`;
  }

  /* 이번 이동으로 넘어설 상태 보고서들. */
  const crossing = (state, more) => reports(state).filter((report) => !report.read && report.at > state.time && report.at <= state.time + more);

  /* ── 지도 ── */
  const RADIUS = 13;

  /* 두 곳 사이의 길 하나. 지도의 두 끝(태평양)을 넘는 길은 양쪽에 한 번씩 그린다. */
  function roadPath(a, b) {
    const from = place(a);
    const to = place(b);
    const wrap = Math.abs(from.x - to.x) > data.world / 2 ? data.world * (from.x < to.x ? -1 : 1) : 0;
    const line = (x1, y1, x2, y2) => {
      const bend = Math.min(46, Math.hypot(x2 - x1, y2 - y1) * 0.09);
      return `M${x1},${y1}Q${Math.round((x1 + x2) / 2)},${Math.round((y1 + y2) / 2 - bend)} ${x2},${y2}`;
    };
    return line(from.x, from.y, to.x + wrap, to.y) + (wrap ? line(from.x - wrap, from.y, to.x, to.y) : '');
  }

  function roadsHtml(state) {
    const rows = Object.keys(data.places).flatMap((a) => place(a).to.map((b) => [a, b]));
    return rows
      .filter(([a, b]) => a < b && shown(state, a) && shown(state, b))
      .map(([a, b]) => `<path d="${roadPath(a, b)}"/>`)
      .join('');
  }

  const legs = (way) => way.slice(1).map((id, index) => `<path d="${roadPath(way[index], id)}"/>`);

  function pinHtml(state, id, found, picked, pressing) {
    const spot = place(id);
    const been = state.visited.includes(id);
    const here = id === state.here;
    const open = spot.kind !== 'locked' || state.open.includes(id);
    const kinds = ['atpin', open ? (spot.kind === 'side' ? 'side' : 'open') : 'shut', been ? 'been' : '', here ? 'here' : '', picked ? 'picked' : ''];
    const word = here ? '' : been ? '✓' : open && found[id] ? found[id].cost : '';
    const label = `<text class="name">${escape(spot.name)}</text>`;
    const mark = here ? '<path class="flag" d="M0,-34c9,0 15,6 15,14c0,9 -15,20 -15,20s-15,-11 -15,-20c0,-8 6,-14 15,-14z"/>' : '';
    return (
      `<g class="${kinds.filter(Boolean).join(' ')}" data-pin="${id}" transform="translate(${spot.x},${spot.y})" ${pressing(id)}><title>${escape(spot.name)} — ${escape(barred(state, id) || '시간 ' + found[id].cost)}</title>` +
      `<g class="pinin"><circle class="hit" r="24"/><circle class="dot" r="${RADIUS}"/>${mark}<text class="cost" y="6">${word}</text>${label}</g></g>`
    );
  }

  const ZOOM_BUTTONS =
    '<div class="atzoom"><button data-atzoom="in" title="확대" aria-label="확대">+</button><button data-atzoom="out" title="축소" aria-label="축소">−</button>' +
    '<button data-atzoom="whole" title="지도 전체 보기">전체</button></div>';

  function mapHtml(state, found, pick, pressing) {
    const [x, y, wide, high] = data.view;
    const words = data.words.map(([text, wx, wy, kind]) => `<text class="${kind}" x="${wx}" y="${wy}">${escape(text)}</text>`).join('');
    const ids = Object.keys(data.places).filter((id) => shown(state, id));
    /* 고른 곳 · 지금 있는 곳은 맨 위에 그린다. */
    ids.sort((a, b) => (a === pick || a === state.here) - (b === pick || b === state.here));
    const trail = state.trips.flatMap((trip) => (place(trip.from) && place(trip.to) ? legs([trip.from, trip.to]) : []));
    return (
      `<div class="atmap" data-aim="${pick || state.here}"><svg viewBox="${x} ${y} ${wide} ${high}" role="img" aria-label="세계지도"><path class="land" d="${data.land}"/><g class="words">${words}</g>` +
      `<g class="roads">${roadsHtml(state)}</g><g class="trail">${trail.join('')}</g><g class="way">${pick && found[pick] ? legs(wayTo(found, pick)).join('') : ''}</g>` +
      ids.map((id) => pinHtml(state, id, found, id === pick, pressing)).join('') +
      `</svg>${ZOOM_BUTTONS}</div>`
    );
  }

  /* ── 이름표 자리 ── */
  /* 12-23 망령 「화면 개선 … 다 해봐」: 유럽 도시 이름이 서로 겹쳐 읽히지 않았다. 확대한 만큼 자리를 다시 잡는다 —
     너무 가까운 핀은 서로 조금 밀어내고, 이름은 핀 둘레의 여덟 자리 가운데 다른 핀 · 이름과 안 겹치는 곳에 둔다. 어디에도 안 들어가면 감추고(더 확대하면 나온다) 가리키면 보인다. */
  const SIDES = {
    right: [RADIUS + 7, 8, 'start'],
    left: [-RADIUS - 7, 8, 'end'],
    low: [0, 36, 'middle'],
    high: [0, -20, 'middle'],
    lowRight: [8, 32, 'start'],
    lowLeft: [-8, 32, 'end'],
    highRight: [8, -17, 'start'],
    highLeft: [-8, -17, 'end'],
  };
  const NAME_UP = 18;
  const NAME_DOWN = 5;
  const PIN_GAP = 2 * RADIUS + 5;
  const STARTS_AT = { start: 0, middle: 0.5, end: 1 };
  const overlap = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));

  /* 지금 있는 곳의 깃발은 위로 솟아 있으니 그 위의 핀은 더 떨어진다. */
  const FLAG_GAP = 1.45;
  const gapOf = (a, b, gap) => ((a.here && b.y < a.y) || (b.here && a.y < b.y) ? gap * FLAG_GAP : gap);

  /* 핀이 서로 덮지 않게 반씩 민다(몇 번 되풀이하면 셋이 몰린 곳도 풀린다). */
  function spreadPins(pins, gap) {
    for (let round = 0; round < 12; round += 1) {
      pins.forEach((a, index) =>
        pins.slice(index + 1).forEach((b) => {
          const apart = Math.hypot(b.x - a.x, b.y - a.y) || 1;
          const push = (gapOf(a, b, gap) - apart) / 2;
          if (push > 0.2) {
            const [dx, dy] = [((b.x - a.x) / apart) * push, ((b.y - a.y) / apart) * push];
            Object.assign(a, { x: a.x - dx, y: a.y - dy });
            Object.assign(b, { x: b.x + dx, y: b.y + dy });
          }
        }),
      );
    }
  }

  function nameBox(pin, side, scale) {
    const [x, y, anchor] = SIDES[side];
    const left = pin.x + (x - pin.long * STARTS_AT[anchor]) * scale;
    return [left, pin.y + (y - NAME_UP) * scale, left + pin.long * scale, pin.y + (y + NAME_DOWN) * scale];
  }

  /* 그 자리가 얼마나 나쁜가 — 다른 핀 · 이름과 겹친 넓이 + 보이는 자리 밖으로 나간 넓이. */
  function crowding(box, taken, seen) {
    const area = (box[2] - box[0]) * (box[3] - box[1]);
    return taken.reduce((sum, one) => sum + overlap(box, one), 0) + (area - overlap(box, seen));
  }

  function putName(pin, side) {
    const [x, y, anchor] = SIDES[side];
    pin.side = side;
    pin.name.setAttribute('x', x);
    pin.name.setAttribute('y', y);
    pin.name.setAttribute('text-anchor', anchor);
  }

  function pinsOf(svg) {
    svg.pins =
      svg.pins ||
      Array.from(svg.querySelectorAll('.atpin')).map((node) => {
        const spot = place(node.dataset.pin);
        const name = node.querySelector('.name');
        const first = spot.low ? 'low' : spot.left ? 'left' : 'right';
        const here = node.classList.contains('here');
        const rank = here || node.classList.contains('picked') ? 0 : node.classList.contains('shut') ? 2 : 1;
        return { node, name, spot, first, here, rank, side: first, long: name.getComputedTextLength() };
      });
    return svg.pins;
  }

  /* 이름을 놓는 차례 — 먼저 놓은 이름이 자리를 차지하니, 감추는 이름이 생기면 다른 차례로도 놓아 보고 가장 적게 감추는 것을 쓴다. */
  const NAME_ORDERS = [() => 0, (a, b) => b.long - a.long, (a, b) => a.y - b.y, (a, b) => b.x - a.x];

  function placeNames(pins, scale, seen, dots, order) {
    const names = [];
    return [...pins]
      .sort((a, b) => a.rank - b.rank || order(a, b))
      .map((pin) => {
        const taken = dots.filter((_, index) => pins[index] !== pin).concat(names);
        const tries = [pin.side, pin.first, ...Object.keys(SIDES)].filter((side) => !pin.here || !side.startsWith('high'));
        const costs = tries.map((side) => crowding(nameBox(pin, side, scale), taken, seen));
        const least = Math.min(...costs);
        const side = tries[costs.findIndex((cost) => cost <= least + 0.5)];
        const box = nameBox(pin, side, scale);
        const hidden = pin.rank > 0 && least > (box[2] - box[0]) * (box[3] - box[1]) * 0.12;
        if (!hidden) {
          names.push(box);
        }
        return { pin, side, hidden };
      });
  }

  /* 보이는 자리 밖의 핀은 이름이 어차피 안 보이니 세지 않는다. */
  const hiddenIn = (rows, seen) =>
    rows.filter(({ pin, hidden }) => hidden && pin.x > seen[0] && pin.x < seen[2] && pin.y > seen[1] && pin.y < seen[3]).length;

  /* 지도 위의 확대 단추가 덮는 자리(지도 단위). */
  function buttonsBox(box) {
    const map = box.getBoundingClientRect();
    const buttons = box.querySelector('.atzoom').getBoundingClientRect();
    const unit = lens.wide / map.width;
    const [left, top] = [lens.x - lens.wide / 2, lens.y - (map.height * unit) / 2];
    return [
      left + (buttons.left - map.left) * unit,
      top + (buttons.top - map.top) * unit,
      left + (buttons.right - map.left) * unit,
      top + (buttons.bottom - map.top) * unit,
    ];
  }

  function layNames(box, scale, seen) {
    const svg = box.querySelector('svg');
    const pins = pinsOf(svg);
    pins.forEach((pin) => Object.assign(pin, { x: pin.spot.x, y: pin.spot.y }));
    spreadPins(pins, PIN_GAP * scale);
    const round = (RADIUS + 1) * scale;
    const dots = pins.map((pin) => [pin.x - round, pin.y - (pin.here ? 34 * scale : round), pin.x + round, pin.y + round]);
    dots.push(buttonsBox(box));
    let best = null;
    NAME_ORDERS.forEach((order) => {
      if (!best || hiddenIn(best, seen)) {
        const rows = placeNames(pins, scale, seen, dots, order);
        best = !best || hiddenIn(rows, seen) < hiddenIn(best, seen) ? rows : best;
      }
    });
    best.forEach(({ pin, side, hidden }) => {
      putName(pin, side);
      pin.node.classList.toggle('mute', hidden);
      pin.node.setAttribute('transform', `translate(${pin.x.toFixed(1)},${pin.y.toFixed(1)})`);
    });
  }

  /* ── 지도를 잡고 끌기 · 확대 ── */
  /* 12-23 04:48 망령 「지도는 잡고 드래그로 이동이나 줌 기능 있지?」: 끌기(마우스 · 손가락) · 휠 · 두 손가락 · − + 단추. 보이는 곳은 svg 의 viewBox 하나로 정한다.
     lens = { x, y(한가운데) · wide(보이는 너비 — 지도 단위) } 는 이 화면의 기억이라 다시 그려도 보던 자리 그대로다. */
  const ZOOM_MOST = 9;
  const ZOOM_STEP = 1.5;
  const DRAG_SLOP = 6;
  /* 확대해도 핀과 글자는 덜 커진다 — 몰려 있는 유럽이 벌어져 읽힌다. */
  const PIN_SCALE = { at: 0.72, power: 0.8, most: 1.35 };
  let lens = null;
  let aimed = '';

  const clamp = (value, low, high) => (low > high ? (low + high) / 2 : Math.min(high, Math.max(low, value)));

  function lensRange(box) {
    const [, , wide, high] = data.view;
    const shape = box.clientWidth / box.clientHeight;
    return { shape, whole: Math.max(wide, high * shape), filled: Math.min(wide, high * shape) };
  }

  function drawLens(box) {
    const [left, top, wide, high] = data.view;
    const { shape, whole } = lensRange(box);
    lens.wide = clamp(lens.wide, whole / ZOOM_MOST, whole);
    const tall = lens.wide / shape;
    lens.x = clamp(lens.x, left + lens.wide / 2, left + wide - lens.wide / 2);
    lens.y = clamp(lens.y, top + tall / 2, top + high - tall / 2);
    const svg = box.querySelector('svg');
    svg.setAttribute('viewBox', [lens.x - lens.wide / 2, lens.y - tall / 2, lens.wide, tall].join(' '));
    const pin = Math.min(PIN_SCALE.most, ((PIN_SCALE.at * lens.wide) / box.clientWidth) ** PIN_SCALE.power);
    svg.style.setProperty('--pin', pin.toFixed(3));
    layNames(box, pin, [lens.x - lens.wide / 2, lens.y - tall / 2, lens.x + lens.wide / 2, lens.y + tall / 2]);
    box.classList.toggle('near', lens.wide < lensRange(box).filled - 1);
  }

  /* 화면의 그 점(없으면 한가운데)을 그대로 두고 확대 · 축소. 더 바뀔 것이 없으면 false. */
  function zoomBy(box, times, point) {
    const rect = box.getBoundingClientRect();
    const { shape, whole } = lensRange(box);
    const wide = clamp(lens.wide / times, whole / ZOOM_MOST, whole);
    if (Math.abs(wide - lens.wide) < 0.5) {
      return false;
    }
    const across = point ? (point.x - rect.left) / rect.width - 0.5 : 0;
    const down = point ? (point.y - rect.top) / rect.height - 0.5 : 0;
    lens.x += across * (lens.wide - wide);
    lens.y += (down * (lens.wide - wide)) / shape;
    lens.wide = wide;
    drawLens(box);
    return true;
  }

  function slideBy(box, dx, dy) {
    const unit = lens.wide / box.getBoundingClientRect().width;
    lens.x -= dx * unit;
    lens.y -= dy * unit;
    drawLens(box);
  }

  /* 고른 곳(없으면 지금 있는 곳)이 바뀌었는데 보이는 자리 밖이면 그리로. */
  function aimLens(box, spot, id) {
    const tall = lens.wide / lensRange(box).shape;
    const outside = Math.abs(spot.x - lens.x) > lens.wide * 0.46 || Math.abs(spot.y - lens.y) > tall * 0.46;
    if (id !== aimed && outside) {
      Object.assign(lens, { x: spot.x, y: spot.y });
    }
    aimed = id;
  }

  const middle = (points) => ({
    x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
    y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
  });
  const spread = (points) => (points.length > 1 ? Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) : 0);

  /* 손가락(마우스)마다 자리를 적어 두고 한가운데가 옮겨 간 만큼 밀고, 두 손가락이 벌어진 만큼 키운다. 끌고 난 뒤의 눌림은 도시 고르기로 치지 않는다. */
  function holdMap(box) {
    const held = new Map();
    let moved = 0;
    const points = () => Array.from(held.values());
    const release = (event) => held.delete(event.pointerId);
    box.addEventListener('pointerdown', (event) => {
      moved = held.size ? DRAG_SLOP : 0;
      if (event.button || event.target.closest('.atzoom')) {
        return;
      }
      held.set(event.pointerId, { x: event.clientX, y: event.clientY });
    });
    box.addEventListener('pointermove', (event) => {
      if (!held.has(event.pointerId)) {
        return;
      }
      const before = points();
      const [from, apart] = [middle(before), spread(before)];
      const last = held.get(event.pointerId);
      moved += Math.hypot(event.clientX - last.x, event.clientY - last.y);
      held.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (moved < DRAG_SLOP) {
        return;
      }
      box.setPointerCapture(event.pointerId);
      const now = points();
      slideBy(box, middle(now).x - from.x, middle(now).y - from.y);
      if (apart) {
        zoomBy(box, spread(now) / apart, middle(now));
      }
    });
    ['pointerup', 'pointercancel'].forEach((name) => box.addEventListener(name, release));
    box.addEventListener(
      'click',
      (event) => {
        if (moved >= DRAG_SLOP) {
          event.stopPropagation();
          moved = 0;
        }
      },
      true,
    );
  }

  const ZOOMS = {
    in: (box) => zoomBy(box, ZOOM_STEP),
    out: (box) => zoomBy(box, 1 / ZOOM_STEP),
    whole: (box) => {
      lens.wide = lensRange(box).whole;
      drawLens(box);
    },
  };

  /* 다시 그린 뒤마다 부르는 쪽(탁자의 판 · 캠페인 기록지)이 부른다. */
  function settle(root) {
    const box = root.querySelector('.atmap');
    if (!box || !box.clientWidth || box.dataset.held) {
      return;
    }
    box.dataset.held = '1';
    const id = box.dataset.aim;
    const spot = place(id);
    lens = lens || { x: spot.x, y: spot.y, wide: lensRange(box).filled };
    aimLens(box, spot, id);
    drawLens(box);
    holdMap(box);
    /* 더 줄일 수 없으면 휠은 화면을 넘긴다. */
    box.addEventListener(
      'wheel',
      (event) => zoomBy(box, event.deltaY < 0 ? 1.18 : 1 / 1.18, { x: event.clientX, y: event.clientY }) && event.preventDefault(),
      {
        passive: false,
      },
    );
    box.querySelectorAll('[data-atzoom]').forEach((button) =>
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        ZOOMS[button.dataset.atzoom](box);
      }),
    );
  }

  /* ── 고른 도시 ── */
  const KIND_WORDS = { side: '외전', locked: '허가 필요' };

  function dossierHtml(state, spot) {
    const files = spot.dossier.filter((file) => !file.lock || state.dossier.includes(file.lock));
    return files.map((file) => `<div class="atfile"><b>${escape(file.title)}</b><p>${markup(file.text)}</p></div>`).join('');
  }

  function routeWord(found, id) {
    const between = wayTo(found, id).slice(1, -1);
    return between.length ? between.map((one) => place(one).name).join(' · ') + ' 지나서' : '바로 이어진 길';
  }

  /* 도시 한 곳의 쪽지. foot = 부르는 쪽의 단추(여행하기 · 손으로 고치기). */
  function placeHtml(state, found, id, foot = '') {
    const spot = place(id);
    const why = barred(state, id);
    const kind =
      KIND_WORDS[spot.kind] && !(spot.kind === 'locked' && (id === state.here || state.open.includes(id)))
        ? `<span class="attag k-${spot.kind}">${KIND_WORDS[spot.kind]}</span>`
        : '';
    const line = why || `시간 ${found[id].cost} · ${routeWord(found, id)}`;
    const files = dossierHtml(state, spot);
    return (
      `<section class="atplace"><header><b>${escape(spot.name)}</b>${kind}<small>${escape(spot.region)}</small></header>` +
      `<p class="atline">${escape(line)}</p>${foot}${files || '<p class="hint">아직 받은 기밀문서가 없어요.</p>'}</section>`
    );
  }

  /* 손으로 고치는 단추 셋(지금 있는 곳 · 들른 곳 · 여행 허가). pressing(무엇) = 누르는 표시. */
  function fixHtml(state, id, pressing) {
    const mark = (what, label, on) => `<button class="pick${on ? ' on' : ''}" ${pressing(what)}>${label}</button>`;
    const open = place(id).kind === 'locked' ? mark('open', '여행 허가', state.open.includes(id)) : '';
    return `<div class="chips atfix">${mark('here', '지금 있는 곳', state.here === id)}${mark('visited', '들른 곳', state.visited.includes(id))}${open}</div>`;
  }

  /* 갈 수 있는 곳을 걸리는 시간으로 묶어 — 휴대폰에서는 이 목록이 고르는 자리다. */
  function reachHtml(state, found, pick, pressing) {
    const ids = Object.keys(data.places).filter((id) => shown(state, id) && !barred(state, id) && found[id]);
    const costs = Array.from(new Set(ids.map((id) => found[id].cost))).sort((a, b) => a - b);
    const rows = costs.map((cost) => {
      const chips = ids
        .filter((id) => found[id].cost === cost)
        .map(
          (id) =>
            `<button class="pick${id === pick ? ' on' : ''}${place(id).kind === 'side' ? ' side' : ''}" ${pressing(id)}>${escape(place(id).name)}</button>`,
        );
      return `<div class="atrow"><b>시간 ${cost}</b><span>${chips.join('')}</span></div>`;
    });
    return `<section class="atreach">${rows.join('') || '<p class="hint">갈 수 있는 곳이 없어요.</p>'}</section>`;
  }

  /* 열쇠 → 카드 번호(안정 면 · 불안정 면), 안내 자료가 열쇠를 맡기는 사람 → 그 사람의 카드(이름). */
  const KEY_CARDS = {
    eye_of_ravens: ['09519a', '09519b'],
    last_blossom: ['09544a', '09544b'],
    weeping_lady: ['09565a', '09565b'],
    twisted_antiprism: ['09590a', '09590b'],
    sable_glass: ['09634a', '09634b'],
    light_of_pharos: ['09659a', '09659b'],
    shade_reaper: ['09680a', '09680b'],
    mirroring_blade: ['09768a', '09768b'],
    bale_engine: ['09769a', '09769b'],
    ruinous_chime: ['09770a', '09770b'],
    wellspring_of_fortune: ['88045', '88045b'],
  };
  const BEARERS = {
    ztsk_ece: '09584',
    ztsk_rgm: '09752',
    ztsk_chica: '09753',
    ztsk_watcher: '09754',
    ztsk_beast: '09755',
    ztsk_knight: '09756',
    ztsk_thorne: '09757',
    ztsk_desi: '09758',
    ztsk_amaranth: '09759',
    ztsk_niang: '09760',
  };
  const bearerCard = (code) => BEARERS[code] || code;

  const heldKeys = (state, names) =>
    Object.entries(state.keys)
      .filter(([, holder]) => holder)
      .map(([id, holder]) => `<span class="atkey"><i>${escape(names[id] || id)}</i>${escape(typeof holder === 'string' ? holder : '')}</span>`)
      .join('');

  return {
    CAMP,
    FOLDER,
    load,
    ready,
    place,
    stateOf,
    guideMarks,
    barred,
    routes,
    crossing,
    write,
    edit,
    timeHtml,
    mapHtml,
    placeHtml,
    fixHtml,
    reachHtml,
    KEY_CARDS,
    bearerCard,
    heldKeys,
    settle,
  };
})();
