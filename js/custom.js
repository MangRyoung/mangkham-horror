/* 커스텀 조사자 탭. 공식 조사자와 같은 카드 틀로 저장하므로 시트 · 덱 검사가 그대로 받아 쓴다.
   12-09 망령 「커스텀 조사자도 만들기 쉽게」: 숫자는 단추, 덱 규칙은 직업 × 레벨 칸을 눌러 조립, 공식 조사자를 복사해 시작. */
MKH.custom = (function () {
  const { escape } = MKH.text;
  const root = () => document.getElementById('tab-custom');
  const FACTIONS = ['guardian', 'seeker', 'rogue', 'mystic', 'survivor', 'neutral'];
  const SKILL_FIELDS = [
    ['skill_willpower', '의지'],
    ['skill_intellect', '지식'],
    ['skill_combat', '힘'],
    ['skill_agility', '민첩'],
  ];
  const SYMBOLS = ['reaction', 'action', 'fast', 'willpower', 'intellect', 'combat', 'agility', 'wild', 'elder_sign'];
  const CARD_TYPES = ['asset', 'event', 'skill', 'treachery', 'enemy'];
  let editing = '';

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
      signatures: [],
    };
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
    doc.deck_options = doc.keptOptions || optionsFromRule(doc.rule);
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
      .map(
        (doc) =>
          '<button class="srow' +
          (doc.id === editing ? ' on' : '') +
          '" data-edit="' +
          doc.id +
          '"><b>' +
          escape(doc.name) +
          '</b><small>' +
          escape(MKH.data.nameOf('factions', doc.faction_code)) +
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
        escape(MKH.data.nameOf('factions', faction)) +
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

  function formHtml(doc) {
    const skillSum = SKILL_FIELDS.reduce((sum, [field]) => sum + doc[field], 0);
    const symbols = SYMBOLS.map((code) => '<button class="ghost mini" data-symbol="' + code + '">' + MKH.text.ICONS[code] + '</button>').join('');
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
      '<h3>능력 <span class="symbols">' +
      symbols +
      '</span></h3><textarea data-f="ability" rows="3" placeholder="[reaction] 당신이 … 한 후: …">' +
      escape(doc.ability) +
      '</textarea>' +
      '<label class="note"><span>고대 표식 효과</span><input data-f="elder" value="' +
      escape(doc.elder) +
      '" placeholder="+1. …"></label>' +
      '<h3>덱 규칙</h3><div class="bar">' +
      MKH.ui.stepper('deckSize', doc.deckSize, '덱 크기') +
      '</div>' +
      ruleGridHtml(doc) +
      '<h3>전용 카드 <span class="hint">덱 크기에 포함되지 않아요</span></h3>' +
      signatureHtml(doc) +
      '<div id="sigEditor"></div>' +
      '<h3>초상 그림</h3><div class="bar"><label class="filebtn">그림 고르기<input type="file" id="customPortrait" accept="image/*" hidden></label>' +
      (doc.portrait ? '<button class="ghost mini" data-noport="1">그림 지우기</button>' : '<span class="hint">카드 머리 아래에 들어가요.</span>') +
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
    document.getElementById('customPreview').innerHTML = previewHtml(current());
  }

  function draw() {
    const doc = current();
    const body = doc
      ? '<div class="split wide"><div id="customForm">' +
        formHtml(doc) +
        '</div><div class="view" id="customPreview">' +
        previewHtml(doc) +
        '</div></div>'
      : '<p class="hint empty">새로 만들거나, 공식 조사자를 복사해서 시작해 보세요.</p>';
    root().innerHTML =
      '<section class="card"><h2>커스텀 조사자 <span class="hint">만든 조사자는 「조사자」 탭에서 공식 조사자와 같이 고를 수 있어요</span></h2><div class="scen"><aside>' +
      listHtml() +
      '</aside><div>' +
      body +
      '</div></div></section>';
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
  const LIMITS = { health: [1, 15], sanity: [1, 15], deckSize: [10, 60], 'rule.splash': [0, 15] };

  function step(doc, path, by) {
    const [low, high] = LIMITS[path] || [0, 9];
    setPath(doc, path, Math.max(low, Math.min(high, getPath(doc, path) + by)));
  }

  function addSignature(doc) {
    const name = document.getElementById('sigName').value.trim();
    if (!name) {
      MKH.app.status('전용 카드 이름을 먼저 적어 주세요.');
      return;
    }
    const weak = document.getElementById('sigWeak').checked;
    const card = MKH.cardedit.blank(document.getElementById('sigType').value, {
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
    if (!button || MKH.cardedit.onClick(event)) {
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
    } else if (data.faction) {
      doc.faction_code = data.faction;
    } else if (data.step) {
      step(doc, data.step, Number(data.by));
    } else if (data.rule) {
      doc.rule.max[data.rule] = Number(data.level);
    } else if (data.simplify) {
      doc.keptOptions = null;
    } else if (data.symbol) {
      doc.ability += '[' + data.symbol + '] ';
    } else if (data.signew) {
      addSignature(doc);
    } else if (data.sigdrop) {
      doc.signatures = doc.signatures.filter((code) => code !== data.sigdrop);
      MKH.store.remove('cards', data.sigdrop);
    } else if (data.sigedit) {
      document.getElementById('sigEditor').innerHTML = MKH.cardedit.html(data.sigedit);
      return;
    } else if (data.noport) {
      delete doc.portrait;
    } else if (data.delete) {
      doc.signatures.forEach((code) => MKH.store.remove('cards', code));
      MKH.store.remove('investigators', doc.id);
      editing = '';
      draw();
      return;
    } else {
      return;
    }
    if (current()) {
      save(current());
    }
    draw();
  }

  /* 글 칸은 화면을 다시 그리지 않고 미리 보기만 고친다(입력 중 커서가 날아가지 않게). */
  function onInput(event) {
    const doc = current();
    const field = event.target.dataset.f;
    if (doc && MKH.cardedit.onInput(event)) {
      /* 전용 카드가 바뀌면 조사자 뒷면의 카드 이름도 따라가야 한다. */
    } else if (doc && field) {
      doc[field] = event.target.value;
    } else {
      return;
    }
    save(doc);
    drawPreview();
  }

  /* 초상은 긴 변 480 으로 줄여 이 브라우저에 담는다. */
  function readPortrait(file, done) {
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(1, 480 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(image.src);
      done(canvas.toDataURL('image/webp', 0.85));
    };
    image.src = URL.createObjectURL(file);
  }

  function onChange(event) {
    if (event.target.id === 'customCopy' && event.target.value) {
      const copy = copyOf(event.target.value);
      editing = copy.id;
      save(copy);
      draw();
    } else if (event.target.id === 'customPortrait' && event.target.files[0]) {
      readPortrait(event.target.files[0], (dataUrl) => {
        const doc = current();
        doc.portrait = dataUrl;
        save(doc);
        draw();
      });
    }
  }

  function init() {
    const element = root();
    element.addEventListener('click', onClick);
    element.addEventListener('input', onInput);
    element.addEventListener('change', onChange);
    MKH.cardview.bindArt(element);
    draw();
  }

  return { init, show: draw, copyOf, save };
})();
