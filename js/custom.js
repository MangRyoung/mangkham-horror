/* 커스텀 탭: 커스텀 조사자와 커스텀 카드. 공식 조사자 · 카드와 같은 카드 틀로 저장하므로 시트 · 덱 검사가 그대로 받아 쓴다.
   12-09 망령 「커스텀 조사자도 만들기 쉽게」: 숫자는 단추, 덱 규칙은 직업 × 레벨 칸을 눌러 조립, 공식 조사자를 복사해 시작.
   12-09 14:22 망령 「커스텀 카드 제작기 기능도 추가해둬」: 탭 안을 「조사자」 · 「카드」 두 갈래로 — 「카드」는 조사자에 묶이지 않고 덱에 넣는 카드를 만든다
   (편집 칸은 js/cardedit.js, 틀 그림은 js/cardart.js). 탭을 새로 내지 않고 이 탭을 넓힌 까닭: 세션 노트가 이 탭(mkcustom)을 이미 붙여 쓰고 있어
   그쪽을 고치지 않아도 같은 화면이 실린다. */
MKH.custom = (function () {
  const { escape } = MKH.text;
  const root = () => MKH.dom.byId('tab-custom');
  const FACTIONS = ['guardian', 'seeker', 'rogue', 'mystic', 'survivor', 'neutral'];
  const SKILL_FIELDS = [
    ['skill_willpower', '의지'],
    ['skill_intellect', '지식'],
    ['skill_combat', '힘'],
    ['skill_agility', '민첩'],
  ];
  const CARD_TYPES = ['asset', 'event', 'skill', 'treachery', 'enemy'];
  /* 12-09 망령 「커스텀 조사자도 카드풀 지정 가능하게」: 직업 × 레벨 표로 안 되는 조건(특성 · 종류로 더 넣기 / 빼기)을 한 줄씩 보탠다.
     줄 하나 = deck_options 조건 하나. adder 는 아직 넣지 않은, 짜는 중인 줄. */
  const POOL_TYPES = ['asset', 'event', 'skill'];
  /* 12-19 19:42 망령 「특성만 지원하고 '이외의 레벨 0 신비주의자 카드 최대 5장' 과 같은 형식을 지원하지 않음」: 직업 · 레벨 최소 · 「이외의」(다른 조건에 안 걸린 카드만 — 공식 자료처럼 직업 규칙 뒤에 센다). */
  const blankAdder = () => ({ faction: '', trait: '', type: '', min: 0, max: 5, limit: 0, not: false, other: false });
  let adder = blankAdder();
  let editing = '';
  /* 탭 안의 갈래와, 「카드」 갈래에서 고치는 카드. */
  const MODES = [
    ['investigator', '조사자'],
    ['card', '카드'],
  ];
  let mode = 'investigator';
  let editingCard = '';

  function blank() {
    return {
      id: MKH.store.newId('ci'),
      custom: true,
      type_code: 'investigator',
      name: '새 조사자',
      subname: '',
      faction_code: 'guardian',
      traits: '',
      skill_willpower: 3,
      skill_intellect: 3,
      skill_combat: 3,
      skill_agility: 3,
      health: 7,
      sanity: 7,
      ability: '',
      elder: '+1.',
      deckSize: 30,
      rule: { max: { guardian: 5, seeker: -1, rogue: -1, mystic: -1, survivor: -1, neutral: 5 }, splash: 0 },
      extra: [],
      signatures: [],
    };
  }

  /* 보탠 조건을 판정 차례로: 「제외」가 먼저 걸려야 하고, 장수 제한이 있는 줄이 직업 조건보다 먼저 세어져야 한다.
     「이외의」 줄은 직업 규칙 뒤(laterOptions) — 직업 규칙에 이미 걸린 카드는 그 장수에 세지 않는다. */
  function extraOptions(doc) {
    const extra = doc.extra || [];
    return extra.filter((option) => option.not).concat(extra.filter((option) => !option.not && !option.other));
  }

  function laterOptions(doc) {
    return (doc.extra || []).filter((option) => !option.not && option.other);
  }

  function adderOption() {
    const option = { level: { min: Math.min(adder.min, adder.max), max: adder.max } };
    if (adder.faction) {
      option.faction = [adder.faction];
    }
    if (adder.trait) {
      option.trait = [adder.trait];
    }
    if (adder.type) {
      option.type = [adder.type];
    }
    if (adder.limit && !adder.not) {
      option.limit = adder.limit;
    }
    if (adder.not) {
      option.not = true;
    } else if (adder.other) {
      option.other = true;
    }
    return option;
  }

  function addExtra(doc) {
    if (!adder.faction && !adder.trait && !adder.type) {
      MKH.app.status('직업 · 특성 · 종류 가운데 하나는 골라 주세요.');
      return;
    }
    doc.extra = (doc.extra || []).concat(adderOption());
    adder = blankAdder();
  }

  /* 공식 조사자의 덱 조건이 「직업 + 레벨 0~N」 꼴뿐이면 단순 규칙 표로 옮긴다. 아니면 null(원본 조건을 그대로 둔다). */
  function simpleRule(options) {
    const rule = { max: { guardian: -1, seeker: -1, rogue: -1, mystic: -1, survivor: -1, neutral: -1 }, splash: 0 };
    for (const option of options || []) {
      const keys = Object.keys(option).filter((key) => key !== 'error');
      if (keys.length !== 2 || !option.faction || !option.level || option.level.min !== 0) {
        return null;
      }
      option.faction.forEach((faction) => {
        rule.max[faction] = Math.max(rule.max[faction], option.level.max);
      });
    }
    return rule;
  }

  function copyOf(code) {
    const source = MKH.data.card(code);
    const [ability, elder] = String(source.text || '').split(/\n(?=\[elder_sign\])/);
    const requirements = MKH.deckrules.parseRequirements(source.deck_requirements);
    const rule = simpleRule(source.deck_options);
    return Object.assign(blank(), {
      name: source.name + ' (커스텀)',
      subname: source.subname || '',
      faction_code: source.faction_code,
      traits: source.traits || '',
      skill_willpower: source.skill_willpower,
      skill_intellect: source.skill_intellect,
      skill_combat: source.skill_combat,
      skill_agility: source.skill_agility,
      health: source.health,
      sanity: source.sanity,
      ability: ability || '',
      elder: (elder || '').replace(/^\[elder_sign\]\s*(효과|effect)?\s*:?\s*/i, ''),
      deckSize: requirements.size,
      rule: rule || blank().rule,
      keptOptions: rule ? null : source.deck_options,
      signatures: requirements.cards.map((group) => group[0]),
    });
  }

  function optionsFromRule(rule) {
    const options = [];
    FACTIONS.forEach((faction) => {
      if (rule.max[faction] >= 0) {
        options.push({ faction: [faction], level: { min: 0, max: rule.max[faction] } });
      }
    });
    if (rule.splash > 0) {
      options.push({ faction: FACTIONS.filter((faction) => rule.max[faction] < 0), level: { min: 0, max: 0 }, limit: rule.splash });
    }
    return options;
  }

  /* 편집 중인 문서를 카드 꼴로 마무리한다(글 합치기 · 덱 조건 · 필수 카드). 저장할 때마다 부른다. */
  function finish(doc) {
    doc.code = doc.id;
    doc.text = [doc.ability, doc.elder ? '[elder_sign] 효과: ' + doc.elder : ''].filter(Boolean).join('\n');
    doc.deck_options = extraOptions(doc).concat(doc.keptOptions || optionsFromRule(doc.rule), laterOptions(doc));
    doc.deck_requirements = ['size:' + doc.deckSize]
      .concat(
        doc.signatures.map((code) => 'card:' + code),
        ['random:subtype:basicweakness'],
      )
      .join(', ');
    const lines = [
      '<b>덱 크기</b>: ' + doc.deckSize + '장.',
      '<b>덱 구성 선택지</b>: ' + doc.deck_options.map(MKH.deckrules.describe).join(' / ') + '.',
    ];
    const names = doc.signatures.map((code) => (MKH.data.card(code) || {}).name).filter(Boolean);
    lines.push('<b>덱 구성 요구조건</b>: ' + names.concat(['무작위 기본 약점 1장']).join(', ') + '.');
    doc.back_text = lines.join('\n');
    return doc;
  }

  function save(doc) {
    MKH.store.put('investigators', finish(doc));
  }

  function current() {
    return MKH.store.get('investigators', editing);
  }

  function listHtml() {
    const rows = MKH.store
      .list('investigators')
      .filter(MKH.sign.canEdit)
      .map(
        (doc) =>
          '<button class="srow' +
          (doc.id === editing ? ' on' : '') +
          '" data-edit="' +
          doc.id +
          '"><b>' +
          escape(doc.name) +
          '</b><small>' +
          MKH.ui.factionLabel(doc.faction_code) +
          '</small></button>',
      );
    const sources = MKH.data
      .investigators()
      .filter((card) => !card.duplicate_of)
      .map(
        (card) => '<option value="' + card.code + '">' + escape(card.name) + ' — ' + escape(MKH.data.nameOf('packs', card.pack_code)) + '</option>',
      );
    return (
      '<button data-new="1">새로 만들기</button><select id="customCopy"><option value="">공식 조사자를 복사해 시작…</option>' +
      sources.join('') +
      '</select>' +
      '<div class="slist">' +
      (rows.join('') || '<p class="hint">아직 만든 조사자가 없어요.</p>') +
      '</div>'
    );
  }

  function ruleGridHtml(doc) {
    if (doc.keptOptions) {
      return (
        '<p class="hint">복사한 조사자의 덱 조건을 그대로 쓰고 있어요: ' +
        doc.keptOptions.map(MKH.deckrules.describe).map(escape).join(' / ') +
        '</p><button class="ghost mini" data-simplify="1">단순 규칙으로 바꾸기</button>'
      );
    }
    const rows = FACTIONS.map((faction) => {
      const cells = [0, 1, 2, 3, 4, 5].map(
        (level) =>
          '<button class="lvcell' +
          (level <= doc.rule.max[faction] ? ' on' : '') +
          '" data-rule="' +
          faction +
          '" data-level="' +
          level +
          '">' +
          level +
          '</button>',
      );
      return (
        '<div class="rulerow f-' +
        faction +
        '"><span class="dot"></span><span class="rname">' +
        MKH.ui.factionLabel(faction) +
        '</span>' +
        cells.join('') +
        '<button class="ghost mini" data-rule="' +
        faction +
        '" data-level="-1">없음</button></div>'
      );
    });
    return (
      '<p class="hint">칸을 누르면 그 직업을 0레벨부터 누른 레벨까지 쓸 수 있어요.</p>' +
      rows.join('') +
      '<div class="bar">' +
      MKH.ui.stepper('rule.splash', doc.rule.splash, '그 밖의 직업 0레벨 (최대 장수)') +
      '</div>'
    );
  }

  function extraRowsHtml(doc) {
    const rows = (doc.extra || []).map(
      (option, position) =>
        '<div class="poolrow' +
        (option.not ? ' not' : '') +
        '"><span class="tag">' +
        (option.not ? '빼기' : option.other ? '이외의 카드' : '더 넣기') +
        '</span><span>' +
        escape(MKH.deckrules.describe(option)) +
        '</span><span class="sp"></span><button class="ghost mini" data-extradrop="' +
        position +
        '">빼기</button></div>',
    );
    return rows.join('') || '<p class="hint">아직 보탠 조건이 없어요.</p>';
  }

  /* 짜는 중인 줄: 특성(자주 쓰이는 것부터 고르는 목록) · 종류 · 레벨 · 장수 · 넣기/빼기. */
  function adderHtml() {
    const traits = MKH.data
      .traits()
      .map(
        (item) =>
          '<option value="' +
          escape(item.en) +
          '"' +
          (item.en === adder.trait ? ' selected' : '') +
          '>' +
          escape(item.ko) +
          ' (' +
          item.count +
          ')</option>',
      );
    const types = [['', '종류 상관없이']].concat(POOL_TYPES.map((type) => [type, MKH.data.nameOf('types', type)]));
    const modes = [
      ['add', '더 넣기'],
      ['other', '이외의 카드로 더 넣기'],
      ['not', '빼기'],
    ];
    return (
      '<div class="pooladd">' +
      MKH.ui.chips('poolmode', modes, adder.not ? 'not' : adder.other ? 'other' : 'add') +
      (adder.other
        ? '<p class="hint">위의 직업 규칙 · 다른 조건에 걸리지 않은 카드만 이 장수에 세요(「이외의 레벨 0 신비주의자 카드 최대 5장」).</p>'
        : '') +
      MKH.ui.factionChips('poolfaction', adder.faction, true) +
      '<select id="poolTrait" aria-label="특성"><option value="">특성 상관없이</option>' +
      traits.join('') +
      '</select>' +
      MKH.ui.chips('pooltype', types, adder.type) +
      '<div class="bar">' +
      MKH.ui.stepper('adder.min', adder.min, '레벨') +
      MKH.ui.stepper('adder.max', adder.max, '~') +
      (adder.not ? '' : MKH.ui.stepper('adder.limit', adder.limit, '최대 장수 (0 = 제한 없음)')) +
      '<span class="sp"></span><button class="mini" data-extraadd="1">조건 넣기</button></div></div>'
    );
  }

  function poolHtml(doc) {
    return (
      '<h3>카드풀 더 넣기 · 빼기 <span class="hint">직업 · 특성 · 종류로 — 예: 「마법」 레벨 0 ~ 2 를 5장까지, 「불법」은 빼기, 이외의 레벨 0 신비주의자 카드 5장까지</span></h3>' +
      extraRowsHtml(doc) +
      adderHtml()
    );
  }

  function signatureHtml(doc) {
    const rows = doc.signatures.map((code) => {
      const card = MKH.data.card(code);
      return card
        ? MKH.cardview.row(
            card,
            (card.custom ? '<button class="ghost mini" data-sigedit="' + code + '">고치기</button>' : '') +
              '<button class="ghost mini" data-sigdrop="' +
              code +
              '">빼기</button>',
          )
        : '';
    });
    const types = CARD_TYPES.map((type) => '<option value="' + type + '">' + escape(MKH.data.nameOf('types', type)) + '</option>').join('');
    return (
      '<div class="clist tight">' +
      rows.join('') +
      '</div><div class="sigform"><input id="sigName" placeholder="전용 카드 이름"><select id="sigType">' +
      types +
      '</select>' +
      '<label class="hint"><input type="checkbox" id="sigWeak"> 약점</label><button class="mini" data-signew="1">커스텀 카드 추가</button></div>'
    );
  }

  /* 12-16 23:42 망령 「커스텀 조사자도 자동화 구문이나 추천기로 기본적인건 넣어볼 수 있게?」: 조사자 문서의 auto 칸(탁자가 공식 조사자의 구문 DB 줄과 같이 읽는다 — auto.linesOf).
     「능력 글에서 추천」은 능력 · 고대 표식 칸을 읽어 꼴이 정해진 줄만 내놓고(auto.suggestInvestigator), 누른 줄만 들어간다. 본보기 단추 · 줄 확인은 커스텀 카드와 같은 표(auto.cardGuide · check). */
  function autoSectionHtml(doc) {
    const lines = doc.auto || [];
    /* 12-19 20:00 망령 「능력 구문 더 다양하게」: 본보기는 조사자 카드에 쓰는 것만 묶음으로(auto.investigatorGuide). 「단추 안의 일」은 넣지 않고 글 칸 끝에 「; 」로 잇는다. */
    const adders = MKH.auto
      .investigatorGuide()
      .map(
        (group) =>
          `<div class="guidegroup"><small>${escape(group.name)}</small>` +
          group.rows
            .map(
              ([label, example]) =>
                `<button class="ghost mini" ${group.effects ? 'data-iautostep' : 'data-iautoadd'}="${escape(example)}" title="${escape(example)}">${escape(label)}</button>`,
            )
            .join('') +
          '</div>',
      )
      .join('');
    return (
      '<details class="ceauto"' +
      (lines.length ? ' open' : '') +
      '><summary>자동화 구문 <span class="hint">탁자가 읽어 움직이는 줄 — 매트의 조사자 단추 · 고대 표식 보정</span></summary>' +
      '<div id="autoSuggest">' +
      suggestHtml(doc) +
      '</div>' +
      `<textarea data-iauto="1" rows="4" spellcheck="false" placeholder="고대 표식: +1&#10;단추 반응 — 단서 1 (라운드 1회): 때 적 쓰러뜨림; 단서 발견 1" aria-label="자동화 구문">${escape(lines.join('\n'))}</textarea>` +
      '<div class="autocheck" id="autoCheck">' +
      autoCheckHtml(lines) +
      '</div>' +
      `<details class="autoguide"><summary>본보기 줄</summary><div class="symbols guidegroups">${adders}</div><p class="hint">「단추 안의 일」은 마지막 줄 끝에 「; 」로 이어 붙어요.</p></details>` +
      '</details>'
    );
  }

  /* 12-19 20:00 망령 「추천기도 더 정비하고 개선」: 추천 줄마다 읽은 글을 같이(마우스를 올리면), 못 읽은 문장은 따로 보여 본보기로 적게 한다. */
  function suggestHtml(doc) {
    const detail = MKH.auto.suggestDetail(doc.ability, doc.elder, doc.auto || []);
    const chips = detail.items.map(
      (item) =>
        `<button class="ghost mini" data-iautoadd="${escape(item.line)}" title="${escape('읽은 글: ' + item.from)}">+ ${escape(item.line)}</button>`,
    );
    const found = chips.length
      ? '<div class="bar"><small>능력 글에서 추천</small>' + chips.join('') + '<button class="mini" data-iautoall="1">모두 넣기</button></div>'
      : '<p class="hint">능력 글에서 읽어 낸 추천 줄이 없어요(이미 다 넣었거나, 꼴이 정해지지 않은 능력이에요 — 본보기로 적어 주세요).</p>';
    const unread = detail.unread.length
      ? '<details class="unread"><summary>못 읽은 글 ' +
        detail.unread.length +
        '줄 — 본보기로 적거나 탁자에서 손으로</summary><ul>' +
        detail.unread.map((line) => '<li>' + escape(line) + '</li>').join('') +
        '</ul></details>'
      : '';
    return found + unread;
  }

  function autoCheckHtml(lines) {
    return lines
      .map((line) => {
        const result = MKH.auto.check(line, false);
        return `<div class="autoline ${result.ok ? 'ok' : 'bad'}"><i>${result.ok ? '✓' : '✕'}</i><code>${escape(line)}</code><span>${escape(result.note)}</span></div>`;
      })
      .join('');
  }

  function setAuto(doc, text) {
    const lines = text
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length) {
      doc.auto = lines;
    } else {
      delete doc.auto;
    }
  }

  function addAuto(doc, lines) {
    setAuto(doc, (doc.auto || []).concat(lines).join('\n'));
  }

  /* 「단추 안의 일」 본보기: 마지막 줄이 단추 줄이면 끝에 「; 일」로 잇고, 아니면 새 단추 줄로. */
  function addAutoStep(doc, effect) {
    const lines = (doc.auto || []).slice();
    const last = lines.length - 1;
    if (last >= 0 && /^단추 /.test(lines[last])) {
      lines[last] += '; ' + effect;
    } else {
      lines.push('단추 새 능력: ' + effect);
    }
    setAuto(doc, lines.join('\n'));
  }

  function formHtml(doc) {
    const skillSum = SKILL_FIELDS.reduce((sum, [field]) => sum + doc[field], 0);
    return (
      '<div class="row"><label>이름<input data-f="name" value="' +
      escape(doc.name) +
      '"></label><label>부제<input data-f="subname" value="' +
      escape(doc.subname) +
      '" placeholder="수사관"></label>' +
      '<label>특성<input data-f="traits" value="' +
      escape(doc.traits) +
      '" placeholder="요원. 탐정."></label></div>' +
      '<h3>직업</h3>' +
      MKH.ui.factionChips('faction', doc.faction_code, false) +
      '<h3>능력치 <span class="hint">합 ' +
      skillSum +
      ' · 체력 + 정신력 ' +
      (doc.health + doc.sanity) +
      '</span></h3><div class="steppers">' +
      SKILL_FIELDS.map(([field, label]) => MKH.ui.stepper(field, doc[field], label)).join('') +
      MKH.ui.stepper('health', doc.health, '체력') +
      MKH.ui.stepper('sanity', doc.sanity, '정신력') +
      '</div>' +
      '<h3>능력</h3>' +
      MKH.richtext.html('data-f="ability"', doc.ability, '조사자 능력') +
      /* 12-19 19:42 망령 「고대 표식 효과에는 행동/반응/자격/각종 아이콘이 적히지 않음」: 능력과 같은 기호 칸. */
      '<h3>고대 표식 효과</h3>' +
      MKH.richtext.html('data-f="elder"', doc.elder, '고대 표식 효과') +
      autoSectionHtml(doc) +
      '<label class="note"><span>배경 이야기 <span class="hint">카드 뒷면 왼쪽 아래에 들어가요</span></span><textarea data-f="flavor" rows="3">' +
      escape(doc.flavor || '') +
      '</textarea></label>' +
      '<div class="bar"><button class="pick' +
      (doc.parallel ? ' on' : '') +
      '" data-parallel="1">평행 조사자 틀</button><span class="hint">카드 그림의 틀만 바뀌어요(중립은 평행 틀이 없어요)</span></div>' +
      '<h3>덱 규칙</h3><div class="bar">' +
      MKH.ui.stepper('deckSize', doc.deckSize, '덱 크기') +
      '</div>' +
      ruleGridHtml(doc) +
      poolHtml(doc) +
      '<h3>전용 카드 <span class="hint">덱 크기에 포함되지 않아요</span></h3>' +
      signatureHtml(doc) +
      '<div id="sigEditor"></div>' +
      '<h3>그림</h3>' +
      MKH.ui.imageSlotsHtml(doc) +
      '<div class="bar">' +
      '<span class="sp"></span><button class="ghost" data-delete="1">이 조사자 지우기</button></div>'
    );
  }

  function previewHtml(doc) {
    const signatures = doc.signatures.map((code) => MKH.data.card(code)).filter(Boolean);
    return (
      MKH.cardview.render(doc, { noArt: true }) + signatures.map((card) => MKH.cardview.render(card, { noArt: !card.custom ? false : true })).join('')
    );
  }

  function drawPreview() {
    MKH.dom.byId('customPreview').innerHTML = previewHtml(current());
  }

  function investigatorModeHtml() {
    const doc = current();
    const body = doc
      ? '<div class="split wide"><div id="customForm">' +
        formHtml(doc) +
        '</div><div class="view" id="customPreview">' +
        previewHtml(doc) +
        '</div></div>'
      : '<p class="hint empty">새로 만들거나, 공식 조사자를 복사해서 시작해 보세요.</p>';
    return '<div class="scen"><aside>' + listHtml() + '</aside><div>' + body + '</div></div>';
  }

  /* ── 「카드」 갈래: 덱에 넣는 커스텀 카드 ── */
  function ownCards() {
    return MKH.store
      .list('cards')
      .filter((card) => card.player && MKH.sign.canEdit(card))
      .sort((left, right) => left.name.localeCompare(right.name, 'ko'));
  }

  function cardRowMeta(card) {
    const kind = card.subtype_code ? MKH.data.nameOf('subtypes', card.subtype_code) : MKH.data.nameOf('factions', card.faction_code);
    return [MKH.data.nameOf('types', card.type_code), kind, card.xp ? '레벨 ' + card.xp : ''].filter(Boolean).join(' · ');
  }

  function cardListHtml() {
    const rows = ownCards().map(
      (card) =>
        '<button class="srow f-' +
        escape(card.faction_code || 'neutral') +
        (card.code === editingCard ? ' on' : '') +
        '" data-cardopen="' +
        escape(card.code) +
        '"><b>' +
        escape(card.name) +
        '</b><small>' +
        escape(cardRowMeta(card)) +
        '</small></button>',
    );
    return (
      '<button data-cardnew="1">새 카드</button><div class="slist" id="customCardList">' +
      (rows.join('') || '<p class="hint">아직 만든 카드가 없어요.</p>') +
      '</div>'
    );
  }

  function cardModeHtml() {
    const card = MKH.store.get('cards', editingCard);
    const body = card
      ? MKH.cardedit.html(card.code) +
        '<div class="bar"><span class="hint">만든 카드는 「조사자」 탭의 「카드 넣기」 목록에 「커스텀」 딱지로 떠요.</span><span class="sp"></span>' +
        '<button class="ghost mini" data-cardcopy="1">복사해서 새로</button><button class="ghost" data-carddrop="1">이 카드 지우기</button></div>'
      : '<p class="hint empty">「새 카드」를 눌러 자산 · 이벤트 · 능력 · 약점 카드를 만들어 보세요. 틀 그림 위에 바로 그려져요.</p>';
    return '<div class="scen cardmode"><aside>' + cardListHtml() + '</aside><div>' + body + '</div></div>';
  }

  /* 편집기 안에서 이름 · 직업이 바뀌면 왼쪽 목록의 줄만 새로 그린다(편집 칸은 그대로 — 적던 커서가 남는다). */
  function refreshCardList() {
    const aside = root().querySelector('.cardmode aside');
    if (aside) {
      aside.innerHTML = cardListHtml();
    }
  }

  function copyCard(source) {
    const copy = Object.assign(structuredClone(source), { id: MKH.store.newId('cc'), name: source.name + ' (복사)' });
    copy.code = copy.id;
    ['ownerHash', 'owner', 'at'].forEach((field) => delete copy[field]);
    return copy;
  }

  function onCardClick(event, data) {
    if (MKH.cardedit.onClick(event)) {
      refreshCardList();
      return;
    }
    const card = MKH.store.get('cards', editingCard);
    if (data.cardnew) {
      const fresh = MKH.cardedit.blankPlayer();
      editingCard = fresh.code;
      MKH.store.put('cards', fresh);
    } else if (data.cardopen) {
      editingCard = data.cardopen;
    } else if (data.cardcopy && card) {
      const copy = copyCard(card);
      editingCard = copy.code;
      MKH.store.put('cards', copy);
    } else if (data.carddrop && card) {
      MKH.store.remove('cards', card.code);
      editingCard = '';
    } else {
      return;
    }
    draw();
  }

  function draw() {
    const hints = {
      investigator: '만든 조사자는 「조사자」 탭에서 공식 조사자와 같이 고를 수 있어요',
      card: '덱에 넣는 커스텀 카드 — 틀 그림 위에 그려 보고 PNG 로 저장할 수 있어요',
    };
    root().innerHTML =
      '<section class="card"><h2 class="modehead">커스텀 ' +
      MKH.ui.chips('custommode', MODES, mode) +
      '<span class="hint">' +
      hints[mode] +
      '</span></h2>' +
      (mode === 'card' ? cardModeHtml() : investigatorModeHtml()) +
      '</section>';
  }

  function setPath(doc, path, value) {
    const keys = path.split('.');
    const last = keys.pop();
    keys.reduce((node, key) => node[key], doc)[last] = value;
  }

  function getPath(doc, path) {
    return path.split('.').reduce((node, key) => node[key], doc);
  }

  /* 숫자 단추의 범위. 표에 없으면 0 ~ 9. */
  const LIMITS = {
    health: [1, 15],
    sanity: [1, 15],
    deckSize: [10, 60],
    'rule.splash': [0, 15],
    'adder.min': [0, 5],
    'adder.max': [0, 5],
    'adder.limit': [0, 30],
  };

  /* adder.* 는 조사자 문서가 아니라 짜는 중인 조건 줄의 숫자다. */
  function step(doc, path, by) {
    const [low, high] = LIMITS[path] || [0, 9];
    const target = path.startsWith('adder.') ? { adder } : doc;
    setPath(target, path, Math.max(low, Math.min(high, getPath(target, path) + by)));
  }

  function addSignature(doc) {
    const name = MKH.dom.byId('sigName').value.trim();
    if (!name) {
      MKH.app.status('전용 카드 이름을 먼저 적어 주세요.');
      return;
    }
    const weak = MKH.dom.byId('sigWeak').checked;
    const card = MKH.cardedit.blank(MKH.dom.byId('sigType').value, {
      name,
      faction_code: weak ? 'neutral' : doc.faction_code,
      restrictions: { investigator: { [doc.id]: doc.id } },
    });
    if (weak) {
      card.subtype_code = 'weakness';
    } else if (card.type_code !== 'skill') {
      card.cost = 0;
    }
    MKH.store.put('cards', card);
    doc.signatures.push(card.code);
  }

  function onClick(event) {
    const button = event.target.closest('button');
    if (button && button.dataset.custommode) {
      mode = button.dataset.custommode;
      draw();
      return;
    }
    if (button && mode === 'card') {
      onCardClick(event, button.dataset);
      return;
    }
    if (
      !button ||
      MKH.cardedit.onClick(event) ||
      MKH.richtext.onClick(event) ||
      (current() && MKH.ui.handleImageEvent(event, current(), imageChanged))
    ) {
      return;
    }
    const data = button.dataset;
    const doc = current();
    if (data.new) {
      const fresh = blank();
      editing = fresh.id;
      save(fresh);
    } else if (data.edit) {
      editing = data.edit;
    } else if (!doc) {
      return;
    } else if (data.parallel) {
      doc.parallel = !doc.parallel;
    } else if (data.iautoadd) {
      addAuto(doc, [data.iautoadd]);
    } else if (data.iautostep) {
      addAutoStep(doc, data.iautostep);
    } else if (data.iautoall) {
      addAuto(doc, MKH.auto.suggestInvestigator(doc.ability, doc.elder, doc.auto || []));
    } else if (data.faction) {
      doc.faction_code = data.faction;
    } else if (data.step) {
      step(doc, data.step, Number(data.by));
    } else if (data.rule) {
      doc.rule.max[data.rule] = Number(data.level);
    } else if (data.simplify) {
      doc.keptOptions = null;
    } else if (data.poolmode) {
      adder.not = data.poolmode === 'not';
      adder.other = data.poolmode === 'other';
    } else if (data.poolfaction !== undefined) {
      adder.faction = data.poolfaction;
    } else if (data.pooltype !== undefined) {
      adder.type = data.pooltype;
    } else if (data.extraadd) {
      addExtra(doc);
    } else if (data.extradrop) {
      doc.extra.splice(Number(data.extradrop), 1);
    } else if (data.signew) {
      addSignature(doc);
    } else if (data.sigdrop) {
      doc.signatures = doc.signatures.filter((code) => code !== data.sigdrop);
      MKH.store.remove('cards', data.sigdrop);
    } else if (data.sigedit) {
      MKH.dom.byId('sigEditor').innerHTML = MKH.cardedit.html(data.sigedit);
      return;
    } else if (data.delete) {
      doc.signatures.forEach((code) => MKH.store.remove('cards', code));
      MKH.store.remove('investigators', doc.id);
      editing = '';
      draw();
      return;
    } else {
      return;
    }
    /* 고친 그 문서를 저장한다 — 세션 노트의 보관소는 부를 때마다 사본을 주므로, 다시 꺼내 저장하면 방금 고친 것이 사라진다(12-09 감우 조사자 시험에서 직업 딱지가 안 먹음). */
    if (doc && !data.new && !data.edit) {
      save(doc);
    }
    draw();
  }

  /* 글 칸은 화면을 다시 그리지 않고 미리 보기만 고친다(입력 중 커서가 날아가지 않게). */
  function onInput(event) {
    if (mode === 'card') {
      if (MKH.cardedit.onInput(event)) {
        refreshCardList();
      }
      return;
    }
    const doc = current();
    const field = event.target.dataset.f;
    if (doc && MKH.cardedit.onInput(event)) {
      /* 전용 카드가 바뀌면 조사자 뒷면의 카드 이름도 따라가야 한다. */
    } else if (doc && event.target.dataset.iauto) {
      setAuto(doc, event.target.value);
      save(doc);
      MKH.dom.byId('autoCheck').innerHTML = autoCheckHtml(doc.auto || []);
      MKH.dom.byId('autoSuggest').innerHTML = suggestHtml(doc);
      return;
    } else if (doc && field) {
      doc[field] = MKH.richtext.read(event.target);
    } else {
      return;
    }
    save(doc);
    drawPreview();
    if (field === 'ability' || field === 'elder') {
      MKH.dom.byId('autoSuggest').innerHTML = suggestHtml(doc);
    }
  }

  function imageChanged(doc) {
    save(doc);
    draw();
  }

  function onChange(event) {
    if (mode === 'card') {
      return;
    }
    if (event.target.id === 'poolTrait') {
      adder.trait = event.target.value;
    } else if (event.target.id === 'customCopy' && event.target.value) {
      const copy = copyOf(event.target.value);
      editing = copy.id;
      save(copy);
      draw();
    } else if (current()) {
      MKH.ui.handleImageEvent(event, current(), imageChanged);
    }
  }

  function init() {
    const element = root();
    element.addEventListener('click', onClick);
    element.addEventListener('input', onInput);
    element.addEventListener('change', onChange);
    MKH.cardview.bindArt(element);
    MKH.richtext.bind(element);
    draw();
  }

  return { init, show: draw, copyOf, save };
})();
