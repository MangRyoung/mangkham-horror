/* 시나리오 DB 탭: 캠페인 → 시나리오 → 조우 카드. 공식 시나리오와 오리지널 시나리오를 같은 화면으로 본다.
   원본에 없는 준비 · 함께 쓰는 조우 세트는 시나리오 문서에, 파티 · 혼돈 주머니 · 진행 기록은 캠페인 진행(campaign.js)에 둔다.
   12-09 망령 「오리지널 시나리오 제작도 좀 해볼 수 있게」: 오리지널은 종류별 「추가」 단추로 카드를 만들고 공식 조우 세트를 섞어 쓴다. */
MKH.scenario = (function () {
  const { escape } = MKH.text;
  const root = () => MKH.dom.byId('tab-scen');
  const CUSTOM = 'custom';
  const view = { cycle: 'core', open: '', card: '', pane: 'cards' };
  /* 시나리오 화면의 속 탭. 길게 한 줄로 늘어놓지 않으려고 나눈다(12-09 망령 「초반 UI 가 투박」). */
  const PANES = [
    ['cards', '구성 카드'],
    ['setup', '준비 · 혼돈 주머니'],
    ['log', '진행 기록'],
  ];
  /* 12-09 15:37 망령 「자작 시나리오 제작도 저거랑 연동해서, 또 ui를 참고해서 개선해둬」: 오리지널 시나리오는 만드는 차례대로 —
     카드 → 조우 세트 · 준비 → 탁자 자동화(참조 카드의 구문) → 진행 기록. */
  const CUSTOM_PANES = [
    ['cards', '① 구성 카드'],
    ['setup', '② 조우 세트 · 준비'],
    ['auto', '③ 탁자 자동화'],
    ['log', '④ 진행 기록'],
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
      '장소를 놓는 구문이 없어요 — 탁자에서 손으로 놓게 돼요(「③ 탁자 자동화」에서 「장소 놓기」).',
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

  function scenarios() {
    if (view.cycle === CUSTOM) {
      return MKH.store
        .list('scenarios')
        .filter((doc) => doc.custom)
        .map(customScenario);
    }
    return MKH.data.state.encounter.filter((card) => card.type_code === 'scenario' && MKH.data.cycleOf(card) === view.cycle).map(officialScenario);
  }

  function opened() {
    return scenarios().find((scenario) => scenario.id === view.open) || null;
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

  function listHtml() {
    const cycles = [[CUSTOM, '오리지널 시나리오']].concat(MKH.data.cycles().map((cycle) => [cycle.code, cycle.name]));
    const options = cycles.map(
      ([code, name]) => '<option value="' + code + '"' + (code === view.cycle ? ' selected' : '') + '>' + escape(name) + '</option>',
    );
    const rows = scenarios().map((scenario) => {
      const sub = scenario.custom ? '오리지널' : MKH.data.nameOf('packs', scenario.reference.pack_code);
      const done = MKH.campaign.isDone(scenario.id) ? '<span class="donemark" title="끝냄">완료</span>' : '';
      return (
        '<button class="srow' +
        (scenario.id === view.open ? ' on' : '') +
        '" data-open="' +
        scenario.id +
        '"><b>' +
        escape(scenario.name) +
        done +
        '</b><small>' +
        escape(sub) +
        '</small></button>'
      );
    });
    const empty = view.cycle === CUSTOM ? '아직 만든 시나리오가 없어요.' : '이 확장에는 시나리오 참조 카드가 없어요.';
    return (
      '<select id="scenCycle">' +
      options.join('') +
      '</select><button data-newscen="1">오리지널 시나리오 만들기</button><div class="slist">' +
      (rows.join('') || '<p class="hint">' + empty + '</p>') +
      '</div>'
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
    const warnings = CHECKS.filter(([fails]) => fails(scenario)).map(([, note]) => '<li>' + escape(note) + '</li>');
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

  function cardRows(cards, scenario) {
    return cards
      .slice()
      .sort((left, right) => (left.stage || 0) - (right.stage || 0) || (left.position || 0) - (right.position || 0))
      .map((card) => {
        const quantity = card.quantity > 1 ? '<span class="qty">×' + card.quantity + '</span>' : '';
        const drop = scenario.custom && card.custom ? '<button class="ghost mini" data-dropcard="' + card.code + '">빼기</button>' : '';
        return MKH.cardview.row(card, quantity + drop);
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
        .join('')
    );
  }

  /* 함께 쓰는 공식 조우 세트: 고르면 딱지로 남고, 펼치면 그 세트의 카드가 보인다. */
  function setsHtml(scenario) {
    const chosen = scenario.doc.sets || [];
    const encounters = MKH.data.state.meta.encounters;
    const options = Object.values(encounters)
      .filter((set) => !chosen.includes(set.code))
      .sort((left, right) => left.name.localeCompare(right.name, 'ko'))
      .map((set) => '<option value="' + set.code + '">' + escape(set.name) + '</option>');
    const blocks = chosen.map((code) => {
      const cards = MKH.data.state.encounter.filter((card) => card.encounter_code === code && !card.hidden);
      const total = cards.reduce((sum, card) => sum + (card.quantity || 1), 0);
      return (
        '<details class="setbox"><summary><b>' +
        escape(MKH.data.nameOf('encounters', code)) +
        '</b> <span class="hint">' +
        total +
        '장</span><button class="ghost mini" data-dropset="' +
        code +
        '">빼기</button></summary><div class="clist">' +
        cardRows(cards, { custom: false }) +
        '</div></details>'
      );
    });
    return (
      '<h3 class="first">함께 쓰는 조우 세트 <span class="hint">이 시나리오의 조우 덱에 섞는 공용 세트</span></h3>' +
      blocks.join('') +
      '<select id="scenAddSet"><option value="">공식 조우 세트 넣기…</option>' +
      options.join('') +
      '</select>'
    );
  }

  function setupHtml(scenario) {
    return (
      '<h3>준비 <span class="hint">캠페인 가이드의 준비 지시 · 장소 배치 · 따로 둘 카드</span></h3><textarea data-note="setup" rows="4" placeholder="1. 조우 세트를 모아 조우 덱을 만든다.&#10;2. 서재를 놓고 조사자들을 그곳에 둔다.">' +
      escape(scenario.doc.setup || '') +
      '</textarea>' +
      '<h3>혼돈 주머니</h3>' +
      MKH.campaign.bagHtml()
    );
  }

  function headHtml(scenario) {
    if (!scenario.custom) {
      const setName = MKH.data.nameOf('encounters', scenario.reference.encounter_code);
      return '<h2>' + escape(scenario.name) + (setName === scenario.name ? '' : ' <span class="hint">' + escape(setName) + '</span>') + '</h2>';
    }
    return (
      '<div class="bar"><input id="scenName" class="title" value="' +
      escape(scenario.name) +
      '" aria-label="시나리오 이름"><span class="tag">오리지널</span><span class="sp"></span><button class="ghost mini" data-dropscen="1">시나리오 지우기</button></div>' +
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
      setup: () => setsHtml(scenario) + setupHtml(scenario),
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
    const target = event.target.closest('button, .crow, .place');
    const data = target ? target.dataset : {};
    if (data.pane) {
      view.pane = data.pane;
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
    if (scenario && target.dataset.note) {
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
    window.addEventListener(
      'resize',
      MKH.ui.debounce(() => MKH.locmap.fit(root()), 150),
    );
    draw();
  }

  return { init: () => {}, show };
})();
