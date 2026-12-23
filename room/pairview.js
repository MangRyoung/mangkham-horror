/* 두 갈래를 같이 보는 막간 칸(room/storypair.js 가 걸은 것)의 그림.
   12-23 16:55 망령 「이것들은 ui 도 그렇고 개별적으로 신경 많이 써야 된다」: 넓은 칸은 왼쪽 꿈의 세계 · 오른쪽 현실 세계 두 단이 따로 굴러가고,
   좁은 칸은 두 갈래를 위의 단추로 오간다. 갈래마다 지금 고를 것이 있는지 · 저쪽을 기다리는지가 머리에 뜨고, 누르면 그 자리로 간다. */
MKH.pairview = (function () {
  const { escape } = MKH.text;
  const { SIDES, icon } = MKH.twoways;
  /* 갈래의 형편 → [class, 머리의 글]. */
  const STATES = {
    open: ['open', '고를 차례'],
    wait: ['wait', '저쪽을 기다려요'],
    end: ['end', '고를 것 없음'],
  };

  function stateOf({ walk }) {
    return walk.open ? 'open' : walk.stopped ? 'wait' : 'end';
  }

  /* 좁은 칸에서 보일 갈래: 누른 쪽 → 고를 것이 있는 쪽 → 먼저 읽는 쪽. */
  const shownSide = (halves, tab) => (halves.find((half) => half.side === tab) || halves.find((half) => half.walk.open) || halves[0]).side;

  function stateHtml(half) {
    const [kind, words] = STATES[stateOf(half)];
    return kind === 'open'
      ? `<button class="pwstate open" data-do="pairJump" data-id="${half.side}" title="아직 안 고른 물음으로 가요">${words}</button>`
      : `<span class="pwstate ${kind}">${words}</span>`;
  }

  function tabHtml(half, shown) {
    const { kind, name } = SIDES[half.side];
    const [state, words] = STATES[stateOf(half)];
    return (
      `<button class="pwtab ${kind}${half.side === shown ? ' on' : ''}" data-do="pairTab" data-id="${half.side}" aria-pressed="${half.side === shown}">` +
      `${icon(kind)}<b>${name}</b><i class="pwstate ${state}">${words}</i></button>`
    );
  }

  function facesHtml({ table }) {
    return table.order
      .map((id) => table.seats[id])
      .map((seat) => `<span class="pwwho">${MKH.tableview.faceHtml(Object.assign({ portrait: '' }, seat), 'tiny')}${escape(seat.name)}</span>`)
      .join('');
  }

  function sideHtml(half, folded) {
    const { kind, name } = SIDES[half.side];
    const nodes = MKH.tablestory.nodesHtml(Object.assign({}, half.walk, { nodes: half.nodes }), half.table, half.data, folded);
    return (
      `<section class="pwside ${kind} ${stateOf(half)}" data-side="${half.side}"><header>${icon(kind)}<b>${name}</b>${facesHtml(half)}<span class="sp"></span>${stateHtml(half)}</header>` +
      `<div class="interread" data-keep="${half.side}">${nodes}</div></section>`
    );
  }

  /* 갈래마다 적힐 것 한 줄. */
  function writesHtml(halves) {
    const rows = halves
      .map((half) => [SIDES[half.side], MKH.tablestory.summary(half.walk, half.table, half.data)])
      .filter(([, words]) => words)
      .map(([{ kind, name }, words]) =>
        halves.length > 1 ? `<span>${icon(kind)}<b>${name}</b> ${words}</span>` : `<span><b>적힐 것</b> ${words}</span>`,
      );
    return rows.length ? `<p class="hint pwwrites">${rows.join('')}</p>` : '';
  }

  /* 걷기 순서와 상관없이 꿈의 세계는 늘 왼쪽. */
  function bodyHtml(halves, { folded, tab }) {
    const placed = halves.slice().sort((left, right) => left.side.localeCompare(right.side));
    const shown = shownSide(halves, tab);
    const tabs = placed.length > 1 ? `<nav class="pwtabs">${placed.map((half) => tabHtml(half, shown)).join('')}</nav>` : '';
    return `<div class="pairwalk${placed.length > 1 ? '' : ' lone'}" data-shown="${shown}">${tabs}${placed.map((half) => sideHtml(half, folded)).join('')}</div>`;
  }

  return { bodyHtml, writesHtml };
})();
