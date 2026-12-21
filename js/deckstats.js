/* 덱 분석: 시트의 덱을 세어 비용 분포 · 기술 아이콘 · 종류 · 슬롯을 한눈에 보이는 작은 판으로 만든다. 화면을 모르고 덱만 읽는다.
   12-09 망령 「메이킹 시트 쪽도 기능 개선과 ui 전체 개선」: 덱을 짜면서 비용이 몰렸는지, 아이콘이 모자란지 바로 보이게. */
MKH.deckstats = (function () {
  const { escape } = MKH.text;
  /* 비용 칸: 0 · 1 · 2 · 3 · 4 · 5 이상 · X(비용이 정해지지 않음). 비용이 없는 카드(기술 등)는 세지 않는다. */
  const COST_TOP = 5;
  const COST_LABELS = ['0', '1', '2', '3', '4', '5+', 'X'];
  const COST_X = -2;
  const BAR_MAX = 46;
  /* 세는 종류. 이름은 자료의 것(자산 · 이벤트 · 능력)을 쓴다. 약점은 종류와 상관없이 따로 센다. */
  const TYPES = ['asset', 'event', 'skill'];

  /* 덱의 카드들: [카드, 장수]. 데이터에 없는 번호는 뺀다. */
  function entries(deck) {
    return Object.entries(deck)
      .map(([code, quantity]) => [MKH.data.card(code), quantity])
      .filter(([card]) => card);
  }

  function isWeakness(card) {
    return Boolean(card.subtype_code);
  }

  function costSlot(card) {
    if (card.cost === undefined || card.cost === null) {
      return -1;
    }
    return card.cost === COST_X ? COST_LABELS.length - 1 : Math.min(COST_TOP, card.cost);
  }

  function count(deck) {
    const stats = { costs: COST_LABELS.map(() => 0), skills: {}, types: {}, slots: {}, weakness: 0 };
    entries(deck).forEach(([card, quantity]) => {
      if (isWeakness(card)) {
        stats.weakness += quantity;
        return;
      }
      const slot = costSlot(card);
      if (slot >= 0) {
        stats.costs[slot] += quantity;
      }
      MKH.text.SKILLS.forEach((skill) => {
        stats.skills[skill] = (stats.skills[skill] || 0) + (card['skill_' + skill] || 0) * quantity;
      });
      stats.types[card.type_code] = (stats.types[card.type_code] || 0) + quantity;
      if (card.slot) {
        stats.slots[card.slot] = (stats.slots[card.slot] || 0) + quantity;
      }
    });
    return stats;
  }

  function costBarsHtml(costs) {
    const top = Math.max(1, ...costs);
    const bars = costs.map((amount, index) => {
      const height = Math.round((amount / top) * BAR_MAX);
      return `<span class="dsbar"><b>${amount || ''}</b><i style="height:${height}px"></i><small>${COST_LABELS[index]}</small></span>`;
    });
    return `<div class="dsbox"><h4>비용 분포</h4><div class="dsbars">${bars.join('')}</div></div>`;
  }

  function skillsHtml(skills) {
    const icons = MKH.text.SKILLS.map(
      (skill) => `<span class="dsskill"><i class="ic ic-${skill}">${MKH.text.ICONS[skill]}</i><b>${skills[skill] || 0}</b></span>`,
    );
    return `<div class="dsbox"><h4>기술 아이콘</h4><div class="dsskills">${icons.join('')}</div></div>`;
  }

  function countsHtml(stats) {
    const types = TYPES.map(
      (type) => `<span class="dschip"><small>${escape(MKH.data.nameOf('types', type))}</small><b>${stats.types[type] || 0}</b></span>`,
    );
    const weakness = `<span class="dschip weak"><small>약점</small><b>${stats.weakness}</b></span>`;
    const slots = Object.entries(stats.slots)
      .sort((left, right) => right[1] - left[1])
      .map(([slot, amount]) => `<span class="dschip dsslot"><small>${escape(slot)}</small><b>${amount}</b></span>`);
    return `<div class="dsbox wide"><h4>구성</h4><div class="dschips">${types.join('')}${weakness}${slots.join('')}</div></div>`;
  }

  /* 덱 분석 판. 덱이 비었으면 빈 글. */
  function html(deck) {
    if (!entries(deck).length) {
      return '';
    }
    const stats = count(deck);
    return `<div class="deckstats">${costBarsHtml(stats.costs)}${skillsHtml(stats.skills)}${countsHtml(stats)}</div>`;
  }

  /* 덱을 글로: 종류별로 「2x 이름 (레벨)」 줄. 채팅 · 메모에 붙여 넣는 용도. */
  function asText(title, deck) {
    const lines = entries(deck)
      .sort(([left], [right]) => left.type_code.localeCompare(right.type_code) || left.name.localeCompare(right.name, 'ko'))
      .map(([card, quantity]) => `${quantity}x ${card.name}${card.xp ? ' (' + card.xp + ')' : ''}${isWeakness(card) ? ' [약점]' : ''}`);
    return [title, ''].concat(lines).join('\n');
  }

  return { html, asText, count };
})();
