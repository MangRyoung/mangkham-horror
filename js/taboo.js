/* 12-17 01:44 망령 「개인별 추가 금기 설정 기능도 가능한지」 → 「캠페인(팀) 단위 · 경험치 증감 · 덱 장수 제한/금지 · 글 바꾸기 · 탁자 비용 · 탁자에도 반영」:
   하우스 금기 = 파티 묶음(parties)의 문서 하나(id DOC_ID — 제작기 사이트는 팀 DB, 세션 노트는 그 방의 mkhp — 자리에 앉은 모두가 고친다).
   { id, taboo: true, official: 공식 금기 목록을 모두에게, cards: { 카드 번호: { xp, cost, deck_limit, forbidden, text } } }
   파티 목록에서는 빼고(isTabooDoc), 시트 · 팀 시트 · 탁자가 apply 로 MKH.data 에 얹는다(합치는 규칙은 data.js tabooOf). 편집 칸은 팀 시트 탭 맨 위. */
MKH.taboo = (function () {
  const { escape } = MKH.text;
  const DOC_ID = 'house-taboo';
  /* 줄마다 고치는 칸: [열쇠, 이름, 꼴, 풀이] */
  const FIELDS = [
    ['xp', '경험치 ±', 'number', '덱 경험치에 더함'],
    ['cost', '비용 ±', 'number', '탁자에서 낼 때'],
    ['deck_limit', '덱 최대', 'number', '비우면 그대로'],
    ['forbidden', '금지', 'checkbox', '덱에 못 넣음'],
    ['text', '바뀐 글', 'text', '카드 보기 · 탁자 카드 창에'],
  ];

  const isTabooDoc = (doc) => Boolean(doc && doc.taboo);

  function doc() {
    return MKH.store.get('parties', DOC_ID) || { id: DOC_ID, taboo: true, official: false, cards: {} };
  }

  /* personal = 그 시트가 스스로 켠 공식 금기(시트의 「금기 목록 적용」). */
  function apply(personal = false) {
    const house = doc();
    MKH.data.setHouseTaboo(house.cards);
    MKH.data.state.tabooOn = Boolean(personal || house.official);
  }

  function save(next) {
    MKH.store.put('parties', Object.assign({}, next, { id: DOC_ID, taboo: true }));
    apply();
  }

  const canEdit = () => MKH.store.canCreate('parties');

  function officialLabel() {
    const meta = MKH.data.state.meta;
    const lists = [meta.taboo, meta.tabooExtra].filter(Boolean);
    return lists.map((list) => (list.name ? list.name + ' ' : '') + list.date + ' · ' + Object.keys(list.cards).length + '장').join(' / ');
  }

  function fieldHtml(code, entry, [key, label, type, hint]) {
    const value = entry[key] === undefined || entry[key] === null ? '' : entry[key];
    const off = canEdit() ? '' : ' disabled';
    const input =
      type === 'checkbox'
        ? `<input type="checkbox" data-taboofield="${escape(code)}|${key}"${entry[key] ? ' checked' : ''}${off}>`
        : `<input type="${type}" data-taboofield="${escape(code)}|${key}" value="${escape(String(value))}" placeholder="${escape(hint)}"${off}>`;
    return `<label class="taboofield ${key}"><small>${escape(label)}</small>${input}</label>`;
  }

  function rowHtml(code, entry) {
    const card = MKH.data.card(code) || { name: code };
    const drop = canEdit() ? `<button class="ghost mini" data-taboodrop="${escape(code)}">빼기</button>` : '';
    return (
      `<div class="taboorow"><button class="ghost mini tabooname" data-code="${escape(code)}">${escape(card.name)}${card.xp ? ' (' + card.xp + ')' : ''}</button>` +
      FIELDS.map((field) => fieldHtml(code, entry, field)).join('') +
      drop +
      '</div>'
    );
  }

  function addHtml() {
    if (!canEdit()) {
      return '';
    }
    const names = MKH.data.state.player
      .filter((card) => card.type_code !== 'investigator')
      .map((card) => `<option value="${escape(card.name + (card.xp ? ' (' + card.xp + ')' : '') + ' #' + card.code)}">`)
      .join('');
    return (
      '<div class="bar tabooadd"><input id="tabooPick" list="tabooCards" placeholder="카드 이름으로 찾기"><datalist id="tabooCards">' +
      names +
      '</datalist><button class="mini" data-tabooadd="1">하우스 금기에 넣기</button></div>'
    );
  }

  /* 팀 시트 탭 맨 위의 칸. */
  function html() {
    const house = doc();
    const rows = Object.keys(house.cards || {}).map((code) => rowHtml(code, house.cards[code]));
    const off = canEdit() ? '' : ' disabled';
    return (
      '<details class="tabooedit"' +
      (rows.length ? ' open' : '') +
      '><summary><b>금기</b> <span class="hint">팀 전체 — 시트 · 덱 검사 · 카드 보기 · 탁자에 같이</span></summary>' +
      `<label class="check"><input type="checkbox" data-tabooofficial="1"${house.official ? ' checked' : ''}${off}> 공식 금기 목록을 모두에게 적용 <span class="hint">${escape(officialLabel())}</span></label>` +
      '<p class="hint">하우스 금기는 공식 목록과 따로 늘 걸려요. 같은 카드면 경험치 · 비용은 더하고 글은 이어 보여요.</p>' +
      (rows.join('') || '<p class="hint">아직 하우스 금기가 없어요.</p>') +
      addHtml() +
      '</details>'
    );
  }

  function readField(input) {
    const [code, key] = input.dataset.taboofield.split('|');
    const house = doc();
    const entry = Object.assign({}, house.cards[code]);
    if (input.type === 'checkbox') {
      entry[key] = input.checked || undefined;
    } else if (input.type === 'number') {
      entry[key] = input.value === '' ? undefined : Number(input.value);
    } else {
      entry[key] = input.value.trim() || undefined;
    }
    save(Object.assign({}, house, { cards: Object.assign({}, house.cards, { [code]: entry }) }));
  }

  function addPicked(root) {
    const input = root.querySelector('#tabooPick');
    const found = /#(\S+)$/.exec((input && input.value) || '');
    const house = doc();
    if (!found || !MKH.data.card(found[1]) || house.cards[found[1]]) {
      MKH.app.status(found ? '이미 넣었거나 없는 카드예요.' : '목록에서 카드를 골라 주세요.');
      return;
    }
    save(Object.assign({}, house, { cards: Object.assign({}, house.cards, { [found[1]]: {} }) }));
  }

  function drop(code) {
    const house = doc();
    const cards = Object.assign({}, house.cards);
    delete cards[code];
    save(Object.assign({}, house, { cards }));
  }

  /* 팀 시트 탭의 눌림 · 바뀜. 한 일이 있으면 true(그 탭이 다시 그린다). */
  function handle(event, root) {
    const target = event.target;
    if (event.type === 'change' && target.dataset.tabooofficial) {
      save(Object.assign({}, doc(), { official: target.checked }));
    } else if (event.type === 'change' && target.dataset.taboofield) {
      readField(target);
    } else if (event.type === 'click' && target.closest('[data-tabooadd]')) {
      addPicked(root);
    } else if (event.type === 'click' && target.closest('[data-taboodrop]')) {
      drop(target.closest('[data-taboodrop]').dataset.taboodrop);
    } else {
      return false;
    }
    return true;
  }

  return { DOC_ID, isTabooDoc, doc, apply, html, handle };
})();
