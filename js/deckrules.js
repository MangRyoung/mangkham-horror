/* 덱 구성 규칙 읽기와 검사. ArkhamDB 의 deck_options · deck_requirements 꼴을 그대로 쓴다. */
MKH.deckrules = (function () {
  /* 글만으로는 판정할 수 없어 사람이 확인해야 하는 조건들. */
  const MANUAL_KEYS = ['text', 'tag', 'uses', 'faction_select', 'option_select', 'deck_size_select', 'atleast', 'base_level', 'permanent'];

  function parseRequirements(raw) {
    const result = { size: 30, cards: [], random: [] };
    String(raw || '')
      .split(',')
      .map((part) => part.trim().split(':'))
      .forEach(([kind, ...rest]) => {
        if (kind === 'size') {
          result.size = Number(rest[0]) || 30;
        } else if (kind === 'card') {
          result.cards.push(rest);
        } else if (kind === 'random') {
          result.random.push(rest.join(':'));
        }
      });
    return result;
  }

  function factionsOf(card) {
    return [card.faction_code, card.faction2_code, card.faction3_code].filter(Boolean);
  }

  function traitMatch(card, traits) {
    const own = String(card.traits_en || card.traits || '').toLowerCase();
    return traits.some((trait) => own.includes(String(trait).toLowerCase() + '.'));
  }

  function matches(card, option) {
    if (option.faction && !factionsOf(card).some((faction) => option.faction.includes(faction))) {
      return false;
    }
    if (option.level && !((card.xp || 0) >= option.level.min && (card.xp || 0) <= option.level.max)) {
      return false;
    }
    if (option.trait && !traitMatch(card, option.trait)) {
      return false;
    }
    if (option.type && !option.type.includes(card.type_code)) {
      return false;
    }
    return true;
  }

  function isManual(option) {
    return MANUAL_KEYS.some((key) => option[key] !== undefined);
  }

  /* 카드가 걸리는 첫 조건의 번호. 없으면 -1, 「제외」 조건에 걸리면 -2. */
  function optionIndex(card, options) {
    for (let position = 0; position < options.length; position += 1) {
      const option = options[position];
      if (!isManual(option) && matches(card, option)) {
        return option.not ? -2 : position;
      }
    }
    return -1;
  }

  function isChoosable(card) {
    return !card.subtype_code && !card.restrictions && card.xp !== undefined;
  }

  function countsTowardSize(card) {
    return isChoosable(card) && !card.permanent;
  }

  /* 12-19 20:06 망령 「표적 3장 넣으면 경험치 3점임」: 무수한 카드는 같은 이름 · 같은 레벨을 몇 장 넣어도(자기강화처럼 부제가 달라도) 한 장 몫의 경험치만 센다. */
  function xpOf(card, taboo, quantity, paidMyriad) {
    const each = ((card.xp || 0) + (taboo.xp || 0)) * (card.exceptional || taboo.exceptional ? 2 : 1);
    if (!MKH.data.isMyriad(card.code)) {
      return each * quantity;
    }
    const key = card.name + '|' + (card.xp || 0);
    if (paidMyriad.has(key)) {
      return 0;
    }
    paidMyriad.add(key);
    return each;
  }

  /* deck: { 카드 번호: 장수 }. 돌려주는 값은 화면에 그대로 쓸 요약. */
  function check(investigator, deck) {
    const options = investigator.deck_options || [];
    const requirements = parseRequirements(investigator.deck_requirements);
    const summary = {
      size: 0,
      need: requirements.size,
      xp: 0,
      outside: [],
      overLimit: [],
      tabooOver: [],
      manual: options.some(isManual),
      missing: [],
    };
    const used = options.map(() => 0);
    const paidMyriad = new Set();
    Object.entries(deck).forEach(([code, quantity]) => {
      const card = MKH.data.card(code);
      if (!card || !isChoosable(card)) {
        return;
      }
      const taboo = MKH.data.tabooOf(code) || {};
      summary.xp += xpOf(card, taboo, quantity, paidMyriad);
      /* 12-17 금기의 덱 최대 · 금지(공식 · 하우스 — js/taboo.js). */
      if (taboo.deck_limit !== undefined && quantity > taboo.deck_limit) {
        summary.tabooOver.push({ code, limit: taboo.deck_limit, quantity });
      }
      if (countsTowardSize(card)) {
        summary.size += quantity;
      }
      const position = optionIndex(card, options);
      if (position < 0) {
        summary.outside.push(code);
      } else {
        used[position] += quantity;
      }
    });
    options.forEach((option, position) => {
      if (option.limit && used[position] > option.limit) {
        summary.overLimit.push({ option, used: used[position] });
      }
    });
    requirements.cards.forEach((group) => {
      if (!group.some((code) => deck[code])) {
        summary.missing.push(group[0]);
      }
    });
    return summary;
  }

  /* 조건 하나를 사람이 읽는 한 줄로. 커스텀 조사자 편집기와 시트가 같이 쓴다. */
  function describe(option) {
    const parts = [];
    if (option.faction) {
      parts.push(option.faction.map((faction) => MKH.data.nameOf('factions', faction)).join(' · '));
    }
    if (option.trait) {
      parts.push('특성 ' + option.trait.map(MKH.data.traitName).join(' · '));
    }
    if (option.type) {
      parts.push(option.type.map((type) => MKH.data.nameOf('types', type)).join(' · '));
    }
    if (option.level) {
      parts.push('레벨 ' + option.level.min + '–' + option.level.max);
    }
    if (option.limit) {
      parts.push('최대 ' + option.limit + '장');
    }
    if (option.not) {
      parts.push('제외');
    }
    if (isManual(option)) {
      parts.push('직접 확인');
    }
    /* 12-19 커스텀 조사자의 「이외의」 줄(js/custom.js laterOptions — 직업 규칙 뒤에 센다). */
    return (option.other ? '이외의 ' : '') + (parts.join(', ') || '조건');
  }

  return { parseRequirements, optionIndex, isChoosable, check, describe, isManual };
})();
