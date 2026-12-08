/* 커스텀 카드 편집기. 전용 카드(커스텀 조사자)와 오리지널 시나리오 카드가 같이 쓴다.
   종류마다 고칠 칸은 표 하나(FIELDS)에서 정한다. 새 칸은 표에 줄을 더한다. */
MKH.cardedit = (function () {
  const { escape } = MKH.text;
  const NUMBER = 'number';
  const COMMON = [
    ['name', '이름'],
    ['traits', '특성'],
  ];
  const FIELDS = {
    asset: [
      ['cost', '비용', NUMBER],
      ['slot', '슬롯'],
      ['health', '체력', NUMBER],
      ['sanity', '정신력', NUMBER],
    ],
    event: [['cost', '비용', NUMBER]],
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
    'skull',
    'cultist',
    'tablet',
    'elder_thing',
    'per_investigator',
  ];
  const SKILL_TYPES = ['asset', 'event', 'skill'];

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

  function inputHtml([field, label, kind], card) {
    const value = card[field] == null ? '' : card[field];
    const attributes = kind === NUMBER ? ' type="number" min="0" max="20" class="num"' : '';
    return '<label>' + label + '<input data-cf="' + field + '"' + attributes + ' value="' + escape(value) + '"></label>';
  }

  function skillInputs(card) {
    if (!SKILL_TYPES.includes(card.type_code)) {
      return '';
    }
    return (
      '<div class="row">' +
      MKH.text.SKILLS.map((skill) => inputHtml(['skill_' + skill, MKH.text.ICONS[skill] + ' 아이콘', NUMBER], card)).join('') +
      '</div>'
    );
  }

  function html(code) {
    const card = MKH.store.get('cards', code);
    if (!card) {
      return '';
    }
    const symbols = SYMBOLS.map((symbol) => '<button class="ghost mini" data-cardsym="' + symbol + '">' + MKH.text.ICONS[symbol] + '</button>').join(
      '',
    );
    const back = BACK[card.type_code]
      ? '<label class="note"><span>' +
        BACK[card.type_code] +
        '</span><textarea data-cf="back_text" rows="3">' +
        escape(card.back_text || '') +
        '</textarea></label>'
      : '';
    return (
      '<div class="cardedit" data-card="' +
      code +
      '"><div class="row">' +
      COMMON.concat(FIELDS[card.type_code] || [])
        .map((field) => inputHtml(field, card))
        .join('') +
      inputHtml(['quantity', '장수', NUMBER], card) +
      '</div>' +
      skillInputs(card) +
      '<div class="note"><span>' +
      (TEXT_LABEL[card.type_code] || '카드 글') +
      '</span><div class="symbols">' +
      symbols +
      '</div><textarea data-cf="text" rows="4" aria-label="카드 글">' +
      escape(card.text || '') +
      '</textarea></div>' +
      back +
      '<div class="cardpreview">' +
      MKH.cardview.render(card, { noArt: true }) +
      '</div></div>'
    );
  }

  function isNumberField(card, field) {
    return (
      field === 'quantity' || field.startsWith('skill_') || (FIELDS[card.type_code] || []).some(([name, , kind]) => name === field && kind === NUMBER)
    );
  }

  /* 편집기 안의 입력이면 카드를 고치고 미리 보기를 새로 그린 뒤 true. */
  function onInput(event) {
    const field = event.target.dataset.cf;
    const box = event.target.closest('.cardedit');
    if (!field || !box) {
      return false;
    }
    const card = MKH.store.get('cards', box.dataset.card);
    if (isNumberField(card, field)) {
      if (event.target.value === '') {
        delete card[field];
      } else {
        card[field] = Number(event.target.value);
      }
    } else {
      card[field] = event.target.value;
    }
    MKH.store.put('cards', card);
    box.querySelector('.cardpreview').innerHTML = MKH.cardview.render(card, { noArt: true });
    return true;
  }

  /* 기호 단추: 카드 글 끝에 기호를 붙인다. */
  function onClick(event) {
    const button = event.target.closest('[data-cardsym]');
    if (!button) {
      return false;
    }
    const area = button.closest('.cardedit').querySelector('[data-cf="text"]');
    area.value += '[' + button.dataset.cardsym + '] ';
    area.dispatchEvent(new Event('input', { bubbles: true }));
    area.focus();
    return true;
  }

  return { blank, html, onInput, onClick };
})();
