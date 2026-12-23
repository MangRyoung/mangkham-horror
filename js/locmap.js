/* 카드 그림(스프라이트)과 장소 배치도. 제작기의 시나리오 DB 가 쓰고, 웹툴의 아컴호러 방으로도 옮겨 쓸 조각이다.
   12-09 망령 「지역별 이미지 카드 · 뒷면 장소 · 연결되어 있는 길」. */
MKH.locmap = (function () {
  const { escape } = MKH.text;
  /* 한 칸의 크기(px)와 카드 크기. 선은 칸 가운데끼리 잇는다. */
  const CELL = { width: 190, height: 230 };

  /* 카드 한 장의 그림 칸. 그림이 없으면 빈 글 카드. 묶음 시트의 카드는 잘라 둔 한 장짜리 그림을 쓴다(js/cardimg.js) — big 이면 크게 보기용 원본 크기. */
  function sprite(code, { back = false, label = '', extra = '', big = false } = {}) {
    const image = MKH.data.imageOf(code, back);
    const name = label || (MKH.data.card(code) || { name: code }).name;
    if (!image) {
      return faceSprite(code, name, extra, back) || '<div class="pcard blank">' + extra + '<span class="pcname">' + escape(name) + '</span></div>';
    }
    const cut = MKH.cardimg.of(image, big);
    const classes = 'pcard' + (cut.wait ? ' cutwait' : '');
    return (
      '<div class="' +
      classes +
      '" style="' +
      escape(cut.style) +
      '"' +
      cut.mark +
      ' title="' +
      escape(name) +
      '">' +
      extra +
      '<span class="pcname">' +
      escape(name) +
      '</span></div>'
    );
  }

  /* 커스텀 카드: 틀이 있는 종류면 그 자리에서 그린 카드 그림(js/cardart.js face — 저장하지 않는다)으로. 아직 그리는 중이면 빈 칸으로 두고 다 그려지면 채워진다.
     틀이 없는 종류면 빈 글(글 카드로 보인다). */
  function faceSprite(code, name, extra, back) {
    const card = MKH.data.card(code);
    const side = customSide(card, back);
    if (!card || !card.custom || !MKH.cardart || !MKH.cardart.templateOf(card, side)) {
      return '';
    }
    const url = MKH.cardart.face(card, side);
    return (
      '<div class="pcard' +
      (url ? '' : ' blank') +
      '" data-face="' +
      escape(MKH.cardart.faceKey(code, side)) +
      '"' +
      (url ? ' style="' + escape(MKH.cardart.faceStyle(url)) + '"' : '') +
      ' title="' +
      escape(name) +
      '">' +
      extra +
      '<span class="pcname">' +
      escape(name) +
      '</span></div>'
    );
  }

  /* 그림 시트의 면 → 커스텀 카드의 면: 장소는 시트의 앞면이 공개 전 면이라(공식 자료가 그렇다) 뒤집어 읽는다. */
  function customSide(card, back) {
    return card && card.type_code === 'location' ? !back : Boolean(back);
  }

  /* 이 카드에 다른 면의 그림이 있나(공식: 시트의 뒷면, 커스텀: 뒷면 틀). */
  function hasBack(code) {
    const card = MKH.data.card(code);
    return Boolean(MKH.data.imageOf(code, true) || (card && card.custom && MKH.cardart && MKH.cardart.templateOf(card, true)));
  }

  /* 판에 놓인 장소를 지금 뒷면 그림으로 보일까: 공개한 양면 장소만. 공개 전 면이 없는 장소의 뒷면은 이야기 · 다른 장소라 뒤집기 전에는 보이지 않는다(12-23 22:48). */
  function shownBack(place) {
    return Boolean(place && place.revealed && !MKH.data.openOnly(place.code) && hasBack(place.code));
  }

  /* 공개 여부에 맞는 면의 연결 정보. */
  function linksOf(place) {
    const sides = MKH.data.locationLinks(place.code);
    return sides ? sides[place.revealed ? 1 : 0] : null;
  }

  /* 놓인 장소들 사이의 길: A 의 연결 기호에 B 의 기호가 있으면 A → B. 양쪽이면 한 줄로 합친다. */
  /* road = 지금 장이 연결 기호 대신 거는 길(room/state onlyRoads) — 있으면 그것만 긋는다. */
  /* also = 기호에 더해지는 판 전체의 길(room/state boardLinked — 이웃 칸끼리 등). */
  function connections(places, road, also) {
    if (road) {
      return places.flatMap((from, index) =>
        places
          .slice(index + 1)
          .filter((to) => road(from, to))
          .map((to) => ({ from, to, mutual: true })),
      );
    }
    const lines = [];
    places.forEach((from, fromIndex) => {
      places.forEach((to, toIndex) => {
        const fromLinks = linksOf(from);
        const toLinks = linksOf(to);
        /* 12-17 08:47 · 08:54 글로 적힌 연결(열차 칸 좌우 · 위아래 · 같은 이름 …): auto.textLinked 한 벌로 길을 긋는다. */
        const side = (MKH.auto && MKH.auto.textLinked(from, to)) || (also && also(from, to));
        if (side && fromIndex < toIndex) {
          lines.push({ from, to, mutual: true });
          return;
        }
        if (MKH.auto && MKH.auto.ringLinked(places, from, to)) {
          const back = MKH.auto.ringLinked(places, to, from);
          if (!back || fromIndex < toIndex) {
            lines.push({ from, to, mutual: back });
          }
          return;
        }
        if (fromIndex === toIndex || !MKH.data.linkReaches(fromLinks, toLinks)) {
          return;
        }
        const mutual = MKH.data.linkReaches(toLinks, fromLinks);
        if (!mutual || fromIndex < toIndex) {
          lines.push({ from, to, mutual });
        }
      });
    });
    return lines;
  }

  function center(place) {
    return { x: place.col * CELL.width + CELL.width / 2, y: place.row * CELL.height + CELL.height / 2 };
  }

  function barrierMark(x, y, count) {
    return (
      '<g class="barrier" transform="translate(' +
      x +
      ',' +
      y +
      ')"><title>방벽 ' +
      count +
      '</title>' +
      '<rect x="-22" y="-14" width="44" height="28" rx="6"/><text y="6" text-anchor="middle">▥' +
      count +
      '</text></g>'
    );
  }

  /* 12-22 10:50 망령 「차례대로 전부」(베네치아 카니발 — 시계 방향 한쪽 길): 화살촉은 닿는 장소 바로 앞의 빈틈(반 칸 앞)에.
     전에는 선 끝에서 일정한 거리라 가로 길의 화살촉이 카드 밑에 가렸다. */
  function arrowHead(line, start, end) {
    const steps = Math.max(Math.abs(line.to.col - line.from.col), Math.abs(line.to.row - line.from.row), 1);
    const along = 1 - 0.5 / steps;
    const x = start.x + (end.x - start.x) * along;
    const y = start.y + (end.y - start.y) * along;
    const turn = (Math.atan2(end.y - start.y, end.x - start.x) * 180) / Math.PI;
    return '<path class="roadhead" transform="translate(' + x + ',' + y + ') rotate(' + turn + ')" d="M-10,-13 L15,0 L-10,13 z"/>';
  }

  function linesSvg(places, width, height, road, also) {
    const paths = connections(places, road, also).map((line) => {
      const start = center(line.from);
      const end = center(line.to);
      /* 12-20 방벽(탁자 place.barriers): 길 가운데에 수를 그린다. */
      const barrier =
        ((line.from.barriers || {})[line.to.uid] || 0) && barrierMark((start.x + end.x) / 2, (start.y + end.y) / 2, line.from.barriers[line.to.uid]);
      return (
        '<line x1="' +
        start.x +
        '" y1="' +
        start.y +
        '" x2="' +
        end.x +
        '" y2="' +
        end.y +
        '" class="' +
        (line.mutual ? 'road' : 'road oneway') +
        '"/>' +
        (line.mutual ? '' : arrowHead(line, start, end)) +
        (barrier || '')
      );
    });
    return '<svg class="roads" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '">' + paths.join('') + '</svg>';
  }

  /* places: [{ code, row, col, revealed, label(보일 이름 — 덮인 장소), inner(카드 위에 얹을 HTML), attrs(칸에 붙일 속성 글) }]
     cells: 장소가 없어도 판에 들어와야 할 칸 [[줄, 칸]], over: 판 위에 얹을 HTML(탁자의 은폐 카드 — 그림자 속 장소). */
  function board(places, { cells = [], over = '', road = null, also = null } = {}) {
    if (!places.length) {
      return '';
    }
    const columns = Math.max(...places.map((place) => place.col), ...cells.map(([, col]) => col)) + 1;
    const rows = Math.max(...places.map((place) => place.row), ...cells.map(([row]) => row)) + 1;
    const width = columns * CELL.width;
    const height = rows * CELL.height;
    const cards = places.map((place) => {
      const face = sprite(place.code, { back: shownBack(place), label: place.label || '', extra: place.inner || '' });
      return (
        '<div class="place' +
        (place.revealed ? '' : ' unrevealed') +
        '" style="left:' +
        place.col * CELL.width +
        'px;top:' +
        place.row * CELL.height +
        'px" data-code="' +
        escape(place.code) +
        '" ' +
        (place.attrs || '') +
        '>' +
        face +
        '</div>'
      );
    });
    return (
      '<div class="felt"><div class="mapbox" style="width:' +
      width +
      'px;height:' +
      height +
      'px">' +
      linesSvg(places, width, height, road, also) +
      cards.join('') +
      over +
      '</div></div>'
    );
  }

  /* 그려 넣은 배치도를 놓인 칸의 폭에 맞춰 줄인다(MIN_FIT 보다 작아지면 거기서 멈추고 옆으로 민다). 다시 그린 뒤와 창 크기가 바뀔 때 부른다.
     12-13 망령 「판 확대 · 축소 — 하자」: grow 를 주면 그 배까지 키워서도 맞추고(웹툴 탁자 — 장소가 적으면 판이 작았다), scale 을 주면 맞추지 않고 그 배율로. 돌려주는 값 = 마지막 배율
     12-15 15:50 망령 「맵이 하나여도 기본적으로 저 9개 사이즈 정돈 유지하도록」: least({ columns, rows })를 주면 판이 그보다 작아도 그 크기의 판에 맞춘 배율보다 키우지 않는다. */
  /* 12-23 다섯 줄 × 다섯 칸 판(갱도 선로)이 「맞춤」에서도 오른쪽 · 아래가 잘려 0.5 → 0.42. */
  const MIN_FIT = 0.42;
  const HEIGHT_FLOOR = 0.6;

  /* 12-23 맨 오른쪽 장소의 적 줄이 판 테두리 밖으로 잘렸다: 적 줄이 판 폭 너머로 나온 만큼을 양쪽에(판은 가운데 놓인다) 더 비운다. */
  function foeOverhang(map, width) {
    const leftIn = (node) => (node && node !== map ? node.offsetLeft + leftIn(node.offsetParent) : 0);
    const rights = Array.from(map.querySelectorAll('.foes')).map((foes) => leftIn(foes) + foes.offsetWidth);
    return 2 * Math.max(0, ...rights.map((right) => right + 6 - width));
  }

  function fit(container, { scale = 0, grow = 1, least = null } = {}) {
    let applied = 1;
    container.querySelectorAll('.felt').forEach((felt) => {
      const map = felt.querySelector('.mapbox');
      const bare = parseFloat(map.style.width);
      if (!bare) {
        return;
      }
      const width = bare + foeOverhang(map, bare);
      const style = getComputedStyle(felt);
      const room = felt.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      /* 12-15 망령 「지도도 보통 6~9개는 까니까 크기를 그 기준으로」: 칸의 높이에 끝이 있으면(css max-height — 웹툴 탁자의 넓은 화면 배치) 높이에도 맞춘다 —
         장소가 세 줄이어도 스크롤 없이 한눈에 들어온다. */
      const height = parseFloat(map.style.height);
      const limit = parseFloat(style.maxHeight);
      const edges = ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth'].reduce((sum, key) => sum + parseFloat(style[key]), 0);
      /* 12-15 망령 「70% 정도가 괜찮은 느낌」: 높이에 맞출 때는 HEIGHT_FLOOR 아래로 줄이지 않는다. 폭에는 그대로 맞춘다.
         15:23 「가능한 테이블은 스크롤 요소가 없는 편이 좋아」: 장소 세 줄이 판 칸 안에서 넘기지 않게 0.6 까지(테두리도 빼고 잰다 — 15:45 「한 화면에」 자동 처리 띠가 떠 있을 때도). */
      const fitted = (fullWidth, fullHeight) =>
        Math.max(MIN_FIT, Math.min(grow, room / fullWidth, Math.max(limit ? (limit - edges) / fullHeight : Infinity, HEIGHT_FLOOR)));
      const capped = least ? Math.min(fitted(width, height), fitted(least.columns * CELL.width, least.rows * CELL.height)) : fitted(width, height);
      applied = scale || capped;
      map.style.zoom = applied;
    });
    return applied;
  }

  return { sprite, board, fit, connections, CELL, hasBack, shownBack };
})();
