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

  /* SCED 구성 자료(조우 덱 · 따로 둔 카드)가 있는 시나리오인가. 시작 장소가 비어 있어도(장소를 모두 덱에서 놓는 시나리오) 자료가 있으면 그것을 쓴다. */
  function hasScene(reference) {
    const scene = MKH.data.sceneOf(reference.code) || { start: [], aside: [], enc: {} };
    return scene.start.length + scene.aside.length + Object.keys(scene.enc).length > 0;
  }

  /* 장소를 놓지 않는 세팅 일 — 이것뿐인 시나리오는 여전히 「배치는 손으로」(12-14: 시작 장소 줄만 얹힌 시나리오). */
  const NOT_LAYOUT = ['notice', 'seatsTo'];

  /* 장소가 저절로 놓이는가: SCED 에 시작 자리가 있거나, 구문 DB 에 세팅 줄이 있다. 아니면 목록에 「(배치는 손으로)」. */
  function hasLayout(reference) {
    return (
      ((MKH.data.sceneOf(reference.code) || {}).start || []).length > 0 ||
      MKH.auto.setupSteps(reference.code).some((step) => !NOT_LAYOUT.includes(step.op))
    );
  }

  function officialChoice(reference) {
    return {
      id: reference.code,
      name: reference.name + (hasLayout(reference) ? '' : ' (배치는 손으로)'),
      group: MKH.data.nameOf('cycles', MKH.data.cycleOf(reference)),
      cycle: MKH.data.cycleOf(reference),
      search: reference,
    };
  }

  /* 12-14 (전부 검토): 난이도별 참조 카드가 따로 실린 시나리오(바위에 새겨져 있나니)는 목록에 같은 이름이 둘 — 참조 카드 첫 줄의 난이도를 이름 뒤에 붙여 가른다. */
  function tellApart(choice, all) {
    const twins = all.filter((other) => other.group === choice.group && other.name === choice.name);
    const difficulty = String(choice.search.text || '')
      .split(/\n| - /)[0]
      .trim();
    return twins.length > 1 && difficulty ? Object.assign({}, choice, { label: choice.name + ' — ' + difficulty }) : choice;
  }

  function customDocs() {
    return MKH.store.list('scenarios').filter((doc) => doc.custom);
  }

  /* 고를 수 있는 시나리오: [{ id, name, group, search(찾기에 쓰는 카드 꼴) }] — 오리지널이 맨 위. */
  function choices() {
    const custom = customDocs().map((doc) => ({ id: doc.id, name: doc.name, group: CUSTOM_GROUP, search: { name: doc.name } }));
    const merged = new Set(Object.values(MKH.data.state.sced ? MKH.data.state.sced.scen : {}).flatMap((scene) => scene.aside));
    const scenarios = MKH.data.state.encounter.filter((card) => card.type_code === 'scenario');
    scenarios.forEach((card) => (madeReturnScene(card) || { aside: [] }).aside.forEach((code) => merged.add(code)));
    const official = scenarios.filter((card) => !(isReturn(card.code) && (merged.has(card.code) || emptyScene(card)))).map(officialChoice);
    return custom.concat(official.map((choice) => tellApart(choice, official)));
  }

  /* 12-23 08:55: 준비 줄도 배치 자료도 없는 「돌아온」 참조 카드(고대 문명의 심장부 2부 — 1부와 한 시나리오로 편다)가 목록에 따로 떠, 고르면 빈 판이 펴졌다. */
  function emptyScene(card) {
    return !hasScene(card) && !MKH.auto.setupSteps(card.code).length;
  }

  /* 12-14 (전부 검토 — 묶음마다 다음 시나리오 줄 세워 보기): 외전 · 평행 세계 · 돌아온… 은 이어지는 캠페인이 아닌데 목록의 다음 것을 「다음 시나리오」로 내밀었다.
     묶음(사이클 코드)마다 몇 칸 뒤가 다음인지 — 0 은 잇지 않음, 꿈을 먹는 자는 두 캠페인(A · B)이 번갈아 실려 2칸. 표에 없으면 1칸. */
  const NEXT_STEP = { side_stories: 0, parallel: 0, return: 0, promotional: 0, scenario_packs_ch2: 0, small_campaign_expansions: 0, tde: 2 };

  /* 12-09 23:00 망령 「다음 시나리오 매끄럽게 넘어갈 수 있는지」: 목록에서 같은 묶음(캠페인)의 다음 시나리오. 없으면 null.
     난이도별 참조 카드가 따로 실려 이름이 같은 것(바위에 새겨져 있나니)은 같은 시나리오라 건너뛴다. */
  function nextOf(id) {
    const all = choices();
    const mine = all.find((choice) => choice.id === id);
    if (!mine) {
      return null;
    }
    const step = mine.cycle in NEXT_STEP ? NEXT_STEP[mine.cycle] : 1;
    const later = all.slice(all.indexOf(mine) + 1).filter((choice) => choice.group === mine.group && choice.name !== mine.name);
    const distinct = later.filter((choice, index) => later.findIndex((other) => other.name === choice.name) === index);
    return (step && distinct[step - 1]) || null;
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
      buttons: MKH.auto.sceneButtons(reference.code),
    };
  }

  /* 12-15 18:23 망령 (시나리오 제작기 「다~~~ 해봐」): 오리지널 시나리오 문서의 도입 글 · 준비 · 결말을 탁자가 공식 자료와 같은 꼴로 읽는다.
     customGuide = 캠페인 안내 창의 줄 — 오리지널이 아니면 null. */
  function customGuide(scenId) {
    const doc = customDocs().find((item) => item.id === scenId);
    if (!doc) {
      return null;
    }
    const setup = String(doc.setup || '')
      .split('\n')
      .filter((line) => line.trim())
      .map((line) => ({ kind: 'text', text: line.trim() }));
    return (doc.intro ? [{ kind: 'story', text: doc.intro }] : []).concat(setup.length ? [{ kind: 'title', text: '게임 준비' }] : [], setup);
  }

  /* 끝내기 창의 결말 목록: 글(story)과 줄(js/guideeffects.js 와 같은 꼴 — 기록지 · 모두의 보너스 경험치 · 외상). 오리지널이 아니면 null. */
  function customResolutions(scenId) {
    const doc = customDocs().find((item) => item.id === scenId);
    if (!doc) {
      return null;
    }
    return (doc.resolutions || []).map((item) => ({
      id: item.id,
      name: item.name || item.id,
      story: item.story || '',
      lines: String(item.log || '')
        .split('\n')
        .filter((line) => line.trim())
        .map((line) => ({ kind: 'log', text: line.trim() }))
        .concat(item.xp ? [{ kind: 'xp', by: Number(item.xp) }] : [])
        .concat(item.physical || item.mental ? [{ kind: 'trauma', physical: Number(item.physical) || 0, mental: Number(item.mental) || 0 }] : []),
    }));
  }

  /* 「돌아온 …」 상자의 카드는 번호가 50 ~ 54 로 시작한다. */
  const RETURN_BOXES = ['50', '51', '52', '53', '54'];
  /* 12-09 망령 「돌아온 시리즈로 하고 싶으면 돌아온으로 할 수 있게」: 「돌아온」 상자의 배치 · 구문은 본편 참조 번호 앞에 return: 을 붙인 열쇠에 따로 있다
     (tools/build_sced.py · build_auto.py). 처음에는 본편 열쇠에 섞여 들어가 본편 배치를 덮어썼었다. */
  const RETURN_KEY = 'return:';

  function isReturn(code) {
    return RETURN_BOXES.includes(String(code).slice(0, 2));
  }

  /* 12-22 (돌아온 대의를 위하여 — SCED 배치 자료가 본편 · 돌아온 판 모두 없어 고를 수 없었다): 구문 줄은 있는데 배치 자료가 없는 「돌아온」 판은
     본편 구성에 그 상자의 카드를 따로 둔 카드로 얹어 짠다. */
  function returnScene(referenceCode) {
    return MKH.data.sceneOf(RETURN_KEY + referenceCode) || madeReturnScene(MKH.data.card(referenceCode));
  }

  function madeReturnScene(reference) {
    const twin =
      reference &&
      MKH.auto.setupSteps(RETURN_KEY + reference.code).length > 0 &&
      MKH.data.state.encounter.find(
        (card) => card.type_code === 'scenario' && isReturn(card.code) && card.name_en === 'Return to ' + reference.name_en,
      );
    if (!twin) {
      return null;
    }
    const base = sceneFromCards(ownCards(reference), []);
    return Object.assign(base, { aside: base.aside.concat(ownCards(twin).map((card) => card.code)) });
  }

  function ownCards(reference) {
    return MKH.data.state.encounter.filter((card) => card.encounter_code === reference.encounter_code && !card.hidden);
  }

  /* 12-22 진홍색 열쇠 시나리오 아홉에 없는 「돌아온」 판이 뜨던 것(SCED 자료의 이름만 「return」): 「돌아온」 참조 카드가 든 것만. */
  function hasReturn(referenceCode) {
    return Boolean(returnScene(referenceCode) && returnReference(referenceCode));
  }

  function sceneCodes(scene) {
    return Object.keys(scene.enc).concat(
      scene.aside,
      scene.agenda,
      scene.act,
      scene.start.map(([code]) => code),
    );
  }

  /* 그 시나리오의 「돌아온」 참조 카드. 없으면 null. */
  function returnReference(referenceCode) {
    const code = returnScene(referenceCode).aside.find((item) => isReturn(item) && (MKH.data.card(item) || {}).type_code === 'scenario');
    return code ? MKH.data.card(code) : null;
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

  /* 펴기 전에 묻는 것: 본편의 질문 + (「돌아온」 판이면) 「돌아온」 열쇠의 질문. */
  function questions(referenceCode, edition) {
    const extra = edition === 'return' && hasReturn(referenceCode) ? MKH.auto.questions(RETURN_KEY + referenceCode) : [];
    return MKH.auto.questions(referenceCode).concat(extra);
  }

  /* 물음의 답을 진행에서 읽는 줄(기록 판단 …) — 「돌아온」 판이면 그 판의 것까지. */
  function records(referenceCode, edition, kind) {
    const extra = edition === 'return' && hasReturn(referenceCode) ? MKH.auto.records(RETURN_KEY + referenceCode, kind) : [];
    return MKH.auto.records(referenceCode, kind).concat(extra);
  }

  /* 12-22 10:50 망령 「차례대로 전부」(시간을 넘나드는 계략 — 계략 · 모의 카드 셋 가운데 무작위 하나): 답이 「무작위」면 펴는 순간 나머지 답에서 하나를 뽑는다. */
  const RANDOM_ANSWER = '무작위';

  function rolled(referenceCode, edition, answers) {
    const made = Object.assign({}, answers);
    questions(referenceCode, edition).forEach((ask) => {
      const rest = ask.answers.filter((answer) => answer !== RANDOM_ANSWER);
      made[ask.key] = made[ask.key] || ask.answers[0];
      if (made[ask.key] === RANDOM_ANSWER) {
        made[ask.key] = rest[Math.floor(Math.random() * rest.length)];
      }
    });
    return made;
  }

  function isPileStep(step) {
    return step.op.startsWith('pile');
  }

  /* 「돌아온」 상자가 바꿔 쓰는 조우 세트(세팅: 조우 세트 바꿔 쓰기)를 본편 줄에 적용. */
  function withReturnSets(step, swaps) {
    return step.sets && swaps.size ? Object.assign({}, step, { sets: step.sets.map((set) => swaps.get(set) || set) }) : step;
  }

  /* 「돌아온」 판의 세팅: 본편 줄(「돌아온」 판본을 보탠 것)을 먼저 하고, 「돌아온」 열쇠의 줄을 이어서 한다.
     「돌아온」 상자의 더미 줄은 본편이 더미를 쓰는 시나리오에서만 — 본편 더미에 없는 카드가 얹히고, 얹힌 더미는 다시 섞는다. */
  function returnSteps(reference, scene, answers) {
    const own = MKH.auto.setupSteps(RETURN_KEY + reference.code, answers);
    const swaps = new Map(own.filter((step) => step.op === 'swapSets').flatMap((step) => step.swaps));
    const base = MKH.auto.setupSteps(reference.code, answers).map((step) => withReturnSets(step, swaps));
    const fixedBottom = base.filter((step) => step.op === 'pileBottom').map((step) => step.name);
    const usesPiles = base.some(isPileStep);
    const returned = own.filter((step) => step.op !== 'swapSets' && (usesPiles || !isPileStep(step)));
    const mixed = returned.flatMap((step) =>
      step.op === 'pile' && !fixedBottom.includes(step.name) ? [step, { op: 'pileShuffle', name: step.name }] : [step],
    );
    return hoistPiles(base, mixed).map((step) => withReturnTwins(step, scene));
  }

  /* 12-21 (돌아온 에식스 카운티 특급열차 — 「돌아온」 객차가 한 번도 안 놓였다): 「돌아온」 상자가 더미에 얹는 줄은 본편이 그 더미를 쌓는 줄 바로 뒤로 올린다.
     뒤에 이어 붙이면 본편 줄이 더미에서 장소를 다 뽑아 놓은 뒤에야 얹혔다. 본편이 그 더미에서 판에 놓기만 할 때만(더미끼리 옮기는 시나리오는 차례가 얽혀 그대로) —
     본편에 없는 더미 · 그 밖의 줄은 전처럼 끝에. */
  function hoistPiles(base, returned) {
    const builds = (step, name) => (step.op === 'pile' || step.op === 'pileBottom') && step.name === name;
    const placed = (name) => base.some((own) => own.op === 'pilePlace' && own.name === name);
    const moved = (name) => base.some((own) => own.op !== 'pilePlace' && isPileStep(own) && !builds(own, name) && [own.name, own.to].includes(name));
    const early = returned.filter((step) => isPileStep(step) && base.some((own) => builds(own, step.name)) && placed(step.name) && !moved(step.name));
    const late = returned.filter((step) => !early.includes(step));
    const lastBuild = (name) => base.reduce((found, own, index) => (builds(own, name) ? index : found), -1);
    return base.flatMap((own, index) => [own].concat(early.filter((step) => lastBuild(step.name) === index))).concat(late);
  }

  function returnPick(reference, answers) {
    const scene = returnScene(reference.code);
    const twin = returnReference(reference.code);
    const name = twin ? twin.name : '돌아온 ' + reference.name;
    const buttons = MKH.auto.sceneButtons(reference.code, answers).concat(MKH.auto.sceneButtons(RETURN_KEY + reference.code, answers));
    return { id: reference.code, name, reference, scene, steps: returnSteps(reference, scene, answers), buttons, returned: true };
  }

  function officialPick(reference, answers) {
    const own = ownCards(reference);
    const shared = setCards((MKH.store.get('scenarios', reference.code) || {}).sets || []);
    const scene = hasScene(reference) ? MKH.data.sceneOf(reference.code) : sceneFromCards(own, shared);
    const steps = MKH.auto.setupSteps(reference.code, answers);
    return { id: reference.code, name: reference.name, reference, scene, steps, buttons: MKH.auto.sceneButtons(reference.code, answers) };
  }

  /* 고른 시나리오: { id, name, reference(참조 카드), scene, steps(세팅 구문), buttons(진행 단추) }. edition = 'return' 이면 「돌아온」 판, answers = 펴기 전 질문에 고른 답. */
  function pick(id, edition, chosen) {
    const answers = rolled(id, edition, chosen);
    const doc = customDocs().find((item) => item.id === id);
    if (doc) {
      return customPick(doc);
    }
    return edition === 'return' && hasReturn(id) ? returnPick(MKH.data.card(id), answers) : officialPick(MKH.data.card(id), answers);
  }

  return { choices, pick, hasReturn, questions, records, rolled, nextOf, customGuide, customResolutions };
})();
