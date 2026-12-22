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
    return run.id + ':' + code + (entry.at ? ':' + entry.at : '');
  }

  function isDone(code) {
    const run = current();
    return Boolean(run && run.log[code] && run.log[code].done);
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

  /* 캠페인 기록지(TTS 의 기록지를 옮긴 것 — js/logsheet.js): 진행마다 한 장을 골라 그림 위의 칸에 적는다. 탁자(room/)의 「캠페인 기록지」와 같은 값을 쓴다. */
  function sheetHtml() {
    const run = current();
    if (!run) {
      return '';
    }
    const log = MKH.logsheet.get(run.sheet);
    if (!log) {
      const options = MKH.logsheet
        .choices()
        .map((item) => '<option value="' + escape(item.id) + '">' + escape(MKH.logsheet.label(item)) + '</option>');
      return (
        '<h3>캠페인 기록지 <span class="hint">TTS 모드의 기록지를 옮긴 것이에요</span></h3>' +
        '<select id="runSheet" aria-label="기록지 고르기"><option value="">기록지 고르기…</option>' +
        options.join('') +
        '</select>'
      );
    }
    return (
      '<h3>캠페인 기록지 <span class="hint">' +
      escape(MKH.logsheet.label(log)) +
      '</span> <button class="ghost mini" data-run="sheetChange">다른 기록지로</button></h3>' +
      MKH.logsheet.html(log, (run.sheets || {})[log.id] || {})
    );
  }

  /* 기록지의 칸에 적은 것을 진행에 넣는다. */
  function writeSheet(run, target) {
    run.sheets = run.sheets || {};
    run.sheets[run.sheet] = run.sheets[run.sheet] || {};
    MKH.logsheet.apply(run.sheets[run.sheet], target);
  }

  /* 12-17 03:51 망령 「난이도에 따라 혼돈 주머니를 안 바꿔요」 · 04:03 「응」(쌓인 캠페인 토큰을 진행 화면에도): 진행의 캠페인 주머니 변화 { 토큰: ±n } —
     끝낸 시나리오의 log[시나리오].bag(탁자의 준비 · 「캠±」 · 결말 줄) + 손으로 더한 것 run.bagExtra. skip = 다시 펴는 그 시나리오(그 시나리오의 것은 준비에서 다시 넣는다).
     탁자(room/state.js bagOf)가 난이도 주머니에 더한다. */
  function bagChanges(run, skip = '') {
    const changes = {};
    const add = (bag) => Object.entries(bag || {}).forEach(([token, by]) => (changes[token] = (changes[token] || 0) + Number(by || 0)));
    Object.entries((run && run.log) || {})
      .filter(([key, entry]) => key !== skip && entry && entry.done)
      .forEach(([, entry]) => add(entry.bag));
    add(run && run.bagExtra);
    Object.keys(changes)
      .filter((token) => !changes[token])
      .forEach((token) => delete changes[token]);
    return changes;
  }

  function changeWords(bag) {
    const label = (token) => (TOKENS.find(([key]) => key === token) || [token, token])[1];
    return Object.entries(bag || {})
      .filter(([, by]) => by)
      .map(([token, by]) => label(token) + ' ' + (by > 0 ? '+' : '−') + Math.abs(by))
      .join(' · ');
  }

  /* 쌓인 캠페인 토큰: 합계 · 시나리오마다 · 손으로 더하기(탁자 없이 끝낸 시나리오 · 이야기 선택으로 넣은 것). */
  function campaignBagHtml(run) {
    const rows = Object.entries(run.log || {})
      .filter(([, entry]) => entry && entry.done && changeWords(entry.bag))
      .map(([code, entry]) => `<li>${escape(entry.name || code)} — ${escape(changeWords(entry.bag))}</li>`);
    const extra = changeWords(run.bagExtra);
    const adders = TOKENS.map(
      ([key, label]) =>
        `<span class="bagx"><button class="ghost mini" data-bagx="${escape(key)}" data-by="-1">−</button>${label}<button class="ghost mini" data-bagx="${escape(key)}" data-by="1">+</button></span>`,
    );
    return (
      '<h4>캠페인 동안 쌓인 토큰</h4>' +
      `<p><b>${escape(changeWords(bagChanges(run)) || '아직 없어요')}</b></p>` +
      (rows.length || extra ? `<ul class="baglog">${rows.join('')}${extra ? `<li>손으로 더한 것 — ${escape(extra)}</li>` : ''}</ul>` : '') +
      '<p class="hint">탁자는 펼 때 그 시나리오 · 난이도의 주머니에 이 토큰들을 더해요. 시나리오 준비 · 결말의 「캠페인이 끝날 때까지」 토큰과 탁자 주머니 창의 「캠±」가 끝낼 때 여기에 쌓여요.</p>' +
      `<details><summary>손으로 더하기 · 빼기</summary><div class="chips adders">${adders.join('')}</div></details>`
    );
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
    } else if (run && data.run === 'sheetChange') {
      run.sheet = '';
    } else if (run && data.ls) {
      writeSheet(run, event.target.closest('button'));
    } else if (run && data.party) {
      run.party = run.party.includes(data.party) ? run.party.filter((id) => id !== data.party) : run.party.concat(data.party);
    } else if (run && data.partyload) {
      run.party = ((MKH.store.get('parties', data.partyload) || {}).members || []).slice();
    } else if (run && data.bagx) {
      run.bagExtra = Object.assign({}, run.bagExtra);
      run.bagExtra[data.bagx] = (run.bagExtra[data.bagx] || 0) + Number(data.by);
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
    } else if (target.dataset.ls) {
      writeSheet(run, target);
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
    } else if (event.target.id === 'runSheet' && current()) {
      const run = current();
      run.sheet = event.target.value;
      MKH.store.put('campaigns', run);
      done();
    } else if (event.target.id === 'runFile' && event.target.files[0]) {
      importFile(event.target.files[0], done);
    }
  }

  /* 12-22 21:29 정산 줄의 사망 · 광기(탁자 끝내기 창 — row.fate). */
  function fateWord(row) {
    return { killed: '사망 — 새 조사자로', insane: '광기 — 새 조사자로' }[row.fate] || '';
  }

  return { fateWord, TOKENS, barHtml, logHtml, sheetHtml, bagHtml, bagChanges, isDone, settleKey, onClick, onInput, onChange };
})();
