/* 팀 시트 탭: 팀 DB 에 올라온 모든 조사자 시트를 읽기 전용으로 본다. 탭을 처음 열 때와 「새로 받기」 때만 DB 를 읽는다. */
MKH.team = (function () {
  const { escape } = MKH.text;
  const root = () => document.getElementById('tab-team');
  const DECK_TYPES = ['asset', 'event', 'skill', 'treachery', 'enemy'];
  let sheets = null;
  let opened = '';

  /* 남의 시트를 그리려면 그 사람의 커스텀 조사자 · 전용 카드가 있어야 하므로 같이 받아 둔다(GM 전용은 뺀다). */
  async function load() {
    const kinds = MKH.config.share.kinds;
    const [sheetRows, investigatorRows, cardRows] = await Promise.all([
      MKH.share.list(kinds.sheets),
      MKH.share.list(kinds.investigators),
      MKH.share.list(kinds.cards),
    ]);
    investigatorRows.forEach((row) => MKH.store.get('investigators', row.id) || MKH.store.putQuiet('investigators', row.data));
    cardRows.filter((row) => !row.data.gmOnly).forEach((row) => MKH.store.get('cards', row.id) || MKH.store.putQuiet('cards', row.data));
    MKH.store.flush();
    sheets = sheetRows.map((row) => row.data).filter((sheet) => sheet.investigator && MKH.data.card(sheet.investigator));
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
      escape(sheet.owner || '이름 없음') +
      ' · 덱 ' +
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
      '</p>' +
      (standing ? '<img class="standing" src="' + escape(standing) + '" alt="스탠딩">' : '') +
      '</div><div><div id="teamPeek" class="peek"></div>' +
      deckHtml(sheet) +
      '</div></div>'
    );
  }

  function draw() {
    let body = '<p class="hint empty">팀 DB 에서 시트를 받는 중이에요.</p>';
    if (sheets) {
      body = sheets.length
        ? '<div class="tgrid">' + sheets.map(tileHtml).join('') + '</div>' + viewHtml()
        : '<p class="hint empty">아직 팀 DB 에 올라온 시트가 없어요. 서명하고 시트를 만들면 여기에 보여요.</p>';
    }
    root().innerHTML =
      '<section class="card"><div class="bar"><h2>팀 시트</h2><span class="hint">서명한 사람들의 시트 · 읽기 전용</span><span class="sp"></span><button class="ghost mini" data-teamreload="1">새로 받기</button></div>' +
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
    const target = event.target.closest('button, .crow');
    const data = target ? target.dataset : {};
    if (data.teamreload) {
      reload();
    } else if (data.teamsheet) {
      opened = opened === data.teamsheet ? '' : data.teamsheet;
      draw();
    } else if (data.code) {
      document.getElementById('teamPeek').innerHTML = MKH.cardview.render(MKH.data.card(data.code));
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
