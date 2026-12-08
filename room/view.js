/* 탁자를 그린다(글만 만든다 — 눌림은 room/table.js, 창은 room/dialogs.js). 눌리는 것에는 data-do="동작" 과 data-id 를 단다.
   12-09 망령 「보드 꼬라지가 왜 저래? 아캄호러 몰라?」: 목록 · 입력 칸이 아니라 실제 탁자처럼 —
   맨 위에 주요사건 · 주요목적, 그 아래 단계 · 조우 덱 · 혼돈 주머니, 가운데 펠트에 장소 카드(공개 전 / 뒤 면)와 길 · 토큰 · 조사자 말 · 적, 아래에 조사자 현황판과 매트.
   12-09 망령 「턴 잡은 플레이어가 누군지, 턴 종료 했는지 … 초상화나 행동 카드 강조, 혹은 흑백 처리」 · 「자기 핸드, 덱, 버린 덱도 볼 수 있어야」. */
MKH.tableview = (function () {
  const { escape, markup } = MKH.text;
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
  };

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

  /* 방금 뽑은 토큰(몇 번째로 뽑았는지가 움직임 열쇠 — 새로 뽑은 것만 돈다). */
  function drawnChip(token, index) {
    return tokenChip(token, 'token:' + index + ':' + token);
  }

  /* 카드 한 장(그림). 눌리면 data-do 동작. tilt = 소진해서 눕힌 카드, lift = 판정에 올린 카드. */
  /* data-code 는 마우스를 올렸을 때 크게 보여 줄 카드(room/peek.js), fx 는 움직임 열쇠(room/fx.js — 「종류:무엇」). */
  function cardHtml(code, { action = 'zoom', id = code, tilt = false, lift = false, badge = '', back = false, fx = '' } = {}) {
    const classes = 'tcard' + (tilt ? ' tilt' : '') + (lift ? ' lift' : '');
    const marks = `data-code="${escape(code)}"` + (fx ? ` data-fx="${escape(fx)}"` : '');
    return `<button class="${classes}" data-do="${action}" data-id="${escape(id)}" ${marks}>${MKH.locmap.sprite(code, { back, extra: badge })}</button>`;
  }

  function backHtml(label, count, action, id = '') {
    return `<button class="tcard pile" data-do="${action}" data-id="${escape(id)}"><div class="pcard cardback"><b>${count}</b><span class="pcname">${escape(label)}</span></div></button>`;
  }

  /* 가로 카드(주요사건 · 주요목적)는 시트에 누워 있어 돌려 세운다. */
  function sidewaysHtml(code, action) {
    return `<button class="tcard sideways" data-do="${action}" data-id="${escape(code)}" data-code="${escape(code)}" data-wide="1">${MKH.locmap.sprite(code)}</button>`;
  }

  /* 수치 단추: 글 − 값 + . id 를 주면 눌린 대상을 그대로 알린다(창 없이 누르는 카드 위 단추). */
  function counter(action, value, label, limit, id = '') {
    const target = id ? ` data-id="${escape(id)}"` : '';
    return (
      `<span class="count"><small>${escape(label)}</small><button class="ghost mini" data-do="${action}"${target} data-by="-1">−</button>` +
      `<b>${value}${limit ? '<i>/' + limit + '</i>' : ''}</b><button class="ghost mini" data-do="${action}"${target} data-by="1">+</button></span>`
    );
  }

  /* ── 위: 주요사건 · 주요목적을 맨 윗줄에 꽉 채우고, 그 아래에 라운드 · 단계와 조우 덱 · 혼돈 주머니 ──
     12-09 망령 「사건 목적은 맨 위에 꽉 채우고 그 아래 라운드 단계랑 조우덱」 · 「뽑기는 본인들 ui 에 있는 게 나을 것 같은데, 단 주머니 조작이 필요하긴 할 거임」:
     토큰 뽑기 단추는 조사자 매트로 갔고, 여기에는 주머니에 든 것과 「주머니 고치기」가 남는다. */
  function doomPips(table) {
    const limit = rules().doomLimit(table);
    const doom = rules().totalDoom(table);
    return limit ? `<span class="doompips">${pips(doom, limit)}</span>` : '';
  }

  /* 주요사건 · 주요목적 한 칸: 눕힌 카드 그림(누르면 크게) + 이름 · 단계 · 수치. */
  function threadHtml(table, deckName, label) {
    const deck = table[deckName];
    const code = deck.codes[deck.at];
    if (!code) {
      return `<div class="tpanel ${deckName} none"><small>${label}</small><span class="hint">이 시나리오에는 없어요.</span></div>`;
    }
    const card = cardOf(code);
    const need = (card.clues || 0) * (card.clues_fixed ? 1 : Math.max(1, table.order.length));
    const held = rules()
      .seatList(table)
      .reduce((sum, seat) => sum + seat.clues, 0);
    const meter =
      deckName === 'agenda'
        ? counter('agendaDoom', rules().totalDoom(table), '파멸', rules().doomLimit(table)) + doomPips(table)
        : `<span class="count"><small>모은 단서</small><b>${held}${need ? '<i>/' + need + '</i>' : ''}</b></span>`;
    const last = deck.at >= deck.codes.length - 1;
    return (
      `<div class="tpanel ${deckName}">${sidewaysHtml(code, 'zoom')}<div class="tinfo"><small>${label} ${deck.at + 1} / ${deck.codes.length}</small>` +
      `<b class="tname">${escape(card.name)}</b><div class="tmeter"${deckName === 'agenda' ? ` data-fx="doom:${rules().totalDoom(table)}"` : ''}>${meter}</div>` +
      `<div class="bar"><button class="ghost mini" data-do="zoom" data-id="${escape(code)}">크게 보기</button>` +
      `<button class="ghost mini" data-do="advance" data-id="${deckName}"${last ? ' disabled' : ''}>다음 장으로</button></div></div></div>`
    );
  }

  function phaseHtml(table) {
    const stepHtml = (name, index) =>
      index === table.phase ? `<span class="step on" data-fx="phase:${table.round}:${index}">${name}</span>` : `<span class="step">${name}</span>`;
    const steps = rules().PHASES.map(stepHtml);
    const helpers = PHASE_HELPERS[table.phase].map(([action, label]) => `<button class="mini" data-do="${action}">${label}</button>`);
    return (
      `<div class="bpanel phase"><div class="bhead"><b>${escape(table.name)}</b><button class="ghost mini" data-do="tableMenu">탁자 메뉴</button></div>` +
      `<div class="phaseline"><span class="round"><small>라운드</small><b>${table.round}</b></span><div class="steps">${steps.join('')}</div></div>` +
      `<div class="bar">${helpers.join('')}<button data-do="nextPhase">다음 단계</button></div></div>`
    );
  }

  /* 조우 덱: 덱(누르면 내 조사자로 한 장) · 방금 공개한 카드들(누르면 크게 · 위협 영역에) · 버린 더미(누르면 살펴보기). */
  function encounterHtml(table) {
    const cards = rules()
      .shownList(table)
      .map((item, index) =>
        cardHtml(item.code, {
          action: 'shownCard',
          id: String(index),
          badge: table.seats[item.seat] ? faceHtml(table.seats[item.seat], 'tiny') : '',
          fx: 'shown:' + index + ':' + item.code,
        }),
      );
    const top = table.enc.discard[table.enc.discard.length - 1];
    const discard = top
      ? cardHtml(top, { action: 'encounterDo', id: 'discard', badge: `<span class="foehp">${table.enc.discard.length}</span>` })
      : '<div class="tcard ghostcard"><small>버린 더미</small></div>';
    return (
      '<div class="bpanel enc"><div class="bhead"><b>조우 덱</b><button class="ghost mini" data-do="encounterMenu">섞기 · 더 보기</button></div><div class="piles">' +
      backHtml('조우 덱', table.enc.deck.length, 'encounterDraw') +
      `<div class="shownrow">${cards.join('') || '<span class="hint">공개한 카드가 없어요.</span>'}</div>` +
      discard +
      '</div></div>'
    );
  }

  /* 시나리오가 따로 쌓아 둔 더미들(지하묘지 덱 · 사교도 덱 …). 누르면 뽑기 · 섞기 · 보기를 고른다. 더미가 없으면 칸도 없다. */
  function pilesHtml(table) {
    const piles = (table.piles || []).filter((pile) => pile.codes.length);
    if (!piles.length) {
      return '';
    }
    const backs = piles.map((pile) => backHtml(pile.name.replace(/_/g, ' '), pile.codes.length, 'pileMenu', pile.name)).join('');
    return `<div class="bpanel"><div class="bhead"><b>더미</b></div><div class="piles">${backs}</div></div>`;
  }

  /* 시나리오가 둔 수치 칸들(깊이 · 경보 단계 …). 없으면 칸도 없다. */
  function countersHtml(table) {
    const rows = (table.counters || []).map((item, index) => counter('tableCounter', item.value, item.name.replace(/_/g, ' '), 0, String(index)));
    return rows.length ? `<div class="bpanel"><div class="bhead"><b>수치</b></div><div class="bar">${rows.join('')}</div></div>` : '';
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

  /* 주머니에 든 토큰을 종류별로 세어 보여 준다. */
  function bagSummary(table) {
    const counts = new Map();
    table.bag.forEach((token) => counts.set(token, (counts.get(token) || 0) + 1));
    return Array.from(counts.entries())
      .map(([token, count]) => `<span class="bagtok">${tokenChip(token)}${count > 1 ? `<i>×${count}</i>` : ''}</span>`)
      .join('');
  }

  function bagHtml(table) {
    const drawn = table.drawn.length
      ? `<div class="drawnline"><small>뽑은 토큰</small>${table.drawn.map(drawnChip).join('')}<button class="ghost mini" data-do="tokenReturn">돌려놓기</button></div>`
      : '';
    return (
      `<div class="bpanel bag"><div class="bhead"><b>혼돈 주머니 <i>${table.bag.length}</i></b><button class="ghost mini" data-do="bagMenu">주머니 고치기</button></div>` +
      `<div class="bagsum">${bagSummary(table)}</div>${drawn}</div>`
    );
  }

  /* 12-09 망령 「탁자 메뉴는 중요한 거 많은데 … 주요사건 · 주요목적 옆에 메뉴 칸 UI 를 만들어 세 개를 한 줄로」 · 「자주 봐야 하는 것들은 따로 빼 둬」:
     자주 여는 것(참조 카드 · 따로 둔 카드 · 승점 더미 · 기록지 · 조사자 · 끝내기)을 맨 윗줄 셋째 칸에 단추로 꺼내 둔다.
     방 설정에 가까운 것(채팅 자리 · 대사창 · 효과음 · 움직임 · 탁자 치우기 · 다른 시나리오)은 「탁자 메뉴」에 그대로. 표 하나로 정한다: [동작, 글]. */
  function quickItems(table) {
    return [
      ['referenceOpen', '시나리오 참조'],
      ['asideOpen', '따로 둔 카드 ' + table.aside.length],
      ['victoryOpen', '승점 더미 ' + table.victory.length],
      ['sheetOpen', '캠페인 기록지'],
      ['seatAddOpen', '조사자 · 그림 다시 받기'],
      ['finishOpen', '시나리오 끝내기'],
    ];
  }

  function quickHtml(table) {
    const buttons = quickItems(table).map(([action, label]) => `<button class="ghost mini" data-do="${action}">${escape(label)}</button>`);
    return (
      `<div class="tpanel quick"><div class="tinfo"><small>${escape(table.name)}</small><div class="quickgrid">${buttons.join('')}</div>` +
      '<div class="bar"><button class="ghost mini" data-do="tableMenu">탁자 메뉴 — 설정 · 그 밖</button></div></div></div>'
    );
  }

  function topHtml(table) {
    return (
      `<section class="rtop"><div class="threads">${threadHtml(table, 'agenda', '주요사건')}${threadHtml(table, 'act', '주요목적')}${quickHtml(table)}</div>` +
      `<div class="rbar">${phaseHtml(table)}${encounterHtml(table)}${pilesHtml(table)}${countersHtml(table)}${helpersHtml(table)}${bagHtml(table)}</div></section>`
    );
  }

  /* ── 가운데: 장소 판 ── */
  function faceHtml(seat, extraClass = '') {
    const faction = cardOf(seat.code).faction_code || 'neutral';
    const style = seat.portrait ? ` style="background-image:url('${escape(encodeURI(seat.portrait))}')"` : '';
    const letter = seat.portrait ? '' : escape(seat.name.slice(0, 1));
    return `<span class="face f-${escape(faction)} ${extraClass}"${style} title="${escape(seat.name)}">${letter}</span>`;
  }

  /* 장소 옆에 세우는 조사자 말: 적 카드가 장소 오른쪽에 붙듯 왼쪽에 붙는다 — 장소 카드의 글을 가리지 않게.
     12-09 망령 「플레이어 토큰 좀 더 스탠디한 느낌으로 크게」 · 「효과 안 가리게 몹처럼 부착식으로」. 누르면 그 조사자의 매트. */
  function standeeHtml(table, seat) {
    const faction = cardOf(seat.code).faction_code || 'neutral';
    const classes = 'standee f-' + escape(faction) + (seat.id === table.active ? ' turn' : '') + (seat.done ? ' done' : '');
    const picture = seat.portrait
      ? `<i style="background-image:url('${escape(encodeURI(seat.portrait))}')"></i>`
      : `<i>${escape(seat.name.slice(0, 1))}</i>`;
    return (
      `<span class="${classes}" data-do="seatShow" data-id="${escape(seat.id)}" data-fx="stand:${escape(seat.id)}:${escape(seat.at)}" title="${escape(seat.name)}">` +
      `${picture}<b>${escape(seat.name.slice(0, 4))}</b></span>`
    );
  }

  function enemyHtml(table, enemy) {
    const card = cardOf(enemy.code);
    const health = rules().enemyHealth(table, card);
    const engaged = table.seats[enemy.engaged];
    const tokens =
      (enemy.clues ? `<span class="tok clue" title="단서">${glyph('clue')}${enemy.clues}</span>` : '') +
      (enemy.doom ? `<span class="tok doom" title="파멸">${glyph('doom')}${enemy.doom}</span>` : '');
    const badge = `<span class="foehp">${enemy.damage}/${health || '?'}</span>` + tokens + (engaged ? faceHtml(engaged, 'tiny') : '');
    return cardHtml(enemy.code, {
      action: 'enemy',
      id: enemy.uid,
      tilt: enemy.exhausted,
      badge,
      fx: `enemy:${enemy.uid} foehit:${enemy.uid}=${enemy.damage}`,
    });
  }

  /* 범람 단계의 글(place.flood 1 · 2). */
  const FLOOD_WORDS = ['', '부분 범람', '완전 범람'];

  function placeInner(table, place) {
    const here = rules()
      .seatList(table)
      .filter((seat) => seat.at === place.uid);
    const foes = table.enemies.filter((enemy) => enemy.at === place.uid);
    const tokens =
      (place.clues ? `<span class="tok clue" title="단서">${glyph('clue')}${place.clues}</span>` : '') +
      (place.doom ? `<span class="tok doom" title="파멸">${glyph('doom')}${place.doom}</span>` : '') +
      (place.flood ? `<span class="tok flood" title="범람">${FLOOD_WORDS[place.flood]}</span>` : '') +
      (place.marks ? `<span class="tok mark" title="표시 토큰">${glyph('resource')}${place.marks}</span>` : '') +
      ((place.under || []).length ? `<span class="tok under" title="밑에 뒤집힌 카드">밑 ${place.under.length}</span>` : '');
    return (
      `<div class="toks">${tokens}</div>` +
      `<div class="standees${here.length > 2 ? ' crowd' : ''}">${here.map((seat) => standeeHtml(table, seat)).join('')}</div>` +
      `<div class="foes">${foes.map((enemy) => enemyHtml(table, enemy)).join('')}</div>`
    );
  }

  /* 장소를 놓거나 옮길 때 고르는 빈 칸들: 지금 판을 한 칸씩 넓힌 범위의 빈 자리. */
  function freeCells(table) {
    const taken = new Set(table.places.map((place) => place.row + ',' + place.col));
    const rows = Math.max(0, ...table.places.map((place) => place.row + 1));
    const columns = Math.max(0, ...table.places.map((place) => place.col + 1));
    const cells = [];
    for (let row = 0; row <= rows; row += 1) {
      for (let col = 0; col <= columns; col += 1) {
        if (!taken.has(row + ',' + col)) {
          cells.push({ row, col });
        }
      }
    }
    return cells;
  }

  function slotsHtml(table) {
    const { width, height } = MKH.locmap.CELL;
    return freeCells(table)
      .map(
        (cell) =>
          `<button class="slot" data-do="slot" data-row="${cell.row}" data-col="${cell.col}" style="left:${cell.col * width}px;top:${cell.row * height}px">여기에</button>`,
      )
      .join('');
  }

  /* 장소 칸에 붙는 속성: 눌림 · 움직임 열쇠(새로 놓임 place, 공개됨 flip) · 마우스를 올렸을 때 보여 줄 면(공개한 양면 장소는 뒷면). */
  function placeAttrs(place) {
    const flipped = place.revealed && MKH.data.imageOf(place.code, true);
    const fx = 'place:' + place.uid + (place.revealed ? ' flip:' + place.uid : '');
    return `data-do="place" data-id="${place.uid}" data-fx="${fx}"` + (flipped ? ' data-back="1"' : '');
  }

  /* 빈 칸 단추는 배치도(mapbox) 안에 같이 놓여야 하므로, 판을 한 칸 넓혀 그린 뒤 끼워 넣는다. */
  function boardHtml(table, picking) {
    const places = table.places.map((place) => Object.assign({}, place, { inner: placeInner(table, place), attrs: placeAttrs(place) }));
    const strays = table.enemies.filter((enemy) => !enemy.at);
    const stray = strays.length
      ? `<div class="strays"><small>판 밖의 적</small>${strays.map((enemy) => enemyHtml(table, enemy)).join('')}</div>`
      : '';
    const hint = picking ? `<p class="pickhint">${escape(picking)} <button class="ghost mini" data-do="cancelPick">그만두기</button></p>` : '';
    return `<section class="rboard${picking ? ' picking' : ''}">${hint}${MKH.locmap.board(places) || '<div class="felt"><div class="mapbox"></div></div>'}${stray}</section>`;
  }

  /* ── 판정 띠 ── */
  function targetName(table, test) {
    const place = rules().placeOf(table, test.target);
    const enemy = table.enemies.find((item) => item.uid === test.target);
    return place ? cardOf(place.code).name : enemy ? cardOf(enemy.code).name : '';
  }

  function outcomeButtons(table, result) {
    const kind = table.test.kind;
    if (!result.drawn || !result.success) {
      return '';
    }
    const offers = { investigate: ['clue', '단서 1 발견'], fight: ['hit', '피해 1'], evade: ['evade', '회피 처리'] };
    return offers[kind] ? `<button data-do="outcome" data-id="${offers[kind][0]}">${offers[kind][1]}</button>` : '';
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

  function testHtml(table) {
    const test = table.test;
    if (!test) {
      return '';
    }
    const seat = table.seats[test.seat];
    const result = rules().testResult(table);
    const [label, skill] = rules().TEST_KINDS[test.kind];
    const target = targetName(table, test);
    const verdict = !result.drawn
      ? ''
      : `<b class="verdict ${result.success ? 'ok' : 'bad'}" data-fx="${result.success ? 'ok' : 'bad'}:${table.drawn.join(',')}">${result.fail ? '자동 실패' : result.success ? '성공' : '실패'}</b>`;
    return (
      `<section class="rtest"><div class="testhead">${faceHtml(seat)}<b>${escape(seat.name)} · ${label}</b>` +
      (target ? `<span class="hint">대상: ${escape(target)}</span>` : '') +
      '<span class="sp"></span><button class="ghost mini" data-do="testEnd">판정 끝내기</button></div>' +
      `<div class="sum"><span class="part"><small>${skillIcon(skill)} ${MKH.text.ICONS[skill]}</small><b>${result.base}</b></span>` +
      `<span class="part"><small>올린 카드</small><b>+${result.icons}</b></span>` +
      counter('testMod', test.mod, '보정') +
      `<span class="part"><small>토큰</small><b>${result.drawn ? result.tokenSum : '?'}</b></span>` +
      `<span class="part total"><small>합</small><b>${result.total}</b></span><span class="versus">대</span>` +
      counter('testDifficulty', test.difficulty, '난이도') +
      verdict +
      '</div>' +
      `<div class="bar"><button data-do="tokenDraw">토큰 뽑기</button><div class="drawn">${table.drawn.map(drawnChip).join('')}</div>` +
      redrawButtons(table) +
      outcomeButtons(table, result) +
      '</div>' +
      (result.unknown ? '<p class="hint">글에서 숫자를 못 읽은 토큰이 있어요. 「보정」으로 맞춰 주세요.</p>' : '') +
      tokenNotes(table) +
      '<p class="hint">손의 카드를 누르면 바로 판정에 올라가요. 한 번 더 누르면 내려와요.</p></section>'
    );
  }

  /* ── 아래: 조사자 현황판 ── */
  function pips(count, total) {
    return Array.from({ length: Math.max(count, total) }, (unused, index) => `<i class="pip${index < count ? ' on' : ''}"></i>`).join('');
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

  function turnLabel(table, seat) {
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
      (seat.id === table.active ? ' turn' : '') +
      (seat.done ? ' done' : '') +
      (seat.id === shownId ? ' shown' : '');
    const actionPips = Array.from(
      { length: Math.max(3, seat.actions) },
      (unused, index) => `<i class="mpip${index < seat.actions ? ' on' : ''}"></i>`,
    );
    return (
      `<button class="${classes}" data-do="seatShow" data-id="${escape(seat.id)}" title="눌러서 이 조사자의 매트 보기" data-fx="${escape(hurtKeys(seat))}">` +
      `<span class="sctop">${faceHtml(seat)}<span class="seatname"><b>${escape(seat.name)}</b>` +
      `<small>${place ? escape(cardOf(place.code).name) : '장소 없음'}</small></span><span class="turntag">${turnLabel(table, seat)}</span></span>` +
      `<span class="scbars">${miniBarHtml('hp', 'damage', '피해', seat.damage, card.health)}${miniBarHtml('san', 'horror', '공포', seat.horror, card.sanity)}</span>` +
      `<span class="scstats">${miniStatHtml('res', 'resource', '자원', seat.resources)}${miniStatHtml('clu', 'clue', '단서', seat.clues)}` +
      `<span class="ministat act">${glyph('action')}<small>행동</small><span class="mpips">${actionPips.join('')}</span></span>` +
      `<span class="ministat cards"><small>손</small><b>${seat.hand.length}</b><small>덱</small><b>${seat.deck.length}</b></span></span></button>`
    );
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
  /* 자산 슬롯: [카드 자료의 슬롯 이름, 칸 수, 늘 보이는가]. 표에 없는 슬롯 · 슬롯 없는 자산은 「그 밖」 칸으로 간다. */
  const SLOTS = [
    ['손', 2, true],
    ['마법', 2, true],
    ['액세서리', 1, true],
    ['신체', 1, true],
    ['조력자', 1, true],
    ['타로', 1, false],
    ['머리', 1, false],
  ];
  const NO_SLOT = '그 밖';

  /* 카드가 차지하는 슬롯들: 「손 x2. 마법」 → [['손', 2], ['마법', 1]] */
  function slotsOf(card) {
    return String(card.slot || '')
      .split('.')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const [name, times] = part.split(/\s*x\s*/);
        return [name, Number(times) || 1];
      });
  }

  /* 카드 한 장 + 그 아래 바로 누르는 단추(소진 · 준비, 토큰 − +). zone = 'play' | 'threat' */
  function boardCardHtml(zone, item, canAct) {
    const id = zone + ':' + item.uid;
    const controls = canAct
      ? `<div class="cardctl"><button class="ctl exh" data-do="cardExhaust" data-id="${id}" title="${item.exhausted ? '준비시키기' : '소진시키기(사용)'}">${item.exhausted ? '준비' : '소진'}</button>` +
        `<button class="ctl" data-do="cardToken" data-id="${id}" data-by="-1" title="토큰 −1">−</button><b title="토큰(탄약 · 충전 · 피해)">${item.tokens || 0}</b>` +
        `<button class="ctl" data-do="cardToken" data-id="${id}" data-by="1" title="토큰 +1">+</button></div>`
      : '';
    const sealed = (item.sealed || []).length ? `<div class="sealed" title="봉인한 토큰">${item.sealed.map(tokenChip).join('')}</div>` : '';
    return `<div class="bcard${item.exhausted ? ' exhausted' : ''}">${cardHtml(item.code, { action: 'zoneCard', id, tilt: item.exhausted, fx: 'play:' + item.uid })}${sealed}${controls}</div>`;
  }

  function slotBoxHtml(name, limit, items, used, canAct) {
    const cards = items.map((item) => boardCardHtml('play', item, canAct)).join('');
    const count = limit ? `<i class="${used > limit ? 'over' : ''}">${used} / ${limit}</i>` : '';
    return `<div class="slotbox${items.length ? '' : ' empty'}"><div class="slothead"><small>${escape(name)}</small>${count}</div><div class="cards">${cards}</div></div>`;
  }

  /* 플레이 영역을 슬롯별 칸으로. 카드는 첫 슬롯의 칸에 놓이고, 차지한 수는 걸친 슬롯마다 센다(넘치면 붉게). */
  function playAreaHtml(seat, canAct) {
    const boxes = new Map(SLOTS.map(([name]) => [name, []]).concat([[NO_SLOT, []]]));
    const used = new Map();
    seat.play.forEach((item) => {
      const slots = slotsOf(cardOf(item.code));
      slots.forEach(([name, times]) => used.set(name, (used.get(name) || 0) + times));
      const home = slots.length && boxes.has(slots[0][0]) ? slots[0][0] : NO_SLOT;
      boxes.get(home).push(item);
    });
    const shown = SLOTS.filter(([name, , always]) => always || boxes.get(name).length).map(([name, limit]) =>
      slotBoxHtml(name, limit, boxes.get(name), used.get(name) || 0, canAct),
    );
    return `<div class="playarea">${shown.join('')}${slotBoxHtml(NO_SLOT, 0, boxes.get(NO_SLOT), 0, canAct)}</div>`;
  }

  function threatHtml(seat, canAct) {
    const cards = seat.threat.map((item) => boardCardHtml('threat', item, canAct)).join('');
    return `<div class="threatarea"><div class="slothead"><small>위협 영역</small></div><div class="cards">${cards || '<span class="hint">비어 있어요.</span>'}</div></div>`;
  }

  /* 손 카드의 움직임 열쇠: 같은 카드가 여러 장이면 몇 번째인지까지(앞의 카드를 내도 뒤의 카드가 새 카드로 보이지 않게). */
  function handKey(hand, index) {
    const nth = hand.slice(0, index).filter((code) => code === hand[index]).length;
    return 'hand:' + hand[index] + ':' + nth;
  }

  function handHtml(table, seat, canSee) {
    if (!canSee) {
      return `<div class="hand closed">${seat.hand.map(() => '<div class="tcard"><div class="pcard cardback"></div></div>').join('')}</div>`;
    }
    const committed = table.test && table.test.seat === seat.id ? table.test.committed : [];
    const cards = seat.hand.map((code, index) =>
      cardHtml(code, { action: 'handCard', id: String(index), lift: committed.includes(index), fx: handKey(seat.hand, index) }),
    );
    return `<div class="hand">${cards.join('') || '<span class="hint">손이 비었어요.</span>'}</div>`;
  }

  function skillsHtml(card) {
    return SKILL_LABELS.map(
      ([key, label]) =>
        `<span class="skill s-${key}" title="${label}">${skillIcon(key)}<small>${label}</small><b>${card['skill_' + key] || 0}</b></span>`,
    ).join('');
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
  function vitalsHtml(seat, card) {
    const damage = trackHtml('hp', 'damage', 'seatDamage', '피해 / 체력', seat.damage, card.health, '', `hurt:${seat.id}=${seat.damage}`);
    const horror = trackHtml('san', 'horror', 'seatHorror', '공포 / 정신력', seat.horror, card.sanity, '', `fear:${seat.id}=${seat.horror}`);
    return `<div class="vitals">${damage}${horror}</div>`;
  }

  function poolHtml(kind, glyphName, action, label, value) {
    return (
      `<div class="pool ${kind}" title="${label}">${glyph(glyphName)}<button class="ctl" data-do="${action}" data-by="-1">−</button><b>${value}</b>` +
      `<button class="ctl" data-do="${action}" data-by="1">+</button></div>`
    );
  }

  /* 행동 구슬: 누르면 그 자리까지 쓰거나 되돌린다. */
  function actionPipsHtml(seat) {
    const total = Math.max(3, seat.actions);
    const buttons = Array.from(
      { length: total },
      (unused, index) =>
        `<button class="apip${index < seat.actions ? ' on' : ''}" data-do="seatPip" data-id="${index}" aria-label="행동 ${index + 1}">${glyph('action')}</button>`,
    );
    return (
      '<div class="actions" title="남은 행동 — 구슬을 누르면 쓰거나 되돌리고, − + 로 수를 줄이거나 늘려요">' +
      `<button class="ctl" data-do="seatActions" data-by="-1">−</button>${buttons.join('')}<button class="ctl" data-do="seatActions" data-by="1">+</button></div>`
    );
  }

  function matHead(seat) {
    const card = cardOf(seat.code);
    return (
      `<header class="mathead"><button class="whois" data-do="zoom" data-id="${escape(seat.code)}" title="조사자 카드 보기">${faceHtml(seat, 'big')}` +
      `<span class="matname"><b>${escape(seat.name)}</b><small>${escape(card.name)}${card.subname ? ' · ' + escape(card.subname) : ''}</small></span></button>` +
      `<div class="skills">${skillsHtml(card)}</div>` +
      vitalsHtml(seat, card) +
      `<div class="pools">${poolHtml('res', 'resource', 'seatResources', '자원', seat.resources)}${poolHtml('clu', 'clue', 'seatClues', '단서', seat.clues)}</div>` +
      `${actionPipsHtml(seat)}</header>`
    );
  }

  /* 행동 줄: 자기 차례에 누르는 것들. 행동이 드는 것에는 구슬 표시를 붙인다. */
  const MAT_ACTIONS = [
    ['testMenu', '판정', false],
    ['tokenDraw', '혼돈 토큰 뽑기', false],
    ['encounterDraw', '조우 카드 뽑기', false],
    ['seatDraw', '카드 뽑기', true],
    ['seatGain', '자원 +1', true],
  ];

  function matActionsHtml(seat) {
    const buttons = MAT_ACTIONS.map(
      ([action, label, costs]) =>
        `<button class="act${costs ? ' costs' : ''}" data-do="${action}"${costs ? ' title="행동 1"' : ''}>${label}${costs ? glyph('action') : ''}</button>`,
    );
    const own = MKH.auto
      .buttons(seat.code)
      .map(
        (button, index) =>
          `<button class="act card" data-do="seatButton" data-id="${index}" title="조사자 카드의 단추">${escape(button.label)}</button>`,
      );
    return `<div class="matacts">${buttons.concat(own).join('')}<span class="sp"></span><button class="endturn" data-do="endTurn">${seat.done ? '턴 되돌리기' : '턴 끝내기'}</button></div>`;
  }

  /* 표정 · 감정 줄: 이 조사자의 표정(스탠딩)을 바꾸고, 대사 없이 감정 연출을 낸다 — 판 양옆 대사창에 뜬다.
     12-09 망령 「표정 감정표현 기능도 쓰기 쉽게」: 채팅에 「@표정」 · 「!감정」을 치지 않아도 단추로. 목록은 웹툴이 준다(room/host.js moods). */
  function moodBarHtml(seat) {
    const { labels, active, emotes } = MKH.host.moods(seat.id);
    const stands = labels.map(
      (label, index) =>
        `<button class="mood${index === active ? ' on' : ''}" data-do="standPick" data-id="${index}">${escape(label || '표정')}</button>`,
    );
    const emoteButtons = emotes.map(([key, name]) => `<button class="mood emo" data-do="emote" data-id="${escape(key)}">${escape(name)}</button>`);
    const standPart = stands.length > 1 ? `<small>표정</small>${stands.join('')}<i class="moodsep"></i>` : '';
    return `<div class="moodbar">${standPart}<small>감정</small>${emoteButtons.join('')}</div>`;
  }

  function matHtml(table, seat, { canAct, canSeeHand }) {
    if (!seat) {
      return '';
    }
    const top = seat.discard[seat.discard.length - 1];
    const classes =
      'rmat f-' + escape(cardOf(seat.code).faction_code || 'neutral') + (seat.done ? ' done' : '') + (seat.id === table.active ? ' turn' : '');
    return (
      `<section class="${classes}" data-seat="${escape(seat.id)}">${matHead(seat)}${canAct ? matActionsHtml(seat) + moodBarHtml(seat) : ''}` +
      `<div class="matbody">${playAreaHtml(seat, canAct)}${threatHtml(seat, canAct)}</div>` +
      `<div class="handrow"><div class="pilebox">${backHtml('덱', seat.deck.length, 'deckMenu')}</div>${handHtml(table, seat, canSeeHand)}<div class="pilebox">` +
      (top
        ? cardHtml(top, { action: 'discardMenu', badge: `<span class="foehp">${seat.discard.length}</span>` })
        : '<div class="tcard ghostcard"><small>버린 더미</small></div>') +
      '</div></div></section>'
    );
  }

  function logHtml(table) {
    return `<details class="rlog"><summary>탁자 기록 <span class="hint">${escape(table.log[0] || '')}</span></summary>${table.log.map((line) => `<p>${escape(line)}</p>`).join('')}</details>`;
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

  return {
    tokenLabel,
    tokenChip,
    cardHtml,
    counter,
    glyph,
    skillIcon,
    trackHtml,
    faceHtml,
    topHtml,
    boardHtml,
    slotsHtml,
    testHtml,
    seatsHtml,
    matHtml,
    logHtml,
    emptyHtml,
  };
})();
