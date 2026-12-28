  /* ── 조각 02_board.js — 파멸 · 장소 창 · 적 창 · 손 카드 내기 · 붙이기 · 시장 ── */
  /* 파멸을 올리고 내린다 — 올려서 한도에 닿으면 알린다(넘기는 것은 신화 단계의 파멸 확인 — state.js tellDoomFull, 12-19 19:26 망령). */
  function doomChange(next, holder, by, deckName = 'agenda') {
    holder.doom = step(holder.doom || 0, by);
    if (Number(by) > 0) {
      rules().tellDoomFull(next, deckName);
    }
  }

  /* 카드 위 자원 칸의 이름: 카드 규칙 「자원 이름 올가미」가 있으면 그 이름(없으면 「자원」). */
  function resourceWord(code) {
    const [named] = MKH.auto.cardRulesLike(code, /^자원 이름 (.+)$/);
    return named ? named[1] : '자원';
  }

  /* 창의 「다음 장으로」 — 마지막 장이면 「마지막 장 뒤집기」, 뒤집은 뒤엔 「시나리오 끝내기」(12-17 00:19 망령 「다음 장 눌러도 아무 반응 없는 데」). */
  function nextStep(deck, deckName, agenda) {
    if (deck.fork) {
      return ['forkOpen', '다음 장 고르기', { id: deckName, primary: true }];
    }
    const last = deck.at >= deck.codes.length - 1;
    if (last && deck.done) {
      return ['finishOpen', '시나리오 끝내기', { primary: true }];
    }
    return ['advance', last ? '마지막 장 뒤집기' : '다음 장으로', { id: deckName, primary: agenda }];
  }

  function openThread(deckName) {
    const current = table();
    const deck = current[deckName];
    const code = deck.codes[deck.at - (deck.fork ? 1 : 0)];
    const agenda = rules().isAgendaDeck(deckName);
    const held = rules()
      .seatList(current)
      .reduce((sum, seat) => sum + seat.clues, 0);
    const of = (value, limit) => value + (limit ? ' / ' + limit : '');
    ui.focus = { reopen: () => openThread(deckName) };
    openDialog('sheet', {
      title: (agenda ? '주요사건 ' : '주요목적 ') + (deck.at + (deck.fork ? 0 : 1)) + ' / ' + rules().threadLength(deck) + ' — ' + cardOf(code).name,
      code,
      sideways: true,
      stats: agenda
        ? [['파멸', of(rules().totalDoom(current, deckName), rules().doomLimit(current, '', deckName))]]
        : [
            ['낸 단서', of(deck.clues || 0, rules().actNeed(current))],
            ['조사자들이 가진 단서', held],
          ],
      body: agenda
        ? view().counter('agendaDoom', rules().totalDoom(current, deckName), '파멸', rules().doomLimit(current, '', deckName), deckName, 'doom') +
          view().counter('agendaLimitBy', deck.limitBy || 0, '한도 보정 (손으로 — 넘기면 0)', 0, deckName)
        : view().counter('actClues', deck.clues || 0, '낸 단서', rules().actNeed(current), '', 'clue'),
      note: '카드 글이 한국어 자료에 없으면 그림에서 읽어 주세요(그림을 누르면 더 크게). 팀 번역을 적어 두면 여기에 떠요.',
      primary: (agenda ? [] : [['payOpen', '단서 지불', { primary: true }]]).concat(threadButtons(deckName, code), [
        nextStep(deck, deckName, agenda),
      ]),
      secondary: findButtons([code], [deck.codes[deck.at - 1]])
        .concat([['zoomBack', '뒷면 보기 — 스포일러 주의', { id: code }]])
        .concat(manualActOffer(code))
        .concat([['threadJumpOpen', '다른 장으로 바로 가기', { id: deckName }]])
        .concat([['threadAddOpen', '바꿔 쓸 장 넣기 · 바꾸기… (따로 둔 카드 · 보유 카드에서)', { id: deckName }]])
        .concat(
          MKH.auto.flipChoices(code).length && !(current.flipChosen || []).includes(code)
            ? [['flipOpen', '뒷면에서 고르기 — 스포일러 주의', { id: code }]]
            : [],
        ),
    });
  }

  /* 12-22 22:12 망령 「2a 사본 중 하나로 진행되는 데」: 갈린 다음 장을 카드 그림으로 고른다. 어느 것인지는 넘긴 장의 뒷면 글에. */
  function openFork(deckName) {
    const deck = table()[deckName];
    if (!deck || !deck.fork) {
      return;
    }
    const before = deck.codes[deck.at - 1];
    openTargets(
      'forkPick',
      '',
      deck.fork.map((code) => ({ id: deckName + '|' + code, card: code, note: cardOf(code).subname || '' })),
      {
        title: '다음 장 고르기',
        hint: '「' + cardOf(before).name + '」 뒷면 글에 적힌 장을 눌러 주세요. 고르지 않은 장은 빠져요(「이전 장」으로 되돌리면 다시 골라요).',
      },
    );
  }

  function openPay() {
    openDialog('pay', { table: table(), pay: ui.pay });
  }

  /* 「후퇴」가 적힌 장소에 그 조사자가 서 있으면 후퇴 단추(행동 1 — 판에서 빠진다). */
  /* 12-17 11:30 적-장소(헴록 저택): 뒤집을 수 있는 장소면 「적-장소 면으로 뒤집기」, 이미 적이면 「장소 면으로 되돌리기」. 어느 장소를 뒤집을지(약탈 판정 · 가장 가까운 휴면 장소)는 사람이 고른다. */
  function enemyLocationOffer(place) {
    if (rules().bodyOf(table(), place)) {
      return [['placeLocationFlip', '장소 면으로 되돌리기 (적-장소 → 장소)']];
    }
    return rules().enemyFaceOf(place.code) || rules().isEnemyLocation(place.code) ? [['placeEnemyFlip', '적-장소 면으로 뒤집기']] : [];
  }

  function resignOffer(place) {
    const seat = actor(table());
    return seat && seat.at === place.uid && rules().canResignAt(table(), place.uid)
      ? [['placeResign', '후퇴 (이번 시나리오에서 빠지기)', { tone: 'kill' }]]
      : [];
  }

  /* 12-10 08:44 망령 「장소에 부착된 인물이나 자산 … 클릭 후 나오는 메뉴에서 보낼 수 있어야지」: 부착한 카드를 누르면 그 카드 창 — 누구의 플레이 · 위협 영역으로, 승점 더미 · 다른 장소 · 버리기. */
  function openAttached(id) {
    const [uid, index] = id.split(':');
    const place = rules().placeOf(table(), uid);
    const item = place && (place.attach || [])[Number(index)];
    if (!item) {
      return;
    }
    const code = item.code || item;
    const owner = table().seats[item.owner];
    ui.focus = { reopen: () => openAttached(id), uid, attached: Number(index) };
    openDialog('sheet', {
      title: cardOf(code).name,
      code,
      note:
        '「' +
        MKH.data.placeName(place) +
        '」에 부착한 카드' +
        (owner ? ' — ' + owner.name + '의 카드' : '') +
        '. 판에서 조사자 매트 · 승점 더미 · 다른 장소로 끌어 놓아도 돼요.',
      body: countersOf(item, 'laid:' + uid + '|' + index) + (cardOf(code).type_code === 'asset' ? laidHurts(cardOf(code), item) : ''),
      primary: (cardOf(code).type_code === 'enemy' ? [['attachedStand', '이 장소의 적으로 세우기', { primary: true }]] : [])
        .concat(attachedTests(code))
        .concat(attachedButtons(place, code))
        .concat(
          rules()
            .seatList(table())
            .map((seat) => ['attachedTake', seat.name + '의 플레이 영역으로', { id: seat.id, primary: true }]),
        ),
      secondary: rules()
        .seatList(table())
        .map((seat) => ['attachedThreat', seat.name + '의 위협 영역으로', { id: seat.id }])
        .concat([
          ['attachedMoveOpen', '다른 장소로'],
          ['attachedToCardOpen', '판의 적 · 자산에 붙이기…'],
          ['attachedExhaust', item.exhausted ? '준비하기' : '소진하기'],
          ['attachedMoveCard', '옮기기… (조우 덱 · 손 · 따로 두기 · 게임에서 빼기 …)'],
          ['attachedFacedown', item.facedown ? '앞면으로 돌리기' : '뒷면으로 놓기 (글이 없는 카드로 침)'],
          ['attachedVictory', '승점 더미로'],
          ['attachedDiscard', owner ? owner.name + '의 버린 더미로' : '조우 버린 더미로'],
        ])
        .concat(manualActOffer(code), item.veiled ? [['attachedFlip', '뒤집어 정체 보기']] : faceOffer(code, 'attachedFlip')),
    });
  }

  /* 판의 카드(장소에 붙은 카드 · 주요사건 옆 · 주요사건/목적에 붙은 카드) 위의 단서 · 자원 칸. */
  /* 12-22 22:24 망령 「붙인 카드에 자원을 놓을 방법이 없네」: 적 · 자산에 붙은 카드도 같은 칸 — 파멸과, 쓰임새(탄약 …)가 있는 카드는 그 토큰도. */
  function countersOf(item, ref) {
    const code = item.code || item;
    const uses = MKH.auto.usesLabel(code);
    return (
      view().counter('attachedRes', item.res || 0, resourceWord(code), 0, '', 'resource') +
      view().counter('attachedClue', item.clues || 0, '단서', 0, '', 'clue') +
      view().counter('attachedDoom', item.doom || 0, '파멸', 0, '', 'doom') +
      (uses || item.tokens ? view().counter('attachedToken', item.tokens || 0, uses || '토큰') : '') +
      view().sealRow(ref, item.sealed)
    );
  }

  /* 12-22 장소에 놓인 이야기 자산(시간을 넘나드는 계략의 과학자들 …): 체력 · 정신력이 있으면 받은 피해 · 공포 칸. */
  function laidHurts(card, item) {
    return (
      (card.health > 0 ? view().counter('attachedDamage', item.damage || 0, '피해', card.health) : '') +
      (card.sanity > 0 ? view().counter('attachedHorror', item.horror || 0, '공포', card.sanity) : '')
    );
  }

  /* 12-19 22:55 시험방 제보 「장소 및 조우 카드의 행동 격발 기능 다수 누락」 · 망령 「수동 처리는 다 할 수 있어야」:
     카드 글에 [행동] 능력이 있으면 읽은 단추가 없어도 「행동 1만 빼고 나머지는 카드대로」 단추를 둔다(판정은 판정 창, 단서 · 자원은 매트의 − +). */
  function manualActOffer(code) {
    const card = cardOf(code);
    const text = (card.text || '') + ' ' + (card.text_en || '');
    return /\[action\]/.test(text) ? [['manualAct', '카드의 [행동] 능력 쓰기 — 행동 1만 빼기 (나머지는 카드대로 손으로)', { id: code }]] : [];
  }

  /* 12-19 망령 「자동화가 남은 덩어리들 처리해」(장소에 놓인 이야기 자산 — 콘스탄스 듀메인 · 기관사 · 무고한 연회객 …): 카드의 협상 판정(구문 「장소 판정: …」)을 연다.
     성공한 뒤의 일(단서 가져오기 · 조종하기)은 카드 글대로 — 조종은 「…의 플레이 영역으로」. */
  function attachedTests(code) {
    return MKH.auto
      .placeTests(code)
      .map((test, index) => [
        'attachedTest',
        '협상 — ' + test.label + ' 판정 (' + test.difficulty + ') · 행동 1',
        { id: String(index), primary: true },
      ]);
  }

  /* 12-19 망령 「교섭 카드부터 … 다 제작해」: 카드 글의 협상 · [행동] 판정 능력(구문 「단추 …」 — tools/build_auto.py parley_lines).
     판의 적은 같은 장소에 있거나 교전한 내 조사자에게, 장소에 놓인 이야기 자산은 그 장소에 선 내 조사자에게 띄운다. 조건 · 대가 가운데 탁자가 못 보는 것은 단추 이름에 적혀 있다. */
  function enemyButtons(current, enemy) {
    const me = actor(current);
    const near = me && (enemy.engaged === me.id || (me.at && enemy.at === me.at) || rules().reachesFoe(current, me, enemy));
    return near ? MKH.auto.buttons(enemy.code).map((button, index) => ['enemyButton', button.label, { id: String(index), primary: true }]) : [];
  }

  function attachedButtons(place, code) {
    const me = actor(table());
    return me && rules().reachesLaid(table(), me, place, code)
      ? MKH.auto.buttons(code).map((button, index) => ['attachedButton', button.label, { id: String(index), primary: true }])
      : [];
  }

  /* 그 카드의 단추가 카드 위의 단서(clues) · 자원(res)을 쓰나 — 쓰면 창에 그 칸을 보인다. 「성공하면 · 실패하면」 속의 일까지 본다. */
  const SELF_COUNT_OPS = {
    selfToken: (effect) => effect.kind,
    selfIf: (effect) => effect.kind,
    selfClueTake: () => 'clues',
    selfClueGive: () => 'clues',
  };
  function cardButtonsUse(code, kind) {
    const flat = (effects) => effects.flatMap((effect) => [effect].concat(effect.effects ? flat(effect.effects) : []));
    return MKH.auto
      .buttons(code)
      .some((button) => flat(button.effects).some((effect) => SELF_COUNT_OPS[effect.op] && SELF_COUNT_OPS[effect.op](effect) === kind));
  }

  /* 주요사건 옆에 놓인 카드를 눌렀을 때: 조우 버린 더미로 · 조사자의 위협 영역으로 · 크게 보기(12-14 — 탁자가 대신 버리지 못한 것도 손으로). */
  function openAgendaSide(uid) {
    const item = (table().agendaSide || []).find((entry) => entry.uid === uid);
    if (!item) {
      return;
    }
    ui.focus = { reopen: () => openAgendaSide(uid), side: uid };
    openDialog('sheet', {
      title: cardOf(item.code).name,
      code: item.code,
      note: '주요사건 옆에 놓인 카드. 라운드 끝에 버리는 카드는 탁자가 버려요(자동 처리가 켜져 있을 때).',
      body: countersOf(item, 'card:' + uid),
      /* 12-20 민간인을 구하라(주요사건 옆 이야기 카드): 그 카드의 능력 단추도 여기서. */
      primary: MKH.auto
        .buttons(item.code)
        .map((button, index) => ['sideButton', '능력 — ' + button.label, { id: String(index), primary: true }])
        .concat([['sideDiscard', '조우 버린 더미로', { primary: true }]]),
      secondary: rules()
        .seatList(table())
        .map((seat) => ['sideThreat', seat.name + '의 위협 영역으로', { id: seat.id }])
        .concat([
          ['sideMove', '옮기기… (승점 더미 · 게임에서 빼기 · 장소 …)'],
          ['zoom', '크게 보기', { id: item.code }],
        ]),
    });
  }

  /* 12-19 20:16 주요사건 · 주요목적에 붙은 카드를 눌렀을 때: 버리기 · 다른 쪽 덱으로 · 조사자의 위협 영역으로 · 크게 보기. */
  function openThreadAttached(uid) {
    const found = rules().threadAttached(table(), uid);
    if (!found) {
      return;
    }
    const other = found.deckName === 'act' ? ['agenda', '주요사건으로 옮겨 붙이기'] : ['act', '주요목적으로 옮겨 붙이기'];
    ui.focus = { reopen: () => openThreadAttached(uid), threadCard: uid };
    openDialog('sheet', {
      title: cardOf(found.item.code).name,
      code: found.item.code,
      note: rules().threadWord(found.deckName) + '에 붙은 카드. 그 장이 넘어가면 탁자가 버려요.',
      body: countersOf(found.item, 'card:' + uid),
      primary: [['threadAttachedDo', '버리기', { primary: true, id: 'discard' }]],
      secondary: [['threadAttachedDo', other[1], { id: other[0] }]]
        .concat(
          rules()
            .seatList(table())
            .map((seat) => ['threadAttachedDo', seat.name + '의 위협 영역으로', { id: 'threat:' + seat.id }]),
        )
        .concat([
          ['threadAttachedMove', '옮기기… (조우 덱 · 장소 · 승점 더미 · 게임에서 빼기 …)'],
          ['zoom', '크게 보기', { id: found.item.code }],
        ]),
    });
  }

  /* 12-17 04:16 망령 「잊힌 시대 탐험이라던지」: 탐사 덱(더미 「탐사」)이 있으면 지금 내가 선 장소 창에 「탐사 (행동 1)」 — 장소 카드의 [행동] 탐사 능력. */
  function exploreOffer(place) {
    const seat = actor(table());
    const pile = (table().piles || []).find((item) => item.name === EXPLORE_PILE);
    return pile && pile.codes.length && seat && seat.at === place.uid
      ? [['pileExplore', '탐사 — 탐사 덱에서 이어진 장소나 재앙이 나올 때까지 (행동 1)', { primary: true }]]
      : [];
  }

  /* 12-20 치명적인 신기루: 신기루 장소에 선 내 조사자에게 「신기루 뒤집기」(이 장소 조사자들이 단서를 모아 냄 — 신속). */
  function mirageOffer(place) {
    const offer = rules().mirageOffer(table(), place, actor(table()));
    if (!offer) {
      return [];
    }
    const label = offer.gone
      ? '신기루가 사라졌어요 (괄호 안의 카드가 모두 나옴)'
      : '신기루 뒤집기 — 이 장소 조사자들이 단서 ' + offer.cost + '개를 모아 내고 (신속)';
    return [['placeMirage', label, { primary: !offer.gone }]];
  }

  /* 12-19 망령 「장소에 다는 단추 … 비슷한 것들 좀 있지 않나?」: 공개한 장소의 능력 단추(구문 「단추 …」) — 그 장소에 서 있는 내 조사자만. */
  function placeButtonOffer(place) {
    const me = actor(table());
    if (!place.revealed || !me || me.at !== place.uid) {
      return [];
    }
    /* 12-20: 글에서 만든 단추는 이름이 「능력 — …」로 시작한다(build_auto action_line) — 「장소 능력 — 능력 — …」로 겹치지 않게. */
    return MKH.auto
      .buttons(place.code)
      .map((button, index) => ['placeButton', '장소 능력 — ' + button.label.replace(/^능력 — /, ''), { id: String(index), primary: true }]);
  }

  /* 주요목적 · 주요사건의 능력 단추(외부 신들의 전쟁 「차원문 봉인」): 누르는 카드는 지금 장. */
  function threadCard(next, deckName) {
    const deck = next[deckName];
    return { code: deck.codes[deck.at], uid: 'thread:' + deckName };
  }
  /* 판정 띠의 단추가 가리키는 카드(state testButtons 의 id) — 12-23 지금 장소의 「조사에 성공한 뒤 …」(마른 수로)도 뜬다: 'place:<uid>'. */
  function bandItem(next, owner, id) {
    if (id.startsWith('thread:')) {
      return threadCard(next, id.slice(7));
    }
    return id.startsWith('place:') ? rules().placeOf(next, id.slice(6)) : itemOfSeat(owner, id, next);
  }
  function threadButtons(deckName, code) {
    return MKH.auto.buttons(code).map((button, index) => ['threadButton', '능력 — ' + button.label, { id: deckName + '|' + index, primary: true }]);
  }

  /* 12-23 흑요석 협곡의 개활지: 들어가거나 조사할 수 없으니 손으로 옮기고 치우는 단추만. */
  function openSky(place) {
    ui.focus = { reopen: () => openPlace(place.uid), uid: place.uid };
    openDialog('sheet', {
      title: MKH.data.placeName(place),
      code: place.code,
      note: '다른 장소를 이 자리에 놓거나 옮기면 저절로 정상 더미 맨 위로 가요.',
      primary: [['skyAway', '정상 더미 맨 위로 치우기 (빈자리는 맨 밑에서 채워요)', { primary: true }]],
      secondary: [
        ['placeShift', '다른 칸으로 옮기기'],
        ['placeMoreOpen', '손으로 더… (자리 맞바꾸기 …)'],
      ],
    });
  }

  /* 12-23 검은 옥좌 앞에의 텅 빈 공간: 덮인 카드가 무엇인지는 알리지 않는다. 나이트건트를 조종하는 조사자만 들어갈 수 있다. */
  function openGap(place) {
    ui.focus = { reopen: () => openPlace(place.uid), uid: place.uid };
    const owner = table().seats[place.owner];
    const seat = shownSeat(table());
    openDialog('sheet', {
      title: MKH.data.placeName(place),
      code: place.code,
      note: '이 자리에 장소를 놓으면 저절로 치워지고, 덮인 카드는 ' + (owner ? owner.name : '주인') + '의 덱에 섞여요.',
      primary: seat && rules().mayEnterVoid(seat, place) ? [['placeMove', '여기로 이동', { primary: true }]] : [],
      secondary: [
        ['gapAway', '치우기 (덮인 카드는 덱에 섞어요)'],
        ['placeShift', '다른 칸으로 옮기기'],
        ['placeMoreOpen', '손으로 더… (자리 맞바꾸기 …)'],
      ],
    });
  }

  const standsHere = (uid) => (actor(table()) || {}).at === uid;

  /* 12-23 시험 방: 지금 선 장소의 창에도 「여기로 이동」이 금빛으로 떴다 — 선 곳이면 조사만, 다른 곳이면 이동을 앞에(그곳을 조사하는 것은 카드 효과로만). */
  function walkOffer(uid) {
    return standsHere(uid)
      ? [['placeInvestigate', '조사 판정', { primary: true }]]
      : [
          ['placeMove', '여기로 이동', { primary: true }],
          ['placeInvestigate', '조사 판정 (다른 장소 — 카드 효과)'],
        ];
  }

  function openPlace(uid) {
    const place = rules().placeOf(table(), uid);
    if (rules().isGap(place)) {
      openGap(place);
      return;
    }
    if (rules().isSky(place)) {
      openSky(place);
      return;
    }
    const card = cardOf(place.code);
    const under = (place.under || []).length;
    ui.focus = { reopen: () => openPlace(uid), uid };
    openDialog('sheet', {
      title: MKH.data.placeName(place),
      code: place.code,
      /* 12-09 망령 「공개 안된 곳 효과는 왜 뜨는 거임?」: 공개 전에는 앞면의 글 · 장막 · 승점을 보이지 않는다. */
      textSide: place.revealed ? '' : 'back',
      /* 12-09 망령 「공개 눌러도 안 바뀌는데 여기?」: 창의 카드 그림이 늘 공개 전 면이었다 — 공개한 장소는 공개한 면 그림으로(판과 같은 규칙: 양면 그림의 뒤쪽이 공개 면). */
      artBack: MKH.locmap.shownBack(place),
      stats: place.revealed
        ? [
            [
              '장막',
              card.shroud == null && !place.shroudBy
                ? '—'
                : rules().testDifficulty(table(), 'investigate', place.uid) +
                  (place.shroudBy ? ' (보정 ' + (place.shroudBy > 0 ? '+' : '') + place.shroudBy + ')' : ''),
            ],
          ].concat(typeof card.victory === 'number' ? [['승점', card.victory]] : [])
        : [['장막', '?']],
      body:
        view().counter('placeClue', place.clues, '단서', 0, '', 'clue') +
        view().counter('placeDoom', place.doom, '파멸', 0, '', 'doom') +
        view().counter('placeFlood', place.flood || 0, '범람(1 부분 · 2 완전)') +
        (place.civilians !== undefined ? view().counter('placeCivilians', place.civilians, '민간인') : '') +
        (rules().farmOn(table())
          ? view().counter('placeFarm', place.decoys || 0, '미끼', 0, '미끼') + view().counter('placeFarm', place.traps || 0, '덫', 0, '덫')
          : '') +
        view().counter('placeMark', place.marks || 0, rules().markWord(table(), place)) +
        view().tagField(place) +
        (place.revealed ? view().counter('placeShroud', place.shroudBy || 0, '장막값 보정 (손으로)') : '') +
        barrierCounters(place) +
        (place.around !== undefined || rules().aroundGoal(table(), place.code) ? view().counter('placeAround', place.around || 0, '둘레 단서') : ''),
      note: (place.revealed ? '' : '공개 전 — 이동해 들어오면 공개하고 단서를 놓아요. ') + (under ? '밑에 뒤집힌 카드 ' + under + '장.' : ''),
      /* 12-09 망령 「시작 장소 … 해봐」: 시작 장소가 구문에 없는 시나리오(158 중 141)는 조사자가 「장소 없음」으로 앉는다 —
         아직 설 곳이 없는 조사자가 있으면 한 번에 모두 세우는 단추를 먼저 보여 준다(시작 장소 줄은 캠페인 안내를 읽어 차례로 채운다). */
      primary: (unplaced(table()).length ? [['placeStartAll', '모두 여기서 시작 (' + unplaced(table()).length + '명)', { primary: true }]] : [])
        .concat(walkOffer(uid))
        .concat(place.clues > 0 ? [['placeFind', '단서 1 발견 (판정 없이)']] : [])
        .concat(
          place.revealed
            ? MKH.auto
                .placeTests(place.code)
                .map((test, index) => [
                  'placeTest',
                  '장소 능력 — ' + test.label + ' 판정 (' + test.difficulty + ') · 행동 1',
                  { id: String(index), primary: true },
                ])
            : [],
        )
        /* 12-17 01:35 은폐: 장막값으로 전투 · 회피하거나 조사에 성공했으면 단서 · 피해 대신 그 장소의 은폐 카드 하나를 드러낸다. */
        .concat(
          rules().minisAt(table(), uid).length
            ? [['placeExpose', '은폐 카드 드러내기 (' + rules().minisAt(table(), uid).length + '장) — 장막값 판정에 성공했을 때', { primary: true }]]
            : [],
        )
        .concat(placeButtonOffer(place))
        .concat(resignOffer(place))
        .concat(exploreOffer(place))
        .concat(mirageOffer(place))
        .concat((place.keys || []).map((key, index) => ['placeKeyTake', '열쇠(' + key + ') 가져가기', { id: String(index), primary: true }])),
      /* 12-09 「회합」 2인 시험: 질풍각의 [자유] 이동 · 도피 · 지름길처럼 카드로 옮길 때 행동이 빠졌다 — 행동 없이 옮기는 단추(들어온 뒤 효과는 그대로 걸린다). */
      secondary: findButtons(place.revealed ? [place.code] : [])
        .concat(
          (place.attach || []).map((item, index) => ['placeTake', '「' + cardOf(item.code || item).name + '」 가져오기', { id: String(index) }]),
        )
        .concat((place.attach || []).length ? [['placeDetach', '부착한 카드 ' + place.attach.length + '장 버리기']] : [])
        .concat(
          ((actor(table()) || {}).keys || []).map((key, index) => [
            'placeKeyDrop',
            '내 열쇠(' + key + ')를 내 장소에 내려놓기',
            { id: String(index) },
          ]),
        )
        .concat(rules().markRule(table()) ? [['placeIncur', '침습 처리 (균열을 모두 없애고 파멸 1 · 이어진 장소마다 균열 1)']] : [])
        .concat(enemyLocationOffer(place))
        .concat(otherFaceOffer(place.code, 'location', 'placeFlip'))
        .concat(place.revealed ? manualActOffer(place.code) : [])
        .concat(placeStory(place) && !MKH.auto.veiled(place.code) ? [['placeStoryRead', '뒷면 이야기 읽기 · 처리']] : [])
        .concat(standsHere(uid) ? [] : [['placeMoveFree', '행동 없이 이동 (카드 효과)']])
        .concat([
          ['placeAllHere', '모든 조사자를 여기로 옮기기 (시나리오 지시 — 행동 없이)'],
          ['placeShift', '다른 칸으로 옮기기'],
          ['placeMoreOpen', '손으로 더… (자리 맞바꾸기 · 열쇠 · 토큰 놓기 · 은폐 카드)'],
          ['placeRemove', '판에서 치우기'],
          ['placeMoveCard', '장소 카드 옮기기… (승점 더미 · 게임에서 빼기 · 시나리오 더미 …)'],
        ])
        .concat(MKH.data.openOnly(place.code) ? [] : [['placeReveal', place.revealed ? '공개 전 면으로' : '공개하기']])
        .concat(rules().barrierSides(table(), place).length ? [['placeBarrierOpen', '이어진 길에 방벽 놓기…']] : [])
        /* 12-22 10:50 망령 「차례대로 전부」: 카드 글로만 이어지는 길(비밀 통로 · 신기루끼리)은 손으로도 놓고 끊는다. */
        .concat(table().places.length > 1 ? [['placeRoadOpen', '다른 장소와 길 잇기 · 끊기…']] : [])
        /* 12-20 16:28 망령 「시나리오 조작도 검토」: 헴록 베일 숲 더미 「위 · 아래 · 왼쪽 · 오른쪽에 숲 더미의 장소를」 — 손으로는 더미마다 칸을 네 번 골라야 했다. */
        .concat(
          (table().piles || []).some((pile) => pile.codes.length)
            ? [['placePileAroundOpen', '시나리오 더미에서 이 장소 둘레(위 · 아래 · 왼쪽 · 오른쪽 빈 칸)에 놓기…']]
            : [],
        )
        /* 12-20 16:24 요스의 심연 「이 깊이 단계에서 조사자들이 시작한 장소」 — 추격 영역의 적이 나오는 곳. */
        .concat(
          table().pursuitOn && table().pursuitStart !== place.uid
            ? [['placePursuitStart', '이 깊이의 출발 장소로 적기 (추격 영역의 적이 나오는 곳)']]
            : [],
        )
        .concat(
          MKH.auto.veiled(place.code) && !place.veilDone
            ? [['placeVeil', '장막 걷기 — 뒤집어 뒷면 이야기 읽기 (여기 서 있고 단서가 없을 때)', { primary: true }]]
            : [],
        )
        .concat(
          under && !place.underDrawn && MKH.auto.underDraw(place.code)
            ? [['placeUnderDraw', '밑의 조우 카드 뽑기 (신속 · 단서가 없을 때 · 이 장소에서 게임에 한 번)', { primary: true }]]
            : [],
        )
        .concat(under ? [['placeUnder', '밑의 카드 꺼내기']] : [])
        /* 12-20 깨어난 악몽: 감염 주머니가 있는 탁자만 — 감염이 여러 곳으로 갈릴 때 손으로 고른다. */
        .concat(table().infest ? [['placeInfest', place.infested ? '감염 풀기' : '감염시키기 (깨어난 악몽)']] : []),
    });
  }

  /* 12-15 망령 「수동으로 한다고 쳐도 장소에서 단서 발견하는 건 원버튼으로 되어야 함」: 장소 창의 「단서 1 발견」 — 그 장소의 단서 하나를 내 조사자(GM 은 매트에 보이는 조사자)에게. */
  function findClue(next) {
    const place = focusPlace(next);
    const seat = actor(next);
    if (!seat || !place.clues) {
      return;
    }
    place.clues -= 1;
    seat.clues += 1;
    rules().noteLog(next, seat.name + ': 「' + MKH.data.placeName(place) + '」에서 단서 1개를 발견했어요.');
  }

  /* 적의 지금 상태를 딱지로: 교전 상대 · 소진 여부 · 있는 장소. */
  function enemyChips(current, enemy) {
    const engaged = current.seats[enemy.engaged];
    const place = rules().placeOf(current, enemy.at);
    return (
      `<span class="statechip${engaged ? ' on' : ''}">${engaged ? view().faceHtml(engaged, 'tiny') + MKH.text.escape(engaged.name) + ' 교전' : '교전 없음'}</span>` +
      `<span class="statechip${enemy.exhausted ? ' off' : ''}">${enemy.exhausted ? '소진됨' : '준비됨'}</span>` +
      `<span class="statechip">${place ? MKH.text.escape(MKH.data.placeName(place)) : '판 밖'}</span>` +
      factionChip(enemy.code)
    );
  }

  /* 12-20 16:05 손 조작 빈 곳: 카드 효과로 적의 수치가 바뀌는 것(「이번 라운드 전투 +1」 · 「체력 +2」)을 손으로 — enemy.mods 를 state.js enemyBonus 가 더한다.
     체력을 손으로 올리지 못하면 판정 피해가 인쇄 체력에 닿자마자 저절로 쓰러뜨렸다. */
  const ENEMY_MODS = [
    ['fight', '전투 보정'],
    ['evade', '회피 보정'],
    ['health', '체력 보정'],
    ['damage', '공격 피해 보정'],
    ['horror', '공격 공포 보정'],
  ];

  function hasEnemyMods(enemy) {
    return Object.values(enemy.mods || {}).some(Boolean);
  }

  function enemyModCounters(enemy) {
    if (ui.enemyMods !== enemy.uid && !hasEnemyMods(enemy)) {
      return '';
    }
    return (
      `<div class="bar"><small>손으로 건 보정 — 효과가 끝나면 0 으로</small></div>` +
      ENEMY_MODS.map(([key, label]) => view().counter('enemyMod', (enemy.mods || {})[key] || 0, label, 0, key)).join('')
    );
  }

  /* 12-19 외부 신들의 전쟁: 적의 세력(구문 「세력: 파랑」). */
  function factionChip(code) {
    const name = MKH.auto.faction(code);
    return name ? `<span class="statechip">${MKH.text.escape(name)} 세력</span>` : '';
  }

  /* 내 조사자가 행동으로 교전할 수 있는 적이면 「교전하기」. */
  function engageOffer(current, enemy) {
    const seat = actor(current);
    return seat && rules().engageTargets(current, seat).includes(enemy) ? [['engageAct', '교전하기 (행동 1)', { id: enemy.uid }]] : [];
  }

  function openEngage() {
    const current = table();
    const seat = actor(current);
    const foes = seat ? rules().engageTargets(current, seat) : [];
    if (!foes.length) {
      MKH.app.status('같은 장소에 교전할 적이 없어요(이미 나와 교전한 적은 빼요).');
      return;
    }
    if (foes.length === 1) {
      ACTIONS.engageAct({ id: foes[0].uid });
      return;
    }
    openTargets(
      'engageAct',
      foes[0].code,
      foes.map((enemy) => ({ id: enemy.uid, enemy: enemy.uid })),
      { title: '교전하기 (행동 1)', hint: '교전할 적을 눌러 주세요. 교전 중이던 다른 적은 기회 공격을 해요.' },
    );
  }

  /* 나와 교전하지 않은 적의 회피는 규칙상 카드가 허락할 때뿐이라 눈에 띄지 않게 두되, 손으로는 할 수 있게 남긴다. */
  function evadeOffer(current, enemy, dead) {
    const seat = shownSeat(current);
    const mine = !seat || rules().canEvade(seat, enemy);
    return ['enemyEvade', mine ? '회피 판정' : '회피 판정 (나와 교전하지 않은 적)', { primary: mine && !dead }];
  }

  function openEnemy(uid) {
    const current = table();
    const enemy = current.enemies.find((item) => item.uid === uid);
    const card = cardOf(enemy.code);
    const health = rules().enemyHealth(current, card, enemy);
    const dead = Boolean(health) && enemy.damage >= health;
    const bonus = rules().enemyBonus(current, enemy);
    const strike = rules().enemyStrike(current, enemy);
    /* 12-22 (X 값인 적): 자료의 -2 는 X — 구문 「늘 이 적: 전투 = 셈 …」이 있으면 지금 값을, 없으면 0 으로 친다(수치 보정으로). */
    const statWord = (stat, printed) => {
      if (printed == null && !enemy.facedown) {
        return '—';
      }
      const now = rules().foePrinted(current, enemy, stat, shownSeat(current));
      const by = bonus[stat];
      return (printed < 0 ? 'X = ' : '') + (by ? now + by + ' (' + now + (by > 0 ? '+' : '') + by + ')' : now);
    };
    ui.focus = { reopen: () => openEnemy(uid), uid };
    openDialog('sheet', {
      title: enemy.facedown ? '뒷면 적' : card.name,
      code: enemy.facedown ? '' : enemy.code,
      art: enemy.facedown ? view().backHtml('뒷면', 1, 'dialogClose') : '',
      note: enemy.facedown ? '뒷면으로 놓은 카드예요. 적힌 수치 대신 「수치 보정」의 값이 이 적의 수치예요.' : '',
      stats: [
        ['전투', statWord('fight', card.enemy_fight)],
        ['체력', health || '—'],
        ['회피', statWord('evade', card.enemy_evade)],
        ['공격', '피해 ' + strike.damage + ' · 공포 ' + strike.horror],
      ],
      body:
        view().trackHtml('hp', 'damage', 'enemyDamage', '받은 피해 / 체력', enemy.damage, health) +
        view().counter('enemyClue', enemy.clues || 0, '단서', 0, '', 'clue') +
        view().counter('enemyDoom', enemy.doom || 0, '파멸', 0, '', 'doom') +
        (enemy.res || cardButtonsUse(enemy.code, 'res') || ui.enemyMods === uid
          ? view().counter('enemyRes', enemy.res || 0, resourceWord(enemy.code), 0, '', 'resource')
          : '') +
        mutationCounter(enemy) +
        (enemy.tag || ui.enemyMods === uid ? view().tagField(enemy) : '') +
        enemyModCounters(enemy) +
        ((enemy.sealed || []).length || ui.enemyMods === uid ? view().sealRow('enemy:' + uid, enemy.sealed) : '') +
        `<div class="statechips">${enemyChips(current, enemy)}</div>`,
      primary: [
        ['enemyFight', '전투 판정', { primary: !dead }],
        evadeOffer(current, enemy, dead),
        ...engageOffer(current, enemy),
        ['enemyDefeat', dead ? '쓰러뜨림 — 체력이 다 됐어요' : '쓰러뜨림', { primary: dead, tone: 'kill' }],
      ].concat(enemyButtons(current, enemy)),
      secondary: [
        ['enemyAttackOpen', '공격 — 피해 ' + strike.damage + ' · 공포 ' + strike.horror],
        ['enemyExhaust', enemy.exhausted ? '준비시키기' : '소진시키기'],
        ['enemyEngageOpen', '교전 상대 바꾸기 · 풀기 (손으로 — 행동 없이)'],
        ['enemyMoveOpen', '다른 장소로'],
        ['enemyRandomMove', '연결된 장소로 무작위 이동'],
        ['enemyDiscard', enemy.owner ? '주인의 버린 더미로' : '조우 버린 더미로'],
        ['enemyMoveAny', '옮기기… (따로 두기 · 승점 · 조우 덱 · 위협 영역 …)'],
      ]
        .concat(current.pursuitOn ? [['enemyPursuit', '추격 영역으로 (피해 · 파멸은 남기고 교전만 풀어요)']] : [])
        .concat(
          ui.enemyMods === uid || hasEnemyMods(enemy)
            ? []
            : [['enemyModsOpen', '수치 보정 · 자원 · 토큰 봉인 · 이름표 (손으로 — 전투 · 회피 · 체력 · 공격)']],
        )
        .concat(enemyKeyButtons(current, enemy))
        /* 12-22 21:29 「그 적을 그림자 속으로 되돌리고 은폐를 다시 처리」(09567 · 09579). */
        .concat(rules().canHide(current, enemy) ? [['enemyHide', '그림자 속으로 되돌리기 (은폐 카드 다시 놓기)']] : [])
        /* 12-20 붙은 카드도 적 창에서 한 장씩 열기(떼기 · 버리기 · 소진) — 판의 「붙음 n」 딱지와 같은 창. */
        .concat(
          (enemy.attached || []).map((item, index) => [
            'cardAttachedOpen',
            '붙은 카드 「' + cardOf(item.code).name + '」',
            { id: 'enemy:' + enemy.uid + '|' + index },
          ]),
        )
        .concat(swarmButtons(enemy))
        .concat(manualActOffer(enemy.code))
        .concat(otherFaceOffer(enemy.code, 'enemy', 'enemyFlip'))
        .concat(findButtons([enemy.code]))
        .concat(host().canSpeakAs() ? [['enemySpeak', '이 적으로 말하기']] : []),
    });
  }

  /* 12-19 13:10 외부 신들의 전쟁 변이(적 위의 자원): 변이체 적이거나 변이가 놓인 적만 칸을 보인다. 손으로 고칠 때는 「변이 더」를 붙이지 않는다. */
  function mutationCounter(enemy) {
    return enemy.mutations || rules().hasTraitCode(enemy.code, 'Mutated')
      ? view().counter('enemyMutation', enemy.mutations || 0, '변이', 0, '', 'resource')
      : '';
  }

  /* 12-19 망령 「무리는 수동 처리 시킬 수 있음?」: 무리 카드를 손으로 더하고 빼기(트라일로고그 「무리 2 하나 더」 · 변형 · 웅웅대는 무리). */
  function swarmButtons(enemy) {
    const count = (enemy.swarm || []).length;
    return [['enemySwarmAdd', '무리 카드 +1 (교전한 · 차례인 조사자 덱 위)']].concat(
      count ? [['enemySwarmDrop', '무리 카드 −1 (주인 덱 밑으로, 남은 ' + count + ')']] : [],
    );
  }

  /* 12-19 적 위의 열쇠(황혼회 간수 · 융합체 · 오세이로스 마쉬 …): 가져가기 · 내 열쇠 얹기. 카드 글의 조건(회피 2 이상 차 · 협상 성공)은 사람이 본다. */
  function enemyKeyButtons(current, enemy) {
    const mine = (actor(current) || {}).keys || [];
    return (enemy.keys || [])
      .map((key, index) => ['enemyKeyTake', '위의 열쇠(' + key + ') 가져가기', { id: String(index) }])
      .concat(mine.map((key, index) => ['enemyKeyPut', '내 열쇠(' + key + ')를 이 적 위에', { id: String(index) }]));
  }

  /* 12-19 지름길: 이어진 장소가 여럿이면 판 위에서 고른다(그 장소들만 빛남). */
  /* 12-19 프로페시아 프로파나: 거점(공개된 장소)을 판에서 고른다. */
  function openLocusAsk(uid) {
    const ask = (table().locusAsk || []).find((item) => item.uid === uid);
    if (!ask) {
      return;
    }
    const hint = '「' + cardOf(ask.code).name + '」 — 거점으로 삼을 공개된 장소를 판에서 눌러 주세요.';
    pickPlace(hint, (next, placeUid) => rules().locusAskDone(next, uid, placeUid), ask.places);
  }
  function openMoveAsk(seatId) {
    const ask = (table().moveAsk || []).find((item) => item.seat === seatId);
    const seat = table().seats[seatId];
    if (!ask || !seat) {
      return;
    }
    const hint = MKH.text.josa('「' + cardOf(ask.code).name + '」 — ' + seat.name + '이(가) 옮겨 갈 이어진 장소를 판에서 눌러 주세요.');
    pickPlace(hint, (next, placeUid) => rules().moveAskDone(next, seatId, placeUid), ask.places);
  }

  /* 12-09 14:31 망령 「공격하는 버튼 따로」: 교전 상대가 있으면 바로 그 조사자를, 없으면(거대한 적 · 교전 전) 같은 장소의 조사자 가운데 고른다. */
  const ALL_HERE = '*';
  function openEnemyAttack() {
    const current = table();
    const enemy = focusEnemy(current);
    if (current.seats[enemy.engaged]) {
      return ACTIONS.enemyAttack({ id: enemy.engaged });
    }
    const targets = rules().enemyTargets(current, enemy);
    const everyone = targets.length > 1 ? [[ALL_HERE, '여기 있는 모두 (' + targets.length + '명)']] : [];
    openTargets('enemyAttack', enemy.code, whoTargets(targets, everyone), {
      title: '누구를 공격하나요?',
      hint: '기회 공격 · 추가 공격 — 적은 소진되지 않아요.',
    });
  }

  function enemyAttackSays(next, seatId) {
    const enemy = focusEnemy(next);
    const seatIds =
      seatId === ALL_HERE
        ? rules()
            .enemyTargets(next, enemy)
            .map((seat) => seat.id)
        : [seatId];
    const count = rules().enemyAttackNow(next, enemy, seatIds);
    const lines = next.log.slice(0, count).map((entry) => entry.replace(/^.*? · /, ''));
    return lines.length ? says().line('적의 공격', lines.reverse().join(' ')) : '';
  }

  /* 12-10 00:35 망령 「응 계속 해」: 전투 · 회피 · 조사를 하는 사건은 「내고 판정」 단추가 먼저 뜬다(구문 「행동 …」이 적힌 사건). 대상이 여럿이면 고른다. */
  /* 판정 사건의 「내고 판정」 — 「고르기」 사건(조명탄 · 미끼 던지기)은 선택지마다 하나. */
  function handActButtons(card, cost) {
    /* 12-23 닻줄 · 주먹 갈고리 · 해도: 손에서 버리고 그 [행동]을(카드 규칙 「손에서 행동」). */
    const fromHand = MKH.auto.hasCardRule(card.code, '손에서 행동');
    const acts = card.type_code === 'event' || fromHand ? MKH.auto.acts(card.code) : [];
    return acts.map((act, index) => [
      'handAct',
      fromHand
        ? '손에서 버리고 — ' + act.label.replace(/ \(소진\)/, '') + ' (행동 1)'
        : '내고 판정 — ' + act.label + (cost ? ' (자원 ' + cost + ')' : ''),
      { primary: true, by: String(fromHand ? 0 : cost), id: String(index) },
    ]);
  }

  /* 12-22 숨김 재앙 · 손에 든 적(카르코사 · 꿈을 먹는 자)의 「[행동] 손에서 버리기」: 조우 카드면 손 카드 창에도 그 카드의 단추가 뜬다. */
  function heldButtons(seat, card) {
    if (!['treachery', 'enemy'].includes(card.type_code)) {
      return [];
    }
    return rules()
      .cardButtonsFor(seat, { code: card.code })
      .map(({ button, index }) => ['handButton', button.label, { primary: true, id: String(index) }]);
  }

  function pressHandButton(index) {
    const code = shownSeat(table()).hand[ui.focus.index];
    thenDecide(() => {
      changeSeat((seat, next) => {
        rules().pressButton(next, seat, { code }, index);
      });
      dialogs().close();
    });
  }

  function pressHandAct(pay, actIndex) {
    const seat = shownSeat(table());
    const act = MKH.auto.acts(seat.hand[ui.focus.index])[actIndex];
    ui.focus.act = actIndex;
    const targets = rules().handActTargets(table(), seat, seat.hand[ui.focus.index], act);
    if (!targets.length) {
      MKH.app.status(noActTarget(act));
      return;
    }
    ui.pendingAct = pay;
    if (targets.length === 1) {
      runHandAct(pay, targets[0]);
      return;
    }
    openTargets('handActTarget', seat.hand[ui.focus.index], enemyTargets(targets));
  }

  function runHandAct(pay, targetUid) {
    const code = shownSeat(table()).hand[ui.focus.index];
    thenDecide(() => {
      changeSeat((seat, next) => {
        rules().playAct(next, seat, ui.focus.index, pay, targetUid, ui.focus.act || 0);
        return says().card('카드 플레이', seat, code, pay ? '자원 ' + pay : '');
      });
      dialogs().close();
    });
  }

  function openHandCard(index, commitToo = false) {
    const current = table();
    const seat = shownSeat(current);
    const card = cardOf(seat.hand[index]);
    /* 맞춤형 카드의 연 향상이 비용을 바꾸면(가보 · 맞춤형 개조) 그 값으로. */
    /* 12-17 금기(하우스 · 공식)의 비용 ±도. */
    /* 12-17 03:31 따로 덱에서 펴 둔 카드(조 다이아몬드 직감 덱 — 비용 −2)는 seat.costCut 만큼 깎는다. */
    /* 12-19 고무적인 연설 · 찰스 로스 · 척 퍼거스: 다음 카드 비용 깎기(seat.nextCuts). */
    /* 12-19 명민한 거래 수완 · 아컴 동부 · 골동품 상점: 늘 깎는 비용(rules().standingCut). */
    /* 12-28 「비용 X도 … 무조건 0으로 들어가요」: 인쇄 비용이 X 인 카드(자료에 음수)는 0 에서 시작하고, 셀 수 있는 X 는 standingCut 이 더한다(우연한 발견). */
    const cut =
      (seat.costCut && seat.costCut.code === card.code ? seat.costCut.by : 0) +
      rules().nextCutFor(seat, card.code) +
      rules().standingCut(current, seat, card.code);
    const cost = Math.max(
      0,
      Math.max(0, Number(card.cost) || 0) + rules().customOf(seat, card.code).cost + ((MKH.data.tabooOf(card.code) || {}).cost || 0) - cut,
    );
    /* 12-24 01:40 망령 「내기 → 플레이」: 카드를 내는 단추의 이름은 「플레이」(행동 종류 이름과 같게 — 구문 머리 「내면:」과 기록의 「냈어요」는 그대로). */
    /* 12-15 16:16 망령 「'자원은 그대로 내기' 버튼은 '비용 없이 내기'로」: 자원을 안 쓰고 내는 단추(카드 효과로 비용이 없을 때). */
    const free = [['handPlay', '비용 없이 플레이', { by: '0' }]];
    const test = current.test;
    const assist =
      test && test.seat !== seat.id && current.seats[test.seat] ? [['handAssist', current.seats[test.seat].name + '의 판정에 올리기']] : [];
    const commit = commitToo ? [['handCommit', '판정에 올리기 (아이콘)']] : [];
    const barredBy = rules().playWhy(current, seat, card.code);
    ui.focus = { index };
    openDialog('sheet', {
      title: card.name,
      code: seat.hand[index],
      stats: card.cost == null ? [] : [['비용', cost]],
      warn: barredBy ? barredBy + '.' : '',
      body: view().upgradesHtml(seat, card.code) + view().tabooNote(card.code),
      note:
        (MKH.auto.discardPlayOnly(card.code) ? '손에서는 못 내는 카드예요(버린 더미 창의 「여기서 플레이」로). ' : '') +
        (cost > seat.resources ? '자원이 모자라요(가진 자원 ' + seat.resources + ').' : ''),
      primary: commit.concat(
        assist,
        handActButtons(card, cost),
        heldButtons(seat, card),
        [
          [
            'handPlay',
            (cost ? '플레이 — 자원 ' + cost : '플레이') + (rules().nextCutFree(seat, card.code) ? ' · 행동 없이' : ''),
            { primary: !MKH.auto.acts(card.code).length && !barredBy, by: String(cost) },
          ],
        ],
        playForButtons(current, seat, card.code, cost),
      ),
      secondary: [].concat(
        cost ? free : [],
        beneathOffer(seat),
        [
          ['handAttachAny', '내며 적 · 자산에 붙이기…', { by: String(cost) }],
          ['handDiscard', '버리기'],
          ['handToDeck', '덱 위로', { id: 'top' }],
          ['handToDeck', '덱 밑으로', { id: 'bottom' }],
          ['handMove', '옮기기… (남의 손 · 위협 영역 · 조우 덱 · 게임에서 빼기 …)'],
        ],
        hollowOffer(current, 'handHollow'),
      ),
    });
  }

  function hollowDo(data, how) {
    const one = (table().hollows || [])[Number(data.id)];
    dialogs().close();
    if (one) {
      change((next) => rules().hollowByHand(next, one.uid, how));
    }
  }

  /* 12-20 진홍색 열쇠: 공허를 쓰는 시나리오면 손 · 플레이 영역 카드 창에 「공허로 따로 두기」(카드 글대로 고른 것을 손으로). */
  function hollowOffer(current, action) {
    return current.hollowOn ? [[action, '공허로 따로 두기 (비플레이)']] : [];
  }

  /* 공허 창: 주인 이름은 알림 줄에, 카드마다 주인 손 · 주인 덱에 섞기 · 게임에서 빼기 · 옮기기. */
  /* 12-20 16:24 추격 영역(판 밖의 적 — 잊힌 시대 요스의 심연 · 헴록 베일 뒤틀린 숲). 수치는 적 카드 그대로, 같으면 사람이 고른다. */
  function attachedWords(enemy) {
    const cards = enemy.attached || [];
    return cards.length ? ' · 붙음 ' + cards.map((card) => cardOf(card.code).name + (card.res ? '(자원 ' + card.res + ')' : '')).join(', ') : '';
  }

  function openPursuit() {
    const list = table().pursuit || [];
    const shown = (enemy, stat, printed) => (printed == null ? '—' : rules().foePrinted(table(), enemy, stat));
    const stat = (enemy) => {
      const card = cardOf(enemy.code);
      const hurt = enemy.damage ? ' (피해 ' + enemy.damage + ')' : '';
      return (
        card.name +
        ' — 전투 ' +
        shown(enemy, 'fight', card.enemy_fight) +
        ' · 회피 ' +
        shown(enemy, 'evade', card.enemy_evade) +
        ' · 체력 ' +
        shown(enemy, 'health', card.health) +
        hurt +
        attachedWords(enemy)
      );
    };
    openPile(
      '추격 영역 (판 밖의 적)',
      list.map((enemy) => enemy.code),
      [
        ['pursuitHere', '내 장소에 출현 (나와 교전)'],
        ['pursuitPlace', '장소 골라 출현'],
        ['pursuitDiscard', '조우 버린 더미로'],
        ['pursuitMove', '옮기기…'],
      ],
      list.length ? list.map(stat).join(' · ') : '추격 영역에 적이 없어요. 적 창의 「추격 영역으로」나 옮기기 → 「추격 영역」으로 놓아요.',
    );
  }

  function openHollows() {
    const hollows = table().hollows || [];
    openPile(
      '공허 (따로 둔 조사자 카드)',
      hollows.map((one) => one.code),
      [
        ['hollowHand', '주인 손으로'],
        ['hollowDeck', '주인 덱에 섞기'],
        ['hollowGone', '게임에서 빼기'],
        ['hollowMove', '옮기기…'],
      ],
      hollows.length
        ? '주인: ' + hollows.map((one) => cardOf(one.code).name + ' — ' + rules().hollowWho(table(), one)).join(' · ')
        : '따로 둔 공허가 없어요.',
    );
  }

  /* 12-19 명민한 거래 수완: 같은 장소의 다른 조사자 영역에 내는 단추(비용은 내가 낸다). */
  function playForButtons(current, seat, code, cost) {
    return rules()
      .othersToPlayFor(current, seat, code)
      .map((other) => ['handPlayFor', other.name + '의 영역에 플레이', { id: other.id, by: String(cost) }]);
  }

  /* 12-19 어맨다 샤프: 손 카드를 밑에 놓는 단추(조사 단계 시작에 고르라고 할 때는 앞에 — seat.beneathAsk). */
  function beneathOffer(seat) {
    if (!MKH.auto.has(seat.code, 'beneath')) {
      return [];
    }
    return [
      [
        'handBeneath',
        seat.beneathAsk ? '밑에 놓기 (조사 단계 시작 — 골라 주세요)' : '밑에 놓기 (밑 카드와 바꾸기)',
        { primary: Boolean(seat.beneathAsk) },
      ],
    ];
  }

  /* 12-15 16:13 망령 「'이 카드를 다른 카드에 부착합니다' 같은 효과 처리도」: 구문 「부착: 자산|적」 카드는 낼 때 붙일 카드를 그림 타일로 고른다(고르면 비용 · 행동을 치르고 붙는다).
     그 밖의 카드는 전처럼 낸다. */
  function playOrAttach(pay) {
    const seat = shownSeat(table());
    const code = seat.hand[ui.focus.index];
    const targets = rules().playTargets(table(), seat, code);
    if (targets) {
      askPlayTarget(code, targets, pay);
      return;
    }
    if (!MKH.auto.attachTarget(code)) {
      thenDecide(() => changeSeat((mine, next) => playCard(next, mine, pay)));
      searchOnPlay(code);
      return;
    }
    ui.pendingAttach = { index: ui.focus.index, pay };
    openAttachTargets('handAttachTo', code, rules().attachCandidates(table(), seat, code));
  }

  /* 12-17 09:44 망령 「다른 조사자를 고르거나 효과를 바꾸는 카드 … 검토해보자」: 낼 때 대상(조사자 · 치유 · 적)을 골라야 하는 카드는 그림 타일로 묻고 고르면 낸다. */
  function askPlayTarget(code, targets, pay) {
    if (!targets.length) {
      MKH.app.status('「' + cardOf(code).name + '」 — 고를 대상이 없어요(같은 장소의 조사자 · 적, 치유할 피해나 공포).');
      return;
    }
    ui.pendingPlay = { index: ui.focus.index, pay };
    openTargets('handPlayTarget', code, targets, { title: '누구에게 할까요?', hint: '「' + cardOf(code).name + '」을(를) 받을 대상을 눌러 주세요.' });
  }

  /* 12-16 23:34 「연습이 완벽을 만든다」: 낼 때 덱을 찾는 사건(구문 「내면: 덱 검색 9」)은 내고 나서 그 장수를 그림으로 편다(고르면 손으로 — 판정 중이면 거기서 올린다). */
  function searchOnPlay(code, target = '') {
    const effects = MKH.auto.onPlay(code);
    const search = effects.find((effect) => effect.op === 'searchDeck');
    if (!search) {
      return;
    }
    const seats = searchTurns(code, searchSeatOf(effects, target));
    ui.searchQueue = seats.slice(1).map((seatId) => ({ code, count: search.count, seatId }));
    openSearch(code, search.count, seats[0]);
  }

  /* 12-19 정신분석(3레벨) 「같은 장소의 조사자마다 한 번에 한 명씩」: 구문 「덱 검색 차례: 같은 장소 모두」면 내 장소의 조사자들이 차례로(나부터). */
  function searchTurns(code, first) {
    const current = table();
    const me = current.seats[first];
    if (!MKH.auto.searchRule(code, 'searchEach') || !me || !me.at) {
      return [first];
    }
    const others = rules()
      .seatList(current)
      .filter((seat) => seat.id !== first && seat.at === me.at && !seat.defeated);
    return [first].concat(others.map((seat) => seat.id));
  }

  /* 12-20 01:05 망령 「적에게 카드 부착하는 기능은?」 · 「플카/시나 양쪽으로」: 구문이 없는 카드도 손으로 붙이는 고르기 — 판의 적 모두 · 모든 조사자의 자산. */
  function openHosts(action, code, skipUid = '') {
    const items = rules().anyHosts(table(), skipUid);
    if (!items.length) {
      MKH.app.status('붙일 적이나 자산이 판에 없어요.');
      return;
    }
    openTargets(action, code, items, { title: '어디에 붙일까요?', hint: '「' + cardOf(code).name + '」을(를) 붙일 적이나 자산을 눌러 주세요.' });
  }

  function openAttachTargets(action, code, items) {
    if (!items.length) {
      MKH.app.status(
        '「' +
          cardOf(code).name +
          '」을(를) 붙일 ' +
          (MKH.auto.attachTarget(code) === '적' ? '적' : '자산') +
          '이 없어요(내 장소 · 같은 장소의 조사자 기준).',
      );
      return;
    }
    openTargets(action, code, items, { title: '어디에 붙일까요?', hint: '「' + cardOf(code).name + '」을(를) 붙일 카드를 눌러 주세요.' });
  }

  /* 12-22 10:50 망령 「차례대로 전부」: 붙은 카드의 능력 단추(섬세한 조정 · 가늠쇠 · 구슬리기) — 주인이 쓴다. 판정 중에 쓰는 것은 판정 띠에도 뜬다. */
  /* 12-23 진홍색 열쇠: 이야기 자산에 붙은 열쇠는 그 자산을 조종하는 조사자가 쓰고, 적에 붙은 열쇠는 「이 적이 변환」(손으로)만 뜬다. */
  function attachedCardButtons(attached, host) {
    if (cardOf(attached.code).type_code === 'key' && host.startsWith('enemy:')) {
      return [['cardAttachedShift', '이 적이 열쇠 변환 (면은 그대로)', { primary: true }]];
    }
    return rules().attachedUser(table(), host, attached)
      ? MKH.auto.buttons(attached.code).map((button, index) => ['cardAttachedButton', button.label, { id: String(index), primary: true }])
      : [];
  }

  /* 붙은 카드를 누르면: 크게 보기 · 버리기 · 주인의 손으로. id = 「대상 id|차례」. */
  function openAttachedCard(id) {
    const [host, index] = id.split('|');
    const found = rules().cardHost(table(), host);
    const attached = found && (found.attached || [])[Number(index)];
    if (!attached) {
      return;
    }
    ui.focus = { reopen: () => openAttachedCard(id), host, attached: Number(index) };
    const playable = MKH.auto.attachedPlay(found.code);
    const play = playable
      ? [['cardAttachedPlay', '손에 있는 것처럼 플레이' + (playable.exhaust ? ' (「' + cardOf(found.code).name + '」 소진)' : ''), { primary: true }]]
      : [];
    openDialog('sheet', {
      title: cardOf(attached.code).name,
      code: attached.code,
      note: '「' + cardOf(found.code).name + '」에 붙어 있어요.',
      body: countersOf(attached, 'held:' + id) + (cardOf(attached.code).type_code === 'asset' ? laidHurts(cardOf(attached.code), attached) : ''),
      /* 12-19 19:26 망령 「부착된 카드를 소진시키는 기능 … 무기 마법 부여 / 섬세한 손질 / 혼령 방패」: 붙은 카드 소진 · 준비(딱지가 흐려진다 — 정비 단계에 저절로 준비). */
      primary: play.concat(attachedCardButtons(attached, host), [
        ['cardAttachedExhaust', attached.exhausted ? '준비하기' : '소진하기', { primary: !playable }],
        ['cardAttachedDiscard', '떼어서 버리기'],
      ]),
      secondary: (table().seats[attached.owner] ? [['attachedToHand', '주인의 손으로']] : []).concat(
        [
          ['cardAttachedMove', '옮기기… (조우 덱 · 장소 · 다른 카드 · 따로 두기 …)'],
          ['zoom', '크게 보기', { id: attached.code }],
        ],
        faceOffer(attached.code, 'cardAttachedFlip'),
      ),
    });
  }

  /* 12-17 03:21 붙은 카드를 손처럼 내기(계획 엄수 · 배낭): 손으로 옮긴 뒤 그 손 카드의 내기 창을 연다(그 조사자의 매트로). */
  function playAttached() {
    const [seatId, uid] = ui.focus.host.split(':');
    let at = -1;
    change((next) => {
      at = rules().takeAttachedToPlay(next, seatId, uid, ui.focus.attached);
    });
    if (at >= 0) {
      ui.shown = seatId;
      openHandCard(at);
    }
  }

  /* 12-17 03:51 망령 「붙인 카드를 플레이 할 방법이 안 보이는 데요?」: 붙은 카드를 그림으로 펴서 「손에 있는 것처럼 내기」(계획 엄수 · 배낭) · 「보기 · 떼기」.
     영구 카드의 「붙음 n」 딱지와 카드 창의 단추가 연다. host = 「자리:uid」. */
  function openAttachedCards(host) {
    const found = rules().cardHost(table(), host);
    const shown = ((found && found.attached) || []).map((entry, index) => ({ entry, index })).filter(({ entry }) => !entry.hidden);
    if (!shown.length) {
      return;
    }
    const playable = MKH.auto.attachedPlay(found.code);
    ui.focus = { host, indexes: shown.map(({ index }) => index) };
    openDialog('pile', {
      title: '「' + cardOf(found.code).name + '」에 붙은 카드 ' + shown.length + '장',
      codes: shown.map(({ entry }) => entry.code),
      takes: (playable ? [['attachedPlayAt', '손에 있는 것처럼 플레이' + (playable.exhaust ? ' (소진)' : '')]] : []).concat([
        ['attachedCardAt', '보기 · 떼기'],
      ]),
      note: playable ? '낼 카드의 「손에 있는 것처럼 플레이」를 눌러 주세요 — 손으로 옮기고 그 카드 창이 열려요.' : '',
    });
  }

  /* 붙은 카드 하나를 손으로(선조의 지식 · 환혹의 「붙은 카드 뽑기」): 붙은 카드를 그림으로 펴고 고른다. host = 「자리:uid」. */
  function openAttachedList(host) {
    const found = rules().cardHost(table(), host);
    ui.focus = { host };
    openDialog('pile', {
      title: '「' + cardOf(found.code).name + '」 — 붙은 카드에서 손으로',
      codes: (found.attached || []).map((entry) => entry.code),
      takes: [['hostAttachedHand', '손으로']],
      note: '하나를 골라 주세요.',
    });
  }

  /* 밀거래 시장 덱 위 n장: 자원 1 로 하나 사거나, 그냥 모두 밑으로. */
  function openMarket(host, count) {
    const found = rules().cardHost(table(), host);
    const shown = (found.attached || []).slice(0, count);
    ui.focus = { host, peeked: shown.length };
    openDialog('pile', {
      title: '「' + cardOf(found.code).name + '」 — 시장 덱 위 ' + shown.length + '장',
      codes: shown.map((entry) => entry.code),
      takes: [['marketBuy', '자원 1 내고 손으로']],
      note: '하나를 사면 나머지는 시장 덱 밑으로 가요.',
      foot: '<button class="ghost" data-do="marketPass">사지 않기 — 모두 밑으로</button>',
    });
  }

  /* 버린 더미에서 따로 덱 밑으로 넣을 카드 고르기(조 다이아몬드 고대 표식 — 구문 「따로 덱 넣기 …」). */
  function openSideBury(seatId, effect) {
    const seat = table().seats[seatId];
    const fits = (code) => {
      const card = cardOf(code);
      const traits = String(card.traits_en || '').split(/\.\s*/);
      return (
        (!effect.spec.type || card.type_code === effect.spec.type) &&
        (!effect.spec.traits.length || effect.spec.traits.some((trait) => traits.includes(trait)))
      );
    };
    const indexes = seat.discard.map((code, index) => [code, index]).filter(([code]) => fits(code));
    ui.focus = { sideBury: { seatId, name: effect.name, indexes: indexes.map(([, index]) => index) } };
    openDialog('pile', {
      title: seat.name + ' — 버린 더미에서 ' + effect.name + ' 밑으로',
      codes: indexes.map(([code]) => code),
      takes: [['sideBuryPick', effect.name + ' 밑으로']],
      note: '넣지 않으려면 닫아 주세요.',
    });
  }

  /* 붙일 카드 고르기 창(계획 엄수 · 환혹 · 밀거래 · 섬뜩한 낙인 · 배낭). id = 「자리|uid」. */
  function openAttachPick(id) {
    const [seatId, uid] = id.split('|');
    const ask = rules()
      .attachAsks(table())
      .find((entry) => entry.seat.id === seatId && entry.uid === uid);
    if (!ask) {
      dialogs().close();
      return;
    }
    const got = (ask.item.attached || []).length;
    ui.focus = { reopen: () => openAttachPick(id), attachAsk: id };
    openDialog('pile', {
      title:
        ask.seat.name +
        ' — 「' +
        cardOf(ask.item.code).name +
        '」 ' +
        (ask.spec.play ? '덱에서 낼 카드' : '붙일 카드 (' + got + ' / ' + ask.spec.count + ')'),
      codes: ask.pool,
      takes: [['attachPick', ask.spec.play ? '비용 내고 플레이' : '붙이기']],
      note: ask.spec.play
        ? '카드 글대로 고른 카드를 덱에서 찾아 내요.'
        : '카드 글대로 골라 주세요. 다 고르면 덱을 섞고' + (ask.seat.openingLeft ? ' 시작 카드를 뽑아요.' : ' 끝나요.'),
      foot: '<button class="ghost" data-do="attachDone">여기까지 — 덱 섞기</button>',
      big: ask.pool.length <= BIG_SEARCH,
    });
  }

