/* 캠페인 진행: 파티 · 혼돈 주머니 · 시나리오별 기록을 한 문서로 묶고 파일로 저장 · 불러오기 한다.
   12-09 망령 「시나리오별 진행 사항 기록이나 파티 저장, 불러오기 그리고 세팅 같은 거 쉽게」. 화면은 시나리오 DB 탭이 불러다 쓴다. */
MKH.campaign = (function () {
  const { escape } = MKH.text;
  /* 혼돈 토큰 차례: [열쇠, 딱지]. 숫자 토큰은 딱지가 곧 값. */
  const TOKENS = [
    ['+1', '+1'],
    ['0', '0'],
    ['-1', '−1'],
    ['-2', '−2'],
    ['-3', '−3'],
    ['-4', '−4'],
    ['-5', '−5'],
    ['-6', '−6'],
    ['-8', '−8'],
  ].concat(
    ['skull', 'cultist', 'tablet', 'elder_thing', 'auto_fail', 'elder_sign', 'bless', 'curse', 'frost', 'blood'].map((code) => [
      code,
      MKH.text.ICONS[code],
    ]),
  );
  let currentId = '';

  function current() {
    if (!MKH.store.get('campaigns', currentId)) {
      currentId = (MKH.store.list('campaigns')[0] || {}).id || '';
    }
    return MKH.store.get('campaigns', currentId);
  }

  function create() {
    const run = { id: MKH.store.newId('run'), name: '진행 ' + (MKH.store.list('campaigns').length + 1), party: [], bag: {}, log: {} };
    MKH.store.put('campaigns', run);
    currentId = run.id;
  }

  /* 정산을 시트에 넣었는지 적어 두는 열쇠(sheet.settled). 12-14 (테스트 플레이): 같은 진행에서 같은 시나리오를 다시 끝내면 열쇠가 같아
     새 정산이 「이미 넣음」으로 보였다 — 끝낸 때(at)가 있는 기록은 열쇠에 붙인다(그 전 기록의 열쇠는 그대로). */
  function settleKey(run, code, entry) {
    return (entry.keyRun || run.id) + ':' + code + (entry.at ? ':' + entry.at : '');
  }

  /* 이 진행의 기록 모두 [시나리오, 기록] — 덮어쓰기 전의 것(run.past)까지. 시트의 「정산 넣기」가 아직 안 넣은 것을 놓치지 않게. */
  function allEntries(run) {
    return [run].concat(run.past || []).flatMap((part) => Object.entries(part.log || {}));
  }

  /* 이 진행에서 끝낸 시나리오인가 — 여러 번 하는 시나리오(1부 · 2부 …)는 「참조 카드~장면」 열쇠로 적힌다(room/story.js recordKey). */
  function wasDone(run, code) {
    return Object.entries((run && run.log) || {}).some(([key, entry]) => entry.done && (key === code || key.startsWith(code + '~')));
  }

  function isDone(code) {
    return wasDone(current(), code);
  }

  function partyHtml(run) {
    /* 12-14 (전부 검토 — PL 로 들어가 보기): PL 에게는 파티 칸에 제 시트만 보였다 — 다 같이 하는 게임이라 그 방의 시트를 모두 보인다(붙은 곳이 알려 주면). */
    const all = MKH.store.partySheets ? MKH.store.partySheets() : MKH.store.list('sheets');
    const sheets = all.filter((sheet) => sheet.investigator);
    /* 12-14 망령 「아컴호러 세션 노트 쪽도 한번 검토해보고」: 세션 노트 안에서는 「조사자」 탭이 아니라 「조사자 시트」 — 어디에 붙어도 맞는 말로 */
    if (!sheets.length) {
      return '<span class="hint">조사자 시트를 만들면 여기에서 파티에 넣을 수 있어요.</span>';
    }
    return sheets.map((sheet) => memberHtml(run, sheet)).join('') + fromPartyHtml(sheets);
  }

  /* 12-15 망령 「파티를 여러개 만들어서 관리」: 파티 탭(js/team.js)에서 짜 둔 파티를 이 진행의 파티로 통째로 불러온다(누른 파티의 조사자들로 바꾼다). */
  function fromPartyHtml(sheets) {
    const known = new Set(sheets.map((sheet) => sheet.id));
    const buttons = MKH.store
      .list('parties')
      .filter((party) => !MKH.taboo.isTabooDoc(party) && (party.members || []).some((id) => known.has(id)))
      .sort((a, b) => (a.order || 0) - (b.order || 0))
      .map((party) => '<button class="ghost mini" data-partyload="' + escape(party.id) + '">' + escape(party.name || '파티') + '</button>');
    return buttons.length ? '<small class="pfrom">파티에서 불러오기</small>' + buttons.join('') : '';
  }

  function memberHtml(run, sheet) {
    const investigator = MKH.data.card(sheet.investigator) || {};
    const inParty = run.party.includes(sheet.id);
    return (
      '<button class="pmember f-' +
      escape(investigator.faction_code || 'neutral') +
      (inParty ? ' on' : '') +
      '" data-party="' +
      sheet.id +
      '"><span class="dot"></span>' +
      escape(sheet.name || investigator.name) +
      '</button>'
    );
  }

  function barHtml() {
    const run = current();
    const options = MKH.store
      .list('campaigns')
      .map((item) => '<option value="' + item.id + '"' + (item.id === currentId ? ' selected' : '') + '>' + escape(item.name) + '</option>');
    const head =
      '<div class="bar"><b class="runlabel">캠페인 진행</b>' +
      (options.length > 1 ? '<select id="runPick" aria-label="진행 고르기">' + options.join('') + '</select>' : '') +
      (run ? '<input id="runName" value="' + escape(run.name) + '" aria-label="진행 이름">' : '') +
      '<button class="mini" data-run="new">진행 추가</button><span class="sp"></span>' +
      (run ? '<button class="ghost mini" data-run="export">파일로 저장</button>' : '') +
      '<button class="ghost mini" data-run="import">불러오기</button><input type="file" id="runFile" accept="application/json" hidden></div>';
    if (!run) {
      return '<div class="runbox">' + head + '<p class="hint">진행을 만들면 파티, 혼돈 주머니, 시나리오별 기록을 묶어 둘 수 있어요.</p></div>';
    }
    const done = Object.values(run.log).filter((entry) => entry.done).length;
    const earned = Object.values(run.log).reduce((sum, entry) => sum + (entry.xp || 0), 0);
    return (
      '<div class="runbox">' +
      head +
      '<div class="bar party"><small>파티</small>' +
      partyHtml(run) +
      '<span class="sp"></span><span class="hint">끝낸 시나리오 ' +
      done +
      ' · 얻은 경험치 ' +
      earned +
      '</span></div></div>'
    );
  }

  function logHtml(code) {
    const run = current();
    if (!run) {
      return '<p class="hint empty">진행 기록은 캠페인 진행에 저장돼요. 위에서 「진행 추가」을 눌러 주세요.</p>';
    }
    const entry = run.log[code] || {};
    return (
      '<div class="logbox' +
      (entry.done ? ' done' : '') +
      '"><div class="bar"><label class="check"><input type="checkbox" data-log="done"' +
      (entry.done ? ' checked' : '') +
      '> 이 시나리오를 끝냈어요</label>' +
      MKH.ui.stepper('log.xp', entry.xp || 0, '얻은 경험치') +
      '<input data-log="resolution" value="' +
      escape(entry.resolution || '') +
      '" placeholder="결말 (예: 결말 1)"></div>' +
      '<textarea data-log="notes" rows="6" placeholder="진행 기록: 기록지에 적을 것, 죽거나 미친 조사자, 얻은 이야기 자산 …">' +
      escape(entry.notes || '') +
      '</textarea></div>'
    );
  }

  /* 캠페인 기록지(js/logbook.js): 진행 화면의 「기록」 갈래 아래에. 결과 기록지 탭 · 탁자의 「캠페인 기록지」와 같은 것. */
  function sheetHtml(code) {
    const run = current();
    return run ? MKH.logbook.html(run, { scen: campaignOf(code) ? code : '' }) : '';
  }

  /* 12-23 01:37 망령 「옛것 토큰이 뜰 이유가 없는 데 떠서」: 한 진행에 캠페인을 이어 적으면(광신도의 밤 → 던위치의 유산) 앞 캠페인의 「캠페인이 끝날 때까지」 토큰이
     다음 캠페인의 주머니에도 들어갔다. 끝낸 시나리오를 캠페인으로 갈라, 펼 시나리오와 같은 캠페인의 것만 센다.
     캠페인 열쇠 = 카드 번호 앞 두 자리(「돌아온 …」 50 ~ 54 는 본편으로, 꿈을 먹는 자는 주머니가 따로인 A · B). 외전 · 막간 · 오리지널은 제 캠페인이 없어 ''. */
  const CAMPAIGN_NAMES = {
    '01': '광신도의 밤',
    '02': '던위치의 유산',
    '03': '카르코사로 가는 길',
    '04': '잊힌 시대',
    '05': '끝맺지 못한 의식',
    '06a': '꿈을 먹는 자 — 꿈의 세계',
    '06b': '꿈을 먹는 자 — 현실 세계',
    '07': '인스머스에 드리운 음모',
    '08': '지구의 끝자락',
    '09': '진홍색 열쇠',
    10: '헴록 베일의 축일',
    11: '수몰된 도시',
    12: '기본판 (2026)',
    13: '피의 강',
  };
  const WAKING_SIDE = ['06063', '06168', '06247', '06333'];
  const RETURN_FROM = 50;
  const RETURN_TO = 54;

  function campaignOf(code) {
    const fan = /^([a-z]+)_\d/.exec(code || '');
    const head = (/^(\d\d)\d{3}/.exec(code || '') || [])[1] || '';
    const number = Number(head);
    const own = number >= RETURN_FROM && number <= RETURN_TO ? '0' + (number - RETURN_FROM + 1) : head;
    if (own === '06') {
      return WAKING_SIDE.includes(code.slice(0, 5)) ? '06b' : '06a';
    }
    return (fan && fan[1]) || (CAMPAIGN_NAMES[own] ? own : '');
  }

  function campaignName(key) {
    return CAMPAIGN_NAMES[key] || (key ? '창작 캠페인' : '이 진행');
  }

  function scenarioName(code, entry) {
    return entry.name || (MKH.data.card(code) || MKH.store.get('scenarios', code) || {}).name || code;
  }

  /* 끝낸 시나리오 · 막간을 끝낸 차례로(at — 12-14 부터 적는다, 없는 것은 그 전 기록이라 맨 앞) [{ code, entry, name, camp }].
     제 캠페인이 없는 것(외전 · 막간 · 오리지널)은 바로 앞 시나리오의 캠페인에, 맨 앞에 있으면 바로 뒤의 캠페인에 든다. */
  function timeline(run) {
    const rows = Object.entries((run && run.log) || {})
      .filter(([, entry]) => entry && entry.done)
      .map(([code, entry]) => ({ code, entry, name: scenarioName(code, entry), camp: entry.camp || campaignOf(code) }))
      .sort((left, right) => (left.entry.at || 0) - (right.entry.at || 0) || left.code.localeCompare(right.code));
    let last = (rows.find((row) => row.camp) || {}).camp || '';
    return rows.map((row) => {
      last = row.camp || last;
      return Object.assign(row, { camp: last });
    });
  }

  /* 이 시나리오가 드는 캠페인: 제 것 → 이미 끝낸 적이 있으면 그때의 것 → 가장 최근에 한 캠페인. */
  function campaignHere(run, scen = '') {
    const rows = timeline(run);
    return campaignOf(scen) || (rows.find((row) => row.code === scen) || rows[rows.length - 1] || {}).camp || '';
  }

  /* 펼 시나리오의 캠페인 칸들(run.book[캠페인]) — 준비가 기록지를 읽을 때(room/state/0767_parts.js). */
  const bookHere = (run, scen) => ((run || {}).book || {})[campaignHere(run, scen)] || {};

  /* 펼 때 준비 줄이 읽는 지나온 일(room/state 0768_shadows): 적힌 줄 · 안쪽 표시. */
  const toldHere = (run, scen) => (run ? historyOf(run, campaignHere(run, scen), scen) : { lines: [], marks: {} });

  /* 한 참조 카드로 여러 부를 하는 시나리오에서 끝낸 부의 수(기록 열쇠 「참조 카드~장면」 — room/story.js recordKey). */
  const partsDone = (run, scen) => Object.keys((run || {}).log || {}).filter((key) => key.startsWith(scen + '~') && run.log[key].done).length;

  /* 앞 부를 끝낼 때의 경보 수치 { 조사자 id: 수 }(정산 줄의 alarm — 「강탈」이 이어받는다). */
  function alarmsLeft(run, scen) {
    const parts = Object.entries((run || {}).log || {}).filter(([key, entry]) => key.startsWith(scen + '~') && entry.done);
    const last = parts.sort(([, left], [, right]) => (right.at || 0) - (left.at || 0))[0];
    const rows = Object.entries((last && last[1].settle) || {}).filter(([, row]) => row.alarm);
    return Object.fromEntries(rows.map(([id, row]) => [id, row.alarm]));
  }

  /* 같은 캠페인에서 끝낸 것만(skip = 다시 펴는 그 시나리오 — 그 시나리오의 것은 준비에서 다시 넣는다). */
  function campaignRows(run, scen = '') {
    const camp = campaignHere(run, scen);
    return timeline(run).filter((row) => row.camp === camp && row.code !== scen);
  }

  /* 12-23 09:35 막간 · 결말 · 과제에서 고른 「다음 시나리오에서 …」(js/guidecarry.js) — 바로 앞 시나리오를 끝내며 적힌 것과 그 뒤의 막간 것만.
     이 시나리오를 다시 펴는 것이면 처음 폈을 때 넘어온 것 그대로(그 기록보다 앞의 것만). 막 시작한 시나리오의 준비(막간:prep)에서 고른 것은 그다음 시나리오 몫이다. */
  function carriedInto(run, scen) {
    const again = timeline(run).find((row) => row.code === scen);
    const rows = campaignRows(run, scen).filter((row) => !again || (row.entry.at || 0) < (again.entry.at || 0));
    const last = rows.map((row) => !row.code.startsWith('막간:')).lastIndexOf(true);
    return rows
      .slice(Math.max(0, last))
      .filter((row) => !row.code.startsWith('막간:prep:'))
      .flatMap((row) => MKH.guidecarry.readMarks(row.entry.marks));
  }

  /* 12-23 01:42 망령 「새 캠페인을 열었으면 진행을 새로 만들거나 덮어씌워야지」: 펼 시나리오의 캠페인이 이 진행에 한 번도 없었고 다른 캠페인의 기록이 있으면 true. */
  function isNewCampaign(run, scen) {
    return Boolean(campaignOf(scen) && timeline(run).some((row) => row.camp) && !playsCampaign(run, scen));
  }

  /* 이 진행에서 펼 시나리오와 같은 캠페인을 한 적이 있는가. 꿈을 먹는 자의 두 갈래(06a · 06b — 주머니만 따로)는 한 캠페인으로 친다. */
  const familyOf = (camp) => (camp.startsWith('06') ? '06' : camp);

  function playsCampaign(run, scen) {
    return timeline(run).some((row) => row.camp && familyOf(row.camp) === familyOf(campaignOf(scen)));
  }

  /* 새 진행: 이름은 캠페인 이름(같은 이름이 있으면 번호를 붙인다). */
  function freshRun(scen, party) {
    const names = MKH.store.list('campaigns').map((run) => run.name);
    const base = campaignOf(scen) ? campaignName(campaignOf(scen)) : '진행';
    const numbers = Array.from({ length: names.length + 1 }, (_, index) => (index ? base + ' ' + (index + 1) : base));
    return { id: MKH.store.newId('run'), name: numbers.find((name) => !names.includes(name)), party, bag: {}, log: {} };
  }

  /* 덮어쓰기: 있던 기록은 run.past 로 내려 두고(기록지 맨 아래에 접혀 보인다) 빈 진행으로. */
  function startOver(run, scen, party) {
    const kept = { at: Date.now(), name: run.name, log: run.log, book: run.book, bagExtraOf: run.bagExtraOf };
    return Object.assign(freshRun(scen, party), { id: run.id, name: run.name, past: (run.past || []).concat(kept) });
  }

  /* 한 진행에 섞여 적힌 캠페인 하나를 새 진행으로 가른다. 정산을 시트에 넣었는지의 열쇠는 옛 진행의 것 그대로(keyRun) — 두 번 들어가지 않게. */
  function splitCampaign(run, camp) {
    const rows = timeline(run).filter((row) => row.camp === camp);
    const made = freshRun((rows.find((row) => campaignOf(row.code)) || rows[0]).code, (run.party || []).slice());
    rows.forEach(({ code, entry }) => {
      made.log[code] = Object.assign({ keyRun: run.id }, entry, { camp });
      delete run.log[code];
    });
    ['book', 'bagExtraOf'].forEach((field) => {
      if ((run[field] || {})[camp]) {
        made[field] = { [camp]: run[field][camp] };
        delete run[field][camp];
      }
    });
    return made;
  }

  const keptLines = (rows) => rows.flatMap(({ entry }) => (entry.logged || []).filter((line) => !(entry.struck || []).includes(line)));

  /* 같은 캠페인에서 기록지에 적힌 줄 모두(펴기 전 질문 · 뒷면 갈림이 읽는다). */
  function loggedLines(run, scen = '') {
    return keptLines(campaignRows(run, scen)).concat(MKH.logbook.handLines(run, campaignHere(run, scen)));
  }

  /* 막간 · 결말을 걷는 데 드는 지나온 일(room/story.js): 끝낸 것들 · 적힌 줄 · 안쪽 표시(entry.marks — 뒤의 것이 덮는다). skip = 지금 적는 것.
     fresh = 모두 표시까지 적힌 기록인가(12-23 전에 끝낸 시나리오에는 안쪽 표시가 없다). */
  function historyOf(run, camp, skip = '') {
    const rows = timeline(run).filter((row) => row.camp === camp && row.code !== skip);
    const byHand = camp === MKH.vale.CAMP ? MKH.vale.guideMarks(((run || {}).book || {})[camp], rows) : {};
    return {
      rows,
      lines: keptLines(rows).concat(MKH.logbook.handLines(run, camp)),
      marks: Object.assign({}, ...rows.map(({ entry }) => entry.marks || {}), byHand),
      fresh: rows.every(({ entry }) => entry.marks),
    };
  }

  /* 12-09 23:00 망령 「끝나면 경험치 정산하고 다음 시나리오 매끄럽게」: 시나리오를 끝낼 때 적은 정산(진행 기록 log[시나리오].settle[시트 id]) 가운데 이 시트에 아직 안 넣은 것. 넣은 것은 시트의 settled 에 열쇠로 남는다. */
  function pendingSettles(sheet) {
    const done = sheet.settled || [];
    return MKH.store.list('campaigns').flatMap((run) =>
      allEntries(run)
        .filter(([scen, entry]) => entry.settle && entry.settle[sheet.id] && !done.includes(settleKey(run, scen, entry)))
        .map(([scen, entry]) => ({ key: settleKey(run, scen, entry), name: scenarioName(scen, entry), row: entry.settle[sheet.id] })),
    );
  }

  /* 12-23 01:28: 「캠페인에 한 번」 능력을 쓴 표시(탁자 table.campaignUsed) — 끝낸 다른 시나리오들의 log[시나리오].used 를 모은다. */
  function usedLimits(run, scen = '') {
    return Array.from(new Set(campaignRows(run, scen).flatMap(({ entry }) => entry.used || [])));
  }

  /* 손으로 더한 캠페인 토큰: 캠페인마다 run.bagExtraOf[캠페인](그 전에 적은 run.bagExtra 는 어느 캠페인인지 몰라 그대로 더한다). */
  function extraBag(run, camp) {
    const sum = Object.assign({}, run && run.bagExtra);
    Object.entries(((run && run.bagExtraOf) || {})[camp] || {}).forEach(([token, by]) => (sum[token] = (sum[token] || 0) + by));
    return sum;
  }

  /* 12-17 03:51 망령 「난이도에 따라 혼돈 주머니를 안 바꿔요」 · 04:03 「응」(쌓인 캠페인 토큰을 진행 화면에도): 진행의 캠페인 주머니 변화 —
     끝낸 시나리오의 log[시나리오].bag(탁자의 준비 · 「캠±」 · 결말 줄) + 손으로 더한 것. 탁자(room/state.js bagOf)가 난이도 주머니에 차례대로 더한다. */
  function bagSteps(run, scen = '') {
    return campaignRows(run, scen)
      .map(({ entry }) => entry.bag || {})
      .concat(extraBag(run, campaignHere(run, scen)));
  }

  /* 위의 것을 한 표 { 토큰: ±n } 로. */
  function bagChanges(run, scen = '') {
    const changes = {};
    bagSteps(run, scen).forEach((bag) => Object.entries(bag).forEach(([token, by]) => (changes[token] = (changes[token] || 0) + Number(by || 0))));
    Object.keys(changes)
      .filter((token) => !changes[token])
      .forEach((token) => delete changes[token]);
    return changes;
  }

  /* 12-23 01:39 망령 「토큰 언제 들어갔는 지 내역도」: 토큰 하나하나의 내역 [{ token, by, name(시나리오), why, at, live, camp(캠페인 내내) }].
     entry.bagBook 은 12-23 부터 탁자가 적는다 — 그 전 기록은 언제인지는 끝낸 때로, 까닭은 구문에서 짐작한다. */
  function guessWhy(code, token) {
    const inSetup = MKH.auto.setupSteps(code).some((step) => step.op === 'campaignBag' && step.token === token);
    return inSetup ? '시나리오 준비에서' : '결말이나 주머니 창에서';
  }

  function rowBook({ code, entry, name }) {
    const book =
      entry.bagBook && entry.bagBook.length
        ? entry.bagBook
        : Object.entries(entry.bag || {})
            .filter(([, by]) => by)
            .map(([token, by]) => ({ token, by, why: guessWhy(code, token) }));
    return book.map((line) => Object.assign({ at: entry.at }, line, { name, camp: true }));
  }

  function bagBook(run, scen = '') {
    const extra = Object.entries(extraBag(run, campaignHere(run, scen)))
      .filter(([, by]) => by)
      .map(([token, by]) => ({ token, by, name: '손으로 더한 것', why: '세션 노트의 진행 화면에서', camp: true }));
    return campaignRows(run, scen).flatMap(rowBook).concat(extra);
  }

  function changeWords(bag) {
    const label = (token) => (TOKENS.find(([key]) => key === token) || [token, token])[1];
    return Object.entries(bag || {})
      .filter(([, by]) => by)
      .map(([token, by]) => label(token) + ' ' + (by > 0 ? '+' : '−') + Math.abs(by))
      .join(' · ');
  }

  /* 쌓인 캠페인 토큰(지금 캠페인): 합계 · 토큰마다 언제 왜 · 손으로 더하기(탁자 없이 끝낸 시나리오 · 이야기 선택으로 넣은 것). */
  function campaignBagHtml(run) {
    const adders = TOKENS.map(
      ([key, label]) =>
        `<span class="bagx"><button class="ghost mini" data-bagx="${escape(key)}" data-by="-1">−</button>${label}<button class="ghost mini" data-bagx="${escape(key)}" data-by="1">+</button></span>`,
    );
    return (
      `<h4>캠페인 동안 쌓인 토큰 — ${escape(campaignName(campaignHere(run)))}</h4>` +
      `<p><b>${escape(changeWords(bagChanges(run)) || '아직 없어요')}</b></p>` +
      bookHtml(bagBook(run)) +
      '<p class="hint">탁자는 펼 때 그 시나리오 · 난이도의 주머니에 같은 캠페인의 토큰만 더해요. 다른 캠페인을 펴면 앞 캠페인의 토큰은 따라가지 않아요.</p>' +
      `<details><summary>손으로 더하기 · 빼기</summary><div class="chips adders">${adders.join('')}</div></details>`
    );
  }

  const two = (value) => String(value).padStart(2, '0');

  function whenWords(at) {
    const date = new Date(at || 0);
    return at ? `${date.getMonth() + 1}월 ${date.getDate()}일 ${two(date.getHours())}:${two(date.getMinutes())}` : '';
  }

  /* 토큰 내역 줄들(탁자의 기록지 창 · 결과 기록지 · 진행 화면이 같이 쓴다). */
  function bookHtml(lines) {
    const rows = lines.map(
      (line) =>
        `<li class="${line.by > 0 ? 'in' : 'out'}"><b class="bagtok">${escape((TOKENS.find(([key]) => key === line.token) || [0, line.token])[1])} ${line.by > 0 ? '+' : '−'}${Math.abs(line.by)}</b>` +
        `<span>${escape(line.name)}<small>${escape([line.why, line.camp ? '' : '이 시나리오만'].filter(Boolean).join(' · '))}</small></span>` +
        `<time>${escape([whenWords(line.at), line.round ? '라운드 ' + line.round : ''].filter(Boolean).join(' · '))}</time></li>`,
    );
    return rows.length ? `<ul class="bagbook">${rows.join('')}</ul>` : '';
  }

  function bagHtml() {
    const run = current();
    if (!run) {
      return '<p class="hint">혼돈 주머니는 캠페인 진행에 저장돼요. 위에서 「진행 추가」을 눌러 주세요.</p>';
    }
    return campaignBagHtml(run) + '<h4>손으로 적는 주머니</h4>' + manualBagHtml(run);
  }

  function manualBagHtml(run) {
    const total = Object.values(run.bag).reduce((sum, count) => sum + count, 0);
    const faces = TOKENS.flatMap(([key, label]) =>
      Array.from(
        { length: run.bag[key] || 0 },
        () =>
          '<button class="chaos ck-' +
          (/^[a-z_]+$/.test(key) ? key : 'num') +
          '" data-bag="' +
          key +
          '" data-by="-1" title="누르면 빠져요">' +
          label +
          '</button>',
      ),
    );
    const adders = TOKENS.map(([key, label]) => '<button class="pick" data-bag="' + key + '" data-by="1">' + label + '</button>');
    return (
      '<div class="bag">' +
      (faces.join('') || '<span class="hint">아직 비어 있어요. 아래에서 토큰을 넣어 주세요.</span>') +
      '</div>' +
      '<p class="hint">토큰 ' +
      total +
      '개 · 주머니의 토큰을 누르면 빠져요 · 탁자는 펴기 창에서 「진행에 적은 주머니 그대로」를 켰을 때만 이 주머니를 통째로 써요.</p><div class="chips adders"><small>넣기</small>' +
      adders.join('') +
      '</div>'
    );
  }

  /* 진행 하나를 한 파일로 묶는다: 파티 시트 · 그 커스텀 조사자와 전용 카드 · 시나리오 문서(GM 칸 · 오리지널과 그 카드) · 팀 번역.
     팀 공유가 생기기 전까지 다른 기기 · 다른 사람에게 옮기는 길이다. */
  function bundle(run) {
    const sheets = run.party.map((id) => MKH.store.get('sheets', id)).filter(Boolean);
    const investigators = sheets.map((sheet) => MKH.store.get('investigators', sheet.investigator)).filter(Boolean);
    const scenarios = MKH.store.list('scenarios');
    const cardCodes = investigators.flatMap((doc) => doc.signatures).concat(scenarios.flatMap((doc) => doc.cards || []));
    const cards = cardCodes.map((code) => MKH.store.get('cards', code)).filter(Boolean);
    return { kind: 'mangkham-run', version: 1, run, sheets, investigators, cards, scenarios, translations: MKH.store.list('translations') };
  }

  function exportFile() {
    const run = current();
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(bundle(run), null, 1)], { type: 'application/json' }));
    link.download = '망캄호러_' + run.name.replace(/[^\w가-힣]+/g, '_') + '.json';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  async function importFile(file, done) {
    let data = null;
    try {
      data = JSON.parse(await file.text());
    } catch (error) {
      data = null;
    }
    if (!data || data.kind !== 'mangkham-run' || !data.run) {
      MKH.app.status('망캄호러 진행 파일이 아니에요.');
      return;
    }
    ['cards', 'investigators', 'sheets', 'scenarios', 'translations'].forEach((bucket) => {
      (data[bucket] || []).forEach((doc) => MKH.store.put(bucket, doc));
    });
    MKH.store.put('campaigns', data.run);
    currentId = data.run.id;
    MKH.app.status('「' + data.run.name + '」 진행을 불러왔어요.');
    done();
  }

  function entryOf(run, code) {
    run.log[code] = run.log[code] || {};
    return run.log[code];
  }

  /* 진행에 관한 눌림이면 처리하고 true. code 는 지금 열린 시나리오.
     12-14: 세션 노트 쪽 보관소는 늘 사본을 내주므로 고친 그 문서(run)를 올린다 — current() 를 다시 부르면 새 사본이라 고침이 사라졌다(주머니에 넣은 토큰이 빠짐). */
  function onClick(event, code) {
    const data = (event.target.closest('button') || { dataset: {} }).dataset;
    const run = current();
    if (data.run === 'new') {
      create();
    } else if (data.run === 'export') {
      exportFile();
      return false;
    } else if (data.run === 'import') {
      MKH.dom.byId('runFile').click();
      return false;
    } else if (run && data.party) {
      run.party = run.party.includes(data.party) ? run.party.filter((id) => id !== data.party) : run.party.concat(data.party);
    } else if (run && data.partyload) {
      run.party = ((MKH.store.get('parties', data.partyload) || {}).members || []).slice();
    } else if (run && data.bagx) {
      const camp = campaignHere(run);
      const mine = Object.assign({}, (run.bagExtraOf || {})[camp]);
      mine[data.bagx] = (mine[data.bagx] || 0) + Number(data.by);
      run.bagExtraOf = Object.assign({}, run.bagExtraOf, { [camp]: mine });
    } else if (run && data.bag) {
      run.bag[data.bag] = Math.max(0, (run.bag[data.bag] || 0) + Number(data.by));
    } else if (run && data.step === 'log.xp') {
      const entry = entryOf(run, code);
      entry.xp = Math.max(0, (entry.xp || 0) + Number(data.by));
    } else {
      return false;
    }
    MKH.store.put('campaigns', run || current());
    return true;
  }

  /* 진행에 관한 입력이면 저장하고 true. 다시 그려야 하면 'redraw'. */
  function onInput(event, code) {
    const run = current();
    const target = event.target;
    if (!run) {
      return false;
    }
    if (target.id === 'runName') {
      run.name = target.value;
    } else if (target.dataset.log) {
      const entry = entryOf(run, code);
      entry[target.dataset.log] = target.type === 'checkbox' ? target.checked : target.value;
      /* 12-14: 결과 기록지(js/results.js)가 끝낸 차례로 늘어놓도록 처음 끝낸 때를, 조우 자료 없이도 이름을 보이도록 시나리오 이름을 적는다 */
      entry.at = entry.done ? entry.at || Date.now() : entry.at;
      entry.name = entry.name || (MKH.data.card(code) || MKH.store.get('scenarios', code) || {}).name;
    } else {
      return false;
    }
    MKH.store.put('campaigns', run);
    return target.type === 'checkbox' ? 'redraw' : true;
  }

  function onChange(event, done) {
    if (event.target.id === 'runPick') {
      currentId = event.target.value;
      done();
    } else if (event.target.id === 'runFile' && event.target.files[0]) {
      importFile(event.target.files[0], done);
    }
  }

  /* 정산 줄의 외상 글(막간에서 나으면 −) — 시트 · 기록지가 같이 쓴다. */
  function traumaWords(row) {
    const signed = (n) => (n > 0 ? '+' : '−') + Math.abs(n);
    return [row.physical ? '육체 외상 ' + signed(row.physical) : '', row.mental ? '정신 외상 ' + signed(row.mental) : ''].filter(Boolean);
  }

  /* 12-22 21:29 정산 줄의 사망 · 광기(탁자 끝내기 창 — row.fate). */
  function fateWord(row) {
    return { killed: '사망 — 새 조사자로', insane: '광기 — 새 조사자로' }[row.fate] || '';
  }

  /* 덱의 장수에 정산 줄들을 차례대로 얹은 것 { 카드: 장수 } — 빼라는 카드(drop)는 있는 만큼 모두, dropOne 은 한 장씩, 얻은 카드는 한 장씩.
     시트의 「정산 넣기」(js/sheet.js)와 막간 · 결말이 보는 덱(room/story.js)이 같이 쓴다. */
  function deckAfter(deck, rows) {
    const counts = Object.assign({}, deck);
    rows.forEach((row) => {
      const cards = row.cards || [];
      (row.drop || []).filter((code) => !cards.includes(code)).forEach((code) => delete counts[code]);
      (row.dropOne || []).forEach((code) => (counts[code] = Math.max(0, (counts[code] || 0) - 1)));
      cards.forEach((code) => (counts[code] = (counts[code] || 0) + 1));
    });
    return Object.fromEntries(Object.entries(counts).filter(([, n]) => n > 0));
  }

  return {
    deckAfter,
    current,
    fateWord,
    traumaWords,
    TOKENS,
    barHtml,
    logHtml,
    sheetHtml,
    bagHtml,
    bagSteps,
    bagChanges,
    bagBook,
    rowBook,
    bookHtml,
    whenWords,
    allEntries,
    isNewCampaign,
    playsCampaign,
    freshRun,
    startOver,
    splitCampaign,
    changeWords,
    campaignOf,
    campaignHere,
    bookHere,
    toldHere,
    alarmsLeft,
    partsDone,
    campaignName,
    timeline,
    loggedLines,
    historyOf,
    pendingSettles,
    usedLimits,
    carriedInto,
    isDone,
    wasDone,
    settleKey,
    onClick,
    onInput,
    onChange,
  };
})();
