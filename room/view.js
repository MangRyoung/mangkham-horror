/* 탁자를 그린다(글만 만든다 — 눌림은 room/table.js, 창은 room/dialogs.js). 눌리는 것에는 data-do="동작" 과 data-id 를 단다.
   12-09 망령 「보드 꼬라지가 왜 저래? 아캄호러 몰라?」: 목록 · 입력 칸이 아니라 실제 탁자처럼 —
   맨 위에 주요사건 · 주요목적, 그 아래 단계 · 조우 덱 · 혼돈 주머니, 가운데 펠트에 장소 카드(공개 전 / 뒤 면)와 길 · 토큰 · 조사자 말 · 적, 아래에 조사자 현황판과 매트.
   12-09 망령 「턴 잡은 플레이어가 누군지, 턴 종료 했는지 … 초상화나 행동 카드 강조, 혹은 흑백 처리」 · 「자기 핸드, 덱, 버린 덱도 볼 수 있어야」. */
MKH.tableview = (function () {
  const { escape, markup } = MKH.text;
  const { SLOTS, NO_SLOT, slotsOf, slotIcon } = MKH.ui;
  const rules = () => MKH.tablestate;
  const cardOf = (code) => MKH.data.card(code) || { name: code, code };
  const SKILL_LABELS = [
    ['willpower', '의지'],
    ['intellect', '지식'],
    ['combat', '힘'],
    ['agility', '민첩'],
  ];
  /* 단계마다 그 단계에서 흔히 누르는 도우미 단추: [동작, 글] */
  const PHASE_HELPERS = [[['encounterAll', '모두 조우 카드']], [], [['enemyAttacks', '적 공격']], []];

  /* 탁자에서 쓰는 작은 기호(피해 · 공포 · 자원 · 단서 · 행동 · 파멸). 12-09 망령 「피해 공포 자원 단서 행동은 아이콘」 — 글 딱지 대신 그림으로.
     직접 그린 단색 그림이라 글자색(currentColor)을 따른다. 이름 → SVG path */
  const GLYPHS = {
    damage: 'M12 21s-7-4.6-9.3-9C1 8.6 2.9 5 6.4 5c2 0 3.4 1 4.6 2.6l1 1.3 1-1.3C14.2 6 15.6 5 17.6 5c3.5 0 5.4 3.6 3.7 7-2.3 4.4-9.3 9-9.3 9z',
    horror: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zm10-4a4 4 0 100 8 4 4 0 000-8zm0 2.2a1.8 1.8 0 110 3.6 1.8 1.8 0 010-3.6z',
    resource: 'M12 2l9 5v10l-9 5-9-5V7l9-5zm0 2.3L5.5 7.9 12 11.5l6.5-3.6L12 4.3zM5 9.6v6.2l6 3.3v-6.2L5 9.6zm14 0l-6 3.3v6.2l6-3.3V9.6z',
    clue: 'M10 3a7 7 0 015.6 11.2l5.1 5.1-1.4 1.4-5.1-5.1A7 7 0 1110 3zm0 2a5 5 0 100 10 5 5 0 000-10z',
    action: 'M13 2L4 14h6l-1 8 9-12h-6l1-8z',
    doom: 'M12 2a8 8 0 00-5 14.2V19h2.5v2h5v-2H17v-2.8A8 8 0 0012 2zM9 9.5a1.8 1.8 0 110 3.6 1.8 1.8 0 010-3.6zm6 0a1.8 1.8 0 110 3.6 1.8 1.8 0 010-3.6z',
    claws: 'M7.5 2.5l2 .5-3.8 18-2-.5zM12.3 2.5l2 .4-3.3 18.4-2-.4zM17.2 2.6l2 .5-4.2 17.8-2-.5z',
    upkeep: 'M17.7 6.3A8 8 0 104 12h2a6 6 0 1110.3-4.2L13.5 10.5H21V3l-3.3 3.3z',
  };

  /* 12-15 16:25 망령 「단계들도 아이콘 붙여줘」: 맵 위 띠의 단계 딱지 기호 — 신화 = 파멸, 조사 = 단서(돋보기), 적 = 발톱, 정비 = 돌아가는 화살표. 단색(글자색을 따른다). */
  const PHASE_ICONS = ['doom', 'clue', 'claws', 'upkeep'];

  function phaseIcon(index) {
    return `<svg class="gi phicon" viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${GLYPHS[PHASE_ICONS[index]]}"/></svg>`;
  }

  /* 기호 하나. 구문 DB 의 assets 에 TTS 토큰 그림 주소가 있으면 그 그림을, 없으면(자료를 못 받았을 때) 직접 그린 단색 그림을 쓴다.
     12-09 망령 「피해 공포 자원 단서 행동은 tts 에 아이콘 있잖아」. */
  function glyph(name) {
    const url = MKH.auto.assets()[name];
    if (url) {
      return `<img class="gi gi-${name}" src="${escape(url)}" alt="">`;
    }
    return `<svg class="gi gi-${name}" viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${GLYPHS[name]}"/></svg>`;
  }

  /* 능력치 기호: TTS 가 쓰는 기호 글꼴(ArkhamIcons — room/embed.js 가 문서에 건다)의 글자. 12-09 망령 「능력치 아이콘은 어디 갔고」. */
  const SKILL_GLYPHS = { willpower: 'p', intellect: 'b', combat: 'c', agility: 'a', wild: '?' };

  function skillIcon(key) {
    return `<i class="aicon s-${key}" aria-hidden="true">${SKILL_GLYPHS[key]}</i>`;
  }

  function tokenLabel(token) {
    return MKH.text.ICONS[token] || token.replace('-', '−');
  }

  /* 혼돈 토큰 하나: TTS 의 토큰 그림(12-09 망령 「혼돈 토큰 쪽도 tts 에 잘 되어 있을 거」), 그림 주소가 없으면 글 딱지. */
  function tokenChip(token, fx = '') {
    const url = MKH.auto.assets().chaos[token];
    const mark = fx ? ` data-fx="${escape(fx)}"` : '';
    if (url) {
      return `<img class="chaos img" src="${escape(url)}" alt="${escape(tokenLabel(token))}" title="${escape(tokenLabel(token))}"${mark}>`;
    }
    return `<span class="chaos t-${escape(token.replace(/[^a-z_]/g, '') || 'num')}"${mark}>${escape(tokenLabel(token))}</span>`;
  }

  /* 12-09 14:28 망령 「돌려놓기를 전부 말고 선택해서 돌려놓을 수도」: 주머니 칸의 뽑은 토큰은 하나씩 눌러 주머니로 돌려놓는다. */
  function drawnBackChip(token, index) {
    return `<button class="drawnpick" data-do="tokenBack" data-id="${index}" title="눌러서 이 토큰만 주머니로 돌려놓기">${tokenChip(token)}</button>`;
  }

  /* 방금 뽑은 토큰(몇 번째로 뽑았는지가 움직임 열쇠 — 새로 뽑은 것만 돈다). */
  /* 판정 띠의 뽑은 토큰: 누르면 고른 표시가 되고 바로 옆에 「취소」 · 「이 토큰만 선택」 단추가 뜬다(창을 띄우지 않는다 —
     12-09 09:52 망령 「이 토큰만 남기기가 아니라 이 토큰만 선택하기고 … 굳이 창 새로 띄워야 돼? … 판정 내에서 고르는 버튼 나오게」). picked = 고른 토큰의 차례(없으면 −1). */
  function drawnChip(token, index, picked = -1) {
    const chip = tokenChip(token, 'token:' + index + ':' + token);
    return `<button class="drawnpick${index === picked ? ' on' : ''}" data-do="drawnToken" data-id="${index}" title="눌러서 고르기">${chip}</button>`;
  }

  function drawnChoiceHtml(picked) {
    return picked < 0
      ? ''
      : '<span class="drawnchoice"><button class="ghost mini" data-do="drawnDo" data-id="drop">이 토큰 취소</button>' +
          '<button class="ghost mini" data-do="drawnDo" data-id="only">이 토큰만 선택</button></span>';
  }

  /* 카드 한 장(그림). 눌리면 data-do 동작. tilt = 소진해서 눕힌 카드, lift = 판정에 올린 카드. */
  /* data-code 는 마우스를 올렸을 때 크게 보여 줄 카드(room/peek.js), fx 는 움직임 열쇠(room/fx.js — 「종류:무엇」). */
  function cardHtml(
    code,
    { action = 'zoom', id = code, tilt = false, lift = false, badge = '', back = false, facedown = false, fx = '', extra = '' } = {},
  ) {
    const classes = 'tcard' + (tilt ? ' tilt' : '') + (lift ? ' lift' : '') + (extra ? ' ' + extra : '');
    /* 12-22 뒷면으로 놓은 카드는 카드 뒷면으로 — 마우스를 올려도 앞면이 안 뜬다(data-code 를 안 단다). */
    const marks = (facedown ? '' : `data-code="${escape(code)}"`) + (fx ? ` data-fx="${escape(fx)}"` : '');
    const face = facedown
      ? `<div class="pcard cardback">${badge}<span class="pcname">뒷면</span></div>`
      : MKH.locmap.sprite(code, { back, extra: badge });
    return `<button class="${classes}" data-do="${action}" data-id="${escape(id)}" ${marks}>${face}</button>`;
  }

  function backHtml(label, count, action, id = '') {
    return `<button class="tcard pile" data-do="${action}" data-id="${escape(id)}"><div class="pcard cardback"><b>${count}</b><span class="pcname">${escape(label)}</span></div></button>`;
  }

  /* 가로 카드(주요사건 · 주요목적)는 시트에 누워 있어 돌려 세운다. */
  function sidewaysHtml(code, action, id = code, big = false) {
    return `<button class="tcard sideways" data-do="${action}" data-id="${escape(id)}" data-code="${escape(code)}" data-wide="1">${MKH.locmap.sprite(code, { big })}</button>`;
  }

  /* 값을 바로 적어 넣는 칸. 12-09 망령 「단서랑 자원은 하나하나 클릭하지 말고 값을 입력해서 변경할 수도 있게」:
     적고 나면(Enter · 칸을 벗어남) 적은 값과 전 값의 차이를 그 − + 동작에 넘긴다(room/table.js onChange) — 동작을 따로 만들지 않는다. */
  function numberInput(action, value, id = '') {
    const target = id ? ` data-id="${escape(id)}"` : '';
    return `<input class="numin" type="number" inputmode="numeric" value="${value}" data-set="${action}" data-was="${value}"${target} aria-label="값 적기">`;
  }

  /* 수치 단추: 글 − 값 + . id 를 주면 눌린 대상을 그대로 알린다(창 없이 누르는 카드 위 단추). icon 을 주면 글 앞에 그 기호(토큰 그림)를 붙인다. */
  function counter(action, value, label, limit, id = '', icon = '') {
    const target = id ? ` data-id="${escape(id)}"` : '';
    return (
      `<span class="count">${icon ? glyph(icon) : ''}<small>${escape(label)}</small><button class="ghost mini" data-do="${action}"${target} data-by="-1">−</button>` +
      `<b>${numberInput(action, value, id)}${limit ? '<i>/' + limit + '</i>' : ''}</b><button class="ghost mini" data-do="${action}"${target} data-by="1">+</button></span>`
    );
  }

  /* ── 위: 주요사건 · 주요목적을 맨 윗줄에 꽉 채우고, 그 아래에 라운드 · 단계와 조우 덱 · 혼돈 주머니 ──
     12-09 망령 「사건 목적은 맨 위에 꽉 채우고 그 아래 라운드 단계랑 조우덱」 · 「뽑기는 본인들 ui 에 있는 게 나을 것 같은데, 단 주머니 조작이 필요하긴 할 거임」:
     토큰 뽑기 단추는 조사자 매트로 갔고, 여기에는 주머니에 든 것과 「주머니 고치기」가 남는다. */
  function doomPips(table, deckName = 'agenda') {
    const limit = rules().doomLimit(table, '', deckName);
    const doom = rules().totalDoom(table, deckName);
    return limit ? `<span class="doompips">${doomTokens(doom, limit)}</span>` : '';
  }

  /* 12-14 뒷면 고르기: 넘긴 카드의 뒷면에서 아직 안 고른 것이 있으면 그 덱 칸에 단추(누구든 다시 열 수 있게). */
  function flipAskHtml(table, deckName) {
    const waiting = table.flipChoice && table[deckName].codes.includes(table.flipChoice);
    const branch = table.flipBranch && table[deckName].codes.includes(table.flipBranch.code);
    return (
      forkButtonHtml(table, deckName) +
      (waiting
        ? `<button class="flipask" data-do="flipOpen" title="「${escape(cardOf(table.flipChoice).name)}」 뒷면의 선택지">뒷면 고르기</button>`
        : '') +
      (branch
        ? `<button class="flipask" data-do="flipBranchOpen" title="「${escape(cardOf(table.flipBranch.code).name)}」 뒷면 — 기록지를 보고 답해요">뒷면 물음</button>`
        : '')
    );
  }

  /* 12-22 22:12 망령 「2a 사본 중 하나로 진행되는 데」: 다음 장이 갈리면(deck.fork) 고를 때까지 칸 · 판 위 띠에 단추. */
  function forkButtonHtml(table, deckName) {
    return table[deckName].fork ? `<button class="flipask" data-do="forkOpen" data-id="${escape(deckName)}">다음 장 고르기</button>` : '';
  }

  function forkAskHtml(table) {
    const waiting = ['act', 'agenda', ...(table.tracks || []).map((track) => track.deck)].filter((name, at, all) => all.indexOf(name) === at);
    return waiting
      .filter((name) => table[name] && table[name].fork)
      .map(
        (name) =>
          `<p class="startask"><b>${rules().threadWord(name)}의 다음 장이 갈려요.</b> <button data-do="forkOpen" data-id="${escape(name)}">뒷면 글을 보고 고르기</button></p>`,
      )
      .join('');
  }

  /* 주요사건 · 주요목적 한 칸: 눕힌 카드 그림(누르면 크게) + 이름 · 단계 · 수치. */
  function threadHtml(table, deckName, label) {
    const deck = table[deckName];
    const code = deck.codes[deck.at - (deck.fork ? 1 : 0)];
    if (!code) {
      return `<div class="tpanel ${deckName} none"><small>${label}</small><span class="hint">이 시나리오에는 없어요.</span></div>`;
    }
    const card = cardOf(code);
    const need = rules().actNeed(table);
    const held = rules()
      .seatList(table)
      .reduce((sum, seat) => sum + seat.clues, 0);
    const agenda = rules().isAgendaDeck(deckName);
    const meter = agenda
      ? agendaMeterHtml(table, deckName)
      : counter('actClues', deck.clues || 0, '낸 단서', need, '', 'clue') +
        `<button class="mini" data-do="payOpen" title="조사자들이 가진 단서를 주요목적에 내요">단서 지불</button><span class="hint">가진 단서 ${held}</span>`;
    /* 12-17 01:34 망령 「주요 목적이나 위협 영역에 자원을 올려둘 수 있게 해둘까? 특정 카운터 카운팅 용」: 지금 장에 얹는 자원(장을 넘기면 0 — deck.res). */
    const res = counter('threadRes', deck.res || 0, !agenda && rules().markRule(table) ? rules().markWord(table) : '자원', 0, deckName, 'resource');
    const last = deck.at >= deck.codes.length - 1;
    /* 마지막 장은 「다음 장」 대신 「마지막 장 뒤집기」, 뒤집은 뒤엔 칸에 뒷면 그림과 「시나리오 끝내기」(12-17 00:19). */
    const nextButton = deck.fork
      ? ''
      : !last
        ? `<button class="ghost mini" data-do="advance" data-id="${deckName}">다음 장</button>`
        : deck.done
          ? `<button class="mini" data-do="finishOpen">시나리오 끝내기</button>`
          : `<button class="ghost mini" data-do="advance" data-id="${deckName}" title="마지막 장 뒤집기">뒤집기</button>`;
    const face = deck.done
      ? `<button class="tcard sideways" data-do="zoomBack" data-id="${escape(code)}" data-wide="1">${MKH.locmap.sprite(code, { back: true })}</button>`
      : sidewaysHtml(code, 'threadOpen', deckName);
    return (
      `<div class="tpanel ${agenda ? 'agenda' : deckName}${agenda && rules().doomFull(table, deckName) ? ' doomfull' : ''}" data-drop="thread" data-id="${escape(deckName)}">${face}<div class="tinfo"><small>${label} ${deck.at + (deck.fork ? 0 : 1)} / ${rules().threadLength(deck)}${deck.done ? ' · 뒤집음' : ''}</small>` +
      `<b class="tname">${escape(card.name)}</b><div class="tmeter"${agenda ? ` data-fx="doom:${rules().totalDoom(table, deckName)}"` : ''}>${meter}${res}</div>` +
      /* 09:51 망령 「다음 장으로 옆에 뒷면 공개도 있어야 하고 … 잘못 넘기면 이전 장으로 돌아갈 방법이 없고」 */
      `<div class="bar"><button class="ghost mini" data-do="threadOpen" data-id="${deckName}">크게 보기</button>` +
      `<button class="ghost mini" data-do="zoomBack" data-id="${escape(code)}" title="스포일러 주의">뒷면 공개</button>` +
      `<button class="ghost mini" data-do="retreat" data-id="${deckName}"${deck.at || deck.done ? '' : ' disabled'}>이전 장</button>` +
      nextButton +
      '</div>' +
      threadAttachedHtml(deck) +
      (deckName === 'act' ? otherActsHtml(table) : '') +
      (deckName === 'agenda' ? agendaSideHtml(table) : '') +
      flipAskHtml(table, deckName) +
      `</div></div>`
    );
  }

  /* 12-22 주요목적 덱이 여럿이면(실타래 같은 운명) 이 칸에 올릴 덱을 고르는 단추 — 목표는 안 보이는 덱도 탁자가 같이 본다. */
  function otherActsHtml(table) {
    const others = (table.acts || []).map((one) => {
      const card = cardOf(one.deck.codes[one.deck.at]);
      return `<button class="ghost mini" data-do="actSwap" data-id="${escape(one.name)}" title="${escape(card.name)}">${escape(one.name)}</button>`;
    });
    return others.length ? `<div class="otheracts"><small class="hint">다른 덱 보기</small>${others.join('')}</div>` : '';
  }

  /* 12-19 망령 「계속 해」(외부 신들의 전쟁): 세력마다 따로 선 주요사건 덱은 저마다 파멸 · 결계를 센다(결계는 놓일 파멸을 하나씩 막는다). */
  function agendaMeterHtml(table, deckName) {
    const doom = counter('agendaDoom', rules().totalDoom(table, deckName), '파멸', rules().doomLimit(table, '', deckName), deckName, 'doom');
    const wards = rules().trackOf(table, deckName) && !table.sharedDoom ? counter('trackWards', table[deckName].wards || 0, '결계', 0, deckName) : '';
    return doom + doomPips(table, deckName) + wards;
  }

  /* 주요사건 덱이 여럿이면(세력 갈래) 갈래마다 한 칸 — 이름은 「주요사건 초록」처럼. */
  function agendaPanelsHtml(table) {
    if (!table.tracks) {
      return threadHtml(table, 'agenda', '주요사건');
    }
    return table.tracks.map((track) => threadHtml(table, track.deck, '주요사건 ' + track.name)).join('');
  }

  /* 12-19 외부 신들의 전쟁 주요목적: 플레이어 카드에 놓인 파멸을 어느 세력 주요사건에도 놓을지(남은 만큼 한 번에 하나씩). */
  function doomEchoHtml(table) {
    if (!table.doomAsk || !table.tracks) {
      return [];
    }
    return [
      `<span>${table.sharedDoom ? `주요사건에 놓을 파멸 ${table.doomAsk} — 어느 쪽에:` : `플레이어 카드의 파멸 ${table.doomAsk} — 주요사건에도:`}</span>`,
    ].concat(
      table.tracks.map(
        (track) =>
          `<button class="ghost mini" data-do="doomAskPut" data-id="${escape(track.deck)}">${escape(table.sharedDoom ? cardOf(table[track.deck].codes[table[track.deck].at]).name : track.name)}</button>`,
      ),
    );
  }

  /* 12-14 망령 「계속 할거 해」: 주요사건 옆에 놓인 재앙(시끄러운 군중 · 어둠 속 속삭임 …) — 작게 늘어놓고, 누르면 그 카드 창(버리기 · 위협 영역으로). */
  /* 12-19 20:16 지금 장에 붙은 카드(deck.attached — 아포고몬의 빛 · 납치당하다!). 누르면 그 카드 창(버리기 · 옮기기). */
  function threadAttachedHtml(deck) {
    const items = deck.attached || [];
    if (!items.length) {
      return '';
    }
    const cards = items.map((item) => cardHtml(item.code, { action: 'threadAttachedOpen', id: item.uid }));
    return `<div class="agendaside threadattached"><small title="지금 장에 붙은 카드 — 장이 넘어가면 버려요">붙음</small>${cards.join('')}</div>`;
  }

  function agendaSideHtml(table) {
    const items = table.agendaSide || [];
    if (!items.length) {
      return '';
    }
    const cards = items.map((item) => cardHtml(item.code, { action: 'sideOpen', id: item.uid }));
    const words = items.map(laidWords).filter(Boolean).join(' · ');
    return `<div class="agendaside"><small title="주요사건 옆에 놓인 카드">옆</small>${cards.join('')}${words ? `<b class="sidetok">${escape(words)}</b>` : ''}</div>`;
  }

  function phaseHtml(table, bag = {}) {
    const stepHtml = (name, index) =>
      index === table.phase
        ? `<span class="step on" data-fx="phase:${table.round}:${index}" title="${name}">${phaseIcon(index)}<span class="stname">${name}</span></span>`
        : `<span class="step" title="${name}">${phaseIcon(index)}<span class="stname">${name}</span></span>`;
    const steps = rules().PHASES.map(stepHtml);
    const helpers = PHASE_HELPERS[table.phase].map(([action, label]) => `<button class="mini" data-do="${action}">${label}</button>`);
    /* 12-15 14:48 망령 「라운드 단계는 맵 위쪽에 한 줄로 세우고」: 라운드 · 단계 · 다음 단계 · 탁자 단추들을 맵 위 한 줄 띠로(좁은 화면에서는 접힌다).
       16:05 「어차피 위에 공간 저렇게 비울거면 저 더미들 절로 보내라」: 시나리오 더미 · 따로 둔 카드 · 승점 더미는 띠 오른쪽 끝(.phpiles),
       16:11 「혼돈 주머니도 저기로 보내 버려」: 혼돈 주머니는 그 왼쪽(.phbag — 확률표는 띠 아래로 펼쳐 뜬다). bag = { open, folded }
       16:40 「다음 단계 줄 안밀리도록」: 이름 · 라운드 · 단계 · 다음 단계는 한 줄 묶음(.phline — 접히지 않음), 탁자 단추들만 다음 줄로. */
    return (
      `<section class="rphase"><div class="phmain"><div class="phline"><b class="phname">${escape(table.name)}</b>` +
      `<span class="round" data-do="phaseFixOpen" title="눌러서 단계 · 라운드를 손으로 고치기"><small>라운드</small><b>${table.round}</b></span><div class="steps">${steps.join('')}</div>` +
      `${helpers.join('')}<button data-do="nextPhase">다음 단계</button></div>` +
      /* 12-21 15:43 망령 「이거 줄 안밀리게 하고」: 더미들이 셋째 줄로 밀려 띠가 세 줄이 됐다 — 더미는 작은 알약 꼴로 줄여 탁자 단추와 같은 줄(.phrow) 오른쪽 끝에. 띠는 늘 두 줄. */
      `<div class="phrow"><div class="phasebtns">${menuButtonsHtml()}</div></div></div>` +
      `<div class="phbag">${bagHtml(table, bag.open, bag.folded)}</div></section>`
    );
  }

  /* 12-23 폭로로 공개한 줄을 떠난 카드(위협 영역 · 장소 …)는 치울 때까지 흐리게 남겨 둔다 — 누르면 폭로 창. */
  function revealedAwayHtml(table) {
    const here = rules().shownList(table);
    return ((table.revealShow || {}).cards || [])
      .filter((card) => !here.some((item) => item.code === card.code && item.seat === card.seat))
      .map(
        (card) =>
          `<span class="showncol away">${cardHtml(card.code, { action: 'revealsOpen', badge: '<span class="choosebadge">놓임</span>' })}${drawerHtml(table.seats[card.seat])}</span>`,
      );
  }

  /* 조우 덱: 덱(누르면 내 조사자로 한 장) · 방금 공개한 카드들(누르면 크게 · 위협 영역에) · 버린 더미(누르면 살펴보기). */
  function encounterHtml(table) {
    const cards = rules()
      .shownList(table)
      .map((item, index) => {
        /* 12-14: 고르는 폭로인데 아직 안 고른 카드는 「고르기」 딱지 — 여럿이 한꺼번에 뽑으면 창이 저절로 열리지 않으니 눈에 띄게. */
        const pending = !item.revealed && item.seat && MKH.auto.revealChoices(item.code).length;
        const card = cardHtml(item.code, {
          action: 'shownCard',
          id: String(index),
          fx: 'shown:' + index + ':' + item.code,
          badge: pending ? '<span class="choosebadge">고르기</span>' : '',
        });
        return `<span class="showncol">${card}${drawerHtml(table.seats[item.seat])}</span>`;
      });
    cards.push(...revealedAwayHtml(table));
    const top = table.enc.discard[table.enc.discard.length - 1];
    const discard = top
      ? cardHtml(top, { action: 'encounterDo', id: 'discard', badge: `<span class="foehp">${table.enc.discard.length}</span>` })
      : '<div class="tcard ghostcard"><small>버린 더미</small></div>';
    const clear = cards.length
      ? '<button class="ghost mini" data-do="shownClear" title="공개한 줄을 비워요 — 줄에 놓인 카드는 버린 더미로(적 · 장소는 이미 판 · 따로 둔 카드에 있어요)">치우기</button>'
      : '';
    /* 12-15 15:18 망령 「왼쪽 아래 공간을 조우덱칸으로」 · 「인원수 4명 정도는 뽑아도 ui가 어색하지 않도록」 · 「여러개를 뽑으면 세로로 늘어나서 가독성이 쓰레기」:
       위 = 조우 덱 · 버린 더미(크게), 가운데 = 공개한 카드(넓은 화면에서는 한 줄에 넷 — css .rtop .shownrow),
       15:38 「이거 세개는 혼돈 주머니 아래쪽에다 붙이자」: 시나리오 더미 · 따로 둔 카드 · 승점 더미는 혼돈 주머니 칸 아래(cornersHtml). */
    if (table.abyss) {
      return abyssHtml(table, cards, clear);
    }
    return (
      `<div class="bpanel enc"><div class="bhead"><b>조우 덱</b><span class="bar">${clear}<button class="ghost mini" data-do="encounterMenu">섞기 · 더 보기</button></span></div>` +
      `<div class="encmain"><div class="encdeckbox" data-drop="encdeck" data-drag="encdeck" title="누르면 1장 공개 · 버린 더미로 끌어 놓으면 맨 위 1장 버리기(여러 장은 「섞기 · 더 보기」) · 공개한 카드를 끌어 놓으면 조우 덱 맨 위로">${backHtml('조우 덱', table.enc.deck.length, 'encounterDraw')}</div>` +
      `<div class="encdiscard" data-drop="encdiscard" title="조우 버린 더미 — 공개한 카드 · 판의 적을 끌어 놓으면 버린 더미로">${discard}</div>` +
      `<div class="shownrow" data-drag="shown">${cards.join('') || '<span class="hint">공개한 조우 카드가 여기 놓여요.</span>'}</div></div></div>`
    );
  }

  /* 12-23 03:34 헴록 베일의 운명: 조우 덱이 「심연」 더미인 시나리오 — 밑에서 뽑고, 버린 조우 카드는 버린 더미 없이 맨 위로 간다. */
  function abyssHtml(table, cards, clear) {
    const { codes } = table.piles.find((pile) => pile.name === table.abyss) || { codes: [] };
    const name = escape(table.abyss);
    return (
      `<div class="bpanel enc"><div class="bhead"><b>${name}</b><span class="bar">${clear}<button class="ghost mini" data-do="pileMenu" data-id="${name}">섞기 · 더 보기</button></span></div>` +
      `<div class="encmain"><div class="encdeckbox abyss" title="누르면 맨 밑에서부터 공개해 처음 나온 조우 카드를 뽑아요">${backHtml(table.abyss, codes.length, 'encounterDraw')}</div>` +
      `<div class="encdiscard" data-drop="encdiscard" title="버리는 조우 카드는 늘 맨 위로 가요 — 공개한 카드 · 판의 적을 여기로 끌어 놓으세요"><div class="tcard ghostcard"><small>버리면<br>맨 위로</small></div></div>` +
      `<div class="shownrow" data-drag="shown">${cards.join('') || '<span class="hint">맨 밑에서 뽑은 카드가 여기 놓여요.</span>'}</div></div></div>`
    );
  }

  /* 시나리오가 따로 쌓아 둔 더미들(지하묘지 덱 · 사교도 덱 …). 누르면 뽑기 · 섞기 · 보기를 고른다. 더미가 없으면 칸도 없다.
     12-10 08:45 망령 「더미가 저 자리를 밀어내면 조우덱 부분이 가독성이 엉망이 되니까」 · 「여기 아래쪽 빈 공간에 배치 시키자」: 라운드 · 단계 칸의 빈 자리(단계 단추와 아래 두 더미 사이)에. */
  function pilesHtml(table) {
    const piles = (table.piles || []).filter((pile) => pile.codes.length && pile.name !== table.abyss);
    if (!piles.length) {
      return '';
    }
    const backs = piles.map((pile) => backHtml(pile.name.replace(/_/g, ' '), pile.codes.length, 'pileMenu', pile.name)).join('');
    return `<div class="phasepiles"><small>시나리오 더미</small><div class="piles">${backs}</div></div>`;
  }

  /* 시나리오가 둔 수치 칸들(깊이 · 경보 단계 …). 없으면 칸도 없다. */
  function countersHtml(table) {
    const rows = (table.counters || []).map((item, index) =>
      item.manual ? manualCounter(item, index) : counter('tableCounter', item.value, item.name.replace(/_/g, ' '), 0, String(index)),
    );
    const memos = (table.memos || []).map(memoHtml);
    const bar = rows.length ? `<div class="bar">${rows.join('')}</div>` : '';
    const kept = memos.length ? `<div class="bar memos">${memos.join('')}</div>` : '';
    return bar || kept ? `<div class="bpanel"><div class="bhead"><b>${bar ? '수치' : '기억해 둔 것'}</b></div>${bar}${kept}</div>` : '';
  }

  /* 12-22 10:50 망령 「차례대로 전부」(장소 묶음): 카드가 「기억하세요」 한 것. ✕ 로 지운다 — 조건 「기억함 …」이 이 글을 읽는다. */
  /* 12-22 21:29 손으로 더한 메모(탁자 메뉴 「메모 붙이기」)는 글을 적을 때까지 입력 칸. */
  function memoHtml(text) {
    const words = /^메모 \d+$/.test(text)
      ? `<input class="ctrname memotext" value="" data-text="memoText" data-id="${escape(text)}" placeholder="기억해 둘 것" aria-label="메모">`
      : escape(text);
    return (
      `<span class="ctr memo" title="기억해 둘 것">${words}` +
      `<button class="ctl ctrx" data-do="memoDrop" data-id="${escape(text)}" aria-label="기억 지우기">✕</button></span>`
    );
  }

  /* 12-22 이름표(「이치타카의 사냥감」 · 「납치범」 — state 079997_tags): 판 위 딱지와 적 · 장소 창의 이름 칸. */
  const tagText = (thing) => (thing.tag || '').replace(/_/g, ' ');

  /* 12-23 마녀의 시간 · 죽음의 문턱에서: 어느 조사자 「앞」의 장소인지. */
  function ownBadge(table, place) {
    const seat = table.seats[place.ownSeat];
    return seat ? `<span class="tok tag" title="이 조사자 앞의 장소 — 다른 조사자는 들어가지 못할 수 있어요">${escape(seat.name)} 앞</span>` : '';
  }

  function tagBadge(thing) {
    return thing.tag ? `<span class="tok tag" title="이름표 — 창에서 고치거나 지워요">${escape(tagText(thing))}</span>` : '';
  }

  /* 판 위(장소 · 적 · 조사자)에 놓은 혼돈 토큰. 돌려놓기는 혼돈 주머니 창. */
  function sealedHtml(thing) {
    return (thing.sealed || []).length
      ? `<span class="tok laid" title="봉인한 혼돈 토큰 — 카드 창이나 혼돈 주머니 창에서 풀어요">${thing.sealed.map((token) => tokenChip(token)).join('')}</span>`
      : '';
  }

  /* 12-22 22:49 망령 「봉인은 주머니에서 찾아서 봉인하고 해제해서 되돌려놓을 수도 있어야」: 카드 창의 봉인 줄 — 봉인한 토큰(누르면 풀기)과 봉인 창 열기. ref 는 state 0794_seals 의 자리 이름. */
  function sealRow(ref, sealed = []) {
    return (
      '<span class="ctr sealrow"><small>봉인</small> ' +
      sealed.map((token, index) => sealedPick(ref, token, index)).join('') +
      `<button class="ghost mini" data-do="sealOpen" data-id="${escape(ref)}" title="주머니에서 토큰을 골라 봉인">토큰 고르기…</button></span>`
    );
  }

  function sealedPick(ref, token, index) {
    return `<button class="drawnpick" data-do="sealBack" data-id="${escape(ref)}" data-by="${index}" title="봉인을 풀어 주머니로">${tokenChip(token)}</button>`;
  }

  function tagField(thing) {
    return (
      `<label class="ctr">이름표 <input class="ctrname tagname" value="${escape(tagText(thing))}" data-text="thingTag" data-id="${escape(thing.uid)}" ` +
      'placeholder="없음" aria-label="이름표"></label>'
    );
  }

  /* 12-20 손으로 더한 수치(탁자 메뉴 「시나리오 수치 더하기」): 이름 칸 · − + · ✕. 시나리오가 둔 수치는 구문이 이름으로 찾으니 이름을 고치지 않는다. */
  function manualCounter(item, index) {
    const id = String(index);
    return (
      `<span class="ctr"><input class="ctrname" value="${escape(item.name)}" data-text="tableCounterName" data-id="${id}" aria-label="수치 이름">` +
      `<button class="ctl" data-do="tableCounter" data-id="${id}" data-by="-1">−</button><b>${numberInput('tableCounter', item.value, id)}</b>` +
      `<button class="ctl" data-do="tableCounter" data-id="${id}" data-by="1">+</button>` +
      `<button class="ctl ctrx" data-do="tableCounterDrop" data-id="${id}" aria-label="수치 지우기">✕</button></span>`
    );
  }

  /* 12-09 망령 「시나리오 진행 중 단추」: 시나리오가 진행 중에 누르라고 둔 단추들(구문 「진행 단추 …」). 한 번짜리는 누르면 흐려진다. 없으면 칸도 없다. */
  function helperHtml(helper, index) {
    const done = helper.done ? ` disabled data-fx="helper:${index}"` : '';
    return `<button class="ghost mini scenebtn" data-do="sceneButton" data-id="${index}"${done}>${escape(helper.label)}</button>`;
  }

  function helpersHtml(table) {
    const buttons = (table.helpers || []).map(helperHtml);
    return buttons.length
      ? `<div class="bpanel scene"><div class="bhead"><b>시나리오 단추</b></div><div class="bar scenebar">${buttons.join('')}</div></div>`
      : '';
  }

  /* 09:49 망령 「-2 -1 0 이 아니라 토큰을 저기에 배치해서 갯수랑 같이 확률 보여주면 줄도 줄일 수 있을 거 아냐」: 토큰 종류마다 한 줄 —
     토큰 그림 · 개수 · 「이 토큰 이상」이 나올 확률(막대 — 그 토큰의 보정을 버티면 성공하는 확률) · 그 토큰이 나올 확률. 좋은 토큰부터(state.bagRows). */
  function oddsHtml(table) {
    const rows = rules()
      .bagRows(table)
      .map(
        ({ token, count, draw, atLeast }) =>
          `<div class="oddline">${tokenChip(token)}<small>×${count}</small><i><em style="width:${atLeast}%"></em></i>` +
          `<b title="이 토큰이거나 더 좋은 토큰이 나올 확률">${atLeast}%</b><span title="이 토큰이 나올 확률">${draw}%</span></div>`,
      );
    return `<div class="bagodds"><small class="oddhead">토큰 · 개수 · 이 이상 나올 확률 · 이 토큰 확률</small>${rows.join('')}</div>`;
  }

  /* 접어 둔 주머니: 토큰 종류와 개수만 한 줄로. */
  function bagChipsHtml(table) {
    return rules()
      .bagRows(table)
      .map(({ token, count }) => `<span class="bagtok">${tokenChip(token)}${count > 1 ? `<i>×${count}</i>` : ''}</span>`)
      .join('');
  }

  /* 09:57 망령 「이 표 접어놓자. 누르면 필 수 있게」: 확률 표는 접어 두고(토큰과 개수만 보임) 「확률표」를 누르면 편다(open — 이 브라우저의 화면 상태). */
  /* 12-15 15:17 망령 「혼돈 주머니는 접어둘 수 있게」: folded 면 머리 한 줄(이름 · 토큰 수 · 펴기)만. 접고 펴기는 이 브라우저에 기억한다(room/table.js bagCollapse). */
  function bagHtml(table, open = false, folded = false) {
    const drawn = table.drawn.length
      ? `<div class="drawnline"><small>뽑은 토큰</small>${table.drawn.map(drawnBackChip).join('')}<button class="ghost mini" data-do="tokenReturn">모두 돌려놓기</button></div>`
      : '';
    /* 15:30 「접기를 오른쪽 위로」 · 16:15 「박스 크기나 위치는 조절해야지」(맵 위 띠): 머리 한 줄 = 이름 · 확률표 · 고치기 · 접기(오른쪽 끝), 그 아래 토큰 줄. */
    const collapse = `<button class="ghost mini bagcollapse" data-do="bagCollapse" title="${folded ? '주머니 칸 펴기' : '주머니 칸 접기'}">${folded ? '▾' : '▴'}</button>`;
    const title = `<b>혼돈 주머니 <i>${table.bag.length}</i></b>`;
    if (folded) {
      return `<div class="bpanel bag folded"><div class="bhead">${title}${collapse}</div></div>`;
    }
    return (
      `<div class="bpanel bag"><div class="bhead">${title}<span class="bar"><button class="ghost mini" data-do="bagFold">${open ? '확률표 접기' : '확률표'}</button>` +
      `<button class="ghost mini" data-do="bagMenu" title="주머니 고치기">고치기</button>${collapse}</span></div>` +
      `${open ? oddsHtml(table) : `<div class="bagsum">${bagChipsHtml(table)}</div>`}${drawn}</div>`
    );
  }

  /* 12-09 09:03 망령 「시나리오 참조 존나 중요해. 저거 저 칸에 항상 띄워둬라」 · 「이거 UI 좀 꾸며봐」 · 「따로 둔 카드랑 승점 더미는 혼돈 주머니 아래에」:
     맨 윗줄 셋째 칸 = 시나리오 참조. 참조 카드 그림(난이도에 맞는 면 — 누르면 크게)과 기호 토큰 넷의 효과 줄을 늘 보여 주고, 아래에 자주 여는 것(기록지 · 조사자 · 끝내기 · 탁자 메뉴)을 단추로 둔다.
     (08:28 「자주 봐야 하는 것들은 따로 빼 둬」로 만든 단추 묶음 칸을 이 칸으로 바꿨다. 따로 둔 카드 · 승점 더미는 혼돈 주머니 칸 아래로.) */
  const REFERENCE_TOKENS = ['skull', 'cultist', 'tablet', 'elder_thing'];
  /* [동작, 이름, 띠가 좁을 때의 짧은 이름] — 12-21 「줄 안밀리게」: 띠 폭이 모자라면 짧은 이름으로(css 의 .lfull · .lshort, 긴 이름은 title 로). */
  const REFERENCE_BUTTONS = [
    ['guideOpen', '캠페인 안내', '안내'],
    ['logbookOpen', '캠페인 기록지', '기록지'],
    ['seatAddOpen', '조사자 · 그림', '조사자'],
    ['finishOpen', '시나리오 끝내기', '끝내기'],
    ['logOpen', '탁자 기록', '기록'],
    ['tableMenu', '탁자 메뉴', '메뉴'],
  ];
  const HANGUL = /[가-힣]/;

  /* 참조 카드의 한 줄: 토큰 그림 + 효과 글(한국어 글이 없으면 보정값만). 주머니에 없는 토큰은 흐리게. */
  function referenceLine(table, token) {
    const line = rules().tokenEffect(table, token);
    const value = rules().tokenValue(table, token);
    if (!line && !table.bag.includes(token)) {
      return '';
    }
    const number = value.unknown ? 'X' : (value.value > 0 ? '+' : '') + String(value.value).replace('-', '−');
    const text = HANGUL.test(line) ? markup(line.replace('[' + token + ']', '').replace(/^[\s:：]+/, '')) : '';
    return `<p class="refline${table.bag.includes(token) ? '' : ' absent'}">${tokenChip(token)}${text ? '' : `<b>${number}</b>`}<span>${text}</span></p>`;
  }

  function referenceHtml(table) {
    const face = rules().refFace(table);
    const hardSide = face.side === 'back' && MKH.locmap.hasBack(face.code);
    const difficulty = (rules().DIFFICULTIES.find(([key]) => key === table.difficulty) || ['', ''])[1];
    const card = table.ref
      ? `<button class="tcard refcard" data-do="referenceOpen" data-code="${escape(face.code)}"${hardSide ? ' data-back="1"' : ''} title="시나리오 참조 카드 크게 보기">` +
        `${MKH.locmap.sprite(face.code, { back: hardSide })}</button>`
      : '';
    const lines = REFERENCE_TOKENS.map((token) => referenceLine(table, token)).join('');
    return (
      `<div class="tpanel reference">${card}<div class="tinfo"><small>시나리오 참조${difficulty ? ' · ' + difficulty : ''}</small>` +
      `<b class="tname">${escape(table.name)}</b><div class="reflines">${lines || '<span class="hint">참조 카드의 토큰 글이 없어요. 카드를 눌러 크게 보세요.</span>'}</div>` +
      '</div></div>'
    );
  }

  /* 12-09 09:23 망령 (라운드 칸) 「여기 아래 빈칸 많은데 따로 둔 카드랑 기록지 이런 건 저기로 보내버리고」 · 09:24 「승점 더미는 … 따로 둔 더미 옆에다 … 라운드 쪽에」:
     라운드 · 단계 칸의 아래쪽에 두 더미(따로 둔 카드 · 승점 더미)와 자주 여는 단추(기록지 · 조사자 · 끝내기)를 둔다.
     09:27 「글자 안 잘리게 한 줄씩 배치하자. 탁자 메뉴는 오른쪽 위로」: 단추는 한 줄에 하나씩, 탁자 메뉴는 칸 머리 오른쪽. */
  /* 진홍색 열쇠를 하는 동안만 맨 앞에. */
  const ATLAS_BUTTON = ['atlasOpen', '세계지도', '지도'];

  function menuButtonsHtml() {
    return (MKH.table.onAtlas() ? [ATLAS_BUTTON] : [])
      .concat(REFERENCE_BUTTONS)
      .map(
        ([action, label, short]) =>
          `<button class="ghost mini" data-do="${action}" title="${label}"><span class="lfull">${label}</span><span class="lshort">${short}</span></button>`,
      )
      .join('');
  }

  /* 라운드 칸 아래의 두 더미: 따로 둔 카드 · 승점 더미. */
  function packsHtml(table) {
    const packs = MKH.tablestate.packsOf(table);
    return packs ? backHtml('배낭', Object.values(packs).flat().length, 'packsOpen') : '';
  }

  function sidePilesHtml(table) {
    return (
      '<div class="sidepiles">' +
      backHtml('따로 둠', table.aside.length, 'asideOpen') +
      `<span class="victorydrop" data-drop="victory" title="승점 더미 — 장소에 부착한 카드를 끌어 놓으면 승점 더미로">${backHtml('승점', table.victory.length, 'victoryOpen')}</span>` +
      /* 12-23 잊힌 시대: 기록지에 탐험 물자가 적혀 있으면 누가 무엇을 가졌는지(room/packview.js). */
      packsHtml(table) +
      /* 12-20 진홍색 열쇠의 공허(따로 둔 조사자 카드 — 주인이 있다). */
      (table.hollowOn ? backHtml('공허', (table.hollows || []).length, 'hollowOpen') : '') +
      /* 12-20 16:24 추격 영역(판 밖 적 — 잊힌 시대 · 헴록 베일). */
      (table.pursuitOn || (table.pursuit || []).length ? backHtml('추격', (table.pursuit || []).length, 'pursuitOpen') : '') +
      '</div>'
    );
  }

  function topHtml(table) {
    return (
      `<section class="rtop"><div class="threads">${agendaPanelsHtml(table)}${threadHtml(table, 'act', '주요목적' + (table.actName ? ' ' + table.actName : ''))}${referenceHtml(table)}</div>` +
      `<div class="rbar">${countersHtml(table)}${helpersHtml(table)}${encounterHtml(table)}</div></section>`
    );
  }

  /* ── 가운데: 장소 판 ── */
  function faceHtml(seat, extraClass = '') {
    const faction = cardOf(seat.code).faction_code || 'neutral';
    const style = seat.portrait ? ` style="background-image:url('${escape(encodeURI(seat.portrait))}')"` : '';
    const letter = seat.portrait ? '' : escape(MKH.ui.initialOf(seat.name));
    return `<span class="face f-${escape(faction)} ${extraClass}"${style} title="${escape(seat.name)}">${letter}</span>`;
  }

  /* 장소 옆에 세우는 조사자 말: 적 카드가 장소 오른쪽에 붙듯 왼쪽에 붙는다 — 장소 카드의 글을 가리지 않게.
     12-09 망령 「플레이어 토큰 좀 더 스탠디한 느낌으로 크게」 · 「효과 안 가리게 몹처럼 부착식으로」. 누르면 그 조사자의 매트. */
  function standeeHtml(table, seat) {
    const faction = cardOf(seat.code).faction_code || 'neutral';
    const classes =
      'standee f-' + escape(faction) + (turnsNow(table) && seat.id === table.active ? ' turn' : '') + (turnsNow(table) && seat.done ? ' done' : '');
    return (
      `<span class="${classes}" data-do="seatShow" data-drag="seat" data-id="${escape(seat.id)}" data-fx="stand:${escape(seat.id)}:${escape(seat.at)}" title="${escape(seat.name)}">` +
      `${standeeFigure(seat)}</span>`
    );
  }

  /* 스탠디의 그림과 이름표(판 위의 말 · 공개한 조우 카드 밑의 뽑은 사람이 같이 쓴다). */
  function standeeFigure(seat) {
    const picture = seat.portrait
      ? `<i style="background-image:url('${escape(encodeURI(seat.portrait))}')"></i>`
      : `<i>${escape(MKH.ui.initialOf(seat.name))}</i>`;
    return `${picture}<b>${escape(seat.name.slice(0, 4))}</b>`;
  }

  /* 12-09 14:32 망령 「누가 뽑았는지 가시성 좀 구린데 어차피 아래 칸 남는거 아래쪽에 뽑은 사람 스탠디를 배치하면 되잖아」:
     공개한 조우 카드 바로 밑에 뽑은 조사자의 스탠디를 세운다(판 위 스탠디와 같은 모양 · 누르면 그 조사자의 매트). 뽑은 사람이 없는 카드는 빈 자리. */
  function drawerHtml(seat) {
    if (!seat) {
      return '<span class="drawer none"></span>';
    }
    const faction = cardOf(seat.code).faction_code || 'neutral';
    return `<span class="standee drawer f-${escape(faction)}" data-do="seatShow" data-id="${escape(seat.id)}" title="${escape(seat.name)}이(가) 뽑았어요">${standeeFigure(seat)}</span>`;
  }

  function enemyHtml(table, enemy) {
    const card = cardOf(enemy.code);
    const health = rules().enemyHealth(table, card, enemy);
    const engaged = table.seats[enemy.engaged];
    const bonus = rules().enemyBonus(table, enemy);
    /* 12-17 05:16: 판의 카드가 붙여 주는 적 수치(주요사건 「모든 적은 +1 전투와 +1 회피」 등)는 적 위 딱지로. */
    const boosted = [
      ['전투', bonus.fight],
      ['회피', bonus.evade],
    ]
      .filter(([, by]) => by)
      .map(([label, by]) => label + (by > 0 ? '+' : '') + by)
      .join(' ');
    const tokens =
      (boosted ? `<span class="tok boost" title="판의 카드가 붙여 주는 수치">${escape(boosted)}</span>` : '') +
      (enemy.clues ? `<span class="tok clue" title="단서">${glyph('clue')}${enemy.clues}</span>` : '') +
      (enemy.doom ? `<span class="tok doom" title="파멸">${glyph('doom')}${enemy.doom}</span>` : '') +
      /* 12-23 적 위에 모으는 자원(알로사우루스의 봉인 · 교섭 자원 …)이 판에서는 안 보였다. */
      (enemy.res ? `<span class="tok res" title="적 위의 자원">${glyph('resource')}${enemy.res}</span>` : '') +
      tagBadge(enemy) +
      sealedHtml(enemy) +
      (enemy.mutations ? `<span class="tok res" title="변이(적 위의 자원)">${glyph('resource')}변이 ${enemy.mutations}</span>` : '') +
      ((enemy.swarm || []).length ? `<span class="tok swarm" title="무리 카드 — 하나하나가 같은 수치의 적">무리 ${enemy.swarm.length}</span>` : '') +
      (enemy.shadow ? '<span class="tok shadow" title="은폐 — 그림자 속(장소의 은폐 카드를 드러내면 나와요)">그림자 속</span>' : '');
    /* 09:31 망령 「교전은 … 작게 토큰 띄울 게 아니라 서로 교전 선으로 묶어줘」: 판 위의 적은 교전 상대와 선으로 잇는다(room/table.js drawEngagements). 판 밖의 적만 얼굴 딱지. */
    const massive = MKH.auto.hasKeyword(enemy.code, '거대');
    const stuckWords = (enemy.attached || []).map(laidWords).filter(Boolean).join(' · ');
    const stuck = (enemy.attached || []).length
      ? `<span class="foeatt" data-do="cardAttachedOpen" data-id="enemy:${escape(enemy.uid)}|0" title="붙은 카드: ${escape(enemy.attached.map((item) => cardOf(item.code).name).join(', '))} — 눌러서 토큰 놓기 · 떼기">붙음 ${enemy.attached.length}${stuckWords ? ' · ' + escape(stuckWords) : ''}</span>`
      : '';
    /* 체력이 없고 피해도 안 받는 적(아자토스)에는 체력 딱지를 달지 않는다 — 파멸 딱지를 가렸다. */
    const hurtable = health || enemy.damage || !MKH.auto.has(enemy.code, 'noDamage');
    const badge =
      (hurtable ? `<span class="foehp">${enemy.damage}/${health || '?'}</span>` : '') +
      (tokens ? `<span class="foetoks">${tokens}</span>` : '') +
      stuck +
      (engaged && !enemy.at ? faceHtml(engaged, 'tiny') : '');
    /* 12-13 망령 「거대한 적은 카드도 크게 나와?」: 거대(Massive) 적은 판 위 카드를 크게(css .tcard.massive) — 모든 조사자와 교전하는 적이라 눈에 띄게. */
    return cardHtml(enemy.code, {
      action: 'enemy',
      id: enemy.uid,
      tilt: enemy.exhausted,
      facedown: Boolean(enemy.facedown),
      badge: badge + (massive ? '<span class="massivetag">거대</span>' : ''),
      fx: `enemy:${enemy.uid} foehit:${enemy.uid}=${enemy.damage}`,
      extra: massive ? 'massive' : '',
    });
  }

  /* 범람 단계의 글(place.flood 1 · 2). */
  const FLOOD_WORDS = ['', '부분 범람', '완전 범람'];

  /* 12-09 09:49 망령 「안 보이는 두 개랑도 연결돼 있는데 … 3개 넘어가서 다음 줄이 되면 다른 지역 뒤에 겹쳐서 안 보이게 되나 본데」:
     장소의 적은 옆 줄로 넘기지 않는다(옆 장소 카드 밑으로 들어가 버렸다) — 한 줄로 세우고, 수가 늘수록 더 겹쳐서 장소 카드 높이(FOE_ROOM) 안에 모두 들어오게 한다.
     돌려주는 값 = 카드 한 장이 다음 카드 위로 드러나는 높이(px). */
  const FOE_ROOM = 196;
  const FOE_HEIGHT = 87;
  const FOE_STEP_MAX = 65;

  function foeStep(count) {
    return count > 1 ? Math.min(FOE_STEP_MAX, Math.floor((FOE_ROOM - FOE_HEIGHT) / (count - 1))) : FOE_STEP_MAX;
  }

  /* 12-23 03:42 망령 「ui 등은 개선해두고」: 탑승물은 토큰 줄에 끼지 않고 그 아래 제 줄에 — 좁은 칸에서 이름이 세로로 늘어졌다. 탄 조사자는 얼굴로. */
  /* 12-23 03:42 망령 「ui 등은 개선해두고」: 광차가 바라보는 쪽 화살표 — 선로가 이어지지 않으면(움직이면 탈선) 붉게. 다른 탑승물은 빈 것. */
  const CART_ARROWS = { 위: '↑', 아래: '↓', 왼쪽: '←', 오른쪽: '→' };
  function cartMark(table, vehicle) {
    if (!MKH.auto.mineCart(vehicle.code)) {
      return { arrow: '', title: '', lost: false };
    }
    const facing = vehicle.facing || '오른쪽';
    const lost = !rules().cartNextPlace(table, vehicle);
    const title = ` · 바라보는 쪽: ${facing}${lost ? ' — 선로가 이어지지 않아요' : ''}`;
    return { arrow: `<em>${CART_ARROWS[facing]}</em>`, title, lost };
  }

  function ridesHtml(table, place) {
    const rides = (table.vehicles || []).filter((vehicle) => vehicle.at === place.uid);
    const chips = rides.map((vehicle) => {
      const riders = vehicle.riders.map((id) => table.seats[id]).filter(Boolean);
      const names = riders.map((seat) => seat.name).join(' · ');
      const cart = cartMark(table, vehicle);
      return (
        `<button class="ride${cart.lost ? ' lost' : ''}" data-do="vehicleOpen" data-id="${escape(vehicle.uid)}" title="탑승물${names ? ' — ' + escape(names) : ''} (누르면 타기 · 옮기기)${cart.title}">` +
        cart.arrow +
        `<b>${escape(cardOf(vehicle.code).name)}</b>${riders.length ? `<i>${riders.length}명</i>` : '<i>빈 차</i>'}</button>`
      );
    });
    return chips.length ? `<div class="rides">${chips.join('')}</div>` : '';
  }

  /* 장소의 표시 토큰(균열 …) — 다음 하나가 침습을 일으킬 만큼 찼으면 붉게. */
  function markBadge(table, place) {
    const rule = rules().markRule(table);
    const full = rule && place.marks >= rule.limit;
    const title = rules().markWord(table, place) + (full ? ' — 가득 찼어요. 하나 더 놓이면 침습이 일어나요' : '');
    return `<span class="tok mark${full ? ' full' : ''}" title="${escape(title)}">${glyph('resource')}${place.marks}</span>`;
  }

  /* 12-23 기나긴 밤: 장소 위의 미끼 · 덫(방벽은 길 위의 수로 — locmap barrierMark). */
  function farmBadges(place) {
    return (
      (place.decoys ? `<span class="tok decoy" title="미끼 — 적이 들어오면 피해 1 · 교전 풀림 · 소진">미끼 ${place.decoys}</span>` : '') +
      (place.traps ? `<span class="tok trap" title="덫 — 적이 들어오면 피해 2">덫 ${place.traps}</span>` : '')
    );
  }

  function placeInner(table, place) {
    const here = rules()
      .seatList(table)
      .filter((seat) => seat.at === place.uid);
    const foes = table.enemies.filter((enemy) => enemy.at === place.uid);
    const tokens =
      (place.clues ? `<span class="tok clue" title="단서">${glyph('clue')}${place.clues}</span>` : '') +
      (place.doom ? `<span class="tok doom" title="파멸">${glyph('doom')}${place.doom}</span>` : '') +
      (place.flood ? `<span class="tok flood" title="범람">${FLOOD_WORDS[place.flood]}</span>` : '') +
      (place.marks ? markBadge(table, place) : '') +
      (place.around ? `<span class="tok clue" title="둘레의 단서 — 발견할 수 없어요">둘레 ${glyph('clue')}${place.around}</span>` : '') +
      (place.keys || []).map((key) => `<span class="tok key" title="열쇠">열쇠 ${escape(key)}</span>`).join('') +
      (MKH.data.placeHidden(place) ? [] : MKH.auto.placeTags(place.code))
        .map((tag) => `<span class="tok tag" title="장소 표시">${escape(tag)}</span>`)
        .join('') +
      (MKH.auto.veiled(place.code) && !place.veilDone
        ? '<span class="tok tag" title="단서가 없으면 그 장소의 조사자가 뒤집어 읽어요">장막</span>'
        : '') +
      tagBadge(place) +
      ownBadge(table, place) +
      (place.hurt
        ? `<span class="tok tag" title="${place.fallen ? '무너졌어요 — 판에는 남아요' : '공격할 수 있는 장소에 쌓인 피해'}">${place.fallen ? '무너짐' : '피해 ' + place.hurt + '/' + rules().markHealth(table, place)}</span>`
        : '') +
      (place.infested ? '<span class="tok tag" title="감염된 장소(깨어난 악몽) — 장소 창에서 풀기">감염</span>' : '') +
      farmBadges(place) +
      (place.civilians
        ? `<span class="tok tag" title="이 장소의 민간인(죽음과 혹서) — 장소 창에서 구하기 · 고치기">민간인 ${place.civilians}</span>`
        : '') +
      sealedHtml(place) +
      ((place.under || []).length ? `<span class="tok under" title="밑에 뒤집힌 카드">밑 ${place.under.length}</span>` : '') +
      minisHtml(table, place);
    /* 12-23 22:17 망령 「장소 카드를 수동으로 이동시키기도 안 됨. 권한이 뺏김」: 장소를 잡고 끌면 판이 넘어가게 된 뒤(12-21) 옮기는 길이 안 보였다 —
       장소마다 손잡이를 둔다. 끌면 옮기고(다른 장소 위면 맞바꾸기), 누르면 옮길 칸을 고른다. 마우스를 올렸을 때 · 「장소 옮기기」를 켰을 때 보인다. */
    const grip = `<button class="placegrip" data-do="placeGrip" data-drag="place" data-id="${place.uid}" title="끌면 장소를 옮겨요(다른 장소 위에 놓으면 자리를 맞바꿔요). 누르면 옮길 칸을 골라요." aria-label="장소 옮기기">✥</button>`;
    return (
      grip +
      `<div class="toks">${tokens}</div>` +
      ridesHtml(table, place) +
      `<div class="standees${here.length > 2 ? ' crowd' : ''}">${here.map((seat) => standeeHtml(table, seat)).join('')}</div>` +
      `<div class="foes" data-drag="enemy" style="--step:${foeStep(foes.length)}px">${foes.map((enemy) => enemyHtml(table, enemy)).join('')}</div>` +
      `<div class="attached" data-drag="attached">${(place.attach || []).map((item, index) => cardHtml(item.code || item, { action: 'attachedOpen', id: place.uid + ':' + index, tilt: Boolean(item.exhausted), facedown: Boolean(item.facedown), badge: laidBadge(item) })).join('')}</div>`
    );
  }

  /* 12-17 01:35 은폐: 그 장소의 은폐 카드 수(뒷면이라 적인지 미끼인지는 안 보인다). 누르면 장소 창 — 「은폐 카드 드러내기」. */
  function minisHtml(table, place) {
    const minis = rules()
      .minisAt(table, place.uid)
      .filter((mini) => !mini.cell);
    const seen = ['적', '미끼']
      .filter((kind) => minis.some((mini) => mini.seen === kind))
      .map((kind) => `${kind} ${minis.filter((mini) => mini.seen === kind).length}`);
    return minis.length
      ? `<span class="tok mini" title="은폐 카드 — 장막값으로 전투 · 회피하거나 조사에 성공하면 드러내요(장소 창)">은폐 ${minis.length}${seen.length ? ` (본 것 ${seen.join(' · ')})` : ''}</span>`
      : '';
  }

  /* 12-23 「그림자 속 장소」(바깥세계): 장소 둘레 빈 칸의 은폐 카드 — 덮인 것은 뒷면, 본 것 · 드러난 것은 이름을 적는다. pickMini(고르는 중인 카드 id 들)가 있으면 그것만 빛난다. */
  function cellMinisHtml(table, pickMini) {
    const { width, height } = MKH.locmap.CELL;
    const cells = new Map();
    cellMinis(table).forEach((mini) => {
      const key = mini.cell.join();
      cells.set(key, (cells.get(key) || []).concat(mini));
    });
    return Array.from(cells.values())
      .map((minis) => {
        const [row, col] = minis[0].cell;
        return `<div class="minicell" style="left:${col * width}px;top:${row * height}px;width:${width}px;height:${height}px">${minis.map((mini) => miniCardHtml(table, mini, pickMini)).join('')}</div>`;
      })
      .join('');
  }

  /* 12-23 흑요석 협곡: 다음 바람에 밀릴 가로줄 — 칸 사이마다 밀리는 쪽 화살표(지금 주요사건 옆의 동풍 · 서풍 카드에서 읽는다). */
  function windMarksHtml(table) {
    const now = rules().windNow(table);
    if (!now) {
      return '';
    }
    const { width, height } = MKH.locmap.CELL;
    const right = now.wind.way === '오른쪽';
    return rules()
      .skyRows(table)
      .filter((cells, at) => now.wind.rows.includes(at + 1))
      .flatMap((cells) => cells.map(([row, col]) => [row, right ? col + 1 : col]))
      .map(
        ([row, edge]) =>
          `<i class="windmark${right ? ' right' : ''}" style="left:${edge * width}px;top:${(row + 0.5) * height}px" title="${escape(cardOf(now.item.code).name)} — 이 줄이 ${now.wind.way}으로 밀려요"></i>`,
      )
      .join('');
  }

  const cellMinis = (table) => (table.minis || []).filter((mini) => mini.cell);

  function miniCardHtml(table, mini, pickMini) {
    const known = mini.open || mini.seen;
    const name = known ? rules().miniName(table, mini) : '은폐 카드';
    const state = mini.open ? '드러남' : mini.seen ? '본 것' : '';
    const picked = pickMini ? (pickMini.includes(mini.id) ? ' aim' : ' dim') : '';
    return (
      `<button class="minicard ghost${mini.open ? ' open' : ''}${mini.seen ? ' seen' : ''}${picked}" data-do="miniOpen" data-id="${escape(mini.id)}" title="${escape(name)}">` +
      `<b>${known ? escape(name.replace(/^「잔재의 도시」 /, '')) : '?'}</b>${state ? `<small>${state}</small>` : ''}</button>`
    );
  }

  /* 그림자 속에 놓인 세 장소(왼쪽 · 가운데 · 오른쪽) — 맵 구석 더미 옆. 덮여 있어 이름은 안 보인다. */
  function shadeHtml(table) {
    const spots = (table.shade || {}).spots || [];
    const cards = spots.map((code, index) => backHtml(rules().UMBRA_SPOTS[index], code ? '?' : '–', 'shadeOpen', String(index)));
    return cards.length ? `<div class="phasepiles shade"><small>그림자 속</small><div class="piles">${cards.join('')}</div></div>` : '';
  }

  /* 장소를 놓거나 옮길 때 고르는 빈 칸들: 지금 판을 한 칸씩 넓힌 범위의 빈 자리.
     12-19 22:55 시험방 제보 「기존에 배치된 장소의 왼쪽에 공간이 없어서 … 대칭으로 배치가 안 됨」: 위 · 왼쪽으로도 한 칸(-1) — 놓으면 change() 의 settleBoard 가 판을 민다. */
  function freeCells(table) {
    const taken = new Set(table.places.filter((place) => !rules().isVoid(place)).map((place) => place.row + ',' + place.col));
    const rows = Math.max(0, ...table.places.map((place) => place.row + 1));
    const columns = Math.max(0, ...table.places.map((place) => place.col + 1));
    const first = table.places.length ? -1 : 0;
    const cells = [];
    for (let row = first; row <= rows; row += 1) {
      for (let col = first; col <= columns; col += 1) {
        if (!taken.has(row + ',' + col)) {
          cells.push({ row, col });
        }
      }
    }
    return cells;
  }

  function slotsHtml(table, only = null) {
    const { width, height } = MKH.locmap.CELL;
    return (only ? only.map(([row, col, note]) => ({ row, col, note })) : freeCells(table))
      .map(
        (cell) =>
          `<button class="slot${cell.note ? ' priced' : ''}" data-do="slot" data-row="${cell.row}" data-col="${cell.col}" style="left:${cell.col * width}px;top:${cell.row * height}px">여기에${cell.note ? `<small>${escape(cell.note)}</small>` : ''}</button>`,
      )
      .join('');
  }

  /* 장소 칸에 붙는 속성: 눌림 · 움직임 열쇠(새로 놓임 place, 공개됨 flip) · 마우스를 올렸을 때 보여 줄 면(공개한 양면 장소는 뒷면). */
  function placeAttrs(place) {
    const flipped = place.revealed && MKH.locmap.hasBack(place.code);
    const fx = 'place:' + place.uid + (place.revealed ? ' flip:' + place.uid : '');
    return `data-do="place" data-drag="place" data-id="${place.uid}" data-fx="${fx}"` + (flipped ? ' data-back="1"' : '');
  }

  /* 빈 칸 단추는 배치도(mapbox) 안에 같이 놓여야 하므로, 판을 한 칸 넓혀 그린 뒤 끼워 넣는다. */
  /* 12-15 14:56 망령(맵 왼쪽 위 · 오른쪽 위 빈 자리에 빨간 칸) 「조우덱은 저기 왼쪽 위, 혼돈 주머니는 저기 오른쪽 위에 배치하면」: 맵 칸 위 모서리에 띄운다(넓은 화면 — css .bcorner).
     15:18 「왼쪽 아래 공간을 조우덱칸으로」 조우 덱 칸은 왼쪽 띠 맨 아래로(topHtml), 15:23 「대신 현재의 캐릭터 상태 바를 저기 … 왼쪽 위에 … 너무 크지 않게 핵심 정보」 왼쪽 위 = 조사자 현황,
     16:11 혼돈 주머니는 맵 위 띠로(phaseHtml). 좁은 화면에서는 맵 위에. extra = { shownId } */
  /* 17:01 망령 「위에 조사자 현황판 이라고 한 줄 달아놓고 접었다 폈다 할 수 있게」: 맵 왼쪽 위 모서리 머리 줄(이름 · ▴▾), 접으면 머리만(이 브라우저에 기억 — table.js switchOn('seatsFold')). */
  function cornersHtml(table, extra) {
    const folded = Boolean(extra.seatsFolded);
    const head =
      `<div class="cornerhead"><b>조사자 현황판</b><span class="sp"></span>` +
      `<button class="ghost mini" data-do="seatsCollapse" title="${folded ? '펴기' : '접기'}">${folded ? '▾' : '▴'}</button></div>`;
    return `<div class="bcorners"><div class="bcorner left${folded ? ' folded' : ''}">${head}${folded ? '' : seatsHtml(table, extra.shownId)}${straysHtml(table)}</div></div>`;
  }

  /* 12-23 아자토스 · 출현을 기다리는 적: 판 아래에 두면 확대 단추 · 더미에 덮여, 조사자 현황판 밑에 둔다(현황판을 접어도 보인다). */
  function straysHtml(table) {
    const strays = table.enemies.filter((enemy) => !enemy.at);
    return strays.length
      ? `<div class="strays" data-drag="enemy"><small>장소에 없는 적</small>${strays.map((enemy) => enemyHtml(table, enemy)).join('')}</div>`
      : '';
  }

  /* 12-21 16:40 망령 「이런 류들 여기다가 쑤셔 박지 말고 그냥 보드 왼쪽 아래나 오른쪽 아래에 둬」: 시나리오 더미 · 따로 둔 카드 · 승점 더미 알약은 맵 위 띠가 아니라 맵 칸 오른쪽 아래(css .boardpiles — 좁은 화면은 맵 위 한 줄). */
  /* 16:57 망령 「시나리오 단추도 저기 부근으로 옮겨도 되지 않을까? 왼쪽 창 드래그 안 생기게」: 넓은 화면에서는 시나리오 단추도 더미 옆(맵 칸 아래) —
     왼쪽 띠의 같은 칸은 css 가 숨긴다(.rtop .bpanel.scene). 좁은 화면은 전처럼 띠에. */
  function boardPilesHtml(table) {
    return `<div class="phpiles boardpiles">${boardHelpersHtml(table)}${shadeHtml(table)}${pilesHtml(table)}${sidePilesHtml(table)}</div>`;
  }

  function boardHelpersHtml(table) {
    const buttons = (table.helpers || []).map(helperHtml);
    return buttons.length
      ? `<div class="boardscene"><div class="scenebox"><small>시나리오 단추</small><div class="scenebar">${buttons.join('')}</div></div></div>`
      : '';
  }

  function boardHtml(table, picking, pickingPlace = false, extra = {}) {
    const only = extra.pickOnly;
    const places = table.places.map((place) =>
      Object.assign({}, place, {
        label: MKH.data.placeName(place),
        inner: placeInner(table, place),
        attrs: placeAttrs(place) + (only ? (only.includes(place.uid) ? ' data-pick="1"' : ' data-nopick="1"') : ''),
      }),
    );
    const outside = pickingPlace && !only ? '<button class="ghost mini" data-do="pickOutside">판 밖에 두기</button>' : '';
    const hint = picking
      ? `<p class="pickhint">${escape(picking)} ${outside}<button class="ghost mini" data-do="cancelPick">그만두기</button></p>`
      : '';
    /* 16:50 망령 「스킬체크 … 결국 맵을 좀 가려버리니까 차라리 저 오른쪽 사이드 빈 공간에 띄우자」: 판정 띠(extra.test)는 판 칸 안 — 넓은 화면에서는 맵 오른쪽 위 모서리에 뜬다(좁은 화면은 맵 아래). */
    return `<section class="rboard${picking ? ' picking' : ''}${pickingPlace ? ' pickplace' : ''}${extra.movePlaces ? ' moving' : ''}${extra.test ? (extra.testFolded ? ' testfold' : ' testing') : ''}">${hint}${picking ? '' : startAskHtml(table) + forkAskHtml(table) + spawnAskHtml(table) + giveAskHtml(table) + decideAskHtml(table) + buttonAskHtml(table)}${zoomBarHtml(places, extra.movePlaces, extra.matPin)}${boardPilesHtml(table)}${cornersHtml(table, extra)}${extra.interlude || ''}${MKH.locmap.board(places, { road: MKH.tablestate.onlyRoads(table), also: (from, to) => MKH.tablestate.boardLinked(table, from, to), cells: cellMinis(table).map((mini) => mini.cell), over: cellMinisHtml(table, extra.pickMini) + windMarksHtml(table) }) || '<div class="felt"><div class="mapbox"></div></div>'}${extra.test || ''}</section>`;
  }

  /* 12-14 망령 「시작 장소 자료에 없으면 걍 손으로 할게. 정확힌 지정해서 배치할 수 있는 버튼을 만들어두던가」:
     아직 장소에 서지 않은 조사자가 있으면 판 위에 띠 — 「모두의 시작 장소 고르기」와 조사자마다 따로 고르는 단추. 누르면 판에서 장소를 눌러 정한다. */
  /* 12-17 01:08 고르는 출현: 출현 장소를 기다리는 적마다 「출현 장소 고르기」(누르면 판 위에서 고르기 — table.js openSpawnPick). */
  function spawnAskHtml(table) {
    const asks = (table.spawnAsk || []).filter((ask) => table.enemies.some((enemy) => enemy.uid === ask.uid));
    if (!asks.length) {
      return '';
    }
    const buttons = asks.map((ask) => {
      const enemy = table.enemies.find((item) => item.uid === ask.uid);
      return `<button data-do="spawnOpen" data-id="${escape(ask.uid)}">「${escape(cardOf(enemy.code).name)}」 출현 장소 고르기 (${escape(ask.how)})</button>`;
    });
    return `<p class="startask"><b>출현할 곳을 골라 주세요.</b> ${buttons.join('')}</p>`;
  }

  /* 12-23 05:30 「조사자 한 명이 조종한다」(room/state giveAsk): 준비 · 뒷면에서 맡길 카드가 남아 있는 동안 판 위 띠에. */
  function giveAskHtml(table) {
    const buttons = Array.from(new Set(table.giveAsk || []))
      .filter((code) => table.aside.includes(code))
      .map((code) => `<button data-do="giveAskOpen" data-id="${escape(code)}">「${escape(cardOf(code).name)}」</button>`);
    return buttons.length ? `<p class="startask"><b>누구에게 줄까요?</b> ${buttons.join('')}</p>` : '';
  }

  /* 12-19 결정(폭로 · 강제의 「결정해야 합니다」 · 손 · 자산에서 고르기 · 무리 적의 「피해나 공포 하나만」): 판 위 띠 — 누르면 고르는 창(table.js openDecide). */
  function decideAskHtml(table) {
    const buttons = (table.decides || [])
      .filter((entry) => table.seats[entry.seat])
      .map(
        (entry) =>
          `<button data-do="decideOpen" data-id="${escape(entry.id)}">${escape(table.seats[entry.seat].name)} — 「${escape(cardOf(entry.code).name)}」 ${escape(entry.ask || (entry.board ? '나누기' : entry.pick ? '고르기' : '결정'))}${entry.left > 1 ? ' (' + entry.left + ')' : ''}</button>`,
      );
    return buttons.length ? `<p class="startask"><b>골라 주세요.</b> ${buttons.join('')}</p>` : '';
  }

  /* 12-17 02:39 라운드 시작에 고를 것(실험적 가설의 준거 — 구문 「고르기 창 …」)이 남아 있으면 판 위 띠에(창을 닫아도 여기서 다시 연다). */
  function buttonAskHtml(table) {
    const asks = rules()
      .buttonAsks(table)
      .map(
        (ask) =>
          `<button data-do="askOpen" data-id="${escape(ask.seat.id + '|' + ask.uid)}">${escape(ask.seat.name)} — 「${escape(cardOf(ask.item.code).name)}」 ${escape(ask.prefix)}</button>`,
      );
    /* 12-17 03:21 붙일 카드 고르기(계획 엄수 …) · 암시장 펴기 · 펴 둔 암시장. */
    const attaches = rules()
      .attachAsks(table)
      .map(
        (ask) =>
          `<button data-do="attachOpen" data-id="${escape(ask.seat.id + '|' + ask.uid)}">${escape(ask.seat.name)} — 「${escape(cardOf(ask.item.code).name)}」 ${ask.spec.play ? '덱에서 낼 카드 고르기' : '붙일 카드 고르기'}</button>`,
      );
    const market = table.marketAsk
      ? [`<span>암시장 — 덱 위에서 펴기 (남은 ${table.marketAsk.left}장):</span>`].concat(
          rules()
            .seatList(table)
            .map((seat) => `<button class="ghost mini" data-do="bmReveal" data-id="${escape(seat.id)}">${escape(seat.name)}의 덱</button>`),
        )
      : [];
    /* 12-17 03:31 따로 덱에서 펴 둔 카드(조 다이아몬드 직감 덱). */
    const shown = rules()
      .seatList(table)
      .filter((seat) => seat.sideShown)
      .map(
        (seat) =>
          `<button data-do="sideTake" data-id="${escape(seat.id)}" data-code="${escape(seat.sideShown.code)}">${escape(seat.name)} — ${escape(seat.sideShown.name)} 「${escape(cardOf(seat.sideShown.code).name)}」 내기 (비용 −${seat.sideShown.cut})</button>`,
      );
    /* 12-19 지름길: 옮겨 갈 이어진 장소 고르기. */
    const moves = (table.moveAsk || [])
      .filter((ask) => table.seats[ask.seat])
      .map(
        (ask) =>
          `<button data-do="moveAskOpen" data-id="${escape(ask.seat)}">${escape(table.seats[ask.seat].name)} — 「${escape(cardOf(ask.code).name)}」 옮겨 갈 장소 고르기</button>`,
      );
    /* 12-19 프로페시아 프로파나: 거점으로 삼을 공개된 장소 고르기. */
    const loci = (table.locusAsk || [])
      .filter((ask) => table.seats[ask.seat])
      .map(
        (ask) =>
          `<button data-do="locusAskOpen" data-id="${escape(ask.uid)}">${escape(table.seats[ask.seat].name)} — 「${escape(cardOf(ask.code).name)}」 거점 고르기</button>`,
      );
    const all = asks.concat(attaches, market, shown, moves, loci, doomEchoHtml(table));
    const open = (table.blackMarket || []).length
      ? `<p class="startask"><b>암시장 ${table.blackMarket.length}장</b> <button data-do="bmOpen">펴 둔 카드 보기 · 내기</button></p>`
      : '';
    return (all.length ? `<p class="startask"><b>고를 것이 있어요.</b> ${all.join('')}</p>` : '') + open;
  }

  function startAskHtml(table) {
    const waiting = rules()
      .seatList(table)
      .filter((seat) => !seat.at && !seat.defeated && !seat.portal);
    if (!waiting.length || !table.places.length) {
      return '';
    }
    const each = waiting
      .map((seat) => `<button class="ghost mini" data-do="startPick" data-id="${escape(seat.id)}">${escape(seat.name)}만</button>`)
      .join('');
    return (
      '<p class="startask"><b>시작 장소가 정해지지 않았어요.</b> ' +
      `<button data-do="startPick">모두의 시작 장소 고르기 (${waiting.length}명)</button>${waiting.length > 1 ? each : ''}` +
      '<span class="hint">시작 장소가 아직 판에 없으면 따로 둔 카드에서 먼저 놓아 주세요.</span></p>'
    );
  }

  /* 12-13 망령 「판 확대 · 축소 — 하자」: 판 오른쪽 위의 − 배율 + 맞춤(배율 글은 room/table.js fitBoard 가 그린 뒤 채운다). 장소가 없으면 없다. */
  function zoomBarHtml(places, movePlaces, matPin) {
    if (!places.length) {
      return '';
    }
    /* 12-21: 장소를 잡고 끌면 판이 넘어간다 — 장소를 옮기려면 이 단추를 켠다(Shift + 끌기도). */
    const move =
      `<button class="ghost mini movetoggle${movePlaces ? ' on' : ''}" data-do="placeMoveToggle" aria-pressed="${movePlaces ? 'true' : 'false'}" ` +
      'title="켜면 장소를 끌거나 눌러 자리를 옮겨요. 끄면 장소를 잡고 끌어도 판이 넘어가요(장소 모서리의 손잡이 · Shift + 끌기는 늘 장소 옮기기).">장소 옮기기</button>';
    /* 12-21 16:35 망령 「체크로 보드판 고정을 시킬지 말지 고를 수 있게」: 켜면 보드 칸이 맵 아래, 끄면 채팅 칸의 「보드」 탭에서만(room/embed.js matPin — 채팅을 오른쪽에 따로 둔 넓은 화면에서만 뜬다). */
    const pin =
      matPin && matPin.can
        ? `<label class="pincheck" title="켜면 보드 칸(조사자 매트 · 플레이 영역)이 맵 아래에 있어요. 끄면 채팅 칸의 「보드」 탭에서만 보이고 맵을 넓게 써요.">` +
          `<input type="checkbox" data-do="matPinToggle"${matPin.pinned ? ' checked' : ''}>보드 고정</label>`
        : '';
    return (
      '<div class="zoombar" title="판 크기 — Ctrl + 휠로도 바꿔요"><button class="ghost mini" data-do="boardZoom" data-by="-1" aria-label="판 줄이기">−</button>' +
      '<b></b><button class="ghost mini" data-do="boardZoom" data-by="1" aria-label="판 키우기">+</button>' +
      `<button class="ghost mini" data-do="boardZoomFit">맞춤</button>${move}${pin}</div>`
    );
  }

  /* ── 판정 띠 ── */
  /* 대상 줄: 전투 · 회피면 「대상: 적 이름 ⇄」 단추(누르면 상대 바꾸기 — 같은 장소 · 교전한 적이 둘 이상일 때). */
  function targetLineHtml(table, target) {
    const test = table.test;
    const seat = table.seats[test.seat];
    const foes = ['fight', 'evade'].includes(test.kind)
      ? rules()
          .testFoes(table, seat)
          .concat(rules().aimTargets(table, seat, test.kind))
      : [];
    if (!target) {
      return '';
    }
    return foes.length > 1
      ? `<button class="ghost mini" data-do="testRetarget" title="상대 바꾸기">대상: ${escape(target)} ⇄</button>`
      : `<span class="hint">대상: ${escape(target)}</span>`;
  }

  /* 적이 아닌 표적(은폐 카드 · 공격할 수 있는 장소)의 이름. 표적이 이미 없어졌으면 빈 글. */
  function aimName(table, uid) {
    const aim = rules().aimOf(table, uid);
    return aim ? (aim.kind === '은폐' ? '은폐 카드' : MKH.data.placeName(aim.place)) : '';
  }

  function targetName(table, test) {
    const place = rules().placeOf(table, test.target);
    const enemy = table.enemies.find((item) => item.uid === test.target);
    return place ? MKH.data.placeName(place) : enemy ? cardOf(enemy.code).name : aimName(table, test.target);
  }

  /* 12-09 「회합」 2인 시험: 움켜쥐는 손(「실패한 만큼 피해」)처럼 모자란 만큼 받는 재앙이 많다 — 실패하면 모자란 수만큼 피해 · 공포를 받는 단추. */
  function shortfallButtons(table, result) {
    const short = rules().shortfall(table);
    if (!result.drawn || result.success || !short) {
      return '';
    }
    const striker = rules().strikeBack(table);
    /* 12-14 (테스트 플레이): 조사 · 전투 · 회피 행동이 빗나갈 때마다 「피해 2 받기 · 공포 2 받기」가 떠서 눌러야 하는 줄 알기 쉬웠다 —
       모자란 만큼 받는 것은 재앙이 시키는 능력치 판정(의지 · 지식 · 힘 · 민첩)에서만 내민다. */
    const shortTakes = SUCCESS_OUTCOMES[table.test.kind]
      ? ''
      : `<span class="hint">모자란 만큼: ${short}</span>` +
        `<button class="ghost" data-do="outcome" data-id="failDamage">피해 ${short} 받기</button>` +
        `<button class="ghost" data-do="outcome" data-id="failHorror">공포 ${short} 받기</button>`;
    return (
      failEffectsButton(table, short) +
      failChoiceHtml(table) +
      (striker ? `<button data-do="outcome" data-id="strikeBack">${escape(striker)} — 적의 공격 받기</button>` : '') +
      shortTakes
    );
  }

  /* 12-14 망령 「할 수 있는거 전부 다 해」: 폭로가 「실패하면 … 중 하나를 고른다」면 선택지마다 단추(모자란 만큼 고르는 카드는 남은 수를 적는다).
     다 고르면 흐려진다. 못 읽은 선택지는 「다른 선택지 — 손으로」. */
  function failChoiceHtml(table) {
    const pending = table.test.failChoice;
    const rule = pending ? MKH.auto.failChoice(pending.code) : null;
    if (!rule) {
      return '';
    }
    const left = rules().failChoiceLeft(table);
    /* 12-19 지옥불: 단서가 n 개 이상이면 고르지 않고 「둘 다」 하나만. */
    const all = rules().failChoiceAll(table);
    const buttons = all
      ? `<button data-do="failChoose" data-id="-1">단서 ${rule.allAt}개 이상 — 둘 다 받기</button>`
      : rule.options
          .map(
            (option, at) =>
              `<button data-do="failChoose" data-id="${at}"${left && !rules().failChosen(table, at) ? '' : ' disabled'}>${escape(option.manual ? '다른 선택지 — 손으로' : MKH.auto.optionWords(option.text, (code) => cardOf(code).name))}</button>`,
          )
          .join('');
    return `<span class="hint">${escape(cardOf(pending.code).name)} — ${left ? '하나 고르기' + (rule.each ? ' (남은 ' + left + '번)' : '') : '다 골랐어요'}</span>${buttons}`;
  }

  /* 12-09 23:00 망령 「폭로 … 작업해보고」: 폭로가 연 판정(「실패하면 …」)은 카드가 말한 것을 한 단추로 받는다. 받으면 흐려진다. */
  function failEffectsButton(table, short) {
    const test = table.test;
    const tokenRules = rules().tokenFailRules(table);
    const takes = (test.onFail || [])
      .map((rule) => (rule.take === 'damage' ? '피해 ' : '공포 ') + rules().failRuleCount(rule, short))
      .concat(tokenRules.filter((rule) => rule.take).map((rule) => (rule.take === 'damage' ? '피해 ' : '공포 ') + rule.count));
    const drops = tokenRules
      .filter((rule) => rule.dropClues)
      .map((rule) => '단서 ' + rule.dropClues + ' 장소에 ' + (test.failTaken ? '놓음' : '놓기'));
    /* 12-21: 무엇을 하는지 적는다(「경보 +1」 · 「변이 +1 …」 — 구문 줄의 일 그대로). */
    const dos = rules()
      .tokenDoRules(table, '실패', table.drawn || [])
      .map((rule) => tokenDoWords(rule.line) + (test.failTaken ? ' 함' : ' 하기'));
    const parts = (takes.length ? [takes.join(' · ') + (test.failTaken ? ' 받음' : ' 받기')] : []).concat(
      drops,
      dos,
      test.onFailThreat ? ['위협 영역에 ' + (test.failTaken ? '놓음' : '놓기')] : [],
    );
    const finds = tokenRules
      .filter((rule) => rule.find)
      .map(
        (rule) =>
          `<button data-do="encFindFor" data-id="${escape(rule.find)}">기호 토큰 — ${escape(encounterFindLabel(table, rule.find))} 찾아 뽑기</button>`,
      )
      .join('');
    if (!parts.length) {
      return finds;
    }
    const label = escape(test.source ? cardOf(test.source).name : '기호 토큰') + ' — ' + parts.join(' · ');
    return `<button data-do="outcome" data-id="failEffects"${test.failTaken ? ' disabled' : ''}>${label}</button>` + finds;
  }

  /* 짧은 일은 그대로, 조건 · 고르기가 든 긴 줄은 「토큰에 적힌 일」로(글은 판정 띠의 토큰 줄에 있다). */
  function tokenDoWords(line) {
    const words = line.split(': ').slice(1).join(': ').replace(/^일 /, '');
    return /[:{|;]/.test(words) ? '토큰에 적힌 일' : words;
  }

  /* 찾아 뽑기의 대상 글(이름은 조우 덱 · 버린 더미에 있는 카드의 한국어 이름으로). */
  function encounterFindLabel(table, find) {
    return MKH.auto.findLabel(find, table.enc.deck.concat(table.enc.discard));
  }

  /* 12-14 망령 「테스트 플레이 진행하면서 … 불편한 점 없는지」: 조사에 성공하고 「단서 1 발견」 대신 머리의 「판정 끝내기」를 누르면 단서 없이 조용히 끝났다 —
     성공해서 넣을 결과가 있을 때는 머리 단추를 「결과 없이 끝내기」로 바꿔 고를 것을 보이게 한다. */
  /* 판정 종류 → 성공했을 때의 결과 단추 [결과 이름(state.js applyOutcome), 단추 글 — 양을 받는 함수]. */
  const SUCCESS_OUTCOMES = {
    investigate: ['clue', (amount) => '단서 ' + amount + ' 발견'],
    fight: ['hit', (amount) => '피해 ' + amount],
    evade: ['evade', () => '회피 처리'],
  };

  function testEndButton(table, result) {
    const pending = result.drawn && result.success && SUCCESS_OUTCOMES[table.test.kind] && !table.test.outcomeDone && rules().autoOn(table);
    return pending
      ? '<button class="ghost mini" data-do="testEndBare" title="단서 · 피해 · 회피를 넣지 않고 판정을 끝내요">결과 없이 끝내기</button>' +
          `<button data-do="testEnd" title="성공한 결과를 넣고 판정을 끝내요">${offerWords(table, SUCCESS_OUTCOMES[table.test.kind], rules().testAmount(table))} · 끝내기</button>`
      : '<button class="ghost mini" data-do="testEnd">판정 끝내기</button>';
  }

  function outcomeButtons(table, result) {
    const kind = table.test.kind;
    if (!result.drawn || !result.success) {
      return shortfallButtons(table, result);
    }
    if (table.test.noOutcome) {
      return '';
    }
    const amount = rules().testAmount(table);
    const offer = SUCCESS_OUTCOMES[kind];
    if (!offer) {
      return '';
    }
    /* 추가 피해 · 추가 단서: 넣을 양을 − + (값 적기)로 고친 뒤 단추를 누른다. 회피는 양이 없다. */
    const adjust = kind === 'evade' ? '' : counter('testAmount', amount, kind === 'fight' ? '피해량' : '단서 수');
    return `${adjust}<button data-do="outcome" data-id="${offer[0]}">${offerWords(table, offer, amount)}</button>${exposeButtons(table)}`;
  }

  /* 표적이 은폐 카드면 「피해 1 · 회피 처리」가 아니라 드러내기. */
  function offerWords(table, offer, amount) {
    const aim = rules().aimOf(table, table.test.target);
    return aim && aim.kind === '은폐' ? '은폐 카드 드러내기' : offer[1](amount);
  }

  /* 조사에 성공하면 단서 대신 은폐 카드를 드러낼 수 있다(그림자 속 장소면 둘레의 칸마다). */
  function exposeButtons(table) {
    const { kind, target } = table.test;
    const place = kind === 'investigate' && rules().placeOf(table, target);
    const spots = place ? rules().exposeSpots(table, place) : [];
    return spots
      .map((cell) => {
        const side = cell ? ' (' + rules().cellSide(place, cell) + ')' : '';
        return `<button class="ghost" data-do="outcome" data-id="expose${cell ? ':' + escape(cell) : ''}">단서 대신 은폐 카드 드러내기${side}</button>`;
      })
      .join('');
  }

  function tokenNotes(table) {
    return table.drawn
      .map((token) => rules().tokenEffect(table, token))
      .filter(Boolean)
      .map((line) => `<p class="tokennote">${markup(line)}</p>`)
      .join('');
  }

  /* 뽑은 토큰을 무르고 다시 뽑게 하는 카드(구문 「다시 뽑기」)가 있으면 그 카드 이름으로 단추를 낸다. */
  function redrawButtons(table) {
    return rules()
      .redrawSources(table)
      .map((code) => `<button class="ghost mini" data-do="tokenRedraw" data-id="${escape(code)}">다시 뽑기 — ${escape(cardOf(code).name)}</button>`)
      .join('');
  }

  /* 17:08 망령 「조사랑 전투는 아이콘이 저렇게 있으면 안되지 않아? 조사/전투/회피 는 따로 만들어」: 판정 띠의 종류 딱지를 두 줄로 —
     「행동」 줄 = 조사 · 전투 · 회피(행동 기호 — ACT_ICONS), 「능력」 줄 = 의지 · 지식 · 힘 · 민첩(능력 기호).
     행동 판정 중이면 능력 줄은 그 행동에 쓰는 능력(질풍각 · 쭈그러뜨리기처럼 카드가 「… 대신 …」이라 하면 바꾼다 — 12-09 「회합」 2인 시험, 기본이 아니면 딱지에 표시),
     능력 판정 중이면 능력 줄은 그 능력 판정으로 바꾸기. 전투 · 회피는 적이 있어야 해서 적 카드에서 시작한 판정에서만 누른다. */
  const ACT_KINDS = ['investigate', 'fight', 'evade'];
  const SKILL_KINDS = ['willpower', 'intellect', 'combat', 'agility'];
  /* 선으로 그리는 행동 기호(24 칸): 돋보기 · 엇갈린 칼 · 비켜 가는 화살표. */
  const ACT_ICONS = {
    investigate: '<circle cx="10" cy="10" r="6"/><path d="M14.5 14.5L20 20"/>',
    fight: '<path d="M4 4l12 12M20 4L8 16M13 17l4-4M7 13l4 4M16 16l4 4M8 16l-4 4"/>',
    evade: '<path d="M4 19c5 0 5-12 11-12h5M17 4l3 3-3 3M3 11h4M3 15h3"/>',
  };

  function actIcon(kind) {
    return `<svg class="acticon" viewBox="0 0 24 24" aria-hidden="true">${ACT_ICONS[kind]}</svg>`;
  }

  function actKindChip(table, seat, kind) {
    const test = table.test;
    const needsFoe = kind !== 'investigate';
    const usable = needsFoe ? rules().testFoes(table, seat).concat(rules().aimsAt(table, seat)).length > 0 : Boolean(seat.at);
    const why = needsFoe ? '같은 장소에 있거나 교전한 적이 없어요' : '장소에 서 있어야 조사해요';
    return (
      `<button class="testkind act${kind === test.kind ? ' on' : ''}" data-do="testKind" data-id="${kind}"${usable ? '' : ` disabled title="${why}"`}>` +
      `${actIcon(kind)}${rules().TEST_KINDS[kind][0]}</button>`
    );
  }

  function skillKindChip(table, skill) {
    const test = table.test;
    const [, usual, usesAction] = rules().TEST_KINDS[test.kind];
    const name = MKH.text.ICONS[skill];
    if (usesAction) {
      const swapped = skill === test.skill && skill !== usual;
      const title = skill === usual ? `${name} — 이 행동의 기본 능력` : `${name}로 판정(카드가 「… 대신 …」이라 할 때)`;
      return `<button class="testkind${skill === test.skill ? ' on' : ''}${swapped ? ' swapped' : ''}" data-do="testSkill" data-id="${skill}" title="${title}">${skillIcon(skill)}${name}</button>`;
    }
    return `<button class="testkind${skill === test.kind ? ' on' : ''}" data-do="testKind" data-id="${skill}" title="${name} 판정">${skillIcon(skill)}${name}</button>`;
  }

  function testKindsHtml(table, seat) {
    const acts = ACT_KINDS.map((kind) => actKindChip(table, seat, kind)).join('');
    const skills = SKILL_KINDS.map((skill) => skillKindChip(table, skill)).join('');
    return `<div class="testkinds acts"><small>행동</small>${acts}</div><div class="testkinds skills"><small>능력</small>${skills}</div>`;
  }

  /* 대상 고르기 창의 타일 하나(12-10 00:44 망령 「대상창은 이미지도 띄워주고」). 적: 카드 그림 · 피해 / 체력 · 교전 상대. 조사자: 초상 · 지금 피해 · 공포와 고르면 되는 일. */
  function meterHtml(label, value, limit, tone) {
    const width = limit ? Math.min(100, Math.round((value / limit) * 100)) : 0;
    return `<span class="hpmeter ${tone}"><i style="width:${width}%"></i><em>${escape(label)} ${value}${limit ? ' / ' + limit : ''}</em></span>`;
  }

  function enemyTileHtml(table, action, item) {
    const enemy = table.enemies.find((other) => other.uid === item.enemy);
    const card = cardOf(enemy.code);
    const engaged = table.seats[enemy.engaged];
    const notes = [engaged ? '교전: ' + engaged.name : '교전 없음', enemy.exhausted ? '소진' : ''].filter(Boolean).join(' · ');
    return (
      `<button class="targettile" data-do="${action}" data-id="${escape(item.id)}"><span class="targetart" data-code="${escape(enemy.code)}">${MKH.locmap.sprite(enemy.code)}</span>` +
      `<b>${escape(card.name)}</b>${meterHtml('피해', enemy.damage, rules().enemyHealth(table, card, enemy), 'damage')}<small>${escape(notes)}</small></button>`
    );
  }

  const TAKE_LABELS = { damage: '피해', horror: '공포' };

  /* 조사자 타일은 한 사람에 하나 — 고를 수 있는 일(피해 치유 · 공포 치유)이 그 안의 단추로 들어간다. */
  function seatTileHtml(table, action, seatId, items) {
    const seat = table.seats[seatId];
    const picks = items.map(
      (item) =>
        `<button class="targetdoes ${item.take}" data-do="${action}" data-id="${escape(item.id)}">${TAKE_LABELS[item.take]} ${seat[item.take]} → ${seat[item.take] - item.count}</button>`,
    );
    return (
      `<div class="targettile seat">${faceHtml(seat, 'big')}<b>${escape(seat.name)}</b>` +
      meterHtml('피해', seat.damage, rules().seatStat(seat, 'health'), 'damage') +
      meterHtml('공포', seat.horror, rules().seatStat(seat, 'sanity'), 'horror') +
      `<div class="targetpicks">${picks.join('')}</div></div>`
    );
  }

  /* 12-10 00:58 망령 「장소 · 조사자 고르기 같은 다른 고르기 창도 그림 타일로」: 조사자를 고르는 타일(초상 · 피해 · 공포 · 있는 장소)과 장소를 고르는 타일(장소 그림 · 단서 · 거기 있는 조사자). */
  function whoTileHtml(table, action, item) {
    const seat = table.seats[item.who];
    const place = rules().placeOf(table, seat.at);
    return (
      `<button class="targettile" data-do="${action}" data-id="${escape(item.id)}">${faceHtml(seat, 'big')}<b>${escape(seat.name)}</b>` +
      meterHtml('피해', seat.damage, rules().seatStat(seat, 'health'), 'damage') +
      meterHtml('공포', seat.horror, rules().seatStat(seat, 'sanity'), 'horror') +
      (item.does
        ? `<small class="targetnote">${escape(item.does)}</small></button>`
        : `<small>${escape(place ? MKH.data.placeName(place) : '장소 없음')}</small></button>`)
    );
  }

  function placeTileHtml(table, action, item) {
    const place = rules().placeOf(table, item.place);
    const here = rules()
      .seatList(table)
      .filter((seat) => seat.at === place.uid)
      .map((seat) => seat.name);
    const notes = ['단서 ' + (place.clues || 0)].concat(here.length ? ['조사자: ' + here.join(', ')] : []).join(' · ');
    const back = Boolean(place.revealed && MKH.locmap.hasBack(place.code));
    return (
      `<button class="targettile" data-do="${action}" data-id="${escape(item.id)}"><span class="targetart" data-code="${escape(place.code)}">${MKH.locmap.sprite(place.code, { back, label: MKH.data.placeName(place) })}</span>` +
      `<b>${escape(MKH.data.placeName(place))}</b><small>${escape(notes)}</small></button>`
    );
  }

  /* 12-10 00:58 망령 「자산이 대신 받는 피해 나누기」: 피해 나누기 창 — 왼쪽에 조사자(지금 피해 · 공포), 오른쪽에 체력 · 정신력이 있는 자산 타일.
     자산마다 「피해 1 받기」 · 「공포 1 받기」(받을 수 없으면 흐림)와 되돌리는 − 단추. 다 찬 자산은 「쓰러짐」 딱지와 「버리기」. */
  function soakPickHtml(table, seat, item, kind) {
    const limit = rules().soakLimit(item, kind);
    if (!limit || !rules().soakAllows(table, seat, item, kind)) {
      return '';
    }
    const held = item[kind] || 0;
    const id = escape(item.uid + ':' + kind);
    const canTake = seat[kind] > 0 && held < limit;
    return (
      `<div class="soakrow">${meterHtml(TAKE_LABELS[kind], held, limit, kind)}` +
      `<button class="ghost mini" data-do="soakMove" data-id="${id}" data-by="-1"${held ? '' : ' disabled'} title="되돌리기">−</button>` +
      `<button class="targetdoes ${kind}" data-do="soakMove" data-id="${id}" data-by="1"${canTake ? '' : ' disabled'}>${TAKE_LABELS[kind]} 1 받기</button></div>`
    );
  }

  function soakTileHtml(table, seat, item) {
    const full = rules().soakFull(item);
    const owner = rules()
      .seatList(table)
      .find((other) => other.play.includes(item));
    const whose = owner && owner.id !== seat.id ? `<small>${escape(owner.name)}의 자산 — 대신 받기</small>` : '';
    return (
      `<div class="targettile seat soak${full ? ' full' : ''}"><span class="targetart" data-code="${escape(item.code)}">${MKH.locmap.sprite(item.code)}</span>` +
      `<b>${escape(cardOf(item.code).name)}</b>${whose}${soakPickHtml(table, seat, item, 'damage')}${soakPickHtml(table, seat, item, 'horror')}` +
      (full ? `<button class="soakdrop" data-do="soakDiscard" data-id="${escape(item.uid)}">쓰러짐 — 버리기</button>` : '') +
      '</div>'
    );
  }

  function soakHtml(table, seat) {
    const who =
      `<div class="targettile seat">${faceHtml(seat, 'big')}<b>${escape(seat.name)}</b>` +
      meterHtml('피해', seat.damage, rules().seatStat(seat, 'health'), 'damage') +
      meterHtml('공포', seat.horror, rules().seatStat(seat, 'sanity'), 'horror') +
      '<small>여기 쌓인 것을 자산이 대신 받아요</small></div>';
    const tiles = rules()
      .soakItems(seat, table)
      .map((item) => soakTileHtml(table, seat, item));
    return `<div class="targetgrid">${who}${tiles.join('')}</div>`;
  }

  /* 12-23 00:31 나누기 창(도합 치유 · 피해와 공포 옮기기): 줄마다 카드 그림 · 지금 수(누른 만큼 바뀐 모습) · 단추.
     옮기기는 가운데 카드(hub)를 위에 붙여 두고, 줄의 ◀ 는 위 카드로 · ▶ 는 그 줄의 카드로. */
  function woundArtHtml(table, spot) {
    return spot.seat
      ? faceHtml(table.seats[spot.id], 'big')
      : `<span class="targetart" data-code="${escape(spot.code)}">${MKH.locmap.sprite(spot.code)}</span>`;
  }

  function woundMeterHtml(cell) {
    const by = cell.by ? `<i class="woundby">${cell.by > 0 ? '+' : '−'}${Math.abs(cell.by)}</i>` : '';
    return `<span class="woundmeter">${meterHtml(TAKE_LABELS[cell.kind], cell.held, cell.limit, cell.kind)}${by}</span>`;
  }

  function woundStepHtml(row, cell, by, label, title) {
    const can = by > 0 ? cell.plus : cell.minus;
    return `<button class="targetdoes ${cell.kind}" data-do="woundStep" data-id="${escape(row.id + '|' + cell.kind)}" data-by="${by}"${can ? '' : ' disabled'} title="${escape(title)}">${label}</button>`;
  }

  function woundCellHtml(board, row, cell) {
    const word = TAKE_LABELS[cell.kind] + ' 1';
    const [back, on] = board.mode === 'heal' ? [word + ' 치유 무르기', word + ' 치유'] : [word + ' → ' + board.hub.name, word + ' → ' + row.name];
    const [backLabel, onLabel] = board.mode === 'heal' ? ['−', '치유'] : ['◀', '▶'];
    return `<div class="woundcell">${woundStepHtml(row, cell, -1, backLabel, back)}${woundMeterHtml(cell)}${woundStepHtml(row, cell, 1, onLabel, on)}</div>`;
  }

  function woundRowHtml(table, board, row) {
    const owner = row.seat ? '' : `<small>${escape(table.seats[row.owner].name)}의 자산</small>`;
    const cells = row.cells.map((cell) => woundCellHtml(board, row, cell)).join('');
    return `<div class="woundrow">${woundArtHtml(table, row)}<div class="woundmain"><b>${escape(row.name)}</b>${owner}${cells}</div></div>`;
  }

  function woundHubHtml(table, board) {
    const { hub, hubs } = board;
    const pick =
      hubs.length > 1
        ? `<div class="bar woundhubs"><span class="hint">받을 카드</span>${hubs
            .map(
              (spot) =>
                `<button class="mini${spot.id === hub.id ? '' : ' ghost'}" data-do="woundHub" data-id="${escape(spot.id)}">${escape(spot.name)}</button>`,
            )
            .join('')}</div>`
        : '';
    return `${pick}<div class="woundrow woundhub">${woundArtHtml(table, hub)}<div class="woundmain"><b>${escape(hub.name)}</b>${hub.cells.map(woundMeterHtml).join('')}</div></div>`;
  }

  function woundsHtml(table, board) {
    const hub = board.hub ? woundHubHtml(table, board) : '';
    return `<div class="wounds">${hub}${board.rows.map((row) => woundRowHtml(table, board, row)).join('')}</div>`;
  }

  /* 플레이 영역 카드 위의 딱지: 그 자산이 대신 받은 피해 · 공포. */
  function soakBadge(item) {
    const parts = Object.keys(TAKE_LABELS)
      .filter((kind) => item[kind])
      .map((kind) => `<i class="${kind}">${item[kind]}</i>`);
    return parts.length ? `<span class="soakbadge">${parts.join('')}</span>` : '';
  }

  /* 조사자 불러오기의 시트 타일(12-10 01:20): 초상 · 시트 이름 · 조사자 카드 이름 · 경험치 · 외상 · 앉아 있는지. */
  function sheetTileHtml(table, action, item) {
    const sheet = item.sheet;
    const investigator = cardOf(sheet.investigator);
    const art = sheet.portrait || investigator.portrait || '';
    const style = art ? ` style="background-image:url('${escape(encodeURI(art))}')"` : '';
    const faction = escape(investigator.faction_code || 'neutral');
    const notes = ['경험치 ' + (sheet.xp || 0), sheet.physical ? '육체 외상 ' + sheet.physical : '', sheet.mental ? '정신 외상 ' + sheet.mental : '']
      .filter(Boolean)
      .join(' · ');
    const seated = table.seats[sheet.id] ? '<small class="targetdoes seated">앉아 있음 — 누르면 다시 펴기</small>' : '';
    return (
      `<button class="targettile" data-do="${action}" data-id="${escape(item.id)}"><span class="face big f-${faction}"${style}>${art ? '' : escape(MKH.ui.initialOf(sheet.name || investigator.name))}</span>` +
      `<b>${escape(sheet.name || investigator.name)}</b><small>${escape(investigator.name)}</small><small>${escape(notes)}</small>${seated}</button>`
    );
  }

  /* 타일 종류 → 그리는 함수. 후보의 칸 이름(enemy · who · place)으로 고른다. 조사자 치유(seat)는 한 사람에 하나로 묶고, 글만 있는 후보(plain — 「교전 해제」 · 「판 밖」)는 아래 줄의 단추로. */
  /* 플레이 영역의 자산 타일(붙일 자산 고르기 — 12-15 16:13): 카드 그림 · 이름 · 누구의 자산인지. */
  function cardTileHtml(table, action, item) {
    const seat = table.seats[item.owner];
    return (
      `<button class="targettile" data-do="${action}" data-id="${escape(item.id)}"><span class="targetart" data-code="${escape(item.card)}">${MKH.locmap.sprite(item.card)}</span>` +
      `<b>${escape(cardOf(item.card).name)}</b><small>${escape(item.note || (seat ? seat.name + '의 자산' : ''))}</small></button>`
    );
  }

  const TARGET_TILES = { enemy: enemyTileHtml, aim: aimTileHtml, who: whoTileHtml, place: placeTileHtml, sheet: sheetTileHtml, card: cardTileHtml };

  /* 후보가 이보다 많으면 타일을 작게(장소 9곳 같은 것 — 창이 너무 길어지지 않게). */
  const COMPACT_TILES = 6;

  function targetTilesHtml(table, action, items) {
    const tiles = items.flatMap((item) =>
      Object.keys(TARGET_TILES)
        .filter((kind) => item[kind])
        .map((kind) => TARGET_TILES[kind](table, action, item)),
    );
    const seatIds = Array.from(new Set(items.filter((item) => item.seat).map((item) => item.seat)));
    const seats = seatIds.map((seatId) =>
      seatTileHtml(
        table,
        action,
        seatId,
        items.filter((item) => item.seat === seatId),
      ),
    );
    const plain = items
      .filter((item) => item.plain)
      .map((item) => `<button class="ghost" data-do="${action}" data-id="${escape(item.id)}">${escape(item.plain)}</button>`);
    const all = tiles.concat(seats);
    const compact = all.length > COMPACT_TILES ? ' compact' : '';
    return `<div class="targetgrid${compact}">${all.join('')}</div>` + (plain.length ? `<div class="bar targetplain">${plain.join('')}</div>` : '');
  }

  /* 12-15 15:17 망령(판정 종류 창 그림) 「판정창 저것도 아이콘이랑 이미지 띄워서 다듬을 수 있잖아」: 「판정」 창 —
     위는 능력 판정 넷(능력치 기호 · 지금 수치 — 행동을 안 쓴다), 아래는 지금 장소(그림 · 장막 · 단서 — 조사)와 그 장소 · 교전 중인 적(그림 · 체력 · 전투 · 회피와 난이도).
     누르면 testMenuGo(data-id 판정 종류 · data-target 대상 uid). */
  function testVsHtml(skill, mine, label, difficulty) {
    return `<span class="testvs">${skillIcon(skill)}<b>${mine}</b><i>vs</i><em>${label ? label + ' ' : ''}${difficulty}</em></span>`;
  }

  function testSkillTilesHtml(seat) {
    return SKILL_LABELS.map(
      ([key, label]) =>
        `<button class="testpick s-${key}" data-do="testMenuGo" data-id="${key}">${skillIcon(key)}<b>${rules().seatStat(seat, key, key)}</b><small>${label} 판정</small></button>`,
    ).join('');
  }

  function investigateTileHtml(table, seat, place) {
    const back = Boolean(place.revealed && MKH.locmap.hasBack(place.code));
    const shroud = rules().testDifficulty(table, 'investigate', place.uid);
    return (
      `<button class="testtile" data-do="testMenuGo" data-id="investigate" data-target="${escape(place.uid)}">` +
      `<span class="testart" data-code="${escape(place.code)}">${MKH.locmap.sprite(place.code, { back, label: MKH.data.placeName(place) })}</span>` +
      `<span class="testinfo"><b>지금 장소 조사</b><small>${escape(MKH.data.placeName(place))}</small>` +
      `${testVsHtml('intellect', rules().seatStat(seat, 'intellect', 'investigate'), '장막', shroud)}<small>남은 단서 ${place.clues || 0}</small></span></button>`
    );
  }

  function foeTestTileHtml(table, seat, enemy) {
    const card = cardOf(enemy.code);
    const go = (kind, skill, label) =>
      `<button class="testgo" data-do="testMenuGo" data-id="${kind}" data-target="${escape(enemy.uid)}"><span>${label}</span>` +
      `${testVsHtml(skill, rules().seatStat(seat, skill, kind), '', rules().testDifficulty(table, kind, enemy.uid))}</button>`;
    const engaged = enemy.engaged === seat.id ? '<small class="testtag">교전 중</small>' : '';
    const evade = rules().canEvade(seat, enemy) ? go('evade', 'agility', '회피') : '<small class="testtag">회피는 나와 교전한 뒤에</small>';
    return (
      `<div class="testtile foe"><span class="testart" data-code="${escape(enemy.code)}">${MKH.locmap.sprite(enemy.code)}</span>` +
      `<span class="testinfo"><b>${escape(card.name)}</b>${engaged}${meterHtml('피해', enemy.damage || 0, rules().enemyHealth(table, card, enemy), 'damage')}` +
      `${go('fight', 'combat', '전투')}${evade}${engageGoHtml(table, seat, enemy)}</span></div>`
    );
  }

  /* 12-23 00:57 망령 「교전 행동 메뉴가 없음」: 판정은 아니지만 행동을 고르는 자리가 여기라 전투 · 회피 옆에(나와 교전하지 않은 적만). */
  function engageGoHtml(table, seat, enemy) {
    return rules().engageTargets(table, seat).includes(enemy)
      ? `<button class="testgo" data-do="engageAct" data-id="${escape(enemy.uid)}"><span>교전</span><small>판정 없이</small></button>`
      : '';
  }

  /* 12-23 망령 「손으로 남은거 못해본 것 다 해봐」: 은폐 카드 · 공격할 수 있는 장소(안개 수정탑)도 적처럼 바로 겨눈다 — 난이도는 그 장소의 장막값. */
  function aimArtHtml(aim) {
    return aim.code ? MKH.locmap.sprite(aim.code) : '<span class="sprite aimback" aria-hidden="true">?</span>';
  }

  function aimMeterHtml(table, aim) {
    const place = rules().aimOf(table, aim.uid).place;
    return aim.code
      ? meterHtml('피해', place.hurt || 0, rules().markHealth(table, place), 'damage')
      : '<small class="testtag">성공하면 드러내요</small>';
  }

  function aimTestTileHtml(table, seat, aim) {
    const words = { fight: ['combat', '전투'], evade: ['agility', '회피'] };
    const goes = aim.acts.map(
      (kind) =>
        `<button class="testgo" data-do="testMenuGo" data-id="${kind}" data-target="${escape(aim.uid)}"><span>${words[kind][1]}</span>` +
        `${testVsHtml(words[kind][0], rules().seatStat(seat, words[kind][0], kind), '', rules().testDifficulty(table, kind, aim.uid, seat))}</button>`,
    );
    return (
      `<div class="testtile foe"><span class="testart">${aimArtHtml(aim)}</span>` +
      `<span class="testinfo"><b>${escape(aim.name)}</b>${aimMeterHtml(table, aim)}${goes.join('')}</span></div>`
    );
  }

  function aimTileHtml(table, action, item) {
    const seat = rules()
      .seatList(table)
      .find((one) =>
        rules()
          .aimsAt(table, one)
          .some((aim) => aim.uid === item.aim),
      );
    const aim = rules()
      .aimsAt(table, seat)
      .find((one) => one.uid === item.aim);
    return (
      `<button class="targettile" data-do="${action}" data-id="${escape(item.id)}"><span class="targetart">${aimArtHtml(aim)}</span>` +
      `<b>${escape(aim.name)}</b>${aimMeterHtml(table, aim)}</button>`
    );
  }

  function testMenuHtml(table, seat) {
    const place = seat.at ? rules().placeOf(table, seat.at) : null;
    const foes = rules().testFoes(table, seat);
    const tiles = (place ? [investigateTileHtml(table, seat, place)] : []).concat(
      foes.map((enemy) => foeTestTileHtml(table, seat, enemy)),
      rules()
        .aimsAt(table, seat)
        .map((aim) => aimTestTileHtml(table, seat, aim)),
    );
    return (
      `<div class="testmenuhead">${faceHtml(seat, 'big')}<div><b>${escape(seat.name)}</b><small>남은 행동 ${seat.actions}` +
      `${place ? ' · ' + escape(MKH.data.placeName(place)) : ''}</small></div></div>` +
      `<p class="testsect">능력 판정 <small>행동을 쓰지 않아요 · 난이도는 판정 띠에서</small></p><div class="testpicks">${testSkillTilesHtml(seat)}</div>` +
      `<p class="testsect">조사 · 전투 · 회피 · 교전 <small>행동 1</small></p>` +
      `<div class="testtiles">${tiles.join('') || '<p class="hint">판에 선 장소가 없어요. 장소에 서면 조사 · 그 장소의 적이 여기 떠요.</p>'}</div>`
    );
  }

  /* 지금 판정에 쓸 수 있는 카드 단추(재능 카드의 「자원 1: +1」)를 판정 띠에서 바로 누르게. 조건(자원)이 모자라면 흐리게 — 까닭을 옆에 적는다(12-17 02:34). */
  function boostButtonsHtml(table) {
    const buttons = rules()
      .testButtons(table)
      .map(
        (item) =>
          `<button class="ghost mini" data-do="bandButton" data-id="${escape(item.id)}" data-seat="${escape(item.seat)}" data-by="${item.index}"${item.ready ? '' : ` disabled title="${escape(item.why)}"`}>${escape(item.name)} — ${escape(item.label)}</button>` +
          (item.ready ? '' : `<small class="why">${escape(item.why)}</small>`),
      );
    return buttons.length ? `<div class="bar boosts"><small>카드 능력</small>${buttons.join('')}</div>` : '';
  }

  /* 늘 붙는 수치(구문 「능력치: …」 — 돋보기 · 순찰 경찰)가 판정 능력치에 들어 있으면 그 몫을 작게 적는다. */
  function cardBonusNote(result) {
    if (!result.fromCards) {
      return '';
    }
    return `<i class="cardbonus">카드 ${result.fromCards > 0 ? '+' : ''}${result.fromCards}</i>`;
  }

  /* 12-14 망령 「1 다 하고」(손 줄을 탁자 맨 끝으로 내리면서 판정 띠와 멀어졌다): 판정 중이고 매트에 보이는 조사자가 판정하는 사람이면
     판정 띠 안에 그 손 카드를 한 줄 더 보인다 — 끌어 올리거나 눌러서 올린다(손 줄과 같은 동작 · 움직임은 손 줄 쪽만). handSeat 이 없으면 없다. */
  function testHandHtml(table, handSeat) {
    if (!handSeat) {
      return '';
    }
    return `<div class="testhand"><small>손 카드 — 끌어서 이 띠에 놓거나 눌러서 올려요</small>${handHtml(table, handSeat, true, false)}</div>`;
  }

  /* 16:59 망령 「카드 판정 패널에 드래그 하면 커밋 예정으로 올리고. 남들도 다른 사람 판정창 보고 커밋 던져줄 수 있게」: 판정 띠 안에 올린 카드 줄 —
     판정하는 조사자의 카드(누르면 내림)와 남이 올린 카드(주인 얼굴 딱지, 누르면 주인의 손으로). 손 카드를 이 띠에 끌어 놓으면 누구든 올린다(table.js commitFromHand). */
  function testCommitsHtml(table) {
    const test = table.test;
    const tester = table.seats[test.seat];
    const own = test.committed.map((handIndex) => cardHtml(tester.hand[handIndex], { action: 'commitToggle', id: String(handIndex) }));
    const others = (test.assist || []).map((item, index) => {
      const owner = table.seats[item.seat];
      return cardHtml(item.code, { action: 'assistReturn', id: String(index), badge: owner ? faceHtml(owner, 'commitby') : '' });
    });
    const cards = own.concat(others);
    return (
      `<div class="testcommits" data-drop="test"><small>올린 카드</small>` +
      (cards.length
        ? `<span class="commitcards">${cards.join('')}</span>`
        : '<span class="hint">손 카드를 여기로 끌어 놓으면 올라가요 — 다른 조사자도 올릴 수 있어요.</span>') +
      '</div>' +
      testSpendHtml(table) +
      testSealsHtml(table) +
      sealUseHtml(table)
    );
  }

  /* 12-22 22:10 망령 「'끈기'에 토큰 봉인 기능 여전히 없음」: 올린 카드에 봉인한 토큰(누르면 주머니로)과 「토큰 봉인…」. 봉인하는 카드이거나 손으로 봉인해 둔 카드만. */
  function testSealsHtml(table) {
    return rules()
      .committedCards(table)
      .map(([seat, code]) => ({ seat, code, ref: 'commit:' + seat.id + '|' + code }))
      .map((one) => Object.assign(one, { rule: MKH.auto.commitSeal(one.code), sealed: (rules().thingAt(table, one.ref) || {}).sealed || [] }))
      .filter(({ rule, sealed }) => rule || sealed.length)
      .map(
        ({ code, ref, rule, sealed }) =>
          `<p class="testspend sealline"><small>「${escape(cardOf(code).name)}」 봉인${rule ? ' ' + sealed.length + '/' + rule.max : ''}</small> ` +
          sealed.map((token, index) => sealedPick(ref, token, index)).join('') +
          `<button class="mini" data-do="sealOpen" data-id="${escape(ref)}">토큰 봉인…</button></p>`,
      )
      .join('');
  }

  /* 봉인을 풀어 판정에 쓰는 토큰: 판정하는 조사자와 같은 장소의 「봉인 풀어 쓰기」 카드 · 조사자에게 봉인된 토큰. */
  function sealUseHtml(table) {
    const rows = rules().sealsToSpend(table);
    const chips = rows.map(
      ({ ref, index, token, where }) =>
        `<button class="ghost mini" data-do="sealSpend" data-id="${escape(ref)}" data-by="${index}" title="${escape(where)}의 봉인을 풀어 이 판정에 쓰기">${tokenChip(token)} ${escape(where)}</button>`,
    );
    return chips.length ? `<p class="testspend sealline"><small>봉인 풀어 판정에 쓰기</small> ${chips.join('')}</p>` : '';
  }

  /* 12-19 「잘 봐!」 · 힘의 격류: 올린 카드에 더 치르는 비용 — 0 ~ 최대 단추(누른 수만큼 치르고, 줄이면 돌려준다). */
  function testSpendHtml(table) {
    const rows = rules()
      .committedCards(table)
      .map(([, code]) => code)
      .filter((code, index, list) => MKH.auto.commitSpend(code) && list.indexOf(code) === index)
      .map((code) => {
        const rule = MKH.auto.commitSpend(code);
        const spent = (table.test.spent || {})[code] || 0;
        const chips = Array.from({ length: rule.max + 1 }, (unused, count) => {
          const on = count === spent ? ' on' : '';
          return `<button class="ghost mini${on}" data-do="testSpend" data-id="${escape(code)}" data-by="${count}">${count}</button>`;
        });
        return `<p class="testspend"><small>「${escape(cardOf(code).name)}」 더 치를 ${escape(rule.from)}</small> ${chips.join('')}</p>`;
      });
    return rows.join('');
  }

  /* 접은 판정 띠: 머리 한 줄(누구 · 무슨 판정 · 합 대 난이도 · 결과) + 펴기 · 끝내기. */
  function testFoldedHtml(table, seat, label, result, verdict) {
    return (
      `<section class="rtest folded" data-drop="test"><div class="testhead">${faceHtml(seat)}<b>${escape(seat.name)} · ${label}</b>` +
      `<span class="foldsum">합 <b>${result.fail ? 0 : result.total}</b> 대 ${table.test.difficulty}</span>${verdict}` +
      `<span class="sp"></span><button class="ghost mini" data-do="testFold" title="판정 띠 펴기">▾</button>${testEndButton(table, result)}</div></section>`
    );
  }

  function testHtml(table, picked = -1, handSeat = null, folded = false) {
    const test = table.test;
    if (!test) {
      return '';
    }
    const seat = table.seats[test.seat];
    const result = rules().testResult(table);
    const [label] = rules().TEST_KINDS[test.kind];
    const target = targetName(table, test);
    const source = test.source ? `<span class="hint">「${escape(cardOf(test.source).name)}」</span>` : '';
    const verdict = !result.drawn
      ? ''
      : `<b class="verdict ${result.success ? 'ok' : 'bad'}" data-fx="${result.success ? 'ok' : 'bad'}:${table.drawn.join(',')}">${result.fail ? '자동 실패' : result.success ? '성공' : '실패'}</b>`;
    if (folded) {
      return testFoldedHtml(table, seat, label, result, verdict);
    }
    return (
      `<section class="rtest" data-drop="test"><div class="testhead">${faceHtml(seat)}<b>${escape(seat.name)} · ${label}</b>` +
      `<span class="sp"></span><button class="ghost mini" data-do="testFold" title="판정 띠 접기">▴</button>${testEndButton(table, result)}</div>` +
      (source || target ? `<div class="testmeta">${source}${targetLineHtml(table, target)}</div>` : '') +
      testKindsHtml(table, seat) +
      `<div class="sum"><span class="part"><small>${skillIcon(test.skill)} ${MKH.text.ICONS[test.skill]}</small><b>${result.base}</b>${cardBonusNote(result)}</span>` +
      `<span class="part"><small>올린 카드</small><b>+${result.icons}</b></span>` +
      counter('testMod', test.mod, '보정') +
      `<span class="part"><small>토큰</small><b>${!result.drawn ? '?' : result.fail ? '—' : result.tokenSum}</b></span>` +
      `<span class="part total"><small>합</small><b>${result.fail ? 0 : result.total}</b></span><span class="versus">대</span>` +
      counter('testDifficulty', test.difficulty, '난이도') +
      verdict +
      '</div>' +
      testCommitsHtml(table) +
      `<div class="bar"><button data-do="tokenDraw">토큰 뽑기</button>${result.drawn ? '' : `<span class="odds" title="주머니의 토큰 하나하나로 해 본 어림">성공 확률 <b>${rules().testOdds(table)}%</b></span>`}<div class="drawn">${table.drawn.map((token, index) => drawnChip(token, index, picked)).join('')}</div>${drawnChoiceHtml(picked)}` +
      redrawButtons(table) +
      outcomeButtons(table, result) +
      '</div>' +
      boostButtonsHtml(table) +
      (result.unknown ? '<p class="hint">글에서 숫자를 못 읽은 토큰이 있어요. 「보정」으로 맞춰 주세요.</p>' : '') +
      tokenNotes(table) +
      testHandHtml(table, handSeat) +
      `<p class="hint">${table.drawn.length ? COMMIT_HINT_DRAWN : COMMIT_HINT}</p></section>`
    );
  }

  /* ── 아래: 조사자 현황판 ── */
  /* 주요사건의 파멸: 한계만큼 파멸 토큰 자리를 놓고 쌓인 만큼 밝힌다. 12-09 망령 「파멸 토큰 단서 토큰도 아이콘 있었을 텐데 … 왜 저렇게 무성의하게」. */
  function doomTokens(count, total) {
    return Array.from(
      { length: Math.max(count, total) },
      (unused, index) => `<i class="dtok${index < count ? ' on' : ''}">${glyph('doom')}</i>`,
    ).join('');
  }

  /* 행동 토큰 하나: TTS 의 행동 토큰처럼 역할 색 바탕 + 테 + 역할 기호(기호 글꼴). 12-09 망령 「행동도 원본에 각 역할별로 행동 토큰 있었을 거 아냐」.
     TTS 의 토큰 그림은 유니티 묶음 안에 있어 가져올 수 없다 — 같은 구성(색 · 테 · 기호)으로 그린다. 역할 → 기호 글꼴의 글자. */
  const FACTION_GLYPHS = { guardian: 'f', seeker: 'h', rogue: 'd', mystic: 'g', survivor: 'e', neutral: 'i' };

  function actionToken(faction, on) {
    const key = FACTION_GLYPHS[faction] ? faction : 'neutral';
    return `<span class="atok f-${key}${on ? ' on' : ''}"><i class="aicon" aria-hidden="true">${FACTION_GLYPHS[key]}</i></span>`;
  }

  /* 요약 카드의 작은 막대(피해 · 공포): 기호 + 글 + 받은 만큼 차는 막대. */
  function miniBarHtml(kind, glyphName, label, value, limit) {
    const filled = limit ? Math.min(100, Math.round((value / limit) * 100)) : 0;
    return (
      `<span class="minibar ${kind}">${glyph(glyphName)}<small>${label}</small><span class="minitrack"><i style="width:${filled}%"></i></span>` +
      `<b>${value}<em>/${limit || '?'}</em></b></span>`
    );
  }

  function miniStatHtml(kind, glyphName, label, value) {
    return `<span class="ministat ${kind}">${glyph(glyphName)}<small>${label}</small><b>${value}</b></span>`;
  }

  /* 12-23 시험 방: 신화 · 적 · 정비 단계에도 「지금 턴」 · 금색 「턴 시작하기」가 떠서 지금 누가 할 차례인지 헷갈렸다 — 턴은 조사 단계에만. */
  function turnsNow(table) {
    return rules().PHASES[table.phase] === '조사';
  }

  function turnLabel(table, seat) {
    if (seat.defeated) {
      return seat.defeated === 'resign' ? '후퇴' : '쓰러짐';
    }
    if (seat.atRisk) {
      return '위태 — 피해 나누기';
    }
    if (seat.captured) {
      return '붙잡힘';
    }
    if (!turnsNow(table)) {
      return '';
    }
    return seat.done ? '턴 끝' : seat.id === table.active ? '지금 턴' : '대기';
  }

  /* 조사자 요약 카드 한 장. 12-09 망령 「플레이어 요약 카드가 뭐가 뭔지 전혀 모르겠음. 4인까지 들어가는 것을 상정해서 디자인」:
     수치마다 기호와 글을 같이 달고(피해 · 공포는 막대), 있는 장소 · 손 · 덱 장수까지 한 장에. 넷이 한 줄에 서도록 칸 폭을 나눈다. */
  function seatCard(table, seat, shownId) {
    const card = cardOf(seat.code);
    const place = rules().placeOf(table, seat.at);
    const classes =
      'seatcard f-' +
      escape(card.faction_code || 'neutral') +
      (turnsNow(table) && seat.id === table.active ? ' turn' : '') +
      ((turnsNow(table) && seat.done) || seat.defeated ? ' done' : '') +
      (seat.defeated ? ' defeated' : '') +
      (seat.id === shownId ? ' shown' : '');
    const actionPips = Array.from({ length: Math.max(3, seat.actions) }, (unused, index) => actionToken(card.faction_code, index < seat.actions));
    return (
      `<button class="${classes}" data-do="seatShow" data-id="${escape(seat.id)}" title="눌러서 이 조사자의 매트 보기" data-fx="${escape(hurtKeys(seat))}">` +
      `<span class="sctop">${faceHtml(seat)}<span class="seatname"><b>${escape(seat.name)}</b>` +
      `<small>${table.order.length > 1 && table.order[0] === seat.id ? '대표 · ' : ''}${place ? escape(MKH.data.placeName(place)) : '장소 없음'}</small></span><span class="turntag">${turnLabel(table, seat)}</span>` +
      `<span class="scone" data-do="seatOnePage" data-id="${escape(seat.id)}" title="한 장 보기 — 조사자 카드 · 덱을 한눈에">한 장</span></span>` +
      `<span class="scbars">${miniBarHtml('hp', 'damage', '피해', seat.damage, rules().seatStat(seat, 'health'))}${miniBarHtml('san', 'horror', '공포', seat.horror, rules().seatStat(seat, 'sanity'))}</span>` +
      `<span class="scstats">${miniStatHtml('res', 'resource', '자원', seat.resources)}${miniStatHtml('clu', 'clue', '단서', seat.clues)}` +
      `<span class="ministat act"><small>행동</small><span class="mpips">${actionPips.join('')}</span></span>` +
      `<span class="ministat cards"><small>손</small><b>${seat.hand.length}</b><small>덱</small><b>${seat.deck.length}</b>${sideCountsHtml(seat)}${topCardHtml(seat)}</span></span></button>`
    );
  }

  /* 12-17 03:31 따로 덱(직감 덱 · 영혼 덱)의 장수. */
  function sideCountsHtml(seat) {
    return (
      Object.entries(seat.sideDecks || {})
        .map(
          ([name, codes]) =>
            `<small>${escape(name)}</small><b title="${escape(name === '밑 카드' ? codes.map((code) => cardOf(code).name).join(' · ') : name)}">${codes.length}</b>`,
        )
        .join('') +
      ((seat.keys || []).length ? `<small>열쇠</small><b title="${escape(seat.keys.join(' · '))}">${seat.keys.length}</b>` : '') +
      ((seat.sealed || []).length ? `<small>토큰</small>${sealedHtml(seat)}` : '') +
      (seat.beneath ? `<small>밑</small><b title="${escape(cardOf(seat.beneath).name)}">1</b>` : '') +
      (seat.role ? `<small>역할</small><b>${escape(rules().ROLES[seat.role])}</b>` : '') +
      phaseBoostHtml(seat)
    );
  }

  /* 넓은 화면의 현황판은 좁아서 이 딱지를 숨긴다 — 역할 · 밑 카드 · 열쇠는 매트 머리에도 적는다(덱 위는 덱 더미가 그림으로). */
  function seatMarksHtml(seat) {
    const marks = sideCountsHtml(seat);
    return marks ? `<span class="ministat seatmarks">${marks}</span>` : '';
  }

  /* 12-22 노먼 위더스: 덱 맨 위를 펴 두는 조사자는 그 카드 이름을 조사자 칸에(누구나 본다). */
  function opensTop(seat) {
    return MKH.auto.has(seat.code, 'openTop') && seat.deck.length > 0;
  }

  function topCardHtml(seat) {
    return opensTop(seat) ? `<small>덱 위</small><b data-code="${escape(seat.deck[0])}">${escape(cardOf(seat.deck[0]).name)}</b>` : '';
  }

  /* 12-19 백과사전: 이번 단계 동안 붙은 능력치. */
  function phaseBoostHtml(seat) {
    return Object.entries(seat.phaseMods || {})
      .map(([skill, by]) => `<small>${escape(MKH.text.ICONS[skill] || skill)}</small><b title="이번 단계 동안">+${by}</b>`)
      .join('');
  }

  /* 피격 움직임의 열쇠(room/fx.js): 피해 · 공포 수치가 오르면 그 자리 카드가 흔들리고 숫자가 뜬다. */
  function hurtKeys(seat) {
    return `hurt:${seat.id}=${seat.damage} fear:${seat.id}=${seat.horror}`;
  }

  function seatsHtml(table, shownId) {
    const cards = rules()
      .seatList(table)
      .map((seat) => seatCard(table, seat, shownId));
    return `<section class="rseats">${cards.join('') || '<span class="hint">앉은 조사자가 없어요. 「탁자 메뉴」에서 조사자를 불러와 주세요.</span>'}</section>`;
  }

  /* ── 매트: 한 조사자의 머리칸 · 행동 줄 · 슬롯별 플레이 영역 · 위협 영역 · 손 · 덱 · 버린 더미 ──
     12-09 망령 「플레이어 ui 는 진짜 많이 다듬어야겠다. 특히 플레이 영역은 슬롯 별로 나눠두고 카드를 사용(소진) · 카운터 조작 같은 것도 할 수 있어야지」. */
  /* 카드 한 장 + 그 아래 바로 누르는 단추(소진 · 준비, 토큰 − +). zone = 'play' | 'threat' */
  /* 12-09 09:08 망령 「카운트는 무슨 카운트인지 종류도 명시해야 되고 숫자를 카드 중간에도 띄워둬야 가시성이 좋지」:
     카드에 얹힌 토큰은 종류 이름(탄약 · 충전 · 비밀 … — 구문 「사용:」, 없으면 「토큰」)과 함께 카드 한가운데에 큰 숫자로 띄우고, 아래 − + 줄에도 종류를 적는다.
     종류가 없는 카드는 토큰이 0 이면 숫자를 띄우지 않는다. */
  function tokenBadge(item) {
    const label = MKH.auto.usesLabel(item.code);
    const count = item.tokens || 0;
    if (!label && !count) {
      return '';
    }
    return `<span class="usebadge${count ? '' : ' empty'}"><b>${count}</b><small>${escape(label || '토큰')}</small></span>`;
  }

  /* 12-20 카드 위 파멸(item.doom — 판의 파멸로 센다). */
  function doomBadge(item) {
    return item.doom ? `<span class="usebadge doombadge" title="파멸">${glyph('doom')}<b>${item.doom}</b></span>` : '';
  }

  /* 12-22 22:24 망령 「붙인 카드에 자원을 놓을 방법이 없네」: 붙은 카드 위의 토큰을 딱지에도 — 「자원 2 · 파멸 1」. */
  const LAID_TOKENS = [
    ['res', '자원'],
    ['clues', '단서'],
    ['doom', '파멸'],
    ['tokens', '토큰'],
    ['damage', '피해'],
    ['horror', '공포'],
  ];

  function laidWords(item) {
    return LAID_TOKENS.filter(([key]) => item[key])
      .map(([key, word]) => ((key === 'tokens' && MKH.auto.usesLabel(item.code)) || word) + ' ' + item[key])
      .join(' · ');
  }

  function laidBadge(item) {
    const words = laidWords(item);
    return words ? `<span class="laidtok">${escape(words)}</span>` : '';
  }

  /* 붙은 카드(item.attached — 12-15 16:13 「다른 카드에 부착」): 카드 밑에 이름 딱지 한 줄씩. 누르면 그 카드 창(떼어서 버리기 · 주인의 손으로), 마우스를 올리면 크게 보기. host = 대상 id. */
  function attachedChipsHtml(item, host) {
    const attached = item.attached || [];
    const chips = attached
      .map((entry, index) => ({ entry, index }))
      .filter(({ entry }) => !entry.hidden)
      .map(
        ({ entry, index }) =>
          `<button class="attchip${entry.exhausted ? ' spent' : ''}" data-do="cardAttachedOpen" data-id="${escape(host)}|${index}" data-code="${escape(entry.code)}" title="붙은 카드${entry.exhausted ? '(소진)' : ''} — 눌러서 소진 · 내기 · 떼기">${entry.exhausted ? '⤵ ' : ''}<span>${escape(cardOf(entry.code).name)}</span>${laidWords(entry) ? '<b>' + escape(laidWords(entry)) + '</b>' : ''}</button>`,
      );
    /* 12-17 03:21 밑에 쌓은 덱(밀거래 시장 덱)은 장수만. */
    const hidden = attached.filter((entry) => entry.hidden).length;
    const pile = hidden ? `<span class="attchip">밑의 덱 ${hidden}장</span>` : '';
    return chips.length || pile ? `<div class="attchips">${chips.join('')}${pile}</div>` : '';
  }

  function boardCardHtml(zone, item, canAct, owner = '') {
    const id = zone + ':' + item.uid;
    const label = MKH.auto.usesLabel(item.code) || '토큰';
    const controls = canAct
      ? `<div class="cardctl"><button class="ctl exh" data-do="cardExhaust" data-id="${id}" title="${item.exhausted ? '준비시키기' : '소진시키기(사용)'}">${item.exhausted ? '준비' : '소진'}</button>` +
        `<small class="uselabel">${escape(label)}</small>` +
        `<button class="ctl" data-do="cardToken" data-id="${id}" data-by="-1" title="${escape(label)} −1">−</button><b title="${escape(label)}">${numberInput('cardToken', item.tokens || 0, id)}</b>` +
        `<button class="ctl" data-do="cardToken" data-id="${id}" data-by="1" title="${escape(label)} +1">+</button></div>`
      : '';
    const sealed = (item.sealed || []).length ? `<div class="sealed" title="봉인한 토큰">${item.sealed.map(tokenChip).join('')}</div>` : '';
    const card = cardHtml(item.code, {
      action: 'zoneCard',
      id,
      tilt: item.exhausted,
      fx: 'play:' + item.uid,
      facedown: Boolean(item.facedown),
      badge: tokenBadge(item) + doomBadge(item) + soakBadge(item) + tagBadge(item),
    });
    const drag = canAct && !rules().isPermanent(item.code) ? ' data-drag="zone"' : '';
    const attached = owner ? attachedChipsHtml(item, owner + ':' + item.uid) : '';
    return `<div class="bcard${item.exhausted ? ' exhausted' : ''}"${drag}>${card}${sealed}${attached}${controls}</div>`;
  }

  /* 슬롯 한 칸: 머리(기호 · 이름 · 쓴 수 / 칸 수 · 칸 − +) + 카드들. 칸 − + 는 구문에 없는 칸 늘리기(카드 효과)를 손으로 맞추는 것. */
  function slotBoxHtml(name, limit, items, used, canAct, owner = '') {
    const cards = items.map((item) => boardCardHtml('play', item, canAct, owner)).join('');
    const count = limit || used ? `<i class="${used > limit ? 'over' : ''}">${used} / ${limit}</i>` : '';
    const adjust =
      canAct && name !== NO_SLOT
        ? `<span class="slotadj"><button class="ctl" data-do="seatSlot" data-id="${escape(name)}" data-by="-1" title="칸 줄이기">−</button>` +
          `<button class="ctl" data-do="seatSlot" data-id="${escape(name)}" data-by="1" title="칸 늘리기(카리스마 같은 효과)">+</button></span>`
        : '';
    const classes = 'slotbox' + (items.length ? '' : ' empty') + (name === NO_SLOT ? ' free' : '');
    return (
      `<div class="${classes}" data-drop="play" style="--n:${Math.max(1, limit, items.length)}"><div class="slothead"><small>${slotIcon(name)}${escape(name)}</small>${count}${adjust}</div>` +
      `<div class="cards">${cards}</div></div>`
    );
  }

  /* 플레이 영역을 슬롯별 칸으로. 카드는 첫 슬롯의 칸에 놓이고, 차지한 수는 걸친 슬롯마다 센다(넘치면 붉게). */
  /* lead = 슬롯 칸들 앞에 같이 흐르는 칸(위협 영역 — 09:28 망령 「이건 또 왜 이래」: 오른쪽 위에 따로 띄웠더니 그 왼쪽이 통째로 비었다. 슬롯 칸과 같은 줄에 놓는다). */
  function playAreaHtml(seat, canAct, lead = '') {
    const boxes = new Map(SLOTS.map(([name]) => [name, []]).concat([[NO_SLOT, []]]));
    const used = new Map();
    seat.play
      .filter((item) => !isPermanentItem(item))
      .forEach((item) => {
        /* 12-22 다른 카드에 얹은 자산(도서관 이용권 …)은 칸을 차지하지 않는다. */
        const slots =
          item.facedown || item.slotless || (item.rides && seat.play.some((host) => host.uid === item.rides)) ? [] : slotsOf(cardOf(item.code));
        slots.forEach(([name, times]) => used.set(name, (used.get(name) || 0) + times));
        const home = slots.length && boxes.has(slots[0][0]) ? slots[0][0] : NO_SLOT;
        boxes.get(home).push(item);
      });
    const limitOf = (name, base) => Math.max(0, base + rules().slotBonus(seat, name));
    const shown = SLOTS.filter(([name, , always]) => always || boxes.get(name).length || rules().slotBonus(seat, name) > 0).map(([name, base]) =>
      slotBoxHtml(name, limitOf(name, base), boxes.get(name), used.get(name) || 0, canAct, seat.id),
    );
    return `<div class="playarea" data-drop="play">${shown.join('')}${lead}${slotBoxHtml(NO_SLOT, 0, boxes.get(NO_SLOT), 0, canAct, seat.id)}</div>`;
  }

  function threatHtml(seat, canAct) {
    const cards = seat.threat
      .filter((item) => !isPermanentItem(item))
      .map((item) => boardCardHtml('threat', item, canAct))
      .join('');
    return `<div class="threatarea" data-drop="threat"><div class="slothead"><small>위협 영역</small></div><div class="cards">${cards || '<span class="hint">비어 있어요.</span>'}</div></div>`;
  }

  /* 손 카드의 움직임 열쇠: 같은 카드가 여러 장이면 몇 번째인지까지(앞의 카드를 내도 뒤의 카드가 새 카드로 보이지 않게). */
  function handKey(hand, index) {
    const nth = hand.slice(0, index).filter((code) => code === hand[index]).length;
    return 'hand:' + hand[index] + ':' + nth;
  }

  function handHtml(table, seat, canSee, motion = true) {
    if (!canSee) {
      return `<div class="hand closed">${seat.hand.map(() => '<div class="tcard"><div class="pcard cardback"></div></div>').join('')}</div>`;
    }
    const committed = table.test && table.test.seat === seat.id ? table.test.committed : [];
    const cards = seat.hand.map((code, index) =>
      cardHtml(code, { action: 'handCard', id: String(index), lift: committed.includes(index), fx: motion ? handKey(seat.hand, index) : '' }),
    );
    return `<div class="hand" data-drag="hand">${cards.join('') || '<span class="hint">손이 비었어요.</span>'}</div>`;
  }

  /* 능력치 한 칸: 기호 · 이름 · 지금 값, 그 아래 − + (보정이 있으면 값에 색과 「+1」 딱지). canAct 가 아니면 값만. */
  function skillHtml(seat, key, label, canAct) {
    const mod = rules().seatMod(seat, key);
    const tone = mod > 0 ? ' up' : mod < 0 ? ' down' : '';
    const note = mod ? `<em>${mod > 0 ? '+' : '−'}${Math.abs(mod)}</em>` : '';
    const buttons = canAct
      ? `<span class="skilladj"><button class="ctl" data-do="seatMod" data-id="${key}" data-by="-1" title="${label} −1 (일시 보정)">−</button>` +
        `<button class="ctl" data-do="seatMod" data-id="${key}" data-by="1" title="${label} +1 (일시 보정)">+</button></span>`
      : '';
    /* 12-15 망령(판정 종류 창 그림) 「이거 꼭 이렇게 떠야 돼?」: 능력치 칸을 누르면 그 능력 판정이 바로 열린다(창 없이) — 「판정」 단추의 창은 그대로 둔다. */
    const face = `${skillIcon(key)}<small>${label}</small><b>${rules().seatStat(seat, key)}${note}</b>`;
    const go = canAct ? `<button class="skillgo" data-do="skillTest" data-id="${key}" title="${label} 판정 시작">${face}</button>` : face;
    return `<span class="skill s-${key}${tone}" title="${label}">${go}${buttons}</span>`;
  }

  function skillsHtml(seat, canAct) {
    return SKILL_LABELS.map(([key, label]) => skillHtml(seat, key, label, canAct)).join('');
  }

  /* 체력 · 정신력의 최대치 − + (트라우마 · 장비). 보정이 있으면 그 수를 사이에 적는다. */
  function maxAdjustHtml(seat, key, label) {
    const mod = rules().seatMod(seat, key);
    const note = `<em class="${mod > 0 ? 'up' : 'down'}">${mod ? (mod > 0 ? '+' : '−') + Math.abs(mod) : ''}</em>`;
    return (
      `<span class="maxadj" title="${label} 최대치 (일시 보정)"><small>최대</small><button class="ctl" data-do="seatMod" data-id="${key}" data-by="-1">−</button>${note}` +
      `<button class="ctl" data-do="seatMod" data-id="${key}" data-by="1">+</button></span>`
    );
  }

  /* 체력 · 정신력 줄: 받은 만큼 차오르는 막대와 − + 단추. */
  function trackHtml(kind, glyphName, action, label, value, limit, id = '', fx = '') {
    const target = id ? ` data-id="${escape(id)}"` : '';
    const mark = fx ? ` data-fx="${escape(fx)}"` : '';
    const filled = limit ? Math.min(100, Math.round((value / limit) * 100)) : 0;
    return (
      `<div class="track ${kind}${limit && value >= limit ? ' full' : ''}" title="${label}"${mark}>${glyph(glyphName)}<button class="ctl" data-do="${action}"${target} data-by="-1">−</button>` +
      `<span class="trackbar"><i style="width:${filled}%"></i><b>${value}<em> / ${limit || '?'}</em></b></span>` +
      `<button class="ctl" data-do="${action}"${target} data-by="1">+</button></div>`
    );
  }

  /* 매트의 피해 · 공포 칸(피격 움직임의 열쇠는 자리 카드와 같은 것 — hurtKeys 참고). */
  function vitalsHtml(seat, canAct) {
    const health = rules().seatStat(seat, 'health');
    const sanity = rules().seatStat(seat, 'sanity');
    const damage = trackHtml('hp', 'damage', 'seatDamage', '피해 / 체력', seat.damage, health, '', `hurt:${seat.id}=${seat.damage}`);
    const horror = trackHtml('san', 'horror', 'seatHorror', '공포 / 정신력', seat.horror, sanity, '', `fear:${seat.id}=${seat.horror}`);
    const adjust = (key, label) => (canAct ? maxAdjustHtml(seat, key, label) : '');
    return `<div class="vitals"><div class="vital">${damage}${adjust('health', '체력')}</div><div class="vital">${horror}${adjust('sanity', '정신력')}</div></div>`;
  }

  function poolHtml(kind, glyphName, action, label, value) {
    return (
      `<div class="pool ${kind}" title="${label}">${glyph(glyphName)}<button class="ctl" data-do="${action}" data-by="-1">−</button><b>${numberInput(action, value)}</b>` +
      `<button class="ctl" data-do="${action}" data-by="1">+</button></div>`
    );
  }

  /* 행동 구슬: 누르면 그 자리까지 쓰거나 되돌린다. */
  function actionPipsHtml(seat) {
    const total = Math.max(3, seat.actions);
    const faction = cardOf(seat.code).faction_code;
    const buttons = Array.from(
      { length: total },
      (unused, index) =>
        `<button class="apip" data-do="seatPip" data-id="${index}" aria-label="행동 ${index + 1}">${actionToken(faction, index < seat.actions)}</button>`,
    );
    return (
      '<div class="actions" title="남은 행동 — 구슬을 누르면 쓰거나 되돌리고, − + 로 수를 줄이거나 늘려요">' +
      `<button class="ctl" data-do="seatActions" data-by="-1">−</button>${buttons.join('')}<button class="ctl" data-do="seatActions" data-by="1">+</button>${(seat.grants || []).map(grantChip).join('')}</div>`
    );
  }

  /* 12-22 「추가 행동은 이동에만」(탐사 일지 · 풋내기 형사 …): 남은 행동 가운데 그 일에만 쓰는 것 — 누르면 지운다. */
  function grantChip(grant, index) {
    return (
      `<button class="ctl grantchip" data-do="seatGrantDrop" data-id="${index}" title="남은 행동 가운데 ${escape(grant.name)}에만 쓸 수 있는 것 — 안 쓰면 눌러서 지워요">` +
      `${escape(grant.name)}만 ${grant.left}</button>`
    );
  }

  /* 12-09 14:24 망령 「본인 보드 ui 에 행동력 옆에 1라운드 1회 특수능력 발동 여부 마커라던가 아님 독자적인 카운터 추가 가능할 수 있도록」:
     「라운드 1회」 표시(누르면 썼음 — 정비 단계에서 저절로 풀림)와 이름을 직접 적는 카운터(− 값 + · 지우기). 카운터는 「+ 카운터」로 더한다. */
  function counterChip(item) {
    const id = escape(item.id);
    return (
      `<span class="ctr"><input class="ctrname" value="${escape(item.label)}" data-text="seatCounterName" data-id="${id}" aria-label="카운터 이름">` +
      `<button class="ctl" data-do="seatCounter" data-id="${id}" data-by="-1">−</button><b>${numberInput('seatCounter', item.value, item.id)}</b>` +
      `<button class="ctl" data-do="seatCounter" data-id="${id}" data-by="1">+</button>` +
      `<button class="ctl ctrx" data-do="seatCounterDrop" data-id="${id}" aria-label="카운터 지우기">✕</button></span>`
    );
  }

  function marksHtml(seat) {
    const once = seat.once ? ' used' : '';
    return (
      '<div class="marks">' +
      `<button class="oncemark${once}" data-do="seatOnce" title="라운드 1회 능력 — 썼으면 눌러 두세요. 정비 단계에서 풀려요" aria-pressed="${Boolean(seat.once)}">` +
      `${seat.once ? '✓ ' : ''}라운드 1회</button>` +
      (seat.counters || []).map(counterChip).join('') +
      '<button class="ctl ctradd" data-do="seatCounterAdd" title="이름을 붙여 쓰는 카운터를 더해요">+ 카운터</button>' +
      /* 12-15 16:35 망령 「착용 중인게 없어서 빈 슬롯은 보드에서 숨김처리 해놓고 굳이 보고 싶으면 저기다가 볼 수 있는 체크」: 빈 슬롯 칸 보이기(이 브라우저에 기억 — table.js switchOn('emptySlots')). */
      '<button class="ctl slotshow" data-do="emptySlotsToggle" title="카드가 없는 슬롯 칸도 보여요"><i></i>빈 슬롯 보기</button></div>'
    );
  }

  /* 12-21 16:46 망령 「저 공백 때문에 줄에 비해 내용이 전혀 안 담겨」 · 17:00 「빈 칸을 최대한 줄여서 줄을 압축해야」: 머리 단추는 한 묶음(.headbtns),
     영구 카드(permrow)는 머리 맨 앞에 — 보드 탭은 그것을 오른쪽 위에 띄우고(float) 나머지 칸을 글처럼 빈틈없이 흘린다(css .mat-side .mathead). 맵 아래 매트는 css order 로 전처럼 오른쪽 끝. */
  function matHead(table, seat, canAct) {
    const card = cardOf(seat.code);
    return (
      `<header class="mathead">${permanentsHtml(seat)}<div class="matmain"><button class="whois" data-do="zoom" data-id="${escape(seat.code)}" title="조사자 카드 보기">${faceHtml(seat, 'big')}` +
      `<span class="matname"><b>${escape(seat.name)}</b><small>${escape(card.name)}${card.subname ? ' · ' + escape(card.subname) : ''}</small></span></button>` +
      `<span class="headbtns"><button class="ghost mini onepagebtn" data-do="seatOnePage" data-id="${escape(seat.id)}" title="조사자 카드 · 덱을 한눈에">한 장 보기</button>${seatMarksHtml(seat)}` +
      (rules().soakItems(seat, table).length
        ? '<button class="ghost mini onepagebtn" data-do="soakOpen" title="조력자 · 방호구가 피해 · 공포를 대신 받아요">피해 나누기</button>'
        : '') +
      '</span>' +
      `<div class="skills">${skillsHtml(seat, canAct)}</div>` +
      vitalsHtml(seat, canAct) +
      `<div class="pools">${poolHtml('res', 'resource', 'seatResources', '자원', seat.resources)}${poolHtml('clu', 'clue', 'seatClues', '단서', seat.clues)}` +
      (seat.doom ? poolHtml('alarm', 'doom', 'seatDoom', '조사자 카드의 파멸 (판의 파멸로 셈)', seat.doom) : '') +
      (table.alarmOn || seat.alarm ? poolHtml('alarm', 'doom', 'seatAlarm', '경보', seat.alarm || 0) : '') +
      '</div>' +
      `${actionPipsHtml(seat)}${marksHtml(seat)}</div></header>`
    );
  }

  /* 12-15 16:34 망령 「여기 칸 비는데 영속 류는 저기다가 넣게 해도 될 듯? 한 4장 넣을 수 있지 않나?」: 영구 카드(플레이 · 위협 영역)는 보드 칸 머리 오른쪽에 작게 모은다 —
     슬롯 칸 · 위협 영역에서는 빼고(playAreaHtml · threatHtml), 누르면 같은 카드 창(토큰 · 소진). */
  function isPermanentItem(item) {
    return rules().isPermanent(item.code);
  }

  /* 12-17 03:51 망령 「붙인 카드를 플레이 할 방법이 안 보이는 데요?」: 영구 카드(계획 엄수 · 섬뜩한 낙인 …)는 보드 칸 머리의 작은 칸이라 붙은 카드 딱지가 없었다 —
     카드 밑에 「붙음 n」 딱지, 누르면 붙은 카드 그림 창(내기 · 보기). */
  function attachedCountHtml(seat, item) {
    const shown = (item.attached || []).filter((entry) => !entry.hidden).length;
    return shown
      ? `<button class="attchip permatt" data-do="attachedCards" data-id="${escape(seat.id + ':' + item.uid)}" title="붙은 카드 — 눌러서 내기 · 보기">붙음 ${shown}</button>`
      : '';
  }

  function permanentsHtml(seat) {
    const items = ['play', 'threat'].flatMap((zone) =>
      seat[zone]
        .filter(isPermanentItem)
        .map(
          (item) =>
            cardHtml(item.code, { action: 'zoneCard', id: zone + ':' + item.uid, tilt: item.exhausted, badge: tokenBadge(item) + doomBadge(item) }) +
            attachedCountHtml(seat, item),
        ),
    );
    return items.length ? `<div class="permrow" title="영구 카드 — 판을 떠나지 않아요"><small>영구</small>${items.join('')}</div>` : '';
  }

  /* 행동 줄: 자기 차례에 누르는 것들. 행동이 드는 것에는 구슬 표시를 붙인다. [동작, 글, 행동이 드는가, data-id]
     12-14 망령 「UI 개선 할 수 있을법한 부분은 하구」: 가장 자주 하는 조사가 「판정 → 지금 장소 조사」 두 번 눌러야 했다 — 「조사」 단추로 바로. */
  const MAT_ACTIONS = [
    ['testStart', '조사', true, 'investigate'],
    ['testMenu', '판정', false],
    ['tokenDraw', '혼돈 토큰 뽑기', false],
    ['encounterDraw', '조우 카드 뽑기', false],
    ['seatDraw', '카드 뽑기', true],
    ['seatGain', '자원 +1', true],
  ];

  /* 12-09 09:14 망령 「턴은 순서대로가 아니니까 턴 끝내기 옆에 턴 시작하기 버튼도 있어야지」: 지금 턴이 아닌 조사자의 매트에는 「턴 시작하기」가 뜬다. */
  function matActionsHtml(table, seat) {
    const isActive = seat.id === table.active && !seat.done;
    const inTurns = turnsNow(table);
    const startButton = isActive || !inTurns ? '' : '<button class="startturn" data-do="startTurn">턴 시작하기</button>';
    const endButton = inTurns ? `<button class="endturn" data-do="endTurn">${seat.done ? '턴 되돌리기' : '턴 끝내기'}</button>` : '';
    /* 12-17 00:01 망령 「쓰러진 거 복구시키는 기능」: 쓰러진 조사자는 「쓰러짐 되돌리기」, 자산에 나누면 버틸 수 있는 위태한 조사자는 「쓰러짐 처리」. */
    const fall = seat.defeated
      ? '<button class="act" data-do="seatRevive" title="쓰러짐 · 후퇴를 풀고 탁자로 돌아와요">쓰러짐 되돌리기</button>'
      : seat.atRisk
        ? '<button class="act" data-do="seatDefeat" title="자산에 나누지 않고 쓰러져요">쓰러짐 처리</button>'
        : '';
    /* 「교전」은 같은 장소에 나와 교전하지 않은 적이 있을 때만(줄이 길어지지 않게). */
    const actions = MAT_ACTIONS.concat(rules().engageTargets(table, seat).length ? [['engageOpen', '교전', true]] : []);
    const buttons = actions.map(
      ([action, label, costs, id]) =>
        `<button class="act${costs ? ' costs' : ''}" data-do="${action}"${id ? ` data-id="${id}"` : ''}${costs ? ' title="행동 1"' : ''}>${label}${costs ? glyph('action') : ''}</button>`,
    );
    const own = MKH.auto
      .buttons(seat.code)
      .map(
        (button, index) =>
          `<button class="act card" data-do="seatButton" data-id="${index}" title="조사자 카드의 단추">${escape(button.label)}</button>`,
      );
    /* 12-22 버린 더미 · 덱 맨 위에 있을 때 쓰는 카드(한 줄기 희망 · 종말의 전조). */
    const piled = rules()
      .pileButtons(seat)
      .map(
        ({ code, index, label }) =>
          `<button class="act card" data-do="pileButton" data-id="${escape(code)}" data-by="${index}" title="${escape(cardOf(code).name)}">${escape(label)}</button>`,
      );
    /* 12-20 16:14 조사자끼리 자원 · 단서 넘기기(여럿이 앉았을 때만). */
    const give =
      table.order.length > 1
        ? '<button class="act" data-do="giveOpen" title="카드 효과로 다른 조사자에게 자원 · 단서를 넘겨요">넘겨주기</button>'
        : '';
    return `<div class="matacts">${buttons.concat(own, piled).join('')}${give}${fall}<span class="sp"></span>${startButton}<button class="ghost mini moodbtn" data-do="moodToggle" title="표정 · 감정 표현 줄을 펴고 접어요">표정</button>${endButton}</div>`;
  }

  /* 표정 · 감정 줄: 이 조사자의 표정(스탠딩)을 바꾸고, 대사 없이 감정 연출을 낸다 — 판 양옆 대사창에 뜬다.
     12-09 망령 「표정 감정표현 기능도 쓰기 쉽게」: 채팅에 「@표정」 · 「!감정」을 치지 않아도 단추로. 목록은 웹툴이 준다(room/host.js moods). */
  /* 12-09 09:06 망령 「표정은 등록된 것만 나오게 하고. 감정 아랫줄로 내려서 한 줄 안에 다 들어오게 해」: 윗줄 = 표정(그림이 등록된 것만 — 웹툴이 없는 칸을 null 로 준다),
     아랫줄 = 감정(작은 단추로 한 줄 — 좁으면 옆으로 민다). */
  function moodBarHtml(seat) {
    const { labels, active, emotes } = MKH.host.moods(seat.id);
    const stands = labels
      .map((label, index) =>
        label === null
          ? ''
          : `<button class="mood${index === active ? ' on' : ''}" data-do="standPick" data-id="${index}">${escape(label || '표정')}</button>`,
      )
      .filter(Boolean);
    const emoteButtons = emotes.map(([key, name]) => `<button class="mood emo" data-do="emote" data-id="${escape(key)}">${escape(name)}</button>`);
    const standRow = stands.length > 1 ? `<div class="moodrow"><small>표정</small>${stands.join('')}</div>` : '';
    /* 대사창(스탠딩 · 말풍선)은 브라우저마다 켜고 끄는 것이라, 꺼져 있으면 대사를 쳐도 감정을 눌러도 아무것도 안 뜬다 — 꺼져 있을 때는 여기서 바로 알리고 켜게 한다
       (12-09 09:59 망령 「스탠딩은 여전히 안 뜨는데」 — 제 창에서는 같은 줄로 떴다. 꺼져 있었는지는 확인 못 함). */
    const offNote = MKH.host.sayOn()
      ? ''
      : '<div class="moodrow"><button class="mood sayoff" data-do="sayToggle">스탠딩 · 말풍선 대사창이 이 방에서 꺼져 있어요 — 눌러서 켜기</button></div>';
    return `<div class="moodbar">${offNote}${standRow}<div class="moodrow emotes"><small>감정</small>${emoteButtons.join('')}</div></div>`;
  }

  /* 판정 띠 아래 풀이: 토큰을 뽑기 전에는 눌러서 올리고, 뽑은 뒤에는 눌러도 올라가지 않는다(table.js pressHandCard). */
  const COMMIT_HINT = '손의 카드를 누르거나 여기로 끌어 오면 판정에 올라가요. 한 번 더 누르면 내려와요.';
  const COMMIT_HINT_DRAWN = '토큰을 뽑은 뒤라 손 카드를 누르면 카드 창이 열려요. 올린 카드는 눌러서 내리고, 더 올리려면 끌어다 놓아요.';

  /* 판정 띠는 판 위쪽이라 손에서 멀다(끌어 가려면 화면을 굴려야 한다) — 판정 중에는 손 바로 위에 「판정에 올리기」 놓는 자리를 둔다. 올린 카드 수와 합도 같이. */
  function commitDropHtml(table, seat, canAct) {
    const test = table.test;
    if (!canAct || !test || !table.seats[test.seat]) {
      return '';
    }
    if (test.seat !== seat.id) {
      return `<div class="commitdrop" data-drop="test">${skillIcon(test.skill)}<b>${escape(table.seats[test.seat].name)}의 판정</b><span>손 카드를 여기로 끌어 놓으면 그 판정에 올라가요(같은 장소에서 1장).</span></div>`;
    }
    const result = rules().testResult(table);
    return (
      `<div class="commitdrop" data-drop="test">${skillIcon(test.skill)}<b>${rules().TEST_KINDS[test.kind][0].replace(/ 판정$/, '')} 판정 중</b>` +
      `<span>${table.drawn.length ? '토큰을 뽑았어요 — 손 카드를 누르면 카드 창' : '손 카드를 여기로 끌어 놓거나 눌러서 올려요'} — 올린 카드 ${test.committed.length}장 · +${result.icons} · 합 ${result.total} 대 ${test.difficulty}</span></div>`
    );
  }

  /* 12-19 20:14 GM 이 아직 아무 조사자도 안 눌렀을 때 매트 자리의 한 줄. */
  function matFoldedHtml(table) {
    return rules().seatList(table).length
      ? '<section class="rmatfold hint">조사자 현황판에서 조사자를 누르면 그 매트 · 손이 펼쳐져요(다시 누르면 접혀요).</section>'
      : '';
  }

  function matHtml(table, seat, { canAct }) {
    if (!seat) {
      return '';
    }
    const classes =
      'rmat f-' +
      escape(cardOf(seat.code).faction_code || 'neutral') +
      (turnsNow(table) && seat.done ? ' done' : '') +
      (turnsNow(table) && seat.id === table.active ? ' turn' : '');
    return (
      `<section class="${classes}" data-seat="${escape(seat.id)}">${matHead(table, seat, canAct)}${canAct ? matActionsHtml(table, seat) + moodBarHtml(seat) : ''}` +
      `<div class="matbody">${playAreaHtml(seat, canAct, threatHtml(seat, canAct))}</div>` +
      '</section>'
    );
  }

  /* 12-09 09:50 망령 「내 핸드는 항상 화면 가장 아래쪽에 나와 있도록 해야겠다」: 손 줄(덱 · 손 · 버린 더미)과 판정에 올리는 자리는 매트 밖 — 탁자 맨 끝에 둔다.
     보이는 손은 매트에 보이는 조사자의 것. 12-14 망령 「손패는 안접어도 맨 아래로 내려가면 나오게 해」: 화면 아래에 붙여 두지 않는다(판을 가렸다). */
  /* 09:58 망령 「핸드 칸도 마찬가지로 접고 필 수 있게」: folded 면 머리 줄(누구 손 · 장수 · 펴기)만 남긴다. */
  /* 손 줄 머리의 단추들. undo = 내가 방금 한 조작의 글(없으면 빈 글 — table.js 의 되돌리기 줄), peeking = 남의 손을 펴 보는 중. */
  function handToolsHtml(seat, { canAct, canSeeHand, folded, undo, ownHand, peeking }) {
    const mulligan =
      seat.mulligan && canAct && canSeeHand
        ? '<button class="mulligan" data-do="mulliganOpen" title="첫 손을 한 번 바꿀 수 있어요">멀리건</button>'
        : '';
    const peek = canAct && !ownHand ? `<button class="ghost mini" data-do="handPeek">${peeking ? '손 가리기' : '손 보기'}</button>` : '';
    const back = canAct
      ? `<button class="ghost mini undo" data-do="undoLast"${undo ? ` title="되돌릴 조작: ${escape(undo)}"` : ' disabled'}>↶ 되돌리기</button>`
      : '';
    return `${mulligan}<span class="sp"></span>${back}${peek}<button class="ghost mini" data-do="handFold">${folded ? '손 펴기' : '손 접기'}</button>`;
  }

  function handBarHtml(table, seat, { canAct, canSeeHand, folded = false, undo = '', ownHand = true, peeking = false }) {
    if (!seat) {
      return '';
    }
    const top = seat.discard[seat.discard.length - 1];
    return (
      `<section class="rhand f-${escape(cardOf(seat.code).faction_code || 'neutral')}" data-seat="${escape(seat.id)}">` +
      `<div class="handwho">${faceHtml(seat)}<b>${escape(seat.name)}</b><small>손 ${seat.hand.length} · 덱 ${seat.deck.length} · 버린 더미 ${seat.discard.length}</small>` +
      `${handToolsHtml(seat, { canAct, canSeeHand, folded, undo, ownHand, peeking })}</div>` +
      (folded ? '</section>' : handBodyHtml(table, seat, top, { canAct, canSeeHand }))
    );
  }

  /* 12-22 노먼 위더스: 덱 맨 위를 펴 두는 조사자는 덱 더미가 그 카드 그림으로(위에 남은 장수). */
  function deckPileHtml(seat) {
    return opensTop(seat)
      ? cardHtml(seat.deck[0], { action: 'deckMenu', badge: `<span class="foehp">${seat.deck.length}</span>` })
      : backHtml('덱', seat.deck.length, 'deckMenu');
  }

  function handBodyHtml(table, seat, top, { canAct, canSeeHand }) {
    return (
      commitDropHtml(table, seat, canAct) +
      `<div class="handrow" data-drop="hand"><div class="pilebox"${canAct ? ' data-drag="deck"' : ''} data-drop="deck" title="누르면 덱 메뉴(맨 위 n장 버리기도) · 손으로 끌어 놓으면 1장 뽑기 · 버린 더미로 끌어 놓으면 맨 위 1장 버리기 · 손이나 버린 더미의 카드를 여기 놓으면 덱 맨 위로">${deckPileHtml(seat)}</div>${handHtml(table, seat, canSeeHand)}<div class="pilebox discardbox" data-drop="discard"${canAct ? ' data-drag="discard"' : ''} title="버린 더미 — 누르면 살펴보기 · 카드를 끌어 놓으면 버리기 · 맨 위 카드를 손이나 덱으로 끌어 가기">` +
      (top
        ? cardHtml(top, { action: 'discardMenu', badge: `<span class="foehp">${seat.discard.length}</span>` })
        : '<div class="tcard ghostcard"><small>버린 더미</small></div>') +
      '</div></div></section>'
    );
  }

  /* 12-15 15:42 망령 「탁자 기록은 클릭하면 기록 ui 따로 꾸며서 나오고 거기서 되돌리기, 취소 할 수 있게」 · 16:04 「이거 ui 개선해두고」:
     같은 라운드 · 단계의 줄은 한 묶음(머리에 「라운드 1 · 조사」), 줄마다 종류 딱지(표 LOG_KINDS — 글을 읽어 가른다)와 누가 했는지(조사자 얼굴 · 이름),
     카드 이름(「…」)은 금색. 위의 거르기 단추(LOG_FILTERS)로 한 종류만. 내가 되돌릴 수 있는 조작의 줄에는 「여기까지 ↶」(undoTo). */
  const LOG_KINDS = [
    ['auto', '자동', (text) => text.startsWith(rules().AUTO_MARK)],
    ['undo', '되돌림', (text) => /^되돌(림|리기 취소) — /.test(text)],
    ['test', '판정', (text) => /판정|토큰|단서 \d+개를 발견|성공|실패|(전투|조사|회피)를 시작/.test(text)],
    ['enc', '조우', (text) => /조우|출현|교전|폭로|재앙/.test(text)],
    ['card', '카드', (text) => /「[^」]+」/.test(text)],
  ];
  const LOG_FILTERS = [
    ['', '모두'],
    ['test', '판정'],
    ['enc', '조우'],
    ['card', '카드'],
    ['auto', '자동'],
    ['undo', '되돌림'],
  ];

  function logParts(line) {
    const found = /^R(\d+) (\S+) · ([\s\S]*)$/.exec(line);
    return found ? { round: Number(found[1]), phase: found[2], text: found[3] } : { round: 0, phase: '', text: line };
  }

  function logKind(text) {
    return LOG_KINDS.find(([, , matches]) => matches(text)) || ['note', '기록'];
  }

  /* 줄 앞의 「조사자 이름: 」을 떼어 얼굴로. 없으면 seat 은 null. */
  function logActor(table, text) {
    const seat = rules()
      .seatList(table)
      .find((item) => text.startsWith(item.name + ': '));
    return seat ? { seat, text: text.slice(seat.name.length + 2) } : { seat: null, text };
  }

  function logTextHtml(text) {
    return escape(text).replace(/「([^」]+)」/g, '<b class="logcard">「$1」</b>');
  }

  function logRowHtml(table, text, number, undoable) {
    const [kind, tag] = logKind(text);
    const plain = kind === 'auto' ? text.slice(rules().AUTO_MARK.length) : text.replace(/^되돌(림|리기 취소) — /, '');
    const { seat, text: said } = logActor(table, plain);
    const who = seat ? `<span class="logwho">${faceHtml(seat)}<b>${escape(seat.name)}</b></span>` : '';
    const back = undoable
      ? `<button class="ghost mini" data-do="undoTo" data-id="${number}" title="이 조작과 그 뒤 내 조작을 되돌려요">여기까지 ↶</button>`
      : '';
    return (
      `<div class="logrow k-${kind}${undoable ? ' mine' : ''}"><i class="logkind">${tag}</i>${who}` +
      `<span class="logtext">${logTextHtml(said)}</span>${back}</div>`
    );
  }

  function logFilterHtml(filter) {
    return LOG_FILTERS.map(
      ([key, label]) => `<button class="logfilter${key === filter ? ' on' : ''}" data-do="logFilter" data-id="${key}">${label}</button>`,
    ).join('');
  }

  function logBookHtml(table, ats = [], filter = '') {
    const total = table.logN || table.log.length;
    const groups = [];
    table.log.forEach((line, index) => {
      const { round, phase, text } = logParts(line);
      if (filter && logKind(text)[0] !== filter) {
        return;
      }
      const last = groups[groups.length - 1];
      if (!last || last.round !== round || last.phase !== phase) {
        groups.push({ round, phase, rows: [] });
      }
      groups[groups.length - 1].rows.push(logRowHtml(table, text, total - index, ats.includes(total - index)));
    });
    const blocks = groups.map(
      ({ round, phase, rows }) =>
        `<section class="loground"><h4>${round ? '라운드 ' + round : '그 밖'}${phase ? ` <small>· ${escape(phase)}</small>` : ''}</h4>${rows.join('')}</section>`,
    );
    return (
      `<div class="logfilters">${logFilterHtml(filter)}</div>` +
      `<div class="logbook">${blocks.join('') || '<p class="hint">이 종류의 기록이 없어요.</p>'}</div>`
    );
  }

  function logHtml(table) {
    const latest = table.log[0] ? logParts(table.log[0]).text : '아직 기록이 없어요.';
    return `<button class="rlog" data-do="logOpen" title="탁자 기록 창 — 되돌리기 · 되돌리기 취소"><b>탁자 기록</b><span class="hint">${escape(latest)}</span><small>열기</small></button>`;
  }

  /* 12-10 00:04 망령 「에러 되돌리기 쉽게 자동 처리된 건 로그로 출력시키고(ui 디자인도 꾸며놔) 되돌리기 버튼 첨부하자구」:
     가장 최근에 탁자가 대신 한 일들을 판 위 띠로 보여 주고, 「되돌리기」(그 조작 전으로 — 그 뒤 조작도 함께)와 「확인」(띠 닫기)을 단다. */
  /* 12-15 15:30 망령 「저 처리 알림 너무 칸 요란해. 압축」: 띠는 한 줄 — 딱지 · 한 일(길면 말줄임, 다 읽기는 마우스를 올려서) · 작은 단추 둘. */
  /* 12-23 02:10 되돌리느라 꺼진 것은 다음 단계 · 차례에 저절로 켜진다(state.js resumeAuto) — 사람이 끈 것과 글을 가른다. */
  function autoOffHtml(table) {
    const text =
      table.autoOff === true
        ? '폭로 · 교전 · 사냥꾼 이동을 탁자가 대신 하지 않아요. 손으로 처리해 주세요.'
        : '방금 되돌린 일만 손으로 해 주세요. 다음 단계 · 차례에 저절로 다시 켜져요.';
    return (
      `<section class="rauto off"><b class="autotag">자동 처리 꺼짐</b><span class="autotext" title="${text}">${text}</span>` +
      '<button class="ghost mini" data-do="autoToggle">바로 켜기</button></section>'
    );
  }

  /* 12-10 엑셀시어 2인 시험: 적을 쓰러뜨린 순간 줄(lines) 없는 되돌리기 자료로 그리다 탁자 전체가 멈췄다(방 상태가 조각으로 들어오는 사이) — 줄이 없으면 띠를 그리지 않는다. */
  function autoHtml(table) {
    const undo = table.undo;
    if (!undo || !Array.isArray(undo.lines)) {
      return table.autoOff ? autoOffHtml(table) : '';
    }
    const text = undo.lines.join(' · ');
    const later = undo.steps
      ? `<small class="autolater" title="되돌리면 그 뒤에 한 조작 ${undo.steps}번도 함께 되돌아가요.">뒤 조작 ${undo.steps}번 함께</small>`
      : '';
    return (
      `<section class="rauto"><b class="autotag" title="탁자가 규칙대로 대신 한 일이에요. 틀렸으면 되돌려 주세요.">자동 처리</b><span class="autotext" title="${escape(text)}">${escape(text)}</span>` +
      `${later}<button class="ghost mini" data-do="undoAuto">되돌리기</button><button class="ghost mini" data-do="undoDismiss">확인</button></section>`
    );
  }

  /* 탁자가 아직 없을 때. */
  function emptyHtml(campName, canAct) {
    const linked = campName
      ? `이어 둔 세션 노트 「${escape(campName)}」의 조사자 시트로 탁자를 펴요.`
      : '이 방에 이어 둔 세션 노트 캠페인이 없어요. 위 띠 「노트」에서 아컴호러 캠페인을 먼저 이어 주세요.';
    return (
      '<section class="rempty"><h2>아컴호러 탁자</h2>' +
      `<p>${linked}</p>` +
      (campName && canAct ? '<button data-do="setupOpen">시나리오 펴기</button>' : '') +
      (canAct ? '' : '<p class="hint">자리에 앉으면 탁자를 만질 수 있어요.</p>') +
      '</section>'
    );
  }

  /* 12-17 00:31 「맞춤형 카드 향상기능 없데」: 맞춤형 카드의 연 향상(세션 노트 시트에서 칠한 것)을 카드 창에 줄로 — 고른 것을 적었으면 같이. */
  /* 12-17 금기(공식 · 하우스 — js/taboo.js)가 걸린 카드: 카드 창에 바뀐 점 한 칸(cardview 의 금기 칸과 같은 것). 자동화 단추는 원래 글 기준이라 알린다. */
  function tabooNote(code) {
    const taboo = MKH.data.tabooOf(code);
    if (!taboo) {
      return '';
    }
    const automated = MKH.auto.buttons(code).length || MKH.auto.acts(code).length;
    return (
      MKH.cardview.tabooHtml(cardOf(code)) +
      (taboo.text && automated ? '<p class="hint">자동화 단추는 원래 글 기준이에요 — 바뀐 글대로 손으로 맞춰 주세요.</p>' : '')
    );
  }

  function upgradesHtml(seat, code) {
    if (!MKH.data.isCustomizable(code)) {
      return '';
    }
    const state = rules().customOf(seat, code);
    const notes = ((seat && seat.customNote) || {})[code] || {};
    const open = state.options.map((item, index) => [item, index]).filter(([item]) => item.open);
    if (!open.length) {
      return '<p class="hint">맞춤형 카드 — 연 향상이 없어요(세션 노트 시트에서 □ 를 칠해요).</p>';
    }
    const lines = open.map(
      ([item, index]) => `<p>${MKH.text.markup(item.line.replace(/^□+\s*/, ''))}${notes[index] ? ' — <b>' + escape(notes[index]) + '</b>' : ''}</p>`,
    );
    return `<div class="upgrades"><small>연 향상</small>${lines.join('')}</div>`;
  }

  return {
    upgradesHtml,
    tabooNote,
    encounterFindLabel,
    tokenLabel,
    numberInput,
    sidewaysHtml,
    sealRow,
    sealedPick,
    tokenChip,
    cardHtml,
    backHtml,
    counter,
    tagField,
    glyph,
    skillIcon,
    trackHtml,
    faceHtml,
    topHtml,
    phaseHtml,
    boardHtml,
    targetTilesHtml,
    testMenuHtml,
    soakHtml,
    woundsHtml,
    autoHtml,
    slotsHtml,
    testHtml,
    matHtml,
    matFoldedHtml,
    handBarHtml,
    logHtml,
    logBookHtml,
    emptyHtml,
  };
})();
