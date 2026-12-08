/* 시나리오 DB 탭: 캠페인 → 시나리오 → 조우 카드. 공식 시나리오와 오리지널 시나리오를 같은 화면으로 본다.
   원본에 없는 준비 · 함께 쓰는 조우 세트는 시나리오 문서에, 파티 · 혼돈 주머니 · 진행 기록은 캠페인 진행(campaign.js)에 둔다.
   12-09 망령 「오리지널 시나리오 제작도 좀 해볼 수 있게」: 오리지널은 종류별 「추가」 단추로 카드를 만들고 공식 조우 세트를 섞어 쓴다. */
MKH.scenario = (function () {
  const { escape } = MKH.text;
  const root = () => document.getElementById('tab-scen');
  const CUSTOM = 'custom';
  const view = { cycle: 'core', open: '', card: '', pane: 'cards' };
  /* 시나리오 화면의 속 탭. 길게 한 줄로 늘어놓지 않으려고 나눈다(12-09 망령 「초반 UI 가 투박」). */
  const PANES = [
    ['cards', '구성 카드'],
    ['setup', '준비 · 혼돈 주머니'],
    ['log', '진행 기록'],
  ];
  /* 짝지어 나란히 놓는 묶음(주요사건 | 주요목적)과 두 줄로 놓는 묶음. */
  const PAIRED = ['agenda', 'act'];
  /* 시나리오 화면에 보이는 묶음 순서. */
  const SECTIONS = ['agenda', 'act', 'location', 'enemy', 'treachery', 'story', 'key'];

  /* 화면이 쓰는 시나리오 꼴: { id, name, custom, reference(참조 카드), own(자기 카드들), doc(저장 문서) } */
  function officialScenario(reference) {
    const own = MKH.data.state.encounter.filter((card) => card.encounter_code === reference.encounter_code && !card.hidden);
    return {
      id: reference.code,
      name: reference.name,
      custom: false,
      reference,
      own,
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
    const add = scenario.custom ? '<button class="mini addcard" data-addcard="' + type + '">추가</button>' : '';
    const layout = PAIRED.includes(type) ? 'clist' : 'clist two';
    return (
      '<div class="sect"><h3>' +
      escape(MKH.data.nameOf('types', type)) +
      ' <span class="hint">' +
      total +
      '장</span>' +
      add +
      '</h3><div class="' +
      layout +
      '">' +
      cardRows(own, scenario) +
      '</div></div>'
    );
  }

  function cardsPaneHtml(scenario) {
    const reference = scenario.reference
      ? '<h3 class="first">참조 카드 <span class="hint">난이도별 혼돈 토큰 효과</span></h3><div class="clist">' +
        MKH.cardview.row(scenario.reference) +
        '</div>'
      : '';
    const paired = '<div class="pair">' + PAIRED.map((type) => sectionHtml(type, scenario)).join('') + '</div>';
    return (
      reference +
      paired +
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
      '" aria-label="시나리오 이름"><span class="tag">오리지널</span><span class="sp"></span><button class="ghost mini" data-dropscen="1">시나리오 지우기</button></div>'
    );
  }

  function paneHtml(scenario) {
    const card = MKH.data.card(view.card) || scenario.reference;
    if (!card) {
      return '';
    }
    return scenario.custom && card.custom ? MKH.cardedit.html(card.code) : MKH.cardview.render(card);
  }

  function detailHtml() {
    const scenario = opened();
    if (!scenario) {
      return '<p class="hint empty">시나리오를 고르거나, 오리지널 시나리오를 만들어 보세요.</p>';
    }
    const panes = {
      cards: () => cardsPaneHtml(scenario),
      setup: () => setsHtml(scenario) + setupHtml(scenario),
      log: () => MKH.campaign.logHtml(scenario.id),
    };
    return (
      '<div class="split"><div>' +
      headHtml(scenario) +
      MKH.ui.chips('pane', PANES, view.pane) +
      panes[view.pane]() +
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
  }

  function saveDoc(scenario) {
    MKH.store.put('scenarios', scenario.doc);
  }

  function addCard(scenario, type) {
    const sameType = scenario.own.filter((card) => card.type_code === type).length;
    const card = MKH.cardedit.blank(type, type === 'act' || type === 'agenda' ? { gmOnly: true, stage: sameType + 1 } : { gmOnly: true });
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
    const target = event.target.closest('button, .crow');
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
      document.getElementById('scenView').innerHTML = paneHtml(scenario);
      if (window.innerWidth < 860) {
        document.getElementById('scenView').scrollIntoView({ behavior: 'smooth', block: 'start' });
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
    draw();
  }

  /* 탁자가 쓰는 것: 고르는 목록 · 번호로 찾기 · 그 시나리오에 쓰이는 카드 전부(자기 카드 + 함께 쓰는 조우 세트). 조우 카드를 읽은 뒤에 부른다. */
  function catalog() {
    const custom = MKH.store
      .list('scenarios')
      .filter((doc) => doc.custom)
      .map((doc) => ({ id: doc.id, name: doc.name }));
    const official = MKH.data
      .cycles()
      .map((cycle) => [
        cycle.name,
        MKH.data.state.encounter
          .filter((card) => card.type_code === 'scenario' && MKH.data.cycleOf(card) === cycle.code)
          .map((card) => ({ id: card.code, name: card.name })),
      ]);
    return [['오리지널 시나리오', custom]].concat(official).filter(([, list]) => list.length);
  }

  function find(id) {
    const doc = MKH.store.get('scenarios', id);
    if (doc && doc.custom) {
      return customScenario(doc);
    }
    const reference = MKH.data.card(id);
    return reference && reference.type_code === 'scenario' ? officialScenario(reference) : null;
  }

  function cardsFor(scenario) {
    const sets = scenario.doc.sets || [];
    return scenario.own.concat(MKH.data.state.encounter.filter((card) => sets.includes(card.encounter_code) && !card.hidden));
  }

  return { init: () => {}, show, catalog, find, cardsFor };
})();
