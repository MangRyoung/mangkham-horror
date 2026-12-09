/* 팀 시트 탭: 모두의 조사자 시트(제작기 사이트 = 팀 DB, 세션 노트 = 그 방의 자리들)를 읽기 전용으로 본다. 탭을 처음 열 때와 「새로 받기」 때만 DB 를 읽는다. */
MKH.team = (function () {
  const { escape } = MKH.text;
  const root = () => MKH.dom.byId('tab-team');
  const DECK_TYPES = ['asset', 'event', 'skill', 'treachery', 'enemy'];
  let sheets = null;
  let opened = '';
  let onePage = false;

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
      '"><span class="band"></span>' +
      (picture ? '<img src="' + escape(picture) + '" alt="">' : '<span class="noimg">' + escape(investigator.name.slice(0, 1)) + '</span>') +
      '<span class="tinfo"><b>' +
      escape(sheet.name || investigator.name) +
      '</b><small>' +
      escape(investigator.name) +
      ' · ' +
      escape(MKH.data.nameOf('factions', investigator.faction_code)) +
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

  function deckHtml(sheet) {
    const cards = Object.keys(sheet.deck || {})
      .map((code) => MKH.data.card(code))
      .filter(Boolean);
    return DECK_TYPES.map((type) => {
      const own = cards.filter((card) => card.type_code === type).sort((left, right) => left.name.localeCompare(right.name, 'ko'));
      const rows = own.map((card) => MKH.cardview.row(card, '<span class="qty">×' + sheet.deck[card.code] + '</span>'));
      return own.length ? '<h3>' + escape(MKH.data.nameOf('types', type)) + '</h3><div class="clist two">' + rows.join('') + '</div>' : '';
    }).join('');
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
      '</div></div>' +
      (onePage ? MKH.sheetview.html(sheet, investigator) : '')
    );
  }

  function draw() {
    let body = '<p class="hint empty">시트를 받는 중이에요.</p>';
    if (sheets) {
      body = sheets.length
        ? '<div class="tgrid">' + sheets.map(tileHtml).join('') + '</div>' + viewHtml()
        : '<p class="hint empty">아직 조사자를 정한 시트가 없어요. 시트를 만들면 여기에 보여요.</p>';
    }
    root().innerHTML =
      '<section class="card"><div class="bar"><h2>팀 시트</h2><span class="hint">모두의 조사자 시트 · 읽기 전용</span><span class="sp"></span><button class="ghost mini" data-teamreload="1">새로 받기</button></div>' +
      body +
      '</section>';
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
    } else if (data.teamonepage) {
      onePage = true;
      draw();
    } else if (data.teamsheet) {
      opened = opened === data.teamsheet ? '' : data.teamsheet;
      onePage = false;
      draw();
    } else if (data.code) {
      MKH.dom.byId('teamPeek').innerHTML = MKH.cardview.render(MKH.data.card(data.code));
    }
  }

  function init() {
    root().addEventListener('click', onClick);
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
