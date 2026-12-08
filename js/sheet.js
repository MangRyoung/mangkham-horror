/* 조사자 탭: 조사자를 고르고 덱을 짠다. 공식 · 커스텀 조사자를 같은 방식으로 다룬다. */
MKH.sheet = (function () {
  const { escape } = MKH.text;
  const root = () => document.getElementById('tab-sheet');
  const view = { id: '', pickFaction: '', query: '', type: '', onlyLegal: true, shown: 0, peek: '', pane: 'deck' };
  const DECK_TYPES = ['asset', 'event', 'skill', 'treachery', 'enemy'];

  function current() {
    return MKH.store.get('sheets', view.id);
  }

  function investigatorOf(sheet) {
    return sheet && sheet.investigator ? MKH.data.card(sheet.investigator) : null;
  }

  function allInvestigators() {
    return MKH.store.list('investigators').concat(MKH.data.investigators().filter((card) => !card.duplicate_of));
  }

  function newSheet() {
    const sheet = { id: MKH.store.newId('sh'), name: '', investigator: '', deck: {}, xp: 0, physical: 0, mental: 0, notes: '' };
    MKH.store.put('sheets', sheet);
    view.id = sheet.id;
  }

  /* 조사자를 정하면 필수 카드(전용 카드 · 전용 약점)를 덱에 미리 넣는다. */
  function choose(sheet, code) {
    const investigator = MKH.data.card(code);
    sheet.investigator = code;
    sheet.name = sheet.name || investigator.name;
    sheet.deck = {};
    MKH.deckrules.parseRequirements(investigator.deck_requirements).cards.forEach((group) => {
      const found = group.find((cardCode) => MKH.data.card(cardCode));
      if (found) {
        sheet.deck[found] = 1;
      }
    });
    MKH.store.put('sheets', sheet);
  }

  function topBarHtml() {
    const options = MKH.store
      .list('sheets')
      .map(
        (sheet) =>
          '<option value="' + sheet.id + '"' + (sheet.id === view.id ? ' selected' : '') + '>' + escape(sheet.name || '이름 없는 시트') + '</option>',
      );
    return (
      '<div class="bar"><h2>조사자 시트</h2><select id="sheetPick">' +
      options.join('') +
      '</select><button data-newsheet="1">새 시트</button><span class="sp"></span>' +
      (current()
        ? '<button class="ghost mini" data-repick="1">조사자 바꾸기</button><button class="ghost mini" data-dropsheet="1">시트 지우기</button>'
        : '') +
      '</div>' +
      '<div class="bar importbar"><input id="deckUrl" placeholder="ArkhamDB · arkham.build 덱 주소나 번호" aria-label="가져올 덱 주소"><button class="ghost" data-importdeck="1">덱 가져오기</button></div>'
    );
  }

  function pickerHtml() {
    const cards = allInvestigators().filter((card) => !view.pickFaction || card.faction_code === view.pickFaction);
    const tiles = cards.map((card) => {
      const skills = MKH.text.SKILLS.slice(0, 4)
        .map((skill) => '<i class="ic ic-' + skill + '">' + (card['skill_' + skill] || 0) + '</i>')
        .join('');
      const tag = card.custom ? '<em class="tag">커스텀</em>' : '';
      return (
        '<button class="itile f-' +
        escape(card.faction_code) +
        '" data-choose="' +
        escape(card.code) +
        '"><span class="band"></span><b>' +
        escape(card.name) +
        tag +
        '</b><small>' +
        escape(card.subname || '') +
        '</small>' +
        '<span class="mini-skills">' +
        skills +
        '</span><span class="hp-san">체력 ' +
        card.health +
        ' · 정신력 ' +
        card.sanity +
        '</span></button>'
      );
    });
    return (
      '<p class="lead">조사자를 골라 주세요.</p>' +
      MKH.ui.factionChips('pick', view.pickFaction, true) +
      '<div class="igrid">' +
      tiles.join('') +
      '</div>'
    );
  }

  /* 시트에 넣은 초상이 있으면 조사자 카드의 그림을 그것으로 덮어 보인다(조사자 자체는 안 바뀐다). */
  function shownInvestigator(sheet, investigator) {
    return sheet.portrait ? Object.assign({}, investigator, { portrait: sheet.portrait }) : investigator;
  }

  function imageChanged(sheet) {
    MKH.store.put('sheets', sheet);
    draw();
    document.querySelector('#tab-sheet .imgbox').open = true;
  }

  function summaryHtml(sheet, investigator) {
    const result = MKH.deckrules.check(investigator, sheet.deck);
    const warnings = [];
    if (result.outside.length) {
      warnings.push('덱 규칙 밖 카드 ' + result.outside.length + '종: ' + result.outside.map((code) => MKH.data.card(code).name).join(', '));
    }
    result.overLimit.forEach((item) => warnings.push(MKH.deckrules.describe(item.option) + ' — 지금 ' + item.used + '장'));
    if (result.missing.length) {
      warnings.push('필수 카드가 빠졌어요: ' + result.missing.map((code) => (MKH.data.card(code) || { name: code }).name).join(', '));
    }
    if (result.manual) {
      warnings.push('글로 적힌 조건이 있는 조사자예요. 덱 구성 글을 직접 확인해 주세요.');
    }
    const sizeClass = result.size === result.need ? 'ok' : 'warn';
    const taboo = MKH.data.state.meta.taboo;
    const tabooCheck =
      '<label class="check tabooc"><input type="checkbox" id="sheetTaboo"' +
      (sheet.taboo ? ' checked' : '') +
      '> 금기 목록 적용 <span class="hint">' +
      taboo.date +
      ' · ' +
      Object.keys(taboo.cards).length +
      '장</span></label>';
    return (
      '<div class="meters"><span class="meter ' +
      sizeClass +
      '"><small>덱</small><b>' +
      result.size +
      ' / ' +
      result.need +
      '</b></span><span class="meter"><small>쓴 경험치</small><b>' +
      result.xp +
      ' / ' +
      sheet.xp +
      '</b></span></div><div class="meters">' +
      MKH.ui.stepper('xp', sheet.xp, '얻은 경험치') +
      MKH.ui.stepper('physical', sheet.physical, '육체 외상') +
      MKH.ui.stepper('mental', sheet.mental, '정신 외상') +
      '</div>' +
      tabooCheck +
      (warnings.length ? '<ul class="warns">' + warnings.map((line) => '<li>' + escape(line) + '</li>').join('') + '</ul>' : '')
    );
  }

  function deckHtml(sheet) {
    const cards = Object.keys(sheet.deck)
      .map((code) => MKH.data.card(code))
      .filter(Boolean);
    const groups = DECK_TYPES.map((type) => {
      const own = cards.filter((card) => card.type_code === type).sort((left, right) => left.name.localeCompare(right.name, 'ko'));
      if (!own.length) {
        return '';
      }
      const count = own.reduce((sum, card) => sum + sheet.deck[card.code], 0);
      const rows = own.map((card) =>
        MKH.cardview.row(
          card,
          '<span class="qtybox"><button class="ghost mini" data-qty="' +
            card.code +
            '" data-by="-1">−</button><b>' +
            sheet.deck[card.code] +
            '</b><button class="ghost mini" data-qty="' +
            card.code +
            '" data-by="1">+</button></span>',
        ),
      );
      return (
        '<h3>' +
        escape(MKH.data.nameOf('types', type)) +
        ' <span class="hint">' +
        count +
        '장</span></h3><div class="clist tight">' +
        rows.join('') +
        '</div>'
      );
    });
    return groups.join('') || '<p class="hint">오른쪽에서 카드를 골라 넣어 주세요.</p>';
  }

  function poolCards(investigator) {
    const options = investigator.deck_options || [];
    return MKH.data.deckPool().filter((card) => {
      if (!MKH.deckrules.isChoosable(card) || (view.type && card.type_code !== view.type)) {
        return false;
      }
      if (view.onlyLegal && MKH.deckrules.optionIndex(card, options) < 0) {
        return false;
      }
      return MKH.ui.matchesQuery(card, view.query);
    });
  }

  function poolHtml(sheet, investigator) {
    const found = poolCards(investigator);
    const shown = found.slice(0, view.shown || MKH.config.listPage);
    const rows = shown.map((card) =>
      MKH.cardview.row(
        card,
        '<span class="qtybox">' +
          (sheet.deck[card.code] ? '<b>' + sheet.deck[card.code] + '</b>' : '') +
          '<button class="mini" data-qty="' +
          card.code +
          '" data-by="1">넣기</button></span>',
      ),
    );
    const more =
      found.length > shown.length
        ? '<button class="ghost more" data-moresheet="1">더 보기 (' + (found.length - shown.length) + '장 남음)</button>'
        : '';
    return '<p class="hint">' + found.length + '장</p><div class="clist">' + rows.join('') + '</div>' + more;
  }

  function poolBarHtml() {
    const types = [['', '전체']].concat(DECK_TYPES.slice(0, 3).map((type) => [type, MKH.data.nameOf('types', type)]));
    return (
      '<div class="bar"><input id="poolQuery" type="search" placeholder="넣을 카드 찾기" value="' +
      escape(view.query) +
      '">' +
      '<label class="hint"><input type="checkbox" id="poolLegal"' +
      (view.onlyLegal ? ' checked' : '') +
      '> 덱 규칙에 맞는 카드만</label></div>' +
      MKH.ui.chips('ptype', types, view.type)
    );
  }

  function builderHtml(sheet, investigator) {
    const peek = MKH.data.card(view.peek);
    return (
      '<div class="panes">' +
      MKH.ui.chips(
        'sheetpane',
        [
          ['deck', '내 덱'],
          ['pool', '카드 넣기'],
        ],
        view.pane,
      ) +
      '</div>' +
      '<div class="cols" id="sheetCols" data-pane="' +
      view.pane +
      '"><div><label class="note"><span>시트 이름</span><input id="sheetName" value="' +
      escape(sheet.name) +
      '"></label>' +
      MKH.cardview.render(shownInvestigator(sheet, investigator), { noArt: investigator.custom }) +
      '<details class="imgbox"><summary>그림 바꾸기 <span class="hint">초상 · 스탠딩</span></summary>' +
      MKH.ui.imageSlotsHtml(sheet) +
      '</details>' +
      '<div id="sheetSummary">' +
      summaryHtml(sheet, investigator) +
      '</div><div id="sheetDeck">' +
      deckHtml(sheet) +
      '</div>' +
      '<label class="note"><span>메모</span><textarea id="sheetNotes" rows="3" placeholder="캠페인 기록, 약점, 이야기 자산 …">' +
      escape(sheet.notes) +
      '</textarea></label></div>' +
      '<div><h3 class="first">카드 넣기</h3>' +
      poolBarHtml() +
      '<div id="sheetPeek" class="peek">' +
      (peek ? MKH.cardview.render(peek) : '') +
      '</div><div id="sheetPool">' +
      poolHtml(sheet, investigator) +
      '</div></div></div>'
    );
  }

  function draw() {
    if (!current()) {
      view.id = (MKH.store.list('sheets')[0] || {}).id || '';
    }
    const sheet = current();
    const investigator = investigatorOf(sheet);
    MKH.data.state.tabooOn = Boolean(sheet && sheet.taboo);
    let body = '<p class="hint empty">「새 시트」를 눌러 조사자를 만들어 보세요.</p>';
    if (sheet) {
      body = investigator ? builderHtml(sheet, investigator) : pickerHtml();
    }
    root().innerHTML = '<section class="card">' + topBarHtml() + body + '</section>';
  }

  /* 덱 장수만 바뀌었을 때: 요약 · 덱 · 넣기 목록만 다시 그린다. */
  function redrawDeck() {
    const sheet = current();
    const investigator = investigatorOf(sheet);
    document.getElementById('sheetSummary').innerHTML = summaryHtml(sheet, investigator);
    document.getElementById('sheetDeck').innerHTML = deckHtml(sheet);
    document.getElementById('sheetPool').innerHTML = poolHtml(sheet, investigator);
  }

  function changeQuantity(sheet, code, by) {
    const card = MKH.data.card(code);
    const limit = card.deck_limit === undefined ? 2 : card.deck_limit;
    const next = Math.max(0, Math.min(Math.max(limit, card.quantity || 1), (sheet.deck[code] || 0) + by));
    if (next) {
      sheet.deck[code] = next;
    } else {
      delete sheet.deck[code];
    }
    MKH.store.put('sheets', sheet);
  }

  async function importDeck() {
    const input = document.getElementById('deckUrl').value;
    MKH.app.status('덱을 가져오는 중이에요.');
    try {
      const { sheet, unknown } = await MKH.deckimport.run(input);
      MKH.store.put('sheets', sheet);
      view.id = sheet.id;
      MKH.app.status('덱을 가져왔어요.' + (unknown ? ' 데이터에 없는 카드 ' + unknown + '종은 뺐어요.' : ''));
      draw();
    } catch (error) {
      MKH.app.status(error.message);
    }
  }

  function onClick(event) {
    if (current() && MKH.ui.handleImageEvent(event, current(), imageChanged)) {
      return;
    }
    const target = event.target.closest('button, .crow');
    if (!target) {
      return;
    }
    const data = target.dataset;
    const sheet = current();
    if (data.importdeck) {
      importDeck();
      return;
    } else if (data.newsheet) {
      newSheet();
    } else if (data.pick !== undefined) {
      view.pickFaction = data.pick;
    } else if (data.choose) {
      choose(sheet, data.choose);
    } else if (data.repick) {
      sheet.investigator = '';
      MKH.store.put('sheets', sheet);
    } else if (data.dropsheet) {
      MKH.store.remove('sheets', sheet.id);
      view.id = '';
    } else if (data.qty) {
      changeQuantity(sheet, data.qty, Number(data.by));
      redrawDeck();
      return;
    } else if (data.step) {
      sheet[data.step] = Math.max(0, sheet[data.step] + Number(data.by));
      MKH.store.put('sheets', sheet);
      document.getElementById('sheetSummary').innerHTML = summaryHtml(sheet, investigatorOf(sheet));
      return;
    } else if (data.sheetpane) {
      view.pane = data.sheetpane;
    } else if (data.ptype !== undefined) {
      view.type = data.ptype;
      view.shown = 0;
    } else if (data.moresheet) {
      view.shown = (view.shown || MKH.config.listPage) + MKH.config.listPage;
    } else if (data.code) {
      view.peek = view.peek === data.code ? '' : data.code;
      document.getElementById('sheetPeek').innerHTML = view.peek ? MKH.cardview.render(MKH.data.card(view.peek)) : '';
      return;
    } else {
      return;
    }
    draw();
  }

  function onInput(event) {
    const sheet = current();
    const id = event.target.id;
    if (id === 'poolQuery') {
      view.query = event.target.value.trim();
      view.shown = 0;
      document.getElementById('sheetPool').innerHTML = poolHtml(sheet, investigatorOf(sheet));
    } else if (id === 'sheetName' || id === 'sheetNotes') {
      sheet[id === 'sheetName' ? 'name' : 'notes'] = event.target.value;
      MKH.store.put('sheets', sheet);
    }
  }

  function onChange(event) {
    if (current() && MKH.ui.handleImageEvent(event, current(), imageChanged)) {
      return;
    }
    if (event.target.id === 'sheetPick') {
      view.id = event.target.value;
      draw();
    } else if (event.target.id === 'sheetTaboo') {
      const sheet = current();
      sheet.taboo = event.target.checked;
      MKH.store.put('sheets', sheet);
      draw();
    } else if (event.target.id === 'poolLegal') {
      view.onlyLegal = event.target.checked;
      redrawDeck();
    }
  }

  function init() {
    const element = root();
    element.addEventListener('click', onClick);
    element.addEventListener('input', MKH.ui.debounce(onInput, 150));
    element.addEventListener('change', onChange);
    MKH.cardview.bindArt(element);
    draw();
  }

  return { init, show: draw, choose, shownInvestigator };
})();
