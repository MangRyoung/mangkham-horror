/* ⚠ 만들어지는 파일 — room/table/ 의 조각을 고치고 `node tools/parts.js` 로 다시 만든다. 이 파일을 직접 고치면 다음에 만들 때 사라진다. */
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

  /* ── 조각 021_pack.js — 맵 칸에 판 놓기: 떠 있는 칸(현황판 · 확대 단추 · 더미 · 판정 칸)을 비켜 가장 크게 ── */
  /* 12-23 망령 「화면 개선 … 다 해봐」(가운데 판은 비는데 장소 카드가 작다): 전에는 현황판 폭만큼을 통째로 비우고 남은 폭에 맞췄다 —
     이제 장소마다 그린 자리를 재어, 떠 있는 칸과 하나도 안 겹치는 자리 가운데 가장 큰 배율 · 가장 가운데에 놓는다.
     12-15 15:50 「맵이 하나여도 기본적으로 저 9개 사이즈 정돈 유지」는 그대로: 3 × 3 판의 크기에서 PACK_MORE 배까지만(제 크기보다 작으면 제 크기까지) 키운다. */
  const PACK_MORE = 1.3;
  const PACK_LESS = 0.85;
  const PACK_ZOOM_STEP = 0.02;
  const PACK_STEP = 12;
  const PACK_EDGE = 10;
  const PACK_GAP = 6;
  const PACK_TIGHT = 0.7;
  const PACK_WORTH = 1.15;
  const FLOATING = '.bcorner, .zoombar, .boardpiles, .rtest';

  /* 요소의 자리를 맵 칸 안쪽 왼쪽 위에서 잰다. */
  function boxIn(element, origin) {
    const rect = element.getBoundingClientRect();
    return [rect.left - origin.left, rect.top - origin.top, rect.right - origin.left, rect.bottom - origin.top];
  }

  const joined = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
  const touches = (a, b, gap) => a[0] < b[2] + gap && b[0] < a[2] + gap && a[1] < b[3] + gap && b[1] < a[3] + gap;

  /* 맵 칸 위에 떠 있는 칸들. */
  function floatingBoxes(felt) {
    const inner = felt.getBoundingClientRect();
    const origin = { left: inner.left + felt.clientLeft, top: inner.top + felt.clientTop };
    return Array.from(felt.closest('.rboard').querySelectorAll(FLOATING))
      .filter((part) => part.getClientRects().length && getComputedStyle(part).position === 'absolute')
      .flatMap((part) => (part.classList.contains('many') ? Array.from(part.querySelectorAll('.tcard.pile, .boardscene')) : [part]))
      .map((part) => boxIn(part, origin));
  }

  /* 확대 단추 · 더미를 양옆으로 비켜 세운다(slim). 세로로 선 더미가 맵 칸보다 길면 여러 줄로(many — css). */
  function setSlim(frame, on) {
    const piles = frame.querySelector('.boardpiles');
    frame.classList.toggle('slim', on);
    if (piles) {
      const height = frame.querySelector('.felt').clientHeight;
      piles.classList.remove('many');
      piles.style.setProperty('--felt', height + 'px');
      piles.classList.toggle('many', on && !frame.classList.contains('testing') && piles.offsetHeight > height - 24);
    }
  }

  /* 장소마다 카드 · 말 · 적 · 딱지를 다 감싼 자리(판의 제 크기에서). */
  function placeBoxes(map) {
    const origin = map.getBoundingClientRect();
    return Array.from(map.querySelectorAll('.place')).map((spot) =>
      Array.from(spot.querySelectorAll('*'))
        .filter((part) => part.getClientRects().length)
        .reduce((box, part) => joined(box, boxIn(part, origin)), boxIn(spot, origin)),
    );
  }

  /* 그 배율의 판을 (x, y)에 놓으면 떠 있는 칸에 안 걸리나. */
  function clearAt(zoom, places, floats) {
    const cards = places.map((box) => box.map((edge) => edge * zoom));
    return (x, y) => !cards.some((box) => floats.some((part) => touches([box[0] + x, box[1] + y, box[2] + x, box[3] + y], part, PACK_GAP)));
  }

  /* 말이 움직이고 적이 나올 때마다 판이 커졌다 작아졌다 하지 않게: 판의 모양 · 칸 크기 · 떠 있는 칸의 꼴이 그대로고 전에 놓은 자리에 아직 안 걸리면 거기 그대로 둔다. */
  let lastPack = null;

  function packKey(felt, map) {
    const frame = felt.closest('.rboard');
    const folded = frame.querySelectorAll('.folded').length;
    return [map.style.width, map.style.height, felt.clientWidth, felt.clientHeight, frame.classList.contains('testing'), folded].join('/');
  }

  function stays(key, places, whole, floats, room) {
    if (!lastPack || lastPack.key !== key) {
      return false;
    }
    const { zoom, x, y } = lastPack;
    const inside = x + whole[0] * zoom >= 0 && y + whole[1] * zoom >= 0 && x + whole[2] * zoom <= room.width && y + whole[3] * zoom <= room.height;
    return inside && clearAt(zoom, places, floats)(x, y);
  }

  function putBoard(felt, map, { zoom, x, y }) {
    felt.classList.add('packed');
    map.style.zoom = zoom;
    map.style.margin = `${y / zoom}px 0 0 ${x / zoom}px`;
    return zoom;
  }

  /* 그 배율에서 아무것도 안 겹치는 자리 가운데 맵 칸 한가운데에 가장 가까운 곳(없으면 null). */
  function freeSpot(zoom, places, whole, floats, room) {
    const size = whole.map((edge) => edge * zoom);
    const [left, top] = [PACK_EDGE - size[0], PACK_EDGE - size[1]];
    const [right, bottom] = [room.width - PACK_EDGE - size[2], room.height - PACK_EDGE - size[3]];
    const center = { x: (left + right) / 2, y: (top + bottom) / 2 };
    const clear = clearAt(zoom, places, floats);
    let best = null;
    for (let y = top; y <= bottom; y += PACK_STEP) {
      for (let x = left; x <= right; x += PACK_STEP) {
        const away = Math.hypot(x - center.x, y - center.y);
        if ((!best || away < best.away) && clear(x, y)) {
          best = { x, y, away };
        }
      }
    }
    return best;
  }

  /* 가장 큰 배율부터 내려오며 처음으로 놓이는 곳. */
  function largestSpot(most, least, places, whole, floats, room) {
    for (let zoom = most; zoom >= least; zoom -= PACK_ZOOM_STEP) {
      const spot = freeSpot(zoom, places, whole, floats, room);
      if (spot) {
        return { zoom, x: spot.x, y: spot.y };
      }
    }
    return null;
  }

  /* 12-23 노트북 폭에서 판정 중이면 현황판과 판정 칸 사이에 판이 안 들어가 첫 장소가 통째로 덮였다 —
     그때와, 판이 눈에 띄게(PACK_WORTH 배) 커질 때만 현황판을 한 사람 한 줄로 납작하게(snug) 하고 다시 잰다. */
  function snugSpot(frame, felt, most, plain, places, whole, room, best) {
    const before = frame.className;
    frame.classList.add('snug');
    setSlim(frame, true);
    const least = best ? best.zoom * PACK_WORTH : plain * PACK_TIGHT;
    const spot = largestSpot(most, least, places, whole, floatingBoxes(felt), room);
    if (!spot && best) {
      frame.className = before;
    }
    setSlim(frame, Boolean(spot || (best && best.slim)));
    return spot ? { ...spot, slim: true, snug: true } : best;
  }

  /* 놓을 수 있으면 놓고 그 배율을, 아니면 0. plain = 칸 폭 · 높이에만 맞춘 배율.
     맵 칸이 낮아(보드 칸을 편 화면) 아래쪽의 확대 단추 · 더미가 판을 가리면 그 둘을 양옆으로 비켜 세우고(slim) 다시 재어 더 큰 쪽을 쓴다. */
  function packBoard(felt, plain) {
    const map = felt.querySelector('.mapbox');
    const frame = felt.closest('.rboard');
    const room = { width: felt.clientWidth, height: felt.clientHeight };
    const { columns, rows } = FIT_LEAST;
    const least = Math.min(room.width / (columns * MKH.locmap.CELL.width), room.height / (rows * MKH.locmap.CELL.height));
    const most = Math.min(FIT_GROW, Math.max(1, least * PACK_MORE));
    map.style.zoom = 1;
    const places = placeBoxes(map);
    const whole = places.reduce(joined);
    const key = packKey(felt, map);
    setSlim(frame, Boolean(lastPack && lastPack.slim));
    frame.classList.toggle('snug', Boolean(lastPack && lastPack.snug));
    if (stays(key, places, whole, floatingBoxes(felt), room)) {
      return putBoard(felt, map, lastPack);
    }
    frame.classList.remove('snug');
    setSlim(frame, false);
    let best = largestSpot(most, plain * PACK_LESS, places, whole, floatingBoxes(felt), room);
    if (!best || best.zoom < Math.min(1, most) - PACK_ZOOM_STEP) {
      setSlim(frame, true);
      const slim = largestSpot(most, best ? best.zoom + PACK_ZOOM_STEP : plain * PACK_LESS, places, whole, floatingBoxes(felt), room);
      setSlim(frame, Boolean(slim));
      best = slim ? { ...slim, slim: true } : best;
    }
    if (frame.classList.contains('testing')) {
      best = snugSpot(frame, felt, most, plain, places, whole, room, best);
    }
    lastPack = best && { key, ...best };
    if (best) {
      return putBoard(felt, map, best);
    }
    map.style.zoom = plain;
    return 0;
  }

  /* ── 조각 025_manual.js — 손으로 더 하는 일의 창: 은폐 카드 · 열쇠 · 토큰 놓기 · 장소 자리 · 덱 사이에 섞기 ── */
  /* 12-22 21:29 망령 「효과 일부를 직접 처리 자체는 조작으로 다 할 수 있는건지 검토해」: 알림이 시키는데 길이 없던 일. 규칙은 room/state/0798_manual_hands.js. */

  /* 판의 무엇이든 고르는 그림 타일(조사자 · 장소 · 적 + 글만 있는 후보). id 는 state 의 「seat:… · place:… · enemy:…」. */
  function thingTargets(extras = []) {
    const kinds = { seat: 'who', place: 'place', enemy: 'enemy' };
    const refs = rules().thingRefs(table());
    const tiles = refs.map((ref) => ref.split(':')).filter(([kind]) => kinds[kind]);
    const threads = refs.filter((ref) => ref.startsWith('thread:')).map((ref) => [ref, rules().threadWord(ref.slice(7)) + ' 위']);
    return tiles
      .map(([kind, id]) => ({ id: kind + ':' + id, [kinds[kind]]: id }))
      .concat(threads.concat(extras).map(([id, plain]) => ({ id, plain })));
  }

  /* ── 장소 창 「손으로 더…」 ── 자주 안 쓰는 것은 이 한 단추에(장소 창의 줄 수를 늘리지 않는다). */
  function placeMoreItems(place) {
    const current = table();
    /* 그림자 속 장소에서는 판 위의 은폐 카드를 눌러 하나씩 다룬다(026_umbra.js openMini). */
    const minis = current.shade ? 0 : rules().minisAt(current, place.uid).length;
    const hiding = (current.minis || []).length || current.enemies.some((enemy) => enemy.shadow);
    return [
      current.places.length > 1 ? ['swap', '다른 장소와 자리 맞바꾸기 (조사자 · 적 · 토큰은 제 장소를 따라가요)'] : null,
      current.places.length > 1 ? ['mix', '장소들의 자리 무작위로 섞기…'] : null,
      ['key', '열쇠 옮기기 · 새로 놓기…'],
      ['token', '혼돈 토큰을 이 장소에 봉인 · 풀기…'],
      minis ? ['miniPeek', '은폐 카드 1장 몰래 보기'] : null,
      minis ? ['miniMove', '은폐 카드 1장을 다른 장소로…'] : null,
      minis ? ['miniSwap', '은폐 카드를 다른 장소의 것과 1장씩 바꾸기…'] : null,
      minis ? ['miniMix', '은폐 카드를 다른 장소의 것과 섞기…'] : null,
      (current.minis || []).length > 1 ? ['miniMixAll', '판의 은폐 카드를 모두 섞어 다시 놓기'] : null,
      hiding ? ['miniAdd', '미끼 1장 놓기'] : null,
      minis ? ['miniDrop', '미끼 1장 치우기'] : null,
    ].filter(Boolean);
  }

  function openPlaceMore() {
    const place = focusPlace(table());
    choose(
      '「' + MKH.data.placeName(place) + '」 — 손으로 더',
      'placeMoreDo',
      placeMoreItems(place),
      '카드 효과대로 손으로 할 때 써요. 한 일은 기록에 남고 되돌리기로 무를 수 있어요.',
    );
  }

  /* 「다른 장소」를 판 위에서 고른다. done(next, 지금 장소, 고른 장소). */
  function pickOther(hint, done, fits = () => true) {
    const uid = ui.focus.uid;
    const others = table().places.filter((place) => place.uid !== uid && fits(place));
    if (!others.length) {
      MKH.app.status('고를 다른 장소가 없어요.');
      return;
    }
    pickPlace(
      hint,
      (next, other) => done(next, uid, other),
      others.map((place) => place.uid),
    );
  }

  const hasMini = (place) => rules().minisAt(table(), place.uid).length > 0;

  const PLACE_MORE = {
    swap: () => pickOther('자리를 맞바꿀 장소를 판에서 눌러 주세요.', (next, from, to) => rules().swapPlacesByHand(next, from, to)),
    mix: () =>
      choose(
        '어느 장소들의 자리를 섞을까요?',
        'placeMix',
        rules()
          .placeMixKinds(table())
          .map(([kind, label, count]) => [kind, label + ' (' + count + '곳)']),
        '장소 카드의 자리만 섞여요 — 조사자 · 적 · 토큰은 제 장소를 따라가요.',
      ),
    key: () => openKeys(),
    token: () => openSeals('place:' + ui.focus.uid),
    miniPeek: () => change((next) => rules().peekMini(next, actor(next), ui.focus.uid)),
    miniMove: () => openMiniMove(),
    miniSwap: () => pickOther('은폐 카드를 1장씩 바꿀 장소를 눌러 주세요.', (next, from, to) => rules().swapMinis(next, from, to), hasMini),
    miniMix: () => pickOther('은폐 카드를 함께 섞을 장소를 눌러 주세요.', (next, from, to) => rules().mixMinis(next, [from, to]), hasMini),
    miniMixAll: () =>
      change((next) =>
        rules().mixMinis(
          next,
          next.places.map((place) => place.uid),
        ),
      ),
    miniAdd: () => change((next) => rules().addDecoy(next, ui.focus.uid)),
    miniDrop: () => change((next) => rules().dropDecoy(next, ui.focus.uid)),
  };

  /* 본 것이 있으면 어느 것을 옮길지 먼저 묻는다. */
  function openMiniMove() {
    const kinds = rules().miniKinds(table(), ui.focus.uid);
    if (kinds.length === 1) {
      pickMiniPlace(kinds[0]);
      return;
    }
    choose(
      '어느 은폐 카드를 옮길까요?',
      'miniMoveKind',
      kinds.map((seen) => [seen || '안 봄', rules().MINI_WORDS[seen]]),
    );
  }

  function pickMiniPlace(seen) {
    pickOther('은폐 카드를 옮길 장소를 눌러 주세요.', (next, from, to) => rules().moveMini(next, from, seen, to));
  }

  /* ── 열쇠: 있는 열쇠를 골라 어디로든, 새 열쇠 놓기, 따로 두기(쓰기) ── */
  const KEY_COLORS = ['빨강', '파랑', '초록', '노랑', '보라', '하양', '검정', '숨김'];
  const KEY_SIGNS = ['skull', 'cultist', 'tablet', 'elder_thing'];

  function openKeys() {
    const rows = rules().keyRows(table());
    ui.keyRows = rows;
    choose(
      '열쇠',
      'keyPick',
      rows.map((row, index) => [String(index), '열쇠(' + row.key + ') — ' + row.where]).concat([['new', '새 열쇠 놓기…']]),
      rows.length ? '옮길 열쇠를 골라 주세요. 쓴 열쇠는 「따로 두기」, 둘을 바꿀 때는 하나씩 옮겨요.' : '판에 열쇠가 없어요.',
    );
  }

  function openKeyTo(from, key) {
    ui.keyMove = { from, key };
    openTargets('keyTo', '', thingTargets([[rules().KEYS_ASIDE, '따로 두기 (쓰기)']].concat(from ? [['gone', '게임에서 빼기']] : [])), {
      title: '열쇠(' + key + ')를 어디로?',
      hint: '조사자 · 장소 · 적을 누르면 그리로 옮겨요.',
    });
  }

  function pickKey(id) {
    if (id === 'new') {
      choose(
        '어떤 열쇠를 놓을까요?',
        'keyNew',
        KEY_COLORS.concat(KEY_SIGNS).map((key) => [key, MKH.text.ICONS[key] || key]),
      );
      return;
    }
    const row = ui.keyRows[Number(id)];
    openKeyTo({ ref: row.ref, index: row.index }, row.key);
  }

  function moveKeyTo(id) {
    dialogs().close();
    change((next) => rules().moveKey(next, ui.keyMove.from, ui.keyMove.key, id === 'gone' ? '' : id));
  }

  /* ── 봉인 창(dialogs.js sealsHtml) ── ref = 봉인할 자리(state 0794_seals). 누를 때마다 다시 그려 여러 개를 이어서 고른다. */
  function openSeals(ref) {
    ui.focus = { reopen: () => openSeals(ref) };
    openDialog('seals', { table: structuredClone(table()), ref });
  }

  /* 혼돈 주머니 창의 「…에 봉인」: 자리를 고르면 봉인 창. 판정 중이면 올린 카드도. */
  function openLayToken() {
    const committed = table().test ? rules().committedCards(table()) : [];
    openTargets('sealOpen', '', committed.map(([seat, code]) => ({ id: 'commit:' + seat.id + '|' + code, card: code })).concat(thingTargets()), {
      title: '어디에 봉인할까요?',
      hint: '토큰을 봉인할 조사자 · 장소 · 적 · 올린 카드를 눌러 주세요. 다른 카드는 그 카드 창의 「봉인…」에서 해요.',
    });
  }

  /* 판정에 카드를 올렸을 때: 봉인하는 카드(끈기)면 봉인 창을 바로 연다. */
  function commitThenSeal(seatId, code, work) {
    const count = () =>
      table().test
        ? rules()
            .committedCards(table())
            .filter(([seat, one]) => seat.id === seatId && one === code).length
        : 0;
    const before = count();
    work();
    if (MKH.auto.commitSeal(code) && count() > before) {
      openSeals('commit:' + seatId + '|' + code);
    }
  }

  /* ── 덱 맨 위 · 맨 밑 n장 사이에 섞기(옮기기의 갈 곳 하나 — 덱을 고르고 장수를 고른다) ── */
  const MIX_COUNTS = [1, 2, 3, 4, 5, 6, 8, 10, 15, 20];

  function openMixDeck() {
    choose(
      '어느 덱의 어디에 섞을까요?',
      'mixDeck',
      rules()
        .deckKeys(table())
        .flatMap((key) => {
          const word = rules().deckKeyWord(table(), key);
          return [
            ['top|' + key, word + ' — 맨 위 몇 장 사이'],
            ['bottom|' + key, word + ' — 맨 밑 몇 장 사이'],
          ];
        }),
    );
  }

  function openMixCount(id) {
    const [end, key] = id.split('|');
    ui.mixDeck = { end, key };
    choose(
      '맨 ' + (end === 'top' ? '위' : '밑') + ' 몇 장 사이에 섞을까요?',
      'mixCount',
      MIX_COUNTS.map((count) => [String(count), count + '장']),
    );
  }

  function mixCardIn(count) {
    dialogs().close();
    change((next) => rules().moveCard(next, ui.move, 'mixIn', Object.assign({ count }, ui.mixDeck)));
  }

  /* 따로 덱 · 밑 카드가 있으면 덱 메뉴에 그 덱을 보는 줄. */
  function sideDeckItems(seat) {
    return Object.entries(seat.sideDecks || {})
      .filter(([, codes]) => codes.length)
      .map(([name, codes]) => ['side:' + name, name + ' 보기 · 옮기기 (' + codes.length + '장)']);
  }

  function openSideDeck(seat, name) {
    ui.sideDeck = { seat: seat.id, name };
    openPile(seat.name + ' — ' + name, seat.sideDecks[name], [['sideDeckMove', '옮기기…']]);
  }
  /* ── 조각 026_umbra.js — 「그림자 속 장소」의 창: 판 위 빈 칸의 은폐 카드 · 그림자 속 세 장소(규칙은 room/state/0770_umbra.js) ── */
  /* 12-23 03:34 망령 「시나리오 특수 기믹 있는거 그 외 있으면 정비 해두고」: 드러내기는 저절로 이어지고, 보기 · 옮기기 · 바꾸기 · 치우기는 카드 글이 시킬 때 손으로. */

  function miniItems(mini) {
    const others = (table().minis || []).filter((one) => one.cell && one !== mini).length;
    return [
      mini.open ? null : ['expose', '드러내기 — 장막값 판정에 성공했을 때'],
      mini.open || mini.seen ? null : ['peek', '드러내지 않고 보기'],
      ['move', '다른 빈 칸으로 옮기기…'],
      others ? ['swap', '다른 은폐 카드와 자리 바꾸기…'] : null,
      ['drop', '치우기'],
    ].filter(Boolean);
  }

  function openMini(id) {
    const mini = rules().miniById(table(), id);
    ui.miniId = id;
    choose(
      mini.open || mini.seen ? '은폐 카드 — ' + rules().miniName(table(), mini) : '은폐 카드',
      'miniDo',
      miniItems(mini),
      '이웃한 장소 모두에 있는 것으로 쳐요. 조사 · 전투 · 회피를 그 장소의 장막값으로 판정해 성공하면 드러내요.',
    );
  }

  const MINI_DOES = {
    expose: (id) => thenDecide(() => change((next) => rules().exposeById(next, actor(next), id))),
    peek: (id) => change((next) => rules().peekCell(next, actor(next), id)),
    move: (id) =>
      pickSlot(
        '은폐 카드를 옮길 빈 칸을 눌러 주세요.',
        (next, row, col) => rules().moveMiniTo(next, id, [row, col]),
        rules().umbraCells(table(), table().places),
      ),
    swap: (id) => pickMini('자리를 바꿀 은폐 카드를 눌러 주세요.', cellMiniIds(id), (next, other) => rules().swapCells(next, id, other)),
    drop: (id) => change((next) => rules().dropMini(next, id)),
  };

  function cellMiniIds(except) {
    return table()
      .minis.filter((mini) => mini.cell && mini.id !== except)
      .map((mini) => mini.id);
  }

  /* 장소 창 「은폐 카드 드러내기」: 그림자 속 장소에서는 둘레의 어느 카드인지 판에서 고른다. */
  function exposeHere() {
    const uid = ui.focus.uid;
    if (!table().shade) {
      change((next) => rules().exposeMini(next, uid, actor(next)));
      return;
    }
    const ids = rules()
      .minisAt(table(), uid)
      .filter((mini) => !mini.open)
      .map((mini) => mini.id);
    pickMini('드러낼 은폐 카드를 판에서 눌러 주세요 — 빛나는 카드가 이 장소의 둘레예요.', ids, (next, id) =>
      rules().exposeById(next, actor(next), id),
    );
  }

  /* 그림자 속 장소 하나: 앞면 보기 · 자리 바꾸기(석상의 광야 · 외계의 경계지). */
  function openShade(index) {
    const words = rules().UMBRA_SPOTS;
    const filled = table().shade.spots[index];
    ui.shadeSpot = index;
    choose(
      '그림자 속 장소 — ' + words[index],
      'shadeDo',
      [filled ? ['peek', '앞면 보기 (채팅에 이름이 남아요)'] : null]
        .concat(words.map((word, at) => (at === index ? null : ['swap' + at, word + ' 장소와 자리 바꾸기'])))
        .filter(Boolean),
      '덮인 채 놓인 장소예요. 둘레에서 「' + words[index] + '」 은폐 카드를 드러내면 그 칸에 놓이고, 더미 맨 위 1장이 이 자리를 채워요.',
    );
  }

  function shadeDo(what) {
    const spot = ui.shadeSpot;
    if (what !== 'peek') {
      dialogs().close();
      change((next) => rules().swapSpots(next, spot, Number(what.slice(4))));
      return;
    }
    const code = table().shade.spots[spot];
    change((next) => rules().peekSpot(next, actor(next), spot));
    openDialog('zoom', { code });
  }

  /* ── 조각 02_board.js — 파멸 · 장소 창 · 적 창 · 손 카드 내기 · 붙이기 · 시장 ── */
  /* 파멸을 올리고 내린다 — 올려서 한도에 닿으면 알린다(넘기는 것은 신화 단계의 파멸 확인 — state.js tellDoomFull, 12-19 19:26 망령). */
  function doomChange(next, holder, by, deckName = 'agenda') {
    holder.doom = step(holder.doom || 0, by);
    if (Number(by) > 0) {
      rules().tellDoomFull(next, deckName);
    }
  }

  /* 카드 위 자원 칸의 이름: 카드 규칙 「자원 이름 올가미」가 있으면 그 이름(없으면 「자원」). */
  function resourceWord(code) {
    const [named] = MKH.auto.cardRulesLike(code, /^자원 이름 (.+)$/);
    return named ? named[1] : '자원';
  }

  /* 창의 「다음 장으로」 — 마지막 장이면 「마지막 장 뒤집기」, 뒤집은 뒤엔 「시나리오 끝내기」(12-17 00:19 망령 「다음 장 눌러도 아무 반응 없는 데」). */
  function nextStep(deck, deckName, agenda) {
    if (deck.fork) {
      return ['forkOpen', '다음 장 고르기', { id: deckName, primary: true }];
    }
    const last = deck.at >= deck.codes.length - 1;
    if (last && deck.done) {
      return ['finishOpen', '시나리오 끝내기', { primary: true }];
    }
    return ['advance', last ? '마지막 장 뒤집기' : '다음 장으로', { id: deckName, primary: agenda }];
  }

  function openThread(deckName) {
    const current = table();
    const deck = current[deckName];
    const code = deck.codes[deck.at - (deck.fork ? 1 : 0)];
    const agenda = rules().isAgendaDeck(deckName);
    const held = rules()
      .seatList(current)
      .reduce((sum, seat) => sum + seat.clues, 0);
    const of = (value, limit) => value + (limit ? ' / ' + limit : '');
    ui.focus = { reopen: () => openThread(deckName) };
    openDialog('sheet', {
      title: (agenda ? '주요사건 ' : '주요목적 ') + (deck.at + (deck.fork ? 0 : 1)) + ' / ' + rules().threadLength(deck) + ' — ' + cardOf(code).name,
      code,
      sideways: true,
      stats: agenda
        ? [['파멸', of(rules().totalDoom(current, deckName), rules().doomLimit(current, '', deckName))]]
        : [
            ['낸 단서', of(deck.clues || 0, rules().actNeed(current))],
            ['조사자들이 가진 단서', held],
          ],
      body: agenda
        ? view().counter('agendaDoom', rules().totalDoom(current, deckName), '파멸', rules().doomLimit(current, '', deckName), deckName, 'doom') +
          view().counter('agendaLimitBy', deck.limitBy || 0, '한도 보정 (손으로 — 넘기면 0)', 0, deckName)
        : view().counter('actClues', deck.clues || 0, '낸 단서', rules().actNeed(current), '', 'clue'),
      note: '카드 글이 한국어 자료에 없으면 그림에서 읽어 주세요(그림을 누르면 더 크게). 팀 번역을 적어 두면 여기에 떠요.',
      primary: (agenda ? [] : [['payOpen', '단서 지불', { primary: true }]]).concat(threadButtons(deckName, code), [
        nextStep(deck, deckName, agenda),
      ]),
      secondary: findButtons([code], [deck.codes[deck.at - 1]])
        .concat([['zoomBack', '뒷면 보기 — 스포일러 주의', { id: code }]])
        .concat(manualActOffer(code))
        .concat([['threadJumpOpen', '다른 장으로 바로 가기', { id: deckName }]])
        .concat([['threadAddOpen', '바꿔 쓸 장 넣기 · 바꾸기… (따로 둔 카드 · 보유 카드에서)', { id: deckName }]])
        .concat(
          MKH.auto.flipChoices(code).length && !(current.flipChosen || []).includes(code)
            ? [['flipOpen', '뒷면에서 고르기 — 스포일러 주의', { id: code }]]
            : [],
        ),
    });
  }

  /* 12-22 22:12 망령 「2a 사본 중 하나로 진행되는 데」: 갈린 다음 장을 카드 그림으로 고른다. 어느 것인지는 넘긴 장의 뒷면 글에. */
  function openFork(deckName) {
    const deck = table()[deckName];
    if (!deck || !deck.fork) {
      return;
    }
    const before = deck.codes[deck.at - 1];
    openTargets(
      'forkPick',
      '',
      deck.fork.map((code) => ({ id: deckName + '|' + code, card: code, note: cardOf(code).subname || '' })),
      {
        title: '다음 장 고르기',
        hint: '「' + cardOf(before).name + '」 뒷면 글에 적힌 장을 눌러 주세요. 고르지 않은 장은 빠져요(「이전 장」으로 되돌리면 다시 골라요).',
      },
    );
  }

  function openPay() {
    openDialog('pay', { table: table(), pay: ui.pay });
  }

  /* 「후퇴」가 적힌 장소에 그 조사자가 서 있으면 후퇴 단추(행동 1 — 판에서 빠진다). */
  /* 12-17 11:30 적-장소(헴록 저택): 뒤집을 수 있는 장소면 「적-장소 면으로 뒤집기」, 이미 적이면 「장소 면으로 되돌리기」. 어느 장소를 뒤집을지(약탈 판정 · 가장 가까운 휴면 장소)는 사람이 고른다. */
  function enemyLocationOffer(place) {
    if (rules().bodyOf(table(), place)) {
      return [['placeLocationFlip', '장소 면으로 되돌리기 (적-장소 → 장소)']];
    }
    return rules().enemyFaceOf(place.code) || rules().isEnemyLocation(place.code) ? [['placeEnemyFlip', '적-장소 면으로 뒤집기']] : [];
  }

  function resignOffer(place) {
    const seat = actor(table());
    return seat && seat.at === place.uid && rules().canResignAt(table(), place.uid)
      ? [['placeResign', '후퇴 (이번 시나리오에서 빠지기)', { tone: 'kill' }]]
      : [];
  }

  /* 12-10 08:44 망령 「장소에 부착된 인물이나 자산 … 클릭 후 나오는 메뉴에서 보낼 수 있어야지」: 부착한 카드를 누르면 그 카드 창 — 누구의 플레이 · 위협 영역으로, 승점 더미 · 다른 장소 · 버리기. */
  function openAttached(id) {
    const [uid, index] = id.split(':');
    const place = rules().placeOf(table(), uid);
    const item = place && (place.attach || [])[Number(index)];
    if (!item) {
      return;
    }
    const code = item.code || item;
    const owner = table().seats[item.owner];
    ui.focus = { reopen: () => openAttached(id), uid, attached: Number(index) };
    openDialog('sheet', {
      title: cardOf(code).name,
      code,
      note:
        '「' +
        MKH.data.placeName(place) +
        '」에 부착한 카드' +
        (owner ? ' — ' + owner.name + '의 카드' : '') +
        '. 판에서 조사자 매트 · 승점 더미 · 다른 장소로 끌어 놓아도 돼요.',
      body: countersOf(item, 'laid:' + uid + '|' + index) + (cardOf(code).type_code === 'asset' ? laidHurts(cardOf(code), item) : ''),
      primary: (cardOf(code).type_code === 'enemy' ? [['attachedStand', '이 장소의 적으로 세우기', { primary: true }]] : [])
        .concat(attachedTests(code))
        .concat(attachedButtons(place, code))
        .concat(
          rules()
            .seatList(table())
            .map((seat) => ['attachedTake', seat.name + '의 플레이 영역으로', { id: seat.id, primary: true }]),
        ),
      secondary: rules()
        .seatList(table())
        .map((seat) => ['attachedThreat', seat.name + '의 위협 영역으로', { id: seat.id }])
        .concat([
          ['attachedMoveOpen', '다른 장소로'],
          ['attachedToCardOpen', '판의 적 · 자산에 붙이기…'],
          ['attachedExhaust', item.exhausted ? '준비하기' : '소진하기'],
          ['attachedMoveCard', '옮기기… (조우 덱 · 손 · 따로 두기 · 게임에서 빼기 …)'],
          ['attachedFacedown', item.facedown ? '앞면으로 돌리기' : '뒷면으로 놓기 (글이 없는 카드로 침)'],
          ['attachedVictory', '승점 더미로'],
          ['attachedDiscard', owner ? owner.name + '의 버린 더미로' : '조우 버린 더미로'],
        ])
        .concat(manualActOffer(code), item.veiled ? [['attachedFlip', '뒤집어 정체 보기']] : faceOffer(code, 'attachedFlip')),
    });
  }

  /* 판의 카드(장소에 붙은 카드 · 주요사건 옆 · 주요사건/목적에 붙은 카드) 위의 단서 · 자원 칸. */
  /* 12-22 22:24 망령 「붙인 카드에 자원을 놓을 방법이 없네」: 적 · 자산에 붙은 카드도 같은 칸 — 파멸과, 쓰임새(탄약 …)가 있는 카드는 그 토큰도. */
  function countersOf(item, ref) {
    const code = item.code || item;
    const uses = MKH.auto.usesLabel(code);
    return (
      view().counter('attachedRes', item.res || 0, resourceWord(code), 0, '', 'resource') +
      view().counter('attachedClue', item.clues || 0, '단서', 0, '', 'clue') +
      view().counter('attachedDoom', item.doom || 0, '파멸', 0, '', 'doom') +
      (uses || item.tokens ? view().counter('attachedToken', item.tokens || 0, uses || '토큰') : '') +
      view().sealRow(ref, item.sealed)
    );
  }

  /* 12-22 장소에 놓인 이야기 자산(시간을 넘나드는 계략의 과학자들 …): 체력 · 정신력이 있으면 받은 피해 · 공포 칸. */
  function laidHurts(card, item) {
    return (
      (card.health > 0 ? view().counter('attachedDamage', item.damage || 0, '피해', card.health) : '') +
      (card.sanity > 0 ? view().counter('attachedHorror', item.horror || 0, '공포', card.sanity) : '')
    );
  }

  /* 12-19 22:55 시험방 제보 「장소 및 조우 카드의 행동 격발 기능 다수 누락」 · 망령 「수동 처리는 다 할 수 있어야」:
     카드 글에 [행동] 능력이 있으면 읽은 단추가 없어도 「행동 1만 빼고 나머지는 카드대로」 단추를 둔다(판정은 판정 창, 단서 · 자원은 매트의 − +). */
  function manualActOffer(code) {
    const card = cardOf(code);
    const text = (card.text || '') + ' ' + (card.text_en || '');
    return /\[action\]/.test(text) ? [['manualAct', '카드의 [행동] 능력 쓰기 — 행동 1만 빼기 (나머지는 카드대로 손으로)', { id: code }]] : [];
  }

  /* 12-19 망령 「자동화가 남은 덩어리들 처리해」(장소에 놓인 이야기 자산 — 콘스탄스 듀메인 · 기관사 · 무고한 연회객 …): 카드의 협상 판정(구문 「장소 판정: …」)을 연다.
     성공한 뒤의 일(단서 가져오기 · 조종하기)은 카드 글대로 — 조종은 「…의 플레이 영역으로」. */
  function attachedTests(code) {
    return MKH.auto
      .placeTests(code)
      .map((test, index) => [
        'attachedTest',
        '협상 — ' + test.label + ' 판정 (' + test.difficulty + ') · 행동 1',
        { id: String(index), primary: true },
      ]);
  }

  /* 12-19 망령 「교섭 카드부터 … 다 제작해」: 카드 글의 협상 · [행동] 판정 능력(구문 「단추 …」 — tools/build_auto.py parley_lines).
     판의 적은 같은 장소에 있거나 교전한 내 조사자에게, 장소에 놓인 이야기 자산은 그 장소에 선 내 조사자에게 띄운다. 조건 · 대가 가운데 탁자가 못 보는 것은 단추 이름에 적혀 있다. */
  function enemyButtons(current, enemy) {
    const me = actor(current);
    const near = me && (enemy.engaged === me.id || (me.at && enemy.at === me.at) || rules().reachesFoe(current, me, enemy));
    return near ? MKH.auto.buttons(enemy.code).map((button, index) => ['enemyButton', button.label, { id: String(index), primary: true }]) : [];
  }

  function attachedButtons(place, code) {
    const me = actor(table());
    return me && rules().reachesLaid(table(), me, place, code)
      ? MKH.auto.buttons(code).map((button, index) => ['attachedButton', button.label, { id: String(index), primary: true }])
      : [];
  }

  /* 그 카드의 단추가 카드 위의 단서(clues) · 자원(res)을 쓰나 — 쓰면 창에 그 칸을 보인다. 「성공하면 · 실패하면」 속의 일까지 본다. */
  const SELF_COUNT_OPS = {
    selfToken: (effect) => effect.kind,
    selfIf: (effect) => effect.kind,
    selfClueTake: () => 'clues',
    selfClueGive: () => 'clues',
  };
  function cardButtonsUse(code, kind) {
    const flat = (effects) => effects.flatMap((effect) => [effect].concat(effect.effects ? flat(effect.effects) : []));
    return MKH.auto
      .buttons(code)
      .some((button) => flat(button.effects).some((effect) => SELF_COUNT_OPS[effect.op] && SELF_COUNT_OPS[effect.op](effect) === kind));
  }

  /* 주요사건 옆에 놓인 카드를 눌렀을 때: 조우 버린 더미로 · 조사자의 위협 영역으로 · 크게 보기(12-14 — 탁자가 대신 버리지 못한 것도 손으로). */
  function openAgendaSide(uid) {
    const item = (table().agendaSide || []).find((entry) => entry.uid === uid);
    if (!item) {
      return;
    }
    ui.focus = { reopen: () => openAgendaSide(uid), side: uid };
    openDialog('sheet', {
      title: cardOf(item.code).name,
      code: item.code,
      note: '주요사건 옆에 놓인 카드. 라운드 끝에 버리는 카드는 탁자가 버려요(자동 처리가 켜져 있을 때).',
      body: countersOf(item, 'card:' + uid),
      /* 12-20 민간인을 구하라(주요사건 옆 이야기 카드): 그 카드의 능력 단추도 여기서. */
      primary: MKH.auto
        .buttons(item.code)
        .map((button, index) => ['sideButton', '능력 — ' + button.label, { id: String(index), primary: true }])
        .concat([['sideDiscard', '조우 버린 더미로', { primary: true }]]),
      secondary: rules()
        .seatList(table())
        .map((seat) => ['sideThreat', seat.name + '의 위협 영역으로', { id: seat.id }])
        .concat([
          ['sideMove', '옮기기… (승점 더미 · 게임에서 빼기 · 장소 …)'],
          ['zoom', '크게 보기', { id: item.code }],
        ]),
    });
  }

  /* 12-19 20:16 주요사건 · 주요목적에 붙은 카드를 눌렀을 때: 버리기 · 다른 쪽 덱으로 · 조사자의 위협 영역으로 · 크게 보기. */
  function openThreadAttached(uid) {
    const found = rules().threadAttached(table(), uid);
    if (!found) {
      return;
    }
    const other = found.deckName === 'act' ? ['agenda', '주요사건으로 옮겨 붙이기'] : ['act', '주요목적으로 옮겨 붙이기'];
    ui.focus = { reopen: () => openThreadAttached(uid), threadCard: uid };
    openDialog('sheet', {
      title: cardOf(found.item.code).name,
      code: found.item.code,
      note: rules().threadWord(found.deckName) + '에 붙은 카드. 그 장이 넘어가면 탁자가 버려요.',
      body: countersOf(found.item, 'card:' + uid),
      primary: [['threadAttachedDo', '버리기', { primary: true, id: 'discard' }]],
      secondary: [['threadAttachedDo', other[1], { id: other[0] }]]
        .concat(
          rules()
            .seatList(table())
            .map((seat) => ['threadAttachedDo', seat.name + '의 위협 영역으로', { id: 'threat:' + seat.id }]),
        )
        .concat([
          ['threadAttachedMove', '옮기기… (조우 덱 · 장소 · 승점 더미 · 게임에서 빼기 …)'],
          ['zoom', '크게 보기', { id: found.item.code }],
        ]),
    });
  }

  /* 12-17 04:16 망령 「잊힌 시대 탐험이라던지」: 탐사 덱(더미 「탐사」)이 있으면 지금 내가 선 장소 창에 「탐사 (행동 1)」 — 장소 카드의 [행동] 탐사 능력. */
  function exploreOffer(place) {
    const seat = actor(table());
    const pile = (table().piles || []).find((item) => item.name === EXPLORE_PILE);
    return pile && pile.codes.length && seat && seat.at === place.uid
      ? [['pileExplore', '탐사 — 탐사 덱에서 이어진 장소나 재앙이 나올 때까지 (행동 1)', { primary: true }]]
      : [];
  }

  /* 12-20 치명적인 신기루: 신기루 장소에 선 내 조사자에게 「신기루 뒤집기」(이 장소 조사자들이 단서를 모아 냄 — 신속). */
  function mirageOffer(place) {
    const offer = rules().mirageOffer(table(), place, actor(table()));
    if (!offer) {
      return [];
    }
    const label = offer.gone
      ? '신기루가 사라졌어요 (괄호 안의 카드가 모두 나옴)'
      : '신기루 뒤집기 — 이 장소 조사자들이 단서 ' + offer.cost + '개를 모아 내고 (신속)';
    return [['placeMirage', label, { primary: !offer.gone }]];
  }

  /* 12-19 망령 「장소에 다는 단추 … 비슷한 것들 좀 있지 않나?」: 공개한 장소의 능력 단추(구문 「단추 …」) — 그 장소에 서 있는 내 조사자만. */
  function placeButtonOffer(place) {
    const me = actor(table());
    if (!place.revealed || !me || me.at !== place.uid) {
      return [];
    }
    /* 12-20: 글에서 만든 단추는 이름이 「능력 — …」로 시작한다(build_auto action_line) — 「장소 능력 — 능력 — …」로 겹치지 않게. */
    return MKH.auto
      .buttons(place.code)
      .map((button, index) => ['placeButton', '장소 능력 — ' + button.label.replace(/^능력 — /, ''), { id: String(index), primary: true }]);
  }

  /* 주요목적 · 주요사건의 능력 단추(외부 신들의 전쟁 「차원문 봉인」): 누르는 카드는 지금 장. */
  function threadCard(next, deckName) {
    const deck = next[deckName];
    return { code: deck.codes[deck.at], uid: 'thread:' + deckName };
  }
  /* 판정 띠의 단추가 가리키는 카드(state testButtons 의 id) — 12-23 지금 장소의 「조사에 성공한 뒤 …」(마른 수로)도 뜬다: 'place:<uid>'. */
  function bandItem(next, owner, id) {
    if (id.startsWith('thread:')) {
      return threadCard(next, id.slice(7));
    }
    return id.startsWith('place:') ? rules().placeOf(next, id.slice(6)) : itemOfSeat(owner, id, next);
  }
  function threadButtons(deckName, code) {
    return MKH.auto.buttons(code).map((button, index) => ['threadButton', '능력 — ' + button.label, { id: deckName + '|' + index, primary: true }]);
  }

  /* 12-23 흑요석 협곡의 개활지: 들어가거나 조사할 수 없으니 손으로 옮기고 치우는 단추만. */
  function openSky(place) {
    ui.focus = { reopen: () => openPlace(place.uid), uid: place.uid };
    openDialog('sheet', {
      title: MKH.data.placeName(place),
      code: place.code,
      note: '다른 장소를 이 자리에 놓거나 옮기면 저절로 정상 더미 맨 위로 가요.',
      primary: [['skyAway', '정상 더미 맨 위로 치우기 (빈자리는 맨 밑에서 채워요)', { primary: true }]],
      secondary: [
        ['placeShift', '다른 칸으로 옮기기'],
        ['placeMoreOpen', '손으로 더… (자리 맞바꾸기 …)'],
      ],
    });
  }

  /* 12-23 검은 옥좌 앞에의 텅 빈 공간: 덮인 카드가 무엇인지는 알리지 않는다. 나이트건트를 조종하는 조사자만 들어갈 수 있다. */
  function openGap(place) {
    ui.focus = { reopen: () => openPlace(place.uid), uid: place.uid };
    const owner = table().seats[place.owner];
    const seat = shownSeat(table());
    openDialog('sheet', {
      title: MKH.data.placeName(place),
      code: place.code,
      note: '이 자리에 장소를 놓으면 저절로 치워지고, 덮인 카드는 ' + (owner ? owner.name : '주인') + '의 덱에 섞여요.',
      primary: seat && rules().mayEnterVoid(seat, place) ? [['placeMove', '여기로 이동', { primary: true }]] : [],
      secondary: [
        ['gapAway', '치우기 (덮인 카드는 덱에 섞어요)'],
        ['placeShift', '다른 칸으로 옮기기'],
        ['placeMoreOpen', '손으로 더… (자리 맞바꾸기 …)'],
      ],
    });
  }

  const standsHere = (uid) => (actor(table()) || {}).at === uid;

  /* 12-23 시험 방: 지금 선 장소의 창에도 「여기로 이동」이 금빛으로 떴다 — 선 곳이면 조사만, 다른 곳이면 이동을 앞에(그곳을 조사하는 것은 카드 효과로만). */
  function walkOffer(uid) {
    return standsHere(uid)
      ? [['placeInvestigate', '조사 판정', { primary: true }]]
      : [
          ['placeMove', '여기로 이동', { primary: true }],
          ['placeInvestigate', '조사 판정 (다른 장소 — 카드 효과)'],
        ];
  }

  function openPlace(uid) {
    const place = rules().placeOf(table(), uid);
    if (rules().isGap(place)) {
      openGap(place);
      return;
    }
    if (rules().isSky(place)) {
      openSky(place);
      return;
    }
    const card = cardOf(place.code);
    const under = (place.under || []).length;
    ui.focus = { reopen: () => openPlace(uid), uid };
    openDialog('sheet', {
      title: MKH.data.placeName(place),
      code: place.code,
      /* 12-09 망령 「공개 안된 곳 효과는 왜 뜨는 거임?」: 공개 전에는 앞면의 글 · 장막 · 승점을 보이지 않는다. */
      textSide: place.revealed ? '' : 'back',
      /* 12-09 망령 「공개 눌러도 안 바뀌는데 여기?」: 창의 카드 그림이 늘 공개 전 면이었다 — 공개한 장소는 공개한 면 그림으로(판과 같은 규칙: 양면 그림의 뒤쪽이 공개 면). */
      artBack: MKH.locmap.shownBack(place),
      stats: place.revealed
        ? [
            [
              '장막',
              card.shroud == null && !place.shroudBy
                ? '—'
                : rules().testDifficulty(table(), 'investigate', place.uid) +
                  (place.shroudBy ? ' (보정 ' + (place.shroudBy > 0 ? '+' : '') + place.shroudBy + ')' : ''),
            ],
          ].concat(typeof card.victory === 'number' ? [['승점', card.victory]] : [])
        : [['장막', '?']],
      body:
        view().counter('placeClue', place.clues, '단서', 0, '', 'clue') +
        view().counter('placeDoom', place.doom, '파멸', 0, '', 'doom') +
        view().counter('placeFlood', place.flood || 0, '범람(1 부분 · 2 완전)') +
        (place.civilians !== undefined ? view().counter('placeCivilians', place.civilians, '민간인') : '') +
        (rules().farmOn(table())
          ? view().counter('placeFarm', place.decoys || 0, '미끼', 0, '미끼') + view().counter('placeFarm', place.traps || 0, '덫', 0, '덫')
          : '') +
        view().counter('placeMark', place.marks || 0, rules().markWord(table(), place)) +
        view().tagField(place) +
        (place.revealed ? view().counter('placeShroud', place.shroudBy || 0, '장막값 보정 (손으로)') : '') +
        barrierCounters(place) +
        (place.around !== undefined || rules().aroundGoal(table(), place.code) ? view().counter('placeAround', place.around || 0, '둘레 단서') : ''),
      note: (place.revealed ? '' : '공개 전 — 이동해 들어오면 공개하고 단서를 놓아요. ') + (under ? '밑에 뒤집힌 카드 ' + under + '장.' : ''),
      /* 12-09 망령 「시작 장소 … 해봐」: 시작 장소가 구문에 없는 시나리오(158 중 141)는 조사자가 「장소 없음」으로 앉는다 —
         아직 설 곳이 없는 조사자가 있으면 한 번에 모두 세우는 단추를 먼저 보여 준다(시작 장소 줄은 캠페인 안내를 읽어 차례로 채운다). */
      primary: (unplaced(table()).length ? [['placeStartAll', '모두 여기서 시작 (' + unplaced(table()).length + '명)', { primary: true }]] : [])
        .concat(walkOffer(uid))
        .concat(place.clues > 0 ? [['placeFind', '단서 1 발견 (판정 없이)']] : [])
        .concat(
          place.revealed
            ? MKH.auto
                .placeTests(place.code)
                .map((test, index) => [
                  'placeTest',
                  '장소 능력 — ' + test.label + ' 판정 (' + test.difficulty + ') · 행동 1',
                  { id: String(index), primary: true },
                ])
            : [],
        )
        /* 12-17 01:35 은폐: 장막값으로 전투 · 회피하거나 조사에 성공했으면 단서 · 피해 대신 그 장소의 은폐 카드 하나를 드러낸다. */
        .concat(
          rules().minisAt(table(), uid).length
            ? [['placeExpose', '은폐 카드 드러내기 (' + rules().minisAt(table(), uid).length + '장) — 장막값 판정에 성공했을 때', { primary: true }]]
            : [],
        )
        .concat(placeButtonOffer(place))
        .concat(resignOffer(place))
        .concat(exploreOffer(place))
        .concat(mirageOffer(place))
        .concat((place.keys || []).map((key, index) => ['placeKeyTake', '열쇠(' + key + ') 가져가기', { id: String(index), primary: true }])),
      /* 12-09 「회합」 2인 시험: 질풍각의 [자유] 이동 · 도피 · 지름길처럼 카드로 옮길 때 행동이 빠졌다 — 행동 없이 옮기는 단추(들어온 뒤 효과는 그대로 걸린다). */
      secondary: findButtons(place.revealed ? [place.code] : [])
        .concat(
          (place.attach || []).map((item, index) => ['placeTake', '「' + cardOf(item.code || item).name + '」 가져오기', { id: String(index) }]),
        )
        .concat((place.attach || []).length ? [['placeDetach', '부착한 카드 ' + place.attach.length + '장 버리기']] : [])
        .concat(
          ((actor(table()) || {}).keys || []).map((key, index) => [
            'placeKeyDrop',
            '내 열쇠(' + key + ')를 내 장소에 내려놓기',
            { id: String(index) },
          ]),
        )
        .concat(rules().markRule(table()) ? [['placeIncur', '침습 처리 (균열을 모두 없애고 파멸 1 · 이어진 장소마다 균열 1)']] : [])
        .concat(enemyLocationOffer(place))
        .concat(otherFaceOffer(place.code, 'location', 'placeFlip'))
        .concat(place.revealed ? manualActOffer(place.code) : [])
        .concat(placeStory(place) && !MKH.auto.veiled(place.code) ? [['placeStoryRead', '뒷면 이야기 읽기 · 처리']] : [])
        .concat(standsHere(uid) ? [] : [['placeMoveFree', '행동 없이 이동 (카드 효과)']])
        .concat([
          ['placeAllHere', '모든 조사자를 여기로 옮기기 (시나리오 지시 — 행동 없이)'],
          ['placeShift', '다른 칸으로 옮기기'],
          ['placeMoreOpen', '손으로 더… (자리 맞바꾸기 · 열쇠 · 토큰 놓기 · 은폐 카드)'],
          ['placeRemove', '판에서 치우기'],
          ['placeMoveCard', '장소 카드 옮기기… (승점 더미 · 게임에서 빼기 · 시나리오 더미 …)'],
        ])
        .concat(MKH.data.openOnly(place.code) ? [] : [['placeReveal', place.revealed ? '공개 전 면으로' : '공개하기']])
        .concat(rules().barrierSides(table(), place).length ? [['placeBarrierOpen', '이어진 길에 방벽 놓기…']] : [])
        /* 12-22 10:50 망령 「차례대로 전부」: 카드 글로만 이어지는 길(비밀 통로 · 신기루끼리)은 손으로도 놓고 끊는다. */
        .concat(table().places.length > 1 ? [['placeRoadOpen', '다른 장소와 길 잇기 · 끊기…']] : [])
        /* 12-20 16:28 망령 「시나리오 조작도 검토」: 헴록 베일 숲 더미 「위 · 아래 · 왼쪽 · 오른쪽에 숲 더미의 장소를」 — 손으로는 더미마다 칸을 네 번 골라야 했다. */
        .concat(
          (table().piles || []).some((pile) => pile.codes.length)
            ? [['placePileAroundOpen', '시나리오 더미에서 이 장소 둘레(위 · 아래 · 왼쪽 · 오른쪽 빈 칸)에 놓기…']]
            : [],
        )
        /* 12-20 16:24 요스의 심연 「이 깊이 단계에서 조사자들이 시작한 장소」 — 추격 영역의 적이 나오는 곳. */
        .concat(
          table().pursuitOn && table().pursuitStart !== place.uid
            ? [['placePursuitStart', '이 깊이의 출발 장소로 적기 (추격 영역의 적이 나오는 곳)']]
            : [],
        )
        .concat(
          MKH.auto.veiled(place.code) && !place.veilDone
            ? [['placeVeil', '장막 걷기 — 뒤집어 뒷면 이야기 읽기 (여기 서 있고 단서가 없을 때)', { primary: true }]]
            : [],
        )
        .concat(
          under && !place.underDrawn && MKH.auto.underDraw(place.code)
            ? [['placeUnderDraw', '밑의 조우 카드 뽑기 (신속 · 단서가 없을 때 · 이 장소에서 게임에 한 번)', { primary: true }]]
            : [],
        )
        .concat(under ? [['placeUnder', '밑의 카드 꺼내기']] : [])
        /* 12-20 깨어난 악몽: 감염 주머니가 있는 탁자만 — 감염이 여러 곳으로 갈릴 때 손으로 고른다. */
        .concat(table().infest ? [['placeInfest', place.infested ? '감염 풀기' : '감염시키기 (깨어난 악몽)']] : []),
    });
  }

  /* 12-15 망령 「수동으로 한다고 쳐도 장소에서 단서 발견하는 건 원버튼으로 되어야 함」: 장소 창의 「단서 1 발견」 — 그 장소의 단서 하나를 내 조사자(GM 은 매트에 보이는 조사자)에게. */
  function findClue(next) {
    const place = focusPlace(next);
    const seat = actor(next);
    if (!seat || !place.clues) {
      return;
    }
    place.clues -= 1;
    seat.clues += 1;
    rules().noteLog(next, seat.name + ': 「' + MKH.data.placeName(place) + '」에서 단서 1개를 발견했어요.');
  }

  /* 적의 지금 상태를 딱지로: 교전 상대 · 소진 여부 · 있는 장소. */
  function enemyChips(current, enemy) {
    const engaged = current.seats[enemy.engaged];
    const place = rules().placeOf(current, enemy.at);
    return (
      `<span class="statechip${engaged ? ' on' : ''}">${engaged ? view().faceHtml(engaged, 'tiny') + MKH.text.escape(engaged.name) + ' 교전' : '교전 없음'}</span>` +
      `<span class="statechip${enemy.exhausted ? ' off' : ''}">${enemy.exhausted ? '소진됨' : '준비됨'}</span>` +
      `<span class="statechip">${place ? MKH.text.escape(MKH.data.placeName(place)) : '판 밖'}</span>` +
      factionChip(enemy.code)
    );
  }

  /* 12-20 16:05 손 조작 빈 곳: 카드 효과로 적의 수치가 바뀌는 것(「이번 라운드 전투 +1」 · 「체력 +2」)을 손으로 — enemy.mods 를 state.js enemyBonus 가 더한다.
     체력을 손으로 올리지 못하면 판정 피해가 인쇄 체력에 닿자마자 저절로 쓰러뜨렸다. */
  const ENEMY_MODS = [
    ['fight', '전투 보정'],
    ['evade', '회피 보정'],
    ['health', '체력 보정'],
    ['damage', '공격 피해 보정'],
    ['horror', '공격 공포 보정'],
  ];

  function hasEnemyMods(enemy) {
    return Object.values(enemy.mods || {}).some(Boolean);
  }

  function enemyModCounters(enemy) {
    if (ui.enemyMods !== enemy.uid && !hasEnemyMods(enemy)) {
      return '';
    }
    return (
      `<div class="bar"><small>손으로 건 보정 — 효과가 끝나면 0 으로</small></div>` +
      ENEMY_MODS.map(([key, label]) => view().counter('enemyMod', (enemy.mods || {})[key] || 0, label, 0, key)).join('')
    );
  }

  /* 12-19 외부 신들의 전쟁: 적의 세력(구문 「세력: 파랑」). */
  function factionChip(code) {
    const name = MKH.auto.faction(code);
    return name ? `<span class="statechip">${MKH.text.escape(name)} 세력</span>` : '';
  }

  /* 내 조사자가 행동으로 교전할 수 있는 적이면 「교전하기」. */
  function engageOffer(current, enemy) {
    const seat = actor(current);
    return seat && rules().engageTargets(current, seat).includes(enemy) ? [['engageAct', '교전하기 (행동 1)', { id: enemy.uid }]] : [];
  }

  function openEngage() {
    const current = table();
    const seat = actor(current);
    const foes = seat ? rules().engageTargets(current, seat) : [];
    if (!foes.length) {
      MKH.app.status('같은 장소에 교전할 적이 없어요(이미 나와 교전한 적은 빼요).');
      return;
    }
    if (foes.length === 1) {
      ACTIONS.engageAct({ id: foes[0].uid });
      return;
    }
    openTargets(
      'engageAct',
      foes[0].code,
      foes.map((enemy) => ({ id: enemy.uid, enemy: enemy.uid })),
      { title: '교전하기 (행동 1)', hint: '교전할 적을 눌러 주세요. 교전 중이던 다른 적은 기회 공격을 해요.' },
    );
  }

  /* 나와 교전하지 않은 적의 회피는 규칙상 카드가 허락할 때뿐이라 눈에 띄지 않게 두되, 손으로는 할 수 있게 남긴다. */
  function evadeOffer(current, enemy, dead) {
    const seat = shownSeat(current);
    const mine = !seat || rules().canEvade(seat, enemy);
    return ['enemyEvade', mine ? '회피 판정' : '회피 판정 (나와 교전하지 않은 적)', { primary: mine && !dead }];
  }

  function openEnemy(uid) {
    const current = table();
    const enemy = current.enemies.find((item) => item.uid === uid);
    const card = cardOf(enemy.code);
    const health = rules().enemyHealth(current, card, enemy);
    const dead = Boolean(health) && enemy.damage >= health;
    const bonus = rules().enemyBonus(current, enemy);
    const strike = rules().enemyStrike(current, enemy);
    /* 12-22 (X 값인 적): 자료의 -2 는 X — 구문 「늘 이 적: 전투 = 셈 …」이 있으면 지금 값을, 없으면 0 으로 친다(수치 보정으로). */
    const statWord = (stat, printed) => {
      if (printed == null && !enemy.facedown) {
        return '—';
      }
      const now = rules().foePrinted(current, enemy, stat, shownSeat(current));
      const by = bonus[stat];
      return (printed < 0 ? 'X = ' : '') + (by ? now + by + ' (' + now + (by > 0 ? '+' : '') + by + ')' : now);
    };
    ui.focus = { reopen: () => openEnemy(uid), uid };
    openDialog('sheet', {
      title: enemy.facedown ? '뒷면 적' : card.name,
      code: enemy.facedown ? '' : enemy.code,
      art: enemy.facedown ? view().backHtml('뒷면', 1, 'dialogClose') : '',
      note: enemy.facedown ? '뒷면으로 놓은 카드예요. 적힌 수치 대신 「수치 보정」의 값이 이 적의 수치예요.' : '',
      stats: [
        ['전투', statWord('fight', card.enemy_fight)],
        ['체력', health || '—'],
        ['회피', statWord('evade', card.enemy_evade)],
        ['공격', '피해 ' + strike.damage + ' · 공포 ' + strike.horror],
      ],
      body:
        view().trackHtml('hp', 'damage', 'enemyDamage', '받은 피해 / 체력', enemy.damage, health) +
        view().counter('enemyClue', enemy.clues || 0, '단서', 0, '', 'clue') +
        view().counter('enemyDoom', enemy.doom || 0, '파멸', 0, '', 'doom') +
        (enemy.res || cardButtonsUse(enemy.code, 'res') || ui.enemyMods === uid
          ? view().counter('enemyRes', enemy.res || 0, resourceWord(enemy.code), 0, '', 'resource')
          : '') +
        mutationCounter(enemy) +
        (enemy.tag || ui.enemyMods === uid ? view().tagField(enemy) : '') +
        enemyModCounters(enemy) +
        ((enemy.sealed || []).length || ui.enemyMods === uid ? view().sealRow('enemy:' + uid, enemy.sealed) : '') +
        `<div class="statechips">${enemyChips(current, enemy)}</div>`,
      primary: [
        ['enemyFight', '전투 판정', { primary: !dead }],
        evadeOffer(current, enemy, dead),
        ...engageOffer(current, enemy),
        ['enemyDefeat', dead ? '쓰러뜨림 — 체력이 다 됐어요' : '쓰러뜨림', { primary: dead, tone: 'kill' }],
      ].concat(enemyButtons(current, enemy)),
      secondary: [
        ['enemyAttackOpen', '공격 — 피해 ' + strike.damage + ' · 공포 ' + strike.horror],
        ['enemyExhaust', enemy.exhausted ? '준비시키기' : '소진시키기'],
        ['enemyEngageOpen', '교전 상대 바꾸기 · 풀기 (손으로 — 행동 없이)'],
        ['enemyMoveOpen', '다른 장소로'],
        ['enemyRandomMove', '연결된 장소로 무작위 이동'],
        ['enemyDiscard', enemy.owner ? '주인의 버린 더미로' : '조우 버린 더미로'],
        ['enemyMoveAny', '옮기기… (따로 두기 · 승점 · 조우 덱 · 위협 영역 …)'],
      ]
        .concat(current.pursuitOn ? [['enemyPursuit', '추격 영역으로 (피해 · 파멸은 남기고 교전만 풀어요)']] : [])
        .concat(
          ui.enemyMods === uid || hasEnemyMods(enemy)
            ? []
            : [['enemyModsOpen', '수치 보정 · 자원 · 토큰 봉인 · 이름표 (손으로 — 전투 · 회피 · 체력 · 공격)']],
        )
        .concat(enemyKeyButtons(current, enemy))
        /* 12-22 21:29 「그 적을 그림자 속으로 되돌리고 은폐를 다시 처리」(09567 · 09579). */
        .concat(rules().canHide(current, enemy) ? [['enemyHide', '그림자 속으로 되돌리기 (은폐 카드 다시 놓기)']] : [])
        /* 12-20 붙은 카드도 적 창에서 한 장씩 열기(떼기 · 버리기 · 소진) — 판의 「붙음 n」 딱지와 같은 창. */
        .concat(
          (enemy.attached || []).map((item, index) => [
            'cardAttachedOpen',
            '붙은 카드 「' + cardOf(item.code).name + '」',
            { id: 'enemy:' + enemy.uid + '|' + index },
          ]),
        )
        .concat(swarmButtons(enemy))
        .concat(manualActOffer(enemy.code))
        .concat(otherFaceOffer(enemy.code, 'enemy', 'enemyFlip'))
        .concat(findButtons([enemy.code]))
        .concat(host().canSpeakAs() ? [['enemySpeak', '이 적으로 말하기']] : []),
    });
  }

  /* 12-19 13:10 외부 신들의 전쟁 변이(적 위의 자원): 변이체 적이거나 변이가 놓인 적만 칸을 보인다. 손으로 고칠 때는 「변이 더」를 붙이지 않는다. */
  function mutationCounter(enemy) {
    return enemy.mutations || rules().hasTraitCode(enemy.code, 'Mutated')
      ? view().counter('enemyMutation', enemy.mutations || 0, '변이', 0, '', 'resource')
      : '';
  }

  /* 12-19 망령 「무리는 수동 처리 시킬 수 있음?」: 무리 카드를 손으로 더하고 빼기(트라일로고그 「무리 2 하나 더」 · 변형 · 웅웅대는 무리). */
  function swarmButtons(enemy) {
    const count = (enemy.swarm || []).length;
    return [['enemySwarmAdd', '무리 카드 +1 (교전한 · 차례인 조사자 덱 위)']].concat(
      count ? [['enemySwarmDrop', '무리 카드 −1 (주인 덱 밑으로, 남은 ' + count + ')']] : [],
    );
  }

  /* 12-19 적 위의 열쇠(황혼회 간수 · 융합체 · 오세이로스 마쉬 …): 가져가기 · 내 열쇠 얹기. 카드 글의 조건(회피 2 이상 차 · 협상 성공)은 사람이 본다. */
  function enemyKeyButtons(current, enemy) {
    const mine = (actor(current) || {}).keys || [];
    return (enemy.keys || [])
      .map((key, index) => ['enemyKeyTake', '위의 열쇠(' + key + ') 가져가기', { id: String(index) }])
      .concat(mine.map((key, index) => ['enemyKeyPut', '내 열쇠(' + key + ')를 이 적 위에', { id: String(index) }]));
  }

  /* 12-19 지름길: 이어진 장소가 여럿이면 판 위에서 고른다(그 장소들만 빛남). */
  /* 12-19 프로페시아 프로파나: 거점(공개된 장소)을 판에서 고른다. */
  function openLocusAsk(uid) {
    const ask = (table().locusAsk || []).find((item) => item.uid === uid);
    if (!ask) {
      return;
    }
    const hint = '「' + cardOf(ask.code).name + '」 — 거점으로 삼을 공개된 장소를 판에서 눌러 주세요.';
    pickPlace(hint, (next, placeUid) => rules().locusAskDone(next, uid, placeUid), ask.places);
  }
  function openMoveAsk(seatId) {
    const ask = (table().moveAsk || []).find((item) => item.seat === seatId);
    const seat = table().seats[seatId];
    if (!ask || !seat) {
      return;
    }
    const hint = MKH.text.josa('「' + cardOf(ask.code).name + '」 — ' + seat.name + '이(가) 옮겨 갈 이어진 장소를 판에서 눌러 주세요.');
    pickPlace(hint, (next, placeUid) => rules().moveAskDone(next, seatId, placeUid), ask.places);
  }

  /* 12-09 14:31 망령 「공격하는 버튼 따로」: 교전 상대가 있으면 바로 그 조사자를, 없으면(거대한 적 · 교전 전) 같은 장소의 조사자 가운데 고른다. */
  const ALL_HERE = '*';
  function openEnemyAttack() {
    const current = table();
    const enemy = focusEnemy(current);
    if (current.seats[enemy.engaged]) {
      return ACTIONS.enemyAttack({ id: enemy.engaged });
    }
    const targets = rules().enemyTargets(current, enemy);
    const everyone = targets.length > 1 ? [[ALL_HERE, '여기 있는 모두 (' + targets.length + '명)']] : [];
    openTargets('enemyAttack', enemy.code, whoTargets(targets, everyone), {
      title: '누구를 공격하나요?',
      hint: '기회 공격 · 추가 공격 — 적은 소진되지 않아요.',
    });
  }

  function enemyAttackSays(next, seatId) {
    const enemy = focusEnemy(next);
    const seatIds =
      seatId === ALL_HERE
        ? rules()
            .enemyTargets(next, enemy)
            .map((seat) => seat.id)
        : [seatId];
    const count = rules().enemyAttackNow(next, enemy, seatIds);
    const lines = next.log.slice(0, count).map((entry) => entry.replace(/^.*? · /, ''));
    return lines.length ? says().line('적의 공격', lines.reverse().join(' ')) : '';
  }

  /* 12-10 00:35 망령 「응 계속 해」: 전투 · 회피 · 조사를 하는 사건은 「내고 판정」 단추가 먼저 뜬다(구문 「행동 …」이 적힌 사건). 대상이 여럿이면 고른다. */
  /* 판정 사건의 「내고 판정」 — 「고르기」 사건(조명탄 · 미끼 던지기)은 선택지마다 하나. */
  function handActButtons(card, cost) {
    /* 12-23 닻줄 · 주먹 갈고리 · 해도: 손에서 버리고 그 [행동]을(카드 규칙 「손에서 행동」). */
    const fromHand = MKH.auto.hasCardRule(card.code, '손에서 행동');
    const acts = card.type_code === 'event' || fromHand ? MKH.auto.acts(card.code) : [];
    return acts.map((act, index) => [
      'handAct',
      fromHand
        ? '손에서 버리고 — ' + act.label.replace(/ \(소진\)/, '') + ' (행동 1)'
        : '내고 판정 — ' + act.label + (cost ? ' (자원 ' + cost + ')' : ''),
      { primary: true, by: String(fromHand ? 0 : cost), id: String(index) },
    ]);
  }

  /* 12-22 숨김 재앙 · 손에 든 적(카르코사 · 꿈을 먹는 자)의 「[행동] 손에서 버리기」: 조우 카드면 손 카드 창에도 그 카드의 단추가 뜬다. */
  function heldButtons(seat, card) {
    if (!['treachery', 'enemy'].includes(card.type_code)) {
      return [];
    }
    return rules()
      .cardButtonsFor(seat, { code: card.code })
      .map(({ button, index }) => ['handButton', button.label, { primary: true, id: String(index) }]);
  }

  function pressHandButton(index) {
    const code = shownSeat(table()).hand[ui.focus.index];
    thenDecide(() => {
      changeSeat((seat, next) => {
        rules().pressButton(next, seat, { code }, index);
      });
      dialogs().close();
    });
  }

  function pressHandAct(pay, actIndex) {
    const seat = shownSeat(table());
    const act = MKH.auto.acts(seat.hand[ui.focus.index])[actIndex];
    ui.focus.act = actIndex;
    const targets = rules().handActTargets(table(), seat, seat.hand[ui.focus.index], act);
    if (!targets.length) {
      MKH.app.status(noActTarget(act));
      return;
    }
    ui.pendingAct = pay;
    if (targets.length === 1) {
      runHandAct(pay, targets[0]);
      return;
    }
    openTargets('handActTarget', seat.hand[ui.focus.index], enemyTargets(targets));
  }

  function runHandAct(pay, targetUid) {
    const code = shownSeat(table()).hand[ui.focus.index];
    thenDecide(() => {
      changeSeat((seat, next) => {
        rules().playAct(next, seat, ui.focus.index, pay, targetUid, ui.focus.act || 0);
        return says().card('카드 플레이', seat, code, pay ? '자원 ' + pay : '');
      });
      dialogs().close();
    });
  }

  function openHandCard(index, commitToo = false) {
    const current = table();
    const seat = shownSeat(current);
    const card = cardOf(seat.hand[index]);
    /* 맞춤형 카드의 연 향상이 비용을 바꾸면(가보 · 맞춤형 개조) 그 값으로. */
    /* 12-17 금기(하우스 · 공식)의 비용 ±도. */
    /* 12-17 03:31 따로 덱에서 펴 둔 카드(조 다이아몬드 직감 덱 — 비용 −2)는 seat.costCut 만큼 깎는다. */
    /* 12-19 고무적인 연설 · 찰스 로스 · 척 퍼거스: 다음 카드 비용 깎기(seat.nextCuts). */
    /* 12-19 명민한 거래 수완 · 아컴 동부 · 골동품 상점: 늘 깎는 비용(rules().standingCut). */
    /* 12-28 「비용 X도 … 무조건 0으로 들어가요」: 인쇄 비용이 X 인 카드(자료에 음수)는 0 에서 시작하고, 셀 수 있는 X 는 standingCut 이 더한다(우연한 발견). */
    const cut =
      (seat.costCut && seat.costCut.code === card.code ? seat.costCut.by : 0) +
      rules().nextCutFor(seat, card.code) +
      rules().standingCut(current, seat, card.code);
    const cost = Math.max(
      0,
      Math.max(0, Number(card.cost) || 0) + rules().customOf(seat, card.code).cost + ((MKH.data.tabooOf(card.code) || {}).cost || 0) - cut,
    );
    /* 12-24 01:40 망령 「내기 → 플레이」: 카드를 내는 단추의 이름은 「플레이」(행동 종류 이름과 같게 — 구문 머리 「내면:」과 기록의 「냈어요」는 그대로). */
    /* 12-15 16:16 망령 「'자원은 그대로 내기' 버튼은 '비용 없이 내기'로」: 자원을 안 쓰고 내는 단추(카드 효과로 비용이 없을 때). */
    const free = [['handPlay', '비용 없이 플레이', { by: '0' }]];
    const test = current.test;
    const assist =
      test && test.seat !== seat.id && current.seats[test.seat] ? [['handAssist', current.seats[test.seat].name + '의 판정에 올리기']] : [];
    const commit = commitToo ? [['handCommit', '판정에 올리기 (아이콘)']] : [];
    const barredBy = rules().playWhy(current, seat, card.code);
    ui.focus = { index };
    openDialog('sheet', {
      title: card.name,
      code: seat.hand[index],
      stats: card.cost == null ? [] : [['비용', cost]],
      warn: barredBy ? barredBy + '.' : '',
      body: view().upgradesHtml(seat, card.code) + view().tabooNote(card.code),
      note:
        (MKH.auto.discardPlayOnly(card.code) ? '손에서는 못 내는 카드예요(버린 더미 창의 「여기서 플레이」로). ' : '') +
        (cost > seat.resources ? '자원이 모자라요(가진 자원 ' + seat.resources + ').' : ''),
      primary: commit.concat(
        assist,
        handActButtons(card, cost),
        heldButtons(seat, card),
        [
          [
            'handPlay',
            (cost ? '플레이 — 자원 ' + cost : '플레이') + (rules().nextCutFree(seat, card.code) ? ' · 행동 없이' : ''),
            { primary: !MKH.auto.acts(card.code).length && !barredBy, by: String(cost) },
          ],
        ],
        playForButtons(current, seat, card.code, cost),
      ),
      secondary: [].concat(
        cost ? free : [],
        beneathOffer(seat),
        [
          ['handAttachAny', '내며 적 · 자산에 붙이기…', { by: String(cost) }],
          ['handDiscard', '버리기'],
          ['handToDeck', '덱 위로', { id: 'top' }],
          ['handToDeck', '덱 밑으로', { id: 'bottom' }],
          ['handMove', '옮기기… (남의 손 · 위협 영역 · 조우 덱 · 게임에서 빼기 …)'],
        ],
        hollowOffer(current, 'handHollow'),
      ),
    });
  }

  function hollowDo(data, how) {
    const one = (table().hollows || [])[Number(data.id)];
    dialogs().close();
    if (one) {
      change((next) => rules().hollowByHand(next, one.uid, how));
    }
  }

  /* 12-20 진홍색 열쇠: 공허를 쓰는 시나리오면 손 · 플레이 영역 카드 창에 「공허로 따로 두기」(카드 글대로 고른 것을 손으로). */
  function hollowOffer(current, action) {
    return current.hollowOn ? [[action, '공허로 따로 두기 (비플레이)']] : [];
  }

  /* 공허 창: 주인 이름은 알림 줄에, 카드마다 주인 손 · 주인 덱에 섞기 · 게임에서 빼기 · 옮기기. */
  /* 12-20 16:24 추격 영역(판 밖의 적 — 잊힌 시대 요스의 심연 · 헴록 베일 뒤틀린 숲). 수치는 적 카드 그대로, 같으면 사람이 고른다. */
  function attachedWords(enemy) {
    const cards = enemy.attached || [];
    return cards.length ? ' · 붙음 ' + cards.map((card) => cardOf(card.code).name + (card.res ? '(자원 ' + card.res + ')' : '')).join(', ') : '';
  }

  function openPursuit() {
    const list = table().pursuit || [];
    const shown = (enemy, stat, printed) => (printed == null ? '—' : rules().foePrinted(table(), enemy, stat));
    const stat = (enemy) => {
      const card = cardOf(enemy.code);
      const hurt = enemy.damage ? ' (피해 ' + enemy.damage + ')' : '';
      return (
        card.name +
        ' — 전투 ' +
        shown(enemy, 'fight', card.enemy_fight) +
        ' · 회피 ' +
        shown(enemy, 'evade', card.enemy_evade) +
        ' · 체력 ' +
        shown(enemy, 'health', card.health) +
        hurt +
        attachedWords(enemy)
      );
    };
    openPile(
      '추격 영역 (판 밖의 적)',
      list.map((enemy) => enemy.code),
      [
        ['pursuitHere', '내 장소에 출현 (나와 교전)'],
        ['pursuitPlace', '장소 골라 출현'],
        ['pursuitDiscard', '조우 버린 더미로'],
        ['pursuitMove', '옮기기…'],
      ],
      list.length ? list.map(stat).join(' · ') : '추격 영역에 적이 없어요. 적 창의 「추격 영역으로」나 옮기기 → 「추격 영역」으로 놓아요.',
    );
  }

  function openHollows() {
    const hollows = table().hollows || [];
    openPile(
      '공허 (따로 둔 조사자 카드)',
      hollows.map((one) => one.code),
      [
        ['hollowHand', '주인 손으로'],
        ['hollowDeck', '주인 덱에 섞기'],
        ['hollowGone', '게임에서 빼기'],
        ['hollowMove', '옮기기…'],
      ],
      hollows.length
        ? '주인: ' + hollows.map((one) => cardOf(one.code).name + ' — ' + rules().hollowWho(table(), one)).join(' · ')
        : '따로 둔 공허가 없어요.',
    );
  }

  /* 12-19 명민한 거래 수완: 같은 장소의 다른 조사자 영역에 내는 단추(비용은 내가 낸다). */
  function playForButtons(current, seat, code, cost) {
    return rules()
      .othersToPlayFor(current, seat, code)
      .map((other) => ['handPlayFor', other.name + '의 영역에 플레이', { id: other.id, by: String(cost) }]);
  }

  /* 12-19 어맨다 샤프: 손 카드를 밑에 놓는 단추(조사 단계 시작에 고르라고 할 때는 앞에 — seat.beneathAsk). */
  function beneathOffer(seat) {
    if (!MKH.auto.has(seat.code, 'beneath')) {
      return [];
    }
    return [
      [
        'handBeneath',
        seat.beneathAsk ? '밑에 놓기 (조사 단계 시작 — 골라 주세요)' : '밑에 놓기 (밑 카드와 바꾸기)',
        { primary: Boolean(seat.beneathAsk) },
      ],
    ];
  }

  /* 12-15 16:13 망령 「'이 카드를 다른 카드에 부착합니다' 같은 효과 처리도」: 구문 「부착: 자산|적」 카드는 낼 때 붙일 카드를 그림 타일로 고른다(고르면 비용 · 행동을 치르고 붙는다).
     그 밖의 카드는 전처럼 낸다. */
  function playOrAttach(pay) {
    const seat = shownSeat(table());
    const code = seat.hand[ui.focus.index];
    const targets = rules().playTargets(table(), seat, code);
    if (targets) {
      askPlayTarget(code, targets, pay);
      return;
    }
    if (!MKH.auto.attachTarget(code)) {
      thenDecide(() => changeSeat((mine, next) => playCard(next, mine, pay)));
      searchOnPlay(code);
      return;
    }
    ui.pendingAttach = { index: ui.focus.index, pay };
    openAttachTargets('handAttachTo', code, rules().attachCandidates(table(), seat, code));
  }

  /* 12-17 09:44 망령 「다른 조사자를 고르거나 효과를 바꾸는 카드 … 검토해보자」: 낼 때 대상(조사자 · 치유 · 적)을 골라야 하는 카드는 그림 타일로 묻고 고르면 낸다. */
  function askPlayTarget(code, targets, pay) {
    if (!targets.length) {
      MKH.app.status('「' + cardOf(code).name + '」 — 고를 대상이 없어요(같은 장소의 조사자 · 적, 치유할 피해나 공포).');
      return;
    }
    ui.pendingPlay = { index: ui.focus.index, pay };
    openTargets('handPlayTarget', code, targets, { title: '누구에게 할까요?', hint: '「' + cardOf(code).name + '」을(를) 받을 대상을 눌러 주세요.' });
  }

  /* 12-16 23:34 「연습이 완벽을 만든다」: 낼 때 덱을 찾는 사건(구문 「내면: 덱 검색 9」)은 내고 나서 그 장수를 그림으로 편다(고르면 손으로 — 판정 중이면 거기서 올린다). */
  function searchOnPlay(code, target = '') {
    const effects = MKH.auto.onPlay(code);
    const search = effects.find((effect) => effect.op === 'searchDeck');
    if (!search) {
      return;
    }
    const seats = searchTurns(code, searchSeatOf(effects, target));
    ui.searchQueue = seats.slice(1).map((seatId) => ({ code, count: search.count, seatId }));
    openSearch(code, search.count, seats[0]);
  }

  /* 12-19 정신분석(3레벨) 「같은 장소의 조사자마다 한 번에 한 명씩」: 구문 「덱 검색 차례: 같은 장소 모두」면 내 장소의 조사자들이 차례로(나부터). */
  function searchTurns(code, first) {
    const current = table();
    const me = current.seats[first];
    if (!MKH.auto.searchRule(code, 'searchEach') || !me || !me.at) {
      return [first];
    }
    const others = rules()
      .seatList(current)
      .filter((seat) => seat.id !== first && seat.at === me.at && !seat.defeated);
    return [first].concat(others.map((seat) => seat.id));
  }

  /* 12-20 01:05 망령 「적에게 카드 부착하는 기능은?」 · 「플카/시나 양쪽으로」: 구문이 없는 카드도 손으로 붙이는 고르기 — 판의 적 모두 · 모든 조사자의 자산. */
  function openHosts(action, code, skipUid = '') {
    const items = rules().anyHosts(table(), skipUid);
    if (!items.length) {
      MKH.app.status('붙일 적이나 자산이 판에 없어요.');
      return;
    }
    openTargets(action, code, items, { title: '어디에 붙일까요?', hint: '「' + cardOf(code).name + '」을(를) 붙일 적이나 자산을 눌러 주세요.' });
  }

  function openAttachTargets(action, code, items) {
    if (!items.length) {
      MKH.app.status(
        '「' +
          cardOf(code).name +
          '」을(를) 붙일 ' +
          (MKH.auto.attachTarget(code) === '적' ? '적' : '자산') +
          '이 없어요(내 장소 · 같은 장소의 조사자 기준).',
      );
      return;
    }
    openTargets(action, code, items, { title: '어디에 붙일까요?', hint: '「' + cardOf(code).name + '」을(를) 붙일 카드를 눌러 주세요.' });
  }

  /* 12-22 10:50 망령 「차례대로 전부」: 붙은 카드의 능력 단추(섬세한 조정 · 가늠쇠 · 구슬리기) — 주인이 쓴다. 판정 중에 쓰는 것은 판정 띠에도 뜬다. */
  /* 12-23 진홍색 열쇠: 이야기 자산에 붙은 열쇠는 그 자산을 조종하는 조사자가 쓰고, 적에 붙은 열쇠는 「이 적이 변환」(손으로)만 뜬다. */
  function attachedCardButtons(attached, host) {
    if (cardOf(attached.code).type_code === 'key' && host.startsWith('enemy:')) {
      return [['cardAttachedShift', '이 적이 열쇠 변환 (면은 그대로)', { primary: true }]];
    }
    return rules().attachedUser(table(), host, attached)
      ? MKH.auto.buttons(attached.code).map((button, index) => ['cardAttachedButton', button.label, { id: String(index), primary: true }])
      : [];
  }

  /* 붙은 카드를 누르면: 크게 보기 · 버리기 · 주인의 손으로. id = 「대상 id|차례」. */
  function openAttachedCard(id) {
    const [host, index] = id.split('|');
    const found = rules().cardHost(table(), host);
    const attached = found && (found.attached || [])[Number(index)];
    if (!attached) {
      return;
    }
    ui.focus = { reopen: () => openAttachedCard(id), host, attached: Number(index) };
    const playable = MKH.auto.attachedPlay(found.code);
    const play = playable
      ? [['cardAttachedPlay', '손에 있는 것처럼 플레이' + (playable.exhaust ? ' (「' + cardOf(found.code).name + '」 소진)' : ''), { primary: true }]]
      : [];
    openDialog('sheet', {
      title: cardOf(attached.code).name,
      code: attached.code,
      note: '「' + cardOf(found.code).name + '」에 붙어 있어요.',
      body: countersOf(attached, 'held:' + id) + (cardOf(attached.code).type_code === 'asset' ? laidHurts(cardOf(attached.code), attached) : ''),
      /* 12-19 19:26 망령 「부착된 카드를 소진시키는 기능 … 무기 마법 부여 / 섬세한 손질 / 혼령 방패」: 붙은 카드 소진 · 준비(딱지가 흐려진다 — 정비 단계에 저절로 준비). */
      primary: play.concat(attachedCardButtons(attached, host), [
        ['cardAttachedExhaust', attached.exhausted ? '준비하기' : '소진하기', { primary: !playable }],
        ['cardAttachedDiscard', '떼어서 버리기'],
      ]),
      secondary: (table().seats[attached.owner] ? [['attachedToHand', '주인의 손으로']] : []).concat(
        [
          ['cardAttachedMove', '옮기기… (조우 덱 · 장소 · 다른 카드 · 따로 두기 …)'],
          ['zoom', '크게 보기', { id: attached.code }],
        ],
        faceOffer(attached.code, 'cardAttachedFlip'),
      ),
    });
  }

  /* 12-17 03:21 붙은 카드를 손처럼 내기(계획 엄수 · 배낭): 손으로 옮긴 뒤 그 손 카드의 내기 창을 연다(그 조사자의 매트로). */
  function playAttached() {
    const [seatId, uid] = ui.focus.host.split(':');
    let at = -1;
    change((next) => {
      at = rules().takeAttachedToPlay(next, seatId, uid, ui.focus.attached);
    });
    if (at >= 0) {
      ui.shown = seatId;
      openHandCard(at);
    }
  }

  /* 12-17 03:51 망령 「붙인 카드를 플레이 할 방법이 안 보이는 데요?」: 붙은 카드를 그림으로 펴서 「손에 있는 것처럼 내기」(계획 엄수 · 배낭) · 「보기 · 떼기」.
     영구 카드의 「붙음 n」 딱지와 카드 창의 단추가 연다. host = 「자리:uid」. */
  function openAttachedCards(host) {
    const found = rules().cardHost(table(), host);
    const shown = ((found && found.attached) || []).map((entry, index) => ({ entry, index })).filter(({ entry }) => !entry.hidden);
    if (!shown.length) {
      return;
    }
    const playable = MKH.auto.attachedPlay(found.code);
    ui.focus = { host, indexes: shown.map(({ index }) => index) };
    openDialog('pile', {
      title: '「' + cardOf(found.code).name + '」에 붙은 카드 ' + shown.length + '장',
      codes: shown.map(({ entry }) => entry.code),
      takes: (playable ? [['attachedPlayAt', '손에 있는 것처럼 플레이' + (playable.exhaust ? ' (소진)' : '')]] : []).concat([
        ['attachedCardAt', '보기 · 떼기'],
      ]),
      note: playable ? '낼 카드의 「손에 있는 것처럼 플레이」를 눌러 주세요 — 손으로 옮기고 그 카드 창이 열려요.' : '',
    });
  }

  /* 붙은 카드 하나를 손으로(선조의 지식 · 환혹의 「붙은 카드 뽑기」): 붙은 카드를 그림으로 펴고 고른다. host = 「자리:uid」. */
  function openAttachedList(host) {
    const found = rules().cardHost(table(), host);
    ui.focus = { host };
    openDialog('pile', {
      title: '「' + cardOf(found.code).name + '」 — 붙은 카드에서 손으로',
      codes: (found.attached || []).map((entry) => entry.code),
      takes: [['hostAttachedHand', '손으로']],
      note: '하나를 골라 주세요.',
    });
  }

  /* 밀거래 시장 덱 위 n장: 자원 1 로 하나 사거나, 그냥 모두 밑으로. */
  function openMarket(host, count) {
    const found = rules().cardHost(table(), host);
    const shown = (found.attached || []).slice(0, count);
    ui.focus = { host, peeked: shown.length };
    openDialog('pile', {
      title: '「' + cardOf(found.code).name + '」 — 시장 덱 위 ' + shown.length + '장',
      codes: shown.map((entry) => entry.code),
      takes: [['marketBuy', '자원 1 내고 손으로']],
      note: '하나를 사면 나머지는 시장 덱 밑으로 가요.',
      foot: '<button class="ghost" data-do="marketPass">사지 않기 — 모두 밑으로</button>',
    });
  }

  /* 버린 더미에서 따로 덱 밑으로 넣을 카드 고르기(조 다이아몬드 고대 표식 — 구문 「따로 덱 넣기 …」). */
  function openSideBury(seatId, effect) {
    const seat = table().seats[seatId];
    const fits = (code) => {
      const card = cardOf(code);
      const traits = String(card.traits_en || '').split(/\.\s*/);
      return (
        (!effect.spec.type || card.type_code === effect.spec.type) &&
        (!effect.spec.traits.length || effect.spec.traits.some((trait) => traits.includes(trait)))
      );
    };
    const indexes = seat.discard.map((code, index) => [code, index]).filter(([code]) => fits(code));
    ui.focus = { sideBury: { seatId, name: effect.name, indexes: indexes.map(([, index]) => index) } };
    openDialog('pile', {
      title: seat.name + ' — 버린 더미에서 ' + effect.name + ' 밑으로',
      codes: indexes.map(([code]) => code),
      takes: [['sideBuryPick', effect.name + ' 밑으로']],
      note: '넣지 않으려면 닫아 주세요.',
    });
  }

  /* 붙일 카드 고르기 창(계획 엄수 · 환혹 · 밀거래 · 섬뜩한 낙인 · 배낭). id = 「자리|uid」. */
  function openAttachPick(id) {
    const [seatId, uid] = id.split('|');
    const ask = rules()
      .attachAsks(table())
      .find((entry) => entry.seat.id === seatId && entry.uid === uid);
    if (!ask) {
      dialogs().close();
      return;
    }
    const got = (ask.item.attached || []).length;
    ui.focus = { reopen: () => openAttachPick(id), attachAsk: id };
    openDialog('pile', {
      title:
        ask.seat.name +
        ' — 「' +
        cardOf(ask.item.code).name +
        '」 ' +
        (ask.spec.play ? '덱에서 낼 카드' : '붙일 카드 (' + got + ' / ' + ask.spec.count + ')'),
      codes: ask.pool,
      takes: [['attachPick', ask.spec.play ? '비용 내고 플레이' : '붙이기']],
      note: ask.spec.play
        ? '카드 글대로 고른 카드를 덱에서 찾아 내요.'
        : '카드 글대로 골라 주세요. 다 고르면 덱을 섞고' + (ask.seat.openingLeft ? ' 시작 카드를 뽑아요.' : ' 끝나요.'),
      foot: '<button class="ghost" data-do="attachDone">여기까지 — 덱 섞기</button>',
      big: ask.pool.length <= BIG_SEARCH,
    });
  }

  /* ── 조각 035_piles.js — 더미 창에서 여러 장 고르기 · 한꺼번에 옮기기 ── */
  /* 12-23 22:11 망령 「덱 ui나 구조, 조작 더 개선」 · 12-19 22:55 시험방 제보 「옮기기 - 조우 덱에 섞기 4단계를 카드 장수 만큼 개노가다」:
     더미 창(room/deckview.js pileHtml)은 카드를 눌러 고르고 아래 줄에서 옮긴다. 한 장이면 전부터 있던 동작 그대로, 여러 장이면 아래 표의 갈 곳으로 한 조작에. */
  /* 자리 번호 → 꺼낼 곳(state 07_cards MOVE_FROM). */
  const PILE_SOURCES = {
    seatDeck: (index) => ({ from: 'seatDeck', seat: shownSeat(table()).id, index }),
    seatDiscard: (index) => ({ from: 'seatDiscard', seat: shownSeat(table()).id, index }),
    encTop: (index) => ({ from: 'deck', index }),
    aside: (index) => ({ from: 'aside', index }),
    encFind: (index) => ({ from: ui.encFind.entries[index].pile, index: ui.encFind.entries[index].index }),
  };

  /* 여러 장을 한 번에 할 수 있는 동작: [어디의 카드, 갈 곳]. 갈 곳이 빈 글이면 「어디로 옮길까요?」 창을 연다. */
  const MANY = {
    deckTake: ['seatDeck', 'hand'],
    deckTo: ['seatDeck', (prefix) => prefix],
    deckMove: ['seatDeck', ''],
    discardTake: ['seatDiscard', 'hand'],
    discardToDeck: ['seatDiscard', 'seatDeckTop'],
    discardToBottom: ['seatDiscard', 'seatDeckBottom'],
    discardMove: ['seatDiscard', ''],
    encTopTo: ['encTop', (prefix) => prefix],
    encTopMove: ['encTop', ''],
    encFindAside: ['encFind', 'aside'],
    encFindMove: ['encFind', ''],
    asideToDeck: ['aside', 'deckShuffle'],
    asideToPileOpen: ['aside', 'pileShuffle'],
    asidePlace: ['aside', 'attach'],
    asideMove: ['aside', ''],
  };

  function takesMany(action) {
    return Boolean(MANY[action]);
  }

  /* 여러 장을 옮긴 뒤 이어서 할 일: 덱을 보던 창은 다시 열고(맨 위로 · 밑으로), 조우 덱에서 찾아 꺼냈으면 덱을 섞는다. */
  const MANY_AFTER = {
    deckTo: () => ACTIONS.deckLook({ id: String(ui.deckLook) }),
    encTopTo: (count, prefix) => openEncTop(ui.encTop - (prefix === 'deckTop' ? 0 : count)),
  };

  function takeMany([action, , prefix], codes, picks) {
    const [where, to] = MANY[action];
    const dest = typeof to === 'function' ? to(prefix) : to;
    const many = picks.map((index) => Object.assign(PILE_SOURCES[where](index), { code: codes[index] }));
    if (!dest) {
      openMove(Object.assign({ many }, many[0]));
      return;
    }
    ui.move = Object.assign({ many }, many[0]);
    if (MOVE_DESTS.find(([key]) => key === dest)[2] !== 'seat') {
      moveTo(dest);
    } else {
      dialogs().close();
      change((next) => rules().moveCards(next, many, dest, shownSeat(next).id));
    }
    if (action === 'encFindAside' && ui.encFind.from !== 'discard') {
      change((next) => rules().shuffleEncounter(next, false));
    }
    if (MANY_AFTER[action]) {
      MANY_AFTER[action](many.length, prefix);
    }
  }

  /* 더미 창의 아래 줄 단추(또는 두 번 누르기): takes 의 몇째 일. */
  function takePicked(at) {
    const { codes, takes, picks = [] } = dialogs().pileArgs();
    const take = takes[at];
    if (!take || !picks.length) {
      return;
    }
    if (picks.length > 1) {
      takeMany(take, codes, picks);
      return;
    }
    const [action, , prefix] = take;
    run(action, { id: (prefix ? prefix + ':' : '') + picks[0] });
  }

  /* 카드를 누르면 고르고, 다시 누르면 푼다. 마우스로 두 번 누르면 첫째 일을 바로. */
  function pressPileCard(index, twice) {
    const { picks = [] } = dialogs().pileArgs();
    ui.opened = true;
    if (twice) {
      dialogs().editPile({ picks: [index] });
      ui.opened = false;
      takePicked(0);
      return;
    }
    dialogs().editPile({ picks: picks.includes(index) ? picks.filter((one) => one !== index) : picks.concat(index) });
  }

  function filterPile(edit) {
    ui.opened = true;
    dialogs().editPile({ filter: Object.assign({}, dialogs().pileArgs().filter, edit) });
  }

  /* 덱 창 · 조우 덱 창(room/deckview.js). */
  function openDeck() {
    const seat = shownSeat(table());
    openDialog('deck', { title: seat.name + '의 덱', seat, canSee: canSeeHand(seat), sideDecks: sideDeckItems(seat) });
  }

  function openEncounterDeck() {
    openDialog('encdeck', { enc: table().enc, drawer: shownSeat(table()) });
  }

  /* ── 조각 036_placepick.js — 장소를 고르는 결정 · 대상 고르기는 그림 타일 창이 아니라 판 위에서 ── */
  /* 12-23 22:46 망령(팀 제보) 「장소 배치를 뭉개고 그냥 카드를 제시하는 장소 선택이 남아있네요」(호위): 12-17 의 「나와있는 맵에서 버튼 누르라고」를
     후보에 장소가 있는 모든 고르기에 — openTargets(03_cards)가 여기로 넘긴다. 후보 장소만 빛나고, 장소가 아닌 선택지는 판 위 띠의 단추로 선다. */

  /* 고르기 = { action, source, items, words } — openTargets 가 받은 그대로. */
  function pickTargetPlace(asked) {
    const spots = asked.items.filter((item) => item.place);
    const notes = {};
    spots.forEach((item) => (notes[item.place] = [notes[item.place], item.note].filter(Boolean).join(' / ')));
    pickPlace(placeHint(asked), null, Object.keys(notes));
    ui.placePick.asked = asked;
    ui.placePick.notes = notes;
    ui.placePick.extras = asked.items.filter((item) => !item.place);
    ui.placePick.done = null;
    show();
  }

  function placeHint({ source, words }) {
    const hint = words.hint || words.title || '';
    return (source ? '「' + cardOf(source).name + '」 — ' : '') + (hint ? hint + ' ' : '') + '빛나는 장소를 누르세요.';
  }

  /* 판에서 장소를 눌렀다: 그 장소의 선택지가 하나면 그대로, 여럿이면(같은 장소에 두 가지 일) 그 가운데 고르는 창. */
  function takeTargetPlace(asked, placeUid) {
    const here = asked.items.filter((item) => item.place === placeUid);
    if (here.length === 1) {
      ACTIONS[asked.action]({ id: here[0].id });
      return;
    }
    const name = MKH.data.placeName(rules().placeOf(table(), placeUid));
    openTargets(
      asked.action,
      asked.source,
      here.map((item) => ({ id: item.id, plain: item.text || item.note || name })),
      Object.assign({}, asked.words, { hint: '「' + name + '」에서 할 것을 골라 주세요.' }),
    );
  }

  /* 판 위 띠의 단추: 장소가 아닌 선택지(「안 함」 · 「건너뛰기」 · 「따로 두기」). */
  function takeTargetExtra(index) {
    const { asked, extras } = ui.placePick;
    ui.placePick = null;
    show();
    ACTIONS[asked.action]({ id: extras[index].id });
  }

  /* 고르는 사이에 다른 화면에서 그 결정이 끝났으면 판 고르기도 거둔다. */
  function dropStalePick(current) {
    const asked = ui.placePick && ui.placePick.asked;
    if (!asked || asked.action !== 'decidePick') {
      return;
    }
    const id = asked.items[0].id;
    if (!(current.decides || []).some((entry) => id.startsWith(entry.id + '|'))) {
      ui.placePick = null;
    }
  }
  /* ── 조각 03_cards.js — 판정 고르기 · 카드 단추 · 덱 찾기 · 조우 덱 찾기 · 넘겨주기 · 고르기 창 ── */
  /* 17:11 망령 「전투/회피는 대상 지정도 편하면 좋겠지」: 판정 칸의 「전투」 · 「회피」를 누르면 상대를 고른다 — 같은 장소 · 교전한 적이 하나면 그 적으로 바로,
     둘 이상이면 적 그림 타일(지금 상대가 그 안에 있고 바꾸는 것이 아니면 그대로). 「대상: … ⇄」 단추는 늘 고르기 창. */
  function chooseTestKind(kind) {
    if (!['fight', 'evade'].includes(kind)) {
      change((next) => rules().setTestKind(next, kind));
      return;
    }
    pickTestFoe(kind, false);
  }

  function pickTestFoe(kind, always) {
    const current = table();
    const tester = current.seats[current.test.seat];
    const near = rules().testFoes(current, tester);
    const evadable = kind === 'evade' && !always ? near.filter((enemy) => rules().canEvade(tester, enemy)) : [];
    const foes = (evadable.length ? evadable : near).concat(
      rules()
        .aimTargets(current, tester, kind)
        .map((uid) => ({ uid })),
    );
    const keep = foes.find((enemy) => enemy.uid === current.test.target);
    if (!foes.length) {
      MKH.app.status('같은 장소에 있거나 교전한 적이 없어요.');
    } else if (foes.length === 1 || (keep && !always)) {
      change((next) => rules().setTestKind(next, kind, (keep || foes[0]).uid));
    } else {
      ui.pendingTestKind = kind;
      openTargets('testFoe', '', enemyTargets(foes.map((enemy) => enemy.uid)), {
        title: kind === 'fight' ? '누구와 싸울까요?' : '누구에게서 벗어날까요?',
        hint: '같은 장소에 있거나 교전한 적이에요.',
      });
    }
  }

  /* 판정 하나를 가리는 열쇠(누가 · 무슨 판정 · 몇 라운드) — 접어 둔 것은 그 판정 동안만. */
  function testKey(test) {
    return test ? [test.seat, test.kind, table().round].join(':') : '';
  }

  function testFolded(current) {
    return Boolean(current.test) && ui.testFold === testKey(current.test);
  }

  /* 12-23 22:11 망령 「스킬체크 … 조작 더 개선」: 휴대폰처럼 판정 칸이 다른 칸들 사이에 끼는 화면에서는 내 조사자의 판정이 열리면 그 칸으로 데려가고,
     끝나면 보던 자리로 돌아온다(맵 위에 떠 있는 넓은 화면은 그대로). */
  let testFollowed = '';
  let sightBefore = null;

  function followTest(test, seat) {
    const now = test && seat && test.seat === seat.id ? testKey(test) : '';
    if (Boolean(now) === Boolean(testFollowed)) {
      testFollowed = now;
      return;
    }
    testFollowed = now;
    const panel = root().querySelector('.rtest');
    if (now && getComputedStyle(panel).position !== 'absolute') {
      const box = scrollerOf(root()) || document.scrollingElement;
      sightBefore = { box, top: box.scrollTop };
      panel.scrollIntoView({ block: 'start' });
    } else if (!now && sightBefore) {
      sightBefore.box.scrollTop = sightBefore.top;
      sightBefore = null;
    }
  }

  /* 판정 창의 「내 카드로」: 플레이 영역 카드의 판정 능력을 바로(대상이 여럿이면 이어서 고른다). */
  function pressTestAct(uid, index) {
    ui.focus = { reopen: openTestMenu, zone: 'play', uid };
    pressAct(index);
  }

  /* 판정하는 조사자의 손 카드 한 장을 올리거나 내린다. */
  function toggleCommit(index) {
    const seat = table().seats[table().test.seat];
    commitThenSeal(seat.id, seat.hand[index], () => change((next) => rules().toggleCommit(next, index)));
  }

  /* 손 카드를 판정에 올린다: 판정하는 조사자면 손 번호로(committed), 다른 조사자면 그 사람의 손에서 꺼내(assist — 16:59 망령 「남들도 다른 사람 판정창 보고 커밋 던져줄 수 있게」). */
  function commitFromHand(index) {
    const current = table();
    const test = current.test;
    const seat = shownSeat(current);
    if (!test || !seat) {
      return;
    }
    if (test.seat !== seat.id) {
      commitThenSeal(seat.id, seat.hand[index], () => change((next) => rules().assistCommit(next, seat.id, index)));
    } else if (!test.committed.includes(index)) {
      toggleCommit(index);
    }
  }

  /* 12-23 남의 판정: 토큰을 뽑기 전이고 올리면 합이 오르는 카드는 누르면 바로 올라간다(올린 카드를 누르면 손으로 돌아온다). 「신속」 카드는 낼 수도 있으니 카드 창으로. */
  function helpsTester(current, index) {
    const { test } = current;
    const seat = shownSeat(current);
    if (!test || test.seat === seat.id || current.drawn.length || rules().isFast(cardOf(seat.hand[index]))) {
      return false;
    }
    const { gain, why } = rules().commitGain(current, seat, index);
    return gain > 0 && !why;
  }

  /* 판정 중인 조사자의 손 카드는 누르면 바로 판정에 올리고 내린다(커밋이 가장 잦은 동작이라 창을 거치지 않는다). 그 밖에는 동작 창. */
  /* 12-10 미스캐토닉 박물관 2인 시험: 토큰을 뽑은 뒤 손 카드를 눌렀더니 판정에 올라가 버렸다(규칙상 올리기는 뽑기 전) —
     뽑은 뒤에는 누르면 카드 창이 열린다(뽑은 뒤 내는 카드도 있다). 올린 카드는 눌러서 내릴 수 있고, 끌어다 놓으면 그래도 올라간다(손으로 고치기). */
  function pressHandCard(index) {
    const current = table();
    const test = current.test;
    const committing = test && test.seat === shownSeat(current).id && (!current.drawn.length || test.committed.includes(index));
    /* 12-16 23:34 팀원 제보 「'연습이 완벽을 만든다'를 테스트 도중에 사용하려고 해도 무조건 커밋으로만 쓰이고 내는 기능이 없습니다」:
       판정 중이라도 「신속」 카드(아직 안 올린 것)는 카드 창을 연다 — 「판정에 올리기」와 「내기」 중에 고른다. */
    const fast = committing && !test.committed.includes(index) && rules().isFast(cardOf(shownSeat(current).hand[index]));
    if (committing && !fast) {
      toggleCommit(index);
    } else if (helpsTester(current, index)) {
      commitFromHand(index);
    } else {
      openHandCard(index, fast);
    }
  }

  /* 카드 창의 「붙은 카드 n장 — 내기 · 보기」(12-17 03:51). */
  function attachedButton(item) {
    const shown = (item.attached || []).filter((entry) => !entry.hidden).length;
    return shown
      ? [['attachedCards', '붙은 카드 ' + shown + '장 — 플레이 · 보기', { primary: true, id: shownSeat(table()).id + ':' + item.uid }]]
      : [];
  }

  /* 12-20 15:56 망령 「수동 조작이 불가한 것들」: 체력 · 정신력이 있는 자산에 직접 놓는 피해 · 공포(광란에 빠진 광부 「주민 자산마다 피해 1」 · 직접 공포 …) —
     피해 나누기 창은 조사자가 받은 것을 옮기는 길이라, 카드 효과로 자산에 바로 놓을 때는 여기서. 다 차면 버리는 것은 사람이. */
  function assetHurtCounters(item, id) {
    const max = (kind) => rules().soakLimit(item, kind);
    return (
      (max('damage') ? view().counter('cardHurt', item.damage || 0, '피해', max('damage'), id + '|damage') : '') +
      (max('horror') ? view().counter('cardHurt', item.horror || 0, '공포', max('horror'), id + '|horror') : '')
    );
  }

  /* 12-21 자산이 받은 피해 · 공포를 다른 자산 · 조사자에게 1씩 옮기는 단추(받은 것이 있을 때만). */
  function hurtMoveButtons(item, id) {
    return [
      ['damage', '피해'],
      ['horror', '공포'],
    ]
      .filter(([kind]) => item[kind] > 0)
      .map(([kind, word]) => ['cardHurtMoveOpen', '이 카드의 ' + word + ' 1 옮기기…', { id: id + '|' + kind }]);
  }

  function openZoneCard(id) {
    const [zone, uid] = id.split(':');
    const item = rules().zoneItem(shownSeat(table()), zone, uid);
    const sealed = (item.sealed || []).map(
      (token, index) =>
        `<button class="ghost mini" data-do="cardRelease" data-id="${index}" title="봉인 풀기">${view().tokenChip(token)} 풀기</button>` +
        (MKH.auto.sealUse(item.code) ? `<button class="ghost mini" data-do="cardSealUse" data-id="${index}">판정에 쓰기</button>` : ''),
    );
    const buttons = rules()
      .cardButtonsFor(shownSeat(table()), item)
      .map(({ button, index }) => ['cardButton', button.label, { id: String(index) }]);
    const acts = (item.facedown ? [] : MKH.auto.acts(item.code)).map((act, index) => [
      'cardAct',
      '행동: ' + act.label,
      { id: String(index), primary: !item.exhausted },
    ]);
    const canSeal = rules().sealable(table(), item).length > 0;
    ui.focus = { reopen: () => openZoneCard(id), zone, uid };
    openDialog('sheet', {
      title: item.facedown ? '뒷면 카드' : cardOf(item.code).name,
      code: item.facedown ? '' : item.code,
      art: item.facedown ? view().backHtml('뒷면', 1, 'dialogClose') : '',
      body:
        view().counter('cardToken', item.tokens || 0, '토큰(탄약 · 충전 · 피해)', 0, id) +
        view().counter('cardDoom', item.doom || 0, '파멸 (판의 파멸로 셈)', 0, id, 'doom') +
        assetHurtCounters(item, id) +
        (item.tag || ui.tagging === uid ? view().tagField(item) : '') +
        view().upgradesHtml(shownSeat(table()), item.code) +
        view().tabooNote(item.code) +
        (sealed.length ? `<div class="bar"><small>봉인한 토큰</small>${sealed.join('')}</div>` : ''),
      primary: acts.concat(
        [['cardExhaust', item.exhausted ? '준비시키기' : '소진시키기(사용)', { primary: !acts.length, id }]],
        attachedButton(item),
        hurtMoveButtons(item, id),
        buttons,
      ),
      /* 영구 카드는 손으로 · 버리기를 안 단다(state.js isPermanent). */
      secondary: (rules().isPermanent(item.code)
        ? []
        : [
            ['zoneReturn', '손으로 되돌리기'],
            ['zoneDiscard', rules().isUnowned(shownSeat(table()), item.code) ? '버리기 (덱에 든 카드가 아니라 게임에서 빠져요)' : '버리기'],
            ['zoneMove', '옮기기… (다른 조사자에게 그대로 · 조우 덱 · 승점 더미 …)'],
            ['zoneTagOpen', '이름표 붙이기'],
            ['zoneFacedown', item.facedown ? '앞면으로 돌리기' : '뒷면으로 놓기 (글이 없는 카드로 침)'],
          ].concat(hollowOffer(table(), 'zoneHollow'))
      ).concat(
        canSeal && MKH.auto.sealsDrawn(item.code) ? [['cardSealOpen', '방금 뽑은 토큰 봉인']] : [],
        [['sealOpen', '혼돈 토큰 봉인 · 풀기 (주머니에서 골라)', { id: 'card:' + uid }]],
        [['zoneAttachAny', '판의 적 · 자산에 옮겨 붙이기…']],
        faceOffer(item.code, 'zoneFlip'),
      ),
    });
  }

  /* 12-20 12:09 망령 「열쇠 같은 카드 앞면 뒷면 뒤집을 수 있어?」: 다른 면이 제 번호를 가진 카드는 「다른 면으로 뒤집기」, 그림만 있는 뒷면은 「뒷면 크게 보기」. */
  /* 12-20 15:56 방벽: 방벽이 놓인 길만 장소 창에 − + 칸으로(새로 놓는 것은 「이어진 길에 방벽 놓기…」). */
  function barrierCounters(place) {
    return Object.entries(place.barriers || {})
      .map(([uid, count]) => {
        const other = rules().placeOf(table(), uid);
        return other ? view().counter('placeBarrier', count, '방벽 — 「' + cardOf(other.code).name + '」 쪽', 0, uid) : '';
      })
      .join('');
  }

  /* 12-20 15:56 망령 「수동 조작이 불가한 것들」: 판의 적 · 장소를 제 번호가 있는 다른 면으로(같은 종류의 면일 때만 — 적-장소는 enemyLocationOffer). */
  function otherFaceOffer(code, type, action) {
    const to = rules().flipFaceOf(code, type);
    return to ? [[action, '다른 면 「' + cardOf(to).name + '」(으)로 뒤집기']] : [];
  }

  function faceOffer(code, action) {
    const to = rules().otherFace(code);
    if (to) {
      return [[action, '다른 면 「' + cardOf(to).name + '」(으)로 뒤집기']];
    }
    return MKH.locmap.hasBack(code) ? [['zoomBack', '뒷면 크게 보기', { id: code }]] : [];
  }

  /* 12-10 00:35 망령 「응 계속 해」(대상 고르기): 카드 단추가 대상을 골라야 하면(「적 피해 1」 · 「치유 …」) 후보를 묻는다 — 하나뿐이어도 누구에게인지 보여 주고 고르게 한다. */
  /* 12-10 00:44 망령 「대상창은 이미지도 띄워주고 하는 식으로 ui 개선 해야지 ㅋㅋ 기초야 이런건」: 대상 고르기는 글 목록이 아니라 그림 타일 창으로(dialogs.js targetHtml) —
     쓰는 카드를 위에, 후보(적 카드 그림 · 조사자 초상과 지금 피해 · 공포)를 타일로. 대상을 고르는 곳은 모두 이 창을 쓴다. */
  /* 12-23 22:46: 후보에 장소가 있으면 장소는 판 위에서 누른다(036_placepick.js) — 적 · 조사자 · 카드가 섞인 고르기는 창에 「장소는 판에서」 단추를 둔다. */
  function openTargets(action, sourceCode, items, words = {}) {
    const asked = { action, source: sourceCode, items, words };
    const others = items.filter((item) => !item.place);
    if (others.length < items.length && others.every((item) => item.plain)) {
      pickTargetPlace(asked);
      return;
    }
    ui.placeAsk = others.length < items.length ? Object.assign({}, asked, { items: items.filter((item) => item.place) }) : null;
    const tiles = ui.placeAsk ? others.concat({ id: '', do: 'targetPlaces', plain: '장소는 판에서 누르기…' }) : items;
    openDialog('target', Object.assign({ table: table(), action, source: sourceCode, items: tiles }, words));
  }

  /* 조사자 · 장소를 고르는 후보(그림 타일). extras: 글만 있는 후보 [[값, 글]](「교전 해제」 · 「판 밖」). */
  function whoTargets(seats, extras = []) {
    return seats.map((seat) => ({ id: seat.id, who: seat.id })).concat(extras.map(([id, plain]) => ({ id, plain })));
  }

  /* 12-17 01:08: 고르는 출현 — 그 적이 설 수 있는 장소만 판 위에서 빛나게 하고 누른 곳에 놓는다(02:13 그림 타일 창에서 바꿈). */
  function openSpawnPick(uid) {
    const ask = (table().spawnAsk || []).find((item) => item.uid === uid);
    const enemy = table().enemies.find((item) => item.uid === uid);
    if (!ask || !enemy) {
      return;
    }
    const hint = MKH.text.josa(
      '「' + cardOf(enemy.code).name + '」이(가) 나타날 곳(' + ask.how + ')을 판에서 눌러 주세요 — 빛나는 장소만 고를 수 있어요.',
    );
    pickPlace(hint, (next, placeUid) => rules().spawnAt(next, uid, placeUid), ask.places);
  }

  function enemyTargets(uids) {
    return uids.map((uid) => (rules().aimOf(table(), uid) ? { id: uid, aim: uid } : { id: uid, enemy: uid }));
  }

  function pressCardButton(index) {
    const targets = rules().buttonTargets(table(), shownSeat(table()), focusItem(table()), index);
    if (!targets) {
      runCardButton(index, '');
    } else if (!targets.length) {
      MKH.app.status('고를 대상이 없어요(같은 장소의 적 · 치유할 피해나 공포).');
    } else {
      ui.pendingButton = index;
      openTargets('cardButtonTarget', focusItem(table()).code, targets);
    }
  }

  /* 12-16 23:42 조사자 능력 단추(애그니스 「적 피해 1」): 대상을 골라야 하면 카드 단추처럼 그림 타일로 묻는다. */
  function pressSeatButton(index) {
    const seat = shownSeat(table());
    const targets = rules().buttonTargets(table(), seat, null, index);
    if (!targets) {
      tellUnmet(seat, null, index);
      let ran = false;
      changeSeat((mine, next) => {
        ran = rules().pressButton(next, mine, null, index);
      });
      const bury = MKH.auto.buttons(seat.code)[index].effects.find((effect) => effect.op === 'sideBury');
      if (ran && bury) {
        openSideBury(seat.id, bury);
      }
    } else if (!targets.length) {
      MKH.app.status('고를 대상이 없어요(같은 장소의 적 · 치유할 피해나 공포).');
    } else {
      ui.pendingButton = index;
      openTargets('seatButtonTarget', seat.code, targets);
    }
  }

  /* 12-17 02:34: 조건이 안 맞아 아무 일도 안 한 단추는 까닭을 바로 알린다(기록 줄만으로는 안 눌린 것처럼 보였다). */
  function tellUnmet(seat, item, index) {
    const words = rules().unmetWords(table(), seat, item, index);
    if (words.length) {
      MKH.app.status(words.join(' · '));
    }
  }

  /* 12-19 장소 단추도 대상을 골라야 하면(거리 세 장의 「적 피해 3」) 카드 단추처럼 후보 창을 연다. */
  function pressPlaceButton(index) {
    const place = focusPlace(table());
    const targets = rules().buttonTargets(table(), actor(table()), place, index);
    if (!targets) {
      thenDecide(() => changeActor((seat, next) => rules().pressButton(next, seat, focusPlace(next), index)));
    } else if (!targets.length) {
      MKH.app.status('고를 대상이 없어요.');
    } else {
      ui.pendingButton = index;
      openTargets('placeButtonTarget', place.code, targets);
    }
  }

  function runCardButton(index, target) {
    const code = focusItem(table()).code;
    tellUnmet(shownSeat(table()), focusItem(table()), index);
    let ran = false;
    const before = decideIds();
    changeSeat((seat, next) => {
      ran = rules().pressButton(next, seat, focusItem(next), index, target);
    });
    const effects = MKH.auto.buttons(code)[index].effects;
    const search = effects.find((effect) => effect.op === 'searchDeck');
    const peek = effects.find((effect) => effect.op === 'marketPeek');
    const host = shownSeat(table()).id + ':' + ui.focus.uid;
    if (ran && search) {
      openSearch(code, search.count, searchSeatOf(effects, target));
    } else if (ran && peek) {
      openMarket(host, peek.count);
    } else if (ran && effects.some((effect) => effect.op === 'drawAttached')) {
      openAttachedList(host);
    } else if (target) {
      dialogs().close();
    }
    openNewDecide(before);
  }

  /* 12-10 00:58 망령 「덱 검색 창」: 카드의 「덱 위 N장에서 찾아 뽑기」 단추(구문 「덱 검색 3」 · 「덱 검색 모두」)를 누르면 그 장수를 그림으로 펴고,
     하나를 고르면 손으로 가져오고 덱을 섞는다. 못 찾았으면 「덱만 섞기」. 무엇을 찾는지(주문 · 책 …)는 카드 글대로 사람이 고른다. */
  /* 찾는 장수가 이만큼까지면 카드를 크게 편다(글이 읽히게). */
  const BIG_SEARCH = 9;

  /* 12-17 10:03 망령 「해봐 그럼」(낡은 지식의 서 · 갖은 수단과 방법 · 최악의 상황에 대비하다): 「조사자 고르기」 뒤의 덱 검색은 고른 조사자의 덱을 편다. */
  function searchSeatOf(effects, target) {
    const pick = effects.findIndex((effect) => effect.op === 'pickSeat');
    const search = effects.findIndex((effect) => effect.op === 'searchDeck');
    return pick >= 0 && pick < search && table().seats[target] ? target : shownSeat(table()).id;
  }

  /* again = 찾기 도중에 창만 다시 펴는 때(맨디 톰슨 — 「찾을 때」 일은 한 번만). */
  function openSearch(code, count, seatId = shownSeat(table()).id, again = false) {
    let goesOn = true;
    if (!again && rules().searchWatched(table(), seatId, count)) {
      change((next) => {
        goesOn = rules().searchFound(next, seatId, count);
      });
    }
    if (!goesOn) {
      dialogs().close();
      return;
    }
    const seat = table().seats[seatId];
    ui.searchSeat = seatId;
    ui.searchCode = code;
    ui.searchCount = count;
    ui.searchTwice = again && ui.searchTwice;
    const shown = count ? Math.min(count, seat.deck.length) : seat.deck.length;
    openDialog('pile', {
      title: '「' + cardOf(code).name + '」 — ' + seat.name + '의 덱 ' + (count ? '맨 위 ' + shown + '장' : '전체') + '에서 찾기',
      codes: seat.deck.slice(0, shown),
      takes: [['searchTake', '뽑고 덱 섞기']],
      note: '카드 글의 조건에 맞는 카드를 골라 주세요. 고르면 손으로 오고 덱을 섞어요.',
      foot: searchFootHtml(code),
      big: shown <= BIG_SEARCH,
    });
  }

  /* 피해 나누기 창(지금 매트에 보이는 조사자의 것). 옮길 때마다 새 모습으로 다시 연다. */
  function openSoak(seatId = ui.soakSeat || shownSeat(table()).id) {
    ui.soakSeat = seatId;
    openDialog('soak', { table: table(), seatId, hitId: ui.soakHit || '' });
  }

  /* 피해 나누기 창이 보여 주는 조사자를 고친다(매트에 보이는 조사자와 다를 수 있다 — 적의 공격을 받은 조사자). */
  function changeSoakSeat(edit) {
    change((next) => edit(next.seats[ui.soakSeat], next));
  }

  /* 멀리건 창: 첫 손을 그림으로 펴고 바꿀 카드를 고른다(누를 때마다 다시 연다). */
  function openMulligan() {
    const seat = shownSeat(table());
    const count = ui.mulliganPicks.length;
    openDialog('pile', {
      title: seat.name + ' — 멀리건(첫 손 바꾸기)',
      codes: seat.hand,
      takes: [['mulliganPick', '바꿀 카드로']],
      marks: ui.mulliganPicks,
      markedLabel: '바꿈 — 취소',
      note: '바꿀 카드를 고른 뒤 「바꾸기」를 눌러 주세요. 고른 만큼 새로 뽑고, 고른 카드는 덱에 섞어요. 한 번만 할 수 있어요.',
      foot:
        '<button class="ghost" data-do="mulliganKeep">그대로 시작</button>' +
        `<button data-do="mulliganGo"${count ? '' : ' disabled'}>고른 ${count}장 바꾸기</button>`,
      big: true,
    });
  }

  function pickMulligan(index) {
    ui.mulliganPicks = ui.mulliganPicks.includes(index) ? ui.mulliganPicks.filter((item) => item !== index) : ui.mulliganPicks.concat(index);
    openMulligan();
  }

  function finishMulligan(picks) {
    changeSeat((seat, next) => {
      rules().mulligan(next, seat, picks);
    });
    ui.mulliganPicks = [];
    dialogs().close();
  }

  /* 12-16 22:27 「조우 덱에서 카드를 찾는 기능이 필요해보여요」 · 22:29 「(조우 덱과 버린 조우 카드 더미에서 구울 적을 하나 찾아 그 카드를 뽑습니다) 이런류가 꽤 많으니까」:
     조우 덱 · 버린 더미(from 'deck' · 'discard' · 'both')를 그림으로 펴서 한 장을 꺼낸다 — 「꺼내 공개」는 뽑은 것처럼(적 출현 · 폭로), 「따로 두기」는 따로 둔 카드로.
     덱(과 함께 찾기)은 이름 차례로 펴서 덱 차례를 숨기고 꺼낸 뒤 섞는다. find = 거를 것(특성 「Ghoul|Geist」 · 「이름」 — 기호 토큰의 찾아 뽑기), 창 머리의 찾기 칸으로 글로도 거른다. */
  const ENC_FIND_FROM = { deck: ['deck'], discard: ['discard'], both: ['deck', 'discard'] };

  function encFindFits(entry, find, word) {
    const card = cardOf(entry.code);
    const anyEnemy = find === '적';
    const traits = find && !anyEnemy && !find.startsWith('「') ? find.split('|') : [];
    const named = find && find.startsWith('「') ? find.slice(1, -1).toLowerCase() : '';
    const traitList = String(card.traits_en || '').split(/\.\s*/);
    const names = (card.name + ' ' + (card.name_en || '') + ' ' + (card.traits || '') + ' ' + (card.traits_en || '')).toLowerCase();
    return (
      (!anyEnemy || card.type_code === 'enemy') &&
      (!traits.length || (card.type_code === 'enemy' && traits.some((trait) => traitList.includes(trait)))) &&
      (!named || names.includes(named)) &&
      (!word || names.includes(word))
    );
  }

  function encFindEntries(current, from, find, query) {
    const word = String(query || '')
      .trim()
      .toLowerCase();
    const entries = ENC_FIND_FROM[from]
      .flatMap((pile) => current.enc[pile].map((code, index) => ({ pile, index, code })))
      .concat(rules().voidEntries(current))
      .filter((entry) => encFindFits(entry, find, word));
    return from === 'discard'
      ? entries.reverse()
      : entries.sort((left, right) => cardOf(left.code).name.localeCompare(cardOf(right.code).name, 'ko'));
  }

  const ENC_FIND_WHERE = { deck: '조우 덱', discard: '조우 버린 더미', both: '조우 덱 · 버린 더미' };

  function openEncounterSearch(from, find = '', query = '') {
    const entries = encFindEntries(table(), from, find, query);
    ui.encFind = { from, find, entries };
    const wanted = find ? ' — ' + view().encounterFindLabel(table(), find) : '';
    openDialog('pile', {
      title: ENC_FIND_WHERE[from] + '에서 찾기' + wanted + ' (' + entries.length + '장)',
      codes: entries.map((entry) => entry.code),
      takes: [
        ['encFindShow', '꺼내 공개'],
        ['encFindAside', '따로 두기'],
        ['encFindMove', '옮기기…'],
      ],
      head: `<input type="search" class="encfind" data-encfind="1" value="${MKH.text.escape(query)}" placeholder="이름 · 특성으로 거르기" aria-label="조우 카드 찾기">`,
      note:
        from === 'discard'
          ? '맨 위(가장 최근에 버린 것)부터예요.'
          : '이름 차례로 보여요(덱 차례는 숨김). 「꺼내 공개」는 뽑은 것처럼(적은 출현 · 재앙은 폭로), 「따로 두기」는 따로 둔 카드로 — 꺼내면 조우 덱을 섞어요.',
      foot: from === 'discard' ? '' : '<button class="ghost" data-do="encounterDo" data-id="shuffle">못 찾았어요 — 덱만 섞기</button>',
      big: entries.length <= BIG_SEARCH,
    });
  }

  /* 찾기 칸에 적으면 창을 다시 그리고 칸으로 돌아온다(글자 끝에 커서). */
  function refilterEncounterSearch(input) {
    const { from, find } = ui.encFind;
    openEncounterSearch(from, find, input.value);
    const again = MKH.dom.byId('roomDialog').querySelector('[data-encfind]');
    if (again) {
      again.focus();
      again.setSelectionRange(again.value.length, again.value.length);
    }
  }

  function takeEncounterCard(shownIndex, where) {
    const { from, entries } = ui.encFind;
    const entry = entries[shownIndex];
    dialogs().close();
    change((next) => rules().takeEncounter(next, actor(next), entry.pile, entry.index, where, from !== 'discard'));
  }

  /* 12-19 정신분석(0레벨) 「뽑거나, 공포 2 치유하고 그대로 덱 위로」: 구문 「덱 검색 대신: 공포 -n」이면 고르지 않는 단추가 하나 더. */
  function searchFootHtml(code) {
    const instead = MKH.auto.searchRule(code, 'searchInstead');
    const helper = rules().searchHelper(table(), ui.searchSeat);
    const more = helper && ui.searchCount && ui.searchCount < table().seats[ui.searchSeat].deck.length;
    return (
      (more ? `<button class="ghost" data-do="searchMore">${MKH.text.escape(helper.name)} — 3장 더 보기</button>` : '') +
      (helper ? `<button class="ghost" data-do="searchTwice">${MKH.text.escape(helper.name)} — 하나 더 고르기</button>` : '') +
      '<button class="ghost" data-do="searchNone">못 찾았어요 — 덱만 섞기</button>' +
      (instead ? `<button class="ghost" data-do="searchInstead">뽑지 않고 공포 ${instead.count} 치유 — 덱 위 그대로</button>` : '')
    );
  }
  /* 12-23 맨디 톰슨(라운드 1회): 3장 더 보거나, 고를 것을 하나 더. */
  function searchMore() {
    change((next) => rules().spendSearchHelp(next, ui.searchSeat, '3장을 더 봐요'));
    openSearch(ui.searchCode, ui.searchCount + 3, ui.searchSeat, true);
  }

  function searchTwice() {
    change((next) => rules().spendSearchHelp(next, ui.searchSeat, '하나를 더 골라요'));
    ui.searchTwice = true;
    openSearch(ui.searchCode, ui.searchCount, ui.searchSeat, true);
  }

  function finishSearch(index) {
    if (ui.searchTwice && index >= 0) {
      ui.searchTwice = false;
      change((next) => rules().takeFromPile(next, next.seats[ui.searchSeat], 'deck', index));
      openSearch(ui.searchCode, ui.searchCount && ui.searchCount - 1, ui.searchSeat, true);
      return;
    }
    const after = MKH.auto.searchRule(ui.searchCode, 'searchAfter');
    change((next) => {
      const seat = next.seats[ui.searchSeat] || shownSeat(next);
      if (index >= 0) {
        rules().takeFromPile(next, seat, 'deck', index);
      }
      rules().shuffleDeck(next, seat);
      if (after) {
        rules().searchHeal(next, seat, after.count);
      }
    });
    nextSearchTurn();
  }
  function searchInstead() {
    const instead = MKH.auto.searchRule(ui.searchCode, 'searchInstead');
    change((next) => rules().searchHeal(next, next.seats[ui.searchSeat] || shownSeat(next), instead ? instead.count : 0));
    nextSearchTurn();
  }
  function nextSearchTurn() {
    dialogs().close();
    const turn = (ui.searchQueue || []).shift();
    if (turn && table().seats[turn.seatId]) {
      openSearch(turn.code, turn.count, turn.seatId);
    }
  }

  /* 12-09 23:00 망령 「무기/주문 공격」: 카드의 행동 능력(구문 「행동 …」) — 대상이 여럿이면 고르고, 하나면 바로 판정을 연다. */
  function pressAct(index) {
    const seat = shownSeat(table());
    const item = focusItem(table());
    const act = MKH.auto.acts(item.code)[index];
    const targets = rules().actTargets(table(), seat, act, item);
    if (!targets.length) {
      MKH.app.status(noActTarget(act));
      return;
    }
    ui.pendingAct = index;
    if (targets.length === 1) {
      runAct(index, targets[0]);
      return;
    }
    openTargets('cardActTarget', item.code, enemyTargets(targets));
  }

  function noActTarget(act) {
    const words = {
      investigate: '장소에 있어야 조사할 수 있어요.',
      evade: '회피는 나와 교전한 적에게만 할 수 있어요 — 지금은 그런 적이 없어요.',
    };
    return words[act.kind] || '교전 중이거나 같은 장소에 있는 적이 없어요.';
  }

  function runAct(index, targetUid) {
    thenDecide(() => {
      changeSeat((seat, next) => rules().pressAct(next, seat, focusItem(next), index, targetUid));
      dialogs().close();
    });
  }

  /* ── 카드 옮기기(12-17 06:57 망령 「조작 자유도도 대폭 개선하고. 수동처리 하려면 이거저거 할 수 있어야지」) ──
     따로 둔 카드 · 승점 더미 · 조우 덱/버린 더미 찾기 · 시나리오 더미 · 판의 적 · 보유 카드 찾기에서 「옮기기…」 → 갈 곳(표 MOVE_DESTS) →
     조사자 · 장소 · 칸이 필요한 곳이면 그것을 고른다(그림 타일 · 판 위). 실행은 state.js moveCard 한 벌. */
  /* 12-17 08:54 탑승물 창: 카드 그림 · 탄 사람 · 운전자, 타기 / 내리기(지금 조작하는 조사자), 옮기기(판 위에서 — 갈 수 있는 곳만 빛남), 시동, 운전자 바꾸기, 치우기. */
  function openVehicle(uid) {
    const current = table();
    const vehicle = rules().vehicleByUid(current, uid);
    if (!vehicle) {
      return;
    }
    const rule = rules().vehicleRule(vehicle);
    const me = actor(current);
    const riding = me && vehicle.riders.includes(me.id);
    const names = vehicle.riders.map((id) => current.seats[id].name + (id === vehicle.driver ? '(운전자)' : ''));
    ui.focus = { reopen: () => openVehicle(uid), vehicle: uid };
    openDialog('sheet', {
      title: '탑승물 — ' + cardOf(vehicle.code).name,
      code: vehicle.code,
      stats: [
        ['탄 사람', vehicle.riders.length + (rule.limit ? ' / ' + rule.limit : '')],
        ['상태', rule.locked ? '달림' : rule.flip ? '멈춤' : '—'],
      ],
      note:
        (names.length ? '탄 사람: ' + names.join(' · ') + '. ' : '아무도 안 탔어요. ') +
        '탄 조사자는 탑승물의 장소에 있고 스스로 움직이지 못해요(타고 내리기는 라운드에 한 번).',
      body: Number(cardOf(vehicle.code).health)
        ? view().trackHtml('hp', 'damage', 'vehicleDamage', '받은 피해 / 체력', vehicle.damage || 0, Number(cardOf(vehicle.code).health))
        : '',
      primary: (me ? [riding ? ['vehicleLeave', '내리기', { primary: true }] : ['vehicleBoard', '타기', { primary: true }]] : [])
        .concat(
          rule.move
            ? [
                [
                  'vehicleMove',
                  '옮기기 — 이어진 ' +
                    (rule.move.trait ? MKH.data.traitName(rule.move.trait) || rule.move.trait : '') +
                    ' 장소로 (행동 1' +
                    (rule.move.drawFirst ? ' · 먼저 조우 카드' : '') +
                    (rule.move.oncePerRound ? ' · 라운드에 한 번' : '') +
                    (rule.move.driver ? ' · 운전자' : '') +
                    ')',
                  { primary: true },
                ],
              ]
            : [],
        )
        .concat(rule.flip ? [['vehicleFlip', rule.locked ? '시동 끄기 (행동 1 · 운전자)' : '시동 켜기 (행동 1 · 운전자)', { primary: true }]] : [])
        .concat(
          MKH.auto.vehicleLaunch(vehicle.code)
            ? [
                [
                  'vehicleLaunch',
                  '발사! — 단서 ' + MKH.auto.vehicleLaunch(vehicle.code).per * current.order.length + ' (모두 모아서) · 신속',
                  { primary: true },
                ],
              ]
            : [],
        )
        .concat(MKH.auto.mineCart(vehicle.code) ? cartButtons(current, vehicle) : []),
      secondary: vehicle.riders
        .filter((id) => id !== vehicle.driver)
        .map((id) => ['vehicleDriver', MKH.text.josa(current.seats[id].name + '을(를) 운전자로'), { id }])
        .concat(me && !riding ? [['vehicleForceBoard', '옮겨 타기 (손으로 — 달리는 중에도)']] : [])
        .concat(riding ? [['vehicleForceLeave', '카드 효과로 내리기 (밀항자 · 끌려 들어가다 — 이번 라운드 다시 못 탐)']] : [])
        .concat([
          ['vehicleMoveFree', '손으로 옮기기 (카드 효과)'],
          ['vehicleRemove', '판에서 치우기'],
        ]),
    });
  }

  /* 12-23 03:42 망령 「ui 등은 개선해두고」: 광차 창의 단추 — 한 칸(닿는 곳 · 탈선이면 그렇다고)과 돌릴 수 있는 쪽(그 장소의 선로가 뻗은 쪽만, 선로가 안 적힌 장소는 넷 다). */
  function cartButtons(current, vehicle) {
    const facing = vehicle.facing || '오른쪽';
    const reach = (way) => {
      const next = rules().cartNextPlace(current, vehicle, way);
      return next ? '「' + MKH.data.placeName(next) + '」' : '이어진 선로 없음';
    };
    const here = rules().placeOf(current, vehicle.at);
    const rails = here ? MKH.auto.rails(here.code) : [];
    return [['vehicleCartStep', '광차 한 칸 — ' + facing + ', ' + reach(facing), { primary: true }]].concat(
      (rails.length ? rails : ['위', '아래', '왼쪽', '오른쪽'])
        .filter((way) => way !== facing)
        .map((way) => ['vehicleFacing', '방향 ' + way + ' — ' + reach(way), { id: way }]),
    );
  }

  function pickVehiclePlace(byHand) {
    const uid = ui.focus.vehicle;
    const vehicle = rules().vehicleByUid(table(), uid);
    const only = byHand
      ? null
      : rules()
          .vehicleTargets(table(), vehicle)
          .map((place) => place.uid);
    pickPlace(
      MKH.text.josa('「' + cardOf(vehicle.code).name + '」을(를) 옮길 장소를 판에서 눌러 주세요.'),
      (next, placeUid) => rules().moveVehicle(next, actor(next) || {}, uid, placeUid, byHand),
      only,
    );
  }

  /* 넘겨주기 창의 고를 것: [칸, 수, 글] — 가진 것보다 많은 줄은 뺀다. */
  const GIVE_AMOUNTS = [
    ['resources', 1, '자원 1'],
    ['resources', 2, '자원 2'],
    ['resources', 3, '자원 3'],
    ['resources', 'all', '자원 모두'],
    ['clues', 1, '단서 1'],
    ['clues', 2, '단서 2'],
    ['clues', 'all', '단서 모두'],
  ];

  const MOVE_DESTS = [
    ['hand', '조사자의 손', 'seat'],
    ['play', '조사자의 플레이 영역', 'seat'],
    ['threat', '조사자의 위협 영역', 'seat'],
    ['seatDeck', '조사자의 덱에 섞기', 'seat'],
    ['seatDeckTop', '조사자의 덱 맨 위', 'seat'],
    ['seatDeckBottom', '조사자의 덱 맨 밑', 'seat'],
    ['seatDiscard', '조사자의 버린 더미', 'seat'],
    ['hollow', '조사자의 공허로 (비플레이)', 'seat'],
    ['spawn', '적으로 판에 출현', 'place', 'enemy'],
    ['turned', '뒷면 적으로 놓기 (전투 1 · 체력 1 · 회피 1 · 피해 1)', 'place'],
    ['attach', '장소에 부착', 'place'],
    ['under', '장소 밑에 뒷면으로', 'place'],
    ['vehicle', '판에 탑승물로 놓기', 'place', 'asset'],
    ['board', '판에 장소로 놓기', 'cell'],
    ['replace', '판의 장소와 바꾸기 (조사자 · 적 · 토큰은 그대로)', 'place', 'location'],
    ['deckTop', '조우 덱 맨 위'],
    ['deckBottom', '조우 덱 맨 밑'],
    ['deckShuffle', '조우 덱에 섞기'],
    ['mixIn', '덱 맨 위 · 맨 밑 몇 장 사이에 섞기…', 'mix'],
    ['discard', '조우 버린 더미'],
    ['aside', '따로 두기'],
    ['pursuit', '추격 영역 (판 밖의 적)', '', 'enemy'],
    ['victory', '승점 더미'],
    ['agendaNext', '주요사건 덱 — 지금 장 다음에 넣기', '', 'agenda'],
    ['agendaSwap', '지금 주요사건과 바꾸기 (원래 장은 따로 두기)', '', 'agenda'],
    ['actNext', '주요목적 덱 — 지금 장 다음에 넣기', '', 'act'],
    ['actSwap', '지금 주요목적과 바꾸기 (원래 장은 따로 두기)', '', 'act'],
    ['agendaAttach', '주요사건에 붙이기'],
    ['actAttach', '주요목적에 붙이기'],
    ['cardAttach', '판의 적 · 조사자 자산에 붙이기', 'host'],
    ['gone', '게임에서 빼기'],
    /* 12-20 15:56 망령 「수동 조작이 불가한 것들」: 시나리오 더미(단서 덱 · 크툴루 덱 · 테켈리리 …)로. 어느 더미인지는 다음 창에서. */
    ['pileTop', '시나리오 더미 맨 위', 'pile'],
    ['pileBottom', '시나리오 더미 맨 밑', 'pile'],
    ['pileShuffle', '시나리오 더미에 섞기', 'pile'],
  ];

  /* 꺼낸 곳과 같은 일이라 고를 까닭이 없는 갈 곳(판의 적 → 출현 · 판의 장소 → 판에 장소로는 「다른 칸으로 옮기기」). */
  const MOVE_SKIP = { enemy: ['spawn'], place: ['board', 'replace'] };

  /* 여러 장을 한꺼번에 못 보내는 갈 곳(칸 하나 · 바꾸기 · 몇 장 사이에 섞기). */
  const ONE_ONLY = ['board', 'replace', 'mixIn', 'agendaSwap', 'actSwap'];

  /* 옮길 카드 이름. 여러 장이면(src.many — 035_piles.js) 「A」 외 n장. */
  function moveName(src) {
    const rest = (src.many || []).length - 1;
    return '「' + cardOf(src.code).name + '」' + (rest > 0 ? ' 외 ' + rest + '장' : '');
  }

  function moveAll(next, src, dest, arg) {
    return src.many ? rules().moveCards(next, src.many, dest, arg) : rules().moveCard(next, src, dest, arg);
  }

  /* 그 종류만 받는 갈 곳은 고른 카드가 모두 그 종류일 때만. */
  function takesMove(src, [dest, , , only]) {
    const cards = src.many || [src];
    return (
      !(MOVE_SKIP[src.from] || []).includes(dest) &&
      (cards.length < 2 || !ONE_ONLY.includes(dest)) &&
      (!only || cards.every((one) => cardOf(one.code).type_code === only))
    );
  }

  function openMove(src) {
    ui.move = src;
    choose(
      MKH.text.josa(moveName(src) + '을(를) 어디로 옮길까요?'),
      'moveTo',
      /* 12-20 16:36 그 종류만 받는 갈 곳(주요사건 덱 · 판에 장소로 · 적으로 출현 …)을 맨 앞에 — 목록이 길어 아래에 묻혔다. */
      MOVE_DESTS.filter((row) => takesMove(src, row))
        .sort((a, b) => Number(Boolean(b[3])) - Number(Boolean(a[3])))
        .map(([dest, label]) => [dest, label]),
      '카드 효과대로 손으로 옮길 때 써요. 옮긴 일은 기록 · 채팅에 남고, 되돌리기로 무를 수 있어요.',
    );
  }

  function moveTo(dest) {
    const src = ui.move;
    const [, label, need] = MOVE_DESTS.find(([key]) => key === dest);
    const name = moveName(src);
    if (need === 'seat') {
      ui.moveDest = dest;
      openTargets('moveSeat', src.code, whoTargets(rules().seatList(table())), { title: label + ' — 누구?' });
    } else if (need === 'place') {
      const ask = dest === 'replace' ? '과(와) 바꿀 판의 장소를 눌러 주세요.' : '을(를) 둘 장소를 판에서 눌러 주세요.';
      /* 12-28 단추를 마구 눌러 본 시험: 판의 장소에 두는 갈 곳(출현 · 뒷면 적 · 부착 · 밑에 · 탑승물)인데 「판 밖에 두기」가 같이 떠서, 누르면 아무 일도 안 됐다 — 판의 장소만 고르게. */
      pickPlace(
        MKH.text.josa(name + ask),
        (next, placeUid) => moveAll(next, src, dest, placeUid),
        table().places.map((place) => place.uid),
      );
    } else if (need === 'host') {
      ui.moveDest = dest;
      openHosts('moveSeat', src.code);
    } else if (need === 'pile') {
      ui.moveDest = dest;
      const names = (table().piles || []).map((pile) => pile.name);
      choose(
        label + ' — 어느 더미?',
        'movePile',
        names.map((pile) => [pile, pileLabel(pile)]).concat(names.includes(NEW_PILE) ? [] : [[NEW_PILE, '새 더미']]),
        '시나리오 더미는 라운드 · 단계 칸 안에 있어요.',
      );
    } else if (need === 'mix') {
      openMixDeck();
    } else if (need === 'cell') {
      pickSlot(MKH.text.josa(name + '을(를) 놓을 칸을 골라 주세요.'), (next, row, col) => rules().moveCard(next, src, dest, [row, col]));
    } else {
      dialogs().close();
      change((next) => moveAll(next, src, dest));
    }
  }

  /* 보유 카드 찾기: 카드 자료 전체(조우 · 플레이어)에서 이름으로 — 「보유 게임에서 찾아 …」 효과 · 무엇이든 손으로 들일 때. */
  const COLLECTION_MAX = 40;

  function openCollection(query = '') {
    const word = query.trim().toLowerCase();
    const pool = word.length < 2 ? [] : (MKH.data.state.encounter || []).concat(MKH.data.deckPool());
    const found = pool
      .filter((card) =>
        ((card.name || '') + ' ' + (card.name_en || '') + ' ' + (card.traits || '') + ' ' + (card.traits_en || '')).toLowerCase().includes(word),
      )
      .slice(0, COLLECTION_MAX);
    ui.collection = found.map((card) => card.code);
    openDialog('pile', {
      title: '보유 카드에서 찾기' + (word ? ' (' + found.length + (found.length === COLLECTION_MAX ? '+' : '') + '장)' : ''),
      codes: ui.collection,
      takes: [['collectionMove', '옮기기…']],
      head: `<input type="search" class="encfind" data-colfind="1" value="${MKH.text.escape(query)}" placeholder="카드 이름 · 특성(한국어 · 영어) 두 글자부터" aria-label="보유 카드 찾기">`,
      note: '탁자에 없는 카드를 새로 들여요(「보유 게임에서 찾아 …」). 탁자에 이미 있는 카드는 그 자리에서 옮겨 주세요.',
      empty: word.length > 1 ? '그런 카드가 없어요.' : '찾을 카드의 이름을 적어 주세요.',
      big: found.length <= BIG_SEARCH,
    });
  }

  /* 12-23 변신(11076): 보유한 조사자 카드 전체에서 이름 · 직업 · 특성으로 찾아 바꾸기. */
  function openSwapAny(query = '') {
    const word = query.trim().toLowerCase();
    const mine = shownSeat(table()).code;
    const words = (card) => [card.name, card.name_en, card.traits, card.traits_en, card.subname].join(' ').toLowerCase();
    const found = (MKH.data.state.player || []).filter(
      (card) => card.type_code === 'investigator' && !card.hidden && card.code !== mine && word.length > 1 && words(card).includes(word),
    );
    ui.swapCodes = found.slice(0, COLLECTION_MAX).map((card) => card.code);
    openDialog('pile', {
      title: '다른 조사자의 앞면 고르기' + (word.length > 1 ? ' (' + ui.swapCodes.length + '장)' : ''),
      codes: ui.swapCodes,
      takes: [['swapTo', '이 카드로']],
      head: `<input type="search" class="encfind" data-swapfind="1" value="${MKH.text.escape(query)}" placeholder="조사자 이름 · 특성(한국어 · 영어) 두 글자부터" aria-label="조사자 찾기">`,
      note: '능력치 · 특성 · 능력 · 고대 표식이 고른 카드를 따라요. 덱 메뉴의 「조사자 카드 바꾸기」로 되돌릴 수 있어요.',
      empty: word.length > 1 ? '그런 조사자가 없어요.' : '바꿀 조사자의 이름을 적어 주세요.',
      big: found.length <= BIG_SEARCH,
    });
  }

  /* 카드 효과가 여는 창(state effectOpenTool) — 누른 사람의 화면에만. */
  const TOOLS = { swap: () => openSwapAny(''), collection: (tool) => openCollection(tool.query) };

  function openTool(tool) {
    ui.shown = tool.seat;
    TOOLS[tool.tool](tool);
  }

  function refilterCollection(input) {
    const key = input.dataset.swapfind ? 'data-swapfind' : 'data-colfind';
    (input.dataset.swapfind ? openSwapAny : openCollection)(input.value);
    const again = MKH.dom.byId('roomDialog').querySelector('[' + key + ']');
    if (again) {
      again.focus();
      again.setSelectionRange(again.value.length, again.value.length);
    }
  }

  /* 주요사건 · 주요목적을 그 장으로 바로(뒷면 일 없이). */
  function openJump(deckName) {
    const deck = table()[deckName];
    ui.jumpDeck = deckName;
    choose(
      (rules().isAgendaDeck(deckName) ? '주요사건' : '주요목적') + ' — 어느 장으로 바로 갈까요?',
      'threadJump',
      deck.codes.map((code, at) => [String(at), at + 1 + '. ' + cardOf(code).name + (at === deck.at ? ' (지금)' : '')]),
      '「agenda 2a 로 곧바로(1b 처리 없이)」 같은 글이나 잘못 넘긴 것을 고칠 때 — 뒷면 일 · 파멸 넘김은 하지 않아요.',
    );
  }

  /* 12-17 05:40 망령 「특정 특성 범위의 약점을 무작위로 찾아서 플레이어 손에 집어넣는 (+ 이후 아예 시트에 있는 덱에 쳐넣는) 기능」:
     덱 메뉴 → 특성 → 손 · 덱. 기본 약점에 많은 특성만 표 WEAKNESS_TRAITS 로(영어 — 카드 자료의 특성과 맞춘다). */
  const WEAKNESS_TRAITS = [
    ['Madness', '정신 이상'],
    ['Injury', '부상'],
    ['Flaw', '결점'],
    ['Pact', '계약'],
    ['Curse', '저주'],
    ['Monster', '괴물'],
    ['Humanoid', '인간형'],
    ['Omen', '징조'],
  ];

  function chooseWeaknessTrait() {
    const known = new Map(MKH.data.traits().map((entry) => [entry.en, entry.ko]));
    choose(
      '어떤 특성의 기본 약점을 넣을까요?',
      'weakTrait',
      WEAKNESS_TRAITS.map(([en, ko]) => [en, (known.get(en) || ko) + ' (' + en + ')']).concat([[rules().ANY_TRAIT, '아무 기본 약점']]),
      '조건이 붙은 약점(여럿이서만 등)과 이미 가진 약점은 빼고 무작위로 하나 — 넣은 약점은 끝내기 창의 「얻은 카드」에 들어가요.',
    );
  }

  function choose(title, action, items, note) {
    openDialog('choose', { title, action, items, note });
  }

  /* 12-20 손 조작 빈 곳: 「조우 덱 맨 위 n장을 본다(순서를 바꿔 되돌린다 · 하나를 버린다)」 — 덱 전체를 펴는 찾기 창 말고 위에서부터 그 장수만.
     맨 위로 · 맨 밑으로 · 버리기를 누를 때마다 다시 그린다(맨 위로를 차례대로 누르면 마지막에 누른 것이 맨 위). */
  const GLORIA_ROOM = 3;

  function openEncTop(count) {
    /* 12-23 글로리아 골드버그: 볼 때 한 장 더 보고, 하나를 자기 밑에(3장까지) 놓을 수 있다. */
    const looker = shownSeat(table());
    const deeper = rules().looksDeeper(table(), looker);
    ui.encTop = count;
    const codes = table().enc.deck.slice(0, count + deeper);
    openDialog('pile', {
      title: '조우 덱 — 맨 위 ' + codes.length + '장 (왼쪽이 맨 위)',
      codes,
      takes: codes.length
        ? [
            ['encTopTo', '맨 위로', 'deckTop'],
            ['encTopTo', '맨 밑으로', 'deckBottom'],
            ['encTopTo', '버리기', 'discard'],
            ['encTopMove', '옮기기…'],
          ].concat(deeper && rules().underOf(looker).length < GLORIA_ROOM ? [['encTopUnder', looker.name + ' 밑에']] : [])
        : [],
      note: '본 카드는 채팅 기록에 이름이 남아요. 다 봤으면 창을 닫으면 그대로 둬요.',
    });
  }

  /* 12-20 16:24 조사자 카드 바꾸기: 시나리오가 주는 조사자 카드(조우 자료의 investigator — 이스인의 육신 · 기억을 잃은 넷 · 산산이 조각난 자아),
     같은 이름의 다른 판(평행 · 다시 나온 판), 처음 카드. 고르면 능력치 · 체력 · 정신력 · 고대 표식이 그 카드를 따른다(state swapInvestigator). */
  function openSwap(seat) {
    const name = (MKH.data.card(seat.origCode || seat.code) || {}).name_en;
    const story = (MKH.data.state.encounter || []).filter((card) => card.type_code === 'investigator');
    const twins = (MKH.data.state.player || []).filter((card) => card.type_code === 'investigator' && !card.hidden && name && card.name_en === name);
    const codes = [seat.origCode]
      .concat(
        story.map((card) => card.code),
        twins.map((card) => card.code),
      )
      .filter((code, index, all) => code && code !== seat.code && all.indexOf(code) === index);
    ui.swapCodes = codes;
    openPile(
      seat.name + ' — 조사자 카드 바꾸기',
      codes,
      [['swapTo', '이 카드로']],
      '능력치 · 체력 · 정신력 · 고대 표식 · 조사자 능력이 고른 카드를 따라요. 피해 · 공포 · 손 · 덱은 그대로예요.' +
        (seat.origCode ? ' 맨 앞이 처음 카드예요.' : ''),
    );
  }

  function openPile(title, codes, takes, note) {
    openDialog('pile', { title, codes, takes, note });
  }

  /* ── 조각 045_atlas.js — 진홍색 열쇠의 세계지도: 도시 고르기 · 여행(시간 · 상태 보고서) · 닿은 곳에서 할 일 ── */
  /* 12-23 02:01 망령 「진홍빛 열쇠 세계지도 탐사랑 게임 진행 북, 그리고 날짜 처리, 그에 관련된 시나리오 처리 되있어?」 · 02:10 「ui도 이쁘게 잘 해놓고」:
     판 위 칸(table.atlas = { run, pick, extra, stamp }) — 막간 칸처럼 모두에게 같이 보이고 누구나 고른다. 그리기는 js/atlas.js · room/dialogs.js atlasBoardHtml.
     「여행하기」는 막간 「여행하는 동안…」(data/story/tskc.json travelling)을 걷는다: 시간을 적고, 넘어선 상태 보고서를 읽고, 진행 기록에 여행 하나로 남긴다. */
  const atlas = () => MKH.atlas;
  const TRAVEL_SCENE = 'travelling';
  /* 한 일 · 기록에서 읽은 것뿐이면 사람이 읽을 것이 없다. */
  const QUIET_NODES = ['did', 'facts'];

  /* 이 탁자의 진행이 진홍색 열쇠인가(그 사이에 낀 외전도). */
  const onAtlas = () => Boolean(table()) && MKH.campaign.campaignHere(MKH.store.get('campaigns', liveRun()), table().scen) === atlas().CAMP;

  async function openAtlas() {
    ui.opened = true;
    try {
      await Promise.all([atlas().load(), story().load(atlas().FOLDER), MKH.logbook.load(), MKH.store.load()]);
    } catch (error) {
      MKH.app.status('세계지도 자료를 받지 못했어요: ' + error.message);
      return;
    }
    dialogs().close();
    const run = liveRun() || dialogs().finishPick.run || (MKH.store.list('campaigns')[0] || {}).id || '';
    change((next) => {
      next.interlude = undefined;
      next.atlas = { run, pick: '', extra: 0, stamp: 0 };
    });
    lookAtAtlas();
  }

  /* 휴대폰 폭에서는 판이 아래에 있어 연 사람의 화면을 지도로. */
  function lookAtAtlas() {
    const board = root().querySelector('.interboard');
    if (board) {
      board.scrollIntoView({ block: 'start' });
    }
  }

  const changeAtlas = (more) => change((next) => (next.atlas = Object.assign({}, next.atlas, more)));

  /* 다른 사람이 여행 · 손 고치기를 적으면(stamp) 이 화면도 진행을 다시 받는다. */
  function followAtlas(stamp) {
    if (stamp && ui.atlasStamp !== stamp) {
      ui.atlasStamp = stamp;
      MKH.store.load().then(show, () => {});
    }
  }

  function atlasBoard(current) {
    const open = current.atlas;
    if (!open) {
      return '';
    }
    const data = story().ready(atlas().FOLDER);
    if (!data || !atlas().ready()) {
      Promise.all([atlas().load(), story().load(atlas().FOLDER)]).then(show, () => MKH.app.status('세계지도 자료를 받지 못했어요.'));
      return dialogs().atlasWaitHtml();
    }
    followAtlas(open.stamp);
    return dialogs().atlasBoardHtml(open, MKH.store.get('campaigns', open.run), data, Boolean(ui.atlasFix));
  }

  /* 「여행하기」: 걷는 막간의 trip = { from, to, by, n } — by 는 길의 시간 + 외전에 드는 시간. */
  function atlasGo() {
    const open = table().atlas;
    const run = MKH.store.get('campaigns', open.run);
    const state = atlas().stateOf(run);
    const { cost } = atlas().routes(state)[open.pick];
    const trip = { from: state.here, to: open.pick, by: cost + (open.extra || 0), n: state.trips.length + 1 };
    const names = [trip.from, trip.to].map((id) => atlas().place(id).name);
    const interlude = {
      id: TRAVEL_SCENE,
      folder: atlas().FOLDER,
      name: `여행 — ${names[0]} → ${names[1]} (시간 ${trip.by})`,
      before: [],
      run: open.run,
      answers: {},
      done: false,
      trip,
    };
    const walk = walkInterlude(Object.assign({}, table(), { interlude }), story().ready(atlas().FOLDER));
    /* 읽을 상태 보고서가 없으면 바로 적고 닿는다. */
    if (walk.nodes.every((node) => QUIET_NODES.includes(node.kind))) {
      writeTrip(interlude, walk);
      return;
    }
    change((next) => (next.interlude = interlude));
    lookAtAtlas();
  }

  async function writeTrip(interlude, walk) {
    await writeStory(interlude, interlude.run, walk);
    dialogs().close();
    if (dialogs().finishPick.done) {
      ui.atlasStamp = Date.now();
      change((next) => {
        next.interlude = undefined;
        next.atlas = { run: interlude.run, pick: '', extra: 0, stamp: ui.atlasStamp };
      });
      lookAtAtlas();
    }
  }

  /* 손으로 고치기(시간 ± · 지금 있는 곳 · 들른 곳 · 허가) — 기록지와 같은 길로 모았다가 올린다. */
  function atlasEdit(edit) {
    queueBook(table().atlas.run, edit);
    show();
  }

  const ATLAS_ACTIONS = {
    atlasOpen: openAtlas,
    atlasClose: () => change((next) => (next.atlas = undefined)),
    atlasPick: (data) => {
      changeAtlas({ pick: table().atlas.pick === data.id ? '' : data.id, extra: 0 });
      root().querySelector('.atplace').scrollIntoView({ block: 'nearest' });
    },
    atlasExtra: (data) => changeAtlas({ extra: Math.max(0, (table().atlas.extra || 0) + Number(data.by)) }),
    atlasGo,
    atlasFix: () => {
      ui.atlasFix = !ui.atlasFix;
      show();
    },
    atlasTime: (data) =>
      atlasEdit((run) => {
        run.book = run.book || {};
        const book = (run.book[atlas().CAMP] = run.book[atlas().CAMP] || {});
        book.time = Math.max(0, (Number(book.time) || 0) + Number(data.by));
      }),
    atlasMark: (data) => atlasEdit((run) => atlas().edit(run, data.what, data.id)),
    /* 외전 도시에 닿았을 때: 펴기 창을 외전 이름 찾기로. */
    atlasSide: () => {
      Object.assign(dialogs().setupPick, { ref: '', query: '', run: table().atlas.run });
      openSetup();
    },
  };

  /* ── 조각 04_flow.js — 판 위 고르기 · 뒷면 창 · 결정 · 펴기 · 끝내기 · 막간 ── */
  /* 12-09 09:19 망령 「판정은 … 저 판정 ui 에서 한 번에 보고 설정해서 굴릴 수 있게」 → 09:20 「아 아니네 판정 칸이 있긴 있어야겠다」 · 「판정 자체는 냅두되 저 판정 ui 만 개선하고」:
     「판정」을 누르면 종류를 고르는 창은 그대로 뜨고, 판정 띠 안에서도 종류 딱지로 바로 바꿀 수 있다(room/testview.js kindsHtml). 이미 판정 중이면 띠로 데려간다. */
  function openTestMenu() {
    const seat = actor(table());
    if (!seat) {
      return;
    }
    if (table().test) {
      root().querySelector('.rtest').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      return;
    }
    openDialog('testMenu', { table: table(), seatId: seat.id, canSeeHand: canSeeHand(seat) });
  }

  /* 빈 칸 고르기를 시작한다. done(next, row, col) 이 고른 칸으로 탁자를 고친다. */
  /* 12-09 09:22 망령 (장소 이름 목록 창) 「이런 건 이미지를 띄워주던지 아님 걍 보드 클릭해서 배치할 수 있게 하면 되잖아」:
     장소를 고르는 일은 이름 목록 대신 판에서 그 장소를 누른다. done(next, 장소 uid — 「판 밖」이면 빈 글). */
  /* 12-17 02:13 망령 (출현 장소 그림 타일 창) 「맵 연결 구조를 알아먹을 수 없으니 … 이미 나와있는 맵에서 버튼 누르라고」: only 를 주면 그 장소들만 빛나고 그것만 눌린다(판 밖에 두기 없음). */
  function pickPlace(hint, done, only = null) {
    ui.placePick = { hint, done, only };
    dialogs().close();
    show();
    lookAtBoard();
  }

  /* 고르기를 시작하면 맵이 보이게 — 휴대폰에서는 현황판 아래에 있어 넘겨야 보였다. */
  function lookAtBoard() {
    root().querySelector('.felt').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function finishPlacePick(placeUid) {
    const only = ui.placePick.only;
    if (only && !only.includes(placeUid)) {
      return;
    }
    const { done, asked } = ui.placePick;
    ui.placePick = null;
    if (asked) {
      show();
      takeTargetPlace(asked, placeUid);
      return;
    }
    change((next) => done(next, placeUid));
  }

  function pickSlot(hint, done, cells = null) {
    ui.pick = { hint, done, cells };
    dialogs().close();
    show();
    keepSight();
    lookAtBoard();
  }

  /* 장소 하나를 다른 칸으로: 빈 칸을 누르면 그 칸으로, 다른 장소를 누르면 자리 맞바꾸기(12-23 22:17). */
  function pickPlaceCell(uid) {
    pickSlot(
      '「' + MKH.data.placeName(rules().placeOf(table(), uid)) + '」을(를) 옮길 칸을 골라 주세요. 다른 장소를 누르면 자리를 맞바꿔요.',
      (next, row, col) => {
        Object.assign(rules().placeOf(next, uid), { row, col });
      },
    );
    ui.pick.swap = uid;
  }

  /* 판의 장소를 눌렀을 때: 고르는 중이면 그 답, 「장소 옮기기」를 켰으면 옮길 칸 고르기, 아니면 장소 창. */
  function pressPlace(uid) {
    const moving = ui.pick && ui.pick.swap;
    if (moving) {
      ui.pick = null;
      change((next) => rules().swapPlacesByHand(next, moving, uid));
      show();
    } else if (ui.placePick) {
      finishPlacePick(uid);
    } else if (ui.movePlaces && !ui.pick) {
      pickPlaceCell(uid);
    } else {
      openPlace(uid);
    }
  }

  /* 칸 고르기 중엔 판이 한 칸 오른쪽 아래로 밀려 그려진다(drawSlots) — 좁은 화면에서 보던 자리가 그대로 보이게 그만큼 넘긴다. */
  function keepSight() {
    const felt = root().querySelector('.felt');
    const zoom = Number(felt.querySelector('.mapbox').style.zoom) || 1;
    if (table().places.length) {
      felt.scrollBy(MKH.locmap.CELL.width * zoom, MKH.locmap.CELL.height * zoom);
    }
  }

  /* 판 위(빈 칸)의 은폐 카드 고르기 — 그림자 속 장소. done(next, 고른 카드 id). */
  function pickMini(hint, ids, done) {
    ui.miniPick = { hint, ids, done };
    dialogs().close();
    show();
    lookAtBoard();
  }

  function finishMiniPick(id) {
    const { ids, done } = ui.miniPick;
    if (ids.includes(id)) {
      ui.miniPick = null;
      thenDecide(() => change((next) => done(next, id)));
    }
  }

  /* 12-09 시트의 초상 · 스탠딩 · 표정을 바꿔도 이미 앉은 조사자는 옛 그림 그대로였다(「다시 펴기」는 덱과 손까지 새로 편다) —
     시트를 다시 받을 때 앉아 있는 조사자의 초상과 화자(스탠딩 · 표정)만 새 그림으로 맞춘다. 덱 · 손 · 수치는 건드리지 않는다. */
  function refreshSeatArt() {
    const seated = MKH.store.list('sheets').filter((sheet) => table().seats[sheet.id]);
    const stale = seated.filter((sheet) => sheet.portrait && table().seats[sheet.id].portrait !== sheet.portrait);
    if (stale.length) {
      change((next) => stale.forEach((sheet) => (next.seats[sheet.id].portrait = sheet.portrait)));
    }
    if (seated.length) {
      host().putSpeakers(seated);
    }
  }

  async function openSeatAdd() {
    await MKH.store.load();
    refreshSeatArt();
    const items = MKH.store.list('sheets').map((sheet) => ({ id: sheet.id, sheet }));
    openTargets('seatAdd', '', items, {
      title: '조사자 불러오기',
      hint: '세션 노트의 시트를 지금 다시 받았어요(앉아 있는 조사자의 그림도 새로 맞췄어요). 이미 앉은 조사자를 고르면 덱과 손을 새로 펴요.',
    });
  }

  /* 이 브라우저에 기억하는 켜고 끄는 것들(방에 쓰지 않는다 — 사람마다 다르게). 기억하지 못하면 이 화면에서만(ui.switches).
     12-15 15:17 망령 「혼돈 주머니는 접어둘 수 있게」 · 16:35 「빈 슬롯은 보드에서 숨김처리 … 체크」(기본은 숨김) · 17:01 「조사자 현황판 … 접었다 폈다」. */
  const SWITCHES = { bagFold: 'mkh.room.bagFold', emptySlots: 'mkh.room.emptySlots', seatsFold: 'mkh.room.seatsFold' };

  function switchOn(name) {
    try {
      return localStorage.getItem(SWITCHES[name]) === '1';
    } catch (error) {
      return Boolean(ui.switches[name]);
    }
  }

  function flipSwitch(name) {
    ui.switches[name] = !switchOn(name);
    try {
      localStorage.setItem(SWITCHES[name], ui.switches[name] ? '1' : '0');
    } catch (error) {
      /* 기억하지 못하면 이 화면에서만. */
    }
    show();
  }

  /* 12-15 망령 「시작할 때 캠페인 가이드도 안 띄워주고」 · 「캠페인 가이드는 어디서 보지?」: 캠페인 안내 창(라운드 칸의 「캠페인 안내」).
     자료는 묶음마다 한 파일이라 열 때 받는다(room/story.js). 탁자를 펴면 모두의 화면에 한 번 저절로 뜬다(table.opened 를 이 브라우저에 적어 둔다). */
  const GUIDE_SEEN_KEY = 'mkh.room.guide';

  /* 이 탁자의 안내 자료 { own(오리지널의 줄) | data, scene } — 없으면 null. */
  async function guideOf(current) {
    const own = MKH.roomscene.customGuide(current.scen);
    if (own) {
      return own.length ? { own } : null;
    }
    const { folder } = await story().placeOf(current.ref);
    const data = folder ? await story().load(folder) : null;
    const scene = data && story().sceneOf(data, current, MKH.store.get('campaigns', current.run));
    return scene ? { data, scene } : null;
  }

  async function openGuide(quiet) {
    const current = table();
    const found = await guideOf(current).catch(() => null);
    if (found) {
      openDialog('guide', Object.assign({ table: table() }, found));
    } else if (!quiet) {
      MKH.app.status('이 시나리오는 캠페인 안내 자료가 없어요(자료에 없는 묶음 — 오리지널이면 제작 화면 「④ 도입 · 결말」에 적어요).');
    }
  }

  /* 1부 · 2부처럼 한 참조 카드로 여러 번 하는 시나리오에서 지금 하는 장면을 바꾼다. 준비의 답은 장면마다 다르니 비운다. */
  function partPick({ id }) {
    const kind = dialogs().openKind();
    change((next) => Object.assign(next, { part: id, prep: null }));
    return kind === 'finish' ? openFinish() : openGuide(true);
  }

  /* 캠페인 안내 창의 「진행에 적기」: 준비에서 생긴 일을 진행 기록 「막간:prep:<장면>」에 적고, 카드 · 외상은 이 탁자의 조사자에게도 넣는다. */
  async function prepWrite() {
    const { data, scene } = (await guideOf(table())) || {};
    if (!scene) {
      return;
    }
    const pick = dialogs().finishPick;
    const interlude = { id: 'prep:' + scene, name: '준비 — ' + table().name };
    const walk = story().walkPrep(table(), data, scene);
    await writeStory(interlude, table().run, Object.assign({}, walk, { lines: walk.writes }));
    if (pick.done) {
      change((next) => {
        next.prep = Object.assign({}, next.prep, { written: scene });
        rules().takePrep(next, pick.seats);
      });
      openGuide(true);
    }
  }

  /* 12-17 02:39 망령 「라운드 시작시에 강제로 가설 고르게 창 띄우기」: 아직 안 고른 고르기 창(state.js buttonAsks)이 있으면 그 카드 주인의 화면에 한 번 띄운다.
     그 창을 만든 조작을 한 화면에도(주인이 자리에 없을 때 — ui.askFresh). 닫으면 판 위 띠 「고를 것이 있어요」에서 다시 연다. */
  /* 12-17 05:09 ~ 05:38 (팀원 제보 · 망령): 주요사건 · 주요목적을 넘기면(손으로든 파멸이 차서 저절로든) 모두의 화면에 넘긴 카드의 뒷면 창을 한 번 —
     자동화한 일은 기록에, 못 한 일은 이 창의 글대로 손으로. 다른 창이 열려 있으면 그 창을 닫을 때(dialogClose → offerAsk). 본 것은 이 브라우저에 적어 둔다. */
  const FLIP_SEEN_KEY = 'mkh.room.flipSeen';

  function offerFlipShow(current) {
    const shown = current.flipShow;
    if (!shown || dialogs().isOpen() || localStorage.getItem(FLIP_SEEN_KEY) === shown.stamp) {
      return false;
    }
    localStorage.setItem(FLIP_SEEN_KEY, shown.stamp);
    openFlipShow();
    return true;
  }

  /* 12-23 00:40 망령 「폭로를 우측 채팅창으로만 처리하고 안 보여줘서」: 방금 공개한 카드들의 폭로 창 — 뽑은 조사자의 화면과 조작한 화면에 한 번.
     다른 화면에는 조우 덱 칸의 공개한 줄에 흐린 카드로 남아 누르면 같은 창이 뜬다. */
  const REVEAL_SEEN_KEY = 'mkh.room.revealSeen';

  function offerReveals(current) {
    const shown = current.revealShow;
    const mine = shown && (ui.revealHere === shown.stamp || shown.cards.some((card) => card.seat === host().seatId()));
    if (!mine || dialogs().isOpen() || localStorage.getItem(REVEAL_SEEN_KEY) === shown.stamp) {
      return false;
    }
    localStorage.setItem(REVEAL_SEEN_KEY, shown.stamp);
    openReveals();
    return true;
  }

  function openReveals() {
    const current = table();
    if (current.revealShow) {
      openDialog('reveals', {
        cards: current.revealShow.cards.map((card) => Object.assign({ who: (current.seats[card.seat] || {}).name || '' }, card)),
      });
    }
  }

  function revealsOpen() {
    return dialogs().isOpen() && dialogs().openKind() === 'reveals';
  }

  /* 폭로 창이 떠 있으면 그 뒤에 열 창(결정 · 고르는 폭로 · 피해 나누기)은 닫은 다음에 차례로 연다. */
  function afterReveals(open) {
    if (revealsOpen()) {
      ui.afterReveals = (ui.afterReveals || []).concat(open);
    } else {
      open();
    }
  }

  /* 창을 닫은 뒤: 미뤄 둔 창이 있으면 그것부터, 없으면 이 화면이 답할 것(고르기 · 뒷면 창)을. */
  function afterClose() {
    const [next, ...rest] = ui.afterReveals || [];
    ui.afterReveals = rest;
    if (next) {
      next();
    } else if (table()) {
      offerAsk(table());
    }
  }

  function openFlipShow() {
    const current = table();
    const shown = current.flipShow;
    if (!shown) {
      return;
    }
    const agenda = rules().isAgendaDeck(shown.deck);
    const deck = current[shown.deck];
    const now = deck.done ? '' : deck.codes[deck.at];
    const card = cardOf(shown.code);
    const choosing = current.flipChoice === shown.code;
    const branching = current.flipBranch && current.flipBranch.code === shown.code;
    ui.focus = { reopen: openFlipShow };
    openDialog('sheet', {
      title: (agenda ? '주요사건' : '주요목적') + '을 넘겼어요 — 「' + card.name + '」 뒷면' + (card.back_name ? ' 「' + card.back_name + '」' : ''),
      code: shown.code,
      textSide: 'back',
      art: `<div class="tcard sideways" data-wide="1" data-code="${MKH.text.escape(shown.code)}">${MKH.locmap.sprite(shown.code, { back: true, big: true })}</div>`,
      note:
        '탁자가 한 일은 기록 · 「자동 처리」 띠에 있어요. 글이 한국어 자료에 없으면 그림에서 읽어 주세요 — 자동으로 못 한 일은 뒷면 글대로 손으로 해요.' +
        (now ? ' 새 ' + (agenda ? '주요사건' : '주요목적') + ': 「' + cardOf(now).name + '」.' : ''),
      body: branchBodyHtml(current, shown.code),
      primary: (choosing ? [['flipOpen', '뒷면에서 고르기', { id: shown.code, primary: true }]] : [])
        .concat(branchButtons(current, shown.code))
        .concat(deck.fork ? [['forkOpen', '다음 장 고르기', { id: shown.deck, primary: !choosing && !branching }]] : [])
        .concat(now ? [['threadOpen', '새 ' + (agenda ? '주요사건' : '주요목적') + ' 보기', { id: shown.deck }]] : []),
      secondary: [['zoomBack', '뒷면 크게 보기', { id: shown.code }]],
    });
  }

  /* 12-17 08:19 망령 「자동화 할만한건 하자」: 기록지를 보고 갈리는 뒷면(table.flipBranch) — 물음 · 진행의 기록지 줄 · 답 단추. 탁자는 고르지 않는다. */
  function pendingBranches(current, code) {
    const done = current.branchDone || [];
    return MKH.auto
      .flipBranches(code)
      .map((branch, index) => Object.assign({ index }, branch))
      .filter((branch) => !done.includes(code + ':' + branch.index));
  }

  function branchButtons(current, code) {
    if (!current.flipBranch || current.flipBranch.code !== code) {
      return [];
    }
    return pendingBranches(current, code).flatMap((branch) =>
      rules()
        .openAnswers(current, code, branch.index)
        .map((at) => ['flipBranch', branch.options[at].label, { id: code, by: branch.index + ':' + at, primary: true }]),
    );
  }

  function branchBodyHtml(current, code) {
    const branches = current.flipBranch && current.flipBranch.code === code ? pendingBranches(current, code) : [];
    if (!branches.length) {
      return '';
    }
    const run = current.run ? MKH.store.get('campaigns', current.run) : null;
    const logged = MKH.campaign.loggedLines(run, current.scen);
    const escape = MKH.text.escape;
    return (
      branches.map((branch) => `<p class="branchq"><b>${escape(branch.question)}</b></p>`).join('') +
      (logged.length
        ? `<details class="branchlog"><summary>진행 기록지에 적힌 줄 ${logged.length}개</summary><ul>${logged
            .map((line) => `<li>${escape(line)}</li>`)
            .join('')}</ul></details>`
        : '<p class="hint">이어 둔 진행의 기록지 줄이 없어요 — 세션 노트의 캠페인 기록지를 보고 답해 주세요.</p>')
    );
  }

  const BRANCH_SEEN_KEY = 'mkh.room.branchSeen';

  function openFlipBranch() {
    const current = table();
    const code = current.flipBranch && current.flipBranch.code;
    if (!code) {
      return;
    }
    ui.focus = { reopen: openFlipBranch };
    openDialog('sheet', {
      title: '「' + cardOf(code).name + '」 뒷면 — 기록지를 보고 답해요',
      code,
      textSide: 'back',
      art: `<div class="tcard sideways" data-wide="1" data-code="${MKH.text.escape(code)}">${MKH.locmap.sprite(code, { back: true, big: true })}</div>`,
      body: branchBodyHtml(current, code),
      primary: branchButtons(current, code),
      secondary: [['zoomBack', '뒷면 크게 보기', { id: code }]],
    });
  }

  function offerFlipBranch(current) {
    const branch = current.flipBranch;
    if (!branch || dialogs().isOpen() || localStorage.getItem(BRANCH_SEEN_KEY) === branch.stamp) {
      return false;
    }
    localStorage.setItem(BRANCH_SEEN_KEY, branch.stamp);
    openFlipBranch();
    return true;
  }

  /* 12-17 09:27 쓰러지면 뒤집는 적: 다른 면 카드 창을 모두에게 한 번(이 브라우저에 본 것을 적어 둔다). */
  const BACK_SEEN_KEY = 'mkh.room.backSeen';

  /* 12-17 11:43 망령 「해」(이야기 카드): 뒷면 창에 그 이야기 카드 줄의 일을 하는 단추 — 「뒷면 글대로 처리」 + 고르는 「주요목적 넘기기」. ctx 는 ui.story 에. */
  const STORY_WORDS = { '승점 더미로': '승점 더미로', '붙은 카드 버리기': '붙은 카드 버리기', '모두 옮기기': '모두 옮기기' };

  function storyButtons(ctx) {
    const steps = MKH.auto.storySteps(ctx.story);
    ui.story = ctx;
    const doing = steps.filter((step) => step !== '주요목적 넘길 수 있음');
    /* 일이 길면(결정 · 조건) 단추에는 이름만 — 글은 창에 같이 보인다. */
    const words = doing.map((step) => STORY_WORDS[step.split(' ').slice(0, 2).join(' ')]);
    const label = (ctx.story === ctx.front ? '글대로 처리' : '뒷면 글대로 처리') + (words.every(Boolean) ? ' — ' + words.join(' · ') : '');
    return (doing.length ? [['storyDo', label, { primary: true }]] : []).concat(
      steps.includes('주요목적 넘길 수 있음') ? [['advance', '주요목적 넘기기 (넘기기로 했다면)', { id: 'act' }]] : [],
    );
  }

  /* 장소 카드의 뒷면이 이야기 카드면 그 번호(장막이 아닌 것 — 장막은 「장막 걷기」로). */
  function placeStory(place) {
    const back = cardOf(place.code).back_link;
    return back && cardOf(back).type_code === 'story' ? back : '';
  }

  function openPlaceStory(uid) {
    const place = rules().placeOf(table(), uid);
    const story = placeStory(place);
    openDialog('sheet', {
      title: '「' + MKH.data.placeName(place) + '」 뒷면 — 「' + cardOf(story).name + '」',
      code: place.code,
      textSide: 'back',
      artBack: true,
      note: '뒷면 글대로 해 주세요. 단추는 꼴이 정해진 일만 해요.',
      secondary: storyButtons({ story, place: uid, front: place.code }).concat([['zoomBack', '뒷면 크게 보기', { id: place.code }]]),
    });
  }

  function backShowTitle(shown) {
    if (shown.drawn) {
      return '이야기 — 「' + cardOf(shown.code).name + '」';
    }
    const what = shown.turned ? '뒤집었어요' : '쓰러뜨렸어요';
    return MKH.text.josa('「' + cardOf(shown.from).name + '」을(를) ' + what + ' — 다른 면 「' + cardOf(shown.code).name + '」');
  }

  /* 12-23 22:03 망령 「알림만 띄우는 요소 더 자동화」: 「다른 면을 살펴본다」 — 글과 그림만 펴고 처리 단추는 두지 않는다. */
  function openLookedFace(shown) {
    const linked = shown.code !== shown.from;
    openDialog('sheet', {
      title: '「' + cardOf(shown.from).name + '」의 다른 면' + (linked ? ' — 「' + cardOf(shown.code).name + '」' : ''),
      code: shown.code,
      textSide: linked ? '' : 'back',
      art: `<div class="tcard" data-code="${MKH.text.escape(shown.code)}">${MKH.locmap.sprite(shown.from, { back: true, big: true })}</div>`,
      note: '살펴보기만 해요 — 글대로 하지는 않아요.',
      secondary: [linked ? ['zoom', '크게 보기', { id: shown.code }] : ['zoomBack', '크게 보기', { id: shown.from }]],
    });
  }

  function offerBackShow(current) {
    const shown = current.backShow;
    if (!shown || dialogs().isOpen() || localStorage.getItem(BACK_SEEN_KEY) === shown.stamp) {
      return false;
    }
    localStorage.setItem(BACK_SEEN_KEY, shown.stamp);
    if (shown.look) {
      openLookedFace(shown);
      return true;
    }
    openDialog('sheet', {
      title: backShowTitle(shown),
      code: shown.code,
      art: `<div class="tcard" data-code="${MKH.text.escape(shown.code)}">${MKH.locmap.sprite(shown.from, { back: shown.code !== shown.from, big: true })}</div>`,
      note: '다른 면의 글대로 해 주세요. 단추는 꼴이 정해진 일만 해요.',
      secondary: storyButtons({ story: shown.code, front: shown.from, uid: shown.uid, place: shown.place, seat: shown.seat }).concat([
        ['zoom', '크게 보기', { id: shown.code }],
      ]),
    });
    return true;
  }

  /* 뒷면의 물음에 답할 캠페인 안내 자료를 미리 받아 둔다(진행을 이어 둔 탁자만, 한 번). */
  function warmRecords(current) {
    if (current.run) {
      /* 받고 나야 기록지의 물자를 읽으니, 배낭이 있으면 더미가 뜨게 한 번 다시 그린다. */
      const drawPacks = () => table() && rules().packsOf(table()) && show();
      MKH.tablejudge.need(current.ref, drawPacks).catch(() => {});
    }
  }

  function offerAsk(current) {
    warmRecords(current);
    if (offerReveals(current) || offerFlipShow(current) || offerFlipBranch(current) || offerBackShow(current)) {
      return;
    }
    const mine = host().seatId();
    const ask = rules()
      .buttonAsks(current)
      .find((item) => (item.seat.id === mine || ui.askFresh.has(askKey(item))) && !ui.asked.has(askKey(item)));
    if (ask && !dialogs().isOpen()) {
      ui.asked.add(askKey(ask));
      openAsk(ask.seat.id + '|' + ask.uid);
      return;
    }
    const attach = rules()
      .attachAsks(current)
      .find((item) => (item.seat.id === mine || openedHere(current)) && !ui.asked.has('붙이기|' + item.seat.id + '|' + item.uid));
    if (attach && !dialogs().isOpen()) {
      ui.asked.add('붙이기|' + attach.seat.id + '|' + attach.uid);
      openAttachPick(attach.seat.id + '|' + attach.uid);
    }
  }

  /* 12-17 03:51 망령 「카드 고르는 기능 어디갔어」: 시작에 붙일 카드 고르기 창은 그 조사자 주인의 화면에만 떴다 — 한 사람이 펴고 여럿을 맡거나
     주인이 아직 자리에 앉지 않았으면 아무 데도 안 떴다. 탁자를 편 화면에도 띄운다(띠의 「고를 것이 있어요」는 누구나 누른다). */
  function openedHere(current) {
    return Boolean(current.opened) && ui.openedHere === current.opened;
  }

  function freshAsks(before, after) {
    const old = new Set(rules().buttonAsks(before).map(askKey));
    return new Set(
      rules()
        .buttonAsks(after)
        .map(askKey)
        .filter((key) => !old.has(key)),
    );
  }

  function askKey(ask) {
    return ask.seat.id + '|' + ask.uid + '|' + ask.round;
  }

  function openAsk(id) {
    const [seatId, uid] = id.split('|');
    const ask = rules()
      .buttonAsks(table())
      .find((item) => item.seat.id === seatId && item.uid === uid);
    if (!ask) {
      return;
    }
    const choices = rules()
      .cardButtonsFor(ask.seat, ask.item)
      .filter(({ button }) => button.label.startsWith(ask.prefix));
    openDialog('sheet', {
      title: cardOf(ask.item.code).name + ' — ' + ask.prefix,
      code: ask.item.code,
      note: ask.seat.name + '의 카드예요. 이번 라운드에 쓸 것을 하나 골라 주세요. 고른 것에 맞는 반응 단추만 판정 띠에 떠요.',
      primary: choices.map(({ button, index }) => [
        'askPress',
        button.label.slice(ask.prefix.length).replace(/^\s*—\s*/, ''),
        { id: id + '|' + index, primary: true },
      ]),
      secondary: [['dialogClose', '나중에']],
    });
  }

  /* 고르기 창의 「무엇을 고르나」. */
  function pickWhat(pick) {
    if (pick.from === 'hollows') {
      return pick.gone ? '게임에서 뺄 공허' : '주인 손으로 돌려줄 공허';
    }
    if (pick.from === 'encTop') {
      return '버릴 조우 카드';
    }
    if (pick.swarm) {
      return MKH.data.traitName(pick.swarm) + ' 적 밑에 무리 카드로 놓을 카드';
    }
    if (pick.toHand) {
      return '손으로 가져올 카드';
    }
    return pick.hollow ? '공허로 따로 둘 카드' : pick.discard ? '버릴 카드' : '게임에서 뺄 카드';
  }

  /* 「장소」(으)로 → 장소 이름을 뺀 뒤 홀로 남는 토씨 · 빈 묶음표. */
  const PLACE_PARTICLE = /「」|^(?:\(으\)로|으로|로|에서|에|을\(를\)|을|를|이\(가\)|은\(는\))(?=\s|$)/g;

  /* 카드 타일 밑의 작은 글: 「단도」 (손 · 비용 1) → 손 · 비용 1. */
  function tileNote({ text, tile }) {
    if (tile && tile.card && text === cardOf(tile.card).name) {
      return '';
    }
    const place = tile && tile.place && rules().placeOf(table(), tile.place);
    return (
      place
        ? text
            .replace('「' + MKH.data.placeName(place) + '」', '')
            .replace(MKH.data.placeName(place), '')
            .replace(PLACE_PARTICLE, '')
            .trim()
        : text
    )
      .replace(/^「[^」]*」(?: —)?\s*/, '')
      .replace(/^\((.*)\)$/, '$1')
      .trim();
  }

  /* 12-23 조사자 타일에도 그 선택지가 하는 일(「피해 1 (2 남음)」 · 「자원 주기 2」)을 — 전에는 이름과 장소만 보여 같은 조사자의 선택지끼리 구별되지 않았다. */
  function whoDoes({ text, tile }) {
    const seat = tile && tile.who && table().seats[tile.who];
    return seat && text.startsWith(seat.name) && text !== seat.name
      ? text.slice(seat.name.length).replace(/^\s*—\s*|^에게\s+|^(?:이|가|와|과)\s+/, '')
      : '';
  }

  /* 12-22: 할 수 있는 선택지가 없거나 손으로 처리한 결정이 띠에 남지 않게 — 고르기 창마다 「건너뛰기」. */
  const SKIP_REF = '|skip';

  /* 12-19 결정 창: 선택지마다 단추 — 할 수 없는 것은 흐리게(누르면 탁자가 까닭을 기록에). 고르는 것은 그 조사자다. */
  /* 12-23 검은 옥좌 앞에: 놓을 칸을 고르는 결정은 창이 아니라 판 위의 그 칸을 바로 누른다(치를 것은 칸에 적힌다). */
  function pickDecideCell(id, seat, entry, choices) {
    const spots = choices.map((choice) => {
      const base = rules().placeOf(table(), choice.cell.place) || { row: 0, col: 0 };
      return { ref: choice.ref, cell: [base.row + choice.cell.down, base.col + choice.cell.right, choice.cell.note] };
    });
    pickSlot(
      MKH.text.josa(seat.name + ': 「' + cardOf(entry.code).name + '」을(를) 놓을 칸을 누르세요.'),
      null,
      spots.map((spot) => spot.cell),
    );
    ui.pick.at = (row, col) => {
      const spot = spots.find((one) => one.cell[0] === row && one.cell[1] === col);
      pickDecide({ id: id + '|' + spot.ref });
    };
  }

  function openDecide(id) {
    const entry = (table().decides || []).find((one) => one.id === id);
    if (!entry) {
      return;
    }
    if (entry.board) {
      openWounds(id, {});
      return;
    }
    const seat = table().seats[entry.seat];
    const pick = entry.pick;
    const what = !pick ? '하나' : pickWhat(pick);
    const choices = rules().decideChoices(table(), entry);
    if (choices.some((choice) => choice.cell)) {
      pickDecideCell(id, seat, entry, choices);
      return;
    }
    /* 12-22: 카드 · 적 · 장소를 고르는 결정은 그림 타일로(12-10 망령 「고르기 창은 이미지를 띄워 주는 식」). */
    if (choices.some((choice) => choice.tile)) {
      openTargets(
        'decidePick',
        entry.code,
        choices
          .filter((choice) => choice.ok)
          .map((choice) =>
            Object.assign(
              { id: id + '|' + choice.ref, note: tileNote(choice), does: whoDoes(choice), text: choice.text },
              choice.tile || { plain: choice.text },
            ),
          )
          .concat({ id: id + SKIP_REF, plain: '건너뛰기 (손으로)' }),
        {
          title: entry.ask || (entry.engage ? '교전할 조사자 고르기' : '고르기'),
          hint: MKH.text.josa(seat.name + '이(가) ' + what + '를 골라요' + (entry.left > 1 ? '(' + entry.left + '번)' : '') + '.') + orderHint(entry),
        },
      );
      return;
    }
    openDialog('sheet', {
      title: cardOf(entry.code).name + (pick ? ' — 고르기' : ' — 결정'),
      code: entry.code,
      note: MKH.text.josa(seat.name + '이(가) ' + what + '를 골라요' + (entry.left > 1 ? '(' + entry.left + '번)' : '') + '.') + orderHint(entry),
      primary: choices.map((choice) => [
        'decidePick',
        choice.text + (choice.ok ? '' : ' (할 수 없어요)'),
        { id: id + '|' + choice.ref, primary: choice.ok },
      ]),
      secondary: [
        ['dialogClose', '나중에'],
        ['decidePick', choices.some((choice) => choice.ok) ? '건너뛰기 (손으로 했어요)' : '건너뛰기 (할 수 있는 것이 없어요)', { id: id + SKIP_REF }],
      ],
    });
  }

  /* 12-23 00:31 망령 「토미 고대 표식 … ui 창 하나에서 해결 할 수 있게」: 도합 치유 · 피해와 공포 옮기기는 창 하나에서 나눈 뒤 「이대로」 한 번.
     나누는 중(draft)은 이 화면에만 두고, 하나만 고르는 것(도합 1)은 누르자마자 끝낸다. */
  function openWounds(id, draft) {
    const board = rules().woundBoard(table(), id, draft);
    if (!board) {
      dialogs().close();
      return;
    }
    ui.wounds = { id, draft };
    const entry = table().decides.find((one) => one.id === id);
    openDialog('wounds', { table: table(), id, board, code: entry.code, who: table().seats[entry.seat].name });
  }

  function stepWounds(data) {
    const { id, draft } = ui.wounds;
    const [row, kind] = data.id.split('|');
    const next = rules().stepWounds(table(), id, draft, row, kind, Number(data.by));
    if (next && rules().woundBoard(table(), id, next).limit === 1) {
      settleWounds(next);
    } else {
      openWounds(id, next || draft);
    }
  }

  function settleWounds(draft) {
    const { id } = ui.wounds;
    const before = decideIds();
    change((next) => rules().settleWounds(next, id, draft) && '');
    if ((table().decides || []).some((one) => one.id === id)) {
      openWounds(id, draft);
    } else if (!openNewDecide(before) && !revealsOpen()) {
      dialogs().close();
    }
  }

  function pickDecide(data) {
    const cut = data.id.indexOf('|');
    const id = data.id.slice(0, cut);
    const before = decideIds();
    const skips = data.id.endsWith(SKIP_REF);
    const falls = rules()
      .fallAsks(table())
      .some((one) => one.id === id);
    change((next) => (skips ? rules().skipDecide(next, id) : rules().chooseDecide(next, id, data.id.slice(cut + 1))) && '');
    if ((table().decides || []).some((one) => one.id === id)) {
      openDecide(id);
    } else if (!openNewDecide(before) && !(falls && openFallAsk()) && !revealsOpen()) {
      dialogs().close();
    }
  }

  /* 12-22: 카드를 내거나 단추를 눌러 새 결정이 생기면 판 위 띠까지 가지 않고 바로 그 창을 연다(이어 고르는 카드도 끊기지 않게). */
  function decideIds() {
    return (table().decides || []).map((one) => one.id);
  }

  function openNewDecide(before) {
    const fresh = (table().decides || []).find((one) => !before.includes(one.id) && one.seat === shownSeat(table()).id);
    if (fresh) {
      afterReveals(() => openDecide(fresh.id));
    }
    return Boolean(fresh);
  }

  /* 12-23 23:16 망령 「테츠오를 먼저 덱으로 섞어버려서 효과에 유의미하게 영향을」: 자산이 쓰러져 반응이 여럿이면 피해 나누기 창을 닫을 때 하나씩 잇달아 묻는다
     — 쓰러진 카드 자신의 것부터, 차례를 바꾸려면 창을 닫고 띠에서. */
  function openFallAsk() {
    const [ask] = rules().fallAsks(table());
    if (ask) {
      afterReveals(() => openDecide(ask.id));
    }
    return Boolean(ask);
  }

  function orderHint(entry) {
    const asks = rules().fallAsks(table());
    const others = asks.some((one) => one.id === entry.id) ? asks.filter((one) => one.code !== entry.code) : [];
    return others.length
      ? ' 다음은 「' + others.map((one) => cardOf(one.code).name).join('」 · 「') + '」 — 그쪽을 먼저 하려면 이 창을 닫고 맵 위 띠에서 고르세요.'
      : '';
  }

  /* 카드 · 단추 · 판정 끝이 고를 거리를 남기면 띠를 누르지 않아도 고르는 창을 바로 연다. */
  function thenDecide(work) {
    const before = decideIds();
    work();
    return openNewDecide(before);
  }

  function offerGuide(current) {
    const stamp = String(current.opened || '');
    if (stamp && localStorage.getItem(GUIDE_SEEN_KEY) !== stamp) {
      localStorage.setItem(GUIDE_SEEN_KEY, stamp);
      openGuide(true);
    }
  }

  /* ── 시나리오 펴기 ── */
  /* 12-23 01:42 망령 「새 캠페인을 열었으면 진행을 새로 만들거나 덮어씌워야지」: 펴기 창에서 고른 대로 진행을 마련해 세션 노트에 올리고 돌려준다
     (새로 · 덮어쓰기 · 이어 적기 — dialogs.js setupPlan). 진행 없이 한 판이면 null. */
  async function preparedRun() {
    const { how, run } = dialogs().setupPlan();
    if (how === 'none' || how === 'on') {
      return run;
    }
    const pick = dialogs().setupPick;
    await MKH.store.load();
    const party = (pick.sheets || []).slice();
    const made =
      how === 'over' ? MKH.campaign.startOver(MKH.store.get('campaigns', run.id), pick.ref, party) : MKH.campaign.freshRun(pick.ref, party);
    await MKH.store.putRun(made);
    return made;
  }

  async function setupGo() {
    ui.opened = true;
    try {
      layTable(await preparedRun());
    } catch (error) {
      MKH.app.status('진행을 만들지 못해 탁자를 펴지 않았어요: ' + error.message);
    }
  }

  function layTable(run) {
    const pick = dialogs().setupPick;
    /* 12-17 04:08 「[난이도=…]」 조건(타오르는 혼돈의 여왕 등 난이도별 캠페인 토큰)은 펴는 난이도를 답으로. */
    const level = (rules().DIFFICULTIES.find(([key]) => key === pick.difficulty) || [])[1];
    const answers = MKH.roomscene.rolled(pick.ref, pick.edition, dialogs().setupAnswers());
    const sheets = MKH.store.list('sheets').filter((sheet) => (pick.sheets || []).includes(sheet.id));
    /* 12-23 02:25: 「[조사자수=1|2]」 조건(나오미의 도움 — 단서 1 또는 2)도 앉는 수를 답으로. */
    const known = { 난이도: level, 조사자수: String(sheets.length) };
    const chosen = MKH.roomscene.pick(pick.ref, pick.edition, Object.assign(known, answers));
    const made = rules().setup(
      Object.assign(chosen, { sheets, run, difficulty: pick.difficulty, manualBag: pick.manualBag, carry: dialogs().setupCarry() }),
    );
    made.opened = Date.now();
    made.run = run ? run.id : '';
    made.answers = answers;
    Object.assign(pick, { run: '', how: '', carry: { how: 'on', keep: {} } });
    ui.openedHere = made.opened;
    host().write(table(), made);
    host().putSpeakers(sheets);
    sayLine(says().line('아컴호러', '「' + chosen.name + '」 탁자를 폈어요.' + (run ? ' (진행 「' + run.name + '」)' : '')));
    ui.shown = '';
    dialogs().close();
    show();
  }

  function toggleSetupSheet(id) {
    const pick = dialogs().setupPick;
    pick.sheets = pick.sheets.includes(id) ? pick.sheets.filter((item) => item !== id) : pick.sheets.concat(id);
  }

  /* 시나리오의 진행 단추: 누른 단추 이름을 채팅에 남긴다(이미 누른 한 번짜리는 남기지 않는다). */
  function pressSceneButton(next, index, told) {
    const helper = next.helpers[index];
    const fresh = !helper.done;
    next.told = told;
    rules().pressSceneButton(next, index);
    delete next.told;
    return fresh ? says().line('시나리오', helper.label) : '';
  }

  /* 12-23 열쇠 의회: 표결에 따라 갈리는 단추는 캠페인 안내의 준비를 끝까지 걸은 표시(누가 찬성했나)를 읽는다. */
  const VOTE_WORD = '표결한 적';

  async function sceneButton(index) {
    if (!table().helpers[index].does.includes(VOTE_WORD)) {
      change((next) => pressSceneButton(next, index));
      return;
    }
    const { data, scene } = (await guideOf(table())) || {};
    const walk = scene && story().walkPrep(table(), data, scene);
    if (!walk || walk.open) {
      MKH.app.status('캠페인 안내의 준비 글에서 아직 안 고른 것이 있어요 — 거기까지 고른 뒤 눌러 주세요.');
      openGuide(false);
      return;
    }
    const known = MKH.campaign.toldHere(MKH.store.get('campaigns', table().run), table().ref);
    change((next) => pressSceneButton(next, index, { lines: known.lines, marks: Object.assign({}, known.marks, walk.marks) }));
  }

  /* ── 캠페인 기록지 ── */
  const BOOK_SAVE_WAIT = 1200;
  let bookTimer = 0;
  let bookEdits = [];

  async function openLogbook() {
    ui.opened = true;
    await flushBook();
    await Promise.all([MKH.logbook.load(), MKH.store.load()]);
    openDialog('logbook', { table: table() });
  }

  function bookFailed(error) {
    MKH.app.status('기록지를 저장하지 못했어요: ' + error.message);
  }

  /* 기록지에서 고친 것: 이 화면에는 바로 보이고, 잠깐 모았다가 새로 받은 진행 문서에 다시 얹어 올린다(그 사이 다른 사람이 고친 것을 덮지 않게). */
  function editBook(edit) {
    queueBook(dialogs().bookPick.run, edit);
    drawBook();
  }

  const drawBook = () => dialogs().open('logbook', { table: table() });

  function queueBook(id, edit) {
    edit(MKH.store.get('campaigns', id));
    bookEdits.push({ id, edit });
    clearTimeout(bookTimer);
    bookTimer = setTimeout(flushBook, BOOK_SAVE_WAIT);
  }

  async function flushBook() {
    const edits = bookEdits;
    bookEdits = [];
    clearTimeout(bookTimer);
    if (!edits.length) {
      return;
    }
    try {
      await MKH.store.load();
      const ids = Array.from(new Set(edits.map((item) => item.id)));
      for (const id of ids) {
        const run = structuredClone(MKH.store.get('campaigns', id));
        edits.filter((item) => item.id === id).forEach((item) => item.edit(run));
        await MKH.store.putRun(run);
      }
    } catch (error) {
      bookFailed(error);
    }
  }

  /* 한 진행에 섞인 앞 캠페인을 새 진행으로 가른다. 새 진행을 먼저 올린다 — 중간에 끊겨도 기록이 사라지지 않게. */
  async function splitBook(camp) {
    await flushBook();
    try {
      await MKH.store.load();
      const run = structuredClone(MKH.store.get('campaigns', dialogs().bookPick.run));
      const made = MKH.campaign.splitCampaign(run, camp);
      await MKH.store.putRun(made);
      await MKH.store.putRun(run);
      MKH.app.status(MKH.text.josa('앞 캠페인을 진행 「' + made.name + '」(으)로 옮겼어요.'));
      dialogs().open('logbook', { table: table() });
    } catch (error) {
      bookFailed(error);
    }
  }

  /* ── 시나리오 끝내기 ── */
  /* 쓰러진 모양 → [육체, 정신] 외상(후퇴는 없음). */
  const DEFEAT_TRAUMA = { body: [1, 0], mind: [0, 1], both: [1, 1] };

  /* 정산 칸의 바탕: 승점으로 센 경험치와, 쓰러진 조사자의 외상 1. */
  function settleBase(xp) {
    const seats = {};
    rules()
      .seatList(table())
      .forEach((seat) => {
        const [body, mind] = DEFEAT_TRAUMA[seat.defeated] || [0, 0];
        /* 12-21: 카드 효과가 적어 둔 외상(seat.trauma — 뒷면 「남은 조사자는 쓰러지고 육체적 외상 1」)을 더한다. */
        const physical = body + ((seat.trauma || {}).physical || 0);
        const mental = mind + ((seat.trauma || {}).mental || 0);
        /* 12-17 05:40: 게임 중에 받은 기본 약점(seat.gained)은 정산 칸의 얻은 카드로 — 시트의 「정산 넣기」가 덱에 넣는다. */
        /* 12-22 「게임이 끝날 때 손에 있으면 외상 · 경험치 -2」 · 「경험치 1을 더 얻는다」. */
        const tally = rules().endTally(table(), seat);
        seats[seat.id] = {
          xp: Math.max(0, xp + tally.xp),
          physical: physical + tally.physical,
          mental: mental + tally.mental,
          cards: (seat.gained || []).slice(),
        };
        if (table().alarmOn) {
          seats[seat.id].alarm = seat.alarm || 0;
        }
        /* 12-22 21:35: 카드 · 뒷면이 「사망」 · 「광기」라고 한 조사자는 그 칸을 미리. */
        if (seat.fate) {
          seats[seat.id].fate = seat.fate;
        }
      });
    return seats;
  }

  /* 막간의 바탕: 아무것도 받지 않은 조사자들. */
  function settleBlank(current = table()) {
    return Object.fromEntries(
      rules()
        .seatList(current)
        .map((seat) => [seat.id, { xp: 0, physical: 0, mental: 0, cards: [] }]),
    );
  }

  /* ── 막간 · 결말 걷기(room/story.js) ── */
  const story = () => MKH.tablestory;

  /* 끝내기 창이 적을 진행 기록의 열쇠(1부 · 2부 …는 장면마다 따로). */
  const endingKey = (pick) => (pick.scene ? story().recordKey(pick.data, table().scen, pick.scene) : table().scen);

  /* 기록지에 적힐 이름 — 부로 나뉜 시나리오는 그 부의 이름으로. */
  function endingName(pick, current) {
    return endingKey(pick) === current.scen ? current.name : pick.data.scenes[pick.scene].name;
  }

  /* 끝내기 창에서 고른 결말을 지금 답까지 걷는다. 오리지널 시나리오의 결말은 줄이 이미 정해져 있다. */
  function walkEnding(pick, found, base) {
    if (found.lines) {
      const told = found.story ? [{ kind: 'story', text: found.story }] : [];
      return { nodes: told.concat({ kind: 'did', lines: found.lines }), lines: found.lines, open: 0, marks: {} };
    }
    const run = MKH.store.get('campaigns', pick.run);
    const marks = Object.assign({}, (pick.prep || {}).marks, story().asideMarks(table()));
    const ctx = story().contextOf(table(), { run, data: pick.data, skip: endingKey(pick), playing: true, base, xp: pick.xp, marks });
    return MKH.guiderun.play(pick.data, pick.scene, found.id, ctx, Object.assign(rules().endingAnswers(table()), pick.answers));
  }

  /* 12-14 망령 「시나리오마다 있는 선택지들은 자동화 다 되있어?」 → 「계속 계속 해」 · 12-23 01:59 「이런 케이스들 다 검토해」:
     결말을 고른다 — 정산 칸을 바탕부터 다시 세고 그 결말을 걸은 결과를 더한다(그 뒤에 손으로 고친 것은 결말 · 답을 다시 고르기 전까지 남는다).
     진행 기록 칸은 손대지 않은 동안만 「고른 것 · 기록지에 적을 것」으로 채운다. 고르는 것은 사람이다 — 탁자는 결말을 정하지 않는다. */
  function pickResolution(name) {
    const pick = dialogs().finishPick;
    const found = (pick.options || []).find((option) => option.name === name);
    /* 결말을 바꾸면 물음의 답은 비운다(같은 결말에서 답만 고를 때는 그대로). */
    pick.answers = pick.resolution === name ? pick.answers || {} : {};
    pick.resolution = name;
    pick.seats = settleBase(pick.xp);
    pick.walk = found ? walkEnding(pick, found, structuredClone(pick.seats)) : null;
    settleWalk(pick, name);
  }

  /* 걸은 결과(pick.walk)를 정산 칸 · 기록지 · 주머니에. */
  function settleWalk(pick, name) {
    const walk = pick.walk || { lines: [], marks: {} };
    const made = story().outcome((pick.interlude && pick.forTable) || table(), walk.lines, pick.seats);
    const played = pick.interlude ? [] : (table().logNotes || []).concat(rules().endNotes(table()));
    const glyphs = pick.interlude ? [] : rules().glyphLines(table());
    pick.lines = made.lines.concat(glyphs);
    /* 준비 · 시나리오 도중의 막간 · 카드가 켠 안쪽 표시도 같이 — 다음 막간 · 결말이 읽는다. */
    pick.marks = Object.assign({}, pick.interlude ? {} : Object.assign({}, (pick.prep || {}).marks, story().asideMarks(table())), walk.marks);
    pick.bag = finishBag(pick, made.bag);
    pick.bagBook = finishBook(pick, made.bag, name);
    /* 12-21: 게임 중 카드가 적어 둔 기록지 줄(table.logNotes — 세팅 일 「기록지 적기」)도 같이. */
    pick.logged = Array.from(
      new Set(
        played.concat(
          made.logged,
          glyphs.map((line) => line.text),
        ),
      ),
    );
    const notes = [pick.chosen ? '고른 것: ' + pick.chosen : '', pick.logged.length ? '기록지: ' + pick.logged.join(' · ') : '']
      .filter(Boolean)
      .join('\n');
    if (!pick.notes || pick.notes === pick.autoNotes) {
      pick.notes = notes;
    }
    pick.autoNotes = notes;
  }

  /* 12-17 03:51 캠페인 주머니 변화: 이 탁자에서 「캠페인이 끝날 때까지」 넣고 뺀 것(준비 · 주머니 창 — table.campaignBag) + 결말의 주머니 줄 →
     진행 기록 log[시나리오].bag. 다음 시나리오를 펼 때 난이도 주머니에 더한다(state.js bagOf). */
  function finishBag(pick, ending) {
    const changes = Object.assign({}, pick.interlude ? {} : table().campaignBag || {});
    Object.entries(ending).forEach(([token, by]) => (changes[token] = (changes[token] || 0) + by));
    return Object.fromEntries(Object.entries(changes).filter(([, by]) => by));
  }

  /* 12-23 01:39 진행에 같이 적을 토큰 내역: 탁자가 적어 둔 것 가운데 「캠페인이 끝날 때까지」의 것 + 결말 · 막간의 주머니 줄(까닭 = 그 결말의 이름). */
  function finishBook(pick, ending, name) {
    const played = pick.interlude ? [] : (table().bagBook || []).filter((line) => line.camp);
    return played.concat(Object.entries(ending).map(([token, by]) => ({ token, by, why: (name || '결말') + '에서', at: Date.now() })));
  }

  /* ── 막간(12-17 04:33 망령 「막간 진행 시켜」) ── */
  /* 탁자 메뉴의 「막간 진행」: 이 캠페인의 막간 목록(이 시나리오 바로 뒤의 것을 맨 위에). */
  async function openInterludeList() {
    const { folder, interludes } = await story()
      .placeOf(table().ref)
      .catch(() => ({ interludes: [] }));
    const data = folder && (await story().load(folder));
    if (!interludes.length) {
      MKH.app.status('이 시나리오의 캠페인에는 탁자가 아는 막간이 없어요.');
      return;
    }
    const after = (item) => story().isAfter(item, table(), data);
    const asides = story().asidesOf(data, table(), MKH.store.get('campaigns', table().run));
    const entries = asides.some((item) => item.entry) ? [['entryList', '캠페인 안내의 항목 읽기(서고 · 회상)…']] : [];
    const middle = asides
      .filter((item) => !item.entry)
      .map((item) => ['midOpen', '이 시나리오 도중 — ' + item.name + ((table().asides || {})[item.id] ? ' (마침)' : ''), { id: item.id }]);
    const ordered = interludes.filter(after).concat(interludes.filter((item) => !after(item)));
    openDialog('sheet', {
      title: '막간 진행',
      code: '',
      note: '진행할 막간을 골라 주세요. 「이 시나리오 뒤」가 지금 탁자의 시나리오 바로 다음 막간이에요.',
      primary: entries.concat(
        middle,
        ordered.map((item) => ['interludeOpen', (after(item) ? '이 시나리오 뒤 — ' : '') + item.name, { id: item.id, primary: after(item) }]),
      ),
      secondary: [['dialogClose', '닫기']],
    });
  }

  /* 12-17 04:45 망령 「막간 진행은 다 같이 볼 수 있어야 해. 탁자 보드에 ui를 띄워 둬」: 막간을 열면 탁자에 적는다
     (table.interlude = { id, folder, name, run, answers, done, before }) — 모두의 판 위에 막간 칸(dialogs.js interludeBoardHtml), 답 · 진행 · 그만두기도 탁자에. */
  async function openInterlude(id, campaign = '') {
    const { folder, interludes } = await story()
      .placeOf(table().ref, campaign)
      .catch(() => ({ interludes: [] }));
    const item = interludes.find((one) => one.id === id);
    if (!item) {
      MKH.app.status('막간 자료를 받지 못했어요.');
      return;
    }
    await story().load(folder);
    ui.interludeFold = false;
    ui.pairTab = '';
    dialogs().close();
    const run = liveRun() || dialogs().finishPick.run || (MKH.store.list('campaigns')[0] || {}).id || '';
    change((next) => {
      delete next.atlas;
      next.interlude = { id, folder, name: item.name, before: item.before, run, answers: {}, done: false };
    });
    sayLine(says().line('막간', '「' + item.name + '」을(를) 판 위에 폈어요 — 다 같이 읽고 골라요.'));
    toInterlude();
  }

  /* 휴대폰 폭에서는 판이 한참 아래라 연 사람의 화면을 막간 칸으로. */
  function toInterlude() {
    const board = root().querySelector('.interboard');
    if (board) {
      board.scrollIntoView({ block: 'start' });
    }
  }

  /* 막간 칸에서 아직 안 고른 첫 물음으로 굴리고 잠깐 밝힌다. */
  function askGo() {
    const spot = Array.from(root().querySelectorAll('.interboard [data-wait]')).find((part) => part.getClientRects().length);
    if (spot) {
      spot.scrollIntoView({ block: 'center' });
      spot.classList.add('lit');
      setTimeout(() => spot.classList.remove('lit'), 1600);
    }
  }

  /* 이 시나리오에서 읽을 수 있는 안내의 항목들(서고 · 회상) — 카드가 여는 것을 손으로도. 지금 보는 자리의 조사자가 읽는다. */
  function openEntryList() {
    const { data } = story().readyFor(table().ref) || {};
    const rows = data ? story().asidesOf(data, table(), MKH.store.get('campaigns', table().run)) : [];
    const done = table().asides || {};
    openDialog('sheet', {
      title: '캠페인 안내의 항목 읽기',
      code: '',
      note: '카드가 읽으라고 한 항목을 골라 주세요. 아직 안 나온 항목은 열지 않는 편이 좋아요(이야기가 들어 있어요).',
      primary: rows
        .filter((item) => item.entry)
        .map((item) => ['midOpen', item.name.replace(/:.*$/, '') + (done[item.id] ? ' (읽음)' : ''), { id: item.id }]),
      secondary: [['dialogClose', '닫기']],
    });
  }

  /* 시나리오 도중의 막간(room/story.js walkAside) — 메뉴에서 손으로 여는 길. 뒷면이 여는 길은 세팅 일 「중간 막간 …」(state 079999_zzasides). */
  function openMiddle(id) {
    ui.interludeFold = false;
    dialogs().close();
    change((next) => rules().beginAside(next, id, (shownSeat(table()) || {}).id));
    toInterlude();
  }

  /* 도중의 막간 칸. 자료를 아직 안 받은 화면이면 받고 다시 그린다. */
  function middleBoard(current) {
    const asked = current.interlude;
    const found = story().readyFor(current.ref);
    if (!found) {
      story()
        .placeOf(current.ref)
        .then(({ folder }) => folder && story().load(folder))
        .then(show, () => MKH.app.status('막간 자료를 받지 못했어요.'));
      return dialogs().interludeWaitHtml({ name: '시나리오 막간', folder: 'index' });
    }
    const row =
      found.data &&
      story()
        .asidesOf(found.data, current, MKH.store.get('campaigns', current.run))
        .find((one) => one.id === asked.aside);
    if (!row) {
      return dialogs().interludeWaitHtml({ name: '캠페인 안내', missing: true });
    }
    return dialogs().middleBoardHtml(current, row, story().walkAside(current, found.data), found.data, Boolean(ui.interludeFold));
  }

  /* 「이야기를 마치고 계속하기」: 이어 둔 진행이 있으면 거기 적고(경험치 · 외상 · 카드 · 기록지), 카드 · 외상 · 주머니와 이어지는 자동 처리는 이 탁자에.
     주머니 줄은 진행에 적지 않는다 — 탁자의 「캠페인이 끝날 때까지」 몫(table.campaignBag)으로 들어가 시나리오를 끝낼 때 같이 적힌다. */
  async function writeMiddle() {
    const asked = table().interlude;
    const { data } = story().readyFor(table().ref) || {};
    if (!asked || !data) {
      return;
    }
    const run = liveRun();
    const scene = story().sceneOf(data, table(), MKH.store.get('campaigns', run));
    const { name } = story()
      .asidesOf(data, table(), MKH.store.get('campaigns', run))
      .find((one) => one.id === asked.aside);
    const walk = story().walkAside(table(), data);
    const { bag } = story().outcome(table(), walk.lines, settleBlank());
    const lost = walk.lines.filter((line) => line.kind === 'person' && line.status === 'eliminated').map((line) => line.code);
    let rows = settleBlank();
    if (run) {
      const lines = walk.lines.filter((line) => line.kind !== 'bag');
      await writeStory({ id: scene, aside: asked.aside, nth: asked.nth, name }, run, Object.assign({}, walk, { lines }));
      if (!dialogs().finishPick.done) {
        return;
      }
      rows = dialogs().finishPick.seats;
    } else {
      story().outcome(table(), walk.lines, rows);
    }
    dialogs().close();
    change((next) => {
      rules().endAside(next, asked.aside, { name, bag, rows, lost, marks: walk.marks, trail: walk.trail, answers: asked.answers });
      return says().line('막간', '「' + name + '」을(를) 마치고 게임을 이어 가요.');
    });
  }

  /* 막간을 지금 답까지 걷는다. */
  function walkInterlude(current, data) {
    const asked = current.interlude;
    const run = MKH.store.get('campaigns', asked.run);
    const ctx = story().contextOf(current, { run, data, skip: story().entryKey(asked), trip: asked.trip });
    return MKH.guiderun.play(data, asked.id, '', ctx, asked.answers);
  }

  /* 꿈을 먹는 자의 두 갈래를 함께 하는 진행이면 막간 하나에 두 갈래를 같이 편다(room/storypair.js). */
  const pairOf = ({ interlude, ref }) => MKH.storypair.isPair(interlude.id, ref, MKH.store.get('campaigns', interlude.run));

  function pairBoard(current) {
    if (!MKH.storypair.ready()) {
      MKH.storypair.load().then(show, () => MKH.app.status('막간 자료를 받지 못했어요.'));
      return dialogs().interludeWaitHtml(current.interlude);
    }
    return dialogs().pairBoardHtml(current, MKH.storypair.walk(current), { folded: Boolean(ui.interludeFold), tab: ui.pairTab });
  }

  async function writePair(asked) {
    for (const half of MKH.storypair.walk(table())) {
      await writeStory(Object.assign({}, asked, { side: half.side }), asked.run, half.walk, half.table);
      if (!dialogs().finishPick.done) {
        return;
      }
    }
    dialogs().close();
    change((after) => (after.interlude = Object.assign({}, after.interlude, { done: true })));
  }

  function interludeBoard(current) {
    const asked = current.interlude;
    if (!asked) {
      return '';
    }
    if (asked.aside) {
      return middleBoard(current);
    }
    if (!asked.done && pairOf(current)) {
      return pairBoard(current);
    }
    /* 12-23 전에 편 막간(folder 가 없다)은 그만두고 다시 열게 한다. */
    const data = asked.folder && story().ready(asked.folder);
    if (data) {
      return dialogs().interludeBoardHtml(current, asked.done ? null : walkInterlude(current, data), data, Boolean(ui.interludeFold));
    }
    if (asked.folder) {
      story()
        .load(asked.folder)
        .then(show, () => MKH.app.status('막간 자료를 받지 못했어요.'));
    }
    return dialogs().interludeWaitHtml(asked);
  }

  /* 막간(또는 시나리오 준비) 하나를 진행에 적는다. 끝나면 finishPick.done. */
  async function writeStory(interlude, run, walk, forTable = null) {
    const pick = dialogs().finishPick;
    Object.assign(pick, {
      xp: 0,
      forTable,
      seats: settleBlank(forTable || table()),
      walk,
      chosen: '',
      notes: '',
      autoNotes: '',
      resolution: interlude.name,
      done: false,
      run,
      interlude,
    });
    settleWalk(pick, interlude.name);
    await finishGo();
  }

  /* 판 위 막간 칸의 「진행에 적기」: 끝내기 창과 같은 길(정산 · 기록지 · 주머니 → 진행 기록 「막간:<id>」)로 적고, 탁자에 「적었다」를 남긴다. */
  async function writeInterlude() {
    const asked = table().interlude;
    const data = asked && story().ready(asked.folder);
    if (!data) {
      return;
    }
    if (asked.trip) {
      await writeTrip(asked, walkInterlude(table(), data));
      return;
    }
    if (pairOf(table())) {
      await writePair(asked);
      return;
    }
    const pick = dialogs().finishPick;
    await writeStory(asked, asked.run, walkInterlude(table(), data));
    dialogs().close();
    if (pick.done) {
      const next = story().nextOf(data, story().nextScene(pick.lines));
      change((after) => {
        after.interlude = Object.assign({}, after.interlude, { done: true }, next ? { next } : {});
      });
    }
  }

  /* 끝내기 창의 얻은 카드 딱지: 누르면 다음 조사자에게 넘긴다(끝까지 가면 아무도 안 받는다). */
  function finishCard(data) {
    const [code, seatId] = data.id.split('|');
    const { seats } = dialogs().finishPick;
    const ids = Object.keys(seats);
    const from = seats[seatId].cards;
    from.splice(from.indexOf(code), 1);
    const to = seats[ids[ids.indexOf(seatId) + 1]];
    if (to) {
      to.cards = (to.cards || []).concat(code);
    }
    openDialog('finish', { table: table() });
  }

  /* 막간 · 결말 · 준비의 답 하나(room/story.js 의 단추): 끝내기 창이 열려 있으면 그 결말의 답, 캠페인 안내 창이면 준비의 답(탁자에), 아니면 판 위 막간의 답(탁자에 적어 모두에게 보인다). */
  /* 어느 배낭을 채울지(room/packview.js)는 이 화면에서만 — 탁자는 그대로 두고 다시 그린다. */
  function packPick(data) {
    MKH.packview.choose(data.id);
    if (dialogs().openKind() === 'finish') {
      openDialog('finish', { table: table() });
    } else if (dialogs().openKind() === 'guide') {
      openGuide(true);
    } else {
      show();
    }
  }

  /* 누가 어떤 탐험 물자를 가졌나 — 고치는 것은 기록지에서. */
  async function openPacks() {
    await MKH.store.load();
    await MKH.tablejudge.need(table().ref, () => {});
    openDialog('sheet', {
      title: '배낭',
      body: MKH.packview.bagsHtml(table(), rules().packsOf(table()) || {}),
      secondary: [['logbookOpen', '기록지에서 고치기']],
    });
  }

  function storyAnswer(data) {
    if (dialogs().openKind() === 'finish') {
      const pick = dialogs().finishPick;
      pick.answers = story().press(pick.answers, data);
      pickResolution(pick.resolution);
      openDialog('finish', { table: table() });
      return;
    }
    if (dialogs().openKind() === 'guide') {
      change((next) => {
        next.prep = Object.assign({}, next.prep, { answers: story().press((next.prep || {}).answers, data) });
      });
      openGuide(true);
      return;
    }
    change((next) => {
      next.interlude = Object.assign({}, next.interlude, { answers: story().press(next.interlude.answers, data) });
    });
  }

  /* 끝낼 장면을 탁자에 적어 둔다 — 적고 난 뒤에 「아직 안 끝낸 첫 장면」이 다음 부로 넘어가지 않게. */
  function rememberPart(data, scene) {
    if (story().recordKey(data, table().ref, scene) !== table().ref && table().part !== scene) {
      change((next) => {
        next.part = scene;
      });
    }
  }

  async function openFinish() {
    const xp = rules().victoryPoints(table());
    const own = MKH.roomscene.customResolutions(table().scen);
    const { folder, interludes } = own ? { interludes: [] } : await story().placeOf(table().ref);
    const data = folder ? await story().load(folder) : { scenes: {} };
    const run = liveRun() || dialogs().finishPick.run || (MKH.store.list('campaigns')[0] || {}).id || '';
    const scene = story().sceneOf(data, table(), MKH.store.get('campaigns', run));
    rememberPart(data, scene);
    /* 12-14 뒷면 고르기: 판에서 고른 결말 · 선택지를 미리 채워 둔다(고칠 수 있다). */
    Object.assign(dialogs().finishPick, {
      run,
      xp,
      data,
      scene,
      prep: scene ? story().walkPrep(table(), data, scene) : null,
      options: own || story().resolutionsOf(data, scene, story().isReturn(table())),
      chosen: (table().choices || []).join(' / '),
      notes: '',
      autoNotes: '',
      answers: {},
      resolution: '',
      done: false,
      interlude: null,
      told: false,
      interludes: story()
        .linear(interludes, data)
        .filter((item) => story().isAfter(item, table(), data)),
    });
    pickResolution(table().resolution || '');
    openDialog('finish', { table: table() });
  }

  /* 정산 칸 하나를 − + 한다. key = xp · physical · mental */
  function stepSettle(key, data) {
    const row = dialogs().finishPick.seats[data.id];
    row[key] = step(row[key], data.by);
    openDialog('finish', { table: table() });
  }

  /* 12-10 미스캐토닉 박물관 2인 시험: 「다른 시나리오 펴기」가 늘 시트 전부를 골라 둬서 다섯 명을 하나씩 빼야 했다 —
     처음 여는 창은 지금 탁자의 조사자 · 난이도로 고른 채 연다(창에서 고른 것은 그대로 남는다). */
  function openSetup() {
    const pick = dialogs().setupPick;
    const current = table();
    if (!pick.sheets && current && current.order.length) {
      Object.assign(pick, { sheets: current.order.slice(), difficulty: current.difficulty || pick.difficulty });
    }
    pick.here = liveRun();
    openDialog('setup');
  }

  /* 이 탁자가 이어 둔 진행의 id(진행이 지워졌거나 없이 폈으면 ''). */
  function liveRun() {
    const id = (table() || {}).run || '';
    return id && MKH.store.get('campaigns', id) ? id : '';
  }

  const SETUP_SEATS = 4;
  /* 다음 시나리오에 앉힐 시트: 지금 탁자의 조사자. 꿈을 먹는 자의 다른 갈래로 건너가면 그 갈래를 하던 조사자들,
     처음 건너가는 것이면 지금 탁자에 없는 시트들(네 명까지일 때만 — 아니면 고르게 비워 둔다). */
  function sheetsFor(reference, current) {
    const side = MKH.twoways.sideOf(reference);
    if (!side || !MKH.twoways.sideOf(current.ref) || side === MKH.twoways.sideOf(current.ref)) {
      return current.order.slice();
    }
    const last = MKH.twoways.lastSeats(MKH.store.get('campaigns', dialogs().finishPick.run), side).map(([id]) => id);
    const rest = MKH.store
      .list('sheets')
      .map((sheet) => sheet.id)
      .filter((id) => !current.order.includes(id));
    return last.length ? last : rest.length <= SETUP_SEATS ? rest : [];
  }

  /* 다음 시나리오: 세션 노트의 시트를 다시 받아(정산 · 덱 고친 것) 펴기 창을 그 시나리오 · 같은 진행 · 같은 난이도 · 같은 조사자로 연다. */
  async function finishNext(data) {
    const current = table();
    ui.opened = true;
    await MKH.store.load();
    /* 여러 부로 하는 시나리오의 몇 번째 부인지는 「질문 부」의 그 차례 답. */
    const parts = MKH.roomscene.questions(data.id, 'base').find((ask) => ask.key === '부');
    const part = parts && parts.answers[Number(data.part)];
    Object.assign(dialogs().setupPick, {
      ref: data.id,
      query: '',
      answers: part ? { 부: part } : {},
      carry: { how: 'on', keep: {} },
      run: dialogs().finishPick.run,
      difficulty: current.difficulty,
      sheets: sheetsFor(data.id, current),
    });
    openDialog('setup');
  }

  /* 기록지 「다음에 할 일」(js/vale.js — 헴록 베일)을 누른 것: 막간이면 판 위에, 시나리오면 펴기 창으로. */
  async function valeGo(data) {
    const made = await story().load(MKH.vale.FOLDER);
    const next = story().nextOf(made, data.id);
    dialogs().finishPick.run = dialogs().bookPick.run;
    if (next.interlude) {
      await openInterlude(next.id, MKH.vale.FOLDER);
    } else {
      await finishNext({ id: next.ref, part: next.part });
    }
  }

  /* 진행 문서를 지금 다시 받아(그 사이 세션 노트에서 고친 것을 덮지 않게) 이 시나리오의 기록만 바꿔 올린다. */
  async function finishGo() {
    const pick = Object.assign({}, dialogs().finishPick);
    /* 두 갈래를 함께 걷는 막간은 저쪽 갈래의 조사자 · 캠페인으로도 한 번 적는다(forTable — room/storypair.js). */
    const current = (pick.interlude && pick.forTable) || table();
    const settle = {};
    Object.entries(pick.seats)
      .filter(([id]) => current.seats[id])
      /* 막간은 받은 것이 있는 조사자만(경험치 +0 정산이 세션 노트에 쌓이지 않게). */
      .filter(
        ([, row]) =>
          !pick.interlude ||
          row.xp ||
          row.physical ||
          row.mental ||
          (row.cards || []).length ||
          (row.drop || []).concat(row.dropOne || []).length ||
          row.fate,
      )
      .forEach(([id, row]) => (settle[id] = Object.assign({ name: current.seats[id].name }, row)));
    const entry = {
      done: true,
      at: Date.now(),
      name: pick.interlude ? pick.interlude.name : endingName(pick, current),
      xp: pick.xp,
      marks: pick.marks || {},
      next: story().nextScene(pick.lines || []),
      skip: story().skipScenes(pick.lines || []),
      resolution: pick.resolution,
      notes: pick.notes,
      logged: pick.logged || [],
      bag: pick.bag || {},
      bagBook: pick.bagBook || [],
      camp: MKH.campaign.campaignHere(MKH.store.get('campaigns', pick.run), current.scen),
      used: pick.interlude ? [] : current.campaignUsed || [],
      settle,
    };
    ui.opened = true;
    try {
      await Promise.all([MKH.logbook.load(), MKH.store.load()]);
      const run = structuredClone(MKH.store.get('campaigns', pick.run));
      const key = pick.interlude ? story().entryKey(pick.interlude) : endingKey(pick);
      entry.placed = MKH.logbook.record(
        run,
        entry.camp,
        (pick.interlude ? [] : rules().packLines(current)).concat(pick.lines || [], pick.interlude ? [] : rules().crossLines(current)),
      );
      MKH.logbook.addCounts(run, entry.camp, pick.interlude ? {} : current.logCounts);
      run.log = Object.assign({}, run.log, { [key]: Object.assign({}, (run.log || {})[key], entry) });
      await MKH.store.putRun(run);
      const result = pick.interlude
        ? '「' + pick.interlude.name + '」' + (pick.interlude.side ? ' ' + MKH.twoways.SIDES[pick.interlude.side].name + ' 쪽' : '')
        : '「' + current.name + '」 — 경험치 ' + pick.xp + (pick.resolution ? ' · ' + pick.resolution : '');
      sayLine(says().line(pick.interlude ? '막간' : '시나리오 끝', result + ' (진행 「' + run.name + '」에 적음)'));
      dialogs().finishPick.done = true;
      if (!pick.interlude) {
        openDialog('finish', { table: current });
      }
    } catch (error) {
      MKH.app.status('진행에 적지 못했어요: ' + error.message);
    }
  }

  function drawToken(next) {
    const token = rules().drawToken(next);
    if (!token) {
      MKH.app.status('주머니가 비었어요.');
      return '';
    }
    return next.test ? says().test(next) : says().token(token);
  }

  /* 12-09 09:12 망령 「조우덱은 여러 장 뽑아서 늘어놓을 수 있어야 되고 드래그로 버린 더미로 보낼 수 있으면」: 한 장씩 뽑아도 공개한 줄에 쌓인다(전에는 새로 뽑으면 앞의 것이 사라졌다).
     줄에서 치우는 것은 버린 더미로 끌거나 「치우기」, 그리고 단계가 넘어갈 때. 채팅에는 방금 뽑은 카드(급증으로 더 뽑은 것까지)만 알린다. */
  function drawEncounter(next) {
    return says().drawn(next, rules().drawEncounter(next, actor(next), true));
  }

  /* 12-14 뒷면 고르기: 고를 것이 걸려 있으면(table.flipChoice) 그 창을 연다 — 창만 열고 탁자는 안 바꾼다. 선택지 단추의 글은 카드 뒷면의 선택지 줄.
     「나중에」는 걸린 것을 거둔다(주요사건 · 주요목적 창의 「뒷면에서 고르기」로 다시 연다). */
  function offerFlip() {
    const code = table().flipChoice;
    if (!code) {
      return;
    }
    const options = MKH.auto.flipChoices(code);
    const labels = rules().flipLabels(code);
    ui.focus = { reopen: offerFlip };
    openDialog('sheet', {
      title: cardOf(code).name + ' — 뒷면에서 하나 고르기',
      code,
      sideways: true,
      textSide: 'back',
      note: '다 같이 정한 뒤 눌러 주세요. 탁자는 고른 것을 기록하고, 결말로 가는 선택지는 결말을 적어 둬요. 그 밖의 일은 뒷면 글대로 손으로 해요.',
      primary: options.map((option, at) => [
        'flipChoose',
        labels[at] + (option.resolution ? ' → 결말 ' + option.resolution : ''),
        { id: String(at), primary: true },
      ]),
      secondary: [
        ['zoomBack', '뒷면 크게 보기', { id: code }],
        ['flipLater', '나중에'],
      ],
    });
  }

  /* 12-14 뒷면 맡기기(구문 「넘기면 맡기기: …」): 방금 넘긴 카드가 따로 둔 카드를 누구에게 맡기라고 하면 그 「누구에게 줄까요?」 창을 연다.
     안 고르고 닫아도 된다 — 따로 둔 카드에서 그 카드를 눌러 언제든 준다. 뒷면 고르기가 같이 걸려 있으면 그 창이 먼저다. */
  function offerGive(flipped) {
    const current = table();
    /* 마지막 장이라 안 넘어갔으면(그 카드가 아직 맨 위) 묻지 않는다. */
    const moved = !flipped || ![current.agenda, current.act].some((deck) => deck.codes[deck.at] === flipped);
    const index = moved
      ? MKH.auto
          .flipGives(flipped)
          .concat(current.giveAsk || [])
          .map((card) => current.aside.indexOf(card))
          .find((at) => at >= 0)
      : undefined;
    if (index !== undefined && !current.flipChoice) {
      ACTIONS.asideGiveOpen({ id: String(index) });
    }
  }

  function flipLine(next, optionIndex) {
    const code = next.flipChoice;
    return rules().chooseFlip(next, optionIndex) ? says().line('선택', (next.choices || []).slice(-1)[0] || cardOf(code).name) : '';
  }

  /* 방금 뽑은(줄의 마지막) 카드가 고르는 폭로이고 아직 안 골랐으면 그 카드 창을 연다 — 창만 열고 탁자는 안 바꾼다. */
  function offerChoice() {
    const shown = rules().shownList(table());
    const last = shown[shown.length - 1];
    if (last && !last.revealed && MKH.auto.revealChoices(last.code).length) {
      afterReveals(() => openShownCard(shown.length - 1));
    }
  }

  /* 차례를 끝낸다. 차례 끝에 처리할 강제 효과가 있으면(state.js turnEndReminders) 그 알림을 채팅에도 남긴다 — 탁자 기록은 접혀 있어 지나치기 쉽다(12-14). */
  function endTurnLine(next, seat) {
    const before = next.logN || 0;
    rules().endTurn(next, seat);
    const notes = next.log.slice(0, (next.logN || 0) - before).filter((entry) => entry.includes('알림 —'));
    return notes.length ? says().line('알림', notes.map((entry) => entry.replace(/^.*?알림 — /, '')).join(' / ')) : '';
  }

  /* 고르는 폭로의 선택지 단추 하나. 단서를 내는 선택지인데 가진 단서가 모자라면 그렇다고 적고 흐리게(눌러도 못 고른다 — state.js chooseReveal). */
  function choiceButton(option, at, seat) {
    const short = rules().cannotPay(seat, option);
    const label = option.manual
      ? '다른 선택지 — 손으로'
      : MKH.auto.optionWords(option.text, (code) => cardOf(code).name) + (short ? ' (낼 것이 모자라요)' : '');
    return ['shownChoose', label, { id: String(at), primary: !option.manual && !short }];
  }

  /* 공개한 조우 카드를 눌렀을 때: 크게 보기와, 재앙이면 뽑은 조사자의 위협 영역에 놓기. */
  function openShownCard(index) {
    const item = rules().shownList(table())[index];
    const seat = table().seats[item.seat];
    const toThreat =
      seat && cardOf(item.code).type_code === 'treachery' ? [['shownThreat', seat.name + '의 위협 영역에 놓기', { primary: true }]] : [];
    const reveal =
      seat && MKH.auto.reveal(item.code).length ? [['shownReveal', item.revealed ? '폭로 다시 처리' : '폭로 처리', { primary: !item.revealed }]] : [];
    const toSide =
      cardOf(item.code).type_code === 'treachery'
        ? [
            ['shownThread', '주요사건에 붙이기', { id: 'agenda' }],
            ['shownThread', '주요목적에 붙이기', { id: 'act' }],
            ['shownAgendaSide', '주요사건 옆에 놓기'],
          ]
        : [];
    const toCard = MKH.auto.attachTarget(item.code)
      ? [['shownAttachOpen', (MKH.auto.attachTarget(item.code) === '적' ? '적' : '자산') + '에 붙이기', { primary: true }]]
      : [];
    /* 12-14 망령 「계속 할거 해」: 고르는 폭로 — 선택지마다 단추(못 읽은 선택지는 「다른 선택지 — 손으로」). 고르는 것은 사람이다. */
    const choices = seat && !item.revealed ? MKH.auto.revealChoices(item.code).map((option, at) => choiceButton(option, at, seat)) : [];
    ui.focus = { index };
    openDialog('sheet', {
      title: cardOf(item.code).name,
      code: item.code,
      note: choices.length ? '하나를 골라 주세요. 단추가 없는 선택지는 「다른 선택지 — 손으로」를 누르고 카드 글대로 해요.' : '',
      primary: choices.concat(reveal, toCard, toThreat, findButtons([item.code], cardOf(item.code).type_code === 'story' ? [item.code] : [])),
      secondary: toSide.concat(item.held ? [['shownMove', '옮기기… (탈것 · 자산에 붙이기 · 장소로 · 따로 두기 …)']] : [], [
        ['zoom', '크게 보기', { id: item.code }],
      ]),
    });
  }

  function nextPhase(next) {
    rules().nextPhase(next);
    return says().phase(next);
  }

  function startTest(kind, targetUid) {
    changeActor((seat, next) => rules().startTest(next, seat, kind, targetUid));
  }

  /* 손에서 내고 채팅에 알린다. */
  function playCard(next, seat, pay, target = '', index = ui.focus.index) {
    const code = seat.hand[index];
    const barred = rules().playWhy(next, seat, code);
    rules().playCard(next, seat, index, pay, target);
    return barred ? '' : says().card('카드 플레이', seat, code, pay ? '자원 ' + pay : '');
  }

  /* 소진(사용)하면 채팅에 알리고, 준비시키는 것은 조용히. */
  function exhaustCard(next, id) {
    const item = itemOf(next, id);
    item.exhausted = !item.exhausted;
    return item.exhausted ? says().card('카드 사용', shownSeat(next), item.code, '소진') : '';
  }

  function defeatEnemy(next) {
    const code = focusEnemy(next).code;
    rules().defeatEnemy(next, ui.focus.uid);
    return says().card('격파', actor(next), code, '', 'enemy');
  }

  function focusEnemy(next) {
    return next.enemies.find((item) => item.uid === ui.focus.uid);
  }

  function focusPlace(next) {
    return rules().placeOf(next, ui.focus.uid);
  }

  /* 장소에 붙은 카드 위의 단서 · 자원(협상 카드 — 콘스탄스 듀메인 · 마리아 드실바 …). 번호로만 놓인 카드는 { code } 로 바꿔 얹는다. */
  function attachedCount(next, kind, by) {
    const loose = ui.focus.host
      ? rules().attachedOn(rules().cardHost(next, ui.focus.host), ui.focus.attached)
      : ui.focus.side
        ? (next.agendaSide || []).find((item) => item.uid === ui.focus.side)
        : ui.focus.threadCard && (rules().threadAttached(next, ui.focus.threadCard) || {}).item;
    if (loose) {
      loose[kind] = step(loose[kind] || 0, by);
      return;
    }
    const place = focusPlace(next);
    const index = ui.focus.attached;
    if (!place || !(place.attach || [])[index]) {
      return;
    }
    if (typeof place.attach[index] === 'string') {
      place.attach[index] = { code: place.attach[index] };
    }
    place.attach[index][kind] = step(place.attach[index][kind] || 0, by);
  }

  /* 동작 창에 떠 있는 플레이 · 위협 영역의 카드. */
  function focusItem(next) {
    return rules().zoneItem(shownSeat(next), ui.focus.zone, ui.focus.uid);
  }

  const SEAT_CARD = 'seat';

  /* id 'seat' = 조사자 카드(판정 띠의 조사자 능력 단추 — item 없이 누른다). */
  function itemOfSeat(seat, id, next = table()) {
    if (id === SEAT_CARD) {
      return null;
    }
    const [zone, uid] = id.split(':');
    if (zone === 'on') {
      const [, owner, host, index] = id.split(':');
      return rules().attachedOn(rules().cardHost(next, owner + ':' + host), Number(index));
    }
    return zone === 'commit' || zone === 'pile' ? { code: uid } : rules().zoneItem(seat, zone, uid);
  }

  /* 플레이 · 위협 영역의 카드 하나. id = '영역:uid' (카드 위 단추와 동작 창이 같은 꼴로 알린다). */
  function itemOf(next, id) {
    const [zone, uid] = id.split(':');
    return rules().zoneItem(shownSeat(next), zone, uid);
  }

  /* 따로 둔 카드를 판에 올린다: 장소는 빈 칸을, 적은 장소를 고른다. 그 밖의 카드는 크게 보기만. */
  /* 12-22 망령 「차례대로 전부」(이야기 카드): 따로 둔 · 더미에서 뽑은 이야기 카드는 글과 함께 띄워, 읽은 일은 단추로 처리한다. */
  function openAsideStory(index) {
    const code = table().aside[index];
    openDialog('sheet', {
      title: '이야기 — 「' + cardOf(code).name + '」',
      code,
      note: '글을 읽고 처리해 주세요. 단추는 꼴이 정해진 일만 해요.',
      secondary: storyButtons({ story: code, front: code }).concat([
        ['asideMove', '옮기기… (주요사건 옆 · 장소 · 승점 …)', { id: String(index) }],
        ['asideGiveOpen', '조사자에게 주기', { id: String(index) }],
      ]),
    });
  }

  /* 준비 줄 「세팅: 맡기기 … 손으로|덱에 섞기|칸 없이」가 정한 갈 곳(room/state 0771_prep giveAsTold). */
  const GIVE_HINTS = {
    손으로: '고른 조사자가 시작 손에 더해 가지고 시작해요.',
    '덱에 섞기': '고른 조사자의 덱에 섞어요(이번 시나리오 동안).',
    '칸 없이': '고른 조사자의 플레이 영역에 가고, 조력자 칸을 차지하지 않아요.',
  };

  function pickAside(index) {
    const code = table().aside[index];
    const type = cardOf(code).type_code;
    if (type === 'location') {
      pickSlot(MKH.text.josa('「' + cardOf(code).name + '」을(를) 놓을 칸을 골라 주세요.'), (next, row, col) =>
        rules().placeAside(next, index, row, col),
      );
    } else if (type === 'enemy') {
      pickPlace(MKH.text.josa('「' + cardOf(code).name + '」이(가) 나타날 장소를 판에서 눌러 주세요.'), (next, placeUid) =>
        rules().spawnAside(next, index, placeUid),
      );
    } else if (type === 'story' && !ui.asideGive) {
      openAsideStory(index);
    } else if (type === 'asset' && !ui.asideGive) {
      /* 12-19 22:55 시험방 제보(피터 클로버 「플레이어 카드로 인식되어 그냥 꺼내려고 하면 손에 들라고 함」): 자산은 장소에 둘지 조사자에게 줄지 고른다. */
      ui.focus = { index };
      choose('「' + cardOf(code).name + '」을(를) 어디에 둘까요?', 'asideAssetTo', [
        ['place', '판의 장소에 놓기(조종하는 사람 없이)'],
        ['seat', '조사자에게 주기(플레이 영역)'],
      ]);
    } else {
      ui.focus = { index };
      openTargets('asideGive', code, whoTargets(rules().seatList(table())), {
        title: '누구에게 줄까요?',
        hint: GIVE_HINTS[(table().giveTo || {})[code]] || '자산은 플레이 영역에, 그 밖의 카드는 손에 가요.',
      });
    }
  }

  /* 더미에서 뽑은 카드는 「따로 둔 카드」로 나오므로, 바로 이어서 놓을 자리를 고르게 한다. */
  function drawPile(name, how = 'drawPile') {
    let index = -1;
    change((next) => {
      index = rules()[how](next, ...(how === 'explorePile' ? [actor(next)] : []), name);
    });
    if (index >= 0) {
      pickAside(index);
    }
  }

  /* 따로 둔 카드를 새 더미로 보낼 때 그 더미의 이름. */
  const NEW_PILE = '새_더미';

  /* 「탐사」 동작이 붙는 더미의 이름(잊힌 시대의 탐사 덱 — tools/build_auto.py 의 PILE_NAMES 가 붙이는 이름). */
  const EXPLORE_PILE = '탐사';

  /* 더미 창의 동작: 고른 것 → 하는 일. */
  function pileLabel(name) {
    return name.replace(/_/g, ' ');
  }

  /* 12-10 08:45 망령 「이거 ui 보강 안되있고」: 시나리오 더미 창 — 글 목록 대신 카드 창 꼴(왼쪽 더미 뒷면 · 장수, 오른쪽 큰 단추 · 작은 단추). */
  /* 더미마다 뽑는 단추: 여느 더미는 맨 위, 심연(조우 덱)은 맨 밑 — 카드마다 다른 처리는 room/state 079999_abyss. */
  function pileDraws(name) {
    if (name === table().abyss) {
      return [
        ['encounterDraw', '맨 밑에서 조우 카드 뽑기', { primary: true }],
        ['pileDo', '맨 밑 한 장 뽑기 (종류대로 처리)', { id: 'bottom' }],
      ];
    }
    const draw = ['pileDo', '맨 위 카드 뽑기', { id: 'draw', primary: true }];
    return name === EXPLORE_PILE ? [draw, ['pileDo', '탐사 — 이어진 장소나 재앙이 나올 때까지 (행동 1)', { id: 'explore', primary: true }]] : [draw];
  }

  const PILE_WHOLE = [
    ['pileDo', '모두 조우 덱에 섞기', { id: 'allDeck' }],
    ['pileDo', '모두 조우 버린 더미로', { id: 'allDiscard' }],
    ['pileDo', '모두 따로 두기', { id: 'allAside' }],
  ];

  function openPileMenu(name) {
    const pile = (table().piles || []).find((item) => item.name === name);
    if (!pile) {
      return;
    }
    ui.focus = { pile: name, reopen: () => openPileMenu(name) };
    openDialog('sheet', {
      title: '더미 「' + pileLabel(name) + '」',
      code: '',
      art: view().backHtml(pileLabel(name), pile.codes.length, 'dialogClose'),
      stats: [['남은 카드', pile.codes.length + '장']],
      note:
        name === table().abyss
          ? '이 시나리오의 조우 덱이에요 — 늘 맨 밑에서 뽑고, 버린 조우 카드는 맨 위로 가요. 무엇이 있는지는 들여다보기로만 봐요.'
          : '시나리오가 따로 쌓아 둔 더미예요. 뒷면이라 무엇이 있는지는 들여다보기로만 봐요.',
      primary: pileDraws(name),
      secondary: [
        ['pileDo', '섞기', { id: 'shuffle' }],
        ['pileDo', '들여다보기 (맨 위부터)', { id: 'look' }],
      ].concat(name === table().abyss ? [] : PILE_WHOLE),
    });
  }

  const PILE_DOES = {
    draw: drawPile,
    bottom: (name) => {
      dialogs().close();
      thenDecide(() => change((next) => rules().pileCard(next, actor(next), name, true) && ''));
    },
    explore: (name) => drawPile(name, 'explorePile'),
    shuffle: (name) => change((next) => rules().shufflePile(next, name)),
    look: (name) =>
      openPile('더미 「' + pileLabel(name) + '」 (맨 위부터)', table().piles.find((pile) => pile.name === name).codes, [['pileMove', '옮기기…']]),
    /* 12-19 22:55 시험방 제보 「더미 클릭 - 확인하기 - 옮기기 - 조우 덱에 섞기 4단계를 카드 장수 만큼 개노가다」: 더미 통째로. */
    allDeck: (name) => pileAll(name, 'deck'),
    allDiscard: (name) => pileAll(name, 'discard'),
    allAside: (name) => pileAll(name, 'aside'),
  };

  function pileAll(name, dest) {
    dialogs().close();
    change((next) => rules().pileAllTo(next, name, dest));
  }

  /* 따로 둔 카드 창 머리의 일괄 단추(조우 세트 통째로 · 세트에서 무작위 적). */
  function asideHead() {
    const sets = rules().asideSets(table());
    if (!sets.length) {
      return '';
    }
    return (
      '<div class="bar wrap">' +
      '<button class="mini" data-do="asideSetDeckOpen">조우 세트 통째로 조우 덱에 섞기…</button>' +
      (sets.some((item) => item.enemies) ? '<button class="ghost mini" data-do="asideSetSpawnOpen">조우 세트에서 무작위 적 출현…</button>' : '') +
      '</div>'
    );
  }

  function asideSetItems(onlyEnemies) {
    return rules()
      .asideSets(table())
      .filter((item) => !onlyEnemies || item.enemies)
      .map((item) => [item.set, item.name + ' — ' + (onlyEnemies ? '적 ' + item.enemies : item.count) + '장']);
  }

  /* ── 조각 05_actions.js — 동작 표 ACTIONS ── */
  /* 동작 표: data-do → (data = 눌린 것의 dataset). 표에 없는 동작은 무시한다. */
  const ACTIONS = {
    zoom: (data) => openDialog('zoom', { code: data.id }),
    seatOnePage: (data) => openDialog('onepage', { id: data.id }),
    zoomBack: (data) => openDialog('zoom', { code: data.id, back: true }),
    /* 닫으면 미뤄 둔 고르기 창(캠페인 안내 뒤의 붙일 카드 고르기 등)을 바로 띄운다 — 12-17 03:51. */
    dialogClose: () => {
      const soaked = dialogs().openKind() === 'soak' && rules().anySoaking(table());
      dialogs().close();
      if (soaked) {
        change((next) => rules().soakEnds(next));
        if (openFallAsk()) {
          return;
        }
      }
      afterClose();
    },
    dialogBack: () => {
      dialogs().back();
      ui.opened = dialogs().isOpen();
    },
    setupOpen: () => openSetup(),
    setupRef: (data) => {
      Object.assign(dialogs().setupPick, { ref: data.id, answers: {}, run: '', how: '', query: '', browse: false });
      openDialog('setup');
    },
    setupBrowse: () => {
      dialogs().setupPick.browse = true;
      openDialog('setup');
    },
    setupAnswer: (data) => {
      const pick = dialogs().setupPick;
      pick.answers[data.id] = MKH.roomscene.questions(pick.ref, pick.edition).find((ask) => ask.key === data.id).answers[Number(data.by)];
      openDialog('setup');
    },
    setupSheet: (data) => {
      toggleSetupSheet(data.id);
      openDialog('setup');
    },
    /* 서막에서 유지할 자산 하나. 고른 것을 다시 누르면 아무것도 유지하지 않는다. */
    setupKeep: (data) => {
      const kept = (dialogs().setupCarry() || { keep: {} }).keep[data.id];
      dialogs().setupPick.carry.keep[data.id] = kept === data.uid ? '' : data.uid;
      openDialog('setup');
    },
    setupGo,
    tableMenu: () => openDialog('menu', { table: table() }),
    guideOpen: () => openGuide(false),
    partPick,
    prepWrite,
    chatDock: () => MKH.room.toggleChatDock(),
    motionCycle: () => {
      MKH.app.status('움직임: ' + MKH.tablefx.cycleMotion());
      show();
    },
    sayToggle: () => {
      MKH.host.sayToggle();
      show();
    },
    standPick: (data) => MKH.host.standSet(shownSeat(table()).id, Number(data.id)),
    emote: (data) => MKH.host.emote(shownSeat(table()).id, data.id),
    soundToggle: () => MKH.app.status(MKH.tablesound.toggle() ? '효과음을 켰어요.' : '효과음을 껐어요.'),
    asideOpen: () =>
      openDialog('pile', {
        title: '따로 둔 카드',
        codes: table().aside,
        takes: [
          ['asidePick', '판에 놓기'],
          ['asidePlace', '장소에 놓기'],
          ['asideToPileOpen', '더미로'],
          ['asideToDeck', '조우 덱에 섞기'],
          ['asideMove', '옮기기…'],
        ],
        note: '장소는 놓을 칸을, 적은 나타날 장소를 골라요. 「장소에 놓기」는 이야기 자산 등을 장소에 둬요. 더미에서 뽑았다가 아닌 카드는 「더미로」 되돌려요.',
        head: asideHead(),
      }),
    asidePlace: (data) => {
      ui.move = { from: 'aside', index: Number(data.id), code: table().aside[Number(data.id)] };
      moveTo('attach');
    },
    asideSetDeckOpen: () => choose('어느 조우 세트를 조우 덱에 섞을까요? (따로 둔 카드 · 더미 모두)', 'asideSetDeck', asideSetItems(false)),
    asideSetDeck: (data) => {
      dialogs().close();
      change((next) => rules().asideSetsIntoDeck(next, [data.id]));
    },
    asideSetSpawnOpen: () => choose('어느 조우 세트에서 무작위 적을 꺼낼까요?', 'asideSetSpawn', asideSetItems(true)),
    asideSetSpawn: (data) =>
      pickPlace('무작위 적이 나올 장소를 판에서 눌러 주세요.', (next, placeUid) =>
        rules().asideSetSpawn(next, [data.id], rules().placeOf(next, placeUid)),
      ),
    asideToPileOpen: (data) => {
      ui.focus = { index: Number(data.id) };
      choose(
        '어느 더미에 넣을까요? (넣고 섞어요)',
        'asideToPile',
        (table().piles || []).map((pile) => [pile.name, pile.name.replace(/_/g, ' ')]).concat([[NEW_PILE, '새 더미']]),
      );
    },
    asideToPile: (data) => change((next) => rules().asideToPile(next, ui.focus.index, data.id)),
    asideToDeck: (data) => change((next) => rules().asideToDeck(next, Number(data.id))),
    asidePick: (data) => pickAside(Number(data.id)),
    manualAct: (data) => {
      dialogs().close();
      changeActor((seat, next) => rules().manualAct(next, seat, data.id));
    },
    asideAssetTo: (data) => {
      const index = ui.focus.index;
      if (data.id === 'place') {
        ui.move = { from: 'aside', index, code: table().aside[index] };
        moveTo('attach');
        return;
      }
      ACTIONS.asideGiveOpen({ id: String(index) });
    },
    asideGiveOpen: (data) => {
      ui.asideGive = true;
      pickAside(Number(data.id));
      ui.asideGive = false;
    },
    victoryOpen: () => openPile('승점 더미', table().victory, [['victoryMove', '옮기기…']]),
    /* 12-20 16:28 망령 「시나리오 조작도 검토」: 따로 둔 주요사건 · 주요목적(다른 판 · 특수 장)을 덱에 넣거나 지금 장과 바꾸기 — 따로 둔 것이 없으면 보유 카드 찾기. */
    threadAddOpen: (data) => {
      const type = rules().isAgendaDeck(data.id) ? 'agenda' : 'act';
      const picks = table()
        .aside.map((code, index) => ({ code, index }))
        .filter((item) => cardOf(item.code).type_code === type);
      if (!picks.length) {
        openCollection('');
        MKH.app.status('따로 둔 ' + (type === 'agenda' ? '주요사건' : '주요목적') + '이 없어요. 이름으로 찾아 「옮기기…」로 넣어 주세요.');
        return;
      }
      ui.threadPicks = picks.map((item) => item.index);
      openPile(
        '따로 둔 ' + (type === 'agenda' ? '주요사건' : '주요목적'),
        picks.map((item) => item.code),
        [['threadPickMove', '옮기기… (다음 장으로 · 지금 장과 바꾸기)']],
        '보유 카드에 있는 다른 장은 탁자 메뉴 「보유 카드에서 찾아 들이기」로 찾아 같은 「옮기기…」로 넣어요.',
      );
    },
    /* 12-22 21:29 손 조작 빈 곳(025_manual · state 0798_manual_hands). */
    shownMove: () => {
      const item = rules().shownList(table())[ui.focus.index];
      openMove({ from: 'shown', index: ui.focus.index, code: item.code });
    },
    attachedMoveCard: () => {
      const { uid, attached } = ui.focus;
      const item = rules().placeOf(table(), uid).attach[attached];
      openMove({ from: 'placeAttached', uid, index: attached, code: item.code || item });
    },
    threadAttachedMove: () => {
      const uid = ui.focus.threadCard;
      openMove({ from: 'threadAttached', uid, code: rules().threadAttached(table(), uid).item.code });
    },
    cardAttachedMove: () => {
      const { host: target, attached } = ui.focus;
      openMove({ from: 'hostAttached', host: target, index: attached, code: rules().cardHost(table(), target).attached[attached].code });
    },
    sideDeckMove: (data) => {
      const { seat, name } = ui.sideDeck;
      const index = Number(data.id);
      openMove({ from: 'sideDeck', seat, name, index, code: table().seats[seat].sideDecks[name][index] });
    },
    zoneTagOpen: () => {
      ui.tagging = ui.focus.uid;
      ui.focus.reopen();
    },
    zoneFacedown: () => changeSeat((seat, next) => rules().toggleFacedown(next, focusItem(next))),
    attachedFacedown: () => change((next) => rules().facedownAttached(next, focusPlace(next), ui.focus.attached)),
    mixDeck: (data) => openMixCount(data.id),
    mixCount: (data) => mixCardIn(Number(data.id)),
    placeMoreOpen: openPlaceMore,
    placeMoreDo: (data) => PLACE_MORE[data.id](),
    placeMix: (data) => {
      dialogs().close();
      change((next) => rules().mixPlaces(next, data.id));
    },
    miniMoveKind: (data) => pickMiniPlace(data.id === '안 봄' ? '' : data.id),
    miniOpen: (data) => (ui.miniPick ? finishMiniPick(data.id) : openMini(data.id)),
    miniDo: (data) => {
      dialogs().close();
      MINI_DOES[data.id](ui.miniId);
    },
    shadeOpen: (data) => openShade(Number(data.id)),
    shadeDo: (data) => shadeDo(data.id),
    enemyHide: () => change((next) => rules().hideFoe(next, ui.focus.uid, actor(next))),
    keysOpen: openKeys,
    keyPick: (data) => pickKey(data.id),
    keyNew: (data) => openKeyTo(null, data.id),
    keyTo: (data) => moveKeyTo(data.id),
    layTokenOpen: () => openLayToken(),
    sealOpen: (data) => openSeals(data.id),
    sealPut: (data) => change((next) => rules().sealAt(next, data.id, data.token)),
    sealBack: (data) => change((next) => rules().liftToken(next, data.id, Number(data.by))),
    sealMany: (data) => change((next) => rules().sealMany(next, data.id, data.by)),
    sealSpend: (data) => thenDecide(() => change((next) => rules().spendSeal(next, data.id, Number(data.by)))),
    laidTokenBack: (data) => {
      ui.opened = true;
      change((next) => rules().liftToken(next, data.id, Number(data.by)));
    },
    memoAdd: () => {
      dialogs().close();
      change((next) => rules().addMemo(next));
    },
    memoText: (data) => change((next) => rules().renameMemo(next, data.id, data.text)),
    threadPickMove: (data) => ACTIONS.asideMove({ id: String(ui.threadPicks[Number(data.id)]) }),
    asideMove: (data) => openMove({ from: 'aside', index: Number(data.id), code: table().aside[Number(data.id)] }),
    /* 12-20 16:05 손 조작 빈 곳: 조사자의 손 · 버린 더미 · 덱 · 영역의 카드와 판의 장소도 「옮기기…」(state.js MOVE_FROM). */
    handMove: () => {
      const seat = shownSeat(table());
      openMove({ from: 'seatHand', seat: seat.id, index: ui.focus.index, code: seat.hand[ui.focus.index] });
    },
    discardMove: (data) => {
      const seat = shownSeat(table());
      openMove({ from: 'seatDiscard', seat: seat.id, index: Number(data.id), code: seat.discard[Number(data.id)] });
    },
    /* 12-20 덱 살펴보기에서 순서 바꾸기 — 맨 위로를 차례대로 누르면 마지막에 누른 것이 맨 위. 누를 때마다 같은 장수로 다시 그린다. */
    deckTo: (data) => {
      const seat = shownSeat(table());
      const [dest, index] = data.id.split(':');
      change((next) => rules().moveCard(next, { from: 'seatDeck', seat: seat.id, index: Number(index) }, dest, seat.id));
      ACTIONS.deckLook({ id: String(ui.deckLook) });
    },
    deckMove: (data) => {
      const seat = shownSeat(table());
      openMove({ from: 'seatDeck', seat: seat.id, index: Number(data.id), code: seat.deck[Number(data.id)] });
    },
    zoneMove: () => {
      const seat = shownSeat(table());
      const item = rules().zoneItem(seat, ui.focus.zone, ui.focus.uid);
      openMove({ from: 'zone', seat: seat.id, zone: ui.focus.zone, uid: item.uid, code: item.code });
    },
    sideMove: () => {
      const item = (table().agendaSide || []).find((entry) => entry.uid === ui.focus.side);
      openMove({ from: 'side', uid: item.uid, code: item.code });
    },
    placePileAroundOpen: () => {
      ui.aroundPlace = focusPlace(table()).uid;
      choose(
        '어느 더미의 맨 위 카드를 놓을까요?',
        'placePileAround',
        table()
          .piles.filter((pile) => pile.codes.length)
          .map((pile) => [pile.name, pileLabel(pile.name) + ' (' + pile.codes.length + '장)']),
        '위 · 아래 · 왼쪽 · 오른쪽 차례로, 차 있는 칸은 건너뛰어요.',
      );
    },
    placePileAround: (data) => change((next) => rules().pileAroundPlace(next, data.id, ui.aroundPlace)),
    placePursuitStart: () => change((next) => rules().setPursuitStart(next, focusPlace(next).uid)),
    placeMoveCard: () => {
      const place = focusPlace(table());
      openMove({ from: 'place', uid: place.uid, code: place.code });
    },
    victoryMove: (data) => openMove({ from: 'victory', index: Number(data.id), code: table().victory[Number(data.id)] }),
    collectionMove: (data) => openMove({ from: 'collection', code: ui.collection[Number(data.id)] }),
    collectionOpen: () => openCollection(''),
    moveTo: (data) => moveTo(data.id),
    moveSeat: (data) => {
      dialogs().close();
      change((next) => moveAll(next, ui.move, ui.moveDest, data.id));
    },
    movePile: (data) => {
      dialogs().close();
      change((next) => moveAll(next, ui.move, ui.moveDest, data.id));
    },
    encFindMove: (data) => {
      const entry = ui.encFind.entries[Number(data.id)];
      openMove({ from: entry.pile, index: entry.index, code: entry.code });
    },
    pileMove: (data) => {
      const name = ui.focus.pile;
      openMove({ from: 'pile', name, index: Number(data.id), code: table().piles.find((pile) => pile.name === name).codes[Number(data.id)] });
    },
    enemyPursuit: () => change((next) => rules().toPursuit(next, focusEnemy(next).uid)),
    pursuitOpen: () => openPursuit(),
    pursuitHere: (data) => {
      const seat = actor(table());
      const one = (table().pursuit || [])[Number(data.id)];
      if (!seat || !one || !seat.at) {
        MKH.app.status('판에 선 조사자가 없어요.');
        return;
      }
      change((next) => rules().fromPursuit(next, one.uid, seat.at, seat.id));
    },
    pursuitPlace: (data) => {
      const one = (table().pursuit || [])[Number(data.id)];
      if (one) {
        pickPlace(MKH.text.josa('「' + cardOf(one.code).name + '」을(를) 출현시킬 장소를 판에서 눌러 주세요.'), (next, placeUid) =>
          rules().fromPursuit(next, one.uid, placeUid),
        );
      }
    },
    pursuitDiscard: (data) =>
      change((next) => {
        const one = (next.pursuit || [])[Number(data.id)];
        if (one) {
          next.pursuit = next.pursuit.filter((item) => item !== one);
          rules().shedAttached(next, one);
          next.enc.discard.push(one.code);
          rules().log(next, '추격 영역의 「' + cardOf(one.code).name + '」을(를) 조우 버린 더미로 버렸어요.');
        }
      }),
    pursuitMove: (data) => {
      const index = Number(data.id);
      openMove({ from: 'pursuit', index, code: table().pursuit[index].code });
    },
    enemyMoveAny: () => {
      const enemy = focusEnemy(table());
      openMove({ from: 'enemy', uid: enemy.uid, code: enemy.code });
    },
    threadJumpOpen: (data) => openJump(data.id),
    threadJump: (data) => {
      dialogs().close();
      change((next) => rules().jumpThread(next, ui.jumpDeck, Number(data.id)));
    },
    referenceOpen: () => openDialog('zoom', { code: rules().refFace(table()).code }),
    finishOpen: openFinish,
    ...ATLAS_ACTIONS,
    interludeList: openInterludeList,
    interludeOpen: (data) => openInterlude(data.id),
    storyAnswer,
    packPick,
    packsOpen: openPacks,
    askGo,
    interludeRun: (data) => change((next) => (next.interlude = Object.assign({}, next.interlude, { run: data.id }))),
    /* 두 갈래 막간(room/pairview.js): 좁은 칸에서 갈래 바꾸기 · 아직 안 고른 물음으로 가기. */
    pairTab: (data) => {
      ui.pairTab = data.id;
      show();
    },
    pairJump: (data) => {
      const ask = root().querySelector(`.pwside[data-side="${data.id}"] .stask:not(.picked), .pwside[data-side="${data.id}"] .stgive:not(.picked)`);
      if (ask) {
        ask.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    },
    interludeFold: () => {
      ui.interludeFold = !ui.interludeFold;
      show();
    },
    interludeClose: () => change((next) => rules().closeInterlude(next)),
    entryList: openEntryList,
    interludeWrite: writeInterlude,
    midOpen: (data) => openMiddle(data.id),
    midWrite: writeMiddle,
    logbookOpen: openLogbook,
    finishXp: (data) => {
      const pick = dialogs().finishPick;
      const before = pick.xp;
      pick.xp = step(pick.xp, data.by);
      /* 결말의 보너스가 더해져 있을 수 있어 같은 값으로 덮지 않고 바뀐 만큼만 옮긴다. */
      Object.values(pick.seats).forEach((row) => (row.xp = step(row.xp, pick.xp - before)));
      openDialog('finish', { table: table() });
    },
    finishResolutionPick: (data) => {
      pickResolution(data.id);
      openDialog('finish', { table: table() });
    },
    /* 끝내기 창의 「결말 글 읽기」. */
    finishTold: () => {
      const pick = dialogs().finishPick;
      pick.told = !pick.told;
      openDialog('finish', { table: table() });
    },
    finishSeatXp: (data) => stepSettle('xp', data),
    finishCard,
    finishSeatBody: (data) => stepSettle('physical', data),
    finishSeatMind: (data) => stepSettle('mental', data),
    finishSeatFate: (data) => {
      const row = dialogs().finishPick.seats[data.id];
      row.fate = { '': 'killed', killed: 'insane', insane: '' }[row.fate || ''];
      openDialog('finish', { table: table() });
    },
    finishNext,
    valeGo,
    finishGo,
    seatAddOpen: openSeatAdd,
    seatAdd: (data) => {
      const sheet = MKH.store.get('sheets', data.id);
      change((next) => rules().addSeat(next, sheet));
      host().putSpeakers([sheet]);
    },
    seatRemoveOpen: () =>
      openTargets('seatRemove', '', whoTargets(rules().seatList(table())), { title: '조사자 내리기', hint: '탁자에서 내릴 조사자를 눌러 주세요.' }),
    seatRemove: (data) => change((next) => rules().removeSeat(next, data.id)),
    leadOpen: () =>
      openTargets('leadPick', '', whoTargets(rules().seatList(table())), {
        title: '대표 조사자 바꾸기',
        hint: '대표 조사자가 될 조사자를 눌러 주세요.',
      }),
    leadPick: (data) => change((next) => rules().setLead(next, data.id)),
    /* 12-21 손 조작 넷: 단계 · 라운드 고치기, 무작위 고르기, 자산의 피해 · 공포 옮기기. */
    phaseFixOpen: () =>
      choose(
        '단계 · 라운드 손으로 고치기 — 지금 라운드 ' + table().round + ' · ' + rules().PHASES[table().phase] + ' 단계',
        'phaseFix',
        rules()
          .PHASES.map((name, index) => ['phase:' + index, name + ' 단계로' + (index === table().phase ? ' (지금)' : '')])
          .concat([
            ['round:-1', '라운드 수 −1'],
            ['round:1', '라운드 수 +1'],
          ]),
        '「다음 단계」를 잘못 눌렀을 때 쓰는 곳이에요. 단계가 하는 일(파멸 · 정비 · 강제 효과)은 하지 않고 표시만 바꿔요 — 이미 생긴 일은 되돌리기나 − + 로 고쳐 주세요.',
      ),
    phaseFix: (data) => {
      const [kind, value] = data.id.split(':');
      dialogs().close();
      change((next) => (kind === 'phase' ? rules().setPhaseByHand(next, Number(value)) : rules().setRoundByHand(next, Number(value))));
    },
    randomOpen: () =>
      choose(
        '무엇을 무작위로 고를까요?',
        'randomPick',
        rules().randomPickKinds(),
        '고른 것은 기록 · 채팅에 남아요. 탁자는 바꾸지 않아요 — 고른 뒤의 일은 손으로.',
      ),
    randomPick: (data) => {
      dialogs().close();
      let picked = '';
      change((next) => (picked = rules().randomPick(next, data.id, actor(next))));
      MKH.app.status(picked ? '무작위 — 「' + picked + '」' : '무작위로 고를 것이 없어요.');
    },
    cardHurtMoveOpen: (data) => {
      const [id, kind] = data.id.split('|');
      const uid = id.split(':')[1];
      ui.hurtMove = { seat: shownSeat(table()).id, uid, kind };
      openTargets('cardHurtMove', '', rules().hurtMoveTargets(table(), kind, uid), {
        title: (kind === 'damage' ? '피해' : '공포') + ' 1 옮기기',
        hint: '받을 조사자나 자산을 눌러 주세요.',
      });
    },
    cardHurtMove: (data) => {
      const move = ui.hurtMove;
      dialogs().close();
      change((next) => rules().moveHurt(next, next.seats[move.seat], move.uid, move.kind, data.id));
      if (ui.focus && ui.focus.reopen) {
        ui.focus.reopen();
      }
    },
    tableClear: () => choose('탁자를 치울까요?', 'tableClearYes', [['yes', '치우기 — 판 · 덱 · 손이 모두 사라져요']]),
    finishDiscard: () =>
      choose(
        '기록 없이 탁자를 비울까요?',
        'tableClearYes',
        [['yes', '비우기 — 캠페인 진행에 아무것도 적지 않고, 판 · 덱 · 손이 모두 사라져요(되돌릴 수 없어요)']],
        '진행에 결과를 남기려면 「닫기」로 닫고 「진행에 적기」를 눌러 주세요.',
      ),
    tableClearYes: () => {
      host().clear();
      dialogs().close();
      show();
    },
    threadOpen: (data) => openThread(data.id),
    advance: (data) => {
      const flipped = table()[data.id].codes[table()[data.id].at];
      change((next) => rules().advance(next, data.id));
      offerGive(flipped);
      offerFlip();
    },
    forkOpen: (data) => openFork(data.id),
    forkPick: (data) => {
      const [deckName, code] = data.id.split('|');
      change((next) => rules().chooseFork(next, deckName, code));
      dialogs().close();
    },
    actSwap: (data) => change((next) => rules().swapAct(next, data.id)),
    flipBranchOpen: () => openFlipBranch(),
    flipBranch: (data) => {
      const [question, option] = String(data.by).split(':').map(Number);
      change((next) => rules().flipBranchRun(next, data.id, question, option));
      dialogs().close();
      offerGive('');
    },
    flipOpen: (data) => {
      if (data.id && !table().flipChoice) {
        change((next) => rules().openFlip(next, data.id));
      }
      offerFlip();
    },
    flipChoose: (data) => change((next) => flipLine(next, Number(data.id))),
    flipLater: () => change((next) => rules().dismissFlip(next)),
    retreat: (data) => change((next) => rules().retreat(next, data.id)),
    actClues: (data) => change((next) => (next.act.clues = step(next.act.clues || 0, data.by))),
    payOpen: () => {
      if (rules().payBlocker(table())) {
        MKH.app.status(MKH.data.traitName(rules().payBlocker(table())) + ' 적이 판에 있어 단서를 낼 수 없어요(주요목적 글).');
        return;
      }
      ui.pay = rules().payDefault(table());
      openPay();
    },
    payBy: (data) => {
      const limit = table().seats[data.id].clues;
      ui.pay[data.id] = Math.min(limit, step(ui.pay[data.id] || 0, data.by));
      openPay();
    },
    payGo: (data) => {
      change((next) => {
        const paid = rules().payClues(next, ui.pay);
        const line = says().lastLog('단서 지불', next);
        if (paid && data.id === 'advance') {
          rules().advance(next, 'act');
        }
        return line;
      });
      offerFlip();
    },
    agendaDoom: (data) => change((next) => doomChange(next, next[data.id || 'agenda'], data.by, data.id || 'agenda')),
    trackWards: (data) => change((next) => rules().changeWards(next, data.id, Number(data.by))),
    nextPhase: () => thenDecide(() => change(nextPhase)),
    askOpen: (data) => openAsk(data.id),
    giveAskOpen: (data) => ACTIONS.asideGiveOpen({ id: String(table().aside.indexOf(data.id)) }),
    decideOpen: (data) => openDecide(data.id),
    woundStep: stepWounds,
    woundHub: (data) => openWounds(ui.wounds.id, { hub: data.id, moves: {} }),
    woundReset: () => openWounds(ui.wounds.id, { hub: ui.wounds.draft.hub, moves: {} }),
    woundDone: () => settleWounds(ui.wounds.draft),
    decidePick: pickDecide,
    attachOpen: (data) => openAttachPick(data.id),
    sideTake: (data) => {
      let at = -1;
      change((next) => {
        at = rules().sideTake(next, data.id);
      });
      if (at >= 0) {
        ui.shown = data.id;
        openHandCard(at);
      }
    },
    sideBuryPick: (data) => {
      const pick = ui.focus.sideBury;
      change((next) => rules().sideBury(next, pick.seatId, pick.name, pick.indexes[Number(data.id)]));
    },
    attachPick: (data) => {
      const [seatId, uid] = ui.focus.attachAsk.split('|');
      change((next) => rules().attachPick(next, seatId, uid, Number(data.id)));
      openAttachPick(ui.focus.attachAsk);
    },
    attachDone: () => {
      const [seatId, uid] = ui.focus.attachAsk.split('|');
      change((next) => rules().attachDone(next, seatId, uid));
    },
    cardAttachedPlay: playAttached,
    attachedCards: (data) => openAttachedCards(data.id),
    attachedPlayAt: (data) => {
      ui.focus.attached = ui.focus.indexes[Number(data.id)];
      playAttached();
    },
    attachedCardAt: (data) => openAttachedCard(ui.focus.host + '|' + ui.focus.indexes[Number(data.id)]),
    hostAttachedHand: (data) => change((next) => rules().detachCard(next, ui.focus.host, Number(data.id), true)),
    marketBuy: (data) => {
      const [seatId, uid] = ui.focus.host.split(':');
      change((next) => rules().marketBuy(next, seatId, uid, Number(data.id), ui.focus.peeked));
    },
    marketPass: () => {
      const [seatId, uid] = ui.focus.host.split(':');
      change((next) => rules().marketBuy(next, seatId, uid, -1, ui.focus.peeked));
    },
    bmReveal: (data) => change((next) => rules().blackMarketReveal(next, data.id)),
    bmOpen: () =>
      openDialog('pile', {
        title: '암시장 — 누구나 손에 있는 것처럼 낼 수 있어요',
        codes: (table().blackMarket || []).map((entry) => entry.code),
        takes: [['bmTake', '플레이']],
        note: '다음 조사 단계가 시작되면 남은 카드는 주인의 덱에 섞여요. 내는 사람은 지금 매트에 보이는(또는 내) 조사자예요.',
      }),
    bmTake: (data) => {
      const seat = actor(table());
      let at = -1;
      change((next) => {
        at = rules().blackMarketTake(next, seat.id, Number(data.id));
      });
      if (at >= 0) {
        ui.shown = seat.id;
        openHandCard(at);
      }
    },
    askPress: (data) => {
      const [seatId, uid, index] = data.id.split('|');
      change((next) => rules().pressButton(next, next.seats[seatId], rules().zoneItem(next.seats[seatId], 'play', uid), Number(index)));
    },
    encounterDraw: () => {
      thenDecide(() => change(drawEncounter));
      offerChoice();
    },
    encounterAll: () => {
      thenDecide(() => change((next) => says().drawn(next, rules().drawEncounterForAll(next))));
    },
    shownCard: (data) => openShownCard(Number(data.id)),
    revealsOpen: () => openReveals(),
    shownClear: () => change((next) => rules().clearShown(next)),
    shownThreat: () => change((next) => rules().shownToThreat(next, ui.focus.index)),
    shownChoose: (data) => change((next) => rules().chooseReveal(next, ui.focus.index, Number(data.id)) && ''),
    shownAgendaSide: () => change((next) => rules().shownTo(next, ui.focus.index, 'agendaSide')),
    shownThread: (data) => change((next) => rules().shownTo(next, ui.focus.index, 'thread', data.id)),
    threadAttachedOpen: (data) => openThreadAttached(data.id),
    threadAttachedDo: (data) => {
      const [to, seatId] = String(data.id).split(':');
      change((next) => rules().leaveThread(next, ui.focus.threadCard, to, seatId || ''));
    },
    sideOpen: (data) => openAgendaSide(data.id),
    sideDiscard: () => change((next) => rules().leaveAgendaSide(next, ui.focus.side, '')),
    sideThreat: (data) => change((next) => rules().leaveAgendaSide(next, ui.focus.side, data.id)),
    shownReveal: () => {
      change((next) => rules().revealShown(next, ui.focus.index));
      dialogs().close();
    },
    sceneButton: (data) => sceneButton(Number(data.id)),
    tableCounter: (data) => change((next) => (next.counters[Number(data.id)].value += Number(data.by))),
    /* 12-20 15:56 망령 「수동 조작이 불가한 것들」: 시나리오가 두지 않은 수치(깊이 · 심연의 힘 · 소란 · 날짜 …)를 손으로 — 손으로 더한 것만 이름 고치기 · 지우기. */
    tableCounterAdd: () => {
      dialogs().close();
      change((next) => (next.counters = (next.counters || []).concat({ name: '수치', value: 0, manual: true })));
    },
    tableCounterName: (data) =>
      change((next) => next.counters[Number(data.id)] && (next.counters[Number(data.id)].name = data.text.trim() || '수치')),
    /* 12-22 이름표: 적 · 장소 · 영역 카드 창의 이름 칸 — 비우면 뗀다. */
    thingTag: (data) =>
      change((next) => {
        const cards = rules()
          .seatList(next)
          .flatMap((seat) => seat.play.concat(seat.threat));
        const thing = next.enemies.concat(next.places, cards).find((one) => one.uid === data.id);
        if (thing) {
          rules().setTag(next, thing, data.text);
        }
      }),
    memoDrop: (data) => change((next) => rules().dropMemo(next, data.id)),
    tableCounterDrop: (data) => change((next) => (next.counters = next.counters.filter((item, index) => index !== Number(data.id)))),
    pileMenu: (data) => openPileMenu(data.id),
    pileDo: (data) => PILE_DOES[data.id](ui.focus.pile),
    encounterMenu: () => openEncounterDeck(),
    encounterDo: (data) => {
      const top = /^top(\d+)$/.exec(data.id);
      if (top) {
        change((next) => rules().discardEncounterTop(next, Number(top[1])));
      } else if (data.id === 'setAside' || data.id === 'setGone') {
        choose(
          data.id === 'setAside' ? '어느 조우 세트를 따로 둘까요?' : '어느 조우 세트를 게임에서 뺄까요?',
          data.id === 'setAside' ? 'encSetAside' : 'encSetGone',
          rules()
            .encounterSets(table())
            .map((item) => [item.set, item.name + ' — ' + item.count + '장']),
          '조우 덱과 버린 더미에 있는 세트만 보여요.',
        );
      } else if (data.id === 'search' || data.id === 'discard' || data.id === 'both') {
        openEncounterSearch(data.id === 'search' ? 'deck' : data.id);
      } else {
        change((next) => rules().shuffleEncounter(next, data.id === 'shuffleAll'));
      }
    },
    encSetAside: (data) => change((next) => rules().asideSetByHand(next, data.id)),
    encSetGone: (data) => change((next) => rules().purgeSetByHand(next, data.id)),
    encTopLook: (data) => openEncTop(Number(data.id)),
    encTopTo: (data) => {
      const [dest, index] = data.id.split(':');
      change((next) => rules().moveCard(next, { from: 'deck', index: Number(index) }, dest));
      /* 본 카드가 빠진 자리만큼 덜 본다(다음 카드가 새로 보이지 않게). */
      openEncTop(ui.encTop - (dest === 'deckTop' ? 0 : 1));
    },
    encTopUnder: (data) => {
      changeSeat((seat, next) => rules().gloriaUnder(next, seat, Number(data.id)));
      openEncTop(ui.encTop - 1);
    },
    encTopMove: (data) => openMove({ from: 'deck', index: Number(data.id), code: table().enc.deck[Number(data.id)] }),
    enemyAttacks: () => thenDecide(() => change((next) => rules().enemyAttacks(next) || says().lastLog('적 단계', next))),
    tokenDraw: () => thenDecide(() => change(drawToken)),
    drawnToken: (data) => {
      ui.drawnPick = ui.drawnPick === Number(data.id) ? -1 : Number(data.id);
      show();
    },
    drawnDo: (data) => {
      const index = ui.drawnPick;
      ui.drawnPick = -1;
      change((next) => rules().dropDrawn(next, index, data.id === 'only'));
    },
    tokenReturn: () => change((next) => rules().returnTokens(next, true)),
    tokenBack: (data) => change((next) => rules().dropDrawn(next, Number(data.id), false)),
    bagMenu: () => openDialog('bag', { table: table() }),
    bagFold: () => {
      ui.bagOpen = !ui.bagOpen;
      show();
    },
    emptySlotsToggle: () => flipSwitch('emptySlots'),
    seatsCollapse: () => flipSwitch('seatsFold'),
    /* 17:01 망령 「스킬은 판정 끝내기 외에도 접고 펴고 할 수 있으면」: 판정 띠 접기 — 이 화면에서만, 그 판정 동안만(새 판정은 펴서 뜬다). */
    testFold: () => {
      const test = table().test;
      ui.testFold = ui.testFold === testKey(test) ? '' : testKey(test);
      show();
    },
    bagCollapse: () => flipSwitch('bagFold'),
    handFold: () => {
      ui.handFolded = !ui.handFolded;
      show();
    },
    moodToggle: () => {
      ui.moods = !ui.moods;
      show();
    },
    handPeek: () => {
      const seat = shownSeat(table());
      ui.peek[seat.id] = !ui.peek[seat.id];
      show();
    },
    undoLast,
    redoLast,
    undoTo: (data) => undoTo(Number(data.id)),
    logOpen: () => openDialog('log', { table: table(), book: logBook, filter: ui.logFilter }),
    logFilter: (data) => {
      ui.logFilter = data.id;
      openDialog('log', { table: table(), book: logBook, filter: ui.logFilter });
    },
    mulliganOpen: () => {
      ui.mulliganPicks = [];
      openMulligan();
    },
    mulliganPick: (data) => pickMulligan(Number(data.id)),
    mulliganGo: () => finishMulligan(ui.mulliganPicks),
    mulliganKeep: () => finishMulligan([]),
    setupManualBag: () => {
      dialogs().setupPick.manualBag = !dialogs().setupPick.manualBag;
      openDialog('setup');
    },
    /* 12-17 03:51 주머니 창의 「캠페인 ±」: 이 탁자의 주머니와 끝낼 때 진행에 적을 캠페인 변화(table.campaignBag)를 같이. */
    campaignBagChange: (data) => {
      ui.opened = true;
      change((next) => rules().campaignBagChange(next, data.id, Number(data.by)));
    },
    pileExplore: () => {
      dialogs().close();
      drawPile(EXPLORE_PILE, 'explorePile');
    },
    bagChange: (data) => {
      ui.opened = true;
      change((next) => rules().changeBag(next, data.id, Number(data.by)));
    },
    place: (data) => pressPlace(data.id),
    placeGrip: (data) => pickPlaceCell(data.id),
    pickOutside: () => finishPlacePick(''),
    pickExtra: (data) => takeTargetExtra(Number(data.id)),
    targetPlaces: () => pickTargetPlace(ui.placeAsk),
    asideGive: (data) => change((next) => rules().giveAside(next, ui.focus.index, data.id)),
    placeMove: () => changeActor((seat, next) => rules().moveSeat(next, seat, ui.focus.uid, true)),
    /* 12-20 16:28 망령 「시나리오 조작도 검토」: 「모든 조사자를 X 로 옮긴다」 — 행동 없이, 교전한 적은 따라오고 들어온 뒤 효과는 그대로. */
    placeAllHere: () =>
      change((next) =>
        rules().moveTogether(
          next,
          rules()
            .standingSeats(next)
            .filter((seat) => seat.at && seat.at !== ui.focus.uid),
          ui.focus.uid,
        ),
      ),
    placeMoveFree: () => changeActor((seat, next) => rules().moveSeat(next, seat, ui.focus.uid, false)),
    /* 12-14 망령 「정확힌 지정해서 배치할 수 있는 버튼」: 판 위 띠의 단추 — 판에서 장소를 눌러 시작 장소를 정한다(data.id 가 있으면 그 조사자만). */
    startPick: (data) =>
      pickPlace(
        data.id ? '「' + table().seats[data.id].name + '」의 시작 장소를 판에서 눌러 주세요.' : '모두의 시작 장소를 판에서 눌러 주세요.',
        (next, placeUid) =>
          unplaced(next)
            .filter((seat) => placeUid && (!data.id || seat.id === data.id))
            .forEach((seat) => rules().moveSeat(next, seat, placeUid, false)),
      ),
    placeStartAll: () => change((next) => unplaced(next).forEach((seat) => rules().moveSeat(next, seat, ui.focus.uid, false))),
    placeInvestigate: () => startTest('investigate', ui.focus.uid),
    placeKeyTake: (data) => changeActor((seat, next) => rules().takeKey(next, seat, ui.focus.uid, Number(data.id))),
    placeKeyDrop: (data) => changeActor((seat, next) => rules().dropKey(next, seat, Number(data.id))),
    placeTest: (data) => changeActor((seat, next) => rules().startPlaceTest(next, seat, ui.focus.uid, Number(data.id))),
    placeReveal: () => change((next) => rules().toggleReveal(next, focusPlace(next))),
    placeFlip: () => change((next) => rules().flipPlace(next, ui.focus.uid)),
    placeBarrier: (data) => change((next) => rules().setBarrier(next, ui.focus.uid, data.id, Number(data.by))),
    placeBarrierOpen: () => {
      const place = rules().placeOf(table(), ui.focus.uid);
      const uid = place.uid;
      choose(
        '「' + MKH.data.placeName(place) + '」에서 어느 쪽 길에 방벽을 놓을까요?',
        'placeBarrierAdd',
        rules()
          .barrierSides(table(), place)
          .map((other) => [other.uid, '「' + cardOf(other.code).name + '」 쪽 (지금 ' + rules().barrierBetween(table(), uid, other.uid) + '개)']),
        '방벽이 있는 길은 이동 행동으로 건널 수 없어요. 치울 때는 장소 창의 방벽 칸 − 로.',
      );
    },
    placeRoadOpen: () => {
      const uid = ui.focus.uid;
      const others = table().places.filter((place) => place.uid !== uid);
      pickPlace(
        '어느 장소와 길을 이을까요? (손으로 이어 둔 길이면 끊어요)',
        (next, picked) => {
          const [from, to] = [uid, picked].map((one) => rules().placeOf(next, one));
          rules().setRoad(next, from, to, !rules().roadBetween(from, to));
        },
        others.map((place) => place.uid),
      );
    },
    placeBarrierAdd: (data) => {
      const uid = ui.focus.uid;
      dialogs().close();
      change((next) => rules().setBarrier(next, uid, data.id, 1));
    },
    placeClue: (data) => change((next) => (focusPlace(next).clues = step(focusPlace(next).clues, data.by))),
    placeFlood: (data) => change((next) => rules().setFlood(focusPlace(next), (focusPlace(next).flood || 0) + Number(data.by))),
    placeCivilians: (data) => change((next) => rules().setCivilians(focusPlace(next), Number(data.by))),
    placeFarm: (data) => change((next) => rules().setFarm(focusPlace(next), data.id, Number(data.by))),
    placeMark: (data) => change((next) => (focusPlace(next).marks = step(focusPlace(next).marks || 0, data.by))),
    placeShroud: (data) => change((next) => (focusPlace(next).shroudBy = step(focusPlace(next).shroudBy || 0, data.by, -9))),
    agendaLimitBy: (data) => change((next) => (next[data.id].limitBy = step(next[data.id].limitBy || 0, data.by, -9))),
    placeIncur: () => change((next) => rules().incurByHand(next, focusPlace(next).uid)),
    threadRes: (data) => change((next) => (next[data.id].res = step(next[data.id].res || 0, data.by))),
    placeExpose: exposeHere,
    placeDoom: (data) => change((next) => doomChange(next, focusPlace(next), data.by)),
    placeShift: () => pickPlaceCell(ui.focus.uid),
    gapAway: () => {
      dialogs().close();
      change((next) => rules().gapAway(next, focusPlace(next)));
    },
    skyAway: () => {
      dialogs().close();
      change((next) => rules().skyLeave(next, [focusPlace(next)]));
    },
    placeRemove: () => change((next) => rules().removePlace(next, focusPlace(next))),
    placeDetach: () => change((next) => rules().detachPlace(next, focusPlace(next))),
    placeResign: () => changeActor((seat, next) => rules().resignSeat(next, seat, true)),
    placeTake: (data) => changeActor((seat, next) => rules().takeAttached(next, seat, focusPlace(next), Number(data.id))),
    attachedOpen: (data) => openAttached(data.id),
    attachedTake: (data) => change((next) => rules().takeAttached(next, next.seats[data.id], focusPlace(next), ui.focus.attached)),
    attachedThreat: (data) => change((next) => rules().takeAttached(next, next.seats[data.id], focusPlace(next), ui.focus.attached, 'threat')),
    attachedVictory: () => change((next) => rules().moveAttached(next, focusPlace(next), ui.focus.attached, 'victory')),
    /* 12-20 올가미 덫 · 곰 덫: 장소에 붙은 카드를 들어온 적에게 옮겨 붙인다. */
    attachedToCardOpen: () => {
      const item = (focusPlace(table()).attach || [])[ui.focus.attached];
      ui.placeAttach = { uid: ui.focus.uid, index: ui.focus.attached };
      openHosts('attachedToCard', (item && item.code) || item);
    },
    attachedToCard: (data) => change((next) => rules().placeAttachedToCard(next, ui.placeAttach.uid, ui.placeAttach.index, data.id)),
    attachedDiscard: () => change((next) => rules().moveAttached(next, focusPlace(next), ui.focus.attached, 'discard')),
    /* 12-17 02:25 망령 「출현 말고 이동도 뭐 비슷하게」: 옮겨 붙일 장소도 그림 타일 창 대신 판 위에서(지금 장소 말고 모두 빛남). */
    attachedStand: () => {
      const { uid, attached } = ui.focus;
      dialogs().close();
      change((next) => rules().moveAttached(next, rules().placeOf(next, uid), attached, uid));
    },
    attachedMoveOpen: () => {
      const from = ui.focus.uid;
      const index = ui.focus.attached;
      const item = (focusPlace(table()).attach || [])[index] || {};
      const code = item.code || item;
      pickPlace(
        MKH.text.josa('「' + cardOf(code).name + '」을(를) 옮겨 붙일 장소를 판에서 눌러 주세요.'),
        (next, placeUid) =>
          rules().moveAttached(
            next,
            next.places.find((place) => place.uid === from),
            index,
            placeUid,
          ),
        table()
          .places.map((place) => place.uid)
          .filter((uid) => uid !== from),
      );
    },
    placeUnder: () => change((next) => rules().revealUnder(next, focusPlace(next))),
    vehicleOpen: (data) => openVehicle(data.id),
    vehicleBoard: () => changeActor((seat, next) => rules().boardVehicle(next, seat, ui.focus.vehicle)),
    vehicleLeave: () => changeActor((seat, next) => rules().leaveVehicle(next, seat, ui.focus.vehicle)),
    vehicleDriver: (data) => change((next) => rules().setDriver(next, ui.focus.vehicle, data.id)),
    vehicleFlip: () => changeActor((seat, next) => rules().flipVehicle(next, seat, ui.focus.vehicle)),
    vehicleDamage: (data) =>
      change((next) => {
        const vehicle = rules().vehicleByUid(next, ui.focus.vehicle);
        vehicle.damage = step(vehicle.damage || 0, data.by);
      }),
    vehicleMove: () => pickVehiclePlace(false),
    vehicleLaunch: () => {
      const uid = ui.focus.vehicle;
      const vehicle = rules().vehicleByUid(table(), uid);
      pickPlace(
        '로켓선이 갈 장소를 판에서 눌러 주세요.',
        (next, placeUid) => rules().launchVehicle(next, actor(next) || {}, uid, placeUid),
        rules()
          .launchTargets(table(), vehicle)
          .map((place) => place.uid),
      );
    },
    vehicleCartStep: () => thenDecide(() => change((next) => rules().stepMineCart(next, ui.focus.vehicle))),
    vehicleFacing: (data) => change((next) => rules().setFacing(next, ui.focus.vehicle, data.id)),
    vehicleForceLeave: () =>
      changeActor((seat, next) => {
        const ride = rules().vehicleOf(next, seat);
        if (ride) {
          rules().forceLeave(next, seat, ride);
        }
      }),
    vehicleForceBoard: () => changeActor((seat, next) => rules().forceBoard(next, seat, ui.focus.vehicle)),
    vehicleMoveFree: () => pickVehiclePlace(true),
    vehicleRemove: () => {
      change((next) => rules().removeVehicle(next, ui.focus.vehicle));
      dialogs().close();
    },
    sideButton: (data) => {
      const uid = ui.focus.side;
      changeActor((seat, next) => {
        const item = (next.agendaSide || []).find((entry) => entry.uid === uid);
        if (item) {
          rules().pressButton(next, seat, { code: item.code, uid: item.uid }, Number(data.id));
        }
      });
    },
    placeMirage: () => {
      const uid = ui.focus.uid;
      changeActor((seat, next) => rules().mirageFlip(next, rules().placeOf(next, uid), seat));
      dialogs().close();
    },
    placeInfest: () => {
      change((next) => rules().toggleInfest(next, rules().placeOf(next, ui.focus.uid)));
      dialogs().close();
    },
    placeVeil: () => {
      const uid = ui.focus.uid;
      let lifted = false;
      changeActor((seat, next) => {
        lifted = rules().liftVeil(next, seat, rules().placeOf(next, uid));
      });
      const place = rules().placeOf(table(), uid);
      if (lifted && place) {
        openDialog('sheet', {
          title: '「' + MKH.data.placeName(place) + '」 장막 — 뒷면',
          code: place.code,
          textSide: 'back',
          artBack: true,
          note: '뒷면 글대로 해 주세요(신의 징표 같은 표시는 참조 카드의 자원 칸 · 장소 표시 토큰으로).',
          secondary: storyButtons({ story: placeStory(place), place: uid, front: place.code }).concat([
            ['zoomBack', '뒷면 크게 보기', { id: place.code }],
          ]),
        });
      }
    },
    placeStoryRead: () => openPlaceStory(ui.focus.uid),
    storyDo: () => {
      if (!thenDecide(() => change((next) => rules().storyResolve(next, ui.story)))) {
        dialogs().close();
      }
    },
    placeEnemyFlip: () => {
      change((next) => rules().flipToEnemy(next, focusPlace(next)));
      dialogs().close();
    },
    placeLocationFlip: () => {
      change((next) => rules().flipToLocation(next, focusPlace(next)));
      dialogs().close();
    },
    placeUnderDraw: () => changeActor((seat, next) => rules().drawUnder(next, seat, focusPlace(next))),
    slot: (data) => {
      const { done, at } = ui.pick;
      ui.pick = null;
      if (at) {
        at(Number(data.row), Number(data.col));
        return;
      }
      change((next) => done(next, Number(data.row), Number(data.col)));
    },
    cancelPick: () => {
      ui.pick = null;
      ui.placePick = null;
      ui.miniPick = null;
      show();
    },
    enemy: (data) => openEnemy(data.id),
    enemyFight: () => startTest('fight', ui.focus.uid),
    enemyEvade: () => startTest('evade', ui.focus.uid),
    enemyDamage: (data) => change((next) => (focusEnemy(next).damage = step(focusEnemy(next).damage, data.by))),
    enemyClue: (data) => change((next) => (focusEnemy(next).clues = step(focusEnemy(next).clues || 0, data.by))),
    enemyDoom: (data) => change((next) => doomChange(next, focusEnemy(next), data.by)),
    enemyMutation: (data) => change((next) => (focusEnemy(next).mutations = step(focusEnemy(next).mutations || 0, data.by))),
    enemyRandomMove: () => change((next) => rules().moveEnemyRandom(next, focusEnemy(next))),
    boardZoom: (data) => stepZoom(Number(data.by)),
    boardZoomFit: zoomFit,
    /* 12-21: 장소 끌기 = 판 넘기기(기본) ↔ 장소 옮기기. 이 화면에서만, 새로 열면 꺼져 있다. */
    /* 12-21 「보드 고정」 체크: 보드 칸을 맵 아래에 둘지, 채팅 칸의 「보드」 탭에 둘지(room/embed.js toggleMatPin — 이 브라우저에 기억). */
    matPinToggle: () => MKH.room.toggleMatPin(),
    placeMoveToggle: () => {
      ui.movePlaces = !ui.movePlaces;
      show();
    },
    enemyAttackOpen: () => openEnemyAttack(),
    enemyAttack: (data) => change((next) => enemyAttackSays(next, data.id)),
    enemyModsOpen: () => {
      ui.enemyMods = ui.focus.uid;
      openEnemy(ui.focus.uid);
    },
    enemyMod: (data) =>
      change((next) => {
        const enemy = focusEnemy(next);
        enemy.mods = Object.assign({}, enemy.mods, { [data.id]: step((enemy.mods || {})[data.id] || 0, data.by, -9) });
      }),
    enemyExhaust: () => change((next) => (focusEnemy(next).exhausted = !focusEnemy(next).exhausted)),
    enemyEngageOpen: () =>
      openTargets('enemyEngage', focusEnemy(table()).code, whoTargets(rules().seatList(table()), [['', '교전 해제']]), {
        title: '교전 상대 (행동 없이)',
        hint: '카드 효과로 교전하거나 풀 때 써요. 행동을 쓰는 교전은 「교전하기」예요.',
      }),
    enemyEngage: (data) => change((next) => rules().engageByHand(next, focusEnemy(next), data.id)),
    /* 12-23 00:57 「교전 행동 메뉴가 없음」: 적 창 · 판정 창 · 행동 줄에서 — 행동 1. 후보가 하나면 바로, 여럿이면 그림으로 고른다. */
    engageAct: (data) => {
      dialogs().close();
      changeActor((seat, next) => rules().engageAction(next, seat, data.id) && '');
    },
    engageOpen: openEngage,
    /* 12-17 02:25: 적 옮기기도 판 위에서 장소를 누른다(「판 밖에 두기」 단추도 그 띠에). */
    enemyMoveOpen: () => {
      const uid = ui.focus.uid;
      pickPlace(MKH.text.josa('「' + cardOf(focusEnemy(table()).code).name + '」을(를) 옮길 장소를 판에서 눌러 주세요.'), (next, placeUid) =>
        rules().moveEnemyTo(
          next,
          next.enemies.find((enemy) => enemy.uid === uid),
          placeUid,
        ),
      );
    },
    enemyDefeat: () => change(defeatEnemy),
    /* 12-13 망령 「GM 으로 진행할 때 화자 변경 좀 편했으면」: 적 창에서 바로 그 적을 채팅 화자로(웹툴 화자 줄에도 판 위의 적이 선다). */
    enemyFlip: () => change((next) => rules().flipEnemy(next, ui.focus.uid)),
    enemySpeak: () => {
      dialogs().close();
      host().speakAs(cardOf(focusEnemy(table()).code).name);
    },
    enemyDiscard: () => change((next) => rules().discardEnemy(next, ui.focus.uid)),
    seatShow: (data) => {
      ui.shown = host().isGm() && ui.shown === data.id ? '' : data.id;
      show();
    },
    seatDamage: (data) => changeSeat((seat) => byHand(seat, 'damage', data.by)),
    seatHorror: (data) => changeSeat((seat) => byHand(seat, 'horror', data.by)),
    giveOpen: () => {
      const seat = shownSeat(table());
      const options = GIVE_AMOUNTS.filter(([kind, count]) => (count === 'all' ? seat[kind] > 1 : seat[kind] >= count)).map(([kind, count, label]) => [
        kind + ':' + count,
        label,
      ]);
      if (!options.length) {
        MKH.app.status('넘길 자원 · 단서가 없어요.');
        return;
      }
      choose(seat.name + ' — 무엇을 넘길까요?', 'givePick', options, '카드 효과로 넘길 때 써요. 받을 사람은 다음 창에서 골라요.');
    },
    givePick: (data) => {
      ui.give = { from: shownSeat(table()).id, what: data.id };
      const others = rules()
        .seatList(table())
        .filter((one) => one.id !== ui.give.from);
      openTargets('giveTo', shownSeat(table()).code, whoTargets(others), { title: '누구에게 넘길까요?' });
    },
    giveTo: (data) => {
      dialogs().close();
      const [kind, count] = ui.give.what.split(':');
      change((next) => rules().giveTo(next, ui.give.from, data.id, kind, count));
    },
    seatResources: (data) => changeSeat((seat) => (seat.resources = step(seat.resources, data.by))),
    seatClues: (data) => changeSeat((seat) => (seat.clues = step(seat.clues, data.by))),
    seatDoom: (data) => changeSeat((seat) => (seat.doom = step(seat.doom || 0, data.by))),
    seatAlarm: (data) => changeSeat((seat) => (seat.alarm = step(seat.alarm || 0, data.by))),
    seatActions: (data) => changeSeat((seat) => (seat.actions = step(seat.actions, data.by))),
    seatOnce: () => changeSeat((seat) => (seat.once = !seat.once)),
    seatCounterAdd: () =>
      changeSeat((seat) => (seat.counters = (seat.counters || []).concat({ id: 'c' + Date.now().toString(36), label: '카운터', value: 0 }))),
    seatCounter: (data) =>
      changeSeat((seat) => counterOf(seat, data.id) && (counterOf(seat, data.id).value = step(counterOf(seat, data.id).value, data.by, -99))),
    seatCounterName: (data) => changeSeat((seat) => counterOf(seat, data.id) && (counterOf(seat, data.id).label = data.text.trim() || '카운터')),
    seatCounterDrop: (data) => changeSeat((seat) => (seat.counters = (seat.counters || []).filter((item) => item.id !== data.id))),
    seatMod: (data) => changeSeat((seat) => rules().changeSeatMod(seat, data.id, Number(data.by))),
    seatSlot: (data) => changeSeat((seat) => rules().changeSlot(seat, data.id, Number(data.by))),
    seatDraw: () => changeSeat((seat, next) => rules().drawCard(next, seat, true)),
    seatGain: () => changeSeat((seat, next) => rules().gainResource(next, seat)),
    startTurn: () => changeSeat((seat, next) => rules().startTurn(next, seat)),
    endTurn: () => changeSeat((seat, next) => endTurnLine(next, seat)),
    spawnOpen: (data) => openSpawnPick(data.id),
    moveAskOpen: (data) => openMoveAsk(data.id),
    locusAskOpen: (data) => openLocusAsk(data.id),
    doomAskPut: (data) => change((next) => rules().doomAskPut(next, data.id)),
    attachedTest: (data) => {
      const place = rules().placeOf(table(), ui.focus.uid);
      const item = place && (place.attach || [])[ui.focus.attached];
      if (item) {
        changeActor((seat, next) => rules().startPlaceTest(next, seat, ui.focus.uid, Number(data.id), item.code || item));
        dialogs().close();
      }
    },
    enemySwarmAdd: () => change((next) => rules().addSwarmCards(next, focusEnemy(next), 1)),
    enemySwarmDrop: () => change((next) => rules().dropSwarmCard(next, focusEnemy(next))),
    placeButton: (data) => pressPlaceButton(Number(data.id)),
    enemyButton: (data) => thenDecide(() => changeActor((seat, next) => rules().pressButton(next, seat, focusEnemy(next), Number(data.id)))),
    enemyRes: (data) => change((next) => (focusEnemy(next).res = step(focusEnemy(next).res || 0, data.by))),
    attachedButton: (data) => {
      const place = rules().placeOf(table(), ui.focus.uid);
      if (place && (place.attach || [])[ui.focus.attached]) {
        thenDecide(() =>
          changeActor((seat, next) => rules().pressButton(next, seat, rules().laidCard(focusPlace(next), ui.focus.attached), Number(data.id))),
        );
      }
    },
    attachedClue: (data) => change((next) => attachedCount(next, 'clues', data.by)),
    attachedRes: (data) => change((next) => attachedCount(next, 'res', data.by)),
    attachedDoom: (data) => change((next) => attachedCount(next, 'doom', data.by)),
    attachedToken: (data) => change((next) => attachedCount(next, 'tokens', data.by)),
    attachedDamage: (data) => change((next) => attachedCount(next, 'damage', data.by)),
    attachedHorror: (data) => change((next) => attachedCount(next, 'horror', data.by)),
    attachedExhaust: () =>
      change((next) => {
        const card = rules().laidCard(focusPlace(next), ui.focus.attached);
        card.exhausted = !card.exhausted;
      }),
    placeButtonTarget: (data) =>
      thenDecide(() => changeActor((seat, next) => rules().pressButton(next, seat, focusPlace(next), ui.pendingButton, data.id))),
    placeAround: (data) => change((next) => (focusPlace(next).around = step(focusPlace(next).around || 0, data.by))),
    threadButton: (data) => {
      const [deckName, index] = data.id.split('|');
      thenDecide(() => changeActor((seat, next) => rules().pressButton(next, seat, threadCard(next, deckName), Number(index))));
    },
    enemyKeyTake: (data) => changeActor((seat, next) => rules().takeEnemyKey(next, seat, ui.focus.uid, Number(data.id))),
    enemyKeyPut: (data) => changeActor((seat, next) => rules().putEnemyKey(next, seat, ui.focus.uid, Number(data.id))),
    testSpend: (data) => change((next) => rules().setSpent(next, data.id, Number(data.by))),
    handBeneath: () => {
      changeSeat((seat, next) => rules().placeBeneath(next, seat, ui.focus.index));
      dialogs().close();
    },
    seatRevive: () => changeSeat((seat, next) => rules().reviveSeat(next, seat)),
    seatDefeat: () => changeSeat((seat, next) => rules().defeatByHand(next, seat)),
    testMenu: openTestMenu,
    testStart: (data) => startTest(data.id, data.id === 'investigate' ? actor(table()).at : ''),
    testMenuGo: (data) => {
      dialogs().close();
      startTest(data.id, data.target || '');
    },
    testAct: (data) => pressTestAct(data.id, Number(data.by)),
    testHandCard: (data) => {
      dialogs().close();
      openHandCard(Number(data.id), false);
    },
    testKinds: () => {
      const key = testKey(table().test);
      ui.testKinds = ui.testKinds === key ? '' : key;
      show();
    },
    skillTest: (data) => (table().test ? openTestMenu() : startTest(data.id, '')),
    testKind: (data) => {
      ui.testKinds = '';
      chooseTestKind(data.id);
    },
    testRetarget: () => pickTestFoe(table().test.kind, true),
    testFoe: (data) => {
      dialogs().close();
      change((next) => rules().setTestKind(next, ui.pendingTestKind, data.id));
    },
    testSkill: (data) => {
      ui.testKinds = '';
      change((next) => rules().setTestSkill(next, data.id));
    },
    testMod: (data) => change((next) => (next.test.mod = step(next.test.mod, data.by, -99))),
    testAmount: (data) => change((next) => (next.test.amount = step(next.test.amount || 1, data.by, 1))),
    testDifficulty: (data) => change((next) => (next.test.difficulty = step(next.test.difficulty, data.by))),
    /* 12-09 「회합」 진행에서 「단서 발견」 · 「피해 1」을 누른 뒤에도 판정 띠가 남아 「판정 끝내기」를 또 눌러야 했다 — 마무리 동작을 누르면 판정도 같이 끝낸다.
       무기의 추가 피해처럼 더 넣을 것은 적 창에서 손으로. */
    /* 12-14: 실패 효과(카드 · 기호 토큰)를 받았는데 적의 되받아치기(보복 · 경계)도 남아 있으면 판정을 열어 둔다 — 그 단추가 사라지지 않게. */
    outcome: (data) =>
      change((next) => {
        const strikeLeft = data.id === 'failEffects' && rules().strikeBack(next);
        rules().applyOutcome(next, data.id);
        if (!strikeLeft) {
          rules().endTest(next);
        }
      }),
    testEnd: () => thenDecide(() => change((next) => rules().endTest(next))),
    testEndBare: () => thenDecide(() => change((next) => rules().endTest(next, true))),
    placeFind: () => change((next) => findClue(next)),
    failChoose: (data) => change((next) => rules().chooseFail(next, Number(data.id))),
    handCard: (data) => pressHandCard(Number(data.id)),
    handCommit: () => toggleCommit(ui.focus.index),
    handPlay: (data) => playOrAttach(Number(data.by)),
    handPlayFor: (data) => changeSeat((mine, next) => rules().playForOther(next, mine, ui.focus.index, Number(data.by), data.id)),
    handPlayTarget: (data) => {
      const { index, pay } = ui.pendingPlay;
      const code = shownSeat(table()).hand[index];
      thenDecide(() => changeSeat((seat, next) => playCard(next, seat, pay, data.id, index)));
      searchOnPlay(code, data.id);
    },
    handAttachTo: (data) => changeSeat((seat, next) => rules().playAttached(next, seat, ui.pendingAttach.index, ui.pendingAttach.pay, data.id)),
    shownAttachOpen: () => {
      const item = rules().shownList(table())[ui.focus.index];
      const seat = table().seats[item.seat] || shownSeat(table());
      openAttachTargets('shownAttachTo', item.code, rules().attachCandidates(table(), seat, item.code));
    },
    shownAttachTo: (data) => change((next) => rules().shownToCard(next, ui.focus.index, data.id)),
    /* 12-17 02:30: 카드에 붙은 카드의 동작 — 장소에 부착한 카드의 attachedOpen · attachedDiscard 와 같은 이름이라 뒤의 것이 앞의 것을 덮어
       장소에 붙은 카드(잠긴 문 등)를 눌러도 아무 창이 안 떴다(12-15 부터). 이름을 따로 둔다. */
    cardAttachedOpen: (data) => openAttachedCard(data.id),
    cardAttachedDiscard: () => change((next) => rules().detachCard(next, ui.focus.host, ui.focus.attached, false)),
    attachedToHand: () => change((next) => rules().detachCard(next, ui.focus.host, ui.focus.attached, true)),
    cardAttachedFlip: () => change((next) => rules().flipCardAttached(next, ui.focus.host, ui.focus.attached)),
    attachedFlip: () => change((next) => rules().flipPlaceAttached(next, ui.focus.uid, ui.focus.attached)),
    zoneFlip: () => changeSeat((seat, next) => rules().flipZoneItem(next, seat, ui.focus.zone, ui.focus.uid)),
    cardAttachedButton: (data) =>
      thenDecide(() =>
        change((next) => {
          const card = rules().attachedOn(rules().cardHost(next, ui.focus.host), ui.focus.attached);
          rules().pressButton(next, rules().attachedUser(next, ui.focus.host, card), card, Number(data.id));
        }),
      ),
    cardAttachedShift: () => thenDecide(() => change((next) => rules().shiftHeldKey(next, ui.focus.host, ui.focus.attached))),
    seatGrantDrop: (data) => changeSeat((seat, next) => rules().dropGrant(next, seat, Number(data.id))),
    cardAttachedExhaust: () => change((next) => rules().exhaustAttached(next, ui.focus.host, ui.focus.attached)),
    handButton: (data) => pressHandButton(Number(data.id)),
    handAct: (data) => pressHandAct(Number(data.by), Number(data.id || 0)),
    handActTarget: (data) => runHandAct(ui.pendingAct, data.id),
    handDiscard: () => changeSeat((seat, next) => rules().discardFromHand(next, seat, ui.focus.index)),
    handAttachAny: (data) => {
      ui.pendingAttach = { index: ui.focus.index, pay: Number(data.by) || 0 };
      openHosts('handAttachTo', shownSeat(table()).hand[ui.focus.index]);
    },
    handAssist: () => commitFromHand(ui.focus.index),
    commitToggle: (data) => toggleCommit(Number(data.id)),
    assistReturn: (data) => change((next) => rules().assistReturn(next, Number(data.id))),
    zoneCard: (data) => openZoneCard(data.id),
    cardExhaust: (data) => change((next) => exhaustCard(next, data.id)),
    cardToken: (data) => change((next) => (itemOf(next, data.id).tokens = step(itemOf(next, data.id).tokens || 0, data.by))),
    cardHurt: (data) => {
      const [id, kind] = data.id.split('|');
      change((next) => (itemOf(next, id)[kind] = step(itemOf(next, id)[kind] || 0, data.by)));
    },
    cardDoom: (data) => change((next) => (itemOf(next, data.id).doom = step(itemOf(next, data.id).doom || 0, data.by))),
    seatPip: (data) => changeSeat((seat) => (seat.actions = Number(data.id) < seat.actions ? Number(data.id) : Number(data.id) + 1)),
    zoneReturn: () => changeSeat((seat, next) => rules().leaveZone(next, seat, ui.focus.zone, ui.focus.uid, true)),
    cardSealOpen: () => {
      const tokens = rules().sealable(table(), focusItem(table()));
      choose(
        '어느 토큰을 봉인할까요?',
        'cardSeal',
        tokens.map((token) => [token, view().tokenLabel(token)]),
      );
    },
    cardSeal: (data) => changeSeat((seat, next) => rules().sealToken(next, seat, focusItem(next), data.id)),
    cardSealUse: (data) => changeSeat((seat, next) => rules().useSealed(next, seat, focusItem(next), Number(data.id))),
    cardButton: (data) => pressCardButton(Number(data.id)),
    cardButtonTarget: (data) => runCardButton(ui.pendingButton, data.id),
    searchTake: (data) => finishSearch(Number(data.id)),
    encFindShow: (data) => takeEncounterCard(Number(data.id), 'draw'),
    encFindFor: (data) => openEncounterSearch('both', data.id),
    encFindAside: (data) => takeEncounterCard(Number(data.id), 'aside'),
    searchNone: () => finishSearch(-1),
    searchInstead,
    searchMore,
    searchTwice,
    soakOpen: () => openSoak(shownSeat(table()).id),
    soakMove: (data) => {
      const [uid, kind] = data.id.split(':');
      changeSoakSeat((seat, next) => rules().moveSoak(next, seat, uid, kind, Number(data.by), ui.soakHit || ''));
      openSoak();
    },
    /* 12-24 「각 공격 별로 피해/공포를 나누기」: 나눌 묶음 고르기 · 조사자 카드에 붙은 혼령 방패로 1 취소. */
    soakHit: (data) => {
      ui.soakHit = data.id;
      openSoak();
    },
    soakShield: (data) => {
      changeSoakSeat((seat, next) => rules().shieldCancel(next, seat, ui.soakHit || '', data.id));
      openSoak();
    },
    soakDiscard: (data) => {
      /* 남의 「대신 받기」 자산이 쓰러졌으면 그 주인의 플레이 영역에서 버린다. */
      changeSoakSeat((seat, next) => {
        const owner = rules()
          .seatList(next)
          .find((other) => other.play.some((item) => item.uid === data.id));
        return rules().leaveZone(next, owner || seat, 'play', data.id, false);
      });
      openSoak();
    },
    cardAct: (data) => pressAct(Number(data.id)),
    /* 판정 띠의 카드 단추: 같은 장소의 다른 조사자 카드(구문 「같은 장소 누구나」 — 은코시 마바티)면 data.seat 가 그 주인. */
    bandButton: (data) =>
      thenDecide(() =>
        change((next) => {
          const owner = next.seats[data.seat || next.test.seat];
          return rules().pressButton(next, owner, bandItem(next, owner, data.id), Number(data.by));
        }),
      ),
    undoAuto: () => change((next) => says().line('되돌림', '자동 처리 — ' + rules().undoAuto(next).join(' / '))),
    undoDismiss: () => change((next) => rules().dismissUndo(next)),
    autoToggle: () => {
      change((next) => rules().setAuto(next, Boolean(next.autoOff)));
      dialogs().close();
    },
    cardActTarget: (data) => runAct(ui.pendingAct, data.id),
    seatButton: (data) => thenDecide(() => pressSeatButton(Number(data.id))),
    pileButton: (data) => thenDecide(() => changeSeat((seat, next) => rules().pressButton(next, seat, { code: data.id }, Number(data.by)))),
    seatButtonTarget: (data) => thenDecide(() => changeSeat((seat, next) => rules().pressButton(next, seat, null, ui.pendingButton, data.id))),
    tokenRedraw: (data) => change((next) => rules().redrawToken(next, data.id)),
    cardRelease: (data) => changeSeat((seat, next) => rules().releaseToken(next, seat, focusItem(next), Number(data.id))),
    zoneHollow: () => {
      dialogs().close();
      changeSeat((seat, next) => rules().hollowFromSeat(next, seat.id, 'play', ui.focus.uid));
    },
    handHollow: () => {
      dialogs().close();
      changeSeat((seat, next) => rules().hollowFromSeat(next, seat.id, 'hand', seat.hand[ui.focus.index]));
    },
    hollowOpen: () => openHollows(),
    hollowHand: (data) => hollowDo(data, 'hand'),
    hollowDeck: (data) => hollowDo(data, 'deck'),
    hollowGone: (data) => hollowDo(data, 'gone'),
    hollowMove: (data) => {
      const one = (table().hollows || [])[Number(data.id)];
      if (one) {
        openMove({ from: 'hollow', uid: one.uid, code: one.code });
      }
    },
    zoneDiscard: () => changeSeat((seat, next) => rules().leaveZone(next, seat, ui.focus.zone, ui.focus.uid, false)),
    zoneAttachAny: () => {
      const item = rules().zoneItem(shownSeat(table()), ui.focus.zone, ui.focus.uid);
      ui.zoneAttach = { zone: ui.focus.zone, uid: ui.focus.uid };
      openHosts('zoneAttachTo', item.code, item.uid);
    },
    zoneAttachTo: (data) => changeSeat((seat, next) => rules().zoneToCard(next, seat, ui.zoneAttach.zone, ui.zoneAttach.uid, data.id)),
    deckMenu: () => openDeck(),
    deckDraw: (data) =>
      changeSeat((mine, next) => {
        Array.from({ length: Number(data.id) }).forEach(() => rules().drawCard(next, mine));
      }),
    deckDo: (data) => {
      const seat = shownSeat(table());
      if (data.id === 'weakness') {
        chooseWeaknessTrait();
      } else if (data.id.startsWith('side:')) {
        openSideDeck(seat, data.id.slice(5));
      } else if (data.id === 'topFoe') {
        changeSeat((mine, next) => rules().deckTopAsFoe(next, mine));
      } else if (data.id === 'swap') {
        openSwap(seat);
      } else {
        changeSeat((mine, next) => rules().shuffleDeck(next, mine, data.id === 'shuffleAll'));
      }
    },
    pilePick: (data) => pressPileCard(Number(data.id), Boolean(data.twice)),
    pileTake: (data) => takePicked(Number(data.id)),
    pileClear: () => {
      ui.opened = true;
      dialogs().editPile({ picks: [] });
    },
    pileType: (data) => filterPile({ type: data.id }),
    handRandom: (data) => changeSeat((mine, next) => rules().discardHandRandom(next, mine, Number(data.id))),
    swapTo: (data) => changeSeat((mine, next) => rules().swapInvestigator(next, mine, ui.swapCodes[Number(data.id)])),
    deckMill: (data) => changeSeat((mine, next) => rules().discardDeckTop(next, mine, Number(data.id))),
    deckLook: (data) => {
      const seat = shownSeat(table());
      const count = Number(data.id);
      ui.deckLook = count;
      const whole = count >= seat.deck.length;
      openDialog('pile', {
        title: seat.name + '의 덱 — ' + (whole ? '전체' : '맨 위 ' + count + '장'),
        codes: seat.deck.slice(0, count),
        takes: [
          ['deckTake', '손으로'],
          ['deckTo', '맨 위로', 'seatDeckTop'],
          ['deckTo', '맨 밑으로', 'seatDeckBottom'],
          ['deckMove', '옮기기…'],
        ],
        note: '위에서부터 차례예요.' + (whole ? '' : ' 남은 카드는 그 자리에 그대로 있어요.'),
        foot: `<button class="${whole ? '' : 'ghost'}" data-do="deckDo" data-id="shuffle">다 봤어요 — 덱 섞기</button>`,
      });
    },
    deckTake: (data) => changeSeat((seat, next) => rules().takeFromPile(next, seat, 'deck', Number(data.id))),
    weakTrait: (data) => {
      ui.weakTrait = data.id;
      choose('약점을 어디에 넣을까요?', 'weakTo', [
        ['hand', '손에'],
        ['deck', '덱에 섞기'],
      ]);
    },
    weakTo: (data) => {
      dialogs().close();
      changeSeat((seat, next) => rules().giveWeakness(next, seat, ui.weakTrait, data.id));
    },
    discardMenu: () => {
      const seat = shownSeat(table());
      /* 12-15 15:58 망령 「버린 카드 더미 전체를 한 번에 덱에 넣고 섞기」: 창 아래 단추로도(덱 메뉴에도 같은 일). */
      openDialog('pile', {
        title: seat.name + '의 버린 더미',
        codes: seat.discard,
        takes: [
          ['discardTake', '손으로'],
          ['discardToDeck', '덱 위로'],
          ['discardToBottom', '덱 밑으로'],
          ['discardMove', '옮기기…'],
        ].concat(seat.discard.some((code) => MKH.auto.discardPlay(code)) ? [['discardPlayHere', '여기서 플레이 (버린 더미에서 내는 카드)']] : []),
        foot: seat.discard.length ? '<button data-do="discardShuffleIn">모두 덱에 넣고 섞기</button>' : '',
      });
    },
    /* 12-22 불경한 우상 · 급조 방패 · 한 줄기 희망: 버린 더미에서만 내는 카드 — 손에 들고 바로 내기 창을 연다. */
    discardPlayHere: (data) => {
      const code = shownSeat(table()).discard[Number(data.id)];
      if (!MKH.auto.discardPlay(code)) {
        MKH.app.status('버린 더미에서 낼 수 있는 카드가 아니에요.');
        return;
      }
      dialogs().close();
      changeSeat((seat, next) => {
        seat.replayed = code;
        return rules().takeFromPile(next, seat, 'discard', Number(data.id));
      });
      openHandCard(shownSeat(table()).hand.lastIndexOf(code));
    },
    discardShuffleIn: () => changeSeat((seat, next) => rules().shuffleDeck(next, seat, true)),
    discardToDeck: (data) => changeSeat((seat, next) => rules().toDeck(next, seat, 'discard', Number(data.id), false)),
    discardToBottom: (data) => changeSeat((seat, next) => rules().toDeck(next, seat, 'discard', Number(data.id), true)),
    handToDeck: (data) => changeSeat((seat, next) => rules().toDeck(next, seat, 'hand', ui.focus.index, data.id === 'bottom')),
    discardTake: (data) => changeSeat((seat, next) => rules().takeFromPile(next, seat, 'discard', Number(data.id))),
  };
  /* ── 조각 06_events.js — 다시 여는 동작 · 끌어 놓기 표 DROPS · 눌림 · 그리기 · 들머리 ── */
  /* 창을 닫지 않고 같은 대상의 창을 다시 여는 동작(수치를 연달아 누르는 것). */
  const REOPEN = [
    'vehicleCartStep',
    'vehicleFacing',
    'vehicleForceLeave',
    'vehicleForceBoard',
    'vehicleBoard',
    'vehicleLeave',
    'vehicleDriver',
    'vehicleFlip',
    'agendaDoom',
    'actClues',
    'placeClue',
    'placeDoom',
    'placeFlood',
    'placeMark',
    'placeShroud',
    'placeAround',
    'enemySwarmAdd',
    'enemySwarmDrop',
    'placeReveal',
    'placeUnder',
    'enemyDamage',
    'enemyClue',
    'enemyRes',
    'placeFarm',
    'attachedClue',
    'attachedRes',
    'attachedDoom',
    'attachedToken',
    'attachedDamage',
    'attachedHorror',
    'attachedExhaust',
    'enemyDoom',
    'enemyMutation',
    'enemyMod',
    'agendaLimitBy',
    'enemyExhaust',
    'cardToken',
    'cardExhaust',
    'zoneFacedown',
    'attachedFacedown',
    'cardRelease',
    'sealPut',
    'sealBack',
    'sealMany',
  ];

  /* 창 안의 고르는 딱지(MKH.ui.chips 가 만든 data-…): [dataset 이름, 고른 값을 넣을 곳, 칸 이름, 다시 그릴 창] */
  const CHIPS = [
    ['setupDifficulty', () => dialogs().setupPick, 'difficulty', 'setup'],
    ['setupEdition', () => dialogs().setupPick, 'edition', 'setup'],
    ['setupRun', () => dialogs().setupPick, 'run', 'setup'],
    ['finishRun', () => dialogs().finishPick, 'run', 'finish'],
    ['setupHow', () => dialogs().setupPick, 'how', 'setup'],
    ['setupCarry', () => dialogs().setupPick.carry, 'how', 'setup'],
    ['bookRun', () => dialogs().bookPick, 'run', 'logbook'],
  ];

  function onChip(data) {
    const chip = CHIPS.find(([name]) => data[name] !== undefined);
    if (!chip) {
      return false;
    }
    const [name, target, field, kind] = chip;
    target()[field] = data[name];
    dialogs().open(kind, { table: table() });
    return true;
  }

  /* 탁자가 없을 때도 되는 동작(펴기 창). */
  const SETUP_ACTIONS = ['setupOpen', 'setupRef', 'setupBrowse', 'setupAnswer', 'setupSheet', 'setupGo', 'dialogClose'];

  /* 12-09 10:06 망령 「창 굳이 닫기 아니더라도 그냥 다른 빈 곳 클릭하면 닫히게」: 창 바깥(어두운 곳)을 누르면 닫는다.
     창 안에서 누른 채 바깥으로 끌고 나와 뗀 것(글 고르기)은 닫지 않게, 누르기 시작한 곳도 바깥이었는지 본다. */
  function outsideDialog(event) {
    const dialog = MKH.dom.byId('roomDialog');
    if (event.target !== dialog) {
      return false;
    }
    const rect = dialog.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
  }

  function onPress(event) {
    ui.pressedOutside = outsideDialog(event);
  }

  function onClick(event) {
    if (ui.pressedOutside && outsideDialog(event)) {
      run('dialogClose', {});
      return;
    }
    if (onOnePage(event)) {
      return;
    }
    /* 장소를 고르는 중이면 장소 위에 선 적 · 조사자 · 토큰을 눌러도 그 장소를 누른 것. */
    const spot = ui.placePick && event.target.closest('.place[data-id]');
    if (spot) {
      run('place', spot.dataset);
      return;
    }
    const target = event.target.closest(
      '[data-do], [data-setup-difficulty], [data-setup-edition], [data-setup-run], [data-finish-run], [data-setup-how], [data-setup-carry], [data-book-run]',
    );
    if (!target || target.disabled || onChip(target.dataset)) {
      return;
    }
    /* 더미 창의 카드는 마우스로 두 번 누르면 첫째 일을 바로(손가락은 잘못 두 번 닿기 쉬워 뺀다). */
    const twice = target.dataset.do === 'pilePick' && event.detail === 2 && event.pointerType === 'mouse';
    run(target.dataset.do, twice ? Object.assign({ twice: '1' }, target.dataset) : target.dataset);
  }

  /* 한 장 보기 종이 안의 눌림(카드 글 보기 · 닫기)은 js/sheetview.js 가 받는다. 받았으면 true. */
  function onOnePage(event) {
    if (!event.target.closest('.opsheet')) {
      return false;
    }
    if (MKH.sheetview.handle(event) === 'close') {
      run('dialogClose', {});
    }
    return true;
  }

  /* 동작 하나를 실행하고, 창을 다시 열지 닫을지 정한다. data = 눌린 것의 dataset 꼴({ id, by … }). */
  function run(action, data) {
    if (!ACTIONS[action] || (!table() && !SETUP_ACTIONS.includes(action))) {
      return;
    }
    ui.opened = false;
    ACTIONS[action](data);
    /* 12-28 단추를 마구 눌러 본 시험: 다시 여는 법이 없는 창(더미 · 손 카드)이 떠 있을 때 판의 − + 가 눌리면 여기서 멈췄다 — 그런 창은 닫는다. */
    if (REOPEN.includes(action) && dialogs().isOpen() && ui.focus && ui.focus.reopen) {
      ui.focus.reopen();
    } else if (!ui.opened && action !== 'dialogClose') {
      dialogs().close();
    }
  }

  /* 값을 적는 칸(view 의 numberInput): 적은 값과 전 값의 차이를 그 칸의 − + 동작에 넘긴다. 숫자가 아니면 전 값으로 되돌린다. */
  function onChange(event) {
    const field = event.target;
    /* 글을 적는 칸(카운터 이름): data-text 의 동작에 적은 글을 넘긴다. */
    if (field.dataset && field.dataset.text) {
      run(field.dataset.text, { id: field.dataset.id, text: field.value });
      return;
    }
    if (!field.dataset || !field.dataset.set) {
      return;
    }
    const was = Number(field.dataset.was);
    const typed = Math.round(Number(field.value));
    if (field.value === '' || Number.isNaN(typed) || typed === was) {
      field.value = was;
      return;
    }
    run(field.dataset.set, { id: field.dataset.id, by: String(typed - was) });
  }

  /* 끌어서 놓기의 표(room/drag.js): [끈 것, 놓은 자리] → 하는 일.
     손 카드 → 플레이 영역 = 내기(비용만큼 자원), 손 카드 → 판정 띠 = 판정에 올리기, 스탠디 → 장소 = 이동(행동 1 — 처음 서는 것이면 행동 없이),
     플레이 · 위협 영역의 카드 → 손 = 손으로 되돌리기 · → 버린 더미 = 버리기, 손 카드 → 버린 더미 = 버리기(12-09 09:10 망령 「올려둔 거 드래그로 손이나 버리기 영역으로」),
     덱 → 손 = 1장 뽑기(행동 없이 — 행동으로 뽑는 것은 「카드 뽑기」 단추. 12-09 09:09 망령 「덱은 드래그 해서 패로 가져오면 드로우」). */
  const DROPS = {
    'hand>play': (index) => {
      ui.focus = { index };
      changeSeat((seat, next) => playCard(next, seat, Number(cardOf(seat.hand[index]).cost) || 0));
    },
    'hand>test': (index) => commitFromHand(index),
    'zone>hand': (id) => changeSeat((seat, next) => rules().leaveZone(next, seat, ...id.split(':'), true)),
    'zone>discard': (id) => changeSeat((seat, next) => rules().leaveZone(next, seat, ...id.split(':'), false)),
    'hand>discard': (index) => changeSeat((seat, next) => rules().discardFromHand(next, seat, index)),
    /* 12-09 09:21 망령 「장소는 드래그로 위치를 좀 움직일 수 있어야 편하겠네」 · 「배치된 적들은 왜 드래그로 못 움직입니까」:
       장소 → 판의 빈 자리 = 그 칸으로, 장소 → 다른 장소 = 자리 맞바꾸기, 적 → 장소 = 그 장소로(교전 상대가 거기 없으면 교전이 풀린다). */
    'place>cell': (uid, unused, cell) =>
      change((next) => {
        const rows = Math.max(...next.places.map((place) => place.row)) + 1;
        const columns = Math.max(...next.places.map((place) => place.col)) + 1;
        const row = Math.min(Math.max(cell.row, -1), rows);
        const col = Math.min(Math.max(cell.col, -1), columns);
        if (!next.places.some((place) => place.row === row && place.col === col)) {
          Object.assign(rules().placeOf(next, uid), { row, col });
        }
      }),
    'place>place': (uid, otherUid) =>
      change((next) => {
        const mine = rules().placeOf(next, uid);
        const other = rules().placeOf(next, otherUid);
        const spot = { row: mine.row, col: mine.col };
        Object.assign(mine, { row: other.row, col: other.col });
        Object.assign(other, spot);
      }),
    'enemy>place': (uid, placeUid) =>
      change((next) =>
        rules().moveEnemyTo(
          next,
          next.enemies.find((item) => item.uid === uid),
          placeUid,
        ),
      ),
    /* 09:32 망령 「조우는 드래그해서 필드 장소에 부착하거나 플레이어 핸드, 혹은 위협 영역으로」: 공개한 조우 카드 → 장소 = 그 장소에 부착, → 손 줄 = 보고 있는 조사자의 손, → 위협 영역 = 그 조사자의 위협 영역.
       적은 뽑을 때 이미 판에 나와 있으므로 줄에서 치우기만 한다. */
    'hand>place': (index, placeUid) => changeSeat((seat, next) => rules().attachToPlace(next, seat, 'hand', index, placeUid)),
    'zone>place': (id, placeUid) => changeSeat((seat, next) => rules().attachToPlace(next, seat, ...id.split(':'), placeUid)),
    /* 12-10 08:44 망령: 장소에 부착한 카드(id 「장소:차례」) → 보고 있는 조사자의 플레이 · 위협 영역 · 승점 더미 · 다른 장소. */
    'attached>play': (id) => changeSeat((seat, next) => rules().takeAttached(next, seat, ...attachedRef(next, id))),
    'attached>threat': (id) => changeSeat((seat, next) => rules().takeAttached(next, seat, ...attachedRef(next, id), 'threat')),
    'attached>victory': (id) => change((next) => rules().moveAttached(next, ...attachedRef(next, id), 'victory')),
    'attached>encdiscard': (id) => change((next) => rules().moveAttached(next, ...attachedRef(next, id), 'discard')),
    'attached>place': (id, placeUid) => {
      if (id.split(':')[0] !== placeUid) {
        change((next) => rules().moveAttached(next, ...attachedRef(next, id), placeUid));
      }
    },
    'shown>place': (index, placeUid) => change((next) => rules().shownTo(next, index, 'place', placeUid)),
    /* 12-21 15:43 망령 「보드에서 드래그 제대로 안되는 것 같고」(어둠의 피조물을 적 위에 끌어 놓았더니 그 장소에 붙었다): 판의 적 위에 놓으면 그 적에 붙인다 —
       공개한 조우 카드 · 플레이/위협 영역 카드 · 장소에 붙은 카드. 손 카드는 전처럼 장소에(적에 붙이며 내기는 손 카드 창 — 비용 · 행동을 묻는다). */
    'shown>enemy': (index, uid) => change((next) => rules().shownToCard(next, index, 'enemy:' + uid)),
    'zone>enemy': (id, uid) => changeSeat((seat, next) => rules().zoneToCard(next, seat, ...id.split(':'), 'enemy:' + uid)),
    'attached>enemy': (id, uid) =>
      change((next) => {
        const [place, index] = attachedRef(next, id);
        rules().placeAttachedToCard(next, place.uid, index, 'enemy:' + uid);
      }),
    'shown>hand': (index) => changeSeat((seat, next) => rules().shownTo(next, index, 'hand', seat.id)),
    'shown>threat': (index) => changeSeat((seat, next) => rules().shownTo(next, index, 'threat', seat.id)),
    /* 12-19 20:16 공개한 조우 카드를 주요사건 · 주요목적 칸에 끌어 놓으면 그 장에 붙인다. */
    'shown>thread': (index, deckName) => change((next) => rules().shownTo(next, index, 'thread', deckName)),
    'hand>threat': (index) => DROPS['hand>play'](index),
    'shown>encdiscard': (index) => change((next) => rules().shownToDiscard(next, index)),
    /* 12-15 15:19 망령: 판의 적 → 조우 버린 더미. */
    'enemy>encdiscard': (uid) => change((next) => rules().discardEnemy(next, uid)),
    'shown>encdeck': (index) => change((next) => rules().shownToDeck(next, index)),
    /* 12-19 20:26 망령 「카드 드래그해서 바로 버리는 기능 조우 덱에도」: 조우 덱 → 조우 버린 더미 = 맨 위 1장 버리기(여러 장은 조우 덱 메뉴). */
    'encdeck>encdiscard': () => change((next) => rules().discardEncounterTop(next, 1)),
    /* 12-09 09:29 ~ 09:30 망령 「버린 더미도 드래그로 손으로 … 패 / 버린 더미에서 덱으로 … 버린 더미 맨 위 카드 드래그로」: 버린 더미에서 끄는 것은 맨 위 카드. 덱에 놓으면 맨 위로(맨 아래는 창의 단추). */
    'discard>hand': () => changeSeat((seat, next) => rules().takeFromPile(next, seat, 'discard', seat.discard.length - 1)),
    'discard>deck': () => changeSeat((seat, next) => rules().toDeck(next, seat, 'discard', seat.discard.length - 1, false)),
    'hand>deck': (index) => changeSeat((seat, next) => rules().toDeck(next, seat, 'hand', index, false)),
    'deck>hand': () => changeSeat((seat, next) => rules().drawCard(next, seat)),
    /* 12-19 20:15 망령 「덱탑 드래그해서 묘지로 보낼 수 있게」: 덱 → 버린 더미 = 맨 위 1장 버리기(여러 장은 덱 메뉴). */
    'deck>discard': () => changeSeat((seat, next) => rules().discardDeckTop(next, seat, 1)),
    'seat>place': (seatId, placeUid) => {
      if (table().seats[seatId].at !== placeUid) {
        change((next) => rules().moveSeat(next, next.seats[seatId], placeUid, true));
      }
    },
  };

  /* 부착한 카드의 끌기 id(「장소 uid:차례」) → [장소, 차례]. */
  function attachedRef(next, id) {
    const [uid, index] = id.split(':');
    return [rules().placeOf(next, uid), Number(index)];
  }

  /* 적 위에 놓을 수 있는 종류(DROPS 의 「…>enemy」 줄) · 장소를 끌어 옮겨도 되는 때(「장소 옮기기」를 켰거나 Shift — 아니면 장소를 잡고 끌면 판이 넘어간다 startPan). */
  const ON_ENEMY = ['shown', 'zone', 'attached'];
  const movesPlaces = (event) => Boolean(ui.movePlaces || event.shiftKey);

  /* 끈 것의 id 가 차례 번호인 종류(손 · 공개한 조우 카드). */
  const NUMBERED_DRAGS = ['hand', 'shown'];

  function onDrop(piece, spot) {
    const drop = DROPS[piece.kind + '>' + spot.drop];
    if (drop && host().canAct()) {
      drop(NUMBERED_DRAGS.includes(piece.kind) ? Number(piece.id) : piece.id, spot.id, spot.cell);
    }
  }

  /* Ctrl + Z = 되돌리기, Ctrl + Y · Ctrl + Shift + Z = 되돌리기 취소(글 칸에 쓰는 중이면 그 칸의 것 그대로). */
  function onUndoKey(event) {
    const typing = event.target.matches && event.target.matches('input,textarea,select,[contenteditable]');
    if (!(event.ctrlKey || event.metaKey) || typing || !table()) {
      return;
    }
    const key = event.key.toLowerCase();
    if (key === 'z' && !event.shiftKey) {
      event.preventDefault();
      undoLast();
    } else if (key === 'y' || (key === 'z' && event.shiftKey)) {
      event.preventDefault();
      redoLast();
    }
  }

  function onInput(event) {
    if (event.target.dataset.pilefind) {
      dialogs().findInPile(event.target.value);
    } else if (event.target.dataset.encfind) {
      refilterEncounterSearch(event.target);
    } else if (event.target.dataset.colfind || event.target.dataset.swapfind) {
      refilterCollection(event.target);
    } else if (event.target.id === 'setupQuery') {
      dialogs().filterScenarios(event.target.value);
    } else if (event.target.id === 'finishResolution') {
      dialogs().finishPick.resolution = event.target.value;
    } else if (event.target.id === 'finishNotes') {
      dialogs().finishPick.notes = event.target.value;
    }
  }

  function init() {
    const frame = root().parentNode;
    frame.addEventListener('pointerdown', onPress);
    frame.addEventListener('click', onClick);
    frame.addEventListener('input', onInput);
    frame.addEventListener('change', onChange);
    MKH.tabledrag.init(frame, onDrop, { allow: (kind, event) => kind !== 'place' || movesPlaces(event), onEnemy: (kind) => ON_ENEMY.includes(kind) });
    MKH.tablepeek.init(frame);
    MKH.cardview.bindArt(MKH.dom.byId('roomDialog'));
    MKH.logbook.bind(MKH.dom.byId('roomDialog'), editBook, splitBook, drawBook);
    MKH.dom.byId('roomDialog').addEventListener('cancel', (event) => {
      dialogs().onCancel(event);
      if (!event.defaultPrevented) {
        event.preventDefault();
        run('dialogClose', {});
      }
    });
    frame.addEventListener('wheel', onWheel, { passive: false });
    frame.addEventListener('pointerdown', startPan);
    frame.addEventListener('keydown', onUndoKey);
    window.addEventListener('resize', scheduleRefit);
    if (window.ResizeObserver) {
      new ResizeObserver(scheduleRefit).observe(root());
    }
  }

  /* 12-14: 탁자 밖(웹툴 시트 탭 · RP 아래 띠 — room/web.js)에서 동작 하나를 부른다. 탁자가 아직 없으면 아무것도 안 한다. */
  function act(name, data = {}) {
    if (table() && ACTIONS[name]) {
      ACTIONS[name](data);
    }
  }

  return { init, show, act, onAtlas, takesMany };
})();
