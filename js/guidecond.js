/* 캠페인 안내의 조건 — js/guiderun.js 가 갈림 · 고르기 거르기에 쓴다.
   judge(walk, cond) = 맞는 갈래들 [{ option, input }]. holds(walk, cond) = 맞는 갈래가 하나라도 있나(묶은 조건 · 선택지를 거르는 조건).
   사람이 고칠 수 있어야 하는 조건(기록지에 X 가 있나 · 몇 개인가)은 judge 가 walk.ask 에 알약 재료로 남긴다. */
MKH.guidecond = (function () {
  const { keyOf, nameOfCard, wholeId, countKey } = MKH.guidestate;
  const list = (value) => (Array.isArray(value) ? value : []);

  /* ── 누구 ── */
  const WHO = {
    all: () => true,
    any: () => true,
    each: () => true,
    choice: () => true,
    alive: (seat) => !seat.killed && !seat.insane,
    lead_investigator: (seat, ctx) => seat.id === ctx.lead,
    defeated: (seat) => seat.status === 'defeated',
    not_defeated: (seat) => seat.status !== 'defeated',
    resigned: (seat) => seat.status === 'resigned',
    not_resigned: (seat) => seat.status !== 'resigned',
  };

  function seatsOf(walk, who, input, node) {
    const { seats } = walk.ctx;
    const fixed = who === '$fixed_investigator' || (node && node.fixed_investigator);
    if (fixed) {
      return seats.filter((seat) => seat.code === node.fixed_investigator);
    }
    if (who === '$input_value') {
      return seats.filter((seat) => list(input && input.seats).includes(seat.id));
    }
    return seats.filter((seat) => (WHO[who] || WHO.all)(seat, walk.ctx));
  }

  /* ── 갈래 고르기 ── 답이 참 · 거짓이면 boolCondition, 수면 numCondition, 글이면 condition. */
  function fits(option, answer) {
    if (typeof answer === 'boolean') {
      return option.boolCondition === answer;
    }
    return typeof answer === 'number' ? option.numCondition === answer : list(answer).includes(option.condition);
  }

  function pick(cond, answer, input) {
    const found = list(cond.options).find((option) => fits(option, answer));
    const option = found || cond.default_option;
    return option ? [{ option, input: Object.assign(typeof answer === 'number' ? { n: answer } : {}, input) }] : [];
  }

  /* 조사자마다 따로 보는 조건('each'): 갈래마다 맞는 조사자들. */
  function pickEach(walk, cond, test) {
    const seats = seatsOf(walk, cond.investigator);
    return list(cond.options)
      .map((option) => ({ option, input: { seats: seats.filter((seat) => test(seat) === (option.boolCondition !== false)).map((seat) => seat.id) } }))
      .filter((row) => row.input.seats.length);
  }

  function pickSeats(walk, cond, test) {
    if (cond.investigator === 'each') {
      return pickEach(walk, cond, test);
    }
    const seats = seatsOf(walk, cond.investigator, null, cond);
    const having = seats.filter(test);
    const answer = cond.investigator === 'all' ? seats.length > 0 && having.length === seats.length : having.length > 0;
    return pick(cond, answer, { seats: having.map((seat) => seat.id) });
  }

  /* ── 알약 재료 ── */
  function factLabel(walk, sec, id) {
    const { state, data } = walk;
    const own = state.textsOf(sec, id)[0] || nameOfCard(id) || (data.labels || {})[keyOf(sec, id)] || '';
    const section = state.isHidden(sec) ? '' : (data.titles || {})[sec] || nameOfCard(sec) || '';
    return id ? { text: own, section } : { text: section, section: '' };
  }

  function noteFact(walk, sec, id, on) {
    const { state } = walk;
    const known = !state.isHidden(sec) || state.unknown(sec, id);
    const label = known && factLabel(walk, sec, id);
    if (label && label.text) {
      walk.facts.push(Object.assign({ kind: 'fact', key: 'fact:' + keyOf(sec, id), on }, label));
    }
  }

  function noteCount(walk, sec, id, n) {
    const label = !walk.state.isHidden(sec) && factLabel(walk, sec, wholeId(id));
    if (label && label.text) {
      walk.facts.push(Object.assign({ kind: 'num', key: countKey(sec, id), n }, label));
    }
  }

  /* ── 수 ── */
  const COUNTS = {
    constant: (walk, node) => node.value,
    campaign_log_count: (walk, node) => {
      const n = walk.state.count(node.section, node.id);
      noteCount(walk, node.section, node.id, n);
      return node.max === undefined ? n : Math.min(node.max, n);
    },
    chaos_bag: (walk, node) => walk.state.bag[node.token] || 0,
    most_xp_earned: (walk) => walk.ctx.mostXp || 0,
    campaign_log_task: (walk, node) => walk.state.taskCount(node.id),
    partner_status: (walk, node) => partnersOf(walk, node).length,
    scenario_data: (walk) => walk.ctx.seats.length,
  };
  const countOf = (walk, node) => (COUNTS[node.type] ? COUNTS[node.type](walk, node) : 0);

  /* ── 탐사대원(광기의 산맥) ── */
  const PARTNER_IS = {
    alive: (one) => !one.out,
    eliminated: (one) => Boolean(one.out),
    safe: (one) => Boolean(one.safe),
    mia: (one) => Boolean(one.mia),
    resolute: (one) => Boolean(one.resolute),
    the_entity: (one) => Boolean(one.entity),
    victim: (one) => Boolean(one.victim),
    cannot_take: (one) => Boolean(one.stays),
    has_damage: (one) => (one.damage || 0) > 0,
    has_horror: (one) => (one.horror || 0) > 0,
    investigator_defeated: (one, walk) => walk.ctx.seats.some((seat) => seat.status === 'defeated' && seat.cards.includes(one.code)),
  };

  /* 12-23 14:38 망령 「손으로 남은거 … 다 해봐」: 갈래가 「아님」 하나뿐이면 그 상태가 아닌 대원들이다 — 「무사하지도, 잃지도 않은 사람은 실종」이 늘 비어 있었다. */
  function partnersOf(walk, node) {
    const codes = node.fixed_partner ? [node.fixed_partner] : walk.state.partnerCodes(node.section);
    const others = !node.fixed_partner && list(node.options).length > 0 && node.options.every((option) => option.boolCondition === false);
    return codes
      .map((code) => Object.assign({ code }, walk.state.partner(node.section, code)))
      .filter((one) => {
        const seen = list(node.status).map((status) => (PARTNER_IS[status] ? PARTNER_IS[status](one, walk) : false));
        return (node.operation === 'any' ? seen.some(Boolean) : seen.every(Boolean)) !== others;
      })
      .map((one) => one.code);
  }

  /* ── 캠페인 자료 ── */
  const traitOf = (seat) =>
    String(seat.traits || '')
      .split('.')
      .map((trait) => trait.trim().toLowerCase())
      .filter(Boolean);
  const CAMPAIGN = {
    version: () => true,
    difficulty: (walk) => [walk.ctx.difficulty],
    cycle: (walk) => [walk.ctx.folder],
    chaos_bag: (walk, cond) => walk.state.bag[cond.token] || 0,
    scenario_completed: (walk, cond) => walk.ctx.completed(cond.scenario),
    scenario_replayed: (walk, cond) => walk.ctx.completed(cond.scenario) && cond.scenario === walk.ctx.scene,
    standalone: (walk) => !walk.ctx.campaign,
    linked_campaign: (walk) => Boolean(walk.ctx.linked),
    investigator_status: (walk) => walk.ctx.seats.some((seat) => !seat.killed && !seat.insane),
  };

  function pickInvestigator(walk, cond) {
    const having = (want) =>
      walk.ctx.seats.filter((seat) => (cond.investigator_data === 'code' ? seat.code === want : traitOf(seat).includes(String(want).toLowerCase())));
    const each = list(cond.options)
      .map((option) => ({ option, input: { seats: having(option.condition).map((seat) => seat.id) } }))
      .filter((row) => row.input.seats.length);
    return each.length || !cond.default_option ? each : [{ option: cond.default_option, input: {} }];
  }

  function judgeMath(walk, cond) {
    const [first, second] = [countOf(walk, cond.opA), countOf(walk, cond.opB)];
    if (cond.operation === 'sum') {
      return pick(cond, first + second);
    }
    return cond.operation === 'equals' ? pick(cond, first === second) : pick(cond, Math.sign(first - second), {});
  }

  function scenarioData(walk, cond) {
    if (cond.scenario_data === 'player_count') {
      return pick(cond, walk.ctx.seats.length, { n: undefined });
    }
    if (cond.scenario_data === 'resolution') {
      return pick(cond, [walk.ctx.resolution]);
    }
    if (cond.scenario_data === 'fixed_investigator_status') {
      const seat = walk.ctx.seats.find((one) => one.code === cond.fixed_investigator);
      return pick(cond, Boolean(seat && (WHO[cond.status] || WHO.all)(seat, walk.ctx)));
    }
    const seats = seatsOf(walk, cond.investigator);
    return pick(cond, seats.length > 0, { seats: seats.map((seat) => seat.id) });
  }

  function judgeSupplies(walk, cond) {
    const having = (seat) => {
      const key = 'fact:supplies/' + seat.id + '/' + cond.id;
      const own = walk.state.supplies(cond.section, seat.id).some((name) => name.startsWith(cond.name));
      const on = walk.state.answers[key] === undefined ? own : Boolean(walk.state.answers[key]);
      walk.facts.push({ kind: 'fact', key, on, text: cond.name, seat: seat.id, supply: true, section: '' });
      return on;
    };
    const seats = seatsOf(walk, cond.investigator);
    const owners = seats.filter(having).map((seat) => seat.id);
    if (cond.investigator !== 'all') {
      return pick(cond, owners.length > 0, { seats: owners });
    }
    const rest = seats.map((seat) => seat.id).filter((id) => !owners.includes(id));
    return list(cond.options)
      .map((option) => ({ option, input: { seats: option.boolCondition ? owners : rest } }))
      .filter((row) => row.input.seats.length);
  }

  /* 카드를 가졌나 — 저절로 보니, 「이미 가짐」일 때만 고칠 수 있는 알약을 남긴다(시트에서 뺀 카드일 수도 있다). */
  function judgeHasCard(walk, cond) {
    const key = 'fact:card/' + cond.card;
    const forced = walk.state.answers[key];
    const test = (seat) => (forced === false ? false : walk.hasCard(seat, cond.card));
    const having = walk.ctx.seats.some((seat) => walk.hasCard(seat, cond.card));
    if (cond.investigator === 'any' && having && !walk.given[cond.card] && nameOfCard(cond.card)) {
      walk.facts.push({ kind: 'fact', key, on: forced !== false, text: '‘' + nameOfCard(cond.card) + '’ 카드가 이미 덱에 있다', section: '' });
    }
    return pickSeats(walk, cond, test);
  }

  const TRAUMA_IS = {
    physical: (seat) => seat.physical > 0,
    mental: (seat) => seat.mental > 0,
    killed: (seat) => seat.killed,
    insane: (seat) => seat.insane,
    alive: (seat) => !seat.killed && !seat.insane,
  };

  const JUDGES = {
    campaign_log: (walk, cond) => {
      const on = walk.state.flag(cond.section, cond.id);
      noteFact(walk, cond.section, cond.id, on);
      return pick(cond, on);
    },
    campaign_log_section_exists: (walk, cond) => {
      const on = walk.state.sectionExists(cond.section);
      noteFact(walk, cond.section, '', on);
      return pick(cond, on);
    },
    campaign_log_count: (walk, cond) => pick(cond, countOf(walk, cond)),
    campaign_log_cards: (walk, cond) => {
      const codes = walk.state.cards(cond.section, cond.id);
      const seats = walk.ctx.seats.filter((seat) => codes.includes(seat.code)).map((seat) => seat.id);
      return pick(cond, codes.length > 0, { cards: codes, seats, n: codes.length });
    },
    campaign_log_cards_switch: (walk, cond) =>
      pick(cond, walk.state.cards(cond.section, cond.id), { cards: walk.state.cards(cond.section, cond.id) }),
    campaign_log_task: (walk, cond) => {
      const seat = walk.state.taskSeat(cond.id);
      return pick(cond, Boolean(seat), { seats: seat ? [seat] : [] });
    },
    multi: (walk, cond) => {
      const met = list(cond.conditions).filter((one) => holds(walk, one)).length;
      return pick(cond, met >= cond.count);
    },
    math: judgeMath,
    has_card: judgeHasCard,
    trauma: (walk, cond) => pickSeats(walk, cond, (seat) => Boolean(TRAUMA_IS[cond.trauma](seat))),
    investigator: (walk, cond) =>
      list(cond.options)
        .map((option) => ({
          option,
          input: { seats: walk.ctx.seats.filter((seat) => traitOf(seat).includes(String(option.condition).toLowerCase())).map((seat) => seat.id) },
        }))
        .filter((row) => row.input.seats.length),
    scenario_data: scenarioData,
    campaign_data: (walk, cond) =>
      cond.campaign_data === 'investigator' ? pickInvestigator(walk, cond) : pick(cond, CAMPAIGN[cond.campaign_data](walk, cond)),
    partner_status: (walk, cond) => {
      const partners = partnersOf(walk, cond);
      const others = !cond.fixed_partner && list(cond.options).every((option) => option.boolCondition === false);
      return pick(cond, partners.length > 0 !== others, { cards: partners });
    },
    check_supplies: judgeSupplies,
    location: (walk, cond) => pick(cond, walk.state.place(cond.status) === cond.location || walk.state.visited(cond.status, cond.location)),
    scarlet_key: (walk, cond) => pick(cond, walk.state.keyHolder(cond.scarlet_key) === cond.status),
    scarlet_key_count: (walk, cond) => pick(cond, walk.state.keysHeld(cond.status)),
  };

  function judge(walk, cond) {
    return JUDGES[cond.type] ? JUDGES[cond.type](walk, cond) : [];
  }

  const holds = (walk, cond) => judge(walk, cond).length > 0;

  /* 선택지를 거르는 조건 가운데 조사자마다 보는 것은 그 조사자들만. */
  const seatsMeeting = (walk, cond) => judge(walk, cond).flatMap((row) => list(row.input.seats));

  return { judge, holds, seatsOf, seatsMeeting, countOf, partnersOf, traitOf, known: (cond) => Boolean(JUDGES[cond.type]) };
})();
