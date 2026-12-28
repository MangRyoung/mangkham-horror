/* ── 조각 01_base.js — 화면 상태 · change() · 되돌리기 · 같은 순간 쓰기 · 판 확대와 맞춤 ── */
/* 탁자의 눌림. 화면(room/view.js) · 창(room/dialogs.js)이 단 data-do 를 동작 표(ACTIONS)에서 찾아 실행한다.
   탁자를 바꾸는 동작은 모두 change() 를 거친다: 지금 탁자의 사본을 고친 뒤 바뀐 칸만 웹툴 방에 쓴다(room/host.js).
   12-09 망령 「다 같이 하는 거라 GM 이란 개념이 잘 없지」: GM 이든 자리에 앉은 PL 이든 판을 만진다. 남의 손패만 못 본다. */
MKH.table = (function () {
  const rules = () => MKH.tablestate;
  const view = () => MKH.tableview;
  const dialogs = () => MKH.roomdialogs;
  const host = () => MKH.host;
  const says = () => MKH.tablesays;
  const root = () => MKH.dom.byId('roomTable');
  const cardOf = (code) => MKH.data.card(code) || { name: code, code };
  /* 이 브라우저에서만 쓰는 화면 상태: 매트를 보고 있는 자리 · 빈 칸을 고르는 중인 일 · 창이 다루는 대상. */
  const ui = {
    shown: '',
    pick: null,
    focus: null,
    opened: false,
    bagOpen: false,
    switches: {},
    logFilter: '',
    handFolded: false,
    moods: false,
    peek: {},
    mulliganPicks: [],
    drawnPick: -1,
    pay: {},
    placePick: null,
    /* 창에서 판으로 넘겨 고를 장소 후보(03_cards.js openTargets). */
    placeAsk: null,
    miniPick: null,
    /* 이 화면에서 이미 띄운 고르기 창(자리|카드|라운드) — 다시 그릴 때마다 띄우지 않게. */
    asked: new Set(),
    /* 이 화면의 조작이 방금 만든 고르기 창 — 카드 주인이 자리에 없어도 누른 사람에게 띄운다. */
    askFresh: new Set(),
    pressedOutside: false,
  };

  function table() {
    return host().table();
  }

  /* 매트에 보이는 자리: 고른 자리 → 내 자리 → 지금 턴. */
  function shownSeat(current) {
    return current.seats[ui.shown] || current.seats[host().seatId()] || current.seats[current.active] || null;
  }

  /* 12-19 20:14 망령 「GM 상태에서 다른 PL 보드가 펼쳐져있네」: 매트 · 손 줄에 펼 자리. GM 은 조사자 현황판에서 누른 자리만 펴고(다시 누르면 접힘),
     안 눌렀으면 접어 둔다 — 지금 턴인 PL 의 매트를 저절로 펴지 않는다. 동작의 주인(actor)은 전처럼 shownSeat. */
  function matSeat(current) {
    if (host().isGm() && !current.seats[ui.shown]) {
      return null;
    }
    return shownSeat(current);
  }

  /* 뽑기 · 판정 같은 동작의 주인: 내 자리가 탁자에 있으면 나, 아니면(GM) 매트에 보이는 자리. */
  function actor(current) {
    return current.seats[host().seatId()] || shownSeat(current);
  }

  /* 12-15 (망령 님 화면에 「솔로 위니」의 손이 뒷면으로만 보였다 — 웹툴 자리와 조사자 시트가 다르면 제 조사자의 손도 못 봤다):
     함께 하는 게임이라 손은 비밀이 아니다 — 자리에 앉은 사람은 손 줄의 「손 보기」로 남의(또는 둘째 조사자의) 손을 펴 본다(이 화면에서만, ui.peek). */
  function ownHand(seat) {
    return host().isGm() || seat.id === host().seatId();
  }

  function canSeeHand(seat) {
    return ownHand(seat) || (host().canAct() && Boolean(ui.peek[seat.id]));
  }

  function sayLine(line) {
    host().say(line.text, line.mkh);
  }

  function openDialog(kind, args) {
    ui.opened = true;
    dialogs().open(kind, args);
  }

  /* 탁자의 사본을 고쳐 방에 쓴다. 고친 내용이 채팅에 남길 만하면 edit 이 줄({ text, mkh } — room/says.js)을 돌려준다. */
  /* 12-14 망령 「중요한건 찐빠 안내는거고」(전체 검토): 눌린 사이에 탁자가 바뀌어(남이 먼저 판정을 끝냄 · 카드가 이미 옮겨짐) 조작이 터지면
     탁자는 그대로 두고(사본만 고쳤으므로 쓰지 않으면 된다) 화면을 새로 그린 뒤 알린다. 오류는 콘솔에 남긴다. */
  const FAILED = Symbol('failed');

  function tryEdit(edit, after) {
    try {
      const made = edit(after);
      const moved = movesLine(rules().takeMoves());
      const noted = notesLine(rules().takeNotes());
      return made || moved || noted;
    } catch (error) {
      console.error('[탁자] 조작 실패', error);
      rules().takeMoves();
      rules().takeNotes();
      show();
      MKH.app.status('탁자가 그새 바뀌어 그 조작은 하지 못했어요. 화면을 새로 그렸어요.');
      return FAILED;
    }
  }

  /* 12-14 두 창 동시 조작 시험(같은 순간에 둘이 조우 카드를 뽑으니 한쪽 것이 말없이 사라졌다 — PL 창과 해 보니 같은 재앙이 두 사람의 위협 영역에 한 장씩 생겼다):
     방에 쓸 때마다 탁자에 판 번호(rev) · 쓴 창(revBy) · 이번에 쓴 칸(revKeys)을 적는다. 한 조작의 쓰기는 한 묶음으로 들어가므로(웹툴 om_jset_many) 뒤에 들어간 쪽의 셋이 남는다.
     내가 쓴 번호 이하를 남이 쓴 탁자가 오면 둘이 같은 탁자를 보고 동시에 고친 것 — 내 쓰기 가운데 상대가 덮지 않아 남은 칸(다른 조사자의 영역 등)을 고치기 전 값으로 되돌려
     탁자를 상대 조작만 한 모습으로 맞추고, 내 조작은 다시 하라고 알린다. 새 통로 없이 방 상태만 본다. 탁자를 통째로 쓰는 곳(펴기 · 치우기)은 번호를 적지 않는다. */
  const CLIENT = Math.random().toString(36).slice(2, 10);
  /* 뒤에 있는 탭 · 잠든 휴대폰은 남의 탁자를 한참 뒤에야 그린다 — 그때도 맞추게 넉넉히 둔다(탁자를 새로 펴면 번호가 처음부터라 끝없이 두지는 않는다). */
  const COLLIDE_WINDOW = 120000;
  /* 웹툴이 바뀐 칸을 찾아 내려가는 깊이(room/host.js DIFF_DEPTH)와 같아야 한다. */
  const WRITE_DEPTH = 3;
  const STAMP_KEYS = ['rev', 'revBy', 'revKeys'];
  let lastWrite = null;

  function isPlain(value) {
    return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  }

  /* 웹툴 diffOps 와 같은 꼴로, 고치기 전 · 후가 다른 칸의 길(열쇠 배열)들. */
  function changedPaths(before, after, depth, path = []) {
    if (JSON.stringify(before) === JSON.stringify(after)) {
      return [];
    }
    if (depth <= 0 || !isPlain(before) || !isPlain(after)) {
      return [path];
    }
    const keys = Array.from(new Set(Object.keys(before).concat(Object.keys(after))));
    return keys.flatMap((key) => changedPaths(before[key], after[key], depth - 1, path.concat(key)));
  }

  function valueAt(holder, path) {
    return path.reduce((inner, key) => (inner === undefined || inner === null ? undefined : inner[key]), holder);
  }

  function putAt(holder, path, value) {
    const parent = path.slice(0, -1).reduce((inner, key) => (inner[key] = isPlain(inner[key]) ? inner[key] : {}), holder);
    if (value === undefined) {
      delete parent[path[path.length - 1]];
    } else {
      parent[path[path.length - 1]] = value;
    }
  }

  /* 12-15 망령 「되돌리기(Undo) 기능 필수일 듯 … 테스트 하는 과정에서도 있어야 성립」: 내가 한 조작을 최근 것부터 하나씩 되돌린다(손 줄 머리 「↶ 되돌리기」 · Ctrl + Z).
     조작마다 바뀐 칸의 고치기 전 · 후 값을 이 화면의 기억(history)에만 둔다 — 방에는 아무것도 더 쓰지 않는다(요금). 되돌릴 때 그 칸들이 내가 쓴 값 그대로일 때만
     고치기 전 값으로 돌려 쓰고(그새 남이 같은 칸을 바꿨으면 되돌리지 않고 알린다), 탁자 기록 · 채팅에 「되돌림」 줄을 남긴다. 기록(log)은 되돌리지 않는다. */
  const HISTORY_MAX = 30;
  const UNDO_SKIP = ['log', 'logN', 'undo'];
  const history = [];
  let undoing = false;
  /* 12-15 15:42 망령 「탁자 기록은 클릭하면 기록 ui 따로 꾸며서 나오고 거기서 되돌리기, 취소 할 수 있게」: 되돌린 조작은 redoStack 에 — 「되돌리기 취소」(다시 하기 · Ctrl + Y)로 되살린다.
     새 조작을 하면 비운다. redoing = 다시 하는 조작의 글(그동안 remember 가 그 글로 history 에 다시 넣는다). */
  const redoStack = [];
  let redoing = '';

  function remember(before, after) {
    const steps = lastWrite.was
      .filter(([path]) => !UNDO_SKIP.includes(path[0]) && !STAMP_KEYS.includes(path[0]))
      .map(([path, was]) => ({ path, was, now: structuredClone(valueAt(after, path)) }));
    if (!steps.length) {
      return;
    }
    const fresh = after.log.slice(0, Math.max(0, (after.logN || 0) - (before.logN || 0)));
    const said = fresh.length ? fresh[fresh.length - 1].split(' · ').slice(1).join(' · ') || fresh[fresh.length - 1] : quietLabel(steps, after);
    /* at = 이 조작 뒤의 기록 줄 번호(logN), logged = 이 조작이 기록 줄을 남겼나 — 남겼으면 기록 창이 그 줄에 「여기까지 되돌리기」를 단다. */
    history.push({ label: redoing || said, steps, at: after.logN || 0, logged: fresh.length > 0 });
    history.splice(0, Math.max(0, history.length - HISTORY_MAX));
    if (!redoing) {
      redoStack.length = 0;
    }
  }

  /* 기록 줄을 안 남기는 조작(자원 · 단서 − + 같은 수치)의 이름: 바뀐 칸에서 「브라니티 게일 단서 2 → 3」. 표에 없는 칸만이면 「탁자 칸 고침」. */
  const FIELD_WORDS = {
    resources: '자원',
    clues: '단서',
    damage: '피해',
    horror: '공포',
    actions: '행동',
    doom: '파멸',
    hand: '손',
    deck: '덱',
    discard: '버린 더미',
    play: '플레이 영역',
    threat: '위협 영역',
  };

  function quietLabel(steps, after) {
    const words = steps
      .filter(({ path }) => FIELD_WORDS[path[path.length - 1]])
      .map(({ path, was, now }) => {
        const seat = path[0] === 'seats' && after.seats[path[1]];
        const field = (seat ? seat.name + ' ' : '') + FIELD_WORDS[path[path.length - 1]];
        return typeof now === 'number' ? `${field} ${was || 0} → ${now}` : field;
      });
    return words.length ? words.join(' · ') : '탁자 칸 고침';
  }

  function undoLabel() {
    return history.length ? history[history.length - 1].label : '';
  }

  /* 15:30 판정 창 시험: 방을 한 바퀴 돈 탁자는 칸의 차례가 바뀌어 와서({ kind, skill … } → { mod, kind … }) 판정을 연 조작이 되돌려지지 않았다 — 열쇠를 줄 세워 견준다. */
  function sortedJson(value) {
    return JSON.stringify(value, (key, item) =>
      item && typeof item === 'object' && !Array.isArray(item)
        ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
        : item,
    );
  }

  function undoLast() {
    const entry = history.pop();
    if (!entry) {
      MKH.app.status('되돌릴 조작이 없어요(이 화면에서 한 조작만 되돌릴 수 있어요).');
      return;
    }
    const current = table();
    const same = (step) => sortedJson(valueAt(current, step.path)) === sortedJson(step.now);
    if (!current || !entry.steps.every(same)) {
      history.length = 0;
      MKH.app.status('그 뒤에 탁자의 같은 칸이 바뀌어서 「' + entry.label + '」은(는) 되돌릴 수 없어요. 손으로 고쳐 주세요.');
      show();
      return;
    }
    undoing = true;
    change((next) => {
      entry.steps.forEach((step) => putAt(next, step.path, structuredClone(step.was)));
      rules().log(next, '되돌림 — ' + entry.label);
      return says().line('되돌림', entry.label);
    });
    undoing = false;
    redoStack.push(entry);
    keepLogOpen();
  }

  /* 기록 창에서 되돌리면 창을 그대로 둔다(run 이 닫지 않게 ui.opened) — 다른 데서 되돌리면 열린 창을 닫는다. */
  function keepLogOpen() {
    if (dialogs().openKind() === 'log') {
      ui.opened = true;
    } else {
      dialogs().close();
    }
  }

  /* 되돌린 조작을 다시 한다(되돌리기 취소). 그 칸들이 되돌린 값 그대로일 때만. */
  function redoLast() {
    const entry = redoStack.pop();
    if (!entry) {
      MKH.app.status('다시 할 조작이 없어요.');
      return;
    }
    const current = table();
    const same = (step) => sortedJson(valueAt(current, step.path)) === sortedJson(step.was);
    if (!current || !entry.steps.every(same)) {
      redoStack.length = 0;
      MKH.app.status('그 뒤에 탁자의 같은 칸이 바뀌어서 「' + entry.label + '」은(는) 다시 할 수 없어요.');
      show();
      return;
    }
    redoing = entry.label;
    change((next) => {
      entry.steps.forEach((step) => putAt(next, step.path, structuredClone(step.now)));
      rules().log(next, '되돌리기 취소 — ' + entry.label);
      return says().line('되돌리기 취소', entry.label);
    });
    redoing = '';
    keepLogOpen();
  }

  /* 기록 창의 「여기까지 되돌리기」: 그 조작과 그 뒤에 내가 한 조작을 최근 것부터 차례로 되돌린다(하나라도 못 되돌리면 거기서 멈춘다). */
  function undoTo(at) {
    while (history.length && history[history.length - 1].at >= at) {
      const left = history.length;
      undoLast();
      if (history.length >= left) {
        return;
      }
    }
  }

  /* 기록 창이 그릴 때 묻는 것: 되돌릴 · 다시 할 조작의 글과, 되돌릴 수 있는 조작의 기록 줄 번호들. */
  function logBook() {
    return {
      undo: undoLabel(),
      redo: redoStack.length ? redoStack[redoStack.length - 1].label : '',
      ats: history.filter((entry) => entry.logged).map((entry) => entry.at),
    };
  }

  function stampWrite(before, after) {
    const paths = changedPaths(before, after, WRITE_DEPTH);
    after.rev = (before.rev || 0) + 1;
    after.revBy = CLIENT;
    after.revKeys = paths.map((path) => path.join('/'));
    /* 방 상태는 쓰는 자리에서 바로 바뀌므로 고치기 전 값은 떠 둔다. */
    const was = paths.map((path) => [path, structuredClone(valueAt(before, path))]);
    lastWrite = { rev: after.rev, at: Date.now(), was };
  }

  /* 상대가 쓴 칸과 같은 칸이거나 한쪽이 다른 쪽을 품으면 덮인 것. */
  function coveredBy(theirs, path) {
    const mine = path.join('/');
    return theirs.some((other) => other === mine || other.startsWith(mine + '/') || mine.startsWith(other + '/'));
  }

  function undoStray(stray) {
    const current = table();
    const repaired = structuredClone(current);
    stray.forEach(([path, value]) => putAt(repaired, path, value));
    host().write(current, repaired);
    show();
  }

  function noticeCollision(current) {
    if (!lastWrite) {
      return;
    }
    const mine = lastWrite;
    const settled = (current.rev || 0) > mine.rev || Date.now() - mine.at > COLLIDE_WINDOW;
    const overwritten = !settled && current.rev <= mine.rev && current.revBy !== CLIENT;
    if (settled || overwritten) {
      lastWrite = null;
    }
    if (!overwritten) {
      return;
    }
    const stray = mine.was.filter(([path]) => !STAMP_KEYS.includes(path[0]) && !coveredBy(current.revKeys || [], path));
    if (stray.length) {
      setTimeout(() => undoStray(stray), 0);
    }
    MKH.app.status('다른 사람과 같은 순간에 탁자를 만져서 방금 한 조작은 들어가지 않았어요. 탁자를 확인하고 다시 해 주세요.');
  }

  /* 조작 뒤의 정리(판 맞추기 · 교전 · 받은 묶음 · 쓰러짐 · 목표 …)를 사본에 하고, 채팅에 남길 줄을 돌려준다. */
  function settleChange(before, after, made) {
    rules().keepSky(after);
    rules().keepSpace(after);
    rules().keepAbyss(after);
    rules().settleBoard(after);
    rules().clingBack(after);
    const line = made || quietLine(before, after);
    rules().enemiesEntered(before, after);
    rules().dropLoose(after);
    rules().playerDoomPlaced(before, after);
    if (!undoing) {
      rules().openFaceup(after);
      rules().engageSweep(before, after);
      rules().sweepMinis(before, after);
      rules().foesEnter(before, after);
    }
    rules().engagedForced(before, after);
    rules().threadHurtForced(before, after);
    if (!undoing) {
      rules().happenings(before, after);
      rules().lastSweep(before, after);
      rules().dropUnowned(before, after);
    }
    rules().settleDefeats(after, !undoing);
    rules().checkObjective(after);
    rules().topShown(after);
    if (!undoing) {
      rules().bookBag(before, after, bagWhy(before, after));
    }
    rules().trackUndo(before, after);
    return line;
  }

  /* 12-28 망령 「피해 2 버튼이 안 눌려서 진행이 막혔어요」: 조작 뒤의 정리에서 오류가 나면 아무 말 없이 단추만 안 눌렸다(공격에 성공할 때마다 받은 묶음 정리에서 멈춤) —
     탁자에는 쓰지 않고(사본만 고쳤다) 무슨 오류인지 누른 화면에 띄워, 제보에 까닭이 같이 오게 한다. */
  const BROKEN_MS = 12000;

  function trySettle(before, after, made) {
    try {
      return settleChange(before, after, made);
    } catch (error) {
      console.error('[탁자] 조작 뒤 정리 실패', error);
      rules().takeMoves();
      rules().takeNotes();
      show();
      MKH.app.status('탁자를 정리하다 오류가 나서 방금 조작은 들어가지 않았어요. 이 글을 알려 주세요 — ' + error.message, BROKEN_MS);
      return FAILED;
    }
  }

  function change(edit) {
    if (!host().canAct()) {
      MKH.app.status('자리에 앉아야 탁자를 만질 수 있어요.');
      return;
    }
    const before = table();
    const after = structuredClone(before);
    rules().takeMoves();
    rules().takeNotes();
    rules().clearHappened();
    const made = tryEdit(edit, after);
    const line = made === FAILED ? FAILED : trySettle(before, after, made);
    if (line === FAILED) {
      return;
    }
    stampWrite(before, after);
    if (!undoing) {
      remember(before, after);
    }
    const autoCard = autoCardOf(before, after);
    const soakSeat = hurtSeatWithSoak(before, after);
    ui.askFresh = freshAsks(before, after);
    const refused = refusedLines(before, after);
    ui.revealHere = revealStamp(before) === revealStamp(after) ? '' : revealStamp(after);
    host().write(before, after);
    if (line && line.text) {
      host().say(line.text, line.mkh);
    }
    if (autoCard) {
      setTimeout(() => host().say(autoCard.text, autoCard.mkh), AUTO_SAY_WAIT);
    }
    show();
    if (soakSeat && (!ui.opened || revealsOpen())) {
      afterReveals(() => openSoak(soakSeat));
    }
    if (after.tool && after.tool.stamp !== (before.tool || {}).stamp) {
      afterReveals(() => openTool(after.tool));
    }
    if (refused) {
      MKH.app.status(refused, REFUSED_MS);
    }
  }

  function revealStamp(current) {
    return ((current && current.revealShow) || {}).stamp || '';
  }

  /* 12-23 01:39 토큰 내역의 까닭: 이번 조작이 적은 기록 가운데 토큰 · 주머니를 말하는 줄, 없으면 이번 조작의 첫 줄, 기록이 없으면 손으로 고친 것. */
  function bagWhy(before, after) {
    const fresh = after.log
      .slice(0, Math.max(0, (after.logN || 0) - (before.logN || 0)))
      .map((entry) => entry.split(' · ').slice(1).join(' · ') || entry);
    return fresh.find((text) => /토큰|주머니/.test(text)) || fresh[fresh.length - 1] || '손으로 고침';
  }

  /* 이번 조작이 탁자 기록에 새로 적은 줄(탁자가 대신 한 일은 뺀다), 옛 것부터. */
  function freshLines(before, after) {
    return after.log
      .slice(0, Math.max(0, (after.logN || 0) - (before.logN || 0)))
      .map((entry) => entry.split(' · ').slice(1).join(' · ') || entry)
      .filter((text) => !text.startsWith(rules().AUTO_MARK))
      .reverse();
  }

  /* 12-23 00:40 망령 「플레이 막을 때도 경고 메시지가 없어서」: 막힌 까닭은 탁자 기록에만 남아 누른 사람이 몰랐다 — 이번 조작이 막혔다는 줄이면 누른 화면에 바로 띄운다. */
  const REFUSED = /(수 없어요|못해요|못 해요|모자라요)/;
  const REFUSED_MS = 5000;

  function refusedLines(before, after) {
    return freshLines(before, after)
      .filter((text) => REFUSED.test(text))
      .slice(0, 2)
      .join(' / ')
      .replace(/알림 — /g, '');
  }

  /* 이번 조작의 카드 움직임(state.js moveLog — { text, code })을 채팅 카드 한 장으로(줄마다 옮긴 카드의 작은 그림). 조작이 제 줄을 돌려주면 그 줄이 우선. */
  function movesLine(moves) {
    return moves.length ? says().moves(moves) : null;
  }

  /* 12-15 15:57 망령 「덱 셔플 눌렀을 때 … 아무 메시지가 안 뜨는 것도 있어요」: 제 줄을 안 돌려준 조작이 탁자 기록에 줄을 남겼으면 그 줄을 「탁자」 채팅 줄로
     (자동 처리 줄은 따로 「자동 처리」 카드로 가므로 뺀다). 수치 − + 처럼 기록도 안 남기는 조작은 조용히. */
  function quietLine(before, after) {
    const fresh = freshLines(before, after);
    return fresh.length ? says().line('탁자', fresh.join(' / ')) : null;
  }

  function notesLine(notes) {
    return notes.length ? says().line('탁자', notes.join(' / ')) : null;
  }

  /* 12-10 01:20 망령 「계속 해」(적이 공격하면 피해 나누기 창을 바로): 이번 조작으로 피해 · 공포를 받은 조사자에게 대신 받을 자산이 있으면 피해 나누기 창을 연다.
     창만 여는 것이라 탁자는 바뀌지 않는다(나누지 않고 닫아도 된다). 다른 창이 막 열린 조작(ui.opened)이면 그 창을 두고 열지 않는다.
     방에 쓰기 전에 본다 — 쓰고 나면 before 가 after 와 같아진다(autoCardOf 와 같은 까닭). 그런 조사자의 id, 없으면 빈 글. */
  function hurtSeatWithSoak(before, after) {
    const hurt = rules()
      .seatList(after)
      .find((seat) => {
        const was = before.seats[seat.id];
        /* seat.dealt: 카드 글대로 이미 자산까지 나눈 피해(직접 피해 · 「자산에 먼저」) — 나누기 창을 열지 않는다. */
        const took = was && (seat.dealt || 0) === (was.dealt || 0) && (seat.damage > was.damage || seat.horror > was.horror);
        return took && rules().soakOpens(after, seat);
      });
    return hurt ? hurt.id : '';
  }

  /* 자동 처리 카드는 그 조작의 채팅 줄(조우 카드 · 판정) 바로 뒤에 오게 조금 늦춰 보낸다. */
  const AUTO_SAY_WAIT = 700;

  /* 이번 조작에 탁자가 대신 한 일(자동 처리)이 있으면 채팅에도 한 장으로 남긴다. 되돌리기는 탁자 위 「자동 처리」 띠에서. */
  /* 쓰기 전에 본다 — 쓰고 나면 before(방 상태)가 after 와 같아진다. 새 자동 처리가 없으면 null. */
  function autoCardOf(before, after) {
    const fresh = after.undo && after.undo.id !== (before.undo || {}).id;
    return fresh ? says().auto(after.undo.lines) : null;
  }

  /* 매트에 보이는 자리를 고친다. */
  function changeSeat(edit) {
    if (shownSeat(table())) {
      change((next) => edit(shownSeat(next), next));
    }
  }

  /* 판정 띠에 손 카드를 보일 자리(room/testview.js handRowHtml): 판정하는 조사자가 매트에 보이는 자리이고, 내가 만질 수 있고 그 손을 볼 수 있을 때. */
  function testHandSeat(current, seat) {
    const test = current.test;
    return test && seat && test.seat === seat.id && host().canAct() && canSeeHand(seat) ? seat : null;
  }

  /* 동작의 주인(내 조사자)이 있어야 하는 고침. */
  /* 아직 장소에 서지 않은 조사자들. */
  /* 12-19 주머니 차원문 안(seat.portal)의 조사자는 다음 차례가 시작될 때까지 장소를 고르지 않는다. */
  function unplaced(current) {
    return rules()
      .seatList(current)
      .filter((seat) => !seat.at && !seat.portal);
  }

  function changeActor(edit) {
    if (actor(table())) {
      change((next) => edit(actor(next), next));
    } else {
      MKH.app.status('앉은 조사자가 없어요. 「탁자」에서 조사자를 불러와 주세요.');
    }
  }

  function counterOf(seat, id) {
    return (seat.counters || []).find((item) => item.id === id);
  }

  /* 매트의 − + 로 고친 피해 · 공포: 카드에서 「받은」 것이 아니라고 적어 둔다(state mistEaseSweep). */
  function byHand(seat, field, by) {
    seat[field] = step(seat[field], by);
    seat.byHand = (seat.byHand || 0) + 1;
  }

  function step(value, by, floor = 0) {
    return Math.max(floor, value + Number(by));
  }

  /* ── 그리기 ── */
  /* 12-19 22:55 시험방 제보(왼쪽에 칸이 없다): 판이 있으면 위 · 왼쪽에도 한 줄 — 판 전체를 한 칸 밀어 그린다(css .mapbox.picking). */
  function drawSlots(current) {
    const map = root().querySelector('.mapbox');
    const { width, height } = MKH.locmap.CELL;
    const edge = current.places.length ? 1 : 0;
    const rows = Math.max(0, ...current.places.map((place) => place.row + 1)) + 1 + edge;
    const columns = Math.max(0, ...current.places.map((place) => place.col + 1)) + 1 + edge;
    map.style.width = columns * width + 'px';
    map.style.height = rows * height + 'px';
    map.classList.toggle('picking', Boolean(edge));
    map.style.setProperty('--pick-x', edge * width + 'px');
    map.style.setProperty('--pick-y', edge * height + 'px');
    map.insertAdjacentHTML('beforeend', view().slotsHtml(current, ui.pick.cells));
  }

  /* 09:31 망령 「교전은 … 서로 교전 선으로 묶어줘」: 판 위에서 교전 중인 적과 그 조사자의 말을 붉은 선으로 잇는다.
     카드 · 말의 자리는 그린 뒤에야 알 수 있어, 판을 그리고 나서 자리를 재어 선 그림(svg)을 판(mapbox)에 얹는다. 판은 화면에 맞춰 줄어 있을 수 있어 제 크기로 되돌려 잰다. */
  /* 12-14 망령 「4 다 하고」(교전 선 끝 동그라미가 적 카드 · 스탠디 이름을 가렸다): 선 끝을 가운데가 아니라 상대 쪽으로 난 테두리에 둔다.
     box = { x, y(가운데), w, h(반 폭 · 반 높이) }. 두 칸이 겹쳐 테두리 밖으로 못 나가면 가운데 그대로. */
  function edgePoint(box, toward) {
    const dx = toward.x - box.x;
    const dy = toward.y - box.y;
    const reach = Math.min(dx ? box.w / Math.abs(dx) : Infinity, dy ? box.h / Math.abs(dy) : Infinity);
    return reach < 1 ? [box.x + dx * reach, box.y + dy * reach] : [box.x, box.y];
  }

  function drawEngagements(current) {
    const map = root().querySelector('.mapbox');
    /* 12-23 시험 방: 창 크기가 바뀌어 다시 잴 때(refit) 앞서 그린 선이 엉뚱한 자리에 남았다 — 걷고 새로 그린다. */
    map.querySelectorAll('.engagelines').forEach((old) => old.remove());
    const base = map.getBoundingClientRect();
    const scale = base.width / map.offsetWidth || 1;
    const boxOf = (element) => {
      const rect = element.getBoundingClientRect();
      return {
        x: (rect.left + rect.width / 2 - base.left) / scale,
        y: (rect.top + rect.height / 2 - base.top) / scale,
        w: rect.width / scale / 2,
        h: rect.height / scale / 2,
      };
    };
    const lines = current.enemies
      .filter((enemy) => enemy.at && enemy.engaged)
      .map((enemy) => [map.querySelector(`.foes .tcard[data-id="${enemy.uid}"]`), map.querySelector(`.standee[data-id="${enemy.engaged}"]`)])
      .filter(([foe, standee]) => foe && standee)
      .map(([foe, standee]) => {
        const [from, to] = [boxOf(foe), boxOf(standee)];
        const [x1, y1] = edgePoint(from, to);
        const [x2, y2] = edgePoint(to, from);
        return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/><circle cx="${x1}" cy="${y1}" r="5"/><circle cx="${x2}" cy="${y2}" r="5"/>`;
      });
    if (lines.length) {
      map.insertAdjacentHTML('beforeend', `<svg class="engagelines" width="${map.offsetWidth}" height="${map.offsetHeight}">${lines.join('')}</svg>`);
    }
  }

  /* 막간 칸의 읽던 자리: 답을 누를 때마다 탁자를 다시 그려 글이 맨 위로 튀었다 — 같은 막간이면 글 칸(두 갈래면 갈래마다 data-keep)의 굴린 만큼을 되돌린다. */
  let readingOf = '';

  function readingSpots({ interlude }) {
    const now = interlude ? interlude.id + ':' + Boolean(interlude.done) : '';
    const same = now === readingOf;
    readingOf = now;
    return same ? Array.from(root().querySelectorAll('.interread')).map((part) => [part.dataset.keep || '', part.scrollTop]) : [];
  }

  function keepReading([side, top]) {
    const part = root().querySelector(side ? `.interread[data-keep="${side}"]` : '.interread');
    if (part) {
      part.scrollTop = top;
    }
  }

  function show() {
    const current = table();
    if (!current) {
      root().innerHTML = view().emptyHtml(MKH.store.campName(), host().canAct());
      return;
    }
    noticeCollision(current);
    offerGuide(current);
    offerAsk(current);
    dropStalePick(current);
    const seat = matSeat(current);
    const scroll = root().querySelector('.felt');
    const kept = scroll ? [scroll.scrollLeft, scroll.scrollTop] : [0, 0];
    const reading = readingSpots(current);
    root().innerHTML =
      view().phaseHtml(current, { open: ui.bagOpen, folded: switchOn('bagFold') }) +
      view().topHtml(current) +
      view().autoHtml(current) +
      view().boardHtml(current, (ui.pick || ui.placePick || ui.miniPick || { hint: '' }).hint, Boolean(ui.placePick), {
        pickMini: ui.miniPick ? ui.miniPick.ids : null,
        pickOnly: ui.placePick ? ui.placePick.only : null,
        pickNotes: (ui.placePick && ui.placePick.notes) || {},
        /* 결정은 그만두어도 띠에 남는다 — 선택지의 「그만」과 헷갈리지 않게. */
        pickLater: ui.placePick && ui.placePick.asked && ui.placePick.asked.action === 'decidePick' ? '나중에' : '',
        pickExtras: (ui.placePick && ui.placePick.extras) || [],
        shownId: seat ? seat.id : '',
        test: MKH.testview.panelHtml(current, {
          picked: ui.drawnPick < (current.drawn || []).length ? ui.drawnPick : -1,
          handSeat: testHandSeat(current, seat),
          folded: testFolded(current),
          kinds: Boolean(ui.testKinds) && ui.testKinds === testKey(current.test),
        }),
        testFolded: testFolded(current),
        movePlaces: Boolean(ui.movePlaces),
        matPin: MKH.room && MKH.room.matPin ? MKH.room.matPin() : null,
        seatsFolded: switchOn('seatsFold'),
        interlude: interludeBoard(current) || atlasBoard(current),
      }) +
      (seat
        ? view().matHtml(current, seat, { canAct: host().canAct(), canSeeHand: Boolean(seat && canSeeHand(seat)) })
        : view().matFoldedHtml(current)) +
      view().logHtml(current) +
      /* 12-17 04:53 망령 「핸드는 필요 없잖아 막간에 ㅋㅋ」: 판 위 막간 칸이 열린 동안(적기 전)은 손 줄을 그리지 않는다. */
      (current.interlude && !current.interlude.done
        ? ''
        : view().handBarHtml(current, seat, {
            canAct: host().canAct(),
            canSeeHand: Boolean(seat && canSeeHand(seat)),
            folded: ui.handFolded,
            undo: undoLabel(),
            ownHand: Boolean(seat && ownHand(seat)),
            peeking: Boolean(seat && ui.peek[seat.id]),
          }));
    if (ui.pick) {
      drawSlots(current);
    }
    const mat = root().querySelector('.rmat');
    if (mat) {
      mat.classList.toggle('moods', ui.moods);
      mat.classList.toggle('showempty', switchOn('emptySlots'));
    }
    placeHand();
    atlas().settle(root());
    refit(current);
    root().querySelector('.felt').scrollTo(kept[0], kept[1]);
    applyPan(root().querySelector('.felt'));
    reading.forEach(keepReading);
    followTest(current.test, seat);
    MKH.tablepeek.hide();
    MKH.tablefx.play(root(), seat ? seat.id : '');
    dialogs().refresh(current);
  }

  /* 12-13 망령 「판 확대 · 축소 — 하자」: 판의 배율 — 이 브라우저에 기억(ZOOM_KEY). 안 정했으면 「맞춤」(칸 폭에 맞춰 FIT_GROW 배까지 키운다).
     − + 는 ZOOM_STEPS 를 한 칸씩, 판 위에서 Ctrl + 휠도 같다. 끌어 놓기 · 교전 선 · 칸 계산은 그려진 크기와 원래 크기의 비로 이미 배율을 따른다. */
  const ZOOM_KEY = 'mkh.room.zoom';
  const ZOOM_STEPS = [0.42, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.25, 1.4, 1.6, 1.8, 2];
  const FIT_GROW = 1.5;
  /* 12-15 15:50 망령 「맵이 하나여도 기본적으로 저 9개 사이즈 정돈 유지하도록 하고 보드가」: 맞춤은 장소가 적어도 3 × 3 판에 맞춘 크기까지만 키운다(fitFelt 는 맵 칸 높이를 늘 그대로 둔다). */
  const FIT_LEAST = { columns: 3, rows: 3 };

  function zoomSetting() {
    return Number(localStorage.getItem(ZOOM_KEY)) || 0;
  }

  /* 손 줄을 채팅 칸의 입력칸 위에 놓는 것은 들머리(room/embed.js placeHand)가 한다 — 웹툴 문서의 채팅 칸을 재야 해서. 세션 노트 쪽에는 없다. */
  function placeHand() {
    if (MKH.room && MKH.room.placeHand) {
      MKH.room.placeHand();
    }
  }

  /* 12-15 15:45 망령 「여기서 스크롤이 발생 안하도록 … 한 화면에 담겼으면」: 넓은 화면(왼쪽 띠가 한 화면 높이)에서 맵 칸의 높이 =
     왼쪽 띠 높이 − 탁자 위에서 맵 칸까지 − 맵 아래의 것(판정 띠 · 보드 칸). css 의 어림값 대신 그려진 크기로 잰다(자동 처리 띠 · 판정 띠가 있고 없음에 따라).
     16:02 「조우덱 끝줄 옆이랑 맞춰」: 한 번 적은 뒤 맵 아래 마지막 칸의 아래 끝과 왼쪽 띠(조우 덱 칸)의 아래 끝 차이를 재서 그만큼 맵 칸 높이로 메운다
     (판 밖의 적 줄 · 판정 띠 안 손 줄처럼 어림에 안 든 것까지 맞춘다). */
  const BELOW_BOARD = ['.rmat'];
  const FELT_MIN = 260;

  function fitFelt() {
    const felt = root().querySelector('.felt');
    const rail = root().querySelector('.rtop');
    if (!felt) {
      return;
    }
    if (!rail || getComputedStyle(rail).position !== 'sticky') {
      felt.style.maxHeight = felt.style.height = '';
      if (rail) {
        rail.style.height = '';
      }
      return;
    }
    fitRail(rail);
    const grid = root();
    /* 12-21 「보드 탭」: 보드 칸이 채팅 칸으로 옮겨 가 있으면(화면에 고정 — css .mat-side) 맵 아래에 없는 것으로 친다. */
    const parts = BELOW_BOARD.map((selector) => root().querySelector(selector)).filter((part) => part && getComputedStyle(part).position !== 'fixed');
    const mat = parts.find((part) => part.matches('.rmat')) || null;
    const extra = extraRows(mat);
    const below =
      parts.reduce((sum, part) => sum + part.getBoundingClientRect().height + (parseFloat(getComputedStyle(part).marginTop) || 0), 0) - extra;
    const room = rail.getBoundingClientRect().height - (felt.getBoundingClientRect().top - grid.getBoundingClientRect().top) - below;
    setFeltHeight(felt, room);
    const last = parts[parts.length - 1] || felt.closest('.rboard');
    const short = rail.getBoundingClientRect().bottom - (last.getBoundingClientRect().bottom - extraRows(mat));
    setFeltHeight(felt, felt.getBoundingClientRect().height + short);
  }

  /* 16:11 망령 「아래 끝선 안맞춰져 있는데 저거 때문에 스크롤 생기잖아」: 왼쪽 띠 높이를 css 어림(100vh − 72) 대신, 맨 위로 굴렸을 때 탁자 윗변부터 보이는 칸의 아랫변까지로 잰다
     (웹툴 위 띠 · 화자 줄이 펴져 있으면 탁자가 그만큼 아래서 시작한다). 그 높이가 RAIL_MIN 보다 작으면 굴리는 칸 높이에 맞춘다(띠가 sticky 라 굴려서 본다). */
  const RAIL_MIN = 520;
  /* 잰 값 위에 남기는 여유(반올림). 탁자 아래의 여백(붙은 칸 · 굴리는 칸의 아래 안쪽 여백)은 fitRail 이 잰다 — 16:15 「이 상태에서 스크롤은 왜 생기는거야」. */
  const RAIL_GAP = 2;

  function scrollerOf(element) {
    let node = element.parentElement || (element.getRootNode() && element.getRootNode().host);
    while (node && node !== document.body && node !== document.documentElement) {
      if (/(auto|scroll)/.test(getComputedStyle(node).overflowY)) {
        return node;
      }
      node = node.parentElement || (node.getRootNode() && node.getRootNode().host);
    }
    return null;
  }

  function fitRail(rail) {
    const scroller = scrollerOf(root());
    const visibleTop = scroller ? scroller.getBoundingClientRect().top : 0;
    const visibleHeight = scroller ? scroller.clientHeight : window.innerHeight;
    const scrolled = scroller ? scroller.scrollTop : window.scrollY;
    const topAtRest = root().getBoundingClientRect().top + scrolled - visibleTop;
    const host = root().getRootNode().host || root();
    const tail =
      Math.max(0, host.getBoundingClientRect().bottom - root().getBoundingClientRect().bottom) +
      (scroller ? parseFloat(getComputedStyle(scroller).paddingBottom) || 0 : 0);
    const height = visibleHeight - topAtRest - tail - RAIL_GAP;
    rail.style.height = Math.floor(height >= RAIL_MIN ? height : visibleHeight - tail - RAIL_GAP) + 'px';
  }

  /* 판 크기를 다시 맞춘다(그린 뒤 · 창이나 붙은 칸의 크기가 바뀔 때 — 웹툴 채팅 칸을 접고 펴도). */
  /* 판정 칸이 떠 있는 동안 판 위 띠의 높이 — 맵 위에 뜬 두 칸(현황판 · 판정 칸)이 그 아래에서 시작한다(css .asking). 두 칸 사이가 넉넉한 화면은 전처럼 사이에 둔다. */
  const ASK_BETWEEN = 1100;

  function askRoom() {
    const frame = root().querySelector('.rboard');
    const asks = Array.from(frame.querySelectorAll(':scope > .startask'));
    const folded = Boolean(frame.querySelector(':scope > .rtest.folded'));
    const tight = asks.length > 0 && (folded || (frame.classList.contains('testing') && frame.clientWidth < ASK_BETWEEN));
    frame.classList.toggle('asking', tight);
    const last = tight && asks[asks.length - 1].getBoundingClientRect().bottom - frame.getBoundingClientRect().top;
    frame.style.setProperty('--ask', (last || 0) + 'px');
  }

  function refit(current = table()) {
    if (!current || !root().querySelector('.felt')) {
      return;
    }
    askRoom();
    fitFelt();
    fitBoard();
    drawEngagements(current);
  }

  let refitPending = false;

  function scheduleRefit() {
    if (!refitPending) {
      refitPending = true;
      requestAnimationFrame(() => {
        refitPending = false;
        refit();
      });
    }
  }

  /* 16:31 망령 「2줄 생길 경우 아래로 스크롤 시켜도 돼. 이래버리면 맵이 너무 좁다」: 플레이 영역이 두 줄 이상이면 둘째 줄부터의 높이 —
     맵 칸은 첫 줄까지만 보고 맞추고, 나머지는 한 화면 아래로 내려간다(굴려서 본다). */
  function extraRows(mat) {
    const area = mat && mat.querySelector('.playarea');
    /* 12-16 「플레이 영역에 아무것도 없으면 아래에 창이 안 나타나던데」: 빈 슬롯 칸을 숨긴 뒤(16:35)로 숨은 칸(높이 0 · 윗변 0)이 첫 줄로 잡혀
       보이는 칸 전부가 「둘째 줄」로 세어졌다 — 맵 칸이 그만큼 길어져 보드 칸이 화면 아래로 밀려났다. 보이는 칸만 센다. */
    const boxes = area ? Array.from(area.children).filter((box) => box.getClientRects().length && box.getBoundingClientRect().height > 0) : [];
    if (!boxes.length) {
      return 0;
    }
    const firstTop = boxes[0].getBoundingClientRect().top;
    const firstBottom = Math.max(
      ...boxes.filter((box) => Math.abs(box.getBoundingClientRect().top - firstTop) < 2).map((box) => box.getBoundingClientRect().bottom),
    );
    const lastBottom = Math.max(...boxes.map((box) => box.getBoundingClientRect().bottom));
    return Math.max(0, lastBottom - firstBottom);
  }

  function setFeltHeight(felt, height) {
    felt.style.maxHeight = felt.style.height = Math.max(FELT_MIN, Math.floor(height)) + 'px';
  }

  const fitScale = () => MKH.locmap.fit(root(), { scale: zoomSetting(), grow: FIT_GROW, least: FIT_LEAST });

  /* 떠 있는 칸을 비켜 놓을 수 있는 화면(넓은 화면 · 「맞춤」 · 칸을 고르는 중이 아닐 때)이면 packBoard, 아니면 칸 폭 · 높이에 맞춘다. */
  function fitBeside() {
    const felt = root().querySelector('.felt');
    const map = felt.querySelector('.mapbox');
    const floats = root().querySelector('.rboard .zoombar');
    felt.classList.remove('packed');
    felt.closest('.rboard').classList.remove('slim');
    map.style.margin = '';
    const plain = fitScale();
    const wide = getComputedStyle(felt).maxHeight !== 'none' && floats;
    if (zoomSetting() || !wide || map.matches('.picking') || !map.querySelector('.place')) {
      return plain;
    }
    return packBoard(felt, plain) || plain;
  }

  function fitBoard() {
    const applied = fitBeside();
    const label = root().querySelector('.zoombar b');
    if (label) {
      label.textContent = (zoomSetting() ? '' : '맞춤 ') + Math.round(applied * 100) + '%';
    }
    return applied;
  }

  function stepZoom(by) {
    const now = zoomSetting() || Number(root().querySelector('.mapbox').style.zoom) || 1;
    const index = ZOOM_STEPS.findIndex((step) => step >= now - 0.001);
    const next = ZOOM_STEPS[Math.max(0, Math.min(ZOOM_STEPS.length - 1, (index < 0 ? ZOOM_STEPS.length - 1 : index) + by))];
    localStorage.setItem(ZOOM_KEY, String(next));
    show();
  }

  function zoomFit() {
    localStorage.removeItem(ZOOM_KEY);
    ui.pan = null;
    show();
  }

  /* 17:10 망령 「보드 위에서 휠로 줌인, 보드 잡고 드래그로 시점 이동」: 판 위의 휠 = 확대 · 축소(Ctrl 없이 — 마우스 자리가 그대로 남게 넘김 자리를 맞춘다),
     판의 빈 곳을 잡고 끌면 판을 넘긴다(startPan). 휠은 한 칸씩만(ZOOM_WAIT 안의 휠은 버린다 — 칸마다 탁자를 다시 그린다). */
  const ZOOM_WAIT = 90;
  let lastZoom = 0;

  function onWheel(event) {
    const felt = event.target.closest && event.target.closest('.felt');
    if (!felt || event.target.closest('.rtest, .bcorner, .zoombar')) {
      return;
    }
    event.preventDefault();
    if (event.timeStamp - lastZoom < ZOOM_WAIT) {
      return;
    }
    lastZoom = event.timeStamp;
    const box = felt.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    const at = [(felt.scrollLeft + x) / felt.scrollWidth, (felt.scrollTop + y) / felt.scrollHeight];
    stepZoom(event.deltaY < 0 ? 1 : -1);
    const next = root().querySelector('.felt');
    next.scrollTo(at[0] * next.scrollWidth - x, at[1] * next.scrollHeight - y);
  }

  /* 판 넘기기: 빈 곳(카드 · 단추 · 끄는 것 밖)을 마우스로 잡고 끈다. 4px 넘게 움직였으면 놓을 때의 눌림은 버린다. */
  const PAN_SLOP = 4;
  const PAN_SKIP = 'button, input, select, textarea, a, [data-do], [data-drag], .rtest, .bcorner, .zoombar';

  /* 12-21 15:43 망령 「보드에서 드래그 제대로 안되는 것 같고」: 장소가 판을 다 덮어 「빈 곳」이 거의 없었고, 장소를 잡고 끌면 장소가 옮겨졌다 —
     장소를 잡고 끌어도 판이 넘어간다(장소 옮기기는 판 왼쪽 아래 「장소 옮기기」를 켜거나 Shift + 끌기). 장소 안의 적 · 조사자 · 붙은 카드 · 단추는 전처럼 제 일. */
  function panBlocked(event) {
    const blocker = event.target.closest(PAN_SKIP);
    const place = blocker && blocker.matches('.place[data-drag="place"]') && !(ui.movePlaces || event.shiftKey);
    return Boolean(blocker) && !place;
  }

  /* 12-21 16:35 망령 「잡고 드래그는 여전히 안되는 것 같고」: 판 넘기기가 판 칸의 스크롤이라, 맵이 칸 안에 다 들어와 있으면(대부분 — 맞춤) 끌어도 아무 일이 없었다 —
     끈 만큼 맵 자체를 옮긴다(ui.pan — 이 화면에서만, 「맞춤」을 누르면 제자리). 맵이 칸 밖으로 다 나가지는 않게 PAN_KEEP 만큼은 남긴다. */
  const PAN_KEEP = 120;

  function applyPan(felt) {
    const map = felt && felt.querySelector('.mapbox');
    if (!map) {
      return;
    }
    const shift = ui.pan || { x: 0, y: 0 };
    const limitX = Math.max(0, felt.clientWidth - PAN_KEEP);
    const limitY = Math.max(0, felt.clientHeight - PAN_KEEP);
    shift.x = Math.max(-limitX, Math.min(limitX, shift.x));
    shift.y = Math.max(-limitY, Math.min(limitY, shift.y));
    map.style.translate = shift.x || shift.y ? shift.x + 'px ' + shift.y + 'px' : '';
    felt.classList.toggle('panned', Boolean(shift.x || shift.y));
  }

  function startPan(event) {
    const felt = event.button === 0 && event.pointerType === 'mouse' && event.target.closest && event.target.closest('.felt');
    if (!felt || panBlocked(event)) {
      return;
    }
    const shift = ui.pan || { x: 0, y: 0 };
    const from = { x: event.clientX, y: event.clientY, shiftX: shift.x, shiftY: shift.y, moved: false };
    const move = (moving) => {
      const dx = moving.clientX - from.x;
      const dy = moving.clientY - from.y;
      if (!from.moved && Math.hypot(dx, dy) < PAN_SLOP) {
        return;
      }
      from.moved = true;
      felt.classList.add('panning');
      ui.pan = { x: from.shiftX + dx, y: from.shiftY + dy };
      applyPan(felt);
    };
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      felt.classList.remove('panning');
      if (from.moved) {
        const swallow = (click) => click.stopPropagation();
        window.addEventListener('click', swallow, true);
        setTimeout(() => window.removeEventListener('click', swallow, true), 300);
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
  }

  /* ── 창을 여는 동작들 ── */
  /* 12-09 09:06 망령 「주요 사건, 목적은 크게 보기가 크게 보기 답지가 않은데. 이미지 더 키우고 옆에 텍스트도 적어줘야 … 현재 파멸/단서 갯수 같은 것도 보여주고」:
     주요사건 · 주요목적의 창 — 왼쪽에 큰 가로 그림(앞면만 — 뒷면은 「뒷면 보기」), 오른쪽에 지금 파멸 / 단서 수치와 − + , 단추, 카드 글. */
  /* 12-16 22:36 망령 「추가 몬해?」: 카드 글에 「조우 덱 · 버린 더미에서 X 를 찾아 …」가 있으면(구문 「찾기: …」) 그 카드 창에 걸러진 찾기 단추.
     어디에 놓을지(출현 장소 · 교전 · 뽑기) · 몇 장인지는 글대로 사람이 — 찾기 창의 「꺼내 공개」 · 「따로 두기」로. */
  /* codes = 앞면 글을 볼 카드들, backs = 뒷면 글을 볼 카드들(넘긴 주요사건 · 목적 — 아직 안 넘긴 카드의 뒷면은 스포일러라 안 본다). */
  function findButtons(codes, backs = []) {
    const finds = [
      ...new Set(
        codes
          .filter(Boolean)
          .flatMap((code) => MKH.auto.finds(code))
          .concat(backs.filter(Boolean).flatMap((code) => MKH.auto.finds(code, true))),
      ),
    ];
    return finds.map((find) => ['encFindFor', '조우 덱 · 버린 더미에서 찾기 — ' + view().encounterFindLabel(table(), find), { id: find }]);
  }

