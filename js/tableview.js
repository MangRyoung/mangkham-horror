/* 탁자 화면 그리기. 눌림은 data-t(동작 이름) · data-x · data-y 로 table.js 에 넘긴다. */
MKH.tableview = (function () {
  const { escape } = MKH.text;
  const DIFFICULTIES = [
    ['easy', '쉬움'],
    ['standard', '보통'],
    ['hard', '어려움'],
    ['expert', '전문가'],
  ];
  /* 좁은 화면에서 한 번에 한 칸만 보이게 하는 속 탭. */
  const PANES = [
    ['board', '장소'],
    ['seat', '조사자'],
    ['myth', '신화 · 혼돈'],
  ];

  function button(action, label, x = '', y = '', kind = 'ghost mini') {
    return '<button class="' + kind + '" data-t="' + action + '" data-x="' + escape(x) + '" data-y="' + escape(y) + '">' + label + '</button>';
  }

  /* − 값 + 세는 칸. path 는 table.js 의 COUNTERS 가 풀어 읽는다. */
  function counter(label, value, path, suffix = '') {
    return (
      '<span class="tcount"><small>' +
      label +
      '</small>' +
      button('count', '−', path, -1) +
      '<b>' +
      value +
      suffix +
      '</b>' +
      button('count', '+', path, 1) +
      '</span>'
    );
  }

  function peekName(code, extra = '') {
    const card = MKH.data.card(code) || { name: code };
    return '<button class="peekname" data-t="peek" data-x="' + escape(code) + '">' + escape(card.name) + extra + '</button>';
  }

  /* ── 탁자 펴기 전 ── */
  function savedHtml(tables) {
    if (!tables.length) {
      return '';
    }
    const rows = tables.map(
      (table) =>
        '<div class="crow f-mythos"><span class="cn"><b>' +
        escape(table.name) +
        '</b><small>라운드 ' +
        table.round +
        ' · 조사자 ' +
        table.investigators.length +
        '명</small></span>' +
        button('resume', '이어 하기', table.id, '', 'mini') +
        button('droptable', '지우기', table.id) +
        '</div>',
    );
    return '<h3 class="first">펴 둔 탁자</h3><div class="clist two">' + rows.join('') + '</div>';
  }

  function setupHtml({ tables, runs, catalog, pick, setCount }) {
    const runOptions = runs.map(
      (run) =>
        '<option value="' +
        run.id +
        '"' +
        (run.id === pick.runId ? ' selected' : '') +
        '>' +
        escape(run.name) +
        ' · 파티 ' +
        run.party.length +
        '명</option>',
    );
    const groups = catalog.map(
      ([label, scenarios]) =>
        '<optgroup label="' +
        escape(label) +
        '">' +
        scenarios
          .map(
            (scenario) =>
              '<option value="' +
              scenario.id +
              '"' +
              (scenario.id === pick.scenarioId ? ' selected' : '') +
              '>' +
              escape(scenario.name) +
              '</option>',
          )
          .join('') +
        '</optgroup>',
    );
    const noRun = runs.length
      ? ''
      : '<p class="hint">「시나리오 DB」 탭에서 캠페인 진행을 만들고 파티와 혼돈 주머니를 채워 두면 여기에서 고를 수 있어요.</p>';
    return (
      savedHtml(tables) +
      '<h3' +
      (tables.length ? '' : ' class="first"') +
      '>새 탁자 펴기</h3>' +
      noRun +
      '<div class="row"><label>캠페인 진행 (파티 · 혼돈 주머니)<select id="tableRun">' +
      runOptions.join('') +
      '</select></label>' +
      '<label>시나리오<select id="tableScenario">' +
      groups.join('') +
      '</select></label></div>' +
      MKH.ui.chips('difficulty', DIFFICULTIES, pick.difficulty) +
      (setCount
        ? '<p class="hint">함께 쓰는 조우 세트 ' + setCount + '개가 조우 덱에 섞여요.</p>'
        : '<p class="hint warnline">이 시나리오에는 「함께 쓰는 조우 세트」가 아직 없어요. 원본 데이터에 없는 정보라, 「시나리오 DB → 준비 · 혼돈 주머니」에서 넣어 두면 조우 덱에 같이 섞여요.</p>') +
      '<div class="bar">' +
      button('open', '탁자 펴기', '', '', '') +
      '<span class="hint">조우 덱을 섞고, 조사자마다 덱을 섞어 5장을 뽑아요. 카드 효과는 직접 처리해요.</span></div>'
    );
  }

  /* ── 신화 칸 ── */
  function agendaHtml(table) {
    const code = table.agenda.codes[table.agenda.at];
    if (!code) {
      return '';
    }
    const card = MKH.data.card(code);
    const total = MKH.tablestate.totalDoom(table);
    const full = card.doom && total >= card.doom;
    return (
      '<div class="tbox' +
      (full ? ' alert' : '') +
      '"><small class="tlabel">주요사건 ' +
      (table.agenda.at + 1) +
      ' / ' +
      table.agenda.codes.length +
      '</small>' +
      peekName(code) +
      '<div class="bar">' +
      counter('파멸', table.agenda.doom, 'agenda.doom', ' / ' + (card.doom || '–')) +
      (total !== table.agenda.doom ? '<span class="hint">장소 포함 ' + total + '</span>' : '') +
      button('advance', '넘기기', 'agenda', '', full ? 'mini' : 'ghost mini') +
      '</div></div>'
    );
  }

  function actHtml(table) {
    const code = table.act.codes[table.act.at];
    if (!code) {
      return '';
    }
    const card = MKH.data.card(code);
    const need = card.clues ? (card.clues_fixed ? card.clues : card.clues * table.investigators.length) : 0;
    return (
      '<div class="tbox"><small class="tlabel">주요목적 ' +
      (table.act.at + 1) +
      ' / ' +
      table.act.codes.length +
      '</small>' +
      peekName(code) +
      '<div class="bar"><span class="hint">' +
      (need ? '필요한 단서 ' + need : '단서 조건 없음') +
      '</span>' +
      button('advance', '넘기기', 'act') +
      '</div></div>'
    );
  }

  function encounterHtml(table) {
    const shown = table.encounter.shown
      ? '<div class="bar"><span class="hint">방금 뽑은 카드</span>' + peekName(table.encounter.shown) + '</div>'
      : '';
    return (
      '<div class="tbox"><small class="tlabel">조우 덱</small><div class="bar"><b>' +
      table.encounter.deck.length +
      '장</b><span class="hint">버린 더미 ' +
      table.encounter.discard.length +
      ' · 승점 더미 ' +
      table.victory.length +
      '</span></div>' +
      shown +
      '</div>'
    );
  }

  function chaosFace(token) {
    const numeric = !/^[a-z_]+$/.test(token);
    return '<span class="chaos big ck-' + (numeric ? 'num' : token) + '">' + (numeric ? token.replace('-', '−') : MKH.text.ICONS[token]) + '</span>';
  }

  function chaosHtml(table) {
    const drawn = table.drawn.map((token) => {
      const effect = MKH.tablestate.tokenEffect(table, token);
      return '<div class="drawn">' + chaosFace(token) + (effect ? '<span class="txt">' + MKH.text.markup(effect) + '</span>' : '') + '</div>';
    });
    return (
      '<div class="tbox"><small class="tlabel">혼돈 주머니 · ' +
      table.bag.length +
      '개</small>' +
      drawn.join('') +
      '<div class="bar">' +
      button('token', '토큰 뽑기', '', '', '') +
      (table.drawn.length ? button('tokenback', '돌려놓기') : '') +
      '</div>' +
      (table.bag.length + table.drawn.length
        ? ''
        : '<p class="hint">주머니가 비어 있어요. 「시나리오 DB」의 캠페인 진행에서 토큰을 넣고 탁자를 다시 펴 주세요.</p>') +
      '</div>'
    );
  }

  function logHtml(table) {
    return (
      '<div class="tbox"><small class="tlabel">기록</small><ol class="tlog">' +
      table.log
        .slice(0, 14)
        .map((line) => '<li>' + escape(line) + '</li>')
        .join('') +
      '</ol></div>'
    );
  }

  /* ── 장소 칸 ── */
  function enemyHtml(table, enemy) {
    const card = MKH.data.card(enemy.code);
    const health = card.health ? ' / ' + card.health * (card.health_per_investigator ? table.investigators.length : 1) : '';
    const engaged = enemy.engaged === null || enemy.engaged === undefined ? '교전 없음' : table.investigators[enemy.engaged].name;
    return (
      '<div class="tenemy' +
      (enemy.exhausted ? ' exhausted' : '') +
      '">' +
      peekName(enemy.code, '<small>전투 ' + (card.enemy_fight ?? '–') + ' · 회피 ' + (card.enemy_evade ?? '–') + '</small>') +
      '<div class="bar">' +
      counter('피해', enemy.damage, 'enemy:' + enemy.uid + '.damage', health) +
      button('engage', escape(engaged), enemy.uid) +
      button('exhaustenemy', enemy.exhausted ? '준비' : '소진', enemy.uid) +
      button('defeat', '처치', enemy.uid) +
      '</div>' +
      (table.test
        ? ''
        : '<div class="bar">' + button('test', '전투', 'fight', enemy.uid, 'mini') + button('test', '회피', 'evade', enemy.uid) + '</div>') +
      '</div>'
    );
  }

  function locationHtml(table, location) {
    const card = MKH.data.card(location.code);
    const here = table.investigators
      .filter((seat) => seat.at === location.uid)
      .map(
        (seat) =>
          '<span class="here f-' + escape(MKH.data.card(seat.code).faction_code) + '"><span class="dot"></span>' + escape(seat.name) + '</span>',
      );
    const enemies = table.enemies.filter((enemy) => enemy.where === location.uid).map((enemy) => enemyHtml(table, enemy));
    const activeHere = table.investigators[table.active] && table.investigators[table.active].at === location.uid;
    const body = location.revealed
      ? '<div class="bar">' +
        counter('단서', location.clues, 'loc:' + location.uid + '.clues') +
        counter('파멸', location.doom, 'loc:' + location.uid + '.doom') +
        '</div>'
      : '<div class="bar"><span class="hint">아직 공개되지 않았어요.</span>' + button('reveal', '공개', location.uid) + '</div>';
    return (
      '<div class="tloc' +
      (location.revealed ? '' : ' hiddenloc') +
      (activeHere ? ' activeloc' : '') +
      '"><div class="tlochead">' +
      peekName(location.code) +
      (location.revealed && card.shroud !== undefined ? '<span class="shroud" title="장막">장막 ' + card.shroud + '</span>' : '') +
      '</div>' +
      body +
      (here.length ? '<div class="heres">' + here.join('') + '</div>' : '') +
      enemies.join('') +
      '<div class="bar tlocfoot">' +
      (activeHere
        ? location.revealed && !table.test
          ? button('test', '조사', 'investigate', location.uid, 'mini')
          : ''
        : button('move', '여기로 이동', location.uid)) +
      button('unplace', '치우기', location.uid) +
      '</div></div>'
    );
  }

  function asideHtml(table) {
    if (!table.aside.length) {
      return '';
    }
    const chips = table.aside.map((code) => {
      const card = MKH.data.card(code);
      const isLocation = card.type_code === 'location';
      return (
        '<button class="pick" data-t="' +
        (isLocation ? 'place' : 'peek') +
        '" data-x="' +
        escape(code) +
        '">' +
        (isLocation ? '+ ' : '') +
        escape(card.name) +
        '</button>'
      );
    });
    return (
      '<div class="taside"><small class="tlabel">따로 둔 카드 · 장소는 누르면 판에 놓여요</small><div class="chips">' +
      chips.join('') +
      '</div></div>'
    );
  }

  function boardHtml(table) {
    const loose = table.enemies.filter((enemy) => !table.locations.some((location) => location.uid === enemy.where));
    const looseBox = loose.length
      ? '<div class="tloc"><div class="tlochead"><b>장소 밖의 적</b></div>' + loose.map((enemy) => enemyHtml(table, enemy)).join('') + '</div>'
      : '';
    const empty = table.locations.length ? '' : '<p class="hint empty">아래의 따로 둔 카드에서 시작 장소를 눌러 판에 놓아 주세요.</p>';
    return (
      '<div class="tlocs">' +
      table.locations.map((location) => locationHtml(table, location)).join('') +
      looseBox +
      '</div>' +
      empty +
      asideHtml(table)
    );
  }

  /* ── 조사자 칸 ── */
  function handRow(table, code, index) {
    if (table.test && table.test.seat === table.active) {
      const on = table.test.committed.includes(index);
      return (
        '<div class="commitrow' +
        (on ? ' on' : '') +
        '">' +
        MKH.cardview.row(
          MKH.data.card(code),
          '<span class="qtybox">' + button('commit', on ? '커밋 취소' : '커밋', index, '', on ? 'mini' : 'ghost mini') + '</span>',
        ) +
        '</div>'
      );
    }
    return MKH.cardview.row(
      MKH.data.card(code),
      '<span class="qtybox">' + button('play', '내기', index, '', 'mini') + button('discardhand', '버리기', index) + '</span>',
    );
  }

  function playRow(item) {
    const controls =
      counter('토큰', item.tokens, 'play:' + item.uid + '.tokens') +
      button('exhaust', item.exhausted ? '준비' : '소진', item.uid) +
      button('tohand', '손으로', item.uid) +
      button('discardplay', '버리기', item.uid);
    return (
      '<div class="tplay' +
      (item.exhausted ? ' exhausted' : '') +
      '">' +
      MKH.cardview.row(MKH.data.card(item.code)) +
      '<div class="bar">' +
      controls +
      '</div></div>'
    );
  }

  /* 12-09 망령 「보드 아래쪽에 조사자 현황판」: 조사자마다 한 장. 턴을 잡은 사람은 테두리로, 턴을 끝낸 사람은 흑백으로 보인다. 누르면 그 조사자로 바뀐다. */
  function statusHtml(table) {
    const tiles = table.investigators.map((seat, index) => {
      const card = MKH.data.card(seat.code);
      const where = table.locations.find((location) => location.uid === seat.at);
      const picture = seat.portrait
        ? '<img src="' + escape(seat.portrait) + '" alt="">'
        : '<span class="noimg">' + escape(seat.name.slice(0, 1)) + '</span>';
      const pips = Array.from({ length: 3 }, (unused, pip) => '<i class="pip' + (pip < seat.actions ? ' on' : '') + '"></i>').join('');
      const state = index === table.active ? '<em class="turn">턴</em>' : seat.done ? '<em class="turn off">턴 종료</em>' : '';
      return (
        '<button class="tstat f-' +
        escape(card.faction_code) +
        (index === table.active ? ' active' : '') +
        (seat.done ? ' done' : '') +
        '" data-t="seat" data-x="' +
        index +
        '">' +
        picture +
        '<span class="tstatinfo"><b>' +
        escape(seat.name) +
        state +
        '</b><small>' +
        (where ? escape(MKH.data.card(where.code).name) : '장소 없음') +
        '</small>' +
        '<span class="tstatnums"><span>자원 ' +
        seat.resources +
        '</span><span>단서 ' +
        seat.clues +
        '</span><span class="hpnum">피해 ' +
        seat.damage +
        '/' +
        card.health +
        '</span><span class="sannum">공포 ' +
        seat.horror +
        '/' +
        card.sanity +
        '</span></span>' +
        '<span class="tstatnums"><span class="pips" title="남은 행동">' +
        pips +
        '</span><span>손 ' +
        seat.hand.length +
        '</span><span>덱 ' +
        seat.deck.length +
        '</span><span>버림 ' +
        seat.discard.length +
        '</span></span></span></button>'
      );
    });
    return '<div class="tstats">' + tiles.join('') + '</div>';
  }

  /* 덱 · 버린 더미 들여다보기. 덱은 찾기 효과가 있을 때만 여는 것이라 따로 경고한다. */
  const PILES = {
    deck: ['덱', '위에서부터 차례예요. 찾기 효과가 있을 때만 봐 주세요.'],
    discard: ['버린 더미', '가장 나중에 버린 카드가 아래에 있어요.'],
  };

  function pileHtml(seat, pile) {
    if (!PILES[pile]) {
      return '';
    }
    const [label, help] = PILES[pile];
    const rows = seat[pile].map((code, index) => MKH.cardview.row(MKH.data.card(code), button('take', '손으로', pile, index)));
    return (
      '<div class="tbox pile"><div class="bar"><b>' +
      label +
      ' ' +
      seat[pile].length +
      '장</b><span class="sp"></span>' +
      (pile === 'deck' ? button('shuffledeck', '섞기') : '') +
      button('pile', '닫기', '') +
      '</div>' +
      '<p class="hint">' +
      help +
      '</p><div class="clist">' +
      (rows.join('') || '<p class="hint">비어 있어요.</p>') +
      '</div></div>'
    );
  }

  /* 판정 상자: 계산식과 제안 단추. 숫자는 전부 손으로 고칠 수 있다. */
  const OUTCOMES = { investigate: ['clue', '단서 1개 발견'], fight: ['hit', '피해 1 주기'], evade: ['evade', '회피 처리'] };

  function testHtml(table) {
    const test = table.test;
    if (!test) {
      return '';
    }
    const result = MKH.tablestate.testResult(table);
    const [label] = MKH.tablestate.TEST_KINDS[test.kind];
    const skills = MKH.text.SKILLS.slice(0, 4).map((skill) => [skill, MKH.text.ICONS[skill]]);
    const drawn = table.drawn.map((token) => chaosFace(token)).join('');
    const verdict = !result.drawn
      ? '<span class="hint">토큰을 뽑으면 결과가 나와요.</span>'
      : '<b class="verdict ' +
        (result.success ? 'ok' : 'bad') +
        '">' +
        (result.fail
          ? '자동 실패'
          : result.success
            ? '성공 (+' + (result.total - test.difficulty) + ')'
            : '실패 (' + (result.total - test.difficulty) + ')') +
        '</b>';
    const outcome =
      OUTCOMES[test.kind] && result.drawn
        ? button('outcome', OUTCOMES[test.kind][1], OUTCOMES[test.kind][0], '', result.success ? 'mini' : 'ghost mini')
        : '';
    return (
      '<div class="tbox test"><small class="tlabel">' +
      label +
      ' 판정 · ' +
      escape(table.investigators[test.seat].name) +
      '</small>' +
      MKH.ui.chips('testskill', skills, test.skill) +
      '<div class="bar">' +
      counter('난이도', test.difficulty, 'test.difficulty') +
      counter('보정', test.mod, 'test.mod') +
      '</div>' +
      '<p class="formula">' +
      MKH.text.ICONS[test.skill] +
      ' ' +
      result.base +
      ' + 커밋 ' +
      result.icons +
      ' + 보정 ' +
      test.mod +
      (result.drawn ? ' + 토큰 ' + result.tokenSum : '') +
      ' = <b>' +
      result.total +
      '</b> vs ' +
      test.difficulty +
      '</p>' +
      (result.unknown ? '<p class="hint warnline">토큰 값을 글에서 읽지 못했어요(X 등). 「보정」으로 직접 맞춰 주세요.</p>' : '') +
      '<div class="bar">' +
      drawn +
      verdict +
      '</div><div class="bar">' +
      button('token', result.drawn ? '토큰 더 뽑기' : '토큰 뽑기', '', '', result.drawn ? 'ghost mini' : 'mini') +
      outcome +
      '<span class="sp"></span>' +
      button('endtest', '판정 끝내기') +
      '</div>' +
      '<p class="hint">손의 카드에서 「커밋」을 누르면 아이콘이 더해져요. 끝내면 올린 카드는 버린 더미로 가요.</p></div>'
    );
  }

  function seatHtml(table, pile) {
    const seat = table.investigators[table.active];
    if (!seat) {
      return '<p class="hint empty">파티에 조사자가 없어요.</p>';
    }
    const card = MKH.data.card(seat.code);
    const where = table.locations.find((location) => location.uid === seat.at);
    const tabs = table.investigators.map(
      (item, index) =>
        '<button class="pick' + (index === table.active ? ' on' : '') + '" data-t="seat" data-x="' + index + '">' + escape(item.name) + '</button>',
    );
    const threat = seat.threat.map((item) => MKH.cardview.row(MKH.data.card(item.code), button('discardthreat', '버리기', item.uid)));
    return (
      '<div class="chips">' +
      tabs.join('') +
      '</div><div class="tseat' +
      (seat.done ? ' done' : '') +
      ' f-' +
      escape(card.faction_code) +
      '"><div class="tseathead">' +
      (seat.portrait ? '<img src="' + escape(seat.portrait) + '" alt="">' : '<span class="noimg">' + escape(seat.name.slice(0, 1)) + '</span>') +
      '<div><button class="peekname" data-t="peek" data-x="' +
      escape(seat.code) +
      '">' +
      escape(seat.name) +
      '</button><small>' +
      (where ? escape(MKH.data.card(where.code).name) : '아직 장소에 없어요') +
      ' · 덱 ' +
      seat.deck.length +
      ' · 버린 더미 ' +
      seat.discard.length +
      '</small></div></div>' +
      '<div class="tcounts">' +
      counter('자원', seat.resources, 'seat.resources') +
      counter('단서', seat.clues, 'seat.clues') +
      counter('피해', seat.damage, 'seat.damage', ' / ' + card.health) +
      counter('공포', seat.horror, 'seat.horror', ' / ' + card.sanity) +
      counter('행동', seat.actions, 'seat.actions') +
      '</div>' +
      '<div class="bar">' +
      button('draw', '카드 뽑기', '', '', 'mini') +
      button('encounter', '조우 카드 뽑기') +
      (table.test ? '' : button('test', '판정', 'plain')) +
      '<span class="sp"></span>' +
      button('pile', '덱 ' + seat.deck.length, 'deck') +
      button('pile', '버린 더미 ' + seat.discard.length, 'discard') +
      button('endturn', seat.done ? '턴 종료 취소' : '턴 종료', table.active, '', seat.done ? 'ghost mini' : 'mini') +
      '</div>' +
      pileHtml(seat, pile) +
      testHtml(table) +
      '<h3>손 <span class="hint">' +
      seat.hand.length +
      '장</span></h3><div class="clist">' +
      seat.hand.map((code, index) => handRow(table, code, index)).join('') +
      '</div>' +
      '<h3>플레이 영역 <span class="hint">' +
      seat.play.length +
      '장</span></h3>' +
      (seat.play.map(playRow).join('') || '<p class="hint">낸 자산이 여기에 놓여요.</p>') +
      (threat.length ? '<h3>위협 영역</h3><div class="clist">' + threat.join('') + '</div>' : '') +
      '</div>'
    );
  }

  /* 단계마다 한 번에 처리해 주는 도우미 단추: 단계 번호 → [동작, 글]. 안 눌러도 되고, 손으로 해도 된다. */
  const PHASE_HELPERS = { 0: ['encounterall', '모두 조우 카드 뽑기'], 2: ['enemyattack', '적 공격 처리'] };

  function headHtml(table) {
    const phases = MKH.tablestate.PHASES.map((name, index) => '<span class="phase' + (index === table.phase ? ' on' : '') + '">' + name + '</span>');
    const difficulty = DIFFICULTIES.find(([key]) => key === table.difficulty)[1];
    return (
      '<div class="thead"><div><b class="tname">' +
      escape(table.name) +
      '</b><span class="hint">' +
      difficulty +
      ' · 라운드 ' +
      table.round +
      '</span></div><div class="phases">' +
      phases.join('') +
      '</div>' +
      (PHASE_HELPERS[table.phase] ? button(PHASE_HELPERS[table.phase][0], PHASE_HELPERS[table.phase][1]) : '') +
      button('phase', table.phase === 3 ? '정비하고 다음 라운드' : '다음 단계', '', '', 'mini') +
      '<span class="sp"></span>' +
      button('fold', '탁자 접기') +
      '</div>'
    );
  }

  function tableHtml(table, { pane, peekCode, pile }) {
    const peek =
      peekCode && MKH.data.card(peekCode)
        ? '<div class="tpeek">' + MKH.cardview.render(MKH.data.card(peekCode)) + button('peek', '카드 닫기', '') + '</div>'
        : '';
    return (
      headHtml(table) +
      '<div class="tpanes">' +
      MKH.ui.chips('tpane', PANES, pane) +
      '</div><div class="tmain" data-pane="' +
      pane +
      '">' +
      '<div class="tcol board">' +
      boardHtml(table) +
      statusHtml(table) +
      '</div><div class="tcol seat">' +
      seatHtml(table, pile) +
      '</div>' +
      '<div class="tcol myth">' +
      peek +
      agendaHtml(table) +
      actHtml(table) +
      encounterHtml(table) +
      chaosHtml(table) +
      logHtml(table) +
      '</div></div>'
    );
  }

  return { setupHtml, tableHtml, DIFFICULTIES };
})();
