  /* ── 조각 02_parts.js — 행동 꾸밈 · 올리기 · 아이콘 조건 · 「만약」 조건 · 난이도 셈과 읽는 함수들 ── */
  /* 「행동 <이름>: …」의 조각 하나하나 — 판정을 꾸미는 것. 표에 없는 조각은 누를 때 먼저 하는 일(EFFECTS — 탄약 쓰기 · 소진 · 조건)로 읽는다. */
  const ACT_PARTS = [
    [/^(조사|전투|회피)$/, (found) => ({ kind: ACT_KINDS[found[1]] })],
    [/^능력 (의지|지식|힘|민첩)$/, (found) => ({ skill: SKILL_KEYS[found[1]] })],
    [/^보정 ([+-]\d+)$/, (found) => ({ mod: Number(found[1]) })],
    /* 12-24 전체 검토: 「이 조사 동안 내 장소의 장막 -n」(손전등 · 랜턴 · 낡은 열쇠 뭉치) — 보정이 아니라 난이도를 고친다(0 밑으로는 안 감). */
    [/^장막 ([+-]\d+)$/, (found) => ({ shroud: Number(found[1]) })],
    [/^능력 더하기 (의지|지식|힘|민첩)$/, (found) => ({ addSkill: SKILL_KEYS[found[1]] })],
    [/^추가 (?:피해|단서) \+(\d+)$/, (found) => ({ extra: Number(found[1]) })],
    [/^기호면 (피해|공포) \+(\d+)$/, (found) => ({ onSymbol: { take: TAKE_KEYS[found[1]], count: Number(found[2]) } })],
    /* 12-16 23:51 망령 「이런건 구현 못해?」(판정 단추가 없던 23장): [fast] 판정 능력(행동을 안 씀) · 자동 성공(맞대결 · 원 투 펀치) · 난이도가 카드대로인 사건(해석된 현실 · 유물 발굴). */
    [/^신속$/, () => ({ fast: true })],
    /* 12-22 답을 찾아서: 성공해도 늘 하던 결과(내 장소 단서 1)를 넣지 않는다 — 「성공하면 …」이 대신한다. */
    [/^늘 하는 결과 없음$/, () => ({ noOutcome: true })],
    [/^자동 성공$/, () => ({ autoSuccess: true })],
    [/^난이도 (손으로|가장 높은 장막)$/, (found) => ({ difficulty: found[1] })],
    /* 12-22 미끼 던지기 · 오닉스 오망성: 이어진 장소의 적도(「만」이면 그 적만) 고를 수 있는 전투 · 회피. */
    [/^대상 이어진 곳(까지|만)$/, (found) => ({ reach: found[1] })],
    /* 12-23 비전 마법식 [흉물] · 혼령 그물 [유령]: 그 특성의 적만 고를 수 있는 전투 · 회피. */
    /* 12-23 카운터 펀치 · 정비공의 렌치 · 티르트라의 송곳니: 때릴 수 있는 적을 「적 고르기」와 같은 말로 좁힌다. */
    [
      new RegExp('^대상 (내 장소|이어진 곳까지|어디든|이어진 곳)' + FOE_TAIL + '$'),
      (found) => ({ aim: Object.assign({ reach: found[1] }, foeFilter(found, 2)) }),
    ],
    [/^대상 특성 (\S+)$/, (found) => ({ onlyTrait: found[1] })],
    /* 12-19 아르카트의 칼날: 이 카드의 토큰(자원) 1개마다 +1, 성공하면 토큰을 최대 n 덜어 그만큼 피해를 더. */
    [/^보정 토큰마다 \+1$/, () => ({ perToken: true })],
    [/^성공하면 토큰 최대 (\d+) 덜어 추가 피해$/, (found) => ({ tokenExtra: Number(found[1]) })],
  ];

  /* 「올리면: …」의 조각: 그 판정 종류에서 성공했을 때 더 넣는 양(추가 피해 = 전투 · 추가 단서 = 조사)과 「성공하면 <일>」. */
  const TEST_KIND_KEYS = { 조사: 'investigate', 전투: 'fight', 회피: 'evade' };
  const COMMIT_EXTRA = { 피해: 'fight', 단서: 'investigate' };

  /* 12-17 08:19 망령 「자동화 할만한건 하자」: 「차이 n 이상이면 …」(n 이상 차로 성공하면 — 무자비한 일격 · 추론 · 용맹 · 제압 · 기회주의자)는 margin 으로. */
  const COMMIT_MARGIN = /^차이 (\d+) 이상이면 (.+)$/;

  /* 12-17 10:03 망령 「해봐 그럼」(지도력 · 「분부대로」 · 문밖으로): 「실패하면 …」은 판정에 실패했을 때, 「올릴 때 …」는 올린 그 자리에서 한다. 그 밖은 성공했을 때. */
  const COMMIT_WHEN = [
    [/^실패하면 /, 'fail'],
    [/^올릴 때 /, 'onCommit'],
    [/^성공하면 /, 'success'],
    /* 12-22 「판정이 끝나면」(기기묘묘 · 비의적 수단): 성공이든 실패든. */
    [/^끝나면 /, 'after'],
  ];

  /* 「아이콘: …」의 조건 글 → { kind: 'test' | 'at' | 'per' | 'equal', … }. 못 읽으면 null(그 줄은 아이콘을 안 더한다). */
  const ICON_CONDITIONS = [
    [
      /^판정 (기본 )?((?:전투|조사|회피)(?:\|(?:전투|조사|회피))*)$/,
      (found) => ({ kind: 'test', basic: Boolean(found[1]), tests: found[2].split('|').map((word) => ACT_KINDS[word]) }),
    ],
    [/^(.+) (이상|이하) (\d+)$/, (found) => ({ kind: 'at', count: found[1], more: found[2] === '이상', value: Number(found[3]) })],
    [
      /^(.+) (\d+)마다( 올림)?(?: 최대 (\d+))?$/,
      (found) => ({ kind: 'per', count: found[1], unit: Number(found[2]), up: Boolean(found[3]), max: Number(found[4]) || 0 }),
    ],
    [/^(.+)만큼(?: 최대 (\d+))?$/, (found) => ({ kind: 'per', count: found[1], unit: 1, up: false, max: Number(found[2]) || 0 })],
  ];

  const COMMIT_WORDS = { '내 판정': { kind: 'mine' }, '올린 카드 없음': { kind: 'alone' } };

  function commitCondition(text) {
    return COMMIT_WORDS[text] || iconCondition(text) || { kind: 'unknown', text };
  }

  function iconCondition(text) {
    const hit = ICON_CONDITIONS.map(([pattern, make]) => [text.match(pattern), make]).find(([found]) => found);
    return hit ? hit[1](hit[0]) : null;
  }

  function commitPart(into, part) {
    const extra = part.match(/^추가 (피해|단서) \+(\d+)$/);
    if (extra) {
      into.extra[COMMIT_EXTRA[extra[1]]] = Number(extra[2]);
      return;
    }
    const [head, list] = COMMIT_WHEN.find(([pattern]) => pattern.test(part)) || [/^/, 'success'];
    const effect = parseEffect(part.replace(head, ''));
    (list === 'after' ? ['success', 'fail'] : [list]).forEach((name) => into[name].push(effect));
  }

  /* 「예: 결말 R2; 알림 …」 → { label, does } (일이 없는 답은 does 가 빈 글). */
  function branchOption(text) {
    const at = text.indexOf(': ');
    return at < 0 ? { label: text.trim(), does: '' } : { label: text.slice(0, at), does: text.slice(at + 2) };
  }

  function parseCommit(text) {
    const commit = { extra: {}, success: [], fail: [], onCommit: [], margin: [] };
    text.split('; ').forEach((part) => {
      const margin = part.match(COMMIT_MARGIN);
      if (!margin) {
        commitPart(commit, part);
        return;
      }
      const at = Number(margin[1]);
      let entry = commit.margin.find((item) => item.at === at);
      if (!entry) {
        entry = { at, extra: {}, success: [], fail: [], onCommit: [] };
        commit.margin.push(entry);
      }
      commitPart(entry, margin[2]);
    });
    return commit;
  }

  function actPart(text) {
    for (const [pattern, build] of ACT_PARTS) {
      const found = text.match(pattern);
      if (found) {
        return build(found);
      }
    }
    return null;
  }

  function parseAct(label, text) {
    const act = {
      label,
      kind: '',
      skill: '',
      addSkill: '',
      mod: 0,
      shroud: 0,
      extra: 0,
      onSymbol: null,
      fast: false,
      autoSuccess: false,
      noOutcome: false,
      difficulty: '',
      reach: '',
      onlyTrait: '',
      perToken: false,
      tokenExtra: 0,
      effects: [],
    };
    text.split('; ').forEach((part) => {
      const known = actPart(part);
      if (known) {
        Object.assign(act, known);
      } else {
        act.effects.push(...repeated(part));
      }
    });
    return act;
  }

  /* 12-19 「만약 …」의 조건 · 「판정 … X = …」의 셈: 꼴 → 값. 못 읽으면 { kind: 'unknown' }(조건은 늘 아님 · 셈은 X 그대로). */
  const IF_CONDS = [
    /* 12-22 「A 이고 B」(참조 카드의 「준비된 이방인을 공격하는 판정이면」) — 다른 꼴보다 먼저 나눠 읽는다. */
    [/^(.+?) 이고 (.+)$/, (found) => ({ kind: 'both', conds: [found[1], found[2]].map((text) => readTable(IF_CONDS, text)), want: true })],
    [/^특성 적 (있음|없음) (.+)$/, (found) => ({ kind: 'traitEnemy', want: found[1] === '있음', trait: found[2] })],
    [/^교전 안 한 특성 적 (있음|없음) (.+)$/, (found) => ({ kind: 'freeTraitEnemy', want: found[1] === '있음', trait: found[2] })],
    [/^적 (있음|없음)$/, (found) => ({ kind: 'enemy', want: found[1] === '있음' })],
    [/^이름 적 (있음|없음) (\S+)$/, (found) => ({ kind: 'namedEnemy', want: found[1] === '있음', codes: found[2].split('|') })],
    [/^장소 단서 (있음|없음)$/, (found) => ({ kind: 'placeClues', want: found[1] === '있음' })],
    [/^단서 (있음|없음)$/, (found) => ({ kind: 'clues', want: found[1] === '있음' })],
    [/^내 장소 특성 (.+)$/, (found) => ({ kind: 'hereTrait', want: true, trait: found[1] })],
    [/^특성 장소 (있음|없음) (.+)$/, (found) => ({ kind: 'traitPlace', want: found[1] === '있음', trait: found[2] })],
    [/^공포 (\d+) 이상$/, (found) => ({ kind: 'horrorAtLeast', want: true, count: Number(found[1]) })],
    [/^남은 정신력 없음$/, () => ({ kind: 'noSanity', want: true })],
    [/^남은 체력 또는 정신력 (\d+) 이하$/, (found) => ({ kind: 'lowEither', want: true, count: Number(found[1]) })],
    [/^손에 (있음|없음) (\S+)$/, (found) => ({ kind: 'handCard', want: found[1] === '있음', codes: found[2].split('|') })],
    [/^손 (있음|없음)$/, (found) => ({ kind: 'hand', want: found[1] === '있음' })],
    [/^자원 (있음|없음)$/, (found) => ({ kind: 'resources', want: found[1] === '있음' })],
    [/^판 파멸 (있음|없음)$/, (found) => ({ kind: 'doomInPlay', want: found[1] === '있음' })],
    [/^범람 장소 조사자 (있음|없음)$/, (found) => ({ kind: 'floodSeats', want: found[1] === '있음' })],
    [/^탑승물에 탐$/, () => ({ kind: 'riding', want: true })],
    [/^파멸 없는 적 있음( 정예 빼고)?$/, (found) => ({ kind: 'noDoomEnemy', want: true, notElite: Boolean(found[1]) })],
    [/^같은 장소 특성 적 있음 (.+)$/, (found) => ({ kind: 'hereTraitEnemy', want: true, trait: found[1] })],
    [/^범람 올릴 장소 있음$/, () => ({ kind: 'floodable', want: true })],
    [/^주요사건 ([\d|]+)$/, (found) => ({ kind: 'agendaStage', want: true, stages: found[1].split('|').map(Number) })],
  ].concat(MORE_IF_CONDS);
  /* 「늘 …」 줄의 조각: 수치(+n( 인원)( 셈 X( n마다)( 최대 m))) · 값이 X 인 칸(= 셈 X) · 키워드 · 규칙. */
  const ALWAYS_STATS = Object.assign(
    { 전투: 'fight', 회피: 'evade', 체력: 'health', 피해: 'damage', 공포: 'horror', 장막: 'shroud' },
    { 의지: 'willpower', 지식: 'intellect', 힘: 'combat', 민첩: 'agility' },
  );
  const ALWAYS_PARTS = SEAT_RULE_PARTS.concat([
    [
      /^(\S+) ([+-]\d+)( 인원)?(?: 셈 (.+?)(?: (\d+)마다)?(?: 최대 (\d+))?)?$/,
      (found) => ({
        stat: ALWAYS_STATS[found[1]],
        by: Number(found[2]),
        per: Boolean(found[3]),
        count: found[4] || '',
        every: Number(found[5]) || 1,
        most: found[6] ? Number(found[6]) : Infinity,
      }),
    ],
    [
      /^(\S+) = 셈 (.+?)(?: 최소 (\d+))?(?: 아니면 (\d+))?$/,
      (found) => ({
        stat: ALWAYS_STATS[found[1]],
        set: true,
        count: found[2],
        least: Number(found[3]) || 0,
        lone: found[4] ? Number(found[4]) : null,
      }),
    ],
    [/^받는 피해 (-\d+)$/, (found) => ({ stat: 'taken', by: Number(found[1]), per: false, count: '', every: 1, most: Infinity })],
    [/^키워드 (냉담|사냥꾼|보복|경계|거대|끈질김|달아남)( 잃음)?$/, (found) => ({ word: found[1], lose: Boolean(found[2]) })],
    /* 12-22 대참사의 조짐: 모든 적이 순찰을 얻는다 · 다른 카드의 파멸은 더하지 않고 뺀다. */
    [new RegExp('^순찰 (' + PLACE_RULES + ')$'), (found) => ({ rule: '순찰', patrol: { goal: '곳', rules: placeRules(found[1]) } })],
    [/^(다른 파멸 빼기|피해 안 받음|공격 안 함|회피 안 됨|소진 안 됨|쓰러지지 않음|단서 못 찾음)$/, (found) => ({ rule: found[1] })],
  ]);

  function alwaysPart(text) {
    const [pattern, read] = ALWAYS_PARTS.find(([one]) => one.test(text)) || [];
    const part = pattern ? read(text.match(pattern)) : {};
    return part.stat || part.word || part.rule ? part : { bad: text };
  }

  const DIFFICULTY_COUNTS = [
    /* 「판정 의지 X = 5 - 해독 5마다 최대 4」(가라앉은 도시 — 고대 제단). */
    [
      /^(\d+) - 해독 (\d+)마다 최대 (\d+)$/,
      (found) => ({ kind: 'glyphsOff', base: Number(found[1]), each: Number(found[2]), most: Number(found[3]) }),
    ],
    [/^판 파멸$/, () => ({ kind: 'doom' })],
    [/^셈 (.+)$/, (found) => ({ kind: 'word', word: found[1] })],
    [/^특성 장소 수 (.+?)(?: 최대 (\d+))?$/, (found) => ({ kind: 'places', trait: found[1], max: Number(found[2] || 0) })],
    [/^특성 적 (전투|회피) 최고 (.+)$/, (found) => ({ kind: 'topEnemy', stat: found[1] === '전투' ? 'fight' : 'evade', trait: found[2] })],
    [/^가까운 특성 적 (전투|회피) (.+)$/, (found) => ({ kind: 'nearEnemy', stat: found[1] === '전투' ? 'fight' : 'evade', trait: found[2] })],
    [/^장소 장막( 인쇄)?$/, (found) => ({ kind: 'shroud', printed: Boolean(found[1]) })],
    [/^경보$/, () => ({ kind: 'alarm' })],
    [/^손 장수$/, () => ({ kind: 'hand' })],
    [/^공포$/, () => ({ kind: 'horror' })],
    [/^주요목적 단계 \+1$/, () => ({ kind: 'actStage' })],
    /* 12-20 수정 기둥 「1 + 승점 더미의 복수 점수」. */
    [/^승점 복수 \+1$/, () => ({ kind: 'vengeance' })],
  ];

  function readTable(table, text) {
    for (const [pattern, build] of table) {
      const found = text.match(pattern);
      if (found) {
        return Object.assign({ text }, build(found));
      }
    }
    return { kind: 'unknown', text };
  }

  function parseEffect(text) {
    for (const [pattern, op, build] of EFFECTS) {
      const found = text.match(pattern);
      if (found) {
        return Object.assign({ op }, build(found));
      }
    }
    return { op: 'unknown', text };
  }

  /* 「<일> ×n」은 그 일을 n번. 12-22: 「결정: A | B ×2」 · 「수 X 고르기 …: 판정 보정 +X ×2」처럼 앞에 머리말이 있으면 ×n 은 안쪽 일의 것(전에는 통째로 n번이라 같은 것을 두 번 물었다). */
  function repeated(text) {
    if (unwrapped(text) !== text) {
      return parseLinked(text);
    }
    const found = !/^[^{}]+: /.test(text) && text.match(/^(.+) ×(\d+)$/);
    return found ? Array.from({ length: Number(found[2]) }, () => parseEffect(found[1])) : [parseEffect(text)];
  }

  /* 「폭로 고르기」의 선택지 하나: { text(적힌 그대로 — 단추 글), manual(손으로), all(조사자마다), effects } */
  const OPTION_MANUAL = '손으로';
  const OPTION_ALL = '모두: ';

  /* 12-14 뒷면 고르기: 「대표: 」 = 대표 조사자가 받는다, 「결말 R1」 = 그 결말로 간다(일은 없다 — 탁자가 결말을 적어 둔다). */
  const OPTION_LEAD = '대표: ';
  const OPTION_RESOLUTION = /^결말 R(\d+)$/;

  function parseOption(text) {
    const all = text.startsWith(OPTION_ALL);
    const lead = text.startsWith(OPTION_LEAD);
    const manual = text === OPTION_MANUAL;
    const resolution = OPTION_RESOLUTION.exec(text);
    const does = text.slice(all ? OPTION_ALL.length : lead ? OPTION_LEAD.length : 0);
    return { text, manual, all, lead, resolution: resolution ? Number(resolution[1]) : 0, effects: manual || resolution ? [] : parseEffects(does) };
  }

  /* 「실패하면 고르기」의 선택지 하나: 보이는 글은 적힌 그대로, 일은 ` 그리고 ` 로 나눠 읽는다. */
  /* 12-20 치명적인 신기루: 앞에 「라벨」을 달면 보이는 글은 라벨(「살아 있음」 · 「지워짐」), 일은 그 뒤. */
  function failOption(text) {
    const labeled = /^「([^」]+)」 (.+)$/.exec(text);
    const does = labeled ? labeled[2] : text;
    return Object.assign(parseOption(linkedParts(unwrapped(does)).join('; ')), { text: labeled ? labeled[1] : text });
  }

  /* 12-22 망령 「남긴것 자동화 해」(저주의 타래 · 자취를 쫓아서): 고르는 일 안에 또 고르는 일이 들 때 { … } 로 묶는다 — 묶인 안의 구분 글자는 가르지 않는다. */
  function splitOut(text, mark) {
    const parts = [''];
    let depth = 0;
    for (let at = 0; at < text.length; at += 1) {
      if (!depth && text.startsWith(mark, at)) {
        parts.push('');
        at += mark.length - 1;
      } else {
        depth += { '{': 1, '}': -1 }[text[at]] || 0;
        parts[parts.length - 1] += text[at];
      }
    }
    return parts;
  }

  /* 통째로 묶인 글이면 바깥 { } 를 벗긴다. */
  function unwrapped(text) {
    const whole = text.startsWith('{') && text.endsWith('}') && splitOut(text.slice(1), '}').indexOf('') === 1;
    return whole ? text.slice(1, -1) : text;
  }

  /* 「조건 …; 조건 …; 」 머리말 → 조건들(게임 끝 줄). */
  function leadConds(text) {
    return (text.match(/조건 [^;]+/g) || []).map((part) => readTable(IF_CONDS, part.slice(3)));
  }

  function parseEffects(text) {
    return splitOut(text, '; ').flatMap(repeated);
  }

  /* 12-22 「{수 X 고르기 …: 토큰 -X 그리고 판정 보정 +X}」: 고른 수(X)를 쓰는 뒤의 일은 앞의 「수 X · 셈 X」와 한 덩어리 — 전에는 갈라져서 X 가 안 들어갔다. */
  function gluedByX(parts) {
    const asks = parts.findIndex((part) => /^(수 X 고르기|셈 X) /.test(part));
    const last = parts.reduce((found, part, at) => (part.includes('X') ? at : found), -1);
    return asks < 0 || last <= asks ? parts : parts.slice(0, asks).concat(parts.slice(asks, last + 1).join(' 그리고 '), parts.slice(last + 1));
  }

  /* 12-22 10:50 망령 「차례대로 전부」(맹습 · 올가미): 「{가까운 적 …: 고른 적 준비 그리고 고른 적 나와 교전}」 — 고른 적 · 자산에 하는 뒤의 일은 고르는 일과 한 덩어리. */
  function gluedByPick(parts) {
    const picks = parts.findIndex((part) => /^(?!만약 |결정|고른 )[^{}:]*(고르기|골라|가까운|모두|마다)[^{}:]*: /.test(part));
    const last = parts.reduce((found, part, at) => (/^고른 /.test(part) ? at : found), -1);
    return picks < 0 || last <= picks ? parts : parts.slice(0, picks).concat(parts.slice(picks, last + 1).join(' 그리고 '), parts.slice(last + 1));
  }

  /* 이어 붙인 일들을 가르되, 앞에서 고른 수 · 고른 것을 쓰는 뒤의 일은 떼지 않는다. */
  function linkedParts(text) {
    return gluedByPick(gluedByX(splitOut(text, ' 그리고 ')));
  }

  /* 「성공하면 · 실패하면」 뒤의 일들 — 「 그리고 」로 이은 것. */
  function parseLinked(text) {
    const inner = unwrapped(text);
    /* { 결정: A 그리고 B | C } 는 묶인 통째가 한 일(선택지 안의 「 그리고 」는 그 선택지의 것). */
    return inner !== text && /^(결정|만약)/.test(inner) ? repeated(inner) : linkedParts(inner).flatMap(repeated);
  }

  /* 구문 표: [꼴(정규식), 종류, 읽은 값을 만드는 함수, 본보기 [이름, 줄]]. 새 구문은 여기에 줄을 더한다 — 다른 곳에서 줄을 따로 뜯어 읽지 않는다.
     본보기는 카드에 적을 수 있는 구문에만 단다(커스텀 카드 편집기가 그 줄을 단추로 보여 준다 — cardGuide). EFFECTS 의 넷째 칸도 같은 본보기. */
  /* 고대 표식 「X = <셈>( <대상>)( ×n)」: 셈 이름은 room/state ELDER_COUNTS 의 열쇠(띄어쓰기가 든 이름이 있어 아는 이름부터 맞춘다). */
  /* 12-22 「손에 있는 동안: …」: 막는 것(blocks) · 손 크기(hand) · 능력치(stat). */
  function heldRule(text) {
    const [, word, by] = text.match(/^(.+?) ?([+-]\d+)?$/);
    return {
      blocks: by ? '' : word,
      stat: STAT_KEYS[word] || '',
      hand: word === '손 크기' ? Number(by) : 0,
      cost: word === '비용' ? Number(by) : 0,
      by: Number(by || 0),
    };
  }

  const ELDER_COUNT_NAMES = [
    '내 장소 단서',
    '내 장소 적',
    '소진된 적',
    '특성 자산',
    '판정 토큰',
    '손 카드',
    '주머니',
    '덱 위 비용',
    '공포',
    '피해',
    '자원',
  ];

  /* 「기록 판단」의 확인: 「<갈림>#<값>+<갈림>#<값>」 → [{ what, want }], 「<답>=…|<답>=…」 → [{ answer, checks }]. 답 없이 갈림 하나면 예 · 아니요. */
  function judgeChecks(text) {
    return text.split('+').map((one) => ({ what: one.split('#')[0], want: one.split('#')[1] }));
  }

  function judgeRows(text) {
    const rows = text.includes('=') ? text.split('|') : ['예', '아니요'].map((answer) => answer + '=' + text + '#' + answer);
    return rows.map((row) => {
      const at = row.lastIndexOf('=');
      return { answer: row.slice(0, at), checks: judgeChecks(row.slice(at + 1)) };
    });
  }

  function elderCountOf(found) {
    const body = found[1];
    const name = ELDER_COUNT_NAMES.find((word) => body === word || body.startsWith(word + ' '));
    return { count: name || body, arg: name ? body.slice(name.length).trim() : '', per: Number(found[2] || 1), known: Boolean(name) };
  }

