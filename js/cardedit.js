/* 커스텀 카드 편집기. 커스텀 탭의 「카드」(덱에 넣는 플레이어 카드) · 전용 카드(커스텀 조사자) · 오리지널 시나리오 카드가 같이 쓴다.
   종류마다 고칠 칸은 표 하나(FIELDS)에서 정한다. 새 칸은 표에 줄을 더한다.
   12-09 14:22 망령 「커스텀 카드 제작기 기능도 추가해둬. 스크립트도 구문으로 넣을 수 있게 해두고」: 틀이 있는 종류(js/cardart.js)는 틀 그림 위에
   카드를 바로 그려 보이고(일러스트 · PNG 저장), 자동화 구문은 카드의 auto 칸(줄 목록)에 적는다 — 탁자가 구문 DB 의 줄과 같이 읽는다. */
MKH.cardedit = (function () {
  const { escape } = MKH.text;
  const NUMBER = 'number';
  const COMMON = [
    ['name', '이름'],
    ['traits', '특성'],
  ];
  const FIELDS = {
    asset: [
      ['subname', '부제'],
      ['health', '체력', NUMBER],
      ['sanity', '정신력', NUMBER],
    ],
    event: [],
    skill: [],
    treachery: [],
    story: [],
    key: [],
    enemy: [
      ['enemy_fight', '전투', NUMBER],
      ['health', '체력', NUMBER],
      ['enemy_evade', '회피', NUMBER],
      ['enemy_damage', '피해', NUMBER],
      ['enemy_horror', '공포', NUMBER],
      ['victory', '승점', NUMBER],
    ],
    location: [
      ['shroud', '장막', NUMBER],
      ['clues', '단서', NUMBER],
      ['victory', '승점', NUMBER],
    ],
    act: [
      ['stage', '단계', NUMBER],
      ['clues', '단서', NUMBER],
    ],
    agenda: [
      ['stage', '단계', NUMBER],
      ['doom', '파멸', NUMBER],
    ],
    scenario: [],
  };
  /* 뒷면 글을 쓰는 종류와 그 칸의 이름. */
  const BACK = { scenario: '어려움 / 전문가', location: '뒷면(공개 전)', act: '뒷면(진행 결과)', agenda: '뒷면(진행 결과)' };
  const TEXT_LABEL = { scenario: '쉬움 / 보통' };
  const SYMBOLS = [
    'action',
    'reaction',
    'fast',
    'willpower',
    'intellect',
    'combat',
    'agility',
    'wild',
    'skull',
    'cultist',
    'tablet',
    'elder_thing',
    'elder_sign',
    'per_investigator',
  ];
  /* 종류별로 있는 칸: 비용 · 기술 아이콘 · 슬롯. */
  const COST_TYPES = ['asset', 'event'];
  const SKILL_TYPES = ['asset', 'event', 'skill'];
  const SLOT_TYPES = ['asset'];
  /* 덱에 넣는 카드(커스텀 탭의 「카드」)로 만들 수 있는 종류. 음모는 약점으로만 만든다. */
  const PLAYER_TYPES = ['asset', 'event', 'skill', 'treachery'];
  const WEAK_ONLY = ['treachery'];
  const KINDS = [
    ['', '일반'],
    ['weakness', '약점'],
    ['basicweakness', '기본 약점'],
  ];
  const SLOT_CHOICES = ['', '손', '손 x2', '마법', '마법 x2', '액세서리', '신체', '조력자', '타로'];
  const COST_X = -2;
  const MAX_LEVEL = 5;
  const MAX_ICONS = 6;
  const SLOT_JOIN = '. ';
  /* 그림: 일러스트는 긴 변 ART_SIDE 로 줄여 넣고, 덱 목록 · 탁자에 보일 카드 그림(face)은 폭 FACE_WIDTH 의 webp 로 굳혀 둔다. PNG 저장은 폭 PNG_WIDTH. */
  const ART_SIDE = 720;
  const FACE_WIDTH = 500;
  const PNG_WIDTH = 1000;
  const PREVIEW_WIDTH = 750;
  const FACE_WAIT = 1500;
  const FIT_RANGES = [
    ['zoom', '크기', 1, 3, 1],
    ['x', '좌우', -1, 1, 0],
    ['y', '상하', -1, 1, 0],
  ];
  const faceTimers = new Map();

  function blank(type, extra) {
    const card = Object.assign(
      {
        id: MKH.store.newId('cc'),
        custom: true,
        type_code: type,
        name: '새 ' + MKH.data.nameOf('types', type),
        text: '',
        quantity: 1,
        faction_code: 'mythos',
      },
      extra,
    );
    card.code = card.id;
    return card;
  }

  /* 덱에 넣는 커스텀 카드 한 장(커스텀 탭의 「카드」). player 표시가 있는 카드가 시트의 「카드 넣기」 목록에 뜬다. */
  function blankPlayer(type = 'asset') {
    return retype(blank(type, { player: true, faction_code: 'neutral', xp: 0, deck_limit: 2, quantity: 2 }), type);
  }

  /* 종류를 바꾼다: 그 종류에 없는 칸은 지우고, 약점 전용 종류면 약점으로. */
  function retype(card, type) {
    card.type_code = type;
    if (!COST_TYPES.includes(type)) {
      delete card.cost;
    } else if (card.cost === undefined && !card.subtype_code) {
      card.cost = 0;
    }
    if (!SLOT_TYPES.includes(type)) {
      ['slot', 'health', 'sanity', 'subname'].forEach((field) => delete card[field]);
    }
    if (!SKILL_TYPES.includes(type)) {
      MKH.text.SKILLS.forEach((skill) => delete card['skill_' + skill]);
    }
    if (WEAK_ONLY.includes(type) && !card.subtype_code) {
      setKind(card, 'weakness');
    }
    return card;
  }

  /* 일반 ↔ 약점: 약점은 직업이 없고(중립) 레벨이 없다. 일반으로 돌아오면 레벨 0 부터. */
  function setKind(card, kind) {
    if (kind) {
      card.subtype_code = kind;
      card.faction_code = 'neutral';
      delete card.xp;
    } else {
      delete card.subtype_code;
      card.xp = card.xp || 0;
    }
  }

  const isPlayerCard = (card) => Boolean(card.player || card.restrictions);

  function inputHtml([field, label, kind], card) {
    const value = card[field] == null ? '' : card[field];
    const attributes = kind === NUMBER ? ' type="number" min="0" max="20" class="num"' : '';
    return '<label>' + label + '<input data-cf="' + field + '"' + attributes + ' value="' + escape(value) + '"></label>';
  }

  /* 고르는 딱지 줄: data-cset="칸" data-value="값". */
  function chipRow(field, items, current) {
    const chips = items.map(
      ([value, label]) =>
        `<button class="pick${String(value) === String(current) ? ' on' : ''}" data-cset="${field}" data-value="${escape(value)}">${escape(label)}</button>`,
    );
    return `<div class="chips">${chips.join('')}</div>`;
  }

  function sectionHtml(title, body, hint = '') {
    return `<div class="cesec"><h4>${title}${hint ? ` <span class="hint">${hint}</span>` : ''}</h4>${body}</div>`;
  }

  /* 종류 · 갈래(약점) · 직업 · 레벨: 덱에 넣는 카드와 전용 카드에만. 종류는 커스텀 탭의 카드만 바꾼다(전용 카드는 만들 때 정한다). */
  function identityHtml(card) {
    if (!isPlayerCard(card)) {
      return '';
    }
    const types = PLAYER_TYPES.map((type) => [type, MKH.data.nameOf('types', type)]);
    const kinds = WEAK_ONLY.includes(card.type_code) ? KINDS.slice(1) : KINDS;
    const weak = Boolean(card.subtype_code);
    const levels = Array.from({ length: MAX_LEVEL + 1 }, (unused, level) => [level, String(level)]);
    return (
      (card.player ? sectionHtml('종류', chipRow('type_code', types, card.type_code)) : '') +
      sectionHtml('갈래', chipRow('kind', kinds, card.subtype_code || '')) +
      (weak ? '' : sectionHtml('직업', MKH.ui.factionChips('cfaction', card.faction_code, false))) +
      (weak || !card.player ? '' : sectionHtml('레벨', chipRow('xp', levels, card.xp || 0)))
    );
  }

  /* 비용: 숫자 칸 + 「X」 · 「없음(−)」. */
  function costHtml(card) {
    if (!COST_TYPES.includes(card.type_code)) {
      return '';
    }
    const mode = card.cost === COST_X ? 'x' : card.cost == null ? 'none' : 'number';
    const number =
      mode === 'number' ? `<input data-cf="cost" type="number" min="0" max="19" class="num" value="${card.cost}" aria-label="비용">` : '';
    const modes = [
      ['number', '숫자'],
      ['x', 'X'],
      ['none', '없음'],
    ];
    return sectionHtml('비용', `<div class="bar tight">${chipRow('costmode', modes, mode)}${number}</div>`);
  }

  function skillTotal(card) {
    return MKH.text.SKILLS.reduce((sum, skill) => sum + (card['skill_' + skill] || 0), 0);
  }

  /* 기술 아이콘: 기호마다 − 수 + (모두 합쳐 6개까지 — 카드 왼쪽 줄에 그 차례로 선다). */
  function skillHtml(card) {
    if (!SKILL_TYPES.includes(card.type_code)) {
      return '';
    }
    const steppers = MKH.text.SKILLS.map((skill) => {
      const count = card['skill_' + skill] || 0;
      return (
        `<span class="stepper"><small>${MKH.text.ICONS[skill]}</small><button class="ghost mini" data-cstep="skill_${skill}" data-by="-1">−</button>` +
        `<b>${count}</b><button class="ghost mini" data-cstep="skill_${skill}" data-by="1">+</button></span>`
      );
    });
    return sectionHtml('기술 아이콘', `<div class="steppers">${steppers.join('')}</div>`, `${skillTotal(card)} / ${MAX_ICONS}`);
  }

  function slotHtml(card) {
    if (!SLOT_TYPES.includes(card.type_code)) {
      return '';
    }
    const chosen = String(card.slot || '').split(SLOT_JOIN);
    const selects = [0, 1].map((at) => {
      const options = SLOT_CHOICES.map(
        (slot) => `<option value="${escape(slot)}"${slot === (chosen[at] || '') ? ' selected' : ''}>${escape(slot || '없음')}</option>`,
      );
      return `<label>슬롯 ${at + 1}<select data-cslot="${at}">${options.join('')}</select></label>`;
    });
    return selects.join('');
  }

  function textHtml(card) {
    const symbols = SYMBOLS.map((symbol) => `<button class="ghost mini" data-cardsym="${symbol}">${MKH.text.ICONS[symbol]}</button>`).join('');
    const back = BACK[card.type_code]
      ? `<label class="note"><span>${BACK[card.type_code]}</span><textarea data-cf="back_text" rows="3">${escape(card.back_text || '')}</textarea></label>`
      : '';
    const flavor = isPlayerCard(card)
      ? `<label class="note"><span>읽을거리 <span class="hint">분위기 글 — 카드 아래쪽에 기울여 적혀요</span></span><textarea data-cf="flavor" rows="2">${escape(card.flavor || '')}</textarea></label>`
      : '';
    return (
      `<div class="note"><span>${TEXT_LABEL[card.type_code] || '카드 글'} <span class="hint">굵게 &lt;b&gt;…&lt;/b&gt; · 특성 [[마법]]</span></span>` +
      `<div class="symbols">${symbols}</div><textarea data-cf="text" rows="5" aria-label="카드 글">${escape(card.text || '')}</textarea></div>` +
      flavor +
      back
    );
  }

  /* 일러스트: 그림 고르기 · 지우기 · 자리 맞추기(크기 · 좌우 · 상하). 틀이 있는 종류에만. */
  function artHtml(card) {
    if (!MKH.cardart.templateOf(card)) {
      return '';
    }
    const fit = card.artFit || {};
    const ranges = FIT_RANGES.map(
      ([key, label, low, high, base]) =>
        `<label class="fitrow"><span>${label}</span><input type="range" data-cfit="${key}" min="${low}" max="${high}" step="0.01" value="${fit[key] == null ? base : fit[key]}"></label>`,
    );
    const controls = card.art
      ? `<div class="fitrows">${ranges.join('')}</div>`
      : '<p class="hint">그림을 고르면 틀의 창에 꽉 차게 들어가요. 크기와 자리는 고른 뒤에 맞춰요.</p>';
    return sectionHtml(
      '일러스트',
      `<div class="bar tight"><label class="filebtn">그림 고르기<input type="file" data-cartfile="1" accept="image/*" hidden></label>` +
        (card.art ? '<button class="ghost mini" data-cartclear="1">지우기</button>' : '') +
        `<input class="illus" data-cf="illustrator" placeholder="그린 이 (Illus.)" value="${escape(card.illustrator || '')}"></div>${controls}`,
    );
  }

  /* 자동화 구문: 한 줄에 한 가지. 쓸 수 있는 꼴은 구문 표(js/auto.js)의 본보기에서 뽑아 단추로 — 누르면 그 본보기 줄이 붙는다. */
  function autoHtml(card) {
    const guide = MKH.auto.cardGuide();
    const adders = guide.lines.map(
      ([label, example]) => `<button class="ghost mini" data-cautoadd="${escape(example)}" title="${escape(example)}">${escape(label)}</button>`,
    );
    const effects = guide.effects.map(([label, example]) => `<code title="${escape(label)}">${escape(example)}</code>`);
    return (
      '<details class="ceauto"' +
      ((card.auto || []).length ? ' open' : '') +
      `><summary>자동화 구문 <span class="hint">탁자가 읽어 움직이는 줄 — 한 줄에 한 가지</span></summary>` +
      `<div class="symbols">${adders.join('')}</div>` +
      `<textarea data-cauto="1" rows="4" spellcheck="false" placeholder="사용: 탄약 4&#10;단추 쏘기: 필요 토큰 > 0; 토큰 -1" aria-label="자동화 구문">${escape((card.auto || []).join('\n'))}</textarea>` +
      `<div class="autocheck">${autoCheckHtml(card)}</div>` +
      `<details class="autoguide"><summary>단추가 할 수 있는 일</summary><p class="hint">「단추 이름: 일; 일」처럼 「; 」로 잇고, 같은 일을 여러 번은 「일 ×3」. 이름 뒤에 「 (라운드 1회)」를 붙이면 라운드에 한 번만 눌려요.</p>` +
      `<div class="autofx">${effects.join('')}</div></details></details>`
    );
  }

  function autoCheckHtml(card) {
    const lines = card.auto || [];
    if (!lines.length) {
      return '<span class="hint">적은 줄이 없어요.</span>';
    }
    return lines
      .map((line) => {
        const result = MKH.auto.check(line, card.type_code === 'scenario');
        return `<div class="autoline ${result.ok ? 'ok' : 'bad'}"><i>${result.ok ? '✓' : '✕'}</i><code>${escape(line)}</code><span>${escape(result.note)}</span></div>`;
      })
      .join('');
  }

  /* 미리 보기: 틀이 있으면 카드 그림(canvas) + 저장 단추, 그 아래에 목록 · 탁자에서 보일 글 카드. */
  function previewHtml(card) {
    const drawn = MKH.cardart.templateOf(card)
      ? `<canvas class="cardcanvas" data-paint="${escape(card.code)}" width="${PREVIEW_WIDTH}" height="${Math.round(PREVIEW_WIDTH * 1.4)}"></canvas>` +
        `<div class="bar tight"><button class="mini" data-cpng="1">PNG 로 저장</button>${faceNoteHtml(card)}</div>`
      : '';
    const textCard = MKH.cardview.render(card, { noArt: true, noFace: true });
    return drawn
      ? `${drawn}<details class="cetext"><summary>글 카드로 보기 <span class="hint">목록 · 크게 보기에 같이 뜨는 글</span></summary>${textCard}</details>`
      : textCard;
  }

  /* 덱 목록 · 탁자에 보이는 카드 그림(face)의 상태. 제작기 사이트에서는 고칠 때마다 저절로 굳히고, 그림을 올려야 하는 곳(세션 노트)에서는 단추로 굳힌다. */
  function faceNoteHtml(card) {
    if (!MKH.store.uploadImage) {
      return '<span class="hint">덱 목록 · 탁자의 그림은 저절로 바뀌어요.</span>';
    }
    const stale = card.faceOf !== stampOf(card);
    return `<button class="ghost mini" data-cface="1">${card.face ? '탁자용 그림 다시 만들기' : '탁자용 그림 만들기'}</button>${stale && card.face ? '<span class="hint">고친 뒤로 다시 만들지 않았어요.</span>' : ''}`;
  }

  function html(code) {
    const card = MKH.store.get('cards', code);
    if (!card) {
      return '';
    }
    const fields = COMMON.concat(FIELDS[card.type_code] || []);
    const words = fields.filter(([, , kind]) => kind !== NUMBER).map((field) => inputHtml(field, card));
    const numbers = fields.filter(([, , kind]) => kind === NUMBER).map((field) => inputHtml(field, card));
    paintSoon();
    return (
      `<div class="cardedit" data-card="${escape(code)}"><div class="cewrap"><div class="ceform">` +
      identityHtml(card) +
      `<div class="row words">${words.join('')}</div>` +
      `<div class="row">${numbers.join('')}${inputHtml(['quantity', '장수', NUMBER], card)}${slotHtml(card)}</div>` +
      costHtml(card) +
      skillHtml(card) +
      textHtml(card) +
      artHtml(card) +
      autoHtml(card) +
      `</div><div class="cardpreview">${previewHtml(card)}</div></div></div>`
    );
  }

  /* 화면에 막 들어온 카드 그림 칸을 그린다(html 은 글만 돌려주므로, 붙은 뒤에 한 번). */
  function paintSoon() {
    requestAnimationFrame(() => MKH.dom.all('canvas[data-paint]').forEach(paintCanvas));
  }

  function paintCanvas(canvas) {
    const card = MKH.store.get('cards', canvas.dataset.paint);
    if (card) {
      MKH.cardart.paint(canvas, card).catch((error) => MKH.app.status(error.message));
    }
  }

  function isNumberField(card, field) {
    return (
      field === 'quantity' ||
      field === 'cost' ||
      field.startsWith('skill_') ||
      (FIELDS[card.type_code] || []).some(([name, , kind]) => name === field && kind === NUMBER)
    );
  }

  /* 카드 그림에 드러나는 칸들의 지문 — 굳혀 둔 그림(face)이 지금 카드와 같은지 견준다. */
  function stampOf(card) {
    const shown = Object.assign({}, card, { face: '', faceOf: '', at: 0, auto: 0, quantity: 0 });
    const text = JSON.stringify(shown);
    let hash = 0;
    for (let at = 0; at < text.length; at += 1) {
      hash = (hash * 31 + text.charCodeAt(at)) | 0;
    }
    return String(hash);
  }

  /* 카드 그림을 굳혀 문서에 넣는다(덱 목록 · 탁자가 쓰는 작은 그림). 틀이 없는 종류 · 꺼낼 수 없는 일러스트면 그대로 둔다. */
  async function makeFace(code) {
    const card = MKH.store.get('cards', code);
    if (!card || !MKH.cardart.templateOf(card)) {
      return;
    }
    const stamp = stampOf(card);
    const drawn = await MKH.cardart.dataUrl(card, FACE_WIDTH, 'image/webp');
    if (!drawn) {
      MKH.app.status('카드 그림을 만들지 못했어요(일러스트를 다시 골라 보세요).');
      return;
    }
    card.face = await MKH.ui.keepImage(drawn, 'cardface');
    card.faceOf = stamp;
    MKH.store.put('cards', card);
  }

  /* 고친 뒤 잠깐 손을 멈추면 카드 그림을 다시 굳힌다 — 그림을 올려야 하는 곳(세션 노트)에서는 단추로만. */
  function faceLater(code) {
    if (MKH.store.uploadImage) {
      return;
    }
    clearTimeout(faceTimers.get(code));
    faceTimers.set(
      code,
      setTimeout(() => makeFace(code).catch((error) => MKH.app.status(error.message)), FACE_WAIT),
    );
  }

  function save(card) {
    MKH.store.put('cards', card);
    faceLater(card.code);
  }

  /* 미리 보기만 새로(글 칸을 적는 중 — 칸을 다시 그리면 커서가 날아간다). */
  function refreshPreview(box, card) {
    const canvas = box.querySelector('canvas[data-paint]');
    if (canvas) {
      paintCanvas(canvas);
    }
    const textCard = box.querySelector('.cardpreview .acard');
    if (textCard) {
      textCard.outerHTML = MKH.cardview.render(card, { noArt: true, noFace: true });
    }
  }

  /* 편집기를 통째로 다시 그린다(딱지 · 단추를 눌러 칸의 구성이 바뀔 때). */
  function redraw(box) {
    box.outerHTML = html(box.dataset.card);
  }

  function setSlot(card, at, value) {
    const slots = String(card.slot || '').split(SLOT_JOIN);
    slots[at] = value;
    const joined = slots.filter(Boolean).join(SLOT_JOIN);
    if (joined) {
      card.slot = joined;
    } else {
      delete card.slot;
    }
  }

  function setAuto(card, text) {
    const lines = text
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length) {
      card.auto = lines;
    } else {
      delete card.auto;
    }
  }

  function setField(card, field, value) {
    if (isNumberField(card, field)) {
      if (value === '') {
        delete card[field];
      } else {
        card[field] = Number(value);
      }
    } else if (value === '' && field !== 'name' && field !== 'text') {
      delete card[field];
    } else {
      card[field] = value;
    }
  }

  function readArt(box, card, file) {
    MKH.ui.readImage(file, ART_SIDE, (dataUrl) => {
      MKH.ui
        .keepImage(dataUrl, 'cardart')
        .then((kept) => {
          card.art = kept;
          delete card.artFit;
          save(card);
          redraw(box);
        })
        .catch((error) => MKH.app.status(error.message));
    });
  }

  /* 편집기 안의 입력이면 카드를 고치고 미리 보기를 새로 그린 뒤 true. */
  function onInput(event) {
    const data = event.target.dataset;
    const box = event.target.closest('.cardedit');
    if (!box || !(data.cf || data.cauto || data.cfit || data.cslot || data.cartfile)) {
      return false;
    }
    const card = MKH.store.get('cards', box.dataset.card);
    if (data.cartfile) {
      if (event.target.files[0]) {
        readArt(box, card, event.target.files[0]);
      }
      return true;
    }
    if (data.cf) {
      setField(card, data.cf, event.target.value);
    } else if (data.cauto) {
      setAuto(card, event.target.value);
      box.querySelector('.autocheck').innerHTML = autoCheckHtml(card);
    } else if (data.cfit) {
      card.artFit = Object.assign({}, card.artFit, { [data.cfit]: Number(event.target.value) });
    } else {
      setSlot(card, Number(data.cslot), event.target.value);
    }
    save(card);
    refreshPreview(box, card);
    return true;
  }

  /* 딱지로 고르는 칸: 칸 이름 → 고치는 일. */
  const SETTERS = {
    type_code: (card, value) => retype(card, value),
    kind: (card, value) => setKind(card, value),
    xp: (card, value) => (card.xp = Number(value)),
    costmode: (card, value) => (card.cost = value === 'x' ? COST_X : value === 'none' ? null : 0),
  };

  function stepSkill(card, field, by) {
    const next = Math.max(0, (card[field] || 0) + by);
    if (by > 0 && skillTotal(card) >= MAX_ICONS) {
      return;
    }
    if (next) {
      card[field] = next;
    } else {
      delete card[field];
    }
  }

  async function savePng(card) {
    const drawn = await MKH.cardart.dataUrl(card, PNG_WIDTH, 'image/png');
    if (!drawn) {
      MKH.app.status('PNG 를 만들지 못했어요(일러스트를 다시 골라 보세요).');
      return;
    }
    const link = document.createElement('a');
    link.href = drawn;
    link.download = (card.name || 'card').replace(/[\\/:*?"<>|]/g, '_') + '.png';
    link.click();
  }

  function addSymbol(box, symbol) {
    const area = box.querySelector('[data-cf="text"]');
    area.setRangeText('[' + symbol + '] ', area.selectionStart, area.selectionEnd, 'end');
    area.dispatchEvent(new Event('input', { bubbles: true }));
    area.focus();
  }

  function addAutoLine(box, line) {
    const area = box.querySelector('[data-cauto]');
    area.value = (area.value.trim() ? area.value.replace(/\s*$/, '\n') : '') + line;
    area.dispatchEvent(new Event('input', { bubbles: true }));
    area.focus();
  }

  /* 편집기 안의 단추면 처리하고 true. 칸의 구성이 바뀌는 눌림은 편집기를 다시 그린다. */
  function onClick(event) {
    const button = event.target.closest('button');
    const box = button && button.closest('.cardedit');
    if (!box) {
      return false;
    }
    const data = button.dataset;
    const card = MKH.store.get('cards', box.dataset.card);
    if (data.cardsym) {
      addSymbol(box, data.cardsym);
      return true;
    }
    if (data.cautoadd) {
      addAutoLine(box, data.cautoadd);
      return true;
    }
    if (data.cpng) {
      savePng(card).catch((error) => MKH.app.status(error.message));
      return true;
    }
    if (data.cface) {
      makeFace(card.code).then(
        () => redraw(box),
        (error) => MKH.app.status(error.message),
      );
      return true;
    }
    if (data.cset) {
      SETTERS[data.cset](card, data.value);
    } else if (data.cfaction) {
      card.faction_code = data.cfaction;
    } else if (data.cstep) {
      stepSkill(card, data.cstep, Number(data.by));
    } else if (data.cartclear) {
      delete card.art;
      delete card.artFit;
    } else {
      return false;
    }
    save(card);
    redraw(box);
    return true;
  }

  return { blank, blankPlayer, html, onInput, onClick, PLAYER_TYPES };
})();
