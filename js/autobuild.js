/* 자동화 칸: 글에서 읽은 추천 · 들어 있는 줄(읽히는 말) · 「단추로 조합」. 커스텀 조사자(js/custom.js)와 커스텀 카드 · 전용 카드(js/cardedit.js)가 같이 쓴다.
   조각 표와 줄 ↔ 모형은 js/autoblocks.js, 글 읽기는 js/auto.js. 여기서는 그리고 눌림을 받기만 한다 — 줄을 저장하는 일은 부른 쪽이 한다.
   12-23 17:48 망령 「커스텀 조사자도 제작 ui 개선, 구문 추천기 / 버튼 있는지」. */
MKH.autobuild = (function () {
  const { escape } = MKH.text;
  const blocks = MKH.autoblocks;
  /* 지금 조합하는 줄 하나: { key(문서 번호), at(고치는 줄 차례 — 새 줄이면 -1), recipe, from(보고 만드는 글) }. */
  let draft = null;
  const FEW_CHOICES = 4;

  /* ── 들어 있는 줄과 추천 ── */
  function wordsHtml(line, host) {
    const recipe = blocks.read(line, host);
    if (recipe) {
      const { kind, text } = blocks.say(recipe);
      return `<span class="abkind">${escape(kind)}</span><span class="abwords" title="${escape(line)}">${escape(text)}</span>`;
    }
    const checked = MKH.auto.check(line, false);
    return (
      `<span class="abkind${checked.ok ? '' : ' bad'}">${checked.ok ? '직접' : '✕'}</span>` +
      `<span class="abwords"><code>${escape(line)}</code>${checked.ok ? '' : ` <small class="abbad">${escape(checked.note)}</small>`}</span>`
    );
  }

  function lineRow(line, at, target) {
    const checked = MKH.auto.check(line, false);
    const editable = Boolean(blocks.read(line, target.host));
    const open = draft && draft.key === target.key && draft.at === at;
    return (
      `<li class="abrow${open ? ' on' : ''}${checked.ok ? '' : ' bad'}">${wordsHtml(line, target.host)}<span class="abbtns">` +
      (editable ? `<button class="ghost mini" data-ab="edit" data-v="${at}">고치기</button>` : '') +
      `<button class="ghost mini" data-ab="drop" data-v="${at}">빼기</button></span></li>`
    );
  }

  const skipButton = (text) =>
    `<button class="ghost mini" data-ab="skip" data-v="${escape(text)}" title="목록에서 치워요 — 탁자에서 손으로 해요">치우기</button>`;

  const offerRow = (item, target) =>
    `<li class="abrow offer">${wordsHtml(item.line, target.host)}<span class="abbtns"><button class="mini" data-ab="take" data-v="${escape(item.line)}">넣기</button>${skipButton(item.from)}</span></li>`;

  const unreadRow = (text) =>
    `<li class="abrow unread"><span class="abwords">${MKH.text.markup(text)}</span><span class="abbtns"><button class="mini" data-ab="compose" data-v="${escape(text)}">조합하기</button>${skipButton(text)}</span></li>`;

  const group = (title, rows, side = '') => (rows.length ? `<div class="abgroup"><h5>${title}${side}</h5><ul>${rows.join('')}</ul></div>` : '');

  /* target = { key, host(카드 종류), lines, items(추천 [{ line, from }]), unread(못 읽은 글), skipped(치워 둔 글) }. */
  function listHtml(target) {
    const offers = target.items.map((item) => offerRow(item, target));
    const all = offers.length > 1 ? ' <button class="mini" data-ab="all">모두 넣기</button>' : '';
    const lines = target.lines.map((line, at) => lineRow(line, at, target));
    return (
      group(`들어 있는 자동화 <b>${lines.length}</b>`, lines) +
      group('글에서 읽은 추천', offers, all) +
      group('못 읽은 글 <small>조합하거나, 탁자에서 손으로 해요</small>', target.unread.map(unreadRow)) +
      (target.skipped.length ? `<button class="ablink" data-ab="unskip">조합했거나 치워 둔 글 ${target.skipped.length}줄 다시 보기</button>` : '') +
      (lines.length || offers.length || target.unread.length || target.skipped.length
        ? ''
        : '<p class="hint">카드 글을 적으면 읽어서 추천해 드려요. 바로 조합해도 돼요.</p>')
    );
  }

  /* 「직접 쓰기」 글 칸 아래의 줄 확인. readable = 줄을 읽기 좋게 바꾸는 함수(커스텀 카드 번호 → 이름). */
  function checkHtml(lines, forScenario = false, readable = (line) => line) {
    const rows = lines.map((line) => {
      const result = MKH.auto.check(line, forScenario);
      return `<div class="autoline ${result.ok ? 'ok' : 'bad'}"><i>${result.ok ? '✓' : '✕'}</i><code>${escape(readable(line))}</code><span>${escape(result.note)}</span></div>`;
    });
    return rows.join('') || '<span class="hint">적은 줄이 없어요.</span>';
  }

  /* ── 조합 칸 ── */
  const pick = (verb, value, label, on) => `<button class="pick${on ? ' on' : ''}" data-ab="${verb}" data-v="${escape(value)}">${label}</button>`;

  function fieldHtml(path, field, value) {
    if (blocks.isText(field)) {
      return `<input data-abtext="${path}" value="${escape(value)}" aria-label="글">`;
    }
    if (blocks.isNumber(field)) {
      return (
        `<span class="abnum"><button class="ghost mini" data-ab="num" data-v="${path}:-1" aria-label="줄이기">−</button><b>${value}</b>` +
        `<button class="ghost mini" data-ab="num" data-v="${path}:1" aria-label="늘리기">+</button></span>`
      );
    }
    const options = blocks.optionsOf(field);
    if (field.open) {
      const own = options.some(([word]) => word === value) ? '' : value;
      return (
        `<span class="abpicks">${options.map(([word]) => pick('set', path + ':' + word, escape(word), word === value)).join('')}</span>` +
        `<input class="abown" data-abtext="${path}" value="${escape(own)}" placeholder="직접 적기" aria-label="토큰 이름 직접 적기">`
      );
    }
    if (options.length <= FEW_CHOICES) {
      return `<span class="abpicks">${options.map(([own, word]) => pick('set', path + ':' + own, escape(word), own === value)).join('')}</span>`;
    }
    const choices = options.map(([own, word]) => `<option value="${escape(own)}"${own === value ? ' selected' : ''}>${escape(word)}</option>`);
    return `<select data-abset="${path}">${choices.join('')}</select>`;
  }

  const FIELD_NAMES = { m: '몇 이상 차로', a: '몇 번', t: '토큰', s: '능력', d: '언제' };

  function fieldsHtml(path, row, values) {
    return Object.entries(row.fields || {})
      .map(
        ([name, field]) =>
          `<label class="abfield">${FIELD_NAMES[name] ? `<small>${FIELD_NAMES[name]}</small>` : ''}${fieldHtml(path + '.' + name, field, values[name])}</label>`,
      )
      .join('');
  }

  const step = (title, body) => (body ? `<div class="abstep"><h5>${title}</h5><div class="abbody">${body}</div></div>` : '');

  function modeHtml(frame, recipe) {
    const modes = blocks.modesFor(frame, recipe.host);
    const chosen = blocks.modeOf(recipe);
    const chips =
      modes.length > 1 ? `<div class="chips">${modes.map((mode) => pick('mode', mode.key, escape(mode.name), mode === chosen)).join('')}</div>` : '';
    return step(frame.ask || '', chips + fieldsHtml('v', chosen, recipe.v));
  }

  function costHtml(frame, recipe) {
    const mode = blocks.modeOf(recipe);
    if (!frame.costs || mode.whole) {
      return '';
    }
    const chips = blocks.COSTS.filter((row) => blocks.usable(row, recipe.host)).map((row) => {
      const at = recipe.costs.findIndex((one) => one.k === row.key);
      const on = at >= 0;
      return `<span class="abcost${on ? ' on' : ''}">${pick('cost', row.key, escape(COST_NAMES[row.key]), on)}${on ? fieldsHtml('costs.' + at, row, recipe.costs[at].v) : ''}</span>`;
    });
    return step('비용', `<div class="chips">${chips.join('')}</div>`);
  }

  const COST_NAMES = {
    res: '자원',
    clue: '단서',
    hand: '손 카드 버리기',
    tap: '소진',
    use: '카드 토큰 1',
    uses: '카드 토큰 여럿',
    hurt: '피해 받기',
    fear: '공포 받기',
  };

  /* 더할 일의 단추 이름: 읽히는 말에서 숫자 자리를 뺀 것(고르면 그 자리에 칸이 선다). */
  const shortName = (row) => blocks.sayOf(row, blocks.item(row).v).replace(/ ?「.*」/, '');

  function chosenHtml(recipe) {
    const rows = recipe.does.map((one, at) => {
      const row = one.raw ? null : blocks.doRow(recipe, one);
      const body = row
        ? `<span class="abdo">${escape(blocks.sayOf(row, one.v))}</span>${fieldsHtml('does.' + at, row, one.v)}`
        : `<span class="abdo"><code>${escape(one.raw)}</code></span>`;
      return `<li>${body}<button class="ghost mini" data-ab="undo" data-v="${at}" aria-label="이 일 빼기">✕</button></li>`;
    });
    return rows.length ? `<ol class="abdoes">${rows.join('')}</ol>` : '<p class="hint">아래에서 하나 이상 골라 주세요. 고른 차례대로 해요.</p>';
  }

  function doesHtml(frame, recipe) {
    if (blocks.modeOf(recipe).whole) {
      return '';
    }
    const rows = blocks.doesRows(frame).filter((row) => blocks.usable(row, recipe.host));
    const groups = [...new Set(rows.map((row) => row.group || ''))];
    const adders = groups.map(
      (name) =>
        `<div class="abadd">${name ? `<small>${name}</small>` : ''}${rows
          .filter((row) => (row.group || '') === name)
          .map((row) => pick('do', row.key, '+ ' + escape(shortName(row)), false))
          .join('')}</div>`,
    );
    return step('하는 일', chosenHtml(recipe) + adders.join(''));
  }

  function limitHtml(frame, recipe) {
    if (!frame.limit || blocks.modeOf(recipe).whole) {
      return '';
    }
    const known = blocks.LIMITS.some(([value]) => value === recipe.limit);
    const limits = blocks.LIMITS.concat(known ? [] : [[recipe.limit, recipe.limit]]);
    return step(
      '한도',
      `<div class="chips">${limits.map(([value, label]) => pick('limit', value, escape(label), value === recipe.limit)).join('')}</div>`,
    );
  }

  function nameHtml(frame, recipe) {
    return frame.limit && !blocks.modeOf(recipe).whole
      ? step(
          '단추 이름',
          `<input data-abtext="name" value="${escape(recipe.name)}" placeholder="${escape(blocks.autoName(recipe))}" aria-label="단추 이름">`,
        )
      : '';
  }

  /* 만들어질 줄: 읽히는 말 + 구문. 못 만들면 까닭. */
  function resultHtml(recipe) {
    const line = blocks.build(recipe);
    if (!line) {
      return '<div class="abresult"><span class="hint">하는 일을 고르면 여기에 만들어질 줄이 보여요.</span></div>';
    }
    const checked = MKH.auto.check(line, false);
    const { kind, text } = blocks.say(recipe);
    return (
      `<div class="abresult${checked.ok ? '' : ' bad'}"><div><span class="abkind">${escape(kind)}</span><span class="abwords">${escape(text)}</span></div><code>${escape(line)}</code>` +
      (checked.ok ? '' : `<small class="abbad">${escape(checked.note)}</small>`) +
      '</div>'
    );
  }

  function draftHtml(target) {
    if (!draft || draft.key !== target.key) {
      return '<button class="abopen" data-ab="new">+ 단추로 조합하기</button>';
    }
    const { recipe } = draft;
    const frame = blocks.frameOf(recipe.frame);
    const frames = blocks.framesFor(recipe.host).map((one) => pick('frame', one.key, escape(one.name), one === frame));
    return (
      '<div class="abdraft">' +
      (draft.from ? `<p class="abfrom">${MKH.text.markup(draft.from)}</p>` : '') +
      step('종류', `<div class="chips">${frames.join('')}</div>`) +
      modeHtml(frame, recipe) +
      costHtml(frame, recipe) +
      doesHtml(frame, recipe) +
      limitHtml(frame, recipe) +
      nameHtml(frame, recipe) +
      `<div data-abresult="1">${resultHtml(recipe)}</div>` +
      `<div class="bar"><button data-ab="put">${draft.at < 0 ? '이 줄 넣기' : '고친 줄로 바꾸기'}</button><button class="ghost" data-ab="close">닫기</button></div></div>`
    );
  }

  /* 칸 전체. 글을 적는 동안에는 refresh 로 목록만 새로 그린다(조합 칸 · 커서는 그대로). */
  function html(target) {
    return `<div class="autobuild"><div data-ablist="1">${listHtml(target)}</div>${draftHtml(target)}</div>`;
  }

  function refresh(scope, target) {
    const list = scope && scope.querySelector('[data-ablist]');
    if (list) {
      list.innerHTML = listHtml(target);
    }
  }

  /* ── 눌림 ── */
  function nodeAt(path) {
    const keys = path.split('.');
    const last = keys.pop();
    const holder = keys.reduce((node, key) => (key === 'v' ? node.v : /^\d+$/.test(key) ? node[key].v : node[key]), draft.recipe);
    return [holder, last];
  }

  function fieldAt(path) {
    const { recipe } = draft;
    const [where, at, name] = path.split('.');
    if (where === 'v') {
      return blocks.modeOf(recipe).fields[at];
    }
    const row = where === 'costs' ? blocks.rowOf(blocks.COSTS, recipe.costs[at].k) : blocks.doRow(recipe, recipe.does[at]);
    return row.fields[name];
  }

  function setAt(path, value) {
    const [holder, name] = nodeAt(path);
    holder[name] = value;
  }

  function stepAt(path, by) {
    const [low, high] = fieldAt(path);
    const [holder, name] = nodeAt(path);
    setAt(path, Math.max(low, Math.min(high, holder[name] + by)));
  }

  /* 카드에 「사용: 탄약 4」가 적혀 있으면 토큰 비용의 이름은 그 말로. */
  function newCost(key, lines) {
    const cost = blocks.item(blocks.rowOf(blocks.COSTS, key));
    const used = (lines.join('\n').match(/^사용: (\S+)/m) || [])[1];
    return cost.v.u && used ? Object.assign(cost, { v: Object.assign(cost.v, { u: used }) }) : cost;
  }

  function toggleCost(key, lines) {
    const { recipe } = draft;
    const had = recipe.costs.some((one) => one.k === key);
    recipe.costs = had ? recipe.costs.filter((one) => one.k !== key) : recipe.costs.concat(newCost(key, lines));
  }

  /* 종류 · 때를 바꿔도 고른 비용 · 하는 일 · 한도는 새 종류에도 있는 것이면 남긴다. */
  function reshape(frameKey, modeKey) {
    const old = draft.recipe;
    const next = blocks.blank(old.host, frameKey, modeKey);
    const frame = blocks.frameOf(frameKey);
    const rows = blocks.doesRows(frame);
    draft.recipe = Object.assign(next, {
      costs: frame.costs ? old.costs : [],
      does: rows.length ? old.does.filter((one) => one.raw || blocks.rowOf(rows, one.k)) : [],
      limit: frame.limit ? old.limit : '',
      name: old.name,
      tags: old.tags,
    });
  }

  /* 조합 칸 안의 눌림. 저장할 줄이 생기면 그 줄들을, 아니면 null. */
  const DRAFT_VERBS = {
    frame: (value) => reshape(value),
    mode: (value) => reshape(draft.recipe.frame, value),
    cost: (value, target) => toggleCost(value, target.lines),
    do: (value) => draft.recipe.does.push(blocks.item(blocks.rowOf(blocks.doesRows(blocks.frameOf(draft.recipe.frame)), value))),
    undo: (value) => draft.recipe.does.splice(Number(value), 1),
    limit: (value) => (draft.recipe.limit = value),
    num: (value) => stepAt(...value.split(':').map((part, index) => (index ? Number(part) : part))),
    set: (value) => setAt(value.slice(0, value.indexOf(':')), value.slice(value.indexOf(':') + 1)),
    close: () => (draft = null),
  };

  function put(lines) {
    const line = blocks.build(draft.recipe);
    if (!line) {
      MKH.app.status('하는 일을 하나 이상 골라 주세요.');
      return { lines: null };
    }
    const made = draft.at < 0 ? lines.concat(line) : lines.map((old, at) => (at === draft.at ? line : old));
    const done = draft.from ? [draft.from] : [];
    draft = null;
    return { lines: made, done };
  }

  function open(target, at, recipe, from = '') {
    draft = { key: target.key, at, recipe, from };
  }

  /* 자동화 칸의 단추면 { lines(바뀐 줄), done(더 치워 둘 글), undone(치워 둔 글을 비움) }를, 아니면 null 을 돌려준다. */
  function press(button, target) {
    const { ab: verb, v: value } = button.dataset;
    if (!verb) {
      return null;
    }
    const { lines } = target;
    if (DRAFT_VERBS[verb]) {
      DRAFT_VERBS[verb](value, target);
      return { lines: null };
    }
    if (verb === 'new') {
      open(target, -1, blocks.blank(target.host));
    } else if (verb === 'compose') {
      open(target, -1, blocks.start(target.host, MKH.auto.suggestHint(value)), value);
    } else if (verb === 'edit') {
      open(target, Number(value), blocks.read(lines[value], target.host));
    } else if (verb === 'drop') {
      draft = null;
      return { lines: lines.filter((line, at) => at !== Number(value)) };
    } else if (verb === 'take') {
      return { lines: lines.concat(value) };
    } else if (verb === 'all') {
      return { lines: lines.concat(target.items.map((item) => item.line)) };
    } else if (verb === 'skip') {
      return { lines: null, done: [value] };
    } else if (verb === 'unskip') {
      return { lines: null, undone: true };
    } else if (verb === 'put') {
      return put(lines);
    }
    return { lines: null };
  }

  /* 문서(조사자 · 카드)의 칸 셋: auto(줄) · autoDone(조합했거나 치워 둔 글). 빈 칸은 남기지 않는다. */
  function keep(doc, field, values) {
    if (values.length) {
      doc[field] = values;
    } else {
      delete doc[field];
    }
  }

  const setLines = (doc, lines) => keep(doc, 'auto', lines.map((line) => line.trim()).filter(Boolean));

  /* 'saved' = 문서가 바뀜(저장하고 다시 그린다) · 'view' = 다시 그리기만 · '' = 이 칸의 단추가 아님. */
  function onClick(button, target, doc) {
    const made = press(button, target);
    if (!made) {
      return '';
    }
    if (made.lines) {
      setLines(doc, made.lines);
    }
    if (made.undone) {
      keep(doc, 'autoDone', []);
    } else if (made.done) {
      keep(doc, 'autoDone', [...new Set((doc.autoDone || []).concat(made.done))]);
    }
    return made.lines || made.done || made.undone ? 'saved' : 'view';
  }

  /* 조합 칸의 글 칸 · 고르기: 'text' = 커서를 살리려고 만들어질 줄만 새로 그렸음, 'pick' = 다시 그려야 함, '' = 이 칸의 것이 아님. */
  function onInput(element) {
    if (!draft) {
      return '';
    }
    const { abtext, abset } = element.dataset;
    if (abset) {
      setAt(abset, element.value);
      return 'pick';
    }
    if (!abtext) {
      return '';
    }
    const text = element.value
      .replace(/[;:{}]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (abtext === 'name') {
      draft.recipe.name = text.replace(/[()]/g, '');
    } else {
      /* 토큰 이름은 한 낱말 — 지우는 중이면 「토큰」. */
      setAt(abtext, element.classList.contains('abown') ? text.replace(/[ ()]/g, '') || '토큰' : text || ' ');
    }
    element.closest('.abdraft').querySelector('[data-abresult]').innerHTML = resultHtml(draft.recipe);
    return 'text';
  }

  return { html, refresh, onClick, onInput, setLines, checkHtml };
})();
