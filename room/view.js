/* 탁자를 그린다(글만 만든다 — 눌림은 room/table.js, 창은 room/dialogs.js). 눌리는 것에는 data-do="동작" 과 data-id 를 단다.
   12-09 망령 「보드 꼬라지가 왜 저래? 아캄호러 몰라?」: 목록 · 입력 칸이 아니라 실제 탁자처럼 —
   위에 주요사건 · 주요목적 · 조우 덱 · 혼돈 주머니, 가운데 펠트에 장소 카드(공개 전 / 뒤 면)와 길 · 토큰 · 조사자 말 · 적, 아래에 조사자 현황판과 매트.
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

  function tokenLabel(token) {
    return MKH.text.ICONS[token] || token.replace('-', '−');
  }

  function tokenChip(token) {
    return `<span class="chaos t-${escape(token.replace(/[^a-z_]/g, '') || 'num')}">${escape(tokenLabel(token))}</span>`;
  }

  /* 카드 한 장(그림). 눌리면 data-do 동작. tilt = 소진해서 눕힌 카드, lift = 판정에 올린 카드. */
  function cardHtml(code, { action = 'zoom', id = code, tilt = false, lift = false, badge = '', back = false } = {}) {
    const classes = 'tcard' + (tilt ? ' tilt' : '') + (lift ? ' lift' : '');
    return `<button class="${classes}" data-do="${action}" data-id="${escape(id)}">${MKH.locmap.sprite(code, { back, extra: badge })}</button>`;
  }

  function backHtml(label, count, action, id = '') {
    return `<button class="tcard pile" data-do="${action}" data-id="${escape(id)}"><div class="pcard cardback"><b>${count}</b><span class="pcname">${escape(label)}</span></div></button>`;
  }

  /* 가로 카드(주요사건 · 주요목적)는 시트에 누워 있어 돌려 세운다. */
  function sidewaysHtml(code, action) {
    return `<button class="tcard sideways" data-do="${action}" data-id="${escape(code)}">${MKH.locmap.sprite(code)}</button>`;
  }

  function counter(action, value, label, limit) {
    return (
      `<span class="count"><small>${escape(label)}</small><button class="ghost mini" data-do="${action}" data-by="-1">−</button>` +
      `<b>${value}${limit ? '<i>/' + limit + '</i>' : ''}</b><button class="ghost mini" data-do="${action}" data-by="1">+</button></span>`
    );
  }

  /* ── 위 띠: 주요사건 · 주요목적 · 조우 덱 · 혼돈 주머니 · 단계 ── */
  function threadHtml(table, deckName, label) {
    const deck = table[deckName];
    const code = deck.codes[deck.at];
    if (!code) {
      return '';
    }
    const doom =
      deckName === 'agenda' ? counter('agendaDoom', rules().totalDoom(table), '파멸', rules().doomLimit(table)) : '<span class="count"></span>';
    const last = deck.at >= deck.codes.length - 1;
    return (
      `<div class="thread"><div class="threadhead"><b>${label} ${deck.at + 1}/${deck.codes.length}</b>` +
      `<button class="ghost mini" data-do="advance" data-id="${deckName}"${last ? ' disabled' : ''}>넘기기</button></div>` +
      sidewaysHtml(code, 'zoom') +
      doom +
      '</div>'
    );
  }

  function encounterHtml(table) {
    const cards = rules()
      .shownList(table)
      .map((item, index) =>
        cardHtml(item.code, {
          action: 'shownCard',
          id: String(index),
          badge: table.seats[item.seat] ? faceHtml(table.seats[item.seat], 'tiny') : '',
        }),
      );
    const shown = cards.join('') || '<div class="tcard ghostcard"></div>';
    return (
      '<div class="thread"><div class="threadhead"><b>조우 덱</b><button class="ghost mini" data-do="encounterMenu">더 보기</button></div><div class="piles">' +
      backHtml('조우 덱', table.enc.deck.length, 'encounterDraw') +
      shown +
      `</div><span class="count"><small>버린 더미 ${table.enc.discard.length}장</small></span></div>`
    );
  }

  function bagHtml(table) {
    const drawn = table.drawn.length ? table.drawn.map(tokenChip).join('') : '<span class="hint">뽑은 토큰이 없어요.</span>';
    return (
      '<div class="thread bag"><div class="threadhead"><b>혼돈 주머니</b><button class="ghost mini" data-do="bagMenu">주머니</button></div>' +
      `<button class="bagbtn" data-do="tokenDraw"><b>${table.bag.length}</b><small>토큰 뽑기</small></button>` +
      `<div class="drawn">${drawn}</div>` +
      (table.drawn.length ? '<button class="ghost mini" data-do="tokenReturn">돌려놓기</button>' : '') +
      '</div>'
    );
  }

  function phaseHtml(table) {
    const steps = rules().PHASES.map((name, index) => `<span class="step${index === table.phase ? ' on' : ''}">${name}</span>`);
    const helpers = PHASE_HELPERS[table.phase].map(([action, label]) => `<button class="mini" data-do="${action}">${label}</button>`);
    return (
      `<div class="thread phase"><div class="threadhead"><b>${escape(table.name)}</b><button class="ghost mini" data-do="tableMenu">탁자</button></div>` +
      `<div class="round">라운드 <b>${table.round}</b></div><div class="steps">${steps.join('')}</div>` +
      `<div class="bar">${helpers.join('')}<button data-do="nextPhase">다음 단계</button></div></div>`
    );
  }

  function topHtml(table) {
    return (
      '<section class="rtop">' +
      threadHtml(table, 'agenda', '주요사건') +
      threadHtml(table, 'act', '주요목적') +
      encounterHtml(table) +
      bagHtml(table) +
      phaseHtml(table) +
      '</section>'
    );
  }

  /* ── 가운데: 장소 판 ── */
  function faceHtml(seat, extraClass = '') {
    const faction = cardOf(seat.code).faction_code || 'neutral';
    const style = seat.portrait ? ` style="background-image:url('${escape(encodeURI(seat.portrait))}')"` : '';
    const letter = seat.portrait ? '' : escape(seat.name.slice(0, 1));
    return `<span class="face f-${escape(faction)} ${extraClass}"${style} title="${escape(seat.name)}">${letter}</span>`;
  }

  function enemyHtml(table, enemy) {
    const card = cardOf(enemy.code);
    const health = rules().enemyHealth(table, card);
    const engaged = table.seats[enemy.engaged];
    const badge = `<span class="foehp">${enemy.damage}/${health || '?'}</span>` + (engaged ? faceHtml(engaged, 'tiny') : '');
    return cardHtml(enemy.code, { action: 'enemy', id: enemy.uid, tilt: enemy.exhausted, badge });
  }

  function placeInner(table, place) {
    const here = rules()
      .seatList(table)
      .filter((seat) => seat.at === place.uid);
    const foes = table.enemies.filter((enemy) => enemy.at === place.uid);
    const tokens =
      (place.clues ? `<span class="tok clue" title="단서">${place.clues}</span>` : '') +
      (place.doom ? `<span class="tok doom" title="파멸">${place.doom}</span>` : '');
    return (
      `<div class="toks">${tokens}</div>` +
      `<div class="minis">${here.map((seat) => faceHtml(seat, seat.id === table.active ? 'turn' : '')).join('')}</div>` +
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

  /* 빈 칸 단추는 배치도(mapbox) 안에 같이 놓여야 하므로, 판을 한 칸 넓혀 그린 뒤 끼워 넣는다. */
  function boardHtml(table, picking) {
    const places = table.places.map((place) =>
      Object.assign({}, place, { inner: placeInner(table, place), attrs: `data-do="place" data-id="${place.uid}"` }),
    );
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
      : `<b class="verdict ${result.success ? 'ok' : 'bad'}">${result.fail ? '자동 실패' : result.success ? '성공' : '실패'}</b>`;
    return (
      `<section class="rtest"><div class="testhead">${faceHtml(seat)}<b>${escape(seat.name)} · ${label}</b>` +
      (target ? `<span class="hint">대상: ${escape(target)}</span>` : '') +
      '<span class="sp"></span><button class="ghost mini" data-do="testEnd">판정 끝내기</button></div>' +
      `<div class="sum"><span class="part"><small>${MKH.text.ICONS[skill]}</small><b>${result.base}</b></span>` +
      `<span class="part"><small>올린 카드</small><b>+${result.icons}</b></span>` +
      counter('testMod', test.mod, '보정') +
      `<span class="part"><small>토큰</small><b>${result.drawn ? result.tokenSum : '?'}</b></span>` +
      `<span class="part total"><small>합</small><b>${result.total}</b></span><span class="versus">대</span>` +
      counter('testDifficulty', test.difficulty, '난이도') +
      verdict +
      '</div>' +
      `<div class="bar"><button data-do="tokenDraw">토큰 뽑기</button><div class="drawn">${table.drawn.map(tokenChip).join('')}</div>` +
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

  function seatChip(table, seat, shownId) {
    const card = cardOf(seat.code);
    const classes = 'seatchip f-' + escape(card.faction_code || 'neutral') + (seat.id === table.active ? ' turn' : '') + (seat.done ? ' done' : '');
    return (
      `<button class="${classes}${seat.id === shownId ? ' shown' : ''}" data-do="seatShow" data-id="${escape(seat.id)}">${faceHtml(seat)}` +
      `<span class="seatname"><b>${escape(seat.name)}</b><small>${seat.done ? '턴 끝' : seat.id === table.active ? '지금 턴' : '대기'}</small></span>` +
      `<span class="vital hp" title="피해 / 체력">${seat.damage}/${card.health || '?'}</span>` +
      `<span class="vital san" title="공포 / 정신력">${seat.horror}/${card.sanity || '?'}</span>` +
      `<span class="vital res" title="자원">${seat.resources}</span><span class="vital clu" title="단서">${seat.clues}</span>` +
      `<span class="pips" title="남은 행동">${pips(seat.actions, 3)}</span></button>`
    );
  }

  function seatsHtml(table, shownId) {
    const chips = rules()
      .seatList(table)
      .map((seat) => seatChip(table, seat, shownId));
    return `<section class="rseats">${chips.join('') || '<span class="hint">앉은 조사자가 없어요. 「탁자」에서 조사자를 불러와 주세요.</span>'}</section>`;
  }

  /* ── 매트: 한 조사자의 위협 영역 · 플레이 영역 · 손 · 덱 · 버린 더미 ── */
  function zoneHtml(seat, zone, label) {
    const cards = seat[zone].map((item) => {
      const badge = item.tokens ? `<span class="foehp">${item.tokens}</span>` : '';
      return cardHtml(item.code, { action: 'zoneCard', id: zone + ':' + item.uid, tilt: item.exhausted, badge });
    });
    return `<div class="zone ${zone}"><small>${label}</small><div class="cards">${cards.join('') || '<span class="hint">비어 있어요.</span>'}</div></div>`;
  }

  function handHtml(table, seat, canSee) {
    if (!canSee) {
      return `<div class="hand closed">${seat.hand.map(() => '<div class="tcard"><div class="pcard cardback"></div></div>').join('')}</div>`;
    }
    const committed = table.test && table.test.seat === seat.id ? table.test.committed : [];
    const cards = seat.hand.map((code, index) => cardHtml(code, { action: 'handCard', id: String(index), lift: committed.includes(index) }));
    return `<div class="hand">${cards.join('') || '<span class="hint">손이 비었어요.</span>'}</div>`;
  }

  function skillsHtml(card) {
    return SKILL_LABELS.map(([key, label]) => `<span class="skill"><small>${label}</small><b>${card['skill_' + key] || 0}</b></span>`).join('');
  }

  function matHead(table, seat, canAct) {
    const card = cardOf(seat.code);
    const turn = seat.done ? '턴 되돌리기' : '턴 끝내기';
    const buttons = canAct
      ? '<button class="mini" data-do="testMenu">판정</button><button class="mini" data-do="seatDraw" title="행동 1">카드 뽑기</button>' +
        `<button class="mini" data-do="seatGain" title="행동 1">자원 +1</button><button data-do="endTurn">${turn}</button>`
      : '';
    return (
      `<header class="mathead">${faceHtml(seat, 'big')}<div class="matname"><b>${escape(seat.name)}</b><small>${escape(card.name)}</small></div>` +
      `<div class="skills">${skillsHtml(card)}</div><span class="sp"></span>` +
      counter('seatDamage', seat.damage, '피해', card.health) +
      counter('seatHorror', seat.horror, '공포', card.sanity) +
      counter('seatResources', seat.resources, '자원') +
      counter('seatClues', seat.clues, '단서') +
      counter('seatActions', seat.actions, '행동') +
      `<button class="ghost mini" data-do="zoom" data-id="${escape(seat.code)}">조사자 카드</button>${buttons}</header>`
    );
  }

  function matHtml(table, seat, { canAct, canSeeHand }) {
    if (!seat) {
      return '';
    }
    const top = seat.discard[seat.discard.length - 1];
    const classes = 'rmat f-' + escape(cardOf(seat.code).faction_code || 'neutral') + (seat.done ? ' done' : '') + (canAct ? '' : ' readonly');
    return (
      `<section class="${classes}" data-seat="${escape(seat.id)}">${matHead(table, seat, canAct)}` +
      `<div class="zones">${zoneHtml(seat, 'threat', '위협 영역')}${zoneHtml(seat, 'play', '플레이 영역')}</div>` +
      `<div class="handrow">${backHtml('덱', seat.deck.length, 'deckMenu')}${handHtml(table, seat, canSeeHand)}` +
      (top
        ? cardHtml(top, { action: 'discardMenu', badge: `<span class="foehp">${seat.discard.length}</span>` })
        : '<div class="tcard ghostcard"><small>버린 더미</small></div>') +
      '</div></section>'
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
