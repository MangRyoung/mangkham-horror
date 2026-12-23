/* 덱 창 · 더미 창을 그린다(글만 만든다 — 눌림은 room/table/035_piles.js). 12-23 22:11 망령 「스킬체크/덱 ui나 구조, 조작 더 개선」:
   ① 덱 창(deckHtml) · 조우 덱 창(encounterHtml) — 메뉴 → 장수 창 → 카드 창 세 번이던 것을 한 창에 모은다: 할 일마다 한 줄, 장수는 그 줄의 숫자 단추.
   ② 더미 창(pileHtml) — 카드를 눌러 고르고(여러 장, 고른 차례가 번호로) 아래 붙은 한 줄에서 옮긴다. 전에는 카드마다 단추가 네댓 줄씩 달려 한 장씩만 옮겼다. */
MKH.deckview = (function () {
  const { escape } = MKH.text;
  const view = () => MKH.tableview;
  const cardOf = (code) => MKH.data.card(code) || { name: code, code };

  /* 줄마다 고를 수 있는 장수(카드 효과에 흔한 수). 덱보다 많은 수는 뺀다. */
  const DRAW_COUNTS = [1, 2, 3, 4, 5];
  const LOOK_COUNTS = [1, 2, 3, 5, 6, 9, 12];
  const MILL_COUNTS = [1, 2, 3, 4, 5, 6, 8, 10];

  function chip(action, id, label, { title = '', main = false } = {}) {
    return `<button class="deckchip${main ? '' : ' ghost'}" data-do="${action}" data-id="${escape(id)}"${title ? ` title="${escape(title)}"` : ''}>${escape(label)}</button>`;
  }

  /* 장수 단추들. most = 있는 장수(그보다 많은 수는 뺀다). */
  function countChips(action, counts, most, { before = '', what = '' } = {}) {
    return counts
      .filter((count) => count <= most)
      .map((count) => chip(action, before + count, String(count), { title: what ? what + ' ' + count + '장' : '' }));
  }

  function row(label, hint, chips) {
    return chips.length
      ? `<div class="deckrow"><b>${escape(label)}</b><span class="deckchips">${chips.join('')}</span>${hint ? `<small>${escape(hint)}</small>` : ''}</div>`
      : '';
  }

  /* 왼쪽의 덱 뒷면(누르면 뽑기)과 버린 더미 맨 위 카드(누르면 그 더미). */
  function deckArt(label, count, drawDo, discard, discardDo) {
    const top = discard.codes.length
      ? view().cardHtml(discard.codes[discard.top], {
          action: discardDo.action,
          id: discardDo.id,
          badge: `<span class="foehp">${discard.codes.length}</span>`,
        })
      : '<div class="deckempty">버린 더미 0</div>';
    return `<div class="deckart">${view().backHtml(label, count, drawDo.action, drawDo.id)}${top}</div>`;
  }

  function board(art, rows, more) {
    const small = more.length ? `<div class="deckmore">${more.join('')}</div>` : '';
    return `<div class="deckboard">${art}<div class="deckrows">${rows.join('')}${small}</div></div>`;
  }

  /* 조사자의 덱. canSee = 이 덱을 들여다봐도 되는 사람. sideDecks = [[id, 글]](따로 덱 · 밑 카드). */
  function deckHtml({ seat, canSee, sideDecks }) {
    const size = seat.deck.length;
    const look = countChips('deckLook', LOOK_COUNTS, size - 1, { what: '맨 위' }).concat(size ? [chip('deckLook', String(size), '전체')] : []);
    const shuffles = [chip('deckDo', 'shuffle', '덱 섞기')].concat(
      seat.discard.length ? [chip('deckDo', 'shuffleAll', '버린 더미 ' + seat.discard.length + '장까지 섞기')] : [],
    );
    const more = sideDecks
      .map(([id, label]) => chip('deckDo', id, label))
      .concat([
        chip('deckDo', 'weakness', '무작위 기본 약점 넣기…', { title: '특성을 골라 손이나 덱에 — 끝낼 때 시트 덱에도 들어가요' }),
        chip('deckDo', 'swap', '조사자 카드 바꾸기…', { title: '이스인의 육신처럼 조사자 카드가 바뀔 때' }),
      ])
      .concat(size ? [chip('deckDo', 'topFoe', '맨 위 카드를 뒷면 적으로')] : []);
    return board(
      deckArt(
        '뽑기',
        size,
        { action: 'deckDraw', id: '1' },
        { codes: seat.discard, top: seat.discard.length - 1 },
        { action: 'discardMenu', id: '' },
      ),
      [
        row('뽑기', '카드 효과로 — 행동을 쓰지 않아요', countChips('deckDraw', DRAW_COUNTS, Math.max(size, 1), { what: '손으로' })),
        canSee
          ? row('위에서 보기', '본 뒤 골라서 손 · 위 · 밑 · 다른 곳으로', look)
          : row('위에서 보기', '', ['<span class="hint">남의 덱은 볼 수 없어요</span>']),
        row('위에서 버리기', '', countChips('deckMill', MILL_COUNTS, size, { what: '맨 위' })),
        row('무작위 버리기', '손에서', countChips('handRandom', DRAW_COUNTS, seat.hand.length, { what: '손에서 무작위로' })),
        row('섞기', '', shuffles),
      ],
      more,
    );
  }

  /* 조우 덱. drawer = 지금 매트에 보이는 조사자(「뽑기」는 그 사람이). */
  function encounterHtml({ enc, drawer }) {
    const size = enc.deck.length;
    const buried = enc.discard.length;
    const finds = [chip('encounterDo', 'both', '덱 · 버린 더미'), chip('encounterDo', 'search', '덱만')].concat(
      buried ? [chip('encounterDo', 'discard', '버린 더미 ' + buried + '장')] : [],
    );
    const shuffles = [chip('encounterDo', 'shuffle', '덱 섞기')].concat(buried ? [chip('encounterDo', 'shuffleAll', '버린 더미까지 섞기')] : []);
    return board(
      deckArt(
        '조우 덱',
        size,
        { action: 'encounterDraw', id: '' },
        { codes: enc.discard, top: buried - 1 },
        { action: 'encounterDo', id: 'discard' },
      ),
      [
        drawer ? row('뽑기', '', [chip('encounterDraw', '', drawer.name + ' — 한 장 뽑아 처리', { main: true })]) : '',
        row('위에서 보기', '차례 그대로 — 순서를 바꾸거나 골라 버려요', countChips('encTopLook', LOOK_COUNTS, size, { what: '맨 위' })),
        row('위에서 버리기', '', countChips('encounterDo', MILL_COUNTS, size, { before: 'top', what: '맨 위' })),
        row('카드 찾기', '덱 차례는 숨기고 이름 차례로', finds),
        row('섞기', '', shuffles),
      ],
      [chip('encounterDo', 'setAside', '조우 세트 통째로 따로 두기…'), chip('encounterDo', 'setGone', '조우 세트 통째로 게임에서 빼기…')],
    );
  }

  /* ── 더미 창 ── */
  /* 이 장수를 넘으면 종류 딱지와 이름 칸으로 거른다. */
  const FILTER_FROM = 9;

  /* takes 가 둘 이상이면 카드를 눌러 고르는 창(한 장짜리 일 하나면 전처럼 카드 밑 단추가 빠르다). */
  function picksCards({ takes = [], codes }) {
    return takes.length > 1 && codes.length > 0;
  }

  function filterHtml({ codes, filter = {} }) {
    const types = [];
    codes.forEach((code) => {
      const type = cardOf(code).type_code || '';
      const known = types.find((item) => item.type === type);
      if (known) {
        known.count += 1;
      } else {
        types.push({ type, count: 1 });
      }
    });
    const chips = [`<button class="deckchip${filter.type ? ' ghost' : ''}" data-do="pileType" data-id="">모두 ${codes.length}</button>`].concat(
      types.map(
        ({ type, count }) =>
          `<button class="deckchip${filter.type === type ? '' : ' ghost'}" data-do="pileType" data-id="${escape(type)}">${escape(MKH.data.nameOf('types', type))} ${count}</button>`,
      ),
    );
    return (
      `<div class="pilefilter"><input type="search" data-pilefind="1" value="${escape(filter.word || '')}" placeholder="이름 · 특성" aria-label="이름이나 특성으로 거르기">` +
      `${types.length > 1 ? chips.join('') : ''}</div>`
    );
  }

  /* 거르는 글에 맞는지(이름 · 특성 — 한국어 · 영어). */
  function fits(code, { type = '', word = '' }) {
    const card = cardOf(code);
    const words = [card.name, card.name_en, card.traits, card.traits_en].join(' ').toLowerCase();
    return (!type || card.type_code === type) && words.includes(word.trim().toLowerCase());
  }

  /* 고르는 창의 아래 줄: 고른 카드로 할 일. many = 여러 장을 한 번에 할 수 있는 일인지(table/035_piles.js MANY). */
  function pickBar({ codes, takes, picks, many }) {
    if (!picks.length) {
      return `<div class="pickbar"><span class="hint">카드를 눌러 고르세요. 여러 장도 돼요.<span class="twicehint"> 두 번 누르면 바로 「${escape(takes[0][1])}」.</span></span></div>`;
    }
    const words =
      picks.length === 1
        ? `<b>${escape(cardOf(codes[picks[0]]).name)}</b>${`<button class="ghost mini" data-do="zoom" data-id="${escape(codes[picks[0]])}">크게</button>`}`
        : `<b>${picks.length}장</b><button class="ghost mini" data-do="pileClear">모두 풀기</button>`;
    const buttons = takes
      .map(([action, label], index) => {
        const off = picks.length > 1 && !many(action);
        return `<button class="${index ? 'ghost' : ''}" data-do="pileTake" data-id="${index}"${off ? ' disabled title="한 장씩만 할 수 있어요"' : ''}>${escape(label)}</button>`;
      })
      .join('');
    return `<div class="pickbar"><span class="pickwho">${words}</span><span class="picktakes">${buttons}</span></div>`;
  }

  /* takes = 고른 카드로 할 일 [[동작, 글, (id 앞에 붙일 말)], …] — 없으면 보기만, 하나면 카드마다 단추.
     marks = 골라 둔 카드의 자리들(멀리건 — 단추 글이 markedLabel 로). picks · filter = 이 창에서 고르는 중인 것(dialogs.editPile). */
  function pileHtml(args) {
    const { codes, takes = [], note = '', foot = '', big = false, marks = [], markedLabel = '', head = '', picks = [], filter = {} } = args;
    const picking = picksCards(args);
    const cards = codes.map((code, index) => {
      const at = picks.indexOf(index);
      const hidden = fits(code, filter) ? '' : ' hidden';
      if (picking) {
        const badge = at < 0 ? '' : `<span class="picknum">${picks.length > 1 ? at + 1 : '✓'}</span>`;
        return `<div class="pilecard${at < 0 ? '' : ' picked'}" data-at="${index}"${hidden}>${view().cardHtml(code, { action: 'pilePick', id: String(index), badge })}</div>`;
      }
      const marked = marks.includes(index);
      const pick = takes
        .map(
          ([action, label, prefix]) =>
            `<button class="${marked ? '' : 'ghost '}mini" data-do="${action}" data-id="${prefix ? escape(prefix) + ':' : ''}${index}">${marked && markedLabel ? markedLabel : label}</button>`,
        )
        .join('');
      return `<div class="pilecard${marked ? ' marked' : ''}" data-at="${index}"${hidden}>${view().cardHtml(code)}${pick}</div>`;
    });
    return (
      head +
      (codes.length > FILTER_FROM && !head.includes('type="search"') ? filterHtml({ codes, filter }) : '') +
      (note ? `<p class="hint">${escape(note)}</p>` : '') +
      `<div class="pilegrid${big ? ' big' : ''}">${cards.join('') || `<p class="hint">${args.empty || '비어 있어요.'}</p>`}</div>` +
      (foot ? `<div class="bar"><span class="sp"></span>${foot}</div>` : '') +
      (picking ? pickBar({ codes, takes, picks, many: MKH.table.takesMany }) : '')
    );
  }

  return { deckHtml, encounterHtml, pileHtml, picksCards, fits };
})();
