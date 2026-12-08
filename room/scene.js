/* 탁자에 펼 시나리오 고르기: 고를 수 있는 시나리오 목록과, 고른 시나리오의 구성(조우 덱 · 주요사건 · 주요목적 · 시작 장소 · 따로 둔 카드).
   공식 시나리오는 SCED 배치 자료(MKH.data.sceneOf)가 있으면 그것을 쓰고, 없는 공식 시나리오와 오리지널 시나리오는 카드 목록에서 구성을 짠다 —
   이때는 시작 배치를 모르므로 장소가 모두 「따로 둔 카드」로 가고, 탁자에서 빈 칸을 골라 놓는다.
   12-09 망령 「구조 파악해서 오리지널 시나리오 제작도 좀 해볼 수 있게」: 세션 노트에서 만든 오리지널 시나리오(mkhs)도 여기서 편다. */
MKH.roomscene = (function () {
  /* 조우 덱에 들어가는 종류. */
  const ENCOUNTER_TYPES = ['enemy', 'treachery'];
  /* 한 줄로 차례가 있는 종류(단계 → 번호 순). */
  const THREAD_TYPES = ['agenda', 'act'];
  const CUSTOM_GROUP = '오리지널 시나리오';

  function byStage(cards, type) {
    return cards
      .filter((card) => card.type_code === type)
      .sort((left, right) => (left.stage || 0) - (right.stage || 0) || (left.position || 0) - (right.position || 0))
      .map((card) => card.code);
  }

  function setCards(setCodes) {
    return MKH.data.state.encounter.filter((card) => setCodes.includes(card.encounter_code) && !card.hidden);
  }

  /* 카드 목록에서 구성을 짠다. own = 시나리오 자기 카드, shared = 함께 쓰는 조우 세트의 카드(조우 덱에만 섞는다). */
  function sceneFromCards(own, shared) {
    const enc = {};
    own
      .concat(shared)
      .filter((card) => ENCOUNTER_TYPES.includes(card.type_code))
      .forEach((card) => (enc[card.code] = (enc[card.code] || 0) + (card.quantity || 1)));
    const aside = own.filter((card) => !ENCOUNTER_TYPES.concat(THREAD_TYPES, ['scenario']).includes(card.type_code)).map((card) => card.code);
    return { enc, agenda: byStage(own, 'agenda'), act: byStage(own, 'act'), aside, start: [] };
  }

  function hasLayout(reference) {
    return ((MKH.data.sceneOf(reference.code) || {}).start || []).length > 0;
  }

  function officialChoice(reference) {
    return {
      id: reference.code,
      name: reference.name + (hasLayout(reference) ? '' : ' (배치는 손으로)'),
      group: MKH.data.nameOf('cycles', MKH.data.cycleOf(reference)),
      search: reference,
    };
  }

  function customDocs() {
    return MKH.store.list('scenarios').filter((doc) => doc.custom);
  }

  /* 고를 수 있는 시나리오: [{ id, name, group, search(찾기에 쓰는 카드 꼴) }] — 오리지널이 맨 위. */
  function choices() {
    const custom = customDocs().map((doc) => ({ id: doc.id, name: doc.name, group: CUSTOM_GROUP, search: { name: doc.name } }));
    const official = MKH.data.state.encounter.filter((card) => card.type_code === 'scenario').map(officialChoice);
    return custom.concat(official);
  }

  function customPick(doc) {
    const own = doc.cards.map((code) => MKH.store.get('cards', code)).filter(Boolean);
    const reference = own.find((card) => card.type_code === 'scenario') || { code: doc.id };
    return { id: doc.id, name: doc.name, reference, scene: sceneFromCards(own, setCards(doc.sets || [])) };
  }

  function officialPick(reference) {
    const own = MKH.data.state.encounter.filter((card) => card.encounter_code === reference.encounter_code && !card.hidden);
    const shared = setCards((MKH.store.get('scenarios', reference.code) || {}).sets || []);
    const scene = hasLayout(reference) ? MKH.data.sceneOf(reference.code) : sceneFromCards(own, shared);
    return { id: reference.code, name: reference.name, reference, scene };
  }

  /* 고른 시나리오: { id, name, reference(참조 카드), scene } */
  function pick(id) {
    const doc = customDocs().find((item) => item.id === id);
    return doc ? customPick(doc) : officialPick(MKH.data.card(id));
  }

  return { choices, pick };
})();
