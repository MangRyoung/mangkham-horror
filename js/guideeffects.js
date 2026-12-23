/* 캠페인 안내의 효과 — 경험치 · 트라우마 · 카드 · 기록지 · 혼돈 주머니 … 를 줄(walk.lines)로 바꾸고, 이어지는 조건이 보도록 state 에 적는다.
   받을 사람을 골라야 하는 효과는 화면에 고르기를 남긴다(walk.push) — 고르기 전에는 줄이 없다. 규칙은 안내서의 글 그대로만.
   줄: { kind: xp | trauma | card | drop | swap | log | strike | count | bag | person | key | supply | task | result | next | map, … } */
MKH.guideeffects = (function () {
  const { keyOf, wholeId, fillName, nameOfCard, HIDDEN, OUT } = MKH.guidestate;
  const { seatsOf } = MKH.guidecond;
  const list = (value) => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]);
  const MULTI = ['any', 'choice'];
  const NONE = 'none';

  /* 받을 사람이 이 자리에 없는 줄(그 조사자만 받는 덤 …)은 적지 않는다. */
  function add(walk, line) {
    if (!line.seats || line.seats.length) {
      walk.lines.push(line);
    }
    return line;
  }

  const ids = (seats) => seats.map((seat) => seat.id);

  /* 누구에게 — 정해져 있으면 그 조사자들, 골라야 하면 화면에 고르기를 남기고 고른 사람. */
  function targets(walk, effect, input, title) {
    if (!MULTI.includes(effect.investigator)) {
      return ids(seatsOf(walk, effect.investigator || 'all', input, effect));
    }
    const key = walk.keyFor('who');
    const picked = walk.answers[key] || '';
    walk.push({ kind: 'give', key, title, seats: ids(seatsOf(walk, 'all')), picked });
    walk.wait(!picked);
    return picked && picked !== NONE ? [picked] : [];
  }

  /* ── 따로 세는 경험치 ── 「돌아온」 운명의 실타래: 재보급에만 쓰는 경험치(먼저 쓰고, 모자라면 진짜 경험치에서) · 경험치로 산 물자 점수.
     12-23 14:38 망령 「손으로 남은거 못해본 것 다 해봐」: 전에는 세지 않아 치료가 공짜였고 산 점수가 사라졌다. */
  const PURSES = ['resupply_points', 'supply_points'];
  const purse = (walk, kind, seatId) => walk.purses[kind + '/' + seatId] || 0;

  function intoPurse(walk, effect, input, by) {
    const kind = effect.special_xp;
    const seats = targets(walk, effect, input, '경험치 ' + by);
    seats.forEach((id) => {
      const next = purse(walk, kind, id) + by;
      walk.purses[kind + '/' + id] = Math.max(0, next);
      if (next < 0) {
        add(walk, { kind: 'xp', seats: [id], by: next });
      }
    });
    if (by > 0 && kind === 'resupply_points') {
      add(walk, { kind: 'purse', seats, by });
    }
  }

  /* ── 경험치 · 트라우마 ── 승점 더미의 승점은 끝내기 창이 따로 세니, 여기는 덤만. */
  function earnXp(walk, effect, input) {
    const given = input.victory || input.n === undefined ? 0 : input.n * (effect.input_scale || 1);
    const by = given + (effect.bonus || 0);
    if (by && PURSES.includes(effect.special_xp)) {
      intoPurse(walk, effect, input, by);
    } else if (by && (!effect.special_xp || effect.special_xp === 'unspect_xp')) {
      add(walk, { kind: 'xp', seats: targets(walk, effect, input, '경험치 ' + by), by });
    }
  }

  const KIND_WORD = { physical: '육체적', mental: '정신적' };

  function hurt(walk, seatIds, change) {
    walk.ctx.seats
      .filter((seat) => seatIds.includes(seat.id))
      .forEach((seat) => {
        seat.physical = Math.max(0, seat.physical + (change.physical || 0));
        seat.mental = Math.max(0, seat.mental + (change.mental || 0));
        seat.killed = seat.killed || change.fate === 'killed';
        seat.insane = seat.insane || change.fate === 'insane';
      });
    if (seatIds.length) {
      add(walk, Object.assign({ kind: 'trauma', seats: seatIds }, change));
    }
  }

  function eitherTrauma(walk, effect, seatIds) {
    const by = effect.mental_or_physical;
    const key = walk.keyFor('per');
    const picked = walk.answers[key] || {};
    const options = Object.keys(KIND_WORD).map((id) => ({ id, text: KIND_WORD[id] + ' 트라우마 ' + (by > 0 ? '+' : '−') + Math.abs(by) }));
    walk.push({ kind: 'perseat', key, seats: seatIds, options, picked });
    walk.wait(seatIds.some((id) => !picked[id]));
    seatIds.filter((id) => picked[id]).forEach((id) => hurt(walk, [id], { [picked[id]]: by }));
  }

  function trauma(walk, effect, input) {
    const seatIds = targets(walk, effect, input, '트라우마');
    if (effect.mental_or_physical) {
      eitherTrauma(walk, effect, seatIds);
      return;
    }
    if (effect.heal_input) {
      hurt(walk, seatIds, { [effect.heal_input]: -(input.n || 0) });
      return;
    }
    if (effect.set_physical !== undefined) {
      walk.ctx.seats
        .filter((seat) => seatIds.includes(seat.id))
        .forEach((seat) => hurt(walk, [seat.id], { physical: effect.set_physical - seat.physical }));
      return;
    }
    const fate = effect.killed ? 'killed' : effect.insane ? 'insane' : '';
    hurt(
      walk,
      seatIds,
      Object.assign({}, effect.physical && { physical: effect.physical }, effect.mental && { mental: effect.mental }, fate && { fate }),
    );
  }

  /* ── 카드 ── 한 조사자가 받는 카드는 카드마다 한 번만 묻는다(이븐 가지의 분말처럼 여러 차례가 같은 카드를 주기도 한다). */
  function giveCard(walk, code, seatIds) {
    if (seatIds.length) {
      walk.given[code] = seatIds;
      add(walk, { kind: 'card', code, seats: seatIds });
    }
  }

  function offerCard(walk, code) {
    const key = 'give:' + code;
    if (walk.offered[key]) {
      return;
    }
    walk.offered[key] = true;
    const picked = walk.answers[key] || '';
    walk.push({ kind: 'give', key, code, seats: ids(seatsOf(walk, 'alive')), picked });
    walk.wait(!picked);
    giveCard(walk, code, picked && picked !== NONE ? [picked] : []);
  }

  function addCard(walk, effect, input) {
    if (MULTI.includes(effect.investigator)) {
      offerCard(walk, effect.card);
    } else {
      giveCard(walk, effect.card, ids(seatsOf(walk, effect.investigator || 'all', input, effect)));
    }
  }

  /* 덱에서 한 장만(약품 하나에 중독 한 장). */
  function dropOne(walk, seatId, code) {
    const key = seatId + '|' + code;
    walk.gone[key] = (walk.gone[key] || 0) + 1;
    add(walk, { kind: 'drop', code, seats: [seatId], one: true });
  }

  function removeCard(walk, effect, input) {
    const codes = effect.card === '$input_value' ? list(input.cards) : [effect.card];
    codes.forEach((code) => {
      const seats = effect.investigator ? seatsOf(walk, effect.investigator, input, effect) : walk.ctx.seats;
      const holders = seats.filter((seat) => walk.hasCard(seat, code));
      if (holders.length) {
        holders.forEach((seat) => (walk.gone[seat.id + '|' + code] = Infinity));
        add(walk, { kind: 'drop', code, seats: ids(effect.investigator === 'choice' ? holders.slice(0, 1) : holders), exile: Boolean(effect.exile) });
      }
    });
  }

  function replaceCard(walk, effect, input) {
    const holders = seatsOf(walk, effect.investigator, input, effect).filter((seat) => walk.hasCard(seat, effect.has_card || effect.old_card));
    if (holders.length) {
      holders.forEach((seat) => (walk.gone[seat.id + '|' + effect.old_card] = Infinity));
      add(walk, { kind: 'drop', code: effect.old_card, seats: ids(holders) });
      giveCard(walk, effect.new_card, ids(holders));
    }
  }

  /* 특성이 정해진 기본 약점을 무작위로 — 뽑은 카드 번호를 답에 적는다. */
  function addWeakness(walk, effect, input) {
    const key = walk.keyFor('weak');
    const picked = walk.answers[key] || {};
    const seats = targets(walk, effect, input, '약점');
    walk.push({ kind: 'weak', key, seats, traits: list(effect.weakness_traits), picked });
    walk.wait(seats.some((id) => !picked[id]));
    seats.filter((id) => picked[id]).forEach((id) => add(walk, { kind: 'card', code: picked[id], seats: [id], weakness: true }));
  }

  /* ── 기록지 ── */
  const plain = (text) => String(text || '').replace(/<[^>]+>/g, '');

  function logText(walk, effect, sec, id) {
    return plain(effect.text || effect.masculine_text || walk.state.textsOf(sec, id)[0] || nameOfCard(id));
  }

  /* 기록지가 제 띠로 보여 주는 것(헴록 베일의 지금 날 — js/vale.js)은 줄로 적지 않는다. */
  const SHOWN_ELSEWHERE = ['current_day'];

  function writeLog(walk, sec, id, text, effect) {
    if (text && !SHOWN_ELSEWHERE.includes(sec) && !walk.state.isHidden(sec) && !(effect && effect.hidden && !effect.text)) {
      add(walk, { kind: 'log', sec, key: keyOf(sec, id), text });
    }
  }

  function strike(walk, sec, id, remove) {
    const { state } = walk;
    const texts = id ? state.textsOf(sec, id).concat(nameOfCard(id) || []) : [];
    state.set(keyOf(sec, id), id ? false : OUT);
    if (!state.isHidden(sec) && (texts.length || !id)) {
      add(walk, { kind: 'strike', sec, id: id || '', texts, remove: Boolean(remove) });
    }
  }

  /* 조사자마다의 칸에 적는 줄(익사한 도시 「과업 진척 - …」): 누구의 것인지 붙여 적는다. */
  function seatLog(walk, effect, input) {
    const text = logText(walk, effect, effect.section, effect.id);
    seatsOf(walk, '$input_value', input, effect).forEach((seat) => {
      walk.state.set(keyOf('@' + seat.id, effect.id), true);
      add(walk, { kind: 'log', sec: '', key: keyOf('@' + seat.id, effect.id), text: `${text} (${seat.name})` });
    });
  }

  function campaignLog(walk, effect, input) {
    const { section, id } = effect;
    if (section === '$input_value') {
      seatLog(walk, effect, input);
      return;
    }
    if (effect.cross_out || effect.remove) {
      strike(walk, section, id, effect.remove);
      return;
    }
    walk.state.set(keyOf(section, id), true);
    writeLog(walk, section, id, logText(walk, effect, section, id), effect);
  }

  function codesOf(walk, effect, input) {
    const seats = walk.ctx.seats;
    const known = {
      $lead_investigator: () => seats.filter((seat) => seat.id === walk.ctx.lead).map((seat) => seat.code),
      $defeated_investigators: () => seats.filter((seat) => seat.status === 'defeated').map((seat) => seat.code),
      $not_resigned: () => seats.filter((seat) => seat.status !== 'resigned').map((seat) => seat.code),
      $all_investigators: () => seats.map((seat) => seat.code),
      $fixed_codes: () => list(effect.codes),
      $input_value: () => (input.cards ? list(input.cards) : seats.filter((seat) => list(input.seats).includes(seat.id)).map((seat) => seat.code)),
    };
    const given = effect.cards || effect.id;
    return Array.isArray(given) ? given : known[given] ? known[given]() : [given];
  }

  /* 카드마다 적는 줄 — 칸(section)이나 번호(id)가 고른 카드이기도 하다. */
  function campaignLogCards(walk, effect, input) {
    const codes = effect.section === '$input_value' && !effect.cards ? list(input.cards) : codesOf(walk, effect, input);
    codes.filter(Boolean).forEach((code) => {
      const sec = effect.section === '$input_value' ? code : effect.section;
      const id = effect.id === '$input_value' ? code : effect.id;
      if (effect.cross_out || effect.remove) {
        strike(walk, sec, id, effect.remove);
        return;
      }
      const key = keyOf(sec, id);
      const before = walk.state.cards(sec, id);
      walk.state.set(key, Array.from(new Set(before.concat(code))));
      const text = fillName(logText(walk, effect, sec, id) || '#name#', walk.ctx.nameOf(code)).replace('#X#', (input.counts || {})[code] || 1);
      if (!walk.state.isHidden(sec)) {
        add(walk, { kind: 'log', sec, key: key + '/' + code, text });
      }
    });
  }

  function nextCount(effect, before, input) {
    const given = input.n || 0;
    const made = {
      add: () => before + (effect.value === undefined ? given : effect.value),
      set: () => (effect.value === undefined ? given : effect.value),
      add_input: () => before + given * (effect.value || 1),
      set_input: () => given,
      subtract_input: () => before - given,
    }[effect.operation || 'add']();
    const low = effect.min === undefined ? made : Math.max(effect.min, made);
    return effect.max === undefined ? low : Math.min(effect.max, low);
  }

  function campaignLogCount(walk, effect, input) {
    const { section } = effect;
    const id = wholeId(effect.id);
    const n = nextCount(effect, walk.state.count(section, id), input);
    walk.state.set(keyOf(section, id), n);
    if (!id) {
      add(walk, { kind: 'count', sec: section, n });
      return;
    }
    const text = logText(walk, effect, section, id);
    if (text.includes('#X#')) {
      writeLog(walk, section, id, text.replace('#X#', n), effect);
    }
  }

  function investigatorCount(walk, effect, input) {
    seatsOf(walk, effect.investigator, input, effect).forEach((seat) => {
      const n = nextCount(effect, walk.state.seatCount(effect.section, seat.id), input);
      walk.state.set(effect.section + '/@' + seat.id, n);
      add(walk, { kind: 'task', sec: effect.section, seat: seat.id, n });
    });
  }

  function assignTask(walk, effect, input) {
    seatsOf(walk, effect.investigator, input, effect).forEach((seat) => walk.state.set('task/' + effect.id, seat.id));
  }

  /* 적힌 것을 보여 주기만 하는 효과. */
  function showCount(walk, effect, input) {
    walk.push({ kind: 'text', text: String(effect.text || '#X#').replace('#X#', input.n) });
  }

  function showCards(walk, effect, input) {
    list(input.cards).forEach((code) => walk.push({ kind: 'bullet', text: fillName(String(effect.text || '#name#'), walk.ctx.nameOf(code)) }));
  }

  /* ── 혼돈 주머니 ── */
  function chaosTokens(walk, tokens, by) {
    const { bag } = walk.state;
    list(tokens).forEach((token) => {
      const has = bag[token] || 0;
      if (by > 0 || has > 0) {
        bag[token] = has + by;
        add(walk, { kind: 'bag', token, by });
      }
    });
  }

  /* ── 탐사대원 ── */
  const PARTNER_SET = {
    eliminated: { out: true },
    safe: { safe: true, mia: false },
    mia: { mia: true, safe: false },
    resolute: { resolute: true },
    the_entity: { entity: true },
    victim: { victim: true },
    cannot_take: { stays: true },
  };

  const undone = (marks) => Object.fromEntries(Object.keys(marks).map((mark) => [mark, false]));

  function partnerStatus(walk, effect, input) {
    const codes = effect.fixed_partner ? [effect.fixed_partner] : list(input.cards);
    codes.forEach((code) => {
      const one = Object.assign({}, walk.state.partner(effect.section, code));
      const healed = { heal_damage: 'damage', heal_horror: 'horror' }[effect.status];
      const marks = PARTNER_SET[effect.status];
      Object.assign(one, healed ? { [healed]: Math.max(0, (one[healed] || 0) - 1) } : effect.operation === 'remove' ? undone(marks) : marks);
      walk.state.set('partner/' + code, one);
      add(walk, { kind: 'person', sec: effect.section, code, status: effect.status, off: effect.operation === 'remove', value: one });
    });
  }

  /* ── 열쇠 · 지도 · 다음 시나리오 ── */
  function scarletKey(walk, effect, input) {
    const holder = { type: effect.bearer_type, enemy: effect.enemy_code || '' };
    if (effect.bearer_type === 'investigator') {
      const key = 'give:key/' + effect.scarlet_key;
      const own = list(input.seats)[0];
      const picked = own || walk.answers[key] || '';
      if (!own) {
        walk.push({ kind: 'give', key, title: walk.keyName(effect.scarlet_key), seats: ids(seatsOf(walk, 'alive')), picked });
        walk.wait(!picked);
      }
      holder.seat = picked === NONE ? '' : picked;
    }
    walk.state.set('key/' + effect.scarlet_key, holder);
    add(walk, { kind: 'key', id: effect.scarlet_key, name: walk.keyName(effect.scarlet_key), holder });
  }

  const PLACES = {
    unlock_location: (state, value) => state.set('map/open', Array.from(new Set(list(state.mark('map/open')).concat(value)))),
    lock_location: (state, value) =>
      state.set(
        'map/open',
        list(state.mark('map/open')).filter((place) => place !== value),
      ),
    unlock_dossier: (state, value) => state.set('map/dossier', Array.from(new Set(list(state.mark('map/dossier')).concat(value)))),
    embark: (state, value, effect) => state.set('map/here', effect.location),
  };

  /* 세계지도의 이동(진홍색 열쇠 $travel_time): 걸린 시간을 적고 그 도시에 닿는다. ctx.trip 이 없으면(도시의 막간을 그냥 연 것) 할 일이 없다. */
  function travel(walk) {
    const { trip } = walk.ctx;
    if (!trip) {
      return;
    }
    const n = walk.state.count('time') + trip.by;
    walk.state.set(keyOf('time'), n);
    add(walk, { kind: 'count', sec: 'time', n });
    walk.state.set('map/here', trip.to);
    walk.state.set('map/visited', list(walk.state.mark('map/visited')).concat(trip.to));
    add(walk, { kind: 'map', what: 'embark', value: trip.to });
  }

  function campaignData(walk, effect) {
    if (PLACES[effect.setting]) {
      PLACES[effect.setting](walk.state, effect.value, effect);
      add(walk, { kind: 'map', what: effect.setting, value: effect.value || effect.location });
    } else if (effect.setting === 'result') {
      walk.state.set('result', effect.value);
      add(walk, { kind: 'result', value: effect.value });
    } else if (effect.setting === 'next_scenario' || effect.setting === 'skip_scenario') {
      walk.state.set(effect.setting + '/' + effect.scenario, true);
      add(walk, { kind: effect.setting === 'next_scenario' ? 'next' : 'skip', scenario: effect.scenario });
    }
  }

  /* ── 탐험 물자(잊힌 시대) ── */
  function changeSupplies(walk, seatId, sec, next, line) {
    walk.state.set('supplies/' + seatId, next);
    add(walk, Object.assign({ kind: 'supply', sec, seat: seatId }, line));
  }

  function gainSupplies(walk, effect, input) {
    seatsOf(walk, effect.investigator, input, effect).forEach((seat) =>
      list(effect.supplies).forEach((supply) =>
        changeSupplies(walk, seat.id, effect.section, walk.state.supplies(effect.section, seat.id).concat(supply.name), { gain: supply.name }),
      ),
    );
  }

  function loseSupplies(walk, effect, input) {
    const name = (walk.data.supplies || {})[effect.supply] || effect.supply;
    seatsOf(walk, effect.investigator, input, effect).forEach((seat) => {
      const own = walk.state.supplies(effect.section, seat.id);
      own.filter((one) => one.startsWith(name)).forEach((one) => add(walk, { kind: 'supply', sec: effect.section, seat: seat.id, lose: one }));
      walk.state.set(
        'supplies/' + seat.id,
        own.filter((one) => !one.startsWith(name)),
      );
    });
  }

  const quiet = () => {};
  const DOES = {
    earn_xp: earnXp,
    trauma,
    add_card: addCard,
    remove_card: removeCard,
    replace_card: replaceCard,
    add_weakness: addWeakness,
    campaign_log: campaignLog,
    campaign_log_cards: campaignLogCards,
    campaign_log_count: campaignLogCount,
    campaign_log_investigator_count: investigatorCount,
    campaign_log_assign_task: assignTask,
    check_campaign_log_count: showCount,
    check_campaign_log_cards: showCards,
    add_chaos_token: (walk, effect) => chaosTokens(walk, effect.tokens, 1),
    remove_chaos_token: (walk, effect) => chaosTokens(walk, effect.tokens, -1),
    partner_status: partnerStatus,
    scarlet_key: scarletKey,
    campaign_data: campaignData,
    gain_supplies: gainSupplies,
    lose_supplies: loseSupplies,
    story_step: (walk, effect, input) => walk.steps(effect.steps, input),
    scenario_data: quiet,
    backup_state: quiet,
  };

  function run(walk, effects, input) {
    list(effects).forEach((effect) => {
      if (!walk.stopped && DOES[effect.type]) {
        DOES[effect.type](walk, effect, input || {});
      }
    });
  }

  return { run, add, travel, changeSupplies, dropOne, purse, NONE, HIDDEN, known: (effect) => Boolean(DOES[effect.type]) };
})();
