/* 오리지널 시나리오 제작의 조각들(시나리오 탭 js/scenario.js 가 부른다).
   12-15 18:23 망령 「시나리오 제작기도 ui랑 기능 개선 검토 해봐」 → 「다~~~ 해봐」:
     장소 배치 칸(판에 놓으면 참조 카드의 구문 줄이 저절로) · 펴면 이렇게(미리 보기) · 도입 글과 결말 칸 · 카드/시나리오 복제 · 공식 카드 가져오기 · 조우 덱 구성.
   시나리오 꼴은 scenario.js 의 것: { id, name, custom, reference(참조 카드), own(자기 카드들), doc(저장 문서) }. */
MKH.scenmake = (function () {
  const { escape } = MKH.text;
  /* 배치 칸에서 들고 있는 카드(딱지를 눌러 집고 칸을 눌러 놓는다 — 끌어 놓기도 같은 길). */
  const hold = { code: '' };
  /* 배치 칸이 맡는 구문 줄(한 장소 한 줄 · 모두의 시작 장소 · 시작 적). 이 꼴이 아닌 줄(둘 중 하나 · 섞어 놓기 …)은 건드리지 않는다. */
  const PLACE_LINE = /^세팅: 장소 놓기 ([^\s|]+) @ (-?\d+),(-?\d+)$/;
  const START_LINE = /^세팅: 조사자 이동 (\S+)$/;
  const FOE_LINE = /^시작 적: ([^\s|]+) (\d+) @ ([^\s|]+)$/;
  /* 판은 놓인 자리보다 한 칸씩 넓게, 적어도 이만큼(망령 「지도도 보통 6~9개는 까니까」). */
  const GRID_LEAST = { rows: 3, cols: 4 };
  const DECK_TYPES = ['enemy', 'treachery'];

  const linesOf = (scenario) => (scenario.reference || {}).auto || [];

  /* 참조 카드의 구문에서 읽은 배치: { places: { 장소: [줄, 칸] }, start: 장소, foes: [{ code, count, at }], rest: 그 밖의 줄 } */
  function layoutOf(scenario) {
    const layout = { places: {}, start: '', foes: [], rest: [] };
    linesOf(scenario).forEach((line) => {
      const place = line.match(PLACE_LINE);
      const start = line.match(START_LINE);
      const foe = line.match(FOE_LINE);
      if (place) {
        layout.places[place[1]] = [Number(place[2]), Number(place[3])];
      } else if (start) {
        layout.start = start[1];
      } else if (foe) {
        layout.foes.push({ code: foe[1], count: Number(foe[2]), at: foe[3] });
      } else {
        layout.rest.push(line);
      }
    });
    return layout;
  }

  /* 배치를 구문 줄로 되적는다: 장소 놓기 → 시작 장소 → 시작 적 → 손으로 적은 나머지 줄. 판에서 내린 장소에 걸린 시작 장소 · 시작 적은 같이 거둔다. */
  function saveLayout(scenario, layout) {
    const placed = (code) => Boolean(layout.places[code]);
    const lines = Object.entries(layout.places)
      .sort(([, left], [, right]) => left[0] - right[0] || left[1] - right[1])
      .map(([code, [row, col]]) => `세팅: 장소 놓기 ${code} @ ${row},${col}`)
      .concat(placed(layout.start) ? ['세팅: 조사자 이동 ' + layout.start] : [])
      .concat(layout.foes.filter((foe) => placed(foe.at)).map((foe) => `시작 적: ${foe.code} ${foe.count} @ ${foe.at}`))
      .concat(layout.rest);
    scenario.reference.auto = lines;
    MKH.store.put('cards', scenario.reference);
  }

  const typeOf = (code) => (MKH.data.card(code) || {}).type_code || '';
  const nameOf = (code) => (MKH.data.card(code) || { name: code }).name;

  function codeAt(layout, row, col) {
    const found = Object.entries(layout.places).find(([, [placedRow, placedCol]]) => placedRow === row && placedCol === col);
    return found ? found[0] : '';
  }

  /* 들고 있는 카드를 칸에 놓는다: 장소면 그 칸으로(있던 장소와는 자리를 맞바꾼다 — 판 밖에서 왔으면 있던 장소는 판 밖으로), 적이면 그 칸의 장소에 시작 적 1. */
  function dropOn(scenario, row, col) {
    const layout = layoutOf(scenario);
    const there = codeAt(layout, row, col);
    if (typeOf(hold.code) === 'location') {
      const from = layout.places[hold.code];
      if (there && there !== hold.code) {
        if (from) {
          layout.places[there] = from;
        } else {
          delete layout.places[there];
        }
      }
      layout.places[hold.code] = [row, col];
      hold.code = '';
    } else if (hold.code && there) {
      const same = layout.foes.find((foe) => foe.code === hold.code && foe.at === there);
      if (same) {
        same.count += 1;
      } else {
        layout.foes.push({ code: hold.code, count: 1, at: there });
      }
    } else {
      return;
    }
    saveLayout(scenario, layout);
  }

  /* 판 위 단추들: [dataset 이름, (배치, 값) → 고침]. */
  const LAYOUT_EDITS = {
    lstart: (layout, code) => (layout.start = layout.start === code ? '' : code),
    loff: (layout, code) => delete layout.places[code],
    lfoeoff: (layout, id) => layout.foes.splice(Number(id), 1),
  };

  /* ── 그리기: 배치 칸 ── */
  function gridSpan(layout) {
    const cells = Object.values(layout.places);
    const rows = cells.map(([row]) => row);
    const cols = cells.map(([, col]) => col);
    const top = Math.min(0, ...rows);
    const left = Math.min(0, ...cols);
    return {
      top,
      left,
      bottom: Math.max(top + GRID_LEAST.rows - 1, ...rows.map((row) => row + 1)),
      right: Math.max(left + GRID_LEAST.cols - 1, ...cols.map((col) => col + 1)),
    };
  }

  function foeChips(layout, code) {
    return layout.foes
      .map((foe, index) => [foe, index])
      .filter(([foe]) => foe.at === code)
      .map(
        ([foe, index]) =>
          `<button class="lfoe" data-lfoeoff="${index}" title="시작 적 — 누르면 빼요">${escape(nameOf(foe.code))}${foe.count > 1 ? ' ×' + foe.count : ''} ✕</button>`,
      )
      .join('');
  }

  function cellHtml(layout, row, col) {
    const code = codeAt(layout, row, col);
    const at = `data-lcell="${row},${col}"`;
    if (!code) {
      return `<div class="lcell empty" ${at}><small>${row},${col}</small></div>`;
    }
    const start = layout.start === code;
    return (
      `<div class="lcell${hold.code === code ? ' held' : ''}${start ? ' start' : ''}" ${at} draggable="true" data-lpick="${escape(code)}">` +
      `<div class="lcard">${MKH.locmap.sprite(code)}</div><b>${escape(nameOf(code))}</b>` +
      `<div class="lfoes">${foeChips(layout, code)}</div>` +
      `<div class="lbtns"><button class="mini${start ? '' : ' ghost'}" data-lstart="${escape(code)}" title="조사자들이 시작하는 장소">${start ? '시작 장소 ✓' : '시작 장소로'}</button>` +
      `<button class="ghost mini" data-loff="${escape(code)}" title="판에서 내리기(따로 둔 장소가 돼요)">내리기</button></div></div>`
    );
  }

  function gridHtml(layout) {
    const span = gridSpan(layout);
    const cells = [];
    for (let row = span.top; row <= span.bottom; row += 1) {
      for (let col = span.left; col <= span.right; col += 1) {
        cells.push(cellHtml(layout, row, col));
      }
    }
    return `<div class="lgrid" style="grid-template-columns:repeat(${span.right - span.left + 1},minmax(0,1fr))">${cells.join('')}</div>`;
  }

  function trayChip(card) {
    return `<button class="pick ltray${hold.code === card.code ? ' on' : ''}" draggable="true" data-lpick="${escape(card.code)}">${escape(card.name)}</button>`;
  }

  function trayHtml(scenario, layout) {
    const waiting = scenario.own.filter((card) => card.type_code === 'location' && !layout.places[card.code]);
    const foes = scenario.own.filter((card) => card.type_code === 'enemy');
    const row = (label, cards, empty) =>
      `<div class="ltrayrow"><small>${label}</small>${cards.map(trayChip).join('') || `<span class="hint">${empty}</span>`}</div>`;
    return (
      row(
        '판 밖의 장소',
        waiting,
        scenario.own.some((card) => card.type_code === 'location') ? '모두 놓았어요.' : '「① 구성 카드」에서 장소를 만들어요.',
      ) + row('시작 적', foes, '적 카드를 만들면 여기에 떠요.')
    );
  }

  function holdHint() {
    if (!hold.code) {
      return '장소 딱지를 누르고(또는 끌어서) 판의 칸에 놓아요. 놓인 장소를 누르면 다시 집어요.';
    }
    return typeOf(hold.code) === 'location'
      ? `「${nameOf(hold.code)}」을(를) 놓을 칸을 눌러요.`
      : `「${nameOf(hold.code)}」이(가) 시작할 장소를 눌러요(누를 때마다 한 마리 더).`;
  }

  /* 펴면 이렇게: 구문이 놓는 장소를 탁자와 같은 그림(연결된 길)으로 — 따로 두는 것 · 시작 적 · 손으로 적은 줄 수도. */
  function previewHtml(scenario, layout) {
    const places = Object.entries(layout.places).map(([code, [row, col]]) => ({ code, row, col, revealed: false }));
    if (!places.length) {
      return '';
    }
    const aside = scenario.own.filter((card) => card.type_code === 'location' && !layout.places[card.code]).length;
    const foes = layout.foes.reduce((sum, foe) => sum + foe.count, 0);
    const notes = [
      '놓이는 장소 ' + places.length + '곳',
      aside ? '따로 두는 장소 ' + aside + '곳' : '',
      layout.start ? '시작 장소 「' + nameOf(layout.start) + '」' : '시작 장소는 탁자에서 골라요',
      foes ? '시작 적 ' + foes + '마리' : '',
      layout.rest.length ? '손으로 적은 구문 ' + layout.rest.length + '줄(⑤ 탁자 자동화)' : '',
    ].filter(Boolean);
    return (
      '<h3>펴면 이렇게 <span class="hint">탁자에 놓이는 모습 — 선은 연결 기호로 이어진 길</span></h3>' +
      `<p class="hint">${escape(notes.join(' · '))}</p>` +
      MKH.locmap.board(places)
    );
  }

  function layoutPaneHtml(scenario) {
    if (!scenario.reference) {
      return '<p class="hint">참조 카드가 없어요.</p>';
    }
    const layout = layoutOf(scenario);
    return (
      '<h3 class="first">장소 배치 <span class="hint">놓는 대로 참조 카드의 구문 줄이 적혀요 — 안 놓은 장소는 따로 둔 카드가 돼요</span></h3>' +
      `<p class="hint lhold${hold.code ? ' on' : ''}">${escape(holdHint())}${hold.code ? ' <button class="ghost mini" data-lcancel="1">내려놓기</button>' : ''}</p>` +
      trayHtml(scenario, layout) +
      gridHtml(layout) +
      previewHtml(scenario, layout)
    );
  }

  /* ── 도입 글 · 결말 ── */
  /* 결말 한 칸의 값: [칸 이름, 글, 꼴]. 수는 「모두」에게 더한다(조사자마다 다른 것은 끝내기 창에서 손으로). */
  const RESOLUTION_NUMBERS = [
    ['xp', '보너스 경험치'],
    ['physical', '육체 외상'],
    ['mental', '정신 외상'],
  ];

  function resolutionHtml(resolution, index) {
    const numbers = RESOLUTION_NUMBERS.map(
      ([field, label]) =>
        `<label class="resnum"><span>${label}</span><input type="number" min="0" value="${Number(resolution[field]) || 0}" data-res="${index}:${field}"></label>`,
    );
    return (
      `<div class="resbox"><div class="bar tight"><input class="resname" value="${escape(resolution.name || '')}" data-res="${index}:name" aria-label="결말 이름">` +
      `<span class="sp"></span><button class="ghost mini" data-resdrop="${index}">빼기</button></div>` +
      `<textarea rows="3" data-res="${index}:story" placeholder="결말 글 — 끝내기 창의 「결말 글 읽기」에 떠요.">${escape(resolution.story || '')}</textarea>` +
      `<textarea rows="2" data-res="${index}:log" placeholder="캠페인 기록지에 적을 것 — 한 줄에 하나.&#10;조사자들이 저택을 불태웠다">${escape(resolution.log || '')}</textarea>` +
      `<div class="resnums">${numbers.join('')}<span class="hint">모두에게 더해요 · 승점은 탁자가 따로 세요</span></div></div>`
    );
  }

  function storyPaneHtml(scenario) {
    const doc = scenario.doc;
    const resolutions = (doc.resolutions || []).map(resolutionHtml);
    return (
      '<h3 class="first">도입 글 <span class="hint">탁자를 펴면 「캠페인 안내」 창 맨 위에 떠요</span></h3>' +
      `<textarea data-note="intro" rows="5" placeholder="조사자들이 이 시나리오에 들어서는 이야기.">${escape(doc.intro || '')}</textarea>` +
      '<h3>준비 <span class="hint">안내 창의 「게임 준비」 — 한 줄에 한 가지</span></h3>' +
      `<textarea data-note="setup" rows="4" placeholder="조우 세트를 모아 조우 덱을 만든다.&#10;서재를 놓고 조사자들을 그곳에 둔다.">${escape(doc.setup || '')}</textarea>` +
      '<h3>결말 <span class="hint">탁자의 「시나리오 끝내기」에서 골라요 — 고르면 기록지 줄 · 경험치 · 외상이 미리 들어가요</span></h3>' +
      (resolutions.join('') || '<p class="hint">아직 결말이 없어요. 없어도 탁자에서 끝낼 수 있어요(경험치는 승점만).</p>') +
      '<button class="mini" data-resadd="1">＋ 결말 추가</button>'
    );
  }

  function addResolution(doc) {
    const list = doc.resolutions || [];
    const number = list.length + 1;
    doc.resolutions = list.concat([{ id: 'R' + number + Date.now().toString(36).slice(-3), name: '결말 ' + number, story: '', log: '', xp: 0 }]);
  }

  /* ── 조우 덱 구성 ── */
  function deckRows(scenario, sharedCards) {
    const count = (cards, type) => cards.filter((card) => card.type_code === type).reduce((sum, card) => sum + (card.quantity || 1), 0);
    const sources = [['이 시나리오', scenario.own]].concat(
      (scenario.doc.sets || []).map((code) => [MKH.data.nameOf('encounters', code), sharedCards.filter((card) => card.encounter_code === code)]),
    );
    return sources.map(([label, cards]) => [label, count(cards, 'enemy'), count(cards, 'treachery')]);
  }

  /* 조우 덱이 무엇으로 이루어지는지: 적 · 음모 막대와 어디서 온 카드인지(이 시나리오 · 세트마다). */
  function deckHtml(scenario, sharedCards) {
    const rows = deckRows(scenario, sharedCards).filter(([, enemies, treacheries]) => enemies + treacheries);
    const enemies = rows.reduce((sum, row) => sum + row[1], 0);
    const treacheries = rows.reduce((sum, row) => sum + row[2], 0);
    const total = enemies + treacheries;
    if (!total) {
      return '<p class="hint warnline">조우 덱이 비어 있어요 — 적 · 음모를 만들거나 아래에서 공식 조우 세트를 넣어요.</p>';
    }
    const chips = rows.map(
      ([label, foes, bad]) => `<span class="scstat"><b>${foes + bad}</b>${escape(label)} <small>적 ${foes} · 음모 ${bad}</small></span>`,
    );
    return (
      `<h3 class="first">조우 덱 구성 <span class="hint">${total}장 — 적 ${enemies} · 음모 ${treacheries}</span></h3>` +
      `<div class="deckbar2" title="적 ${enemies} · 음모 ${treacheries}"><i class="foe" style="flex:${enemies}"></i><i class="bad" style="flex:${treacheries}"></i></div>` +
      `<div class="scstats">${chips.join('')}</div>`
    );
  }

  /* ── 복제 · 가져오기 ── */
  const cloneOf = (value) => JSON.parse(JSON.stringify(value));

  function copyCard(card, changes) {
    const id = MKH.store.newId('cc');
    return Object.assign(cloneOf(card), { id, code: id, custom: true, gmOnly: true }, changes);
  }

  function duplicateCard(scenario, code) {
    const card = MKH.store.get('cards', code);
    if (!card) {
      return '';
    }
    const copy = copyCard(card, { name: card.name + ' (복제)' });
    MKH.store.put('cards', copy);
    scenario.doc.cards.splice(scenario.doc.cards.indexOf(code) + 1, 0, copy.code);
    MKH.store.put('scenarios', scenario.doc);
    return copy.code;
  }

  /* 공식 카드를 내 카드로 베껴 온다(고쳐 쓰게). 공식 자료에만 있는 칸은 뗀다. */
  const OFFICIAL_ONLY = ['encounter_code', 'encounter_position', 'pack_code', 'position', 'hidden', 'duplicate_of', 'alternate_of'];

  function importCard(scenario, code) {
    const card = MKH.data.card(code);
    if (!card) {
      return '';
    }
    const copy = copyCard(card, { auto: cloneOf(MKH.auto.linesOf('cards', code)) });
    OFFICIAL_ONLY.forEach((field) => delete copy[field]);
    MKH.store.put('cards', copy);
    scenario.doc.cards.push(copy.code);
    MKH.store.put('scenarios', scenario.doc);
    return copy.code;
  }

  /* 시나리오를 통째로 복제한다: 카드를 새 번호로 베끼고, 구문 줄 안의 옛 번호도 새 번호로 바꾼다. 새 시나리오 id 를 돌려준다. */
  function duplicateScenario(scenario) {
    const renumber = new Map(scenario.own.map((card) => [card.code, MKH.store.newId('cc')]));
    const swap = (line) => Array.from(renumber).reduce((text, [from, to]) => text.split(from).join(to), line);
    scenario.own.forEach((card) => {
      const id = renumber.get(card.code);
      const name = card.type_code === 'scenario' && card.name === scenario.doc.name ? card.name + ' 복제' : card.name;
      MKH.store.put('cards', Object.assign(cloneOf(card), { id, code: id, name, auto: (card.auto || []).map(swap) }));
    });
    const doc = Object.assign(cloneOf(scenario.doc), {
      id: MKH.store.newId('sc'),
      name: scenario.doc.name + ' 복제',
      cards: scenario.doc.cards.map((code) => renumber.get(code)).filter(Boolean),
    });
    MKH.store.put('scenarios', doc);
    return doc.id;
  }

  /* 가져올 공식 카드 찾기: 이름에 찾는 글이 든 조우 카드(같은 이름은 한 장만) — 줄마다 「가져오기」. */
  const IMPORT_TYPES = ['agenda', 'act', 'location', 'enemy', 'treachery', 'asset', 'story', 'key'];
  const IMPORT_MOST = 8;

  function importRowsHtml(query) {
    const word = query.trim().toLowerCase();
    if (word.length < 2) {
      return '';
    }
    const seen = new Set();
    const found = MKH.data.state.encounter
      .filter((card) => IMPORT_TYPES.includes(card.type_code) && !card.hidden && card.name.toLowerCase().includes(word))
      .filter((card) => !seen.has(card.name + card.type_code) && seen.add(card.name + card.type_code))
      .slice(0, IMPORT_MOST);
    return (
      found
        .map((card) => MKH.cardview.row(card, `<button class="mini" data-importcard="${escape(card.code)}">가져오기</button>`, { type: true }))
        .join('') || '<p class="hint">맞는 공식 카드가 없어요.</p>'
    );
  }

  function importHtml(query) {
    return (
      '<div class="sect importbox"><h3>공식 카드 가져오기 <span class="hint">베껴 와서 고쳐 써요 — 수치 · 글 · 구문이 그대로 따라와요</span></h3>' +
      `<input id="scenImport" type="search" value="${escape(query)}" placeholder="공식 조우 카드 이름 (두 글자부터)" aria-label="가져올 공식 카드 찾기">` +
      `<div class="clist" id="scenImportList">${importRowsHtml(query)}</div></div>`
    );
  }

  /* ── 눌림 · 적기 ── 처리했으면 참(다시 그릴 것), 아니면 거짓. */
  function onClick(event, scenario) {
    const target = event.target.closest(
      '[data-lstart], [data-loff], [data-lfoeoff], [data-lcancel], [data-resadd], [data-resdrop], [data-lpick], [data-lcell]',
    );
    if (!target || !scenario || !scenario.custom) {
      return false;
    }
    const data = target.dataset;
    const edit = Object.keys(LAYOUT_EDITS).find((name) => data[name] !== undefined);
    if (edit) {
      const layout = layoutOf(scenario);
      LAYOUT_EDITS[edit](layout, data[edit]);
      saveLayout(scenario, layout);
    } else if (data.lcancel) {
      hold.code = '';
    } else if (data.resadd) {
      addResolution(scenario.doc);
      MKH.store.put('scenarios', scenario.doc);
    } else if (data.resdrop) {
      scenario.doc.resolutions.splice(Number(data.resdrop), 1);
      MKH.store.put('scenarios', scenario.doc);
    } else if (hold.code && data.lcell && hold.code !== data.lpick) {
      dropOn(scenario, ...data.lcell.split(',').map(Number));
    } else if (data.lpick) {
      hold.code = hold.code === data.lpick ? '' : data.lpick;
    } else {
      return false;
    }
    return true;
  }

  function onInput(event, scenario) {
    const target = event.target;
    if (!scenario || !scenario.custom) {
      return false;
    }
    if (target.dataset.res) {
      const [index, field] = target.dataset.res.split(':');
      const numeric = RESOLUTION_NUMBERS.some(([name]) => name === field);
      scenario.doc.resolutions[Number(index)][field] = numeric ? Math.max(0, Number(target.value) || 0) : target.value;
      MKH.store.put('scenarios', scenario.doc);
      return true;
    }
    return false;
  }

  /* 끌어 놓기(마우스): 딱지 · 놓인 장소를 끌어 칸에 놓는다 — 누르기와 같은 길(hold → dropOn). */
  function bindDrag(element, opened, redraw) {
    element.addEventListener('dragstart', (event) => {
      const picked = event.target.closest && event.target.closest('[data-lpick]');
      if (picked) {
        hold.code = picked.dataset.lpick;
        event.dataTransfer.setData('text/plain', hold.code);
        event.dataTransfer.effectAllowed = 'move';
      }
    });
    element.addEventListener('dragover', (event) => {
      if (hold.code && event.target.closest && event.target.closest('[data-lcell]')) {
        event.preventDefault();
      }
    });
    element.addEventListener('drop', (event) => {
      const cell = event.target.closest && event.target.closest('[data-lcell]');
      const scenario = opened();
      if (!cell || !hold.code || !scenario || !scenario.custom) {
        return;
      }
      event.preventDefault();
      dropOn(scenario, ...cell.dataset.lcell.split(',').map(Number));
      hold.code = '';
      redraw();
    });
    element.addEventListener('dragend', () => {
      if (hold.code) {
        hold.code = '';
        redraw();
      }
    });
  }

  return {
    layoutPaneHtml,
    storyPaneHtml,
    deckHtml,
    importHtml,
    importRowsHtml,
    duplicateCard,
    duplicateScenario,
    importCard,
    onClick,
    onInput,
    bindDrag,
  };
})();
