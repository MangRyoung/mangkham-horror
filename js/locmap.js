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
      return faceSprite(code, name, extra) || '<div class="pcard blank">' + extra + '<span class="pcname">' + escape(name) + '</span></div>';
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

  /* 커스텀 카드: 편집기가 굳혀 둔 카드 그림(card.face — js/cardedit.js makeFace)이 있으면 그 그림으로. 없으면 빈 글(글 카드로 보인다). */
  function faceSprite(code, name, extra) {
    const face = (MKH.data.card(code) || {}).face;
    if (!face) {
      return '';
    }
    const style = "background-image:url('" + encodeURI(face) + "');background-size:100% 100%";
    return (
      '<div class="pcard" style="' +
      escape(style) +
      '" title="' +
      escape(name) +
      '">' +
      extra +
      '<span class="pcname">' +
      escape(name) +
      '</span></div>'
    );
  }

  /* 공개 여부에 맞는 면의 연결 정보. */
  function linksOf(place) {
    const sides = MKH.data.locationLinks(place.code);
    return sides ? sides[place.revealed ? 1 : 0] : null;
  }

  /* 놓인 장소들 사이의 길: A 의 연결 기호에 B 의 기호가 있으면 A → B. 양쪽이면 한 줄로 합친다. */
  function connections(places) {
    const lines = [];
    places.forEach((from, fromIndex) => {
      places.forEach((to, toIndex) => {
        const fromLinks = linksOf(from);
        const toLinks = linksOf(to);
        if (fromIndex === toIndex || !fromLinks || !toLinks || !fromLinks.connections.includes(toLinks.icon)) {
          return;
        }
        const mutual = toLinks.connections.includes(fromLinks.icon);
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

  function linesSvg(places, width, height) {
    const paths = connections(places).map((line) => {
      const start = center(line.from);
      const end = center(line.to);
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
        '"' +
        (line.mutual ? '' : ' marker-end="url(#roadArrow)"') +
        '/>'
      );
    });
    return (
      '<svg class="roads" width="' +
      width +
      '" height="' +
      height +
      '" viewBox="0 0 ' +
      width +
      ' ' +
      height +
      '"><defs><marker id="roadArrow" markerWidth="10" markerHeight="10" refX="34" refY="5" orient="auto"><path d="M0,0 L10,5 L0,10 z"/></marker></defs>' +
      paths.join('') +
      '</svg>'
    );
  }

  /* places: [{ code, row, col, revealed, inner(카드 위에 얹을 HTML), attrs(칸에 붙일 속성 글) }] */
  function board(places) {
    if (!places.length) {
      return '';
    }
    const columns = Math.max(...places.map((place) => place.col)) + 1;
    const rows = Math.max(...places.map((place) => place.row)) + 1;
    const width = columns * CELL.width;
    const height = rows * CELL.height;
    const cards = places.map((place) => {
      const twoSided = MKH.data.imageOf(place.code, true);
      const face = sprite(place.code, { back: Boolean(place.revealed && twoSided), extra: place.inner || '' });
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
      linesSvg(places, width, height) +
      cards.join('') +
      '</div></div>'
    );
  }

  /* 그려 넣은 배치도를 놓인 칸의 폭에 맞춰 줄인다(MIN_FIT 보다 작아지면 거기서 멈추고 옆으로 민다). 다시 그린 뒤와 창 크기가 바뀔 때 부른다. */
  const MIN_FIT = 0.5;

  function fit(container) {
    container.querySelectorAll('.felt').forEach((felt) => {
      const map = felt.querySelector('.mapbox');
      const style = getComputedStyle(felt);
      const room = felt.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      map.style.zoom = Math.max(MIN_FIT, Math.min(1, room / parseFloat(map.style.width)));
    });
  }

  return { sprite, board, fit, connections, CELL };
})();
