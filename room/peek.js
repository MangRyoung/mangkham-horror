/* 카드에 마우스를 올리면 옆에 크게 보여 준다(누르지 않고 글을 읽게). 12-09 망령 「플레이어 핸드는 카드에 커서 올리면 커지나?」.
   카드 조각(data-code 가 붙은 것)이면 어디에 있든 — 손 · 플레이 영역 · 위협 영역 · 판의 장소와 적 · 조우 카드 · 주요사건 · 주요목적(data-wide — 가로 카드).
   손가락으로 누르는 화면에는 「올림」이 없으므로 마우스일 때만 뜬다(휴대폰에서는 카드를 눌러 크게 본다). */
MKH.tablepeek = (function () {
  const WAIT = 180;
  const GAP = 14;
  const EDGE = 8;
  let box = null;
  let timer = 0;
  let shownFor = null;

  function hide() {
    clearTimeout(timer);
    shownFor = null;
    if (box) {
      box.hidden = true;
    }
  }

  const MAX_WIDTH = 300;
  const TALL = 1.4;

  /* 카드 오른쪽에 자리가 있으면 오른쪽, 없으면 왼쪽. 위아래는 보이는 칸 안에 들어오게 민다.
     붙은 곳(웹툴)의 위쪽 묶음에 필터 · 변형이 걸려 있어 「화면에 고정」 자리가 화면 기준이 아니다 — 묶음(frame) 안의 자리로 바꿔 놓는다.
     12-10 08:39 망령 「위협영역에 커서 올리면 짤려서 반도 안보여」 · 「좌우 끝에 있는 지역이나 적들도 마찬가지」: 화면이 아니라
     잘라 내는 칸(웹툴의 굴러가는 칸 등)의 안쪽을 기준으로 하고, 그 높이에 안 들어가면 크게 보기를 그만큼 줄인다. */
  function place(card) {
    const rect = card.getBoundingClientRect();
    const frame = box.parentNode.getBoundingClientRect();
    const area = visibleArea();
    const wide = box.classList.contains('wide');
    const cw = Math.max(120, Math.min(MAX_WIDTH, (area.bottom - area.top - 2 * EDGE) / (wide ? 1 : TALL)));
    const width = wide ? cw * TALL : cw;
    const height = wide ? cw : cw * TALL;
    box.style.setProperty('--cw', cw + 'px');
    box.style.width = width + 'px';
    box.style.height = height + 'px';
    const fitsRight = rect.right + GAP + width <= area.right - EDGE;
    const fitsLeft = rect.left - GAP - width >= area.left + EDGE;
    const left = fitsRight ? rect.right + GAP : fitsLeft ? rect.left - GAP - width : Math.max(area.left + EDGE, area.right - EDGE - width);
    const top = Math.min(Math.max(area.top + EDGE, rect.top + rect.height / 2 - height / 2), area.bottom - height - EDGE);
    box.style.left = left - frame.left + 'px';
    box.style.top = top - frame.top + 'px';
  }

  /* 크게 보기가 실제로 보이는 칸: 화면과, 크게 보기 위쪽에서 넘친 것을 잘라 내는 칸들(shadow root 밖 웹툴 칸까지)의 겹친 자리. */
  function visibleArea() {
    const area = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
    let node = box.parentNode;
    while (node) {
      if (node.nodeType === 1) {
        const style = getComputedStyle(node);
        if (style.overflowX !== 'visible' || style.overflowY !== 'visible') {
          const rect = node.getBoundingClientRect();
          area.left = Math.max(area.left, rect.left);
          area.top = Math.max(area.top, rect.top);
          area.right = Math.min(area.right, rect.right);
          area.bottom = Math.min(area.bottom, rect.bottom);
        }
      }
      node = node.nodeType === 11 ? node.host : node.parentNode;
    }
    return area;
  }

  function show(card) {
    shownFor = card;
    box.classList.toggle('wide', card.dataset.wide === '1');
    box.innerHTML = MKH.locmap.sprite(card.dataset.code, { back: card.dataset.back === '1', big: true });
    box.hidden = false;
    place(card);
  }

  function onOver(event) {
    const card = event.pointerType === 'mouse' && event.target.closest ? event.target.closest('[data-code]') : null;
    if (card === shownFor) {
      return;
    }
    hide();
    if (card && !card.closest('.roomdialog')) {
      timer = setTimeout(() => show(card), WAIT);
    }
  }

  /* frame = 탁자와 창을 담은 묶음. 크게 보이는 칸은 다시 그려도 남도록 탁자 밖(묶음 바로 아래)에 둔다. */
  function init(frame) {
    box = document.createElement('div');
    box.className = 'cardpeek';
    box.hidden = true;
    frame.appendChild(box);
    frame.addEventListener('pointerover', onOver);
    frame.addEventListener('pointerleave', hide);
    frame.addEventListener('pointerdown', hide);
    frame.addEventListener('wheel', hide, { passive: true });
  }

  return { init, hide };
})();
