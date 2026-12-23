/* 「다음 시나리오에서 …」 — 막간 · 결말 · 준비에서 고른 것이 다음 시나리오를 펼 때의 손 · 자원 · 단서를 바꾸는 것(js/guiderun.js 가 그 차례 · 선택지를 지날 때 부른다).
   12-23 09:35 망령 「침수된 도시의 방향과 과제 … 마저 하다」: 과제의 갈림 열여섯 가지와, 잊힌 시대의 보급품 · 헴록 베일 · 진홍색 열쇠 · 외전에 있는 같은 꼴을 표 하나로.
   진행에는 표시 「carry/<차례>」 = { what, seats } 로 남고(entry.marks), 다음 시나리오를 펼 때 MKH.campaign.carriedInto 가 읽는다(room/state/0772_onward.js). */
MKH.guidecarry = (function () {
  const PREFIX = 'carry/';

  /* 열쇠 = 차례 id, 또는 「차례 id:선택지 id」. task = 그 과제를 맡은 조사자만, mine = 그 차례에 걸린 조사자만(없으면 모두). */
  const CARRY = {
    'plumb_the_depths_choice:away': { clues: 1 },
    'plumb_the_depths_choice:seek': { cards: -1 },
    'prove_your_worth_choice:fix': { resources: -2 },
    'prove_your_worth_choice:trust': { resources: 1 },
    'walking_in_faith_choice:doubt': { firstDraw: 'own' },
    'walking_in_faith_choice:firm': { firstDraw: 'surge' },
    'no_place_like_home_choice:fear': { cards: -2 },
    'good_money_choice:safe': { resources: 3, task: 'good_money' },
    'good_money_choice:squeeze': { noUpkeep: true, task: 'good_money' },
    'toe_the_line_choice:beg': { skills: 1, task: 'toe_the_line' },
    'toe_the_line_choice:firm': { skills: -1, task: 'toe_the_line' },
    'do_no_harm_choice:abandon': { bareStart: true },
    codex_theta_effects: { resources: 2 },
    fewer_resources: { resources: -3, mine: true },
    start_with_clue: { clues: 1, mine: true },
    no_mulligan: { noMulligan: true },
    begin_next_scenario_with_additional_card: { cards: 1 },
    additional_resource: { resources: 1 },
  };

  /* 외전(「스키즈」 오툴 · 로랜드 뱅크스 혼자 하는 것): 「2_additional_resources」 · 「1_additional_card」. */
  const COUNTED = /^(\d)_additional_(resource|card)/;

  function rowOf(key) {
    const counted = COUNTED.exec(key);
    return CARRY[key] || (counted ? { [counted[2] + 's']: Number(counted[1]) } : null);
  }

  function seatsFor(walk, row, input) {
    if (row.task) {
      return [walk.state.taskSeat(row.task)].filter(Boolean);
    }
    return row.mine && ((input || {}).seats || []).length ? input.seats.slice() : null;
  }

  /* 그 차례를 지나면 할 일 줄 하나와 진행의 표시. */
  function note(walk, key, input) {
    const row = rowOf(key);
    if (row) {
      const { task, mine, ...what } = row;
      const seats = seatsFor(walk, row, input);
      walk.state.set(PREFIX + key, { what, seats });
      walk.lines.push({ kind: 'carry', what, seats });
    }
  }

  const signed = (n) => (n > 0 ? '+' : '−') + Math.abs(n);
  const WORDS = {
    resources: (n) => '시작 자원 ' + signed(n),
    clues: (n) => '시작 단서 ' + signed(n),
    cards: (n) => '시작 손 ' + signed(n) + '장',
    skills: (n) => '첫 주요사건 동안 모든 능력 ' + signed(n),
    firstDraw: (way) => (way === 'own' ? '첫 조우 카드 대신 내 덱에서 1장 뽑을 수 있음' : '첫 조우 카드가 급증'),
    noUpkeep: () => '정비 단계에 자원을 얻지 못함',
    noMulligan: () => '멀리건 없음',
    bareStart: () => '시작 장소에 단서 없음',
  };

  const words = (what) =>
    Object.keys(what)
      .map((key) => WORDS[key](what[key]))
      .join(' · ');

  /* 진행의 표시들(entry.marks) 가운데 다음 시나리오로 넘길 것. */
  const readMarks = (marks) =>
    Object.keys(marks || {})
      .filter((key) => key.startsWith(PREFIX) && marks[key])
      .map((key) => marks[key]);

  return { note, words, readMarks };
})();
