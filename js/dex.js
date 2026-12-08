/* 카드 DB 탭: 플레이어 카드 · 조우 카드를 걸러 찾아본다. */
MKH.dex = (function () {
  const { escape } = MKH.text;
  const root = () => document.getElementById('tab-dex');
  const filter = { side: 'player', query: '', faction: '', type: '', level: '', cycle: '', shown: 0, open: '' };
  const TYPES = {
    player: ['investigator', 'asset', 'event', 'skill', 'treachery', 'enemy'],
    encounter: ['scenario', 'agenda', 'act', 'location', 'enemy', 'treachery', 'story', 'key'],
  };

  function pool() {
    return filter.side === 'player' ? MKH.data.state.player : MKH.data.state.encounter || [];
  }

  function passes(card) {
    if (card.hidden || card.duplicate_of) {
      return false;
    }
    if (filter.faction && card.faction_code !== filter.faction && card.faction2_code !== filter.faction) {
      return false;
    }
    if (filter.type && card.type_code !== filter.type) {
      return false;
    }
    if (filter.level !== '' && String(card.xp) !== filter.level) {
      return false;
    }
    if (filter.cycle && MKH.data.cycleOf(card) !== filter.cycle) {
      return false;
    }
    return MKH.ui.matchesQuery(card, filter.query);
  }

  function barHtml() {
    const types = [['', '전체']].concat(TYPES[filter.side].map((type) => [type, MKH.data.nameOf('types', type)]));
    const levels = [['', '레벨 전체']].concat([0, 1, 2, 3, 4, 5].map((level) => [String(level), String(level)]));
    const cycleOptions = ['<option value="">확장 전체</option>']
      .concat(
        MKH.data
          .cycles()
          .map(
            (cycle) =>
              '<option value="' + cycle.code + '"' + (cycle.code === filter.cycle ? ' selected' : '') + '>' + escape(cycle.name) + '</option>',
          ),
      )
      .join('');
    return (
      '<div class="bar">' +
      MKH.ui.chips(
        'side',
        [
          ['player', '플레이어 카드'],
          ['encounter', '조우 카드'],
        ],
        filter.side,
      ) +
      '<input id="dexQuery" type="search" placeholder="이름 · 특성 · 글로 찾기" value="' +
      escape(filter.query) +
      '"><select id="dexCycle">' +
      cycleOptions +
      '</select></div>' +
      (filter.side === 'player' ? MKH.ui.factionChips('faction', filter.faction, true) : '') +
      MKH.ui.chips('type', types, filter.type) +
      (filter.side === 'player' ? MKH.ui.chips('level', levels, filter.level) : '')
    );
  }

  function listHtml() {
    const found = pool().filter(passes);
    const shown = found.slice(0, filter.shown || MKH.config.listPage);
    const more =
      found.length > shown.length ? '<button class="ghost more" data-more="1">더 보기 (' + (found.length - shown.length) + '장 남음)</button>' : '';
    return (
      '<p class="hint">' +
      found.length +
      '장</p><div class="clist">' +
      shown.map((card) => MKH.cardview.row(card, '', { type: true })).join('') +
      '</div>' +
      more
    );
  }

  function viewHtml() {
    const card = MKH.data.card(filter.open);
    return card ? MKH.cardview.render(card) : '<p class="hint empty">왼쪽에서 카드를 고르면 여기에 보여요.</p>';
  }

  function draw() {
    const count = MKH.data.state.meta.count;
    root().innerHTML =
      '<section class="card"><h2>카드 DB <span class="hint">ArkhamDB 원본 ' +
      (count.player + count.encounter) +
      '장 · 조우 카드 본문은 ' +
      count.english_text +
      '장이 아직 영어예요</span></h2>' +
      '<div id="dexBar">' +
      barHtml() +
      '</div><div class="split"><div id="dexList">' +
      listHtml() +
      '</div><div id="dexView" class="view">' +
      viewHtml() +
      '</div></div></section>';
  }

  function redrawList() {
    document.getElementById('dexList').innerHTML = listHtml();
  }

  async function setSide(side) {
    filter.side = side;
    filter.type = '';
    if (side === 'encounter') {
      MKH.app.status('조우 카드를 불러오는 중이에요.');
      await MKH.data.loadEncounter();
      MKH.app.status('');
    }
    draw();
  }

  function onClick(event) {
    const target = event.target.closest('button, .crow');
    if (!target) {
      return;
    }
    const data = target.dataset;
    if (data.side) {
      setSide(data.side);
    } else if (data.code) {
      filter.open = data.code;
      document.getElementById('dexView').innerHTML = viewHtml();
      if (window.innerWidth < 860) {
        document.getElementById('dexView').scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } else if (data.more) {
      filter.shown = (filter.shown || MKH.config.listPage) + MKH.config.listPage;
      redrawList();
    } else if (['faction', 'type', 'level'].some((key) => data[key] !== undefined)) {
      const key = ['faction', 'type', 'level'].find((name) => data[name] !== undefined);
      filter[key] = data[key];
      filter.shown = 0;
      draw();
    }
  }

  function init() {
    const element = root();
    element.addEventListener('click', onClick);
    element.addEventListener(
      'input',
      MKH.ui.debounce((event) => {
        if (event.target.id === 'dexQuery') {
          filter.query = event.target.value.trim();
          filter.shown = 0;
          redrawList();
        }
      }, 150),
    );
    element.addEventListener('change', (event) => {
      if (event.target.id === 'dexCycle') {
        filter.cycle = event.target.value;
        filter.shown = 0;
        redrawList();
      }
    });
    MKH.cardview.bindArt(element);
    draw();
  }

  return { init, show: () => {} };
})();
