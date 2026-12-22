/* ⚠ 만들어지는 파일 — room/state/ 의 조각을 고치고 `node tools/parts.js` 로 다시 만든다. 이 파일을 직접 고치면 다음에 만들 때 사라진다. */
/* ── 조각 01_base.js — 탁자 바탕 · 자리 · 되돌리기 · 카드 밑에 붙이는 카드 ── */
/* 탁자의 상태와 규칙 동작. 화면을 모른다(그리기는 room/view.js, 눌림은 room/table.js).
   12-09 망령 「웹툴과 시트 제작기 기반의 아컴호러 카드게임」: TTS 모드(SCED)가 해 주던 탁자 도우미 일을 옮긴 것 —
   카드 효과를 자동으로 처리하지 않는다. 펴기 · 뽑기 · 섞기 · 세기 · 단계 진행만 대신 해 준다.
   12-09 망령 「판정 굴리기, 커밋, 업킵 처리, 전투 등등 어느 정도는 자동화하되 손으로도 할 수 있게」: 모든 수치는 화면에서 손으로도 고친다.
   탁자 하나의 모양(웹툴 방의 battle.mkh 에 그대로 담긴다):
     { name, scen(시나리오 — 진행 기록의 열쇠), ref(참조 카드), difficulty, round, phase, seq, bag[], drawn[],
       agenda{codes,at,doom}, act{codes,at}, enc{deck,discard,shown}, aside[], piles[{name,codes}]?, counters[{name,value}]?, helpers[{label,once,does,done?}]?, shift[행,열]?, victory[],
       places[{uid,code,row,col,revealed,clues,doom,under?}], enemies[{uid,code,damage,exhausted,at,engaged,doom?,clues?}],
       seats{<자리>:{id,code,name,portrait,deck,hand,discard,play,threat,resources,damage,horror,clues,actions,at,done}}, order[], active, test, log[] } */
MKH.tablestate = (function () {
  const PHASES = ['신화', '조사', '적', '정비'];
  /* 한 줄로 차례가 있는 카드 종류. 주요사건 · 주요목적이 SCED 자료에서 비어 있으면 「따로 둔 카드」에 든 것을 번호 순으로 꺼내 쓴다(한 장뿐인 시나리오 등). */
  const THREADS = ['agenda', 'act'];
  const OPENING_HAND = 5;
  const START_RESOURCES = 5;
  const ACTIONS_PER_TURN = 3;
  const HAND_LIMIT = 8;
  const LOG_KEEP = 60;
  /* 뽑으면 주머니에서 빠지는 토큰. */
  const SINGLE_USE_TOKENS = ['bless', 'curse'];
  /* 진행(캠페인)에 주머니가 없을 때 쓰는 기본 주머니: 난이도 → 토큰들(광신도의 밤 기준). 펴고 나서 「주머니」에서 고친다. */
  const SPECIAL_TOKENS = ['skull', 'skull', 'cultist', 'tablet', 'auto_fail', 'elder_sign'];
  const DEFAULT_BAGS = {
    easy: ['+1', '+1', '0', '0', '0', '-1', '-1', '-1', '-2', '-2'],
    standard: ['+1', '0', '0', '-1', '-1', '-1', '-2', '-2', '-3', '-4'],
    hard: ['0', '0', '0', '-1', '-1', '-2', '-2', '-3', '-3', '-4', '-5'],
    expert: ['0', '-1', '-1', '-2', '-2', '-3', '-3', '-4', '-4', '-5', '-6', '-8'],
  };
  const DIFFICULTIES = [
    ['easy', '쉬움'],
    ['standard', '보통'],
    ['hard', '어려움'],
    ['expert', '전문가'],
  ];

  function shuffle(list) {
    for (let index = list.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(Math.random() * (index + 1));
      [list[index], list[swap]] = [list[swap], list[index]];
    }
    return list;
  }

  function expand(counts) {
    return Object.entries(counts || {}).flatMap(([code, quantity]) => Array.from({ length: quantity }, () => code));
  }

  function nextUid(table) {
    table.seq += 1;
    return 'u' + table.seq;
  }

  function log(table, line) {
    table.log.unshift('R' + table.round + ' ' + PHASES[table.phase] + ' · ' + MKH.text.josa(line));
    table.log.length = Math.min(table.log.length, LOG_KEEP);
    table.logN = (table.logN || 0) + 1;
  }

  /* 12-10 00:04 망령 「에러 되돌리기 쉽게 자동 처리된 건 로그로 출력시키고 … 되돌리기 버튼 첨부하자구」:
     누른 것 말고 탁자가 규칙대로 대신 한 일(폭로 · 급증 · 출현 · 교전 · 사냥꾼 이동 · 들어온 뒤 효과 · 약점 폭로 · 올린 카드 · 낸 카드 · 기호 토큰 · 쓰러짐)은
     autoLog 로 적는다 — 줄 앞에 「자동 — 」이 붙고, 그 조작 직전의 모습을 table.undo 에 남겨 「되돌리기」로 되돌린다(trackUndo · undoAuto). 새 자동화도 이 줄로 적는다. */
  const AUTO_MARK = '자동 — ';

  function autoLog(table, line) {
    log(table, AUTO_MARK + line);
  }

  /* 자동 처리가 켜져 있나. 되돌리면 꺼지고(같은 조작을 다시 해도 탁자가 또 대신 하지 않게 — 손으로 처리한 뒤 다시 켠다), 탁자 메뉴에서도 켜고 끈다.
     끄면 탁자가 대신 하는 일(autoLog 로 적는 것들)을 하지 않는다. 능력치 · 추가 피해처럼 보여 주기만 하는 셈은 그대로다. */
  function autoOn(table) {
    return !table.autoOff;
  }

  function setAuto(table, on) {
    table.autoOff = !on;
    log(table, on ? '자동 처리를 켰어요.' : '자동 처리를 껐어요. 폭로 · 교전 · 사냥꾼 이동 같은 것을 손으로 해 주세요.');
  }

  function isAutoLine(line) {
    return line.includes(' · ' + AUTO_MARK);
  }

  /* 되돌릴 때 건드리지 않는 칸: 되돌리기 자료 자신과 기록(기록은 남기고 「되돌림」 줄을 더한다). */
  const UNDO_SKIP = ['undo', 'log', 'logN'];
  /* 자동 처리 뒤에 이만큼 더 조작하면 되돌리기를 거둔다(너무 옛 모습으로 돌아가지 않게). */
  const UNDO_STEPS = 12;

  function changedKeys(before, after) {
    const keys = Array.from(new Set(Object.keys(before).concat(Object.keys(after))));
    return keys.filter((key) => !UNDO_SKIP.includes(key) && JSON.stringify(before[key]) !== JSON.stringify(after[key]));
  }

  /* 되돌리기 자료에 이번 조작이 바꾼 칸의 「조작 전」 값을 더한다(이미 든 칸은 그대로 — 처음 값이 자동 처리 직전 값이다). */
  function keepBefore(undo, before, keys) {
    keys
      .filter((key) => !(key in undo.keys) && !undo.absent.includes(key))
      .forEach((key) => {
        if (before[key] === undefined) {
          undo.absent.push(key);
        } else {
          undo.keys[key] = structuredClone(before[key]);
        }
      });
  }

  /* 조작 하나(before → after)를 보고 되돌리기 자료를 맞춘다: 새 자동 줄이 있으면 새로 만들고, 없으면 있던 자료에 이번에 바뀐 칸을 보탠다. 탁자를 바꿀 때마다(table.js change). */
  function trackUndo(before, after) {
    if (before.undo && !after.undo) {
      return;
    }
    const fresh = after.log.slice(0, Math.max(0, (after.logN || 0) - (before.logN || 0))).filter(isAutoLine);
    const keys = changedKeys(before, after);
    if (fresh.length) {
      after.undo = { id: after.logN, lines: fresh.map((line) => line.split(' · ' + AUTO_MARK)[1]).reverse(), keys: {}, absent: [], steps: 0 };
      keepBefore(after.undo, before, keys);
    } else if (before.undo && Array.isArray(before.undo.lines) && before.undo.steps < UNDO_STEPS) {
      after.undo = Object.assign({ keys: {}, absent: [], steps: 0 }, structuredClone(before.undo));
      after.undo.steps += 1;
      keepBefore(after.undo, before, keys);
    } else {
      after.undo = null;
    }
  }

  /* 가장 최근 자동 처리를 그 조작 전으로 되돌린다(그 뒤에 한 조작도 함께). 기록은 지우지 않고 「되돌림」 줄을 남긴다. 되돌린 줄들을 돌려준다. */
  function undoAuto(table) {
    const undo = table.undo;
    if (!undo || !Array.isArray(undo.lines)) {
      return [];
    }
    Object.entries(undo.keys || {}).forEach(([key, value]) => (table[key] = value));
    (undo.absent || []).forEach((key) => delete table[key]);
    table.undo = null;
    table.autoOff = true;
    log(table, '되돌림 — 자동 처리(' + undo.lines.join(' / ') + ')를 그 조작 전으로 되돌리고 자동 처리를 껐어요. 손으로 처리한 뒤 다시 켜 주세요.');
    return undo.lines;
  }

  function dismissUndo(table) {
    table.undo = null;
  }

  /* 12-10 08:48 망령 「버린 더미에서 카드 패로 가져왔는데 로그 안뜨네. 이런 카드 움직임 들은 로그 나와줘야지」:
     카드를 옮기는 동작(손 · 덱 · 버린 더미 · 영역 · 장소 부착 · 조우 카드 보내기)은 탁자 기록과 함께 이 목록에 남기고, table.js change() 가 채팅 줄로 보낸다(takeMoves). */
  const moves = [];

  /* code = 옮긴 카드(채팅 줄에 작은 그림으로 — 카드 번호만 적으므로 용량은 그대로). 뽑은 카드처럼 남에게 안 보이는 것은 비운다. */
  /* 12-10 09:00 망령 「브라니티 게일과 현관은 이미지 못 띄우는 이유라도 있을까?」: 누가(seat — 초상) · 어느 장소(place — 판과 같은 면의 그림)도 함께 적는다. */
  function moveLog(table, text, code = '', { seat = null, place = null } = {}) {
    log(table, text);
    moves.push({
      text,
      code,
      img: (seat && seat.portrait) || '',
      who: (seat && seat.name) || '',
      at: (place && place.code) || '',
      atBack: Boolean(place && place.revealed && MKH.locmap.hasBack(place.code)),
    });
  }

  function takeMoves() {
    return moves.splice(0);
  }

  /* 12-15 망령 「단서 발견 같은건 왜 로그 안 떠?」: 카드가 옮기지 않는 일 가운데 모두가 알아야 하는 결과(단서 발견 · 적에게 피해 · 회피 · 모자란 만큼 받기)는
     탁자 기록과 함께 이 목록에 남기고, table.js change() 가 「탁자」 채팅 줄로 보낸다(조작이 제 줄을 돌려주면 그 줄이 우선). */
  const notes = [];

  function noteLog(table, text) {
    log(table, text);
    notes.push(text);
  }

  function takeNotes() {
    return notes.splice(0);
  }

  function nameOf(code) {
    return (MKH.data.card(code) || { name: code }).name;
  }

  function seatList(table) {
    return table.order.map((id) => table.seats[id]).filter(Boolean);
  }

  /* 아직 쓰러지지 않은 조사자들 — 정비 · 모두 조우 카드 · 다음 턴이 이들만 센다. */
  function standingSeats(table) {
    return seatList(table).filter((seat) => !seat.defeated);
  }

  /* 혼돈 주머니. 12-17 03:51 망령 「난이도에 따라 혼돈 주머니를 안 바꿔요 … 참조카드는 어려움인데 혼돈 주머니는 보통껄」 · 「3시나에서 옛걸 추가로 들어가야 하는 데」:
     전에는 진행에 적은 주머니가 있으면 난이도와 상관없이 그것을 썼다(12-14 펴기 창이 그 진행을 미리 골라 둔다).
     이제 = 그 시나리오 · 난이도의 주머니(구문 DB → 기본) + 진행의 캠페인 변화(js/campaign.js bagChanges — 끝낸 시나리오의 log[시나리오].bag · 손으로 더한 것).
     세션 노트에서 손으로 적은 진행의 주머니는 펴기 창의 「진행에 적은 주머니 그대로」를 켰을 때만(manual). */
  function bagOf(run, difficulty, referenceCode, scen = '', manual = false) {
    const fromRun = manual ? expand(run && run.bag) : [];
    if (fromRun.length) {
      return fromRun;
    }
    const base = MKH.auto.bag(referenceCode, difficulty) || DEFAULT_BAGS[difficulty].concat(SPECIAL_TOKENS);
    return withBagChanges(base, MKH.campaign.bagChanges(run, scen));
  }

  function withBagChanges(bag, changes) {
    const next = bag.slice();
    Object.entries(changes).forEach(([token, by]) => {
      for (let left = by; left > 0; left -= 1) {
        next.push(token);
      }
      for (let left = by; left < 0 && next.includes(token); left += 1) {
        next.splice(next.indexOf(token), 1);
      }
    });
    return next;
  }

  /* 결말 · 준비 글의 「혼돈 주머니에 [elder_thing] 토큰을 1개 추가」 · 「… 1개 제거하고 [tablet] 토큰을 1개 추가」 · 「Add 1 [cultist] token to the chaos bag」 → { 토큰: ±n }. */
  const BAG_TEXT_KO = /\[(\w+)\] (?:혼돈 )?토큰(?:을|를)? ?(\d+)개/g;
  const BAG_TEXT_EN = /(Add|Remove) (\d+) \[(\w+)\](?: chaos)? tokens?/g;
  function bagChangesInText(text) {
    const plain = String(text || '').replace(/<[^>]+>/g, '');
    const changes = {};
    if (!/혼돈 주머니|chaos bag/.test(plain)) {
      return changes;
    }
    const add = (token, by) => (changes[token] = (changes[token] || 0) + by);
    for (const found of plain.matchAll(BAG_TEXT_KO)) {
      const verb = plain.slice(found.index + found[0].length).match(/추가|제거|넣/);
      add(found[1], (verb && verb[0] === '제거' ? -1 : 1) * Number(found[2]));
    }
    for (const found of plain.matchAll(BAG_TEXT_EN)) {
      add(found[3], (found[1] === 'Remove' ? -1 : 1) * Number(found[2]));
    }
    return changes;
  }

  /* 캠페인이 끝날 때까지 주머니에 넣고 뺀다(구문 「세팅: 캠페인 주머니 <토큰> ±n」 · 주머니 창의 「캠페인」 ± ) — 지금 주머니와 table.campaignBag(끝낼 때 진행에 적는다) 둘 다. */
  function campaignBagChange(table, token, by) {
    table.campaignBag = table.campaignBag || {};
    table.campaignBag[token] = (table.campaignBag[token] || 0) + by;
    if (!table.campaignBag[token]) {
      delete table.campaignBag[token];
    }
    table.bag = withBagChanges(table.bag, { [token]: by });
  }

  function stepBagShift(table, step) {
    table.bag = withBagChanges(table.bag, { [step.token]: step.by });
    log(table, '혼돈 주머니에 ' + step.token + ' ' + (step.by > 0 ? '+' : '') + step.by + ' (이 시나리오).');
  }

  function stepCampaignBag(table, step) {
    campaignBagChange(table, step.token, step.by);
    log(table, '혼돈 주머니에 ' + step.token + ' ' + (step.by > 0 ? '+' : '') + step.by + ' (캠페인이 끝날 때까지).');
  }

  /* 플레이 영역에 들인다 — 카드의 「강제 들어올 때: …」(은코시 마바티 · 붉은 장갑을 낀 남자의 고르기 창)를 같이 한다(12-17 02:52). */
  function putInPlay(table, seat, item) {
    moreUses(seat, item);
    enterExtras(table, seat, item);
    seat.play.push(item);
    if (autoOn(table)) {
      runForced(table, seat, item, '들어올 때');
    }
  }

  function playItem(table, code) {
    return { uid: nextUid(table), code, exhausted: false, tokens: MKH.auto.startingUses(code, Math.max(1, table.order.length)) };
  }

  /* 덱에서 구문 DB 가 「영구」 · 「시작: 플레이 영역」이라 적은 카드는 플레이 영역으로, 「시작: 손」은 손으로 먼저 뺀다. */
  function takeStarters(deck, kinds) {
    const taken = deck.filter((code) => kinds.some((kind) => MKH.auto.has(code, kind)));
    taken.forEach((code) => deck.splice(deck.indexOf(code), 1));
    return taken;
  }

  /* 12-09 ArkhamDB 에서 가져온 덱에는 「무작위 기본 약점」(01000) 자리 카드가 그대로 들어 있다 — 앉을 때 진짜 기본 약점 하나로 바꾼다.
     조건이 붙은 약점(여럿이서만 · 캠페인 전용 등 restrictions)과 이미 덱에 있는 약점은 뽑지 않는다. 고르고 싶으면 시트에서 그 카드로 바꿔 두면 된다. */
  const RANDOM_WEAKNESS = '01000';

  function drawWeakness(deck) {
    const pool = MKH.data
      .deckPool()
      .filter((card) => card.subtype_code === 'basicweakness' && card.code !== RANDOM_WEAKNESS && !card.restrictions && !deck.includes(card.code));
    return pool.length ? shuffle(pool)[0].code : RANDOM_WEAKNESS;
  }

  /* 12-17 05:30 팀원 제보 「보유게임에서 정신 이상 약점을 찾아서 손에 드는 효과」 · 05:40 망령 「특정 특성 범위의 약점을 무작위로 찾아서
     플레이어 손에 집어넣는 (+ 이후 아예 시트에 있는 덱에 쳐넣는) 기능」: 그 특성(영어 — 「아무거나」면 아무것)의 기본 약점 하나를 무작위로 손 · 덱에.
     받은 약점은 seat.gained 에 적어 끝내기 창이 그 조사자의 정산 칸 「얻은 카드」에 넣는다(시트의 「정산 넣기」가 덱에 넣는다). */
  const ANY_TRAIT = '아무거나';

  function weaknessPool(seat, trait) {
    const owned = new Set(
      seat.deck.concat(
        seat.hand,
        seat.discard || [],
        (seat.play || []).map((item) => item.code),
        seat.gained || [],
      ),
    );
    return MKH.data
      .deckPool()
      .filter(
        (card) =>
          card.subtype_code === 'basicweakness' &&
          card.code !== RANDOM_WEAKNESS &&
          !card.restrictions &&
          !owned.has(card.code) &&
          (trait === ANY_TRAIT || hasTraitCode(card.code, trait)),
      );
  }

  function giveWeakness(table, seat, trait, to) {
    const pool = weaknessPool(seat, trait);
    if (!pool.length) {
      log(table, '알림 — ' + seat.name + '에게 줄 기본 약점(' + trait + ')을 찾지 못했어요.');
      return '';
    }
    const code = shuffle(pool)[0].code;
    if (to === 'deck') {
      seat.deck = shuffle(seat.deck.concat(code));
    } else {
      seat.hand.push(code);
    }
    seat.gained = (seat.gained || []).concat(code);
    log(
      table,
      seat.name +
        ': 무작위 기본 약점 「' +
        nameOf(code) +
        '」을(를) ' +
        (to === 'deck' ? '덱에 섞었어요' : '손에 넣었어요') +
        ' — 끝낼 때 시트 덱에도 넣어요.',
    );
    return code;
  }

  function withWeaknesses(table, sheet, codes) {
    return codes.map((code) => {
      if (code !== RANDOM_WEAKNESS) {
        return code;
      }
      const drawn = drawWeakness(codes);
      log(table, (sheet.name || '조사자') + ': 무작위 기본 약점으로 「' + nameOf(drawn) + '」을(를) 덱에 넣었어요.');
      return drawn;
    });
  }

  /* 12-10 미스캐토닉 박물관 2인 시험: 첫 손에 약점(심기증 · 학기말 채점)이 그대로 들어와 있었다 —
     규칙대로 첫 손에서 나온 약점은 옆에 두고 한 장 더 뽑은 뒤, 다 뽑고 나서 덱에 도로 섞는다(덱을 고친다). */
  function isWeakness(code) {
    return Boolean((MKH.data.card(code) || {}).subtype_code);
  }

  function openingHand(deck, count) {
    const hand = [];
    const setAside = [];
    while (hand.length < count && deck.length) {
      const code = deck.shift();
      (isWeakness(code) ? setAside : hand).push(code);
    }
    if (setAside.length) {
      deck.push(...setAside);
      shuffle(deck);
    }
    return hand;
  }

  function newSeat(table, sheet) {
    const investigator = MKH.data.card(sheet.investigator);
    const deck = shuffle(withWeaknesses(table, sheet, expand(sheet.deck)));
    /* 12-15 15:55 망령 「한 번 그렇게 내니까 위협 영역으로 가고」: 영구 재앙(부채 · 중독 같은 약점)은 플레이 영역이 아니라 위협 영역에서 시작한다. */
    const starters = takeStarters(deck, ['permanent', 'startsInPlay']);
    const threatening = (code) => ['treachery', 'enemy'].includes((MKH.data.card(code) || {}).type_code);
    const inPlay = starters.filter((code) => !threatening(code)).map((code) => playItem(table, code));
    const inThreat = starters.filter(threatening).map((code) => playItem(table, code));
    const inHand = takeStarters(deck, ['startsInHand']);
    /* 12-19 커스텀 조사자 추천기: 조사자 카드의 「시작 자원 · 칸 · 손 크기」 줄도 센다(전에는 찰리 케인의 「칸: 조력자 +3」이 빠져 있었다). */
    /* 12-15 16:27 망령 「기본 약점이 부채라면 시작할 때 자원 3개 들고 시작」: 덱(뽑은 약점 포함)의 구문 「시작 자원: ±n」을 더한다. */
    const startBonus = [investigator.code].concat(starters, deck, inHand).reduce((sum, code) => sum + MKH.auto.startResources(code), 0);
    const seat = {
      id: sheet.id,
      code: investigator.code,
      name: sheet.name || investigator.name,
      portrait: sheet.portrait || investigator.portrait || '',
      deck,
      hand: inHand,
      discard: [],
      play: inPlay,
      threat: inThreat,
      mulligan: true,
      resources: Math.max(0, START_RESOURCES + startBonus),
      damage: sheet.physical || 0,
      horror: sheet.mental || 0,
      /* 12-17 00:31 맞춤형 카드 향상(시트의 custom · customNote) — 카드 창에 연 향상을 보이고, 비용 · 체력 · 정신력 바뀜을 탁자가 쓴다. */
      custom: sheet.custom || {},
      customNote: sheet.customNote || {},
      clues: 0,
      actions: ACTIONS_PER_TURN,
      at: '',
      done: false,
    };
    buildSideDecks(table, seat, sheet);
    startAttachments(table, seat, sheet);
    if (!(seat.attachAsks || []).length) {
      seat.hand = seat.hand.concat(openingHand(deck, OPENING_HAND - seat.hand.length));
    }
    return seat;
  }

  /* ── 카드 밑에 붙이는 카드 ──
     12-17 03:21 팀원 제보 「계획 엄수 구문이 없이 그냥 깡통이네요 — 게임 시작할 때 전술/보급 이벤트 3장 부착하는 효과가 전혀 없어요」 · 망령 「암시장도 그렇고 tts 쪽에 이런거 자동화 되있을텐데 왜 참고도 안 했어」:
     SCED 는 덱 불러오기(DeckImporter cardsWithAttachments — 계획 엄수 · 선조의 지식 · 밀거래 · 환혹 · 섬뜩한 낙인)와 AttachmentHelper(배낭 …)로 다룬다. 여기서는 구문으로:
     「시작 붙이기: …」 카드가 있으면 시작 카드를 뽑기 전에 붙이고(무작위면 탁자가, 고르는 것이면 「고를 것이 있어요」 창 — 다 고를 때까지 첫 손을 미룬다), 붙은 카드는 item.attached([{ code, owner, hidden }]). */
  function startAttachments(table, seat, sheet = {}) {
    seat.play.forEach((item) => {
      const spec = MKH.auto.startAttach(item.code);
      /* ArkhamDB 덱에 고른 붙일 카드가 적혀 있으면(덱 정보 attachments_<번호> — 시트 attachments) 묻지 않고 그대로 붙인다(SCED handleAttachment 와 같게). */
      const chosen = ((sheet.attachments || {})[item.code] || []).filter((code) => seat.deck.includes(code));
      if (spec && chosen.length && !spec.play) {
        chosen.forEach((code) => attachFromDeck(seat, item, code, spec));
        shuffle(seat.deck);
      } else if (spec) {
        addAttachAsk(seat, item, spec);
      }
    });
    if ((seat.attachAsks || []).length) {
      seat.openingLeft = OPENING_HAND - seat.hand.length;
    }
  }

  /* 따로 덱(구문 「시작 따로 덱: <이름> = <찾는 것>( 더하기 <번호>)」 — 조사자 카드 · 시작 플레이 영역 카드): 시트의 따로 덱(ArkhamDB extra_deck — sheet.side)이 있으면 그것을,
     없으면 덱에서 찾는 것에 맞는 카드를 모두 옮겨 섞는다(SCED handleHunchDeck · handleSpiritDeck 와 같게). 장수가 다르면 알린다. */
  function buildSideDecks(table, seat, sheet = {}) {
    const lines = [seat.code]
      .concat(seat.play.map((item) => item.code))
      .flatMap((owner) => MKH.auto.sideDecks(owner).map((line) => Object.assign({ owner }, line)));
    lines.forEach((line) => {
      /* 덱 안에서 고른 것(ArkhamDB attachments_05002 — 직감 덱) → 덱 밖의 따로 덱(extra_deck) → 덱에서 찾는 것에 맞는 카드 모두. */
      const chosen = ((sheet.attachments || {})[line.owner] || []).filter((code) => seat.deck.includes(code));
      const outside = expand(sheet.side || {});
      const matching = (code) =>
        line.plus.includes(code) ||
        (line.spec && attachPool(seat, { attached: [] }, Object.assign({}, line.spec, { distinct: false })).includes(code));
      const picked = chosen.length ? chosen : outside.length ? outside : seat.deck.filter(matching);
      if (picked !== outside) {
        picked.forEach((code) => seat.deck.splice(seat.deck.indexOf(code), 1));
      }
      seat.sideDecks = Object.assign({}, seat.sideDecks, { [line.name]: shuffle(picked.slice()) });
      const want = line.spec ? line.spec.count + line.plus.length : 0;
      log(
        table,
        seat.name +
          ': ' +
          line.name +
          ' ' +
          picked.length +
          '장을 따로 두었어요' +
          (want && picked.length !== want ? ' — 카드 글대로면 ' + want + '장이에요(덱을 확인해 주세요).' : '.'),
      );
    });
  }

  /* 펴 둔 따로 덱 카드를 손으로(손처럼 내기 — 비용 할인은 seat.costCut, 내기 창이 쓴다). 손에서의 자리를 돌려준다. */
  function sideTake(table, seatId) {
    const seat = table.seats[seatId];
    const shown = seat && seat.sideShown;
    if (!shown) {
      return -1;
    }
    seat.hand.push(shown.code);
    seat.costCut = { code: shown.code, by: shown.cut };
    seat.sideTaken = { name: shown.name, code: shown.code };
    delete seat.sideShown;
    moveLog(table, seat.name + ': ' + shown.name + '의 「' + nameOf(shown.code) + '」을(를) 내요(비용 −' + shown.cut + ').', shown.code, { seat });
    return seat.hand.length - 1;
  }

  /* 버린 더미의 카드 하나를 따로 덱 맨 밑에(조 다이아몬드 고대 표식). */
  function sideBury(table, seatId, name, discardIndex) {
    const seat = table.seats[seatId];
    const [code] = seat ? seat.discard.splice(discardIndex, 1) : [];
    if (!code) {
      return;
    }
    seat.sideDecks = Object.assign({}, seat.sideDecks, { [name]: ((seat.sideDecks || {})[name] || []).concat(code) });
    moveLog(table, seat.name + ': 버린 더미의 「' + nameOf(code) + '」을(를) ' + name + ' 맨 밑에 넣었어요.', code, { seat });
  }

  /* 붙일 카드 물음을 건다. 무작위(선조의 지식)는 바로 붙이고 끝낸다. */
  function addAttachAsk(seat, item, spec) {
    if (!spec) {
      return;
    }
    if (spec.random) {
      shuffle(attachPool(seat, item, spec))
        .slice(0, spec.count)
        .forEach((code) => attachFromDeck(seat, item, code, spec));
      shuffle(seat.deck);
      return;
    }
    seat.attachAsks = (seat.attachAsks || []).filter((ask) => ask.uid !== item.uid).concat({ uid: item.uid, spec });
  }

  function hasTraitCode(code, trait) {
    return hasTrait({ code }, trait);
  }

  /* 지금 붙일 수 있는 카드(덱 · 덱 위 n장에서 — 약점은 빼고, 「서로 다른」이면 이미 붙은 이름도 빼고 이름마다 한 장). */
  function attachPool(seat, item, spec) {
    const source = spec.top ? seat.deck.slice(0, spec.top) : seat.deck;
    const taken = new Set((item.attached || []).map((entry) => nameOf(entry.code)));
    const seen = new Set();
    return source.filter((code) => {
      const card = MKH.data.card(code) || {};
      const fits =
        !isWeakness(code) &&
        (!spec.type || card.type_code === spec.type) &&
        (!spec.traits.length || spec.traits.some((trait) => hasTraitCode(code, trait)));
      const name = nameOf(code);
      if (!fits || (spec.distinct && (taken.has(name) || seen.has(name)))) {
        return false;
      }
      seen.add(name);
      return true;
    });
  }

  function attachFromDeck(seat, item, code, spec) {
    seat.deck.splice(seat.deck.indexOf(code), 1);
    item.attached = (item.attached || []).concat({ code, owner: seat.id, hidden: Boolean(spec.hidden) });
  }

  /* 고를 것: [{ seat, item, spec, pool }](플레이 영역에 남은 카드만). */
  function attachAsks(table) {
    return seatList(table).flatMap((seat) =>
      (seat.attachAsks || [])
        .map((ask) => Object.assign({ seat, item: seat.play.find((item) => item.uid === ask.uid) }, ask))
        .filter((ask) => ask.item)
        .map((ask) => Object.assign(ask, { pool: attachPool(ask.seat, ask.item, ask.spec) })),
    );
  }

  /* 고른 카드 하나를 붙인다(「내기」면 비용을 내고 플레이 영역에 — 섬뜩한 낙인). 다 골랐으면 끝낸다. */
  function attachPick(table, seatId, uid, index) {
    const ask = attachAsks(table).find((entry) => entry.seat.id === seatId && entry.uid === uid);
    const code = ask && ask.pool[index];
    if (!code) {
      return;
    }
    const { seat, item, spec } = ask;
    if (spec.play) {
      const cost = (MKH.data.card(code) || {}).cost || 0;
      seat.deck.splice(seat.deck.indexOf(code), 1);
      seat.resources = Math.max(0, seat.resources - cost);
      putInPlay(table, seat, withCustomBonus(seat, playItem(table, code)));
      moveLog(table, seat.name + ': 「' + nameOf(item.code) + '」 — 덱에서 「' + nameOf(code) + '」을(를) 냈어요(자원 ' + cost + ').', code, {
        seat,
      });
      attachDone(table, seatId, uid);
      return;
    }
    attachFromDeck(seat, item, code, spec);
    moveLog(table, seat.name + ': 「' + nameOf(item.code) + '」에 「' + (spec.hidden ? '카드 한 장' : nameOf(code)) + '」을(를) 붙였어요.', code, {
      seat,
    });
    if ((item.attached || []).length >= spec.count || !attachPool(seat, item, spec).length) {
      attachDone(table, seatId, uid);
    }
  }

  /* 고르기를 끝낸다: 덱을 섞고(밑에 쌓은 덱도), 고를 것이 더 없으면 미뤄 둔 첫 손을 뽑는다. */
  function attachDone(table, seatId, uid) {
    const seat = table.seats[seatId];
    const item = seat.play.find((entry) => entry.uid === uid);
    seat.attachAsks = (seat.attachAsks || []).filter((ask) => ask.uid !== uid);
    shuffle(seat.deck);
    if (item && (item.attached || []).some((entry) => entry.hidden)) {
      shuffle(item.attached);
    }
    log(table, seat.name + ': 「' + nameOf(item ? item.code : '') + '」 붙이기를 마쳤어요(덱을 섞었어요).');
    if (!seat.attachAsks.length) {
      delete seat.attachAsks;
      if (seat.openingLeft) {
        seat.hand = seat.hand.concat(openingHand(seat.deck, seat.openingLeft));
        delete seat.openingLeft;
        log(table, seat.name + ': 시작 카드를 뽑았어요.');
      }
    }
  }

  /* 붙은 카드를 손처럼 낸다(계획 엄수 · 배낭): 손으로 옮기고(내는 창은 화면이 연다) 「소진」이면 붙인 카드를 소진. 손에서의 자리를 돌려준다. */
  function takeAttachedToPlay(table, seatId, uid, index) {
    const seat = table.seats[seatId];
    const host = seat && seat.play.find((entry) => entry.uid === uid);
    const rule = host && MKH.auto.attachedPlay(host.code);
    const [attached] = host && rule ? (host.attached || []).splice(index, 1) : [];
    if (!attached) {
      return -1;
    }
    if (rule.exhaust) {
      host.exhausted = true;
    }
    seat.hand.push(attached.code);
    moveLog(
      table,
      seat.name + ': 「' + nameOf(host.code) + '」에 붙은 「' + nameOf(attached.code) + '」을(를) 내요' + (rule.exhaust ? '(소진).' : '.'),
      attached.code,
      { seat },
    );
    return seat.hand.length - 1;
  }

  /* 밀거래(시장 덱): 밑에 쌓은 덱 위 index 장을 자원 1 로 사서 손으로, 함께 펴 본 나머지는 밑으로. */
  function marketBuy(table, seatId, uid, index, peeked) {
    const seat = table.seats[seatId];
    const host = seat && seat.play.find((entry) => entry.uid === uid);
    if (!host) {
      return;
    }
    const attached = host.attached || [];
    const bought = index >= 0 && seat.resources >= 1 ? attached.splice(index, 1)[0] : null;
    if (bought) {
      seat.resources -= 1;
      seat.hand.push(bought.code);
      moveLog(table, seat.name + ': 「' + nameOf(host.code) + '」에서 「' + nameOf(bought.code) + '」을(를) 샀어요(자원 1).', bought.code, { seat });
    }
    const rest = attached.splice(0, Math.max(0, peeked - (bought ? 1 : 0)));
    attached.push(...rest);
    if (rest.length) {
      log(table, seat.name + ': 「' + nameOf(host.code) + '」 — 나머지 ' + rest.length + '장을 시장 덱 밑으로.');
    }
  }

  /* 암시장: 조사자 덱 위에서 한 장씩 table.blackMarket 에(누구나 낼 수 있는 자리). 다음 조사 단계가 시작되면 주인 덱에 섞는다. */
  function blackMarketReveal(table, seatId) {
    const ask = table.marketAsk;
    const seat = table.seats[seatId];
    if (!ask || !seat || !seat.deck.length) {
      return;
    }
    const code = seat.deck.shift();
    table.blackMarket = (table.blackMarket || []).concat({ code, owner: seat.id });
    ask.left -= 1;
    moveLog(table, '암시장: ' + seat.name + '의 덱 위 「' + nameOf(code) + '」을(를) 펴 두었어요.', code, { seat });
    if (ask.left <= 0) {
      delete table.marketAsk;
    }
  }

  function blackMarketTake(table, seatId, index) {
    const seat = table.seats[seatId];
    const [entry] = seat ? (table.blackMarket || []).splice(index, 1) : [];
    if (!entry) {
      return -1;
    }
    seat.hand.push(entry.code);
    moveLog(table, seat.name + ': 암시장의 「' + nameOf(entry.code) + '」을(를) 내요.', entry.code, { seat });
    return seat.hand.length - 1;
  }

  function blackMarketReturn(table) {
    const market = table.blackMarket || [];
    if (!market.length || table.round <= (table.blackMarketRound || 0)) {
      return;
    }
    market.forEach((entry) => {
      const seat = table.seats[entry.owner];
      if (seat) {
        seat.deck.push(entry.code);
      }
    });
    new Set(market.map((entry) => entry.owner)).forEach((owner) => table.seats[owner] && shuffle(table.seats[owner].deck));
    log(table, '암시장: 남은 ' + market.length + '장을 주인의 덱에 섞었어요.');
    delete table.blackMarket;
    delete table.blackMarketRound;
  }

  function newPlace(table, code, row, col) {
    return { uid: nextUid(table), code, row, col, revealed: false, clues: 0, doom: 0 };
  }

  /* 구문에 적힌 칸 → 지금 판의 칸. 진행 단추가 판의 위 · 왼쪽 바깥(음수 칸)에 장소를 놓으면 판 전체를 밀어 두므로(table.shift), 그만큼 더한다. */
  function cellOf(table, row, col) {
    const [rowShift, colShift] = table.shift || [0, 0];
    return [row + rowShift, col + colShift];
  }

  function newPlaceAt(table, code, row, col) {
    return newPlace(table, code, ...cellOf(table, row, col));
  }

  /* 판을 왼쪽 위로 붙인다: 음수 칸에 놓인 장소가 있거나 위 · 왼쪽 줄이 비었으면 판 전체를 그만큼 밀고, 민 양을 적어 둔다. */
  function settleBoard(table) {
    if (!table.places.length) {
      return;
    }
    const rowMove = -Math.min(...table.places.map((place) => place.row));
    const colMove = -Math.min(...table.places.map((place) => place.col));
    if (rowMove || colMove) {
      table.places.forEach((place) => Object.assign(place, { row: place.row + rowMove, col: place.col + colMove }));
      const [rowShift, colShift] = table.shift || [0, 0];
      table.shift = [rowShift + rowMove, colShift + colMove];
    }
  }

  /* SCED 자료에서 조우 덱이 비어 있는 시나리오(준비 주머니에 다 든 것)는 「따로 둔 카드」의 적 · 재앙으로 덱을 만든다. */
  const DECK_TYPES = ['enemy', 'treachery'];

  function encounterCodes(scene) {
    const listed = expand(scene.enc);
    return listed.length ? listed : scene.aside.filter((code) => DECK_TYPES.includes((MKH.data.card(code) || {}).type_code));
  }

  /* 「따로 둔 카드」에서 덱 · 주요사건 · 주요목적으로 꺼내 간 카드 종류들. */
  function movedOut(scene) {
    const threads = THREADS.filter((type) => !scene[type].length);
    return Object.keys(scene.enc).length ? threads : threads.concat(DECK_TYPES);
  }

  function threadCodes(scene, type) {
    const aside = scene.aside.filter((code) => (MKH.data.card(code) || {}).type_code === type);
    return scene[type].length ? scene[type].slice() : Array.from(new Set(aside)).sort();
  }

  /* 처음 놓이는 장소들. 같은 칸에 둘 이상이 놓이는 것은 「둘 중 하나를 무작위로」인 장소라, 하나만 놓고 나머지는 따로 둔 카드로 보낸다. */
  function startPlaces(table, scene) {
    const byCell = new Map();
    shuffle(scene.start.slice()).forEach(([code, row, col]) => {
      const cell = row + ',' + col;
      if (byCell.has(cell)) {
        table.aside.push(code);
      } else {
        byCell.set(cell, newPlace(table, code, row, col));
      }
    });
    return Array.from(byCell.values());
  }

  /* ── 조각 02_setup.js — 시나리오 세팅 구문 · 더미 · 진행 중 동작 ── */
  /* ── 시나리오 세팅 구문(구문 DB 의 「세팅: …」 · 「시작 적: …」 · 「알림: …」 줄)을 적힌 차례대로 실행한다 ──
     12-09 망령 「시나리오 자동화도 기본 DB 에서 작업해」: TTS 도우미 스크립트가 하던 준비를 시나리오마다 코드로 짜지 않고, 아래 동작 몇 가지의 조합으로 DB 에 적는다. */
  function takeAside(table, code) {
    const index = table.aside.indexOf(code);
    if (index >= 0) {
      table.aside.splice(index, 1);
    }
    return index >= 0;
  }

  function takeFromDeck(table, code) {
    const index = table.enc.deck.indexOf(code);
    if (index >= 0) {
      table.enc.deck.splice(index, 1);
    }
    return index >= 0;
  }

  /* 어디에 있든 꺼낸다: 따로 둔 카드 → 조우 덱 → 주요목적 · 주요사건 줄. */
  function takeAnywhere(table, code) {
    return takeAside(table, code) || takeFromDeck(table, code) || THREADS.some((thread) => takeFromThread(table, thread, code));
  }

  function takeFromThread(table, thread, code) {
    const index = table[thread].codes.indexOf(code);
    if (index >= 0) {
      table[thread].codes.splice(index, 1);
    }
    return index >= 0;
  }

  /* 더미 어딘가에 든 그 카드 한 장을 꺼낸다(판에 놓을 장소가 아직 더미에 남아 있을 때 겹쳐 생기지 않게). */
  function takeFromPiles(table, code) {
    const pile = (table.piles || []).find((item) => item.codes.includes(code));
    if (pile) {
      pile.codes.splice(pile.codes.indexOf(code), 1);
    }
    return Boolean(pile);
  }

  function placesWith(table, codes) {
    return table.places.filter((place) => codes.includes(place.code));
  }

  /* 장소 놓기: 적힌 것 중 하나를 무작위로 그 칸에 놓는다(이미 판에 있으면 칸만 옮긴다). 「나머지 빼기」면 안 고른 것을 게임에서 뺀다. */
  function stepPlace(table, step) {
    const chosen = shuffle(step.codes.slice())[0];
    const present = placesWith(table, step.codes)[0];
    (step.dropRest ? step.codes : [chosen]).forEach((code) => takeAside(table, code) || takeFromPiles(table, code));
    if (step.dropRest) {
      table.places = table.places.filter((place) => place === present || !step.codes.includes(place.code));
    }
    if (present) {
      const [row, col] = cellOf(table, step.row, step.col);
      Object.assign(present, { row, col });
    } else {
      table.places.push(newPlaceAt(table, chosen, step.row, step.col));
    }
  }

  /* 장소 빼기: 판에 놓인 것 중 무작위 n곳을 게임에서 뺀다. */
  function stepDropPlaces(table, step) {
    const gone = shuffle(placesWith(table, step.codes)).slice(0, step.count);
    table.places = table.places.filter((place) => !gone.includes(place));
    gone.forEach((place) => log(table, '세팅: 장소 「' + nameOf(place.code) + '」을(를) 게임에서 뺐어요.'));
  }

  /* 장소 밑에: 조우 덱 맨 위 n장과 적힌 카드를 섞어, 적힌 장소들 밑에 한 장씩 뒤집어 둔다. */
  function stepUnder(table, step) {
    step.extra.forEach((code) => takeAside(table, code));
    const pile = shuffle(table.enc.deck.splice(0, step.count).concat(step.extra));
    placesWith(table, step.codes).forEach((place) => {
      place.under = (place.under || []).concat(pile.splice(0, 1));
    });
    table.aside.push(...pile);
  }

  /* 카드 놓기: 적힌 카드를 섞어 적힌 장소들에 한 장씩 놓는다(판에서는 적처럼 다룬다). 단서 수가 적혀 있으면 그 위에 얹는다. */
  /* 카드 놓기의 자리: 장소 번호, 또는 「칸:행,열」(준비 때의 칸 — 무작위로 놓인 장소를 자리로 가리킬 때). */
  const CELL_MARK = '칸:';

  function spreadPlaces(table, codes) {
    const cells = codes
      .filter((code) => code.startsWith(CELL_MARK))
      .map((code) => cellOf(table, ...code.slice(CELL_MARK.length).split(',').map(Number)).join(','));
    return table.places.filter((place) => codes.includes(place.code) || cells.includes(place.row + ',' + place.col));
  }

  /* 12-09 「회합」 2인 시험: 리타 챈들러(이야기 자산)가 적으로 놓였다 — 적이 아닌 카드는 그 장소에 부착한다(장소 창에서 조사자가 가져갈 수 있다). */
  function stepSpread(table, step) {
    const cards = shuffle(step.cards.slice());
    spreadPlaces(table, step.codes).forEach((place) => {
      const code = cards.shift();
      if (!code) {
        return;
      }
      takeAside(table, code);
      if ((MKH.data.card(code) || {}).type_code !== 'enemy') {
        place.attach = (place.attach || []).concat(code);
        return;
      }
      const clues = MKH.auto.count(step.clues, table.order.length);
      table.enemies.push({ uid: nextUid(table), code, damage: 0, exhausted: false, at: place.uid, engaged: '', clues });
    });
  }

  /* 대표 조사자(차례의 첫 자리)의 위협 영역에 따로 둔 카드를 놓는다. */
  function stepLeadThreat(table, step) {
    const seat = table.seats[table.order[0]];
    if (seat && takeAside(table, step.code)) {
      seat.threat.push({ uid: nextUid(table), code: step.code, exhausted: false, tokens: 0 });
      log(table, '「' + nameOf(step.code) + '」을(를) ' + seat.name + '의 위협 영역에 놓았어요.');
    }
  }

  /* 주요사건 무작위: 적힌 주요사건 중 하나만, 그것들이 있던 첫 자리에 남기고 나머지는 뺀다. */
  function stepAgenda(table, step) {
    const keep = shuffle(step.codes.slice())[0];
    const first = table.agenda.codes.findIndex((code) => step.codes.includes(code));
    table.agenda.codes = table.agenda.codes.filter((code) => !step.codes.includes(code));
    table.agenda.codes.splice(Math.max(0, first), 0, keep);
  }

  /* 빼기 무작위: 따로 둔 카드 중 적힌 것에서 무작위 n장을 게임에서 뺀다. */
  function stepDropAside(table, step) {
    shuffle(step.codes.filter((code) => table.aside.includes(code)))
      .slice(0, step.count)
      .forEach((code) => takeAside(table, code));
  }

  /* 시작 적: 조우 덱에서 그 적을 (수)만큼 꺼내 적힌 장소 중 판에 있는 곳에 차례로 놓는다. 파멸이 적혀 있으면 그 적 위에 얹는다. */
  function stepStartEnemies(table, step) {
    const spots = placesWith(table, step.places).sort((left, right) => step.places.indexOf(left.code) - step.places.indexOf(right.code));
    spots.slice(0, Math.max(0, MKH.auto.count(step.count, table.order.length))).forEach((place) => {
      const index = table.enc.deck.indexOf(step.code);
      if (index >= 0) {
        table.enc.deck.splice(index, 1);
      }
      /* 12-09: 따로 둔 카드에 있는 적(「회합」의 구울 사제)도 꺼내 놓는다. 그 장소에 조사자가 있으면 첫 조사자와 교전(사냥감 규칙은 적 창에서 바꾼다). */
      if (index >= 0 || takeAside(table, step.code) || takeFromPiles(table, step.code)) {
        const skip = [KEYWORD_ALOOF, KEYWORD_MASSIVE].some((word) => MKH.auto.hasKeyword(step.code, word));
        const here = skip ? null : seatList(table).find((seat) => seat.at === place.uid);
        table.enemies.push({
          uid: nextUid(table),
          code: step.code,
          damage: 0,
          exhausted: false,
          at: place.uid,
          engaged: here ? here.id : '',
          doom: step.doom,
        });
        log(table, '「' + nameOf(step.code) + '」을(를) 「' + nameOf(place.code) + '」에 놓았어요.');
      }
    });
  }

  /* 알림: 자동으로 못 하는 준비(기록지를 봐야 하는 갈림 등)를 기록에 남겨 손으로 하게 한다. */
  function stepNotice(table, step) {
    log(table, '알림 — ' + step.text.replace(/\{(\w+)\}/g, (whole, code) => '「' + nameOf(code) + '」'));
  }

  /* 조우 덱에 섞기: 따로 둔 카드에서 꺼내 조우 덱에 섞는다. */
  function stepIntoDeck(table, step) {
    step.codes.forEach((code) => takeAside(table, code));
    table.enc.deck = shuffle(table.enc.deck.concat(step.codes));
  }

  function stepSeatClues(table, step) {
    seatList(table).forEach((seat) => (seat.clues += step.count));
  }

  function stepToVictory(table, step) {
    step.codes.forEach((code) => {
      takeAside(table, code);
      table.victory.push(code);
    });
  }

  /* ── 더미: 시나리오가 따로 쌓아 두고 차례로 뽑는 카드들(지하묘지 덱 · 사교도 덱 · 탐사 덱 …). table.piles = [{ name, codes: [맨 위부터] }] ──
     (이름을 열쇠로 쓰지 않는다 — 웹툴 방 상태의 열쇠에 한글 이름을 쓰면 저장되지 않는다.)
     12-09 「운명의 실타래 · 지하묘지처럼 덱을 차례로 뽑는 것」을 구문으로 적을 수 있게. */
  function pileOf(table, name) {
    table.piles = table.piles || [];
    if (!table.piles.some((pile) => pile.name === name)) {
      table.piles.push({ name, codes: [] });
    }
    return table.piles.find((pile) => pile.name === name).codes;
  }

  /* 더미 만들기: 적힌 카드를 따로 둔 카드(없으면 조우 덱)에서 꺼내 쌓는다(「차례대로」가 없으면 섞는다). */
  function stepPile(table, step) {
    const taken = step.codes.filter((code) => takeAnywhere(table, code));
    pileOf(table, step.name).push(...(step.ordered ? taken : shuffle(taken)));
  }

  /* 둘 중 하나: 적힌 두 묶음 중 하나를 무작위로 골라 적힌 차례대로 쌓는다(안 고른 묶음에만 있는 카드는 게임에서 뺀다). */
  function stepPileEither(table, step) {
    const chosen = shuffle(step.lists.slice())[0];
    step.lists.flat().forEach((code) => takeAnywhere(table, code));
    pileOf(table, step.name).push(...chosen);
  }

  function stepPileMove(table, step) {
    pileOf(table, step.to).push(...pileOf(table, step.name).splice(0, step.count));
  }

  /* 장소 거두기: 판에 놓인 그 장소를 따로 둔 카드로 되돌린다. */
  function stepPickUp(table, step) {
    placesWith(table, step.codes).forEach((place) => table.aside.push(place.code));
    table.places = table.places.filter((place) => !step.codes.includes(place.code));
  }

  /* 장소 섞어 놓기: 적힌 장소를 섞어 적힌 칸들에 차례로 한 곳씩 놓는다(칸보다 많으면 남은 것은 따로 둔 카드에). */
  function stepScatter(table, step) {
    const codes = shuffle(step.codes.slice());
    step.cells.forEach(([row, col]) => {
      const code = codes.shift();
      if (code && takeAside(table, code)) {
        table.places.push(newPlaceAt(table, code, row, col));
      }
    });
  }

  /* 주요목적 · 주요사건 남기기: 적힌 것만 그 줄에 남긴다(따로 둔 카드에 있으면 꺼내 온다). */
  /* 12-10 망령 「다른 시나리오도 테스트」: 깨어난 악몽은 SCED 가 주요목적 세 장을 「시나리오」 더미에 넣어 둬서 주요목적 칸이 비었다 —
     더미에 든 카드도 꺼내 오고, 그래서 빈 더미는 거둔다. */
  function stepKeepThread(table, step) {
    const touched = step.codes.map((code) => (takeAside(table, code) ? '' : pileNameTaken(table, code))).filter(Boolean);
    table.piles = (table.piles || []).filter((pile) => pile.codes.length || !touched.includes(pile.name));
    table[step.thread].codes = step.codes.slice();
  }

  /* 더미에서 그 카드를 꺼낸다: 꺼낸 더미의 이름(없으면 ''). */
  function pileNameTaken(table, code) {
    const pile = (table.piles || []).find((item) => item.codes.includes(code));
    return pile && takeFromPiles(table, code) ? pile.name : '';
  }

  /* 주요목적 따로 두기: 주요목적 줄에 남은 카드를 모두 따로 둔 카드로 보낸다(주요목적을 더미로 따로 쓰는 시나리오). */
  function stepThreadAside(table, step) {
    table.aside.push(...table[step.thread].codes.splice(0));
  }

  /* 수치: 탁자에 이름 붙은 수치 칸을 둔다(깊이 · 경보 단계 …). table.counters = [{ name, value }] */
  function stepCounter(table, step) {
    const players = Math.max(1, table.order.length);
    const value = step.few !== null && players <= 2 ? step.few : step.value * (step.per ? players : 1);
    const kept = (table.counters || []).filter((one) => one.name !== step.name);
    table.counters = kept.concat({ name: step.name, value });
  }

  /* 더미 밑 n장과 섞기: 더미의 맨 밑 n장에 적힌 카드를 섞어 다시 맨 밑에 둔다. */
  function stepPileBottom(table, step) {
    const pile = pileOf(table, step.name);
    step.codes.forEach((code) => takeAside(table, code));
    const tail = pile.splice(Math.max(0, pile.length - step.count));
    pile.push(...shuffle(tail.concat(step.codes)));
  }

  /* 더미에서 놓기: 더미 맨 위(「밑에서」면 맨 밑) 카드를 그 칸에 장소로 놓는다. */
  function stepPilePlace(table, step) {
    const pile = pileOf(table, step.name);
    const code = step.bottom ? pile.pop() : pile.shift();
    if (code) {
      table.places.push(newPlaceAt(table, code, step.row, step.col));
    }
  }

  /* 더미 빼기: 더미 맨 위 n장을 게임에서 뺀다. */
  function stepPileDrop(table, step) {
    pileOf(table, step.name).splice(0, table.order.length >= 3 ? step.many : step.count);
  }

  /* 더미 맨 위 카드를 뽑아 「따로 둔 카드」로 꺼낸다(거기서 판에 놓는다). 뽑은 카드의 자리를 돌려준다. */
  function drawPile(table, name) {
    const code = pileOf(table, name).shift();
    if (!code) {
      return -1;
    }
    /* 12-17 01:08 「한밤의 가면 사교도 들도 출현이 없음」: 더미에서 뽑은 적이 출현을 적고 있으면(다운타운 · 빈 장소 …) 따로 두지 않고 바로 출현시킨다. */
    const card = MKH.data.card(code) || {};
    const spawns = MKH.auto.spawnPlace(code).replace(/.* 아니면 그대로$/, '') || MKH.auto.spawnTrait(code) || MKH.auto.spawnPick(code);
    if (card.type_code === 'enemy' && spawns && autoOn(table)) {
      log(table, '더미 「' + name + '」에서 「' + nameOf(code) + '」을(를) 뽑았어요.');
      table.enemies.push(drawnEnemy(table, code, table.seats[table.active] || table.seats[table.order[0]]));
      return -1;
    }
    table.aside.push(code);
    log(table, '더미 「' + name + '」에서 「' + nameOf(code) + '」을(를) 뽑았어요.');
    return table.aside.length - 1;
  }

  /* 탐사(잊힌 시대): 더미 위에서부터, 지금 장소와 이어진 장소이거나 장소가 아닌 카드가 나올 때까지 넘긴다. 넘긴 카드는 더미에 도로 섞는다. 행동 1. */
  function explorePile(table, seat, name) {
    if (ruleBarred(table, seat, '탐사', '여기서 탐사할 수 없어요')) {
      return -1;
    }
    const pile = pileOf(table, name);
    const here = placeOf(table, seat.at);
    const wanted = ((here && MKH.data.locationLinks(here.code)) || []).flatMap((link) => link.connections);
    const fits = (code) => {
      const links = MKH.data.locationLinks(code);
      return (MKH.data.card(code) || {}).type_code !== 'location' || !links || !wanted.length || links.some((link) => wanted.includes(link.icon));
    };
    const index = pile.findIndex(fits);
    if (index < 0) {
      log(table, seat.name + ': 탐사 — 맞는 카드가 없어요.');
      return -1;
    }
    /* 12-20 흔들다리 · 무너진 통로 · 갈림길 「탐사하려 할 때」 · 뱀 소굴 「탐사한 뒤」: 떠나기 전 장소의 강제. */
    exploreForced(table, seat, here, '탐사할 때');
    const [code] = pile.splice(index, 1);
    pile.splice(0, pile.length, ...shuffle(pile));
    spendAction(seat, true);
    log(table, seat.name + ': 탐사 — ' + index + '장을 넘기고 「' + nameOf(code) + '」을(를) 찾았어요.');
    const found = exploreFound(table, seat, here, code);
    exploreForced(table, seat, here, '탐사 뒤');
    return found;
  }

  /* 12-17 04:16 망령 「잊힌 시대 탐험이라던지 등등도」: 탐사로 찾은 카드 — 장소면 지금 장소 옆 빈 칸에 놓고 그리로 이동(단서도 — 공개 면으로 들어온다),
     재앙 · 적이면 조우 카드처럼 공개(폭로 · 출현). 빈 칸이 없거나 지금 장소가 없으면 전처럼 따로 둔 카드로 꺼내 놓을 자리를 고른다(돌려주는 자리). */
  function exploreFound(table, seat, here, code) {
    const isPlace = (MKH.data.card(code) || {}).type_code === 'location';
    const [cell] = here && isPlace ? cellsNear(table, here) : [];
    if (isPlace && cell) {
      const place = newPlace(table, code, ...cell);
      table.places.push(place);
      moveSeat(table, seat, place.uid, false);
      settleBoard(table);
      autoLog(table, seat.name + ': 탐사 — 「' + nameOf(code) + '」을(를) 옆에 놓고 그리로 이동했어요.');
      return -1;
    }
    if (!isPlace) {
      table.enc.deck.unshift(code);
      drawEncounter(table, seat, true);
      return -1;
    }
    table.aside.push(code);
    return table.aside.length - 1;
  }

  /* 따로 둔 카드 한 장을 더미에 넣고 섞는다(더미가 없으면 만든다). */
  function asideToPile(table, asideIndex, name) {
    const [code] = table.aside.splice(asideIndex, 1);
    pileOf(table, name).push(code);
    shufflePile(table, name);
    log(table, '「' + nameOf(code) + '」을(를) 더미 「' + name + '」에 넣었어요.');
  }

  /* 따로 둔 카드 한 장을 조우 덱에 섞는다. */
  function asideToDeck(table, asideIndex) {
    const [code] = table.aside.splice(asideIndex, 1);
    table.enc.deck = shuffle(table.enc.deck.concat(code));
    log(table, '「' + nameOf(code) + '」을(를) 조우 덱에 섞었어요.');
  }

  function shufflePile(table, name) {
    const codes = pileOf(table, name);
    codes.splice(0, codes.length, ...shuffle(codes));
    log(table, '더미 「' + name + '」을(를) 섞었어요.');
  }

  /* ── 진행 중에 쓰는 동작(「진행 단추」가 주로 쓴다 — 준비 줄에 적어도 된다) ── */
  /* 수치 올리기 · 내리기: 그 이름의 수치 칸을 고친다(없으면 0 에서 만든다). */
  function stepCounterBy(table, step) {
    table.counters = table.counters || [];
    if (!table.counters.some((item) => item.name === step.name)) {
      table.counters.push({ name: step.name, value: 0 });
    }
    const counter = table.counters.find((item) => item.name === step.name);
    counter.value += step.by;
    log(table, '수치 「' + step.name.replace(/_/g, ' ') + '」 → ' + counter.value);
  }

  /* 더미 뽑기: 맨 위 n장을 따로 둔 카드로 꺼낸다. */
  function stepPileDraw(table, step) {
    Array.from({ length: step.count }).forEach(() => drawPile(table, step.name));
  }

  /* 더미에서 조우 덱에 섞기: 맨 위 n장을 조우 덱에 섞는다. */
  function stepPileIntoDeck(table, step) {
    const taken = pileOf(table, step.name).splice(0, step.count);
    table.enc.deck = shuffle(table.enc.deck.concat(taken));
    log(table, '더미 「' + step.name.replace(/_/g, ' ') + '」에서 ' + taken.length + '장을 조우 덱에 섞었어요.');
  }

  /* 장소 없애기: 판에 놓인 그 장소를 게임에서 뺀다(조사자 · 적은 판 밖으로). */
  /* 조사자 이동: 모든 조사자를 그 장소로 옮긴다(행동을 쓰지 않는다 — 주요목적이 넘어가며 옮기는 것). 그 장소가 판에 없으면 그대로. */
  /* 12-10 망령 「다른 시나리오도 테스트」: 차원 너머의 보이지 않는 존재는 던위치 마을이 두 판(02242 · 02243) 중 하나로 깔리고,
     돌아온 판은 장소가 부제 붙은 새 번호(마을 광장 51033)로 바뀌어 적힌 번호로는 시작 장소를 못 찾았다 —
     적힌 번호가 판에 없으면 같은 영어 이름의 장소가 판에 꼭 하나일 때만 거기로 본다(stepSeatsTo). */
  function sameLocation(left, right) {
    const one = MKH.data.card(left) || {};
    const other = MKH.data.card(right) || {};
    return Boolean(one.name_en) && one.name_en === other.name_en;
  }

  /* 12-10 망령 「다른 시나리오도 테스트」: 163개를 펴 보니 시작 장소가 적히지 않은 시나리오가 많았다 —
     판에 장소가 하나뿐이면 거기가 시작 장소다(규칙상 조사자는 판 위의 장소에서 시작한다). 아무도 서 있지 않을 때만. */
  function startAtOnlyPlace(table) {
    const seats = seatList(table);
    if (table.places.length !== 1 || !seats.length || seats.some((seat) => seat.at)) {
      return;
    }
    stepSeatsTo(table, { code: table.places[0].code });
    log(table, '조사자는 판에 하나뿐인 「' + nameOf(table.places[0].code) + '」에서 시작해요.');
  }

  /* 12-14 망령 「하나부터 전부 다 검토」(117개를 펴 보니 51개는 조사자가 아무 데도 안 놓였다): 시작 장소를 모르는 시나리오는 펴자마자 알린다 —
     탁자가 짐작해 놓지 않는다. 안내서의 시작 장소를 누르면 「모두 여기서 시작」이 뜬다(table.js openPlace). */
  function tellUnplaced(table) {
    if (table.places.length && seatList(table).some((seat) => !seat.at)) {
      log(table, '알림 — 시작 장소가 정해져 있지 않아요. 판 위 띠의 「모두의 시작 장소 고르기」로 정해 주세요.');
    }
  }

  /* 12-10 미스캐토닉 박물관 2인 시험: 박물관 입구에 세웠는데 공개 전이라 단서가 없었다(회합의 서재도 같았다) — 조사자가 선 장소는 공개한다(규칙). */
  /* 12-14 조건에 따라 갈리는 시작 장소(어스레한 카르코사 — 그 장소가 무작위 더미에 있다): 장소가 판에 없으면 말없이 넘어가지 않고 어느 장소인지 알린다. */
  function stepSeatsTo(table, step) {
    const namesakes = table.places.filter((item) => sameLocation(item.code, step.code));
    const place = table.places.find((item) => item.code === step.code) || (namesakes.length === 1 ? namesakes[0] : null);
    if (!place) {
      log(table, '알림 — 조사자들이 설 장소 「' + nameOf(step.code) + '」이(가) 아직 판에 없어요. 그 장소를 놓은 뒤 조사자를 거기에 세워 주세요.');
      return;
    }
    seatList(table).forEach((seat) => (seat.at = place.uid));
    table.startedAt = table.startedAt || place.uid;
    if (!place.revealed) {
      toggleReveal(table, place);
    }
  }

  /* 단서 쓰기: 조사자들이 모아서 쓴다(「인원」이면 조사자 수 × 적힌 수). 차례 순서대로 가진 만큼 덜어 낸다 — 모자라면 있는 만큼만. */
  function stepSpendClues(table, step) {
    let left = step.perInvestigator ? step.count * table.order.length : step.count;
    seatList(table).forEach((seat) => {
      const paid = Math.min(seat.clues, left);
      seat.clues -= paid;
      left -= paid;
    });
  }

  /* 그 장소의 조사자들이 단서를 모아 쓴다. 모자라면 쓰지 않고 false — 진행 단추가 거기서 멈춘다(pressSceneButton). */
  function stepSpendCluesAt(table, step) {
    const place = table.places.find((item) => item.code === step.code);
    const here = place ? seatList(table).filter((seat) => seat.at === place.uid) : [];
    const need = step.perInvestigator ? step.count * table.order.length : step.count;
    const have = here.reduce((sum, seat) => sum + seat.clues, 0);
    if (have < need) {
      log(table, '알림 — 「' + nameOf(step.code) + '」의 조사자들이 가진 단서가 ' + have + '개라 ' + need + '개를 낼 수 없어요.');
      return false;
    }
    let left = need;
    here.forEach((seat) => {
      const paid = Math.min(seat.clues, left);
      seat.clues -= paid;
      left -= paid;
    });
    log(table, '「' + nameOf(step.code) + '」의 조사자들이 단서 ' + need + '개를 냈어요.');
    return true;
  }

  function stepDiscardEnemiesAt(table, step) {
    const spots = placesWith(table, step.codes).map((place) => place.uid);
    const gone = table.enemies.filter((enemy) => spots.includes(enemy.at));
    table.enemies = table.enemies.filter((enemy) => !gone.includes(enemy));
    table.enc.discard.push(...gone.map((enemy) => enemy.code));
    gone.forEach((enemy) => log(table, '「' + nameOf(enemy.code) + '」을(를) 조우 버린 더미에 놓았어요.'));
  }

  /* 12-17 06:53 「Discard each enemy in play.」: 판의 적 모두(따로 둔 · 판 밖의 적 포함)를 조우 버린 더미로. */
  function stepDiscardAllEnemies(table) {
    const gone = table.enemies.splice(0);
    table.enc.discard.push(...gone.map((enemy) => enemy.code));
    if (gone.length) {
      log(table, '판의 적 ' + gone.map((enemy) => '「' + nameOf(enemy.code) + '」').join(' · ') + '을(를) 조우 버린 더미에 놓았어요.');
    }
  }

  function stepRemovePlaces(table, step) {
    placesWith(table, step.codes).forEach((place) => clearPlace(table, place));
  }

  /* 12-22 망령 「차례대로 전부」: 뒷면이 장소를 치울 때 — 공개했고 승점이 있고 단서가 없으면 승점 더미로, 아니면 따로 둔다. */
  function clearPlace(table, place) {
    if (!place.revealed || !(MKH.data.card(place.code) || {}).victory || place.clues) {
      removePlace(table, place);
      return;
    }
    table.victory.push(liftPlace(table, place).code);
    log(table, '장소 「' + nameOf(place.code) + '」을(를) 승점 더미로 옮겼어요.');
  }

  /* 장소 공개: 아직 공개 전인 그 장소를 공개한다(단서를 놓는다). */
  function stepRevealPlaces(table, step) {
    placesWith(table, step.codes)
      .filter((place) => !place.revealed)
      .forEach((place) => toggleReveal(table, place));
  }

  function stepPlaceDoom(table, step) {
    placesWith(table, step.codes).forEach((place) => (place.doom = Math.max(0, place.doom + step.by)));
  }

  /* 따로 두기: 어디에 있든(조우 덱 · 버린 더미 · 줄) 꺼내 따로 둔 카드에 둔다. 이미 따로 둔 카드면 그대로. */
  /* 12-20 진홍색 열쇠 「붉은 장갑을 낀 남자를 플레이 밖에 따로 둔다」: 판의 적이면 판에서 거둬 따로 둔다(붙은 카드는 버림). */
  function stepSetAside(table, step) {
    step.codes.forEach((code) => {
      const index = table.enc.discard.indexOf(code);
      if (index >= 0) {
        table.enc.discard.splice(index, 1);
      }
      const enemy = index < 0 && table.enemies.find((item) => item.code === code);
      if (enemy) {
        shedAttached(table, enemy);
        table.enemies = table.enemies.filter((item) => item !== enemy);
      }
      if (index >= 0 || enemy || takeAnywhere(table, code)) {
        table.aside.push(code);
      }
    });
  }

  /* 주요사건 · 주요목적 빼기: 적힌 카드를 그 줄에서 게임 밖으로 뺀다(날짜에 따라 안 쓰는 판본 등). */
  function stepDropThread(table, step) {
    step.codes.forEach((code) => takeFromThread(table, step.thread, code));
  }

  /* 판 치우기: 판의 장소를 모두 따로 둔 카드로 보내고, 판에 있던 적은 조우 버린 더미로 보낸다(지역을 옮겨 가는 시나리오). 조사자는 판 밖으로. */
  function stepClearBoard(table) {
    table.aside.push(...table.places.map((place) => place.code));
    table.enc.discard.push(...table.enemies.map((enemy) => enemy.code));
    table.places = [];
    table.enemies = [];
    seatList(table).forEach((seat) => (seat.at = ''));
    log(table, '판을 치웠어요 — 장소는 따로 둔 카드로, 적은 조우 버린 더미로 갔어요.');
  }

  /* 게임에서 빼기: 조우 덱 · 버린 더미 · 판 위의 적 가운데 적힌 카드를 모두 없앤다(따로 둔 카드는 건드리지 않는다). */
  function stepPurge(table, step) {
    const stays = (code) => !step.codes.includes(code);
    table.enc.deck = table.enc.deck.filter(stays);
    table.enc.discard = table.enc.discard.filter(stays);
    table.enemies = table.enemies.filter((enemy) => stays(enemy.code));
    /* 12-20 운명의 언덕 주요목적 「따로 둔 세스 비숍을 게임에서 뺀다」: 따로 둔 카드에서도. */
    table.aside = table.aside.filter(stays);
  }

  /* 따로 둔 카드에서 조우 덱에 섞기: 따로 둔 카드에 있는 것만 꺼내 섞는다(여러 번 눌러도 늘어나지 않는다). */
  function stepAsideIntoDeck(table, step) {
    const taken = step.codes.filter((code) => takeAside(table, code));
    table.enc.deck = shuffle(table.enc.deck.concat(taken));
  }

  /* 12-17 05:16 팀원 제보 「지하 세계의 포식자를 시작할 때 무작위로 조우 세트 4개 중 하나를 골라서 조우 덱에 섞어넣는 과정이 생략」:
     따로 둔 카드 가운데 적힌 세트들 중 무작위 하나의 카드를 모두 조우 덱에 섞는다. 나머지 세트는 따로 둔 채로. */
  function stepAsideSetIntoDeck(table, step) {
    const setOf = (code) => (MKH.data.card(code) || {}).encounter_code;
    const present = step.sets.filter((set) => table.aside.some((code) => setOf(code) === set));
    const chosen = shuffle(present.slice())[0];
    if (!chosen) {
      log(table, '알림 — 따로 둔 카드에 섞을 조우 세트(' + step.sets.join(' · ') + ')가 없어요. 손으로 골라 조우 덱에 섞어 주세요.');
      return;
    }
    const taken = table.aside.filter((code) => setOf(code) === chosen);
    table.aside = table.aside.filter((code) => setOf(code) !== chosen);
    table.enc.deck = shuffle(table.enc.deck.concat(taken));
    const name = ((MKH.data.state.meta || {}).encounters || {})[chosen];
    log(table, '무작위로 고른 조우 세트 「' + ((name && name.name) || chosen) + '」 ' + taken.length + '장을 조우 덱에 섞었어요.');
  }

  /* 「~ 적이 나올 때까지 조우 덱 맨 위를 버린다. 그 적을 X 에 출현(대표 조사자가 뽑는다)」(아컴의 숲 · 구울이 나타나다 · 어둠 속으로 뒷면).
     찾는 것은 영어 특성이나 「적」. where = 장소 번호면 거기에, 「대표」면 대표 조사자가 뽑은 것처럼(출현 글대로). 덱이 바닥나면 알림. */
  function stepDigEnemy(table, step) {
    const want = table.order.length >= 3 ? step.many : step.count;
    const fits = (code) => (MKH.data.card(code) || {}).type_code === 'enemy' && (step.find === '적' || hasTraitCode(code, step.find));
    const found = [];
    const thrown = [];
    while (found.length < want && table.enc.deck.length) {
      const top = table.enc.deck.shift();
      (fits(top) ? found : thrown).push(top);
    }
    table.enc.discard.push(...thrown);
    const tossed = thrown.length ? '조우 덱에서 ' + thrown.map((code) => '「' + nameOf(code) + '」').join(' · ') + '을(를) 버렸어요' : '';
    if (tossed) {
      log(table, tossed + '.');
    }
    found.forEach((code) => digSpawn(table, code, step));
    if (found.length < want) {
      log(table, '알림 — 조우 덱이 바닥나 찾는 적(' + step.find + ')이 모자라요. 카드 글대로 손으로 해 주세요.');
    }
  }

  function digSpawn(table, code, step) {
    const lead = table.seats[table.order[0]];
    if (step.where === '대표') {
      const enemy = drawnEnemy(table, code, lead);
      enemy.doom = (enemy.doom || 0) + step.doom;
      if (step.tired) {
        Object.assign(enemy, { exhausted: true, engaged: '' });
      }
      table.enemies.push(enemy);
      log(table, (lead ? lead.name + '이(가) ' : '') + '「' + nameOf(code) + '」을(를) 뽑았어요.');
      return;
    }
    const place = placeOf(table, step.where) || placesWith(table, [step.where])[0];
    const here = place && seatList(table).find((seat) => seat.at === place.uid);
    const skip = [KEYWORD_ALOOF, KEYWORD_MASSIVE].some((word) => MKH.auto.hasKeyword(code, word));
    table.enemies.push({
      uid: nextUid(table),
      code,
      damage: 0,
      exhausted: Boolean(step.tired),
      at: place ? place.uid : lead ? lead.at : '',
      engaged: here && !skip && !step.tired ? here.id : '',
      doom: step.doom,
    });
    log(
      table,
      '「' +
        nameOf(code) +
        '」이(가) ' +
        (place ? '「' + nameOf(place.code) + '」에 ' : '') +
        '출현했어요' +
        (step.doom ? ' — 파멸 ' + step.doom : '') +
        '.',
    );
  }

  /* 따로 둔 장소를 연결 기호로 이어진 장소 옆 빈 칸에 놓는다(이어진 곳을 모르면 빈 칸이 있는 첫 장소 옆). 이미 판에 있으면 그대로.
     판이 여럿인 이름(codes 가 여럿)은 따로 둔 카드 · 더미에 있는 쪽을. 따로 둔 곳에 없으면 놓지 않고 알린다. */
  function stepPlaceLinked(table, step) {
    if (placesWith(table, step.codes).length) {
      return;
    }
    const code = step.codes.find((each) => takeAside(table, each) || takeFromPiles(table, each));
    if (!code) {
      log(table, '알림 — 따로 둔 카드 · 더미에 장소 「' + nameOf(step.codes[0]) + '」이(가) 없어요. 뒷면 글대로 손으로 놓아 주세요.');
      return;
    }
    /* 12-19 19:26 망령 「의식 장소는 … 가운데 장소랑 연결된 건데, 위쪽 아컴 숲이랑 일자로 연결된 것처럼 헷갈리게 배치해요」:
       이어진 장소의 위아래 · 옆이 다 차 있으면 이어지지 않은 다른 장소 옆(일자로 늘어선 것처럼 보인다)이 아니라 이어진 장소의 대각선 칸에 놓는다. */
    const roomy = (place) => cellsNear(table, place).length > 0;
    /* 12-20 신기루 「따로 둔 장소를 판에」: 「@ 여기」면 뒤집은 그 장소 옆에(신기루 장소에는 연결 기호가 없다). */
    const linked = step.where ? placesWith(table, [step.where]) : table.places.filter((place) => linkedPlaces(place.code, code));
    const beside = linked.find(roomy);
    const corner = beside ? null : linked.find((place) => cornersNear(table, place).length);
    const near = beside || corner || table.places.find(roomy);
    const cells = corner ? cornersNear(table, corner) : near ? cellsNear(table, near) : [];
    const [row, col] = cells[0] || [0, Math.max(-1, ...table.places.map((place) => place.col)) + 1];
    table.places.push(mirageEnters(table, newPlace(table, code, row, col)));
    log(
      table,
      '장소 「' + nameOf(code) + '」을(를) ' + (near ? '「' + nameOf(near.code) + '」 ' + (corner ? '대각선 옆에' : '옆에') : '판에') + ' 놓았어요.',
    );
  }

  /* 대각선의 빈 칸(위쪽 먼저, 판 바깥쪽 먼저). */
  function cornersNear(table, place) {
    const taken = new Set(table.places.map((item) => item.row + ',' + item.col));
    const middle = table.places.reduce((sum, item) => sum + item.col, 0) / table.places.length;
    const outward = place.col < middle ? -1 : 1;
    return [
      [place.row - 1, place.col + outward],
      [place.row - 1, place.col - outward],
      [place.row + 1, place.col + outward],
      [place.row + 1, place.col - outward],
    ].filter(([row, col]) => !taken.has(row + ',' + col));
  }

  /* 더미에 더하기: 따로 둔 카드에서 꺼내 그 더미에(「도망친 추종자」처럼 준비 질문의 답으로 모아 두는 더미). */
  function stepPileAdd(table, step) {
    const pile = pileOf(table, step.name);
    /* 앞뒤가 한 카드인 것(가면 쓴 사냥꾼 01121b — 따로 둔 카드에는 01121a 로)도 그 짝을 꺼낸다. */
    const twin = (code) => code.replace(/b$/, 'a');
    step.codes.filter((code) => takeAside(table, code) || takeAside(table, twin(code))).forEach((code) => pile.push(code));
  }

  /* 더미의 적을 모두 그 장소에 출현시킨다(적이 아닌 카드는 더미에 남긴다). */
  function stepPileSpawn(table, step) {
    const pile = pileOf(table, step.name);
    const enemies = pile.filter((code) => (MKH.data.card(code) || {}).type_code === 'enemy');
    enemies.forEach((code) => {
      pile.splice(pile.indexOf(code), 1);
      digSpawn(table, code, { where: step.code, doom: 0 });
    });
  }

  function stepWeakness(table, step) {
    const seats = step.who === '모두' ? seatList(table) : [table.seats[table.order[0]]].filter(Boolean);
    seats.forEach((seat) => giveWeakness(table, seat, step.trait, step.to));
  }

  /* 주머니 최소: 주머니에 그 토큰이 n개가 되도록 모자란 만큼 넣는다. */
  function stepBagAtLeast(table, step) {
    const have = table.bag.filter((token) => token === step.token).length;
    table.bag.push(...Array.from({ length: Math.max(0, step.count - have) }, () => step.token));
  }

  /* 더미에서 장소에 놓기: 적힌 장소 중 판에 있는 곳마다 더미 맨 위 카드를 한 장씩 놓는다(판에서는 적처럼 다룬다). */
  function stepPileSpread(table, step) {
    const pile = pileOf(table, step.name);
    placesWith(table, step.codes).forEach((place) => {
      const code = pile.shift();
      if (code && step.veiled) {
        place.attach = (place.attach || []).concat({ code: otherFace(code) || code, veiled: code });
      } else if (code) {
        table.enemies.push({ uid: nextUid(table), code, damage: 0, exhausted: false, at: place.uid, engaged: '', clues: 0 });
      }
    });
  }

  /* 더미에서 꺼내기: 적힌 카드를 더미에서 따로 둔 카드로 꺼낸다(「돌아온」 판이 본편 더미의 카드를 판본으로 바꿔 넣을 때). */
  function stepPileTake(table, step) {
    const pile = pileOf(table, step.name);
    step.codes.forEach((code) => {
      const index = pile.indexOf(code);
      if (index >= 0) {
        table.aside.push(...pile.splice(index, 1));
      }
    });
  }

  /* 더미에서 하나 놓기: 더미 맨 위 카드를, 그 카드에 적힌 칸에 놓는다(spots = [[카드, 행, 열]] — 어느 카드가 나오느냐에 따라 자리가 다를 때). */
  function stepPilePlaceBy(table, step) {
    const code = pileOf(table, step.name).shift();
    const spot = step.spots.find(([spotCode]) => spotCode === code);
    if (code) {
      table.places.push(spot ? newPlaceAt(table, code, Number(spot[1]), Number(spot[2])) : newPlaceAt(table, code, 0, 0));
    }
  }

  /* 조우 덱 밑 n장에 섞기: 적힌 카드를(어디에 있든 꺼내) 조우 덱의 맨 밑 n장과 섞어 다시 맨 밑에 둔다. */
  function stepDeckBottom(table, step) {
    const taken = step.codes.filter((code) => takeAside(table, code));
    const tail = table.enc.deck.splice(Math.max(0, table.enc.deck.length - step.count));
    table.enc.deck.push(...shuffle(tail.concat(taken)));
  }

  /* 더미 위 n장에 섞기: 적힌 카드를 따로 둔 카드에서 꺼내 더미의 맨 위 n장과 섞어 다시 맨 위에 둔다. */
  function stepPileTop(table, step) {
    const pile = pileOf(table, step.name);
    const taken = step.codes.filter((code) => takeAside(table, code));
    pile.unshift(...shuffle(pile.splice(0, step.count).concat(taken)));
  }

  /* 장소 거두어 더미로: 적힌 곳만 남기고 판의 장소를 모두 그 더미에 넣어 섞는다. 거둔 장소에 있던 적은 조우 버린 더미로, 조사자는 판 밖으로. */
  function stepBoardToPile(table, step) {
    const gone = table.places.filter((place) => !step.keep.includes(place.code));
    const goneUids = gone.map((place) => place.uid);
    const leaving = table.enemies.filter((enemy) => goneUids.includes(enemy.at));
    table.enc.discard.push(...leaving.map((enemy) => enemy.code));
    table.enemies = table.enemies.filter((enemy) => !leaving.includes(enemy));
    seatList(table)
      .filter((seat) => goneUids.includes(seat.at))
      .forEach((seat) => (seat.at = ''));
    table.places = table.places.filter((place) => !gone.includes(place));
    pileOf(table, step.name).push(...gone.map((place) => place.code));
    shufflePile(table, step.name);
  }

  /* 더미에 조사자 덱 n: 조사자마다 덱 맨 위 n장을 그 더미에 넣는다(조사자 카드가 섞이는 「심연」 같은 더미). */
  function stepSeatDecksToPile(table, step) {
    seatList(table).forEach((seat) => pileOf(table, step.name).push(...seat.deck.splice(0, step.count)));
  }

  /* 더미 위 절반에 조사자 카드 섞기: 더미를 섞어 반으로 가르고, 위쪽 절반에 조사자 카드를 넣어 섞은 뒤 아래쪽 절반 위에 얹는다. */
  function stepPileHalves(table, step) {
    const pile = pileOf(table, step.name);
    const all = shuffle(pile.splice(0));
    const bottom = shuffle(all.splice(0, Math.floor(all.length / 2)));
    const top = shuffle(all.concat(seatList(table).map((seat) => seat.code)));
    pile.push(...top, ...bottom);
  }

  /* ── 조각 03_board.js — 범람 · 탑승물 · 탁자 펴기 · 카드 내기 · 봉인 ── */
  /* ── 범람(인스머스 · 가라앉은 도시): 장소마다 0 없음 · 1 부분 · 2 완전. place.flood ──
     12-09: TTS 도우미가 놓아 주던 범람 토큰을 알림 글로만 남겨 두었던 것을 장소의 수치로 옮김. */
  const FLOOD_MAX = 2;
  const FLOOD_LEVELS = { 부분: 1, 완전: 2 };

  /* 12-17 08:54: 「범람 최대 n」 장소(완전 범람하지 않는 곳 9 · 범람하지 않는 곳 6)는 그 위로 올리지 않는다. */
  function setFlood(place, level) {
    const cap = MKH.auto.floodCap(place.code);
    place.flood = place.noFlood ? 0 : Math.max(0, Math.min(cap === null ? FLOOD_MAX : cap, level));
  }

  /* 장소 범람 · 칸 범람: 적힌 장소(「모두」면 판 전체) 또는 적힌 칸의 장소를 그 단계로(「올리기」면 한 단계 위로). */
  function stepFlood(table, step) {
    const cells = (step.cells || []).map(([row, col]) => cellOf(table, row, col).join(','));
    const hit = (place) => (step.cells ? cells.includes(place.row + ',' + place.col) : !step.codes || step.codes.includes(place.code));
    table.places.filter(hit).forEach((place) => setFlood(place, FLOOD_LEVELS[step.level] || (place.flood || 0) + 1));
  }

  /* 장소 표시 · 칸 표시: 장소에 얹는 표시 토큰(TTS 에서 자원 토큰으로 표시하던 것 — 「작동」 · 시작 지점 · 낱개 범람 토큰). place.marks.
     12-09: 알림 글로 「자원을 얹어 주세요」 하던 것을 수치로. 적힌 수만큼(「인원」이면 조사자 수만큼) 얹는다. */
  function stepMark(table, step) {
    const cells = (step.cells || []).map(([row, col]) => cellOf(table, row, col).join(','));
    const hit = (place) => (step.cells ? cells.includes(place.row + ',' + place.col) : step.codes.includes(place.code));
    const count = step.perInvestigator ? table.order.length : step.count;
    table.places.filter(hit).forEach((place) => (place.marks = (place.marks || 0) + count));
  }

  /* 주요사건 파멸: 적힌 수만큼(「+인원」이면 조사자 수만큼) 얹는다. */
  function stepAgendaDoom(table, step) {
    table.agenda.doom = Math.max(0, table.agenda.doom + (step.perInvestigator ? table.order.length : step.by));
  }

  /* 세팅 동작 표: 구문의 동작 이름 → 실행 함수. */
  const SETUP_STEPS = {
    flood: stepFlood,
    mark: stepMark,
    pileTop: stepPileTop,
    boardToPile: stepBoardToPile,
    seatDecksToPile: stepSeatDecksToPile,
    pileHalves: stepPileHalves,
    deckToAside: (table) => table.aside.push(...table.enc.deck.splice(0)),
    pileTake: stepPileTake,
    pilePlaceBy: stepPilePlaceBy,
    deckBottom: stepDeckBottom,
    clearBoard: stepClearBoard,
    purge: stepPurge,
    seatCluesClear: (table) => seatList(table).forEach((seat) => (seat.clues = 0)),
    resolution: (table, step) => {
      table.resolution = '결말 ' + step.at;
      log(table, '결말 ' + step.at + '(으)로 가요 — 「시나리오 끝내기」에 미리 골라 두었어요.');
    },
    seatsTo: stepSeatsTo,
    spendClues: stepSpendClues,
    spendCluesAt: stepSpendCluesAt,
    pileNear: stepPileNear,
    asideIntoDeck: stepAsideIntoDeck,
    bagAtLeast: stepBagAtLeast,
    campaignBag: stepCampaignBag,
    agendaTrack: stepAgendaTrack,
    bagShift: stepBagShift,
    pileSpread: stepPileSpread,
    deckToPile: (table, step) => pileOf(table, step.name).push(...table.enc.deck.splice(0, step.count)),
    addAside: (table, step) => table.aside.push(...step.codes),
    dropThread: stepDropThread,
    agendaDoom: stepAgendaDoom,
    counterBy: stepCounterBy,
    pileDraw: stepPileDraw,
    pileIntoDeck: stepPileIntoDeck,
    removePlaces: stepRemovePlaces,
    discardEnemiesAt: stepDiscardEnemiesAt,
    revealPlaces: stepRevealPlaces,
    placeDoom: stepPlaceDoom,
    setAside: stepSetAside,
    reshuffle: (table) => shuffleEncounter(table, true),
    advanceThread: (table, step) => advance(table, step.thread),
    place: stepPlace,
    dropPlaces: stepDropPlaces,
    under: stepUnder,
    spread: stepSpread,
    agenda: stepAgenda,
    dropAside: stepDropAside,
    startEnemies: stepStartEnemies,
    leadThreat: stepLeadThreat,
    notice: stepNotice,
    pileEither: stepPileEither,
    pileMove: stepPileMove,
    pileShuffle: (table, step) => shufflePile(table, step.name),
    pickUp: stepPickUp,
    scatter: stepScatter,
    keepThread: stepKeepThread,
    threadAside: stepThreadAside,
    counter: stepCounter,
    pile: stepPile,
    pileBottom: stepPileBottom,
    pilePlace: stepPilePlace,
    pileDrop: stepPileDrop,
    intoDeck: stepIntoDeck,
    seatClues: stepSeatClues,
    toVictory: stepToVictory,
    pickThread: stepPickThread,
    pilesRandomNear: stepPilesRandomNear,
    foeTo: stepFoeTo,
    bagAdd: stepBagAdd,
    markTrait: stepMarkTrait,
    pileLinked: stepPileLinked,
    asideSetIntoDeck: stepAsideSetIntoDeck,
    digEnemy: stepDigEnemy,
    placeLinked: stepPlaceLinked,
    pileAdd: stepPileAdd,
    pileSpawn: stepPileSpawn,
    weakness: stepWeakness,
    discardAllEnemies: stepDiscardAllEnemies,
    swarmAdd: stepSwarmAdd,
    revealAll: (table) => table.places.filter((place) => !place.revealed).forEach((place) => toggleReveal(table, place)),
    keyPut: stepKeyPut,
    collectionSpawn: stepCollectionSpawn,
    vehiclePut: stepVehiclePut,
    alarmOn: (table) => {
      table.alarmOn = true;
    },
  };

  /* ── 탑승물(12-17 08:54 망령 「탈 것은 배라던가 비슷한 계통이 꽤 있어서」) ──
     table.vehicles = [{ uid, code, at(장소 uid), riders[자리 id], driver, movedRound }]. 탄 조사자는 탑승물의 장소에 있고 스스로 움직이지 못한다(moveSeat 가 막는다),
     탑승물이 이어진 장소로 옮기면 탄 사람도 같이 들어간다(들어온 뒤 효과 그대로). 타고 내리기는 조사자마다 라운드에 한 번(seat.vehicleRound). 첫 탑승자가 운전자. */
  function vehicleOf(table, seat) {
    return (table.vehicles || []).find((vehicle) => vehicle.riders.includes(seat.id));
  }

  function vehicleByUid(table, uid) {
    return (table.vehicles || []).find((vehicle) => vehicle.uid === uid);
  }

  function putVehicle(table, code, placeUid) {
    const made = { uid: nextUid(table), code, at: placeUid, riders: [], driver: '', movedRound: 0 };
    table.vehicles = (table.vehicles || []).concat(made);
    return made;
  }

  /* 맞는 장소가 여럿이면 가장 앞(오른쪽 — 고속 추격전의 「맨 앞 도로」). */
  function stepVehiclePut(table, step) {
    const place = placesWith(table, step.places).sort((left, right) => right.col - left.col)[0];
    if (!place) {
      log(table, '알림 — 탑승물 「' + nameOf(step.code) + '」을(를) 놓을 장소가 판에 없어요. 「옮기기 → 판에 탑승물로」로 놓아 주세요.');
      return;
    }
    takeAside(table, step.code);
    const made = putVehicle(table, step.code, place.uid);
    if (step.boardAll) {
      seatList(table).forEach((seat) => {
        seat.at = place.uid;
        made.riders.push(seat.id);
      });
      made.driver = made.riders[0] || '';
    }
  }

  function vehicleRule(vehicle) {
    return MKH.auto.vehicle(vehicle.code) || { limit: 0, move: null, flip: false, locked: false, dry: false };
  }

  /* 타기 · 내리기: 같은 장소 · 달리는 동안 잠김 · 자리 수 · 라운드에 한 번. 안 되면 까닭을 기록에. */
  function boardVehicle(table, seat, uid) {
    const vehicle = vehicleByUid(table, uid);
    const rule = vehicle && vehicleRule(vehicle);
    const why = !vehicle
      ? '탑승물이 없어요'
      : vehicleOf(table, seat)
        ? '이미 다른 탑승물에 타 있어요'
        : seat.at !== vehicle.at
          ? '탑승물과 같은 장소에 있어야 해요'
          : table.enemies.some((enemy) => enemy.engaged === seat.id && MKH.auto.noBoardEngaged(enemy.code))
            ? '교전 중인 적 때문에 탑승물에 탈 수 없어요'
            : ruleBan(table, seat, '탑승')
              ? '「' + nameOf(ruleBan(table, seat, '탑승').code) + '」 때문에 탑승물에 탈 수 없어요'
              : rule.locked
                ? '달리는 중이라 타고 내릴 수 없어요'
                : rule.limit && vehicle.riders.length >= rule.limit
                  ? '자리가 다 찼어요(최대 ' + rule.limit + '명)'
                  : seat.vehicleRound === table.round
                    ? '이번 라운드에 이미 타고 내렸어요'
                    : '';
    if (why) {
      log(table, '알림 — ' + seat.name + ': ' + why + '.');
      return;
    }
    vehicle.riders.push(seat.id);
    vehicle.driver = vehicle.driver || seat.id;
    seat.vehicleRound = table.round;
    if (seat.air && (airRuleNow(table) || {}).vehicle) {
      seat.air.breathed = true;
    }
    log(table, seat.name + ': 「' + nameOf(vehicle.code) + '」에 탔어요' + (vehicle.driver === seat.id ? '(운전자)' : '') + '.');
  }

  function leaveVehicle(table, seat, uid) {
    const vehicle = vehicleByUid(table, uid);
    if (!vehicle || !vehicle.riders.includes(seat.id)) {
      return;
    }
    if (vehicleRule(vehicle).locked) {
      log(table, '알림 — 「' + nameOf(vehicle.code) + '」은(는) 달리는 중이라 내릴 수 없어요.');
      return;
    }
    if (seat.vehicleRound === table.round) {
      log(table, '알림 — ' + seat.name + ': 이번 라운드에 이미 타고 내렸어요.');
      return;
    }
    dropRider(vehicle, seat.id);
    seat.vehicleRound = table.round;
    log(table, seat.name + ': 「' + nameOf(vehicle.code) + '」에서 내렸어요.');
  }

  /* 카드 효과로 내릴 때(밀항자 · 끌려 들어가다 · 쓰러짐)도 같은 길 — 운전자가 내리면 남은 사람 중 첫째가 운전자. */
  function dropRider(vehicle, seatId) {
    vehicle.riders = vehicle.riders.filter((id) => id !== seatId);
    vehicle.driver = vehicle.driver === seatId ? vehicle.riders[0] || '' : vehicle.driver;
  }

  /* 카드 효과로 내리기: 라운드 제한 없이 내리고, 이번 라운드에 다시 타지 못하게(seat.vehicleRound). */
  function forceLeave(table, seat, vehicle) {
    dropRider(vehicle, seat.id);
    seat.vehicleRound = table.round;
    log(table, seat.name + ': 「' + nameOf(vehicle.code) + '」에서 내렸어요(카드 효과 — 이번 라운드 다시 못 탐).');
  }

  function setDriver(table, uid, seatId) {
    const vehicle = vehicleByUid(table, uid);
    if (vehicle && vehicle.riders.includes(seatId)) {
      vehicle.driver = seatId;
      log(table, '「' + nameOf(vehicle.code) + '」 운전자: ' + table.seats[seatId].name + '.');
    }
  }

  /* 탑승물이 갈 수 있는 곳: 이어진 장소 중 적힌 특성(Road · Ocean)인 곳. */
  function vehicleTargets(table, vehicle) {
    const here = placeOf(table, vehicle.at);
    const rule = vehicleRule(vehicle);
    const trait = rule.move && rule.move.trait;
    return here ? neighbors(table, here).filter((place) => !trait || hasTraitCode(place.code, trait)) : [];
  }

  /* [행동] 탑승물 옮기기(by = 누른 조사자): 운전자만 · 라운드에 한 번 · 먼저 조우 카드(달리는 차). 손으로 옮길 때(byHand)는 조건 없이 옮기기만. */
  function moveVehicle(table, seat, uid, placeUid, byHand) {
    const vehicle = vehicleByUid(table, uid);
    const place = placeOf(table, placeUid);
    if (!vehicle || !place) {
      return;
    }
    const move = vehicleRule(vehicle).move;
    if (!byHand) {
      const why = !move
        ? '이 탑승물은 스스로 옮기는 능력이 없어요'
        : move.driver && vehicle.driver !== seat.id
          ? '운전자만 옮길 수 있어요'
          : move.oncePerRound && vehicle.movedRound === table.round
            ? '이번 라운드에 이미 옮겼어요'
            : !vehicleTargets(table, vehicle).includes(place)
              ? '그 장소로는 갈 수 없어요(이어진 ' + (move.trait ? MKH.data.traitName(move.trait) || move.trait : '') + ' 장소만)'
              : '';
      if (why) {
        log(table, '알림 — ' + why + '.');
        return;
      }
      spendAction(seat, true);
      vehicle.movedRound = table.round;
      if (move.drawFirst) {
        drawEncounter(table, seat, true);
      }
    }
    vehicleToll(table, vehicle, placeOf(table, vehicle.at));
    vehicle.at = place.uid;
    log(table, '「' + nameOf(vehicle.code) + '」이(가) 「' + nameOf(place.code) + '」(으)로 갔어요.');
    vehicle.riders.forEach((id) => moveSeat(table, table.seats[id], place.uid, false, true));
  }

  /* 12-17 09:10 「탑승물 떠날 때」(고속 추격전 도로 10장): 그 장소의 조사자들이 탄 사람마다 n 단서를 모아 낸다(많이 가진 사람부터 — 강제라 저절로).
     모자라면 카드대로 — 피해 · 공포는 탄 사람에게 나눌 양을 알리고, 판정(절벽 도로)은 판정할 수(X)를 알리고, 세팅 일(호젓한 도로 — 탑승물 적 찾기)은 한다.
     탑승물마다 게임에 한 번(place.tolled). */
  function vehicleToll(table, vehicle, from) {
    const rule = from && MKH.auto.vehicleToll(from.code);
    if (!rule || !vehicle.riders.length || (from.tolled || []).includes(vehicle.uid) || !autoOn(table)) {
      return;
    }
    from.tolled = (from.tolled || []).concat(vehicle.uid);
    const need = rule.per * vehicle.riders.length;
    const paid = groupPay(table, from.uid, need);
    const short = need - paid;
    autoLog(table, '「' + nameOf(from.code) + '」 — 탑승물이 떠나며 단서 ' + paid + ' / ' + need + '을(를) 냈어요.');
    if (!short) {
      return;
    }
    if (rule.take) {
      log(
        table,
        '알림 — 모자란 단서 ' +
          short +
          ': 탄 사람이 ' +
          TAKE_WORDS[rule.take] +
          ' ' +
          short * rule.amount +
          '을(를) 나눠 받아요(한 단서에 ' +
          rule.amount +
          '씩).',
      );
    } else if (rule.test) {
      log(
        table,
        '알림 — 모자란 단서 ' + short + ': 운전자가 의지 또는 민첩 (' + short + ') 판정 — 실패하면 탑승물을 게임에서 빼고 탄 사람마다 피해 10.',
      );
    } else {
      const steps = MKH.auto.sceneSteps(rule.does).filter((step) => step.kind === 'step');
      steps.forEach((step) => SETUP_STEPS[step.op](table, step));
      autoSteps(table, '「' + nameOf(from.code) + '」 — 단서가 모자라', steps);
    }
  }

  /* 그 장소의 조사자들이 함께 단서를 낸다(많이 가진 사람부터). 낸 만큼을 돌려준다. */
  function groupPay(table, placeUid, need) {
    let paid = 0;
    standingSeats(table)
      .filter((seat) => seat.at === placeUid && !ruleBan(table, seat, '단서 쓰기'))
      .sort((left, right) => right.clues - left.clues)
      .forEach((seat) => {
        const give = Math.min(seat.clues, need - paid);
        seat.clues -= give;
        paid += give;
      });
    return paid;
  }

  /* 12-17 09:10 로켓선: 그 장소의 조사자들이 인원마다 n 단서를 모아 내고 그 특성 장소(판 위에서 고름)로, 토큰 하나를 공개해 기호면 모두 내리고, 카드를 뒤집어(b — 적) 그 장소에 둔다. */
  const LAUNCH_SYMBOLS = ['skull', 'cultist', 'tablet', 'elder_thing'];

  function launchVehicle(table, seat, uid, placeUid) {
    const vehicle = vehicleByUid(table, uid);
    const rule = vehicle && MKH.auto.vehicleLaunch(vehicle.code);
    const place = placeOf(table, placeUid);
    if (!rule || !place) {
      return;
    }
    const need = rule.per * table.order.length;
    const pool = standingSeats(table)
      .filter((other) => other.at === vehicle.at)
      .reduce((sum, other) => sum + other.clues, 0);
    if (pool < need) {
      log(table, '알림 — 발사에 단서 ' + need + '이(가) 필요해요(같은 장소의 조사자들이 모아서).');
      return;
    }
    groupPay(table, vehicle.at, need);
    vehicle.at = place.uid;
    vehicle.riders.forEach((id) => moveSeat(table, table.seats[id], place.uid, false, true));
    const token = table.bag.length ? table.bag[Math.floor(Math.random() * table.bag.length)] : '';
    log(
      table,
      '「' +
        nameOf(vehicle.code) +
        '」 발사! 단서 ' +
        need +
        ' — 「' +
        nameOf(place.code) +
        '」(으)로. 토큰: ' +
        (MKH.text.ICONS[token] || token || '없음') +
        '.',
    );
    if (LAUNCH_SYMBOLS.includes(token)) {
      vehicle.riders = [];
      vehicle.driver = '';
      log(table, '기호 토큰 — 모두 로켓선에서 내렸어요.');
    }
    const back = vehicle.code + 'b';
    if (MKH.data.card(back)) {
      table.vehicles = table.vehicles.filter((item) => item !== vehicle);
      table.enemies.push({ uid: nextUid(table), code: back, damage: 0, exhausted: false, at: place.uid, engaged: '' });
      log(table, '로켓선을 뒤집었어요 — 「' + nameOf(back) + '」.');
    }
  }

  function launchTargets(table, vehicle) {
    const rule = MKH.auto.vehicleLaunch(vehicle.code);
    return rule ? table.places.filter((place) => place.uid !== vehicle.at && hasTraitCode(place.code, rule.trait)) : [];
  }

  /* 12-17 09:10 광차: 바라보는 쪽(vehicle.facing — 위 · 아래 · 왼쪽 · 오른쪽) 바로 옆 칸의 장소로 한 칸. 그 칸에 장소가 없으면 레일을 벗어나는 것 — 탁자는 옮기지 않고 알린다. */
  const FACING_STEPS = { 위: [-1, 0], 아래: [1, 0], 왼쪽: [0, -1], 오른쪽: [0, 1] };
  const DEFAULT_FACING = '오른쪽';

  function stepMineCart(table, uid, again) {
    const vehicle = vehicleByUid(table, uid);
    const here = vehicle && placeOf(table, vehicle.at);
    const facing = (vehicle && vehicle.facing) || DEFAULT_FACING;
    if (!here) {
      return;
    }
    const [rowStep, colStep] = FACING_STEPS[facing];
    const next = table.places.find((place) => place.row === here.row + rowStep && place.col === here.col + colStep);
    if (!next) {
      log(
        table,
        '알림 — 광차가 바라보는 쪽(' + facing + ')에 장소가 없어요 — 레일을 벗어나요. 카드대로(모든 조사자 쓰러짐 · 육체적 외상 1) 해 주세요.',
      );
      return;
    }
    vehicle.at = next.uid;
    log(table, '광차가 「' + nameOf(next.code) + '」(으)로 한 칸 갔어요(' + facing + ').');
    vehicle.riders.forEach((id) => moveSeat(table, table.seats[id], next.uid, false, true));
    if (hasTraitCode(next.code, 'Rail') && /회전/.test(nameOf(next.code))) {
      log(table, '알림 — 회전 선로예요. 광차가 바라보는 쪽을 탑승물 창에서 맞춰 주세요.');
    }
    /* 12-20 비틀린 선로 「광차가 들어온 뒤 한 번 더 움직인다」: 한 번만 더(이어서 같은 장소가 와도 더 가지 않는다). */
    if (!again && MKH.auto.mineCartAgain(next.code)) {
      autoLog(table, '「' + nameOf(next.code) + '」 — 광차가 한 번 더 움직여요.');
      stepMineCart(table, uid, true);
    }
  }

  function setFacing(table, uid, facing) {
    const vehicle = vehicleByUid(table, uid);
    if (vehicle && FACING_STEPS[facing]) {
      vehicle.facing = facing;
      log(table, '「' + nameOf(vehicle.code) + '」 — 바라보는 쪽: ' + facing + '.');
    }
  }

  function mineCartsMove(table) {
    if (!autoOn(table)) {
      return;
    }
    (table.vehicles || [])
      .filter((vehicle) => MKH.auto.mineCart(vehicle.code))
      .forEach((vehicle) => {
        autoLog(table, '광차 — 적 단계 끝에 한 번 움직여요.');
        stepMineCart(table, vehicle.uid);
      });
  }

  /* 12-17 09:10 「교전하면」 강제(심해인 추적자 — 탑승물이면 내리기, 아니면 자원 2): 이번 조작으로 새로 교전한 적마다. */
  function engagedForced(before, after) {
    if (!autoOn(after)) {
      return;
    }
    const was = new Map(((before && before.enemies) || []).map((enemy) => [enemy.uid, enemy.engaged]));
    after.enemies
      .filter((enemy) => enemy.engaged && after.seats[enemy.engaged] && was.get(enemy.uid) !== enemy.engaged)
      .forEach((enemy) => runForced(after, after.seats[enemy.engaged], { code: enemy.code, uid: enemy.uid }, '교전하면'));
  }

  /* 시동 켜고 끄기: 운전자가 a ↔ b 면을 뒤집는다(달림 · 멈춤). */
  function flipVehicle(table, seat, uid) {
    const vehicle = vehicleByUid(table, uid);
    const twin = vehicle && vehicle.code.replace(/[ab]$/, (side) => (side === 'a' ? 'b' : 'a'));
    if (!vehicle || twin === vehicle.code || !MKH.data.card(twin)) {
      return;
    }
    if (vehicle.driver && vehicle.driver !== seat.id) {
      log(table, '알림 — 시동은 운전자만 켜고 꺼요.');
      return;
    }
    spendAction(seat, true);
    vehicle.code = twin;
    log(table, '「' + nameOf(twin) + '」 — ' + (vehicleRule(vehicle).locked ? '시동을 켰어요(달림).' : '시동을 껐어요(멈춤).'));
  }

  function removeVehicle(table, uid) {
    const vehicle = vehicleByUid(table, uid);
    if (vehicle) {
      table.vehicles = table.vehicles.filter((item) => item !== vehicle);
      log(table, '탑승물 「' + nameOf(vehicle.code) + '」을(를) 판에서 치웠어요(탄 사람은 그 장소에 남아요).');
    }
  }

  /* 보유에서 꺼낸 적을 그 장소에(「대표」 = 대표 조사자 자리). 장소가 판에 없으면 알린다. */
  function stepCollectionSpawn(table, step) {
    const lead = table.seats[table.order[0]];
    const place = step.places.includes('대표') ? lead && placeOf(table, lead.at) : placesWith(table, step.places)[0];
    if (!place) {
      log(table, '알림 — 「' + nameOf(step.code) + '」을(를) 놓을 장소가 판에 없어요. 손으로 놓아 주세요(「보유 카드에서 찾아 들이기」).');
      return;
    }
    const enemy = { uid: nextUid(table), code: step.code, damage: 0, exhausted: false, at: place.uid, engaged: '' };
    table.enemies.push(enemy);
    log(table, '「' + nameOf(step.code) + '」을(를) 보유에서 꺼내 「' + nameOf(place.code) + '」에 출현시켰어요.');
    engageIfAlone(table, enemy, null);
  }

  /* 12-17 08:19 (인스머스 열쇠): 장소에 열쇠를 놓는다(place.keys — 색 이름이나 「숨김」). 장소가 판에 없으면 알린다. */
  function stepKeyPut(table, step) {
    const place = table.places.find((item) => item.code === step.code) || table.places.find((item) => sameLocation(item.code, step.code));
    if (!place) {
      log(table, '알림 — 열쇠(' + step.key + ')를 놓을 「' + nameOf(step.code) + '」이(가) 판에 없어요. 손으로 놓아 주세요.');
      return;
    }
    place.keys = (place.keys || []).concat(step.key);
  }

  /* 열쇠 옮기기: 장소 → 조사자(가져가기), 조사자 → 그 조사자의 장소(내려놓기). 「숨김」 열쇠는 가져가며 색을 적을 수 있다. */
  function takeKey(table, seat, placeUid, index) {
    const place = placeOf(table, placeUid);
    const key = place && (place.keys || [])[index];
    if (!key) {
      return;
    }
    place.keys = place.keys.filter((_, at) => at !== index);
    seat.keys = (seat.keys || []).concat(key);
    log(table, seat.name + ': 「' + nameOf(place.code) + '」의 열쇠(' + key + ')를 가져갔어요.');
  }

  function dropKey(table, seat, index) {
    const key = (seat.keys || [])[index];
    const place = placeOf(table, seat.at);
    if (!key || !place) {
      return;
    }
    seat.keys = seat.keys.filter((_, at) => at !== index);
    place.keys = (place.keys || []).concat(key);
    log(table, seat.name + ': 열쇠(' + key + ')를 「' + nameOf(place.code) + '」에 내려놓았어요.');
  }

  /* 12-17 08:47 (제단 위의 피): 장소에 단서가 없으면 그 밑의 조우 카드를 이 조사자가 뽑는다 — 조우 덱 맨 위에 얹고 뽑기와 같은 길(적 출현 · 폭로 · 급증).
     모두 합쳐 라운드에 한 번(table.underRound). 막히면 까닭을 기록에. */
  function drawUnder(table, seat, place) {
    if (!place || !(place.under || []).length) {
      return;
    }
    if (place.clues > 0) {
      log(table, '알림 — 「' + nameOf(place.code) + '」에 단서가 남아 있어 밑의 카드를 뽑을 수 없어요.');
      return;
    }
    if (table.underRound === table.round) {
      log(table, '알림 — 장소 밑의 카드는 모두 합쳐 라운드에 한 번만 뽑아요.');
      return;
    }
    table.underRound = table.round;
    table.enc.deck.unshift(place.under.shift());
    log(table, seat.name + ': 「' + nameOf(place.code) + '」 밑의 조우 카드를 뽑아요.');
    drawEncounter(table, seat, true);
  }

  /* 장소 밑에 둔 카드를 꺼낸다: 따로 둔 카드로 보내고 무엇인지 알린다. */
  function revealUnder(table, place) {
    (place.under || []).forEach((code) => {
      table.aside.push(code);
      log(table, '「' + nameOf(place.code) + '」 밑의 카드: 「' + nameOf(code) + '」 — 따로 둔 카드로 꺼냈어요.');
    });
    place.under = [];
  }

  /* 적을 연결된 장소 중 하나로 무작위 이동(「요그 소토스의 자손」 같은 것). 연결을 모르면 판의 다른 장소 중에서. */
  /* 12-10 엑셀시어 2인 시험: 적을 「다른 장소로」 옮겨도 다른 장소의 조사자와 교전한 채 남았다 — 교전 상대가 그 장소에 없으면 교전을 풀고,
     옮긴 장소에 조사자가 하나뿐이면 교전한다(engageIfAlone — 냉담 · 거대 · 자동 처리 꺼짐이면 하지 않음). */
  function moveEnemyTo(table, enemy, placeUid) {
    enemy.at = placeUid;
    const engaged = table.seats[enemy.engaged];
    if (engaged && engaged.at !== placeUid) {
      enemy.engaged = '';
    }
    const place = placeOf(table, placeUid);
    log(table, '「' + nameOf(enemy.code) + '」을(를) ' + (place ? '「' + nameOf(place.code) + '」(으)로' : '판 밖으로') + ' 옮겼어요.');
    engageIfAlone(table, enemy, null);
  }

  function moveEnemyRandom(table, enemy) {
    const here = placeOf(table, enemy.at);
    const links = (here && MKH.data.locationLinks(here.code)) || [];
    const icons = links.flatMap((link) => link.connections);
    const others = table.places.filter((place) => place !== here);
    const linked = others.filter((place) => (MKH.data.locationLinks(place.code) || []).some((link) => icons.includes(link.icon)));
    const target = shuffle(linked.length ? linked : others)[0];
    if (target) {
      enemy.at = target.uid;
      log(table, '「' + nameOf(enemy.code) + '」이(가) 무작위로 「' + nameOf(target.code) + '」(으)로 이동했어요.');
    }
  }

  /* 탁자를 편다. scene = MKH.data.sceneOf(참조 카드) — 조우 덱 구성 · 주요사건 · 주요목적 · 처음 놓이는 장소 · 따로 둔 카드. */
  function setup({ id, name, reference, scene, steps, buttons, sheets, run, difficulty, manualBag }) {
    const table = {
      name,
      scen: id,
      ref: reference.code,
      difficulty,
      round: 1,
      phase: 1,
      seq: 0,
      bag: bagOf(run, difficulty, reference.code, id, manualBag),
      campaignBag: {},
      drawn: [],
      agenda: { codes: threadCodes(scene, 'agenda'), at: 0, doom: 0 },
      act: { codes: threadCodes(scene, 'act'), at: 0 },
      enc: { deck: shuffle(encounterCodes(scene)), discard: [], shown: '' },
      aside: scene.aside.filter((code) => !movedOut(scene).includes((MKH.data.card(code) || {}).type_code)),
      victory: [],
      places: [],
      enemies: [],
      seats: {},
      order: [],
      active: '',
      log: [],
    };
    table.places = startPlaces(table, scene);
    sheets.forEach((sheet) => addSeat(table, sheet));
    steps.forEach((step) => SETUP_STEPS[step.op](table, step));
    settleBoard(table);
    startAtOnlyPlace(table);
    tellUnplaced(table);
    if (buttons && buttons.length) {
      table.helpers = buttons;
    }
    log(table, '「' + table.name + '」 탁자를 폈어요. 조우 덱 ' + table.enc.deck.length + '장.');
    return table;
  }

  /* 12-09 망령 「시나리오 진행 중 단추」: 탁자에 적어 둔 진행 단추(table.helpers)를 누른다. 하는 일은 세팅 동작과 같은 표로 실행한다.
     모르는 꼴이 하나라도 있으면 아무 일도 하지 않고 알린다. 「(한 번)」 단추는 누르면 꺼진다. */
  function pressSceneButton(table, index) {
    const helper = table.helpers[index];
    const steps = MKH.auto.sceneSteps(helper.does);
    const unknown = steps.filter((step) => step.kind !== 'step');
    if (helper.done || unknown.length) {
      log(table, '시나리오 단추 「' + helper.label + '」 — ' + (helper.done ? '이미 눌렀어요.' : '모르는 구문이에요: ' + unknown[0].line));
      return;
    }
    log(table, '시나리오 단추 — ' + helper.label + '.');
    /* 단계가 false 를 돌려주면(단서가 모자라는 등) 거기서 멈추고 「한 번」 단추도 끄지 않는다. */
    const finished = steps.filter((step) => stepApplies(table, step)).every((step) => SETUP_STEPS[step.op](table, step) !== false);
    settleBoard(table);
    helper.done = helper.once && finished;
  }

  /* 조사자를 탁자에 앉힌다(이미 있으면 덱 · 손을 새로 편다). */
  function addSeat(table, sheet) {
    table.seats[sheet.id] = newSeat(table, sheet);
    if (!table.order.includes(sheet.id)) {
      table.order.push(sheet.id);
    }
    table.active = table.active || sheet.id;
    log(table, table.seats[sheet.id].name + ': 자리에 앉았어요(손 ' + OPENING_HAND + '장 · 자원 ' + START_RESOURCES + ').');
    setBondedAside(table, sheet);
  }

  /* 12-17 02:00 결속: 덱 · 조사자 카드에 묶인 결속 카드(신성한 거울 → 위로의 선율 3장 …)를 따로 둔 카드에 놓는다(이미 있는 장수만큼은 더 놓지 않는다).
     부르는 카드가 시키면 따로 둔 카드에서 그 조사자에게 준다(따로 둔 카드 창의 「…에게 주기」). */
  function setBondedAside(table, sheet) {
    const bonded = MKH.data.bondedFor(Object.keys(sheet.deck || {}).concat(sheet.investigator || []));
    const fresh = bonded.filter(
      (code, index) => bonded.slice(0, index).filter((item) => item === code).length >= table.aside.filter((item) => item === code).length,
    );
    if (fresh.length) {
      table.aside.push(...fresh);
      log(table, '결속 카드 ' + fresh.length + '장을 따로 둔 카드에 놓았어요: ' + Array.from(new Set(fresh.map(nameOf))).join(', ') + '.');
    }
  }

  function removeSeat(table, seatId) {
    const seat = table.seats[seatId];
    table.enemies.filter((enemy) => enemy.engaged === seatId).forEach((enemy) => (enemy.engaged = ''));
    /* 12-14 (전부 검토 — 눌러 보기): 판정 중인 조사자를 내리면 판정 띠가 없는 자리를 읽다 탁자가 멈췄다 — 그 판정을 거두고(토큰은 주머니로),
       그 조사자의 카드에 봉인해 둔 토큰도 주머니로 돌린다. */
    if (table.test && table.test.seat === seatId) {
      returnTokens(table);
      returnAssists(table);
      delete table.test;
    }
    if (table.test && table.test.assist) {
      table.test.assist = table.test.assist.filter((item) => item.seat !== seatId);
    }
    seat.play.concat(seat.threat).forEach((item) => table.bag.push(...(item.sealed || [])));
    delete table.seats[seatId];
    table.order = table.order.filter((id) => id !== seatId);
    table.active = table.active === seatId ? table.order[0] || '' : table.active;
    log(table, seat.name + ': 탁자에서 내려왔어요.');
  }

  /* 행동으로 한 일이면 남은 행동을 하나 줄인다(남은 것이 없으면 그대로 — 막지는 않는다). */
  function spendAction(seat, asAction) {
    if (asAction && seat.actions > 0) {
      seat.actions -= 1;
    }
  }

  /* 행동으로 자원 1개. */
  function gainResource(table, seat) {
    if (actBanned(table, seat, '자원') || ruleBarred(table, seat, '자원 얻기', '자원을 얻지 못해요')) {
      return;
    }
    spendAction(seat, true);
    payExtra(table, seat, '자원');
    seat.resources += 1;
    log(table, seat.name + ': 자원 1개를 얻었어요(행동 1).');
  }

  /* 덱이 비면 버린 더미를 섞어 덱으로 만들고 공포 1(규칙). asAction 이면 행동 1. */
  function drawCard(table, seat, asAction) {
    if (deckLock(seat)) {
      log(table, '알림 — ' + seat.name + ': 덱 맨 위의 「' + nameOf(deckLock(seat)) + '」 때문에 카드를 뽑지 못해요.');
      return;
    }
    if ((asAction && actBanned(table, seat, '뽑기')) || ruleBarred(table, seat, '카드 뽑기', '카드를 뽑지 못해요')) {
      return;
    }
    spendAction(seat, asAction);
    if (asAction) {
      payExtra(table, seat, '뽑기');
    }
    if (!seat.deck.length && seat.discard.length) {
      seat.deck = shuffle(seat.discard.splice(0));
      seat.horror += 1;
      /* 12-10 09:06 망령 「덱 다 뽑았을 때의 처리는 자동화 되있니」: 규칙대로 대신 한 일이라 자동 처리 띠(되돌리기)에도 뜨게. */
      autoLog(table, seat.name + ': 덱이 비어 버린 더미를 섞어 새 덱으로 하고 공포 1을 받았어요.');
    }
    const code = seat.deck.shift();
    if (code) {
      seat.hand.push(code);
      moveLog(table, seat.name + ': 카드를 뽑았어요.', '', { seat });
      revealWeakness(table, seat, code);
      noteDrawn(table, seat, code);
      offerDrawn(table, seat, code);
      happen('카드 뽑음', { seat: seat.id, place: seat.at, codes: [code] });
    }
  }

  /* 12-09 23:45 망령 「더 공통 자동화」: 덱에서 뽑은 약점 재앙의 폭로(구문 「폭로: …」)를 바로 한다 — 위협 영역에 놓는 것은 놓고, 그 밖은 하고 나서 버린다.
     판정이 열려 있을 때 판정을 여는 폭로는 손에 둔 채 알린다(손으로). */
  function revealWeakness(table, seat, code) {
    const card = MKH.data.card(code) || {};
    /* 12-22 딜레마(09106 …)는 약점이 아닌 사건이지만 뽑으면 바로 해야 한다 — 「폭로:」 줄이 있는 사건도. */
    const effects = (/^(treachery|asset)$/.test(card.type_code) && card.subtype_code) || card.type_code === 'event' ? MKH.auto.reveal(code) : [];
    if (!effects.length || !autoOn(table)) {
      /* 12-16 「조사자 약점 상당수가 폭로 효과 처리가 안 된 것 같습니다」: 읽지 못한 약점은 말없이 손에 남았다 — 무엇을 해야 하는지 알린다. */
      if (card.type_code === 'treachery' && card.subtype_code) {
        log(table, '알림 — ' + seat.name + ': 약점 「' + card.name + '」을(를) 뽑았어요(손에 있어요). 폭로 효과는 카드대로 손으로 처리해 주세요.');
      }
      return;
    }
    if (table.test && hasTestEffect(effects)) {
      log(table, '알림 — ' + seat.name + ': 약점 「' + card.name + '」을(를) 뽑았어요. 지금 판정을 끝낸 뒤 카드대로 처리해 주세요.');
      return;
    }
    autoLog(table, seat.name + ': ' + (card.type_code === 'event' ? '딜레마' : '약점') + ' 「' + card.name + '」 폭로.');
    tekeliAgain(table, seat, code, effects);
    runEffects(table, seat, { code, fromHand: true }, effects);
    if (seat.hand.includes(code)) {
      seat.hand.splice(seat.hand.lastIndexOf(code), 1);
      seat.discard.push(code);
    }
  }

  /* 손에서 낸다. 자산은 플레이 영역에 남고, 약점인 적 · 재앙은 위협 영역에, 그 밖은 버린 더미로 간다.
     pay = 낼 자원(할인 효과가 많아서 누르는 쪽이 「비용만큼」 · 「그대로」를 고른다). */
  /* 「신속」 카드는 내는 데 행동이 들지 않는다. */
  function isFast(card) {
    /* 12-17 금기로 신속이 빠진 카드(망원 관찰 — 그리무아르 1.2). */
    if ((MKH.data.tabooOf(card.code) || {}).fast === false) {
      return false;
    }
    return /(^|\n|>)\s*(신속|Fast)\./.test(String(card.text || ''));
  }

  function playCard(table, seat, handIndex, pay = 0, target = '') {
    if (playBarred(table, seat, seat.hand[handIndex])) {
      return;
    }
    const [code] = seat.hand.splice(handIndex, 1);
    const free = nextCutFree(seat, code);
    if (nextCutFor(seat, code) || free) {
      useNextCut(table, seat, code);
    }
    markFirstCuts(table, seat, code);
    if (seat.costCut && seat.costCut.code === code) {
      delete seat.costCut;
      delete seat.sideTaken;
    }
    const card = MKH.data.card(code) || { name: code };
    seat.resources = Math.max(0, seat.resources - pay);
    spendAction(seat, !isFast(card) && !free);
    if (!isFast(card) && !free) {
      payExtra(table, seat, '내기');
    }
    if (card.type_code === 'asset') {
      putInPlay(table, seat, withCustomBonus(seat, playItem(table, code)));
    } else if (card.type_code === 'enemy' || card.type_code === 'treachery') {
      seat.threat.push({ uid: nextUid(table), code, exhausted: false, tokens: 0 });
    } else if (MKH.data.exilesItself(code)) {
      /* 12-17 02:00 추방: 버린 더미가 아니라 게임에서 빼고(seat.exiled), 끝내기 창에 다시 살 카드로 보인다. */
      seat.exiled = (seat.exiled || []).concat(code);
      log(table, seat.name + ': 「' + card.name + '」을(를) 추방했어요 — 다음 시나리오 전에 경험치로 다시 사야 덱에 돌아와요.');
    } else {
      seat.discard.push(code);
    }
    if (card.type_code === 'event') {
      seat.lastEvent = code;
    }
    log(table, seat.name + ': 「' + card.name + '」을(를) 냈어요' + (pay ? '(자원 ' + pay + ').' : '.'));
    const effects = MKH.auto.onPlay(code);
    if (effects.length && autoOn(table)) {
      autoLog(table, seat.name + ': 「' + card.name + '」 — 낸 효과를 받았어요.');
      table.target = target;
      runEffects(table, seat, { code }, effects);
      delete table.target;
    }
    settleAfterPlay(table, seat, code);
    happen('카드 냄', { seat: seat.id, place: seat.at, codes: [code] });
  }

  function discardFromHand(table, seat, handIndex) {
    const [code] = seat.hand.splice(handIndex, 1);
    seat.discard.push(code);
    moveLog(table, seat.name + ': 손에서 「' + nameOf(code) + '」을(를) 버렸어요.', code, { seat });
  }

  function zoneItem(seat, zone, uid) {
    return seat[zone].find((item) => item.uid === uid);
  }

  /* 12-14 (테스트 플레이): 버린 카드가 가는 더미 — 조우 카드(직업 mythos)는 조우 버린 더미, 조사자의 카드(약점 포함)는 그 조사자의 버린 더미.
     위협 영역의 「공포에 얼어붙다」를 버리면 조사자의 버린 더미로 가던 것. */
  function discardPileOf(table, seat, code) {
    return (MKH.data.card(code) || {}).faction_code === 'mythos' ? table.enc.discard : seat.discard;
  }

  /* 플레이 영역 · 위협 영역의 카드를 버린 더미(toHand 면 손)로. */
  /* 12-15 15:54 망령 「영속 카드를 누르면 손에 들거나 버리거나 낼 수 있는 버그」: 영구(Permanent) 카드는 플레이 영역을 떠나지 않는다 —
     손으로 · 버리기 · 장소에 부착을 막고 까닭을 「탁자」 줄로 알린다(화면은 단추 · 끌기를 아예 안 단다 — table.js openZoneCard · view.js boardCardHtml). */
  function isPermanent(code) {
    return MKH.auto.has(code, 'permanent');
  }

  function refusePermanent(table, code) {
    noteLog(table, '「' + nameOf(code) + '」은(는) 영구 카드라 놓인 자리를 떠나지 않아요.');
  }

  function leaveZone(table, seat, zone, uid, toHand) {
    const index = seat[zone].findIndex((item) => item.uid === uid);
    if (index >= 0 && isPermanent(seat[zone][index].code)) {
      refusePermanent(table, seat[zone][index].code);
      return;
    }
    const [item] = seat[zone].splice(index, 1);
    table.bag.push(...(item.sealed || []));
    shedAttached(table, item);
    if (!toHand && soakFull(item) && MKH.auto.defeatShuffle(item.code)) {
      seat.deck.push(item.code);
      shuffle(seat.deck);
      moveLog(table, seat.name + ': 쓰러진 「' + nameOf(item.code) + '」을(를) 덱에 섞었어요.', item.code, { seat });
      return;
    }
    (toHand ? seat.hand : discardPileOf(table, seat, item.code)).push(item.code);
    moveLog(table, seat.name + ': 「' + nameOf(item.code) + '」을(를) ' + (toHand ? '손으로 되돌렸어요.' : '버렸어요.'), item.code, { seat });
  }

  /* ── 봉인(구문 「봉인: …」): 주머니의 토큰을 카드 위에 올려 둔다. 카드가 플레이 영역을 떠나면 주머니로 돌아간다. ── */
  function sealable(table, item) {
    const rule = MKH.auto.seal(item.code);
    const full = !rule || (rule.max && (item.sealed || []).length >= rule.max);
    const allowed = (token) => (rule.tokens ? rule.tokens.includes(token) : !rule.except.includes(token));
    return full ? [] : Array.from(new Set(sealSource(table, item).filter(allowed)));
  }

  /* 봉인할 토큰을 가져오는 곳: 보통은 주머니, 「봉인 출처: 뽑은 토큰」 카드는 방금 뽑은 토큰. */
  function sealSource(table, item) {
    return MKH.auto.sealsDrawn(item.code) ? table.drawn : table.bag;
  }

  function sealToken(table, seat, item, token) {
    const source = sealSource(table, item);
    if (!source.includes(token)) {
      return;
    }
    source.splice(source.indexOf(token), 1);
    item.sealed = (item.sealed || []).concat(token);
    log(table, seat.name + ': 「' + nameOf(item.code) + '」에 토큰을 봉인했어요.');
  }

  function releaseToken(table, seat, item, index) {
    const [token] = item.sealed.splice(index, 1);
    table.bag.push(token);
    log(table, seat.name + ': 「' + nameOf(item.code) + '」의 봉인을 풀어 토큰을 주머니에 넣었어요.');
  }

  /* 봉인한 토큰을 풀어 지금 판정의 토큰으로 쓴다(구문 「봉인 풀어 쓰기」). 판정 중이 아니면 주머니로 돌아간다. */
  function useSealed(table, seat, item, index) {
    const [token] = item.sealed.splice(index, 1);
    (table.test ? table.drawn : table.bag).push(token);
    log(table, seat.name + ': 「' + nameOf(item.code) + '」의 봉인을 풀어 토큰을 판정에 썼어요.');
    runEffects(table, seat, item, MKH.auto.sealUse(item.code).effects);
  }

  /* ── 조각 04_effects.js — 카드 단추의 일(CARD_EFFECTS) · 실패 고르기 · 이야기 카드 · 적-장소 ── */
  /* ── 카드 단추(구문 「단추 <이름>: <일>; <일>」): 일 하나하나를 실행하는 표. item = 그 카드(조사자 카드의 단추면 { code }만 있다). ── */
  const BLESS_CURSE_LIMIT = 10;

  function removeFromZones(seat, item) {
    ['play', 'threat'].forEach((zone) => (seat[zone] = seat[zone].filter((other) => other !== item)));
  }

  function effectBagAdd(table, seat, item, effect) {
    const full = SINGLE_USE_TOKENS.includes(effect.token) && table.bag.filter((token) => token === effect.token).length >= BLESS_CURSE_LIMIT;
    if (full) {
      log(table, '주머니에 그 토큰이 이미 ' + BLESS_CURSE_LIMIT + '개예요.');
    } else {
      table.bag.push(effect.token);
    }
  }

  function effectBagRemove(table, seat, item, effect) {
    const index = table.bag.indexOf(effect.token);
    if (index >= 0) {
      table.bag.splice(index, 1);
    } else {
      log(table, '주머니에 그 토큰이 없어요.');
    }
  }

  /* 주머니에서 그 토큰을 골라 꺼내 지금 판정의 뽑은 토큰으로 쓴다. */
  function effectBagToTest(table, seat, item, effect) {
    const index = table.bag.indexOf(effect.token);
    if (index >= 0) {
      table.drawn.push(...table.bag.splice(index, 1));
    } else {
      log(table, '주머니에 그 토큰이 없어요.');
    }
  }

  function effectTokensToActions(table, seat, item) {
    seat.actions += item.tokens || 0;
    item.tokens = 0;
  }

  /* 정비 단계의 자원 1개를 받지 않게 켜고 끈다(「다크호스」). */
  function effectToggleUpkeepResource(table, seat) {
    seat.noUpkeepResource = !seat.noUpkeepResource;
    log(table, seat.name + ': 정비 단계 자원을 ' + (seat.noUpkeepResource ? '받지 않아요.' : '다시 받아요.'));
  }

  /* 주머니에 그 토큰이 있고 카드에 자리가 남았으면 하나 봉인한다. 봉인했는지를 돌려준다. */
  function sealIfPossible(table, item, token) {
    const rule = MKH.auto.seal(item.code) || { max: 0 };
    const index = table.bag.indexOf(token);
    const full = rule.max && (item.sealed || []).length >= rule.max;
    if (index < 0 || full) {
      return false;
    }
    table.bag.splice(index, 1);
    item.sealed = (item.sealed || []).concat(token);
    return true;
  }

  /* 봉인 우선: 적힌 차례대로 토큰을 골라 n개까지 봉인한다(「집요함」의 똑똑한 봉인). */
  function effectSealPriority(table, seat, item, effect) {
    let left = effect.count;
    effect.tokens.forEach((token) => {
      while (left > 0 && sealIfPossible(table, item, token)) {
        left -= 1;
      }
    });
  }

  function effectReleaseAll(table, seat, item) {
    table.bag.push(...(item.sealed || []));
    item.sealed = [];
  }

  /* 「덱 버리기 공포만큼」(인문관 — 12-19 22:55 시험방 제보): 수 대신 그 조사자의 공포 · 피해 · 단서. */
  const MILL_BY = { 공포: 'horror', 피해: 'damage', 단서: 'clues', '남은 행동': 'actions' };

  function effectMill(table, seat, item, effect) {
    const count = effect.by ? (seat[MILL_BY[effect.by]] || 0) * (effect.times || 1) : effect.count;
    seat.milled = seat.deck.splice(0, count);
    seat.discard.push(...seat.milled);
    if (effect.by) {
      log(table, seat.name + '의 ' + effect.by + ' ' + count + ' — 덱 맨 위 ' + count + '장을 버렸어요.');
    }
  }

  function effectDraw(table, seat, item, effect) {
    Array.from({ length: effect.count }).forEach(() => drawCard(table, seat, false));
  }

  function effectIntoEncounterTop(table, seat, item, effect) {
    removeFromZones(seat, item);
    const top = table.enc.deck.splice(0, effect.count);
    table.enc.deck.unshift(...shuffle(top.concat(item.code)));
  }

  function effectUnderDeck(table, seat, item) {
    removeFromZones(seat, item);
    seat.deck.push(item.code);
  }

  /* 12-09 23:00 망령 「폭로 … 작업해보고」: 폭로 · 단추가 쓰는 일들 — 주요사건 파멸, 판정 열기, 실패했을 때 받을 것, 이 카드를 위협 영역 · 장소로. */
  function effectDoom(table, seat, item, effect) {
    if (insteadOfDoom(table, effect.by, true)) {
      return;
    }
    table.agenda.doom = Math.max(0, table.agenda.doom + effect.by);
    log(table, '주요사건에 파멸 ' + effect.by + '.');
    tellDoomFull(table, 'agenda', Boolean(effect.advance));
  }

  function effectTest(table, seat, item, effect) {
    startTest(table, seat, effect.skill, '');
    /* 12-19 「판정 … X = <셈>」(끔찍한 자장가 · 그림자 · 광대한 공간 …): 판에서 센 수를 난이도로 — 못 세면 X 그대로(손으로). */
    const counted = effect.count ? countedDifficulty(table, seat, effect.count, item) : null;
    const base = counted !== null ? counted : effect.difficulty === null ? PLAIN_DIFFICULTY : effect.difficulty;
    table.test.difficulty = base + (effect.perSwarm ? swarmInPlay(table) : 0);
    table.test.source = item.code;
    if (counted !== null) {
      autoLog(table, '판정 난이도 X = ' + counted + '(' + effect.count.text + ').');
    } else if (effect.difficulty === null) {
      log(table, '판정 난이도가 X 예요 — 카드를 보고 판정 띠의 난이도를 고쳐 주세요.');
    }
  }

  /* 12-19 메뚜기 떼의 만찬: 「플레이 중인 무리 카드 1장마다 난이도 +1」 — 판의 적 밑에 깔린 무리 카드 수. */
  function swarmInPlay(table) {
    return table.enemies.reduce((sum, enemy) => sum + (enemy.swarm || []).length, 0);
  }

  function effectOnFail(table, seat, item, effect) {
    if (table.test) {
      const rule = {
        take: effect.take,
        count: effect.count || 0,
        short: effect.op === 'failShort',
        bigAt: effect.bigAt || 0,
        bigCount: effect.bigCount || 0,
      };
      table.test.onFail = (table.test.onFail || []).concat(rule);
    }
  }

  /* 실패해서 받는 수: 모자란 만큼 · 「(차이 n 이상 m)」이면 n 이상 차이로 실패했을 때 그 대신 m · 그 밖은 적힌 수. 판정 띠와 받기가 같이 쓴다. */
  function failRuleCount(rule, short) {
    if (rule.short) {
      return short;
    }
    return rule.bigAt && short >= rule.bigAt ? rule.bigCount : rule.count;
  }

  /* ── 판정에 실패하면 고르기(구문 「실패하면 (모자란 만큼 )고르기: A | B」) ──
     12-14 망령 「할 수 있는거 전부 다 해」: 폭로가 연 판정에 그 카드를 걸어 두고(test.failChoice), 실패하면 판정 띠에 선택지 단추가 뜬다.
     모자란 만큼 고르는 카드는 그 수만큼 누른다(남은 수 test.failChoice.left). 고르는 것은 사람이다. 낼 것이 모자란 선택지는 못 고른다. */
  function effectFailChoose(table, seat, item) {
    if (table.test) {
      table.test.failChoice = { code: item.code };
    }
  }

  /* 아직 골라야 하는 수: 처음에는 모자란 만큼(한 번만 고르는 카드는 1). 실패가 아니면 0. */
  function failChoiceLeft(table) {
    const pending = table.test && table.test.failChoice;
    const rule = pending ? MKH.auto.failChoice(pending.code) : null;
    const short = rule ? shortfall(table) : 0;
    const first = rule && rule.differ ? Math.min(short, rule.options.length) : rule && rule.each ? short : 1;
    return rule && short ? (pending.left === undefined ? first : pending.left) : 0;
  }

  /* 12-22 「모자란 만큼 서로 다른 선택지」(신들로부터 버림받다 · 트루넴브라의 목소리 …): 이미 고른 선택지는 다시 못 고른다. */
  function failChosen(table, optionIndex) {
    return ((table.test && table.test.failChoice && table.test.failChoice.done) || []).includes(optionIndex);
  }

  const SPENDS = { clues: 'clues', resources: 'resources', actions: 'actions', dropClues: 'clues' };

  /* 그 선택지가 내라는 것(단서 · 자원 · 행동 · 놓을 단서)이 모자란가 — 고르는 폭로 · 실패 고르기가 같이 쓴다(낼 수 없는 선택지는 못 고른다). */
  function cannotPay(seat, option) {
    return option.effects.some(
      (effect) => SPENDS[effect.op] && seat[SPENDS[effect.op]] + (effect.op === 'dropClues' ? -effect.count : effect.by) < 0,
    );
  }

  /* 12-19 지옥불: 「실패했고 단서가 n 개 이상이면 그 대신 둘 다」(구문 「실패하면 고르기 (단서 n 이상이면 모두): …」) — 그때는 「모두」 단추 하나(optionIndex -1). */
  function failChoiceAll(table) {
    const rule = failChoiceLeft(table) ? MKH.auto.failChoice(table.test.failChoice.code) : null;
    return Boolean(rule && rule.allAt && table.seats[table.test.seat].clues >= rule.allAt);
  }

  function chooseFailAll(table) {
    const seat = table.seats[table.test.seat];
    const code = table.test.failChoice.code;
    table.test.failChoice.left = 0;
    log(table, seat.name + ': 「' + nameOf(code) + '」 — 단서가 많아 둘 다 받아요.');
    MKH.auto
      .failChoice(code)
      .options.forEach((option) => withLiveItem(table, { seat: seat.id, code }, undefined, (item) => runEffects(table, seat, item, option.effects)));
    return true;
  }

  function chooseFail(table, optionIndex) {
    if (failChoiceAll(table) !== (optionIndex === -1)) {
      return false;
    }
    if (optionIndex === -1) {
      return chooseFailAll(table);
    }
    const left = failChoiceLeft(table);
    const seat = left ? table.seats[table.test.seat] : null;
    const code = left ? table.test.failChoice.code : '';
    const option = left ? MKH.auto.failChoice(code).options[optionIndex] : null;
    if (!option || option.effects.some((effect) => effect.op === 'unknown') || failChosen(table, optionIndex)) {
      return false;
    }
    if (cannotPay(seat, option)) {
      log(table, seat.name + ': 「' + nameOf(code) + '」 — 낼 것이 모자라 그 선택지는 고를 수 없어요.');
      return false;
    }
    if (!withLiveItem(table, { seat: seat.id, code }, undefined, (item) => hasTargets(table, seat, item, option))) {
      log(table, seat.name + ': 「' + nameOf(code) + '」 — 고를 카드가 없어 그 선택지는 고를 수 없어요.');
      return false;
    }
    table.test.failChoice.left = left - 1;
    if (MKH.auto.failChoice(code).differ) {
      table.test.failChoice.done = (table.test.failChoice.done || []).concat(optionIndex);
    }
    log(
      table,
      seat.name +
        ': 「' +
        nameOf(code) +
        '」 — ' +
        (option.manual ? '다른 선택지를 골랐어요(카드 글대로 손으로 해 주세요).' : option.text.replace(/\b\d{5}[a-z]?\b/g, nameOf) + '.'),
    );
    withLiveItem(table, { seat: seat.id, code }, undefined, (item) => runEffects(table, seat, item, option.effects));
    return true;
  }

  function effectDiscardRandom(table, seat, item, effect) {
    for (let left = effect.count; left > 0; left -= 1) {
      const pool = seat.hand.map((code, index) => index).filter((index) => !effect.safe || !isWeakness(seat.hand[index]));
      if (!pool.length) {
        return;
      }
      discardFromHand(table, seat, pool[Math.floor(Math.random() * pool.length)]);
    }
  }

  /* 판정에 모자란 만큼 받는다(선택지 「모자란 만큼 공포」) — 판정이 열려 있을 때만. */
  function effectTakeShort(table, seat, item, effect) {
    const short = table.test ? shortfall(table) : 0;
    seat[effect.take] += short;
    log(table, seat.name + ': 모자란 만큼 ' + TAKE_WORDS[effect.take] + ' ' + short + '.');
  }

  function effectDropClues(table, seat, item, effect) {
    const place = placeOf(table, seat.at);
    const dropped = place ? Math.min(effect.count, seat.clues) : 0;
    if (dropped) {
      seat.clues -= dropped;
      place.clues += dropped;
      log(table, seat.name + ': 단서 ' + dropped + '개를 「' + nameOf(place.code) + '」에 놓았어요.');
    }
    /* 12-19 혼란: 「놓지 못한 단서마다 공포 1」. */
    if (effect.shortHorror && effect.count > dropped) {
      seat.horror += effect.count - dropped;
      autoLog(table, seat.name + ': 놓지 못한 단서 ' + (effect.count - dropped) + '개 — 공포 ' + (effect.count - dropped) + '.');
    }
  }

  /* 공개한 줄의 카드(item.shown — 폭로)면 줄에서 옮기고, 플레이 · 위협 영역의 카드면 그 자리에서 옮긴다. */
  /* effect.tokens = 그 카드에 올려놓을 토큰(은폐 「단서 3개」 · 이성적인 사고 「공포 4개」 — 카드 위 토큰 칸 하나에), effect.agenda = 「현재 주요사건에 부착」하는 약점
     (플레이어 카드라 조우 버린 더미로 가면 안 되므로 위협 영역에 두고 알린다 — 심판의 날 · 검은 바람에 맞서서). 손에서 놓은 카드는 item.entry 로 — 뒤따르는 「봉인」이 그 카드에 봉인한다. */
  function effectToThreat(table, seat, item, effect = {}) {
    /* 12-19 20:16: 「주요사건 · 주요목적에 붙이기」는 그 덱의 지금 장에 붙인다(전에는 위협 영역에 두고 알림만). */
    if (item.shown !== undefined && (effect.agenda || effect.act)) {
      shownTo(table, item.shown, 'thread', effect.act ? 'act' : 'agenda');
    } else if (item.shown !== undefined) {
      shownTo(table, item.shown, 'threat', seat.id);
    } else if (item.fromHand && seat.hand.includes(item.code)) {
      seat.hand.splice(seat.hand.lastIndexOf(item.code), 1);
      item.entry = { uid: nextUid(table), code: item.code, exhausted: false, tokens: effect.tokens || 0 };
      seat.threat.push(item.entry);
      log(
        table,
        seat.name +
          ': 「' +
          nameOf(item.code) +
          '」을(를) 위협 영역에 놓았어요' +
          (effect.tokens ? '(토큰 ' + effect.tokens + ')' : '') +
          (effect.agenda ? ' — 현재 주요사건에 붙은 카드로 여겨 주세요.' : '.'),
      );
    }
  }

  /* 손에서 꺼낸다(폭로한 약점) — 꺼냈으면 true. */
  function takeFromHand(seat, item) {
    if (!item.fromHand || !seat.hand.includes(item.code)) {
      return false;
    }
    seat.hand.splice(seat.hand.lastIndexOf(item.code), 1);
    return true;
  }

  /* 조사자 자리에서 가장 먼(where 'far') · 이어진(where 'next') 장소 — 하나로 정해질 때만, 아니면 null(확실할 때만 — 12-09 23:52). */
  function placeFrom(table, seat, where) {
    const from = placeOf(table, seat.at);
    if (!from) {
      return null;
    }
    if (where === 'next') {
      const next = neighbors(table, from);
      return next.length === 1 ? next[0] : null;
    }
    const seen = new Set([from.uid]);
    let layer = [from];
    let last = [];
    while (layer.length) {
      last = layer;
      layer = Array.from(new Set(layer.flatMap((place) => neighbors(table, place)))).filter((place) => !seen.has(place.uid));
      layer.forEach((place) => seen.add(place.uid));
    }
    return last.length === 1 && last[0] !== from ? last[0] : null;
  }

  /* 12-16 「조이는 적이 나올 때까지 덱을 한 장 씩 버려야 하는 데 그 기능이 없습니다」: 적이 나올 때까지 조우 덱 맨 위를 버리고, 그 적을 정한 장소에 출현시켜
     이 카드(폭로한 약점)를 붙인다(악을 처단하라 · 대체 아빠는 어디 갔지?). 장소를 하나로 못 정하면 내 장소에 두고 알린다(교전은 걸지 않는다). */
  function effectDigEnemy(table, seat, item, effect) {
    const thrown = [];
    let code = '';
    while (!code && table.enc.deck.length) {
      const top = table.enc.deck.shift();
      if ((MKH.data.card(top) || {}).type_code === 'enemy') {
        code = top;
      } else {
        table.enc.discard.push(top);
        thrown.push(top);
      }
    }
    const tossed = thrown.length ? '조우 덱에서 ' + thrown.map((card) => '「' + nameOf(card) + '」').join(' · ') + '을(를) 버리고 ' : '';
    if (!code) {
      log(table, '알림 — ' + tossed + '조우 덱에 적이 없어요. 「' + nameOf(item.code) + '」은(는) 카드대로 처리해 주세요.');
      return;
    }
    const place = placeFrom(table, seat, effect.where);
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: false, at: place ? place.uid : seat.at, engaged: '' };
    if (takeFromHand(seat, item)) {
      enemy.attached = [{ code: item.code, owner: seat.id }];
    }
    table.enemies.push(enemy);
    autoLog(
      table,
      tossed +
        '「' +
        nameOf(code) +
        '」이(가) ' +
        (place ? '「' + nameOf(place.code) + '」에 ' : '') +
        '출현 — 「' +
        nameOf(item.code) +
        '」을(를) 붙였어요.',
    );
    if (!place) {
      log(
        table,
        '알림 — 「' +
          nameOf(code) +
          '」이(가) 나올 장소를 하나로 정하지 못해 ' +
          seat.name +
          '의 장소에 두었어요. 카드대로 옮겨 주세요(교전은 걸지 않았어요).',
      );
    }
  }

  /* 「당신의 위치에서 가장 먼 장소에 부착」(이자벨을 찾아서) — 하나로 못 정하면 위협 영역에 두고 알린다. */
  function effectAttachFarthest(table, seat, item) {
    const place = placeFrom(table, seat, 'far');
    if (!place) {
      effectToThreat(table, seat, item);
      log(table, '알림 — 가장 먼 장소를 하나로 정하지 못했어요. 「' + nameOf(item.code) + '」을(를) 그 장소로 옮겨 주세요.');
      return;
    }
    if (takeFromHand(seat, item)) {
      place.attach = (place.attach || []).concat(item.code);
      moveLog(table, '「' + nameOf(item.code) + '」을(를) 「' + nameOf(place.code) + '」에 부착했어요.', item.code, { place });
    }
  }

  /* 판정 없이 회피(교활한 움직임 「같은 장소의 적 모두」 · 유인 「엘리트가 아닌 적 하나」 — 하나로 정해질 때만, 아니면 알림). */
  function effectAutoEvade(table, seat, item, effect) {
    const elite = (enemy) => /\bElite\b/.test(String((MKH.data.card(enemy.code) || {}).traits_en || ''));
    const here = table.enemies.filter(
      (enemy) => seat.at && enemy.at === seat.at && (effect.all || !elite(enemy)) && (!effect.trait || hasTraitCode(enemy.code, effect.trait)),
    );
    if (!effect.all && here.length > 1) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 회피할 적이 여럿이에요. 적 창에서 하나를 소진 · 교전 해제해 주세요.');
      return;
    }
    here.forEach((enemy) => slipAway(table, enemy));
    here.forEach((enemy) => evadedForced(table, seat, enemy));
    log(
      table,
      seat.name +
        ': 「' +
        nameOf(item.code) +
        '」 — ' +
        (here.length ? here.map((enemy) => nameOf(enemy.code)).join(', ') + '을(를) 회피했어요(소진 · 교전 해제).' : '회피할 적이 없어요.'),
    );
  }

  function effectExhaustAssets(table, seat) {
    seat.play.forEach((asset) => (asset.exhausted = true));
    log(table, seat.name + ': 조종하는 자산을 모두 소진했어요.');
  }

  function effectHorrorPerDamage(table, seat, item, effect) {
    const horror = Math.floor(seat.damage / effect.per);
    seat.horror += horror;
    log(table, seat.name + ': 피해 ' + seat.damage + ' → 공포 ' + horror + '.');
  }

  /* 12-17 08:36: 「같은 카드가 없는 가장 가까운 장소에 붙인다」 — 내 장소부터 거리 차례로, 그 거리의 후보가 하나일 때만(여럿이면 내 장소에 두지 않고 알림). */
  function effectAttachNearest(table, seat, item, effect = {}) {
    const from = seat && placeOf(table, seat.at);
    if (item.shown === undefined || !from) {
      return;
    }
    /* 12-19: 「가장 가까운 [[특성]] 장소」(끈끈한 발 · 차원의 틈) — 그 특성 장소만. */
    const free = (place) =>
      !(place.attach || []).some((other) => (other.code || other) === item.code) && (!effect.trait || hasTraitCode(place.code, effect.trait));
    const seen = new Set([from.uid]);
    let layer = [from];
    while (layer.length) {
      const hits = layer.filter(free);
      if (hits.length === 1) {
        shownTo(table, item.shown, 'place', hits[0].uid);
        return;
      }
      if (hits.length > 1) {
        log(
          table,
          '알림 — 「' + nameOf(item.code) + '」을(를) 붙일 가장 가까운 장소가 ' + hits.length + '곳이에요. 공개한 카드를 눌러 골라 붙여 주세요.',
        );
        return;
      }
      layer = Array.from(new Set(layer.flatMap((place) => neighbors(table, place)))).filter((place) => !seen.has(place.uid));
      layer.forEach((place) => seen.add(place.uid));
    }
    log(table, '알림 — 「' + nameOf(item.code) + '」을(를) 붙일 장소가 없어요. 카드대로 처리해 주세요.');
  }

  /* 조건 급증: 맞으면 한 장 더 뽑는다(키워드 급증과 같은 길). */
  const SURGE_CHECKS = {
    '단서 없음': (table, seat) => !seat.clues,
    '장소 단서 없음': (table, seat) => !(placeOf(table, seat.at) || {}).clues,
    '범람 없음': (table, seat) => !(placeOf(table, seat.at) || {}).flood,
    '그림자 적 없음': (table) => !table.enemies.some((enemy) => enemy.shadow),
    '적 없음': (table) => !table.enemies.length,
    '특성 적 없음': (table, seat, effect) => !table.enemies.some((enemy) => hasTraitCode(enemy.code, effect.trait)),
  };

  function effectSurgeIf(table, seat, item, effect) {
    if (seat && SURGE_CHECKS[effect.when](table, seat, effect)) {
      autoLog(table, '「' + nameOf(item.code) + '」 — 급증(' + effect.when + (effect.trait ? ' ' + effect.trait : '') + '): 한 장 더 뽑아요.');
      drawEncounter(table, seat, true);
    } else if (seat && effect.elseByHand) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 급증 조건이 아니에요. 나머지 폭로는 카드대로 손으로 해 주세요.');
    }
  }

  function effectAttachHere(table, seat, item) {
    const place = placeOf(table, seat.at);
    if (item.shown === undefined || !place) {
      return;
    }
    if ((place.attach || []).some((other) => (other.code || other) === item.code)) {
      log(table, '알림 — 「' + nameOf(place.code) + '」에 「' + nameOf(item.code) + '」이(가) 이미 붙어 있어요. 카드대로 처리해 주세요.');
      return;
    }
    shownTo(table, item.shown, 'place', seat.at);
  }

  /* 12-17 11:30 망령 「응」: 「Attach to your location.」 사건(바리케이드 · 미끼 · 매복 · 함정 …) — 낸 뒤 버린 더미가 아니라 내 장소에 붙는다(주인 = 낸 조사자).
     붙은 뒤의 일(적이 못 들어옴 · 들어오면 반응 …)은 카드 글대로 사람이. 같은 장소에 같은 카드가 이미 있으면 붙이지 않고 알린다. */
  function effectAttachPlayedHere(table, seat, item) {
    const place = placeOf(table, seat.at);
    const at = seat.discard.lastIndexOf(item.code);
    if (!place || at < 0) {
      log(table, '알림 — 「' + nameOf(item.code) + '」을(를) 붙일 장소가 없어요(버린 더미에 있어요).');
      return;
    }
    if ((place.attach || []).some((other) => (other.code || other) === item.code)) {
      log(
        table,
        '알림 — 「' + nameOf(place.code) + '」에 「' + nameOf(item.code) + '」이(가) 이미 붙어 있어요(장소마다 한 장 — 버린 더미에 뒀어요).',
      );
      return;
    }
    seat.discard.splice(at, 1);
    const uses = MKH.auto.startingUses(item.code, Math.max(1, table.order.length));
    place.attach = (place.attach || []).concat({ code: item.code, owner: seat.id, tokens: uses });
    autoLog(table, '「' + nameOf(item.code) + '」을(를) 「' + nameOf(place.code) + '」에 붙였어요 — 붙은 뒤의 일은 카드 글대로.');
  }

  /* 이 카드 버리기: 주요사건 옆의 카드(item.side)면 조우 버린 더미로, 장소에 부착된 카드(item.place)면 그 장소에서 떼어,
     플레이 · 위협 영역의 카드면 그 영역에서 버린 더미로. */
  /* 12-21 「Return X to your hand」(돋보기): 플레이 영역의 이 카드를 주인 손으로. 봉인한 토큰은 주머니로. */
  function effectSelfBackToHand(table, seat, item) {
    if (!seat || !seat.play.concat(seat.threat || []).includes(item)) {
      log(table, '알림 — 「' + nameOf(item.code) + '」은(는) 플레이 영역에 없어 손으로 되돌리지 못했어요.');
      return;
    }
    removeFromZones(seat, item);
    table.bag.push(...(item.sealed || []));
    seat.hand.push(item.code);
    moveLog(table, seat.name + ': 「' + nameOf(item.code) + '」을(를) 손으로 되돌렸어요.', item.code, { seat });
  }

  function effectDiscardSelf(table, seat, item) {
    /* 12-19 교섭 단추: 판의 적이면 조우 버린 더미로, 판정 뒤(성공하면 …)에 받은 카드 자리 사본이면 진짜 카드를 찾아서(078_parley selfSpot). */
    const spot = item.uid && !item.side ? selfSpot(table, item) : null;
    if (spot && spot.kind === 'enemy') {
      discardEnemy(table, spot.card.uid);
      return;
    }
    if (spot && spot.kind === 'seat' && spot.card !== item) {
      effectDiscardSelf(table, spot.seat, spot.card);
      return;
    }
    if (spot && spot.kind === 'host') {
      detachCard(table, 'enemy:' + spot.host.uid, spot.index);
      return;
    }
    if (item.thread) {
      leaveThread(table, item.uid, 'discard');
      return;
    }
    if (item.side) {
      leaveAgendaSide(table, item.uid, '');
      return;
    }
    const place = item.place && placeOf(table, item.place);
    if (place) {
      const index = (place.attach || []).findIndex((entry) => (entry.code || entry) === item.code);
      if (index >= 0) {
        moveAttached(table, place, index, 'discard');
      }
      return;
    }
    removeFromZones(seat, item);
    table.bag.push(...(item.sealed || []));
    discardPileOf(table, seat, item.code).push(item.code);
    moveLog(table, seat.name + ': 「' + nameOf(item.code) + '」을(를) 버렸어요.', item.code, { seat });
  }

  /* 라운드에 한 번, 같은 카드 가운데 한 장만 버린다(구문 「한 장만 버리기」 — 깊은 어둠 · 다락방의 비밀 등). 라운드 끝(roundEndForced)이 table.roundOnce 를 둔다. */
  function effectDiscardOneCopy(table, seat, item) {
    const done = table.roundOnce || [];
    if (!done.includes(item.code)) {
      done.push(item.code);
      effectDiscardSelf(table, seat, item);
    }
  }

  /* 주요사건 옆 자리의 카드 한 장을 조우 버린 더미(seatId 가 빈 글) 또는 그 조사자의 위협 영역으로. 12-14 망령 「손으로 할 수도 있어야」: 탁자 창에서도 같은 길. */
  function leaveAgendaSide(table, uid, seatId) {
    const index = (table.agendaSide || []).findIndex((item) => item.uid === uid);
    if (index < 0) {
      return;
    }
    const [item] = table.agendaSide.splice(index, 1);
    const seat = table.seats[seatId];
    if (seat) {
      seat.threat.push({ uid: nextUid(table), code: item.code, exhausted: false, tokens: 0 });
      moveLog(table, seat.name + ': 주요사건 옆의 「' + nameOf(item.code) + '」을(를) 위협 영역에 놓았어요.', item.code, { seat });
    } else {
      table.enc.discard.push(item.code);
      moveLog(table, '주요사건 옆의 「' + nameOf(item.code) + '」을(를) 버렸어요.', item.code);
    }
  }

  /* 판정에 실패하면 이 카드를 위협 영역에(구문 「실패하면 위협 영역에」) — 「실패 효과 받기」 때(takeFailEffects). 공개한 줄의 카드만. */
  function effectFailThreat(table, seat, item) {
    if (table.test && item.shown !== undefined) {
      table.test.onFailThreat = { code: item.code, seat: seat.id };
    }
  }

  /* 판정에 성공하면 이 카드를 버린다(구문 「성공하면 이 카드 버리기」) — 판정을 끝낼 때(endTest → discardOnSuccess). */
  function effectSuccessDiscard(table, seat, item) {
    if (table.test) {
      table.test.onSuccess = { seat: seat.id, uid: item.uid || '' };
    }
  }

  /* 12-19 차원문 봉인: 단추가 연 판정에 성공하면 하는 일을 걸어 둔다(endTest → successDoEffects). */
  function effectSuccessDo(table, seat, item, effect) {
    if (table.test) {
      table.test.successDo = (table.test.successDo || []).concat(laterEntry(table, seat, item, effect));
    }
  }
  /* 12-19 교섭 단추: 판정을 끝낼 때 「이 카드」를 다시 찾을 수 있게 누른 카드의 자리(uid · 장소)도 적어 둔다(078_parley selfSpot). */
  /* 12-22: 고른 대상(table.target)도 — 「성공하면 적 쓰러뜨리기」가 판정을 열 때 고른 그 적에게. */
  function laterEntry(table, seat, item, effect) {
    return { seat: seat.id, code: item.code, uid: item.uid || '', place: item.place || '', target: table.target || '', effects: effect.effects };
  }
  function successDoEffects(table) {
    laterEffects(table, table.test.successDo);
  }
  function laterEffects(table, entries) {
    const margin = table.test ? testMargin(table, testResult(table)) : undefined;
    (entries || []).forEach((entry) => {
      const seat = table.seats[entry.seat];
      if (seat) {
        table.target = entry.target;
        withLiveItem(table, entry, margin, (item) => runEffects(table, seat, item, entry.effects));
        delete table.target;
      }
    });
  }

  /* 12-19 중심 차원 관문 면: 그 특성의 적에게 피해(구문 「특성 적 피해 …」). 여럿이면 첫 적에게 넣고 알린다(옮기는 것은 사람이). */
  function effectTraitEnemyHit(table, seat, item, effect) {
    const targets = table.enemies.filter((enemy) => hasTraitCode(enemy.code, effect.trait));
    const enemy = targets[0];
    if (!enemy || enemyImmune(table, enemy)) {
      log(
        table,
        '알림 — 「' +
          nameOf(item.code) +
          '」: ' +
          (enemy ? '「' + nameOf(enemy.code) + '」은(는) 피해를 받지 않아요.' : effect.trait + ' 적이 판에 없어요.'),
      );
      return;
    }
    if (effect.cost && !payTraitHit(table, seat, item, effect.cost)) {
      return;
    }
    const count = effect.margin && (item.margin || 0) >= effect.margin ? effect.bigCount : effect.count;
    enemy.damage += count;
    autoLog(
      table,
      '「' +
        nameOf(item.code) +
        '」 — 「' +
        nameOf(enemy.code) +
        '」에게 피해 ' +
        count +
        '.' +
        (targets.length > 1 ? ' 그 특성의 적이 여럿이에요 — 다른 적이면 옮겨 주세요.' : ''),
    );
    defeatIfDead(table, enemy);
  }

  /* 대가: 그 장소 둘레의 단서를 먼저, 모자라면 내 단서. 둘 다 모자라면 false. */
  function payTraitHit(table, seat, item, cost) {
    const place = table.places.find((one) => one.code === cost.code);
    if (place && (place.around || 0) >= cost.around) {
      place.around -= cost.around;
      log(table, seat.name + ': 「' + nameOf(place.code) + '」 둘레의 단서 ' + cost.around + '을(를) 치웠어요(둘레 ' + place.around + ').');
      return true;
    }
    if (seat.clues >= cost.clues) {
      seat.clues -= cost.clues;
      log(table, seat.name + ': 단서 ' + cost.clues + '을(를) 냈어요.');
      return true;
    }
    log(table, '알림 — 「' + nameOf(item.code) + '」: 둘레 단서 ' + cost.around + '도, 내 단서 ' + cost.clues + '도 모자라 피해를 주지 못했어요.');
    return false;
  }

  /* 12-19 외부 신들의 전쟁: 내 단서를 그 장소의 「둘레」에(place.around — 장소의 단서가 아니라 발견할 수 없다). */
  function effectAroundClue(table, seat, item, effect) {
    const place = table.places.find((one) => one.code === effect.code);
    const count = Math.min(seat.clues, effect.count);
    if (!place || !count) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: ' + (place ? '낼 단서가 없어요.' : '「' + nameOf(effect.code) + '」이(가) 판에 없어요.'));
      return;
    }
    seat.clues -= count;
    place.around = (place.around || 0) + count;
    log(table, seat.name + ': 단서 ' + count + '을(를) 「' + nameOf(place.code) + '」 둘레에 놓았어요(둘레 ' + place.around + ').');
  }

  /* 부착된 장소에 있는 조사자마다 피해 · 공포(구문 「부착된 장소의 조사자마다 공포 +1」). */
  function effectHitAttachedPlace(table, seat, item, effect) {
    standingSeats(table)
      .filter((other) => other.at && other.at === item.place)
      .forEach((other) => {
        other[effect.take] += effect.count;
        log(table, other.name + ': 「' + nameOf(item.code) + '」 — ' + TAKE_WORDS[effect.take] + ' ' + effect.count + '.');
      });
  }

  function effectDiscover(table, seat, item, effect) {
    const place = placeOf(table, seat.at);
    const found = Math.min(
      effect.count,
      place && !clueBarred(table, place, true) && !ruleBarred(table, seat, '단서 찾기', '단서를 발견하지 못해요') ? place.clues : 0,
    );
    if (found) {
      place.clues -= found;
      seat.clues += found;
    }
    log(table, seat.name + ': 단서 ' + found + '개를 발견했어요.');
  }

  /* 12-10 00:35 망령 「응 계속 해」: 대상을 고르는 일(구문 「적 피해 1」 · 「치유 피해|공포 1」). 고른 대상은 누르는 동안 table.target 에 있다.
     적은 uid, 치유는 「자리:damage」 · 「자리:horror」. */
  /* 12-17 09:34 피해를 받지 않는 적: 그 적의 「피해 안 받음」, 또는 지금 주요사건 · 목적의 「적 피해 막기: <특성|카드>」. */
  function enemyImmune(table, enemy) {
    if (MKH.auto.noDamage(enemy.code) || marksOf(enemy, '피해 안 받음') || alwaysRule(table, enemy, '피해 안 받음')) {
      return true;
    }
    return currentThreadCodes(table).some((code) =>
      MKH.auto
        .shieldEnemies(code)
        .some((who) => who === enemy.code || hasTraitCode(enemy.code, who) || englishName(enemy.code) === who.toLowerCase()),
    );
  }

  function effectHitEnemy(table, seat, item, effect) {
    const enemy = table.enemies.find((other) => other.uid === table.target);
    if (enemy && enemyImmune(table, enemy)) {
      log(table, '알림 — 「' + nameOf(enemy.code) + '」은(는) 피해를 받지 않아요.');
    } else if (enemy) {
      const dealt = cappedDamage(table, enemy, effect.count, false);
      enemy.damage += dealt;
      log(table, seat.name + ': 「' + nameOf(enemy.code) + '」에게 피해 ' + dealt + '.');
      defeatIfDead(table, enemy);
    }
  }

  function effectHeal(table, seat, item, effect) {
    const [seatId, kind] = String(table.target || '').split(':');
    const healed = table.seats[seatId];
    if (healed && effect.kinds.includes(kind) && !healBarred(table, healed, kind)) {
      healed[kind] = Math.max(0, healed[kind] - effect.count);
      log(table, seat.name + ': ' + healed.name + '의 ' + TAKE_WORDS[kind] + ' ' + effect.count + '을(를) 치유했어요.');
    }
  }

  /* 그 단추가 대상을 골라야 하면 후보 [{ id, enemy(uid) } | { id, seat, take, count } | { id, who }], 아니면 null(대상 창 — dialogs.js targetHtml 이 그림과 함께 보여 준다). 적 = 같은 장소의 적, 치유 = 같은 장소의 조사자가 받은 피해 · 공포(0 인 것은 빼고). */
  function buttonTargets(table, seat, item, index) {
    const button = MKH.auto.buttons((item || { code: seat.code }).code)[index];
    return effectTargets(table, seat, button.effects);
  }

  /* 12-17 09:44: 손에서 낼 때 대상을 골라야 하는 카드(「내면: 조사자 고르기; 카드 뽑기 3」 · 「내면: 치유 피해 2」)의 후보 — 단추와 같은 길. */
  function playTargets(table, seat, code) {
    return effectTargets(table, seat, MKH.auto.onPlay(code));
  }

  function effectTargets(table, seat, effects) {
    const effect = effects.find((other) => other.target);
    if (!effect) {
      return null;
    }
    if (effect.target === 'enemy') {
      return table.enemies.filter((enemy) => enemyInReach(table, seat, effect, enemy)).map((enemy) => ({ id: enemy.uid, enemy: enemy.uid }));
    }
    if (effect.target === 'seat') {
      return seatChoices(table, seat, effect).map((other) => ({ id: other.id, who: other.id }));
    }
    return standingSeats(table)
      .filter((other) => seat.at && other.at === seat.at)
      .flatMap((other) =>
        effect.kinds
          .filter((kind) => other[kind] > 0)
          .map((kind) => ({ id: other.id + ':' + kind, seat: other.id, take: kind, count: Math.min(effect.count, other[kind]) })),
      );
  }

  /* 적 피해의 후보: 같은 장소(기본), 「@ 장소 특성 X」면 그 특성 장소의 적(「빼고 Y」 특성 적은 빼고). */
  /* 12-19 「교전한 적」(engagedOnly)이면 나와 교전한 적만. 「빼고」 특성은 어느 쪽이든 뺀다(정예 빼고). */
  function enemyInReach(table, seat, effect, enemy) {
    const place = placeOf(table, enemy.at);
    const near = effect.engagedOnly
      ? enemy.engaged === seat.id
      : effect.placeTrait
        ? Boolean(place) && hasTraitCode(place.code, effect.placeTrait)
        : Boolean(seat.at) && enemy.at === seat.at;
    return (
      near &&
      !(effect.notTrait && hasTraitCode(enemy.code, effect.notTrait)) &&
      (!effect.trait || hasTraitCode(enemy.code, effect.trait)) &&
      (!effect.exhausted || enemy.exhausted)
    );
  }

  /* 「인원」이 붙은 수(조사자당)는 조사자 수만큼, 아니면 1. */
  function perInvestigators(table, effect) {
    return effect.per ? Math.max(1, table.order.length) : 1;
  }

  /* 「조사자 고르기」의 후보: 같은 장소(기본) · 이어진 곳까지 · 아무나, 「다른」이면 나는 빼고. */
  function seatChoices(table, seat, effect) {
    const here = placeOf(table, seat.at);
    const near = here ? neighbors(table, here).map((place) => place.uid) : [];
    const reaches = {
      '같은 장소': (other) => seat.at && other.at === seat.at,
      '이어진 곳까지': (other) => seat.at && (other.at === seat.at || near.includes(other.at)),
      아무나: () => true,
    };
    return standingSeats(table).filter((other) => reaches[effect.reach](other) && !(effect.other && other.id === seat.id));
  }

  /* 고른 것을 읽히는 말로: 토큰 이름(skull → 해골)은 기호 표로. */
  function choiceWords(name) {
    return MKH.text.ICONS[name] || name;
  }

  /* 12-17 02:52 은코시 마바티: 방금 뽑은 추종자 · 석판 · 옛 존재 하나를 주머니에 되돌리고, 고른 인장 토큰을 주머니에서 꺼내 대신 공개한다. */
  function effectSigilSwap(table, seat, item, effect) {
    const at = table.drawn.findLastIndex((token) => effect.tokens.includes(token));
    const sigil = table.bag.indexOf(item.hypothesis);
    if (at < 0 || sigil < 0) {
      log(
        table,
        '알림 — 「' +
          nameOf(item.code) +
          '」: ' +
          (at < 0 ? '바꿀 기호 토큰이 없어요' : '주머니에 인장(' + choiceWords(item.hypothesis) + ')이 없어요') +
          '.',
      );
      return;
    }
    const [returned] = table.drawn.splice(at, 1, table.bag.splice(sigil, 1)[0]);
    table.bag.push(returned);
    log(table, '「' + nameOf(item.code) + '」: ' + choiceWords(returned) + ' 대신 인장 ' + choiceWords(item.hypothesis) + '을(를) 공개해요.');
  }

  /* 12-17 08:19 망령 「자동화 할만한건 하자」 — 장소 · 주요사건 강제 효과의 일. */
  function effectDrawEncounter(table, seat, item, effect) {
    if (!seat) {
      return;
    }
    for (let left = effect.count; left > 0; left -= 1) {
      drawEncounter(table, seat, true);
    }
  }

  /* 12-17 09:34 「그 공격을 취소한다」: 가장 최근 적의 공격(table.lastAttack)으로 받은 피해 · 공포를 되돌린다(같은 장소의 공격만 — 카드 글대로 사람이 본다). */
  function effectCancelAttack(table, seat, item) {
    const attack = table.lastAttack;
    const target = attack && !attack.cancelled && table.seats[attack.seat];
    if (!target) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 무를 공격이 없어요. 피해 · 공포를 손으로 되돌려 주세요.');
      return;
    }
    target.damage = Math.max(0, target.damage - attack.damage);
    target.horror = Math.max(0, target.horror - attack.horror);
    /* 12-17 09:44: 기록은 남겨 둔다 — 뒤의 일(「공격한 적 피해 1」 · 「공격받은 조사자」)이 같은 공격을 읽는다. 두 번 무르지는 않는다. */
    attack.cancelled = true;
    autoLog(
      table,
      '「' + nameOf(item.code) + '」 — ' + target.name + '이(가) 받은 공격(피해 ' + attack.damage + ' · 공포 ' + attack.horror + ')을 취소했어요.',
    );
  }

  /* 「그 카드의 폭로 효과를 취소한다」: 이 조사자가 가장 최근에 뽑은 재앙을 버린다(위협 영역 · 장소 · 주요사건 옆 · 공개한 줄에서). 폭로로 이미 생긴 일은 되돌리기로. */
  function effectCancelReveal(table, seat, item) {
    const last = table.lastReveal;
    const drawer = last && table.seats[last.seat];
    /* 12-17 09:44: 「당신의 장소에 있는 조사자가 재앙을 뽑았을 때」 — 같은 장소의 다른 조사자가 뽑은 재앙도 취소한다. */
    if (!drawer || !(drawer.id === seat.id || (seat.at && drawer.at === seat.at))) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 취소할 재앙을 찾지 못했어요. 카드대로 손으로 해 주세요.');
      return;
    }
    delete table.lastReveal;
    const code = last.code;
    const shown = shownList(table);
    const shownAt = shown.map((entry) => entry.code).lastIndexOf(code);
    const threatAt = drawer.threat.map((other) => other.code).lastIndexOf(code);
    const place = table.places.find((other) => (other.attach || []).some((entry) => (entry.code || entry) === code));
    const side = (table.agendaSide || []).find((entry) => entry.code === code);
    const onThread = threadDecks(table)
      .flatMap((name) => table[name].attached || [])
      .find((entry) => entry.code === code);
    if (shownAt >= 0) {
      table.enc.shown = shown.filter((entry, index) => index !== shownAt);
    } else if (threatAt >= 0) {
      drawer.threat.splice(threatAt, 1);
    } else if (place) {
      place.attach = place.attach.filter((entry) => (entry.code || entry) !== code);
    } else if (side) {
      table.agendaSide = table.agendaSide.filter((entry) => entry !== side);
    } else if (onThread) {
      threadDecks(table).forEach((name) => {
        table[name].attached = (table[name].attached || []).filter((entry) => entry !== onThread);
      });
    } else {
      log(table, '알림 — 「' + nameOf(code) + '」이(가) 판에 없어요. 폭로로 생긴 일만 손으로 되돌려 주세요.');
      return;
    }
    table.enc.discard.push(code);
    autoLog(table, '「' + nameOf(item.code) + '」 — 「' + nameOf(code) + '」의 폭로를 취소하고 버렸어요(폭로로 이미 생긴 일은 되돌리기 · − + 로).');
  }

  /* ── 이야기 카드(12-17 11:43 망령 「해」) ──
     뒷면 이야기 창의 「뒷면 글대로 처리」: 이야기 카드 줄(「이야기: …」)의 일을 앞면 카드에 한다 — ctx = { story: 이야기 카드, place: 장소 uid(장소 뒷면), front: 앞면 카드 }.
     「주요목적 넘길 수 있음」은 고르는 일이라 창의 단추로만(여기서는 하지 않는다). */
  const STORY_STEPS = [
    [/^모두 옮기기 (.+)$/, storyMoveAll],
    [/^붙은 카드 버리기$/, storyDiscardAttached],
    [/^승점 더미로$/, storyToVictory],
  ];

  /* 12-22: 표에 없는 일은 카드 효과로 — 앞면 카드가 「이 카드」, 카드를 뒤집은 조사자(없으면 그 장소 · 차례인 조사자)가 「나」. */
  function storyResolve(table, ctx) {
    const seat =
      table.seats[ctx.seat] || seatList(table).find((one) => ctx.place && one.at === ctx.place) || table.seats[table.active] || seatList(table)[0];
    /* 판 밖의 이야기 카드(더미에서 뽑음 · 따로 둠)면 「여기」는 그 조사자의 장소다. */
    const loose = ctx.story === ctx.front || !(ctx.uid || ctx.place);
    const item = { code: ctx.front, uid: ctx.uid || '', place: ctx.place || (loose ? seat.at : '') };
    MKH.auto.storySteps(ctx.story).forEach((step) => {
      const hit = STORY_STEPS.map(([pattern, run]) => [step.match(pattern), run]).find(([found]) => found);
      if (hit) {
        hit[1](table, ctx, hit[0]);
      } else if (step !== '주요목적 넘길 수 있음') {
        runEffects(table, seat, item, MKH.auto.parseSteps(step));
      }
    });
    autoLog(table, '「' + nameOf(ctx.story) + '」 — 뒷면 글대로 처리했어요.');
  }

  function storyMoveAll(table, ctx, found) {
    const target = table.places.find((place) => place.code === found[1] || sameLocation(place.code, found[1]));
    if (!target || !ctx.place) {
      log(table, '알림 — 「' + nameOf(found[1]) + '」이(가) 판에 없어요. 조사자 · 적을 손으로 옮겨 주세요.');
      return;
    }
    const here = (item) => item.at === ctx.place;
    seatList(table)
      .filter(here)
      .forEach((seat) => (seat.at = target.uid));
    table.enemies.filter(here).forEach((enemy) => (enemy.at = target.uid));
  }

  function storyDiscardAttached(table, ctx) {
    const place = placeOf(table, ctx.place);
    while (place && (place.attach || []).length) {
      moveAttached(table, place, 0, 'discard');
    }
  }

  /* 앞면 카드를 승점 더미로: 장소면 판에서 빼고(남은 조사자 · 적은 자리를 비움), 버린 더미 · 따로 둔 곳 · 위협 영역에 있으면 거기서. */
  function storyToVictory(table, ctx) {
    const place = placeOf(table, ctx.place);
    const spot = selfSpot(table, { code: ctx.front, uid: ctx.uid || '', place: ctx.place || '' });
    if (spot && spot.kind !== 'place') {
      LEAVE_SELF[spot.kind](table, spot);
    } else if (place) {
      table.places = table.places.filter((other) => other !== place);
      seatList(table)
        .filter((seat) => seat.at === place.uid)
        .forEach((seat) => (seat.at = ''));
      table.enemies.filter((enemy) => enemy.at === place.uid).forEach((enemy) => (enemy.at = ''));
    } else {
      [table.enc.discard, table.aside].concat(seatList(table).map((seat) => seat.discard)).forEach((pile) => {
        const at = pile.indexOf(ctx.front);
        if (at >= 0) {
          pile.splice(at, 1);
        }
      });
      seatList(table).forEach((seat) => (seat.threat = seat.threat.filter((item) => item.code !== ctx.front)));
    }
    if (!table.victory.includes(ctx.front)) {
      table.victory.push(ctx.front);
    }
  }

  /* ── 적-장소(12-17 11:30 망령 「응」 — 헴록 저택 13장) ──
     규칙(헴록 골짜기 캠페인 규칙서): 적-장소는 적이면서 장소이고, 그 적은 그 장소에 있다. 조사 · 전투 · 회피가 다 되고, 뒤집혀도 조사자 · 적 · 붙은 카드 · 토큰은 그대로.
     쓰러뜨리면 승점 더미로 가고 빈 자리가 남는다 — 그 위층 장소들이 한 층씩 내려오고, 있던 조사자 · 적은 내려온 장소로(위가 비었으면 이웃 장소를 사람이 고른다).
     탁자는 장소를 그대로 두고(카드만 적-장소 면으로) 같은 장소에 「몸」 적(enemy.body = 장소 uid)을 세운다 — 판정 · 피해 · 공격은 적의 길 그대로. */
  function isEnemyLocation(code) {
    return (MKH.data.card(code) || {}).type_code === 'enemy_location';
  }

  /* 이 장소 카드의 적-장소 면(back_link 가 적-장소인 카드) — 없으면 빈 글. */
  function enemyFaceOf(code) {
    const back = (MKH.data.card(code) || {}).back_link;
    return back && isEnemyLocation(back) ? back : '';
  }

  function bodyOf(table, place) {
    return table.enemies.find((enemy) => enemy.body === place.uid);
  }

  function flipToEnemy(table, place) {
    const face = enemyFaceOf(place.code);
    if (face) {
      place.front = place.code;
      place.code = face;
    }
    if (!isEnemyLocation(place.code) || bodyOf(table, place)) {
      return false;
    }
    place.revealed = true;
    const body = {
      uid: nextUid(table),
      code: place.code,
      damage: place.bodyDamage || 0,
      exhausted: false,
      at: place.uid,
      engaged: '',
      body: place.uid,
    };
    table.enemies.push(body);
    delete place.bodyDamage;
    log(table, '「' + nameOf(place.front || place.code) + '」을(를) 적-장소 면 「' + nameOf(place.code) + '」(으)로 뒤집었어요.');
    enemyFlipEffects(table, place, body);
    return true;
  }

  /* 뒤집힐 때의 강제(구문 「뒤집히면( 이어진 곳까지)( 단서 있으면): …」) — 그 장소(· 이어진 장소)의 조사자마다. 알림뿐이면 한 번. */
  function enemyFlipEffects(table, place, body) {
    if (!autoOn(table)) {
      return;
    }
    MKH.auto.enemyFlipLines(place.code).forEach((line) => {
      if (line.needClues && !place.clues) {
        return;
      }
      const reach = [place.uid].concat(line.near ? neighbors(table, place).map((other) => other.uid) : []);
      const seats = line.effects.every((effect) => effect.op === 'tell')
        ? standingSeats(table).slice(0, 1)
        : standingSeats(table).filter((seat) => reach.includes(seat.at));
      seats.forEach((seat) => runEffects(table, seat, { code: body.code, place: place.uid }, line.effects));
    });
  }

  function flipToLocation(table, place) {
    const body = bodyOf(table, place);
    if (body) {
      place.bodyDamage = body.damage;
      table.enemies = table.enemies.filter((enemy) => enemy !== body);
    }
    if (place.front) {
      place.code = place.front;
      delete place.front;
    }
    log(table, '「' + nameOf(place.code) + '」을(를) 장소 면으로 되돌렸어요(피해는 카드에 남겨 둠).');
  }

  /* 쓰러진 적-장소: 승점 더미로(defeatEnemy 가 넣음), 장소를 빼고 같은 열의 위층 장소들을 한 층씩 내린다. */
  function enemyLocationDown(table, body) {
    const place = placeOf(table, body.body);
    if (!place) {
      return;
    }
    const above = table.places.filter((other) => other.col === place.col && other.row < place.row).sort((left, right) => right.row - left.row);
    const landing = above[0];
    table.places = table.places.filter((other) => other !== place);
    above.forEach((other) => (other.row += 1));
    const here = (item) => item.at === place.uid;
    seatList(table)
      .filter(here)
      .forEach((seat) => (seat.at = landing ? landing.uid : ''));
    table.enemies.filter(here).forEach((enemy) => (enemy.at = landing ? landing.uid : ''));
    if (landing) {
      autoLog(
        table,
        '「' + nameOf(place.code) + '」 자리에 위층 장소들이 한 층씩 내려왔어요. 있던 조사자 · 적은 「' + nameOf(landing.code) + '」(으)로.',
      );
    } else {
      log(table, '알림 — 「' + nameOf(place.code) + '」 위에 장소가 없어요. 있던 조사자는 판 위 띠에서 이웃 장소를 골라 주세요(적은 판 밖에).');
    }
  }

  function effectPlaceBodyAttack(table, seat) {
    const body = table.enemies.find((enemy) => enemy.body && enemy.at === seat.at);
    if (body) {
      enemyHits(table, body, seat);
    }
  }

  /* 12-17 09:44 망령 「다른 조사자를 고르거나 효과를 바꾸는 카드 … 검토해보자」: 방금 공격(table.lastAttack)을 읽는 일 —
     공격한 적에게 피해(반격 · 영웅적인 구출), 내가 대신 받기(응징 · 영웅적인 구출), 그 적과 교전, 적의 피해 + 공포만큼 축복(운명의 손). */
  function lastAttacker(table, item) {
    const attack = table.lastAttack;
    const enemy = attack && table.enemies.find((other) => other.uid === attack.enemy);
    if (!enemy) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 방금 공격한 적이 판에 없어요. 카드대로 손으로 해 주세요.');
    }
    return enemy;
  }

  function effectHitAttacker(table, seat, item, effect) {
    const enemy = lastAttacker(table, item);
    if (enemy && enemyImmune(table, enemy)) {
      log(table, '알림 — 「' + nameOf(enemy.code) + '」은(는) 피해를 받지 않아요.');
    } else if (enemy) {
      enemy.damage += effect.count;
      autoLog(table, '「' + nameOf(item.code) + '」 — 공격한 「' + nameOf(enemy.code) + '」에게 피해 ' + effect.count + '.');
      defeatIfDead(table, enemy);
    }
  }

  function effectEngageAttacker(table, seat, item) {
    const enemy = lastAttacker(table, item);
    if (enemy) {
      enemy.engaged = seat.id;
      autoLog(table, '「' + nameOf(item.code) + '」 — ' + seat.name + '이(가) 「' + nameOf(enemy.code) + '」와(과) 교전해요.');
    }
  }

  function effectTakeAttack(table, seat, item) {
    const attack = table.lastAttack;
    const from = attack && !attack.cancelled && table.seats[attack.seat];
    if (!from || from.id === seat.id) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 대신 받을 공격이 없어요(다른 조사자가 방금 받은 공격만). 손으로 옮겨 주세요.');
      return;
    }
    from.damage = Math.max(0, from.damage - attack.damage);
    from.horror = Math.max(0, from.horror - attack.horror);
    seat.damage += attack.damage;
    seat.horror += attack.horror;
    attack.seat = seat.id;
    autoLog(
      table,
      '「' +
        nameOf(item.code) +
        '」 — ' +
        seat.name +
        '이(가) ' +
        from.name +
        ' 대신 공격(피해 ' +
        attack.damage +
        ' · 공포 ' +
        attack.horror +
        ')을 받았어요.',
    );
  }

  function effectBlessByAttack(table, seat, item) {
    const attack = table.lastAttack;
    if (!attack) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 방금 공격이 없어요. 축복 토큰을 손으로 넣어 주세요.');
      return;
    }
    const before = table.bag.length;
    for (let left = attack.damage + attack.horror; left > 0; left -= 1) {
      effectBagAdd(table, seat, item, { token: 'bless' });
    }
    autoLog(table, '「' + nameOf(item.code) + '」 — 주머니에 축복 토큰 ' + (table.bag.length - before) + '개.');
  }

  /* 최면을 거는 시선: 주머니에서 무작위 토큰 하나를 보고(주머니에 그대로), 기호 토큰이면 공격한 적에게 그 적의 피해(「피해 또는 공포」면 큰 쪽). */
  function effectGazeToken(table, seat, item, effect) {
    const enemy = lastAttacker(table, item);
    if (!enemy || !table.bag.length) {
      return;
    }
    const token = table.bag[Math.floor(Math.random() * table.bag.length)];
    const card = MKH.data.card(enemy.code) || {};
    const amount = effect.either ? Math.max(card.enemy_damage || 0, card.enemy_horror || 0) : card.enemy_damage || 0;
    autoLog(table, '「' + nameOf(item.code) + '」 — 주머니에서 ' + choiceWords(token) + '이(가) 나왔어요.');
    if (SYMBOL_TOKENS.includes(token)) {
      effectHitAttacker(table, seat, item, { count: amount });
    }
  }

  /* 방금 뽑은 조우 카드(table.lastReveal)를 이 조사자가 뽑은 것으로(「내가 처리할게!」 · 「이건 네가 처리해!」 · 순교자의 팔보호대):
     위협 영역의 카드와 공개 줄의 주인을 옮기고, 그 카드의 폭로가 연 판정이 열려 있으면 판정하는 조사자를 바꾼다. 폭로로 이미 받은 피해 · 공포는 손으로. */
  function effectTakeReveal(table, seat, item) {
    const last = table.lastReveal;
    const from = last && table.seats[last.seat];
    if (!from || from.id === seat.id) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 넘겨받을 조우 카드가 없어요. 카드대로 손으로 해 주세요.');
      return;
    }
    const threatAt = from.threat.map((other) => other.code).lastIndexOf(last.code);
    if (threatAt >= 0) {
      seat.threat.push(from.threat.splice(threatAt, 1)[0]);
    }
    shownList(table)
      .filter((entry) => entry.code === last.code && entry.seat === from.id)
      .forEach((entry) => (entry.seat = seat.id));
    const test = table.test;
    const moved = test && test.seat === from.id && test.source === last.code;
    if (moved) {
      test.seat = seat.id;
    }
    last.seat = seat.id;
    autoLog(
      table,
      '「' +
        nameOf(item.code) +
        '」 — 「' +
        nameOf(last.code) +
        '」을(를) ' +
        seat.name +
        '이(가) 뽑은 것으로' +
        (moved ? '(판정도 ' + seat.name + '이(가))' : '') +
        '. ' +
        from.name +
        '이(가) 폭로로 이미 받은 것은 손으로 옮겨 주세요.',
    );
  }

  /* 12-17 09:34 경보 수치(달의 어두운 면 · 카지노): 조사자마다 seat.alarm. */
  function raiseAlarm(table, seat, by) {
    seat.alarm = Math.max(0, (seat.alarm || 0) + by);
    autoLog(table, seat.name + ': 경보 ' + (by > 0 ? '+' : '') + by + ' → ' + seat.alarm + '.');
  }

  /* 지금 주요사건 · 목적의 「쓰러뜨린 특성 적 경보 +n」: 그 적을 쓰러뜨린 조사자(판정 중이면 판정한 사람, 아니면 차례인 사람). */
  function alarmOnDefeat(table, enemy) {
    const killer = table.seats[(table.test && table.test.seat) || table.active];
    currentThreadCodes(table).forEach((code) =>
      MKH.auto
        .alarmOnDefeat(code)
        .filter((rule) => hasTraitCode(enemy.code, rule.trait))
        .forEach((rule) => killer && raiseAlarm(table, killer, rule.count)),
    );
  }

  /* 12-17 08:54 결속 카드 찾기: 따로 둔 카드(앉을 때 결속 카드를 둔 곳)에서 그 번호를 손으로 n장 · 덱에 m장(섞기). 모자라면 알림. */
  function effectBondedFetch(table, seat, item, effect) {
    if (!seat) {
      return;
    }
    const take = (count) => {
      const got = [];
      while (got.length < count && table.aside.includes(effect.code)) {
        table.aside.splice(table.aside.indexOf(effect.code), 1);
        got.push(effect.code);
      }
      return got;
    };
    const toHand = take(effect.hand);
    const toDeck = take(effect.deck);
    seat.hand.push(...toHand);
    if (toDeck.length) {
      seat.deck = shuffle(seat.deck.concat(toDeck));
    }
    autoLog(
      table,
      seat.name +
        ': 결속 카드 「' +
        nameOf(effect.code) +
        '」 — 손 ' +
        toHand.length +
        '장' +
        (effect.deck ? ' · 덱에 ' + toDeck.length + '장' : '') +
        '.',
    );
    if (toHand.length + toDeck.length < effect.hand + effect.deck) {
      log(table, '알림 — 따로 둔 결속 카드 「' + nameOf(effect.code) + '」이(가) 모자라요. 카드대로 손으로 맞춰 주세요.');
    }
  }

  /* 12-17 08:54 「게임이 시작될 때 첫 손에 있으면 플레이」(타로 등): 멀리건을 마칠 때(또는 첫 단계로 넘어갈 때) 첫 손의 그 카드를 플레이 영역에. */
  function gameBeginsHand(table, seat) {
    if (!autoOn(table)) {
      return;
    }
    seat.hand
      .filter((code) => MKH.auto.openingPlay(code))
      .forEach((code) => {
        seat.hand.splice(seat.hand.indexOf(code), 1);
        putInPlay(table, seat, playItem(table, code));
        autoLog(table, seat.name + ': 「' + nameOf(code) + '」 — 첫 손에 있어 게임 시작에 냈어요.');
      });
  }

  /* 기회주의자: 판정이 끝나 버린 더미로 간 이 카드를 손으로. */
  function effectReturnToHand(table, seat, item) {
    const at = seat ? seat.discard.lastIndexOf(item.code) : -1;
    if (at >= 0) {
      seat.hand.push(...seat.discard.splice(at, 1));
    }
  }

  /* 「특성 적 한 걸음 Ghoul → 01115」: 그 특성의 교전 안 한 적마다 그 장소 쪽으로 한 걸음 — 첫 걸음이 하나로 정해질 때만(갈리면 알림). */
  function effectTraitStep(table, seat, item, effect) {
    const goals = table.places.filter((place) => effect.toward.some((code) => place.code === code || sameLocation(place.code, code)));
    if (!goals.length) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 적이 갈 「' + nameOf(effect.toward[0]) + '」이(가) 판에 없어요.');
      return;
    }
    const uids = goals.map((place) => place.uid);
    table.enemies
      .filter((enemy) => !enemy.engaged && hasTraitCode(enemy.code, effect.trait) && !uids.includes(enemy.at))
      .forEach((enemy) => {
        const steps = stepsToward(table, placeOf(table, enemy.at), uids, enemy);
        if (steps.length !== 1) {
          log(table, '알림 — 「' + nameOf(enemy.code) + '」: 갈 길이 ' + (steps.length ? '여럿이에요' : '없어요') + '. 손으로 옮겨 주세요.');
          return;
        }
        enemy.at = steps[0].uid;
        autoLog(table, '「' + nameOf(enemy.code) + '」이(가) 「' + nameOf(steps[0].code) + '」(으)로 한 걸음 움직였어요.');
        engageIfAlone(table, enemy, null);
      });
  }

  /* 「파멸 적마다 Ghoul @ 01112|01115」: 그 장소들에 있는 그 특성 적마다 지금 주요사건에 파멸 1. */
  function effectDoomPerEnemy(table, seat, item, effect) {
    const places = table.places
      .filter((place) => effect.at.some((code) => place.code === code || sameLocation(place.code, code)))
      .map((place) => place.uid);
    const count = table.enemies.filter((enemy) => places.includes(enemy.at) && hasTraitCode(enemy.code, effect.trait)).length;
    if (count && !insteadOfDoom(table, count, true)) {
      table.agenda.doom += count;
      autoLog(
        table,
        '「' + nameOf(item.code) + '」: 파멸 ' + count + '(그 장소의 ' + (MKH.data.traitName(effect.trait) || effect.trait) + ' 적마다).',
      );
    }
  }

  /* 12-19 망령 「자동화가 남은 덩어리들 처리해」: 그 단계가 끝날 때까지 붙는 능력치(백과사전 — 고른 조사자에게) — seat.phaseMods, 단계를 넘길 때 지운다(nextPhase). */
  function effectPhaseBoost(table, seat, item, effect) {
    const now = (seat.phaseMods || {})[effect.skill] || 0;
    seat.phaseMods = Object.assign({}, seat.phaseMods, { [effect.skill]: now + effect.by });
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 이번 단계가 끝날 때까지 ' + MKH.text.ICONS[effect.skill] + ' +' + effect.by + '.');
  }

  function phaseMod(seat, key) {
    return ((seat.phaseMods || {})[key] || 0) + ((seat.roundMods || {})[key] || 0);
  }

  function clearPhaseBoosts(table) {
    clearFreeCuts(table);
    clearTimedEffects(table, '단계');
    seatList(table)
      .filter((seat) => seat.phaseMods)
      .forEach((seat) => {
        delete seat.phaseMods;
        log(table, seat.name + ': 이번 단계 동안 붙었던 능력치가 끝났어요.');
      });
  }

  /* 지름길: 이어진 장소로 옮긴다(행동 없이). 이어진 곳이 여럿이면 판 위 띠에서 고르게 둔다(table.moveAsk — view.js moveAskHtml → table.js openMoveAsk). */
  function effectMoveNext(table, seat, item) {
    const here = placeOf(table, seat.at);
    const near = here ? neighbors(table, here) : [];
    if (near.length === 1) {
      walkSeat(table, seat, near[0].uid);
      return;
    }
    if (!near.length) {
      log(table, '알림 — ' + seat.name + ': 「' + nameOf(item.code) + '」 — 이어진 장소가 없어요.');
      return;
    }
    table.moveAsk = (table.moveAsk || [])
      .filter((ask) => ask.seat !== seat.id)
      .concat({ seat: seat.id, code: item.code, places: near.map((place) => place.uid) });
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 옮겨 갈 이어진 장소를 판에서 골라 주세요(판 위 띠).');
  }

  function moveAskDone(table, seatId, placeUid) {
    table.moveAsk = (table.moveAsk || []).filter((ask) => ask.seat !== seatId);
    if (!table.moveAsk.length) {
      delete table.moveAsk;
    }
    if (table.seats[seatId] && placeUid) {
      walkSeat(table, table.seats[seatId], placeUid);
    }
  }

  /* 「나중에 갚을게!」: 고른 조사자의 자원을 모두 가져오고, 라운드 끝에 내 자원을 모두 그 조사자에게 돌려준다(table.loans — returnLoans). */
  function effectBorrowResources(table, seat, item) {
    const lender = table.seats[table.target];
    if (!lender || lender.id === seat.id) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 자원을 가져올 다른 조사자를 고르지 않았어요.');
      return;
    }
    const count = lender.resources;
    lender.resources = 0;
    seat.resources += count;
    table.loans = (table.loans || []).concat({ from: lender.id, to: seat.id, code: item.code });
    log(
      table,
      seat.name + ': 「' + nameOf(item.code) + '」 — ' + lender.name + '의 자원 ' + count + '개를 가져왔어요(라운드 끝에 내 자원을 모두 돌려줘요).',
    );
  }

  function returnLoans(table) {
    (table.loans || []).forEach((loan) => {
      const from = table.seats[loan.from];
      const to = table.seats[loan.to];
      if (from && to) {
        const count = to.resources;
        to.resources = 0;
        from.resources += count;
        autoLog(table, '「' + nameOf(loan.code) + '」 — 라운드 끝: ' + to.name + '의 자원 ' + count + '개를 ' + from.name + '에게 돌려줬어요.');
      }
    });
    delete table.loans;
  }

  /* 고무적인 연설 · 찰스 로스 · 척 퍼거스: 다음에 내는 그 카드(종류 · 영어 특성)의 비용을 깎는다(seat.nextCuts — 손 카드 창이 깎은 값을 보여 주고, 내면 하나를 쓴다). */
  function effectNextCut(table, seat, item, effect) {
    const cut = { by: effect.by, type: effect.type, traits: effect.traits, faction: effect.faction || '', from: item.code, free: effect.free };
    seat.nextCuts = (seat.nextCuts || []).concat(Array.from({ length: effect.count || 1 }, () => Object.assign({}, cut)));
    log(
      table,
      seat.name +
        ': 「' +
        nameOf(item.code) +
        '」 — ' +
        (effect.count > 1 ? '다음에 내는 카드 ' + effect.count + '장까지' : '다음에 내는 카드의') +
        ' 비용 −' +
        effect.by +
        (effect.free ? ', 행동 없이(손 카드 창에서 하나씩 내요)' : '') +
        '.',
    );
  }

  function cutFits(cut, code) {
    const card = MKH.data.card(code) || {};
    if ((cut.code && cut.code !== code) || (cut.faction && ![card.faction_code, card.faction2_code, card.faction3_code].includes(cut.faction))) {
      return false;
    }
    return (!cut.type || card.type_code === cut.type) && (!cut.traits.length || cut.traits.some((trait) => hasTraitCode(code, trait)));
  }

  function nextCutFor(seat, code) {
    return (seat.nextCuts || []).filter((cut) => cutFits(cut, code)).reduce((best, cut) => Math.max(best, cut.by), 0);
  }

  /* 만사에 대비하라: 지금 낼 카드에 걸린 깎기가 「행동 없이」인가(손 카드 창 · playCard). */
  function nextCutFree(seat, code) {
    return (seat.nextCuts || []).some((cut) => cutFits(cut, code) && cut.free && cut.by === nextCutFor(seat, code));
  }

  /* 단계가 바뀌면 「행동 없이」 깎기의 남은 몫은 사라진다(그 카드를 낸 동안만). */
  function clearFreeCuts(table) {
    seatList(table)
      .filter((seat) => (seat.nextCuts || []).some((cut) => cut.free))
      .forEach((seat) => {
        seat.nextCuts = seat.nextCuts.filter((cut) => !cut.free);
        if (!seat.nextCuts.length) {
          delete seat.nextCuts;
        }
        log(table, seat.name + ': 행동 없이 내는 몫이 남았지만 단계가 바뀌어 사라졌어요.');
      });
  }

  function useNextCut(table, seat, code) {
    const best = nextCutFor(seat, code);
    const index = (seat.nextCuts || []).findIndex((cut) => cutFits(cut, code) && cut.by === best);
    if (index < 0) {
      return;
    }
    const [cut] = seat.nextCuts.splice(index, 1);
    if (!seat.nextCuts.length) {
      delete seat.nextCuts;
    }
    log(table, seat.name + ': 「' + nameOf(cut.from) + '」의 비용 깎기(−' + cut.by + ')를 「' + nameOf(code) + '」에 썼어요.');
  }

  /* 12-19 열쇠: 가진 열쇠를 모두 내 장소에(퇴각 · 데이곤의 침소 석판). 적 위의 열쇠(enemy.keys — 황혼회 간수 · 융합체 · 오세이로스 마쉬 …)는 적 창에서 가져가고 얹으며,
     적이 판을 떠나면 그 장소에 남는다(shedAttached). */
  function effectDropAllKeys(table, seat) {
    const place = placeOf(table, seat.at);
    const keys = seat.keys || [];
    if (!place || !keys.length) {
      return;
    }
    place.keys = (place.keys || []).concat(keys);
    seat.keys = [];
    log(table, seat.name + ': 가진 열쇠 ' + keys.length + '개(' + keys.join(' · ') + ')를 「' + nameOf(place.code) + '」에 내려놓았어요.');
  }

  function takeEnemyKey(table, seat, uid, index) {
    const enemy = table.enemies.find((item) => item.uid === uid);
    const key = enemy && (enemy.keys || [])[index];
    if (!key) {
      return;
    }
    enemy.keys = enemy.keys.filter((_, at) => at !== index);
    seat.keys = (seat.keys || []).concat(key);
    log(table, seat.name + ': 「' + nameOf(enemy.code) + '」 위의 열쇠(' + key + ')를 가져갔어요.');
  }

  function putEnemyKey(table, seat, uid, index) {
    const enemy = table.enemies.find((item) => item.uid === uid);
    const key = (seat.keys || [])[index];
    if (!enemy || !key) {
      return;
    }
    seat.keys = seat.keys.filter((_, at) => at !== index);
    enemy.keys = (enemy.keys || []).concat(key);
    log(table, seat.name + ': 열쇠(' + key + ')를 「' + nameOf(enemy.code) + '」 위에 놓았어요.');
  }

  function shedKeys(table, host) {
    const place = placeOf(table, host.at);
    if (!(host.keys || []).length) {
      return;
    }
    if (place) {
      place.keys = (place.keys || []).concat(host.keys);
      log(table, '「' + nameOf(host.code) + '」 위의 열쇠 ' + host.keys.length + '개를 「' + nameOf(place.code) + '」에 남겼어요.');
    } else {
      log(table, '알림 — 「' + nameOf(host.code) + '」 위의 열쇠(' + host.keys.join(' · ') + ')를 둘 장소가 없어요. 손으로 놓아 주세요.');
    }
    host.keys = [];
  }

  function spawnKeys(table, enemy) {
    const count = MKH.auto.spawnKeys(enemy.code);
    if (count) {
      enemy.keys = (enemy.keys || []).concat(Array.from({ length: count }, () => '숨김'));
      autoLog(table, '「' + nameOf(enemy.code) + '」 — 들어오며 따로 둔 열쇠 ' + count + '개를 얹었어요(가져갈 때 색을 적어 주세요).');
    }
  }

  /* 12-19 제레마이어 커비: 덱 위 n장을 펴서 비용이 짝수(홀수)인 카드를 모두 뽑고 나머지는 덱에 섞는다(비용이 없는 카드는 어느 쪽도 아니다). */
  function effectDrawParity(table, seat, item, effect) {
    const shown = seat.deck.splice(0, effect.count);
    const fits = (code) => {
      const cost = (MKH.data.card(code) || {}).cost;
      return typeof cost === 'number' && cost % 2 === (effect.odd ? 1 : 0);
    };
    const drawn = shown.filter(fits);
    seat.hand.push(...drawn);
    seat.deck.push(...shown.filter((code) => !fits(code)));
    shuffle(seat.deck);
    moveLog(
      table,
      seat.name +
        ': 「' +
        nameOf(item.code) +
        '」 — 덱 위 ' +
        shown.length +
        '장 중 비용 ' +
        (effect.odd ? '홀수' : '짝수') +
        ' ' +
        drawn.length +
        '장을 뽑고 나머지는 섞었어요' +
        (drawn.length ? '(' + drawn.map(nameOf).join(', ') + ').' : '.'),
      drawn[0] || item.code,
      { seat },
    );
  }

  /* 12-19 「잘 봐!」 · 힘의 격류: 올릴 때 더 치르는 비용(구문 「올릴 때 비용: 자원|충전 최대 n」) — 판정 띠에서 0 ~ 최대를 고른다(test.spent { 카드: n }).
     바꾸면 차이만큼 치르거나 돌려준다. 충전은 올린 사람의 충전 자산에서 많이 남은 것부터 쓰고, 돌려줄 때는 가져온 자리로(test.charged). */
  const SPEND_FROM = {
    자원: (table, seat, by) => {
      const take = Math.min(by, seat.resources);
      seat.resources -= take;
      return take;
    },
    충전: (table, seat, by, code) => (by >= 0 ? takeCharges(table, seat, by, code) : -giveCharges(table, seat, -by, code)),
  };

  function chargeAssets(seat) {
    return seat.play
      .filter((item) => MKH.auto.usesLabel(item.code) === '충전' && (item.tokens || 0) > 0)
      .sort((left, right) => right.tokens - left.tokens);
  }

  function takeCharges(table, seat, count, code) {
    const taken = (table.test.charged = Object.assign({}, table.test.charged));
    taken[code] = (taken[code] || []).slice();
    let left = count;
    while (left > 0 && chargeAssets(seat).length) {
      const item = chargeAssets(seat)[0];
      item.tokens -= 1;
      taken[code].push(item.uid);
      left -= 1;
    }
    return count - left;
  }

  function giveCharges(table, seat, count, code) {
    const list = ((table.test.charged || {})[code] || []).slice();
    let given = 0;
    while (given < count && list.length) {
      const item = seat.play.find((entry) => entry.uid === list.pop());
      if (item) {
        item.tokens = (item.tokens || 0) + 1;
      }
      given += 1;
    }
    table.test.charged = Object.assign({}, table.test.charged, { [code]: list });
    return given;
  }

  function spendOwner(table, code) {
    const hit = committedCards(table).find(([, card]) => card === code);
    return hit ? hit[0] : null;
  }

  function setSpent(table, code, count) {
    const test = table.test;
    const rule = MKH.auto.commitSpend(code);
    const owner = test && rule && spendOwner(table, code);
    if (!owner) {
      return;
    }
    const before = (test.spent || {})[code] || 0;
    const want = Math.max(0, Math.min(rule.max, count));
    const moved = want > before ? SPEND_FROM[rule.from](table, owner, want - before, code) : -refund(table, owner, rule, code, before - want);
    test.spent = Object.assign({}, test.spent, { [code]: before + moved });
    log(table, owner.name + ': 「' + nameOf(code) + '」에 ' + rule.from + ' ' + test.spent[code] + '개를 썼어요.');
  }

  function refund(table, seat, rule, code, count) {
    if (rule.from === '자원') {
      seat.resources += count;
      return count;
    }
    return giveCharges(table, seat, count, code);
  }

  /* 내린 카드의 쓴 비용은 돌려준다. */
  function refundSpent(table, code) {
    if (table.test && (table.test.spent || {})[code]) {
      setSpent(table, code, 0);
    }
  }

  function spentIconsOf(test, code) {
    const spent = (test.spent || {})[code] || 0;
    return spent ? spent * MKH.auto.spentIcons(code).filter((icon) => icon === test.skill || icon === 'wild').length : 0;
  }

  function effectSpentPayback(table, seat, item, effect) {
    const spent = ((table.test && table.test.spent) || {})[item.code] || 0;
    if (spent) {
      seat.resources += spent * effect.times;
      log(
        table,
        seat.name +
          ': 「' +
          nameOf(item.code) +
          '」 — 쓴 자원 ' +
          spent +
          '개의 ' +
          effect.times +
          '배, 자원 ' +
          spent * effect.times +
          '개를 받았어요.',
      );
    }
  }

  /* 12-19 오만함 · 꿈 기생충: 손에 있으면 내 판정마다 저절로 올린다. 어맨다 샤프의 밑 카드(seat.beneath)도 내 판정마다 올리고 끝나도 버리지 않는다(test.assist 의 beneath). */
  function forcedCommits(table, seat) {
    if (!autoOn(table)) {
      return;
    }
    seat.hand.forEach((code, index) => {
      if (MKH.auto.has(code, 'mustCommit') && !table.test.committed.includes(index) && !commitBlocked(table, seat, code)) {
        table.test.committed.push(index);
        autoLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 판정에 저절로 올렸어요(꼭 올려야 하는 카드).');
      }
    });
    if (seat.beneath) {
      table.test.assist.push({ seat: seat.id, code: seat.beneath, beneath: true });
      autoLog(table, seat.name + ': 밑 카드 「' + nameOf(seat.beneath) + '」을(를) 판정에 올렸어요(끝나도 버리지 않아요).');
    }
  }

  /* 어맨다 샤프(구문 「밑 카드: 조사 시작」): 조사 단계 시작에 카드 1장을 뽑고 밑 카드를 버린 뒤, 손에서 한 장을 골라 밑에(손 카드 창 「밑에 놓기」 — placeBeneath). */
  function beneathTurnover(table) {
    seatList(table)
      .filter((seat) => MKH.auto.has(seat.code, 'beneath'))
      .forEach((seat) => {
        if (!autoOn(table)) {
          log(table, '알림 — ' + seat.name + ': 카드 1장 뽑기 · 밑 카드 버리기 · 손에서 밑에 놓을 카드 고르기.');
          return;
        }
        effectDraw(table, seat, { code: seat.code }, { count: 1 });
        if (seat.beneath) {
          seat.discard.push(seat.beneath);
          autoLog(table, seat.name + ': 밑 카드 「' + nameOf(seat.beneath) + '」을(를) 버리고 카드 1장을 뽑았어요.');
          delete seat.beneath;
        }
        seat.beneathAsk = true;
        log(table, seat.name + ': 손에서 밑에 놓을 카드를 골라 주세요(손 카드 창 「밑에 놓기」).');
      });
  }

  function placeBeneath(table, seat, handIndex) {
    const [code] = seat.hand.splice(handIndex, 1);
    if (!code) {
      return;
    }
    if (seat.beneath) {
      seat.hand.push(seat.beneath);
    }
    seat.beneath = code;
    delete seat.beneathAsk;
    moveLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 밑에 놓았어요.', code, { seat });
  }

  const CARD_EFFECTS = {
    /* 12-17 01:08: 적의 강제 「신화 단계 끝에 / 라운드 끝에 이 적에 파멸」(마법사 교단 · 다곤의 사제) — 「준비됐고 파멸이 없으면」은 그때만. */
    selfDoom: (table, seat, item, effect) => {
      const enemy = table.enemies.find((foe) => foe.uid === item.uid);
      if (enemy && !(effect.onlyIfClear && (enemy.exhausted || enemy.doom))) {
        enemy.doom = (enemy.doom || 0) + effect.count;
      }
    },
    /* 「때 …」는 판정 띠에 단추를 띄울 자리만 정한다(WHEN_TESTS). 누를 때 하는 일은 없다. */
    when: () => {},
    anyHere: () => {},
    attachAsk: (table, seat, item, effect) => seat && addAttachAsk(seat, item, effect.spec),
    sideReveal: (table, seat, item, effect) => {
      const deck = seat && (seat.sideDecks || {})[effect.name];
      if (!deck || !deck.length) {
        log(table, '알림 — ' + (seat ? seat.name + ': ' : '') + effect.name + '이(가) 비었어요.');
        return;
      }
      seat.sideShown = { name: effect.name, code: deck.shift(), cut: effect.cut };
      log(
        table,
        seat.name +
          ': ' +
          effect.name +
          ' 위 「' +
          nameOf(seat.sideShown.code) +
          '」을(를) 펴 두었어요 — 이번 단계 동안 비용 −' +
          effect.cut +
          ' 로 낼 수 있어요.',
      );
    },
    sideReturn: (table, seat, item, effect) => {
      const shown = seat && (seat.sideShown || seat.sideTaken);
      if (!shown || shown.name !== effect.name) {
        return;
      }
      const inHand = !seat.sideShown && seat.hand.lastIndexOf(shown.code);
      if (seat.sideShown || inHand >= 0) {
        if (!seat.sideShown) {
          seat.hand.splice(inHand, 1);
        }
        seat.sideDecks[effect.name].push(shown.code);
        shuffle(seat.sideDecks[effect.name]);
        log(table, seat.name + ': 내지 않은 「' + nameOf(shown.code) + '」을(를) ' + effect.name + '에 되돌려 섞었어요.');
      }
      delete seat.sideShown;
      delete seat.sideTaken;
      delete seat.costCut;
    },
    sideAttach: (table, seat, item, effect) => {
      const deck = seat && (seat.sideDecks || {})[effect.name];
      if (!deck || !deck.length) {
        log(table, '알림 — ' + (seat ? seat.name + ': ' : '') + effect.name + '이(가) 비었어요.');
        return;
      }
      const code = deck.shift();
      const shade = (item.attached || []).some((entry) => entry.code === VENGEFUL_SHADE);
      item.attached = (item.attached || []).concat({ code, owner: seat.id });
      moveLog(table, seat.name + ': ' + effect.name + ' 위 「' + nameOf(code) + '」을(를) 「' + nameOf(item.code) + '」에 붙였어요.', code, { seat });
      if (shade || code === VENGEFUL_SHADE) {
        log(table, '알림 — 「' + nameOf(VENGEFUL_SHADE) + '」이(가) ' + seat.name + '을(를) 공격해요(피해 · 공포는 카드대로 손으로).');
      }
      if (item.attached.length >= 4) {
        log(table, '알림 — 「' + nameOf(item.code) + '」에 영혼이 ' + item.attached.length + '장이에요. 카드를 뒤집고 뒷면 글을 처리해 주세요.');
      }
    },
    /* 따로 덱 넣기는 화면이 버린 더미 창을 연다(table.js pressSeatButton). */
    sideBury: () => {},
    /* 붙은 카드 뽑기 · 시장 보기는 화면이 창을 연다(table.js runCardButton). */
    drawAttached: () => {},
    marketPeek: () => {},
    blackMarket: (table, seat, item, effect) => {
      table.marketAsk = { left: effect.count, seat: seat ? seat.id : '' };
      table.blackMarketRound = table.round;
      log(table, '암시장: 조사자들의 덱 위에서 ' + effect.count + '장을 펴 주세요(판 위 띠).');
    },
    sigilSwap: effectSigilSwap,
    tell: (table, seat, item, effect) => log(table, '알림 — 「' + nameOf(item.code) + '」: ' + effect.text),
    /* 덱 검색은 화면이 한다(table.js openSearch — 그림으로 펴서 고른다). 여기서는 기록만. */
    searchDeck: (table, seat, item, effect) =>
      log(table, seat.name + ': 덱 ' + (effect.count ? '맨 위 ' + effect.count + '장' : '전체') + '을(를) 살펴봐요.'),
    hitEnemy: effectHitEnemy,
    heal: effectHeal,
    testMod: (table, seat, item, effect) => {
      if (table.test) {
        table.test.mod += effect.by;
      } else {
        log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 열린 판정이 없어 보정 ' + effect.by + ' 은(는) 손으로 해 주세요.');
      }
    },
    discover: effectDiscover,
    doom: effectDoom,
    test: effectTest,
    failShort: effectOnFail,
    failTake: effectOnFail,
    toThreat: effectToThreat,
    toHand: (table, seat, item) => item.shown !== undefined && shownTo(table, item.shown, 'hand', seat.id),
    attachHere: effectAttachHere,
    forcedIf: () => {},
    hitHere: effectHitHere,
    placeFill: effectPlaceFill,
    placeDoomAt: effectPlaceDoomAt,
    toPlay: effectToPlay,
    putAtPlace: effectPutAtPlace,
    putOnce: effectPutOnce,
    attachMost: effectAttachMost,
    attachRandom: effectAttachRandom,
    moveToDrawn: effectMoveToDrawn,
    placeDoomHere: effectPlaceDoomHere,
    attachNearestTrait: effectAttachNearestTrait,
    attachEnemyCode: effectAttachEnemyCode,
    attachPlayedHere: effectAttachPlayedHere,
    discardSelf: effectDiscardSelf,
    selfBackToHand: effectSelfBackToHand,
    drawEncounter: effectDrawEncounter,
    bondedFetch: effectBondedFetch,
    cancelAttack: effectCancelAttack,
    cancelReveal: effectCancelReveal,
    pickSeat: () => {},
    pickLocus: effectPickLocus,
    moveLocus: effectMoveLocus,
    factionDoom: effectFactionDoom,
    factionDoomAlone: effectFactionDoomAlone,
    factionDoomMost: effectFactionDoomMost,
    testSeat: () => {},
    attackedSeat: () => {},
    backToMe: () => {},
    testerIfOther: () => {},
    hitAttacker: effectHitAttacker,
    engageAttacker: effectEngageAttacker,
    takeAttack: effectTakeAttack,
    blessByAttack: effectBlessByAttack,
    gazeToken: effectGazeToken,
    drawByMargin: effectDrawByMargin,
    evadeTested: effectEvadeTested,
    placeBodyAttack: effectPlaceBodyAttack,
    takeReveal: effectTakeReveal,
    alarm: (table, seat, item, effect) => seat && raiseAlarm(table, seat, effect.by),
    alarmNearTrait: (table, seat, item, effect) =>
      standingSeats(table)
        .filter((other) => table.enemies.some((enemy) => !enemy.exhausted && enemy.at === other.at && hasTraitCode(enemy.code, effect.trait)))
        .forEach((other) => raiseAlarm(table, other, effect.count)),
    surgeNoRiders: (table, seat, item) => {
      const riding = (table.vehicles || []).some((vehicle) => vehicle.riders.length);
      if (!riding && seat) {
        autoLog(table, '「' + nameOf(item.code) + '」 — 탑승물에 탄 조사자가 없어 급증: 한 장 더 뽑아요.');
        drawEncounter(table, seat, true);
      } else if (riding) {
        log(
          table,
          '알림 — 「' +
            nameOf(item.code) +
            '」: 탄 조사자는 각자 피해 1 · 공포 1 또는 내리기(탑승물 창 「카드 효과로 내리기」 — 이번 라운드 다시 못 탐).',
        );
      }
    },
    leaveOrLose: (table, seat, item, effect) => {
      const ride = seat && vehicleOf(table, seat);
      if (ride) {
        forceLeave(table, seat, ride);
      } else if (seat) {
        seat.resources = Math.max(0, seat.resources - effect.count);
        log(table, seat.name + ': 자원 ' + effect.count + '을(를) 잃었어요(「' + nameOf(item.code) + '」).');
      }
    },
    leaveVehicle: (table, seat) => {
      const ride = seat && vehicleOf(table, seat);
      if (ride) {
        dropRider(ride, seat.id);
        log(table, seat.name + ': 「' + nameOf(ride.code) + '」에서 내렸어요(카드 효과).');
      }
    },
    attachNearest: effectAttachNearest,
    surgeIf: effectSurgeIf,
    floodUp: (table, seat, item) => {
      const place = placeOf(table, item.place || item.uid) || (seat && placeOf(table, seat.at));
      if (place) {
        setFlood(place, (place.flood || 0) + 1);
      }
    },
    returnToHand: effectReturnToHand,
    traitStep: effectTraitStep,
    doomPerEnemy: effectDoomPerEnemy,
    successDiscard: effectSuccessDiscard,
    successDo: effectSuccessDo,
    failDo: effectFailDo,
    selfTo: effectSelfTo,
    selfControl: effectSelfControl,
    controlCard: effectControlCard,
    selfExhaust: effectSelfExhaust,
    selfHit: effectSelfHit,
    selfToken: effectSelfToken,
    selfHurt: effectSelfHurt,
    selfClueTake: effectSelfClueTake,
    selfClueGive: effectSelfClueGive,
    selfIf: effectSelfIf,
    cluesPer: effectCluesPer,
    groupClues: effectGroupClues,
    digDraw: effectDigDraw,
    findDraw: effectFindDraw,
    ignoreNote: effectIgnoreNote,
    handKeep: effectHandKeep,
    horrorOverHand: effectHorrorOverHand,
    tokenPeek: effectTokenPeek,
    attackExtra: effectAttackExtra,
    swarmMore: effectSwarmMore,
    doomToPlace: effectDoomToPlace,
    healTrait: effectHealTrait,
    actionOrHorror: effectActionOrHorror,
    topEnemyDraw: effectTopEnemyDraw,
    hauntDo: effectHauntDo,
    tekeliShuffle: effectTekeliShuffle,
    actionDebt: effectActionDebt,
    sceneStep: effectSceneStep,
    civRescue: effectCivRescue,
    civSlay: effectCivSlay,
    tekeliDraw: effectTekeliDraw,
    pursuitSpawn: effectPursuitSpawn,
    tekeliBottom: effectTekeliBottom,
    tekeliReturn: effectTekeliReturn,
    infestTest: effectInfestTest,
    infestSeal: effectInfestSeal,
    resourceShortHorror: effectResourceShortHorror,
    traitEnemyHit: effectTraitEnemyHit,
    mutate: effectMutate,
    mutateTrait: effectMutateTrait,
    mutateHere: effectMutateHere,
    hitHereByMutations: effectHitHereByMutations,
    mutationCash: effectMutationCash,
    drawDiscardTrait: effectDrawDiscardTrait,
    committedToSwarm: effectCommittedToSwarm,
    deckTopHollow: effectDeckTopHollow,
    hollowReturn: effectHollowReturn,
    committedToHollow: effectCommittedToHollow,
    decide: effectDecide,
    pick: effectPick,
    handPurge: effectHandPurge,
    deckPurge: effectDeckPurge,
    directHitAll: effectDirectHitAll,
    aroundClueDrop: effectAroundClueDrop,
    selfAttack: effectSelfAttack,
    attachNearestFaction: effectAttachNearestFaction,
    huntDown: effectHuntDown,
    ifThen: effectIfThen,
    surgeNow: effectSurgeNow,
    nearTraitDoom: effectNearTraitDoom,
    nearTraitStrike: effectNearTraitStrike,
    findTraitEnemy: effectFindTraitEnemy,
    namedDoom: effectNamedDoom,
    namedStrike: effectNamedStrike,
    namedSpawn: effectNamedSpawn,
    floodHorror: effectFloodHorror,
    eachSeat: effectEachSeat,
    nearDoom: effectNearDoom,
    hereTraitDoom: effectHereTraitDoom,
    floodNear: effectFloodNear,
    placeCluesHere: effectPlaceCluesHere,
    healHere: effectHealHere,
    eachHere: effectEachHere,
    healAll: effectHealAll,
    encounterTopDiscard: effectEncounterTopDiscard,
    floodSelfPlace: effectFloodSelfPlace,
    findSpawnIf: effectFindSpawnIf,
    exhaustEngaged: effectExhaustEngaged,
    portalIn: effectPortalIn,
    enemyToDeck: effectEnemyToDeck,
    peekDiscard: effectPeekDiscard,
    deckUnder: effectDeckUnder,
    testModAttached: effectTestModAttached,
    dropAttachedRandom: effectDropAttachedRandom,
    aroundClue: effectAroundClue,
    wardAdd: effectWardAdd,
    ravage: effectRavage,
    discardOneCopy: effectDiscardOneCopy,
    toAgendaSide: (table, seat, item) => item.shown !== undefined && shownTo(table, item.shown, 'agendaSide'),
    failThreat: effectFailThreat,
    hitAttachedPlace: effectHitAttachedPlace,
    bagAdd: effectBagAdd,
    sealOne: (table, seat, item, effect) => sealIfPossible(table, item.entry || item, effect.token),
    digEnemy: effectDigEnemy,
    attachFarthest: effectAttachFarthest,
    exhaustAssets: effectExhaustAssets,
    autoEvade: effectAutoEvade,
    horrorPerDamage: effectHorrorPerDamage,
    dropResources: (table, seat) => {
      log(table, seat.name + ': 자원 ' + seat.resources + '개를 모두 버렸어요.');
      seat.resources = 0;
    },
    sealPriority: effectSealPriority,
    releaseAll: effectReleaseAll,
    bagRemove: effectBagRemove,
    bagToTest: effectBagToTest,
    tokensToActions: effectTokensToActions,
    toggleUpkeepResource: effectToggleUpkeepResource,
    failChoose: effectFailChoose,
    dropClues: effectDropClues,
    discardRandom: effectDiscardRandom,
    takeShort: effectTakeShort,
    clues: (table, seat, item, effect) => (seat.clues = Math.max(0, seat.clues + effect.by)),
    resources: (table, seat, item, effect) => {
      if (effect.by < 0 || !ruleBarred(table, seat, '자원 얻기', '자원을 얻지 못해요')) {
        seat.resources = Math.max(0, seat.resources + effect.by * perInvestigators(table, effect));
      }
    },
    actions: (table, seat, item, effect) => (seat.actions = Math.max(0, seat.actions + effect.by)),
    damage: (table, seat, item, effect) => (seat.damage = Math.max(0, seat.damage + effect.by)),
    horror: (table, seat, item, effect) => (seat.horror = Math.max(0, seat.horror + effect.by)),
    draw: effectDraw,
    mill: effectMill,
    exhaust: (table, seat, item) => (item.exhausted = true),
    ready: (table, seat, item) => (item.exhausted = false),
    tokens: (table, seat, item, effect) => (item.tokens = Math.max(0, (item.tokens || 0) + effect.by)),
    hypothesis: (table, seat, item, effect) => {
      item.hypothesis = effect.name;
      log(table, (seat ? seat.name + ': ' : '') + '「' + nameOf(item.code) + '」 고른 것 — ' + choiceWords(effect.name) + '.');
    },
    hypothesisClear: (table, seat, item) => {
      item.hypothesis = '';
      log(table, '알림 — ' + (seat ? seat.name + ': ' : '') + '「' + nameOf(item.code) + '」 이번 라운드 준거를 골라 주세요.');
    },
    askButtons: (table, seat, item, effect) => {
      if (seat && item.uid) {
        seat.askButtons = (seat.askButtons || [])
          .filter((ask) => ask.uid !== item.uid)
          .concat({ uid: item.uid, prefix: effect.prefix, round: table.round || 0 });
      }
    },
    refill: (table, seat, item, effect) => (item.tokens = Math.max(item.tokens || 0, effect.count)),
    /* 「토큰 보충 1」 = 처음 수(사용 n)를 넘지 않게 1 더, 「토큰 보충 모두」 = 처음 수까지. */
    replenish: (table, seat, item, effect) => {
      const cap = MKH.auto.startingUses(item.code, seatList(table).length);
      item.tokens = effect.count ? Math.min(cap, (item.tokens || 0) + effect.count) : Math.max(item.tokens || 0, cap);
    },
    cashOut: (table, seat, item) => {
      seat.resources += item.tokens || 0;
      item.tokens = 0;
    },
    clearTokens: (table, seat, item) => (item.tokens = 0),
    intoEncounterTop: effectIntoEncounterTop,
    underDeck: effectUnderDeck,
    phaseBoost: effectPhaseBoost,
    moveNext: effectMoveNext,
    moveToPlace: effectMoveToPlace,
    takePerAction: effectTakePerAction,
    loseActions: effectLoseActions,
    borrowResources: effectBorrowResources,
    nextCut: effectNextCut,
    dropAllKeys: effectDropAllKeys,
    drawParity: effectDrawParity,
    spentPayback: effectSpentPayback,
    discoverPick: effectDiscoverPick,
    discoverAt: effectDiscoverAt,
    drawByCount: effectDrawByCount,
    fillUp: effectFillUp,
    shareOut: effectShareOut,
    giveSeat: effectGiveSeat,
    healPick: effectHealPick,
    healOne: effectHealOne,
    discardIntoDeck: effectDiscardIntoDeck,
    assetTokens: effectAssetTokens,
    assetTokensAt: effectAssetTokensAt,
    clearOwnDoom: effectClearOwnDoom,
    resourcesByDoom: effectResourcesByDoom,
    clearDoomAt: effectClearDoomAt,
    enemyAway: effectEnemyAway,
    enemyDown: effectEnemyDown,
    enemyTest: effectEnemyTest,
    engagePick: effectEngagePick,
    engageAt: effectEngageAt,
    hitTested: effectHitTested,
    testedStaysDown: effectTestedStaysDown,
    testedMoves: effectTestedMoves,
    enemyMoveAt: effectEnemyMoveAt,
    disengageAll: effectDisengageAll,
    movePick: effectMovePick,
    pickedEvade: effectPickedEvade,
    pickedStrikes: effectPickedStrikes,
    hitAllHere: effectHitAllHere,
    gainByMargin: effectGainByMargin,
    moveTo: effectMoveTo,
    blast: effectBlast,
    blastAt: effectBlastAt,
    noAttacks: effectNoAttacks,
    soften: effectSoften,
    softenBy: effectSoftenBy,
    roundBoost: effectRoundBoost,
    nextTest: effectNextTest,
    harder: effectHarder,
    flipMinus: effectFlipMinus,
    committedToPlay: effectCommittedToPlay,
    backAtTurnEnd: effectBackAtTurnEnd,
    resign: effectResign,
    ifMargin: effectIfMargin,
    markSeat: () => {},
    pickedSeat: () => {},
    unknown: (table, seat, item, effect) => log(table, '모르는 구문이에요: ' + effect.text),
  };

  function runEffects(table, seat, item, effects) {
    let doer = seat;
    effects.every((effect) => {
      if (effect.op === 'testerIfOther' && !(table.test && table.test.seat !== seat.id)) {
        return false;
      }
      /* 12-19 강제의 조건(「…, if THIS is ready」 · 「if there is at least 1 investigator at this location」): 안 맞으면 뒤의 일을 하지 않는다. */
      if (effect.op === 'forcedIf' && !FORCED_IF[effect.when](table, item, seat, effect.arg)) {
        return false;
      }
      if (effect.op === 'forcedCond' && !condMet(table, seat, effect.cond, item)) {
        return false;
      }
      /* 12-22 결정 선택지 · 묶음 안의 「필요 …」: 하는 일이 아니라 조건이라, 안 맞으면 뒤의 일을 하지 않는다. */
      if (!CARD_EFFECTS[effect.op] && NEEDS[effect.op]) {
        return !!NEEDS[effect.op](table, item, effect, doer);
      }
      const next = SEAT_SWITCHES[effect.op] ? SEAT_SWITCHES[effect.op](table, seat, item, effect) : doer;
      if (next !== doer && next) {
        log(table, '「' + nameOf(item.code) + '」 — 뒤의 일은 ' + next.name + '에게.');
      }
      doer = next || doer;
      CARD_EFFECTS[effect.op](table, doer, item, effect);
      return true;
    });
  }

  /* 12-17 09:44: 뒤의 일을 받을 조사자를 바꾸는 일 — 고른 조사자(table.target) · 판정하는 조사자 · 방금 공격받은 조사자 · 다시 나. */
  const SEAT_SWITCHES = {
    pickSeat: (table) => table.seats[table.target],
    /* 12-22 의학 서적: 판정은 내가 하고, 성공 · 실패한 뒤의 일은 「대상 조사자 고르기」로 고른 조사자에게. */
    pickedSeat: (table) => table.seats[table.target],
    testSeat: (table) => table.test && table.seats[table.test.seat],
    testerIfOther: (table) => table.test && table.seats[table.test.seat],
    attackedSeat: (table) => table.lastAttack && table.seats[table.lastAttack.seat],
    backToMe: (table, seat) => seat,
  };

  /* 단추의 조건(구문 「필요 …」): 하나라도 안 맞으면 그 단추는 아무 일도 하지 않는다. 수는 주머니에 든 그 토큰의 수(숫자를 적으면 그 수). */
  function bagCount(table, word) {
    return /^\d+$/.test(word) ? Number(word) : table.bag.filter((token) => token === word).length;
  }

  /* 조건의 한쪽 값: 「토큰」 = 그 카드에 놓인 토큰(탄약 · 충전) 수, 그 밖은 주머니의 토큰 수(숫자는 숫자 그대로).
     12-09 감우 조사자 시험: 본보기 「필요 토큰 > 0」 이 주머니만 세어 늘 「조건이 안 맞아요」 였다. */
  const CARD_TOKENS = '토큰';
  /* 12-19 마법이 걸린 해골: 「필요 붙은 > 0」 = 이 카드 밑(붙은) 카드 수. */
  const CARD_COUNTS = { [CARD_TOKENS]: (card) => card.tokens || 0, 붙은: (card) => (card.attached || []).length };

  function needCount(table, card, word) {
    return CARD_COUNTS[word] ? CARD_COUNTS[word](card) : bagCount(table, word);
  }

  /* 평행 짐 컬버의 복수심에 불타는 암령 — 저편에 영혼이 붙을 때마다 공격(카드 글). */
  const VENGEFUL_SHADE = '90053';

  /* 「필요 가설 있음」 = 이번 라운드 준거를 아무거나 골랐으면. */
  const HYPOTHESIS_ANY = '있음';

  /* 단추가 지금 안 되는 까닭(누른 사람에게 알리는 말 — 12-17 02:34 실험적 가설: 준거를 안 고른 채 반응을 누르면 아무 말 없이 꺼져 보였다). */
  const NEED_WORDS = {
    need: '카드의 토큰(증거 · 탄약 …)이나 주머니의 수가 모자라요',
    needReady: '카드가 소진돼 있어요',
    needHypothesis: '이번 라운드 준거를 먼저 골라야 해요(카드의 「준거 고르기」 단추) — 고른 준거가 다르면 그 반응은 못 써요',
    needResources: '자원이 모자라요',
    needActions: '행동이 모자라요',
    needPlaceTrait: '그 특성의 장소에 있을 때만 써요',
    needTraitEnemy: '그 특성의 적이 판에 있을 때만 써요',
    needTest: '그 능력으로 판정 중일 때만 써요',
    needMyTest: '내가 판정 중일 때만 써요',
    needClues: '단서가 모자라요',
    needHand: '손 카드가 모자라요',
    needPlaceClear: '이 장소에 단서가 남아 있을 때는 못 써요',
    needUpgrade: '시트에서 그 향상을 열어야 써요',
  };

  function unmetWords(table, seat, item, index) {
    const card = item || { code: seat.code };
    const button = MKH.auto.buttons(card.code)[index];
    const unmet = button ? button.effects.filter((effect) => NEEDS[effect.op] && !NEEDS[effect.op](table, card, effect, seat)) : [];
    return Array.from(new Set(unmet.map((effect) => NEED_WORDS[effect.op])));
  }

  const NEEDS = {
    need: (table, card, effect) => {
      const left = needCount(table, card, effect.left);
      const right = needCount(table, card, effect.right);
      return effect.more ? left > right : left >= right;
    },
    needReady: (table, card) => !card.exhausted,
    needHypothesis: (table, card, effect) => (effect.name === HYPOTHESIS_ANY ? Boolean(card.hypothesis) : card.hypothesis === effect.name),
    needUpgrade: (table, card, effect, seat) => Boolean((customOf(seat, card.code).options[effect.index] || {}).open),
    needActions: (table, card, effect, seat) => seat.actions >= effect.count,
    needResources: (table, card, effect, seat) => seat.resources >= effect.count * perInvestigators(table, effect),
    needTraitEnemy: (table, card, effect) => table.enemies.some((enemy) => hasTraitCode(enemy.code, effect.trait)),
    needPlaceTrait: (table, card, effect, seat) => Boolean(placeOf(table, seat.at)) && hasTraitCode(placeOf(table, seat.at).code, effect.trait),
    needMyTest: (table, card, effect, seat) => Boolean(table.test && table.test.seat === seat.id),
    needClues: (table, card, effect, seat) => seat.clues >= effect.count * perInvestigators(table, effect),
    needHand: (table, card, effect, seat) => seat.hand.length >= effect.count,
    needPlaceClear: (table, card, effect, seat) => Boolean(placeOf(table, seat.at)) && !placeOf(table, seat.at).clues,
    needTest: (table, card, effect, seat) =>
      Boolean(
        table.test && table.test.seat === seat.id && table.test.skill === effect.skill && (!effect.kinds || effect.kinds.includes(table.test.kind)),
      ),
  };

  /* 고르기 창(구문 「고르기 창 …」)에 걸린 단추를 누르면 그 물음을 지운다. */
  function answerAsk(seat, card, button) {
    const left = (seat.askButtons || []).filter((ask) => !(ask.uid === card.uid && button.label.startsWith(ask.prefix)));
    if (left.length) {
      seat.askButtons = left;
    } else {
      delete seat.askButtons;
    }
  }

  /* 아직 답하지 않은 고르기 창: [{ seat, item, prefix, round }](카드가 플레이 영역에 남아 있는 것만). */
  function buttonAsks(table) {
    return seatList(table).flatMap((seat) =>
      (seat.askButtons || [])
        .map((ask) => Object.assign({ seat, item: seat.play.find((item) => item.uid === ask.uid) }, ask))
        .filter((ask) => ask.item),
    );
  }

  /* 카드의 단추를 누른다. item 이 없으면 조사자 카드의 단추. 「(라운드 1회)」 단추는 누른 것을 자리에 적어 두고 정비 때 지운다. */
  function pressButton(table, seat, item, index, target = '') {
    const card = item || { code: seat.code };
    const button = MKH.auto.buttons(card.code)[index];
    const key = card.code + ':' + index;
    /* 12-19 「(모두 …)」(Group limit)는 탁자 하나에, 그 밖은 조사자마다 센다. 라운드 1회는 pressed(정비 때 비움) · 게임 1회는 pressedGame. */
    const holder = button.group ? table : seat;
    const list = button.game ? 'pressedGame' : 'pressed';
    holder[list] = holder[list] || [];
    if (button.once && holder[list].includes(key)) {
      log(
        table,
        seat.name +
          ': 「' +
          nameOf(card.code) +
          '」 — ' +
          button.label +
          '은(는) ' +
          (button.game ? '이번 게임에' : '이번 라운드에') +
          ' 이미 썼어요.',
      );
      return;
    }
    const unmet = button.effects.filter((effect) => NEEDS[effect.op] && !NEEDS[effect.op](table, card, effect, seat));
    if (unmet.length) {
      log(
        table,
        seat.name +
          ': 「' +
          nameOf(card.code) +
          '」 — ' +
          button.label +
          '은(는) 지금 쓸 수 없어요 — ' +
          unmetWords(table, seat, item, index).join(' · ') +
          '.',
      );
      return;
    }
    /* 12-22 단추 맨 앞의 「조건 …」: 안 맞으면 쓴 것으로 치지 않고 말한다. */
    const lead = button.effects.findIndex((effect) => effect.op !== 'forcedCond');
    const conds = button.effects.slice(0, lead < 0 ? button.effects.length : lead);
    if (!conds.every((effect) => condMet(table, seat, effect.cond, card))) {
      log(table, seat.name + ': 「' + nameOf(card.code) + '」 — ' + button.label + '은(는) 지금 쓸 수 없어요 — 카드에 적힌 조건이 안 맞아요.');
      return;
    }
    if (button.effects.some((effect) => effect.target) && !target) {
      log(table, seat.name + ': 「' + nameOf(card.code) + '」 — ' + button.label + '은(는) 대상을 골라야 해요.');
      return;
    }
    const parley = button.label.startsWith('교섭');
    const foe = table.enemies.find((enemy) => enemy.uid === card.uid);
    if (parley && (actBanned(table, seat, '교섭') || (foe && foeRule(table, foe, '교섭 안 됨')))) {
      log(table, '알림 — 「' + nameOf(card.code) + '」: 지금은 교섭할 수 없어요(판에 나온 카드의 효과).');
      return;
    }
    if (parley) {
      payExtra(table, seat, '교섭');
    }
    if (button.effects.some((effect) => effect.op === 'actions') && (MKH.data.card(card.code) || {}).type_code === 'location') {
      payExtra(table, seat, '발동');
    }
    holder[list].push(key);
    const testBefore = table.test;
    answerAsk(seat, card, button);
    log(table, seat.name + ': 「' + nameOf(card.code) + '」 — ' + button.label + '.');
    table.target = target;
    runEffects(
      table,
      seat,
      card,
      button.effects.filter((effect) => !NEEDS[effect.op]),
    );
    delete table.target;
    if (table.test !== testBefore && parley) {
      markParley(table);
    }
    return true;
  }

  /* ── 조각 05_actions.js — 폭로 · 행동 능력 · 다시 뽑기 · 달아남 · 무리 · 은폐 ── */
  /* ── 폭로(구문 「폭로: …」): 재앙을 뽑자마자 그 조사자에게 하는 일 ──
     판정을 여는 폭로는 다른 판정이 열려 있으면 미뤄 둔다(신화 단계에 여럿이 뽑을 때) — 앞 판정을 끝내고 공개한 카드의 「폭로 처리」로. */
  function revealShown(table, index) {
    const item = shownList(table)[index];
    const seat = item && table.seats[item.seat];
    const effects = item ? MKH.auto.reveal(item.code) : [];
    if (!seat || !effects.length) {
      return false;
    }
    if (table.test && hasTestEffect(effects)) {
      log(table, '알림 — 「' + nameOf(item.code) + '」의 폭로 판정은 지금 판정을 끝낸 뒤, 공개한 카드를 눌러 「폭로 처리」로 해 주세요.');
      return false;
    }
    item.revealed = true;
    autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」 폭로.');
    runEffects(table, seat, { code: item.code, shown: index }, effects);
    return true;
  }

  /* 12-14 망령 「계속 할거 해」: 고르는 폭로(구문 「폭로 고르기: …」) — 공개한 카드 창에서 누른 선택지를 한다. 탁자가 대신 고르지 않는다.
     단서를 내는 선택지는 가진 단서가 모자라면 못 고른다. 「손으로」 선택지는 기록만 남긴다(카드 글대로 손으로). 했으면 true. */
  function chooseReveal(table, index, optionIndex) {
    const item = shownList(table)[index];
    const seat = item && table.seats[item.seat];
    const option = item ? MKH.auto.revealChoices(item.code)[optionIndex] : null;
    if (!seat || !option || item.revealed) {
      return false;
    }
    const short = cannotPay(seat, option);
    if (short || option.effects.some((effect) => effect.op === 'unknown')) {
      log(
        table,
        seat.name +
          ': 「' +
          nameOf(item.code) +
          '」 — ' +
          (short ? '낼 것이 모자라 그 선택지는 고를 수 없어요.' : '모르는 구문이라 손으로 해 주세요.'),
      );
      return false;
    }
    item.revealed = true;
    log(
      table,
      seat.name +
        ': 「' +
        nameOf(item.code) +
        '」 — ' +
        (option.manual ? '다른 선택지를 골랐어요(카드 글대로 손으로 해 주세요).' : option.text + '.'),
    );
    const takers = option.all ? standingSeats(table) : [seat];
    takers.forEach((taker) => runEffects(table, taker, { code: item.code, shown: index }, option.effects));
    return true;
  }

  /* ── 행동 능력(구문 「행동 <이름>: …」): 비용을 치르고 꾸민 대로 조사 · 전투 · 회피를 연다 ── */
  const SYMBOL_TOKENS = ['skull', 'cultist', 'tablet', 'elder_thing', 'auto_fail'];
  const TAKE_WORDS = { damage: '피해', horror: '공포' };

  /* 그 능력의 대상 후보: 조사는 지금 장소, 전투 · 회피는 교전 중인 적(없으면 같은 장소의 적). */
  function actTargets(table, seat, act) {
    if (act.kind === 'investigate') {
      return seat.at ? [seat.at] : [];
    }
    const engaged = table.enemies.filter((enemy) => enemy.engaged === seat.id);
    const here = engaged.length && !act.reach ? engaged : table.enemies.filter((enemy) => enemy.at && enemy.at === seat.at);
    return enemiesByReach(table, seat, act.reach, here).map((enemy) => enemy.uid);
  }

  function enemiesByReach(table, seat, reach, here) {
    if (!reach) {
      return here;
    }
    const near = neighbors(table, placeOf(table, seat.at)).map((place) => place.uid);
    return (reach === '만' ? [] : here).concat(table.enemies.filter((enemy) => near.includes(enemy.at)));
  }

  function pressAct(table, seat, item, index, targetUid) {
    const act = MKH.auto.acts(item.code)[index];
    const unmet = act.effects.filter((effect) => NEEDS[effect.op] && !NEEDS[effect.op](table, item, effect, seat));
    if (unmet.length) {
      log(table, seat.name + ': 「' + nameOf(item.code) + '」 — ' + act.label + '은(는) 지금 쓸 수 없어요(조건이 안 맞아요).');
      return;
    }
    runEffects(table, seat, item, actSteps(act, false));
    openActTest(table, seat, item.code, act, targetUid, item);
    runEffects(table, seat, item, actSteps(act, true));
  }

  /* 12-22 망령 「1번 2번 해보고」: 판정을 연 뒤에 걸어 두는 일(「성공하면 … · 실패하면 …」)과 그 앞에 하는 일(자원 · 토큰)을 나눈다. */
  const AFTER_TEST_OPENS = ['successDo', 'successDiscard', 'failDo', 'afterDo', 'openDo'];

  function actSteps(act, after) {
    return act.effects.filter((effect) => !NEEDS[effect.op] && AFTER_TEST_OPENS.includes(effect.op) === after);
  }

  /* 행동 능력의 꾸밈대로 판정을 연다(startTest 가 행동 1 을 쓴다). 「능력 더하기 민첩」은 그 능력치만큼 보정에 더한다. */
  function openActTest(table, seat, code, act, targetUid, item = null) {
    const actions = seat.actions;
    startTest(table, seat, act.kind, targetUid);
    if (act.skill && !table.test.skillSet) {
      table.test.skill = act.skill;
    }
    ruleSkill(table);
    /* 12-16 23:51: [fast] 판정 능력(교살용 와이어 · 루거)은 행동을 쓰지 않는다. */
    if (act.fast) {
      seat.actions = actions;
    }
    const test = table.test;
    Object.assign(test, {
      mod: test.mod + act.mod + (act.addSkill ? seatStat(seat, act.addSkill) : 0) + (act.perToken && item ? item.tokens || 0 : 0),
      tokenExtra: act.tokenExtra && item ? { uid: item.uid, max: act.tokenExtra } : null,
      amount: 1 + act.extra,
      onSymbol: act.onSymbol,
      source: code,
      autoSuccess: act.autoSuccess,
      noOutcome: act.noOutcome,
      outcomeDone: act.noOutcome,
    });
    setActDifficulty(table, act.difficulty);
    log(table, seat.name + ': 「' + nameOf(code) + '」 — ' + act.label + (act.autoSuccess ? ' — 자동 성공(토큰을 뽑지 않아요).' : '.'));
  }

  /* 카드대로 정하는 난이도: 「가장 높은 장막」 = 공개한 장소 가운데 가장 높은 장막값(해석된 현실), 「손으로」 = 판정 띠에서 고치라고 알림(유물 발굴). */
  function setActDifficulty(table, how) {
    if (how === '가장 높은 장막') {
      const shrouds = table.places.filter((place) => place.revealed).map((place) => Number((MKH.data.card(place.code) || {}).shroud) || 0);
      table.test.difficulty = Math.max(0, ...shrouds);
      log(table, '난이도 = 공개한 장소 가운데 가장 높은 장막값 ' + table.test.difficulty + '.');
    } else if (how === '손으로') {
      log(table, '알림 — 이 판정의 난이도는 카드 글대로 정해요. 판정 띠의 난이도를 고쳐 주세요.');
    }
  }

  /* 12-10 00:35 망령 「응 계속 해」: 전투 · 회피 · 조사를 하는 사건(뒤통수치기 · 눈부신 빛)을 손에서 내며 그 판정을 연다.
     카드를 내는 것이 곧 그 행동이라 판정은 행동을 더 쓰지 않는다(「신속」 사건이면 행동이 들지 않는다 — playCard 가 정한 대로). */
  function playAct(table, seat, handIndex, pay, targetUid, actIndex = 0) {
    const code = seat.hand[handIndex];
    if (playBarred(table, seat, code)) {
      return;
    }
    const act = MKH.auto.acts(code)[actIndex];
    playCard(table, seat, handIndex, pay);
    /* 12-16 23:34 「야근」: 판정을 열 때 하는 일(「자원 +2」)은 판정 앞에. */
    runEffects(table, seat, { code }, actSteps(act, false));
    const actions = seat.actions;
    openActTest(table, seat, code, act, targetUid);
    seat.actions = actions;
    runEffects(table, seat, { code }, actSteps(act, true));
  }

  /* 판정 중에 기호 토큰이 나오면 받는 것(구문 「기호면 공포 +1」 — 쭈그러뜨리기). */
  function symbolHit(table, token) {
    const test = table.test;
    if (!autoOn(table) || !test || !test.onSymbol || !SYMBOL_TOKENS.includes(token) || tokenMuted(table, token)) {
      return;
    }
    const seat = table.seats[test.seat];
    seat[test.onSymbol.take] += test.onSymbol.count;
    autoLog(
      table,
      seat.name + ': 기호 토큰이 나와 「' + nameOf(test.source) + '」의 ' + TAKE_WORDS[test.onSymbol.take] + ' ' + test.onSymbol.count + '.',
    );
  }

  /* 판정에 실패했을 때 카드가 주는 것(구문 「실패하면 …」)을 받는다 — 한 번만. */
  function takeFailEffects(table) {
    const test = table.test;
    if (commitRulesNow(table).some((rule) => rule.noFail)) {
      log(table, '올린 카드가 실패 효과를 모두 취소해요.');
      test.failTaken = true;
      return;
    }
    const seat = table.seats[test.seat];
    const short = shortfall(table);
    (test.onFail || []).forEach((rule) => {
      const count = failRuleCount(rule, short);
      seat[rule.take] += count;
      log(table, seat.name + ': 「' + nameOf(test.source) + '」 — 판정에 실패해 ' + TAKE_WORDS[rule.take] + ' ' + count + '.');
    });
    tokenFailRules(table).forEach((rule) => takeTokenFail(table, seat, rule));
    runTokenDos(table, '실패', table.drawn || []);
    failToThreat(table);
    test.failTaken = true;
  }

  /* 12-14 망령 「계속 할거 해」: 뽑은 기호 토큰에 붙은 실패 효과(구문 「토큰 실패 …」 — 참조 카드의 지금 난이도 면). */
  function tokenFailRules(table) {
    const side = ['hard', 'expert'].includes(table.difficulty) ? 'back' : 'front';
    const seat = table.test ? table.seats[table.test.seat] : null;
    return (table.drawn || [])
      .filter((token) => !tokenMuted(table, token))
      .flatMap((token) => MKH.auto.tokenFails(table.ref, side, token))
      .filter((rule) => !rule.dropClues || (seat && seat.clues > 0));
  }

  /* 찾아 뽑기(rule.find)는 고르는 일이라 여기서 하지 않는다 — 판정 띠의 찾기 단추(table.js openEncounterSearch). */
  function takeTokenFail(table, seat, rule) {
    const place = placeOf(table, seat.at);
    if (rule.find) {
      return;
    }
    if (rule.take) {
      seat[rule.take] += rule.count;
      log(table, seat.name + ': 기호 토큰 — 판정에 실패해 ' + TAKE_WORDS[rule.take] + ' ' + rule.count + '.');
    } else if (place) {
      const dropped = Math.min(rule.dropClues, seat.clues);
      seat.clues -= dropped;
      place.clues += dropped;
      log(table, seat.name + ': 기호 토큰 — 판정에 실패해 단서 ' + dropped + '개를 「' + nameOf(place.code) + '」에 놓았어요.');
    }
  }

  /* 「실패하면 위협 영역에」: 공개한 줄에 그 카드가 아직 있으면 판정한 조사자의 위협 영역으로(손으로 옮겼으면 그대로). */
  function failToThreat(table) {
    const rule = table.test.onFailThreat;
    const index = rule ? shownList(table).findIndex((item) => item.code === rule.code && item.seat === rule.seat) : -1;
    if (index >= 0) {
      shownTo(table, index, 'threat', rule.seat);
    }
  }

  /* 12-10 00:58 망령 「자산이 대신 받는 피해 나누기」: 체력 · 정신력이 있는 자산(조력자 · 방호구)이 조사자의 피해 · 공포를 대신 받는다.
     누가 얼마나 받을지는 고르는 일이라 저절로 하지 않고, 「피해 나누기」 창에서 1씩 옮긴다(되돌리기도 1씩). 자산에 쌓인 것은 item.damage · item.horror.
     받을 수 있는 한도는 그 카드의 체력 · 정신력 — 다 차면 쓰러진 것이니 버리라고 알린다(버리기는 창의 단추로). */
  const SOAK_LIMITS = { damage: 'health', horror: 'sanity' };

  function soakLimit(item, kind) {
    return ((MKH.data.card(item.code) || {})[SOAK_LIMITS[kind]] || 0) + ((item.bonus || {})[SOAK_LIMITS[kind]] || 0);
  }

  /* 맞춤형 카드의 연 향상: { cost, health, sanity, options }(시트에서 받은 seat.custom). */
  function customOf(seat, code) {
    return MKH.data.customState(code, ((seat && seat.custom) || {})[code]);
  }

  /* 플레이 영역에 들어올 때 연 향상의 체력 · 정신력(사냥꾼의 갑옷 「견고화」)을 그 카드에 적어 둔다. */
  function withCustomBonus(seat, item) {
    const state = customOf(seat, item.code);
    if (state.health || state.sanity) {
      item.bonus = { health: state.health, sanity: state.sanity };
    }
    return item;
  }

  /* table 을 주면 같은 장소(「이어진 장소」면 이웃도) 다른 조사자의 「대신 받기」 자산도 — 그 자산은 item.guardKinds 의 것만 받는다(12-17 08:47). */
  function soakItems(seat, table) {
    const own = seat.play.filter((item) => soakLimit(item, 'damage') > 0 || soakLimit(item, 'horror') > 0);
    return table ? own.concat(guardItems(table, seat).map((entry) => entry.item)) : own;
  }

  function guardReach(table, seat, other, rule) {
    if (!seat.at || !other.at) {
      return false;
    }
    if (seat.at === other.at) {
      return true;
    }
    const here = placeOf(table, seat.at);
    return rule.linked && Boolean(here) && neighbors(table, here).some((place) => place.uid === other.at);
  }

  function guardItems(table, seat) {
    return seatList(table)
      .filter((other) => other.id !== seat.id && !other.defeated)
      .flatMap((other) =>
        other.play
          .filter((item) => MKH.auto.guard(item.code) && guardReach(table, seat, other, MKH.auto.guard(item.code)))
          .map((item) => ({ owner: other, item })),
      );
  }

  /* 그 자산이 이 피해(kind)를 받을 수 있나 — 내 자산은 늘, 남의 자산은 「대신 받기」에 적힌 것만. */
  function soakAllows(table, seat, item, kind) {
    if (seat.play.includes(item)) {
      return true;
    }
    const rule = MKH.auto.guard(item.code);
    return Boolean(rule && rule.kinds.includes(kind));
  }

  function soakItemOf(table, seat, uid) {
    return zoneItem(seat, 'play', uid) || (guardItems(table, seat).find((entry) => entry.item.uid === uid) || {}).item;
  }

  /* 그 자산이 쓰러졌나(체력이나 정신력이 다 찼다). */
  function soakFull(item) {
    return Object.keys(SOAK_LIMITS).some((kind) => soakLimit(item, kind) > 0 && (item[kind] || 0) >= soakLimit(item, kind));
  }

  /* 조사자의 피해 · 공포 1 을 자산으로(by 1), 또는 자산의 것을 조사자에게 되돌린다(by -1). 옮길 것이 없거나 한도를 넘으면 그대로 둔다. */
  function moveSoak(table, seat, uid, kind, by) {
    const item = soakItemOf(table, seat, uid);
    if (!item) {
      return;
    }
    const held = item[kind] || 0;
    const fits = by > 0 ? seat[kind] > 0 && held < soakLimit(item, kind) && soakAllows(table, seat, item, kind) : held > 0;
    if (!fits) {
      return;
    }
    seat[kind] -= by;
    item[kind] = held + by;
    const word = TAKE_WORDS[kind];
    log(
      table,
      seat.name +
        ': ' +
        word +
        ' 1을(를) ' +
        (by > 0 ? '「' + nameOf(item.code) + '」이(가) 대신 받았어요.' : '「' + nameOf(item.code) + '」에서 되돌렸어요.'),
    );
    if (by > 0 && soakFull(item)) {
      log(table, '알림 — 「' + nameOf(item.code) + '」의 ' + word + '이(가) 한도에 닿았어요. 쓰러졌으니 버려 주세요.');
    }
  }

  /* 12-10 00:22 망령 「플레이어 카드 중에선 자동화 할 거 있는지 봐봐」: 지금 판정에 쓸 수 있는 카드 단추들(조건에 「필요 판정 …」이 있는 단추 — 재능 카드).
     판정하는 조사자의 플레이 영역에서 찾아 [{ id('play:uid'), index, name, label, ready(지금 누를 수 있나) }]. 판정 띠가 바로 누르게 보여 준다. */
  /* 판정 띠에 띄울 단추인가: 그 능력으로 판정 중일 때 쓰는 단추(재능), 또는 「때 …」가 지금 판정과 맞는 반응 단추.
     12-10 01:20 망령 「계속 해」로 뽑은 뒤 반응 단추를 모두 띄웠다가, 01:40 「692 노트 읽고 계속」으로 맞는 자리에만 —
     언제 터지는지 못 읽은 반응(「때」 없음)은 판정 띠에 띄우지 않고 카드 위 단추로만 둔다. */
  const TEST_NEEDS = ['needTest', 'needMyTest', 'needDrawn', 'needUndrawn', 'needTestKind'];

  function forThisTest(table, item, button, seat) {
    const talent = button.effects.some((effect) => TEST_NEEDS.includes(effect.op) && NEEDS[effect.op](table, item, effect, seat));
    const whens = button.effects.filter((effect) => effect.op === 'when');
    return (talent || (whens.length > 0 && whens.every((effect) => whenNow(table, effect)))) && fitsChoice(table, item, button, seat);
  }

  /* 12-17 02:38 망령 「반응은 내가 준거를 골랐든 안 골랐든 무조건 띄우고 고른 가설에 해당되는 반응만 눌러도 작동」: 고른 것 · 연 향상에 달린 단추는
     그것이 맞을 때만 띄운다(자원 · 소진처럼 잠깐 모자란 것은 흐리게 띄우고 까닭을 적는다). */
  const CHOICE_NEEDS = ['needHypothesis', 'needUpgrade'];

  function fitsChoice(table, item, button, seat) {
    return button.effects.every((effect) => !CHOICE_NEEDS.includes(effect.op) || NEEDS[effect.op](table, item, effect, seat));
  }

  /* 카드 창에 띄울 단추: 열지 않은 향상의 단추는 뺀다. [{ button, index }] */
  function cardButtonsFor(seat, item) {
    const card = item || { code: seat.code };
    return MKH.auto
      .buttons(card.code)
      .map((button, index) => ({ button, index }))
      .filter(({ button }) => button.effects.every((effect) => effect.op !== 'needUpgrade' || NEEDS.needUpgrade(null, card, effect, seat)));
  }

  /* 「때 토큰 cultist|tablet」 = 지금 판정에서 그 토큰 가운데 하나가 나왔을 때(은코시 마바티). */
  const WHEN_TOKEN = '토큰 ';

  /* 「때 …」 → [토큰을 뽑아야 아는가, 지금 판정이 그런가(table, 결과)]. 성공 · 실패는 뽑은 뒤에만 안다. */
  const WHEN_TESTS = {
    '조사 성공': [true, (table, result) => table.test.kind === 'investigate' && result.success],
    '회피 성공': [true, (table, result) => table.test.kind === 'evade' && result.success],
    '판정 성공': [true, (table, result) => result.success],
    '판정 실패': [true, (table, result) => !result.success],
    '적 쓰러뜨림': [true, (table) => table.test.kind === 'fight' && Boolean(table.test.defeated)],
    '카드 1장 올림': [false, (table) => table.test.committed.length === 1],
  };

  function whenNow(table, effect) {
    if (effect.when.startsWith(WHEN_TOKEN)) {
      const tokens = effect.when.slice(WHEN_TOKEN.length).split('|');
      return table.drawn.some((token) => tokens.includes(token));
    }
    const [afterDraw, check] = WHEN_TESTS[effect.when];
    const result = testResult(table);
    if (afterDraw && !result.drawn) {
      return false;
    }
    return check(table, result) && marginFits(table, result, effect.margin);
  }

  /* 「차이 …」: 성공한 만큼(합 − 난이도)이 그 조건에 맞나. 조건이 없으면 늘 맞다. */
  function marginFits(table, result, margin) {
    if (!margin) {
      return true;
    }
    /* 「판정 실패 차이 2+」는 모자란 만큼(자동 실패는 합 0)으로 본다(12-17 실험적 가설). */
    const failed = !result.success;
    const by = failed ? table.test.difficulty - (result.fail ? 0 : result.total) : passedBy(table, result);
    return margin.min !== undefined ? by >= margin.min : margin.exact.includes(by);
  }

  /* 판정하는 조사자와 같은 장소에 선 다른 조사자들(구문 「같은 장소 누구나」 단추의 주인 후보). */
  function neighborsHere(table, seat) {
    return seat.at ? standingSeats(table).filter((other) => other.id !== seat.id && other.at === seat.at) : [];
  }

  /* 12-22 망령 「남긴것 자동화 해」: 올린 기술 카드의 능력(분석 · 철완 「토큰이 나온 뒤 … 다시 뽑기」)도 판정 띠에 — 카드마다 한 줄, id 'commit:번호'. */
  function committedSources(table) {
    const seen = new Set();
    return committedCards(table)
      .filter(([owner, code]) => owner && !seen.has(code) && seen.add(code))
      .concat((table.test.hung || []).filter((one) => one.left > 0).map((one) => [table.seats[table.test.seat], one.code]))
      .map(([owner, code]) => ({ code, id: 'commit:' + code, owner }));
  }

  /* 12-22 10:50 망령 「차례대로 전부」: 지금 주요사건 · 주요목적의 「이 판정 난이도 -2 · 이 공격 피해 +1」도 판정 띠에 — id 'thread:덱'. */
  function threadSources(table, seat) {
    return ['agenda', 'agenda2', 'agenda3', 'act']
      .filter((deckName) => table[deckName] && !table[deckName].done && table[deckName].codes[table[deckName].at])
      .map((deckName) => ({ code: table[deckName].codes[table[deckName].at], id: 'thread:' + deckName, uid: 'thread:' + deckName, owner: seat }));
  }

  function testButtons(table) {
    const seat = table.test && table.seats[table.test.seat];
    if (!seat) {
      return [];
    }
    /* 12-16 23:42 조사자 능력(로랜드 「적을 쓰러뜨린 뒤: 단서 1」 · 조 다이아몬드)도 — 조사자 카드는 id 'seat'(table.js itemOfSeat). */
    const sources = [{ code: seat.code, id: 'seat', owner: seat }]
      .concat(seat.play.map((item) => Object.assign({}, item, { id: 'play:' + item.uid, owner: seat })))
      .concat(
        neighborsHere(table, seat).flatMap((other) =>
          other.play.map((item) => Object.assign({}, item, { id: 'play:' + item.uid, owner: other, here: true })),
        ),
      )
      .concat(committedSources(table))
      .concat(threadSources(table, seat))
      .concat(Array.from(new Set(pileButtons(seat).map((one) => one.code))).map((code) => ({ code, id: 'pile:' + code, owner: seat })));
    return sources.flatMap((item) =>
      MKH.auto
        .buttons(item.code)
        .map((button, index) => ({ button, index }))
        .filter(
          ({ button }) => (!item.here || button.effects.some((effect) => effect.op === 'anyHere')) && forThisTest(table, item, button, item.owner),
        )
        .map(({ button, index }) => ({
          id: item.id,
          seat: item.owner.id,
          index,
          name: nameOf(item.code) + (item.here ? ' (' + item.owner.name + ')' : ''),
          label: button.label,
          ready: button.effects.every((effect) => !NEEDS[effect.op] || NEEDS[effect.op](table, item, effect, item.owner)),
          why: unmetWords(table, item.owner, item.id === 'seat' ? null : item, index).join(' · '),
        })),
    );
  }

  /* ── 다시 뽑기(구문 「다시 뽑기: …」): 판정에서 뽑은 토큰을 무르고 새로 뽑는다 ── */
  function redrawable(rule, token) {
    return rule.tokens ? rule.tokens.includes(token) : !rule.except.includes(token);
  }

  /* 판정하는 조사자가 지금 쓸 수 있는 다시 뽑기 카드들(조사자 카드 + 플레이 영역): 뽑은 토큰 중 무를 수 있는 것이 있는 카드의 번호. */
  function redrawSources(table) {
    const seat = table.test && table.seats[table.test.seat];
    const codes = seat ? [seat.code].concat(seat.play.map((item) => item.code)) : [];
    return Array.from(new Set(codes)).filter((code) => {
      const rule = MKH.auto.redraw(code);
      return rule && table.drawn.some((token) => redrawable(rule, token));
    });
  }

  function redrawToken(table, code) {
    const rule = MKH.auto.redraw(code);
    const index = table.drawn.findLastIndex((token) => redrawable(rule, token));
    const token = takeDrawn(table, index, false);
    log(table, '「' + nameOf(code) + '」: 토큰 ' + (MKH.text.ICONS[token] || token) + '을(를) 무르고 다시 뽑아요.');
    drawToken(table);
  }

  /* 덱 · 버린 더미에서 한 장을 손으로(찾기 효과용). */
  function takeFromPile(table, seat, pile, index) {
    const [code] = seat[pile].splice(index, 1);
    seat.hand.push(code);
    moveLog(table, seat.name + ': ' + (pile === 'deck' ? '덱' : '버린 더미') + '에서 「' + nameOf(code) + '」을(를) 손으로 가져왔어요.', code, {
      seat,
    });
  }

  /* 12-09 09:29 망령 「패 / 버린 더미에서 덱으로 드래그 … 덱 가장 아래로도 있긴 해야 돼」: 손 · 버린 더미의 카드 한 장을 덱 맨 위(bottom 이면 맨 아래)에 놓는다. */
  function toDeck(table, seat, pile, index, bottom) {
    const [code] = seat[pile].splice(index, 1);
    seat.deck[bottom ? 'push' : 'unshift'](code);
    moveLog(
      table,
      seat.name +
        ': ' +
        (pile === 'hand' ? '손' : '버린 더미') +
        '의 「' +
        nameOf(code) +
        '」을(를) 덱 맨 ' +
        (bottom ? '아래' : '위') +
        '에 놓았어요.',
      code,
      { seat },
    );
  }

  /* 12-15 15:58 망령 「버린 카드 더미 전체를 한 번에 덱에 넣고 섞기 있어야 할 듯」: withDiscard 면 버린 더미를 모두 덱에 넣고 섞는다. */
  function shuffleDeck(table, seat, withDiscard = false) {
    const moved = withDiscard ? seat.discard.splice(0) : [];
    seat.deck.push(...moved);
    shuffle(seat.deck);
    log(table, seat.name + ': ' + (withDiscard ? '버린 더미 ' + moved.length + '장을 덱에 넣고 ' : '') + '덱을 섞었어요.');
  }

  /* 12-19 20:15 망령 「덱에서 카드를 X장 버리는 기능 · 덱탑 드래그해서 묘지로」: 덱 맨 위 count 장을 버린 더미로(덱 메뉴 「맨 위 n장 버리기」 · 덱을 버린 더미에 끌어 놓기 = 1장).
     덱이 모자라면 있는 만큼. 버린 카드 이름을 기록에. */
  function discardDeckTop(table, seat, count) {
    const moved = seat.deck.splice(0, Math.max(0, count));
    seat.discard.push(...moved);
    if (moved.length) {
      moveLog(table, seat.name + ': 덱 맨 위 ' + moved.length + '장을 버렸어요 — ' + moved.map((code) => nameOf(code)).join(', ') + '.');
    }
    return moved.length;
  }

  /* 12-15 망령 「멀리건 기회도 안 주고」: 자리에 앉으면 첫 손을 한 번 바꿀 수 있다(seat.mulligan — 손 줄의 「멀리건」 단추).
     고른 카드(indexes — 손에서의 자리)를 옆에 두고 그만큼 새로 뽑은 뒤(약점은 첫 손처럼 건너뛴다) 옆에 둔 카드를 덱에 섞는다. 안 고르면 그대로 시작.
     단계가 넘어가면 기회는 사라진다(nextPhase). */
  function mulligan(table, seat, indexes) {
    const picked = Array.from(new Set(indexes))
      .filter((index) => index >= 0 && index < seat.hand.length)
      .sort((left, right) => right - left);
    const aside = picked.map((index) => seat.hand.splice(index, 1)[0]);
    seat.hand.push(...openingHand(seat.deck, aside.length));
    if (aside.length) {
      seat.deck.push(...aside);
      shuffle(seat.deck);
    }
    delete seat.mulligan;
    gameBeginsHand(table, seat);
    log(table, seat.name + (aside.length ? ': 멀리건 — 첫 손 ' + aside.length + '장을 바꿨어요.' : ': 첫 손 그대로 시작해요.'));
    return aside.length;
  }

  /* 정비 단계: 행동 채우기 → 소진한 카드 준비 → 카드 1장 · 자원 1개. */
  function upkeep(table) {
    standingSeats(table).forEach((seat) => {
      seat.actions = Math.max(0, turnActions(seat) + ruleSum(table, seat, '행동') - (seat.actionDebt || 0));
      delete seat.actionDebt;
      seat.once = false;
      seat.done = false;
      /* 12-22 보아뱀 「다음 정비에 소진된 카드가 준비되지 않는다」. */
      seat.play.forEach((item) => (item.exhausted = Boolean(seat.stayDown && item.exhausted)));
      delete seat.stayDown;
      seat.pressed = [];
      upkeepCards(table, seat);
      seat.resources += seat.noUpkeepResource || ruleBarred(table, seat, '정비 자원', '정비 단계의 자원을 얻지 못해요') ? 0 : upkeepResources(seat);
    });
    readyEnemies(table);
    table.pressed = [];
    table.active = (standingSeats(table)[0] || { id: table.order[0] || '' }).id;
    readyAttached(table);
    log(table, '정비: 모두 준비하고 카드 1장 · 자원 1개를 얻었어요.');
    seatList(table)
      .filter((seat) => seat.hand.length > handLimit(seat, table))
      .forEach((seat) => log(table, seat.name + ': 손이 ' + seat.hand.length + '장이에요. ' + handLimit(seat, table) + '장까지 버려 주세요.'));
  }

  /* 손 크기 한도: 기본 8 + 플레이 · 위협 영역 카드의 구문 「손 크기: +2」(12-14 전체 검토 — 구문은 있는데 세지 않아 한도가 늘 8 이었다). */
  function handLimit(seat, table = null) {
    const byUnder = MKH.auto.handByUnder(seat.code);
    const base = byUnder ? Math.min(byUnder, underOf(seat).length) : HAND_LIMIT;
    return (
      [{ code: seat.code }].concat(seat.play, seat.threat).reduce((sum, item) => sum + MKH.auto.handSize(item.code), base) +
      heldSum(seat, (rule) => rule.hand, 'hand') +
      (table ? ruleSum(table, seat, '손 크기') : 0)
    );
  }

  /* 다음 단계로. 정비에서 넘어가면 라운드가 오르고, 신화 단계에 들어서면 파멸 1 을 놓는다. */
  const INVESTIGATION_PHASE = 1;
  const ENEMY_PHASE = 2;

  function nextPhase(table) {
    clearPhaseBoosts(table);
    seatList(table).forEach((seat) => {
      if (seat.mulligan) {
        gameBeginsHand(table, seat);
      }
      delete seat.mulligan;
    });
    const skipped = Boolean(table.phaseSkipped);
    if (table.phase === 0 && !skipped) {
      mythosEndForced(table);
    }
    if (table.phase === INVESTIGATION_PHASE && !skipped) {
      seatPhaseForced(table, '조사 끝');
      boardForced(table, '조사 끝', { seats: false });
      threadForced(table, '조사 끝');
    }
    if (table.phase === ENEMY_PHASE && !skipped) {
      boardForced(table, '적 끝');
      threadForced(table, '적 끝');
      mineCartsMove(table);
    }
    if (table.phase === 3) {
      if (!skipped) {
        upkeep(table);
        returnLoans(table);
      }
      roundEndForced(table);
      clearTimedEffects(table, '라운드');
      table.round += 1;
    }
    table.phase = (table.phase + 1) % PHASES.length;
    clearShown(table);
    if (table.phase === 0) {
      roundStartForced(table);
      mythosDoom(table);
    } else {
      log(table, PHASES[table.phase] + ' 단계가 됐어요.');
    }
    if (table.phase === INVESTIGATION_PHASE) {
      blackMarketReturn(table);
      beneathTurnover(table);
      seatPhaseForced(table, '조사 시작');
      turnBegins(table, table.seats[table.active]);
    }
    if (table.phase === ENEMY_PHASE) {
      boardForced(table, '적 시작');
      threadForced(table, '적 시작');
    }
  }

  /* 조사 단계가 시작 · 끝날 때 조사자 카드 · 플레이 영역 카드의 「강제 조사 시작|조사 끝: …」(조 다이아몬드 직감 덱 — 12-17 03:31). */
  function seatPhaseForced(table, when) {
    if (!autoOn(table)) {
      return;
    }
    seatList(table).forEach((seat) => [{ code: seat.code }].concat(seat.play.slice()).forEach((item) => runForced(table, seat, item, when)));
  }

  /* 지금까지 번 승점: 승점 더미의 카드 + 공개했고 단서가 남지 않은 장소의 승점. 「시나리오 끝내기」가 경험치의 처음 값으로 쓴다. */
  function victoryPoints(table) {
    const cleared = table.places.filter((place) => place.revealed && !place.clues).map((place) => place.code);
    return table.victory.concat(cleared).reduce((sum, code) => sum + ((MKH.data.card(code) || {}).victory || 0), 0);
  }

  /* 12-19: 세력 주요사건 덱이 여럿이면(table.tracks) 그 덱의 파멸만 센다(판의 다른 카드 파멸은 어느 덱에도 세지 않는다 — 075_factions). */
  function totalDoom(table, deckName = 'agenda') {
    if (table.tracks) {
      return table[deckName] ? table[deckName].doom : 0;
    }
    const onBoard = table.places.concat(table.enemies).reduce((sum, item) => sum + (item.doom || 0), 0);
    return table.agenda.doom + onBoard + zoneDoom(table);
  }

  /* 12-20 15:56 망령 「수동 조작이 불가한 것들」: 조사자 영역(플레이 · 위협)의 카드 위 파멸 — 비전 입문자 · 흉측한 융합체가 무기에 놓는 파멸 …
     규칙대로 판의 파멸에 넣어 세고, 파멸이 차서 주요사건이 넘어갈 때 같이 치운다. 파멸이 쓰임새인 카드(usesLabel 「파멸」)의 토큰은 그 카드의 몫이라 세지 않는다(세력 덱 playerDoom). */
  function zoneItems(table) {
    return seatList(table).flatMap((seat) => seat.play.concat(seat.threat));
  }

  function zoneDoom(table) {
    return zoneItems(table).reduce((sum, item) => sum + (item.doom || 0), 0);
  }

  /* 12-19: 카드에 인쇄되지 않은 한도(구문 「파멸 한도: n」 — 외부 신들의 전쟁 「그룹마다 6」)가 먼저. */
  function doomLimit(table, code, deckName = 'agenda') {
    const shown = code || (table[deckName] ? table[deckName].codes[table[deckName].at] : '');
    const fixed = MKH.auto.doomFixed(shown);
    const base = fixed || (MKH.data.card(shown) || {}).doom || 0;
    /* 12-20 손으로 건 한도 보정(주요사건 창 — 「이 주요사건의 파멸 한도 +1」 같은 효과). 지금 장에만, 넘기면 지운다. */
    const deck = table[deckName];
    const by = deck && deck.codes && shown === deck.codes[deck.at] ? deck.limitBy || 0 : 0;
    return base > 0 ? Math.max(1, base + MKH.auto.perInvestigator(shown, 'doomPer', Math.max(1, table.order.length)) + by) : 0;
  }

  /* 파멸이 주요사건의 한도에 닿았나(한도가 적히지 않은 주요사건은 아니다). */
  function doomFull(table, deckName = 'agenda') {
    const limit = doomLimit(table, '', deckName);
    return limit > 0 && totalDoom(table, deckName) >= limit;
  }

  /* 12-09 「회합」 2인 시험: 신화 단계에 파멸이 한도(3)에 닿았는데 아무 말이 없어 그대로 조우 카드를 뽑을 뻔했다 —
     규칙대로 조우 카드보다 먼저 주요사건을 넘기라고 알린다(뒷면 처리는 카드마다 달라 손으로 · 탁자의 주요사건 칸도 빛난다). */
  /* 12-16 23:40 망령 「주요 사건에 파멸 한계값까지 차면 아예 자동으로 뒷면으로 진행되게 하죠」: 자동 처리가 켜져 있으면 한도에 닿는 순간 주요사건을 넘긴다 —
     규칙대로 판의 파멸(주요사건 · 장소 · 적)을 모두 치우고, 넘기면 구문 · 뒷면 고르기는 손으로 넘길 때와 같이(advance). 마지막 장은 넘길 곳이 없으니 알림만.
     자동 처리 기록에 남아 「되돌리기」로 무를 수 있다. 자동 처리를 끄면 전처럼 알림만. */
  /* 12-19 19:26 망령 「파멸 한계값을 실시간 체크해서 … 추종자로 파멸 한계값 넘어가도 걍 주요사건 진행시켜요 — 진행시킬 수 있다 효과가 아닌데도」:
     규칙대로 한도는 신화 단계의 파멸 확인(mythosDoom — check)과 「이 효과로 주요사건이 진행될 수 있습니다」 효과(구문 `파멸 +n 넘길 수 있음`)에서만 본다.
     그 밖(적이 들어오며 얹은 파멸 · 손으로 올린 파멸 · 강제)은 한도에 닿아도 넘기지 않고 한 번만 알린다(같은 파멸 수로는 다시 알리지 않음 — deck.doomTold).
     세력 주요사건 덱(외부 신들의 전쟁 — table.tracks)은 전처럼 닿는 순간 넘긴다. */
  function tellDoomFull(table, deckName = 'agenda', check = false) {
    const agenda = table[deckName];
    const lastTrack = trackOf(table, deckName) && agenda.at === agenda.codes.length - 1;
    const full = doomFull(table, deckName);
    if (!full) {
      delete agenda.doomTold;
      return;
    }
    if (check && autoOn(table) && insteadOfAdvance(table, deckName)) {
      return;
    }
    if ((check || table.tracks) && autoOn(table) && (agenda.at < agenda.codes.length - 1 || lastTrack)) {
      const code = agenda.codes[agenda.at];
      const cleared = totalDoom(table, deckName);
      const board = !table.tracks;
      if (board) {
        table.places.concat(table.enemies, zoneItems(table)).forEach((item) => (item.doom = 0));
      }
      advance(table, deckName);
      autoLog(
        table,
        '파멸이 「' +
          nameOf(code) +
          '」의 한도(' +
          doomLimit(table, code, deckName) +
          ')에 닿아 주요사건을 넘겼어요(' +
          (board ? '판의 파멸 ' + cleared + ' 치움' : '넘친 파멸은 다음 장으로') +
          '). 뒷면 글을 처리해 주세요.',
      );
      return;
    }
    const total = totalDoom(table, deckName);
    if (agenda.doomTold === total) {
      return;
    }
    agenda.doomTold = total;
    log(
      table,
      '알림 — 판의 파멸(' +
        total +
        ')이 주요사건 「' +
        nameOf(agenda.codes[agenda.at]) +
        '」의 한도(' +
        doomLimit(table, '', deckName) +
        ')에 닿았어요. ' +
        (check
          ? '조우 카드를 뽑기 전에 주요사건을 넘기고 뒷면을 처리해 주세요.'
          : '주요사건은 다음 신화 단계의 파멸 확인 때 넘어가요(카드가 「진행될 수 있다」고 하면 주요사건 창의 「다음 장으로」).'),
    );
  }

  /* 조우 카드 한 장. 적이면 뽑은 조사자와 교전한 채 그 장소에 놓고, 장소는 따로 둔 카드로. 그 밖은 공개한 줄에 「놓인 채로」(held) 남는다 —
     12-09 14:27 망령 「치우기 하기전엔 버린 더미로 가면 안되지」: 버린 더미로는 치우기 · 버린 더미에 끌어 놓기 · 다음 공개(줄이 바뀔 때)에서 간다. */
  /* 12-14 망령 「테스트 플레이 진행하면서 이상한 점 없는지」: 폭로로 곧장 위협 영역에 간 재앙은 공개한 줄에서 빠져 채팅에 「조우」 줄이 안 남았다 —
     뽑은 카드들([{ code, seat }] — 급증으로 더 뽑은 것까지)을 돌려주어 채팅은 그것으로 적는다. */
  function drawEncounter(table, seat, keepShown) {
    if (!table.enc.deck.length) {
      table.enc.deck = shuffle(table.enc.discard.splice(0));
      autoLog(table, '조우 덱이 비어 조우 버린 더미를 섞어 새 조우 덱으로 했어요.');
      happen('조우 덱 바닥', { seat: seat ? seat.id : table.order[0], place: seat ? seat.at : '' });
    }
    const code = table.enc.deck.shift();
    if (!code) {
      return [];
    }
    const card = MKH.data.card(code) || { name: code };
    if (!keepShown) {
      clearShown(table);
    }
    /* 12-17 01:22: 「비밀리에 손에 넣는다」 적(니알라토텝 5장)은 출현하지 않고 숨김 재앙처럼 폭로로 손에. */
    const secret = card.type_code === 'enemy' && MKH.auto.reveal(code).some((effect) => effect.op === 'toHand') && autoOn(table);
    const held = secret || (card.type_code !== 'enemy' && card.type_code !== 'location');
    table.enc.shown = shownList(table).concat({ code, seat: seat ? seat.id : '', held });
    const foe = card.type_code === 'enemy' && !secret ? drawnEnemy(table, code, seat, true) : null;
    if (foe && !foe.gone) {
      table.enemies.push(foe);
    } else if (card.type_code === 'location' && autoOn(table) && MKH.auto.enterBoard(code) && seat && placeOf(table, seat.at)) {
      const [cell] = cellsNear(table, placeOf(table, seat.at));
      if (cell) {
        table.places.push(newPlace(table, code, cell[0], cell[1]));
        /* 12-19 예시샷에서 찾음: 위 · 왼쪽 빈 칸(음수 칸)에 놓이면 판 밖으로 잘렸다 — 판을 붙인다. */
        settleBoard(table);
        autoLog(table, '「' + card.name + '」 — 뽑은 조사자의 장소 옆 빈 칸에 놓았어요(폭로: 판에 들어옴).');
      } else {
        table.aside.push(code);
      }
    } else if (card.type_code === 'location') {
      table.aside.push(code);
    }
    log(
      table,
      (seat ? seat.name + ': ' : '') +
        '조우 카드 「' +
        card.name +
        '」' +
        (card.type_code === 'location' && table.aside[table.aside.length - 1] === code ? ' — 장소예요. 따로 둔 카드에서 판에 놓아 주세요.' : ''),
    );
    if (seat) {
      noteDrawn(table, seat, code);
      happen('조우 카드 뽑음', { seat: seat.id, place: seat.at, codes: [code] });
      /* 12-22 방금 뽑은 조우 카드(재앙 · 적) — 「그 카드를 무르고 …」가 거둔다. */
      table.lastDrawn = { seat: seat.id, code, uid: foe && !foe.gone ? foe.uid : '' };
    }
    if (card.type_code === 'treachery' && seat) {
      table.lastReveal = { seat: seat.id, code };
    }
    /* 12-19 폭로 「판에 내기」: 조우 덱에서 나온 자산 · 이야기 · 장소도 폭로 줄이 있으면 한다(플레이 영역에 · 장소에 놓기 · 이 장소로 이동 …). */
    const revealsToo = ['asset', 'story', 'location'].includes(card.type_code) && MKH.auto.reveal(code).length > 0;
    if ((card.type_code === 'treachery' || secret || revealsToo) && autoOn(table)) {
      revealShown(table, shownList(table).length - 1);
    }
    if (MKH.auto.revealChoices(code).length) {
      log(table, '알림 — 「' + card.name + '」: 하나를 골라야 해요. 공개한 카드를 눌러 골라 주세요.');
    }
    const drawn = [{ code, seat: seat ? seat.id : '' }];
    const failed = foe && foe.gone && spawnFails(table, foe, table.enc.shown[table.enc.shown.length - 1]);
    const surged = autoOn(table) ? ruleSurge(table, seat, code) : '';
    if (failed || surged || (autoOn(table) && MKH.auto.hasKeyword(code, KEYWORD_SURGE))) {
      autoLog(table, '「' + card.name + '」 — 급증' + (surged ? '(「' + nameOf(surged) + '」)' : '') + ': 한 장 더 뽑아요.');
      return drawn.concat(drawEncounter(table, seat, true));
    }
    return drawn;
  }

  /* 12-09 23:45 망령 「더 공통 자동화」: 적 · 재앙의 키워드(구문 「키워드: …」)와 적의 출현 장소(「출현: …」).
     출현 장소가 판에 있으면 거기에 놓고 그 장소의 조사자와만 교전한다. 냉담은 교전하지 않고 놓인다. */
  const KEYWORD_SURGE = '급증';
  const KEYWORD_ALOOF = '냉담';
  const KEYWORD_HUNTER = '사냥꾼';
  const KEYWORD_WARRING = '전쟁';
  const KEYWORD_RELENTLESS = '끈질김';
  const KEYWORD_ELUSIVE = '달아남';

  /* ── 달아남(Elusive — 12-17 01:35): 준비된 채로 공격하거나 공격받은 뒤 모든 교전을 풀고 이어진 장소(조사자가 없는 곳 먼저)로 가서 소진한다.
     갈 곳이 하나면 탁자가 옮기고, 여럿이면 판 밖에서 「출현 장소 고르기」와 같은 띠로 고르게 한다. */
  function flee(table, enemy) {
    const here = placeOf(table, enemy.at);
    if (!autoOn(table) || !here || !MKH.auto.hasKeyword(enemy.code, KEYWORD_ELUSIVE)) {
      return;
    }
    const near = neighbors(table, here);
    const empty = near.filter((place) => !standingSeats(table).some((seat) => seat.at === place.uid));
    const choices = empty.length ? empty : near;
    Object.assign(enemy, { engaged: '', exhausted: true });
    if (choices.length === 1) {
      enemy.at = choices[0].uid;
      autoLog(table, '달아남 — 「' + nameOf(enemy.code) + '」이(가) 「' + nameOf(choices[0].code) + '」(으)로 달아나 소진했어요.');
    } else if (choices.length) {
      enemy.at = '';
      askSpawn(table, enemy, choices, '달아남 — 이어진 장소');
    }
  }

  /* ── 무리(Swarming — 12-17 01:35 망령 「은폐랑 무리떼 자동화는?」) ──
     나올 때 조사자(교전한 · 차례인 · 대표 조사자 순) 덱 위 n장을 뒷면으로 밑에 깐다(enemy.swarm — [{ code, owner }]). 무리 카드는 같은 수치의 적 한 장씩:
     적 단계에 한 번씩 따로 공격하고, 피해는 무리 카드부터 체력만큼 채우면 하나씩 쓰러뜨려 주인 덱 맨 밑으로(넘친 피해는 다음 장으로), 무리 카드가 남아 있는 동안 본체는 쓰러지지 않는다.
     본체가 다른 길로 판을 떠나면 무리 카드도 주인 덱 맨 밑으로. */
  function addSwarm(table, enemy) {
    const seat = table.seats[enemy.engaged] || table.seats[table.active] || table.seats[table.order[0]];
    const word = MKH.auto.swarmWord(enemy.code);
    const count = word
      ? countOf(table, seat, { code: enemy.code, uid: enemy.uid }, word) || 0
      : Math.max(
          MKH.auto.mobCount(enemy.code, 'swarm', Math.max(1, table.order.length)),
          ...foeParts(table, enemy, '무리').map(({ part }) => part.by),
        );
    if (!count || !seat) {
      return;
    }
    enemy.swarm = seat.deck.splice(0, count).map((code) => ({ code, owner: seat.id }));
    autoLog(table, '무리 — 「' + nameOf(enemy.code) + '」 밑에 ' + seat.name + '의 덱 위 ' + enemy.swarm.length + '장을 무리 카드로 깔았어요.');
  }

  /* 12-19 트라일로고그 「무리 2를 하나 더」: 판의 그 적(가장 나중에 나온 것)에 무리 카드를 더한다 — 세팅 일 「무리 더하기」 · 적 창의 무리 +. */
  function addSwarmCards(table, enemy, count) {
    const seat = table.seats[enemy.engaged] || table.seats[table.active] || table.seats[table.order[0]];
    if (!seat) {
      return;
    }
    enemy.swarm = (enemy.swarm || []).concat(seat.deck.splice(0, count).map((code) => ({ code, owner: seat.id })));
    log(
      table,
      '무리 — 「' + nameOf(enemy.code) + '」 밑에 ' + seat.name + '의 덱 위 카드를 무리 카드로 더 깔았어요(무리 ' + enemy.swarm.length + ').',
    );
  }
  function stepSwarmAdd(table, step) {
    const enemy = table.enemies.filter((one) => one.code === step.code).pop();
    if (enemy) {
      addSwarmCards(table, enemy, step.count);
    }
  }
  /* 적 창의 무리 −: 맨 위 무리 카드를 주인 덱 맨 밑으로. */
  function dropSwarmCard(table, enemy) {
    const card = (enemy.swarm || []).pop();
    if (card) {
      swarmHome(table, card);
      log(table, '무리 — 「' + nameOf(enemy.code) + '」의 무리 카드 하나를 주인 덱 맨 밑으로(남은 무리 ' + enemy.swarm.length + ').');
    }
  }

  function swarmHome(table, card) {
    const seat = table.seats[card.owner];
    if (seat) {
      seat.deck.push(card.code);
    }
  }

  function shedSwarm(table, enemy) {
    (enemy.swarm || []).forEach((card) => swarmHome(table, card));
    enemy.swarm = [];
  }

  /* 피해가 체력에 닿은 만큼 무리 카드를 쓰러뜨린다. 무리 카드가 남았으면 true(본체는 그대로). */
  function swarmTakes(table, enemy, health) {
    while ((enemy.swarm || []).length && enemy.damage >= health) {
      swarmHome(table, enemy.swarm.pop());
      enemy.damage -= health;
      autoLog(table, '무리 — 「' + nameOf(enemy.code) + '」의 무리 카드 하나를 쓰러뜨렸어요(남은 무리 ' + enemy.swarm.length + ').');
    }
    return (enemy.swarm || []).length > 0;
  }

  /* ── 은폐(Concealed — 12-17 01:35) ──
     나오면 적은 그림자 속(판 밖 · enemy.shadow)에 두고, 그 적의 카드 하나 + 미끼 n장을 섞어 뽑은 조사자에게서 가까운 장소부터 고르게 하나씩 놓는다(table.minis — [{ id, uid(적 · 미끼는 빈 글), at }]).
     드러내기(장소 창 — 그 장소 장막값으로 전투 · 회피하거나 조사에 성공했을 때, 단서 · 피해 대신)는 그 장소의 카드 하나를 무작위로 뒤집는다: 미끼는 치우고, 적이면 그 장소에 나와 드러낸 조사자와 교전.
     그림자 속 적이 남지 않으면 남은 카드를 모두 치운다. */
  function conceal(table, enemy, seat) {
    const count = MKH.auto.mobCount(enemy.code, 'conceal', Math.max(1, table.order.length));
    const order = placesByDistance(table, placeOf(table, seat && seat.at) || table.places[0]);
    if (!count || !order.length) {
      return;
    }
    table.spawnAsk = (table.spawnAsk || []).filter((ask) => ask.uid !== enemy.uid);
    Object.assign(enemy, { at: '', engaged: '', shadow: true });
    const cards = shuffle([enemy.uid].concat(Array.from({ length: count }, () => '')));
    table.minis = (table.minis || []).concat(cards.map((uid, index) => ({ id: nextUid(table), uid, at: order[index % order.length].uid })));
    autoLog(table, '은폐 — 「' + nameOf(enemy.code) + '」이(가) 그림자 속으로 숨었어요(은폐 카드 ' + cards.length + '장을 가까운 장소부터 놓음).');
  }

  function placesByDistance(table, from) {
    if (!from) {
      return [];
    }
    const far = distancesFrom(table, [from]);
    return table.places.slice().sort((left, right) => (far.has(left.uid) ? far.get(left.uid) : 99) - (far.has(right.uid) ? far.get(right.uid) : 99));
  }

  function minisAt(table, placeUid) {
    return (table.minis || []).filter((mini) => mini.at === placeUid);
  }

  function exposeMini(table, placeUid, seat) {
    const here = minisAt(table, placeUid);
    if (!here.length) {
      return;
    }
    /* 미리 본 은폐 카드(079989 「은폐 보기」)가 있으면 본 적부터, 본 미끼는 맨 나중에. */
    const pool = ['적', undefined, '미끼'].map((seen) => here.filter((one) => one.seen === seen)).find((group) => group.length);
    const mini = pool[Math.floor(Math.random() * pool.length)];
    table.minis = table.minis.filter((item) => item !== mini);
    const enemy = mini.uid && table.enemies.find((item) => item.uid === mini.uid);
    const place = placeOf(table, placeUid);
    if (!enemy) {
      log(table, (seat ? seat.name + ': ' : '') + '「' + nameOf(place.code) + '」의 은폐 카드를 드러냈어요 — 미끼였어요.');
      happen('미끼 드러남', { seat: seat ? seat.id : table.active, place: placeUid });
      return;
    }
    Object.assign(enemy, { at: placeUid, shadow: false, engaged: seat && seat.at === placeUid ? seat.id : '' });
    log(
      table,
      (seat ? seat.name + ': ' : '') + '은폐 카드를 드러냈어요 — 「' + nameOf(enemy.code) + '」이(가) 「' + nameOf(place.code) + '」에 나왔어요.',
    );
    if (!table.enemies.some((item) => item.shadow)) {
      table.minis = [];
      autoLog(table, '그림자 속에 남은 적이 없어 남은 은폐 카드를 모두 치웠어요.');
    }
  }

  const KEYWORD_MASSIVE = '거대';

  function placesNamed(table, name) {
    return table.places.filter((place) => {
      const card = MKH.data.card(place.code) || {};
      return [card.name, card.name_en].includes(name);
    });
  }

  /* 규칙: 준비됐고 교전하지 않은 적은 같은 장소의 조사자와 교전한다(냉담 · 거대는 아니다). 조사자가 하나면 그 조사자와, 여럿이면 prefer(뽑은 조사자)가 거기 있을 때만 —
     아니면 먹잇감을 따져야 하므로 알리기만 한다(12-09 23:52 망령 「좀 확실한 것만」). */
  function engageIfAlone(table, enemy, prefer) {
    const skip = [KEYWORD_ALOOF, KEYWORD_MASSIVE].some((word) => foeKeyword(table, enemy, word));
    if (!autoOn(table) || skip || enemy.exhausted || table.seats[enemy.engaged] || !enemy.at || foeRule(table, enemy, '교전 안 함')) {
      return;
    }
    const here = standingSeats(table).filter((seat) => seat.at === enemy.at && !hiddenFrom(table, enemy, seat));
    const target = here.length === 1 ? here[0] : here.find((seat) => seat === prefer) || preyPick(enemy, here);
    if (target) {
      enemy.engaged = target.id;
      autoLog(table, '「' + nameOf(enemy.code) + '」이(가) ' + target.name + '과(와) 교전해요.');
    } else if (here.length) {
      log(table, '알림 — 「' + nameOf(enemy.code) + '」이(가) 조사자 여럿과 같은 장소에 있어요. 먹잇감을 보고 교전할 조사자를 정해 주세요.');
    }
  }

  /* 12-17 07:59: 먹잇감(구문 「먹잇감: 가장 높은 민첩」 …)으로 여럿 가운데 하나가 정해지면 그 조사자. 같은 값이 여럿이면 null(알림 — 사람이 정한다). */
  const PREY_VALUES = {
    의지: (seat) => seatStat(seat, 'willpower'),
    지식: (seat) => seatStat(seat, 'intellect'),
    힘: (seat) => seatStat(seat, 'combat'),
    민첩: (seat) => seatStat(seat, 'agility'),
    단서: (seat) => seat.clues || 0,
    '손 카드': (seat) => seat.hand.length,
    '남은 체력': (seat) => seatStat(seat, 'health') - (seat.damage || 0),
    '남은 정신력': (seat) => seatStat(seat, 'sanity') - (seat.horror || 0),
    피해: (seat) => seat.damage || 0,
    공포: (seat) => seat.horror || 0,
  };

  function preyPick(enemy, here) {
    const rule = MKH.auto.prey(enemy.code);
    if (!rule || here.length < 2) {
      return null;
    }
    const score = (seat) => PREY_VALUES[rule.what](seat) * (rule.most ? 1 : -1);
    const best = Math.max(...here.map(score));
    const top = here.filter((seat) => score(seat) === best);
    return top.length === 1 ? top[0] : null;
  }

  function engageAt(table, placeUid) {
    table.enemies.filter((enemy) => enemy.at === placeUid).forEach((enemy) => engageIfAlone(table, enemy, null));
  }

  function drawnEnemy(table, code, seat, fresh) {
    if (!autoOn(table)) {
      return { uid: nextUid(table), code, damage: 0, exhausted: false, at: seat ? seat.at : '', engaged: seat ? seat.id : '' };
    }
    /* 12-20 당신의 집(01124) 「구울 사제가 출현할 때 여기에 대신」: 「출현: <장소> 아니면 그대로」 — 판에 그 장소가 없으면 출현 글이 없는 적처럼. */
    const named = MKH.auto.spawnPlace(code);
    const fallback = / 아니면 그대로$/.test(named);
    const wanted = named.replace(/ 아니면 그대로$/, '');
    const spawn = fallback && !placesNamed(table, wanted).length ? '' : wanted;
    const trait = MKH.auto.spawnTrait(code);
    const pick = MKH.auto.spawnPick(code);
    if (pick) {
      return pickedSpawn(table, code, seat, pick, fresh);
    }
    /* 12-17 「출현 — 다락방 또는 위층 복도」(이름 없는 것 06169b): 이름이 여럿이면 판에 있는 것 가운데서 — 둘 다 있으면 고른다. */
    if (fresh && !spawn && !trait && currentThreadCodes(table).some((one) => MKH.auto.plainToPursuit(one))) {
      return { uid: nextUid(table), code, damage: 0, exhausted: false, at: '', engaged: '', gone: '추격' };
    }
    const found = spawn ? spawn.split(' or ').flatMap((name) => placesNamed(table, name)) : [];
    if (found.length > 1 && autoOn(table)) {
      return askSpawn(table, { uid: nextUid(table), code, damage: 0, exhausted: false, at: '', engaged: '' }, found, '적힌 장소');
    }
    const place = found.length === 1 ? found[0] : trait && seat ? nearestWithTrait(table, placeOf(table, seat.at), trait) : null;
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: false, at: place ? place.uid : seat ? seat.at : '', engaged: '' };
    if (place) {
      autoLog(table, '「' + nameOf(code) + '」 — 「' + nameOf(place.code) + '」에 출현했어요.');
    } else if ((spawn || trait) && table.places.length) {
      /* 12-17 01:22: 판에서 하나로 정하지 못한 출현(「낚싯배가 있는 장소」 · 「가장 뒤쪽 장소」 · 같은 특성 둘) — 판 밖에 두고 장소를 고르게 한다. */
      return askSpawn(table, Object.assign(enemy, { at: '' }), table.places, '카드의 출현 글대로');
    } else if (spawn || trait) {
      /* 12-14 (전부 검토 — 시나리오 117개 끝까지 돌려 보기): 출현 장소를 못 정한 적을 뽑은 조사자 자리에 놓고 교전까지 걸었다 —
         출현 장소가 적힌 적은 그 조사자와 저절로 교전하지 않는다(카드대로 손으로 옮긴 뒤 교전은 적 창에서). 알림에 영어 원문이 그대로 뜨던 것도 뺀다. */
      log(
        table,
        '알림 — 「' +
          nameOf(code) +
          '」은(는) 출현 장소가 따로 적힌 적이에요. 판에서 하나로 정하지 못해 뽑은 자리에 두었으니 카드대로 옮겨 주세요(교전은 걸지 않았어요).',
      );
      return enemy;
    }
    engageIfAlone(table, enemy, seat);
    return enemy;
  }

  /* ── 조각 06_enemies.js — 고르는 출현 · 적 이동 · 조우 덱 · 순찰 · 단계 ── */
  /* ── 고르는 출현(구문 「출현 고르기: …」 — 12-17 01:08 망령 「적들 전체적으로 검토」) ──
     후보 장소를 표로 정한다. 하나면 거기에 놓고(교전은 규칙대로), 여럿이면 적을 판 밖에 두고 「출현 장소 고르기」를 띄운다(table.spawnAsk — 판 위 띠 · 그림 타일).
     후보가 없으면(빈 장소가 없는 등) 판의 모든 장소에서 고르게 하고 알린다. */
  function distancesFrom(table, starts) {
    const far = new Map(starts.map((place) => [place.uid, 0]));
    let layer = starts;
    let step = 0;
    while (layer.length) {
      step += 1;
      layer = Array.from(new Set(layer.flatMap((place) => neighbors(table, place)))).filter((place) => !far.has(place.uid));
      layer.forEach((place) => far.set(place.uid, step));
    }
    return far;
  }

  function farthest(table, starts) {
    if (!starts.length) {
      return [];
    }
    const far = distancesFrom(table, starts);
    const most = Math.max(...far.values());
    return most > 0 ? table.places.filter((place) => far.get(place.uid) === most) : [];
  }

  /* 12-20 끝없는 순환: 「|」 로 여럿(Omen|Curse — 어느 하나), 띄어 쓴 특성은 「_」(Silver_Twilight)로도. */
  function hasTrait(place, trait) {
    const traits = String((MKH.data.card(place.code) || {}).traits_en || '').split(/\.\s*/);
    return String(trait)
      .split('|')
      .some((one) => traits.includes(one.replace(/_/g, ' ')));
  }

  function byMarks(table, pick) {
    const best = pick(...table.places.map((place) => place.marks || 0));
    return table.places.some((place) => place.marks) ? table.places.filter((place) => (place.marks || 0) === best) : [];
  }

  const SPAWN_PICKS = {
    /* 12-17 02:38 망령 「'텅 빈 장소'의 의미를 잘 못 알고 있어요 — 조사자도 적도 없는 장소」: 빈 장소 = 선 조사자도, 판 위 적도 없는 곳. */
    '빈 장소': (table) => table.places.filter((place) => isEmptyPlace(table, place)),
    '이어진 장소': (table, seat) => {
      const here = seat && placeOf(table, seat.at);
      return here ? neighbors(table, here) : [];
    },
    '가장 먼 장소': (table, seat) => {
      const here = seat && placeOf(table, seat.at);
      return here ? farthest(table, [here]) : [];
    },
    '모두에게서 가장 먼 장소': (table) =>
      farthest(
        table,
        table.places.filter((place) => standingSeats(table).some((seat) => seat.at === place.uid)),
      ),
    '단서 가장 많은 장소': (table) => {
      const most = Math.max(0, ...table.places.map((place) => place.clues || 0));
      return most ? table.places.filter((place) => (place.clues || 0) === most) : [];
    },
    /* 균열처럼 장소에 쌓인 표시 토큰 — 하나도 없으면 후보가 없다(손으로). */
    '표시 가장 많은 장소': (table) => byMarks(table, Math.max),
    '표시 가장 적은 장소': (table) => byMarks(table, Math.min),
    /* 먹잇감 — 단서가 가장 많은 조사자(가면 쓴 사냥꾼)와 교전해 나온다. 후보는 그 조사자들이 선 장소. */
    '단서 가장 많은 조사자': (table) => {
      const uids = preyByClues(table).map((seat) => seat.at);
      return table.places.filter((place) => uids.includes(place.uid));
    },
    /* 「가장 뒤쪽 장소」 · 「먹잇감과 교전」처럼 기준이 갈리는 출현 — 판의 장소 가운데 사람이 고른다(12-17 01:22 망령 「나와있는 장소 중 한 군데 배치하는 배치 기능」). */
    손으로: (table) => (table.places.length === 1 ? table.places : []),
    특성: (table, seat, trait) => table.places.filter((place) => hasTrait(place, trait)),
    '빈 특성': (table, seat, trait) => SPAWN_PICKS['빈 장소'](table).filter((place) => hasTrait(place, trait)),
  };

  function isEmptyPlace(table, place) {
    return !standingSeats(table).some((seat) => seat.at === place.uid) && !table.enemies.some((enemy) => enemy.at === place.uid);
  }

  function preyByClues(table) {
    const seats = standingSeats(table).filter((item) => item.at);
    const most = Math.max(0, ...seats.map((item) => item.clues || 0));
    return seats.filter((item) => (item.clues || 0) === most);
  }

  function pickedSpawn(table, code, seat, pick, fresh) {
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: MKH.auto.spawnTired(code), at: '', engaged: '' };
    if (SPAWN_WAYS[pick.pick]) {
      return SPAWN_WAYS[pick.pick](table, enemy, seat, pick, fresh);
    }
    const prey = pick.pick === '단서 가장 많은 조사자' ? preyByClues(table) : [];
    if (prey.length === 1) {
      Object.assign(enemy, { at: prey[0].at, engaged: prey[0].id });
      autoLog(table, '「' + nameOf(code) + '」 — 단서가 가장 많은 ' + prey[0].name + '과(와) 교전한 채 출현했어요.');
      return enemy;
    }
    const found = SPAWN_PICKS[pick.pick](table, seat, pick.trait);
    if (found.length === 1) {
      enemy.at = found[0].uid;
      autoLog(
        table,
        '「' + nameOf(code) + '」 — 「' + nameOf(found[0].code) + '」에 출현했어요(' + pick.pick + (pick.trait ? ' ' + pick.trait : '') + ').',
      );
      engageIfAlone(table, enemy, seat);
      return enemy;
    }
    const how = pick.pick === '손으로' ? '카드의 출현 글대로' : pick.pick + (found.length ? '' : ' — 맞는 곳이 없어 모든 장소에서');
    return askSpawn(table, enemy, found.length ? found : table.places, how);
  }

  function spawnsAt(table, enemy, seat, place) {
    enemy.at = place.uid;
    autoLog(
      table,
      '「' +
        nameOf(enemy.code) +
        '」 — 「' +
        nameOf(place.code) +
        '」에 ' +
        (enemy.exhausted ? '소진된 채 ' : '') +
        '출현했어요(카드의 출현 글대로).',
    );
    engageIfAlone(table, enemy, seat);
    return enemy;
  }

  /* 12-22 「손으로」로 남은 출현: 적힌 말대로 — 맞는 곳이 하나면 거기, 여럿이면 그 가운데서 고르기, 하나도 없으면 다음 말로.
     다 없으면 「없으면 …」(급증 · 섞고 급증 · 추격)은 갓 뽑은 적(fresh)만 — 그 밖에는 판의 모든 장소에서 사람이 고른다. */
  const SPAWN_WAYS = {
    곳: (table, enemy, seat, pick, fresh) => {
      const found = placesByRules(table, seat, { code: enemy.code, uid: enemy.uid }, pick.rules);
      if (found.length === 1) {
        return spawnsAt(table, enemy, seat, found[0]);
      }
      if (!found.length && pick.none && fresh) {
        return Object.assign(enemy, { gone: pick.none });
      }
      return askSpawn(
        table,
        enemy,
        found.length ? found : table.places,
        '카드의 출현 글대로' + (found.length ? '' : ' — 맞는 곳이 없어 모든 장소에서'),
      );
    },
    교전: (table, enemy, seat, pick) => {
      const all = standingSeats(table).filter((one) => one.at && (!pick.here || !seat || one.at === seat.at));
      const near = pick.codes.length ? all.filter((one) => pick.codes.includes(one.code) || pick.codes.includes(one.origCode)) : all;
      const prey = near.length === 1 ? near[0] : preyPick(enemy, near);
      if (prey) {
        Object.assign(enemy, { at: prey.at, engaged: prey.id });
        autoLog(table, '「' + nameOf(enemy.code) + '」 — ' + prey.name + '과(와) 교전한 채 출현했어요(카드의 출현 글대로).');
        return enemy;
      }
      const uids = near.map((one) => one.at);
      const found = table.places.filter((place) => uids.includes(place.uid));
      return askSpawn(table, enemy, found.length ? found : table.places, '먹잇감과 교전');
    },
  };

  /* 갓 뽑은 적이 나올 곳이 없을 때(구문 「/ 없으면 …」): 공개한 카드 줄에 두었다가 버리거나, 조우 덱에 도로 섞거나, 추격 영역으로. 급증이면 참. */
  function spawnFails(table, enemy, shown) {
    const name = '「' + nameOf(enemy.code) + '」 — 나올 곳이 없어요: ';
    if (enemy.gone === '추격') {
      table.pursuit = (table.pursuit || []).concat([{ uid: enemy.uid, code: enemy.code, damage: 0, exhausted: false, at: '', engaged: '' }]);
      table.pursuitOn = true;
      autoLog(table, name + '추격 영역에 놓았어요.');
      return false;
    }
    if (enemy.gone === '섞고 급증') {
      /* 조우 덱에 이 카드뿐이면 섞고 뽑기가 끝없이 되풀이되니 거기서 멈춘다. */
      const others = table.enc.deck.concat(table.enc.discard).some((code) => code !== enemy.code);
      table.enc.deck = shuffle(table.enc.deck.concat(enemy.code));
      autoLog(table, name + '조우 덱에 도로 섞었어요.' + (others ? '' : ' 다른 조우 카드가 없어 더 뽑지 않아요.'));
      return others;
    }
    shown.held = true;
    autoLog(table, name + '버려요.');
    return true;
  }

  /* 출현 장소를 사람이 고르게 둔다: 적은 판 밖(at 비움)에서 기다리고 판 위 띠에 「출현 장소 고르기」(view.js spawnAskHtml). */
  function askSpawn(table, enemy, places, how) {
    table.spawnAsk = (table.spawnAsk || []).concat({ uid: enemy.uid, places: places.map((place) => place.uid), how });
    log(
      table,
      '알림 — 「' + nameOf(enemy.code) + '」 출현 장소를 골라 주세요(' + how + ' — 후보 ' + places.length + '곳). 판 위 띠의 「출현 장소 고르기」.',
    );
    return enemy;
  }

  /* 「출현 장소 고르기」에서 고른 곳에 놓는다(교전은 규칙대로). */
  function spawnAt(table, uid, placeUid) {
    const enemy = table.enemies.find((item) => item.uid === uid);
    table.spawnAsk = (table.spawnAsk || []).filter((ask) => ask.uid !== uid);
    const place = placeOf(table, placeUid);
    if (!enemy || !place) {
      return;
    }
    enemy.at = place.uid;
    log(table, '「' + nameOf(enemy.code) + '」이(가) 「' + nameOf(place.code) + '」에 출현했어요.');
    engageIfAlone(table, enemy, null);
  }

  /* 이번 조작으로 판에 새로 들어온 적에 「출현 파멸: n」을 놓는다(조우 · 시작 적 · 더미 · 따로 둔 카드 어디서 왔든 — table.js change 가 부른다). */
  function enemiesEntered(before, after) {
    if (!autoOn(after)) {
      return;
    }
    const old = new Set(((before && before.enemies) || []).map((enemy) => enemy.uid));
    const fresh = after.enemies.filter((enemy) => !old.has(enemy.uid));
    const drawer = after.seats[after.active] || after.seats[after.order[0]];
    fresh.forEach((enemy) => {
      addSwarm(after, enemy);
      conceal(after, enemy, after.seats[enemy.engaged] || drawer);
      spawnKeys(after, enemy);
      runForced(after, after.seats[enemy.engaged] || drawer, { code: enemy.code, uid: enemy.uid }, '출현 뒤');
    });
    fresh.forEach((enemy) => {
      const clues = MKH.auto.spawnClues(enemy.code, Math.max(1, after.order.length));
      if (clues) {
        enemy.clues = (enemy.clues || 0) + clues;
        autoLog(after, '「' + nameOf(enemy.code) + '」 — 들어오며 단서 ' + clues + '을(를) 얹었어요.');
      }
    });
    const dooming = fresh.filter((enemy) => MKH.auto.spawnDoom(enemy.code));
    dooming.forEach((enemy) => {
      const doom = MKH.auto.spawnDoom(enemy.code);
      enemy.doom = (enemy.doom || 0) + doom;
      const more = MKH.auto.spawnDoomMore(enemy.code) ? ' — 더 얹기로 골랐다면 적 창에서 + 로 하나 더' : '';
      autoLog(after, '「' + nameOf(enemy.code) + '」 — 들어오며 파멸 ' + doom + '을(를) 얹었어요' + more + '.');
    });
    if (dooming.length) {
      tellDoomFull(after);
    }
  }

  /* 그 특성(영어 이름)이 있는 장소 가운데 from 에서 가장 가까운 곳 — 같은 거리에 둘 이상이거나 길이 없으면 null(손으로). from 이 그 특성이면 from. */
  function nearestWithTrait(table, from, trait) {
    if (!from) {
      return null;
    }
    const fits = (place) =>
      String((MKH.data.card(place.code) || {}).traits_en || '')
        .split(/\.\s*/)
        .includes(trait);
    const seen = new Set([from.uid]);
    let layer = [from];
    while (layer.length) {
      const hits = layer.filter(fits);
      if (hits.length) {
        return hits.length === 1 ? hits[0] : null;
      }
      layer = Array.from(new Set(layer.flatMap((place) => neighbors(table, place)))).filter((place) => !seen.has(place.uid));
      layer.forEach((place) => seen.add(place.uid));
    }
    return null;
  }

  /* 장소에서 한 걸음에 갈 수 있는 장소들(지금 보이는 면의 연결 기호로). 연결 자료가 없으면 빈 배열. */
  /* 지금 주요사건 · 목적의 「판 연결」: 같은 줄끼리(잊혀진 섬) · 상하좌우 이웃 칸끼리(유령 같은 진실 · 카르코사 …). */
  const BOARD_LINKS = {
    '같은 줄': (place, other) => place.row === other.row,
    '이웃 칸': (place, other) => Math.abs(place.row - other.row) + Math.abs(place.col - other.col) === 1,
    위아래: (place, other) => place.col === other.col && Math.abs(place.row - other.row) === 1,
    특성: (place, other, link) => [place, other].every((one) => hasTraitCode(one.code, link.trait)),
  };

  function currentThreadCodes(table) {
    return ['agenda', 'act']
      .map((name) => table[name])
      .filter((deck) => deck && !deck.done && (deck.codes || [])[deck.at])
      .map((deck) => deck.codes[deck.at]);
  }

  function boardLinked(table, place, other) {
    return currentThreadCodes(table).some((code) => {
      const link = MKH.auto.boardLink(code);
      return Boolean(link) && BOARD_LINKS[link.how](place, other, link);
    });
  }

  function neighbors(table, place) {
    const side = (links) => links && links[place.revealed ? 1 : 0];
    const mine = side(MKH.data.locationLinks(place.code));
    return table.places.filter((other) => {
      if (other === place) {
        return false;
      }
      if (MKH.auto.textLinked(place, other) || MKH.auto.ringLinked(table.places, place, other) || boardLinked(table, place, other)) {
        return true;
      }
      const links = MKH.data.locationLinks(other.code);
      const theirs = links && links[other.revealed ? 1 : 0];
      return Boolean(mine && theirs && mine.connections.includes(theirs.icon));
    });
  }

  /* 12-17 08:47 장막: 그 장소에 선 조사자가, 단서가 없을 때 뒤집어 뒷면(이야기)을 읽는다 — 한 번만(place.veilDone). 뒷면 글의 일은 사람이. */
  function liftVeil(table, seat, place) {
    if (!place || place.veilDone) {
      return false;
    }
    if (seat.at !== place.uid || place.clues > 0) {
      log(table, '알림 — 장막은 그 장소에 서 있고 단서가 없을 때 뒤집어요.');
      return false;
    }
    place.veilDone = true;
    log(table, seat.name + ': 「' + nameOf(place.code) + '」의 장막을 걷었어요 — 뒷면 이야기대로 해 주세요.');
    return true;
  }

  /* 조사자가 있는 가장 가까운 장소로 가는 첫 걸음들(너비 우선 — 같은 거리의 길이 여럿이면 여럿). 갈 길이 없으면 빈 배열. */
  function stepsToward(table, from, goals, enemy = null) {
    const seen = new Set([from.uid]);
    /* 12-20 방벽이 있는 길은 건너지 않는다(깊은 곳으로 · 기나긴 밤 — 사냥꾼 · 순찰). */
    const open = (place) => foeNeighbors(table, place, enemy).filter((next) => !barrierBetween(table, place.uid, next.uid));
    let frontier = open(from).map((place) => [place, place]);
    while (frontier.length) {
      frontier.forEach(([place]) => seen.add(place.uid));
      const hits = frontier.filter(([place]) => goals.includes(place.uid)).map(([, first]) => first);
      if (hits.length) {
        return Array.from(new Set(hits));
      }
      frontier = frontier.flatMap(([place, first]) =>
        open(place)
          .filter((next) => !seen.has(next.uid))
          .map((next) => [next, first]),
      );
    }
    return [];
  }

  /* 적 단계의 사냥꾼 이동: 준비됐고 교전하지 않은 사냥꾼이 가장 가까운 조사자 쪽으로 한 걸음. 길이 하나로 정해질 때만 옮긴다 —
     12-09 23:52 망령 「너무 자동화 하려다가 에러나는 것도 별로니까 좀 확실한 것만」: 같은 거리의 길이 여럿이거나 길을 모르면 알리기만 한다. 닿으면 교전(engageIfAlone). */
  function hunterMoves(table, enemy, goals) {
    const here = placeOf(table, enemy.at);
    if (!here || goals.includes(enemy.at)) {
      return;
    }
    const steps = stepsToward(table, here, goals, enemy);
    if (steps.length !== 1) {
      const why = steps.length ? '갈 수 있는 길이 여럿이에요' : '조사자에게 가는 길을 찾지 못했어요';
      log(table, '알림 — 사냥꾼 「' + nameOf(enemy.code) + '」: ' + why + '. 손으로 옮겨 주세요.');
      return;
    }
    enemy.at = steps[0].uid;
    autoLog(table, '사냥꾼 「' + nameOf(enemy.code) + '」이(가) 「' + nameOf(steps[0].code) + '」(으)로 이동했어요.');
  }

  function huntersMove(table) {
    if (!autoOn(table)) {
      return;
    }
    const goals = standingSeats(table)
      .map((seat) => seat.at)
      .filter(Boolean);
    table.enemies
      .filter((enemy) => !enemy.exhausted && !table.seats[enemy.engaged] && enemy.at && foeKeyword(table, enemy, KEYWORD_HUNTER))
      .filter((enemy) => !attachedRule(enemy, '이동 안 함') && !marksOf(enemy, '이동 안 함') && !foeRule(table, enemy, '이동 안 함'))
      .forEach((enemy) => {
        hunterMoves(table, enemy, goals);
        engageIfAlone(table, enemy, null);
      });
    table.enemies
      .filter((enemy) => !enemy.exhausted && !table.seats[enemy.engaged] && enemy.at && MKH.auto.patrol(enemy.code))
      .filter((enemy) => !foeKeyword(table, enemy, KEYWORD_HUNTER) && !marksOf(enemy, '이동 안 함') && !foeRule(table, enemy, '이동 안 함'))
      .forEach((enemy) => patrolMoves(table, enemy));
    warringMoves(table);
  }

  /* ── 순찰(12-17 01:35 망령 「몹 키워드 자동화는 전체적으로 검토해」) ── 적 단계에 준비된 · 교전하지 않은 순찰 적이 갈 곳 쪽으로 한 걸음(사냥꾼과 같은 때).
     갈 곳: 적힌 장소 이름 · 단서가 있는 가장 가까운 곳 · 가장 가까운 빈 곳. 첫 걸음이 하나일 때만 — 그 밖의 기준(시계 방향 · 특정 적 쪽)은 알림. */
  const PATROL_GOALS = {
    '단서 있는 곳': (table) => table.places.filter((place) => place.clues > 0),
    '빈 장소': (table) => SPAWN_PICKS['빈 장소'](table),
  };

  function patrolGoals(table, enemy, rule) {
    if (rule.named) {
      return placesNamed(table, rule.goal);
    }
    if (rule.rules) {
      return placesByRules(table, null, { code: enemy.code, uid: enemy.uid, place: enemy.at }, rule.rules);
    }
    return PATROL_GOALS[rule.goal] ? PATROL_GOALS[rule.goal](table) : null;
  }

  function patrolMoves(table, enemy) {
    const rule = MKH.auto.patrol(enemy.code);
    const goals = patrolGoals(table, enemy, rule);
    const here = placeOf(table, enemy.at);
    if (!goals || !here) {
      const way = rule.goal.startsWith('시계') ? rule.goal + '으로 한 칸' : '카드에 적힌 곳 쪽으로';
      log(table, '알림 — 순찰 「' + nameOf(enemy.code) + '」: ' + way + ' 손으로 옮겨 주세요.');
      return;
    }
    const uids = goals.map((place) => place.uid);
    if (!uids.length || uids.includes(here.uid)) {
      return;
    }
    const steps = stepsToward(table, here, uids, enemy);
    if (steps.length !== 1) {
      log(table, '알림 — 순찰 「' + nameOf(enemy.code) + '」: 갈 길이 ' + (steps.length ? '여럿이에요' : '없어요') + '. 손으로 옮겨 주세요.');
      return;
    }
    enemy.at = steps[0].uid;
    autoLog(table, '순찰 「' + nameOf(enemy.code) + '」이(가) 「' + nameOf(steps[0].code) + '」(으)로 이동했어요.');
    engageIfAlone(table, enemy, null);
  }

  /* 방금 공개한 조우 카드들: [{ code, seat(뽑은 자리) }]. 첫 판 탁자는 카드 하나를 글로 적어 두었으므로 그것도 읽는다. */
  function shownList(table) {
    const shown = table.enc.shown;
    return typeof shown === 'string' ? (shown ? [{ code: shown, seat: '' }] : []) : shown || [];
  }

  /* 신화 단계: 조사자 모두가 차례로 조우 카드를 한 장씩 뽑는다(뽑은 카드를 나란히 보여 준다). */
  function drawEncounterForAll(table) {
    const blocked = currentThreadCodes(table).find((code) => MKH.auto.noMythosDraw(code));
    const skip = table.skipDraw;
    if (skip && (skip.round === table.round || (skip.next && skip.round + 1 === table.round))) {
      log(table, '「' + nameOf(skip.code) + '」 — 이번 신화 단계의 조우 카드 뽑기를 건너뛰어요.');
      if (!skip.next || skip.round !== table.round) {
        delete table.skipDraw;
      }
      return [];
    }
    if (blocked) {
      log(table, '알림 — 「' + nameOf(blocked) + '」: 신화 단계에 조우 카드를 뽑지 않아요.');
      return [];
    }
    clearShown(table);
    return standingSeats(table).flatMap((seat) => drawEncounter(table, seat, true));
  }

  /* 공개한 줄에서 카드를 치운다: 줄에 놓인 채인 카드(held)는 조우 버린 더미로 간다(적 · 장소는 이미 판 · 따로 둔 카드에 있다). index 가 −1 이면 모두. */
  function dismissShown(table, index) {
    shownList(table)
      .filter((item, at) => item.held && (index < 0 || at === index))
      .forEach((item) => table.enc.discard.push(item.code));
    table.enc.shown = index < 0 ? [] : shownList(table).filter((item, at) => at !== index);
  }

  function clearShown(table) {
    dismissShown(table, -1);
  }

  /* 공개한 카드를 꺼낸다: 줄에 놓인 채면 줄에서, 옛 탁자(뽑을 때 버린 더미로 보냈던 판)면 버린 더미에서. 꺼냈으면 true. */
  function takeShown(table, item) {
    if (item.held) {
      item.held = false;
      return true;
    }
    const inDiscard = table.enc.discard.lastIndexOf(item.code);
    if (inDiscard >= 0) {
      table.enc.discard.splice(inDiscard, 1);
    }
    return inDiscard >= 0;
  }

  /* 12-09 14:27 망령 「뽑은거 조우덱에 넣으면 다시 되돌아가야지」: 공개한 카드를 조우 덱 맨 위로 되돌린다(적 · 장소는 판 · 따로 둔 카드에서 걷어 온다). */
  function shownToDeck(table, index) {
    const item = shownList(table)[index];
    if (!item) {
      return;
    }
    if (!takeShown(table, item)) {
      const enemyAt = table.enemies.map((enemy) => enemy.code).lastIndexOf(item.code);
      const asideAt = table.aside.lastIndexOf(item.code);
      if (enemyAt >= 0) {
        table.enemies.splice(enemyAt, 1);
      } else if (asideAt >= 0) {
        table.aside.splice(asideAt, 1);
      } else {
        return;
      }
    }
    table.enc.deck.unshift(item.code);
    moveLog(table, '「' + nameOf(item.code) + '」을(를) 조우 덱 맨 위로 되돌렸어요.', item.code);
    table.enc.shown = shownList(table).filter((other, at) => at !== index);
  }

  /* 공개한 조우 카드를 옮긴다: where = 'place'(그 장소에 부착) · 'hand'(그 조사자의 손) · 'play'(그 조사자의 플레이 영역 — 조종) · 'threat'(그 조사자의 위협 영역). 카드는 조우 버린 더미에서 꺼내 온다.
     적 · 장소는 뽑을 때 이미 판 · 따로 둔 카드로 갔으므로 줄에서 치우기만 한다. */
  function shownTo(table, index, where, id) {
    const item = shownList(table)[index];
    if (takeShown(table, item)) {
      if (where === 'place') {
        const place = placeOf(table, id);
        place.attach = (place.attach || []).concat(item.code);
        moveLog(table, '「' + nameOf(item.code) + '」을(를) 「' + nameOf(place.code) + '」에 부착했어요.', item.code, { place });
      } else if (where === 'thread') {
        attachToThread(table, id, item.code);
      } else if (where === 'agendaSide') {
        table.agendaSide = (table.agendaSide || []).concat({ uid: nextUid(table), code: item.code });
        moveLog(table, '「' + nameOf(item.code) + '」을(를) 주요사건 옆에 놓았어요.', item.code);
      } else if (where === 'play') {
        const seat = table.seats[id];
        putInPlay(table, seat, playItem(table, item.code));
        moveLog(table, seat.name + ': 「' + nameOf(item.code) + '」을(를) 플레이 영역에 놓았어요(조종).', item.code, { seat });
      } else if (where === 'hand') {
        table.seats[id].hand.push(item.code);
        moveLog(table, table.seats[id].name + ': 「' + nameOf(item.code) + '」을(를) 손에 받았어요.', item.code, { seat: table.seats[id] });
      } else {
        table.seats[id].threat.push({ uid: nextUid(table), code: item.code, exhausted: false, tokens: 0 });
        moveLog(table, table.seats[id].name + ': 「' + nameOf(item.code) + '」을(를) 위협 영역에 놓았어요.', item.code, { seat: table.seats[id] });
      }
    }
    dismissShown(table, index);
  }

  /* 12-09 09:59 망령 「자기 손패 카드도 드래그 해서 장소에 부착할 수 있게 … 손패던 플레이 영역이던」: 조사자의 카드(손 — from 'hand' · ref 차례, 플레이 · 위협 영역 — from 그 영역 · ref uid)를 장소에 부착한다.
     부착한 카드는 { code, owner(자리 id) } 로 적어 두어, 뗄 때 그 조사자의 버린 더미로 돌아간다(조우 카드는 code 글 그대로 — 조우 버린 더미로). */
  function attachToPlace(table, seat, from, ref, placeUid) {
    const kept = from !== 'hand' && seat[from].find((item) => item.uid === ref);
    if (kept && isPermanent(kept.code)) {
      refusePermanent(table, kept.code);
      return;
    }
    const place = placeOf(table, placeUid);
    const code =
      from === 'hand'
        ? seat.hand.splice(ref, 1)[0]
        : seat[from].splice(
            seat[from].findIndex((item) => item.uid === ref),
            1,
          )[0].code;
    place.attach = (place.attach || []).concat({ code, owner: seat.id });
    moveLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 「' + nameOf(place.code) + '」에 부착했어요.', code, { seat, place });
  }

  /* 12-15 16:13 망령 「'이 카드를 다른 카드에 부착합니다' 같은 효과 처리도 필요할 듯」 · 「'다른 카드에 부착'하는 효과 있는 카드에만」:
     구문 「부착: 자산|적」 카드는 다른 카드에 붙는다 — 붙은 카드는 그 카드의 attached([{ code, owner }]). 대상 id 는 「자리 id:자산 uid」 또는 「enemy:적 uid」.
     붙은 대상이 판을 떠나면 붙은 카드도 주인의 버린 더미로(조우 카드는 조우 버린 더미 — shedAttached). */
  function cardHost(table, target) {
    const [owner, uid] = String(target).split(':');
    if (owner === 'enemy') {
      return table.enemies.find((enemy) => enemy.uid === uid) || null;
    }
    const seat = table.seats[owner];
    return (seat && seat.play.find((item) => item.uid === uid)) || null;
  }

  /* 붙일 수 있는 대상(그림 타일 후보): 자산 = 나와 같은 장소에 선 조사자들의 플레이 영역 자산, 적 = 내 장소의 적 · 나와 교전한 적(장소가 없으면 판의 적 모두). */
  function attachCandidates(table, seat, code) {
    const kind = MKH.auto.attachTarget(code);
    if (kind === '자산') {
      return seatList(table)
        .filter((other) => other.id === seat.id || (seat.at && other.at === seat.at))
        .flatMap((other) => other.play.map((item) => ({ id: other.id + ':' + item.uid, card: item.code, owner: other.id })));
    }
    if (kind === '적') {
      return table.enemies
        .filter((enemy) => !seat || !seat.at || enemy.at === seat.at || enemy.engaged === seat.id)
        .map((enemy) => ({ id: 'enemy:' + enemy.uid, enemy: enemy.uid }));
    }
    return [];
  }

  function attachToCard(table, host, code, owner) {
    host.attached = (host.attached || []).concat({ code, owner: owner || '' });
  }

  /* 손에서 내며 붙인다(비용 pay · 빠르지 않으면 행동 1). */
  function playAttached(table, seat, handIndex, pay, target) {
    const host = cardHost(table, target);
    if (!host) {
      return;
    }
    const [code] = seat.hand.splice(handIndex, 1);
    seat.resources = Math.max(0, seat.resources - pay);
    spendAction(seat, !isFast(MKH.data.card(code) || {}));
    attachToCard(table, host, code, seat.id);
    moveLog(
      table,
      seat.name + ': 「' + nameOf(code) + '」을(를) 「' + nameOf(host.code) + '」에 붙였어요' + (pay ? '(자원 ' + pay + ').' : '.'),
      code,
      { seat },
    );
  }

  /* 공개한 조우 카드를 판의 카드에 붙인다(악을 처단하라 · 피의 갈망 같은 폭로). */
  function shownToCard(table, index, target) {
    const item = shownList(table)[index];
    const host = cardHost(table, target);
    if (!item || !host || !takeShown(table, item)) {
      return;
    }
    attachToCard(table, host, item.code, item.seat && (MKH.data.card(item.code) || {}).faction_code !== 'mythos' ? item.seat : '');
    moveLog(table, '「' + nameOf(item.code) + '」을(를) 「' + nameOf(host.code) + '」에 붙였어요.', item.code);
    table.enc.shown = shownList(table).filter((other, at) => at !== index);
  }

  function attachedPile(table, attached) {
    const seat = table.seats[attached.owner];
    return seat ? discardPileOf(table, seat, attached.code) : table.enc.discard;
  }

  /* 붙은 카드 한 장을 떼어 버린 더미(toHand 면 주인의 손)로. */
  function detachCard(table, target, index, toHand) {
    const host = cardHost(table, target);
    const [attached] = host ? (host.attached || []).splice(index, 1) : [];
    if (!attached) {
      return;
    }
    const seat = table.seats[attached.owner];
    (toHand && seat ? seat.hand : attachedPile(table, attached)).push(attached.code);
    moveLog(
      table,
      '「' +
        nameOf(host.code) +
        '」에 붙은 「' +
        nameOf(attached.code) +
        '」을(를) ' +
        (toHand && seat ? seat.name + '의 손으로 되돌렸어요.' : '버렸어요.'),
      attached.code,
    );
  }

  /* 12-19 19:26 붙은 카드 소진 · 준비(무기 마법 부여 · 섬세한 손질 · 혼령 방패 — 반응을 쓰면 소진). 정비 단계에 준비된다(readyAttached). */
  function exhaustAttached(table, target, index) {
    const host = cardHost(table, target);
    const attached = host && (host.attached || [])[index];
    if (!attached) {
      return;
    }
    attached.exhausted = !attached.exhausted;
    log(
      table,
      '「' + nameOf(host.code) + '」에 붙은 「' + nameOf(attached.code) + '」을(를) ' + (attached.exhausted ? '소진했어요.' : '준비했어요.'),
    );
  }

  function readyAttached(table) {
    seatList(table)
      .flatMap((seat) => seat.play.concat(seat.threat))
      .concat(table.enemies)
      .flatMap((host) => host.attached || [])
      .forEach((attached) => delete attached.exhausted);
  }

  /* 붙은 대상이 판을 떠날 때: 붙은 카드 모두 버린 더미로. */
  function shedAttached(table, host) {
    if (host) {
      shedKeys(table, host);
    }
    const attached = (host && host.attached) || [];
    attached.forEach((item) => (MKH.auto.hostRules(item.code).includes('떠나면 따로 둠') ? table.aside : attachedPile(table, item)).push(item.code));
    if (attached.length) {
      moveLog(table, '「' + nameOf(host.code) + '」에 붙어 있던 카드 ' + attached.length + '장도 버렸어요.', attached[0].code);
    }
    if (host) {
      host.attached = [];
    }
  }

  /* 장소에 부착한 카드 한 장을 조사자의 플레이 영역(zone 'play') · 위협 영역('threat')으로 가져온다(리타 챈들러 · 먼로 경사처럼 장소에 놓였다가 조사자가 맡는 이야기 자산). */
  function takeAttached(table, seat, place, index, zone = 'play') {
    const [item] = (place.attach || []).splice(index, 1);
    if (!item) {
      return;
    }
    const code = item.code || item;
    seat[zone].push(zone === 'play' ? playItem(table, code) : { uid: nextUid(table), code, exhausted: false, tokens: 0 });
    moveLog(table, seat.name + ': 「' + nameOf(place.code) + '」의 「' + nameOf(code) + '」을(를) ' + ZONE_WORDS[zone] + '으로 가져왔어요.', code, {
      seat,
      place,
    });
  }

  const ZONE_WORDS = { play: '플레이 영역', threat: '위협 영역' };

  /* 12-10 08:44 망령 「장소에 부착된 인물이나 자산 … 플레이 보드나 승점 더미로 드래그 해서 옮길 수 있거나 클릭 후 나오는 메뉴에서 보낼 수 있어야지」:
     부착한 카드 한 장을 승점 더미(where 'victory') · 버린 더미('discard' — 주인이 있으면 그 조사자의, 아니면 조우) · 다른 장소(where = 장소 uid)로. */
  function moveAttached(table, place, index, where) {
    const [item] = (place.attach || []).splice(index, 1);
    if (!item) {
      return;
    }
    const code = item.code || item;
    const owner = table.seats[item.owner];
    const other = placeOf(table, where);
    if (where === 'victory') {
      table.victory.push(code);
      moveLog(table, '「' + nameOf(place.code) + '」의 「' + nameOf(code) + '」을(를) 승점 더미에 놓았어요.', code, { place });
    } else if (other) {
      other.attach = (other.attach || []).concat(item);
      moveLog(table, '「' + nameOf(code) + '」을(를) 「' + nameOf(place.code) + '」에서 「' + nameOf(other.code) + '」(으)로 옮겼어요.', code, {
        place: other,
      });
    } else {
      (owner ? owner.discard : table.enc.discard).push(code);
      moveLog(table, '「' + nameOf(place.code) + '」의 「' + nameOf(code) + '」을(를) 버렸어요.', code, { place });
    }
  }

  /* 장소에 부착한 카드를 모두 뗀다: 조사자의 카드는 그 조사자의 버린 더미로, 조우 카드는 조우 버린 더미로. */
  function detachPlace(table, place) {
    (place.attach || []).forEach((item) => {
      const owner = table.seats[item.owner];
      (owner ? owner.discard : table.enc.discard).push(item.code || item);
      moveLog(table, '「' + nameOf(place.code) + '」의 「' + nameOf(item.code || item) + '」을(를) 버렸어요.', item.code || item, { place });
    });
    place.attach = [];
  }

  /* 공개한 재앙을 뽑은 조사자의 위협 영역에 놓는다(버린 더미에서 꺼내 온다). */
  function shownToThreat(table, index) {
    const item = shownList(table)[index];
    const seat = table.seats[item.seat];
    if (seat && takeShown(table, item)) {
      seat.threat.push({ uid: nextUid(table), code: item.code, exhausted: false, tokens: 0 });
      moveLog(table, seat.name + ': 「' + nameOf(item.code) + '」을(를) 위협 영역에 놓았어요.', item.code, { seat });
    }
  }

  function shuffleEncounter(table, withDiscard) {
    if (withDiscard) {
      table.enc.deck.push(...table.enc.discard.splice(0));
    }
    shuffle(table.enc.deck);
    log(table, '조우 덱을 섞었어요' + (withDiscard ? '(버린 더미 포함).' : '.'));
  }

  /* 12-16 22:27 「조우 덱에서 카드를 찾는 기능이 필요해보여요 지금은 눌렀을 때 뽑는 기능 밖에 없음」: 조우 덱 · 조우 버린 더미에서 카드 한 장을 꺼낸다.
     where 'draw' = 뽑은 것처럼 공개(적은 출현 · 재앙은 폭로 — drawEncounter 와 한 길), 'aside' = 따로 둔 카드로. 덱에서 꺼냈으면 남은 덱을 섞는다(카드 글의 「찾은 뒤 섞는다」). */
  function takeEncounter(table, seat, from, index, where, shuffleAfter = from === 'deck') {
    const pile = from === 'discard' ? table.enc.discard : table.enc.deck;
    const [code] = pile.splice(index, 1);
    if (!code) {
      return;
    }
    if (shuffleAfter) {
      shuffle(table.enc.deck);
    }
    const whence = from === 'discard' ? '조우 버린 더미' : '조우 덱';
    if (where === 'aside') {
      table.aside.push(code);
      moveLog(
        table,
        (seat ? seat.name + ': ' : '') + whence + '에서 「' + nameOf(code) + '」을(를) 찾아 따로 두었어요' + (shuffleAfter ? '(덱은 섞음).' : '.'),
        code,
      );
      return;
    }
    log(table, (seat ? seat.name + ': ' : '') + whence + '에서 「' + nameOf(code) + '」을(를) 찾아 공개해요' + (shuffleAfter ? '(덱은 섞음).' : '.'));
    table.enc.deck.unshift(code);
    drawEncounter(table, seat, true);
  }

  function clueCount(table, card) {
    return (card.clues || 0) * (card.clues_fixed ? 1 : Math.max(1, table.order.length));
  }

  /* 따로 둔 카드를 판에 올린다: 장소는 고른 칸에, 적은 고른 장소(없으면 판 밖)에. */
  function placeAside(table, asideIndex, row, col) {
    const [code] = table.aside.splice(asideIndex, 1);
    table.places.push(mirageEnters(table, newPlace(table, code, row, col)));
    log(table, '장소 「' + nameOf(code) + '」을(를) 놓았어요.');
  }

  function spawnAside(table, asideIndex, placeUid) {
    const [code] = table.aside.splice(asideIndex, 1);
    table.enemies.push({ uid: nextUid(table), code, damage: 0, exhausted: false, at: placeUid || '', engaged: '' });
    log(table, '「' + nameOf(code) + '」이(가) 나타났어요.');
  }

  /* 따로 둔 카드를 조사자에게 준다: 자산은 그 조사자의 플레이 영역에, 그 밖의 카드는 손에(12-09 09:22 망령 「조력자 카드는 판에 놓기가 안 먹히는데?」 — 이야기 조력자 등). */
  function giveAside(table, asideIndex, seatId) {
    const [code] = table.aside.splice(asideIndex, 1);
    const seat = table.seats[seatId];
    const toPlay = (MKH.data.card(code) || {}).type_code === 'asset';
    if (toPlay) {
      putInPlay(table, seat, playItem(table, code));
    } else {
      seat.hand.push(code);
    }
    log(table, seat.name + ': 따로 둔 「' + nameOf(code) + '」을(를) ' + (toPlay ? '플레이 영역에 놓았어요.' : '손에 받았어요.'));
  }

  function placeOf(table, uid) {
    return table.places.find((place) => place.uid === uid);
  }

  /* 공개하면 단서를 놓는다(조사자당 표기가 있으면 인원수만큼). 다시 누르면 공개 전 면으로 되돌린다(단서는 그대로). */
  function toggleReveal(table, place) {
    place.revealed = !place.revealed;
    if (place.revealed) {
      place.clues = mirageClues(table, place, clueCount(table, MKH.data.card(place.code) || {}));
      log(table, '장소 「' + nameOf(place.code) + '」을(를) 공개했어요. 단서 ' + place.clues + '.');
      revealEffects(table, place);
    }
  }

  /* 장소의 「공개하면: …」 줄(커튼콜 로비 · 무대 뒤편의 출입구 놓기)을 한다. 모르는 꼴이 하나라도 있으면 하지 않고 알린다. 처음 공개할 때 한 번만. */
  /* 공개 효과의 「여기」(@ 여기 · 장소 범람 여기 …)는 방금 공개한 장소. */
  const HERE = '여기';

  function hereStep(step, code) {
    const fixed = Object.assign({}, step);
    if (fixed.code === HERE) {
      fixed.code = code;
    }
    /* 12-20 차원의 틈새(02289) 「적이 나올 때까지 버려 여기에 출현」: 자리 칸(where · places)의 「여기」도. */
    if (fixed.where === HERE) {
      fixed.where = code;
    }
    /* 12-20 불가사의한 계단(06187) 「공개하면 형언할 수 없는 형체를 여기로」: 적 옮기기의 자리 칸(place)도. */
    if (fixed.place === HERE) {
      fixed.place = code;
    }
    /* 12-20 신기루 「이 장소의 조사자 · 적을 기억의 감옥으로」(장소 비우기 여기 → …): from · to 칸도. */
    ['codes', 'places', 'from', 'to']
      .filter((key) => Array.isArray(fixed[key]) && fixed[key].includes(HERE))
      .forEach((key) => {
        fixed[key] = fixed[key].map((item) => (item === HERE ? code : item));
      });
    return fixed;
  }

  function revealEffects(table, place) {
    const steps = MKH.auto.onReveal(place.code);
    if (!steps.length || place.revealDone || !autoOn(table)) {
      return;
    }
    const unknown = steps.filter((step) => step.kind !== 'step');
    if (unknown.length) {
      log(table, '알림 — 「' + nameOf(place.code) + '」 공개 효과에 모르는 구문이 있어 손으로 해 주세요: ' + unknown[0].line);
      return;
    }
    place.revealDone = true;
    steps
      .map((step) => hereStep(step, place.code))
      .filter((step) => stepApplies(table, step))
      .forEach((step) => SETUP_STEPS[step.op](table, step));
    settleBoard(table);
    autoSteps(table, '「' + nameOf(place.code) + '」 공개', steps);
  }

  /* 12-10 08:39 망령 「이런건 좀 줄마다 나눠야 가시성이 좋지」: 카드 하나가 한 세팅 일들은 한 줄에 몰지 않고 일마다 한 줄로 적는다.
     알림 줄은 따로 남으므로 빼고, 인원 때문에 0이 된 일(「3인이상」)도 뺀다. */
  function autoSteps(table, title, steps) {
    steps
      .filter((step) => step.op !== 'notice' && !(step.op === 'startEnemies' && MKH.auto.count(step.count, table.order.length) < 1))
      .forEach((step) => autoLog(table, title + ' — ' + stepWords(step)));
  }

  /* 12-14 망령 「2 다 하고」(자동 처리 기록 줄을 사람 말로): 12-13 에 새로 넣은 세팅 일은 구문이 그대로 보였다 — 일(op)마다 읽히는 말로. 표에 없는 일은 아래 stepLine 그대로.
     토큰 이름은 글 기호 표(MKH.text.ICONS), 특성은 data.traitName. */
  const STEP_WORDS = {
    vehiclePut: (step) => `탑승물 「${nameOf(step.code)}」을(를) 놓았어요${step.boardAll ? ' — 모두 태움' : ''}`,
    collectionSpawn: (step) => `「${nameOf(step.code)}」을(를) 보유에서 꺼내 출현시켰어요`,
    keyPut: (step) => `「${nameOf(step.code)}」에 열쇠(${step.key})를 놓았어요`,
    pickThread: (step) =>
      `${step.thread === 'act' ? '주요목적' : '주요사건'} 「${nameOf(step.codes[0])}」 ${step.codes.length}판 가운데 하나를 무작위로 남겼어요`,
    pilesRandomNear: (step) =>
      `따로 둔 장소(${step.piles.map(([name]) => name.replace(/_/g, ' ')).join(' · ')}) 가운데 하나를 무작위로 놓고 「${nameOf(step.foe)}」을(를) 거기 놓았어요`,
    foeTo: (step) =>
      `「${nameOf(step.code)}」을(를) 「${nameOf(step.place)}」(으)로 옮겼어요${step.markLeft ? ` — 떠난 자리에 표시 토큰 ${step.markLeft}개` : ''}`,
    bagAdd: (step) => `혼돈 주머니에 ${MKH.text.ICONS[step.token] || step.token} 토큰 ${step.count}개를 넣었어요`,
    markTrait: (step) => `${MKH.data.traitName(step.trait) || step.trait} 특성 장소마다 표시 토큰 ${step.count}개를 놓았어요`,
    pileLinked: (step) => `따로 둔 장소(${step.name.replace(/_/g, ' ')})를 연결 기호대로 이어 놓았어요`,
  };

  const IN_PLAY_HEAD = /^\[플레이 중 \S+\] /;

  /* 기록에 남길 세팅 줄. 「[플레이 중 <카드>] 」 조건이 붙은 일은 「<카드>가 플레이 중이라 — 」로. */
  function stepWords(step) {
    const words = STEP_WORDS[step.op] ? STEP_WORDS[step.op](step) : stepLine(step.line.replace(IN_PLAY_HEAD, ''));
    return step.inPlay ? `「${step.inPlay.map(nameOf).join('」 · 「')}」이(가) 플레이 중이라 — ${words}` : words;
  }

  /* 카드 번호는 이름으로, 더미 이름의 「_」는 띄어 쓴다(「더미 로비_출입구에서 2장 03050 옆에 놓기」 → 「더미 로비 출입구에서 2장 「로비」 옆에 놓기」). */
  function stepLine(line) {
    return sameNamesOnce(
      line
        .replace(/^세팅: /, '')
        .replace(STEP_GUARD_HEADS, '')
        .replace(/^시작 적: (\S+) (?:1|\d+인이상) @/, '적 놓기 $1 @')
        .replace(/세트 (.*?섞기 )(.+)$/, (all, words, sets) => '세트 ' + words + sets.split('|').map(encounterSetName).join('|'))
        .replace(/ @ /g, ' → ')
        .replace(/\b\d{5}[a-z]?\b/g, (code) => '「' + nameOf(code) + '」')
        .replace(/ 그리고 /g, ', ')
        .replace(/[{}]/g, '')
        .replace(/_/g, ' ')
        .replace(/\|/g, ' · '),
    );
  }

  /* 줄 앞의 조건(「[주요목적 1|2] 」 · 「[판에 없음 81028] 」)은 이미 맞은 것이라 기록에는 적지 않는다. */
  const STEP_GUARD_HEADS = /^(?:\[[^\]]+\] )+/;

  /* 12-22: 같은 이름의 판이 여럿인 카드(「버려진 탑」 여섯 판)는 기록에 이름을 한 번만. */
  function sameNamesOnce(words) {
    return words.replace(/「[^」]+」(?: · 「[^」]+」)+/g, (names) => [...new Set(names.split(' · '))].join(' · '));
  }

  /* 그 장소 옆 빈 칸들 — 위 · 아래 · 바깥쪽 옆(판 가운데에서 먼 쪽) · 안쪽 옆 차례. [[줄, 칸]] */
  function cellsNear(table, place) {
    const taken = new Set(table.places.map((item) => item.row + ',' + item.col));
    const middle = table.places.reduce((sum, item) => sum + item.col, 0) / table.places.length;
    const outward = place.col < middle ? -1 : 1;
    return [
      [place.row - 1, place.col],
      [place.row + 1, place.col],
      [place.row, place.col + outward],
      [place.row, place.col - outward],
    ].filter(([row, col]) => !taken.has(row + ',' + col));
  }

  /* 두 장소가 연결 기호로 이어져 있는가(어느 면이든, 어느 쪽에서든). */
  function linkedPlaces(left, right) {
    const sides = (code) => MKH.data.locationLinks(code) || [];
    const reaches = (from, to) => sides(from).some((link) => sides(to).some((other) => link.connections.includes(other.icon)));
    return reaches(left, right) || reaches(right, left);
  }

  /* 12-13 망령 「남은 일 해」(엑셀시어 84004 「따로 둔 장소를 모두 놓는다」 — 놓을 자리는 안내서에만 있다): 더미의 장소를 하나씩,
     판에 있는 장소 가운데 연결 기호로 이어진 곳 옆 빈 칸(위 · 아래 · 옆, 없으면 대각선)에 놓는다. 이어진 곳이 아직 없으면 다른 것을 먼저 놓고 다시 본다.
     끝까지 못 놓은 것은 더미에 남기고 알린다. */
  function stepPileLinked(table, step) {
    const pile = pileOf(table, step.name);
    let placed = true;
    while (pile.length && placed) {
      placed = false;
      for (const code of pile.slice()) {
        const anchor = table.places.find((place) => linkedPlaces(code, place.code) && cellsAround(table, place).length);
        if (anchor) {
          const [row, col] = cellsAround(table, anchor)[0];
          pile.splice(pile.indexOf(code), 1);
          table.places.push(newPlace(table, code, row, col));
          log(table, '장소 「' + nameOf(code) + '」을(를) 이어진 「' + nameOf(anchor.code) + '」 옆에 놓았어요.');
          placed = true;
        }
      }
    }
    if (pile.length) {
      log(table, '알림 — 이어진 장소를 찾지 못한 「' + pile.map(nameOf).join('」 · 「') + '」은(는) 더미에 남겼어요. 손으로 놓아 주세요.');
    }
  }

  /* 그 장소 둘레의 빈 칸: 위 · 아래 · 옆(cellsNear) 다음에 대각선. */
  function cellsAround(table, place) {
    const taken = new Set(table.places.map((item) => item.row + ',' + item.col));
    const corners = [
      [place.row - 1, place.col - 1],
      [place.row - 1, place.col + 1],
      [place.row + 1, place.col - 1],
      [place.row + 1, place.col + 1],
    ].filter(([row, col]) => !taken.has(row + ',' + col));
    return cellsNear(table, place).concat(corners);
  }

  /* 12-13 커튼콜 「깨어나다」 뒷면: 적힌 더미들에 남은 장소 가운데 무작위 한 장을, 그 더미의 장소(더미 이름@장소) 옆 빈 칸에 놓고 거기에 적(step.foe)을 놓는다.
     빈 칸이 없으면 아무것도 하지 않고 알린다. */
  function stepPilesRandomNear(table, step) {
    const choices = step.piles.flatMap(([name, anchor]) => pileOf(table, name).map((code) => ({ name, anchor, code })));
    const pick = shuffle(choices)[0];
    const anchor =
      pick && (table.places.find((item) => item.code === pick.anchor) || table.places.find((item) => sameLocation(item.code, pick.anchor)));
    const cell = anchor && cellsNear(table, anchor)[0];
    if (!cell) {
      log(table, '알림 — 따로 둔 장소를 놓을 빈 칸이 없어요. 손으로 놓아 주세요.');
      return;
    }
    const pile = pileOf(table, pick.name);
    pile.splice(pile.indexOf(pick.code), 1);
    const place = newPlace(table, pick.code, cell[0], cell[1]);
    table.places.push(place);
    log(table, '장소 「' + nameOf(pick.code) + '」을(를) 무작위로 골라 「' + nameOf(anchor.code) + '」 옆에 놓았어요.');
    spawnFoeAt(table, step.foe, place);
  }

  /* 적 하나를 판 밖(조우 덱 · 버린 더미 · 승점 더미 · 따로 둔 카드)에서 꺼내 그 장소에 놓는다. 장소에 조사자가 하나면 교전(engageIfAlone). 꺼낼 데가 없으면 false. */
  function spawnFoeAt(table, code, place) {
    const zones = [table.enc.deck, table.enc.discard, table.victory, table.aside];
    const zone = zones.find((cards) => cards.includes(code));
    if (!zone) {
      log(table, '알림 — 「' + nameOf(code) + '」을(를) 찾지 못했어요. 손으로 놓아 주세요.');
      return false;
    }
    zone.splice(zone.indexOf(code), 1);
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: false, at: place.uid, engaged: '' };
    table.enemies.push(enemy);
    log(table, '「' + nameOf(code) + '」을(를) 「' + nameOf(place.code) + '」에 놓았어요.');
    engageIfAlone(table, enemy, null);
    return true;
  }

  /* 12-13 커튼콜 「이방인」 뒷면: 그 적을 그 장소로 — 판에 있으면 옮기고, 없으면(쓰러뜨려 버렸으면) 꺼내 놓는다. */
  function stepFoeTo(table, step) {
    /* 12-20 비밀의 이름 「브라운 젠킨을 나하브가 있는 장소로」: 자리가 판의 적 번호면 그 적이 있는 장소(boardPlaceOf). */
    const place = boardPlaceOf(table, [step.place]);
    if (!place) {
      log(table, '알림 — 「' + nameOf(step.place) + '」이(가) 판에 없어요. 「' + nameOf(step.code) + '」은(는) 손으로 옮겨 주세요.');
      return;
    }
    const enemy = table.enemies.find((item) => item.code === step.code);
    const left = placeOf(table, enemy ? enemy.at : (table.leftAt || {})[step.code]);
    if (enemy) {
      moveEnemyTo(table, enemy, place.uid);
    } else {
      spawnFoeAt(table, step.code, place);
    }
    if (step.markLeft) {
      markLeftPlace(table, step, left);
    }
  }

  /* 「떠난 자리 표시 n」: 그 적이 옮기기 전에(판에 없으면 쓰러질 때) 있던 장소에 표시 토큰 n. 모르면 알린다. */
  function markLeftPlace(table, step, left) {
    if (!left) {
      log(table, '알림 — 「' + nameOf(step.code) + '」이(가) 있던 장소를 몰라요. 표시 토큰 ' + step.markLeft + ' 을(를) 손으로 올려 주세요.');
      return;
    }
    left.marks = (left.marks || 0) + step.markLeft;
    log(table, '「' + nameOf(left.code) + '」에 표시 토큰 ' + step.markLeft + ' — 「' + nameOf(step.code) + '」이(가) 떠난 자리.');
  }

  /* 12-13 커튼콜 「깨어나다」 뒷면: 주요목적(주요사건)의 여러 판 가운데 무작위 하나만 남긴다 — 지금 그 판들 중 하나를 보고 있으면 남긴 판을 본다. */
  function stepPickThread(table, step) {
    const deck = table[step.thread];
    const present = step.codes.filter((code) => deck.codes.includes(code));
    if (present.length < 2) {
      return;
    }
    const keep = shuffle(present)[0];
    const current = deck.codes[deck.at];
    const first = deck.codes.findIndex((code) => step.codes.includes(code));
    deck.codes = deck.codes.filter((code) => !step.codes.includes(code));
    deck.codes.splice(first, 0, keep);
    deck.at = step.codes.includes(current) ? first : deck.codes.indexOf(current);
    log(table, (step.thread === 'act' ? '주요목적' : '주요사건') + ' 「' + nameOf(keep) + '」 판 ' + keep.slice(-1) + ' 을(를) 무작위로 남겼어요.');
  }

  /* 혼돈 주머니에 토큰을 n개 더한다(「주머니 최소」와 달리 이미 있어도 더한다). */
  function stepBagAdd(table, step) {
    table.bag.push(...Array.from({ length: step.count }, () => step.token));
  }

  /* 그 특성(영어 — 카드의 traits_en)을 가진 판 위 장소마다 표시 토큰 n. */
  function stepMarkTrait(table, step) {
    const hasTrait = (code) => ((MKH.data.card(code) || {}).traits_en || '').split('.').some((trait) => trait.trim() === step.trait);
    table.places.filter((place) => hasTrait(place.code)).forEach((place) => (place.marks = (place.marks || 0) + step.count));
  }

  /* 일 앞의 조건(js/auto.js STEP_GUARDS)마다 판정 하나. 조건이 없는 일은 늘 한다.
     12-13 망령 「남은 일 해」(엑셀시어 84004 뒷면): 「[플레이 중 <카드>] 」 — 조사자 누군가의 플레이 영역에 그 카드가 있을 때만. */
  const STEP_GUARD_CHECKS = {
    actAt: (table, step) => step.actAt.includes(table.act.at + 1),
    inPlay: (table, step) => seatList(table).some((seat) => seat.play.some((item) => step.inPlay.includes(item.code))),
    firstFlip: (table, step, code) => firstToStage(table, code),
    asideHas: (table, step) =>
      step.asideHas.some((code) => table.aside.includes(code) || (table.piles || []).some((pile) => pile.codes.includes(code))),
  };
  /* code: 뒷면을 넘기는 카드(「[처음 넘김] 」을 볼 때). */
  function stepApplies(table, step, code = '') {
    return Object.keys(STEP_GUARD_CHECKS).every((key) => !step[key] || STEP_GUARD_CHECKS[key](table, step, code));
  }

  /* 더미에서 n장을 그 장소 옆 빈 칸(위 · 아래 · 바깥쪽 옆 · 안쪽 옆 차례)에 공개 전 면으로 놓는다. 빈 칸이 모자라면 남은 카드는 더미에 둔다. */
  function stepPileNear(table, step) {
    const place = table.places.find((item) => item.code === step.code) || table.places.find((item) => sameLocation(item.code, step.code));
    if (!place) {
      return;
    }
    const pile = pileOf(table, step.name);
    cellsNear(table, place)
      .slice(0, step.count)
      .forEach(([row, col]) => {
        const code = pile.shift();
        if (code) {
          table.places.push(newPlace(table, code, row, col));
          log(table, '장소 「' + nameOf(code) + '」을(를) 「' + nameOf(place.code) + '」 옆에 놓았어요.');
        }
      });
  }

  function removePlace(table, place) {
    table.aside.push(liftPlace(table, place).code);
    log(table, '장소 「' + nameOf(place.code) + '」을(를) 판에서 치웠어요.');
  }

  /* 판에서 장소를 들어낸다 — 거기 있던 조사자 · 적은 자리 없음(판 위 띠 「시작 장소」로 다시 세운다). */
  function liftPlace(table, place) {
    table.places = table.places.filter((item) => item !== place);
    seatList(table)
      .filter((seat) => seat.at === place.uid)
      .forEach((seat) => (seat.at = ''));
    table.enemies.filter((enemy) => enemy.at === place.uid).forEach((enemy) => (enemy.at = ''));
    return place;
  }

  /* 조사자를 옮긴다. 교전 중인 적이 따라오고, 공개 전 장소면 공개한다. asAction 이면 행동 1(처음 자리 잡기는 행동이 아니다). */
  function moveSeat(table, seat, placeUid, asAction, withVehicle) {
    const place = placeOf(table, placeUid);
    const riding = !withVehicle && vehicleOf(table, seat);
    if (riding && riding.at !== placeUid) {
      log(table, '알림 — ' + seat.name + '은(는) 「' + nameOf(riding.code) + '」에 타 있어 스스로 움직이지 못해요. 내리거나 탑승물을 옮겨 주세요.');
      return;
    }
    if (asAction && (actBanned(table, seat, '이동') || !oceanTollPaid(table, seat, place))) {
      return;
    }
    if (asAction && seat.at && barrierBetween(table, seat.at, placeUid)) {
      log(
        table,
        '알림 — 「' +
          nameOf(placeOf(table, seat.at).code) +
          '」과(와) 「' +
          nameOf(place.code) +
          '」 사이에 방벽이 있어 이동할 수 없어요. 카드 효과로 넘을 때는 장소 창의 「행동 없이 이동」.',
      );
      return;
    }
    if (asAction && !throughGates(table, seat, placeUid, true)) {
      return;
    }
    const from = seat.at;
    delete seat.pendingMove;
    spendAction(seat, asAction && Boolean(seat.at));
    if (asAction && from) {
      payExtra(table, seat, '이동');
    }
    seat.at = placeUid;
    if (seat.air && (place.flood || 0) < FLOOD_MAX) {
      seat.air.breathed = true;
    }
    table.enemies.filter((enemy) => enemy.engaged === seat.id).forEach((enemy) => (enemy.at = placeUid));
    if (!place.revealed) {
      toggleReveal(table, place);
    }
    log(table, seat.name + ': 「' + nameOf(place.code) + '」(으)로 이동했어요.');
    if (from && from !== placeUid) {
      leaveEffects(table, seat, from);
      enterEffects(table, seat, place, from);
    }
    engageAt(table, placeUid);
  }

  /* 12-17 09:10 「바다 이동 행동 2」(악마의 암초 주요사건): 탑승물 없이 해양 장소에서 해양 장소로 옮기려면 행동을 더 낸다 — 모자라면 막는다. */
  function oceanTollPaid(table, seat, place) {
    const from = placeOf(table, seat.at);
    const toll = currentThreadCodes(table).reduce((most, code) => Math.max(most, MKH.auto.oceanToll(code)), 0);
    if (!toll || !from || !place || vehicleOf(table, seat) || !hasTraitCode(from.code, 'Ocean') || !hasTraitCode(place.code, 'Ocean')) {
      return true;
    }
    if (seat.actions < toll + 1) {
      log(table, '알림 — 탑승물 없이 해양에서 해양으로 가려면 행동 ' + (toll + 1) + '이(가) 들어요(남은 행동 ' + seat.actions + ').');
      return false;
    }
    seat.actions -= toll;
    autoLog(table, seat.name + ': 탑승물 없이 해양 → 해양 — 행동 ' + toll + '을(를) 더 냈어요.');
    return true;
  }

  /* 기록에는 구문 줄의 일 부분을 그대로 적는다(「들어오면: 공포 +1」 → 「공포 +1」). */
  const ENTER_PREFIX = '들어오면: ';

  /* 장소의 「들어오면: …」 줄(다락방의 공포 1 같은 강제 효과)을 들어온 조사자에게 건다. */
  function enterEffects(table, seat, place, from = '') {
    checkObjective(table, { entered: place.code });
    const effects = MKH.auto.onEnter(place.code);
    if (!effects.length || !autoOn(table)) {
      return;
    }
    if (effects.some((effect) => effect.op === 'unknown') || (table.test && hasTestEffect(effects))) {
      log(table, '알림 — 「' + nameOf(place.code) + '」에 들어온 강제 효과를 손으로 해 주세요(장소를 눌러 글을 봐요).');
      return;
    }
    const kept = table.event;
    table.event = { what: '들어옴', seat: seat.id, place: place.uid, from, to: place.uid };
    runEffects(table, seat, { code: place.code, place: place.uid }, effects);
    table.event = kept;
    if (!kept) {
      delete table.event;
    }
    const words = MKH.auto
      .linesOf('cards', place.code)
      .filter((line) => line.startsWith(ENTER_PREFIX))
      .map((line) => line.slice(ENTER_PREFIX.length));
    words.forEach((word) => autoLog(table, seat.name + ': 「' + nameOf(place.code) + '」에 들어온 뒤 — ' + word));
  }

  /* 12-19: 인쇄된 체력이 「*」(자료에 음수 — 실레누스 「전체 체력 조사자당 8」)이면 0 으로 치고 구문 「체력 조사자마다」만 쓴다. */
  function enemyHealth(table, card, enemy) {
    const players = Math.max(1, table.order.length);
    const bonus = enemy ? enemyBonus(table, enemy).health : 0;
    const printed = enemy ? foePrinted(table, enemy, 'health') : Math.max(0, card.health || 0);
    const mutated = enemy ? (enemy.mutations || 0) * MKH.auto.perMutation(card.code, 'mutationHealth') : 0;
    return printed * (card.health_per_investigator ? players : 1) + MKH.auto.perInvestigator(card.code, 'healthPer', players) + bonus + mutated;
  }

  /* 12-17 05:16 팀원 제보(지하 세계의 포식자 주요사건 2a 「모든 적은 +1 전투와 +1 회피」): 판의 카드가 적에게 늘 붙여 주는 수치(구문 「적 보정( 여기): …」).
     주요사건 · 주요목적은 지금 장(뒤집지 않은 것), 장소는 공개한 것(「여기」 = 그 장소의 적), 장소에 부착된 카드는 부착된 장소의 적, 위협 영역 카드는 모든 적. */
  /* 12-19 포식자의 부름: 이 적에 붙은 카드의 「적 보정 붙은: …」은 이 적에만(피해 · 공포도 — enemyStrike). 붙은 줄은 다른 자리에서는 안 센다. */
  function enemyBonus(table, enemy, seat) {
    const sum = { fight: 0, evade: 0, health: 0, damage: 0, horror: 0 };
    const add = (code, at, host = false) =>
      MKH.auto.enemyMods(code).forEach((mod) => {
        const fits = mod.host ? host : !host && (!mod.here || at === enemy.at) && (!mod.trait || hasTraitCode(enemy.code, mod.trait));
        if (fits) {
          Object.keys(sum).forEach((key) => (sum[key] += mod[key] || 0));
        }
      });
    (enemy.attached || []).forEach((card) => add(card.code, enemy.at, true));
    ['agenda', 'act'].forEach((name) => {
      const deck = table[name];
      if (deck && deck.codes && !deck.done) {
        add(deck.codes[deck.at], '');
      }
    });
    table.places.forEach((place) => {
      if (place.revealed) {
        add(place.code, place.uid);
      }
      (place.attach || []).forEach((item) => add(item.code || item, place.uid));
    });
    seatList(table).forEach((seat) => (seat.threat || []).forEach((item) => add(item.code || item, '')));
    /* 12-20 손으로 건 보정(적 창 「수치 보정」). */
    const always = alwaysForFoe(table, enemy, seat);
    Object.keys(sum).forEach((key) => (sum[key] += ((enemy.mods || {})[key] || 0) + markBonus(enemy, key) + alwaysSum(table, always, key, seat)));
    return sum;
  }

  /* 12-09 「회합」을 끝까지 돌려 보니 피해가 체력에 닿아도 「쓰러뜨림」을 따로 눌러야 했다 — 판정으로 넣은 피해가 체력을 채우면 바로 쓰러뜨린다.
     체력이 적히지 않은 적(0)과 손으로 고친 피해는 그대로 둔다(손으로 「쓰러뜨림」). */
  function defeatIfDead(table, enemy) {
    const health = enemyHealth(table, MKH.data.card(enemy.code) || {}, enemy);
    if (health > 0 && enemy.damage >= health && !swarmTakes(table, enemy, health) && !undying(table, enemy)) {
      defeatEnemy(table, enemy.uid);
    }
  }

  /* 12-13 커튼콜 「이방인」 b 「창백한 가면을 쓴 남자가 떠난 장소에 공포 1」: 판에서 내려간 적이 마지막으로 있던 장소를 카드 번호마다 기억한다(table.leftAt). */
  function rememberSpot(table, enemy) {
    if (enemy && enemy.at) {
      table.leftAt = Object.assign({}, table.leftAt, { [enemy.code]: enemy.at });
    }
  }

  /* 12-15 15:19 망령 「조우 몬스터 카드는 맵에서 드래그 해서 버린더미로 왜 못 보내」: 판의 적을 조우 버린 더미로(쓰러뜨림이 아니라 승점 없이).
     그 적이 공개한 줄에도 있으면 줄에서 뺀다. */
  function discardEnemy(table, uid) {
    const enemy = table.enemies.find((item) => item.uid === uid);
    if (!enemy) {
      return;
    }
    rememberSpot(table, enemy);
    shedAttached(table, enemy);
    shedSwarm(table, enemy);
    table.enemies = table.enemies.filter((item) => item !== enemy);
    table.enc.discard.push(enemy.code);
    const shownAt = shownList(table).findIndex((item) => !item.held && item.code === enemy.code);
    if (shownAt >= 0) {
      table.enc.shown = shownList(table).filter((item, at) => at !== shownAt);
    }
    moveLog(table, '「' + nameOf(enemy.code) + '」을(를) 판에서 조우 버린 더미로 보냈어요.', enemy.code);
  }

  /* 15:19 「조우덱에서 버린 더미로 드래그 했는데 왜 맵으로 배치되고」: 공개한 줄의 적을 버린 더미에 놓으면 판에 놓인 그 적(같은 번호의 마지막)도 버린 더미로.
     적이 아니면 전처럼 줄에서 치우기만. */
  function shownToDiscard(table, index) {
    const item = shownList(table)[index];
    const enemy = item && !item.held && table.enemies.filter((other) => other.code === item.code).pop();
    if (enemy) {
      discardEnemy(table, enemy.uid);
    } else {
      dismissShown(table, index);
    }
  }

  function defeatEnemy(table, uid) {
    const index = table.enemies.findIndex((enemy) => enemy.uid === uid);
    if (index < 0 || defeatInstead(table, table.enemies[index])) {
      return;
    }
    const [enemy] = table.enemies.splice(index, 1);
    rememberSpot(table, enemy);
    table.lastDefeated = enemy.code;
    defeatHappened(table, enemy);
    attachedDefeat(table, enemy);
    shedAttached(table, enemy);
    shedSwarm(table, enemy);
    const card = MKH.data.card(enemy.code) || { name: enemy.code };
    (card.victory || enemy.body ? table.victory : table.enc.discard).push(enemy.code);
    log(table, '「' + card.name + '」을(를) 쓰러뜨렸어요.' + (card.victory ? ' 승점 ' + card.victory + '.' : ''));
    MKH.auto.defeatNotes(enemy.code).forEach((text) => log(table, '알림 — 「' + card.name + '」: ' + text));
    /* 12-20 땅끝 「이 적을 쓰러뜨릴 때」(설원을 가르는 괴형체): 판정한 조사자(없으면 교전했던 · 차례인 조사자)에게. */
    const killer = table.seats[(table.test && table.test.seat) || enemy.engaged || table.active];
    if (killer && autoOn(table)) {
      /* 12-20: 판을 떠난 뒤라 「이 카드 장소」는 쓰러진 자리(place)로 센다(염소 새끼 「이 장소의 조사자마다 공포 1」). */
      runForced(table, killer, { code: enemy.code, uid: enemy.uid, place: enemy.at, doom: enemy.doom || 0 }, '쓰러뜨리면');
    }
    alarmOnDefeat(table, enemy);
    if (enemy.body) {
      enemyLocationDown(table, enemy);
    }
    /* 12-17 09:27 「쓰러지면 뒤집기」: 다른 면(back_link)의 글을 모두에게 창으로 보여 준다 — 그 글의 일은 사람이. */
    if (card.back_link && MKH.auto.flipOnDefeat(enemy.code)) {
      table.backShow = { code: card.back_link, from: enemy.code, stamp: Date.now() + ':' + Math.random().toString(36).slice(2, 6) };
      log(table, '알림 — 「' + card.name + '」을(를) 뒤집었어요. 다른 면 「' + nameOf(card.back_link) + '」의 글대로 해 주세요.');
    }
    checkObjective(table, { defeated: enemy.code });
  }

  /* ── 조각 075_factions.js — 세력 주요사건 덱(외부 신들의 전쟁) · 전쟁 키워드 · 거점 · 늘 비용 깎기 ── */
  /* 12-19 망령 「계속 해」(대규모 플레이 주요사건 9장 — 외부 신들의 전쟁 86002 ~ 86010): 세력(초록 · 파랑 · 빨강)마다 주요사건 덱이 따로 있다.
     첫 세력 덱이 탁자의 주요사건 칸(table.agenda), 나머지는 table.agenda2 · agenda3 … (같은 꼴 — 칸 · 넘기기 · 되돌리기를 같이 쓴다).
     table.tracks = [{ deck, name, final }](세력 차례). 신화 단계에는 덱마다 파멸 1(결계가 있으면 그만큼 막고 결계를 치운다), 한도는 덱마다 따로 —
     판의 다른 카드 파멸은 어느 덱에도 세지 않는다(시나리오 안내 「While there are three agendas in play, doom on player cards does not contribute」).
     넘기면(싱글 그룹 모드) 한도만큼 치우고 남은 파멸은 같은 세력의 다음 장으로. 세력의 마지막 장을 넘기면 다른 덱 · 주요사건 · 주요목적을 모두 빼고
     따로 둔 그 세력의 마지막 주요사건(final)을 탁자의 주요사건으로 — 남은 파멸을 얹는다. 뒷면의 나머지 글(카드 찾아 빼기 · 적 출현)은 뒷면 창대로 손으로. */
  function stepAgendaTrack(table, step) {
    const tracks = table.tracks || [];
    const deck = tracks.length ? 'agenda' + (tracks.length + 1) : 'agenda';
    table[deck] = { codes: step.codes, at: 0, doom: 0 };
    table.tracks = tracks.concat({ deck, name: step.name, final: step.final });
    table.aside = table.aside.filter((code) => !step.codes.includes(code));
    log(table, '주요사건 — ' + step.name + ' 세력 덱(' + step.codes.length + '장)을 놓았어요.');
  }

  function agendaDecks(table) {
    return (table.tracks || [{ deck: 'agenda' }]).map((track) => track.deck);
  }

  function trackOf(table, deckName) {
    return (table.tracks || []).find((track) => track.deck === deckName) || null;
  }

  function isAgendaDeck(deckName) {
    return /^agenda\d*$/.test(deckName);
  }

  function threadWord(deckName) {
    return isAgendaDeck(deckName) ? '주요사건' : '주요목적';
  }

  /* 주요사건 덱에 파멸 n — 결계(deck.wards)가 있으면 그만큼 막고 막은 만큼 결계를 치운다. 올린 수를 돌려준다. */
  function placeDoom(table, deckName, count) {
    const deck = table[deckName];
    const blocked = Math.min(deck.wards || 0, count);
    deck.wards = (deck.wards || 0) - blocked;
    deck.doom += count - blocked;
    if (blocked) {
      log(table, '「' + nameOf(deck.codes[deck.at]) + '」의 결계가 파멸 ' + blocked + '을(를) 막았어요.');
    }
    return count - blocked;
  }

  function mythosDoom(table) {
    if (!table.tracks) {
      if (insteadOfDoom(table, 1, false)) {
        return;
      }
      table.agenda.doom += 1;
      log(table, '신화 단계: 주요사건에 파멸 1 을 놓았어요. 조사자마다 조우 카드를 뽑아 주세요.');
      if (!table.holdAgenda) {
        tellDoomFull(table, 'agenda', true);
      }
      return;
    }
    const placed = table.tracks.map((track) => track.name + ' ' + placeDoom(table, track.deck, 1));
    log(table, '신화 단계: 세력 차례대로 주요사건마다 파멸 1(' + placed.join(' · ') + '). 조사자마다 조우 카드를 뽑아 주세요.');
    /* 한 갈래가 마지막 장을 넘기면 갈래가 모두 걷히니, 그 뒤의 갈래는 보지 않는다. */
    table.tracks.slice().forEach((track) => {
      if (table.tracks) {
        tellDoomFull(table, track.deck);
      }
    });
  }

  /* 세력 덱을 넘길 때(advance 가 부른다): 한도만큼 치우고 남은 것은 다음 장으로. 마지막 장이면 마지막 주요사건으로 모은다. true = 여기서 다 했다. */
  function advanceTrack(table, deckName) {
    const track = trackOf(table, deckName);
    if (!track) {
      return false;
    }
    const deck = table[deckName];
    const code = deck.codes[deck.at];
    const excess = Math.max(0, deck.doom - doomLimit(table, code, deckName));
    markFlipShow(table, code, deckName);
    if (deck.at < deck.codes.length - 1) {
      deck.at += 1;
      deck.doom = excess;
      deck.res = 0;
      delete deck.limitBy;
      log(table, track.name + ' 주요사건이 「' + nameOf(deck.codes[deck.at]) + '」(으)로 넘어갔어요(남은 파멸 ' + excess + ' 옮김).');
      enterBack(table, code);
      flipEffects(table, code);
      return true;
    }
    finishTracks(table, track, excess);
    enterBack(table, code);
    flipEffects(table, code);
    return true;
  }

  function finishTracks(table, track, excess) {
    agendaDecks(table)
      .filter((deck) => deck !== 'agenda')
      .forEach((deck) => delete table[deck]);
    delete table.tracks;
    if (!takeAside(table, track.final)) {
      takeFromPiles(table, track.final);
    }
    table.agenda = { codes: [track.final], at: 0, doom: excess };
    table.act = { codes: [], at: 0 };
    if (table.flipShow) {
      table.flipShow.deck = 'agenda';
    }
    log(
      table,
      track.name +
        ' 세력이 마지막 장을 넘겼어요 — 다른 주요사건 · 주요목적을 빼고 「' +
        nameOf(track.final) +
        '」을(를) 주요사건으로 놓았어요(파멸 ' +
        excess +
        '). 뒷면 글의 나머지(카드 찾아 빼기 · 출현)는 뒷면 창대로 해 주세요.',
    );
  }

  /* 주요사건 칸의 결계 − +. */
  function changeWards(table, deckName, by) {
    const deck = table[deckName];
    deck.wards = Math.max(0, (deck.wards || 0) + by);
  }

  /* ── 전쟁(Warring): 적 단계의 사냥꾼 이동 때 준비되고 교전하지 않은 전쟁 적은 다른 세력의 가장 가까운 전쟁 적 쪽으로 한 걸음(세력 차례),
     공격 때 같은 장소의 다른 세력 전쟁 적 가운데 남은 체력이 가장 적은 적을 피해 + 공포 만큼 친다. 쓰러뜨리면 그 세력의 주요사건에 파멸 1.
     같은 거리 · 같은 체력이 여럿이면 대표 조사자가 고르므로 알림만(「확실할 때만」). */
  function enemyFaction(enemy) {
    return MKH.auto.faction(enemy.code);
  }

  /* 지금 주요사건이 「세력 사냥꾼: X」면 그 세력 적은 냉담 · 전쟁을 잃고 사냥꾼을 얻는다(마지막 주요사건 3장). */
  const HUNT_SWAP = { 사냥꾼: true, 냉담: false, 전쟁: false };

  function enemyKeyword(table, code, word) {
    const hunts = MKH.auto.factionHunts(table.agenda.codes[table.agenda.at] || '');
    if (word in HUNT_SWAP && hunts.includes(MKH.auto.faction(code))) {
      return HUNT_SWAP[word];
    }
    return MKH.auto.hasKeyword(code, word) || threadKeyword(table, code, word);
  }

  function factionOrder(table) {
    return (table.tracks || []).map((track) => track.name);
  }

  function warriors(table) {
    const order = factionOrder(table);
    return table.enemies
      .filter((enemy) => enemy.at && enemyFaction(enemy) && enemyKeyword(table, enemy.code, KEYWORD_WARRING))
      .sort((one, two) => order.indexOf(enemyFaction(one)) - order.indexOf(enemyFaction(two)));
  }

  function warringMoves(table) {
    const all = warriors(table);
    all
      .filter((enemy) => !enemy.exhausted && !table.seats[enemy.engaged])
      .forEach((enemy) => {
        const foes = all.filter((other) => enemyFaction(other) !== enemyFaction(enemy));
        const here = placeOf(table, enemy.at);
        if (!foes.length || !here || foes.some((other) => other.at === enemy.at)) {
          return;
        }
        const steps = stepsToward(
          table,
          here,
          foes.map((other) => other.at),
        );
        if (steps.length === 1) {
          enemy.at = steps[0].uid;
          autoLog(table, '전쟁 「' + nameOf(enemy.code) + '」이(가) 다른 세력 적 쪽으로 「' + nameOf(steps[0].code) + '」에 갔어요.');
        } else if (steps.length > 1) {
          log(table, '알림 — 전쟁 「' + nameOf(enemy.code) + '」: 갈 길이 여럿이에요. 대표 조사자가 골라 손으로 옮겨 주세요.');
        }
      });
  }

  function healthLeft(table, enemy) {
    return enemyHealth(table, MKH.data.card(enemy.code) || {}, enemy) - enemy.damage;
  }

  /* 규칙 「교전하지 않은 전쟁 적마다」 — 준비 여부는 따지지 않고, 이 공격으로는 소진하지 않는다. */
  function warringAttacks(table) {
    warriors(table)
      .filter((enemy) => !table.seats[enemy.engaged])
      .forEach((enemy) => {
        const foes = warriors(table).filter((other) => other.at === enemy.at && enemyFaction(other) !== enemyFaction(enemy));
        if (!foes.length || !table.enemies.includes(enemy)) {
          return;
        }
        const least = Math.min(...foes.map((other) => healthLeft(table, other)));
        const weakest = foes.filter((other) => healthLeft(table, other) === least);
        if (weakest.length > 1) {
          log(
            table,
            '알림 — 전쟁 「' + nameOf(enemy.code) + '」: 칠 적(남은 체력 ' + least + ')이 여럿이에요. 대표 조사자가 골라 손으로 처리해 주세요.',
          );
          return;
        }
        warStrike(table, enemy, weakest[0]);
      });
  }

  function warStrike(table, enemy, target) {
    runForced(table, null, { code: enemy.code, uid: enemy.uid }, '공격할 때');
    const strike = enemyStrike(table, enemy);
    const hit = strike.damage + strike.horror;
    target.damage += hit;
    autoLog(table, '전쟁 「' + nameOf(enemy.code) + '」이(가) 「' + nameOf(target.code) + '」에게 ' + hit + ' 피해를 줬어요.');
    const before = table.enemies.length;
    defeatIfDead(table, target);
    const track = (table.tracks || []).find((item) => item.name === enemyFaction(enemy));
    if (table.enemies.length < before && track) {
      placeDoom(table, track.deck, 1);
      autoLog(table, '「' + nameOf(target.code) + '」을(를) 쓰러뜨려 ' + track.name + ' 주요사건에 파멸 1.');
      tellDoomFull(table, track.deck);
    }
  }

  /* ── 거점(프로페시아 프로파나 08045): 들어올 때 고른 공개된 장소(item.locus). 고르기는 판 위 띠(table.locusAsk → room/table.js openLocusAsk). ── */
  function effectPickLocus(table, seat, item) {
    const places = table.places.filter((place) => place.revealed);
    if (!item.uid || !places.length) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 거점으로 고를 공개된 장소가 없어요.');
      return;
    }
    table.locusAsk = (table.locusAsk || [])
      .filter((ask) => ask.uid !== item.uid)
      .concat({ seat: seat.id, uid: item.uid, code: item.code, places: places.map((place) => place.uid) });
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 거점으로 삼을 공개된 장소를 판에서 골라 주세요(판 위 띠).');
  }

  function locusAskDone(table, uid, placeUid) {
    const ask = (table.locusAsk || []).find((item) => item.uid === uid);
    table.locusAsk = (table.locusAsk || []).filter((item) => item.uid !== uid);
    if (!table.locusAsk.length) {
      delete table.locusAsk;
    }
    const seat = ask && table.seats[ask.seat];
    const item = seat && seat.play.find((card) => card.uid === uid);
    const place = placeOf(table, placeUid);
    if (item && place) {
      item.locus = place.uid;
      log(table, seat.name + ': 「' + nameOf(item.code) + '」의 거점은 「' + nameOf(place.code) + '」이에요.');
    }
  }

  function effectMoveLocus(table, seat, item) {
    const place = placeOf(table, item.locus);
    if (!place) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 거점을 아직 고르지 않았어요.');
      return;
    }
    walkSeat(table, seat, place.uid);
  }

  /* 거점 밖에 있을 때 붙는 능력치(seatStat). */
  function locusMod(seat, key) {
    return seat.play
      .filter((item) => item.locus && seat.at && seat.at !== item.locus)
      .flatMap((item) => MKH.auto.locusStats(item.code))
      .filter((line) => line.stat === key)
      .reduce((sum, line) => sum + line.by, 0);
  }

  /* ── 늘 비용 깎기(명민한 거래 수완 · 아컴 동부 · 골동품 상점 · 포부르 마리니): 플레이 영역의 카드, 또는 지금 장소(「여기」)의 줄. ── */
  function standingCut(table, seat, code) {
    const here = placeOf(table, seat.at);
    const mine = seatCodes(seat).flatMap((owned) =>
      MKH.auto.standingCuts(owned).filter((cut) => !cut.here && !(cut.once && (seat.firstCuts || {})[owned] === table.round)),
    );
    const place = here ? MKH.auto.standingCuts(here.code).filter((cut) => cut.here) : [];
    return mine
      .concat(place)
      .filter((cut) => cutFits(cut, code))
      .reduce((sum, cut) => sum + cut.by, selfCut(table, seat, code) - ruleCost(table, seat, code));
  }

  /* 의례복: 라운드의 첫 그 카드에만 깎는다 — 쓴 라운드를 적어 둔다(seat.firstCuts). playCard 가 낼 때마다 부른다. */
  function markFirstCuts(table, seat, code) {
    seatCodes(seat)
      .filter((owned) => MKH.auto.standingCuts(owned).some((cut) => cut.once && cutFits(cut, code)))
      .forEach((owned) => (seat.firstCuts = Object.assign({}, seat.firstCuts, { [owned]: table.round })));
  }

  /* 폭넓은 연구 · 스틱스의 눈: 그 수만큼 제 비용을 깎는다(낼 카드는 아직 손에 있다). */
  const SELF_CUTS = {
    '손의 다른 카드': (table, seat) => seat.hand.length - 1,
    '주머니 저주': (table) => table.bag.filter((token) => token === 'curse').length,
  };

  function selfCut(table, seat, code) {
    return MKH.auto.selfCuts(code).reduce((sum, line) => sum + Math.max(0, SELF_CUTS[line.per](table, seat)), 0);
  }

  /* 그 카드를 남의 플레이 영역에 낼 수 있으면 같은 장소의 다른 조사자들, 아니면 빈 목록. */
  function othersToPlayFor(table, seat, code) {
    const lets = seatCodes(seat).flatMap((owned) => MKH.auto.playsForOther(owned));
    if (!lets.some((rule) => cutFits(rule, code))) {
      return [];
    }
    return standingSeats(table).filter((other) => other.id !== seat.id && other.at && other.at === seat.at);
  }

  /* 내 카드로 내고(비용 · 행동은 나), 그 자산을 그 조사자의 플레이 영역으로 옮긴다. */
  function playForOther(table, seat, handIndex, pay, otherId) {
    const other = table.seats[otherId];
    const before = seat.play.length;
    playCard(table, seat, handIndex, pay);
    if (!other || seat.play.length <= before) {
      return;
    }
    const [item] = seat.play.splice(before, 1);
    other.play.push(item);
    log(table, '「' + nameOf(item.code) + '」을(를) ' + other.name + '의 플레이 영역에 냈어요.');
  }

  /* 정신분석: 덱 검색 창에서 고르지 않고 치유하거나(대신) 뽑은 뒤 치유(뒤). */
  function searchHeal(table, seat, count) {
    const healed = Math.min(seat.horror, count);
    seat.horror -= healed;
    log(table, seat.name + ': 공포 ' + healed + '을(를) 치유했어요.');
  }

  /* ── 12-19 망령 「아직 손으로 하는 것 … 작업」: 뒷면의 「처음 넘어간 주요사건이면」 · 세력 파멸 · 플레이어 카드 파멸 ── */
  /* 넘긴 카드가 세력 덱의 몇 번째 장인지 보고, 다른 세력 덱이 아직 그 장을 넘기지 않았으면 처음(넘긴 덱은 이미 다음 장에 있다). */
  function firstToStage(table, code) {
    const decks = agendaDecks(table).filter((deckName) => table[deckName]);
    const own = decks.find((deckName) => table[deckName].codes.includes(code));
    if (!own) {
      return false;
    }
    const stage = table[own].codes.indexOf(code);
    return decks.filter((deckName) => deckName !== own).every((deckName) => table[deckName].at <= stage);
  }
  function factionDoom(table, name, by, code) {
    const track = (table.tracks || []).find((item) => item.name === name);
    if (!track) {
      log(table, '알림 — 「' + nameOf(code) + '」: ' + (name || '세력') + ' 주요사건 덱이 없어요. 파멸 ' + by + '은(는) 손으로 놓아 주세요.');
      return;
    }
    const placed = placeDoom(table, track.deck, by);
    autoLog(table, '「' + nameOf(code) + '」 — ' + track.name + ' 주요사건에 파멸 ' + placed + '.');
    tellDoomFull(table, track.deck);
  }
  function effectFactionDoom(table, seat, item, effect) {
    factionDoom(table, effect.name || MKH.auto.faction(item.code), effect.by, item.code);
  }
  /* 허무주의 별지기 · 낙원의 광신자 · 무리의 사도: 라운드 끝에 다른 세력 적이 판에 없으면 제 세력에 파멸. */
  function effectFactionDoomAlone(table, seat, item, effect) {
    const mine = MKH.auto.faction(item.code);
    if (!table.enemies.some((enemy) => enemyFaction(enemy) && enemyFaction(enemy) !== mine)) {
      factionDoom(table, mine, effect.by, item.code);
    }
  }
  /* 잠든 사이에: 판에 적이 가장 많은 세력마다(동률이면 모두) 파멸. */
  function effectFactionDoomMost(table, seat, item, effect) {
    const counts = factionOrder(table).map((name) => [name, table.enemies.filter((enemy) => enemyFaction(enemy) === name).length]);
    const most = Math.max(0, ...counts.map(([, count]) => count));
    counts.filter(([, count]) => most && count === most).forEach(([name]) => factionDoom(table, name, effect.by, item.code));
  }
  function playerDoom(table) {
    return seatList(table)
      .flatMap((seat) => seat.play)
      .filter((item) => MKH.auto.usesLabel(item.code) === '파멸')
      .reduce((sum, item) => sum + (item.tokens || 0), 0);
  }
  /* 고친 뒤 플레이어 카드의 파멸이 늘었고 지금 주요목적이 「강제 플레이어 카드 파멸: 주요사건에도」면, 늘어난 만큼 판 위 띠로 묻는다(table.doomAsk). */
  function playerDoomPlaced(before, after) {
    const act = after.act.codes[after.act.at];
    if (!before || !after.tracks || !autoOn(after) || !MKH.auto.doomEcho(act)) {
      return;
    }
    const grew = playerDoom(after) - playerDoom(before);
    if (grew > 0) {
      after.doomAsk = (after.doomAsk || 0) + grew;
      log(after, '「' + nameOf(act) + '」 — 플레이어 카드에 파멸 ' + grew + '이(가) 놓여 주요사건에도 놓아요. 판 위 띠에서 덱을 골라 주세요.');
    }
  }
  function doomAskPut(table, deckName) {
    if (!table.doomAsk || !trackOf(table, deckName)) {
      return;
    }
    table.doomAsk -= 1;
    if (!table.doomAsk) {
      delete table.doomAsk;
    }
    const placed = placeDoom(table, deckName, 1);
    log(table, trackOf(table, deckName).name + ' 주요사건에 파멸 ' + placed + '(플레이어 카드의 파멸).');
    tellDoomFull(table, deckName);
  }
  /* 의식터 「조우 카드를 뽑고: 그 세력 주요사건에 결계 1」. */
  function effectWardAdd(table, seat, item, effect) {
    const track = (table.tracks || []).find((one) => one.name === effect.name);
    if (!track) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: ' + effect.name + ' 주요사건 덱이 없어요.');
      return;
    }
    changeWards(table, track.deck, effect.by);
    log(table, '「' + nameOf(item.code) + '」 — ' + track.name + ' 주요사건에 결계 ' + effect.by + '(결계 ' + table[track.deck].wards + ').');
  }
  /* ── 조각 076_mutations.js — 변이(적 위의 자원) · 올린 카드를 무리 카드로 · 기호 토큰의 일 ── */
  /* 12-19 13:10 망령 「그 외에도 손으로 남은거 검토 하란 뜻이야」(외부 신들의 전쟁): 변이 = 적 위에 놓인 자원(enemy.mutations, 적 창의 − + 로도 고친다).
     놓을 때 판에 「변이 더: n」 적(사악한 무리 어미)이 있으면 n 을 더 놓는다. 수치는 「체력 변이마다: +n」 · 「피해 변이마다: +n」(enemyHealth · enemyStrike). */
  function addMutations(table, enemy, count) {
    const extra = count > 0 ? table.enemies.reduce((sum, other) => sum + MKH.auto.mutationExtra(other.code), 0) : 0;
    const before = enemy.mutations || 0;
    enemy.mutations = Math.max(0, before + count + extra);
    if (enemy.mutations !== before) {
      log(table, '변이 — 「' + nameOf(enemy.code) + '」 ' + before + ' → ' + enemy.mutations + (extra ? '(변이 더 +' + extra + ')' : '') + '.');
    }
  }

  /* 적이 한 번 공격할 때의 피해 · 공포(인쇄 수치 + 변이마다 더하는 피해 + 붙은 카드 · 보정). */
  function enemyStrike(table, enemy) {
    const card = MKH.data.card(enemy.code) || {};
    const fromMutations = (enemy.mutations || 0) * MKH.auto.perMutation(enemy.code, 'mutationDamage');
    const bonus = enemyBonus(table, enemy);
    return { damage: (card.enemy_damage || 0) + fromMutations + bonus.damage, horror: (card.enemy_horror || 0) + bonus.horror };
  }

  function itemEnemy(table, item) {
    return table.enemies.find((enemy) => enemy.uid === item.uid);
  }

  /* 「변이 ±n」: 이 카드(적)에. */
  function effectMutate(table, seat, item, effect) {
    const enemy = itemEnemy(table, item);
    if (enemy) {
      addMutations(table, enemy, effect.by);
    }
  }

  /* 후보 적 가운데 조사자에게서 가장 가까운 것들(같은 거리면 모두 — 부르는 쪽이 첫 적을 쓰고 알린다). */
  function nearestEnemies(table, seat, pool) {
    const here = seat && placeOf(table, seat.at);
    const far = here ? distancesFrom(table, [here]) : new Map();
    const reach = (enemy) => (far.has(enemy.at) ? far.get(enemy.at) : Infinity);
    const best = Math.min(...pool.map(reach));
    return pool.filter((enemy) => reach(enemy) === best);
  }

  /* 「변이 +n 가장 가까운|모든 <영어 특성>」: 조사자에게서 가장 가까운(같은 거리가 여럿이면 첫 적에 넣고 알림) · 판의 모든 그 특성 적에. */
  function effectMutateTrait(table, seat, item, effect) {
    const pool = table.enemies.filter((enemy) => hasTraitCode(enemy.code, effect.trait));
    if (!pool.length) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: ' + MKH.data.traitName(effect.trait) + ' 적이 판에 없어 변이를 놓지 않았어요.');
      return;
    }
    if (!effect.nearest) {
      pool.forEach((enemy) => addMutations(table, enemy, effect.count));
      return;
    }
    const near = nearestEnemies(table, seat, pool);
    addMutations(table, near[0], effect.count);
    if (near.length > 1) {
      log(table, '알림 — 가장 가까운 ' + MKH.data.traitName(effect.trait) + ' 적이 여럿이에요. 다른 적이면 적 창의 변이 − + 로 옮겨 주세요.');
    }
  }

  /* 「같은 장소 특성 적 변이 +n <영어 특성>」: 이 적과 같은 장소의 그 특성 적마다(자기도). */
  function effectMutateHere(table, seat, item, effect) {
    const self = itemEnemy(table, item);
    if (self) {
      table.enemies
        .filter((enemy) => enemy.at === self.at && hasTraitCode(enemy.code, effect.trait))
        .forEach((enemy) => addMutations(table, enemy, effect.count));
    }
  }

  /* 「같은 장소 조사자마다 피해 변이만큼」: 이 적 위의 변이 수만큼 같은 장소의 조사자마다 피해. */
  function effectHitHereByMutations(table, seat, item) {
    const self = itemEnemy(table, item);
    const count = self ? self.mutations || 0 : 0;
    if (!count) {
      return;
    }
    standingSeats(table)
      .filter((other) => other.at && other.at === self.at)
      .forEach((other) => {
        other.damage += count;
        log(table, other.name + ': 「' + nameOf(self.code) + '」의 변이 ' + count + '만큼 피해 ' + count + '.');
      });
  }

  /* 「변이 n 이상이면 m 덜고 세력 파멸 +k」(낙원의 인도자). */
  function effectMutationCash(table, seat, item, effect) {
    const self = itemEnemy(table, item);
    if (!self || (self.mutations || 0) < effect.at) {
      return;
    }
    self.mutations -= effect.take;
    log(table, '변이 — 「' + nameOf(self.code) + '」에서 ' + effect.take + '을(를) 덜었어요(남은 ' + self.mutations + ').');
    factionDoom(table, MKH.auto.faction(self.code), effect.doom, self.code);
  }

  /* ── 기호 토큰의 일(구문 「토큰 실패|공개 앞|뒤 <토큰>: 일 …」) ──
     실패는 「실패 효과 받기」 때(takeFailEffects), 공개는 판정 중에 뽑은 그 자리에서(drawToken). 하는 사람은 판정하는 조사자, 카드는 참조 카드. */
  function tokenDoRules(table, when, tokens) {
    const side = ['hard', 'expert'].includes(table.difficulty) ? 'back' : 'front';
    return tokens.flatMap((token) => MKH.auto.tokenDos(table.ref, side, token, when));
  }

  function runTokenDos(table, when, tokens, margin = 0) {
    const seat = table.test && table.seats[table.test.seat];
    if (!seat || !autoOn(table)) {
      return;
    }
    const live = tokens.filter((token) => !tokenMuted(table, token));
    tokenDoRules(table, when, live).forEach((rule) => doTokenRule(table, seat, rule, TOKEN_WHEN_WORDS[when] || '', margin));
  }

  const TOKEN_WHEN_WORDS = { 실패: '판정에 실패해 ', 성공: '판정에 성공해 ' };

  /* 기호 토큰의 일을 하는 「이 카드」 = 참조 카드. 자리는 판정하는 조사자의 장소 — 「이 장소 …」 · 「여기 …」가 내 장소로 읽힌다. */
  function tokenItem(table, seat, margin = 0) {
    return { code: table.ref, place: seat.at, margin };
  }

  function doTokenRule(table, seat, rule, words, margin) {
    autoLog(table, seat.name + ': ' + (MKH.text.ICONS[rule.token] || rule.token) + ' 토큰 — ' + words + '참조 카드의 일.');
    runEffects(table, seat, tokenItem(table, seat, margin), rule.effects);
  }

  /* 「버린 더미 맨 위 특성 <영어 특성> 뽑기」: 조우 버린 더미에서 맨 위의 그 특성 카드를 뽑는다 — 판정 중이면 판정을 끝낸 뒤에(drawAfterTest). */
  function effectDrawDiscardTrait(table, seat, item, effect) {
    if (table.test) {
      table.test.drawAfter = { seat: seat.id, trait: effect.trait };
      return;
    }
    drawDiscardTrait(table, seat, effect.trait);
  }

  function drawDiscardTrait(table, seat, trait) {
    const index = table.enc.discard.map((code) => hasTraitCode(code, trait)).lastIndexOf(true);
    if (index < 0) {
      log(table, '알림 — 조우 버린 더미에 ' + MKH.data.traitName(trait) + ' 카드가 없어요.');
      return;
    }
    const [code] = table.enc.discard.splice(index, 1);
    table.enc.deck.unshift(code);
    autoLog(table, seat.name + ': 조우 버린 더미 맨 위의 ' + MKH.data.traitName(trait) + ' 카드 「' + nameOf(code) + '」를 뽑아요.');
    drawEncounter(table, seat, true);
  }

  function drawAfterTest(table, pending) {
    const seat = pending && table.seats[pending.seat];
    if (seat) {
      drawDiscardTrait(table, seat, pending.trait);
    }
  }

  /* 「올린 카드 하나|모두 특성 적 <영어 특성> 밑 무리로」: 판정을 끝낼 때 올린 카드를 버리지 않고 그 특성 적 밑에 무리 카드로.
     적이 여럿이면 첫 적(알림), 「하나」인데 올린 카드가 여럿이면 처음 올린 카드(알림 — 다른 카드면 손으로). */
  function effectCommittedToSwarm(table, seat, item, effect) {
    if (table.test) {
      table.test.toSwarm = { all: effect.all, trait: effect.trait };
    }
  }

  function swarmTargets(table, seat) {
    const rule = table.test.toSwarm;
    const picked = rule ? (rule.all ? table.test.committed : table.test.committed.slice(0, 1)) : [];
    const insects = picked.length ? table.enemies.filter((enemy) => hasTraitCode(enemy.code, rule.trait)) : [];
    if (picked.length && !insects.length) {
      log(table, '알림 — ' + MKH.data.traitName(rule.trait) + ' 적이 판에 없어 올린 카드는 그대로 버려요.');
    }
    if (!insects.length) {
      return new Map();
    }
    const host = insects[0];
    host.swarm = host.swarm || [];
    log(
      table,
      seat.name +
        ': 올린 카드 ' +
        picked.length +
        '장을 「' +
        nameOf(host.code) +
        '」 밑에 무리 카드로 놓아요.' +
        (insects.length > 1 ? ' ' + MKH.data.traitName(rule.trait) + ' 적이 여럿이라 첫 적에 — 다른 적이면 손으로.' : '') +
        (!rule.all && table.test.committed.length > 1 ? ' 처음 올린 카드로 했어요 — 다른 카드면 손으로.' : ''),
    );
    return new Map(picked.map((handIndex) => [handIndex, host]));
  }

  /* ── 조각 077_decide.js — 결정(고르는 폭로 · 강제) · 손 · 자산에서 골라 옮기기 · 붙는 · 쫓아오는 조우 카드 ── */
  /* 12-19 13:10 망령 「그 외에도 손으로 남은거 검토 하란 뜻이야」(외부 신들의 전쟁 조우 카드): 「결정해야 합니다(하나를 선택합니다)」와 「손 · 자산에서 골라 …」는
     폭로 · 강제 어디서 나와도 table.decides 에 쌓고 판 위 띠 「결정」에서 사람이 고른다(room/table.js openDecide). 탁자가 대신 고르지 않는다.
     한 줄 = { id, seat, code, uid, left, chosen, options(고를 일) | pick(손 · 자산에서 고르기) }. 「고르기 폭로」(구문 「폭로 고르기」)는 공개한 카드 창에 그대로 둔다. */
  function decideSeats(table, seat, item, scope) {
    if (scope === '조사자마다') {
      return standingSeats(table);
    }
    /* 12-20 고대의 전당 「그 장소의 조사자 누구든 자원 3을 내 취소」: 그 장소에 선 첫 조사자 한 사람이 고른다(다른 사람이 내면 그 사람이 손으로). */
    if (scope === '같은 장소 한 사람') {
      return decideSeats(table, seat, item, '같은 장소 조사자마다').slice(0, 1);
    }
    if (scope === '같은 장소 조사자마다') {
      const enemy = itemEnemy(table, item);
      /* 12-19 「계속」: 판의 장소(뼈 구덩이 — 「이 장소의 조사자마다 결정」)는 그 장소. */
      const place = !enemy && item.place ? placeOf(table, item.place) : null;
      const at = enemy ? enemy.at : place ? place.uid : seat && seat.at;
      return standingSeats(table).filter((other) => at && other.at === at);
    }
    return seat ? [seat] : [];
  }

  /* 벗어날 수 없는 아가리: 판의 「결정 둘: <세력>」 적이 그 카드의 세력을 말하면 둘을 고른다. */
  function decideCount(table, code) {
    const faction = MKH.auto.faction(code);
    return faction && table.enemies.some((enemy) => MKH.auto.decideTwice(enemy.code).includes(faction)) ? 2 : 1;
  }

  function pushDecide(table, seat, item, entry) {
    table.decideN = (table.decideN || 0) + 1;
    /* 12-20 요스의 하강로 「각자 이 장소에 파멸 또는 조우 카드 2장」: 장소 카드의 결정은 그 장소(item.place)도 적어 「이 카드」가 장소를 찾게. */
    const made = Object.assign(
      {
        id: 'd' + table.decideN,
        seat: seat.id,
        code: item.code,
        uid: item.uid || '',
        place: item.place || '',
        target: table.target || '',
        chosen: [],
      },
      item.margin === undefined ? {} : { margin: item.margin },
      item.host ? { host: item.host } : {},
      table.event ? { event: table.event } : {},
      entry,
    );
    table.decides = (table.decides || []).concat(made);
  }

  function effectDecide(table, seat, item, effect) {
    const seats = decideSeats(table, seat, item, effect.scope);
    const left = decideCount(table, item.code);
    seats.forEach((one) => pushDecide(table, one, item, { options: effect.options, left }));
    if (seats.length) {
      log(
        table,
        '알림 — 「' +
          nameOf(item.code) +
          '」: ' +
          seats.map((one) => one.name).join(' · ') +
          '이(가) 결정해야 해요' +
          (left > 1 ? '(둘을 골라요)' : '') +
          '. 판 위 띠의 「결정」.',
      );
    }
  }

  /* 선택지를 고를 수 있나 — 낼 것이 모자라거나(cannotPay) · 「필요 …」가 안 맞거나 · 아무것도 바꾸지 못하는 선택지는 못 고른다. 일마다 따로 보는 것은 이 표에. */
  const DECIDE_CAN = {
    pick: (table, seat, item, effect) =>
      pickChoices(table, seat, effect).length > 0 && (!effect.swarm || Boolean(swarmHostFor(table, seat, item, effect.swarm))),
    handPurge: (table, seat) => seat.hand.length > 0,
    deckPurge: (table, seat) => seat.deck.length > 0,
    aroundClueDrop: (table, seat, item, effect) => ((table.places.find((place) => place.code === effect.code) || {}).around || 0) > 0,
  };

  function canDecide(table, seat, item, option) {
    if (option.manual) {
      return true;
    }
    return (
      !cannotPay(seat, option) &&
      option.effects.every((effect) => effect.op !== 'unknown' && (!NEEDS[effect.op] || NEEDS[effect.op](table, item, effect, seat))) &&
      hasTargets(table, seat, item, option)
    );
  }

  /* 그 선택지에 드는 카드 · 적 · 자산이 있는가(표 DECIDE_CAN). */
  function hasTargets(table, seat, item, option) {
    return option.effects.every((effect) => !DECIDE_CAN[effect.op] || DECIDE_CAN[effect.op](table, seat, item, effect));
  }

  /* 12-22: 할 수 있는 선택지가 없거나 손으로 이미 처리한 결정을 띠에서 치운다. */
  function skipDecide(table, id) {
    const entry = (table.decides || []).find((one) => one.id === id);
    if (!entry) {
      return false;
    }
    table.decides = table.decides.filter((one) => one !== entry);
    log(table, (table.seats[entry.seat] || { name: '' }).name + ': 「' + nameOf(entry.code) + '」의 고르기를 건너뛰었어요.');
    return true;
  }

  /* 띠 · 창에 보일 선택지: [{ text, ref, ok }]. 손에서 고르는 것은 카드 번호(ref), 자산은 uid. */
  function decideChoices(table, entry) {
    const seat = table.seats[entry.seat];
    if (entry.pick) {
      return pickChoices(table, seat, entry.pick).map((choice) => Object.assign({ ok: true }, choice));
    }
    return withLiveItem(table, entry, entry.margin, (item) =>
      entry.options.map((option, at) => ({
        text: option.manual ? '다른 선택지 — 손으로' : option.text,
        ref: String(at),
        tile: option.tile,
        ok: (entry.again || !entry.chosen.includes(at)) && canDecide(table, seat, item, option),
      })),
    );
  }

  function chooseDecide(table, id, ref) {
    const entry = (table.decides || []).find((one) => one.id === id);
    const seat = entry && table.seats[entry.seat];
    if (!seat) {
      return false;
    }
    /* 12-22: 고른 적 · 자산(table.target)도 이어서 — 「적 고르기 …: 결정: …」. */
    table.target = entry.target || '';
    if (entry.event) {
      table.event = entry.event;
    }
    const choose = (item) => (entry.pick ? choosePick(table, entry, seat, ref) : chooseOption(table, entry, seat, item, Number(ref)));
    const done = withLiveItem(table, entry, entry.margin, choose);
    delete table.target;
    delete table.event;
    if (done) {
      entry.left -= 1;
      const more = entry.left > 0 && decideChoices(table, entry).some((choice) => choice.ok);
      table.decides = (table.decides || []).filter((one) => one !== entry || more);
    }
    return done;
  }

  function chooseOption(table, entry, seat, item, index) {
    const option = entry.options[index];
    /* 12-19 「판정 A 또는 B」 결정: 다른 판정이 열려 있으면 그 판정을 끝낸 뒤에. */
    if (option && table.test && hasTestEffect(option.effects)) {
      log(table, seat.name + ': 「' + nameOf(entry.code) + '」 — 지금 판정을 끝낸 뒤에 골라 주세요.');
      return false;
    }
    if (!option || (entry.chosen.includes(index) && !entry.again) || !canDecide(table, seat, item, option)) {
      log(table, seat.name + ': 「' + nameOf(entry.code) + '」 — 그 선택지는 지금 고를 수 없어요.');
      return false;
    }
    entry.chosen.push(index);
    log(
      table,
      seat.name + ': 「' + nameOf(entry.code) + '」 결정 — ' + (option.manual ? '다른 선택지(카드 글대로 손으로 해 주세요).' : option.text + '.'),
    );
    runEffects(table, seat, item, option.effects);
    return true;
  }

  /* ── 손 · 자산 · 조우 덱 위에서 골라 옮기기(구문 「손 n장 골라 …」 · 「자산(특성 X) 골라 …」 — 게임에서 빼기 · 그 특성 적 밑 무리 카드로, 「조우 덱 위 n장 보고 m장 버리기」) ── */
  function pickChoices(table, seat, pick) {
    if (pick.from === 'encTop') {
      return table.enc.deck.slice(0, pick.top).map((code) => ({ text: nameOf(code), ref: code, tile: { card: code } }));
    }
    if (pick.from === 'hollows') {
      return hollowChoices(table);
    }
    /* 12-20 공허는 약점이 아닌 카드만, 손에서는 지금 판정에 올린 카드를 빼고(올린 카드는 판정이 끝날 때 버린 더미로). */
    const fits = (code) => (!pick.hollow || !isWeakness(code)) && (!pick.trait || hasTraitCode(code, pick.trait)) && fitsFilter(code, pick.filter);
    const hand = seat.hand
      .map((code, at) => ({ code, at }))
      .filter((one) => fits(one.code) && !committedAt(table, seat, one.at))
      .map((one) => ({ text: nameOf(one.code) + (pick.from === 'handAsset' ? ' (손)' : ''), ref: one.code, tile: { card: one.code } }));
    if (pick.from === 'hand') {
      return hand;
    }
    if (pick.from === 'discard') {
      return withoutPlayed(seat.discard, (pick.filter || {}).self)
        .filter(fits)
        .map((code) => ({ text: nameOf(code), ref: code, tile: { card: code } }));
    }
    const assets = seat.play
      .filter((item) => fits(item.code) && !isPermanent(item.code))
      .map((item) => ({ text: nameOf(item.code), ref: item.uid, tile: { card: item.code, owner: seat.id } }));
    /* 「손 또는 자산 특성 X」 = 손의 그 특성 자산 + 플레이 영역의 그 특성 자산, 특성이 없으면 손의 아무 카드 + 플레이 영역 자산(궤멸의 전조). */
    return pick.from === 'handAsset' ? hand.filter((one) => !pick.trait || isAssetCode(one.ref)).concat(assets) : assets;
  }

  /* 방금 낸 사건은 효과를 마친 뒤에야 버린 더미로 간다(탁자는 먼저 올려 둔다) — 맨 위의 그 한 장은 버린 더미에 없는 셈 친다. */
  function withoutPlayed(discard, code) {
    const own = code && (MKH.data.card(code) || {}).type_code === 'event' && discard[discard.length - 1] === code;
    return own ? discard.slice(0, -1) : discard;
  }

  /* 12-22 「버린 더미에서 손으로 1장 자산 Item」 · 「기술 Innate」 · 「직업 survivor」 · 「레벨 0」: 고를 수 있는 카드. 약점은 뺀다. */
  function fitsFilter(code, filter) {
    if (!filter) {
      return true;
    }
    const card = MKH.data.card(code) || {};
    return (
      !isWeakness(code) &&
      (!filter.types.length || filter.types.includes(card.type_code)) &&
      (!filter.traits.length || filter.traits.some((trait) => hasTraitCode(code, trait))) &&
      (!filter.faction || [card.faction_code, card.faction2_code, card.faction3_code].includes(filter.faction)) &&
      (filter.level === null || (card.xp || 0) === filter.level) &&
      !(filter.other && filter.self === code)
    );
  }

  function committedAt(table, seat, at) {
    return Boolean(table.test && table.test.seat === seat.id && table.test.committed.includes(at));
  }

  function isAssetCode(code) {
    return (MKH.data.card(code) || {}).type_code === 'asset';
  }

  /* 무리 카드를 받을 적: 이 카드가 그 특성 적이면 이 카드, 아니면 조사자에게서 가장 가까운 그 특성 적(같은 거리면 첫 적). */
  function swarmHostFor(table, seat, item, trait) {
    const self = itemEnemy(table, item);
    if (self && hasTraitCode(self.code, trait)) {
      return self;
    }
    const pool = table.enemies.filter((enemy) => enemy.at && hasTraitCode(enemy.code, trait));
    return pool.length ? nearestEnemies(table, seat, pool)[0] : null;
  }

  function effectPick(table, seat, item, given) {
    const effect = given.filter ? Object.assign({}, given, { filter: Object.assign({ self: item.code }, given.filter) }) : given;
    decideSeats(table, seat, item, effect.scope).forEach((one) => {
      const want = effect.short ? (table.test ? shortfall(table) : 0) : effect.count;
      const count = Math.min(want, pickChoices(table, one, effect).length);
      if (effect.swarm && !swarmHostFor(table, one, item, effect.swarm)) {
        log(table, '알림 — 「' + nameOf(item.code) + '」: ' + MKH.data.traitName(effect.swarm) + ' 적이 판에 없어요.');
      } else if (!count && effect.otherwise && want) {
        autoLog(table, one.name + ': 「' + nameOf(item.code) + '」 — 고를 카드가 없어 대신 해요.');
        runEffects(table, one, item, effect.otherwise);
      } else if (!count && effect.short) {
        return;
      } else if (!count) {
        log(table, '알림 — 「' + nameOf(item.code) + '」: ' + one.name + '은(는) 고를 카드가 없어요.');
      } else {
        pushDecide(table, one, item, { pick: effect, left: count });
      }
    });
  }

  function choosePick(table, entry, seat, ref) {
    const pick = entry.pick;
    const host = pick.swarm ? swarmHostFor(table, seat, { code: entry.code, uid: entry.uid }, pick.swarm) : null;
    if (!pickChoices(table, seat, pick).some((choice) => choice.ref === ref) || (pick.swarm && !host)) {
      return false;
    }
    if (pick.from === 'hollows') {
      return hollowTaken(table, seat, ref, pick.gone);
    }
    const code = takePicked(table, seat, pick, ref);
    if (pick.hollow) {
      addHollow(table, seat, code);
      log(table, seat.name + ': 「' + nameOf(code) + '」을(를) 공허로 따로 뒀어요(공허 ' + ownedHollows(table, seat).length + ').');
    } else if (pick.from === 'encTop') {
      table.enc.discard.push(code);
      log(table, seat.name + ': 조우 덱 위의 「' + nameOf(code) + '」을(를) 버렸어요.');
    } else if (host) {
      host.swarm = (host.swarm || []).concat({ code, owner: seat.id });
      log(
        table,
        seat.name + ': 「' + nameOf(code) + '」을(를) 「' + nameOf(host.code) + '」 밑에 무리 카드로 놓았어요(무리 ' + host.swarm.length + ').',
      );
    } else if (pick.toHand) {
      seat.hand.push(code);
      moveLog(table, seat.name + ': 버린 더미의 「' + nameOf(code) + '」을(를) 손으로 가져왔어요.', code, { seat });
    } else if (pick.discard) {
      seat.discard.push(code);
      log(table, seat.name + ': 손의 「' + nameOf(code) + '」을(를) 버렸어요.');
    } else {
      log(table, seat.name + ': 「' + nameOf(code) + '」을(를) 게임에서 뺐어요.');
    }
    return true;
  }

  function takePicked(table, seat, pick, ref) {
    if (pick.from === 'encTop') {
      return table.enc.deck.splice(table.enc.deck.indexOf(ref), 1)[0];
    }
    if (pick.from === 'discard') {
      return seat.discard.splice(seat.discard.lastIndexOf(ref), 1)[0];
    }
    if (pick.from === 'hand' || (pick.from === 'handAsset' && !seat.play.some((one) => one.uid === ref))) {
      return pickFromHand(table, seat, ref);
    }
    const [item] = seat.play.splice(
      seat.play.findIndex((one) => one.uid === ref),
      1,
    );
    shedAttached(table, item);
    return item.code;
  }

  /* 손에서 그 카드 한 장(판정에 올린 사본은 건드리지 않고) — 뒤의 올린 카드 자리는 한 칸씩 당긴다. */
  function pickFromHand(table, seat, code) {
    const at = seat.hand.findIndex((one, index) => one === code && !committedAt(table, seat, index));
    if (at < 0) {
      return seat.hand.splice(seat.hand.indexOf(code), 1)[0];
    }
    if (table.test && table.test.seat === seat.id) {
      table.test.committed = table.test.committed.map((index) => (index > at ? index - 1 : index));
    }
    return seat.hand.splice(at, 1)[0];
  }

  /* ── 결정의 선택지에 자주 나오는 일 ── */
  function effectHandPurge(table, seat) {
    const gone = seat.hand.splice(0);
    log(table, seat.name + ': 손의 카드 ' + gone.length + '장을 게임에서 뺐어요' + (gone.length ? '(' + gone.map(nameOf).join(' · ') + ').' : '.'));
  }

  /* 덱 위 n장을 게임에서 빼고, 그 가운데 약점은 덱에 섞는다(피할 수 없는 종말). */
  function effectDeckPurge(table, seat, item, effect) {
    const top = seat.deck.splice(0, effect.count);
    const weak = effect.all ? [] : top.filter(isWeakness);
    seat.deck = weak.length || !effect.all ? shuffle(seat.deck.concat(weak)) : seat.deck;
    log(
      table,
      seat.name +
        ': 덱 위 ' +
        (top.length - weak.length) +
        '장을 게임에서 뺐어요' +
        (weak.length ? ' — 약점 ' + weak.map((code) => '「' + nameOf(code) + '」').join(' · ') + '은(는) 덱에 섞었어요.' : '.'),
    );
  }

  /* 나와 내 자산(체력이 있는 것) 모두에 직접 피해 — 자산이 한도에 닿으면 알린다(버리기는 사람이). */
  function effectDirectHitAll(table, seat, item, effect) {
    seat.damage += effect.count;
    const hit = seat.play.filter((one) => soakLimit(one, 'damage') > 0);
    hit.forEach((one) => (one.damage = (one.damage || 0) + effect.count));
    log(
      table,
      seat.name +
        ': 직접 피해 ' +
        effect.count +
        (hit.length ? ' — 자산 ' + hit.map((one) => '「' + nameOf(one.code) + '」').join(' · ') + '도.' : '.'),
    );
    hit.filter(soakFull).forEach((one) => log(table, '알림 — 「' + nameOf(one.code) + '」의 피해가 한도에 닿았어요. 쓰러졌으니 버려 주세요.'));
  }

  function effectAroundClueDrop(table, seat, item, effect) {
    const place = table.places.find((one) => one.code === effect.code);
    const count = Math.min(effect.count, (place && place.around) || 0);
    if (count) {
      place.around -= count;
      log(table, '「' + nameOf(place.code) + '」 둘레에서 단서 ' + count + '을(를) 덜었어요(둘레 ' + place.around + ').');
    }
  }

  function effectSelfAttack(table, seat, item) {
    const enemy = itemEnemy(table, item);
    if (enemy && seat) {
      enemyHits(table, enemy, seat);
    }
  }

  /* 웅웅대는 무리 · 트라일로고그(구문 「공격 하나만: 피해 또는 공포」): 둘 다 주지 않고 하나만 — 받는 사람이 고른다(12-19 망령 「받는 사람이」). */
  function strikeOneAsk(table, enemy, seat, strike) {
    const hit = (op, by, word) => ({ text: word + ' ' + by, manual: false, effects: [{ op, by }] });
    pushDecide(table, seat, enemy, { options: [hit('damage', strike.damage, '피해'), hit('horror', strike.horror, '공포')], left: 1 });
    table.lastAttack = { seat: seat.id, enemy: enemy.uid, damage: 0, horror: 0, logN: table.logN || 0 };
    log(
      table,
      '「' +
        nameOf(enemy.code) +
        '」이(가) ' +
        seat.name +
        '을(를) 공격: 피해 ' +
        strike.damage +
        ' 또는 공포 ' +
        strike.horror +
        ' — 받는 사람이 하나를 골라요(판 위 띠의 「결정」).',
    );
  }

  /* ── 붙는 · 쫓아오는 조우 카드 ── */
  function surgeFor(table, seat, item, why) {
    autoLog(table, '「' + nameOf(item.code) + '」 — ' + why + ' 급증: 한 장 더 뽑아요.');
    drawEncounter(table, seat, true);
  }

  /* 포식자의 부름: 가장 가까운 그 세력 적에 붙인다(같은 거리면 첫 적 — 알림). 변이체면 변이. 그 세력 적이 없으면 급증. 붙은 수치는 「적 보정 붙은: …」. */
  function effectAttachNearestFaction(table, seat, item, effect) {
    const pool = table.enemies.filter((enemy) => enemy.at && MKH.auto.faction(enemy.code) === effect.name);
    if (!pool.length) {
      surgeFor(table, seat, item, effect.name + ' 적이 없어');
      return;
    }
    const near = nearestEnemies(table, seat, pool);
    if (item.shown !== undefined) {
      shownToCard(table, item.shown, 'enemy:' + near[0].uid);
    }
    if (near.length > 1) {
      log(table, '알림 — 가장 가까운 ' + effect.name + ' 적이 여럿이라 「' + nameOf(near[0].code) + '」에 붙였어요. 다른 적이면 손으로 옮겨 주세요.');
    }
    if (effect.mutate && hasTraitCode(near[0].code, MUTATED)) {
      addMutations(table, near[0], effect.mutate);
    }
  }

  const MUTATED = 'Mutated';

  function enemyFight(table, enemy) {
    return enemyValue(table, enemy, 'fight');
  }

  /* 추적: 전투값이 가장 높은 그 특성 적(같으면 첫 적 — 알림)에 변이를 놓고, 준비시켜 내 장소로 데려와 교전 · 공격. 없으면 급증. */
  function effectHuntDown(table, seat, item, effect) {
    const pool = table.enemies.filter((enemy) => enemy.at && hasTraitCode(enemy.code, effect.trait));
    if (!pool.length || !seat || !seat.at) {
      surgeFor(table, seat, item, MKH.data.traitName(effect.trait) + ' 적이 없어');
      return;
    }
    const top = Math.max(...pool.map((enemy) => enemyFight(table, enemy)));
    const best = pool.filter((enemy) => enemyFight(table, enemy) === top);
    const hunter = best[0];
    if (best.length > 1) {
      log(table, '알림 — 전투값이 가장 높은 적이 여럿이라 「' + nameOf(hunter.code) + '」로 했어요. 다른 적이면 손으로 고쳐 주세요.');
    }
    addMutations(table, hunter, effect.mutate);
    hunter.exhausted = false;
    hunter.at = seat.at;
    hunter.engaged = seat.id;
    autoLog(table, '「' + nameOf(hunter.code) + '」이(가) 준비돼 ' + seat.name + '에게 와서 교전했어요.');
    enemyHits(table, hunter, seat);
  }

  /* 변형: 그 특성 적이 판에 없으면 조우 덱(없으면 버린 더미)에서 그 카드를 찾아 출현시키고 덱을 섞는다. */
  function effectFindSpawnIf(table, seat, item, effect) {
    if (table.enemies.some((enemy) => hasTraitCode(enemy.code, effect.trait))) {
      return;
    }
    const deckAt = table.enc.deck.indexOf(effect.code);
    const discardAt = table.enc.discard.indexOf(effect.code);
    if (deckAt < 0 && discardAt < 0) {
      log(table, '알림 — 「' + nameOf(effect.code) + '」이(가) 조우 덱 · 버린 더미에 없어요. 카드 글대로 손으로 해 주세요.');
      return;
    }
    takeEncounter(table, seat, deckAt >= 0 ? 'deck' : 'discard', deckAt >= 0 ? deckAt : discardAt, 'draw', true);
  }

  /* ── 이야기 자산(외부 신들의 전쟁 86051 ~ 86055) ── */
  /* 바깥 세계의 망토: 교전하려던 적을 소진시킨다 — 탁자는 이미 교전을 걸었으니 교전을 풀고 소진(누르는 것은 사람 — 반응). */
  function effectExhaustEngaged(table, seat) {
    const enemy = table.enemies.find((one) => one.uid === table.target);
    if (enemy) {
      enemy.exhausted = true;
      enemy.engaged = '';
      log(table, seat.name + ': 「' + nameOf(enemy.code) + '」이(가) 교전하는 대신 소진됐어요.');
    }
  }

  /* 주머니 차원문: 어느 장소에도 없게(seat.portal — 교전한 적은 그 장소에 남아 교전이 풀린다) 하고 차례를 끝낸다.
     다음 차례가 시작되면 카드를 버리고 판 위 띠 「시작 장소」로 장소를 고른다(portalOut — 카드 글은 공개된 장소). */
  function effectPortalIn(table, seat, item) {
    table.enemies.filter((enemy) => enemy.engaged === seat.id).forEach((enemy) => (enemy.engaged = ''));
    seat.portal = item.uid;
    seat.at = '';
    autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」에 들어가 어느 장소에도 없어요 — 차례를 끝내요.');
    if (!seat.done && table.active === seat.id) {
      endTurn(table, seat);
    }
  }

  function portalOut(table, seat) {
    const index = seat.portal ? seat.play.findIndex((one) => one.uid === seat.portal) : -1;
    if (!seat.portal) {
      return;
    }
    delete seat.portal;
    if (index >= 0) {
      seat.discard.push(seat.play.splice(index, 1)[0].code);
    }
    autoLog(table, seat.name + ': 주머니 차원문을 버렸어요 — 판 위 띠에서 공개된 장소를 골라 나오세요.');
  }

  /* 두려운 종말: 같은 장소의 정예가 아닌 적을 조우 덱 맨 위로(붙은 카드 · 무리는 판을 떠날 때처럼). */
  function effectEnemyToDeck(table, seat) {
    const code = MOVE_FROM.enemy(table, { uid: table.target });
    if (code) {
      table.enc.deck.unshift(code);
      moveLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 조우 덱 맨 위에 놓았어요.', code);
    }
  }

  /* 두려운 종말: 조우 덱 위 n장을 보고 m장을 골라 버린다(판 위 띠 「결정」 — 남은 카드의 차례는 그대로, 바꾸려면 조우 덱 찾기로). */
  function effectPeekDiscard(table, seat, item, effect) {
    const pick = { from: 'encTop', top: effect.top, count: effect.count };
    const count = Math.min(effect.count, table.enc.deck.slice(0, effect.top).length);
    if (count) {
      pushDecide(table, seat, item, { pick, left: count });
      log(table, seat.name + ': 조우 덱 위 ' + effect.top + '장을 봐요 — 버릴 ' + count + '장을 판 위 띠의 「결정」에서 골라 주세요.');
    }
  }

  /* 마법이 걸린 해골: 덱 맨 위 카드를 이 카드 밑에 뒷면으로(붙은 카드 hidden). */
  function effectDeckUnder(table, seat, item) {
    const code = seat.deck.shift();
    if (code) {
      item.attached = (item.attached || []).concat({ code, owner: seat.id, hidden: true });
      log(table, seat.name + ': 덱 맨 위 카드를 「' + nameOf(item.code) + '」 밑에 놓았어요(밑 ' + item.attached.length + '장).');
    }
  }

  function effectTestModAttached(table, seat, item) {
    const count = (item.attached || []).length;
    if (table.test && count) {
      table.test.mod += count;
      log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 판정 +' + count + '.');
    }
  }

  function effectDropAttachedRandom(table, seat, item, effect) {
    Array.from({ length: Math.min(effect.count, (item.attached || []).length) }).forEach(() => {
      const [card] = item.attached.splice(Math.floor(Math.random() * item.attached.length), 1);
      attachedPile(table, card).push(card.code);
      moveLog(table, seat.name + ': 「' + nameOf(item.code) + '」 밑의 「' + nameOf(card.code) + '」을(를) 버렸어요.', card.code, { seat });
    });
  }
  /* ── 조각 0785_board_forced.js — 판 전체의 때 맞춘 강제(라운드 · 단계 끝) ── */
  /* 12-19 망령 「강제 「라운드 · 단계 끝 / 들어오면 판정」 약 120장」: 라운드 끝 · 신화 끝 · 조사 끝 · 적 시작 · 적 끝에
     조사자의 플레이 · 위협 영역, 판의 장소, 장소에 붙은 카드, 주요사건 옆 카드, 판의 적에 적힌 「강제 <때>: …」를 한 벌로 돈다.
     적은 교전한 조사자를 「나」로(없으면 없음 — 조사자마다 받는 일은 장소로 찾는다). seats: false 면 조사자 영역은 건너뛴다(이미 다른 곳이 도는 때). */
  function boardForced(table, when, { seats = true } = {}) {
    if (!autoOn(table)) {
      return;
    }
    if (seats) {
      seatList(table).forEach((seat) => seat.play.concat(seat.threat).forEach((item) => runForced(table, seat, item, when)));
    }
    table.places.slice().forEach((place) => {
      runForced(table, null, { code: place.code, place: place.uid }, when);
      (place.attach || []).slice().forEach((entry) => runForced(table, null, { code: entry.code || entry, place: place.uid }, when));
    });
    (table.agendaSide || []).slice().forEach((item) => runForced(table, null, { code: item.code, uid: item.uid, side: true }, when));
    threadDecks(table).forEach((name) =>
      (table[name].attached || []).slice().forEach((item) => runForced(table, null, { code: item.code, uid: item.uid, side: true }, when)),
    );
    table.enemies.slice().forEach((enemy) => runForced(table, table.seats[enemy.engaged] || null, { code: enemy.code, uid: enemy.uid }, when));
  }

  /* 이 카드가 있는 장소: 장소 · 붙은 카드면 item.place, 적이면 그 적의 자리. */
  function hereOf(table, item) {
    if (item.place) {
      return placeOf(table, item.place);
    }
    const enemy = selfHost(table, item);
    const holder = enemy || !item.uid ? null : seatList(table).find((seat) => seat.play.concat(seat.threat).some((card) => card.uid === item.uid));
    return enemy || holder ? placeOf(table, (enemy || holder).at) : null;
  }

  const FORCED_IF = {
    '이 적 준비됨': (table, item) => Boolean(itemEnemy(table, item)) && !itemEnemy(table, item).exhausted,
    '여기 조사자 있음': (table, item) => Boolean(hereOf(table, item)) && standingSeats(table).some((seat) => seat.at === hereOf(table, item).uid),
    '여기 조사자 없음': (table, item) => !hereOf(table, item) || !standingSeats(table).some((seat) => seat.at === hereOf(table, item).uid),
    '여기 준비된 적 있음': (table, item) =>
      Boolean(hereOf(table, item)) && table.enemies.some((enemy) => enemy.at === hereOf(table, item).uid && !enemy.exhausted),
    '여기 단서 있음': (table, item) => Boolean(hereOf(table, item)) && hereOf(table, item).clues > 0,
    '여기 단서 없음': (table, item) => Boolean(hereOf(table, item)) && !hereOf(table, item).clues,
    /* 12-19 「계속」: 차례를 끝내는 조사자가 완전 범람한 곳에(인스머스 주요사건) · 이 카드가 그 특성 장소에(호텔 손님). */
    '내 장소 완전 범람': (table, item, seat) => Boolean(seat) && ((placeOf(table, seat.at) || {}).flood || 0) >= FLOOD_MAX,
    '손 없음': (table, item, seat) => Boolean(seat) && !seat.hand.length,
    '여기 특성': (table, item, seat, trait) => Boolean(hereOf(table, item)) && hasTrait(hereOf(table, item), trait),
  };

  /* 12-19 「계속」: 차례 끝 강제의 「조우 덱 맨 위 버리기」(잊힌 것들의 저주 등). */
  function effectEncounterTopDiscard(table, seat, item, effect) {
    discardEncounterTop(table, effect.count);
    autoLog(table, '「' + nameOf(item.code) + '」 — 조우 덱 맨 위 ' + effect.count + '장을 버렸어요.');
    happen('조우 덱 버림', { seat: seat && seat.id, place: seat && seat.at });
  }

  /* 「여기 조사자마다( 이어진 곳까지): …」: 이 카드가 있는 장소(와 이어진 장소)의 조사자마다 뒤의 일을 한다. */
  function effectEachHere(table, seat, item, effect) {
    const place = hereOf(table, item);
    const near = new Set(place ? [place.uid].concat(effect.near ? neighbors(table, place).map((one) => one.uid) : []) : []);
    standingSeats(table)
      .filter((one) => near.has(one.at))
      .forEach((one) => runEffects(table, one, item, effect.effects));
  }

  function effectHealAll(table, seat, item, effect) {
    table.enemies
      .filter((enemy) => enemy.damage)
      .forEach((enemy) => {
        enemy.damage = Math.max(0, enemy.damage - effect.count);
        autoLog(table, '「' + nameOf(enemy.code) + '」 — 피해 ' + effect.count + ' 치유(남은 피해 ' + enemy.damage + ').');
      });
  }

  /* 해저 리바이어던 · 메두사: 이 적이 있는 장소의 범람 한 단계(못 올리면 알림). */
  function effectFloodSelfPlace(table, seat, item) {
    const place = hereOf(table, item);
    if (place && canFlood(place)) {
      setFlood(place, (place.flood || 0) + 1);
      autoLog(table, '「' + nameOf(place.code) + '」의 범람을 한 단계 올렸어요(「' + nameOf(item.code) + '」).');
    } else {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 장소의 범람을 더 올릴 수 없어요. 카드대로 해 주세요.');
    }
  }

  /* 12-19 아케인 스포트라이트: 경보도(seat.alarm). */
  const HERE_WORDS = { damage: '피해', horror: '공포', alarm: '경보 +' };

  /* 12-19 균류 동굴: 이 장소의 적마다 피해를 치유. */
  function effectHealHere(table, seat, item, effect) {
    const place = hereOf(table, item);
    table.enemies
      .filter((enemy) => place && enemy.at === place.uid && enemy.damage)
      .forEach((enemy) => {
        enemy.damage = Math.max(0, enemy.damage - effect.count);
        autoLog(table, '「' + nameOf(enemy.code) + '」 — 피해 ' + effect.count + ' 치유(남은 피해 ' + enemy.damage + ').');
      });
  }

  function effectHitHere(table, seat, item, effect) {
    const place = hereOf(table, item);
    standingSeats(table)
      .filter((other) => place && other.at === place.uid)
      .forEach((other) => {
        other[effect.take] = (other[effect.take] || 0) + effect.count;
        log(table, other.name + ': 「' + nameOf(item.code) + '」 — ' + (HERE_WORDS[effect.take] || '') + ' ' + effect.count + '.');
      });
  }

  /* 라운드 끝에 단서를 채우는 장소(우주의 입구 · 위대한 도서관 · 의식 장소 …): 그 수(인원이면 곱하기 · 값이면 카드의 단서 값)보다 적을 때만 채운다. */
  function effectPlaceFill(table, seat, item, effect) {
    const place = hereOf(table, item);
    if (!place) {
      return;
    }
    const want =
      effect.count === null ? clueCount(table, MKH.data.card(place.code) || {}) : effect.count * (effect.per ? Math.max(1, table.order.length) : 1);
    if ((place.clues || 0) < want) {
      autoLog(table, '「' + nameOf(place.code) + '」의 단서 ' + (place.clues || 0) + ' → ' + want + '.');
      place.clues = want;
    }
  }

  function effectPlaceDoomAt(table, seat, item, effect) {
    const place = hereOf(table, item);
    if (place) {
      const by = effect.by * (effect.per ? Math.max(1, table.order.length) : 1);
      place.doom = (place.doom || 0) + by;
      autoLog(table, '「' + nameOf(place.code) + '」에 파멸 +' + by + ' (지금 ' + place.doom + ').');
    }
  }
  /* ── 조각 078_parley.js — 교섭 · [행동] 판정 단추가 「이 카드」에 하는 일 ── */
  /* 12-19 망령 「교섭 카드부터 … 다 제작해」(교섭 · [행동] 판정 단추 약 150장 — 리타 챈틀러 · 허먼 콜린스 · 피터 워렌 · 빅토리아 데버루 …):
     단추를 단 카드 자신에게 하는 일. 카드는 판의 적 · 장소에 놓인 이야기 자산 · 조사자 영역의 카드 · 판의 장소 가운데 어디에나 있을 수 있어서
     자리를 한 벌로 찾는다(selfSpot). 판정을 연 단추의 「성공하면 · 실패하면」은 누른 카드의 uid · 장소를 적어 두었다가 판정을 끝낼 때 쓴다(laterEntry). */
  function selfSpot(table, item) {
    const enemy = item.uid && table.enemies.find((one) => one.uid === item.uid);
    if (enemy) {
      return { kind: 'enemy', card: enemy };
    }
    const place = item.place && placeOf(table, item.place);
    const index = place ? (place.attach || []).findIndex((one) => (one.code || one) === item.code) : -1;
    if (index >= 0) {
      return { kind: 'attached', place, index, card: attachedEntry(place, index) };
    }
    /* 12-19 강제(라운드 · 단계 끝)의 장소 자신은 { code, place } 로 온다. */
    const board = (item.uid && table.places.find((one) => one.uid === item.uid)) || (place && place.code === item.code ? place : null);
    if (board) {
      return { kind: 'place', card: board };
    }
    const host = item.host && table.enemies.find((one) => one.uid === item.host);
    const on = host ? (host.attached || []).findIndex((one) => one.code === item.code) : -1;
    if (on >= 0) {
      return { kind: 'host', host, index: on, card: host.attached[on] };
    }
    const owner = seatList(table).find((seat) => zoneItem(seat, 'play', item.uid) || zoneItem(seat, 'threat', item.uid));
    return owner ? { kind: 'seat', seat: owner, card: zoneItem(owner, 'play', item.uid) || zoneItem(owner, 'threat', item.uid) } : null;
  }

  /* 장소에 붙은 카드는 번호(문자열)로만 놓인 것도 있다 — 토큰을 얹을 때 { code } 로 바꿔 둔다. */
  function attachedEntry(place, index) {
    if (typeof place.attach[index] === 'string') {
      place.attach[index] = { code: place.attach[index] };
    }
    return place.attach[index];
  }

  function lostSelf(table, item) {
    log(table, '알림 — 「' + nameOf(item.code) + '」이(가) 판에 없어요. 카드 글대로 손으로 해 주세요.');
  }

  /* 이 카드 → 승점 더미 · 게임 밖 · 따로 둔 곳(「이 카드 승점 더미로」 · 「…게임에서 빼기」 · 「…따로 두기」). */
  const SELF_DEST_WORDS = { victory: '승점 더미에 놓았어요', gone: '게임에서 뺐어요', aside: '따로 두었어요' };

  function effectSelfTo(table, seat, item, effect) {
    const spot = selfSpot(table, item) || shownSpot(table, item) || playedSpot(seat, item);
    if (!spot) {
      lostSelf(table, item);
      return;
    }
    LEAVE_SELF[spot.kind](table, spot);
    if (effect.dest === 'victory' && !table.victory.includes(item.code)) {
      table.victory.push(item.code);
    } else if (effect.dest === 'aside') {
      table.aside.push(item.code);
    }
    moveLog(table, seat.name + ': 「' + nameOf(item.code) + '」을(를) ' + SELF_DEST_WORDS[effect.dest] + '.', item.code, { seat });
  }

  /* 자리에서 카드를 걷는다(어디로 가는지는 부른 쪽이). */
  const LEAVE_SELF = {
    enemy: (table, spot) => {
      rememberSpot(table, spot.card);
      shedAttached(table, spot.card);
      shedSwarm(table, spot.card);
      table.enemies = table.enemies.filter((one) => one !== spot.card);
    },
    attached: (table, spot) => spot.place.attach.splice(spot.index, 1),
    host: (table, spot) => spot.host.attached.splice(spot.index, 1),
    place: (table, spot) => {
      table.places = table.places.filter((one) => one !== spot.card);
      seatList(table)
        .filter((seat) => seat.at === spot.card.uid)
        .forEach((seat) => (seat.at = ''));
      table.enemies.filter((enemy) => enemy.at === spot.card.uid).forEach((enemy) => (enemy.at = ''));
    },
    seat: (table, spot) => removeFromZones(spot.seat, spot.card),
    played: (table, spot) => spot.seat.discard.splice(spot.index, 1),
    shown: (table, spot) => (table.enc.shown = shownList(table).filter((one, at) => at !== spot.index)),
  };

  /* 12-19 고통 수확(「승점 더미에 놓는다」 폭로): 방금 공개한 조우 카드 줄의 이 카드. */
  function shownSpot(table, item) {
    const shown = item.shown !== undefined ? shownList(table)[item.shown] : null;
    return shown && shown.code === item.code ? { kind: 'shown', index: item.shown, card: shown } : null;
  }

  /* 장소에 놓인 이 카드(이야기 자산)를 누른 조사자의 플레이 영역으로 — 「리타 챈틀러를 조종한다」. */
  function effectSelfControl(table, seat, item) {
    const spot = selfSpot(table, item);
    if (spot && spot.kind === 'attached') {
      takeAttached(table, seat, spot.place, spot.index);
    } else if (spot && spot.kind === 'seat' && spot.seat !== seat) {
      removeFromZones(spot.seat, spot.card);
      seat.play.push(spot.card);
      moveLog(table, seat.name + ': 「' + nameOf(item.code) + '」을(를) 조종해요.', item.code, { seat });
    } else if (!spot) {
      lostSelf(table, item);
    }
  }

  /* 장소 카드의 교섭(거실 「리타 챈틀러를 조종한다」): 그 카드를 판의 장소 · 따로 둔 곳에서 찾아 플레이 영역으로. */
  function effectControlCard(table, seat, item, effect) {
    const holder = table.places.find((place) => (place.attach || []).some((one) => effect.codes.includes(one.code || one)));
    if (holder) {
      takeAttached(
        table,
        seat,
        holder,
        holder.attach.findIndex((one) => effect.codes.includes(one.code || one)),
      );
      return;
    }
    const aside = table.aside.findIndex((code) => effect.codes.includes(code));
    if (aside >= 0) {
      putInPlay(table, seat, playItem(table, table.aside.splice(aside, 1)[0]));
      moveLog(table, seat.name + ': 따로 둔 「' + nameOf(effect.codes[0]) + '」을(를) 조종해요.', effect.codes[0], { seat });
      return;
    }
    log(table, '알림 — 「' + nameOf(effect.codes[0]) + '」이(가) 장소나 따로 둔 곳에 없어요. 옮기기로 가져와 주세요.');
  }

  function selfEnemy(table, item) {
    const spot = selfSpot(table, item);
    if (spot && ['enemy', 'host'].includes(spot.kind)) {
      return spot.kind === 'enemy' ? spot.card : spot.host;
    }
    lostSelf(table, item);
    return null;
  }

  /* 「이 적 소진」 · 「이 적 회피」(소진 + 교전 풀기). */
  /* 강제(라운드 · 단계 끝)에서 부르면 조사자가 없을 수 있다 — 기록 앞머리만 뺀다. */
  function whoOf(seat) {
    return seat ? seat.name + ': ' : '';
  }

  function effectSelfExhaust(table, seat, item, effect) {
    const enemy = selfEnemy(table, item);
    if (enemy) {
      enemy.exhausted = !effect.ready;
      if (effect.evade) {
        enemy.engaged = '';
      }
      const done = effect.ready ? '준비시켰어요.' : effect.evade ? '회피했어요.' : '소진시켰어요.';
      log(table, whoOf(seat) + '「' + nameOf(enemy.code) + '」을(를) ' + done);
    }
  }

  function effectSelfHit(table, seat, item, effect) {
    const enemy = selfEnemy(table, item);
    if (enemy && enemyImmune(table, enemy)) {
      log(table, '알림 — 「' + nameOf(enemy.code) + '」은(는) 피해를 받지 않아요.');
    } else if (enemy && effect.count < 0) {
      enemy.damage = Math.max(0, enemy.damage + effect.count);
      log(table, '「' + nameOf(enemy.code) + '」의 피해 ' + -effect.count + '을(를) 치유했어요.');
    } else if (enemy) {
      enemy.damage += effect.count;
      log(table, whoOf(seat) + '「' + nameOf(enemy.code) + '」에게 피해 ' + effect.count + '.');
      defeatIfDead(table, enemy);
    }
  }

  /* 이 카드 위의 단서 · 자원 · 파멸(토큰 은행에서 놓기 · 덜기 · 「모두 제거」 · 「차이만큼」 — 성공한 차이, laterEffects 가 item.margin 에). 장소면 장소의 단서 · 파멸. */
  const SELF_TOKEN_WORDS = { clues: '단서', res: '자원', doom: '파멸', tokens: '토큰' };

  function effectSelfToken(table, seat, item, effect) {
    const spot = tokenSpot(table, item);
    if (!spot) {
      lostSelf(table, item);
      return;
    }
    const before = spot.card[effect.kind] || 0;
    const each = effect.per ? Math.max(1, table.order.length) : 1;
    const by = effect.by === 'margin' ? item.margin || 0 : effect.by === null ? null : effect.by * each;
    spot.card[effect.kind] = by === null ? 0 : Math.max(0, before + by);
    log(
      table,
      whoOf(seat) + '「' + nameOf(item.code) + '」의 ' + SELF_TOKEN_WORDS[effect.kind] + ' ' + before + ' → ' + spot.card[effect.kind] + '.',
    );
  }

  /* 12-21 「Exhaust X and deal 1 damage to it」 · 「Heal 1 horror from X」: 이 자산이 받은 피해 · 공포를 올리고 내린다(피해 나누기와 같은 칸 — 한도에 닿으면 버리라고 알린다). */
  function effectSelfHurt(table, seat, item, effect) {
    const spot = selfSpot(table, item);
    if (!spot) {
      lostSelf(table, item);
      return;
    }
    const before = spot.card[effect.take] || 0;
    spot.card[effect.take] = Math.max(0, before + effect.by);
    log(table, whoOf(seat) + '「' + nameOf(item.code) + '」의 ' + TAKE_WORDS[effect.take] + ' ' + before + ' → ' + spot.card[effect.take] + '.');
    if (effect.by > 0 && soakFull(spot.card)) {
      log(table, '알림 — 「' + nameOf(item.code) + '」의 ' + TAKE_WORDS[effect.take] + '이(가) 한도에 닿았어요. 쓰러졌으니 버려 주세요.');
    }
  }

  /* 이 카드 위의 단서를 내 단서로(「Take control of 1 of the clues on …」). */
  function effectSelfClueTake(table, seat, item, effect) {
    const spot = tokenSpot(table, item);
    const count = spot ? Math.min(effect.count, spot.card.clues || 0) : 0;
    if (!count) {
      log(table, '알림 — 「' + nameOf(item.code) + '」 위에 가져올 단서가 없어요.');
      return;
    }
    spot.card.clues -= count;
    seat.clues += count;
    log(table, seat.name + ': 「' + nameOf(item.code) + '」의 단서 ' + count + '을(를) 가져왔어요.');
  }

  /* 내 단서를 이 카드 위에(「Place 1 of your clues on …」). */
  function effectSelfClueGive(table, seat, item, effect) {
    const spot = tokenSpot(table, item);
    const count = spot ? Math.min(effect.count, seat.clues) : 0;
    if (!count) {
      log(table, '알림 — ' + seat.name + '에게 놓을 단서가 없어요.');
      return;
    }
    seat.clues -= count;
    spot.card.clues = (spot.card.clues || 0) + count;
    log(table, seat.name + ': 단서 ' + count + '을(를) 「' + nameOf(item.code) + '」 위에 놓았어요.');
  }

  /* 「Then, if there are N [per_investigator] resources on him, add him to the victory display」 · 「if there are no clues on her, …」. */
  const SELF_THEN = {
    '승점 더미로': (table, seat, item) => effectSelfTo(table, seat, item, { dest: 'victory' }),
    '게임에서 빼기': (table, seat, item) => effectSelfTo(table, seat, item, { dest: 'gone' }),
    '따로 두기': (table, seat, item) => effectSelfTo(table, seat, item, { dest: 'aside' }),
    조종: effectSelfControl,
    버리기: effectDiscardSelf,
  };

  function effectSelfIf(table, seat, item, effect) {
    const spot = tokenSpot(table, item);
    if (!spot) {
      return;
    }
    const have = spot.card[effect.kind] || 0;
    const need = effect.at * (effect.per ? Math.max(1, table.order.length) : 1);
    if (effect.none ? have === 0 : have >= need) {
      SELF_THEN[effect.then](table, seat, item);
    }
  }

  /* 판정에 실패하면 하는 일을 걸어 둔다(endTest → laterEffects). */
  function effectFailDo(table, seat, item, effect) {
    if (table.test) {
      table.test.failDo = (table.test.failDo || []).concat(laterEntry(table, seat, item, effect));
    }
  }

  /* 「단서 -1인원」: 조사자 수만큼 단서를 낸다(모자라면 있는 만큼 — 단추의 「필요 단서 n인원」이 먼저 막는다). */
  function effectCluesPer(table, seat, item, effect) {
    const count = effect.count * Math.max(1, table.order.length);
    seat.clues = Math.max(0, seat.clues - count);
  }

  /* ── 조각 0791_player_cards.js — 플레이어 카드가 함께 쓰는 일(버린 더미 회수 · 장소/적/자산 고르기 · 공격 막기 · 라운드 보정) ── */
  /* 12-22 망령 「1번 2번 해보고」(자동화 구문이 없던 조사자 덱 카드): 카드마다 코드를 짜지 않고 여러 장이 함께 쓰는 일만 둔다.
     고를 것이 여럿이면 판 위 띠 「결정」에 그림 타일로 쌓고(askOne), 하나뿐이면 바로 한다. 탁자가 대신 고르지 않는다. */
  const STOP_OPTION = { text: '그만', manual: false, effects: [] };

  /* options = [{ text, effects, tile(그림 — { enemy } · { place } · { card, owner } · { who }) }]. 「그만」이 끼면 하나뿐이어도 묻는다. */
  function askOne(table, seat, item, options, none) {
    if (!options.length) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: ' + none);
    } else if (options.length === 1) {
      runEffects(table, seat, item, options[0].effects);
    } else {
      pushDecide(table, seat, item, { options: options.map((option) => Object.assign({ manual: false }, option)), left: 1 });
      log(table, '알림 — 「' + nameOf(item.code) + '」: ' + seat.name + '이(가) 골라 주세요. 판 위 띠의 「결정」.');
    }
  }

  function herePlaces(table, seat, reach) {
    const here = placeOf(table, seat.at);
    const reaches = {
      '이어진 곳까지': () => (here ? [here].concat(neighbors(table, here)) : []),
      '이어진 곳만': () => (here ? neighbors(table, here) : []),
      '2칸': () =>
        here ? Array.from(new Set([here].concat(neighbors(table, here).flatMap((place) => [place].concat(neighbors(table, place)))))) : [],
      '아무 곳': () => table.places,
      '장막 낮은 곳': () => table.places.filter((place) => here && printedShroud(place) < printedShroud(here)),
      '다른 곳': () => table.places.filter((place) => place !== here),
    };
    return reaches[reach]().filter((place) => place.revealed || place === here);
  }

  function isElite(enemy) {
    return hasTraitCode(enemy.code, 'Elite');
  }

  /* ── 단서 · 카드 · 자원 ── */
  /* 「찾았다!」(2레벨) · 답을 찾아서: 단서를 n개, 놓인 장소를 하나씩 골라 발견한다. */
  /* 「한 장소에서 단서 2」(연관성을 찾다 · 첩보 보고서)는 고른 장소에서 모두, 아니면 하나씩 다시 고른다. */
  function discoverSteps(place, effect) {
    const once = { op: 'discoverAt', uid: place.uid };
    if (effect.one) {
      return Array.from({ length: Math.min(effect.count, place.clues) }, () => once);
    }
    return [once].concat(effect.count > 1 ? Object.assign({}, effect, { count: effect.count - 1 }) : []);
  }

  function effectDiscoverPick(table, seat, item, effect) {
    const places = herePlaces(table, seat, effect.reach).filter((place) => place.clues > 0 && !clueBarred(table, place, true));
    const options = places.map((place) => ({
      text: '「' + nameOf(place.code) + '」의 단서 ' + (effect.one ? Math.min(effect.count, place.clues) : 1),
      tile: { place: place.uid },
      effects: discoverSteps(place, effect),
    }));
    askOne(table, seat, item, options, '발견할 단서가 없어요.');
  }

  function effectDiscoverAt(table, seat, item, effect) {
    const place = placeOf(table, effect.uid);
    if (place && place.clues > 0 && !clueBarred(table, place, true)) {
      place.clues -= 1;
      seat.clues += 1;
      log(table, seat.name + ': 「' + nameOf(place.code) + '」에서 단서 1개를 발견했어요.');
    }
  }

  const SEAT_AMOUNTS = { 단서: 'clues', 자원: 'resources', 공포: 'horror', 피해: 'damage' };

  function effectDrawByCount(table, seat, item, effect) {
    const have = seat[SEAT_AMOUNTS[effect.from]] || 0;
    effectDraw(table, seat, item, { count: effect.max ? Math.min(effect.max, have) : have });
  }

  function effectFillUp(table, seat, item, effect) {
    if (effect.what === '자원') {
      seat.resources = Math.max(seat.resources, effect.count);
    } else {
      effectDraw(table, seat, item, { count: Math.max(0, effect.count - seat.hand.length) });
    }
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — ' + (effect.what === '자원' ? '자원을 ' : '손을 ') + effect.count + '까지 채웠어요.');
  }

  /* 심오한 지식 · 파우스트식 거래: 같은 장소의 조사자끼리 하나씩 나눠 갖는다(혼자면 모두 나에게). */
  const SHARE_OPS = { 카드: { op: 'draw', count: 1 }, 자원: { op: 'resources', by: 1 } };

  function effectShareOut(table, seat, item, given) {
    /* 사건 해결: 「장막만큼」 = 내 장소의 장막값. */
    const effect = given.byShroud ? Object.assign({}, given, { byShroud: false, count: testDifficulty(table, 'investigate', seat.at) }) : given;
    const here = standingSeats(table).filter((other) => other.id === seat.id || (seat.at && other.at === seat.at));
    if (here.length === 1) {
      Array.from({ length: effect.count }).forEach(() => runEffects(table, seat, item, [SHARE_OPS[effect.what]]));
      return;
    }
    const rest = effect.count > 1 ? [Object.assign({}, effect, { count: effect.count - 1 })] : [];
    const options = here.map((other) => ({
      text: other.name + '에게 ' + effect.what + ' 1',
      tile: { who: other.id },
      effects: [{ op: 'giveSeat', seat: other.id, does: SHARE_OPS[effect.what] }].concat(rest),
    }));
    askOne(table, seat, item, options, '');
  }

  function effectGiveSeat(table, seat, item, effect) {
    runEffects(table, table.seats[effect.seat], item, [effect.does]);
    log(table, '「' + nameOf(item.code) + '」 — ' + table.seats[effect.seat].name + ': ' + (effect.does.op === 'draw' ? '카드' : '자원') + ' 1.');
  }

  /* 위로의 선율: 같은 장소의 조사자 · 조력자에게 쌓인 피해 · 공포를 하나씩 골라 치유한다. */
  function effectHealPick(table, seat, item, effect) {
    const rest = effect.count > 1 ? [Object.assign({}, effect, { count: effect.count - 1 })] : [];
    const here = standingSeats(table).filter((other) => other.id === seat.id || (seat.at && other.at === seat.at));
    const wounds = here.flatMap((other) =>
      [{ name: other.name, holder: other, id: other.id, tile: { who: other.id } }]
        .concat(
          other.play
            .filter((asset) => hasTraitCode(asset.code, 'Ally'))
            .map((asset) => ({ name: '「' + nameOf(asset.code) + '」', holder: asset, id: asset.uid, tile: { card: asset.code, owner: other.id } })),
        )
        .flatMap((wound) => effect.kinds.filter((kind) => wound.holder[kind] > 0).map((kind) => Object.assign({ kind }, wound))),
    );
    const options = wounds.map((wound) => ({
      text: wound.name + ' ' + TAKE_WORDS[wound.kind] + ' 1 치유',
      effects: [{ op: 'healOne', id: wound.id, kind: wound.kind }].concat(rest),
    }));
    askOne(table, seat, item, options, '치유할 피해 · 공포가 없어요.');
  }

  function effectHealOne(table, seat, item, effect) {
    const holder =
      table.seats[effect.id] ||
      seatList(table)
        .flatMap((other) => other.play)
        .find((asset) => asset.uid === effect.id);
    if (holder && !(table.seats[effect.id] && healBarred(table, holder, effect.kind))) {
      holder[effect.kind] = Math.max(0, (holder[effect.kind] || 0) - 1);
      log(table, seat.name + ': ' + (holder.name || '「' + nameOf(holder.code) + '」') + '의 ' + TAKE_WORDS[effect.kind] + ' 1을 치유했어요.');
    }
  }

  function effectDiscardIntoDeck(table, seat, item) {
    const rest = withoutPlayed(seat.discard, item.code);
    const played = seat.discard.slice(rest.length);
    seat.discard = rest;
    shuffleDeck(table, seat, true);
    seat.discard.push(...played);
  }

  /* ── 자산의 토큰(탄약 · 충전 · 보급 …) ── */
  /* 예비 탄약 · 재충전 · 그림자의 서 · 신속한 재장전 · 밀수품: 특성이 맞고 토큰을 쓰는 자산을 골라 얹는다. */
  function effectAssetTokens(table, seat, item, effect) {
    const owners = effect.here ? standingSeats(table).filter((other) => other.id === seat.id || (seat.at && other.at === seat.at)) : [seat];
    const fits = (asset) =>
      MKH.auto.startingUses(asset.code, 1) > 0 &&
      (!effect.traits.length || effect.traits.some((trait) => hasTraitCode(asset.code, trait))) &&
      (!effect.uses.length || effect.uses.includes(MKH.auto.usesLabel(asset.code)));
    const options = owners.flatMap((owner) =>
      owner.play.filter(fits).map((asset) => ({
        text: '「' + nameOf(asset.code) + '」 (' + (asset.tokens || 0) + ')',
        tile: { card: asset.code, owner: owner.id },
        effects: [{ op: 'assetTokensAt', uid: asset.uid, how: effect.how, by: effect.by }],
      })),
    );
    askOne(table, seat, item, options, '토큰을 얹을 자산이 없어요.');
  }

  const TOKEN_HOW = {
    더하기: (asset, by) => (asset.tokens || 0) + by,
    '두 배': (asset) => (asset.tokens || 0) * 2,
    채우기: (asset, by, table) => Math.max(asset.tokens || 0, MKH.auto.startingUses(asset.code, seatList(table).length)),
  };

  function effectAssetTokensAt(table, seat, item, effect) {
    const asset = seatList(table)
      .flatMap((other) => other.play)
      .find((one) => one.uid === effect.uid);
    if (asset) {
      asset.tokens = TOKEN_HOW[effect.how](asset, effect.by, table);
      log(
        table,
        seat.name + ': 「' + nameOf(asset.code) + '」의 ' + (MKH.auto.usesLabel(asset.code) || '토큰') + '이(가) ' + asset.tokens + '이(가) 됐어요.',
      );
    }
  }

  /* 데이비드 렌필드: 이 카드에 놓인 파멸만큼 자원. */
  function effectResourcesByDoom(table, seat, item) {
    const card = zoneItem(seat, 'play', item.uid) || item;
    seat.resources += card.doom || 0;
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 자원 ' + (card.doom || 0) + '을(를) 얻었어요.');
  }

  /* 월광 의식: 내가 조종하는 카드 한 장의 파멸을 모두 없앤다. */
  function effectClearOwnDoom(table, seat, item) {
    const options = seat.play
      .filter((asset) => asset.doom > 0)
      .map((asset) => ({
        text: '「' + nameOf(asset.code) + '」의 파멸 ' + asset.doom,
        tile: { card: asset.code, owner: seat.id },
        effects: [{ op: 'clearDoomAt', uid: asset.uid }],
      }));
    askOne(table, seat, item, options, '파멸이 놓인 내 카드가 없어요.');
  }

  function effectClearDoomAt(table, seat, item, effect) {
    const asset = zoneItem(seat, 'play', effect.uid);
    if (asset) {
      log(table, seat.name + ': 「' + nameOf(asset.code) + '」의 파멸 ' + asset.doom + '을(를) 없앴어요.');
      asset.doom = 0;
    }
  }

  /* ── 적 ── */
  /* 고른 적(table.target)을 판에서 보낸다 — 버리기 · 조우 덱 섞기 · 덱 밑 · 승점 더미. 「(정예 빼고)」는 후보에서 이미 뺀다. */
  const AWAY_TO = {
    '버린 더미로': (table, code) => table.enc.discard.push(code),
    '조우 덱에 섞기': (table, code) => {
      table.enc.deck.push(code);
      shuffle(table.enc.deck);
    },
    '조우 덱 밑으로': (table, code) => table.enc.deck.push(code),
    '승점 더미로': (table, code) => table.victory.push(code),
  };

  function targetEnemy(table) {
    return table.enemies.find((enemy) => enemy.uid === table.target);
  }

  function effectEnemyAway(table, seat, item, effect) {
    const enemy = targetEnemy(table);
    if (!enemy || (effect.notTrait && hasTraitCode(enemy.code, effect.notTrait))) {
      return;
    }
    const code = MOVE_FROM.enemy(table, { uid: enemy.uid });
    AWAY_TO[effect.to](table, code);
    moveLog(table, seat.name + ': 「' + nameOf(code) + '」 → ' + effect.to + '.', code);
  }

  /* 파멸의 속삭임 「정예면 그 대신 피해 3」. */
  function effectEnemyDown(table, seat, item, effect) {
    const enemy = targetEnemy(table);
    if (enemy && effect.eliteHit && isElite(enemy)) {
      hurtEnemy(table, seat, enemy, effect.eliteHit);
    } else if (enemy) {
      defeatEnemy(table, enemy.uid);
    }
  }

  /* 반박 · 「전부 불어」: 고른 적을 회피한다(정예 빼고 · 다음 정비에 준비 안 함은 카드 글대로). */
  function effectPickedEvade(table, seat, item, effect) {
    const enemy = targetEnemy(table);
    if (!enemy || (effect.notElite && isElite(enemy))) {
      return;
    }
    Object.assign(enemy, { exhausted: true, engaged: '', stayDown: effect.stay });
    log(table, seat.name + ': 「' + nameOf(enemy.code) + '」을(를) 회피했어요(소진 · 교전 해제).');
    evadedForced(table, seat, enemy);
  }

  function effectPickedStrikes(table, seat) {
    const enemy = targetEnemy(table);
    if (enemy) {
      enemyHits(table, enemy, seat);
    }
  }

  function effectHitAllHere(table, seat, item, effect) {
    table.enemies.filter((enemy) => seat.at && enemy.at === seat.at).forEach((enemy) => hurtEnemy(table, seat, enemy, effect.count));
  }

  /* 야바위: 성공한 차이만큼 자원(최대 n). */
  function effectGainByMargin(table, seat, item, effect) {
    const gain = Math.min(effect.max, item.margin || 0);
    seat.resources += gain;
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 자원 ' + gain + '.');
  }

  /* 잠복 공격 · 엿듣기 · 설득 · 심문: 고른 적의 수치로 판정을 연다. 성공한 뒤의 일은 같은 적에게(laterEntry 가 대상을 적어 둔다). */
  const ENEMY_VALUES = {
    전투값: (table, enemy) => testDifficulty(table, 'fight', enemy.uid),
    회피값: (table, enemy) => testDifficulty(table, 'evade', enemy.uid),
    '남은 체력': (table, enemy) => Math.max(0, enemyHealth(table, MKH.data.card(enemy.code) || {}, enemy) - (enemy.damage || 0)),
    체력: (table, enemy) => printedHealth(table, enemy.code),
    '낮은 값': (table, enemy) => Math.min(testDifficulty(table, 'fight', enemy.uid), testDifficulty(table, 'evade', enemy.uid)),
    공포값: (table, enemy) => (MKH.data.card(enemy.code) || {}).enemy_horror || 0,
    피해값: (table, enemy) => (MKH.data.card(enemy.code) || {}).enemy_damage || 0,
  };

  function effectEnemyTest(table, seat, item, effect) {
    const enemy = targetEnemy(table);
    if (!enemy) {
      return;
    }
    startTest(table, seat, effect.skill, '');
    table.test.source = item.code;
    table.test.difficulty = effect.values.reduce((sum, word) => sum + (ENEMY_VALUES[word] ? ENEMY_VALUES[word](table, enemy) : Number(word)), 0);
    log(table, seat.name + ': 「' + nameOf(enemy.code) + '」 — 난이도 ' + table.test.difficulty + '.');
  }

  /* 도발: 같은 장소의 적을 몇이든 골라 교전한다(「그만」까지). 적마다 피해 · 카드가 붙는 판도 있다. */
  function effectEngagePick(table, seat, item, effect) {
    const options = table.enemies
      .filter((enemy) => seat.at && enemy.at === seat.at && enemy.engaged !== seat.id && !isMassive(enemy))
      .map((enemy) => ({
        text: '「' + nameOf(enemy.code) + '」와(과) 교전',
        tile: { enemy: enemy.uid },
        effects: [{ op: 'engageAt', uid: enemy.uid, damage: effect.damage, draw: effect.draw }, effect],
      }));
    if (options.length) {
      askOne(table, seat, item, options.concat(STOP_OPTION), '');
    }
  }

  function effectEngageAt(table, seat, item, effect) {
    const enemy = table.enemies.find((one) => one.uid === effect.uid);
    if (!enemy) {
      return;
    }
    enemy.engaged = seat.id;
    log(table, seat.name + ': 「' + nameOf(enemy.code) + '」와(과) 교전했어요.');
    effectDraw(table, seat, item, { count: effect.draw });
    if (effect.damage) {
      hurtEnemy(table, seat, enemy, effect.damage);
    }
  }

  function hurtEnemy(table, seat, enemy, count) {
    if (enemyImmune(table, enemy)) {
      log(table, '알림 — 「' + nameOf(enemy.code) + '」은(는) 피해를 받지 않아요.');
      return;
    }
    const dealt = cappedDamage(table, enemy, count, false);
    enemy.damage += dealt;
    log(table, seat.name + ': 「' + nameOf(enemy.code) + '」에게 피해 ' + dealt + '.');
    defeatIfDead(table, enemy);
  }

  function testedEnemy(table) {
    return table.test && table.enemies.find((enemy) => enemy.uid === table.test.target);
  }

  function effectHitTested(table, seat, item, effect) {
    const enemy = testedEnemy(table);
    if (enemy) {
      hurtEnemy(table, seat, enemy, effect.count);
    }
  }

  /* 몰래 빠져나가기: 회피한 적(정예 빼고)은 다음 정비에 준비되지 않는다. */
  function effectTestedStaysDown(table) {
    const enemy = testedEnemy(table);
    if (enemy && table.test.kind === 'evade' && !isElite(enemy)) {
      enemy.stayDown = true;
      log(table, '「' + nameOf(enemy.code) + '」은(는) 다음 정비 단계에 준비되지 않아요.');
    }
  }

  function readyEnemies(table) {
    table.enemies.forEach((enemy) => {
      enemy.exhausted = Boolean(enemy.stayDown && enemy.exhausted);
      delete enemy.stayDown;
    });
  }

  /* 미끼와 바꿔치기: 회피한 적(정예 빼고)을 이어진 장소로. */
  function effectTestedMoves(table, seat, item) {
    const enemy = testedEnemy(table);
    const from = enemy && !isElite(enemy) && placeOf(table, enemy.at);
    const options = (from ? neighbors(table, from) : []).map((place) => ({
      text: '「' + nameOf(place.code) + '」(으)로',
      tile: { place: place.uid },
      effects: [{ op: 'enemyMoveAt', uid: enemy.uid, place: place.uid }],
    }));
    if (enemy) {
      askOne(table, seat, item, options, '적을 옮길 수 없어요(정예이거나 이어진 장소가 없어요).');
    }
  }

  function effectEnemyMoveAt(table, seat, item, effect) {
    const enemy = table.enemies.find((one) => one.uid === effect.uid);
    if (enemy) {
      enemy.at = effect.place;
      enemy.engaged = '';
      log(table, '「' + nameOf(enemy.code) + '」을(를) 「' + nameOf(placeOf(table, effect.place).code) + '」(으)로 옮겼어요.');
    }
  }

  function effectDisengageAll(table, seat) {
    const mine = table.enemies.filter((enemy) => enemy.engaged === seat.id);
    mine.forEach((enemy) => (enemy.engaged = ''));
    if (mine.length) {
      log(table, seat.name + ': 적 ' + mine.length + '과(와)의 교전을 풀었어요.');
    }
  }

  /* 도피 · 죽음 모면(적이 없는 곳만) · 행렬을 따라서: 공개된 장소를 골라 옮긴다. */
  function effectMovePick(table, seat, item, effect) {
    const clear = (place) => !effect.empty || !table.enemies.some((enemy) => enemy.at === place.uid);
    const places = table.places.filter((place) => place.revealed && place.uid !== seat.at && clear(place));
    const options = places.map((place) => ({
      text: '「' + nameOf(place.code) + '」(으)로',
      tile: { place: place.uid },
      effects: [{ op: 'moveTo', uid: place.uid }],
    }));
    askOne(table, seat, item, options, '옮겨 갈 공개된 장소가 없어요.');
  }

  function effectMoveTo(table, seat, item, effect) {
    walkSeat(table, seat, effect.uid);
  }

  /* 다이너마이트 폭발: 고른 장소의 적과 조사자 모두에게 피해. */
  function effectBlast(table, seat, item, effect) {
    const options = herePlaces(table, seat, '이어진 곳까지').map((place) => ({
      text: '「' + nameOf(place.code) + '」',
      tile: { place: place.uid },
      effects: [{ op: 'blastAt', uid: place.uid, count: effect.count }],
    }));
    askOne(table, seat, item, options, '고를 장소가 없어요.');
  }

  function effectBlastAt(table, seat, item, effect) {
    table.enemies.filter((enemy) => enemy.at === effect.uid).forEach((enemy) => hurtEnemy(table, seat, enemy, effect.count));
    standingSeats(table)
      .filter((other) => other.at === effect.uid)
      .forEach((other) => {
        other.damage += effect.count;
        log(table, other.name + ': 「' + nameOf(item.code) + '」 — 피해 ' + effect.count + '.');
      });
  }

  /* ── 공격 막기 · 받은 피해 줄이기 ── */
  /* 줄행랑(라운드) · 내분(단계): 그때까지 (정예가 아닌) 적은 이 조사자를 공격하지 못한다. */
  function effectNoAttacks(table, seat, item, effect) {
    seat.noAttacks = { until: effect.until, notElite: effect.notElite, code: item.code };
    log(
      table,
      seat.name +
        ': 「' +
        nameOf(item.code) +
        '」 — 이번 ' +
        effect.until +
        ' 동안 ' +
        (effect.notElite ? '정예가 아닌 ' : '') +
        '적의 공격을 받지 않아요.',
    );
  }

  function attackBarred(table, enemy, seat) {
    return Boolean(seat && seat.noAttacks && !(seat.noAttacks.notElite && isElite(enemy))) || foeCalmed(table, enemy, seat);
  }

  /* 「난 더한 것도 이겨냈어」 · 끝내주는 운 · 인내: 방금 받은 공격의 피해 · 공포를 n까지 무른다. 넘치면 어떻게 나눌지 고른다. */
  function effectSoften(table, seat, item, effect) {
    const attack = table.lastAttack;
    if (!attack || attack.cancelled || attack.seat !== seat.id) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 방금 받은 적의 공격이 없어요. 줄일 피해 · 공포를 − 로 고쳐 주세요.');
      return;
    }
    const splits = Array.from({ length: attack.damage + 1 }, (none, damage) => [
      damage,
      Math.min(attack.horror, Math.min(effect.max, attack.damage + attack.horror) - damage),
    ]).filter(([damage, horror]) => horror >= 0 && damage + horror === Math.min(effect.max, attack.damage + attack.horror));
    const options = splits.map(([damage, horror]) => ({
      text: '피해 ' + damage + ' · 공포 ' + horror + ' 취소',
      effects: [{ op: 'softenBy', damage, horror, gain: effect.gain }],
    }));
    askOne(table, seat, item, options, '줄일 피해 · 공포가 없어요.');
  }

  function effectSoftenBy(table, seat, item, effect) {
    seat.damage = Math.max(0, seat.damage - effect.damage);
    seat.horror = Math.max(0, seat.horror - effect.horror);
    if (table.lastAttack) {
      table.lastAttack.cancelled = true;
    }
    const total = effect.damage + effect.horror;
    seat.resources += effect.gain ? total : 0;
    autoLog(
      table,
      seat.name +
        ': 「' +
        nameOf(item.code) +
        '」 — 피해 ' +
        effect.damage +
        ' · 공포 ' +
        effect.horror +
        ' 취소' +
        (effect.gain ? ', 자원 ' + total : '') +
        '.',
    );
  }

  /* ── 라운드 · 다음 판정 보정 ── */
  /* 투쟁 혹은 도피(공포만큼) · 이를 악물고서: 라운드 끝까지 붙는 능력치. 단계 보정(phaseMods)과 같은 자리에서 센다(phaseMod). */
  function effectRoundBoost(table, seat, item, effect) {
    const by = effect.from === '지식' ? seatStat(seat, 'intellect') : effect.from ? seat[SEAT_AMOUNTS[effect.from]] || 0 : effect.by;
    seat.roundMods = Object.assign({}, seat.roundMods);
    effect.skills.forEach((skill) => (seat.roundMods[skill] = (seat.roundMods[skill] || 0) + by));
    log(
      table,
      seat.name +
        ': 「' +
        nameOf(item.code) +
        '」 — 라운드 끝까지 ' +
        effect.skills.map((skill) => MKH.text.ICONS[skill]).join(' · ') +
        ' ' +
        (by < 0 ? by : '+' + by) +
        '.',
    );
  }

  function effectNextTest(table, seat, item, effect) {
    const field = effect.round ? 'nextTestRound' : 'nextTest';
    seat[field] = (seat[field] || 0) + effect.by;
    log(
      table,
      seat.name + ': 「' + nameOf(item.code) + '」 — 이번 ' + (effect.round ? '라운드' : '단계') + '의 다음 판정에 ' + signedOf(effect.by) + '.',
    );
  }

  function takeNextTest(table, seat) {
    const by = (seat.nextTest || 0) + (seat.nextTestRound || 0);
    if (by) {
      table.test.mod += by;
      log(table, seat.name + ': 걸어 둔 보정 ' + signedOf(by) + '을(를) 이 판정에 더했어요.');
      delete seat.nextTest;
      delete seat.nextTestRound;
    }
  }

  /* 그 때(「단계」 · 「라운드」)가 끝나면 걸어 둔 것을 지운다. */
  function clearTimedEffects(table, until) {
    if (until === '라운드') {
      clearRoundEffects(table);
    } else {
      clearMarks(table, until);
      delete table.holdAgenda;
    }
    seatList(table).forEach((seat) => {
      delete seat.nextTest;
      if (until === '라운드') {
        delete seat.roundMods;
        delete seat.nextTestRound;
        dropBans(seat, '라운드');
      }
      if (seat.noAttacks && (seat.noAttacks.until === until || until === '라운드')) {
        delete seat.noAttacks;
      }
    });
  }

  function effectHarder(table, seat, item, effect) {
    if (table.test) {
      table.test.difficulty += effect.by * (effect.perSeat ? table.order.length : 1);
    }
  }

  /* 짜고 치는 도박: 방금 뽑은 토큰의 − 를 + 로. */
  function effectFlipMinus(table, seat, item) {
    const values = (table.test ? table.drawn : []).map((token) => tokenValue(table, token).value).filter((value) => value < 0);
    if (!values.length) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 뽑은 토큰에 − 보정이 없어요.');
      return;
    }
    const worst = Math.min(...values);
    table.test.mod -= 2 * worst;
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — ' + worst + ' 을(를) +' + -worst + ' 로 바꿨어요(보정 +' + -2 * worst + ').');
  }

  /* ── 이 카드의 자리 ── */
  /* 용감무쌍: 판정에 올린 이 기술을 자산으로 플레이 영역에. */
  function effectCommittedToPlay(table, seat, item) {
    const at = seat.discard.lastIndexOf(item.code);
    if (at >= 0) {
      seat.discard.splice(at, 1);
      putInPlay(table, seat, playItem(table, item.code));
      log(table, seat.name + ': 「' + nameOf(item.code) + '」을(를) 플레이 영역에 놓았어요.');
    }
  }

  /* 뒤통수치기(3레벨) 등 「차례 끝에 손으로 되돌린다」. */
  function effectBackAtTurnEnd(table, seat, item) {
    seat.handBack = (seat.handBack || []).concat(item.code);
    log(table, seat.name + ': 「' + nameOf(item.code) + '」은(는) 차례가 끝나면 손으로 돌아와요.');
  }

  function returnHandBack(table, seat) {
    (seat.handBack || []).forEach((code) => {
      const at = seat.discard.lastIndexOf(code);
      if (at >= 0) {
        seat.hand.push(...seat.discard.splice(at, 1));
        autoLog(table, seat.name + ': 「' + nameOf(code) + '」이(가) 손으로 돌아왔어요.');
      }
    });
    delete seat.handBack;
  }

  /* 방금 낸 사건은 버린 더미 맨 위에 있다 — 「이 카드 게임에서 빼기 · 승점 더미로」가 찾는 자리. */
  function playedSpot(seat, item) {
    const index = seat ? seat.discard.lastIndexOf(item.code) : -1;
    return index >= 0 ? { kind: 'played', seat, index } : null;
  }

  /* 「난 여기서 나가겠어!」: 카드를 내는 데 행동을 이미 썼으니 후퇴는 행동을 더 쓰지 않는다. */
  function effectResign(table, seat) {
    const actions = seat.actions;
    resignSeat(table, seat);
    seat.actions = actions;
  }

  /* 「차이 n 이상이면 <일>」 — 「성공하면 」 뒤에서(판정 차이는 laterEffects 가 item.margin 에). */
  function effectIfMargin(table, seat, item, effect) {
    if ((item.margin || 0) >= effect.at) {
      runEffects(table, seat, item, effect.effects);
    }
  }

  /* ── 조건 따라 붙는 능력치(구문 「조건 능력치: 손 카드 이상 5 = 지식 +1」) ──
     셈은 카드 주인 기준. handOut = 판정에 올려 손에서 빠질 카드 수. */
  const SEAT_COUNTS = {
    '손 카드': (seat, item, handOut) => seat.hand.length - handOut,
    단서: (seat) => seat.clues || 0,
    자원: (seat) => seat.resources || 0,
    '이 카드 파멸': (seat, item) => item.doom || 0,
    '이 카드 공포': (seat, item) => item.horror || 0,
  };

  function condTimes(cond, value) {
    if (cond.kind === 'at') {
      return (cond.more ? value >= cond.value : value <= cond.value) ? 1 : 0;
    }
    const times = Math.floor(value / cond.unit);
    return cond.max ? Math.min(cond.max, times) : times;
  }

  /* 리타 챈들러: 주인과 같은 장소의 조사자 모두에게 붙는 능력치(판정 때만 더한다). */
  function auraBonus(table, seat, skill) {
    return Object.values(table.seats)
      .filter((owner) => owner.at && owner.at === seat.at)
      .flatMap((owner) => owner.play.flatMap((item) => MKH.auto.auraStats(item.code)))
      .filter((line) => line.stat === skill)
      .reduce((sum, line) => sum + line.by, 0);
  }

  /* 반구형 지도 · 다코타 거로펄로: 탁자를 봐야 셀 수 있는 조건(이어진 장소 · 내 장소의 그 특성 적) — 리타 챈들러처럼 판정 때 더한다. */
  const PLACE_COUNTS = [
    [
      /^이어진 장소$/,
      (table, seat) => {
        const here = placeOf(table, seat.at);
        return here ? neighbors(table, here).length : 0;
      },
    ],
    [
      /^내 장소 특성 적 (\S+)$/,
      (table, seat, found) => table.enemies.filter((enemy) => seat.at && enemy.at === seat.at && traitsFit(enemy.code, found[1].split('|'))).length,
    ],
  ];

  function placeStatBonus(table, seat, skill) {
    return seat.play
      .flatMap((item) => MKH.auto.condStats(item.code))
      .filter((line) => line.cond && line.stats.includes(skill))
      .reduce((sum, line) => {
        const [pattern, count] = PLACE_COUNTS.find(([one]) => one.test(line.cond.count)) || [];
        return sum + (pattern ? line.by * condTimes(line.cond, count(table, seat, line.cond.count.match(pattern))) : 0);
      }, 0);
  }

  function condStatBonus(seat, key, testKind, handOut) {
    return [{ code: seat.code }].concat(seat.play, seat.threat || []).reduce(
      (total, item) =>
        total +
        MKH.auto
          .condStats(item.code)
          .filter((line) => line.stats.includes(key) && (!line.during || line.during === testKind) && line.cond && SEAT_COUNTS[line.cond.count])
          .reduce((sum, line) => sum + line.by * condTimes(line.cond, SEAT_COUNTS[line.cond.count](seat, item, handOut)), 0),
      0,
    );
  }

  /* ── 조각 0792_tokens.js — 토큰을 골라 무르기 · 바꾸기 · 여러 개 공개해 고르기 · 판정 밖에서 공개해 보기 ── */
  /* 12-22 망령 「남긴것 자동화 해」: 토큰을 다루는 조사자 카드들. 무른 · 안 고른 토큰은 table.sideTokens 에 두었다가 판정이 끝날 때 주머니로(returnTokens),
     카드가 「그 토큰으로 친다」고 한 가짜 토큰은 table.fakeTokens 에 적어 주머니에 넣지 않는다. 고르는 것은 판 위 띠 「결정」으로 사람이 한다. */
  const TOKEN_GROUPS = {
    기호: (token) => Boolean(MKH.text.ICONS[token]),
    나쁜기호: (token) => SYMBOL_TOKENS.includes(token),
    보통: (token) => token !== 'auto_fail',
    숫자: (token) => !MKH.text.ICONS[token],
  };

  function tokenIn(words, token) {
    return words.some((word) => (TOKEN_GROUPS[word] ? TOKEN_GROUPS[word](token) : word === token));
  }

  function tokenName(token) {
    return MKH.text.ICONS[token] || token;
  }

  /* 뽑은 토큰 자리에서 하나를 꺼낸다. 가짜는 사라지고, 진짜는 옆(side)이나 주머니로. */
  function takeDrawn(table, index, side) {
    const [token] = table.drawn.splice(index, 1);
    if (realTokens(table, [token]).length && !SINGLE_USE_TOKENS.includes(token)) {
      if (side) {
        table.sideTokens = (table.sideTokens || []).concat(token);
      } else {
        table.bag.push(token);
      }
    }
    return token;
  }

  /* 주머니에서 나온 것만(카드가 「그 토큰으로 친다」고 한 가짜는 여기서 사라진다). */
  function realTokens(table, tokens) {
    return tokens.filter((token) => {
      const fake = (table.fakeTokens || []).indexOf(token);
      if (fake >= 0) {
        table.fakeTokens.splice(fake, 1);
      }
      return fake < 0;
    });
  }

  /* 판정이 끝나면: 옆에 둔 토큰은 주머니로, 가짜는 버리고, 남은 토큰 고르기는 지운다. */
  function clearSideTokens(table) {
    table.drawn = realTokens(table, table.drawn);
    table.bag.push(...(table.sideTokens || []).filter((token) => !SINGLE_USE_TOKENS.includes(token)));
    delete table.fakeTokens;
    delete table.sideTokens;
    table.decides = (table.decides || []).filter((entry) => !entry.inTest);
  }

  /* 뽑은 토큰 가운데 하나를 고르게 한다(하나뿐이면 바로). effect 는 고른 자리(index)를 받아 한다. */
  function askDrawn(table, seat, item, fits, effect, none) {
    const options = (table.test ? table.drawn : [])
      .map((token, index) => ({ token, index }))
      .filter(({ token }) => fits(token))
      .map(({ token, index }) => ({ text: '뽑은 토큰 ' + tokenName(token), effects: [Object.assign({ index }, effect)] }));
    askInTest(table, seat, item, options, none);
  }

  /* askOne 과 같지만 판정이 끝나면 사라지는 결정. */
  function askInTest(table, seat, item, options, none) {
    const before = (table.decides || []).length;
    askOne(table, seat, item, options, none);
    (table.decides || []).slice(before).forEach((entry) => (entry.inTest = true));
  }

  function effectTokenRedo(table, seat, item, effect) {
    askDrawn(
      table,
      seat,
      item,
      (token) => !tokenIn(effect.except, token),
      { op: 'tokenRedoAt', then: effect.then, effects: effect.effects },
      '무를 수 있는 토큰이 없어요.',
    );
  }

  function effectTokenRedoAt(table, seat, item, effect) {
    const token = takeDrawn(table, effect.index, false);
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 토큰 ' + tokenName(token) + '을(를) 무르고 다시 뽑아요.');
    const before = table.drawn.length;
    drawToken(table);
    if (effect.effects.length && table.drawn.slice(before).some((fresh) => tokenIn(effect.then, fresh))) {
      runEffects(table, seat, item, effect.effects);
    }
  }

  function effectTokenCancel(table, seat, item, effect) {
    const fits = (token) => !effect.tokens.length || tokenIn(effect.tokens, token);
    askDrawn(table, seat, item, fits, { op: 'tokenCancelAt' }, '무를 토큰이 없어요.');
  }

  /* 무른 뒤 남은 토큰이 없으면 토큰 없이(보정 0) 판정한다. */
  function effectTokenCancelAt(table, seat, item, effect) {
    const token = takeDrawn(table, effect.index, true);
    table.test.noToken = !table.drawn.length;
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 토큰 ' + tokenName(token) + '을(를) 취소했어요(새로 뽑지 않아요).');
  }

  function effectTokenSwap(table, seat, item, effect) {
    askDrawn(
      table,
      seat,
      item,
      (token) => tokenIn(effect.tokens, token),
      { op: 'tokenSwapAt', to: effect.to, back: effect.back },
      '바꿀 토큰이 없어요.',
    );
  }

  function effectTokenSwapAt(table, seat, item, effect) {
    const token = takeDrawn(table, effect.index, true);
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 토큰 ' + tokenName(token) + '을(를) ' + tokenName(effect.to) + ' 토큰으로 쳐요.');
    if (effect.back && SINGLE_USE_TOKENS.includes(token)) {
      table.bag.push(token);
    }
    pretendToken(table, effect.to);
  }

  function pretendToken(table, token) {
    table.fakeTokens = (table.fakeTokens || []).concat(token);
    resolveToken(table, token);
  }

  function effectTokenPretend(table, seat, item, effect) {
    if (table.test && !table.drawn.length) {
      log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 토큰을 뽑지 않고 ' + tokenName(effect.to) + '이(가) 나온 것으로 쳐요.');
      pretendToken(table, effect.to);
    }
  }

  function grabToken(table) {
    return table.bag.splice(Math.floor(Math.random() * table.bag.length), 1)[0];
  }

  /* 올리브 맥브라이드 · 어두운 예언 · 카타리나 소이카 · 모든 역경을 딛고서: 토큰을 여럿 공개해 옆에 두고, 그중에서 적용할 것을 고른다. */
  function effectTokenChoose(table, seat, item, effect) {
    if (!table.test || table.drawn.length) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 토큰을 뽑기 전에 써야 해요.');
      return;
    }
    const count = effect.over ? countOf(table, seat, item, '난이도 초과') + 1 : effect.count;
    const shown = [];
    while (table.bag.length && (effect.until ? !shown.some((token) => tokenIn(['기호'], token)) : shown.length < count)) {
      shown.push(grabToken(table));
    }
    table.sideTokens = (table.sideTokens || []).concat(shown);
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 공개한 토큰: ' + shown.map(tokenName).join(' · ') + '.');
    const last = shown[shown.length - 1];
    const picks = effect.until ? [last].filter(Boolean) : shown;
    askSideToken(table, seat, item, picks, effect.keep, effect.badFirst);
  }

  function askSideToken(table, seat, item, tokens, left, badFirst) {
    const bad = badFirst ? tokens.filter((token) => tokenIn(['나쁜기호'], token)) : [];
    const pool = bad.length ? bad : tokens;
    const options = pool.map((token) => {
      const rest = tokens.slice();
      rest.splice(rest.indexOf(token), 1);
      return { text: tokenName(token) + ' 적용', effects: [{ op: 'tokenUse', token, rest, left: left - 1, badFirst }] };
    });
    askInTest(table, seat, item, options, '고를 토큰이 없어요.');
  }

  function effectTokenUse(table, seat, item, effect) {
    const at = (table.sideTokens || []).indexOf(effect.token);
    if (!table.test || at < 0) {
      return;
    }
    table.sideTokens.splice(at, 1);
    resolveToken(table, effect.token);
    if (effect.left > 0 && effect.rest.length) {
      askSideToken(table, seat, item, effect.rest, effect.left, effect.badFirst);
    }
  }

  /* 「한 장 더!」: 하나 더 공개해 − 를 + 로, 해골이면 자동 실패. */
  function effectTokenMoreFlip(table, seat) {
    if (!table.test || !table.bag.length) {
      return;
    }
    const token = drawToken(table);
    const { value } = tokenValue(table, token);
    if (token === 'skull') {
      table.test.autoFail = true;
      log(table, seat.name + ': 해골이 나와 판정에 자동으로 실패해요.');
    } else if (value < 0) {
      table.test.mod -= 2 * value;
      log(table, seat.name + ': ' + tokenName(token) + '의 ' + value + ' 을(를) +' + -value + ' 로 쳐요.');
    }
  }

  function effectTestWins(table, seat, item, effect) {
    if (table.test) {
      table.test.autoSuccess = true;
      table.test.zeroMargin = effect.zero;
      log(table, '「' + nameOf(item.code) + '」 — 이 판정은 자동으로 성공해요' + (effect.zero ? '(차이 0)' : '') + '.');
    }
  }

  function effectTestNoToken(table, seat, item) {
    if (table.test && !table.drawn.length) {
      table.test.noToken = true;
      log(table, '「' + nameOf(item.code) + '」 — 이 판정은 토큰을 뽑지 않아요.');
    }
  }

  function effectLaterNoToken(table, seat, item, effect) {
    seat.noTokens = effect.until;
    log(
      table,
      seat.name +
        ': 「' +
        nameOf(item.code) +
        '」 — ' +
        (effect.until === '다음 판정' ? '다음 판정에' : '차례가 끝날 때까지 판정에') +
        ' 토큰을 뽑지 않아요.',
    );
  }

  function effectTokenWorth(table, seat, item, effect) {
    const worth = Object.fromEntries(effect.tokens.map((token) => [token, effect.value]));
    if (effect.later) {
      seat.nextFightWorth = worth;
    } else if (table.test) {
      table.test.tokenWorth = Object.assign({}, table.test.tokenWorth, worth);
    }
    log(
      table,
      '「' +
        nameOf(item.code) +
        '」 — ' +
        (effect.later ? '다음 전투' : '이 판정') +
        ' 동안 ' +
        effect.tokens.map(tokenName).join(' · ') +
        ' 토큰은 ' +
        effect.value +
        '로 쳐요.',
    );
  }

  /* 판정을 열 때(startTest): 걸어 둔 「토큰 안 뽑기」 · 「다음 전투 토큰값」 · 차례 보정을 이 판정에. */
  function takeTokenRules(table, seat) {
    if (seat.noTokens) {
      table.test.noToken = true;
      log(table, seat.name + ': 이 판정은 토큰을 뽑지 않아요.');
      if (seat.noTokens === '다음 판정') {
        delete seat.noTokens;
      }
    }
    if (seat.nextFightWorth && table.test.kind === 'fight') {
      table.test.tokenWorth = seat.nextFightWorth;
      delete seat.nextFightWorth;
    }
  }

  /* 그 토큰의 효과를 무시하는 판정인가(저항 · 저격 · 회의론 — 값은 tokenWorth 로). */
  function tokenMuted(table, token) {
    return mutedWorth(table, token) !== undefined;
  }

  function mutedWorth(table, token) {
    if (!table.test) {
      return undefined;
    }
    const set = (table.test.tokenWorth || {})[token];
    const rule = set === undefined && commitRulesNow(table).find((one) => one.tokens.includes(token));
    return rule ? rule.value : set;
  }

  /* 올려 둔 카드들의 「올린 동안: …」(수단 정당화 · 회의론 · 비가 오나 눈이 오나). 「같은 카드 n장」은 그만큼 올렸을 때만. */
  function commitRulesNow(table) {
    const codes = liveCards(table, table.test.endCards || committedCards(table)).map(([, code]) => code);
    return codes.flatMap((code) =>
      MKH.auto.whileCommitted(code).filter((rule) => codes.filter((other) => nameOf(other) === nameOf(code)).length >= rule.copies),
    );
  }

  /* 불길한 예감: 봉인해 둔 토큰이 먼저 나온다. */
  function sealedToken(table) {
    const owner = seatList(table).find((seat) => seat.play.some((item) => (item.sealed || []).length && MKH.auto.sealedFirst(item.code)));
    if (!owner) {
      return '';
    }
    const item = owner.play.find((one) => (one.sealed || []).length && MKH.auto.sealedFirst(one.code));
    const token = item.sealed.shift();
    log(table, '「' + nameOf(item.code) + '」에 봉인한 토큰이 대신 나와요.');
    leaveZone(table, owner, 'play', item.uid, false);
    return token;
  }

  /* ── 판정 밖에서 공개해 보기 ── */
  const PEEK_RUNS = { 하나마다: (count) => count, 있으면: (count) => (count ? 1 : 0), 없으면: (count) => (count ? 0 : 1) };

  function effectTokenShow(table, seat, item, effect) {
    const pool = shuffle(table.bag.slice());
    const stop = effect.until.length ? pool.findIndex((token) => tokenIn(effect.until, token)) : effect.count - 1;
    const shown = pool.slice(0, stop < 0 ? pool.length : stop + 1);
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 공개한 토큰: ' + shown.map(tokenName).join(' · ') + '(주머니로 돌아가요).');
    effect.clauses.forEach((clause) => {
      const count = shown.filter((token) => tokenIn(clause.tokens, token)).length;
      const times = PEEK_RUNS[clause.how] ? PEEK_RUNS[clause.how](count) : 1;
      Array.from({ length: times }).forEach(() => runEffects(table, seat, item, clause.effects));
    });
  }

  /* 헨리 완: 멈출 때까지 하나씩. 공개한 토큰(seen)은 선택지가 들고 다닌다(주머니에는 그대로 — 같은 토큰이 두 번 나오지 않게 뺀 나머지에서 뽑는다). */
  function nextFrom(table, seen) {
    const pool = table.bag.slice();
    seen.forEach((token) => pool.splice(pool.indexOf(token), 1));
    return pool.length ? pool[Math.floor(Math.random() * pool.length)] : '';
  }

  function effectTokenPush(table, seat, item, effect) {
    const token = nextFrom(table, effect.seen);
    const seen = effect.seen.concat(token);
    log(table, seat.name + ': 공개한 토큰 ' + tokenName(token) + '.');
    if (!token || tokenIn(['나쁜기호'], token)) {
      log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 나쁜 기호가 나와 아무 일도 없어요.');
      return;
    }
    askOne(
      table,
      seat,
      item,
      [
        { text: '하나 더 공개(지금 ' + seen.length + '개)', effects: [Object.assign({}, effect, { seen })] },
        { text: '멈추기 — ' + seen.length + '번 받기', effects: seen.flatMap(() => effect.effects) },
      ],
      '',
    );
  }

  /* 21 아니면 버스트: 기호 5 · 자동 실패 10 · 고대 표식 1 또는 11, 숫자는 ± 를 떼고. */
  function jackSum(seen) {
    const base = seen.reduce((sum, token) => {
      if (token === 'elder_sign') {
        return sum + 1;
      }
      if (token === 'auto_fail') {
        return sum + 10;
      }
      return sum + (tokenIn(['나쁜기호'], token) ? 5 : Math.abs(Number(token) || FIXED_TOKEN_VALUES[token] || 0));
    }, 0);
    return seen.includes('elder_sign') && base + 10 <= 21 ? base + 10 : base;
  }

  const JACK_GAINS = { 19: 5, 20: 6, 21: 9 };

  function effectTokenJack(table, seat, item, effect) {
    const token = nextFrom(table, effect.seen);
    const seen = effect.seen.concat(token || []);
    const sum = jackSum(seen);
    const gain = sum > 21 ? 0 : JACK_GAINS[sum] || 4;
    log(table, seat.name + ': 공개한 토큰 ' + seen.map(tokenName).join(' · ') + ' — 합 ' + sum + '.');
    if (sum > 21 || !token) {
      log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 21을 넘어 자원을 못 받아요.');
      return;
    }
    askOne(
      table,
      seat,
      item,
      [
        { text: '하나 더 공개(지금 합 ' + sum + ')', effects: [Object.assign({}, effect, { seen })] },
        { text: '멈추기 — 자원 ' + gain, effects: [{ op: 'resources', by: gain }] },
      ],
      '',
    );
  }

  /* 불길한 예감: 무작위 토큰을 봉인한 채 플레이 영역에. 방금 낸 사건이면 버린 더미에서 옮긴다. */
  function effectSealRandom(table, seat, item) {
    effectCommittedToPlay(table, seat, item);
    const card = seat.play.filter((one) => one.code === item.code).pop();
    if (card && table.bag.length) {
      card.sealed = (card.sealed || []).concat(grabToken(table));
      log(table, seat.name + ': 「' + nameOf(item.code) + '」에 ' + tokenName(card.sealed[card.sealed.length - 1]) + '을(를) 봉인했어요.');
    }
  }

  const TOKEN_EFFECTS = {
    tokenRedo: effectTokenRedo,
    tokenRedoAt: effectTokenRedoAt,
    tokenChoose: effectTokenChoose,
    tokenUse: effectTokenUse,
    tokenCancel: effectTokenCancel,
    tokenCancelAt: effectTokenCancelAt,
    tokenSwap: effectTokenSwap,
    tokenSwapAt: effectTokenSwapAt,
    tokenPretend: effectTokenPretend,
    tokenMore: (table) => table.test && drawToken(table),
    tokenMoreFlip: effectTokenMoreFlip,
    testWins: effectTestWins,
    testNoToken: effectTestNoToken,
    laterNoToken: effectLaterNoToken,
    tokenWorth: effectTokenWorth,
    tokenShow: effectTokenShow,
    tokenPush: effectTokenPush,
    tokenJack: effectTokenJack,
    sealRandom: effectSealRandom,
  };
  Object.assign(CARD_EFFECTS, TOKEN_EFFECTS);

  /* 판정 띠에 뜨는 조건 둘. 내 판정이거나, 남의 판정이라도 내가 이 카드를 올렸을 때. */
  function ownTest(table, seat, card) {
    return (
      Boolean(table.test) && (table.test.seat === seat.id || committedCards(table).some(([owner, code]) => owner === seat && code === card.code))
    );
  }

  Object.assign(NEEDS, {
    needDrawn: (table, card, effect, seat) =>
      ownTest(table, seat, card) &&
      table.drawn.filter((token) => !effect.tokens.length || tokenIn(effect.tokens, token) !== effect.except).length >= effect.count,
    needUndrawn: (table, card, effect, seat) =>
      Boolean(table.test && table.test.seat === seat.id) && !table.drawn.length && !table.test.noToken && !(table.sideTokens || []).length,
  });
  Object.assign(NEED_WORDS, { needDrawn: '그 토큰이 나왔을 때만 써요', needUndrawn: '토큰을 뽑기 전에만 써요' });
  /* ── 조각 0793_player_more.js — 셈만큼 되풀이 · 기본값 바꾸기 · 거리 안의 적 고르기 · 골라 내기 · 밑 카드 ── */
  /* 12-22 망령 「남긴것 자동화 해」: 한 장짜리로 남겼던 조사자 카드들이 함께 쓰는 일. 고르는 것은 판 위 띠 「결정」(그림 타일)으로 사람이 하고,
     탁자가 셀 수 없는 수(이번 차례에 한 행동 …)는 「수 X 고르기」로 묻는다. */

  /* ── 셈 ── */
  function wonBy(table, item) {
    return Math.max(0, item.margin !== undefined ? item.margin : table.margin || 0);
  }

  function lastTokens(table) {
    return table.test ? table.drawn : (table.lastTest || {}).tokens || [];
  }

  function printedHealth(table, code) {
    return enemyHealth(table, MKH.data.card(code) || {});
  }

  function enemyCard(enemy) {
    return MKH.data.card((enemy || {}).code) || {};
  }

  function myCards(seat) {
    return seat.play.map((item) => MKH.data.card(item.code) || {});
  }

  /* 플레이어 카드의 직업 이름들(중립은 빼고 — 겹직업은 둘 다). */
  function myClasses(seat) {
    const all = myCards(seat).flatMap((card) => [card.faction_code, card.faction2_code, card.faction3_code]);
    return new Set(all.filter((name) => name && !['neutral', 'mythos'].includes(name)));
  }

  function arcaneFilled(seat) {
    return myCards(seat).reduce((sum, card) => {
      const found = String(card.real_slot || card.slot || '').match(/(?:Arcane|비전)(?: ?x(\d))?/i);
      return sum + (found ? Number(found[1] || 1) : 0);
    }, 0);
  }

  const ARCANE_SLOTS = 2;
  const COUNT_OF = {
    '성공 차이': (table, seat, item) => wonBy(table, item),
    '판정 차이': (table) => (table.test ? Math.abs(testResult(table).total - table.test.difficulty) : 0),
    난이도: (table) => (table.test ? table.test.difficulty : 0),
    '난이도 초과': (table, seat) =>
      table.test ? Math.max(0, table.test.difficulty - ((MKH.data.card(seat.code) || {})[SEAT_STATS[table.test.skill]] || 0)) : 0,
    장막: (table, seat) => testDifficulty(table, 'investigate', seat.at),
    '고른 적 공포': (table) => enemyCard(targetEnemy(table)).enemy_horror || 0,
    '고른 적 피해 공포': (table) => (enemyCard(targetEnemy(table)).enemy_horror || 0) + (enemyCard(targetEnemy(table)).enemy_damage || 0),
    '고른 적 체력': (table) => (targetEnemy(table) ? printedHealth(table, targetEnemy(table).code) : 0),
    '고른 적 남은 체력': (table) => (targetEnemy(table) ? ENEMY_VALUES['남은 체력'](table, targetEnemy(table)) : 0),
    '고른 적 단서': (table) => (targetEnemy(table) || {}).clues || 0,
    '고른 적 파멸': (table) => (targetEnemy(table) || {}).doom || 0,
    '쓰러뜨린 적 공포': (table) => (MKH.data.card(table.lastDefeated) || {}).enemy_horror || 0,
    '쓰러뜨린 적 체력': (table) => (table.lastDefeated ? printedHealth(table, table.lastDefeated) : 0),
    '피해 공포 중 적은 쪽': (table, seat) => Math.min(seat.damage, seat.horror),
    '내 카드 직업': (table, seat) => myClasses(seat).size,
    '주머니 짝': (table) => Math.min(countOf(table, null, null, '주머니 bless'), countOf(table, null, null, '주머니 curse')),
    '비전 칸': (table, seat) => ARCANE_SLOTS + slotBonus(seat, '비전'),
    '찬 비전 칸': (table, seat) => arcaneFilled(seat),
    '받은 공격': (table, seat) => (table.lastAttack && table.lastAttack.seat === seat.id ? table.lastAttack.damage + table.lastAttack.horror : 0),
    '붙은 카드': (table, seat, item) => ((zoneItem(seat, 'play', item.uid) || {}).attached || []).length,
    '고른 적 받은 피해': (table) => (targetEnemy(table) || {}).damage || 0,
    '버린 더미 같은 카드': (table, seat, item) => seat.discard.filter((code) => nameOf(code) === nameOf(item.code)).length,
    의지: (table, seat) => seatStat(seat, 'willpower'),
    지식: (table, seat) => seatStat(seat, 'intellect'),
    힘: (table, seat) => seatStat(seat, 'combat'),
    민첩: (table, seat) => seatStat(seat, 'agility'),
    '교전 적': (table, seat) => table.enemies.filter((enemy) => enemy.engaged === seat.id).length,
    '내 장소 적': (table, seat) => table.enemies.filter((enemy) => enemy.at === seat.at).length,
    '이어진 공개 장소': (table, seat) => neighbors(table, placeOf(table, seat.at)).filter((place) => place.revealed).length,
    '이 카드 파멸': (table, seat, item) => item.doom || 0,
    '성공 차이 절반': (table, seat, item) => Math.floor(wonBy(table, item) / 2),
    '올린 카드': (table) => ((table.test || {}).endCards || (table.test ? committedCards(table) : [])).length,
    단서: (table, seat) => seat.clues,
    공포: (table, seat) => seat.horror,
    피해: (table, seat) => seat.damage,
  };

  function countOf(table, seat, item, word) {
    if (COUNT_OF[word]) {
      return COUNT_OF[word](table, seat, item);
    }
    /* 「X만큼: …」 — X 를 고른 뒤에는 그대로 수. */
    if (/^\d+$/.test(word)) {
      return Number(word);
    }
    const bag = word.match(/^주머니 (\S+)$/);
    if (bag) {
      return table.bag.filter((token) => tokenIn(bag[1].split(','), token)).length;
    }
    const sealed = word.match(/^봉인한 (\S+)$/);
    if (sealed) {
      return (item.sealed || []).filter((token) => tokenIn(sealed[1].split(','), token)).length;
    }
    const drawn = word.match(/^뽑은 (\S+)$/);
    if (drawn) {
      return lastTokens(table).filter((token) => tokenIn(drawn[1].split(','), token)).length;
    }
    return tailedCount(table, seat, word, item);
  }

  /* 셈 이름을 기록에 적을 때: 카드 번호는 카드 이름으로(「주요사건 옆 54066」 → 「주요사건 옆 「피할 수 없는 죽음」」). */
  function countWord(count) {
    return count.replace(/\b\d{5}[a-z]?\b/g, (code) => '「' + nameOf(code) + '」');
  }

  function effectTimes(table, seat, item, effect) {
    const found = countOf(table, seat, item, effect.count);
    if (found === null) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 「' + countWord(effect.count) + '」을(를) 탁자가 못 세요. 카드 글대로 손으로 해 주세요.');
      return;
    }
    const times = effect.max ? Math.min(effect.max, found) : found;
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — ' + countWord(effect.count) + ' ' + times + '.');
    Array.from({ length: times }).forEach(() => runEffects(table, seat, item, effect.effects));
  }

  /* 「X」 자리에 고른 수를 넣어 읽는다(「3+X」는 더한 수로). */
  function withX(text, value) {
    return MKH.auto.parseSteps(text.replace(/(\d+)\+X/g, (all, base) => String(Number(base) + value)).replace(/X/g, String(value)));
  }

  const PAY_KEYS = { 자원: 'resources', 단서: 'clues', 공포: 'horror', 피해: 'damage' };

  function payStep(kind, count, spend) {
    if (!count) {
      return [];
    }
    if (kind === '단서') {
      return [spend ? { op: 'clues', by: -count } : { op: 'dropClues', count }];
    }
    return [{ op: PAY_KEYS[kind], by: kind === '자원' ? -count : count }];
  }

  function numbers(from, to) {
    return Array.from({ length: Math.max(0, to - from + 1) }, (none, at) => from + at);
  }

  function effectPayX(table, seat, item, effect) {
    const most = ['자원', '단서'].includes(effect.pay) ? Math.min(effect.to, seat[PAY_KEYS[effect.pay]]) : effect.to;
    const options = numbers(effect.from, most).map((value) => ({
      text: effect.pay + ' ' + value + (effect.pay === '단서' ? (effect.spend ? '개 쓰기' : '개를 내 장소에 놓기') : value ? '' : ' (안 냄)'),
      effects: payStep(effect.pay, value, effect.spend).concat(value || /\+X/.test(effect.text) ? withX(effect.text, value) : []),
    }));
    askOne(table, seat, item, options, effect.pay + '이(가) 모자라요.');
  }

  /* 고대 돌 달력: 탁자가 센 수가 X. */
  function effectCountX(table, seat, item, effect) {
    const found = countOf(table, seat, item, effect.count);
    if (found === null) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 「' + countWord(effect.count) + '」을(를) 탁자가 못 세요. 카드 글대로 손으로 해 주세요.');
    } else {
      runEffects(table, seat, item, withX(effect.text, found));
    }
  }

  function effectAskX(table, seat, item, effect) {
    const options = numbers(effect.from, effect.to).map((value) => ({
      text: effect.what + ' ' + value,
      effects: value ? withX(effect.text, value) : [],
    }));
    askOne(table, seat, item, options, '');
  }

  /* 에이스 트리플: 세 장이 저마다 부르니 판정마다 한 번만. */
  function effectIfCopies(table, seat, item, effect) {
    const cards = table.test ? table.test.endCards || committedCards(table) : [];
    const same = cards.filter(([, code]) => nameOf(code) === nameOf(item.code)).length;
    if (same === effect.count && !table.test.copiesDone) {
      table.test.copiesDone = true;
      runEffects(table, seat, item, effect.effects);
    }
  }

  /* ── 능력 ── */
  function effectBaseSet(table, seat, item, effect) {
    const value = effect.half ? Math.floor(seat.resources / 2) : effect.value;
    if (effect.until === '판정') {
      if (table.test) {
        table.test.baseSet = { value, pure: effect.half };
        log(
          table,
          '「' + nameOf(item.code) + '」 — 이 판정의 기본 능력값은 ' + value + (effect.half ? '(자원의 절반 — 만능 아이콘만 세요)' : '') + '.',
        );
      }
      return;
    }
    const skills = effect.skills.length ? effect.skills : table.test ? [table.test.skill] : [];
    seat.baseSets = (seat.baseSets || []).concat(skills.map((skill) => ({ skill, value, until: effect.until })));
    log(
      table,
      seat.name +
        ': 「' +
        nameOf(item.code) +
        '」 — ' +
        effect.until +
        ' 끝까지 ' +
        skills.map((skill) => MKH.text.ICONS[skill]).join(' · ') +
        '의 기본값 ' +
        value +
        '.',
    );
  }

  /* 고난의 시험대: 정해 둔 기본값(없으면 카드에 인쇄된 값). seatStat 이 묻는다. */
  function setBase(seat, key, printed) {
    const set = (seat.baseSets || []).filter((one) => one.skill === key).pop();
    return set ? set.value : printed;
  }

  function effectUseInstead(table, seat, item, effect) {
    seat.instead = Object.assign({}, seat.instead, Object.fromEntries(effect.skills.map((skill) => [skill, effect.to])));
    const skills = effect.skills.map((skill) => MKH.text.ICONS[skill]).join(' · ');
    log(
      table,
      seat.name +
        ': 「' +
        nameOf(item.code) +
        '」 — 라운드 끝까지 ' +
        skills +
        ' 대신 ' +
        MKH.text.ICONS[effect.to] +
        '을(를) 쓸 수 있어요(높은 쪽을 셈).',
    );
  }

  function effectTurnKind(table, seat, item, effect) {
    seat.turnKinds = Object.assign({}, seat.turnKinds, { [effect.kind]: ((seat.turnKinds || {})[effect.kind] || 0) + effect.by });
    log(
      table,
      seat.name + ': 「' + nameOf(item.code) + '」 — 차례가 끝날 때까지 ' + (TEST_KINDS[effect.kind] || ['교섭'])[0] + '에 +' + effect.by + '.',
    );
  }

  /* 판정에 쓰는 능력값: 정해 둔 값(실험 · 재력 과시) · 대신 쓰는 능력(정신력에 달린 문제) · 차례 보정(순찰)까지. */
  function testBase(table, seat, test, handOut) {
    if (test.baseSet && test.baseSet.pure) {
      return test.baseSet.value;
    }
    const stat = (skill) =>
      seatStat(seat, skill, test.kind, handOut) +
      auraBonus(table, seat, skill) +
      placeStatBonus(table, seat, skill) +
      alwaysSeatStat(table, seat, skill);
    const swapped = (seat.instead || {})[test.skill];
    const printed = setBase(seat, test.skill, (MKH.data.card(seat.code) || {})[SEAT_STATS[test.skill]] || 0);
    const base = Math.max(stat(test.skill), swapped ? stat(swapped) : 0) + ((seat.turnKinds || {})[test.kind] || 0);
    return test.baseSet ? Math.max(0, base - printed + test.baseSet.value) : base;
  }

  function effectNextByMargin(table, seat, item, effect) {
    effectNextTest(table, seat, item, { by: Math.min(effect.max, wonBy(table, item)) });
  }

  function effectEasier(table, seat, item, effect) {
    if (table.test) {
      table.test.difficulty = Math.max(0, table.test.difficulty - effect.by);
      log(table, '「' + nameOf(item.code) + '」 — 난이도 −' + effect.by + ' → ' + table.test.difficulty + '.');
    }
  }

  function effectMarginBy(table, seat, item, effect) {
    if (table.test) {
      table.test.marginBy = (table.test.marginBy || 0) + effect.by;
      log(table, '「' + nameOf(item.code) + '」 — 성공한 차이 ' + (effect.by > 0 ? '+' : '−') + Math.abs(effect.by) + '.');
    }
  }

  /* 판정을 끝낼 때 적어 둔다 — 「그러면서 배우는 거지」 · 신념의 증표가 다시 열고 그 토큰을 센다. */
  const KEEP_FOR_RETEST = ['onSymbol', 'onFail', 'onSuccess', 'successDo', 'failDo', 'amount', 'noOutcome', 'source'];

  function rememberTest(table, result) {
    const test = table.test;
    const kept = Object.fromEntries(KEEP_FOR_RETEST.filter((key) => test[key] !== undefined).map((key) => [key, test[key]]));
    table.lastTest = {
      kind: test.kind,
      skill: test.skill,
      seat: test.seat,
      target: test.target,
      difficulty: test.difficulty,
      failed: result.drawn && !result.success,
      amount: testAmount(table),
      short: shortfall(table),
      total: result.fail ? 0 : result.total,
      tokens: table.drawn.concat(table.sideTokens || []),
      kept,
    };
  }

  function effectRetest(table, seat, item, effect) {
    const last = table.lastTest;
    const tester = last && table.seats[last.seat];
    if (!tester || !last.failed || table.test) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 다시 할 실패한 판정이 없어요.');
      return;
    }
    const actions = tester.actions;
    startTest(table, tester, last.kind, last.target);
    tester.actions = actions;
    Object.assign(table.test, last.kept, { skill: last.skill, difficulty: last.difficulty });
    table.test.mod += effect.by;
    log(table, tester.name + ': 「' + nameOf(item.code) + '」 — 방금 실패한 판정을 다시 해요' + (effect.by ? '(+' + effect.by + ')' : '') + '.');
  }

  function effectPhaseAll(table, seat, item, effect) {
    standingSeats(table).forEach((one) => {
      const key = effect.span === '라운드' ? 'roundMods' : 'phaseMods';
      one[key] = Object.assign({}, one[key]);
      effect.mods.forEach(([skill, by]) => (one[key][skill] = (one[key][skill] || 0) + by));
    });
    const words = effect.mods.map(([skill, by]) => MKH.text.ICONS[skill] + ' ' + (by > 0 ? '+' : '−') + Math.abs(by)).join(' · ');
    log(table, '「' + nameOf(item.code) + '」 — 이번 ' + effect.span + ' 동안 조사자 모두 ' + words + '.');
  }

  function seatsNear(table, seat, reach) {
    const here = placeOf(table, seat.at);
    const uids = reach === '1칸' && here ? [here].concat(neighbors(table, here)).map((place) => place.uid) : [seat.at];
    return standingSeats(table).filter((one) => !reach || one === seat || uids.includes(one.at));
  }

  /* 판정이 열려 있는데 또 판정을 여는 일이면 줄을 세운다(크툴루 덱 — 여러 면이 저마다 판정을 시킨다). */
  function effectAsSeat(table, seat, item, effect) {
    const one = table.seats[effect.seat];
    if (table.test && hasTestEffect(effect.effects)) {
      queueTest(table, one, item, effect.effects);
      return;
    }
    runEffects(table, one, item, effect.effects);
  }

  /* 12-22 크툴루 덱 「의지가 가장 높은 조사자가 …」: 그 능력이 가장 높은(낮은) 사람 — 같으면 고르고, 여기 아무도 없으면 「없으면」. */
  function effectTopSeat(table, seat, item, effect) {
    const here = effect.here ? hereOf(table, item) : null;
    const pool = standingSeats(table).filter((one) => !effect.here || (here && one.at === here.uid));
    if (!pool.length) {
      runEffects(table, seat, item, effect.none);
      return;
    }
    const score = (one) => PREY_VALUES[effect.skill](one) * (effect.most ? 1 : -1);
    const best = Math.max(...pool.map(score));
    const options = pool
      .filter((one) => score(one) === best)
      .map((one) => ({ text: one.name, tile: { who: one.id }, effects: [{ op: 'asSeat', seat: one.id, effects: effect.effects }] }));
    askOne(table, seat || pool[0], item, options, '');
  }

  function effectToSeat(table, seat, item, effect) {
    const pool = seatsNear(table, seat, effect.reach);
    if (effect.all) {
      pool.forEach((one) => runEffects(table, one, item, effect.effects));
      return;
    }
    const options = pool.map((one) => ({
      text: one.name,
      tile: { who: one.id },
      effects: [{ op: 'asSeat', seat: one.id, effects: effect.effects }],
    }));
    askOne(table, seat, item, options, '');
  }

  /* ── 적 고르기 ── */
  const ENEMY_REACH = { 여기: 0, '1칸': 1, '2칸': 2, '2칸 공개': 2 };

  function enemiesWithin(table, seat, reach) {
    if (reach === '교전') {
      return table.enemies.filter((enemy) => enemy.engaged === seat.id);
    }
    if (reach === '아무 곳' || reach === '다른 곳') {
      return table.enemies.filter((enemy) => enemy.at && (reach === '아무 곳' || enemy.at !== seat.at));
    }
    const here = placeOf(table, seat.at);
    const far = here ? distancesFrom(table, [here]) : new Map();
    const open = (enemy) => !/공개/.test(reach) || (placeOf(table, enemy.at).revealed && enemy.at !== seat.at);
    return table.enemies.filter((enemy) => far.has(enemy.at) && far.get(enemy.at) <= ENEMY_REACH[reach] && open(enemy));
  }

  function effectWithEnemy(table, seat, item, effect) {
    const pool = enemiesWithin(table, seat, effect.reach)
      .filter((enemy) => !effect.notElite || !isElite(enemy))
      .filter((enemy) => !effect.trait || hasTraitCode(enemy.code, effect.trait));
    askOne(table, seat, item, enemyOptions(pool, effect.effects), '고를 적이 없어요.');
  }

  function enemyOptions(enemies, effects) {
    return enemies.map((enemy) => ({
      text: '「' + nameOf(enemy.code) + '」',
      tile: { enemy: enemy.uid },
      effects: [{ op: 'onEnemy', uid: enemy.uid, effects }],
    }));
  }

  /* 고른 적을 대상(table.target)으로 두고 뒤의 일을 한다. */
  function effectOnEnemy(table, seat, item, effect) {
    const before = table.target;
    table.target = effect.uid;
    runEffects(table, seat, item, effect.effects);
    if (before) {
      table.target = before;
    } else {
      delete table.target;
    }
  }

  /* 「고른 적 …」 일들은 고른 적이 아직 판에 있을 때만 한다. */
  function picked(run) {
    return (table, seat, item, effect) => {
      const enemy = targetEnemy(table);
      if (enemy) {
        run(table, seat, enemy, effect, item);
      }
    };
  }

  function engageNow(table, seat, enemy) {
    if (!isMassive(enemy)) {
      enemy.engaged = seat.id;
      log(table, seat.name + ': 「' + nameOf(enemy.code) + '」와(과) 교전했어요.');
    }
  }

  const effectPullEnemy = picked((table, seat, enemy) => {
    enemy.at = seat.at;
    log(table, '「' + nameOf(enemy.code) + '」을(를) ' + seat.name + '의 장소로 불러왔어요.');
    engageNow(table, seat, enemy);
  });

  const effectChaseEnemy = picked((table, seat, enemy) => {
    if (enemy.at !== seat.at) {
      walkSeat(table, seat, enemy.at);
    }
    if (seat.at === enemy.at) {
      engageNow(table, seat, enemy);
    }
  });

  const effectSwapEnemy = picked((table, seat, enemy) => {
    const [mine, theirs] = [seat.at, enemy.at];
    Object.assign(enemy, { at: mine, engaged: '' });
    moveSeat(table, seat, theirs, false);
    log(table, seat.name + ': 「' + nameOf(enemy.code) + '」와(과) 자리를 바꿨어요.');
  });

  /* 가장 짧은 길로 한 칸씩. 갈림길이면 고르게 한다. 닿으면 멈춘다. */
  const effectTowardEnemy = picked((table, seat, enemy, effect, item) => {
    const here = placeOf(table, seat.at);
    if (!here || enemy.at === seat.at || effect.steps < 1) {
      return;
    }
    const steps = stepsToward(table, here, [enemy.at]);
    const rest = { op: 'onEnemy', uid: enemy.uid, effects: [Object.assign({}, effect, { steps: effect.steps - 1 })] };
    const options = steps.map((place) => ({
      text: '「' + nameOf(place.code) + '」(으)로',
      tile: { place: place.uid },
      effects: [{ op: 'moveTo', uid: place.uid }].concat(effect.clue ? { op: 'discoverAt', uid: place.uid } : [], rest),
    }));
    askOne(table, seat, item, options, '그 적에게 가는 길을 못 찾았어요.');
  });

  const effectNudgePicked = picked((table, seat, enemy, effect, item) => {
    const from = !isElite(enemy) && placeOf(table, enemy.at);
    const reach = effect.anywhere ? table.places.filter((place) => place !== from) : from && neighbors(table, from);
    const options = (from ? reach : []).map((place) => ({
      text: '「' + nameOf(place.code) + '」(으)로',
      tile: { place: place.uid },
      effects: [{ op: 'enemyMoveAt', uid: enemy.uid, place: place.uid }],
    }));
    if (from) {
      askOne(table, seat, item, options, '이어진 장소가 없어요.');
    }
  });

  const effectTestPicked = picked((table, seat, enemy, effect, item) => {
    if (table.test) {
      log(table, '알림 — 지금 판정을 끝낸 뒤 「' + nameOf(enemy.code) + '」에게 ' + TEST_KINDS[effect.kind][0] + '을(를) 해 주세요.');
      return;
    }
    const actions = seat.actions;
    startTest(table, seat, effect.kind, enemy.uid);
    seat.actions = actions;
    table.test.skill = effect.skill || table.test.skill;
    table.test.source = item.code;
  });

  const effectTapPicked = picked((table, seat, enemy, effect) => {
    enemy.exhausted = true;
    enemy.stayDown = effect.stay && !isElite(enemy);
    log(table, seat.name + ': 「' + nameOf(enemy.code) + '」을(를) 소진했어요(교전은 그대로).');
  });

  /* 적에 그때까지 붙는 것(냉담 · 글 없음 · 수치). enemyBonus · foeKeyword · enemyImmune 이 읽는다. */
  const effectMarkPicked = picked((table, seat, enemy, effect, item) => {
    const mark = { until: effect.until, what: effect.what, mods: {} };
    if (effect.what === '전투 0') {
      mark.mods.fight = -testDifficulty(table, 'fight', enemy.uid);
    }
    Array.from(effect.what.matchAll(/(전투|회피|체력|피해|공포) -(\d+|차이)/g)).forEach(([, word, count]) => {
      mark.mods[MARK_KEYS[word]] = -(count === '차이' ? wonBy(table, item) : Number(count));
    });
    /* 체력은 1 밑으로 내려가지 않는다(약화). */
    if (mark.mods.health) {
      mark.mods.health = Math.max(mark.mods.health, Math.min(0, 1 - enemyHealth(table, enemyCard(enemy), enemy)));
    }
    enemy.marks = (enemy.marks || []).concat(mark);
    log(table, '「' + nameOf(enemy.code) + '」 — ' + effect.until + '까지 ' + effect.what.replace('차이', String(wonBy(table, item))) + '.');
    if (effect.what === '냉담') {
      enemy.engaged = '';
    }
  });
  const MARK_KEYS = { 전투: 'fight', 회피: 'evade', 체력: 'health', 피해: 'damage', 공포: 'horror' };

  function marksOf(enemy, what) {
    return (enemy.marks || []).some((mark) => mark.what === what);
  }

  function markBonus(enemy, key) {
    return (enemy.marks || []).reduce((sum, mark) => sum + (mark.mods[key] || 0), 0);
  }

  /* 이 적 하나의 키워드: 붙은 표시(냉담 · 글 없음)를 먼저 본다. */
  function foeKeyword(table, enemy, word) {
    if (marksOf(enemy, word)) {
      return true;
    }
    if (marksOf(enemy, word + ' 없음')) {
      return false;
    }
    const always = alwaysWord(table, enemy, word);
    return always ? always === 'gain' : !marksOf(enemy, '글 없음') && enemyKeyword(table, enemy.code, word);
  }

  function clearMarks(table, until) {
    table.enemies
      .filter((enemy) => (enemy.marks || []).some((mark) => mark.until === until))
      .forEach((enemy) => {
        enemy.marks = enemy.marks.filter((mark) => mark.until !== until);
        log(table, '「' + nameOf(enemy.code) + '」 — ' + until + '까지 붙었던 효과가 끝났어요.');
      });
  }

  /* 카나마고스의 지팡이: 따로 둔 결속 카드(그 특성)를 고른 적에. */
  const effectBondPicked = picked((table, seat, enemy, effect, item) => {
    const pool = table.aside.filter((code) => hasTraitCode(code, effect.trait));
    const options = (effect.random ? shuffle(pool.slice()).slice(0, 1) : Array.from(new Set(pool))).map((code) => ({
      text: '「' + nameOf(code) + '」',
      tile: { card: code, owner: seat.id },
      effects: [{ op: 'onEnemy', uid: enemy.uid, effects: [{ op: 'bondAt', code }] }],
    }));
    askOne(table, seat, item, options, '따로 둔 그 카드가 없어요.');
  });

  const effectBondAt = picked((table, seat, enemy, effect) => {
    const at = table.aside.indexOf(effect.code);
    if (at >= 0) {
      table.aside.splice(at, 1);
      attachToCard(table, enemy, effect.code, seat.id);
      log(table, seat.name + ': 「' + nameOf(effect.code) + '」을(를) 「' + nameOf(enemy.code) + '」에 붙였어요.');
    }
  });

  /* 적에 붙은 카드의 규칙(구문 「붙은 적: 공격 안 함 …」 — 심연의 부패 · 녹색 부패 · 진홍색 부패 · 호박색 부패). */
  function attachedRule(enemy, rule) {
    return (enemy.attached || []).some((card) => MKH.auto.hostRules(card.code).includes(rule));
  }

  function attachedRoundEnd(table) {
    table.enemies
      .filter((enemy) => attachedRule(enemy, '라운드 끝 피해 1'))
      .forEach((enemy) => {
        enemy.damage += 1;
        autoLog(table, '「' + nameOf(enemy.code) + '」 — 붙은 카드로 피해 1.');
        defeatIfDead(table, enemy);
      });
  }

  const ROT_GAIN_MAX = 5;

  function attachedDefeat(table, enemy) {
    const card = (enemy.attached || []).find((one) => MKH.auto.hostRules(one.code).includes('쓰러지면 자원'));
    const owner = card && table.seats[card.owner];
    if (owner) {
      const gain = Math.min(ROT_GAIN_MAX, printedHealth(table, enemy.code));
      owner.resources += gain;
      autoLog(table, owner.name + ': 「' + nameOf(card.code) + '」 — 자원 ' + gain + '.');
    }
  }

  /* 내 피해(공포)를 적에게: 어떻게 나눌지 여럿이면 고른다. */
  function effectPassHurt(table, seat, item, effect) {
    const enemy = effect.tested ? testedEnemy(table) : targetEnemy(table);
    if (!enemy) {
      return;
    }
    const most = isElite(enemy) ? effect.elite : effect.count;
    const have = { damage: effect.from === '공포' ? 0 : seat.damage, horror: effect.from === '피해' ? 0 : seat.horror };
    const total = Math.min(most, have.damage + have.horror);
    const options = numbers(0, total)
      .map((damage) => ({ damage, horror: total - damage }))
      .filter((split) => total && split.damage <= have.damage && split.horror <= have.horror)
      .map((split) => ({
        text: [split.damage && '피해 ' + split.damage, split.horror && '공포 ' + split.horror].filter(Boolean).join(' · ') + '을(를) 옮기기',
        effects: [Object.assign({ op: 'passHurtAt', uid: enemy.uid }, split)],
      }));
    askOne(table, seat, item, options, '옮길 피해 · 공포가 없어요.');
  }

  function effectPassHurtAt(table, seat, item, effect) {
    const enemy = table.enemies.find((one) => one.uid === effect.uid);
    if (enemy) {
      seat.damage -= effect.damage;
      seat.horror -= effect.horror;
      hurtEnemy(table, seat, enemy, effect.damage + effect.horror);
    }
  }

  function effectSplitHits(table, seat, item, effect) {
    const pool = enemiesWithin(table, seat, effect.near ? '1칸' : '여기');
    const rest = effect.count > 1 ? [Object.assign({}, effect, { count: effect.count - 1 })] : [];
    const options = pool.map((enemy) => ({
      text: '「' + nameOf(enemy.code) + '」에게 피해 1 (남은 ' + effect.count + ')',
      tile: { enemy: enemy.uid },
      effects: [{ op: 'onEnemy', uid: enemy.uid, effects: [{ op: 'hurtPicked', count: 1, elite: 0 }] }].concat(rest),
    }));
    askOne(table, seat, item, options, '피해를 줄 적이 없어요.');
  }

  function effectOthersOff(table, seat, item, effect) {
    const target = table.test ? table.test.target : '';
    table.enemies
      .filter((enemy) => enemy.engaged === seat.id && enemy.uid !== target)
      .forEach((enemy) => {
        enemy.engaged = '';
        enemy.exhausted = enemy.exhausted || effect.evade;
        log(table, seat.name + ': 「' + nameOf(enemy.code) + (effect.evade ? '」을(를) 회피했어요.' : '」와(과)의 교전을 풀었어요.'));
      });
  }

  /* ── 조우 덱에서 적 고르기 ── */
  function effectHuntDeck(table, seat, item, effect) {
    const isFoe = (code) => enemyCard({ code }).type_code === 'enemy' && !(effect.notElite && hasTraitCode(code, 'Elite'));
    const deck = effect.top ? table.enc.deck.slice(0, effect.top) : table.enc.deck;
    const pool = Array.from(new Set(deck.concat(effect.discard ? table.enc.discard : []).filter(isFoe)));
    const options = pool.map((code) => ({
      text: '「' + nameOf(code) + '」',
      tile: { card: code },
      effects: [Object.assign({}, effect, { op: 'huntTake', code })],
    }));
    if (!options.length) {
      shuffle(table.enc.deck);
    }
    askOne(table, seat, item, options, '그런 적이 없어요(조우 덱은 섞었어요). 카드의 「없으면」 글이 있으면 손으로 해 주세요.');
  }

  function effectHuntTake(table, seat, item, effect) {
    const pile = [table.enc.deck, table.enc.discard].find((codes) => codes.includes(effect.code));
    if (!pile) {
      return;
    }
    pile.splice(pile.indexOf(effect.code), 1);
    shuffle(table.enc.deck);
    const old = new Set(table.enemies.map((enemy) => enemy.uid));
    drawThisFor(table, seat, effect.code);
    const fresh = table.enemies.find((enemy) => !old.has(enemy.uid));
    if (!fresh) {
      return;
    }
    if (effect.how !== '뽑기') {
      table.spawnAsk = (table.spawnAsk || []).filter((ask) => ask.uid !== fresh.uid);
      Object.assign(fresh, { at: seat.at, engaged: seat.id, exhausted: effect.how === '소진 교전' });
      log(table, seat.name + ': 「' + nameOf(fresh.code) + '」이(가) ' + (fresh.exhausted ? '소진된 채 ' : '') + '교전한 채 나타났어요.');
    }
    effectOnEnemy(table, seat, item, { uid: fresh.uid, effects: effect.effects });
  }

  /* ── 이동 ── */
  function walkPlaces(table, seat, effect) {
    const here = placeOf(table, seat.at);
    if (/^\d칸$/.test(effect.reach)) {
      const far = here ? distancesFrom(table, [here]) : new Map();
      return table.places.filter((place) => far.get(place.uid) > 0 && far.get(place.uid) <= parseInt(effect.reach, 10));
    }
    if (effect.reach === '이어진 곳') {
      return here ? neighbors(table, here) : [];
    }
    return table.places.filter((place) => place !== here && Boolean(place.revealed) === (effect.reach === '공개된 곳'));
  }

  function effectWalkPick(table, seat, item, effect) {
    /* 재빠름: 성공한 차이만큼(최대 3번). */
    const left = effect.margin ? Math.min(3, wonBy(table, item)) : effect.left;
    if (!left) {
      return;
    }
    const rest = left > 1 ? [Object.assign({}, effect, { left: left - 1, margin: false })] : [];
    const options = walkPlaces(table, seat, effect)
      .filter((place) => !effect.open || place.revealed)
      .map((place) => ({
        text: '「' + nameOf(place.code) + '」(으)로',
        tile: { place: place.uid },
        effects: [{ op: 'walkTo', uid: place.uid, quiet: effect.quiet }].concat(rest),
      }));
    askOne(table, seat, item, options.length ? options.concat(STOP_OPTION) : [], '옮겨 갈 장소가 없어요.');
  }

  function effectWalkTo(table, seat, item, effect) {
    const mine = new Set(table.enemies.filter((enemy) => enemy.engaged === seat.id).map((enemy) => enemy.uid));
    walkSeat(table, seat, effect.uid);
    if (effect.quiet) {
      table.enemies.filter((enemy) => enemy.engaged === seat.id && !mine.has(enemy.uid)).forEach((enemy) => (enemy.engaged = ''));
    }
  }

  /* ── 골라 내기 ── */
  const PLAY_PILES = {
    손: (table, seat) => [[seat, 'hand']],
    '버린 더미': (table, seat) => [[seat, 'discard']],
    '버린 더미 맨 위': (table, seat) => [[seat, 'discard']],
    '모두의 버린 더미': (table) => seatList(table).map((one) => [one, 'discard']),
    덱: (table, seat) => [[seat, 'deck']],
    '덱과 버린 더미': (table, seat) => [
      [seat, 'deck'],
      [seat, 'discard'],
    ],
  };

  /* 그 더미의 카드들: [{ code, owner, pile }] (같은 카드는 하나만). 「덱 위 9장」은 위에서 그만큼. */
  function cardsIn(table, seat, from, fits) {
    const top = from.match(/^덱 위 (\d+)장$/);
    const piles = top ? PLAY_PILES.덱(table, seat) : PLAY_PILES[from](table, seat);
    const seen = new Set();
    return piles.flatMap(([owner, pile]) =>
      owner[pile]
        .slice(0, top ? Number(top[1]) : owner[pile].length)
        .filter((code) => fits(code) && !seen.has(owner.id + pile + code) && seen.add(owner.id + pile + code))
        .map((code) => ({ code, owner, pile })),
    );
  }

  function traitsFit(code, traits) {
    return !traits.length || traits.some((trait) => hasTraitCode(code, trait));
  }

  function putCost(seat, code, cost, margin) {
    const printed = Math.max(0, Number((MKH.data.card(code) || {}).cost) || 0);
    const cut = cost === '그대로' ? 0 : cost === '-X' ? seat.backCost || 0 : cost === '-차이' ? margin || 0 : Number(cost.slice(1)) || 0;
    return cost ? Math.max(0, printed - cut) : 0;
  }

  function effectPutPick(table, seat, item, effect) {
    const pool = cardsIn(
      table,
      seat,
      effect.from,
      (code) => (MKH.data.card(code) || {}).type_code === 'asset' && !isWeakness(code) && traitsFit(code, effect.traits),
    ).filter(({ code }) => putCost(seat, code, effect.cost, wonBy(table, item)) <= seat.resources);
    const options = pool.map(({ code, owner, pile }) => ({
      text: '「' + nameOf(code) + '」' + (effect.cost ? ' (자원 ' + putCost(seat, code, effect.cost, wonBy(table, item)) + ')' : ''),
      tile: { card: code, owner: owner.id },
      effects: [{ op: 'putTake', code, owner: owner.id, pile, cost: putCost(seat, code, effect.cost, wonBy(table, item)), after: effect.after }],
    }));
    if (/^덱/.test(effect.from) && !options.length) {
      shuffle(seat.deck);
    }
    askOne(table, seat, item, options, '들일 자산이 없어요(특성 · 자원을 봐 주세요).');
  }

  function effectPutTake(table, seat, item, effect) {
    const pile = table.seats[effect.owner][effect.pile];
    const at = pile.indexOf(effect.code);
    if (at < 0) {
      return;
    }
    pile.splice(at, 1);
    if (effect.pile === 'deck') {
      shuffle(pile);
    }
    seat.resources -= effect.cost;
    const card = withCustomBonus(seat, playItem(table, effect.code));
    putInPlay(table, seat, card);
    log(
      table,
      seat.name + ': 「' + nameOf(effect.code) + '」을(를) 플레이 영역에 들였어요' + (effect.cost ? '(자원 ' + effect.cost + ')' : '') + '.',
    );
    if (effect.after === '이 카드에 얹기') {
      card.rides = item.uid;
    } else if (effect.after) {
      seat.putBacks = (seat.putBacks || []).concat({ uid: card.uid, after: effect.after });
      log(table, '「' + nameOf(effect.code) + '」 — ' + effect.after + '.');
    }
  }

  /* 교묘한 술책 · 거울상 · 우연한 만남: 때가 되면 아직 플레이 중인 그 자산을 손 · 덱 · 버린 더미로. */
  const PUT_BACK = {
    '차례 끝에 손으로': (table, seat, uid) => leaveZone(table, seat, 'play', uid, true),
    '라운드 끝에 버리기': (table, seat, uid) => leaveZone(table, seat, 'play', uid, false),
    '라운드 끝에 덱에 섞기': (table, seat, uid) => {
      leaveZone(table, seat, 'play', uid, true);
      seat.deck.push(seat.hand.pop());
      shuffle(seat.deck);
    },
  };

  function putBacksDue(table, seat, when) {
    const due = (seat.putBacks || []).filter((one) => one.after.startsWith(when));
    seat.putBacks = (seat.putBacks || []).filter((one) => !due.includes(one));
    due.filter((one) => zoneItem(seat, 'play', one.uid)).forEach((one) => PUT_BACK[one.after](table, seat, one.uid));
    if (!seat.putBacks.length) {
      delete seat.putBacks;
    }
  }

  /* 골라 손에 들면 그 카드에 「행동 없이 · 비용 −n」이 걸려 손 카드 창에서 전처럼 낸다(대상 고르기 · 판정이 그대로 되게). 낸 뒤 갈 곳은 seat.afterPlay. */
  function effectFetchPlay(table, seat, item, effect) {
    const fits = (code) =>
      (!effect.type || (MKH.data.card(code) || {}).type_code === effect.type) &&
      (MKH.data.card(code) || {}).type_code !== 'skill' &&
      !isWeakness(code) &&
      traitsFit(code, effect.traits);
    const found = cardsIn(table, seat, effect.from, fits).filter(({ code, pile }) => pile !== 'discard' || code !== item.code);
    /* 웬디의 부적: 버린 더미의 맨 위 사건 하나만. */
    const topmost = seat.discard.filter(fits).pop();
    const pool = effect.from === '버린 더미 맨 위' ? found.filter(({ code }) => code === topmost) : found;
    const options = pool.map(({ code, pile }) => ({
      text: '「' + nameOf(code) + '」',
      tile: { card: code, owner: seat.id },
      effects: [{ op: 'fetchTake', code, pile, by: effect.by, after: effect.after, paid: effect.paid }],
    }));
    askOne(table, seat, item, options, '고를 카드가 없어요.');
  }

  function effectFetchTake(table, seat, item, effect) {
    const at = seat[effect.pile].indexOf(effect.code);
    if (at < 0) {
      return;
    }
    seat[effect.pile].splice(effect.pile === 'discard' ? seat.discard.lastIndexOf(effect.code) : at, 1);
    if (effect.pile === 'deck') {
      shuffle(seat.deck);
    }
    seat.hand.push(effect.code);
    seat.nextCuts = (seat.nextCuts || []).concat({ by: effect.by, type: '', traits: [], from: item.code, free: !effect.paid, code: effect.code });
    if (effect.after) {
      seat.afterPlay = (seat.afterPlay || []).concat({ code: effect.code, to: effect.after });
    }
    log(
      table,
      '알림 — ' +
        seat.name +
        ': 「' +
        nameOf(effect.code) +
        '」을(를) 손에 들었어요. 손에서 눌러 바로 내 주세요(' +
        (effect.paid ? '행동은 전처럼' : '행동 없이') +
        (effect.by ? ' · 비용 −' + effect.by : '') +
        ').',
    );
  }

  /* 낸 사건을 버린 더미 대신 둘 곳(걸어 둔 것이 있을 때) — 낸 효과까지 하고 나서. */
  const AFTER_PLAY = {
    '덱 밑으로': (table, seat, code) => seat.deck.push(code),
    '덱에 섞기': (table, seat, code) => {
      seat.deck.push(code);
      shuffle(seat.deck);
    },
    '게임에서 빼기': (table, seat, code) => (seat.removed = (seat.removed || []).concat(code)),
  };

  function settleAfterPlay(table, seat, code) {
    const mine = (seat.afterPlay || []).find((one) => one.code === code);
    const always = (MKH.data.card(code) || {}).type_code === 'event' && seat.play.some((item) => MKH.auto.eventsToBottom(item.code));
    const to = mine ? mine.to : always ? '덱 밑으로' : '';
    if (mine) {
      seat.afterPlay = seat.afterPlay.filter((one) => one !== mine);
    }
    const at = to ? seat.discard.lastIndexOf(code) : -1;
    if (at >= 0) {
      seat.discard.splice(at, 1);
      AFTER_PLAY[to](table, seat, code);
      autoLog(table, seat.name + ': 낸 「' + nameOf(code) + '」 — ' + to + '.');
    }
  }

  function effectAssetBack(table, seat, item, effect) {
    const options = seat.play
      .filter((asset) => asset.uid !== item.uid && !isPermanent(asset.code) && traitsFit(asset.code, effect.traits))
      .map((asset) => ({
        text: '「' + nameOf(asset.code) + '」',
        tile: { card: asset.code, owner: seat.id },
        effects: [{ op: 'assetBackAt', uid: asset.uid }],
      }));
    askOne(table, seat, item, options, '손으로 되돌릴 자산이 없어요.');
  }

  function effectAssetBackAt(table, seat, item, effect) {
    const asset = zoneItem(seat, 'play', effect.uid);
    if (asset) {
      seat.backCost = Math.max(0, Number((MKH.data.card(asset.code) || {}).cost) || 0);
      leaveZone(table, seat, 'play', effect.uid, true);
    }
  }

  /* ── 올린 카드 · 손 · 밑 카드 ── */
  function effectCommitBack(table, seat, item, effect) {
    if (!table.test) {
      return;
    }
    const ended = Boolean(table.test.endCards);
    const mine = ([owner, code]) => effect.all || (owner === seat && (MKH.data.card(code) || {}).type_code === 'skill');
    const others = (table.test.endCards || committedCards(table)).filter((entry) => mine(entry) && entry[1] !== item.code);
    if (effect.all) {
      others.forEach(([owner, code]) => (ended ? backToHand(table, owner, code) : keepLater(table, owner, code)));
      return;
    }
    const options = others.map(([owner, code]) => ({
      text: '「' + nameOf(code) + '」',
      tile: { card: code, owner: owner.id },
      effects: [{ op: ended ? 'commitBackAt' : 'commitKeep', code }],
    }));
    askOne(table, seat, item, options, '돌려받을 다른 기술 카드가 없어요.');
  }

  function keepLater(table, owner, code) {
    table.test.keep = (table.test.keep || []).concat({ seat: owner.id, code });
    log(table, owner.name + ': 「' + nameOf(code) + '」은(는) 판정이 끝나면 손으로 돌아와요.');
  }

  function backToHand(table, owner, code) {
    const at = owner ? owner.discard.lastIndexOf(code) : -1;
    if (at >= 0) {
      owner.hand.push(...owner.discard.splice(at, 1));
      autoLog(table, owner.name + ': 올린 「' + nameOf(code) + '」이(가) 손으로 돌아왔어요.');
    }
  }

  /* 판정을 끝낼 때 버린 더미로 간 뒤 손으로 되돌릴 카드들(시행착오 · 천구 도해서). */
  function keepCommitted(table, result) {
    (table.test.keep || [])
      .filter((one) => !one.onSuccess || result.success)
      .forEach((one) => {
        const owner = table.seats[one.seat];
        const at = one.to ? owner.discard.lastIndexOf(one.code) : -1;
        if (at >= 0) {
          owner.discard.splice(at, 1);
          AFTER_PLAY[one.to](table, owner, one.code);
          autoLog(table, owner.name + ': 올린 「' + nameOf(one.code) + '」 — ' + one.to + '.');
        } else if (!one.to) {
          backToHand(table, owner, one.code);
        }
      });
  }

  function effectCommitLater(table, seat, item, effect) {
    if (table.test) {
      const to = effect.to === '손으로' ? '' : effect.to;
      table.test.keep = (table.test.keep || []).concat({ seat: seat.id, code: item.code, onSuccess: effect.onSuccess, to });
      log(table, seat.name + ': 「' + nameOf(item.code) + '」은(는) 판정이 끝나면' + (effect.onSuccess ? '(성공하면) ' : ' ') + effect.to + '.');
    }
  }

  /* ── 자산 고르기(재충전 · 심야 근무 …) ── */
  /* 12-22 망령 「더 자동화 해 남은 것도」: 고른 자산에 할 일을 할 수 없는 자산은 고르기 창에 띄우지 않는다(토큰 빼기 = 토큰 있는 것 · 버리기 = 영구 아닌 것 …). */
  const ASSET_SUITS = {
    assetTokens: (asset, effect) => (asset.tokens || 0) > 0 || (effect.by > 0 && MKH.auto.startingUses(asset.code, 1) > 0),
    assetCash: (asset) => (asset.tokens || 0) > 0,
    assetGive: (asset) => !(MKH.data.card(asset.code) || {}).permanent,
    assetOnto: (asset, effect) => !effect.under || !(MKH.data.card(asset.code) || {}).permanent,
    assetDo: (asset, effect) => (effect.what === '준비' ? asset.exhausted : !(MKH.data.card(asset.code) || {}).permanent),
  };

  function assetSuits(asset, effects) {
    return effects.every((effect) => !ASSET_SUITS[effect.op] || ASSET_SUITS[effect.op](asset, effect));
  }

  function withAssetOptions(table, seat, item, effect) {
    const owners = effect.here ? seatsNear(table, seat, '같은 장소') : [seat];
    return owners.flatMap((owner) =>
      owner.play
        .filter((asset) => asset.uid !== item.uid && (MKH.data.card(asset.code) || {}).type_code === 'asset' && traitsFit(asset.code, effect.traits))
        .filter((asset) => assetSuits(asset, effect.effects))
        .map((asset) => ({
          text: '「' + nameOf(asset.code) + '」',
          tile: { card: asset.code, owner: owner.id },
          effects: [{ op: 'onAsset', owner: owner.id, uid: asset.uid, effects: effect.effects }],
        })),
    );
  }

  function effectWithAsset(table, seat, item, effect) {
    askOne(table, seat, item, withAssetOptions(table, seat, item, effect), '고를 자산이 없어요.');
  }

  function effectOnAsset(table, seat, item, effect) {
    table.pickedAsset = { owner: effect.owner, uid: effect.uid };
    runEffects(table, seat, item, effect.effects);
    delete table.pickedAsset;
  }

  function pickedAsset(run) {
    return (table, seat, item, effect) => {
      const at = table.pickedAsset;
      const asset = at && zoneItem(table.seats[at.owner], 'play', at.uid);
      if (asset) {
        run(table, table.seats[at.owner], asset, effect);
      }
    };
  }

  const ASSET_DOES = {
    버리기: (table, owner, asset) => leaveZone(table, owner, 'play', asset.uid, false),
    손으로: (table, owner, asset) => {
      owner.backCost = Math.max(0, Number((MKH.data.card(asset.code) || {}).cost) || 0);
      leaveZone(table, owner, 'play', asset.uid, true);
    },
    준비: (table, owner, asset) => (asset.exhausted = false),
    소진: (table, owner, asset) => (asset.exhausted = true),
  };

  function effectSourceSpend(table, seat, item, effect) {
    const source = table.test && seat.play.find((one) => one.uid === table.test.sourceUid || one.code === table.test.source);
    if (source) {
      source.tokens = Math.max(0, (source.tokens || 0) + effect.by);
      log(table, seat.name + ': 「' + nameOf(source.code) + '」의 토큰 ' + signedOf(effect.by) + '(지금 ' + source.tokens + ').');
    } else {
      log(table, '알림 — 판정에 쓴 카드의 토큰 ' + signedOf(effect.by) + '을(를) 고쳐 주세요.');
    }
  }

  function effectBondedHere(table, seat, item, effect) {
    const card = zoneItem(seat, 'play', item.uid);
    const found = table.aside.filter((code) => code === effect.code);
    if (card && found.length) {
      table.aside = table.aside.filter((code) => code !== effect.code);
      card.attached = (card.attached || []).concat(found.map((code) => ({ code, owner: seat.id })));
      log(table, seat.name + ': 「' + nameOf(effect.code) + '」 ' + found.length + '장을 「' + nameOf(card.code) + '」에 붙였어요.');
    }
  }

  function effectAttachedToDeck(table, seat, item) {
    const card = zoneItem(seat, 'play', item.uid);
    const one = card && (card.attached || []).pop();
    if (one) {
      seat.deck.push(one.code);
      shuffle(seat.deck);
      log(table, seat.name + ': 「' + nameOf(item.code) + '」에 붙은 카드 한 장을 덱에 섞었어요.');
    }
  }

  function tuckTo(table, seat, item, code) {
    const card = zoneItem(seat, 'play', item.uid);
    if (!card) {
      return false;
    }
    card.attached = (card.attached || []).concat({ code, owner: seat.id, hidden: true });
    log(table, seat.name + ': 카드 한 장을 「' + nameOf(card.code) + '」 밑에 놓았어요(' + card.attached.length + '장).');
    return true;
  }

  function handOptions(seat, item, fits, effectOf) {
    const seen = new Set();
    return seat.hand
      .filter((code) => fits(code) && !seen.has(code) && seen.add(code))
      .map((code) => ({ text: '「' + nameOf(code) + '」', tile: { card: code, owner: seat.id }, effects: effectOf(code) }));
  }

  function effectTuckHand(table, seat, item, effect) {
    const options = handOptions(
      seat,
      item,
      (code) => !effect.safe || !isWeakness(code),
      (code) => [{ op: 'tuckAt', code }],
    );
    askOne(table, seat, item, options, '손에 그런 카드가 없어요.');
  }

  function effectHandToDeckPick(table, seat, item, effect) {
    seat.mixed = effect.again ? seat.mixed : 0;
    const next = Object.assign({}, effect, { again: true });
    const done = { text: '그만 — 덱 섞기', effects: [{ op: 'deckShuffled' }].concat(effect.effects) };
    const options = handOptions(
      seat,
      item,
      (code) => !isWeakness(code),
      (code) => [{ op: 'handIntoDeck', code }, next],
    );
    pushDecide(table, seat, item, { options: options.concat(done).map((one) => Object.assign({ manual: false }, one)), left: 1 });
  }

  function effectBurnHand(table, seat, item, effect) {
    const rest = effect.count > 1 ? [Object.assign({}, effect, { count: effect.count - 1 })] : [];
    const options = handOptions(
      seat,
      item,
      () => true,
      (code) => [{ op: 'handDrop', code }].concat(effect.effects, rest),
    );
    askOne(table, seat, item, options.length ? options.concat(STOP_OPTION) : [], '손에 카드가 없어요.');
  }

  function effectSwapTop(table, seat, item) {
    const options = handOptions(
      seat,
      item,
      () => true,
      (code) => [{ op: 'swapTopAt', code }],
    );
    askOne(table, seat, item, seat.deck.length ? options : [], '바꿀 카드가 없어요.');
  }

  function assistWith(table, seat, code, onSuccess) {
    table.test.assist = (table.test.assist || []).concat({ seat: seat.id, code });
    if (onSuccess) {
      table.test.keep = (table.test.keep || []).concat({ seat: seat.id, code, onSuccess: true });
    }
    log(table, seat.name + ': 「' + nameOf(code) + '」을(를) 판정에 올렸어요.');
  }

  function effectUseTucked(table, seat, item, effect) {
    const card = zoneItem(seat, 'play', item.uid);
    const options = ((card && card.attached) || []).map((one, index) => ({
      text: '「' + nameOf(one.code) + '」',
      tile: { card: one.code, owner: seat.id },
      effects: [{ op: 'tuckedOut', index, draw: effect.draw }],
    }));
    askOne(table, seat, item, options, '밑에 카드가 없어요.');
  }

  function effectTuckedOut(table, seat, item, effect) {
    const card = zoneItem(seat, 'play', item.uid);
    const [one] = card ? card.attached.splice(effect.index, 1) : [];
    if (!one) {
      return;
    }
    if (effect.draw || !table.test) {
      seat.hand.push(one.code);
      log(table, seat.name + ': 「' + nameOf(item.code) + '」 밑의 카드를 뽑았어요.');
    } else {
      assistWith(table, seat, one.code, true);
    }
  }

  /* ── 파멸 · 장막 · 쓰러짐 ── */
  function doomHolders(table) {
    const decks = agendaDecks(table).map((name) => ({ holder: table[name], text: '주요사건', tile: {} }));
    return decks
      .concat(table.enemies.map((enemy) => ({ holder: enemy, text: '「' + nameOf(enemy.code) + '」', tile: { enemy: enemy.uid } })))
      .concat(table.places.map((place) => ({ holder: place, text: '「' + nameOf(place.code) + '」', tile: { place: place.uid } })))
      .concat(
        seatList(table).flatMap((seat) =>
          seat.play
            .concat(seat.threat)
            .map((card) => ({ holder: card, text: '「' + nameOf(card.code) + '」', tile: { card: card.code, owner: seat.id } })),
        ),
      )
      .filter((one) => one.holder && one.holder.doom > 0);
  }

  function effectDoomAway(table, seat, item, effect) {
    const rest = effect.count > 1 ? [Object.assign({}, effect, { count: effect.count - 1 })] : [];
    const options = doomHolders(table).map((one, at) => ({
      text: one.text + '의 파멸 1',
      tile: one.tile.enemy || one.tile.place || one.tile.card ? one.tile : { plain: '주요사건의 파멸 1' },
      effects: [{ op: 'doomOffAt', at }].concat(rest),
    }));
    askOne(table, seat, item, options, '파멸이 놓인 카드가 없어요.');
  }

  function effectDoomOffAt(table, seat, item, effect) {
    const one = doomHolders(table)[effect.at];
    if (one) {
      one.holder.doom -= 1;
      log(table, seat.name + ': 「' + nameOf(item.code) + '」 — ' + one.text + '에서 파멸 1을 뺐어요.');
    }
  }

  function effectShroudDown(table, seat, item, effect) {
    const place = placeOf(table, seat.at);
    const by = effect.margin ? wonBy(table, item) : effect.by;
    if (!place || !by) {
      return;
    }
    place.shroudBy = (place.shroudBy || 0) - by;
    if (effect.until !== '계속') {
      table.shroudBacks = (table.shroudBacks || []).concat({ uid: place.uid, by, until: effect.until });
    }
    log(
      table,
      '「' +
        nameOf(place.code) +
        '」의 장막값 ' +
        (by > 0 ? '−' : '+') +
        Math.abs(by) +
        (effect.until === '계속' ? '' : ' (' + effect.until + ' 끝까지)') +
        '.',
    );
  }

  function clearShrouds(table, until) {
    (table.shroudBacks || [])
      .filter((one) => one.until === until)
      .forEach((one) => {
        const place = placeOf(table, one.uid);
        if (place) {
          place.shroudBy = (place.shroudBy || 0) + one.by;
        }
      });
    table.shroudBacks = (table.shroudBacks || []).filter((one) => one.until !== until);
  }

  function effectSlayEngaged(table, seat) {
    table.enemies.filter((enemy) => enemy.engaged === seat.id && !isElite(enemy)).forEach((enemy) => defeatEnemy(table, enemy.uid));
  }

  /* 「차례 끝까지」로 걸어 둔 것을 거둔다(endTurn). */
  function clearTurnEffects(table, seat) {
    clearMarks(table, '차례');
    clearShrouds(table, '차례');
    seat.baseSets = (seat.baseSets || []).filter((one) => one.until !== '차례');
    delete seat.turnKinds;
    delete seat.noTokens;
    putBacksDue(table, seat, '차례 끝');
  }

  /* 운명의 파도 · 줄행랑: 이번 라운드가 끝날 때 하는 일(seat.roundEnd — 정비를 마칠 때). */
  function effectAtRoundEnd(table, seat, item, effect) {
    seat.roundEnd = (seat.roundEnd || []).concat({ code: item.code, text: effect.text });
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 라운드가 끝날 때 할 일을 적어 두었어요(' + effect.text + ').');
  }

  function roundEndDue(table, seat) {
    const due = seat.roundEnd || [];
    delete seat.roundEnd;
    due.forEach((one) => {
      autoLog(table, seat.name + ': 「' + nameOf(one.code) + '」 — 라운드가 끝날 때의 일.');
      runEffects(table, seat, { code: one.code, uid: '' }, MKH.auto.parseSteps(one.text));
    });
  }

  /* 안티키티라 기계: 다음 차례에 행동 더(「행동 -1 다음 차례까지」의 반대 — seat.actionDebt 를 덜어 둔다). */
  function effectActionBonus(table, seat, item, effect) {
    seat.actionDebt = (seat.actionDebt || 0) - effect.count;
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 다음 차례에 행동 ' + (effect.count > 0 ? '+' : '−') + Math.abs(effect.count) + '.');
  }

  /* 불안한 평화: 이번 라운드의 신화 단계 조우 카드 뽑기를 건너뛴다(06 drawEncounterForAll). */
  function effectSkipDraw(table, seat, item) {
    table.skipDraw = { round: table.round, code: item.code };
    log(table, '「' + nameOf(item.code) + '」 — 이번 신화 단계에는 조우 카드를 뽑지 않아요.');
  }

  /* 재활용: 버린 더미의 자산을 골라 게임에서 빼고 인쇄 비용만큼 자원. */
  function effectScrapAsset(table, seat, item, effect) {
    const pool = cardsIn(table, seat, '버린 더미', (code) => (MKH.data.card(code) || {}).type_code === 'asset' && traitsFit(code, effect.traits));
    const options = pool.map(({ code }) => ({
      text: '「' + nameOf(code) + '」 (자원 ' + putCost(seat, code, '그대로') + ')',
      tile: { card: code, owner: seat.id },
      effects: [{ op: 'scrapAt', code }],
    }));
    askOne(table, seat, item, options, '버린 더미에 그 자산이 없어요.');
  }

  function effectScrapAt(table, seat, item, effect) {
    const at = seat.discard.lastIndexOf(effect.code);
    if (at >= 0) {
      seat.discard.splice(at, 1);
      seat.removed = (seat.removed || []).concat(effect.code);
      seat.resources += putCost(seat, effect.code, '그대로');
      log(
        table,
        seat.name + ': 「' + nameOf(effect.code) + '」을(를) 게임에서 빼고 자원 ' + putCost(seat, effect.code, '그대로') + '을(를) 얻었어요.',
      );
    }
  }

  /* 정교한 교란: 가까운 적마다 뒤의 일(고르는 일이면 적마다 하나씩). */
  function effectEachEnemy(table, seat, item, effect) {
    const before = table.target;
    enemiesWithin(table, seat, effect.reach).forEach((enemy) => {
      table.target = enemy.uid;
      runEffects(table, seat, item, effect.effects);
    });
    table.target = before;
  }

  /* 쫓느냐 쫓기느냐: 교전하지 않은 적마다 사냥꾼처럼 가장 가까운 조사자 쪽으로 한 걸음(첫 걸음이 갈리면 알림만). */
  function effectFoesStep(table, seat, item, effect) {
    const goals = standingSeats(table)
      .map((one) => one.at)
      .filter(Boolean);
    table.enemies
      .filter((enemy) => enemy.at && !table.seats[enemy.engaged] && !(effect.notElite && isElite(enemy)))
      .forEach((enemy) => {
        hunterMoves(table, enemy, goals);
        engageIfAlone(table, enemy, null);
      });
  }

  /* 괴수의 본질: 조우 덱 위 n장 중 하나를 골라 (고른 조사자가) 뽑고 나머지는 버린다. */
  function effectEncTopPick(table, seat, item, effect) {
    const codes = table.enc.deck.slice(0, effect.count);
    const options = codes.map((code, at) => ({
      text: '「' + nameOf(code) + '」',
      tile: { card: code },
      effects: [{ op: 'encTopTake', codes, at }],
    }));
    askOne(table, seat, item, options, '조우 덱이 비었어요.');
  }

  function effectEncTopTake(table, seat, item, effect) {
    effect.codes.forEach((code) => {
      const at = table.enc.deck.indexOf(code);
      if (at >= 0) {
        table.enc.deck.splice(at, 1);
      }
    });
    table.enc.discard.push(...effect.codes.filter((code, at) => at !== effect.at));
    drawThisFor(table, seat, effect.codes[effect.at]);
  }

  /* 매혹적인 발견: 덱 위 n장 중 몇 장을 하나씩 골라 손으로, 다 고르면 덱을 섞는다. */
  function effectTopPick(table, seat, item, effect) {
    const codes = effect.codes || seat.deck.slice(0, effect.count);
    const fits = (code) => (!effect.type || (MKH.data.card(code) || {}).type_code === effect.type) && traitsFit(code, effect.traits || []);
    const done = effect.bury ? [] : [{ op: 'deckShuffled' }];
    const options = codes.map((code, at) => {
      if (!fits(code)) {
        return null;
      }
      const rest = codes.filter((one, index) => index !== at);
      const next = effect.left > 1 && rest.length ? [Object.assign({}, effect, { codes: rest, left: effect.left - 1 })] : done;
      return { text: '「' + nameOf(code) + '」', tile: { card: code, owner: seat.id }, effects: [{ op: 'deckTake', code }].concat(next) };
    });
    const found = options.filter(Boolean);
    if (!found.length) {
      log(table, seat.name + ': 덱 위 ' + codes.length + '장에 맞는 카드가 없어요' + (effect.bury ? '.' : ' — 덱을 섞었어요.'));
      seat.deck = effect.bury ? seat.deck : shuffle(seat.deck);
      return;
    }
    askOne(table, seat, item, found, '');
  }

  function effectDeckTake(table, seat, item, effect) {
    const at = seat.deck.indexOf(effect.code);
    if (at >= 0) {
      seat.hand.push(...seat.deck.splice(at, 1));
      moveLog(table, seat.name + ': 덱에서 「' + nameOf(effect.code) + '」을(를) 손으로 가져왔어요.', effect.code, { seat });
    }
  }

  /* 꿈을 따라서: 조사자마다 덱 위에서 한 장씩 모은 더미를 여럿 만들어 하나를 고른다 — 고른 더미는 각자 손으로, 남은 더미의 약점은 덱에, 나머지는 게임에서 뺀다. */
  function effectThreePiles(table, seat, item, effect) {
    const piles = numbers(0, effect.rounds - 1).map((round) =>
      standingSeats(table)
        .filter((one) => one.deck[round])
        .map((one) => [one.id, one.deck[round]]),
    );
    const options = piles
      .map((pile, at) => ({
        text: pile.map(([id, code]) => table.seats[id].name + ' 「' + nameOf(code) + '」').join(' · '),
        effects: [{ op: 'pileChosen', piles, at }],
      }))
      .filter((option) => option.text);
    askOne(table, seat, item, options, '덱이 비었어요.');
  }

  function effectPileChosen(table, seat, item, effect) {
    effect.piles.flat().forEach(([id]) => table.seats[id].deck.shift());
    effect.piles.forEach((pile, at) =>
      pile.forEach(([id, code]) => {
        const owner = table.seats[id];
        if (at === effect.at) {
          owner.hand.push(code);
        } else if (isWeakness(code)) {
          owner.deck.push(code);
          shuffle(owner.deck);
        } else {
          owner.removed = (owner.removed || []).concat(code);
        }
      }),
    );
    log(table, '「' + nameOf(item.code) + '」 — 고른 더미를 각자 손으로 가져가고, 나머지는 게임에서 뺐어요(약점은 덱에 섞음).');
    effect.piles[effect.at]
      .filter(([, code]) => isWeakness(code))
      .forEach(([id, code]) =>
        log(table, '알림 — ' + table.seats[id].name + ': 뽑은 「' + nameOf(code) + '」은(는) 약점이에요. 손에서 눌러 처리해 주세요.'),
      );
  }

  /* 관찰하기 좋은 위치: 다른 장소의 단서를 내 장소로. */
  function effectClueHere(table, seat, item, effect) {
    const options = table.places
      .filter((place) => place.uid !== seat.at && place.clues > 0)
      .map((place) => ({
        text: '「' + nameOf(place.code) + '」에서',
        tile: { place: place.uid },
        effects: [{ op: 'clueFrom', uid: place.uid, count: effect.count }],
      }));
    askOne(table, seat, item, options.length ? options.concat(STOP_OPTION) : [], '옮겨 올 단서가 없어요.');
  }

  function effectClueFrom(table, seat, item, effect) {
    const from = placeOf(table, effect.uid);
    const here = placeOf(table, seat.at);
    if (from && here) {
      const count = Math.min(effect.count, from.clues || 0);
      from.clues -= count;
      here.clues = (here.clues || 0) + count;
      log(table, '「' + nameOf(from.code) + '」의 단서 ' + count + '개를 「' + nameOf(here.code) + '」(으)로 옮겼어요.');
    }
  }

  function clearRoundEffects(table) {
    clearMarks(table, '라운드');
    clearShrouds(table, '라운드');
    roundCalmEnds(table);
    attachedRoundEnd(table);
    seatList(table).forEach((seat) => {
      delete seat.baseSets;
      delete seat.instead;
      putBacksDue(table, seat, '라운드 끝');
      roundEndDue(table, seat);
    });
  }

  Object.assign(CARD_EFFECTS, {
    times: effectTimes,
    assetDoom: pickedAsset((table, owner, asset, effect) => (asset.doom = Math.max(0, (asset.doom || 0) + effect.by))),
    eachEnemy: effectEachEnemy,
    foesStep: effectFoesStep,
    encTopPick: effectEncTopPick,
    encTopTake: effectEncTopTake,
    topPick: effectTopPick,
    deckTake: effectDeckTake,
    threePiles: effectThreePiles,
    pileChosen: effectPileChosen,
    clueHere: effectClueHere,
    clueFrom: effectClueFrom,
    atRoundEnd: effectAtRoundEnd,
    actionBonus: effectActionBonus,
    skipDraw: effectSkipDraw,
    countX: effectCountX,
    scrapAsset: effectScrapAsset,
    scrapAt: effectScrapAt,
    payX: effectPayX,
    askX: effectAskX,
    ifCopies: effectIfCopies,
    baseSet: effectBaseSet,
    useInstead: effectUseInstead,
    turnKind: effectTurnKind,
    nextByMargin: effectNextByMargin,
    easier: effectEasier,
    marginBy: effectMarginBy,
    retest: effectRetest,
    phaseAll: effectPhaseAll,
    toSeat: effectToSeat,
    topSeat: effectTopSeat,
    asSeat: effectAsSeat,
    withEnemy: effectWithEnemy,
    onEnemy: effectOnEnemy,
    pullEnemy: effectPullEnemy,
    chaseEnemy: effectChaseEnemy,
    swapEnemy: effectSwapEnemy,
    towardEnemy: effectTowardEnemy,
    hurtPicked: picked((table, seat, enemy, effect) => hurtEnemy(table, seat, enemy, effect.elite && isElite(enemy) ? effect.elite : effect.count)),
    doomPicked: picked((table, seat, enemy, effect) => (enemy.doom = Math.max(0, (enemy.doom || 0) + effect.by))),
    tapPicked: effectTapPicked,
    testPicked: effectTestPicked,
    nudgePicked: effectNudgePicked,
    markPicked: effectMarkPicked,
    freePicked: picked((table, seat, enemy) => (enemy.engaged = '')),
    bondPicked: effectBondPicked,
    bondAt: effectBondAt,
    passHurt: effectPassHurt,
    passHurtAt: effectPassHurtAt,
    splitHits: effectSplitHits,
    othersOff: effectOthersOff,
    huntDeck: effectHuntDeck,
    huntTake: effectHuntTake,
    walkPick: effectWalkPick,
    walkTo: effectWalkTo,
    putPick: effectPutPick,
    putTake: effectPutTake,
    fetchPlay: effectFetchPlay,
    fetchTake: effectFetchTake,
    assetBack: effectAssetBack,
    assetBackAt: effectAssetBackAt,
    commitBack: effectCommitBack,
    commitKeep: (table, seat, item, effect) => table.test && keepLater(table, seat, effect.code),
    commitBackAt: (table, seat, item, effect) => backToHand(table, seat, effect.code),
    tuckHand: effectTuckHand,
    tuckAt: (table, seat, item, effect) => tuckTo(table, seat, item, effect.code) && pickFromHand(table, seat, effect.code),
    handToDeckPick: effectHandToDeckPick,
    handIntoDeck: (table, seat, item, effect) => {
      seat.deck.push(pickFromHand(table, seat, effect.code));
      seat.mixed = (seat.mixed || 0) + 1;
    },
    deckShuffled: (table, seat) => shuffle(seat.deck),
    burnHand: effectBurnHand,
    handDrop: (table, seat, item, effect) => {
      seat.discard.push(pickFromHand(table, seat, effect.code));
      log(table, seat.name + ': 「' + nameOf(effect.code) + '」을(를) 손에서 버렸어요.');
    },
    swapTop: effectSwapTop,
    swapTopAt: (table, seat, item, effect) => {
      const at = seat.hand.indexOf(effect.code);
      if (at >= 0 && seat.deck.length) {
        [seat.hand[at], seat.deck[0]] = [seat.deck[0], seat.hand[at]];
        log(table, seat.name + ': 덱 맨 위 카드와 손의 「' + nameOf(effect.code) + '」을(를) 바꿨어요.');
      }
    },
    commitTop: (table, seat) => table.test && seat.deck.length && assistWith(table, seat, seat.deck.shift(), false),
    useTucked: effectUseTucked,
    tuckedOut: effectTuckedOut,
    doomAway: effectDoomAway,
    doomOffAt: effectDoomOffAt,
    holdAgenda: (table) => {
      table.holdAgenda = true;
      log(table, '이번 신화 단계가 끝날 때까지 파멸이 차도 주요사건을 넘기지 않아요.');
    },
    shroudDown: effectShroudDown,
    trauma: (table, seat, item, effect) => addTrauma(table, seat, effect.kind, effect.count),
    fallNow: (table, seat) => cardDefeat(table, seat),
    slayEngaged: effectSlayEngaged,
    hang: (table, seat, item, effect) => {
      if (table.test) {
        table.test.hung = (table.test.hung || []).concat({ code: item.code, left: effect.count });
        log(table, '「' + nameOf(item.code) + '」 — 이 판정 동안 ' + effect.count + '번, 판정 띠의 단추로 써요.');
      }
    },
    hangUse: (table, seat, item) => {
      const hung = table.test && (table.test.hung || []).find((one) => one.code === item.code && one.left > 0);
      if (hung) {
        hung.left -= 1;
      }
    },
    sourceSpend: effectSourceSpend,
    withTested: (table, seat, item, effect) => {
      const enemy = testedEnemy(table);
      if (enemy) {
        effectOnEnemy(table, seat, item, { uid: enemy.uid, effects: effect.effects });
      }
    },
    noOutcome: (table) => table.test && (table.test.outcomeDone = true),
    amountBy: (table, seat, item, effect) => table.test && (table.test.amount = (table.test.amount || 1) + effect.by),
    commitLater: effectCommitLater,
    withAsset: effectWithAsset,
    onAsset: effectOnAsset,
    assetTokens: pickedAsset((table, owner, asset, effect) => (asset.tokens = Math.max(0, (asset.tokens || 0) + effect.by))),
    assetDo: pickedAsset((table, owner, asset, effect) => ASSET_DOES[effect.what](table, owner, asset)),
    discardPicked: picked((table, seat, enemy) => discardEnemy(table, enemy.uid)),
    bondedHere: effectBondedHere,
    attachedToDeck: effectAttachedToDeck,
  });
  /* ── 조각 0797_reveal_if.js — 「만약 …」 조건 폭로 · 판에서 센 난이도 · 이름 · 특성 적을 부르는 폭로 ── */
  /* 12-19 망령 「남은 추가 작업 계속 진행」: 폭로 줄이 하나도 없던 재앙 가운데 「If …, A. Otherwise, B.」 꼴(약 60장 — 그림자 · 습격 · 끔찍한 자장가 …).
     조건(js/auto.js IF_CONDS)이 맞는지 여기서 보고, 맞으면 앞 일들 · 아니면 뒤 일들을 한다(runEffects — 일은 다른 폭로와 같은 표).
     「확실할 때만」(12-09 23:52): 가장 가까운 적이 같은 거리에 여럿이면 탁자가 고르지 않고 알린다. */
  const IF_CHECKS = {
    traitEnemy: (table, seat, cond) => table.enemies.some((enemy) => hasTraitCode(enemy.code, cond.trait)),
    freeTraitEnemy: (table, seat, cond) => table.enemies.some((enemy) => !table.seats[enemy.engaged] && hasTraitCode(enemy.code, cond.trait)),
    enemy: (table) => table.enemies.length > 0,
    namedEnemy: (table, seat, cond) => table.enemies.some((enemy) => cond.codes.includes(enemy.code)),
    placeClues: (table, seat) => ((placeOf(table, seat.at) || {}).clues || 0) > 0,
    clues: (table, seat) => seat.clues > 0,
    hereTrait: (table, seat, cond) => Boolean(placeOf(table, seat.at)) && hasTrait(placeOf(table, seat.at), cond.trait),
    traitPlace: (table, seat, cond) => table.places.some((place) => hasTrait(place, cond.trait)),
    horrorAtLeast: (table, seat, cond) => seat.horror >= cond.count,
    noSanity: (table, seat) => seat.horror >= seatStat(seat, 'sanity'),
    lowEither: (table, seat, cond) => seatStat(seat, 'health') - seat.damage <= cond.count || seatStat(seat, 'sanity') - seat.horror <= cond.count,
    hand: (table, seat) => seat.hand.length > 0,
    handCard: (table, seat, cond) => seat.hand.some((code) => cond.codes.includes(code)),
    resources: (table, seat) => seat.resources > 0,
    doomInPlay: (table) => totalDoom(table) > 0,
    floodSeats: (table) => standingSeats(table).some((one) => ((placeOf(table, one.at) || {}).flood || 0) > 0),
    riding: (table, seat) => Boolean(vehicleOf(table, seat)),
    noDoomEnemy: (table, seat, cond) => doomlessEnemies(table, { noDoom: true, notElite: cond.notElite }).length > 0,
    hereTraitEnemy: (table, seat, cond) => table.enemies.some((enemy) => enemy.at && enemy.at === seat.at && hasTraitCode(enemy.code, cond.trait)),
    floodable: (table) => table.places.some(canFlood),
    agendaStage: (table, seat, cond) => cond.stages.includes((MKH.data.card(table.agenda.codes[table.agenda.at]) || {}).stage),
  };

  /* 12-22 망령 「남긴것 자동화 해」: 조사자 카드의 「만약 …」. */
  Object.assign(IF_CHECKS, {
    testKind: (table, seat, cond) => (table.test || eventOf(table).test || {}).kind === cond.test,
    drawnToken: (table, seat, cond) => lastTokens(table).some((token) => tokenIn(cond.tokens, token)),
    pickedElite: (table) => Boolean(targetEnemy(table)) && isElite(targetEnemy(table)),
    pickedDoom: (table) => ((targetEnemy(table) || {}).doom || 0) > 0,
    myClass: (table, seat, cond) => myClasses(seat).has(cond.faction),
    freeOfEnemies: (table, seat) => !table.enemies.some((enemy) => enemy.engaged === seat.id),
    clearHere: (table, seat) => !table.enemies.some((enemy) => enemy.at === seat.at),
    hasTucked: (table, seat, cond, item) => ((zoneItem(seat, 'play', item.uid) || {}).attached || []).length > 0,
    noTokens: (table, seat, cond, item) => !(zoneItem(seat, 'play', item.uid) || {}).tokens,
  });

  function effectIfThen(table, seat, item, effect) {
    const check = IF_CHECKS[effect.cond.kind];
    /* 조사자가 없는 때(단계 끝 · 적 단계 시작의 판 위 카드)는 대표 조사자로 조건을 본다. */
    const who = seat || standingSeats(table)[0];
    if (!check || !who) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 조건 「' + effect.cond.text + '」을(를) 탁자가 못 봐요. 카드 글대로 손으로 해 주세요.');
      return;
    }
    const yes = check(table, who, effect.cond, item) === effect.cond.want;
    autoLog(table, '「' + nameOf(item.code) + '」 — ' + stepLine(effect.cond.text) + (yes ? ' — 맞아요.' : ' — 아니에요.'));
    runEffects(table, seat, item, yes ? effect.then : effect.otherwise);
  }

  /* 폭로 줄에 판정이 있나(「만약」의 갈래 안까지) — 다른 판정이 열려 있으면 폭로를 미룬다(revealShown). */
  function hasTestEffect(effects) {
    return effects.some(
      (effect) => effect.op === 'test' || effect.op === 'lowTest' || (effect.op === 'ifThen' && hasTestEffect(effect.then.concat(effect.otherwise))),
    );
  }

  /* 「판정 … X = <셈>」: 판에서 센 난이도. 셀 수 없으면(대상 적이 같은 거리에 여럿이고 값이 다르면) null — 판정 띠에서 손으로. */
  const DIFFICULTY_CHECKS = {
    word: (table, seat, count, item) => countOf(table, seat, item, count.word),
    doom: (table) => totalDoom(table),
    places: (table, seat, count) => {
      const found = table.places.filter((place) => hasTrait(place, count.trait)).length;
      return count.max ? Math.min(count.max, found) : found;
    },
    topEnemy: (table, seat, count) => {
      const pool = table.enemies.filter((enemy) => hasTraitCode(enemy.code, count.trait));
      return pool.length ? Math.max(...pool.map((enemy) => enemyValue(table, enemy, count.stat))) : null;
    },
    nearEnemy: (table, seat, count) => {
      const pool = table.enemies.filter((enemy) => hasTraitCode(enemy.code, count.trait));
      const values = new Set(nearestEnemies(table, seat, pool).map((enemy) => enemyValue(table, enemy, count.stat)));
      return values.size === 1 ? Array.from(values)[0] : null;
    },
  };

  /* 12-19 「X 는 내 장소의 장막값 · 경보 · 손 장수 · 공포 · 주요목적 단계 + 1」(거대한 석조 건축물 · 숨어야 한다 · 기묘한 환영 …). */
  Object.assign(DIFFICULTY_CHECKS, {
    shroud: (table, seat, count) => {
      const place = placeOf(table, seat.at);
      return place ? (count.printed ? (MKH.data.card(place.code) || {}).shroud || 0 : testDifficulty(table, 'investigate', place.uid)) : null;
    },
    alarm: (table, seat) => seat.alarm || 0,
    hand: (table, seat) => seat.hand.length,
    horror: (table, seat) => seat.horror,
    actStage: (table) => ((MKH.data.card(table.act.codes[table.act.at]) || {}).stage || 0) + 1,
    vengeance: (table) => table.victory.reduce((sum, code) => sum + ((MKH.data.card(code) || {}).vengeance || 0), 1),
  });

  function enemyValue(table, enemy, stat, seat) {
    return foePrinted(table, enemy, stat, seat) + enemyBonus(table, enemy, seat)[stat];
  }

  function countedDifficulty(table, seat, count, item) {
    return DIFFICULTY_CHECKS[count.kind] ? DIFFICULTY_CHECKS[count.kind](table, seat, count, item) : null;
  }

  /* 「급증」: 이 카드를 버리고 한 장 더(조건 폭로의 「THIS gains surge」). */
  function effectSurgeNow(table, seat, item) {
    if (item.shown !== undefined) {
      dismissShown(table, item.shown);
    }
    surgeFor(table, seat, item, '조건대로');
  }

  /* 가장 가까운 그 특성 적 하나(같은 거리에 여럿이면 null — 알림). */
  /* 12-20 요제프의 침실 「라운드 끝에 … 가장 가까운 은빛 황혼회 적에 파멸」: 조사자가 없는 판의 강제(장소)면 그 장소에서 센다. */
  function nearestTraitEnemy(table, seat, item, trait) {
    const pool = table.enemies.filter((enemy) => enemy.at && hasTraitCode(enemy.code, trait));
    const from = seat && seat.at ? seat : item.place ? { at: item.place } : seat;
    const near = pool.length ? nearestEnemies(table, from, pool) : [];
    if (near.length !== 1) {
      log(
        table,
        '알림 — 「' +
          nameOf(item.code) +
          '」: ' +
          (near.length
            ? '가장 가까운 ' + MKH.data.traitName(trait) + ' 적이 여럿이에요. 골라서 카드대로 해 주세요.'
            : MKH.data.traitName(trait) + ' 적이 판에 없어요.'),
      );
      return null;
    }
    return near[0];
  }

  function effectNearTraitDoom(table, seat, item, effect) {
    const enemy = nearestTraitEnemy(table, seat, item, effect.trait);
    if (enemy) {
      enemy.doom = (enemy.doom || 0) + effect.by;
      autoLog(table, '「' + nameOf(enemy.code) + '」에 파멸 +' + effect.by + ' (지금 ' + enemy.doom + ').');
    }
  }

  /* 준비시켜 내 장소로 데려와 교전 · 공격(「여기 모두」면 이 장소의 조사자마다). */
  function strikeFrom(table, seat, enemy, all) {
    enemy.exhausted = false;
    enemy.at = seat.at;
    enemy.engaged = seat.id;
    autoLog(table, '「' + nameOf(enemy.code) + '」이(가) 준비돼 ' + seat.name + '에게 와서 교전했어요.');
    const targets = all ? standingSeats(table).filter((one) => one.at === seat.at) : [seat];
    targets.forEach((one) => enemyHits(table, enemy, one));
  }

  function effectNearTraitStrike(table, seat, item, effect) {
    const enemy = seat.at ? nearestTraitEnemy(table, seat, item, effect.trait) : null;
    if (enemy) {
      strikeFrom(table, seat, enemy, false);
    }
  }

  function effectNamedStrike(table, seat, item, effect) {
    const enemy = table.enemies.find((one) => effect.codes.includes(one.code));
    if (!enemy || !seat.at) {
      log(table, '알림 — 「' + nameOf(effect.codes[0]) + '」이(가) 판에 없어요. 카드 글대로 해 주세요.');
      return;
    }
    strikeFrom(table, seat, enemy, effect.all);
  }

  function effectNamedDoom(table, seat, item, effect) {
    const enemy = table.enemies.find((one) => effect.codes.includes(one.code));
    if (!enemy) {
      log(table, '알림 — 「' + nameOf(effect.codes[0]) + '」이(가) 판에 없어요. 카드 글대로 해 주세요.');
      return;
    }
    enemy.doom = (enemy.doom || 0) + effect.by;
    autoLog(table, '「' + nameOf(enemy.code) + '」에 파멸 +' + effect.by + ' (지금 ' + enemy.doom + ').');
  }

  /* 조우 덱 · 버린 더미 · 따로 둔 곳에서 그 적을 찾아 내 장소에 출현(「내게」면 나와 교전, 아니면 규칙대로). 덱에서 찾았으면 섞는다. */
  const NAMED_SOURCES = [
    ['deck', (table) => table.enc.deck],
    ['discard', (table) => table.enc.discard],
    ['aside', (table) => table.aside],
  ];

  /* 12-20 마녀의 의식진(조우 덱에서 나와 판에 들어오는 장소) 「따로 둔 애닛 메이슨을 마녀의 의식진에」: 「이 장소」 = 판에 놓인 이 카드. */
  function effectNamedSpawn(table, seat, item, effect) {
    const source = NAMED_SOURCES.find(([, pile]) => pile(table).some((code) => effect.codes.includes(code)));
    const at = effect.atSelf ? (table.places.find((place) => place.code === item.code) || {}).uid || '' : seat.at;
    if (!source || !at) {
      log(table, '알림 — 「' + nameOf(effect.codes[0]) + '」을(를) 조우 덱 · 버린 더미 · 따로 둔 곳에서 못 찾았어요. 카드 글대로 해 주세요.');
      return;
    }
    const pile = source[1](table);
    const [code] = pile.splice(
      pile.findIndex((one) => effect.codes.includes(one)),
      1,
    );
    if (source[0] === 'deck') {
      shuffle(table.enc.deck);
    }
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: false, at, engaged: effect.engage ? seat.id : '' };
    table.enemies.push(enemy);
    const where = effect.atSelf ? '「' + nameOf(item.code) + '」' : seat.name + '의 장소';
    autoLog(table, '「' + nameOf(code) + '」을(를) 찾아 ' + where + '에 출현시켰어요' + (effect.engage ? '(교전).' : '.'));
    if (!effect.engage) {
      engageIfAlone(table, enemy, seat);
    }
  }

  /* 「특성 적 찾아 뽑기」: 조우 덱 · 버린 더미의 그 특성 적이 한 이름뿐이면 뽑은 것처럼 공개, 여럿이면 조우 덱 메뉴의 찾기로(고르는 것은 사람이). */
  function effectFindTraitEnemy(table, seat, item, effect) {
    const fits = (code) => (MKH.data.card(code) || {}).type_code === 'enemy' && hasTraitCode(code, effect.trait);
    const names = new Set(table.enc.deck.concat(table.enc.discard).filter(fits).map(nameOf));
    if (names.size !== 1) {
      log(
        table,
        '알림 — 「' +
          nameOf(item.code) +
          '」: ' +
          (names.size
            ? '찾을 ' + MKH.data.traitName(effect.trait) + ' 적이 여럿이에요. 조우 덱 메뉴의 「찾기」로 골라 주세요.'
            : '조우 덱 · 버린 더미에 그 적이 없어요.'),
      );
      return;
    }
    const deckAt = table.enc.deck.findIndex(fits);
    takeEncounter(table, seat, deckAt >= 0 ? 'deck' : 'discard', deckAt >= 0 ? deckAt : table.enc.discard.findIndex(fits), 'draw', true);
  }

  /* 12-19 「계속」: 「Each investigator (at your location) …」 — 조사자마다 뒤의 일(뽑은 조사자부터). 판정이 든 일은 만들지 않는다(build_auto). */
  function effectEachSeat(table, seat, item, effect) {
    const at = seat && seat.at;
    const seats = standingSeats(table).filter((one) => (!effect.here || (at && one.at === at)) && !(effect.others && one === seat));
    seats.sort((a, b) => (b === seat) - (a === seat)).forEach((one) => runEffects(table, one, item, effect.effects));
  }

  /* 탈라소포비아: 부분 범람 장소의 조사자는 공포 1, 완전 범람 장소의 조사자는 직접 공포 1(자산이 대신 받지 못한다 — 탁자는 조사자에게 바로 얹는다). */
  function effectFloodHorror(table) {
    standingSeats(table).forEach((one) => {
      const flood = (placeOf(table, one.at) || {}).flood || 0;
      if (flood) {
        one.horror += 1;
        autoLog(table, one.name + ': ' + (flood > 1 ? '완전 범람 — 직접 공포 1.' : '부분 범람 — 공포 1.'));
      }
    });
  }

  /* 12-19 「파멸이 없는 가장 가까운 (정예가 아닌) 적에 파멸 1」(외계의 알 · 부자연스러운 성장 · 의심을 사다). */
  function doomlessEnemies(table, effect) {
    return table.enemies.filter((enemy) => enemy.at && !(effect.noDoom && enemy.doom) && !(effect.notElite && hasTraitCode(enemy.code, 'Elite')));
  }

  function effectNearDoom(table, seat, item, effect) {
    const pool = doomlessEnemies(table, effect);
    const near = pool.length ? nearestEnemies(table, seat, pool) : [];
    if (near.length !== 1) {
      log(
        table,
        '알림 — 「' +
          nameOf(item.code) +
          '」: ' +
          (near.length ? '가장 가까운 적이 여럿이에요. 골라서 파멸을 놓아 주세요.' : '파멸을 놓을 적이 없어요.'),
      );
      return;
    }
    near[0].doom = (near[0].doom || 0) + effect.by;
    autoLog(table, '「' + nameOf(near[0].code) + '」에 파멸 +' + effect.by + ' (지금 ' + near[0].doom + ').');
  }

  function effectHereTraitDoom(table, seat, item, effect) {
    table.enemies
      .filter((enemy) => enemy.at && enemy.at === seat.at && hasTraitCode(enemy.code, effect.trait))
      .forEach((enemy) => {
        enemy.doom = (enemy.doom || 0) + effect.by;
        autoLog(table, '「' + nameOf(enemy.code) + '」에 파멸 +' + effect.by + ' (지금 ' + enemy.doom + ').');
      });
  }

  /* 범람을 올릴 수 있는 곳: 한도(「범람 최대 n」, 없으면 완전 범람)보다 낮은 장소. */
  function canFlood(place) {
    const cap = MKH.auto.floodCap(place.code);
    return !place.noFlood && (place.flood || 0) < (cap === null ? FLOOD_MAX : cap);
  }

  /* 차오르는 물 · 물속의 무언가: 내 장소부터 가장 가까운, 범람을 올릴 수 있는 장소 — 같은 거리에 여럿이면 알림. */
  function effectFloodNear(table, seat, item) {
    const here = placeOf(table, seat.at);
    const far = here ? distancesFrom(table, [here]) : new Map();
    const pool = table.places.filter((place) => canFlood(place) && far.has(place.uid));
    const best = Math.min(...pool.map((place) => far.get(place.uid)));
    const near = pool.filter((place) => far.get(place.uid) === best);
    if (near.length !== 1) {
      log(
        table,
        '알림 — 「' +
          nameOf(item.code) +
          '」: ' +
          (near.length ? '범람을 올릴 가장 가까운 장소가 여럿이에요. 골라서 올려 주세요.' : '범람을 올릴 장소가 없어요.'),
      );
      return;
    }
    setFlood(near[0], (near[0].flood || 0) + 1);
    autoLog(table, '「' + nameOf(near[0].code) + '」의 범람을 한 단계 올렸어요.');
  }

  function effectPlaceCluesHere(table, seat, item, effect) {
    const place = placeOf(table, seat.at);
    const by = effect.by * (effect.per ? Math.max(1, table.order.length) : 1);
    if (place) {
      place.clues = (place.clues || 0) + by;
      autoLog(table, '「' + nameOf(place.code) + '」에 단서 +' + by + '.');
    }
  }
  /* ── 조각 0798_manual_more.js — 따로 둔 조우 세트 · 더미 통째로 · 장소에 카드 놓기 · 장소 비우기 · 장 동안 특성 적 키워드 ── */
  /* 12-21 망령 「1~4 전부 다 해봐」(조작 검토의 넷):
     ① 단계 · 라운드를 손으로 고친다 — 「다음 단계」를 잘못 눌렀을 때 · 효과로 단계를 건너뛸 때. 단계가 하는 일(파멸 · 정비 · 강제)은 하지 않는다(이미 생긴 일은 되돌리기 · − + 로). */
  function setPhaseByHand(table, phase) {
    if (!PHASES[phase] || table.phase === phase) {
      return;
    }
    table.phase = phase;
    log(table, '단계를 손으로 ' + PHASES[phase] + ' 단계로 바꿨어요(단계가 하는 일은 하지 않았어요).');
  }

  function setRoundByHand(table, by) {
    const before = table.round;
    table.round = Math.max(1, table.round + Number(by));
    if (table.round !== before) {
      log(table, '라운드 수를 손으로 ' + before + ' → ' + table.round + '(으)로 고쳤어요.');
    }
  }

  /* ② 무작위 고르기 도우미(「무작위 조사자 · 장소 · 적 하나」 — 주사위 대신): 고르기만 하고 기록에 남긴다. 표: 종류 → [이름, 후보(table, seat) → 이름들]. */
  const RANDOM_PICKS = {
    seat: ['조사자', (table) => standingSeats(table).map((seat) => seat.name)],
    place: ['공개한 장소', (table) => table.places.filter((place) => place.revealed).map((place) => nameOf(place.code))],
    anyPlace: [
      '판의 장소(공개 전 포함)',
      (table) =>
        table.places.map((place) => (place.revealed ? nameOf(place.code) : '공개 전 장소 (' + (place.row + 1) + '줄 ' + (place.col + 1) + '칸)')),
    ],
    enemy: [
      '판의 적',
      (table) => table.enemies.map((enemy) => nameOf(enemy.code) + (placeOf(table, enemy.at) ? ' @ ' + nameOf(placeOf(table, enemy.at).code) : '')),
    ],
    enemyHere: ['내 장소의 적', (table, seat) => table.enemies.filter((enemy) => seat && enemy.at === seat.at).map((enemy) => nameOf(enemy.code))],
    hand: ['내 손 카드', (table, seat) => (seat ? seat.hand.map((code) => nameOf(code)) : [])],
    asset: ['내 플레이 영역 카드', (table, seat) => (seat ? seat.play.map((item) => nameOf(item.code)) : [])],
  };

  function randomPickKinds() {
    return Object.entries(RANDOM_PICKS).map(([kind, [label]]) => [kind, label]);
  }

  function randomPick(table, kind, seat) {
    const [label, list] = RANDOM_PICKS[kind] || ['', () => []];
    const names = list(table, seat);
    if (!names.length) {
      log(table, '알림 — 무작위로 고를 ' + label + '이(가) 없어요.');
      return '';
    }
    const picked = names[Math.floor(Math.random() * names.length)];
    log(
      table,
      (seat && ['hand', 'asset', 'enemyHere'].includes(kind) ? seat.name + ': ' : '') +
        '무작위 — ' +
        label +
        ' ' +
        names.length +
        ' 가운데 「' +
        picked +
        '」.',
    );
    return picked;
  }

  /* ④ 자산이 받은 피해 · 공포 1을 다른 자산 · 조사자에게 옮긴다(「Move 1 horror from X to …」 — 네크로노미콘 · 얼어붙은 자의 서 …). 손으로 하는 일이라 거리를 따지지 않는다.
     받을 곳: 조사자 누구든(「seat:<자리>」), 그 종류의 한도(체력 · 정신력)가 있는 다른 자산(「<자리>:<uid>」). */
  function hurtMoveTargets(table, kind, skipUid) {
    const seats = seatList(table).map((seat) => ({ id: 'seat:' + seat.id, who: seat.id }));
    const assets = seatList(table).flatMap((seat) =>
      seat.play
        .filter((item) => item.uid !== skipUid && soakLimit(item, kind) > 0)
        .map((item) => ({ id: seat.id + ':' + item.uid, card: item.code, owner: seat.id })),
    );
    return seats.concat(assets);
  }

  function moveHurt(table, seat, uid, kind, target) {
    const item = seat.play.concat(seat.threat || []).find((entry) => entry.uid === uid);
    const [where, rest] = String(target).split(':');
    const toSeat = where === 'seat' ? table.seats[rest] : null;
    const toItem = where === 'seat' ? null : (table.seats[where] || { play: [] }).play.find((entry) => entry.uid === rest) || null;
    if (!item || !(item[kind] > 0) || (!toSeat && !toItem)) {
      return;
    }
    item[kind] -= 1;
    (toSeat || toItem)[kind] = ((toSeat || toItem)[kind] || 0) + 1;
    const word = TAKE_WORDS[kind];
    log(
      table,
      seat.name +
        ': 「' +
        nameOf(item.code) +
        '」의 ' +
        word +
        ' 1을(를) ' +
        (toSeat ? toSeat.name : '「' + nameOf(toItem.code) + '」') +
        '(으)로 옮겼어요.',
    );
    if (toItem && soakFull(toItem)) {
      log(table, '알림 — 「' + nameOf(toItem.code) + '」의 ' + word + '이(가) 한도에 닿았어요. 쓰러졌으니 버려 주세요.');
    }
  }

  /* 12-21 망령 「조작쪽도 더 개선할 만한 것이 있나 검토」: 대표 조사자를 손으로 바꾼다 — 대표는 차례 맨 앞 자리(table.order[0])라 그 조사자를 맨 앞으로 옮긴다
     (대표가 쓰러졌을 때 · 라운드마다 대표를 다시 정하는 팀 · 「대표 조사자가 …」 효과를 받을 사람을 바꿀 때). */
  function setLead(table, seatId) {
    if (!table.seats[seatId] || table.order[0] === seatId) {
      return;
    }
    table.order = [seatId].concat(table.order.filter((id) => id !== seatId));
    log(table, '대표 조사자를 ' + table.seats[seatId].name + '(으)로 바꿨어요.');
  }

  /* 12-19 22:55 시험방 제보(과외 활동 · 도박장은 언제나 이긴다) · 망령 「손 조작 자유도 좀 늘리고. 수동 처리는 다 할 수 있어야」:
     뒷면 · 장소 글이 쓰는 일을 세팅 일로 더하고(js/auto.js SYNTAX 의 「세팅: …」), 같은 일을 탁자의 손 조작(더미 창 · 따로 둔 카드 창)도 쓴다. */
  function encounterSetOf(code) {
    return (MKH.data.card(code) || {}).encounter_code || '';
  }

  function encounterSetName(set) {
    const meta = ((MKH.data.state.meta || {}).encounters || {})[set];
    return (meta && meta.name) || set.replace(/_/g, ' ');
  }

  /* 적힌 장소(번호 · 같은 영어 이름 · 「대표」 = 대표 조사자의 장소) 가운데 판에 있는 첫 장소. */
  function boardPlaceOf(table, codes) {
    const lead = table.seats[table.order[0]];
    if (codes.includes('대표')) {
      return lead ? placeOf(table, lead.at) : null;
    }
    /* 12-20 16:24 요스의 심연 「이 깊이 단계에서 조사자들이 시작한 장소」(0799 stepPursuitStart). */
    if (codes.includes('출발')) {
      return placeOf(table, table.pursuitStart) || null;
    }
    /* 12-21 돌아온 에식스 카운티 특급열차 「차장」 「출현 — 가장 왼쪽에 있는 장소」: 가장 왼쪽 칸의 장소가 하나일 때만. */
    if (codes.includes('가장왼쪽')) {
      const col = Math.min(...table.places.map((one) => one.col));
      const edge = table.places.filter((one) => one.col === col);
      return edge.length === 1 ? edge[0] : null;
    }
    const place = table.places.find((one) => codes.some((code) => one.code === code || sameLocation(one.code, code)));
    /* 12-20 꿈속의 카르코사 「창백한 가면을 쓴 남자가 있는 장소에 하스터 출현」: 장소가 아니라 판의 적 번호면 그 적이 있는 장소. */
    const foe = place ? null : table.enemies.find((enemy) => enemy.at && codes.some((code) => sameCard(enemy.code, code)));
    return place || (foe && placeOf(table, foe.at)) || null;
  }

  /* 조우 덱에 들어가는 카드(적 · 재앙)만 — 시나리오 세트의 장소 · 이야기 자산은 따로 둔 채로. */
  function deckCardOf(set) {
    return (code) => encounterSetOf(code) === set && DECK_TYPES.includes((MKH.data.card(code) || {}).type_code);
  }

  /* 따로 둔 카드 · 시나리오 더미에서 그 세트의 적 · 재앙을 모두 꺼낸다(꺼낸 번호들). */
  function takeAsideSet(table, set) {
    const fits = deckCardOf(set);
    const taken = table.aside.filter(fits);
    table.aside = table.aside.filter((code) => !fits(code));
    (table.piles || []).forEach((pile) => {
      taken.push(...pile.codes.filter(fits));
      pile.codes = pile.codes.filter((code) => !fits(code));
    });
    return taken;
  }

  /* 따로 둔 세트(들)를 통째로 조우 덱에 섞는다. */
  function asideSetsIntoDeck(table, sets) {
    const taken = sets.flatMap((set) => takeAsideSet(table, set));
    if (!taken.length) {
      log(table, '알림 — 따로 둔 카드 · 더미에 섞을 조우 세트(' + sets.map(encounterSetName).join(' · ') + ')가 없어요.');
      return 0;
    }
    table.enc.deck = shuffle(table.enc.deck.concat(taken));
    moveLog(table, '조우 세트 「' + sets.map(encounterSetName).join(' · ') + '」 ' + taken.length + '장을 조우 덱에 섞었어요.', taken[0]);
    return taken.length;
  }

  function stepAsideSetsIntoDeck(table, step) {
    asideSetsIntoDeck(table, step.sets);
  }

  /* 따로 둔 세트의 적 가운데 무작위 하나를 그 장소에 출현시킨다(나머지는 따로 둔 채로). */
  function asideSetSpawn(table, sets, place) {
    const enemies = table.aside.filter((code) => sets.includes(encounterSetOf(code)) && (MKH.data.card(code) || {}).type_code === 'enemy');
    const piled = (table.piles || []).flatMap((pile) =>
      pile.codes.filter((code) => sets.includes(encounterSetOf(code)) && (MKH.data.card(code) || {}).type_code === 'enemy'),
    );
    const code = shuffle(enemies.concat(piled))[0];
    if (!code || !place) {
      log(
        table,
        '알림 — 따로 둔 세트(' +
          sets.map(encounterSetName).join(' · ') +
          ')의 적' +
          (code ? '이 나올 장소가 판에 없어요.' : '이 없어요.') +
          ' 손으로 해 주세요.',
      );
      return false;
    }
    if (!takeAside(table, code)) {
      takeFromPiles(table, code);
    }
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: false, at: place.uid, engaged: '' };
    table.enemies.push(enemy);
    log(
      table,
      '따로 둔 「' +
        encounterSetName(encounterSetOf(code)) +
        '」에서 무작위로 「' +
        nameOf(code) +
        '」을(를) 「' +
        nameOf(place.code) +
        '」에 출현시켰어요.',
    );
    engageIfAlone(table, enemy, null);
    return true;
  }

  function stepAsideSetSpawn(table, step) {
    asideSetSpawn(table, step.sets, boardPlaceOf(table, step.places));
  }

  /* 장소에 카드 놓기: 따로 둔 카드(없으면 더미 · 조우 덱 · 버린 더미)에서 꺼내 그 장소의 붙은 카드 줄에(이야기 자산 — 피터 클로버 등). */
  function stepPlaceCard(table, step) {
    const place = boardPlaceOf(table, step.places);
    step.codes.forEach((code) => {
      if (!place) {
        log(table, '알림 — 「' + nameOf(code) + '」을(를) 놓을 장소가 판에 없어요. 따로 둔 카드 창의 「장소에 놓기」로 손으로 놓아 주세요.');
        return;
      }
      const zones = [table.enc.deck, table.enc.discard];
      const zone = zones.find((cards) => cards.includes(code));
      if (!takeAside(table, code) && !takeFromPiles(table, code) && zone) {
        zone.splice(zone.indexOf(code), 1);
      }
      place.attach = (place.attach || []).concat(code);
      moveLog(table, '「' + nameOf(code) + '」을(를) 「' + nameOf(place.code) + '」에 놓았어요.', code);
    });
  }

  /* 장소 비우기: 그 장소의 조사자와 교전하지 않은 적을 다른 장소로(교전한 적은 조사자를 따라간다). */
  function stepEmptyPlace(table, step) {
    const from = boardPlaceOf(table, step.from);
    const to = boardPlaceOf(table, step.to);
    if (!from || !to) {
      log(table, '알림 — 옮길 장소(' + nameOf(step.from[0]) + ' → ' + nameOf(step.to[0]) + ')가 판에 없어요. 손으로 옮겨 주세요.');
      return;
    }
    const seats = seatList(table).filter((seat) => seat.at === from.uid);
    seats.forEach((seat) => (seat.at = to.uid));
    table.enemies
      .filter((enemy) => enemy.at === from.uid)
      .forEach((enemy) => {
        enemy.at = to.uid;
      });
    log(table, '「' + nameOf(from.code) + '」의 조사자 · 적을 「' + nameOf(to.code) + '」(으)로 옮겼어요.');
  }

  /* 찾아 적 출현: 조우 덱 → 버린 더미 → 따로 둔 카드 · 더미 차례로 그 특성(「적」이면 아무) 적을 찾아 그 장소에. 조우 덱은 섞는다. */
  function stepFindSpawn(table, step) {
    /* 12-22 실타래 같은 운명 「가장 먼 장소에 출현」: 후보가 여럿이면 판 위 띠에서 고른다. */
    const picks = asidePickPlaces(table, step.places);
    const place = picks ? picks[0] : boardPlaceOf(table, step.places);
    /* 12-20: 찾는 것이 카드 번호면 그 카드(공포의 추격자 02141). */
    const byCode = /^\d{5}/.test(step.find);
    const fits = (code) =>
      (MKH.data.card(code) || {}).type_code === 'enemy' && (byCode ? sameCard(code, step.find) : step.find === '적' || hasTraitCode(code, step.find));
    const zones = [table.enc.deck, table.enc.discard, table.aside].concat(
      (table.piles || []).map((pile) => pile.codes),
      step.victory ? [table.victory] : [],
    );
    const zone = zones.find((cards) => cards.some(fits));
    if (!place || !zone) {
      log(table, '알림 — ' + (place ? '찾는 적(' + step.find + ')이 없어요.' : '적이 나올 장소가 판에 없어요.') + ' 손으로 해 주세요.');
      return;
    }
    const code = zone.find(fits);
    zone.splice(zone.indexOf(code), 1);
    shuffle(table.enc.deck);
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: Boolean(step.exhausted), at: place.uid, engaged: '' };
    if (step.clues) {
      enemy.clues = step.clues * (step.perSeat ? table.order.length : 1);
    }
    if (picks && picks.length > 1) {
      table.enemies.push(askSpawn(table, Object.assign(enemy, { at: '' }), picks, ASIDE_PICKS[step.places[0]].name));
      return;
    }
    table.enemies.push(enemy);
    log(
      table,
      '「' +
        nameOf(code) +
        '」을(를) 찾아 「' +
        nameOf(place.code) +
        '」에 ' +
        (step.exhausted ? '소진된 채로 ' : '') +
        '출현시켰어요(조우 덱을 섞음).',
    );
    if (!step.exhausted) {
      engageIfAlone(table, enemy, null);
    }
  }

  /* 판의 그 적을 그 장소 쪽으로 한 걸음 — 첫 걸음이 하나로 정해질 때만(실험체 → 기숙사). */
  function stepFoeStep(table, step) {
    const goal = boardPlaceOf(table, step.places);
    table.enemies
      .filter((enemy) => step.codes.includes(enemy.code) && enemy.at)
      .forEach((enemy) => {
        const steps = goal && enemy.at !== goal.uid ? stepsToward(table, placeOf(table, enemy.at), [goal.uid], enemy) : [];
        if (steps.length !== 1) {
          log(
            table,
            '알림 — 「' +
              nameOf(enemy.code) +
              '」을(를) ' +
              (goal ? '한 걸음 옮길 길이 하나로 정해지지 않아요' : '옮길 장소가 판에 없어요') +
              '. 손으로 옮겨 주세요.',
          );
          return;
        }
        moveEnemyTo(table, enemy, steps[0].uid);
        log(table, '「' + nameOf(enemy.code) + '」이(가) 「' + nameOf(steps[0].code) + '」(으)로 한 걸음 움직였어요.');
      });
  }

  function stepEveryoneTakes(table, step) {
    standingSeats(table).forEach((seat) => (seat[step.field] = (seat[step.field] || 0) + step.by));
    const words = { damage: '피해', horror: '공포', alarm: '경보' };
    autoLog(table, '모든 조사자가 ' + words[step.field] + ' ' + step.by + '을(를) ' + (step.field === 'alarm' ? '올렸어요.' : '받았어요.'));
  }

  /* ── 12-20 주요사건 · 목적 뒷면 채우기(카드 번호 순서대로)에서 늘어난 세팅 일 ── */
  function stepEnemyDoom(table, step) {
    const foes = table.enemies.filter((enemy) => step.codes.some((code) => sameCard(enemy.code, code)));
    foes.forEach((enemy) => (enemy.doom = (enemy.doom || 0) + step.by));
    autoLog(
      table,
      foes.length ? foes.map((enemy) => nameOf(enemy.code)).join(', ') + '에 파멸 ' + step.by + '을(를) 놓았어요.' : '파멸을 놓을 적이 판에 없어요.',
    );
  }

  function sameCard(code, wanted) {
    return code === wanted || code.replace(/[ab]$/, '') === wanted.replace(/[ab]$/, '');
  }

  /* 따로 둔 카드의 적 하나를 그 장소(「무작위」 = 판의 장소 중 무작위 · 「대표」 = 대표 조사자 장소)에 — 피해를 얹을 수 있다(인원 = 조사자 수만큼). */
  /* 12-20 「남은 것 더 진행」: 컬렉션에서(따로 둔 곳에 없으면 그 번호로 새로 — 발루시아의 선봉장 · 애슐리 클라크),
     장소 「파멸최다」(파멸이 가장 많은 장소) · 「먼곳」(모든 조사자에게서 가장 먼 장소) — 후보가 여럿이면 판 위 띠 「출현 장소 고르기」. */
  function stepAsideSpawn(table, step) {
    /* 12-20 치명적인 신기루: 따로 둔 적이 시나리오 더미(「기억」 적)에 있으면 거기서 꺼내 온다. */
    pileToAside(table, step.codes);
    const kept = table.aside.find((item) => step.codes.some((wanted) => sameCard(item, wanted)));
    const code = kept || (step.collection && MKH.data.card(step.codes[0]) ? step.codes[0] : '');
    const picks = asidePickPlaces(table, step.places);
    const place = picks
      ? picks.length === 1 && picks[0]
      : step.places.includes('무작위')
        ? shuffle(table.places.slice())[0]
        : boardPlaceOf(table, step.places);
    if (code && picks && picks.length > 1) {
      takeAsideCode(table, kept);
      const enemy = { uid: nextUid(table), code, damage: spawnDamage(table, step), exhausted: Boolean(step.exhausted), at: '', engaged: '' };
      table.enemies.push(askSpawn(table, enemy, picks, ASIDE_PICKS[step.places[0]].name));
      return;
    }
    if (!code || !place) {
      log(
        table,
        '알림 — ' + (code ? '적이 나올 장소가 판에 없어요.' : '따로 둔 「' + nameOf(step.codes[0]) + '」이(가) 없어요.') + ' 손으로 해 주세요.',
      );
      return;
    }
    takeAsideCode(table, kept);
    const damage = spawnDamage(table, step);
    /* 12-20 대니얼 체스터필드(03182 — 앞 자산 · 뒤 적): 적힌 번호가 면(a · b)까지 적혀 있으면 그 면으로. */
    const face = step.codes.find((wanted) => /[ab]$/.test(wanted) && sameCard(code, wanted)) || code;
    /* 12-20 달 도마뱀 · 인스머스 쇼고스 · 오세이로스 마쉬 「소진된 채로」: 소진이면 교전하지 않는다. */
    const enemy = { uid: nextUid(table), code: face, damage, exhausted: Boolean(step.exhausted), at: place.uid, engaged: '' };
    table.enemies.push(enemy);
    autoLog(
      table,
      (kept ? '따로 둔 「' : '컬렉션의 「') +
        nameOf(face) +
        '」을(를) 「' +
        nameOf(place.code) +
        '」에 ' +
        (step.exhausted ? '소진된 채로 ' : '') +
        '출현시켰어요' +
        (damage ? '(피해 ' + damage + ').' : '.'),
    );
    if (!step.exhausted) {
      engageIfAlone(table, enemy, null);
    }
  }

  function pileToAside(table, codes) {
    const piled = (table.piles || []).flatMap((pile) => pile.codes).find((item) => codes.some((wanted) => sameCard(item, wanted)));
    if (piled && !table.aside.some((item) => codes.some((wanted) => sameCard(item, wanted))) && takeFromPiles(table, piled)) {
      table.aside.push(piled);
    }
  }

  function spawnDamage(table, step) {
    return step.damage * (step.per ? Math.max(1, table.order.length) : 1);
  }

  function takeAsideCode(table, code) {
    if (code) {
      table.aside.splice(table.aside.indexOf(code), 1);
    }
  }

  /* 출현 장소 낱말: 맞는 장소들(없으면 판의 모든 장소). 낱말이 아니면 null. */
  const ASIDE_PICKS = {
    파멸최다: {
      name: '파멸이 가장 많은 장소',
      find: (table) => {
        const most = Math.max(0, ...table.places.map((place) => place.doom || 0));
        return table.places.filter((place) => (place.doom || 0) === most);
      },
    },
    먼곳: { name: '모든 조사자에게서 가장 먼 장소', find: (table) => SPAWN_PICKS['모두에게서 가장 먼 장소'](table) },
  };

  function asidePickPlaces(table, places) {
    const pick = ASIDE_PICKS[places[0]];
    if (!pick) {
      return null;
    }
    const found = pick.find(table);
    return found.length ? found : table.places.slice();
  }

  /* 카드 효과로 쓰러진 조사자: 외상은 카드 · 결말 글대로(탁자는 적지 않는다). 「card」는 피해 · 공포 한도와 상관없어 저절로 일어서지 않는다. */
  function cardDefeat(table, seat) {
    seat.defeated = 'card';
    table.enemies.filter((enemy) => enemy.engaged === seat.id).forEach((enemy) => (enemy.engaged = ''));
    autoLog(table, seat.name + ': 카드 효과로 쓰러져 이번 시나리오에서 빠져요(외상은 카드 · 결말 글대로).');
  }

  /* 에식스 카운티 특급열차: 가장 왼쪽 장소(들)를 게임에서 — 승점이 있고 단서가 없으면 승점 더미로. 거기 조사자는 쓰러지고 적 · 붙은 카드는 버린다. */
  function stepRemoveLeftmost(table, step) {
    for (let left = 0; left < step.count && table.places.length; left += 1) {
      const col = Math.min(...table.places.map((place) => place.col));
      const edge = table.places.filter((place) => place.col === col);
      if (edge.length !== 1) {
        log(table, '알림 — 가장 왼쪽 장소가 여럿이에요. 손으로 치워 주세요.');
        return;
      }
      const place = edge[0];
      standingSeats(table)
        .filter((seat) => seat.at === place.uid)
        .forEach((seat) => cardDefeat(table, seat));
      table.enemies
        .filter((enemy) => enemy.at === place.uid)
        .forEach((enemy) => {
          shedAttached(table, enemy);
          table.enc.discard.push(enemy.code);
        });
      table.enemies = table.enemies.filter((enemy) => enemy.at !== place.uid);
      (place.attach || []).forEach((item) => table.enc.discard.push(item.code || item));
      table.places = table.places.filter((item) => item !== place);
      const victory = (MKH.data.card(place.code) || {}).victory && !place.clues;
      (victory ? table.victory : []).push(place.code);
      autoLog(
        table,
        '가장 왼쪽 장소 「' + nameOf(place.code) + '」을(를) ' + (victory ? '승점 더미로' : '게임에서 뺐어요') + ' — 거기 있던 적 · 카드는 버렸어요.',
      );
    }
  }

  function stepGatherClues(table, step) {
    const place = boardPlaceOf(table, step.places);
    if (!place) {
      log(table, '알림 — 단서를 모을 장소가 판에 없어요. 손으로 해 주세요.');
      return;
    }
    let total = 0;
    table.places.forEach((other) => {
      total += other.clues || 0;
      other.clues = 0;
    });
    seatList(table).forEach((seat) => {
      total += seat.clues || 0;
      seat.clues = 0;
    });
    place.clues = total;
    autoLog(table, '판의 단서 ' + total + '개를 모두 「' + nameOf(place.code) + '」에 모았어요.');
  }

  function stepClearPlaceClues(table) {
    table.places.forEach((place) => (place.clues = 0));
    autoLog(table, '모든 장소의 단서를 치웠어요.');
  }

  function stepAsideToEach(table, step) {
    standingSeats(table).forEach((seat) => {
      const code = table.aside.find((item) => step.codes.some((wanted) => sameCard(item, wanted)));
      if (!code) {
        log(table, '알림 — ' + seat.name + '에게 줄 따로 둔 「' + nameOf(step.codes[0]) + '」이(가) 없어요.');
        return;
      }
      table.aside.splice(table.aside.indexOf(code), 1);
      putInPlay(table, seat, playItem(table, code));
      autoLog(table, seat.name + ': 따로 둔 「' + nameOf(code) + '」을(를) 플레이 영역에 놓았어요.');
    });
  }

  /* 과외 활동 1b: 버린 더미가 n장 이상인 조사자마다 공포(높은 칸이 먼저). */
  function stepDiscardHorror(table, step) {
    const rungs = step.rungs.slice().sort((left, right) => right[0] - left[0]);
    standingSeats(table).forEach((seat) => {
      const rung = rungs.find(([at]) => seat.discard.length >= at);
      if (rung) {
        seat.horror += rung[1];
        autoLog(table, seat.name + ': 버린 더미 ' + seat.discard.length + '장 — 공포 ' + rung[1] + '.');
      }
    });
  }

  /* 12-21: 외상이 적힌 꼴(「모두 쓰러짐 외상 육체 1」)이면 쓰러진 조사자의 자리에 외상을 적어 둔다 — 끝내기 창 정산 칸이 미리 넣는다(room/table settleBase). */
  const TRAUMA_WORDS = { physical: '육체적', mental: '정신적' };

  function addTrauma(table, seat, kind, count) {
    seat.trauma = Object.assign({ physical: 0, mental: 0 }, seat.trauma);
    seat.trauma[kind] += count;
    autoLog(table, seat.name + ': ' + TRAUMA_WORDS[kind] + ' 외상 ' + count + ' — 끝내기 창의 정산 칸에 넣어 둘게요.');
  }

  function stepAllDefeated(table, step) {
    standingSeats(table).forEach((seat) => {
      cardDefeat(table, seat);
      if (step && step.trauma) {
        addTrauma(table, seat, step.trauma, step.count);
      }
    });
  }

  /* 12-21 「가장 왼쪽 장소를 공개하고 모두 거기서 시작」(에식스 카운티 특급열차): 가장 왼쪽 칸의 장소가 하나일 때만 — 여럿이면 알리고 띠로. */
  function stepSeatsToLeft(table) {
    const col = Math.min(...table.places.map((place) => place.col));
    const edge = table.places.filter((place) => place.col === col);
    if (edge.length !== 1) {
      log(table, '알림 — 가장 왼쪽 장소가 하나가 아니라 시작 장소를 정하지 못했어요. 판 위 띠에서 골라 주세요.');
      return;
    }
    seatList(table).forEach((seat) => (seat.at = edge[0].uid));
    if (!edge[0].revealed) {
      toggleReveal(table, edge[0]);
    }
  }

  /* 12-21 「조사자마다 외상 n」(쓰러뜨리지 않음): 카드 효과는 판에 남은 조사자에게만 — 이미 후퇴하거나 쓰러진 조사자는 받지 않는다. */
  function stepAllTrauma(table, step) {
    standingSeats(table).forEach((seat) => addTrauma(table, seat, step.trauma, step.count));
  }

  /* 12-21 뒷면의 「기록지에 ○○를 적는다」: 탁자에 적어 두고(table.logNotes) 끝내기 창이 진행 기록에 같이 적는다 — 다음 시나리오 펴기 창이 그 글로 답을 먼저 고른다. */
  function stepLogNote(table, step) {
    table.logNotes = (table.logNotes || []).filter((text) => text !== step.text).concat(step.text);
    autoLog(table, '캠페인 기록지에 적을 것 — 「' + step.text + '」(끝내기 창이 진행에 적어요).');
  }

  function stepAllResign(table) {
    standingSeats(table).forEach((seat) => {
      seat.defeated = 'resign';
      table.enemies.filter((enemy) => enemy.engaged === seat.id).forEach((enemy) => (enemy.engaged = ''));
      autoLog(table, seat.name + ': 카드 효과로 후퇴해 이번 시나리오에서 빠져요.');
    });
  }

  const SIDES = { 위: [-1, 0], 아래: [1, 0], 왼쪽: [0, -1], 오른쪽: [0, 1] };

  function cellTaken(table, row, col) {
    return table.places.some((place) => place.row === row && place.col === col);
  }

  /* 지하묘지: 더미 맨 위 카드부터 그 장소의 적힌 쪽(위 · 아래 · 왼쪽 · 오른쪽)에 공개 전 면으로 — 이미 장소가 있는 쪽은 건너뛴다. */
  function stepPileBeside(table, step) {
    const place = boardPlaceOf(table, [step.code]);
    if (!place) {
      log(table, '알림 — 더미 「' + step.name + '」의 카드를 놓을 기준 장소가 판에 없어요. 손으로 놓아 주세요.');
      return;
    }
    pileAround(table, step.name, place, step.sides, autoLog);
  }

  /* 더미 맨 위 카드를 그 장소의 위 · 아래 · 왼쪽 · 오른쪽 빈 칸에 차례로(차 있는 쪽은 건너뜀). 12-20 16:28 망령 「시나리오 조작도 검토」:
     장소 창 「시나리오 더미에서 둘레에 놓기」(헴록 베일 숲 더미 · 탐사 뒤 둘레 채우기)도 이 한 벌 — 손으로 할 때는 log. 놓은 장수를 돌려준다. */
  const AROUND = ['위', '아래', '왼쪽', '오른쪽'];

  function pileAround(table, name, place, sides = AROUND, write = log) {
    const pile = pileOf(table, name);
    return sides.filter((side) => {
      const [row, col] = [place.row + SIDES[side][0], place.col + SIDES[side][1]];
      if (!pile.length || cellTaken(table, row, col)) {
        return false;
      }
      const code = pile.shift();
      table.places.push(newPlace(table, code, row, col));
      write(table, '더미 「' + name + '」 맨 위 카드를 「' + nameOf(place.code) + '」 ' + side + '에 놓았어요.');
      return true;
    }).length;
  }

  function pileAroundPlace(table, name, placeUid) {
    const place = placeOf(table, placeUid);
    if (place && !pileAround(table, name, place)) {
      log(table, '알림 — 「' + nameOf(place.code) + '」 둘레에 빈 칸이 없거나 더미 「' + name + '」이(가) 비었어요.');
    }
  }

  /* 따로 둔 장소를 그 장소에서 (줄, 칸)만큼 떨어진 자리에 — 자리가 차 있으면 알림. */
  function stepAsidePlaceAt(table, step) {
    const place = boardPlaceOf(table, [step.code]);
    const [row, col] = place ? [place.row + step.row, place.col + step.col] : [0, 0];
    if (!place || !takeAside(table, step.placeCode)) {
      log(
        table,
        '알림 — 따로 둔 「' +
          nameOf(step.placeCode) +
          '」을(를) 놓지 못했어요(' +
          (place ? '따로 둔 카드에 없음' : '기준 장소가 판에 없음') +
          '). 손으로 놓아 주세요.',
      );
      return;
    }
    if (cellTaken(table, row, col)) {
      table.aside.push(step.placeCode);
      log(table, '알림 — 「' + nameOf(step.placeCode) + '」을(를) 놓을 자리에 이미 장소가 있어요. 따로 둔 카드 창에서 손으로 놓아 주세요.');
      return;
    }
    table.places.push(newPlace(table, step.placeCode, row, col));
    autoLog(table, '따로 둔 「' + nameOf(step.placeCode) + '」을(를) 판에 놓았어요.');
  }

  /* 장소를 공개한 조사자(그 장소에 선 차례인 조사자, 없으면 그 장소의 첫 조사자)에게 카드 일을 — 「공개한 조사자 @ 여기: 조건 행동 없음 그리고 공포 +2」. */
  function stepRevealerDo(table, step) {
    const place = boardPlaceOf(table, [step.code]);
    const here = place ? standingSeats(table).filter((seat) => seat.at === place.uid) : [];
    const seat = here.find((one) => one.id === table.active) || here[0];
    if (!seat) {
      log(table, '알림 — 「' + nameOf(step.code) + '」을(를) 공개한 조사자를 몰라요. 카드 글대로 손으로 해 주세요.');
      return;
    }
    runEffects(table, seat, { code: place.code, place: place.uid }, step.effects);
  }

  Object.assign(SETUP_STEPS, {
    enemyDoom: stepEnemyDoom,
    asideSpawn: stepAsideSpawn,
    removeLeftmost: stepRemoveLeftmost,
    gatherClues: stepGatherClues,
    clearPlaceClues: stepClearPlaceClues,
    asideToEach: stepAsideToEach,
    discardHorror: stepDiscardHorror,
    allDefeated: stepAllDefeated,
    allTrauma: stepAllTrauma,
    seatsToLeft: stepSeatsToLeft,
    logNote: stepLogNote,
    allResign: stepAllResign,
    pileBeside: stepPileBeside,
    asidePlaceAt: stepAsidePlaceAt,
    revealerDo: stepRevealerDo,
    everyoneTakes: stepEveryoneTakes,
    asideSetsIntoDeck: stepAsideSetsIntoDeck,
    asideSetSpawn: stepAsideSetSpawn,
    placeCard: stepPlaceCard,
    emptyPlace: stepEmptyPlace,
    findSpawn: stepFindSpawn,
    foeStep: stepFoeStep,
  });

  /* 일 앞 조건 「[주요사건 n|m] 」 · 「[판에 X] 」 · 「[판에 없음 X] 」(판 = 장소 · 적 · 장소에 놓인 카드). */
  function onBoard(table, codes) {
    const attached = table.places.flatMap((place) => (place.attach || []).map((entry) => entry.code || entry));
    return table.places
      .map((place) => place.code)
      .concat(
        table.enemies.filter((enemy) => enemy.at).map((enemy) => enemy.code),
        attached,
      )
      .some((code) => codes.includes(code));
  }

  Object.assign(STEP_GUARD_CHECKS, {
    notInPlay: (table, step) => !seatList(table).some((seat) => seat.play.some((item) => step.notInPlay.includes(item.code))),
    agendaAt: (table, step) => step.agendaAt.includes(table.agenda.at + 1),
    onBoard: (table, step) => onBoard(table, step.onBoard),
    offBoard: (table, step) => !onBoard(table, step.offBoard),
  });

  /* 손 조작(12-19 「4단계를 카드 장수만큼 개노가다」): 시나리오 더미를 통째로 조우 덱 · 조우 버린 더미 · 따로 둔 카드로. */
  const PILE_TO = {
    deck: (table, codes) => (table.enc.deck = shuffle(table.enc.deck.concat(codes))),
    discard: (table, codes) => table.enc.discard.push(...codes),
    aside: (table, codes) => table.aside.push(...codes),
  };
  const PILE_TO_WORDS = { deck: '조우 덱에 섞었어요', discard: '조우 버린 더미에 놓았어요', aside: '따로 둔 카드로 옮겼어요' };

  function pileAllTo(table, name, dest) {
    const pile = (table.piles || []).find((item) => item.name === name);
    if (!pile || !PILE_TO[dest]) {
      return;
    }
    const codes = pile.codes.splice(0);
    PILE_TO[dest](table, codes);
    moveLog(table, '더미 「' + name.replace(/_/g, ' ') + '」 ' + codes.length + '장을 모두 ' + PILE_TO_WORDS[dest] + '.', codes[0] || '');
  }

  /* 따로 둔 카드 창의 고르기: 따로 둔 카드 · 더미에 든 조우 세트들 [{ set, name, count(적 · 재앙), enemies }]. */
  function asideSets(table) {
    const codes = table.aside.concat((table.piles || []).flatMap((pile) => pile.codes));
    const sets = [...new Set(codes.map(encounterSetOf).filter(Boolean))];
    return sets
      .map((set) => {
        const mine = codes.filter(deckCardOf(set));
        const enemies = mine.filter((code) => (MKH.data.card(code) || {}).type_code === 'enemy').length;
        return { set, name: encounterSetName(set), count: mine.length, enemies };
      })
      .filter((item) => item.count);
  }

  /* 지금 주요사건 · 주요목적의 「특성 적 키워드: X 냉담」 — 그 특성 적이 이 장 동안 그 키워드를 얻는다. */
  function threadKeyword(table, code, word) {
    return ['agenda', 'act']
      .map((name) => (table[name] && table[name].codes[table[name].at]) || '')
      .flatMap((thread) => MKH.auto.traitKeywords(thread))
      .some((line) => line.word === word && hasTraitCode(code, line.trait));
  }

  /* 「강제 특성 적 피해: Criminal 넘기기」(클로버 클럽): 이번 조작에서 그 특성 적의 피해가 늘었으면 그 장을 바로 넘긴다. */
  function threadHurtForced(before, after) {
    if (!autoOn(after)) {
      return;
    }
    ['agenda', 'act'].forEach((name) => {
      const deck = after[name];
      const code = deck && !deck.done && deck.codes[deck.at];
      const traits = code ? MKH.auto.traitHurtAdvance(code) : [];
      const hurt = after.enemies.find((enemy) => {
        const old = before.enemies.find((item) => item.uid === enemy.uid);
        return old && (enemy.damage || 0) > (old.damage || 0) && traits.some((trait) => hasTraitCode(enemy.code, trait));
      });
      const gone = before.enemies.find(
        (enemy) =>
          !after.enemies.some((item) => item.uid === enemy.uid) &&
          traits.some((trait) => hasTraitCode(enemy.code, trait)) &&
          after.enc.discard.length + after.victory.length > before.enc.discard.length + before.victory.length,
      );
      if (hurt || gone) {
        autoLog(after, '「' + nameOf((hurt || gone).code) + '」이(가) 피해를 받아 「' + nameOf(code) + '」을(를) 바로 넘겨요.');
        advance(after, name);
      }
    });
  }

  /* 카드의 [행동] 능력을 손으로 쓸 때: 행동 1만 빼고 기록에 남긴다(나머지는 카드대로). */
  function manualAct(table, seat, code) {
    spendAction(seat, true);
    log(table, seat.name + ': 「' + nameOf(code) + '」의 [행동] 능력을 썼어요(행동 1). 나머지는 카드 글대로 손으로 해 주세요.');
  }

  /* 12-20 망령 「어 뭐 해봐」([행동] 카드 단추): 「(그 장소의) 조사자들이 단서 n[인원]을 모아 낸다」 — 누른 사람의 장소에 선 조사자들이 많이 가진 사람부터(groupPay). */
  function hereClues(table, seat) {
    return standingSeats(table)
      .filter((other) => seat.at && other.at === seat.at)
      .reduce((sum, other) => sum + other.clues, 0);
  }

  function effectGroupClues(table, seat, item, effect) {
    const need = effect.count * perInvestigators(table, effect);
    const paid = seat.at ? groupPay(table, seat.at, need) : 0;
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 같은 장소의 조사자들이 단서 ' + paid + '을(를) 모아 냈어요.');
  }

  /* 12-20 01:05 망령 「적에게 카드 부착하는 기능은?」 · 「플카/시나 양쪽으로 이거 요구하는 부분 많을텐데」: 구문이 없는 카드도 손으로 판의 적 · 조사자 자산에 붙인다.
     후보는 판의 적 모두와 모든 조사자의 플레이 영역 자산(손으로 하는 일이라 거리를 따지지 않는다). 붙은 카드는 전처럼 대상의 attached(떼기 · 버리기 · 같이 버림). */
  function anyHosts(table, skipUid = '') {
    const enemies = table.enemies.map((enemy) => ({ id: 'enemy:' + enemy.uid, enemy: enemy.uid }));
    const assets = seatList(table).flatMap((seat) =>
      seat.play.filter((item) => item.uid !== skipUid).map((item) => ({ id: seat.id + ':' + item.uid, card: item.code, owner: seat.id })),
    );
    return enemies.concat(assets);
  }

  /* 붙인 카드의 주인: 조우 카드(직업 mythos)는 없음(조우 버린 더미로), 조사자 카드는 그 자리의 조사자 · 자산이면 자산의 주인. */
  function attachOwner(code, target, fallback = '') {
    if ((MKH.data.card(code) || {}).faction_code === 'mythos') {
      return '';
    }
    const [owner] = String(target).split(':');
    return fallback || (owner === 'enemy' ? '' : owner);
  }

  function hostWords(table, target) {
    const host = cardHost(table, target);
    return host ? '「' + nameOf(host.code) + '」(붙임)' : '';
  }

  function moveToCard(table, code, target) {
    const host = cardHost(table, target);
    if (!host) {
      table.aside.push(code);
      return '따로 둔 카드(붙일 카드가 없어서)';
    }
    attachToCard(table, host, code, attachOwner(code, target));
    return hostWords(table, target);
  }

  /* 플레이 · 위협 영역의 카드를 판의 다른 카드에 옮겨 붙인다(그 카드에 붙어 있던 카드는 같이 버림). */
  function zoneToCard(table, seat, zone, uid, target) {
    const item = (seat[zone] || []).find((entry) => entry.uid === uid);
    const host = cardHost(table, target);
    if (!item || !host || host === item) {
      return;
    }
    shedAttached(table, item);
    seat[zone] = seat[zone].filter((entry) => entry !== item);
    attachToCard(table, host, item.code, attachOwner(item.code, target, seat.id));
    moveLog(table, seat.name + ': 「' + nameOf(item.code) + '」을(를) 「' + nameOf(host.code) + '」에 붙였어요.', item.code, { seat });
  }

  /* 장소에 붙은 카드(place.attach — 올가미 덫 · 곰 덫)를 판의 적 · 자산에 옮겨 붙인다. */
  function placeAttachedToCard(table, placeUid, index, target) {
    const place = placeOf(table, placeUid);
    const host = cardHost(table, target);
    const [item] = place && host ? (place.attach || []).splice(index, 1) : [];
    if (!item) {
      return;
    }
    const code = item.code || item;
    attachToCard(table, host, code, attachOwner(code, target, item.owner || ''));
    moveLog(table, '「' + nameOf(place.code) + '」의 「' + nameOf(code) + '」을(를) 「' + nameOf(host.code) + '」에 붙였어요.', code, { place });
  }

  Object.assign(NEEDS, {
    needActAt: (table, card, effect) => effect.stages.includes(table.act.at + 1),
    needGroupClues: (table, card, effect, seat) => hereClues(table, seat) >= effect.count * perInvestigators(table, effect),
  });
  NEED_WORDS.needActAt = '지금 주요목적에서만 써요';
  NEED_WORDS.needGroupClues = '같은 장소의 조사자들 단서가 모자라요';

  /* 12-20 망령 「전체적으로 순번대로」 — 묘지(01133) 실패 고르기 「리버타운으로 이동」: 판에 있는 그 장소로 옮긴다(행동 없이). 판에 없으면 알림. */
  function effectMoveToPlace(table, seat, item, effect) {
    const place = boardPlaceOf(table, effect.codes);
    if (!place) {
      log(table, '알림 — ' + seat.name + ': 「' + nameOf(item.code) + '」 — 옮겨 갈 「' + nameOf(effect.codes[0]) + '」이(가) 판에 없어요.');
      return;
    }
    walkSeat(table, seat, place.uid);
  }

  /* 운명의 언덕 「남은 행동마다 공포 1」. */
  function effectTakePerAction(table, seat, item, effect) {
    const count = Math.max(0, seat.actions || 0);
    if (count) {
      seat[effect.field] += count;
      autoLog(
        table,
        seat.name +
          ': 「' +
          nameOf(item.code) +
          '」 — 남은 행동 ' +
          count +
          '만큼 ' +
          (effect.field === 'damage' ? '피해' : '공포') +
          ' ' +
          count +
          '.',
      );
    }
  }

  /* 전시장 · 얼어붙은 샘 「남은 행동을 모두 잃고 차례를 끝낸다」: 행동을 0으로 — 차례 끝내기는 사람이 누른다. */
  function effectLoseActions(table, seat, item) {
    seat.actions = 0;
    autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」 — 남은 행동을 모두 잃었어요. 차례를 끝내 주세요.');
  }

  Object.assign(FORCED_IF, {
    '행동 없음': (table, item, seat) => Boolean(seat) && !(seat.actions > 0),
    /* 12-20 깊이를 헤아릴 수 없는 호수 「행동이 2 이상 남았으면」: 뒤에 수를 적으면 그만큼. */
    '행동 있음': (table, item, seat, least) => Boolean(seat) && seat.actions >= (Number(least) || 1),
    /* 잊힌 시대 「중독되어 있으면」: 위협 영역에 「중독」 약점이 있다. */
    중독됨: (table, item, seat) => Boolean(seat) && seat.threat.some((one) => (MKH.data.card(one.code || one) || {}).name_en === 'Poisoned'),
  });

  /* 12-20 끝없는 순환(05): 주요사건 · 주요목적 뒷면과 장소 공개 강제의 빈 곳.
     마녀의 시간 「조우 덱 맨 밑 5장만 남기고 버린다」 · 「악마의 피리 소리 하나는 조우 덱에, 둘은 조우 버린 더미에」,
     대의를 위하여 「따로 둔 열쇠 중 무작위 하나를 놓는다」 · 「조우 덱 맨 위 5장을 버리고 조사자마다 그중 추종자 적을 뽑는다」 · 의식실 「해골 열쇠를 가진 조사자가 있으면 취소」,
     검은 왕좌 앞에서 「추종자 적은 모두 버리고 그 파멸을 아자토스에게」 · 「대표 조사자가 악마의 피리 소리를 찾아 뽑는다」. */
  function stepEncKeepBottom(table, step) {
    const cut = Math.max(0, table.enc.deck.length - step.count);
    table.enc.discard.push(...table.enc.deck.splice(0, cut));
    autoLog(table, '조우 덱 맨 밑 ' + step.count + '장만 남기고 ' + cut + '장을 버렸어요.');
  }

  function stepAsideToDiscard(table, step) {
    const moved = step.codes.filter((code) => takeAside(table, code));
    table.enc.discard.push(...moved);
    if (moved.length < step.codes.length) {
      log(table, '알림 — 따로 둔 카드에 「' + nameOf(step.codes[0]) + '」이(가) 모자라요. 남은 것은 손으로 조우 버린 더미에 놓아 주세요.');
    }
  }

  /* 무작위 열쇠: 적힌 열쇠 가운데 이 시나리오에서 아직 놓지 않은 것(table.keysDealt) 하나. */
  function stepKeyRandom(table, step) {
    const dealt = table.keysDealt || [];
    const left = step.pool.filter((key) => !dealt.includes(key));
    if (!left.length) {
      log(table, '알림 — 따로 둔 열쇠(' + step.pool.join(' · ') + ')가 더 없어요.');
      return;
    }
    const key = shuffle(left.slice())[0];
    table.keysDealt = dealt.concat(key);
    stepKeyPut(table, { key, code: step.code });
    autoLog(table, '따로 둔 열쇠 중 무작위로 「' + key + '」 열쇠를 「' + nameOf(step.code) + '」에 놓았어요.');
  }

  function stepTraitPurgeDoom(table, step) {
    const foes = table.enemies.filter((enemy) => enemy.at && hasTraitCode(enemy.code, step.trait));
    const doom = foes.reduce((sum, enemy) => sum + (enemy.doom || 0), 0);
    foes.forEach((enemy) => discardEnemy(table, enemy.uid));
    const goal = table.enemies.find((enemy) => sameCard(enemy.code, step.code));
    if (goal) {
      goal.doom = (goal.doom || 0) + doom;
    } else if (doom) {
      log(table, '알림 — 파멸 ' + doom + '을(를) 옮길 「' + nameOf(step.code) + '」이(가) 판에 없어요. 손으로 놓아 주세요.');
    }
    autoLog(
      table,
      MKH.data.traitName(step.trait) + ' 적 ' + foes.length + '을(를) 버리고 파멸 ' + doom + '을(를) 「' + nameOf(step.code) + '」에 옮겼어요.',
    );
  }

  /* 그 카드를 조우 덱 맨 위에 얹어 그 조사자가 뽑는다(뽑기와 같은 길 — 출현 · 폭로). */
  function drawThisFor(table, seat, code) {
    table.enc.deck.unshift(code);
    drawEncounter(table, seat, true);
  }

  function stepLeadDrawFind(table, step) {
    const lead = table.seats[table.order[0]];
    const zone = [table.enc.deck, table.enc.discard].find((cards) => cards.some((code) => step.codes.includes(code)));
    if (!lead || !zone) {
      log(table, '알림 — 조우 덱 · 버린 더미에 「' + nameOf(step.codes[0]) + '」이(가) 없어요. 카드 글대로 손으로 해 주세요.');
      return;
    }
    const code = zone.splice(
      zone.findIndex((one) => step.codes.includes(one)),
      1,
    )[0];
    shuffle(table.enc.deck);
    autoLog(table, lead.name + ': 「' + nameOf(code) + '」을(를) 찾아 뽑아요(조우 덱을 섞음).');
    drawThisFor(table, lead, code);
  }

  function stepMillDrawEach(table, step) {
    const top = table.enc.deck.splice(0, step.count);
    table.enc.discard.push(...top);
    const foes = top.filter((code) => (MKH.data.card(code) || {}).type_code === 'enemy' && hasTraitCode(code, step.trait));
    autoLog(table, '조우 덱 맨 위 ' + top.length + '장을 버렸어요 — ' + MKH.data.traitName(step.trait) + ' 적 ' + foes.length + '장.');
    standingSeats(table).forEach((seat) => {
      const code = foes.shift();
      if (code) {
        table.enc.discard.splice(table.enc.discard.lastIndexOf(code), 1);
        drawThisFor(table, seat, code);
      }
    });
  }

  /* 그 조우 세트의 카드를 어디에 있든(조우 덱 · 버린 더미 · 따로 둔 곳 · 더미 · 판의 적 · 위협 영역 · 승점 더미) 게임에서 뺀다. */
  function stepPurgeSets(table, step, write = autoLog) {
    const fits = (code) => step.sets.includes(encounterSetOf(code));
    const stays = (code) => !fits(code);
    const before = table.enc.deck.length + table.enc.discard.length + table.aside.length + table.enemies.length;
    table.enc.deck = table.enc.deck.filter(stays);
    table.enc.discard = table.enc.discard.filter(stays);
    table.aside = table.aside.filter(stays);
    table.victory = (table.victory || []).filter(stays);
    (table.piles || []).forEach((pile) => (pile.codes = pile.codes.filter(stays)));
    table.enemies.filter((enemy) => fits(enemy.code)).forEach((enemy) => discardEnemy(table, enemy.uid));
    table.enc.discard = table.enc.discard.filter(stays);
    seatList(table).forEach((seat) => (seat.threat = seat.threat.filter((item) => stays(item.code || item))));
    const after = table.enc.deck.length + table.enc.discard.length + table.aside.length + table.enemies.length;
    write(
      table,
      '조우 세트 ' + step.sets.map(encounterSetName).join(' · ') + '의 카드 ' + (before - after) + '장을 게임에서 뺐어요(위협 영역 · 승점 더미도).',
    );
  }

  /* 12-20 16:28 망령 「시나리오 조작도 검토」: 조우 덱 · 버린 더미에 섞인 세트를 통째로 — 「X 세트를 조우 덱과 버린 더미에서 찾아 게임에서 뺀다 / 따로 둔다」.
     조우 덱 메뉴 「조우 세트 통째로 …」(같은 세팅 일 「세트 게임에서 빼기」와 한 벌). */
  function encounterSets(table) {
    const codes = table.enc.deck.concat(table.enc.discard);
    return [...new Set(codes.map(encounterSetOf).filter(Boolean))]
      .map((set) => ({ set, name: encounterSetName(set), count: codes.filter((code) => encounterSetOf(code) === set).length }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  function purgeSetByHand(table, set) {
    stepPurgeSets(table, { sets: [set] }, log);
  }

  function asideSetByHand(table, set) {
    const fits = (code) => encounterSetOf(code) === set;
    const taken = table.enc.deck.filter(fits).concat(table.enc.discard.filter(fits));
    table.enc.deck = table.enc.deck.filter((code) => !fits(code));
    table.enc.discard = table.enc.discard.filter((code) => !fits(code));
    table.aside = table.aside.concat(taken);
    log(table, '조우 세트 ' + encounterSetName(set) + '의 카드 ' + taken.length + '장을 조우 덱 · 버린 더미에서 따로 뒀어요.');
  }

  function stepLeadDo(table, step) {
    const lead = table.seats[table.order[0]];
    if (lead) {
      runEffects(table, lead, { code: table.stepFrom || '' }, step.effects);
    }
  }

  function stepFloodWhere(table, step) {
    const hit = (place) => step.all || (step.trait ? hasTrait(place, step.trait) : place.revealed);
    const places = table.places.filter(hit);
    const by = step.level === '낮추기' ? -1 : 1;
    places.forEach((place) => setFlood(place, FLOOD_LEVELS[step.level] || (place.flood || 0) + by));
    autoLog(
      table,
      (step.all ? '모든 ' : step.trait ? MKH.data.traitName(step.trait) + ' ' : '공개한 ') + '장소 ' + places.length + '곳의 범람을 바꿨어요.',
    );
  }

  function stepDrawEach(table) {
    standingSeats(table).forEach((seat) => drawEncounter(table, seat, true));
  }

  /* 12-20 멜라티의 상점 「모든 조사자는 교전을 풀고 그리로 이동」. */
  function stepDisengageAll(table) {
    table.enemies.forEach((enemy) => (enemy.engaged = ''));
  }

  Object.assign(SETUP_STEPS, {
    disengageAll: stepDisengageAll,
    floodWhere: stepFloodWhere,
    drawEach: stepDrawEach,
    purgeSets: stepPurgeSets,
    leadDo: stepLeadDo,
    encKeepBottom: stepEncKeepBottom,
    asideToDiscard: stepAsideToDiscard,
    keyRandom: stepKeyRandom,
    traitPurgeDoom: stepTraitPurgeDoom,
    leadDrawFind: stepLeadDrawFind,
    millDrawEach: stepMillDrawEach,
  });

  /* 12-20 헴록 베일 광산 깊은 곳을 향해: 조사자마다 단서를 n개만 남긴다. */
  function stepSeatCluesKeep(table, step) {
    seatList(table)
      .filter((seat) => seat.clues > step.count)
      .forEach((seat) => {
        autoLog(table, seat.name + ' — 단서 ' + seat.clues + ' → ' + step.count + '.');
        seat.clues = step.count;
      });
  }

  function stepRevealedClueFill(table, step) {
    table.places
      .filter((place) => place.revealed && !(step.noVictory && (MKH.data.card(place.code) || {}).victory))
      .forEach((place) => {
        const want = clueCount(table, MKH.data.card(place.code) || {});
        if ((place.clues || 0) < want) {
          autoLog(table, '「' + nameOf(place.code) + '」의 단서 ' + (place.clues || 0) + ' → ' + want + '.');
          place.clues = want;
        }
      });
  }

  function stepDiscardTraitShuffle(table, step) {
    const taken = table.enc.discard.filter((code) => hasTraitCode(code, step.trait));
    table.enc.discard = table.enc.discard.filter((code) => !taken.includes(code));
    table.enc.deck = shuffle(table.enc.deck.concat(taken));
    autoLog(table, '조우 버린 더미에서 ' + step.trait + ' 카드 ' + taken.length + '장을 조우 덱에 섞었어요.');
  }

  function effectDigDraw(table, seat) {
    const thrown = [];
    let found = '';
    while (!found && table.enc.deck.length) {
      const top = table.enc.deck.shift();
      if ((MKH.data.card(top) || {}).type_code === 'enemy') {
        found = top;
      } else {
        thrown.push(top);
      }
    }
    table.enc.discard.push(...thrown);
    if (thrown.length) {
      autoLog(table, '조우 덱에서 ' + thrown.map((code) => '「' + nameOf(code) + '」').join(' · ') + '을(를) 버렸어요.');
    }
    if (!found) {
      log(table, '알림 — 조우 덱에 적이 없어요. 카드 글대로 손으로 해 주세요.');
      return;
    }
    drawThisFor(table, seat, found);
  }

  /* 12-20 돌아온 제단 위의 피 「조우 덱 · 버린 더미에서 납치를 찾아 뽑고 조우 덱을 섞는다」. */
  function effectFindDraw(table, seat, item, effect) {
    const zone = [table.enc.deck, table.enc.discard].find((cards) => cards.some((code) => effect.codes.some((want) => sameCard(code, want))));
    if (!zone) {
      log(table, '알림 — 조우 덱 · 버린 더미에 「' + nameOf(effect.codes[0]) + '」이(가) 없어요.');
      return;
    }
    const code = zone.find((one) => effect.codes.some((want) => sameCard(one, want)));
    zone.splice(zone.indexOf(code), 1);
    shuffle(table.enc.deck);
    autoLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 찾아 뽑았어요(조우 덱을 섞음).');
    drawThisFor(table, seat, code);
  }

  function stepPlaceClues(table, step) {
    /* 12-20 크느 얀 정찰 「판의 장소마다 단서 1」: @ 모두. */
    if (step.places.includes('모두')) {
      table.places.forEach((place) => stepPlaceClues(table, Object.assign({}, step, { places: [place.code] })));
      return;
    }
    const place = boardPlaceOf(table, step.places);
    if (!place) {
      log(table, '알림 — 단서를 놓을 장소가 판에 없어요. 손으로 해 주세요.');
      return;
    }
    const by = step.by * (step.per ? Math.max(1, table.order.length) : 1);
    place.clues = (place.clues || 0) + by;
    autoLog(table, '「' + nameOf(place.code) + '」에 단서 ' + by + '.');
  }

  Object.assign(SETUP_STEPS, {
    seatCluesKeep: stepSeatCluesKeep,
    placeClues: stepPlaceClues,
    revealedClueFill: stepRevealedClueFill,
    discardTraitShuffle: stepDiscardTraitShuffle,
  });

  Object.assign(FORCED_IF, {
    /* 12-20 분기로 「광차가 여기 있으면」. */
    '여기 탑승물 있음': (table, item) =>
      Boolean(hereOf(table, item)) && (table.vehicles || []).some((vehicle) => vehicle.at === hereOf(table, item).uid),
    '여기 열쇠 없음': (table, item, seat, key) =>
      Boolean(hereOf(table, item)) && !standingSeats(table).some((one) => one.at === hereOf(table, item).uid && (one.keys || []).includes(key)),
  });

  /* 12-20 16:14 망령 「남은거 계속 해」(손 조작 빈 곳): 조사자끼리 자원 · 단서 넘기기 — 전에는 내 − 와 상대 + 를 따로 눌러야 했다(카드 효과로 넘길 때 · 실수 고치기).
     n 이 'all' 이면 가진 것 모두. 규칙상 넘기는 것은 카드 효과가 있을 때뿐 — 탁자는 막지 않고 기록만 남긴다. */
  const GIVE_WORDS = { resources: '자원', clues: '단서' };

  function giveTo(table, fromId, toId, kind, count) {
    const from = table.seats[fromId];
    const to = table.seats[toId];
    if (!from || !to || from === to || !GIVE_WORDS[kind]) {
      return;
    }
    const amount = Math.min(from[kind] || 0, count === 'all' ? from[kind] || 0 : Number(count) || 0);
    if (!amount) {
      return;
    }
    from[kind] -= amount;
    to[kind] = (to[kind] || 0) + amount;
    log(table, from.name + ' → ' + to.name + ': ' + GIVE_WORDS[kind] + ' ' + amount + '개를 넘겼어요.');
  }

  /* 12-20 16:24 망령 「계 속 계 속 해」(손 조작 빈 곳): 조사자 카드 바꾸기 — 이스인의 육신(04244) · 기억을 잃은 조사자(05046 ~ 05049) · 산산이 조각난 자아(10661)처럼
     시나리오가 조사자 카드를 갈아 끼우는 때. 능력치 · 체력 · 정신력 · 고대 표식 · 조사자 단추는 모두 seat.code 를 따르니 그것만 바꾸고, 처음 카드는 seat.origCode 에 둔다
     (처음 카드로 돌아오면 지움). 피해 · 공포 · 손 · 덱은 그대로 — 시나리오 글이 옮기라는 것은 사람이 한다. */
  function swapInvestigator(table, seat, code) {
    const card = MKH.data.card(code);
    if (!card || (card.type_code !== 'investigator' && code !== seat.origCode) || code === seat.code) {
      return false;
    }
    const before = seat.code;
    seat.origCode = seat.origCode || before;
    if (code === seat.origCode) {
      delete seat.origCode;
    }
    seat.code = code;
    log(table, seat.name + ': 조사자 카드를 「' + nameOf(before) + '」에서 「' + nameOf(code) + '」(으)로 바꿨어요.');
    return true;
  }

  /* 손에서 무작위로 n장 버리기 — 카드 효과(「무작위로 1장 버린다」)를 손으로 할 때. 구문 일 「손 무작위 버리기 n」과 한 벌(버린 카드마다 기록은 discardFromHand). */
  function discardHandRandom(table, seat, count) {
    effectDiscardRandom(table, seat, null, { count });
  }
  /* ── 조각 07995_after_test.js — 전투 · 조사 · 회피 카드의 「판정을 연 뒤」 · 「끝나면」 ── */
  /* 12-22 망령 「남긴것 자동화 해」: 행동 줄은 있어도 뒤의 효과가 참고 줄로만 남아 있던 카드(약 270장)가 함께 쓰는 일.
     판정 뒤의 일 · 결정에서 「이 카드」는 영역에 있는 진짜 카드여야 소진 · 준비 · 토큰이 바뀐다. */
  function withLiveItem(table, entry, margin, run) {
    const seat = table.seats[entry.seat];
    const live = entry.uid && !entry.place && (zoneItem(seat, 'play', entry.uid) || zoneItem(seat, 'threat', entry.uid));
    const item =
      live ||
      Object.assign(
        { code: entry.code, uid: entry.uid || '', place: entry.place || '', host: entry.host || '' },
        entry.uid || entry.place ? {} : shownAgain(table, entry.code),
      );
    if (margin !== undefined) {
      item.margin = margin;
    }
    const done = run(item);
    if (live) {
      delete live.margin;
    }
    return done;
  }

  function effectAfterDo(table, seat, item, effect) {
    if (table.test) {
      const entry = laterEntry(table, seat, item, effect);
      table.test.successDo = (table.test.successDo || []).concat(entry);
      table.test.failDo = (table.test.failDo || []).concat(entry);
    }
  }

  function effectOpenDo(table, seat, item, effect) {
    const held = table.target;
    table.target = table.test ? table.test.target : held;
    runEffects(table, seat, item, effect.effects);
    table.target = held;
  }

  function effectHitByMargin(table, seat, item, effect) {
    const enemy = testedEnemy(table);
    if (enemy) {
      hurtEnemy(table, seat, enemy, Math.min(effect.to, Math.max(effect.from, wonBy(table, item))));
    }
  }

  /* 이 카드를 있던 곳(플레이 영역 · 위협 영역 · 낸 사건이면 버린 더미)에서 꺼낸다. 없으면 null. */
  function pullSelf(table, seat, item) {
    if (seat.play.includes(item) || seat.threat.includes(item)) {
      removeFromZones(seat, item);
      table.bag.push(...(item.sealed || []));
      return item.code;
    }
    const shown = shownSpot(table, item);
    if (shown) {
      LEAVE_SELF.shown(table, shown);
      return item.code;
    }
    const at = seat.discard.lastIndexOf(item.code);
    return at < 0 ? null : seat.discard.splice(at, 1)[0];
  }

  /* 수갑 · 괴물 속박 · 팔맷돌(판정한 적) · 지도 작성 · 해골 만능 열쇠 · 쇠스랑(내 장소). */
  function effectSelfAttach(table, seat, item, effect) {
    const enemy = effect.to === '판정한 적' ? testedEnemy(table) : null;
    const place = effect.to === '내 장소' ? placeOf(table, seat.at) : null;
    const code = (enemy || place) && pullSelf(table, seat, item);
    if (!code) {
      log(table, '알림 — 「' + nameOf(item.code) + '」을(를) 붙일 곳이 없어요.');
    } else if (enemy) {
      attachToCard(table, enemy, code, seat.id);
      autoLog(table, '「' + nameOf(code) + '」을(를) 「' + nameOf(enemy.code) + '」에 붙였어요.');
    } else {
      place.attach = (place.attach || []).concat({ code, owner: seat.id, tokens: item.tokens || 0 });
      autoLog(table, '「' + nameOf(code) + '」을(를) 「' + nameOf(place.code) + '」에 붙였어요.');
    }
  }

  function effectSelfToDeck(table, seat, item) {
    const code = pullAny(table, seat, item);
    delete seat.replayed;
    if (code) {
      seat.deck = shuffle(seat.deck.concat(code));
      autoLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 덱에 넣고 섞었어요.');
    }
  }

  /* 육신을 벗어난 경험. */
  function effectHandRenew(table, seat, item) {
    const count = seat.hand.length;
    seat.deck = shuffle(seat.deck.concat(seat.hand));
    seat.hand = [];
    autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」 — 손 ' + count + '장을 덱에 섞고 같은 수를 뽑아요.');
    runEffects(table, seat, item, MKH.auto.parseSteps('카드 뽑기 ' + count));
  }

  /* 사정에 밝다 · 육감 · 접이식 망원경 · 현지 지도: 다른 공개된 장소를 그곳에 있는 것처럼 조사한다. */
  const TEST_REACH = {
    '이어진 곳': (table, here) => neighbors(table, here),
    '2칸': (table, here) => neighbors(table, here).flatMap((place) => [place].concat(neighbors(table, place))),
    '공개된 곳': (table) => table.places,
  };

  function effectTestPlace(table, seat, item, effect) {
    const here = placeOf(table, seat.at);
    if (!table.test || table.test.kind !== 'investigate' || !here) {
      return;
    }
    const found = new Set([here].concat(TEST_REACH[effect.reach](table, here)).filter((place) => place.revealed));
    const options = Array.from(found).map((place) => ({
      text: '「' + nameOf(place.code) + '」' + (place === here ? '(내 장소)' : ''),
      tile: { place: place.uid },
      effects: [{ op: 'testPlaceAt', place: place.uid, go: effect.go }],
    }));
    askOne(table, seat, item, options, '조사할 다른 장소가 없어요.');
  }

  function effectTestPlaceAt(table, seat, item, effect) {
    if (table.test && table.test.kind === 'investigate') {
      if (effect.go && effect.place !== seat.at) {
        walkSeat(table, seat, effect.place);
      }
      table.test.target = effect.place;
      table.test.difficulty = testDifficulty(table, 'investigate', effect.place);
      log(table, seat.name + ': 「' + nameOf(placeOf(table, effect.place).code) + '」을(를) 조사해요(난이도 ' + table.test.difficulty + ').');
    }
  }

  /* 해석된 현실: 공개된 장소마다 단서 1. */
  function effectClueEach(table, seat, item) {
    const found = table.places.filter((place) => place.revealed && place.clues > 0);
    found.forEach((place) => (place.clues -= 1));
    seat.clues += found.length;
    autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」 — 장소 ' + found.length + '곳에서 단서 ' + found.length + '개.');
  }

  /* 혈류 통제: 판정한 적 말고 내 장소의 적 모두. */
  function effectHitOthers(table, seat, item, effect) {
    const tested = testedEnemy(table);
    table.enemies.filter((enemy) => enemy.at === seat.at && enemy !== tested).forEach((enemy) => hurtEnemy(table, seat, enemy, effect.count));
  }

  /* 전력을 다한 연구: 내 장소와 이어진 장소를 장막이 낮은 차례로 한 곳씩, 성공하는 동안 이어서 조사한다(done = 이미 조사한 곳). */
  function effectChainTest(table, seat, item, effect) {
    const done = effect.done || [];
    const here = placeOf(table, seat.at);
    if (table.test && table.test.endResult) {
      table.test.thenDo = [laterEntry(table, seat, item, { effects: [effect] })];
      return;
    }
    if (!here || table.test) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: ' + (here ? '지금 판정을 끝낸 뒤 해 주세요.' : '장소에 있어야 조사할 수 있어요.'));
      return;
    }
    const left = [here].concat(neighbors(table, here)).filter((place) => place.revealed && !done.includes(place.uid));
    const shroud = (place) => testDifficulty(table, 'investigate', place.uid);
    const lowest = Math.min(...left.map(shroud));
    const options = left
      .filter((place) => shroud(place) === lowest)
      .map((place) => ({
        text: '「' + nameOf(place.code) + '」 조사 (장막 ' + lowest + ')',
        tile: { place: place.uid },
        effects: [{ op: 'chainTestAt', place: place.uid, done }],
      }));
    askOne(table, seat, item, options, '더 조사할 장소가 없어요.');
  }

  function effectChainTestAt(table, seat, item, effect) {
    const actions = seat.actions;
    startTest(table, seat, 'investigate', effect.place);
    seat.actions = actions;
    table.test.source = item.code;
    table.test.successDo = [laterEntry(table, seat, item, { effects: [{ op: 'chainTest', done: effect.done.concat(effect.place) }] })];
  }

  /* 필사의 저항 · 「이거나 먹어라!」 · 범상치 않은 접근법: 손 칸 물건을 버리고 그 비용만큼. 판에 있던 것이면 뒤의 일도. */
  function effectTossItem(table, seat, item, effect) {
    const fits = (code) => {
      const card = MKH.data.card(code) || {};
      return card.type_code === 'asset' && traitsFit(code, ['Item']) && String(card.slot || '').includes('손');
    };
    const after = (code, text) => (text ? withX(text, putCost(seat, code, '그대로')) : []);
    const fromHand = seat.hand.filter(fits).map((code) => ({
      text: '「' + nameOf(code) + '」 (손 · 비용 ' + putCost(seat, code, '그대로') + ')',
      tile: { card: code, owner: seat.id },
      effects: [{ op: 'handDrop', code }].concat(after(code, effect.text)),
    }));
    const fromPlay = seat.play
      .filter((other) => fits(other.code))
      .map((other) => ({
        text: '「' + nameOf(other.code) + '」 (플레이 영역 · 비용 ' + putCost(seat, other.code, '그대로') + ')',
        tile: { card: other.code, owner: seat.id },
        effects: [{ op: 'tossAt', uid: other.uid }].concat(after(other.code, effect.text), after(other.code, effect.fromPlay)),
      }));
    askOne(table, seat, item, fromHand.concat(fromPlay), '버릴 손 칸 물건이 없어요.');
  }

  function effectTossAt(table, seat, item, effect) {
    const other = zoneItem(seat, 'play', effect.uid);
    if (other) {
      ASSET_DOES['버리기'](table, seat, other);
    }
  }

  const WON_BY = {
    '': (won, count) => won === count,
    이상: (won, count) => won >= count,
    미만: (won, count) => won < count,
  };

  Object.assign(IF_CHECKS, {
    beaten: (table) => Boolean(table.test && table.test.defeated),
    lastClue: (table) => Boolean(table.test && table.test.lastClue),
    wonBy: (table, seat, cond, item) => {
      const success = !table.test || testResult(table).success;
      return success ? WON_BY[cond.how](wonBy(table, item), cond.count) : cond.how === '미만';
    },
    lostBy: (table, seat, cond) => Boolean(table.test) && !testResult(table).success && shortfall(table) === cond.count,
    difficultyIs: (table, seat, cond) => Boolean(table.test) && table.test.difficulty === cond.count,
    pickedSpent: (table) => Boolean((targetEnemy(table) || {}).exhausted),
    pickedHeld: (table, seat, cond) => {
      const by = (targetEnemy(table) || {}).engaged || '';
      return { 나: by === seat.id, 남: Boolean(by) && by !== seat.id, '안 함': by !== seat.id }[cond.by];
    },
    pickedOnly: (table, seat) => {
      const mine = table.enemies.filter((enemy) => enemy.engaged === seat.id);
      return mine.length === 1 && mine[0] === (testedEnemy(table) || targetEnemy(table));
    },
    spentHere: (table, seat) => table.enemies.some((enemy) => enemy.at === seat.at && enemy.exhausted),
    cluesAtLeast: (table, seat, cond) => seat.clues >= cond.count,
    /* 급조 무기 · 어떻게든 해보자: 버린 더미 창의 「여기서 내기」로 낸 것(discardPlayHere 가 적는다). */
    replayed: (table, seat, cond, item) => seat.replayed === item.code,
    anyCommitted: (table) => COUNT_OF['올린 카드'](table) > 0,
    selfReady: (table, seat, cond, item) => !item.exhausted,
    countAtLeast: (table, seat, cond, item) => (countOf(table, seat, item, cond.word) || 0) >= cond.count,
    tokenTwin: (table) => lastTokens(table).some((token) => (table.sideTokens || []).includes(token)),
  });

  /* 결정의 선택지: 토큰이 모자라거나 이미 소진한 카드로는 고를 수 없다(「충전 1 쓰고 피해 +1」 · 「소진하고 피해 +1」). */
  Object.assign(DECIDE_CAN, {
    tokens: (table, seat, item, effect) => effect.by >= 0 || (item.tokens || 0) >= -effect.by,
    exhaust: (table, seat, item) => !item.exhausted,
  });

  Object.assign(CARD_EFFECTS, {
    afterDo: effectAfterDo,
    openDo: effectOpenDo,
    hitByMargin: effectHitByMargin,
    selfAttach: effectSelfAttach,
    selfToDeck: effectSelfToDeck,
    handRenew: effectHandRenew,
    clueEach: effectClueEach,
    hitOthers: effectHitOthers,
    testPlace: effectTestPlace,
    testPlaceAt: effectTestPlaceAt,
    chainTest: effectChainTest,
    chainTestAt: effectChainTestAt,
    tossItem: effectTossItem,
    tossAt: effectTossAt,
    testSkill: (table, seat, item, effect) => table.test && (table.test.skill = effect.skill),
  });

  /* ── 조각 07996_rest.js — 여러 장 한꺼번에 · 조사자 밑 카드 · 뽑은 조우 카드 무르기 · 단계 건너뛰기 · 조사자 본인 능력 ── */
  /* 12-22 09:59 망령 「더 자동화 해 남은 것도」: 줄이 하나도 없던 조사자 카드(약점 폭로 · 반응 · 조사자 본인 능력)가 함께 쓰는 일.
     고르는 것은 판 위 띠 「결정」, 탁자가 알 수 없는 것(이름 대기 · 비밀리에 보기)은 알림으로 남긴다. */
  const UNDER = '밑 카드';

  function tell(table, item, text) {
    log(table, '알림 — 「' + nameOf(item.code) + '」: ' + text);
  }

  /* ── 여러 장 한꺼번에 ── */
  function assetsOf(seat, effect) {
    return seat.play.filter(
      (asset) =>
        (MKH.data.card(asset.code) || {}).type_code === 'asset' &&
        traitsFit(asset.code, effect.traits || []) &&
        (!effect.hurt || (asset.damage || 0) + (asset.horror || 0) > 0),
    );
  }

  function effectPurgeDiscard(table, seat, item, effect) {
    const gone = seat.discard.filter((code) => !effect.keepWeak || !isWeakness(code));
    seat.discard = seat.discard.filter((code) => effect.keepWeak && isWeakness(code));
    seat.removed = (seat.removed || []).concat(gone);
    autoLog(table, seat.name + ': 버린 더미 ' + gone.length + '장을 게임에서 뺐어요.');
  }

  function shuffleAssetIn(table, seat, asset) {
    if (isPermanent(asset.code)) {
      return;
    }
    removeFromZones(seat, asset);
    table.bag.push(...(asset.sealed || []));
    shedAttached(table, asset);
    seat.deck = shuffle(seat.deck.concat(asset.code));
    autoLog(table, seat.name + ': 「' + nameOf(asset.code) + '」을(를) 덱에 섞었어요.');
  }

  function effectAssetsAll(table, seat, item, effect) {
    assetsOf(seat, effect).forEach((asset) => {
      if (effect.how === '덱에 섞기') {
        shuffleAssetIn(table, seat, asset);
      } else {
        ASSET_DOES[effect.how](table, seat, asset);
      }
    });
  }

  function effectHandToss(table, seat, item, effect) {
    const gone = seat.hand.filter((code) => traitsFit(code, effect.traits));
    seat.hand = seat.hand.filter((code) => !traitsFit(code, effect.traits));
    seat.discard.push(...gone);
    autoLog(table, seat.name + ': 손에서 ' + (gone.map((code) => '「' + nameOf(code) + '」').join(' · ') || '0장') + '을(를) 버렸어요.');
  }

  function effectEachAsset(table, seat, item, effect) {
    assetsOf(seat, effect).forEach((asset) => {
      const options = effect.options.map((option) => ({
        text: '「' + nameOf(asset.code) + '」 — ' + option.text,
        effects: [{ op: 'onAsset', owner: seat.id, uid: asset.uid, effects: option.effects }],
      }));
      askOne(table, seat, item, options, '');
    });
  }

  function hurtAsset(table, owner, asset, effect) {
    asset[effect.take] = Math.max(0, (asset[effect.take] || 0) + effect.by);
    log(table, owner.name + ': 「' + nameOf(asset.code) + '」의 ' + TAKE_WORDS[effect.take] + ' ' + asset[effect.take] + '.');
    if (effect.by > 0 && soakFull(asset)) {
      leaveZone(table, owner, 'play', asset.uid, false);
    }
  }

  function effectAssetGive(table, seat, item) {
    const at = table.pickedAsset;
    const owner = at && table.seats[at.owner];
    const options = standingSeats(table)
      .filter((one) => owner && one !== owner && one.at === owner.at)
      .map((one) => ({ text: one.name, tile: { who: one.id }, effects: [{ op: 'passAsset', from: owner.id, uid: at.uid, to: one.id }] }));
    askOne(table, seat, item, options, '같은 장소에 건넬 조사자가 없어요.');
  }

  /* 얹기: 플레이 중인 채 칸만 안 차지한다(도서관 이용권 · 엘리 호로비츠 박사 …) — 얹은 카드의 능력은 그대로 쓴다. */
  function hostItem(seat, item, code) {
    return code ? seat.play.find((one) => one.code.startsWith(code)) : zoneItem(seat, 'play', item.uid);
  }

  function effectAssetOnto(table, seat, item, effect) {
    const at = table.pickedAsset;
    const owner = at && table.seats[at.owner];
    const asset = owner && zoneItem(owner, 'play', at.uid);
    const host = hostItem(seat, item, effect.host);
    if (!asset || !host || asset === host) {
      return;
    }
    if (!effect.under) {
      asset.rides = host.uid;
      log(table, seat.name + ': 「' + nameOf(asset.code) + '」을(를) 「' + nameOf(host.code) + '」에 얹었어요(칸을 차지하지 않아요).');
      return;
    }
    if (isPermanent(asset.code)) {
      refusePermanent(table, asset.code);
      return;
    }
    removeFromZones(owner, asset);
    table.bag.push(...(asset.sealed || []));
    shedAttached(table, asset);
    host.attached = (host.attached || []).concat({ code: asset.code, owner: owner.id });
    autoLog(table, '「' + nameOf(asset.code) + '」을(를) 「' + nameOf(host.code) + '」 밑에 놓았어요.');
  }

  function effectRidersOff(table, seat, item, effect) {
    seat.play
      .filter((asset) => asset.rides && asset.rides === item.uid)
      .forEach((asset) => {
        if (effect.how === '내리기') {
          delete asset.rides;
          return;
        }
        leaveZone(table, seat, 'play', asset.uid, false);
        if (effect.how === '덱 밑으로' && seat.discard.includes(asset.code)) {
          seat.discard.splice(seat.discard.lastIndexOf(asset.code), 1);
          seat.deck.push(asset.code);
          autoLog(table, seat.name + ': 「' + nameOf(asset.code) + '」을(를) 덱 맨 밑에 놓았어요.');
        }
      });
  }

  function effectSwapBonded(table, seat, item, effect) {
    const asset = zoneItem(seat, 'play', item.uid);
    const at = table.aside.indexOf(effect.code);
    if (!asset || at < 0) {
      tell(table, item, '바꿀 결속 카드가 없어요.');
      return;
    }
    table.aside.splice(at, 1, asset.code);
    autoLog(table, seat.name + ': 「' + nameOf(asset.code) + '」을(를) 결속 카드 「' + nameOf(effect.code) + '」(으)로 바꿨어요.');
    asset.code = effect.code;
    asset.tokens = playItem(table, effect.code).tokens;
  }

  function copiesOf(seat, item) {
    return seat.play.filter((asset) => asset.code === item.code);
  }

  function effectSetAsideCopies(table, seat, item, effect) {
    copiesOf(seat, item)
      .slice(0, effect.count)
      .forEach((asset) => {
        removeFromZones(seat, asset);
        shedAttached(table, asset);
        table.aside.push(asset.code);
      });
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 ' + effect.count + '장을 따로 두었어요.');
  }

  function effectBurnCopy(table, seat, item) {
    seat.hand.splice(seat.hand.lastIndexOf(item.code), 1);
    seat.discard.push(item.code);
    log(table, seat.name + ': 손의 「' + nameOf(item.code) + '」 한 장을 버렸어요.');
  }

  function effectBondedDeal(table, seat, item, effect) {
    const codes = shuffle(effect.codes.filter((code) => table.aside.includes(code)));
    if (!codes.length) {
      tell(table, item, '따로 둔 결속 카드가 없어요.');
      return;
    }
    codes.forEach((code) => table.aside.splice(table.aside.indexOf(code), 1));
    seat.play.push(playItem(table, codes[0]));
    seat.deck = shuffle(seat.deck.concat(codes.slice(1)));
    autoLog(table, seat.name + ': 결속 카드 「' + nameOf(codes[0]) + '」을(를) 들이고 나머지 ' + (codes.length - 1) + '장은 덱에 섞었어요.');
  }

  function effectAttachDiscarded(table, seat, item, effect) {
    const fits = (code) =>
      code !== item.code &&
      (!effect.type || (MKH.data.card(code) || {}).type_code === effect.type) &&
      traitsFit(code, effect.traits) &&
      !isWeakness(code);
    const options = Array.from(new Set(seat.discard.slice().reverse().filter(fits))).map((code) => ({
      text: '「' + nameOf(code) + '」',
      tile: { card: code, owner: seat.id },
      effects: [{ op: 'attachFromDiscard', code }],
    }));
    askOne(table, seat, item, options, '버린 더미에 붙일 카드가 없어요.');
  }

  function effectAttachFromDiscard(table, seat, item, effect) {
    const host = zoneItem(seat, 'play', item.uid);
    const at = seat.discard.lastIndexOf(effect.code);
    if (host && at >= 0) {
      seat.discard.splice(at, 1);
      host.attached = (host.attached || []).concat({ code: effect.code, owner: seat.id });
      log(table, seat.name + ': 「' + nameOf(effect.code) + '」을(를) 「' + nameOf(host.code) + '」에 붙였어요.');
    }
  }

  /* 손에 들고 있는 동안 걸리는 약점(탑·XVI · 악마·XV · 불가사의한 종잇장 · 모피 수송품). */
  function heldRules(seat) {
    const rulesIn = (zone, codes) =>
      codes.flatMap((code) =>
        MKH.auto
          .whileHeld(code)
          .filter((rule) => rule.zone === zone)
          .map((rule) => Object.assign({ code }, rule)),
      );
    return rulesIn('hand', seat.hand).concat(
      rulesIn(
        'threat',
        seat.threat.map((item) => item.code),
      ),
    );
  }

  function heldBlock(seat, what) {
    const rule = heldRules(seat).find((one) => one.blocks === what);
    return rule ? rule.code : '';
  }

  function heldSum(seat, fits, key) {
    return heldRules(seat)
      .filter(fits)
      .reduce((sum, rule) => sum + rule[key], 0);
  }

  /* 고른 자산의 아이콘 가운데 지금 판정에 맞는 수(만반의 대비 · 찰리 케인). */
  function matchingIcons(table) {
    const at = table.pickedAsset;
    const asset = at && zoneItem(table.seats[at.owner], 'play', at.uid);
    return asset && table.test ? iconsOf(asset.code, table.test.skill) : 0;
  }

  /* ── 덱 · 컬렉션 ── */
  const PUT_CARD = {
    '버린 더미로': (seat, code) => seat.discard.push(code),
    '덱 밑으로': (seat, code) => seat.deck.push(code),
    '덱에 섞기': (seat, code) => (seat.deck = shuffle(seat.deck.concat(code))),
    손으로: (seat, code) => seat.hand.push(code),
  };

  function effectCollectCard(table, seat, item, effect) {
    PUT_CARD[effect.to](seat, effect.code);
    seat.gained = (seat.gained || []).concat(effect.code);
    autoLog(table, seat.name + ': 컬렉션의 「' + nameOf(effect.code) + '」 — ' + effect.to + '(끝내기 창의 얻은 카드에도 적었어요).');
  }

  /* 폭로 중인 약점은 아직 손에(revealWeakness), 낸 카드는 버린 더미에, 그 밖은 영역 · 공개한 카드에 있다. */
  function pullAny(table, seat, item) {
    if (item.fromHand && seat.hand.includes(item.code)) {
      return seat.hand.splice(seat.hand.lastIndexOf(item.code), 1)[0];
    }
    return pullSelf(table, seat, seat.play.concat(seat.threat).find((one) => one.uid && one.uid === item.uid) || item);
  }

  function effectRetireSelf(table, seat, item) {
    const code = pullAny(table, seat, item);
    if (code) {
      seat.removed = (seat.removed || []).concat(code);
      log(table, '알림 — ' + seat.name + ': 「' + nameOf(code) + '」을(를) 게임에서 뺐어요. 시트의 덱에서도 빼 주세요.');
    }
  }

  function effectSelfToDeckTop(table, seat, item) {
    const code = pullAny(table, seat, item);
    if (code) {
      seat.deck.unshift(code);
      autoLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 덱 맨 위에 놓았어요.');
    }
  }

  function effectCodeFromDiscard(table, seat, item, effect) {
    const found = seat.discard.filter((code) => code === effect.code).length;
    const count = effect.all ? found : Math.min(1, found);
    Array.from({ length: count }).forEach(() => {
      seat.discard.splice(seat.discard.lastIndexOf(effect.code), 1);
      PUT_CARD[effect.to](seat, effect.code);
    });
    log(table, seat.name + ': 버린 더미의 「' + nameOf(effect.code) + '」 ' + count + '장 — ' + effect.to + '.');
  }

  function effectFromDeck(table, seat, item, effect) {
    const at = seat.deck.indexOf(item.code);
    if (at < 0) {
      return;
    }
    seat.deck.splice(at, 1);
    if (effect.to === '플레이 영역에') {
      putInPlay(table, seat, playItem(table, item.code));
    } else {
      PUT_CARD[effect.to === '버리기' ? '버린 더미로' : effect.to](seat, item.code);
    }
    autoLog(table, seat.name + ': 덱에서 찾은 「' + nameOf(item.code) + '」 — ' + effect.to + '.');
  }

  function searchWatched(table, seatId, count) {
    const seat = table.seats[seatId];
    return seat.deck.slice(0, count || seat.deck.length).some((code) => MKH.auto.whenSearched(code).length);
  }

  /* 덱을 찾는 창을 열기 직전: 찾는 카드 가운데 「찾을 때」 줄이 있는 것(놀라운 발견 · 충격적인 발견 …). 찾기를 취소시키면 false. */
  function searchFound(table, seatId, count) {
    const seat = table.seats[seatId];
    const looked = new Set(seat.deck.slice(0, count || seat.deck.length));
    let goesOn = true;
    looked.forEach((code) =>
      MKH.auto.whenSearched(code).forEach((line) => {
        if (!autoOn(table)) {
          log(table, '알림 — ' + seat.name + ': 찾는 카드 가운데 「' + nameOf(code) + '」이(가) 있어요. 카드대로 해 주세요.');
          return;
        }
        autoLog(table, seat.name + ': 덱을 찾다가 「' + nameOf(code) + '」이(가) 나왔어요.');
        runEffects(table, seat, { code }, line.effects);
        if (line.cancels) {
          seat.deck = shuffle(seat.deck);
          autoLog(table, seat.name + ': 덱 찾기를 취소하고 덱을 섞었어요.');
          goesOn = false;
        }
      }),
    );
    return goesOn;
  }

  function effectDigSkill(table, seat, item, effect) {
    if (!table.test) {
      tell(table, item, '판정 중일 때만 돼요.');
      return;
    }
    const fits = (code) => {
      const card = MKH.data.card(code) || {};
      return card.type_code === 'skill' && !isWeakness(code) && [card.faction_code, card.faction2_code, card.faction3_code].includes(effect.faction);
    };
    const at = seat.deck.findIndex((code) => fits(code) && !commitBlocked(table, seat, code));
    const passed = seat.deck.splice(0, at < 0 ? seat.deck.length : at);
    const back = passed.filter((code) => effect.shuffle || isWeakness(code));
    const found = at < 0 ? '' : seat.deck.shift();
    seat.discard.push(...passed.filter((code) => !back.includes(code)));
    seat.deck = shuffle(seat.deck.concat(back));
    log(
      table,
      seat.name + ': 덱에서 ' + (found ? passed.length + '장을 넘겨 「' + nameOf(found) + '」을(를) 찾았어요.' : '올릴 기술을 못 찾았어요.'),
    );
    if (found) {
      assistWith(table, seat, found, false);
      commitNowEffects(table, seat, found);
    }
  }

  function effectPurgeTop(table, seat) {
    const code = seat.deck[0];
    if (!code || isWeakness(code)) {
      drawCard(table, seat);
      return;
    }
    const same = (one) => nameOf(one) === nameOf(code);
    let gone = 0;
    ['deck', 'hand', 'discard'].forEach((pile) => {
      gone += seat[pile].filter(same).length;
      seat[pile] = seat[pile].filter((one) => !same(one));
    });
    seat.play
      .filter((one) => same(one.code) && !isPermanent(one.code))
      .forEach((one) => {
        removeFromZones(seat, one);
        table.bag.push(...(one.sealed || []));
        shedAttached(table, one);
        gone += 1;
      });
    seat.removed = (seat.removed || []).concat(Array(gone).fill(code));
    autoLog(table, seat.name + ': 「' + nameOf(code) + '」 ' + gone + '장을 덱 · 손 · 버린 더미 · 플레이 영역에서 모두 찾아 게임에서 뺐어요.');
  }

  /* 노먼 위더스: 덱 맨 위를 펴 두고, 약점이 드러나면 뽑는다(table.js change() 뒤마다). */
  function topShown(table) {
    if (!autoOn(table)) {
      return;
    }
    standingSeats(table)
      .filter((seat) => MKH.auto.has(seat.code, 'openTop') && !seat.mulligan && seat.deck[0] && isWeakness(seat.deck[0]) && !deckLock(seat))
      .forEach((seat) => {
        autoLog(table, seat.name + ': 덱 맨 위에 약점 「' + nameOf(seat.deck[0]) + '」이(가) 드러나 뽑았어요.');
        drawCard(table, seat);
      });
  }

  /* 종말의 전조가 덱 맨 위에 있으면 덱을 뽑거나 찾지 못한다. */
  function deckLock(seat) {
    return seat.deck[0] && MKH.auto.has(seat.deck[0], 'deckLock') ? seat.deck[0] : '';
  }

  function effectPlayTop(table, seat, item, effect) {
    const code = seat.deck[0];
    if (!code || (MKH.data.card(code) || {}).type_code === 'skill' || isWeakness(code)) {
      tell(table, item, '덱 맨 위에 낼 수 있는 카드가 없어요.');
      return;
    }
    seat.deck.shift();
    seat.hand.push(code);
    seat.nextCuts = (seat.nextCuts || []).concat({ by: effect.by, type: '', traits: [], from: item.code, free: false, code });
    log(
      table,
      '알림 — ' + seat.name + ': 덱 맨 위의 「' + nameOf(code) + '」을(를) 손에 들었어요. 손에서 눌러 바로 내 주세요(비용 −' + effect.by + ').',
    );
  }

  /* ── 조사자 밑 카드(세피나 · 다이애나 · 조지 · 글로리아) — 따로 덱과 같은 자리(seat.sideDecks)라 조사자 칸에 장수가 뜬다 ── */
  function underOf(seat) {
    return (seat.sideDecks || {})[UNDER] || [];
  }

  function setUnder(seat, codes) {
    seat.sideDecks = Object.assign({}, seat.sideDecks, { [UNDER]: codes });
  }

  function takeUnder(seat, code) {
    const codes = underOf(seat).slice();
    codes.splice(codes.indexOf(code), 1);
    setUnder(seat, codes);
  }

  function effectTuckUnder(table, seat, item, effect) {
    const pile = effect.from === '손' ? 'hand' : 'discard';
    const busy = pile === 'hand' && table.test && table.test.seat === seat.id ? table.test.committed.map((at) => seat.hand[at]) : [];
    const fits = (code) =>
      (!effect.type || (MKH.data.card(code) || {}).type_code === effect.type) && (!effect.notWeak || !isWeakness(code)) && !busy.includes(code);
    const rest = effect.left > 1 ? [Object.assign({}, effect, { left: effect.left - 1 })] : [];
    const options = Array.from(new Set(seat[pile].filter(fits))).map((code) => ({
      text: '「' + nameOf(code) + '」',
      tile: { card: code, owner: seat.id },
      effects: [{ op: 'underPut', code, pile }].concat(rest),
    }));
    askOne(table, seat, item, options.length && effect.left > 1 ? options.concat(STOP_OPTION) : options, '밑에 놓을 카드가 없어요.');
  }

  function effectUnderPut(table, seat, item, effect) {
    const at = seat[effect.pile].lastIndexOf(effect.code);
    if (at >= 0) {
      seat[effect.pile].splice(at, 1);
      setUnder(seat, underOf(seat).concat(effect.code));
      log(table, seat.name + ': 카드 1장을 조사자 카드 밑에 놓았어요.');
    }
  }

  const UNDER_TO = {
    뽑기: (table, seat, code) => drawThisFor(table, seat, code),
    손으로: (table, seat, code) => seat.hand.push(code),
    버리기: (table, seat, code) => discardPileOf(table, seat, code).push(code),
    '게임에서 빼기': (table, seat, code) => (seat.removed = (seat.removed || []).concat(code)),
    '판정에 올리기': (table, seat, code) => {
      if (table.test) {
        assistWith(table, seat, code, false);
        commitNowEffects(table, seat, code);
      } else {
        seat.hand.push(code);
      }
    },
  };

  function effectUnderPick(table, seat, item, effect) {
    const rest = effect.left > 1 ? [Object.assign({}, effect, { left: effect.left - 1 })] : [];
    const options = Array.from(new Set(underOf(seat))).map((code) => ({
      text: '「' + nameOf(code) + '」',
      tile: { card: code, owner: seat.id },
      effects: [{ op: 'underGo', code, to: effect.to }].concat(rest),
    }));
    askOne(table, seat, item, options.length && effect.left > 1 ? options.concat(STOP_OPTION) : options, '밑에 카드가 없어요.');
  }

  function effectUnderGo(table, seat, item, effect) {
    if (underOf(seat).includes(effect.code)) {
      takeUnder(seat, effect.code);
      UNDER_TO[effect.to](table, seat, effect.code);
      log(table, seat.name + ': 밑의 「' + nameOf(effect.code) + '」 — ' + effect.to + '.');
    }
  }

  function effectUnderRandom(table, seat, item, effect) {
    const codes = underOf(seat);
    if (codes.length) {
      effectUnderGo(table, seat, item, { code: codes[Math.floor(Math.random() * codes.length)], to: effect.to });
    }
  }

  function effectUnderClear(table, seat, item) {
    underOf(seat).forEach((code) => effectUnderGo(table, seat, item, { code, to: '버리기' }));
  }

  function effectSelfUnder(table, seat, item) {
    const code = pullAny(table, seat, item);
    if (code) {
      setUnder(seat, underOf(seat).concat(code));
      autoLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 조사자 카드 밑에 놓았어요.');
    }
  }

  /* 완전기억능력 · 그림 속 세계: 똑같은 사건을 손에 들려 준다 — 내면 게임에서 빠진다. 밑 카드에서 베낀 것은 원래 카드가 밑에 남는다. */
  function effectCopyPlay(table, seat, item, effect) {
    const fits = (code) =>
      (MKH.data.card(code) || {}).type_code === 'event' && !isWeakness(code) && code !== item.code && traitsFit(code, effect.traits);
    const pool =
      effect.from === UNDER
        ? Array.from(new Set(underOf(seat).filter(fits))).map((code) => ({ code, owner: null }))
        : cardsIn(table, seat, effect.from, fits);
    const options = pool.map(({ code, owner }) => ({
      text: '「' + nameOf(code) + '」',
      tile: { card: code, owner: (owner || seat).id },
      effects: [{ op: 'copyTake', code, owner: owner ? owner.id : '' }],
    }));
    askOne(table, seat, item, options, '베낄 사건이 없어요.');
  }

  function effectCopyTake(table, seat, item, effect) {
    const owner = table.seats[effect.owner];
    if (owner && owner.discard.includes(effect.code)) {
      owner.discard.splice(owner.discard.lastIndexOf(effect.code), 1);
    }
    seat.hand.push(effect.code);
    seat.nextCuts = (seat.nextCuts || []).concat({ by: 0, type: '', traits: [], from: item.code, free: true, code: effect.code });
    seat.afterPlay = (seat.afterPlay || []).concat({ code: effect.code, to: '게임에서 빼기' });
    log(
      table,
      '알림 — ' +
        seat.name +
        ': 「' +
        nameOf(effect.code) +
        '」을(를) 손에 들었어요. 손에서 눌러 바로 내 주세요(비용은 내고 행동 없이 · 끝나면 게임에서 빠져요).',
    );
  }

  function effectReplayEvent(table, seat, item) {
    const code = seat.lastEvent;
    if (!code || !seat.discard.includes(code)) {
      tell(table, item, '버린 더미에 방금 낸 사건이 없어요.');
      return;
    }
    seat.discard.splice(seat.discard.lastIndexOf(code), 1);
    seat.hand.push(code);
    seat.nextCuts = (seat.nextCuts || []).concat({ by: 0, type: '', traits: [], from: item.code, free: true, code });
    log(table, '알림 — ' + seat.name + ': 「' + nameOf(code) + '」을(를) 다시 손에 들었어요. 손에서 눌러 바로 내 주세요(비용은 내고 행동 없이).');
  }

  /* ── 공격 · 조우 카드 무르기 ── */
  function effectCancelAttackPart(table, seat, item, effect) {
    const attack = table.lastAttack;
    const target = attack && !attack.cancelled && table.seats[attack.seat];
    const count = target ? (effect.max ? Math.min(effect.max, attack[effect.take]) : attack[effect.take]) : 0;
    if (!count) {
      tell(table, item, '방금 받은 공격의 ' + TAKE_WORDS[effect.take] + '이(가) 없어요. − 로 고쳐 주세요.');
      return;
    }
    target[effect.take] = Math.max(0, target[effect.take] - count);
    attack.saved = Object.assign({}, attack.saved, { [effect.take]: count });
    attack[effect.take] -= count;
    autoLog(
      table,
      '「' + nameOf(item.code) + '」 — ' + target.name + '이(가) 받은 공격의 ' + TAKE_WORDS[effect.take] + ' ' + count + '을(를) 취소했어요.',
    );
  }

  function effectHurtPickedBy(table, seat, item, effect) {
    const enemy = targetEnemy(table);
    const count = (countOf(table, seat, item, effect.count) || 0) + effect.more;
    if (enemy && count) {
      hurtEnemy(table, seat, enemy, count);
    }
  }

  function effectWithOtherEnemy(table, seat, item, effect) {
    const busy = [(table.lastAttack || {}).enemy, table.test ? table.test.target : (table.lastTest || {}).target];
    const pool = enemiesWithin(table, seat, effect.reach).filter((enemy) => !busy.includes(enemy.uid));
    askOne(table, seat, item, enemyOptions(pool, effect.effects), '고를 다른 적이 없어요.');
  }

  const RECALL_TO = {
    버리기: (table, code) => table.enc.discard.push(code),
    '덱에 섞기': (table, code) => (table.enc.deck = shuffle(table.enc.deck.concat(code))),
    '덱 위로': (table, code) => table.enc.deck.unshift(code),
    '게임에서 빼기': () => {},
  };

  /* 방금 뽑은 조우 카드(table.lastDrawn — 05_actions drawEncounter)를 어디에 있든 거둔다. 폭로 · 출현으로 이미 생긴 일은 되돌리기로. */
  function effectRecallDrawn(table, seat, item, effect) {
    const last = table.lastDrawn;
    const drawer = last && table.seats[last.seat];
    if (!drawer) {
      tell(table, item, '무를 조우 카드를 찾지 못했어요. 카드대로 손으로 해 주세요.');
      return;
    }
    const { code } = last;
    delete table.lastDrawn;
    const enemy = table.enemies.find((one) => one.uid === last.uid);
    const threat = drawer.threat.find((one) => one.code === code);
    const place = table.places.find((one) => (one.attach || []).some((entry) => (entry.code || entry) === code));
    const inDiscard = table.enc.discard.lastIndexOf(code);
    table.enc.shown = shownList(table).filter((entry) => entry.code !== code);
    if (enemy) {
      table.enemies = table.enemies.filter((one) => one !== enemy);
    } else if (threat) {
      removeFromZones(drawer, threat);
    } else if (place) {
      place.attach = place.attach.filter((entry) => (entry.code || entry) !== code);
    } else if (inDiscard >= 0) {
      table.enc.discard.splice(inDiscard, 1);
    }
    if (table.test && table.test.source === code) {
      returnTokens(table);
      delete table.test;
    }
    const host = zoneItem(seat, 'play', item.uid);
    if (effect.to === '이 카드에 붙이기' && host) {
      host.attached = (host.attached || []).concat({ code, owner: '' });
    } else {
      (RECALL_TO[effect.to] || RECALL_TO.버리기)(table, code);
    }
    autoLog(
      table,
      '「' + nameOf(item.code) + '」 — 「' + nameOf(code) + '」을(를) 물렀어요(' + effect.to + '). 이미 받은 피해 · 공포는 되돌리기 · − + 로.',
    );
  }

  /* ── 판정 ── */
  function effectDoubleDifficulty(table) {
    if (table.test) {
      table.test.difficulty *= 2;
      log(table, '이 판정의 난이도가 두 배가 돼 ' + table.test.difficulty + '이(가) 됐어요.');
    }
  }

  function effectOutcomeAgain(table) {
    const outcome = table.test && SUCCESS_OUTCOME[table.test.kind];
    if (outcome) {
      applyOutcome(table, outcome);
    }
    if (table.test) {
      laterEffects(table, table.test.successDo);
    }
  }

  function parleyMods(seat) {
    return seatCodes(seat).reduce(
      (sum, code) => ({ hard: sum.hard + MKH.auto.parleyMod(code, '난이도'), mod: sum.mod + MKH.auto.parleyMod(code, '보정') }),
      { hard: 0, mod: (seat.turnKinds || {}).parley || 0 },
    );
  }

  /* 교섭으로 연 판정이면 표시하고, 교섭 때만 붙는 카드(멋들어진 의상 · 순찰 …)를 넣는다. */
  function markParley(table) {
    const { test } = table;
    if (!test || test.parley) {
      return;
    }
    test.parley = true;
    const mods = parleyMods(table.seats[test.seat]);
    test.difficulty = Math.max(0, test.difficulty + mods.hard);
    test.mod += mods.mod;
    if (mods.hard || mods.mod) {
      autoLog(table, table.seats[test.seat].name + ': 교섭 판정 — 난이도 ' + signedOf(mods.hard) + ' · 보정 ' + signedOf(mods.mod) + '.');
    }
  }

  function signedOf(value) {
    return (value > 0 ? '+' : '') + value;
  }

  function effectCommitFromDiscard(table, seat, item, effect) {
    if (!table.test) {
      tell(table, item, '판정 중일 때만 돼요.');
      return;
    }
    const pool = effect.self ? [item.code] : Array.from(new Set(seat.discard.filter((code) => (MKH.data.card(code) || {}).type_code === 'skill')));
    const options = pool
      .filter((code) => seat.discard.includes(code) && !commitBlocked(table, seat, code))
      .map((code) => ({ text: '「' + nameOf(code) + '」', tile: { card: code, owner: seat.id }, effects: [{ op: 'commitDiscarded', code }] }));
    askOne(table, seat, item, options, '버린 더미에 올릴 기술이 없어요.');
  }

  function effectCommitDiscarded(table, seat, item, effect) {
    seat.discard.splice(seat.discard.lastIndexOf(effect.code), 1);
    assistWith(table, seat, effect.code, false);
    table.test.keep = (table.test.keep || []).concat({ seat: seat.id, code: effect.code, to: '덱에 섞기' });
    commitNowEffects(table, seat, effect.code);
  }

  /* ── 단계 ── */
  function effectSkipPhase(table) {
    table.phaseSkipped = true;
    if (table.phase === 0) {
      log(table, '알림 — 신화 단계에 이미 놓은 파멸은 주요사건 칸의 − 로 거둬 주세요.');
    }
    nextPhase(table);
    delete table.phaseSkipped;
  }

  function effectRepeatPhase(table) {
    const before = (table.phase + PHASES.length - 1) % PHASES.length;
    table.phase = before;
    if (before === PHASES.length - 1) {
      table.round -= 1;
    }
    if (before === 0) {
      mythosDoom(table);
    }
    if (before === INVESTIGATION_PHASE) {
      standingSeats(table).forEach((seat) => Object.assign(seat, { actions: turnActions(seat), done: false }));
    }
    log(table, PHASES[before] + ' 단계를 한 번 더 해요.');
  }

  /* ── 판의 카드 ── */
  /* 12-22: 장소에 놓인 카드(위니프리드 · 콘스탄스의 단서 떨어짐)도. */
  function effectFlipSelf(table, seat, item) {
    if (storyFace(item.code)) {
      effectBackStory(table, seat, item);
      return;
    }
    const zone = zoneItem(seat, 'play', item.uid) ? 'play' : 'threat';
    if (zoneItem(seat, zone, item.uid) && otherFace(item.code)) {
      flipZoneItem(table, seat, zone, item.uid);
      return;
    }
    const attached = ((placeOf(table, item.place) || {}).attach || []).findIndex((one) => (one.code || one) === item.code);
    if (attached >= 0 && otherFace(item.code)) {
      flipPlaceAttached(table, item.place, attached);
    } else {
      tell(table, item, '카드 창의 「뒤집기」로 뒤집어 주세요.');
    }
  }

  /* 행크 샘슨: 쓰러지는 대신 결속된 면으로 — 양면 중 어느 쪽인지 고른다. */
  function effectSwapSelf(table, seat, item, effect) {
    const options = effect.codes.map((code) => ({
      text: '「' + nameOf(code) + '」 — 체력 ' + (MKH.data.card(code) || {}).health + ' · 정신력 ' + (MKH.data.card(code) || {}).sanity,
      tile: { card: code },
      effects: [{ op: 'swapSelfTo', code }],
    }));
    askOne(table, seat, item, options, '바꿀 조사자 카드가 없어요.');
  }

  /* 쓰러지는 대신 바뀌는 조사자는 그 단추를 누를 때까지 쓰러뜨리지 않고 「위태」로 둔다(08_test holdOrDefeat). */
  function swapsWhenDown(seat) {
    return MKH.auto.buttons(seat.code).some((button) => button.effects.some((effect) => effect.op === 'swapSelf'));
  }

  function effectBondedIn(table, seat, item, effect) {
    const code = effect.codes.find((one) => table.aside.includes(one));
    if (!code) {
      tell(table, item, '따로 둔 결속 카드가 없어요.');
      return;
    }
    table.aside.splice(table.aside.indexOf(code), 1);
    const made = playItem(table, code);
    if (effect.count) {
      made.tokens = countOf(table, seat, item, effect.count) || 0;
    }
    (isWeakness(code) && (MKH.data.card(code) || {}).type_code !== 'asset' ? seat.threat : seat.play).push(made);
    autoLog(table, seat.name + ': 결속 카드 「' + nameOf(code) + '」을(를) 들였어요.');
  }

  function treacheriesIn(table, seat, effect) {
    const fits = (code) => (MKH.data.card(code) || {}).type_code === 'treachery' && !isWeakness(code) && traitsFit(code, effect.traits);
    const here = (at) => !effect.here || (seat.at && at === seat.at);
    const threats = seatList(table)
      .filter((one) => here(one.at))
      .flatMap((one) =>
        one.threat.filter((entry) => fits(entry.code)).map((entry) => ({ code: entry.code, on: 'threat', id: one.id, uid: entry.uid })),
      );
    const places = table.places
      .filter((place) => here(place.uid))
      .flatMap((place) =>
        (place.attach || [])
          .map((entry) => entry.code || entry)
          .filter(fits)
          .map((code) => ({ code, on: 'place', id: place.uid })),
      );
    const enemies = table.enemies
      .filter((enemy) => here(enemy.at) && !isElite(enemy))
      .flatMap((enemy) =>
        (enemy.attached || []).filter((entry) => fits(entry.code)).map((entry) => ({ code: entry.code, on: 'enemy', id: enemy.uid })),
      );
    const side = effect.here
      ? []
      : (table.agendaSide || []).filter((entry) => fits(entry.code)).map((entry) => ({ code: entry.code, on: 'side', id: '' }));
    return threats.concat(places, enemies, side);
  }

  function effectTreacheryPick(table, seat, item, effect) {
    const options = treacheriesIn(table, seat, effect).map((spot) => ({
      text: '「' + nameOf(spot.code) + '」',
      tile: { card: spot.code, owner: seat.id },
      effects: [{ op: 'treacheryDrop', spot }],
    }));
    askOne(table, seat, item, options, '버릴 재앙이 없어요.');
  }

  const DROP_FROM = {
    threat: (table, spot) => {
      const seat = table.seats[spot.id];
      seat.threat = seat.threat.filter((entry) => entry.uid !== spot.uid);
    },
    place: (table, spot) => {
      const place = placeOf(table, spot.id);
      place.attach.splice(
        place.attach.findIndex((entry) => (entry.code || entry) === spot.code),
        1,
      );
    },
    enemy: (table, spot) => {
      const enemy = table.enemies.find((one) => one.uid === spot.id);
      enemy.attached.splice(
        enemy.attached.findIndex((entry) => entry.code === spot.code),
        1,
      );
    },
    side: (table, spot) => (table.agendaSide = table.agendaSide.filter((entry) => entry.code !== spot.code)),
  };

  function effectTreacheryDrop(table, seat, item, { spot }) {
    DROP_FROM[spot.on](table, spot);
    table.enc.discard.push(spot.code);
    autoLog(table, seat.name + ': 「' + nameOf(spot.code) + '」을(를) 판에서 버렸어요.');
  }

  function effectBuryDefeated(table, seat, item) {
    const code = table.lastDefeated;
    const at = table.enc.discard.lastIndexOf(code);
    if (at < 0) {
      tell(table, item, '방금 쓰러뜨린 적이 버린 더미에 없어요.');
      return;
    }
    table.enc.discard.splice(at, 1);
    table.victory.push(code);
    autoLog(table, '「' + nameOf(code) + '」을(를) 승점 더미에 놓았어요.');
  }

  function effectClearThreat(table, seat) {
    seat.threat.slice().forEach((item) => leaveZone(table, seat, 'threat', item.uid, false));
  }

  /* 낸 사건이 버린 더미로 가지 않고 플레이 영역에 남는다. */
  function eventIntoPlay(table, seat, code) {
    const at = seat.discard.lastIndexOf(code);
    if (at >= 0) {
      seat.discard.splice(at, 1);
    }
    const live = playItem(table, code);
    seat.play.push(live);
    return live;
  }

  function effectKeepTreachery(table, seat, item) {
    const code = (table.lastReveal || {}).code;
    const at = code ? table.enc.discard.lastIndexOf(code) : -1;
    const shown = shownList(table).some((entry) => entry.code === code);
    if (at < 0 && !shown) {
      tell(table, item, '방금 처리한 재앙을 찾지 못했어요. 공개한 카드 창에서 붙여 주세요.');
      return;
    }
    const live = zoneItem(seat, 'play', item.uid) || eventIntoPlay(table, seat, item.code);
    if (shown) {
      table.enc.shown = shownList(table).filter((entry) => entry.code !== code);
    } else {
      table.enc.discard.splice(at, 1);
    }
    live.attached = (live.attached || []).concat({ code, owner: '' });
    autoLog(table, '「' + nameOf(code) + '」을(를) 「' + nameOf(item.code) + '」에 붙였어요.');
  }

  /* 케이트 윈스럽: 단서를 단서 없는 과학 · 도구 자산에. */
  function effectClueToAsset(table, seat, item, effect) {
    if (!seat.clues) {
      tell(table, item, '가진 단서가 없어요.');
      return;
    }
    const options = assetsOf(seat, effect)
      .filter((asset) => !asset.clues)
      .map((asset) => ({
        text: '「' + nameOf(asset.code) + '」',
        tile: { card: asset.code, owner: seat.id },
        effects: [{ op: 'onAsset', owner: seat.id, uid: asset.uid, effects: [{ op: 'assetClue', by: 1, mine: true }] }],
      }));
    askOne(table, seat, item, options, '단서를 놓을 자산이 없어요.');
  }

  function clueOnAsset(table, owner, asset, effect) {
    asset.clues = Math.max(0, (asset.clues || 0) + effect.by);
    owner.clues -= effect.mine ? effect.by : 0;
    log(table, owner.name + ': 「' + nameOf(asset.code) + '」 위 단서 ' + asset.clues + '.');
  }

  /* ── 적과 떨어져 있기 ── */
  function effectVortex(table, seat, item) {
    const options = table.places
      .filter((place) => table.enemies.some((enemy) => enemy.at === place.uid && !isElite(enemy)))
      .map((place) => ({ text: '「' + nameOf(place.code) + '」', tile: { place: place.uid }, effects: [{ op: 'vortexAt', place: place.uid }] }));
    askOne(table, seat, item, options, '정예가 아닌 적이 있는 장소가 없어요.');
  }

  function effectVortexAt(table, seat, item, effect) {
    const gone = table.enemies.filter((enemy) => enemy.at === effect.place && !isElite(enemy));
    table.enemies = table.enemies.filter((enemy) => !gone.includes(enemy));
    table.vortex = (table.vortex || []).concat(gone.map((enemy) => Object.assign(enemy, { engaged: '' })));
    autoLog(table, '적 ' + gone.length + '명을 라운드 끝까지 따로 뒀어요(토큰 · 붙은 카드는 그대로).');
  }

  function vortexReturns(table) {
    if (!(table.vortex || []).length) {
      return;
    }
    table.enemies.push(...table.vortex.map((enemy) => Object.assign(enemy, { exhausted: true })));
    autoLog(table, '따로 둔 적 ' + table.vortex.length + '명이 소진된 채 제 장소로 돌아왔어요.');
    delete table.vortex;
  }

  /* 라운드 끝까지 교전하지 못하는 조사자(그림자 속으로) · 그 장소의 정예 아닌 적(세크메트의 두건). */
  function hiddenFrom(table, enemy, seat) {
    const calm = (table.calm || []).some((one) => one.uid === enemy.uid && one.seat === seat.id);
    return Boolean(seat.hiddenRound) || calm;
  }

  function effectCalmHere(table, seat) {
    const calm = table.enemies.filter((enemy) => enemy.at === seat.at && !isElite(enemy));
    calm.filter((enemy) => enemy.engaged === seat.id).forEach((enemy) => (enemy.engaged = ''));
    table.calm = (table.calm || []).concat(calm.map((enemy) => ({ uid: enemy.uid, seat: seat.id })));
    autoLog(
      table,
      seat.name + ': 이 장소의 적 ' + calm.length + '명은 라운드 끝까지 ' + seat.name + '과(와) 교전하지 못해요(나도 그 적에게 피해를 못 줘요).',
    );
  }

  function roundCalmEnds(table) {
    vortexReturns(table);
    delete table.calm;
    endNextHurt(table);
    seatList(table).forEach((seat) => delete seat.hiddenRound);
  }

  /* ── 신화 단계의 조우 카드 ── */
  function effectDealDraws(table, seat, item) {
    const count = Math.min(standingSeats(table).length, table.enc.deck.length);
    const codes = table.enc.deck.splice(0, count);
    table.skipDraw = { round: table.round, code: item.code };
    codes.forEach((code) =>
      askOne(
        table,
        seat,
        item,
        standingSeats(table).map((one) => ({
          text: '「' + nameOf(code) + '」 → ' + one.name,
          tile: { who: one.id },
          effects: [{ op: 'dealTo', code, to: one.id }],
        })),
        '',
      ),
    );
    log(table, '알림 — ' + seat.name + ': 조우 카드 ' + count + '장을 나눠 주세요. 나 말고는 한 사람에 1장까지예요.');
  }

  function effectDealTo(table, seat, item, effect) {
    table.enc.deck.unshift(effect.code);
    drawEncounter(table, table.seats[effect.to], true);
  }

  function effectDrawAllMine(table, seat, item) {
    const count = standingSeats(table).length + 1;
    table.skipDraw = { round: table.round, code: item.code, next: true };
    log(table, seat.name + ': 이번 신화 단계의 조우 카드를 모두 뽑아요(첫 장은 급증 — 모두 ' + count + '장). 취소할 수 없어요.');
    Array.from({ length: count }).forEach(() => drawEncounter(table, seat, true));
  }

  /* ── 역할(롤라 헤이즈) ── */
  const ROLES = { guardian: '수호자', seeker: '탐구자', rogue: '무법자', mystic: '신비주의자', survivor: '생존자', neutral: '중립' };

  function effectRoleAsk(table, seat, item) {
    const options = Object.entries(ROLES)
      .filter(([role]) => role !== seat.role)
      .map(([role, word]) => ({ text: word, effects: [{ op: 'roleSet', role }] }));
    askOne(table, seat, item, options, '');
  }

  function effectRoleSet(table, seat, item, effect) {
    seat.role = effect.role;
    log(table, seat.name + ': 역할을 ' + ROLES[effect.role] + '(으)로 바꿨어요. 중립 카드와 이 역할의 카드만 내고 올릴 수 있어요.');
  }

  function effectRoleCrisis(table, seat) {
    const role = seat.role || 'neutral';
    seat.play
      .filter((item) => (MKH.data.card(item.code) || {}).faction_code === role && !isPermanent(item.code))
      .forEach((item) => leaveZone(table, seat, 'play', item.uid, false));
    const code = seat.deck.shift();
    if (code) {
      seat.discard.push(code);
      log(table, seat.name + ': 덱 맨 위의 「' + nameOf(code) + '」을(를) 버렸어요.');
      const next = (MKH.data.card(code) || {}).faction_code;
      effectRoleSet(table, seat, null, { role: isWeakness(code) || !ROLES[next] ? 'neutral' : next });
    }
  }

  /* ── 매트 · 판정 띠에 더 뜨는 단추: 버린 더미에서 쓰는 카드(뱃심 · 한 줄기 희망)와 덱 맨 위에서 쓰는 카드(종말의 전조) ── */
  function pileButtons(seat) {
    const from = (codes, op) =>
      Array.from(new Set(codes)).flatMap((code) =>
        MKH.auto
          .buttons(code)
          .map((button, index) => ({ code, index, label: button.label, button }))
          .filter(({ button }) => button.effects.some((effect) => effect.op === op)),
      );
    return from(seat.discard, 'fromDiscard').concat(from(seat.deck.slice(0, 1), 'fromDeckTop'));
  }

  /* ── 정산: 끝내기 창이 더하는 경험치 · 외상(교단에 진 “빚” · 난관에 봉착하다 · 이자벨을 찾아서 …) ── */
  function endTally(table, seat) {
    const places = table.places.flatMap((place) => (place.attach || []).filter((entry) => entry.owner === seat.id).map((entry) => entry.code));
    const spots = { 손: seat.hand, 판: seatCodes(seat).slice(1).concat(places) };
    const tally = { xp: seat.bonusXp || 0, physical: 0, mental: 0 };
    Object.entries(spots).forEach(([where, codes]) =>
      codes.flatMap((code) => MKH.auto.atGameEnd(code, where).filter((line) => line.key)).forEach((line) => (tally[line.key] += line.by)),
    );
    return tally;
  }

  /* ── 정비 ── */
  function upkeepCards(table, seat) {
    if (ruleBarred(table, seat, '정비 뽑기', '정비 단계에 카드를 뽑지 않아요')) {
      return;
    }
    const rules = seatCodes(seat).flatMap((code) => MKH.auto.upkeepRules(code));
    const renew = rules.find((rule) => rule.kind === '새 손');
    if (!renew) {
      const more = rules.filter((rule) => rule.kind === '카드').reduce((sum, rule) => sum + rule.by, 1);
      Array.from({ length: more }).forEach(() => drawCard(table, seat));
      return;
    }
    const gone = seat.hand.filter((code) => !isWeakness(code));
    seat.hand = seat.hand.filter(isWeakness);
    seat.discard.push(...gone);
    log(table, seat.name + ': 손의 약점 아닌 카드 ' + gone.length + '장을 버리고 ' + renew.by + '장까지 뽑아요.');
    let guard = renew.by;
    while (seat.hand.length < renew.by && guard > 0) {
      drawCard(table, seat);
      guard -= 1;
    }
  }

  function upkeepResources(seat) {
    return seatCodes(seat)
      .flatMap((code) => MKH.auto.upkeepRules(code))
      .filter((rule) => rule.kind === '자원')
      .reduce((sum, rule) => sum + rule.by, 1);
  }

  /* 아카치 오니엘레: 충전을 쓰는 자산이 하나 더 얹고 들어온다. */
  function moreUses(seat, item) {
    const kind = MKH.auto.usesLabel(item.code);
    const more = seatCodes(seat)
      .flatMap((code) => MKH.auto.usesBonus(code))
      .filter((rule) => rule.kind === kind);
    item.tokens += item.tokens > 0 ? more.reduce((sum, rule) => sum + rule.by, 0) : 0;
  }

  /* 차례를 시작할 때 · 끝낼 때 조사자 카드와 플레이 영역 카드의 강제. */
  /* 「이번 차례 다음에 받는 피해 +1」(청부업자)은 다음 차례가 시작되거나 라운드가 끝나면 사라진다. */
  function endNextHurt(table) {
    table.enemies.forEach((enemy) => delete enemy.nextHurt);
  }

  function turnForced(table, seat, when) {
    if (when === '차례 시작') {
      endNextHurt(table);
    }
    if (autoOn(table)) {
      [{ code: seat.code }].concat(seat.play.slice(), seat.threat.slice()).forEach((item) => runForced(table, seat, item, when));
    }
  }

  /* ── 뒤 문장이 손으로 남아 있던 카드들(12-22) ── */
  /* 이번 라운드에 뽑은 카드의 종류(한숨 돌리기 · 뭐가 닥치든 준비돼 있어). */
  function noteDrawn(table, seat, code) {
    const type = (MKH.data.card(code) || {}).type_code;
    const drew = seat.drew && seat.drew.round === table.round ? seat.drew.types : [];
    seat.drew = { round: table.round, types: Array.from(new Set(drew.concat(type))) };
  }

  /* 손의 이 카드를 행동 없이 깎은 비용으로 낼 수 있게 — 내는 것은 사람이 손 카드 창에서. */
  function offerPlay(table, seat, code, by) {
    seat.nextCuts = (seat.nextCuts || []).concat({ by, type: '', traits: [], from: code, free: true, code });
    log(table, '알림 — ' + seat.name + ': 손의 「' + nameOf(code) + '」을(를) 바로 낼 수 있어요(행동 없이). 손에서 눌러 주세요.');
  }

  function offerDrawn(table, seat, code) {
    const [rule] = MKH.auto.playDrawn(code);
    if (rule && table.active === seat.id && !seat.done && autoOn(table)) {
      offerPlay(table, seat, code, rule.by);
    }
  }

  function effectPlayTwin(table, seat, item, effect) {
    const twin = seat.hand.find((code) => nameOf(code) === nameOf(item.code));
    if (twin) {
      offerPlay(table, seat, twin, effect.by);
    }
  }

  function effectUnsealOne(table, seat, item) {
    const live = zoneItem(seat, 'play', item.uid);
    if (live && (live.sealed || []).length) {
      releaseToken(table, seat, live, live.sealed.length - 1);
    }
  }

  function effectTokenEach(table, seat, item, effect) {
    const seen = [];
    for (let left = effect.count; left > 0; left -= 1) {
      seen.push(...[nextFrom(table, seen)].filter(Boolean));
    }
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 공개한 토큰: ' + seen.map(tokenName).join(' · ') + '.');
    seen.filter((token) => tokenIn(effect.tokens, token)).forEach(() => runEffects(table, seat, item, effect.effects));
  }

  function effectCoin(table, seat, item, effect) {
    const heads = Math.random() < 0.5;
    autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」 — 동전 ' + (heads ? '앞면' : '뒷면') + '.');
    runEffects(table, seat, item, heads ? effect.heads : effect.tails);
  }

  /* 롤라 산티아고 · 알튼 오코널: X = 지금 장소의 장막값. 단추 조건(NEEDS)이 먼저 모자란지 본다. */
  function shroudHere(table, seat) {
    return testDifficulty(table, 'investigate', seat.at);
  }

  function effectPayShroud(table, seat, item, effect) {
    const count = shroudHere(table, seat);
    if (effect.pay === '자원') {
      seat.resources = Math.max(0, seat.resources - count);
    } else {
      const live = zoneItem(seat, 'play', item.uid) || item;
      live.tokens = Math.max(0, (live.tokens || 0) - count);
    }
    log(table, seat.name + ': 장막값만큼 ' + effect.pay + ' ' + count + '을(를) 냈어요.');
  }

  /* 별들 사이에 쓰여 있나니: 버린 맨 위 카드를 차례가 끝날 때까지 맞는 판정마다 올린다(버린 더미에 있는 동안). */
  function effectStarTop(table, seat) {
    const code = seat.deck.shift();
    if (code && isWeakness(code)) {
      seat.deck = shuffle(seat.deck.concat(code));
      autoLog(table, seat.name + ': 맨 위 카드가 약점 「' + nameOf(code) + '」이라 덱에 섞었어요.');
    } else if (code) {
      seat.discard.push(code);
      seat.starred = code;
      autoLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 버렸어요 — 이번 차례 동안 맞는 판정마다 저절로 올려요.');
    }
  }

  function starCommit(table, seat) {
    const code = seat.starred;
    const at = code ? seat.discard.lastIndexOf(code) : -1;
    if (at >= 0 && table.active === seat.id && autoOn(table) && iconsOf(code, table.test.skill) > 0 && !commitBlocked(table, seat, code)) {
      seat.discard.splice(at, 1);
      assistWith(table, seat, code, false);
      commitNowEffects(table, seat, code);
    }
  }

  /* 성공한 차이만큼 쓰되 이 카드의 토큰(· 장소의 단서)보다 많이는 못 쓴다(현세적인 안락 · 연구 일지). */
  function spendable(table, seat, item) {
    return Math.min(wonBy(table, item), (zoneItem(seat, 'play', item.uid) || item).tokens || 0);
  }

  Object.assign(COUNT_OF, {
    '섞은 카드': (table, seat) => seat.mixed || 0,
    '손 초과': (table, seat) => Math.max(0, seat.hand.length - handLimit(seat, table)),
    '이 카드 토큰': (table, seat, item) => (zoneItem(seat, 'play', item.uid) || item).tokens || 0,
    '쓸 토큰': spendable,
    '쓸 토큰과 단서': (table, seat, item) => Math.min(spendable(table, seat, item), (placeOf(table, seat.at) || {}).clues || 0),
    자원: (table, seat) => seat.resources,
    손: (table, seat, item) => seat.hand.length - (item && item.fromHand ? 1 : 0),
    '버린 더미': (table, seat) => seat.discard.length,
    '버린 더미 약점 아님': (table, seat) => seat.discard.filter((code) => !isWeakness(code)).length,
    덱: (table, seat) => seat.deck.length,
    [UNDER]: (table, seat) => underOf(seat).length,
    '공격 피해': (table) => ((table.lastAttack || {}).saved || {}).damage || (table.lastAttack || {}).damage || 0,
    '공격 공포': (table) => ((table.lastAttack || {}).saved || {}).horror || (table.lastAttack || {}).horror || 0,
    '지난 판정 피해': (table) => (table.test ? testAmount(table) : (table.lastTest || {}).amount || 0),
    '실패 차이': (table) => (table.test ? shortfall(table) : (table.lastTest || {}).short || 0),
    인원: (table) => standingSeats(table).length,
    '내 장소 소진된 적': (table, seat) => table.enemies.filter((enemy) => enemy.at === seat.at && enemy.exhausted).length,
    '남은 정신력': (table, seat) => ICON_COUNTS['남은 정신력'](table, seat),
    '단서 있는 자산': (table, seat) => seat.play.filter((asset) => asset.clues).length,
    '고른 적 자원': (table) => (targetEnemy(table) || {}).res || 0,
    '고른 자산 맞는 아이콘': matchingIcons,
    '파멸 있는 내 카드': (table, seat) => seat.play.concat(seat.threat).filter((one) => one.doom).length,
    '이 카드 피해': (table, seat, item) => item.damage || 0,
    '이 카드 피해 공포': (table, seat, item) => (item.damage || 0) + (item.horror || 0),
  });

  /* 「자산 특성 Firearm」 · 「자산 상처 있는」 · 「손 특성 Ally」 · 「뽑은 bless」처럼 꼬리말이 붙는 셈(countOf 가 표에 없으면 여기로). */
  const TAILED_COUNTS = [
    [
      /^(같은 장소 )?자산(?: 특성 (\S+))?( 상처 있는)?$/,
      (table, seat, found) => assetsOf(seat, { traits: found[2] ? found[2].split('|') : [], hurt: found[3] }).length,
    ],
    [/^손 특성 (\S+)$/, (table, seat, found) => seat.hand.filter((code) => traitsFit(code, found[1].split('|'))).length],
  ];

  function tailedCount(table, seat, word, item) {
    const hit = TAILED_COUNTS.map(([pattern, count]) => [word.match(pattern), count]).find(([found]) => found);
    return hit ? hit[1](table, seat, hit[0], item || { code: '' }) : null;
  }

  Object.assign(SEAT_COUNTS, {
    피해: (seat) => seat.damage || 0,
    공포: (seat) => seat.horror || 0,
    [UNDER]: (seat) => underOf(seat).length,
    '고서 자산': (seat) => seat.play.filter((asset) => hasTraitCode(asset.code, 'Tome')).length,
    '붙은 카드': (seat, item) => (item.attached || []).length,
  });

  Object.assign(IF_CHECKS, {
    myTurn: (table, seat) => table.active === seat.id && !seat.done,
    drewKind: (table, seat, cond) => Boolean(seat.drew) && seat.drew.round === table.round && seat.drew.types.includes(cond.type),
    sourceScenario: (table) => (MKH.data.card((table.test || {}).source) || {}).faction_code === 'mythos',
    sourceTrait: (table, seat, cond) => Boolean((table.test || {}).source) && traitsFit(table.test.source, cond.traits),
    strikerTrait: (table, seat, cond) => {
      const striker = table.enemies.find((enemy) => enemy.uid === (table.lastAttack || {}).enemy);
      return Boolean(striker) && hasTraitCode(striker.code, cond.trait);
    },
    myRole: (table, seat, cond) => (seat.role || 'neutral') === cond.role,
    pickedHunter: (table) => Boolean(targetEnemy(table)) && foeKeyword(table, targetEnemy(table), KEYWORD_HUNTER),
    drewTreachery: (table) => (MKH.data.card((table.lastDrawn || {}).code) || {}).type_code === 'treachery',
    inMyPlay: (table, seat, cond) => seat.play.some((item) => cond.codes.includes(item.code)),
  });

  /* 12-22 망령 「더 자동화 해 남은 것도」: 「손으로 해 주세요」로 남아 있던 한 문장들. */
  function printedShroud(place) {
    return (MKH.data.card(place.code) || {}).shroud || 0;
  }

  function effectExileSelf(table, seat, item) {
    const at = seat.discard.lastIndexOf(item.code);
    if (at >= 0) {
      seat.discard.splice(at, 1);
    }
    seat.exiled = (seat.exiled || []).concat(item.code);
    moveLog(table, seat.name + ': 「' + nameOf(item.code) + '」을(를) 추방했어요 — 다음 시나리오 전에 다시 사야 덱에 돌아와요.', item.code, { seat });
  }

  function effectDifficultyFrom(table, seat, item, effect) {
    const test = table.test;
    if (test && table.enemies.some((enemy) => enemy.uid === test.target)) {
      test.difficulty = testDifficulty(table, effect.from === '회피값' ? 'evade' : 'fight', test.target);
      log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 난이도를 적의 ' + effect.from + ' ' + test.difficulty + '(으)로.');
    }
  }

  /* 낡은 사냥용 소총: 걸리면(item.jammed) 풀 때까지 그 전투 능력을 못 쓴다. */
  function effectJamSelf(table, seat, item, effect) {
    const own = zoneItem(seat, 'play', item.uid);
    if (own) {
      own.jammed = effect.on;
      log(table, seat.name + ': 「' + nameOf(item.code) + '」' + (effect.on ? '이(가) 걸렸어요 — 풀기 전에는 못 써요.' : ' — 걸린 것을 풀었어요.'));
    }
  }

  /* 미제 사건: 장막값이 가장 높은 장소가 여럿이면 고르게 한다. */
  function effectClueOnDarkest(table, seat, item, effect) {
    const open = table.places.filter((place) => place.revealed);
    const best = Math.max(...open.map(printedShroud));
    const options = open
      .filter((place) => printedShroud(place) === best)
      .map((place) => ({
        text: '「' + nameOf(place.code) + '」에 단서 ' + effect.count,
        tile: { place: place.uid },
        effects: [{ op: 'clueOnPlace', uid: place.uid, count: effect.count }],
      }));
    if (options.length === 1) {
      runEffects(table, seat, item, options[0].effects);
    } else {
      askOne(table, seat, item, options, '공개된 장소가 없어요.');
    }
  }

  function clueOnPlace(table, seat, item, effect) {
    const place = placeOf(table, effect.uid);
    if (place) {
      place.clues = Math.max(0, (place.clues || 0) + effect.count);
      log(table, '「' + nameOf(place.code) + '」의 단서 ' + signedOf(effect.count) + '.');
    }
  }

  /* 아미나 지단의 파멸 · 토미 멀둔의 탄약: 다음에 들어오는 자산에 얹는다(seat.nextEnter — 차례가 끝나면 사라짐). */
  function enterExtras(table, seat, item) {
    if (!seat.nextEnter || (MKH.data.card(item.code) || {}).type_code !== 'asset') {
      return;
    }
    const { field, count } = seat.nextEnter;
    item[field] = (item[field] || 0) + count;
    delete seat.nextEnter;
    log(table, seat.name + ': 들어온 「' + nameOf(item.code) + '」에 ' + (field === 'doom' ? '파멸' : '토큰') + ' ' + count + '을(를) 더 얹었어요.');
  }

  function effectAtTurnEnd(table, seat, item, effect) {
    seat.turnEndDo = (seat.turnEndDo || []).concat({ code: item.code, text: effect.text });
    log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 차례가 끝날 때 할 일을 적어 두었어요.');
  }

  function turnEndDue(table, seat) {
    const due = seat.turnEndDo || [];
    delete seat.turnEndDo;
    delete seat.nextEnter;
    due.forEach((one) => {
      autoLog(table, seat.name + ': 「' + nameOf(one.code) + '」 — 차례가 끝날 때의 일.');
      runEffects(table, seat, { code: one.code, uid: '' }, MKH.auto.parseSteps(one.text));
    });
  }

  function effectSelfFromHand(table, seat, item) {
    const at = seat.hand.indexOf(item.code);
    if (at >= 0) {
      seat.hand.splice(at, 1);
      discardPileOf(table, seat, item.code).push(item.code);
      moveLog(table, seat.name + ': 손의 「' + nameOf(item.code) + '」을(를) 버렸어요.', item.code, { seat });
    }
  }

  function effectSelfEngage(table, seat, item) {
    const enemy = table.enemies.find((one) => one.uid === item.uid);
    if (enemy) {
      engageNow(table, seat, enemy);
    }
  }

  function tellEncounterTop(table, seat) {
    const [top] = table.enc.deck;
    log(table, top ? '조우 덱 맨 위 카드는 「' + nameOf(top) + '」이에요.' : '조우 덱이 비었어요.');
  }

  Object.assign(NEEDS, {
    needJam: (table, card, effect, seat) => Boolean((zoneItem(seat, 'play', card.uid) || {}).jammed) === effect.on,
    needSeal: (table, card, effect, seat) => ((zoneItem(seat, 'play', card.uid) || {}).sealed || []).length > 0,
    needShroud: (table, card, effect, seat) =>
      (effect.pay === '자원' ? seat.resources : (zoneItem(seat, 'play', card.uid) || {}).tokens || 0) >= shroudHere(table, seat),
    needCopies: (table, card, effect, seat) => copiesOf(seat, card).length >= effect.count,
    needParley: (table) => Boolean(table.test && table.test.parley),
    fromDiscard: (table, card, effect, seat) => seat.discard.includes(card.code),
    fromDeckTop: (table, card, effect, seat) => seat.deck[0] === card.code,
  });

  Object.assign(NEED_WORDS, {
    needJam: '걸린 상태가 안 맞아요 — 걸렸으면 먼저 풀어 주세요',
    needSeal: '봉인한 토큰이 없어요',
    needShroud: '장막값만큼 낼 것이 모자라요',
    needCopies: '같은 카드가 모자라요',
    needParley: '교섭 판정 중일 때만 써요',
    fromDiscard: '이 카드가 버린 더미에 있을 때만 써요',
    fromDeckTop: '이 카드가 덱 맨 위에 있을 때만 써요',
  });

  Object.assign(CARD_EFFECTS, {
    exileSelf: effectExileSelf,
    testStrikes: (table) => table.test && (table.test.strikes = true),
    difficultyFrom: effectDifficultyFrom,
    fixedTokens: (table, seat, item, effect) =>
      table.test && (table.test[effect.field] = effect.tokens.includes('열쇠') ? keysNearby(table, seat) : effect.tokens),
    jamSelf: effectJamSelf,
    clueOnDarkest: effectClueOnDarkest,
    clueOnPlace,
    clueOffHere: (table, seat, item, effect) => clueOnPlace(table, seat, item, { uid: seat.at, count: -effect.count }),
    nextEnter: (table, seat, item, effect) => (seat.nextEnter = { field: effect.field, count: effect.count }),
    mixEncounter: (table) => {
      shuffle(table.enc.deck);
      log(table, '조우 덱을 섞었어요.');
    },
    tellEncounterTop,
    toAttacker: (table, seat, item) => {
      const enemy = lastAttacker(table, item);
      if (enemy && enemy.at !== seat.at) {
        walkSeat(table, seat, enemy.at);
      }
    },
    selfEngage: effectSelfEngage,
    keepEngaged: picked((table, seat, enemy) => (enemy.engaged = seat.id)),
    selfFromHand: effectSelfFromHand,
    atTurnEnd: effectAtTurnEnd,
    purgeDiscard: effectPurgeDiscard,
    assetsAll: effectAssetsAll,
    handToss: effectHandToss,
    eachAsset: effectEachAsset,
    assetHurt: pickedAsset(hurtAsset),
    assetGive: effectAssetGive,
    passAsset: (table, seat, item, effect) => passZoneItem(table, { seat: effect.from, zone: 'play', uid: effect.uid }, 'play', effect.to),
    assetOnto: effectAssetOnto,
    ridersOff: effectRidersOff,
    collectCard: effectCollectCard,
    retireSelf: effectRetireSelf,
    codeFromDiscard: effectCodeFromDiscard,
    cancelAttackPart: effectCancelAttackPart,
    hurtPickedBy: effectHurtPickedBy,
    withOtherEnemy: effectWithOtherEnemy,
    recallDrawn: effectRecallDrawn,
    doubleDifficulty: effectDoubleDifficulty,
    outcomeAgain: effectOutcomeAgain,
    parleyNow: markParley,
    tuckUnder: effectTuckUnder,
    underPut: effectUnderPut,
    underPick: effectUnderPick,
    underGo: effectUnderGo,
    underRandom: effectUnderRandom,
    underClear: effectUnderClear,
    selfUnder: effectSelfUnder,
    copyPlay: effectCopyPlay,
    copyTake: effectCopyTake,
    replayEvent: effectReplayEvent,
    skipPhase: effectSkipPhase,
    repeatPhase: effectRepeatPhase,
    playTwin: effectPlayTwin,
    unsealOne: effectUnsealOne,
    tokenEach: effectTokenEach,
    coin: effectCoin,
    payShroud: effectPayShroud,
    starTop: effectStarTop,
    flipSelf: effectFlipSelf,
    swapSelf: effectSwapSelf,
    swapSelfTo: (table, seat, item, effect) => {
      swapInvestigator(table, seat, effect.code);
      checkDefeats(table);
    },
    bondedIn: effectBondedIn,
    bondedDeal: effectBondedDeal,
    swapBonded: effectSwapBonded,
    setAsideCopies: effectSetAsideCopies,
    burnCopy: effectBurnCopy,
    attachDiscarded: effectAttachDiscarded,
    attachFromDiscard: effectAttachFromDiscard,
    dropMine: (table, seat, item, effect) =>
      seat.play.filter((asset) => effect.codes.includes(asset.code)).forEach((asset) => leaveZone(table, seat, 'play', asset.uid, false)),
    pickedReady: picked((table, seat, enemy) => (enemy.exhausted = false)),
    pickedOpen: picked((table, seat, enemy, effect) => (enemy.nextHurt = (enemy.nextHurt || 0) + effect.by)),
    pickedRes: picked((table, seat, enemy, effect) => (enemy.res = Math.max(0, (enemy.res || 0) + effect.by))),
    pickedToDeck: picked((table, seat, enemy) => {
      const code = MOVE_FROM.enemy(table, { uid: enemy.uid });
      AWAY_TO['조우 덱에 섞기'](table, code);
      moveLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 조우 덱에 섞었어요.', code);
    }),
    assetFlip: pickedAsset((table, owner, asset) => flipZoneItem(table, owner, 'play', asset.uid)),
    assetCash: pickedAsset((table, owner, asset) => {
      owner.resources += asset.tokens || 0;
      log(table, owner.name + ': 「' + nameOf(asset.code) + '」의 토큰 ' + (asset.tokens || 0) + '개를 자원으로 받았어요.');
      asset.tokens = 0;
    }),
    selfToDeckTop: effectSelfToDeckTop,
    treacheryPick: effectTreacheryPick,
    treacheryDrop: effectTreacheryDrop,
    buryDefeated: effectBuryDefeated,
    clearThreat: effectClearThreat,
    commitFromDiscard: effectCommitFromDiscard,
    commitDiscarded: effectCommitDiscarded,
    fromDeck: effectFromDeck,
    digSkill: effectDigSkill,
    tallyXp: (table, seat, item, effect) => {
      seat.bonusXp = (seat.bonusXp || 0) + effect.by;
      log(table, seat.name + ': 이번 시나리오 경험치 ' + signedOf(effect.by) + ' — 끝내기 창에 더해져요.');
    },
    hideFromFoes: (table, seat) => {
      seat.hiddenRound = true;
      log(table, seat.name + ': 라운드 끝까지 적이 교전하지 못해요(나도 적에게 피해를 못 줘요).');
    },
    calmHere: effectCalmHere,
    vortex: effectVortex,
    vortexAt: effectVortexAt,
    dealDraws: effectDealDraws,
    dealTo: effectDealTo,
    drawAllMine: effectDrawAllMine,
    playTop: effectPlayTop,
    purgeTop: effectPurgeTop,
    roleAsk: effectRoleAsk,
    roleSet: effectRoleSet,
    roleCrisis: effectRoleCrisis,
    keepTreachery: effectKeepTreachery,
    clueToAsset: effectClueToAsset,
    assetClue: pickedAsset(clueOnAsset),
  });

  /* ── 조각 07997_events.js — 「…한 뒤」를 알아채는 때: 조작 앞뒤의 탁자를 견줘 생긴 일을 찾고 그 줄을 단 카드를 부른다 ── */
  /* 12-22 10:50 망령 「차례대로 전부」(시나리오 · 적 쪽 남은 자동화): 「네가 이동한 뒤 · 피해를 받은 뒤 · 이 장소에서 판정에 실패한 뒤 · 이 적이 피해를 받은 뒤 …」.
     동작마다 끼워 넣지 않고 한 조작이 끝나면(table.js change) 앞뒤를 견준다 — 손으로 고친 값도 같은 길. 견줘서 모르는 것(판정 · 카드 내기 · 쓰러뜨림)만
     그 자리에서 happen 으로 적는다. 한 조작에서 한 카드의 같은 줄은 한 번만 한다(서로 부르며 도는 일을 막는다). */
  const EVENT_ROUNDS = 4;
  let happened = [];

  function clearHappened() {
    happened = [];
  }

  /* what = 사건 이름(구문 「강제 <사건> 뒤」), detail = { seat, enemy, place, count, codes, margin … }. */
  function happen(what, detail) {
    happened.push(Object.assign({ what }, detail));
  }

  const SEAT_GAINS = [
    ['피해', 'damage'],
    ['공포', 'horror'],
    ['단서', 'clues'],
    ['자원', 'resources'],
    ['경보', 'alarm'],
  ];

  function seatEvents(before, after, seat) {
    const was = before.seats[seat.id];
    if (!was) {
      return [];
    }
    const place = seat.at;
    const made = SEAT_GAINS.filter(([, key]) => (seat[key] || 0) > (was[key] || 0)).map(([what, key]) => ({
      what,
      seat: seat.id,
      place,
      count: seat[key] - (was[key] || 0),
    }));
    const hurt = made.filter((event) => ['피해', '공포'].includes(event.what));
    if (hurt.length) {
      made.push({ what: '상처', seat: seat.id, place, count: hurt.reduce((sum, event) => sum + event.count, 0) });
    }
    if (was.at && place && was.at !== place) {
      made.push({ what: '떠남', seat: seat.id, place: was.at, from: was.at, to: place });
      made.push({ what: '이동', seat: seat.id, place, from: was.at, to: place });
    }
    seat.threat
      .filter((item) => !zoneItem(was, 'threat', item.uid))
      .forEach((item) => made.push({ what: '위협 들어옴', seat: seat.id, place, codes: [item.code], skip: item.uid }));
    was.play.concat(was.threat).forEach((item) => {
      if (!zoneItem(seat, 'play', item.uid) && !zoneItem(seat, 'threat', item.uid) && !heldElsewhere(after, item)) {
        made.push({ what: '판 떠남', seat: seat.id, place, items: [{ code: item.code, uid: item.uid, gone: true }] });
      }
    });
    if (seat.defeated && !was.defeated) {
      made.push({ what: seat.defeated === 'resign' ? '후퇴' : '쓰러짐', seat: seat.id, place });
    }
    return made;
  }

  /* 다른 조사자의 영역이나 장소로 옮겨 간 카드는 판을 떠난 것이 아니다. */
  function heldElsewhere(table, item) {
    return (
      seatList(table).some((seat) => zoneItem(seat, 'play', item.uid) || zoneItem(seat, 'threat', item.uid)) ||
      table.places.some((place) => (place.attach || []).some((entry) => (entry.code || entry) === item.code)) ||
      table.enemies.some((enemy) => (enemy.attached || []).some((entry) => entry.code === item.code))
    );
  }

  /* 적에게 생긴 일. 조사자는 한 사람을 정한다 — 교전한 사람, 아니면 판정한 · 차례인 사람(doer). */
  function enemyEvents(before, enemy, doer) {
    const was = before.enemies.find((one) => one.uid === enemy.uid);
    if (!was) {
      const came = { enemy: enemy.uid, place: enemy.at, seat: enemy.engaged || doer };
      return [Object.assign({ what: '적 나옴' }, came)].concat(enemy.shadow ? Object.assign({ what: '적 숨음' }, came) : []);
    }
    const base = { enemy: enemy.uid, place: enemy.at, seat: enemy.engaged || doer };
    const made = enemy.shadow && !was.shadow ? [Object.assign({ what: '적 숨음' }, base)] : [];
    if (enemy.damage > was.damage) {
      made.push(Object.assign({ what: '적 피해', count: enemy.damage - was.damage }, base, { seat: doer || enemy.engaged }));
    }
    if ((enemy.doom || 0) > (was.doom || 0)) {
      made.push(Object.assign({ what: '적 파멸', count: enemy.doom - (was.doom || 0) }, base));
    }
    if (enemy.at && was.at && enemy.at !== was.at) {
      made.push(Object.assign({ what: '적 떠남' }, base, { place: was.at, from: was.at }));
      made.push(Object.assign({ what: '적 들어옴', from: was.at }, base));
    }
    if (enemy.exhausted !== was.exhausted) {
      made.push(Object.assign({ what: enemy.exhausted ? '적 소진' : '적 준비' }, base));
    }
    if (enemy.engaged && enemy.engaged !== was.engaged) {
      made.push(Object.assign({ what: '적 교전' }, base));
    }
    if (enemy.code !== was.code) {
      made.push(Object.assign({ what: '적 뒤집힘' }, base));
    }
    if (was.shadow && !enemy.shadow) {
      made.push(Object.assign({ what: '적 드러남' }, base));
    }
    return made;
  }

  function placeEvents(before, place, doer) {
    const was = before.places.find((one) => one.uid === place.uid);
    if (!was) {
      return [{ what: '장소 나옴', seat: doer, place: place.uid }];
    }
    const made = [];
    const base = { seat: doer, place: place.uid };
    if (was.clues > 0 && !place.clues) {
      made.push(Object.assign({ what: '장소 단서 없음' }, base));
    }
    if ((place.doom || 0) > (was.doom || 0)) {
      made.push(Object.assign({ what: '장소 파멸', count: place.doom - (was.doom || 0) }, base));
    }
    if (place.revealed && !was.revealed) {
      made.push(Object.assign({ what: '장소 공개' }, base));
    }
    if ((place.flood || 0) !== (was.flood || 0)) {
      made.push(Object.assign({ what: (place.flood || 0) > (was.flood || 0) ? '범람' : '범람 빠짐' }, base));
    }
    if (place.infested && !was.infested) {
      made.push(Object.assign({ what: '장소 감염' }, base));
    }
    const newly = (place.attach || []).map((one) => one.code || one).slice((was.attach || []).length);
    if (newly.length) {
      made.push(Object.assign({ what: '장소 붙음', codes: newly }, base));
    }
    return made;
  }

  /* 판에서 사라진 적 · 장소. 장소는 거기 있던 조사자 id · 적 uid 를 who 에 — 「자리 잃은 모두 여기로」. */
  function goneEvents(before, after, doer) {
    const foes = before.enemies
      .filter((enemy) => !after.enemies.some((one) => one.uid === enemy.uid))
      .map((enemy) => ({ what: '적 사라짐', seat: enemy.engaged || doer, place: enemy.at, foe: enemy.code }));
    const places = before.places
      .filter((place) => !after.places.some((one) => one.uid === place.uid))
      .map((place) => ({
        what: '장소 사라짐',
        seat: doer,
        place: place.uid,
        codes: [place.code],
        who: seatList(before)
          .filter((seat) => seat.at === place.uid)
          .map((seat) => seat.id)
          .concat(before.enemies.filter((enemy) => enemy.at === place.uid).map((enemy) => enemy.uid)),
      }));
    return foes.concat(places);
  }

  /* 장소의 단서가 줄고 조사자의 단서가 는 만큼 = 발견. 그 차례의 장소별 합은 seat.turnClues(조건 「이번 차례 여기 단서 n 이상」). */
  function clueEvents(before, after) {
    const drops = after.places
      .map((place) => ({ place: place.uid, count: ((before.places.find((one) => one.uid === place.uid) || {}).clues || 0) - (place.clues || 0) }))
      .filter((drop) => drop.count > 0);
    return seatList(after).flatMap((seat) => {
      let gain = seat.clues - (before.seats[seat.id] || seat).clues;
      return drops.flatMap((drop) => {
        const count = Math.min(gain, drop.count);
        gain -= Math.max(0, count);
        return count > 0 ? [{ what: '단서 발견', seat: seat.id, place: drop.place, count }] : [];
      });
    });
  }

  function vehicleEvents(before, after, doer) {
    return (after.vehicles || [])
      .filter((vehicle) => {
        const was = (before.vehicles || []).find((one) => one.uid === vehicle.uid);
        return was && was.at !== vehicle.at;
      })
      .map((vehicle) => ({
        what: '탑승물 들어옴',
        seat: vehicle.driver || (vehicle.riders || [])[0] || doer,
        place: vehicle.at,
        codes: [vehicle.code],
      }));
  }

  function threadEvents(before, after, doer) {
    return threadDecks(after).flatMap((name) => {
      const [was, now] = [before[name], after[name]];
      if (!was || was.at !== now.at || (now.doom || 0) <= (was.doom || 0)) {
        return [];
      }
      return [{ what: '장 파멸', seat: doer, count: now.doom - (was.doom || 0), code: now.codes[now.at], total: now.doom }];
    });
  }

  function boardEvents(before, after) {
    const doer = (before.test && before.test.seat) || after.active || after.order[0];
    return seatList(after)
      .flatMap((seat) => seatEvents(before, after, seat))
      .concat(
        after.enemies.flatMap((enemy) => enemyEvents(before, enemy, doer)),
        after.places.flatMap((place) => placeEvents(before, place, doer)),
        threadEvents(before, after, doer),
        goneEvents(before, after, doer),
        cardEvents(before, after, doer),
        clueEvents(before, after),
        vehicleEvents(before, after, doer),
      );
  }

  /* 사건 하나가 부르는 카드: [앞말, 카드 자리, 받는 조사자]. 앞말 없음 = 그 조사자의 카드 · 지금 주요사건 · 목적과 그 옆, 「여기」 = 그 장소와 거기 있는 것,
     「이 적」 · 「이 장소」 · 「이 장」 = 그 자신, 「어디든」 = 판의 장소 · 적 모두. */
  function eventListeners(table, event) {
    const seat = table.seats[event.seat] || null;
    const list = [];
    const add = (scope, item) => item && list.push([scope, item, seat]);
    if (event.items) {
      event.items.forEach((item) => add('이 카드 ', item));
      return list;
    }
    if (seat) {
      [{ code: seat.code }].concat(seat.play, seat.threat).forEach((item) => item.uid !== event.skip && add('', item));
      seat.hand.forEach((code) => add('손 ', { code }));
    }
    threadDecks(table).forEach((name) => {
      const deck = table[name];
      const code = !deck.done && (deck.codes || [])[deck.at];
      add('', code && { code });
      add('이 ', event.code && event.code === code && { code });
      (deck.attached || []).forEach((item) => add('', { code: item.code, uid: item.uid, side: true, thread: name }));
    });
    (table.agendaSide || []).forEach((item) => add('', { code: item.code, uid: item.uid, side: true }));
    seatList(table).forEach((one) => one.play.concat(one.threat).forEach((item) => list.push(['어디든 ', item, one])));
    placeListeners(table, event, add);
    enemyListeners(table, event, add);
    return list;
  }

  function placeListeners(table, event, add) {
    table.places.forEach((place) => {
      const items = [{ code: place.code, place: place.uid }].concat(
        (place.attach || []).map((entry) => ({ code: entry.code || entry, place: place.uid })),
        table.enemies.filter((enemy) => enemy.at === place.uid).map((enemy) => ({ code: enemy.code, uid: enemy.uid })),
      );
      items.forEach((item) => {
        add('어디든 ', item);
        if (place.uid === event.place) {
          add('여기 ', item);
          if (item.code === place.code && !item.uid && !event.enemy) {
            add('이 ', item);
          }
        }
      });
    });
  }

  function enemyListeners(table, event, add) {
    const enemy = event.enemy && table.enemies.find((one) => one.uid === event.enemy);
    if (enemy) {
      add('이 ', { code: enemy.code, uid: enemy.uid });
      (enemy.attached || []).forEach((entry) => add('이 ', { code: entry.code, uid: '', host: enemy.uid, owner: entry.owner }));
    }
  }

  /* 한 사건을 알리고, 그 줄을 단 카드의 일을 한다. 하는 동안 table.event 는 그 사건, 「고른 적」은 그 사건의 적. */
  function fireEvent(table, event, done) {
    const saved = { target: table.target, margin: table.lastMargin };
    eventListeners(table, event).forEach(([scope, item, seat]) => {
      const when = scope + event.what + ' 뒤';
      const key = [when, seat ? seat.id : '', item.code, item.uid || item.place || item.host || ''].join('/');
      if (done.has(key) || !MKH.auto.forced(item.code, when).length) {
        return;
      }
      done.add(key);
      table.event = event;
      table.target = event.enemy || '';
      if (event.margin !== undefined) {
        table.lastMargin = event.margin;
      }
      runForced(table, seat, item, when);
    });
    delete table.event;
    ['target', 'margin'].forEach((key) => {
      const field = key === 'target' ? 'target' : 'lastMargin';
      if (saved[key] === undefined) {
        delete table[field];
      } else {
        table[field] = saved[key];
      }
    });
  }

  /* 이번 차례에 한 것(「이번 차례에 이동하지 않았으면」) — 차례를 시작할 때 비운다(startTurnNotes). */
  function noteDeeds(table, events) {
    events.forEach((event) => {
      const seat = table.seats[event.seat];
      if (seat && table.active === seat.id && !(seat.did || []).includes(event.what)) {
        seat.did = (seat.did || []).concat(event.what);
      }
      if (seat && table.active === seat.id && event.what === '단서 발견') {
        seat.turnClues = Object.assign({}, seat.turnClues, { [event.place]: ((seat.turnClues || {})[event.place] || 0) + event.count });
      }
    });
  }

  /* 쓰러진 적(판에서 빠진 뒤라 카드 번호 foe 로) · 그 적에 붙어 있던 카드. 받는 조사자는 판정한 · 교전했던 · 차례인 사람. */
  function defeatHappened(table, enemy) {
    const seat = (table.test && table.test.seat) || enemy.engaged || table.active || table.order[0];
    happen('적 쓰러짐', { seat, place: enemy.at, foe: enemy.code, count: enemy.doom || 0, clues: enemy.clues || 0 });
    const items = (enemy.attached || []).map((one) => ({ code: one.code, place: enemy.at, owner: one.owner }));
    if (items.length) {
      happen('붙은 적 쓰러짐', { seat, place: enemy.at, foe: enemy.code, items });
    }
  }

  /* 「쓰러지는 대신 …」: 앞의 조건이 맞으면 그 일을 하고 판에 남는다. */
  function defeatInstead(table, enemy) {
    const seat = table.seats[(table.test && table.test.seat) || enemy.engaged || table.active] || seatList(table)[0];
    const item = { code: enemy.code, uid: enemy.uid };
    const fits = (effects) =>
      effects.filter((effect) => effect.op === 'forcedCond').every((effect) => condMet(table, seat, effect.cond, item)) &&
      effects.filter((effect) => effect.op === 'forcedIf').every((effect) => FORCED_IF[effect.when](table, item, seat, effect.arg));
    const line = autoOn(table) && MKH.auto.insteadDefeat(enemy.code).find(fits);
    if (!line) {
      return false;
    }
    autoLog(table, '「' + nameOf(enemy.code) + '」 — 쓰러지는 대신 카드대로 했어요.');
    runEffects(
      table,
      seat,
      item,
      line.filter((effect) => !['forcedCond', 'forcedIf'].includes(effect.op)),
    );
    return true;
  }

  /* 「이 적은 (나를) 공격하지 못한다」 표시. */
  function foeCalmed(table, enemy, seat) {
    return marksOf(enemy, '공격 안 함') || alwaysRule(table, enemy, '공격 안 함') || Boolean(seat && marksOf(enemy, '공격 안 함:' + seat.id));
  }

  /* 판정으로 받은 피해에는 그 판정을 함께 적는다 — 「공격이 아닌 피해를 받은 뒤」. */
  function noteStruck(events) {
    const won = events.find((event) => event.what === '판정 성공' && event.enemy);
    events
      .filter((event) => won && event.what === '적 피해' && event.enemy === won.enemy)
      .forEach((event) => {
        event.test = won.test;
      });
  }

  function happenings(before, after) {
    if (!before || !before.seats || !before.places) {
      return;
    }
    followHosts(after);
    const done = new Set();
    let last = before;
    for (let round = 0; round < EVENT_ROUNDS; round += 1) {
      const events = happened.splice(0).concat(boardEvents(last, after));
      if (!events.length) {
        break;
      }
      last = structuredClone(after);
      noteStruck(events);
      noteDeeds(after, events);
      if (autoOn(after)) {
        events.forEach((event) => fireEvent(after, event, done));
      }
    }
    clearHappened();
    followHosts(after);
    sweepPiles(after);
    nextQueuedTest(after);
  }

  /* 판정에 성공 · 실패한 뒤(endTest 끝 — 판정은 이미 닫혔다). 「이 적 판정 성공」은 그 적을 겨눈 전투 · 회피. */
  function testHappened(table, test, result) {
    if (!result.drawn) {
      return;
    }
    const place = (table.seats[test.seat] || {}).at || '';
    const enemy = ['fight', 'evade'].includes(test.kind) ? test.target : '';
    const margin = result.success ? result.total - test.difficulty : test.difficulty - result.total;
    happen(result.success ? '판정 성공' : '판정 실패', {
      seat: test.seat,
      place,
      enemy,
      test: { kind: test.kind, skill: test.skill, target: test.target, source: test.source || '' },
      tokens: ((table.lastTest || {}).tokens || []).slice(),
      codes: (test.endCards || []).slice(),
      margin: Number.isFinite(margin) ? Math.max(0, margin) : 0,
      count: Number.isFinite(margin) ? Math.max(0, margin) : 0,
    });
  }

  /* ── 차례를 기다리는 판정: 판정이 열려 있을 때 또 판정을 여는 일은 줄을 세워, 지금 판정이 끝나면 이어서 연다 ── */
  function queueTest(table, seat, item, effects) {
    table.testQueue = (table.testQueue || []).concat({
      seat: seat.id,
      item: { code: item.code, uid: item.uid || '', place: item.place || '', host: item.host || '' },
      target: table.target || '',
      effects,
    });
  }

  function nextQueuedTest(table) {
    while (!table.test && (table.testQueue || []).length) {
      const [entry, ...rest] = table.testQueue;
      table.testQueue = rest;
      const seat = table.seats[entry.seat];
      if (seat && !seat.defeated) {
        autoLog(table, seat.name + ': ' + (entry.item.code ? '「' + nameOf(entry.item.code) + '」의 ' : '') + '판정 차례예요.');
        table.target = entry.target;
        runEffects(table, seat, entry.item, entry.effects);
        delete table.target;
      }
    }
  }

  function effectEachTest(table, seat, item, effect) {
    const fits = (one) => {
      const place = placeOf(table, one.at);
      const [, kind, word] = /^장소 (특성|카드) (\S+)$/.exec(effect.where) || [];
      const beside = /^적 곁 (\S+)$/.exec(effect.where);
      if (effect.notMe && one === seat) {
        return false;
      }
      if (effect.where === '여기') {
        return Boolean(place) && place === hereOf(table, item);
      }
      if (effect.where === '이어진 곳까지') {
        const here = hereOf(table, item);
        return Boolean(here && place) && (here === place || neighbors(table, here).includes(place));
      }
      if (beside) {
        return nearFoeWord(table, one, beside[1]);
      }
      if (effect.where === '범람 장소') {
        return Boolean(place) && (place.flood || 0) > 0;
      }
      if (effect.where === '내 장소') {
        return Boolean(seat) && one.at === seat.at;
      }
      return !kind || (Boolean(place) && (kind === '특성' ? traitsFit(place.code, word.split('|')) : word.split('|').includes(place.code)));
    };
    standingSeats(table)
      .filter(fits)
      .forEach((one) => queueTest(table, one, item, effect.effects));
    nextQueuedTest(table);
  }

  /* ── 조각 079985_always.js — 판에 있는 동안 늘 붙는 것(구문 「늘 …」): 적의 수치 · X 값 · 키워드 · 장소 장막 · 조사자 능력치 ── */
  /* 12-22 10:50 망령 「차례대로 전부」: 「…인 동안 +n」 · 「X 는 …의 수」 · 「다른 광신도 적은 사냥꾼을 얻는다」. 구문은 js/auto/03_syntax.js 의 'always' 줄. */
  function alwaysSources(table) {
    const spots = table.places.flatMap((place) =>
      (place.revealed ? [{ code: place.code, place: place.uid, at: place.uid }] : []).concat(
        (place.attach || []).map((entry) => ({ code: entry.code || entry, place: place.uid, at: place.uid })),
      ),
    );
    const foes = table.enemies.map((enemy) => ({ code: enemy.code, uid: enemy.uid, at: enemy.at, enemy }));
    const hosted = table.enemies.flatMap((enemy) =>
      (enemy.attached || []).map((card) => ({ code: card.code, host: enemy.uid, uid: card.uid, at: enemy.at, enemy })),
    );
    const threads = currentThreadCodes(table).map((code) => ({ code, at: '', thread: true }));
    const sides = (table.agendaSide || []).map((one) => ({ code: one.code, uid: one.uid, at: '' }));
    const zones = seatList(table).flatMap((seat) =>
      seat.play.concat(seat.threat).map((item) => Object.assign({}, item, { at: seat.at, holder: seat })),
    );
    return foes.concat(hosted, spots, threads, sides, zones);
  }

  function alwaysSeat(table, source) {
    return source.holder || (source.enemy && table.seats[source.enemy.engaged]) || null;
  }

  /* 지금 붙는 「늘」 줄 [{ source, line }] — 글이 없는 적(「글 없음」)의 줄은 뺀다. */
  function alwaysNow(table) {
    return alwaysSources(table)
      .filter((source) => !source.enemy || source.host || !marksOf(source.enemy, '글 없음'))
      .flatMap((source) => MKH.auto.always(source.code).map((line) => ({ source, line })));
  }

  function alwaysHolds(table, { source, line }, seat) {
    return line.conds.every((cond) => condMet(table, seat || alwaysSeat(table, source) || seatList(table)[0] || null, cond, source));
  }

  function alwaysReaches(table, source, line, at) {
    const near = () => neighbors(table, placeOf(table, source.at) || { code: '' }).some((place) => place.uid === at);
    return !line.reach || (Boolean(at) && (source.at === at || (line.reach === '이어진 곳까지' && Boolean(placeOf(table, source.at)) && near())));
  }

  function alwaysForFoe(table, enemy, seat) {
    return alwaysNow(table).filter((entry) => {
      const { source, line } = entry;
      const mine = Boolean(source.enemy) && source.enemy.uid === enemy.uid;
      const aimed = { '이 적': mine, '다른 적': !mine, '모든 적': true }[line.who];
      return (
        aimed &&
        (!line.ready || !enemy.exhausted) &&
        (!line.clued || enemy.clues > 0) &&
        (!line.spot || foeSpotFits(table, enemy, line.spot)) &&
        alwaysReaches(table, source, line, enemy.at) &&
        (!line.trait || traitsFit(enemy.code, line.trait.split('|'))) &&
        (!line.codes.length || line.codes.includes(enemy.code)) &&
        alwaysHolds(table, entry, mine ? seat : null)
      );
    });
  }

  /* 「감염된 곳」의 적 · 「장소 특성 X」에 있는 적에만. */
  function foeSpotFits(table, enemy, spot) {
    const place = placeOf(table, enemy.at);
    return Boolean(place) && (spot === '감염된 곳' ? Boolean(place.infested) : hasTrait(place, spot.replace(/_/g, ' ')));
  }

  /* 셈 하나(그 적이 누구와도 교전하지 않았으면 「아니면 n」). */
  function alwaysCount(table, source, part, seat) {
    const who = seat || alwaysSeat(table, source);
    if (!who && part.lone !== undefined && part.lone !== null) {
      return part.lone;
    }
    const value = countOf(table, who || seatList(table)[0], source, part.count);
    return Math.max(part.least || 0, value === null ? 0 : value);
  }

  function alwaysAmount(table, source, part, seat) {
    const times = part.count ? Math.min(part.most, Math.floor(alwaysCount(table, source, part, seat) / part.every)) : 1;
    return part.by * times * (part.per ? Math.max(1, table.order.length) : 1);
  }

  function alwaysSum(table, entries, stat, seat) {
    return entries.reduce(
      (sum, { source, line }) =>
        sum + line.parts.filter((part) => part.stat === stat && !part.set).reduce((all, part) => all + alwaysAmount(table, source, part, seat), 0),
      0,
    );
  }

  const FOE_PRINTED = { fight: 'enemy_fight', evade: 'enemy_evade', health: 'health' };

  /* 적의 인쇄된 값 — X 면 그 카드의 셈(「늘 이 적: 전투 = 셈 …」), 셈이 없으면 0(적 창의 수치 보정으로). */
  function foePrinted(table, enemy, stat, seat) {
    const entry = alwaysForFoe(table, enemy, seat).find(({ line }) => line.parts.some((part) => part.set && part.stat === stat));
    if (entry) {
      return alwaysCount(
        table,
        entry.source,
        entry.line.parts.find((part) => part.set && part.stat === stat),
        seat,
      );
    }
    return Math.max(0, (MKH.data.card(enemy.code) || {})[FOE_PRINTED[stat]] || 0);
  }

  /* 늘 붙는 키워드: 'gain' · 'lose' · ''. */
  function alwaysWord(table, enemy, word) {
    const parts = alwaysForFoe(table, enemy).flatMap(({ line }) => line.parts.filter((part) => part.word === word));
    return parts.some((part) => part.lose) ? 'lose' : parts.length ? 'gain' : '';
  }

  function alwaysRule(table, enemy, rule) {
    return alwaysForFoe(table, enemy).some(({ line }) => line.parts.some((part) => part.rule === rule));
  }

  /* 실패하면 되받아치는 키워드(보복 · 경계)가 지금 있는가 — 「…이면 경계를 얻는다」가 구문으로 있으면 글에 그 말이 있어도 조건을 따른다. */
  function foeStrikes(table, enemy, word) {
    if (marksOf(enemy, word + ' 없음') || marksOf(enemy, '글 없음')) {
      return false;
    }
    const now = marksOf(enemy, word) ? 'gain' : alwaysWord(table, enemy, word);
    const conditional = MKH.auto.always(enemy.code).some((line) => line.who === '이 적' && line.parts.some((part) => part.word === word));
    return now ? now === 'gain' : !conditional && String((MKH.data.card(enemy.code) || {}).text || '').includes(word);
  }

  /* 그 장소에 늘 붙는 것: 「여기 장막」 = 그 카드가 있는 장소, 「장소 특성 X」 = 판의 그 장소들. */
  function alwaysForPlace(table, place, seat = null) {
    const reaches = ({ source, line }) =>
      line.who === '장소'
        ? (!line.trait || hasTrait(place, line.trait)) && (!line.codes.length || line.codes.includes(place.code))
        : line.who === '여기 장막' && source.at === place.uid;
    return alwaysNow(table).filter((entry) => reaches(entry) && alwaysHolds(table, entry, seat));
  }

  /* seat = 조사하는 조사자(「이 장소를 조사하는 동안 손 카드마다 +1」) — 안 주면 거기 선 차례인 조사자, 없으면 거기 선 첫 조사자. */
  function alwaysShroud(table, place, seat = null) {
    const active = table.seats[table.active];
    const who = seat || (active && active.at === place.uid ? active : standingSeats(table).find((one) => one.at === place.uid)) || null;
    return alwaysSum(table, alwaysForPlace(table, place, who), 'shroud', who);
  }

  /* 그 장소에서 단서를 발견할 수 없다(파드마 암리타 · 에드윈 베넷). */
  /* 회피한 적: 소진하고 교전을 푼다. 「회피할 수 없다」 · 「소진할 수 없다」(구문 「늘 …: 회피 안 됨 | 소진 안 됨」)면 그만큼 하지 않는다. */
  function slipAway(table, enemy) {
    const barred = autoOn(table) && alwaysRule(table, enemy, '회피 안 됨');
    if (!barred) {
      enemy.exhausted = enemy.exhausted || !(autoOn(table) && alwaysRule(table, enemy, '소진 안 됨'));
      enemy.engaged = '';
    }
    return !barred;
  }

  function escapeFrom(table, seat, enemy) {
    const word = nameOf(enemy.code);
    if (!slipAway(table, enemy)) {
      noteLog(table, seat.name + ': 「' + word + '」은(는) 회피할 수 없는 적이에요 — 소진하거나 교전을 풀지 않았어요.');
      return;
    }
    noteLog(table, seat.name + ': 「' + word + '」을(를) 회피했어요(' + (enemy.exhausted ? '소진 · ' : '') + '교전 해제).');
  }

  /* 「피해로 쓰러지지 않는다」(에이소돌론) — 한도에 닿아도 판에 둔다. */
  function undying(table, enemy) {
    return autoOn(table) && alwaysRule(table, enemy, '쓰러지지 않음');
  }

  /* 그 장소에 있는 카드의 파멸을 모두(장소 · 적 · 붙은 카드 · 거기 선 조사자의 자산). */
  function doomAround(table, place) {
    const cards = seatList(table)
      .filter((seat) => seat.at === place.uid)
      .flatMap((seat) => seat.play.concat(seat.threat));
    const foes = table.enemies.filter((enemy) => enemy.at === place.uid);
    return (place.doom || 0) + sumBy(foes, doomOn) + sumBy((place.attach || []).concat(cards), (one) => one.doom || 0);
  }

  /* byCard = 조사가 아니라 카드 효과로 발견할 때(「조사로만 단서를 발견할 수 있다」도 막는다). */
  function clueBarred(table, place, byCard = false) {
    const shuts = byCard ? ['단서 못 찾음', '조사로만 단서'] : ['단서 못 찾음'];
    return autoOn(table) && alwaysForPlace(table, place).some(({ line }) => line.parts.some((part) => shuts.includes(part.rule)));
  }

  /* 장소의 인쇄된 장막값 — X 면 그 셈(「늘 여기 장막: 장막 = 셈 이 장소 층」). */
  function placePrinted(table, place) {
    const source = { code: place.code, place: place.uid, at: place.uid };
    const part = MKH.auto
      .always(place.code)
      .filter((line) => line.who === '여기 장막')
      .flatMap((line) => line.parts)
      .find((one) => one.set);
    return part ? alwaysCount(table, source, part) : Math.max(0, (MKH.data.card(place.code) || {}).shroud || 0);
  }

  /* 「늘 나 …」 = 그 카드를 앞에 둔 조사자만(12-22 이야기 묶음 — 해럴드 월스테드 · 숨은 실력자). */
  function reachesSeat(table, { source, line }, seat) {
    if (line.who === '나') {
      return source.holder ? source.holder.id === seat.id : Boolean(source.enemy) && !source.host && source.enemy.engaged === seat.id;
    }
    if (line.who === '모든 조사자') {
      return !line.trait || traitsFit(seat.code, line.trait.split('|'));
    }
    return line.who === '여기 조사자' && seat.at && alwaysReaches(table, source, Object.assign({}, line, { reach: line.reach || '여기' }), seat.at);
  }

  function alwaysSeatStat(table, seat, skill) {
    const entries = alwaysNow(table).filter((entry) => reachesSeat(table, entry, seat) && alwaysHolds(table, entry, seat));
    return alwaysSum(table, entries, skill, seat);
  }

  const sumBy = (list, value) => list.reduce((sum, one) => sum + (value(one) || 0), 0);
  const topBy = (list, value) => Math.max(0, ...list.map((one) => value(one) || 0));
  const doomOn = (place) => place.doom || 0;
  const foesOf = (table, trait) => table.enemies.filter((enemy) => traitsFit(enemy.code, trait.split('|')));

  /* 층: 맨 아래 줄이 0. 층이 정해진 장소(번호 · 층)를 적으면 거기서 센다(헴록 저택 — 지하가 나중에 생긴다). */
  function levelOf(table, place, base, at) {
    const ground = base && table.places.find((one) => one.code === base);
    return !place ? 0 : ground ? Number(at) + ground.row - place.row : topBy(table.places, (one) => one.row) - place.row;
  }

  function depthOf(table, place) {
    const start = placeOf(table, table.startedAt);
    return start && place ? Math.abs(place.row - start.row) + 1 : null;
  }

  function columnOf(table, place) {
    return place ? place.col - Math.min(...table.places.map((one) => one.col)) + 1 : 0;
  }

  /* 시작 장소(준비에서 조사자를 세운 곳 — table.startedAt)에서 몇 걸음 떨어졌나. */
  function stepsFromStart(table, seat) {
    const start = placeOf(table, table.startedAt);
    return start && seat.at ? distancesFrom(table, [start]).get(seat.at) || 0 : null;
  }

  /* 그 장소와 이어진 길에 놓인 방벽의 합. */
  function barrierSum(place) {
    return Object.values((place && place.barriers) || {}).reduce((sum, count) => sum + count, 0);
  }

  /* 그 장소의 「대피소 n」(구문 「표시: 대피소 n」). */
  function shelterOf(place) {
    const tag = place ? MKH.auto.placeTags(place.code).find((text) => text.startsWith('대피소 ')) : '';
    return tag ? Number(tag.split(' ')[1]) : 0;
  }

  const seatPlace = (table, seat) => placeOf(table, seat.at);

  /* 「늘 …」 · 「토큰 X …」 · 「무리 X」가 쓰는 셈. */
  Object.assign(COUNT_OF, {
    '이 장소 층': (table, seat, item) => levelOf(table, hereOf(table, item)),
    '내 장소 층': (table, seat) => levelOf(table, seatPlace(table, seat)),
    /* 서부 장벽: 층을 시작 장소부터 센다(시작 장소 = 1). */
    '이 장소 수심': (table, seat, item) => depthOf(table, hereOf(table, item)),
    '내 장소 수심': (table, seat) => depthOf(table, seatPlace(table, seat)),
    '이 장소 열': (table, seat, item) => columnOf(table, hereOf(table, item)),
    '내 장소 열': (table, seat) => columnOf(table, seatPlace(table, seat)),
    '손 카드': (table, seat) => seat.hand.length,
    '경보 최고': (table) => (table.seats[table.active] ? table.seats[table.active].alarm || 0 : topBy(seatList(table), (seat) => seat.alarm)),
    '경보 가장 높은': (table) => topBy(seatList(table), (seat) => seat.alarm),
    '여기 경보 최고': (table, seat, item) =>
      topBy(
        seatList(table).filter((one) => hereOf(table, item) && one.at === hereOf(table, item).uid),
        (one) => one.alarm,
      ),
    '인쇄 힘': (table, seat) => (MKH.data.card(seat.code) || {}).skill_combat || 0,
    '인쇄 민첩': (table, seat) => (MKH.data.card(seat.code) || {}).skill_agility || 0,
    '이 장소 파멸 모두': (table, seat, item) => (hereOf(table, item) ? doomAround(table, hereOf(table, item)) : 0),
    '이 적 무리 수': (table, seat, item) => ((item.enemy || {}).swarm || []).length,
    '주요목적 단계 앞섬': (table, seat, item) => countOf(table, seat, item, '주요목적 단계') - countOf(table, seat, item, '주요사건 단계'),
    '붙은 카드 수': (table, seat, item) => ((item.enemy || {}).attached || []).length,
    '다른 적 수': (table) => table.enemies.length - 1,
    '조사자 단서 합': (table) => sumBy(seatList(table), (seat) => seat.clues),
    '조사자 열쇠 합': (table) => sumBy(seatList(table), (seat) => (seat.keys || []).length),
    '판 파멸': (table) => totalDoom(table),
    '적 파멸 합': (table) => sumBy(table.enemies, doomOn),
    '적 파멸 최고': (table) => topBy(table.enemies, doomOn),
    '장소 파멸 합': (table) => sumBy(table.places, doomOn),
    '장소 파멸 최고': (table) => topBy(table.places, doomOn),
    '파멸 있는 장소': (table) => table.places.filter(doomOn).length,
    '적과 자산 파멸': (table) => sumBy(table.enemies.concat(seatList(table).flatMap((seat) => seat.play)), doomOn),
    '주요사건 파멸 합': (table) => sumBy(threadDecks(table).filter(isAgendaDeck), (name) => table[name].doom),
    '주요사건 파멸 최고': (table) => topBy(threadDecks(table).filter(isAgendaDeck), (name) => table[name].doom),
    '판 장소': (table) => table.places.length,
    '공개한 장소': (table) => table.places.filter((place) => place.revealed).length,
    '그림자 적': (table) => table.enemies.filter((enemy) => enemy.shadow).length,
    '내 장소 방벽': (table, seat) => barrierSum(seatPlace(table, seat)),
    '시작에서 걸음': (table, seat) => stepsFromStart(table, seat),
    '내 장소 대피소': (table, seat) => shelterOf(seatPlace(table, seat)),
    '밑 카드 없는 장소': (table) => table.places.filter((place) => !(place.under || []).length).length,
    '버린 덱 카드 비용': (table, seat) => sumBy(seat.milled || [], (code) => Math.max(0, Number((MKH.data.card(code) || {}).cost) || 0)),
    '승점 이야기': (table) => table.victory.filter((code) => (MKH.data.card(code) || {}).type_code === 'story').length,
    '복수 점수': (table) =>
      sumBy(
        table.victory.concat(table.places.filter((place) => placeRule(table, place, '복수로 침')).map((place) => place.code)),
        (code) => (MKH.data.card(code) || {}).vengeance,
      ),
    '내 장소 이야기 자산': (table, seat) => storyAssetsAt(table, seat.at).length,
  });

  /* 그 장소에 있는 이야기 자산(놓인 것 · 거기 선 조사자가 조종하는 것). */
  function storyAssetsAt(table, at) {
    const place = placeOf(table, at);
    const laid = place ? (place.attach || []).map((one) => one.code || one) : [];
    const held = seatList(table).filter((one) => one.at && one.at === at);
    return laid.concat(held.flatMap((one) => one.play.map((item) => item.code))).filter((code) => {
      const card = MKH.data.card(code) || {};
      return card.type_code === 'asset' && Boolean(card.encounter_code);
    });
  }

  /* 판에 나와 있는 재앙(위협 영역 · 장소 · 적 · 장에 붙은 것 · 주요사건 옆). */
  function treacheriesOut(table) {
    return zoneItems(table)
      .concat(
        table.agendaSide || [],
        table.places.flatMap((place) => place.attach || []),
        table.enemies.flatMap((enemy) => enemy.attached || []),
        threadDecks(table).flatMap((name) => table[name].attached || []),
      )
      .map((one) => one.code || one)
      .filter((code) => (MKH.data.card(code) || {}).type_code === 'treachery');
  }

  TAILED_COUNTS.push(
    [
      /^무리까지 (\S+)$/,
      (table, seat, found, item) => {
        const here = hereOf(table, item);
        const same = table.enemies.filter((enemy) => here && enemy.at === here.uid && found[1].split('|').includes(enemy.code));
        return sumBy(same, (enemy) => 1 + (enemy.swarm || []).length);
      },
    ],
    [
      /^(이|내) 장소 층 (\S+)=(\d+)$/,
      (table, seat, found, item) => levelOf(table, found[1] === '내' ? seatPlace(table, seat) : hereOf(table, item), found[2], found[3]),
    ],
    [/^내 장소 특성 적 (\S+)$/, (table, seat, found) => foesOf(table, found[1]).filter((enemy) => enemy.at && enemy.at === seat.at).length],
    [
      /^(내|이) 장소 특성 자산 (\S+)$/,
      (table, seat, found, item) =>
        storyAssetsAt(table, found[1] === '내' ? seat.at : (hereOf(table, item) || {}).uid).filter((code) => traitsFit(code, [found[2]])).length,
    ],
    [/^표시 (\S+)$/, (table, seat, found) => (table.places.find((place) => found[1].split('|').includes(place.code)) || {}).marks || 0],
    [/^버린 더미 특성 (\S+)$/, (table, seat, found) => table.enc.discard.filter((code) => isFoeCode(code, found[1])).length],
    [/^특성 열쇠 장소 (\S+)$/, (table, seat, found) => table.places.filter((place) => hasTrait(place, found[1]) && (place.keys || []).length).length],
    [
      /^이 장소 준비된 다른 적 (\S+)$/,
      (table, seat, found, item) => foesOf(table, found[1]).filter((one) => one !== item.enemy && one.at === item.at && !one.exhausted).length,
    ],
    [
      /^밑 카드 (\S+)$/,
      (table, seat, found) => sumBy(table.places, (place) => (found[1].split('|').includes(place.code) ? (place.under || []).length : 0)),
    ],
    [/^다른 특성 적 (\S+)$/, (table, seat, found, item) => foesOf(table, found[1]).filter((one) => one !== item.enemy).length],
    [/^특성 적 파멸 최고 (\S+)$/, (table, seat, found) => topBy(foesOf(table, found[1]), doomOn)],
    [/^특성 적 단서 (합|최고) (\S+)$/, (table, seat, found) => (found[1] === '합' ? sumBy : topBy)(foesOf(table, found[2]), (enemy) => enemy.clues)],
    [/^공개한 특성 장소 (\S+)$/, (table, seat, found) => table.places.filter((place) => place.revealed && hasTrait(place, found[1])).length],
    [/^승점 카드 (\S+)$/, (table, seat, found) => table.victory.filter((code) => found[1].split('|').includes(code)).length],
    [/^판의 특성 재앙 (\S+)$/, (table, seat, found) => treacheriesOut(table).filter((code) => traitsFit(code, [found[1]])).length],
    [/^내 특성 자산 (\S+)$/, (table, seat, found) => seat.play.filter((one) => traitsFit(one.code, found[1].split('|'))).length],
    [
      /^공개한 이름 장소 (\S+)$/,
      (table, seat, found) => table.places.filter((place) => place.revealed && found[1].split('|').includes(place.code)).length,
    ],
    [
      /^난이도마다 (\d+) (\d+) (\d+) (\d+)$/,
      (table, seat, found) =>
        Number(
          found[
            1 +
              Math.max(
                0,
                DIFFICULTIES.findIndex(([key]) => key === table.difficulty),
              )
          ],
        ),
    ],
    [
      /^카드 토큰 (\S+)$/,
      (table, seat, found) =>
        sumBy(
          zoneItems(table).filter((one) => found[1].split('|').includes(one.code)),
          (one) => one.tokens,
        ),
    ],
    [
      /^카드 (파멸|피해) (\S+)$/,
      (table, seat, found) => {
        const key = found[1] === '파멸' ? 'doom' : 'damage';
        return sumBy(
          table.enemies.concat(zoneItems(table), table.agendaSide || []).filter((one) => found[2].split('|').includes(one.code)),
          (one) => one[key],
        );
      },
    ],
    [/^(.+?) 및 (.+)$/, (table, seat, found, item) => (countOf(table, seat, item, found[1]) || 0) + (countOf(table, seat, item, found[2]) || 0)],
  );
  /* ── 조각 079986_foes.js — 적의 강제 능력이 하는 일: 쓰러뜨리기 · 장소나 자산에 붙기 · 열쇠 · 은폐 · 무리 · 방벽 ── */
  /* 12-22 10:50 망령 「차례대로 전부」(적 묶음). 구문은 js/auto/01_effects_world_foes.js. */
  /* 쓰러진 것이 아니라 다른 카드에 붙거나 되돌아가는 것: 무리 · 붙은 카드 · 열쇠를 정리하고 판에서 뺀다. */
  function liftFoe(table, enemy) {
    shedKeys(table, enemy);
    shedSwarm(table, enemy);
    shedAttached(table, enemy);
    table.enemies = table.enemies.filter((one) => one !== enemy);
  }

  function effectFoeToPlace(table, seat, enemy) {
    const place = placeOf(table, enemy.at);
    if (!place) {
      return;
    }
    liftFoe(table, enemy);
    place.attach = (place.attach || []).concat(enemy.code);
    moveLog(table, '「' + nameOf(enemy.code) + '」을(를) 「' + nameOf(place.code) + '」에 붙였어요.', enemy.code);
  }

  function effectCardToFoe(table, seat, item) {
    const spot = selfSpot(table, item);
    if (!spot || spot.kind !== 'attached') {
      return;
    }
    spot.place.attach.splice(spot.index, 1);
    const enemy = { uid: nextUid(table), code: item.code, damage: 0, exhausted: false, at: spot.place.uid, engaged: '' };
    table.enemies.push(enemy);
    autoLog(table, '「' + nameOf(item.code) + '」 — 「' + nameOf(spot.place.code) + '」에 출현했어요.');
    engageIfAlone(table, enemy, seat);
  }

  function effectFoeToAsset(table, seat, item) {
    const enemy = selfHost(table, item);
    pickedAsset((board, owner, asset) => {
      if (enemy) {
        liftFoe(board, enemy);
        asset.attached = (asset.attached || []).concat({ code: enemy.code, owner: '' });
        moveLog(board, '「' + nameOf(enemy.code) + '」을(를) 「' + nameOf(asset.code) + '」에 붙였어요.', enemy.code);
      }
    })(table, seat, item);
  }

  function effectFoeSwarm(table, seat, enemy, effect) {
    if (effect.by > 0) {
      addSwarmCards(table, enemy, effect.by);
    } else {
      Array.from({ length: -effect.by }).forEach(() => dropSwarmCard(table, enemy));
    }
  }

  function effectKeysToFoe(table, seat, enemy, effect) {
    const count = ((seat && seat.keys) || []).length;
    Array.from({ length: effect.all ? count : Math.min(1, count) }).forEach(() => putEnemyKey(table, seat, enemy.uid, 0));
    if (count > 1 && !effect.all) {
      log(table, '알림 — ' + seat.name + ': 열쇠가 여럿이라 첫 것을 놓았어요. 다른 것을 놓으려면 적 창에서 바꿔 주세요.');
    }
  }

  function effectKeysFromFoe(table, seat, enemy, effect) {
    const taken = (enemy.keys || []).splice(0, effect.all ? Infinity : 1);
    if (seat && taken.length) {
      seat.keys = (seat.keys || []).concat(taken);
      autoLog(table, seat.name + ': 「' + nameOf(enemy.code) + '」 위의 열쇠(' + taken.join(' · ') + ')를 가져왔어요.');
    }
  }

  function effectThreatCard(table, seat, item, effect) {
    pileToAside(table, [effect.code]);
    takeAsideCode(
      table,
      table.aside.find((code) => sameCard(code, effect.code)),
    );
    seat.threat.push({ uid: nextUid(table), code: effect.code, exhausted: false, tokens: 0 });
    autoLog(table, seat.name + ': 「' + nameOf(effect.code) + '」을(를) 위협 영역에 놓았어요.');
  }

  function effectMillFoes(table, seat, item, effect) {
    const milled = table.enc.deck.splice(0, effect.count);
    const foes = milled.filter((code) => isFoeCode(code, effect.trait));
    table.enc.discard.push(...milled.filter((code) => !foes.includes(code)));
    autoLog(table, '「' + nameOf(item.code) + '」 — 조우 덱 맨 위 ' + milled.length + '장을 버렸어요(맞는 적 ' + foes.length + '장).');
    foes.forEach((code) => bringFoe(table, seat, item, code, { to: '여기' }));
    if (!foes.length) {
      runEffects(table, seat, item, effect.none);
    }
  }

  function effectVictoryBack(table, seat, item, effect) {
    const back = table.victory.filter((code) => effect.codes.includes(code));
    table.victory = table.victory.filter((code) => !effect.codes.includes(code));
    back.forEach((code) => {
      if (effect.draw && seat) {
        drawThisFor(table, seat, code);
      } else {
        bringFoe(table, seat, item, code, { to: '내 장소', spent: effect.spent });
      }
    });
  }

  const SIDE_STEPS = { 위: [-1, 0], 아래: [1, 0], 왼쪽: [0, -1], 오른쪽: [0, 1] };

  function effectBarrierSide(table, seat, item, effect) {
    const here = seat && placeOf(table, seat.at);
    const [row, col] = SIDE_STEPS[effect.side];
    const next = here && table.places.find((place) => place.row === here.row + row && place.col === here.col + col);
    if (next) {
      setBarrier(table, here.uid, next.uid, effect.by);
    } else {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 그쪽에 장소가 없어 방벽을 놓지 않았어요.');
    }
  }

  function effectEachAtMini(table, seat, item, effect) {
    standingSeats(table)
      .filter((one) => minisAt(table, one.at).length)
      .forEach((one) => runEffects(table, one, item, effect.effects));
  }

  function effectPlaceCluesBy(table, seat, item, effect) {
    const place = hereOf(table, item) || (seat && placeOf(table, seat.at));
    if (place) {
      const by = effect.by * (effect.per ? Math.max(1, table.order.length) : 1);
      place.clues = Math.max(0, (place.clues || 0) + by);
      autoLog(table, '「' + nameOf(place.code) + '」 단서 ' + (by > 0 ? '+' : '') + by + ' (지금 ' + place.clues + ').');
    }
  }

  function effectAssetsSpent(table, seat, item, effect) {
    const here = hereOf(table, item);
    standingSeats(table)
      .filter((one) => here && one.at === here.uid)
      .flatMap((one) => one.play)
      .filter((asset) => isAssetCode(asset.code) && (!effect.trait || traitsFit(asset.code, effect.trait.split('|'))))
      .forEach((asset) => {
        asset.exhausted = true;
        autoLog(table, '「' + nameOf(asset.code) + '」을(를) 소진했어요(「' + nameOf(item.code) + '」).');
      });
  }

  Object.assign(CARD_EFFECTS, {
    foeDown: whoFoe((table, seat, enemy) => defeatEnemy(table, enemy.uid)),
    foeDoomHere: (table, seat, item) => {
      const [from, to] = [targetEnemy(table), selfHost(table, item)];
      if (from && to && from !== to && from.doom) {
        to.doom = (to.doom || 0) + from.doom;
        autoLog(table, '「' + nameOf(from.code) + '」의 파멸 ' + from.doom + '을(를) 「' + nameOf(to.code) + '」(으)로 옮겼어요.');
        from.doom = 0;
      }
    },
    foeToPlace: onSelfFoe(effectFoeToPlace),
    cardToFoe: effectCardToFoe,
    foeToAsset: effectFoeToAsset,
    foeHurtSet: onSelfFoe((table, seat, enemy, effect) => {
      enemy.damage = effect.count * (effect.per ? Math.max(1, table.order.length) : 1);
      autoLog(table, '「' + nameOf(enemy.code) + '」에 놓인 피해를 ' + enemy.damage + '(으)로 했어요.');
    }),
    foeSwarm: onSelfFoe(effectFoeSwarm),
    foeHide: onSelfFoe((table, seat, enemy) => conceal(table, enemy, seat)),
    keysToFoe: onSelfFoe(effectKeysToFoe),
    keysFromFoe: onSelfFoe(effectKeysFromFoe),
    threatCard: effectThreatCard,
    millFoes: effectMillFoes,
    victoryBack: effectVictoryBack,
    barrierSide: effectBarrierSide,
    eachAtMini: effectEachAtMini,
    placeCluesBy: effectPlaceCluesBy,
    assetsSpent: effectAssetsSpent,
    stayDownMine: (table, seat) => {
      seat.stayDown = true;
      autoLog(table, seat.name + ': 다음 정비 단계에 소진된 카드가 준비되지 않아요.');
    },
  });

  Object.assign(IF_CHECKS, {
    inner: (table, seat, cond, item) => condMet(table, seat, cond.inner, item),
    selfHidden: (table, seat, cond, item) => Boolean((selfHost(table, item) || {}).shadow),
    miniHere: (table, seat) => Boolean(seat) && minisAt(table, seat.at).length > 0,
    hereInfested: (table, seat, cond, item) => Boolean((hereOf(table, item) || {}).infested),
    inHand: (table, seat, cond) => Boolean(seat) && seat.hand.some((code) => cond.codes.includes(code)),
    foeCardHere: (table, seat, cond, item) => {
      const here = hereOf(table, item);
      return Boolean(here) && table.enemies.some((enemy) => enemy.at === here.uid && cond.codes.includes(enemy.code));
    },
  });
  /* ── 조각 079987_threads.js — 주요사건 · 주요목적: 조건으로 된 목표 · 파멸 대신 하는 일 · 장 위의 토큰 ── */
  /* 12-22 10:50 망령 「차례대로 전부」(주요사건 · 목적 묶음): 글은 js/auto 01_effects_world_threads, 물리는 곳은 07_cards checkDeckObjective ·
     05_actions tellDoomFull · 075_factions mythosDoom · 04_effects effectDoom. */

  /* 이 카드가 지금 주요사건 · 주요목적이면 그 덱(파멸 · 단서 · 자원이 거기 얹힌다). */
  function threadSpot(table, item) {
    const deck = threadDecks(table).find((name) => table[name].codes[table[name].at] === item.code);
    return deck ? { kind: 'thread', deck, card: table[deck] } : null;
  }

  /* 토큰을 얹고 덜 자리: 판의 이 카드, 아니면 지금 장. */
  function tokenSpot(table, item) {
    return selfSpot(table, item) || threadSpot(table, item);
  }

  function runThreadSwap(table, deckName, effects, count) {
    const code = table[deckName].codes[table[deckName].at];
    const kept = table.event;
    table.event = { what: '파멸 대신', count };
    autoLog(table, '「' + nameOf(code) + '」: 대신 하는 일을 했어요.');
    runEffects(table, standingSeats(table)[0] || seatList(table)[0], { code, uid: 'thread:' + deckName }, effects);
    table.event = kept;
    if (!kept) {
      delete table.event;
    }
  }

  /* 「파멸 한도에 닿아 넘어가려 하면, 대신 …」(실험체 · 역겨운 현실 …). 했으면 true. */
  function insteadOfAdvance(table, deckName) {
    const effects = MKH.auto.insteadAdvance(table[deckName].codes[table[deckName].at]);
    if (effects) {
      runThreadSwap(table, deckName, effects, totalDoom(table, deckName));
    }
    return Boolean(effects);
  }

  /* 「주요사건에 파멸이 놓이려 하면, 대신 …」(크툴루가 깨어난 뒤의 장들). 했으면 true. */
  function insteadOfDoom(table, count, byCard) {
    const code = table.agenda.codes[table.agenda.at];
    const effects = count > 0 && autoOn(table) && code ? MKH.auto.insteadDoom(code, byCard) : null;
    if (effects) {
      runThreadSwap(table, 'agenda', effects, count);
    }
    return Boolean(effects);
  }

  /* 「적 위의 단서를 파멸 면으로 뒤집는다」 주요사건이 있는 동안: 적 위에 단서가 놓이면 파멸로. */
  function foeCluesToDoom(table) {
    const code = table.agenda.codes[table.agenda.at];
    if (!code || !autoOn(table) || !MKH.auto.foeClueDoom(code)) {
      return;
    }
    table.enemies
      .filter((enemy) => enemy.clues > 0)
      .forEach((enemy) => {
        enemy.doom = (enemy.doom || 0) + enemy.clues;
        autoLog(table, '「' + nameOf(enemy.code) + '」 위의 단서 ' + enemy.clues + '개를 파멸 면으로 뒤집었어요(「' + nameOf(code) + '」).');
        enemy.clues = 0;
      });
  }

  /* 「목표: 조건 …」: 적힌 조건이 모두 맞나(라운드 끝 목표는 라운드를 마칠 때만). */
  function objectiveConds(table, goal, event, deckName) {
    const seat = standingSeats(table)[0] || seatList(table)[0];
    const item = { code: table[deckName].codes[table[deckName].at], uid: 'thread:' + deckName };
    return Boolean(seat) && (!goal.roundEnd || Boolean(event.roundEnd)) && goal.conds.every((cond) => condMet(table, seat, cond, item));
  }

  const spotFits = (place, spot) =>
    Boolean(place) &&
    spot.words.some((word) => (spot.how === '특성' ? hasTrait(place, word) : sameLocation(place.code, word) || place.code === word));
  const emptied = (place) => place.revealed && !place.clues;
  const allClueCount = (table) => sumBy(standingSeats(table), (seat) => seat.clues);
  const SEAT_HAS = { 단서: 'clues', 자원: 'resources', 피해: 'damage', 공포: 'horror' };

  /* 그 카드가 있는 장소: 적 · 장소에 놓인 카드 · 그 카드를 조종하는 조사자의 자리. */
  function cardPlaces(table, codes) {
    const has = (one) => codes.includes(one.code || one);
    return table.enemies
      .filter(has)
      .map((enemy) => placeOf(table, enemy.at))
      .concat(
        table.places.filter((place) => (place.attach || []).some(has)),
        standingSeats(table)
          .filter((seat) => seat.play.some(has))
          .map((seat) => placeOf(table, seat.at)),
      )
      .filter(Boolean);
  }

  /* 「이제 …」: 이 장에서 안 맞던 것을 본 적이 있어야 한다(table.sawOff). */
  function turnedOn(table, seat, cond, item) {
    const key = item.code + '/' + cond.word;
    if (condMet(table, seat, cond.inner, item)) {
      return Boolean((table.sawOff || {})[key]);
    }
    if (!(table.sawOff || {})[key]) {
      table.sawOff = Object.assign({}, table.sawOff, { [key]: true });
    }
    return false;
  }

  Object.assign(IF_CHECKS, {
    turned: turnedOn,
    onFoe: (table, seat, cond) => table.enemies.some((enemy) => (enemy.attached || []).some((one) => cond.codes.includes(one.code))),
    cardStands: (table, seat, cond) => cardPlaces(table, cond.codes).some((place) => spotFits(place, cond.spot)),
    isRevealed: (table, seat, cond) => table.places.some((place) => place.revealed && cond.codes.includes(place.code)),
    foeHeld: (table, seat, cond) => table.enemies.some((enemy) => enemy.engaged && cond.codes.includes(enemy.code)),
    noPlaces: (table) => !table.places.length,
    allResigned: (table) => OBJECTIVE_MET['모두 후퇴'](table),
    actPaid: (table) => actNeed(table) > 0 && (table.act.clues || 0) >= actNeed(table),
    someoneHolds: (table, seat, cond) => seatList(table).some((one) => one.play.some((card) => cond.codes.includes(card.code))),
    someoneAt: (table, seat, cond) => standingSeats(table).some((one) => spotFits(placeOf(table, one.at), cond.spot)),
    everyoneAt: (table, seat, cond) =>
      standingSeats(table).length > 0 && standingSeats(table).every((one) => spotFits(placeOf(table, one.at), cond.spot)),
    leadAt: (table, seat, cond) => Boolean(standingSeats(table)[0]) && spotFits(placeOf(table, standingSeats(table)[0].at), cond.spot),
    meAt: (table, seat, cond) => Boolean(seat && seat.at) && spotFits(placeOf(table, seat.at), cond.spot),
    allTogether: (table) => standingSeats(table).length > 0 && new Set(standingSeats(table).map((one) => one.at)).size === 1,
    allDown: (table) => seatList(table).length > 0 && seatList(table).every((one) => one.defeated && one.defeated !== 'resign'),
    allGone: (table) => seatList(table).length > 0 && seatList(table).every((one) => one.defeated),
    emptyPlace: (table, seat, cond) => table.places.some((place) => cond.codes.includes(place.code) && emptied(place)),
    emptyTrait: (table, seat, cond) => {
      const pool = table.places.filter((place) => hasTrait(place, cond.trait));
      return pool.length > 0 && pool.every(emptied);
    },
    emptyUnder: (table, seat, cond) =>
      table.places.some((place) => emptied(place) && (place.attach || []).some((one) => cond.codes.includes(one.code || one))),
    anyFlood: (table) => table.places.some((place) => place.flood > 0),
    teamKeys: (table, seat, cond) => cond.keys.every((key) => seatList(table).some((one) => (one.keys || []).includes(key))),
    someoneHas: (table, seat, cond) => standingSeats(table).some((one) => (one[SEAT_HAS[cond.what]] || 0) >= cond.count),
    handsFull: (table, seat, cond) => standingSeats(table).length > 0 && standingSeats(table).every((one) => one.hand.length >= cond.count),
    myInvestigator: (table, seat, cond) => Boolean(seat) && cond.codes.includes(seat.code),
    countPer: (table, seat, cond, item) => (countOf(table, seat, item, cond.word) || 0) >= cond.count * Math.max(1, table.order.length) + cond.more,
    roundAt: (table, seat, cond) => table.round >= cond.count,
    /* 더미를 쓰는 시나리오인데 다 떨어졌을 때(없는 더미는 아니다). */
    pileOut: (table, seat, cond) => (table.piles || []).some((pile) => pile.name === cond.name && !pile.codes.length),
  });

  TAILED_COUNTS.unshift(
    [/^빈 특성 장소 (\S+)$/, (table, seat, found) => table.places.filter((place) => hasTrait(place, found[1]) && emptied(place)).length],
    /* 장소 위의 자원은 「표시 토큰」 칸(marks)이다 — 곤돌라 · 크느 얀의 아가리. */
    [
      /^카드 (단서|자원|공포) (\S+)$/,
      (table, seat, found) => {
        const value = { 단서: (one) => one.clues, 자원: (one) => (one.res || 0) + (one.tokens || 0) + (one.marks || 0), 공포: (one) => one.horror }[
          found[1]
        ];
        const pool = table.enemies.concat(
          zoneItems(table),
          table.agendaSide || [],
          table.places,
          table.places.flatMap((place) => place.attach || []),
        );
        return sumBy(
          pool.filter((one) => found[2].split('|').includes(one.code)),
          (one) => value(one) || 0,
        );
      },
    ],
    [
      /^승점 유일 (\S+)$/,
      (table, seat, found) => {
        const unique = (code) => Boolean((MKH.data.card(code) || {}).is_unique) && traitsFit(code, found[1].split('|'));
        return new Set(table.victory.filter(unique).map(nameOf)).size;
      },
    ],
    [/^팀 자산 (\S+)$/, (table, seat, found) => sumBy(seatList(table), (one) => one.play.filter((card) => hasTraitCode(card.code, found[1])).length)],
    [/^승점 이름 (\S+)$/, (table, seat, found) => new Set(table.victory.filter((code) => traitsFit(code, found[1].split('|'))).map(nameOf)).size],
  );

  Object.assign(COUNT_OF, {
    '승점 정예': (table) => table.victory.filter((code) => (MKH.data.card(code) || {}).type_code === 'enemy' && hasTraitCode(code, 'Elite')).length,
    '승점 적장소': (table) => table.victory.filter((code) => (MKH.data.card(code) || {}).type_code === 'enemy_location').length,
    '표시 장소': (table) => table.places.filter((place) => place.marks > 0).length,
    '적 단서 합': (table) => sumBy(table.enemies, (enemy) => enemy.clues || 0),
    '모두 단서': allClueCount,
    '쓰러뜨린 적 단서': (table) => (table.event && table.event.clues) || 0,
    '승점 더미 장수': (table) => table.victory.length,
    '공개된 장소': (table) => table.places.filter((place) => place.revealed).length,
  });

  const allNeed = (table, effect) => effect.count * perInvestigators(table, effect) + effect.more;

  NEEDS.needAllClues = (table, card, effect) => allClueCount(table) >= allNeed(table, effect);
  NEED_WORDS.needAllClues = '조사자들의 단서를 다 합쳐도 모자라요';

  function effectAllClues(table, seat, item, effect) {
    const need = allNeed(table, effect);
    let left = need;
    standingSeats(table)
      .slice()
      .sort((one, two) => two.clues - one.clues)
      .forEach((one) => {
        const give = Math.min(one.clues, left);
        one.clues -= give;
        left -= give;
      });
    log(table, '「' + nameOf(item.code) + '」 — 조사자들이 단서 ' + (need - left) + '을(를) 모아 냈어요.');
  }

  function effectSomePlaces(table, seat, item, effect) {
    const pool = shuffle(table.places.filter((place) => placeFits(table, place, seat, item, effect)));
    pool.slice(0, allNeed(table, effect)).forEach((place) => runEffects(table, seat, Object.assign({}, item, { place: place.uid }), effect.effects));
  }

  /* 처음 들어간 장소와 이어지는 따로 둔 장소를 그 옆에(르뤼에의 거리 …). */
  function effectLinkedAside(table, seat) {
    const here = seat && placeOf(table, seat.at);
    if (!here) {
      return;
    }
    table.aside
      .filter((code) => (MKH.data.card(code) || {}).type_code === 'location' && linkedPlaces(here.code, code))
      .forEach((code) => stepPlaceLinked(table, { codes: [code], where: here.code }));
  }

  function effectThreadToken(table, seat, item, effect) {
    const deck = table[effect.deck];
    deck[effect.kind] = Math.max(0, (deck[effect.kind] || 0) + effect.by * perInvestigators(table, effect));
    autoLog(table, '「' + nameOf(deck.codes[deck.at]) + '」 — ' + SELF_TOKEN_WORDS[effect.kind] + ' ' + deck[effect.kind] + '.');
  }

  /* 우주 덱 · 정상 덱 · 심연 · 단서 추적(「위 X장을 보고 하나를 골라 …, 나머지는 섞어요」): 몇 장을 볼지는 단추가 정하고, 고르는 것은 사람이.
     판에 놓는 장소는 빈 옆 칸(여럿이면 첫 칸)에 놓고 알린다 — 카드가 자리를 따로 적었으면 「장소 옮기기」로. */
  function effectPilePick(table, seat, item, effect) {
    const pile = (table.piles || []).find((one) => one.name === effect.name);
    const seen = pile ? (effect.bottom ? pile.codes.slice(-effect.count) : pile.codes.slice(0, effect.count)) : [];
    const fits = seen.filter((code) => effect.use === 'draw' || (MKH.data.card(code) || {}).type_code === 'location');
    const take = (code) => [Object.assign({}, effect, { op: 'pileTake', code, count: seen.length })];
    log(
      table,
      '「' +
        nameOf(item.code) +
        '」 — 더미 「' +
        effect.name.replace(/_/g, ' ') +
        '」: ' +
        (seen.map((code) => nameOf(code)).join(' · ') || '비었어요'),
    );
    askOne(
      table,
      seat,
      item,
      Array.from(new Set(fits))
        .map((code) => ({ text: nameOf(code), effects: take(code), tile: { card: code } }))
        .concat(seen.length && (effect.optional || !fits.length) ? [{ text: '고르지 않기', effects: take('') }] : []),
      '더미 「' + effect.name.replace(/_/g, ' ') + '」에 볼 카드가 없어요. 카드 글대로 해 주세요.',
    );
  }

  const PILE_REST = {
    섞기: (pile, rest) => shuffle(pile.codes.splice(0).concat(rest)).forEach((code) => pile.codes.push(code)),
    위로: (pile, rest) => pile.codes.unshift(...rest),
    '섞어 위로': (pile, rest) => pile.codes.unshift(...shuffle(rest)),
    '섞어 밑으로': (pile, rest) => pile.codes.push(...shuffle(rest)),
    '게임에서 빼기': () => {},
  };

  function effectPileTake(table, seat, item, effect) {
    const pile = (table.piles || []).find((one) => one.name === effect.name);
    const rest = pile ? pile.codes.splice(effect.bottom ? Math.max(0, pile.codes.length - effect.count) : 0, effect.count) : [];
    const at = effect.code ? rest.indexOf(effect.code) : -1;
    if (at >= 0) {
      rest.splice(at, 1);
    }
    if (pile) {
      PILE_REST[effect.rest](pile, rest);
    }
    if (at < 0) {
      return;
    }
    if (effect.use === 'draw') {
      drawThisFor(table, seat, effect.code);
      return;
    }
    exploreFound(table, seat, placeOf(table, seat.at), effect.code);
    log(table, '알림 — 「' + nameOf(effect.code) + '」: 놓을 자리가 따로 적혀 있으면 「장소 옮기기」로 옮겨 주세요.');
  }

  function effectBarrierPick(table, seat, item, effect) {
    const here = placeOf(table, seat.at);
    const sides = here ? barrierSides(table, here).filter((place) => effect.by > 0 || barrierBetween(table, here.uid, place.uid) > 0) : [];
    askOne(
      table,
      seat,
      item,
      sides.map((place) => ({
        text: nameOf(place.code) + ' 쪽 (방벽 ' + barrierBetween(table, here.uid, place.uid) + ')',
        effects: [{ op: 'barrierSet', to: place.uid, by: effect.by }],
        tile: { place: place.uid },
      })),
      '방벽을 바꿀 길이 없어요.',
    );
  }

  NEEDS.needTestKind = (table, card, effect) => Boolean(table.test && table.test.kind === effect.kind);
  NEED_WORDS.needTestKind = '그 판정이 열려 있을 때만 써요';

  /* 판에 있는 그 카드들(적 · 장소에 놓인 카드 · 조사자 영역 · 주요사건 옆). */
  function boardCards(table, codes) {
    const pool = table.enemies.concat(
      zoneItems(table),
      table.agendaSide || [],
      table.places.flatMap((place) => (place.attach || []).map((one, index) => attachedEntry(place, index))),
    );
    return pool.filter((one) => codes.includes(one.code));
  }

  function effectCardTokens(table, seat, item, effect) {
    const [card] = boardCards(table, effect.codes);
    if (!card) {
      log(table, '알림 — 「' + nameOf(effect.codes[0]) + '」이(가) 판에 없어요. 카드 글대로 해 주세요.');
      return;
    }
    card[effect.kind] = Math.max(0, (card[effect.kind] || 0) + effect.by);
    autoLog(table, '「' + nameOf(card.code) + '」 — ' + SELF_TOKEN_WORDS[effect.kind] + ' ' + card[effect.kind] + '개.');
  }

  function effectCodeToHand(table, seat, item, effect) {
    const pile = ['discard', 'deck'].find((name) => seat[name].some((code) => effect.codes.includes(code)));
    if (!pile) {
      log(table, '알림 — ' + seat.name + ': 덱 · 버린 더미에 「' + nameOf(effect.codes[0]) + '」이(가) 없어요.');
      return;
    }
    takeFromPile(
      table,
      seat,
      pile,
      seat[pile].findIndex((code) => effect.codes.includes(code)),
    );
    seat.deck = shuffle(seat.deck);
  }

  Object.assign(CARD_EFFECTS, {
    thatFlood: thatPlace((table, seat, place, effect) => {
      setFlood(place, (place.flood || 0) + effect.by);
      autoLog(table, '「' + nameOf(place.code) + '」 — 범람 ' + ['없음', '부분', '완전'][place.flood] + '.');
    }),
    testAmount: (table, seat, item, effect) => {
      if (table.test) {
        table.test.amount = (table.test.amount || 1) + effect.by;
      }
    },
    cardTokens: effectCardTokens,
    codeToHand: effectCodeToHand,
    pickedClueMore: picked((table, seat, enemy, effect) => (enemy.clues = (enemy.clues || 0) + effect.count)),
    pickedSwarm: picked((table, seat, enemy, effect) => addSwarmCards(table, enemy, effect.count)),
    cluesGainPer: (table, seat, item, effect) => runEffects(table, seat, item, [{ op: 'clues', by: effect.count * Math.max(1, table.order.length) }]),
    pickedHurtPer: (table, seat, item, effect) => {
      const count = Math.abs(effect.count) * Math.max(1, table.order.length);
      runEffects(table, seat, item, [{ op: effect.count < 0 ? 'pickedMend' : 'hurtPicked', count }]);
    },
    needTestKind: () => {},
    pilePick: effectPilePick,
    pileTake: effectPileTake,
    barrierPick: effectBarrierPick,
    barrierSet: (table, seat, item, effect) => setBarrier(table, seat.at, effect.to, effect.by),
    needAllClues: () => {},
    allClues: effectAllClues,
    somePlaces: effectSomePlaces,
    linkedAside: effectLinkedAside,
    threadDoom: effectThreadToken,
    threadClues: effectThreadToken,
  });

  const MOST_OF = { 단서: 'clues', 공포: 'horror', 피해: 'damage', 자원: 'resources' };

  /* 「단서가 가장 많은 조사자에게」 — 같으면 먼저 앉은 사람으로 하고 알린다. */
  function richestSeat(table, item, word) {
    const pool = standingSeats(table);
    const value = (one) => (word === '손' ? one.hand.length : one[MOST_OF[word]] || 0);
    const best = Math.max(...pool.map(value));
    const top = pool.filter((one) => value(one) === best);
    if (top.length > 1) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: ' + word + '이(가) 가장 많은 조사자가 여럿이라 ' + top[0].name + '(으)로 했어요.');
    }
    return top[0];
  }

  /* ── 조각 079988_acts.js — 여러 주요목적 덱(실타래 같은 운명) · 뒷면이 시키는 카드 옮기기 ── */
  /* 12-22 망령 「차례대로 전부」(실타래 같은 운명 04113 — 주요목적 덱 셋이 저마다 넘어간다): 전에는 더미 셋이라 넘겨도 뒷면 일이 돌지 않았다.
     주요목적 칸(table.act)에는 한 덱만 보이고 나머지는 table.acts = [{ name, deck }] 에서 기다린다 — 칸의 이름 단추로 바꿔 본다(swapAct).
     목표는 모든 덱을 차례로 본다(eachAct). 덱의 마지막 장을 넘기면 그 덱을 치우고 남은 덱을 칸에 올린다 — 남은 덱이 없으면 결말 R1. */
  function stepActTrack(table, step) {
    const codes = step.options[Math.floor(Math.random() * step.options.length)];
    const deck = { codes, at: 0, clues: 0 };
    table.aside = table.aside.filter((code) => !codes.includes(code));
    table.actDecks = (table.actDecks || 0) + 1;
    if (table.actName) {
      table.acts = (table.acts || []).concat({ name: step.name, deck });
    } else {
      table.act = deck;
      table.actName = step.name;
    }
    log(table, '주요목적 — 「' + step.name + '」 덱(' + codes.length + '장)을 놓았어요.');
  }

  function swapAct(table, name) {
    const next = (table.acts || []).find((one) => one.name === name);
    if (!next) {
      return;
    }
    table.acts = table.acts.map((one) => (one === next ? { name: table.actName, deck: table.act } : one));
    table.act = next.deck;
    table.actName = next.name;
  }

  function eachAct(table, look) {
    const shown = table.actName;
    look();
    (table.acts || [])
      .map((one) => one.name)
      .forEach((name) => {
        if ((table.acts || []).some((one) => one.name === name)) {
          swapAct(table, name);
          look();
        }
      });
    if (table.actName !== shown) {
      swapAct(table, shown);
    }
  }

  const actDeckCount = (table) => 1 + (table.acts || []).length;

  /* 이름 붙은 덱의 마지막 장을 넘겼을 때(07_cards advance). 남은 덱이 있으면 true — 칸을 비우지 않고 다음 덱을 올린다. */
  function finishActTrack(table, code) {
    if (!table.actName) {
      return;
    }
    const [next, ...rest] = table.acts || [];
    log(table, '주요목적 「' + table.actName + '」 덱을 마쳤어요(「' + nameOf(code) + '」).');
    if (next) {
      table.act = next.deck;
      table.actName = next.name;
      table.acts = rest;
      return;
    }
    table.resolution = '결말 R1';
    autoLog(table, '주요목적 덱을 모두 마쳐 결말 R1(으)로 가요. 안내서의 결말을 읽고 「시나리오 끝내기」로 정산해 주세요.');
  }

  /* 뒷면이 「이 카드를 ○○의 [방관자] 판과 바꾼다」인 적: 장소에 놓인 같은 이름의 자산을 게임에서 빼고 그 자리에 적을 세운다. */
  function swapBystander(table, code) {
    const same = (one) => (MKH.data.card(one.code || one) || {}).name === (MKH.data.card(code) || {}).name;
    const place = table.places.find((one) => (one.attach || []).some(same));
    if (!place) {
      return false;
    }
    place.attach.splice(place.attach.findIndex(same), 1);
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: false, at: place.uid, engaged: '' };
    table.enemies.push(enemy);
    engageIfAlone(table, enemy);
    autoLog(table, '「' + nameOf(place.code) + '」의 「' + nameOf(code) + '」이(가) 적으로 바뀌었어요 — 전의 카드는 게임에서 뺐어요.');
    return true;
  }

  /* 그 번호의 카드를 어디에 있든 꺼낸다(적에 붙은 것 · 장소에 놓인 것 · 따로 둔 카드 · 더미 · 조우 버린 더미 · 조우 덱 · 승점 더미). 있던 장소의 uid 를 돌려주고, 없으면 null. */
  function pullCard(table, codes) {
    const hit = (one) => codes.includes(one.code || one);
    const spots = table.enemies
      .map((enemy) => [enemy.attached, enemy.at])
      .concat(
        table.places.map((place) => [place.attach, place.uid]),
        [table.aside, ...(table.piles || []).map((pile) => pile.codes), table.enc.discard, table.enc.deck, table.victory].map((list) => [list, '']),
      );
    const found = spots.find(([list]) => (list || []).some(hit));
    if (!found) {
      return null;
    }
    const [list, at] = found;
    const taken = list.splice(list.findIndex(hit), 1)[0];
    return { code: taken.code || taken, at };
  }

  /* 「○○에서 가장 가까운 조사자가 X 를 조종한다」: 거리가 같으면(자리를 모르면) 먼저 앉은 사람으로 하고 알린다. */
  function stepGiveNearest(table, step) {
    const taken = pullCard(table, step.codes);
    if (!taken) {
      log(table, '알림 — 「' + nameOf(step.codes[0]) + '」이(가) 판 · 따로 둔 카드에 없어요. 이미 조종하고 있으면 그대로 두세요.');
      return;
    }
    const spot = step.place ? boardPlaceOf(table, step.place) : placeOf(table, taken.at);
    const far = spot ? distancesFrom(table, [spot]) : new Map();
    const away = (seat) => (far.has(seat.at) ? far.get(seat.at) : 99);
    const pool = standingSeats(table);
    const best = Math.min(...pool.map(away));
    const near = pool.filter((seat) => away(seat) === best);
    if (!near.length) {
      table.aside.push(taken.code);
      return;
    }
    putInPlay(table, near[0], playItem(table, taken.code));
    const unsure = near.length > 1 ? ' — 같은 거리의 조사자가 여럿이면 카드 창 「옮기기」로 넘겨 주세요' : '';
    autoLog(table, near[0].name + '이(가) 「' + nameOf(taken.code) + '」을(를) 조종해요' + unsure + '.');
  }

  /* 「따로 둔 X 를 그 적에 붙인다」 — 같은 적이 여럿이면 모든 조사자에게서 가장 먼 적에. */
  function stepAttachFoe(table, step) {
    /* 출현 장소를 고르는 중인 적(방금 찾은 그 적)이 있으면 그 적에. */
    const waiting = table.enemies.filter((enemy) => step.foes.includes(enemy.code) && !enemy.at);
    const foes = waiting.length ? waiting : table.enemies.filter((enemy) => step.foes.includes(enemy.code));
    if (!foes.length) {
      log(table, '알림 — 「' + nameOf(step.foes[0]) + '」이(가) 판에 없어 「' + nameOf(step.codes[0]) + '」을(를) 붙이지 못했어요.');
      return;
    }
    const taken = pullCard(table, step.codes);
    if (!taken) {
      return;
    }
    const far = distancesFrom(table, spotsOfSeats(table));
    const away = (one) => far.get(one.at) || 0;
    const enemy = foes.reduce((best, one) => (away(one) > away(best) ? one : best));
    enemy.attached = (enemy.attached || []).concat({ code: taken.code, owner: '' });
    log(table, '「' + nameOf(taken.code) + '」을(를) 「' + nameOf(enemy.code) + '」에 붙였어요.');
  }

  /* 「○○에 있는 조사자마다 △△로 이동한다」 — 적은 두고 조사자만. */
  function stepSeatsFrom(table, step) {
    const goal = boardPlaceOf(table, step.places);
    const from = placesWith(table, step.from).map((place) => place.uid);
    const moved = goal ? standingSeats(table).filter((seat) => from.includes(seat.at)) : [];
    moved.forEach((seat) => moveSeat(table, seat, goal.uid, false));
    if (!goal) {
      log(table, '알림 — 조사자를 옮길 장소가 판에 없어요. 손으로 옮겨 주세요.');
    }
  }

  function stepBagPurge(table, step) {
    const held = [table.bag, table.drawn].map((list) => list.filter((token) => token === step.token).length);
    const sealed = seatList(table).flatMap((seat) =>
      seat.play.concat(seat.threat).flatMap((item) => (item.sealed || []).filter((token) => token === step.token)),
    );
    seatList(table).forEach((seat) =>
      seat.play
        .concat(seat.threat)
        .filter((item) => (item.sealed || []).includes(step.token))
        .forEach((item) => (item.sealed = item.sealed.filter((token) => token !== step.token))),
    );
    table.bag = table.bag.concat(sealed);
    const count = held[0] + held[1] + sealed.length;
    if (count) {
      campaignBagChange(table, step.token, -count);
    }
    log(table, '혼돈 주머니에서 ' + (MKH.text.ICONS[step.token] || step.token) + ' ' + count + '개를 모두 뺐어요 (캠페인이 끝날 때까지).');
  }

  /* 「다른 장소를 모두 게임에서 뺀다 — 거기 있는 적 · 자산도」(곤돌라). */
  function stepOnlyPlace(table, step) {
    const keep = placesWith(table, step.codes);
    if (!keep.length) {
      return;
    }
    const uids = keep.map((place) => place.uid);
    table.enemies = table.enemies.filter((enemy) => uids.includes(enemy.at));
    table.places = keep;
    log(table, '「' + nameOf(keep[0].code) + '」만 남기고 다른 장소와 거기 있던 적 · 카드를 게임에서 뺐어요.');
  }

  function stepVictoryToDeck(table, step) {
    const taken = table.victory.filter((code) => step.codes.includes(code));
    if (taken.length) {
      table.victory = table.victory.filter((code) => !step.codes.includes(code));
      table.enc.deck = shuffle(table.enc.deck.concat(taken));
      log(table, '승점 더미의 「' + nameOf(taken[0]) + '」을(를) 조우 덱에 섞었어요.');
    }
  }

  /* 「이 주요사건을 다시 a 면으로 되돌린다」: 같은 장이 또 넘어가면 뒷면 일을 다시 한다. */
  function stepFlipBack(table) {
    retreat(table, 'agenda');
    const deck = table.agenda;
    table.flipped = (table.flipped || []).filter((code) => code !== deck.codes[deck.at]);
    table.branchDone = (table.branchDone || []).filter((done) => !done.startsWith(deck.codes[deck.at] + ':'));
    deck.doom = 0;
  }

  function stepCluesToValue(table, step) {
    placesWith(table, step.codes)
      .filter((place) => place.revealed || !step.revealed)
      .forEach((place) => {
        const now = place.clues || 0;
        const value = clueCount(table, MKH.data.card(place.code) || {});
        const add = Math.min(Math.max(0, value - now), step.most ? step.most * Math.max(1, table.order.length) : value);
        place.clues = now + add;
        if (add) {
          autoLog(table, '「' + nameOf(place.code) + '」 단서 +' + add + ' (' + place.clues + ').');
        }
      });
  }

  function namedFoe(table, item, effect) {
    const enemy = table.enemies.find((one) => effect.codes.includes(one.code));
    if (!enemy) {
      log(table, '알림 — 「' + nameOf(effect.codes[0]) + '」이(가) 판에 없어요.');
    }
    return enemy;
  }

  function effectFoeStrike(table, seat, item, effect) {
    const enemy = namedFoe(table, item, effect);
    if (enemy) {
      const seats = effect.all ? standingSeats(table).filter((one) => one.at === enemy.at) : [seat];
      seats.forEach((one) => enemyHits(table, enemy, one));
    }
  }

  Object.assign(CARD_EFFECTS, {
    foeStrike: effectFoeStrike,
    namedExhaust: (table, seat, item, effect) => {
      const enemy = namedFoe(table, item, effect);
      if (enemy) {
        enemy.exhausted = true;
        log(table, '「' + nameOf(enemy.code) + '」을(를) 소진시켰어요.');
      }
    },
  });

  /* 뒷면 글의 「그 적이 받은 피해를 모두 치유」. */
  function stepFoeMend(table, step) {
    table.enemies.filter((enemy) => step.codes.includes(enemy.code)).forEach((enemy) => (enemy.damage = 0));
  }

  /* 바로 넘기기 — 그 장의 뒷면 일 없이(「2b 는 처리하지 않는다」). 파멸을 옮기라면 그대로 가져간다. */
  function stepThreadJump(table, step) {
    const deck = table[step.thread];
    const at = deck.codes.findIndex((code) => step.codes.includes(code));
    if (at < 0) {
      log(
        table,
        '알림 — ' +
          threadWord(step.thread) +
          ' 덱에 「' +
          nameOf(step.codes[0]) +
          '」이(가) 없어요. 따로 둔 카드에서 「지금 장과 바꾸기」로 놓아 주세요.',
      );
      return;
    }
    const doom = deck.doom || 0;
    jumpThread(table, step.thread, at);
    if (step.keep) {
      deck.doom = doom;
    }
  }

  Object.assign(SETUP_STEPS, {
    actTrack: stepActTrack,
    giveNearest: stepGiveNearest,
    attachFoe: stepAttachFoe,
    foeMend: stepFoeMend,
    seatsFrom: stepSeatsFrom,
    bagPurge: stepBagPurge,
    onlyPlace: stepOnlyPlace,
    victoryToDeck: stepVictoryToDeck,
    flipBack: stepFlipBack,
    cluesToValue: stepCluesToValue,
    threadJump: stepThreadJump,
  });
  Object.assign(STEP_GUARD_CHECKS, { actDecks: (table, step) => step.actDecks.includes(actDeckCount(table)) });
  /* ── 조각 079989_places.js — 장소: 드나드는 문(값 · 막힘 · 떠나려 할 때) · 기억하기 · 장소 위 표시 ── */
  /* 12-22 10:50 망령 「차례대로 전부」(장소 묶음 — 구문이 없던 장소의 뒷면 「들어가려면 추가로 단서 …」 · 「들어갈 수 없다」 · 앞면 「떠나려 할 때 …」 124가지):
     글은 js/auto 03 구문 표(「들어가는 값」 · 「못 들어감」 · 「강제 떠나려 할 때」). 이동 행동(moveSeat)과 카드 효과의 이동(walkSeat)이 이 문을 지난다.
     장소 창의 「행동 없이 이동」 · 끌어 놓지 않은 손 처리 · 탑승물 · 세팅은 문을 거치지 않는다(탁자가 모르는 까닭으로 들어갈 수 있을 때 쓰는 길).
     뒷면 글의 규칙은 아직 덮인 장소일 때만, 「(공개된 뒤)」가 붙은 줄은 공개된 뒤에만. */
  const placeWord = (place) => (place.revealed ? nameOf(place.code) : (MKH.data.card(place.code) || {}).back_name || '덮인 장소');

  function gatesOn(table, seat, from, to) {
    const read = (place, side) =>
      MKH.auto
        .gates(place.code)
        .filter((gate) => gate.side === side && (side === '나' || Boolean(gate.open) === Boolean(place.revealed)))
        .map((gate) => Object.assign({ place, item: placeItem(place) }, gate));
    /* 장소에 붙은 카드 · 거기 있는 적의 「못 나감 · 나가는 값 · 들어가는 값」(거미줄 · 막힌 길 · 알비노 펭귄)은 장소가 덮여 있어도.
       지금 장과 옮기는 조사자의 카드(다른 세계의 공포 · 한치 앞도 보이지 않는)도 읽는다. */
    const lines = (cards, place, side) =>
      cards.flatMap((item) =>
        MKH.auto
          .gates(item.code)
          .filter((gate) => gate.side === side)
          .map((gate) => Object.assign({ place, item }, gate)),
      );
    const carried = currentThreadCodes(table)
      .map((code) => ({ code }))
      .concat(seat.play, seat.threat);
    return read(from, '나').concat(
      lines(laidAt(table, from).concat(carried), from, '나'),
      read(to, '들어'),
      lines(laidAt(table, to).concat(carried), to, '들어'),
    );
  }

  /* 그 장소에 붙은 카드와 거기 있는 적. */
  function laidAt(table, place) {
    return (place.attach || [])
      .map((entry) => (entry.code ? Object.assign({}, entry, { place: place.uid }) : { code: entry, place: place.uid }))
      .concat(table.enemies.filter((enemy) => enemy.at === place.uid));
  }

  const FORCED_LEADS = ['forcedCond', 'forcedIf'];
  /* 문지기의 값을 사람이 읽는 말로 — 「필요 … · 조건 …」은 걷고 낼 것만. */
  const gateWords = (gate) =>
    gate.text
      .split('; ')
      .filter((part) => !/^(?:필요|조건) /.test(part))
      .map((part) => part.replace(/ -(\d)/, ' $1'))
      .join(' · ') || gate.text;
  const pastLeads = (effects) => effects.filter((effect) => !FORCED_LEADS.includes(effect.op));

  /* 그 값을 낼 수 있나 — 「필요 …」와 낼 것(cannotPay). 이동 행동이면 이동에 쓸 행동 1을 먼저 뺀다. */
  function gateUnmet(table, seat, item, effects, asAction) {
    const purse = Object.assign({}, seat, { actions: seat.actions - (asAction ? 1 : 0) });
    return cannotPay(purse, { effects }) || effects.some((effect) => NEEDS[effect.op] && !NEEDS[effect.op](table, item, effect, seat));
  }

  function tellShut(table, seat, gate, to, why) {
    log(
      table,
      '알림 — ' +
        seat.name +
        ': 「' +
        placeWord(gate.place) +
        '」' +
        why +
        ' 「' +
        placeWord(to) +
        '」(으)로 옮기지 않았어요. 손으로는 장소 창의 「행동 없이 이동」.',
    );
  }

  /* 문을 지나면 true. 막혔거나(값이 모자람 · 못 들어감) 판정 · 결정에 이동을 미뤘으면 false. */
  function throughGates(table, seat, placeUid, asAction) {
    const [from, to] = [placeOf(table, seat.at), placeOf(table, placeUid)];
    if (!autoOn(table) || !from || !to || from === to) {
      return true;
    }
    const kept = table.event;
    table.event = { what: '떠남', seat: seat.id, place: from.uid, from: from.uid, to: to.uid };
    const gates = gatesOn(table, seat, from, to).filter((gate) => forcedFits(table, seat, gate.item, gate.effects));
    const open = payGates(table, seat, to, gates, asAction) && !holdMove(table, seat, from, to, asAction);
    table.event = kept;
    if (!kept) {
      delete table.event;
    }
    return open;
  }

  function payGates(table, seat, to, gates, asAction) {
    const shut = gates.find((gate) => gate.shut);
    if (shut) {
      tellShut(table, seat, shut, to, shut.side === '나' ? '에서는 지금 나갈 수 없어요.' : '에는 아직 들어갈 수 없어요.');
      return false;
    }
    const costs = gates.map((gate) => [gate, pastLeads(gate.effects)]);
    const short = costs.find(([gate, effects]) => gateUnmet(table, seat, gate.item, effects, asAction));
    if (short) {
      tellShut(table, seat, short[0], to, (short[0].side === '나' ? '에서 나가는' : '에 들어가는') + ' 값(' + gateWords(short[0]) + ')이 모자라요.');
      return false;
    }
    costs.forEach(([gate, effects]) => {
      autoLog(
        table,
        seat.name + ': 「' + placeWord(gate.place) + '」 ' + (gate.side === '나' ? '나가는' : '들어가는') + ' 값 — ' + gateWords(gate) + '.',
      );
      runEffects(
        table,
        seat,
        gate.item,
        effects.filter((effect) => !NEEDS[effect.op]),
      );
    });
    return true;
  }

  /* 「떠나려 할 때 판정 …」: 조건이 맞는 줄이 있으면 이동을 미루고(seat.pendingMove) 그 일을 연다 — 「이동 마저」가 끝낸다. 다른 판정이 열려 있으면 알리고 그냥 옮긴다. */
  function holdMove(table, seat, from, to, asAction) {
    const found = [
      [from, '떠나려 할 때'],
      [to, '들어가려 할 때'],
    ]
      .flatMap(([place, when]) => [placeItem(place)].concat(laidAt(table, place)).map((item) => [place, when, item]))
      .find(([, when, item]) => MKH.auto.forced(item.code, when).some((effects) => forcedFits(table, seat, item, effects)));
    if (!found) {
      return false;
    }
    const [place, when, item] = found;
    if (table.test) {
      log(table, '알림 — 판정이 열려 있어 「' + placeWord(place) + '」의 「' + when + '」를 하지 않고 옮겼어요. 카드대로 처리해 주세요.');
      return false;
    }
    spendAction(seat, asAction);
    seat.pendingMove = to.uid;
    runForced(table, seat, item, when);
    return true;
  }

  /* 카드 효과로 스스로 옮기는 길 — 문을 지나야 옮긴다. */
  function walkSeat(table, seat, placeUid) {
    if (throughGates(table, seat, placeUid, false)) {
      moveSeat(table, seat, placeUid, false);
    }
  }

  function effectMoveFinish(table, seat) {
    const to = seat.pendingMove;
    delete seat.pendingMove;
    if (to && placeOf(table, to)) {
      moveSeat(table, seat, to, false);
    }
  }

  function effectMoveStop(table, seat) {
    delete seat.pendingMove;
    log(table, seat.name + ': 이동하지 않고 그 자리에 남았어요.');
  }

  /* ── 기억하기: 「○○했다는 것을 기억하세요」는 table.memos 에 적어 수치 칸에 띄우고(누르면 지움), 조건 「기억함 …」이 읽는다 ── */
  function effectRemember(table, seat, item, effect) {
    if (!(table.memos || []).includes(effect.text)) {
      table.memos = (table.memos || []).concat(effect.text);
    }
    autoLog(table, '기억해 두었어요 — 「' + effect.text + '」.');
  }

  function dropMemo(table, text) {
    table.memos = (table.memos || []).filter((one) => one !== text);
  }

  /* ── 토큰 하나를 공개해 토큰마다 다른 일. 토큰 이름 말고 「짝수 · 홀수」도 읽는다(0 은 짝수) ── */
  const TOKEN_SORTS = {
    짝수: (token) => /^[+-]?\d+$/.test(token) && Number(token) % 2 === 0,
    홀수: (token) => /^[+-]?\d+$/.test(token) && Number(token) % 2 !== 0,
  };

  function effectTokenCases(table, seat, item, effect) {
    if (!table.bag.length) {
      return;
    }
    const token = table.bag[Math.floor(Math.random() * table.bag.length)];
    const hit = effect.cases.find((one) => one.tokens.some((word) => (TOKEN_SORTS[word] ? TOKEN_SORTS[word](token) : word === token)));
    autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」 — 혼돈 토큰 ' + (MKH.text.ICONS[token] || token) + '.');
    runEffects(table, seat, item, (hit || effect).effects);
  }

  /* 탐사 덱 맨 위 한 장: 지금 장소의 기호와 같은 장소면 그 위에 놓고(차풀테펙 공원 …) 「놓고 이동」은 옆에 놓고 옮긴다. 아니면 뽑은 카드대로 알린다. */
  function effectExploreTop(table, seat, item, effect) {
    const pile = (table.piles || []).find((one) => /탐사/.test(one.name) && one.codes.length);
    const here = placeOf(table, seat.at);
    if (!pile || !here) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 탐사 덱이 비었어요.');
      return;
    }
    const code = pile.codes.shift();
    const isPlace = (MKH.data.card(code) || {}).type_code === 'location';
    if (!isPlace || effect.go) {
      log(table, seat.name + ': 탐사 — 「' + nameOf(code) + '」을(를) 뽑았어요.');
      exploreFound(table, seat, here, code);
      seat.explored = seat.at;
      return;
    }
    const icons = (one) => (MKH.data.locationLinks(one) || []).map((link) => link.icon);
    if (icons(code).some((icon) => icons(here.code).includes(icon))) {
      table.aside.push(here.code);
      Object.assign(here, { code, revealed: false, clues: 0 });
      toggleReveal(table, here);
      autoLog(table, seat.name + ': 탐사 — 「' + nameOf(code) + '」을(를) 이 장소 위에 놓았어요. 전의 장소는 따로 두었어요.');
      return;
    }
    pile.codes.push(code);
    shufflePile(table, pile.name);
    log(table, seat.name + ': 탐사 — 「' + nameOf(code) + '」은(는) 맞지 않아 도로 섞었어요.');
  }

  /* 판에서 사라진 장소에 있던 조사자 · 적(사건 「장소 사라짐」이 적어 둔 who)을 이 장소로. */
  function effectLostHere(table, seat, item) {
    const place = hereOf(table, item);
    const lost = eventOf(table).who || [];
    if (!place || !lost.length) {
      return;
    }
    seatList(table)
      .filter((one) => lost.includes(one.id) && !one.at)
      .forEach((one) => moveSeat(table, one, place.uid, false));
    table.enemies.filter((enemy) => lost.includes(enemy.uid) && !enemy.at).forEach((enemy) => (enemy.at = place.uid));
  }

  function effectHereMarks(table, seat, item, effect) {
    const place = hereOf(table, item);
    if (place) {
      place.marks = Math.max(0, (place.marks || 0) + effect.by * (effect.per ? Math.max(1, table.order.length) : 1));
      autoLog(table, '「' + nameOf(place.code) + '」 — 표시 토큰 ' + place.marks + '개.');
    }
  }

  function effectNeverFlood(table, seat, item) {
    const place = hereOf(table, item);
    if (place) {
      Object.assign(place, { flood: 0, noFlood: true });
      autoLog(table, '「' + nameOf(place.code) + '」은(는) 이제 범람하지 않아요.');
    }
  }

  /* 판에 나와 있는 그 카드(조사자 영역 · 장소에 붙은 것 · 적)에 파멸. */
  function effectCardDoomAt(table, seat, item, effect) {
    const spots = zoneItems(table).concat(
      table.enemies,
      table.places.flatMap((place) => place.attach || []),
    );
    const card = spots.find((one) => effect.codes.includes(one.code));
    if (!card) {
      log(table, '알림 — 「' + nameOf(effect.codes[0]) + '」이(가) 판에 없어요. 카드대로 처리해 주세요.');
      return;
    }
    card.doom = (card.doom || 0) + effect.by;
    autoLog(table, '「' + nameOf(card.code) + '」에 파멸 +' + effect.by + ' (지금 ' + card.doom + ').');
  }

  /* 「그 카드를 이 장소 밑에」(예배당 다락): 붙은 카드 줄에 주인과 함께 두면 장소 창에서 손으로도 옮길 수 있다. under 표시로 밑의 카드임을 안다. */
  function effectUnderHere(table, seat, item) {
    const place = hereOf(table, item);
    eventCodes(table).forEach((code) => {
      const at = seat.hand.lastIndexOf(code);
      if (place && at >= 0 && !isWeakness(code)) {
        seat.hand.splice(at, 1);
        place.attach = (place.attach || []).concat({ code, owner: seat.id, under: true });
        autoLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 「' + nameOf(place.code) + '」 밑에 놓았어요.');
      }
    });
  }

  function effectUnderGive(table, seat, item, effect) {
    const place = hereOf(table, item);
    const under = ((place || {}).attach || []).filter((entry) => entry.under);
    const picked = effect.lose ? shuffle(under.slice()).slice(0, 1) : under;
    if (!picked.length) {
      return;
    }
    place.attach = place.attach.filter((entry) => !picked.includes(entry));
    picked.forEach((entry) => {
      const owner = table.seats[entry.owner] || seat;
      owner[effect.lose ? 'discard' : 'hand'].push(entry.code);
    });
    autoLog(table, '「' + nameOf(place.code) + '」 밑의 카드 ' + picked.length + '장 — ' + (effect.lose ? '주인의 버린 더미로.' : '주인의 손으로.'));
  }

  function effectFallenToPile(table, seat, item, effect) {
    const code = eventOf(table).foe || table.lastDefeated;
    const at = table.enc.discard.lastIndexOf(code);
    if (at < 0) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 쓰러뜨린 적을 「' + effect.name.replace(/_/g, ' ') + '」 더미에 섞어 주세요.');
      return;
    }
    table.enc.discard.splice(at, 1);
    pileOf(table, effect.name).push(code);
    shufflePile(table, effect.name);
    autoLog(table, '「' + nameOf(code) + '」을(를) 버리는 대신 「' + effect.name.replace(/_/g, ' ') + '」 더미에 섞었어요.');
  }

  function effectKeyLay(table, seat, item, effect) {
    for (let left = effect.count; left > 0; left -= 1) {
      const at = (seat.keys || []).indexOf(effect.key);
      if (at < 0) {
        return;
      }
      if (effect.gone) {
        seat.keys = seat.keys.filter((_, index) => index !== at);
        log(table, seat.name + ': 열쇠(' + effect.key + ')를 썼어요.');
      } else {
        dropKey(table, seat, at);
      }
    }
  }

  /* 은폐 카드를 드러내지 않고 보기: 아직 안 본 것부터. 본 것은 mini.seen 에 남아 판의 딱지에 보이고, 드러낼 때 본 적부터 · 본 미끼는 나중에 고른다. */
  function effectMiniPeek(table, seat, item, effect) {
    const fresh = shuffle(minisAt(table, item.place).filter((mini) => !mini.seen)).slice(0, effect.count);
    fresh.forEach((mini) => {
      const enemy = mini.uid && table.enemies.find((one) => one.uid === mini.uid);
      mini.seen = enemy ? '적' : '미끼';
      autoLog(
        table,
        seat.name + ': 「' + nameOf(placeOf(table, item.place).code) + '」의 은폐 카드를 봤어요 — ' + (enemy ? nameOf(enemy.code) : '미끼') + '.',
      );
    });
    if (!fresh.length) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 그 장소에는 아직 안 본 은폐 카드가 없어요.');
    }
  }

  /* 밝혀 주는 거울(안정): 내 장소의 은폐 카드를 모두 드러내지 않고 본다. */
  function effectMiniPeekHere(table, seat, item) {
    effectMiniPeek(table, seat, Object.assign({}, item, { place: seat.at }), { count: minisAt(table, seat.at).length });
  }

  /* 두 장소의 자리만 바꾼다(조사자 · 적 · 토큰은 장소를 따라간다). 고를 짝이 여럿이면 묻는다. */
  function effectSwapPlaces(table, seat, item, effect) {
    const fits = table.places.filter((place) => !effect.trait || effect.trait.split('|').some((trait) => hasTrait(place, trait)));
    const here = hereOf(table, item);
    const firsts = effect.self ? [here].filter(Boolean) : fits;
    const near = (left, right) => Math.abs(left.row - right.row) + Math.abs(left.col - right.col) === 1;
    const pairs = firsts.flatMap((left) =>
      fits
        .filter((right) => right !== left && (effect.self || left.uid < right.uid) && (!effect.near || near(left, right)))
        .map((right) => [left, right]),
    );
    askOne(
      table,
      seat,
      item,
      pairs.map(([left, right]) => ({
        text: nameOf(left.code) + ' ↔ ' + nameOf(right.code),
        effects: [{ op: 'swapPair', pair: [left.uid, right.uid] }],
      })),
      '자리를 바꿀 장소가 없어요.',
    );
  }

  function effectSwapPair(table, seat, item, effect) {
    const [left, right] = effect.pair.map((uid) => placeOf(table, uid));
    if (left && right) {
      const spot = { row: left.row, col: left.col };
      Object.assign(left, { row: right.row, col: right.col });
      Object.assign(right, spot);
      autoLog(table, '「' + nameOf(left.code) + '」과(와) 「' + nameOf(right.code) + '」의 자리를 바꿨어요.');
    }
  }

  /* 이 장소에 놓인 열쇠를 내가 조종한다(이름이 없으면 모두). */
  function effectKeyLift(table, seat, item, effect) {
    const place = hereOf(table, item);
    for (let at = ((place || {}).keys || []).length - 1; at >= 0; at -= 1) {
      if (!effect.key || place.keys[at] === effect.key) {
        takeKey(table, seat, place.uid, at);
      }
    }
  }

  /* 단추가 여는 조사 — 행동은 단추 줄이 따로 낸다(startTest 가 쓴 것은 돌려놓는다). */
  function effectInvestHere(table, seat) {
    const actions = seat.actions;
    if (!table.test && placeOf(table, seat.at)) {
      startTest(table, seat, 'investigate', seat.at);
      seat.actions = actions;
    }
  }

  /* 균열처럼 장소에 쌓인 표시 토큰을 지금 주요목적의 자원 칸으로. */
  function effectMarksToAct(table, seat, item, effect) {
    const place = hereOf(table, item);
    const count = Math.min((place || {}).marks || 0, effect.count);
    if (count > 0) {
      place.marks -= count;
      table.act.res = (table.act.res || 0) + count;
      autoLog(table, '「' + nameOf(place.code) + '」의 표시 토큰 ' + count + '개를 주요목적으로 옮겼어요(지금 ' + table.act.res + ').');
    }
  }

  NEEDS.needMyKey = (table, card, effect, seat) => (seat.keys || []).filter((key) => key === effect.key).length >= effect.count;
  NEED_WORDS.needMyKey = '그 열쇠를 조종할 때만';

  Object.assign(CARD_EFFECTS, {
    cardDoomAt: effectCardDoomAt,
    underHere: effectUnderHere,
    underGive: effectUnderGive,
    fallenToPile: effectFallenToPile,
    keyLay: effectKeyLay,
    miniPeek: effectMiniPeek,
    miniExpose: (table, seat, item) => exposeMini(table, item.place, seat),
    thatDoom: thatPlace((table, seat, place, effect) => {
      place.doom = Math.max(0, (place.doom || 0) + effect.by);
      autoLog(table, '「' + nameOf(place.code) + '」 — 파멸 ' + (effect.by > 0 ? '+' : '') + effect.by + ' (지금 ' + place.doom + ').');
    }),
    swapPlaces: effectSwapPlaces,
    swapPair: effectSwapPair,
    keyLift: effectKeyLift,
    investHere: effectInvestHere,
    marksToAct: effectMarksToAct,
    moveFinish: effectMoveFinish,
    moveStop: effectMoveStop,
    remember: effectRemember,
    forget: (table, seat, item, effect) => dropMemo(table, effect.text),
    tokenCases: effectTokenCases,
    exploreTop: effectExploreTop,
    lostHere: effectLostHere,
    hereMarks: effectHereMarks,
    neverFlood: effectNeverFlood,
  });

  /* ── 장소의 조건 ── */
  const besideOf = (table, place, side) =>
    table.places.find((one) => one.row === place.row + SIDE_STEPS[side][0] && one.col === place.col + SIDE_STEPS[side][1]);
  const goalOf = (table) => placeOf(table, eventOf(table).to);

  function goalAt(table, side) {
    const [from, to] = [placeOf(table, eventOf(table).from), goalOf(table)];
    if (!from || !to) {
      return false;
    }
    if (side === '덮임') {
      return !to.revealed;
    }
    return side === '옆' ? from.row === to.row : besideOf(table, from, side) === to;
  }

  Object.assign(IF_CHECKS, {
    testTreachery: (table) => (MKH.data.card(nowTest(table).source) || {}).type_code === 'treachery',
    exploreMove: (table, seat) => Boolean(seat) && seat.explored === (eventOf(table).to || ''),
    placeHidden: (table, seat, cond, item) => !(hereOf(table, item) || {}).revealed,
    goalSide: (table, seat, cond) => goalAt(table, cond.side),
    goalIs: (table, seat, cond) => {
      const to = goalOf(table);
      return Boolean(to) && (cond.by === '카드' ? cond.words.includes(to.code) : traitsFit(to.code, cond.words));
    },
    besideClues: (table, seat, cond, item) => {
      const here = hereOf(table, item);
      return ((here && besideOf(table, here, cond.side)) || {}).clues > 0;
    },
    hereKey: (table, seat, cond, item) => ((hereOf(table, item) || {}).keys || []).some((key) => cond.keys.includes(key)),
    hereMarked: (table, seat, cond, item) => (hereOf(table, item) || {}).marks > 0,
    /* 이 장소의 조사자들이 그 열쇠를 다(나눠서라도) 갖고 있나 — 「이 장소의 조사자들이 빨강 · 파랑을 조종하면」. */
    hereSeatKeys: (table, seat, cond, item) => {
      const here = (hereOf(table, item) || {}).uid;
      const held = standingSeats(table)
        .filter((one) => one.at === here)
        .flatMap((one) => one.keys || []);
      return cond.keys.every((key) => held.includes(key));
    },
    cluesHereTurn: (table, seat, cond, item) => (((seat || {}).turnClues || {})[(hereOf(table, item) || {}).uid] || 0) >= cond.count,
    remembered: (table, seat, cond) => (table.memos || []).includes(cond.text),
  });

  Object.assign(COUNT_OF, {
    '떠난 장소 단서': (table) => (placeOf(table, eventOf(table).from) || {}).clues || 0,
    '간 장소 단서': (table) => (goalOf(table) || {}).clues || 0,
    '이 장소 방벽': (table, seat, item) => barrierSum(hereOf(table, item)),
    '이 장소 민간인': (table, seat, item) => (hereOf(table, item) || {}).civilians || 0,
  });

  TAILED_COUNTS.push(
    [
      /^안 잠긴 특성 장소 (\S+)$/,
      (table, seat, found) => table.places.filter((place) => place.revealed && !place.flood && traitsFit(place.code, found[1].split('|'))).length,
    ],
    [/^(.+) 빼기 (\d+)$/, (table, seat, found, item) => Math.max(0, countOf(table, seat, item, found[1]) - Number(found[2]))],
  );
  /* ── 조각 07998_world.js — 조우 카드의 일: 적 하나를 고르거나 모두에게 · 이 카드를 옮기기 · 조우 덱에서 출현 · 사건을 묻는 조건 ── */
  /* 12-22 10:50 망령 「차례대로 전부」. 구문은 js/auto/01_effects_world.js, 때는 07997_events.js. */
  const FOE_TESTS = {
    '이 적 빼고': (table, enemy, item) => enemy !== selfHost(table, item),
    '고른 적 빼고': (table, enemy) => enemy.uid !== table.target,
    '정예 빼고': (table, enemy) => !isElite(enemy),
    정예인: (table, enemy) => isElite(enemy),
    '유일 빼고': (table, enemy) => !(MKH.data.card(enemy.code) || {}).is_unique,
    준비된: (table, enemy) => !enemy.exhausted,
    소진된: (table, enemy) => enemy.exhausted,
    '교전 안 한': (table, enemy) => !enemy.engaged,
    교전한: (table, enemy) => Boolean(enemy.engaged),
    '나와 교전한': (table, enemy, item, seat) => Boolean(seat) && enemy.engaged === seat.id,
    '나와 교전 안 한': (table, enemy, item, seat) => !seat || enemy.engaged !== seat.id,
    '파멸 없는': (table, enemy) => !enemy.doom,
    '파멸 있는': (table, enemy) => (enemy.doom || 0) > 0,
    '피해 있는': (table, enemy) => enemy.damage > 0,
    '단서 있는': (table, enemy) => (enemy.clues || 0) > 0,
    '전투 차이 이하': (table, enemy, item) => enemyValue(table, enemy, 'fight') <= wonBy(table, item),
    '이 카드 없는': (table, enemy, item) => !(enemy.attached || []).some((one) => nameOf(one.code) === nameOf(item.code)),
    사냥꾼: (table, enemy) => foeKeyword(table, enemy, KEYWORD_HUNTER),
    '그림자 속': (table, enemy) => Boolean(enemy.shadow),
    '적-장소': (table, enemy) => Boolean(enemy.body),
    '공개된 곳': (table, enemy) => Boolean((placeOf(table, enemy.at) || {}).revealed),
  };

  function foeFits(table, enemy, item, effect, seat) {
    return (
      (Boolean(enemy.at) || effect.words.includes('그림자 속')) &&
      (!effect.trait || traitsFit(enemy.code, effect.trait.split('|'))) &&
      (!effect.codes.length || effect.codes.includes(enemy.code)) &&
      effect.words.every((word) => FOE_TESTS[word](table, enemy, item, seat))
    );
  }

  /* 뒤의 일을 하는 동안만 그 적이 「고른 적」이다. */
  function withPicked(table, uid, run) {
    const saved = table.target;
    table.target = uid;
    run();
    if (saved === undefined) {
      delete table.target;
    } else {
      table.target = saved;
    }
  }

  function selfHost(table, item) {
    return itemEnemy(table, item) || (item.host && table.enemies.find((enemy) => enemy.uid === item.host)) || null;
  }

  const EACH_REACH = {
    여기: (table, seat, item) => [hereOf(table, item)],
    '내 장소': (table, seat) => [seat && placeOf(table, seat.at)],
    '이어진 곳': (table, seat, item) => {
      const here = hereOf(table, item) || (seat && placeOf(table, seat.at));
      return here ? neighbors(table, here) : [];
    },
    '이어진 곳까지': (table, seat, item) => {
      const here = hereOf(table, item) || (seat && placeOf(table, seat.at));
      return here ? [here].concat(neighbors(table, here)) : [];
    },
    어디든: (table) => table.places,
  };

  /* 그 범위 안의 맞는 적들(범위가 없으면 판에 없는 그림자 속 적까지). */
  function foesWithin(table, seat, item, effect) {
    const fits = (enemy) => foeFits(table, enemy, item, effect, seat);
    if (!effect.reach) {
      return table.enemies.filter(fits);
    }
    const spots = new Set(
      EACH_REACH[effect.reach](table, seat, item)
        .filter(Boolean)
        .map((place) => place.uid),
    );
    return table.enemies.filter((enemy) => spots.has(enemy.at) && fits(enemy));
  }

  function effectEachFoe(table, seat, item, effect) {
    const found = foesWithin(table, seat, item, effect);
    if (!found.length) {
      runEffects(table, seat, item, effect.none);
    }
    found.forEach((enemy) => withPicked(table, enemy.uid, () => runEffects(table, seat, item, effect.effects)));
  }

  function topEnemies(pool, value, low) {
    const best = (low ? Math.min : Math.max)(...pool.map(value));
    return pool.filter((enemy) => value(enemy) === best);
  }

  const FOE_PICKS = {
    가까운: (table, seat, pool) => nearestEnemies(table, seat, pool),
    먼: (table, seat, pool) => {
      const here = seat && placeOf(table, seat.at);
      const far = here ? distancesFrom(table, [here]) : new Map();
      return topEnemies(pool, (enemy) => (far.has(enemy.at) ? far.get(enemy.at) : -1));
    },
    골라: (table, seat, pool) => pool,
    무작위: (table, seat, pool) => shuffle(pool.slice()).slice(0, 1),
    '파멸 많은': (table, seat, pool) => topEnemies(pool, (enemy) => enemy.doom || 0),
    '피해 많은': (table, seat, pool) => topEnemies(pool, (enemy) => enemy.damage),
    '전투 높은': (table, seat, pool) => topEnemies(pool, (enemy) => enemyValue(table, enemy, 'fight')),
    '회피 높은': (table, seat, pool) => topEnemies(pool, (enemy) => enemyValue(table, enemy, 'evade')),
    '체력 많은': (table, seat, pool) => topEnemies(pool, (enemy) => foeLeft(table, enemy)),
    '체력 적은': (table, seat, pool) => topEnemies(pool, (enemy) => foeLeft(table, enemy), true),
  };

  function foeLeft(table, enemy) {
    return enemyHealth(table, enemyCard(enemy), enemy) - enemy.damage;
  }

  /* 가장 가까운(먼 · 파멸 많은 …) 그 적 — 여럿이면 판 위 띠로 고른다. */
  function effectNearFoe(table, seat, item, effect) {
    const pool = foesWithin(table, seat, item, effect);
    const asker = seat || seatList(table)[0];
    if (!pool.length || !asker) {
      runEffects(table, seat, item, effect.none);
      return;
    }
    askOne(
      table,
      asker,
      item,
      FOE_PICKS[effect.how](table, asker, pool).map((enemy) => ({
        text: nameOf(enemy.code),
        tile: { enemy: enemy.uid },
        effects: [{ op: 'onFoe', uid: enemy.uid, effects: effect.effects }],
      })),
      '맞는 적이 없어요.',
    );
  }

  function stepGoals(table, seat, enemy, word) {
    const spots = (list) => list.filter(Boolean);
    const crowd = (place) => standingSeats(table).filter((one) => one.at === place.uid).length;
    const most = Math.max(0, ...table.places.map(crowd));
    const goals = {
      '가까운 조사자': () => spots(standingSeats(table).map((one) => one.at)),
      나: () => spots([seat && seat.at]),
      '단서 있는 곳': () => table.places.filter((place) => place.clues > 0).map((place) => place.uid),
      '조사자 많은 곳': () => (most ? table.places.filter((place) => crowd(place) === most).map((place) => place.uid) : []),
    };
    if (goals[word]) {
      return goals[word]();
    }
    const codes = word.split('|');
    return table.places
      .filter((place) => codes.includes(place.code) || placesNamed(table, word.replace(/_/g, ' ')).includes(place) || hasTrait(place, word))
      .map((place) => place.uid);
  }

  function awaySteps(table, here) {
    const starts = spotsOfSeats(table);
    const far = distancesFrom(table, starts);
    const best = Math.max(-1, ...neighbors(table, here).map((place) => (far.has(place.uid) ? far.get(place.uid) : -1)));
    return neighbors(table, here).filter((place) => far.get(place.uid) === best);
  }

  function spotsOfSeats(table) {
    return table.places.filter((place) => standingSeats(table).some((one) => one.at === place.uid));
  }

  function foeStep(table, seat, enemy, word) {
    const here = placeOf(table, enemy.at);
    if (!here || attachedRule(enemy, '이동 안 함')) {
      return;
    }
    const goals = ['멀리', '무작위'].includes(word) ? [] : stepGoals(table, seat, enemy, word);
    if (goals.includes(enemy.at)) {
      return;
    }
    const steps =
      word === '멀리'
        ? awaySteps(table, here)
        : word === '무작위'
          ? shuffle(neighbors(table, here)).slice(0, 1)
          : stepsToward(table, here, goals, enemy);
    if (steps.length !== 1) {
      const why = steps.length ? '갈 수 있는 길이 여럿이에요' : '갈 곳을 찾지 못했어요';
      log(table, '알림 — 「' + nameOf(enemy.code) + '」 이동: ' + why + '. 손으로 옮겨 주세요.');
      return;
    }
    putFoe(table, enemy, steps[0].uid);
  }

  function putFoe(table, enemy, placeUid) {
    const engaged = table.seats[enemy.engaged];
    enemy.at = placeUid;
    if (engaged && engaged.at !== placeUid) {
      enemy.engaged = '';
    }
    autoLog(table, '「' + nameOf(enemy.code) + '」이(가) 「' + nameOf(placeOf(table, placeUid).code) + '」(으)로 이동했어요.');
    engageIfAlone(table, enemy, null);
  }

  /* 이 적(또는 이 카드가 붙은 적)에 하는 일을 짓는다. */
  function onSelfFoe(run) {
    return (table, seat, item, effect) => {
      const enemy = selfHost(table, item);
      if (enemy) {
        run(table, seat, enemy, effect, item);
      } else {
        lostSelf(table, item);
      }
    };
  }

  function whoFoe(run) {
    return (table, seat, item, effect) => {
      const enemy = effect.who === '이' ? selfHost(table, item) : targetEnemy(table);
      if (enemy) {
        run(table, seat, enemy, effect);
      }
    };
  }

  function addMark(table, enemy, what) {
    enemy.marks = (enemy.marks || []).concat({ until: '라운드', what, mods: {} });
    log(table, '「' + nameOf(enemy.code) + '」 — 라운드 끝까지 ' + what + '.');
  }

  /* 「떠난곳」 = 그 이동(사건)의 앞 장소 — 라 치카 로하(교전한 조사자가 움직이면 남는다). */
  const SELF_PUTS = {
    나: (table, seat) => seat && placeOf(table, seat.at),
    떠난곳: (table) => placeOf(table, eventOf(table).from),
  };

  function putSelfFoe(table, seat, enemy, effect) {
    const place = SELF_PUTS[effect.to] ? SELF_PUTS[effect.to](table, seat) : boardPlaceOf(table, effect.to.split('|'));
    if (place) {
      putFoe(table, enemy, place.uid);
    } else {
      log(table, '알림 — 「' + nameOf(enemy.code) + '」을(를) 옮길 장소가 판에 없어요. 카드대로 해 주세요.');
    }
  }

  function winFoe(table, seat, enemy) {
    LEAVE_SELF.enemy(table, { card: enemy });
    table.victory.push(enemy.code);
    moveLog(table, '「' + nameOf(enemy.code) + '」을(를) 승점 더미에 놓았어요.', enemy.code);
  }

  Object.assign(CARD_EFFECTS, {
    forcedCond: () => {},
    onFoe: (table, seat, item, effect) => withPicked(table, effect.uid, () => runEffects(table, seat, item, effect.effects)),
    eachFoe: effectEachFoe,
    nearFoe: effectNearFoe,
    selfAsPick: onSelfFoe((table, seat, enemy, effect, item) => withPicked(table, enemy.uid, () => runEffects(table, seat, item, effect.effects))),
    selfStep: onSelfFoe((table, seat, enemy, effect) => foeStep(table, seat, enemy, effect.goal)),
    selfHunt: onSelfFoe((table, seat, enemy) => {
      if (!enemy.exhausted && !table.seats[enemy.engaged]) {
        hunterMoves(
          table,
          enemy,
          spotsOfSeats(table).map((place) => place.uid),
        );
        engageIfAlone(table, enemy, null);
      }
    }),
    selfPut: onSelfFoe(putSelfFoe),
    selfMend: onSelfFoe((table, seat, enemy) => {
      enemy.damage = 0;
      autoLog(table, '「' + nameOf(enemy.code) + '」의 피해를 모두 치유했어요.');
    }),
    selfHurtPer: onSelfFoe((table, seat, enemy, effect) => {
      const count = effect.by * Math.max(1, table.order.length);
      if (count > 0) {
        hurtEnemy(table, seat || seatList(table)[0], enemy, count);
      } else {
        enemy.damage = Math.max(0, enemy.damage + count);
        autoLog(table, '「' + nameOf(enemy.code) + '」 — 피해 ' + -count + ' 치유(남은 피해 ' + enemy.damage + ').');
      }
    }),
    selfFree: onSelfFoe((table, seat, enemy) => {
      enemy.engaged = '';
      autoLog(table, '「' + nameOf(enemy.code) + '」의 교전을 풀었어요.');
    }),
    selfFlipFoe: onSelfFoe((table, seat, enemy) =>
      storyFace(enemy.code) ? effectBackStory(table, seat, { code: enemy.code, uid: enemy.uid }) : flipEnemy(table, enemy.uid),
    ),
    foeWord: whoFoe((table, seat, enemy, effect) => {
      addMark(table, enemy, effect.word + (effect.gain ? '' : ' 없음'));
      engageIfAlone(table, enemy, seat);
    }),
    foeCalm: whoFoe((table, seat, enemy, effect) => addMark(table, enemy, effect.me && seat ? '공격 안 함:' + seat.id : '공격 안 함')),
    pickedStep: picked((table, seat, enemy, effect, item) => {
      if (effect.goal !== '이 카드') {
        foeStep(table, seat, enemy, effect.goal);
        return;
      }
      const here = hereOf(table, item);
      const steps = here && enemy.at !== here.uid ? stepsToward(table, placeOf(table, enemy.at), [here.uid], enemy) : [];
      if (steps.length === 1) {
        putFoe(table, enemy, steps[0].uid);
      } else if (steps.length) {
        log(table, '알림 — 「' + nameOf(enemy.code) + '」 이동: 갈 수 있는 길이 여럿이에요. 손으로 옮겨 주세요.');
      }
    }),
    pickedStrike: picked((table, seat, enemy) => strikeFrom(table, seat, enemy, false)),
    pickedHit: picked((table, seat, enemy) => enemyHits(table, enemy, seat)),
    pickedMend: picked((table, seat, enemy, effect) => {
      enemy.damage = Math.max(0, enemy.damage - effect.count);
      autoLog(table, '「' + nameOf(enemy.code) + '」 — 피해 ' + effect.count + ' 치유(남은 피해 ' + enemy.damage + ').');
    }),
    pickedWin: picked(winFoe),
    pickedClues: picked((table, seat, enemy) => {
      seat.clues += enemy.clues || 0;
      log(table, seat.name + ': 「' + nameOf(enemy.code) + '」 위의 단서 ' + (enemy.clues || 0) + '개를 가져왔어요.');
      enemy.clues = 0;
    }),
  });

  function foeComes(table, seat, enemy, engage) {
    if (!seat || !seat.at) {
      return;
    }
    if (enemy.at !== seat.at) {
      enemy.at = seat.at;
      log(table, '「' + nameOf(enemy.code) + '」을(를) ' + seat.name + '의 장소로 옮겼어요.');
    }
    if (engage && enemy.engaged !== seat.id) {
      enemy.engaged = '';
      engageNow(table, seat, enemy);
    }
  }

  /* 12-22: 고를 적 · 자산이 하나도 없는 선택지는 결정 · 실패 고르기에서 못 고른다(「없으면: …」이 있으면 고를 수 있다). */
  Object.assign(DECIDE_CAN, {
    nearFoe: (table, seat, item, effect) => effect.none.length > 0 || foesWithin(table, seat, item, effect).length > 0,
    myAssetPick: (table, seat, item, effect) => effect.none.length > 0 || myAssetPool(table, seat, item, effect).length > 0,
    withAsset: (table, seat, item, effect) => withAssetOptions(table, seat, item, effect).length > 0,
  });

  Object.assign(CARD_EFFECTS, {
    foePlace: picked((table, seat, enemy, effect, item) => runEffects(table, seat, Object.assign({}, item, { place: enemy.at }), effect.effects)),
    pickedCome: picked((table, seat, enemy) => foeComes(table, seat, enemy, false)),
    pickedEngage: picked((table, seat, enemy) => foeComes(table, seat, enemy, true)),
    pickedPhase: picked((table, seat, enemy) => {
      if (enemy.exhausted) {
        return;
      }
      if (!table.seats[enemy.engaged]) {
        hunterMoves(
          table,
          enemy,
          spotsOfSeats(table).map((place) => place.uid),
        );
        engageIfAlone(table, enemy, seat);
      }
      if (isMassive(enemy)) {
        massiveHits(table, enemy);
      } else if (table.seats[enemy.engaged]) {
        enemyHits(table, enemy, table.seats[enemy.engaged]);
        enemy.exhausted = !foeKeyword(table, enemy, KEYWORD_RELENTLESS);
      }
    }),
    pickedHitHeld: picked((table, seat, enemy) => table.seats[enemy.engaged] && enemyHits(table, enemy, table.seats[enemy.engaged])),
    pickedGrab: picked((table, seat, enemy, effect) => {
      const place = placeOf(table, enemy.at);
      const count = place ? Math.min(place.clues || 0, effect.count) : 0;
      if (count) {
        place.clues -= count;
        enemy.clues = (enemy.clues || 0) + count;
        autoLog(table, '「' + nameOf(enemy.code) + '」이(가) 「' + nameOf(place.code) + '」의 단서 ' + count + '개를 가져갔어요.');
      }
    }),
    pickedPlus: picked((table, seat, enemy, effect) => {
      const mods = {};
      Array.from(effect.words.matchAll(/(전투|회피|체력|피해|공포) \+(\d+)/g)).forEach(([, word, count]) => (mods[MARK_KEYS[word]] = Number(count)));
      enemy.marks = (enemy.marks || []).concat({ until: effect.until, what: effect.words.trim(), mods });
      log(table, '「' + nameOf(enemy.code) + '」 — ' + effect.until + ' 끝까지 ' + effect.words.trim() + '.');
    }),
    doomToAgenda: (table, seat, item, effect) => {
      const foes = table.enemies.filter((enemy) => enemy.doom && traitsFit(enemy.code, effect.trait.split('|')));
      const total = foes.reduce((sum, enemy) => sum + enemy.doom, 0);
      foes.forEach((enemy) => (enemy.doom = 0));
      if (total) {
        runEffects(table, seat, item, MKH.auto.parseEffects('파멸 +' + total + ' 넘길 수 있음'));
      }
    },
    huntAll: (table, seat, item, effect) => {
      const spots = () => table.enemies.map((enemy) => enemy.uid + enemy.at).join();
      const before = spots();
      huntersMove(table);
      if (spots() === before) {
        runEffects(table, seat, item, effect.none);
      }
    },
    handStrike: (table, seat, item, effect) => {
      const foes = seat.hand.filter((code) => effect.codes.includes(code));
      seat.hand = seat.hand.filter((code) => !foes.includes(code));
      foes.forEach((code) => {
        enemyHits(table, { uid: '', code, damage: 0, at: seat.at, engaged: seat.id }, seat);
        table.enc.deck.push(code);
      });
      table.enc.deck = shuffle(table.enc.deck);
      log(table, seat.name + ': 손에 숨긴 적 ' + foes.length + '장이 공격하고 조우 덱에 섞였어요.');
    },
    fireThreat: (table, seat, item, effect) =>
      seat.threat.filter((one) => effect.codes.includes(one.code)).forEach((one) => runForced(table, seat, one, effect.when)),
  });

  /* ── 이 카드를 옮기기 ── */
  /* 이 카드가 있는 자리 — 고르고 나면 공개한 줄의 차례(shown)를 잃으므로 카드 번호로 다시 찾는다. */
  function cardSpot(table, item) {
    const index = shownList(table).findLastIndex((one) => one.code === item.code && one.held);
    return selfSpot(table, item) || shownSpot(table, item) || (index >= 0 ? shownSpot(table, { code: item.code, shown: index }) : null);
  }

  function effectSelfToFoe(table, seat, item) {
    const enemy = targetEnemy(table);
    const spot = cardSpot(table, item);
    if (!enemy || !spot) {
      lostSelf(table, item);
      return;
    }
    LEAVE_SELF[spot.kind](table, spot);
    item.host = enemy.uid;
    enemy.attached = (enemy.attached || []).concat({ code: item.code, owner: attachOwner(item.code, seat ? seat.id : '') });
    moveLog(table, '「' + nameOf(item.code) + '」을(를) 「' + nameOf(enemy.code) + '」에 붙였어요.', item.code);
  }

  function effectSelfPass(table, seat, item) {
    const spot = selfSpot(table, item) || { card: item };
    const others = standingSeats(table).filter((one) => one !== seat);
    askOne(
      table,
      seat,
      item,
      others.map((one) => ({
        text: one.name,
        tile: { seat: one.id },
        effects: [{ op: 'selfPassTo', to: one.id, uid: spot.card.uid, from: seat.id }],
      })),
      '받을 조사자가 없어요 — 카드대로 처리해 주세요.',
    );
  }

  function effectSelfDrop(table, seat, item) {
    const spot = selfSpot(table, item);
    const place = placeOf(table, seat.at);
    if (!spot || spot.kind !== 'seat' || !place) {
      lostSelf(table, item);
      return;
    }
    removeFromZones(spot.seat, spot.card);
    place.attach = (place.attach || []).concat({
      code: item.code,
      tokens: spot.card.tokens || 0,
      damage: spot.card.damage || 0,
      horror: spot.card.horror || 0,
    });
    moveLog(table, '「' + nameOf(item.code) + '」을(를) 「' + nameOf(place.code) + '」에 놓았어요.', item.code);
  }

  function effectSelfHop(table, seat, item, effect) {
    const spot = selfSpot(table, item);
    const from = spot && (spot.kind === 'enemy' ? placeOf(table, spot.card.at) : spot.kind === 'attached' ? spot.place : null);
    if (!from) {
      return;
    }
    const near = neighbors(table, from);
    const taken = (place) => standingSeats(table).some((one) => one.at === place.uid);
    const empty = effect.empty ? near.filter((place) => !taken(place)) : [];
    const goals = effect.seats ? near.filter(taken) : empty.length ? empty : near;
    askOne(
      table,
      seat || seatList(table)[0],
      item,
      goals.map((place) => ({
        text: nameOf(place.code),
        tile: { place: place.uid },
        effects: [{ op: 'selfHopTo', from: from.uid, to: place.uid }],
      })),
      '옮길 수 있는 이어진 장소가 없어요.',
    );
  }

  const PLACE_GOES = {
    버리기: (table, code) => table.enc.discard.push(code),
    '조우 덱에 섞기': (table, code) => {
      table.enc.deck = shuffle(table.enc.deck.concat(code));
    },
    '승점 더미로': (table, code) => table.victory.push(code),
    '따로 두기': (table, code) => table.aside.push(code),
    '게임에서 빼기': () => {},
  };

  function selfPlaceOf(table, item) {
    const spot = selfSpot(table, item);
    return spot && spot.kind === 'place' ? spot.card : null;
  }

  function effectPlaceGoes(table, seat, item, effect) {
    const place = selfPlaceOf(table, item);
    if (!place) {
      return;
    }
    if (effect.how === '뒤집기') {
      if (storyFace(place.code)) {
        effectBackStory(table, seat, { code: place.code, uid: place.uid, place: place.uid });
      } else {
        flipPlace(table, place.uid);
      }
      return;
    }
    const crowd = standingSeats(table).filter((one) => one.at === place.uid);
    liftPlace(table, place);
    PLACE_GOES[effect.how](table, place.code);
    moveLog(table, '「' + nameOf(place.code) + '」 — 판에서 걷었어요(' + effect.how + ').', place.code);
    if (crowd.length) {
      log(table, '알림 — ' + crowd.map((one) => one.name).join(' · ') + ': 있던 장소가 사라졌어요. 카드대로 옮길 곳을 정해 주세요.');
    }
  }

  /* 방금 판을 떠난 카드(「판 떠남 뒤」) — 버린 더미에 간 것을 되찾아 다른 곳으로. */
  function effectGoneTo(table, seat, item, effect) {
    const pile = [seat && seat.discard, table.enc.discard].find((one) => one && one.lastIndexOf(item.code) >= 0);
    if (!pile) {
      return;
    }
    pile.splice(pile.lastIndexOf(item.code), 1);
    PLACE_GOES[effect.how](table, item.code);
    moveLog(table, '「' + nameOf(item.code) + '」 — 판을 떠나 ' + effect.how + '.', item.code);
  }

  function effectUndoMove(table, seat) {
    const event = table.event || {};
    if (!event.from || !placeOf(table, event.from) || !seat) {
      return;
    }
    seat.at = event.from;
    table.enemies.filter((enemy) => enemy.engaged === seat.id).forEach((enemy) => (enemy.at = event.from));
    autoLog(table, seat.name + ': 이동이 취소돼 「' + nameOf(placeOf(table, event.from).code) + '」(으)로 돌아왔어요.');
  }

  Object.assign(CARD_EFFECTS, {
    selfToFoe: effectSelfToFoe,
    selfPass: effectSelfPass,
    selfPassTo: (table, seat, item, effect) => {
      const from = table.seats[effect.from];
      const zone = zoneItem(from, 'threat', effect.uid) ? 'threat' : 'play';
      if (zoneItem(from, zone, effect.uid)) {
        passZoneItem(table, { seat: effect.from, zone, uid: effect.uid }, zone, effect.to);
      } else {
        reclaimFor(table, from, effect.to, item.code);
      }
    },
    selfDrop: effectSelfDrop,
    selfHop: effectSelfHop,
    selfHopTo: (table, seat, item, effect) => {
      const enemy = item.uid && table.enemies.find((one) => one.uid === item.uid);
      if (enemy) {
        moveEnemyTo(table, enemy, effect.to);
        return;
      }
      const from = placeOf(table, effect.from);
      const index = (from.attach || []).findIndex((one) => (one.code || one) === item.code);
      const [entry] = index >= 0 ? from.attach.splice(index, 1) : [];
      const to = placeOf(table, effect.to);
      if (entry && to) {
        to.attach = (to.attach || []).concat(entry);
        moveLog(table, '「' + nameOf(item.code) + '」을(를) 「' + nameOf(to.code) + '」(으)로 옮겼어요.', item.code);
      }
    },
    selfToAgenda: (table, seat, item) => {
      const spot = cardSpot(table, item);
      if (spot) {
        LEAVE_SELF[spot.kind](table, spot);
        table.agendaSide = (table.agendaSide || []).concat({ uid: nextUid(table), code: item.code });
        moveLog(table, '「' + nameOf(item.code) + '」을(를) 주요사건 옆에 놓았어요.', item.code);
      }
    },
    placeGoes: effectPlaceGoes,
    goneTo: effectGoneTo,
    undoMove: effectUndoMove,
  });

  /* 쓰러져 판을 떠난 조사자의 카드(버린 더미에 간 뒤)를 다른 조사자의 플레이 영역에. */
  function reclaimFor(table, from, seatId, code) {
    const pile = [from.discard, table.enc.discard].find((one) => one.lastIndexOf(code) >= 0);
    if (pile) {
      pile.splice(pile.lastIndexOf(code), 1);
      putInPlay(table, table.seats[seatId], playItem(table, code));
    }
  }

  /* ── 조우 덱 · 버린 더미에서 적 ── */
  function spawnSpot(table, seat, item, to) {
    const place = to === '여기' ? hereOf(table, item) : seat && placeOf(table, seat.at);
    return place ? place.uid : '';
  }

  function bringFoe(table, seat, item, code, effect) {
    const at = spawnSpot(table, seat, item, effect.to);
    const mine = effect.to === '내게' && seat;
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: Boolean(effect.spent), at, engaged: '' };
    table.enemies.push(enemy);
    autoLog(table, '「' + nameOf(code) + '」 — 「' + (at ? nameOf(placeOf(table, at).code) : '판 밖') + '」에 출현했어요.');
    if (mine && !enemy.exhausted && !foeKeyword(table, enemy, KEYWORD_ALOOF)) {
      enemy.engaged = seat.id;
    } else {
      engageIfAlone(table, enemy, seat);
    }
  }

  function isFoeCode(code, trait) {
    return (MKH.data.card(code) || {}).type_code === 'enemy' && (!trait || traitsFit(code, trait.split('|')));
  }

  function effectDigFoe(table, seat, item, effect) {
    let dropped = 0;
    const most = table.enc.deck.length;
    while (dropped < most) {
      const code = table.enc.deck.shift();
      if (isFoeCode(code, effect.trait)) {
        log(table, '조우 덱에서 ' + dropped + '장을 버리고 적을 찾았어요.');
        bringFoe(table, seat, item, code, effect);
        return;
      }
      table.enc.discard.push(code);
      dropped += 1;
    }
    log(table, '알림 — 「' + nameOf(item.code) + '」: 조우 덱에 맞는 적이 없었어요(' + dropped + '장 버림).');
  }

  function effectPileFoe(table, seat, item, effect) {
    const pile = table.enc.discard;
    const index = pile.findLastIndex((code) => isFoeCode(code, effect.trait));
    if (index < 0) {
      runEffects(table, seat, item, effect.none);
      return;
    }
    const [code] = pile.splice(index, 1);
    if (effect.draw && seat) {
      drawThisFor(table, seat, code);
    } else {
      bringFoe(table, seat, item, code, effect);
    }
  }

  function effectAssetsHere(table, seat, item, effect) {
    const here = hereOf(table, item) || (seat && placeOf(table, seat.at));
    standingSeats(table)
      .filter((one) => here && one.at === here.uid)
      .flatMap((one) => one.play.map((asset) => [one, asset]))
      .filter(([, asset]) => cardHurtMax(asset, effect.take) > 0 && (!effect.trait || traitsFit(asset.code, effect.trait.split('|'))))
      .forEach(([one, asset]) => {
        asset[effect.take] = (asset[effect.take] || 0) + effect.count;
        autoLog(table, one.name + ': 「' + nameOf(asset.code) + '」 — ' + (effect.take === 'damage' ? '피해' : '공포') + ' +' + effect.count + '.');
        if (soakFull(asset)) {
          leaveZone(table, one, 'play', asset.uid);
        }
      });
  }

  function cardHurtMax(asset, take) {
    return Number((MKH.data.card(asset.code) || {})[take === 'damage' ? 'health' : 'sanity']) || 0;
  }

  /* ── 피 토큰(피의 강 · 아컴의 불꽃): 조사자에게 봉인 ── */
  function effectSealBlood(table, seat, item, effect) {
    let missing = 0;
    Array.from({ length: effect.count }).forEach(() => {
      const at = table.bag.indexOf('blood');
      if (at < 0) {
        missing += 1;
        return;
      }
      table.bag.splice(at, 1);
      seat.blood = (seat.blood || 0) + 1;
    });
    log(table, seat.name + ': 피 토큰 ' + (effect.count - missing) + '개를 봉인했어요(모두 ' + (seat.blood || 0) + '개).');
    if (missing && effect.orHand) {
      runEffects(table, seat, item, MKH.auto.parseEffects('손 ' + missing + '장 골라 버리기'));
    }
  }

  function effectFreeBlood(table, seat, item, effect) {
    const count = Math.min(seat.blood || 0, effect.count);
    seat.blood = (seat.blood || 0) - count;
    table.bag.push(...Array.from({ length: count }, () => 'blood'));
    log(table, seat.name + ': 봉인한 피 토큰 ' + count + '개를 주머니에 되돌렸어요.');
  }

  /* 「비용의 합이 n 이상이 될 때까지 버린다」 — 한 장씩 고른다. 한 장도 못 버리면 뒤의 일(급증 · 공포). */
  function dropOptions(table, seat, effect) {
    const cost = (code) => Math.max(0, Number((MKH.data.card(code) || {}).cost) || 0);
    const fits = (code) =>
      cost(code) > 0 &&
      (!effect.type || (MKH.data.card(code) || {}).type_code === effect.type) &&
      (!effect.trait || traitsFit(code, effect.trait.split('|')));
    const hand = Array.from(new Set(effect.noHand ? [] : seat.hand.filter(fits))).map((code) => ({ code, uid: '', worth: cost(code) }));
    const board = effect.board ? seat.play.filter((one) => fits(one.code) && !isPermanent(one.code)) : [];
    return hand.concat(board.map((one) => ({ code: one.code, uid: one.uid, worth: cost(one.code) })));
  }

  const PLACE_SHROUDS = {
    '내 장소 장막': (table, seat) => (seat.at ? testDifficulty(table, 'investigate', seat.at) : 0),
    '이 장소 장막': (table, seat, item) => (hereOf(table, item) ? testDifficulty(table, 'investigate', hereOf(table, item).uid) : 0),
  };

  function effectCostDrop(table, seat, item, effect) {
    const word = String(effect.count);
    const need = PLACE_SHROUDS[word] ? PLACE_SHROUDS[word](table, seat, item) : numberOf(table, seat, item, word);
    const options = dropOptions(table, seat, effect);
    if (need <= 0) {
      return;
    }
    if (!options.length) {
      runEffects(table, seat, item, effect.none);
      return;
    }
    log(table, '알림 — 「' + nameOf(item.code) + '」: ' + seat.name + '은(는) 비용의 합이 ' + need + ' 이상이 될 때까지 골라 버려요.');
    askOne(
      table,
      seat,
      item,
      options.map((one) => ({
        text: nameOf(one.code) + ' (' + (one.uid ? '판' : '손') + ' · 비용 ' + one.worth + ')',
        tile: { card: one.code, owner: seat.id },
        effects: [
          { op: 'costDropOne', code: one.code, uid: one.uid },
          Object.assign({}, effect, { count: String(Math.max(0, need - one.worth)), none: [] }),
        ],
      })),
      '버릴 카드가 없어요.',
    );
  }

  /* 「3」이나 「방금 수」처럼 적힌 수. */
  function numberOf(table, seat, item, word) {
    return /^\d+$/.test(word) ? Number(word) : countOf(table, seat, item, word);
  }

  function effectMillWeak(table, seat, item, effect) {
    const count = effect.count === '약점까지' ? seat.deck.findIndex(isWeakness) + 1 : numberOf(table, seat, item, effect.count);
    const codes = seat.deck.splice(0, count);
    codes.forEach((code) => {
      if (isWeakness(code)) {
        seat.hand.push(code);
        revealWeakness(table, seat, code);
        noteDrawn(table, seat, code);
      } else {
        seat.discard.push(code);
      }
    });
    moveLog(table, seat.name + ': 덱 맨 위 ' + codes.length + '장을 버리고 그 가운데 약점은 뽑았어요.', '', { seat });
  }

  function effectLowTest(table, seat, item, effect) {
    const names = { 의지: 'willpower', 지식: 'intellect', 힘: 'combat', 민첩: 'agility' };
    const low = Math.min(...Object.values(names).map((key) => seatStat(seat, key)));
    askOne(
      table,
      seat,
      item,
      Object.keys(names)
        .filter((name) => seatStat(seat, names[name]) === low)
        .map((name) => ({ text: name + ' 판정', effects: MKH.auto.parseEffects('판정 ' + name + ' ' + effect.difficulty) })),
      '판정할 능력이 없어요.',
    );
  }

  Object.assign(CARD_EFFECTS, {
    digFoe: effectDigFoe,
    pileFoe: effectPileFoe,
    eachTest: effectEachTest,
    assetsHere: effectAssetsHere,
    sealBlood: effectSealBlood,
    freeBlood: effectFreeBlood,
    costDrop: effectCostDrop,
    costDropOne: (table, seat, item, effect) => {
      const at = effect.uid ? -1 : seat.hand.indexOf(effect.code);
      if (effect.uid) {
        leaveZone(table, seat, 'play', effect.uid);
      } else if (at >= 0) {
        dropFromHand(table, seat, at);
      }
    },
    millWeak: effectMillWeak,
    lowTest: effectLowTest,
    threatPick: (table, seat, item) =>
      askOne(
        table,
        seat,
        item,
        standingSeats(table).map((one) => ({ text: one.name, tile: { seat: one.id }, effects: [{ op: 'threatPut', to: one.id }] })),
        '놓을 조사자가 없어요.',
      ),
    threatPut: (table, seat, item, effect) => {
      const spot = cardSpot(table, item);
      if (spot) {
        LEAVE_SELF[spot.kind](table, spot);
        table.seats[effect.to].threat.push({ uid: nextUid(table), code: item.code, exhausted: false, tokens: 0 });
        moveLog(table, '「' + nameOf(item.code) + '」을(를) ' + table.seats[effect.to].name + '의 위협 영역에 놓았어요.', item.code);
      }
    },
    advanceNow: (table, seat, item, effect) => advance(table, effect.deck),
    selfClues: (table, seat, item, effect) => {
      const spot = tokenSpot(table, item);
      const count = spot ? spot.card.clues || 0 : 0;
      if (count) {
        spot.card.clues = 0;
        seat.clues += effect.mine ? count : 0;
        log(table, '「' + nameOf(item.code) + '」 위의 단서 ' + count + '개를 ' + (effect.mine ? seat.name + '이(가) 가져왔어요.' : '치웠어요.'));
      }
    },
    selfCluesUp: (table, seat, item, effect) => {
      const spot = tokenSpot(table, item);
      const count = effect.count * (effect.per ? Math.max(1, table.order.length) : 1);
      if (spot) {
        spot.card.clues = (spot.card.clues || 0) + count;
        autoLog(table, '「' + nameOf(item.code) + '」에 단서 ' + count + '개를 놓았어요.');
      }
    },
    clearDoom: (table) => {
      threadDecks(table).forEach((name) => (table[name].doom = 0));
      table.places.concat(table.enemies).forEach((one) => (one.doom = 0));
      zoneItems(table).forEach((one) => one.doom && (one.doom = 0));
      autoLog(table, '판의 파멸을 모두 치웠어요.');
    },
    selfTurn: (table, seat, item, effect) => {
      const spot = selfSpot(table, item);
      if (spot) {
        spot.card.exhausted = effect.how === '소진';
      }
    },
    seatFor: () => {},
  });

  function dropFromHand(table, seat, at) {
    const [code] = seat.hand.splice(at, 1);
    discardPileOf(table, seat, code).push(code);
    moveLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 버렸어요.', code, { seat });
  }

  /* ── 장소를 골라(가장 가까운 · 모든 …) 하는 일: 뒤의 일을 하는 동안 이 카드의 장소(item.place)가 그 장소다 ── */
  const PLACE_TESTS = {
    '이 카드 없는': (table, place, seat, item) => !(place.attach || []).some((one) => nameOf(one.code || one) === nameOf(item.code)),
    '단서 있는': (table, place) => place.clues > 0,
    '단서 없는': (table, place) => !place.clues,
    '조사자 있는': (table, place) => standingSeats(table).some((one) => one.at === place.uid),
    '조사자 없는': (table, place) => !standingSeats(table).some((one) => one.at === place.uid),
    '적 있는': (table, place) => table.enemies.some((enemy) => enemy.at === place.uid),
    '적 없는': (table, place) => !table.enemies.some((enemy) => enemy.at === place.uid),
    공개된: (table, place) => place.revealed,
    덮인: (table, place) => !place.revealed,
    '파멸 없는': (table, place) => !place.doom,
    '파멸 있는': (table, place) => (place.doom || 0) > 0,
    이어진: (table, place, seat, item) => {
      const here = hereOf(table, item) || (seat && placeOf(table, seat.at));
      return Boolean(here) && neighbors(table, here).includes(place);
    },
    '내 장소 빼고': (table, place, seat) => !seat || place.uid !== seat.at,
    '같은 줄 오른쪽': (table, place, seat) => sameRow(table, place, seat) > 0,
    '같은 줄 왼쪽': (table, place, seat) => sameRow(table, place, seat) < 0,
  };

  Object.assign(PLACE_TESTS, {
    '표시 있는': (table, place) => (place.marks || 0) > 0,
    '표시 없는': (table, place) => !place.marks,
    '열쇠 있는': (table, place) => (place.keys || []).length > 0,
    범람된: (table, place) => (place.flood || 0) > 0,
    /* 커튼콜 「공포가 있는 장소와 이어진」. */
    '표시 이어진': (table, place) => neighbors(table, place).some((other) => (other.marks || 0) > 0),
    '여기 빼고': (table, place, seat, item) => place !== hereOf(table, item),
    '은폐 있는': (table, place) => minisAt(table, place.uid).length > 0,
    '이어진 곳까지': (table, place, seat, item) => place === baseOf(table, seat, item) || PLACE_TESTS['이어진'](table, place, seat, item),
    '바로 아래': (table, place, seat, item) => gridStep(table, place, seat, item, 1, 0),
    '바로 위': (table, place, seat, item) => gridStep(table, place, seat, item, -1, 0),
    '옆 칸': (table, place, seat, item) => {
      const here = baseOf(table, seat, item);
      return Boolean(here) && Math.abs(place.row - here.row) + Math.abs(place.col - here.col) === 1;
    },
    '같은 열': (table, place, seat, item) => (baseOf(table, seat, item) || {}).col === place.col,
    '같은 줄': (table, place, seat, item) => (baseOf(table, seat, item) || {}).row === place.row,
  });

  Object.assign(PLACE_TESTS, {
    /* 조사자도 적도 없는 곳 — 이 적 자신은 세지 않는다(순찰하는 적이 이미 거기 있으면 머문다). */
    빈: (table, place, seat, item) => PLACE_TESTS['조사자 없는'](table, place) && !enemiesHere(table, place, item).length,
    '덜 범람된': (table, place) => (place.flood || 0) < 2,
    '범람 가능한': (table, place) => canFlood(place),
  });

  /* 이 카드 자신을 뺀, 그 장소의 적들. */
  function enemiesHere(table, place, item) {
    return table.enemies.filter((enemy) => enemy.at === place.uid && enemy.uid !== item.uid);
  }

  /* 그 장소의 자산: 장소에 놓인 것과 거기 선 조사자들의 플레이 영역. */
  function assetsHere(table, place) {
    const laid = (place.attach || []).map((one) => ({ code: one.code || one }));
    const held = standingSeats(table)
      .filter((one) => one.at === place.uid)
      .flatMap((one) => one.play);
    return laid.concat(held).filter((one) => (MKH.data.card(one.code) || {}).type_code === 'asset');
  }

  /* 「[적 특성 Cultist] 있는」의 대괄호 안: 무엇을(종류) 어떻게(특성 X · 카드 번호 · 정예 · 파멸 없음) 세는지. */
  const BRACKET_KINDS = {
    적: enemiesHere,
    자산: assetsHere,
    모두: (table, place, item) => enemiesHere(table, place, item).concat(assetsHere(table, place)),
    붙음: (table, place) => (place.attach || []).map((one) => ({ code: one.code || one })),
    카드: (table, place) => [place],
    탑승물: (table, place) => (table.vehicles || []).filter((one) => one.at === place.uid),
  };

  function bracketFits(card, what) {
    const [head, rest] = [what.split(' ')[0], what.slice(what.indexOf(' ') + 1)];
    const FITS = {
      '': () => true,
      특성: () => hasTrait(card, rest),
      정예: () => hasTrait(card, 'Elite'),
      파멸: () => !card.doom,
    };
    return FITS[head] ? FITS[head]() : (head === '카드' ? rest : what).split('|').includes(card.code);
  }

  function bracketCount(table, place, item, word) {
    const [, kind, what] = word.match(/^\[(\S+?)(?: ([^\]]+))?\]/);
    return BRACKET_KINDS[kind](table, place, item).filter((card) => bracketFits(card, what || '')).length;
  }

  function placeWordFits(table, place, seat, item, word) {
    if (!word.startsWith('[')) {
      return PLACE_TESTS[word](table, place, seat, item);
    }
    if (/\] (적은|많은)$/.test(word)) {
      return true;
    }
    const count = bracketCount(table, place, item, word);
    return word.endsWith('있는') ? count > 0 : count === 0;
  }

  /* 고르는 기준이 되는 장소: 이 카드의 장소, 없으면 내 장소. */
  function baseOf(table, seat, item) {
    return hereOf(table, item) || (seat && placeOf(table, seat.at));
  }

  function gridStep(table, place, seat, item, down, right) {
    const here = baseOf(table, seat, item);
    return Boolean(here) && place.row === here.row + down && place.col === here.col + right;
  }

  function sameRow(table, place, seat) {
    const here = seat && placeOf(table, seat.at);
    return here && here.row === place.row ? place.col - here.col : 0;
  }

  function placeFits(table, place, seat, item, effect) {
    return (
      (!effect.trait || effect.trait.split('|').some((trait) => hasTrait(place, trait))) &&
      (!effect.notTrait || !effect.notTrait.split('|').some((trait) => hasTrait(place, trait))) &&
      (!effect.codes.length || effect.codes.includes(place.code)) &&
      effect.words.every((word) => placeWordFits(table, place, seat, item, word))
    );
  }

  function nearestPlaces(table, seat, pool, far) {
    const here = seat && placeOf(table, seat.at);
    const map = here ? distancesFrom(table, [here]) : new Map();
    const reach = (place) => (map.has(place.uid) ? map.get(place.uid) : far ? -1 : Infinity);
    const best = (far ? Math.max : Math.min)(...pool.map(reach));
    return pool.filter((place) => reach(place) === best);
  }

  function topPlaces(pool, value, low) {
    const best = (low ? Math.min : Math.max)(...pool.map(value));
    return pool.filter((place) => value(place) === best);
  }

  function cartFacing(table) {
    const cart = (table.vehicles || []).find((one) => one.facing) || (table.vehicles || [])[0];
    const here = cart && placeOf(table, cart.at);
    const [row, col] = FACING_STEPS[(cart && cart.facing) || DEFAULT_FACING];
    return here ? table.places.filter((place) => place.row === here.row + row && place.col === here.col + col) : [];
  }

  /* 원으로 놓인 장소에서 내 장소의 맞은편 · 시계 반대 방향으로 돌아 처음 맞는 곳(공포의 사육제 「across from」 · 「counter-clockwise」). */
  function ringPick(table, seat, pool, back) {
    const round = MKH.auto.ring(table.places);
    const at = round.findIndex((place) => seat && place.uid === seat.at);
    if (at < 0) {
      return [];
    }
    if (!back) {
      return round.length % 2 ? [] : pool.filter((place) => place === round[(at + round.length / 2) % round.length]);
    }
    const walk = round.map((place, step) => round[(at - step + round.length) % round.length]);
    return walk.filter((place) => pool.includes(place)).slice(0, 1);
  }

  const PLACE_PICKS = {
    맞은편: (table, seat, pool) => ringPick(table, seat, pool, false),
    반시계: (table, seat, pool) => ringPick(table, seat, pool, true),
    '조사자 많은': (table, seat, pool) => topPlaces(pool, (place) => standingSeats(table).filter((one) => one.at === place.uid).length),
    '밑 카드 많은': (table, seat, pool) => topPlaces(pool, (place) => (place.under || []).length),
    '단서 많은': (table, seat, pool) => topPlaces(pool, (place) => place.clues || 0),
    '단서 적은': (table, seat, pool) => topPlaces(pool, (place) => place.clues || 0, true),
    '파멸 많은': (table, seat, pool) => topPlaces(pool, (place) => place.doom || 0),
    '장막 높은': (table, seat, pool) => topPlaces(pool, (place) => testDifficulty(table, 'investigate', place.uid)),
    '광차 앞': (table, seat, pool) => cartFacing(table).filter((place) => pool.includes(place)),
    '왼쪽 끝': (table, seat, pool) => topPlaces(pool, (place) => place.col, true),
    '오른쪽 끝': (table, seat, pool) => topPlaces(pool, (place) => place.col),
    '맨 위': (table, seat, pool) => topPlaces(pool, (place) => place.row, true),
    '맨 아래': (table, seat, pool) => topPlaces(pool, (place) => place.row),
    내: (table, seat, pool) => pool.filter((place) => Boolean(seat) && place.uid === seat.at),
    사건: (table, seat, pool) => pool.filter((place) => Boolean(table.event) && place.uid === table.event.place),
    가까운: (table, seat, pool) => nearestPlaces(table, seat, pool, false),
    먼: (table, seat, pool) => nearestPlaces(table, seat, pool, true),
    무작위: (table, seat, pool) => shuffle(pool.slice()).slice(0, 1),
    골라: (table, seat, pool) => pool,
  };

  /* 고르는 말 하나에 맞는 장소들 — 거르고, 「[…] 많은」으로 좁히고, 고르는 법(가까운 · 먼 …)으로 좁힌다. */
  function placesByRule(table, seat, item, rule) {
    const fits = table.places.filter((place) => placeFits(table, place, seat, item, rule));
    const pool = rule.words
      .filter((word) => /\] (많은|적은)$/.test(word))
      .reduce((left, word) => (left.length ? topPlaces(left, (place) => bracketCount(table, place, item, word), word.endsWith('적은')) : left), fits);
    return pool.length && PLACE_PICKS[rule.how] ? PLACE_PICKS[rule.how](table, seat, pool) : pool;
  }

  function placesByRules(table, seat, item, rules) {
    return rules.reduce((found, rule) => (found.length ? found : placesByRule(table, seat, item, rule)), []);
  }

  function effectOnPlaces(table, seat, item, effect) {
    const pool = placesByRule(table, seat, item, effect);
    if (!pool.length) {
      runEffects(table, seat, item, effect.none);
      return;
    }
    if (effect.how === '모든') {
      pool.forEach((place) => runEffects(table, seat, Object.assign({}, item, { place: place.uid }), effect.effects));
      return;
    }
    askOne(
      table,
      seat || seatList(table)[0],
      item,
      pool.map((place) => ({
        text: nameOf(place.code),
        tile: { place: place.uid },
        effects: [{ op: 'atPlace', place: place.uid, uid: item.uid || '', shown: item.shown, effects: effect.effects }],
      })),
      '맞는 장소가 없어요.',
    );
  }

  /* 고른 장소에 하는 일. */
  function thatPlace(run) {
    return (table, seat, item, effect) => {
      const place = placeOf(table, item.place);
      if (place) {
        run(table, seat, place, effect, item);
      }
    };
  }

  const THAT_PLACE = {
    공개: (table, place) => place.revealed || toggleReveal(table, place),
    덮기: (table, place) => {
      place.revealed = false;
      place.clues = 0;
    },
    뒤집기: (table, place) => flipPlace(table, place.uid),
  };

  Object.assign(CARD_EFFECTS, {
    onPlaces: effectOnPlaces,
    atPlace: (table, seat, item, effect) =>
      runEffects(table, seat, Object.assign({}, item, { uid: effect.uid, shown: effect.shown, place: effect.place }), effect.effects),
    selfToPlace: thatPlace((table, seat, place, effect, item) => {
      const spot = cardSpot(table, { code: item.code, uid: item.uid, shown: item.shown });
      const kept = spot && spot.card ? { tokens: spot.card.tokens || 0, doom: spot.card.doom || 0 } : {};
      if (spot) {
        LEAVE_SELF[spot.kind](table, spot);
      }
      place.attach = (place.attach || []).concat(Object.assign({ code: item.code }, kept));
      moveLog(table, '「' + nameOf(item.code) + '」을(를) 「' + nameOf(place.code) + '」에 붙였어요.', item.code, { place });
    }),
    goPlace: thatPlace((table, seat, place) => walkSeat(table, seat, place.uid)),
    thatPlace: thatPlace((table, seat, place, effect) => {
      if (THAT_PLACE[effect.how]) {
        THAT_PLACE[effect.how](table, place);
        log(table, '「' + nameOf(place.code) + '」 — ' + effect.how + '.');
      } else {
        effectPlaceGoes(table, seat, { code: place.code, place: place.uid }, effect);
      }
    }),
    thatClues: thatPlace((table, seat, place, effect) => {
      const by = effect.by * (effect.per ? Math.max(1, table.order.length) : 1);
      place.clues = effect.by ? Math.max(0, (place.clues || 0) + by) : 0;
      autoLog(table, '「' + nameOf(place.code) + '」 — 단서 ' + place.clues + '개.');
    }),
    thatMarks: thatPlace((table, seat, place, effect) => {
      place.marks = Math.max(0, (place.marks || 0) + effect.by);
      autoLog(table, '「' + nameOf(place.code) + '」 — 표시 토큰 ' + place.marks + '개.');
    }),
  });

  /* ── 덱 · 손 · 자산 ── */
  function isStoryAsset(code) {
    const card = MKH.data.card(code) || {};
    return Boolean(card.encounter_code) || card.faction_code === 'mythos';
  }

  function effectAssetToDeck(table, seat, item, effect) {
    const pool = assetsOf(seat, { traits: [] }).filter((asset) => !isStoryAsset(asset.code) && !isPermanent(asset.code));
    if (!pool.length) {
      runEffects(table, seat, item, effect.none);
      return;
    }
    askOne(
      table,
      seat,
      item,
      pool.map((asset) => ({
        text: '「' + nameOf(asset.code) + '」',
        tile: { card: asset.code, owner: seat.id },
        effects: [{ op: 'assetToDeckAt', uid: asset.uid, wounds: effect.wounds, mill: effect.mill }],
      })),
      '고를 자산이 없어요.',
    );
  }

  function effectAssetToDeckAt(table, seat, item, effect) {
    const asset = liftZoneItem(table, seat, 'play', effect.uid);
    if (!asset) {
      return;
    }
    table.bag.push(...(asset.sealed || []));
    shedAttached(table, asset);
    seat.deck = shuffle(seat.deck.concat(asset.code));
    moveLog(table, seat.name + ': 「' + nameOf(asset.code) + '」을(를) 덱에 섞었어요.', asset.code, { seat });
    if (effect.wounds) {
      seat.damage += asset.damage || 0;
      seat.horror += asset.horror || 0;
    }
    if (effect.mill) {
      const dropped = seat.deck.splice(0, 3);
      seat.discard.push(...dropped);
      moveLog(table, seat.name + ': 덱 맨 위 ' + dropped.length + '장을 버렸어요.', dropped[0] || '', { seat });
      if (dropped.some((code) => nameOf(code) === nameOf(asset.code))) {
        seat.horror += 2;
        autoLog(table, seat.name + ': 섞은 자산이 버려져 공포 2.');
      }
    }
  }

  function effectTwinDrop(table, seat, item, effect) {
    const dropped = seat.deck.splice(0, effect.count);
    const names = new Set(dropped.map(nameOf));
    const twins = seat.hand.filter((code) => names.has(nameOf(code)));
    seat.hand = seat.hand.filter((code) => !twins.includes(code));
    seat.discard.push(...twins, ...dropped.filter((code) => !isWeakness(code)));
    seat.actions = Math.max(0, seat.actions - twins.length);
    seat.deck = shuffle(seat.deck.concat(dropped.filter(isWeakness)));
    log(
      table,
      seat.name +
        ': 덱 맨 위 ' +
        dropped.length +
        '장을 버리고, 손에서 같은 이름 ' +
        twins.length +
        '장을 버려 행동 ' +
        twins.length +
        '을 잃었어요.',
    );
  }

  /* 펼 때 고른 「시점」(1일 낮 · 2일 밤 …)이 있으면 그대로, 없으면 고르게. */
  function effectByTime(table, seat, item, effect) {
    const when = String((table.answers || {}).시점 || '');
    if (when) {
      runEffects(table, seat, item, when.includes('밤') ? effect.night : effect.day);
      return;
    }
    askOne(
      table,
      seat,
      item,
      [
        { text: '낮', effects: effect.day },
        { text: '밤', effects: effect.night },
      ],
      '',
    );
  }

  function effectDearDoom(table, seat, item, effect) {
    const cost = (asset) => Number((MKH.data.card(asset.code) || {}).cost) || 0;
    const pool = assetsOf(seat, { traits: [] });
    const best = Math.max(-1, ...pool.map(cost));
    const dear = pool.filter((asset) => cost(asset) === best);
    if (!dear.length) {
      runEffects(table, seat, item, effect.none);
      return;
    }
    askOne(
      table,
      seat,
      item,
      dear.map((asset) => ({
        text: '「' + nameOf(asset.code) + '」',
        tile: { card: asset.code, owner: seat.id },
        effects: [{ op: 'onAsset', owner: seat.id, uid: asset.uid, effects: MKH.auto.parseEffects('고른 자산 파멸 +' + effect.count) }],
      })),
      '',
    );
  }

  const ASSET_WORDS = {
    '이야기 빼고': (table, seat, asset) => !isStoryAsset(asset.code),
    '이 카드 없는': (table, seat, asset, item) => !(asset.attached || []).some((one) => nameOf(one.code) === nameOf(item.code)),
    준비된: (table, seat, asset) => !asset.exhausted,
    '체력 있는': (table, seat, asset) => cardHurtMax(asset, 'damage') > 0,
    '정신력 있는': (table, seat, asset) => cardHurtMax(asset, 'horror') > 0,
  };

  function myAssetPool(table, seat, item, effect) {
    const cost = (asset) => Number((MKH.data.card(asset.code) || {}).cost) || 0;
    const words = effect.words.filter((word) => word !== '비싼');
    const pool = assetsOf(seat, { traits: effect.trait ? effect.trait.split('|') : [] }).filter(
      (asset) =>
        !isPermanent(asset.code) &&
        !isWeakness(asset.code) &&
        (!effect.codes.length || effect.codes.includes(asset.code)) &&
        words.every((word) => ASSET_WORDS[word](table, seat, asset, item)),
    );
    const best = effect.words.includes('비싼') ? Math.max(-1, ...pool.map(cost)) : -1;
    return pool.filter((asset) => best < 0 || cost(asset) === best);
  }

  function effectMyAssetPick(table, seat, item, effect) {
    const options = myAssetPool(table, seat, item, effect);
    if (!options.length) {
      runEffects(table, seat, item, effect.none);
      return;
    }
    askOne(
      table,
      seat,
      item,
      options.map((asset) => ({
        text: '「' + nameOf(asset.code) + '」',
        tile: { card: asset.code, owner: seat.id },
        effects: [{ op: 'onAsset', owner: seat.id, uid: asset.uid, effects: effect.effects }],
      })),
      '고를 자산이 없어요.',
    );
  }

  /* 조우 덱을 그런 카드가 나올 때까지 버리고 뽑는다. */
  function digFits(code, effect) {
    const type = (MKH.data.card(code) || {}).type_code;
    return (
      { 장소: type === 'location', 적: type === 'enemy', 재앙: type === 'treachery' }[effect.what] ||
      (effect.trait && traitsFit(code, effect.trait.split('|'))) ||
      effect.codes.includes(code)
    );
  }

  function effectDigUntil(table, seat, item, effect) {
    const at = table.enc.deck.findIndex((code) => digFits(code, effect));
    const dropped = table.enc.deck.splice(0, at < 0 ? table.enc.deck.length : at);
    const goesBack = (code) => effect.placesBack && (MKH.data.card(code) || {}).type_code === 'location';
    table.enc.discard.push(...dropped.filter((code) => !goesBack(code)));
    log(table, '조우 덱 맨 위에서 ' + dropped.length + '장을 버렸어요' + (at < 0 ? ' — 맞는 카드가 없었어요.' : '.'));
    if (at >= 0 && effect.draw && seat) {
      drawEncounter(table, seat, true);
    } else if (at >= 0) {
      table.enc.discard.push(table.enc.deck.shift());
    }
    if (dropped.some(goesBack)) {
      table.enc.deck = shuffle(table.enc.deck.concat(dropped.filter(goesBack)));
    }
  }

  function dropCopy(table, place, code) {
    place.attach = (place.attach || []).filter((one) => (one.code || one) !== code);
  }

  function effectDropCopies(table, seat, item) {
    const count = copiesOnBoard(table, [item.code]);
    table.places.forEach((place) => dropCopy(table, place, item.code));
    table.agendaSide = (table.agendaSide || []).filter((one) => one.code !== item.code);
    seatList(table).forEach((one) => (one.threat = one.threat.filter((card) => card.code !== item.code)));
    [threadDecks(table).map((name) => table[name]), table.enemies]
      .flat()
      .filter((one) => (one.attached || []).some((card) => card.code === item.code))
      .forEach((one) => (one.attached = one.attached.filter((card) => card.code !== item.code)));
    table.enc.discard.push(...Array.from({ length: count }, () => item.code));
    moveLog(table, '판의 「' + nameOf(item.code) + '」 ' + count + '장을 모두 버렸어요.', item.code);
  }

  function effectWallAround(table, seat, item, effect) {
    const here = placeOf(table, item.place) || placeOf(table, seat.at);
    const open = here ? neighbors(table, here).filter((place) => !barrierBetween(table, here.uid, place.uid)) : [];
    open.forEach((place) => setBarrier(table, here.uid, place.uid, 1));
    if (!open.length) {
      runEffects(table, seat, item, effect.none);
    }
  }

  function counterOf(table, name) {
    const plain = (text) => String(text).replace(/_/g, ' ');
    return (table.counters || []).find((one) => plain(one.name) === plain(name));
  }

  /* 「그 행동을 할 수 없다」: 탁자에 적어 두고 이동 · 자원 · 뽑기 행동은 막는다. 나머지는 알린다(손으로 하는 길은 남긴다). */
  function effectBanAct(table, seat, item, effect) {
    (effect.all ? standingSeats(table) : [seat]).forEach((one) => {
      one.bans = (one.bans || []).concat(effect.acts.map((act) => ({ act, until: effect.until, code: item.code })));
      log(
        table,
        one.name +
          ': ' +
          (effect.until === '라운드' ? '이번 라운드' : '이번 차례') +
          '에 ' +
          effect.acts.join(' · ') +
          ' 행동을 못 해요(「' +
          nameOf(item.code) +
          '」).',
      );
    });
  }

  function banOf(seat, act) {
    return ((seat && seat.bans) || []).concat(seat ? heldRules(seat) : []).find((one) => one.act === act || one.blocks === act + ' 막기');
  }

  function actBanned(table, seat, act) {
    const ban = autoOn(table) && (banOf(seat, act) || ruleBan(table, seat, act));
    if (ban) {
      log(table, '알림 — ' + seat.name + ': 「' + nameOf(ban.code) + '」 때문에 ' + act + ' 행동을 할 수 없어요.');
    }
    return Boolean(ban);
  }

  function warnBanned(table, seat, label) {
    const ban =
      ((seat && seat.bans) || []).find((one) => label.includes(one.act)) ||
      ['조사', '전투', '회피'].filter((act) => label.includes(act)).reduce((found, act) => found || ruleBan(table, seat, act), null);
    if (ban) {
      log(
        table,
        '알림 — ' + seat.name + ': 「' + nameOf(ban.code) + '」 때문에 ' + ban.act + ' 행동을 할 수 없어요. 행동으로 연 판정이면 되돌려 주세요.',
      );
    }
  }

  function dropBans(seat, until) {
    if (seat.bans) {
      seat.bans = seat.bans.filter((one) => one.until !== until);
    }
  }

  Object.assign(CARD_EFFECTS, {
    purgeWeak: (table, seat, item, effect) => {
      const top = seat.deck.splice(0, effect.count);
      log(table, seat.name + ': 덱 위 ' + top.length + '장을 게임에서 빼요(약점은 뽑아요).');
      top.filter(isWeakness).forEach((code) => {
        seat.deck.unshift(code);
        drawCard(table, seat, false);
      });
    },
    failNow: (table) => {
      if (table.test) {
        table.test.autoFail = true;
        log(table, table.seats[table.test.seat].name + ': 이 판정은 자동 실패예요.');
      }
    },
    handAll: (table, seat) => CARD_EFFECTS.handClear(table, seat),
    needMyTurn: () => {},
    lowTwoTest: (table, seat, item, effect) => {
      const names = Object.entries({ 의지: 'willpower', 지식: 'intellect', 힘: 'combat', 민첩: 'agility' }).sort(
        (one, two) => seatStat(seat, one[1]) - seatStat(seat, two[1]),
      );
      runEffects(table, seat, item, MKH.auto.parseEffects('판정 ' + names[0][0] + '+' + names[1][0] + ' ' + effect.difficulty));
    },
    pickedClueLess: picked((table, seat, enemy, effect) => (enemy.clues = Math.max(0, (enemy.clues || 0) - effect.count))),
    pickedHunt: picked((table, seat, enemy) => {
      hunterMoves(
        table,
        enemy,
        spotsOfSeats(table).map((place) => place.uid),
      );
      engageIfAlone(table, enemy, seat);
    }),
    pickedAside: picked((table, seat, enemy) => moveCard(table, { from: 'enemy', uid: enemy.uid }, 'aside')),
    pickedHere: picked((table, seat, enemy, effect, item) => {
      const here = hereOf(table, item);
      if (here && enemy.at !== here.uid) {
        enemy.at = here.uid;
        log(table, '「' + nameOf(enemy.code) + '」 → 「' + nameOf(here.code) + '」.');
        engageIfAlone(table, enemy, seat);
      }
    }),
    myAssetsTake: (table, seat, item, effect) =>
      assetsOf(seat, { traits: effect.trait ? effect.trait.split('|') : [] })
        .filter((asset) => cardHurtMax(asset, effect.take) > 0)
        .forEach((asset) => hurtAsset(table, seat, asset, { take: effect.take, by: effect.count })),
    dropMany: (table, seat, item, effect) => {
      const count = Math.min(seat.hand.length, numberOf(table, seat, item, effect.count));
      if (count > 0) {
        runEffects(table, seat, item, MKH.auto.parseEffects('손 ' + count + '장 골라 버리기'));
      }
    },
    assetToDeck: effectAssetToDeck,
    assetToDeckAt: effectAssetToDeckAt,
    twinDrop: effectTwinDrop,
    typeDrop: (table, seat, item, effect) => {
      const gone = seat.hand.filter((code) => (MKH.data.card(code) || {}).type_code === effect.type);
      seat.hand = seat.hand.filter((code) => !gone.includes(code));
      gone.forEach((code) => discardPileOf(table, seat, code).push(code));
      moveLog(table, seat.name + ': 손에서 ' + gone.length + '장을 버렸어요.', gone[0] || '', { seat });
    },
    eachRider: (table, seat, item, effect) => {
      const ride = vehicleOf(table, seat);
      (ride ? ride.riders : []).map((id) => table.seats[id]).forEach((one) => one && runEffects(table, one, item, effect.effects));
    },
    byTime: effectByTime,
    dearDoom: effectDearDoom,
    counterBy: (table, seat, item, effect) => {
      const counter = counterOf(table, effect.name) || { name: effect.name, value: 0, manual: true };
      if (!counterOf(table, effect.name)) {
        table.counters = (table.counters || []).concat(counter);
      }
      counter.value += effect.by;
      autoLog(table, '수치 「' + effect.name.replace(/_/g, ' ') + '」 → ' + counter.value + '.');
    },
    mixDiscard: (table) => {
      table.enc.deck = shuffle(table.enc.deck.concat(table.enc.discard.splice(0)));
      log(table, '조우 버린 더미를 조우 덱에 섞었어요.');
    },
    pileDraw: (table, seat, item, effect) => {
      if (!pileCard(table, seat, effect.name, effect.bottom)) {
        log(table, '알림 — 시나리오 더미 「' + effect.name.replace(/_/g, ' ') + '」이(가) 비었어요. 카드대로 해 주세요.');
      }
    },
    banAct: effectBanAct,
    myAssetPick: effectMyAssetPick,
    selfToAsset: (table, seat, item) => {
      const at = table.pickedAsset;
      const asset = at && zoneItem(table.seats[at.owner], 'play', at.uid);
      const spot = cardSpot(table, item);
      if (asset) {
        if (spot) {
          LEAVE_SELF[spot.kind](table, spot);
        }
        asset.attached = (asset.attached || []).concat({ code: item.code, owner: attachOwner(item.code, at.owner) });
        moveLog(table, '「' + nameOf(item.code) + '」을(를) 「' + nameOf(asset.code) + '」에 붙였어요.', item.code, { seat });
      }
    },
    digUntil: effectDigUntil,
    dropCopies: effectDropCopies,
    wallAround: effectWallAround,
    thenTest: (table, seat, item, effect) => {
      queueTest(table, seat, item, effect.effects);
      nextQueuedTest(table);
    },
    bagMany: (table, seat, item, effect) => {
      const count = numberOf(table, seat, item, effect.count);
      Array.from({ length: count }).forEach(() => runEffects(table, seat, item, MKH.auto.parseEffects('주머니 +' + effect.token)));
    },
    handClear: (table, seat) => {
      const gone = seat.hand.filter((code) => !isWeakness(code));
      seat.hand = seat.hand.filter(isWeakness);
      gone.forEach((code) => discardPileOf(table, seat, code).push(code));
      moveLog(table, seat.name + ': 손에서 약점이 아닌 카드 ' + gone.length + '장을 모두 버렸어요.', gone[0] || '', { seat });
    },
    moveRow: (table, seat, item, effect) => {
      const here = placeOf(table, seat.at);
      const next = here && table.places.find((place) => place.col === here.col && place.row === here.row + effect.by);
      if (next) {
        walkSeat(table, seat, next.uid);
      } else {
        log(table, '알림 — 「' + nameOf(item.code) + '」: 바로 ' + (effect.by > 0 ? '아래' : '위') + ' 칸에 장소가 없어요.');
      }
    },
    sumTest: (table, seat, item, effect) => {
      runEffects(table, seat, item, MKH.auto.parseEffects('판정 ' + effect.skill + ' ' + effect.difficulty));
      const more = effect.others.reduce((sum, skill) => sum + seatStat(seat, skill), 0);
      table.test.mod += more;
      log(table, seat.name + ': 여러 능력을 더해 판정해요(보정 +' + more + ').');
    },
    hauntThat: (table, seat, item) => hauntsAt(table, seat, hereOf(table, item) || placeOf(table, seat.at)),
    decideTimes: (table, seat, item, effect) => {
      const left = numberOf(table, seat, item, effect.count);
      if (left > 0) {
        pushDecide(table, seat, item, { options: effect.options, left, again: true });
        log(table, '알림 — 「' + nameOf(item.code) + '」: ' + seat.name + '이(가) ' + left + '번 골라요. 판 위 띠의 「결정」.');
      }
    },
  });

  /* 뒤의 일을 받을 조사자: 대표 조사자 · 이 적(이 장소)에서 가장 가까운 조사자(여럿이면 먼저 앉은 사람으로 정하고 알린다). */
  SEAT_SWITCHES.seatFor = (table, seat, item, effect) => {
    if (effect.who === '대표') {
      return standingSeats(table)[0];
    }
    if (effect.who === '운전자인') {
      const ride = vehicleOf(table, seat);
      return ride && table.seats[ride.driver || ride.riders[0]];
    }
    if (effect.who === '교전한') {
      const foe = selfHost(table, item);
      return foe && table.seats[foe.engaged];
    }
    if (effect.who.endsWith('많은')) {
      return richestSeat(table, item, effect.who.split(' ')[0]);
    }
    const here = hereOf(table, item);
    const far = here ? distancesFrom(table, [here]) : new Map();
    const reach = (one) => (far.has(one.at) ? far.get(one.at) : Infinity);
    const best = Math.min(...standingSeats(table).map(reach));
    const near = standingSeats(table).filter((one) => reach(one) === best);
    if (near.length > 1) {
      log(
        table,
        '알림 — 「' + nameOf(item.code) + '」: 가장 가까운 조사자가 여럿이라 ' + near[0].name + '(으)로 했어요. 다르게 하려면 되돌리고 손으로.',
      );
    }
    return near[0];
  };

  /* ── 사건 · 이 카드를 묻는 조건 ── */
  const eventOf = (table) => table.event || {};
  const eventCodes = (table) => eventOf(table).codes || [];
  const CARD_TYPES = { 자산: 'asset', 사건: 'event', 기술: 'skill', 재앙: 'treachery', 적: 'enemy' };

  /* 「라운드 1회」: 그 카드의 표시를 적어 두고, 이미 있으면 안 맞는다. 라운드 · 단계 · 차례가 바뀌면 표시가 달라져 저절로 풀린다. */
  const ONCE_STAMPS = {
    게임: () => 'g',
    라운드: (table) => 'r' + table.round,
    단계: (table) => 'r' + table.round + 'p' + table.phase,
    차례: (table) => 'r' + table.round + 't' + (table.active || ''),
  };

  function onceInTest(test, key) {
    if (!test || (test.once || []).includes(key)) {
      return false;
    }
    test.once = (test.once || []).concat(key);
    return true;
  }

  function onceIn(table, seat, cond, item) {
    const key = item.code + '/' + (item.uid || item.place || item.host || '');
    if (cond.span === '판정') {
      return onceInTest(table.test, key);
    }
    const stamp = ONCE_STAMPS[cond.span](table);
    const used = table.onceUsed || {};
    if (used[key] === stamp) {
      return false;
    }
    table.onceUsed = Object.assign({}, used, { [key]: stamp });
    return true;
  }

  const SELF_FOE_IS = {
    준비됨: (enemy) => !enemy.exhausted,
    소진됨: (enemy) => enemy.exhausted,
    교전함: (enemy) => Boolean(enemy.engaged),
    '교전 안 함': (enemy) => !enemy.engaged,
    '나와 교전': (enemy, seat) => Boolean(seat) && enemy.engaged === seat.id,
  };
  const SELF_COUNTS = { 단서: 'clues', 자원: 'tokens', 파멸: 'doom', 피해: 'damage', 공포: 'horror' };

  function selfCountOf(table, item, what) {
    const card = (tokenSpot(table, item) || { card: item }).card;
    return (card[SELF_COUNTS[what]] || 0) + (what === '자원' ? card.res || 0 : 0);
  }

  function movedSide(table) {
    const [from, to] = [placeOf(table, eventOf(table).from), placeOf(table, eventOf(table).to)];
    if (!from || !to) {
      return '';
    }
    const rows = Math.sign(from.row - to.row);
    return rows ? (rows < 0 ? '위' : '아래') : from.col < to.col ? '왼쪽' : '오른쪽';
  }

  const nowTest = (table) => table.test || eventOf(table).test || table.lastTest || {};

  NEEDS.needMyTurn = (table, card, effect, seat) => table.active === seat.id && !seat.done;
  NEED_WORDS.needMyTurn = '내 차례에만 써요';

  function floodFits(level, flood) {
    return { 범람됨: flood > 0, '일부 범람': flood === 1, '완전 범람': flood >= 2 }[level];
  }

  /* 판정이 얼마나 갈렸나(이겼으면 넘긴 수, 졌으면 모자란 수): 일어난 일에 적힌 것 → 지금 닫는 판정 → 뒤의 일에 적어 둔 것 → 강제 동안 적어 둔 것. */
  function gapNow(table, item) {
    const told = eventOf(table).margin;
    if (told !== undefined) {
      return Math.abs(told);
    }
    if (table.test && testResult(table)) {
      return testResult(table).success ? testMargin(table, testResult(table)) : shortfall(table);
    }
    return Math.abs((item || {}).margin !== undefined ? item.margin : table.lastMargin || 0);
  }

  Object.assign(IF_CHECKS, {
    onceIn,
    parleyTest: (table) => Boolean(nowTest(table).parley),
    didTurn: (table, seat, cond) => Boolean(seat) && cond.what.some((what) => (seat.did || []).includes(what)),
    eventCount: (table, seat, cond) => (eventOf(table).count || 0) >= cond.count,
    eventCard: (table, seat, cond) =>
      eventCodes(table).some((code) =>
        cond.type.startsWith('약점') ? isWeakness(code) === (cond.type === '약점') : (MKH.data.card(code) || {}).type_code === CARD_TYPES[cond.type],
      ),
    eventCardTrait: (table, seat, cond) => eventCodes(table).some((code) => traitsFit(code, cond.traits)),
    foeTrait: (table, seat, cond) => traitsFit(eventFoeCode(table), cond.traits),
    foeCode: (table, seat, cond) => cond.codes.includes(eventFoeCode(table)),
    foeWeak: (table) => isWeakness(eventFoeCode(table)),
    selfFoe: (table, seat, cond, item) => Boolean(selfHost(table, item)) && SELF_FOE_IS[cond.how](selfHost(table, item), seat),
    selfHurtAt: (table, seat, cond, item) =>
      Boolean(selfHost(table, item)) && selfHost(table, item).damage >= cond.count * (cond.per ? Math.max(1, table.order.length) : 1),
    cardHereWho: (table, seat, cond, item) => {
      const here = hereOf(table, item);
      const pool = cond.who === '적' ? table.enemies : standingSeats(table);
      return Boolean(here) && pool.some((one) => one.at === here.uid);
    },
    cardHereTrait: (table, seat, cond, item) => Boolean(hereOf(table, item)) && hasTrait(hereOf(table, item), cond.trait),
    cardHereClues: (table, seat, cond, item) => Boolean((hereOf(table, item) || {}).clues),
    cardHereFlood: (table, seat, cond, item) => floodFits(cond.level, (hereOf(table, item) || {}).flood || 0),
    foeWears: (table, seat, cond, item) => ((selfHost(table, item) || {}).attached || []).some((one) => cond.codes.includes(one.code)),
    countAbove: (table, seat, cond, item) => (countOf(table, seat, item, cond.word) || 0) > cond.count,
    cardHereWears: (table, seat, cond, item) => ((hereOf(table, item) || {}).attach || []).some((one) => cond.codes.includes(one.code || one)),
    cardHereCode: (table, seat, cond, item) => Boolean(hereOf(table, item)) && cond.codes.includes(hereOf(table, item).code),
    selfTokenAt: (table, seat, cond, item) => {
      const need = cond.count * (cond.per ? Math.max(1, table.order.length) : 1) + cond.more;
      const has = selfCountOf(table, item, cond.what);
      return cond.want ? has >= need : has > need;
    },
    poisoned: (table, seat) => Boolean(seat) && seat.threat.some((one) => hasTraitCode(one.code, 'Poison')),
    testSkill: (table, seat, cond) => cond.skills.includes(nowTest(table).skill),
    testOnSelf: (table, seat, cond, item) => {
      const spot = selfSpot(table, item);
      const uid = spot && (spot.kind === 'attached' ? spot.place.uid : spot.card.uid);
      return Boolean(uid) && nowTest(table).target === uid;
    },
    testCardTrait: (table, seat, cond) => Boolean(nowTest(table).source) && traitsFit(nowTest(table).source, cond.traits),
    marginAt: (table, seat, cond, item) => {
      const margin = gapNow(table, item);
      return cond.below ? margin <= cond.count : margin >= cond.count;
    },
    testTokens: (table, seat, cond) =>
      (eventOf(table).tokens || (table.test ? table.drawn : (table.lastTest || {}).tokens) || []).some((token) => tokenIn(cond.tokens, token)),
    onBoard: (table, seat, cond) =>
      table.places.concat(table.enemies, zoneItems(table), table.agendaSide || []).some((one) => cond.codes.includes(one.code)) ||
      threadsNow(table).some((code) => cond.codes.includes(code)) ||
      table.places.some((place) => (place.attach || []).some((one) => cond.codes.includes(one.code || one))),
    inVictory: (table, seat, cond) => table.victory.some((code) => cond.codes.includes(code)),
    inAside: (table, seat, cond) => table.aside.some((code) => cond.codes.includes(code)),
    actStage: (table, seat, cond) => cond.stages.includes((MKH.data.card(table.act.codes[table.act.at]) || {}).stage),
    phaseIs: (table, seat, cond) => PHASES[table.phase] === cond.phase,
    deckOut: (table, seat) => Boolean(seat) && !seat.deck.length,
    meHere: (table, seat, cond, item) => Boolean(seat && hereOf(table, item)) && seat.at === hereOf(table, item).uid,
    headcount: (table, seat, cond) => {
      const count = table.order.length;
      return cond.how === '이상' ? count >= cond.count : cond.how === '이하' ? count <= cond.count : count === cond.count;
    },
    movedFrom: (table, seat, cond) => (cond.side === '옆' ? ['왼쪽', '오른쪽'].includes(movedSide(table)) : movedSide(table) === cond.side),
    movedFromTrait: (table, seat, cond) => Boolean(placeOf(table, eventOf(table).from)) && hasTrait(placeOf(table, eventOf(table).from), cond.trait),
    movedFromCode: (table, seat, cond) => cond.codes.includes((placeOf(table, eventOf(table).from) || {}).code),
    traitFoeHere: (table, seat, cond, item) => {
      const here = hereOf(table, item);
      return Boolean(here) && table.enemies.some((enemy) => enemy.at === here.uid && hasTraitCode(enemy.code, cond.trait));
    },
    bloodAt: (table, seat, cond) => (seat.blood || 0) >= cond.count,
    traitDoom: (table, seat, cond) => table.enemies.some((enemy) => enemy.doom && traitsFit(enemy.code, cond.trait.split('|'))),
    traitFoeClue: (table, seat, cond) =>
      table.enemies.some((enemy) => traitsFit(enemy.code, cond.trait.split('|')) && (placeOf(table, enemy.at) || {}).clues > 0),
    canFloodHere: (table, seat, cond, item) => Boolean(hereOf(table, item)) && canFlood(hereOf(table, item)),
    myFlood: (table, seat) => Boolean(seat) && ((placeOf(table, seat.at) || {}).flood || 0) > 0,
    keyHere: (table, seat) => Boolean(seat) && ((placeOf(table, seat.at) || {}).keys || []).length > 0,
    pickedHurt: (table) => Boolean(targetEnemy(table)) && targetEnemy(table).damage > 0,
    pickedReady: (table) => Boolean(targetEnemy(table)) && !targetEnemy(table).exhausted,
    pickedHere: (table, seat) => Boolean(seat && targetEnemy(table)) && targetEnemy(table).at === seat.at,
    pickedHeld: (table, seat, cond) =>
      Boolean(targetEnemy(table)) && (cond.me ? targetEnemy(table).engaged === seat.id : Boolean(targetEnemy(table).engaged)),
    pickedAt: (table, seat, cond) => Boolean(targetEnemy(table)) && cond.codes.includes((placeOf(table, targetEnemy(table).at) || {}).code),
    pursuitHas: (table, seat, cond) => (table.pursuit || []).some((enemy) => hasTraitCode(enemy.code, cond.trait)),
    threatHas: (table, seat, cond) => Boolean(seat) && seat.threat.some((one) => cond.codes.includes(one.code)),
    deckHas: (table, seat, cond) => Boolean(seat) && seat.deck.some((code) => cond.codes.includes(code)),
    myKey: (table, seat, cond) => Boolean(seat) && (seat.keys || []).includes(cond.key),
    seatNearFoe: (table, seat, cond) => standingSeats(table).some((one) => nearFoeWord(table, one, cond.word)),
    counterAt: (table, seat, cond) => (counterOf(table, cond.name) || { value: 0 }).value >= cond.count,
    placeIs: (table, seat, cond) => table.places.some((place) => (cond.trait ? hasTrait(place, cond.trait) : cond.codes.includes(place.code))),
    pileHasFoe: (table, seat, cond) => table.enc.discard.some((code) => isFoeCode(code, cond.trait)),
    levelIs: (table, seat, cond) => (DIFFICULTIES.find(([key]) => key === table.difficulty) || [])[1] === cond.level,
    myAsset: (table, seat, cond) => Boolean(seat) && seat.play.some((one) => hasTraitCode(one.code, cond.trait)),
  });

  /* 사건의 적 카드(쓰러진 뒤라 판에 없을 수 있다). */
  function eventFoeCode(table) {
    const enemy = targetEnemy(table);
    return enemy ? enemy.code : eventOf(table).foe || '';
  }

  /* 그 특성(카드 번호)의 적과 같은 장소인 조사자. */
  function nearFoeWord(table, seat, word) {
    const words = word.split('|');
    return table.enemies.some((enemy) => enemy.at && enemy.at === seat.at && (words.includes(enemy.code) || traitsFit(enemy.code, words)));
  }

  /* 셈: 「방금 수」 = 받은 피해 · 뽑은 장수처럼 그 사건의 수. */
  Object.assign(COUNT_OF, {
    '방금 수': (table) => eventOf(table).count || 0,
    '방금 비용': (table) => Math.max(0, Number((MKH.data.card(eventCodes(table)[0]) || {}).cost) || 0),
    '이 카드 단서': (table, seat, item) => selfCountOf(table, item, '단서'),
    '이 카드 피해': (table, seat, item) => selfCountOf(table, item, '피해'),
    '봉인한 피': (table, seat) => seat.blood || 0,
    '소진된 자산': (table, seat) => seat.play.filter((one) => one.exhausted).length,
  });

  TAILED_COUNTS.push(
    [
      /^(.+) 최대 (\d+)$/,
      (table, seat, found, item) => {
        const count = countOf(table, seat, item, found[1]);
        return count === null ? null : Math.min(count, Number(found[2]));
      },
    ],
    [
      /^(.+) (\d+)마다$/,
      (table, seat, found, item) => {
        const count = countOf(table, seat, item, found[1]);
        return count === null ? null : Math.floor(count / Number(found[2]));
      },
    ],
    [/^수치 (\S+)$/, (table, seat, found) => (counterOf(table, found[1]) ? counterOf(table, found[1]).value : null)],
    [/^특성 적 (\S+)$/, (table, seat, found) => table.enemies.filter((enemy) => traitsFit(enemy.code, found[1].split('|'))).length],
    [/^특성 장소 (\S+)$/, (table, seat, found) => table.places.filter((place) => hasTrait(place, found[1])).length],
    [/^이름 적 (\S+)$/, (table, seat, found) => table.enemies.filter((enemy) => found[1].split('|').includes(enemy.code)).length],
    [/^더미 (\S+)$/, (table, seat, found) => ((table.piles || []).find((pile) => pile.name === found[1]) || { codes: [] }).codes.length],
    [/^승점 더미 특성 (\S+)$/, (table, seat, found) => table.victory.filter((code) => traitsFit(code, found[1].split('|'))).length],
    [/^판의 카드 (\S+)$/, (table, seat, found) => copiesOnBoard(table, found[1].split('|'))],
  );

  TAILED_COUNTS.push(
    [/^손 카드 (\S+)$/, (table, seat, found) => seat.hand.filter((code) => found[1].split('|').includes(code)).length],
    [/^모자란 자원 (\d+)$/, (table, seat, found) => Math.max(0, Number(found[1]) - seat.resources)],
    [/^단서 (\d+) 이상 조사자$/, (table, seat, found) => standingSeats(table).filter((one) => one.clues >= Number(found[1])).length],
    [/^위협 (\S+)$/, (table, seat, found) => seat.threat.filter((one) => found[1].split('|').includes(one.code)).length],
    [/^이름 적 파멸 (\S+)$/, (table, seat, found) => foeDoom(table, (enemy) => found[1].split('|').includes(enemy.code))],
    [/^특성 적 파멸 (\S+)$/, (table, seat, found) => foeDoom(table, (enemy) => traitsFit(enemy.code, found[1].split('|')))],
    [
      /^내 장소 붙은 특성 (\S+)$/,
      (table, seat, found) => ((placeOf(table, seat.at) || {}).attach || []).filter((one) => hasTraitCode(one.code || one, found[1])).length,
    ],
  );

  function foeDoom(table, fits) {
    return table.enemies.filter(fits).reduce((sum, enemy) => sum + (enemy.doom || 0), 0);
  }

  /* 판에 나와 있는 그 카드의 장수(영역 · 장소에 붙은 것 · 장에 붙은 것 · 주요사건 옆 · 적). */
  function copiesOnBoard(table, codes) {
    const has = (one) => codes.includes(one.code || one);
    return [zoneItems(table), table.enemies, table.agendaSide || []]
      .concat(
        table.places.map((place) => place.attach || []),
        table.enemies.map((enemy) => enemy.attached || []),
        threadDecks(table).map((name) => table[name].attached || []),
      )
      .reduce((sum, list) => sum + list.filter(has).length, 0);
  }

  Object.assign(COUNT_OF, {
    '위협 장수': (table, seat) => seat.threat.length,
    '고른 적 단서 파멸': (table) => (targetEnemy(table) ? (targetEnemy(table).clues || 0) + (targetEnemy(table).doom || 0) : 0),
    '내 장소 조사자': (table, seat) => standingSeats(table).filter((one) => one.at === seat.at).length,
    '인원 두 배': (table) => 2 * Math.max(1, table.order.length),
    '고른 자산 비용': (table) => {
      const at = table.pickedAsset;
      const asset = at && zoneItem(table.seats[at.owner], 'play', at.uid);
      return Math.max(0, Number(((asset && MKH.data.card(asset.code)) || {}).cost) || 0);
    },
    '고른 적 전투': (table) => (targetEnemy(table) ? enemyValue(table, targetEnemy(table), 'fight') : 0),
    '고른 적 회피': (table) => (targetEnemy(table) ? enemyValue(table, targetEnemy(table), 'evade') : 0),
    '방금 버린 비용': (table, seat) => Math.max(0, Number((MKH.data.card(seat.lastDropped) || {}).cost) || 0),
    '이 장소 파멸': (table, seat, item) => (hereOf(table, item) || {}).doom || 0,
    '내 장소 파멸': (table, seat) => (placeOf(table, seat.at) || {}).doom || 0,
    '이 장소 단서': (table, seat, item) => (hereOf(table, item) || {}).clues || 0,
    '이 장소 표시': (table, seat, item) => (hereOf(table, item) || {}).marks || 0,
    '내 장소 표시': (table, seat) => (placeOf(table, seat.at) || {}).marks || 0,
    '모자란 만큼': (table) => (eventOf(table).test ? eventOf(table).count : (table.lastTest || {}).short || 0),
    '남은 행동': (table, seat) => seat.actions || 0,
    '내 열쇠': (table, seat) => (seat.keys || []).length,
    경보: (table, seat) => seat.alarm || 0,
    '이 카드 자원': (table, seat, item) => selfCountOf(table, item, '자원'),
    '이 카드 파멸 수': (table, seat, item) => selfCountOf(table, item, '파멸'),
    '주요사건 단계': (table) => (MKH.data.card(table.agenda.codes[table.agenda.at]) || {}).stage || 1,
    '주요목적 단계': (table) => (MKH.data.card(table.act.codes[table.act.at]) || {}).stage || 1,
    '마지막 토큰': (table) => (eventOf(table).tokens || []).length,
  });

  /* 조건 하나를 본다(이 카드까지 — 「이 적 …」 · 「여기 …」). */
  function condMet(table, seat, cond, item) {
    const check = cond && IF_CHECKS[cond.kind];
    return Boolean(check) && Boolean(check(table, seat, cond, item)) === cond.want;
  }

  /* ── 조각 079990_assets.js — 이야기 자산 · 이야기 카드가 판을 떠나고, 한도에 닿고, 게임이 끝날 때 하는 일(구문 01_effects_world_assets) ── */
  /* 12-22 10:50 망령 「차례대로 전부」(이야기 묶음): 플레이 · 위협 영역의 카드와 장소에 놓인 카드를 한 꼴로 — [{ code, uid, place, seat, card }]. */
  function standingCards(table) {
    const held = seatList(table).flatMap((seat) =>
      seat.play.concat(seat.threat).map((card) => ({ key: card.uid, code: card.code, uid: card.uid, seat: seat.id, card })),
    );
    const laid = table.places.flatMap((place) =>
      (place.attach || []).map((entry) => {
        const card = typeof entry === 'string' ? { code: entry } : entry;
        return { key: place.uid + '/' + card.code, code: card.code, place: place.uid, card };
      }),
    );
    return held.concat(laid);
  }

  /* 한도에 닿음 · 단서가 다 떨어짐 · (장소에 놓인 카드가) 판을 떠남. 영역의 카드가 떠난 것은 seatEvents 가 적는다. */
  function cardEvents(before, after, doer) {
    const now = new Map(standingCards(after).map((one) => [one.key, one]));
    return standingCards(before).flatMap((was) => {
      const one = now.get(was.key);
      const told = (what, from) => ({
        what,
        seat: from.seat || doer,
        place: from.place || '',
        items: [{ code: from.code, uid: from.uid || '', place: from.place || '' }],
      });
      if (!one) {
        const moved = !was.place || standingCards(after).some((other) => sameFace(other.code, was.code)) || heldElsewhere(after, was);
        return moved ? [] : [told('판 떠남', was)];
      }
      const made = [];
      if (!soakFull(was.card) && soakFull(one.card)) {
        made.push(told('한도 참', one));
      }
      if (was.card.clues > 0 && !one.card.clues) {
        made.push(told('단서 떨어짐', one));
      }
      return made;
    });
  }

  /* 뒤집힌 카드(다른 면 번호)는 같은 카드다. */
  function sameFace(one, other) {
    return one === other || otherFace(one) === other;
  }

  function effectGoneLand(table, seat, item, effect) {
    const place = placeOf(table, (table.event || {}).place) || (seat && placeOf(table, seat.at));
    const pile = [seat && seat.discard, table.enc.discard].find((one) => one && one.lastIndexOf(item.code) >= 0);
    if (!pile || !place) {
      return;
    }
    pile.splice(pile.lastIndexOf(item.code), 1);
    const code = (effect.flips && otherFace(item.code)) || item.code;
    place.attach = (place.attach || []).concat(effect.spent ? { code, exhausted: true } : { code });
    moveLog(table, '「' + nameOf(code) + '」 — 버리는 대신 「' + nameOf(place.code) + '」에 놓였어요.', code, { place });
  }

  /* 「뒤집어 다른 면의 글을 처리한다」: 카드는 앞면 그대로 두고 뒷면 창을 모두의 화면에 띄운다 — 뒷면의 일(「이야기: …」)은 그 창의 「뒷면 글대로 처리」가 앞면 카드에. */
  function showBack(table, seat, item, code) {
    table.backShow = {
      code,
      from: item.code,
      uid: item.uid || '',
      place: item.place || '',
      seat: seat ? seat.id : '',
      turned: true,
      stamp: Date.now() + ':' + Math.random().toString(36).slice(2, 6),
    };
    autoLog(table, '「' + nameOf(item.code) + '」을(를) 뒤집었어요 — 뒷면 「' + nameOf(code) + '」의 글을 처리해 주세요.');
  }

  /* 다른 면이 이야기 카드인 적 · 장소 · 자산(이야기 카드끼리 뒤집는 것은 빼고) — 뒤집어도 앞면 카드가 판에 남으니 뒷면 창으로 읽는다. */
  function storyFace(code) {
    const back = otherFace(code);
    const typeOf = (one) => (MKH.data.card(one) || {}).type_code;
    return back && typeOf(back) === 'story' && typeOf(code) !== 'story' ? back : '';
  }

  function effectBackStory(table, seat, item) {
    const back = otherFace(item.code);
    if (back) {
      showBack(table, seat, item, back);
    } else {
      tell(table, item, '카드를 뒤집어 뒷면 글대로 해 주세요.');
    }
  }

  /* 카드 맞바꾸기: 조사자 영역 · 장소에 놓인 카드 · 판의 장소 가운데 그 카드를 따로 둔 다른 판으로. 번호만 바뀌니 토큰 · 붙은 카드 · 그 장소의 조사자와 적은 그대로다. */
  function stepSwapCard(table, step) {
    const held = seatList(table).flatMap((seat) => seat.play.concat(seat.threat));
    const laid = table.places.flatMap((place) => (place.attach || []).map((entry, index) => attachedEntry(place, index)));
    const old = held.concat(laid, table.places).find((one) => step.from.includes(one.code));
    if (!old) {
      log(table, '알림 — 맞바꿀 「' + nameOf(step.from[0]) + '」이(가) 판에 없어요. 손으로 해 주세요.');
      return;
    }
    const ready = table.aside.filter((code) => step.to.some((to) => sameCard(code, to)));
    const next = shuffle(ready.slice())[0] || step.to[0];
    if (ready.length) {
      takeAsideCode(table, next);
    }
    if (!step.gone) {
      table.aside.push(old.code);
    }
    moveLog(table, '「' + nameOf(old.code) + '」을(를) 「' + nameOf(next) + '」(으)로 맞바꿨어요(토큰 · 붙은 카드는 그대로).', next);
    old.code = next;
    if (step.fill) {
      old.clues = Math.max(old.clues || 0, clueCount(table, MKH.data.card(next) || {}));
    }
  }

  /* 장소에 놓인 카드 찾기: 번호나 특성 · 단서가 가장 적은/많은 것 → [{ place, entry }]. */
  function laidCards(table, effect) {
    const fits = (code) => (effect.codes.length ? effect.codes.includes(code) : hasTraitCode(code, effect.trait));
    const all = table.places
      .flatMap((place) => (place.attach || []).map((entry, index) => ({ place, entry: attachedEntry(place, index) })))
      .filter((one) => fits(one.entry.code) && (!effect.some || (one.entry.clues || 0) > 0));
    if (!effect.order) {
      return all;
    }
    const clues = all.map((one) => one.entry.clues || 0);
    const best = effect.order === '적은' ? Math.min(...clues) : Math.max(...clues);
    return all.filter((one) => (one.entry.clues || 0) === best);
  }

  function effectLaidAt(table, seat, item, effect) {
    const options = laidCards(table, effect).map((one) => ({
      text: nameOf(one.entry.code) + ' — ' + nameOf(one.place.code),
      tile: { place: one.place.uid },
      effects: [{ op: 'laidDo', place: one.place.uid, code: one.entry.code, effects: effect.effects }],
    }));
    askOne(table, seat || seatList(table)[0], item, options, '그 카드가 놓인 장소가 없어요.');
  }

  /* 놓인 카드(구경꾼)를 빼고 같은 자리에 적 면으로 — 카드 위 단서는 그 장소로. */
  function effectLaidFoe(table, seat, item, effect) {
    const place = placeOf(table, item.place);
    const index = place ? (place.attach || []).findIndex((one) => (one.code || one) === item.code) : -1;
    if (index < 0) {
      return;
    }
    const old = attachedEntry(place, index);
    place.attach.splice(index, 1);
    place.clues = (place.clues || 0) + (old.clues || 0);
    const enemy = { uid: nextUid(table), code: effect.code, damage: 0, exhausted: false, at: place.uid, engaged: '' };
    table.enemies.push(enemy);
    moveLog(
      table,
      '「' +
        nameOf(old.code) +
        '」이(가) 적으로 바뀌었어요 — 「' +
        nameOf(place.code) +
        '」' +
        (old.clues ? '에 단서 ' + old.clues + '개를 놓았어요.' : '.'),
      effect.code,
      { place },
    );
    engageIfAlone(table, enemy, null);
  }

  function effectLaidCome(table, seat, item, effect) {
    const to = placeOf(table, item.place);
    const from = table.places.find((place) => (place.attach || []).some((one) => (one.code || one) === effect.code));
    if (!to || !from || from === to) {
      return;
    }
    const index = from.attach.findIndex((one) => (one.code || one) === effect.code);
    to.attach = (to.attach || []).concat(from.attach.splice(index, 1));
    moveLog(table, '「' + nameOf(effect.code) + '」을(를) 「' + nameOf(to.code) + '」(으)로 옮겼어요.', effect.code, { place: to });
  }

  /* 더미의 맨 위 이야기 카드(적 면이 앞이면 그 이야기 면)를 꺼내 모두의 화면에 — 일은 그 창의 단추로. */
  function effectPileStory(table, seat, item, effect) {
    const code = pileOf(table, effect.pile).shift();
    if (!code) {
      tell(table, item, '더미 「' + effect.pile.replace(/_/g, ' ') + '」에 카드가 없어요 — 카드 글의 「한 장도 없으면」을 해 주세요.');
      return;
    }
    const story = storyFace(code) || code;
    table.aside.push(code);
    showBack(table, seat, { code }, story);
    table.backShow.drawn = true;
  }

  Object.assign(SETUP_STEPS, { swapCard: stepSwapCard });

  Object.assign(CARD_EFFECTS, {
    laidAt: effectLaidAt,
    laidDo: (table, seat, item, effect) => runEffects(table, seat, { code: effect.code, place: effect.place, uid: '' }, effect.effects),
    laidFoe: effectLaidFoe,
    laidCome: effectLaidCome,
    pileStory: effectPileStory,
    backStory: effectBackStory,
    goneLand: effectGoneLand,
    pickedRooted: whoFoe((table, seat, enemy) => addMark(table, enemy, '이동 안 함')),
  });

  /* 게임이 끝날 때 기록지에 적을 것(「게임 끝 판: 조건 …; 기록 …」 — 헴록 베일의 과제) — 끝내기 창이 미리 채운다. */
  function endNotes(table) {
    return standingCards(table).flatMap((one) => {
      const seat = table.seats[one.seat] || null;
      const item = Object.assign({ code: one.code, uid: one.uid || '' }, one.place ? { place: one.place } : {});
      return MKH.auto
        .atGameEnd(one.code, '판')
        .filter((line) => line.text && line.conds.every((cond) => condMet(table, seat, cond, item)))
        .map((line) => (seat ? seat.name + ' — ' : '') + line.text);
    });
  }

  /* ── 조각 079991_rules.js — 「…에 있는 동안」의 규칙: 막기 · 비용 · 행동 더 · 난이도 · 토큰 · 적이 다니는 길(구문 「늘 …」의 js/auto/01_effects_world_rest.js SEAT_RULE_PARTS) ── */
  /* 12-22 10:50 망령 「차례대로 전부」: 장소 · 재앙 · 주요사건/목적 · 적의 「…에 있는 동안 자산을 낼 수 없다 · 조사에 행동 1 더 · 의지로 조사한다」. 자동 처리를 끄면 아무것도 막지 않는다. */
  function seatRules(table, seat, rule) {
    if (!seat || !autoOn(table)) {
      return [];
    }
    const has = (part) => part.rule === rule;
    return alwaysNow(table)
      .filter(({ line }) => line.parts.some(has))
      .filter((entry) => reachesSeat(table, entry, seat) && alwaysHolds(table, entry, seat))
      .flatMap(({ source, line }) => line.parts.filter(has).map((part) => ({ source, part })));
  }

  const ruleSum = (table, seat, rule) =>
    seatRules(table, seat, rule).reduce((sum, { source, part }) => sum + (part.count ? alwaysAmount(table, source, part, seat) : part.by), 0);

  /* 그 일을 막는 카드 { code, act } — 없으면 undefined. */
  function ruleBan(table, seat, act) {
    const found = seatRules(table, seat, '못 함').find(({ part }) => part.bans.includes(act));
    return found && { code: found.source.code, act };
  }

  function ruleBarred(table, seat, act, words) {
    const ban = ruleBan(table, seat, act);
    if (ban) {
      log(table, '알림 — ' + seat.name + ': 「' + nameOf(ban.code) + '」 때문에 ' + words + '.');
    }
    return Boolean(ban);
  }

  /* 그 조사자가 피해(damage) · 공포(horror)를 치유할 수 없는가. */
  function healBarred(table, seat, kind) {
    return ruleBarred(table, seat, TAKE_WORDS[kind] + ' 치유', TAKE_WORDS[kind] + '을(를) 치유할 수 없어요');
  }

  /* ── 카드 내기 · 비용 ── */
  const PLAY_BANS = {
    내기: () => true,
    '자산 내기': (card) => card.type_code === 'asset',
    '사건 내기': (card) => card.type_code === 'event',
    '신속 내기': (card) => isFast(card),
  };

  function playBan(table, seat, code) {
    const card = MKH.data.card(code) || {};
    const shuts = (ban) => (PLAY_BANS[ban] ? PLAY_BANS[ban](card) : ban.startsWith('내기 특성 ') && traitsFit(code, ban.slice(6).split('|')));
    const found = seatRules(table, seat, '못 함').find(({ part }) => part.bans.some(shuts));
    return found ? found.source.code : '';
  }

  function playBarred(table, seat, code) {
    const by = playBan(table, seat, code);
    if (by) {
      log(
        table,
        '알림 — ' +
          seat.name +
          ': 「' +
          nameOf(by) +
          '」 때문에 「' +
          nameOf(code) +
          '」을(를) 낼 수 없어요. 카드 효과로 낼 때는 자동 처리를 잠깐 꺼 주세요.',
      );
    }
    return Boolean(by);
  }

  /* 늘 오르내리는 비용의 합(+ = 비싸짐). */
  function ruleCost(table, seat, code) {
    const card = MKH.data.card(code) || {};
    const fits = ({ source, part }) =>
      (!part.type || card.type_code === part.type) &&
      (!part.traits.length || traitsFit(code, part.traits) !== part.not) &&
      !(part.others && source.code === code);
    return seatRules(table, seat, '비용')
      .filter(fits)
      .reduce((sum, { part }) => sum + part.by, 0);
  }

  /* ── 「행동을 1 더 써야 한다」: 이미 쓴 행동 1 위에 더 낸다. 모자라면 있는 만큼 내고 알린다. ── */
  function payExtra(table, seat, act) {
    const due = seatRules(table, seat, '행동 더').filter(({ source, part }) => {
      const key = source.code + ':' + part.acts.join();
      const done = part.first && (seat.firstActs || {})[key] === table.round;
      if (part.first && part.acts.includes(act)) {
        seat.firstActs = Object.assign({}, seat.firstActs, { [key]: table.round });
      }
      return part.acts.includes(act) && !done;
    });
    due.forEach(({ source, part }) => {
      const short = Math.max(0, part.by - seat.actions);
      seat.actions -= part.by - short;
      autoLog(
        table,
        seat.name +
          ': 「' +
          nameOf(source.code) +
          '」 — ' +
          act +
          '에 행동 ' +
          part.by +
          '을(를) 더 썼어요' +
          (short ? '(남은 행동이 ' + short + ' 모자라요 — 할 수 없는 행동이면 되돌려 주세요)' : '') +
          '.',
      );
    });
  }

  /* ── 판정: 쓰는 능력 · 난이도 · 두 배 ── */
  function ruleSkill(table) {
    const test = table.test;
    const seat = test && table.seats[test.seat];
    const by = test && test.kind === 'investigate' ? seatRules(table, seat, '조사 능력')[0] : null;
    const swap = test ? seatRules(table, seat, '맞바꿈').find(({ part }) => part.pair.includes(test.skill)) : null;
    const to = by ? by.part.skill : swap ? swap.part.pair.find((skill) => skill !== test.skill) : '';
    if (to && to !== test.skill && !test.skillSet) {
      test.skill = to;
      test.skillSet = true;
      autoLog(table, '「' + nameOf((by || swap).source.code) + '」 — 이 판정은 ' + MKH.text.ICONS[to] + '(으)로 해요.');
    }
  }

  /* 능력값에 얹는 것: 난이도 +n 은 능력 -n 으로 센다(판정 띠에서 난이도를 손으로 고쳐도 남는다). */
  function ruleBase(table, seat, test, stat) {
    const printed = (MKH.data.card(seat.code) || {})[SEAT_STATS[test.skill]] || 0;
    const mine = (rule) => seatRules(table, seat, rule).filter(({ part }) => !part.skill || part.skill === test.skill);
    const fixed = mine('기본')[0];
    const capped = mine('안 늘어남').length ? Math.min(stat, printed) : stat;
    return capped + (fixed ? fixed.part.value - printed : 0) + (mine('능력 두 배').length ? printed : 0) - ruleHard(table, seat);
  }

  function ruleHard(table, seat) {
    return seatRules(table, seat, '난이도').reduce((sum, { source, part }) => sum + alwaysAmount(table, source, part, seat), 0);
  }

  /* 토큰이 늘 다르게 읽히는 것의 차이(첫 서리 = -3 · 음수 두 배 · 열쇠가 있는 토큰 두 배). */
  function ruleTokens(table, seat, values) {
    const worth = (token) => values[table.drawn.indexOf(token)] || 0;
    const first = seatRules(table, seat, '첫 토큰')
      .filter(({ part }) => table.drawn.includes(part.token) && table.firstTokenRound !== table.round)
      .reduce((sum, { part }) => sum + part.value - worth(part.token), 0);
    const minus = seatRules(table, seat, '음수 두 배').length ? values.reduce((sum, value) => sum + Math.min(0, value), 0) : 0;
    const place = placeOf(table, seat.at) || {};
    const keys = standingSeats(table)
      .filter((one) => seat.at && one.at === seat.at)
      .flatMap((one) => one.keys || [])
      .concat(place.keys || []);
    const twice = seatRules(table, seat, '열쇠 두 배').length
      ? table.drawn.reduce((sum, token, at) => sum + (keys.includes(token) ? values[at] || 0 : 0), 0)
      : 0;
    return first + minus + twice;
  }

  function ruleToken(table, token) {
    const seat = table.test && table.seats[table.test.seat];
    const swap = seat && seatRules(table, seat, '토큰 바꿈').find(({ part }) => part.from.includes(token));
    return swap ? swap.part.to : token;
  }

  /* ── 급증: 그 카드가 늘 급증 · 이 장소에서 라운드의 첫 조우 카드가 급증(table.firstSurge — 카드마다 쓴 라운드) ── */
  function ruleSurge(table, seat, code) {
    const always = seatRules(table, seat || seatList(table)[0], '급증').find(({ part }) =>
      part.by === '카드' ? part.words.some((word) => nameOf(word) === nameOf(code)) : traitsFit(code, part.words),
    );
    if (always) {
      return always.source.code;
    }
    const treachery = (MKH.data.card(code) || {}).type_code === 'treachery';
    const first = seatRules(table, seat, '첫 조우 급증').find(
      ({ source, part }) =>
        (!part.treachery || treachery) &&
        (!part.trait || traitsFit(code, part.trait.split('|'))) &&
        (table.firstSurge || {})[source.code] !== table.round,
    );
    if (first) {
      table.firstSurge = Object.assign({}, table.firstSurge, { [first.source.code]: table.round });
    }
    return first ? first.source.code : '';
  }

  /* ── 적이 다니는 길: 적이 움직이는 동안만 이어지는 곳(「길 …」)과 들어갈 수 없는 곳(「못 들어감 …」) ── */
  const wayFits = (table, part, place) =>
    part.by === '마른 곳'
      ? !place.flood
      : !part.by || (part.by === '카드' ? part.words.some((word) => sameCard(place.code, word)) : part.words.some((word) => hasTrait(place, word)));
  const apart = (from, to) => Math.abs(from.row - to.row) + Math.abs(from.col - to.col);
  const FOE_WAYS = {
    '이웃 칸': (table, from, to) => apart(from, to) === 1,
    '같은 줄': (table, from, to) => from.row === to.row,
    /* 여기와 그 특성 장소 사이(이동하는 동안 여기가 그 특성을 얻는 곳 — 비밀 서재). */
    여기와: (table, from, to, part, source) =>
      (from.uid === source.place && wayFits(table, part, to)) || (to.uid === source.place && wayFits(table, part, from)),
    서로: (table, from, to, part) => wayFits(table, part, from) && wayFits(table, part, to),
    어디서든: (table, from, to, part) => wayFits(table, part, to),
    '표시 있는 곳': (table, from, to) => to.marks > 0,
    '완전 범람끼리': (table, from, to) => from.flood === FLOOD_MAX && to.flood === FLOOD_MAX,
    '붙은 곳끼리': (table, from, to, part) => [from, to].every((place) => (place.attach || []).some((one) => part.words.includes(one.code || one))),
    여기: (table, from, to, part, source) => to.uid === source.place,
    '조사자 있으면 여기': (table, from, to, part, source) => to.uid === source.place && standingSeats(table).some((seat) => seat.at === to.uid),
    '시계 반대 방향': (table, from, to) => MKH.auto.ringLinked(table.places, to, from),
    맞은편: (table, from, to) => MKH.auto.ringAcross(table.places, from, to),
  };

  function foeParts(table, enemy, rule) {
    return enemy && autoOn(table)
      ? alwaysForFoe(table, enemy).flatMap(({ source, line }) => line.parts.filter((part) => part.rule === rule).map((part) => ({ source, part })))
      : [];
  }

  /* 그 적이 그 장소에서 한 걸음에 갈 수 있는 곳. */
  function foeNeighbors(table, place, enemy) {
    const ways = foeParts(table, enemy, '길');
    const near = neighbors(table, place);
    const more = ways.length
      ? table.places.filter(
          (other) =>
            other !== place && !near.includes(other) && ways.some(({ source, part }) => FOE_WAYS[part.how](table, place, other, part, source)),
        )
      : [];
    return near.concat(more).filter((other) => !foeShutOut(table, enemy, other));
  }

  /* 그 적이 들어갈 수 없는 장소인가 — 적의 「못 들어감 특성 X」와 장소의 「적 못 들어감」. */
  function foeShutOut(table, enemy, place) {
    const shut = foeParts(table, enemy, '못 들어감').some(({ part }) => wayFits(table, part, place) !== part.not);
    return shut || (Boolean(enemy) && placeRule(table, place, '적 못 들어감', enemy));
  }

  function placeRule(table, place, rule, enemy) {
    return (
      autoOn(table) &&
      alwaysForPlace(table, place).some(({ line }) =>
        line.parts.some((part) => part.rule === rule && (!part.trait || !enemy || traitsFit(enemy.code, part.trait.split('|')))),
      )
    );
  }

  /* 적의 규칙 하나(이동 안 함 · 교전 안 함 …). */
  function foeRule(table, enemy, rule) {
    return foeParts(table, enemy, rule).length > 0;
  }

  Object.assign(IF_CHECKS, {
    handSize: (table, seat, cond) => (cond.more ? seat.hand.length >= cond.count : seat.hand.length <= cond.count),
    readyHere: (table, seat, cond, item) =>
      foesAt(table, (hereOf(table, item) || {}).uid).some(
        (enemy) => !enemy.exhausted && (!cond.trait || traitsFit(enemy.code, cond.trait.split('|'))),
      ),
    spentFoeHere: (table, seat, cond, item) => foesAt(table, (hereOf(table, item) || {}).uid).some((enemy) => enemy.exhausted),
    threatHere: (table, seat, cond, item) =>
      seatsAt(table, item).some((one) => one.threat.some((card) => traitsFit(card.code, cond.trait.split('|')))),
    heldHere: (table, seat, cond, item) => seatsAt(table, item).some((one) => one.play.some((card) => cond.codes.includes(card.code))),
    selfThrown: (table, seat, item) => [seat.discard, table.enc.discard].some((pile) => pile.includes(item.code)),
    veiledHere: (table, seat) => ((placeOf(table, seat.at) || {}).attach || []).some((one) => one.veiled),
    topWeak: (table, seat) => isWeakness(seat.deck[0] || ''),
    hiddenInHand: (table, seat) => seat.hand.some(isHidden),
    emptyHandHere: (table, seat, cond, item) => seatsAt(table, item).some((one) => !one.hand.length),
    firstTest: (table, seat) => Boolean(table.test) && (seat.tests || {}).round === table.round && seat.tests.count === 1,
    attachedKind: (table, seat, cond, item) =>
      ((hereOf(table, item) || {}).attach || []).some((one) => {
        const card = MKH.data.card(one.code || one) || {};
        return cond.treachery ? card.type_code === 'treachery' : Boolean(card.encounter_code);
      }),
    presentHere: (table, seat, cond, item) => {
      const here = hereOf(table, item) || {};
      return (here.attach || [])
        .map((one) => one.code || one)
        .concat(
          foesAt(table, here.uid).map((enemy) => enemy.code),
          seatsAt(table, item).flatMap((one) => one.play.map((card) => card.code)),
        )
        .some((code) => cond.codes.includes(code));
    },
    eventFaction: (table, seat, cond) => (eventOf(table).codes || []).some((code) => (MKH.data.card(code) || {}).faction_code === cond.faction),
    countOver: (table, seat, cond, item) => (countOf(table, seat, item, cond.word) || 0) > (countOf(table, seat, item, cond.other) || 0),
  });

  function foesAt(table, uid) {
    return uid ? table.enemies.filter((enemy) => enemy.at === uid) : [];
  }

  function seatsAt(table, item) {
    const here = (hereOf(table, item) || {}).uid;
    return here ? standingSeats(table).filter((one) => one.at === here) : [];
  }

  /* 숨김 카드(「비밀리에 손에 넣는다」)와 조우 카드 뒷면인 손 카드. */
  const isHidden = (code) => MKH.auto.reveal(code).some((effect) => effect.op === 'toHand');
  const isEncounter = (code) => Boolean((MKH.data.card(code) || {}).encounter_code);

  Object.assign(COUNT_OF, {
    '손 숨김 카드': (table, seat) => seat.hand.filter(isHidden).length,
    '손 조우 카드': (table, seat) => seat.hand.filter(isEncounter).length,
    /* 판정에 올린 카드를 뺀 손. */
    '남은 손': (table, seat) => seat.hand.length - (table.test && table.test.seat === seat.id ? table.test.committed.length : 0),
    '남은 체력': (table, seat) => seatStat(seat, 'health') - seat.damage,
    '내 단서': (table, seat) => seat.clues,
    '내 장소 범람': (table, seat) => (placeOf(table, seat.at) || {}).flood || 0,
    '이어진 장소': (table, seat) => (seat.at ? neighbors(table, placeOf(table, seat.at)).length : 0),
    '조사자 수': (table) => table.order.length,
    '여기 단서': (table, seat, item) => (hereOf(table, item) || {}).clues || 0,
    '이 카드 자원 수': (table, seat, item) => selfCountOf(table, item, '자원'),
    '이 장소 조사자': (table, seat, item) => seatsAt(table, item).length,
    '이 장소 조사자 열쇠': (table, seat, item) => sumBy(seatsAt(table, item), (one) => (one.keys || []).length),
    '이 장소 범람': (table, seat, item) => (hereOf(table, item) || {}).flood || 0,
    '이 장소 밑 비용': (table, seat, item) =>
      sumBy((hereOf(table, item) || {}).under || [], (one) => Math.max(0, Number((MKH.data.card(one.code || one) || {}).cost) || 0)),
  });

  TAILED_COUNTS.unshift(
    [/^(.+) 절반 올림$/, (table, seat, found, item) => Math.ceil((countOf(table, seat, item, found[1]) || 0) / 2)],
    [/^(.+) 절반(?: 내림)?$/, (table, seat, found, item) => Math.floor((countOf(table, seat, item, found[1]) || 0) / 2)],
    [/^덮인 장소 (\S+)$/, (table, seat, found) => table.places.filter((place) => !place.revealed && found[1].split('|').includes(place.code)).length],
    [
      /^이 장소 카드 (\S+)$/,
      (table, seat, found, item) => foesAt(table, (hereOf(table, item) || {}).uid).filter((enemy) => found[1].split('|').includes(enemy.code)).length,
    ],
    [
      /^이 장소 붙은 특성 (\S+)$/,
      (table, seat, found, item) => ((hereOf(table, item) || {}).attach || []).filter((one) => hasTraitCode(one.code || one, found[1])).length,
    ],
    [
      /^판의 특성 카드 (\S+)$/,
      (table, seat, found) =>
        table.enemies
          .flatMap((enemy) => [enemy].concat(enemy.attached || []))
          .concat(
            zoneItems(table),
            table.places.flatMap((place) => place.attach || []),
          )
          .filter((one) => hasTraitCode(one.code || one, found[1])).length,
    ],
  );
  /* ── 조각 079992_rest_effects.js — 「손으로」로 남았던 선택지의 일(js/auto/01_effects_world_rest.js, 12-22 망령 「차례대로 전부」) ── */
  function effectSelfToPile(table, seat, item, effect) {
    const spot = cardSpot(table, item);
    if (!spot) {
      lostSelf(table, item);
      return;
    }
    LEAVE_SELF[spot.kind](table, spot);
    pileOf(table, effect.name).push(item.code);
    shufflePile(table, effect.name);
    moveLog(table, '「' + nameOf(item.code) + '」을(를) 더미 「' + effect.name + '」에 섞었어요.', item.code);
  }

  /* 「그 아이콘이 모두 n개 되게 손에서 버린다」(에식스 카운티 특급열차) — 만능 아이콘도 그 아이콘으로 센다. 한 장씩 고른다. */
  function effectIconDrop(table, seat, item, effect) {
    const icons = (code) => (effect.icon === 'wild' ? (MKH.data.card(code) || {}).skill_wild || 0 : Math.max(0, iconsOf(code, effect.icon)));
    const hand = Array.from(new Set(seat.hand)).filter((code) => icons(code) > 0);
    if (effect.count <= 0) {
      return;
    }
    askOne(
      table,
      seat,
      item,
      hand.map((code) => ({
        text: nameOf(code) + ' (아이콘 ' + icons(code) + ')',
        tile: { card: code, owner: seat.id },
        effects: [{ op: 'costDropOne', code, uid: '' }, Object.assign({}, effect, { count: effect.count - icons(code) })],
      })),
      seat.name + '의 손에 버릴 아이콘이 모자라요 — 다른 쪽을 골라야 했다면 되돌려 주세요.',
    );
  }

  /* 위협 영역에 그 카드가 있는 조사자 하나를 골라(「마다」면 모두) 그 조사자에게. */
  function effectSeatWith(table, seat, item, effect) {
    const seats = standingSeats(table).filter((one) => one[effect.zone].some((card) => effect.codes.includes(card.code)));
    if (effect.each) {
      seats.forEach((one) => runEffects(table, one, item, effect.effects));
      return;
    }
    askOne(
      table,
      seat || seatList(table)[0],
      item,
      seats.map((one) => ({ text: one.name, tile: { who: one.id }, effects: [{ op: 'forSeat', to: one.id, effects: effect.effects }] })),
      '그 카드가 있는 조사자가 없어요.',
    );
  }

  function effectForgetPick(table, seat, item) {
    askOne(
      table,
      seat,
      item,
      (table.memos || []).map((text) => ({ text: '「' + text + '」 잊기', effects: [{ op: 'forget', text }] })),
      '적어 둔 기억이 없어요 — 캠페인 기록에서 하나를 지워 주세요.',
    );
  }

  /* ── 가린 채 장소에 놓인 카드(가면 쓴 축제 손님): 붙은 카드 { code: 가린 면, veiled: 정체 } ── */
  function veiledCards(table) {
    return table.places.flatMap((place) => (place.attach || []).map((entry, index) => ({ place, index, entry })).filter(({ entry }) => entry.veiled));
  }

  /* 정체를 드러낸다: 적이면 그 장소에 나오고(「공격」이면 거기 조사자마다 공격), 아니면 드러난 면으로 붙어 있는다. */
  function unveilAt(table, placeUid, index, attacks) {
    const place = placeOf(table, placeUid);
    const entry = place && (place.attach || [])[index];
    if (!entry || !entry.veiled) {
      return;
    }
    const code = entry.veiled;
    log(table, '「' + nameOf(place.code) + '」의 「' + nameOf(entry.code) + '」을(를) 뒤집었어요 — 「' + nameOf(code) + '」.');
    if ((MKH.data.card(code) || {}).type_code !== 'enemy') {
      place.attach[index] = Object.assign({}, entry, { code });
      delete place.attach[index].veiled;
      return;
    }
    place.attach.splice(index, 1);
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: false, at: place.uid, engaged: '', clues: 0 };
    table.enemies.push(enemy);
    standingSeats(table)
      .filter((seat) => attacks && autoOn(table) && seat.at === place.uid)
      .forEach((seat) => enemyHits(table, enemy, seat));
  }

  function peekVeiled(table, place, index) {
    const entry = place.attach[index];
    log(table, '「' + nameOf(place.code) + '」의 「' + nameOf(entry.code) + '」 뒷면은 「' + nameOf(entry.veiled) + '」이에요.');
    if (MKH.auto.peekFlips(entry.veiled)) {
      unveilAt(table, place.uid, index);
    }
  }

  function effectUnveil(table, seat, item, effect) {
    const found = veiledCards(table);
    if (effect.at) {
      const picked = found.find((one) => one.place.uid === effect.at && one.index === effect.index);
      if (picked && effect.how === '골라 보기') {
        peekVeiled(table, picked.place, picked.index);
      } else if (picked) {
        unveilAt(table, picked.place.uid, picked.index);
      }
      return;
    }
    if (!effect.how.startsWith('골라')) {
      const spot = effect.how === '여기 뒤집기' ? seat.at : item.place;
      const mine = found.find(({ place }) => place.uid === spot);
      if (mine) {
        unveilAt(table, mine.place.uid, mine.index, effect.how === '뒤집고 공격');
      } else {
        lostSelf(table, item);
      }
      return;
    }
    const options = found.map(({ place, index }) => ({
      text: '「' + nameOf(place.code) + '」의 카드',
      tile: { place: place.uid },
      effects: [Object.assign({}, effect, { at: place.uid, index })],
    }));
    askOne(table, seat, item, options, '가린 카드가 없어요.');
  }

  /* 집단 히스테리: 가린 카드를 모두 거둬 섞고, 내 장소의 시계 방향 다음부터 한 장씩 놓는다. */
  function effectVeilShuffle(table, seat) {
    const cards = shuffle(veiledCards(table).map(({ entry }) => entry));
    const round = MKH.auto.ring(table.places);
    const start = round.findIndex((place) => place.uid === seat.at) + 1;
    table.places.forEach((place) => (place.attach = (place.attach || []).filter((entry) => !entry.veiled)));
    cards.forEach((entry, index) => round.length && round[(start + index) % round.length].attach.push(entry));
    log(table, '가린 카드 ' + cards.length + '장을 섞어 다시 놓았어요.');
  }

  function effectMoveAcross(table, seat) {
    const here = placeOf(table, seat.at);
    const across = here && table.places.find((place) => MKH.auto.ringAcross(table.places, here, place));
    if (across) {
      moveSeat(table, seat, across.uid, false);
    } else {
      log(table, '알림 — ' + seat.name + ': 맞은편 장소를 정하지 못했어요. 판에서 골라 옮겨 주세요.');
    }
  }

  /* ── 뒷면 갈림 ── */
  /* 「실패하면 아직 고르지 않은 것을 고른다」(아컴 정신병원 뒷면): 같은 물음을 다시 연다. */
  function effectFlipAgain(table, seat, item, effect) {
    table.branchDone = (table.branchDone || []).filter((done) => !done.startsWith(effect.code + ':'));
    markFlipBranch(table, effect.code);
  }

  function stepPressHelper(table, step) {
    const index = (table.helpers || []).findIndex((helper) => helper.label === step.label);
    if (index < 0) {
      log(table, '알림 — 시나리오 단추 「' + step.label + '」이(가) 없어요. 손으로 해 주세요.');
    } else {
      pressSceneButton(table, index);
    }
  }

  /* 넘긴 장을 다시 앞면으로 돌려 놓고 파멸을 놓는다(대참사의 조짐 — 한도에 닿으면 다시 넘어가게 뒷면 물음의 기록도 지운다). */
  function stepThreadBack(table, step) {
    const deck = ['agenda', 'act'].map((name) => table[name]).find((one) => one.codes.includes(step.code));
    if (!deck) {
      return;
    }
    deck.at = deck.codes.indexOf(step.code);
    deck.doom = step.doom;
    delete deck.done;
    table.flipped = (table.flipped || []).filter((code) => code !== step.code);
    table.branchDone = (table.branchDone || []).filter((done) => !done.startsWith(step.code + ':'));
    log(table, '「' + nameOf(step.code) + '」(으)로 갔어요' + (step.doom ? ' — 파멸 ' + step.doom : '') + '.');
  }

  Object.assign(SETUP_STEPS, { pressHelper: stepPressHelper, threadBack: stepThreadBack });

  /* ── 열쇠의 변환 ── */
  /* 그늘 수확자: 고른 적이 같은 장소의 다른 적을 때린다 — 그 적의 피해와 공포를 모두 피해로. */
  function effectFoeOnFoe(table, seat, item) {
    const striker = targetEnemy(table);
    const others = striker ? foesAt(table, striker.at).filter((enemy) => enemy.uid !== striker.uid) : [];
    const hit = striker ? enemyStrike(table, striker) : { damage: 0, horror: 0 };
    const count = (hit.damage || 0) + (hit.horror || 0);
    askOne(
      table,
      seat,
      item,
      others.map((enemy) => ({
        text: '「' + nameOf(enemy.code) + '」에게 피해 ' + count,
        tile: { enemy: enemy.uid },
        effects: [{ op: 'foeHurt', uid: enemy.uid, count }],
      })),
      '같은 장소에 다른 적이 없어요.',
    );
  }

  function effectFoeHurt(table, seat, item, effect) {
    const enemy = table.enemies.find((one) => one.uid === effect.uid);
    if (enemy && !enemyImmune(table, enemy)) {
      enemy.damage += cappedDamage(table, enemy, effect.count, true);
      log(table, '「' + nameOf(enemy.code) + '」에게 피해 ' + effect.count + '.');
      defeatIfDead(table, enemy);
    }
  }

  /* 거뭇한 확대경(불안정): 약점이 아닌 손 카드 가운데 인쇄된 비용이 가장 높은 것 — 같으면 고른다. */
  function effectDearHollow(table, seat, item) {
    const cost = (code) => (MKH.data.card(code) || {}).cost;
    const cards = seat.hand.filter((code) => !isWeakness(code) && Number.isFinite(cost(code)));
    const top = Math.max(...cards.map(cost));
    const best = Array.from(new Set(cards.filter((code) => cost(code) === top)));
    askOne(
      table,
      seat,
      item,
      best.map((code) => ({ text: '「' + nameOf(code) + '」을(를) 공허로', tile: { card: code }, effects: [{ op: 'handHollow', code }] })),
      '공허로 둘 카드가 없어요.',
      best.length === 1,
    );
  }

  function effectHandHollow(table, seat, item, effect) {
    const index = seat.hand.indexOf(effect.code);
    if (index >= 0) {
      seat.hand.splice(index, 1);
      addHollow(table, seat, effect.code);
      autoLog(table, seat.name + ': 「' + nameOf(effect.code) + '」을(를) 공허로 따로 뒀어요.');
    }
  }

  /* 심심풀이 드라이브 「가장 뒤의 장소부터 탑승물 · 적 · 조사자가 없는 장소를 따로 둔다」: 가장 왼쪽 줄부터, 누가 있는 장소에 닿으면 멈춘다. */
  function effectRearTidy(table) {
    const crowded = (place) => table.enemies.concat(table.vehicles || [], standingSeats(table)).some((one) => one.at === place.uid);
    while (table.places.length) {
      const left = Math.min(...table.places.map((place) => place.col));
      const rear = table.places.filter((place) => place.col === left);
      if (rear.some(crowded)) {
        return;
      }
      rear.forEach((place) => clearPlace(table, place));
    }
  }

  /* 뒤틀린 숲 · 베일 랜턴: 추격 영역의 적을 골라 나와 교전한 채(또는 고른 장소에) 출현. 비었으면 「없으면 덱에서」는 적이 나올 때까지 조우 덱을 버린다. */
  function effectPursuitChoose(table, seat, item, effect) {
    const place = placeOf(table, effect.engage ? seat.at : item.place);
    if (!place) {
      log(table, '알림 — 추격 영역의 적이 나올 장소를 정하지 못했어요. 추격 영역 창에서 놓아 주세요.');
      return;
    }
    if (!(table.pursuit || []).length && effect.orDeck) {
      stepDigEnemy(table, { find: '적', count: 1, many: 1, where: place.uid, doom: 0 });
      return;
    }
    askPursuit(table, seat, item, table.pursuit || [], place.uid, effect.engage ? seat.id : '');
  }

  function askPursuit(table, seat, item, foes, placeUid, engaged) {
    askOne(
      table,
      seat,
      item,
      foes.map((enemy) => ({
        text: nameOf(enemy.code),
        tile: { card: enemy.code },
        effects: [{ op: 'pursuitThis', enemy: enemy.uid, place: placeUid, engaged }],
      })),
      '추격 영역에 적이 없어요.',
    );
  }

  /* 덮인(공개 전) 그 특성 장소를 걷어 더미 맨 위 n장과 섞어 더미 위로 — 거기 있던 적은 조우 버린 더미로. 공개 전 장소의 특성은 뒷면(지금 보이는 면)에서 읽는다. */
  function stepFoldPlaces(table, step) {
    const gone = table.places.filter(
      (place) => !place.revealed && hasTrait(place, step.trait) && !seatList(table).some((seat) => seat.at === place.uid),
    );
    const pile = pileOf(table, step.name);
    const uids = gone.map((place) => place.uid);
    table.enc.discard.push(...table.enemies.filter((enemy) => uids.includes(enemy.at)).map((enemy) => enemy.code));
    table.enemies = table.enemies.filter((enemy) => !uids.includes(enemy.at));
    table.places = table.places.filter((place) => !gone.includes(place));
    pile.unshift(...shuffle(pile.splice(0, step.count).concat(gone.map((place) => place.code))));
    log(table, '덮인 장소 ' + gone.length + '곳을 더미 「' + step.name + '」 맨 위 ' + step.count + '장과 섞어 더미 위에 놓았어요.');
  }

  /* 더미 맨 위 장소를 시작 장소로 — 공개하되 「공개하면」 일은 하지 않는다(안내서 「그 장소의 강제 능력은 모두 무시」). */
  function stepPileStart(table, step) {
    const code = pileOf(table, step.name).shift();
    if (!code) {
      return;
    }
    const place = newPlaceAt(table, code, step.row, step.col);
    Object.assign(place, { revealed: true, revealDone: true, clues: clueCount(table, MKH.data.card(code) || {}) });
    table.places.push(place);
    table.startedAt = place.uid;
    seatList(table).forEach((seat) => (seat.at = place.uid));
    log(table, '「' + nameOf(code) + '」에서 시작해요(공개했을 때의 강제 능력은 무시).');
  }

  /* ── 크툴루 판(아컴에 닥친 파멸 2부) ── */
  /* 「함께 움직임: <번호>」 적은 그 적이 있는 장소에 늘 같이 있는다. */
  function followHosts(table) {
    table.enemies.forEach((enemy) => {
      const hosts = MKH.auto.movesWith(enemy.code);
      const host = hosts.length && table.enemies.find((one) => one !== enemy && hosts.includes(one.code));
      if (host && enemy.at !== host.at) {
        enemy.at = host.at;
      }
    });
  }

  /* 조우 카드가 아닌 카드(이야기 — 크툴루 덱의 행동)로 된 더미는 제 버린 더미(pile.gone)가 따로 있다. 다 뽑으면 그것을 섞어 다시 만든다.
     뽑은 카드는 pile.own 에 적어 두고, 조우 버린 더미로 간 것을 조작 끝에 제 버린 더미로 옮긴다(sweepPiles — 어디로 버리든 한 곳에서). */
  function pileCard(table, seat, name, bottom) {
    const pile = (table.piles || []).find((one) => one.name === name);
    sweepPiles(table);
    if (pile && !pile.codes.length && (pile.gone || []).length) {
      pile.codes.push(...shuffle(pile.gone.splice(0)));
      log(table, '더미 「' + name.replace(/_/g, ' ') + '」이(가) 떨어져 버린 카드를 섞어 다시 만들었어요.');
    }
    const code = pile && (bottom ? pile.codes.pop() : pile.codes.shift());
    if (!code) {
      return false;
    }
    if ((MKH.data.card(code) || {}).type_code === 'story') {
      pile.own = Array.from(new Set((pile.own || []).concat(code)));
    }
    drawThisFor(table, seat, code);
    return true;
  }

  function sweepPiles(table) {
    (table.piles || [])
      .filter((pile) => (pile.own || []).length)
      .forEach((pile) => {
        const mine = (code) => pile.own.includes(code);
        pile.gone = (pile.gone || []).concat(table.enc.discard.filter(mine));
        table.enc.discard = table.enc.discard.filter((code) => !mine(code));
      });
  }

  function stepVictorySpawn(table, step) {
    const place = boardPlaceOf(table, step.places);
    step.codes.forEach((code) => {
      const at = table.victory.findIndex((one) => one.slice(0, 5) === code.slice(0, 5));
      if (at < 0) {
        return;
      }
      table.victory.splice(at, 1);
      table.enemies.push({ uid: nextUid(table), code, damage: 0, exhausted: false, at: place ? place.uid : '', engaged: '' });
      log(table, '승점 더미의 「' + nameOf(code) + '」을(를) 판에 되돌려 놓았어요.');
    });
  }

  /* 가장 가까운(적에게서) 완전 범람 · 폐허 아닌 장소로 옮기고 그곳을 폐허로 — 여럿이면 고른다. */
  function stepRuinNear(table, step) {
    const enemy = table.enemies.find((one) => one.code === step.code);
    const lead = table.seats[table.order[0]];
    const fits = table.places.filter((place) => place.flood === FLOOD_MAX && !hasTrait(place, 'Ruined'));
    if (!enemy || !fits.length) {
      log(table, '폐허가 될 완전 범람 장소가 없어 더미 「' + step.orDraw.replace(/_/g, ' ') + '」에서 뽑아요.');
      pileCard(table, lead, step.orDraw);
      return;
    }
    const near = nearestPlaces(table, { at: enemy.at }, fits);
    askOne(
      table,
      lead,
      { code: step.code },
      near.map((place) => ({
        text: nameOf(place.code),
        tile: { place: place.uid },
        effects: [{ op: 'ruinHere', place: place.uid, enemy: enemy.uid, name: step.name }],
      })),
      '맞는 장소가 없어요.',
    );
  }

  const RUIN_END = 7;

  function effectRuinHere(table, seat, item, effect) {
    const place = placeOf(table, effect.place);
    const enemy = table.enemies.find((one) => one.uid === effect.enemy);
    if (!place) {
      return;
    }
    if (enemy) {
      enemy.at = place.uid;
    }
    const before = place.code;
    const pile = pileOf(table, effect.name);
    const at = pile.findIndex((code) => englishName(code) === englishName(before));
    setFlood(place, (place.flood || 0) - 1);
    (place.attach || []).splice(0).forEach((card) => attachedPile(table, card).push(card.code));
    Object.assign(place, { clues: 0, revealed: false });
    if (at < 0) {
      log(table, '알림 — 더미 「' + effect.name + '」에 「' + nameOf(before) + '」의 폐허 판이 없어요. 손으로 바꿔 주세요.');
      return;
    }
    place.code = pile.splice(at, 1)[0];
    delete place.revealDone;
    table.aside.push(before);
    log(table, '「' + nameOf(before) + '」이(가) 폐허가 됐어요(공개 전 면 · 단서와 부착 카드는 버림).');
    const ruined = table.places.filter((one) => hasTrait(one, 'Ruined')).length;
    if (ruined >= RUIN_END) {
      log(table, '알림 — 폐허 장소가 ' + ruined + '곳이에요. 조사자는 모두 죽어요(카드 글대로).');
    }
  }

  function stepAgendaSwapTo(table, step) {
    const doom = step.keep ? table.agenda.doom || 0 : step.doom * (step.per ? table.order.length : 1);
    takeAside(table, step.code);
    log(table, '「' + nameOf(step.code) + '」 → ' + threadSwap(table, 'agenda', step.code) + '.');
    Object.assign(table.agenda, { doom, clues: 0 });
    delete table.agenda.limitBy;
  }

  Object.assign(SETUP_STEPS, {
    agendaSwapTo: stepAgendaSwapTo,
    foldPlaces: stepFoldPlaces,
    pileStart: stepPileStart,
    victorySpawn: stepVictorySpawn,
    ruinNear: stepRuinNear,
  });

  Object.assign(CARD_EFFECTS, {
    ruinHere: effectRuinHere,
    pursuitChoose: effectPursuitChoose,
    pursuitThis: (table, seat, item, effect) =>
      fromPursuit(table, effect.enemy, effect.place, effect.engaged) ||
      log(table, '알림 — 그 적은 이미 추격 영역을 떠났어요. 추격 영역 창에서 다른 적을 골라 주세요.'),
    rearTidy: effectRearTidy,
    selfToPile: effectSelfToPile,
    iconDrop: effectIconDrop,
    seatWith: effectSeatWith,
    forSeat: (table, seat, item, effect) => runEffects(table, table.seats[effect.to], item, effect.effects),
    forgetPick: effectForgetPick,
    unveil: effectUnveil,
    veilShuffle: effectVeilShuffle,
    moveAcross: effectMoveAcross,
    flipAgain: effectFlipAgain,
    foeOnFoe: effectFoeOnFoe,
    foeHurt: effectFoeHurt,
    dearHollow: effectDearHollow,
    handHollow: effectHandHollow,
    miniPeekHere: effectMiniPeekHere,
    assetAside: pickedAsset((table, owner, asset) => {
      removeFromZones(owner, asset);
      table.aside.push(asset.code);
      moveLog(table, owner.name + ': 「' + nameOf(asset.code) + '」을(를) 따로 두었어요.', asset.code, { seat: owner });
    }),
  });

  Object.assign(COUNT_OF, {
    '경보 절반': (table, seat) => Math.ceil((seat.alarm || 0) / 2),
    '손 절반 약점 빼고': (table, seat) => Math.ceil(seat.hand.filter((code) => !isWeakness(code)).length / 2),
  });
  /* ── 조각 079993_tokens.js — 참조 카드 기호 토큰이 하는 일: 올린 카드 취소 · 판정 피해 줄이기 · 더미에서 한 장 · 지금 판정의 적을 묻는 조건 ── */
  /* 12-22 10:50 망령 「차례대로 전부」. 구문은 js/auto/01_effects_world_tokens.js, 때는 076_mutations.js · 07_cards.js · 08_test.js. */

  /* 「판정에 올린 (기술) 카드를 모두 취소한다」: 카드는 올라간 채(끝나면 버림) 아이콘 · 효과만 없다. */
  function liveCards(table, cards) {
    const { mute } = table.test;
    if (!mute) {
      return cards;
    }
    return mute === 'skill' ? cards.filter(([, code]) => (MKH.data.card(code) || {}).type_code !== 'skill') : [];
  }

  function effectMuteCommitted(table, seat, item, effect) {
    if (table.test) {
      table.test.mute = effect.skillOnly ? 'skill' : 'all';
      autoLog(table, '이 판정에 올린 ' + (effect.skillOnly ? '기술 ' : '') + '카드의 아이콘과 효과가 없어져요.');
    }
  }

  function effectTestLess(table, seat, item, effect) {
    if (table.test) {
      table.test.less = effect.none ? Infinity : (table.test.less || 0) + effect.by;
    }
  }

  function effectAllAgendaDoom(table, seat, item, effect) {
    threadDecks(table)
      .filter(isAgendaDeck)
      .filter((name) => !table[name].done)
      .forEach((name) => {
        placeDoom(table, name, effect.count);
        tellDoomFull(table, name);
      });
    autoLog(table, '주요사건마다 파멸 +' + effect.count + '.');
  }

  function effectMoveCol(table, seat, item, effect) {
    const here = placeOf(table, seat.at);
    const next = here && table.places.find((place) => place.row === here.row && place.col === here.col + effect.by);
    if (next) {
      walkSeat(table, seat, next.uid);
    } else {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 바로 ' + (effect.by > 0 ? '오른쪽' : '왼쪽') + ' 칸에 장소가 없어요.');
    }
  }

  const effectAssetDown = pickedAsset((table, owner, asset) => {
    const place = placeOf(table, owner.at);
    const lifted = place && liftZoneItem(table, owner, 'play', asset.uid);
    if (lifted) {
      place.attach = (place.attach || []).concat({ code: lifted.code, tokens: lifted.tokens || 0 });
      autoLog(table, owner.name + ': 「' + nameOf(lifted.code) + '」을(를) 「' + nameOf(place.code) + '」에 내려놓았어요.');
    }
  });

  function effectCartOnce(table) {
    (table.vehicles || []).filter((vehicle) => MKH.auto.mineCart(vehicle.code)).forEach((vehicle) => stepMineCart(table, vehicle.uid));
  }

  function effectVictoryFoeBack(table, seat, item, effect) {
    const foes = Array.from(new Set(table.victory)).filter((code) => isFoeCode(code, '') && !(effect.plain && hasTraitCode(code, 'Elite')));
    askOne(
      table,
      seat,
      item,
      foes.map((code) => ({ text: nameOf(code), tile: { code }, effects: [{ op: 'victoryToDeck', code }] })),
      '승점 더미에 맞는 적이 없어요.',
    );
  }

  function effectVictoryToDeck(table, seat, item, effect) {
    const index = table.victory.indexOf(effect.code);
    if (index >= 0) {
      table.enc.deck.push(...table.victory.splice(index, 1));
      shuffle(table.enc.deck);
      autoLog(table, '승점 더미의 「' + nameOf(effect.code) + '」을(를) 조우 덱에 섞었어요.');
    }
  }

  /* 「장소 카드가 나올 때까지 조우 덱을 버린다 — 그 장소를 판에 놓고 그리로 이동」(시간의 균열 02311 어려움). */
  function effectDigPlace(table, seat, item) {
    const at = table.enc.deck.findIndex((code) => (MKH.data.card(code) || {}).type_code === 'location');
    const dropped = table.enc.deck.splice(0, at < 0 ? Infinity : at);
    table.enc.discard.push(...dropped);
    if (at < 0) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 조우 덱에 장소가 없었어요(' + dropped.length + '장 버림).');
      return;
    }
    const code = table.enc.deck.shift();
    const here = placeOf(table, seat.at) || table.places[0];
    const place = newPlace(table, code, ...(here ? cellsNear(table, here)[0] : [0, 0]));
    table.places.push(place);
    settleBoard(table);
    autoLog(table, seat.name + ': 조우 덱 ' + dropped.length + '장을 버리고 「' + nameOf(code) + '」을(를) 놓았어요.');
    moveSeat(table, seat, place.uid, false);
  }

  function pileFits(code, effect) {
    return (
      (!effect.type || (MKH.data.card(code) || {}).type_code === effect.type) &&
      (effect.by !== '특성' || traitsFit(code, effect.words)) &&
      (effect.by !== '카드' || effect.words.includes(code))
    );
  }

  /* 「조우 버린 더미의 맨 위 (맨 아래) 재앙을 뽑는다 · 승점 더미로 · 더미에 섞는다」. */
  function effectPileCard(table, seat, item, effect) {
    const fits = table.enc.discard.filter((code) => pileFits(code, effect));
    if (effect.end === '골라') {
      askOne(
        table,
        seat,
        item,
        Array.from(new Set(fits)).map((code) => ({
          text: nameOf(code),
          tile: { code },
          effects: [Object.assign({}, effect, { end: '맨 위', by: '카드', words: [code] })],
        })),
        '조우 버린 더미에 맞는 카드가 없어요.',
      );
      return;
    }
    const code = effect.end === '맨 위' ? fits[fits.length - 1] : fits[0];
    if (!code) {
      autoLog(table, '「' + nameOf(item.code) + '」: 조우 버린 더미에 맞는 카드가 없어요.');
      return;
    }
    table.enc.discard.splice(effect.end === '맨 위' ? table.enc.discard.lastIndexOf(code) : table.enc.discard.indexOf(code), 1);
    PILE_CARD_TO[effect.to](table, seat, code, effect);
  }

  const PILE_CARD_TO = {
    뽑기: (table, seat, code) => {
      autoLog(table, seat.name + ': 조우 버린 더미의 「' + nameOf(code) + '」을(를) 뽑아요.');
      drawThisFor(table, seat, code);
    },
    '승점 더미로': (table, seat, code) => {
      table.victory.push(code);
      autoLog(table, '조우 버린 더미의 「' + nameOf(code) + '」을(를) 승점 더미에 놓았어요.');
    },
    '게임에서 빼기': (table, seat, code) => autoLog(table, '조우 버린 더미의 「' + nameOf(code) + '」을(를) 게임에서 뺐어요.'),
    더미: (table, seat, code, effect) => intoPile(table, code, effect.name),
  };

  function intoPile(table, code, name) {
    pileOf(table, name).push(code);
    shufflePile(table, name);
    autoLog(table, '「' + nameOf(code) + '」을(를) 더미 「' + name.replace(/_/g, ' ') + '」에 섞었어요.');
  }

  function effectTopToPile(table, seat, item, effect) {
    const code = table.enc.deck.shift();
    if (code) {
      intoPile(table, code, effect.name);
    }
  }

  /* 더미 → 다른 더미 · 조우 덱(보지 않고 하나 — 이루 말할 수 없는 맹세의 괴물을 주요목적 밑에). */
  function effectPileAcross(table, seat, item, effect) {
    const from = pileOf(table, effect.name);
    if (!from.length) {
      log(table, '알림 — 「' + pileLabel(effect.name) + '」 더미가 비었어요.');
      return;
    }
    const [code] = from.splice(Math.floor(Math.random() * from.length), 1);
    if (effect.to) {
      intoPile(table, code, effect.to);
    } else {
      table.enc.deck = shuffle(table.enc.deck.concat(code));
    }
    autoLog(
      table,
      '「' + pileLabel(effect.name) + '」 더미에서 무작위 하나를 보지 않고 ' + (effect.to ? pileLabel(effect.to) : '조우 덱') + '에 넣었어요.',
    );
  }

  const pileLabel = (name) => name.replace(/_/g, ' ');

  function effectKeyDownOne(table, seat, item) {
    const keys = Array.from(new Set(seat.keys || []));
    if (keys.length) {
      askOne(
        table,
        seat,
        item,
        keys.map((key) => ({ text: '열쇠 ' + key, effects: [{ op: 'keyLay', key, count: 1 }] })),
        '',
      );
    }
  }

  function effectDirectHit(table, seat, item, effect) {
    seat[effect.take] = (seat[effect.take] || 0) + effect.count;
    autoLog(table, seat.name + ': 직접 ' + (effect.take === 'horror' ? '공포 ' : '피해 ') + effect.count + '.');
  }

  function effectMyFloodUp(table, seat, item) {
    runEffects(table, seat, { code: item.code, place: seat.at }, [{ op: 'floodSelfPlace' }]);
  }

  function testFoe(table) {
    const uid = nowTest(table).target;
    return uid ? table.enemies.find((enemy) => enemy.uid === uid) : null;
  }

  const effectPickedCluesGone = picked((table, seat, enemy) => {
    autoLog(table, '「' + nameOf(enemy.code) + '」 위의 단서 ' + (enemy.clues || 0) + '개를 없앴어요.');
    enemy.clues = 0;
  });

  const effectPickedDoomUp = picked((table, seat, enemy) => {
    const doom = enemy.doom || 0;
    enemy.doom = 0;
    autoLog(table, '「' + nameOf(enemy.code) + '」의 파멸 ' + doom + '을(를) 주요사건으로 옮겼어요.');
    placeDoom(table, 'agenda', doom);
    tellDoomFull(table, 'agenda');
  });

  /* 「조우 덱 위 n장을 버리고, 그 가운데 범죄자 적 하나를 골라 나와 교전한 채 출현(곧바로 공격)」(마지막 한탕 11501). */
  function effectMillOne(table, seat, item, effect) {
    const milled = table.enc.deck.splice(0, effect.count);
    table.enc.discard.push(...milled);
    autoLog(table, '조우 덱 맨 위 ' + milled.length + '장을 버렸어요(' + milled.map(nameOf).join(' · ') + ').');
    const foes = Array.from(new Set(milled.filter((code) => isFoeCode(code, effect.trait))));
    if (foes.length) {
      askOne(
        table,
        seat,
        item,
        foes.map((code) => ({ text: nameOf(code), tile: { code }, effects: [{ op: 'milledIn', code, strike: effect.strike }] })),
        '',
      );
    }
  }

  function effectMilledIn(table, seat, item, effect) {
    const at = table.enc.discard.lastIndexOf(effect.code);
    if (at < 0) {
      return;
    }
    table.enc.discard.splice(at, 1);
    bringFoe(table, seat, item, effect.code, { to: '내게' });
    const enemy = table.enemies[table.enemies.length - 1];
    if (effect.strike && enemy.engaged === seat.id) {
      enemyHits(table, enemy, seat);
    }
  }

  const TEST_FOE_STATES = {
    적: () => true,
    정예: (table, enemy) => isElite(enemy),
    '정예 아님': (table, enemy) => !isElite(enemy),
    '파멸 있음': (table, enemy) => (enemy.doom || 0) > 0,
    '단서 있음': (table, enemy) => (enemy.clues || 0) > 0,
    준비됨: (table, enemy) => !enemy.exhausted,
    무리: (table, enemy) => (enemy.swarm || []).length > 0,
    순찰: (table, enemy) => Boolean(MKH.auto.patrol(enemy.code)),
    사냥꾼: (table, enemy) => foeKeyword(table, enemy, KEYWORD_HUNTER),
    보복: (table, enemy) => foeKeyword(table, enemy, STRIKE_BACK.fight),
    유일: (table, enemy) => Boolean((MKH.data.card(enemy.code) || {}).is_unique),
  };

  const engagedFoes = (table, seat) => table.enemies.filter((enemy) => enemy.engaged === seat.id);

  Object.assign(IF_CHECKS, {
    testFoeIs: (table, seat, cond) => {
      const enemy = testFoe(table);
      return Boolean(enemy) && (cond.by === '특성' ? traitsFit(enemy.code, cond.words) : cond.words.some((code) => sameCard(enemy.code, code)));
    },
    testFoeState: (table, seat, cond) => {
      const enemy = testFoe(table);
      return Boolean(enemy) && TEST_FOE_STATES[cond.word](table, enemy);
    },
    both: (table, seat, cond, item) => cond.conds.every((one) => condMet(table, seat, one, item)),
    foeTest: (table) => ['fight', 'evade'].includes(nowTest(table).kind),
    doomFoeHere: (table, seat) => table.enemies.some((enemy) => enemy.at && enemy.at === seat.at && enemy.doom > 0),
    testShort: (table, seat, cond) => countOf(table, seat, { code: '' }, '실패 차이') >= cond.count,
    engagedTrait: (table, seat, cond) => engagedFoes(table, seat).some((enemy) => traitsFit(enemy.code, cond.traits)),
    engagedElite: (table, seat) => engagedFoes(table, seat).some(isElite),
    hauntHere: (table, seat) => Boolean(placeOf(table, seat.at)) && hauntSources(table, placeOf(table, seat.at)).length > 0,
  });

  Object.assign(COUNT_OF, {
    '판정 합': (table) => {
      const result = table.test ? testResult(table) : nowTest(table);
      return result.fail ? 0 : result.total || 0;
    },
    '판정 난이도': (table) => nowTest(table).difficulty || 0,
    '승점 보통 적': (table) => table.victory.filter((code) => isFoeCode(code, '') && !hasTraitCode(code, 'Elite')).length,
    '조종 직업 수': (table, seat) =>
      new Set(seat.play.map((one) => (MKH.data.card(one.code) || {}).faction_code).filter((name) => name && !['neutral', 'mythos'].includes(name)))
        .size,
    '내 장소 동쪽 장소': (table, seat) => {
      const here = placeOf(table, seat.at);
      return here ? table.places.filter((place) => place.row === here.row && place.col > here.col).length : 0;
    },
    '내 장소 옆 빈 칸': (table, seat) => {
      const here = placeOf(table, seat.at);
      return here ? 4 - table.places.filter((place) => Math.abs(place.row - here.row) + Math.abs(place.col - here.col) === 1).length : 0;
    },
  });

  TAILED_COUNTS.push(
    [/^마른 특성 장소 (.+)$/, (table, seat, found) => table.places.filter((place) => !place.flood && hasTrait(place, found[1])).length],
    [/^더미 (\S+) 특성 (\S+)$/, (table, seat, found) => pileOf(table, found[1]).filter((code) => traitsFit(code, found[2].split('|'))).length],
  );

  Object.assign(CARD_EFFECTS, {
    muteCommitted: effectMuteCommitted,
    plainSkill: (table) => table.test && (table.test.plain = true),
    testLess: effectTestLess,
    allAgendaDoom: effectAllAgendaDoom,
    moveCol: effectMoveCol,
    assetDown: effectAssetDown,
    cartOnce: effectCartOnce,
    victoryFoeBack: effectVictoryFoeBack,
    victoryToDeck: effectVictoryToDeck,
    digPlace: effectDigPlace,
    pileCard: effectPileCard,
    topToPile: effectTopToPile,
    pileAcross: effectPileAcross,
    keyDownOne: effectKeyDownOne,
    directHit: effectDirectHit,
    myFloodUp: effectMyFloodUp,
    pickedPatrol: picked((table, seat, enemy) =>
      MKH.auto.patrol(enemy.code) ? patrolMoves(table, enemy) : hunterMoves(table, enemy, spotsOfSeats(table)),
    ),
    pickedCluesGone: effectPickedCluesGone,
    pickedDoomUp: effectPickedDoomUp,
    millOne: effectMillOne,
    milledIn: effectMilledIn,
    threadRes: effectThreadToken,
  });

  /* ── 조각 079994_reveal_rest.js — 폭로 판정에서 「실패하면」 뒤에 하는 일 ── */
  /* 12-22 10:50 망령 「차례대로 전부」: 판정만 열리고 실패 뒤가 손으로 남아 있던 재앙 142장이 함께 쓰는 일. 구문은 js/auto/01_effects_world_reveal.js. */

  /* 판정이 끝난 뒤 · 결정 뒤에는 공개한 줄의 차례(shown)를 잃는다 — 아직 줄에 있는 같은 번호의 카드(뒤에서부터)로 다시 찾는다. */
  function shownAgain(table, code) {
    const index = shownList(table).findLastIndex((one) => one.code === code && one.held);
    return index >= 0 ? { shown: index } : {};
  }

  /* 허물어지는 유적: 내 장소의 열쇠 · 그 장소 조사자들이 가진 열쇠와 같은 토큰. */
  function keysNearby(table, seat) {
    const here = placeOf(table, seat.at);
    const held = standingSeats(table).filter((one) => one.at === seat.at);
    return ((here && here.keys) || []).concat(held.flatMap((one) => one.keys || []));
  }

  function effectTestNoCommit(table, seat, item) {
    if (table.test) {
      table.test.noCommit = { seat: seat.id, code: item.code };
      autoLog(table, seat.name + ': 이 판정에는 카드를 올릴 수 없어요.');
    }
  }

  /* 올린 아이콘을 세는 다른 길(꿈꾸는 자의 저주 · 수면공포증 = 모두 맞음, 뒤집힌 각본 = 빼기). */
  function iconsNow(test, code, iconSkill) {
    const count = iconsOf(code, iconSkill);
    if (test.iconWay === 'minus') {
      return -count;
    }
    if (test.iconWay !== 'any') {
      return count;
    }
    const others = ['willpower', 'intellect', 'combat', 'agility'].filter((skill) => skill !== iconSkill);
    const wild = iconsOf(code, '');
    return count * 2 + others.reduce((sum, skill) => sum + iconsOf(code, skill) - wild, 0);
  }

  /* 조우 덱 위 n장: 공개하고 섞거나 버린다. 일을 하는 동안만 table.peeked 에 공개한 카드를 둔다. */
  function effectEncounterPeek(table, seat, item, effect) {
    const count = numberOf(table, seat, item, effect.count) || 0;
    const codes = effect.drop ? table.enc.deck.splice(0, count) : table.enc.deck.slice(0, count);
    if (!codes.length) {
      return;
    }
    if (effect.drop) {
      table.enc.discard.push(...codes);
    } else {
      table.enc.deck = shuffle(table.enc.deck);
    }
    autoLog(
      table,
      '조우 덱 위 ' + codes.length + '장을 ' + (effect.drop ? '버렸어요' : '공개하고 섞었어요') + ' — ' + codes.map(nameOf).join(', ') + '.',
    );
    table.peeked = codes;
    runEffects(table, seat, item, effect.effects);
    delete table.peeked;
  }

  function effectPeekDraw(table, seat, item, effect) {
    const fits = (code) => (MKH.data.card(code) || {}).type_code === 'enemy' && traitsFit(code, effect.traits);
    const foes = Array.from(new Set((table.peeked || []).filter(fits)));
    if (foes.length) {
      askOne(
        table,
        seat,
        item,
        foes.map((code) => ({ text: '「' + nameOf(code) + '」 뽑기', tile: { card: code }, effects: [{ op: 'drawCode', code }] })),
        '뽑을 적이 없어요.',
      );
    }
  }

  function effectDrawCode(table, seat, item, effect) {
    const zone = [table.enc.deck, table.enc.discard].find((cards) => cards.includes(effect.code));
    if (zone) {
      zone.splice(zone.indexOf(effect.code), 1);
      table.enc.deck = shuffle(table.enc.deck);
      drawThisFor(table, seat, effect.code);
    }
  }

  function effectDiscardStrike(table, seat) {
    const code = table.enc.discard.findLast((one) => (MKH.data.card(one) || {}).type_code === 'enemy');
    if (code) {
      enemyHits(table, { uid: '', code, damage: 0, at: seat.at, engaged: seat.id }, seat);
    }
  }

  /* 손에서 그 카드들을 버린다(판정에 올린 카드는 이미 자리가 정해져 있어 판정이 끝난 뒤에만 부른다). */
  function dropCodes(table, seat, fits, why) {
    const gone = seat.hand.filter((code, at) => fits(code) && !committedAt(table, seat, at));
    gone.forEach((code) => dropFromHand(table, seat, seat.hand.lastIndexOf(code)));
    if (!gone.length) {
      log(table, seat.name + ': ' + why + ' 버릴 카드가 손에 없어요.');
    }
  }

  function effectDropByCost(table, seat, item, effect) {
    const fits = (code) => {
      const card = MKH.data.card(code) || {};
      return ['event', 'asset'].includes(card.type_code) && card.cost === effect.cost;
    };
    dropCodes(table, seat, fits, '비용 ' + effect.cost + ' —');
  }

  function effectDropDear(table, seat, item) {
    const cost = (code) => (MKH.data.card(code) || {}).cost;
    const cards = seat.hand.filter((code, at) => Number.isFinite(cost(code)) && !committedAt(table, seat, at));
    const top = Math.max(...cards.map(cost));
    askOne(
      table,
      seat,
      item,
      Array.from(new Set(cards.filter((code) => cost(code) === top))).map((code) => ({
        text: '「' + nameOf(code) + '」 버리기',
        tile: { card: code },
        effects: [{ op: 'costDropOne', code }],
      })),
      '버릴 카드가 손에 없어요.',
    );
  }

  /* 적을 하나씩 n번 고른다: 고른 적은 다음 차례의 후보에서 빼고(「같은 적도」면 그대로, 「고르게」면 가장 적게 고른 적부터), 후보가 떨어지면 끝. */
  function timesPool(table, seat, item, effect) {
    const seen = effect.seen || [];
    const times = (enemy) => seen.filter((uid) => uid === enemy.uid).length;
    const all = foesWithin(table, seat, item, effect);
    if (effect.again === '같은 적도') {
      return all;
    }
    if (effect.again === '고르게') {
      return topEnemies(all, times, true);
    }
    return all.filter((enemy) => !times(enemy));
  }

  function nearSpot(table, pool, codes) {
    const spot = codes.length ? placesWith(table, codes)[0] : null;
    if (!spot) {
      return pool;
    }
    const far = distancesFrom(table, [spot]);
    return topEnemies(pool, (enemy) => (far.has(enemy.at) ? far.get(enemy.at) : Infinity), true);
  }

  function effectFoeTimes(table, seat, item, effect) {
    const left = numberOf(table, seat, item, effect.count) || 0;
    const pool = left > 0 ? nearSpot(table, timesPool(table, seat, item, effect), effect.near) : [];
    if (left > 0 && !pool.length && !effect.seen) {
      runEffects(table, seat, item, effect.none);
    }
    if (!pool.length) {
      return;
    }
    const next = (enemy) => Object.assign({}, effect, { count: String(left - 1), seen: (effect.seen || []).concat(enemy.uid) });
    askOne(
      table,
      seat,
      item,
      pool.map((enemy) => ({
        text: nameOf(enemy.code) + (left > 1 ? ' (남은 ' + left + '번)' : ''),
        tile: { enemy: enemy.uid },
        effects: [{ op: 'onFoe', uid: enemy.uid, effects: effect.effects }].concat(left > 1 ? next(enemy) : []),
      })),
      '맞는 적이 없어요.',
    );
  }

  /* 시나리오 더미로: 심연 위에 놓기 · 피험체 8L-08이 삼키기. */
  const PILE_ENDS = {
    위로: (cards, code) => cards.unshift(code),
    밑으로: (cards, code) => cards.push(code),
    '에 섞기': (cards, code) => {
      cards.push(code);
      shuffle(cards);
    },
  };

  function ontoPile(table, seat, code, effect) {
    PILE_ENDS[effect.where](pileOf(table, effect.name), code);
    moveLog(table, seat.name + ': 「' + nameOf(code) + '」을(를) 「' + pileLabel(effect.name) + '」 더미로 보냈어요.', code, { seat });
  }

  const effectAssetToPile = pickedAsset((table, owner, asset, effect) => {
    const lifted = liftZoneItem(table, owner, 'play', asset.uid);
    if (lifted) {
      table.bag.push(...(lifted.sealed || []));
      shedAttached(table, lifted);
      ontoPile(table, owner, lifted.code, effect);
    }
  });

  function effectHandToPile(table, seat, item, effect) {
    const free = seat.hand.filter((code, at) => !committedAt(table, seat, at));
    const count = Math.min(effect.count, free.length);
    if (!count) {
      log(table, seat.name + ': 손에 옮길 카드가 없어요.');
      return;
    }
    if (effect.random) {
      shuffle(free.slice())
        .slice(0, count)
        .forEach((code) => effectHandCodeToPile(table, seat, item, Object.assign({}, effect, { code })));
      return;
    }
    const rest = count > 1 ? [Object.assign({}, effect, { count: count - 1 })] : [];
    askOne(
      table,
      seat,
      item,
      Array.from(new Set(free)).map((code) => ({
        text: '「' + nameOf(code) + '」' + (count > 1 ? ' (남은 ' + count + '장)' : ''),
        tile: { card: code },
        effects: [Object.assign({}, effect, { op: 'handCodeToPile', code })].concat(rest),
      })),
      '손에 옮길 카드가 없어요.',
    );
  }

  function effectHandCodeToPile(table, seat, item, effect) {
    const at = seat.hand.lastIndexOf(effect.code);
    if (at >= 0) {
      seat.hand.splice(at, 1);
      ontoPile(table, seat, effect.code, effect);
    }
  }

  /* 골짜기 등불 · 창백한 등불: 조종하는 조사자에게서 떼어 다른 면으로 — 이어진 장소(여럿이면 고르기)나 그 적에. */
  function effectHeldFlipOff(table, seat, item, effect) {
    const holder = seatList(table).find((one) => one.play.some((card) => effect.codes.includes(card.code)));
    const card = holder && holder.play.find((one) => effect.codes.includes(one.code));
    const foe = effect.foe.length ? table.enemies.find((enemy) => effect.foe.includes(enemy.code)) : null;
    if (!card || (effect.foe.length && !foe)) {
      log(table, '알림 — 「' + nameOf(effect.codes[0]) + '」을(를) 조종하는 조사자가 없어(받을 적이 없어) 아무 일도 없어요.');
      return;
    }
    if (foe) {
      flipZoneItem(table, holder, 'play', card.uid);
      const lifted = liftZoneItem(table, holder, 'play', card.uid);
      attachToCard(table, foe, lifted.code, '');
      moveLog(table, '「' + nameOf(lifted.code) + '」을(를) 뒤집어 「' + nameOf(foe.code) + '」에 붙였어요.', lifted.code);
      return;
    }
    const here = placeOf(table, holder.at);
    askOne(
      table,
      seat,
      item,
      (here ? neighbors(table, here) : []).map((place) => ({
        text: '「' + nameOf(place.code) + '」에 놓기',
        tile: { place: place.uid },
        effects: [{ op: 'heldFlipAt', holder: holder.id, uid: card.uid, place: place.uid }],
      })),
      '이어진 장소가 없어요.',
    );
  }

  function effectHeldFlipAt(table, seat, item, effect) {
    const holder = table.seats[effect.holder];
    const place = placeOf(table, effect.place);
    flipZoneItem(table, holder, 'play', effect.uid);
    const lifted = place && liftZoneItem(table, holder, 'play', effect.uid);
    if (lifted) {
      place.attach = (place.attach || []).concat({ code: lifted.code, tokens: lifted.tokens || 0 });
      moveLog(table, '「' + nameOf(lifted.code) + '」을(를) 뒤집어 「' + nameOf(place.code) + '」에 놓았어요.', lifted.code, { place });
    }
  }

  /* 이 판정에서 공개한 피 토큰은 주머니로 돌아가지 않고 봉인된다. */
  function effectSealDrawn(table, seat, item, effect) {
    const room = Math.max(0, effect.most - (seat.blood || 0));
    const count = Math.min(room, (table.drawn || []).filter((token) => token === 'blood').length);
    Array.from({ length: count }).forEach(() => table.drawn.splice(table.drawn.indexOf('blood'), 1));
    if (count) {
      seat.blood = (seat.blood || 0) + count;
      autoLog(table, seat.name + ': 공개한 피 토큰 ' + count + '개를 봉인했어요(모두 ' + seat.blood + '개).');
    }
  }

  function effectGatherDoom(table, seat, item, effect) {
    const host = table.enemies.find((enemy) => effect.codes.includes(enemy.code));
    const foes = table.enemies.filter((enemy) => enemy.at && enemy !== host && hasTraitCode(enemy.code, effect.trait));
    if (!host) {
      log(table, '알림 — 「' + nameOf(effect.codes[0]) + '」이(가) 판에 없어요.');
      return;
    }
    const doom = foes.length ? sumBy(foes, (enemy) => enemy.doom || 0) : effect.least;
    foes.forEach((enemy) => (enemy.doom = 0));
    host.doom = (host.doom || 0) + doom;
    autoLog(table, '「' + nameOf(host.code) + '」에 파멸 +' + doom + '.');
  }

  function effectClueAway(table, seat, item, effect) {
    const here = placeOf(table, seat.at);
    const crowded = (place) => standingSeats(table).some((one) => one.at === place.uid);
    const pool = table.places.filter(
      (place) => place !== here && place.revealed && hasTrait(place, effect.trait) && !(effect.empty && crowded(place)),
    );
    const left = Math.min(numberOf(table, seat, item, effect.count) || 0, (here || {}).clues || 0);
    if (!left || !pool.length) {
      runEffects(table, seat, item, effect.none);
      return;
    }
    const rest = left > 1 ? [Object.assign({}, effect, { count: String(left - 1), none: [] })] : [];
    askOne(
      table,
      seat,
      item,
      pool.map((place) => ({
        text: nameOf(place.code) + (left > 1 ? ' (남은 ' + left + '개)' : ''),
        tile: { place: place.uid },
        effects: [{ op: 'clueMoved', from: here.uid, to: place.uid }].concat(rest),
      })),
      '옮길 장소가 없어요.',
    );
  }

  function effectClueMoved(table, seat, item, effect) {
    const from = placeOf(table, effect.from);
    const to = placeOf(table, effect.to);
    if (from && to && from.clues) {
      from.clues -= 1;
      to.clues = (to.clues || 0) + 1;
      autoLog(table, '「' + nameOf(from.code) + '」의 단서 1개를 「' + nameOf(to.code) + '」로 옮겼어요.');
    }
  }

  /* 황색의 표식 「덱에서 [광기] 약점을 찾아 뽑는다」. */
  function effectFindWeakness(table, seat, item, effect) {
    const codes = Array.from(new Set(seat.deck.filter((code) => isWeakness(code) && traitsFit(code, effect.traits))));
    askOne(
      table,
      seat,
      item,
      codes.map((code) => ({ text: '「' + nameOf(code) + '」 뽑기', tile: { card: code }, effects: [{ op: 'takeWeakness', code }] })),
      '덱에 그 약점이 없어요.',
    );
    shuffle(seat.deck);
  }

  function effectTakeWeakness(table, seat, item, effect) {
    const at = seat.deck.indexOf(effect.code);
    if (at >= 0) {
      seat.deck.splice(at, 1);
      seat.hand.push(effect.code);
      revealWeakness(table, seat, effect.code);
      noteDrawn(table, seat, effect.code);
    }
  }

  function effectDrawAside(table, seat, item, effect) {
    const at = table.aside.findIndex((code) => effect.codes.includes(code));
    if (at < 0) {
      log(table, '알림 — 따로 둔 카드에 「' + nameOf(effect.codes[0]) + '」이(가) 없어요.');
      return;
    }
    drawThisFor(table, seat, table.aside.splice(at, 1)[0]);
  }

  Object.assign(IF_CHECKS, {
    peeked: (table, seat, cond) =>
      (table.peeked || []).some((code) => (MKH.data.card(code) || {}).type_code === cond.type && traitsFit(code, cond.traits)),
    noAgenda: (table) => !table.agenda || table.agenda.done || !(table.agenda.codes || [])[table.agenda.at],
    foePlace: (table, seat) => Boolean(placeOf(table, seat.at)) && Boolean(bodyOf(table, placeOf(table, seat.at))),
    foeByMe: (table, seat, cond) => foesAt(table, seat.at).some((enemy) => cond.codes.includes(enemy.code)),
    markByMe: (table, seat) => Boolean((placeOf(table, seat.at) || {}).marks),
  });

  Object.assign(COUNT_OF, {
    '완료한 주요목적': (table) => (table.actName ? (table.actDecks || 1) - actDeckCount(table) : 0),
    '내 장소 열쇠': (table, seat) => ((placeOf(table, seat.at) || {}).keys || []).length,
    '손 모자란 수': (table, seat) => Math.max(0, countOf(table, seat, { code: '' }, '모자란 만큼') - seat.hand.length),
    '내 장소 조사자 단서': (table, seat) =>
      sumBy(
        standingSeats(table).filter((one) => one.at === seat.at),
        (one) => one.clues || 0,
      ),
    '정신력 두 배': (table, seat) => seatStat(seat, 'sanity') * 2,
    '조우 버린 더미': (table) => table.enc.discard.length,
    '위협 재앙': (table, seat) =>
      seat.threat.filter((one) => (MKH.data.card(one.code) || {}).type_code === 'treachery' && !isWeakness(one.code)).length,
  });
  TAILED_COUNTS.unshift(
    [
      /^걸음 (\S+)$/,
      (table, seat, found) => {
        const goal = placesWith(table, found[1].split('|'))[0];
        const steps = goal && seat.at ? distancesFrom(table, [goal]).get(seat.at) : undefined;
        return steps === undefined ? null : steps;
      },
    ],
    [/^조우 버린 더미 카드 (\S+)$/, (table, seat, found) => table.enc.discard.filter((code) => found[1].split('|').includes(code)).length],
    [/^판정 토큰 수 (\S+)$/, (table, seat, found) => (table.drawn || []).filter((token) => found[1].split('|').includes(token)).length],
    [/^주요사건 옆 (\S+)$/, (table, seat, found) => (table.agendaSide || []).filter((one) => found[1].split('|').includes(one.code)).length],
  );

  Object.assign(CARD_EFFECTS, {
    testNoCommit: effectTestNoCommit,
    testIcons: (table, seat, item, effect) => table.test && (table.test.iconWay = effect.way),
    encounterPeek: effectEncounterPeek,
    peekDraw: effectPeekDraw,
    drawCode: effectDrawCode,
    discardStrike: effectDiscardStrike,
    dropByCost: effectDropByCost,
    dropDear: effectDropDear,
    foeTimes: effectFoeTimes,
    assetToPile: effectAssetToPile,
    handToPile: effectHandToPile,
    handCodeToPile: effectHandCodeToPile,
    heldFlipOff: effectHeldFlipOff,
    heldFlipAt: effectHeldFlipAt,
    sealDrawn: effectSealDrawn,
    gatherDoom: effectGatherDoom,
    clueAway: effectClueAway,
    clueMoved: effectClueMoved,
    findWeakness: effectFindWeakness,
    takeWeakness: effectTakeWeakness,
    drawAside: effectDrawAside,
    myPlaceTurns: (table, seat) => {
      const here = placeOf(table, seat.at);
      if (here && enemyFaceOf(here.code)) {
        flipToEnemy(table, here);
      }
    },
  });
  /* ── 조각 0799_more_hooks.js — 장소 강제의 때 더(떠날 때 · 차례 시작 · 토큰 공개 · 탐사) · 판정 차이 조건 · 보급품 결정 ── */
  /* 12-20 망령 「남은 것 더 진행」(구문이 없던 185장 — 잊힌 시대 · 꿈을 먹는 자 · 카르코사 · 진홍색 열쇠 · 땅끝 …의 장소 강제):
     장소 카드의 「강제 <때>: …」를 그 장소에 선 조사자에게 — 떠날 때(옮긴 뒤 떠난 장소의 줄을 돈다 · 「이동을 취소」는 알림으로) · 차례를 거기서 시작할 때 ·
     거기서 판정하다 혼돈 토큰이 나왔을 때(조건 「토큰 a|b」 · 「조사 중」 · 「회피 중」) · 거기서 탐사할 때 · 탐사한 뒤. */
  function placeItem(place) {
    return { code: place.code, place: place.uid };
  }

  function leaveEffects(table, seat, fromUid) {
    const place = placeOf(table, fromUid);
    if (place && autoOn(table)) {
      runForced(table, seat, placeItem(place), '떠날 때');
    }
  }

  function turnBeginsHere(table, seat) {
    const place = placeOf(table, seat.at);
    if (place && autoOn(table)) {
      runForced(table, seat, placeItem(place), '차례 시작 여기');
    }
  }

  /* 판정 중 토큰이 나오면 판정하는 조사자가 선 장소의 「강제 토큰 공개:」(조건 「토큰 …」이 방금 나온 토큰을 본다 — table.lastToken). */
  function placeTokenForced(table, token) {
    const seat = table.test && table.seats[table.test.seat];
    const place = seat && placeOf(table, seat.at);
    if (!place || !autoOn(table)) {
      return;
    }
    table.lastToken = token;
    runForced(table, seat, placeItem(place), '토큰 공개');
    delete table.lastToken;
  }

  function exploreForced(table, seat, place, when) {
    if (place && autoOn(table)) {
      runForced(table, seat, placeItem(place), when);
    }
  }

  /* 판정 차이(성공이면 +, 실패면 − 모자란 수): endTest 가 조사 성공 뒤 · 조사 실패 강제 동안 table.lastMargin 에 적어 둔다. */
  function marginNow(table) {
    return typeof table.lastMargin === 'number' ? table.lastMargin : null;
  }

  Object.assign(FORCED_IF, {
    토큰: (table, item, seat, tokens) => Boolean(table.lastToken) && tokens.split('|').includes(table.lastToken),
    '조사 중': (table) => Boolean(table.test) && table.test.kind === 'investigate',
    '회피 중': (table) => Boolean(table.test) && table.test.kind === 'evade',
    '전투 또는 회피 중': (table) => Boolean(table.test) && ['fight', 'evade'].includes(table.test.kind),
    '판정 차이 이상': (table, item, seat, least) => marginNow(table) !== null && marginNow(table) >= Number(least),
    '판정 차이 이하': (table, item, seat, most) => marginNow(table) !== null && marginNow(table) >= 0 && marginNow(table) <= Number(most),
    '실패 차이 이상': (table, item, seat, least) => marginNow(table) !== null && marginNow(table) < 0 && -marginNow(table) >= Number(least),
    '내 열쇠 없음': (table, item, seat) => Boolean(seat) && !(seat.keys || []).length,
    '내 열쇠 있음': (table, item, seat) => Boolean(seat) && (seat.keys || []).length > 0,
    '적 단계': (table) => table.phase === ENEMY_PHASE,
    '내 장소 범람': (table, item, seat) => Boolean(seat) && ((placeOf(table, seat.at) || {}).flood || 0) > 0,
  });

  /* 「무시: <까닭>」 — 보급품(밧줄 · 분필 · 지도 …)이 있어 효과를 받지 않는 선택지. 탁자는 까닭만 적는다. */
  function effectIgnoreNote(table, seat, item, effect) {
    log(table, (seat ? seat.name + ': ' : '') + '「' + nameOf(item.code) + '」 효과를 받지 않아요(' + effect.why + ').');
  }

  /* 「손 n장만 남기기」 — 손이 n장이 될 때까지 골라 버린다(판 위 띠의 고르기). */
  function effectHandKeep(table, seat, item, effect) {
    /* 폭로 중인 약점 자신은 아직 손에 있지만 손으로 세지 않는다(12-22 기억상실). */
    const over = seat ? seat.hand.length - (item.fromHand ? 1 : 0) - effect.keep : 0;
    if (over > 0) {
      effectPick(table, seat, item, { scope: '', from: 'hand', count: over, trait: '', swarm: '', discard: true });
    }
  }

  function effectHorrorOverHand(table, seat, item, effect) {
    const over = seat ? Math.max(0, seat.hand.length - effect.over) : 0;
    if (over) {
      seat.horror += over;
      autoLog(table, seat.name + ': 손이 ' + effect.over + '장을 ' + over + '장 넘어 공포 ' + over + '(「' + nameOf(item.code) + '」).');
    }
  }

  /* 「토큰 공개해 a|b 이면: …」 — 판정 밖에서 혼돈 토큰 하나를 공개해 보고 곧바로 주머니에 둔다. 맞는 토큰이면 뒤의 일. */
  function effectTokenPeek(table, seat, item, effect) {
    if (!table.bag.length) {
      return;
    }
    const token = table.bag[Math.floor(Math.random() * table.bag.length)];
    const hit = effect.tokens.includes(token);
    autoLog(
      table,
      (seat ? seat.name + ': ' : '') +
        '「' +
        nameOf(item.code) +
        '」 — 혼돈 토큰 ' +
        (MKH.text.ICONS[token] || token) +
        (hit ? ' → 효과를 받아요.' : ' → 아무 일 없어요.'),
    );
    if (hit) {
      runEffects(table, seat, item, effect.effects);
    }
  }

  function effectActionOrHorror(table, seat) {
    if (!seat) {
      return;
    }
    if (seat.actions > 0) {
      seat.actions -= 1;
      autoLog(table, seat.name + ': 행동 1을 잃었어요.');
    } else {
      seat.horror += 1;
      autoLog(table, seat.name + ': 잃을 행동이 없어 공포 1.');
    }
  }

  /* 「조우 덱 위 버려 적이면 뽑기」(안뜰): 맨 위 한 장을 버리고, 적이면 그 적을 뽑는다. */
  function effectTopEnemyDraw(table, seat, item, effect) {
    const type = effect.type || 'enemy';
    const top = table.enc.deck.shift();
    if (!top) {
      return;
    }
    if ((MKH.data.card(top) || {}).type_code === type && seat) {
      autoLog(table, seat.name + ': 조우 덱 맨 위 「' + nameOf(top) + '」 — ' + (type === 'enemy' ? '적이라' : '재앙이라') + ' 뽑아요.');
      drawThisFor(table, seat, top);
      return;
    }
    table.enc.discard.push(top);
    autoLog(table, '조우 덱 맨 위 「' + nameOf(top) + '」을(를) 버렸어요.');
  }

  /* ── 유령(미완의 순환) ──
     12-20 망령 「시나리오 기믹들도 다 되고 있는건지 검토하고」: 장소의 「유령 — …」은 그 장소를 조사하다 실패하면, 또 카드 일 「유령 처리」(그림자 사냥개 · 안개 속의 형체 …)가
     내 장소에서 모두 한다. 그 장소의 카드 · 거기 있는 적(황천의 안개) · 장소에 붙은 카드 · 주요사건 옆 카드(어둠 속의 속삭임 — 모든 장소가 유령)의 「유령:」 줄. */
  function hauntSources(table, place) {
    const here = [placeItem(place)]
      .concat((place.attach || []).map((entry) => ({ code: entry.code || entry, place: place.uid })))
      .concat(table.enemies.filter((enemy) => enemy.at === place.uid).map((enemy) => ({ code: enemy.code, uid: enemy.uid })))
      .concat((table.agendaSide || []).map((item) => ({ code: item.code, uid: item.uid, side: true })));
    return here.filter((item) => MKH.auto.haunted(item.code).length);
  }

  function hauntsAt(table, seat, place) {
    const sources = place ? hauntSources(table, place) : [];
    if (!sources.length) {
      autoLog(table, seat.name + ': 「' + (place ? nameOf(place.code) : '?') + '」에는 유령 능력이 없어요.');
      return;
    }
    sources.forEach((item) =>
      MKH.auto.haunted(item.code).forEach((effects) => {
        if (effects.some((effect) => effect.op === 'unknown') || (table.test && hasTestEffect(effects))) {
          log(table, '알림 — 「' + nameOf(item.code) + '」의 유령 능력을 손으로 해 주세요.');
          return;
        }
        autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」 유령.');
        runEffects(table, seat, item, effects);
      }),
    );
  }

  /* 조사 실패: endTest → investigateFailedForced 다음에. */
  function hauntedOnFail(table) {
    const test = table.test;
    const place = test && test.kind === 'investigate' && placeOf(table, test.target);
    const seat = test && table.seats[test.seat];
    if (place && seat && autoOn(table) && hauntSources(table, place).length) {
      hauntsAt(table, seat, place);
    }
  }

  function effectHauntDo(table, seat) {
    if (seat) {
      hauntsAt(table, seat, placeOf(table, seat.at));
    }
  }

  /* 「자원 -n 모자란 만큼 공포」(트로피 전시실). */
  function effectResourceShortHorror(table, seat, item, effect) {
    const paid = Math.min(seat.resources, effect.count);
    seat.resources -= paid;
    seat.horror += effect.count - paid;
    autoLog(table, seat.name + ': 자원 ' + paid + ' 잃음' + (effect.count > paid ? ', 모자란 ' + (effect.count - paid) + '만큼 공포.' : '.'));
  }

  /* ── 감염(깨어난 악몽) ──
     12-20 망령 「시나리오 기믹들도 다 되고 있는건지 검토하고」: 「창궐이 시작된다」(06078)의 감염 주머니(해골 1 · 석판 4 · 추종자 2 — 혼돈 토큰이 아니다)와
     감염된 장소(place.infested — 카드의 피해 토큰 자리). 감염 판정은 주머니에서 하나를 꺼내 옆에 두고:
     해골 = 조우 덱 · 버린 더미의 [[거미]] 적을 조사자에게 가장 가까운 감염 장소에 출현(여럿이면 판 위 띠), 석판 = 그냥 둠,
     추종자 = 감염 장소와 이어진 장소 하나를 감염(하나면 저절로, 여럿이면 알림 → 장소 창 「감염시키기」) · 옆에 둔 추종자가 둘 이상이면 모두 주머니로. */
  const INFEST_BAG = ['skull', 'tablet', 'tablet', 'tablet', 'tablet', 'cultist', 'cultist'];

  function infestWords(tokens) {
    return tokens.map((token) => MKH.text.ICONS[token] || token).join(' ');
  }

  /* 세팅 일 「감염 시작 n( 3인이상 m)」: 단서가 가장 많은 장소 n곳을 감염시키고 주머니를 만든다. */
  function stepInfestStart(table, step) {
    const count = table.order.length >= 3 ? step.many : step.count;
    table.infest = { bag: INFEST_BAG.slice(), aside: [] };
    const ranked = table.places
      .filter((place) => place.revealed)
      .slice()
      .sort((left, right) => (right.clues || 0) - (left.clues || 0));
    const cut = ranked[count - 1] ? ranked[count - 1].clues || 0 : 0;
    const sure = ranked.filter((place) => (place.clues || 0) > cut);
    const tied = ranked.filter((place) => (place.clues || 0) === cut);
    if (sure.length + tied.length === count || !tied.length) {
      sure.concat(tied).forEach((place) => (place.infested = true));
      autoLog(
        table,
        '감염 시작 — ' +
          sure
            .concat(tied)
            .map((place) => '「' + nameOf(place.code) + '」')
            .join(' · ') +
          ' 감염. 감염 주머니: ' +
          infestWords(table.infest.bag) +
          '.',
      );
      return;
    }
    sure.forEach((place) => (place.infested = true));
    log(
      table,
      '알림 — 감염 주머니를 만들었어요. 단서가 가장 많은 장소가 같아요(' +
        tied.map((place) => '「' + nameOf(place.code) + '」').join(' · ') +
        ') — ' +
        (count - sure.length) +
        '곳을 골라 장소 창 「감염시키기」로 감염시켜 주세요.',
    );
  }

  /* 세팅 일 「감염 주머니에 넣기 <토큰> …」(감염이 퍼진다 — 해골 · 추종자). */
  function stepInfestAdd(table, step) {
    if (!table.infest) {
      table.infest = { bag: INFEST_BAG.slice(), aside: [] };
    }
    table.infest.bag.push(...step.tokens);
    autoLog(table, '감염 주머니에 ' + infestWords(step.tokens) + '을(를) 넣었어요.');
  }

  function isEnemyCode(code) {
    return (MKH.data.card(code) || {}).type_code === 'enemy';
  }

  function infestedPlaces(table) {
    return table.places.filter((place) => place.infested);
  }

  function infestSpider(table, seat) {
    const zone = [table.enc.deck, table.enc.discard].find((cards) => cards.some((code) => isEnemyCode(code) && hasTraitCode(code, 'Spider')));
    if (!zone) {
      log(table, '알림 — 조우 덱 · 버린 더미에 거미 적이 없어요.');
      return;
    }
    const code = zone.splice(
      zone.findIndex((one) => isEnemyCode(one) && hasTraitCode(one, 'Spider')),
      1,
    )[0];
    table.enc.deck = shuffle(table.enc.deck);
    const near = distancesFrom(
      table,
      standingSeats(table)
        .map((one) => placeOf(table, one.at))
        .filter(Boolean),
    );
    const infested = infestedPlaces(table).filter((place) => near.has(place.uid));
    const least = Math.min(...infested.map((place) => near.get(place.uid)));
    const spots = infested.filter((place) => near.get(place.uid) === least);
    const enemy = { uid: nextUid(table), code, damage: 0, exhausted: false, at: '', engaged: '' };
    if (spots.length === 1) {
      enemy.at = spots[0].uid;
      table.enemies.push(enemy);
      autoLog(table, '감염 — 「' + nameOf(code) + '」이(가) 「' + nameOf(spots[0].code) + '」에 출현했어요.');
      engageIfAlone(table, enemy, seat);
      return;
    }
    table.enemies.push(askSpawn(table, enemy, spots.length ? spots : table.places, '조사자에게 가장 가까운 감염 장소'));
  }

  function infestSpread(table) {
    const infested = infestedPlaces(table);
    const seen = new Set();
    const next = infested
      .flatMap((place) => neighbors(table, place))
      .filter((place) => !place.infested && !place.infestSealed && !seen.has(place.uid) && seen.add(place.uid));
    if (next.length === 1) {
      next[0].infested = true;
      autoLog(table, '감염 — 「' + nameOf(next[0].code) + '」이(가) 감염됐어요.');
    } else {
      log(
        table,
        '알림 — 감염이 퍼져요: ' +
          (next.length ? next.map((place) => '「' + nameOf(place.code) + '」').join(' · ') + ' 중 한 곳을 골라' : '이어진 장소를 골라') +
          ' 장소 창 「감염시키기」를 눌러 주세요.',
      );
    }
    const infest = table.infest;
    if (infest.aside.filter((token) => token === 'cultist').length >= 2) {
      infest.bag.push(...infest.aside);
      infest.aside = [];
      autoLog(table, '옆에 둔 감염 토큰을 모두 감염 주머니로 되돌렸어요.');
    }
  }

  /* 「감염 판정( 감염 장소면 석판은 해골)」 — 창궐(06083). */
  function infestTest(table, seat, tabletSkull) {
    const infest = table.infest;
    if (!infest || !infest.bag.length) {
      log(table, '알림 — 감염 주머니가 ' + (infest ? '비었어요.' : '아직 없어요(「창궐이 시작된다」 뒤에).'));
      return;
    }
    const [drawn] = infest.bag.splice(Math.floor(Math.random() * infest.bag.length), 1);
    infest.aside.push(drawn);
    const here = seat && placeOf(table, seat.at);
    const token = tabletSkull && drawn === 'tablet' && here && here.infested ? 'skull' : drawn;
    autoLog(
      table,
      (seat ? seat.name + ': ' : '') +
        '감염 판정 — ' +
        infestWords([drawn]) +
        (token !== drawn ? '(감염 장소라 해골로)' : '') +
        '. 남은 감염 토큰 ' +
        infest.bag.length +
        '개.',
    );
    if (token === 'skull') {
      infestSpider(table, seat);
    } else if (token === 'cultist') {
      infestSpread(table);
    }
  }

  function effectInfestTest(table, seat, item, effect) {
    infestTest(table, seat, effect.tabletSkull);
  }

  function stepInfestTest(table) {
    infestTest(table, table.seats[table.active] || table.seats[table.order[0]], false);
  }

  /* 장소 창 「감염시키기 · 감염 풀기」(손으로) · 「창궐을 억제하라」의 봉인(감염을 풀고 다시는 감염되지 않음). */
  function toggleInfest(table, place) {
    place.infested = !place.infested;
    log(table, '「' + nameOf(place.code) + '」 ' + (place.infested ? '감염됐어요.' : '감염을 풀었어요.'));
  }

  function effectInfestSeal(table, seat) {
    const place = placeOf(table, seat.at);
    if (place && place.infested) {
      place.infested = false;
      place.infestSealed = true;
      autoLog(table, seat.name + ': 「' + nameOf(place.code) + '」의 균열을 봉인했어요 — 이제 감염되지 않아요.');
    }
  }

  Object.assign(SETUP_STEPS, { infestStart: stepInfestStart, infestAdd: stepInfestAdd, infestTest: stepInfestTest });
  Object.assign(NEEDS, { needInfested: (table, card, effect, seat) => Boolean((placeOf(table, seat.at) || {}).infested) });
  Object.assign(NEED_WORDS, { needInfested: '감염된 장소에서만 써요' });

  /* ── 테켈리리 덱(땅끝 — 12-20 망령 「시나리오 기믹들도 다 되고 있는건지 검토하고」) ──
     캠페인 내내 쓰는 약점 덱: 펼 때 조사자 덱에 아직 없는 테켈리리 카드를 모두 섞어 더미 「테켈리리」로(맨 위 = codes[0]).
     조사자 덱에 섞은 카드는 seat.gained 에도 — 끝내기 창이 정산 칸의 얻은 카드로 넣는다(캠페인 동안 그 덱에 남는다).
     뽑으면 약점처럼 폭로(revealWeakness), 폭로 끝의 「테켈리리 덱 밑으로」가 더미 밑으로 돌려놓는다. */
  const TEKELI = '테켈리리';
  const TEKELI_SET = 'tekelili';

  function isTekeli(code) {
    return encounterSetOf(code) === TEKELI_SET;
  }

  function seatCards(seat) {
    return (seat.deck || []).concat(seat.hand || [], seat.discard || []);
  }

  /* 세팅 「테켈리리 덱 만들기 <번호>|…」: 카드마다 인쇄 장수에서 조사자 덱 · 손 · 버린 더미에 이미 있는 장수를 빼고 쌓는다. */
  function stepTekeliBuild(table, step) {
    const held = seatList(table).flatMap(seatCards);
    const codes = step.codes.flatMap((code) => {
      const copies = Number((MKH.data.card(code) || {}).quantity) || 1;
      const have = held.filter((other) => sameCard(other, code)).length;
      return Array.from({ length: Math.max(0, copies - have) }, () => code);
    });
    pileOf(table, TEKELI).splice(0, pileOf(table, TEKELI).length, ...shuffle(codes));
    autoLog(table, '테켈리리 덱 ' + codes.length + '장을 만들었어요(조사자 덱에 이미 있는 ' + (held.filter(isTekeli).length || 0) + '장 빼고).');
  }

  /* 덱에 무작위로 섞어 넣는다. */
  function shuffleInto(seat, code) {
    seat.deck.splice(Math.floor(Math.random() * (seat.deck.length + 1)), 0, code);
  }

  /* 동질적인 안개(08691)가 붙은 장소에서는 섞는 대신 뽑는다(돌려놓는 곳은 내 덱 밑). */
  function mistHere(table, seat) {
    const place = placeOf(table, seat.at);
    return Boolean(place && (place.attach || []).some((entry) => MKH.auto.tekeliMist((entry && entry.code) || entry)));
  }

  /* 「테켈리리 섞기 n|모자란 만큼( 못 섞은 만큼 공포| 못 섞으면 이 적의 공격| 못 섞은 만큼 피해 공포 +1)」 */
  function effectTekeliShuffle(table, seat, item, effect) {
    if (!seat) {
      return;
    }
    const want = effect.short ? (table.test ? shortfall(table) : 0) : effect.count;
    const pile = pileOf(table, TEKELI);
    const taken = pile.splice(0, Math.min(want, pile.length));
    if (taken.length && mistHere(table, seat)) {
      autoLog(table, seat.name + ': 동질적인 안개 — 테켈리리 ' + taken.length + '장을 섞는 대신 뽑아요.');
      taken.forEach((code) => tekeliReveal(table, seat, code, { ownBottom: true }));
    } else if (taken.length) {
      taken.forEach((code) => shuffleInto(seat, code));
      seat.gained = (seat.gained || []).concat(taken);
      autoLog(table, seat.name + ': 테켈리리 덱 맨 위 ' + taken.length + '장을 보지 않고 덱에 섞었어요(테켈리리 덱 ' + pile.length + '장).');
    }
    tekeliLack(table, seat, item, effect, want - taken.length);
  }

  /* 못 섞은(못 뽑은) 만큼: 공포 · 그 적의 공격 · 이번 공격 피해 · 공포 +1. */
  function tekeliLack(table, seat, item, effect, lack) {
    if (lack <= 0 || !effect.lack) {
      return;
    }
    if (effect.lack === 'horror') {
      seat.horror += lack;
      autoLog(table, seat.name + ': 테켈리리 덱이 모자라 공포 ' + lack + '.');
    } else if (effect.lack === 'hit') {
      seat.damage += lack;
      seat.horror += lack;
      autoLog(table, seat.name + ': 테켈리리 덱이 모자라 이번 공격 피해 · 공포 +' + lack + '.');
    } else if (itemEnemy(table, item)) {
      autoLog(table, '테켈리리 덱이 비어 「' + nameOf(item.code) + '」이(가) ' + seat.name + '을(를) 공격해요.');
      enemyHits(table, itemEnemy(table, item), seat);
    } else {
      const strike = MKH.data.card(item.code) || {};
      seat.damage += strike.enemy_damage || 0;
      seat.horror += strike.enemy_horror || 0;
      autoLog(
        table,
        '테켈리리 덱이 비어 「' + nameOf(item.code) + '」의 공격(피해 ' + (strike.enemy_damage || 0) + ' · 공포 ' + (strike.enemy_horror || 0) + ').',
      );
    }
  }

  /* 테켈리리 덱에서 한 장을 뽑아 폭로한다(손으로 받고 약점처럼 — revealWeakness). how = 돌려놓을 곳(내 덱 밑 · 내 덱에 섞기). */
  function tekeliReveal(table, seat, code, how = {}) {
    seat.hand.push(code);
    moveLog(table, seat.name + ': 테켈리리 「' + nameOf(code) + '」을(를) 뽑았어요.', '', { seat });
    table.tekeliHow = how;
    revealWeakness(table, seat, code);
    delete table.tekeliHow;
  }

  /* 테켈리리를 폭로하기 전(revealWeakness): 리버뷰 극장에 있거나 신성모독적인 환상이 위협 영역에 있으면 효과를 한 번 더(극장은 단서 1 발견) —
     덱에서 뽑았든 테켈리리 덱에서 뽑았든. 돌려놓기(「테켈리리 덱 밑으로」)는 한 번만. */
  function tekeliAgain(table, seat, code, effects) {
    if (!isTekeli(code)) {
      return;
    }
    const here = placeOf(table, seat.at);
    const theatre = Boolean(here && MKH.auto.tekeliTwice(here.code));
    const extra = (theatre ? 1 : 0) + seat.threat.filter((entry) => MKH.auto.tekeliTwice(entry.code)).length;
    const again = effects.filter((effect) => effect.op !== 'tekeliBottom');
    Array.from({ length: extra }).forEach(() => {
      autoLog(table, seat.name + ': 테켈리리 「' + nameOf(code) + '」 — 한 번 더 처리해요.');
      runEffects(table, seat, { code, fromHand: true }, again);
    });
    if (theatre) {
      effectDiscover(table, seat, { code: here.code }, { count: 1 });
    }
  }

  /* 「테켈리리 뽑기 n( 못 뽑으면 이 적의 공격)( 내 덱에 섞기)( 없으면 급증)」 */
  function effectTekeliDraw(table, seat, item, effect) {
    if (!seat) {
      return;
    }
    const pile = pileOf(table, TEKELI);
    const taken = pile.splice(0, Math.min(effect.count, pile.length));
    taken.forEach((code) => tekeliReveal(table, seat, code, { toDeck: effect.toDeck }));
    tekeliLack(table, seat, item, effect, effect.count - taken.length);
    if (effect.surge && !taken.length) {
      surgeFor(table, seat, item, '테켈리리를 뽑지 못해');
    }
  }

  /* 폭로 끝 「테켈리리 덱 밑으로」: 손(폭로 중)에서 테켈리리 덱 밑으로. 어수선한 기숙사에 있으면 내 덱에 다시 섞고, 동질적인 안개로 뽑은 것은 내 덱 밑,
     형언치 못할 것을 목도하다로 뽑은 것은 내 덱에 섞는다(「아무 조사자의 덱」 — 다른 덱이면 옮기기로). */
  function effectTekeliBottom(table, seat, item) {
    const at = seat ? seat.hand.lastIndexOf(item.code) : -1;
    if (at < 0) {
      return;
    }
    seat.hand.splice(at, 1);
    const how = table.tekeliHow || {};
    const here = placeOf(table, seat.at);
    if (how.ownBottom) {
      seat.deck.push(item.code);
      autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」을(를) 내 덱 밑에 놓았어요(동질적인 안개).');
    } else if (how.toDeck || (here && MKH.auto.tekeliKeep(here.code))) {
      shuffleInto(seat, item.code);
      autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」을(를) 테켈리리 덱 대신 내 덱에 다시 섞었어요.');
    } else {
      pileOf(table, TEKELI).push(item.code);
      tekeliLeaves(table, seat, item.code);
      autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」을(를) 테켈리리 덱 밑에 놓았어요.');
    }
  }

  /* 내 덱을 떠나 테켈리리 덱으로 간 카드: 이번에 얻은 것이면 정산에서 빼고, 시트의 덱에 있던 것이면 시트에서 빼라고 알린다. */
  function tekeliLeaves(table, seat, code) {
    const at = (seat.gained || []).lastIndexOf(code);
    if (at >= 0) {
      seat.gained.splice(at, 1);
      return;
    }
    log(
      table,
      '알림 — ' + seat.name + ': 시트 덱에 있던 「' + nameOf(code) + '」이(가) 테켈리리 덱으로 돌아갔어요. 시나리오가 끝나면 시트 덱에서 빼 주세요.',
    );
  }

  /* 「테켈리리 돌려놓기 덱|위 n( 하나)( 섞기)」: 내 덱(위 n장)에서 테켈리리를 찾아(하나 · 모두) 처리하지 않고 테켈리리 덱 밑으로(섞기면 테켈리리 덱에 섞음), 내 덱을 섞는다. */
  function tekeliReturn(table, seat, effect) {
    const range = effect.top ? seat.deck.slice(0, effect.top) : seat.deck.slice();
    const found = range.filter(isTekeli).slice(0, effect.one ? 1 : undefined);
    found.forEach((code) => {
      seat.deck.splice(seat.deck.indexOf(code), 1);
      tekeliLeaves(table, seat, code);
    });
    const pile = pileOf(table, TEKELI);
    pile.push(...found);
    if (effect.shuffle) {
      pile.splice(0, pile.length, ...shuffle(pile.slice()));
    }
    seat.deck = shuffle(seat.deck);
    autoLog(
      table,
      seat.name +
        ': 덱' +
        (effect.top ? ' 위 ' + effect.top + '장' : '') +
        '에서 테켈리리 ' +
        found.length +
        '장을 찾아 테켈리리 덱' +
        (effect.shuffle ? '에 섞고' : ' 밑에 놓고') +
        ' 덱을 섞었어요.',
    );
  }

  function effectTekeliReturn(table, seat, item, effect) {
    if (seat) {
      tekeliReturn(table, seat, effect);
    }
  }

  /* 이야기 카드(한밤중의 실종 — 갈라진 얼음 · 해부된 탐험가 …)의 「이야기: 테켈리리 돌려놓기 …」 — 차례인 조사자의 덱에서. */
  function storyTekeliReturn(table, ctx, found) {
    const seat = table.seats[table.active] || table.seats[table.order[0]];
    if (seat) {
      tekeliReturn(table, seat, MKH.auto.tekeliReturnSpec(found[0]));
    }
  }

  /* 세팅 「(남은 )조사자마다 테켈리리 섞기 n」(뒷면 — 「남은」이 없으면 쓰러진 조사자까지). */
  function stepTekeliEach(table, step) {
    (step.standing ? standingSeats(table) : seatList(table)).forEach((seat) => effectTekeliShuffle(table, seat, { code: '' }, { count: step.count }));
  }

  STORY_STEPS.push([/^테켈리리 돌려놓기 .+$/, storyTekeliReturn]);
  Object.assign(SETUP_STEPS, { tekeliBuild: stepTekeliBuild, tekeliEach: stepTekeliEach });

  /* 「행동 -1 다음 차례까지」: 남은 행동이 있고 차례를 마치지 않았으면 지금, 아니면 다음 정비에 채운 행동에서 덜어 둔다. */
  function effectActionDebt(table, seat) {
    if (seat.actions > 0 && !seat.done) {
      seat.actions -= 1;
      return;
    }
    seat.actionDebt = (seat.actionDebt || 0) + 1;
    autoLog(table, seat.name + ': 다음 차례에 행동 1을 잃어요.');
  }

  /* ── 신기루(땅끝 — 치명적인 신기루, 12-20 같은 검토) ──
     장소 줄 「신기루: n( 인원) <번호>|…」(괄호 안의 카드) · 「신기루 뒤집으면: <일>」(뒷면 이야기의 일 — 고르는 것은 「결정:」).
     미공개 면이 없어 판에 들어오면 바로 공개하고(펼 때는 조사자가 들어올 때), 괄호 안의 카드가 판 · 승점 더미에 있는 만큼 단서값을 신기루값씩 낮춘다.
     [신속] 그 장소의 조사자들이 신기루값만큼 단서를 모아 내고 뒤집는다 — 모두의 화면에 뒷면 창, 「신기루 뒤집으면」의 일. 괄호 안의 카드가 모두 나왔으면 사라진 신기루(못 뒤집음). */
  function mirageCount(table, mirage) {
    return mirage.value * (mirage.per ? Math.max(1, table.order.length) : 1);
  }

  /* 괄호 안의 카드 가운데 판(장소 · 적 · 조사자 영역) · 승점 더미에 있는 수. */
  function mirageShown(table, mirage) {
    const inPlay = (code) =>
      table.places.some((place) => sameCard(place.code, code)) ||
      table.enemies.some((enemy) => sameCard(enemy.code, code)) ||
      table.victory.some((other) => sameCard(other, code)) ||
      seatList(table).some((seat) => seat.play.some((item) => sameCard(item.code, code)));
    return mirage.codes.filter(inPlay).length;
  }

  /* 공개할 때의 단서(toggleReveal): 신기루 장소면 나와 있는 괄호 카드마다 신기루값씩 덜어 낸다. */
  function mirageClues(table, place, clues) {
    const mirage = MKH.auto.mirage(place.code);
    if (!mirage) {
      return clues;
    }
    const cut = mirageShown(table, mirage) * mirageCount(table, mirage);
    if (cut) {
      autoLog(
        table,
        '「' + nameOf(place.code) + '」 신기루 — 이미 나온 기억 ' + mirageShown(table, mirage) + '개만큼 단서값을 ' + cut + ' 낮췄어요.',
      );
    }
    return Math.max(0, clues - cut);
  }

  /* 판에 들어오는 신기루 장소는 공개 면으로(펼 때는 조사자가 아직 없어 들어갈 때 공개). */
  function mirageEnters(table, place) {
    if (MKH.auto.mirage(place.code) && table.order && table.order.length) {
      toggleReveal(table, place);
    }
    return place;
  }

  /* 장소 창 「신기루 뒤집기」를 띄울지: 신기루 장소 · 그 장소에 선 조사자 · 사라지지 않음. */
  function mirageOffer(table, place, seat) {
    const mirage = place && MKH.auto.mirage(place.code);
    if (!mirage || !seat || seat.at !== place.uid) {
      return null;
    }
    return { cost: mirageCount(table, mirage), gone: mirageShown(table, mirage) >= mirage.codes.length };
  }

  function mirageFlip(table, place, seat) {
    const offer = mirageOffer(table, place, seat);
    if (!offer) {
      return;
    }
    const pool = standingSeats(table)
      .filter((other) => other.at === place.uid)
      .reduce((sum, other) => sum + other.clues, 0);
    if (offer.gone || pool < offer.cost) {
      log(
        table,
        '알림 — 「' +
          nameOf(place.code) +
          '」: ' +
          (offer.gone ? '신기루가 사라져 다시 뒤집을 수 없어요.' : '이 장소의 조사자들 단서가 ' + offer.cost + '개 모자라요.'),
      );
      return;
    }
    groupPay(table, place.uid, offer.cost);
    const card = MKH.data.card(place.code) || {};
    if (card.back_link) {
      table.backShow = { code: card.back_link, from: place.code, stamp: Date.now() + ':' + Math.random().toString(36).slice(2, 6) };
    }
    log(table, seat.name + ': 「' + nameOf(place.code) + '」 신기루 — 단서 ' + offer.cost + '개를 모아 내고 뒤집었어요.');
    const effects = MKH.auto.mirageFlipEffects(place.code);
    if (effects.length && autoOn(table)) {
      runEffects(table, seat, placeItem(place), effects);
    } else {
      log(table, '알림 — 뒷면 글대로 해 주세요(신기루 장소는 다시 앞면으로).');
    }
  }

  /* 일 「판 일: <세팅 일>」 — 카드 효과 안에서 세팅 일을 한다(「여기」 = 이 카드의 장소). */
  function effectSceneStep(table, seat, item, effect) {
    if (effect.step.kind !== 'step') {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 「' + effect.text + '」은(는) 손으로 해 주세요.');
      return;
    }
    /* 12-20 「남은 것도 계속」: 적의 강제(어미 심해인 「이 장소에 출현」)면 그 적의 장소. */
    const place = hereOf(table, item) || placeOf(table, (seat || {}).at);
    const step = place ? hereStep(effect.step, place.code) : effect.step;
    if (stepApplies(table, step)) {
      SETUP_STEPS[step.op](table, step);
    }
  }

  /* 세팅 일 「장소 붙은 카드 버리기 <장소>」. */
  function stepShedPlaceAttach(table, step) {
    placesWith(table, step.codes).forEach((place) => {
      while ((place.attach || []).length) {
        moveAttached(table, place, 0, 'discard');
      }
    });
  }

  Object.assign(SETUP_STEPS, { shedPlaceAttach: stepShedPlaceAttach });

  /* ── 민간인(죽음과 혹서 — 12-20 같은 검토) ──
     장소 위의 자원 토큰 = 민간인(place.civilians). 구한 수 · 희생된 수는 탁자 수치 칸(구한 민간인 · 희생된 민간인 — 판 위 수치 칸에서 손으로도 고친다).
     장소 줄 「민간인 없으면 바꾸기」: 민간인이 다 떨어지면 따로 둔(더미의) 같은 이름 장소(버려진 판)로 바꾼다 — 토큰 · 조사자 · 적은 그대로. */
  const CIV_SAVED = '구한_민간인';
  const CIV_SLAIN = '희생된_민간인';

  function civCounter(table, name) {
    table.counters = table.counters || [];
    if (!table.counters.some((item) => item.name === name)) {
      table.counters.push({ name, value: 0 });
    }
    return table.counters.find((item) => item.name === name);
  }

  function civSlain(table) {
    return (table.counters || []).reduce((sum, item) => sum + (item.name === CIV_SLAIN ? item.value : 0), 0);
  }

  /* 세팅 「민간인 놓기 <수>」: 판의 장소마다(인원+1 등). */
  function stepCiviliansPlace(table, step) {
    const each = MKH.auto.count(step.count, Math.max(1, table.order.length));
    table.places.forEach((place) => (place.civilians = each));
    civCounter(table, CIV_SAVED);
    civCounter(table, CIV_SLAIN);
    autoLog(table, '장소마다 민간인 ' + each + '명을 놓았어요.');
  }

  /* 세팅 「민간인 희생 <수>」: 판의 모든 장소에서 고르게(많은 곳부터). */
  function stepCiviliansSlay(table, step) {
    let left = MKH.auto.count(step.count, Math.max(1, table.order.length));
    while (left > 0 && table.places.some((place) => place.civilians > 0)) {
      const most = table.places.filter((place) => place.civilians > 0).sort((a, b) => b.civilians - a.civilians)[0];
      civLose(table, most, CIV_SLAIN);
      left -= 1;
    }
    autoLog(table, '민간인이 고르게 희생됐어요(희생 ' + civSlain(table) + ').');
  }

  /* 장소의 민간인 하나를 구함 · 희생으로. 다 떨어지면 버려진 판으로. */
  function civLose(table, place, name) {
    place.civilians -= 1;
    civCounter(table, name).value += 1;
    if (!place.civilians && MKH.auto.civiliansSwap(place.code)) {
      civSwap(table, place);
    }
  }

  function civSwap(table, place) {
    const name = nameOf(place.code);
    const spare = (table.piles || [])
      .flatMap((pile) => pile.codes)
      .concat(table.aside)
      .find((code) => code !== place.code && nameOf(code) === name && !MKH.auto.civiliansSwap(code));
    if (!spare) {
      log(table, '알림 — 「' + name + '」에 민간인이 없어요. 버려진 판으로 손으로 바꿔 주세요.');
      return;
    }
    if (!takeFromPiles(table, spare)) {
      table.aside.splice(table.aside.indexOf(spare), 1);
    }
    table.aside.push(place.code);
    place.code = spare;
    autoLog(table, '「' + name + '」에 민간인이 남지 않아 버려진 판으로 바꿨어요.');
  }

  function effectCivRescue(table, seat) {
    const place = placeOf(table, seat.at);
    if (!place || !(place.civilians > 0)) {
      log(table, '알림 — ' + seat.name + ': 내 장소에 민간인이 없어요.');
      return;
    }
    const name = nameOf(place.code);
    civLose(table, place, CIV_SAVED);
    happen('민간인 구함', { seat: seat.id, place: place.uid });
    autoLog(table, seat.name + ': 「' + name + '」의 민간인 1명을 구했어요(구함 ' + civCounter(table, CIV_SAVED).value + ').');
  }

  /* 「민간인 희생 n」: 내 장소의 민간인. */
  function effectCivSlay(table, seat, item, effect) {
    const place = placeOf(table, (seat || {}).at);
    const count = Math.min(effect.count, (place && place.civilians) || 0);
    if (!count) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 내 장소에 민간인이 없어 희생되지 않았어요.');
      return;
    }
    const name = nameOf(place.code);
    Array.from({ length: count }).forEach(() => civLose(table, place, CIV_SLAIN));
    autoLog(table, '「' + name + '」의 민간인 ' + count + '명이 희생됐어요(희생 ' + civSlain(table) + ').');
    checkObjective(table);
  }

  /* 장소 창의 민간인 수 − +(손으로 — 구함 · 희생으로 세지 않음). */
  function setCivilians(place, by) {
    place.civilians = Math.max(0, (place.civilians || 0) + by);
  }

  Object.assign(SETUP_STEPS, { civiliansPlace: stepCiviliansPlace, civiliansSlay: stepCiviliansSlay });
  Object.assign(NEEDS, { needCivilians: (table, card, effect, seat) => ((placeOf(table, seat.at) || {}).civilians || 0) > 0 });
  Object.assign(NEED_WORDS, { needCivilians: '내 장소에 민간인이 있을 때만' });

  /* ── 공허(진홍색 열쇠 — 12-20 망령 「시나리오 기믹들도 다 되고 있는건지 검토하고」) ──
     「약점이 아닌 카드를 비플레이 상태로 따로 둔다, 공허로」: 탁자 `table.hollows` [{ uid, code, owner }](주인 = 그 카드의 조사자),
     효과로 게임에서 뺀 공허는 `table.hollowGone`(시나리오 끝의 추방이 함께 센다). 따로 둔 카드 칸 옆 「공허」 창에서 손으로도 옮긴다. */
  function addHollow(table, seat, code) {
    table.hollowOn = true;
    table.hollows = (table.hollows || []).concat({ uid: nextUid(table), code, owner: seat.id });
  }

  function ownedHollows(table, seat) {
    return (table.hollows || []).filter((one) => one.owner === seat.id);
  }

  function hollowWho(table, one) {
    return (table.seats[one.owner] || {}).name || '?';
  }

  function stepHollowOn(table) {
    table.hollowOn = true;
  }

  /* 「덱 위 공허로( 이 적 치유)」: 덱 맨 위를 보고 약점이 아니면 공허로(인과를 벗어난 존재 · 공허 키메라 · 패러다임 말소자 · 석상의 광야 · 살얼음판). */
  function effectDeckTopHollow(table, seat, item, effect) {
    const code = seat.deck[0];
    if (!code) {
      log(table, '알림 — ' + seat.name + ': 덱이 비어 공허로 둘 카드가 없어요.');
      return;
    }
    if (isWeakness(code)) {
      autoLog(table, seat.name + ': 덱 맨 위 「' + nameOf(code) + '」은(는) 약점이라 그대로 둬요.');
      return;
    }
    seat.deck.shift();
    addHollow(table, seat, code);
    autoLog(table, seat.name + ': 덱 맨 위 「' + nameOf(code) + '」을(를) 공허로 따로 뒀어요(공허 ' + ownedHollows(table, seat).length + ').');
    const enemy = effect.heal && itemEnemy(table, item);
    const cost = Number((MKH.data.card(code) || {}).cost) || 0;
    if (enemy && cost && enemy.damage) {
      const healed = Math.min(cost, enemy.damage);
      enemy.damage -= healed;
      autoLog(table, '「' + nameOf(enemy.code) + '」의 피해를 ' + healed + ' 치유했어요(공허의 비용 ' + cost + ').');
    }
  }

  /* 「공허 돌려주기( 게임에서 빼기)( n)」: 따로 둔 공허를 골라 주인 손으로(앵커리지 · 하르디네스) — 고르는 것은 이 효과를 쓴 조사자. */
  function effectHollowReturn(table, seat, item, effect) {
    const count = Math.min(effect.count, (table.hollows || []).length);
    if (!count) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: 따로 둔 공허가 없어요.');
      return;
    }
    pushDecide(table, seat, item, { pick: { from: 'hollows', gone: effect.gone }, left: count });
  }

  function hollowChoices(table) {
    return (table.hollows || []).map((one) => ({ text: nameOf(one.code) + ' — ' + hollowWho(table, one), ref: one.uid }));
  }

  /* 공허 하나를 꺼내 주인 손으로 · 게임 밖(hollowGone)으로. */
  function takeHollow(table, uid, gone) {
    const one = (table.hollows || []).find((entry) => entry.uid === uid);
    if (!one) {
      return null;
    }
    table.hollows = table.hollows.filter((entry) => entry !== one);
    const owner = table.seats[one.owner];
    if (gone) {
      table.hollowGone = (table.hollowGone || []).concat(one);
    } else if (owner) {
      owner.hand.push(one.code);
    }
    return one;
  }

  function hollowTaken(table, seat, uid, gone) {
    const one = takeHollow(table, uid, gone);
    if (one) {
      log(
        table,
        seat.name + ': 공허 「' + nameOf(one.code) + '」을(를) ' + (gone ? '게임에서 뺐어요.' : hollowWho(table, one) + '의 손으로 돌려줬어요.'),
      );
    }
    return Boolean(one);
  }

  /* 「올린 카드 모두 공허로」(춤추는 광기 석판): 판정을 끝낼 때 올린 약점 아닌 카드를 버리지 않고 공허로 — endTest 가 묻는다. */
  function effectCommittedToHollow(table) {
    if (table.test) {
      table.test.toHollow = true;
    }
  }

  function committedHollow(table, handIndex, code) {
    return Boolean(table.test && table.test.toHollow && !isWeakness(code));
  }

  /* 주요사건 「공허 한도: n(인원) 빼기 m(인원)」: 따로 둔 공허가 n 이상이면 대표 조사자가 m 장을 골라 게임에서 빼고 이 주요사건에 파멸 1(넘길 수 있음).
     고르기가 걸린 동안은 다시 걸지 않는다(checkObjective 마다 본다). */
  function hollowCapCheck(table) {
    const code = table.agenda && !table.agenda.done && (table.agenda.codes || [])[table.agenda.at];
    const cap = code && MKH.auto.hollowCap(code);
    const people = Math.max(1, table.order.length);
    if (!cap || !autoOn(table) || (table.hollows || []).length < cap.at * (cap.atEach ? people : 1)) {
      return;
    }
    if ((table.decides || []).some((entry) => entry.pick && entry.pick.cap)) {
      return;
    }
    const lead = table.seats[table.order[0]];
    const take = Math.min(cap.take * (cap.takeEach ? people : 1), table.hollows.length);
    pushDecide(table, lead, { code }, { pick: { from: 'hollows', gone: true, cap: true }, left: take });
    autoLog(
      table,
      '「' +
        nameOf(code) +
        '」 강제 — 공허가 ' +
        table.hollows.length +
        '장이라 ' +
        lead.name +
        '이(가) ' +
        take +
        '장을 골라 게임에서 빼요(판 위 띠 「고르기」).',
    );
    effectDoom(table, lead, { code }, { by: 1, advance: true });
  }

  /* 세팅 「공허 모두 게임에서 빼고 추방」(눈의 배신 · 절멸): 남은 공허를 모두 빼고, 이 시나리오에서 뺀 공허 가운데 조사자마다 경험치가 가장 높은 것을 추방(seat.exiled).
     경험치가 같은 것이 여럿이면 탁자가 고르지 않고 알린다. 기록지 「존재에서 지워짐」은 사람이. */
  function stepHollowExile(table) {
    table.hollowGone = (table.hollowGone || []).concat(table.hollows || []);
    table.hollows = [];
    seatList(table).forEach((seat) => {
      const mine = table.hollowGone.filter((one) => one.owner === seat.id);
      const xpOf = (one) => Number((MKH.data.card(one.code) || {}).xp) || 0;
      const top = mine.length ? Math.max(...mine.map(xpOf)) : -1;
      const tied = mine.filter((one) => xpOf(one) === top);
      if (!mine.length) {
        return;
      }
      if (new Set(tied.map((one) => nameOf(one.code))).size > 1) {
        log(
          table,
          '알림 — ' +
            seat.name +
            ': 경험치가 가장 높은(' +
            top +
            ') 공허가 여럿이에요(' +
            tied.map((one) => '「' + nameOf(one.code) + '」').join(' · ') +
            ') — 하나를 골라 추방해 주세요(옮기기 · 끝내기 창).',
        );
        return;
      }
      seat.exiled = (seat.exiled || []).concat(tied[0].code);
      autoLog(table, seat.name + ': 공허 「' + nameOf(tied[0].code) + '」(경험치 ' + top + ')을(를) 추방했어요.');
    });
    log(table, '알림 — 기록지에 「존재에서 지워짐:」과 추방된 고유 카드 이름을 적어 주세요.');
  }

  Object.assign(SETUP_STEPS, { hollowOn: stepHollowOn, hollowExile: stepHollowExile });

  /* 공허 창(손으로): 주인 손 · 주인 덱에 섞기 · 게임에서 빼기. */
  function hollowByHand(table, uid, how) {
    const one = (table.hollows || []).find((entry) => entry.uid === uid);
    const owner = one && table.seats[one.owner];
    if (!one) {
      return;
    }
    if (how === 'deck' && owner) {
      table.hollows = table.hollows.filter((entry) => entry !== one);
      owner.deck = shuffle(owner.deck.concat(one.code));
      log(table, '공허 「' + nameOf(one.code) + '」을(를) ' + owner.name + '의 덱에 섞었어요.');
      return;
    }
    hollowTaken(table, owner || { name: '?' }, uid, how === 'gone');
  }

  /* 손 카드 · 플레이 영역 카드 창의 「공허로 따로 두기」(손으로 — 카드 글대로 고른 것). */
  function hollowFromSeat(table, seatId, where, ref) {
    const seat = table.seats[seatId];
    if (!seat) {
      return;
    }
    let code = '';
    if (where === 'hand') {
      code = seat.hand.includes(ref) ? pickFromHand(table, seat, ref) : '';
    } else {
      const item = seat.play.find((one) => one.uid === ref);
      if (item) {
        seat.play = seat.play.filter((one) => one !== item);
        shedAttached(table, item);
        code = item.code;
      }
    }
    if (code) {
      addHollow(table, seat, code);
      log(table, seat.name + ': 「' + nameOf(code) + '」을(를) 공허로 따로 뒀어요(공허 ' + ownedHollows(table, seat).length + ').');
    }
  }

  /* 패러다임 말소자 「그 뒤 당신이 소유한 따로 둔 공허가 3장 이상이면」. */
  Object.assign(FORCED_IF, { '내 공허 이상': (table, item, seat, count) => Boolean(seat) && ownedHollows(table, seat).length >= Number(count) });

  /* 12-20 12:09 망령 「열쇠 같은 카드 앞면 뒷면 뒤집을 수 있어?」: 양면 카드(진홍색 열쇠의 안정 · 불안정 면 09519a ↔ 09519b, 행운의 원천 88045 ↔ 88045b …)를 손으로 뒤집는다.
     다른 면이 제 번호를 가진 카드만(back_link, 또는 그 면을 back_link 로 가리키는 카드) — 그림만 있는 뒷면은 「뒷면 크게 보기」로 본다. 변환(Shift)의 글은 사람이 한다. */
  let faceOwners = null;

  function otherFace(code) {
    const card = MKH.data.card(code);
    if (!card) {
      return '';
    }
    if (card.back_link && MKH.data.card(card.back_link)) {
      return card.back_link;
    }
    if (!faceOwners) {
      faceOwners = new Map();
      (MKH.data.state.byCode || new Map()).forEach((one) => one.back_link && faceOwners.set(one.back_link, one.code));
    }
    return faceOwners.get(code) || '';
  }

  /* 두 면 이름이 같으면(열쇠) 앞면 · 뒷면으로 적는다 — 뒷면 = 다른 카드의 back_link 가 가리키는 면. */
  function flipLog(table, from, to, where) {
    /* 12-20 데이곤(07292a 에는 back_link 가 없다): 번호 끝 글자가 a/b 면 그것으로, 아니면 back_link 로. */
    const tail = /([ab])$/.exec(to);
    const side = tail ? (tail[1] === 'b' ? '뒷면' : '앞면') : MKH.data.card(from).back_link === to ? '뒷면' : '앞면';
    const words = nameOf(from) === nameOf(to) ? '을(를) ' + side + '으로' : '을(를) 다른 면 「' + nameOf(to) + '」(으)로';
    log(table, where + '「' + nameOf(from) + '」' + words + ' 뒤집었어요.');
  }

  /* 플레이 · 위협 영역의 카드. */
  function flipZoneItem(table, seat, zone, uid) {
    const item = zoneItem(seat, zone, uid);
    const to = item && otherFace(item.code);
    if (to) {
      flipLog(table, item.code, to, seat.name + ': ');
      item.code = to;
    }
  }

  /* 장소에 붙은 카드(place.attach — 칸이 번호 그대로인 옛 꼴도). */
  function flipPlaceAttached(table, placeUid, index) {
    const place = placeOf(table, placeUid);
    const item = place && (place.attach || [])[index];
    const code = item && (item.code || item);
    const to = code && otherFace(code);
    if (item && item.veiled) {
      unveilAt(table, placeUid, index);
      return;
    }
    if (!to) {
      return;
    }
    flipLog(table, code, to, '「' + nameOf(place.code) + '」에 붙은 ');
    if (typeof item === 'string') {
      place.attach[index] = to;
    } else {
      item.code = to;
    }
  }

  /* 적 · 자산에 붙은 카드(적이 쥔 열쇠). */
  function flipCardAttached(table, target, index) {
    const host = cardHost(table, target);
    const attached = host && (host.attached || [])[index];
    const to = attached && otherFace(attached.code);
    if (to) {
      flipLog(table, attached.code, to, '「' + nameOf(host.code) + '」에 붙은 ');
      attached.code = to;
    }
  }

  /* 12-20 망령 「계속 해」(적 강제): 「이 적을 회피한 뒤 · 회피당한 뒤」(루스 터너 승점 · 밤의 기수 버리기) — 판정 회피 · 판정 없는 회피 모두. */
  function evadedForced(table, seat, enemy) {
    if (autoOn(table) && seat && table.enemies.includes(enemy)) {
      runForced(table, seat, { code: enemy.code, uid: enemy.uid }, '회피당하면');
    }
    if (seat && enemy) {
      happen('적 회피', { seat: seat.id, place: seat.at, enemy: enemy.uid, foe: enemy.code });
    }
  }

  /* 12-20 망령 「남은 것도 계속」(적 강제): 「이 공격은 피해 · 공포 +n」 — 「강제 공격할 때」가 적어 두면 enemyHits 가 이 공격에 더하고 지운다. */
  function effectAttackExtra(table, seat, item, effect) {
    const extra = (table.attackExtra = table.attackExtra || {});
    extra[effect.take] = (extra[effect.take] || 0) + effect.count;
    autoLog(table, '「' + nameOf(item.code) + '」 — 이 공격은 ' + (effect.take === 'damage' ? '피해' : '공포') + ' +' + effect.count + '.');
  }

  /* 「무리 +n 특성|이름 X」: 판의 무리 적(밑에 무리 카드를 둔 숙주) 가운데 그 특성 · 그 카드마다 무리 카드를 더한다(고대의 주그 · 렝 거미). */
  function effectSwarmMore(table, seat, item, effect) {
    const hosts = table.enemies.filter(
      (enemy) => Array.isArray(enemy.swarm) && (effect.byName ? enemy.code === effect.who : hasTraitCode(enemy.code, effect.who.replace(/_/g, ' '))),
    );
    hosts.forEach((enemy) => addSwarmCards(table, enemy, effect.count));
    if (!hosts.length) {
      autoLog(table, '「' + nameOf(item.code) + '」 — 무리 카드를 더할 적이 판에 없어요. 그때의 일은 카드 글대로 해 주세요.');
    }
  }

  /* 「이 적 파멸 장소로」: 쓰러진 이 적에 있던 파멸(defeatEnemy 가 item.doom 으로 넘긴다)을 그 장소에. */
  function effectDoomToPlace(table, seat, item) {
    const place = hereOf(table, item);
    const doom = item.doom || 0;
    if (place && doom) {
      place.doom = (place.doom || 0) + doom;
      autoLog(table, '「' + nameOf(item.code) + '」 — 파멸 ' + doom + '개를 「' + nameOf(place.code) + '」에 옮겼어요.');
    }
  }

  /* 「특성 적 모두 피해 -n X( 이 적 빼고)」: 판의 그 특성 적을 모두 치유. */
  function effectHealTrait(table, seat, item, effect) {
    table.enemies
      .filter((enemy) => enemy.damage && hasTraitCode(enemy.code, effect.trait.replace(/_/g, ' ')) && !(effect.notSelf && enemy.uid === item.uid))
      .forEach((enemy) => {
        enemy.damage = Math.max(0, enemy.damage - effect.count);
        autoLog(table, '「' + nameOf(enemy.code) + '」 — 피해 ' + effect.count + ' 치유(남은 피해 ' + enemy.damage + ').');
      });
  }

  /* 카드 줄 「받는 피해 최대 n( 공격만)」(털갈이하는 혼종 조류 · 혼종 말 · 혼종 가재 낮): 한 번에 받는 피해를 줄인다. attack = 판정 공격인지. */
  function cappedDamage(table, enemy, given, attack) {
    const eased = given > 0 && attack && autoOn(table) ? alwaysSum(table, alwaysForFoe(table, enemy, null), 'taken') : 0;
    const amount = Math.max(0, given + eased) + (given > 0 ? enemy.nextHurt || 0 : 0);
    if (given > 0) {
      delete enemy.nextHurt;
    }
    const cap = autoOn(table) && MKH.auto.damageCap(enemy.code);
    if (!cap || (cap.attackOnly && !attack) || amount <= cap.most) {
      return amount;
    }
    autoLog(table, '「' + nameOf(enemy.code) + '」 — 받는 피해 ' + amount + ' → ' + cap.most + '(카드 효과).');
    return cap.most;
  }

  /* 12-20 15:56 망령 「없으면 진행이 불가하거나 심각하게 불편한 것들 … 수동 조작이 불가한 것들」: 판의 적 · 장소를 다른 면(제 번호가 있는 면)으로 뒤집기 —
     데이곤 · 하이드라 · 크툴루 · 낮/밤 혼종 · 기생충 / 혼령 면 장소(죄의 대가) · 크느 얀의 아가리 · 진창 소택지 …. 피해 · 파멸 · 단서 · 교전 · 붙은 카드는 그대로 두고, 뒤집힐 때의 글은 사람이 한다. */
  function flipFaceOf(code, type) {
    const to = otherFace(code);
    return to && (MKH.data.card(to) || {}).type_code === type ? to : '';
  }

  function flipEnemy(table, uid) {
    const enemy = table.enemies.find((item) => item.uid === uid);
    const to = enemy && flipFaceOf(enemy.code, 'enemy');
    if (to) {
      flipLog(table, enemy.code, to, '판의 적 ');
      enemy.code = to;
    }
  }

  function flipPlace(table, uid) {
    const place = placeOf(table, uid);
    const to = place && flipFaceOf(place.code, 'location');
    if (to) {
      flipLog(table, place.code, to, '장소 ');
      place.code = to;
      place.revealed = true;
    }
  }

  /* 12-20 15:56 망령 「수동 조작이 불가한 것들」: 두 장소 사이의 방벽(깊은 곳으로 · 기나긴 밤 …). 양쪽 장소의 place.barriers[상대 uid] 에 같은 수를 둔다.
     판의 길 위에 수를 그리고(js/locmap.js linesSvg), 이동 행동으로는 건너지 못한다(moveSeat — 「행동 없이 이동」은 손으로 넘을 때). 놓고 치우는 것은 사람이. */
  function barrierBetween(table, fromUid, toUid) {
    const place = placeOf(table, fromUid);
    return ((place && place.barriers) || {})[toUid] || 0;
  }

  function setBarrier(table, fromUid, toUid, by) {
    const ends = [placeOf(table, fromUid), placeOf(table, toUid)];
    if (!ends[0] || !ends[1]) {
      return;
    }
    const count = Math.max(0, barrierBetween(table, fromUid, toUid) + by);
    ends.forEach((place, index) => {
      const other = ends[1 - index].uid;
      place.barriers = Object.assign({}, place.barriers);
      if (count) {
        place.barriers[other] = count;
      } else {
        delete place.barriers[other];
      }
    });
    log(table, '「' + nameOf(ends[0].code) + '」 ↔ 「' + nameOf(ends[1].code) + '」 사이 방벽 ' + count + '개.');
  }

  /* 방벽을 놓을 수 있는 상대: 이어진 장소 + 이미 방벽이 있는 장소. */
  function barrierSides(table, place) {
    const linked = neighbors(table, place).map((other) => other.uid);
    const held = Object.keys(place.barriers || {});
    return table.places.filter((other) => other !== place && (linked.includes(other.uid) || held.includes(other.uid)));
  }

  /* 12-20 16:24 망령 「계 속 계 속 해」(손 조작 빈 곳): 추격 영역 — 잊힌 시대 요스의 심연 · 헴록 베일 뒤틀린 숲의 판 밖 적 자리(약 20장이 「추격 중인 적 가운데
     회피가 가장 높은 적을 찾아 출현」 · 「판의 적을 모두 추격 영역으로」). 탁자 table.pursuit [적 그대로 — 피해 · 파멸은 남기고 교전 · 소진만 푼다].
     붙은 카드 · 무리는 판을 떠날 때처럼 버린다. 같은 수치가 여럿이면 탁자가 고르지 않고 알린다(추격 영역 창에서 고른다). */
  const PURSUIT_STATS = { 회피: 'evade', 전투: 'fight', 체력: 'health' };

  function toPursuit(table, uid) {
    const enemy = table.enemies.find((item) => item.uid === uid);
    if (!enemy) {
      return false;
    }
    shedAttached(table, enemy);
    shedSwarm(table, enemy);
    table.enemies = table.enemies.filter((item) => item !== enemy);
    table.pursuit = (table.pursuit || []).concat([Object.assign({}, enemy, { at: '', engaged: '', exhausted: false })]);
    table.pursuitOn = true;
    moveLog(table, '「' + nameOf(enemy.code) + '」을(를) 추격 영역으로 옮겼어요.', enemy.code);
    return true;
  }

  /* 판 밖의 카드(따로 둔 카드 · 조우 덱 · 버린 더미 · 승점)를 추격 영역에 새 적으로 — 옮기기 갈 곳 「추격 영역」과 세팅 일. */
  function codeToPursuit(table, code) {
    table.pursuit = (table.pursuit || []).concat([{ uid: nextUid(table), code, damage: 0, exhausted: false, at: '', engaged: '' }]);
    table.pursuitOn = true;
    return '추격 영역';
  }

  /* 추격 영역의 적을 그 장소에 출현 — seatId 가 있고 그 조사자가 거기 있으면 그 조사자와 교전, 아니면 규칙대로(engageIfAlone). */
  function fromPursuit(table, uid, placeUid, seatId = '') {
    const enemy = (table.pursuit || []).find((item) => item.uid === uid);
    const place = placeOf(table, placeUid);
    if (!enemy || !place) {
      return false;
    }
    const seat = table.seats[seatId];
    table.pursuit = table.pursuit.filter((item) => item !== enemy);
    enemy.at = place.uid;
    enemy.engaged = seat && seat.at === place.uid ? seat.id : '';
    table.enemies.push(enemy);
    log(
      table,
      '추격 영역의 「' +
        nameOf(enemy.code) +
        '」이(가) 「' +
        nameOf(place.code) +
        '」에 출현했어요' +
        (enemy.engaged ? ' — ' + seat.name + '와(과) 교전.' : '.'),
    );
    if (!enemy.engaged) {
      engageIfAlone(table, enemy, null);
    }
    return true;
  }

  /* 「추격 중인 적 가운데 회피가 가장 높은 적」: 그 수치가 가장 높은(낮은) 적들 — 여럿이면 부른 쪽이 고르게 한다. */
  function pursuitPick(table, stat, dir) {
    const field = PURSUIT_STATS[stat];
    const value = (enemy) => foePrinted(table, enemy, field);
    const list = table.pursuit || [];
    if (!list.length) {
      log(table, '알림 — 추격 영역에 적이 없어요.');
      return [];
    }
    const best = (dir === '최저' ? Math.min : Math.max)(...list.map(value));
    return list.filter((enemy) => value(enemy) === best);
  }

  /* 세팅 일 「추격 영역으로 판의 적 모두( 교전 안 한)( 특성 장소 <영어>)」(요스의 심연 다음 깊이 · 버티는 어디 있지?) · 「추격 영역으로 <카드>」(판 · 판 밖 어디서든). */
  function stepPursuitAll(table, step) {
    /* 12-20 헴록 베일 깊어지는 어둠 「어둠(Dark) 장소의, 교전하지 않은 적」: 특성 장소 X. */
    table.enemies
      .filter((enemy) => !step.unengaged || !enemy.engaged)
      .filter((enemy) => !step.trait || hasTrait(placeOf(table, enemy.at) || { code: '' }, step.trait))
      .map((enemy) => enemy.uid)
      .forEach((uid) => toPursuit(table, uid));
    table.pursuitOn = true;
  }

  function stepPursuitCard(table, step) {
    const enemy = table.enemies.find((item) => sameCard(item.code, step.code));
    if (enemy) {
      toPursuit(table, enemy.uid);
      return;
    }
    const zone = [table.aside, table.enc.deck, table.enc.discard, table.victory].find((cards) => cards.some((code) => sameCard(code, step.code)));
    if (!zone) {
      log(table, '알림 — 「' + nameOf(step.code) + '」을(를) 찾지 못했어요. 추격 영역에는 손으로 놓아 주세요(옮기기 → 추격 영역).');
      return;
    }
    const code = zone.find((one) => sameCard(one, step.code));
    zone.splice(zone.indexOf(code), 1);
    codeToPursuit(table, code);
    log(table, '「' + nameOf(code) + '」을(를) 추격 영역에 놓았어요.');
  }

  /* 세팅 일 「추격에서 출현 <회피|전투|체력> <최고|최저> @ <장소|대표|여기>」 — 「여기」는 공개한 장소 · 넘긴 카드(hereStep). */
  function stepPursuitSpawn(table, step) {
    const place = boardPlaceOf(table, step.places);
    if (!place) {
      log(table, '알림 — 추격 영역의 적이 나올 장소가 판에 없어요. 손으로 해 주세요.');
      return;
    }
    const top = pursuitPick(table, step.stat, step.dir);
    if (top.length) {
      const lead = table.seats[table.order[0]];
      askPursuit(table, lead, { code: top[0].code }, top, place.uid, step.places.includes('대표') ? lead.id : '');
    }
  }

  /* 카드 일 「추격에서 출현 <회피|전투|체력> <최고|최저>( 교전)( 없으면 조우 카드 뽑기)」 — 내 장소에(교전이면 나와). 판 밖이면 알림.
     곰 굴(10620) 「If you cannot, draw the top card of the encounter deck」: 추격 영역이 비었을 때만 뽑는다(같은 수치가 여럿이면 고른다). */
  function effectPursuitSpawn(table, seat, item, effect) {
    if (effect.orDraw && !(table.pursuit || []).length) {
      log(table, '추격 영역에 적이 없어 ' + seat.name + '이(가) 조우 카드를 뽑아요.');
      effectDrawEncounter(table, seat, item, { count: 1 });
      return;
    }
    const place = placeOf(table, seat.at);
    if (!place) {
      log(table, '알림 — ' + seat.name + '이(가) 판에 없어 추격 영역의 적을 놓지 못했어요.');
      return;
    }
    const top = pursuitPick(table, effect.stat, effect.dir);
    if (top.length) {
      askPursuit(table, seat, item, top, place.uid, effect.engage ? seat.id : '');
    }
  }

  /* 「이 깊이 단계에서 조사자들이 시작한 장소」(요스의 심연 주요사건 뒷면): table.pursuitStart — 세팅 일 「추격 출발 장소 @ <장소|대표|처음>」(처음 = 판의 첫 장소)
     · 장소 창 「이 깊이의 출발 장소로」. 자리 칸의 「출발」은 boardPlaceOf 가 읽는다. */
  function stepPursuitStart(table, step) {
    const place = step.places.includes('처음') ? table.places[0] : boardPlaceOf(table, step.places);
    if (place) {
      table.pursuitStart = place.uid;
      log(table, '「' + nameOf(place.code) + '」을(를) 이 깊이의 출발 장소로 적어 뒀어요.');
    }
  }

  function setPursuitStart(table, placeUid) {
    stepPursuitStart(table, { places: [(placeOf(table, placeUid) || {}).code || ''] });
  }

  Object.assign(SETUP_STEPS, {
    pursuitStart: stepPursuitStart,
    pursuitOn: (table) => {
      table.pursuitOn = true;
    },
    pursuitAll: stepPursuitAll,
    pursuitCard: stepPursuitCard,
    pursuitSpawn: stepPursuitSpawn,
  });
  /* ── 조각 079_reveal_put.js — 폭로 「판에 내기 · 붙이기」 ── */
  /* 12-19 망령 「폭로 「판에 내기 · 붙이기」 약 80장」: 조우 덱에서 나온 자산 · 장소 · 재앙을 판에 놓는 일.
     공개한 카드(item.shown)를 옮기는 것이라 공개한 카드 창이 닫혔으면(이미 옮겼으면) 아무것도 하지 않는다.
     놓을 곳이 하나로 정해지지 않으면(같은 거리 · 같은 수가 여럿) 탁자가 대신 고르지 않고 알린다 — 공개한 카드를 눌러 골라 놓는다. */
  function hasCopy(list, code) {
    return (list || []).some((other) => (other.code || other) === code);
  }

  function effectToPlay(table, seat, item) {
    if (item.shown !== undefined) {
      shownTo(table, item.shown, 'play', seat.id);
    }
  }

  /* 장소에 놓기: 이름이 적혔으면 그 장소(판에 없으면 알림), 아니면 내 장소. 장소에 놓인 이야기 자산은 장소의 붙은 카드 줄에 선다(교섭 단추가 거기서 보인다). */
  function effectPutAtPlace(table, seat, item, effect) {
    if (item.shown === undefined) {
      return;
    }
    const place = effect.codes.length ? placesWith(table, effect.codes)[0] : placeOf(table, seat.at);
    if (!place) {
      log(table, '알림 — 「' + nameOf(item.code) + '」을(를) 놓을 장소가 판에 없어요. 장소를 놓은 뒤 공개한 카드를 눌러 놓아 주세요.');
      return;
    }
    shownTo(table, item.shown, 'place', place.uid);
  }

  /* 같은 카드가 없을 때만: 위협 영역(내 위협 영역에 같은 카드) · 내 장소(붙은 같은 카드). 있으면 버리고, 「아니면 급증」이면 한 장 더. */
  function effectPutOnce(table, seat, item, effect) {
    if (item.shown === undefined) {
      return;
    }
    const place = placeOf(table, seat.at);
    const taken = effect.where === 'threat' ? hasCopy(seat.threat, item.code) : place && hasCopy(place.attach, item.code);
    if (!taken && effect.where === 'threat') {
      shownTo(table, item.shown, 'threat', seat.id);
      return;
    }
    if (!taken && place) {
      shownTo(table, item.shown, 'place', place.uid);
      return;
    }
    dismissShown(table, item.shown);
    autoLog(table, '「' + nameOf(item.code) + '」 — 같은 카드가 이미 있어 버렸어요.');
    if (effect.surge) {
      surgeFor(table, seat, item, '같은 카드가 있어');
    }
  }

  const MOST_COUNT = {
    seats: (table, place) => standingSeats(table).filter((other) => other.at === place.uid).length,
    clues: (table, place) => place.clues || 0,
  };

  /* 잠긴 문 · 비밀 문: 같은 카드가 없는 장소 중 단서 · 조사자가 가장 많은 곳. 같은 수가 여럿이면 알림. */
  function effectAttachMost(table, seat, item, effect) {
    if (item.shown === undefined) {
      return;
    }
    const pool = table.places.filter((place) => !hasCopy(place.attach, item.code));
    const count = (place) => MOST_COUNT[effect.by](table, place);
    const top = Math.max(...pool.map(count));
    const best = pool.filter((place) => count(place) === top);
    if (best.length === 1) {
      shownTo(table, item.shown, 'place', best[0].uid);
    } else {
      log(
        table,
        '알림 — 「' +
          nameOf(item.code) +
          '」을(를) 붙일 장소가 ' +
          (best.length ? best.map((place) => '「' + nameOf(place.code) + '」').join(' · ') + ' 중 하나예요' : '없어요') +
          '. 공개한 카드를 눌러 골라 붙여 주세요.',
      );
    }
  }

  function effectAttachRandom(table, seat, item) {
    if (item.shown === undefined || !table.places.length) {
      return;
    }
    const place = table.places[Math.floor(Math.random() * table.places.length)];
    shownTo(table, item.shown, 'place', place.uid);
  }

  /* 판에 들어온 장소(조우 덱에서 뽑혀 판에 놓인 이 카드)로 이동 — 행동 없이. */
  function effectMoveToDrawn(table, seat, item) {
    const place = table.places.filter((one) => one.code === item.code).pop();
    if (!place) {
      log(table, '알림 — 「' + nameOf(item.code) + '」이(가) 판에 없어요. 판에 놓은 뒤 옮겨 가 주세요.');
      return;
    }
    moveSeat(table, seat, place.uid, false);
  }

  function effectPlaceDoomHere(table, seat, item, effect) {
    const place = placeOf(table, seat.at);
    if (!place) {
      return;
    }
    place.doom = (place.doom || 0) + effect.by;
    autoLog(table, '「' + nameOf(place.code) + '」에 파멸 +' + effect.by + ' (지금 ' + place.doom + ').');
  }

  function enemyTarget(table, seat, item, pool, what, surge) {
    const free = pool.filter((enemy) => enemy.at && !hasCopy(enemy.attached, item.code));
    if (!free.length) {
      if (surge) {
        dismissShown(table, item.shown);
        surgeFor(table, seat, item, what + ' 적이 없어');
      } else {
        log(table, '알림 — 「' + nameOf(item.code) + '」을(를) 붙일 ' + what + ' 적이 판에 없어요. 카드 글대로 해 주세요.');
      }
      return null;
    }
    const near = nearestEnemies(table, seat, free);
    if (near.length > 1) {
      log(table, '알림 — 가장 가까운 ' + what + ' 적이 여럿이라 「' + nameOf(near[0].code) + '」에 붙였어요. 다른 적이면 손으로 옮겨 주세요.');
    }
    return near[0];
  }

  /* 가장 가까운 그 특성 적에 붙이기(어둠 속의 방적자 · 협상 결렬). 같은 카드가 붙은 적은 빼고, 없으면 급증 · 알림. */
  function effectAttachNearestTrait(table, seat, item, effect) {
    if (item.shown === undefined) {
      return;
    }
    const pool = table.enemies.filter((enemy) => hasTraitCode(enemy.code, effect.trait));
    const enemy = enemyTarget(table, seat, item, pool, MKH.data.traitName(effect.trait), effect.surge);
    if (enemy) {
      shownToCard(table, item.shown, 'enemy:' + enemy.uid);
    }
  }

  /* 이름이 적힌 적에 붙이기(채울 수 없는 피의 갈망 → 루가루). */
  function effectAttachEnemyCode(table, seat, item, effect) {
    if (item.shown === undefined) {
      return;
    }
    const pool = table.enemies.filter((enemy) => effect.codes.includes(enemy.code));
    const enemy = enemyTarget(table, seat, item, pool, '「' + nameOf(effect.codes[0]) + '」', false);
    if (enemy) {
      shownToCard(table, item.shown, 'enemy:' + enemy.uid);
    }
  }
  /* ── 조각 07_cards.js — 주요목적의 목표 · 카드 옮기기 · 뒷면 카드 · 뒷면 고르기 ── */
  /* ── 주요목적의 목표(구문 「목표: …」 — 12-17 00:17 망령 「단서 외의 주요 목적 진행도 검토」) ──
     목표를 이루면 자동 처리가 켜진 동안 주요목적을 넘긴다(넘기면 구문 · 뒷면 고르기는 손으로 넘길 때와 같이). 마지막 장이면 알림만.
     장소 이름은 판에 그 이름의 장소가 하나일 때만 본다(확실할 때만). 한 장의 목표는 한 번만(table.objectiveDone). */
  function englishName(code) {
    const card = MKH.data.card(code) || {};
    return String(card.name_en || card.name || '')
      .toLowerCase()
      .replace(/^the /, '');
  }

  function namedPlaces(table, name) {
    if (/^\d{5}/.test(name)) {
      return table.places.filter((place) => name.split('|').includes(place.code));
    }
    const wanted = name.toLowerCase().replace(/^the /, '');
    return table.places.filter((place) => englishName(place.code) === wanted);
  }

  function onlyPlace(table, name) {
    const found = namedPlaces(table, name);
    return found.length === 1 ? found[0] : null;
  }

  /* 지금 주요목적이 「둘레 단서」 목표로 이 장소를 가리키면 그 목표(장소 창의 둘레 단서 칸). */
  function aroundGoal(table, code) {
    const act = table.act.codes[table.act.at];
    return (act && MKH.auto.objectives(act).find((goal) => goal.goal === '둘레 단서' && goal.name === code)) || null;
  }

  /* 목표에 적힌 카드인가: 영어 이름이나 카드 번호(판이 여럿이면 「|」). */
  function goalNames(goal, code) {
    return /^\d{5}/.test(goal.name) ? goal.name.split('|').includes(code) : englishName(code) === goal.name.toLowerCase().replace(/^the /, '');
  }

  const OBJECTIVE_MET = {
    쓰러뜨리면: (table, goal, event) => Boolean(event.defeated) && goalNames(goal, event.defeated),
    들어오면: (table, goal, event) => Boolean(event.entered) && goalNames(goal, event.entered),
    '단서 없음': (table, goal) => {
      const place = onlyPlace(table, goal.name);
      return Boolean(place && place.revealed && !place.clues);
    },
    '모두 그 장소': (table, goal) => {
      const place = onlyPlace(table, goal.name);
      const standing = standingSeats(table);
      return Boolean(place && standing.length && standing.every((seat) => seat.at === place.uid) && (!goal.noClues || !place.clues));
    },
    '모두 후퇴': (table) =>
      seatList(table).length > 0 && seatList(table).every((seat) => seat.defeated) && seatList(table).some((seat) => seat.defeated === 'resign'),
    '단서 모이면 바로': (table) =>
      actNeed(table) > 0 && standingSeats(table).reduce((sum, seat) => sum + seat.clues, 0) + (table.act.clues || 0) >= actNeed(table),
    '단서 낼 곳': () => false,
    '단서 낼 특성': () => false,
    조건: (table, goal, event, deckName) => objectiveConds(table, goal, event, deckName),
    /* 12-20 창궐을 억제하라(깨어난 악몽): 감염된 장소가 하나도 없으면(room/state 0799_more_hooks.js). */
    '감염 없음': (table) => Boolean(table.infest) && !infestedPlaces(table).length,
    /* 12-20 생명과 죽음의 의식 「희생된 민간인이 4[인원] 이상이면 넘긴다」 — 탁자 수치 칸. */
    수치: (table, goal) => {
      const counter = (table.counters || []).find((item) => item.name === goal.name);
      return Boolean(counter) && counter.value >= goal.count * (goal.per ? Math.max(1, table.order.length) : 1);
    },
    '둘레 단서': (table, goal) => {
      const place = table.places.find((one) => one.code === goal.name);
      return Boolean(place) && (place.around || 0) >= goal.count * (goal.per ? Math.max(1, table.order.length) : 1);
    },
  };

  /* 12-19 망령 「마지막 주요사건의 「고대의 존재를 쓰러뜨리면 결말」」: 주요사건 카드에도 목표를 둘 수 있다 — 그때는 주요목적이 이미 치워져 있다.
     「목표: … → 결말 Rn」은 넘기지 않고 결말을 적어 둔다. 12-22 「차례대로 전부」: 목표 줄은 여럿 둘 수 있고(하나라도 이루면), 주요사건도 결말이 없는 목표면 넘긴다. */
  function checkObjective(table, event = {}) {
    eachAct(table, () => checkDeckObjective(table, 'act', event));
    checkDeckObjective(table, 'agenda', event);
    foeCluesToDoom(table);
    hollowCapCheck(table);
  }

  const goalWords = (goal) => (goal.goal === '조건' ? '' : '(' + goal.goal + (goal.name ? ' ' + goal.name : '') + ')');

  function checkDeckObjective(table, deck, event) {
    const pile = table[deck];
    const code = pile && pile.codes[pile.at];
    if (!code || pile.done || !autoOn(table) || table.objectiveDone === code) {
      return;
    }
    const goal = MKH.auto.objectives(code).find((one) => OBJECTIVE_MET[one.goal](table, one, event, deck));
    if (!goal) {
      return;
    }
    table.objectiveDone = code;
    if (goal.resolution) {
      table.resolution = '결말 ' + goal.resolution;
      autoLog(
        table,
        '「' +
          nameOf(code) +
          '」의 목표를 이뤘어요' +
          goalWords(goal) +
          ' — 결말 ' +
          goal.resolution +
          '(으)로 가요. 안내서의 결말을 읽고 「시나리오 끝내기」로 정산해 주세요.',
      );
      return;
    }
    if (goal.goal === '단서 모이면 바로') {
      payClues(table, payDefault(table));
    }
    advance(table, deck);
    autoLog(table, threadWord(deck) + ' 「' + nameOf(code) + '」의 목표를 이뤄' + goalWords(goal) + ' 다음 장으로 넘겼어요.');
  }

  /* 「단서 낼 곳」 목표가 있으면 그 장소(판에 하나일 때) — 그 장소의 조사자만 단서를 낸다. 없으면 null. */
  function payPlace(table) {
    const goal = payGoal(table, '단서 낼 곳');
    return goal ? onlyPlace(table, goal.name) : null;
  }

  function payGoal(table, word) {
    const code = table.act.codes[table.act.at];
    return code && MKH.auto.objectives(code).find((goal) => goal.goal === word);
  }

  /* 12-22 「[항구] 장소의 조사자가 단서를 낸다」 — 「목표: 단서 낼 특성 Port」(「아닌 …」이면 그 특성이 아닌 장소). */
  function canPay(table, seat) {
    const place = payPlace(table);
    const kind = payGoal(table, '단서 낼 특성');
    const here = placeOf(table, seat.at);
    const fits = !kind || (Boolean(here) && kind.name.split('|').some((trait) => hasTrait(here, trait)) !== kind.not);
    return (!place || seat.at === place.uid) && fits && !ruleBan(table, seat, '단서 쓰기');
  }

  /* 주요사건 · 주요목적을 다음 장으로. 주요사건이 넘어가면 그 위의 파멸을 치운다. */
  /* 주요목적에 필요한 단서(조사자당이면 인원만큼 곱한다). 적히지 않았으면 0. */
  function actNeed(table) {
    const card = MKH.data.card(table.act.codes[table.act.at]) || {};
    return (card.clues || 0) * (card.clues_fixed ? 1 : Math.max(1, table.order.length));
  }

  /* 12-09 망령 「단서 지불 버튼 만들어서 ui 띄워야지」: 조사자마다 낼 만큼(pay — { 자리 id: 수 })을 덜어 주요목적에 올린다. 가진 것보다 많이는 못 낸다. */
  function payClues(table, pay) {
    if (payBlocker(table)) {
      log(
        table,
        '알림 — 「' + nameOf(table.act.codes[table.act.at]) + '」: ' + MKH.data.traitName(payBlocker(table)) + ' 적이 판에 있어 단서를 낼 수 없어요.',
      );
      return false;
    }
    const parts = [];
    seatList(table)
      .filter((seat) => canPay(table, seat))
      .forEach((seat) => {
        const paid = Math.min(seat.clues, Math.max(0, pay[seat.id] || 0));
        if (paid) {
          seat.clues -= paid;
          table.act.clues = (table.act.clues || 0) + paid;
          parts.push(seat.name + ' ' + paid);
        }
      });
    log(
      table,
      '단서 지불: ' +
        (parts.join(' · ') || '없음') +
        ' — 주요목적에 ' +
        (table.act.clues || 0) +
        (actNeed(table) ? ' / ' + actNeed(table) : '') +
        '.',
    );
    return true;
  }

  /* 12-19 외부 신들의 전쟁 주요목적 1: 「단서 지불 막기: 특성 적 X」 — 그 특성의 적이 판에 있으면 X(영어 특성), 아니면 ''. */
  function payBlocker(table) {
    const code = table.act.codes[table.act.at];
    const rule = code && MKH.auto.payBlock(code);
    return rule && table.enemies.some((enemy) => hasTraitCode(enemy.code, rule.trait)) ? rule.trait : '';
  }

  /* 지불 창의 처음 값: 모자란 만큼을 차례 순서대로 가진 것에서 채운다. */
  function payDefault(table) {
    let left = Math.max(0, actNeed(table) - (table.act.clues || 0));
    const pay = {};
    seatList(table)
      .filter((seat) => canPay(table, seat))
      .forEach((seat) => {
        pay[seat.id] = Math.min(seat.clues, left);
        left -= pay[seat.id];
      });
    return pay;
  }

  /* ── 카드 옮기기(12-17 06:57 망령 「조작 자유도도 대폭 개선하고. 수동처리 하려면 이거저거 할 수 있어야지」) ──
     어디에 있든(따로 둔 카드 · 승점 더미 · 조우 덱 · 조우 버린 더미 · 시나리오 더미 · 판의 적 · 보유 카드) 한 장을 꺼내(MOVE_FROM)
     어디로든(손 · 플레이 · 위협 영역 · 조사자 덱 · 조우 덱 위/밑/섞기 · 조우 버린 더미 · 따로 두기 · 승점 더미 · 게임에서 빼기 · 적으로 출현 · 장소에 부착 · 판에 장소로) 놓는다(MOVE_TO).
     src = { from, index, name, uid, code }, arg = 조사자 id · 장소 uid · [줄, 칸]. */
  const MOVE_FROM = {
    aside: (table, src) => table.aside.splice(src.index, 1)[0],
    victory: (table, src) => table.victory.splice(src.index, 1)[0],
    deck: (table, src) => table.enc.deck.splice(src.index, 1)[0],
    discard: (table, src) => table.enc.discard.splice(src.index, 1)[0],
    pile: (table, src) => pileOf(table, src.name).splice(src.index, 1)[0],
    collection: (table, src) => src.code,
    hollow: (table, src) => {
      const one = (table.hollows || []).find((entry) => entry.uid === src.uid);
      table.hollows = (table.hollows || []).filter((entry) => entry !== one);
      return one ? one.code : '';
    },
    enemy: (table, src) => {
      const enemy = table.enemies.find((item) => item.uid === src.uid);
      if (!enemy) {
        return '';
      }
      rememberSpot(table, enemy);
      shedAttached(table, enemy);
      shedSwarm(table, enemy);
      table.enemies = table.enemies.filter((item) => item !== enemy);
      return enemy.code;
    },
    /* 12-20 16:05 망령 「일단 계속 해」(손 조작 빈 곳): 조사자의 손 · 버린 더미 · 덱 · 플레이/위협 영역의 카드와 판의 장소도 어디로든 —
       남에게 넘기기 · 조우 덱에 섞기 · 승점 더미 · 게임에서 빼기 · 시나리오 더미. */
    seatHand: (table, src) => table.seats[src.seat].hand.splice(src.index, 1)[0],
    seatDiscard: (table, src) => table.seats[src.seat].discard.splice(src.index, 1)[0],
    seatDeck: (table, src) => table.seats[src.seat].deck.splice(src.index, 1)[0],
    zone: (table, src) => {
      const item = liftZoneItem(table, table.seats[src.seat], src.zone, src.uid);
      if (item) {
        table.bag.push(...(item.sealed || []));
        shedAttached(table, item);
      }
      return item ? item.code : '';
    },
    place: (table, src) => {
      const place = placeOf(table, src.uid);
      return place ? liftPlace(table, place).code : '';
    },
  };

  /* 영역에서 카드 하나를 들어낸다(영구 카드는 떠나지 않는다 — 알리고 null). */
  function liftZoneItem(table, seat, zone, uid) {
    const item = zoneItem(seat, zone, uid);
    if (!item) {
      return null;
    }
    if (isPermanent(item.code)) {
      refusePermanent(table, item.code);
      return null;
    }
    seat[zone] = seat[zone].filter((one) => one !== item);
    return item;
  }

  /* 플레이 · 위협 영역의 카드를 다른 조사자의 영역으로 그대로(토큰 · 피해 · 봉인 · 붙은 카드 · 소진 그대로 — 「협동」 · 넘겨주기). */
  function passZoneItem(table, src, dest, seatId) {
    const from = table.seats[src.seat];
    const item = liftZoneItem(table, from, src.zone, src.uid);
    if (!item) {
      return;
    }
    const to = table.seats[seatId];
    to[dest].push(item);
    moveLog(
      table,
      from.name +
        '의 ' +
        ZONE_WORDS[src.zone] +
        '에서 「' +
        nameOf(item.code) +
        '」을(를) ' +
        to.name +
        '의 ' +
        ZONE_WORDS[dest] +
        '(으)로 옮겼어요.',
      item.code,
    );
  }

  const MOVE_FROM_WORDS = {
    aside: '따로 둔 카드',
    victory: '승점 더미',
    deck: '조우 덱',
    discard: '조우 버린 더미',
    pile: '시나리오 더미',
    collection: '보유 카드',
    hollow: '공허',
    enemy: '판',
    seatHand: (table, src) => table.seats[src.seat].name + '의 손',
    seatDiscard: (table, src) => table.seats[src.seat].name + '의 버린 더미',
    seatDeck: (table, src) => table.seats[src.seat].name + '의 덱',
    zone: (table, src) => table.seats[src.seat].name + '의 ' + ZONE_WORDS[src.zone],
    place: '판(장소)',
  };

  const MOVE_TO = {
    /* 12-20 16:24 추격 영역(잊힌 시대 · 헴록 베일 — 0799 toPursuit). */
    pursuit: (table, code) => codeToPursuit(table, code),
    /* 12-20 16:28 망령 「시나리오 조작도 검토」: 바꿔 쓰는 장(요스의 심연 3g · 죄의 대가 1a 다른 판 …) · 특수 주요사건(다시 헴록 베일로!)을 덱에 넣기. */
    /* 「X 를 Y 로 바꾼다」(장소 갈아 끼우기): 같은 자리 · 같은 장소로 카드만 — 조사자 · 적 · 단서 · 붙은 카드는 그대로, 원래 카드는 따로 둔다. */
    replace: (table, code, placeUid) => {
      const place = placeOf(table, placeUid);
      if (!place) {
        table.aside.push(code);
        return '따로 둔 카드(바꿀 장소가 없어요)';
      }
      const before = place.code;
      place.code = code;
      delete place.revealDone;
      table.aside.push(before);
      return '판의 「' + nameOf(before) + '」 자리(원래 카드는 따로 둠 — 단서 · 토큰은 그대로)';
    },
    agendaNext: (table, code) => threadInsert(table, 'agenda', code),
    actNext: (table, code) => threadInsert(table, 'act', code),
    agendaSwap: (table, code) => threadSwap(table, 'agenda', code),
    actSwap: (table, code) => threadSwap(table, 'act', code),
    hand: (table, code, seatId) => table.seats[seatId].hand.push(code) && table.seats[seatId].name + '의 손',
    play: (table, code, seatId) => {
      putInPlay(table, table.seats[seatId], playItem(table, code));
      return table.seats[seatId].name + '의 플레이 영역';
    },
    threat: (table, code, seatId) => {
      table.seats[seatId].threat.push({ uid: nextUid(table), code, exhausted: false, tokens: 0 });
      return table.seats[seatId].name + '의 위협 영역';
    },
    seatDeck: (table, code, seatId) => {
      table.seats[seatId].deck = shuffle(table.seats[seatId].deck.concat(code));
      return table.seats[seatId].name + '의 덱(섞음)';
    },
    hollow: (table, code, seatId) => {
      addHollow(table, table.seats[seatId], code);
      return table.seats[seatId].name + '의 공허';
    },
    /* 12-20 「덱 맨 위에 놓는다」 · 「원하는 순서로 되돌린다」(조사자 덱 — 섞지 않고). */
    seatDeckTop: (table, code, seatId) => table.seats[seatId].deck.unshift(code) && table.seats[seatId].name + '의 덱 맨 위',
    seatDeckBottom: (table, code, seatId) => table.seats[seatId].deck.push(code) && table.seats[seatId].name + '의 덱 맨 밑',
    seatDiscard: (table, code, seatId) => {
      table.seats[seatId].discard.push(code);
      return table.seats[seatId].name + '의 버린 더미';
    },
    deckTop: (table, code) => table.enc.deck.unshift(code) && '조우 덱 맨 위',
    deckBottom: (table, code) => table.enc.deck.push(code) && '조우 덱 맨 밑',
    deckShuffle: (table, code) => {
      table.enc.deck = shuffle(table.enc.deck.concat(code));
      return '조우 덱(섞음)';
    },
    discard: (table, code) => table.enc.discard.push(code) && '조우 버린 더미',
    aside: (table, code) => table.aside.push(code) && '따로 둔 카드',
    victory: (table, code) => table.victory.push(code) && '승점 더미',
    agendaAttach: (table, code) => attachToThread(table, 'agenda', code) && '주요사건에 붙임',
    actAttach: (table, code) => attachToThread(table, 'act', code) && '주요목적에 붙임',
    cardAttach: moveToCard,
    gone: () => '게임 밖(빼기)',
    /* 12-20 15:56 망령 「없으면 진행이 불가하거나 … 수동 조작이 불가한 것들」: 시나리오 더미(단서 덱 · 크툴루 덱 · 탐사 덱 · 테켈리리 …)로 — 맨 위 · 맨 밑 · 섞기. */
    pileTop: (table, code, name) => pileOf(table, name).unshift(code) && '더미 「' + name.replace(/_/g, ' ') + '」 맨 위',
    pileBottom: (table, code, name) => pileOf(table, name).push(code) && '더미 「' + name.replace(/_/g, ' ') + '」 맨 밑',
    pileShuffle: (table, code, name) => {
      const codes = pileOf(table, name);
      codes.splice(0, codes.length, ...shuffle(codes.concat(code)));
      return '더미 「' + name.replace(/_/g, ' ') + '」(섞음)';
    },
    spawn: (table, code, placeUid) => {
      const place = placeOf(table, placeUid);
      const enemy = { uid: nextUid(table), code, damage: 0, exhausted: false, at: placeUid, engaged: '' };
      table.enemies.push(enemy);
      engageIfAlone(table, enemy);
      return '「' + nameOf(place.code) + '」(적으로 출현)';
    },
    vehicle: (table, code, placeUid) => {
      putVehicle(table, code, placeUid);
      return '「' + nameOf(placeOf(table, placeUid).code) + '」(탑승물로)';
    },
    attach: (table, code, placeUid) => {
      const place = placeOf(table, placeUid);
      place.attach = (place.attach || []).concat(code);
      return '「' + nameOf(place.code) + '」에 부착';
    },
    board: (table, code, cell) => {
      table.places.push(newPlace(table, code, cell[0], cell[1]));
      settleBoard(table);
      return '판(장소로)';
    },
  };

  function moveCard(table, src, dest, arg) {
    if (src.from === 'zone' && ZONE_WORDS[dest]) {
      passZoneItem(table, src, dest, arg);
      return;
    }
    /* 12-20 16:24 판의 적을 추격 영역으로: 피해 · 파멸을 남긴 채(새 적으로 만들지 않는다). */
    if (src.from === 'enemy' && dest === 'pursuit') {
      toPursuit(table, src.uid);
      return;
    }
    /* 들어내기 전에 이름을 적어 둔다(손 · 덱의 자리가 바뀐다). */
    const word = MOVE_FROM_WORDS[src.from];
    const from = typeof word === 'function' ? word(table, src) : word;
    const code = MOVE_FROM[src.from](table, src);
    if (!code) {
      return;
    }
    const where = MOVE_TO[dest](table, code, arg);
    moveLog(table, from + '에서 「' + nameOf(code) + '」을(를) ' + where + '(으)로 옮겼어요.', code);
  }

  /* 지금 장 바로 다음에 넣는다(넘기면 그 장이 나온다). 덱이 없으면 따로 둔다. */
  function threadInsert(table, deckName, code) {
    const deck = table[deckName];
    if (!deck || !deck.codes) {
      table.aside.push(code);
      return '따로 둔 카드(그 덱이 없어요)';
    }
    deck.codes.splice(deck.at + 1, 0, code);
    return threadWord(deckName) + ' 덱의 다음 장';
  }

  /* 지금 장을 그 카드로 바꾸고 원래 장은 따로 둔다 — 파멸 · 낸 단서 · 자원은 그대로. */
  function threadSwap(table, deckName, code) {
    const deck = table[deckName];
    if (!deck || !deck.codes || !deck.codes.length) {
      table.aside.push(code);
      return '따로 둔 카드(그 덱이 없어요)';
    }
    const before = deck.codes[deck.at];
    deck.codes[deck.at] = code;
    delete deck.done;
    table.aside.push(before);
    return '지금 ' + threadWord(deckName) + '(「' + nameOf(before) + '」은(는) 따로 둠)';
  }

  /* 주요사건 · 주요목적을 그 장으로 바로(「agenda 2a 로 곧바로 넘긴다(1b 는 처리하지 않는다)」 · 잘못 넘긴 것 고치기) — 뒷면 일은 하지 않는다. */
  function jumpThread(table, deckName, at) {
    const deck = table[deckName];
    delete deck.done;
    deck.at = Math.max(0, Math.min(deck.codes.length - 1, at));
    deck.clues = 0;
    deck.res = 0;
    delete deck.limitBy;
    if (isAgendaDeck(deckName)) {
      deck.doom = 0;
    }
    log(table, threadWord(deckName) + '을 「' + nameOf(deck.codes[deck.at]) + '」(으)로 바로 옮겼어요(뒷면 일은 하지 않음).');
  }

  /* 12-17 05:16 팀원 제보 「조우 덱에 맨 위 카드 버리는 기능도 하나 넣죠?」: 조우 덱 맨 위 n장을 버린 더미로(무엇을 버렸는지 기록에). */
  function discardEncounterTop(table, count) {
    const thrown = table.enc.deck.splice(0, count);
    table.enc.discard.push(...thrown);
    return moveLog(
      table,
      thrown.length ? '조우 덱 맨 위 ' + thrown.map((code) => '「' + nameOf(code) + '」').join(' · ') + '을(를) 버렸어요.' : '조우 덱이 비었어요.',
      thrown[0] || '',
    );
  }

  /* 잘못 넘긴 장을 되돌린다(앞 장으로). 파멸 · 낸 단서는 0 에서 다시 — 손으로 맞춘다. */
  function retreat(table, deckName) {
    const deck = table[deckName];
    if (deck.done) {
      delete deck.done;
      log(table, threadWord(deckName) + ' 마지막 장 「' + nameOf(deck.codes[deck.at]) + '」을(를) 다시 앞면으로 돌렸어요.');
      return;
    }
    if (deck.at > 0) {
      deck.at -= 1;
      log(table, threadWord(deckName) + '을 앞 장 「' + nameOf(deck.codes[deck.at]) + '」(으)로 되돌렸어요.');
    }
  }

  /* 12-17 00:19 망령 「마지막 장 넘기는 기능이 안 된 듯」 · 「다음 장 눌러도 아무 반응 없는 데」: 마지막 장은 넘길 다음 장이 없어 아무 일도 없었다 —
     마지막 장은 뒤집는다(deck.done — 칸에 뒷면 그림, 넘기면 구문 · 뒷면 고르기는 같이). 결말은 「시나리오 끝내기」로. 「이전 장」이 먼저 다시 앞면으로. */
  /* 12-19 20:16 망령 「주요 사건이나 주요 목적에 카드를 붙이는 기능이 미구현」 · 「던위치에 첫 등장하는 기믹이 먹통이고 그냥 위협 영역에 뜹니다」(아포고몬의 빛 · 납치당하다!):
     주요사건 · 주요목적 덱의 지금 장에 붙은 카드 = deck.attached [{ uid, code, owner }]. 그 장이 넘어가면 버린다(주인이 있으면 주인의 버린 더미, 없으면 조우 버린 더미).
     주요사건 옆(agendaSide — 장이 넘어가도 남는 카드)과는 다른 자리다. */
  function attachToThread(table, deckName, code, owner = '') {
    const deck = table[deckName];
    if (!deck || !deck.codes || !deck.codes.length) {
      return false;
    }
    deck.attached = (deck.attached || []).concat({ uid: nextUid(table), code, owner });
    moveLog(table, '「' + nameOf(code) + '」을(를) ' + threadWord(deckName) + ' 「' + nameOf(deck.codes[deck.at]) + '」에 붙였어요.', code);
    return true;
  }

  /* 붙은 카드 하나 — { deckName, item } 또는 null. */
  function threadAttached(table, uid) {
    for (const deckName of threadDecks(table)) {
      const item = (table[deckName].attached || []).find((entry) => entry.uid === uid);
      if (item) {
        return { deckName, item };
      }
    }
    return null;
  }

  function threadDecks(table) {
    return ['agenda', 'act']
      .concat((table.tracks || []).map((track) => track.deck))
      .filter((name, index, all) => table[name] && all.indexOf(name) === index);
  }
  /* 지금 펴 둔 주요사건 · 주요목적 장들의 카드 번호(갈래로 나뉜 덱도). */
  function threadsNow(table) {
    return threadDecks(table)
      .map((name) => table[name])
      .concat((table.acts || []).map((one) => one.deck))
      .filter((deck) => deck && !deck.done)
      .map((deck) => (deck.codes || [])[deck.at])
      .filter(Boolean);
  }

  /* 붙은 카드를 뗀다: to = 'discard'(주인 · 조우 버린 더미) · 'threat'(그 조사자의 위협 영역) · 다른 덱 이름(그 장에 붙이기). */
  function leaveThread(table, uid, to, seatId = '') {
    const found = threadAttached(table, uid);
    if (!found) {
      return;
    }
    const deck = table[found.deckName];
    deck.attached = deck.attached.filter((entry) => entry !== found.item);
    const code = found.item.code;
    const seat = table.seats[seatId];
    if (to === 'threat' && seat) {
      seat.threat.push({ uid: nextUid(table), code, exhausted: false, tokens: 0 });
      moveLog(table, seat.name + ': ' + threadWord(found.deckName) + '에 붙어 있던 「' + nameOf(code) + '」을(를) 위협 영역에 놓았어요.', code, {
        seat,
      });
    } else if (to !== 'discard' && table[to]) {
      deck.attached = deck.attached || [];
      attachToThread(table, to, code, found.item.owner);
    } else {
      discardThreadCard(table, found.item);
      moveLog(table, threadWord(found.deckName) + '에 붙어 있던 「' + nameOf(code) + '」을(를) 버렸어요.', code);
    }
  }

  function discardThreadCard(table, item) {
    const owner = table.seats[item.owner];
    (owner ? owner.discard : table.enc.discard).push(item.code);
  }

  /* 장이 넘어가면 그 장에 붙은 카드는 버린다. */
  function shedThreadAttached(table, deckName) {
    const attached = table[deckName].attached || [];
    if (!attached.length) {
      return;
    }
    attached.forEach((item) => discardThreadCard(table, item));
    table[deckName].attached = [];
    moveLog(
      table,
      threadWord(deckName) + '이 넘어가 붙어 있던 카드를 버렸어요 — ' + attached.map((item) => '「' + nameOf(item.code) + '」').join(', ') + '.',
    );
  }

  function advance(table, deckName) {
    if (advanceTrack(table, deckName)) {
      return;
    }
    const deck = table[deckName];
    if (deck.at >= deck.codes.length - 1 && !deck.done) {
      const code = deck.codes[deck.at];
      deck.done = true;
      log(
        table,
        threadWord(deckName) +
          ' 마지막 장 「' +
          nameOf(code) +
          '」을(를) 뒤집었어요. ' +
          (deckName === 'act' && (table.acts || []).length
            ? '뒷면대로 처리해 주세요.'
            : '뒷면대로 처리하고 「시나리오 끝내기」로 결말을 적어 주세요.'),
      );
      markFlipShow(table, code, deckName);
      enterBack(table, code);
      flipEffects(table, code);
      askFlip(table, code);
      if (deckName === 'act') {
        finishActTrack(table, code);
      }
      return;
    }
    if (deck.at < deck.codes.length - 1) {
      happen('장 떠남', { items: (deck.attached || []).map((one) => ({ code: one.code, thread: deckName })), seat: table.active || table.order[0] });
      shedThreadAttached(table, deckName);
      deck.at += 1;
      /* 12-17 08:43: 「넘길 때 파멸 이어 가기」 주요사건(잊혀진 섬 · 09502 …)은 파멸을 다음 장으로 옮긴다. */
      if (deckName === 'agenda' && deck.doom && MKH.auto.doomCarry(deck.codes[deck.at - 1])) {
        log(table, '「' + nameOf(deck.codes[deck.at - 1]) + '」의 파멸 ' + deck.doom + '개를 다음 주요사건으로 옮겼어요.');
      } else if (deckName === 'agenda') {
        deck.doom = 0;
      }
      deck.clues = 0;
      deck.res = 0;
      delete deck.limitBy;
      log(table, threadWord(deckName) + '이 「' + nameOf(deck.codes[deck.at]) + '」(으)로 넘어갔어요.');
      markFlipShow(table, deck.codes[deck.at - 1], deckName);
      enterBack(table, deck.codes[deck.at - 1]);
      flipEffects(table, deck.codes[deck.at - 1]);
      askFlip(table, deck.codes[deck.at - 1]);
    }
  }

  /* 12-17 05:09 · 05:16 팀원 제보 「주요 사건이 넘어갈 때 강제로 주요 사건 문구를 띄우는 과정이 있어야」 · 「지 맘대로 넘겨버리니까 진행했을 때 뭐인지 알 방법이 없어서」
     · 05:38 망령 「자동화가 안 되면 수동으로 처리할 수 있게라도 뒷면 문구 창으로 띄워줘야」: 넘긴 카드를 적어 두면 모두의 화면이 그 뒷면 창을 한 번 연다(room/table.js offerFlipShow). */
  function markFlipShow(table, code, deckName) {
    table.flipShow = { code, deck: deckName, stamp: Date.now() + ':' + Math.random().toString(36).slice(2, 6) };
  }

  /* ── 뒷면이 다른 카드인 주요사건 · 주요목적(12-17 01:11 망령 「한밤의 가면에 매우 중대한 찐빠 — 주요사건 뒷면이 적 카드인 경우는 감우가 전혀 인식을 못 했어요 …
     주요 사건 뒷면에 무언가 효과나 변환있는 것들 전체적 검토」) ──
     가면 쓴 사냥꾼(01121b) · 죽음의 악령 · 악마의 암초의 공포처럼 넘기면 적이 되는 카드는 그 적을 판에 들이고(출현은 조우 카드와 같은 길 — drawnEnemy),
     장소가 되는 카드(에스틀리 전시실 · 히브의 가로변식당 …)는 이어진 장소 옆 빈 칸에, 자산이 되는 카드는 적힌 장소(없으면 대표 조사자의 플레이 영역)에 놓는다.
     「이 카드를 다른 판과 바꾼다」(바꿔치기) 카드와 그 밖의 글은 알림으로 — 탁자는 뒷면 카드의 나머지 글을 하지 않는다. */
  const BACK_ENTERS = {
    enemy: (table, code, lead) => {
      /* 「출현 — 시작 장소」 · 「낚싯배가 있는 장소」처럼 읽지 못한 출현은 대표 조사자 자리에 두지 않고 고르게 한다. */
      const named = MKH.auto.spawnPlace(code);
      const readable =
        MKH.auto.spawnPick(code) || MKH.auto.spawnTrait(code) || (named && named.split(' or ').some((name) => placesNamed(table, name).length));
      if (/<b>Spawn<\/b>/.test(englishText(code)) && !readable && table.places.length) {
        table.enemies.push(
          askSpawn(table, { uid: nextUid(table), code, damage: 0, exhausted: false, at: '', engaged: '' }, table.places, '카드의 출현 글대로'),
        );
        return '「' + nameOf(code) + '」이(가) 판 밖에서 출현 장소를 기다려요';
      }
      const enemy = drawnEnemy(table, code, lead);
      table.enemies.push(enemy);
      return enemy.at ? '「' + nameOf(code) + '」이(가) 판에 나왔어요' : '「' + nameOf(code) + '」이(가) 판 밖에서 출현 장소를 기다려요';
    },
    location: (table, code, lead) => {
      const linked = table.places.find((place) => linkedPlaces(place.code, code));
      const near = linked || placeOf(table, lead && lead.at) || table.places[0];
      const cell = near ? cellsNear(table, near)[0] : [0, 0];
      const [row, col] = cell || [0, Math.max(0, ...table.places.map((place) => place.col)) + 1];
      table.places.push(newPlace(table, code, row, col));
      settleBoard(table);
      return '장소 「' + nameOf(code) + '」을(를) ' + (near ? '「' + nameOf(near.code) + '」 옆에' : '판에') + ' 놓았어요';
    },
    asset: (table, code, lead) => {
      const found = /into play (?:in|at) (?:the )?([^.]+?)(?:\.| with )/.exec(englishText(code));
      const places = found ? placesNamed(table, found[1]) : [];
      if (places.length === 1) {
        places[0].attach = (places[0].attach || []).concat(code);
        return '「' + nameOf(code) + '」을(를) 「' + nameOf(places[0].code) + '」에 놓았어요';
      }
      if (!lead) {
        table.aside.push(code);
        return '「' + nameOf(code) + '」을(를) 따로 둔 카드에 두었어요';
      }
      putInPlay(table, lead, playItem(table, code));
      return '「' + nameOf(code) + '」을(를) ' + lead.name + '의 플레이 영역에 놓았어요';
    },
  };

  const BACK_SWAP = /Switch this card with/;

  /* 뒷면 글이 있는데 탁자가 읽은 줄(넘기면 · 넘기면 고르기 · 넘기면 맡기기)이 하나도 없으면, 손으로 할 일이 있다고 알린다. */
  function backNotice(table, code) {
    const card = MKH.data.card(code) || {};
    const read =
      MKH.auto.onFlip(code).length || MKH.auto.flipChoices(code).length || MKH.auto.flipGives(code).length || MKH.auto.flipBranches(code).length;
    if (card.back_text && !read) {
      log(table, '알림 — 「' + nameOf(code) + '」 뒷면 글을 처리해 주세요(주요사건 · 주요목적 칸의 카드를 눌러 뒷면을 봐요).');
    }
  }

  function englishText(code) {
    const card = MKH.data.card(code) || {};
    return String(card.text_en || card.text || '');
  }

  function enterBack(table, frontCode) {
    backNotice(table, frontCode);
    const back = MKH.data.card((MKH.data.card(frontCode) || {}).back_link || '');
    const enter = back && BACK_ENTERS[back.type_code];
    table.flippedIn = table.flippedIn || [];
    if (!enter || table.flippedIn.includes(back.code)) {
      return;
    }
    const swap = BACK_SWAP.test(englishText(back.code));
    if (swap && autoOn(table) && swapBystander(table, back.code)) {
      table.flippedIn.push(back.code);
      return;
    }
    if (!autoOn(table) || swap) {
      log(table, '알림 — 「' + nameOf(frontCode) + '」의 뒷면은 「' + nameOf(back.code) + '」 카드예요. 뒷면 카드의 글대로 판에 들여 주세요.');
      return;
    }
    table.flippedIn.push(back.code);
    const lead = table.seats[table.order[0]];
    autoLog(table, '「' + nameOf(frontCode) + '」 뒷면 — ' + enter(table, back.code, lead) + '. 뒷면 카드의 나머지 글은 카드를 눌러 확인해 주세요.');
  }

  /* ── 뒷면에서 하나 고르기(구문 「넘기면 고르기: …」) ──
     12-14 망령 「시나리오마다 있는 선택지들은 자동화 다 되있어?」 → 「할거 계속 해」: 주요사건 · 주요목적 뒷면의 선택지를 단추로 띄운다.
     탁자는 고르지 않는다 — 누른 선택지를 기록하고(table.choices — 끝내기 창의 메모로), 결말로 가는 선택지는 결말을 적어 두고(table.resolution),
     읽힌 일(모두 · 대표 조사자가 피해 · 공포)만 한다. 「손으로」 선택지는 기록만. 한 카드는 한 번만 고른다(table.flipChosen). */
  function askFlip(table, code) {
    MKH.auto
      .flipGives(code)
      .filter((card) => table.aside.includes(card))
      .forEach((card) => log(table, '알림 — 「' + nameOf(code) + '」 뒷면: 따로 둔 「' + nameOf(card) + '」을(를) 맡을 조사자를 골라 주세요.'));
    if (MKH.auto.flipChoices(code).length && !(table.flipChosen || []).includes(code)) {
      table.flipChoice = code;
      log(table, '알림 — 「' + nameOf(code) + '」 뒷면에서 하나를 골라 주세요(주요사건 · 주요목적 칸의 「뒷면 고르기」).');
    }
  }

  /* 선택지 단추의 글: 카드 뒷면 글의 「- 」 줄을 차례대로(한 줄에 「(또는)」으로 적힌 것은 나눠서). 줄 수가 안 맞으면 「선택지 n」. */
  function flipLabels(code) {
    const count = MKH.auto.flipChoices(code).length;
    const text = String((MKH.data.card(code) || {}).back_text || '').replace(/<[^>]+>/g, '');
    const listed = text
      .split('\n')
      .filter((line) => line.trim().startsWith('- '))
      .map((line) => line.trim().slice(2));
    const inline = (text.split('\n').find((line) => line.includes(' (또는) ')) || '').replace(/^.*?: /, '').split(' (또는) ');
    const found = [listed, inline].find((labels) => labels.length === count);
    return MKH.auto.flipChoices(code).map((option, index) => (found ? cleanLabel(found[index]) : '선택지 ' + (index + 1)));
  }

  /* 선택지 글의 기호 표기([combat])는 이름으로, 끝의 결말 표시((→결1) — 단추가 따로 적는다)는 뗀다. */
  function cleanLabel(label) {
    return MKH.text
      .plainName(label)
      .replace(/\s*\(→[^)]*\)\.?\s*$/, '')
      .trim();
  }

  function chooseFlip(table, optionIndex) {
    const code = table.flipChoice;
    const option = code ? MKH.auto.flipChoices(code)[optionIndex] : null;
    if (!option || option.effects.some((effect) => effect.op === 'unknown')) {
      return false;
    }
    const label = flipLabels(code)[optionIndex];
    table.flipChosen = (table.flipChosen || []).concat(code);
    table.choices = (table.choices || []).concat('「' + nameOf(code) + '」 — ' + label);
    delete table.flipChoice;
    log(table, '「' + nameOf(code) + '」 뒷면 — 고른 것: ' + label);
    const lead = table.seats[table.order[0]];
    const takers = option.all ? standingSeats(table) : option.lead && lead ? [lead] : [];
    takers.forEach((taker) => runEffects(table, taker, { code }, option.effects));
    if (option.resolution) {
      table.resolution = '결말 ' + option.resolution;
      log(table, '알림 — 결말 ' + option.resolution + '(으)로 가요. 안내서의 결말을 읽고 「시나리오 끝내기」로 정산해 주세요.');
    } else if (!takers.length) {
      log(table, '알림 — 고른 선택지의 일은 카드 뒷면 글대로 손으로 해 주세요.');
    }
    return true;
  }

  /* 잘못 연 뒷면 고르기를 거둔다(마지막 장의 선택지는 askFlip 을 그대로 부른다 — 내보낸 이름 openFlip). */
  function dismissFlip(table) {
    delete table.flipChoice;
  }

  /* 넘긴 주요사건 · 목적 카드 뒷면의 세팅 일(구문 「넘기면: …」)을 한다. 한 카드는 한 번만(되돌렸다 다시 넘겨도) — 모르는 줄이 있으면 손에 맡긴다. */
  /* 12-17 08:19 망령 「자동화 할만한건 하자」(캠페인 기록지를 보고 갈리는 뒷면): 「넘기면 갈림」이 있는 카드를 넘기면 table.flipBranch 에 적어 두고
     (모두의 뒷면 창에 물음과 답 단추 — 탁자는 고르지 않는다), 누른 답의 일을 세팅 일로 한다. 한 물음에 한 번. */
  function markFlipBranch(table, code) {
    if (MKH.auto.flipBranches(code).length && !(table.branchDone || []).some((done) => done.startsWith(code + ':'))) {
      table.flipBranch = { code, stamp: Date.now() + ':' + Math.random().toString(36).slice(2, 6) };
    }
  }

  function flipBranchRun(table, code, questionIndex, optionIndex) {
    const branch = MKH.auto.flipBranches(code)[questionIndex];
    const option = branch && branch.options[optionIndex];
    const key = code + ':' + questionIndex;
    table.branchDone = table.branchDone || [];
    if (!option || table.branchDone.includes(key)) {
      return;
    }
    table.branchDone.push(key);
    const left = MKH.auto.flipBranches(code).some((_, index) => !table.branchDone.includes(code + ':' + index));
    if (!left) {
      delete table.flipBranch;
    }
    log(table, '「' + nameOf(code) + '」 뒷면 — ' + branch.question + ' → ' + option.label);
    const steps = option.does ? MKH.auto.sceneSteps(option.does) : [];
    const unknown = steps.filter((step) => step.kind !== 'step');
    if (unknown.length) {
      log(table, '알림 — 고른 답의 일에 모르는 구문이 있어 손으로 해 주세요: ' + unknown[0].line);
      return;
    }
    const applied = steps.filter((step) => stepApplies(table, step));
    runSteps(table, code, applied);
    settleBoard(table);
    autoSteps(table, '「' + nameOf(code) + '」 뒷면(' + option.label + ')', applied);
  }

  /* 12-22: 세팅 일을 차례로 — 그동안 어느 카드의 일인지 적어 둔다(「대표 조사자: 결정 …」의 띠 · 판정 차례 줄이 그 카드 이름으로 뜬다). */
  function runSteps(table, code, steps) {
    table.stepFrom = code;
    steps.forEach((step) => SETUP_STEPS[step.op](table, step));
    delete table.stepFrom;
  }

  function flipEffects(table, code) {
    markFlipBranch(table, code);
    const steps = MKH.auto.onFlip(code);
    table.flipped = table.flipped || [];
    if (!steps.length || table.flipped.includes(code) || !autoOn(table)) {
      return;
    }
    const unknown = steps.filter((step) => step.kind !== 'step');
    if (unknown.length) {
      log(table, '알림 — 「' + nameOf(code) + '」 뒷면 효과에 모르는 구문이 있어 손으로 해 주세요: ' + unknown[0].line);
      return;
    }
    table.flipped.push(code);
    const applied = steps.filter((step) => stepApplies(table, step, code));
    runSteps(table, code, applied);
    settleBoard(table);
    autoSteps(table, '「' + nameOf(code) + '」 뒷면', applied);
  }

  /* 혼돈 토큰 뽑기. 뽑은 토큰은 「돌려놓기」 전까지 주머니 밖에 있다. */
  function drawToken(table) {
    if (!table.bag.length) {
      return '';
    }
    const token = sealedToken(table) || grabToken(table);
    resolveToken(table, token);
    return token;
  }

  /* 12-22: 나온 토큰 하나를 판정에 적용한다(뽑은 것 · 여럿 가운데 고른 것 · 카드가 그 토큰으로 친 것 모두). */
  function resolveToken(table, token) {
    table.drawn.push(token);
    log(table, '혼돈 토큰: ' + (MKH.text.ICONS[token] || token));
    symbolHit(table, token);
    runTokenDos(table, '공개', [token]);
    placeTokenForced(table, token);
    if (table.test && table.seats[table.test.seat]) {
      happen('토큰 공개', { seat: table.test.seat, place: table.seats[table.test.seat].at, tokens: [token], enemy: table.test.target });
    }
    if (token === 'elder_sign') {
      runElder(table, '공개');
    }
    revealAnother(table, token);
  }

  /* 12-15 망령 「'다른 토큰을 공개합니다' 기능이 제대로 자동화가 안 돼서 회합 어려움에서 추종자 뽑자마자 바로 성공 떠버리고」:
     판정 중에 뽑은 토큰의 글이 곧바로 「다른 혼돈 토큰을 하나 더 공개합니다」로 시작하면(보정 숫자 뒤 포함 — 회합 어려움의 추종자) 한 개를 더 뽑는다. 축복 · 저주도 같다.
     「~라면 다른 토큰을 …」처럼 조건이 붙은 글은 탁자가 판단하지 않고 알림만 남긴다(확실할 때만). 자동 처리를 껐으면 하지 않는다. */
  const ANOTHER_TOKEN = /다른 (?:혼돈 )?토큰을 하나 더 공개|reveal (?:another|an additional) (?:chaos )?token/i;
  const ALWAYS_ANOTHER = ['bless', 'curse'];

  function anotherToken(table, token) {
    if (ALWAYS_ANOTHER.includes(token)) {
      return 'always';
    }
    const effect = tokenLine(table, token)
      .replace(/^.*?\[[a-z_]+\]\s*:?\s*/, '')
      .replace(/^[+−-]?\s*(?:\d+|X)\s*\.\s*/, '');
    if (!ANOTHER_TOKEN.test(effect)) {
      return '';
    }
    return effect.search(ANOTHER_TOKEN) === 0 ? 'always' : 'maybe';
  }

  /* 12-22 「~라면 다른 토큰을 하나 더 공개」(구문 「토큰 더 …」): 조건이 맞으면 뽑고, 안 맞으면 뽑지 않는다. 줄이 없는 토큰은 전처럼 글을 보고(anotherToken). */
  function anotherByRule(table, token) {
    const rules = tokenIfRules(table, 'tokenMore', token);
    const seat = table.seats[table.test.seat];
    if (!rules.length || tokenMuted(table, token)) {
      return '';
    }
    return rules.some((rule) => condMet(table, seat, rule.cond, tokenItem(table, seat))) ? 'always' : 'no';
  }

  function revealAnother(table, token) {
    const name = MKH.text.ICONS[token] || token;
    const kind = table.test && autoOn(table) ? anotherByRule(table, token) || anotherToken(table, token) : '';
    if (kind === 'maybe') {
      log(table, '알림 — ' + name + ': 글의 조건이 맞으면 토큰을 하나 더 뽑아 주세요(「토큰 뽑기」).');
    } else if (kind === 'always' && table.bag.length) {
      autoLog(table, name + ' 토큰의 글대로 혼돈 토큰을 하나 더 뽑았어요.');
      drawToken(table);
    }
  }

  function returnTokens(table) {
    clearSideTokens(table);
    table.bag.push(...table.drawn.filter((token) => !SINGLE_USE_TOKENS.includes(token)));
    table.drawn = [];
  }

  /* 12-09 09:20 망령 「여기서 토큰을 골라 취소하거나 그것만 선택할 수 있는 기능도」: 뽑은 토큰 하나를 무르거나(주머니로), 그것만 남기고 나머지를 무른다. */
  function dropDrawn(table, index, keepOnly) {
    const back = realTokens(
      table,
      table.drawn.filter((token, at) => (keepOnly ? at !== index : at === index)),
    );
    table.drawn = table.drawn.filter((token, at) => (keepOnly ? at === index : at !== index));
    table.bag.push(...back.filter((token) => !SINGLE_USE_TOKENS.includes(token)));
  }

  function changeBag(table, token, by) {
    const index = table.bag.indexOf(token);
    if (by > 0) {
      table.bag.push(token);
    } else if (index >= 0) {
      table.bag.splice(index, 1);
    }
  }

  /* 난이도에 맞는 참조 카드 면에서 그 토큰의 효과 줄을 찾는다. */
  function tokenEffect(table, token) {
    const reference = MKH.data.card(table.ref);
    if (!reference || !MKH.text.ICONS[token]) {
      return '';
    }
    const face = ['hard', 'expert'].includes(table.difficulty) ? reference.back_text : reference.text;
    return (
      String(face || '')
        .split('\n')
        .find((line) => line.includes('[' + token + ']')) || ''
    );
  }

  /* ── 조각 08_test.js — 판정 · 내보내는 표 ── */
  /* ── 판정 ── 계산(능력치 + 커밋 아이콘 + 보정 + 토큰)과 결과 단추만 제안한다. 난이도 · 보정은 언제든 손으로 고친다. */
  /* 판정 종류: [딱지, 능력, 행동을 쓰는가]. 대상이 있으면 난이도를 거기서 읽는다(장막 · 전투 · 회피). */
  const TEST_KINDS = {
    investigate: ['조사', 'intellect', true],
    fight: ['전투', 'combat', true],
    evade: ['회피', 'agility', true],
    willpower: ['의지 판정', 'willpower', false],
    intellect: ['지식 판정', 'intellect', false],
    combat: ['힘 판정', 'combat', false],
    agility: ['민첩 판정', 'agility', false],
  };
  const PLAIN_DIFFICULTY = 2;
  /* 숫자가 정해진 기호 토큰. 나머지 기호는 시나리오 참조 카드의 글에서 숫자를 읽는다. */
  const FIXED_TOKEN_VALUES = { bless: 2, curse: -2, frost: -1 };

  function testDifficulty(table, kind, targetUid, seat) {
    if (kind === 'investigate') {
      const place = placeOf(table, targetUid);
      const attached = place ? (place.attach || []).reduce((sum, code) => sum + MKH.auto.attachShroud(code), 0) : 0;
      /* 12-21 손 보정(장소 창 「장막값 보정」 — 손전등 · 「이 장소의 장막값 -n」 효과를 손으로): 0 밑으로는 안 내려간다. */
      /* 해골 만능 열쇠: 「장막값: =1」이 붙어 있으면 인쇄된 값 대신. */
      const set = place ? (place.attach || []).map((code) => MKH.auto.attachShroudSet(code.code || code)).find((value) => value !== null) : undefined;
      const printed = set !== undefined ? set : place ? placePrinted(table, place) : 0;
      return place ? Math.max(0, printed + attached + (place.shroudBy || 0) + alwaysShroud(table, place, seat)) : 0;
    }
    const enemy = table.enemies.find((item) => item.uid === targetUid);
    if (!enemy) {
      return PLAIN_DIFFICULTY;
    }
    return Math.max(0, enemyValue(table, enemy, kind, seat));
  }

  const TEST_ACTS = { investigate: '조사', fight: '전투', evade: '회피' };

  function startTest(table, seat, kind, targetUid) {
    const [label, skill, usesAction] = TEST_KINDS[kind];
    returnTokens(table);
    table.test = {
      kind,
      skill,
      seat: seat.id,
      target: targetUid || '',
      difficulty: testDifficulty(table, kind, targetUid, seat),
      committed: [],
      assist: [],
      mod: 0,
    };
    if (usesAction && seat.actions > 0) {
      seat.actions -= 1;
    }
    log(table, seat.name + ': ' + label + '을(를) 시작했어요' + (usesAction ? '(행동 1)' : '') + '.');
    seat.tests = { round: table.round, count: (seat.tests || {}).round === table.round ? seat.tests.count + 1 : 1 };
    warnBanned(table, seat, label);
    if (usesAction) {
      payExtra(table, seat, TEST_ACTS[kind]);
    }
    ruleSkill(table);
    takeNextTest(table, seat);
    takeTokenRules(table, seat);
    forcedCommits(table, seat);
    starCommit(table, seat);
    struckForced(table, seat, kind, targetUid);
    testHereForced(table, seat, kind, targetUid);
  }

  /* 12-22 「차례대로 전부」(장소 묶음 — 「이 장소를 조사하려 할 때」 · 「이 장소에서 공격할 때」): 판정하는 조사자가 선 장소의 줄. 난이도를 다시 본다. */
  const TEST_HERE = { investigate: '조사할 때', fight: '전투할 때', evade: '회피할 때' };

  function testHereForced(table, seat, kind, targetUid) {
    const place = autoOn(table) && placeOf(table, seat.at);
    if (place && TEST_HERE[kind] && MKH.auto.forced(place.code, TEST_HERE[kind]).length) {
      runForced(table, seat, placeItem(place), TEST_HERE[kind]);
      if (table.test) {
        table.test.difficulty = testDifficulty(table, kind, targetUid, seat);
      }
    }
  }

  /* 12-22 「차례대로 전부」(결사단 추종자 「이 적을 공격하려 할 때 파멸 1」): 공격을 시작하자마자 하고 난이도를 다시 본다. */
  function struckForced(table, seat, kind, targetUid) {
    const enemy = kind === 'fight' && autoOn(table) && table.enemies.find((one) => one.uid === targetUid);
    if (enemy && MKH.auto.forced(enemy.code, '공격받을 때').length) {
      runForced(table, seat, { code: enemy.code, uid: enemy.uid }, '공격받을 때');
      table.test.difficulty = testDifficulty(table, kind, targetUid, seat);
    }
  }

  /* 12-17 07:59: 장소 능력의 판정(「[action]: Test [willpower] (3)」) — 능력 판정을 행동 1로 열고 난이도를 그 수로. 판정 뒤의 일은 카드 글대로 손으로. */
  /* 12-19: code 를 주면 그 장소에 놓인 카드(이야기 자산)의 판정. */
  function startPlaceTest(table, seat, placeUid, index, code = '') {
    const place = placeOf(table, placeUid);
    const source = code || place.code;
    const test = MKH.auto.placeTests(source)[index];
    startTest(table, seat, test.skill);
    table.test.difficulty = test.difficulty;
    table.test.source = source;
    if (test.success) {
      table.test.successDo = [{ seat: seat.id, code: source, effects: test.success }];
    }
    if (seat.actions > 0) {
      seat.actions -= 1;
    }
    log(
      table,
      seat.name +
        ': 「' +
        nameOf(source) +
        '」의 능력 — ' +
        test.label +
        ' 판정 (' +
        test.difficulty +
        ', 행동 1). ' +
        (test.success ? '성공하면 탁자가 카드 글대로 해요.' : '판정 뒤의 일은 카드 글대로 해 주세요.'),
    );
  }

  /* 하던 판정의 종류만 바꾼다(올린 카드 · 보정은 그대로, 난이도는 새 종류에 맞게). 조사는 지금 있는 장소가 대상. 행동은 더 쓰지 않는다. */
  /* 전투 · 회피의 상대가 될 수 있는 적: 그 조사자와 교전한 적과 같은 장소의 적(판정 창 · 판정 칸의 대상 고르기가 같이 쓴다). */
  function testFoes(table, seat) {
    return table.enemies.filter((enemy) => enemy.engaged === seat.id || (seat.at && enemy.at === seat.at));
  }

  /* target 을 주면 전투 · 회피의 상대를 그 적으로(17:11 망령 「전투/회피는 대상 지정도 편하면」). */
  function setTestKind(table, kind, chosen = '') {
    const test = table.test;
    const seat = table.seats[test.seat];
    const target = kind === 'investigate' ? seat.at : ['fight', 'evade'].includes(kind) ? chosen || test.target : '';
    Object.assign(test, { kind, skill: TEST_KINDS[kind][1], target, difficulty: testDifficulty(table, kind, target) });
  }

  /* 판정의 종류는 그대로 두고 쓰는 능력만 바꾼다(카드의 「… 대신 …을 사용」). 올린 카드의 아이콘도 그 능력으로 센다. */
  function setTestSkill(table, skill) {
    table.test.skill = skill;
  }

  /* 손의 카드를 판정에 올리거나 내린다. */
  function toggleCommit(table, handIndex) {
    const index = table.test.committed.indexOf(handIndex);
    if (index >= 0) {
      refundSpent(table, table.seats[table.test.seat].hand[handIndex]);
      table.test.committed.splice(index, 1);
    } else {
      const seat = table.seats[table.test.seat];
      const blocked = commitBlocked(table, seat, seat.hand[handIndex]);
      if (blocked) {
        log(table, '알림 — 「' + nameOf(seat.hand[handIndex]) + '」은(는) ' + blocked + ' 올릴 수 있어요.');
        return;
      }
      table.test.committed.push(handIndex);
      commitNowEffects(table, seat, seat.hand[handIndex]);
    }
  }

  /* 12-15 16:59 망령 「남들도 다른 사람 판정창 보고 커밋 던져줄 수 있게」: 판정하는 조사자가 아닌 사람이 올린 카드는 손에서 꺼내 test.assist([{ seat, code }])에 둔다
     (손 번호로 적는 committed 와 달리 그 사람의 손이 바뀌어도 그대로). 판정이 끝나면 주인의 버린 더미로, 내리면 주인의 손으로.
     같은 장소가 아니거나 한 사람이 둘째 장을 올리면 규칙을 알리기만 한다(막지 않는다 — 카드 효과로 되는 경우가 있다). */
  function assistCommit(table, seatId, handIndex) {
    const test = table.test;
    const seat = table.seats[seatId];
    const tester = table.seats[test.seat];
    /* 12-17 02:00 위험(Peril): 위험 카드가 연 판정에는 다른 조사자가 카드를 올리지 못한다. */
    if (test.source && MKH.data.hasPeril(test.source)) {
      log(table, '알림 — 「' + nameOf(test.source) + '」은(는) 위험 카드라 다른 조사자가 판정에 카드를 올릴 수 없어요.');
      return;
    }
    const blocked = commitBlocked(table, seat, seat.hand[handIndex]);
    if (blocked) {
      log(table, '알림 — 「' + nameOf(seat.hand[handIndex]) + '」은(는) ' + blocked + ' 올릴 수 있어요.');
      return;
    }
    const code = seat.hand.splice(handIndex, 1)[0];
    test.assist = (test.assist || []).concat([{ seat: seatId, code }]);
    log(table, seat.name + ': 「' + nameOf(code) + '」을(를) ' + tester.name + '의 판정에 올렸어요.');
    commitNowEffects(table, seat, code);
    if (seat.at !== tester.at) {
      noteLog(table, '규칙상 다른 조사자의 판정에는 같은 장소에 있어야 카드를 올릴 수 있어요(' + seat.name + '은(는) 다른 장소).');
    } else if (test.assist.filter((item) => item.seat === seatId).length > 1) {
      noteLog(
        table,
        '규칙상 다른 조사자의 판정에는 한 사람이 카드 1장까지 올려요(' +
          seat.name +
          ' ' +
          test.assist.filter((item) => item.seat === seatId).length +
          '장).',
      );
    }
  }

  function assistReturn(table, index) {
    refundSpent(table, (table.test.assist[index] || {}).code);
    const item = table.test.assist.splice(index, 1)[0];
    const seat = item && table.seats[item.seat];
    if (seat && item.beneath) {
      log(table, seat.name + ': 밑 카드 「' + nameOf(item.code) + '」을(를) 이번 판정에서 내렸어요.');
    } else if (seat) {
      seat.hand.push(item.code);
      log(table, seat.name + ': 판정에 올린 「' + nameOf(item.code) + '」을(를) 손으로 되돌렸어요.');
    }
  }

  /* 판정을 끝내지 않고 거둘 때(판정하던 조사자를 내릴 때): 남이 올린 카드는 주인의 손으로. */
  function returnAssists(table) {
    (table.test.assist || [])
      .filter((item) => !item.beneath)
      .forEach((item) => table.seats[item.seat] && table.seats[item.seat].hand.push(item.code));
  }

  /* 판정에 올린 카드 전부 [자리, 카드] — 판정하는 조사자의 것과 남이 올린 것. */
  function committedCards(table) {
    const test = table.test;
    const tester = table.seats[test.seat];
    return test.committed
      .map((handIndex) => [tester, tester.hand[handIndex]])
      .concat((test.assist || []).map((item) => [table.seats[item.seat], item.code]));
  }

  /* 12-09 23:45 망령 「더 공통 자동화」: 판정에 올린 카드의 구문 「올리면: …」 — 추가 피해 · 추가 단서는 넣을 양을 셀 때 더하고(testAmount), 「성공하면 …」은 판정을 끝낼 때 한다. */
  /* 12-17 08:19: 「차이 n 이상이면 …」 — 성공한 차(합 − 난이도)가 n 이상일 때만 더한다. 판정 전 · 실패면 margin 은 -1. */
  function marginParts(commit, margin) {
    return [commit].concat((commit.margin || []).filter((entry) => margin >= entry.at));
  }

  function commitExtra(code, kind, margin) {
    return MKH.auto
      .commits(code)
      .flatMap((commit) => marginParts(commit, margin))
      .reduce((sum, part) => sum + (part.extra[kind] || 0), 0);
  }

  /* 성공한 차이(카드가 바꾼 만큼 더하고 0 밑으로는 안 간다 — 「차이 0 으로 성공」은 0). */
  function passedBy(table, result) {
    return table.test.zeroMargin ? 0 : Math.max(0, result.total - table.test.difficulty + (table.test.marginBy || 0));
  }

  function testMargin(table, result) {
    return result.drawn && result.success && !table.test.autoSuccess ? passedBy(table, result) : -1;
  }

  /* 성공했을 때 넣을 양(피해 · 단서): 손으로 정한 양(test.amount — 기본 1) + 지금 올려 둔 카드의 추가분(그 판정 종류에 맞는 것만). */
  function testAmount(table) {
    const base = baseAmount(table);
    return base + tokenExtra(table, base);
  }

  function baseAmount(table) {
    const test = table.test;
    const margin = testMargin(table, testResult(table));
    const extra = liveCards(table, committedCards(table)).reduce((sum, [, code]) => sum + commitExtra(code, test.kind, margin), 0);
    return Math.max(0, (test.amount || 1) + extra - (test.less || 0));
  }

  /* 12-19 아르카트의 칼날(꾸밈 「성공하면 토큰 최대 n 덜어 추가 피해」): 적을 쓰러뜨리는 데 드는 만큼만 덜어 더한다 — 남는 자원은 카드에 남긴다. */
  function tokenExtra(table, base) {
    const rule = table.test.tokenExtra;
    const item = rule ? table.seats[table.test.seat].play.find((one) => one.uid === rule.uid) : null;
    const enemy = table.enemies.find((one) => one.uid === table.test.target);
    return item && enemy ? Math.min(rule.max, item.tokens || 0, Math.max(0, healthLeft(table, enemy) - base)) : 0;
  }

  function spendTokenExtra(table, count) {
    const item = table.seats[table.test.seat].play.find((one) => one.uid === table.test.tokenExtra.uid);
    item.tokens -= count;
    log(table, '「' + nameOf(item.code) + '」에서 자원 ' + count + '을(를) 덜어 피해를 더했어요(남은 ' + item.tokens + ').');
  }

  /* 12-17 10:03: 판정에 실패했을 때 올린 카드의 「실패하면 …」(「분부대로」 · 문밖으로) — 카드의 주인이 받는다. */
  function commitFailEffects(table, cards) {
    cards.forEach(([seat, code]) => {
      const effects = MKH.auto.commits(code).flatMap((commit) => commit.fail || []);
      if (effects.length && seat) {
        autoLog(table, seat.name + ': 「' + nameOf(code) + '」 — 판정에 실패해 카드의 효과를 받았어요.');
        runEffects(table, seat, { code }, effects);
      }
    });
  }

  /* 올린 그 자리에서 하는 일(「올릴 때 …」 — 문밖으로의 자원 · 자기 희생 알림). 내렸다 다시 올려도 다시 하니 그때는 손으로 되돌린다. */
  function commitNowEffects(table, seat, code) {
    const effects = MKH.auto.commits(code).flatMap((commit) => commit.onCommit || []);
    if (effects.length && autoOn(table)) {
      autoLog(table, seat.name + ': 「' + nameOf(code) + '」 — 올린 효과를 받았어요.');
      runEffects(table, seat, { code }, effects);
    }
  }

  /* cards = [[자리, 카드]] — 카드의 효과는 그 카드의 주인이 받는다(남이 올린 카드도). */
  /* 「카드 뽑기 차이만큼 최대 n」(올 인): 성공한 차이만큼. commitSuccessEffects 가 그 동안 table.margin 에 적어 둔다. */
  function effectDrawByMargin(table, seat, item, effect) {
    effectDraw(table, seat, item, { count: Math.min(effect.max, table.margin || 0) });
  }

  /* 「판정한 적 회피」(기절 타격): 공격 판정에 성공했으면 그 적을 소진하고 교전을 푼다. */
  function effectEvadeTested(table) {
    const test = table.test;
    const enemy = test && test.kind === 'fight' && table.enemies.find((other) => other.uid === test.target);
    if (enemy && table.enemies.includes(enemy)) {
      Object.assign(enemy, { exhausted: true, engaged: '' });
      autoLog(table, '「' + nameOf(enemy.code) + '」을(를) 저절로 회피했어요(소진 · 교전 풀림).');
    }
  }

  function commitSuccessEffects(table, cards, margin) {
    cards.forEach(([seat, code]) => {
      const effects = MKH.auto
        .commits(code)
        .flatMap((commit) => marginParts(commit, margin))
        .flatMap((part) => part.success);
      if (effects.length && seat) {
        autoLog(table, seat.name + ': 「' + nameOf(code) + '」 — 판정에 성공해 카드의 효과를 받았어요.');
        table.margin = margin;
        runEffects(table, seat, { code }, effects);
        delete table.margin;
      }
    });
  }

  function tokenLine(table, token) {
    if (token !== 'elder_sign') {
      return tokenEffect(table, token);
    }
    const seat = table.seats[table.test ? table.test.seat : table.active] || {};
    return (
      String((MKH.data.card(seat.code) || {}).text || '')
        .split('\n')
        .find((part) => part.includes('[elder_sign]')) || ''
    );
  }

  /* 구문 DB 가 아는 보정: 고대 표식은 판정하는 조사자의 것, 기호 토큰은 시나리오 참조 카드의 난이도 면 것. 모르면 undefined, 세어야 하는 값(X)이면 null. */
  function knownModifier(table, token) {
    if (token === 'elder_sign') {
      const seat = table.seats[table.test ? table.test.seat : table.active] || {};
      return MKH.auto.elderSign(seat.code);
    }
    return MKH.auto.tokenModifier(table.ref, ['hard', 'expert'].includes(table.difficulty) ? 'back' : 'front', token);
  }

  /* 12-19 「토큰 마다 …」의 셈: 판정하는 조사자의 단서 · 그 영어 이름의 적 · 그 특성의 장소. */
  const TOKEN_COUNTS = {
    '내 단서': (table, seat) => seat.clues || 0,
    '이름 적': (table, seat, arg) => table.enemies.filter((enemy) => englishName(enemy.code) === arg.toLowerCase().replace(/^the /, '')).length,
    '특성 장소': (table, seat, arg) => table.places.filter((place) => hasTraitCode(place.code, arg)).length,
    /* 12-20 깨어난 악몽 「X 는 감염된 장소 수(어려움 · 전문가 +1)」 — 「감염 장소 +1 -1」의 +n 은 더하는 수. */
    '감염 장소': (table, seat, plus) => infestedPlaces(table).length + (Number(plus) || 0),
    /* 12-20 죽음과 혹서 「희생된 민간인 1[인원]명마다」. */
    '희생 민간인': (table) => Math.floor(civSlain(table) / Math.max(1, table.order.length)),
    /* 12-20 진홍색 열쇠 「X 는 당신이 소유한 따로 둔 공허 수」(어려움 · 전문가 「1 + …」은 「내 공허 +1 -1」). */
    '내 공허': (table, seat, plus) => ownedHollows(table, seat).length + (Number(plus) || 0),
  };

  /* 12-19 20:00 망령 「엘더 사인 효과도 공식 조사자들 거 자동화」: 고대 표식 「X = <셈>」의 셈 — 판정하는 조사자 기준(구문 js/auto.js ELDER_COUNT_NAMES).
     못 세는 셈이면 손으로(X — 판정 띠에서 보정). */
  const ELDER_COUNTS = {
    '내 장소 단서': (table, seat) => (placeOf(table, seat.at) || {}).clues || 0,
    '내 장소 적': (table, seat) => table.enemies.filter((enemy) => enemy.at === seat.at).length,
    '소진된 적': (table) => table.enemies.filter((enemy) => enemy.exhausted).length,
    '특성 자산': (table, seat, arg) => seat.play.filter((item) => arg.split('|').some((trait) => hasTraitCode(item.code, trait))).length,
    '판정 토큰': (table, seat, arg) => table.drawn.filter((token) => token === arg).length,
    '손 카드': (table, seat) => seat.hand.length,
    주머니: (table, seat, arg) => table.bag.filter((token) => token === arg).length,
    '덱 위 비용': (table, seat) => Number((MKH.data.card(seat.deck[0]) || {}).cost) || 0,
    공포: (table, seat) => seat.horror,
    피해: (table, seat) => seat.damage,
    자원: (table, seat) => seat.resources,
  };

  function countedElder(table) {
    const seat = table.seats[table.test ? table.test.seat : table.active];
    const rule = seat && MKH.auto.elderCount(seat.code);
    if (!rule) {
      return null;
    }
    return ELDER_COUNTS[rule.count] ? { value: rule.per * ELDER_COUNTS[rule.count](table, seat, rule.arg) } : { value: 0, unknown: true };
  }

  /* 고대 표식 「자동 성공(: 조건)」 — 조건이 맞으면 판정은 성공(보정값은 그대로 더해 보여 준다). */
  const ELDER_WINS = [
    [/^$/, () => true],
    [/^플레이 중 (\S+)$/, (table, seat, found) => seat.play.some((item) => item.code === found[1] || nameOf(item.code) === found[1])],
    [/^내 장소 소진된 적$/, (table, seat) => table.enemies.some((enemy) => enemy.at === seat.at && enemy.exhausted)],
  ];

  function elderWins(table) {
    const test = table.test;
    const seat = test && table.seats[test.seat];
    if (!seat || !table.drawn.includes('elder_sign')) {
      return false;
    }
    return MKH.auto.elderWins(seat.code).some((cond) =>
      ELDER_WINS.some(([pattern, check]) => {
        const found = cond.match(pattern);
        return found && check(table, seat, found);
      }),
    );
  }

  /* 고대 표식을 뽑은 자리 · 판정에 성공한 뒤 그 조사자 카드의 일(구문 「고대 표식 공개: …」 · 「고대 표식 성공하면: …」). */
  function runElder(table, when) {
    const seat = table.test && table.seats[table.test.seat];
    const steps = seat ? MKH.auto.elderEffects(seat.code, when) : [];
    if (!steps.length || !autoOn(table)) {
      return;
    }
    autoLog(table, seat.name + ': 고대 표식 — ' + (when === '성공' ? '판정에 성공해 ' : '') + '조사자 카드의 일.');
    runEffects(table, seat, { code: seat.code }, steps);
  }

  /* 그 토큰이 「토큰 마다」 줄이면 { value } · 셀 수 없으면 { unknown }, 아니면 null. */
  function countedToken(table, token) {
    const side = ['hard', 'expert'].includes(table.difficulty) ? 'back' : 'front';
    const counted = MKH.auto.tokenCount(table.ref, side, token);
    if (counted) {
      return tokenWorth(table, counted);
    }
    const rule = MKH.auto.tokenEach(table.ref, side, token);
    if (!rule) {
      return null;
    }
    if (!TOKEN_COUNTS[rule.count]) {
      return { value: 0, unknown: true };
    }
    const seat = table.seats[table.test ? table.test.seat : table.active] || {};
    const value = rule.per * TOKEN_COUNTS[rule.count](table, seat, rule.arg);
    return { value: rule.max ? Math.max(-rule.max, value) : value };
  }

  const TOKEN_SCALES = {
    '': (count) => count,
    '절반 올림': (count) => Math.ceil(count / 2),
    '절반 내림': (count) => Math.floor(count / 2),
    '두 배': (count) => count * 2,
  };

  /* 「X 는 …의 수」인 기호 토큰(구문 「토큰 X …」). 셀 수 없으면(수치 칸이 없음) 전처럼 모름 — 판정 띠에서 보정한다. */
  function tokenWorth(table, rule) {
    const seat = table.seats[table.test ? table.test.seat : table.active] || seatList(table)[0];
    const count = seat ? countOf(table, seat, { code: '' }, rule.word) : null;
    if (count === null) {
      return { value: 0, unknown: true };
    }
    return { value: -Math.min(rule.most, Math.max(rule.least, TOKEN_SCALES[rule.scale](count) + rule.more)) };
  }

  /* 12-22 「차례대로 전부」: 참조 카드의 「~라면 이 토큰의 보정은 …」 · 「~라면 자동으로 실패(성공)」(구문 「토큰 값 …」) — 맞는 첫 줄. 판정 중에만 본다. */
  function turnedToken(table, token) {
    const seat = table.test && table.seats[table.test.seat];
    if (!seat || !autoOn(table)) {
      return null;
    }
    const rule = tokenIfRules(table, 'tokenWhen', token).find((one) => condMet(table, seat, one.cond, tokenItem(table, seat)));
    if (!rule) {
      return null;
    }
    return { value: Number(rule.worth) || 0, fail: rule.worth === '자동 실패', win: rule.worth === '자동 성공' };
  }

  function tokenIfRules(table, op, token) {
    return MKH.auto.tokenIfs(table.ref, op, ['hard', 'expert'].includes(table.difficulty) ? 'back' : 'front', token);
  }

  /* 토큰 하나의 보정값. { value, fail(자동 실패), unknown(숫자를 모름 — 손으로 보정) }
     숫자는 구문 DB 에서 먼저 찾고, 없으면(커스텀 조사자 · 오리지널 시나리오) 카드 글에서 읽는다. */
  function tokenValue(table, token) {
    if (tokenMuted(table, token)) {
      return { value: mutedWorth(table, token) };
    }
    if (token === 'auto_fail') {
      return { value: 0, fail: true };
    }
    const fixed = table.test && MKH.auto.fixedToken(table.seats[table.test.seat].code, token);
    if (fixed) {
      return { value: fixed.value };
    }
    if (!MKH.text.ICONS[token]) {
      return { value: Number(token) };
    }
    if (FIXED_TOKEN_VALUES[token] !== undefined) {
      return { value: FIXED_TOKEN_VALUES[token] };
    }
    const turned = turnedToken(table, token);
    if (turned) {
      return turned;
    }
    const counted = token === 'elder_sign' ? countedElder(table) : countedToken(table, token);
    if (counted) {
      return counted;
    }
    const known = knownModifier(table, token);
    if (known === null && MKH.auto.alarmTokens(table.ref).includes(token)) {
      const seat = table.seats[table.test ? table.test.seat : table.active] || {};
      return { value: -Math.ceil((seat.alarm || 0) / 2) };
    }
    if (known !== undefined) {
      return known === null ? { value: 0, unknown: true } : { value: known };
    }
    const match = tokenLine(table, token).match(/[+−-]\s*\d+/);
    return match ? { value: Number(match[0].replace('−', '-').replace(/\s/g, '')) } : { value: 0, unknown: true };
  }

  /* 12-09 망령 「의지 지식 힘 민첩 같은 스테이터스는 클릭해서 변동을 줄 수 있게(장비에 그런 것들이 많으니까) … 체력, 정신력도 일시적으로 최대치를 변동(트라우마라던가)」:
     조사자 카드의 수치는 그대로 두고 자리에 보정(seat.mods — { willpower: +1, health: -1 … })을 따로 적는다. 수치 이름 → 카드 자료의 칸. */
  const SEAT_STATS = {
    willpower: 'skill_willpower',
    intellect: 'skill_intellect',
    combat: 'skill_combat',
    agility: 'skill_agility',
    health: 'health',
    sanity: 'sanity',
  };

  function seatMod(seat, key) {
    return (seat.mods || {})[key] || 0;
  }

  /* 12-09 23:00 망령 「능력치 상시 상승하는 계통의 카드들은 구문 넣어서 자동화」: 조사자 카드 · 플레이 영역 · 위협 영역의 카드가 늘 붙여 주는 수치(구문 「능력치: …」).
     testKind 를 주면 「조사 중」 같은 그 판정에서만 붙는 줄도 센다. */
  function seatCodes(seat) {
    return [seat.code].concat(
      seat.play.map((item) => item.code),
      (seat.threat || []).map((item) => item.code),
    );
  }

  function cardStatBonus(seat, key, testKind) {
    return seatCodes(seat).reduce((sum, code) => sum + MKH.auto.statBonus(code, key, testKind), 0);
  }

  /* 보정 · 카드를 더한 지금 수치(0 아래로는 안 내려간다). */
  function seatStat(seat, key, testKind = '', handOut = 0) {
    const printed = setBase(seat, key, (MKH.data.card(seat.code) || {})[SEAT_STATS[key]] || 0);
    const base = Math.max(printed, chosenBase(seat, key));
    return Math.max(
      0,
      base +
        seatMod(seat, key) +
        phaseMod(seat, key) +
        locusMod(seat, key) +
        cardStatBonus(seat, key, testKind) +
        condStatBonus(seat, key, testKind, handOut) +
        chosenBonus(seat, key) +
        heldSum(seat, (rule) => rule.stat === key, 'by'),
    );
  }

  /* 12-17 02:52 고른 능력(구문 「능력치 고른 것 …」): 그 카드에 고른 것(item.hypothesis — 「의지 · 지식」)과 시트 향상 칸 「능력 고르기」에 적은 것. */
  const SKILL_WORDS = {
    의지: 'willpower',
    지식: 'intellect',
    힘: 'combat',
    민첩: 'agility',
    willpower: 'willpower',
    intellect: 'intellect',
    combat: 'combat',
    agility: 'agility',
  };

  function chosenSkills(seat, item) {
    const state = customOf(seat, item.code);
    const notes = (seat.customNote || {})[item.code] || {};
    const written = state.options
      .map((option, index) => (option.option.choice === 'choose_skill' && option.open ? notes[index] || '' : ''))
      .concat(item.hypothesis || '')
      .join(' ');
    return Object.keys(SKILL_WORDS)
      .filter((word) => written.toLowerCase().includes(word))
      .map((word) => SKILL_WORDS[word]);
  }

  /* 그 줄이 지금 쓰이나(「향상 n」이면 그 향상을 열었을 때만). */
  function choiceLines(seat, item) {
    return MKH.auto
      .choiceStats(item.code)
      .filter((line) => line.upgrade < 0 || Boolean((customOf(seat, item.code).options[line.upgrade] || {}).open));
  }

  function chosenBase(seat, key) {
    return seat.play.reduce((high, item) => {
      const lines = choiceLines(seat, item).filter((line) => line.base);
      return lines.length && chosenSkills(seat, item).includes(key) ? Math.max(high, ...lines.map((line) => line.by)) : high;
    }, 0);
  }

  function chosenBonus(seat, key) {
    return seat.play.reduce((sum, item) => {
      const chosen = chosenSkills(seat, item).includes(key);
      return (
        sum +
        choiceLines(seat, item)
          .filter((line) => !line.base)
          .reduce((add, line) => add + (chosen ? line.by : line.others), 0)
      );
    }, 0);
  }

  /* 차례마다 얻는 행동 수: 3 + 카드의 「행동: +1」(레오 데 루카). */
  function turnActions(seat) {
    return ACTIONS_PER_TURN + seatCodes(seat).reduce((sum, code) => sum + MKH.auto.extraActions(code), 0);
  }

  function changeSeatMod(seat, key, by) {
    seat.mods = Object.assign({}, seat.mods, { [key]: seatMod(seat, key) + by });
  }

  /* 12-09 망령 「칸 추가할 수 있는 기능은? 카리스마 같은 거 어떻게 처리하게」: 슬롯 칸 수 = 기본 + 플레이 영역 카드의 구문(「칸: 조력자 +1」) + 손으로 늘린 것(seat.slots). */
  function slotBonus(seat, name) {
    const fromCards = [seat.code].concat(seat.play.map((item) => item.code)).reduce((sum, code) => sum + MKH.auto.slotBonus(code, name), 0);
    return fromCards + ((seat.slots || {})[name] || 0);
  }

  function changeSlot(seat, name, by) {
    seat.slots = Object.assign({}, seat.slots, { [name]: ((seat.slots || {})[name] || 0) + by });
  }

  /* 지금 판정을 주머니의 토큰 하나하나로 해 봤을 때 성공하는 비율(0 ~ 100). 12-09 망령 「아니면 차라리 확률표를 보여주던가」 — 주머니 칸 대신 판정 띠에 보인다.
     글에서 숫자를 못 읽는 토큰은 0 으로, 다시 뽑는 토큰(축복 · 저주 · 서리)은 그 값만 센 어림이다. */
  /* 주머니를 토큰 종류별로: [{ token, count, draw(이 토큰이 나올 %), atLeast(이 토큰이거나 보정이 더 좋은 토큰이 나올 % — 이 보정을 버티면 성공할 확률) }], 좋은 것부터.
     자동 실패는 맨 끝(늘 실패), 숫자를 모르는 토큰(X)은 0 으로 센다. */
  function bagRows(table) {
    const total = table.bag.length;
    const kinds = Array.from(new Set(table.bag)).map((token) => {
      const value = tokenValue(table, token);
      return { token, count: table.bag.filter((item) => item === token).length, value: value.fail ? -Infinity : value.value };
    });
    kinds.sort((left, right) => right.value - left.value);
    const percent = (count) => Math.round((count / total) * 100);
    return kinds.map((kind) => ({
      token: kind.token,
      count: kind.count,
      draw: percent(kind.count),
      atLeast:
        kind.value === -Infinity ? 100 : percent(kinds.filter((other) => other.value >= kind.value).reduce((sum, other) => sum + other.count, 0)),
    }));
  }

  function testOdds(table) {
    if (!table.bag.length) {
      return 0;
    }
    const before = testResult(Object.assign({}, table, { drawn: [] }));
    const wins = table.bag.filter((token) => {
      const drawn = tokenValue(table, token);
      return !drawn.fail && Math.max(0, before.total + drawn.value) >= table.test.difficulty;
    });
    return Math.round((wins.length / table.bag.length) * 100);
  }

  /* 올린 카드 한 장의 아이콘 수. 구문 「아이콘 빼기」 카드(꿈 기생충 · 심해로부터의 속삭임 · 오만함 …)는 그만큼 뺀다. */
  function iconsOf(code, skill) {
    const card = MKH.data.card(code) || {};
    /* 12-17 금기로 빠진 아이콘(탈주의 와일드 — 그리무아르 1.2). */
    const gone = (MKH.data.tabooOf(code) || {}).noIcons || [];
    const count = (gone.includes(skill) ? 0 : card['skill_' + skill] || 0) + (gone.includes('wild') ? 0 : card.skill_wild || 0);
    return MKH.auto.has(code, 'negativeIcons') ? -count : count;
  }

  /* 12-17 11:30 망령 「응」: 판정에 올릴 수 있는 때(구문 「올리기 조건: …」) — 안 맞는 조건 글 하나, 다 맞으면 빈 글. seat = 올리는 조사자. */
  const COMMIT_CHECKS = {
    mine: (table, seat, test) => (seat.id === test.seat ? '' : '자기 판정에만'),
    alone: (table, seat, test) => (test.committed.length + (test.assist || []).length ? '다른 카드가 올라가지 않은 판정에만' : ''),
    test: (table, seat, test, cond) => (ICON_TIMES.test(table, seat, test, cond) ? '' : '그 판정(' + cond.tests.join(' · ') + ')에만'),
    at: (table, seat, test, cond) =>
      ICON_TIMES.at(table, seat, test, cond) ? '' : cond.count + ' ' + (cond.more ? '이상' : '이하') + ' ' + cond.value + '일 때만',
    per: () => '',
    unknown: () => '',
  };

  function commitBlocked(table, seat, code) {
    const test = table.test;
    const held = heldBlock(seat, '올리기 막기');
    if (held) {
      return '손에 「' + nameOf(held) + '」이(가) 없을 때만';
    }
    if (test.noCommit && test.noCommit.seat === seat.id) {
      return '이 판정에는 올릴 수 없어요(' + nameOf(test.noCommit.code) + ') — 다른 판정에만';
    }
    const ban = ruleBan(table, seat, '올리기') || ((MKH.data.card(code) || {}).type_code === 'skill' && ruleBan(table, seat, '기술 올리기'));
    if (ban) {
      return '「' + nameOf(ban.code) + '」이(가) 없을 때만';
    }
    return MKH.auto
      .commitRules(code)
      .map((cond) => COMMIT_CHECKS[cond.kind](table, seat, test, cond))
      .find(Boolean);
  }

  /* 12-17 11:30 망령 「응」: 조건 따라 붙는 아이콘(구문 「아이콘: …」 — js/auto.js ICON_CONDITIONS). 셈은 올린 카드의 주인 기준. */
  const ICON_COUNTS = {
    '남은 체력정신력': (table, seat) => seatStat(seat, 'health') - seat.damage + seatStat(seat, 'sanity') - seat.horror,
    '손 카드': (table, seat, test) => seat.hand.length - (seat.id === test.seat ? test.committed.length : 0),
    '남은 정신력': (table, seat) => seatStat(seat, 'sanity') - seat.horror,
    '내 장소 단서': (table, seat) => (placeOf(table, seat.at) || {}).clues || 0,
    자원: (table, seat) => seat.resources,
    '판의 파멸': (table) => totalDoom(table),
    '아이템 자산': (table, seat) => seat.play.filter((item) => hasTraitCode(item.code, 'Item')).length,
    '과학 도구 자산': (table, seat) => seat.play.filter((item) => hasTraitCode(item.code, 'Science') || hasTraitCode(item.code, 'Tool')).length,
    피해: (table, seat) => seat.damage,
    '교전 적': (table, seat) => table.enemies.filter((enemy) => enemy.engaged === seat.id).length,
    의지: (table, seat) => seatStat(seat, 'willpower'),
    지식: (table, seat) => seatStat(seat, 'intellect'),
    힘: (table, seat) => seatStat(seat, 'combat'),
    민첩: (table, seat) => seatStat(seat, 'agility'),
    '가장 낮은 다른 능력': (table, seat, test) =>
      Math.min(...['willpower', 'intellect', 'combat', 'agility'].filter((key) => key !== test.skill).map((key) => seatStat(seat, key))),
    '난이도 차이': (table, seat, test) => Math.max(0, test.difficulty - ((MKH.data.card(seat.code) || {})[SEAT_STATS[test.skill]] || 0)),
  };

  /* 12-22 망령 「남긴것 자동화 해」(빈틈없는 무장 · 백발백중 · 기민한 사고 · 수적 우위 · 확신): 카드에 따라 갈리는 셈 — 「판정한 카드 <영어 특성|…>」은 지금 판정을 연 카드. */
  Object.assign(ICON_COUNTS, {
    '내 카드 직업': (table, seat) => myClasses(seat).size,
    '조우 카드 판정': (table, seat, test) => ((MKH.data.card(test.source) || {}).faction_code === 'mythos' ? 1 : 0),
    '더 나온 토큰': (table) => Math.max(0, table.drawn.length - 1),
    '버린 더미 같은 카드': (table, seat, test, code) => seat.discard.filter((one) => nameOf(one) === nameOf(code)).length,
  });
  const SOURCE_COUNT = '판정한 카드 ';

  function iconCount(table, seat, test, count, code) {
    if (count.startsWith(SOURCE_COUNT)) {
      return test.source && traitsFit(test.source, count.slice(SOURCE_COUNT.length).split('|')) ? 1 : 0;
    }
    return ICON_COUNTS[count] ? ICON_COUNTS[count](table, seat, test, code) : NaN;
  }

  /* 조건 하나가 몇 번 맞나(0 이면 안 붙음). */
  const ICON_TIMES = {
    test: (table, seat, test, cond) => (cond.tests.includes(test.kind) && (!cond.basic || !test.source) ? 1 : 0),
    at: (table, seat, test, cond, code) => {
      const value = iconCount(table, seat, test, cond.count, code);
      return (cond.more ? value >= cond.value : value <= cond.value) ? 1 : 0;
    },
    per: (table, seat, test, cond, code) => {
      const value = iconCount(table, seat, test, cond.count, code) || 0;
      const times = cond.up ? Math.ceil(value / cond.unit) : Math.floor(value / cond.unit);
      return cond.max ? Math.min(cond.max, times) : times;
    },
  };

  function ruleIcons(table, owner, code, test) {
    const seat = owner || table.seats[test.seat];
    const counts = MKH.auto.iconRules(code).map((rule) => {
      const fits = rule.icons.filter((icon) => icon === 'wild' || icon === test.skill).length;
      const times = ICON_TIMES[rule.cond.kind](table, seat, test, rule.cond, code);
      return { at: rule.cond.kind === 'at', value: (rule.minus ? -1 : 1) * fits * times };
    });
    const best = counts.filter((count) => count.at).reduce((most, count) => Math.max(most, count.value), 0);
    return best + counts.filter((count) => !count.at).reduce((sum, count) => sum + count.value, 0);
  }

  /* 12-17 10:03 지도력: 다른 조사자의 판정에 올렸으면 구문 「남의 판정 아이콘: 의지 와일드」의 아이콘을 더한다. */
  function assistBonus(owner, code, test) {
    const extra = owner && owner.id !== test.seat ? MKH.auto.assistIcons(code) : [];
    return extra.filter((icon) => icon === 'wild' || icon === test.skill).length;
  }

  function testResult(table) {
    const test = table.test;
    /* 12-20 판정을 끝내는 동안(올린 카드를 손에서 뺀 뒤)은 끝내기 전의 결과로 — 「모자란 만큼」 · 「차이만큼」이 엇갈리지 않게(endTest). */
    if (test.endResult) {
      return test.endResult;
    }
    const seat = table.seats[test.seat];
    const handOut = test.committed.length;
    const base = test.plain
      ? (MKH.data.card(seat.code) || {})[SEAT_STATS[test.skill]] || 0
      : ruleBase(table, seat, test, testBase(table, seat, test, handOut));
    /* 자원으로 하는 판정(재력 과시)은 능력 판정이 아니라 만능 아이콘만 센다. */
    const iconSkill = test.baseSet && test.baseSet.pure ? '' : test.skill;
    const iconsTwice = seatRules(table, seat, '아이콘 두 배').length > 0;
    const icons = liveCards(table, committedCards(table)).reduce(
      (sum, [owner, code]) =>
        sum +
        iconsNow(test, code, iconSkill) * (iconsTwice ? 2 : 1) +
        assistBonus(owner, code, test) +
        ruleIcons(table, owner, code, test) +
        spentIconsOf(test, code),
      0,
    );
    const tokens = table.drawn.map((token) => tokenValue(table, ruleToken(table, token)));
    const tokenSum = tokens.reduce(
      (sum, item) => sum + item.value,
      ruleTokens(
        table,
        seat,
        tokens.map((item) => item.value),
      ),
    );
    const total = Math.max(0, base + icons + test.mod + tokenSum);
    const drew = (field) => table.drawn.some((token) => (test[field] || []).includes(token));
    const wins = Boolean(test.autoSuccess) || commitRulesNow(table).some((rule) => rule.wins) || tokens.some((item) => item.win) || drew('winTokens');
    const fail = Boolean(test.autoFail) || tokens.some((item) => item.fail) || drew('failTokens');
    return {
      base,
      fromCards: cardStatBonus(seat, test.skill, test.kind) + condStatBonus(seat, test.skill, test.kind, handOut),
      icons,
      tokenSum,
      total,
      fail,
      unknown: tokens.some((item) => item.unknown),
      drawn: tokens.length > 0 || wins || Boolean(test.noToken),
      success: wins || elderWins(table) || (!fail && total >= test.difficulty),
    };
  }

  /* 판정 결과에 따라 눌러 쓰는 마무리 동작들. 자동으로 실행되지 않는다. */
  function applyOutcome(table, outcome) {
    const test = table.test;
    const seat = table.seats[test.seat];
    const place = placeOf(table, test.target);
    const enemy = table.enemies.find((item) => item.uid === test.target);
    /* 12-09 09:26 망령 「피해량 조절은 어떻게 해? 추가 피해가 있을 수도 있잖아」: 성공했을 때 넣을 양(test.amount — 기본 1)을 판정 띠에서 − + 로 정한다. 단서도 같은 칸을 쓴다. */
    const amount = testAmount(table);
    test.outcomeDone = test.outcomeDone || Object.values(SUCCESS_OUTCOME).includes(outcome);
    if (outcome === 'clue' && place && (clueBarred(table, place) || ruleBan(table, seat, '단서 찾기'))) {
      log(table, '알림 — 「' + nameOf(place.code) + '」에서는 지금 단서를 발견할 수 없어요(판에 나온 카드의 효과).');
    } else if (outcome === 'clue' && place && place.clues > 0) {
      const found = Math.min(amount, place.clues);
      place.clues -= found;
      seat.clues += found;
      noteLog(table, seat.name + ': 단서 ' + found + '개를 발견했어요.');
      /* 12-17 08:54: 「이 장소의 마지막 단서를 발견한 뒤」 강제(카르코사 폐허 · 어둑한 거리 …). */
      test.lastClue = !place.clues;
      if (!place.clues && autoOn(table)) {
        runForced(table, seat, { code: place.code, place: place.uid }, '마지막 단서');
      }
    } else if (outcome === 'hit' && enemy && enemyImmune(table, enemy)) {
      log(table, '알림 — 「' + nameOf(enemy.code) + '」은(는) 피해를 받지 않아요(카드 효과로 줄 때는 적 창의 − + 로).');
    } else if (outcome === 'hit' && enemy) {
      const spent = tokenExtra(table, baseAmount(table));
      if (spent) {
        spendTokenExtra(table, spent);
      }
      const dealt = cappedDamage(table, enemy, amount, true);
      enemy.damage += dealt;
      noteLog(table, seat.name + ': 「' + nameOf(enemy.code) + '」에게 피해 ' + dealt + '.');
      defeatIfDead(table, enemy);
      test.defeated = !table.enemies.includes(enemy);
    } else if (outcome === 'evade' && enemy) {
      escapeFrom(table, seat, enemy);
      /* 12-20 「n 이상(이하) 차로 회피하면」(할리 호수의 피조물 · 할런 언스톤 · 네이선 윅): 회피당하면 강제 동안 판정 차이를 적어 둔다. */
      table.lastMargin = testMargin(table, testResult(table));
      evadedForced(table, seat, enemy);
      delete table.lastMargin;
    } else if (outcome === 'strikeBack' && enemy) {
      log(table, '「' + nameOf(enemy.code) + '」의 ' + strikeBack(table) + '!');
      enemyHits(table, enemy, seat);
    } else if (outcome === 'failEffects' && !test.failTaken) {
      takeFailEffects(table);
    } else if (SHORTFALL_TAKES[outcome]) {
      const [field, word] = SHORTFALL_TAKES[outcome];
      const short = shortfall(table);
      seat[field] += short;
      noteLog(table, seat.name + ': 판정에 ' + short + ' 모자라 ' + word + ' ' + short + '을(를) 받았어요.');
    }
  }

  /* 12-09 「회합」 2인 시험: 구울 사제(보복)에게 공격이 빗나가면 그 적이 공격해 오는데 손으로 해야 했다 —
     판정 종류 → 실패하면 적이 되받아치는 키워드(전투 = 보복, 회피 = 경계). */
  const STRIKE_BACK = { fight: '보복', evade: '경계' };

  /* 지금 판정이 실패했을 때 적이 되받아치면 그 키워드 이름, 아니면 빈 글. */
  function strikeBack(table) {
    const test = table.test;
    const word = STRIKE_BACK[test.kind];
    const enemy = table.enemies.find((item) => item.uid === test.target);
    return word && enemy && (test.strikes || foeStrikes(table, enemy, word)) ? word : '';
  }

  /* 실패했을 때 모자란 만큼 받는 것: 마무리 이름 → [자리 칸, 이름]. */
  const SHORTFALL_TAKES = { failDamage: ['damage', '피해'], failHorror: ['horror', '공포'] };

  /* 판정에 모자란 수(성공했거나 아직 안 뽑았으면 0). 자동 실패는 합을 0 으로 친다. */
  function shortfall(table) {
    const result = testResult(table);
    if (!result.drawn || result.success) {
      return 0;
    }
    return Math.max(0, table.test.difficulty - (result.fail ? 0 : result.total));
  }

  /* 판정을 끝낸다: 올린 카드는 버린 더미로, 토큰은 주머니로. */
  /* 12-15 망령 「조사 기능을 만들어놓고 성공했을 때 거기에서 단서를 발견하는 게 자동화가 안 되어 있어요」: 성공한 조사 · 전투 · 회피를 끝낼 때
     결과 단추(단서 발견 · 피해 · 회피)를 아직 안 눌렀으면 탁자가 넣고 끝낸다(자동 처리 — 넣을 양은 판정 띠의 − + 그대로). bare 면 넣지 않고 끝낸다(「결과 없이 끝내기」). */
  const SUCCESS_OUTCOME = { investigate: 'clue', fight: 'hit', evade: 'evade' };

  function settleSuccess(table) {
    const test = table.test;
    const outcome = SUCCESS_OUTCOME[test.kind];
    const result = testResult(table);
    if (outcome && result.drawn && result.success && !test.outcomeDone && autoOn(table)) {
      autoLog(table, table.seats[test.seat].name + ': 판정에 성공해 결과를 넣었어요.');
      applyOutcome(table, outcome);
    }
  }

  function endTest(table, bare = false) {
    if (!bare) {
      settleSuccess(table);
    }
    const seat = table.seats[table.test.seat];
    const result = testResult(table);
    const cards = committedCards(table);
    rememberTest(table, result);
    table.test.endResult = result;
    if (seatRules(table, seat, '첫 토큰').some(({ part }) => table.drawn.includes(part.token))) {
      table.firstTokenRound = table.round;
    }
    table.test.endCards = cards;
    const toSwarm = swarmTargets(table, seat);
    table.test.committed
      .slice()
      .sort((left, right) => right - left)
      .forEach((handIndex) => {
        const [code] = seat.hand.splice(handIndex, 1);
        if (toSwarm.has(handIndex)) {
          toSwarm.get(handIndex).swarm.push({ code, owner: seat.id });
        } else if (committedHollow(table, handIndex, code)) {
          addHollow(table, seat, code);
          autoLog(table, seat.name + ': 올린 「' + nameOf(code) + '」을(를) 공허로 따로 뒀어요.');
        } else {
          seat.discard.push(code);
        }
      });
    /* 올린 카드는 손에서 빠졌다 — 뒤의 일(「손 n장 골라 …」)이 옛 자리를 올린 카드로 여기지 않게 비운다(결과는 endResult). */
    table.test.committed = [];
    (table.test.assist || [])
      .filter((item) => !item.beneath)
      .forEach((item) => table.seats[item.seat] && table.seats[item.seat].discard.push(item.code));
    keepCommitted(table, result);
    if (result.drawn && result.success && autoOn(table)) {
      commitSuccessEffects(table, liveCards(table, cards), testMargin(table, result));
      if (table.drawn.includes('elder_sign') && !tokenMuted(table, 'elder_sign')) {
        runElder(table, '성공');
      }
      runTokenDos(table, '성공', table.drawn, testMargin(table, result));
      discardOnSuccess(table);
      successDoEffects(table);
      table.lastMargin = testMargin(table, result);
      investigatedForced(table);
      delete table.lastMargin;
    }
    const failed = result.drawn && !result.success && !commitRulesNow(table).some((rule) => rule.noFail);
    if (failed && autoOn(table)) {
      commitFailEffects(table, liveCards(table, cards));
      laterEffects(table, table.test.failDo);
      table.lastMargin = -shortfall(table);
      investigateFailedForced(table);
      hauntedOnFail(table);
      delete table.lastMargin;
    }
    const attacked = table.test.kind === 'fight' && table.enemies.find((enemy) => enemy.uid === table.test.target);
    if (attacked && result.drawn && !attacked.exhausted) {
      flee(table, attacked);
    }
    if (table.test.kind === 'fight') {
      clearMarks(table, '다음 공격');
    }
    const tokenDos = tokenDosAfter(table, failed);
    returnTokens(table);
    const { drawAfter, thenDo } = table.test;
    const ended = table.test;
    delete table.test;
    testHappened(table, ended, result);
    drawAfterTest(table, drawAfter);
    laterEffects(table, thenDo);
    tokenDos.forEach((rule) => doTokenRule(table, seat, rule, '판정을 끝낸 뒤 ', result.success ? testMargin({ test: ended }, result) : 0));
  }

  /* 12-22 「이 판정이 끝난 뒤 …」 · 「n 이상 차로 성공하지 못하면 …」(구문 「토큰 판정뒤 …」)과 실패했을 때 판정을 닫고 할 일(「토큰 실패뒤 …」 — 조우 카드 뽑기 · 이동):
     토큰을 돌려놓기 전에 걸어 두고, 판정이 닫힌 뒤 한다. */
  function tokenDosAfter(table, failed) {
    if (!autoOn(table)) {
      return [];
    }
    const live = (table.drawn || []).filter((token) => !tokenMuted(table, token));
    return tokenDoRules(table, '판정뒤', live).concat(failed ? tokenDoRules(table, '실패뒤', live) : []);
  }

  /* 판정에 성공했으니 「성공하면 이 카드 버리기」로 걸어 둔 카드를 버린다(그 사이 영역을 떠났으면 그대로). */
  function discardOnSuccess(table) {
    const rule = table.test.onSuccess;
    const seat = rule && table.seats[rule.seat];
    const item = seat && ['play', 'threat'].map((zone) => zoneItem(seat, zone, rule.uid)).find(Boolean);
    if (item) {
      autoLog(table, seat.name + ': 판정에 성공해 「' + nameOf(item.code) + '」을(를) 버려요.');
      effectDiscardSelf(table, seat, item);
    }
  }

  /* 조사에 성공한 장소에 부착된 카드의 「강제 조사 성공 뒤: …」(자욱한 안개 — 버리기). */
  /* 12-17 08:19: 장소의 「이 장소를 조사하다 판정에 실패하면 …」(강제 조사 실패 — 미술관 · 불탄 폐허 …). */
  function investigateFailedForced(table) {
    const test = table.test;
    const place = test.kind === 'investigate' && placeOf(table, test.target);
    if (place) {
      runForced(table, table.seats[test.seat], { code: place.code, place: place.uid }, '조사 실패');
    }
  }

  function investigatedForced(table) {
    const test = table.test;
    const place = test.kind === 'investigate' && placeOf(table, test.target);
    /* 12-20 식당(03173) 「조사에 성공한 뒤 손 1장 골라 버리기」: 장소 카드 자신의 줄도. */
    (place ? [place.code].concat(place.attach || []) : []).forEach((entry) =>
      runForced(table, table.seats[test.seat], { code: entry.code || entry, place: place.uid }, '조사 성공 뒤'),
    );
  }

  /* 12-22 망령 「차례대로 전부」: 적의 때 맞춘 강제는 그 적에 붙은 카드의 것도(어둠의 명령 · 제 몫을 다하라 「공격할 때」). */
  function enemyForced(table, seat, enemy, when) {
    const cards = (enemy.attached || []).map((entry) => ({ code: entry.code, uid: '', host: enemy.uid, owner: entry.owner }));
    [{ code: enemy.code, uid: enemy.uid }].concat(cards).forEach((item) => runForced(table, seat, item, when));
  }

  /* 적 하나가 조사자 하나를 공격한다: 그 적의 피해 · 공포를 준다. 소진은 부르는 쪽이 정한다(적 단계의 공격만 소진). */
  /* 12-19: 공격할 때의 강제(「강제 공격할 때: 변이 +1」 — 끔찍한 쇼고스)를 먼저 하고, 피해는 변이까지 센 값(enemyStrike). */
  function enemyHits(table, enemy, seat) {
    const card = MKH.data.card(enemy.code) || { name: enemy.code };
    if (attackBarred(table, enemy, seat)) {
      autoLog(
        table,
        '「' + card.name + '」은(는) ' + seat.name + '을(를) 공격하지 못해요' + (seat.noAttacks ? '(「' + nameOf(seat.noAttacks.code) + '」).' : '.'),
      );
      return;
    }
    if (attachedRule(enemy, '공격 안 함')) {
      autoLog(table, '「' + card.name + '」은(는) 붙은 카드 때문에 공격하지 못해요.');
      return;
    }
    if (autoOn(table)) {
      enemyForced(table, seat, enemy, '공격할 때');
    }
    const strike = Object.assign({}, enemyStrike(table, enemy));
    /* 12-20 「이 공격 피해 +n」(공격할 때의 강제가 적어 둔 것) — 이 공격 한 번만. */
    const extra = table.attackExtra || {};
    delete table.attackExtra;
    strike.damage += extra.damage || 0;
    strike.horror += extra.horror || 0;
    if (autoOn(table) && MKH.auto.strikeOne(enemy.code)) {
      strikeOneAsk(table, enemy, seat, strike);
      return;
    }
    seat.damage += strike.damage;
    seat.horror += strike.horror;
    /* 12-17 09:34 「공격을 취소한다」 사건(포위 · 몸으로 막기 …)이 무르도록 가장 최근 공격을 적어 둔다. */
    table.lastAttack = { seat: seat.id, enemy: enemy.uid, damage: strike.damage, horror: strike.horror, logN: table.logN || 0 };
    log(table, '「' + card.name + '」이(가) ' + seat.name + '을(를) 공격: 피해 ' + strike.damage + ' · 공포 ' + strike.horror + '.');
    /* 12-20 망령 「계속 해」(적 강제): 「이 적이 공격한 뒤」(어린 늑대 혼종 치유 · 순례자 시종 파멸 · 매복하는 그림자 …). */
    if (autoOn(table)) {
      enemyForced(table, seat, enemy, '공격 뒤');
    }
    happen('맞음', { seat: seat.id, place: seat.at, enemy: enemy.uid, foe: enemy.code, count: strike.damage + strike.horror });
  }

  /* 12-09 「회합」 2인 시험: 브라니티가 피해 8/8 · 공포 7/6 이 됐는데 아무 표시가 없었다 — 체력이나 정신력이 다하면 쓰러짐으로 적고 알린다.
     규칙대로 교전 중인 적은 그 장소에 남아 교전이 풀리고, 가진 단서는 그 장소에 놓인다. 외상(시트) · 카드 정리는 손으로(알림에 적는다). 탁자를 바꿀 때마다(table.js change) 본다.
     12-15 16:21 망령 「체력/정신력 다 깎여도 쓰러지는 기능이 없네요」: 자동 처리를 꺼도 한다 — 카드 효과가 아니라 기본 규칙이다(틀리면 되돌리기). */
  /* 12-16 23:59 팀원 제보 「한 번 쓰러지면 되돌리기로 되돌려도 계속 쓰러진 걸로 취급되서 턴이 안 와요」: 쓰러짐(후퇴 말고)은 피해 · 공포가 한도 밑으로 내려오면 푼다 —
     − 단추 · 치유 · 기록 창의 되돌리기 어느 길로 내려와도. 장소에 놓인 단서 · 풀린 교전은 되돌리지 않는다(알림). */
  /* 12-17 00:01 망령 「자산으로 할당 받아서 쓰러지지 않고 넘겼는 데도 쓰러진 것도 있긴 한데 … 쓰러진 거 복구시키는 기능 넣고 검토」:
     피해를 받는 순간 쓰러짐을 보던 것이 피해 나누기보다 먼저였다 — 자산(체력 · 정신력이 남은)에 나누면 버틸 수 있으면 쓰러뜨리지 않고 「위태」(seat.atRisk)로 두고 알린다.
     나눠서 한도 밑으로 내려오면 풀리고, 나누지 않기로 하면 매트의 「쓰러짐 처리」로. 쓰러진 조사자는 매트의 「쓰러짐 되돌리기」로 돌아온다(reviveSeat). */
  function checkDefeats(table) {
    seatList(table).forEach((seat) => {
      const body = seat.damage >= seatStat(seat, 'health');
      const mind = seat.horror >= seatStat(seat, 'sanity');
      if (!body && !mind) {
        delete seat.atRisk;
      }
      if (!seat.defeated && (body || mind)) {
        holdOrDefeat(table, seat, body, mind);
      } else if (DEFEAT_KINDS.includes(seat.defeated) && !body && !mind) {
        standUp(table, seat);
      }
    });
  }

  /* 남은 자산의 자리(체력 · 정신력 한도 − 쌓인 것)에 나눠도 버틸 수 없을 때만 쓰러뜨린다. */
  function holdOrDefeat(table, seat, body, mind) {
    const room = (kind) =>
      soakItems(seat, table)
        .filter((item) => soakAllows(table, seat, item, kind))
        .reduce((sum, item) => sum + Math.max(0, soakLimit(item, kind) - (item[kind] || 0)), 0);
    const survives = seat.damage - room('damage') < seatStat(seat, 'health') && seat.horror - room('horror') < seatStat(seat, 'sanity');
    if (!survives && swapsWhenDown(seat)) {
      if (!seat.atRisk) {
        seat.atRisk = true;
        log(table, '알림 — ' + seat.name + ': 쓰러지는 대신 조사자 카드를 바꿀 수 있어요. 매트의 조사자 단추를 눌러 주세요.');
      }
    } else if (!survives) {
      delete seat.atRisk;
      defeatSeat(table, seat, body, mind);
    } else if (!seat.atRisk) {
      seat.atRisk = true;
      log(
        table,
        '알림 — ' +
          seat.name +
          ': 이대로면 쓰러지지만, 자산에 피해 · 공포를 나누면 버틸 수 있어요(매트의 「피해 나누기」). 나누지 않으면 매트의 「쓰러짐 처리」를 눌러 주세요.',
      );
    }
  }

  /* 매트의 「쓰러짐 처리」(나누지 않기로 한 위태한 조사자) — 한도에 닿은 쪽으로. */
  function defeatByHand(table, seat) {
    const body = seat.damage >= seatStat(seat, 'health');
    const mind = seat.horror >= seatStat(seat, 'sanity');
    delete seat.atRisk;
    defeatSeat(table, seat, body || !mind, mind);
  }

  /* 매트의 「쓰러짐 되돌리기」: 쓰러짐 · 후퇴를 푼다. 피해 · 공포가 아직 한도면 한도 − 1 로 내린다(바로 다시 쓰러지지 않게). 놓인 단서 · 풀린 교전은 손으로. */
  function reviveSeat(table, seat) {
    const lowered = [
      ['damage', 'health'],
      ['horror', 'sanity'],
    ]
      .filter(([kind, limit]) => seat[kind] >= seatStat(seat, limit))
      .map(([kind, limit]) => {
        seat[kind] = Math.max(0, seatStat(seat, limit) - 1);
        return TAKE_WORDS[kind] + ' ' + seat[kind];
      });
    delete seat.defeated;
    delete seat.atRisk;
    log(
      table,
      seat.name +
        ': 쓰러짐을 되돌렸어요' +
        (lowered.length ? '(' + lowered.join(' · ') + '으로 내림)' : '') +
        '. 쓰러질 때 장소에 놓은 단서 · 풀린 교전은 손으로 맞춰 주세요.',
    );
  }

  const DEFEAT_KINDS = ['body', 'mind', 'both'];

  function standUp(table, seat) {
    delete seat.defeated;
    log(
      table,
      seat.name +
        ': 피해 · 공포가 한도 밑이라 쓰러짐을 풀었어요 — 다시 탁자에 돌아와요. 쓰러질 때 장소에 놓은 단서 · 풀린 교전은 손으로 맞춰 주세요.',
    );
  }

  function defeatSeat(table, seat, body, mind) {
    seat.defeated = body && mind ? 'both' : body ? 'body' : 'mind';
    table.enemies.filter((enemy) => enemy.engaged === seat.id).forEach((enemy) => (enemy.engaged = ''));
    const place = placeOf(table, seat.at);
    if (place && seat.clues) {
      place.clues += seat.clues;
    }
    seat.clues = 0;
    const trauma = [body ? '육체 외상 1' : '', mind ? '정신 외상 1' : ''].filter(Boolean).join(' · ');
    autoLog(table, seat.name + ': 쓰러져 이번 시나리오에서 빠져요.');
    autoLog(table, seat.name + ': ' + trauma + '을(를) 받아요 — 세션 노트 시트에 적어 주세요.');
    autoLog(table, seat.name + ': 교전하던 적은 그 자리에 남고, 가진 단서는 장소에 놓였어요.');
  }

  /* 12-09 「회합」 2인 시험: 거실의 「[행동]: 후퇴.」로 빠질 길이 없었다 — 후퇴한 조사자는 쓰러짐과 같이 판에서 빠지되 외상은 없다. 남은 조사자가 없으면 끝내기를 알린다. */
  const RESIGN_MARK = '<b>후퇴.</b>';

  function canResignAt(table, placeUid) {
    const place = placeOf(table, placeUid);
    return Boolean(place && place.revealed && String((MKH.data.card(place.code) || {}).text || '').includes(RESIGN_MARK));
  }

  function resignSeat(table, seat) {
    if (ruleBarred(table, seat, '후퇴', '후퇴할 수 없어요')) {
      return;
    }
    spendAction(seat, true);
    seat.defeated = 'resign';
    table.enemies.filter((enemy) => enemy.engaged === seat.id).forEach((enemy) => (enemy.engaged = ''));
    log(table, seat.name + ': 후퇴했어요. 이번 시나리오에서 빠져요.');
    if (!standingSeats(table).length) {
      log(
        table,
        '알림 — 남은 조사자가 없어요. 「시나리오 끝내기」로 결과를 적어 주세요(모두 후퇴 · 쓰러짐 — 시나리오 안내의 「결말 없음」을 보세요).',
      );
    }
  }

  /* 적 단계: 준비된 교전 중인 적이 교전 상대에게 피해 · 공포를 주고 소진한다. 사냥꾼(구문 「키워드: 사냥꾼」)은 먼저 한 걸음 움직인다. 특수 공격은 손으로. */
  /* 12-17 11:30: 거대한 적(적-장소 포함)은 교전 대신 그 장소의 조사자 모두와 교전한 것으로 친다 — 적 단계에 그 장소의 조사자마다 공격한다(규칙서 「거대」). 전에는 교전이 없어 공격하지 않았다. */
  function isMassive(enemy) {
    return MKH.auto.hasKeyword(enemy.code, KEYWORD_MASSIVE) || isEnemyLocation(enemy.code);
  }

  /* 거대 적 하나가 그 장소의 조사자마다 공격하고 소진한다. */
  function massiveHits(table, enemy) {
    const here = standingSeats(table).filter((seat) => seat.at === enemy.at);
    here.forEach((seat) => enemyHits(table, enemy, seat));
    if (here.length) {
      enemy.exhausted = !foeKeyword(table, enemy, KEYWORD_RELENTLESS);
    }
  }

  function massiveAttacks(table) {
    const giants = table.enemies.filter((enemy) => !enemy.exhausted && enemy.at && isMassive(enemy));
    giants.forEach((enemy) => massiveHits(table, enemy));
    return giants.filter((enemy) => standingSeats(table).some((seat) => seat.at === enemy.at)).length;
  }

  /* 12-19 전쟁의 참화: 정예가 아닌 적이 적 단계처럼 움직이고 공격한다 — 공격해도 소진하지 않고, 공격이 하나도 없었으면 급증. */
  function effectRavage(table, seat, item) {
    const elites = table.enemies.filter((enemy) => hasTraitCode(enemy.code, 'Elite'));
    const exhausted = new Map(table.enemies.map((enemy) => [enemy.uid, enemy.exhausted]));
    const before = { attack: table.lastAttack, damage: enemyDamage(table), count: table.enemies.length - elites.length };
    delete table.lastAttack;
    table.enemies = table.enemies.filter((enemy) => !elites.includes(enemy));
    enemyAttacks(table);
    const attacked = Boolean(table.lastAttack) || enemyDamage(table) !== before.damage || table.enemies.length < before.count;
    table.enemies.forEach((enemy) => exhausted.has(enemy.uid) && (enemy.exhausted = exhausted.get(enemy.uid)));
    table.enemies = table.enemies.concat(elites);
    if (!attacked) {
      table.lastAttack = before.attack;
      if (seat) {
        autoLog(table, '「' + nameOf(item.code) + '」 — 공격이 없어 급증: 한 장 더 뽑아요.');
        drawEncounter(table, seat, true);
      }
    }
  }
  function enemyDamage(table) {
    return table.enemies.reduce((sum, enemy) => sum + (enemy.damage || 0), 0);
  }

  function enemyAttacks(table) {
    huntersMove(table);
    const struck = massiveAttacks(table);
    warringAttacks(table);
    const attackers = table.enemies.filter(
      (enemy) => !enemy.exhausted && table.seats[enemy.engaged] && !isMassive(enemy) && !attackBarred(table, enemy, table.seats[enemy.engaged]),
    );
    attackers.forEach((enemy) => {
      const seat = table.seats[enemy.engaged];
      /* 무리: 무리 카드도 한 번씩 따로 공격한다 · 끈질김: 공격한 뒤 소진하지 않는다 · 달아남: 공격한 뒤 달아난다(12-17 01:35). */
      Array.from({ length: 1 + (enemy.swarm || []).length }).forEach(() => enemyHits(table, enemy, seat));
      enemy.exhausted = !foeKeyword(table, enemy, KEYWORD_RELENTLESS);
      flee(table, enemy);
    });
    if (!attackers.length && !struck) {
      log(table, '공격할 적이 없어요.');
    }
  }

  /* 12-09 14:31 망령 「몬스터가 기회 공격 하거나 추가 공격할 때도 있을테니 공격하는 버튼 따로 만들어야지」: 적 창의 「공격」 —
     그 적이 고른 조사자(들)를 한 번 공격한다. 기회 공격 · 추가 공격이라 적을 소진시키지 않는다(적 단계의 공격과 같은 enemyHits). */
  function enemyAttackNow(table, enemy, seatIds) {
    const seats = seatIds.map((seatId) => table.seats[seatId]).filter(Boolean);
    seats.forEach((seat) => enemyHits(table, enemy, seat));
    if (seats.length && !enemy.exhausted) {
      flee(table, enemy);
    }
    return seats.length;
  }

  /* 「공격」이 고를 수 있는 조사자: 그 적과 같은 장소에 있는 조사자(거대한 적은 교전 없이 그 장소의 모두를 친다), 아무도 없으면 모든 조사자. */
  function enemyTargets(table, enemy) {
    const here = seatList(table).filter((seat) => seat.at === enemy.at);
    return here.length ? here : seatList(table);
  }

  /* 12-09 망령 「턴 잡은 플레이어가 누군지, 턴 종료 했는지」: 턴을 끝내면 표시하고 아직 안 끝낸 다음 조사자에게 넘긴다. */
  /* 턴은 정해진 차례가 없다 — 누구든 「턴 시작하기」로 자기 턴을 잡는다(끝낸 턴을 다시 잡으면 끝냄이 풀린다). */
  function startTurn(table, seat) {
    table.active = seat.id;
    seat.done = false;
    log(table, seat.name + ': 턴을 시작했어요.');
    turnBegins(table, seat);
  }

  /* 12-17 08:19 망령 「자동화 할만한건 하자」(침수 시나리오 주요사건 20장 「숨이 막힌다」): 지금 주요사건 · 목적의 「숨막힘: n」 — 차례를 완전 범람 장소에서
     시작하면 seat.air 를 적고, 차례 동안 덜 범람한 장소에 들어가면 풀고(moveSeat), 풀리지 않은 채 차례를 끝내면 직접 피해 n(airAtTurnEnd). 차량은 알림. */
  function airRuleNow(table) {
    return ['agenda', 'act']
      .map((name) => table[name])
      .filter((deck) => deck && !deck.done && (deck.codes || [])[deck.at])
      .map((deck) => MKH.auto.airRule(deck.codes[deck.at]))
      .find(Boolean);
  }

  function turnBegins(table, seat) {
    if (!seat) {
      return;
    }
    seat.did = [];
    delete seat.turnClues;
    seatList(table).forEach((one) => dropBans(one, '차례'));
    portalOut(table, seat);
    turnForced(table, seat, '차례 시작');
    turnBeginsHere(table, seat);
    threadForced(table, '차례 시작', seat);
    delete seat.air;
    const place = placeOf(table, seat.at);
    const ride = vehicleOf(table, seat);
    if (!autoOn(table) || !airRuleNow(table) || !place || (place.flood || 0) < FLOOD_MAX || (ride && vehicleRule(ride).dry)) {
      return;
    }
    seat.air = { at: place.uid };
    autoLog(
      table,
      seat.name + ': 완전 범람한 「' + nameOf(place.code) + '」에서 차례를 시작해 숨이 막혀요 — 덜 범람한 곳으로 가지 않으면 차례 끝에 직접 피해.',
    );
  }

  function airAtTurnEnd(table, seat) {
    const rule = airRuleNow(table);
    const air = seat.air;
    delete seat.air;
    if (!air || air.breathed || !rule || !autoOn(table)) {
      return;
    }
    const place = placeOf(table, seat.at);
    if (rule.lowerOk && place && (place.flood || 0) < FLOOD_MAX) {
      return;
    }
    seat.damage += rule.damage;
    autoLog(table, seat.name + ': 숨이 막혀 직접 피해 ' + rule.damage + '.' + (rule.vehicle ? ' (차량에 탔다면 되돌려 주세요)' : ''));
  }

  /* 12-14 망령 「테스트 플레이 … 이상한 점 없는지」: 「공포에 얼어붙다」의 「강제 - 당신의 차례 끝에: 의지 판정」을 탁자가 아무 말 없이 지나쳤다 —
     판정 · 선택이 갈려 저절로 하지는 않고(12-09 「확실한 것만」), 차례를 끝낼 때 그런 카드를 알림으로 짚는다. 카드 글에서 찾는 말은 이 표에. */
  /* 12-14 (테스트 플레이): 카드 글은 「<b>강제</b> - …」 꼴이라 태그를 걷고 본다(걷기 전에는 알림이 한 번도 안 떴다). */
  const TURN_END_FORCED = [/강제\s*-\s*당신의 차례(?: 끝에|가 끝날 때)/, /Forced\s*-\s*(?:At the end of your turn|When your turn ends)/i];
  const plainText = (code) => String((MKH.data.card(code) || {}).text || '').replace(/<[^>]+>/g, '');

  /* 줄 맨 앞의 조건들이 맞는가(「라운드 1회」 는 세는 일이라 여기서 보지 않는다). */
  function forcedFits(table, seat, item, effects) {
    const lead = effects.findIndex((effect) => !['forcedCond', 'forcedIf'].includes(effect.op) || (effect.cond || {}).kind === 'onceIn');
    return effects
      .slice(0, lead < 0 ? effects.length : lead)
      .every((effect) =>
        effect.op === 'forcedIf' ? FORCED_IF[effect.when](table, item, seat, effect.arg) : condMet(table, seat, effect.cond, item),
      );
  }

  /* 12-14 망령 「조우카드 자동화 해볼법한건 시도해」: 카드 하나의 그 때 강제 효과(구문 「강제 <때>: …」)를 한다.
     확실할 때만 — 앞의 조건이 안 맞으면 말없이 지나가고, 모르는 일이 든 줄, 판정을 여는데 다른 판정이 열려 있거나 판정할 조사자가 없는 줄은 알림만 남긴다. */
  function runForced(table, seat, item, when) {
    MKH.auto.forced(item.code, when).forEach((effects) => {
      const opensTest = hasTestEffect(effects);
      const alreadyOnce = effects.every((effect) => effect.op === 'discardOneCopy') && (table.roundOnce || []).includes(item.code);
      if (alreadyOnce || !forcedFits(table, seat, item, effects)) {
        return;
      }
      if (opensTest && table.test && seat && autoOn(table)) {
        queueTest(table, seat, item, effects);
        return;
      }
      if (effects.some((effect) => effect.op === 'unknown') || (opensTest && !seat)) {
        log(table, '알림 — 「' + nameOf(item.code) + '」의 강제 효과(' + when + ')를 손으로 해 주세요(카드를 눌러 글을 봐요).');
        return;
      }
      autoLog(table, (seat ? seat.name + ': ' : '') + '「' + nameOf(item.code) + '」 강제 — ' + when + '.');
      runEffects(table, seat, item, effects);
    });
  }

  /* 차례 끝: 구문이 있는 카드는 탁자가 하고, 구문 없이 글에만 「차례 끝에」 강제가 있는 카드는 알린다. */
  function turnEndForced(table, seat) {
    turnEndDue(table, seat);
    const here = placeOf(table, seat.at);
    /* 12-22 「차례대로 전부」(우몰도스 「조사자의 차례가 끝날 때마다 준비」): 판의 적은 어디에 있든. */
    if (autoOn(table)) {
      table.enemies.slice().forEach((enemy) => runForced(table, seat, { code: enemy.code, uid: enemy.uid }, '차례 끝'));
    }
    if (here && autoOn(table)) {
      runForced(table, seat, { code: here.code, place: here.uid }, '차례 끝 여기');
      /* 12-20 진홍색 열쇠: 장소에 붙은 카드(뒤틀린 현실) · 그 장소의 적(패러다임 말소자)의 「차례를 끝낼 때 여기」. */
      (here.attach || []).forEach((code) => runForced(table, seat, { code, place: here.uid }, '차례 끝 여기'));
      table.enemies
        .filter((enemy) => enemy.at === here.uid)
        .forEach((enemy) => runForced(table, seat, { code: enemy.code, uid: enemy.uid }, '차례 끝 여기'));
    }
    [{ code: seat.code }].concat(seat.play, seat.threat).forEach((item) => {
      if (autoOn(table) && MKH.auto.forced(item.code, '차례 끝').length) {
        runForced(table, seat, item, '차례 끝');
      } else if (TURN_END_FORCED.some((mark) => mark.test(plainText(item.code)))) {
        log(table, '알림 — ' + seat.name + ': 「' + nameOf(item.code) + '」의 「강제 - 차례 끝에」를 처리해 주세요(카드를 눌러 글을 봐요).');
      }
    });
    /* 12-19 「계속」: 손에 든 채 차례를 끝내면 드러내는 카드(양자 역설 · 무모함 …)와 지금 주요사건 · 목적의 「차례 끝」(인스머스 「완전 범람한 곳이면」). */
    if (autoOn(table)) {
      seat.hand.slice().forEach((code) => runForced(table, seat, { code }, '손 차례 끝'));
      threadForced(table, '차례 끝', seat);
    }
  }

  /* 12-17 00:01 망령 「룬 새김 도끼 같이 '매 라운드 시작에, 이 카드에 충전을 1회 보충합니다.' 이거는 자동화 가능할까요?」:
     라운드 시작(신화 단계에 들어설 때)에 플레이 영역 카드의 「강제 라운드 시작: …」(토큰 보충 — 룬새김 도끼 · 초지각 · 진정한 마법 …). */
  function roundStartForced(table) {
    if (!autoOn(table)) {
      return;
    }
    seatList(table).forEach((seat) => seat.play.forEach((item) => runForced(table, seat, item, '라운드 시작')));
    threadForced(table, '라운드 시작');
  }

  /* 라운드 끝(정비 단계를 마칠 때): 조사자의 플레이 · 위협 영역과 장소에 부착된 카드의 「강제 라운드 끝: …」. */
  function roundEndForced(table) {
    if (!autoOn(table)) {
      return;
    }
    table.roundOnce = [];
    boardForced(table, '라운드 끝');
    threadForced(table, '라운드 끝');
    checkObjective(table, { roundEnd: true });
    delete table.roundOnce;
    tellDoomFull(table);
  }

  /* 12-17 08:19 망령 「자동화 할만한건 하자」: 지금 주요사건 · 주요목적 앞면의 때 맞춘 강제(「강제 라운드 끝 · 적 시작 · 적 끝: …」 — 광신도의 밤 · 마녀 집회 · 지하 저수조 …). */
  function threadForced(table, when, seat = null) {
    if (!autoOn(table)) {
      return;
    }
    ['agenda', 'act'].forEach((name) => {
      const deck = table[name];
      const code = deck && !deck.done && (deck.codes || [])[deck.at];
      if (code) {
        runForced(table, seat || table.seats[table.order[0]] || null, { code }, when);
      }
    });
    tellDoomFull(table);
  }

  /* 12-17 01:08 「적들 전체적으로 검토」: 신화 단계를 마칠 때 판 위 적의 「강제 신화 끝: …」(마법사 교단 · 비밀의 수호자 · 시체 수집자 …). */
  function mythosEndForced(table) {
    if (!autoOn(table)) {
      return;
    }
    /* 12-17 02:52 붉은 장갑을 낀 남자 「신화 단계 끝에 버린다」: 조사자의 플레이 영역 카드도 — 12-19 부터 판 전체(boardForced). */
    boardForced(table, '신화 끝');
    /* 12-20 감염이 퍼진다(06065) 「신화 단계 끝에 감염 판정」: 지금 주요사건 · 목적의 신화 끝 강제도. */
    threadForced(table, '신화 끝');
  }

  function endTurn(table, seat) {
    seat.done = !seat.done;
    if (seat.done) {
      log(table, seat.name + ': 턴을 끝냈어요.');
      airAtTurnEnd(table, seat);
      turnEndForced(table, seat);
      returnHandBack(table, seat);
      delete seat.starred;
      clearTurnEffects(table, seat);
      const next = standingSeats(table).find((item) => !item.done);
      table.active = next ? next.id : table.active;
      if (next) {
        turnBegins(table, next);
      }
    }
  }

  return {
    moveAskDone,
    agendaDecks,
    trackOf,
    isAgendaDeck,
    threadWord,
    playerDoomPlaced,
    addSwarmCards,
    dropSwarmCard,
    aroundGoal,
    doomAskPut,
    changeWards,
    placeDoom,
    locusAskDone,
    standingCut,
    othersToPlayFor,
    playForOther,
    searchHeal,
    nextCutFor,
    nextCutFree,
    takeEnemyKey,
    putEnemyKey,
    setSpent,
    placeBeneath,
    raiseAlarm,
    forceLeave,
    launchVehicle,
    launchTargets,
    stepMineCart,
    setFacing,
    engagedForced,
    happenings,
    clearHappened,
    vehicleOf,
    vehicleByUid,
    vehicleRule,
    vehicleTargets,
    putVehicle,
    boardVehicle,
    leaveVehicle,
    setDriver,
    moveVehicle,
    flipVehicle,
    removeVehicle,
    takeKey,
    dropKey,
    flipBranchRun,
    bagOf,
    bagChangesInText,
    campaignBagChange,
    isFast,
    exposeMini,
    minisAt,
    spawnAt,
    enemiesEntered,
    customOf,
    checkObjective,
    payBlocker,
    addMutations,
    hasTraitCode,
    tokenDoRules,
    enemyStrike,
    canPay,
    payPlace,
    reviveSeat,
    defeatByHand,
    roundStartForced,
    tellDoomFull,
    mulligan,
    autoOn,
    failChoiceLeft,
    failChosen,
    chooseFail,
    failChoiceAll,
    failRuleCount,
    decideChoices,
    chooseDecide,
    skipDecide,
    cannotPay,
    flipLabels,
    chooseFlip,
    openFlip: askFlip,
    dismissFlip,
    PHASES,
    seatMod,
    revealShown,
    soakItems,
    soakAllows,
    guardItems,
    soakLimit,
    soakFull,
    moveSoak,
    buttonTargets,
    playTargets,
    testButtons,
    trackUndo,
    undoAuto,
    dismissUndo,
    setAuto,
    AUTO_MARK,
    testAmount,
    actTargets,
    pressAct,
    playAct,
    turnActions,
    attachToPlace,
    moveAttached,
    leaveAgendaSide,
    attachToThread,
    leaveThread,
    threadAttached,
    chooseReveal,
    tokenFailRules,
    takeMoves,
    takeNotes,
    noteLog,
    takeAttached,
    retreat,
    shownTo,
    detachPlace,
    toDeck,
    giveAside,
    dropDrawn,
    setTestKind,
    testFoes,
    setTestSkill,
    startTurn,
    actNeed,
    payClues,
    payDefault,
    testOdds,
    bagRows,
    tokenValue,
    seatStat,
    testDifficulty,
    changeSeatMod,
    slotBonus,
    changeSlot,
    DIFFICULTIES,
    TEST_KINDS,
    setup,
    addSeat,
    removeSeat,
    seatList,
    log,
    drawCard,
    playCard,
    discardFromHand,
    zoneItem,
    leaveZone,
    takeFromPile,
    shuffleDeck,
    discardDeckTop,
    nextPhase,
    victoryPoints,
    totalDoom,
    doomLimit,
    doomFull,
    drawEncounter,
    drawEncounterForAll,
    shownList,
    shownToThreat,
    shownToDeck,
    dismissShown,
    gainResource,
    shuffleEncounter,
    takeEncounter,
    placeAside,
    spawnAside,
    placeOf,
    isEnemyLocation,
    enemyFaceOf,
    bodyOf,
    flipToEnemy,
    storyResolve,
    flipToLocation,
    toggleReveal,
    removePlace,
    drawPile,
    asideToPile,
    asideToDeck,
    explorePile,
    sealable,
    sealToken,
    releaseToken,
    useSealed,
    pressButton,
    unmetWords,
    attachAsks,
    sideTake,
    sideBury,
    attachPick,
    attachDone,
    takeAttachedToPlay,
    marketBuy,
    blackMarketReveal,
    blackMarketTake,
    buttonAsks,
    cardButtonsFor,
    pressSceneButton,
    setFlood,
    redrawSources,
    redrawToken,
    shufflePile,
    revealUnder,
    drawUnder,
    liftVeil,
    toggleInfest,
    mirageOffer,
    mirageFlip,
    setCivilians,
    hollowByHand,
    hollowFromSeat,
    otherFace,
    barrierBetween,
    setBarrier,
    setLead,
    setPhaseByHand,
    setRoundByHand,
    randomPickKinds,
    randomPick,
    hurtMoveTargets,
    moveHurt,
    barrierSides,
    flipFaceOf,
    flipEnemy,
    flipPlace,
    dropMemo,
    runForced,
    flipZoneItem,
    flipPlaceAttached,
    flipCardAttached,
    hollowChoices,
    moveEnemyRandom,
    moveEnemyTo,
    moveSeat,
    standingSeats,
    enemyHealth,
    enemyBonus,
    foePrinted,
    giveWeakness,
    discardEncounterTop,
    settleBoard,
    threadHurtForced,
    pileAllTo,
    asideSets,
    asideSetsIntoDeck,
    asideSetSpawn,
    manualAct,
    anyHosts,
    zoneToCard,
    placeAttachedToCard,
    moveCard,
    giveTo,
    swapInvestigator,
    toPursuit,
    fromPursuit,
    setPursuitStart,
    pileAroundPlace,
    encounterSets,
    purgeSetByHand,
    asideSetByHand,
    discardHandRandom,
    jumpThread,
    swapAct,
    startPlaceTest,
    ANY_TRAIT,
    defeatEnemy,
    attachCandidates,
    playAttached,
    shownToCard,
    detachCard,
    exhaustAttached,
    cardHost,
    isPermanent,
    discardEnemy,
    shownToDiscard,
    rememberSpot,
    advance,
    drawToken,
    returnTokens,
    changeBag,
    tokenEffect,
    startTest,
    toggleCommit,
    assistCommit,
    assistReturn,
    committedCards,
    testResult,
    shortfall,
    checkDefeats,
    canResignAt,
    resignSeat,
    strikeBack,
    applyOutcome,
    endTest,
    enemyAttacks,
    searchFound,
    searchWatched,
    heldBlock,
    topShown,
    endTally,
    endNotes,
    pileButtons,
    ROLES,
    enemyAttackNow,
    enemyTargets,
    endTurn,
  };
})();
