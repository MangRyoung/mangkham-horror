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
  /* 그림: 일러스트는 긴 변 ART_SIDE 로 줄여 넣는다. PNG 저장은 폭 PNG_WIDTH. 덱 목록 · 탁자에 보일 카드 그림은 저장하지 않고 보는 자리에서 그린다(js/cardart.js face). */
  const ART_SIDE = 720;
  const PNG_WIDTH = 1000;
  const PREVIEW_WIDTH = 750;
  const FIT_RANGES = [
    ['zoom', '크기', 1, 3, 1],
    ['x', '좌우', -1, 1, 0],
    ['y', '상하', -1, 1, 0],
  ];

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

  /* 편집 칸의 큰 묶음(차례대로 번호가 붙는다): 어떤 카드 → 이름과 수치 → 카드 글 → 그림 → 자동화. */
  function panelHtml(title, body, hint = '') {
    return body ? `<section class="cepanel"><h3>${title}${hint ? ` <span class="hint">${hint}</span>` : ''}</h3>${body}</section>` : '';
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

  /* 조사자 수만큼 곱하는 수치: 적의 체력, 장소 · 주요목적의 단서. [카드 종류, 이름, 칸, 지금 조사자당인가, 조사자당으로 켜고 끄기]. */
  const PER_FIELDS = [
    ['enemy', '체력', 'healthper', (card) => Boolean(card.health_per_investigator), (card, on) => toggle(card, 'health_per_investigator', on)],
    ['location', '단서', 'cluesper', (card) => !card.clues_fixed, (card, on) => toggle(card, 'clues_fixed', !on)],
    ['act', '단서', 'cluesper', (card) => !card.clues_fixed, (card, on) => toggle(card, 'clues_fixed', !on)],
  ];
  const PER_MODES = [
    ['fixed', '그대로'],
    ['per', '조사자당'],
  ];

  function toggle(card, field, on) {
    if (on) {
      card[field] = true;
    } else {
      delete card[field];
    }
  }

  function perHtml(card) {
    return PER_FIELDS.filter(([type]) => type === card.type_code)
      .map(([, label, field, isPer]) => sectionHtml(label, chipRow(field, PER_MODES, isPer(card) ? 'per' : 'fixed'), '조사자 수만큼 곱할지'))
      .join('');
  }

  /* 장소의 연결 기호: 이 장소의 기호 하나 + 이어지는 장소의 기호들(6개까지). 탁자의 길도 이것으로 그어진다(js/data.js locationLinks). */
  function linksHtml(card) {
    if (card.type_code !== 'location') {
      return '';
    }
    const own = [['', '없음']].concat(MKH.cardart.SYMBOLS);
    const linked = card.connections || [];
    const links = MKH.cardart.SYMBOLS.map(
      ([key, glyph]) => `<button class="pick symbol${linked.includes(key) ? ' on' : ''}" data-clink="${key}">${escape(glyph)}</button>`,
    );
    return (
      sectionHtml('이 장소 기호', `<div class="symbolrow">${chipRow('icon', own, card.icon || '')}</div>`) +
      sectionHtml('이어진 곳', `<div class="chips symbolrow">${links.join('')}</div>`, `${linked.length} / ${MKH.cardart.MAX_LINKS}`)
    );
  }

  function toggleLink(card, key) {
    const linked = card.connections || [];
    if (linked.includes(key)) {
      card.connections = linked.filter((other) => other !== key);
    } else if (linked.length < MKH.cardart.MAX_LINKS) {
      card.connections = linked.concat(key);
    }
  }

  function skillTotal(card) {
    return MKH.text.SKILLS.reduce((sum, skill) => sum + (card['skill_' + skill] || 0), 0);
  }

  /* 기술 아이콘: 카드에 놓인 차례 그대로 한 줄(누르면 빠진다) + 기호마다 더하기 단추. 모두 합쳐 6개까지.
     12-09 15:27 망령 「ui나 디자인 좀 잘 개선해봐」: − 수 + 다섯 벌이던 것을 카드 왼쪽 줄처럼 보이게. */
  function skillHtml(card) {
    if (!SKILL_TYPES.includes(card.type_code)) {
      return '';
    }
    const placed = MKH.text.SKILLS.flatMap((skill) => Array.from({ length: card['skill_' + skill] || 0 }, () => skill)).map(
      (skill) => `<button class="skpip" data-cstep="skill_${skill}" data-by="-1" title="누르면 빠져요">${MKH.text.icon(skill)}</button>`,
    );
    const full = skillTotal(card) >= MAX_ICONS;
    const adders = MKH.text.SKILLS.map(
      (skill) => `<button class="skadd" data-cstep="skill_${skill}" data-by="1"${full ? ' disabled' : ''}>＋ ${MKH.text.icon(skill)}</button>`,
    );
    return sectionHtml(
      '능력 아이콘',
      `<div class="skline">${placed.join('') || '<span class="hint">아직 없어요 — 아래에서 더해요</span>'}</div><div class="skadds">${adders.join('')}</div>`,
      `${skillTotal(card)} / ${MAX_ICONS}`,
    );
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
    const back = BACK[card.type_code]
      ? `<div class="note"><span>${BACK[card.type_code]}</span>${MKH.richtext.html('data-cf="back_text"', card.back_text, BACK[card.type_code])}</div>`
      : '';
    const flavor =
      isPlayerCard(card) || MKH.cardart.templateOf(card)
        ? `<label class="note"><span>읽을거리 <span class="hint">분위기 글 — 카드 아래쪽에 기울여 적혀요</span></span><textarea data-cf="flavor" rows="2">${escape(card.flavor || '')}</textarea></label>`
        : '';
    return (
      `<div class="note"><span>${TEXT_LABEL[card.type_code] || '효과'}</span>` +
      `${MKH.richtext.html('data-cf="text"', card.text, '카드 글')}</div>` +
      flavor +
      back
    );
  }

  function urlOf(art) {
    return art && !art.startsWith('data:') ? art : '';
  }

  /* 12-09 15:10 망령 「용량 문제가 있지 않나」: 일러스트는 그림 주소로도 넣는다(초상 · 스탠딩 칸과 같게) — 주소만 적히고 저장소에는 아무것도 올라가지 않는다. */
  function setArtUrl(card, url) {
    if (/^https:\/\//.test(url)) {
      card.art = url;
      delete card.artFit;
    } else if (!url) {
      delete card.art;
      delete card.artFit;
    }
  }

  /* 일러스트: 그림 고르기 · 주소 붙여넣기 · 지우기 · 자리 맞추기(크기 · 좌우 · 상하). 틀이 있는 종류에만. */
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
        `<input class="illus" data-cf="illustrator" placeholder="그린 이 (Illus.)" value="${escape(card.illustrator || '')}"></div>` +
        `<div class="bar tight"><input class="arturl" placeholder="또는 그림 주소 (https://… — 올리지 않고 주소만 적어 둬요)" value="${escape(urlOf(card.art))}" aria-label="일러스트 주소">` +
        `<button class="ghost mini" data-carturl="1">주소로 넣기</button></div>${controls}`,
    );
  }

  /* 자동화 구문: 한 줄에 한 가지. 쓸 수 있는 꼴은 구문 표(js/auto.js)의 본보기에서 뽑아 단추로 — 누르면 그 본보기 줄이 붙는다. */
  const AUTO_PLACEHOLDER = {
    card: '사용: 탄약 4&#10;단추 쏘기: 필요 토큰 > 0; 토큰 -1',
    scenario: '세팅: 장소 놓기 … @ 0,0&#10;알림: 조사자는 모두 서재에서 시작해요',
  };

  /* 시나리오 참조 카드의 구문 칸에만: 그 시나리오의 카드 딱지 — 누르면 본보기의 「<카드>」 자리(없으면 커서 자리)에 카드 번호가 들어간다.
     12-09 15:37 망령 「자작 시나리오 제작도 저거랑 연동해서」: 커스텀 카드 번호는 외울 수 없는 글자라 이름으로 고르게 한다. */
  function autoCodesHtml(codes) {
    if (!codes || !codes.length) {
      return '';
    }
    const chips = codes.map(
      ([code, name, type]) =>
        `<button class="codechip" data-cautocode="${escape(code)}" title="${escape(code)}"><small>${escape(type)}</small>${escape(name)}</button>`,
    );
    return `<div class="autocodes"><span class="hint">카드 넣기</span>${chips.join('')}</div>`;
  }

  function autoGuideHtml(card, guide) {
    if (card.type_code === 'scenario') {
      return (
        '<details class="autoguide"><summary>적는 법</summary><p class="hint">한 줄에 한 가지, 적힌 차례대로 준비해요. 장소 자리는 「줄,칸」(0,0 이 한가운데, 음수도 돼요). ' +
        '여러 장은 「|」로 이어요. 질문의 답에 따라 갈리는 줄은 앞에 「[길=숲] 」처럼 붙여요. ' +
        '「진행 단추」의 일은 세팅 줄에서 「세팅: 」을 뗀 것이고 「; 」로 이어요.</p></details>'
      );
    }
    const effects = guide.effects.map(([label, example]) => `<code title="${escape(label)}">${escape(example)}</code>`);
    return (
      `<details class="autoguide"><summary>단추가 할 수 있는 일</summary><p class="hint">「단추 이름: 일; 일」처럼 「; 」로 잇고, 같은 일을 여러 번은 「일 ×3」. 이름 뒤에 「 (라운드 1회)」를 붙이면 라운드에 한 번만 눌려요.</p>` +
      `<div class="autofx">${effects.join('')}</div></details>`
    );
  }

  /* options.codes = [[카드 번호, 이름, 종류 이름]] (시나리오 참조 카드일 때), options.open = 처음부터 펴 둔다. */
  /* 12-15 18:23 망령 「시나리오 제작기도 … 개선」: 시나리오 구문의 본보기 단추는 하는 일끼리 묶어 보인다 — [묶음 이름, 본보기 줄이 이 꼴이면]. 위에서부터 처음 맞는 묶음. */
  const SCENE_GROUPS = [
    ['놓기', /^세팅: (장소|따로|더미|대표|적 옮기기|주요)/],
    ['적', /^시작 적/],
    ['묻기', /^(질문|기록)/],
    ['진행 중', /^(진행 단추|토큰 실패|세팅: 수치)/],
    ['그 밖', /./],
  ];

  function groupedAdders(lines, adder) {
    const groupOf = (example) => SCENE_GROUPS.find(([, shape]) => shape.test(example))[0];
    return SCENE_GROUPS.map(([name]) => [name, lines.filter(([, example]) => groupOf(example) === name)])
      .filter(([, mine]) => mine.length)
      .map(([name, mine]) => `<span class="symgroup"><small>${name}</small>${mine.map(adder).join('')}</span>`);
  }

  /* 글에서 읽은 추천 · 「단추로 조합」(js/autobuild.js — 커스텀 조사자와 한 벌). 조합할 것이 없는 종류(장소 · 주요사건 …)는 null.
     12-23 17:48 망령 「구문 추천기 / 버튼 있는지」. */
  function buildTarget(card) {
    if (!MKH.autoblocks.framesFor(card.type_code).length) {
      return null;
    }
    return Object.assign({ key: card.code, host: card.type_code, lines: card.auto || [] }, MKH.auto.suggestCard(card));
  }

  function autoHtml(card, options = {}) {
    const forScenario = card.type_code === 'scenario';
    const guide = forScenario ? MKH.auto.sceneGuide() : MKH.auto.cardGuide();
    const adder = ([label, example]) =>
      `<button class="ghost mini" data-cautoadd="${escape(example)}" title="${escape(example)}">${escape(label)}</button>`;
    const adders = forScenario ? groupedAdders(guide.lines, adder) : guide.lines.map(adder);
    const target = buildTarget(card);
    const byHand =
      '<details class="ceauto"' +
      ((!target && (card.auto || []).length) || options.open ? ' open' : '') +
      `><summary>${target ? '구문을 직접 쓰기' : '자동화 구문'} <span class="hint">탁자가 읽어 움직이는 줄 — 한 줄에 한 가지</span></summary>` +
      `<div class="symbols">${adders.join('')}</div>` +
      `<textarea data-cauto="1" rows="${forScenario ? 8 : 4}" spellcheck="false" placeholder="${AUTO_PLACEHOLDER[forScenario ? 'scenario' : 'card']}" aria-label="자동화 구문">${escape((card.auto || []).join('\n'))}</textarea>` +
      autoCodesHtml(options.codes) +
      `<div class="autocheck">${autoCheckHtml(card)}</div>` +
      autoGuideHtml(card, guide) +
      '</details>';
    return target ? panelHtml('자동화', MKH.autobuild.html(target) + byHand, '탁자가 알아서 해 주는 일') : byHand;
  }

  /* 구문 칸만 따로(시나리오 탭의 「탁자 자동화」 갈래). */
  function autoPane(code, options) {
    const card = MKH.store.get('cards', code);
    return card ? `<div class="cardedit autoonly" data-card="${escape(code)}">${autoHtml(card, Object.assign({ open: true }, options))}</div>` : '';
  }

  /* 확인 줄에서는 커스텀 카드 번호를 「이름」으로 바꿔 보인다(번호는 외울 수 없는 글자라). */
  const CUSTOM_CODE = /cc[a-z0-9]{8,}/g;

  function readable(line) {
    return line.replace(CUSTOM_CODE, (code) => {
      const card = MKH.store.get('cards', code);
      return card ? '「' + card.name + '」' : code;
    });
  }

  const autoCheckHtml = (card) => MKH.autobuild.checkHtml(card.auto || [], card.type_code === 'scenario', readable);

  /* 미리 보기: 틀이 있으면 카드 그림(canvas) + 저장 단추, 그 아래에 목록 · 탁자에서 보일 글 카드. */
  function canvasHtml(card, back) {
    return `<canvas class="cardcanvas" data-paint="${escape(card.code)}"${back ? ' data-back="1"' : ''} width="${PREVIEW_WIDTH}" height="${Math.round(PREVIEW_WIDTH * 1.4)}"></canvas>`;
  }

  function previewHtml(card) {
    const drawn = MKH.cardart.templateOf(card)
      ? canvasHtml(card, false) +
        (MKH.cardart.templateOf(card, true) ? `<p class="hint sidelabel">${BACK[card.type_code] || '뒷면'}</p>` + canvasHtml(card, true) : '') +
        '<div class="bar tight"><button class="mini" data-cpng="1">PNG 로 저장</button><span class="hint">덱 목록 · 탁자에도 이 그림으로 떠요(저장하지 않고 그 자리에서 그려요).</span></div>'
      : '';
    const textCard = MKH.cardview.render(card, { noArt: true, noFace: true });
    return drawn
      ? `${drawn}<details class="cetext"><summary>글 카드로 보기 <span class="hint">목록 · 크게 보기에 같이 뜨는 글</span></summary>${textCard}</details>`
      : textCard;
  }

  /* 편집 칸을 그릴 때 받은 options(카드 번호별) — 딱지를 눌러 다시 그릴 때 같은 것으로 그린다. */
  const shownWith = new Map();

  /* options: codes(구문 칸의 카드 딱지) · noAuto(구문 칸을 빼고 — 시나리오 탭은 참조 카드의 구문을 「탁자 자동화」 갈래에서 따로 적는다). */
  function html(code, options = shownWith.get(code) || {}) {
    const card = MKH.store.get('cards', code);
    if (!card) {
      return '';
    }
    shownWith.set(code, options);
    const fields = COMMON.concat(FIELDS[card.type_code] || []);
    const words = fields.filter(([, , kind]) => kind !== NUMBER).map((field) => inputHtml(field, card));
    const numbers = fields.filter(([, , kind]) => kind === NUMBER).map((field) => inputHtml(field, card));
    paintSoon();
    return (
      `<div class="cardedit" data-card="${escape(code)}"><div class="cewrap"><div class="ceform">` +
      panelHtml('어떤 카드', identityHtml(card)) +
      panelHtml(
        '이름과 수치',
        `<div class="row words">${words.join('')}</div>` +
          `<div class="row">${numbers.join('')}${inputHtml(['quantity', '장수', NUMBER], card)}${slotHtml(card)}</div>` +
          perHtml(card) +
          costHtml(card) +
          skillHtml(card) +
          linksHtml(card),
      ) +
      panelHtml('카드 글', textHtml(card), '위 단추로 기호 · 굵은 글 · 특성을 넣어요') +
      panelHtml('그림', artHtml(card)) +
      (options.noAuto ? '' : autoHtml(card, options)) +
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
      MKH.cardart.paint(canvas, card, canvas.dataset.back === '1').catch((error) => MKH.app.status(error.message));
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

  function save(card) {
    MKH.store.put('cards', card);
  }

  /* 미리 보기만 새로(글 칸을 적는 중 — 칸을 다시 그리면 커서가 날아간다). */
  function refreshPreview(box, card) {
    box.querySelectorAll('canvas[data-paint]').forEach(paintCanvas);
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
    const building = box && MKH.autobuild.onInput(event.target);
    if (building) {
      if (building === 'pick') {
        redraw(box);
      }
      return true;
    }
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
      setField(card, data.cf, MKH.richtext.read(event.target));
    } else if (data.cauto) {
      MKH.autobuild.setLines(card, event.target.value.split('\n'));
      box.querySelector('.autocheck').innerHTML = autoCheckHtml(card);
    } else if (data.cfit) {
      card.artFit = Object.assign({}, card.artFit, { [data.cfit]: Number(event.target.value) });
    } else {
      setSlot(card, Number(data.cslot), event.target.value);
    }
    save(card);
    refreshPreview(box, card);
    const target = buildTarget(card);
    if (target) {
      MKH.autobuild.refresh(box, target);
    }
    return true;
  }

  /* 딱지로 고르는 칸: 칸 이름 → 고치는 일. */
  const SETTERS = {
    type_code: (card, value) => retype(card, value),
    kind: (card, value) => setKind(card, value),
    xp: (card, value) => (card.xp = Number(value)),
    costmode: (card, value) => (card.cost = value === 'x' ? COST_X : value === 'none' ? null : 0),
    icon: (card, value) => toggle(card, 'icon', false) || (value && (card.icon = value)),
    healthper: (card, value) => PER_FIELDS[0][4](card, value === 'per'),
    cluesper: (card, value) => PER_FIELDS[1][4](card, value === 'per'),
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

  /* 카드 번호를 구문 칸에: 「<카드>」 자리가 남아 있으면 첫 자리를 채우고, 없으면 커서 자리에 넣는다. */
  function addAutoCode(box, code) {
    const area = box.querySelector('[data-cauto]');
    const at = area.value.indexOf(MKH.auto.PLACEHOLDER);
    if (at >= 0) {
      area.setRangeText(code, at, at + MKH.auto.PLACEHOLDER.length, 'end');
    } else {
      area.setRangeText(code, area.selectionStart, area.selectionEnd, 'end');
    }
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
    if (MKH.richtext.onClick(event)) {
      return true;
    }
    const data = button.dataset;
    const card = MKH.store.get('cards', box.dataset.card);
    const built = data.ab && MKH.autobuild.onClick(button, buildTarget(card), card);
    if (built) {
      if (built === 'saved') {
        save(card);
      }
      redraw(box);
      return true;
    }
    if (data.cautoadd) {
      addAutoLine(box, data.cautoadd);
      return true;
    }
    if (data.cautocode) {
      addAutoCode(box, data.cautocode);
      return true;
    }
    if (data.cpng) {
      savePng(card).catch((error) => MKH.app.status(error.message));
      return true;
    }
    if (data.cset) {
      SETTERS[data.cset](card, data.value);
    } else if (data.clink) {
      toggleLink(card, data.clink);
    } else if (data.cfaction) {
      card.faction_code = data.cfaction;
    } else if (data.cstep) {
      stepSkill(card, data.cstep, Number(data.by));
    } else if (data.carturl) {
      setArtUrl(card, box.querySelector('.arturl').value.trim());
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

  return { blank, blankPlayer, html, autoPane, onInput, onClick, PLAYER_TYPES };
})();
