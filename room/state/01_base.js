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

  /* 자동 처리가 켜져 있나. 되돌리면 잠깐 꺼지고(같은 조작을 다시 해도 탁자가 또 대신 하지 않게 — resumeAuto 가 다시 켠다), 탁자 메뉴에서도 켜고 끈다.
     끄면 탁자가 대신 하는 일(autoLog 로 적는 것들)을 하지 않는다. 능력치 · 추가 피해처럼 보여 주기만 하는 셈은 그대로다. */
  function autoOn(table) {
    return !table.autoOff;
  }

  /* 12-23 02:10 망령 「저주받은 신봉자가 음모 카드가 되는 증상이 재발했어요」: 되돌리기가 끈 자동 처리가 그대로 꺼져 있어서, 그 뒤에 뽑은 약점이 말없이 손에 남았다.
     되돌려서 꺼진 것(autoOff = 'again' · 'once')은 다음 단계 · 차례로 넘어갈 때 저절로 켜진다. 되돌린 조작이 바로 그 넘기기였으면(again) 다시 넘기는 한 번은 꺼진 채 지나간다.
     사람이 메뉴에서 끈 것(true)은 사람이 켤 때까지 그대로 둔다. */
  function resumeAuto(table) {
    if (table.autoOff === 'again') {
      table.autoOff = 'once';
    } else if (table.autoOff === 'once') {
      table.autoOff = false;
      log(table, '되돌리느라 잠깐 끈 자동 처리를 다시 켰어요.');
    }
  }

  /* 단계 · 차례가 어디쯤인지(되돌리기 앞뒤가 다르면 되돌린 조작이 넘기기였다). */
  function flowMark(table) {
    return JSON.stringify([table.round, table.phase, table.active, Object.values(table.seats).map((seat) => Boolean(seat.done))]);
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
    const flow = flowMark(table);
    Object.entries(undo.keys || {}).forEach(([key, value]) => (table[key] = value));
    (undo.absent || []).forEach((key) => delete table[key]);
    table.undo = null;
    if (table.autoOff !== true) {
      table.autoOff = flowMark(table) === flow ? 'once' : 'again';
    }
    log(
      table,
      '되돌림 — 자동 처리(' +
        undo.lines.join(' / ') +
        ')를 그 조작 전으로 되돌렸어요. 이 일만 손으로 해 주세요 — 자동 처리는 다음 단계 · 차례에 저절로 다시 켜져요.',
    );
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
      text: MKH.text.josa(text),
      code,
      img: (seat && seat.portrait) || '',
      who: (seat && seat.name) || '',
      at: (place && place.code) || '',
      atBack: MKH.locmap.shownBack(place),
    });
  }

  /* 「모두의 화면에 한 번 뜨는 창」의 표 — 화면마다 본 것을 이 글로 적어 둔다(뒷면 창 · 폭로 창). */
  function showStamp() {
    return Date.now() + ':' + Math.random().toString(36).slice(2, 6);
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

  /* 12-23 공포의 추격전: 덮인 장소의 이름(어느 도로인지)이 판 · 기록에 그대로 보였다 — 공개 전에는 뒷면 이름(「인스머스 구도로」 · 「기차칸」). */
  function placeWord(place) {
    return MKH.data.placeName(place);
  }

  function seatList(table) {
    return table.order.map((id) => table.seats[id]).filter(Boolean);
  }

  /* 아직 쓰러지지 않은 조사자들 — 정비 · 모두 조우 카드 · 다음 턴이 이들만 센다. */
  /* 한도가 차 쓰러진 자산: 버린 더미로 — 지금 장이 그 특성에 승점을 주면 승점 더미로. */
  function dropFallen(table, owner, asset) {
    leaveZone(table, owner, 'play', asset.uid, false);
    const pile = [owner.discard, table.enc.discard].find((cards) => cards.includes(asset.code));
    if (pile && givenVictory(table, asset.code, true)) {
      pile.splice(pile.lastIndexOf(asset.code), 1);
      table.victory.push(asset.code);
      autoLog(table, '「' + nameOf(asset.code) + '」을(를) 승점 더미에 놓았어요.');
    }
  }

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
    return MKH.campaign.bagSteps(run, scen).reduce(withBagChanges, base);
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
    bearKeys(table, item, item.code, true);
    seat.play.push(item);
    tellOverLimit(table, seat, item.code);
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

  /* 12-23 캠페인 안내 창의 「진행에 적기」: 준비에서 생긴 일(진행 기록의 정산 줄 { 자리: { cards, drop, physical, mental } })을 이 탁자의 조사자에게도 —
     얻은 카드는 덱에 섞고, 덱에서 빼는 카드는 어디에 있든 거두고, 외상은 피해 · 공포로. 시트에는 세션 노트의 「정산 넣기」가 넣는다. */
  function takePrep(table, rows, where = '준비') {
    seatList(table)
      .filter((seat) => rows[seat.id])
      .forEach((seat) => {
        const { cards = [], drop = [], physical = 0, mental = 0 } = rows[seat.id];
        const kept = (list) => list.filter((code) => !drop.includes(code));
        seat.deck = kept(seat.deck);
        seat.hand = kept(seat.hand);
        seat.discard = kept(seat.discard);
        if (cards.length) {
          seat.deck = shuffle(seat.deck.concat(cards));
          ownCards(seat, cards);
        }
        seat.damage = Math.max(0, seat.damage + physical);
        seat.horror = Math.max(0, seat.horror + mental);
        const words = [
          drop.length ? '덱에서 뺌 ' + drop.map(nameOf).join(', ') : '',
          cards.length ? '덱에 섞음 ' + cards.map(nameOf).join(', ') : '',
          physical ? '피해 ' + physical : '',
          mental ? '공포 ' + mental : '',
        ].filter(Boolean);
        if (words.length) {
          log(table, seat.name + ': ' + where + '에서 — ' + words.join(' · ') + '.');
        }
      });
  }

  function giveWeakness(table, seat, trait, to) {
    const pool = weaknessPool(seat, trait);
    if (!pool.length) {
      log(table, '알림 — ' + seat.name + '에게 줄 기본 약점(' + trait + ')을 찾지 못했어요.');
      return '';
    }
    const code = shuffle(pool)[0].code;
    if (to === 'deck' && mixBarred(table, seat, [code])) {
      return '';
    }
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
  /* 12-22 조사자 덱에서 나온 약점 적은 주인(enemy.owner)이 있다 — 판을 떠나면 조우 버린 더미가 아니라 주인의 버린 더미로 간다. */
  function ownerOf(table, enemy) {
    return (enemy.owner && table.seats[enemy.owner]) || null;
  }

  /* 판을 떠나는 적에 봉인된 토큰(이그의 뱀)은 주머니로 돌아간다. */
  function freeSeals(table, card) {
    if ((card.sealed || []).length) {
      table.bag.push(...card.sealed);
      card.sealed = [];
    }
  }

  function throwFoes(table, enemies) {
    enemies.forEach((enemy) => {
      freeSeals(table, enemy);
      if (goesToPursuit(enemy.code)) {
        foeToVoid(table, enemy);
        return;
      }
      (ownerOf(table, enemy) || table.enc).discard.push(enemy.code);
    });
  }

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
      roundHorror: sheet.mental || 0,
      /* 12-17 00:31 맞춤형 카드 향상(시트의 custom · customNote) — 카드 창에 연 향상을 보이고, 비용 · 체력 · 정신력 바뀜을 탁자가 쓴다. */
      custom: sheet.custom || {},
      customNote: sheet.customNote || {},
      clues: 0,
      actions: ACTIONS_PER_TURN,
      at: '',
      done: false,
    };
    /* 시트 덱에 든 이야기 카드(지난 시나리오에서 얻은 것)는 이 조사자의 카드(0753_owner.js). */
    seat.owned = [];
    ownCards(seat, Object.keys(sheet.deck || {}));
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

  /* 12-23 전수조사: 「승점 0」이 인쇄된 카드(호텔 손님 · 용의자 · 살아 있는 방 …)도 쓰러지면 승점 더미로 가야 하는데 0 을 「없음」으로 읽어 버린 더미로 보내고 있었다.
     지금 장이 그 특성에 승점 0 을 주거나(은빛 황혼회) 빼앗는 것(「손님은 승점 0 을 잃는다」)까지 함께 본다 — 줄 「승점 0 얻음 · 잃음: <특성>」. */
  const printedVictory = (code) => typeof (MKH.data.card(code) || {}).victory === 'number';

  function givenVictory(table, code, gains) {
    return threadsNow(table)
      .flatMap((thread) => MKH.auto.victoryZero(thread))
      .some((line) => line.gains === gains && hasTraitCode(code, line.trait));
  }

  function hasVictory(table, code) {
    return printedVictory(code) ? !givenVictory(table, code, false) : givenVictory(table, code, true);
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
    if (rule.token) {
      host.tokens = Math.max(0, (host.tokens || 0) - 1);
    }
    freeSeals(table, attached);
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
    settleMinis(table);
    const cells = (table.minis || []).map((mini) => mini.cell).filter(Boolean);
    const rowMove = -Math.min(...table.places.map((place) => place.row), ...cells.map(([row]) => row));
    const colMove = -Math.min(...table.places.map((place) => place.col), ...cells.map(([, col]) => col));
    if (rowMove || colMove) {
      (table.minis || []).filter((mini) => mini.cell).forEach((mini) => (mini.cell = [mini.cell[0] + rowMove, mini.cell[1] + colMove]));
      table.places.forEach((place) => Object.assign(place, { row: place.row + rowMove, col: place.col + colMove }));
      const [rowShift, colShift] = table.shift || [0, 0];
      table.shift = [rowShift + rowMove, colShift + colMove];
    }
  }

  /* SCED 자료에서 조우 덱이 비어 있는 시나리오(준비 주머니에 다 든 것)는 「따로 둔 카드」의 적 · 재앙으로 덱을 만든다. */
  const DECK_TYPES = ['enemy', 'treachery'];

  /* 12-22 10:50 망령 「차례대로 전부」(옛것의 도시 · 열쇠 의회 · 전쟁의 사냥개 · 모 아니면 도 · 한탕과 허탕의 조우 덱이 두세 벌로 펴지던 것):
     준비 주머니에는 판본마다 같은 카드가 또 들어 있어, 인쇄된 장수까지만 센다. */
  function printedOnly(codes) {
    const most = (code) => (MKH.data.card(code) || { quantity: Infinity }).quantity || 1;
    return codes.filter((code, at) => codes.slice(0, at).filter((other) => other === code).length < most(code));
  }

  function encounterCodes(scene) {
    const listed = expand(scene.enc);
    return listed.length ? listed : printedOnly(scene.aside.filter((code) => DECK_TYPES.includes((MKH.data.card(code) || {}).type_code)));
  }

  /* 「따로 둔 카드」에서 덱 · 주요사건 · 주요목적으로 꺼내 간 카드 종류들. */
  function movedOut(scene) {
    const threads = THREADS.filter((type) => !scene[type].length);
    return Object.keys(scene.enc).length ? threads : threads.concat(DECK_TYPES);
  }

  /* 따로 둔 카드. 준비 주머니가 통째로 든 시나리오는 같은 카드가 두세 벌이라 인쇄된 장수까지만.
     12-23 03:34 (경계 너머 · 검은 별이 떠오르다의 따로 둔 카드가 두 벌): 조우 덱이 따로 적힌 시나리오도 인쇄된 장수까지만.
     12-23: 우리 자료에 없는 것(소형 은폐 카드 HC… — 탁자가 제 은폐 카드를 쓴다)은 빼고, 두 면이 제 번호를 가진 열쇠는 앞면 번호로(「09544」 → 「09544a」). */
  function asideCodes(scene) {
    const known = scene.aside.map((code) => [code, MKH.data.card(code)]).filter(([, card]) => card);
    const aside = known
      .filter(([, card]) => !movedOut(scene).includes(card.type_code))
      .map(([code, card]) => (card.type_code === 'key' ? card.code : code));
    return printedOnly(aside);
  }

  function threadCodes(scene, type) {
    const aside = scene.aside.filter((code) => (MKH.data.card(code) || {}).type_code === type);
    return stageOrder(scene[type].length ? scene[type].slice() : Array.from(new Set(aside)).sort());
  }

  /* 12-22 22:12 갈리는 주요목적을 훑다 찾음: 「돌아온」 상자가 더한 장(52035 · 51055 …)이 덱 맨 끝에 붙어 있었다 — 모두 단계가 적혀 있으면 단계 차례로. */
  function stageOrder(codes) {
    const stage = (code) => (MKH.data.card(code) || {}).stage;
    return codes.every(stage) ? codes.sort((left, right) => stage(left) - stage(right)) : codes;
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

