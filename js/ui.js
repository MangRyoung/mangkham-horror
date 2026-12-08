/* 여러 탭이 같이 쓰는 작은 화면 조각. */
MKH.ui = (function () {
  const { escape } = MKH.text;

  /* 고르는 딱지 줄. items: [[값, 글]], current: 지금 값. data-<name>="값" 으로 눌림을 알린다. */
  function chips(name, items, current) {
    return (
      '<div class="chips">' +
      items
        .map(
          ([value, label]) =>
            '<button class="pick' + (value === current ? ' on' : '') + '" data-' + name + '="' + escape(value) + '">' + escape(label) + '</button>',
        )
        .join('') +
      '</div>'
    );
  }

  function factionChips(name, current, withAll) {
    const items = ['guardian', 'seeker', 'rogue', 'mystic', 'survivor', 'neutral'].map((code) => [code, MKH.data.nameOf('factions', code)]);
    return chips(name, withAll ? [['', '전체']].concat(items) : items, current);
  }

  /* 숫자 단추: − 값 + . data-step="칸 이름" data-by="±1". */
  function stepper(field, value, label) {
    return (
      '<span class="stepper"><small>' +
      escape(label) +
      '</small><button class="ghost mini" data-step="' +
      field +
      '" data-by="-1">−</button>' +
      '<b>' +
      value +
      '</b><button class="ghost mini" data-step="' +
      field +
      '" data-by="1">+</button></span>'
    );
  }

  function debounce(run, wait) {
    let timer = 0;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => run(...args), wait);
    };
  }

  function matchesQuery(card, query) {
    if (!query) {
      return true;
    }
    const haystack = [card.name, card.name_en, card.subname, card.traits, card.text].join(' ').toLowerCase();
    return query
      .toLowerCase()
      .split(/\s+/)
      .every((word) => haystack.includes(word));
  }

  return { chips, factionChips, stepper, debounce, matchesQuery };
})();
