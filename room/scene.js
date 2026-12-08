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
    const merged = new Set(Object.values(MKH.data.state.sced ? MKH.data.state.sced.scen : {}).flatMap((scene) => scene.aside));
    const official = MKH.data.state.encounter
      .filter((card) => card.type_code === 'scenario' && !(isReturn(card.code) && merged.has(card.code)))
      .map(officialChoice);
    return custom.concat(official);
  }

  function customPick(doc) {
    const own = doc.cards.map((code) => MKH.store.get('cards', code)).filter(Boolean);
    const reference = own.find((card) => card.type_code === 'scenario') || { code: doc.id };
    return {
      id: doc.id,
      name: doc.name,
      reference,
      scene: sceneFromCards(own, setCards(doc.sets || [])),
      steps: MKH.auto.setupSteps(reference.code),
    };
  }

  /* 12-09 「돌아온 …」 상자의 카드(번호 50 ~ 54 로 시작)가 SCED 배치 자료에 본편 시나리오와 섞여 있다.
     본편을 펼 때는 같은 이름의 본편 카드로 바꾸고(이미 있으면 뺀다), 짝이 없는 것은 뺀다. 「돌아온 …」 시나리오를 펼 때는 그대로 둔다. */
  const RETURN_BOXES = ['50', '51', '52', '53', '54'];

  function isReturn(code) {
    return RETURN_BOXES.includes(String(code).slice(0, 2));
  }

  /* 「돌아온 …」 상자가 갈아 끼우는 조우 세트 → 본편의 세트. */
  const RETURN_SETS = {
    erratic_fear: 'striking_fear',
    neurotic_fear: 'striking_fear',
    creeping_cold: 'chilling_cold',
    resurgent_evils: 'ancient_evils',
    delusory_evils: 'ancient_evils',
    secret_doors: 'locked_doors',
    yog_sothoths_emissaries: 'hideous_abominations',
    beyond_the_threshold: 'sorcery',
    doomed_expedition: 'expedition',
    maddening_delusions: 'delusions',
    hasturs_envoys: 'hasturs_gift',
    decaying_reality: 'decay',
  };

  /* 본편의 짝: 같은 종류에 이름이 같은 카드, 없으면(주요사건 · 주요목적) 같은 단계의 카드. */
  function baseTwin(code, reference) {
    const card = MKH.data.card(code) || {};
    const own = MKH.data.state.encounter.filter((item) => item.encounter_code === reference.encounter_code && item.type_code === card.type_code);
    const twin = own.find((item) => item.name_en === card.name_en) || own.find((item) => card.stage && item.stage === card.stage);
    return twin ? twin.code : '';
  }

  /* 번호 목록에서 「돌아온」 카드를 본편 짝으로 바꾼다(차례는 그대로). 짝이 없거나 이미 목록에 있으면 뺀다. */
  function baseCodes(codes, reference) {
    const kept = [];
    codes.forEach((code) => {
      const base = isReturn(code) ? baseTwin(code, reference) : code;
      if (base && !kept.includes(base) && (base === code || !codes.includes(base))) {
        kept.push(base);
      }
    });
    return kept;
  }

  /* 조우 덱 구성에서 「돌아온」 세트를 본편 세트로 갈아 끼운다. 그 시나리오만의 「돌아온」 카드는 뺀다. */
  function baseEncounter(enc) {
    const kept = Object.fromEntries(Object.entries(enc).filter(([code]) => !isReturn(code)));
    const swapped = new Set(Object.keys(enc).map((code) => RETURN_SETS[(MKH.data.card(code) || {}).encounter_code]));
    setCards(Array.from(swapped))
      .filter((card) => ENCOUNTER_TYPES.includes(card.type_code))
      .forEach((card) => (kept[card.code] = card.quantity || 1));
    return kept;
  }

  function withoutReturn(scene, reference) {
    const cellOf = (code) => scene.start.find(([other]) => other === code || (isReturn(other) && baseTwin(other, reference) === code));
    const startCodes = baseCodes(
      scene.start.map(([code]) => code),
      reference,
    );
    return {
      enc: baseEncounter(scene.enc),
      agenda: baseCodes(scene.agenda, reference),
      act: baseCodes(scene.act, reference),
      aside: scene.aside.filter((code) => !isReturn(code)),
      start: startCodes.map((code) => [code, cellOf(code)[1], cellOf(code)[2]]),
    };
  }

  /* ── 「돌아온 …」 판으로 펴기 (12-09 망령 「돌아온 시리즈로 하고 싶으면 돌아온으로 할 수 있게」) ──
     SCED 배치 자료는 본편과 「돌아온」이 한데 섞인 것이라, 거르지 않고 그대로 펴면 「돌아온」 판이 된다. */
  function sceneCodes(scene) {
    return Object.keys(scene.enc).concat(
      scene.aside,
      scene.agenda,
      scene.act,
      scene.start.map(([code]) => code),
    );
  }

  /* 그 시나리오의 「돌아온」 참조 카드(배치 자료에 섞여 있을 때만). 없으면 null. */
  function returnReference(referenceCode) {
    const scene = MKH.data.sceneOf(referenceCode);
    const code = scene && scene.aside.find((item) => isReturn(item) && (MKH.data.card(item) || {}).type_code === 'scenario');
    return code ? MKH.data.card(code) : null;
  }

  function hasReturn(referenceCode) {
    const scene = MKH.data.sceneOf(referenceCode);
    return Boolean(scene) && !isReturn(referenceCode) && sceneCodes(scene).some(isReturn);
  }

  /* 본편의 세팅 구문에 적힌 카드 번호 옆에, 이름이 같은 「돌아온」 판본을 보탠다(장소 판본 고르기에 같이 들어가게). */
  function withReturnTwins(step, scene) {
    const extras = sceneCodes(scene).filter(isReturn);
    const widen = (codes) =>
      codes.concat(
        extras.filter(
          (extra) => !codes.includes(extra) && codes.some((code) => (MKH.data.card(code) || {}).name_en === MKH.data.card(extra).name_en),
        ),
      );
    const widened = Object.assign({}, step);
    ['codes', 'places'].filter((key) => step[key]).forEach((key) => (widened[key] = widen(step[key])));
    return widened;
  }

  /* 「돌아온」 판의 세팅: 그 참조 카드에 적어 둔 구문이 있으면 그것을, 없으면 본편 구문에 「돌아온」 판본을 보태서. */
  function returnSteps(reference, scene, answers) {
    const twin = returnReference(reference.code);
    const own = twin ? MKH.auto.setupSteps(twin.code, answers) : [];
    return own.length ? own : MKH.auto.setupSteps(reference.code, answers).map((step) => withReturnTwins(step, scene));
  }

  function returnPick(reference, answers) {
    const scene = MKH.data.sceneOf(reference.code);
    const twin = returnReference(reference.code);
    const name = twin ? twin.name : '돌아온 ' + reference.name;
    return { id: reference.code, name, reference, scene, steps: returnSteps(reference, scene, answers) };
  }

  function officialPick(reference, answers) {
    const own = MKH.data.state.encounter.filter((card) => card.encounter_code === reference.encounter_code && !card.hidden);
    const shared = setCards((MKH.store.get('scenarios', reference.code) || {}).sets || []);
    const scene = hasLayout(reference) ? withoutReturn(MKH.data.sceneOf(reference.code), reference) : sceneFromCards(own, shared);
    return { id: reference.code, name: reference.name, reference, scene, steps: MKH.auto.setupSteps(reference.code, answers) };
  }

  /* 고른 시나리오: { id, name, reference(참조 카드), scene, steps(세팅 구문) }. edition = 'return' 이면 「돌아온」 판, answers = 펴기 전 질문에 고른 답. */
  function pick(id, edition, answers) {
    const doc = customDocs().find((item) => item.id === id);
    if (doc) {
      return customPick(doc);
    }
    return edition === 'return' && hasReturn(id) ? returnPick(MKH.data.card(id), answers) : officialPick(MKH.data.card(id), answers);
  }

  return { choices, pick, hasReturn };
})();
