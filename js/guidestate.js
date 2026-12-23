/* 캠페인 안내를 걷는 동안의 기록 읽기 · 쓰기 — js/guiderun.js 가 쓴다.
   12-23 01:59 망령 「시나리오 막간들도 이런 케이스들 다 검토해」: 안내의 조건(기록지에 X 가 있나 · 몇 개인가 · 누가 적혔나)을 진행 문서에서 읽는다.
   읽는 차례 = 이번에 걸으며 바뀐 것(over) → 사람이 고쳐 누른 답(answers 의 「fact:」 · 「num:」) → 기록지.
   보이는 칸은 기록지에 적힌 글로(줄을 그은 것은 없는 것), 앱 안쪽 표시(hidden)는 끝낼 때 진행 기록에 남긴 표시(entry.marks)로. */
MKH.guidestate = (function () {
  const HIDDEN = 'hidden';
  const OUT = 'out';
  const keyOf = (sec, id) => sec + '/' + (id || '');
  /* 칸 통째를 가리키는 앱의 이름(「$count」 …)은 빈 글로. */
  const ENTRIES = '$num_entries';
  const wholeId = (id) => (String(id || '').startsWith('$') ? '' : id);
  const countKey = (sec, id) => 'num:' + keyOf(sec, id === ENTRIES ? id : wholeId(id));
  /* 12-23 번역 글의 「#name#은/는」을 이름에 맞는 조사로 적는다(「로랜드 뱅크스은/는 식사를 마쳤다」로 적히던 것). */
  const PARTICLES = [
    ['은/는', '은(는)'],
    ['이/가', '이(가)'],
  ];

  function fillName(text, name) {
    return PARTICLES.reduce((made, [word, form]) => made.split('#name#' + word).join(MKH.text.josa(name + form)), text).replace('#name#', name);
  }

  const list = (value) => (Array.isArray(value) ? value : []);
  const lineTexts = (value) =>
    list(value && value.lines ? value.lines : value)
      .filter((line) => !line.out)
      .map((line) => line.text);

  function nameOfCard(code) {
    return (MKH.data.card(code) || {}).name || '';
  }

  /* data = data/story/<폴더>.json, ctx = 방이 넘기는 지금 형편(room/story.js contextOf), answers = 사람이 고른 답. */
  function make(data, ctx, answers) {
    const over = {};
    const bag = Object.assign({}, ctx.bag);
    const book = ctx.book || {};
    const marks = ctx.marks || {};
    const textsOf = (sec, id) => (data.texts || {})[keyOf(sec, id)] || [];
    const isHidden = (sec) => sec === HIDDEN || (data.hiddenSections || []).includes(sec);

    /* ── 있나 없나 ── */
    function writtenIn(sec, id) {
      const value = book[sec];
      const own = lineTexts(value);
      const name = nameOfCard(id);
      if (value && !Array.isArray(value) && value[id] === true) {
        return true;
      }
      /* 12-23: 수를 끼워 적는 글(「발루시아의 선봉장이 살아 있다. (피해 #X#)」)은 적힌 수가 있으면 적힌 것 — 전에는 늘 없다고 봤다. */
      const counted = (text) => text.includes('#X#') && MKH.logbook.countInLines(own.concat(ctx.lines), text) !== null;
      return own.includes(name) || textsOf(sec, id).some((text) => own.includes(text) || ctx.lines.includes(text) || counted(text));
    }

    /* 글이 있는 보이는 칸은 기록지의 글이 기준(사람이 줄을 그으면 없는 것), 나머지는 표시로. */
    function recorded(sec, id) {
      const visible = !isHidden(sec) && (textsOf(sec, id).length || nameOfCard(id));
      return writtenIn(sec, id) || (!visible && Boolean(marks[keyOf(sec, id)]));
    }

    /* 이어진 두 캠페인을 어떻게 하는가(js/guidelink.js): 저쪽 기록이 있으면 both, 아니면 적어 둔 답. */
    const SIDE_FLAGS = { interconnected_campaign: 'both', half_campaign: 'half' };
    const sides = () => (ctx.linked ? 'both' : mark(MKH.twoways.SIDES_MARK) || '');
    const sideFlag = (sec, id) => (sec === HIDDEN ? SIDE_FLAGS[id] : undefined);

    const knowsSides = (cond) => Boolean(cond && sideFlag(cond.section, cond.id) && sides());

    function flag(sec, id) {
      if (sideFlag(sec, id)) {
        return sides() === sideFlag(sec, id);
      }
      const key = keyOf(sec, id);
      const forced = answers['fact:' + key];
      return key in over ? Boolean(over[key]) : forced === undefined ? recorded(sec, id) : Boolean(forced);
    }

    /* 칸 통째(끝맺지 못한 의식의 실종자 넷 · 헴록 베일의 주민): 줄을 그은 칸은 없는 것. 카드 번호인 칸은 그 조사자가 이 캠페인에 있었을 때만. */
    function sectionExists(sec) {
      const key = keyOf(sec);
      const forced = answers['fact:' + key];
      const crossed = (key in over ? over[key] : marks[key]) === OUT || (book[sec] || {}).out;
      const played = !nameOfCard(sec) || ctx.played.includes(sec) || Object.keys(marks).some((mark) => mark.startsWith(sec + '/'));
      return key in over || forced === undefined ? !crossed && played : Boolean(forced);
    }

    /* 앞 시나리오의 기록에 안쪽 표시가 없는(12-23 전에 끝낸) 진행이면, 안쪽 표시는 모르는 것 — 화면이 고칠 수 있는 알약으로 보인다. */
    const unknown = (sec, id) => sec === HIDDEN && !sideFlag(sec, id) && !ctx.fresh && !(keyOf(sec, id) in over) && !(keyOf(sec, id) in marks);

    /* ── 몇 개인가 ── 앱은 칸 통째의 수를 「$count · $relationship · $fatigue」, 적힌 것의 수를 「$num_entries」로 부른다.
       12-23 05:00 헴록 베일을 이어서 해 보다 찾음: 둘 다 모르는 이름이라 늘 0 이었다(친밀도 · 기념품 · 유물 · 되찾은 기억의 수). */
    function entryCount(sec) {
      const inside = (from) => Object.keys(from).filter((key) => key.startsWith(sec + '/') && key !== keyOf(sec));
      const before = inside(marks).filter((key) => marks[key]);
      const now = inside(marks)
        .concat(inside(over))
        .filter((key, index, all) => all.indexOf(key) === index && (key in over ? over[key] : marks[key]));
      const value = book[sec];
      const listed = Array.isArray(value) || (value && value.lines);
      return listed ? lineTexts(value).length + now.length - before.length : now.length;
    }

    function recordedCount(sec, id) {
      const value = book[sec];
      if (!id) {
        const own = typeof value === 'number' ? value : value && typeof value.n === 'number' ? value.n : lineTexts(value).length;
        return own || Number(marks[keyOf(sec)] || 0);
      }
      const pattern = textsOf(sec, id).find((text) => text.includes('#X#'));
      const found = pattern && !isHidden(sec) ? MKH.logbook.countInLines(ctx.lines, pattern) : null;
      return found === null ? list(marks[keyOf(sec, id)]).length || Number(marks[keyOf(sec, id)]) || 0 : found;
    }

    function count(sec, called) {
      if (called === ENTRIES) {
        const told = answers[countKey(sec, called)];
        return told === undefined ? entryCount(sec) : Number(told);
      }
      const id = wholeId(called);
      const key = keyOf(sec, id);
      const forced = answers['num:' + key];
      const now = over[key];
      return key in over ? (Array.isArray(now) ? now.length : Number(now) || 0) : forced === undefined ? recordedCount(sec, id) : Number(forced);
    }

    /* ── 누가 적혔나 ── 「#name#의 존재가 …」 꼴의 줄 · 이름만 적는 칸에서 카드 번호로. */
    function namesIn(sec, id) {
      const names = lineTexts(book[sec]).slice();
      textsOf(sec, id)
        .filter((text) => text.includes('#name#'))
        .forEach((pattern) => {
          const [head, whole] = pattern.split('#name#');
          const slashed = PARTICLES.find(([word]) => whole.startsWith(word));
          const tail = slashed ? whole.slice(slashed[0].length) : whole;
          ctx.lines
            .filter((line) => (head || tail) && line.startsWith(head) && line.endsWith(tail))
            .forEach((line) => names.push(line.slice(head.length, line.length - tail.length - (slashed && !line.includes('/') ? 1 : 0))));
        });
      return names;
    }

    function cards(sec, id) {
      const key = keyOf(sec, id);
      const known = key in over ? over[key] : marks[key];
      return Array.isArray(known) ? known : Array.from(new Set(namesIn(sec, id).map(ctx.codeOf).filter(Boolean)));
    }

    /* ── 탐사대원 · 탐험 물자 · 열쇠 ── */
    function partner(sec, code) {
      const key = 'partner/' + code;
      return key in over ? over[key] : Object.assign({}, marks[key], (book[sec] || {})[code]);
    }

    function supplies(sec, seatId) {
      const key = 'supplies/' + seatId;
      return key in over ? over[key] : lineTexts((book[sec] || {})[seatId]);
    }

    /* 탐사대원은 기록지에 적힌 사람 + 이 폴더가 아는 사람(data.partners). */
    const partnerCodes = (sec) => Array.from(new Set(list(data.partners).concat(Object.keys(book[sec] || {}))));

    const mark = (key) => (key in over ? over[key] : marks[key]);

    /* ── 과제(가라앉은 도시) ── 누가 맡았고 몇 칸 나아갔나. */
    const taskSeat = (id) => mark('task/' + id) || '';
    const seatCount = (sec, seatId) => {
      const now = mark(sec + '/@' + seatId);
      return Number(now === undefined ? (book[sec] || {})[seatId] : now) || 0;
    };
    const taskCount = (id) => (taskSeat(id) ? seatCount('task_progress', taskSeat(id)) : 0);

    /* ── 진홍색 열쇠 · 세계지도 ── 열쇠 보유자는 { type: investigator | enemy | steal, seat, enemy, name }. */
    const keyHolder = (key) => {
      const now = mark('key/' + key) || (book.keys || {})[key];
      return typeof now === 'string' && now ? 'investigator' : (now || {}).type || '';
    };
    const keysHeld = (type) => Object.keys(data.keyNames || {}).filter((key) => keyHolder(key) === type).length;
    const place = (status) => (status === 'current' ? mark('map/here') || '' : '');
    const visited = (status, id) => status === 'visited' && list(mark('map/visited')).includes(id);

    function set(key, value) {
      over[key] = value;
    }

    return {
      data,
      ctx,
      answers,
      over,
      bag,
      isHidden,
      textsOf,
      flag,
      unknown,
      sectionExists,
      count,
      cards,
      mark,
      sides,
      knowsSides,
      partner,
      partnerCodes,
      supplies,
      taskSeat,
      taskCount,
      seatCount,
      keyHolder,
      keysHeld,
      place,
      visited,
      set,
    };
  }

  return { make, keyOf, wholeId, countKey, fillName, nameOfCard, HIDDEN, OUT };
})();
