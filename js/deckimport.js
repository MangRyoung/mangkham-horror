/* 덱 가져오기: ArkhamDB · arkham.build 의 공개 덱을 조사자 시트로 옮긴다.
   주소 꼴마다 불러올 API 주소를 표 하나(SOURCES)에서 정한다. */
MKH.deckimport = (function () {
  const api = () => MKH.config.deckApi;
  /* [주소에서 번호를 뽑는 식, 번호 → 차례로 불러 볼 API 주소들] */
  const SOURCES = [
    [/arkhamdb\.com\/decklist\/view\/(\d+)/, (id) => [api().arkhamdb + '/decklist/' + id]],
    [/arkhamdb\.com\/deck\/view\/(\d+)/, (id) => [api().arkhamdb + '/deck/' + id]],
    [/arkham\.build\/(?:share|deck\/view|deck)\/([\w-]+)/, (id) => [api().arkhamBuild + '/' + id]],
    [/^(\d+)$/, (id) => [api().arkhamdb + '/decklist/' + id, api().arkhamdb + '/deck/' + id]],
    [/^([\w-]{8,})$/, (id) => [api().arkhamBuild + '/' + id]],
  ];

  function candidates(input) {
    const text = input.trim();
    for (const [pattern, build] of SOURCES) {
      const match = text.match(pattern);
      if (match) {
        return build(match[1]);
      }
    }
    return [];
  }

  async function fetchDeck(input) {
    const urls = candidates(input);
    if (!urls.length) {
      throw new Error('덱 주소나 번호를 알아보지 못했어요.');
    }
    for (const url of urls) {
      try {
        const response = await fetch(url);
        const deck = response.ok ? await response.json() : null;
        if (deck && deck.investigator_code && deck.slots) {
          return deck;
        }
      } catch (error) {
        /* 다음 주소를 불러 본다. */
      }
    }
    throw new Error('덱을 불러오지 못했어요. 공개된 덱인지 확인해 주세요.');
  }

  /* 12-17 03:31 ArkhamDB 덱 정보(meta — JSON 글): 붙일 카드 고른 것(attachments_<번호> — 계획 엄수 · 조 다이아몬드 …)과 따로 덱(extra_deck — 평행 짐 컬버 영혼 덱).
     탁자가 앉을 때 묻지 않고 그대로 쓴다(SCED DeckImporter 와 같게). */
  function deckMetaParts(raw) {
    let meta = {};
    try {
      meta = typeof raw === 'string' ? JSON.parse(raw || '{}') : raw || {};
    } catch (error) {
      meta = {};
    }
    const list = (text) =>
      String(text || '')
        .split(',')
        .filter((code) => MKH.data.card(code));
    const attachments = {};
    Object.keys(meta)
      .filter((key) => key.startsWith('attachments_'))
      .forEach((key) => (attachments[key.slice('attachments_'.length)] = list(meta[key])));
    const side = {};
    list(meta.extra_deck).forEach((code) => (side[code] = (side[code] || 0) + 1));
    return Object.assign(Object.keys(attachments).length ? { attachments } : {}, Object.keys(side).length ? { side } : {});
  }

  /* 가져온 덱을 시트 문서로. 우리 데이터에 없는 카드는 빼고 그 수를 알려 준다. */
  function toSheet(deck) {
    const known = {};
    let unknown = 0;
    Object.entries(deck.slots).forEach(([code, quantity]) => {
      if (MKH.data.card(code)) {
        known[code] = quantity;
      } else {
        unknown += 1;
      }
    });
    const sheet = {
      id: MKH.store.newId('sh'),
      name: deck.name || '',
      investigator: deck.investigator_code,
      deck: known,
      xp: deck.xp || 0,
      physical: 0,
      mental: 0,
      notes: '',
      taboo: Boolean(deck.taboo_id),
    };
    Object.assign(sheet, deckMetaParts(deck.meta));
    return { sheet, unknown };
  }

  async function run(input) {
    const deck = await fetchDeck(input);
    if (!MKH.data.card(deck.investigator_code)) {
      throw new Error('이 덱의 조사자(' + deck.investigator_code + ')가 데이터에 없어요.');
    }
    return toSheet(deck);
  }

  return { run, candidates };
})();
