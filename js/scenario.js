/* 시나리오 DB 탭: 캠페인 → 시나리오 → 조우 카드. 공식 시나리오와 오리지널 시나리오를 같은 화면으로 본다.
   원본에 없는 준비 · 함께 쓰는 조우 세트는 시나리오 문서에, 파티 · 혼돈 주머니 · 진행 기록은 캠페인 진행(campaign.js)에 둔다.
   12-09 망령 「오리지널 시나리오 제작도 좀 해볼 수 있게」: 오리지널은 종류별 「추가」 단추로 카드를 만들고 공식 조우 세트를 섞어 쓴다. */
MKH.scenario = (function () {
  const { escape } = MKH.text;
  const root = () => MKH.dom.byId('tab-scen');
  const CUSTOM = 'custom';
  const view = { cycle: 'core', open: '', card: '', pane: 'cards', armed: '', importQuery: '', setQuery: '' };
  /* 시나리오 화면의 속 탭. 길게 한 줄로 늘어놓지 않으려고 나눈다(12-09 망령 「초반 UI 가 투박」). */
  const PANES = [
    ['cards', '구성 카드'],
    ['setup', '준비 · 혼돈 주머니'],
    ['log', '진행 기록'],
  ];
  /* 12-09 15:37 망령 「자작 시나리오 제작도 저거랑 연동해서, 또 ui를 참고해서 개선해둬」: 오리지널 시나리오는 만드는 차례대로 —
     카드 → 조우 세트 · 준비 → 탁자 자동화(참조 카드의 구문) → 진행 기록. */
  /* 12-15 18:23 망령 「시나리오 제작기도 ui랑 기능 개선 검토 해봐」 → 「다~~~ 해봐」: 장소 배치(판에 놓기) · 도입 글과 결말 갈래를 더했다(조각은 js/scenmake.js). */
  const CUSTOM_PANES = [
    ['cards', '① 구성 카드'],
    ['layout', '② 장소 배치'],
    ['setup', '③ 조우 덱'],
    ['story', '④ 도입 · 결말'],
    ['auto', '⑤ 탁자 자동화'],
    ['log', '⑥ 진행 기록'],
  ];
  /* 오리지널에서 묶음이 비었을 때 보이는 풀이. */
  const TYPE_HINTS = {
    agenda: '시간이 흐르면 진행되는 나쁜 일. 파멸이 차면 다음 단계로 넘어가요.',
    act: '조사자들이 이루려는 일. 단서를 모으면 다음 단계로 넘어가요.',
    location: '조사자가 돌아다니는 곳. 장막 · 단서를 적어요.',
    enemy: '조우 덱에서 나오는 적.',
    treachery: '조우 덱에서 나오는 나쁜 일(음모).',
    asset: '시나리오가 건네는 자산(동료 · 물건). 자산 틀 그림으로 그려지고, 탁자에서는 따로 둔 카드로 놓여요.',
    story: '읽을거리 · 결말 카드.',
    key: '열쇠 토큰.',
  };
  /* 묶음 이름을 따로 부르는 종류. */
  const TYPE_NAMES = { asset: '이야기 자산' };
  /* 조우 덱에 섞이는 종류. */
  const DECK_TYPES = ['enemy', 'treachery'];
  /* 펴기 전에 볼 것: [걸리는지(시나리오) → 참, 알릴 글]. */
  const CHECKS = [
    [(scenario) => !countOf(scenario, 'agenda'), '주요사건이 없어요.'],
    [(scenario) => !countOf(scenario, 'act'), '주요목적이 없어요.'],
    [(scenario) => !countOf(scenario, 'location'), '장소가 없어요.'],
    [(scenario) => !deckSize(scenario), '조우 덱이 비어 있어요 — 적 · 음모를 만들거나 공식 조우 세트를 넣어요.'],
    [
      (scenario) => countOf(scenario, 'location') && !placesLocations(scenario),
      '장소를 아직 판에 안 놓았어요 — 탁자에서 손으로 놓게 돼요(「② 장소 배치」).',
    ],
  ];
  /* 짝지어 나란히 놓는 묶음(주요사건 | 주요목적)과 두 줄로 놓는 묶음. */
  const PAIRED = ['agenda', 'act'];
  /* 시나리오 화면에 보이는 묶음 순서. */
  const SECTIONS = ['agenda', 'act', 'location', 'enemy', 'treachery', 'asset', 'story', 'key'];

  /* 화면이 쓰는 시나리오 꼴: { id, name, custom, reference(참조 카드), own(자기 카드들), doc(저장 문서) } */
  function officialScenario(reference) {
    const own = MKH.data.state.encounter.filter((card) => card.encounter_code === reference.encounter_code && !card.hidden);
    return {
      id: reference.code,
      name: reference.name,
      custom: false,
      reference,
      own,
      scene: MKH.data.sceneOf(reference.code),
      doc: MKH.store.get('scenarios', reference.code) || { id: reference.code, gmOnly: true },
    };
  }

  function customScenario(doc) {
    const own = doc.cards.map((code) => MKH.store.get('cards', code)).filter(Boolean);
    return { id: doc.id, name: doc.name, custom: true, reference: own.find((card) => card.type_code === 'scenario'), own, doc };
  }

  function customScenarios() {
    return MKH.store
      .list('scenarios')
      .filter((doc) => doc.custom)
      .map(customScenario);
  }

  function scenarios() {
    if (view.cycle === CUSTOM) {
      return customScenarios();
    }
    return MKH.data.state.encounter.filter((card) => card.type_code === 'scenario' && MKH.data.cycleOf(card) === view.cycle).map(officialScenario);
  }

  function opened() {
    return scenarios().find((scenario) => scenario.id === view.open) || null;
  }

  /* 지우기는 두 번 눌러야 한다(12-15: 확인 없이 바로 지워졌다) — 처음 누르면 단추가 「정말 지우기」로 바뀌고(view.armed), 다른 곳을 누르면 풀린다. */
  function dropButton(key, attribute, label) {
    const armed = view.armed === key;
    return `<button class="${armed ? 'danger' : 'ghost'} mini" ${attribute} data-arm="${escape(key)}">${armed ? '정말 지우기' : label}</button>`;
  }

  function newCustom() {
    const reference = MKH.cardedit.blank('scenario', {
      gmOnly: true,
      name: '새 시나리오',
      text: '[skull]: −1.\n[cultist]: −2.\n[tablet]: −3.',
      back_text: '[skull]: −2.\n[cultist]: −3.\n[tablet]: −4.',
    });
    MKH.store.put('cards', reference);
    const doc = { id: MKH.store.newId('sc'), custom: true, gmOnly: true, name: '새 시나리오', cards: [reference.code], sets: [], setup: '' };
    MKH.store.put('scenarios', doc);
    view.cycle = CUSTOM;
    view.open = doc.id;
    view.card = reference.code;
  }

  function warningsOf(scenario) {
    return CHECKS.filter(([fails]) => fails(scenario)).map(([, note]) => note);
  }

  function listRow(scenario) {
    const sub = scenario.custom ? '오리지널' : MKH.data.nameOf('packs', scenario.reference.pack_code);
    const done = MKH.campaign.isDone(scenario.id) ? '<span class="donemark" title="끝냄">완료</span>' : '';
    const warnings = scenario.custom ? warningsOf(scenario).length : 0;
    const state = !scenario.custom
      ? ''
      : warnings
        ? `<span class="scwarn" title="펴기 전에 볼 것 ${warnings}">확인 ${warnings}</span>`
        : '<span class="scok">준비됨</span>';
    return (
      `<button class="srow${scenario.id === view.open ? ' on' : ''}" data-open="${scenario.id}"${scenario.custom ? ' data-cycle="custom"' : ''}>` +
      `<b>${escape(scenario.name)}${done}</b><small>${escape(sub)}${state}</small></button>`
    );
  }

  /* 왼쪽 목록: 오리지널 시나리오는 늘 맨 위 묶음(준비 상태 딱지), 그 아래에 확장을 골라 보는 공식 시나리오. */
  function listHtml() {
    const options = MKH.data
      .cycles()
      .map((cycle) => `<option value="${cycle.code}"${cycle.code === view.cycle ? ' selected' : ''}>${escape(cycle.name)}</option>`);
    const mine = customScenarios().map(listRow);
    const official = view.cycle === CUSTOM ? [] : scenarios().map(listRow);
    return (
      '<div class="slisthead"><b>오리지널 시나리오</b><button class="mini" data-newscen="1">＋ 만들기</button></div>' +
      `<div class="slist mine">${mine.join('') || '<p class="hint">아직 만든 시나리오가 없어요.</p>'}</div>` +
      '<div class="slisthead"><b>공식 시나리오</b></div>' +
      `<select id="scenCycle" aria-label="확장 고르기">${view.cycle === CUSTOM ? '<option value="custom" selected>확장 고르기…</option>' : ''}${options.join('')}</select>` +
      `<div class="slist">${official.join('') || (view.cycle === CUSTOM ? '' : '<p class="hint">이 확장에는 시나리오 참조 카드가 없어요.</p>')}</div>`
    );
  }

  const typeName = (type) => TYPE_NAMES[type] || MKH.data.nameOf('types', type);

  function countOf(scenario, type) {
    return scenario.own.filter((card) => card.type_code === type).reduce((sum, card) => sum + (card.quantity || 1), 0);
  }

  function sharedCards(scenario) {
    const sets = scenario.doc.sets || [];
    return MKH.data.state.encounter.filter((card) => sets.includes(card.encounter_code) && !card.hidden);
  }

  function deckSize(scenario) {
    const fromSets = sharedCards(scenario)
      .filter((card) => DECK_TYPES.includes(card.type_code))
      .reduce((sum, card) => sum + (card.quantity || 1), 0);
    return DECK_TYPES.reduce((sum, type) => sum + countOf(scenario, type), 0) + fromSets;
  }

  function placesLocations(scenario) {
    return ((scenario.reference || {}).auto || []).some((line) => line.includes('장소 놓기') || line.includes('장소 섞어 놓기'));
  }

  /* 오리지널 시나리오의 한눈에 보기: 장수 딱지 + 펴기 전에 볼 것. */
  function summaryHtml(scenario) {
    const counts = [
      ['주요사건', countOf(scenario, 'agenda')],
      ['주요목적', countOf(scenario, 'act')],
      ['장소', countOf(scenario, 'location')],
      ['조우 덱', deckSize(scenario)],
      ['구문', ((scenario.reference || {}).auto || []).length],
    ].map(([label, count]) => '<span class="scstat' + (count ? '' : ' none') + '"><b>' + count + '</b>' + label + '</span>');
    const warnings = warningsOf(scenario).map((note) => '<li>' + escape(note) + '</li>');
    const todo = warnings.length
      ? '<ul class="sctodo">' + warnings.join('') + '</ul>'
      : '<p class="scready">탁자에서 펼 준비가 됐어요 — 웹툴 아컴호러 방의 시나리오 목록 맨 위 「오리지널 시나리오」에 떠요.</p>';
    return '<div class="scsum"><div class="scstats">' + counts.join('') + '</div>' + todo + '</div>';
  }

  /* 구문 칸의 카드 딱지에 쓸 목록: [번호, 이름, 종류 이름] — 참조 카드는 뺀다. */
  function codeChips(scenario) {
    return scenario.own.filter((card) => card.type_code !== 'scenario').map((card) => [card.code, card.name, typeName(card.type_code)]);
  }

  function autoPaneHtml(scenario) {
    if (!scenario.reference) {
      return '<p class="hint">참조 카드가 없어요.</p>';
    }
    return (
      '<h3 class="first">탁자 자동화 <span class="hint">탁자에서 이 시나리오를 펼 때 저절로 하는 일 — 참조 카드에 적혀요</span></h3>' +
      '<p class="hint">위 단추를 누르면 본보기 줄이 붙고, 「&lt;카드&gt;」 자리는 아래 카드 딱지를 눌러 채워요. 안 적어도 탁자에서 손으로 놓으면 돼요.</p>' +
      MKH.cardedit.autoPane(scenario.reference.code, { codes: codeChips(scenario) })
    );
  }

  /* 내 카드 줄의 단추: 단계가 있는 카드(주요사건 · 주요목적)는 차례 ▲▼, 그리고 복제 · 빼기. */
  function ownRowButtons(card) {
    const order = PAIRED.includes(card.type_code)
      ? `<button class="ghost mini" data-stage="${card.code}:-1" title="앞 단계로">▲</button><button class="ghost mini" data-stage="${card.code}:1" title="뒤 단계로">▼</button>`
      : '';
    return (
      order +
      `<button class="ghost mini" data-copycard="${card.code}" title="같은 카드를 하나 더">복제</button>` +
      dropButton('card:' + card.code, `data-dropcard="${card.code}"`, '빼기')
    );
  }

  /* 단계 차례 바꾸기: 같은 종류에서 앞(−1) · 뒤(+1) 카드와 단계 숫자를 맞바꾼다. */
  function moveStage(scenario, code, by) {
    const card = MKH.store.get('cards', code);
    const line = scenario.own.filter((other) => other.type_code === card.type_code).sort((left, right) => (left.stage || 0) - (right.stage || 0));
    const other = line[line.findIndex((item) => item.code === code) + by];
    if (!other) {
      return;
    }
    [card.stage, other.stage] = [other.stage || 0, card.stage || 0];
    MKH.store.put('cards', card);
    MKH.store.put('cards', other);
  }

  function cardRows(cards, scenario) {
    return cards
      .slice()
      .sort((left, right) => (left.stage || 0) - (right.stage || 0) || (left.position || 0) - (right.position || 0))
      .map((card) => {
        const quantity = card.quantity > 1 ? '<span class="qty">×' + card.quantity + '</span>' : '';
        return MKH.cardview.row(card, quantity + (scenario.custom && card.custom ? ownRowButtons(card) : ''));
      })
      .join('');
  }

  function sectionHtml(type, scenario) {
    const own = scenario.own.filter((card) => card.type_code === type || (type === 'enemy' && card.type_code === 'enemy_location'));
    if (!own.length && !scenario.custom) {
      return '';
    }
    const total = own.reduce((sum, card) => sum + (card.quantity || 1), 0);
    const add = scenario.custom ? '<button class="mini addcard" data-addcard="' + type + '">＋ 추가</button>' : '';
    const layout = PAIRED.includes(type) ? 'clist' : 'clist two';
    const empty = scenario.custom && !own.length ? '<p class="hint sectempty">' + escape(TYPE_HINTS[type] || '') + '</p>' : '';
    return (
      '<div class="sect' +
      (scenario.custom ? ' mine t-' + type : '') +
      '"><h3>' +
      escape(typeName(type)) +
      ' <span class="hint">' +
      total +
      '장</span>' +
      add +
      '</h3>' +
      empty +
      '<div class="' +
      layout +
      '">' +
      cardRows(own, scenario) +
      '</div></div>'
    );
  }

  /* 12-09 망령 「지역별 이미지 카드 · 뒷면 장소 · 연결되어 있는 길」: SCED 에서 뽑은 시작 배치를 카드 그림과 길로 보인다.
     같은 칸에 여러 장이면(둘 중 하나를 무작위로 쓰는 장소) 첫 장만 놓는다. */
  function mapHtml(scenario) {
    const scene = scenario.scene;
    if (!scene) {
      return '';
    }
    const taken = new Set();
    const places = scene.start
      .filter(([, row, col]) => !taken.has(row + ':' + col) && taken.add(row + ':' + col))
      .map(([code, row, col]) => ({ code, row, col, revealed: false }));
    const asideLocations = scene.aside.filter((code) => (MKH.data.card(code) || {}).type_code === 'location');
    const aside = asideLocations.length
      ? '<p class="hint">따로 두었다가 나오는 장소 ' +
        asideLocations.length +
        '곳</p><div class="asidecards">' +
        asideLocations.map((code) => '<div class="place static" data-code="' + escape(code) + '">' + MKH.locmap.sprite(code) + '</div>').join('') +
        '</div>'
      : '';
    return (
      '<h3 class="first">시작 배치 <span class="hint">공개 전 면 · 선은 연결된 길(점선은 한쪽 방향)</span></h3>' + MKH.locmap.board(places) + aside
    );
  }

  function encounterDeckHtml(scenario) {
    const scene = scenario.scene;
    if (!scene) {
      return '<p class="hint warnline">이 시나리오의 조우 덱 구성 자료가 없어요. 「준비 · 혼돈 주머니」에서 함께 쓰는 조우 세트를 직접 넣어 주세요.</p>';
    }
    const entries = Object.entries(scene.enc).filter(([code]) => MKH.data.card(code));
    const total = entries.reduce((sum, [, count]) => sum + count, 0);
    const rows = entries.map(([code, count]) => MKH.cardview.row(MKH.data.card(code), '<span class="qty">×' + count + '</span>'));
    return '<h3>조우 덱 <span class="hint">' + total + '장 · 함께 쓰는 조우 세트 포함</span></h3><div class="clist two">' + rows.join('') + '</div>';
  }

  function cardsPaneHtml(scenario) {
    const reference = scenario.reference
      ? '<h3 class="first">참조 카드 <span class="hint">난이도별 혼돈 토큰 효과</span></h3><div class="clist">' +
        MKH.cardview.row(scenario.reference) +
        '</div>'
      : '';
    const paired = '<div class="pair">' + PAIRED.map((type) => sectionHtml(type, scenario)).join('') + '</div>';
    return (
      (scenario.custom ? '' : mapHtml(scenario)) +
      reference +
      paired +
      (scenario.custom ? '' : encounterDeckHtml(scenario)) +
      SECTIONS.filter((type) => !PAIRED.includes(type))
        .map((type) => sectionHtml(type, scenario))
        .join('') +
      (scenario.custom ? MKH.scenmake.importHtml(view.importQuery) : '')
    );
  }

  /* 조우 세트 → 그 세트가 든 확장(묶음) 이름. 한 번 만들어 둔다. */
  let setCycles = null;

  function cycleOfSet(code) {
    if (!setCycles) {
      const names = Object.fromEntries(MKH.data.cycles().map((cycle) => [cycle.code, cycle.name]));
      setCycles = {};
      MKH.data.state.encounter.forEach((card) => {
        setCycles[card.encounter_code] = setCycles[card.encounter_code] || names[MKH.data.cycleOf(card)] || '그 밖';
      });
    }
    return setCycles[code] || '그 밖';
  }

  /* 넣을 수 있는 조우 세트의 고르기 줄: 확장별로 묶고(optgroup), 찾는 글이 있으면 이름에 그 글이 든 것만. */
  function setOptionsHtml(chosen, query) {
    const word = query.trim().toLowerCase();
    const groups = new Map();
    Object.values(MKH.data.state.meta.encounters)
      .filter((set) => !chosen.includes(set.code) && (!word || set.name.toLowerCase().includes(word)))
      .sort((left, right) => left.name.localeCompare(right.name, 'ko'))
      .forEach((set) => groups.set(cycleOfSet(set.code), (groups.get(cycleOfSet(set.code)) || []).concat([set])));
    const body = Array.from(groups)
      .map(
        ([cycle, sets]) =>
          `<optgroup label="${escape(cycle)}">${sets.map((set) => `<option value="${set.code}">${escape(set.name)}</option>`).join('')}</optgroup>`,
      )
      .join('');
    const count = Array.from(groups.values()).reduce((sum, sets) => sum + sets.length, 0);
    return `<option value="">공식 조우 세트 넣기… (${count})</option>` + body;
  }

  /* 함께 쓰는 공식 조우 세트: 고르면 딱지로 남고, 펼치면 그 세트의 카드가 보인다. 12-15: 수백 개를 이름순 한 줄로 찾던 것 → 찾는 칸 + 확장별 묶음. */
  function setsHtml(scenario) {
    const chosen = scenario.doc.sets || [];
    const blocks = chosen.map((code) => {
      const cards = MKH.data.state.encounter.filter((card) => card.encounter_code === code && !card.hidden);
      const total = cards.reduce((sum, card) => sum + (card.quantity || 1), 0);
      return (
        `<details class="setbox"><summary><b>${escape(MKH.data.nameOf('encounters', code))}</b> <span class="hint">${escape(cycleOfSet(code))} · ${total}장</span>` +
        `<button class="ghost mini" data-dropset="${code}">빼기</button></summary><div class="clist">${cardRows(cards, { custom: false })}</div></details>`
      );
    });
    return (
      (scenario.custom ? MKH.scenmake.deckHtml(scenario, sharedCards(scenario)) : '') +
      `<h3${scenario.custom ? '' : ' class="first"'}>함께 쓰는 조우 세트 <span class="hint">이 시나리오의 조우 덱에 섞는 공용 세트</span></h3>` +
      blocks.join('') +
      `<div class="bar tight setadd"><input id="scenSetQuery" type="search" value="${escape(view.setQuery)}" placeholder="세트 이름으로 찾기" aria-label="조우 세트 찾기">` +
      `<select id="scenAddSet">${setOptionsHtml(chosen, view.setQuery)}</select></div>`
    );
  }

  /* 준비 메모는 공식 시나리오에서만 여기에(오리지널은 「④ 도입 · 결말」의 준비 칸 — 탁자 안내 창에 뜬다). */
  function setupHtml(scenario) {
    const memo = scenario.custom
      ? ''
      : '<h3>준비 <span class="hint">캠페인 가이드의 준비 지시 · 장소 배치 · 따로 둘 카드</span></h3><textarea data-note="setup" rows="4" placeholder="1. 조우 세트를 모아 조우 덱을 만든다.&#10;2. 서재를 놓고 조사자들을 그곳에 둔다.">' +
        escape(scenario.doc.setup || '') +
        '</textarea>';
    return memo + '<h3>혼돈 주머니</h3>' + MKH.campaign.bagHtml();
  }

  function headHtml(scenario) {
    if (!scenario.custom) {
      const setName = MKH.data.nameOf('encounters', scenario.reference.encounter_code);
      return '<h2>' + escape(scenario.name) + (setName === scenario.name ? '' : ' <span class="hint">' + escape(setName) + '</span>') + '</h2>';
    }
    return (
      '<div class="bar"><input id="scenName" class="title" value="' +
      escape(scenario.name) +
      '" aria-label="시나리오 이름"><span class="tag">오리지널</span><span class="sp"></span><button class="ghost mini" data-copyscen="1" title="카드 · 구문째 하나 더">시나리오 복제</button>' +
      dropButton('scen', 'data-dropscen="1"', '시나리오 지우기') +
      '</div>' +
      summaryHtml(scenario)
    );
  }

  function paneHtml(scenario) {
    const card = MKH.data.card(view.card) || scenario.reference;
    if (!card) {
      return '';
    }
    return scenario.custom && card.custom
      ? MKH.cardedit.html(card.code, { codes: codeChips(scenario), noAuto: card.type_code === 'scenario' })
      : MKH.cardview.render(card);
  }

  function detailHtml() {
    const scenario = opened();
    if (!scenario) {
      return '<p class="hint empty">시나리오를 고르거나, 오리지널 시나리오를 만들어 보세요.</p>';
    }
    const panes = {
      cards: () => cardsPaneHtml(scenario),
      layout: () => MKH.scenmake.layoutPaneHtml(scenario),
      setup: () => setsHtml(scenario) + setupHtml(scenario),
      story: () => MKH.scenmake.storyPaneHtml(scenario),
      auto: () => autoPaneHtml(scenario),
      log: () => MKH.campaign.logHtml(scenario.id) + MKH.campaign.sheetHtml(),
    };
    const tabs = scenario.custom ? CUSTOM_PANES : PANES;
    const pane = tabs.some(([name]) => name === view.pane) ? view.pane : tabs[0][0];
    return (
      '<div class="split' +
      (scenario.custom ? ' making' : '') +
      '"><div>' +
      headHtml(scenario) +
      MKH.ui.chips('pane', tabs, pane) +
      panes[pane]() +
      '</div>' +
      '<div class="view" id="scenView">' +
      paneHtml(scenario) +
      '</div></div>'
    );
  }

  function draw() {
    root().innerHTML =
      '<section class="card"><h2>시나리오 DB</h2>' +
      MKH.campaign.barHtml() +
      '<div class="scen"><aside>' +
      listHtml() +
      '</aside><div id="scenDetail">' +
      detailHtml() +
      '</div></div></section>';
    MKH.locmap.fit(root());
  }

  function saveDoc(scenario) {
    MKH.store.put('scenarios', scenario.doc);
  }

  /* 12-09 시험: 시나리오 이름을 바꿔도 참조 카드는 「새 시나리오」로 남아 탁자 크게 보기에 그 이름이 떴다.
     참조 카드 이름이 시나리오 이름과 같으면(따로 고치지 않았으면) 같이 바꾼다. */
  function renameReference(scenario, name) {
    scenario.own
      .filter((card) => card.type_code === 'scenario' && card.name === scenario.doc.name)
      .forEach((card) => {
        card.name = name;
        MKH.store.put('cards', card);
      });
  }

  /* 새 카드에 미리 넣는 값(종류별). 이야기 자산은 중립 자산 틀로 그려진다. */
  const NEW_CARD = {
    act: (count) => ({ stage: count + 1 }),
    agenda: (count) => ({ stage: count + 1 }),
    asset: () => ({ faction_code: 'neutral', cost: 0 }),
  };

  function addCard(scenario, type) {
    const sameType = scenario.own.filter((card) => card.type_code === type).length;
    const card = MKH.cardedit.blank(type, Object.assign({ gmOnly: true }, NEW_CARD[type] ? NEW_CARD[type](sameType) : {}));
    MKH.store.put('cards', card);
    scenario.doc.cards.push(card.code);
    view.card = card.code;
  }

  function dropScenario(scenario) {
    scenario.doc.cards.forEach((code) => MKH.store.remove('cards', code));
    MKH.store.remove('scenarios', scenario.id);
    view.open = '';
    view.card = '';
  }

  function onClick(event) {
    const scenario = opened();
    if (MKH.cardedit.onClick(event)) {
      return;
    }
    if (MKH.campaign.onClick(event, view.open)) {
      draw();
      return;
    }
    if (MKH.scenmake.onClick(event, scenario)) {
      draw();
      return;
    }
    const target = event.target.closest('button, .crow, .place');
    const data = target ? target.dataset : {};
    /* 지우기 단추는 첫 눌림에 「정말 지우기」로만 바뀐다. 다른 곳을 누르면 풀린다. */
    const armedNow = Boolean(data.arm) && view.armed === data.arm;
    const wasArmed = view.armed;
    view.armed = '';
    if (data.arm && !armedNow) {
      view.armed = data.arm;
      draw();
      return;
    }
    if (data.pane) {
      view.pane = data.pane;
    } else if (data.cycle) {
      Object.assign(view, { cycle: data.cycle, open: data.open, card: '' });
    } else if (scenario && data.stage) {
      const [code, by] = data.stage.split(':');
      moveStage(scenario, code, Number(by));
    } else if (scenario && data.copycard) {
      view.card = MKH.scenmake.duplicateCard(scenario, data.copycard) || view.card;
    } else if (scenario && data.importcard) {
      view.card = MKH.scenmake.importCard(scenario, data.importcard) || view.card;
    } else if (scenario && data.copyscen) {
      Object.assign(view, { open: MKH.scenmake.duplicateScenario(scenario), card: '', pane: 'cards' });
    } else if (data.newscen) {
      newCustom();
      view.pane = 'cards';
    } else if (data.open) {
      view.open = data.open;
      view.card = '';
    } else if (scenario && data.addcard) {
      addCard(scenario, data.addcard);
      saveDoc(scenario);
    } else if (scenario && data.dropcard) {
      scenario.doc.cards = scenario.doc.cards.filter((code) => code !== data.dropcard);
      MKH.store.remove('cards', data.dropcard);
      saveDoc(scenario);
    } else if (scenario && data.dropset) {
      event.preventDefault();
      scenario.doc.sets = scenario.doc.sets.filter((code) => code !== data.dropset);
      saveDoc(scenario);
    } else if (scenario && data.dropscen) {
      dropScenario(scenario);
    } else if (scenario && data.code) {
      view.card = data.code;
      MKH.dom.byId('scenView').innerHTML = paneHtml(scenario);
      if (window.innerWidth < 860) {
        MKH.dom.byId('scenView').scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    } else {
      if (wasArmed) {
        draw();
      }
      return;
    }
    draw();
  }

  /* 오리지널 카드 이름이 바뀌면 왼쪽 줄의 이름도 따라 고친다(다시 그리면 커서가 날아가므로 그 줄만). */
  function syncRowName(code) {
    const card = MKH.store.get('cards', code);
    const label = root().querySelector('.crow[data-code="' + code + '"] .cn b');
    if (card && label) {
      label.textContent = card.name;
    }
  }

  function onInput(event) {
    const scenario = opened();
    const target = event.target;
    if (MKH.cardedit.onInput(event)) {
      syncRowName(target.closest('.cardedit').dataset.card);
      return;
    }
    const handled = MKH.campaign.onInput(event, view.open);
    if (handled) {
      if (handled === 'redraw') {
        draw();
      }
      return;
    }
    if (MKH.scenmake.onInput(event, scenario)) {
      return;
    }
    if (target.id === 'scenImport') {
      view.importQuery = target.value;
      MKH.dom.byId('scenImportList').innerHTML = MKH.scenmake.importRowsHtml(target.value);
    } else if (target.id === 'scenSetQuery' && scenario) {
      view.setQuery = target.value;
      MKH.dom.byId('scenAddSet').innerHTML = setOptionsHtml(scenario.doc.sets || [], target.value);
    } else if (scenario && target.dataset.note) {
      scenario.doc[target.dataset.note] = target.value;
      saveDoc(scenario);
    } else if (scenario && target.id === 'scenName') {
      renameReference(scenario, target.value);
      scenario.doc.name = target.value;
      saveDoc(scenario);
      root().querySelector('.srow.on b').textContent = target.value;
    }
  }

  function onChange(event) {
    const scenario = opened();
    if (event.target.id === 'scenCycle') {
      view.cycle = event.target.value;
      view.open = (scenarios()[0] || {}).id || '';
      view.card = '';
      draw();
    } else if (event.target.id === 'scenAddSet' && event.target.value && scenario) {
      scenario.doc.sets = (scenario.doc.sets || []).concat(event.target.value);
      saveDoc(scenario);
      draw();
    } else {
      MKH.campaign.onChange(event, draw);
    }
  }

  let ready = false;
  async function show() {
    if (ready) {
      draw();
      return;
    }
    ready = true;
    root().innerHTML = '<section class="card"><p class="hint">조우 카드를 불러오는 중이에요.</p></section>';
    await MKH.data.loadEncounter();
    view.open = (scenarios()[0] || {}).id || '';
    const element = root();
    element.addEventListener('click', onClick);
    element.addEventListener('input', onInput);
    element.addEventListener('change', onChange);
    MKH.cardview.bindArt(element);
    MKH.richtext.bind(element);
    MKH.scenmake.bindDrag(element, opened, draw);
    window.addEventListener(
      'resize',
      MKH.ui.debounce(() => MKH.locmap.fit(root()), 150),
    );
    draw();
  }

  return { init: () => {}, show };
})();
