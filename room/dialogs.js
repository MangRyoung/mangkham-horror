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
    ref: '',
    edition: 'base',
    answers: {},
    difficulty: 'standard',
    run: '',
    how: '',
    here: '',
    manualBag: false,
    sheets: null,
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
    return frame(card.name, goBack + MKH.cardview.render(card, { face }) + reveal);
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
    return frame(
      title,
      `<div class="actsheet${sideways ? ' widesheet' : ''}"><div class="actart${sideways ? ' wideart' : ''}">` +
        `${art || (sideways ? view().sidewaysHtml(code, 'zoom', code, true) : view().cardHtml(code, { back: artBack }))}</div><div class="actside">${side}</div></div>`,
    );
  }

  /* 더미 살펴보기. take = 카드마다 붙는 단추 [동작, 글] (없으면 보기만). */
  /* takes = 카드마다 다는 단추들: [[동작, 글, (id 앞에 붙일 말)], …] */
  /* marks = 골라 둔 카드의 자리들(멀리건 — 고른 카드는 테두리 · 단추 글이 markedLabel 로). */
  function pileHtml({ title, codes, takes = [], note = '', foot = '', big = false, marks = [], markedLabel = '', head = '' }) {
    const cards = codes.map((code, index) => {
      const marked = marks.includes(index);
      const pick = takes
        .map(
          ([action, label, prefix]) =>
            `<button class="${marked ? '' : 'ghost '}mini" data-do="${action}" data-id="${prefix ? escape(prefix) + ':' : ''}${index}">${marked && markedLabel ? markedLabel : label}</button>`,
        )
        .join('');
      return `<div class="pilecard${marked ? ' marked' : ''}">${view().cardHtml(code)}${pick}</div>`;
    });
    return frame(
      title,
      head +
        (note ? `<p class="hint">${escape(note)}</p>` : '') +
        `<div class="pilegrid${big ? ' big' : ''}">${cards.join('') || '<p class="hint">비어 있어요.</p>'}</div>` +
        (foot ? `<div class="bar"><span class="sp"></span>${foot}</div>` : ''),
    );
  }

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

  /* 「판정」 창(12-15 15:17 망령 「아이콘이랑 이미지 띄워서」): 능력 판정 넷 · 지금 장소 조사 · 그 장소의 적(view.testMenuHtml). */
  function testMenuDialogHtml({ table, seatId }) {
    const seat = table.seats[seatId];
    return frame(seat.name + '의 판정', view().testMenuHtml(table, seat));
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
  function soakDialogHtml({ table, seatId }) {
    const seat = table.seats[seatId];
    return frame(
      '피해 나누기',
      '<p class="hint">조력자 · 방호구처럼 체력 · 정신력이 있는 자산이 피해 · 공포를 대신 받아요. 1씩 옮기고, 잘못 옮겼으면 − 로 되돌려요.</p>' +
        view().soakHtml(table, seat),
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
          : `<div class="payrow off">${view().faceHtml(seat)}<b class="payname">${escape(seat.name)}</b><span class="hint">${place ? `「${escape(cardOf(place.code).name)}」에 있어야` : '주요목적에 적힌 장소에 있어야'} 단서를 낼 수 있어요</span></div>`,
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
          `<button class="pick${choice.id === setupPick.ref ? ' on' : ''}" data-do="setupRef" data-id="${escape(choice.id)}">${escape(choice.label || choice.name)}</button>`,
      );
      return `<div class="scengroup"><small>${escape(group)}</small><div class="chips">${picks.join('')}</div></div>`;
    });
    return groups.join('') || '<p class="hint">찾는 시나리오가 없어요.</p>';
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

  function recordedCount(run, logged, ask) {
    const line = MKH.auto.records(setupPick.ref, 'recordCount').find((record) => record.key === ask.key);
    if (!line || !run) {
      return '';
    }
    const count =
      line.from === '칸'
        ? MKH.logbook.countOf(run, MKH.campaign.campaignHere(run, setupPick.ref), line.what)
        : MKH.logbook.countInLines(logged, line.what);
    return count === null ? '' : answerForCount(ask.answers, count) || '';
  }

  function finishedAnswer(run, ask) {
    const line = MKH.auto.records(setupPick.ref, 'recordDone').find((record) => record.key === ask.key);
    return line && run && ((run.log || {})[line.ref] || {}).done ? line.answer : '';
  }

  function recordedAnswer(ask) {
    const run = setupPlan().keeps;
    const logged = MKH.campaign.loggedLines(run, setupPick.ref);
    const has = (text) => logged.some((line) => bareWords(line) === bareWords(text));
    const tied = MKH.auto.records(setupPick.ref).find((record) => record.key === ask.key && ask.answers.includes(record.answer) && has(record.text));
    const found = LOG_ASK.exec(ask.text);
    const written = tied ? tied.answer : found && ask.answers.includes(YES) && has(found[1]) ? YES : '';
    return written || recordedCount(run, logged, ask) || finishedAnswer(run, ask);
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

  /* 구문 DB 의 「질문 …」 줄: 기록지를 봐야 하는 갈림을 펴기 전에 묻는다. 안 고르면 첫 답. */
  function questionsHtml() {
    const answers = setupAnswers();
    const answerHtml = (ask, answer, index) => {
      const on = (answers[ask.key] || ask.answers[0]) === answer;
      return `<button class="pick${on ? ' on' : ''}" data-do="setupAnswer" data-id="${escape(ask.key)}" data-by="${index}">${escape(answer)}</button>`;
    };
    return MKH.roomscene
      .questions(setupPick.ref, setupPick.edition)
      .map(
        (ask) =>
          `<small>${escape(ask.text)}${!setupPick.answers[ask.key] && recordedAnswer(ask) ? ' <b class="recorded">진행 기록에 적혀 있어요</b>' : ''}</small><div class="chips">${ask.answers.map((answer, index) => answerHtml(ask, answer, index)).join('')}</div>`,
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
    return `<small>캠페인 진행 (기록 · 혼돈 주머니)</small>${chips}${ask}${words[how] && setupPick.ref ? `<p class="hint">${escape(words[how])}</p>` : ''}`;
  }

  function setupHtml() {
    const body =
      `<input id="setupQuery" placeholder="시나리오 이름으로 찾기" value="${escape(setupPick.query)}" aria-label="시나리오 찾기">` +
      `<div class="scenlist">${scenarioListHtml()}</div>` +
      (MKH.roomscene.hasReturn(setupPick.ref) ? '<small>판</small>' + MKH.ui.chips('setup-edition', EDITIONS, setupPick.edition) : '') +
      questionsHtml() +
      '<small>난이도</small>' +
      MKH.ui.chips('setup-difficulty', rules().DIFFICULTIES, setupPick.difficulty) +
      setupRunHtml() +
      setupBagHtml() +
      `<small>앉힐 조사자</small><div class="chips">${sheetPicksHtml()}</div>` +
      `<div class="bar"><span class="sp"></span><button data-do="setupGo"${setupPick.ref ? '' : ' disabled'}>탁자 펴기</button></div>`;
    return frame('시나리오 펴기', body);
  }

  /* ── 시나리오 끝내기: 세션 노트의 캠페인 진행(시나리오별 기록)에 결과를 적는다 ── */
  const NO_RUN_HINT =
    '세션 노트의 「시나리오 · 진행」 탭에서 캠페인 진행을 먼저 만들어 주세요. 만든 뒤 「탁자 → 조사자 불러오기 · 다시 받기」를 한 번 누르면 여기에 보여요.';

  /* 12-09 23:00 망령 「끝나면 경험치 정산하고 다음 시나리오 매끄럽게 넘어갈 수 있는지」: 자리마다 얻은 경험치 · 받은 외상을 적어 진행 기록에 남긴다(settle).
     시트에 넣는 것은 세션 노트의 조사자 시트에서(「정산 넣기」) — 탁자는 시트를 고치지 않는다(12-09 「만들고 고치는 곳은 세션 노트」). */
  /* 12-17 02:03 결말에서 얻는 카드: 누가 받을지(정산 칸의 그 조사자 → 세션 노트 시트 「정산 넣기」가 덱에). 카드를 못 찾았으면 알림. */
  function storyCardPickHtml(line) {
    const table = MKH.host.table();
    const code = MKH.data.storyCardInText(line.text);
    if (!code) {
      return ' <span class="hint">(카드를 찾지 못했어요 — 시트에서 이름으로 찾아 넣어 주세요)</span>';
    }
    const buttons = Object.keys(finishPick.seats || {})
      .filter((id) => table && table.seats[id])
      .map((id) => {
        const on = (finishPick.seats[id].cards || []).includes(code);
        return `<button class="pick${on ? ' on' : ''}" data-do="finishCard" data-id="${escape(code + '|' + id)}">→ ${escape(table.seats[id].name)}</button>`;
      });
    return `<div class="chips"><small>받는 조사자(정산 넣기 때 덱에)</small>${buttons.join('')}</div>`;
  }

  /* 12-17 02:00 추방한 카드: 덱에 다시 넣으려면 경험치로 다시 사야 한다(시트에서). */
  function exiledHtml(seat) {
    const names = (seat.exiled || []).map((code) => cardOf(code).name);
    return names.length ? `<span class="hint">추방 — 다시 살 카드: ${escape(names.join(', '))}</span>` : '';
  }

  /* 12-22 21:29 결말 · 카드가 「사망」 · 「광기」라고 할 때 적을 칸이 없었다. 진행 기록의 정산 줄(row.fate)에 남고 세션 노트의 결과 기록지 · 정산 글에 보인다. */
  const FATE_WORDS = { '': '살아 있음', killed: '사망', insane: '광기' };

  function settleRowHtml(table, id) {
    const row = finishPick.seats[id];
    return (
      `<div class="settlerow"><b>${escape(table.seats[id].name)}</b>` +
      view().counter('finishSeatXp', row.xp, '경험치', 0, id) +
      view().counter('finishSeatBody', row.physical, '육체 외상', 0, id) +
      view().counter('finishSeatMind', row.mental, '정신 외상', 0, id) +
      `<button class="ghost mini${row.fate ? ' fated' : ''}" data-do="finishSeatFate" data-id="${escape(id)}" title="누를 때마다 바뀌어요">${FATE_WORDS[row.fate || '']}</button>` +
      exiledHtml(table.seats[id]) +
      ((row.cards || []).length ? `<span class="hint">얻은 카드: ${escape(row.cards.map((code) => cardOf(code).name).join(', '))}</span>` : '') +
      '</div>'
    );
  }

  /* 12-14 망령 「시나리오 결과 기록지로 … 고른 결과라던가」 · 「UI 개선 할 수 있을법한 부분은 하구」: 결말은 보통 이 가운데 하나라 눌러서 고른다(글로 고쳐도 된다). */
  const RESOLUTIONS = ['결말 없음', '결말 1', '결말 2', '결말 3', '결말 4'];
  /* 12-14 망령 「계속 계속 해」(결말 뒤의 일): 고른 결말에서 할 일을 보여 준다(자료 data/resolutions.json). 줄의 종류 → 글.
     수가 정해진 보너스 경험치 · 외상은 위 정산 칸에 이미 넣었다고 알린다(고칠 수 있다). */
  const WHO_WORDS = { all: '모두', lead: '대표 조사자' };
  const SETTLED = ' <em>— 정산 칸에 넣었어요</em>';
  const LINE_WORDS = {
    xp: (line) => `<b>보너스 경험치 +${line.by}</b> (${WHO_WORDS[line.who]})${SETTLED}`,
    trauma: (line) =>
      `<b>${[line.physical ? '육체 외상 +' + line.physical : '', line.mental ? '정신 외상 +' + line.mental : ''].filter(Boolean).join(' · ')}</b> (${WHO_WORDS[line.who]})${SETTLED}`,
    log: (line) => `<b>기록지</b> ${escape(line.text)}`,
    card: (line) => MKH.text.markup(line.text) + storyCardPickHtml(line),
    drop: (line) =>
      MKH.text.markup(line.text) + (MKH.data.card(line.code) ? ' <em>— 덱에 있으면 「정산 넣기」가 빼요</em>' : ' <em>— 시트에서 빼 주세요</em>'),
    bag: (line) =>
      MKH.text.markup(line.text) + (Object.keys(line.bag || rules().bagChangesInText(line.text)).length ? ' <em>— 진행에 적어요</em>' : ''),
    text: (line) => MKH.text.markup(line.text),
  };
  const MORE_HINT = '이 결말에는 조건 · 선택에 따라 갈리는 일이 더 있어요 — 안내서의 결말을 마저 봐 주세요.';

  /* 12-14 망령 「계 속 계 속 해」(갈리는 결말): 물음 줄(ask)은 물음과 답 단추를 그리고, 고른 답의 줄을 그 아래에 편다. 답은 finishPick.answers[물음 id] = 선택지 차례. */
  /* state = 답과 누르는 동작 — 끝내기 창은 finishPick.answers · finishAnswer, 판 위 막간 칸은 table.interlude.answers · interludeAnswer(12-17 04:45). */
  function finishState() {
    return { answers: finishPick.answers || {}, action: 'finishAnswer' };
  }

  function askHtml(line, state = finishState()) {
    const chosen = state.answers[line.id];
    const buttons = line.options
      .map(
        (option, at) =>
          `<button class="pick${chosen === at ? ' on' : ''}" data-do="${state.action}" data-id="${escape(line.id)}" data-option="${at}">${MKH.text.markup(option.label)}</button>`,
      )
      .join('');
    const picked = line.options[chosen];
    const inner = picked ? linesHtml(picked.lines, state) + (picked.more ? `<p class="hint">${MORE_HINT}</p>` : '') : '';
    return `<li class="res-ask"><span>${MKH.text.markup(line.text)}</span><span class="chips">${buttons}</span>${inner}</li>`;
  }

  function linesHtml(lines, state = finishState()) {
    const items = lines
      .filter((line) => !line.said)
      .map((line) => (line.kind === 'ask' ? askHtml(line, state) : `<li class="res-${line.kind}">${LINE_WORDS[line.kind](line)}</li>`))
      .join('');
    return items ? `<ul>${items}</ul>` : '';
  }

  /* 고른 결말에서 지금 답한 데까지의 줄들(물음은 빼고, 고른 답의 줄을 펴서) — 정산 칸 · 진행 기록이 이것을 쓴다(table.js pickResolution). */
  function answeredLines(lines, answers = finishPick.answers || {}) {
    return lines.flatMap((line) => {
      const picked = line.kind === 'ask' ? line.options[answers[line.id]] : null;
      return line.kind === 'ask' ? (picked ? answeredLines(picked.lines, answers) : []) : [line];
    });
  }

  function resolutionLinesHtml() {
    const found = (finishPick.options || []).find((option) => option.name === finishPick.resolution);
    if (!found) {
      return '';
    }
    /* 12-15 망령 「결말 글도 끝내기 창에서 읽을 수 있게 — 응」: 고른 결말의 글(table.js 가 받아 finishPick.story 에 둔다)을 접어 둔 칸으로. */
    const story = (finishPick.story || []).length
      ? `<details class="resstory"><summary>결말 글 읽기</summary><div class="guide">${finishPick.story.map(guideLine).join('')}</div></details>`
      : '';
    return (
      `<div class="resolution">${story}<small>${escape(found.name)}에서 할 일</small>${linesHtml(found.lines)}` +
      (found.more ? `<p class="hint">${MORE_HINT}</p>` : '') +
      '</div>'
    );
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

  function finishDoneHtml(table) {
    const run = MKH.store.get('campaigns', finishPick.run) || { name: '' };
    const next = MKH.roomscene.nextOf(table.scen);
    const nextButton = next
      ? `<button data-do="finishNext" data-id="${escape(next.id)}">다음 시나리오 「${escape(next.name)}」 펴기</button>`
      : '<span class="hint">이 묶음의 마지막 시나리오예요.</span>';
    return frame(
      '시나리오 끝내기',
      `<p>${MKH.text.josa('「' + escape(table.name) + '」을(를)')} 진행 「${escape(run.name)}」에 적었어요.</p>` +
        '<p class="hint">세션 노트의 조사자 시트마다 「정산 넣기」가 떠요 — 누르면 경험치 · 외상이 시트에 들어가요. 그다음 덱을 고치고 여기서 다음 시나리오를 펴면, 펼 때 시트를 다시 받아 고친 덱 · 외상으로 앉아요.</p>' +
        `<div class="bar"><button class="ghost" data-do="setupOpen">다른 시나리오 고르기</button><span class="sp"></span>${interludeButton()}${nextButton}</div>`,
    );
  }

  /* 이 시나리오 바로 뒤의 막간이 있으면(table.js 가 받아 finishPick.nextInterlude 에) 「막간 진행」 단추. */
  function interludeButton() {
    const next = finishPick.nextInterlude;
    return next ? `<button data-do="interludeOpen" data-id="${escape(next.id)}">막간 「${escape(next.name)}」 진행</button>` : '';
  }

  function finishHtml({ table }) {
    const runs = MKH.store.list('campaigns');
    if (!runs.length) {
      return frame(finishPick.interlude ? '막간' : '시나리오 끝내기', `<p class="hint">${NO_RUN_HINT}</p>`);
    }
    if (finishPick.done) {
      return finishPick.interlude ? interludeDoneHtml() : finishDoneHtml(table);
    }
    if (finishPick.interlude) {
      return interludeHtml(table, runs);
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
      '<small>정산 — 조사자마다 (쓰러지면 외상 1 이 들어가 있어요)</small>' +
      Object.keys(finishPick.seats)
        .filter((id) => table.seats[id])
        .map((id) => settleRowHtml(table, id))
        .join('') +
      resolutionChips() +
      resolutionLinesHtml() +
      finishBagHtml() +
      `<input id="finishResolution" placeholder="결말 — 위에서 고르거나 적어요 (예: 결말 1 — 라이타를 살림)" value="${escape(finishPick.resolution)}" aria-label="결말">` +
      `<textarea id="finishNotes" rows="5" placeholder="진행 기록: 기록지에 적을 것, 죽거나 미친 조사자, 얻은 이야기 자산 …" aria-label="진행 기록">${escape(finishPick.notes)}</textarea>` +
      /* 12-15 16:26 망령 「시나리오 끝내기에 아예 그냥 기록 날리고 비우는 기능도 추가」: 진행에 적지 않고 탁자만 비우는 단추(한 번 더 묻는다 — finishDiscard). */
      '<div class="bar"><button class="ghost" data-do="finishDiscard" title="진행에 아무것도 적지 않고 탁자를 비워요">기록 없이 탁자 비우기</button>' +
      '<span class="sp"></span><button data-do="finishGo">진행에 적기</button></div>';
    return frame('시나리오 끝내기', body);
  }

  /* 12-17 04:33 망령 「막간 진행 시켜」: 막간 창 — 끝내기 창과 같은 칸(적을 진행 · 조사자마다 정산 · 할 일 줄의 물음과 답 · 진행 기록)에 막간 글을 펴 둔다.
     막간의 결과는 진행 기록의 「막간:<id>」에 적힌다(보너스 경험치 · 외상은 정산 넣기로, 주머니 변화는 다음 시나리오를 펼 때). */
  function interludeHtml(table, runs) {
    finishPick.run = runs.some((run) => run.id === finishPick.run) ? finishPick.run : runs[0].id;
    const runChips = MKH.ui.chips(
      'finish-run',
      runs.map((run) => [run.id, run.name]),
      finishPick.run,
    );
    const story = (finishPick.story || []).length
      ? `<details class="resstory" open><summary>막간 글 읽기</summary><div class="guide">${finishPick.story.map(guideLine).join('')}</div></details>`
      : '';
    const found = (finishPick.options || [])[0] || { lines: [] };
    /* 글만 있는 줄은 위의 막간 글에 이미 있다 — 할 일 칸에는 물음 · 경험치 · 외상 · 기록지 · 주머니 · 카드만. */
    const doing = found.lines.filter((line) => line.kind !== 'text');
    const body =
      `<p class="hint">막간을 읽고 고를 것을 고른 뒤 「진행에 적기」를 눌러요. 고른 답에 따른 기록지 · 경험치 · 외상 · 혼돈 주머니가 진행에 들어가요.</p>` +
      `<small>적을 진행</small>${runChips}` +
      story +
      `<div class="resolution"><small>막간에서 할 일</small>${linesHtml(doing) || '<p class="hint">탁자가 읽은 할 일이 없어요 — 위의 글대로 해 주세요.</p>'}` +
      (found.more ? '<p class="hint">조건 · 선택에 따라 갈리는 일이 더 있어요 — 위의 막간 글을 마저 봐 주세요.</p>' : '') +
      '</div>' +
      finishBagHtml() +
      '<small>정산 — 조사자마다</small>' +
      Object.keys(finishPick.seats)
        .filter((id) => table.seats[id])
        .map((id) => settleRowHtml(table, id))
        .join('') +
      `<textarea id="finishNotes" rows="4" placeholder="진행 기록: 고른 것, 기록지에 적을 것 …" aria-label="진행 기록">${escape(finishPick.notes)}</textarea>` +
      '<div class="bar"><span class="sp"></span><button data-do="finishGo">진행에 적기</button></div>';
    return frame('막간 — ' + finishPick.interlude.name, body);
  }

  /* 12-17 04:45 망령 「막간 진행은 다 같이 볼 수 있어야 해. 탁자 보드에 ui를 띄워 둬」: 판 위 막간 칸 — 탁자(table.interlude)에 둬서 모두의 화면에 같이 뜨고,
     누구나 답을 누르고(interludeAnswer — 탁자에 적힌다) 「진행에 적기」를 누른다. 글은 이 화면에서만 접는다(ui). item = 안내 파일의 「막간#<id>」. */
  function interludeBoardHtml(table, item, folded) {
    const state = { answers: table.interlude.answers || {}, action: 'interludeAnswer' };
    const runs = MKH.store.list('campaigns');
    const run = runs.find((each) => each.id === table.interlude.run) || runs[0];
    if (table.interlude.done) {
      const next = (item.before || [])[0];
      const nextButton =
        next && MKH.data.card(next)
          ? `<button data-do="finishNext" data-id="${escape(next)}">다음 시나리오 「${escape(MKH.data.card(next).name)}」 펴기</button>`
          : '';
      return (
        `<section class="interboard"><header><b>막간 — ${escape(item.name)}</b><span class="sp"></span><button class="ghost mini" data-do="interludeClose">닫기</button></header>` +
        `<p>진행 「${escape((run || { name: '' }).name)}」에 적었어요. 경험치 · 외상은 세션 노트 조사자 시트의 「정산 넣기」로, 혼돈 주머니 변화는 다음 시나리오를 펼 때 들어가요.</p>` +
        `<div class="bar"><span class="sp"></span>${nextButton}</div></section>`
      );
    }
    const story = folded ? '' : `<div class="guide">${(item.story || []).map(guideLine).join('')}</div>`;
    const doing = (item.lines || []).filter((line) => line.kind !== 'text');
    const runChips =
      runs.length > 1
        ? runs
            .map(
              (each) =>
                `<button class="pick${each === run ? ' on' : ''}" data-do="interludeRun" data-id="${escape(each.id)}">${escape(each.name)}</button>`,
            )
            .join('')
        : '';
    return (
      `<section class="interboard"><header><b>막간 — ${escape(item.name)}</b><span class="hint">모두에게 보여요 · 누구나 답을 누를 수 있어요</span><span class="sp"></span>` +
      `<button class="ghost mini" data-do="interludeFold">${folded ? '글 펴기' : '글 접기'}</button><button class="ghost mini" data-do="interludeClose">그만두기</button></header>` +
      story +
      `<div class="resolution"><small>막간에서 할 일</small>${linesHtml(doing, state) || '<p class="hint">탁자가 읽은 할 일이 없어요 — 글대로 해 주세요.</p>'}` +
      (item.more ? '<p class="hint">조건 · 선택에 따라 갈리는 일이 더 있어요 — 글을 마저 봐 주세요.</p>' : '') +
      '</div>' +
      `<p class="hint">적힐 것: ${escape(interludeSummary(table, item, state.answers)) || '아직 없어요'}</p>` +
      `<div class="bar">${runs.length ? '<small>적을 진행</small>' + (runChips || escape((run || {}).name || '')) : `<span class="hint">${NO_RUN_HINT}</span>`}<span class="sp"></span>` +
      `${runs.length ? '<button data-do="interludeWrite">진행에 적기</button>' : ''}</div></section>`
    );
  }

  /* 지금 답까지 적힐 것 한 줄: 경험치 · 외상 · 기록지 · 혼돈 주머니. */
  function interludeSummary(table, item, answers) {
    const lines = answeredLines(item.lines || [], answers);
    const words = [];
    lines.filter((line) => line.kind === 'xp').forEach((line) => words.push(WHO_WORDS[line.who] + ' 경험치 +' + line.by));
    lines.filter((line) => line.kind === 'trauma').forEach((line) => words.push(WHO_WORDS[line.who] + ' 외상'));
    lines.filter((line) => line.kind === 'log').forEach((line) => words.push('기록지 「' + line.text + '」'));
    lines
      .filter((line) => line.kind === 'bag')
      .forEach((line) =>
        Object.entries(line.bag || rules().bagChangesInText(line.text)).forEach(([token, by]) =>
          words.push((MKH.text.ICONS[token] || token) + ' ' + (by > 0 ? '+' : '') + by),
        ),
      );
    return words.join(' · ');
  }

  function interludeDoneHtml() {
    const run = MKH.store.get('campaigns', finishPick.run) || { name: '' };
    const next = (finishPick.interlude.before || [])[0];
    const nextCard = next ? MKH.data.card(next) : null;
    const nextButton = nextCard
      ? `<button data-do="finishNext" data-id="${escape(next)}">다음 시나리오 「${escape(nextCard.name)}」 펴기</button>`
      : '<span class="hint">다음 시나리오는 펴기 창에서 골라 주세요.</span>';
    return frame(
      '막간 — ' + finishPick.interlude.name,
      `<p>${MKH.text.josa('「' + escape(finishPick.interlude.name) + '」을(를)')} 진행 「${escape(run.name)}」에 적었어요.</p>` +
        '<p class="hint">경험치 · 외상은 세션 노트 조사자 시트의 「정산 넣기」로, 혼돈 주머니 변화는 다음 시나리오를 펼 때 들어가요.</p>' +
        `<div class="bar"><button class="ghost" data-do="setupOpen">다른 시나리오 고르기</button><span class="sp"></span>${nextButton}</div>`,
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
    const book = MKH.logbook.html(MKH.store.get('campaigns', bookPick.run), { scen: live ? live.scen : '', live, chip: view().tokenChip });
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

  /* 12-15 망령 「캠페인 가이드는 어디서 보지?」: 캠페인 안내 창 — 안내서의 준비 차례를 읽는 차례대로(자료 data/guide — tools/build_guide.py).
     줄의 종류 → 꾸밈(css g-…), 들여쓰기는 갈림의 깊이. */
  /* 12-15 망령 「캠페인 안내서 ui 좀 더 다듬고」: 조우 세트는 딱지로, 갈림은 「답 딱지 | 그 아래 할 일」 줄로(답마다 들여 쓴 칸이 아니라 표처럼),
     번역이 없는 줄은 흐리게 「원문」 딱지를 단다. */
  const HANGUL_TEXT = /[가-힣]/;

  function guideLine(node) {
    if (node.k === 'sets') {
      const chips = node.s
        .split(', ')
        .map((name) => `<span class="gset">${escape(name)}</span>`)
        .join('');
      return `<div class="gline g-sets"><small>모을 조우 세트</small>${chips}</div>`;
    }
    const english = !HANGUL_TEXT.test(node.s) ? ' g-en' : '';
    const tag = english ? '<span class="gtag">원문</span>' : '';
    return `<div class="gline g-${escape(node.k)}${english}">${tag}${MKH.text.markup(node.s)}</div>`;
  }

  /* 줄들을 깊이대로 묶어 그린다: 답(opt) 아래로 그보다 깊은 줄이 이어지는 동안은 그 답의 칸 안에. */
  function guideBlock(nodes) {
    const parts = [];
    let index = 0;
    while (index < nodes.length) {
      const node = nodes[index];
      let end = index + 1;
      while (node.k === 'opt' && end < nodes.length && nodes[end].d > node.d) {
        end += 1;
      }
      parts.push(
        node.k === 'opt'
          ? `<div class="gcase"><span class="gopt">${escape(node.s)}</span><div class="gbody">${guideBlock(nodes.slice(index + 1, end))}</div></div>`
          : guideLine(node),
      );
      index = end;
    }
    return parts.join('');
  }

  function guideHtml({ title, nodes }) {
    return frame(title + ' — 캠페인 안내', `<div class="guide">${guideBlock(nodes)}</div>`);
  }

  const KINDS = {
    guide: guideHtml,
    onepage: onePageHtml,
    logbook: logbookHtml,
    zoom: zoomHtml,
    sheet: sheetHtml,
    pile: pileHtml,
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
    current = { kind, args };
    box().classList.toggle('wide', kind === 'logbook' || Boolean(args.sideways));
    box().classList.toggle('paper', kind === 'onepage');
    draw();
    if (!box().open) {
      box().showModal();
    }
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
    if (current && table && ['bag', 'menu', 'finish', 'log'].includes(current.kind)) {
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
    answeredLines,
    interludeBoardHtml,
    setupAnswers,
  };
})();
