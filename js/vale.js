/* 헴록 베일의 만찬: 사흘의 낮과 밤 · 다음에 할 일 · 주민 여덟과의 친밀도 · 조사한 지역.
   12-23 03:34 망령 「진홍색 열쇠처럼 시나리오 특수 기믹 있는거 그 외 있으면 정비 해두고」 · 03:42 「ui 등은 개선해두고」:
   날짜는 앱의 안쪽 수 hidden/day(1 = 첫째 날 낮 … 6 = 마지막 날 밤)로 진행 기록의 marks 에 남고, 현장 조사를 마칠 때마다 하나씩 넘어간다.
   손으로 고친 날짜는 run.book['10'].day = { n, at } — 그 뒤에 시나리오를 끝내면 그 기록이 이긴다. 기록지(js/logbook.js)와 탁자의 끝내기 창이 쓴다. */
MKH.vale = (function () {
  const { escape } = MKH.text;
  const CAMP = '10';
  const FOLDER = 'fhv';
  const DAY = 'hidden/day';
  const OUT = 'out';
  const LAST = 6;
  const PRELUDES = '10704';
  /* 여섯 때: 여는 막(서막 · 저녁 막간)과 밤에만 갈 수 있는 곳. */
  const SLOTS = [
    { day: '첫째 날', opener: 'fhv_prologue', words: '첫째 날 서막' },
    { day: '첫째 날', night: true, opener: 'the_first_evening', words: '첫 번째 저녁', only: 'western_woods' },
    { day: '둘째 날', opener: 'dawn_of_the_second_day', words: '둘째 날 새벽' },
    { day: '둘째 날', night: true, opener: 'the_second_evening', words: '두 번째 저녁', only: 'southern_fields' },
    { day: '마지막 날', opener: 'dawn_of_the_final_day', words: '마지막 날 새벽' },
    { day: '마지막 날', night: true, opener: 'the_final_evening', words: '마지막 저녁', only: 'fate' },
  ];
  /* 기록지 「현장 조사를 마친 지역」의 칸 → 그곳의 시나리오. */
  const AREAS = [
    ['north_point_mine', 'written_in_rock', '10501', '북곶 광산'],
    ['hemlock_harbor', 'hemlock_house', '10523', '헴록 항'],
    ['pearl_ridge', 'the_silent_heath', '10549', '펄 마루'],
    ['akwan_shoreline', 'the_lost_sister', '10569', '아콴 해안'],
    ['eastwick_bog', 'the_thing_in_the_depths', '10588', '이스트윅 습지'],
    ['western_woods', 'the_twisted_hollow', '10605', '서부 숲'],
    ['southern_fields', 'the_longest_night', '10626', '남부 들판'],
  ];
  const ONLY_AT = { western_woods: '첫째 밤', southern_fields: '둘째 밤' };
  const RESIDENTS = [
    ['rachel', '10693'],
    ['leah', '10694'],
    ['simeon', '10695'],
    ['william', '10696'],
    ['river', '10697'],
    ['gideon', '10698'],
    ['judith', '10699'],
    ['theo', '10700'],
  ];
  const isResident = (sec) => RESIDENTS.some(([id]) => id === sec);
  const cardName = (code) => (MKH.data.card(code) || { name: code }).name;

  /* ── 형편 ── */
  /* 손으로 고친 날짜 · 줄 긋기를 막간 · 결말의 조건이 읽는 표시로(js/guidestate.js). rows = 이 캠페인에서 끝낸 것들. */
  function guideMarks(book, rows) {
    const marks = {};
    const hand = (book || {}).day;
    if (hand && hand.at > Math.max(0, ...rows.map(({ entry }) => entry.at || 0))) {
      marks[DAY] = hand.n;
    }
    RESIDENTS.map(([id]) => [id, (book || {})[id]])
      .filter(([, value]) => value && value.out !== undefined)
      .forEach(([id, value]) => (marks[id] = value.out ? OUT : ''));
    return marks;
  }

  function openerDone(rows, slot) {
    return rows.some(({ code }) => code === '막간:' + slot.opener || code.endsWith('~' + slot.opener) || (slot === SLOTS[0] && code === PRELUDES));
  }

  function stateOf(run) {
    const { marks, rows } = MKH.campaign.historyOf(run, CAMP);
    const book = ((run && run.book) || {})[CAMP] || {};
    const day = Math.min(LAST, Math.max(1, Number(marks[DAY]) || 1));
    const last = rows[rows.length - 1];
    return {
      day,
      slot: SLOTS[day - 1],
      opened: openerDone(rows, SLOTS[day - 1]),
      surveyed: book.areas_surveyed || {},
      chosen: (last && last.entry.next) || '',
      over: rows.some(({ code }) => code === '10651'),
      crossed: (id) => marks[id] === OUT,
      rel: (id) => (book[id] || {}).n || 0,
    };
  }

  /* 지금 조사하러 갈 수 있는 곳(여는 막을 마쳤을 때). */
  function openAreas(state) {
    return AREAS.filter(([id]) => !state.surveyed[id] && (!ONLY_AT[id] || state.slot.only === id));
  }

  /* 다음에 할 일들 { scene, word }: 여는 막 → 갈 곳(고른 곳을 먼저) → 마지막 밤에는 골짜기의 운명. */
  function nextSteps(state) {
    if (state.over) {
      return [];
    }
    if (!state.opened) {
      return [{ scene: state.slot.opener, word: state.slot.words }];
    }
    if (state.slot.only === 'fate') {
      return [{ scene: 'fate_of_the_vale', word: cardName('10651') }];
    }
    const steps = openAreas(state).map(([, scene, code, place]) => ({ scene, word: cardName(code), place }));
    return steps.filter((step) => step.scene === state.chosen).concat(steps.filter((step) => step.scene !== state.chosen));
  }

  /* ── 고치기(기록지) ── */
  function moveDay(run, by) {
    const day = stateOf(run).day + by;
    const book = run.book[CAMP];
    book.day = { n: Math.min(LAST, Math.max(1, day)), at: Date.now() };
  }

  function crossOut(run, id) {
    const out = !stateOf(run).crossed(id);
    const book = run.book[CAMP];
    book[id] = Object.assign({ n: 0, lines: [] }, book[id], { out });
  }

  /* ── 그리기 ── */
  const SUN =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4M4 4l3 3M17 17l3 3M4 20l3-3M17 7l3-3"/></svg>';
  const MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="full" d="M20 14.5A9 9 0 0 1 9.5 4 9 9 0 1 0 20 14.5Z"/></svg>';

  function slotHtml(state, slot, index) {
    const at = index + 1;
    const now = at === state.day && !state.over;
    const classes = ['vlslot', slot.night ? 'night' : 'noon', now ? 'now' : '', at < state.day || state.over ? 'past' : ''].filter(Boolean).join(' ');
    return `<li class="${classes}"${now ? ' aria-current="step"' : ''}>${slot.night ? MOON : SUN}<b>${slot.day} ${slot.night ? '밤' : '낮'}</b></li>`;
  }

  /* 사흘 줄. steps = 날짜를 손으로 넘기는 단추(없으면 빈 글). */
  function daysHtml(state, steps) {
    return `<div class="vldays"><ol>${SLOTS.map((slot, index) => slotHtml(state, slot, index)).join('')}</ol>${steps}</div>`;
  }

  /* 다음에 할 일: going(장면) = 탁자에서 바로 여는 단추의 표시, 세션 노트에서는 null 이라 글로만. */
  function nextHtml(state, going) {
    const steps = nextSteps(state);
    if (!steps.length) {
      return '';
    }
    const head = !state.opened ? '다음 막' : state.slot.only === 'fate' ? '마지막 이야기' : state.slot.night ? '밤에 갈 곳' : '낮에 갈 곳';
    const picks = steps.map((step) => {
      const words = `<b>${escape(step.word)}</b>${step.place ? `<small>${escape(step.place)}</small>` : ''}`;
      const chosen = step.scene === state.chosen ? ' chosen' : '';
      return going ? `<button class="vlgo${chosen}"${going(step.scene)}>${words}</button>` : `<span class="vlgo${chosen}">${words}</span>`;
    });
    return `<div class="vlnext"><h5>${head}</h5><div>${picks.join('')}</div></div>`;
  }

  /* 주민 한 사람. ways = { step(칸) 친밀도 − +, lines(칸) 있었던 일, cross(칸) 줄 긋기 단추의 표시 } */
  function residentHtml(state, [id, code], ways) {
    const out = state.crossed(id);
    return (
      `<article class="vlwho${out ? ' out' : ''}"><div class="vlpic">${MKH.locmap.sprite(code)}</div>` +
      `<div class="vlbody"><header><b>${escape(cardName(code))}</b><button class="lbdrop"${ways.cross(id)}>${out ? '되살리기' : '줄 긋기'}</button></header>` +
      `<div class="vlrel"><small>친밀도</small>${ways.step(id)}</div>${ways.lines(id)}</div></article>`
    );
  }

  function areasHtml(state, area) {
    const chips = AREAS.map(([id, , code, place]) => {
      const done = Boolean(state.surveyed[id]);
      const note = ONLY_AT[id] ? ' · ' + ONLY_AT[id] : '';
      return `<button class="vlarea${done ? ' done' : ''}"${area(id)} aria-pressed="${done}"><b>${escape(place)}</b><small>${escape(cardName(code) + note)}</small></button>`;
    });
    return `<div class="vlareas">${chips.join('')}</div>`;
  }

  function html(run, ways) {
    const state = stateOf(run);
    return (
      `<section class="vale">${daysHtml(state, ways.day(state.day))}${nextHtml(state, ways.go)}` +
      `<h5>현장 조사를 마친 지역</h5>${areasHtml(state, ways.area)}` +
      `<h5>헴록 베일의 주민</h5><div class="vlpeople">${RESIDENTS.map((one) => residentHtml(state, one, ways)).join('')}</div></section>`
    );
  }

  return { CAMP, FOLDER, isResident, guideMarks, stateOf, nextSteps, moveDay, crossOut, daysHtml, nextHtml, html };
})();
