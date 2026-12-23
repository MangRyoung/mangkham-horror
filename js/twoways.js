/* 꿈을 먹는 자의 두 갈래(꿈의 세계 A · 현실 세계 B)를 여덟 편으로 번갈아 할 때의 차례표와 여정 그림.
   12-23 14:38 망령 「손으로 남은거 못해본 것 다 해봐」 · 16:55 「이것들은 ui 도 그렇고 개별적으로 신경 많이 써야 된다」:
   한 바퀴 = 두 갈래 한 편씩(어느 쪽을 먼저 해도 된다), 그 뒤에 두 갈래가 같이 보는 막간. 기록지(js/logbook.js)와 탁자의 끝내기 창 · 막간 칸이 쓴다. */
MKH.twoways = (function () {
  const { escape } = MKH.text;
  const SIDES = {
    a: { camp: '06a', folder: 'tdea', name: '꿈의 세계', kind: 'dream' },
    b: { camp: '06b', folder: 'tdeb', name: '현실 세계', kind: 'waking' },
  };
  const ROUNDS = [
    { a: ['06039', '잠의 관문을 지나서'], b: ['06063', '깨어난 악몽'], then: ['the_black_cat', '막간 I', '검은 고양이'] },
    { a: ['06119', '카다스를 찾아서'], b: ['06168', '천 가지 무시무시한 형체'], then: ['the_oneironauts', '막간 II', '꿈 항해자'] },
    { a: ['06206', '달의 어두운 면'], b: ['06247', '돌아갈 수 없는 다리'], then: ['the_great_ones', '막간 III', '위대한 존재'] },
    { a: ['06286', '신들이 기거하는 곳'], b: ['06333', '우주의 가닥을 엮는 자'], then: ['tde_epilogue', '에필로그', '두 갈래의 끝'] },
  ];
  /* 네 편만 하는지 여덟 편을 번갈아 하는지의 답(half | both)이 남는 표시. */
  const SIDES_MARK = 'link/sides';
  const INTERLUDE = '막간:';
  const OTHER_HALF = '~b';

  /* 그림은 글꼴에 기대지 않게 선 그림으로. */
  const ART = {
    dream: '<path d="M15.6 3.2a8.9 8.9 0 1 0 5.2 11.9A7.2 7.2 0 0 1 15.6 3.2Z"/><path d="M18.2 5.2v3M16.7 6.7h3"/>',
    waking: '<path d="M8.5 15.5h7l-1-3.2c1.7-1 2.7-2.7 2.7-4.6a5.2 5.2 0 0 0-10.4 0c0 1.9 1 3.6 2.7 4.6ZM9 18.5h6M10.5 21h3"/>',
    cat: '<path d="M5 20.5c-.6-4.2.3-7.6 2.6-9.9L7 4.5l3.3 2.7a8 8 0 0 1 3.4 0L17 4.5l-.6 6.1c2.3 2.3 3.2 5.7 2.6 9.9Z"/><path d="M9.7 11.8v.8M14.3 11.8v.8M12 14.8v1"/>',
  };
  const icon = (kind) => `<svg class="wayart ${kind}" viewBox="0 0 24 24" aria-hidden="true">${ART[kind]}</svg>`;

  /* ── 차례 ── */
  const refOf = (round, side) => round[side][0];
  const sideOf = (reference) => Object.keys(SIDES).find((side) => ROUNDS.some((round) => refOf(round, side) === reference)) || '';
  const rowsOf = (run, side = '') =>
    MKH.campaign.timeline(run).filter((row) => (side ? row.camp === SIDES[side].camp : ['06a', '06b'].includes(row.camp)));

  function isBoth(run) {
    const rows = rowsOf(run);
    return new Set(rows.map((row) => row.camp)).size > 1 || rows.some(({ entry }) => (entry.marks || {})[SIDES_MARK] === 'both');
  }

  const entryOf = (run, key) => {
    const entry = ((run || {}).log || {})[key];
    return entry && entry.done ? entry : null;
  };
  const toldIn = (run, id) => entryOf(run, INTERLUDE + id) || entryOf(run, INTERLUDE + id + OTHER_HALF);

  /* 지금 할 차례: { at: 몇째 바퀴, scenes: [이 바퀴에서 아직 안 한 참조 카드], interlude: 둘 다 했으면 볼 막간 }. 다 끝났으면 at = 4. */
  function turnOf(run) {
    const at = ROUNDS.findIndex((round) => !toldIn(run, round.then[0]));
    const round = ROUNDS[at];
    if (!round) {
      return { at: ROUNDS.length, scenes: [], interlude: '' };
    }
    const scenes = ['a', 'b'].map((side) => refOf(round, side)).filter((code) => !entryOf(run, code));
    return { at, scenes, interlude: scenes.length ? '' : round.then[0] };
  }

  /* 그 갈래를 마지막으로 한 조사자들 [[시트 id, 정산 줄]]. */
  function lastSeats(run, side) {
    const rows = rowsOf(run, side).filter((row) => Object.keys(row.entry.settle || {}).length);
    return rows.length ? Object.entries(rows[rows.length - 1].entry.settle) : [];
  }

  /* ── 여정 그림 ── press = (종류 'scene' | 'interlude', id) → 단추 표시(탁자에서만). */
  const endWords = (entry) => [String(entry.resolution || '').split(' — ')[0], entry.xp ? '경험치 ' + entry.xp : ''].filter(Boolean).join(' · ');
  const stateOf = (entry, now) => (entry ? 'done' : now ? 'now' : 'later');

  function pressHtml(state, attributes, word) {
    return state === 'now' && attributes ? `<button ${attributes}>${word}</button>` : '';
  }

  function stopHtml(run, turn, index, side, press) {
    const [code, name] = ROUNDS[index][side];
    const entry = entryOf(run, code);
    const state = stateOf(entry, turn.scenes.includes(code));
    const { kind } = SIDES[side];
    const words = entry ? endWords(entry) || '끝냄' : state === 'now' ? '이번 차례' : '';
    return (
      `<div class="waystop ${kind} ${state}">${icon(kind)}<small class="wayno">${index + 1}–${side.toUpperCase()}</small><b>${escape(name)}</b>` +
      `${words ? `<i>${escape(words)}</i>` : ''}${pressHtml(state, press && press('scene', code), '펴기')}</div>`
    );
  }

  function middleHtml(run, turn, index, press) {
    const [id, order, name] = ROUNDS[index].then;
    const entry = toldIn(run, id);
    const state = stateOf(entry, turn.interlude === id);
    const words = entry ? '봤어요' : state === 'now' ? '이제 볼 수 있어요' : '';
    return (
      `<div class="waystop middle ${state}">${icon('cat')}<small class="wayno">${order}</small><b>${escape(name)}</b>` +
      `${words ? `<i>${words}</i>` : ''}${pressHtml(state, press && press('interlude', id), '진행')}</div>`
    );
  }

  function html(run, press = null) {
    const turn = turnOf(run);
    const names = (side) =>
      lastSeats(run, side)
        .map(([, row]) => row.name)
        .filter(Boolean)
        .join(' · ');
    const legend = Object.entries(SIDES).map(
      ([side, { kind, name }]) => `<span class="${kind}">${icon(kind)}<b>${name}</b> <small>${escape(names(side))}</small></span>`,
    );
    const rounds = ROUNDS.map(
      (round, index) =>
        `<div class="wayround${index < turn.at ? ' past' : ''}">${stopHtml(run, turn, index, 'a', press)}${stopHtml(run, turn, index, 'b', press)}${middleHtml(run, turn, index, press)}</div>`,
    );
    return `<section class="twoways"><div class="waylegend">${legend.join('')}</div><div class="wayrounds">${rounds.join('')}</div></section>`;
  }

  return { SIDES, ROUNDS, SIDES_MARK, icon, sideOf, rowsOf, isBoth, turnOf, lastSeats, html };
})();
