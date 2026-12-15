/* 시트 판 보관: 한 시트 안에 덱 구성을 판으로 여러 개 남겨 두고 골라 불러온다.
   12-09 14:17 망령 「시트 버전별로 여러개 저장해서 쉽게 불러오기 … 경험점에 따른 차이라던지 아님 여러덱을 짜보고 싶을 수도」.
   판은 시트 문서의 `versions` 칸에 들어간다 — 세션 노트의 자리(시트를 하나만 가진다)에서도 그대로 쓰인다. */
MKH.sheetver = (function () {
  const { escape } = MKH.text;
  /* 판에 담는 시트 칸. 이름 · 그림 · 메모는 시트 하나에 하나라 담지 않는다. 담을 칸이 늘면 여기에 더한다. */
  const PARTS = ['investigator', 'deck', 'xp', 'physical', 'mental', 'taboo'];
  const LIMIT = 30;
  const BEFORE_LOAD = '불러오기 전';
  /* 접이를 펼쳐 둔 채로 다시 그리기 위해 기억한다(판 단추를 누르거나 직접 펼치면 펼친 채로). */
  let opened = false;

  function listOf(sheet) {
    return sheet.versions || [];
  }

  function partsOf(source) {
    const parts = {};
    PARTS.forEach((key) => {
      parts[key] = key === 'deck' ? Object.assign({}, source.deck) : source[key];
    });
    return parts;
  }

  function sameDeck(left, right) {
    const keys = Object.keys(left || {});
    return keys.length === Object.keys(right || {}).length && keys.every((code) => left[code] === (right || {})[code]);
  }

  function sameParts(version, sheet) {
    return PARTS.every((key) => (key === 'deck' ? sameDeck(version.deck, sheet.deck) : (version[key] || 0) === (sheet[key] || 0)));
  }

  /* 지금 시트와 같은 판(없으면 null) — 판 목록에 「지금」 딱지를 단다. */
  function matching(sheet) {
    return listOf(sheet).find((version) => sameParts(version, sheet)) || null;
  }

  function stamp() {
    const now = new Date();
    return now.getMonth() + 1 + '/' + now.getDate() + ' ' + String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  }

  function defaultName(sheet) {
    return '경험치 ' + (sheet.xp || 0) + ' · ' + stamp();
  }

  function deckSize(deck) {
    return Object.values(deck || {}).reduce((sum, count) => sum + count, 0);
  }

  /* 새 판을 맨 앞에. 칸 수를 넘으면 가장 오래된 판부터 뺀다. 저장한 판의 이름을 돌려준다. */
  function save(sheet, name) {
    const version = Object.assign({ id: MKH.store.newId('v'), name: name || defaultName(sheet), at: Date.now() }, partsOf(sheet));
    sheet.versions = [version].concat(listOf(sheet)).slice(0, LIMIT);
    return version.name;
  }

  /* 판을 불러오기 전에, 지금 구성이 어느 판에도 없으면 「불러오기 전」 판으로 먼저 남긴다(실수로 덮어써도 되돌릴 수 있게). */
  function load(sheet, id) {
    const version = listOf(sheet).find((item) => item.id === id);
    if (!version) {
      return '';
    }
    if (!matching(sheet)) {
      save(sheet, BEFORE_LOAD + ' · ' + stamp());
    }
    Object.assign(sheet, partsOf(version));
    return version.name;
  }

  function overwrite(sheet, id) {
    const version = listOf(sheet).find((item) => item.id === id);
    if (version) {
      Object.assign(version, partsOf(sheet), { at: Date.now() });
    }
    return version ? version.name : '';
  }

  function remove(sheet, id) {
    const version = listOf(sheet).find((item) => item.id === id);
    sheet.versions = listOf(sheet).filter((item) => item.id !== id);
    return version ? version.name : '';
  }

  function rename(sheet, id, name) {
    const version = listOf(sheet).find((item) => item.id === id);
    if (version && name.trim()) {
      version.name = name.trim();
    }
  }

  function rowHtml(version, current) {
    const investigator = MKH.data.card(version.investigator);
    const who = investigator && current && investigator.code !== current ? ' · ' + escape(investigator.name) : '';
    const when = new Date(version.at);
    const id = escape(version.id);
    const buttons = version.isNow
      ? '<em class="tag">지금</em>'
      : '<button class="mini" data-verload="' +
        id +
        '">불러오기</button><button class="ghost mini" data-verover="' +
        id +
        '" title="지금 구성으로 이 판을 덮어써요">덮어쓰기</button>';
    return (
      '<li class="verrow' +
      (version.isNow ? ' now' : '') +
      '"><div class="vermain"><input class="vername" data-vername="' +
      id +
      '" value="' +
      escape(version.name) +
      '" aria-label="판 이름"><span class="vermeta">덱 ' +
      deckSize(version.deck) +
      '장 · 경험치 ' +
      (version.xp || 0) +
      who +
      ' · ' +
      (when.getMonth() + 1) +
      '/' +
      when.getDate() +
      '</span></div><div class="verbtns">' +
      buttons +
      '<button class="ghost mini" data-verdrop="' +
      id +
      '" aria-label="이 판 지우기" title="이 판 지우기">✕</button></div></li>'
    );
  }

  /* 시트 위의 접이: 판 목록과 「지금 구성을 판으로 저장」. 판이 있으면 몇 개인지와 지금 판 이름을 머리에 보인다. */
  function html(sheet) {
    const now = matching(sheet);
    const rows = listOf(sheet).map((version) => rowHtml(Object.assign({}, version, { isNow: version === now }), sheet.investigator));
    const head =
      '덱 판 <span class="hint">' +
      (rows.length
        ? rows.length + '개' + (now ? ' · 지금 「' + escape(now.name) + '」' : ' · 지금 구성은 저장 안 됨')
        : '경험치별 · 여러 덱을 판으로 남겨 두기') +
      '</span>';
    return (
      '<details class="sheetvers"' +
      (opened ? ' open' : '') +
      '><summary>' +
      head +
      '</summary><div class="bar"><input id="verName" placeholder="새 판 이름 (비우면 경험치 · 날짜)" aria-label="새 판 이름"><button data-versave="1">지금 구성 저장</button></div>' +
      (rows.length
        ? '<ul class="verlist">' + rows.join('') + '</ul>'
        : '<p class="hint">조사자 · 덱 · 경험치 · 외상 · 금기 적용을 판 하나로 남겨요. 불러오면 지금 시트가 그 판으로 바뀌고, 지금 구성이 어느 판에도 없으면 「' +
          BEFORE_LOAD +
          '」 판으로 먼저 남겨 둬요.</p>') +
      '</details>'
    );
  }

  /* sheet.js 의 눌림에서 부른다. 판 단추면 시트를 고치고 알림 글을 돌려준다(아니면 null). 저장은 부른 쪽이 한다. */
  const ACTIONS = {
    versave: (sheet) => '「' + save(sheet, MKH.dom.byId('verName').value.trim()) + '」 판으로 저장했어요.',
    verload: (sheet, id) => '「' + load(sheet, id) + '」 판을 불러왔어요.',
    verover: (sheet, id) => '「' + overwrite(sheet, id) + '」 판을 지금 구성으로 덮어썼어요.',
    verdrop: (sheet, id) => '「' + remove(sheet, id) + '」 판을 지웠어요.',
  };

  function handle(data, sheet) {
    const name = Object.keys(ACTIONS).find((key) => data[key] !== undefined);
    if (!name || !sheet) {
      return null;
    }
    opened = true;
    return ACTIONS[name](sheet, data[name]);
  }

  function setOpen(value) {
    opened = Boolean(value);
  }

  /* 12-15: 덱 가져오기가 지금 시트를 덮기 전에 부른다 — 덱이 있고 어느 판에도 없는 구성이면 「<이름> · 시각」 판으로 남긴다. */
  function keep(sheet, name) {
    if (deckSize(sheet.deck) && !matching(sheet)) {
      save(sheet, name + ' · ' + stamp());
    }
  }

  return { html, handle, rename, matching, setOpen, keep };
})();
