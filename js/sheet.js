/* 조사자 탭: 조사자를 고르고 덱을 짠다. 공식 · 커스텀 조사자를 같은 방식으로 다룬다. */
MKH.sheet = (function () {
  const { escape } = MKH.text;
  const root = () => MKH.dom.byId('tab-sheet');
  const view = {
    id: '',
    pickFaction: '',
    pickQuery: '',
    query: '',
    type: '',
    slot: '',
    faction: '',
    trait: '',
    level: '',
    sort: 'name',
    grid: false,
    onlyLegal: true,
    own: '',
    ownCodes: new Set(),
    shown: 0,
    peek: '',
    onepage: false,
    weakOffer: [],
    poolOpen: false,
    armed: '',
  };
  const DECK_TYPES = ['asset', 'event', 'skill', 'treachery', 'enemy'];
  /* 12-09 망령 「메이킹 시트 쪽도 기능 개선과 ui 전체 개선」: 카드 넣기 목록을 거르고 줄 세우는 표.
     레벨 표: [값, 딱지, 맞는지]. 줄 세우기 표: [값, 딱지, 견주기]. 새 기준은 여기에 줄을 더한다. */
  const LEVELS = [
    ['', '레벨 전체', () => true],
    ['0', '레벨 0', (card) => !card.xp],
    ['up', '레벨 1 이상', (card) => card.xp > 0],
  ];
  const byName = (left, right) => left.name.localeCompare(right.name, 'ko');
  const costOf = (card) => (card.cost === undefined || card.cost === null ? 99 : Math.max(0, card.cost));
  const SORTS = [
    ['name', '이름순', byName],
    ['cost', '비용순', (left, right) => costOf(left) - costOf(right) || byName(left, right)],
    ['level', '레벨순', (left, right) => (left.xp || 0) - (right.xp || 0) || byName(left, right)],
  ];
  const WEAKNESS_RULE = 'subtype:basicweakness';
  const WEAKNESS_SUBTYPE = 'basicweakness';

  function current() {
    return MKH.store.get('sheets', view.id);
  }

  function investigatorOf(sheet) {
    return sheet && sheet.investigator ? MKH.data.card(sheet.investigator) : null;
  }

  /* 12-15 망령 「조사자 목록에서 아래쪽에 중복이 좀 있네요」 · 「평행 조사자인데 그냥으로 처리했고」 · 「제니 반즈 ~ 마리 램부까지는 별도의 새 조사자가 아니라 프로모 … 다른 일러스트 + 전용카드 대체물」:
     고르는 목록에서 빼는 것 — 다시 찍은 판(duplicate_of) · 숨김 카드(행크 샘슨의 변한 모습 등) · 프로모판(특전 묶음의 같은 이름 조사자: 능력은 같고 그림만 다르며,
     대체 전용 카드는 원래 조사자의 덱 조건 「card:원래:대체」에 이미 들어 있어 원래 조사자 시트에서 넣는다).
     평행 조사자는 따로 고르는 조사자라 남기고 「평행」 딱지를 붙인다. 그 밖에 이름이 같은 조사자(2026 기본판 · 조사자 덱 등)는 뒤에 나온 쪽에 어느 묶음 것인지 딱지로. */
  const PROMO_CYCLE = 'promotional';

  function isPromoTwin(card, official) {
    return MKH.data.cycleOf(card) === PROMO_CYCLE && official.some((other) => other.name === card.name && MKH.data.cycleOf(other) !== PROMO_CYCLE);
  }

  function allInvestigators() {
    const official = MKH.data.investigators().filter((card) => !card.duplicate_of && !card.hidden);
    return MKH.store.list('investigators').concat(official.filter((card) => !isPromoTwin(card, official)));
  }

  function variantTag(card, shared) {
    if (card.custom) {
      return '<em class="tag">커스텀</em>';
    }
    if (MKH.data.isParallel(card)) {
      return '<em class="tag">평행</em>';
    }
    return shared.has(card.code) ? '<em class="tag">' + escape(MKH.data.nameOf('packs', card.pack_code)) + '</em>' : '';
  }

  function newSheet() {
    const sheet = { id: MKH.store.newId('sh'), name: '', investigator: '', deck: {}, xp: 0, physical: 0, mental: 0, notes: '' };
    MKH.store.put('sheets', sheet);
    view.id = sheet.id;
  }

  /* 시트를 그대로 한 벌 더(업그레이드 전 판을 남겨 두거나 다른 구성을 시험할 때). 새 시트를 만들 수 있는 자리에서만 단추가 보인다. */
  function duplicate(sheet) {
    const copy = Object.assign({}, sheet, {
      id: MKH.store.newId('sh'),
      name: (sheet.name || '이름 없는 시트') + ' (사본)',
      deck: Object.assign({}, sheet.deck),
      versions: (sheet.versions || []).slice(),
    });
    MKH.store.put('sheets', copy);
    view.id = copy.id;
  }

  /* 무작위 기본 약점: 조사자의 덱 조건이 요구하는 장수와 덱에 든 기본 약점 장수. */
  function weaknessNeed(investigator) {
    return MKH.deckrules.parseRequirements(investigator.deck_requirements).random.filter((rule) => rule === WEAKNESS_RULE).length;
  }

  /* 12-15 망령 「약점은 들어오는데 덱에 자리 차지하는 '무작위 기본 약점'이 남더라구요 … 자동으로 지워지는 기능」: 가져온 덱에 든 자리 카드(01000)는 기본 약점으로 세지 않고,
     약점을 뽑거나 고르면 자리 카드 한 장이 그 약점으로 바뀐다(`addWeakness`). 자리 카드가 남아 있으면 그만큼 「아직 안 뽑았어요」 띠가 뜬다. */
  const WEAKNESS_PLACEHOLDER = '01000';

  function weaknessCards() {
    return MKH.data.deckPool().filter((card) => card.subtype_code === WEAKNESS_SUBTYPE && card.code !== WEAKNESS_PLACEHOLDER);
  }

  function weaknessLeft(sheet, investigator) {
    return Math.max(weaknessNeed(investigator) - weaknessHave(sheet), sheet.deck[WEAKNESS_PLACEHOLDER] || 0);
  }

  function weaknessHave(sheet) {
    return weaknessCards().reduce((sum, card) => sum + (sheet.deck[card.code] || 0), 0);
  }

  /* 기본 약점 한 장을 무작위로 덱에 넣는다. 카드마다 실물 장수만큼(이미 넣은 장수는 빼고) 주머니에 넣고 뽑는다. 뽑은 카드의 이름을 돌려준다. */
  function weaknessBag(sheet) {
    const investigator = investigatorOf(sheet) || {};
    return weaknessCards()
      .filter((card) => weaknessFits(card, investigator))
      .flatMap((card) => Array(Math.max(0, (card.quantity || 1) - (sheet.deck[card.code] || 0))).fill(card));
  }

  /* 12-14 (테스트 플레이): 제한이 붙은 기본 약점(진홍색 열쇠의 「준비 부족」 = 생존자만 등 다섯 장)은 그 직업 조사자에게만 — 다른 제한은 넣지 않는다. */
  function weaknessFits(card, investigator) {
    const [kind, value] = String(card.restrictions || '').split(':');
    return !card.restrictions || (kind === 'faction' && value === investigator.faction_code);
  }

  function addWeakness(sheet, card) {
    sheet.deck[card.code] = (sheet.deck[card.code] || 0) + 1;
    if (sheet.deck[WEAKNESS_PLACEHOLDER] > 1) {
      sheet.deck[WEAKNESS_PLACEHOLDER] -= 1;
    } else {
      delete sheet.deck[WEAKNESS_PLACEHOLDER];
    }
    MKH.store.put('sheets', sheet);
    return card.name;
  }

  function drawWeakness(sheet) {
    const bag = weaknessBag(sheet);
    return bag.length ? addWeakness(sheet, bag[Math.floor(Math.random() * bag.length)]) : '';
  }

  /* 12-14 망령 「음모는 랜덤으로 넣는 기능 … 아예 랜덤으로 뽑기, 아니면 3개를 뽑아 하나 고르기 식으로」: 서로 다른 기본 약점 세 장을 같은 주머니에서 뽑아 보인다. */
  const WEAKNESS_OFFER = 3;
  const WEAKNESS_BUTTONS = '<button data-drawweak="1">무작위로 뽑기</button><button class="ghost" data-weakoffer="1">3장 뽑아 하나 고르기</button>';

  function offerWeaknesses(sheet) {
    const bag = weaknessBag(sheet);
    const offer = [];
    while (bag.length && offer.length < WEAKNESS_OFFER) {
      const card = bag[Math.floor(Math.random() * bag.length)];
      offer.push(card.code);
      bag.splice(0, bag.length, ...bag.filter((item) => item.code !== card.code));
    }
    return offer;
  }

  /* 12-15 16:37 망령 「누르면 바로 덱에 추가되던데 … 이미지가 작아서 모르는 약점은 확인을 못 하니까 눌러서 오른쪽으로 확인할 수 있게 하고 그 다음에 버튼 한 번 더 눌러서 고르게」:
     카드를 누르면 오른쪽(누른 카드 글 칸 — data-code)에서 읽고, 카드 밑 「이 약점으로」를 눌러야 덱에 들어간다. */
  function weaknessOfferHtml() {
    const tiles = view.weakOffer.map(
      (code) =>
        `<div class="weakpick${view.peek === code ? ' on' : ''}" data-weak="${escape(code)}">` +
        MKH.sheetview.tileHtml(MKH.data.card(code), 1).replace('data-opcode=', 'data-code=') +
        '<small>' +
        escape(MKH.data.card(code).name) +
        `</small><button class="mini" data-weakchoose="${escape(code)}">이 약점으로</button></div>`,
    );
    return (
      '<div class="weakoffer"><span>카드를 누르면 오른쪽에서 글을 읽어요. 고를 약점 밑의 「이 약점으로」를 누르면 덱에 들어가요.</span><div class="opgrid">' +
      tiles.join('') +
      '</div><button class="ghost mini" data-weakcancel="1">그만두기</button></div>'
    );
  }

  /* 12-15 (망령 님이 시험 캠페인에서 조사자를 바꾼 시트가 「데이지 워커」 이름에 로랜드 뱅크스로 남아 있었다): 조사자를 바꿀 때 시트 이름이 앞 조사자의 이름 그대로면
     이름도 비운다 — 새 조사자를 고르면 그 이름이 들어간다. 손으로 지은 이름은 그대로 둔다. */
  function repick(sheet) {
    const old = investigatorOf(sheet);
    if (old && sheet.name === old.name) {
      sheet.name = '';
    }
    sheet.investigator = '';
    MKH.store.put('sheets', sheet);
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

  /* 12-09 망령 「초반 UI 가 투박」: 시트 고르기는 목록 상자 대신 이름 딱지 줄로. 덱 가져오기 · 글로 복사 같은 가끔 쓰는 것은 「도구」 접이 안에. */
  function topBarHtml() {
    const sheets = MKH.store.list('sheets').map((sheet) => [sheet.id, sheet.name || '이름 없는 시트']);
    const canCreate = MKH.store.canCreate('sheets');
    const own = current()
      ? (canCreate ? '<button class="ghost mini" data-copysheet="1">시트 복제</button>' : '') +
        '<button class="ghost mini" data-repick="1">조사자 바꾸기</button>' +
        MKH.ui.dropButton(view, 'sheet', 'data-dropsheet="1"', '시트 지우기')
      : '';
    return (
      '<div class="bar"><h2>조사자 시트</h2>' +
      MKH.ui.chips('sheetpick', sheets, view.id) +
      (canCreate ? '<button class="mini" data-newsheet="1">새 시트</button>' : '') +
      '<span class="sp"></span>' +
      own +
      '</div>' +
      '<details class="sheettools"><summary>도구 <span class="hint">덱 가져오기 · 덱을 글로 복사</span></summary>' +
      '<div class="bar importbar"><input id="deckUrl" placeholder="ArkhamDB · arkham.build 덱 주소나 번호" aria-label="가져올 덱 주소">' +
      '<button class="ghost" data-importdeck="1">덱 가져오기</button>' +
      (current() ? '<button class="ghost" data-copydeck="1">덱을 글로 복사</button>' : '') +
      '</div></details>'
    );
  }

  /* 조사자의 얼굴 칸: 시트에 넣은 초상(없으면 조사자 카드의 그림을 돌려 세워 얼굴 쪽만). */
  function faceHtml(card, portrait) {
    const picture = portrait || card.portrait;
    if (picture) {
      return '<span class="iface"><img src="' + escape(picture) + '" alt=""></span>';
    }
    return MKH.data.imageOf(card.code) ? '<span class="iface art">' + MKH.locmap.sprite(card.code) + '</span>' : '<span class="iface blank"></span>';
  }

  function skillsHtml(card) {
    return MKH.text.SKILLS.slice(0, 4)
      .map((skill) => '<i class="ic ic-' + skill + '">' + (card['skill_' + skill] || 0) + '</i>')
      .join('');
  }

  function pickerTile(card, shared) {
    const tag = variantTag(card, shared);
    return (
      '<button class="itile f-' +
      escape(card.faction_code) +
      '" data-choose="' +
      escape(card.code) +
      '"><span class="band"></span>' +
      faceHtml(card, '') +
      '<span class="itext"><b>' +
      escape(card.name) +
      tag +
      '</b><small>' +
      escape(MKH.text.plainSub(card.subname)) +
      '</small><span class="mini-skills">' +
      skillsHtml(card) +
      '</span><span class="hp-san">체력 ' +
      card.health +
      ' · 정신력 ' +
      card.sanity +
      '</span></span></button>'
    );
  }

  /* 같은 이름의 조사자가 앞에 이미 있는 조사자들의 번호(묶음 딱지를 붙일 것 — 처음 나온 원래 조사자에는 안 붙인다). */
  function laterNamesakes(cards) {
    const seen = new Set();
    return new Set(cards.filter((card) => seen.size === seen.add(card.name).size).map((card) => card.code));
  }

  function pickerTiles() {
    const all = allInvestigators();
    const shared = laterNamesakes(all);
    const cards = all.filter((card) => (!view.pickFaction || card.faction_code === view.pickFaction) && MKH.ui.matchesQuery(card, view.pickQuery));
    return cards.map((card) => pickerTile(card, shared)).join('') || '<p class="hint">맞는 조사자가 없어요.</p>';
  }

  function pickerHtml() {
    return (
      '<p class="lead">조사자를 골라 주세요.</p>' +
      '<div class="bar"><input id="pickQuery" type="search" placeholder="이름 · 특성으로 찾기" value="' +
      escape(view.pickQuery) +
      '">' +
      MKH.ui.factionChips('pick', view.pickFaction, true) +
      '</div><div class="igrid" id="pickGrid">' +
      pickerTiles() +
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
    root().querySelector('.imgbox').open = true;
  }

  /* 12-09 23:00 망령 「끝나면 경험치 정산하고 다음 시나리오 매끄럽게」: 탁자의 「시나리오 끝내기」가 진행 기록에 남긴 정산(log[시나리오].settle[시트])
     가운데 이 시트에 아직 안 넣은 것. 넣은 것은 시트의 settled 에 「진행:시나리오」로 적어 두어 두 번 들어가지 않는다. */
  function pendingSettles(sheet) {
    const done = sheet.settled || [];
    return MKH.store.list('campaigns').flatMap((run) =>
      MKH.campaign
        .allEntries(run)
        .filter(([scen, entry]) => entry.settle && entry.settle[sheet.id] && !done.includes(MKH.campaign.settleKey(run, scen, entry)))
        .map(([scen, entry]) => ({
          key: MKH.campaign.settleKey(run, scen, entry),
          name: entry.name || (MKH.data.card(scen) || MKH.store.get('scenarios', scen) || {}).name || scen,
          row: entry.settle[sheet.id],
        })),
    );
  }

  /* 정산에서 덱을 떠나는 카드 가운데 이 시트의 덱에 있는 것(같이 얻은 카드는 얻는 쪽이 먼저). */
  function settleDrops(sheet, row) {
    return (row.drop || []).filter((code) => sheet.deck[code] && !(row.cards || []).includes(code));
  }

  function settleWords(row, drops) {
    const names = (codes) => codes.map((code) => (MKH.data.card(code) || { name: code }).name).join(', ');
    const cards = row.cards || [];
    return [
      '경험치 +' + row.xp,
      row.physical ? '육체 외상 +' + row.physical : '',
      row.mental ? '정신 외상 +' + row.mental : '',
      cards.length ? '덱에 ' + names(cards) : '',
      drops.length ? '덱에서 빼기 ' + names(drops) : '',
      MKH.campaign.fateWord(row),
    ]
      .filter(Boolean)
      .join(' · ');
  }

  function settleHtml(sheet) {
    return pendingSettles(sheet)
      .map(
        (item) =>
          '<div class="weakbar settlebar"><span>「' +
          escape(item.name) +
          '」 정산: ' +
          escape(settleWords(item.row, settleDrops(sheet, item.row))) +
          '</span><button data-settle="' +
          escape(item.key) +
          '">정산 넣기</button></div>',
      )
      .join('');
  }

  function applySettle(sheet, key) {
    const item = pendingSettles(sheet).find((pending) => pending.key === key);
    if (!item) {
      return '';
    }
    sheet.xp += item.row.xp;
    sheet.physical += item.row.physical;
    sheet.mental += item.row.mental;
    /* 12-17 02:03 결말에서 얻은 카드(리타 챈들러 …)를 덱에 한 장씩. */
    (item.row.cards || []).forEach((code) => (sheet.deck[code] = (sheet.deck[code] || 0) + 1));
    /* 12-23 02:15 결말이 덱에서 빼라는 카드(이븐 가지의 분말 …)는 있는 만큼 모두. */
    const drops = settleDrops(sheet, item.row);
    drops.forEach((code) => delete sheet.deck[code]);
    sheet.settled = (sheet.settled || []).concat(key);
    return '「' + item.name + '」 정산을 넣었어요: ' + settleWords(item.row, drops);
  }

  function summaryHtml(sheet, investigator) {
    const result = MKH.deckrules.check(investigator, sheet.deck);
    const warnings = [];
    if (result.outside.length) {
      warnings.push('덱 규칙 밖 카드 ' + result.outside.length + '종: ' + result.outside.map((code) => MKH.data.card(code).name).join(', '));
    }
    result.overLimit.forEach((item) => warnings.push(MKH.deckrules.describe(item.option) + ' — 지금 ' + item.used + '장'));
    /* 12-17 02:00 연구됨: 캠페인 기록지에서 연구한 뒤에만 덱에 넣을 수 있다. */
    const researched = Object.keys(sheet.deck).filter(MKH.data.isResearched);
    if (researched.length) {
      warnings.push('연구됨 카드 — 기록지에서 연구했는지 확인: ' + researched.map((code) => MKH.data.card(code).name).join(', '));
    }
    result.tabooOver.forEach((item) =>
      warnings.push(
        '금기 — ' + MKH.data.card(item.code).name + (item.limit ? ' 최대 ' + item.limit + '장(지금 ' + item.quantity + '장)' : ' 은(는) 금지예요'),
      ),
    );
    if (result.missing.length) {
      warnings.push('필수 카드가 빠졌어요: ' + result.missing.map((code) => (MKH.data.card(code) || { name: code }).name).join(', '));
    }
    if (result.manual) {
      warnings.push('글로 적힌 조건이 있는 조사자예요. 덱 구성 글을 직접 확인해 주세요.');
    }
    const left = weaknessLeft(sheet, investigator);
    const weakness =
      left > 0 ? '<div class="weakbar"><span>무작위 기본 약점 ' + left + '장을 아직 안 뽑았어요.</span>' + WEAKNESS_BUTTONS + '</div>' : '';
    const offer = view.weakOffer.length ? weaknessOfferHtml() : '';
    const spent = result.xp + customSpent(sheet);
    const sizeClass = result.size === result.need ? 'ok' : 'warn';
    const taboo = MKH.data.state.meta.taboo;
    /* 12-17 팀이 공식 금기를 모두에게 켰으면(팀 시트 탭의 금기 칸) 시트의 칸은 켜진 채 잠근다. */
    const teamOn = MKH.taboo.doc().official;
    const tabooCheck =
      '<label class="check tabooc"><input type="checkbox" id="sheetTaboo"' +
      (sheet.taboo || teamOn ? ' checked' : '') +
      (teamOn ? ' disabled' : '') +
      '> 금기 목록 적용 <span class="hint">' +
      taboo.date +
      ' · ' +
      Object.keys(taboo.cards).length +
      '장' +
      (teamOn ? ' · 팀 전체' : '') +
      '</span></label>';
    return (
      '<div class="meters"><span class="meter ' +
      sizeClass +
      '"><small>덱</small><b>' +
      result.size +
      ' / ' +
      result.need +
      '</b></span><span class="meter' +
      (spent > sheet.xp ? ' warn' : '') +
      '"><small>쓴 경험치</small><b>' +
      spent +
      ' / ' +
      sheet.xp +
      '</b></span></div><div class="meters">' +
      MKH.ui.stepper('xp', sheet.xp, '얻은 경험치') +
      MKH.ui.stepper('physical', sheet.physical, '육체 외상') +
      MKH.ui.stepper('mental', sheet.mental, '정신 외상') +
      '</div>' +
      tabooCheck +
      settleHtml(sheet) +
      weakness +
      offer +
      (warnings.length ? '<ul class="warns">' + warnings.map((line) => '<li>' + escape(line) + '</li>').join('') + '</ul>' : '')
    );
  }

  /* 12-14 망령 「왼쪽에 항목별로 추가 눌러서 갈 수 있게」: 자산 · 사건 · 기술 묶음은 비어 있어도 보이고 머리의 「+ 추가」가 그 종류로 거른 카드 넣기 창을 연다.
     약점(음모)은 아직 뽑을 기본 약점이 남았으면 머리에 뽑기 단추를 둔다. 그 밖의 종류(적 약점 등)는 덱에 있을 때만. */
  const ADD_TYPES = ['asset', 'event', 'skill'];

  function deckRow(sheet, card) {
    const qty =
      '<span class="qtybox"><button class="ghost mini" data-qty="' +
      card.code +
      '" data-by="-1">−</button><b>' +
      sheet.deck[card.code] +
      '</b><button class="ghost mini" data-qty="' +
      card.code +
      '" data-by="1">+</button></span>';
    return MKH.cardview.row(card, qty, { thumb: true });
  }

  function groupHeadHtml(sheet, type, count) {
    const investigator = investigatorOf(sheet);
    const weakButtons = type === 'treachery' && weaknessLeft(sheet, investigator) > 0;
    const add = ADD_TYPES.includes(type) ? '<button class="ghost mini" data-pooladd="' + type + '">+ 추가</button>' : '';
    return (
      '<h3 class="dgroup">' +
      escape(MKH.data.nameOf('types', type)) +
      ' <span class="hint">' +
      count +
      '장</span><span class="sp"></span>' +
      add +
      (weakButtons ? WEAKNESS_BUTTONS : '') +
      '</h3>'
    );
  }

  /* 12-14 망령 「자산도 부위별 분류라던가. 아이콘이라던가」: 자산은 슬롯(손 · 마법 · 액세서리 · 신체 · 조력자 …)마다 기호와 함께 나눈다. */
  function slotGroupsHtml(sheet, cards, list) {
    return MKH.ui
      .bySlot(cards)
      .map(([slot, own]) => {
        const count = own.reduce((sum, card) => sum + sheet.deck[card.code], 0);
        return '<h4 class="slotsub">' + MKH.ui.slotIcon(slot) + escape(slot) + ' <span class="hint">' + count + '장</span></h4>' + list(own);
      })
      .join('');
  }

  function deckHtml(sheet) {
    const cards = Object.keys(sheet.deck)
      .map((code) => MKH.data.card(code))
      .filter(Boolean);
    return DECK_TYPES.map((type) => {
      const own = cards.filter((card) => card.type_code === type).sort(byName);
      if (!own.length && !ADD_TYPES.includes(type)) {
        return '';
      }
      const count = own.reduce((sum, card) => sum + sheet.deck[card.code], 0);
      const list = (cards) => '<div class="clist tight">' + cards.map((card) => deckRow(sheet, card)).join('') + '</div>';
      const rows = !own.length
        ? '<p class="hint dempty">아직 없어요 — 「+ 추가」로 넣어요.</p>'
        : type === 'asset'
          ? slotGroupsHtml(sheet, own, list)
          : list(own);
      return groupHeadHtml(sheet, type, count) + rows;
    }).join('');
  }

  /* 12-09 14:22 망령 「커스텀 카드 제작기」: 커스텀 탭의 「카드」에서 만든 카드(player 표시)도 넣을 카드 목록에 뜬다(이름 옆 「커스텀」 딱지).
     커스텀 약점은 덱 규칙과 상관없이 손으로 넣는 카드라 「덱 규칙에 맞는 카드만」에 걸리지 않는다. */
  function customPool() {
    return MKH.store.list('cards').filter((card) => card.player);
  }

  /* 12-14 망령 「카드넣기도 분류가 자산 이벤트 능력이면 너무 포괄적이잖아. 저거 ui 좀 개선하라니까」: 카드 넣기 창 왼쪽에 거르는 칸을 세로로 —
     종류 · (자산이면) 부위 · 직업 · 레벨 · 특성. 칸마다 지금 조건에서 남는 장수를 붙인다. 거르는 조건은 이 표 하나(열쇠 = view 의 칸). */
  const traitsOf = (card) =>
    String(card.traits || '')
      .split('.')
      .map((trait) => trait.trim())
      .filter(Boolean);
  const POOL_FILTERS = {
    type: (card) => !view.type || card.type_code === view.type,
    slot: (card) => !view.slot || (card.type_code === 'asset' && MKH.ui.slotHome(card) === view.slot),
    faction: (card) => !view.faction || card.faction_code === view.faction,
    level: (card) => LEVELS.find(([value]) => value === view.level)[2](card),
    trait: (card) => !view.trait || traitsOf(card).includes(view.trait),
    own: (card) => !view.own || view.ownCodes.has(card.code),
  };
  const TRAIT_SHOWN = 16;

  /* 12-15 망령 「카드 넣기 리스트에 조사자 전용 카드는 검색이 안 돼서 한 번 빼면 다시 넣을 수 없어요」: 그 조사자의 전용 카드(전용 약점 · 프로모 대체 카드 · 평행 조사자 것까지)도
     카드 넣기 창에 뜬다 — 덱 조건(deck_requirements 의 「card:원래:대체」)에 적힌 카드와, 「investigator:번호」 제한이 이 조사자(평행이면 원래 조사자)를 가리키는 카드.
     덱 규칙 거르기와 상관없이 뜨고, 왼쪽 「전용」 칸으로 그것만 볼 수 있다. */
  const OWN_RESTRICTION = 'investigator';

  function ownCodes(investigator) {
    const mine = [investigator.code, investigator.alternate_of, investigator.duplicate_of].filter(Boolean);
    const required = MKH.deckrules.parseRequirements(investigator.deck_requirements).cards.flat();
    const restricted = MKH.data
      .deckPool()
      .filter((card) => {
        const [kind, ...codes] = String(card.restrictions || '').split(':');
        return kind === OWN_RESTRICTION && codes.some((code) => mine.includes(code));
      })
      .map((card) => card.code);
    return new Set(required.concat(restricted));
  }

  /* 덱 규칙 · 찾는 글까지만 거른 카드(종류 · 부위 · 직업 · 레벨 · 특성은 아직). */
  /* 12-17 02:03 시나리오 카드(리타 챈들러 같은 이야기 자산): 이름으로 찾을 때, 또는 「시나리오 카드 보기」를 켰을 때 같이 보인다(덱 규칙 · 레벨과 상관없이 — 켜면 그것만). */
  function storyMatches() {
    return view.query || view.story ? MKH.data.storyPool().filter((card) => MKH.ui.matchesQuery(card, view.query)) : [];
  }

  function poolBase(investigator) {
    const options = investigator.deck_options || [];
    view.ownCodes = ownCodes(investigator);
    const story = storyMatches();
    story.forEach((card) => view.ownCodes.add(card.code));
    return (view.story ? [] : MKH.data.deckPool().concat(customPool())).concat(story).filter((card) => {
      if (view.ownCodes.has(card.code)) {
        return MKH.ui.matchesQuery(card, view.query);
      }
      const customWeakness = card.custom && Boolean(card.subtype_code);
      if (!(MKH.deckrules.isChoosable(card) || customWeakness)) {
        return false;
      }
      if (view.onlyLegal && !customWeakness && MKH.deckrules.optionIndex(card, options) < 0) {
        return false;
      }
      return MKH.ui.matchesQuery(card, view.query);
    });
  }

  /* 거르는 조건을 모두(skip 은 빼고) 통과하는가. */
  function passes(card, skip) {
    return Object.entries(POOL_FILTERS).every(([key, fits]) => key === skip || fits(card));
  }

  function poolCards(investigator) {
    const compare = SORTS.find(([value]) => value === view.sort)[2];
    return poolBase(investigator)
      .filter((card) => passes(card))
      .sort(compare);
  }

  /* 12-15 망령 「넣는 버튼만 있고 빼는 버튼은 없는데 빼기도 있었으면」 · 「고레벨 카드 넣은 다음에 저레벨 빼는 건 끄고 아래로 내려가서 해야 해서」:
     카드 넣기 창의 카드마다 덱에 있으면 「빼기」, 덱에 같은 이름의 다른 레벨 카드가 있으면 「레벨 n → 바꾸기」(그 카드 한 장을 빼고 이 카드 한 장을 넣는다). */
  function sameNameInDeck(sheet, card) {
    return Object.keys(sheet.deck)
      .map((code) => MKH.data.card(code))
      .filter((other) => other && other.code !== card.code && other.name === card.name && (other.xp || 0) !== (card.xp || 0))
      .sort((left, right) => (left.xp || 0) - (right.xp || 0));
  }

  function swapButton(card, other) {
    return (
      '<button class="ghost mini" data-swap="' +
      escape(card.code) +
      '" data-from="' +
      escape(other.code) +
      '" title="덱의 레벨 ' +
      (other.xp || 0) +
      ' 한 장을 빼고 이 카드를 넣어요">레벨 ' +
      (other.xp || 0) +
      ' → 바꾸기</button>'
    );
  }

  function addBox(sheet, card) {
    const have = sheet.deck[card.code] || 0;
    const code = escape(card.code);
    return (
      '<span class="qtybox">' +
      sameNameInDeck(sheet, card)
        .map((other) => swapButton(card, other))
        .join('') +
      (have ? '<button class="ghost mini" data-qty="' + code + '" data-by="-1" aria-label="빼기">빼기</button><b>' + have + '</b>' : '') +
      '<button class="mini" data-qty="' +
      code +
      '" data-by="1">넣기</button></span>'
    );
  }

  function swapCards(sheet, code, from) {
    changeQuantity(sheet, from, -1);
    changeQuantity(sheet, code, 1);
  }

  /* 그림으로 보기: 카드 그림 타일(눌러서 글 보기, 「넣기」로 덱에). 그림이 없는 카드는 이름 카드로 나온다. */
  function poolTile(sheet, card) {
    const level = card.xp ? '<em class="tlevel">레벨 ' + card.xp + '</em>' : '';
    return (
      '<div class="ctile f-' +
      escape(card.faction_code || 'neutral') +
      (sheet.deck[card.code] ? ' have' : '') +
      '" data-code="' +
      escape(card.code) +
      '">' +
      MKH.locmap.sprite(card.code) +
      level +
      addBox(sheet, card) +
      '</div>'
    );
  }

  function poolHtml(sheet, investigator) {
    const found = poolCards(investigator);
    const shown = found.slice(0, view.shown || MKH.config.listPage);
    const items = shown.map((card) => (view.grid ? poolTile(sheet, card) : MKH.cardview.row(card, addBox(sheet, card), { thumb: true })));
    const more =
      found.length > shown.length
        ? '<button class="ghost more" data-moresheet="1">더 보기 (' + (found.length - shown.length) + '장 남음)</button>'
        : '';
    const empty = found.length ? '' : '<p class="hint">맞는 카드가 없어요. 거르는 조건을 풀어 보세요.</p>';
    return (
      '<p class="hint">' + found.length + '장</p><div class="' + (view.grid ? 'cgrid' : 'clist') + '">' + items.join('') + '</div>' + empty + more
    );
  }

  /* 창 위: 찾기 · 덱 규칙 · 줄 세우기 · 목록/그림. */
  function poolBarHtml() {
    return (
      '<div class="bar"><input id="poolQuery" type="search" placeholder="넣을 카드 찾기 — 이름 · 특성 · 글" value="' +
      escape(view.query) +
      '">' +
      '<label class="hint"><input type="checkbox" id="poolLegal"' +
      (view.onlyLegal ? ' checked' : '') +
      '> 덱 규칙에 맞는 카드만</label>' +
      /* 12-17 02:05 망령 「시트에서 카드 넣기 할 때 시나리오 카드 보기 체크 넣어서 수동으로도 넣을 수 있게」 */
      '<label class="hint"><input type="checkbox" id="poolStory"' +
      (view.story ? ' checked' : '') +
      '> 시나리오 카드 보기</label></div>' +
      '<div class="bar tight">' +
      MKH.ui.chips(
        'psort',
        SORTS.map(([value, label]) => [value, label]),
        view.sort,
      ) +
      '<span class="sp"></span>' +
      MKH.ui.chips(
        'pgrid',
        [
          ['', '목록'],
          ['1', '그림'],
        ],
        view.grid ? '1' : '',
      ) +
      '</div>'
    );
  }

  /* 왼쪽 칸 한 덩이: [값, 글(HTML), 장수]. 0장인 칸은 흐리게(지금 고른 칸은 남긴다). */
  function sideGroupHtml(title, name, items, current) {
    const buttons = items.map(
      ([value, label, count]) =>
        '<button class="popt' +
        (value === current ? ' on' : '') +
        (count || value === current ? '' : ' none') +
        '" data-' +
        name +
        '="' +
        escape(value) +
        '"><span>' +
        label +
        '</span><small>' +
        count +
        '</small></button>',
    );
    return '<section><h5>' + escape(title) + '</h5><div class="popts">' + buttons.join('') + '</div></section>';
  }

  function countBy(cards, keyOf) {
    const counts = new Map();
    cards.forEach((card) => [].concat(keyOf(card)).forEach((key) => counts.set(key, (counts.get(key) || 0) + 1)));
    return counts;
  }

  function poolSideHtml(investigator) {
    const base = poolBase(investigator);
    const left = (skip) => base.filter((card) => passes(card, skip));
    const types = countBy(left('type'), (card) => card.type_code);
    const typeItems = [['', '모두', left('type').length]].concat(
      DECK_TYPES.slice(0, 3).map((type) => [type, escape(MKH.data.nameOf('types', type)), types.get(type) || 0]),
    );
    const slots = countBy(
      left('slot').filter((card) => card.type_code === 'asset'),
      (card) => MKH.ui.slotHome(card),
    );
    const slotItems = [['', '모두', left('slot').length]].concat(
      MKH.ui.SLOTS.map(([name]) => name)
        .concat(MKH.ui.NO_SLOT)
        .map((name) => [name, MKH.ui.slotIcon(name) + escape(name), slots.get(name) || 0]),
    );
    const factions = countBy(left('faction'), (card) => card.faction_code);
    const factionItems = [['', '모두', left('faction').length]].concat(
      ['guardian', 'seeker', 'rogue', 'mystic', 'survivor', 'neutral'].map((code) => [code, MKH.ui.factionLabel(code), factions.get(code) || 0]),
    );
    const levelBase = left('level');
    const levelItems = LEVELS.map(([value, label, fits]) => [value, escape(label), levelBase.filter(fits).length]);
    const traits = [...countBy(left('trait'), traitsOf).entries()].sort((one, two) => two[1] - one[1] || one[0].localeCompare(two[0], 'ko'));
    const shownTraits = traits.slice(0, TRAIT_SHOWN).concat(traits.filter(([name], index) => index >= TRAIT_SHOWN && name === view.trait));
    const traitItems = [['', '모두', left('trait').length]].concat(shownTraits.map(([name, count]) => [name, escape(name), count]));
    const ownLeft = left('own');
    const ownItems = [
      ['', '모두', ownLeft.length],
      ['1', '이 조사자 전용', ownLeft.filter((card) => view.ownCodes.has(card.code)).length],
    ];
    return (
      '<aside class="pside">' +
      (view.ownCodes.size ? sideGroupHtml('전용', 'pown', ownItems, view.own) : '') +
      sideGroupHtml('종류', 'ptype', typeItems, view.type) +
      (view.type === 'asset' ? sideGroupHtml('부위', 'pslot', slotItems, view.slot) : '') +
      sideGroupHtml('직업', 'pfaction', factionItems, view.faction) +
      sideGroupHtml('레벨', 'plevel', levelItems, view.level) +
      sideGroupHtml('특성', 'ptrait', traitItems, view.trait) +
      '</aside>'
    );
  }

  /* 시트 머리: 얼굴 · 이름 · 능력치를 한 줄로. 조사자 카드 전체와 그림 바꾸기는 접이 안에(큰 초상이 화면을 다 차지하던 것을 줄였다). */
  function heroHtml(sheet, investigator) {
    return (
      '<div class="hero f-' +
      escape(investigator.faction_code || 'neutral') +
      '">' +
      faceHtml(investigator, sheet.portrait) +
      '<div class="heromain"><input id="sheetName" class="heroname" aria-label="시트 이름" value="' +
      escape(sheet.name) +
      '"><span class="herosub">' +
      escape(investigator.name) +
      (investigator.subname ? ' · ' + escape(investigator.subname) : '') +
      ' · ' +
      MKH.ui.factionLabel(investigator.faction_code) +
      '</span><span class="herostats"><span class="mini-skills">' +
      skillsHtml(investigator) +
      '</span><span class="hp-san">체력 ' +
      investigator.health +
      ' · 정신력 ' +
      investigator.sanity +
      '</span></span></div>' +
      MKH.sheetview.openButton('data-onepage') +
      '</div>'
    );
  }

  /* 12-14 망령 「카드 넣기 부분은 UI 개선해서 아예 별도의 창으로 뜨게」: 시트는 왼쪽 = 머리 · 요약 · 덱(묶음마다 「+ 추가」), 오른쪽 = 덱 분석 · 누른 카드 글 · 메모.
     카드 넣기는 「카드 넣기」나 묶음의 「+ 추가」로 여는 창(poolModalHtml)이다 — 휴대폰에서 「내 덱 / 카드 넣기」로 오가던 나눔도 없앴다. */
  function deckPaneHtml(sheet, investigator) {
    return (
      '<div>' +
      heroHtml(sheet, investigator) +
      MKH.sheetver.html(sheet) +
      '<div id="sheetSummary">' +
      summaryHtml(sheet, investigator) +
      '</div>' +
      '<details class="imgbox"><summary>그림 바꾸기 <span class="hint">초상 · 스탠딩</span></summary>' +
      MKH.ui.imageSlotsHtml(sheet) +
      '</details>' +
      '<details class="herocard"><summary>조사자 카드 보기 <span class="hint">능력 · 덱 구성 조건</span></summary>' +
      MKH.cardview.render(shownInvestigator(sheet, investigator), { noArt: investigator.custom }) +
      '</details>' +
      '<div class="bar deckbar"><h3>덱</h3><span class="sp"></span><button data-pooladd="">카드 넣기</button></div>' +
      '<div id="sheetDeck">' +
      deckHtml(sheet) +
      '</div></div>'
    );
  }

  /* ── 맞춤형 카드 향상(12-17 00:31 「맞춤형 카드 향상기능 없데」) ──
     덱의 맞춤형 카드를 누르면 글 아래에 향상 칸: 칸마다 xp 개의 □ 를 눌러 칠하고(□ 하나 = 경험치 1 — 「쓴 경험치」에 더함), 다 칠한 칸이 열린다.
     고르는 향상(특성 · 능력 하나 고르기)은 연 뒤에 적는 칸. 적은 값은 시트의 custom[카드] · customNote[카드][칸] — 탁자가 펼 때 받아 간다. */
  function customSpent(sheet) {
    return Object.entries(sheet.custom || {})
      .filter(([code]) => sheet.deck[code])
      .reduce((sum, [code, filled]) => sum + MKH.data.customState(code, filled).spent, 0);
  }

  /* 향상 칸의 「고른 것」: 능력을 고르는 칸(choose_skill — 살아있는 잉크)은 넷 중에서, 그 밖은 글로. 탁자는 이 글에서 능력 이름을 읽는다(12-17 02:52). */
  const SKILL_CHOICES = ['의지', '지식', '힘', '민첩'];

  function customNoteHtml(code, index, choice, value) {
    const key = `data-customnote="${escape(code)}|${index}"`;
    if (choice === 'choose_skill') {
      const options = ['']
        .concat(SKILL_CHOICES)
        .map((skill) => `<option value="${skill}"${skill === value ? ' selected' : ''}>${skill || '능력 고르기'}</option>`);
      return `<select class="customnote" ${key}>${options.join('')}</select>`;
    }
    return `<input class="customnote" ${key} value="${escape(value)}" placeholder="고른 것 (카드 글대로)">`;
  }

  function customPanelHtml(sheet, code) {
    if (!sheet.deck[code] || !MKH.data.isCustomizable(code)) {
      return '';
    }
    const state = MKH.data.customState(code, (sheet.custom || {})[code]);
    const notes = (sheet.customNote || {})[code] || {};
    const rows = state.options.map((item, index) => {
      const boxes = Array.from(
        { length: item.xp },
        (unused, box) =>
          `<button class="cbox${box < item.filled ? ' on' : ' ghost'}" data-custombox="${escape(code)}|${index}|${box + 1}" title="경험치 1">${box < item.filled ? '■' : '□'}</button>`,
      ).join('');
      const note = item.choice && item.open ? customNoteHtml(code, index, item.option.choice, notes[index] || '') : '';
      return `<div class="customrow${item.open ? ' open' : ''}"><span class="cboxes">${boxes}</span><span class="cline">${MKH.text.markup(item.line.replace(/^□+\s*/, ''))}</span>${note}</div>`;
    });
    return `<div class="custompanel"><h4>향상 <span class="hint">□ 하나에 경험치 1 · 이 카드에 ${state.spent}</span></h4>${rows.join('')}</div>`;
  }

  function peekHtml(sheet, code) {
    return MKH.cardview.render(MKH.data.card(code)) + customPanelHtml(sheet, code);
  }

  /* □ 를 누르면 그 수까지 칠한다(칠한 마지막 □ 를 다시 누르면 하나 지운다). */
  function setCustomBox(sheet, key) {
    const [code, index, box] = key.split('|');
    sheet.custom = sheet.custom || {};
    const filled = (sheet.custom[code] || []).slice();
    filled[Number(index)] = (filled[Number(index)] || 0) === Number(box) ? Number(box) - 1 : Number(box);
    sheet.custom[code] = filled;
  }

  function sidePaneHtml(sheet) {
    const peek = MKH.data.card(view.peek);
    return (
      '<aside class="sheetside"><div id="sheetStats">' +
      MKH.deckstats.html(sheet.deck) +
      '</div><div id="deckPeek" class="peek">' +
      (peek && !view.poolOpen ? peekHtml(sheet, view.peek) : '<p class="hint">덱의 카드를 누르면 여기에서 글로 읽어요.</p>') +
      '</div><label class="note"><span>메모</span><textarea id="sheetNotes" rows="4" placeholder="캠페인 기록, 약점, 이야기 자산 …">' +
      escape(sheet.notes) +
      '</textarea></label></aside>'
    );
  }

  function poolSizeHtml(sheet, investigator) {
    const result = MKH.deckrules.check(investigator, sheet.deck);
    return '덱 ' + result.size + ' / ' + result.need;
  }

  /* 카드 넣기 창. 바깥(덮개)이나 「닫기」 · Esc 로 닫는다. */
  function poolModalHtml(sheet, investigator) {
    if (!view.poolOpen) {
      return '';
    }
    const peek = MKH.data.card(view.peek);
    return (
      '<div class="poolmodal" data-poolclose="1"><section class="poolpanel"><div class="bar poolhead"><h3>카드 넣기</h3><span class="hint" id="poolSize">' +
      poolSizeHtml(sheet, investigator) +
      '</span><span class="sp"></span><button class="ghost mini" data-poolclose="1">닫기</button></div>' +
      poolBarHtml() +
      '<div class="poolbody"><div id="poolSide">' +
      poolSideHtml(investigator) +
      '</div><div id="sheetPool">' +
      poolHtml(sheet, investigator) +
      '</div><div id="sheetPeek" class="peek">' +
      (peek ? MKH.cardview.render(peek) : '<p class="hint">카드를 누르면 여기에서 글로 읽어요.</p>') +
      '</div></div></section></div>'
    );
  }

  function builderHtml(sheet, investigator) {
    return '<div class="cols sheetcols">' + deckPaneHtml(sheet, investigator) + sidePaneHtml(sheet) + '</div>';
  }

  /* 조우 자료(시나리오 카드)를 한 번 받아 둔다 — 덱에 든 이야기 자산을 그리고, 이름 찾기에 시나리오 카드를 같이 띄우려고. */
  function loadStoryCards() {
    if (!MKH.data.state.encounter && !view.storyLoading) {
      view.storyLoading = MKH.data.loadEncounter().then(draw, (error) => MKH.app.status(error.message));
    }
  }

  function overlaysHtml(sheet, investigator) {
    return poolModalHtml(sheet, investigator) + (view.onepage ? MKH.sheetview.html(sheet, investigator) : '');
  }

  /* 카드 글을 옆 칸과(넓은 화면) 아래에서 올라온 판에(좁은 화면) 같이 채운다. */
  function showPeek(sheet) {
    const text = !view.peek ? '' : view.poolOpen ? MKH.cardview.render(MKH.data.card(view.peek)) : peekHtml(sheet, view.peek);
    MKH.dom.byId(view.poolOpen ? 'sheetPeek' : 'deckPeek').innerHTML = text || '<p class="hint">카드를 누르면 여기에서 글로 읽어요.</p>';
    MKH.peeksheet.show(root(), text);
    root()
      .querySelectorAll('.weakpick')
      .forEach((tile) => tile.classList.toggle('on', tile.dataset.weak === view.peek));
  }

  function draw() {
    loadStoryCards();
    if (!current()) {
      view.id = (MKH.store.list('sheets')[0] || {}).id || '';
    }
    const sheet = current();
    const investigator = investigatorOf(sheet);
    MKH.taboo.apply(Boolean(sheet && sheet.taboo));
    const emptyHint = MKH.store.canCreate('sheets')
      ? '「새 시트」를 눌러 조사자를 만들어 보세요.'
      : '아직 앉은 자리가 없어요. GM 에게 자리를 받으면 여기에서 조사자를 만들 수 있어요.';
    let body = '<p class="hint empty">' + emptyHint + '</p>';
    if (sheet) {
      /* 조사자를 고르는 중이어도 남긴 판이 있으면 판 접이를 위에 보인다(판을 불러와 조사자째 되돌릴 수 있게). */
      body = investigator ? builderHtml(sheet, investigator) : ((sheet.versions || []).length ? MKH.sheetver.html(sheet) : '') + pickerHtml();
    }
    /* 덮는 창(카드 넣기 · 한 장 보기)은 카드 밖에 둔다 — 세션 노트의 밝은 테마는 카드에 filter 가 걸려 그 안의 고정 창이 카드에 갇힌다. */
    root().innerHTML =
      '<section class="card">' + topBarHtml() + body + '</section>' + (sheet && investigator ? overlaysHtml(sheet, investigator) : '');
  }

  /* 덱 장수만 바뀌었을 때: 요약 · 덱 · 넣기 목록만 다시 그린다. */
  function redrawDeck() {
    const sheet = current();
    const investigator = investigatorOf(sheet);
    MKH.dom.byId('sheetSummary').innerHTML = summaryHtml(sheet, investigator);
    MKH.dom.byId('sheetStats').innerHTML = MKH.deckstats.html(sheet.deck);
    MKH.dom.byId('sheetDeck').innerHTML = deckHtml(sheet);
    if (view.poolOpen) {
      MKH.dom.byId('sheetPool').innerHTML = poolHtml(sheet, investigator);
      MKH.dom.byId('poolSide').innerHTML = poolSideHtml(investigator);
      MKH.dom.byId('poolSize').textContent = poolSizeHtml(sheet, investigator);
    }
  }

  function changeQuantity(sheet, code, by) {
    const card = MKH.data.card(code);
    const taboo = MKH.data.tabooOf(code) || {};
    const limit = taboo.deck_limit !== undefined ? taboo.deck_limit : card.deck_limit === undefined ? 2 : card.deck_limit;
    const next = Math.max(0, Math.min(Math.max(limit, card.quantity || 1), (sheet.deck[code] || 0) + by));
    if (next) {
      sheet.deck[code] = next;
    } else {
      delete sheet.deck[code];
    }
    MKH.store.put('sheets', sheet);
  }

  /* 가져온 덱은 새 시트로 둔다. 새 시트를 만들 수 없는 자리(세션 노트의 PL)에서는 지금 시트의 조사자 · 덱을 가져온 것으로 바꾼다. */
  /* 12-15 망령 「조사자를 바꾸니까 덱이 사라지는 게 아니라 그 상태로 증식」: 덱 가져오기가 새 시트를 만들 수 있는 자리(GM · 제작기)에서는 늘 새 시트를 만들어,
     가져올 때마다 시트가 하나씩 늘었다. 열어 둔 시트가 있으면 그 시트에 덮는다(초상 · 스탠딩 · 외상 · 메모 · 정산 · 판은 그대로, 덮기 전 덱은 「가져오기 전」 판으로).
     열어 둔 시트가 없을 때만 새 시트. 덮었으면 true. */
  const IMPORT_KEEPS = ['id', 'portrait', 'standing', 'physical', 'mental', 'notes', 'settled', 'versions'];

  function keepImported(sheet) {
    const old = current();
    if (old) {
      MKH.sheetver.keep(old, '가져오기 전');
      IMPORT_KEEPS.filter((key) => old[key] !== undefined).forEach((key) => {
        sheet[key] = old[key];
      });
    }
    MKH.store.put('sheets', sheet);
    view.id = sheet.id;
    return Boolean(old);
  }

  async function importDeck() {
    const input = MKH.dom.byId('deckUrl').value;
    MKH.app.status('덱을 가져오는 중이에요.');
    try {
      const { sheet, unknown } = await MKH.deckimport.run(input);
      const onto = keepImported(sheet);
      const where = onto ? '지금 시트에 덱을 가져왔어요(앞의 덱은 「덱 판」에 남겼어요).' : '덱을 새 시트로 가져왔어요.';
      MKH.app.status(where + (unknown ? ' 데이터에 없는 카드 ' + unknown + '종은 뺐어요.' : ''));
      draw();
    } catch (error) {
      MKH.app.status(error.message);
    }
  }

  /* 덱을 글로 복사한다(채팅 · 메모에 붙여 넣는 용도). 복사를 막아 둔 브라우저에서는 그렇다고 알린다. */
  function copyDeck(sheet) {
    const text = MKH.deckstats.asText(sheet.name || '조사자 덱', sheet.deck);
    navigator.clipboard.writeText(text).then(
      () => MKH.app.status('덱 목록을 복사했어요.'),
      () => MKH.app.status('이 브라우저에서는 복사하지 못했어요.'),
    );
  }

  function drawWeaknessAndTell(sheet) {
    const name = drawWeakness(sheet);
    MKH.app.status(name ? MKH.text.josa('기본 약점 「' + name + '」을(를) 뽑아 덱에 넣었어요.') : '뽑을 기본 약점이 남아 있지 않아요.');
    redrawDeck();
  }

  /* 카드 넣기 목록의 거르기 · 줄 세우기 딱지: data-<이름> → view 의 칸. 누르면 목록을 처음부터 다시 보인다. */
  const POOL_PICKS = { pown: 'own', ptype: 'type', pslot: 'slot', pfaction: 'faction', plevel: 'level', ptrait: 'trait', psort: 'sort' };

  function pickPoolFilter(data) {
    const name = Object.keys(POOL_PICKS).find((key) => data[key] !== undefined);
    if (name) {
      view[POOL_PICKS[name]] = data[name];
      Object.assign(view, name === 'ptype' ? { slot: '', trait: '' } : {});
    } else if (data.pgrid !== undefined) {
      view.grid = data.pgrid === '1';
    } else {
      return false;
    }
    view.shown = 0;
    return true;
  }

  /* 한 장 보기가 열려 있으면 그 안의 눌림은 한 장 보기가 받는다. 받았으면 true. */
  function onePageClick(event) {
    const told = view.onepage ? MKH.sheetview.handle(event) : false;
    if (told === 'close') {
      view.onepage = false;
      draw();
    }
    return Boolean(told);
  }

  /* 카드 넣기 창 바깥(덮개)을 누르면 닫는다 — 창 안의 눌림은 덮개까지 올라와도 target 이 덮개가 아니다. */
  function closePoolOnBackdrop(event) {
    if (view.poolOpen && event.target.classList.contains('poolmodal')) {
      Object.assign(view, { poolOpen: false, peek: '' });
      draw();
      return true;
    }
    return false;
  }

  /* 12-22 망령 「넣어둬」: 시트 지우기는 확인 없이 바로 지워졌다 — 시나리오 제작처럼 한 번 더 눌러야 지운다(다른 곳을 누르면 풀린다).
     첫 눌림이면 true(그 눌림은 여기서 끝). */
  function armedDrop(event) {
    const button = event.target.closest('button');
    const data = button ? button.dataset : {};
    const state = MKH.ui.armStep(view, data);
    if (state === 'armed') {
      MKH.app.status(`「${current().name || '이름 없는 시트'}」 시트를 지우려면 「정말 지우기」를 한 번 더 눌러 주세요.`);
    }
    if (state === 'armed' || (state === 'cleared' && !data.arm)) {
      draw();
    }
    return state === 'armed';
  }

  function onClick(event) {
    if (armedDrop(event) || onePageClick(event) || closePoolOnBackdrop(event)) {
      return;
    }
    if (current() && MKH.ui.handleImageEvent(event, current(), imageChanged)) {
      return;
    }
    const target = event.target.closest('button, .crow, .ctile');
    if (!target) {
      return;
    }
    const data = target.dataset;
    const sheet = current();
    const told = MKH.sheetver.handle(data, sheet);
    if (told !== null) {
      MKH.store.put('sheets', sheet);
      MKH.app.status(told);
      draw();
      return;
    }
    if (data.onepage) {
      view.onepage = true;
    } else if (data.importdeck) {
      importDeck();
      return;
    } else if (data.copydeck) {
      copyDeck(sheet);
      return;
    } else if (data.drawweak) {
      view.weakOffer = [];
      drawWeaknessAndTell(sheet);
      return;
    } else if (data.weakoffer) {
      view.weakOffer = offerWeaknesses(sheet);
    } else if (data.weakcancel) {
      view.weakOffer = [];
    } else if (data.weakchoose) {
      const name = addWeakness(sheet, MKH.data.card(data.weakchoose));
      view.weakOffer = [];
      MKH.app.status(MKH.text.josa('기본 약점 「' + name + '」을(를) 골라 덱에 넣었어요.'));
    } else if (data.settle) {
      MKH.app.status(applySettle(sheet, data.settle));
      MKH.store.put('sheets', sheet);
    } else if (data.copysheet) {
      duplicate(sheet);
    } else if (pickPoolFilter(data)) {
      /* view 만 바뀌었다 — 아래에서 다시 그린다. */
    } else if (data.newsheet) {
      newSheet();
    } else if (data.sheetpick) {
      view.id = data.sheetpick;
      /* 12-15 16:43: 세션 노트의 계정 PL 이 다른 제 자리의 시트를 고르면 그 자리로 바꿔 앉는다(세션 노트가 화면을 다시 연다). */
      if (MKH.store.useSheet && MKH.store.useSheet(data.sheetpick)) {
        return;
      }
    } else if (data.pick !== undefined) {
      view.pickFaction = data.pick;
    } else if (data.choose) {
      choose(sheet, data.choose);
    } else if (data.repick) {
      repick(sheet);
    } else if (data.dropsheet) {
      MKH.store.remove('sheets', sheet.id);
      view.id = '';
    } else if (data.swap) {
      swapCards(sheet, data.swap, data.from);
      redrawDeck();
      return;
    } else if (data.qty) {
      changeQuantity(sheet, data.qty, Number(data.by));
      redrawDeck();
      return;
    } else if (data.custombox) {
      setCustomBox(sheet, data.custombox);
      MKH.store.put('sheets', sheet);
      showPeek(sheet);
      MKH.dom.byId('sheetSummary').innerHTML = summaryHtml(sheet, investigatorOf(sheet));
      return;
    } else if (data.step) {
      sheet[data.step] = Math.max(0, sheet[data.step] + Number(data.by));
      MKH.store.put('sheets', sheet);
      MKH.dom.byId('sheetSummary').innerHTML = summaryHtml(sheet, investigatorOf(sheet));
      return;
    } else if (data.pooladd !== undefined) {
      Object.assign(view, { poolOpen: true, type: data.pooladd, slot: '', trait: '', own: '', shown: 0, peek: '' });
    } else if (data.poolclose) {
      Object.assign(view, { poolOpen: false, peek: '' });
    } else if (data.moresheet) {
      view.shown = (view.shown || MKH.config.listPage) + MKH.config.listPage;
    } else if (data.peekclose) {
      view.peek = '';
      showPeek(sheet);
      return;
    } else if (data.code) {
      view.peek = view.peek === data.code ? '' : data.code;
      showPeek(sheet);
      return;
    } else {
      return;
    }
    draw();
    /* 묶음 머리의 「3장 뽑아 하나 고르기」는 요약 칸에 뜨므로 그리로 데려간다. */
    if (data.weakoffer) {
      root().querySelector('.weakoffer').scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }

  /* 늦춰 부르므로 이벤트가 아니라 글 칸을 받는다 — 붙은 묶음(shadow root) 안에서는 처리가 끝난 이벤트의 target 이 비기 때문. */
  function onInput(field) {
    const sheet = current();
    const id = field.id;
    if (id === 'pickQuery') {
      view.pickQuery = field.value.trim();
      MKH.dom.byId('pickGrid').innerHTML = pickerTiles();
    } else if (id === 'poolQuery') {
      view.query = field.value.trim();
      view.shown = 0;
      MKH.dom.byId('sheetPool').innerHTML = poolHtml(sheet, investigatorOf(sheet));
      MKH.dom.byId('poolSide').innerHTML = poolSideHtml(investigatorOf(sheet));
    } else if (field.dataset.customnote) {
      const [code, index] = field.dataset.customnote.split('|');
      sheet.customNote = sheet.customNote || {};
      sheet.customNote[code] = Object.assign({}, sheet.customNote[code], { [index]: field.value });
      MKH.store.put('sheets', sheet);
    } else if (field.dataset.vername) {
      MKH.sheetver.rename(sheet, field.dataset.vername, field.value);
      MKH.store.put('sheets', sheet);
    } else if (id === 'sheetName' || id === 'sheetNotes') {
      sheet[id === 'sheetName' ? 'name' : 'notes'] = field.value;
      MKH.store.put('sheets', sheet);
    }
  }

  function onChange(event) {
    if (current() && MKH.ui.handleImageEvent(event, current(), imageChanged)) {
      return;
    }
    if (event.target.id === 'sheetTaboo') {
      const sheet = current();
      sheet.taboo = event.target.checked;
      MKH.store.put('sheets', sheet);
      draw();
    } else if (event.target.id === 'poolLegal') {
      view.onlyLegal = event.target.checked;
      redrawDeck();
    } else if (event.target.id === 'poolStory') {
      view.story = event.target.checked;
      redrawDeck();
    }
  }

  function init() {
    const element = root();
    element.addEventListener('click', onClick);
    const onInputLater = MKH.ui.debounce(onInput, 150);
    element.addEventListener('input', (event) => onInputLater(event.target));
    element.addEventListener('change', onChange);
    element.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && view.poolOpen) {
        Object.assign(view, { poolOpen: false, peek: '' });
        draw();
      }
    });
    /* toggle 은 올라오지 않으므로 잡는 단계에서 듣는다 — 판 접이를 펼친 채로 다시 그리기 위해. */
    element.addEventListener('toggle', (event) => event.target.matches('.sheetvers') && MKH.sheetver.setOpen(event.target.open), true);
    MKH.cardview.bindArt(element);
    draw();
  }

  return { init, show: draw, choose, shownInvestigator };
})();
