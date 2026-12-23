/* 끌어서 놓기. 12-09 망령 「손패 카드는 드래그 해서 내거나 커밋할 수 있게」 · 「맵 보드에 스탠디 토큰은 드래그 해서 이동 처리」.
   화면 조각에 data-drag="종류" 가 달린 것(또는 그 안의 카드)을 마우스로 끌면 그림자가 따라오고, 놓은 자리의 data-drop · 장소 칸을 찾아 알린다(무엇을 할지는 room/table.js 의 표 DROPS).
   손가락으로 누르는 화면은 끌기가 굴리기와 겹치므로 마우스일 때만 — 휴대폰은 지금처럼 눌러서 한다. */
MKH.tabledrag = (function () {
  /* 이만큼(px) 움직여야 끌기로 본다 — 그 전에는 그냥 누름. */
  const START = 8;
  let frame = null;
  let onDrop = null;
  let held = null;
  /* 12-21 15:43 망령 「보드에서 드래그 제대로 안되는 것 같고」: 탁자가 정하는 둘 — allow(종류, 이벤트) = 지금 그것을 끌어도 되나(장소는 「장소 옮기기」를 켰거나 Shift 를 눌렀을 때만 —
     아니면 판 넘기기), onEnemy(종류) = 그 종류를 판의 적 위에 놓을 수 있나(공개한 조우 카드 · 영역 카드 · 장소에 붙은 카드 → 그 적에 붙이기). */
  let rules = { allow: () => true, onEnemy: () => false };

  /* 끌 수 있는 것: 손의 카드 한 장(묶음에 data-drag, 카드에 data-id) 또는 data-drag 가 바로 달린 것(스탠디). */
  function grabbable(target) {
    const item = target.closest('[data-drag]');
    if (!item) {
      return null;
    }
    /* 묶음 안의 카드(적 · 손 · 영역 카드)가 먼저, 없으면 data-drag 가 달린 것 자체(스탠디 · 장소). */
    const piece = target.closest('.tcard[data-id]') || (item.dataset.id ? item : null);
    /* 장소 모서리의 손잡이: 끄는 것은 그 장소 칸(손가락으로도 — css touch-action). */
    const grip = item.matches('.placegrip');
    return piece ? { kind: item.dataset.drag, id: piece.dataset.id, piece: grip ? item.closest('.place') : piece, grip } : null;
  }

  /* 판의 적 카드(장소 칸 안의 것). */
  const FOE = '.foes .tcard[data-id]';

  function makeGhost(piece) {
    const rect = piece.getBoundingClientRect();
    const ghost = piece.cloneNode(true);
    ghost.classList.add('dragghost');
    ghost.removeAttribute('data-do');
    ghost.style.width = rect.width + 'px';
    ghost.style.height = rect.height + 'px';
    frame.appendChild(ghost);
    return ghost;
  }

  /* 붙은 곳(웹툴)의 위쪽 묶음에 변형이 걸려 있어 「화면에 고정」 자리가 화면 기준이 아니다(room/peek.js 와 같은 사정) — 묶음 안의 자리로 놓는다. */
  function moveGhost(event) {
    const base = frame.getBoundingClientRect();
    held.ghost.style.left = event.clientX - base.left - held.ghost.offsetWidth / 2 + 'px';
    held.ghost.style.top = event.clientY - base.top - held.ghost.offsetHeight / 2 + 'px';
  }

  /* 놓을 수 있는 자리: data-drop 이 달린 칸 또는 판의 장소. */
  function spotAt(event) {
    const under = frame.getRootNode().elementFromPoint(event.clientX, event.clientY);
    const foe = under && under.closest && rules.onEnemy(held.kind) ? under.closest(FOE) : null;
    return foe || (under && under.closest ? under.closest('[data-drop], .place[data-id], .mapbox, .felt') : null);
  }

  function mark(spot) {
    if (held.over !== spot) {
      if (held.over) {
        held.over.classList.remove('dropover');
      }
      held.over = spot;
      if (spot) {
        spot.classList.add('dropover');
      }
    }
  }

  function onDown(event) {
    const found = event.button === 0 ? grabbable(event.target) : null;
    const allowed = found && (found.grip || (event.pointerType === 'mouse' && rules.allow(found.kind, event)));
    const grabbed = allowed ? found : null;
    held = grabbed ? Object.assign(grabbed, { x: event.clientX, y: event.clientY, ghost: null, over: null }) : null;
  }

  function onMove(event) {
    if (!held) {
      return;
    }
    if (!held.ghost) {
      if (Math.hypot(event.clientX - held.x, event.clientY - held.y) < START) {
        return;
      }
      held.ghost = makeGhost(held.piece);
      held.piece.classList.add('dragging');
      frame.classList.add('dragmode');
      /* 12-14 (전부 검토): 판 아래 · 오른쪽을 벌리는 것은 장소를 끌 때만 — 손 카드를 끌 때도 벌어져 손 줄이 140px 밀려 내려갔다(css/room.css .dragplace). */
      frame.classList.toggle('dragplace', held.kind === 'place');
      MKH.tablepeek.hide();
    }
    moveGhost(event);
    mark(spotAt(event));
  }

  /* 판의 빈 자리에 놓았을 때 그 칸(행 · 열). 판은 화면에 맞춰 줄어 있을 수 있어 보이는 크기와 제 크기의 비로 되돌린다. 판이 아니면 null. */
  function cellAt(spot, event) {
    /* 판 바깥의 펠트에 놓아도 칸을 센다 — 맨 아랫줄 · 오른쪽 줄 너머에 놓아 새 줄을 만들 수 있게(12-09 09:33 망령 「위치 카드 드래그로 아랫줄 추가할 방법이 없음」). */
    const map = spot.matches('.mapbox') ? spot : spot.closest('.mapbox') || spot.querySelector('.mapbox');
    if (!map) {
      return null;
    }
    const rect = map.getBoundingClientRect();
    const scale = rect.width / map.offsetWidth || 1;
    const { width, height } = MKH.locmap.CELL;
    return { row: Math.floor((event.clientY - rect.top) / scale / height), col: Math.floor((event.clientX - rect.left) / scale / width) };
  }

  /* 끌기를 마치면 바로 뒤따르는 「눌림」 한 번은 삼킨다(놓은 자리의 단추가 눌리지 않게). */
  function swallowClick() {
    const stop = (event) => {
      event.stopPropagation();
      event.preventDefault();
    };
    frame.addEventListener('click', stop, { capture: true, once: true });
    setTimeout(() => frame.removeEventListener('click', stop, { capture: true }), 0);
  }

  function onUp(event) {
    const done = held;
    held = null;
    if (!done || !done.ghost) {
      return;
    }
    held = done;
    const spot = spotAt(event);
    held = null;
    done.ghost.remove();
    done.piece.classList.remove('dragging');
    frame.classList.remove('dragmode', 'dragplace');
    if (done.over) {
      done.over.classList.remove('dropover');
    }
    swallowClick();
    if (spot) {
      onDrop(
        { kind: done.kind, id: done.id },
        {
          drop: spot.dataset.drop || (spot.matches(FOE) ? 'enemy' : spot.matches('.mapbox, .felt') ? 'cell' : 'place'),
          id: spot.dataset.id || '',
          cell: cellAt(spot, event),
        },
      );
    }
  }

  /* drop(끈 것 { kind, id }, 놓은 자리 { drop, id }), options = { allow, onEnemy } */
  function init(root, drop, options = {}) {
    frame = root;
    onDrop = drop;
    rules = Object.assign(rules, options);
    frame.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  return { init };
})();
