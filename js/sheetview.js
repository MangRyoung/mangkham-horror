/* 조사자 한 장 보기: 조사자 카드(앞 · 뒤) · 능력치 · 덱 분석 · 덱 카드 그림을 한 화면에 모아 보인다. 화면은 그리기만 하고 시트를 고치지 않는다.
   12-09 21:54 망령 「조사자 한 장 보기도 있긴 해야겠다. 덱이랑 카드 이쁘게 한눈에 보여 주는」. 시트 탭 · 팀 시트 탭이 같이 쓴다. */
MKH.sheetview = (function () {
  const { escape } = MKH.text;
  /* 덱 묶음 표: [이름, 맞는지]. 위에서부터 처음 맞는 묶음에 들어간다 — 약점은 종류와 상관없이 맨 끝 묶음. */
  const GROUPS = [
    ['자산', (card) => !card.subtype_code && card.type_code === 'asset'],
    ['이벤트', (card) => !card.subtype_code && card.type_code === 'event'],
    ['능력', (card) => !card.subtype_code && card.type_code === 'skill'],
    ['약점', (card) => Boolean(card.subtype_code)],
    ['그 밖', () => true],
  ];
  const byOrder = (left, right) =>
    Number(Boolean(right.restrictions)) - Number(Boolean(left.restrictions)) || left.name.localeCompare(right.name, 'ko');

  function openButton(attribute) {
    return '<button class="ghost mini" ' + attribute + '="1">한 장 보기</button>';
  }

  function deckCards(deck) {
    return Object.keys(deck || {})
      .map((code) => MKH.data.card(code))
      .filter(Boolean);
  }

  function groupsOf(deck) {
    const left = deckCards(deck);
    return GROUPS.map(([label, fits]) => {
      const own = left.filter(fits).sort(byOrder);
      own.forEach((card) => left.splice(left.indexOf(card), 1));
      return [label, own];
    }).filter(([, own]) => own.length);
  }

  function tileHtml(card, quantity) {
    const marks =
      (card.restrictions ? '<em class="opsig">전용</em>' : '') +
      (card.xp ? '<em class="oplevel">레벨 ' + card.xp + '</em>' : '') +
      (quantity > 1 ? '<b class="opqty">×' + quantity + '</b>' : '');
    return (
      '<button class="optile f-' +
      escape(card.subtype_code ? 'mythos' : card.faction_code || 'neutral') +
      '" data-opcode="' +
      escape(card.code) +
      '" title="' +
      escape(card.name) +
      '">' +
      MKH.locmap.sprite(card.code) +
      marks +
      '</button>'
    );
  }

  function gridHtml(deck, own) {
    return '<div class="opgrid">' + own.map((card) => tileHtml(card, deck[card.code])).join('') + '</div>';
  }

  /* 12-14 망령 「자산도 부위별 분류」: 자산 묶음은 슬롯마다 기호와 작은 머리로 나눈다(ui.bySlot). */
  function deckHtml(deck) {
    const sum = (own) => own.reduce((total, card) => total + deck[card.code], 0);
    return groupsOf(deck)
      .map(([label, own]) => {
        const body =
          label === '자산'
            ? MKH.ui
                .bySlot(own)
                .map(
                  ([slot, cards]) =>
                    '<h5 class="slotsub">' +
                    MKH.ui.slotIcon(slot) +
                    escape(slot) +
                    ' <span class="hint">' +
                    sum(cards) +
                    '장</span></h5>' +
                    gridHtml(deck, cards),
                )
                .join('')
            : gridHtml(deck, own);
        return '<h4>' + label + ' <span class="hint">' + sum(own) + '장</span></h4>' + body;
      })
      .join('');
  }

  /* 조사자 카드 한 면: 가로 카드라 시트 그림(세로로 누운 것)을 돌려 세운다. */
  function investigatorFace(code, back) {
    return '<div class="opface">' + MKH.locmap.sprite(code, { back }) + '</div>';
  }

  function chipsHtml(sheet, investigator) {
    const result = MKH.deckrules.check(investigator, sheet.deck || {});
    const version = MKH.sheetver.matching(sheet);
    const chips = [
      ['덱', result.size + ' / ' + result.need],
      ['쓴 경험치', result.xp + ' / ' + (sheet.xp || 0)],
      ['외상', '육체 ' + (sheet.physical || 0) + ' · 정신 ' + (sheet.mental || 0)],
    ].concat(version ? [['판', version.name]] : []);
    return chips.map(([label, value]) => '<span class="opchip"><small>' + label + '</small><b>' + escape(value) + '</b></span>').join('');
  }

  /* 12-10 03:16 망령 「한장요약에서 이름 아래에 능력치 HP 정신력 굳이 적을 필요 있어? 카드에 동봉되있는데 줄만 늘어나게」: 머리에는 이름 · 조사자 · 직업만 — 수치는 바로 아래 조사자 카드에서 본다. */
  function headHtml(sheet, investigator) {
    const picture = sheet.portrait || investigator.portrait;
    const face = picture ? '<img class="opport" src="' + escape(picture) + '" alt="">' : '';
    return (
      '<header class="ophead">' +
      face +
      '<div class="opname"><b>' +
      escape(sheet.name || investigator.name) +
      '</b><small>' +
      escape(investigator.name) +
      (investigator.subname ? ' · ' + escape(investigator.subname) : '') +
      ' · ' +
      MKH.ui.factionLabel(investigator.faction_code) +
      '</small></div><div class="opchips">' +
      chipsHtml(sheet, investigator) +
      '</div><button class="ghost mini opclose" data-opclose="1" aria-label="닫기">닫기</button></header>'
    );
  }

  /* 종이 한 장(덮개 없이) — 웹툴 탁자는 자기 창(#roomDialog) 안에 이것만 띄운다. */
  function paperHtml(sheet, investigator) {
    const back = MKH.locmap.hasBack(investigator.code) ? investigatorFace(investigator.code, true) : '';
    return (
      '<div class="opsheet f-' +
      escape(investigator.faction_code || 'neutral') +
      '">' +
      headHtml(sheet, investigator) +
      '<div class="opbody"><aside class="opside"><div class="opfaces">' +
      investigatorFace(investigator.code, false) +
      back +
      '</div>' +
      MKH.deckstats.html(sheet.deck || {}) +
      '<div class="oppeek"><p class="hint">카드를 누르면 여기에서 글로 읽어요.</p></div></aside><section class="opdeck">' +
      (deckHtml(sheet.deck || {}) || '<p class="hint">덱이 비어 있어요.</p>') +
      '</section></div></div>'
    );
  }

  /* 한 장 보기 전체(덮개 + 종이). 덮개를 누르거나 「닫기」를 누르면 닫는다(handle 이 'close' 를 돌려준다). */
  function html(sheet, investigator) {
    return '<div class="onepage" data-opclose="1">' + paperHtml(sheet, investigator) + '</div>';
  }

  /* 누른 카드를 글로. 좁은 화면은 글 칸이 덱 위쪽에 있어 그리로 데려간다. */
  const NARROW = '(max-width: 860px)';

  function showPeek(peek, code) {
    peek.innerHTML = MKH.cardview.render(MKH.data.card(code));
    if (window.matchMedia(NARROW).matches) {
      peek.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  /* 한 장 보기 안의 눌림. 닫아야 하면 'close', 처리했으면 true, 상관없는 눌림이면 false. */
  function handle(event) {
    const sheetBox = event.target.closest('.opsheet');
    const closer = event.target.closest('[data-opclose]');
    if (closer && (!sheetBox || closer.classList.contains('opclose'))) {
      return 'close';
    }
    const tile = event.target.closest('[data-opcode]');
    if (tile && sheetBox) {
      showPeek(sheetBox.querySelector('.oppeek'), tile.dataset.opcode);
      return true;
    }
    return Boolean(sheetBox);
  }

  return { html, paperHtml, handle, openButton, deckHtml, tileHtml };
})();
