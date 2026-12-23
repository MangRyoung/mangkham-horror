/* 판 위 막간 · 시나리오 끝내기의 「안내대로 걷기」: 캠페인 안내의 차례(data/story/<폴더>.json)를 지금 진행 · 탁자로 걸어 화면과 정산으로 바꾼다.
   12-23 01:59 망령 「막간 II: 생존자들에서 희생자가 되지 않은 인물이랑 이븐 가지의 분말을 덱에 추가할 기회를 줘야 하는 데 … 그냥 글만 읽게 하고 끝나요」 ·
   「시나리오 막간들도 이런 케이스들 다 검토해」: 걷는 것은 js/guiderun.js, 여기는 ① 지금 형편 모으기(contextOf) ② 줄 → 정산 · 기록지(outcome) ③ 그리기(nodesHtml).
   답은 { 열쇠: 고른 것 } 하나 — 단추마다 data-path(어디에) · data-to(무엇을)를 달고, 누르면 answer 가 그 자리에 적는다(동작 storyAnswer). */
MKH.tablestory = (function () {
  const { escape, markup } = MKH.text;
  const rules = () => MKH.tablestate;
  const view = () => MKH.tableview;
  const cardOf = (code) => MKH.data.card(code) || { name: code, code };
  const list = (value) => (Array.isArray(value) ? value : []);
  const NONE = 'none';
  const interludeKey = (id) => '막간:' + id;
  /* 두 갈래를 함께 걷는 막간(room/storypair.js)은 현실 세계 쪽 기록을 따로 — 이름이 같아 서로 덮는다. */
  const SIDE_MARK = { b: '~b' };
  /* 시나리오 도중의 막간 · 안내의 항목 — 여러 번 읽는 항목은 몇 번째인지까지. */
  const asideKey = ({ id, aside, nth }) => 'aside:' + id + ':' + aside + (nth > 1 ? '#' + nth : '');
  /* 진행 기록의 열쇠 — 세계지도의 여행은 한 막간(travelling)을 여러 번 걸으니 몇 번째인지까지. */
  const entryKey = (interlude) =>
    interludeKey(interlude.trip ? '여행 ' + interlude.trip.n : interlude.aside ? asideKey(interlude) : interlude.id) +
    (SIDE_MARK[interlude.side] || '');
  const interludeDone = (run, id) => ['', SIDE_MARK.b].some((mark) => Boolean((((run || {}).log || {})[interludeKey(id) + mark] || {}).done));
  /* 바로 뒤에 이어지는 막간만 — 세계지도의 도시(data.places)는 거기 닿아야 한다. */
  const linear = (interludes, data) => interludes.filter((item) => !(data.places || {})[item.id] && item.id !== 'travelling');

  /* ── 자료 ── 폴더마다 한 번만 받는다. ready = 이미 받은 것(없으면 undefined). */
  const asked = {};
  const got = {};

  function load(name) {
    asked[name] =
      asked[name] ||
      fetch(MKH.config.base + 'data/story/' + name + '.json?v=' + MKH.config.version)
        .then((response) => response.json())
        .then((made) => (got[name] = Object.assign(made, { folder: name })));
    asked[name].catch(() => delete asked[name]);
    return asked[name];
  }

  const ready = (name) => got[name];

  /* 참조 카드 → { folder, interludes }. 안내 자료가 없는 시나리오(오리지널 …)는 folder ''. */
  async function placeOf(reference, campaign = '') {
    const index = await load('index');
    const folder = campaign || index.refs[reference] || '';
    return { folder, interludes: index.interludes[folder] || [] };
  }

  /* 한 참조 카드로 여러 번 하는 시나리오(1부 · 2부, 되풀이하는 치명적인 신기루, 헴록 베일의 저녁과 새벽)의 장면들 — 하나뿐이면 빈 목록.
     진행 기록의 열쇠도 장면마다 따로다(recordKey) — 전에는 다시 하면 앞의 기록을 덮었다. */
  const partsOf = (data, reference) => list((data.parts || {})[reference]);
  const recordKey = (data, reference, scene) => (partsOf(data, reference).length ? reference + '~' + scene : reference);

  /* 펼 때 「질문 부」에 답한 부(「2부」 · 「2부 강탈」 → 둘째 장면). */
  const askedPart = (table, parts) => parts[parseInt((table.answers || {})['부'], 10) - 1];

  /* 이 탁자가 하는 장면: 사람이 고른 것(table.part) → 펼 때 답한 부 → 아직 안 끝낸 첫 장면. */
  function sceneOf(data, table, run) {
    const parts = partsOf(data, table.ref);
    if (!parts.length) {
      return Object.keys(data.scenes).find((id) => list(data.scenes[id].refs).includes(table.ref)) || '';
    }
    const log = (run && run.log) || {};
    const left = parts.filter((id) => !(log[recordKey(data, table.ref, id)] || {}).done);
    return parts.includes(table.part) ? table.part : askedPart(table, parts) || left[0] || parts[parts.length - 1];
  }

  /* 같은 참조 카드로 이어서 할 장면이 남았나(1부를 끝냈으면 2부). */
  function morePart(data, table, run) {
    const log = (run && run.log) || {};
    const parts = partsOf(data, table.ref);
    return parts.slice(parts.indexOf(table.part) + 1).find((id) => !(log[recordKey(data, table.ref, id)] || {}).done) || '';
  }

  /* 막간 item 이 이 탁자의 장면 바로 뒤의 것인가. */
  const isAfter = (item, table, data) => item.after.includes(table.ref) && (!partsOf(data, table.ref).length || item.prev === table.part);

  /* 장면 고르기 딱지(캠페인 안내 창 · 끝내기 창). 이름이 다 같으면 몇 번째인지로. */
  function partsHtml(data, table, scene) {
    const parts = partsOf(data, table.ref);
    const names = parts.map((id) => data.scenes[id].name);
    const same = new Set(names).size === 1;
    const chips = parts.map(
      (id, index) =>
        `<button class="pick${id === scene ? ' on' : ''}" data-do="partPick" data-id="${escape(id)}">${escape(same ? index + 1 + '번째' : names[index])}</button>`,
    );
    return chips.length ? `<div class="chips stparts"><small>지금 하는 것</small>${chips.join('')}</div>` : '';
  }

  /* ── 시나리오의 준비 걷기(캠페인 안내 창) ── 답은 탁자에(table.prep = { answers, written }) — 누가 골라도 모두에게 같다. */
  const prepKey = (scene) => '막간:prep:' + scene;
  /* 혼돈 주머니는 탁자가 펼 때 이미 넣었고(세팅 구문), 다음 시나리오 · 지도 표시는 적을 것이 아니다. */
  const PREP_WRITES = ['xp', 'trauma', 'card', 'drop', 'log', 'strike', 'count', 'task', 'person', 'key', 'supply'];

  function walkPrep(table, data, scene) {
    const run = MKH.store.get('campaigns', table.run);
    const ctx = contextOf(table, { run, data, skip: prepKey(scene) });
    ctx.said = Object.values(table.answers || {});
    const answers = Object.assign(table.ref ? MKH.tablestate.guideAnswers(table, '준비') : {}, (table.prep || {}).answers);
    const walk = MKH.guiderun.play(data, scene, MKH.guiderun.PREP, ctx, answers);
    return Object.assign(walk, { writes: walk.lines.filter((line) => PREP_WRITES.includes(line.kind)) });
  }

  /* ── 시나리오 도중의 막간 ── 12-23 02:00 망령 「시나리오 막간들도 이런 케이스들 다 검토해」: 주요목적 · 사건 뒷면이 「시나리오 막간 …을 읽습니다」 하는 것.
     판 위 막간 칸을 그대로 쓴다(table.interlude = { aside, run, answers }). 끝내면 table.asides[id] = { marks, answers } 가 남아 이어지는 일 · 결말이 읽는다. */
  function asidesOf(data, table, run) {
    const base = data.scenes[sceneOf(data, table, run)] || {};
    return (isReturn(table) && base.back && base.back.asides) || base.asides || [];
  }

  const asideMarks = (table) => Object.assign({}, ...Object.values(table.asides || {}).map((one) => one.marks));

  function walkAside(table, data) {
    const run = MKH.store.get('campaigns', table.run);
    const scene = sceneOf(data, table, run);
    const asked = table.interlude;
    const marks = Object.assign({}, walkPrep(table, data, scene).marks, asideMarks(table));
    const ctx = contextOf(table, { run, data, skip: entryKey({ id: scene, aside: asked.aside, nth: asked.nth }), playing: true, marks });
    ctx.said = Object.values(table.answers || {});
    ctx.reader = asked.by || '';
    return MKH.guiderun.play(data, scene, MKH.guiderun.ASIDE + asked.aside, ctx, asked.answers);
  }

  /* 참조 카드의 자료를 이미 받아 두었으면 그것 — { data } · 자료가 없는 시나리오 {} · 아직이면 null. */
  function readyFor(reference) {
    const index = ready('index');
    const folder = index && index.refs[reference];
    return index && !folder ? {} : folder && ready(folder) ? { data: ready(folder) } : null;
  }

  /* 끝내기 창에서 고를 결말들 [{ id, name }] — 「돌아온」 판이 고친 것이 있으면 그것. 쓰러진 조사자의 차례(guiderun PRELUDE)는 고르는 것이 아니다. */
  function resolutionsOf(data, scene, back) {
    const base = data.scenes[scene] || {};
    const rows = (back && base.back && base.back.resolutions) || base.resolutions || [];
    return rows.filter((row) => row.id !== MKH.guiderun.PRELUDE).map((row) => ({ id: row.id, name: row.name }));
  }

  const isReturn = (table) => Boolean(table.returned) || /^돌아온/.test(table.name || '');

  /* ── 지금 형편 ── */
  /* 조사자 하나: 시트 + 아직 시트에 안 넣은 정산 + 이번 시나리오의 정산 바탕(base — 쓰러진 트라우마 · 얻은 약점). */
  function seatNow(table, seat, base, skip) {
    const sheet = MKH.store.get('sheets', seat.id) || {};
    const waiting = MKH.campaign.pendingSettles(Object.assign({}, sheet, { id: seat.id })).filter((item) => !skip || !item.key.endsWith(':' + skip));
    const rows = waiting.map((item) => item.row).concat(base || []);
    const sum = (field) => rows.reduce((total, row) => total + (row[field] || 0), sheet[field] || 0);
    const counts = MKH.campaign.deckAfter(sheet.deck, rows);
    const code = sheet.investigator || seat.code;
    const fates = rows.map((row) => row.fate);
    return {
      id: seat.id,
      name: seat.name,
      code,
      traits: cardOf(code).traits_en || cardOf(code).traits || '',
      status: seat.defeated === 'resign' ? 'resigned' : seat.defeated ? 'defeated' : '',
      cards: Object.keys(counts),
      counts,
      physical: sum('physical'),
      mental: sum('mental'),
      killed: fates.includes('killed'),
      insane: fates.includes('insane'),
    };
  }

  const countsOf = (tokens) => tokens.reduce((made, token) => Object.assign(made, { [token]: (made[token] || 0) + 1 }), {});

  function bagNow(table, run, skip, playing) {
    const counts = countsOf(rules().bagOf(run, table.difficulty, table.ref, skip));
    Object.entries(playing ? table.campaignBag || {} : {}).forEach(([token, by]) => (counts[token] = Math.max(0, (counts[token] || 0) + by)));
    return counts;
  }

  /* 이 캠페인에 앉았던 조사자 카드들(정산에 적힌 시트 + 지금 탁자). */
  function playedCodes(rows, seats) {
    const ids = rows.flatMap(({ entry }) => Object.keys(entry.settle || {}));
    const before = ids.map((id) => (MKH.store.get('sheets', id) || {}).investigator).filter(Boolean);
    return Array.from(new Set(before.concat(seats.map((seat) => seat.code))));
  }

  function codeByName(name, played) {
    const mine = played.find((code) => cardOf(code).name === name);
    return mine || (MKH.data.storyCardByName ? MKH.data.storyCardByName(name) : '');
  }

  /* 이 탁자에 나온 조우 카드 모두 — 승점 더미의 것이 앞. */
  function tableCards(table) {
    const enc = table.enc || {};
    const piles = list(table.piles).flatMap((pile) => list(pile.codes || pile.cards));
    return Array.from(
      new Set(
        list(table.victory).concat(
          table.enemies.map((enemy) => enemy.code),
          list(enc.deck),
          list(enc.discard),
          list(table.aside),
          piles,
        ),
      ),
    ).filter((code) => typeof code === 'string');
  }

  function earnedMost(rows, seats, xpNow) {
    const earned = (id) => rows.reduce((sum, { entry }) => sum + (((entry.settle || {})[id] || {}).xp || 0), 0);
    return Math.max(0, ...seats.map((seat) => earned(seat.id))) + (xpNow || 0);
  }

  /* 이어진 다른 갈래가 전한 말(js/guidelink.js) — 캠페인을 가리지 않고 이 진행에 적힌 것 모두(지금 적는 기록은 빼고). */
  const linksOf = (run, skip) => MKH.guidelink.marksIn(MKH.campaign.timeline(run).filter((row) => row.code !== skip));

  /* asked = { run(진행 문서), data, skip(지금 적는 기록의 열쇠), playing(시나리오를 끝내는 중), base(정산 바탕), xp }. */
  function contextOf(table, { run, data, skip, playing, base, xp, marks, trip }) {
    const camp = MKH.campaign.campaignHere(run, table.scen);
    const past = MKH.campaign.historyOf(run, camp, skip);
    const seats = rules()
      .seatList(table)
      .map((seat) => seatNow(table, playing ? seat : Object.assign({}, seat, { defeated: '' }), base && base[seat.id], skip));
    const noted = ((run && run.book) || {})[camp] || {};
    const book = playing ? rules().bookWithGlyphs(table, noted) : noted;
    const played = playedCodes(past.rows, seats);
    const done = (id) => {
      const refs = list((data.scenes[id] || {}).refs);
      const later = refs.some((code) => partsOf(data, code).indexOf(id) > 0);
      return past.rows.some(
        (row) =>
          row.code === interludeKey(id) ||
          row.code === interludeKey(id) + SIDE_MARK.b ||
          row.code.endsWith('~' + id) ||
          (!later && refs.includes(row.code)),
      );
    };
    return {
      folder: data.folder,
      campaign: Boolean(run),
      back: isReturn(table),
      difficulty: table.difficulty,
      resolution: '',
      seats,
      lead: table.order[0],
      bag: bagNow(table, run, skip, playing),
      book,
      trip,
      marks: Object.assign({}, data.start, linksOf(run, skip), past.marks, MKH.atlas.guideMarks(book), marks),
      lines: past.lines,
      fresh: past.fresh,
      played,
      codeOf: (name) => codeByName(name, played),
      nameOf: (code) => cardOf(code).name,
      completed: done,
      linked: MKH.campaign.timeline(run).some((row) => row.camp !== camp && row.camp.slice(0, 2) === camp.slice(0, 2)),
      victory: playing ? rules().victoryPoints(table) : 0,
      mostXp: earnedMost(past.rows, seats, xp),
      sceneCards: tableCards(table),
    };
  }

  /* ── 줄 → 정산 · 기록지 ── 정산 칸 seats 에는 더하고, 나머지는 돌려준다. seats 가 없는 줄(오리지널 시나리오)은 모두에게. */
  const SETTLES = {
    xp: (row, line) => (row.xp += line.by),
    trauma: (row, line) => {
      row.physical += line.physical || 0;
      row.mental += line.mental || 0;
      row.fate = line.fate || row.fate;
    },
    card: (row, line) => (row.cards = list(row.cards).concat(line.code)),
    drop: (row, line) =>
      line.one ? (row.dropOne = list(row.dropOne).concat(line.code)) : (row.drop = Array.from(new Set(list(row.drop).concat(line.code)))),
  };

  function outcome(table, lines, seats) {
    lines
      .filter((line) => SETTLES[line.kind])
      .forEach((line) => (line.seats || Object.keys(seats)).filter((id) => seats[id]).forEach((id) => SETTLES[line.kind](seats[id], line)));
    const bag = {};
    lines.filter((line) => line.kind === 'bag').forEach((line) => (bag[line.token] = (bag[line.token] || 0) + line.by));
    return {
      logged: lines.filter((line) => line.kind === 'log').map((line) => line.text),
      bag: Object.fromEntries(Object.entries(bag).filter(([, by]) => by)),
      lines: lines.map((line) => (line.kind === 'key' ? Object.assign({ holderName: holderWord(table, line.holder) }, line) : line)),
    };
  }

  function holderWord(table, holder) {
    if (holder.type === 'investigator') {
      return (table.seats[holder.seat] || { name: '조사자' }).name;
    }
    return holder.enemy ? cardOf(MKH.atlas.bearerCard(holder.enemy)).name : '';
  }

  /* 「다음은 이 시나리오」라고 적힌 줄(js/guideeffects.js next)이 있으면 그 참조 카드. */
  const nextScene = (lines) => (lines.filter((one) => one.kind === 'next').pop() || {}).scenario || '';
  const skipScenes = (lines) => lines.filter((one) => one.kind === 'skip').map((one) => one.scenario);

  /* 12-23 03:34 망령 「시나리오 특수 기믹 있는거 그 외 있으면 정비」(헴록 베일의 사흘 · 침수된 도시의 갈 곳): 결말이 정해 준 다음이 막간이거나 여러 부 가운데 하나일 수 있다.
     { id(장면), name, interlude(막간인가), ref(참조 카드), part(몇 번째 부 — 없으면 -1) } 또는 null. */
  function nextOf(data, scene) {
    /* 「돌아온 …」 판의 결말은 다음도 「돌아온 …」으로 부른다 — 우리 자료에서는 같은 시나리오의 다른 판. */
    const id = data.scenes[scene] ? scene : scene.replace(/^return_to_/, '');
    const found = data.scenes[id];
    const ref = found ? list(found.refs)[0] || '' : '';
    if (!found || (!ref && !found.setup)) {
      return null;
    }
    return { id, name: found.name, interlude: Boolean(found.setup), ref, part: partsOf(data, ref).indexOf(id) };
  }

  /* ── 답 ── */
  function answer(answers, path, value) {
    const made = structuredClone(answers || {});
    const last = path[path.length - 1];
    const holder = path.slice(0, -1).reduce((node, key) => (node[key] = node[key] || {}), made);
    if (value === null) {
      delete holder[last];
    } else {
      holder[last] = value;
    }
    return made;
  }

  function sample(codes, count) {
    const left = codes.slice();
    return Array.from({ length: Math.min(count, left.length) }, () => left.splice(Math.floor(Math.random() * left.length), 1)[0]);
  }

  /* 단추 하나의 눌림. data.random 이 있으면 data.to 의 후보 가운데 그 수만큼 무작위로(0 = 한 장, 목록이 아니라 그대로). */
  function press(answers, data) {
    const to = JSON.parse(data.to);
    const count = Number(data.random);
    const value = data.random === undefined ? to : count ? sample(to, count) : sample(to, 1)[0];
    return answer(answers, JSON.parse(data.path), value);
  }

  /* ── 그리기 ── */
  const HANGUL_TEXT = /[가-힣]/;

  /* 안내의 글 한 줄 — 캠페인 안내 창(room/dialogs.js)과 한 벌. 번역이 없는 줄은 「원문」 딱지. */
  function lineHtml(kind, text) {
    const english = HANGUL_TEXT.test(text) ? '' : ' g-en';
    return `<div class="gline g-${escape(kind)}${english}">${english ? '<span class="gtag">원문</span>' : ''}${markup(text)}</div>`;
  }

  function pressHtml(path, to, label, { on = false, random, kind = 'pick', title = '', disabled = false } = {}) {
    const chance = random === undefined ? '' : ` data-random="${random}"`;
    return (
      `<button class="${kind}${on ? ' on' : ''}" data-do="storyAnswer" data-path="${escape(JSON.stringify(path))}" data-to="${escape(JSON.stringify(to))}"${chance}` +
      `${title ? ` title="${escape(title)}"` : ''}${disabled ? ' disabled' : ''}>${label}</button>`
    );
  }

  /* 고른 것을 다시 누르면 거둔다. */
  const toggle = (path, id, label, on, more) => pressHtml(path, on ? null : id, label, Object.assign({ on }, more));

  function stepsHtml(path, n, { min = 0, max } = {}) {
    const button = (to, mark) => pressHtml(path, to, mark, { kind: 'ghost mini ststep', disabled: to < min || (max !== undefined && to > max) });
    return `<span class="ststeps">${button(n - 1, '−')}<b>${n}</b>${button(n + 1, '+')}</span>`;
  }

  const cardHtml = (code, note = '') =>
    `<span class="stcard" data-code="${escape(code)}">${MKH.locmap.sprite(code)}</span>${note ? `<small>${note}</small>` : ''}`;

  const LONG_LABEL = 26;

  function optionLabel(option) {
    return markup(option.text) + (option.desc ? `<small>${markup(option.desc)}</small>` : '');
  }

  function askHtml(node) {
    const long = node.options.some((option) => option.text.length > LONG_LABEL || option.desc);
    const buttons = node.options.map((option) => toggle([node.key], option.id, optionLabel(option), node.picked === option.id));
    const dice =
      node.random && !node.picked
        ? pressHtml(
            [node.key],
            node.options.map((option) => option.id),
            '무작위로 뽑기',
            { random: 0, kind: 'ghost mini' },
          )
        : '';
    return (
      `<div class="stask${node.picked ? ' picked' : ''}">${node.title ? `<b class="stq">${markup(node.title)}</b>` : ''}` +
      `<div class="stopts${long ? ' long' : ''}">${buttons.join('')}${dice}</div></div>`
    );
  }

  /* 받을 사람 고르기 — 카드면 그림과 같이(12-10 망령 「대상창은 이미지도 띄워주고」). */
  function giveHtml(node, ctx) {
    const names = node.seats.map((id) => toggle([node.key], id, escape(ctx.seatName(id)), node.picked === id));
    const none = node.must ? '' : toggle([node.key], NONE, node.code ? '아무도 안 받음' : '고르지 않음', node.picked === NONE);
    const card = node.code ? cardOf(node.code) : null;
    const head = card
      ? `<b class="stq">「${escape(card.name)}」</b><small>${card.subname ? escape(MKH.text.plainSub(card.subname)) + ' · ' : ''}누구의 덱에 넣을까요?</small>`
      : `<b class="stq">${markup(node.title || '')}</b><small>누구인가요?</small>`;
    return (
      `<div class="stgive${node.picked ? ' picked' : ''}${node.picked === NONE ? ' none' : ''}">${card ? cardHtml(node.code) : ''}` +
      `<div class="stwho">${head}<div class="stopts">${names.join('')}${none}</div></div></div>`
    );
  }

  function perseatHtml(node, ctx) {
    const taken = Object.values(node.picked);
    const rows = node.seats.map((id) => {
      const options = node.options.filter((option) => !node.allowed || node.allowed[option.id].includes(id));
      const buttons = options.map((option) => {
        const on = node.picked[id] === option.id;
        return toggle([node.key, id], option.id, optionLabel(option), on, { disabled: node.unique && !on && taken.includes(option.id) });
      });
      return `<div class="strow${node.tall ? ' tall' : ''}"><b>${escape(ctx.seatName(id))}</b><div class="stopts${node.tall ? ' long' : ''}">${buttons.join('')}</div></div>`;
    });
    const note = node.free ? `<small class="stnote">${node.least ? '한 사람은 골라 주세요.' : '고르고 싶은 조사자만 눌러요.'}</small>` : '';
    return `<div class="stask">${note}${rows.join('')}</div>`;
  }

  function countHtml(node) {
    return `<div class="stask strow"><b>${markup(node.title || '몇 개인가요?')}</b>${stepsHtml([node.key], node.n, node)}</div>`;
  }

  function seatcountHtml(node, ctx) {
    const rows = node.rows.map(
      (row) =>
        `<div class="strow"><b>${escape(ctx.seatName(row.id))}</b>${stepsHtml([node.key, row.id], row.n, { min: node.min, max: row.max === Infinity ? undefined : row.max })}` +
        `${row.purse === undefined ? '' : `<small class="stnote">재보급 경험치 ${row.purse}</small>`}</div>`,
    );
    const need =
      node.need === undefined ? '' : `<small class="stnote${node.total === node.need ? '' : ' warn'}">합 ${node.total} / ${node.need}</small>`;
    return `<div class="stask">${node.title ? `<b class="stq">${markup(node.title)}</b>` : ''}${rows.join('')}${need}</div>`;
  }

  function checksHtml(node) {
    const full = node.max !== undefined && node.picked.length >= node.max;
    const buttons = node.options.map((option) => {
      const on = node.picked.includes(option.id);
      const next = on ? node.picked.filter((id) => id !== option.id) : node.picked.concat(option.id);
      return pressHtml([node.key], next, optionLabel(option), { on, disabled: !on && full });
    });
    const dice = node.random
      ? pressHtml(
          [node.key],
          node.options.map((option) => option.id),
          '무작위로 고르기',
          { random: node.max || node.min || 1, kind: 'ghost mini' },
        )
      : '';
    const limit = node.max !== undefined && node.max < node.options.length ? `<small class="stnote">${node.max}개까지</small>` : '';
    return `<div class="stask">${node.title ? `<b class="stq">${markup(node.title)}</b>` : ''}<div class="stopts">${buttons.join('')}${dice}</div>${limit}</div>`;
  }

  /* 카드 여러 장 가운데 고르기: 선택지가 하나면 카드를 눌러 켜고 끄고, 여럿이면 카드마다 고른다. */
  function cardsHtml(node) {
    const only = node.options.length === 1 ? node.options[0] : null;
    const full = node.max !== undefined && Object.keys(node.picked).length >= node.max;
    const tiles = node.codes.map((code) => {
      const mine = node.picked[code];
      const name = `<b>${escape(cardOf(code).name)}</b>`;
      if (only) {
        const steps = node.counts && mine ? stepsHtml([node.key, code, 'n'], mine.n || 1, { min: 1 }) : '';
        return `<div class="sttile">${toggle([node.key, code], { id: only.id, n: 1 }, cardHtml(code) + name, Boolean(mine), { kind: 'sttap', disabled: !mine && full })}${steps}</div>`;
      }
      const buttons = node.options.map((option) => {
        const on = Boolean(mine) && mine.id === option.id;
        return pressHtml([node.key, code], on ? null : { id: option.id, n: 1 }, markup(option.text), { on });
      });
      return `<div class="sttile">${cardHtml(code)}${name}<div class="stopts">${buttons.join('')}</div></div>`;
    });
    const head = only ? `<b class="stq">${markup(only.text)}</b>` : '';
    return `<div class="stask">${head}<div class="sttiles">${tiles.join('') || '<small class="stnote">고를 카드가 없어요.</small>'}</div></div>`;
  }

  function palsHtml(node) {
    const full = node.picked.length >= node.max;
    const tiles = node.codes.map((code) => {
      const on = node.picked.includes(code);
      const next = on ? node.picked.filter((id) => id !== code) : node.picked.concat(code);
      return `<div class="sttile">${pressHtml([node.key], next, cardHtml(code) + `<b>${escape(cardOf(code).name)}</b>`, { on, kind: 'sttap', disabled: !on && full })}</div>`;
    });
    const dice = node.random ? pressHtml([node.key], node.codes, '무작위로 고르기', { random: node.max, kind: 'ghost mini' }) : '';
    return `<div class="stask"><b class="stq">${markup(node.title || '탐사대원 고르기')}</b> <small class="stnote">${node.picked.length} / ${node.max}</small>${dice}<div class="sttiles">${tiles.join('')}</div></div>`;
  }

  function peopleHtml(node) {
    const rows = node.rows.map(
      (row) =>
        `<div class="strow"><b>${escape(cardOf(row.code).name)}</b><span>피해 ${stepsHtml([node.key, row.code, 'damage'], row.damage || 0)}</span><span>공포 ${stepsHtml([node.key, row.code, 'horror'], row.horror || 0)}</span></div>`,
    );
    return `<div class="stask"><b class="stq">탐사대원의 피해 · 공포</b>${rows.join('')}</div>`;
  }

  function weakHtml(node, ctx) {
    const rows = node.seats.map((id) => {
      const picked = node.picked[id];
      const seat = ctx.table.seats[id];
      const pool = seat ? rules().weaknessPool(seat, node.traits.join('|') || rules().ANY_TRAIT) : [];
      const codes = pool.map((card) => card.code);
      const word = picked ? '다시 뽑기' : '무작위로 뽑기';
      const draw = pressHtml([node.key, id], codes, word, { random: 0, kind: picked ? 'ghost mini' : 'pick', disabled: !codes.length });
      return `<div class="strow"><b>${escape(ctx.seatName(id))}</b>${picked ? `<span class="stgot">${cardHtml(picked)}<b>${escape(cardOf(picked).name)}</b></span>` : ''}${draw}</div>`;
    });
    return `<div class="stask"><b class="stq">무작위 기본 약점</b>${rows.join('')}</div>`;
  }

  /* 기록을 보고 저절로 답한 것 — 틀렸으면 눌러 뒤집는다. */
  function factsHtml(node, ctx) {
    const pills = node.facts.map((fact) => {
      if (fact.supply) {
        return MKH.packview.factHtml(fact, ctx);
      }
      const where = fact.section ? `<i>${escape(fact.section)}</i>` : '';
      const text = markup(
        String(fact.text)
          .replace('#X#', fact.n === undefined ? '…' : fact.n)
          .replace('#name#', '…'),
      );
      return fact.kind === 'num'
        ? `<span class="stfact num">${where}${text} ${stepsHtml([fact.key], fact.n)}</span>`
        : pressHtml([fact.key], !fact.on, `${where}${text} <b>${fact.on ? '있음' : '없음'}</b>`, {
            on: fact.on,
            kind: 'stfact',
            title: '기록지에서 읽었어요. 다르면 눌러서 바꿔 주세요.',
          });
    });
    return `<div class="stfacts">${pills.join('')}</div>`;
  }

  const signed = (n) => (n > 0 ? '+' : '−') + Math.abs(n);
  const FATES = { killed: '사망', insane: '광기' };
  const PERSON_WORDS = {
    eliminated: '잃음',
    safe: '무사함',
    mia: '실종',
    resolute: '결연함',
    the_entity: '존재',
    victim: '희생자',
    cannot_take: '함께 갈 수 없음',
    heal_damage: '피해 1 치유',
    heal_horror: '공포 1 치유',
  };
  const MAP_WORDS = { unlock_location: '갈 수 있게 됨', lock_location: '갈 수 없게 됨', unlock_dossier: '서류 열림', embark: '지금 있는 곳' };

  /* 한 일의 종류 → 딱지 글([앞말, 글]). 없으면 안 보인다(안쪽 표시). */
  const DID_WORDS = {
    xp: (line, ctx) => ['경험치 ' + signed(line.by), ctx.whoWord(line.seats)],
    purse: (line, ctx) => ['재보급 경험치 ' + signed(line.by), ctx.whoWord(line.seats)],
    trauma: (line, ctx) => [
      [line.physical ? '육체 외상 ' + signed(line.physical) : '', line.mental ? '정신 외상 ' + signed(line.mental) : '', FATES[line.fate] || '']
        .filter(Boolean)
        .join(' · '),
      ctx.whoWord(line.seats),
    ],
    card: (line, ctx) => ['카드 「' + cardOf(line.code).name + '」', ctx.whoWord(line.seats)],
    drop: (line, ctx) => ['덱에서 ' + (line.one ? '한 장 ' : '') + '뺌 「' + cardOf(line.code).name + '」', ctx.whoWord(line.seats)],
    log: (line) => ['기록지', line.text],
    strike: (line) => ['줄 긋기', (line.texts[0] || '').replace(/#X#|#name#/g, '…')],
    count: (line, ctx) => [ctx.sectionName(line.sec), String(line.n)],
    task: (line, ctx) => [ctx.sectionName(line.sec), ctx.seatName(line.seat) + ' ' + line.n],
    bag: (line) => ['혼돈 주머니 ' + signed(line.by), MKH.text.ICONS[line.token] || line.token],
    person: (line) => [
      cardOf(line.code).name,
      PERSON_WORDS[line.status]
        ? PERSON_WORDS[line.status] + (line.off ? ' 지움' : '')
        : '피해 ' + (line.value.damage || 0) + ' · 공포 ' + (line.value.horror || 0),
    ],
    key: (line, ctx) => ['열쇠 ' + line.name, holderWord(ctx.table, line.holder) || '떠남'],
    supply: (line, ctx) => [ctx.seatName(line.seat), (line.gain || line.lose) + (line.gain ? ' 얻음' : ' 씀')],
    map: (line, ctx) => [ctx.placeName(line.value), MAP_WORDS[line.what] || ''],
    result: (line) => [{ win: '캠페인 승리', lose: '캠페인 패배' }[line.value] || '캠페인 끝', ''],
    next: (line, ctx) => ['다음 시나리오', ctx.sceneName(line.scenario)],
    carry: (line, ctx) => ['다음 시나리오에 ' + MKH.guidecarry.words(line.what), ctx.whoWord(line.seats)],
    skip: (line, ctx) => ['건너뜀', ctx.sceneName(line.scenario)],
  };

  /* 같은 토큰을 여러 번 넣고 뺀 줄은 하나로. */
  function mergedBag(lines) {
    const sums = {};
    lines.filter((line) => line.kind === 'bag').forEach((line) => (sums[line.token] = (sums[line.token] || 0) + line.by));
    const bag = Object.keys(sums).filter((token) => sums[token]);
    return lines.filter((line) => line.kind !== 'bag').concat(bag.map((token) => ({ kind: 'bag', token, by: sums[token] })));
  }

  function didHtml(node, ctx) {
    const pills = mergedBag(node.lines)
      .filter((line) => DID_WORDS[line.kind])
      .map((line) => {
        const [head, tail] = DID_WORDS[line.kind](line, ctx);
        const icon = line.kind === 'bag' ? view().tokenChip(line.token) : '';
        return head || tail ? `<span class="stdid k-${line.kind}"><i>${escape(head)}</i>${icon || markup(tail)}</span>` : '';
      });
    return pills.join('') ? `<div class="stdids">${pills.join('')}</div>` : '';
  }

  /* 다른 갈래에서 온 소식(js/guidelink.js — 꿈을 먹는 자). 아직 안 왔으면 기다린다고. */
  function carryHtml({ from, text }) {
    const words = text ? markup(text) : '저쪽에서 고르면 여기가 이어져요.';
    return `<div class="stcarry ${from.kind}${text ? '' : ' wait'}">${MKH.twoways.icon(from.kind)}<small>${from.name}에서 ${text ? '온 소식' : '올 소식을 기다려요'}</small><b>${words}</b></div>`;
  }

  /* 막간 칸의 글 가운데 탁자가 대신 하는 것(시나리오 줄 「막간 뒤 글/<차례>: …」 — state 079999_zzasides endAside). */
  const doneByTable = (table, step) => Boolean(step && table.interlude && table.interlude.aside && MKH.tablestate.textSteps(table, [step]).length);

  const NODES = {
    title: (node) => lineHtml('title', node.text),
    text: (node, ctx) => lineHtml('text', node.text) + (doneByTable(ctx.table, node.step) ? '<p class="stauto">마치면 탁자가 해요</p>' : ''),
    story: (node) => lineHtml('story', node.text),
    bullet: (node) => lineHtml('bullet', node.text),
    sets: (node) =>
      `<div class="gline g-sets"><small>모을 조우 세트</small>${node.names.map((name) => `<span class="gset">${escape(name)}</span>`).join('')}</div>`,
    facts: factsHtml,
    ask: askHtml,
    give: giveHtml,
    perseat: perseatHtml,
    count: countHtml,
    seatcount: seatcountHtml,
    checks: checksHtml,
    cards: cardsHtml,
    people: peopleHtml,
    pals: palsHtml,
    weak: weakHtml,
    /* 탐험 물자(잊힌 시대) — room/packview.js. */
    shop: (node, ctx) => MKH.packview.shopHtml(node, ctx),
    meal: (node, ctx) => MKH.packview.mealHtml(node, ctx),
    dose: (node, ctx) => MKH.packview.doseHtml(node, ctx),
    spent: (node, ctx) => MKH.packview.spentHtml(node, ctx),
    carry: carryHtml,
    did: didHtml,
  };

  /* 그릴 때 이름을 찾는 것들. */
  function wordsOf(table, data = { scenes: {} }) {
    const seatName = (id) => (table.seats[id] || { name: '조사자' }).name;
    const scene = (id) => data.scenes[id] || {};
    return {
      table,
      seatName,
      whoWord: (ids) => (!ids || (ids.length > 1 && ids.length === table.order.length) ? '모두' : ids.map(seatName).join(' · ')),
      sectionName: (id) => (data.titles || {})[id] || cardOf(id).name,
      placeName: (id) => ((data.places || {})[id] || {}).name || id || '',
      sceneName: (id) => (list(scene(id).refs).length ? cardOf(scene(id).refs[0]).name : scene(id).name || ''),
    };
  }

  /* 아직 안 고른 물음에는 data-wait — 막간 칸 아래 「안 고른 곳」가 그리로 굴린다(room/table/04_flow.js askGo). */
  function nodeHtml(node, ctx) {
    const html = NODES[node.kind](node, ctx);
    return node.waiting ? html.replace(/^<(\w+)/, '<$1 data-wait="1"') : html;
  }

  /* walk = MKH.guiderun.play 의 결과(오리지널 시나리오의 안내는 줄만 — data 없음). fold = 이야기 글을 접는다(할 일 · 물음만). */
  function nodesHtml(walk, table, data, fold = false) {
    const ctx = wordsOf(table, data);
    const nodes = fold ? walk.nodes.filter((node) => node.kind !== 'story') : walk.nodes;
    const waits = walk.open
      ? `<p class="stopen">${walk.stopped ? '위에서 고르면 그다음이 이어져요.' : `아직 고르지 않은 것이 ${walk.open}개 있어요.`}</p>`
      : '';
    return `<div class="guide story">${nodes.map((node) => nodeHtml(node, ctx)).join('')}${waits}</div>`;
  }

  /* 탐험 물자는 조사자마다 한 묶음: 「로랜드: 비상식량 ×2, 밧줄 얻음」 */
  function suppliesWords(lines, ctx) {
    return ['gain', 'lose']
      .flatMap((way) =>
        ctx.table.order.map((id) => {
          const names = lines.filter((line) => line.kind === 'supply' && line.seat === id && line[way]).map((line) => line[way]);
          const items = MKH.supplies.grouped(names).map(({ name, n }) => name + (n > 1 ? ' ×' + n : ''));
          return items.length ? `${ctx.seatName(id)}: ${items.join(', ')} ${way === 'gain' ? '얻음' : '씀'}` : '';
        }),
      )
      .filter(Boolean);
  }

  /* 적힐 것 한 줄 — 기록지 줄은 몇 줄인지만(글은 위의 흐름에 이미 있다). */
  function summary(walk, table, data) {
    const ctx = wordsOf(table, data);
    const shown = (walk.writes || walk.lines).filter((line) => DID_WORDS[line.kind] && line.kind !== 'map');
    const logs = shown.filter((line) => line.kind === 'log').length;
    const words = shown
      .filter((line) => line.kind !== 'log' && line.kind !== 'supply')
      .map((line) => DID_WORDS[line.kind](line, ctx).filter(Boolean).join(' '));
    const times = (word) => words.filter((one) => one === word).length;
    const once = [...new Set(words)].map((word) => word + (times(word) > 1 ? ' ×' + times(word) : ''));
    return (logs ? [`기록지 ${logs}줄`] : []).concat(once, suppliesWords(shown, ctx)).join(' · ');
  }

  return {
    load,
    ready,
    placeOf,
    sceneOf,
    recordKey,
    morePart,
    isAfter,
    partsHtml,
    prepKey,
    asidesOf,
    asideMarks,
    walkAside,
    readyFor,
    walkPrep,
    resolutionsOf,
    contextOf,
    interludeKey,
    interludeDone,
    entryKey,
    linear,
    outcome,
    nextScene,
    skipScenes,
    nextOf,
    press,
    pressHtml,
    wordsOf,
    lineHtml,
    nodesHtml,
    summary,
    isReturn,
  };
})();
