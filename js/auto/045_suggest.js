  /* ── 조각 045_suggest.js — 카드 글에서 자동화 줄을 추천하기(커스텀 조사자 · 커스텀 카드) ── */
  /* ── 조사자 구문 추천 ──
     12-16 23:42 망령 「커스텀 조사자도 자동화 구문이나 추천기로 기본적인건 넣어볼 수 있게?」: 한국어 능력 글 · 고대 표식 칸에서 꼴이 정해진 것만 줄로 추천한다
     (공식 조사자를 영어 원문에서 읽는 tools/build_auto.py investigator_lines · elder_lines 와 같은 꼴). 추천은 넣기 전에 사람이 본다 — 못 읽은 능력은 추천하지 않는다.
     12-19 20:00 망령 「능력 구문 더 다양하게, 추천기도 더 정비」 · 「엘더 사인 효과도 … 커스텀 조사자들도 추천기」: 하는 일 · 때 · 비용 표를 넓히고, 늘 붙는 것(행동 · 칸 · 손 크기 ·
     시작 자원 · 능력치 · 토큰 무르기)과 고대 표식의 셈 · 자동 성공 · 공개 · 성공하면 · 「~해도 됩니다」 단추를 읽는다. 못 읽은 문장은 화면에 따로 보여 준다(suggestDetail). */
  const SUGGEST_SKILLS = { willpower: '의지', intellect: '지식', combat: '힘', agility: '민첩' };
  const SUGGEST_HARM = { 피해: '피해', 공포: '공포' };
  /* 하는 일: [꼴, (found) => [일들, 단추 이름]] — 위에서부터 처음 맞는 것. 「마다」 · 「대신」 · 조건(「~라면」)이 든 글은 읽지 않는다(suggestDoes). */
  const SUGGEST_DOES = [
    [/단서를 (\d)개 발견/, (found) => [['단서 발견 ' + found[1]], '단서 ' + found[1] + '개 발견']],
    [
      /카드를 (\d)장 뽑고,? 자원을 (\d)개 획득/,
      (found) => [['카드 뽑기 ' + found[1], '자원 +' + found[2]], '카드 ' + found[1] + '장 뽑기 · 자원 ' + found[2] + ' 얻기'],
    ],
    [/자원을 (\d)개 획득/, (found) => [['자원 +' + found[1]], '자원 ' + found[1] + ' 얻기']],
    [/카드를 (\d)장 뽑/, (found) => [['카드 뽑기 ' + found[1]], '카드 ' + found[1] + '장 뽑기']],
    [/적 하나에게 피해를 (\d) 줍/, (found) => [['적 피해 ' + found[1]], '같은 장소 적에게 피해 ' + found[1]]],
    [/\[bless\] 토큰 1개와 \[curse\] 토큰 1개를 추가/, () => [['주머니 +bless', '주머니 +curse'], '축복 · 저주 넣기']],
    [/\[(bless|curse)\] 토큰을 1개 추가/, (found) => [['주머니 +' + found[1]], (found[1] === 'bless' ? '축복' : '저주') + ' 넣기']],
    [
      /조사자 한 명(?: 또는 \[\[조력자\]\] 자산 하나)?(?:의|에게서) (피해|공포)를 (\d) 회복/,
      (found) => [['치유 ' + SUGGEST_HARM[found[1]] + ' ' + found[2]], '같은 장소 조사자 ' + found[1] + ' ' + found[2] + ' 회복'],
    ],
    [/피해 (\d)(?:과|와) 공포 (\d)(?:을|를) 회복/, (found) => [['피해 -' + found[1], '공포 -' + found[2]], '피해 · 공포 회복']],
    [/(피해|공포)를 (\d) 회복/, (found) => [[found[1] + ' -' + found[2]], found[1] + ' ' + found[2] + ' 회복']],
    [/이어진 장소(?: 한 곳)?(?:으)?로 이동/, () => [['이어진 장소로 이동'], '이어진 장소로 이동']],
    [/덱 맨 위 카드 (\d)장 중에서 .*찾아(?:서)? 뽑/, (found) => [['덱 검색 ' + found[1]], '덱 위 ' + found[1] + '장에서 찾기']],
    [/덱에서 .*찾아(?:서)? (?:뽑|손으로)/, () => [['덱 검색 모두'], '덱에서 찾기']],
    [/추가로 행동(?:을)? (?:하나를 |1번 )?더 (?:수행)?해도 됩니다|행동을 1번 추가로/, () => [['행동 +1'], '추가 행동']],
  ];
  const SUGGEST_NOT_READ = /마다|대신|라면|다면|경우|선택합니다|선택해서|중 하나|자동 실패|[가-힣]면,/;
  /* 하는 일 꼴에 맞고 남은 글이 이 말들뿐일 때만 읽는다(「자산 하나를 손으로 가져오고 카드를 1장 뽑습니다」의 뒤쪽만 읽어 버리지 않게). */
  const SUGGEST_FILLER =
    /당신(?:은|이|의)|자신(?:이|의|은)|(?:당신이 )?위치한 장소(?:에 있는|에서|의)|혼돈 주머니에|이번 차례에|즉시|추가로|[습읍]니다|(?:아|어|해|시켜)?도 됩니다|시킵니다|합니다|니다|[\s,.!]/g;
  /* 고르는 창이 뜨는 일 — 고대 표식이면 저절로 하지 않고 판정 띠 단추로. */
  const SUGGEST_ASKS = /^(?:덱 검색|적 피해|치유|이어진 장소로 이동)/;

  function doesWhole(text) {
    for (const [pattern, build] of SUGGEST_DOES) {
      const found = text.match(pattern);
      if (found && !/[가-힣]/.test(text.replace(found[0], '').replace(SUGGEST_FILLER, ''))) {
        return build(found);
      }
    }
    return null;
  }
  /* 반응이 언제 터지는지(판정 띠에 띄울 때 — 구문 「때 …」). 차이가 붙은 것을 먼저 본다. */
  const SUGGEST_WHEN = [
    [/(?:차이 (\d) 이상으로|(\d) 이상 높은 차이로) 조사(?:하는 데|에) 성공한 후/, (found) => '조사 성공 차이 ' + (found[1] || found[2]) + '+'],
    [
      /(?:차이 (\d) 이상으로|(\d) 이상 높은 차이로) (?:적 하나를 )?회피(?:하는 데|에) 성공한 후/,
      (found) => '회피 성공 차이 ' + (found[1] || found[2]) + '+',
    ],
    [/(?:차이 (\d) 이상으로|(\d) 이상 높은 차이로) (?:능력 )?테스트에 성공한 후/, (found) => '판정 성공 차이 ' + (found[1] || found[2]) + '+'],
    [/적을? 하나(?:를)? 쓰러뜨린 후/, '적 쓰러뜨림'],
    [/^(?!.*차이).*조사(?:하는 데|에) 성공한 후/, '조사 성공'],
    [/^(?!.*차이).*회피(?:하는 데|에) 성공한 후/, '회피 성공'],
    [/^(?!.*차이).*(?:능력 )?테스트에 성공한 후/, '판정 성공'],
    [/(?:능력 )?테스트에 실패한 후/, '판정 실패'],
    [/카드를 1장 (?:소모|올린)한? 후/, '카드 1장 올림'],
    [/\[(skull|cultist|tablet|elder_thing|elder_sign|auto_fail|bless|curse)\] 토큰을 공개한 후/, (found) => '토큰 ' + found[1]],
  ];
  const SUGGEST_LIMITS = [
    [/라운드 ?당 (?:1|한) ?번/, '라운드 1회'],
    [/차례 ?당 (?:1|한) ?번/, '차례 1회'],
    [/단계 ?당 (?:1|한) ?번/, '단계 1회'],
    [/(테스트|판정) ?당 (?:1|한) ?번/, '판정 1회'],
    [/게임 ?당 (?:1|한) ?번/, '게임 1회'],
  ];
  /* 카드에 얹는 토큰을 부르는 말(카드 글 → 구문). */
  const SUGGEST_USES = { 탄약: '탄약', 충전: '충전', 비밀: '비밀', 소모품: '보급품', 보급품: '보급품', 공물: '공물', 자원: '자원' };
  const tokenCost = (name, count) => [name + ' ' + count, [count === '1' ? '필요 토큰 > 0' : '필요 토큰 >= ' + count, '토큰 -' + count]];

  /* 능력의 비용(콜론 앞): [꼴, (found) => [이름에 붙일 말, 먼저 하는 일들, 나중에 하는 일들]]. 여기 없는 비용이 있으면 읽지 않는다. */
  const SUGGEST_COSTS = [
    [/자원을 (\d)개(?:를)? 소비/, (found) => ['자원 ' + found[1], ['필요 자원 ' + found[1], '자원 -' + found[1]]]],
    [/단서를 (\d)개(?:를)? 소비/, (found) => ['단서 ' + found[1], ['필요 단서 ' + found[1], '단서 -' + found[1]]]],
    [/(탄약|충전|비밀|소모품|보급품|공물)(?:을|를) (\d)(?:발|회|개)(?:을|를)? 소비/, (found) => tokenCost(SUGGEST_USES[found[1]], found[2])],
    /* 12-23 시험 방 「설화 결계」: 제 이름을 붙인 토큰(「냉기를 1개 소비합니다」)도 — 탁자는 카드에 얹힌 토큰이면 이름을 가리지 않는다. */
    [/^([가-힣]+)(?:을|를) (\d)(?:발|회|개)(?:을|를)? 소비/, (found) => tokenCost(found[1], found[2])],
    [/^‘[^’]+’(?:을|를) 소진/, () => ['소진', ['필요 준비됨', '소진']]],
    [/^‘[^’]+’(?:을|를) 버립/, () => ['이 카드 버리기', [], ['이 카드 버리기']]],
    [/(피해|공포)를 (\d) 받/, (found) => [found[1] + ' ' + found[2], [found[1] + ' +' + found[2]]]],
    [
      /손에서 (?:카드를 (\d)장|카드 (\d)장을)(?: 선택해)? 버립/,
      (found) => [
        '손 카드 ' + (found[1] || found[2]) + '장',
        ['필요 손 ' + (found[1] || found[2]), '손 ' + (found[1] || found[2]) + '장 골라 버리기'],
      ],
    ],
  ];
  /* 태그 없는 늘 붙는 문장: [꼴, (found) => 줄]. */
  const SUGGEST_CONSTANT = [
    [
      /추가로 행동(?:을)? (?:하나를 |1번 )?더 (?:수행)?해도 됩니다\.? ?단, 이 추가 행동은/,
      () => '단추 추가 행동 — 카드 글의 그 일에만 (라운드 1회): 행동 +1',
    ],
    [
      /차례 ?(?:동안|도중),? 당신은 (?:추가로 행동(?:을)? 1번 더|행동을 (?:1번|한 번) 추가로) (?:수행)?(?:해도 됩니다|할 수 있습니다)\.?$/,
      () => '행동: +1',
    ],
    [/(손|마법|액세서리|신체|조력자|타로|머리) 슬롯이 (\d)칸 (?:추가|더)/, (found) => '칸: ' + found[1] + ' +' + found[2]],
    [/(?:최대 )?손 (?:카드 )?(?:한도|크기)(?:가|를)? (\d)장? (?:늘|증가|추가|더)/, (found) => '손 크기: +' + found[1]],
    [/(?:게임|시나리오)(?:을|를)? 시작할 때,? 자원을 (\d)개 (?:추가로|더)/, (found) => '시작 자원: +' + found[1]],
    /* 공식 글은 「+1 [지식]」, 손으로 적는 글은 「[지식] +1」 — 둘 다 읽는다. */
    [
      /^(?:당신은 )?(?:당신이 )?(조사|전투|회피)(?:하는 동안|할 때|하는 중)?,? (?:당신은 )?(?:\[(\w+)\] ?\+(\d)|\+(\d) ?\[(\w+)\])(?:을|를)? 얻습니다\.?$/,
      (found) => '능력치: ' + SUGGEST_SKILLS[found[2] || found[5]] + ' +' + (found[3] || found[4]) + ' ' + found[1] + ' 중',
    ],
    [
      /^당신은 (?:\[(\w+)\] ?\+(\d)|\+(\d) ?\[(\w+)\])(?:을|를)? 얻습니다\.?$/,
      (found) => '능력치: ' + SUGGEST_SKILLS[found[1] || found[4]] + ' +' + (found[2] || found[3]),
    ],
    [/^당신에게 (손|마법|액세서리|신체|조력자|타로|머리) 슬롯이 (\d)칸 추가됩니다\.?$/, (found) => '칸: ' + found[1] + ' +' + found[2]],
    [
      /^(?:\[reaction\] )?게임을 시작할 때, ‘[^’]+’(?:이|가) 당신의 시작 카드에 있다면: 이 카드를 플레이 영역에 둡니다\.?$/,
      () => '시작 손에 있으면 내기',
    ],
    [
      /^당신이 위치한 장소에 있는 다른 조사자(?: 또는 \[\[조력자\]\] 자산)?(?:가|이) 받는 피해 (?:그리고\/또는|또는|그리고) 공포를 ‘[^’]+’에 할당해도 됩니다\.?$/,
      () => '대신 받기: 같은 장소',
    ],
    [/^매 라운드 시작에, (?:이 .+(?:을|를) 보충합니다|이 카드에 놓인 .+ 되도록 보충합니다)\.?$/, () => '강제 라운드 시작: 토큰 보충 모두'],
    [/^당신은 정리 단계(?:마다|에) 추가로 자원을 (\d)개 획득합니다\.?$/, (found) => '정비 자원: +' + found[1]],
    [/^당신이 손에 들 수 있는 카드 장수(?: 제한)?(?:이|가) (\d)(?:장|만큼)? ?늘어납니다\.?$/, (found) => '손 크기: +' + found[1]],
    [/혼돈 토큰을 공개할 때.*(?:취소|무르).*새로운? 혼돈 토큰을 공개/, () => '다시 뽑기: 아무거나'],
  ];
  const SUGGEST_ABILITY = /^\[(reaction|fast|free|action)\]\s*(?:\[action\]\s*)*(.*?)[:：]\s*(.+)$/;

  function firstMatch(table, text) {
    for (const [pattern, build] of table) {
      const found = text.match(pattern);
      if (found) {
        return typeof build === 'function' ? build(found) : build;
      }
    }
    return null;
  }

  /* 하는 일 글 → [일들, 이름] — 「~고, ~」로 이은 일은 차례로 읽고, 하나라도 못 읽으면 null. */
  function suggestDoes(text) {
    const body = String(text)
      .replace(/<[^>]+>/g, '')
      .replace(/\((?:라운드|차례|단계|테스트|판정|게임)[^)]*\)/g, '')
      .trim();
    if (!body || SUGGEST_NOT_READ.test(body)) {
      return null;
    }
    const whole = doesWhole(body);
    if (whole) {
      return whole;
    }
    const parts = body.split(/(?:하고|고),?\s+(?:그런 다음,?\s*)?|\.\s*(?:그런 다음,?\s*)?/).filter((part) => part.trim());
    const read = parts.map(doesWhole);
    return parts.length > 1 && read.every(Boolean) ? [read.flatMap((item) => item[0]), read.map((item) => item[1]).join(' · ')] : null;
  }

  const SUGGEST_TIMING = /^당신의 차례 ?(?:도중|동안)(?:에)?$/;

  /* 콜론 앞의 글을 비용으로: { paid(읽힌 비용들), lost(못 읽은 조각이 있나) }. */
  function readCosts(trigger, skipTiming) {
    const parts = trigger
      .split(/[,，]\s*|\s*그리고\s*|하고\s+/)
      .map((part) => part.trim())
      .filter((part) => part && !(skipTiming && SUGGEST_TIMING.test(part)));
    const read = parts.map((part) => firstMatch(SUGGEST_COSTS, part));
    return { paid: read.filter(Boolean), lost: read.some((cost) => !cost) };
  }

  const SPENDS = /소비|버립|소진|제거합니다|받습니다/;
  /* 신속 능력이 내 판정에서만 뜻이 있는 글: 「당신은 이번 능력 테스트에서 +1 [지식]을 얻습니다」. */
  const SUGGEST_TEST_MOD = /^당신은 이번 (?:능력 )?테스트에서 \+(\d) ?(?:\[(\w+)\]|능력값)(?:을|를)? 얻습니다\.?$/;

  function abilitySteps(text) {
    const mod = text
      .replace(/\([^)]*\)/g, '')
      .trim()
      .match(SUGGEST_TEST_MOD);
    if (!mod) {
      return suggestDoes(text);
    }
    const need = mod[2] ? '필요 판정 ' + SUGGEST_SKILLS[mod[2]] : '필요 내 판정';
    return [['판정 보정 +' + mod[1]], mod[2] ? SUGGEST_SKILLS[mod[2]] + ' +' + mod[1] : '이 판정 +' + mod[1], [need]];
  }

  /* 능력 한 줄 → 추천 줄(못 읽으면 ''). 이름과 괄호는 조합 칸(js/autoblocks.js)이 짓는 꼴과 같게 — 「이름 (행동 1 · 비용 · 한도)」. */
  function suggestAbility(line) {
    const constant = firstMatch(SUGGEST_CONSTANT, line);
    if (constant) {
      return constant;
    }
    const found = line.match(SUGGEST_ABILITY);
    const made = found && (/^‘[^’]+’(?:을|를) 버립니다\.?$/.test(found[3]) ? [['이 카드 버리기'], '이 카드 버리기'] : abilitySteps(found[3]));
    if (!made) {
      return '';
    }
    const reaction = found[1] === 'reaction';
    const actions = found[1] === 'action' ? (line.match(/\[action\]/g) || []).length : 0;
    const trigger = found[2].trim();
    const { paid, lost } = readCosts(trigger, !reaction);
    if (lost && (!reaction || (SPENDS.test(trigger) && !paid.length))) {
      return '';
    }
    const when = reaction ? firstMatch(SUGGEST_WHEN, trigger) || '' : '';
    const steps = (when ? ['때 ' + when] : []).concat(
      actions ? ['행동 -' + actions] : [],
      made[2] || [],
      paid.flatMap((cost) => cost[1]),
      made[0],
      paid.flatMap((cost) => cost[2] || []),
    );
    const tags = [actions ? '행동 ' + actions : ''].concat(
      paid.map((cost) => cost[0]),
      firstMatch(SUGGEST_LIMITS, found[3]) || '',
    );
    return '단추 ' + (reaction ? '반응 — ' : '') + made[1] + parens(tags) + ': ' + steps.join('; ');
  }

  function parens(tags) {
    const shown = tags.filter(Boolean);
    return shown.length ? ' (' + shown.join(' · ') + ')' : '';
  }

  /* 고대 표식의 「…마다 +n」 셈: [꼴, (found) => 셈 이름]. 셈 이름은 탁자의 ELDER_COUNTS 와 같은 말. */
  const SUGGEST_ELDER_EACH = [
    [/위치한 장소에 있는 단서/, () => '내 장소 단서'],
    [/위치한 장소에 있는 적/, () => '내 장소 적'],
    [/소진(?:된| 상태인) 적/, () => '소진된 적'],
    [/조종하는 \[\[(.+?)\]\](?: 자산| 카드)/, (found) => '특성 자산 ' + traitEnglish(found[1])],
    [/공개된 \[(bless|curse)\] 토큰/, (found) => '판정 토큰 ' + found[1]],
    [/주머니에 있는 \[(bless|curse)\] 토큰/, (found) => '주머니 ' + found[1]],
    [/손에 있는 카드/, () => '손 카드'],
    [/가진 공포|공포마다/, () => '공포'],
    [/가진 피해|피해마다/, () => '피해'],
    [/가진 자원|자원마다/, () => '자원'],
  ];

  /* 한국어 특성 → 영어 특성(탁자는 영어 특성으로 센다). 목록에 없으면 받은 글 그대로. */
  function traitEnglish(korean) {
    const list = MKH.data && MKH.data.traits ? MKH.data.traits() : [];
    const found = list.find((item) => item.ko === korean);
    return found ? found.en : korean;
  }

  /* 고대 표식 칸 → [{ line, from }] 와 못 읽은 문장. 첫 문장이 보정(「+1.」 · 「… 마다 +1」), 나머지는 문장마다. */
  function suggestElderDetail(elder) {
    const sentences = String(elder || '')
      .replace(/<[^>]+>/g, '')
      .replace(/^\[elder_sign\]\s*(?:효과)?\s*[:：]?\s*/, '')
      .split(/(?<=\.)\s+/)
      .map((sentence) => sentence.trim())
      .filter(Boolean);
    const items = [];
    const unread = [];
    const first = sentences[0] || '';
    const fixed = first.match(/^([+-]?\d+)\.?$/);
    const each = first.match(/^(.+?)마다 \+(\d)\.?$/);
    if (fixed) {
      items.push({ line: '고대 표식: ' + (Number(fixed[1]) > 0 ? '+' : '') + Number(fixed[1]), from: first });
    } else if (each) {
      const count = firstMatch(SUGGEST_ELDER_EACH, each[1]);
      items.push({ line: count ? '고대 표식: X = ' + count + (each[2] === '1' ? '' : ' ×' + each[2]) : '고대 표식: X', from: first });
    } else if (/^\+X\.?$/.test(first)) {
      items.push({ line: '고대 표식: X', from: first });
    } else if (first) {
      sentences.unshift('');
    }
    sentences.slice(1).forEach((sentence, index) => {
      const after = /^(?:그런 다음|그렇게 한다면|그 후)/.test(sentence);
      const line = after && unread.includes(sentences[index]) ? '' : suggestElderSentence(sentence);
      if (line) {
        items.push({ line, from: sentence });
      } else if (!/덱을 섞습니다/.test(sentence)) {
        unread.push(sentence);
      }
    });
    return { items, unread };
  }

  /* 고대 표식의 둘째 문장부터: 자동 성공 · 성공하면 · 「~해도 됩니다」(판정 띠 단추) · 그 밖(뽑자마자). */
  function suggestElderSentence(sentence) {
    const named = sentence.match(/^‘(.+?)’(?:이|가) 플레이 상태라면,? (?:\+\d+ 대신 )?(?:당신은 )?자동 성공합니다\.?$/);
    if (named) {
      return '고대 표식 자동 성공: 플레이 중 ' + named[1];
    }
    if (/^(?:당신이 )?위치한 장소에 소진(?:된| 상태인) 적이 있다면,? (?:그 대신 )?(?:당신은 )?자동 성공합니다\.?$/.test(sentence)) {
      return '고대 표식 자동 성공: 내 장소 소진된 적';
    }
    if (/^(?:당신은 )?자동 성공합니다\.?$/.test(sentence)) {
      return '고대 표식 자동 성공';
    }
    const success = sentence.match(/^성공하면,? (.+)$/);
    if (success) {
      const made = !/도 됩니다/.test(success[1]) && suggestDoes(success[1]);
      return made ? '고대 표식 성공하면: ' + made[0].join('; ') : '';
    }
    const made = suggestDoes(sentence.replace(/^(?:그런 다음|이번 (?:능력 )?테스트가 끝난 후),?\s*/, '').replace(/^당신은\s*/, ''));
    if (!made) {
      return '';
    }
    const asks = /도 됩니다/.test(sentence) || made[0].some((step) => SUGGEST_ASKS.test(step));
    return asks ? '단추 고대 표식 — ' + made[1] + ': 때 토큰 elder_sign; ' + made[0].join('; ') : '고대 표식 공개: ' + made[0].join('; ');
  }

  /* 이름만 다르고 하는 일이 같은 줄은 같은 줄로 본다(전에 넣은 줄 · 이름을 고친 줄을 다시 추천하지 않게). */
  function meaning(line) {
    return JSON.stringify(parse(renamed(line)), (key, value) => (key === 'label' || key === 'line' ? undefined : value));
  }

  /* 기호 단추를 안 쓰고 「+1 의지」라고 글로 적어도 읽게 기호 표기로 바꿔 읽는다. */
  const SKILL_MARKS = Object.fromEntries(Object.entries(SUGGEST_SKILLS).map(([mark, word]) => [word, `[${mark}]`]));

  const textLines = (text) =>
    String(text || '')
      .replace(/<[^>]+>/g, '')
      .replace(/(\+\d) ?(의지|지식|힘|민첩)(?=[을를과와,])/g, (whole, value, word) => value + ' ' + SKILL_MARKS[word])
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

  /* 추천 줄과 못 읽은 글을 화면에 줄 꼴로: 이미 적힌 줄 · 사람이 치워 둔 글(done)은 뺀다. */
  function freshOnly({ items, unread }, have, done) {
    const seen = new Set(have.map(meaning));
    const left = (text) => !done.includes(text);
    const texts = [...new Set(items.map((item) => item.from).concat(unread))];
    return {
      items: items.filter((item) => left(item.from) && !seen.has(meaning(item.line)) && seen.add(meaning(item.line))),
      unread: [...new Set(unread)].filter(left),
      skipped: texts.filter((text) => !left(text)),
    };
  }

  /* 조사자 문서(능력 글 · 고대 표식 칸)에서 추천 줄과 못 읽은 문장. */
  function suggestInvestigator(doc) {
    const items = [];
    const unread = [];
    textLines(doc.ability).forEach((line) => {
      const made = suggestAbility(line);
      if (made) {
        items.push({ line: made, from: line });
      } else {
        unread.push(line);
      }
    });
    const elder = suggestElderDetail(doc.elder);
    return freshOnly({ items: items.concat(elder.items), unread: unread.concat(elder.unread) }, doc.auto || [], doc.autoDone || []);
  }

  /* ── 카드 글(12-23 17:48 망령 「구문 추천기 / 버튼 있는지」 — 커스텀 카드에는 추천기가 없었다) ──
     공식 한국어 카드 글의 꼴로 읽는다. 문장마다 읽고, 못 읽은 문장은 그대로 보여 준다. */
  /* 탁자가 이미 카드 자료 · 글에서 아는 것이나 사람이 보는 덱 규칙 — 추천도 「못 읽은 글」도 아니다. */
  const CARD_QUIET =
    /^(?:신속|특별|연구됨|협상|이동|교전|무수한|맞춤형|강화된|대체물|시작물|위험|급증|숨김|비전투|덱 구성 시에만 구매 가능|이 행동은 틈새 공격을 유발하지 않습니다|당신의 덱을 섞습니다|당신의 차례(?: 동안)?에만 플레이할 수 있습니다|이 카드를 플레이하는 것은 틈새 공격을 유발하지 않습니다|직접적이지 않은 .* 할당되어야 합니다|(?:장소|자산|적|라운드|게임)당 .*(?:한정|최대 \d번|최대 \d장)|(?:덱|조사자)\s?당 .*한정|플레이 상태인 .*한정|.* 전용|(?:능력 )?테스트당 최대 \d장 소모할 수 있습니다|결속\(.*\)|\(.*\))\.?$/;
  const CARD_USES = /^사용(?: 횟수)?\s?\((\S+) (\d+)(?:발|회|개)?\)\.?$/;
  const CARD_EMPTY = /^‘[^’]+’에 더 이상 .+(?:이|가) 없(?:으면|다면), 이 카드를 버립니다\.?$|^‘[^’]+’에 .+(?:이|가) 없다면, 이 카드를 버립니다\.?$/;

  const sentencesOf = (text) =>
    text
      .split(/(?<=[.)])\s+(?=[^(])/)
      .map((sentence) => sentence.trim())
      .filter(Boolean);

  /* 전투 · 조사 · 회피의 뒤 문장 → 꾸밈들. */
  const ACT_SENTENCES = [
    [
      /^이번 (?:공격|조사|회피|회피 시도|능력 테스트)(?:은|는|에서) \[\w+\] 대신 \[(\w+)\] ?(?:을|를) 사용합니다/,
      (found) => ['능력 ' + SUGGEST_SKILLS[found[1]]],
    ],
    [
      /^당신은 이번 (?:공격|조사|회피|회피 시도|능력 테스트)에서 \+(\d) ?(?:\[\w+\]|능력값) ?(?:을|를)? 얻고,? \+(\d) 피해를 줍니다/,
      (found) => ['보정 +' + found[1], '추가 피해 +' + found[2]],
    ],
    [/^당신은 이번 (?:공격|조사|회피|회피 시도|능력 테스트)에서 \+(\d) ?(?:\[\w+\]|능력값) ?(?:을|를)? 얻습니다/, (found) => ['보정 +' + found[1]]],
    [
      /^당신의 기본 \[(\w+)\] 능력을 (\d+)(?:으로|로) 바꿔 (?:공격|조사|회피)합니다/,
      (found) => [`연 뒤 기본값 ${SUGGEST_SKILLS[found[1]]} = ${found[2]} 판정`],
    ],
    [/^(?:이번 공격은|그리고) (?:추가로 )?\+(\d) 피해를 (?:더 )?줍니다/, (found) => ['추가 피해 +' + found[1]]],
    /* 장막값을 낮추는 것과 능력값을 올리는 것은 같은 차이라 보정으로 적는다(공식 카드의 줄도 이렇게 — 손전등). */
    [/^이번 조사에서 당신이 위치한 장소는 [-–](\d) 장막값을 얻습니다/, (found) => ['보정 +' + found[1]]],
    [
      /^(?:(?:공격|회피|테스트)에 )?성공하면,? (?:그|(?:방금 )?(?:회피|공격)한) 적에게 피해를 (\d) 줍니다/,
      (found) => ['성공하면 판정한 적 피해 ' + found[1]],
    ],
    [/^성공하면,? (?:이 카드|‘[^’]+’)(?:을|를) 버립니다/, () => ['성공하면 이 카드 버리기']],
    [/^성공하면,? (?:이|당신이 위치한) 장소에서 추가로 단서를 (\d)개 더 발견합니다/, (found) => ['추가 단서 +' + found[1]]],
    [
      /^이번 (?:공격|조사|회피|회피 시도|능력 테스트)에서 (?:당신의 )?(?:\[\w+\]|능력값)에 (?:당신의 )?\[(\w+)\](?: 값)?(?:을|를) (?:추가합니다|더합니다)/,
      (found) => ['능력 더하기 ' + SUGGEST_SKILLS[found[1]]],
    ],
    [
      /^이번 (?:공격|조사|회피|회피 시도)(?:에서| 동안) \[skull\], \[cultist\], \[tablet\], \[elder_thing\], \[auto_fail\] (?:기호|토큰)(?:가|이) 공개되면, (피해|공포)를 (\d) 받습니다/,
      (found) => ['기호면 ' + found[1] + ' +' + found[2]],
    ],
  ];
  const ACT_START = /^(전투|조사|회피)(?:\(\[(\w+)\](?: 또는 \[\w+\])*\))?\.?$/;
  const ACT_OWN = { 전투: 'combat', 조사: 'intellect', 회피: 'agility' };

  function actSentence(sentence) {
    const known = firstMatch(ACT_SENTENCES, sentence);
    if (known) {
      return known;
    }
    const success = sentence.match(/^성공하면,? (?:당신은 )?(.+)$/);
    const made = success && suggestDoes(success[1]);
    return made ? made[0].map((one) => '성공하면 ' + one) : null;
  }

  /* 문장들 → 「행동 전투 (탄약 1): …」. 첫 문장이 전투 · 조사 · 회피가 아니면 null. 못 읽은 문장은 lost 로. */
  function suggestAct(sentences, paid = []) {
    const start = (sentences[0] || '').match(ACT_START);
    if (!start) {
      return null;
    }
    const lost = [];
    const parts = start[2] && start[2] !== ACT_OWN[start[1]] ? ['능력 ' + SUGGEST_SKILLS[start[2]]] : [];
    sentences.slice(1).forEach((sentence) => {
      const read = CARD_QUIET.test(sentence) ? [] : actSentence(sentence);
      (read || lost).push(...(read ? [] : [sentence]));
      parts.push(...(read || []));
    });
    const steps = [start[1]].concat(
      paid.flatMap((cost) => cost[1]),
      parts,
      paid.flatMap((cost) => cost[2] || []),
    );
    return { line: '행동 ' + start[1] + parens(paid.map((cost) => cost[0])) + ': ' + steps.join('; '), lost };
  }

  /* 자산 · 약점의 글 한 줄. into = { items, unread }. */
  function suggestCardLine(line, into) {
    const keep = (made, from) => into.items.push({ line: made, from });
    const whole = suggestAbility(line);
    if (whole) {
      keep(whole, line);
      return;
    }
    const act = line.match(/^\[(?:action|fast|free)\]\s*(.*?)[:：]\s*((?:전투|조사|회피).*)$/);
    if (act) {
      const { paid, lost } = readCosts(act[1].trim(), true);
      const made = !lost && suggestAct(sentencesOf(act[2]), paid);
      if (made) {
        keep(made.line + (/^\[action\]/.test(line) ? '' : '; 신속'), line);
        into.unread.push(...made.lost);
        return;
      }
    }
    const forced = suggestForced(line) || suggestReveal(line);
    if (forced) {
      forced.lines.forEach((made) => keep(made, line));
      into.unread.push(...forced.lost);
      return;
    }
    if (/^\[|^강제|^폭로/.test(line)) {
      into.unread.push(line);
      return;
    }
    sentencesOf(line).forEach((sentence) => suggestCardSentence(sentence, into));
  }

  function suggestCardSentence(sentence, into) {
    const uses = sentence.match(CARD_USES);
    const constant = firstMatch(SUGGEST_CONSTANT, sentence);
    const line = uses
      ? '사용: ' + (SUGGEST_USES[uses[1]] || uses[1]) + ' ' + uses[2]
      : /^영속\.?$/.test(sentence)
        ? '영구'
        : CARD_EMPTY.test(sentence)
          ? '강제 이 카드 토큰 떨어짐 뒤: 이 카드 버리기'
          : constant;
    if (line) {
      into.items.push({ line, from: sentence });
    } else if (!CARD_QUIET.test(sentence)) {
      into.unread.push(sentence);
    }
  }

  /* 「강제 - 당신의 차례가 끝날 때: …」. */
  const FORCED_TIMES = [
    [/^당신의 차례가 끝날 때$|^당신의 차례 끝에$/, '차례 끝'],
    [/^당신의 차례가 시작될 때$|^당신의 차례 시작(?: 시|에)$/, '차례 시작'],
    [/^당신이 (피해|공포)를 받은 후$/, (found) => found[1] + ' 뒤'],
    [/^(?:매 )?라운드가 끝날 때$/, '라운드 끝'],
    [/^(?:매 )?라운드(?:가 시작될 때| 시작에)$/, '라운드 시작'],
  ];

  function suggestForced(line) {
    const found = line.match(/^강제\s*[-–—:]\s*(.+?)[:：,]\s*(.+)$/);
    const time = found && firstMatch(FORCED_TIMES, found[1]);
    const does = time && (takeSteps(found[2]) || (suggestDoes(found[2]) || [])[0]);
    return does ? { lines: ['강제 ' + time + ': ' + does.join('; ')], lost: [] } : null;
  }

  /* 「공포를 1 받습니다」처럼 나에게 오는 나쁜 일. */
  const TAKE_SENTENCES = [
    [/^(?:당신은 )?피해 (\d)(?:과|와) 공포 (\d)(?:을|를) 받습니다\.?$/, (found) => ['피해 +' + found[1], '공포 +' + found[2]]],
    [/^(?:당신은 )?(피해|공포)를 (\d) 받습니다\.?$/, (found) => [found[1] + ' +' + found[2]]],
    [/^(?:당신은 )?직접적인 (피해|공포)를 (\d) 받습니다\.?$/, (found) => ['직접 ' + found[1] + ' ' + found[2]]],
    [/^(?:당신은 )?자원을 (\d)개 잃습니다\.?$/, (found) => ['자원 -' + found[1]]],
    [/^(?:당신은 )?행동을 (?:1번|한 번) 잃습니다\.?$/, () => ['행동 -1']],
    [/^당신의 손에서 무작위로 카드를 (\d)장 버립니다\.?$/, (found) => ['손 무작위 버리기 ' + found[1]]],
    [/^현재 주요사건에 파멸을 (\d)개 놓습니다\.?$/, (found) => ['파멸 +' + found[1]]],
  ];
  const takeSteps = (text) => firstMatch(TAKE_SENTENCES, text.trim());

  /* 「폭로 - …」: 위협 영역 · 판정과 실패 · 나쁜 일. */
  const REVEAL_SENTENCES = [
    [/위협 영역에 (?:둡니다|추가합니다|놓습니다)\.?$/, () => ['위협 영역에']],
    [/^\[(\w+)\] ?\((\d)\)(?:을|를)? 테스트합니다\.?$/, (found) => ['판정 ' + SUGGEST_SKILLS[found[1]] + ' ' + found[2]]],
    [
      /^실패하면,? (?:당신은 )?난이도(?:에서|보다) 모자란 (?:차이|만큼).*(피해|공포)를 1씩 받습니다\.?$/,
      (found) => ['실패하면 모자란 만큼 ' + found[1]],
    ],
    [/^실패하면,? (?:당신은 )?(피해|공포)를 (\d) 받습니다\.?$/, (found) => ['실패하면 ' + found[1] + ' +' + found[2]]],
  ];

  function suggestReveal(line) {
    const found = line.match(/^폭로\s*[-–—:]\s*(.+)$/);
    if (!found) {
      return null;
    }
    const steps = [];
    const lost = [];
    sentencesOf(found[1]).forEach((sentence) => {
      const read = firstMatch(REVEAL_SENTENCES, sentence) || takeSteps(sentence);
      (read ? steps : lost).push(...(read || [sentence]));
    });
    return steps.length ? { lines: ['폭로: ' + steps.join('; ')], lost } : null;
  }

  /* 이벤트에만 있는 문장. */
  const PLAY_SENTENCES = [
    [/^당신이 위치한 장소에 부착합니다\.?$/, () => ['내 장소에 붙이기']],
    [/^그 공격을 취소합니다\.?$/, () => ['공격 취소']],
    [/^그 카드의 폭로 효과를 취소합니다\.?$/, () => ['폭로 취소']],
    [/^‘[^’]+’(?:을|를) 게임에서 제거합니다\.?$/, () => ['이 카드 게임에서 빼기']],
  ];
  const playSteps = (sentence) => firstMatch(PLAY_SENTENCES, sentence) || takeSteps(sentence) || (suggestDoes(sentence) || [])[0];

  /* 이벤트: 전투 · 조사 · 회피로 시작하면 그 판정, 아니면 문장마다 「내면」의 일로. */
  function suggestEvent(text, into) {
    const sentences = textLines(text)
      .flatMap(sentencesOf)
      .filter((sentence) => !CARD_QUIET.test(sentence));
    const at = sentences.findIndex((sentence) => ACT_START.test(sentence));
    if (at >= 0) {
      const made = suggestAct(sentences.slice(at));
      into.items.push({ line: made.line, from: sentences.slice(at).join(' ') });
      into.unread.push(...sentences.slice(0, at), ...made.lost);
      return;
    }
    const read = sentences.map((sentence) => [sentence, playSteps(sentence.replace(/^그런 다음,?\s*/, ''))]);
    const known = read.filter(([, steps]) => steps);
    if (known.length) {
      into.items.push({ line: '내면: ' + known.flatMap(([, steps]) => steps).join('; '), from: known.map(([sentence]) => sentence).join(' ') });
    }
    into.unread.push(...read.filter(([, steps]) => !steps).map(([sentence]) => sentence));
  }

  /* 능력 카드: 성공하면 · n 이상 차로 성공하면 · 공격/조사면 더. */
  const COMMIT_SENTENCES = [
    [
      /^난이도(?:를 넘어선 차이 |보다 )(\d) 이상(?:으로| 높은 차이로) (?:능력 테스트에 )?성공하면,? (?:이 테스트가 끝난 후 )?‘[^’]+’(?: 카드)?(?:을|를) 버리는 대신 당신의 손으로 가져옵니다\.?$/,
      (found) => ['차이 ' + found[1] + ' 이상이면 이 카드 손으로'],
    ],
    [
      /^‘[^’]+’(?:이|가) 능력 테스트에 소모된 후, 능력 테스트를 수행하는 조사자는 자원을 (\d)개 획득합니다\.?$/,
      (found) => ['올릴 때 자원 +' + found[1]],
    ],
    [/^이번 (?:능력 )?테스트(?:가|에) 실패하면, 해당 조사자는 자원을 (\d)개 잃습니다\.?$/, (found) => ['실패하면 자원 -' + found[1]]],
    [
      /^이번 (?:능력 )?테스트(?:가|에) 성공하(?:면|고) 그것이 공격이라면,? 이번 공격은 \+(\d) 피해를 줍니다\.?$/,
      (found) => ['추가 피해 +' + found[1]],
    ],
    [
      /^이번 (?:능력 )?테스트(?:가|에) 성공하(?:면|고) 그것이 장소 조사라면,? 그 장소에서 추가로 단서를 (\d)개 더 발견합니다\.?$/,
      (found) => ['추가 단서 +' + found[1]],
    ],
    [/^이번 (?:능력 )?테스트가 공격이었으며 성공했다면,? 이번 공격은 \+(\d) 피해를 줍니다\.?$/, (found) => ['추가 피해 +' + found[1]]],
    [
      /^이번 (?:능력 )?테스트가 장소 조사였으며 성공했다면,? 그 장소에서 추가로 단서를 (\d)개 더 발견합니다\.?$/,
      (found) => ['추가 단서 +' + found[1]],
    ],
  ];

  function commitSentence(sentence) {
    const extra = firstMatch(COMMIT_SENTENCES, sentence);
    if (extra) {
      return extra;
    }
    const found = sentence.match(
      /^(?:이번 (?:능력 )?테스트(?:가|에) |난이도(?:를 넘어선|보다) .*?(\d) 이상(?:으로| 높은 차이로)? ?(?:능력 테스트에 )?)(성공|실패)하면,? (?:당신은 )?(.+)$/,
    );
    const made = found && suggestDoes(found[3]);
    if (!made) {
      return null;
    }
    const head = found[1] ? '차이 ' + found[1] + ' 이상이면 ' : found[2] + '하면 ';
    return made[0].map((step) => head + step);
  }

  /* 「올리면:」이 아니라 제 줄로 적는 문장. */
  const SKILL_LINES = [
    [/^당신이 수행하는 능력 테스트에(?:서)?만 소모할 수 있습니다\.?$/, '올리기 조건: 내 판정'],
    [/^이 카드 외에 다른 카드가 1장도 소모되지 않은 능력 테스트에만 소모할 수 있습니다\.?$/, '올리기 조건: 올린 카드 없음'],
    [/^이 능력 아이콘은 당신의 능력값에 더하는 대신 뺍니다\.?$/, '아이콘 빼기'],
  ];
  const SKILL_QUIET = /^당신은 ‘[^’]+’(?:을|를) 아무 종류의 능력 테스트에 소모해도 됩니다\.?$/;

  function suggestSkill(text, into) {
    const sentences = textLines(text)
      .flatMap(sentencesOf)
      .filter((sentence) => !CARD_QUIET.test(sentence) && !SKILL_QUIET.test(sentence));
    sentences.forEach((sentence) => {
      const line = firstMatch(SKILL_LINES, sentence);
      if (line) {
        into.items.push({ line, from: sentence });
      }
    });
    const read = sentences.filter((sentence) => !firstMatch(SKILL_LINES, sentence)).map((sentence) => [sentence, commitSentence(sentence)]);
    const known = read.filter(([, steps]) => steps);
    if (known.length) {
      into.items.push({ line: '올리면: ' + known.flatMap(([, steps]) => steps).join('; '), from: known.map(([sentence]) => sentence).join(' ') });
    }
    into.unread.push(...read.filter(([, steps]) => !steps).map(([sentence]) => sentence));
  }

  /* 커스텀 카드의 추천 줄과 못 읽은 글. */
  function suggestCard(card) {
    const into = { items: [], unread: [] };
    if (card.type_code === 'event') {
      suggestEvent(card.text, into);
    } else if (card.type_code === 'skill') {
      suggestSkill(card.text, into);
    } else {
      textLines(card.text).forEach((line) => suggestCardLine(line, into));
    }
    return freshOnly(into, card.auto || [], card.autoDone || []);
  }

  /* 못 읽은 글에서도 알 수 있는 것(종류 · 때 · 행동 수 · 한도) — 조합 칸을 그만큼 채워서 연다. */
  function suggestHint(text) {
    const tag = (text.match(/^\[(reaction|fast|free|action)\]/) || [])[1];
    const [trigger] = text.replace(/^\[\w+\]\s*/, '').split(/[:：]/);
    return {
      tag: tag === 'free' ? 'fast' : tag || (/^강제/.test(text) ? 'forced' : /^폭로/.test(text) ? 'reveal' : ''),
      when: tag === 'reaction' ? firstMatch(SUGGEST_WHEN, trigger) || '' : '',
      forced: firstMatch(FORCED_TIMES, trigger.replace(/^강제\s*[-–—]\s*/, '')) || '',
      actions: (text.match(/\[action\]/g) || []).length,
      limit: firstMatch(SUGGEST_LIMITS, text) || '',
    };
  }
