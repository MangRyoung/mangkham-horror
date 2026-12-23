/* 판정 화면을 그린다(글만 만든다 — 눌림은 room/table, 셈은 room/state/07999_odds.js). 12-23 22:11 망령 「스킬체크/덱 ui나 구조, 조작 더 개선」에 room/view.js 에서 나눠 옮겼다.
   ① 「판정」 창(menuHtml) ② 맵 옆 판정 칸(panelHtml — 위에서부터 누구 · 무엇, 합 대 난이도, 확률이나 결과, 올린 카드, 카드 능력, 맨 아래 지금 누를 것) ③ 손 카드의 「+n」(handMark). */
MKH.testview = (function () {
  const { escape, markup } = MKH.text;
  const rules = () => MKH.tablestate;
  const view = () => MKH.tableview;
  const cardOf = (code) => MKH.data.card(code) || { name: code, code };
  const cardHtml = (...args) => view().cardHtml(...args);
  const counter = (...args) => view().counter(...args);
  const encounterFindLabel = (...args) => view().encounterFindLabel(...args);
  const faceHtml = (...args) => view().faceHtml(...args);
  const sealedPick = (...args) => view().sealedPick(...args);
  const skillIcon = (key) => view().skillIcon(key);
  const tokenChip = (...args) => view().tokenChip(...args);

  /* 적이 아닌 표적(은폐 카드 · 공격할 수 있는 장소)의 이름. 표적이 이미 없어졌으면 빈 글. */
  function aimName(table, uid) {
    const aim = rules().aimOf(table, uid);
    return aim ? (aim.kind === '은폐' ? '은폐 카드' : MKH.data.placeName(aim.place)) : '';
  }

  function targetName(table, test) {
    const place = rules().placeOf(table, test.target);
    const enemy = table.enemies.find((item) => item.uid === test.target);
    return place ? MKH.data.placeName(place) : enemy ? cardOf(enemy.code).name : aimName(table, test.target);
  }

  /* 12-09 「회합」 2인 시험: 움켜쥐는 손(「실패한 만큼 피해」)처럼 모자란 만큼 받는 재앙이 많다 — 실패하면 모자란 수만큼 피해 · 공포를 받는 단추. */
  function shortfallButtons(table, result) {
    const short = rules().shortfall(table);
    if (!result.drawn || result.success || !short) {
      return '';
    }
    const striker = rules().strikeBack(table);
    /* 12-14 (테스트 플레이): 조사 · 전투 · 회피 행동이 빗나갈 때마다 「피해 2 받기 · 공포 2 받기」가 떠서 눌러야 하는 줄 알기 쉬웠다 —
       모자란 만큼 받는 것은 재앙이 시키는 능력치 판정(의지 · 지식 · 힘 · 민첩)에서만 내민다. */
    const shortTakes = SUCCESS_OUTCOMES[table.test.kind]
      ? ''
      : `<span class="hint">모자란 만큼: ${short}</span>` +
        `<button class="ghost" data-do="outcome" data-id="failDamage">피해 ${short} 받기</button>` +
        `<button class="ghost" data-do="outcome" data-id="failHorror">공포 ${short} 받기</button>`;
    return (
      failEffectsButton(table, short) +
      failChoiceHtml(table) +
      (striker ? `<button data-do="outcome" data-id="strikeBack">${escape(striker)} — 적의 공격 받기</button>` : '') +
      shortTakes
    );
  }

  /* 12-14 망령 「할 수 있는거 전부 다 해」: 폭로가 「실패하면 … 중 하나를 고른다」면 선택지마다 단추(모자란 만큼 고르는 카드는 남은 수를 적는다).
     다 고르면 흐려진다. 못 읽은 선택지는 「다른 선택지 — 손으로」. */
  function failChoiceHtml(table) {
    const pending = table.test.failChoice;
    const rule = pending ? MKH.auto.failChoice(pending.code) : null;
    if (!rule) {
      return '';
    }
    const left = rules().failChoiceLeft(table);
    /* 12-19 지옥불: 단서가 n 개 이상이면 고르지 않고 「둘 다」 하나만. */
    const all = rules().failChoiceAll(table);
    const buttons = all
      ? `<button data-do="failChoose" data-id="-1">단서 ${rule.allAt}개 이상 — 둘 다 받기</button>`
      : rule.options
          .map(
            (option, at) =>
              `<button data-do="failChoose" data-id="${at}"${left && !rules().failChosen(table, at) ? '' : ' disabled'}>${escape(option.manual ? '다른 선택지 — 손으로' : MKH.auto.optionWords(option.text, (code) => cardOf(code).name))}</button>`,
          )
          .join('');
    return `<span class="hint">${escape(cardOf(pending.code).name)} — ${left ? '하나 고르기' + (rule.each ? ' (남은 ' + left + '번)' : '') : '다 골랐어요'}</span>${buttons}`;
  }

  function drawnChoiceHtml(picked) {
    return picked < 0
      ? ''
      : '<span class="drawnchoice"><button class="ghost mini" data-do="drawnDo" data-id="drop">이 토큰 취소</button>' +
          '<button class="ghost mini" data-do="drawnDo" data-id="only">이 토큰만 선택</button></span>';
  }

  /* 12-09 23:00 망령 「폭로 … 작업해보고」: 폭로가 연 판정(「실패하면 …」)은 카드가 말한 것을 한 단추로 받는다. 받으면 흐려진다. */
  function failEffectsButton(table, short) {
    const test = table.test;
    const tokenRules = rules().tokenFailRules(table);
    const takes = (test.onFail || [])
      .map((rule) => (rule.take === 'damage' ? '피해 ' : '공포 ') + rules().failRuleCount(rule, short))
      .concat(tokenRules.filter((rule) => rule.take).map((rule) => (rule.take === 'damage' ? '피해 ' : '공포 ') + rule.count));
    const drops = tokenRules
      .filter((rule) => rule.dropClues)
      .map((rule) => '단서 ' + rule.dropClues + ' 장소에 ' + (test.failTaken ? '놓음' : '놓기'));
    /* 12-21: 무엇을 하는지 적는다(「경보 +1」 · 「변이 +1 …」 — 구문 줄의 일 그대로). */
    const dos = rules()
      .tokenDoRules(table, '실패', table.drawn || [])
      .map((rule) => tokenDoWords(rule.line) + (test.failTaken ? ' 함' : ' 하기'));
    const parts = (takes.length ? [takes.join(' · ') + (test.failTaken ? ' 받음' : ' 받기')] : []).concat(
      drops,
      dos,
      test.onFailThreat ? ['위협 영역에 ' + (test.failTaken ? '놓음' : '놓기')] : [],
    );
    const finds = tokenRules
      .filter((rule) => rule.find)
      .map(
        (rule) =>
          `<button data-do="encFindFor" data-id="${escape(rule.find)}">기호 토큰 — ${escape(encounterFindLabel(table, rule.find))} 찾아 뽑기</button>`,
      )
      .join('');
    if (!parts.length) {
      return finds;
    }
    const label = escape(test.source ? cardOf(test.source).name : '기호 토큰') + ' — ' + parts.join(' · ');
    return `<button data-do="outcome" data-id="failEffects"${test.failTaken ? ' disabled' : ''}>${label}</button>` + finds;
  }

  /* 짧은 일은 그대로, 조건 · 고르기가 든 긴 줄은 「토큰에 적힌 일」로(글은 판정 띠의 토큰 줄에 있다). */
  function tokenDoWords(line) {
    const words = line.split(': ').slice(1).join(': ').replace(/^일 /, '');
    return /[:{|;]/.test(words) ? '토큰에 적힌 일' : words;
  }

  /* 12-14 망령 「테스트 플레이 진행하면서 … 불편한 점 없는지」: 조사에 성공하고 「단서 1 발견」 대신 머리의 「판정 끝내기」를 누르면 단서 없이 조용히 끝났다 —
     성공해서 넣을 결과가 있을 때는 머리 단추를 「결과 없이 끝내기」로 바꿔 고를 것을 보이게 한다. */
  /* 판정 종류 → 성공했을 때의 결과 단추 [결과 이름(state.js applyOutcome), 단추 글 — 양을 받는 함수]. */
  const SUCCESS_OUTCOMES = {
    investigate: ['clue', (amount) => '단서 ' + amount + ' 발견'],
    fight: ['hit', (amount) => '피해 ' + amount],
    evade: ['evade', () => '회피 처리'],
  };

  /* 표적이 은폐 카드면 「피해 1 · 회피 처리」가 아니라 드러내기. */
  function offerWords(table, offer, amount) {
    const aim = rules().aimOf(table, table.test.target);
    return aim && aim.kind === '은폐' ? '은폐 카드 드러내기' : offer[1](amount);
  }

  /* 조사에 성공하면 단서 대신 은폐 카드를 드러낼 수 있다(그림자 속 장소면 둘레의 칸마다). */
  function exposeButtons(table) {
    const { kind, target } = table.test;
    const place = kind === 'investigate' && rules().placeOf(table, target);
    const spots = place ? rules().exposeSpots(table, place) : [];
    return spots
      .map((cell) => {
        const side = cell ? ' (' + rules().cellSide(place, cell) + ')' : '';
        return `<button class="ghost" data-do="outcome" data-id="expose${cell ? ':' + escape(cell) : ''}">단서 대신 은폐 카드 드러내기${side}</button>`;
      })
      .join('');
  }

  function tokenNotes(table) {
    return table.drawn
      .map((token) => rules().tokenEffect(table, token))
      .filter(Boolean)
      .map((line) => `<p class="tokennote">${markup(line)}</p>`)
      .join('');
  }

  /* 뽑은 토큰을 무르고 다시 뽑게 하는 카드(구문 「다시 뽑기」)가 있으면 그 카드 이름으로 단추를 낸다. */
  function redrawButtons(table) {
    return rules()
      .redrawSources(table)
      .map((code) => `<button class="ghost mini" data-do="tokenRedraw" data-id="${escape(code)}">다시 뽑기 — ${escape(cardOf(code).name)}</button>`)
      .join('');
  }

  /* 17:08 망령 「조사랑 전투는 아이콘이 저렇게 있으면 안되지 않아? 조사/전투/회피 는 따로 만들어」: 판정 띠의 종류 딱지를 두 줄로 —
     「행동」 줄 = 조사 · 전투 · 회피(행동 기호 — ACT_ICONS), 「능력」 줄 = 의지 · 지식 · 힘 · 민첩(능력 기호).
     행동 판정 중이면 능력 줄은 그 행동에 쓰는 능력(질풍각 · 쭈그러뜨리기처럼 카드가 「… 대신 …」이라 하면 바꾼다 — 12-09 「회합」 2인 시험, 기본이 아니면 딱지에 표시),
     능력 판정 중이면 능력 줄은 그 능력 판정으로 바꾸기. 전투 · 회피는 적이 있어야 해서 적 카드에서 시작한 판정에서만 누른다. */
  const ACT_KINDS = ['investigate', 'fight', 'evade'];

  const SKILL_KINDS = ['willpower', 'intellect', 'combat', 'agility'];

  /* 선으로 그리는 행동 기호(24 칸): 돋보기 · 엇갈린 칼 · 비켜 가는 화살표. */
  const ACT_ICONS = {
    investigate: '<circle cx="10" cy="10" r="6"/><path d="M14.5 14.5L20 20"/>',
    fight: '<path d="M4 4l12 12M20 4L8 16M13 17l4-4M7 13l4 4M16 16l4 4M8 16l-4 4"/>',
    evade: '<path d="M4 19c5 0 5-12 11-12h5M17 4l3 3-3 3M3 11h4M3 15h3"/>',
  };

  function actIcon(kind) {
    return `<svg class="acticon" viewBox="0 0 24 24" aria-hidden="true">${ACT_ICONS[kind]}</svg>`;
  }

  function actKindChip(table, seat, kind) {
    const test = table.test;
    const needsFoe = kind !== 'investigate';
    const usable = needsFoe ? rules().testFoes(table, seat).concat(rules().aimsAt(table, seat)).length > 0 : Boolean(seat.at);
    const why = needsFoe ? '같은 장소에 있거나 교전한 적이 없어요' : '장소에 서 있어야 조사해요';
    return (
      `<button class="testkind act${kind === test.kind ? ' on' : ''}" data-do="testKind" data-id="${kind}"${usable ? '' : ` disabled title="${why}"`}>` +
      `${actIcon(kind)}${rules().TEST_KINDS[kind][0]}</button>`
    );
  }

  function skillKindChip(table, skill) {
    const test = table.test;
    const [, usual, usesAction] = rules().TEST_KINDS[test.kind];
    const name = MKH.text.ICONS[skill];
    if (usesAction) {
      const swapped = skill === test.skill && skill !== usual;
      const title = skill === usual ? `${name} — 이 행동의 기본 능력` : `${name}로 판정(카드가 「… 대신 …」이라 할 때)`;
      return `<button class="testkind${skill === test.skill ? ' on' : ''}${swapped ? ' swapped' : ''}" data-do="testSkill" data-id="${skill}" title="${title}">${skillIcon(skill)}${name}</button>`;
    }
    return `<button class="testkind${skill === test.kind ? ' on' : ''}" data-do="testKind" data-id="${skill}" title="${name} 판정">${skillIcon(skill)}${name}</button>`;
  }

  /* 지금 판정에 쓸 수 있는 카드 단추(재능 카드의 「자원 1: +1」)를 판정 띠에서 바로 누르게. 조건(자원)이 모자라면 흐리게 — 까닭을 옆에 적는다(12-17 02:34). */
  function boostButtonsHtml(table) {
    const buttons = rules()
      .testButtons(table)
      .map(
        (item) =>
          `<button class="ghost mini" data-do="bandButton" data-id="${escape(item.id)}" data-seat="${escape(item.seat)}" data-by="${item.index}"${item.ready ? '' : ` disabled title="${escape(item.why)}"`}>${escape(item.name)} — ${escape(item.label)}</button>` +
          (item.ready ? '' : `<small class="why">${escape(item.why)}</small>`),
      );
    return buttons.length ? `<div class="bar boosts"><small>카드 능력</small>${buttons.join('')}</div>` : '';
  }

  /* 12-22 22:10 망령 「'끈기'에 토큰 봉인 기능 여전히 없음」: 올린 카드에 봉인한 토큰(누르면 주머니로)과 「토큰 봉인…」. 봉인하는 카드이거나 손으로 봉인해 둔 카드만. */
  function testSealsHtml(table) {
    return rules()
      .committedCards(table)
      .map(([seat, code]) => ({ seat, code, ref: 'commit:' + seat.id + '|' + code }))
      .map((one) => Object.assign(one, { rule: MKH.auto.commitSeal(one.code), sealed: (rules().thingAt(table, one.ref) || {}).sealed || [] }))
      .filter(({ rule, sealed }) => rule || sealed.length)
      .map(
        ({ code, ref, rule, sealed }) =>
          `<p class="testspend sealline"><small>「${escape(cardOf(code).name)}」 봉인${rule ? ' ' + sealed.length + '/' + rule.max : ''}</small> ` +
          sealed.map((token, index) => sealedPick(ref, token, index)).join('') +
          `<button class="mini" data-do="sealOpen" data-id="${escape(ref)}">토큰 봉인…</button></p>`,
      )
      .join('');
  }

  /* 봉인을 풀어 판정에 쓰는 토큰: 판정하는 조사자와 같은 장소의 「봉인 풀어 쓰기」 카드 · 조사자에게 봉인된 토큰. */
  function sealUseHtml(table) {
    const rows = rules().sealsToSpend(table);
    const chips = rows.map(
      ({ ref, index, token, where }) =>
        `<button class="ghost mini" data-do="sealSpend" data-id="${escape(ref)}" data-by="${index}" title="${escape(where)}의 봉인을 풀어 이 판정에 쓰기">${tokenChip(token)} ${escape(where)}</button>`,
    );
    return chips.length ? `<p class="testspend sealline"><small>봉인 풀어 판정에 쓰기</small> ${chips.join('')}</p>` : '';
  }

  /* 12-19 「잘 봐!」 · 힘의 격류: 올린 카드에 더 치르는 비용 — 0 ~ 최대 단추(누른 수만큼 치르고, 줄이면 돌려준다). */
  function testSpendHtml(table) {
    const rows = rules()
      .committedCards(table)
      .map(([, code]) => code)
      .filter((code, index, list) => MKH.auto.commitSpend(code) && list.indexOf(code) === index)
      .map((code) => {
        const rule = MKH.auto.commitSpend(code);
        const spent = (table.test.spent || {})[code] || 0;
        const chips = Array.from({ length: rule.max + 1 }, (unused, count) => {
          const on = count === spent ? ' on' : '';
          return `<button class="ghost mini${on}" data-do="testSpend" data-id="${escape(code)}" data-by="${count}">${count}</button>`;
        });
        return `<p class="testspend"><small>「${escape(cardOf(code).name)}」 더 치를 ${escape(rule.from)}</small> ${chips.join('')}</p>`;
      });
    return rows.join('');
  }

  /* ── 판정 칸 ── */
  /* 칸을 줄이려고 종류 딱지 두 줄은 접어 둔다 — 머리의 「전투 · 힘 ▾」를 누르면 펴지고, 고르면 도로 접힌다(room/table ui.testKinds). */
  function kindsHtml(table, seat) {
    const acts = ACT_KINDS.map((kind) => actKindChip(table, seat, kind)).join('');
    const skills = SKILL_KINDS.map((skill) => skillKindChip(table, skill)).join('');
    return `<div class="testkinds acts"><small>행동</small>${acts}</div><div class="testkinds skills"><small>능력</small>${skills}</div>`;
  }

  function kindNowHtml(test, open) {
    const words = ACT_KINDS.includes(test.kind)
      ? rules().TEST_KINDS[test.kind][0] + ' · ' + MKH.text.ICONS[test.skill]
      : MKH.text.ICONS[test.skill] + ' 판정';
    return `<button class="kindnow${open ? ' on' : ''}" data-do="testKinds" title="판정 종류 · 쓰는 능력 바꾸기">${skillIcon(test.skill)}${words} ▾</button>`;
  }

  /* 머리 글: 대상이 있으면 대상(상대가 둘 이상이면 바꾸기 단추), 없으면 판정하는 조사자의 이름 — 누구인지는 얼굴이 말해 준다. */
  function headWordsHtml(table) {
    const { test } = table;
    const seat = table.seats[test.seat];
    const target = targetName(table, test);
    const foes = ['fight', 'evade'].includes(test.kind)
      ? rules()
          .testFoes(table, seat)
          .concat(rules().aimTargets(table, seat, test.kind))
      : [];
    const words = escape(target || seat.name);
    return target && foes.length > 1
      ? `<b><button class="ghost mini" data-do="testRetarget" title="${words} — 눌러서 상대 바꾸기">${words} ⇄</button></b>`
      : `<b title="${words}">${words}</b>`;
  }

  /* 합 대 난이도는 크게, 그 몫(능력 · 올린 카드 · 보정 · 토큰)은 아래 작은 한 줄로. 자동 실패는 규칙대로 합 0. */
  function scoreHtml(table, result) {
    const { test } = table;
    const tone = result.drawn ? (result.success ? ' ok' : ' bad') : '';
    return (
      `<div class="testscore${tone}"><span class="total"><small>합</small><b>${result.fail ? 0 : result.total}</b></span><i class="versus">대</i>` +
      `${counter('testDifficulty', test.difficulty, '난이도')}</div>`
    );
  }

  function partsHtml(table, result) {
    const { test } = table;
    const cards = result.fromCards ? `<i title="카드가 늘 붙여 주는 몫">(${result.fromCards > 0 ? '+' : ''}${result.fromCards})</i>` : '';
    const token = !result.drawn ? '?' : result.fail ? '자동 실패' : result.tokenSum;
    return (
      `<div class="testparts"><span>${skillIcon(test.skill)}<b>${result.base}</b>${cards}</span><span><small>올림</small><b>+${result.icons}</b></span>` +
      `${counter('testMod', test.mod, '보정')}<span><small>토큰</small><b>${token}</b></span></div>`
    );
  }

  /* 토큰을 뽑기 전: 성공 확률 막대, 아이콘을 하나 · 둘 더 올렸을 때, 실패하는 토큰. */
  function oddsHtml(table) {
    const { now, more, losing } = rules().oddsReport(table);
    const better = more
      .map((odds, index) => [index + 1, odds])
      .filter(([, odds], index) => odds > (index ? more[index - 1] : now))
      .map(([count, odds]) => `+${count}이면 ${odds}%`)
      .join(' · ');
    const chips = losing.map(([token, count]) => `<span class="lose">${tokenChip(token)}${count > 1 ? '×' + count : ''}</span>`).join('');
    return (
      `<div class="testodds ${oddsTone(now)}" title="주머니의 토큰 하나하나로 해 본 어림이에요"><span class="oddsbar"><i style="width:${now}%"></i><b>성공 ${now}%</b></span>` +
      `${better ? `<small>${better}</small>` : ''}</div>` +
      (chips ? `<div class="testlose"><small>실패하는 토큰</small>${chips}</div>` : '')
    );
  }

  function oddsTone(odds) {
    return odds >= 70 ? 'high' : odds >= 40 ? 'mid' : 'low';
  }

  /* 뽑은 뒤: 결과 한 줄(몇 차이인지까지)과 뽑은 토큰. 움직임 열쇠는 전과 같다(room/fx.js). */
  function verdictHtml(table, result, picked) {
    const gap = result.total - table.test.difficulty;
    const word = result.fail ? '자동 실패' : result.success ? '성공' + (gap > 0 ? ' +' + gap : '') : '실패 −' + Math.abs(gap);
    const tone = result.success ? 'ok' : 'bad';
    const chips = table.drawn.map((token, index) => drawnChip(token, index, picked)).join('');
    return (
      `<div class="testresult ${tone}"><span class="drawn">${chips}</span><b class="verdict" data-fx="${tone}:${table.drawn.join(',')}">${word}</b>` +
      `<button class="ghost mini" data-do="tokenDraw" title="카드가 토큰을 더 뽑으라고 할 때">하나 더 뽑기</button></div>${drawnChoiceHtml(picked)}`
    );
  }

  /* 뽑은 토큰: 누르면 고른 표시가 되고 「취소」 · 「이 토큰만 선택」이 뜬다(창을 띄우지 않는다 —
     12-09 09:52 망령 「이 토큰만 남기기가 아니라 이 토큰만 선택하기고 … 굳이 창 새로 띄워야 돼? … 판정 내에서 고르는 버튼 나오게」). picked = 고른 토큰의 차례(없으면 −1). */
  function drawnChip(token, index, picked = -1) {
    const chip = tokenChip(token, 'token:' + index + ':' + token);
    return `<button class="drawnpick${index === picked ? ' on' : ''}" data-do="drawnToken" data-id="${index}" title="눌러서 고르기">${chip}</button>`;
  }

  /* 16:59 망령 「카드 판정 패널에 드래그 하면 커밋 예정으로 올리고. 남들도 다른 사람 판정창 보고 커밋 던져줄 수 있게」: 올린 카드 한 줄 —
     판정하는 조사자의 카드(누르면 내림)와 남이 올린 카드(주인 얼굴 딱지, 누르면 주인의 손으로). 판정 칸 어디에 놓아도 올라간다. */
  function commitsHtml(table) {
    const { test } = table;
    const tester = table.seats[test.seat];
    const own = test.committed.map((handIndex) => cardHtml(tester.hand[handIndex], { action: 'commitToggle', id: String(handIndex) }));
    const others = (test.assist || []).map((item, index) => {
      const owner = table.seats[item.seat];
      return cardHtml(item.code, { action: 'assistReturn', id: String(index), badge: owner ? faceHtml(owner, 'commitby') : '' });
    });
    const cards = own.concat(others);
    const row = cards.length
      ? `<span class="commitcards">${cards.join('')}</span>`
      : table.drawn.length
        ? ''
        : '<span class="hint">손 카드를 누르거나 끌어 놓기</span>';
    return (
      (row ? `<div class="testcommits" data-drop="test"><small>올린 카드</small>${row}</div>` : '') +
      testSpendHtml(table) +
      testSealsHtml(table) +
      sealUseHtml(table)
    );
  }

  /* 12-14 망령 「1 다 하고」: 손 줄이 멀리 있는 화면(휴대폰)은 판정 칸 안에 손 카드를 한 줄 더 보인다 — 끌거나 눌러서 올린다. */
  function handRowHtml(table, handSeat) {
    return handSeat ? `<div class="testhand">${view().handHtml(table, handSeat, true, false)}</div>` : '';
  }

  /* 맨 아래 지금 누를 것: 뽑기 전 = 「토큰 뽑기」, 성공 = 결과를 넣고 끝내기, 실패 = 받을 것 → 끝내기. 늘 보이게 칸 아래에 붙는다. */
  function footHtml(table, result) {
    if (!result.drawn) {
      return (
        '<div class="testfoot"><button class="go" data-do="tokenDraw">토큰 뽑기</button>' +
        '<button class="ghost" data-do="testEnd" title="토큰을 뽑지 않고 판정을 닫아요">그만두기</button></div>'
      );
    }
    const steps = result.success ? successButtons(table) : shortfallButtons(table, result);
    const end = endButtons(table, result, Boolean(steps));
    return `<div class="testfoot">${redrawButtons(table)}${steps}${end}</div>`;
  }

  function successButtons(table) {
    const { kind, noOutcome } = table.test;
    const offer = SUCCESS_OUTCOMES[kind];
    if (!offer || noOutcome) {
      return '';
    }
    const amount = rules().testAmount(table);
    /* 추가 피해 · 추가 단서: 넣을 양을 − + (값 적기)로 고친다. 회피는 양이 없다. */
    const adjust = kind === 'evade' ? '' : counter('testAmount', amount, kind === 'fight' ? '피해량' : '단서 수');
    /* 자동 처리를 껐으면 끝내기가 결과를 넣지 않는다 — 그때만 결과 단추를 따로. */
    const put = pendingOutcome(table) ? '' : `<button data-do="outcome" data-id="${offer[0]}">${offerWords(table, offer, amount)}</button>`;
    return adjust + put + exposeButtons(table);
  }

  /* 판정 끝내기가 성공한 결과를 같이 넣는지(12-14: 「단서 1 발견」 대신 「판정 끝내기」를 누르면 단서 없이 조용히 끝났다). */
  function pendingOutcome(table) {
    const { kind, noOutcome, outcomeDone } = table.test;
    return Boolean(SUCCESS_OUTCOMES[kind]) && !noOutcome && !outcomeDone && rules().autoOn(table);
  }

  function endButtons(table, result, more) {
    if (result.success && pendingOutcome(table)) {
      const words = offerWords(table, SUCCESS_OUTCOMES[table.test.kind], rules().testAmount(table));
      return (
        `<button class="go" data-do="testEnd" title="성공한 결과를 넣고 판정을 끝내요">${words} · 끝내기</button>` +
        '<button class="ghost mini" data-do="testEndBare" title="단서 · 피해 · 회피를 넣지 않고 판정을 끝내요">결과 없이 끝내기</button>'
      );
    }
    return `<button class="${more ? 'ghost' : 'go'}" data-do="testEnd">판정 끝내기</button>`;
  }

  /* 접은 판정 칸: 머리 한 줄(누구 · 합 대 난이도 · 결과)과 지금 누를 것 하나. */
  function foldedHtml(table, seat, result) {
    const verdict = result.drawn ? `<b class="verdict ${result.success ? 'ok' : 'bad'}">${result.success ? '성공' : '실패'}</b>` : '';
    const next = result.drawn ? endButtons(table, result, false) : '<button data-do="tokenDraw">토큰 뽑기</button>';
    return (
      `<section class="rtest folded" data-drop="test"><div class="testhead">${faceHtml(seat)}<b>${escape(seat.name)}</b>` +
      `<span class="foldsum">합 <b>${result.fail ? 0 : result.total}</b> 대 ${table.test.difficulty}</span>${verdict}` +
      `<button class="ghost mini" data-do="testFold" title="판정 칸 펴기">▾</button>${next}</div></section>`
    );
  }

  function panelHtml(table, { picked = -1, handSeat = null, folded = false, kinds = false } = {}) {
    const { test } = table;
    if (!test) {
      return '';
    }
    const seat = table.seats[test.seat];
    const result = rules().testResult(table);
    if (folded) {
      return foldedHtml(table, seat, result);
    }
    return (
      `<section class="rtest" data-drop="test"><div class="testhead"><span title="${escape(seat.name)}의 판정">${faceHtml(seat)}</span>${headWordsHtml(table)}` +
      `${kindNowHtml(test, kinds)}<button class="ghost mini" data-do="testFold" title="판정 칸 접기">▴</button></div>` +
      (kinds ? kindsHtml(table, seat) : '') +
      (test.source ? `<div class="testabout">「${escape(cardOf(test.source).name)}」</div>` : '') +
      scoreHtml(table, result) +
      (result.drawn ? verdictHtml(table, result, picked) + partsHtml(table, result) : partsHtml(table, result) + oddsHtml(table)) +
      (result.unknown ? '<p class="hint">글에서 숫자를 못 읽은 토큰이 있어요. 「보정」으로 맞춰 주세요.</p>' : '') +
      tokenNotes(table) +
      commitsHtml(table) +
      handRowHtml(table, handSeat) +
      boostButtonsHtml(table) +
      footHtml(table, result) +
      '</section>'
    );
  }

  /* ── 손 카드 ── */
  /* 판정 중 손 카드마다: 지금 올리면 합이 얼마나 오르는지 딱지, 올려도 소용없거나 못 올리는 카드는 흐리게(까닭은 마우스를 올리면). 토큰을 뽑은 뒤에는 없다. */
  function handMark(table, seat, index) {
    if (!table.test || table.drawn.length) {
      return {};
    }
    const { gain, on, why } = rules().commitGain(table, seat, index);
    if (on) {
      return {};
    }
    return why || gain <= 0
      ? { extra: 'nogain', title: why || '이 판정에 맞는 아이콘이 없어요' }
      : { badge: `<span class="gain">+${gain}</span>`, title: '올리면 합이 ' + gain + ' 올라요' };
  }

  /* 손 줄 바로 위 한 줄: 누구의 판정에 올리는지 · 지금 합(토큰을 뽑은 뒤에는 필요 없어 감춘다). 여기에 끌어 놓아도 올라간다. */
  function handHeadHtml(table, seat, canAct) {
    const { test } = table;
    if (!canAct || !test || !table.seats[test.seat] || table.drawn.length) {
      return '';
    }
    const words =
      test.seat === seat.id
        ? `누르거나 끌어서 올리기 — 합 <b>${rules().testResult(table).total}</b> 대 ${test.difficulty}`
        : `<b>${escape(table.seats[test.seat].name)}</b>의 판정에 누르거나 끌어서 올리기 — 합 <b>${rules().testResult(table).total}</b> 대 ${test.difficulty}`;
    return `<div class="commitdrop" data-drop="test">${skillIcon(test.skill)}<span>${words}</span></div>`;
  }

  /* ── 「판정」 창 ── */
  /* 12-15 15:17 망령(판정 종류 창 그림) 「판정창 저것도 아이콘이랑 이미지 띄워서 다듬을 수 있잖아」 → 12-23 다시: 위 = 지금 장소 · 적(단추마다 성공 확률),
     그 아래 = 내 카드로 하는 판정(플레이 영역의 전투 · 조사 · 회피 능력, 손의 판정 이벤트), 맨 아래 = 능력 판정 넷. */
  function vsHtml(skill, mine, difficulty) {
    return `<span class="testvs">${skillIcon(skill)}<b>${mine}</b><i>대</i><em>${difficulty}</em></span>`;
  }

  function oddsChip(odds) {
    return `<em class="oddschip ${oddsTone(odds)}">${odds}%</em>`;
  }

  /* 판정을 여는 단추 하나: 이름 · 합 대 난이도 · 확률(사본에서 그 판정을 열어 본 값이라 카드 효과 · 강제까지 들어 있다). */
  function goHtml(table, seat, kind, uid, label) {
    const look = rules().previewTest(table, seat.id, (copy, me) => rules().startTest(copy, me, kind, uid));
    const numbers = look ? vsHtml(look.skill, look.total, look.difficulty) + oddsChip(look.odds) : '';
    return `<button class="testgo" data-do="testMenuGo" data-id="${kind}" data-target="${escape(uid)}"><span>${label}</span>${numbers}</button>`;
  }

  function placeTileHtml(table, seat, place) {
    const back = Boolean(place.revealed && MKH.locmap.hasBack(place.code));
    const name = MKH.data.placeName(place);
    return (
      `<div class="testtile"><span class="testart" data-code="${escape(place.code)}">${MKH.locmap.sprite(place.code, { back, label: name })}</span>` +
      `<span class="testinfo"><b>${escape(name)}</b><small>지금 장소 · 남은 단서 ${place.clues || 0}</small>${goHtml(table, seat, 'investigate', place.uid, '조사')}</span></div>`
    );
  }

  function foeTileHtml(table, seat, enemy) {
    const card = cardOf(enemy.code);
    const engaged = enemy.engaged === seat.id;
    const evade = rules().canEvade(seat, enemy) ? goHtml(table, seat, 'evade', enemy.uid, '회피') : '';
    /* 12-23 00:57 망령 「교전 행동 메뉴가 없음」: 판정은 아니지만 행동을 고르는 자리가 여기라 같이(나와 교전하지 않은 적만). */
    const engage = rules().engageTargets(table, seat).includes(enemy)
      ? `<button class="testgo" data-do="engageAct" data-id="${escape(enemy.uid)}" title="교전하면 회피할 수 있어요"><span>교전</span><small>판정 없이</small></button>`
      : '';
    return (
      `<div class="testtile foe"><span class="testart" data-code="${escape(enemy.code)}">${MKH.locmap.sprite(enemy.code)}</span>` +
      `<span class="testinfo"><b>${escape(card.name)}</b>${engaged ? '<small class="testtag">교전 중</small>' : ''}` +
      `${view().meterHtml('피해', enemy.damage || 0, rules().enemyHealth(table, card, enemy), 'damage')}` +
      `${goHtml(table, seat, 'fight', enemy.uid, '전투')}${evade}${engage}</span></div>`
    );
  }

  function aimTileHtml(table, seat, aim) {
    const words = { fight: '전투', evade: '회피' };
    return (
      `<div class="testtile foe"><span class="testart">${view().aimArtHtml(aim)}</span><span class="testinfo"><b>${escape(aim.name)}</b>` +
      `${view().aimMeterHtml(table, aim)}${aim.acts.map((kind) => goHtml(table, seat, kind, aim.uid, words[kind])).join('')}</span></div>`
    );
  }

  /* 플레이 영역 카드의 판정 능력 한 줄(대상이 여럿이면 누른 뒤에 고른다 — 확률은 가장 나은 상대). 지금 못 쓰면 흐리게. */
  function actRowHtml({ uid, code, index, act, ready, tries, targets }) {
    const best = tries.reduce((top, look) => (!top || look.odds > top.odds ? look : top), null);
    const why = targets.length ? '지금은 쓸 수 없어요(소진했거나 낼 것이 모자라요)' : '지금 할 수 있는 상대가 없어요';
    return (
      `<button class="testact" data-do="testAct" data-id="${escape(uid)}" data-by="${index}"${ready ? '' : ` disabled title="${why}"`}>` +
      `<span class="testart" data-code="${escape(code)}">${MKH.locmap.sprite(code)}</span><span class="testinfo"><b>${escape(cardOf(code).name)}</b><small>${escape(act.label)}</small>` +
      `${best ? `<span>${vsHtml(best.skill, best.total, best.difficulty)}${oddsChip(best.odds)}${tries.length > 1 ? '<small>상대 고르기</small>' : ''}</span>` : `<small class="testtag">${targets.length ? '지금은 못 써요' : '상대 없음'}</small>`}</span></button>`
    );
  }

  /* 손의 판정 이벤트(「전투」 · 「조사」 이벤트 …): 누르면 그 카드 창 — 비용을 보고 「내고 판정」. */
  function handEventsHtml(seat) {
    return seat.hand
      .map((code, index) => ({ code, index, acts: cardOf(code).type_code === 'event' ? MKH.auto.acts(code) : [] }))
      .filter(({ acts }) => acts.length)
      .map(
        ({ code, index, acts }) =>
          `<button class="testact" data-do="testHandCard" data-id="${index}"><span class="testart" data-code="${escape(code)}">${MKH.locmap.sprite(code)}</span>` +
          `<span class="testinfo"><b>${escape(cardOf(code).name)}</b><small>${escape(acts.map((act) => act.label).join(' · '))}</small><small>손 — 비용 ${cardOf(code).cost || 0}</small></span></button>`,
      )
      .join('');
  }

  function skillPicksHtml(seat) {
    return SKILL_KINDS.map(
      (key) =>
        `<button class="testpick" data-do="testMenuGo" data-id="${key}" title="${MKH.text.ICONS[key]} 판정">${skillIcon(key)}<b>${rules().seatStat(seat, key, key)}</b><small>${MKH.text.ICONS[key]}</small></button>`,
    ).join('');
  }

  function menuHtml(table, seat, canSeeHand) {
    const place = seat.at ? rules().placeOf(table, seat.at) : null;
    const tiles = (place ? [placeTileHtml(table, seat, place)] : []).concat(
      rules()
        .testFoes(table, seat)
        .map((enemy) => foeTileHtml(table, seat, enemy)),
      rules()
        .aimsAt(table, seat)
        .map((aim) => aimTileHtml(table, seat, aim)),
    );
    const cards = rules().testActs(table, seat).map(actRowHtml).join('') + (canSeeHand ? handEventsHtml(seat) : '');
    return (
      `<p class="testsect">조사 · 전투 · 회피 <small>행동 1 · 남은 행동 ${seat.actions}</small></p>` +
      `<div class="testtiles">${tiles.join('') || '<p class="hint">판에 선 장소가 없어요. 장소에 서면 조사 · 그 장소의 적이 여기 떠요.</p>'}</div>` +
      (cards ? `<p class="testsect">내 카드로</p><div class="testacts">${cards}</div>` : '') +
      `<p class="testsect">능력 판정 <small>행동을 쓰지 않아요 · 난이도는 판정 칸에서</small></p><div class="testpicks">${skillPicksHtml(seat)}</div>`
    );
  }

  return { panelHtml, menuHtml, handMark, handHeadHtml };
})();
