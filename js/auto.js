/* 자동화 구문 DB 읽기. data/auto.json 은 tools/build_auto.py 가 TTS 모드(SCED)의 자료에서 만들고, 손으로 보탠 줄은 tools/auto_manual.json 에 둔다.
   12-09 망령 「카드 중에 자동화 스크립트들 있는 거 … 구문 DB 에 넣어둬. 마찬가지로 시나리오 자동화도 기본 DB 에서 작업해」:
   카드 · 시나리오의 자동화는 코드에 박지 않고 구문 줄(한 줄 = 한 가지 일)로 DB 에 둔다. 탁자(room/)는 이 줄을 읽어 움직이고, 카드 DB · 시나리오 DB 는 그대로 보여 준다.
   커스텀 카드 · 오리지널 시나리오는 문서의 auto 칸(줄 목록)에 같은 꼴로 적으면 된다. */
MKH.auto = (function () {
  let db = { assets: { chaos: {} }, cards: {}, scen: {} };
  const DIFFICULTY_WORDS = { easy: '쉬움', standard: '보통', hard: '어려움', expert: '전문가' };
  const SIDE_WORDS = { front: '앞', back: '뒤' };
  /* 구문 표: [꼴(정규식), 종류, 읽은 값을 만드는 함수]. 새 구문은 여기에 줄을 더한다 — 다른 곳에서 줄을 따로 뜯어 읽지 않는다. */
  const SYNTAX = [
    [/^사용: (\S+) 조사자당 (\d+)$/, 'uses', (found) => ({ type: found[1], perInvestigator: Number(found[2]) })],
    [/^사용: (\S+) (\d+)$/, 'uses', (found) => ({ type: found[1], count: Number(found[2]) })],
    [/^고대 표식: (X|[+-]?\d+)$/, 'elderSign', (found) => ({ modifier: number(found[1]) })],
    [/^손 크기: ([+-]?\d+)$/, 'handSize', (found) => ({ by: Number(found[1]) })],
    [/^영구$/, 'permanent', () => ({})],
    [/^시작: 플레이 영역$/, 'startsInPlay', () => ({})],
    [/^시작: 손$/, 'startsInHand', () => ({})],
    [/^주머니 (\S+): (.+)$/, 'bag', (found) => ({ difficulty: found[1], tokens: found[2].split(' ') })],
    [/^토큰 (앞|뒤) (\S+): (X|[+-]?\d+)$/, 'token', (found) => ({ side: found[1], token: found[2], modifier: number(found[3]) })],
    [/^시작 적: (\S+) 인원-1 @ (.+)$/, 'startEnemies', (found) => ({ code: found[1], places: found[2].split('|') })],
    [/^스크립트: (.+)$/, 'script', (found) => ({ name: found[1] })],
  ];

  /* 「X」(글에서 세어야 하는 값)는 null 로 — 탁자가 손으로 보정하라고 알린다. */
  function number(text) {
    return text === 'X' ? null : Number(text);
  }

  async function load() {
    const response = await fetch(MKH.config.base + 'data/auto.json');
    if (response.ok) {
      db = await response.json();
    }
  }

  function parse(line) {
    for (const [pattern, kind, build] of SYNTAX) {
      const found = line.match(pattern);
      if (found) {
        return Object.assign({ kind, line }, build(found));
      }
    }
    return { kind: 'unknown', line };
  }

  /* 카드(또는 시나리오 참조 카드)의 구문 줄: 기본 DB 의 것 + 커스텀 문서의 auto 칸. */
  function linesOf(bucket, code) {
    const custom = (MKH.data.card(code) || {}).auto || [];
    return (db[bucket][code] || []).concat(custom);
  }

  function effects(bucket, code, kind) {
    return linesOf(bucket, code)
      .map(parse)
      .filter((effect) => effect.kind === kind);
  }

  /* 자산이 들어올 때 얹는 토큰 수(사용 횟수). investigators = 조사자 수. */
  function startingUses(code, investigators) {
    return effects('cards', code, 'uses').reduce((sum, use) => sum + (use.count || use.perInvestigator * investigators), 0);
  }

  function has(code, kind) {
    return effects('cards', code, kind).length > 0;
  }

  /* 조사자의 고대 표식 보정: 숫자, 글에서 세어야 하면 null, 자료가 없으면 undefined. */
  function elderSign(code) {
    const [effect] = effects('cards', code, 'elderSign');
    return effect ? effect.modifier : undefined;
  }

  function bag(referenceCode, difficulty) {
    const found = effects('scen', referenceCode, 'bag').find((effect) => effect.difficulty === DIFFICULTY_WORDS[difficulty]);
    return found ? found.tokens.slice() : null;
  }

  /* 시나리오 기호 토큰의 보정: 숫자, 세어야 하면 null, 자료가 없으면 undefined. side = 'front'(쉬움 · 보통) | 'back'(어려움 · 전문가) */
  function tokenModifier(referenceCode, side, token) {
    const found = effects('scen', referenceCode, 'token').find((effect) => effect.side === SIDE_WORDS[side] && effect.token === token);
    return found ? found.modifier : undefined;
  }

  function scenario(referenceCode, kind) {
    return effects('scen', referenceCode, kind);
  }

  return { load, parse, linesOf, startingUses, has, elderSign, bag, tokenModifier, scenario, assets: () => db.assets };
})();
