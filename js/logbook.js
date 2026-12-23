/* 캠페인 기록지: 인쇄된 기록지의 느낌만 살린 화면 — 끝낸 시나리오마다 결말 · 적힌 줄 · 정산, 캠페인마다 다른 칸, 조사자, 혼돈 주머니 내역을 한 장에 모은다.
   12-23 01:39 ~ 01:42 망령 「PDF 이미지 + 입력칸이 아니라 결말에서 기록해둔 것들 다 보여줘야」 · 「토큰 언제 들어갔는 지 내역도」 ·
   「해당 느낌의 UI 로 바꿔서 실질적으로 이용하기 편리하도록 싹 개선해」: 전의 js/logsheet.js(TTS 기록지 그림 위의 칸)를 대신한다.
   탁자(room/)의 「캠페인 기록지」 · 세션 노트의 결과 기록지 · 진행 화면이 같이 쓴다. 저절로 적히는 것은 진행의 log[시나리오](끝내기 창 · 막간),
   손으로 적는 것은 run.book[캠페인][칸]. 칸의 표는 data/logbook.json(tools/build_guide.py write_logbook — 캠페인 열쇠는 js/campaign.js campaignOf). */
MKH.logbook = (function () {
  const { escape } = MKH.text;
  const campaign = () => MKH.campaign;
  const NOTES = 'campaign_notes';
  const SIDE_SECTIONS = 2;
  let sections = {};

  async function load() {
    /* 진홍색 열쇠의 세계지도는 없어도 나머지 기록지는 보인다. */
    [sections] = await Promise.all([MKH.data.fetchJson('logbook').catch(() => ({})), MKH.atlas.load().catch(() => null)]);
  }

  function sectionsOf(camp) {
    return sections[camp] || [];
  }

  const sectionOf = (camp, id) => sectionsOf(camp).find((item) => item.id === id) || {};

  /* ── 값 ── (run 이 null 이면 진행 없이 펴는 자리 — 적힌 것이 없다) */
  function valueOf(run, camp, id) {
    return (((run || {}).book || {})[camp] || {})[id];
  }

  /* 그 캠페인의 칸을 고칠 수 있게 꺼낸다(없으면 만든다). blank = 처음 값. */
  function openValue(run, camp, id, blank) {
    run.book = run.book || {};
    run.book[camp] = run.book[camp] || {};
    if (run.book[camp][id] === undefined) {
      run.book[camp][id] = blank;
    }
    return run.book[camp][id];
  }

  function addLine(list, text) {
    if (text && !list.some((line) => line.text === text)) {
      list.push({ text });
    }
  }

  /* 기록지 줄 하나를 제 칸(line.sec)에 적는다. 그런 칸이 없으면 false. */
  function placeLine(run, camp, line) {
    const section = sectionOf(camp, line.sec);
    const item = (section.items || []).find((one) => one.name === line.text);
    if (section.type === 'checks' && item) {
      openValue(run, camp, section.id, {})[item.id] = true;
    } else if (section.type === 'rel') {
      addLine(openValue(run, camp, section.id, { n: 0, lines: [] }).lines, line.text);
    } else if (section.type === 'list') {
      addLine(openValue(run, camp, section.id, []), line.text);
    } else {
      return false;
    }
    return true;
  }

  /* 적힌 글이 그 줄인가(「#X#」 · 「#name#」 자리는 아무 글이나 — 뒤의 「은/는 · 이/가」도 이름에 맞춰 적힌다). */
  function isLine(pattern, text) {
    const parts = pattern
      .replace(/#name#(은\/는|이\/가)/, '#name#')
      .split(/#X#|#name#/)
      .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return new RegExp('^' + parts.join('.+') + '$').test(text);
  }

  /* 줄 긋기: 그 칸의 줄 · 손으로 적은 줄 · 끝낸 시나리오에 적힌 줄에서. id 가 없으면(칸 통째 — 실종자 칸) 그 칸의 줄을 모두. */
  function strikeLines(run, camp, line) {
    const hit = (text) => (line.texts || []).some((pattern) => isLine(pattern, text));
    const value = valueOf(run, camp, line.sec);
    const own = Array.isArray(value) ? value : (value && value.lines) || [];
    own.filter((one) => !line.id || hit(one.text)).forEach((one) => (one.out = true));
    (valueOf(run, camp, NOTES) || []).filter((one) => hit(one.text)).forEach((one) => (one.out = true));
    Object.values(run.log || {}).forEach((entry) => {
      const found = (entry.logged || []).filter((text) => hit(text) && !(entry.struck || []).includes(text));
      entry.struck = found.length ? (entry.struck || []).concat(found) : entry.struck;
    });
  }

  function writeSupply(run, camp, line) {
    const seats = openValue(run, camp, line.sec, {});
    const own = seats[line.seat] || [];
    const at = own.findIndex((one) => !one.out && one.text === line.lose);
    seats[line.seat] = line.gain ? own.concat({ text: line.gain }) : own.filter((_, index) => index !== at);
  }

  function writeCount(run, camp, line) {
    const type = sectionOf(camp, line.sec).type;
    if (type === 'rel') {
      openValue(run, camp, line.sec, { n: 0, lines: [] }).n = line.n;
    } else if (type === 'count') {
      openValue(run, camp, line.sec, 0);
      run.book[camp][line.sec] = line.n;
    }
  }

  /* 막간 · 결말의 줄(js/guideeffects.js) 가운데 기록지의 칸을 바꾸는 것 → 적는 함수. */
  const WRITES = {
    strike: strikeLines,
    count: writeCount,
    task: (run, camp, line) => (openValue(run, camp, line.sec, {})[line.seat] = line.n),
    person: (run, camp, line) => (openValue(run, camp, line.sec, {})[line.code] = line.value),
    /* 12-24 게임 중에 지워진 탐사대원(탁자 crossLines): 그 사람의 다른 표시는 두고 줄만 긋는다. */
    cross: (run, camp, line) => {
      const people = openValue(run, camp, line.sec, {});
      people[line.code] = Object.assign({}, people[line.code], { out: true });
    },
    map: (run, camp, line) => MKH.atlas.write(run, line),
    key: (run, camp, line) => (openValue(run, camp, 'keys', {})[line.id] = line.holderName || ''),
    supply: writeSupply,
  };

  /* 게임 중에 늘어난 수(table.logCounts — 뒷면 「경과한 시간 +1」): 결말의 줄을 적은 뒤에 더한다. */
  function addCounts(run, camp, counts) {
    Object.entries(counts || {}).forEach(([sec, by]) => writeCount(run, camp, { sec, n: countOf(run, camp, sec) + by }));
  }

  /* 끝내기 창 · 막간의 줄들을 기록지에 적는다. 돌려주는 것 = 제 칸이 따로 있어 그 칸에 적은 글들(진행 기록의 placed — 기록 줄에서는 감춘다). */
  function record(run, camp, lines) {
    lines.filter((line) => WRITES[line.kind]).forEach((line) => WRITES[line.kind](run, camp, line));
    return lines.filter((line) => line.kind === 'log' && line.sec && placeLine(run, camp, line)).map((line) => line.text);
  }

  /* 손으로 적은 캠페인 기록(줄을 그어 지운 것은 뺀다) — 펴기 전 질문이 끝낸 시나리오의 줄과 같이 읽는다. */
  function handLines(run, camp) {
    return (valueOf(run, camp, NOTES) || []).filter((line) => !line.out).map((line) => line.text);
  }

  /* 기록지에 적힌 수: 칸(줄 그은 것은 뺀 이름 수, 수 칸이면 그 값) · 글(「새끼 #X#마리가 …」). 적힌 것이 없으면 null(글). */
  function countOf(run, camp, sec) {
    const value = valueOf(run, camp, sec);
    return Array.isArray(value) ? value.filter((line) => !line.out).length : typeof value === 'number' ? value : (value || {}).n || 0;
  }

  function countInLines(lines, pattern) {
    const parts = pattern.split('#X#').map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const found = lines.map((line) => new RegExp('^' + parts.join('\\D*(\\d+)\\D*')).exec(line)).filter(Boolean);
    return found.length ? Number(found[found.length - 1][1]) : null;
  }

  /* ── 고치기: 화면의 data-book* 하나 → 진행 문서 고침. data = { book(무엇을), sec, id, by, text } ── */
  function listFor(run, camp, data) {
    const section = sectionOf(camp, data.sec);
    if (section.type === 'rel') {
      return openValue(run, camp, data.sec, { n: 0, lines: [] }).lines;
    }
    if (section.type === 'seatlist') {
      const seats = openValue(run, camp, data.sec, {});
      seats[data.id] = seats[data.id] || [];
      return seats[data.id];
    }
    return openValue(run, camp, data.sec, []);
  }

  function countIn(holder, key, by) {
    holder[key] = Math.max(0, (holder[key] || 0) + by);
  }

  /* 같은 이름이 여럿이면(비상식량) 누른 것과 같은 형편(줄을 그었나)의 것. */
  const isPressed = (line, data) => line.text === data.text && (data.was === undefined || Boolean(line.out) === (data.was === 'out'));

  const EDITS = {
    map: (run, camp, data) => MKH.atlas.edit(run, data.what, data.id),
    day: (run, camp, data) => {
      openValue(run, camp, 'areas_surveyed', {});
      MKH.vale.moveDay(run, Number(data.by));
    },
    cross: (run, camp, data) => {
      openValue(run, camp, data.sec, { n: 0, lines: [] });
      MKH.vale.crossOut(run, data.sec);
    },
    add: (run, camp, data) => addLine(listFor(run, camp, data), String(data.text || '').trim()),
    drop: (run, camp, data) => {
      const list = listFor(run, camp, data);
      const at = list.findIndex((line) => isPressed(line, data));
      list.splice(at, at < 0 ? 0 : 1);
    },
    strike: (run, camp, data) => {
      const line = listFor(run, camp, data).find((item) => isPressed(item, data));
      if (line) {
        line.out = !line.out;
      }
    },
    /* 끝낸 시나리오에 저절로 적힌 줄은 지우지 않고 줄을 긋는다(다시 누르면 되살아난다). */
    strikeLogged: (run, camp, data) => {
      const entry = (run.log || {})[data.id];
      const out = (entry && entry.struck) || [];
      if (entry) {
        entry.struck = out.includes(data.text) ? out.filter((text) => text !== data.text) : out.concat(data.text);
      }
    },
    count: (run, camp, data) => {
      openValue(run, camp, data.sec, 0);
      countIn(run.book[camp], data.sec, Number(data.by));
    },
    rel: (run, camp, data) => countIn(openValue(run, camp, data.sec, { n: 0, lines: [] }), 'n', Number(data.by)),
    seatCount: (run, camp, data) => countIn(openValue(run, camp, data.sec, {}), data.id, Number(data.by)),
    check: (run, camp, data) => {
      const checks = openValue(run, camp, data.sec, {});
      checks[data.id] = !checks[data.id];
    },
    person: (run, camp, data) => {
      const people = openValue(run, camp, data.sec, {});
      people[data.id] = Object.assign({}, people[data.id]);
      if (data.field in PERSON_MARKS) {
        people[data.id][data.field] = !people[data.id][data.field];
        people[data.id].safe = data.field === 'mia' ? !people[data.id].mia : people[data.id].safe;
      } else {
        countIn(people[data.id], data.field, Number(data.by));
      }
    },
    text: (run, camp, data) => {
      if (data.id) {
        openValue(run, camp, data.sec, {})[data.id] = data.text;
      } else {
        openValue(run, camp, data.sec, '');
        run.book[camp][data.sec] = data.text;
      }
    },
  };

  /* 화면의 한 곳(root)에 한 번만 건다. onEdit(고침) — 고침은 (진행 문서) => 바꾸기, onSplit(캠페인) — 「다른 진행으로 옮기기」, redraw — 세계지도에서 도시만 골랐을 때 다시 그리기.
     어떻게 저장할지는 부르는 쪽(탁자 · 세션 노트)이 정한다. */
  function bind(root, onEdit, onSplit, redraw) {
    const send = (data) => onEdit((run) => EDITS[data.book](run, data.camp, data));
    root.addEventListener('click', (event) => {
      const way = event.target.closest('[data-waypick]');
      if (way) {
        wayPick = way.dataset.waypick;
        redraw();
        return;
      }
      const spot = event.target.closest('[data-atlaspick]');
      if (spot) {
        atlasPick = spot.dataset.atlaspick;
        redraw();
        return;
      }
      const split = event.target.closest('button[data-booksplit]');
      const button = event.target.closest('button[data-book]');
      if (split) {
        onSplit(split.dataset.booksplit);
      }
      if (!button) {
        return;
      }
      const field = button.dataset.book === 'add' && !button.dataset.text ? button.parentNode.querySelector('input') : null;
      const data = Object.assign({}, button.dataset, field ? { text: field.value } : {});
      if (data.book !== 'add' || String(data.text).trim()) {
        send(data);
      }
      if (field) {
        refocus(root, field.dataset.bookfield);
      }
    });
    root.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.isComposing && event.target.dataset && event.target.dataset.bookfield) {
        event.preventDefault();
        event.target.parentNode.querySelector('button').click();
      }
    });
    root.addEventListener('change', (event) => {
      if (event.target.dataset && event.target.dataset.book === 'text') {
        send(Object.assign({}, event.target.dataset, { text: event.target.value }));
      }
    });
  }

  /* 세션 노트 · 제작기 화면: 보고 있는 진행(getRun)을 바로 고쳐 보관소에 넣고 다시 그린다. */
  function bindStore(root, getRun, draw) {
    const put = (run) => MKH.store.put('campaigns', run);
    bind(
      root,
      (edit) => {
        const run = getRun();
        edit(run);
        put(run);
        draw();
      },
      (camp) => {
        const run = getRun();
        put(campaign().splitCampaign(run, camp));
        put(run);
        draw();
      },
      draw,
    );
  }

  /* 줄을 더하면 화면이 새로 그려진다 — 이어 적을 수 있게 그 칸으로 돌아간다. */
  function refocus(root, name) {
    const again = Array.from(root.querySelectorAll('input[data-bookfield]')).find((input) => input.dataset.bookfield === name);
    if (again) {
      again.focus();
    }
  }

  /* ── 그리기 ── */
  function attributes(values) {
    return Object.entries(values)
      .map(([key, value]) => ` data-${key}="${escape(String(value))}"`)
      .join('');
  }

  const stepButton = (values, label, by, mark) =>
    `<button class="lbstep"${attributes(Object.assign({}, values, { by }))} aria-label="${escape(label)} ${mark}">${mark}</button>`;

  function stepHtml(count, values, label = '') {
    return `<span class="lbcount">${stepButton(values, label, -1, '−')}<b>${count || 0}</b>${stepButton(values, label, 1, '+')}</span>`;
  }

  const stepsOnly = (values, label) => `<span class="lbcount">${stepButton(values, label, -1, '◀')}${stepButton(values, label, 1, '▶')}</span>`;

  function addHtml(values, placeholder) {
    const name = [values.camp, values.sec, values.id || ''].join('|');
    return (
      `<span class="lbadd"><input data-bookfield="${escape(name)}" placeholder="${escape(placeholder)}" aria-label="${escape(placeholder)}">` +
      `<button class="ghost mini"${attributes(Object.assign({ book: 'add' }, values))}>더하기</button></span>`
    );
  }

  /* 탐험 물자: 이름마다 그림 하나. 누르면 줄을 긋고(다 쓴 것) ✕ 로 지운다. */
  function packListHtml(list, values) {
    const items = list.map((line) => {
      const mine = Object.assign({}, values, { text: line.text, was: line.out ? 'out' : '' });
      return (
        `<span class="lbgood${line.out ? ' out' : ''}"><button class="lbline"${attributes(Object.assign({ book: 'strike' }, mine))} title="누르면 줄을 그어요">${MKH.supplies.icon(line.text)}${escape(line.text)}</button>` +
        `<button class="lbdrop"${attributes(Object.assign({ book: 'drop' }, mine))} title="지우기" aria-label="${escape(line.text)} 지우기">✕</button></span>`
      );
    });
    return `<div class="lbgoods">${items.join('') || '<small class="hint">빈 배낭</small>'}</div>`;
  }

  /* 손으로 적은 줄들: 누르면 줄을 긋고, ✕ 로 지운다. */
  function handListHtml(list, values) {
    const rows = (list || []).map((line) => {
      const mine = Object.assign({}, values, { text: line.text });
      return (
        `<li class="${line.out ? 'out' : ''}"><button class="lbline"${attributes(Object.assign({ book: 'strike' }, mine))} title="누르면 줄을 그어요">${escape(line.text)}</button>` +
        `<button class="lbdrop"${attributes(Object.assign({ book: 'drop' }, mine))} title="지우기" aria-label="지우기">✕</button></li>`
      );
    });
    return rows.length ? `<ul class="lblines">${rows.join('')}</ul>` : '';
  }

  /* 칸의 종류 → 그리는 함수(run, camp, 칸, 조사자들). */
  const SECTIONS = {
    list: (run, camp, section) =>
      handListHtml(valueOf(run, camp, section.id), { camp, sec: section.id }) + addHtml({ camp, sec: section.id }, '이름이나 글을 적어 주세요'),
    count: (run, camp, section) => stepHtml(valueOf(run, camp, section.id), { book: 'count', camp, sec: section.id }, section.title),
    rel: (run, camp, section) => {
      const value = valueOf(run, camp, section.id) || { n: 0, lines: [] };
      return (
        `<div class="lbrow"><span>관계</span>${stepHtml(value.n, { book: 'rel', camp, sec: section.id }, section.title)}</div>` +
        handListHtml(value.lines, { camp, sec: section.id }) +
        addHtml({ camp, sec: section.id }, '있었던 일')
      );
    },
    checks: (run, camp, section) => {
      const value = valueOf(run, camp, section.id) || {};
      const chips = section.items.map(
        (item) =>
          `<button class="pick${value[item.id] ? ' on' : ''}"${attributes({ book: 'check', camp, sec: section.id, id: item.id })}>${value[item.id] ? '✓ ' : ''}${escape(item.name)}</button>`,
      );
      return `<div class="chips">${chips.join('')}</div>`;
    },
    keys: (run, camp, section) => {
      const value = valueOf(run, camp, section.id) || {};
      const rows = section.items.map(
        (item) =>
          `<label class="lbrow"><span>${escape(item.name)}</span><input value="${escape(value[item.id] || '')}" placeholder="보유자"${attributes({ book: 'text', camp, sec: section.id, id: item.id })}></label>`,
      );
      return rows.join('');
    },
    text: (run, camp, section) =>
      `<input value="${escape(valueOf(run, camp, section.id) || '')}" aria-label="${escape(section.title)}"${attributes({ book: 'text', camp, sec: section.id, id: '' })}>`,
    people: (run, camp, section) => {
      const value = valueOf(run, camp, section.id) || {};
      return section.items.map((item) => personHtml(item, value[item.id] || {}, { book: 'person', camp, sec: section.id, id: item.id })).join('');
    },
    seatlist: (run, camp, section, people) =>
      people
        .map(({ id, name }) => {
          const values = { camp, sec: section.id, id };
          const mine = (valueOf(run, camp, section.id) || {})[id] || [];
          /* 비상식량 · 약품 · 휘발유는 여럿일 수 있으니 이미 있는 것도 더할 수 있다. */
          const chips = (section.items || []).map(
            (item) =>
              `<button class="pick lbgive"${attributes(Object.assign({ book: 'add', text: item.name }, values))}>${MKH.supplies.icon(item.name)}${escape(item.name)}</button>`,
          );
          return (
            `<div class="lbseat"><b>${escape(name)}</b>${packListHtml(mine, values)}` +
            `<details><summary>물자 더하기</summary><div class="chips">${chips.join('')}</div>${addHtml(values, '그 밖의 것')}</details></div>`
          );
        })
        .join('') || NO_PEOPLE,
    seatcount: (run, camp, section, people) =>
      people
        .map(({ id, name }) => {
          const count = (valueOf(run, camp, section.id) || {})[id];
          return `<div class="lbrow"><span>${escape(name)}</span>${stepHtml(count, { book: 'seatCount', camp, sec: section.id, id }, name)}</div>`;
        })
        .join('') || NO_PEOPLE,
  };
  const NO_PEOPLE = '<p class="hint">아직 이 캠페인에 앉은 조사자가 없어요.</p>';

  /* 탐사대원 옆의 표시. always = 안 붙어 있어도 눌러서 붙일 수 있는 것, 나머지는 안내가 붙였을 때만 보인다.
     12-23 14:38 망령 「손으로 남은거 못해본 것 다 해봐」: 「실종」 · 「결연함」을 볼 수도 고칠 수도 없었다. */
  const PERSON_MARKS = {
    out: null,
    mia: { word: '실종', always: true },
    resolute: { word: '결연함', always: true },
    victim: { word: '희생자' },
    entity: { word: '존재' },
  };

  function personMarksHtml(item, value, values) {
    return Object.keys(PERSON_MARKS)
      .filter((field) => PERSON_MARKS[field] && (PERSON_MARKS[field].always || value[field]))
      .map((field) => {
        const { word } = PERSON_MARKS[field];
        const pressed = `aria-pressed="${Boolean(value[field])}" aria-label="${escape(item.name + ' ' + word)}"`;
        return `<button class="lbmark${value[field] ? ' on' : ''}" ${pressed}${attributes(Object.assign({ field }, values))}>${word}</button>`;
      })
      .join('');
  }

  function personHtml(item, value, values) {
    const count = (field, word, most) =>
      `<span class="lbpart"><small>${word}${most ? ' / ' + most : ''}</small>${stepHtml(value[field], Object.assign({ field }, values), item.name + ' ' + word)}</span>`;
    return (
      `<div class="lbperson${value.out ? ' out' : ''}"><button class="lbline"${attributes(Object.assign({ field: 'out' }, values))} title="누르면 줄을 그어요(잃은 동료)">${escape(item.name)}</button>` +
      `<span class="lbmarks">${personMarksHtml(item, value, values)}</span>` +
      count('damage', '피해', item.health) +
      count('horror', '공포', item.sanity) +
      '</div>'
    );
  }

  /* 이 캠페인의 조사자: 끝낸 시나리오의 정산에 있던 시트 + 지금 탁자에 앉은 시트. */
  function peopleOf(rows, live) {
    const names = {};
    rows.forEach(({ entry }) => Object.entries(entry.settle || {}).forEach(([id, row]) => (names[id] = row.name || names[id] || id)));
    ((live && live.order) || []).forEach((id) => (names[id] = (live.seats[id] || {}).name || names[id] || id));
    return Object.entries(names).map(([id, name]) => ({ id, name }));
  }

  function peopleHtml(rows, people) {
    const cards = people.map(({ id, name }) => {
      const sheet = MKH.store.get('sheets', id) || {};
      const card = MKH.data.card(sheet.investigator) || {};
      const sum = (field) => rows.reduce((total, { entry }) => total + (((entry.settle || {})[id] || {})[field] || 0), 0);
      const fates = rows.map(({ entry }) => campaign().fateWord((entry.settle || {})[id] || {})).filter(Boolean);
      const trauma = (word, now, got) => `<span class="lbstat"><small>${word}</small><b>${now === undefined ? got : now}</b></span>`;
      return (
        `<div class="lbwho f-${escape(card.faction_code || 'neutral')}"><div><b>${escape(name)}</b><small>${escape(card.name && card.name !== name ? card.name : '')}</small></div>` +
        `<span class="lbstat"><small>얻은 경험치</small><b>${sum('xp')}</b></span>` +
        trauma('육체 외상', sheet.physical, sum('physical')) +
        trauma('정신 외상', sheet.mental, sum('mental')) +
        (fates.length ? `<em>${escape(fates.join(' · '))}</em>` : '') +
        '</div>'
      );
    });
    return cards.join('') || NO_PEOPLE;
  }

  /* 정산 한 줄: 모두 같으면 한 번만, 다르면 사람마다. 시트에 아직 안 넣은 사람은 그렇다고 알린다. */
  function settleWords(row) {
    const cards = (row.cards || []).map((code) => (MKH.data.card(code) || { name: code }).name);
    return [
      '경험치 +' + (row.xp || 0),
      ...campaign().traumaWords(row),
      cards.length ? '「' + cards.join('」 · 「') + '」' : '',
      campaign().fateWord(row),
    ]
      .filter(Boolean)
      .join(' · ');
  }

  function settleHtml(run, { code, entry }) {
    const seats = Object.entries(entry.settle || {});
    const words = seats.map(([, row]) => settleWords(row));
    const waiting = seats.filter(([id]) => {
      const sheet = MKH.store.get('sheets', id);
      return sheet && !(sheet.settled || []).includes(campaign().settleKey(run, code, entry));
    });
    const same = seats.length > 1 && words.every((text) => text === words[0]);
    const lines = same ? ['모두 ' + words[0]] : seats.map(([id, row], index) => (row.name || id) + ' ' + words[index]);
    return lines.length
      ? `<p class="lbsettle">${lines.map((line) => `<span>${escape(line)}</span>`).join('')}` +
          (waiting.length ? `<em>시트에 아직: ${escape(waiting.map(([id, row]) => row.name || id).join(', '))}</em>` : '') +
          '</p>'
      : '';
  }

  /* 진행 메모 가운데 저절로 적힌 「기록지: …」 줄은 위에 따로 나오니 뺀다. */
  function memoOf(entry) {
    const lines = String(entry.notes || '').split('\n');
    return lines.filter((line) => line.trim() && !((entry.logged || []).length && line.startsWith('기록지: '))).join('\n');
  }

  function shownLines(entry) {
    return (entry.logged || []).filter((text) => !(entry.placed || []).includes(text));
  }

  function scenarioHtml(run, camp, row, index, editable) {
    const { code, entry, name } = row;
    const out = entry.struck || [];
    const lines = shownLines(entry).map((text) =>
      editable
        ? `<li class="${out.includes(text) ? 'out' : ''}"><button class="lbline"${attributes({ book: 'strikeLogged', camp, id: code, text })} title="누르면 줄을 그어요">${escape(text)}</button></li>`
        : `<li class="${out.includes(text) ? 'out' : ''}">${escape(text)}</li>`,
    );
    const memo = memoOf(entry);
    const bag = campaign().changeWords(entry.bag);
    return (
      `<article class="lbscene"><header><i>${index + 1}</i><b>${escape(name)}</b>${entry.resolution && entry.resolution !== name ? `<span class="lbres">${escape(entry.resolution)}</span>` : ''}` +
      `<time>${escape(campaign().whenWords(entry.at))}</time></header>` +
      (lines.length ? `<ul class="lblines">${lines.join('')}</ul>` : '') +
      (bag ? `<p class="lbbag">혼돈 주머니 ${escape(bag)}</p>` : '') +
      (memo ? `<p class="lbmemo">${escape(memo)}</p>` : '') +
      settleHtml(run, row) +
      '</article>'
    );
  }

  /* 지금 하고 있는 시나리오(아직 끝내지 않음): 게임 중에 카드가 적어 둔 줄. */
  function liveHtml(live, index) {
    const lines = (live.logNotes || []).map((text) => `<li>${escape(text)}</li>`);
    return (
      `<article class="lbscene now"><header><i>${index + 1}</i><b>${escape(live.name)}</b><span class="lbres">지금 하는 중 · 라운드 ${live.round}</span></header>` +
      (lines.length ? `<ul class="lblines">${lines.join('')}</ul>` : '') +
      '</article>'
    );
  }

  function boxHtml(title, body, extra = '') {
    return `<section class="lbbox"><h4>${escape(title)}${extra}</h4>${body}</section>`;
  }

  function mainHtml(run, camp, rows, live) {
    const scenes = rows.map((row, index) => scenarioHtml(run, camp, row, index, true)).concat(live ? liveHtml(live, rows.length) : []);
    return boxHtml(
      '캠페인 기록',
      (scenes.join('') || '<p class="hint">아직 끝낸 시나리오가 없어요. 탁자의 「시나리오 끝내기」가 결말과 적을 것을 여기에 적어요.</p>') +
        handListHtml(valueOf(run, camp, NOTES), { camp, sec: NOTES }) +
        addHtml({ camp, sec: NOTES }, '손으로 한 줄 적기'),
    );
  }

  /* 혼돈 주머니: (탁자에서 열었으면) 지금 든 토큰 + 토큰 내역. 내역은 이 캠페인의 것 다음에 지금 시나리오의 것. */
  function liveBook(live) {
    const known = live.bagBook || [];
    const guessed = known.length
      ? []
      : Object.entries(live.campaignBag || {}).map(([token, by]) => ({ token, by, camp: true, why: '준비나 주머니 창에서' }));
    return known.concat(guessed).map((line) => Object.assign({ name: live.name + ' (지금)' }, line));
  }

  function bagHtml(run, scen, live, chip) {
    const book = campaign()
      .bagBook(run, scen)
      .concat(live ? liveBook(live) : []);
    const chips =
      live && chip
        ? `<div class="lbchips">${sortedTokens(live.bag)
            .map((token) => chip(token))
            .join('')}</div>`
        : '';
    return boxHtml(
      '혼돈 주머니',
      chips +
        '<h5>토큰이 들어오고 나간 내역</h5>' +
        (campaign().bookHtml(book) || '<p class="hint">이 캠페인에서 더하거나 뺀 토큰이 없어요. 난이도 주머니 그대로예요.</p>') +
        '<p class="hint">축복 · 저주는 뽑을 때마다 빠지는 토큰이라 적지 않아요.</p>',
      live ? ` <small>${live.bag.length}개</small>` : '',
    );
  }

  function sortedTokens(bag) {
    const order = campaign().TOKENS.map(([token]) => token);
    return bag.slice().sort((left, right) => order.indexOf(left) - order.indexOf(right));
  }

  /* 같은 진행에 적힌 다른 캠페인 · 덮어쓰기 전의 기록: 접어 두고 읽기만. */
  function pastHtml(run, camp) {
    const rows = campaign()
      .timeline(run)
      .filter((row) => row.camp !== camp);
    const camps = Array.from(new Set(rows.map((row) => row.camp)));
    const mixed = camps.map((key) => {
      const mine = rows.filter((row) => row.camp === key);
      const book = mine.flatMap((row) => campaign().rowBook(row));
      return foldHtml(
        run,
        key,
        mine,
        (book.length ? '<h5>이 캠페인에서만 쓰인 토큰</h5>' + campaign().bookHtml(book) : '') +
          `<button class="ghost mini" data-booksplit="${escape(key)}" title="이 캠페인의 기록만 새 진행으로 옮겨요. 조사자 시트의 정산은 그대로예요.">다른 진행으로 옮기기</button>`,
      );
    });
    const old = (run.past || []).map((past) => {
      const before = Object.assign({}, run, { log: past.log });
      return foldHtml(before, campaign().campaignHere(before), campaign().timeline(before), '', '덮어쓰기 전 · ');
    });
    return mixed.concat(old).join('');
  }

  function foldHtml(run, camp, rows, tail, head = '앞 캠페인 · ') {
    return (
      `<details class="lbpast"><summary>${head}${escape(campaign().campaignName(camp))} <small>${rows.length}개</small></summary>` +
      rows.map((row, index) => scenarioHtml(run, camp, row, index, false)).join('') +
      tail +
      '</details>'
    );
  }

  /* ── 진홍색 열쇠의 세계지도 ── 12-23 02:10 망령 「그래 그거 ui도 이쁘게 잘 해놓고」: 기록지의 지도 · 경과한 시간 칸. 여행은 탁자의 「세계지도」에서 하고, 여기서는 보고 손으로 고친다. */
  const TIME = 'time';
  let atlasPick = '';

  const hasAtlas = (camp) => camp === MKH.atlas.CAMP && Boolean(MKH.atlas.ready());

  function tripsHtml(state) {
    const names = state.trips.map((trip) => (MKH.atlas.place(trip.to) || { name: trip.to }).name);
    return names.length
      ? `<section class="atkeys"><b>다닌 길</b>${escape([MKH.atlas.place(MKH.atlas.ready().start).name].concat(names).join(' → '))}</section>`
      : '';
  }

  function atlasHtml(run, camp) {
    const atlas = MKH.atlas;
    const state = atlas.stateOf(run);
    const found = atlas.routes(state);
    const id = atlas.place(atlasPick) ? atlasPick : state.here;
    const pressing = (one) => attributes({ atlaspick: one });
    const fix = atlas.fixHtml(state, id, (what) => attributes({ book: 'map', camp, sec: 'map', what, id }));
    return (
      '<div class="lbatlas">' +
      boxHtml(
        '세계지도',
        atlas.timeHtml(state, 0, stepHtml(state.time, { book: 'count', camp, sec: TIME }, '경과한 시간')) +
          `<div class="atbody">${atlas.mapHtml(state, found, id === state.here ? '' : id, pressing)}` +
          `<div class="atside">${atlas.placeHtml(state, found, id, fix)}${atlas.reachHtml(state, found, id, pressing)}${tripsHtml(state)}</div></div>`,
      ) +
      '</div>'
    );
  }

  /* ── 꿈을 먹는 자의 두 갈래(js/twoways.js) ── 기록지는 갈래마다 한 벌이라 여정 그림 아래에서 갈래를 바꿔 본다. */
  let wayPick = '';
  const halfOf = (camp) => Object.values(MKH.twoways.SIDES).find((side) => side.camp === camp);

  function bookCamp(run, scen) {
    const here = campaign().campaignHere(run, scen);
    return halfOf(here) && MKH.twoways.isBoth(run) && wayPick ? wayPick : here;
  }

  function waysHtml(run, camp) {
    if (!halfOf(camp) || !MKH.twoways.isBoth(run)) {
      return '';
    }
    const tabs = Object.values(MKH.twoways.SIDES).map(
      (side) =>
        `<button class="waytab ${side.kind}${side.camp === camp ? ' on' : ''}" data-waypick="${side.camp}" aria-pressed="${side.camp === camp}">${MKH.twoways.icon(side.kind)}${side.name}의 기록지</button>`,
    );
    return `${MKH.twoways.html(run)}<nav class="waytabs">${tabs.join('')}</nav>`;
  }

  /* ── 헴록 베일의 사흘(js/vale.js) ── 날짜 · 갈 곳 · 조사한 지역 · 주민을 한 판에. go = 탁자에서 다음 것을 바로 여는 단추의 표시. */
  function valeHtml(run, camp, go) {
    return MKH.vale.html(run, {
      go,
      day: () => stepsOnly({ book: 'day', camp, sec: 'day' }, '날짜'),
      area: (id) => attributes({ book: 'check', camp, sec: 'areas_surveyed', id }),
      cross: (sec) => attributes({ book: 'cross', camp, sec }),
      step: (sec) => stepHtml((valueOf(run, camp, sec) || {}).n, { book: 'rel', camp, sec }, '친밀도'),
      lines: (sec) =>
        handListHtml((valueOf(run, camp, sec) || {}).lines, { camp, sec }) +
        `<details class="vlmore"><summary>있었던 일 적기</summary>${addHtml({ camp, sec }, '있었던 일')}</details>`,
    });
  }

  /* 캠페인마다 제 판으로 그리는 칸은 아래의 보통 칸에서 뺀다. */
  const VALE_SECTIONS = ['areas_surveyed', 'current_day'];

  function boardedSections(camp) {
    const vale = camp === MKH.vale.CAMP;
    return sectionsOf(camp).filter(({ id }) => (hasAtlas(camp) ? id !== TIME : !vale || !(MKH.vale.isResident(id) || VALE_SECTIONS.includes(id))));
  }

  /* 기록지 한 장. scen = 지금 펴 둔 시나리오(그 캠페인을 보인다), live = 탁자(없으면 끝낸 것만), chip = 토큰 그리는 함수(탁자). */
  function html(run, { scen = '', live = null, chip = null, go = null } = {}) {
    const camp = bookCamp(run, scen);
    const all = campaign()
      .timeline(run)
      .filter((row) => row.camp === camp);
    const rows = live ? all.filter((row) => row.code !== scen) : all;
    const people = peopleOf(rows, live);
    const earned = rows.reduce((sum, { entry }) => sum + (entry.xp || 0), 0);
    const own = boardedSections(camp).map((section) => boxHtml(section.title, SECTIONS[section.type](run, camp, section, people)));
    /* 제 칸이 많은 캠페인(헴록 베일의 주민 여덟 …)은 오른쪽 단에 쌓지 않고 아래에 여러 단으로 편다. */
    const beside = own.length > SIDE_SECTIONS ? '' : own.join('');
    return (
      `<div class="logbook"><header class="lbhead"><small>캠페인 기록지 · ${escape(run.name)}</small><h3>${escape(campaign().campaignName(camp))}</h3>` +
      `<p>끝낸 것 ${rows.length} · 얻은 경험치 ${earned}</p></header>` +
      waysHtml(run, camp) +
      (hasAtlas(camp) ? atlasHtml(run, camp) : '') +
      (camp === MKH.vale.CAMP ? valeHtml(run, camp, go) : '') +
      `<div class="lbcols"><div>${mainHtml(run, camp, rows, live)}</div>` +
      `<div>${boxHtml('조사자', peopleHtml(rows, people))}${beside}${bagHtml(run, scen, live, chip)}</div></div>` +
      (beside || !own.length ? '' : `<div class="lbmany">${own.join('')}</div>`) +
      pastHtml(run, camp) +
      '</div>'
    );
  }

  return { load, html, bind, bindStore, record, addCounts, handLines, countOf, countInLines, settleWords, memoOf };
})();
