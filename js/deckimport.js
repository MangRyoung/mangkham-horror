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
