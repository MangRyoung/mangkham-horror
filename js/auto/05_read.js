  /* ── 조각 05_read.js — 카드 · 시나리오 구문을 읽어 주는 함수들 ── */
  /* 혼돈 토큰을 봉인하는 카드: { tokens(봉인할 수 있는 것, null 이면 아무거나), except(안 되는 것), max(0 이면 제한 없음) }. 아니면 null. */
  function seal(code) {
    return effects('cards', code, 'seal')[0] || null;
  }

  /* 그 카드의 단추들: [{ label, effects }] */
  function buttons(code) {
    return effects('cards', code, 'button');
  }

  /* 장소에 들어온 조사자에게 거는 일들(구문 「들어오면: …」). 없으면 빈 배열. */
  /* 장소에 드나드는 문: [{ side('들어' | '나'), open, shut, text, effects }]. */
  function gates(code) {
    return effects('cards', code, 'gate');
  }

  function onEnter(code) {
    return effects('cards', code, 'onEnter').flatMap((line) => line.effects);
  }

  /* 장소를 공개할 때 하는 세팅 일들(구문 「공개하면: …」). */
  function onReveal(code) {
    return effects('cards', code, 'onReveal').flatMap((line) => sceneSteps(line.does));
  }

  /* 주요사건 · 목적을 넘길 때 그 카드 뒷면이 하는 세팅 일들(구문 「넘기면: …」). */
  /* 넘기면 갈림: [{ question, options: [{ label, does }] }] */
  function flipBranches(code) {
    return effects('cards', code, 'flipBranch').map((line) => ({ question: line.question, options: line.options }));
  }

  /* 그 물음의 답마다 언제 맞나(줄 「갈림 판단: …」): [[[일 앞 조건만 든 빈 일](「또는」으로 여럿) | '그밖']] — 물음마다 하나, 늘 묻는 물음이면 빈 목록. */
  function flipJudges(code) {
    const whenOf = (text) =>
      text === '그밖' ? text : text.split(' 또는 ').map((one) => sceneStep((one === '늘' ? '' : one + ' ') + '알림: ' + code));
    return effects('cards', code, 'flipJudge').map((line) => (line.whens[0] === '물음' ? [] : line.whens.map(whenOf)));
  }

  function storySteps(code) {
    return effects('cards', code, 'story').flatMap((line) => line.steps);
  }

  function commitRules(code) {
    return effects('cards', code, 'commitRule').flatMap((line) => line.parts);
  }

  /* 12-19: 올릴 때 더 치르는 비용({ from: 자원|충전, max }) · 쓴 만큼 붙는 아이콘 — 없으면 null / 빈 목록. */
  function commitSpend(code) {
    return effects('cards', code, 'commitSpend')[0] || null;
  }

  /* 올린 카드의 봉인({ max, except, good, effects }) — 없으면 null. */
  function commitSeal(code) {
    return effects('cards', code, 'commitSeal')[0] || null;
  }

  function spentIcons(code) {
    return effects('cards', code, 'spentIcons').flatMap((line) => line.icons);
  }

  /* 12-19 외부 신들의 전쟁 · 프로페시아 프로파나 · 비용 깎기 · 정신분석의 줄 읽기. */
  function faction(code) {
    const [line] = effects('cards', code, 'faction');
    return line ? line.name : '';
  }

  function doomFixed(code) {
    const [line] = effects('cards', code, 'doomFixed');
    return line ? line.count : 0;
  }

  /* 영면에 들지 못한 망자: 「게임에 조사자가 하나뿐이면 파멸 한도 +1」. */
  function doomAlone(code) {
    return effects('cards', code, 'doomAlone').reduce((sum, line) => sum + line.count, 0);
  }

  function givenConceal(code) {
    return effects('cards', code, 'givenConceal');
  }

  /* 「그림자 속 장소」(흔적도 없이 · 열쇠 의회 — room/state 0770_umbra). */
  function umbraForced(code, spot) {
    return effects('cards', code, 'umbraForced')
      .filter((line) => line.spot === spot)
      .flatMap((line) => line.effects);
  }

  function umbraConceal(code) {
    return effects('cards', code, 'umbraConceal').reduce((sum, line) => sum + line.count, 0);
  }

  const umbraRule = (code) => effects('cards', code, 'umbraRule')[0] || null;
  const decoyShield = (code) => effects('cards', code, 'decoyShield').length > 0;
  const umbraBars = (code) => effects('cards', code, 'umbraBar').map((line) => line.trait);

  function traitKeywords(code) {
    return effects('cards', code, 'traitKeyword');
  }

  const victoryZero = (code) => effects('cards', code, 'victoryZero');
  /* 「When you would draw the top card of the encounter deck: Instead …」 */
  const drawInstead = (code) => effects('cards', code, 'drawInstead').flatMap((line) => line.effects);

  function traitHurtAdvance(code) {
    return effects('cards', code, 'traitHurtAdvance').map((line) => line.trait);
  }

  function factionHunts(code) {
    return effects('cards', code, 'factionHunts').map((line) => line.name);
  }

  function locusStats(code) {
    return effects('cards', code, 'locusStat');
  }

  function standingCuts(code) {
    return effects('cards', code, 'standingCut');
  }

  function playsForOther(code) {
    return effects('cards', code, 'playForOther');
  }

  function forOthers(code) {
    return effects('cards', code, 'forOthers').length > 0;
  }

  function doomEcho(code) {
    return effects('cards', code, 'doomEcho').length > 0;
  }

  function searchRule(code, kind) {
    return effects('cards', code, kind)[0] || null;
  }

  function spawnKeys(code) {
    return effects('cards', code, 'spawnKey').reduce((sum, line) => sum + line.count, 0);
  }

  function iconRules(code) {
    return effects('cards', code, 'iconRule').filter((line) => line.cond);
  }

  function enemyFlipLines(code) {
    return effects('cards', code, 'onFlipEnemy');
  }

  function assistIcons(code) {
    return effects('cards', code, 'assistIcons').flatMap((line) => line.icons);
  }

  /* 「떠나면 밑 카드 빼기」 줄이 있나. */
  function purgesUnder(code) {
    return effects('cards', code, 'purgeUnder').length > 0;
  }

  /* 「떠나면 추격 영역으로」 줄이 있나(공포의 추격자 — 카드 글의 「공허」). */
  function leavesToPursuit(code) {
    return effects('cards', code, 'leavePursuit').length > 0;
  }

  function hostRules(code) {
    return effects('cards', code, 'hostRule').flatMap((line) => line.rules);
  }

  function whileCommitted(code) {
    return effects('cards', code, 'whileCommitted');
  }

  function sealedFirst(code) {
    return effects('cards', code, 'sealedFirst').length > 0;
  }

  function discardPlay(code) {
    return effects('cards', code, 'discardPlay').length > 0;
  }

  function discardPlayOnly(code) {
    return effects('cards', code, 'discardPlay').some((effect) => effect.only);
  }

  function defeatShuffle(code) {
    return effects('cards', code, 'defeatShuffle').length > 0;
  }

  function eventsToBottom(code) {
    return effects('cards', code, 'eventsToBottom').length > 0;
  }

  function noDamage(code) {
    return effects('cards', code, 'noDamage').length > 0;
  }

  function damageCap(code) {
    return effects('cards', code, 'damageCap')[0] || null;
  }

  function shieldEnemies(code) {
    return effects('cards', code, 'shieldEnemies').map((line) => line.who);
  }

  function defeatNotes(code) {
    return effects('cards', code, 'defeatNote').map((line) => line.text);
  }

  function alarmOn(code) {
    return effects('cards', code, 'alarmOn').length > 0;
  }

  function alarmOnDefeat(code) {
    return effects('cards', code, 'alarmOnDefeat');
  }

  function flipOnDefeat(code) {
    return effects('cards', code, 'flipOnDefeat').length > 0;
  }

  function vehicleToll(code) {
    return effects('cards', code, 'vehicleToll')[0] || null;
  }

  function vehicleLaunch(code) {
    return effects('cards', code, 'vehicleLaunch')[0] || null;
  }

  function mineCart(code) {
    return effects('cards', code, 'mineCart').length > 0;
  }

  function mineCartAgain(code) {
    return effects('cards', code, 'mineCartAgain').length > 0;
  }

  /* 12-23 갱도 선로(room/state 079999_zzrail). */
  function rails(code) {
    return effects('cards', code, 'rails').flatMap((line) => line.ways);
  }

  const cartHolds = (code) => effects('cards', code, 'cartHold').length > 0;
  const cartBlock = (code) => effects('cards', code, 'cartBlock').flatMap((line) => line.effects);
  const cartBefore = (code) => effects('cards', code, 'cartBefore').flatMap((line) => line.effects);
  const reachesNext = (code) => effects('cards', code, 'reachNext').length > 0;
  const huntTwice = (code) => effects('cards', code, 'huntTwice').length > 0;

  function pinned(code) {
    const [line] = effects('cards', code, 'pinned');
    return line ? (line.every ? 'every' : 'here') : '';
  }

  function refTwins(code) {
    const [line] = effects('scen', code, 'refTwins');
    return line ? line.codes : null;
  }

  function oceanToll(code) {
    const line = effects('cards', code, 'oceanToll')[0];
    return line ? line.actions : 0;
  }

  function noBoardEngaged(code) {
    return effects('cards', code, 'noBoardEngaged').length > 0;
  }

  function boardLink(code) {
    return effects('cards', code, 'boardLink')[0] || null;
  }

  /* 12-23 흑요석 협곡: 동풍 · 서풍 카드가 미는 줄과 그 일 { effects, rows, way } · 줄이 밀려도 남는 장소. */
  function windOf(code) {
    return effects('cards', code, 'wind')[0] || null;
  }

  /* 검은 옥좌 앞에: 우주 덱에서 뽑은 장소를 놓을 자리들 · 놓은 뒤 이동 대신 할 수 있는 일. */
  function cosmosWays(code) {
    return effects('cards', code, 'cosmosWays').flatMap((line) => line.ways);
  }

  function cosmosInstead(code) {
    return effects('cards', code, 'cosmosInstead')[0] || null;
  }

  /* 주요사건이 넘어갈 때 남는 파멸: 그 주요사건의 글(적 · 장소 · 모두) · 적 제 글. */
  function doomKept(code) {
    return effects('cards', code, 'doomKept').map((line) => line.on);
  }

  function doomStays(code) {
    return effects('cards', code, 'doomStays').length > 0;
  }

  function staysPut(code) {
    return effects('cards', code, 'staysPut').length > 0;
  }

  function movesWith(code) {
    return effects('cards', code, 'movesWith').flatMap((line) => line.codes);
  }

  function plainToPursuit(code) {
    return effects('cards', code, 'plainToPursuit').length > 0;
  }

  function noMythosDraw(code) {
    return effects('cards', code, 'noMythosDraw').length > 0;
  }

  function enterBoard(code) {
    return effects('cards', code, 'enterBoard').length > 0;
  }

  function floodCap(code) {
    const line = effects('cards', code, 'floodCap')[0];
    return line ? line.max : null;
  }

  function linkRules(code) {
    return effects('cards', code, 'linkRule');
  }

  /* 글로 적힌 연결(「연결: 좌우 · 위아래 · 왼쪽 · 오른쪽 · 같은 이름 · 특성 X」) — 두 장소 { code, row, col } 중 한쪽에 있으면 이어진 것으로.
     탁자(room/state.js neighbors)와 판의 길 선(js/locmap.js)이 같이 쓴다. */
  const TEXT_LINKS = {
    위아래: (place, other) => place.col === other.col && Math.abs(place.row - other.row) === 1,
    왼쪽: (place, other) => place.row === other.row && other.col === place.col - 1,
    오른쪽: (place, other) => place.row === other.row && other.col === place.col + 1,
    아래: (place, other) => place.col === other.col && other.row === place.row + 1,
    /* 양육장의 중심실: 카드의 아래쪽 변이 닿는 장소와만 이어진다. place.turn = 시계 방향으로 돌린 횟수(0 아래 · 1 왼쪽 · 2 위 · 3 오른쪽). */
    '돌아가는 아래': (place, other) => {
      const [row, col] = [
        [1, 0],
        [0, -1],
        [-1, 0],
        [0, 1],
      ][place.turn || 0];
      return other.row === place.row + row && other.col === place.col + col;
    },
    '이웃 칸': (place, other) => Math.abs(place.row - other.row) + Math.abs(place.col - other.col) === 1,
    카드: (place, other, rule) => rule.codes.includes(other.code),
    /* 꿈 관문(루크 로빈슨): 공개된 장소 모두와 이어진다. */
    '공개된 곳': (place, other) => Boolean(other.revealed),
    /* 고속 추격전의 길 n: 바로 뒤 · 앞 열의 장소와 이어지고 같은 열끼리는 안 이어진다(규칙서 「Road X」). */
    '앞뒤 열': (place, other) => Math.abs(place.col - other.col) === 1,
    '같은 이름': (place, other) => (MKH.data.card(place.code) || {}).name === (MKH.data.card(other.code) || {}).name,
    특성: (place, other, rule) =>
      String((MKH.data.card(other.code) || {}).traits_en || '')
        .split(/\.\s*/)
        .some((trait) => rule.trait.split('|').includes(trait)),
  };

  /* 맞물린 선로(「선로: …」): 옆 칸이고 두 장소의 선로가 서로를 향할 때. */
  const RAIL_STEPS = { 위: [-1, 0, '아래'], 아래: [1, 0, '위'], 왼쪽: [0, -1, '오른쪽'], 오른쪽: [0, 1, '왼쪽'] };

  function railLinked(place, other) {
    return rails(place.code).some((way) => {
      const [down, right, back] = RAIL_STEPS[way];
      return other.row === place.row + down && other.col === place.col + right && rails(other.code).includes(back);
    });
  }

  function oneWayLinked(place, other) {
    const side = sideLinks(place.code) && place.row === other.row && Math.abs(place.col - other.col) === 1;
    /* 12-22 손으로(구문 「길 잇기」 · 장소 창) 이어 둔 길 — place.linked 에 상대 장소의 uid. */
    const made = (place.linked || []).includes(other.uid);
    return side || made || railLinked(place, other) || linkRules(place.code).some((rule) => TEXT_LINKS[rule.how](place, other, rule));
  }

  function textLinked(place, other) {
    return oneWayLinked(place, other) || oneWayLinked(other, place);
  }

  /* 원으로 놓인 장소들(구문 「연결: 시계 방향」이 있는 것)을 화면의 시계 방향 차례로. */
  function ring(places) {
    return around(places.filter((place) => effects('cards', place.code, 'ringLink').length));
  }

  /* 가운데에서 본 각도 차례(화면의 시계 방향). */
  function around(places) {
    const round = places.slice();
    const middle = (key) => round.reduce((sum, place) => sum + place[key], 0) / (round.length || 1);
    const [row, col] = [middle('row'), middle('col')];
    const angle = (place) => Math.atan2(place.row - row, place.col - col);
    return round.sort((one, other) => angle(one) - angle(other));
  }

  /* from 에서 to 로 갈 수 있는가 — 시계 방향의 바로 다음, 「양쪽」이면 바로 앞도. */
  function ringLinked(places, from, to) {
    const [rule] = effects('cards', from.code, 'ringLink');
    if (!rule || from === to) {
      return false;
    }
    const round = ring(places);
    const gap = (round.indexOf(to) - round.indexOf(from) + round.length) % round.length;
    return round.includes(to) && (gap === 1 || (rule.both && gap === round.length - 1));
  }

  /* 원의 맞은편(장소가 짝수일 때 꼭 반대쪽). */
  function ringAcross(places, from, to) {
    const round = ring(places);
    return round.includes(from) && round.includes(to) && Math.abs(round.indexOf(from) - round.indexOf(to)) * 2 === round.length;
  }

  function peekFlips(code) {
    return effects('cards', code, 'peekFlips').length > 0;
  }

  function spawnTired(code) {
    return effects('cards', code, 'spawnTired').length > 0;
  }

  function openingPlay(code) {
    return effects('cards', code, 'openingPlay').length > 0;
  }

  /* 탑승물: { limit, move: { trait, driver, drawFirst, oncePerRound } | null, flip, locked, dry } 또는 null */
  function vehicle(code) {
    const base = effects('cards', code, 'vehicle')[0];
    if (!base) {
      return null;
    }
    return {
      limit: base.limit,
      move: effects('cards', code, 'vehicleMove')[0] || null,
      flip: effects('cards', code, 'vehicleFlip').length > 0,
      locked: effects('cards', code, 'vehicleLocked').length > 0,
      dry: effects('cards', code, 'vehicleDry').length > 0,
    };
  }

  function veiled(code) {
    return effects('cards', code, 'veiled').length > 0;
  }

  function sideLinks(code) {
    return effects('cards', code, 'sideLinks').length > 0;
  }

  function placeTags(code) {
    return effects('cards', code, 'placeTag').map((line) => line.text);
  }

  function sharedLimit(code) {
    return effects('cards', code, 'sharedLimit').length > 0;
  }

  function underDraw(code) {
    return effects('cards', code, 'underDraw').length > 0;
  }

  function guard(code) {
    return effects('cards', code, 'guard')[0] || null;
  }

  /* 「앞 장: <번호|…>」 — 이 장이 이어지는 앞 장들(없으면 []). */
  function stageBefore(code) {
    return effects('cards', code, 'stageBefore').flatMap((one) => one.codes);
  }

  function doomCarry(code) {
    return effects('cards', code, 'doomCarry').length > 0;
  }

  /* 숨막힘: 지금 주요사건 · 목적의 것 — { damage, lowerOk, vehicle } 또는 null */
  function airRule(code) {
    return effects('cards', code, 'air')[0] || null;
  }

  function onFlip(code) {
    return effects('cards', code, 'onFlip').flatMap((line) => sceneSteps(line.does));
  }

  /* 이 장으로 넘어온 바로 뒤에 하는 세팅 일(필름 파탈 막간 「테이크 투」). */
  function onBegin(code) {
    return effects('cards', code, 'onBegin').flatMap((line) => sceneSteps(line.does));
  }

  /* 「달아남」으로 움직일 때 이어진 장소 대신 가는 곳(백작 부인 — 피의 옥좌). */
  function fleeHome(code) {
    return effects('cards', code, 'fleeTo').flatMap((line) => line.codes);
  }

  /* 이 카드가 늘 붙여 주는 수치(구문 「능력치: …」). testKind 가 그 줄의 「… 중」과 같을 때만 「중」 줄도 센다. */
  function statBonus(code, stat, testKind = '') {
    return effects('cards', code, 'stat')
      .filter((line) => line.stat === stat && (!line.during || line.during === testKind))
      .reduce((sum, line) => sum + line.by, 0);
  }

  /* 능력치가 손 카드 수인 조사자(산산이 조각난 자아) — 그 한도, 아니면 0. */
  function handStats(code) {
    const [line] = effects('cards', code, 'handStats');
    return line ? line.max : 0;
  }

  function condStats(code) {
    return effects('cards', code, 'condStat');
  }

  function selfCuts(code) {
    return effects('cards', code, 'selfCut');
  }

  function auraStats(code) {
    return effects('cards', code, 'auraStat');
  }

  /* 시작 카드 전에 붙일 것(구문 「시작 붙이기: …」) — 없으면 null. */
  function startAttach(code) {
    const line = effects('cards', code, 'startAttach')[0];
    return (line && line.spec) || null;
  }

  /* 시작 때 만들 따로 덱(구문 「시작 따로 덱: …」) — [{ name, spec, plus }]. */
  function sideDecks(code) {
    return effects('cards', code, 'sideDeck');
  }

  /* 붙은 카드를 손처럼 낼 수 있나(구문 「붙은 카드 내기」) — { exhaust } 또는 null. */
  function attachedPlay(code) {
    return effects('cards', code, 'attachedPlay')[0] || null;
  }

  /* 고른 능력에 붙는 수치 줄들(구문 「능력치 고른 것 …」). */
  function choiceStats(code) {
    return effects('cards', code, 'choiceStat');
  }

  /* 차례마다 더 얻는 행동 수(구문 「행동: +1」). */
  function extraActions(code) {
    return effects('cards', code, 'extraActions').reduce((sum, line) => sum + line.by, 0);
  }

  /* 플레이 · 위협 영역에 있는 동안 손 크기 한도에 더하는 수(구문 「손 크기: +2」). */
  /* 12-22 조사자 본인 능력 · 덱을 찾을 때 · 게임이 끝날 때(실행 room/state 07996_rest). */
  function upkeepRules(code) {
    return effects('cards', code, 'upkeepRule').map((line) => ({ kind: line.rule, by: line.by }));
  }

  function usesBonus(code) {
    return effects('cards', code, 'usesBonus').map((line) => ({ kind: line.uses, by: line.by }));
  }

  function parleyMod(code, part) {
    return effects('cards', code, 'parleyMod')
      .filter((line) => line.part === part)
      .reduce((sum, line) => sum + line.by, 0);
  }

  function whenSearched(code) {
    return effects('cards', code, 'whenSearched');
  }

  function atGameEnd(code, where) {
    return effects('cards', code, 'gameEnd').filter((line) => line.where === where);
  }

  function turnGrants(code) {
    return effects('cards', code, 'turnGrant');
  }

  function whileHeld(code) {
    return effects('cards', code, 'whileHeld');
  }

  function playDrawn(code) {
    return effects('cards', code, 'playDrawn');
  }

  function fixedToken(code, token) {
    return effects('cards', code, 'fixedToken').find((line) => line.token === token);
  }

  function handByUnder(code) {
    return effects('cards', code, 'handByUnder').reduce((max, line) => Math.max(max, line.max), 0);
  }

  function handSize(code) {
    return effects('cards', code, 'handSize').reduce((sum, line) => sum + line.by, 0);
  }

  /* 장소에 부착된 동안 그 장소에 더하는 장막값(구문 「부착된 장소 장막값: +N」). */
  /* 「전투 +1; 회피 +1; 체력 +1」 → { fight, evade, health }. 못 읽는 조각이 있으면 빈 것(줄 전체를 모르는 구문으로). */
  const ENEMY_MOD_KEYS = { 전투: 'fight', 회피: 'evade', 체력: 'health', 피해: 'damage', 공포: 'horror' };

  function enemyModParts(text) {
    const parts = { fight: 0, evade: 0, health: 0, damage: 0, horror: 0 };
    const read = text.split('; ').every((part) => {
      const found = /^(전투|회피|체력|피해|공포) ([+-]\d+)$/.exec(part);
      if (found) {
        parts[ENEMY_MOD_KEYS[found[1]]] += Number(found[2]);
      }
      return Boolean(found);
    });
    return read ? parts : { fight: 0, evade: 0, health: 0, damage: 0, horror: 0, bad: true };
  }

  /* 「늘 …」 줄(그릴 때마다 판의 모든 카드에 묻는다). */
  function always(code) {
    return linesOf('cards', code)
      .filter((line) => line.startsWith('늘 '))
      .map(readOnce)
      .filter((line) => line.kind === 'always');
  }

  /* 12-22 한탕과 허탕 「타짜」: 게임 아이콘을 바꾸는 자산({ count } — 없으면 null). */
  function dealSwap(code) {
    return effects('cards', code, 'dealSwap')[0] || null;
  }

  function swarmWord(code) {
    return (effects('cards', code, 'swarmCount')[0] || {}).word || '';
  }

  function prey(code) {
    return effects('cards', code, 'prey')[0] || null;
  }

  function preyOnly(code) {
    return effects('cards', code, 'preyOnly')[0] || null;
  }

  function placeTests(code) {
    return effects('cards', code, 'placeTest');
  }

  function enemyMods(code) {
    return effects('cards', code, 'enemyMod').filter((line) => !line.bad);
  }

  /* 해골 만능 열쇠: 부착된 장소의 장막값을 그 수로(없으면 null). */
  function attachShroudSet(code) {
    const line = effects('cards', code, 'attachShroud').find((one) => one.set !== undefined);
    return line ? line.set : null;
  }

  /* 「-자원」 = 붙은 카드 위의 자원(res)만큼 — 출입문 돌파의 실마리. */
  function attachShroud(code, res = 0) {
    return effects('cards', code, 'attachShroud').reduce((sum, line) => sum + (line.perRes ? -res : line.by), 0);
  }

  /* 그 때(차례 끝 · 라운드 끝 · 조사 성공 뒤)에 하는 강제 효과(구문 「강제 <때>: …」): 줄마다 일 목록. */
  /* 주요목적 카드의 목표(구문 「목표: …」) — 없으면 null. */
  function objective(code) {
    return objectives(code)[0] || null;
  }

  function objectives(code) {
    return effects('cards', code, 'objective');
  }

  /* 「파멸로 넘기는 대신 …」 · 「파멸 놓는 대신 …」 줄의 일 목록 — 없으면 null. */
  function insteadAdvance(code) {
    return (effects('cards', code, 'insteadAdvance')[0] || {}).effects || null;
  }

  /* 「표시 이름: 표적」 — 이 시나리오에서 장소의 표시 토큰을 부르는 이름(없으면 빈 글). */
  function markName(referenceCode) {
    return (effects('scen', referenceCode, 'markName')[0] || { name: '' }).name;
  }

  /* 카드에 적은 「표시 이름: 화물」 — 그 장소(또는 주요사건 옆 카드)가 정하는 이름. */
  function cardMarkName(code) {
    return (effects('cards', code, 'markName')[0] || { name: '' }).name;
  }

  /* 「표시 토큰 합: 6 90023 엘스페스_기억」 — { limit, code, counter }, 없으면 undefined. */
  function markTally(referenceCode) {
    return effects('scen', referenceCode, 'markTally')[0];
  }

  /* 「침습: 3 균열」 — { limit, name }, 없으면 undefined. */
  function incursion(code) {
    return effects('cards', code, 'incursion')[0];
  }

  function resCarry(code) {
    return effects('cards', code, 'resCarry').length > 0;
  }

  function insteadDoom(code, byCard) {
    return (effects('cards', code, 'insteadDoom').find((line) => byCard || !line.cardOnly) || {}).effects || null;
  }

  const keyChase = (code) => effects('cards', code, 'keyChase')[0] || null;
  const foeClueDoom = (code) => effects('cards', code, 'foeClueDoom').length > 0;

  function payBlock(code) {
    return effects('cards', code, 'payBlock')[0] || null;
  }

  const TEKELI_LACKS = { '못 섞은 만큼 공포': 'horror', '못 섞으면 이 적의 공격': 'attack', '못 섞은 만큼 피해 공포 +1': 'hit' };

  /* 「테켈리리 돌려놓기 덱|위 n( 하나)( 섞기)」 — 효과 표와 이야기 카드 줄이 같이 읽는다. */
  function tekeliReturnSpec(text) {
    const found = String(text).match(/^테켈리리 돌려놓기 (덱|위 (\d+))( 하나)?( 섞기)?$/) || [];
    return { top: Number(found[2]) || 0, one: Boolean(found[3]), shuffle: Boolean(found[4]) };
  }

  function tekeliRuleOf(code, rule) {
    return effects('cards', code, 'tekeliRule').some((line) => line.rule === rule);
  }

  const tekeliTwice = (code) => tekeliRuleOf(code, '한 번 더');
  const tekeliKeep = (code) => tekeliRuleOf(code, '내 덱에 다시 섞기');
  const tekeliMist = (code) => tekeliRuleOf(code, '섞는 대신 뽑기');

  function civiliansSwap(code) {
    return effects('cards', code, 'civiliansSwap').length > 0;
  }

  function hollowCap(code) {
    return effects('cards', code, 'hollowCap')[0] || null;
  }

  function mirage(code) {
    return effects('cards', code, 'mirage')[0] || null;
  }

  function mirageFlipEffects(code) {
    return (effects('cards', code, 'mirageFlip')[0] || { effects: [] }).effects;
  }

  function haunted(code) {
    return effects('cards', code, 'haunted').map((line) => line.effects);
  }

  /* 장소 · 주요사건 · 목적이 거는 「적 쓰러지는 대신 …」. */
  function foeInstead(code) {
    return effects('cards', code, 'foeInstead');
  }

  /* 이 적이 쓰러지는 대신 하는 일들(구문 「쓰러지는 대신: …」). */
  function insteadDefeat(code) {
    return effects('cards', code, 'insteadDefeat').map((line) => line.effects);
  }

  function forced(code, when) {
    return effects('cards', code, 'forced')
      .filter((line) => line.when === when)
      .map((line) => line.effects);
  }

  /* 카드의 조사 · 전투 · 회피 능력들: [{ label, kind, skill, mod, extra, onSymbol, effects }] */
  function acts(code) {
    return effects('cards', code, 'act').map((line) => line.act);
  }

  /* 고르는 폭로의 선택지들(구문 「폭로 고르기: …」). 없으면 빈 배열. */
  function revealChoices(code) {
    const [line] = effects('cards', code, 'revealChoice');
    return line ? line.options : [];
  }

  /* 뒷면이 조사자에게 맡기라는 따로 둔 카드들(구문 「넘기면 맡기기: …」). */
  function flipGives(code) {
    return effects('cards', code, 'flipGive').flatMap((line) => line.codes);
  }

  /* 폭로가 연 판정에 실패했을 때 고르는 것(구문 「폭로: …; 실패하면 고르기: …」) — { each, options }. 없으면 null. */
  function failChoice(code) {
    /* 12-20 묘지(01133) 「들어온 뒤 의지 판정 — 실패하면 공포 2 또는 리버타운으로」: 들어오면 줄의 판정도 같은 고르기를 건다. */
    const enter = effects('cards', code, 'onEnter').flatMap((line) => line.effects);
    return (
      reveal(code)
        .concat(enter)
        .find((effect) => effect.op === 'failChoose') || null
    );
  }

  /* 주요사건 · 주요목적 뒷면의 선택지들(구문 「넘기면 고르기: …」). 없으면 빈 배열. */
  function flipChoices(code) {
    const [line] = effects('cards', code, 'flipChoice');
    /* 12-22: 답마다 하는 일까지 읽힌 「넘기면 갈림」이 있으면 그쪽만 묻는다(오리아브 섬 — 같은 물음이 두 번 떴다). */
    return line && !flipBranches(code).length ? line.options : [];
  }

  /* 재앙을 뽑자마자 하는 일들(구문 「폭로: …」). 없으면 빈 배열. */
  function reveal(code) {
    return effects('cards', code, 'reveal').flatMap((line) => line.effects);
  }

  function hasKeyword(code, word) {
    return effects('cards', code, 'keyword').some((line) => line.word === word);
  }

  /* 적이 출현하는 장소의 이름(구문 「출현: …」 — 공식 카드는 영어 이름). 없으면 빈 글. */
  function spawnPlace(code) {
    const [line] = effects('cards', code, 'spawn');
    return line ? line.place : '';
  }

  /* 출현 장소의 특성(구문 「출현 특성: …」, 영어 특성 이름). 없으면 ''. */
  /* 고르는 출현(구문 「출현 고르기: …」) — { pick, trait } 또는 null. */
  function spawnPick(code) {
    return effects('cards', code, 'spawnPick')[0] || null;
  }

  /* 나타날 때 이 적에 놓는 파멸(구문 「출현 파멸: n」). 없으면 0. */
  function spawnDoom(code) {
    return effects('cards', code, 'spawnDoom').reduce((sum, line) => sum + line.count, 0);
  }

  /* 조사자마다 더하는 체력 · 파멸 한도(구문 「체력 조사자마다: +N」 · 「파멸 한도 조사자마다: +N」)에 조사자 수를 곱한 값. */
  /* 변이 줄(「변이 더」 · 「체력 변이마다」 · 「피해 변이마다」)의 합. 없으면 0. */
  function perMutation(code, kind) {
    return effects('cards', code, kind).reduce((sum, line) => sum + line.by, 0);
  }

  /* 판에 있는 동안 「결정」을 둘 고르게 하는 세력들(구문 「결정 둘: 파랑」). */
  function decideTwice(code) {
    return effects('cards', code, 'decideTwice').map((line) => line.name);
  }

  function strikeOne(code) {
    return effects('cards', code, 'strikeOne').length > 0;
  }

  function mutationExtra(code) {
    return perMutation(code, 'mutationExtra');
  }

  function perInvestigator(code, kind, players) {
    return effects('cards', code, kind).reduce((sum, line) => sum + line.count, 0) * players;
  }

  /* 무리 · 은폐의 수(조사자마다면 곱해서). 없으면 0. */
  function mobCount(code, kind, players) {
    const [line] = effects('cards', code, kind);
    return line ? line.count * (line.perInvestigator ? players : 1) : 0;
  }

  /* 순찰 갈 곳 { goal, named } 또는 null. */
  function patrol(code) {
    return effects('cards', code, 'patrol')[0] || null;
  }

  /* 파멸을 더 얹을지 고르는 적인가(「출현 파멸: 1 또는 2」). */
  function spawnDoomMore(code) {
    return effects('cards', code, 'spawnDoom').some((line) => line.more);
  }

  /* 나타날 때 이 적에 얹는 단서(구문 「출현 단서: n( 인원)」). */
  function spawnClues(code, players) {
    return effects('cards', code, 'spawnClues').reduce((sum, line) => sum + line.count * (line.perInvestigator ? players : 1), 0);
  }

  function spawnTrait(code) {
    const [line] = effects('cards', code, 'spawnTrait');
    return line ? line.trait : '';
  }

  /* 판정에 올린 카드가 하는 일들: [{ extra: { fight, investigate }, success: [일] }] */
  function commits(code) {
    return effects('cards', code, 'commit').map((line) => line.commit);
  }

  /* 손에서 냈을 때 하는 일들(구문 「내면: …」). */
  function onPlay(code) {
    return effects('cards', code, 'onPlay').flatMap((line) => line.effects);
  }

  /* 뽑은 혼돈 토큰을 무르고 다시 뽑게 하는 카드: { tokens(null 이면 아무거나), except }. 아니면 null. */
  function redraw(code) {
    return effects('cards', code, 'redraw')[0] || null;
  }

  /* 봉인한 토큰을 풀어 판정에 쓰는 카드: 풀 때 같이 하는 일들. 아니면 null. */
  /* 덱에 있으면 시작 자원이 바뀌는 만큼(부채 −2 · 하루 벌어 하루 살기 +2). 없으면 0. */
  function startResources(code) {
    return effects('cards', code, 'startResources').reduce((sum, effect) => sum + effect.amount, 0);
  }

  /* 다른 카드에 붙는 카드면 붙는 대상('자산' · '적'), 아니면 빈 글. */
  function attachTarget(code) {
    const [effect] = effects('cards', code, 'attachTo');
    return effect ? effect.target : '';
  }

  function sealInstead(code, token) {
    return effects('cards', code, 'sealInstead').some((rule) => rule.tokens.includes(token));
  }

  /* 구문 「내는 조건 「…」: …」. */
  function playIfs(code) {
    return effects('cards', code, 'playIf');
  }

  function handPuts(code) {
    return effects('cards', code, 'handPut');
  }

  /* 구문 「카드 규칙: …」에 그 말이 있나. */
  function hasCardRule(code, rule) {
    return effects('cards', code, 'cardRule').some((line) => line.rules.includes(rule));
  }

  /* 값이 든 「카드 규칙」(「특성 잃음 Dark 이어진 곳까지」)을 꼴로 찾아 맞은 것들을 준다. */
  function cardRulesLike(code, pattern) {
    return effects('cards', code, 'cardRule')
      .flatMap((line) => line.rules)
      .map((rule) => rule.match(pattern))
      .filter(Boolean);
  }

  function sealUse(code) {
    return effects('cards', code, 'sealUse')[0] || null;
  }

  /* 봉인할 토큰을 주머니가 아니라 방금 뽑은 토큰에서 가져오는 카드인가(「오큘라 옵스큐라」). */
  function sealsDrawn(code) {
    return effects('cards', code, 'sealFromDrawn').length > 0;
  }

  function has(code, kind) {
    return effects('cards', code, kind).length > 0;
  }

  /* 조사자의 고대 표식 보정: 숫자, 글에서 세어야 하면 null, 자료가 없으면 undefined. */
  function elderSign(code) {
    const [effect] = effects('cards', code, 'elderSign');
    return effect ? effect.modifier : undefined;
  }

  /* 12-19 고대 표식의 셈(「X = …」) · 자동 성공 조건들 · 뽑자마자 / 성공하면 하는 일. */
  function elderCount(code) {
    return effects('cards', code, 'elderCount')[0] || null;
  }

  function elderWins(code) {
    return effects('cards', code, 'elderWin').map((effect) => effect.cond);
  }

  function elderEffects(code, when) {
    return effects('cards', code, when === '성공' ? 'elderSuccess' : 'elderReveal').flatMap((line) => line.effects);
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

  /* 「토큰 마다 …」 — 그 토큰의 값을 셈으로 정하는 줄(없으면 null). */
  function tokenCount(referenceCode, side, token) {
    return effects('scen', referenceCode, 'tokenCount').find((effect) => effect.side === SIDE_WORDS[side] && effect.token === token) || null;
  }

  function tokenEach(referenceCode, side, token) {
    return effects('scen', referenceCode, 'tokenEach').find((effect) => effect.side === SIDE_WORDS[side] && effect.token === token) || null;
  }

  /* 그 기호 토큰을 뽑고 실패했을 때 받는 것들(구문 「토큰 실패 …」): [{ take, count } | { dropClues }] */
  /* 「토큰 실패|공개 …: 일 …」 — when = '실패' | '공개'. */
  function tokenDos(referenceCode, side, token, when) {
    return effects('scen', referenceCode, 'tokenDo').filter(
      (effect) => effect.side === SIDE_WORDS[side] && effect.token === token && effect.when === when,
    );
  }

  /* 「토큰 값 …」(op tokenWhen) · 「토큰 더 …」(op tokenMore)의 줄들. */
  function tokenIfs(referenceCode, op, side, token) {
    return effects('scen', referenceCode, op).filter((effect) => effect.side === SIDE_WORDS[side] && effect.token === token);
  }

  function tokenFails(referenceCode, side, token) {
    return effects('scen', referenceCode, 'tokenFail').filter((effect) => effect.side === SIDE_WORDS[side] && effect.token === token);
  }

  /* 12-16 23:34 팀원 제보(공개 전 장소의 구문이 스포일러): 주요사건 · 주요목적의 뒷면 일(넘기면 … · 찾기 뒷면) — 앞면만 보이는 자리에서는 뺀다. */
  function backLine(line) {
    return /^(넘기면|찾기 뒷면)/.test(line);
  }

  /* 카드 글의 「조우 덱 · 버린 더미에서 찾기」 값들(구문 「찾기: …」 · 뒷면 글이면 「찾기 뒷면: …」 — back 이면 뒷면 것만, 아니면 앞면 것만). */
  function finds(code, back = false) {
    return effects('cards', code, 'find')
      .filter((effect) => effect.back === back)
      .map((effect) => effect.find);
  }

  /* 찾을 것의 글: 아무 적 · [특성] 적 · 「이름」(영어 이름이면 codes 가운데 같은 영어 이름 카드의 한국어 이름으로). */
  function findLabel(find, codes = []) {
    if (find === '적') {
      return '아무 적';
    }
    if (!find.startsWith('「')) {
      return (
        find
          .split('|')
          .map((trait) => '[' + MKH.data.traitName(trait) + ']')
          .join(' · ') + ' 적'
      );
    }
    const english = find.slice(1, -1).toLowerCase();
    const same = codes.map((code) => MKH.data.card(code)).find((card) => card && String(card.name_en || '').toLowerCase() === english);
    return '「' + (same ? same.name : find.slice(1, -1)) + '」';
  }

  /* 시나리오의 세팅 동작들(「세팅: …」 · 「시작 적: …」 · 「알림: …」)을 적힌 차례대로. */
  /* 펴기 전에 묻는 것(기록지를 봐야 하는 갈림): [{ key, text, answers }] */
  /* 「토큰 X <토큰>: 경보 절반」 — 그 토큰의 X 가 판정하는 조사자 경보의 절반(올림)인 토큰들. */
  function alarmTokens(referenceCode) {
    return effects('scen', referenceCode, 'tokenAlarm').map((line) => line.token);
  }

  function questions(referenceCode) {
    return effects('scen', referenceCode, 'ask');
  }

  /* 12-14: 「기록 <키>=<답>: <기록지 글>」 — 끝낸 시나리오의 기록지 줄로 펴기 전 질문의 답을 먼저 골라 두는 데 쓴다(room/dialogs.js recordedAnswer). */
  function records(referenceCode, kind = 'record') {
    return effects('scen', referenceCode, kind);
  }

  /* answers = { 질문: 고른 답 } — 안 고른 질문은 첫 답으로 친다. 조건이 붙은 줄은 답이 맞을 때만 남긴다. */
  function answered(referenceCode, answers) {
    const chosen = (key) => answers[key] || (questions(referenceCode).find((ask) => ask.key === key) || { answers: [] }).answers[0];
    return (effect) => (effect.guards || []).every((guard) => guard.answer.split('|').includes(chosen(guard.key)));
  }

  function setupSteps(referenceCode, answers = {}) {
    return effects('scen', referenceCode, 'step').filter(answered(referenceCode, answers));
  }

  /* 12-09 망령 「시나리오 진행 중 단추」: 준비가 아니라 진행 중에 누르는 시나리오의 단추. 「진행 단추 <이름>: <일>; <일>」 — <일>은 세팅 줄에서
     앞의 「세팅: 」을 뗀 것(「알림: …」 · 「시작 적: …」은 그대로). 이름 뒤에 「 (한 번)」을 붙이면 한 번 누르면 꺼진다.
     주요목적이 넘어갈 때 놓는 장소 · 범람 단계 · 지역 이동처럼 TTS 도우미가 진행 중에 해 주던 일을 이 단추로 적는다. */
  const WHOLE_STEP_HEADS = ['알림: ', '시작 적: '];

  /* 일 앞의 조건 「[…] 」 표(실행은 room/state.js stepApplies 의 STEP_GUARDS). 조건은 겹쳐 적을 수 있다(모두 맞을 때).
     12-13 망령 「남은 일 해」(엑셀시어 주요목적 84004 뒷면 「단서 자산이 플레이 중이면 …」): 「[플레이 중 <카드>|<카드>] 」 — 조사자 누구든 그 카드를 플레이 영역에 두고 있을 때만.
     12-17 05:16 지하 세계의 포식자 주요사건 3 「주요목적 1이면 … / 2나 3이면 …」: 「[주요목적 1|2] 」 — 지금 주요목적이 그 장일 때만(1부터). */
  const STEP_GUARDS = [
    /* 12-22 한탕과 허탕(혼자면 역할 자산 둘) · 광기의 미궁. */
    [/^\[(\d)인이하\] (.+)$/, (found) => ({ maxPlayers: Number(found[1]) })],
    [/^\[(\d)인이상\] (.+)$/, (found) => ({ minPlayers: Number(found[1]) })],
    /* 12-23 엑셀시어 호텔의 진상 — 고른 실마리 둘이 다 있을 때(「A&B」). 같은 조건을 두 번 겹쳐 적으면 뒤의 것만 남는다. */
    [/^\[플레이 중 ([^\s|]+&\S+)\] (.+)$/, (found) => ({ allInPlay: found[1].split('&') })],
    [/^\[플레이 중 (\S+)\] (.+)$/, (found) => ({ inPlay: found[1].split('|') })],
    /* 12-20 피의 제단 주요목적 3 「네크로노미콘(올라우스 웜미우스 번역본)이 플레이 중이면 R2, 아니면 R3」. */
    [/^\[플레이 중 아님 (\S+)\] (.+)$/, (found) => ({ notInPlay: found[1].split('|') })],
    [/^\[목적 덱 ([\d|]+)\] (.+)$/, (found) => ({ actDecks: found[1].split('|').map(Number) })],
    [/^\[주요목적 ([\d|]+)\] (.+)$/, (found) => ({ actAt: found[1].split('|').map(Number) })],
    /* 12-19 외부 신들의 전쟁 「이 장이 그 단계(1b · 2b)로 처음 넘어간 주요사건이면」 · 「따로 둔 ○○이 있으면」. */
    [/^\[특성 적 없음 (\S+)\] (.+)$/, (found) => ({ noTraitFoe: found[1] })],
    [/^\[처음 넘김\] (.+)$/, () => ({ firstFlip: true })],
    /* 12-22 22:12 갈리는 주요목적 — 단서를 다 내고 넘겼나, 다른 목표로 넘겼나. */
    /* 12-23 어둠 속의 거래 — 단서 겨루기에서 먼저 도달한 쪽. */
    [/^\[먼저 (조사자|적)\] (.+)$/, (found) => ({ raceWon: found[1] })],
    [/^\[단서로 넘김\] (.+)$/, () => ({ paidFlip: 'yes' })],
    [/^\[단서 없이 넘김\] (.+)$/, () => ({ paidFlip: 'no' })],
    /* 12-23 망령의 불빛 뒷면 「쯔싼냥 밑에 뒤집힌 적이 있으면」. */
    [/^\[적 밑 카드( 없음)? (\S+)\] (.+)$/, (found) => ({ foeUnder: { no: Boolean(found[1]), codes: found[2].split('|') } })],
    /* 12-23 대참사의 조짐(v. I) 「파멸 한도에 닿아 넘어갔으면」. */
    [/^\[파멸로 넘김( 아님)?\] (.+)$/, (found) => ({ doomFlip: found[1] ? 'no' : 'yes' })],
    /* 12-22 검은 별이 떠오르다 1a · 1c 뒷면 「지금 다른 쪽 주요사건이 1장이고 파멸이 2 이하/3 이상이면」. */
    [
      /^\[다른 덱 (\d)장 파멸 (\d+) (이하|이상)\] (.+)$/,
      (found) => ({ otherDeck: { stage: Number(found[1]), doom: Number(found[2]), most: found[3] === '이하' } }),
    ],
    [/^\[따로 둠 (\S+)\] (.+)$/, (found) => ({ asideHas: found[1].split('|') })],
    [/^\[따로 없음 (\S+)\] (.+)$/, (found) => ({ asideNone: found[1].split('|') })],
    /* 12-19 22:55 시험방 제보(도박장 주요목적 1b 「주요사건 1이면 …」 · 과외 활동 「실험체가 판에 있으면 / 없으면」). */
    /* 12-23 혼돈의 손아귀에서 — 어느 쪽 주요목적 덱으로 하고 있나. */
    /* 12-23 필름 파탈 1막 뒷면: 승점 더미에 그 카드가 (모두) 있을 때 · 없을 때 — 아직 조사하지 않은 소품의 영화로 간다. */
    [/^\[승점에 없음 (\S+)\] (.+)$/, (found) => ({ notScored: found[1].split('|') })],
    [/^\[승점에 (\S+)\] (.+)$/, (found) => ({ scored: found[1].split('&') })],
    [/^\[목적에 (\S+)\] (.+)$/, (found) => ({ actHas: found[1].split('|') })],
    [/^\[주요사건 ([\d|]+)\] (.+)$/, (found) => ({ agendaAt: found[1].split('|').map(Number) })],
    /* 12-22 시간을 넘나드는 계략 뒷면 「그 모의가 판에 있으면」 — 주요사건 옆에 놓인 이야기 카드. */
    [/^\[옆에 (\S+)\] (.+)$/, (found) => ({ besideHas: found[1].split('|') })],
    /* 12-23 헴록 베일의 운명 v.III · IV 「버티가 목숨을 잃었다로 기록되어 있으면」 — 기록지에 그 글이 있나. */
    [/^\[적힘 ([^\]]+)\] (.+)$/, (found) => ({ told: found[1] })],
    [/^\[적히지 않음 ([^\]]+)\] (.+)$/, (found) => ({ untold: found[1] })],
    /* 12-23 뒷면을 진행 기록으로 판단하기: 캠페인 안내의 「칸/이름」(data/story)이 적혀 있나(「a|b」 하나라도 · 「a&b」 모두 · 「2개 a|b|c」 둘 이상) · 그 수 ·
       앞서 끝낸 시나리오 · 보급품. 진행을 이어 두지 않았으면 모르는 것(안 맞음 — 「갈림 판단」은 사람에게 묻는다). */
    [
      /^\[기록 수 (\S+) (이상|이하) (\d+)\] (.+)$/,
      (found) => ({ records: [{ kind: 'count', key: found[1], least: found[2] === '이상', count: Number(found[3]) }] }),
    ],
    [
      /^\[기록( 아님)?(?: (\d+)개)? ([^\]]+)\] (.+)$/,
      (found) => {
        const keys = found[3].split(/[|&]/);
        return { records: [{ kind: 'flag', keys, least: Number(found[2]) || (found[3].includes('&') ? keys.length : 1), no: Boolean(found[1]) }] };
      },
    ],
    [/^\[끝냄( 아님)? (\S+)\] (.+)$/, (found) => ({ records: [{ kind: 'done', codes: found[2].split('|'), no: Boolean(found[1]) }] })],
    [/^\[대원 지워짐 (\S+)\] (.+)$/, (found) => ({ records: [{ kind: 'person', code: found[1] }] })],
    [/^\[보급품( 없음)? ([^\]]+)\] (.+)$/, (found) => ({ records: [{ kind: 'supply', name: found[2], no: Boolean(found[1]) }] })],
    /* 판에서 바로 아는 것: 후퇴한 조사자(그 조사자가 · 그 카드를 조종한 채 · 그 장소에서) · 적어 둔 기억 · 다른 주요목적이 아직 판에. */
    [
      /^\[후퇴( 없음)?(?: (조사자|조종|장소) (\S+))?\] (.+)$/,
      (found) => ({ left: { no: Boolean(found[1]), by: found[2] || '', codes: (found[3] || '').split('|') } }),
    ],
    [/^\[기억( 없음)? ([^\]]+)\] (.+)$/, (found) => ({ memo: { no: Boolean(found[1]), texts: found[2].split('&') } })],
    [/^\[견줌 (.+?) (>=|>|=) ([^\]]+)\] (.+)$/, (found) => ({ weigh: { left: found[1], sign: found[2], right: found[3] } })],
    [/^\[이름표 (\S+) (\S+)\] (.+)$/, (found) => ({ tagWas: { tag: found[1], codes: found[2].split('|') } })],
    [/^\[쓰러뜨림 (\S+)\] (.+)$/, (found) => ({ felled: found[1].split('|') })],
    [/^\[다른 목적( 없음)?\] (.+)$/, (found) => ({ moreActs: found[1] ? 'no' : 'yes' })],
    /* 12-23 시나리오 도중의 막간에서 켠 표시 · 고른 답(room/state 079999_zzasides). */
    [/^\[막간에서 (\S+)\] (.+)$/, (found) => ({ asideSaid: found[1].split('|') })],
    /* 펴기 전에 고른 답 · 그 카드가 그 더미에 있나 · 그 적의 자원 칸이 비었나(안내의 물음에 미리 답하기 — 「안내 답」 줄). */
    [/^\[답 (\S+?)=([^\]]+)\] (.+)$/, (found) => ({ said: { key: found[1], value: found[2] } })],
    [/^\[더미 (\S+) (\S+)\] (.+)$/, (found) => ({ pileHas: { name: found[1], codes: found[2].split('|') } })],
    [/^\[적 자원 (없음|있음) (\S+)\] (.+)$/, (found) => ({ foeEmpty: { none: found[1] === '없음', codes: found[2].split('|') } })],
    [/^\[장소 단서 (없음|있음) (\S+)\] (.+)$/, (found) => ({ placeClues: { none: found[1] === '없음', codes: found[2].split('|') } })],
    /* 12-23 한겨울 축하연 점수 — 탁자가 셀 수 있는 것(「3인원」 = 조사자마다 3). */
    [
      /^\[셈 (.+?) (이상|이하) (\d+)(인원)?\] (.+)$/,
      (found) => ({ counted: [{ word: found[1], least: found[2] === '이상', count: Number(found[3]), each: Boolean(found[4]) }] }),
    ],
    [/^\[판에 없음 (\S+)\] (.+)$/, (found) => ({ offBoard: found[1].split('|') })],
    [/^\[판에 (\S+)\] (.+)$/, (found) => ({ onBoard: found[1].split('|') })],
  ];

  const MANY_GUARDS = ['counted', 'records'];

  function sceneStep(text) {
    const guard = STEP_GUARDS.map(([pattern, read]) => [text.match(pattern), read]).find(([found]) => found);
    if (guard) {
      /* 조건은 겹쳐 적을 수 있다: 「[옆에 X] [판에 Y] 일」 = 둘 다 맞을 때. */
      const inner = sceneStep(guard[0][guard[0].length - 1]);
      const more = guard[1](guard[0]);
      /* 「[셈 …]」 · 「[기록 …]」은 여럿을 겹칠 수 있다. */
      return Object.assign(
        inner,
        { line: text },
        more,
        ...MANY_GUARDS.filter((key) => more[key]).map((key) => ({ [key]: more[key].concat(inner[key] || []) })),
      );
    }
    return parsePlain(WHOLE_STEP_HEADS.some((head) => text.startsWith(head)) ? text : '세팅: ' + text);
  }

  /* 단추가 하는 일의 글 → 세팅 동작들(모르는 꼴은 kind 가 'unknown'). */
  function sceneSteps(does) {
    return splitOut(does, '; ').map(sceneStep);
  }

  /* 그 시나리오의 진행 단추들: [{ label, once, does }] — 조건이 붙은 줄은 답이 맞을 때만. 탁자에 그대로 적어 둔다. */
  function sceneButtons(referenceCode, answers = {}) {
    return effects('scen', referenceCode, 'sceneButton')
      .filter(answered(referenceCode, answers))
      .map((button) => ({ label: button.label, once: button.once, does: button.does }));
  }

  /* 시나리오 도중의 막간을 마친 뒤 하는 세팅 일들(줄 「막간 뒤 <id>: …」). */
  function asideSteps(referenceCode, answers = {}, id = '') {
    return effects('scen', referenceCode, 'afterAside')
      .filter(answered(referenceCode, answers))
      .filter((row) => row.id === id)
      .flatMap((row) => sceneSteps(row.does));
  }

  /* 안내의 물음에 미리 고를 답(줄 「안내 답 <막간 id|준비> <질문 id>: <답>=[조건] | …」): [{ ask, picks: [{ answer, step }] }] — step 은 조건만 든 빈 일. */
  function guideAnswers(referenceCode, aside) {
    return effects('scen', referenceCode, 'guideAnswer')
      .filter((row) => row.aside === aside)
      .map(({ ask, picks }) => ({ ask, picks: picks.map(({ answer, when }) => ({ answer, step: sceneStep((when + ' 알림: ' + answer).trim()) })) }));
  }

  /* 수를 적는 물음에 미리 넣을 셈(줄 「안내 수 …」): [{ ask, picks: [{ word, step }] }] — 앞에서부터 조건이 맞는 첫 셈. */
  function guideCounts(referenceCode, aside) {
    return effects('scen', referenceCode, 'guideCount')
      .filter((row) => row.aside === aside)
      .map(({ ask, picks }) => ({ ask, picks: picks.map(({ word, when }) => ({ word, step: sceneStep((when + ' 알림: ' + word).trim()) })) }));
  }

  /* 수를 적는 꼴: 숫자, 「인원」, 「인원+1」, 「인원-1」. */
  /* 「인원」 · 「인원-1」 · 「3인이상」(조사자가 3명 이상이면 1 — 「3~4명이면 하나 더」). */
  /* 「인원절반」(올림) · 「인원x2」 — 경과한 시간마다 다른 양(어둠 속의 거래). */
  const WHOLE_COUNTS = { 인원절반: (investigators) => Math.ceil(investigators / 2), 인원x2: (investigators) => investigators * 2 };

  function count(text, investigators) {
    if (WHOLE_COUNTS[text]) {
      return WHOLE_COUNTS[text](investigators);
    }
    const found = String(text).match(/^인원([+-]\d+)?$/);
    const atLeast = String(text).match(/^(\d+)인이상$/);
    /* 「12-3인원」 = 12 에서 조사자마다 3씩 뺀 수(불안한 동맹의 에드윈 베넷). */
    const lessEach = String(text).match(/^(\d+)-(\d+)인원$/);
    if (lessEach) {
      return Math.max(0, Number(lessEach[1]) - Number(lessEach[2]) * investigators);
    }
    if (atLeast) {
      return investigators >= Number(atLeast[1]) ? 1 : 0;
    }
    return found ? investigators + Number(found[1] || 0) : Number(text) || 0;
  }

  return {
    commitSpend,
    commitSeal,
    faction,
    doomFixed,
    stageBefore,
    doomAlone,
    factionHunts,
    givenConceal,
    umbraForced,
    umbraConceal,
    umbraRule,
    decoyShield,
    umbraBars,
    traitKeywords,
    victoryZero,
    drawInstead,
    traitHurtAdvance,
    locusStats,
    standingCuts,
    playsForOther,
    forOthers,
    searchRule,
    doomEcho,
    spentIcons,
    spawnKeys,
    startResources,
    attachTarget,
    load,
    parse,
    check,
    cardGuide,
    investigatorGuide,
    suggestCard,
    suggestHint,
    suggestInvestigator,
    sceneGuide,
    PLACEHOLDER,
    linesOf,
    startingUses,
    condStats,
    handStats,
    selfCuts,
    auraStats,
    usesLabel,
    slotBonus,
    seal,
    sealsDrawn,
    sealUse,
    sealInstead,
    hasCardRule,
    playIfs,
    handPuts,
    cardRulesLike,
    buttons,
    gates,
    onEnter,
    onReveal,
    onFlip,
    flipBranches,
    flipJudges,
    airRule,
    doomCarry,
    guard,
    underDraw,
    sharedLimit,
    veiled,
    vehicle,
    enterBoard,
    boardLink,
    vehicleToll,
    flipOnDefeat,
    noDamage,
    hostRules,
    leavesToPursuit,
    purgesUnder,
    eventsToBottom,
    discardPlay,
    discardPlayOnly,
    defeatShuffle,
    whileCommitted,
    sealedFirst,
    damageCap,
    assistIcons,
    enemyFlipLines,
    iconRules,
    commitRules,
    storySteps,
    alarmTokens,
    shieldEnemies,
    defeatNotes,
    alarmOn,
    alarmOnDefeat,
    vehicleLaunch,
    mineCart,
    mineCartAgain,
    rails,
    cartHolds,
    cartBlock,
    cartBefore,
    reachesNext,
    huntTwice,
    pinned,
    refTwins,
    haunted,
    tekeliTwice,
    tekeliKeep,
    tekeliMist,
    tekeliReturnSpec,
    mirage,
    mirageFlipEffects,
    civiliansSwap,
    hollowCap,
    oceanToll,
    windOf,
    cosmosWays,
    cosmosInstead,
    doomKept,
    doomStays,
    staysPut,
    noBoardEngaged,
    noMythosDraw,
    plainToPursuit,
    movesWith,
    floodCap,
    linkRules,
    textLinked,
    openingPlay,
    sideLinks,
    ring,
    ringLinked,
    ringAcross,
    peekFlips,
    spawnTired,
    placeTags,
    statBonus,
    enemyMods,
    always,
    swarmWord,
    dealSwap,
    placeTests,
    prey,
    preyOnly,
    choiceStats,
    startAttach,
    attachedPlay,
    sideDecks,
    extraActions,
    attachShroud,
    attachShroudSet,
    handSize,
    upkeepRules,
    usesBonus,
    parleyMod,
    whenSearched,
    atGameEnd,
    turnGrants,
    handByUnder,
    whileHeld,
    playDrawn,
    fixedToken,
    forced,
    insteadDefeat,
    foeInstead,
    insteadAdvance,
    insteadDoom,
    incursion,
    resCarry,
    onBegin,
    fleeHome,
    foeClueDoom,
    keyChase,
    objectives,
    parseEffects,
    placeRules,
    acts,
    reveal,
    revealChoices,
    flipChoices,
    flipGives,
    failChoice,
    tokenFails,
    tokenDos,
    tokenIfs,
    perMutation,
    decideTwice,
    strikeOne,
    mutationExtra,
    finds,
    findLabel,
    optionWords,
    spawnPick,
    spawnDoom,
    spawnDoomMore,
    spawnClues,
    perInvestigator,
    mobCount,
    patrol,
    objective,
    payBlock,
    backLine,
    hasKeyword,
    spawnPlace,
    spawnTrait,
    commits,
    onPlay,
    redraw,
    has,
    elderSign,
    elderCount,
    elderWins,
    elderEffects,
    bag,
    tokenModifier,
    tokenEach,
    tokenCount,
    questions,
    records,
    parseSteps: parseLinked,
    setupSteps,
    sceneSteps,
    sceneButtons,
    asideSteps,
    guideAnswers,
    guideCounts,
    markName,
    cardMarkName,
    markTally,
    around,
    count,
    assets: () => db.assets,
  };
})();
