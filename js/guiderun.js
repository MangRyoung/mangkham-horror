/* 캠페인 안내의 막간 · 결말을 차례대로 걷는다 — data/story/<폴더>.json(tools/build_story.py) + 지금 진행 + 사람이 고른 답 → 보일 것(nodes)과 할 일(lines).
   12-23 01:59 망령 「'막간 II: 생존자들'에서 희생자가 되지 않은 인물이랑 이븐 가지의 분말을 덱에 추가할 기회를 줘야 하는 데 … 그냥 글만 읽게 하고 끝나요」 ·
   「시나리오 막간들도 이런 케이스들 다 검토해」: 답을 누를 때마다 처음부터 다시 걷는다. 뒤가 갈리는 고르기는 답할 때까지 거기서 멈춘다(stopped).
   조건은 js/guidecond.js, 효과는 js/guideeffects.js, 기록 읽기 · 쓰기는 js/guidestate.js. */
MKH.guiderun = (function () {
  const { judge, holds, seatsOf, seatsMeeting, partnersOf, traitOf } = MKH.guidecond;
  const effects = MKH.guideeffects;
  const list = (value) => (Array.isArray(value) ? value : []);
  const MOST_STEPS = 900;

  /* ── 걷는 사람 ── */
  function begin(data, scene, ctx, answers) {
    const base = data.scenes[scene];
    const back = ctx.back && base.back ? base.back : null;
    const pools = [back && back.steps, base.steps, back && data.backCore, data.core].filter(Boolean);
    const seen = {};
    const walk = {
      data,
      ctx: Object.assign({}, ctx, { scene, seats: ctx.seats.map((seat) => Object.assign({}, seat)) }),
      answers,
      state: null,
      nodes: [],
      lines: [],
      facts: [],
      told: {},
      offered: {},
      given: {},
      gone: {},
      open: 0,
      stopped: false,
      left: MOST_STEPS,
      stepKey: '',
      resolutions: (back && back.resolutions) || base.resolutions || [],
      setup: (back && back.setup) || base.setup || [],
      prep: (back && back.prep) || base.prep || [],
      asides: (back && back.asides) || base.asides || [],
      step: (id) => (pools.find((pool) => pool[id]) || {})[id],
      push: (node) => walk.nodes.push(node),
      wait: (missing) => {
        walk.open += missing ? 1 : 0;
      },
      /* 같은 차례를 다시 걸어도 열쇠가 겹치지 않게. */
      keyFor: (kind) => {
        const name = kind + ':' + walk.stepKey;
        seen[name] = (seen[name] || 0) + 1;
        return seen[name] > 1 ? name + '@' + seen[name] : name;
      },
      hasCard: (seat, code) => list(walk.given[code]).includes(seat.id) || (seat.cards.includes(code) && !walk.gone[seat.id + '|' + code]),
      keyName: (id) => (data.keyNames || {})[id] || id,
      steps: (ids, input) => list(ids).forEach((id) => step(walk, id, input)),
    };
    walk.state = MKH.guidestate.make(data, walk.ctx, answers);
    return walk;
  }

  /* ── 보일 글 ── */
  function tellFacts(walk) {
    const fresh = walk.facts.filter((fact) => !walk.told[fact.key]);
    fresh.forEach((fact) => (walk.told[fact.key] = true));
    walk.facts = [];
    if (fresh.length) {
      walk.push({ kind: 'facts', facts: fresh });
    }
  }

  function tellText(walk, one) {
    if (one.title) {
      walk.push({ kind: 'title', text: one.title });
    }
    /* 「한 갈래만 하고 있습니까?」는 이미 답을 아는 물음이라 글을 보이지 않는다(js/guidelink.js). */
    if (one.text && !(one.type === 'branch' && walk.state.knowsSides(one.condition))) {
      walk.push({ kind: one.type === 'story' ? 'story' : 'text', text: one.text });
    }
    if (one.encounter_sets) {
      walk.push({ kind: 'sets', names: one.encounter_sets });
    }
    list(one.bullets).forEach((bullet) => walk.push({ kind: 'bullet', text: bullet.text }));
  }

  /* 차례가 한 일을 그 자리에 작은 딱지로 — 카드 받기는 고르기가 이미 보여 준다. */
  function act(walk, given, input) {
    noted(walk, () => effects.run(walk, given, input));
  }

  function noted(walk, work) {
    const from = walk.lines.length;
    work();
    const done = walk.lines.slice(from).filter((line) => !line.told);
    done.forEach((line) => (line.told = true));
    if (done.length) {
      walk.push({ kind: 'did', lines: done });
    }
  }

  /* 이 차례 · 선택지가 「다음 시나리오에서 …」이면 진행에 표시한다(js/guidecarry.js). */
  const onward = (walk, key, input) => noted(walk, () => MKH.guidecarry.note(walk, key, input));

  /* ── 갈림 ── */
  function follow(walk, option, input) {
    act(walk, option.effects, input);
    if (option.id) {
      onward(walk, walk.stepKey + ':' + option.id, input);
    }
    walk.steps(option.steps, input);
  }

  function branch(walk, one, input) {
    const rows = judge(walk, one.condition);
    tellFacts(walk);
    rows.forEach((row) => follow(walk, row.option, Object.assign({}, input, row.input)));
  }

  /* ── 고르기 ── */
  function choicesOf(walk, choices) {
    const shown = list(choices).filter((choice) => !choice.condition || holds(walk, choice.condition));
    walk.facts = [];
    return shown;
  }

  const optionOf = (choice) => ({
    id: choice.id,
    text: choice.text || choice.masculine_text || choice.prompt || choice.id,
    desc: choice.description || '',
  });

  /* 탁자를 펴기 전에 이미 고른 답(ctx.said — 글로, 긴 것은 「…」로 줄어 있다)과 같은 선택지. */
  function alreadySaid(walk, choice) {
    const text = optionOf(choice).text.replace(/<[^>]+>/g, '');
    return list(walk.ctx.said).some((said) => (said.endsWith('…') ? text.startsWith(said.slice(0, -1)) : text === said));
  }

  /* 12-23 아침 막간을 훑다가 찾음: 안내 자료는 「… 있습니까?」를 선택지 하나로만 적는다(앱에서는 켜고 끄는 칸) — 약 100자리에서 「아니요」를 고를 수 없어
     거기서 막혔다. 선택지가 하나뿐인 물음은 그 글을 물음으로 올리고 예 · 아니요로 묻는다. */
  const NAY = { id: 'no', text: '아니요' };

  function chooseOne(walk, one, ask, input) {
    const key = walk.keyFor('ask');
    const lone = list(ask.choices).length === 1;
    const shown = choicesOf(walk, ask.choices);
    const choices = lone && shown.length ? shown.concat(NAY) : shown;
    const picked = choices.find((choice) => choice.id === walk.answers[key]) || shown.find((choice) => alreadySaid(walk, choice));
    const words =
      lone && shown.length ? { title: optionOf(shown[0]).text, options: [{ id: shown[0].id, text: '예', desc: optionOf(shown[0]).desc }, NAY] } : {};
    walk.push(Object.assign({ kind: 'ask', key, options: choices.map(optionOf), picked: picked ? picked.id : '' }, words));
    if (picked) {
      follow(walk, picked, input);
      return;
    }
    walk.wait(choices.length);
    walk.stopped = walk.stopped || choices.length > 0;
  }

  /* 조사자마다 고르기 — 모두 하나씩(all · defeated …) 또는 하고 싶은 사람만(any · choice). */
  function seatsFor(walk, ask, choice) {
    const allowed = [ask.condition, choice && choice.condition].filter(Boolean).map((cond) => ({ cond, seats: seatsMeeting(walk, cond) }));
    walk.facts = [];
    return seatsOf(walk, ask.investigator)
      .map((seat) => seat.id)
      .filter((id) => allowed.every((row) => row.seats.includes(id) || (row.cond.type === 'campaign_log' && holds(walk, row.cond))));
  }

  function investigatorChoice(walk, one, ask, input) {
    if (ask.special_mode === 'sequential') {
      inTurn(walk, ask, input);
      return;
    }
    const key = walk.keyFor('per');
    const picked = walk.answers[key] || {};
    const seats = seatsFor(walk, ask);
    const allowed = {};
    ask.choices.forEach((choice) => (allowed[choice.id] = seatsFor(walk, ask, choice)));
    const free = ['any', 'choice'].includes(ask.investigator) || ask.optional || ask.choices.length === 1;
    const shown = seats.filter((id) => ask.choices.some((choice) => allowed[choice.id].includes(id)));
    if (!shown.length) {
      return;
    }
    walk.push({
      kind: 'perseat',
      key,
      seats: shown,
      options: ask.choices.map(optionOf),
      allowed,
      picked,
      free,
      unique: Boolean(ask.unique),
      least: ask.investigator === 'choice' ? 1 : 0,
    });
    const chosen = (choice) => shown.filter((id) => picked[id] === choice.id && allowed[choice.id].includes(id));
    walk.wait(free ? ask.investigator === 'choice' && !shown.some((id) => picked[id]) : shown.some((id) => !picked[id]));
    ask.choices
      .filter((choice) => chosen(choice).length)
      .forEach((choice) => follow(walk, choice, Object.assign({}, input, { seats: chosen(choice) })));
  }

  /* 한 사람씩 차례로 — 앞사람이 고른 것은 뒷사람에게 안 뜬다. */
  function inTurn(walk, ask, input) {
    const key = walk.keyFor('per');
    const picked = walk.answers[key] || {};
    seatsFor(walk, ask).forEach((id) => {
      if (walk.stopped) {
        return;
      }
      const choices = choicesOf(walk, ask.choices);
      const mine = choices.find((choice) => choice.id === picked[id]);
      if (!choices.length) {
        return;
      }
      walk.push({ kind: 'perseat', key, seats: [id], options: choices.map(optionOf), picked, tall: true });
      if (mine) {
        follow(walk, mine, Object.assign({}, input, { seats: [id] }));
      } else {
        walk.wait(true);
        walk.stopped = true;
      }
    });
  }

  /* 고를 수의 아래 · 위(수 그대로, 또는 { 늘 같은 수 · 기록지의 수 } 꼴 — 진실의 망령 · 기록물의 도시 …). 없으면 rest. */
  function boundOf(walk, bound, rest) {
    return bound && typeof bound === 'object' ? MKH.guidecond.countOf(walk, bound) : bound === undefined ? rest : bound;
  }

  function counter(walk, one, ask, input) {
    if (ask.victory) {
      act(walk, ask.effects, Object.assign({}, input, { n: walk.ctx.victory || 0, victory: true }));
      return;
    }
    const key = walk.keyFor('count');
    const given = walk.answers[key];
    const least = boundOf(walk, ask.min, 0);
    const n = given === undefined ? least : given;
    walk.push({ kind: 'count', key, title: ask.text, n, min: ask.delta ? -99 : least, max: boundOf(walk, ask.max) });
    act(walk, ask.effects, Object.assign({}, input, { n }));
  }

  function investigatorCounter(walk, one, ask, input) {
    const key = walk.keyFor('seatn');
    const given = walk.answers[key] || {};
    const topOf = (seat) =>
      Math.min(...[ask.max, { mental_trauma: seat.mental, physical_trauma: seat.physical }[ask.investigator_max]].filter((n) => n !== undefined));
    const rows = walk.ctx.seats.map((seat) => ({ id: seat.id, n: given[seat.id] === undefined ? ask.min || 0 : given[seat.id], max: topOf(seat) }));
    const total = rows.reduce((sum, row) => sum + row.n, 0);
    walk.push({ kind: 'seatcount', key, title: ask.text, rows, min: ask.min || 0, total, need: ask.required_total });
    walk.wait(ask.required_total !== undefined && total !== ask.required_total);
    rows.filter((row) => row.n).forEach((row) => act(walk, ask.effects, Object.assign({}, input, { n: row.n, seats: [row.id] })));
  }

  function checklist(walk, one, ask, input) {
    const key = walk.keyFor('checks');
    const choices = choicesOf(walk, ask.choices);
    const picked = list(walk.answers[key]);
    const chosen = choices.filter((choice) => picked.includes(choice.id));
    walk.push({
      kind: 'checks',
      key,
      title: ask.text,
      options: choices.map(optionOf),
      picked,
      max: ask.max,
      min: ask.min || 0,
      random: Boolean(ask.random),
    });
    walk.wait(chosen.length < Math.min(ask.min || 0, choices.length));
    chosen.forEach((choice) => follow(walk, choice, input));
  }

  /* ── 카드 고르기 ── 덱의 동료 · 이 시나리오의 적 · 정해진 카드 가운데. */
  const TYPE_OF = (card) => card.type_code;

  function fitsQuery(card, query) {
    const traits = traitOf({ traits: card.traits_en || card.traits });
    return (
      Boolean(card) &&
      !list(query.exclude_code).includes(card.code) &&
      list(query.traits).every((trait) => traits.includes(trait)) &&
      (!query.types || query.types.includes(TYPE_OF(card))) &&
      (!query.unique || card.is_unique) &&
      (!query.vengeance || (card.vengeance || 0) > 0) &&
      (!query.non_story_only || !card.encounter_code)
    );
  }

  function cardsFor(walk, queries) {
    const pools = { deck: walk.ctx.seats.flatMap((seat) => seat.cards), scenario: list(walk.ctx.sceneCards) };
    const found = list(queries).flatMap((query) =>
      query.code ? query.code : list(pools[query.source]).filter((code) => MKH.data.card(code) && fitsQuery(MKH.data.card(code), query)),
    );
    return Array.from(new Set(found)).filter((code) => MKH.guidestate.nameOfCard(code));
  }

  function cardChoice(walk, one, ask, input) {
    const key = walk.keyFor('cards');
    const answers = walk.answers[key] || {};
    const skip = ask.campaign_log_condition;
    const codes = cardsFor(walk, ask.query).filter((code) => !skip || !walk.state.cards(skip.section, code).length);
    const picked = {};
    codes.filter((code) => answers[code]).forEach((code) => (picked[code] = answers[code]));
    walk.push({ kind: 'cards', key, codes, options: ask.choices.map(optionOf), picked, counts: Boolean(ask.include_counts), max: ask.max });
    walk.wait(Object.keys(picked).length < (ask.min || 0));
    ask.choices.forEach((choice) => {
      const mine = codes.filter((code) => picked[code] && picked[code].id === choice.id);
      const counts = {};
      mine.forEach((code) => (counts[code] = picked[code].n || 1));
      if (mine.length) {
        follow(walk, choice, Object.assign({}, input, { cards: mine, counts }));
      }
    });
  }

  /* ── 탐사대원 ── */
  function partnerTrauma(walk, one, ask) {
    const key = 'people:' + ask.section;
    const given = walk.answers[key] || {};
    const rows = walk.state
      .partnerCodes(ask.section)
      .map((code) => Object.assign({ code }, walk.state.partner(ask.section, code), given[code]))
      .filter((row) => !row.out);
    walk.push({ kind: 'people', key, rows });
    rows.forEach((row) => {
      const value = Object.assign({}, walk.state.partner(ask.section, row.code), { damage: row.damage || 0, horror: row.horror || 0 });
      walk.state.set('partner/' + row.code, value);
      if (given[row.code]) {
        effects.add(walk, { kind: 'person', sec: ask.section, code: row.code, value, told: true });
      }
    });
  }

  function partnerChoice(walk, one, ask, input) {
    const key = walk.keyFor('pal');
    const codes = partnersOf(walk, ask.condition);
    const need = Math.min(codes.length, MKH.guidecond.countOf(walk, ask.quantity));
    const picked = list(walk.answers[key]).filter((code) => codes.includes(code));
    walk.facts = [];
    walk.push({ kind: 'pals', key, title: ask.prompt, codes, picked, max: need, random: Boolean(ask.random) });
    walk.wait(picked.length < need);
    if (picked.length === need) {
      act(walk, ask.effects, Object.assign({}, input, { cards: picked }));
    } else {
      walk.stopped = true;
    }
  }

  /* ── 탐험 물자 ── */
  const ownSupplies = (walk, sec, name) =>
    walk.ctx.seats.flatMap((seat) =>
      walk.state
        .supplies(sec, seat.id)
        .filter((one) => one.startsWith(name))
        .map((one) => ({ seat: seat.id, one })),
    );

  function spendSupplies(walk, ask, n) {
    ownSupplies(walk, ask.section, ask.name)
      .slice(0, n)
      .forEach(({ seat, one }) => {
        const left = walk.state.supplies(ask.section, seat).slice();
        left.splice(left.indexOf(one), 1);
        effects.changeSupplies(walk, seat, ask.section, left, { lose: one });
      });
  }

  /* 모두가 하나씩 쓴다: 모자란 만큼 못 받을 조사자를 고른다. */
  function shareSupplies(walk, ask, input) {
    const key = walk.keyFor('checks');
    const seats = walk.ctx.seats.map((seat) => ({ id: seat.id, text: seat.name }));
    const short = Math.max(0, seats.length - ownSupplies(walk, ask.section, ask.name).length);
    const picked = list(walk.answers[key]).slice(0, short);
    spendSupplies(walk, ask, seats.length - short);
    if (short) {
      walk.push({
        kind: 'checks',
        key,
        title: ask.name + ' ' + short + '개가 모자라요. 못 받는 조사자를 골라 주세요.',
        options: seats,
        picked,
        max: short,
        min: short,
      });
      walk.wait(picked.length < short);
    }
    const lacking = ask.choices.find((choice) => choice.boolCondition === false);
    if (picked.length && lacking) {
      follow(walk, lacking, Object.assign({}, input, { seats: picked }));
    }
  }

  function useSupplies(walk, one, ask, input) {
    if (ask.investigator === 'all') {
      shareSupplies(walk, ask, input);
      return;
    }
    const own = ownSupplies(walk, ask.section, ask.name).length;
    const key = walk.keyFor('count');
    const max = Math.min(own, ask.max === undefined ? own : ask.max);
    const n = Math.min(max, walk.answers[key] || 0);
    walk.push({ kind: 'count', key, title: ask.name + ' 쓰기 (가진 것 ' + own + ')', n, min: 0, max });
    spendSupplies(walk, ask, n);
    const used = ask.choices.find((choice) => choice.boolCondition);
    Array.from({ length: used ? n : 0 }).forEach(() => follow(walk, used, input));
  }

  function supplyLookout(walk, one, ask, input) {
    const key = walk.keyFor('give');
    const picked = walk.answers[key] || '';
    walk.push({ kind: 'give', key, title: ask.prompt, seats: walk.ctx.seats.map((seat) => seat.id), picked, must: true });
    walk.wait(!picked);
    walk.stopped = walk.stopped || !picked;
    if (picked) {
      const has = walk.state.supplies(ask.section, picked).some((name) => ask.name.includes(name));
      follow(walk, has ? ask.positiveChoice : ask.negativeChoice, Object.assign({}, input, { seats: [picked] }));
    }
  }

  function supplyShop(walk, one, ask) {
    const key = walk.keyFor('shop');
    const given = walk.answers[key] || {};
    const points = ask.points[Math.min(walk.ctx.seats.length, ask.points.length) - 1];
    const spent = (own) => ask.supplies.reduce((sum, supply) => sum + supply.cost * ((own || {})[supply.id] || 0), 0);
    const rows = walk.ctx.seats.map((seat) => ({ id: seat.id, own: given[seat.id] || {}, left: points - spent(given[seat.id]) }));
    walk.push({ kind: 'shop', key, rows, points, goods: ask.supplies });
    rows.forEach((row) =>
      ask.supplies.forEach((supply) =>
        Array.from({ length: row.own[supply.id] || 0 }).forEach(() =>
          effects.changeSupplies(walk, row.id, ask.section, walk.state.supplies(ask.section, row.id).concat(supply.name), {
            gain: supply.name,
            told: true,
          }),
        ),
      ),
    );
  }

  /* ── 이어진 캠페인(꿈을 먹는 자 — js/guidelink.js) ── */
  function receiveLink(walk, one, ask, input) {
    MKH.guidelink.receive(walk, ask, input, {
      ask: () => chooseOne(walk, one, ask, input),
      follow: (choice, given) => follow(walk, choice, given),
    });
  }

  const sendLink = (walk, one, ask) => MKH.guidelink.send(walk, ask);

  function playScenario(walk, one, ask, input) {
    ask.branches.forEach((row) => {
      if (!walk.stopped && (!row.condition || holds(walk, row.condition))) {
        follow(walk, row, input);
      }
    });
    walk.facts = [];
  }

  /* 타로로 서막 조사자의 운명을 정한다(황혼회 저택에서의 실종) — 조사자마다 하나씩. */
  function prologueRandomizer(walk, one, ask, input) {
    const options = ask.options.map((option) => Object.assign({ id: option.condition, text: option.prompt }, option));
    choicesOf(walk, ask.choices).forEach((person) => {
      const key = walk.keyFor('ask') + '/' + person.id;
      const picked = options.find((option) => option.id === walk.answers[key]);
      walk.push({ kind: 'ask', key, title: person.text, options: options.map(optionOf), picked: picked ? picked.id : '', random: true, small: true });
      walk.wait(!picked);
      if (picked) {
        follow(walk, picked, Object.assign({}, input, { cards: [person.id] }));
      }
    });
  }

  const quiet = () => {};
  const INPUTS = {
    choose_one: chooseOne,
    investigator_choice: investigatorChoice,
    counter,
    investigator_counter: investigatorCounter,
    checklist,
    card_choice: cardChoice,
    partner_trauma: partnerTrauma,
    partner_choice: partnerChoice,
    use_supplies: useSupplies,
    investigator_choice_supplies: supplyLookout,
    supplies: supplyShop,
    receive_campaign_link: receiveLink,
    send_campaign_link: sendLink,
    play_scenario: playScenario,
    prologue_randomizer: prologueRandomizer,
    upgrade_decks: quiet,
    save_decks: quiet,
    scenario_investigators: quiet,
    investigator_choice_partner: quiet,
    random_location: quiet,
  };

  /* ── 차례 하나 ── 글 → 효과 → 물음 · 갈림 → 이어지는 차례. */
  function step(walk, id, input) {
    const one = walk.step(id);
    if (!one || walk.stopped || walk.left <= 0) {
      return;
    }
    walk.left -= 1;
    walk.stepKey = id;
    tellText(walk, one);
    act(walk, one.effects, input);
    onward(walk, id, input);
    if (one.type === 'travel_cost') {
      noted(walk, () => effects.travel(walk));
    }
    if (one.type === 'branch') {
      branch(walk, one, input || {});
    }
    if (one.input && INPUTS[one.input.type]) {
      INPUTS[one.input.type](walk, one, one.input, input || {});
    }
    if (one.type === 'resolution') {
      resolve(walk, one.resolution);
    }
    walk.steps(one.steps, input);
  }

  function resolve(walk, id) {
    const row = walk.resolutions.find((one) => one.id === id);
    if (row) {
      walk.ctx.resolution = id;
      tellText(walk, { title: row.title, text: row.text, type: 'story' });
      walk.steps(row.steps, {});
    }
  }

  /* start = 결말 id(R1 …) · PREP = 시나리오의 준비 차례 · ASIDE + id = 시나리오 도중의 막간 · 없으면 막간의 차례. 쓰러진 조사자가 있으면 결말에 앞서 하는 차례(PRELUDE)가 먼저다. */
  const PRELUDE = 'investigator_defeat';
  const PREP = 'prep';
  const ASIDE = 'aside:';

  function play(data, scene, start, ctx, answers) {
    const walk = begin(data, scene, ctx, answers || {});
    if (start === PREP) {
      /* 저녁 장면(헴록 베일)은 막간 꼴이라 준비 차례가 따로 없다. */
      walk.steps(walk.prep.length ? walk.prep : walk.setup, {});
    } else if (start && start.startsWith(ASIDE)) {
      walk.steps((walk.asides.find((one) => ASIDE + one.id === start) || {}).steps, {});
    } else if (start) {
      MKH.guidelink.askSides(walk);
      const starts = walk.ctx.seats.some((seat) => seat.status === 'defeated') ? [PRELUDE, start] : [start];
      (walk.stopped ? [] : starts).forEach((id) => resolve(walk, id));
    } else {
      MKH.guidelink.askSides(walk);
      walk.steps(walk.setup, {});
    }
    return { nodes: walk.nodes, lines: walk.lines, open: walk.open, stopped: walk.stopped, marks: walk.state.over, stuck: walk.left <= 0 };
  }

  /* 갈림 하나만 물어본다(펴기 전 물음 — room/judged.js): 차례 id 의 조건, 「칸/이름」이면 거기 적혀 있나.
     맞는 갈래의 값(예 · 아니요 · 수 · 글, 나머지 갈래면 「그밖」)을 돌려준다. 모르는 안쪽 표시(전에 끝낸 진행)면 ''. */
  const YES = '예';
  const NO = '아니요';
  const OTHER = '그밖';

  function hiddenUnknown(walk, cond) {
    const inner = list(cond.conditions).concat(cond.opA || [], cond.opB || []);
    return inner.some((one) => hiddenUnknown(walk, one)) || Boolean(cond.section && walk.state.unknown(cond.section, cond.id));
  }

  function valueOf(cond, option) {
    if (option && option !== cond.default_option) {
      const { boolCondition, numCondition, condition } = option;
      return boolCondition === undefined ? (numCondition === undefined ? condition : numCondition) : boolCondition ? YES : NO;
    }
    return !option && list(cond.options).some((one) => one.boolCondition) ? NO : OTHER;
  }

  function probe(data, scene, what, ctx) {
    const walk = begin(data, scene, ctx, {});
    if (what.includes('/')) {
      return walk.state.flag(...what.split('/')) ? YES : NO;
    }
    const cond = (walk.step(what) || {}).condition;
    return !cond || hiddenUnknown(walk, cond) ? '' : valueOf(cond, (judge(walk, cond)[0] || {}).option);
  }

  /* 진행 기록을 읽기만 — 탁자가 뒷면의 물음에 답할 때(room/judged.js peek). */
  const peek = (data, scene, ctx) => begin(data, scene, ctx, {}).state;

  return { play, probe, peek, PRELUDE, PREP, ASIDE, inputs: Object.keys(INPUTS) };
})();
