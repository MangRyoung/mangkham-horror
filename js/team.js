/* 팀 시트 탭: 모두의 조사자 시트(제작기 사이트 = 팀 DB, 세션 노트 = 그 방의 자리들)를 읽기 전용으로 본다. 탭을 처음 열 때와 「새로 받기」 때만 DB 를 읽는다.
   12-15 망령 「시트 탭의 파티는 그럼 파티를 여러개 만들어서 관리할 수 있게 하자고. 드래그로 옮기거나 할 수도 있게」:
   파티 = 이름 + 조사자 시트 차례(문서 묶음 parties — { id, name, members: [시트 id], order }). 시트는 한 파티에만 든다(옮기면 앞 파티에서 빠진다).
   조사자 칸을 파티 칸으로 끌어 놓으면 옮기고, 다른 조사자 칸 위에 놓으면 그 앞에 끼운다. 손가락으로는 조사자를 눌러 연 뒤 「파티 옮기기」 단추로.
   시트는 여기서도 고치지 않는다 — 고치는 것은 파티 문서뿐이고, 진행의 파티 칸(js/campaign.js)이 「파티에서 불러오기」로 읽는다. */
MKH.team = (function () {
  const { escape } = MKH.text;
  const root = () => MKH.dom.byId('tab-team');
  const DRAG_TYPE = 'text/plain';
  let sheets = null;
  let opened = '';
  let onePage = false;
  let dragging = '';

  /* 파티들: 만든 차례로. */
  function parties() {
    return MKH.store
      .list('parties')
      .filter((party) => !MKH.taboo.isTabooDoc(party))
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  }

  const canManage = () => MKH.store.canCreate('parties');

  function partyOf(sheetId) {
    return parties().find((party) => (party.members || []).includes(sheetId)) || null;
  }

  function addParty() {
    const count = parties().length;
    MKH.store.put('parties', { id: MKH.store.newId('pt'), name: '파티 ' + (count + 1), members: [], order: Date.now() });
  }

  /* 시트를 그 파티로(빈 id 면 어느 파티에도 없게). before 가 있으면 그 시트 앞에 끼운다. 바뀐 파티 문서만 저장한다. */
  function moveSheet(sheetId, partyId, before) {
    parties().forEach((party) => {
      const members = (party.members || []).filter((id) => id !== sheetId);
      if (party.id === partyId) {
        const at = before ? members.indexOf(before) : -1;
        members.splice(at < 0 ? members.length : at, 0, sheetId);
      }
      if (members.join() !== (party.members || []).join()) {
        MKH.store.put('parties', Object.assign({}, party, { members }));
      }
    });
  }

  function renameParty(partyId, name) {
    const party = MKH.store.get('parties', partyId);
    if (party && name.trim() && name.trim() !== party.name) {
      MKH.store.put('parties', Object.assign({}, party, { name: name.trim() }));
    }
  }

  async function load() {
    const all = await MKH.store.teamSheets();
    sheets = all.filter((sheet) => sheet.investigator && MKH.data.card(sheet.investigator));
  }

  function deckCount(sheet) {
    return Object.values(sheet.deck || {}).reduce((sum, quantity) => sum + quantity, 0);
  }

  function tileHtml(sheet) {
    const investigator = MKH.data.card(sheet.investigator);
    const picture = sheet.portrait || investigator.portrait;
    return (
      '<button class="ttile f-' +
      escape(investigator.faction_code) +
      (sheet.id === opened ? ' on' : '') +
      '" data-teamsheet="' +
      escape(sheet.id) +
      '"' +
      (canManage() ? ' draggable="true"' : '') +
      '><span class="band"></span>' +
      (picture ? '<img src="' + escape(picture) + '" alt="">' : '<span class="noimg">' + escape(MKH.ui.initialOf(investigator.name)) + '</span>') +
      '<span class="tinfo"><b>' +
      escape(sheet.name || investigator.name) +
      '</b><small>' +
      escape(investigator.name) +
      ' · ' +
      MKH.ui.factionLabel(investigator.faction_code) +
      '</small>' +
      '<small>' +
      escape(sheet.owner ? sheet.owner + ' · ' : '') +
      '덱 ' +
      deckCount(sheet) +
      '장 · 경험치 ' +
      (sheet.xp || 0) +
      '</small></span></button>'
    );
  }

  /* 12-14 망령 「파티 시트에서도 카드는 이미지 뜨면 좋을 것 같은데?」: 덱은 한 장 보기(js/sheetview.js)와 같은 카드 그림 칸으로 — 누르면 옆 칸에 글. */
  function deckHtml(sheet) {
    return '<div class="opdeck">' + (MKH.sheetview.deckHtml(sheet.deck || {}) || '<p class="hint">덱이 비어 있어요.</p>') + '</div>';
  }

  /* 파티 칸 하나. 빈 id 는 「파티에 없는 조사자」 칸. */
  function partyBoxHtml(party, members) {
    const id = party ? party.id : '';
    const manage = canManage();
    const title = party
      ? manage
        ? '<input class="pname" data-partyname="' + escape(id) + '" value="' + escape(party.name || '') + '" aria-label="파티 이름">'
        : '<b>' + escape(party.name || '') + '</b>'
      : '<b>파티에 없는 조사자</b>';
    const tools = party && manage ? '<button class="ghost mini" data-partydel="' + escape(id) + '">파티 지우기</button>' : '';
    const empty = party ? '<p class="hint pempty">' + (manage ? '조사자를 여기로 끌어다 놓으세요.' : '아직 조사자가 없어요.') + '</p>' : '';
    return (
      '<div class="pbox' +
      (party ? '' : ' loose') +
      '" data-partydrop="' +
      escape(id) +
      '"><div class="bar phead">' +
      title +
      '<small>' +
      members.length +
      '명</small><span class="sp"></span>' +
      tools +
      '</div>' +
      (members.length ? '<div class="tgrid">' + members.map(tileHtml).join('') + '</div>' : empty) +
      '</div>'
    );
  }

  /* 파티마다 한 칸 + 남은 조사자 칸. 파티가 하나도 없으면 예전처럼 조사자만 죽 보인다. */
  function partiesHtml() {
    const byId = new Map(sheets.map((sheet) => [sheet.id, sheet]));
    const placed = new Set();
    const boxes = parties().map((party) => {
      const members = (party.members || []).map((id) => byId.get(id)).filter((sheet) => sheet && !placed.has(sheet.id));
      members.forEach((sheet) => placed.add(sheet.id));
      return partyBoxHtml(party, members);
    });
    const loose = sheets.filter((sheet) => !placed.has(sheet.id));
    if (!boxes.length) {
      return '<div class="tgrid">' + sheets.map(tileHtml).join('') + '</div>';
    }
    return boxes.join('') + (loose.length || canManage() ? partyBoxHtml(null, loose) : '');
  }

  /* 손가락으로는 끌 수 없으니, 연 조사자를 옮길 단추 줄. */
  function moveBarHtml(sheet) {
    const all = parties();
    if (!canManage() || !all.length) {
      return '';
    }
    const now = partyOf(sheet.id);
    const buttons = all
      .filter((party) => !now || party.id !== now.id)
      .map((party) => '<button class="ghost mini" data-partymove="' + escape(party.id) + '">' + escape(party.name || '파티') + '</button>');
    return (
      '<div class="bar pmove"><small>파티 옮기기</small>' +
      buttons.join('') +
      (now ? '<button class="ghost mini" data-partymove="">파티에서 빼기</button>' : '') +
      '</div>'
    );
  }

  function viewHtml() {
    const sheet = (sheets || []).find((item) => item.id === opened);
    if (!sheet) {
      return '';
    }
    const investigator = MKH.data.card(sheet.investigator);
    const standing = sheet.standing || investigator.standing;
    const trauma = '육체 외상 ' + (sheet.physical || 0) + ' · 정신 외상 ' + (sheet.mental || 0);
    return (
      moveBarHtml(sheet) +
      '<div class="cols teamview"><div>' +
      MKH.cardview.render(MKH.sheet.shownInvestigator(sheet, investigator), { noArt: investigator.custom }) +
      '<p class="hint">' +
      trauma +
      ' ' +
      MKH.sheetview.openButton('data-teamonepage') +
      '</p>' +
      (standing ? '<img class="standing" src="' + escape(standing) + '" alt="스탠딩">' : '') +
      '</div><div><div id="teamPeek" class="peek"></div>' +
      deckHtml(sheet) +
      '</div></div>'
    );
  }

  /* 한 장 보기는 카드 밖에 둔다(js/sheet.js draw 와 같은 까닭). */
  function onePageHtml() {
    const sheet = onePage && (sheets || []).find((item) => item.id === opened);
    return sheet ? MKH.sheetview.html(sheet, MKH.data.card(sheet.investigator)) : '';
  }

  function draw() {
    let body = '<p class="hint empty">시트를 받는 중이에요.</p>';
    if (sheets) {
      body = sheets.length ? partiesHtml() + viewHtml() : '<p class="hint empty">아직 조사자를 정한 시트가 없어요. 시트를 만들면 여기에 보여요.</p>';
    }
    MKH.taboo.apply();
    body = MKH.taboo.html() + body;
    const addButton = canManage() && sheets && sheets.length ? '<button class="mini" data-partynew="1">파티 추가</button>' : '';
    root().innerHTML =
      '<section class="card"><div class="bar"><h2>팀 시트</h2><span class="hint">' +
      (canManage() ? '모두의 조사자 시트 · 파티로 나눠 두고 끌어서 옮겨요' : '모두의 조사자 시트 · 읽기 전용') +
      '</span><span class="sp"></span>' +
      addButton +
      '<button class="ghost mini" data-teamreload="1">새로 받기</button></div>' +
      body +
      '</section>' +
      onePageHtml();
  }

  async function reload() {
    sheets = null;
    draw();
    try {
      await load();
    } catch (error) {
      sheets = [];
      MKH.app.status(error.message);
    }
    draw();
  }

  function onClick(event) {
    if (MKH.taboo.handle(event, root())) {
      draw();
      return;
    }
    const told = onePage ? MKH.sheetview.handle(event) : false;
    if (told) {
      onePage = told !== 'close';
      if (!onePage) {
        draw();
      }
      return;
    }
    const target = event.target.closest('button, .crow');
    const data = target ? target.dataset : {};
    if (data.teamreload) {
      reload();
    } else if (onPartyClick(data)) {
      draw();
    } else if (data.teamonepage) {
      onePage = true;
      draw();
    } else if (data.teamsheet) {
      opened = opened === data.teamsheet ? '' : data.teamsheet;
      onePage = false;
      draw();
    } else if (data.peekclose) {
      MKH.peeksheet.close(root());
    } else if (data.code || data.opcode) {
      const peek = MKH.dom.byId('teamPeek');
      peek.innerHTML = MKH.cardview.render(MKH.data.card(data.code || data.opcode));
      MKH.peeksheet.show(root(), peek.innerHTML);
      peek.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  /* 파티 단추들. 한 일이 있으면 true(다시 그린다). */
  function onPartyClick(data) {
    if (data.partynew) {
      addParty();
    } else if (data.partydel) {
      MKH.store.remove('parties', data.partydel);
    } else if (data.partymove !== undefined && opened) {
      moveSheet(opened, data.partymove, '');
    } else {
      return false;
    }
    return true;
  }

  function onChange(event) {
    if (MKH.taboo.handle(event, root())) {
      draw();
      return;
    }
    const input = event.target.closest('[data-partyname]');
    if (input) {
      renameParty(input.dataset.partyname, input.value);
      draw();
    }
  }

  /* 끌어서 놓기(마우스): 조사자 칸을 집어 파티 칸에 놓는다. 다른 조사자 칸 위에 놓으면 그 앞에. */
  function onDragStart(event) {
    const tile = event.target.closest('[data-teamsheet][draggable]');
    if (!tile) {
      return;
    }
    dragging = tile.dataset.teamsheet;
    event.dataTransfer.setData(DRAG_TYPE, dragging);
    event.dataTransfer.effectAllowed = 'move';
  }

  function markDrop(box) {
    root()
      .querySelectorAll('.pbox.dropon')
      .forEach((other) => other.classList.toggle('dropon', other === box));
    if (box) {
      box.classList.add('dropon');
    }
  }

  function onDragOver(event) {
    const box = dragging ? event.target.closest('[data-partydrop]') : null;
    if (box) {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
    }
    markDrop(box);
  }

  function onDrop(event) {
    const box = dragging ? event.target.closest('[data-partydrop]') : null;
    if (!box) {
      return;
    }
    event.preventDefault();
    const over = event.target.closest('[data-teamsheet]');
    const before = over && over.dataset.teamsheet !== dragging ? over.dataset.teamsheet : '';
    moveSheet(dragging, box.dataset.partydrop, before);
    dragging = '';
    draw();
  }

  function onDragEnd() {
    dragging = '';
    markDrop(null);
  }

  function init() {
    root().addEventListener('click', onClick);
    root().addEventListener('change', onChange);
    root().addEventListener('dragstart', onDragStart);
    root().addEventListener('dragover', onDragOver);
    root().addEventListener('drop', onDrop);
    root().addEventListener('dragend', onDragEnd);
    MKH.cardview.bindArt(root());
  }

  function show() {
    if (sheets) {
      draw();
    } else {
      reload();
    }
  }

  return { init, show };
})();
