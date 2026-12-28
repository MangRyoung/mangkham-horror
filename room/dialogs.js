/* 탁자의 창들(카드 크게 보기 · 카드 동작 고르기 · 더미 살펴보기 · 주머니 · 탁자 메뉴 · 시나리오 펴기).
   창은 하나(#roomDialog)를 돌려 쓴다. 무엇을 띄웠는지(kind · args)를 기억해 두었다가 탁자가 바뀌면 같은 창을 다시 그린다.
   창 안의 단추도 탁자와 같은 data-do 약속을 쓴다(눌림은 room/table.js). */
MKH.roomdialogs = (function () {
  const { escape } = MKH.text;
  const rules = () => MKH.tablestate;
  const view = () => MKH.tableview;
  const box = () => MKH.dom.byId('roomDialog');
  const cardOf = (code) => MKH.data.card(code) || { name: code, code };
  let current = null;
  /* 12-17 01:43 망령 「카드 확인하려고 눌러서 크게 보면 이제 다시 돌아갈 방법이 없고 닫기 누르면 그냥 1자원이랑 카드 날림 청년이 돼요」(연습이 완벽을 만든다 9장 찾기):
     다른 창에서 카드를 크게 보면 그 창을 기억해 두고, 크게 보기의 「← 돌아가기」 · 닫기 · Esc 가 그 창으로 돌아간다. */
  let previous = null;
  /* 시나리오 펴기 창에서 고르는 중인 값. */
  const setupPick = {
    query: '',
    browse: false,
    ref: '',
    edition: 'base',
    answers: {},
    difficulty: 'standard',
    run: '',
    how: '',
    here: '',
    manualBag: false,
    sheets: null,
    /* 서막에서 이어받기: off = 새로 시작, keep = { 조사자 id: 유지할 자산 uid }. */
    carry: { how: 'on', keep: {} },
  };
  /* 12-09 망령 「돌아온 시리즈로 하고 싶으면 돌아온으로 할 수 있게」: 「돌아온」 상자 자료가 있는 시나리오에서만 고르는 칸이 보인다. */
  const EDITIONS = [
    ['base', '본편'],
    ['return', '돌아온 판'],
  ];
  /* 시나리오 끝내기 창에서 적는 중인 값. */
  const finishPick = {
    run: '',
    xp: 0,
    resolution: '',
    notes: '',
    seats: {},
    done: false,
    options: [],
    chosen: '',
    autoNotes: '',
    answers: {},
    logged: [],
  };
  /* 캠페인 기록지 창에서 보고 있는 진행. */
  const bookPick = { run: '' };

  /* 단추 하나. primary = 채운 단추, tone = 색 갈래(kill: 쓰러뜨림). */
  function button(action, label, { id = '', primary = false, by = '', tone = '' } = {}) {
    const classes = (primary ? '' : 'ghost') + (tone ? ' tone-' + tone : '');
    return `<button class="${classes.trim()}" data-do="${action}" data-id="${escape(id)}"${by ? ` data-by="${by}"` : ''}>${escape(label)}</button>`;
  }

  function frame(title, body) {
    return `<header class="dhead"><b>${escape(title)}</b><button class="ghost mini" data-do="dialogClose">닫기</button></header><div class="dbody">${body}</div>`;
  }

  /* 카드 크게 보기: 카드 DB 와 같은 글 카드(그림 · 양면 포함). */
  /* 12-09 망령 「클릭했을 때 뒷면이 뜨면 어떻게 함」 · 「뒷면은 스포잖아」: 탁자에서는 지금 보이는 면만 보여 준다.
     주요사건 · 주요목적은 앞면만, 장소는 판에서 공개했으면 공개 면 · 아니면(판에 없는 것도) 공개 전 면만. 그 밖의 카드는 그대로. */
  function zoomFace(code) {
    const type = cardOf(code).type_code;
    if (type === 'agenda' || type === 'act') {
      return 'front';
    }
    if (type !== 'location') {
      return '';
    }
    if (MKH.data.openOnly(code)) {
      return 'front';
    }
    const table = MKH.host.table();
    const place = ((table && table.places) || []).find((item) => item.code === code);
    return place && place.revealed ? 'revealed' : 'unrevealed';
  }

  /* 12-09 망령 「뒷면 공개 버튼을 만들고 저기엔 뜨지 말아야」: 가린 면은 「뒷면 보기」를 눌러야만 보인다(back = 그 단추를 누른 뒤). */
  function zoomHtml({ code, back = false }) {
    const face = back ? '' : zoomFace(code);
    const card = cardOf(code);
    const hasBack = Boolean(card.back_text || card.back_name || MKH.locmap.hasBack(code));
    const reveal =
      face && hasBack
        ? `<div class="bar"><span class="sp"></span><button class="ghost mini" data-do="zoomBack" data-id="${escape(code)}">뒷면 보기 — 스포일러 주의</button></div>`
        : '';
    const goBack = previous ? '<div class="bar"><button class="mini" data-do="dialogBack">← 돌아가기</button></div>' : '';
    return frame(MKH.data.faceName(code, face !== 'unrevealed'), goBack + MKH.cardview.render(card, { face }) + reveal);
  }

  /* 카드에 적힌 글(팀 번역이 있으면 그것). 동작 창의 그림 옆에 읽기 좋게 풀어 둔다.
     12-09 망령 「공개 안된 곳 효과는 왜 뜨는 거임? 그리고 왜 영문이야?」:
     side 가 'back' 이면 뒷면 글만 준다(공개 전 장소 — 앞면 효과를 미리 보이지 않는다).
     조우 카드 본문은 한국어 자료가 거의 없어 영어였다 — 한글이 없는 글은 내주지 않는다(카드 그림이 한국어판이라 그림을 크게 보면 된다). 팀 번역을 적어 두면 그것이 뜬다. */
  const HANGUL = /[가-힣]/;

  function cardText(code, side) {
    const card = cardOf(code);
    const translation = MKH.store.get('translations', code) || {};
    const field = side === 'back' ? 'back_text' : 'text';
    const text = translation[field] || card[field] || '';
    return HANGUL.test(text) ? text : '';
  }

  /* 12-16 23:34 팀원 제보 「장소가 공개되지 않았는 데 장소의 자동화 구문을 그냥 보여줘서 스포일러를 합니다(예시: 회합의 다락방)」:
     공개 전 면을 보이는 창(textSide 'back')은 구문을 안 보이고, 주요사건 · 주요목적(sideways)은 뒷면 일(넘기면 … · 찾기 뒷면)을 뺀다. */
  /* 이 카드의 자동화 구문(구문 DB — js/auto.js). 탁자가 이 줄대로 움직인다는 것을 보여 준다. */
  function autoHtml(code, textSide, sideways) {
    if (textSide === 'back') {
      return '';
    }
    const lines = MKH.auto
      .linesOf(cardOf(code).type_code === 'scenario' ? 'scen' : 'cards', code)
      .filter((line) => !sideways || !MKH.auto.backLine(line));
    return lines.length
      ? `<div class="autolines"><small>자동화 구문</small>${lines.map((line) => `<code>${escape(line)}</code>`).join('')}</div>`
      : '';
  }

  function buttonRow(className, buttons) {
    const list = (buttons || []).map(([action, label, options]) => button(action, label, options)).join('');
    return list ? `<div class="${className}">${list}</div>` : '';
  }

  /* 카드 한 장과 그 카드로 할 수 있는 동작들 — 장소 · 적 · 손 · 플레이 영역 카드가 같이 쓰는 창.
     12-09 망령 「적 클릭했을 때 디자인도 좀 개선하고」: 왼쪽에 큰 카드, 오른쪽에 수치 칸(stats) · 상태(body) · 큰 단추(primary) · 작은 단추(secondary) · 카드 글.
     stats: [[글, 값]], body: 수치 단추 · 딱지 HTML, primary / secondary: [[동작, 글, {id, primary, by, tone}]] */
  /* art: 카드 그림 대신 놓을 조각(뒷면만 있는 더미 — 시나리오 더미 창). */
  function sheetHtml({
    title,
    code,
    stats = [],
    body = '',
    primary = [],
    secondary = [],
    note = '',
    warn = '',
    textSide = '',
    artBack = false,
    sideways = false,
    art = '',
  }) {
    const statBoxes = stats.map(([label, value]) => `<span class="statbox"><small>${escape(label)}</small><b>${escape(value)}</b></span>`).join('');
    const text = code ? cardText(code, textSide) : '';
    const side =
      (statBoxes ? `<div class="statrow">${statBoxes}</div>` : '') +
      (body ? `<div class="actbody">${body}</div>` : '') +
      (warn ? `<p class="barred">${escape(warn)}</p>` : '') +
      (note ? `<p class="hint">${escape(note)}</p>` : '') +
      buttonRow('actprimary', primary) +
      buttonRow('actsecondary', secondary) +
      (text ? `<div class="acttext">${MKH.text.markup(text)}</div>` : '') +
      (code ? autoHtml(code, textSide, sideways) : '');
    /* 카드도 그림도 없는 창(배낭)은 그림 자리를 비워 두지 않는다. */
    if (!code && !art) {
      return frame(title, `<div class="actside">${side}</div>`);
    }
    return frame(
      title,
      `<div class="actsheet${sideways ? ' widesheet' : ''}"><div class="actart${sideways ? ' wideart' : ''}">` +
        `${art || (sideways ? view().sidewaysHtml(code, 'zoom', code, true) : view().cardHtml(code, { back: artBack }))}</div><div class="actside">${side}</div></div>`,
    );
  }

  /* 더미 창 · 덱 창(room/deckview.js). */
  const pileDialogHtml = (args) => frame(args.title, MKH.deckview.pileHtml(args));
  const deckDialogHtml = (args) => frame(args.title, MKH.deckview.deckHtml(args));
  const encounterDeckHtml = (args) => frame('조우 덱', MKH.deckview.encounterHtml(args));

  /* 고르는 목록(장소 · 조사자 · 판정 종류). items: [[값, 글]] → data-do=action data-id=값 */
  function chooseHtml({ title, action, items, note = '' }) {
    const list = items.map(([value, label]) => button(action, label, { id: value })).join('');
    return frame(
      title,
      (note ? `<p class="hint">${escape(note)}</p>` : '') + `<div class="chooselist">${list || '<p class="hint">고를 것이 없어요.</p>'}</div>`,
    );
  }

  /* 탁자 기록 창(12-15 15:42 망령 「탁자 기록은 클릭하면 기록 ui 따로 꾸며서 나오고 거기서 되돌리기, 취소 할 수 있게」):
     위 = 되돌리기 · 되돌리기 취소(이 화면에서 한 조작 — 글은 무엇이 되돌아가는지), 아래 = 라운드별 기록 줄(view.logBookHtml). */
  function logDialogHtml({ table, book, filter = '' }) {
    const marks = book();
    const tool = (action, icon, label, empty, what, keys, ghost) =>
      what
        ? `<button class="logtool${ghost ? ' ghost' : ''}" data-do="${action}" title="${keys}"><b>${icon} ${label}</b><small>${escape(what)}</small></button>`
        : `<button class="logtool ghost" disabled><b>${icon} ${label}</b><small>${empty}</small></button>`;
    return frame(
      '탁자 기록',
      `<div class="logtools">${tool('undoLast', '↶', '되돌리기', '되돌릴 조작이 없어요', marks.undo, 'Ctrl + Z', false)}` +
        `${tool('redoLast', '↷', '되돌리기 취소', '취소할 되돌리기가 없어요', marks.redo, 'Ctrl + Y', true)}</div>` +
        '<p class="hint loghint">되돌리기는 이 화면에서 한 조작만이에요. 금색 줄의 「여기까지 ↶」는 그 조작과 그 뒤 내 조작을 함께 되돌려요.</p>' +
        view().logBookHtml(table, marks.ats, filter),
    );
  }

  /* 「판정」 창(12-15 15:17 망령 「아이콘이랑 이미지 띄워서」): 능력 판정 넷 · 지금 장소 조사 · 그 장소의 적(room/testview.js menuHtml). */
  function testMenuDialogHtml({ table, seatId, canSeeHand }) {
    const seat = table.seats[seatId];
    return frame(seat.name + '의 판정', MKH.testview.menuHtml(table, seat, canSeeHand));
  }

  /* 대상 고르기 창(12-10 00:44 망령 「대상창은 이미지도 띄워주고」): 위에 쓰는 카드, 아래에 후보 타일(view.targetTileHtml). */
  function targetHtml({ table, action, source, items, title = '대상 고르기', hint = '누구에게 쓸지 눌러 주세요.' }) {
    const head = source
      ? `<div class="targethead"><span class="targetsrc" data-code="${escape(source)}">${MKH.locmap.sprite(source)}</span>` +
        `<div><b>${escape(cardOf(source).name)}</b><p class="hint">${escape(hint)}</p></div></div>`
      : `<p class="hint">${escape(hint)}</p>`;
    return frame(title, head + view().targetTilesHtml(table, action, items));
  }

  /* 피해 나누기 창(12-10 00:58 망령 「자산이 대신 받는 피해 나누기」). */
  function soakDialogHtml({ table, seatId, hitId }) {
    const seat = table.seats[seatId];
    return frame(
      '피해 나누기',
      '<p class="hint">조력자 · 방호구처럼 체력 · 정신력이 있는 자산이 피해 · 공포를 대신 받아요. 1씩 옮기고, 잘못 옮겼으면 − 로 되돌려요.</p>' +
        view().soakHtml(table, seat, hitId),
    );
  }

  /* 나누기 창(12-23 00:31): 도합 치유 · 피해와 공포 옮기기. 도합 하나짜리는 누르자마자 끝나 「이대로」가 없다. */
  function woundsHint(board, who) {
    if (board.mode === 'heal') {
      return who + '이(가) 도합 ' + board.limit + '까지 치유해요' + (board.one ? '(한 카드에서만)' : '') + '.';
    }
    const ways = board.back
      ? '◀ 는 위 카드로, ▶ 는 그 줄의 카드로 옮겨요. 한 방향으로만'
      : board.giving
        ? '▶ 를 누르면 그 줄의 카드로 옮겨요'
        : '◀ 를 누르면 위 카드로 옮겨요';
    return who + '이(가) 피해 · 공포를 도합 ' + board.limit + '까지 옮겨요. ' + ways + (board.one ? ' · 자산 하나하고만' : '') + '.';
  }

  /* 폭로 창: 방금 공개한 카드마다 그림 · 뽑은 사람 · 카드 글 · 탁자가 한 일(05_actions noteReveal). */
  function revealsHtml({ cards }) {
    const rows = cards.map(({ code, who, did }) => {
      const text = cardText(code);
      const lines = did.map((line) => `<li>${escape(line)}</li>`).join('');
      return (
        `<div class="revealrow">${view().cardHtml(code)}<div class="revealmain"><b>${escape(cardOf(code).name)}</b><small>${escape(who)}</small>` +
        (text ? `<div class="acttext">${MKH.text.markup(text)}</div>` : '') +
        (lines ? `<ul class="revealdid">${lines}</ul>` : '<p class="hint">탁자가 대신 한 일은 없어요. 카드 글대로 해 주세요.</p>') +
        '</div></div>'
      );
    });
    return frame('폭로', `<div class="reveals">${rows.join('')}</div><div class="bar revealfoot"><button data-do="dialogClose">확인</button></div>`);
  }

  function woundsDialogHtml({ table, id, board, code, who }) {
    const head =
      `<div class="targethead"><span class="targetsrc" data-code="${escape(code)}">${MKH.locmap.sprite(code)}</span>` +
      `<div><b>${escape(cardOf(code).name)}</b><p class="hint">${escape(MKH.text.josa(woundsHint(board, who)))}</p></div></div>`;
    const done =
      board.limit === 1
        ? ''
        : `<button data-do="woundDone"${board.used ? '' : ' disabled'}>이대로 하기 (${board.used} / ${board.limit})</button>` +
          `<button class="ghost" data-do="woundReset"${board.used ? '' : ' disabled'}>처음으로</button>`;
    const foot = `<div class="bar woundfoot">${done}<button class="ghost" data-do="decidePick" data-id="${escape(id)}|skip">건너뛰기</button></div>`;
    return frame(board.mode === 'heal' ? '치유 나누기' : '피해 · 공포 옮기기', head + view().woundsHtml(table, board) + foot);
  }

  /* 단서 지불 창: 조사자마다 가진 단서와 낼 수(− + · 적기), 아래에 합계 / 필요. 12-09 망령 「단서 지불 버튼 만들어서 ui 띄워야지」. */
  function payHtml({ table, pay }) {
    const need = rules().actNeed(table);
    const already = table.act.clues || 0;
    const total = Object.values(pay).reduce((sum, count) => sum + count, 0);
    /* 12-17 00:17 「단서 낼 곳」 목표(VIP 구역 · 휘틀리 유적 …): 그 장소에 없는 조사자는 낼 수 없다고 적는다. */
    const place = rules().payPlace(table);
    const rows = rules()
      .seatList(table)
      .map((seat) =>
        rules().canPay(table, seat)
          ? `<div class="payrow">${view().faceHtml(seat)}<b class="payname">${escape(seat.name)}</b><span class="hint">가진 단서 ${seat.clues}</span>` +
            `<span class="count"><button class="ghost mini" data-do="payBy" data-id="${escape(seat.id)}" data-by="-1">−</button>` +
            `<b>${view().numberInput('payBy', pay[seat.id] || 0, seat.id)}</b>` +
            `<button class="ghost mini" data-do="payBy" data-id="${escape(seat.id)}" data-by="1">+</button></span></div>`
          : `<div class="payrow off">${view().faceHtml(seat)}<b class="payname">${escape(seat.name)}</b><span class="hint">${place ? `「${escape(MKH.data.placeName(place))}」에 있어야` : '주요목적에 적힌 장소에 있어야'} 단서를 낼 수 있어요</span></div>`,
      );
    const enough = !need || already + total >= need;
    return frame(
      '단서 지불 — ' + cardOf(table.act.codes[table.act.at]).name,
      `<div class="paylist">${rows.join('')}</div>` +
        `<p class="paysum ${enough ? 'ok' : 'short'}">${view().glyph('clue')} 낼 단서 <b>${total}</b> · 이미 낸 것 ${already}` +
        (need ? ` · 필요 ${need} — ${enough ? '충분해요' : need - already - total + '개 모자라요'}` : '') +
        '</p>' +
        buttonRow('actprimary', [
          ['payGo', '지불', { primary: true, id: 'stay' }],
          ['payGo', '지불하고 다음 장으로', { primary: enough, id: 'advance' }],
        ]),
    );
  }

  function bagHtml({ table }) {
    const rows = MKH.campaign.TOKENS.map(([token]) => {
      const count = table.bag.filter((item) => item === token).length;
      const kept = (table.campaignBag || {})[token] || 0;
      return (
        `<span class="bagrow">${view().tokenChip(token)}<button class="ghost mini" data-do="bagChange" data-id="${escape(token)}" data-by="-1">−</button>` +
        `<b>${count}</b><button class="ghost mini" data-do="bagChange" data-id="${escape(token)}" data-by="1">+</button>` +
        `<button class="ghost mini camp" data-do="campaignBagChange" data-id="${escape(token)}" data-by="-1" title="캠페인 내내 빼기">캠−</button>` +
        `<i class="campby">${kept ? (kept > 0 ? '+' : '') + kept : ''}</i>` +
        `<button class="ghost mini camp" data-do="campaignBagChange" data-id="${escape(token)}" data-by="1" title="캠페인이 끝날 때까지 넣기">캠+</button></span>`
      );
    });
    return frame(
      '혼돈 주머니',
      '<p class="hint">지금 주머니에 든 토큰이에요. − + 는 이 탁자에서만, 「캠− · 캠+」는 「캠페인이 끝날 때까지」 넣고 빼는 것 — 시나리오를 끝낼 때 진행에 적혀 다음 시나리오 주머니에도 들어가요.</p>' +
        `<div class="baggrid">${rows.join('')}</div>` +
        laidTokensHtml(table),
    );
  }

  /* 12-22 21:29 판 위에 놓은 토큰(「이 장소에 토큰을 놓는다」 · 「자기 조사자에 봉인」)과 새로 놓기. */
  function laidTokensHtml(table) {
    const laid = rules()
      .laidTokens(table)
      .map(
        ({ ref, index, token, where }) =>
          `<button class="ghost mini" data-do="laidTokenBack" data-id="${escape(ref)}" data-by="${index}" title="봉인을 풀어 주머니로">${view().tokenChip(token)} ${escape(where)} ✕</button>`,
      );
    return `<div class="bar wrap"><small>봉인한 토큰 — 누르면 주머니로</small>${laid.join('')}<button class="ghost mini" data-do="layTokenOpen">조사자 · 장소 · 적 · 올린 카드에 봉인…</button></div>`;
  }

  /* 12-22 22:49 망령 「봉인은 주머니에서 찾아서 봉인하고 해제해서 되돌려놓을 수도 있어야 하고」: 봉인 창 한 벌 — 위 = 이 자리에 봉인한 토큰(누르면 주머니로),
     아래 = 주머니의 토큰 종류와 개수(누르면 봉인). 카드 글에 맞는 토큰이 앞, 나머지는 「글 밖」으로 흐리게(그래도 누를 수 있다 — 손으로). */
  function sealsHtml({ table, ref }) {
    const { name, sealed, max, fits, quick, note } = rules().sealSheet(table, ref);
    const kinds = MKH.campaign.TOKENS.map(([token]) => token)
      .concat(table.bag)
      .filter((token, index, all) => all.indexOf(token) === index && table.bag.includes(token));
    const pick = (token) => {
      const count = table.bag.filter((one) => one === token).length;
      return `<button class="ghost sealpick${fits(token) ? '' : ' off'}" data-do="sealPut" data-id="${escape(ref)}" data-token="${escape(token)}">${view().tokenChip(token)}<small>${escape(view().tokenLabel(token))} ×${count}</small></button>`;
    };
    const rest = kinds.filter((token) => !fits(token));
    return frame(
      '토큰 봉인 — ' + name,
      `<div class="sealnow"><small>봉인한 토큰 ${sealed.length}${max ? '/' + max : ''} — 누르면 풀려서 주머니로</small>` +
        `<span class="sealrow">${sealed.map((token, index) => view().sealedPick(ref, token, index)).join('') || '<span class="hint">아직 없어요.</span>'}</span></div>` +
        (quick.length
          ? `<div class="bar wrap">${quick.map(([kind, label, ready]) => (ready ? `<button class="ghost" data-do="sealMany" data-id="${escape(ref)}" data-by="${kind}">${escape(label)}</button>` : `<span class="hint">${escape(label)}</span>`)).join('')}</div>`
          : '') +
        `<small>주머니 — 누르면 봉인</small><div class="sealgrid">${kinds.filter(fits).map(pick).join('')}</div>` +
        (rest.length ? `<small>카드 글 밖의 토큰 (손으로)</small><div class="sealgrid">${rest.map(pick).join('')}</div>` : '') +
        `<p class="hint">${escape(note)}</p>`,
    );
  }

  function menuHtml({ table }) {
    const body =
      '<div class="chooselist">' +
      button('asideOpen', '따로 둔 카드 ' + table.aside.length + '장') +
      button('victoryOpen', '승점 더미 ' + table.victory.length + '장') +
      button('collectionOpen', '보유 카드에서 찾아 들이기 — 이름으로 찾아 손 · 판 · 덱 · 위협 영역 어디로든') +
      button('referenceOpen', '시나리오 참조 카드') +
      button('tableCounterAdd', '시나리오 수치 더하기 — 깊이 · 심연의 힘 · 소란 · 날짜처럼 이름을 붙여 세는 칸') +
      button('phaseFixOpen', '단계 · 라운드 손으로 고치기 — 지금 라운드 ' + table.round) +
      button('memoAdd', '메모 붙이기 — 「라운드 끝까지」 · 「이번 게임 동안」처럼 기억해 둘 것') +
      button('keysOpen', '열쇠 옮기기 · 새로 놓기') +
      button('randomOpen', '무작위로 고르기 — 조사자 · 장소 · 적 · 손 카드') +
      button('finishOpen', '시나리오 끝내기 — 진행에 기록') +
      button('interludeList', '막간 진행 — 이야기 · 고르기 · 경험치 · 주머니를 진행에 기록') +
      (MKH.table.onAtlas() ? button('atlasOpen', '세계지도 — 여행 · 경과한 시간 · 기밀문서') : '') +
      button('logbookOpen', '캠페인 기록지') +
      button('seatAddOpen', '조사자 불러오기 · 다시 받기') +
      button('seatRemoveOpen', '조사자 내리기') +
      (table.order.length > 1 ? button('leadOpen', '대표 조사자 바꾸기 — 지금 ' + ((table.seats[table.order[0]] || {}).name || '없음')) : '') +
      button('setupOpen', '다른 시나리오 펴기') +
      button('chatDock', '채팅 창 자리: ' + MKH.room.chatDockLabel() + ' — 눌러서 바꾸기') +
      button(
        'sayToggle',
        MKH.host.sayOn() ? '판 양옆 대사창(스탠딩): 켜짐 — 눌러서 끄기 (이 방)' : '판 양옆 대사창(스탠딩): 꺼짐 — 눌러서 켜기 (이 방)',
      ) +
      button('soundToggle', MKH.tablesound.muted() ? '효과음 켜기' : '효과음 끄기') +
      button('motionCycle', '움직임: ' + MKH.tablefx.motionLabel() + ' — 눌러서 바꾸기') +
      button('autoToggle', table.autoOff ? '자동 처리 켜기' : '자동 처리 끄기 — 폭로 · 교전 · 사냥꾼을 손으로') +
      button('tableClear', '탁자 치우기') +
      '</div>';
    return frame('탁자', body);
  }

  /* ── 시나리오 펴기 ── */
  function scenarioListHtml() {
    const found = MKH.roomscene.choices().filter((choice) => MKH.ui.matchesQuery(choice.search, setupPick.query));
    const byGroup = new Map();
    found.forEach((choice) => byGroup.set(choice.group, (byGroup.get(choice.group) || []).concat(choice)));
    const groups = Array.from(byGroup.entries()).map(([group, choices]) => {
      const picks = choices.map(
        (choice) =>
          `<button class="pick${choice.id === setupPick.ref ? ' on' : ''}" data-do="setupRef" data-id="${escape(choice.id)}">${escape(choice.name)}</button>`,
      );
      return `<div class="scengroup"><small>${escape(group)}</small><div class="chips">${picks.join('')}</div></div>`;
    });
    return groups.join('') || '<p class="hint">찾는 시나리오가 없어요.</p>';
  }

  /* 12-23 03:42 망령 「ui 등은 개선해두고」: 고른 뒤에는 긴 목록을 접고 고른 시나리오 한 줄만 — 「다른 시나리오」를 누르면 다시 목록. */
  function pickedScenario() {
    return setupPick.browse ? null : MKH.roomscene.choices().find((choice) => choice.id === setupPick.ref);
  }

  function scenarioPickHtml() {
    const picked = pickedScenario();
    if (picked) {
      return (
        `<div class="scenpicked"><div><small>${escape(picked.group)}</small><b>${escape(picked.name)}</b></div>` +
        '<button class="ghost mini" data-do="setupBrowse">다른 시나리오</button></div>'
      );
    }
    return (
      `<input id="setupQuery" placeholder="시나리오 이름으로 찾기" value="${escape(setupPick.query)}" aria-label="시나리오 찾기">` +
      `<div class="scenlist">${scenarioListHtml()}</div>`
    );
  }

  /* 펴기 창의 한 줄: 왼쪽 이름 · 오른쪽 고르는 것(좁은 화면은 위아래). */
  function setupRow(label, body) {
    return `<div class="setrow"><small>${label}</small><div>${body}</div></div>`;
  }

  function sheetPicksHtml() {
    const sheets = MKH.store.list('sheets');
    if (!setupPick.sheets) {
      setupPick.sheets = sheets.map((sheet) => sheet.id);
    }
    const picks = sheets.map((sheet) => {
      const on = setupPick.sheets.includes(sheet.id);
      const investigator = cardOf(sheet.investigator);
      return `<button class="pick${on ? ' on' : ''}" data-do="setupSheet" data-id="${escape(sheet.id)}">${escape(sheet.name || investigator.name)}</button>`;
    });
    return picks.join('') || '<span class="hint">세션 노트에 조사자를 고른 시트가 없어요.</span>';
  }

  /* 12-14 망령 「아컴호러만 계속 해」: 「기록지 — 「…」(이)라고 적혀 있나요?」 물음은 고른 진행의 끝낸 시나리오 기록(log[시나리오].logged —
     끝내기 창이 적어 둔 기록지 줄)에 그 글이 있으면 「예」를, 손으로 적은 물음은 구문 「기록 <키>=<답>: <글>」로 이어 둔 답을 먼저 골라 두고 그렇다고 알린다. 탁자가 정하지 않는다 — 누른 답이 늘 우선. */
  const LOG_ASK = /기록지 — 「(.+)」\(이\)라고 적혀 있나요/;
  const YES = '예';
  const bareWords = (text) => String(text).replace(/[^0-9A-Za-z가-힣]/g, '');

  /* 수로 적힌 기록(「기록 수 …」)과 맞는 답: 「2」 · 「0~1」 · 「4 이상」 · 「없음」. */
  function answerForCount(answers, count) {
    return answers.find((answer) => {
      const [low, high] = (answer.match(/\d+/g) || [0]).map(Number);
      return answer.includes('이상') ? count >= low : answer.includes('이하') ? count <= low : count >= low && count <= (high || low);
    });
  }

  /* 「기록 수 <키>: 칸 · 글 · 표시 …」 가 세는 곳. */
  const RECORD_COUNTS = {
    칸: (run, section) => MKH.logbook.countOf(run, MKH.campaign.campaignHere(run, setupPick.ref), section),
    글: (run, pattern, logged) => MKH.logbook.countInLines(logged, pattern),
    표시: (run, mark) => Number(MKH.campaign.toldHere(run, setupPick.ref).marks[mark]) || 0,
  };

  function recordedCount(run, logged, ask) {
    const line = MKH.auto.records(setupPick.ref, 'recordCount').find((record) => record.key === ask.key);
    if (!line || !run) {
      return '';
    }
    const count = RECORD_COUNTS[line.from](run, line.what, logged);
    if (count === null) {
      return '';
    }
    return line.below ? line.below[count < line.below.limit ? 'yes' : 'no'] : answerForCount(ask.answers, count) || '';
  }

  function finishedAnswer(run, ask) {
    const line = MKH.auto.records(setupPick.ref, 'recordDone').find((record) => record.key === ask.key);
    return line && MKH.campaign.wasDone(run, line.ref) ? line.answer : '';
  }

  /* 「기록 표시 …」: 진행이 세는 안쪽 수(헴록 베일의 날짜 — 아직 없으면 첫째)의 차례에 있는 답. */
  function markedAnswer(run, ask) {
    const line = run && MKH.auto.records(setupPick.ref, 'recordMark').find((record) => record.key === ask.key);
    const answer = line && line.answers[(Number(MKH.campaign.toldHere(run, setupPick.ref).marks[line.mark]) || 1) - 1];
    return ask.answers.includes(answer) ? answer : '';
  }

  /* 「질문 부: …」 — 끝낸 부 다음 것. */
  const PART_ASK = '부';
  const nextPart = (run, ask) => (ask.key === PART_ASK && run ? ask.answers[MKH.campaign.partsDone(run, setupPick.ref)] || '' : '');

  /* 「기록 판단 …」: 캠페인 안내의 갈림을 진행에서 따진 답(room/judged.js). 「돌아온」 판에만 있는 물음은 그 판의 줄에서. */
  function judgedAnswer(run, ask) {
    const line = MKH.roomscene.records(setupPick.ref, setupPick.edition, 'recordJudge').find((record) => record.key === ask.key);
    const answer = line ? MKH.tablejudge.answerOf(line, setupPick, run) : '';
    return ask.answers.includes(answer) ? answer : '';
  }

  function recordedAnswer(ask) {
    const run = setupPlan().keeps;
    const logged = MKH.campaign.loggedLines(run, setupPick.ref);
    const has = (text) => logged.some((line) => bareWords(line) === bareWords(text));
    const tied = MKH.auto.records(setupPick.ref).find((record) => record.key === ask.key && ask.answers.includes(record.answer) && has(record.text));
    const found = LOG_ASK.exec(ask.text);
    const written = tied ? tied.answer : found && ask.answers.includes(YES) && has(found[1]) ? YES : '';
    return (
      written || recordedCount(run, logged, ask) || markedAnswer(run, ask) || finishedAnswer(run, ask) || nextPart(run, ask) || judgedAnswer(run, ask)
    );
  }

  /* 펴기에 넘길 답: 누른 답 → 진행 기록에서 읽은 답 → (없으면 구문 쪽에서 첫 답). */
  function setupAnswers() {
    const answers = {};
    MKH.roomscene.questions(setupPick.ref, setupPick.edition).forEach((ask) => {
      const answer = setupPick.answers[ask.key] || recordedAnswer(ask);
      if (answer) {
        answers[ask.key] = answer;
      }
    });
    return answers;
  }

  /* 안내 자료의 「X 항목이 있습니까?」는 손으로 적은 물음과 같은 말로. */
  const askWords = (text) => text.replace(/^(.+) 항목이 있습니까\?$/, '기록지에 「$1」이(가) 있나요?').replace(/^.*$/, MKH.text.josa);

  /* 구문 DB 의 「질문 …」 줄: 기록지를 봐야 하는 갈림을 펴기 전에 묻는다. 안 고르면 첫 답. */
  function questionsHtml() {
    const answers = setupAnswers();
    const answerHtml = (ask, answer, index) => {
      const on = (answers[ask.key] || ask.answers[0]) === answer;
      return `<button class="pick${on ? ' on' : ''}" data-do="setupAnswer" data-id="${escape(ask.key)}" data-by="${index}">${escape(answer)}</button>`;
    };
    const read = (ask) => (!setupPick.answers[ask.key] && recordedAnswer(ask) ? ' <b class="recorded">기록에서 읽음</b>' : '');
    return MKH.roomscene
      .questions(setupPick.ref, setupPick.edition)
      .map(
        (ask) =>
          `<div class="askrow"><small>${escape(askWords(ask.text))}${read(ask)}</small><div class="chips">${ask.answers.map((answer, index) => answerHtml(ask, answer, index)).join('')}</div></div>`,
      )
      .join('');
  }

  /* 12-17 03:51 망령 「난이도에 따라 혼돈 주머니를 안 바꿔요」: 펼 주머니를 미리 보여 준다 — 그 시나리오 · 난이도의 주머니 + 진행의 캠페인 변화.
     세션 노트에서 손으로 적은 진행의 주머니가 있으면 「그대로 쓰기」 단추(켜면 난이도 · 캠페인 변화와 상관없이 그것). */
  function setupBagHtml() {
    const run = setupPlan().keeps;
    const manualFilled = Object.values((run && run.bag) || {}).some((count) => count > 0);
    const manual = manualFilled && setupPick.manualBag;
    const bag = rules().bagOf(run, setupPick.difficulty, setupPick.ref, setupPick.ref, manual);
    const changes = MKH.campaign.changeWords(MKH.campaign.bagChanges(run, setupPick.ref));
    const from = manual ? '진행에 손으로 적은 주머니 그대로' : '난이도 주머니' + (changes ? ' + 이 캠페인에서 쌓인 ' + changes : '');
    const toggle = manualFilled
      ? `<button class="pick${manual ? ' on' : ''}" data-do="setupManualBag" title="세션 노트 「시나리오 · 진행」에서 손으로 적은 주머니">진행에 적은 주머니 그대로</button>`
      : '';
    return (
      `<div class="chips bagpreview"><small>${escape(from)} — ${bag.length}개</small>${bag.map((token) => view().tokenChip(token)).join('')}${toggle}</div>` +
      (manual ? '' : MKH.campaign.bookHtml(MKH.campaign.bagBook(run, setupPick.ref))) +
      '<p class="hint">시나리오 준비에서 「캠페인이 끝날 때까지」 넣는 토큰은 펼 때 더해요.</p>'
    );
  }

  /* ── 어느 진행에 적을지(12-23 01:42 망령 「새 캠페인을 열었으면 진행을 새로 만들거나 덮어씌워야지」) ── */
  const NEW_RUN = 'new';
  const NO_RUN = 'none';
  const HOW_WORDS = { new: '새 진행 만들기', over: '이 진행을 비우고 새로 시작', on: '그대로 이어 적기' };

  /* 고르지 않았을 때: 그 캠페인을 하던 진행(이 탁자의 것 먼저, 다음은 가장 최근에 적은 것) → 아직 아무것도 안 적은 진행 → 새 진행.
     제 캠페인이 없는 시나리오(외전 · 오리지널)는 이 탁자의 진행 → 하나뿐인 진행 → 진행 없이. */
  function suggestedRun() {
    const { campaignOf, playsCampaign, timeline } = MKH.campaign;
    const last = (run) => Math.max(0, ...timeline(run).map((row) => row.entry.at || 0));
    const here = (run) => (run.id === setupPick.here ? 1 : 0);
    const runs = MKH.store.list('campaigns').sort((left, right) => here(right) - here(left) || last(right) - last(left));
    if (!campaignOf(setupPick.ref)) {
      const own = runs.find((run) => here(run)) || (runs.length === 1 ? runs[0] : null);
      return own ? own.id : NO_RUN;
    }
    const known = runs.find((run) => playsCampaign(run, setupPick.ref)) || runs.find((run) => !timeline(run).length);
    return known ? known.id : NEW_RUN;
  }

  /* 펴기 창에서 고른 진행으로 할 일 { picked(고른 딱지), how(none · new · over · on), run(그 문서), asks(고를 것들), keeps(기록 · 토큰을 이어받는 문서 — 새로 시작하면 null) }.
     하던 캠페인을 이어 가면 묻지 않고 이어 적고, 그 진행에 없던 캠페인이면 새 진행이 기본이다. how 는 「진행 id|고른 것」으로 적어 진행을 바꾸면 저절로 풀린다. */
  function setupPlan() {
    const picked = setupPick.run || suggestedRun();
    const run = MKH.store.get('campaigns', picked);
    if (!run) {
      return { picked, how: picked === NEW_RUN ? NEW_RUN : NO_RUN, run: null, asks: [], keeps: null };
    }
    const fresh = MKH.campaign.isNewCampaign(run, setupPick.ref);
    const asks = !MKH.campaign.timeline(run).length ? [] : fresh ? ['new', 'over', 'on'] : ['on', 'over'];
    const chosen = asks.find((how) => setupPick.how === run.id + '|' + how) || asks[0] || 'on';
    return { picked, how: chosen, run, asks, keeps: chosen === 'on' ? run : null, fresh };
  }

  function setupRunHtml() {
    const { picked, how, run, asks, fresh } = setupPlan();
    const runs = MKH.store.list('campaigns').map((item) => [item.id, item.name]);
    const chips = MKH.ui.chips(
      'setup-run',
      runs.concat([
        [NEW_RUN, '+ 새 진행 만들기'],
        [NO_RUN, '진행 없이 (한 판)'],
      ]),
      picked,
    );
    const camps = run ? Array.from(new Set(MKH.campaign.timeline(run).map((row) => row.camp))).map(MKH.campaign.campaignName) : [];
    const words = {
      new: MKH.text.josa(`앉힐 조사자로 새 진행 「${MKH.campaign.freshRun(setupPick.ref, []).name}」을(를) 만들어요. 있던 진행은 그대로예요.`),
      over: run ? MKH.text.josa(`진행 「${run.name}」을(를) 비우고 처음부터 적어요. 있던 기록은 기록지 맨 아래에 접어 둬요.`) : '',
      on: fresh ? '한 진행에 두 캠페인을 이어 적어요. 토큰과 기록은 캠페인마다 따로 세요.' : '',
    };
    const ask = asks.length
      ? (fresh
          ? `<p class="runask">${escape(MKH.text.josa(`진행 「${run.name}」은(는) ${camps.join(' · ')}의 기록이에요. 새 캠페인을 어디에 적을까요?`))}</p>`
          : '') +
        MKH.ui.chips(
          'setup-how',
          asks.map((key) => [run.id + '|' + key, HOW_WORDS[key]]),
          run.id + '|' + how,
        )
      : '';
    return `${chips}${ask}${words[how] && setupPick.ref ? `<p class="hint">${escape(words[how])}</p>` : ''}`;
  }

  /* ── 서막에서 이어받기(room/state 0769_carry.js) ── 이 탁자가 서막이고 고른 시나리오가 그날 낮이면. */
  function carryFrom() {
    const table = MKH.host.table();
    const fits = rules().givesPrelude(table) && rules().takesPrelude(setupPick.ref, setupAnswers());
    return fits ? table : null;
  }

  /* 펴기에 넘길 것(이어받지 않으면 null). */
  function setupCarry() {
    const from = setupPick.carry.how === 'off' ? null : carryFrom();
    return from ? { from, keep: Object.fromEntries(from.order.map((id) => [id, keptAsset(from.seats[id])])) } : null;
  }

  /* 고른 자산. 하나뿐이면 그것. */
  function keptAsset(seat) {
    const assets = rules().carryAssets(seat);
    const chosen = setupPick.carry.keep[seat.id];
    return chosen !== undefined ? chosen : assets.length === 1 ? assets[0].uid : '';
  }

  function carrySeatHtml(seat) {
    const keep = keptAsset(seat);
    const tiles = rules()
      .carryAssets(seat)
      .map(
        (item) =>
          `<button class="carrytile${item.uid === keep ? ' on' : ''}" data-do="setupKeep" data-id="${escape(seat.id)}" data-uid="${escape(item.uid)}" aria-pressed="${item.uid === keep}">${MKH.locmap.sprite(item.code)}<small>${escape(cardOf(item.code).name)}</small></button>`,
      );
    return (
      `<div class="carryrow"><p><b>${escape(seat.name)}</b><span class="hint">손 ${seat.hand.length}장 · 자원 ${seat.resources} · 단서 ${seat.clues}</span></p>` +
      `<div class="carrytiles">${tiles.join('') || '<span class="hint">유지할 자산이 없어요.</span>'}</div></div>`
    );
  }

  function carryHtml() {
    const from = carryFrom();
    if (!from) {
      return '';
    }
    const { how } = setupPick.carry;
    const seats = from.order.filter((id) => !setupPick.sheets || setupPick.sheets.includes(id)).map((id) => from.seats[id]);
    return (
      `<section class="carry"><small>서막에서 이어받기</small>${MKH.ui.chips(
        'setup-carry',
        [
          ['on', '이어받기'],
          ['off', '새로 시작하기'],
        ],
        how,
      )}` +
      (how === 'off'
        ? ''
        : `<p class="hint">손 카드 · 자원 · 단서는 그대로 들고 가요. 조사자마다 유지할 자산을 하나씩 골라 주세요.</p>${seats.map(carrySeatHtml).join('')}`) +
      '</section>'
    );
  }

  /* 물음을 진행에서 따지는 데 드는 캠페인 안내를 받는다 — 받으면 창을 한 번 더 그린다. */
  function needGuide() {
    if (MKH.roomscene.records(setupPick.ref, setupPick.edition, 'recordJudge').length) {
      MKH.tablejudge.need(setupPick.ref, () => current && current.kind === 'setup' && draw()).catch(() => {});
    }
  }

  function setupHtml() {
    needGuide();
    const body =
      scenarioPickHtml() +
      (MKH.roomscene.hasReturn(setupPick.ref) ? setupRow('판', MKH.ui.chips('setup-edition', EDITIONS, setupPick.edition)) : '') +
      questionsHtml() +
      carryHtml() +
      setupRow('난이도', MKH.ui.chips('setup-difficulty', rules().DIFFICULTIES, setupPick.difficulty)) +
      setupRow('캠페인 진행', setupRunHtml()) +
      setupRow('혼돈 주머니', setupBagHtml()) +
      setupRow('앉힐 조사자', `<div class="chips">${sheetPicksHtml()}</div>`) +
      `<div class="bar setupgo"><span class="sp"></span><button data-do="setupGo"${setupPick.ref ? '' : ' disabled'}>탁자 펴기</button></div>`;
    return frame('시나리오 펴기', body);
  }

  /* ── 시나리오 끝내기: 세션 노트의 캠페인 진행(시나리오별 기록)에 결과를 적는다 ── */
  const NO_RUN_HINT =
    '세션 노트의 「시나리오 · 진행」 탭에서 캠페인 진행을 먼저 만들어 주세요. 만든 뒤 「탁자 → 조사자 불러오기 · 다시 받기」를 한 번 누르면 여기에 보여요.';

  /* 12-09 23:00 망령 「끝나면 경험치 정산하고 다음 시나리오 매끄럽게 넘어갈 수 있는지」: 자리마다 얻은 경험치 · 받은 외상을 적어 진행 기록에 남긴다(settle).
     시트에 넣는 것은 세션 노트의 조사자 시트에서(「정산 넣기」) — 탁자는 시트를 고치지 않는다(12-09 「만들고 고치는 곳은 세션 노트」). */
  /* 12-17 02:00 추방한 카드: 덱에 다시 넣으려면 경험치로 다시 사야 한다(시트에서). */
  function exiledHtml(seat) {
    const names = (seat.exiled || []).map((code) => cardOf(code).name);
    return names.length ? `<span class="hint">추방 — 다시 살 카드: ${escape(names.join(', '))}</span>` : '';
  }

  /* 12-22 21:29 결말 · 카드가 「사망」 · 「광기」라고 할 때 적을 칸이 없었다. 진행 기록의 정산 줄(row.fate)에 남고 세션 노트의 결과 기록지 · 정산 글에 보인다. */
  const FATE_WORDS = { '': '살아 있음', killed: '사망', insane: '광기' };

  /* 12-17 02:03 결말에서 얻는 카드(정산 넣기 때 그 조사자의 덱으로): 누르면 다음 조사자에게 넘긴다(동작 finishCard). */
  function settleCardsHtml(row, id) {
    const got = (row.cards || []).map(
      (code) =>
        `<button class="ghost mini gotcard" data-do="finishCard" data-id="${escape(code + '|' + id)}" title="누르면 다음 조사자가 받아요 — 끝까지 가면 아무도 안 받아요">+ ${escape(cardOf(code).name)}</button>`,
    );
    const lost = (row.drop || []).concat(row.dropOne || []).map((code) => `<span class="hint">덱에서 뺌: ${escape(cardOf(code).name)}</span>`);
    return got.concat(lost).join('');
  }

  function settleRowHtml(table, id) {
    const row = finishPick.seats[id];
    return (
      `<div class="settlerow"><b>${escape(table.seats[id].name)}</b>` +
      view().counter('finishSeatXp', row.xp, '경험치', 0, id) +
      view().counter('finishSeatBody', row.physical, '육체 외상', 0, id) +
      view().counter('finishSeatMind', row.mental, '정신 외상', 0, id) +
      `<button class="ghost mini${row.fate ? ' fated' : ''}" data-do="finishSeatFate" data-id="${escape(id)}" title="누를 때마다 바뀌어요">${FATE_WORDS[row.fate || '']}</button>` +
      exiledHtml(table.seats[id]) +
      settleCardsHtml(row, id) +
      '</div>'
    );
  }

  /* 12-14 망령 「시나리오 결과 기록지로 … 고른 결과라던가」 · 「UI 개선 할 수 있을법한 부분은 하구」: 결말은 보통 이 가운데 하나라 눌러서 고른다(글로 고쳐도 된다). */
  const RESOLUTIONS = ['결말 없음', '결말 1', '결말 2', '결말 3', '결말 4'];
  /* 고른 결말을 걸은 것(table.js pickResolution → finishPick.walk): 받을 것 · 물음 · 답을 차례대로(room/story.js).
     12-15 망령 「결말 글도 끝내기 창에서 읽을 수 있게 — 응」: 결말의 이야기 글은 접어 두고 「결말 글 읽기」로 편다. */
  function resolutionWalkHtml(table) {
    const { walk, data, told } = finishPick;
    if (!walk) {
      return '';
    }
    const reads = walk.nodes.some((node) => node.kind === 'story');
    /* 결말 이름은 칸 머리에 이미 있다. */
    const shown = Object.assign({}, walk, { nodes: walk.nodes.filter((node) => node.kind !== 'title' || node.text !== finishPick.resolution) });
    const toggle = reads ? `<button class="ghost mini" data-do="finishTold">${told ? '결말 글 접기' : '결말 글 읽기'}</button>` : '';
    return `<div class="resolution"><div class="bar"><b>${escape(finishPick.resolution)}</b><span class="sp"></span>${toggle}</div>${MKH.tablestory.nodesHtml(shown, table, data, !told)}</div>`;
  }

  function resolutionChips() {
    const names = (finishPick.options || []).length ? finishPick.options.map((option) => option.name) : RESOLUTIONS;
    const chips = names.map(
      (name) =>
        `<button class="pick${finishPick.resolution === name ? ' on' : ''}" data-do="finishResolutionPick" data-id="${escape(name)}">${escape(name)}</button>`,
    );
    return '<div class="chips"><small>결말</small>' + chips.join('') + '</div>';
  }

  /* 12-17 03:51 진행에 적을 캠페인 주머니 변화(준비 · 주머니 창의 「캠±」 · 결말의 주머니 줄) — 다음 시나리오를 펼 때 난이도 주머니에 더해진다. */
  function finishBagHtml() {
    const changes = Object.entries(finishPick.bag || {});
    return changes.length
      ? `<div class="chips bagpreview"><small>캠페인 주머니 — 진행에 적어 다음 시나리오에도</small>${changes
          .map(([token, by]) => `${view().tokenChip(token)}<b>${by > 0 ? '+' : ''}${by}</b>`)
          .join(' ')}</div>`
      : '';
  }

  /* 진홍색 열쇠는 시나리오가 끝나면 다음 시나리오가 아니라 세계지도로 — 결말이 다음 시나리오를 정해 준 때(told)와 첫 시나리오 뒤의 막간이 남은 때는 빼고. */
  const ATLAS_BUTTON = '<button data-do="atlasOpen">세계지도 펴기</button>';

  function atlasNext(told, run) {
    return !told && !interludeButtons() && MKH.campaign.campaignHere(run) === MKH.atlas.CAMP;
  }

  /* 결말 · 막간이 정해 준 다음 것(room/story.js nextOf)을 여는 단추: 막간이면 판 위 막간, 여러 부 가운데 하나면 그 부로 편다. */
  function sceneButton(next) {
    return next.interlude
      ? `<button data-do="interludeOpen" data-id="${escape(next.id)}">막간 「${escape(next.name)}」 진행</button>`
      : `<button data-do="finishNext" data-id="${escape(next.ref)}" data-part="${next.part}">다음 시나리오 「${escape(next.part < 0 ? cardOf(next.ref).name : next.name)}」 펴기</button>`;
  }

  /* 결말들이 「건너뛰고 다음으로」라고 한 막간 · 시나리오(진행 기록의 entry.skip — 장면 id). */
  const skippedIn = (run) => Object.values((run && run.log) || {}).flatMap((entry) => entry.skip || []);

  /* 같은 묶음의 다음 시나리오 — 건너뛰게 된 것은 넘어간다. */
  function laterScene(id, run) {
    const next = MKH.roomscene.nextOf(id);
    const skipped = skippedIn(run).map((scene) => (MKH.tablestory.nextOf(finishPick.data, scene) || {}).ref);
    return next && skipped.includes(next.id) ? laterScene(next.id, run) : next;
  }

  /* 결말이 다음을 정해 주지 않은 때: 남은 부 → 같은 묶음의 다음. */
  function laterButton(table, run) {
    const more = MKH.tablestory.morePart(finishPick.data, table, run);
    const next = more ? { id: table.scen, name: finishPick.data.scenes[more].name } : laterScene(table.scen, run);
    return next
      ? `<button data-do="finishNext" data-id="${escape(next.id)}">다음 시나리오 「${escape(next.name)}」 펴기</button>`
      : '<span class="hint">이 묶음의 마지막 시나리오예요.</span>';
  }

  /* 꿈을 먹는 자의 두 갈래를 함께 하면 다음 단추 대신 여정 그림 — 이번 차례의 칸에 「펴기 · 진행」이 달린다(js/twoways.js). */
  const WAY_PRESS = { scene: 'finishNext', interlude: 'interludeOpen' };
  const wayHtml = (table, run) =>
    MKH.twoways.sideOf(table.ref) && MKH.twoways.isBoth(run)
      ? MKH.twoways.html(run, (kind, id) => `data-do="${WAY_PRESS[kind]}" data-id="${id}"`)
      : '';

  function nextButtons(table, run) {
    const told = MKH.tablestory.nextOf(finishPick.data, MKH.tablestory.nextScene(finishPick.lines));
    return (told ? '' : interludeButtons()) + (atlasNext(told, run) ? ATLAS_BUTTON : told ? sceneButton(told) : laterButton(table, run));
  }

  function finishDoneHtml(table) {
    const run = MKH.store.get('campaigns', finishPick.run) || { name: '' };
    return frame(
      '시나리오 끝내기',
      `<p>${MKH.text.josa('「' + escape(table.name) + '」을(를)')} 진행 「${escape(run.name)}」에 적었어요.</p>` +
        '<p class="hint">세션 노트의 조사자 시트마다 「정산 넣기」가 떠요 — 누르면 경험치 · 외상이 시트에 들어가요. 그다음 덱을 고치고 여기서 다음 시나리오를 펴면, 펼 때 시트를 다시 받아 고친 덱 · 외상으로 앉아요.</p>' +
        wayHtml(table, run) +
        `<div class="bar"><button class="ghost" data-do="setupOpen">다른 시나리오 고르기</button><span class="sp"></span>${wayHtml(table, run) ? '' : nextButtons(table, run)}</div>`,
    );
  }

  /* 이 시나리오 바로 뒤의 막간 가운데 이 진행에서 아직 안 한 것마다 「막간 진행」 단추. */
  function interludeButtons() {
    const run = MKH.store.get('campaigns', finishPick.run) || {};
    const done = (id) => (run.log || {})[MKH.tablestory.interludeKey(id)] || skippedIn(run).includes(id);
    return finishPick.interludes
      .filter((item) => !done(item.id))
      .map((item) => `<button data-do="interludeOpen" data-id="${escape(item.id)}">막간 「${escape(item.name)}」 진행</button>`)
      .join('');
  }

  /* 준비에서 적을 것을 아직 안 적었으면 알린다(캠페인 안내 창의 「진행에 적기」). */
  function prepLeftHtml(table) {
    const { data, scene, prep } = finishPick;
    const words = prep && (table.prep || {}).written !== scene ? MKH.tablestory.summary(prep, table, data) : '';
    return words
      ? `<p class="hint prepleft"><b>준비에서 아직 안 적은 것</b> ${words} <button class="ghost mini" data-do="guideOpen">캠페인 안내에서 적기</button></p>`
      : '';
  }

  function finishHtml({ table }) {
    const runs = MKH.store.list('campaigns');
    if (!runs.length) {
      return frame('시나리오 끝내기', `<p class="hint">${NO_RUN_HINT}</p>`);
    }
    if (finishPick.done) {
      return finishDoneHtml(table);
    }
    finishPick.run = runs.some((run) => run.id === finishPick.run) ? finishPick.run : runs[0].id;
    const runChips = MKH.ui.chips(
      'finish-run',
      runs.map((run) => [run.id, run.name]),
      finishPick.run,
    );
    const body =
      `<p class="hint">「${escape(table.name)}」의 결과를 캠페인 진행에 적어요. 덱 바꾸기는 세션 노트의 조사자 시트에서 해 주세요.</p>` +
      `<small>적을 진행</small>${runChips}` +
      `<div class="bar">${view().counter('finishXp', finishPick.xp, '얻은 경험치')}<span class="hint">승점으로 센 값이에요. 고치면 모두의 경험치가 같이 바뀌어요.</span></div>` +
      (finishPick.scene ? MKH.tablestory.partsHtml(finishPick.data, table, finishPick.scene) : '') +
      prepLeftHtml(table) +
      resolutionChips() +
      resolutionWalkHtml(table) +
      '<small>정산 — 조사자마다 (쓰러지면 외상 1 이 들어가 있어요)</small>' +
      Object.keys(finishPick.seats)
        .filter((id) => table.seats[id])
        .map((id) => settleRowHtml(table, id))
        .join('') +
      finishBagHtml() +
      `<input id="finishResolution" placeholder="결말 — 위에서 고르거나 적어요 (예: 결말 1 — 라이타를 살림)" value="${escape(finishPick.resolution)}" aria-label="결말">` +
      `<textarea id="finishNotes" rows="5" placeholder="진행 기록: 기록지에 적을 것, 죽거나 미친 조사자, 얻은 이야기 자산 …" aria-label="진행 기록">${escape(finishPick.notes)}</textarea>` +
      /* 12-15 16:26 망령 「시나리오 끝내기에 아예 그냥 기록 날리고 비우는 기능도 추가」: 진행에 적지 않고 탁자만 비우는 단추(한 번 더 묻는다 — finishDiscard). */
      '<div class="bar"><button class="ghost" data-do="finishDiscard" title="진행에 아무것도 적지 않고 탁자를 비워요">기록 없이 탁자 비우기</button>' +
      '<span class="sp"></span><button data-do="finishGo">진행에 적기</button></div>';
    return frame('시나리오 끝내기', body);
  }

  /* 12-17 04:45 망령 「막간 진행은 다 같이 볼 수 있어야 해. 탁자 보드에 ui를 띄워 둬」: 판 위 막간 칸 — 탁자(table.interlude)에 둬서 모두의 화면에 같이 뜨고,
     누구나 답을 누르고 「진행에 적기」를 누른다. 글 · 물음 · 받는 사람이 안내서 차례대로 한 흐름이다(room/story.js nodesHtml).
     walk = 지금 답까지 걸은 것(다 적은 뒤에는 null), folded = 이야기 글을 이 화면에서만 접는다. */
  function interludeBoardHtml(table, walk, data, folded) {
    const { name, done } = table.interlude;
    if (done) {
      return interludeDoneHtml(table);
    }
    const runs = MKH.store.list('campaigns');
    const words = MKH.tablestory.summary(walk, table, data);
    return (
      interludeHead(name, SHARED_NOTE, readingKeys(folded)) +
      `<div class="interread">${MKH.tablestory.nodesHtml(walk, table, data, folded)}</div>` +
      interludeFoot(table, runs, words ? `<p class="hint"><b>적힐 것</b> ${words}</p>` : '', walk.open)
    );
  }

  const SHARED_NOTE = '모두에게 보여요 · 누구나 답을 누를 수 있어요';
  const readingKeys = (folded) => [
    ['interludeFold', folded ? '이야기 글 펴기' : '이야기 글 접기'],
    ['interludeClose', '그만두기'],
  ];

  /* 아직 고를 것이 남았으면 흐린 단추로 — 도중에 적어 버리면 그 막간은 끝난 것이 된다. */
  function interludeFoot(table, runs, words, left) {
    const press = left
      ? '<button data-do="askGo">안 고른 곳</button><button class="ghost" data-do="interludeWrite" title="아직 고르지 않은 것이 있어요">이대로 적기</button>'
      : '<button data-do="interludeWrite">진행에 적기</button>';
    const write = runs.length ? press : '';
    return `<footer>${words}<div class="bar">${interludeRunHtml(table, runs)}<span class="sp"></span>${write}</div></footer></section>`;
  }

  /* 두 갈래를 같이 보는 막간 칸(room/pairview.js). look = { folded, tab }. */
  function pairBoardHtml(table, halves, look) {
    return (
      boardHead(table.interlude.name, SHARED_NOTE, readingKeys(look.folded), ' paired') +
      MKH.pairview.bodyHtml(halves, look) +
      interludeFoot(
        table,
        MKH.store.list('campaigns'),
        MKH.pairview.writesHtml(halves),
        halves.some((half) => half.walk.open),
      )
    );
  }

  /* 시나리오 도중의 막간 칸(room/story.js walkAside) — 같은 자리 · 같은 꼴. 적을 진행이 없어도 이어서 할 수 있다. */
  function middleBoardHtml(table, { name, entry }, whole, data, folded) {
    const reader = entry && table.seats[table.interlude.by];
    /* 칸 머리와 똑같은 첫 제목은 또 쓰지 않는다. */
    const [first] = whole.nodes;
    const doubled = first && first.kind === 'title' && first.text.replace(/<[^>]+>/g, '').endsWith(name);
    const walk = doubled ? Object.assign({}, whole, { nodes: whole.nodes.slice(1) }) : whole;
    const run = MKH.store.get('campaigns', table.run);
    const words = MKH.tablestory.summary(walk, table, data);
    const where = run ? `진행 「${escape(run.name)}」에 적고 이 탁자에도 넣어요.` : '이어 둔 진행이 없어 이 탁자에만 넣어요.';
    return (
      boardHead(
        (entry ? '캠페인 안내 — ' : '시나리오 막간 — ') + name,
        reader ? '읽은 조사자 — ' + reader.name : '모두에게 보여요 · 누구나 답을 누를 수 있어요',
        [
          ['interludeFold', folded ? '이야기 글 펴기' : '이야기 글 접기'],
          ['interludeClose', '그만두기'],
        ],
      ) +
      `<div class="interread">${MKH.tablestory.nodesHtml(walk, table, data, folded)}</div>` +
      `<footer>${words ? `<p class="hint"><b>적힐 것</b> ${words}</p>` : ''}` +
      `<div class="bar"><span class="hint">${where}</span><span class="sp"></span><button data-do="midWrite">이야기를 마치고 계속하기</button></div></footer></section>`
    );
  }

  /* ── 진홍색 열쇠의 세계지도(js/atlas.js · room/table/045_atlas.js) ── 12-23 02:10 망령 「ui도 이쁘게 잘 해놓고」: 막간 칸과 같은 자리 · 같은 꼴. */
  const atlasHead = (buttons) => boardHead('세계지도', '모두에게 보여요 · 누구나 고를 수 있어요', buttons, ' atlas');

  function atlasWaitHtml() {
    return atlasHead([['atlasClose', '닫기']]) + '<p class="hint">세계지도를 받는 중이에요…</p></section>';
  }

  function atlasBoardHtml(open, run, data, fixing) {
    const atlas = MKH.atlas;
    if (!run) {
      return atlasHead([['atlasClose', '닫기']]) + `<p class="hint">${NO_RUN_HINT}</p></section>`;
    }
    const state = atlas.stateOf(run);
    const found = atlas.routes(state);
    const { pick } = open;
    const going = pick && !atlas.barred(state, pick);
    const more = going ? found[pick].cost + (open.extra || 0) : 0;
    const pressing = (id) => `data-do="atlasPick" data-id="${escape(id)}"`;
    const keys = atlas.heldKeys(state, data.keyNames || {});
    return (
      atlasHead([
        ['atlasFix', fixing ? '손으로 고치기 끝' : '손으로 고치기'],
        ['logbookOpen', '기록지'],
        ['atlasClose', '닫기'],
      ]) +
      atlas.timeHtml(state, more, fixing ? stepButtons('atlasTime') : '') +
      `<div class="atbody">${atlas.mapHtml(state, found, pick, pressing)}<div class="atside">` +
      atlas.placeHtml(state, found, pick || state.here, atlasFoot(state, open, run, data, more, fixing)) +
      `${atlas.reachHtml(state, found, pick, pressing)}${keys ? `<section class="atkeys"><b>열쇠</b>${keys}</section>` : ''}</div></div></section>`
    );
  }

  const stepButtons = (action) =>
    `<span class="lbcount"><button class="lbstep" data-do="${action}" data-by="-1" aria-label="시간 −">−</button><button class="lbstep" data-do="${action}" data-by="1" aria-label="시간 +">+</button></span>`;

  /* 도시 쪽지의 아래: 고른 곳이면 「여행하기」, 지금 있는 곳이면 거기서 할 일. */
  function atlasFoot(state, open, run, data, more, fixing) {
    const id = open.pick || state.here;
    const here = id === state.here ? atlasHereHtml(id, run, data) : '';
    const go = open.pick && !MKH.atlas.barred(state, id) ? atlasGoHtml(state, open, more) : '';
    return here + go + (fixing ? atlasFixHtml(state, id) : '');
  }

  function atlasGoHtml(state, open, more) {
    const side = MKH.atlas.place(open.pick).kind === 'side';
    const extra = side
      ? `<div class="atextra"><small>외전에 드는 경험치만큼 시간을 더 써요</small><b>+${open.extra || 0}</b>${stepButtons('atlasExtra')}</div>`
      : '';
    const reports = MKH.atlas.crossing(state, more).map((report) => `${report.name}(${report.sign})`);
    const warn = reports.length ? `<p class="atwarn">가는 동안 상태 보고서를 읽게 돼요 — ${escape(reports.join(' · '))}</p>` : '';
    return `${extra}${warn}<div class="bar"><button data-do="atlasGo">여행하기 — 시간 ${more}</button></div>`;
  }

  /* 닿은 곳에서 할 일: 막간이면 판 위에 펴기, 시나리오면 펴기 창, 외전 도시면 펴기 창의 찾기. 이미 한 것은 다음 여행을 고르라고. */
  function atlasHereHtml(id, run, data) {
    const spot = MKH.atlas.place(id);
    const been = MKH.atlas.stateOf(run).visited.includes(id);
    const scene = data.scenes[spot.scene];
    const log = run.log || {};
    if (!been) {
      return '<p class="hint">여기서 출발해요. 지도나 목록에서 갈 곳을 골라 주세요.</p>';
    }
    if (!scene) {
      return `<div class="bar"><button data-do="atlasSide">외전 펴기</button></div>`;
    }
    const reference = (scene.refs || [])[0];
    const done = (log[reference || MKH.tablestory.interludeKey(spot.scene)] || {}).done;
    if (done) {
      return '<p class="hint">여기서 할 일은 끝났어요. 다음에 갈 곳을 골라 주세요.</p>';
    }
    return reference
      ? `<div class="bar"><button data-do="finishNext" data-id="${escape(reference)}">시나리오 「${escape(cardOf(reference).name)}」 펴기</button></div>`
      : `<div class="bar"><button data-do="interludeOpen" data-id="${escape(spot.scene)}">「${escape(scene.name)}」 진행</button></div>`;
  }

  const atlasFixHtml = (state, id) => MKH.atlas.fixHtml(state, id, (what) => `data-do="atlasMark" data-what="${what}" data-id="${escape(id)}"`);

  function interludeHead(name, note, buttons) {
    return boardHead(/막간|서막|에필로그|여행/.test(name) ? name : '막간 — ' + name, note, buttons);
  }

  function boardHead(title, note, buttons, kind = '') {
    const keys = buttons.map(([action, label]) => `<button class="ghost mini" data-do="${action}">${label}</button>`).join('');
    return `<section class="interboard${kind}"><header><b>${escape(title)}</b><span class="hint">${note}</span><span class="keys">${keys}</span></header>`;
  }

  /* 적을 진행: 하나면 이름만, 여럿이면 고르기. */
  function interludeRunHtml(table, runs) {
    if (!runs.length) {
      return `<span class="hint">${NO_RUN_HINT}</span>`;
    }
    const mine = runs.find((run) => run.id === table.interlude.run);
    const picks = runs.map(
      (run) => `<button class="pick${run === mine ? ' on' : ''}" data-do="interludeRun" data-id="${escape(run.id)}">${escape(run.name)}</button>`,
    );
    return '<small>적을 진행</small>' + (runs.length === 1 && mine ? escape(mine.name) : picks.join(''));
  }

  function interludeWaitHtml(asked) {
    if (asked.missing) {
      const lost = '이 시나리오의 자료에 그 항목이 없어요 — 캠페인 안내서를 직접 읽어 주세요.';
      return boardHead(asked.name, '', [['interludeClose', '닫기']]) + `<p class="hint">${lost}</p></section>`;
    }
    const word = asked.folder ? '막간을 받는 중이에요…' : '막간 화면이 바뀌었어요 — 닫고 「막간 진행」에서 다시 열어 주세요.';
    return interludeHead(asked.name || '', '', [['interludeClose', '닫기']]) + `<p class="hint">${word}</p></section>`;
  }

  function interludeDoneHtml(table) {
    const { name, run, before, next: told } = table.interlude;
    const next = MKH.data.card((before || [])[0]);
    const doc = MKH.store.get('campaigns', run) || { name: '' };
    const way = wayHtml(table, doc);
    const nextButton = told
      ? sceneButton(told)
      : next
        ? `<button data-do="finishNext" data-id="${escape(next.code)}">다음 시나리오 「${escape(next.name)}」 펴기</button>`
        : table.interlude.folder === MKH.atlas.FOLDER
          ? ATLAS_BUTTON
          : '';
    return (
      interludeHead(name, '', [['interludeClose', '닫기']]) +
      `<p>진행 「${escape(doc.name)}」에 적었어요. 얻은 카드 · 경험치 · 외상은 세션 노트 조사자 시트의 「정산 넣기」로, 혼돈 주머니 변화는 다음 시나리오를 펼 때 들어가요.</p>` +
      `${way || `<div class="bar"><span class="sp"></span>${nextButton}</div>`}</section>`
    );
  }

  /* ── 캠페인 기록지(js/logbook.js): 처음에는 이 탁자가 이어 둔 진행을 편다 ── */
  function logbookHtml({ table }) {
    const runs = MKH.store.list('campaigns');
    if (!runs.length) {
      return frame('캠페인 기록지', `<p class="hint">${NO_RUN_HINT}</p>`);
    }
    const known = (id) => runs.some((run) => run.id === id);
    const here = (table && table.run) || '';
    bookPick.run = known(bookPick.run) ? bookPick.run : known(here) ? here : runs[0].id;
    const runChips =
      runs.length > 1
        ? MKH.ui.chips(
            'book-run',
            runs.map((run) => [run.id, run.name]),
            bookPick.run,
          )
        : '';
    const live = here === bookPick.run ? table : null;
    const book = MKH.logbook.html(MKH.store.get('campaigns', bookPick.run), {
      scen: live ? live.scen : '',
      live,
      chip: view().tokenChip,
      go: (scene) => ` data-do="valeGo" data-id="${escape(scene)}"`,
    });
    return frame('캠페인 기록지', runChips + book);
  }

  /* 12-09 22:07 망령 「응 그럼 좋겠네」: 조사자 현황판 · 매트 머리에서 그 자리 시트의 한 장 보기(세션 노트 시트 탭과 같은 js/sheetview.js). */
  function onePageHtml({ id }) {
    const sheet = MKH.store.get('sheets', id);
    const investigator = sheet && MKH.data.card(sheet.investigator);
    if (!investigator) {
      return frame('한 장 보기', '<p class="hint">이 자리의 시트를 세션 노트에서 찾지 못했어요.</p>');
    }
    return MKH.sheetview.paperHtml(sheet, investigator);
  }

  /* 12-15 망령 「캠페인 가이드는 어디서 보지?」: 캠페인 안내 창 — 안내서의 준비 차례를 읽는 차례대로(자료 data/story — tools/build_story.py).
     12-23 01:59 망령 「이런 케이스들 다 검토해」: 전에는 「기록지에 X 가 있으면 …」의 갈래를 모두 늘어놓기만 했다. 이제 막간 · 결말과 같은 엔진으로 이 진행의 기록을 읽어
     맞는 갈래만 보이고(읽은 것은 알약 — 눌러 뒤집는다), 고르기는 단추로, 준비에서 생긴 일은 「진행에 적기」로 적는다(room/story.js walkPrep). 오리지널 시나리오는 적은 글 그대로(own). */
  function guideHtml({ table, own, data, scene }) {
    const story = MKH.tablestory;
    const walk = own ? { nodes: own, lines: [], open: 0 } : story.walkPrep(table, data, scene);
    const parts = own ? '' : story.partsHtml(data, table, scene);
    return frame(table.name + ' — 캠페인 안내', parts + story.nodesHtml(walk, table, data) + (own ? '' : prepFootHtml(table, walk, data, scene)));
  }

  /* 준비에서 적을 것(카드 · 외상 · 기록지 …)이 있을 때만 — 적으면 진행 기록에 「준비 — 시나리오」로 남고, 카드 · 외상은 이 탁자의 조사자에게도 바로. */
  function prepFootHtml(table, walk, data, scene) {
    const run = MKH.store.get('campaigns', table.run);
    const words = MKH.tablestory.summary(walk, table, data);
    if ((table.prep || {}).written === scene) {
      return `<p class="hint">준비에서 생긴 일은 진행 「${escape(run ? run.name : '')}」에 적었어요.</p>`;
    }
    if (!run || !words) {
      return '';
    }
    return (
      `<div class="prepfoot"><p class="hint"><b>적힐 것</b> ${words}</p>` +
      '<button data-do="prepWrite" title="진행 기록에 적고, 카드 · 외상은 이 탁자의 조사자에게도 바로 넣어요">진행에 적기</button></div>'
    );
  }

  const KINDS = {
    guide: guideHtml,
    onepage: onePageHtml,
    logbook: logbookHtml,
    zoom: zoomHtml,
    sheet: sheetHtml,
    pile: pileDialogHtml,
    deck: deckDialogHtml,
    encdeck: encounterDeckHtml,
    choose: chooseHtml,
    target: targetHtml,
    testMenu: testMenuDialogHtml,
    log: logDialogHtml,
    soak: soakDialogHtml,
    wounds: woundsDialogHtml,
    reveals: revealsHtml,
    pay: payHtml,
    bag: bagHtml,
    seals: sealsHtml,
    menu: menuHtml,
    setup: setupHtml,
    finish: finishHtml,
  };

  function draw() {
    box().innerHTML = KINDS[current.kind](current.args);
  }

  function open(kind, args = {}) {
    if (kind !== 'zoom') {
      previous = null;
    } else if (current && current.kind !== 'zoom' && box().open) {
      previous = current;
    }
    /* 같은 더미를 다시 그릴 때(맨 위로 · 밑으로)는 보던 자리에. */
    const stay = kind === 'pile' && current && current.kind === kind && current.args.title === args.title ? box().scrollTop : 0;
    current = { kind, args };
    box().classList.toggle('wide', kind === 'logbook' || Boolean(args.sideways));
    box().classList.toggle('paper', kind === 'onepage');
    draw();
    if (!box().open) {
      box().showModal();
    }
    box().scrollTop = stay;
    MKH.atlas.settle(box());
  }

  /* 더미 창에서 고르는 중인 것(picks · filter)을 고치고 보던 자리에 다시 그린다. */
  function pileArgs() {
    return current && current.kind === 'pile' ? current.args : { codes: [], takes: [] };
  }

  function editPile(edit) {
    const at = box().scrollTop;
    Object.assign(pileArgs(), edit);
    draw();
    box().scrollTop = at;
  }

  /* 거르는 칸에 적는 동안: 적던 칸은 그대로 두고 카드만 감추거나 보인다. */
  function findInPile(word) {
    const args = pileArgs();
    args.filter = Object.assign({}, args.filter, { word });
    box()
      .querySelectorAll('.pilecard[data-at]')
      .forEach((card) => {
        card.hidden = !MKH.deckview.fits(args.codes[Number(card.dataset.at)], args.filter);
      });
  }

  function close() {
    if (current && current.kind === 'zoom' && previous) {
      back();
      return;
    }
    current = null;
    previous = null;
    if (box().open) {
      box().close();
    }
  }

  /* 크게 보기 전에 열려 있던 창으로 돌아간다(없으면 닫는다). */
  function back() {
    const before = previous;
    previous = null;
    if (before) {
      open(before.kind, before.args);
    } else {
      close();
    }
  }

  /* Esc 로 닫을 때도 같은 길로(크게 보기면 앞 창으로). */
  function onCancel(event) {
    if (current && current.kind === 'zoom' && previous) {
      event.preventDefault();
      back();
    }
  }

  /* 탁자가 바뀌었을 때: 탁자를 그대로 보여 주던 창(주머니 · 메뉴)만 새 탁자로 다시 그린다. 나머지는 연 쪽이 다시 연다. */
  function refresh(table) {
    if (current && table && ['bag', 'menu', 'finish', 'log', 'guide'].includes(current.kind)) {
      current.args.table = table;
      draw();
    }
  }

  /* 시나리오 찾기 칸에 적는 동안: 적던 칸은 그대로 두고 목록만 다시 그린다. */
  function filterScenarios(query) {
    setupPick.query = query;
    box().querySelector('.scenlist').innerHTML = scenarioListHtml();
  }

  function isOpen() {
    return Boolean(current);
  }

  function openKind() {
    return current ? current.kind : '';
  }

  return {
    pileArgs,
    editPile,
    findInPile,
    cardText,
    open,
    close,
    back,
    onCancel,
    refresh,
    isOpen,
    openKind,
    filterScenarios,
    setupPick,
    finishPick,
    setupPlan,
    bookPick,
    atlasWaitHtml,
    atlasBoardHtml,
    interludeBoardHtml,
    pairBoardHtml,
    middleBoardHtml,
    interludeWaitHtml,
    setupAnswers,
    setupCarry,
  };
})();
