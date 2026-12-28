/* 카드 한 장을 한국어 글 카드로 그린다. 공식 카드와 커스텀 카드가 같은 틀을 쓴다. */
MKH.cardview = (function () {
  const { escape, markup, icon, SKILLS } = MKH.text;

  /* 종류마다 머리 아래에 보여 줄 수치: [칸 이름, 딱지]. 새 종류는 이 표에 줄을 더한다. */
  const STATS = {
    investigator: [],
    asset: [
      ['health', '체력'],
      ['sanity', '정신력'],
    ],
    enemy: [
      ['enemy_fight', '전투'],
      ['health', '체력'],
      ['enemy_evade', '회피'],
      ['enemy_damage', '피해'],
      ['enemy_horror', '공포'],
    ],
    location: [
      ['shroud', '장막'],
      ['clues', '단서'],
    ],
    act: [['clues', '단서']],
    agenda: [['doom', '파멸']],
  };

  function levelDots(card) {
    return card.xp ? '<span class="lv" title="레벨 ' + card.xp + '">' + '●'.repeat(card.xp) + '</span>' : '';
  }

  function costBadge(card) {
    if (card.type_code === 'investigator' || card.cost === undefined) {
      return '';
    }
    return '<span class="cost" title="비용">' + (card.cost === null ? '–' : card.cost === -2 ? 'X' : card.cost) + '</span>';
  }

  function typeLine(card) {
    const parts = [MKH.data.nameOf('types', card.type_code)];
    if (card.subtype_code) {
      parts.push(MKH.data.nameOf('subtypes', card.subtype_code));
    }
    if (card.slot) {
      parts.push(card.slot);
    }
    if (card.stage) {
      parts.push(card.stage + '단계');
    }
    const traits = card.traits ? ' <i class="traits">' + escape(card.traits) + '</i>' : '';
    return '<div class="typ"><span>' + parts.map(escape).join(' · ') + '</span>' + traits + '</div>';
  }

  function statValue(card, key) {
    const value = card[key];
    const perInvestigator =
      (key === 'health' && card.health_per_investigator) || (key === 'clues' && card.type_code !== 'asset' && !card.clues_fixed);
    return (value === null || value === -2 ? 'X' : value) + (perInvestigator && value ? icon('per_investigator') : '');
  }

  function statRow(card) {
    const cells = (STATS[card.type_code] || [])
      .filter(([key]) => card[key] !== undefined)
      .map(([key, label]) => '<span class="stat s-' + key + '"><small>' + label + '</small><b>' + statValue(card, key) + '</b></span>');
    if (typeof card.victory === 'number') {
      cells.push('<span class="stat"><small>승점</small><b>' + card.victory + '</b></span>');
    }
    return cells.length ? '<div class="stats">' + cells.join('') + '</div>' : '';
  }

  function skillBoxes(card) {
    const cells = SKILLS.slice(0, 4).map(
      (skill) =>
        '<span class="skill ic-' + skill + '"><small>' + MKH.text.ICONS[skill] + '</small><b>' + (card['skill_' + skill] || 0) + '</b></span>',
    );
    cells.push('<span class="skill hp"><small>체력</small><b>' + (card.health || 0) + '</b></span>');
    cells.push('<span class="skill san"><small>정신력</small><b>' + (card.sanity || 0) + '</b></span>');
    return '<div class="skills">' + cells.join('') + '</div>';
  }

  function commitIcons(card) {
    const icons = [];
    SKILLS.forEach((skill) => {
      for (let count = 0; count < (card['skill_' + skill] || 0); count += 1) {
        icons.push(icon(skill));
      }
    });
    return icons.length ? '<div class="commit">' + icons.join('') + '</div>' : '';
  }

  function backFace(card) {
    if (!card.back_text && !card.back_name) {
      return '';
    }
    const title = card.type_code === 'investigator' ? '덱 구성' : '뒷면' + (card.back_name ? ' — ' + escape(card.back_name) : '');
    return (
      '<details class="back"' +
      (card.type_code === 'scenario' ? ' open' : '') +
      '><summary>' +
      title +
      '</summary><div class="txt">' +
      markup(card.back_text) +
      '</div></details>'
    );
  }

  /* 12-09: 조우 카드 본문은 대부분 영어라, 4판 제작기처럼 칸별 번역을 따로 넣어 덮어 보인다(원문은 접어 둔다). */
  const TRANSLATE_FIELDS = [
    ['text', '본문'],
    ['back_text', '뒷면'],
  ];

  function translationOf(card) {
    return card.ko_text === false ? MKH.store.get('translations', card.code) : null;
  }

  function translated(card) {
    const translation = translationOf(card);
    if (!translation) {
      return card;
    }
    const shown = Object.assign({}, card);
    TRANSLATE_FIELDS.forEach(([field]) => {
      if (translation[field]) {
        shown[field] = translation[field];
      }
    });
    return shown;
  }

  function originalHtml(card, face) {
    const translation = translationOf(card);
    if (!translation || !TRANSLATE_FIELDS.some(([field]) => translation[field])) {
      return '';
    }
    const sides = face === 'unrevealed' ? [card.back_text] : face ? [card.text] : [card.text, card.back_text];
    return '<details class="back"><summary>원문</summary><div class="txt">' + markup(sides.filter(Boolean).join('\n\n')) + '</div></details>';
  }

  function translateEditorHtml(card) {
    const saved = MKH.store.get('translations', card.code) || {};
    const fields = TRANSLATE_FIELDS.filter(([field]) => card[field]).map(
      ([field, label]) =>
        '<label class="note"><span>' +
        label +
        ' 번역</span><div class="txt orig">' +
        markup(card[field]) +
        '</div><textarea data-tr="' +
        field +
        '" rows="4" placeholder="기호는 원문 그대로: [action] [reaction] [[특성]]">' +
        escape(saved[field] || '') +
        '</textarea></label>',
    );
    return (
      fields.join('') +
      '<div class="bar"><span class="sp"></span><button class="mini" data-trdone="' +
      escape(card.code) +
      '">번역 적용</button></div>'
    );
  }

  /* 금기 목록이 켜져 있으면 그 카드의 바뀐 점을 보여 준다(원문은 영어). */
  function tabooHtml(card) {
    const taboo = MKH.data.tabooOf(card.code);
    if (!taboo) {
      return '';
    }
    const parts = [];
    if (taboo.xp) {
      parts.push('경험치 ' + (taboo.xp > 0 ? '+' : '') + taboo.xp);
    }
    if (taboo.deck_limit !== undefined) {
      parts.push(taboo.deck_limit ? '덱에 최대 ' + taboo.deck_limit + '장' : '덱에 넣을 수 없음(금지)');
    }
    if (taboo.exceptional) {
      parts.push('특출(경험치 2배 · 1장)');
    }
    if (taboo.cost) {
      parts.push('비용 ' + (taboo.cost > 0 ? '+' : '') + taboo.cost);
    }
    /* 12-17 하우스 금기(팀 — js/taboo.js)가 섞이면 제목에 같이 적는다. */
    const title = taboo.house ? '금기(하우스 포함)' : '금기 목록 ' + MKH.data.state.meta.taboo.date;
    return (
      '<div class="taboo"><b>' +
      escape(title) +
      '</b> ' +
      escape(parts.join(' · ')) +
      (taboo.text ? '<div>' + markup(taboo.text) + '</div>' : '') +
      '</div>'
    );
  }

  function footer(card, options) {
    const untranslated = card.ko_text === false && !translationOf(card) ? ' · 본문 미번역' : '';
    const pack = card.custom ? '커스텀' : MKH.data.nameOf('packs', card.pack_code) + ' #' + card.position + untranslated;
    const translate =
      card.ko_text === false
        ? '<button class="ghost mini" data-translate="' + escape(card.code) + '">' + (translationOf(card) ? '번역 고치기' : '번역 넣기') + '</button>'
        : '';
    const art =
      card.custom || options.noArt || MKH.data.imageOf(card.code)
        ? ''
        : '<button class="ghost mini" data-art="' + escape(card.code) + '">영어 그림</button>';
    return '<footer><span class="hint">' + escape(pack) + '</span><span class="fbtns">' + translate + art + '</span></footer>';
  }

  /* 가로로 쓰는 카드 종류 → 그림 묶음에 붙일 클래스. 시트에는 세로 칸에 눕혀 들어 있어 돌려서 보인다.
     주요사건 · 주요목적은 뒷면이 앞면과 반대쪽으로 누워 있어 뒷면만 거꾸로 돌린다(flipback). */
  const SIDEWAYS_TYPES = { investigator: ' sidewaysart', act: ' sidewaysart flipback', agenda: ' sidewaysart flipback' };

  /* 카드 그림(한국어 언어 팩 우선). 양면 카드는 두 면을 나란히. 그림 자리가 없으면 빈 글. */
  /* 12-09 망령 「뒷면은 스포잖아」: 탁자에서 크게 볼 때는 지금 보이는 면만 낸다 — face: 'front'(앞면만 — 주요사건 · 주요목적) ·
     'unrevealed'(공개 전 장소 — 공개 전 면만) · 'revealed'(공개한 장소 — 공개 면만). 안 주면(카드 DB) 두 면 다. */
  function artFaces(card, face) {
    const front = MKH.locmap.sprite(card.code, { big: true });
    const back = MKH.data.imageOf(card.code, true) ? MKH.locmap.sprite(card.code, { back: true, big: true }) : '';
    if (face === 'revealed') {
      return back || front;
    }
    return face ? front : front + back;
  }

  function artHtml(card, face) {
    if (card.custom || !MKH.data.imageOf(card.code)) {
      return '';
    }
    const faces = artFaces(card, face);
    return '<div class="cardart' + (SIDEWAYS_TYPES[card.type_code] || '') + '">' + faces + '</div>';
  }

  /* 자동화 구문(구문 DB — js/auto.js): 탁자가 이 카드 · 시나리오에서 읽어 움직이는 줄들. 12-09 망령 「구문 DB 에 넣어둬」. */
  /* 12-16 23:34 팀원 제보 「장소가 공개되지 않았는 데 장소의 자동화 구문을 그냥 보여줘서 스포일러」: 탁자의 크게 보기가 공개 전 면이면 구문을 안 보이고,
     앞면만 보이는 주요사건 · 주요목적(face 'front')은 뒷면 일을 뺀다. */
  function autoHtml(card, face) {
    if (face === 'unrevealed') {
      return '';
    }
    const lines = MKH.auto
      .linesOf(card.type_code === 'scenario' ? 'scen' : 'cards', card.code)
      .filter((line) => face !== 'front' || !MKH.auto.backLine(line));
    if (!lines.length) {
      return '';
    }
    const rows = lines.map((line) => '<code>' + escape(line) + '</code>').join('');
    return '<details class="autobox"><summary>자동화 구문 ' + lines.length + '줄</summary>' + rows + '</details>';
  }

  function portrait(card) {
    return card.portrait ? '<img class="port" src="' + escape(card.portrait) + '" alt="">' : '';
  }

  /* 커스텀 카드의 카드 그림(틀이 있는 종류 — js/cardart.js 가 그 자리에서 그린다). 편집기의 미리 보기는 그림을 따로 그리므로 뺀다(options.noFace). */
  function hasFace(card) {
    return Boolean(card.custom && MKH.cardart && MKH.cardart.templateOf(card));
  }

  /* 두 면이 있는 종류(장소 · 주요사건 · 주요목적 · 참조 · 조사자)는 두 면을 나란히, 가로 카드는 돌려 세운다. */
  function faceHtml(card, options) {
    if (!hasFace(card) || options.noFace) {
      return '';
    }
    const back = MKH.locmap.hasBack(card.code) ? MKH.locmap.sprite(card.code, { back: true }) : '';
    const wide = MKH.cardart.isWide(card) ? ' sidewaysart' : '';
    return '<div class="cardart cardface' + (back ? ' twofaces' : '') + wide + '">' + MKH.locmap.sprite(card.code) + back + '</div>';
  }

  /* 12-28 망령 「공개되지 않은 장소의 이름을 아래에 써서 스포함」: 공개 전 면을 볼 때는 그 면에 적힌 것만 — 이름은 뒷면 이름으로, 부제 · 특성 · 배경 글 · 카드 번호 · 원문은 뺀다. */
  function unrevealedFace(card) {
    return Object.assign({}, card, {
      name: MKH.data.faceName(card.code, false),
      subname: '',
      traits: '',
      flavor: '',
      text: '',
      is_unique: false,
    });
  }

  function render(source, options = {}) {
    const hidden = options.face === 'unrevealed';
    const card = hidden ? unrevealedFace(translated(source)) : translated(source);
    const isInvestigator = card.type_code === 'investigator';
    const unique = card.is_unique ? '<span class="uniq" title="고유">✦</span> ' : '';
    const subname = card.subname ? '<small>' + escape(MKH.text.plainSub(card.subname)) + '</small>' : '';
    return (
      '<article class="acard f-' +
      escape(card.faction_code || 'neutral') +
      ' t-' +
      escape(card.type_code) +
      '">' +
      '<header>' +
      costBadge(card) +
      '<div class="nm"><strong>' +
      unique +
      escape(card.name) +
      '</strong>' +
      subname +
      '</div>' +
      levelDots(card) +
      '</header>' +
      portrait(card) +
      faceHtml(card, options) +
      (card.portrait ? '' : artHtml(card, options.face)) +
      typeLine(card) +
      (isInvestigator ? skillBoxes(card) : hidden ? '' : statRow(card)) +
      '<div class="txt">' +
      markup(hidden ? card.back_text : card.text) +
      '</div>' +
      (card.flavor ? '<p class="flavor">' + markup(card.flavor) + '</p>' : '') +
      (isInvestigator ? '' : commitIcons(card)) +
      tabooHtml(card) +
      (options.face ? '' : backFace(card)) +
      autoHtml(card, options.face) +
      originalHtml(source, options.face) +
      (hidden ? '' : footer(source, options)) +
      '<div class="art" hidden></div><div class="tredit" hidden></div></article>'
    );
  }

  function toggleArt(button) {
    const box = button.closest('.acard').querySelector('.art');
    box.hidden = !box.hidden;
    if (!box.firstChild) {
      const image = document.createElement('img');
      image.alt = '영어 카드 그림';
      image.src = MKH.config.imageBase + button.dataset.art + '.png';
      image.onerror = () => {
        box.textContent = '그림을 불러오지 못했어요.';
      };
      box.appendChild(image);
    }
  }

  function toggleTranslate(button) {
    const box = button.closest('.acard').querySelector('.tredit');
    box.hidden = !box.hidden;
    if (!box.hidden) {
      box.innerHTML = translateEditorHtml(MKH.data.card(button.dataset.translate));
    }
  }

  function saveTranslation(area) {
    const code = area.closest('.acard').querySelector('[data-translate]').dataset.translate;
    const doc = MKH.store.get('translations', code) || { id: code };
    doc[area.dataset.tr] = area.value;
    MKH.store.put('translations', doc);
  }

  /* 카드 안 단추(영어 그림 · 번역)를 한 번에 건다. 탭마다 뿌리 요소에 한 번만 부른다. */
  function bindArt(root) {
    root.addEventListener('click', (event) => {
      const button = event.target.closest('[data-art], [data-translate], [data-trdone]');
      if (!button) {
        return;
      }
      if (button.dataset.art) {
        toggleArt(button);
      } else if (button.dataset.translate) {
        toggleTranslate(button);
      } else {
        button.closest('.acard').outerHTML = render(MKH.data.card(button.dataset.trdone));
      }
    });
    root.addEventListener('input', (event) => {
      if (event.target.dataset.tr) {
        saveTranslation(event.target);
      }
    });
  }

  /* 목록 한 줄에 이름 밑으로 보여 줄 정보. 종류마다 [딱지, 칸] 을 표로 둔다(없는 칸은 건너뛴다). */
  const ROW_META = {
    enemy: [
      ['전투', 'enemy_fight'],
      ['체력', 'health'],
      ['회피', 'enemy_evade'],
    ],
    enemy_location: [
      ['전투', 'enemy_fight'],
      ['체력', 'health'],
      ['회피', 'enemy_evade'],
    ],
    location: [
      ['장막', 'shroud'],
      ['단서', 'clues'],
    ],
    act: [
      ['단계', 'stage'],
      ['단서', 'clues'],
    ],
    agenda: [
      ['단계', 'stage'],
      ['파멸', 'doom'],
    ],
  };

  function rowMeta(card, showType) {
    const parts = showType ? [MKH.data.nameOf('types', card.type_code)] : [];
    if (card.xp) {
      parts.push('레벨 ' + card.xp);
    }
    if (ROW_META[card.type_code]) {
      ROW_META[card.type_code]
        .filter(([, key]) => card[key] != null)
        .forEach(([label, key]) => parts.push(label + ' ' + (card[key] === -2 ? 'X' : card[key])));
    } else {
      parts.push(MKH.text.plainSub(card.subname) || card.slot || '', card.type_code === 'investigator' ? '' : card.traits || '');
    }
    return parts.filter(Boolean).join(' · ');
  }

  function rowIcons(card) {
    const icons = SKILLS.map((skill) =>
      card.type_code !== 'investigator' && card['skill_' + skill] ? '<i class="ic ic-' + skill + '">' + card['skill_' + skill] + '</i>' : '',
    ).join('');
    return icons ? '<span class="ricons">' + icons + '</span>' : '';
  }

  /* 목록 한 줄. 카드 DB · 덱 · 시나리오가 같이 쓴다. options.type: 종류 이름도 보일지(여러 종류가 섞인 목록) · options.thumb: 줄 머리에 작은 카드 그림. */
  /* 목록 줄 머리의 작은 카드 그림(options.thumb 일 때만 — 그림이 없는 카드는 빈 글). */
  function rowThumb(card) {
    return MKH.data.imageOf(card.code) || hasFace(card) ? '<span class="cthumb">' + MKH.locmap.sprite(card.code) + '</span>' : '';
  }

  function row(card, extra = '', options = {}) {
    const cost = card.cost === undefined || card.cost === null ? '' : '<span class="rc">' + (card.cost === -2 ? 'X' : card.cost) + '</span>';
    return (
      '<div class="crow f-' +
      escape(card.faction_code || 'neutral') +
      '" data-code="' +
      escape(card.code) +
      '">' +
      (options.thumb ? rowThumb(card) : '') +
      cost +
      '<span class="cn"><b>' +
      escape(card.name) +
      (card.custom ? ' <i class="ctag">커스텀</i>' : '') +
      '</b><small>' +
      escape(rowMeta(card, options.type)) +
      '</small></span>' +
      rowIcons(card) +
      extra +
      '</div>'
    );
  }

  return { render, row, bindArt, tabooHtml };
})();
